-- GID Management System - takes away update-v129.sql: the sign-in functions of versions 20 to 123 come back. No data is changed.
-- The v129 app works with and without the update ("Sign out all phones" then says that the database must be updated).
drop trigger if exists audit_guard on public.audit_log;
drop trigger if exists device_guard on public.device_sessions;
drop trigger if exists device_ended on public.device_sessions;
drop policy if exists "own devices" on public.device_sessions;
drop function if exists public.gid_sign_out_person(text, text);
drop function if exists public.audit_guard();
drop function if exists public.device_guard();
drop function if exists private.device_ended();

create or replace function public.gid_sign_in(p_login text, p_password text, p_device text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; st_left date; st_found boolean; tok text; exp timestamptz; used_temp boolean := false;
begin
  delete from private.sessions where expires_at < now() - interval '7 days';
  n := private.norm_login(p_login);
  if n.kind is not null then
    select * into a from private.accounts
    where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)
    for update;
  end if;
  if a.id is null then
    perform crypt(coalesce(p_password, ''), gen_salt('bf', 10));
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if a.locked_until is not null and a.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'locked',
      'minutes', greatest(1, ceil(extract(epoch from (a.locked_until - now())) / 60)::int));
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    if a.temp_hash is not null and a.temp_expires > now() and crypt(coalesce(p_password, ''), a.temp_hash) = a.temp_hash then
      used_temp := true;   -- v27: the temporary password from "Forgot password"
    else
      if coalesce(a.failed_count, 0) + 1 >= 5 then
        update private.accounts set failed_count = 0, locked_until = now() + interval '15 minutes' where id = a.id;
      else
        update private.accounts set failed_count = coalesce(failed_count, 0) + 1 where id = a.id;
      end if;
      return jsonb_build_object('ok', false, 'error', 'wrong');
    end if;
  end if;
  update private.accounts set failed_count = 0, locked_until = null where id = a.id;
  if a.status <> 'active' then return jsonb_build_object('ok', false, 'error', a.status); end if;
  select true, left_on into st_found, st_left from public.staff where id = a.staff_id;
  if st_found is null or st_left is not null then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;
  if used_temp then
    update private.accounts set pass_hash = a.temp_hash, temp_hash = null, temp_expires = null, must_change_password = true where id = a.id;
    a.must_change_password := true;
  end if;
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
  where a.id = private.session_account(p_token)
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
  loop
    pw := ''; b := gen_random_bytes(64); i := 0;
    while length(pw) < 10 and i < 64 loop
      if get_byte(b, i) < 224 then pw := pw || substr(abc, get_byte(b, i) % 56 + 1, 1); end if;   -- 224 = 4 x 56, no bias
      i := i + 1;
    end loop;
    exit when length(pw) = 10 and private.pw_ok(pw);
  end loop;
  update private.accounts set pass_hash = crypt(pw, gen_salt('bf', 10)), must_change_password = true,
    failed_count = 0, locked_until = null where id = a.id;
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
  me_acc := private.session_account(p_token);
  if me_acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select staff_id into me from private.accounts where id = me_acc;
  if not private.is_admin_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  begin acc := p_account_id::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'not_found'); end;
  select * into a from private.accounts where id = acc for update;
  if a.id is null or a.removed_at is not null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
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
  tok text; app text; em_key text; em_to text; em_from text; who text; staff_name text; sent text := ''; msg text; c record;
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
  for i in 1..10 loop temp := temp || substr(chars, 1 + floor(random() * length(chars))::int, 1); end loop;
  temp := temp || (2 + floor(random() * 8))::int::text;   -- always has a number
  update private.accounts set temp_hash = crypt(temp, gen_salt('bf', 10)), temp_expires = now() + interval '24 hours',
    reset_count = case when reset_window is not null and reset_window > now() - interval '1 hour' then coalesce(reset_count, 0) + 1 else 1 end,
    reset_window = case when reset_window is not null and reset_window > now() - interval '1 hour' then reset_window else now() end
  where id = a.id;
  select name into staff_name from public.staff where id = a.staff_id;
  who := coalesce(staff_name, a.full_name) || ' (' || coalesce('0' || substr(a.login_phone, 4), a.login_email) || ')';
  msg := 'Password reset request: ' || who || '. Temporary password: ' || temp
      || ' . It works for 24 hours and must be changed at first sign-in. Check that the request really came from this person, then give it to them in person.';
  -- email to the System Admin (Resend), if set up
  select value into em_key from private.settings where key = 'email_api_key';
  select value into em_to from private.settings where key = 'admin_email';
  select value into em_from from private.settings where key = 'email_from';
  if coalesce(btrim(em_key), '') <> '' and coalesce(btrim(em_to), '') <> '' then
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
    for c in select telegram_chat_id from public.staff where left_on is null and coalesce(btrim(telegram_chat_id), '') <> ''
             and (private.has_tag(tags, 'SYSADMIN') or private.has_tag(tags, 'BACKUPADMIN')) loop
      perform net.http_post(url := 'https://api.telegram.org/bot' || btrim(tok) || '/sendMessage',
        body := jsonb_build_object('chat_id', btrim(c.telegram_chat_id), 'parse_mode', 'HTML',
          'text', '🔑 <b>PASSWORD RESET · ' || tg_esc(coalesce(staff_name, a.full_name)) || '</b>' || E'\n' || tg_esc(who)
            || E'\nTemporary password: <code>' || temp || '</code>' || E'\nWorks for 24 hours; must be changed at first sign-in.'
            || E'\nCheck it is really them, then give it in person.'));
      sent := case when sent = '' then 'telegram' else sent || '+telegram' end;
    end loop;
  end if;
  -- a record without the password
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), a.staff_id, 'Password reset requested', 'accounts', a.id::text, who || ' · sent to the System Admin by ' || coalesce(nullif(sent, ''), 'nothing (no email or Telegram set up)'));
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
  if crypt(coalesce(p_old, ''), h) <> h then return jsonb_build_object('ok', false, 'error', 'wrong'); end if;
  if not private.pw_ok(p_new) then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  update private.accounts set pass_hash = crypt(p_new, gen_salt('bf', 10)), must_change_password = false where id = acc;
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
  a := private.session_account(t);
  if a is null then return null; end if;
  select staff_id into s from private.accounts where id = a;
  return s;
