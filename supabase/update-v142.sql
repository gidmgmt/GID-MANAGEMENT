-- Version 142: early warning and the emergency button.
-- Needs update-v138.sql. Safe to run again. Undo: supabase/undo-v142.sql
--
--   The MD, the System Admin and the backup admin get a Telegram message at once when:
--     1. there are many wrong passwords (one account, one internet connection, or together),
--     2. one person changes unusually many records in ten minutes,
--     3. somebody becomes MD, System Admin or backup admin.
--   Settings → Devices: the last warnings, and "Sign everybody out" for the MD and the System Admin (with their own password).
--   private.settings "warn_changes" = how many changed records in ten minutes give a warning (standard 200).
--   private.settings "end_unused_days" = sign-ins not used for so many days end by themselves (not set = off).

set lock_timeout = '5s';
create table if not exists private.warnings (
  id bigint generated always as identity primary key, at timestamptz not null default now(), kind text not null, about text not null default '', note text not null);
create index if not exists warnings_at on private.warnings (at desc);
create table if not exists private.change_count (staff_id text not null, slot timestamptz not null, n int not null, primary key (staff_id, slot));
alter table private.warnings enable row level security; alter table private.change_count enable row level security;
revoke all on private.warnings, private.change_count from public, anon, authenticated;

-- One warning: written down and sent to the MD and the admins. The same warning at most once in p_gap. Wrong passwords: at most 12 messages an hour, counted
-- alone, so they can never hold back a warning about a new admin, many changes or the emergency button.
create or replace function private.warn(p_kind text, p_about text, p_note text, p_todo text, p_gap interval default interval '1 hour') returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp set lock_timeout = '2s' as $$
declare s record; many boolean;
begin
  perform pg_advisory_xact_lock(hashtext('gid_warn'));
  if exists (select 1 from private.warnings where kind = p_kind and about = p_about and at > now() - p_gap) then return; end if;
  many := p_kind in ('password', 'passwords', 'connection') and (select count(*) from private.warnings where kind in ('password', 'passwords', 'connection') and at > now() - interval '1 hour') >= 12;
  insert into private.warnings (kind, about, note) values (p_kind, p_about, left(p_note, 300));
  if many then return; end if;
  for s in select telegram_chat_id c from public.staff where left_on is null and private.is_key_staff(id) and coalesce(btrim(telegram_chat_id), '') <> '' loop
    perform private.tg_send(s.c, '⚠️ <b>GID security warning</b>' || chr(10) || public.tg_esc(left(p_note, 300)) || chr(10) || public.tg_esc(p_todo));
  end loop;
exception when others then null;   -- a warning never stops the work itself
end $$;

-- 1. wrong passwords
create or replace function private.warn_sign_in() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare who text; key_ boolean; n int; todo constant text := 'If it was not a colleague who forgot the password: open Settings → Devices, and change the password of this account.';
begin
  if new.result not in ('wrong', 'wrong_current', 'locked', 'ip_limit') then return null; end if;
  if new.account_id is not null then
    select s.name, private.is_key_staff(s.id) into who, key_ from private.accounts a join public.staff s on s.id = a.staff_id where a.id = new.account_id;
    select count(*) into n from private.sign_in_log l where l.account_id = new.account_id and l.result in ('wrong', 'wrong_current', 'locked') and l.at > now() - interval '1 hour';
    if n >= (case when key_ then 5 else 10 end) then perform private.warn('password', new.account_id::text, n || ' wrong passwords in one hour for ' || coalesce(who, 'an account') || '.', todo, interval '3 hours'); return null; end if;
  end if;
  if new.result = 'ip_limit' or (select count(*) from private.sign_in_log l where l.ip = new.ip and l.result in ('wrong', 'locked') and l.at > now() - interval '15 minutes') >= 20 then
    perform private.warn('connection', coalesce(new.ip, ''), 'Many wrong passwords from one internet connection (' || coalesce(new.ip, 'unknown') || '). GID pauses it by itself.', 'Nothing to do if this was the office. If it goes on, tell your developer.', interval '3 hours'); return null;
  end if;
  select count(*) into n from private.sign_in_log l where l.result in ('wrong', 'locked') and l.at > now() - interval '15 minutes';
  if n >= 40 then perform private.warn('passwords', '', n || ' wrong passwords in 15 minutes, from different places.', 'Somebody may be guessing passwords. Tell your developer.', interval '3 hours'); end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists warn_sign_in on private.sign_in_log;
create trigger warn_sign_in after insert on private.sign_in_log for each row execute function private.warn_sign_in();

-- 2. many changed records: counted in the database, so it also counts what does not come through the screens
create or replace function private.count_changes() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp set lock_timeout = '2s' as $$
declare me text; add_ int; total int; lim int;
begin
  select count(*) into add_ from changed_rows; if add_ = 0 then return null; end if;
  me := public.gid_req_staff(); if me is null then return null; end if;
  insert into private.change_count as c (staff_id, slot, n) values (me, to_timestamp(floor(extract(epoch from now()) / 600) * 600), add_) on conflict (staff_id, slot) do update set n = c.n + excluded.n returning c.n into total;
  lim := coalesce((select case when value ~ '^\d{2,6}$' then value::int end from private.settings where key = 'warn_changes'), 200);
  if total >= lim and total - add_ < lim then
    perform private.warn('changes', me, coalesce((select name from public.staff where id = me), me) || ' changed ' || total || ' records in ten minutes (last: ' || replace(tg_table_name, '_', ' ') || ').', 'Ask this person. If it was not them: Settings → Devices → sign the person out on all phones and computers.');
  end if;
  return null;
