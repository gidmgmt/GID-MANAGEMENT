-- GID Management System · v116 (asked by Jack): GID's own Android app 3.0 (no Chrome) gets pop-ups straight from
-- Firebase Cloud Messaging. The app's Firebase address is kept in push_subscriptions as endpoint 'fcmapp:<token>'
-- (same rules as browser devices: own rows, tied to the sign-in session, max 10 devices). gid-push sends to it with the
-- Firebase service account in the Edge Function secret FCM_SERVICE_ACCOUNT (never in the database, files or chat).
-- Safe to run more than once.

create or replace function private.gid_push_endpoint_ok(p text) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(p is not null and length(p) < 1000 and p !~ '\s' and (
    p ~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)(:443)?/'
    or (p ~ '^fcmapp:[A-Za-z0-9_:-]+$' and length(p) between 107 and 407)), false)  -- (Postgres allows at most {255} in a pattern)
$$;
revoke all on function private.gid_push_endpoint_ok(text) from public, anon, authenticated;

-- App 3.0: save this phone's Firebase address for the signed-in person. {ok, id} | {ok:false, error: not_signed_in | bad_token}
create or replace function public.gid_push_subscribe_app(p_token text, p_ua text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); tok text; sid text; t text := btrim(coalesce(p_token, '')); e text;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  begin
    tok := nullif(btrim(current_setting('request.headers', true)::json ->> 'x-gid-session'), '');
  exception when others then tok := null;
  end;
  if tok is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if t !~ '^[A-Za-z0-9_:-]+$' or length(t) not between 100 and 400 then return jsonb_build_object('ok', false, 'error', 'bad_token'); end if;
  e := 'fcmapp:' || t;
  insert into public.push_subscriptions as s (staff_id, endpoint, p256dh, auth, ua, removed_at)
  values (me, e, 'app', 'app', left(coalesce(p_ua, ''), 300), null)
  on conflict (endpoint) do update set staff_id = excluded.staff_id, ua = excluded.ua, removed_at = null,
    last_ok_at = case when s.staff_id = excluded.staff_id then s.last_ok_at end
  returning s.id into sid;
  insert into private.push_links (endpoint, token_hash, at) values (e, private.token_hash(tok), now())
  on conflict (endpoint) do update set token_hash = excluded.token_hash, at = now();
  update public.push_subscriptions set removed_at = now()
  where id in (select x.id from public.push_subscriptions x where x.staff_id = me and x.removed_at is null
               order by greatest(x.last_ok_at, x.created_at) desc nulls last offset 10);
  return jsonb_build_object('ok', true, 'id', sid);
end $$;
revoke all on function public.gid_push_subscribe_app(text, text) from public;
grant execute on function public.gid_push_subscribe_app(text, text) to anon, authenticated;

-- Checks (read only)
-- select private.gid_push_endpoint_ok('fcmapp:' || repeat('a', 150)), private.gid_push_endpoint_ok('fcmapp:bad token');
-- select staff_id, left(endpoint, 12), created_at, last_ok_at from public.push_subscriptions where endpoint like 'fcmapp:%';
