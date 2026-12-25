-- GID Management System - update for version 130: stronger sign-in, step 2 (approved by Jack, 24 Dec 2026).
--   Code:       MD, System Admin, backup admin and HR also type a 6-digit code on a new phone or computer. It comes from the GID bot
--               to their own Telegram. Each of them can make 5 one-time backup codes (My account).
--   New device: everyone gets an alert about a sign-in on a phone or computer that was not used before.
--   My devices: everyone sees their own devices and can sign them out (gid_sign_out_others: all except this one).
-- Nobody is signed out by this file. Needs update-v129.sql (if that file is ever run again, run this one again after it). Safe to run twice. Put version 130 of the app online FIRST: on an older version
-- the four roles cannot type the code. To go back: supabase/undo-v130.sql.
-- Somebody shut out (no Telegram, no backup codes)? SQL Editor: select private.give_code('012 345 678');  makes one backup code for 24 hours: read it to that person.

-- ---------- 1. tables ----------
create table if not exists private.trusted_devices (
  token_hash text primary key,
  account_id uuid not null references private.accounts (id) on delete cascade,
  verified boolean not null default true,   -- false: no code was typed on this device
  created_at timestamptz not null default now(),
  last_used timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists trusted_devices_account on private.trusted_devices (account_id);
create table if not exists private.sign_in_codes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.accounts (id) on delete cascade,
  code_hash text not null,
  used_temp boolean not null default false,
  admin boolean not null default false,
  pass_mark text not null,
  created_at timestamptz not null default now(),
  sent boolean not null default true,
  tries int not null default 0,
  done_at timestamptz
);
create index if not exists sign_in_codes_account on private.sign_in_codes (account_id, created_at desc);
create table if not exists private.backup_codes (
  account_id uuid not null references private.accounts (id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz,
  expires_at timestamptz,
  primary key (account_id, code_hash)
);
-- People who have (or once had) one of the four roles: their Telegram link stays protected
create table if not exists private.code_staff (staff_id text primary key, since timestamptz not null default now());
alter table private.sessions add column if not exists trust_hash text;
alter table private.accounts add column if not exists code_since timestamptz;   -- typed a code once, or made backup codes: from then on never without a code
alter table private.trusted_devices enable row level security;
alter table private.sign_in_codes enable row level security;
alter table private.backup_codes enable row level security;
alter table private.code_staff enable row level security;
revoke all on private.trusted_devices, private.sign_in_codes, private.backup_codes, private.code_staff from public, anon, authenticated;

-- ---------- 2. helpers ----------
-- Has, or once had, one of the four roles. Once is enough: taking the role away for a moment must not switch the code off.
create or replace function private.needs_code(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select exists (select 1 from public.staff s where s.id = p_staff and (private.has_tag(s.tags, 'MD') or private.has_tag(s.tags, 'SYSADMIN')
    or private.has_tag(s.tags, 'BACKUPADMIN') or private.has_tag(s.tags, 'HR')))
    or exists (select 1 from private.code_staff c where c.staff_id = p_staff)
$$;

insert into private.code_staff (staff_id) select s.id from public.staff s where private.needs_code(s.id) on conflict do nothing;

-- Used by staff_guard, which runs with the rights of the app
create or replace function public.gid_code_person(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select public.gid_req_staff() is not null and private.needs_code(p_staff)
$$;

create or replace function private.backup_left(p_account uuid) returns int
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select count(*)::int from private.backup_codes b where b.account_id = p_account and b.used_at is null and (b.expires_at is null or b.expires_at > now())
$$;

-- One new backup code (32 letters and numbers: no bias)
create or replace function private.new_backup(p_account uuid, p_until timestamptz) returns text
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := gen_random_bytes(10); s text := ''; j int;
begin
  for j in 0..9 loop s := s || substr(abc, get_byte(b, j) % 32 + 1, 1); end loop;
  insert into private.backup_codes (account_id, code_hash, expires_at) values (p_account, private.token_hash(p_account::text || s), p_until);
  return substr(s, 1, 5) || '-' || substr(s, 6);
end $$;

-- The saved mark of this device for this account (a device keeps up to 5, separated by commas); unused for 90 days = new again
create or replace function private.trust_of(p_account uuid, p_trust text) returns text
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select d.token_hash from private.trusted_devices d
  where d.account_id = p_account and d.revoked_at is null and d.last_used > now() - interval '90 days'
    and d.token_hash in (select private.token_hash(btrim(t)) from unnest((string_to_array(left(coalesce(p_trust, ''), 400), ','))[1:5]) t where length(btrim(t)) = 64)
  order by d.verified desc, d.last_used desc limit 1
$$;

-- Forget the known devices of an account, except the one of the given sign-in
create or replace function private.drop_trust(p_account uuid, p_token text, p_is_hash boolean default false) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare keep_ text;
begin
  select trust_hash into keep_ from private.sessions where token_hash = case when p_is_hash then p_token else private.token_hash(p_token) end and p_token is not null;
  update private.trusted_devices set revoked_at = now() where account_id = p_account and revoked_at is null and token_hash is distinct from keep_;
end $$;

create or replace function private.tg_send(p_chat text, p_html text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare tok text;
begin
  select value into tok from private.settings where key = 'telegram_bot_token';
  if coalesce(btrim(tok), '') = '' or tok like 'PASTE%' or coalesce(btrim(p_chat), '') = '' then return false; end if;
  perform net.http_post(url := 'https://api.telegram.org/bot' || btrim(tok) || '/sendMessage',
    body := jsonb_build_object('chat_id', btrim(p_chat), 'parse_mode', 'HTML', 'text', p_html));
  return true;
exception when others then return false;
end $$;

-- A device name for people to read, never trusted
create or replace function private.info_txt(p_info text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(nullif(btrim(left(regexp_replace(coalesce(p_info, ''), '[^[:alnum:] ·()]', '', 'g'), 60)), ''), 'unknown device')
$$;

drop function if exists private.ask_code(uuid, boolean, boolean, text, text, boolean);   -- the form of update-v136.sql: run that file again after this one
-- Send a code. Returns the answer for the app, or null when this person never used a code and has no way to receive one yet.
create or replace function private.ask_code(p_account uuid, p_used_temp boolean, p_admin boolean, p_device text, p_info text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare a private.accounts%rowtype; chat text; code text; ch uuid; b bytea; n int; first_ timestamptz; sent boolean := false; has_backup boolean; mark text;
begin
  select * into a from private.accounts where id = p_account for update;
  mark := md5(case when p_used_temp then a.temp_hash else a.pass_hash end);
  select btrim(telegram_chat_id) into chat from public.staff where id = a.staff_id;
  has_backup := private.backup_left(a.id) > 0;
  -- counted per password, so a new or temporary password is not held up by somebody who knew the earlier one
  select count(*), min(created_at) into n, first_ from private.sign_in_codes c where c.account_id = a.id and c.pass_mark = mark and c.sent and c.created_at > now() - interval '1 hour';
  if n >= 6 and not has_backup then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', greatest(1, ceil(extract(epoch from (first_ + interval '1 hour' - now())) / 60)::int));
  end if;
  b := gen_random_bytes(8);
  code := lpad((abs(('x' || encode(substr(b, 1, 7), 'hex'))::bit(56)::bigint) % 1000000)::text, 6, '0');
  if n < 6 and chat ~ '^[0-9]+$' then   -- a person's own chat only: a group starts with a minus
    sent := private.tg_send(chat, '🔐 <b>GID sign-in code: <code>' || code || '</code></b>' || E'\n' || public.tg_esc(private.info_txt(p_info)) || ' · '
      || to_char(now() at time zone 'Asia/Phnom_Penh', 'DD Mon HH24:MI') || E'\nIt works for 10 minutes. Never give it to anyone, not even GID staff.'
      || E'\n<b>Not you?</b> Somebody knows your password: change it in GID now.'
      || E'\n\nលេខកូដចូល GID៖ <code>' || code || '</code> ប្រើបាន ១០ នាទី។ កុំប្រាប់អ្នកណាឱ្យសោះ។ បើមិនមែនជាអ្នក សូមប្តូរពាក្យសម្ងាត់ភ្លាម។');
  end if;
  if not sent and not has_backup and a.code_since is null then return null; end if;
  if not sent then code := encode(gen_random_bytes(16), 'hex'); end if;   -- only a backup code can answer
  insert into private.sign_in_codes (account_id, code_hash, used_temp, admin, pass_mark, sent)
  values (a.id, crypt(code, gen_salt('bf', 6)), p_used_temp, p_admin, mark, sent) returning id into ch;
  delete from private.sign_in_codes where created_at < now() - interval '1 day';
  delete from private.sign_in_codes where id in (select c.id from private.sign_in_codes c where c.account_id = a.id and not c.sent order by c.created_at desc offset 50);
  if sent then perform private.sign_in_note(a.id, 'code_sent'); end if;
  return jsonb_build_object('ok', false, 'error', 'code', 'challenge', ch, 'sent', sent, 'backup', has_backup);
end $$;

-- The last step of every sign-in. p_verified: true = code typed, false = no code possible yet, null = not needed or a known device.
create or replace function private.finish_sign_in(p_account uuid, p_used_temp boolean, p_admin boolean, p_device text, p_info text, p_known text, p_verified boolean) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare a private.accounts%rowtype; tok text; exp timestamptz; mark text; mark_hash text := p_known; first_ boolean; at_ text;
begin
  select * into a from private.accounts where id = p_account for update;
  if p_used_temp then
    update private.accounts set pass_hash = a.temp_hash, temp_hash = null, temp_expires = null, must_change_password = true where id = a.id;
    update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;   -- the other phones ask for the new password
    update private.trusted_devices set revoked_at = now() where account_id = a.id and revoked_at is null and token_hash is distinct from p_known;
    a.must_change_password := true;
  end if;
  first_ := not exists (select 1 from private.sessions where account_id = a.id);
  if mark_hash is null or p_verified then
    mark := encode(gen_random_bytes(32), 'hex'); mark_hash := private.token_hash(mark);
    insert into private.trusted_devices (token_hash, account_id, verified) values (mark_hash, a.id, coalesce(p_verified, false));
    if p_known is not null then update private.trusted_devices set revoked_at = now() where token_hash = p_known; end if;
  else
    update private.trusted_devices set last_used = now() where token_hash = mark_hash;
  end if;
  perform private.sign_in_note(a.id, 'ok');
  tok := encode(gen_random_bytes(32), 'hex');
  exp := private.gid_next_cutoff();
  insert into private.sessions (token_hash, account_id, created_at, expires_at, last_seen, device_id, trust_hash)
  values (private.token_hash(tok), a.id, now(), exp, now(), nullif(left(btrim(coalesce(p_device, '')), 100), ''), mark_hash);
  update private.accounts set last_sign_in = now(), code_since = case when p_verified then coalesce(code_since, now()) else code_since end where id = a.id;
  if p_known is null and not first_ then
    at_ := to_char(now() at time zone 'Asia/Phnom_Penh', 'DD Mon HH24:MI');
    begin
      insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, read, at, kind, module, title_km, body_km)
      values (a.staff_id, null, 'New sign-in to your GID account', private.info_txt(p_info) || ' · ' || at_ || '. Not you? Open My devices, sign it out and change your password.',
        'device_sessions', 'mine', false, now(), 'info', 'admin', 'មានការចូលគណនី GID របស់អ្នកថ្មី',
        private.info_txt(p_info) || ' · ' || at_ || '។ មិនមែនអ្នក? បើក «ឧបករណ៍របស់ខ្ញុំ» ចាកចេញពីវា ហើយប្តូរពាក្យសម្ងាត់។');
    exception when others then null;   -- an alert never blocks a sign-in
    end;
  end if;
  if p_verified = false then perform private.sign_in_note(a.id, 'no_code'); end if;   -- not in the activity log, which staff can read
  if p_admin then
    insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
    values (now(), a.staff_id, 'Administrator sign-in', 'accounts', a.staff_id, private.info_txt(p_info));
  end if;
  return jsonb_strip_nulls(jsonb_build_object('ok', true, 'token', tok, 'staff_id', a.staff_id, 'name', a.full_name,
    'must_change_password', coalesce(a.must_change_password, false), 'expires_at', exp, 'trust', mark, 'code_on', private.needs_code(a.staff_id),
    'backup_left', private.backup_left(a.id), 'admin', case when p_admin then true end));
end $$;

-- For the SQL Editor only (see the top of this file)
create or replace function private.give_code(p_login text) returns text
language plpgsql set search_path = public, private as $$
declare a uuid := private.acc_by_login(p_login);
begin
  if a is null then return 'NOT DONE: no account signs in with ' || coalesce(p_login, '') || '.'; end if;
  return 'DONE. Backup code, works once in the next 24 hours: ' || private.new_backup(a, now() + interval '24 hours');
end $$;

-- ---------- 3. signing in ----------
create or replace function private.sign_in(p_login text, p_password text, p_device text, p_trust text, p_info text, p_admin boolean)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; st_left date; st_found boolean; used_temp boolean := false; wait_min int; known text; r jsonb;
begin
  delete from private.sessions where expires_at < now() - interval '7 days';
  n := private.norm_login(p_login);
  if n.kind is not null then
    select * into a from private.accounts
    where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)
    for update;
  end if;
  -- many wrong tries from this connection: wait, except for people who signed in from it before (their own account lock still counts)
  wait_min := private.sign_in_wait();
  if wait_min > 0 and not exists (select 1 from private.sign_in_log l where l.account_id = a.id and l.ip = private.req_ip() and l.result = 'ok' and l.at > now() - interval '30 days') then
    perform private.sign_in_note(null, 'ip_limit');
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', wait_min);
  end if;
  if a.id is null then
    perform crypt(coalesce(p_password, ''), gen_salt('bf', 10));
    perform private.sign_in_note(null, 'wrong');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if a.locked_until is not null and a.locked_until > now() then
    perform private.sign_in_note(a.id, 'locked');
    return jsonb_build_object('ok', false, 'error', 'locked',
      'minutes', greatest(1, ceil(extract(epoch from (a.locked_until - now())) / 60)::int));
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    if a.temp_hash is not null and a.temp_expires > now() and crypt(coalesce(p_password, ''), a.temp_hash) = a.temp_hash then
      used_temp := true;   -- v27: the temporary password from "Forgot password"
    else
      perform private.sign_in_note(a.id, 'wrong');
      perform private.wrong_password(a.id);
      return jsonb_build_object('ok', false, 'error', 'wrong');
    end if;
  end if;
  update private.accounts set failed_count = 0, locked_until = null where id = a.id;
  if a.status <> 'active' then perform private.sign_in_note(a.id, a.status); return jsonb_build_object('ok', false, 'error', a.status); end if;
  select true, left_on into st_found, st_left from public.staff where id = a.staff_id;
  if st_found is null or st_left is not null then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;
  if p_admin and not private.is_admin_staff(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'not_admin'); end if;
  known := private.trust_of(a.id, p_trust);
  if private.needs_code(a.staff_id) and not exists (select 1 from private.trusted_devices d where d.token_hash = known and d.verified) then
    r := private.ask_code(a.id, used_temp, p_admin, p_device, p_info);
    if r is not null then return r; end if;   -- null: this person has no Telegram and no backup codes yet
    return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, false);
  end if;
  return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, null);
end $$;

-- The app of version 130 sends the marks of known devices (p_trust) and a device name (p_info). The three-value forms stay for older apps.
create or replace function public.gid_sign_in(p_login text, p_password text, p_device text, p_trust text, p_info text) returns jsonb
language sql security definer set search_path = pg_catalog, public, private, pg_temp as $$ select private.sign_in(p_login, p_password, p_device, p_trust, p_info, false) $$;
create or replace function public.gid_sign_in(p_login text, p_password text, p_device text) returns jsonb
language sql security definer set search_path = pg_catalog, public, private, pg_temp as $$ select private.sign_in(p_login, p_password, p_device, null, null, false) $$;
create or replace function public.gid_admin_sign_in(p_login text, p_password text, p_device text, p_trust text, p_info text) returns jsonb
language sql security definer set search_path = pg_catalog, public, private, pg_temp as $$ select private.sign_in(p_login, p_password, p_device, p_trust, p_info, true) $$;
create or replace function public.gid_admin_sign_in(p_login text, p_password text, p_device text) returns jsonb
language sql security definer set search_path = pg_catalog, public, private, pg_temp as $$ select private.sign_in(p_login, p_password, p_device, null, null, true) $$;

-- Second step: the code from Telegram, or a backup code
create or replace function public.gid_sign_in_code(p_challenge text, p_code text, p_device text, p_info text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare c private.sign_in_codes%rowtype; a private.accounts%rowtype; t text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')); good boolean := false; left_ int;
begin
  begin select * into c from private.sign_in_codes where id = p_challenge::uuid; exception when others then c.id := null; end;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'code_old'); end if;
  select * into a from private.accounts where id = c.account_id for update;   -- one try at a time for one account
  select * into c from private.sign_in_codes where id = c.id;
  if c.done_at is not null or c.tries >= 5 or c.created_at < now() - interval '10 minutes' or a.status <> 'active'
     or c.pass_mark is distinct from md5(case when c.used_temp then a.temp_hash else a.pass_hash end) or (c.used_temp and coalesce(a.temp_expires, now()) <= now())
     or not exists (select 1 from public.staff s where s.id = a.staff_id and s.left_on is null) or (c.admin and not private.is_admin_staff(a.staff_id)) then
    return jsonb_build_object('ok', false, 'error', 'code_old');
  end if;
  update private.sign_in_codes set tries = tries + 1 where id = c.id;
  if t ~ '^[0-9]{6}$' then
    good := crypt(t, c.code_hash) = c.code_hash;
  elsif length(t) = 10 then
    update private.backup_codes set used_at = now() where account_id = a.id and used_at is null and (expires_at is null or expires_at > now()) and code_hash = private.token_hash(a.id::text || t);
    good := found;
    if good then
      left_ := private.backup_left(a.id);
      insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, 'Backup code used', 'accounts', a.id::text, a.full_name || ' · ' || left_ || ' left');
      perform private.tg_send((select telegram_chat_id from public.staff where id = a.staff_id), '🔐 <b>A backup code was used to sign in to your GID account.</b>' || E'\n' || left_ || ' left. Not you? Change your password now.');
    end if;
  end if;
  if not good then
    perform private.sign_in_note(a.id, 'wrong');
    return jsonb_build_object('ok', false, 'error', case when c.tries + 1 >= 5 then 'code_old' else 'code_wrong' end);
  end if;
  update private.sign_in_codes set done_at = now() where account_id = a.id and done_at is null;
  return private.finish_sign_in(a.id, c.used_temp, c.admin, p_device, p_info, null, true);
end $$;

-- Five new backup codes, shown once; the earlier ones stop working. Asks for the password again.
create or replace function public.gid_backup_codes(p_token text, p_password text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; codes text[] := '{}'; i int;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  if not private.needs_code(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    perform private.sign_in_note(acc, 'wrong_current');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  delete from private.backup_codes where account_id = acc;
  for i in 1..5 loop codes := codes || private.new_backup(acc, null); end loop;
  update private.accounts set code_since = coalesce(code_since, now()) where id = acc;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, 'Backup codes made', 'accounts', acc::text, a.full_name);
  perform private.tg_send((select telegram_chat_id from public.staff where id = a.staff_id), '🔐 <b>New backup codes were made for your GID account.</b>' || E'\nNot you? Change your password now.');
  return jsonb_build_object('ok', true, 'codes', to_jsonb(codes));
end $$;

-- Link my Telegram: people who type codes give their password too, so an open phone alone cannot move their codes
create or replace function public.gid_link_telegram(p_token text, p_password text, p_chat text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; chat text := btrim(coalesce(p_chat, ''));
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  if chat <> '' and chat !~ '^[0-9]{5,15}$' then return jsonb_build_object('ok', false, 'error', 'bad_chat'); end if;
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    perform private.sign_in_note(acc, 'wrong_current');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  update public.staff set telegram_chat_id = chat where id = a.staff_id;
  return jsonb_build_object('ok', true);
end $$;

-- My devices: end every other sign-in of the person who asks
create or replace function public.gid_sign_out_others() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); th text := private.req_token_hash(); acc uuid; dev text; n int;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select account_id, device_id into acc, dev from private.sessions where token_hash = th;
  update private.sessions set revoked_at = now() where account_id = acc and revoked_at is null and expires_at > now() and token_hash <> th;
  get diagnostics n = row_count;
  perform private.drop_trust(acc, th, true);
  update public.device_sessions set status = 'signed out', ended_at = now(), ended_by = me where staff_id = me and status = 'active' and id <> dev;   -- dev unknown: the list corrects itself, the sign-ins are ended above
  return jsonb_build_object('ok', true, 'ended', n);
end $$;

-- ---------- 4. the earlier functions, now with known devices ----------
create or replace function public.gid_session(p_token text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare acc uuid; a private.accounts%rowtype;
begin
  acc := private.session_account(p_token);
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  update private.sessions set last_seen = now() where token_hash = private.token_hash(p_token);
  select * into a from private.accounts where id = acc;
  return jsonb_build_object('ok', true, 'staff_id', a.staff_id, 'name', a.full_name, 'account_id', a.id,
    'login', coalesce(a.login_phone, a.login_email), 'must_change_password', coalesce(a.must_change_password, false), 'code_on', private.needs_code(a.staff_id),
    'backup_left', private.backup_left(a.id));
end $$;

create or replace function public.gid_reset_password(p_token text, p_account_id text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me text; acc uuid; a private.accounts%rowtype; pw text; b bytea; i int;
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';   -- no 0 O 1 l I
begin
  me := private.approver_staff(p_token);
  if me is null then
    return jsonb_build_object('ok', false, 'error', case when private.session_account(p_token) is null then 'no_session' else 'not_allowed' end);
  end if;
  begin acc := p_account_id::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'not_found'); end;
  select * into a from private.accounts where id = acc for update;
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if private.is_key_staff(a.staff_id) and not private.is_boss_staff(me) then return jsonb_build_object('ok', false, 'error', 'key_account'); end if;
  loop
    pw := ''; b := gen_random_bytes(64); i := 0;
    while length(pw) < 10 and i < 64 loop
      if get_byte(b, i) < 224 then pw := pw || substr(abc, get_byte(b, i) % 56 + 1, 1); end if;   -- 224 = 4 x 56, no bias
      i := i + 1;
    end loop;
    exit when length(pw) = 10 and private.pw_ok(pw);
  end loop;
  update private.accounts set pass_hash = crypt(pw, gen_salt('bf', 10)), must_change_password = true,
    failed_count = 0, locked_until = null, temp_hash = null, temp_expires = null where id = a.id;
  update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;
  perform private.drop_trust(a.id, null);
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, 'Password reset', 'accounts', a.id::text, a.full_name || ' · ' || coalesce(a.login_phone, a.login_email));
  return jsonb_build_object('ok', true, 'temp_password', pw);
end $$;

create or replace function public.gid_change_password(p_token text, p_old text, p_new text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare acc uuid; h text;
begin
  acc := private.session_account(p_token);
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select pass_hash into h from private.accounts where id = acc for update;
  -- five wrong tries in 15 minutes: wait (separate from the sign-in lock, so nobody outside can block a new password)
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_old, ''), h) <> h then
    perform private.sign_in_note(acc, 'wrong_current');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if not private.pw_ok(p_new) or crypt(p_new, h) = h then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  update private.accounts set pass_hash = crypt(p_new, gen_salt('bf', 10)), must_change_password = false, failed_count = 0, temp_hash = null, temp_expires = null where id = acc;
  update private.sessions set revoked_at = now()
  where account_id = acc and revoked_at is null and token_hash <> private.token_hash(p_token);
  perform private.drop_trust(acc, p_token);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gid_sign_out_person(p_staff text, p_why text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); th text := private.req_token_hash(); keep_dev text; n int; nm text; why text := nullif(left(btrim(coalesce(p_why, '')), 300), '');
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  if not private.is_admin_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  select name into nm from public.staff where id = p_staff;
  if nm is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select device_id into keep_dev from private.sessions where token_hash = th;
  update private.sessions set revoked_at = now()
  where revoked_at is null and expires_at > now() and token_hash <> th and account_id in (select id from private.accounts where staff_id = p_staff);
  get diagnostics n = row_count;
  perform private.drop_trust((select id from private.accounts where staff_id = p_staff and status = 'active' limit 1), (select t.token_hash from private.sessions t join private.accounts a on a.id = t.account_id where t.token_hash = th and a.staff_id = p_staff), true);
  update public.device_sessions set status = 'terminated', ended_at = now(), ended_by = me, ended_note = why
  where staff_id = p_staff and status = 'active' and not (p_staff = me and id = coalesce(keep_dev, ''));
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, 'Signed out device', 'device_sessions', p_staff, nm || ' · all phones and computers' || coalesce(' · ' || why, ''));
  return jsonb_build_object('ok', true, 'ended', n);
