-- v53 (asked by Jack): design daily report in the design team's Telegram form: per project stage, next / pending, issue.
alter table public.daily_reports add column if not exists design_meta jsonb;
