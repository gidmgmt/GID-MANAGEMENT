-- Undo of version 142: no early warning, no "Sign everybody out" button. Nobody is signed out or in by this.
do $$ begin perform cron.unschedule('gid-security-night'); exception when others then null; end $$;
do $$ declare r record; begin
  for r in select t.tgname n, t.tgrelid::regclass::text c from pg_trigger t where t.tgname in ('z_count_new', 'z_count_change', 'warn_sign_in', 'warn_new_admin') loop execute format('drop trigger %I on %s', r.n, r.c); end loop;
end $$;
drop function if exists public.gid_security_status(), public.gid_sign_out_everyone(text, text, text), private.security_night(), private.warn_new_admin(), private.count_changes(), private.warn_sign_in(), private.warn(text, text, text, text, interval);
drop table if exists private.warnings, private.change_count;
delete from private.settings where key in ('warn_changes', 'end_unused_days');
notify pgrst, 'reload schema';
