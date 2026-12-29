-- GID Management System - update for version 152: Site mobilization plan (asked by Jack, 29 Dec 2026).
-- One new table, mob_plans: the site facilities arranged on the project's own site layout. The A3 paper goes out to the client and comes
-- back signed: rounds keeps every trip with a copy of the plan as it was on the paper. setup = what the site has already set up.
-- Nothing is ever deleted. Who: everybody who is signed in can read. Site, design, technical staff, PMs, the Document Controller and the MD
-- can write. The database also checks:
--   * only the PM of the project or the MD lets a plan pass the PM check, and only they change it after it was sent to the PM;
--   * a paper that comes back needs the photo or scan of the signed paper, and a finished trip never changes;
--   * the number, the project and the person who made it never change, and two people cannot overwrite each other's drawing (edit_n).
-- Needs update-v150.sql. Run it BEFORE version 152 of the app goes online. Safe to run twice. To go back: supabase/undo-v152.sql.
do $$
begin
  if to_regprocedure('public.gid_form_pm(text)') is null or to_regprocedure('private.gid_number()') is null or to_regprocedure('private.count_changes()') is null then
    raise exception 'Run supabase/update-v150.sql first. Nothing was changed.';
  end if;
end $$;

create table if not exists public.mob_plans (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  plan_no text, project_id text, title text, base jsonb, plan jsonb, info jsonb, edit_n int, setup jsonb,
  due_date date, status text, rev int, answer_code text, answer text, rounds jsonb, history jsonb,
  raised_by text, checked_by text, checked_at timestamptz, reminded_at date
);
create unique index if not exists mob_plans_no_uq on public.mob_plans (plan_no) where plan_no is not null;
create index if not exists mob_plans_project_ix on public.mob_plans (project_id);

alter table public.mob_plans enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'mob_plans' loop
    execute format('drop policy %I on public.mob_plans', p.policyname);
  end loop;
end $$;
create policy "signed-in staff" on public.mob_plans for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.mob_plans to anon, authenticated;
revoke delete, truncate, references, trigger on public.mob_plans from anon, authenticated;

