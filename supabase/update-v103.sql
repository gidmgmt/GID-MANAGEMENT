-- GID Management System · update v103 (decided by Jack, 21 Dec 2026): GID Chat.
-- Rooms: one per project (that project's team, made and kept in step by gid_chat_sync), 1-to-1 chats (private to the two
-- people, gid_chat_direct) and groups (gid_chat_group). Only active members (left_at empty) can read a room; leavers lose access.
-- Messages are not deleted as rows (removed_at); on Delete the text and files are cleared from the shared table and the
-- original is kept only in private.chat_removed (no app access). A Telegram copy goes only to members not online in GID (no presence for 2 minutes),
-- at most one unread alert per room every 5 minutes; @mentions always alert (same 5-minute guard).
-- Safe to run twice; keeps all data.

-- ---------------- Tables ----------------
create table if not exists public.chat_rooms (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  kind text, project_id text, title text, direct_key text, created_by text, removed_at timestamptz
);
create table if not exists public.chat_members (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  room_id text, staff_id text, role text, joined_at timestamptz default now(), left_at timestamptz, last_read_at timestamptz,
  muted boolean default false
);
create table if not exists public.chat_messages (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  room_id text, sender_id text, kind text, body text, attachments jsonb default '[]'::jsonb, record jsonb,
  mentions jsonb default '[]'::jsonb, edited_at timestamptz, removed_at timestamptz
);
-- one row per person (id = staff_id, the database fills both)
create table if not exists public.staff_presence (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  staff_id text, seen_at timestamptz
);
-- (schema.sql makes the tables from data.js, so defaults and keys are also set here)
alter table public.chat_members alter column joined_at set default now();
alter table public.chat_members alter column muted set default false;
alter table public.chat_messages alter column attachments set default '[]'::jsonb;
alter table public.chat_messages alter column mentions set default '[]'::jsonb;
create unique index if not exists chat_rooms_direct_key_uq on public.chat_rooms (direct_key) where direct_key is not null;
create unique index if not exists chat_rooms_project_uq on public.chat_rooms (project_id) where kind = 'project';
create unique index if not exists chat_members_room_staff_uq on public.chat_members (room_id, staff_id);
create index if not exists chat_members_staff_idx on public.chat_members (staff_id) where left_at is null;
create index if not exists chat_messages_room_at_idx on public.chat_messages (room_id, created_at);
create unique index if not exists staff_presence_staff_uq on public.staff_presence (staff_id);
create index if not exists notifications_chat_guard_idx on public.notifications (to_id, record_id, at) where tbl = 'chat_messages';

-- ---------------- Helpers ----------------
-- Is the signed-in caller an active member of this room? (security definer: no policy loop on chat_members)
create or replace function public.gid_chat_member(p_room text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from public.chat_members m join public.chat_rooms r on r.id = m.room_id
                 where m.room_id = p_room and m.staff_id = public.gid_req_staff() and m.left_at is null and r.removed_at is null);
$$;
create or replace function public.gid_chat_admin(p_room text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from public.chat_members m join public.chat_rooms r on r.id = m.room_id
                 where m.room_id = p_room and m.staff_id = public.gid_req_staff() and m.left_at is null and m.role = 'admin'
                   and r.kind = 'group' and r.removed_at is null);
$$;
-- May this staff member use GID Chat? Same rule as the app's canChat: not left, and in at least one group or System Admin / MD.
create or replace function public.gid_chat_can(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from public.staff s
                 where s.id = p_staff and s.left_on is null
                   and (regexp_replace(coalesce(s.groups, ''), '[\s,]', '', 'g') <> ''
                        or (',' || regexp_replace(coalesce(s.tags, ''), '\s', '', 'g') || ',') ~ ',(SYSADMIN|MD),'));
$$;
revoke all on function public.gid_chat_member(text) from public;
revoke all on function public.gid_chat_admin(text) from public;
revoke all on function public.gid_chat_can(text) from public;
grant execute on function public.gid_chat_member(text) to anon, authenticated;
grant execute on function public.gid_chat_admin(text) to anon, authenticated;
grant execute on function public.gid_chat_can(text) to anon, authenticated;

