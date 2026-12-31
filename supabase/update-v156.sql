-- Version 156: limits for new accounts and "Forgot password", and a closed account no longer keeps its owner out.
-- Needs update-v136.sql and update-v142.sql (if update-v24, v129, v130 or v136 is ever run again, run this one again after them). Nobody is signed out. Safe to run twice.
-- Undo: supabase/undo-v156.sql
--
--   New accounts:     10 an hour from one internet connection, 40 waiting accounts a day together; 10 in one hour give a warning to the MD and the admins.
--   Forgot password:  10 an hour from one internet connection (and still 3 an hour for one account); 8 in one hour give a warning.
--   Wrong passwords:  a phone or computer GID knows (it signed in before with "Remember this device") has its own five tries.
--                     Tries on a closed account also count for the pause of an internet connection.
--   Many requests:    every 5 minutes GID looks how busy the database is; far more than on a busy morning gives a warning.

set lock_timeout = '5s';
alter table private.sign_in_log add column if not exists mark text;   -- the known device a wrong password was typed on
create index if not exists sign_in_log_account on private.sign_in_log (account_id, at desc);

-- Wait a moment for the one before; false when it is still busy (nobody queues up in the database)
create or replace function private.one_at_a_time(p_what text) returns boolean
language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  for i in 1..4 loop
    if pg_try_advisory_xact_lock(hashtext(p_what)) then return true; end if;
    if i < 4 then perform pg_sleep(0.1); end if;
  end loop;
  return false;
end $$;

-- True when no more new accounts are taken now, from this connection or together
create or replace function private.sign_up_full() returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select count(*) filter (where l.result = 'new_account') >= 10 or count(*) >= 20
    or (select count(*) from private.accounts where status = 'pending' and removed_at is null and created_at > now() - interval '1 day') >= 40
  from private.sign_in_log l where l.ip = private.req_ip() and l.result in ('new_account', 'exists') and l.at > now() - interval '1 hour'
$$;

create or replace function private.req_ip() returns text
language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare h json; t text;
begin
  h := current_setting('request.headers', true)::json;
  t := regexp_replace(left(nullif(btrim(h ->> 'cf-connecting-ip'), ''), 60), '^::ffff:(?=[0-9.]+$)', '', 'i');
  if t like '%:%' then return host(network(set_masklen(t::inet, 64))) || '/64'; end if;   -- one home or office line
  return t;
exception when others then return null;
end $$;

create or replace function private.sign_in_wait() returns int
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce((select greatest(1, ceil(extract(epoch from (l.at + interval '15 minutes' - now())) / 60)::int)
    from private.sign_in_log l where l.ip = private.req_ip() and l.result in ('wrong', 'locked') and l.at > now() - interval '15 minutes'
    order by l.at desc offset 29 limit 1), 0)
$$;

create or replace function private.sign_in(p_login text, p_password text, p_device text, p_trust text, p_info text, p_admin boolean)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; st_left date; st_found boolean; used_temp boolean := false; wait_min int; known text; r jsonb; here int; since timestamptz;
begin
  delete from private.sessions where expires_at < now() - interval '7 days';
  n := private.norm_login(left(p_login, 200));
  if n.kind is not null then
    select * into a from private.accounts
    where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)
    for update;
  end if;
  -- many wrong tries from this connection: wait, except for people who signed in from it before, or on a device GID knows (their own lock still counts)
  known := private.trust_of(a.id, p_trust);
  wait_min := private.sign_in_wait();
  if wait_min > 0 and known is null and not exists (select 1 from private.sign_in_log l where l.account_id = a.id and l.ip = private.req_ip() and l.result = 'ok' and l.at > now() - interval '30 days') then
    perform private.sign_in_note(null, 'ip_limit');
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', wait_min);
  end if;
  if a.id is null then
    perform crypt(coalesce(p_password, ''), gen_salt('bf', 10));
    perform private.sign_in_note(null, 'wrong');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if known is not null then
    -- v156: a device GID knows has its own five tries, so wrong passwords typed by somebody else, somewhere else, do not keep the owner out
    select greatest(now() - interval '15 minutes', coalesce(max(l.at), '-infinity')) into since from private.sign_in_log l where l.account_id = a.id and l.result = 'ok';
    select count(*), ceil(extract(epoch from (min(l.at) + interval '15 minutes' - now())) / 60)::int into here, wait_min from private.sign_in_log l where l.account_id = a.id and l.result = 'wrong_here' and l.mark = known and l.at > since;
    if here >= 5 then
      perform private.sign_in_note(a.id, 'locked');
      return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', greatest(1, wait_min));
    end if;
  elsif a.locked_until is not null and a.locked_until > now() then
    perform private.sign_in_note(a.id, 'locked');
    return jsonb_build_object('ok', false, 'error', 'locked',
      'minutes', greatest(1, ceil(extract(epoch from (a.locked_until - now())) / 60)::int));
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    if a.temp_hash is not null and a.temp_expires > now() and crypt(coalesce(p_password, ''), a.temp_hash) = a.temp_hash then
      used_temp := true;   -- v27: the temporary password from "Forgot password"
    else
      perform private.sign_in_note(a.id, 'wrong');
      if known is null then perform private.wrong_password(a.id); else insert into private.sign_in_log (account_id, ip, result, mark) values (a.id, private.req_ip(), 'wrong_here', known); end if;
      return jsonb_build_object('ok', false, 'error', 'wrong');
    end if;
  end if;
  update private.accounts set failed_count = 0, locked_until = null where id = a.id and known is null;
  if a.status <> 'active' then perform private.sign_in_note(a.id, a.status); return jsonb_build_object('ok', false, 'error', a.status); end if;
  select true, left_on into st_found, st_left from public.staff where id = a.staff_id;
  if st_found is null or st_left is not null then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;
  if p_admin and not private.is_admin_staff(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'not_admin'); end if;
  if private.needs_code(a.staff_id) and not exists (select 1 from private.trusted_devices d where d.token_hash = known and d.verified) then
    r := private.ask_code(a.id, used_temp, p_admin, p_device, p_info, true);
    if r is not null then return r; end if;   -- null: this person has no email or Telegram for codes yet
    return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, false);
  end if;
  return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, null);
