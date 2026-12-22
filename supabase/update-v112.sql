-- GID Management System · update v112 (asked by Jack, 22 Dec 2026): Web Push, step 2 of notifications.
-- Pop-ups and the app icon number on phones and computers even when GID is closed.
--   - public.push_subscriptions: one row per browser/device that said "yes" to notifications. A person sees only his own rows;
--     the app never writes the table directly: it calls gid_push_subscribe / gid_push_unsubscribe.
--   - Each subscription is tied to the sign-in session that made it (private.push_links). When that session ends (Sign out,
--     the System Admin signs the device out, account disabled, staff left) the device gets no more pop-ups.
--   - Trigger notifications_push: after a new notification (not silent, with a person) → pg_net → Edge Function gid-push /send.
--     It never blocks or fails the insert. Only called when that person has a device and push is set up.
--   - Keys in private.settings (never readable by the app): push_hook_secret (made here, random, never shown),
--     vapid_public / vapid_private (made by gid-push /setup), push_subject (optional, "mailto:..." or https URL).
-- Safe to run twice; keeps all data.

create extension if not exists pg_net;
create schema if not exists private;
revoke all on schema private from anon, authenticated;
create table if not exists private.settings (key text primary key, value text);
revoke all on private.settings from anon, authenticated;

-- ---------------- Table ----------------
create table if not exists public.push_subscriptions (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  staff_id text, endpoint text, p256dh text, auth text, ua text, last_ok_at timestamptz, removed_at timestamptz
);
alter table public.push_subscriptions add column if not exists staff_id text;
alter table public.push_subscriptions add column if not exists endpoint text;
alter table public.push_subscriptions add column if not exists p256dh text;
alter table public.push_subscriptions add column if not exists auth text;
alter table public.push_subscriptions add column if not exists ua text;
alter table public.push_subscriptions add column if not exists last_ok_at timestamptz;
alter table public.push_subscriptions add column if not exists removed_at timestamptz;
create unique index if not exists push_subscriptions_endpoint_uq on public.push_subscriptions (endpoint);
create index if not exists push_subscriptions_staff_idx on public.push_subscriptions (staff_id) where removed_at is null;

-- which sign-in session made each subscription (sha256 of the session token, like private.sessions.token_hash)
create table if not exists private.push_links (endpoint text primary key, token_hash text not null, at timestamptz not null default now());
-- each notification is pushed once (a repeated /send call does nothing)
create table if not exists private.push_sent (notification_id text primary key, at timestamptz not null default now());
revoke all on private.push_links from public, anon, authenticated;
revoke all on private.push_sent from public, anon, authenticated;