-- Removed messages: the original text / attachments are kept here (history), never in the public table.
-- No grants to anon / authenticated: only the database owner and service role can read it.
create table if not exists private.chat_removed (
  message_id text primary key,
  room_id text, sender_id text, kind text, body text, attachments jsonb, record jsonb, mentions jsonb,
  sent_at timestamptz, edited_at timestamptz, removed_at timestamptz not null default now(), removed_by text
);
revoke all on private.chat_removed from public, anon, authenticated;

-- Copies one message into private.chat_removed just before it is cleared. Only the sender's own, not yet removed message.
-- (Called by the chat_messages trigger; calling it alone only makes a copy, it never changes the message.)
create or replace function public.gid_chat_keep_removed(p_id text) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff();
begin
  if me is null then return; end if;
  insert into private.chat_removed (message_id, room_id, sender_id, kind, body, attachments, record, mentions, sent_at, edited_at, removed_at, removed_by)
  select m.id, m.room_id, m.sender_id, m.kind, m.body, m.attachments, m.record, m.mentions, m.created_at, m.edited_at, now(), me
  from public.chat_messages m where m.id = p_id and m.sender_id = me and m.removed_at is null
  on conflict (message_id) do nothing;
end $$;
revoke all on function public.gid_chat_keep_removed(text) from public;
grant execute on function public.gid_chat_keep_removed(text) to anon, authenticated;

-- Guards below apply to requests from the app (roles anon / authenticated). The gid_chat_* functions run as the owner and are trusted.

-- ---------------- chat_rooms ----------------
create or replace function public.chat_rooms_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff();
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'INSERT' then
    raise exception 'chat_use_rpc';   -- rooms are made only by gid_chat_sync / gid_chat_direct / gid_chat_group
  else
    new.id := old.id; new.created_at := old.created_at; new.kind := old.kind; new.project_id := old.project_id;
    new.direct_key := old.direct_key; new.created_by := old.created_by;   -- only title / removed_at may change
  end if;
  new.title := left(btrim(coalesce(new.title, '')), 80);
  return new;
end $$;
drop trigger if exists chat_rooms_guard on public.chat_rooms;
create trigger chat_rooms_guard before insert or update on public.chat_rooms for each row execute function public.chat_rooms_guard();

-- ---------------- chat_members ----------------
create or replace function public.chat_members_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff(); rk text;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  select kind into rk from public.chat_rooms where id = new.room_id;
  if tg_op = 'INSERT' then
    -- only a group admin adds people (policy checks it); new rows start clean
    if rk is distinct from 'group' or new.staff_id = me then raise exception 'chat_member_denied'; end if;
    if not public.gid_chat_can(new.staff_id) then raise exception 'chat_no_access'; end if;
    if (select count(*) from public.chat_members where room_id = new.room_id and left_at is null) >= 100 then raise exception 'chat_group_too_big'; end if;
    new.role := case when new.role = 'admin' then 'admin' else 'member' end;
    new.joined_at := now(); new.left_at := null; new.last_read_at := null; new.muted := false; new.created_at := now();
    return new;
  end if;
  new.id := old.id; new.created_at := old.created_at; new.room_id := old.room_id; new.staff_id := old.staff_id;
  if old.staff_id = me then
    -- own row: read mark and mute; may leave a group (not come back by himself)
    new.role := old.role; new.joined_at := old.joined_at;
    if new.left_at is distinct from old.left_at then
      if rk <> 'group' or old.left_at is not null or new.left_at is null then raise exception 'chat_member_denied'; end if;
      new.left_at := now();
    end if;
  else
    -- a group admin: add back / remove (left_at) and role only
    new.last_read_at := old.last_read_at; new.muted := old.muted;
    if new.role not in ('admin', 'member') then new.role := old.role; end if;
    if new.left_at is distinct from old.left_at then
      if new.left_at is null then
        -- adding someone back: same checks as a new member
        if not public.gid_chat_can(old.staff_id) then raise exception 'chat_no_access'; end if;
        if (select count(*) from public.chat_members where room_id = old.room_id and left_at is null) >= 100 then raise exception 'chat_group_too_big'; end if;
        new.joined_at := now();
      else new.left_at := now(); new.joined_at := old.joined_at; end if;
    else new.joined_at := old.joined_at; end if;
  end if;
  return new;
