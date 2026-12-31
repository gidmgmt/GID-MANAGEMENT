-- Version 157: a request whose total goes up after the MD approved it goes back to the MD (decided by Jack: any increase).
-- Needs update-v124.sql, update-v140.sql and update-v141.sql. If update-v124.sql or update-v140.sql is ever run again, run this one again after it. Safe to run twice.
-- Run this file BEFORE version 157 of the app goes online. Undo: supabase/undo-v157.sql
--
--   requests.md_amount = the total the MD approved last. Only the database writes it, never the app.

set lock_timeout = '5s';
alter table public.requests add column if not exists md_amount numeric;
-- put back after undo-v157.sql: start again from today's totals
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'l_md_amount') then update public.requests set md_amount = null where md_amount is not null; end if;
end $$;

-- Requests the MD approved before this version and that are not ordered yet: today's total counts as approved
update public.requests r set md_amount = r.amount
  where r.status = 'Pending' and r.md_amount is null and jsonb_typeof(r.steps) = 'array'
    and exists (select 1 from jsonb_array_elements(r.steps) with ordinality t(x, i) where x ->> 'role' = 'MD' and i - 1 < r.step_index);

-- People who do not see prices do not see this one either (same as update-v124.sql, with md_amount)
create or replace function private.price_mask(p_table text, r jsonb, p_me text) returns jsonb
language plpgsql stable set search_path = pg_catalog, private, pg_temp as $$
declare h jsonb := r;
begin
  if p_table = 'requests' then
    -- the person's own Petty cash / Payment request: the amount they typed stays
    if r ->> 'requester_id' = p_me and r ->> 'type' in ('Petty cash', 'Payment') then return r; end if;
    h := h || jsonb_build_object('amount', null, 'md_amount', null);
  elsif p_table = 'site_visits' then
    if r ->> 'author_id' = p_me then return r; end if;
    return h || jsonb_build_object('budget_min', null, 'budget_max', null, 'est_value', null, 'quote_value', null);
  elsif p_table = 'projects' then return h || jsonb_build_object('contract_value', null, 'budget', null);
  elsif p_table = 'purchase_orders' then h := h || jsonb_build_object('amount', null);
  elsif p_table = 'stock_items' then return h || jsonb_build_object('unit_cost', null);
  elsif p_table = 'variations' then h := h || jsonb_build_object('amount', null, 'markup_pct', null);
  elsif p_table = 'sub_contracts' then return h || jsonb_build_object('contract_value', null);
  elsif p_table = 'sub_payments' then h := h || jsonb_build_object('claimed', null, 'certified', null, 'retention_amt', null);
  end if;
  if jsonb_typeof(h -> 'items') = 'array' then
    h := jsonb_set(h, '{items}', (select coalesce(jsonb_agg(case when jsonb_typeof(x) = 'object' then x - 'unit_cost' else x end order by n), '[]') from jsonb_array_elements(h -> 'items') with ordinality t(x, n)));
  end if;
  if jsonb_typeof(h -> 'lines') = 'array' then
    h := jsonb_set(h, '{lines}', (select coalesce(jsonb_agg(case when jsonb_typeof(x) = 'object' then x - 'rate' else x end order by n), '[]') from jsonb_array_elements(h -> 'lines') with ordinality t(x, n)));
  end if;
  if p_table = 'plan_versions' and jsonb_typeof(h -> 'packages') = 'array' then
    h := jsonb_set(h, '{packages}', (select coalesce(jsonb_agg(case when jsonb_typeof(x) = 'object' then x - 'boq_amount' else x end order by n), '[]') from jsonb_array_elements(h -> 'packages') with ordinality t(x, n)));
  end if;
  if jsonb_typeof(h -> 'history') = 'array' then
    h := jsonb_set(h, '{history}', (select coalesce(jsonb_agg(case when jsonb_typeof(x) = 'object' and jsonb_typeof(x -> 'note') = 'string' then x || jsonb_build_object('note', private.price_text(x ->> 'note')) else x end order by n), '[]')
      from jsonb_array_elements(h -> 'history') with ordinality t(x, n)));
  end if;
  return h;
end $$;
revoke all on function private.price_mask(text, jsonb, text) from public, anon, authenticated;

-- true when the MD step of this request is done
create or replace function private.mg_md_done(r jsonb) returns boolean language sql immutable set search_path = pg_catalog, private as $$
  select coalesce(array_position(private.mg_roles_of(r -> 'steps'), 'MD') - 1 < private.mg_num(r, 'step_index'), false)
$$;

-- The total the MD approved: written when he does his step, or when he changes the total himself later. What the app sends is not used.
create or replace function private.mg_md_amount() returns trigger language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if tg_op = 'INSERT' then new.md_amount := null; return new; end if;
  -- the MD approves the total he saw: when it changed meanwhile (another phone, or saved without internet), he looks again
  if old.steps -> old.step_index ->> 'role' = 'MD' and new.step_index = old.step_index + 1 and abs(new.md_amount - new.amount) > 0.005
    and private.mg_has_tag(public.gid_req_staff(), 'MD') and exists (select 1 from private.settings where key = 'money_guard' and value = 'on') then
    raise exception 'This record changed. Close it, open it again and check.' using errcode = '42501'; end if;
  new.md_amount := old.md_amount;
  if old.steps -> old.step_index ->> 'role' = 'MD' and new.step_index = old.step_index + 1 then new.md_amount := new.amount;
  elsif new.amount is distinct from old.amount and private.mg_md_done(to_jsonb(old)) and private.mg_has_tag(public.gid_req_staff(), 'MD') then new.md_amount := new.amount;
  end if;
  return new;