create or replace function public.mob_plans_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; pm boolean; nold int; nnew int; last_ jsonb; ok text[]; k text; drawn boolean;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if me is null or not (roles && array['MD', 'SYSADMIN', 'DOC', 'G:SITE', 'G:DESIGN', 'G:ENG', 'G:PM']) then raise exception 'You cannot change site plans.' using errcode = '42501'; end if;
  new.rounds := coalesce(new.rounds, '[]'::jsonb); new.history := coalesce(new.history, '[]'::jsonb); new.setup := coalesce(new.setup, '{}'::jsonb);
  if jsonb_typeof(new.rounds) <> 'array' or jsonb_typeof(new.history) <> 'array' or jsonb_typeof(new.setup) <> 'object'
     or jsonb_typeof(coalesce(new.plan, '{}'::jsonb)) <> 'object' or jsonb_typeof(coalesce(new.base, '{}'::jsonb)) <> 'object' or jsonb_typeof(coalesce(new.info, '{}'::jsonb)) <> 'object' then
    raise exception 'The plan is not valid.' using errcode = '22023'; end if;
  -- the picture of the layout is a file, only its address is kept here
  if length(coalesce(new.base::text, '')) > 3000 or length(coalesce(new.plan::text, '')) > 300000 or length(coalesce(new.info::text, '')) > 3000 then raise exception 'The plan is too big to save.' using errcode = '22023'; end if;
  if coalesce(btrim(new.title), '') = '' then raise exception 'Write a name for the plan.' using errcode = '22023'; end if;
  nnew := jsonb_array_length(new.rounds);

  if tg_op = 'INSERT' then
    new.raised_by := me; new.created_at := now(); new.edit_n := 1; new.rev := 0; new.setup := '{}'::jsonb;
    if new.plan_no is null or new.plan_no not like 'MOB-%' then raise exception 'The plan number is not valid.' using errcode = '22023'; end if;
    if public.gid_form_pm(new.project_id) is null then raise exception 'Choose a project.' using errcode = '22023'; end if;
    if nnew <> 0 or new.status is distinct from 'Draft' then raise exception 'A new plan starts as a draft.' using errcode = '42501'; end if;
    return new;
  end if;

  if new.id is distinct from old.id then raise exception 'The record number cannot change.' using errcode = '42501'; end if;
  new.plan_no := old.plan_no; new.project_id := old.project_id; new.raised_by := old.raised_by; new.created_at := old.created_at;
  pm := coalesce(public.gid_form_pm(old.project_id), false);
  if old.status = 'Cancelled' then raise exception 'This plan is cancelled.' using errcode = '42501'; end if;
  if jsonb_array_length(new.history) < jsonb_array_length(coalesce(old.history, '[]'::jsonb)) then raise exception 'The history cannot be made shorter.' using errcode = '42501'; end if;
  nold := jsonb_array_length(coalesce(old.rounds, '[]'::jsonb));
  if nnew < nold or nnew > nold + 1 then raise exception 'The paper trips cannot be removed.' using errcode = '42501'; end if;
  for i in 0 .. nold - 1 loop
    if old.rounds -> i ->> 'back_on' is not null and old.rounds -> i is distinct from new.rounds -> i then raise exception 'A finished paper trip cannot change.' using errcode = '42501'; end if;
    if old.rounds -> i -> 'snap' is distinct from new.rounds -> i -> 'snap' then raise exception 'The plan on the paper cannot change.' using errcode = '42501'; end if;
  end loop;

  drawn := (new.title, new.base, new.plan, new.info) is distinct from (old.title, old.base, old.plan, old.info);
  if drawn then
    if not (old.status in ('Draft', 'To correct') or (pm and old.status in ('PM to check', 'Ready to hand over'))) then raise exception 'The plan cannot change now.' using errcode = '42501'; end if;
    if new.edit_n is distinct from coalesce(old.edit_n, 0) + 1 then raise exception 'Somebody else changed this plan. Close it and open it again.' using errcode = '42501'; end if;
  else new.edit_n := old.edit_n; end if;

  -- set up on site: every tick is added to what the others ticked, with the name and the time of the server
  if new.setup is distinct from old.setup then
    if nold = 0 and old.status not in ('Ready to hand over', 'Paper outside') then raise exception 'The PM checks the plan first.' using errcode = '42501'; end if;
    for k in select jsonb_object_keys(new.setup) loop
      if new.setup -> k is distinct from old.setup -> k then
        if jsonb_typeof(new.setup -> k) <> 'object' then raise exception 'The plan is not valid.' using errcode = '22023'; end if;
        new.setup := jsonb_set(new.setup, array[k], (new.setup -> k) || jsonb_build_object('by', me, 'at', now()));
      end if;
    end loop;
    new.setup := coalesce(old.setup, '{}'::jsonb) || new.setup;
  end if;

  if new.status is distinct from old.status then
    ok := case old.status
      when 'Draft' then array['PM to check', 'Ready to hand over', 'Cancelled']
      when 'To correct' then array['PM to check', 'Ready to hand over', 'Cancelled']
      when 'PM to check' then array['Ready to hand over', 'To correct', 'Cancelled']
      when 'Ready to hand over' then array['Paper outside', 'To correct', 'Cancelled']
      when 'Paper outside' then array['Approved', 'Approved with comments', 'To correct', 'Cancelled']
      when 'Approved' then array['Draft'] when 'Approved with comments' then array['Draft'] else array[]::text[] end;
    if new.status is null or not new.status = any (ok) then raise exception 'This step is not possible now. Open the plan again.' using errcode = '42501'; end if;
    if not pm and (new.status = 'Ready to hand over' or (new.status = 'To correct' and old.status in ('PM to check', 'Ready to hand over'))) then raise exception 'The PM checks the plan before the paper goes out.' using errcode = '42501'; end if;
    if new.status in ('PM to check', 'Ready to hand over') and jsonb_array_length(case when jsonb_typeof(new.plan -> 'items') = 'array' then new.plan -> 'items' else '[]'::jsonb end) = 0 then raise exception 'Arrange the facilities first.' using errcode = '22023'; end if;
    last_ := new.rounds -> (nnew - 1);
    if new.status = 'Paper outside' then
      if nnew <> nold + 1 or last_ ->> 'back_on' is not null or coalesce(btrim(last_ ->> 'name'), '') = '' then raise exception 'Write who takes the paper.' using errcode = '22023'; end if;
      if last_ -> 'snap' -> 'plan' is distinct from new.plan then raise exception 'The plan on the paper is not the plan in the system. Open the plan again.' using errcode = '22023'; end if;
    elsif nnew <> nold then raise exception 'The paper trips change only with a step.' using errcode = '42501'; end if;
    if old.status = 'Paper outside' and new.status <> 'Cancelled'
       and (last_ ->> 'back_on' is null or jsonb_typeof(last_ -> 'files') is distinct from 'array' or jsonb_array_length(last_ -> 'files') = 0) then
      raise exception 'Add a photo or scan of the signed paper first.' using errcode = '22023'; end if;
    if old.status <> 'Paper outside' and new.status <> 'Paper outside' and new.rounds is distinct from old.rounds then raise exception 'The paper trips change only with a step.' using errcode = '42501'; end if;
    -- the next revision starts when the paper came back to correct, or when an approved plan is changed
    new.rev := coalesce(old.rev, 0) + case when (old.status = 'Paper outside' and new.status = 'To correct') or new.status = 'Draft' then 1 else 0 end;
  else
    if new.rounds is distinct from old.rounds then raise exception 'The paper trips change only with a step.' using errcode = '42501'; end if;
    if (new.answer_code, new.answer) is distinct from (old.answer_code, old.answer) then raise exception 'The answer changes only with a step.' using errcode = '42501'; end if;
    new.rev := old.rev;
  end if;
  if new.status = 'Ready to hand over' and old.status <> 'Ready to hand over' then new.checked_by := me; new.checked_at := now(); else new.checked_by := old.checked_by; new.checked_at := old.checked_at; end if;
  return new;
