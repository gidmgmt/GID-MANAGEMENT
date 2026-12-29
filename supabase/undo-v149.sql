-- Takes update-v149.sql back: the team schedule is no longer checked. The column and the schedules in it stay (nothing is lost); older versions of the app do not read them.
-- Put version 148 or older of the app online first.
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
