-- Soft-remove a device: preserve history and revoke sync/command access.
-- The owner must first stop the actual pump and remove all schedules.
create or replace function public.sw_remove_device(p_owner uuid,p_device text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare d public.sw_devices;
begin
 select * into d from public.sw_devices where id=p_device and owner_id=p_owner and enabled for update;
 if not found then return false; end if;
 if d.relays <> '[false,false]'::jsonb or jsonb_array_length(d.schedules)>0 then return false; end if;
 if exists(select 1 from public.sw_commands where device_id=p_device and
  ((status='pending' and expires_at>now()) or (status='claimed' and claimed_at>now()-interval '120 seconds'))) then return false; end if;
 update public.sw_devices set enabled=false where id=p_device and owner_id=p_owner;
 return true;
end $$;
revoke all on function public.sw_remove_device(uuid,text) from public,anon,authenticated;
grant execute on function public.sw_remove_device(uuid,text) to service_role;
