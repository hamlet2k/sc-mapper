-- Optional observations from the linked Windows client. Device mappings and public copies stay portable.
alter table public.mapper_devices add column input_report jsonb
  check (input_report is null or (
    jsonb_typeof(input_report) = 'object' and input_report ?& array['local','game']
    and jsonb_typeof(input_report->'local') = 'array' and jsonb_typeof(input_report->'game') = 'array'
    and octet_length(input_report::text) <= 1000000
  ));
