-- Install once, after provisioning the dedicated virtual device mock-002.
create extension if not exists pg_cron;
create schema sw_sim;
revoke all on schema sw_sim from public, anon, authenticated;
create table sw_sim.state (
 device text primary key references public.sw_devices(id) on delete cascade,
 owner_id uuid not null, fingerprint text not null, updated timestamptz default now(),
 soil numeric not null, running uuid, ends timestamptz, cooldown timestamptz,
 today date, seen text[] default '{}'
);
revoke all on sw_sim.state from public, anon, authenticated;
insert into sw_sim.state(device,owner_id,fingerprint,soil)
 select id,owner_id,token_hash,coalesce((reading->>'soil')::numeric,50)
 from public.sw_devices where id='mock-002' and enabled and name like 'Mock Device%';

create function sw_sim.tick(t timestamptz default now()) returns void
language plpgsql security invoker set search_path='' as $$
declare
 s sw_sim.state; d public.sw_devices; c public.sw_commands;
 localtime_th timestamp := t at time zone 'Asia/Bangkok';
 item jsonb; ch int:=0; wet numeric:=0; elapsed numeric; phase float;
begin
 select * into d from public.sw_devices where id='mock-002' and enabled for update;
 if not found then return; end if;
 select * into s from sw_sim.state where device=d.id and owner_id=d.owner_id and fingerprint=d.token_hash for update;
 if not found or t<s.updated then return; end if;
 if s.today is distinct from localtime_th::date then
   s.today:=localtime_th::date; s.seen:='{}';
 end if;
 elapsed:=extract(epoch from t-s.updated);
 if s.running is not null then
   select channel into ch from public.sw_commands where id=s.running and device_id=d.id;
   wet:=greatest(0,extract(epoch from least(t,s.ends)-s.updated));
 end if;
 s.soil:=greatest(0,least(100,s.soil+wet*0.8-(elapsed-wet)/1800));
 update public.sw_commands set status='expired' where device_id=d.id and status='pending' and expires_at<=t;
 -- Stop requests preempt starts, including a stop during active watering.
 for c in select * from public.sw_commands where device_id=d.id and status='pending' and action='stop' for update loop
   if c.channel=ch then s.ends:=least(s.ends,t); end if;
   update public.sw_commands set status='completed',claimed_at=t,completed_at=t where id=c.id;
 end loop;
 if s.running is not null and t>=s.ends then
   update public.sw_commands set status='completed',completed_at=s.ends where id=s.running and device_id=d.id;
   s.cooldown:=s.ends+interval '5 seconds'; s.running:=null; ch:=0;
 end if;
 for item in select value from jsonb_array_elements(d.schedules) loop
   if item->>'enabled'='true' and item->>'time'=to_char(localtime_th,'HH24:MI')
     and item->'days' @> to_jsonb(extract(dow from localtime_th)::int)
     and not (item->>'id'=any(s.seen)) then
     s.seen:=array_append(s.seen,item->>'id');
     insert into public.sw_commands(device_id,channel,action,duration,created_at,expires_at)
      values(d.id,(item->>'channel')::int,'start',(item->>'duration')::int,t,t+interval '45 seconds');
   end if;
 end loop;
 if s.running is null and (s.cooldown is null or t>=s.cooldown) then
   select * into c from public.sw_commands where device_id=d.id and status='pending' and action='start'
    order by created_at,id limit 1 for update;
   if found then
     s.running:=c.id; ch:=c.channel; s.ends:=t+make_interval(secs=>c.duration);
     update public.sw_commands set status='claimed',claimed_at=t where id=c.id;
   end if;
 end if;
 phase:=2*pi()*extract(epoch from localtime_th::time)/86400;
 perform public.sw_sync(d.id,jsonb_build_object('temperature',round((27-3*cos(phase-0.7))::numeric,1),
   'humidity',round(66+7*cos(phase-0.7)),'soil',round(s.soil,1),'raw',round(1023*(1-s.soil/100))),
   jsonb_build_array(ch=1,ch=2),true,false,null);
 update sw_sim.state set updated=t,soil=s.soil,running=s.running,ends=s.ends,cooldown=s.cooldown,
 today=s.today,seen=s.seen where device=d.id;
end $$;
revoke all on function sw_sim.tick(timestamptz) from public,anon,authenticated;
select cron.schedule('sw-mock-002','5 seconds','select sw_sim.tick()');
select cron.schedule('sw-mock-log-cleanup','15 0 * * *',
 $job$delete from cron.job_run_details where jobid in (select jobid from cron.job where jobname in ('sw-mock-002','sw-mock-log-cleanup')) and end_time<now()-interval '1 day'$job$);
