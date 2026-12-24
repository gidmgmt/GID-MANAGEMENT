-- GID Management System - update for version 129: stronger sign-in, step 1 (approved by Jack, 24 Dec 2026).
--   Devices:      signing a device out ends its sign-in on the server at once. Only the System Admin and the backup admin sign out
--                 or rename another person's device. gid_sign_out_person ends every sign-in of one person (lost phone).
--   Activity log: lines are only added, always under the name of the person who is signed in.
--   Key accounts: the accounts of the MD, System Admin and backup admin are reset, approved, disabled and removed only by the MD / System Admin.
--                 "Forgot password" for them goes to their own Telegram.
--   Temporary password: opens only the "choose a new password" screen until it is changed.
--   Wrong tries:  kept 90 days in private.sign_in_log; 30 wrong tries from one internet connection in 15 minutes pause sign-in from it.
-- Nobody is signed out by this file. Works with app versions 127 to 129. Needs update-v26, v27, v29 and v123. Safe to run twice.
-- To go back: supabase/undo-v129.sql.

-- ---------- 1. small helpers ----------
create or replace function private.req_token_hash() returns text
language plpgsql stable set search_path = pg_catalog, private, pg_temp as $$
declare t text;
begin
  t := nullif(btrim(current_setting('request.headers', true)::json ->> 'x-gid-session'), '');
  return case when t is null then null else private.token_hash(t) end;
exception when others then return null;
end $$;

-- The internet address of the caller, as reported by the network in front of the database (null when unknown)
create or replace function private.req_ip() returns text
language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare h json;
begin
  h := current_setting('request.headers', true)::json;
  return left(nullif(btrim(h ->> 'cf-connecting-ip'), ''), 60);
exception when others then return null;
end $$;