end $$;

create or replace function public.gid_sign_up(p_login text, p_password text, p_name text, p_note text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; nm text := left(btrim(coalesce(p_name, '')), 100); acc uuid; n_new int;
begin
  n := private.norm_login(left(p_login, 200));
  if n.kind is null or nm = '' then
    return jsonb_build_object('ok', false, 'error', 'invalid_login', 'field', case when n.kind is null then 'login' else 'name' end);
  end if;
  if not private.pw_ok(p_password) then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  -- v156: at most 10 new accounts an hour from one internet connection (20 tries), and 40 waiting accounts a day together. One request at a time.
  if private.sign_up_full() then return jsonb_build_object('ok', false, 'error', 'many'); end if;   -- first without waiting
  if not private.one_at_a_time('gid_sign_up') then return jsonb_build_object('ok', false, 'error', 'busy'); end if;
  if private.sign_up_full() then return jsonb_build_object('ok', false, 'error', 'many'); end if;
  perform private.gid_release_login(n.kind, n.val);   -- v24: a login of someone who left / a rejected or disabled account can be used again
  if exists (select 1 from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)) then
    perform private.sign_in_note(null, 'exists');
    return jsonb_build_object('ok', false, 'error', 'exists');
  end if;
  begin
    insert into private.accounts (login_phone, login_email, full_name, pass_hash, note, status)
    values (case when n.kind = 'phone' then n.val end, case when n.kind = 'email' then n.val end,
            nm, crypt(p_password, gen_salt('bf', 10)), nullif(left(btrim(coalesce(p_note, '')), 500), ''), 'pending')
    returning id into acc;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end;
  perform private.sign_in_note(acc, 'new_account');
  select count(*) into n_new from private.sign_in_log l where l.result = 'new_account' and l.at > now() - interval '1 hour';
  if n_new >= 10 then
    perform private.warn('sign_ups', '', n_new || ' new accounts were asked for in one hour.', 'If these are not new colleagues: do not approve them, and tell your developer. GID stops more by itself.', interval '3 hours');
  end if;
  insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, read, at, kind, module, title_km, body_km)
  select st.id, null, 'New account waiting for approval: ' || nm,
         'Signed up with ' || btrim(p_login) || coalesce(' · "' || nullif(left(btrim(coalesce(p_note, '')), 120), '') || '"', '')
           || '. Check who it is, link the staff profile and approve, or reject.',
         'accounts', acc::text, false, now(), 'action', 'people',
         'គណនីថ្មីរង់ចាំការអនុម័ត៖ ' || nm,
         'សូមពិនិត្យថាជានរណា ភ្ជាប់ទៅប្រវត្តិរូបបុគ្គលិក រួចអនុម័ត ឬបដិសេធ។'
  from public.staff st
  where st.left_on is null
    and (private.has_tag(st.tags, 'HR') or private.has_tag(st.tags, 'SYSADMIN') or private.has_tag(st.tags, 'BACKUPADMIN'));
  return jsonb_build_object('ok', true, 'status', 'pending');
end $$;

