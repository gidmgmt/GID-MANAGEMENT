-- GID Management System · v117 (asked by Jack): pop-ups for everyone, the right number on the app icon, and a log of
-- turn-on attempts so a phone that "does nothing" can be checked from here. Safe to run more than once.

-- 1. one place that counts the icon number (= the app's own badge: unread alerts that are not chat + unread chat messages)
create or replace function private.gid_push_badge(p_staff text) returns int
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare alerts int := 0; chats int := 0;
begin
  select count(*) into alerts from public.notifications x
  where x.to_id = p_staff and coalesce(x.read, false) = false and x.kind is distinct from 'chat';
  begin
    select count(*) into chats from public.chat_messages m
    join public.chat_members cm on cm.room_id = m.room_id and cm.staff_id = p_staff and cm.left_at is null and not coalesce(cm.muted, false)
    join public.chat_rooms r on r.id = m.room_id and r.removed_at is null
    where m.sender_id is distinct from p_staff and m.kind is distinct from 'system' and m.removed_at is null
      and m.created_at > coalesce(cm.last_read_at, cm.joined_at, '-infinity'::timestamptz);
  exception when others then chats := 0;
  end;
  return alerts + chats;
end $$;
revoke all on function private.gid_push_badge(text) from public, anon, authenticated;

-- 2. the test pop-up carries the real number too
create or replace function public.gid_push_test_job(p_hook text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare who text; pub text; prv text; subj text; subs jsonb;
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  update private.push_tests set used_at = now()
  where id = p_id and used_at is null and at > now() - interval '2 minutes' returning staff_id into who;
  if who is null then return jsonb_build_object('ok', true, 'skip', 'no_row'); end if;
  select nullif(btrim(value), '') into pub from private.settings where key = 'vapid_public';
  select nullif(btrim(value), '') into prv from private.settings where key = 'vapid_private';
  if pub is null or prv is null then return jsonb_build_object('ok', true, 'skip', 'not_set_up'); end if;
  subs := private.gid_push_live_subs(who);
  if jsonb_array_length(subs) = 0 then return jsonb_build_object('ok', true, 'skip', 'no_device'); end if;
  select nullif(btrim(value), '') into subj from private.settings where key = 'push_subject';
  if subj is not null and subj !~ '^(mailto:|https://)' then subj := null; end if;
  return jsonb_build_object('ok', true, 'subs', subs, 'vapid_public', pub, 'vapid_private', prv, 'badge', private.gid_push_badge(who),
    'subject', coalesce(subj, 'https://gidmgmt.github.io/GID-MANAGEMENT/'));
end $$;
revoke all on function public.gid_push_test_job(text, bigint) from public, anon, authenticated;
grant execute on function public.gid_push_test_job(text, bigint) to service_role;

-- 3. reading alerts or chat anywhere (computer, other phone) updates the number on the GID app icon (quiet, no pop-up)
create table if not exists private.push_badge_sync (staff_id text primary key, at timestamptz not null default now());
revoke all on private.push_badge_sync from public, anon, authenticated;

create or replace function private.gid_push_badge_kick(p_staff text) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare hook text;
begin
  if p_staff is null then return; end if;
  if not exists (select 1 from public.push_subscriptions s where s.staff_id = p_staff and s.removed_at is null and s.endpoint like 'fcmapp:%') then return; end if;
  insert into private.push_badge_sync as b (staff_id, at) values (p_staff, now())
  on conflict (staff_id) do update set at = now() where b.at < now() - interval '3 seconds';
  if not found then return; end if;                                   -- sent in the last 3 s
  select btrim(value) into hook from private.settings where key = 'push_hook_secret';
  if coalesce(length(hook), 0) < 32 then return; end if;
  perform net.http_post(
    url := 'https://bsqbdfpgsrsostronjyv.supabase.co/functions/v1/gid-push/badge',
    body := jsonb_build_object('staff', p_staff),
    headers := jsonb_build_object('content-type', 'application/json', 'x-gid-hook', hook),
    timeout_milliseconds := 20000);
exception when others then null;                                      -- never break the save that marked something read
end $$;
revoke all on function private.gid_push_badge_kick(text) from public, anon, authenticated;

create or replace function private.notifications_badge_sync() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare s text;
begin
  for s in select distinct n.to_id from new_rows n join old_rows o on o.id = n.id
           where coalesce(n.read, false) and not coalesce(o.read, false) loop
    perform private.gid_push_badge_kick(s);
  end loop;
  return null;
end $$;
drop trigger if exists notifications_badge_sync on public.notifications;
create trigger notifications_badge_sync after update on public.notifications
  referencing new table as new_rows old table as old_rows for each statement execute function private.notifications_badge_sync();

create or replace function private.chat_read_badge_sync() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare s text;
begin
  for s in select distinct n.staff_id from new_rows n join old_rows o on o.room_id = n.room_id and o.staff_id = n.staff_id
           where n.last_read_at is distinct from o.last_read_at loop
    perform private.gid_push_badge_kick(s);
  end loop;
  return null;
end $$;
drop trigger if exists chat_read_badge_sync on public.chat_members;
create trigger chat_read_badge_sync after update on public.chat_members
  referencing new table as new_rows old table as old_rows for each statement execute function private.chat_read_badge_sync();

-- gid-push /badge (service role): the person's app devices + the number
create or replace function public.gid_push_badge_job(p_hook text, p_staff text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare subs jsonb;
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into subs from jsonb_array_elements(private.gid_push_live_subs(p_staff)) x
  where x ->> 'endpoint' like 'fcmapp:%';
  if jsonb_array_length(subs) = 0 then return jsonb_build_object('ok', true, 'skip', 'no_device'); end if;
  return jsonb_build_object('ok', true, 'subs', subs, 'badge', private.gid_push_badge(p_staff));
end $$;
revoke all on function public.gid_push_badge_job(text, text) from public, anon, authenticated;
grant execute on function public.gid_push_badge_job(text, text) to service_role;

-- 4. what happened when someone tried to turn pop-ups on (read by the team from here; staff cannot read it)
create table if not exists private.push_diag (
  id bigint generated always as identity primary key,
  staff_id text not null, at timestamptz not null default now(), step text not null, detail text, ua text);
create index if not exists push_diag_staff_at on private.push_diag (staff_id, at desc);
revoke all on private.push_diag from public, anon, authenticated;

create or replace function public.gid_push_diag(p_step text, p_detail text, p_ua text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff();
begin
  if me is null then return jsonb_build_object('ok', false); end if;
  if (select count(*) from private.push_diag d where d.staff_id = me and d.at > now() - interval '1 hour') >= 60 then return jsonb_build_object('ok', false); end if;
  insert into private.push_diag (staff_id, step, detail, ua) values (me, left(coalesce(p_step, ''), 40), left(coalesce(p_detail, ''), 400), left(coalesce(p_ua, ''), 300));
  if random() < 0.02 then delete from private.push_diag where at < now() - interval '30 days'; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.gid_push_diag(text, text, text) from public;
grant execute on function public.gid_push_diag(text, text, text) to anon, authenticated;

-- Checks (read only)
-- select private.gid_push_badge('s33');
-- select staff_id, at, step, detail, left(ua, 60) from private.push_diag order by id desc limit 30;
