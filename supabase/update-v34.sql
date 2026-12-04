-- GID Management System · Version 34
-- Site report to the reporter's own Telegram: the gid-files helper (service role only) may read the GID bot key to send
-- the report and its photos to the person who sent it. The key is never sent to a browser. Safe to run more than once.
create or replace function public.gid_files_get(p_key text) returns text
language sql stable security definer set search_path = public, private as $$
  select value from private.settings where key = p_key
    and p_key in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state', 'telegram_bot_token')
$$;
revoke all on function public.gid_files_get(text) from public, anon, authenticated;
grant execute on function public.gid_files_get(text) to service_role;
