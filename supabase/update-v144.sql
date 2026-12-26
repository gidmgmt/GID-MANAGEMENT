-- GID Management System - update for version 144: the daily executive report (asked by Jack, 26 Dec 2026).
-- Every working day at 18:30 Phnom Penh the database calls the Edge Function "gid-daily". It collects the day from every module, keeps the report
-- in public.exec_reports and sends it to the Telegram of the MD, the QS team and every project manager as two PDFs: the full document and the presentation.
-- All get the same report (Jack). What each file shows, and which files are sent: app_settings "daily_report", MD and System Admin only (Settings → Daily report).
-- Who may read: MD, System Admin, Quantity Surveying and project managers. The app can only read; only the function writes.
-- Needs update-v124.sql (roles, settings guard). Run it BEFORE version 144 of the app goes online, and after the Edge Function is deployed. Safe to run twice. Undo: supabase/undo-v144.sql
do $$
begin
  if to_regprocedure('public.gid_req_roles()') is null or to_regprocedure('public.gid_files_check(text)') is null or to_regprocedure('private.price_block_on()') is null then
    raise exception 'Run supabase/update-v29.sql, update-v123.sql and update-v124.sql first. Nothing was changed.';
  end if;
end $$;

create table if not exists public.exec_reports (
  id text primary key,                       -- der-YYYY-MM-DD
  created_at timestamptz not null default now(),
  day date not null unique, made_at timestamptz not null default now(), data jsonb not null
);
alter table public.exec_reports enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'exec_reports' loop
    execute format('drop policy %I on public.exec_reports', p.policyname);
  end loop;
end $$;
create policy "management reads" on public.exec_reports for select to anon, authenticated
  using ((select public.gid_req_roles()) && array['MD', 'SYSADMIN', 'G:QS', 'G:PM']);
revoke all on public.exec_reports from public, anon, authenticated;
grant select on public.exec_reports to anon, authenticated;
grant select, insert, update on public.exec_reports to service_role;

-- who already got which file of a day (d = full document, p = presentation; one time per person), and the last "Send to my Telegram"
create table if not exists private.exec_sends (day date not null, staff_id text not null, file text not null, at timestamptz not null default now(), ok boolean, note text, primary key (day, staff_id, file));
create table if not exists private.exec_mine (staff_id text not null, file text not null, at timestamptz not null default now(), primary key (staff_id, file));
alter table private.exec_sends enable row level security; alter table private.exec_mine enable row level security;
revoke all on private.exec_sends, private.exec_mine from public, anon, authenticated;

insert into private.settings (key, value) values ('daily_hook_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict (key) do nothing;

create or replace function private.exec_hook_ok(p_hook text) returns boolean
language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select exists (select 1 from private.settings where key = 'daily_hook_secret' and length(value) >= 32 and value = p_hook)
$$;
create or replace function private.exec_reader(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select exists (select 1 from public.staff s join private.accounts a on a.staff_id = s.id and a.status = 'active' and a.removed_at is null
    where s.id = p_staff and s.left_on is null
      and (array(select upper(t) from regexp_split_to_table(btrim(coalesce(s.tags, '')), '[\s,;]+') t) && array['MD', 'SYSADMIN']
        or array(select upper(g) from regexp_split_to_table(btrim(coalesce(s.groups, '')), '[\s,;]+') g) && array['QS', 'PM']))
$$;

-- the files to send: both, or only the one chosen in Settings (the same rule as GID_DAILY_PARTS.files)
create or replace function private.exec_files() returns text[]
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select case (select value ->> 'send' from public.app_settings where key = 'daily_report' order by id limit 1) when 'd' then array['d'] when 'p' then array['p'] else array['d', 'p'] end
$$;
create or replace function private.exec_got(p_day date, p_staff text) returns boolean -- has this person got every file of the day?
language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select not exists (select 1 from unnest(private.exec_files()) f where not exists (select 1 from private.exec_sends x where x.day = p_day and x.staff_id = p_staff and x.file = f))
$$;

-- ---------- for the Edge Function (service role only) ----------
create or replace function public.gid_exec_job(p_hook text, p_file text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare d date := (now() at time zone 'Asia/Phnom_Penh')::date;
begin
  if not private.exec_hook_ok(p_hook) then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'day', d,
    'active', (select coalesce(jsonb_agg(a.staff_id), '[]'::jsonb) from private.accounts a where a.status = 'active' and a.removed_at is null and a.staff_id is not null),
    'to', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'chat', btrim(coalesce(s.telegram_chat_id, ''))) order by s.id), '[]'::jsonb)
      from public.staff s where private.exec_reader(s.id) and case when p_file in ('d', 'p') then not exists (select 1 from private.exec_sends x where x.day = d and x.staff_id = s.id and x.file = p_file) else not private.exec_got(d, s.id) end));
