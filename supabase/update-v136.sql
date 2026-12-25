-- GID Management System - update for version 136: Google instead of the code from Telegram (chosen by Jack, 25 Dec 2026).
--   The MD, System Admins, backup admin and HR on a new phone or computer: first the GID password, then the code from Telegram OR the
--   Google account they connected before. Both halves are always needed: Google alone, or the password alone, opens nothing new.
--   Backup codes keep working; nobody has to make them.
-- Nobody is signed out by this file. Needs update-v131.sql (if update-v130 or update-v131 is ever run again, run this one again after them). Safe to run twice.
-- Put version 136 of the app online first (older versions show no Google button on the code screen). To go back: supabase/undo-v136.sql.

-- true: the password was typed for this request. A request that came with Google can never be finished with Google.
alter table private.sign_in_codes add column if not exists pass_ok boolean not null default false;

-- Same as in version 130, and it knows a connected Google (p_pass: the password was just typed)
drop function if exists private.ask_code(uuid, boolean, boolean, text, text);
create or replace function private.ask_code(p_account uuid, p_used_temp boolean, p_admin boolean, p_device text, p_info text, p_pass boolean default false) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare a private.accounts%rowtype; chat text; code text; ch uuid; b bytea; n int; first_ timestamptz; sent boolean := false; has_backup boolean; has_google boolean; mark text;
begin
  select * into a from private.accounts where id = p_account for update;
  mark := md5(case when p_used_temp then a.temp_hash else a.pass_hash end);
  select btrim(telegram_chat_id) into chat from public.staff where id = a.staff_id;
  has_backup := private.backup_left(a.id) > 0;
  has_google := p_pass and exists (select 1 from private.identities i where i.account_id = a.id and i.provider = 'google');
  -- counted per password, so a new or temporary password is not held up by somebody who knew the earlier one
  select count(*), min(created_at) into n, first_ from private.sign_in_codes c where c.account_id = a.id and c.pass_mark = mark and c.sent and c.created_at > now() - interval '1 hour';
  if n >= 6 and not has_backup and not has_google then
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
  if not sent and not has_backup and not has_google and a.code_since is null and (p_pass or a.no_password) then return null; end if;   -- came with Google only: the password is asked first
  if not sent then code := encode(gen_random_bytes(16), 'hex'); end if;   -- only a backup code or Google can answer
  insert into private.sign_in_codes (account_id, code_hash, used_temp, admin, pass_mark, sent, pass_ok)
  values (a.id, crypt(code, gen_salt('bf', 6)), p_used_temp, p_admin, mark, sent, p_pass) returning id into ch;
  delete from private.sign_in_codes where created_at < now() - interval '1 day';
  delete from private.sign_in_codes where id in (select c.id from private.sign_in_codes c where c.account_id = a.id and not c.sent order by c.created_at desc offset 50);
  if sent then perform private.sign_in_note(a.id, 'code_sent'); end if;
  return jsonb_build_object('ok', false, 'error', 'code', 'challenge', ch, 'sent', sent, 'backup', has_backup, 'google', has_google);
end $$;

-- Same as in version 130: it tells ask_code that the password was right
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
    r := private.ask_code(a.id, used_temp, p_admin, p_device, p_info, true);
    if r is not null then return r; end if;   -- null: this person has no Telegram, no Google and no backup codes yet
    return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, false);
  end if;
  return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, null);
end $$;

-- Second step with Google: the proof from gid-login must be the Google account connected to the same GID account
create or replace function public.gid_sign_in_google(p_challenge text, p_ticket text, p_device text, p_info text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare c private.sign_in_codes%rowtype; a private.accounts%rowtype; t private.oauth_tickets%rowtype;
begin
  begin select * into c from private.sign_in_codes where id = p_challenge::uuid; exception when others then c.id := null; end;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'code_old'); end if;
  select * into a from private.accounts where id = c.account_id for update;   -- one try at a time for one account
  select * into c from private.sign_in_codes where id = c.id;
  if c.id is null or not c.pass_ok or c.done_at is not null or c.tries >= 5 or c.created_at < now() - interval '10 minutes' or a.status <> 'active'
     or c.pass_mark is distinct from md5(case when c.used_temp then a.temp_hash else a.pass_hash end) or (c.used_temp and coalesce(a.temp_expires, now()) <= now())
     or not exists (select 1 from public.staff s where s.id = a.staff_id and s.left_on is null) or (c.admin and not private.is_admin_staff(a.staff_id)) then
    return jsonb_build_object('ok', false, 'error', 'code_old');
  end if;
  t := private.ticket_of(p_ticket);
  if t.ticket_hash is null then return jsonb_build_object('ok', false, 'error', 'ticket_old'); end if;
  update private.oauth_tickets set used_at = now() where ticket_hash = t.ticket_hash;
  update private.sign_in_codes set tries = tries + 1 where id = c.id;
  if t.provider <> 'google' or not exists (select 1 from private.identities i where i.provider = 'google' and i.subject = t.subject and i.account_id = a.id) then
    perform private.sign_in_note(a.id, 'wrong');
    return jsonb_build_object('ok', false, 'error', 'google_wrong');
  end if;
  update private.identities set last_used = now() where provider = 'google' and subject = t.subject;
  update private.sign_in_codes set done_at = now() where account_id = a.id and done_at is null;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, 'Google used instead of the code', 'accounts', a.id::text, a.full_name);
  return private.finish_sign_in(a.id, c.used_temp, c.admin, p_device, p_info, null, true);
end $$;

revoke all on function private.ask_code(uuid, boolean, boolean, text, text, boolean) from public;
revoke all on function public.gid_sign_in_google(text, text, text, text) from public;
grant execute on function public.gid_sign_in_google(text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
