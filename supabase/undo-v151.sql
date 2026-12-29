-- Takes update-v151.sql back. Put version 150 of the app online first, then run supabase/update-v150.sql once more
-- (it puts the checks for RFI and RFA back), and then this file. The INS, SI and EOT forms stay in the database, but nobody can read or change them until
-- update-v151.sql runs again. Nothing is lost.
do $$
declare def text := pg_get_functiondef('public.app_settings_guard()'::regprocedure);
begin
  execute regexp_replace(def, $a$when new\.key = 'ins_lists' then roles && array\['MD', 'SYSADMIN', 'QAQC'\]\s*$a$, '');
end $$;
drop policy if exists "price eot read" on public.site_forms;
drop policy if exists "v151 closed" on public.site_forms;
create policy "v151 closed" on public.site_forms as restrictive for all to anon, authenticated using (form_type is distinct from 'INS' and form_type is distinct from 'SI' and form_type is distinct from 'EOT');
notify pgrst, 'reload schema';