-- Key accounts = MD, System Admin, backup admin. Boss = MD, System Admin.
create or replace function private.is_key_staff(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select exists (select 1 from public.staff s where s.id = p_staff and (private.has_tag(s.tags, 'MD') or private.has_tag(s.tags, 'SYSADMIN') or private.has_tag(s.tags, 'BACKUPADMIN')))
$$;
create or replace function private.is_boss_staff(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select exists (select 1 from public.staff s where s.id = p_staff and s.left_on is null and (private.has_tag(s.tags, 'MD') or private.has_tag(s.tags, 'SYSADMIN')))
$$;

-- The account of a sign-in that may read and change data: not while a temporary password still has to be changed
create or replace function private.session_ready(p_token text) returns uuid
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select a.id from private.accounts a where a.id = private.session_account(p_token) and not coalesce(a.must_change_password, false)
$$;

-- ---------- 2. sign-in tries ----------
create table if not exists private.sign_in_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  account_id uuid,
  ip text,
  result text not null
);
create index if not exists sign_in_log_ip on private.sign_in_log (ip, at desc);
create index if not exists sign_in_log_at on private.sign_in_log (at);
alter table private.sign_in_log enable row level security;
revoke all on private.sign_in_log from public, anon, authenticated;

create or replace function private.sign_in_note(p_account uuid, p_result text) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if p_result = 'ip_limit' then
    -- one line per connection and hour, here and in the activity log
    if exists (select 1 from private.sign_in_log where ip = private.req_ip() and result = 'ip_limit' and at > now() - interval '1 hour') then return; end if;
    insert into public.audit_log (at, action, tbl, record_id, summary)
    values (now(), 'Sign-in paused', 'accounts', '', 'Too many wrong passwords from one internet connection');
  end if;
  insert into private.sign_in_log (account_id, ip, result) values (p_account, private.req_ip(), left(p_result, 30));
  delete from private.sign_in_log where at < now() - interval '90 days';
end $$;

-- Minutes to wait when this connection has 30 or more wrong tries in the last 15 minutes, else 0
create or replace function private.sign_in_wait() returns int
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce((select greatest(1, ceil(extract(epoch from (l.at + interval '15 minutes' - now())) / 60)::int)
    from private.sign_in_log l where l.ip = private.req_ip() and l.result = 'wrong' and l.at > now() - interval '15 minutes'
    order by l.at desc offset 29 limit 1), 0)
$$;

-- One more wrong password for this account; the fifth locks it for 15 minutes and is written in the activity log
create or replace function private.wrong_password(p_account uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare a private.accounts%rowtype;
begin
  select * into a from private.accounts where id = p_account for update;
  if coalesce(a.failed_count, 0) + 1 >= 5 then
    update private.accounts set failed_count = 0, locked_until = now() + interval '15 minutes' where id = a.id;
    insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
    values (now(), a.staff_id, 'Account locked', 'accounts', a.id::text, a.full_name || ' · 5 wrong passwords, locked for 15 minutes');
  else
    update private.accounts set failed_count = coalesce(failed_count, 0) + 1 where id = a.id;
  end if;
end $$;

revoke all on function private.req_token_hash(), private.req_ip(), private.is_key_staff(text), private.is_boss_staff(text), private.session_ready(text),
  private.sign_in_note(uuid, text), private.sign_in_wait(), private.wrong_password(uuid) from public;

-- ---------- 3. the sign-in functions, with the rules above (the rest is unchanged) ----------
create or replace function public.gid_sign_in(p_login text, p_password text, p_device text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; st_left date; st_found boolean; tok text; exp timestamptz; used_temp boolean := false; wait_min int;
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
  if used_temp then
    update private.accounts set pass_hash = a.temp_hash, temp_hash = null, temp_expires = null, must_change_password = true where id = a.id;
    update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;   -- the other phones ask for the new password
    a.must_change_password := true;
  end if;
  perform private.sign_in_note(a.id, 'ok');
  tok := encode(gen_random_bytes(32), 'hex');
  exp := private.gid_next_cutoff();
  insert into private.sessions (token_hash, account_id, created_at, expires_at, last_seen, device_id)
  values (private.token_hash(tok), a.id, now(), exp, now(), nullif(left(btrim(coalesce(p_device, '')), 100), ''));
  update private.accounts set last_sign_in = now() where id = a.id;
  return jsonb_build_object('ok', true, 'token', tok, 'staff_id', a.staff_id, 'name', a.full_name,
    'must_change_password', coalesce(a.must_change_password, false), 'expires_at', exp);
end $$;

create or replace function private.approver_staff(p_token text) returns text
language sql stable security definer set search_path = public, private, extensions as $$
  select st.id
  from private.accounts a join public.staff st on st.id = a.staff_id
  where a.id = private.session_ready(p_token)
    and (private.has_tag(st.tags, 'HR') or private.has_tag(st.tags, 'SYSADMIN')
         or private.has_tag(st.tags, 'BACKUPADMIN') or private.has_tag(st.tags, 'MD'))
$$;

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
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, 'Password reset', 'accounts', a.id::text, a.full_name || ' · ' || coalesce(a.login_phone, a.login_email));
  return jsonb_build_object('ok', true, 'temp_password', pw);
end $$;

create or replace function public.gid_decide_account(p_token text, p_account_id text, p_action text, p_staff_id text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me text; acc uuid; a private.accounts%rowtype; act text := lower(btrim(coalesce(p_action, ''))); sid text; label text; new_status text;
begin
  me := private.approver_staff(p_token);
  if me is null then
    return jsonb_build_object('ok', false, 'error', case when private.session_account(p_token) is null then 'no_session' else 'not_allowed' end);
  end if;
  if act not in ('approve', 'reject', 'disable', 'enable') then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  begin acc := p_account_id::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'not_found'); end;
  select * into a from private.accounts where id = acc for update;
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if a.id = private.session_account(p_token) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if (private.is_key_staff(a.staff_id) or (act = 'approve' and private.is_key_staff(btrim(coalesce(p_staff_id, ''))))) and not private.is_boss_staff(me) then
    return jsonb_build_object('ok', false, 'error', 'key_account');
  end if;
  if act in ('approve', 'enable') and a.login_phone is null and a.login_email is null then
    return jsonb_build_object('ok', false, 'error', 'released');   -- v24
  end if;

  if act = 'approve' or (act = 'enable' and a.staff_id is not null) then
    sid := case when act = 'approve' then btrim(coalesce(p_staff_id, '')) else a.staff_id end;
    if not exists (select 1 from public.staff where id = sid and left_on is null) then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if exists (select 1 from private.accounts where staff_id = sid and status = 'active' and id <> a.id) then
      return jsonb_build_object('ok', false, 'error', 'exists');
    end if;
    new_status := 'active';
  elsif act = 'enable' then
    new_status := 'pending';
  elsif act = 'reject' then
    new_status := 'rejected';
  else
    new_status := 'disabled';
  end if;

  begin
    update private.accounts set status = new_status, staff_id = coalesce(sid, staff_id), decided_by = me, decided_at = now(),
      failed_count = case when new_status = 'active' then 0 else failed_count end,
      locked_until = case when new_status = 'active' then null else locked_until end
    where id = a.id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end;
  if new_status in ('rejected', 'disabled') then
    update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;
  end if;

  label := case act when 'approve' then 'Account approved' when 'reject' then 'Account rejected'
                    when 'disable' then 'Account disabled' else 'Account enabled' end;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, label, 'accounts', a.id::text,
          a.full_name || ' · ' || coalesce(a.login_phone, a.login_email, a.old_login_phone, a.old_login_email)
          || case when new_status = 'active' then ' → staff ' || coalesce(sid, a.staff_id) else '' end);
  return jsonb_build_object('ok', true, 'status', new_status);
end $$;

create or replace function public.gid_remove_account(p_token text, p_account_id text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me_acc uuid; me text; a private.accounts%rowtype; acc uuid;
begin
  me_acc := private.session_ready(p_token);
  if me_acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select staff_id into me from private.accounts where id = me_acc;
  if not private.is_admin_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  begin acc := p_account_id::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'not_found'); end;
  select * into a from private.accounts where id = acc for update;
  if a.id is null or a.removed_at is not null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if private.is_key_staff(a.staff_id) and not private.is_boss_staff(me) then return jsonb_build_object('ok', false, 'error', 'key_account'); end if;
  if a.status not in ('disabled', 'rejected') then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  update private.accounts set removed_at = now(), removed_by = me,
    old_login_phone = coalesce(login_phone, old_login_phone), old_login_email = coalesce(login_email, old_login_email),
    login_phone = null, login_email = null, released_at = coalesce(released_at, now()), temp_hash = null, temp_expires = null
  where id = a.id;
  update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, 'Account removed', 'accounts', a.id::text, a.full_name || ' · ' || coalesce(a.login_phone, a.login_email, a.old_login_phone, a.old_login_email, ''));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gid_forgot_password(p_login text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; temp text := ''; i int; chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  tok text; app text; em_key text; em_to text; em_from text; who text; staff_name text; sent text := ''; msg text; c record; own_chat text; key_acc boolean := false; b bytea;
begin
  n := private.norm_login(p_login);
  if n.kind is null then return jsonb_build_object('ok', false, 'error', 'invalid_login'); end if;
  select * into a from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val) for update;
  -- The answer is the same whether or not the account exists, so nobody can test which numbers have accounts.
  if a.id is null or a.status <> 'active' then return jsonb_build_object('ok', true); end if;
  -- at most 3 requests an hour for one account
  if a.reset_window is not null and a.reset_window > now() - interval '1 hour' and coalesce(a.reset_count, 0) >= 3 then
    return jsonb_build_object('ok', true);
  end if;
  b := gen_random_bytes(64); i := 0;
  while length(temp) < 10 and i < 64 loop
    if get_byte(b, i) < 216 then temp := temp || substr(chars, get_byte(b, i) % 54 + 1, 1); end if;
    i := i + 1;
  end loop;
  temp := temp || (2 + get_byte(gen_random_bytes(1), 0) % 8)::text;   -- always has a number
  update private.accounts set temp_hash = crypt(temp, gen_salt('bf', 10)), temp_expires = now() + interval '24 hours',
    reset_count = case when reset_window is not null and reset_window > now() - interval '1 hour' then coalesce(reset_count, 0) + 1 else 1 end,
    reset_window = case when reset_window is not null and reset_window > now() - interval '1 hour' then reset_window else now() end
  where id = a.id;
  select name, nullif(btrim(coalesce(telegram_chat_id, '')), '') into staff_name, own_chat from public.staff where id = a.staff_id;
  -- MD, System Admin, backup admin: only to their own Telegram. Without one, to the other MD / System Admin (not by email).
  key_acc := private.is_key_staff(a.staff_id);
  who := coalesce(staff_name, a.full_name) || ' (' || coalesce('0' || substr(a.login_phone, 4), a.login_email) || ')';
  msg := 'Password reset request: ' || who || '. Temporary password: ' || temp
      || ' . It works for 24 hours and must be changed at first sign-in. Check that the request really came from this person, then give it to them in person.';
  -- email to the System Admin (Resend), if set up
  select value into em_key from private.settings where key = 'email_api_key';
  select value into em_to from private.settings where key = 'admin_email';
  select value into em_from from private.settings where key = 'email_from';
  if not key_acc and coalesce(btrim(em_key), '') <> '' and coalesce(btrim(em_to), '') <> '' then
    perform net.http_post(url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || btrim(em_key), 'Content-Type', 'application/json'),
      body := jsonb_build_object('from', coalesce(nullif(btrim(em_from), ''), 'GID Management <onboarding@resend.dev>'), 'to', jsonb_build_array(btrim(em_to)),
        'subject', 'GID: password reset for ' || coalesce(staff_name, a.full_name),
        'text', msg || E'\n\nIf this person did not ask, ignore this email: their current password still works.'));
    sent := 'email';
  end if;
  -- Telegram to every System Admin / backup admin who linked Telegram
  select value into tok from private.settings where key = 'telegram_bot_token';
  if coalesce(btrim(tok), '') <> '' and tok not like 'PASTE%' then
    for c in select telegram_chat_id, id = a.staff_id as self from public.staff where left_on is null and coalesce(btrim(telegram_chat_id), '') <> ''
             and case when not key_acc then private.has_tag(tags, 'SYSADMIN') or private.has_tag(tags, 'BACKUPADMIN')
                      when own_chat is not null then id = a.staff_id
                      else private.is_boss_staff(id) end loop
      perform net.http_post(url := 'https://api.telegram.org/bot' || btrim(tok) || '/sendMessage',
        body := jsonb_build_object('chat_id', btrim(c.telegram_chat_id), 'parse_mode', 'HTML',
          'text', '🔑 <b>PASSWORD RESET · ' || tg_esc(coalesce(staff_name, a.full_name)) || '</b>' || E'\n' || tg_esc(who)
            || E'\nTemporary password: <code>' || temp || '</code>' || E'\nWorks for 24 hours; must be changed at first sign-in.'
            || case when key_acc and c.self then E'\nIf you did not ask for this, ignore it and tell the System Admin: your current password still works.'
                    else E'\nCheck it is really them, then give it in person.' end));
      sent := case when sent = '' then 'telegram' else sent || '+telegram' end;
    end loop;
  end if;
  -- a record without the password
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), a.staff_id, 'Password reset requested', 'accounts', a.id::text, who || case when key_acc and own_chat is not null then ' · sent to the person''s own Telegram: ' else ' · sent to the System Admin by ' end || coalesce(nullif(sent, ''), 'nothing (no email or Telegram set up)'));
  return jsonb_build_object('ok', true);
