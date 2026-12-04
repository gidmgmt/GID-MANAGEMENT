-- GID Management System · Version 33
-- 1. Site reports can be edited by the person who sent them. The edit time is kept (edited_at, edited_by).
-- 2. The location of a sent report can never change: the database keeps the place, distance, time sent, late flag,
--    project, date, session and author of the first send, whatever the app sends.
-- 3. Sign in once: sessions no longer end at 03:00 every night. They last until the person signs out, the System Admin
--    signs the device out, or the account is disabled.
-- Safe to run more than once.

alter table public.daily_reports add column if not exists edited_at timestamptz;
alter table public.daily_reports add column if not exists edited_by text;

create or replace function public.daily_report_keep_place() returns trigger
language plpgsql set search_path = public as $$
begin
  new.lat := old.lat; new.lng := old.lng; new.loc_acc := old.loc_acc; new.distance_m := old.distance_m;
  new.loc_status := old.loc_status; new.loc_note := old.loc_note;
  new.submitted_at := old.submitted_at; new.late := old.late; new.late_minutes := old.late_minutes;
  new.project_id := old.project_id; new.report_date := old.report_date; new.session := old.session;
  new.author_id := old.author_id; new.kind := old.kind;
  return new;
end $$;
drop trigger if exists daily_reports_keep_place on public.daily_reports;
create trigger daily_reports_keep_place before update on public.daily_reports for each row execute function public.daily_report_keep_place();

-- Sign in once: a new sign-in lasts ten years (in practice: until signed out), and open sign-ins are extended the same way.
create or replace function private.gid_next_cutoff(p_at timestamptz default now()) returns timestamptz
language sql stable set search_path = public, private, extensions as $$ select p_at + interval '10 years' $$;
update private.sessions set expires_at = now() + interval '10 years'
where revoked_at is null and expires_at > now();