-- the hook secret between the database and gid-push: random, made once, never shown
insert into private.settings (key, value)
values ('push_hook_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

-- ---------------- Helpers ----------------
-- Only real browser push services (same list as isPushEndpoint in supabase/functions/gid-push/webpush.js)
create or replace function private.gid_push_endpoint_ok(p text) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(p is not null and length(p) < 1000 and p !~ '\s'
    and p ~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)(:443)?/', false)
$$;
-- Is p_hook the hook secret? (compares digests)
create or replace function private.gid_push_hook_ok(p_hook text) returns boolean
language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select coalesce(length(p_hook) >= 32 and exists (
    select 1 from private.settings where key = 'push_hook_secret' and length(btrim(value)) >= 32
      and sha256(convert_to(btrim(value), 'UTF8')) = sha256(convert_to(p_hook, 'UTF8'))), false)
$$;
revoke all on function private.gid_push_endpoint_ok(text) from public, anon, authenticated;
revoke all on function private.gid_push_hook_ok(text) from public, anon, authenticated;

-- ---------------- Guard ----------------
create or replace function public.push_subscriptions_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.gid_push_endpoint_ok(new.endpoint) then raise exception 'push_bad_endpoint'; end if;
  if current_user in ('anon', 'authenticated') then
    -- (no write grants for the app; kept in case grants change) the row is always the caller's, server clock
    if tg_op = 'INSERT' then
      new.staff_id := public.gid_req_staff(); new.created_at := now(); new.last_ok_at := null;
    else
      new.id := old.id; new.created_at := old.created_at; new.staff_id := old.staff_id; new.endpoint := old.endpoint; new.last_ok_at := old.last_ok_at;
    end if;
    if new.staff_id is null or new.staff_id is distinct from public.gid_req_staff() then raise exception 'not_signed_in'; end if;
  end if;
  new.ua := left(new.ua, 300);
  return new;
end $$;
drop trigger if exists push_subscriptions_guard on public.push_subscriptions;
create trigger push_subscriptions_guard before insert or update on public.push_subscriptions
  for each row execute function public.push_subscriptions_guard();

-- ---------------- Access rules: own rows, read only ----------------
-- (update-v26.sql skips this table, so running it again never adds the broad "signed-in staff" rule; the restrictive
--  rule below keeps it own-rows-only even if it did.)
alter table public.push_subscriptions enable row level security;
drop policy if exists "demo open access" on public.push_subscriptions;
drop policy if exists "signed-in staff" on public.push_subscriptions;
drop policy if exists "push own read" on public.push_subscriptions;
drop policy if exists "push own only" on public.push_subscriptions;
create policy "push own read" on public.push_subscriptions for select to anon, authenticated
  using (staff_id = (select public.gid_req_staff()));
create policy "push own only" on public.push_subscriptions as restrictive for all to anon, authenticated
  using (staff_id = (select public.gid_req_staff())) with check (staff_id = (select public.gid_req_staff()));
revoke all on public.push_subscriptions from anon, authenticated;
grant select on public.push_subscriptions to anon, authenticated;

-- ---------------- App functions ----------------
-- Save this browser's subscription for the signed-in person. Re-subscribing moves the endpoint to the current person
-- and the current session. At most 10 live devices per person (the least recently used extra ones are switched off).
-- Returns {ok:true, id} or {ok:false, error: not_signed_in | bad_endpoint | bad_key}.
create or replace function public.gid_push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_ua text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); tok text; sid text;
  e text := btrim(coalesce(p_endpoint, '')); k text := btrim(coalesce(p_p256dh, '')); a text := btrim(coalesce(p_auth, ''));
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  begin
    tok := nullif(btrim(current_setting('request.headers', true)::json ->> 'x-gid-session'), '');
  exception when others then tok := null;
  end;
  if tok is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if not private.gid_push_endpoint_ok(e) then return jsonb_build_object('ok', false, 'error', 'bad_endpoint'); end if;
  if k !~ '^[A-Za-z0-9_+/=-]{80,100}$' or a !~ '^[A-Za-z0-9_+/=-]{16,32}$' then return jsonb_build_object('ok', false, 'error', 'bad_key'); end if;
  insert into public.push_subscriptions as s (staff_id, endpoint, p256dh, auth, ua, removed_at)
  values (me, e, k, a, left(coalesce(p_ua, ''), 300), null)
  on conflict (endpoint) do update set staff_id = excluded.staff_id, p256dh = excluded.p256dh, auth = excluded.auth,
    ua = excluded.ua, removed_at = null,
    last_ok_at = case when s.staff_id = excluded.staff_id then s.last_ok_at end
  returning s.id into sid;
  insert into private.push_links (endpoint, token_hash, at) values (e, private.token_hash(tok), now())
  on conflict (endpoint) do update set token_hash = excluded.token_hash, at = now();
  update public.push_subscriptions set removed_at = now()
  where id in (select x.id from public.push_subscriptions x where x.staff_id = me and x.removed_at is null
               order by greatest(x.last_ok_at, x.created_at) desc nulls last offset 10);
  return jsonb_build_object('ok', true, 'id', sid);
end $$;

-- Switch off pop-ups on this browser (only the caller's own row). Returns {ok, removed: 0|1}.
create or replace function public.gid_push_unsubscribe(p_endpoint text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); n int;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  update public.push_subscriptions set removed_at = now()
  where endpoint = btrim(coalesce(p_endpoint, '')) and staff_id = me and removed_at is null;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'removed', n);
end $$;

-- The VAPID public key the browser needs to subscribe (null when push is not set up, or no session)
create or replace function public.gid_push_public_key() returns text
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if public.gid_req_staff() is null then return null; end if;
  return (select nullif(btrim(value), '') from private.settings where key = 'vapid_public');
end $$;

revoke all on function public.gid_push_subscribe(text, text, text, text) from public;
revoke all on function public.gid_push_unsubscribe(text) from public;
revoke all on function public.gid_push_public_key() from public;
grant execute on function public.gid_push_subscribe(text, text, text, text) to anon, authenticated;
grant execute on function public.gid_push_unsubscribe(text) to anon, authenticated;
grant execute on function public.gid_push_public_key() to anon, authenticated;

