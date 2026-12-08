-- v60: weekly report presentation. Keeps the PM's slide choice, order and own slides on the report.
alter table public.weekly_reports add column if not exists slides jsonb;
