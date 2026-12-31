do $$ begin if exists (select 1 from pg_trigger where tgname = 'n_records_guard') then raise exception 'Run undo-v141.sql first'; end if; end $$;
-- Undo version 140: the database no longer checks the money and approval steps (the app still does). No data is changed.
do $$ declare r record; begin
  for r in select tgrelid::regclass::text t from pg_trigger where tgname = 'm_money_guard' loop execute 'drop trigger m_money_guard on ' || r.t; end loop;
  for r in select p.oid::regprocedure::text f from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'private' and p.proname like 'mg\_%' loop execute 'drop function ' || r.f; end loop;
end $$;
delete from private.settings where key = 'money_guard';
drop table if exists private.guard_log;
