-- GID Management System · v114 (asked by Jack): "Send me a test pop-up" in My account.
-- The person taps the button → public.gid_push_test() → gid-push /test waits 10 s (time to close GID) → a pop-up with sound
-- on every device where this person turned pop-ups on. Not saved as an alert, never sent to Telegram. Once a minute per person.
-- Safe to run more than once.

create table if not exists private.push_tests (
  id bigint generated always as identity primary key,
  staff_id text not null,
  at timestamptz not null default now(),
  used_at timestamptz
);
create index if not exists push_tests_staff_at on private.push_tests (staff_id, at desc);
revoke all on private.push_tests from public, anon, authenticated;

-- the person's live devices (same rule as gid_push_job: valid sign-in session, active account, not left)
create or replace function private.gid_push_live_subs(p_staff text) returns jsonb
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
  from public.push_subscriptions s
  join private.push_links l on l.endpoint = s.endpoint
  join private.sessions ss on ss.token_hash = l.token_hash and ss.revoked_at is null and ss.expires_at > now()
  join private.accounts ac on ac.id = ss.account_id and ac.status = 'active' and ac.staff_id = s.staff_id
  join public.staff st on st.id = s.staff_id and st.left_on is null
  where s.staff_id = p_staff and s.removed_at is null
$$;
revoke all on function private.gid_push_live_subs(text) from public, anon, authenticated;

-- App: ask for a test pop-up for myself. {ok:true, devices} | {ok:false, error: not_signed_in | wait (seconds) | no_device | not_set_up}
create or replace function public.gid_push_test() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); last timestamptz; n int; hook text; tid bigint;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  perform pg_advisory_xact_lock(hashtext('gid_push_test:' || me)); -- two taps at once: still one test a minute
  select max(t.at) into last from private.push_tests t where t.staff_id = me;
  if last is not null and last > now() - interval '60 seconds' then
    return jsonb_build_object('ok', false, 'error', 'wait', 'seconds', greatest(1, ceil(60 - extract(epoch from now() - last))::int));
  end if;
  n := jsonb_array_length(private.gid_push_live_subs(me));
  if n = 0 then return jsonb_build_object('ok', false, 'error', 'no_device'); end if;
  if not exists (select 1 from private.settings where key = 'vapid_public' and coalesce(btrim(value), '') <> '') then
    return jsonb_build_object('ok', false, 'error', 'not_set_up');
  end if;
  select btrim(value) into hook from private.settings where key = 'push_hook_secret';
  if coalesce(length(hook), 0) < 32 then return jsonb_build_object('ok', false, 'error', 'not_set_up'); end if;
  insert into private.push_tests (staff_id) values (me) returning id into tid;
  delete from private.push_tests where at < now() - interval '30 days';
  perform net.http_post(
    url := 'https://bsqbdfpgsrsostronjyv.supabase.co/functions/v1/gid-push/test',
    body := jsonb_build_object('id', tid),
    headers := jsonb_build_object('content-type', 'application/json', 'x-gid-hook', hook),
    timeout_milliseconds := 30000);
  return jsonb_build_object('ok', true, 'devices', n);
end $$;
revoke all on function public.gid_push_test() from public;
grant execute on function public.gid_push_test() to anon, authenticated;

-- gid-push /test (service role): the devices + keys for one test request, used once, within 2 minutes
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
  return jsonb_build_object('ok', true, 'subs', subs, 'vapid_public', pub, 'vapid_private', prv,
    'subject', coalesce(subj, 'https://gidmgmt.github.io/GID-MANAGEMENT/'));
end $$;
revoke all on function public.gid_push_test_job(text, bigint) from public, anon, authenticated;
grant execute on function public.gid_push_test_job(text, bigint) to service_role;

-- Checks (read only)
-- select proname, prosecdef from pg_proc where proname in ('gid_push_test', 'gid_push_test_job', 'gid_push_live_subs');
-- select staff_id, at, used_at from private.push_tests order by id desc limit 5;
