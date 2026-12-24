-- GID Management System · update v126 (asked by Jack, 24 Dec 2026): Reply to a message in GID Chat.
-- Adds one column, chat_messages.reply_to = the id of the message that is answered, and one small guard:
--   * a message can only answer a message of the same chat (anything else is saved as a normal message);
--   * the link cannot be changed afterwards.
-- The words of the answered message are not copied, so a deleted message stays deleted everywhere.
-- Who may read or send is unchanged (members of the chat only, update-v103.sql). Needs update-v103.sql.
-- Run it BEFORE the v126 app goes online. Safe to run twice; no data is changed. To go back: undo-v126.sql.
do $$
begin
  if to_regprocedure('public.chat_messages_guard()') is null then
    raise exception 'Run supabase/update-v103.sql first (the GID Chat tables are missing). Nothing was changed.';
  end if;
end $$;

alter table public.chat_messages add column if not exists reply_to text;

create or replace function public.chat_reply_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'UPDATE' then new.reply_to := old.reply_to; return new; end if;
  if new.reply_to is not null and not exists (
    select 1 from public.chat_messages m where m.id = new.reply_to and m.room_id = new.room_id and m.kind is distinct from 'system') then
    new.reply_to := null;
  end if;
  return new;
end $$;
drop trigger if exists chat_reply_guard on public.chat_messages;
create trigger chat_reply_guard before insert or update on public.chat_messages for each row execute function public.chat_reply_guard();

-- the app sees the new column at once
notify pgrst, 'reload schema';

-- Check: expect true, 1
select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'chat_messages' and column_name = 'reply_to') as has_column,
       (select count(*) from pg_trigger where tgname = 'chat_reply_guard') as guard;
