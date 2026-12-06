-- Preserve the browser editor's portable controller format, including custom template art.
alter table public.mapper_library drop constraint mapper_library_kind_check,
  add constraint mapper_library_kind_check check (kind in ('mapping','template','browser-profile','browser-settings','controller'));
alter table public.mapper_publications drop constraint mapper_publications_kind_check,
  add constraint mapper_publications_kind_check check (kind in ('mapping','template','controller'));
alter table public.mapper_library add unique(owner_id,id);
alter table public.mapper_publications add column source_id uuid,
  add foreign key (owner_id,source_id) references public.mapper_library(owner_id,id) on delete set null (source_id);
create unique index mapper_publications_source on public.mapper_publications(owner_id,source_id);
