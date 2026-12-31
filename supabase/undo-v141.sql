-- Takes back update-v141.sql: the database no longer checks documents, stock, reports, tasks, alerts and quality records.
drop trigger if exists n_records_guard_change on public.notifications;
do $$ declare r record; begin
  for r in select c.relname from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'n_records_guard' loop execute format('drop trigger n_records_guard on public.%I', r.relname); end loop;
  for r in select p.oid::regprocedure::text f from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'private' and p.proname like 'rg\_%' loop execute 'drop function ' || r.f; end loop;
end $$;
delete from private.settings where key = 'records_guard';
