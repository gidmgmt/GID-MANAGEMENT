-- Undo of version 138: no more daily copies. Copies already on Google Drive and in Telegram stay, and still open with their recovery key.
select cron.unschedule(jobname) from cron.job where jobname in ('gid-backup', 'gid-backup-watch');
drop function if exists public.gid_backup_status(), public.gid_backup_set_key(text, text, text, text), public.gid_backup_now(),
  public.gid_backup_job(text, uuid), public.gid_backup_rows(text, text, text, text, int), public.gid_backup_done(text, uuid, boolean, jsonb),
  private.backup_watch(), private.backup_start(text), private.backup_tables(), private.backup_hook_ok(text);
drop table if exists private.backup_log;
delete from private.settings where key in ('backup_hook_secret', 'backup_key');
notify pgrst, 'reload schema';
