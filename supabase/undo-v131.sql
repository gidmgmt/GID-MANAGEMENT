-- GID Management System - takes away update-v131.sql: no more Google / Telegram sign-in. Phone and password work as before. Nobody is signed out.
-- People who signed up with Google or Telegram and have no password yet need one: People → Accounts → Reset password.
-- All connections are forgotten: after running update-v131.sql again, each person connects once more.
drop trigger if exists identities_drop on private.accounts;
drop function if exists private.identities_drop();
drop trigger if exists identities_device on public.device_sessions;
drop function if exists private.identities_device();
create or replace function private.drop_trust(p_account uuid, p_token text, p_is_hash boolean default false) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare keep_ text;
begin
  select trust_hash into keep_ from private.sessions where token_hash = case when p_is_hash then p_token else private.token_hash(p_token) end and p_token is not null;
  update private.trusted_devices set revoked_at = now() where account_id = p_account and revoked_at is null and token_hash is distinct from keep_;
end $$;
drop function if exists public.gid_oauth_ticket(text, text, text, text, text, text);
drop function if exists public.gid_oauth_sign_in(text, text, text, text);
drop function if exists public.gid_oauth_link(text, text, text);
drop function if exists public.gid_oauth_unlink(text, text);
drop function if exists public.gid_my_sign_in(text);
drop function if exists public.gid_oauth_sign_up(text, text, text, text);
drop function if exists private.ticket_of(text);
drop function if exists private.oauth_label(text);
delete from private.identities;
delete from private.oauth_tickets;
notify pgrst, 'reload schema';