end $$;
-- The name starts with "l": after the price rules (a_...), before the money check (m_...)
drop trigger if exists l_md_amount on public.requests;
create trigger l_md_amount before insert or update on public.requests for each row when (current_user in ('anon', 'authenticated')) execute function private.mg_md_amount();

-- null = nothing to say about it, 'back' = a correct way back to the MD, otherwise the reason in plain words
create or replace function private.mg_md_total_why(p_tbl text, p_op text, o jsonb, n jsonb, me text) returns text
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare r jsonb; ok numeric; ch text[]; at_ int;
  higher constant text := 'The total is higher than the MD approved. It goes back to the MD first: update GID and try again.';
begin
  if me is null then return null; end if;   -- the money check says "sign in again"
  if p_tbl = 'purchase_orders' and p_op = 'INSERT' and coalesce(n ->> 'request_id', '') <> '' then
    select to_jsonb(q) into r from public.requests q where q.id = n ->> 'request_id';
    if r is not null and private.mg_md_done(r) and not private.mg_has_tag(me, 'MD')
      and private.mg_num(n, 'amount') > coalesce(nullif(r ->> 'md_amount', '')::numeric, private.mg_num(r, 'amount')) + 0.005 then return higher; end if;
    return null;
  end if;
  if p_tbl <> 'requests' or p_op <> 'UPDATE' or not private.mg_md_done(o) then return null; end if;
  ok := coalesce(nullif(o ->> 'md_amount', '')::numeric, private.mg_num(o, 'amount'));
  at_ := private.mg_num(o, 'step_index')::int;
  if private.mg_num(n, 'step_index') < at_ then
    ch := private.mg_changed(o, n);
    if o ->> 'status' is distinct from 'Pending' or n ->> 'status' is distinct from 'Pending' or not private.mg_req_can(me, o) then return 'This step is waiting for someone else.'; end if;
    if o -> 'steps' -> at_ ->> 'role' is distinct from 'PROC' or private.mg_num(n, 'step_index') <> array_position(private.mg_roles_of(o -> 'steps'), 'MD') - 1
      or not ch <@ array['step_index', 'items', 'amount', 'title', 'history', 'proc_status'] or coalesce(n ->> 'proc_status', '') <> ''
      or private.mg_items_bare(o -> 'items', array['unit_cost', 'from_stock', 'to_order']) is distinct from private.mg_items_bare(n -> 'items', array['unit_cost', 'from_stock', 'to_order'])
      or not private.mg_items_ok(n -> 'items') then return 'This part of the record cannot be changed.'; end if;
    if not private.mg_hist_ok(o -> 'history', n -> 'history', me, true) then return 'This record changed. Close it, open it again and check.'; end if;
    if not private.mg_near(private.mg_num(n, 'amount'), private.mg_items_sum(n -> 'items', 'to_order')) then return 'The amount does not match the items.'; end if;
    if private.mg_num(n, 'amount') <= ok + 0.005 then return 'This part of the record cannot be changed.'; end if;
    return 'back';
  end if;
  if private.mg_has_tag(me, 'MD') then return null; end if;
  if private.mg_num(n, 'amount') > ok + 0.005 and private.mg_num(n, 'amount') > private.mg_num(o, 'amount') then return higher; end if;
  if private.mg_items_sum(n -> 'items', 'to_order') > ok + 0.02 and n -> 'items' is distinct from o -> 'items' then return higher; end if;
  return null;
end $$;

-- The check of update-v140.sql, with this rule first (md_amount is written by the database, so it is not a change of the person)
create or replace function private.mg_money_guard() returns trigger language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare mode text; me text; o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end; why text;
begin
  select value into mode from private.settings where key = 'money_guard';
  if coalesce(mode, 'off') in ('watch', 'on') then
    me := public.gid_req_staff();
    begin
      why := private.mg_md_total_why(tg_table_name, tg_op, o, n, me);
      if why is null then why := private.mg_money_why(tg_table_name, tg_op, o - 'md_amount', n - 'md_amount', me); elsif why = 'back' then why := null; end if;
    exception when others then if mode = 'on' then raise; end if; why := 'check failed: ' || sqlerrm; end;
    if why is not null then
      if mode = 'on' and why = 'skip' then return null; end if;   -- already saved the first time: nothing is added, the app goes on
      if mode = 'on' then raise exception '%', why using errcode = '42501'; end if;
      insert into private.guard_log (staff_id, tbl, op, record_id, why, changed) values (me, tg_table_name, tg_op, coalesce(n, o) ->> 'id', why, case when tg_op = 'UPDATE' then private.mg_changed(o, n) end);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if; return new;
end $$;

revoke all on function private.mg_md_done(jsonb), private.mg_md_amount(), private.mg_md_total_why(text, text, jsonb, jsonb, text), private.mg_money_guard() from public, anon, authenticated;
notify pgrst, 'reload schema';
