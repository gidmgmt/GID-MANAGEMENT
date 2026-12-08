-- v62 (asked by Jack): designers say what they do when they have no open task ("I'm available" / "Helping on ...").
-- One row per person and day (id ws-<staff>-<date>). The payables Google Sheet link is kept in private.settings by the gid-files helper.
create table if not exists public.work_status (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  staff_id text, date date, status text, note text, updated_at timestamptz
);
alter table public.work_status enable row level security;
drop policy if exists "signed-in staff" on public.work_status;
create policy "signed-in staff" on public.work_status for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.work_status to anon, authenticated;
revoke delete on public.work_status from anon, authenticated;

-- v62 fix: the gid-files helper may keep the payables Google Sheet link (key payables_sheet) in private.settings
create or replace function public.gid_files_get(p_key text) returns text language sql stable security definer set search_path to 'public', 'private' as $$
  select value from private.settings where key = p_key
    and p_key in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state', 'telegram_bot_token', 'payables_sheet')
$$;
create or replace function public.gid_files_set(p_key text, p_value text) returns void language plpgsql security definer set search_path to 'public', 'private' as $$
begin
  if p_key not in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state', 'payables_sheet') then raise exception 'not allowed'; end if;
  insert into private.settings(key, value) values (p_key, coalesce(p_value, '')) on conflict (key) do update set value = excluded.value;
end $$;
