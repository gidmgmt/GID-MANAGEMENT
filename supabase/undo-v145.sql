-- Undo of update-v145.sql: the four functions as in update-v144.sql (the full document and the presentation are sent again).
-- Put the Edge Function gid-daily of version 144 back first.
create or replace function private.exec_files() returns text[]
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select case (select value ->> 'send' from public.app_settings where key = 'daily_report' order by id limit 1) when 'd' then array['d'] when 'p' then array['p'] else array['d', 'p'] end
$$;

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

create or replace function public.gid_exec_claim(p_hook text, p_day date, p_staff text, p_file text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.exec_hook_ok(p_hook) or not private.exec_reader(p_staff) or p_file is null or p_file not in ('d', 'p') then return false; end if;
  insert into private.exec_sends (day, staff_id, file) values (p_day, p_staff, p_file) on conflict do nothing;
  return found;
end $$;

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
