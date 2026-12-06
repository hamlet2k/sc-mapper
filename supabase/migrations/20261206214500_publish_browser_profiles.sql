alter table public.mapper_publications drop constraint mapper_publications_kind_check,
  add constraint mapper_publications_kind_check check (kind in ('mapping','template','controller','browser-profile'));
