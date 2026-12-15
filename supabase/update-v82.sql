-- v82 (asked by Jack): site assessments (GID site assessment checklist, one house = one assessment), in the Site visits module.
create table if not exists public.site_assessments (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  sa_no text, status text, project_name text, house_no text, house_type text, survey_date date, weather text, surveyed_by text,
  lat numeric, lng numeric, site_visit_id text, items jsonb, extra jsonb, signoff jsonb, author_id text, checked_by text, checked_at timestamptz,
  removed_at timestamptz, removed_by text, removed_reason text
);
alter table public.site_assessments enable row level security;
drop policy if exists "signed-in staff" on public.site_assessments;
create policy "signed-in staff" on public.site_assessments for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.site_assessments to anon, authenticated;
revoke delete on public.site_assessments from anon, authenticated;
