-- GID Management System - goes back to the file rules from before version 122 (see update-v122.sql).
-- Use it only if staff cannot open or send photos after update-v122.sql, and only until the cause is fixed; then run
-- update-v122.sql again. No file is changed or deleted.
-- The v122 app and gid-files helper work with both the old and the new rules, so they can stay.

update storage.buckets set public = true where id = 'gid-demo-files';

drop policy if exists "staff files read" on storage.objects;
drop policy if exists "staff files upload" on storage.objects;
drop policy if exists "demo files read" on storage.objects;
drop policy if exists "demo files upload" on storage.objects;
create policy "demo files read" on storage.objects for select to anon, authenticated using (bucket_id = 'gid-demo-files');
create policy "demo files upload" on storage.objects for insert to anon, authenticated with check (bucket_id = 'gid-demo-files');
