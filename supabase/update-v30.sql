-- GID Management System · Version 30
-- Google Drive for photos and PDFs (OneDrive cannot be set up from Cambodia: no Azure account there).
-- The Google sign-in (refresh token) is kept in private.settings, reachable only by the gid-files helper (service role).
-- Safe to run more than once.

create or replace function public.gid_files_get(p_key text) returns text
language sql stable security definer set search_path = public, private as $$
  select value from private.settings where key = p_key and p_key in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state')
$$;
create or replace function public.gid_files_set(p_key text, p_value text) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  if p_key not in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state') then raise exception 'not allowed'; end if;
  insert into private.settings(key, value) values (p_key, coalesce(p_value, '')) on conflict (key) do update set value = excluded.value;
end $$;
revoke all on function public.gid_files_get(text) from public, anon, authenticated;
revoke all on function public.gid_files_set(text, text) from public, anon, authenticated;
grant execute on function public.gid_files_get(text) to service_role;
grant execute on function public.gid_files_set(text, text) to service_role;
