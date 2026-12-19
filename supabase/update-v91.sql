-- GID Management System · update v91 (decided by Jack, 19 Dec 2026): a site "End of day" report can be sent only from 16:00.
-- Why: a site engineer pressed End of day in the morning by mistake; later the real End of day was refused as "already sent".
-- How: the existing insert trigger daily_reports_server_time (new site reports, late_minutes = -1) now refuses an
-- End of day report when the server time in Phnom Penh is before 16:00. The send time is what counts (an offline
-- report sent later is fine). Edits (UPDATE), Design reports, Morning and Overtime reports are not affected.
-- Everything the trigger did before (server send time, report date, late morning flag) is kept exactly.
-- Safe to run more than once.

-- Pure helper (no data read): is the End of day report open at this moment? 16:00 Phnom Penh or later.
create or replace function public.gid_eod_open(at_time timestamptz) returns boolean
language sql stable set search_path = pg_catalog, public as $$
  select ((at_time at time zone 'Asia/Phnom_Penh')::time >= time '16:00');
$$;
grant execute on function public.gid_eod_open(timestamptz) to anon, authenticated;

create or replace function public.daily_report_server_time() returns trigger language plpgsql set search_path = public, pg_catalog as $$
declare loc timestamp; mins int;
begin
  if coalesce(new.kind, 'Site') <> 'Design' and new.late_minutes = -1 then
    -- v91: End of day only from 16:00 Phnom Penh time (server clock).
    if new.session = 'End of day' and not public.gid_eod_open(now()) then
      raise exception 'eod_too_early: End of day report can be sent from 16:00'
        using errcode = 'P0001', hint = 'Send a Morning report now, or send End of day after 16:00.';
    end if;
    loc := now() at time zone 'Asia/Phnom_Penh';
    new.submitted_at := now();
    new.report_date := loc::date;
    mins := extract(hour from loc)::int * 60 + extract(minute from loc)::int - 9 * 60;
    if new.session = 'Morning' and mins >= 0 then new.late := true; new.late_minutes := mins;
    else new.late := false; new.late_minutes := 0; end if;
  end if;
  return new;
end $$;

-- Same trigger as before: BEFORE INSERT only (edits go through daily_reports_keep_place, untouched).
drop trigger if exists daily_reports_server_time on public.daily_reports;
create trigger daily_reports_server_time before insert on public.daily_reports for each row execute function public.daily_report_server_time();

notify pgrst, 'reload schema';
