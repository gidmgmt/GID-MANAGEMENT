-- GID Management System - update for version 122: photos and PDFs in Supabase storage open only for signed-in staff.
-- The bucket gid-demo-files is private. Reading (also the 30-minute links the app asks for) and uploading need a valid staff
-- session in the header x-gid-session, the same check as every table since v26 (public.gid_req_staff).
-- Nobody can change or delete a file from the app; only the gid-files helper can.
-- Files on Google Drive are not touched: gid-files already checks the staff session.
--
-- Run it only AFTER (1) the v122 app is live and (2) the gid-files function of v122 is deployed: older app versions
-- cannot open private files. Needs update-v26.sql. Safe to run twice. No file is moved, changed or deleted.
-- To go back: supabase/undo-v122.sql.

do $$
begin
  if to_regprocedure('public.gid_req_staff()') is null then
    raise exception 'Run supabase/update-v26.sql first (public.gid_req_staff is missing). Nothing was changed.';
  end if;
end $$;

update storage.buckets set public = false where id = 'gid-demo-files';

drop policy if exists "demo files read" on storage.objects;
drop policy if exists "demo files upload" on storage.objects;
drop policy if exists "staff files read" on storage.objects;
drop policy if exists "staff files upload" on storage.objects;
create policy "staff files read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'gid-demo-files' and (select public.gid_req_staff()) is not null);
create policy "staff files upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'gid-demo-files' and (select public.gid_req_staff()) is not null);

-- Check: the answer must show public_bucket = false and only the two "staff files" rules.
-- Any other rule in the list was added by hand and must be looked at.
select (select public from storage.buckets where id = 'gid-demo-files') as public_bucket,
       policyname, cmd, roles, qual, with_check
  from pg_policies where schemaname = 'storage' and tablename = 'objects' order by policyname;
