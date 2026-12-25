-- GID Management System - update for version 131: sign in with Google or Telegram (chosen by Jack, 25 Dec 2026).
--   Connect:    a Google or Telegram account is connected once, with the GID password. It is never matched by email or phone alone.
--   Sign in:    after that, one tap. The code of version 130 stays for the MD, System Admin, backup admin and HR. For them Telegram
--               opens only a phone or computer they already used, because their code goes to the same Telegram.
--   New staff:  can ask for an account with Google or Telegram. HR or the System Admin still approves it.
--   Remove:     My account. A new password, "Sign out everywhere else", a device signed out from another one, and a disabled, rejected
--               or removed account also take the connection away: it is then connected again with the password.
-- Nobody is signed out by this file. Needs update-v130.sql (if update-v130 is ever run again, run this one again after it). Safe to run twice.
-- The buttons stay hidden until the Edge Function gid-login has its secrets (docs/GOOGLE-TELEGRAM-SIGNIN.md). To go back: supabase/undo-v131.sql.

-- ---------- 1. tables ----------
create table if not exists private.identities (
  provider text not null check (provider in ('google', 'telegram')),
  subject text not null,                       -- the fixed id Google / Telegram gives this person, never the email
  account_id uuid not null references private.accounts (id) on delete cascade,
  label text not null default '',              -- shown to the person: the email address or the Telegram name
  created_at timestamptz not null default now(),
  last_used timestamptz,
  primary key (provider, subject),
  unique (account_id, provider)
);
-- "Google says this is really ...": made only by the Edge Function gid-login, works once, 15 minutes
create table if not exists private.oauth_tickets (
  ticket_hash text primary key,
  provider text not null,
  subject text not null,
  label text not null default '',
  name text not null default '',
  email text,
  phone text,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
alter table private.accounts add column if not exists no_password boolean not null default false;   -- signed up with Google / Telegram, no password yet
alter table private.identities enable row level security;
alter table private.oauth_tickets enable row level security;
revoke all on private.identities, private.oauth_tickets from public, anon, authenticated;

-- ---------- 2. helpers ----------
create or replace function private.oauth_label(p_provider text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$ select case p_provider when 'google' then 'Google' else 'Telegram' end $$;

-- The ticket row, locked, when it still works
create or replace function private.ticket_of(p_ticket text) returns private.oauth_tickets
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare t private.oauth_tickets%rowtype;
begin
  if length(coalesce(p_ticket, '')) <> 64 then return null; end if;
  select * into t from private.oauth_tickets where ticket_hash = private.token_hash(p_ticket) and used_at is null and created_at > now() - interval '15 minutes' for update;
  return t;
end $$;

-- A new password, or a closed account: connect again
create or replace function private.identities_drop() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if new.pass_hash is distinct from old.pass_hash then
    new.no_password := false;
    delete from private.identities where account_id = new.id;
  end if;
  if new.status in ('disabled', 'rejected') or new.removed_at is not null then delete from private.identities where account_id = new.id; end if;
  return new;
end $$;
drop trigger if exists identities_drop on private.accounts;
create trigger identities_drop before update of pass_hash, status, removed_at on private.accounts for each row execute function private.identities_drop();

-- Same as in version 130, and the connections go too: a lost phone is often still signed in to Google and Telegram.
-- Used by a reset or changed password, "Sign out everywhere else" and "All phones and computers of this person".
create or replace function private.drop_trust(p_account uuid, p_token text, p_is_hash boolean default false) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare keep_ text;
begin
  select trust_hash into keep_ from private.sessions where token_hash = case when p_is_hash then p_token else private.token_hash(p_token) end and p_token is not null;
  update private.trusted_devices set revoked_at = now() where account_id = p_account and revoked_at is null and token_hash is distinct from keep_;
  delete from private.identities where account_id = p_account;
end $$;
-- One device signed out from another one (My devices, Settings → Devices). A person's own Sign out changes nothing here.
create or replace function private.identities_device() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if new.status is distinct from 'active' and old.status = 'active'
     and exists (select 1 from private.sessions s where s.token_hash = private.req_token_hash() and s.device_id is distinct from new.id) then
    delete from private.identities where account_id in (select id from private.accounts where staff_id = new.staff_id);
  end if;
  return null;
end $$;
drop trigger if exists identities_device on public.device_sessions;
create trigger identities_device after update of status on public.device_sessions for each row execute function private.identities_device();

-- ---------- 3. only for the Edge Function gid-login (service role) ----------
create or replace function public.gid_oauth_ticket(p_provider text, p_subject text, p_label text, p_name text, p_email text, p_phone text) returns text
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare t text := encode(gen_random_bytes(32), 'hex');
begin
  if p_provider not in ('google', 'telegram') or coalesce(btrim(p_subject), '') = '' then raise exception 'bad ticket'; end if;
  delete from private.oauth_tickets where created_at < now() - interval '1 day';
  insert into private.oauth_tickets (ticket_hash, provider, subject, label, name, email, phone)
  values (private.token_hash(t), p_provider, left(p_subject, 200), left(btrim(coalesce(p_label, '')), 120), left(btrim(coalesce(p_name, '')), 100),
    case when (private.norm_login(p_email)).kind = 'email' then lower(btrim(p_email)) end, case when (private.norm_login(p_phone)).kind = 'phone' then btrim(p_phone) end);   -- a number GID cannot use: the person types one
  return t;
end $$;

-- ---------- 4. for the app ----------
create or replace function public.gid_oauth_sign_in(p_ticket text, p_device text, p_trust text, p_info text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare t private.oauth_tickets%rowtype; a private.accounts%rowtype; acc uuid; known text; ver boolean; r jsonb;
begin
  t := private.ticket_of(p_ticket);
  if t.ticket_hash is null then return jsonb_build_object('ok', false, 'error', 'ticket_old'); end if;
  select account_id into acc from private.identities where provider = t.provider and subject = t.subject;
  if acc is null then   -- not connected yet: the ticket stays good for connecting or for a new account
    return jsonb_build_object('ok', false, 'error', 'link', 'provider', t.provider, 'label', t.label, 'name', t.name, 'phone', coalesce(t.phone, ''), 'email', coalesce(t.email, ''));
  end if;
  update private.oauth_tickets set used_at = now() where ticket_hash = t.ticket_hash;
  select * into a from private.accounts where id = acc for update;
  if a.status <> 'active' then perform private.sign_in_note(a.id, a.status); return jsonb_build_object('ok', false, 'error', a.status); end if;
  if not exists (select 1 from public.staff s where s.id = a.staff_id and s.left_on is null) then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;
  known := private.trust_of(a.id, p_trust);
  if private.needs_code(a.staff_id) then
    ver := exists (select 1 from private.trusted_devices d where d.token_hash = known and d.verified);
    if not ver then
      -- the code goes to the same Telegram: Telegram alone would be the only check
      if t.provider = 'telegram' then return jsonb_build_object('ok', false, 'error', 'use_password'); end if;
      r := private.ask_code(a.id, false, false, p_device, p_info);
      if r is not null then return r; end if;
      update private.identities set last_used = now() where provider = t.provider and subject = t.subject;
      return private.finish_sign_in(a.id, false, false, p_device, p_info, known, false);
    end if;
  end if;
  update private.identities set last_used = now() where provider = t.provider and subject = t.subject;
  return private.finish_sign_in(a.id, false, false, p_device, p_info, known, null);
end $$;

-- Connect to the account that is signed in. Always asks for the GID password.
create or replace function public.gid_oauth_link(p_token text, p_ticket text, p_password text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; t private.oauth_tickets%rowtype; other uuid; nm text; at_ text;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  t := private.ticket_of(p_ticket);
  if t.ticket_hash is null then return jsonb_build_object('ok', false, 'error', 'ticket_old'); end if;
  if a.no_password then return jsonb_build_object('ok', false, 'error', 'no_password'); end if;
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    perform private.sign_in_note(acc, 'wrong_current');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  select account_id into other from private.identities where provider = t.provider and subject = t.subject;
  if other is not null and other <> acc then return jsonb_build_object('ok', false, 'error', 'taken'); end if;
  update private.oauth_tickets set used_at = now() where ticket_hash = t.ticket_hash;
  begin
    insert into private.identities (provider, subject, account_id, label) values (t.provider, t.subject, acc, t.label)
    on conflict (account_id, provider) do update set subject = excluded.subject, label = excluded.label, created_at = now(), last_used = null;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'taken');
  end;
  nm := private.oauth_label(t.provider);
  at_ := to_char(now() at time zone 'Asia/Phnom_Penh', 'DD Mon HH24:MI');
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, nm || ' sign-in connected', 'accounts', acc::text, a.full_name);
  begin
    insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, read, at, kind, module, title_km, body_km)
    values (a.staff_id, null, nm || ' was connected to your GID account', at_ || '. It can now sign you in. Not you? Remove it in My account and change your password.',
      'device_sessions', 'mine', false, now(), 'info', 'admin', nm || ' ត្រូវបានភ្ជាប់ទៅគណនី GID របស់អ្នក',
      at_ || '។ ឥឡូវអាចប្រើវាដើម្បីចូលបាន។ មិនមែនអ្នក? សូមដកវាចេញនៅ «គណនីរបស់ខ្ញុំ» ហើយប្តូរពាក្យសម្ងាត់។');
  exception when others then null;   -- an alert never blocks the work
  end;
  return jsonb_build_object('ok', true, 'provider', t.provider, 'label', t.label);
end $$;

create or replace function public.gid_oauth_unlink(p_token text, p_provider text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  if a.no_password then return jsonb_build_object('ok', false, 'error', 'no_password'); end if;   -- it would be the last way in
  delete from private.identities where account_id = acc and provider = p_provider;
  if found then
    insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, private.oauth_label(p_provider) || ' sign-in removed', 'accounts', acc::text, a.full_name);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- My account: what is connected
create or replace function public.gid_my_sign_in(p_token text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare acc uuid := private.session_ready(p_token);
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  return jsonb_build_object('ok', true, 'no_password', (select no_password from private.accounts where id = acc),
    'list', coalesce((select jsonb_agg(jsonb_build_object('provider', provider, 'label', label) order by provider) from private.identities where account_id = acc), '[]'::jsonb));
end $$;

-- A new account with Google or Telegram. Waits for approval like every other one.
create or replace function public.gid_oauth_sign_up(p_ticket text, p_name text, p_phone text, p_note text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare t private.oauth_tickets%rowtype; lg text; n record; r jsonb; acc uuid;
begin
  t := private.ticket_of(p_ticket);
  if t.ticket_hash is null then return jsonb_build_object('ok', false, 'error', 'ticket_old'); end if;
  if exists (select 1 from private.identities where provider = t.provider and subject = t.subject) then return jsonb_build_object('ok', false, 'error', 'exists'); end if;
  lg := coalesce(t.email, t.phone, nullif(btrim(coalesce(p_phone, '')), ''), '');
  r := public.gid_sign_up(lg, 'a1' || encode(gen_random_bytes(24), 'hex'), p_name,
    '[' || private.oauth_label(t.provider) || ' · ' || t.label || case when t.email is null and t.phone is null then ' · phone number typed, not checked' else '' end || '] ' || left(btrim(coalesce(p_note, '')), 300));   -- nobody knows this password; HR gives a real one when asked
  if (r ->> 'ok')::boolean is not true then return r; end if;
  n := private.norm_login(lg);
  select id into acc from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val);
  update private.accounts set no_password = true where id = acc;
  insert into private.identities (provider, subject, account_id, label) values (t.provider, t.subject, acc, t.label);
  update private.oauth_tickets set used_at = now() where ticket_hash = t.ticket_hash;
  return r;
end $$;

revoke all on function private.oauth_label(text), private.ticket_of(text), private.identities_drop(), private.identities_device() from public;
revoke all on function public.gid_oauth_ticket(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.gid_oauth_ticket(text, text, text, text, text, text) to service_role;
revoke all on function public.gid_oauth_sign_in(text, text, text, text), public.gid_oauth_link(text, text, text), public.gid_oauth_unlink(text, text),
  public.gid_my_sign_in(text), public.gid_oauth_sign_up(text, text, text, text) from public;
grant execute on function public.gid_oauth_sign_in(text, text, text, text), public.gid_oauth_link(text, text, text), public.gid_oauth_unlink(text, text),
  public.gid_my_sign_in(text), public.gid_oauth_sign_up(text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
