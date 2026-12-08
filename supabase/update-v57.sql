-- v57 (asked by Jack): a site report can be for "Other project" with a typed name (no company project yet).
alter table public.daily_reports add column if not exists project_name text;
