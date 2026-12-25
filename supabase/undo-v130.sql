-- GID Management System - takes away update-v130.sql: no code and no new-device alerts; the rules of version 129 stay. Nobody is signed out.
-- The v130 app works with and without the update.
drop trigger if exists telegram_moved on public.staff;
drop function if exists private.telegram_moved();
drop trigger if exists code_staff_note on public.staff;
drop function if exists private.code_staff_note();
drop trigger if exists account_closed on private.accounts;
drop function if exists private.account_closed();
drop function if exists public.gid_link_telegram(text, text, text);
drop function if exists public.gid_sign_in(text, text, text, text, text);
drop function if exists public.gid_admin_sign_in(text, text, text, text, text);
drop function if exists public.gid_sign_in_code(text, text, text, text);
drop function if exists public.gid_backup_codes(text, text);
drop function if exists public.gid_sign_out_others();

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

create or replace function public.gid_admin_sign_in(p_login text, p_password text, p_device text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare r jsonb;
begin
  r := public.gid_sign_in(p_login, p_password, p_device);
  if coalesce((r ->> 'ok')::boolean, false) then
    if not private.is_admin_staff(r ->> 'staff_id') then
      update private.sessions set revoked_at = now() where token_hash = private.token_hash(r ->> 'token');
      return jsonb_build_object('ok', false, 'error', 'not_admin');
    end if;
    insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
    values (now(), r ->> 'staff_id', 'Administrator sign-in', 'accounts', r ->> 'staff_id', coalesce(nullif(left(btrim(coalesce(p_device, '')), 60), ''), 'device not named'));
    r := r || jsonb_build_object('admin', true);
  end if;
  return r;
end $$;

create or replace function public.gid_session(p_token text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare acc uuid; a private.accounts%rowtype;
begin
  acc := private.session_account(p_token);
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  update private.sessions set last_seen = now() where token_hash = private.token_hash(p_token);
  select * into a from private.accounts where id = acc;
  return jsonb_build_object('ok', true, 'staff_id', a.staff_id, 'name', a.full_name, 'account_id', a.id,
    'login', coalesce(a.login_phone, a.login_email), 'must_change_password', coalesce(a.must_change_password, false));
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
    update private.sessions s set revoked_at = now()
    where (s.device_id = new.id or (s.device_id is null and new.status = 'terminated')) and s.revoked_at is null and s.token_hash is distinct from private.req_token_hash()
      and s.account_id in (select a.id from private.accounts a where a.staff_id = new.staff_id);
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

drop function if exists private.sign_in(text, text, text, text, text, boolean);
drop function if exists private.finish_sign_in(uuid, boolean, boolean, text, text, text, boolean);
drop function if exists private.ask_code(uuid, boolean, boolean, text, text);
drop function if exists private.give_code(text);
drop function if exists private.new_backup(uuid, timestamptz);
drop function if exists private.backup_left(uuid);
drop function if exists public.gid_code_person(text);
drop function if exists private.trust_of(uuid, text);
drop function if exists private.drop_trust(uuid, text, boolean);
drop function if exists private.tg_send(text, text);
drop function if exists private.info_txt(text);
drop function if exists private.needs_code(text);
-- The tables private.trusted_devices, sign_in_codes, backup_codes and code_staff are kept.
notify pgrst, 'reload schema';
-- Known devices end here: a phone lost in between must not be known again if the update is put back.
update private.trusted_devices set revoked_at = now() where revoked_at is null;
