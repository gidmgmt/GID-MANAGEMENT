-- GID Management System - update for version 26: the pilot with real data.
-- The shared database now opens ONLY for staff signed in with their own account. The app sends the session in the
-- header x-gid-session on every request; each table's policy checks it. The demo passkey no longer uses this database
-- (it runs on sample data in the browser). Safe to run twice. Run it only AFTER the v26 app is live (older app versions
-- do not send the header and would see empty tables).
-- v103 note: the policy loop below skips the GID Chat tables (chat_rooms, chat_members, chat_messages, staff_presence,
-- and since v107 chat_reactions); their rules live only in update-v103.sql / update-v107.sql. Since v112 also push_subscriptions
-- (own rows only, update-v112.sql).

-- Who is signed in on this request (the staff id), or null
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
revoke all on function public.gid_req_staff() from public;
grant execute on function public.gid_req_staff() to anon, authenticated;

-- Every app table: signed-in staff only (replaces "demo open access")
-- NOTE (v103, v107): the GID Chat tables (chat_rooms, chat_members, chat_messages, staff_presence, chat_reactions) are skipped here. They have
-- their own member-only rules in update-v103.sql; the broad "signed-in staff" rule would let every staff member read
-- every private chat. Running this file again must never add it back to them.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public'
             and tablename not in ('chat_rooms', 'chat_members', 'chat_messages', 'staff_presence', 'chat_reactions', 'push_subscriptions', 'bid_charts', 'exec_reports') loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "demo open access" on public.%I', t);
    execute format('drop policy if exists "signed-in staff" on public.%I', t);
    execute format('create policy "signed-in staff" on public.%I for all to anon, authenticated using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null)', t);
  end loop;
end $$;

-- Database helpers the app calls directly: signed-in staff only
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

create or replace function public.telegram_last_result(p_chat text)
returns jsonb language plpgsql security definer set search_path to 'public', 'private' as $$
declare l record; r record;
begin
  if public.gid_req_staff() is null then return jsonb_build_object('state', 'none'); end if;   -- v26
  select * into l from private.telegram_log where chat = btrim(p_chat) order by at desc limit 1;
  if l is null then return jsonb_build_object('state', 'none'); end if;
  select status_code, content, error_msg, timed_out into r from net._http_response where id = l.request_id;
  if not found then return jsonb_build_object('state', 'sending', 'at', l.at); end if;
  return jsonb_build_object('state', case when r.status_code = 200 then 'delivered' else 'failed' end, 'at', l.at, 'status', r.status_code,
    'description', coalesce(case when r.content is not null and left(btrim(r.content), 1) = '{' then (r.content::jsonb)->>'description' end, r.error_msg,
                            case when r.timed_out then 'timed out' end));
exception when others then
  return jsonb_build_object('state', 'unknown', 'description', sqlerrm);
end $$;

-- Photos and PDFs (storage) keep their current rules for the pilot: each file opens only by its own long, random link.
-- Tightening storage is a later step, so that site photo uploads cannot break during the pilot.

notify pgrst, 'reload schema';
