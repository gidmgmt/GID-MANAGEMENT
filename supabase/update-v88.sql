-- GID Management System · update v88 (asked by Jack, 17 Dec 2026): edit a sent announcement.
-- The app saves the new text and when / who edited it; existing alerts get the new title quietly (Telegram fires only on insert).
-- Safe to run more than once.
alter table public.announcements add column if not exists edited_at timestamptz;
alter table public.announcements add column if not exists edited_by text;
notify pgrst, 'reload schema';
