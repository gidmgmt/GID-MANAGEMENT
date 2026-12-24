-- Takes update-v126.sql back: the guard goes away. The column reply_to stays (nothing is lost, and the v126 app keeps working).
-- Only after the app is back on version 125 or older may the column be removed by hand:
--   alter table public.chat_messages drop column if exists reply_to;
drop trigger if exists chat_reply_guard on public.chat_messages;
drop function if exists public.chat_reply_guard();
