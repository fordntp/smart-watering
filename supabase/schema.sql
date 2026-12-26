-- Run once in a NEW dedicated Supabase project. All access through authenticated Next.js API.
begin;
create table public.sw_devices (
 id text primary key check(id ~ '^[a-zA-Z0-9-]{1,64}$'), owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null, token_hash text not null check(token_hash ~ '^[a-f0-9]{64}$'), enabled boolean not null default true,
 last_seen timestamptz, reading jsonb, relays jsonb not null default '[false,false]', rtc_valid boolean not null default false,
 schedules jsonb not null default '[]' check(jsonb_typeof(schedules)='array' and jsonb_array_length(schedules)<=8)
);
create table public.sw_readings (
 id uuid primary key default gen_random_uuid(), device_id text not null references public.sw_devices on delete cascade,
 temperature real, humidity real, soil real, raw integer, at timestamptz not null default now()
);
create index sw_readings_device_at on public.sw_readings(device_id,at desc);
create table public.sw_commands (
 id uuid primary key default gen_random_uuid(), device_id text not null references public.sw_devices on delete cascade,
 channel integer not null check(channel in (1,2)), action text not null check(action in ('start','stop')),
 duration integer not null check((action='start' and duration between 1 and 30) or (action='stop' and duration=0)),
 status text not null default 'pending' check(status in ('pending','claimed','completed','expired','failed')),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '45 seconds',
 claimed_at timestamptz, completed_at timestamptz
);
create index sw_commands_device_status on public.sw_commands(device_id,status,created_at);
alter table public.sw_devices enable row level security;
alter table public.sw_readings enable row level security;
alter table public.sw_commands enable row level security;
revoke all on public.sw_devices,public.sw_readings,public.sw_commands from public,anon,authenticated;
grant select,insert,update,delete on public.sw_devices,public.sw_readings,public.sw_commands to service_role;
-- No client-side grants/policies: browser must use API, which checks owner for every operation.
create function public.sw_enqueue(p_device text,p_owner uuid,p_channel integer,p_action text,p_duration integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.sw_commands; d public.sw_devices;
begin
 select * into d from public.sw_devices where id=p_device and owner_id=p_owner and enabled for update;
 if not found then raise exception 'Device unavailable'; end if;
 if p_action='start' and (d.last_seen is null or d.last_seen<now()-interval '90 seconds') then raise exception 'Device offline'; end if;
 update public.sw_commands set status='expired' where device_id=p_device and status='pending' and (channel=p_channel or expires_at<=now());
 insert into public.sw_commands(device_id,channel,action,duration) values(p_device,p_channel,p_action,p_duration) returning * into c;
 return to_jsonb(c);
end $$;
create function public.sw_sync(p_device text,p_reading jsonb,p_relays jsonb,p_rtc_valid boolean,p_ready boolean,p_ack jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare d public.sw_devices; c public.sw_commands; prev timestamptz; v_reading jsonb;
begin
 select * into d from public.sw_devices where id=p_device and enabled for update;
 if not found then raise exception 'Device unavailable'; end if;
 v_reading=p_reading||jsonb_build_object('at',now());
 update public.sw_devices set last_seen=now(),reading=v_reading,relays=p_relays,rtc_valid=p_rtc_valid where id=p_device;
 select max(at) into prev from public.sw_readings where device_id=p_device;
 if prev is null or prev<now()-interval '5 minutes' then
 insert into public.sw_readings(device_id,temperature,humidity,soil,raw) values(p_device,(p_reading->>'temperature')::real,(p_reading->>'humidity')::real,(p_reading->>'soil')::real,(p_reading->>'raw')::integer);
 end if;
 if p_ack is not null and p_ack->>'status' in ('completed','failed') then
 update public.sw_commands set status=p_ack->>'status',completed_at=now() where device_id=p_device and id=(p_ack->>'id')::uuid and status='claimed';
 end if;
 update public.sw_commands set status='expired' where device_id=p_device and ((status='pending' and expires_at<=now()) or (status='claimed' and claimed_at<now()-interval '120 seconds'));
 if p_ready then
 select * into c from public.sw_commands where device_id=p_device and status='pending' and expires_at>now() order by (action='stop') desc,created_at limit 1 for update skip locked;
 if found then update public.sw_commands set status='claimed',claimed_at=now() where id=c.id; end if;
 end if;
 return jsonb_build_object('schedules',d.schedules,'command',case when c.id is null then null else jsonb_build_object('id',c.id,'channel',c.channel,'action',c.action,'duration',c.duration,'ttl_ms',greatest(0,extract(epoch from (c.expires_at-now()))*1000)::integer) end,'server_time',now());
end $$;
revoke all on function public.sw_enqueue(text,uuid,integer,text,integer),public.sw_sync(text,jsonb,jsonb,boolean,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.sw_enqueue(text,uuid,integer,text,integer),public.sw_sync(text,jsonb,jsonb,boolean,boolean,jsonb) to service_role;
commit;
