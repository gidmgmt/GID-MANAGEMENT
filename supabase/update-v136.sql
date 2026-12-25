-- GID Management System - update for version 136: the sign-in code by email, Telegram as the spare (chosen by Jack, 25 Dec 2026).
--   The MD, System Admins, backup admin and HR on a new phone or computer: first the GID password, then a 6-digit code. It goes to the email
--   address they saved in My account; "Send it to Telegram instead" sends a second code there. No email saved yet: Telegram, as before.
--   Each person saves that address with the GID password and a code sent to it. Nobody else can see or change it.
--   Backup codes are gone. For somebody shut out there is still private.give_code (see update-v130.sql): one emergency code for 24 hours.
--   Google first, and no Telegram: the password is asked. A code by email is never sent to somebody who came with Google.
-- Emails go out through Resend, with the key already in private.settings (email_api_key, used by "Forgot password"). See docs/EMAIL-CODES.md.
-- Nothing is sent by email until private.settings mail_on = 1. Without an own web domain (setting email_from) Resend sends only to its owner:
-- the address in the setting admin_email. Everybody else keeps getting the code by Telegram.
-- Nobody is signed out by this file. Needs update-v131.sql (if update-v130 or update-v131 is ever run again, run this one again after them).
-- Safe to run twice. Put version 136 of the app online first. To go back: supabase/undo-v136.sql.

