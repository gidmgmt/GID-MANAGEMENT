-- GID Management System - update for version 153: Site mobilization plan also for a project GID is still bidding for (asked by Jack, 29 Dec 2026).
-- Three new columns on mob_plans, nothing else changes for plans of awarded projects: bid_name = the name of the bid, checker = the PM (or the MD) who
-- checks it, site_visit_id = the site visit it came from. Such a plan has an empty project_id. The database also checks:
--   * QS can write only bidding plans; only the chosen PM or the MD lets one pass the check;
--   * a bidding plan has no paper trips and nothing is ticked on site;
--   * when GID wins, the plan moves to a real project once, never back, and a checked plan goes to that project's PM again.
-- Needs update-v152.sql (after running update-v152.sql again, run this file again). Run it BEFORE version 153 of the app goes online.
-- Safe to run twice. To go back: supabase/undo-v153.sql.
do $$
begin
  if to_regclass('public.mob_plans') is null or to_regprocedure('public.mob_plans_guard()') is null then
    raise exception 'Run supabase/update-v152.sql first. Nothing was changed.';
  end if;
end $$;

alter table public.mob_plans add column if not exists bid_name text;
alter table public.mob_plans add column if not exists checker text;
alter table public.mob_plans add column if not exists site_visit_id text;
drop policy if exists "v153 closed" on public.mob_plans;

