-- Takes update-v153.sql back. Put version 152 of the app online first, then run supabase/update-v152.sql once more (it puts the checks of version 152
-- back), and then this file. Plans of bidding projects stay in the database, but nobody can read or change them until update-v153.sql runs again.
-- Nothing is lost.
drop policy if exists "v153 closed" on public.mob_plans;
create policy "v153 closed" on public.mob_plans as restrictive for all to anon, authenticated using (coalesce(project_id, '') <> '') with check (coalesce(project_id, '') <> '');
notify pgrst, 'reload schema';
