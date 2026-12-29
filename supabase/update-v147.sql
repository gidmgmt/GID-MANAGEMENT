-- GID Management System - update for version 147: phone numbers on the Bidding org charts (asked by Jack, 29 Dec 2026).
-- One new column, phones: only the numbers corrected for that chart, {"staff id": "number"} ("" = show no number). All other numbers come from the staff list,
-- which these charts never change. Who may read and save the charts stays as in update-v132.sql.
-- Needs update-v132.sql; running that file again needs this one after it. Run it BEFORE version 147 of the app goes online. Safe to run twice.
-- To go back: supabase/undo-v147.sql.
alter table public.bid_charts add column if not exists phones jsonb;

create or replace function public.bid_charts_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  me := public.gid_req_staff();
  if tg_op = 'INSERT' then
    new.author_id := me; new.created_at := now(); new.removed_at := null; new.removed_by := null; new.removed_reason := null;
  else
    if old.removed_at is not null then raise exception 'This org chart was removed.' using errcode = '42501'; end if;
    new.id := old.id; new.chart_no := old.chart_no; new.author_id := old.author_id; new.created_at := old.created_at;
    if new.removed_at is not null then new.removed_at := now(); new.removed_by := me; end if;
  end if;
  if coalesce(btrim(new.name), '') = '' then raise exception 'Type the bid or project name.' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(new.team, '[]'::jsonb)) <> 'array' then raise exception 'The team list is not valid.' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(new.layout, '[]'::jsonb)) not in ('array', 'null') then raise exception 'The layout is not valid.' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(new.phones, '{}'::jsonb)) not in ('object', 'null') then raise exception 'The phone numbers are not valid.' using errcode = '22023'; end if;
  if jsonb_typeof(new.phones) = 'object' and exists (select 1 from jsonb_each(new.phones) p where jsonb_typeof(p.value) <> 'string' or length(p.value #>> '{}') > 40 or (p.value #>> '{}') ~ '[^0-9 +()./,-]') then
    raise exception 'A phone number has only digits, spaces and + ( ) - / signs.' using errcode = '22023';
  end if;
  new.updated_by := me; new.updated_at := now();
  return new;
end $$;

notify pgrst, 'reload schema';

-- Check: expect 1 column, true
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'bid_charts' and column_name = 'phones') as columns,
       pg_get_functiondef('public.bid_charts_guard()'::regprocedure) like '%new.phones%' as checked;
