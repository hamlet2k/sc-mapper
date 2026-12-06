-- The dashboard installs this event trigger when automatic RLS is enabled.
-- Regular API roles do not invoke an event trigger directly.
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
alter table public.mapper_devices add column metadata_hash text check(metadata_hash ~ '^[a-f0-9]{64}$');