-- ---------- 1. tables ----------
create table if not exists private.code_emails (
  account_id uuid primary key references private.accounts (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);
-- "Is this your address?": one waiting check per account, 10 minutes, 5 tries
create table if not exists private.email_checks (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.accounts (id) on delete cascade,
  email text not null,
  code_hash text not null,
  tries int not null default 0,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
alter table private.sign_in_codes add column if not exists via text not null default 'telegram';
alter table private.sign_in_codes add column if not exists code_hash2 text;   -- the second code, sent to Telegram on request
alter table private.code_emails enable row level security;
alter table private.email_checks enable row level security;
revoke all on private.code_emails, private.email_checks from public, anon, authenticated;

-- ---------- 2. helpers ----------
create or replace function private.mail_on() returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select exists (select 1 from private.settings where key = 'mail_on' and btrim(value) = '1')
$$;

create or replace function private.mail_mask(p_email text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$ select left(p_email, 1) || '•••@' || split_part(p_email, '@', 2) $$;

create or replace function private.six_digits() returns text
language sql volatile security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
  select lpad((abs(('x' || encode(gen_random_bytes(7), 'hex'))::bit(56)::bigint) % 1000000)::text, 6, '0')
$$;

-- Can Resend deliver to this address? Any address with an own domain (email_from), else only the owner's.
create or replace function private.mail_can(p_to text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select private.mail_on() and exists (select 1 from private.settings where key = 'email_api_key' and btrim(value) <> '')
    and (exists (select 1 from private.settings where key = 'email_from' and btrim(value) <> '' and value !~* '@resend[.]dev')
      or exists (select 1 from private.settings where key = 'admin_email' and lower(btrim(value)) = lower(p_to)))
$$;

-- p_kind: code (signing in) or check (saving the address). Fixed words, so this can send nothing else. The code is not in the subject (lock screens show it).
create or replace function private.mail_code(p_to text, p_code text, p_info text, p_kind text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare k text; f text; inn boolean := p_kind = 'code'; top text; why text; nott text; km text; never text := 'Never give it to anyone, not even GID staff.';
begin
  if p_to is null or p_code !~ '^[0-9]{6}$' or not private.mail_can(p_to) then return false; end if;
  select btrim(value) into k from private.settings where key = 'email_api_key';
  select nullif(btrim(value), '') into f from private.settings where key = 'email_from';
  top := case when inn then 'Your GID sign-in code' else 'Confirm your email for GID' end;
  why := case when inn then 'Asked on ' || private.info_txt(p_info) || ' · '
      || to_char(now() at time zone 'Asia/Phnom_Penh', 'DD Mon HH24:MI') || '. It works for 10 minutes.'
    else 'Type this code in My account. It works for 10 minutes.' end;
  nott := case when inn then 'Not you? Somebody knows your password: change it in GID now.' else 'Not you? Ignore this email.' end;
  km := case when inn then 'លេខកូដចូល GID របស់អ្នក ប្រើបាន ១០ នាទី។ កុំប្រាប់អ្នកណាឱ្យសោះ។ បើមិនមែនជាអ្នក សូមប្តូរពាក្យសម្ងាត់ភ្លាម។'
    else 'សូមវាយលេខកូដនេះនៅ «គណនីរបស់ខ្ញុំ»។ ប្រើបាន ១០ នាទី។ បើមិនមែនជាអ្នក សូមកុំខ្វល់។' end;
  perform net.http_post(url := 'https://api.resend.com/emails', timeout_milliseconds := 20000,
    headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Content-Type', 'application/json'),
    body := jsonb_build_object('from', coalesce(f, 'GID Management <onboarding@resend.dev>'), 'to', jsonb_build_array(p_to), 'subject', top,
      'text', top || ': ' || p_code || E'\n\n' || why || E'\n' || never || E'\n' || nott || E'\n\n' || km || E'\n\nGreen In Design Management System',
      'html', '<div style="font-family:Arial,''Noto Sans Khmer'',sans-serif;max-width:460px;margin:auto;color:#14261c;font-size:15px;line-height:1.6"><p style="margin:0 0 6px;font-weight:bold">' || top
        || '</p><p style="margin:0 0 14px;padding:14px 18px;background:#eaf5e4;border-radius:12px;font-size:32px;font-weight:bold;letter-spacing:6px">' || p_code
        || '</p><p style="margin:0 0 10px">' || public.tg_esc(why) || '<br>' || never || '<br><b>' || nott || '</b></p><p style="margin:0 0 14px">' || km
        || '</p><p style="margin:0;color:#62756a;font-size:13px">Green In Design Management System</p></div>'));
  return true;
exception when others then return false;
end $$;

create or replace function private.tg_code(p_chat text, p_code text, p_info text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if p_chat is null or p_chat !~ '^[0-9]+$' then return false; end if;   -- a person's own chat only: a group starts with a minus
  return private.tg_send(p_chat, '🔐 <b>GID sign-in code: <code>' || p_code || '</code></b>' || E'\n' || public.tg_esc(private.info_txt(p_info)) || ' · '
      || to_char(now() at time zone 'Asia/Phnom_Penh', 'DD Mon HH24:MI') || E'\nIt works for 10 minutes. Never give it to anyone, not even GID staff.'
      || E'\n<b>Not you?</b> Somebody knows your password: change it in GID now.'
      || E'\n\nលេខកូដចូល GID៖ <code>' || p_code || '</code> ប្រើបាន ១០ នាទី។ កុំប្រាប់អ្នកណាឱ្យសោះ។ បើមិនមែនជាអ្នក សូមប្តូរពាក្យសម្ងាត់ភ្លាម។');
end $$;

-- ---------- 3. signing in ----------
-- Same as in version 130, with the email first (p_pass: the password was just typed)
drop function if exists private.ask_code(uuid, boolean, boolean, text, text);
create or replace function private.ask_code(p_account uuid, p_used_temp boolean, p_admin boolean, p_device text, p_info text, p_pass boolean default false) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare a private.accounts%rowtype; chat text; code text; ch uuid; b bytea; n int; first_ timestamptz; sent boolean := false; has_backup boolean; mark text; mailto text; way text := '';
begin
  select * into a from private.accounts where id = p_account for update;
  mark := md5(case when p_used_temp then a.temp_hash else a.pass_hash end);
  select btrim(telegram_chat_id) into chat from public.staff where id = a.staff_id;
  has_backup := private.backup_left(a.id) > 0;
  -- by email only after the password: somebody who came with Google may be holding the same mailbox
  if p_pass and private.mail_on() then select e.email into mailto from private.code_emails e where e.account_id = a.id; end if;
  -- "Forgot password" sends the temporary password of these people to admin_email: the code must not go to the same mailbox
  if p_used_temp and not private.is_key_staff(a.staff_id) and exists (select 1 from private.settings where key = 'admin_email' and lower(btrim(value)) = mailto) then mailto := null; end if;
  -- counted per password, so a new or temporary password is not held up by somebody who knew the earlier one
  select count(*), min(created_at) into n, first_ from private.sign_in_codes c where c.account_id = a.id and c.pass_mark = mark and c.sent and c.created_at > now() - interval '1 hour';
  if n >= 6 and not has_backup then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', greatest(1, ceil(extract(epoch from (first_ + interval '1 hour' - now())) / 60)::int));
  end if;
  b := gen_random_bytes(8);
  code := lpad((abs(('x' || encode(substr(b, 1, 7), 'hex'))::bit(56)::bigint) % 1000000)::text, 6, '0');
  if n < 6 and mailto is not null and private.mail_code(mailto, code, p_info, 'code') then way := 'email';
  elsif n < 6 and private.tg_code(chat, code, p_info) then way := 'telegram'; end if;
  sent := way <> '';
  if not sent and not has_backup and not p_pass then return jsonb_build_object('ok', false, 'error', 'password_first'); end if;   -- Google alone is not enough
  if not sent and not has_backup and a.code_since is null then return null; end if;
  if not sent then code := encode(gen_random_bytes(16), 'hex'); end if;   -- only a backup code can answer
  insert into private.sign_in_codes (account_id, code_hash, used_temp, admin, pass_mark, sent, via)
  values (a.id, crypt(code, gen_salt('bf', 6)), p_used_temp, p_admin, mark, sent, way) returning id into ch;
  delete from private.sign_in_codes where created_at < now() - interval '1 day';
  delete from private.sign_in_codes where id in (select c.id from private.sign_in_codes c where c.account_id = a.id and not c.sent order by c.created_at desc offset 50);
  if sent then perform private.sign_in_note(a.id, 'code_sent'); end if;
  return jsonb_build_object('ok', false, 'error', 'code', 'challenge', ch, 'sent', sent, 'backup', has_backup, 'via', way,
    'to', case when way = 'email' then private.mail_mask(mailto) end, 'telegram', way = 'email' and chat ~ '^[0-9]+$' and not (p_used_temp and private.is_key_staff(a.staff_id)));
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
    if r is not null then return r; end if;   -- null: this person has no email or Telegram for codes yet
    return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, false);
  end if;
  return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, null);
end $$;

-- The email did not arrive: one more code for the same request, to Telegram. Both codes work, together 5 tries.
create or replace function public.gid_code_telegram(p_challenge text, p_info text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare c private.sign_in_codes%rowtype; a private.accounts%rowtype; chat text; code text := private.six_digits();
begin
  begin select * into c from private.sign_in_codes where id = p_challenge::uuid; exception when others then c.id := null; end;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'code_old'); end if;
  select * into a from private.accounts where id = c.account_id for update;
  select * into c from private.sign_in_codes where id = c.id;
  if c.id is null or c.via <> 'email' or c.done_at is not null or c.tries >= 5 or c.created_at < now() - interval '10 minutes' or a.status <> 'active'
     or c.pass_mark is distinct from md5(case when c.used_temp then a.temp_hash else a.pass_hash end) or (c.used_temp and coalesce(a.temp_expires, now()) <= now())
     or not exists (select 1 from public.staff s where s.id = a.staff_id and s.left_on is null) then
    return jsonb_build_object('ok', false, 'error', 'code_old');
  end if;
  if c.code_hash2 is not null then return jsonb_build_object('ok', true); end if;   -- once per request
  -- the temporary password of these people came by Telegram: a code there too would make Telegram the only check
  if c.used_temp and private.is_key_staff(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'no_telegram'); end if;
  select btrim(telegram_chat_id) into chat from public.staff where id = a.staff_id;
  if not private.tg_code(chat, code, p_info) then return jsonb_build_object('ok', false, 'error', 'no_telegram'); end if;
  update private.sign_in_codes set code_hash2 = crypt(code, gen_salt('bf', 6)) where id = c.id;
  return jsonb_build_object('ok', true);
end $$;

-- Second step: the code from the email or from Telegram, or an emergency code
create or replace function public.gid_sign_in_code(p_challenge text, p_code text, p_device text, p_info text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare c private.sign_in_codes%rowtype; a private.accounts%rowtype; t text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')); good boolean := false;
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
    good := crypt(t, c.code_hash) = c.code_hash or (c.code_hash2 is not null and crypt(t, c.code_hash2) = c.code_hash2);   -- the one by email or the one by Telegram
  elsif length(t) = 10 then
    update private.backup_codes set used_at = now() where account_id = a.id and used_at is null and (expires_at is null or expires_at > now()) and code_hash = private.token_hash(a.id::text || t);
    good := found;
    if good then
      insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, 'Emergency code used', 'accounts', a.id::text, a.full_name);
      perform private.tg_send((select telegram_chat_id from public.staff where id = a.staff_id), '🔐 <b>An emergency code was used to sign in to your GID account.</b>' || E'\nNot you? Change your password now.');
    end if;
  end if;
  if not good then
    perform private.sign_in_note(a.id, 'wrong');
    return jsonb_build_object('ok', false, 'error', case when c.tries + 1 >= 5 then 'code_old' else 'code_wrong' end);
  end if;
  update private.sign_in_codes set done_at = now() where account_id = a.id and done_at is null;
  return private.finish_sign_in(a.id, c.used_temp, c.admin, p_device, p_info, null, true);
end $$;

-- ---------- 4. My account: the address for the codes ----------
create or replace function public.gid_my_code_email(p_token text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare acc uuid := private.session_ready(p_token);
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  return jsonb_build_object('ok', true, 'on', private.mail_on() and private.needs_code((select staff_id from private.accounts where id = acc)),
    'email', (select email from private.code_emails where account_id = acc));
end $$;

-- First step: password and address; a code goes to that address
create or replace function public.gid_code_email_ask(p_token text, p_password text, p_email text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; em text := lower(btrim(coalesce(p_email, ''))); code text := private.six_digits();
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  if not private.needs_code(a.staff_id) or not private.mail_on() then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if em !~ '^[a-z0-9._%+-]{1,64}@[a-z0-9-]+([.][a-z0-9-]+)*[.][a-z]{2,24}$' or length(em) > 120 then return jsonb_build_object('ok', false, 'error', 'bad_email'); end if;
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    perform private.sign_in_note(acc, 'wrong_current');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if (select count(*) from private.email_checks where account_id = acc and created_at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 60);
  end if;
  if not private.mail_can(em) then return jsonb_build_object('ok', false, 'error', 'mail_owner'); end if;   -- no own domain yet: Resend sends only to its owner
  if not private.mail_code(em, code, '', 'check') then return jsonb_build_object('ok', false, 'error', 'mail'); end if;
  update private.email_checks set done_at = now() where account_id = acc and done_at is null;   -- only the newest one counts
  insert into private.email_checks (account_id, email, code_hash) values (acc, em, crypt(code, gen_salt('bf', 6)));
  delete from private.email_checks where created_at < now() - interval '1 day';
  return jsonb_build_object('ok', true);
end $$;

-- Second step: the code from that email
create or replace function public.gid_code_email_set(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; k private.email_checks%rowtype; old text;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  select * into k from private.email_checks where account_id = acc and done_at is null order by created_at desc limit 1;
  if k.id is null or k.tries >= 5 or k.created_at < now() - interval '10 minutes' then return jsonb_build_object('ok', false, 'error', 'code_old'); end if;
  update private.email_checks set tries = tries + 1 where id = k.id;
  if crypt(regexp_replace(coalesce(p_code, ''), '[^0-9]', '', 'g'), k.code_hash) <> k.code_hash then return jsonb_build_object('ok', false, 'error', 'code_wrong'); end if;
  update private.email_checks set done_at = now() where id = k.id;
  select email into old from private.code_emails where account_id = acc;
  insert into private.code_emails (account_id, email) values (acc, k.email) on conflict (account_id) do update set email = excluded.email, created_at = now();
  update private.accounts set code_since = coalesce(code_since, now()) where id = acc;   -- from now on never without a code
  if old is distinct from k.email then
    insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, 'Email for sign-in codes saved', 'accounts', acc::text, a.full_name);
    begin
      insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, read, at, kind, module, title_km, body_km)
      values (a.staff_id, null, 'The email for your GID sign-in codes was saved', 'Codes now go to ' || private.mail_mask(k.email) || '. Not you? Change your password now and tell the System Admin.',
        'device_sessions', 'mine', false, now(), 'info', 'admin', 'បានរក្សាទុកអ៊ីមែលសម្រាប់លេខកូដចូល GID របស់អ្នក',
        'លេខកូដទៅ ' || private.mail_mask(k.email) || '។ មិនមែនអ្នក? សូមប្តូរពាក្យសម្ងាត់ភ្លាម ហើយប្រាប់អ្នកគ្រប់គ្រងប្រព័ន្ធ។');
    exception when others then null;   -- an alert never blocks the work
    end;
  end if;
  return jsonb_build_object('ok', true, 'email', k.email);
end $$;

-- ---------- 5. no more backup codes ----------
drop function if exists public.gid_backup_codes(text, text);
delete from private.backup_codes where expires_at is null;   -- the ones on paper; emergency codes from private.give_code stay

revoke all on function private.ask_code(uuid, boolean, boolean, text, text, boolean), private.mail_on(), private.mail_can(text), private.mail_mask(text), private.six_digits(),
  private.mail_code(text, text, text, text), private.tg_code(text, text, text) from public;
revoke all on function public.gid_code_telegram(text, text), public.gid_my_code_email(text), public.gid_code_email_ask(text, text, text), public.gid_code_email_set(text, text) from public;
grant execute on function public.gid_code_telegram(text, text), public.gid_my_code_email(text), public.gid_code_email_ask(text, text, text), public.gid_code_email_set(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
