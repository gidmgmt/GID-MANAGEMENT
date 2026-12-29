-- Takes update-v150.sql back: nobody can reach the Site forms (RFI, RFA) any more. The forms themselves stay in the database (nothing is lost);
-- running update-v150.sql again opens them again. Put version 149 of the app online first.
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'site_forms' loop
    execute format('drop policy %I on public.site_forms', p.policyname);
  end loop;
end $$;
revoke all on public.site_forms from anon, authenticated;
notify pgrst, 'reload schema';
