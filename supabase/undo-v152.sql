-- Takes update-v152.sql back: nobody can reach the site mobilization plans any more. The plans themselves stay in the database (nothing is lost);
-- running update-v152.sql again opens them again. Put version 151 of the app online first.
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'mob_plans' loop
    execute format('drop policy %I on public.mob_plans', p.policyname);
  end loop;
end $$;
revoke all on public.mob_plans from anon, authenticated;
notify pgrst, 'reload schema';