create or replace function public.mob_plans_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; pm boolean; nold int; nnew int; last_ jsonb; ok text[]; k text; drawn boolean; bid boolean; moved boolean := false;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  -- a plan without a project is for a project GID is still bidding for: the bid team (QS) can draw it too
  bid := coalesce(case when tg_op = 'UPDATE' then old.project_id else new.project_id end, '') = '';
  if me is null or not (roles && array['MD', 'SYSADMIN', 'DOC', 'G:SITE', 'G:DESIGN', 'G:ENG', 'G:PM'] or (bid and roles && array['G:QS'])) then raise exception 'You cannot change site plans.' using errcode = '42501'; end if;
  new.rounds := coalesce(new.rounds, '[]'::jsonb); new.history := coalesce(new.history, '[]'::jsonb); new.setup := coalesce(new.setup, '{}'::jsonb);
  if jsonb_typeof(new.rounds) <> 'array' or jsonb_typeof(new.history) <> 'array' or jsonb_typeof(new.setup) <> 'object'
     or jsonb_typeof(coalesce(new.plan, '{}'::jsonb)) <> 'object' or jsonb_typeof(coalesce(new.base, '{}'::jsonb)) <> 'object' or jsonb_typeof(coalesce(new.info, '{}'::jsonb)) <> 'object' then
    raise exception 'The plan is not valid.' using errcode = '22023'; end if;
  -- the picture of the layout is a file, only its address is kept here
  if length(coalesce(new.base::text, '')) > 3000 or length(coalesce(new.plan::text, '')) > 300000 or length(coalesce(new.info::text, '')) > 3000 then raise exception 'The plan is too big to save.' using errcode = '22023'; end if;
  if coalesce(btrim(new.title), '') = '' then raise exception 'Write a name for the plan.' using errcode = '22023'; end if;
  if length(coalesce(new.bid_name, '')) > 200 then raise exception 'The name is too long.' using errcode = '22023'; end if;
  nnew := jsonb_array_length(new.rounds);

  if tg_op = 'INSERT' then
    new.raised_by := me; new.created_at := now(); new.edit_n := 1; new.rev := 0; new.setup := '{}'::jsonb;
    if new.plan_no is null or new.plan_no not like 'MOB-%' then raise exception 'The plan number is not valid.' using errcode = '22023'; end if;
    if bid then
      new.project_id := '';
      if coalesce(btrim(new.bid_name), '') = '' then raise exception 'Write the name of the bidding project.' using errcode = '22023'; end if;
      if coalesce(new.checker, '') = '' then raise exception 'Choose who checks the plan.' using errcode = '22023'; end if;
    elsif public.gid_form_pm(new.project_id) is null then raise exception 'Choose a project.' using errcode = '22023';
    else new.bid_name := null; new.checker := null; new.site_visit_id := null; end if;
    if nnew <> 0 or new.status is distinct from 'Draft' then raise exception 'A new plan starts as a draft.' using errcode = '42501'; end if;
    return new;
  end if;

  if new.id is distinct from old.id then raise exception 'The record number cannot change.' using errcode = '42501'; end if;
  new.plan_no := old.plan_no; new.raised_by := old.raised_by; new.created_at := old.created_at;
  if old.status = 'Cancelled' then raise exception 'This plan is cancelled.' using errcode = '42501'; end if;
  -- GID won the bid: the plan moves to the real project, once
  if bid and coalesce(new.project_id, '') <> '' then
    if public.gid_form_pm(new.project_id) is null then raise exception 'Choose a project.' using errcode = '22023'; end if;
    moved := true;
  else new.project_id := old.project_id; end if;
  -- who checks: the PM of the project or the MD; for a bid, the PM who was chosen or the MD
  if bid then pm := roles && array['MD'] or (roles && array['G:PM'] and coalesce(old.checker = me, false)); else pm := coalesce(public.gid_form_pm(old.project_id), false); end if;
  if jsonb_array_length(new.history) < jsonb_array_length(coalesce(old.history, '[]'::jsonb)) then raise exception 'The history cannot be made shorter.' using errcode = '42501'; end if;
  nold := jsonb_array_length(coalesce(old.rounds, '[]'::jsonb));
  if nnew < nold or nnew > nold + 1 then raise exception 'The paper trips cannot be removed.' using errcode = '42501'; end if;
  for i in 0 .. nold - 1 loop
    if old.rounds -> i ->> 'back_on' is not null and old.rounds -> i is distinct from new.rounds -> i then raise exception 'A finished paper trip cannot change.' using errcode = '42501'; end if;
    if old.rounds -> i -> 'snap' is distinct from new.rounds -> i -> 'snap' then raise exception 'The plan on the paper cannot change.' using errcode = '42501'; end if;
  end loop;

  drawn := (new.title, new.base, new.plan, new.info, new.bid_name, new.checker, new.site_visit_id) is distinct from (old.title, old.base, old.plan, old.info, old.bid_name, old.checker, old.site_visit_id);
  if bid and (coalesce(btrim(new.bid_name), '') = '' or coalesce(new.checker, '') = '') then raise exception 'Write the name of the bidding project and choose who checks the plan.' using errcode = '22023'; end if;
  if moved and drawn then raise exception 'Move the plan first, then change it.' using errcode = '42501'; end if;
  if not bid and (new.bid_name, new.checker, new.site_visit_id) is distinct from (old.bid_name, old.checker, old.site_visit_id) then raise exception 'The bid details cannot change now.' using errcode = '42501'; end if;
  if drawn then
    if not (old.status in ('Draft', 'To correct') or (pm and old.status in ('PM to check', 'Ready to hand over'))) then raise exception 'The plan cannot change now.' using errcode = '42501'; end if;
    if new.edit_n is distinct from coalesce(old.edit_n, 0) + 1 then raise exception 'Somebody else changed this plan. Close it and open it again.' using errcode = '42501'; end if;
  else new.edit_n := old.edit_n; end if;

  -- set up on site: every tick is added to what the others ticked, with the name and the time of the server
  if new.setup is distinct from old.setup then
    if bid then raise exception 'Move the plan to the project first.' using errcode = '42501'; end if;
    if nold = 0 and old.status not in ('Ready to hand over', 'Paper outside') then raise exception 'The PM checks the plan first.' using errcode = '42501'; end if;
    for k in select jsonb_object_keys(new.setup) loop
      if new.setup -> k is distinct from old.setup -> k then
        if jsonb_typeof(new.setup -> k) <> 'object' then raise exception 'The plan is not valid.' using errcode = '22023'; end if;
        new.setup := jsonb_set(new.setup, array[k], (new.setup -> k) || jsonb_build_object('by', me, 'at', now()));
      end if;
    end loop;
    new.setup := coalesce(old.setup, '{}'::jsonb) || new.setup;
  end if;

  if moved then -- a checked plan is checked once more, now by the PM of the real project
    if nnew <> nold then raise exception 'The paper trips change only with a step.' using errcode = '42501'; end if;
    if (new.answer_code, new.answer) is distinct from (old.answer_code, old.answer) then raise exception 'The answer changes only with a step.' using errcode = '42501'; end if;
    new.status := case when old.status = 'Ready to hand over' then 'PM to check' else old.status end; new.rev := old.rev;
  elsif new.status is distinct from old.status then
    if bid and new.status = 'Paper outside' then raise exception 'Move the plan to the project first.' using errcode = '42501'; end if;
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

notify pgrst, 'reload schema';

-- Check: expect 3 columns, 1 rule, 4 triggers
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'mob_plans' and column_name in ('bid_name', 'checker', 'site_visit_id')) as columns,
       (select count(*) from pg_policies where schemaname = 'public' and tablename = 'mob_plans') as rules,
       (select count(*) from pg_trigger where tgrelid = 'public.mob_plans'::regclass and not tgisinternal) as triggers;
