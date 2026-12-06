-- Private account data and deliberately published copies have separate access rules.
create table public.mapper_rigs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 96),
  last_seen timestamptz not null default now(),
  unique (owner_id, id)
);
create table public.mapper_devices (
  rig_id uuid not null,
  device_key text not null check (device_key ~ '^[a-f0-9]{64}$'),
  owner_id uuid not null default auth.uid(),
  mapping jsonb not null,
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  pending jsonb,
  base_hash text,
  revision bigint not null default 1,
  primary key (rig_id, device_key),
  foreign key (owner_id, rig_id) references public.mapper_rigs(owner_id, id) on delete cascade,
  check (mapping->>'format' is not distinct from 'sc-mapper-device-mapping' and octet_length(mapping::text) <= 1500000),
  check ((pending is null and base_hash is null) or
         (pending is not null and pending->>'format' is not distinct from 'sc-mapper-device-mapping' and octet_length(pending::text) <= 1500000 and base_hash is not null and base_hash ~ '^[a-f0-9]{64}$'))
);
create index mapper_devices_owner on public.mapper_devices(owner_id);
create function public.mapper_next_revision() returns trigger language plpgsql set search_path = '' as $$
begin new.revision := old.revision + 1; return new; end;
$$;
create trigger mapper_device_revision before update on public.mapper_devices for each row execute function public.mapper_next_revision();
create table public.mapper_library (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  source_key text not null check(length(source_key) between 1 and 200),
  kind text not null check(kind in ('mapping','template','browser-profile','browser-settings')),
  name text not null check(length(trim(name)) between 1 and 160),
  document jsonb not null check(jsonb_typeof(document)='object' and octet_length(document::text)<=4000000),
  created_at timestamptz not null default now(),
  unique(owner_id, source_key)
);
create table public.mapper_publications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check(kind in ('mapping','template')),
  name text not null check(length(trim(name)) between 1 and 160),
  document jsonb not null check(jsonb_typeof(document)='object' and octet_length(document::text)<=1500000),
  assets text[] not null default '{}' check(cardinality(assets)<=16),
  created_at timestamptz not null default now()
);
create index mapper_publications_owner on public.mapper_publications(owner_id);
create index mapper_publications_recent on public.mapper_publications(created_at desc);
create index mapper_publications_assets on public.mapper_publications using gin(assets);
do $$
declare t text;
begin
  foreach t in array array['mapper_rigs','mapper_devices','mapper_library','mapper_publications'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select,insert,update,delete on public.%I to authenticated',t);
    execute format('create policy owner_access on public.%I for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))',t);
  end loop;
end;
$$;
grant select on public.mapper_publications to anon;
create policy published_read on public.mapper_publications for select to anon,authenticated using (true);
revoke all on function public.mapper_next_revision() from public,anon,authenticated;
-- Per-account limits keep a single library from consuming the shared Free project.
create function public.mapper_account_limit() returns trigger language plpgsql set search_path = '' as $$
declare used_rows bigint; maximum integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text || tg_table_name, 0));
  maximum := case tg_table_name when 'mapper_rigs' then 12 when 'mapper_devices' then 192 when 'mapper_publications' then 64 else 256 end;
  execute format('select count(*) from public.%I where owner_id = $1',tg_table_name) into used_rows using new.owner_id;
  if used_rows >= maximum then raise exception 'Account limit reached for %', tg_table_name; end if;
  return new;
end; $$;
revoke all on function public.mapper_account_limit() from public,anon,authenticated;
create trigger mapper_limit_rigs before insert on public.mapper_rigs for each row execute function public.mapper_account_limit();
create trigger mapper_limit_devices before insert on public.mapper_devices for each row execute function public.mapper_account_limit();
create trigger mapper_limit_library before insert on public.mapper_library for each row execute function public.mapper_account_limit();
create trigger mapper_limit_publications before insert on public.mapper_publications for each row execute function public.mapper_account_limit();
alter table public.mapper_library add check (position('data:image/' in document::text)=0);
alter table public.mapper_publications add check (position('data:image/' in document::text)=0);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('sc-mapper-art','sc-mapper-art',false,262144,array['image/webp']);
create function public.mapper_art_has_space() returns boolean language plpgsql volatile security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || 'mapper-art',0));
  return (select count(*) < 64 from storage.objects where bucket_id='sc-mapper-art' and (storage.foldername(name))[1]=auth.uid()::text);
end; $$;
revoke all on function public.mapper_art_has_space() from public,anon;
grant execute on function public.mapper_art_has_space() to authenticated;
create policy mapper_art_upload on storage.objects for insert to authenticated with check
  (bucket_id='sc-mapper-art' and (storage.foldername(name))[1]=(select auth.uid())::text and name ~ '^[0-9a-f-]{36}/[a-f0-9]{64}\.webp$' and public.mapper_art_has_space());
create policy mapper_art_read on storage.objects for select to anon,authenticated using
  (bucket_id='sc-mapper-art' and ((storage.foldername(name))[1]=(select auth.uid())::text or exists
   (select from public.mapper_publications p where p.owner_id::text=(storage.foldername(storage.objects.name))[1] and p.assets @> array[storage.objects.name])));
