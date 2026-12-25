-- GID Management System - takes away update-v136.sql: the code by Telegram or a backup code, as in version 131. Nobody is signed out.
-- The v136 app works with and without the update (it has no screen to make backup codes). Saved addresses are forgotten.
drop function if exists public.gid_code_telegram(text, text);
drop function if exists public.gid_my_code_email(text);
drop function if exists public.gid_code_email_ask(text, text, text);
drop function if exists public.gid_code_email_set(text, text);
drop function if exists public.gid_mail_hook(text);
drop function if exists private.ask_code(uuid, boolean, boolean, text, text, boolean);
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
drop function if exists private.mail_code(text, text, text, text);
drop function if exists private.tg_code(text, text, text);
drop function if exists private.six_digits();
drop function if exists private.mail_mask(text);
drop function if exists private.mail_on();
drop table if exists private.code_emails;
drop table if exists private.email_checks;
alter table private.sign_in_codes drop column if exists via, drop column if exists code_hash2;
delete from private.settings where key in ('mail_on', 'mail_hook_secret');
revoke all on function private.ask_code(uuid, boolean, boolean, text, text) from public;
revoke all on function public.gid_backup_codes(text, text) from public;
grant execute on function public.gid_backup_codes(text, text) to anon, authenticated;
notify pgrst, 'reload schema';