end $$;

-- one person, one day, one file, one time: true only for the first call
create or replace function public.gid_exec_claim(p_hook text, p_day date, p_staff text, p_file text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.exec_hook_ok(p_hook) or not private.exec_reader(p_staff) or p_file is null or p_file not in ('d', 'p') then return false; end if;
  insert into private.exec_sends (day, staff_id, file) values (p_day, p_staff, p_file) on conflict do nothing;
  return found;
end $$;
create or replace function public.gid_exec_done(p_hook text, p_day date, p_staff text, p_file text, p_ok boolean, p_note text) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.exec_hook_ok(p_hook) then return; end if;
  update private.exec_sends set ok = p_ok, note = left(p_note, 300) where day = p_day and staff_id = p_staff and file = p_file;
  delete from private.exec_sends where day < current_date - 400;
end $$;

-- the signed-in person behind a request from the app: only people who may read the report. p_send = also take the 2-minute send lock of that file.
create or replace function public.gid_exec_me(p_token text, p_send boolean, p_file text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_files_check(p_token) ->> 'staff';
begin
  if me is null or not private.exec_reader(me) then return jsonb_build_object('ok', false); end if;
  if p_send then
    insert into private.exec_mine (staff_id, file) values (me, case when p_file = 'd' then 'd' else 'p' end) on conflict (staff_id, file) do update set at = now() where private.exec_mine.at < now() - interval '2 minutes';
    if not found then return jsonb_build_object('ok', true, 'wait', true); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', me,
    'chat', (select btrim(coalesce(telegram_chat_id, '')) from public.staff where id = me),
    'active', (select coalesce(jsonb_agg(a.staff_id), '[]'::jsonb) from private.accounts a where a.status = 'active' and a.removed_at is null and a.staff_id is not null));
end $$;

-- ---------- the choice in Settings → Daily report: only the MD and the System Admin (the rest is as in update-v124.sql) ----------
create or replace function public.app_settings_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; ok boolean;
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if tg_op = 'DELETE' then raise exception 'Settings are never deleted.' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' and (new.key is distinct from old.key or new.id is distinct from old.id) then raise exception 'This setting cannot be renamed.' using errcode = '42501'; end if;
  ok := case
    when me is null then false
    when new.key in ('ui:' || me, 'notify:' || me) then true
    when new.key in ('permissions', 'price_block', 'daily_report') then roles && array['MD', 'SYSADMIN']
    when new.key = 'pm_scope' then roles && array['MD', 'SYSADMIN', 'G:QS']
    else false end;
  if ok is not true then raise exception 'You are not allowed to change this setting.' using errcode = '42501'; end if;
  new.updated_by := me;
  return new;
end $$;

-- ---------- GID Chat (asked by Jack): the same report in a chat group of exactly the people who may read it ----------
-- The group "Daily executive report" is made and kept in step here. It has no group admin, so nobody can add another person in the app.
-- The message is a card that opens the report; the report itself is read only by exec_reports' own rule. "Send to chat" on the page uses the same card.
create or replace function public.gid_exec_chat(p_hook text, p_day date, p_label text, p_body text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.exec_hook_ok(p_hook) or not exists (select 1 from public.exec_reports where day = p_day)
    or (select value ->> 'chat' from public.app_settings where key = 'daily_report' order by id limit 1) = 'false' then return false; end if;
  insert into public.chat_rooms (id, kind, title) values ('exec-daily', 'group', 'Daily executive report') on conflict (id) do update set removed_at = null;
  update public.chat_members m set left_at = now() where m.room_id = 'exec-daily' and m.left_at is null and not private.exec_reader(m.staff_id);
  insert into public.chat_members (room_id, staff_id, role, joined_at) select 'exec-daily', s.id, 'member', now() from public.staff s where private.exec_reader(s.id)
  on conflict (room_id, staff_id) do update set left_at = null, role = 'member' where public.chat_members.left_at is not null or public.chat_members.role is distinct from 'member';
  -- sender empty = GID itself; one message a day
  insert into public.chat_messages (id, room_id, sender_id, kind, body, record)
  values ('exec-' || p_day, 'exec-daily', null, 'record', left(coalesce(p_body, ''), 2000), jsonb_build_object('tbl', 'exec_reports', 'id', 'der-' || p_day, 'label', left(p_label, 200))) on conflict (id) do nothing;
  return found;
end $$;
do $$
declare def text;
begin
  -- the card may point to an executive report
  def := pg_get_functiondef('public.chat_messages_guard()'::regprocedure);
  if position('exec_reports' in def) = 0 then
    if position($a$'tasks', 'documents')$a$ in def) = 0 then raise exception 'chat_messages_guard is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$'tasks', 'documents')$a$, $a$'tasks', 'documents', 'exec_reports')$a$);
  end if;
  -- a message from GID itself makes no second Telegram message or pop-up: these people get the report already
  def := pg_get_functiondef('public.chat_message_notify()'::regprocedure);
  if position('new.sender_id is null' in def) = 0 then
    if position($a$new.kind = 'system' or$a$ in def) = 0 then raise exception 'chat_message_notify is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$new.kind = 'system' or$a$, $a$new.kind = 'system' or new.sender_id is null or$a$);
  end if;
end $$;

-- ---------- 18:30 (and 18:45 for whoever did not get it) on working days ----------
create or replace function private.exec_start() returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare d date := (now() at time zone 'Asia/Phnom_Penh')::date; hook text;
begin
  if extract(dow from d) = 0 or exists (select 1 from public.holidays h where h.date = d) then return; end if;
  if exists (select 1 from public.exec_reports r where r.day = d)
    and not exists (select 1 from public.staff s where private.exec_reader(s.id) and not private.exec_got(d, s.id)) then return; end if;
  select value into hook from private.settings where key = 'daily_hook_secret';
  perform net.http_post(url := 'https://bsqbdfpgsrsostronjyv.supabase.co/functions/v1/gid-daily/run', body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-gid-hook', hook), timeout_milliseconds := 5000);
end $$;
do $$
begin
  if exists (select 1 from cron.job where jobname = 'gid-daily') then perform cron.unschedule('gid-daily'); end if;
  perform cron.schedule('gid-daily', '30,45 11 * * 1-6', $c$select private.exec_start()$c$);   -- 18:30 and 18:45 Phnom Penh
end $$;

revoke all on function private.exec_hook_ok(text), private.exec_reader(text), private.exec_files(), private.exec_got(date, text), private.exec_start() from public, anon, authenticated;
revoke all on function public.gid_exec_job(text, text), public.gid_exec_claim(text, date, text, text), public.gid_exec_done(text, date, text, text, boolean, text), public.gid_exec_me(text, boolean, text), public.gid_exec_chat(text, date, text, text) from public, anon, authenticated;
grant execute on function public.gid_exec_job(text, text), public.gid_exec_claim(text, date, text, text), public.gid_exec_done(text, date, text, text, boolean, text), public.gid_exec_me(text, boolean, text), public.gid_exec_chat(text, date, text, text) to service_role;

notify pgrst, 'reload schema';
