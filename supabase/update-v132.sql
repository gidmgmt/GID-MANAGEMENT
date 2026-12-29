-- GID Management System - update for version 132: Bidding org charts (asked by Jack, 25 Dec 2026).
-- One new table, bid_charts: org charts made for tenders. Being on one of these charts gives a person nothing and tells them nothing:
-- the table is not connected to projects, project teams, alerts, chat rooms or report reminders.
-- Who: only Quantity Surveying, the Document Controller (tag DOC) and the MD can read, make, change or remove a chart. The database checks it.
-- layout = who sits beside or under whom on the A3 page (empty = the app arranges the people itself).
-- Nothing is ever deleted: Remove only marks the chart. The database keeps who made it and who changed it last.
-- Needs update-v29.sql (numbers) and update-v123.sql (roles). Run it BEFORE version 132 of the app goes online. Safe to run twice.
-- After running this file again, run update-v147.sql and update-v149.sql too (phone numbers, team schedule).
-- To go back: supabase/undo-v132.sql.
do $$
begin
  if to_regprocedure('public.gid_req_roles()') is null or to_regprocedure('private.gid_number()') is null then
    raise exception 'Run supabase/update-v29.sql and update-v123.sql first. Nothing was changed.';
  end if;
end $$;

create table if not exists public.bid_charts (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  chart_no text, name text, client text, location text, site_visit_id text, md_id text, pm_id text, team jsonb, layout jsonb,
  author_id text, updated_by text, updated_at timestamptz, removed_at timestamptz, removed_by text, removed_reason text
);
create unique index if not exists bid_charts_no_uq on public.bid_charts (chart_no) where chart_no is not null;

-- only this one rule may stand on the table (any wider one is taken away)
alter table public.bid_charts enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'bid_charts' loop
    execute format('drop policy %I on public.bid_charts', p.policyname);
  end loop;
end $$;
create policy "bidding team" on public.bid_charts for all to anon, authenticated
  using ((select public.gid_req_roles()) && array['MD', 'DOC', 'G:QS']) with check ((select public.gid_req_roles()) && array['MD', 'DOC', 'G:QS']);
grant select, insert, update on public.bid_charts to anon, authenticated;
revoke delete, truncate on public.bid_charts from anon, authenticated;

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
  new.updated_by := me; new.updated_at := now();
  return new;
end $$;
drop trigger if exists bid_charts_guard on public.bid_charts;
create trigger bid_charts_guard before insert or update on public.bid_charts for each row execute function public.bid_charts_guard();
-- two people saving at the same moment never get the same number
drop trigger if exists gid_number on public.bid_charts;
create trigger gid_number before insert on public.bid_charts for each row execute function private.gid_number('chart_no');

notify pgrst, 'reload schema';

-- Check: expect 1 rule, 2 triggers
select (select count(*) from pg_policies where schemaname = 'public' and tablename = 'bid_charts') as rules,
       (select count(*) from pg_trigger where tgrelid = 'public.bid_charts'::regclass and not tgisinternal) as triggers;
