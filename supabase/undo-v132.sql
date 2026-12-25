-- Takes update-v132.sql back: nobody can reach the Bidding org charts any more. The charts themselves stay in the database (nothing is lost);
-- running update-v132.sql again opens them again. Put version 130 or 131 of the app online first.
drop policy if exists "bidding team" on public.bid_charts;
revoke all on public.bid_charts from anon, authenticated;
notify pgrst, 'reload schema';
