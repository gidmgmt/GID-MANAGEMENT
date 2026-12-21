-- v102 (decided by Jack): the payables Google Sheet has one tab per project. The gid-files helper keeps a short lock
-- (key payables_lock, an ISO time) in private.settings while it rebuilds the sheet, so two rebuilds never run at once.
-- Same two functions as update-v62.sql, with payables_lock added to the allowed keys. Safe to run twice.
create or replace function public.gid_files_get(p_key text) returns text language sql stable security definer set search_path to 'public', 'private' as $$
  select value from private.settings where key = p_key
    and p_key in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state', 'telegram_bot_token', 'payables_sheet', 'payables_lock')
$$;
create or replace function public.gid_files_set(p_key text, p_value text) returns void language plpgsql security definer set search_path to 'public', 'private' as $$
begin
  if p_key not in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state', 'payables_sheet', 'payables_lock') then raise exception 'not allowed'; end if;
  insert into private.settings(key, value) values (p_key, coalesce(p_value, '')) on conflict (key) do update set value = excluded.value;
end $$;
revoke all on function public.gid_files_get(text) from public, anon, authenticated;
revoke all on function public.gid_files_set(text, text) from public, anon, authenticated;
grant execute on function public.gid_files_get(text) to service_role;
grant execute on function public.gid_files_set(text, text) to service_role;
