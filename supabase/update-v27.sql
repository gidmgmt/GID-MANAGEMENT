-- GID Management System - update for version 27. Safe to run twice; keeps all data.
-- 1. Forgot password: a staff member asks on the sign-in screen; a temporary password goes to the System Admin
--    (email if set up, and Telegram). The old password keeps working until the temporary one is used, so nobody can
--    lock someone else out by asking. The temporary password lasts 24 hours and must be changed at first sign-in.
-- 2. Administrator sign-in: a separate sign-in for System Admin / backup admin accounts only, recorded in the activity log.
-- 3. The System Admin can remove disabled / rejected accounts from the list (kept as history, never deleted).
-- 4. Completed projects can be archived (hidden from the project lists, never deleted).

alter table private.accounts add column if not exists temp_hash text;
alter table private.accounts add column if not exists temp_expires timestamptz;
alter table private.accounts add column if not exists reset_count int;
alter table private.accounts add column if not exists reset_window timestamptz;
alter table private.accounts add column if not exists removed_at timestamptz;
alter table private.accounts add column if not exists removed_by text;
alter table public.projects add column if not exists archived_on date;
alter table public.projects add column if not exists archived_by text;

-- Is this staff member a System Admin or backup admin?
create or replace function private.is_admin_staff(p_staff text) returns boolean
language sql stable security definer set search_path = public, private as $$
  select exists (select 1 from public.staff s where s.id = p_staff and s.left_on is null
                 and (private.has_tag(s.tags, 'SYSADMIN') or private.has_tag(s.tags, 'BACKUPADMIN')))
$$;
revoke all on function private.is_admin_staff(text) from public, anon, authenticated;

-- ---------- 1. sign-in (same as update-v23.sql, plus the temporary password) ----------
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
revoke all on function public.gid_sign_in(text, text, text) from public;
grant execute on function public.gid_sign_in(text, text, text) to anon, authenticated;

-- ---------- 1b. forgot password ----------
-- Settings (set by the owner in the SQL Editor, never in a file): admin_email, email_api_key (Resend), email_from.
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
revoke all on function public.gid_forgot_password(text) from public;
grant execute on function public.gid_forgot_password(text) to anon, authenticated;

-- ---------- 2. administrator sign-in ----------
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
revoke all on function public.gid_admin_sign_in(text, text, text) from public;
grant execute on function public.gid_admin_sign_in(text, text, text) to anon, authenticated;

-- ---------- 3. remove disabled / rejected accounts (System Admin / backup admin) ----------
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
revoke all on function public.gid_remove_account(text, text) from public;
grant execute on function public.gid_remove_account(text, text) to anon, authenticated;

-- Accounts list: same as update-v24.sql, without removed accounts
create or replace function public.gid_accounts(p_token text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me text;
begin
  me := private.approver_staff(p_token);
  if me is null then
    return jsonb_build_object('ok', false, 'error', case when private.session_account(p_token) is null then 'no_session' else 'not_allowed' end);
  end if;
  return jsonb_build_object('ok', true, 'can_remove', private.is_admin_staff(me), 'accounts', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'full_name', a.full_name, 'login_phone', a.login_phone, 'login_email', a.login_email,
      'old_login_phone', a.old_login_phone, 'old_login_email', a.old_login_email, 'released_at', a.released_at,
      'status', a.status, 'staff_id', a.staff_id, 'note', a.note, 'created_at', a.created_at,
      'decided_by', a.decided_by, 'decided_at', a.decided_at, 'last_sign_in', a.last_sign_in,
      'suggested_staff_id', case when a.status = 'pending' then private.suggest_staff(a.login_phone, a.login_email) end)
      order by a.created_at desc)
    from private.accounts a where a.removed_at is null), '[]'::jsonb));
end $$;
revoke all on function public.gid_accounts(text) from public;
grant execute on function public.gid_accounts(text) to anon, authenticated;

notify pgrst, 'reload schema';
