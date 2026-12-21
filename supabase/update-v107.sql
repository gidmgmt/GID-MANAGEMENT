-- GID Management System · update v107 (approved by Jack, 21 Dec 2026): GID Chat stickers + emoji reactions.
-- 1) Stickers: chat_messages kind 'sticker', body = one key a1..a8 / b1..b8 / c1..c8 (no files, no linked record). A sticker
--    cannot be edited (only deleted). The Telegram copy says "🏷 Sticker: <label>".
-- 2) Reactions: table chat_reactions, one row per message + person + emoji. Only members of the room see and add them; a
--    person changes only his own row and only removed_at (toggle off / on). Rows are never deleted. No Telegram alerts.
-- Needs update-v103.sql first. Safe to run twice; keeps all data. Only the two chat functions below are replaced; everything
-- else in them is exactly as in update-v103.sql.

-- ---------------- 1) Stickers: message guard (v103 + sticker rules) ----------------
create or replace function public.chat_messages_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare a jsonb; att jsonb := '[]'::jsonb; rt text;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'INSERT' then
    -- server clock, never the phone's
    new.sender_id := public.gid_req_staff(); new.created_at := now(); new.edited_at := null; new.removed_at := null;
    if new.kind is null then new.kind := 'text'; end if;
    if new.kind not in ('text', 'photo', 'file', 'voice', 'record', 'sticker') then raise exception 'chat_bad_kind'; end if;
    -- v107 sticker: body = one sticker key (set a/b/c, number 1-8, e.g. 'c3'), no files, no linked record
    if new.kind = 'sticker' then
      if coalesce(new.body, '') !~ '^[abcd][1-8]$' then raise exception 'chat_bad_sticker'; end if;
      if new.attachments is not null and jsonb_typeof(new.attachments) <> 'null' and new.attachments <> '[]'::jsonb then raise exception 'chat_bad_sticker'; end if;
      if new.record is not null and jsonb_typeof(new.record) <> 'null' then raise exception 'chat_bad_sticker'; end if;
    end if;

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
    elsif old.kind = 'sticker' then
      new.body := old.body; new.edited_at := old.edited_at;   -- v107: a sticker cannot be edited into text (only deleted)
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

-- ---------------- 1b) Telegram copy: sticker label (v103 + sticker branch) ----------------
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
          when 'sticker' then '🏷 Sticker: ' || case new.body
            when 'a1' then 'OK boss!' when 'a2' then 'On my way!' when 'a3' then 'So hot!' when 'a4' then 'Done!'
            when 'a5' then 'Rain - stop work' when 'a6' then 'Lunch time!' when 'a7' then 'Need help!' when 'a8' then 'Good morning!'
            when 'b1' then 'Great job!' when 'b2' then 'Thank you!' when 'b3' then 'Let me check' when 'b4' then 'Well done team!'
            when 'b5' then 'Sorry!' when 'b6' then 'Wow!' when 'b7' then 'Hurry up!' when 'b8' then 'Good night!'
            when 'c1' then 'Approved' when 'c2' then 'Checked' when 'c3' then 'Received' when 'c4' then 'Need fix'
            when 'c5' then 'Urgent' when 'c6' then 'Done' when 'c7' then 'On hold' when 'c8' then 'Call me'
            else 'Sticker' end
          else '' end;
  -- (v107: a sticker's body is only its key, so it is not added after the label)
  if coalesce(btrim(new.body), '') <> '' and new.kind is distinct from 'sticker' then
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

-- ---------------- 2) Reactions ----------------
create table if not exists public.chat_reactions (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  room_id text, message_id text, staff_id text, emoji text, removed_at timestamptz
);
create unique index if not exists chat_reactions_msg_staff_emoji_uq on public.chat_reactions (message_id, staff_id, emoji);
create index if not exists chat_reactions_room_idx on public.chat_reactions (room_id, created_at);

-- Insert: the database fills staff_id (the caller), created_at (server clock) and room_id (from the message); the message must
-- exist, be visible to the caller and not be deleted. Update: own row only, and only removed_at (set = now(), cleared = null).
create or replace function public.chat_reactions_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff(); mr text; mrm timestamptz;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'INSERT' then
    select m.room_id, m.removed_at into mr, mrm from public.chat_messages m where m.id = new.message_id;
    if mr is null or mrm is not null then raise exception 'chat_reaction_no_message'; end if;
    new.emoji := btrim(coalesce(new.emoji, ''));
    if new.emoji !~ '^[^<>[:space:]]{1,16}$' or new.emoji ~ '[[:alpha:]]' then raise exception 'chat_bad_emoji'; end if;
    if (select count(*) from public.chat_reactions r where r.message_id = new.message_id and r.staff_id = me and r.removed_at is null) >= 20 then
      raise exception 'chat_bad_emoji';   -- at most 20 different reactions per person per message
    end if;
    new.staff_id := me; new.room_id := mr; new.created_at := now(); new.removed_at := null;
    return new;
  end if;
  if old.staff_id is distinct from me then raise exception 'chat_reaction_denied'; end if;
  new.id := old.id; new.created_at := old.created_at; new.room_id := old.room_id; new.message_id := old.message_id;
  new.staff_id := old.staff_id; new.emoji := old.emoji;
  if new.removed_at is null then
    if old.removed_at is not null then
      -- toggle back on: only while the message still exists
      if not exists (select 1 from public.chat_messages m where m.id = old.message_id and m.removed_at is null) then
        raise exception 'chat_reaction_no_message';
      end if;
      new.created_at := now();        -- changed time, so other phones see it in the quick check
    end if;
  elsif old.removed_at is null then
    new.removed_at := now();          -- toggle off
    new.created_at := now();
  else
    new.removed_at := old.removed_at; -- already off
  end if;
  return new;
