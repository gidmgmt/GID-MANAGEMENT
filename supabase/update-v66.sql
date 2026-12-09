-- v66 (asked by Jack): documents keep the client's answer (A Approved, B Approved with comments, C Revise, D Rejected) set by the
-- Document Controller, the upload date, the revise reason and the transmittal; transmittals send several drawings at once.
alter table public.documents add column if not exists sent_at date;
alter table public.documents add column if not exists sent_by text;
alter table public.documents add column if not exists client_status text;
alter table public.documents add column if not exists client_date date;
alter table public.documents add column if not exists client_comment text;
alter table public.documents add column if not exists client_file text;
alter table public.documents add column if not exists client_by text;
alter table public.documents add column if not exists revise_reason text;
alter table public.documents add column if not exists transmittal_no text;
alter table public.documents add column if not exists reminded_at date;
create table if not exists public.transmittals (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text, no text, sent_on date, to_name text, purpose text, doc_ids jsonb, note text, created_by text
);
alter table public.transmittals enable row level security;
drop policy if exists "signed-in staff" on public.transmittals;
create policy "signed-in staff" on public.transmittals for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.transmittals to anon, authenticated;
revoke delete on public.transmittals from anon, authenticated;
