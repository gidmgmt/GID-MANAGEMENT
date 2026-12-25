-- Version 139: the app can no longer delete records. Safe to run again. Undo: supabase/undo-v139.sql
-- GID never deletes: people and records get a status ("Removed", "left") and stay in the history. The database keeps to that rule too.
-- Two lists are really shortened by the app and keep it: a project's team and the holidays.
-- Close-out, "Delete forever" of a site assessment and the clean-up jobs run inside the database and are not touched by this.
revoke delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
grant delete on public.project_members, public.holidays to anon, authenticated;
alter default privileges in schema public revoke delete, truncate, references, trigger on tables from anon, authenticated;   -- also for new tables

-- Check (read only), expect holidays and project_members:
-- select table_name from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and privilege_type = 'DELETE' order by 1;
