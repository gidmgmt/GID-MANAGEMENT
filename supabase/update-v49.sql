-- v49: one tap = one Telegram send. The gid-files helper keeps a short-lived key per (report, person, report content);
-- a second request for the same unchanged report within 2 minutes is not sent again. Only the helper (service role) uses it.
create table if not exists public.tg_send_lock (key text primary key, at timestamptz not null default now());
alter table public.tg_send_lock enable row level security;
revoke all on public.tg_send_lock from anon, authenticated;
