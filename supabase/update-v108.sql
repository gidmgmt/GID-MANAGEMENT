-- GID Management System · update v108 (asked by Jack, 22 Dec 2026): sticker set D "Team" (GID staff 3D avatars, d1..d8).
-- Changes only the sticker key pattern in chat_messages_guard ([abc] -> [abcd]) and adds the d1..d8 labels to the Telegram
-- copy in chat_message_notify. Everything else in both functions stays as in update-v107.sql. Safe to run twice.
do $$
declare def text;
begin
  def := pg_get_functiondef('public.chat_messages_guard()'::regprocedure);
  if position('^[abc][1-8]$' in def) > 0 then execute replace(def, '^[abc][1-8]$', '^[abcd][1-8]$'); end if;
  def := pg_get_functiondef('public.chat_message_notify()'::regprocedure);
  if position('''d1''' in def) = 0 then
    execute replace(def, $o$when 'c1' then 'Approved'$o$,
      $n$when 'd1' then 'OK boss!' when 'd2' then 'Thank you!' when 'd3' then 'On my way!' when 'd4' then 'Done!'
            when 'd5' then 'Good morning!' when 'd6' then 'Let me check' when 'd7' then 'Lunch time!' when 'd8' then 'Great job!'
            when 'c1' then 'Approved'$n$);
  end if;
end $$;
-- Check: expect true, true, 1
-- select position('^[abcd][1-8]$' in pg_get_functiondef('public.chat_messages_guard()'::regprocedure)) > 0,
--        position('''d8'' then ''Great job!''' in pg_get_functiondef('public.chat_message_notify()'::regprocedure)) > 0,
--        (select count(*) from pg_trigger where tgname = 'chat_messages_guard');
