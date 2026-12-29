-- GID Management System - update for version 148: Site forms, RFI and RFA with the A4 paper (asked and approved by Jack, 29 Dec 2026).
-- One new table, site_forms. The paper goes out to the client, consultant or contractor, is filled in by hand and comes back signed:
-- rounds keeps every trip of the paper (who took it, when, what they answered, the photo of the signed paper). Nothing is ever deleted.
-- Who: everybody who is signed in can read (like the other tables). Site, design, technical staff, PMs, the Document Controller,
-- procurement and the MD can write. The database also checks:
--   * only the PM of the project or the MD lets a form pass "PM to check";
--   * a paper that comes back needs the photo or scan of the signed paper;
--   * a trip that is finished, the number, the project and the person who asked never change; a finished form is closed for changes.
-- Needs update-v29.sql (numbers), update-v46.sql (close-out), update-v123.sql (roles) and update-v142.sql (counting). Run it BEFORE version 148
-- of the app goes online. Safe to run twice. To go back: supabase/undo-v148.sql.
do $$
begin
  if to_regprocedure('public.gid_req_roles()') is null or to_regprocedure('private.gid_number()') is null or to_regprocedure('private.count_changes()') is null
     or to_regprocedure('private.gid_closeout_project_do(text,text,text,text)') is null then
    raise exception 'Run supabase/update-v29.sql, update-v46.sql, update-v123.sql and update-v142.sql first. Nothing was changed.';
  end if;
end $$;

create table if not exists public.site_forms (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  form_type text, form_no text, project_id text, subject text, body text, discipline text, area text, ref_docs text, details jsonb, evidence jsonb,
  due_date date, status text, rev int, answer_code text, answer text, answered_by text, answered_on date, rounds jsonb, history jsonb,
  raised_by text, checked_by text, checked_at timestamptz, reminded_at date, closed_by text, closed_at timestamptz
);
create unique index if not exists site_forms_no_uq on public.site_forms (form_no) where form_no is not null;
create index if not exists site_forms_project_ix on public.site_forms (project_id);

alter table public.site_forms enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'site_forms' loop
    execute format('drop policy %I on public.site_forms', p.policyname);
  end loop;
end $$;
create policy "signed-in staff" on public.site_forms for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.site_forms to anon, authenticated;
revoke delete, truncate, references, trigger on public.site_forms from anon, authenticated;

