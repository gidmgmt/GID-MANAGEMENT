-- v59 (asked by Jack): a weekly report can be removed. It is kept (soft delete) and hidden in the app.
alter table public.weekly_reports add column if not exists removed_at timestamptz;
alter table public.weekly_reports add column if not exists removed_by text;
alter table public.weekly_reports add column if not exists removed_reason text;