create or replace function public.gid_forgot_password(p_login text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; temp text := ''; i int; chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  tok text; app text; em_key text; em_to text; em_from text; who text; staff_name text; sent text := ''; msg text; c record; own_chat text; key_acc boolean := false; b bytea; n_ask int;
begin
  n := private.norm_login(left(p_login, 200));
  if n.kind is null then return jsonb_build_object('ok', false, 'error', 'invalid_login'); end if;
  if (select count(*) from private.sign_in_log l where l.ip = private.req_ip() and l.result in ('forgot', 'forgot_none') and l.at > now() - interval '1 hour') >= 10 then return jsonb_build_object('ok', true); end if;   -- v156: at most 10 an hour from one internet connection
  if not private.one_at_a_time('gid_forgot ' || coalesce(private.req_ip(), '')) then return jsonb_build_object('ok', false, 'error', 'busy'); end if;   -- before looking, so it says nothing about the account
  select * into a from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val) for update;
  -- The answer is the same whether or not the account exists, so nobody can test which numbers have accounts.
  if a.id is null or a.status <> 'active' then perform private.sign_in_note(null, 'forgot_none'); return jsonb_build_object('ok', true); end if;
  -- at most 3 requests an hour for one account
  if a.reset_window is not null and a.reset_window > now() - interval '1 hour' and coalesce(a.reset_count, 0) >= 3 then
    return jsonb_build_object('ok', true);
  end if;
  -- once more, now that no other request of this connection is running
  if (select count(*) from private.sign_in_log l where l.ip = private.req_ip() and l.result in ('forgot', 'forgot_none') and l.at > now() - interval '1 hour') >= 10 then return jsonb_build_object('ok', true); end if;
  perform private.sign_in_note(a.id, 'forgot');
  select count(*) into n_ask from private.sign_in_log l where l.result = 'forgot' and l.at > now() - interval '1 hour';
  if n_ask >= 8 then
    perform private.warn('forgot', '', n_ask || ' times "Forgot password" in one hour.', 'Give a temporary password only to the person, face to face or on a phone call. If the people did not ask for it, tell your developer.', interval '3 hours');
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

-- Every 5 minutes: how much work the database did since the last look. Far more than on a busy morning = a warning to the MD and the admins.
-- private.settings "warn_requests" = how many in 5 minutes give a warning (standard 12000).
create table if not exists private.traffic (at timestamptz primary key default now(), total bigint not null, per5 int);
alter table private.traffic enable row level security; revoke all on private.traffic from public, anon, authenticated;
create or replace function private.traffic_watch(p_total bigint default null) returns int
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare tot bigint; o private.traffic%rowtype; n int; top int;
begin
  select coalesce(p_total, xact_commit + xact_rollback) into tot from pg_stat_database where datname = current_database();
  select * into o from private.traffic order by at desc limit 1;
  if o.at > now() - interval '1 minute' then return null; end if;
  if o.at > now() - interval '30 minutes' and tot >= o.total then n := least(2000000000, round((tot - o.total) * 300 / extract(epoch from (now() - o.at)))); end if;
  if o.at <= now() - interval '30 minutes' then
    perform private.warn('flood_gap', '', 'GID did not look at the number of requests for a while (last time ' || to_char(o.at at time zone 'Asia/Phnom_Penh', 'DD Mon HH24:MI') || ').', 'The database was stopped, or too busy. If GID was slow, tell your developer.', interval '3 hours');
  end if;
  insert into private.traffic (total, per5) values (tot, n);
  delete from private.traffic where at < now() - interval '30 days';
  select case when value ~ '^[0-9]{2,8}$' then value::int end into top from private.settings where key = 'warn_requests';
  if n >= coalesce(top, 12000) then
    perform private.warn('flood', '', 'GID gets unusually many requests: about ' || round(n, -2) || ' in 5 minutes.', 'GID can be slow. Staff keep the app open: site reports wait on the phone. Tell your developer now.', interval '1 hour');
  end if;
  return n;
exception when others then raise log 'gid traffic_watch: %', sqlerrm; return null;   -- never in the way
end $$;
do $$ begin perform cron.unschedule('gid-traffic'); exception when others then null; end $$;
do $$ begin perform cron.schedule('gid-traffic', '*/5 * * * *', $c$select private.traffic_watch()$c$); end $$;

revoke all on function private.sign_in_wait(), private.req_ip(), private.one_at_a_time(text), private.sign_up_full(), private.traffic_watch(bigint), private.sign_in(text, text, text, text, text, boolean), public.gid_sign_up(text, text, text, text), public.gid_forgot_password(text) from public;
grant execute on function public.gid_sign_up(text, text, text, text), public.gid_forgot_password(text) to anon, authenticated;
notify pgrst, 'reload schema';
reset lock_timeout;
