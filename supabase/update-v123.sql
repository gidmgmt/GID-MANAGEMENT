-- GID Management System - update for version 123: staff details and settings are checked by the database too.
-- Same rules as the app, decided by Jack (24 Dec 2026): HR, the System Admin and the MD change staff details, departments and tags.
--   staff:        HR, MD, System Admin: everything. MD, SYSADMIN and BACKUPADMIN tags: only the MD and the System Admin.
--                 Everyone: their own phone and Telegram. No deletes (use "left on").
--   app_settings: own display and alert choices: each person. Permissions: MD, System Admin. "PMs see": MD, System Admin, QS.
--                 Everything else is written only by the server (Google Drive connection, close-out).
-- Requests that come straight from the app run as anon / authenticated and are checked. Server functions, the gid-files helper and
-- the SQL editor are not limited. Works with app versions 122 and 123. Needs update-v26.sql. Safe to run twice.
-- To go back: supabase/undo-v123.sql.

-- The signed-in person's tags and departments (departments as "G:QS"), or an empty list. Only about the caller.
create or replace function public.gid_req_roles() returns text[]
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce((
    select array(select upper(t) from regexp_split_to_table(btrim(coalesce(s.tags, '')), '[\s,;]+') t where t <> '')
        || array(select 'G:' || upper(g) from regexp_split_to_table(btrim(coalesce(s.groups, '')), '[\s,;]+') g where g <> '')
    from public.staff s where s.id = public.gid_req_staff() and s.left_on is null), '{}'::text[])
$$;
revoke all on function public.gid_req_roles() from public;
grant execute on function public.gid_req_roles() to anon, authenticated;

create or replace function public.staff_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; own constant text[] := array['phone', 'telegram_user', 'telegram_chat_id'];
  pow constant text := '[\s,;]+'; was text[]; now_ text[];
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if tg_op = 'DELETE' then raise exception 'Staff records are never deleted. Use Remove staff.' using errcode = '42501'; end if;
  if roles && array['MD', 'SYSADMIN'] then
    if tg_op = 'UPDATE' and new.id is distinct from old.id then raise exception 'The staff record number cannot change.' using errcode = '42501'; end if;
    return new;
  end if;
  if 'HR' = any (roles) then
    now_ := array(select distinct upper(t) from regexp_split_to_table(coalesce(new.tags, ''), pow) t where upper(t) in ('MD', 'SYSADMIN', 'BACKUPADMIN') order by 1);
    was := case when tg_op = 'UPDATE'
      then array(select distinct upper(t) from regexp_split_to_table(coalesce(old.tags, ''), pow) t where upper(t) in ('MD', 'SYSADMIN', 'BACKUPADMIN') order by 1)
      else '{}'::text[] end;
    if now_ is distinct from was then raise exception 'Only the MD or the System Admin can give or remove the MD, SYSADMIN and BACKUPADMIN roles.' using errcode = '42501'; end if;
    if tg_op = 'UPDATE' and new.id is distinct from old.id then raise exception 'The staff record number cannot change.' using errcode = '42501'; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and old.id = me and (to_jsonb(new) - own) = (to_jsonb(old) - own) then return new; end if;
  raise exception 'Only HR, the MD or the System Admin can change staff details.' using errcode = '42501';
end $$;
drop trigger if exists staff_guard on public.staff;
create trigger staff_guard before insert or update or delete on public.staff for each row execute function public.staff_guard();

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
    when new.key = 'permissions' then roles && array['MD', 'SYSADMIN']
    when new.key = 'pm_scope' then roles && array['MD', 'SYSADMIN', 'G:QS']
    else false end;
  if ok is not true then raise exception 'You are not allowed to change this setting.' using errcode = '42501'; end if;
  new.updated_by := me;
  return new;
end $$;
drop trigger if exists app_settings_guard on public.app_settings;
create trigger app_settings_guard before insert or update or delete on public.app_settings for each row execute function public.app_settings_guard();

notify pgrst, 'reload schema';

-- Check: two rows, staff_guard and app_settings_guard, both enabled ("O")
select tgrelid::regclass::text as on_table, tgname, tgenabled from pg_trigger where tgname in ('staff_guard', 'app_settings_guard') order by 1;
