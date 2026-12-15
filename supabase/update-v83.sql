-- v83 (asked by Jack): site assessments can have their own floors and scopes ("Preset + custom").
alter table public.site_assessments add column if not exists levels jsonb;
alter table public.site_assessments add column if not exists scopes jsonb;
alter table public.site_assessments add column if not exists project_type text;  -- House / Commercial / Residential