exception when others then return null;
end $$;
do $$ declare t text; begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    and c.relname not in ('notifications', 'audit_log', 'chat_messages', 'chat_members', 'chat_rooms', 'chat_reactions', 'staff_presence', 'device_sessions', 'push_subscriptions', 'tg_send_lock', 'site_assessments', 'medal_awards') loop
    execute format('drop trigger if exists z_count_new on public.%I', t); execute format('drop trigger if exists z_count_change on public.%I', t);
    execute format('create trigger z_count_new after insert on public.%I referencing new table as changed_rows for each statement when (current_user in (''anon'', ''authenticated'')) execute function private.count_changes()', t);
    execute format('create trigger z_count_change after update on public.%I referencing new table as changed_rows for each statement when (current_user in (''anon'', ''authenticated'')) execute function private.count_changes()', t);
  end loop;
end $$;

-- 3. a new MD, System Admin or backup admin (also somebody who comes back with that role)
create or replace function private.warn_new_admin() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare t text; me text;
begin
  foreach t in array array['MD', 'SYSADMIN', 'BACKUPADMIN'] loop
    if private.has_tag(new.tags, t) and new.left_on is null and not (tg_op = 'UPDATE' and private.has_tag(old.tags, t) and old.left_on is null) then
      me := public.gid_req_staff();
      perform private.warn('admin', new.id || ' ' || t, new.name || ' is now ' || case t when 'MD' then 'MD' when 'SYSADMIN' then 'System Admin' else 'backup admin' end || ', given by ' || coalesce((select name from public.staff where id = me), 'the database itself') || '.',
        'If you did not agree to this: open People, take the role away, and sign the person out in Settings → Devices.', interval '1 minute');
    end if;
  end loop;
  return null;
exception when others then return null;
end $$;
drop trigger if exists warn_new_admin on public.staff;
create trigger warn_new_admin after insert or update of tags, left_on on public.staff for each row execute function private.warn_new_admin();

-- ---------- Settings → Devices ----------
create or replace function public.gid_security_status() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff();
begin
  if me is null or not private.is_key_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  return jsonb_build_object('ok', true, 'can_all', private.is_boss_staff(me),
    'wrong', (select count(*) from private.sign_in_log where result in ('wrong', 'wrong_current') and at > now() - interval '24 hours'),
    'people', (select count(distinct account_id) from private.sessions where revoked_at is null and expires_at > now()),
    'list', coalesce((select jsonb_agg(jsonb_build_object('at', w.at, 'note', w.note) order by w.at desc) from (select * from private.warnings where at > now() - interval '90 days' order by at desc limit 10) w), '[]'));
end $$;

-- The emergency button: every phone and computer except the one in the hand of the person who presses it
create or replace function public.gid_sign_out_everyone(p_token text, p_password text, p_why text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; th text := private.token_hash(p_token); keep_dev text; keep_trust text; n int; why text := nullif(left(btrim(coalesce(p_why, '')), 300), '');
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  if not private.is_boss_staff(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15); end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then perform private.sign_in_note(acc, 'wrong_current'); return jsonb_build_object('ok', false, 'error', 'wrong'); end if;
  select device_id, trust_hash into keep_dev, keep_trust from private.sessions where token_hash = th;
  select count(distinct account_id) into n from private.sessions where revoked_at is null and expires_at > now() and token_hash <> th and account_id <> acc;
  update public.device_sessions set status = 'terminated', ended_at = now(), ended_by = a.staff_id, ended_note = why where status = 'active' and id is distinct from keep_dev;
  update private.sessions set revoked_at = now() where revoked_at is null and token_hash <> th;
  update private.trusted_devices set revoked_at = now() where revoked_at is null and token_hash is distinct from keep_trust;   -- the MD, the admins and HR need a new code
  delete from private.oauth_tickets where true; delete from private.sign_in_codes where true;   -- sign-ins that are half done ("where" is needed: the live database refuses a delete without it)
  delete from private.identities where true;                                                    -- connected Google and Telegram sign-ins
  update private.accounts set temp_hash = null, temp_expires = null where temp_hash is not null; -- temporary passwords nobody used yet
  update private.backup_codes set used_at = now() where used_at is null;                        -- emergency codes nobody used yet
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, 'Everybody signed out', 'accounts', '', n || ' people' || coalesce(' · ' || why, ''));
  perform private.warn('everyone', '', a.full_name || ' signed everybody out (' || n || ' people)' || coalesce(': ' || why, '') || '.', 'Everybody signs in again with their own password. If nobody in the team did this, tell your developer now.', interval '0');
  return jsonb_build_object('ok', true, 'people', n);
end $$;

-- every night: old counters go, and unused sign-ins end when "end_unused_days" is set
create or replace function private.security_night() returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare d int := (select case when value ~ '^\d{2,3}$' then value::int end from private.settings where key = 'end_unused_days');
begin
  delete from private.change_count where slot < now() - interval '2 days'; delete from private.warnings where at < now() - interval '1 year';
  if d >= 14 then update private.sessions set revoked_at = now() where revoked_at is null and coalesce(last_seen, created_at) < now() - make_interval(days => d); end if;
end $$;
do $$ begin perform cron.unschedule('gid-security-night'); exception when others then null; end $$;
do $$ begin perform cron.schedule('gid-security-night', '45 20 * * *', $c$select private.security_night()$c$); end $$;   -- 03:45 Phnom Penh

revoke all on function private.warn(text, text, text, text, interval), private.warn_sign_in(), private.count_changes(), private.warn_new_admin(), private.security_night() from public, anon, authenticated;
revoke all on function public.gid_security_status(), public.gid_sign_out_everyone(text, text, text) from public;
grant execute on function public.gid_security_status(), public.gid_sign_out_everyone(text, text, text) to anon, authenticated;
reset lock_timeout;
notify pgrst, 'reload schema';