end $$;

create or replace function public.gid_files_check(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare acc uuid; st text;
begin
  acc := private.session_account(p_token);
  if acc is null then return null; end if;
  select a.staff_id into st from private.accounts a join public.staff s on s.id = a.staff_id
  where a.id = acc and a.status = 'active' and s.left_on is null;
  if st is null then return null; end if;
  return jsonb_build_object('staff', st, 'admin', private.is_admin_staff(st));
end $$;

create or replace function public.device_beat(p_id text, p_staff text, p_name text, p_os text, p_browser text, p_kind text, p_ua text)
returns text language plpgsql security definer set search_path to 'public' as $$
declare st text;
begin
  if public.gid_req_staff() is null then return 'active'; end if;   -- v26: nothing is written for someone not signed in
  select status into st from public.device_sessions where id = p_id;
  if st is not null and st <> 'active' then return st; end if;
  insert into public.device_sessions (id, staff_id, device_name, os, browser, kind, user_agent, first_seen, last_seen, status)
  values (p_id, p_staff, p_name, p_os, p_browser, p_kind, left(p_ua, 300), now(), now(), 'active')
  on conflict (id) do update set staff_id = excluded.staff_id, device_name = excluded.device_name, os = excluded.os, browser = excluded.browser,
    kind = excluded.kind, user_agent = excluded.user_agent, last_seen = now()
  where public.device_sessions.status = 'active';
  return 'active';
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
    return new;
  end if;
  if tg_op = 'UPDATE' and old.id = me and (to_jsonb(new) - own) = (to_jsonb(old) - own) then return new; end if;
  raise exception 'Only HR, the MD or the System Admin can change staff details.' using errcode = '42501';
end $$;

drop function if exists private.sign_in_note(uuid, text);
drop function if exists private.sign_in_wait();
drop function if exists private.wrong_password(uuid);
drop function if exists private.session_ready(text);
drop function if exists private.is_key_staff(text);
drop function if exists private.is_boss_staff(text);
drop function if exists private.req_token_hash();
drop function if exists private.req_ip();
-- private.sign_in_log (the record of tries) is kept.
notify pgrst, 'reload schema';
