-- v58 (approved by Jack): weekly progress report for the client, one per project and week (Monday to Saturday).
create table if not exists public.weekly_reports (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text, week_start date, week_no int, status text, summary text, works text, lookahead text,
  issues jsonb, packages jsonb, planned numeric, actual numeric, safety jsonb, photos jsonb,
  prepared_by text, prepared_at timestamptz, md_reviewed_by text, md_reviewed_at timestamptz, sent_at timestamptz
);
alter table public.weekly_reports enable row level security;
drop policy if exists "signed-in staff" on public.weekly_reports;
create policy "signed-in staff" on public.weekly_reports for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.weekly_reports to anon, authenticated;
revoke delete on public.weekly_reports from anon, authenticated;
