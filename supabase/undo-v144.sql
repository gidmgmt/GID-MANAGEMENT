-- Undo of update-v144.sql: no more daily executive report. The reports already made stay in the table, closed for the app.
-- (The choice in Settings stays in app_settings; the settings guard keeps the extra key, which does no harm. The chat group is closed, its messages stay in the database.)
do $$ begin if exists (select 1 from cron.job where jobname = 'gid-daily') then perform cron.unschedule('gid-daily'); end if; end $$;
revoke all on public.exec_reports from anon, authenticated;
drop policy if exists "management reads" on public.exec_reports;
drop function if exists private.exec_start();
drop function if exists public.gid_exec_job(text, text);
drop function if exists public.gid_exec_claim(text, date, text, text);
drop function if exists public.gid_exec_done(text, date, text, text, boolean, text);
drop function if exists public.gid_exec_me(text, boolean, text);
drop function if exists public.gid_exec_chat(text, date, text, text);
update public.chat_rooms set removed_at = now() where id = 'exec-daily' and removed_at is null;
drop function if exists private.exec_got(date, text);
drop function if exists private.exec_files();
drop function if exists private.exec_reader(text);
drop function if exists private.exec_hook_ok(text);
drop table if exists private.exec_sends;
drop table if exists private.exec_mine;
delete from private.settings where key = 'daily_hook_secret';
notify pgrst, 'reload schema';