end $$;

create or replace function private.device_ended() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if new.status is distinct from 'active' and old.status = 'active' then
    with gone as (
      update private.sessions s set revoked_at = now()
      where (s.device_id = new.id or (s.device_id is null and new.status = 'terminated')) and s.revoked_at is null and s.token_hash is distinct from private.req_token_hash()
        and s.account_id in (select a.id from private.accounts a where a.staff_id = new.staff_id)
      returning s.trust_hash)
    update private.trusted_devices d set revoked_at = now() where d.revoked_at is null and d.token_hash in (select trust_hash from gone);
  end if;
  return null;
end $$;

create or replace function public.staff_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; own constant text[] := array['phone', 'telegram_user', 'telegram_chat_id'];
  pow constant text := '[\s,;]+'; was text[]; now_ text[];
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if tg_op = 'DELETE' then raise exception 'Staff records are never deleted. Use Remove staff.' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' and old.id = me and coalesce(btrim(new.telegram_chat_id), '') <> coalesce(btrim(old.telegram_chat_id), '') and public.gid_code_person(me) then
    raise exception 'Change your own Telegram in My account. It asks for your password.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.id is distinct from me and coalesce(btrim(new.telegram_chat_id), '') not in ('', coalesce(btrim(old.telegram_chat_id), '')) and public.gid_code_person(old.id) then
    raise exception 'Only this person can change this Telegram link.' using errcode = '42501';   -- their sign-in codes go there
  end if;
  if roles && array['MD', 'SYSADMIN'] then
    if tg_op = 'UPDATE' and new.id is distinct from old.id then raise exception 'The staff record number cannot change.' using errcode = '42501'; end if;
    return new;
  end if;
  if 'HR' = any (roles) then
    now_ := array(select distinct upper(t) from regexp_split_to_table(coalesce(new.tags, ''), pow) t where upper(t) in ('MD', 'SYSADMIN', 'BACKUPADMIN') order by 1);
    was := case when tg_op = 'UPDATE'
      then array(select distinct upper(t) from regexp_split_to_table(coalesce(old.tags, ''), pow) t where upper(t) in ('MD', 'SYSADMIN', 'BACKUPADMIN') order by 1)
      else '{}'::text[] end;
    if now_ is distinct from was then raise exception 'Only the MD or the System Admin can give or remove the MD, SYSADMIN and BACKUPADMIN roles.' using errcode = '42501'; end if;
    if tg_op = 'UPDATE' and new.id is distinct from old.id then raise exception 'The staff record number cannot change.' using errcode = '42501'; end if;
    -- temporary passwords and sign-in codes go to their own Telegram, so only they, the MD or the System Admin link it (v130: also HR)
    if tg_op = 'UPDATE' and old.id is distinct from me and coalesce(btrim(new.telegram_chat_id), '') <> coalesce(btrim(old.telegram_chat_id), '')
       and (cardinality(was) > 0 or public.gid_code_person(old.id))
       and not (cardinality(was) = 0 and coalesce(btrim(new.telegram_chat_id), '') = '' and new.left_on is not null and old.left_on is null) then   -- Remove staff empties the link
      raise exception 'Only this person, the MD or the System Admin can change this Telegram link.' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and cardinality(was) > 0 and new.left_on is distinct from old.left_on then
      raise exception 'Only the MD or the System Admin can remove or restore this person.' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and old.id = me and (to_jsonb(new) - own) = (to_jsonb(old) - own) then return new; end if;
  raise exception 'Only HR, the MD or the System Admin can change staff details.' using errcode = '42501';
