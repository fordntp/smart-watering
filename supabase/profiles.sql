-- Run after schema.sql. Default to locked for uncommissioned boards.
alter table public.sw_devices add column profile text not null default 'LOCKED'
 check(profile in ('LOCKED','SINGLE_PUMP','PUMP_VALVE','DUAL_ZONE'));
update public.sw_devices set profile='DUAL_ZONE' where id in ('mock-001','mock-002');
alter table public.sw_devices add constraint compatible_schedule check (
 profile in ('LOCKED','DUAL_ZONE') or not jsonb_path_exists(schedules,'$[*] ? (@.channel == 2)'));

create function public.sw_select_profile(p_owner uuid,p_device text,p_profile text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare d public.sw_devices;
begin
 select * into d from public.sw_devices where id=p_device and owner_id=p_owner and enabled for update;
 if not found or p_device<>'mock-002' or p_profile not in ('SINGLE_PUMP','PUMP_VALVE','DUAL_ZONE')
 or d.relays<>'[false,false]'::jsonb
 or (p_profile<>'DUAL_ZONE' and jsonb_path_exists(d.schedules,'$[*] ? (@.channel == 2)'))
 or exists(select from public.sw_commands where device_id=d.id and status in ('pending','claimed')) then return false; end if;
 update public.sw_devices set profile=p_profile where id=d.id;
 return true;
end $$;
revoke all on function public.sw_select_profile(uuid,text,text) from public,anon,authenticated;
grant execute on function public.sw_select_profile(uuid,text,text) to service_role;

create function public.sw_validate_start() returns trigger language plpgsql security invoker set search_path='' as $$
declare mode text;
begin
 select profile into mode from public.sw_devices where id=new.device_id for update;
 if mode='LOCKED' or (mode<>'DUAL_ZONE' and new.channel<>1) then raise exception 'Incompatible device profile'; end if;
 return new;
end $$;
revoke all on function public.sw_validate_start() from public,anon,authenticated;
create trigger sw_check_start before insert on public.sw_commands for each row
 when (new.action='start') execute function public.sw_validate_start();