-- ---------------- gid-push Edge Function only (service role + hook secret) ----------------
create or replace function public.gid_push_setup_state(p_hook text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare pub text; prv text;
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  select nullif(btrim(value), '') into pub from private.settings where key = 'vapid_public';
  select nullif(btrim(value), '') into prv from private.settings where key = 'vapid_private';
  return jsonb_build_object('ok', true, 'ready', pub is not null and prv is not null, 'public_key', case when prv is not null then pub end);
end $$;

-- Stores a new key pair only when it is missing (never replaces working keys: every browser would have to subscribe again)
create or replace function public.gid_push_save_keys(p_hook text, p_public text, p_private text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare pub text; prv text;
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  perform pg_advisory_xact_lock(hashtext('gid_push_keys'));
  select nullif(btrim(value), '') into pub from private.settings where key = 'vapid_public';
  select nullif(btrim(value), '') into prv from private.settings where key = 'vapid_private';
  if pub is not null and prv is not null then return jsonb_build_object('ok', true, 'created', false, 'public_key', pub); end if;
  if coalesce(p_public, '') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(p_private, '') !~ '^[A-Za-z0-9_-]{43}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_key');
  end if;
  insert into private.settings (key, value) values ('vapid_public', p_public) on conflict (key) do update set value = excluded.value;
  insert into private.settings (key, value) values ('vapid_private', p_private) on conflict (key) do update set value = excluded.value;
  return jsonb_build_object('ok', true, 'created', true, 'public_key', p_public);
end $$;

-- Everything /send needs for one notification: text, badge number, live devices (whose session is still valid), keys.
create or replace function public.gid_push_job(p_hook text, p_id text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare n record; pub text; prv text; subj text; subs jsonb; alerts int := 0; chats int := 0; fresh boolean;
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  select nullif(btrim(value), '') into pub from private.settings where key = 'vapid_public';
  select nullif(btrim(value), '') into prv from private.settings where key = 'vapid_private';
  if pub is null or prv is null then return jsonb_build_object('ok', true, 'skip', 'not_set_up'); end if;
  select x.id, x.to_id, x.title, x.body, x.tbl, x.record_id, x.kind, x.silent, x.at into n from public.notifications x where x.id = p_id;
  if not found then return jsonb_build_object('ok', true, 'skip', 'no_row'); end if;
  if coalesce(n.silent, false) or n.to_id is null then return jsonb_build_object('ok', true, 'skip', 'silent'); end if;
  if coalesce(n.at, now()) < now() - interval '1 day' then return jsonb_build_object('ok', true, 'skip', 'old'); end if;
  insert into private.push_sent (notification_id) values (n.id) on conflict do nothing returning true into fresh;
  if fresh is null then return jsonb_build_object('ok', true, 'skip', 'done'); end if;
  if random() < 0.05 then delete from private.push_sent where at < now() - interval '3 days'; end if;
  -- flood guard: at most 30 pop-ups to one person in 10 minutes (the alert itself still shows in the app and on Telegram)
  if (select count(*) from private.push_sent ps join public.notifications nn on nn.id = ps.notification_id
      where nn.to_id = n.to_id and ps.at > now() - interval '10 minutes') > 30 then
    return jsonb_build_object('ok', true, 'skip', 'too_many');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb) into subs
  from public.push_subscriptions s
  join private.push_links l on l.endpoint = s.endpoint
  join private.sessions ss on ss.token_hash = l.token_hash and ss.revoked_at is null and ss.expires_at > now()
  join private.accounts ac on ac.id = ss.account_id and ac.status = 'active' and ac.staff_id = s.staff_id
  join public.staff st on st.id = s.staff_id and st.left_on is null
  where s.staff_id = n.to_id and s.removed_at is null;
  if jsonb_array_length(subs) = 0 then return jsonb_build_object('ok', true, 'skip', 'no_device'); end if;

  -- badge = unread alerts (not chat; same as the app's unreadCount) + unread chat messages in rooms not muted
  select count(*) into alerts from public.notifications x
  where x.to_id = n.to_id and coalesce(x.read, false) = false and x.kind is distinct from 'chat';
  begin
    select count(*) into chats from public.chat_messages m
    join public.chat_members cm on cm.room_id = m.room_id and cm.staff_id = n.to_id and cm.left_at is null and not coalesce(cm.muted, false)
    join public.chat_rooms r on r.id = m.room_id and r.removed_at is null
    where m.sender_id is distinct from n.to_id and m.kind is distinct from 'system' and m.removed_at is null
      and m.created_at > coalesce(cm.last_read_at, cm.joined_at, '-infinity'::timestamptz);
  exception when others then chats := 0;
  end;
  select nullif(btrim(value), '') into subj from private.settings where key = 'push_subject';
  if subj is not null and subj !~ '^(mailto:|https://)' then subj := null; end if;
  return jsonb_build_object('ok', true,
    'n', jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'tbl', n.tbl, 'record_id', n.record_id, 'kind', n.kind),
    'badge', alerts + chats, 'subs', subs, 'vapid_public', pub, 'vapid_private', prv,
    'subject', coalesce(subj, 'https://gidmgmt.github.io/GID-MANAGEMENT/'));
end $$;

-- Results: delivered → last_ok_at; 404/410 from the push service (browser unsubscribed) → removed_at
create or replace function public.gid_push_result(p_hook text, p_ok text[], p_gone text[]) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  update public.push_subscriptions set last_ok_at = now() where id = any(coalesce(p_ok, array[]::text[])) and removed_at is null;
  update public.push_subscriptions set removed_at = now() where id = any(coalesce(p_gone, array[]::text[])) and removed_at is null;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.gid_push_setup_state(text) from public, anon, authenticated;
revoke all on function public.gid_push_save_keys(text, text, text) from public, anon, authenticated;
revoke all on function public.gid_push_job(text, text) from public, anon, authenticated;
revoke all on function public.gid_push_result(text, text[], text[]) from public, anon, authenticated;
grant execute on function public.gid_push_setup_state(text) to service_role;
grant execute on function public.gid_push_save_keys(text, text, text) to service_role;
grant execute on function public.gid_push_job(text, text) to service_role;
grant execute on function public.gid_push_result(text, text[], text[]) to service_role;

-- ---------------- Trigger: new notification → gid-push ----------------
create or replace function public.notify_push() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare hook text;
begin
  if coalesce(new.silent, false) or new.to_id is null then return new; end if;
  if not exists (select 1 from public.push_subscriptions s where s.staff_id = new.to_id and s.removed_at is null) then return new; end if;
  if not exists (select 1 from private.settings where key = 'vapid_public' and coalesce(btrim(value), '') <> '') then return new; end if;
  select btrim(value) into hook from private.settings where key = 'push_hook_secret';
  if coalesce(length(hook), 0) < 32 then return new; end if;
  perform net.http_post(
    url := 'https://bsqbdfpgsrsostronjyv.supabase.co/functions/v1/gid-push/send',
    body := jsonb_build_object('id', new.id),
    headers := jsonb_build_object('content-type', 'application/json', 'x-gid-hook', hook),
    timeout_milliseconds := 15000);
  return new;
exception when others then
  return new; -- a push problem must never stop work in the app
end $$;
revoke all on function public.notify_push() from public, anon, authenticated;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications for each row execute function public.notify_push();

-- ---------------- Checks (read only) ----------------
-- 1. table, rules, grants: expect 2 policies, anon/authenticated = SELECT only
-- select policyname, permissive, cmd from pg_policies where tablename = 'push_subscriptions' order by 1;
-- select grantee, privilege_type from information_schema.role_table_grants
--  where table_schema = 'public' and table_name = 'push_subscriptions' and grantee in ('anon', 'authenticated') order by 1, 2;
-- 2. settings present (lengths only, never the values): push_hook_secret 64; after /setup vapid_public 87, vapid_private 43
-- select key, length(value) from private.settings where key in ('push_hook_secret', 'vapid_public', 'vapid_private', 'push_subject') order by 1;
-- 3. trigger and functions
-- select tgname from pg_trigger where tgrelid = 'public.notifications'::regclass and tgname in ('notifications_push', 'notifications_telegram');
-- select proname from pg_proc where proname like 'gid_push_%' order by 1;
-- 4. last calls to gid-push (status only)
-- select id, status_code, left(content, 120) from net._http_response order by id desc limit 5;

notify pgrst, 'reload schema';

-- v112 security review: the app's sign-in roles should never read pg_net's outgoing queue or responses (they hold hook headers).
-- NOTE (run 22 Dec 2026): Supabase grants these to PUBLIC as supabase_admin, so these revokes change nothing; the protection is
-- that schema "net" is not in the Data API's exposed schemas (Settings → API → Exposed schemas: keep it to public/graphql_public).
revoke all on net.http_request_queue from anon, authenticated;
revoke all on net._http_response from anon, authenticated;
