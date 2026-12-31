-- Undo version 157: a higher total after the MD approved no longer goes back to the MD. Put version 156 of the app online first.
-- The column requests.md_amount stays (empty of use, no data is lost).
drop trigger if exists l_md_amount on public.requests;
-- the check exactly as in update-v140.sql, except that md_amount is not looked at
create or replace function private.mg_money_guard() returns trigger language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare mode text; me text; o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end; why text;
begin
  select value into mode from private.settings where key = 'money_guard';
  if coalesce(mode, 'off') in ('watch', 'on') then
    me := public.gid_req_staff();
    begin why := private.mg_money_why(tg_table_name, tg_op, o - 'md_amount', n - 'md_amount', me);
    exception when others then if mode = 'on' then raise; end if; why := 'check failed: ' || sqlerrm; end;
    if why is not null then
      if mode = 'on' and why = 'skip' then return null; end if;   -- already saved the first time: nothing is added, the app goes on
      if mode = 'on' then raise exception '%', why using errcode = '42501'; end if;
      insert into private.guard_log (staff_id, tbl, op, record_id, why, changed) values (me, tg_table_name, tg_op, coalesce(n, o) ->> 'id', why, case when tg_op = 'UPDATE' then private.mg_changed(o, n) end);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if; return new;
end $$;
drop function if exists private.mg_md_total_why(text, text, jsonb, jsonb, text); drop function if exists private.mg_md_amount(); drop function if exists private.mg_md_done(jsonb);
revoke all on function private.mg_money_guard() from public, anon, authenticated;
