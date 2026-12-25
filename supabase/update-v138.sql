-- Version 138: a locked copy of the whole database every night.
-- Safe to run again. Undo: supabase/undo-v138.sql. Guide in plain words: docs/BACKUP.md
--
-- How it works: at 02:00 Phnom Penh time the database calls the Edge Function "gid-backup". It reads every table, locks the copy with
-- the public half of the recovery key and puts it on Google Drive; on Sundays also in the Telegram chat of the person who made the key.
-- The other half of the key exists only in the file that person downloaded: nothing on the server can open a copy.

create table if not exists private.backup_log (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'night',          -- night | hand
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  file_name text, bytes bigint, rows_n bigint, files_n int, telegram boolean, note text
);
alter table private.backup_log enable row level security;
revoke all on private.backup_log from public, anon, authenticated;

insert into private.settings (key, value) values ('backup_hook_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict (key) do nothing;

create or replace function private.backup_hook_ok(p_hook text) returns boolean
language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select exists (select 1 from private.settings where key = 'backup_hook_secret' and length(value) >= 32 and value = p_hook)
$$;

-- What goes into the copy. Left out on purpose: secret keys, open sign-ins and codes, push addresses and send logs. They are made again after a restore.
create or replace function private.backup_tables() returns table (sch text, tbl text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select n.nspname::text, c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and ((n.nspname = 'public' and c.relname not in ('push_subscriptions', 'tg_send_lock', 'device_sessions', 'staff_presence'))
     or (n.nspname = 'private' and c.relname in ('accounts', 'identities', 'code_emails', 'code_staff', 'chat_removed', 'file_trash')))
  order by 1 desc, 2
$$;

-- ---------- for the Edge Function (service role only, and only with the hook secret) ----------
create or replace function public.gid_backup_job(p_hook text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare l private.backup_log%rowtype; k jsonb;
begin
  if not private.backup_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  select * into l from private.backup_log where id = p_id and finished_at is null and started_at > now() - interval '15 minutes';
  if l.id is null then return jsonb_build_object('ok', false, 'error', 'job'); end if;
  select value::jsonb into k from private.settings where key = 'backup_key';
  if k is null then return jsonb_build_object('ok', false, 'error', 'no_key'); end if;
  return jsonb_build_object('ok', true, 'key', k ->> 'public', 'key_id', k ->> 'id', 'day', to_char(now() at time zone 'Asia/Phnom_Penh', 'YYYY-MM-DD'),
    'time', to_char(now() at time zone 'Asia/Phnom_Penh', 'HH24MI'),
    -- the old photos in Supabase storage: with the first copy of every month
    'files', not exists (select 1 from private.backup_log b where b.ok and b.files_n is not null and to_char(b.started_at at time zone 'Asia/Phnom_Penh', 'YYYY-MM') = to_char(now() at time zone 'Asia/Phnom_Penh', 'YYYY-MM')),
    'telegram', case when l.kind = 'hand' or extract(isodow from now() at time zone 'Asia/Phnom_Penh') = 7
      or not exists (select 1 from private.backup_log b where b.ok and b.telegram and b.started_at > now() - interval '7 days')
      then (select nullif(btrim(coalesce(s.telegram_chat_id, '')), '') from public.staff s where s.id = k ->> 'by' and private.is_boss_staff(s.id)) end,
    'tables', (select jsonb_agg(jsonb_build_array(sch, tbl)) from private.backup_tables()));
end $$;

create or replace function public.gid_backup_rows(p_hook text, p_schema text, p_table text, p_after text, p_n int) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare r jsonb; pk text;
begin
  if not private.backup_hook_ok(p_hook) or not exists (select 1 from private.backup_tables() where sch = p_schema and tbl = p_table) then raise exception 'not allowed' using errcode = '42501'; end if;
  -- page by the primary key, as text (two columns: joined). The rows travel as text, so no program on the way can round a number.
  select string_agg(format('t.%I::text', a.attname), ' || chr(31) || ' order by a.attnum) into pk
  from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey) where i.indrelid = format('%I.%I', p_schema, p_table)::regclass and i.indisprimary;
  if pk is null then raise exception 'table % has no primary key', p_table; end if;
  execute format('select jsonb_build_object(''rows'', coalesce(jsonb_agg(x.j order by x.k), ''[]''::jsonb)::text, ''n'', count(*), ''last'', max(x.k)) from (select to_jsonb(t) j, (%s) collate "C" k from %I.%I t where $1 is null or ((%s) collate "C") > $1 order by 2 limit $2) x',
    pk, p_schema, p_table, pk) into r using p_after, least(greatest(p_n, 1), 5000);
  return r;
end $$;

create or replace function public.gid_backup_done(p_hook text, p_id uuid, p_ok boolean, p_info jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.backup_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  if p_info ? 'photos' then   -- the photo file comes after the copy itself and never changes its result
    update private.backup_log set files_n = (p_info ->> 'photos')::int, note = coalesce(left(p_info ->> 'note', 400), note) where id = p_id and ok;
    return jsonb_build_object('ok', true);
  end if;
  update private.backup_log set finished_at = now(), ok = p_ok, file_name = left(p_info ->> 'name', 200), bytes = (p_info ->> 'bytes')::bigint, rows_n = (p_info ->> 'rows')::bigint,
    telegram = (p_info ->> 'telegram')::boolean, note = left(p_info ->> 'note', 400)
  where id = p_id and finished_at is null;
  delete from private.backup_log where started_at < now() - interval '400 days';
  return jsonb_build_object('ok', true);
end $$;

-- ---------- start and watch ----------
create or replace function private.backup_start(p_kind text) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare hook text; v uuid;
begin
  if not exists (select 1 from private.settings where key = 'backup_key') then return null; end if;   -- not switched on yet
  select value into hook from private.settings where key = 'backup_hook_secret';
  insert into private.backup_log (kind) values (p_kind) returning id into v;
  perform net.http_post(url := 'https://bsqbdfpgsrsostronjyv.supabase.co/functions/v1/gid-backup/run', body := jsonb_build_object('id', v),
    headers := jsonb_build_object('content-type', 'application/json', 'x-gid-hook', hook), timeout_milliseconds := 5000);
  return v;
end $$;

-- 03:30: no good copy in the last 26 hours → Telegram to the MD, the System Admin and the backup admin
create or replace function private.backup_watch() returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare s record; last_ timestamptz; why text;
begin
  if not exists (select 1 from private.settings where key = 'backup_key' and (value::jsonb ->> 'at')::timestamptz < now() - interval '26 hours') then return; end if;
  select max(started_at) into last_ from private.backup_log where ok;
  if last_ > now() - interval '26 hours' then return; end if;
  select note into why from private.backup_log order by started_at desc limit 1;
  for s in select telegram_chat_id c from public.staff where left_on is null and private.is_key_staff(id) and coalesce(btrim(telegram_chat_id), '') <> '' loop
    perform private.tg_send(s.c, '⚠️ <b>GID backup did not work last night</b>' || chr(10) || 'Last good copy: ' || coalesce(to_char(last_ at time zone 'Asia/Phnom_Penh', 'DD Mon YYYY HH24:MI'), 'none yet')
      || coalesce(chr(10) || public.tg_esc(left(why, 200)), '') || chr(10) || 'GID still works. Open Settings → Backup and press Back up now, or ask your developer.');
  end loop;
end $$;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'gid-backup') then perform cron.unschedule('gid-backup'); end if;
  if exists (select 1 from cron.job where jobname = 'gid-backup-watch') then perform cron.unschedule('gid-backup-watch'); end if;
  perform cron.schedule('gid-backup', '0 19 * * *', $c$select private.backup_start('night')$c$);         -- 02:00 Phnom Penh
  perform cron.schedule('gid-backup-watch', '30 20 * * *', $c$select private.backup_watch()$c$);          -- 03:30 Phnom Penh
end $$;

-- ---------- for the app: Settings → Backup ----------
create or replace function public.gid_backup_status() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); k jsonb;
begin
  if me is null or not private.is_key_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  select value::jsonb into k from private.settings where key = 'backup_key';
  return jsonb_build_object('ok', true, 'on', k is not null, 'key_id', k ->> 'id', 'key_by', k ->> 'by', 'key_at', k ->> 'at', 'can_key', private.is_boss_staff(me),
    'last_ok', (select max(started_at) from private.backup_log where ok),
    'list', coalesce((select jsonb_agg(to_jsonb(x) order by x.started_at desc) from (select kind, started_at, finished_at, ok, file_name, bytes, rows_n, files_n, telegram, note
      from private.backup_log order by started_at desc limit 14) x), '[]'::jsonb));
end $$;

-- Save the public half of a new recovery key: MD / System Admin, with the password. The others with a key role are told.
create or replace function public.gid_backup_set_key(p_token text, p_password text, p_public text, p_id text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; s record; again boolean;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  if not private.is_boss_staff(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    perform private.sign_in_note(acc, 'wrong_current'); return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if coalesce(p_public, '') !~ '^[A-Za-z0-9+/=]+$' or length(p_public) not between 500 and 800 or coalesce(p_id, '') !~ '^[0-9A-F]{8}$' then return jsonb_build_object('ok', false, 'error', 'bad_key'); end if;
  again := exists (select 1 from private.settings where key = 'backup_key');
  insert into private.settings (key, value) values ('backup_key', jsonb_build_object('public', p_public, 'id', p_id, 'by', a.staff_id, 'at', now())::text) on conflict (key) do update set value = excluded.value;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, case when again then 'Backup recovery key changed' else 'Daily backup switched on' end, 'accounts', p_id, 'Recovery key ' || p_id);
  for s in select telegram_chat_id c from public.staff where left_on is null and private.is_key_staff(id) and coalesce(btrim(telegram_chat_id), '') <> '' loop
    perform private.tg_send(s.c, '🔐 <b>' || case when again then 'GID backup: the recovery key was changed' else 'GID daily backup is on' end || '</b>' || chr(10) || 'Recovery key ' || p_id || ', by ' || public.tg_esc(a.full_name)
      || '. If nobody in the team did this, tell the System Admin now.');
  end loop;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gid_backup_now() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff();
begin
  if me is null or not private.is_key_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  perform pg_advisory_xact_lock(hashtext('gid_backup_now'));
  if exists (select 1 from private.backup_log where started_at > now() - interval '10 minutes' and (ok or finished_at is null)) then return jsonb_build_object('ok', false, 'error', 'wait'); end if;
  if private.backup_start('hand') is null then return jsonb_build_object('ok', false, 'error', 'no_key'); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function private.backup_hook_ok(text), private.backup_tables(), private.backup_start(text), private.backup_watch() from public, anon, authenticated;
revoke all on function public.gid_backup_job(text, uuid), public.gid_backup_rows(text, text, text, text, int), public.gid_backup_done(text, uuid, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.gid_backup_job(text, uuid), public.gid_backup_rows(text, text, text, text, int), public.gid_backup_done(text, uuid, boolean, jsonb) to service_role;
revoke all on function public.gid_backup_status(), public.gid_backup_set_key(text, text, text, text), public.gid_backup_now() from public;
grant execute on function public.gid_backup_status(), public.gid_backup_set_key(text, text, text, text), public.gid_backup_now() to anon, authenticated;

notify pgrst, 'reload schema';