end $$;

-- When the Telegram of the MD, an admin or HR is changed, the earlier Telegram is told
create or replace function private.telegram_moved() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if coalesce(btrim(old.telegram_chat_id), '') <> '' and new.telegram_chat_id is distinct from old.telegram_chat_id
     and exists (select 1 from private.code_staff c where c.staff_id = new.id) then
    perform private.tg_send(old.telegram_chat_id, '🔐 <b>The Telegram of your GID account was changed.</b>' || E'\nSign-in codes no longer come here. Not you? Tell the MD or the System Admin now.');
  end if;
  return null;
end $$;
drop trigger if exists telegram_moved on public.staff;
create trigger telegram_moved after update of telegram_chat_id on public.staff for each row execute function private.telegram_moved();

-- Remembers who got one of the four roles. Somebody who left starts again with unknown devices.
create or replace function private.code_staff_note() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if private.needs_code(new.id) then insert into private.code_staff (staff_id) values (new.id) on conflict do nothing; end if;
  if new.left_on is not null then
    update private.trusted_devices set revoked_at = now() where revoked_at is null and account_id in (select id from private.accounts where staff_id = new.id);
    -- somebody who comes back needs a code again, also when no code was used before
    update private.accounts set code_since = now() where staff_id = new.id and code_since is null and private.needs_code(new.id);
  end if;
  return null;