end $$;
drop trigger if exists chat_reactions_guard on public.chat_reactions;
create trigger chat_reactions_guard before insert or update on public.chat_reactions for each row execute function public.chat_reactions_guard();

-- Access rules (RLS): members of the room only (same style as the other chat tables; never the broad "signed-in staff" rule)
alter table public.chat_reactions enable row level security;
drop policy if exists "demo open access" on public.chat_reactions;
drop policy if exists "signed-in staff" on public.chat_reactions;
drop policy if exists "chat select" on public.chat_reactions;
drop policy if exists "chat insert" on public.chat_reactions;
drop policy if exists "chat update" on public.chat_reactions;
drop policy if exists "chat delete" on public.chat_reactions;
grant select, insert, update on public.chat_reactions to anon, authenticated;
revoke delete, truncate on public.chat_reactions from anon, authenticated;

create policy "chat select" on public.chat_reactions for select to anon, authenticated using (public.gid_chat_member(room_id));
create policy "chat insert" on public.chat_reactions for insert to anon, authenticated
  with check (public.gid_chat_member(room_id) and staff_id is not distinct from (select public.gid_req_staff()));
create policy "chat update" on public.chat_reactions for update to anon, authenticated
  using (staff_id = (select public.gid_req_staff()) and public.gid_chat_member(room_id))
  with check (staff_id = (select public.gid_req_staff()));

-- ---------------- Checks after running (copy and run by hand) ----------------
-- 1) Rules on chat_reactions. Expect exactly "chat select", "chat insert", "chat update" (no "signed-in staff",
--    no "demo open access", no delete rule).
-- select tablename, policyname, permissive, cmd, roles from pg_policies
--  where schemaname = 'public' and tablename = 'chat_reactions' order by policyname;
--
-- 2) Grants: anon / authenticated have SELECT, INSERT, UPDATE only (no DELETE, no TRUNCATE).
-- select grantee, privilege_type from information_schema.role_table_grants
--  where table_schema = 'public' and table_name = 'chat_reactions' and grantee in ('anon', 'authenticated') order by 1, 2;
--
-- 3) The guards are in place. Expect 3 rows: chat_messages_guard, chat_messages_notify, chat_reactions_guard.
-- select tgrelid::regclass as tbl, tgname from pg_trigger
--  where not tgisinternal and tgname in ('chat_messages_guard', 'chat_messages_notify', 'chat_reactions_guard') order by 2;
--
-- 4) The new rules are in the live functions. Expect sticker_guard = true, sticker_lock = true, sticker_label = true.
-- select position('chat_bad_sticker' in pg_get_functiondef('public.chat_messages_guard()'::regprocedure)) > 0 as sticker_guard,
--        position('a sticker cannot be edited' in pg_get_functiondef('public.chat_messages_guard()'::regprocedure)) > 0 as sticker_lock,
--        position('Sticker: ' in pg_get_functiondef('public.chat_message_notify()'::regprocedure)) > 0 as sticker_label;
--
-- 5) Guard behaviour without touching data (rolls back). Run as a whole in the SQL editor. The editor runs as the owner,
--    so the guards let it through; this only checks the sticker key pattern and the emoji pattern used by the guards.
--    Expect: c3 true, d1 false, a9 false, 'c3 ' false | 👍 true, 👨‍👩‍👧 true, '<b>' false, 'a b' false, 17 chars false.
-- select 'c3' ~ '^[abcd][1-8]$', 'd1' ~ '^[abc][1-8]$', 'a9' ~ '^[abc][1-8]$', 'c3 ' ~ '^[abc][1-8]$',
--        '👍' ~ '^[^<>[:space:]]{1,16}$', '👨‍👩‍👧' ~ '^[^<>[:space:]]{1,16}$', '<b>' ~ '^[^<>[:space:]]{1,16}$',
--        'a b' ~ '^[^<>[:space:]]{1,16}$', repeat('x', 17) ~ '^[^<>[:space:]]{1,16}$';
--
-- 6) Real app test (needs a signed-in app session, so do it from the app): send a sticker 'c3' → appears; send kind 'sticker'
--    body 'hello' → error chat_bad_sticker; react 👍 twice → second insert fails on the unique key (the app must update
--    removed_at instead); react to a deleted message → chat_reaction_no_message; change someone else's reaction → no row
--    changed (the update rule hides other people's rows).

notify pgrst, 'reload schema';