end $$;
drop trigger if exists mob_plans_guard on public.mob_plans;
create trigger mob_plans_guard before insert or update on public.mob_plans for each row execute function public.mob_plans_guard();
drop trigger if exists gid_number on public.mob_plans;
create trigger gid_number before insert on public.mob_plans for each row execute function private.gid_number('plan_no');
drop trigger if exists z_count_new on public.mob_plans; drop trigger if exists z_count_change on public.mob_plans;
create trigger z_count_new after insert on public.mob_plans referencing new table as changed_rows for each statement when (current_user in ('anon', 'authenticated')) execute function private.count_changes();
create trigger z_count_change after update on public.mob_plans referencing new table as changed_rows for each statement when (current_user in ('anon', 'authenticated')) execute function private.count_changes();

do $$
declare def text;
begin
  -- close-out of a project also takes its site plans
  def := pg_get_functiondef('private.gid_closeout_project_do(text,text,text,text)'::regprocedure);
  if position($a$'mob_plans'$a$ in def) = 0 then
    if position($a$'site_visits','site_forms']$a$ in def) = 0 then raise exception 'gid_closeout_project_do is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$'site_visits','site_forms']$a$, $a$'site_visits','site_forms','mob_plans']$a$);
  end if;
  -- the name of the module in the Telegram alerts
  def := pg_get_functiondef('private.tg_module(text,text)'::regprocedure);
  if position($a$('mob', 'Site mobilization'$a$ in def) = 0 then
    if position($a$('vo', 'Variations (VO)'$a$ in def) = 0 then raise exception 'tg_module is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$('vo', 'Variations (VO)'$a$, $a$('mob', 'Site mobilization', 'ផែនការរៀបចំការដ្ឋាន'),
    ('vo', 'Variations (VO)'$a$);
  end if;
end $$;

notify pgrst, 'reload schema';

-- Check: expect 1 rule, 4 triggers
select (select count(*) from pg_policies where schemaname = 'public' and tablename = 'mob_plans') as rules,
       (select count(*) from pg_trigger where tgrelid = 'public.mob_plans'::regclass and not tgisinternal) as triggers;
