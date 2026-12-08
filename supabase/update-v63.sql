-- v63 (asked by Jack): client claims are IPC (progress) or Milestone (% of the contract value). QS sends straight to Finance.
alter table public.claims add column if not exists claim_type text;
alter table public.claims add column if not exists milestone text;
alter table public.claims add column if not exists pct numeric;