-- is the signed-in person the PM of this project (named on it, or a PM in its team), or the MD? null = no such project
create or replace function public.gid_form_pm(p_project text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select public.gid_req_roles() && array['MD'] or (public.gid_req_staff() is not null and (coalesce(p.pm_id = public.gid_req_staff(), false)
      or exists (select 1 from public.project_members m where m.project_id = p.id and m.staff_id = public.gid_req_staff() and (coalesce(m.role, '') ~* 'project manager' or public.gid_req_roles() && array['G:PM', 'PD']))))
  from public.projects p where p.id = p_project
$$;
revoke all on function public.gid_form_pm(text) from public;
grant execute on function public.gid_form_pm(text) to anon, authenticated;

create or replace function public.site_forms_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; pm boolean; nold int; nnew int; last_ jsonb; ok text[];
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if me is null or not (roles && array['MD', 'SYSADMIN', 'DOC', 'PROC', 'G:SITE', 'G:DESIGN', 'G:ENG', 'G:PM']) then raise exception 'You cannot change site forms.' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(new.rounds, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(new.history, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(new.evidence, '[]'::jsonb)) <> 'array' then
    raise exception 'The form is not valid.' using errcode = '22023'; end if;
  if coalesce(btrim(new.subject), '') = '' or coalesce(btrim(new.body), '') = '' then raise exception 'Write the subject and the text.' using errcode = '22023'; end if;
  nnew := jsonb_array_length(coalesce(new.rounds, '[]'::jsonb));
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id then raise exception 'The record number cannot change.' using errcode = '42501'; end if;
    new.form_no := old.form_no; new.form_type := old.form_type; new.project_id := old.project_id; new.raised_by := old.raised_by; new.created_at := old.created_at;
  else
    new.raised_by := me; new.created_at := now();
  end if;
  pm := public.gid_form_pm(new.project_id);
  if tg_op = 'INSERT' then
    if new.form_type is null or new.form_type not in ('RFI', 'RFA') or new.form_no is null or new.form_no not like new.form_type || '-%' then raise exception 'The form number is not valid.' using errcode = '22023'; end if;
    if pm is null then raise exception 'Choose a project.' using errcode = '22023'; end if;
    if nnew <> 0 or new.status is null or new.status not in ('PM to check', 'Ready to hand over') then raise exception 'A new form starts with the PM check.' using errcode = '42501'; end if;
    if new.status = 'Ready to hand over' and not pm then raise exception 'The PM checks the form before the paper goes out.' using errcode = '42501'; end if;
    return new;
  end if;
  pm := coalesce(pm, false);

  if old.status in ('Closed', 'A Approved', 'B Approved with comments', 'D Rejected', 'Cancelled') then raise exception 'This form is finished.' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(new.history, '[]'::jsonb)) < jsonb_array_length(coalesce(old.history, '[]'::jsonb)) then raise exception 'The history cannot be made shorter.' using errcode = '42501'; end if;
  nold := jsonb_array_length(coalesce(old.rounds, '[]'::jsonb));
  if nnew < nold or nnew > nold + 1 then raise exception 'The paper trips cannot be removed.' using errcode = '42501'; end if;
  for i in 0 .. nold - 1 loop
    if old.rounds -> i ->> 'back_on' is not null and old.rounds -> i is distinct from new.rounds -> i then raise exception 'A finished paper trip cannot change.' using errcode = '42501'; end if;
  end loop;
  -- the text of the form is the text of the paper: it changes only before the paper goes out, and after the PM check only by the PM
  if (new.subject, new.body, new.discipline, new.area, new.ref_docs, new.details, new.evidence) is distinct from (old.subject, old.body, old.discipline, old.area, old.ref_docs, old.details, old.evidence)
     and (old.status not in ('PM to check', 'To correct', 'Ready to hand over') or (old.status = 'Ready to hand over' and not pm)) then
    raise exception 'The text of the form cannot change now.' using errcode = '42501'; end if;
  if new.status = old.status and (new.answer_code, new.answer, new.answered_by, new.answered_on) is distinct from (old.answer_code, old.answer, old.answered_by, old.answered_on) then
    raise exception 'The answer changes only with a step.' using errcode = '42501'; end if;
  if new.status is distinct from old.status then
    ok := case old.status
      when 'PM to check' then array['Ready to hand over', 'With design team', 'To correct', 'Cancelled']
      when 'To correct' then array['PM to check', 'Ready to hand over', 'Cancelled']
      when 'With design team' then array['Answered', 'Ready to hand over', 'Cancelled']
      when 'Ready to hand over' then array['Paper outside', 'Cancelled']
      when 'Paper outside' then array['Answered', 'To correct', 'A Approved', 'B Approved with comments', 'D Rejected', 'Cancelled']
      when 'Answered' then array['Closed', 'To correct'] else array[]::text[] end;
    if new.status is null or not new.status = any (ok) then raise exception 'This step is not possible now. Open the form again.' using errcode = '42501'; end if;
    if not pm and (new.status in ('Ready to hand over', 'With design team') or (old.status = 'PM to check' and new.status = 'To correct')) then raise exception 'The PM checks the form before the paper goes out.' using errcode = '42501'; end if;
    last_ := new.rounds -> (nnew - 1);
    if new.status = 'Paper outside' and (nnew <> nold + 1 or last_ ->> 'back_on' is not null or coalesce(btrim(last_ ->> 'name'), '') = '') then raise exception 'Write who takes the paper.' using errcode = '22023'; end if;
    if old.status = 'Paper outside' and new.status <> 'Cancelled'
       and (nnew <> nold or last_ ->> 'back_on' is null or jsonb_typeof(last_ -> 'files') is distinct from 'array' or jsonb_array_length(last_ -> 'files') = 0) then
      raise exception 'Add a photo or scan of the signed paper first.' using errcode = '22023'; end if;
    if old.status = 'With design team' and new.status = 'Answered' and (nnew <> nold + 1 or coalesce(btrim(last_ ->> 'answer'), '') = '') then raise exception 'Write the answer.' using errcode = '22023'; end if;
    if new.status = 'Closed' and not pm and old.raised_by is distinct from me then raise exception 'The person who asked, or the PM, closes it.' using errcode = '42501'; end if;
  elsif nnew <> nold or new.rounds is distinct from old.rounds then
    raise exception 'The paper trips change only with a step.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists site_forms_guard on public.site_forms;
create trigger site_forms_guard before insert or update on public.site_forms for each row execute function public.site_forms_guard();
-- two people saving at the same moment never get the same number
drop trigger if exists gid_number on public.site_forms;
create trigger gid_number before insert on public.site_forms for each row execute function private.gid_number('form_no');
-- counted for the early warning (v142), like the other tables
drop trigger if exists z_count_new on public.site_forms; drop trigger if exists z_count_change on public.site_forms;
create trigger z_count_new after insert on public.site_forms referencing new table as changed_rows for each statement when (current_user in ('anon', 'authenticated')) execute function private.count_changes();
create trigger z_count_change after update on public.site_forms referencing new table as changed_rows for each statement when (current_user in ('anon', 'authenticated')) execute function private.count_changes();

do $$
declare def text;
begin
  -- close-out of a project also takes its site forms
  def := pg_get_functiondef('private.gid_closeout_project_do(text,text,text,text)'::regprocedure);
  if position($a$'site_forms'$a$ in def) = 0 then
    if position($a$'project_members','site_visits']$a$ in def) = 0 then raise exception 'gid_closeout_project_do is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$'project_members','site_visits']$a$, $a$'project_members','site_visits','site_forms']$a$);
  end if;
  -- the name of the module in the Telegram alerts
  def := pg_get_functiondef('private.tg_module(text,text)'::regprocedure);
  if position($a$('forms', 'Site forms'$a$ in def) = 0 then
    if position($a$('vo', 'Variations (VO)'$a$ in def) = 0 then raise exception 'tg_module is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$('vo', 'Variations (VO)'$a$, $a$('forms', 'Site forms', 'ទម្រង់ការដ្ឋាន'),
    ('vo', 'Variations (VO)'$a$);
  end if;
end $$;

notify pgrst, 'reload schema';

-- Check: expect 1 rule, 4 triggers
select (select count(*) from pg_policies where schemaname = 'public' and tablename = 'site_forms') as rules,
       (select count(*) from pg_trigger where tgrelid = 'public.site_forms'::regclass and not tgisinternal) as triggers;
