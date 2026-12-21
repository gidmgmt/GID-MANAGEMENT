-- v93 (approved by Jack): S-curve plan from the BOQ + weekly ticked progress.
-- Safe to run twice; keeps all data.

-- One row per plan save (app id pv-<project>-<version>). The highest version with no removed_at is the current plan.
-- packages = [{scope, weight, boq_sections:[...], boq_amount, plan_start, plan_end, curve:"s"|"even"}]
-- weekly   = [{week_end:"YYYY-MM-DD" (a Sunday), planned:%}] worked out once at save, so the planned line never moves.
-- No approval step (decided by Jack).
create table if not exists public.plan_versions (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text, version int, reason text, packages jsonb, weekly jsonb, created_by text, removed_at timestamptz
);
create unique index if not exists plan_versions_project_version_uq on public.plan_versions (project_id, version);
alter table public.plan_versions enable row level security;
drop policy if exists "signed-in staff" on public.plan_versions;
create policy "signed-in staff" on public.plan_versions for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.plan_versions to anon, authenticated;
revoke delete on public.plan_versions from anon, authenticated;

-- One row per project and week (app id ps-<project>-<week_end>), cut-off Sunday.
-- packages = [{scope, weight, steps_done:[step keys], progress}]; history = corrections [{at, by, scope, step, from, to, reason}]
create table if not exists public.progress_snapshots (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text, week_end date, packages jsonb, actual numeric, planned numeric, plan_version int, imported boolean,
  entered_by text, entered_at timestamptz, updated_by text, updated_at timestamptz, history jsonb
);
create unique index if not exists progress_snapshots_project_week_uq on public.progress_snapshots (project_id, week_end);
alter table public.progress_snapshots enable row level security;
drop policy if exists "signed-in staff" on public.progress_snapshots;
create policy "signed-in staff" on public.progress_snapshots for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.progress_snapshots to anon, authenticated;
revoke delete on public.progress_snapshots from anon, authenticated;

-- Protection (security review): a weekly row keeps its project, week and first author; corrections are only added to
-- history, never edited or wiped; updated_by = the signed-in staff member when the request carries a session.
create or replace function public.progress_snapshot_guard() returns trigger
language plpgsql set search_path = public, pg_catalog as $$
declare oh jsonb := coalesce(old.history, '[]'::jsonb); nh jsonb := coalesce(new.history, '[]'::jsonb); n int; i int; who text;
begin
  new.id := old.id; new.created_at := old.created_at;
  new.project_id := old.project_id; new.week_end := old.week_end;
  new.entered_by := old.entered_by; new.entered_at := old.entered_at;
  if jsonb_typeof(oh) <> 'array' then oh := '[]'::jsonb; end if;
  if jsonb_typeof(nh) <> 'array' then raise exception 'history_append_only'; end if;
  n := jsonb_array_length(oh);
  if jsonb_array_length(nh) < n then raise exception 'history_append_only'; end if;
  for i in 0 .. n - 1 loop
    if (nh -> i) is distinct from (oh -> i) then raise exception 'history_append_only'; end if;
  end loop;
  who := public.gid_req_staff();
  if who is not null then new.updated_by := who; end if;
  return new;
end $$;
drop trigger if exists progress_snapshots_guard on public.progress_snapshots;
create trigger progress_snapshots_guard before update on public.progress_snapshots for each row execute function public.progress_snapshot_guard();

-- New weekly row: the author is the signed-in staff member (when the request carries a session), and any history it starts
-- with must be that person's own entries.
create or replace function public.progress_snapshot_new() returns trigger
language plpgsql set search_path = public, pg_catalog as $$
declare who text := public.gid_req_staff(); h jsonb := coalesce(new.history, '[]'::jsonb);
begin
  if new.entered_at is null then new.entered_at := now(); end if;
  if jsonb_typeof(h) <> 'array' then raise exception 'history_forged'; end if;
  if who is not null then
    new.entered_by := who; new.updated_by := who;
    if exists (select 1 from jsonb_array_elements(h) e where jsonb_typeof(e) <> 'object' or (e ->> 'by') is distinct from who) then
      raise exception 'history_forged';
    end if;
  end if;
  new.history := h;
  return new;
end $$;
drop trigger if exists progress_snapshots_new on public.progress_snapshots;
create trigger progress_snapshots_new before insert on public.progress_snapshots for each row execute function public.progress_snapshot_new();

-- New plan version: created_by is the signed-in staff member (when the request carries a session).
create or replace function public.plan_version_new() returns trigger
language plpgsql set search_path = public, pg_catalog as $$
declare who text := public.gid_req_staff();
begin
  if who is not null then new.created_by := who; end if;
  return new;
end $$;
drop trigger if exists plan_versions_new on public.plan_versions;
create trigger plan_versions_new before insert on public.plan_versions for each row execute function public.plan_version_new();

-- Protection (security review): a saved plan version is fully frozen (the planned line never moves; there is no remove
-- feature yet, so removed_at is frozen too). A new plan = a new row with the next version number.
create or replace function public.plan_version_guard() returns trigger
language plpgsql set search_path = public, pg_catalog as $$
begin
  if new.id is distinct from old.id or new.project_id is distinct from old.project_id or new.version is distinct from old.version
     or new.packages is distinct from old.packages or new.weekly is distinct from old.weekly
     or new.created_by is distinct from old.created_by or new.reason is distinct from old.reason
     or new.removed_at is distinct from old.removed_at then
    raise exception 'plan_version_frozen';
  end if;
  new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists plan_versions_guard on public.plan_versions;
create trigger plan_versions_guard before update on public.plan_versions for each row execute function public.plan_version_guard();

notify pgrst, 'reload schema';