end $$;
drop trigger if exists chat_members_guard on public.chat_members;
create trigger chat_members_guard before insert or update on public.chat_members for each row execute function public.chat_members_guard();

-- ---------------- chat_messages ----------------
create or replace function public.chat_messages_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare a jsonb; att jsonb := '[]'::jsonb; rt text;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'INSERT' then
    -- server clock, never the phone's
    new.sender_id := public.gid_req_staff(); new.created_at := now(); new.edited_at := null; new.removed_at := null;
    if new.kind is null then new.kind := 'text'; end if;
    if new.kind not in ('text', 'photo', 'file', 'voice', 'record') then raise exception 'chat_bad_kind'; end if;

    -- attachments: only our own file links (Google Drive gd:, OneDrive od:, small inline image/audio, this project's storage)
    if new.attachments is null or jsonb_typeof(new.attachments) = 'null' then new.attachments := '[]'::jsonb; end if;
    if jsonb_typeof(new.attachments) <> 'array' or jsonb_array_length(new.attachments) > 20 then raise exception 'chat_bad_attachment'; end if;
    for a in select value from jsonb_array_elements(new.attachments) loop
      if jsonb_typeof(a) <> 'object' or jsonb_typeof(a -> 'ref') is distinct from 'string'
         or (a ->> 'ref') !~ '^(gd:|od:|data:(image|audio)/|https://bsqbdfpgsrsostronjyv\.supabase\.co/storage/)'
         or position('..' in (a ->> 'ref')) > 0 then
        raise exception 'chat_bad_attachment';
      end if;
      if a ? 'name' then a := a || jsonb_build_object('name', left(coalesce(a ->> 'name', ''), 200)); end if;
      att := att || jsonb_build_array(a);
    end loop;
    new.attachments := att;

    -- linked record: only requests / site reports / tasks / documents, kept as {tbl, id, label}
    if new.record is not null and jsonb_typeof(new.record) <> 'null' then
      rt := case when jsonb_typeof(new.record) = 'object' then new.record ->> 'tbl' end;
      if rt is null or rt not in ('requests', 'daily_reports', 'tasks', 'documents')
         or jsonb_typeof(new.record -> 'id') is distinct from 'string' then
        raise exception 'chat_bad_record';
      end if;
      new.record := jsonb_build_object('tbl', rt, 'id', left(new.record ->> 'id', 100), 'label', left(coalesce(new.record ->> 'label', ''), 200));
    else
      new.record := null;
    end if;

    -- @mentions: only people who are active members of this room, at most 50
    if new.mentions is null or jsonb_typeof(new.mentions) <> 'array' then new.mentions := '[]'::jsonb; end if;
    new.mentions := coalesce((
      select jsonb_agg(q.sid) from (
        select distinct x.sid from jsonb_array_elements_text(new.mentions) as x(sid)
        join public.chat_members m on m.room_id = new.room_id and m.staff_id = x.sid and m.left_at is null
        limit 50) q), '[]'::jsonb);
  else
    new.id := old.id; new.created_at := old.created_at; new.room_id := old.room_id; new.sender_id := old.sender_id;
    new.kind := old.kind; new.attachments := old.attachments; new.record := old.record; new.mentions := old.mentions;
    if old.removed_at is not null then
      new.removed_at := old.removed_at; new.body := old.body; new.edited_at := old.edited_at;   -- removed stays removed
    elsif new.removed_at is not null then
      -- Delete = the text and files leave the shared table. A private copy is kept (private.chat_removed) for history.
      perform public.gid_chat_keep_removed(old.id);
      new.removed_at := now(); new.body := ''; new.attachments := '[]'::jsonb; new.record := null; new.edited_at := old.edited_at;
    elsif new.body is distinct from old.body then
      new.edited_at := now();
    else
      new.edited_at := old.edited_at;
    end if;
  end if;
  new.body := left(coalesce(new.body, ''), 4000);
  return new;
end $$;
drop trigger if exists chat_messages_guard on public.chat_messages;
create trigger chat_messages_guard before insert or update on public.chat_messages for each row execute function public.chat_messages_guard();

-- ---------------- staff_presence ----------------
create or replace function public.staff_presence_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff();
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'UPDATE' and old.staff_id is distinct from me then raise exception 'presence_denied'; end if;
  new.staff_id := me; new.id := me; new.seen_at := now();
  if tg_op = 'UPDATE' then new.created_at := old.created_at; end if;
  return new;
end $$;
drop trigger if exists staff_presence_guard on public.staff_presence;
create trigger staff_presence_guard before insert or update on public.staff_presence for each row execute function public.staff_presence_guard();

-- ---------------- Access rules (RLS) ----------------
do $$
declare t text;
begin
  foreach t in array array['chat_rooms', 'chat_members', 'chat_messages', 'staff_presence'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "demo open access" on public.%I', t);
    execute format('drop policy if exists "signed-in staff" on public.%I', t);
    execute format('drop policy if exists "chat select" on public.%I', t);
    execute format('drop policy if exists "chat insert" on public.%I', t);
    execute format('drop policy if exists "chat update" on public.%I', t);
    execute format('grant select, insert, update on public.%I to anon, authenticated', t);
    execute format('revoke delete, truncate on public.%I from anon, authenticated', t);
  end loop;
end $$;
-- Rooms are made only by the gid_chat_* functions (they run as the owner): no direct insert from the app.
revoke insert on public.chat_rooms from anon, authenticated;

create policy "chat select" on public.chat_rooms for select to anon, authenticated using (public.gid_chat_member(id));
create policy "chat update" on public.chat_rooms for update to anon, authenticated
  using (public.gid_chat_admin(id)) with check (kind = 'group');

create policy "chat select" on public.chat_members for select to anon, authenticated using (public.gid_chat_member(room_id));
create policy "chat insert" on public.chat_members for insert to anon, authenticated with check (public.gid_chat_admin(room_id));
create policy "chat update" on public.chat_members for update to anon, authenticated
  using ((staff_id = (select public.gid_req_staff()) and public.gid_chat_member(room_id)) or public.gid_chat_admin(room_id))
  with check (staff_id = (select public.gid_req_staff()) or public.gid_chat_admin(room_id));

create policy "chat select" on public.chat_messages for select to anon, authenticated using (public.gid_chat_member(room_id));
create policy "chat insert" on public.chat_messages for insert to anon, authenticated
  with check (public.gid_chat_member(room_id) and sender_id is not distinct from (select public.gid_req_staff()));
create policy "chat update" on public.chat_messages for update to anon, authenticated
  using (sender_id = (select public.gid_req_staff()) and public.gid_chat_member(room_id))
  with check (sender_id = (select public.gid_req_staff()));

create policy "chat select" on public.staff_presence for select to anon, authenticated using ((select public.gid_req_staff()) is not null);
create policy "chat insert" on public.staff_presence for insert to anon, authenticated
  with check ((select public.gid_req_staff()) is not null and staff_id = (select public.gid_req_staff()));
create policy "chat update" on public.staff_presence for update to anon, authenticated
  using (staff_id = (select public.gid_req_staff())) with check (staff_id = (select public.gid_req_staff()));

-- Chat alerts carry message text. Extra (restrictive) rules on notifications that only touch rows with tbl = 'chat_messages';
-- every other alert keeps the normal "signed-in staff" rule. Read: the person it is for, or the sender. Change / delete
-- (mark read): only the person it is for. Insert: never from the app; chat alerts are made only by the chat_message_notify
-- trigger (security definer, runs as the table owner, which is not held back by these rules).
drop policy if exists "chat alerts private" on public.notifications;
drop policy if exists "chat alerts read" on public.notifications;
drop policy if exists "chat alerts change" on public.notifications;
drop policy if exists "chat alerts delete" on public.notifications;
drop policy if exists "chat alerts insert" on public.notifications;
create policy "chat alerts read" on public.notifications as restrictive for select to anon, authenticated
  using (tbl is distinct from 'chat_messages' or to_id = (select public.gid_req_staff()) or actor_id = (select public.gid_req_staff()));
create policy "chat alerts change" on public.notifications as restrictive for update to anon, authenticated
  using (tbl is distinct from 'chat_messages' or to_id = (select public.gid_req_staff()))
  with check (tbl is distinct from 'chat_messages' or to_id = (select public.gid_req_staff()));
create policy "chat alerts delete" on public.notifications as restrictive for delete to anon, authenticated
  using (tbl is distinct from 'chat_messages' or to_id = (select public.gid_req_staff()));
create policy "chat alerts insert" on public.notifications as restrictive for insert to anon, authenticated
  with check (tbl is distinct from 'chat_messages');

-- ---------------- RPCs the app calls ----------------
-- Project rooms: every active project of the caller (PM or team member, or still in its room) gets a room whose members are
-- the project PM + project_members who have not left the company. Returns the caller's project room ids.
create or replace function public.gid_chat_sync() returns setof text
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff(); p record; rid text;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  for p in
    select pr.id, pr.code, pr.name, pr.pm_id from public.projects pr
    where coalesce(pr.status, '') not in ('Completed', 'Removed') and pr.archived_on is null and pr.removed_at is null
      and (pr.pm_id = me
           or exists (select 1 from public.project_members pm where pm.project_id = pr.id and pm.staff_id = me)
           or exists (select 1 from public.chat_rooms r join public.chat_members m on m.room_id = r.id
                      where r.kind = 'project' and r.project_id = pr.id and m.staff_id = me and m.left_at is null))
  loop
    insert into public.chat_rooms (kind, project_id, title, created_by)
    values ('project', p.id, coalesce(nullif(btrim(p.code), ''), p.name), p.pm_id)
    on conflict (project_id) where kind = 'project' do nothing;
    select id into rid from public.chat_rooms where kind = 'project' and project_id = p.id;
    update public.chat_rooms set title = coalesce(nullif(btrim(p.code), ''), p.name), removed_at = null
      where id = rid and (title is distinct from coalesce(nullif(btrim(p.code), ''), p.name) or removed_at is not null);

    with team as (
      select distinct x.sid from (
        select p.pm_id as sid union all select pm.staff_id from public.project_members pm where pm.project_id = p.id) x
      join public.staff s on s.id = x.sid and s.left_on is null
      where x.sid is not null and x.sid <> '')
    insert into public.chat_members (room_id, staff_id, role, joined_at)
    select rid, t.sid, case when t.sid = p.pm_id then 'admin' else 'member' end, now() from team t
    on conflict (room_id, staff_id) do update
      set left_at = null, role = excluded.role,
          joined_at = case when public.chat_members.left_at is not null then now() else public.chat_members.joined_at end
      where public.chat_members.left_at is not null or public.chat_members.role is distinct from excluded.role;

    update public.chat_members m set left_at = now()
    where m.room_id = rid and m.left_at is null
      and not exists (select 1 from public.staff s where s.id = m.staff_id and s.left_on is null
                        and (s.id = p.pm_id or exists (select 1 from public.project_members pm where pm.project_id = p.id and pm.staff_id = s.id)));

    if exists (select 1 from public.chat_members where room_id = rid and staff_id = me and left_at is null) then
      return next rid;
    end if;
  end loop;
  return;
end $$;

-- 1-to-1: find or make the private room of the caller and one other active staff member
create or replace function public.gid_chat_direct(p_other text) returns text
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff(); k text; rid text;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  p_other := btrim(coalesce(p_other, ''));
  if p_other = '' or p_other = me then raise exception 'chat_bad_person'; end if;
  if not public.gid_chat_can(me) then raise exception 'chat_no_access'; end if;
  if not public.gid_chat_can(p_other) then raise exception 'chat_bad_person'; end if;
  k := least(me, p_other) || '|' || greatest(me, p_other);
  insert into public.chat_rooms (kind, direct_key, created_by) values ('direct', k, me)
  on conflict (direct_key) where direct_key is not null do nothing;
  select id into rid from public.chat_rooms where direct_key = k;
  insert into public.chat_members (room_id, staff_id, role, joined_at)
  values (rid, me, 'member', now()), (rid, p_other, 'member', now())
  on conflict (room_id, staff_id) do update set left_at = null where public.chat_members.left_at is not null;
  return rid;
end $$;

-- Group: the caller is admin; members = the listed staff who may use chat (the caller is always added); at most 100 people
create or replace function public.gid_chat_group(p_title text, p_members text[]) returns text
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff(); rid text; t text := left(btrim(coalesce(p_title, '')), 80); ids text[];
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.gid_chat_can(me) then raise exception 'chat_no_access'; end if;
  if t = '' then raise exception 'chat_title_required'; end if;
  select coalesce(array_agg(distinct x), '{}') into ids
  from unnest(coalesce(p_members, '{}')) as x where x is distinct from me and public.gid_chat_can(x);
  if cardinality(ids) + 1 > 100 then raise exception 'chat_group_too_big'; end if;
  insert into public.chat_rooms (kind, title, created_by) values ('group', t, me) returning id into rid;
  insert into public.chat_members (room_id, staff_id, role, joined_at)
  select rid, x, case when x = me then 'admin' else 'member' end, now()
  from unnest(array_append(ids, me)) as x
  on conflict (room_id, staff_id) do nothing;
  return rid;
end $$;

revoke all on function public.gid_chat_sync() from public;
revoke all on function public.gid_chat_direct(text) from public;
revoke all on function public.gid_chat_group(text, text[]) from public;
grant execute on function public.gid_chat_sync() to anon, authenticated;
grant execute on function public.gid_chat_direct(text) to anon, authenticated;
grant execute on function public.gid_chat_group(text, text[]) to anon, authenticated;

-- ---------------- Telegram copy for people not online ----------------
-- One alert row per member who is away (no presence in 2 minutes) and not muted, or who was @mentioned; skipped while the
-- person still has an unread chat alert for this room from the last 5 minutes. notify_telegram then sends it.
create or replace function public.chat_message_notify() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; m record; sname text; ttl text; bd text; a jsonb; mentioned boolean;
begin
  if new.kind = 'system' or new.removed_at is not null then return new; end if;
  select * into r from public.chat_rooms where id = new.room_id;
  if r.id is null or r.removed_at is not null then return new; end if;
  select coalesce(nullif(btrim(name), ''), new.sender_id) into sname from public.staff where id = new.sender_id;
  sname := coalesce(sname, 'GID');
  ttl := '💬 ' || sname || case when r.kind = 'direct' then '' else ' · ' || coalesce(nullif(btrim(r.title), ''), 'Group') end;
  a := case when jsonb_typeof(new.attachments) = 'array' then new.attachments -> 0 end;
  bd := case new.kind
          when 'photo' then '📷 Photo'
          when 'file' then '📎 ' || coalesce(a ->> 'name', 'File')
          when 'voice' then '🎤 Voice message'
          when 'record' then '🔗 ' || coalesce(new.record ->> 'label', 'Record')
          else '' end;
  if coalesce(btrim(new.body), '') <> '' then
    bd := case when bd = '' then left(new.body, 300) else bd || ' · ' || left(new.body, 300 - length(bd)) end;
  end if;
  for m in
    select cm.staff_id, cm.muted, sp.seen_at from public.chat_members cm
    join public.staff s on s.id = cm.staff_id and s.left_on is null
    left join public.staff_presence sp on sp.staff_id = cm.staff_id
    where cm.room_id = new.room_id and cm.left_at is null and cm.staff_id is distinct from new.sender_id
  loop
    mentioned := jsonb_typeof(new.mentions) = 'array' and new.mentions @> to_jsonb(m.staff_id);
    if not mentioned and (coalesce(m.muted, false) or (m.seen_at is not null and m.seen_at > now() - interval '2 minutes')) then continue; end if;
    if exists (select 1 from public.notifications n where n.tbl = 'chat_messages' and n.to_id = m.staff_id and n.record_id = new.room_id
                 and coalesce(n.read, false) = false and n.at > now() - interval '5 minutes') then continue; end if;
    insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, kind, module, read, at, silent)
    values (m.staff_id, new.sender_id, left(ttl, 200), bd, 'chat_messages', new.room_id, 'chat', 'chat', false, now(), false);
  end loop;
  return new;
exception when others then
  return new; -- an alert problem must never stop a message
end $$;
revoke all on function public.chat_message_notify() from public, anon, authenticated;
drop trigger if exists chat_messages_notify on public.chat_messages;
create trigger chat_messages_notify after insert on public.chat_messages for each row execute function public.chat_message_notify();

-- Telegram layout for chat alerts (added to the live notify_telegram function once)
do $$
declare def text; add text;
begin
  select pg_get_functiondef('public.notify_telegram()'::regprocedure) into def;
  if position('''chat_messages''' in def) = 0 and position('elsif new.tbl = ''welcome''' in def) > 0 then
    add := $a$elsif new.tbl = 'chat_messages' then
    msg := '<b>' || tg_esc(private.tg_cut(new.title, 250)) || '</b>'
      || case when coalesce(new.body, '') <> '' then nl || tg_esc(private.tg_cut(new.body, 1500)) else '' end
      || nl || nl || '<i>Reply in GID Chat / ឆ្លើយតបក្នុង GID Chat</i>' || nl || foot;

  $a$;
    def := replace(def, 'elsif new.tbl = ''welcome''', add || 'elsif new.tbl = ''welcome''');
    execute def;
  end if;
exception when undefined_function then null;  -- no Telegram set up on this database
end $$;

-- ---------------- Checks after running (copy and run by hand) ----------------
-- 1) Rules on the chat tables and notifications. Expect: chat_rooms = "chat select" + "chat update" only (no "chat insert",
--    no "signed-in staff" / "demo open access"); chat_members / chat_messages / staff_presence = chat select/insert/update;
--    notifications = "signed-in staff" (permissive) + 4 restrictive "chat alerts …" (read / change / delete / insert).
-- select tablename, policyname, permissive, cmd, roles from pg_policies
--  where schemaname = 'public' and tablename in ('chat_rooms', 'chat_members', 'chat_messages', 'staff_presence', 'notifications')
--  order by tablename, policyname;
--
-- 2) The app cannot insert rooms directly. Expect: no row with privilege_type = 'INSERT'.
-- select grantee, privilege_type from information_schema.role_table_grants
--  where table_schema = 'public' and table_name = 'chat_rooms' and grantee in ('anon', 'authenticated') order by 1, 2;
--
-- 3) notify_telegram has the chat branch exactly once. Expect: chat_branches = 1.
-- select (length(d) - length(replace(d, 'elsif new.tbl = ''chat_messages''', ''))) / length('elsif new.tbl = ''chat_messages''') as chat_branches
--   from (select pg_get_functiondef('public.notify_telegram()'::regprocedure) as d) f;
--
-- 4) The chat alert trigger can still write past the new notifications rules (owner of the function owns the table,
--    or has bypassrls). Expect: same_owner = true or owner_bypass = true.
-- select pg_get_userbyid(p.proowner) as fn_owner, pg_get_userbyid(c.relowner) as table_owner,
--        p.proowner = c.relowner as same_owner, r.rolbypassrls as owner_bypass, c.relforcerowsecurity as forced
--   from pg_proc p, pg_class c, pg_roles r
--  where p.oid = 'public.chat_message_notify()'::regprocedure and c.oid = 'public.notifications'::regclass and r.oid = p.proowner;
--
-- 5) The removed-message copies are private. Expect: no rows.
-- select grantee, privilege_type from information_schema.role_table_grants
--  where table_schema = 'private' and table_name = 'chat_removed' and grantee in ('anon', 'authenticated');

notify pgrst, 'reload schema';