exception when others then
  return jsonb_build_object('ok', true);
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
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gid_req_staff() returns text
language plpgsql stable security definer set search_path = public, private, extensions as $$
declare t text; a uuid; s text;
begin
  begin
    t := nullif(btrim(current_setting('request.headers', true)::json ->> 'x-gid-session'), '');
  exception when others then return null;
  end;
  if t is null then return null; end if;
  a := private.session_ready(t);
  if a is null then return null; end if;
  select staff_id into s from private.accounts where id = a;
  return s;
end $$;

create or replace function public.gid_files_check(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare acc uuid; st text;
begin
  acc := private.session_ready(p_token);
  if acc is null then return null; end if;
  select a.staff_id into st from private.accounts a join public.staff s on s.id = a.staff_id
  where a.id = acc and a.status = 'active' and s.left_on is null;
  if st is null then return null; end if;
  return jsonb_build_object('staff', st, 'admin', private.is_admin_staff(st));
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
    -- v129: temporary passwords of these three go to their own Telegram, so only they, the MD or the System Admin link it
    if tg_op = 'UPDATE' and old.id is distinct from me and cardinality(was) > 0 and coalesce(btrim(new.telegram_chat_id), '') <> ''
       and new.telegram_chat_id is distinct from old.telegram_chat_id then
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

-- ---------- 4. devices ----------
create or replace function public.device_beat(p_id text, p_staff text, p_name text, p_os text, p_browser text, p_kind text, p_ua text)
returns text language plpgsql security definer set search_path = public, private, extensions as $$
declare st text; owner_ text; me text; th text; mine uuid;
begin
  me := public.gid_req_staff();
  th := private.req_token_hash();
  if me is null then
    -- the sign-in was ended (here or by the System Admin): the app on this device signs out within a minute
    select status into st from public.device_sessions where id = p_id;
    if st is not null and st <> 'active' then return st; end if;
    if th is not null and not exists (select 1 from private.sessions s join private.accounts a on a.id = s.account_id join public.staff p on p.id = a.staff_id
      where s.token_hash = th and s.revoked_at is null and s.expires_at > now() and a.status = 'active' and p.left_on is null) then return 'signed out'; end if;
    return 'active';
  end if;
  if coalesce(btrim(p_id), '') = '' or length(p_id) > 100 then return 'active'; end if;
  select account_id into mine from private.sessions where token_hash = th;
  select status, staff_id into st, owner_ from public.device_sessions where id = p_id;
  if st is not null and st <> 'active' then return st; end if;
  -- a device that may still be in use by someone else is never taken over: the app then makes a new device id
  if owner_ is distinct from me and exists (select 1 from private.sessions s join private.accounts a on a.id = s.account_id
    where a.staff_id = owner_ and a.id <> mine and s.revoked_at is null and s.expires_at > now() and coalesce(s.device_id, p_id) = p_id) then
    return 'new id';
  end if;
  insert into public.device_sessions (id, staff_id, device_name, os, browser, kind, user_agent, first_seen, last_seen, status)
  values (p_id, me, left(p_name, 100), left(p_os, 60), left(p_browser, 60), left(p_kind, 30), left(p_ua, 300), now(), now(), 'active')
  on conflict (id) do update set staff_id = excluded.staff_id, device_name = excluded.device_name, os = excluded.os, browser = excluded.browser,
    kind = excluded.kind, user_agent = excluded.user_agent, last_seen = now()
  where public.device_sessions.status = 'active';
  -- the sign-in belongs to this device, so signing the device out ends it here too
  update private.sessions set device_id = p_id where token_hash = th and device_id is distinct from p_id;
  return 'active';
end $$;

create or replace function public.device_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; adm boolean; own constant text[] := array['label', 'status', 'ended_at', 'ended_by', 'ended_note'];
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  me := public.gid_req_staff(); adm := public.gid_req_roles() && array['SYSADMIN', 'BACKUPADMIN'];
  if tg_op <> 'UPDATE' then raise exception 'Devices are listed by the system only.' using errcode = '42501'; end if;
  if me is null or not (adm or old.staff_id = me) then raise exception 'Only the System Admin can change another person''s device.' using errcode = '42501'; end if;
  if (to_jsonb(new) - own) is distinct from (to_jsonb(old) - own) then raise exception 'These device details cannot be changed.' using errcode = '42501'; end if;
  if new.status is distinct from old.status then
    if old.status is distinct from 'active' then raise exception 'This device is already signed out.' using errcode = '42501'; end if;
    if new.status not in ('signed out', 'terminated') or (new.status = 'terminated' and not adm) then raise exception 'This device status is not allowed.' using errcode = '42501'; end if;
    new.ended_at := now(); new.ended_by := me; new.ended_note := left(new.ended_note, 300);
  else
    new.ended_at := old.ended_at; new.ended_by := old.ended_by; new.ended_note := old.ended_note;
  end if;
  new.label := left(new.label, 100);
  return new;
end $$;
drop trigger if exists device_guard on public.device_sessions;
create trigger device_guard before insert or update or delete on public.device_sessions for each row execute function public.device_guard();

-- Signing a device out ends its sign-in. When an admin does it, sign-ins of this person that are not linked to a device yet end too,
-- because one of them can be this device. (The caller's own sign-in is ended by the app itself a moment later.)
create or replace function private.device_ended() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if new.status is distinct from 'active' and old.status = 'active' then
    update private.sessions s set revoked_at = now()
    where (s.device_id = new.id or (s.device_id is null and new.status = 'terminated')) and s.revoked_at is null and s.token_hash is distinct from private.req_token_hash()
      and s.account_id in (select a.id from private.accounts a where a.staff_id = new.staff_id);
  end if;
  return null;
end $$;
revoke all on function private.device_ended() from public;
drop trigger if exists device_ended on public.device_sessions;
create trigger device_ended after update of status on public.device_sessions for each row execute function private.device_ended();

-- Each person sees their own devices; the MD, System Admin and backup admin see all
drop policy if exists "own devices" on public.device_sessions;
create policy "own devices" on public.device_sessions as restrictive for select to anon, authenticated
  using (staff_id = (select public.gid_req_staff()) or (select public.gid_req_roles()) && array['MD', 'SYSADMIN', 'BACKUPADMIN']);

-- Lost phone: end every sign-in of one person (the caller's own current sign-in stays)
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
  update public.device_sessions set status = 'terminated', ended_at = now(), ended_by = me, ended_note = why
  where staff_id = p_staff and status = 'active' and not (p_staff = me and id = coalesce(keep_dev, ''));
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, 'Signed out device', 'device_sessions', p_staff, nm || ' · all phones and computers' || coalesce(' · ' || why, ''));
  return jsonb_build_object('ok', true, 'ended', n);
end $$;
revoke all on function public.gid_sign_out_person(text, text) from public;
grant execute on function public.gid_sign_out_person(text, text) to anon, authenticated;

-- ---------- 5. activity log: lines are only added, under the name of the person who is signed in ----------
create or replace function public.audit_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op <> 'INSERT' then raise exception 'The activity log cannot be changed.' using errcode = '42501'; end if;
  if new.tbl = 'accounts' then raise exception 'Account lines are written by the system only.' using errcode = '42501'; end if;
  new.actor_id := public.gid_req_staff();
  -- changes made without internet arrive later, at most 7 days
  if new.at is null or new.at > now() + interval '10 minutes' or new.at < now() - interval '8 days' then new.at := now(); end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists audit_guard on public.audit_log;
create trigger audit_guard before insert or update or delete on public.audit_log for each row execute function public.audit_guard();

-- Temporary passwords asked for before this update went to more people: the MD and the admins ask again if they still need one
update private.accounts set temp_hash = null, temp_expires = null where temp_hash is not null and private.is_key_staff(staff_id);

notify pgrst, 'reload schema';

-- Check: three rows, audit_guard, device_ended and device_guard, all enabled ("O")
select tgrelid::regclass::text as on_table, tgname, tgenabled from pg_trigger where tgname in ('audit_guard', 'device_guard', 'device_ended') order by 2;
