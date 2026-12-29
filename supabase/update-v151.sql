-- GID Management System - update for version 151: INS (inspection request with a checklist), SI (site instruction) and EOT (extension of time)
-- in Site forms (asked and approved by Jack, 29 Dec 2026). Same table and same paper steps as RFI and RFA (update-v150.sql).
--   * INS: the QA/QC inspector, the project's PM or the MD passes the GID check, with every line of the checklist answered, before the paper goes out.
--   * SI: the project's PM or the MD says if it changes the cost or the time, then the paper goes out.
--   * EOT: made by a PM or a QS; a QS counts the days and the cost, only the MD approves, the client answers on paper, the PM moves the finish date.
--     An EOT carries money (also on the signed scan), so people who do not see prices (update-v124.sql) cannot read EOTs at all.
--   * the checklists can be changed by the QA/QC inspector, the MD and the System Admin (app_settings "ins_lists");
--   * projects.eot_days = days to tell the client about a delay (empty = 28).
-- Needs update-v124.sql, update-v144.sql and update-v150.sql. Run it BEFORE version 151 of the app goes online. Safe to run twice.
-- After running update-v144.sql or update-v150.sql again, run this file again. To go back: supabase/undo-v151.sql.
do $$
begin
  if to_regclass('public.site_forms') is null or to_regprocedure('public.gid_form_pm(text)') is null or to_regprocedure('public.gid_price_blocked()') is null
     or to_regprocedure('public.app_settings_guard()') is null then
    raise exception 'Run supabase/update-v124.sql, update-v144.sql and update-v150.sql first. Nothing was changed.';
  end if;
end $$;

alter table public.projects add column if not exists eot_days int;

