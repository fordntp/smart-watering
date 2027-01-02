-- Owner-scoped API and authenticated board sync access this through service_role.
alter table public.sw_devices add column if not exists panel jsonb not null default '{}'::jsonb;
notify pgrst, 'reload schema';
