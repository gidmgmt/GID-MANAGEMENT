-- Undo of update-v144.sql: no more daily executive report. The reports already made stay in the table, closed for the app.
do $$ begin if exists (select 1 from cron.job where jobname = 'gid-daily') then perform cron.unschedule('gid-daily'); end if; end $$;
revoke all on public.exec_reports from anon, authenticated;
drop policy if exists "management reads" on public.exec_reports;
drop function if exists private.exec_start();
drop function if exists public.gid_exec_job(text);
drop function if exists public.gid_exec_claim(text, date, text);
drop function if exists public.gid_exec_done(text, date, text, boolean, text);
drop function if exists public.gid_exec_me(text, boolean);
drop function if exists private.exec_reader(text);
drop function if exists private.exec_hook_ok(text);
drop table if exists private.exec_sends;
drop table if exists private.exec_mine;
delete from private.settings where key = 'daily_hook_secret';
notify pgrst, 'reload schema';