create or replace function public.site_forms_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; pm boolean; qa boolean; qs boolean; md boolean; nold int; nnew int; last_ jsonb; ok text[]; first_ text; n int; nitems int;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if me is null or not (roles && array['MD', 'SYSADMIN', 'DOC', 'PROC', 'QAQC', 'G:SITE', 'G:DESIGN', 'G:ENG', 'G:PM', 'G:QS']) then raise exception 'You cannot change site forms.' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(new.rounds, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(new.history, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(new.evidence, '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(new.details, '{}'::jsonb)) <> 'object' then
    raise exception 'The form is not valid.' using errcode = '22023'; end if;
  if coalesce(btrim(new.subject), '') = '' or coalesce(btrim(new.body), '') = '' then raise exception 'Write the subject and the text.' using errcode = '22023'; end if;
  nnew := jsonb_array_length(coalesce(new.rounds, '[]'::jsonb));
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id then raise exception 'The record number cannot change.' using errcode = '42501'; end if;
    new.form_no := old.form_no; new.form_type := old.form_type; new.project_id := old.project_id; new.raised_by := old.raised_by; new.created_at := old.created_at;
  else
    new.raised_by := me; new.created_at := now();
  end if;
  pm := public.gid_form_pm(new.project_id); md := roles && array['MD']; qa := coalesce(pm, false) or roles && array['QAQC']; qs := md or roles && array['G:QS'];
  if new.form_type = 'EOT' and public.gid_price_blocked() then raise exception 'You cannot change this form.' using errcode = '42501'; end if;
  if tg_op = 'INSERT' then
    if new.form_type is null or new.form_type not in ('RFI', 'RFA', 'INS', 'SI', 'EOT') or new.form_no is null or new.form_no not like new.form_type || '-%' then raise exception 'The form number is not valid.' using errcode = '22023'; end if;
    if pm is null then raise exception 'Choose a project.' using errcode = '22023'; end if;
    first_ := case new.form_type when 'INS' then 'GID to check' when 'EOT' then 'QS to count' else 'PM to check' end;
    if nnew <> 0 or new.status is null or (new.status <> first_ and not (new.status = 'Ready to hand over' and new.form_type not in ('INS', 'EOT'))) then raise exception 'A new form starts with the check.' using errcode = '42501'; end if;
    if new.status = 'Ready to hand over' and not pm then raise exception 'The PM checks the form before the paper goes out.' using errcode = '42501'; end if;
    if new.form_type = 'EOT' and not (pm or roles && array['MD', 'G:PM', 'G:QS']) then raise exception 'A PM or a QS makes an EOT.' using errcode = '42501'; end if;
    if new.form_type = 'EOT' and new.details ?| array['days', 'cost', 'moved_to'] then raise exception 'The quantity surveyor counts the days and the cost.' using errcode = '42501'; end if;
    if new.form_type = 'INS' and (jsonb_typeof(new.details -> 'items') is distinct from 'array' or jsonb_array_length(new.details -> 'items') = 0) then raise exception 'Choose the kind of work.' using errcode = '22023'; end if;
    return new;
  end if;
  pm := coalesce(pm, false);

  if old.status in ('Closed', 'A Approved', 'B Approved with comments', 'D Rejected', 'Cancelled', 'Passed', 'Passed with comments', 'Confirmed', 'Confirmed with changes', 'Not confirmed', 'Granted', 'Granted in part', 'Refused') then raise exception 'This form is finished.' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(new.history, '[]'::jsonb)) < jsonb_array_length(coalesce(old.history, '[]'::jsonb)) then raise exception 'The history cannot be made shorter.' using errcode = '42501'; end if;
  nold := jsonb_array_length(coalesce(old.rounds, '[]'::jsonb));
  if nnew < nold or nnew > nold + 1 then raise exception 'The paper trips cannot be removed.' using errcode = '42501'; end if;
  for i in 0 .. nold - 1 loop
    if old.rounds -> i ->> 'back_on' is not null and old.rounds -> i is distinct from new.rounds -> i then raise exception 'A finished paper trip cannot change.' using errcode = '42501'; end if;
  end loop;
  -- the text of the form is the text of the paper: it changes only before the paper goes out, and after the check only by the PM (never on an INS or EOT that was checked)
  if (new.subject, new.body, new.discipline, new.area, new.ref_docs, new.evidence) is distinct from (old.subject, old.body, old.discipline, old.area, old.ref_docs, old.evidence)
     and (old.status not in ('PM to check', 'To correct', 'Ready to hand over', 'GID to check', 'QS to count') or (old.status = 'Ready to hand over' and (not pm or old.form_type in ('INS', 'EOT')))) then
    raise exception 'The text of the form cannot change now.' using errcode = '42501'; end if;
  if new.details is distinct from old.details then
    if old.status = 'Paper outside' and old.form_type = 'INS' and new.status = 'To correct' then -- failed: the lines to check again
      if (new.details - 'checks') is distinct from (old.details - 'checks') then raise exception 'The text of the form cannot change now.' using errcode = '42501'; end if;
    elsif old.status = 'PM to confirm' and new.status in ('Granted', 'Granted in part') then
      if (new.details - 'moved_from' - 'moved_to') is distinct from (old.details - 'moved_from' - 'moved_to') then raise exception 'The text of the form cannot change now.' using errcode = '42501'; end if;
    elsif old.status not in ('PM to check', 'To correct', 'Ready to hand over', 'GID to check', 'QS to count') or (old.status = 'Ready to hand over' and (not pm or old.form_type in ('INS', 'EOT'))) then
      raise exception 'The text of the form cannot change now.' using errcode = '42501'; end if;
    if new.form_type = 'EOT' and not qs and (new.details -> 'days', new.details -> 'cost', new.details -> 'how', new.details -> 'finish') is distinct from (old.details -> 'days', old.details -> 'cost', old.details -> 'how', old.details -> 'finish') then
      raise exception 'The quantity surveyor counts the days and the cost.' using errcode = '42501'; end if;
    -- the results of the checklist are written only by the person who checks, or taken from a failed paper
    if new.form_type = 'INS' and (new.details -> 'checks') is distinct from (old.details -> 'checks') and not (old.status = 'GID to check' and qa) and not (old.status = 'Paper outside' and new.status = 'To correct') then
      raise exception 'The QA/QC inspector or the PM checks the list.' using errcode = '42501'; end if;
  end if;
  if new.status = old.status and (new.answer_code, new.answer, new.answered_by, new.answered_on) is distinct from (old.answer_code, old.answer, old.answered_by, old.answered_on) then
    raise exception 'The answer changes only with a step.' using errcode = '42501'; end if;
  if new.status is distinct from old.status then
    ok := case new.form_type
      when 'INS' then case old.status
        when 'GID to check' then array['Ready to hand over', 'To correct', 'Cancelled'] when 'To correct' then array['GID to check', 'Cancelled']
        when 'Ready to hand over' then array['Paper outside', 'Cancelled'] when 'Paper outside' then array['Passed', 'Passed with comments', 'To correct', 'Cancelled'] else array[]::text[] end
      when 'SI' then case old.status
        when 'PM to check' then array['Ready to hand over', 'To correct', 'Cancelled'] when 'To correct' then array['PM to check', 'Ready to hand over', 'Cancelled']
        when 'Ready to hand over' then array['Paper outside', 'Cancelled'] when 'Paper outside' then array['Confirmed', 'Confirmed with changes', 'Not confirmed', 'Cancelled'] else array[]::text[] end
      when 'EOT' then case old.status
        when 'QS to count' then array['MD to approve', 'Cancelled'] when 'MD to approve' then array['Ready to hand over', 'QS to count', 'Cancelled']
        when 'Ready to hand over' then array['Paper outside', 'Cancelled'] when 'Paper outside' then array['PM to confirm', 'QS to count', 'Refused', 'Cancelled']
        when 'PM to confirm' then array['Granted', 'Granted in part'] else array[]::text[] end
      else case old.status
        when 'PM to check' then array['Ready to hand over', 'With design team', 'To correct', 'Cancelled']
        when 'To correct' then array['PM to check', 'Ready to hand over', 'Cancelled']
        when 'With design team' then array['Answered', 'Ready to hand over', 'Cancelled']
        when 'Ready to hand over' then array['Paper outside', 'Cancelled']
        when 'Paper outside' then array['Answered', 'To correct', 'A Approved', 'B Approved with comments', 'D Rejected', 'Cancelled']
        when 'Answered' then array['Closed', 'To correct'] else array[]::text[] end end;
    if new.status is null or not new.status = any (ok) then raise exception 'This step is not possible now. Open the form again.' using errcode = '42501'; end if;
    last_ := new.rounds -> (nnew - 1);
    if old.status = 'GID to check' and new.status <> 'Cancelled' then
      if not qa then raise exception 'The QA/QC inspector or the PM checks the list.' using errcode = '42501'; end if;
      if new.status = 'Ready to hand over' then
        if jsonb_typeof(new.details -> 'items') is distinct from 'array' or jsonb_typeof(new.details -> 'checks') is distinct from 'array' then raise exception 'Check every line of the list first.' using errcode = '22023'; end if;
        nitems := jsonb_array_length(new.details -> 'items'); select count(*) into n from jsonb_array_elements(new.details -> 'checks') c where c ->> 'v' in ('y', 'x');
        if nitems = 0 or n <> nitems or jsonb_array_length(new.details -> 'checks') <> nitems then raise exception 'Check every line of the list first.' using errcode = '22023'; end if;
      end if;
    elsif new.status = 'MD to approve' then
      if not qs then raise exception 'The quantity surveyor counts the days and the cost.' using errcode = '42501'; end if;
      if coalesce(new.details ->> 'days', '') !~ '^[1-9][0-9]{0,2}$' then raise exception 'Write the extra days as a whole number.' using errcode = '22023'; end if;
    elsif old.status = 'MD to approve' and new.status <> 'Cancelled' then
      if not md then raise exception 'Only the MD approves the days and the cost.' using errcode = '42501'; end if;
    elsif old.status = 'PM to confirm' then
      if not pm then raise exception 'The PM moves the finish date.' using errcode = '42501'; end if;
    elsif not pm and (new.status in ('Ready to hand over', 'With design team') or (old.status = 'PM to check' and new.status = 'To correct')) then raise exception 'The PM checks the form before the paper goes out.' using errcode = '42501'; end if;
    if new.form_type = 'SI' and new.status = 'Ready to hand over' and not coalesce(new.details ->> 'cost' in ('Yes', 'No') and new.details ->> 'time' in ('Yes', 'No'), false) then raise exception 'Choose if it changes the cost and the time.' using errcode = '22023'; end if;
    if new.status = 'Paper outside' and (nnew <> nold + 1 or last_ ->> 'back_on' is not null or coalesce(btrim(last_ ->> 'name'), '') = '') then raise exception 'Write who takes the paper.' using errcode = '22023'; end if;
    if old.status = 'Paper outside' and new.status <> 'Cancelled'
       and (nnew <> nold or last_ ->> 'back_on' is null or jsonb_typeof(last_ -> 'files') is distinct from 'array' or jsonb_array_length(last_ -> 'files') = 0) then
      raise exception 'Add a photo or scan of the signed paper first.' using errcode = '22023'; end if;
    if new.status = 'PM to confirm' and (coalesce(last_ ->> 'got', '') !~ '^[1-9][0-9]{0,2}$' or (last_ ->> 'got')::int > (new.details ->> 'days')::int) then raise exception 'Write the days the client granted.' using errcode = '22023'; end if;
    if old.status = 'With design team' and new.status = 'Answered' and (nnew <> nold + 1 or coalesce(btrim(last_ ->> 'answer'), '') = '') then raise exception 'Write the answer.' using errcode = '22023'; end if;
    if new.status = 'Closed' and not pm and old.raised_by is distinct from me then raise exception 'The person who asked, or the PM, closes it.' using errcode = '42501'; end if;
  elsif nnew <> nold or new.rounds is distinct from old.rounds then
    raise exception 'The paper trips change only with a step.' using errcode = '42501';
  end if;
  return new;
end $$;

-- an EOT is not readable for people who do not see prices
drop policy if exists "price eot read" on public.site_forms; drop policy if exists "v151 closed" on public.site_forms;
create policy "price eot read" on public.site_forms as restrictive for select to anon, authenticated
  using (form_type is distinct from 'EOT' or not (select public.gid_price_blocked()));

-- the checklists: the QA/QC inspector, the MD and the System Admin
do $$
declare def text := pg_get_functiondef('public.app_settings_guard()'::regprocedure);
begin
  if position($a$'ins_lists'$a$ in def) = 0 then
    if position($a$when new.key = 'pm_scope' then$a$ in def) = 0 then raise exception 'app_settings_guard is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$when new.key = 'pm_scope' then$a$, $a$when new.key = 'ins_lists' then roles && array['MD', 'SYSADMIN', 'QAQC']
    when new.key = 'pm_scope' then$a$);
  end if;
end $$;

notify pgrst, 'reload schema';

-- Check: expect 2 rules, 4 triggers, true
select (select count(*) from pg_policies where schemaname = 'public' and tablename = 'site_forms') as rules,
       (select count(*) from pg_trigger where tgrelid = 'public.site_forms'::regclass and not tgisinternal) as triggers,
       position('ins_lists' in pg_get_functiondef('public.app_settings_guard()'::regprocedure)) > 0 as lists;