end $$;
drop trigger if exists code_staff_note on public.staff;
create trigger code_staff_note after insert or update of tags, left_on on public.staff for each row execute function private.code_staff_note();

-- A disabled account (for example a lost phone) starts again with unknown devices
create or replace function private.account_closed() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if new.status is distinct from 'active' then update private.trusted_devices set revoked_at = now() where account_id = new.id and revoked_at is null; end if;
  return null;
end $$;
drop trigger if exists account_closed on private.accounts;
create trigger account_closed after update of status on private.accounts for each row execute function private.account_closed();

revoke all on function private.needs_code(text), private.backup_left(uuid), private.new_backup(uuid, timestamptz), private.code_staff_note(), private.account_closed(), private.trust_of(uuid, text), private.drop_trust(uuid, text, boolean), private.tg_send(text, text), private.info_txt(text),
  private.ask_code(uuid, boolean, boolean, text, text), private.finish_sign_in(uuid, boolean, boolean, text, text, text, boolean), private.give_code(text),
  private.sign_in(text, text, text, text, text, boolean), private.telegram_moved() from public;
revoke all on function public.gid_sign_in(text, text, text, text, text), public.gid_admin_sign_in(text, text, text, text, text), public.gid_sign_in_code(text, text, text, text),
  public.gid_backup_codes(text, text), public.gid_link_telegram(text, text, text), public.gid_code_person(text), public.gid_sign_out_others() from public;
grant execute on function public.gid_sign_in(text, text, text, text, text), public.gid_admin_sign_in(text, text, text, text, text), public.gid_sign_in_code(text, text, text, text),
  public.gid_backup_codes(text, text), public.gid_link_telegram(text, text, text), public.gid_code_person(text), public.gid_sign_out_others() to anon, authenticated;

notify pgrst, 'reload schema';

-- Check: who types a code, and whether a code can reach their own Telegram. Anyone with "f" links it first, or makes backup codes.
select s.name, coalesce(btrim(s.telegram_chat_id), '') ~ '^[0-9]+$' as telegram_linked from public.staff s
where s.left_on is null and private.needs_code(s.id) and exists (select 1 from private.accounts a where a.staff_id = s.id and a.status = 'active') order by 1;
