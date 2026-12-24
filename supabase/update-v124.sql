-- GID Management System - update for version 124: site and design staff do not read contract values and prices.
-- Decided by Jack (24 Dec 2026), with a switch in Settings → Permissions (app_settings key "price_block", MD and System Admin only).
--   Who: people whose departments are only Site and / or Design. Never the MD, System Admin, backup admin, HR or Procurement.
--   Hidden: contract values, budgets, unit rates, amounts of requests, orders, variations and subcontracts, bills, claims, costs.
--   Kept: what the person typed (own Petty cash and Payment requests, own site visits).
-- How: the tables with prices are read through public.gid_price_rows(), which leaves the prices out for these people.
-- Reading the tables directly gives only the id and the record number. Saving works as before; for these people the
-- database keeps the prices that are already on the record and works out the amount of a new material request itself.
-- FIRST put the v124 app online and wait until phones show it (older versions cannot load once this has run).
-- Needs update-v123.sql. Safe to run twice. To go back: supabase/undo-v124.sql.

-- ---------- who ----------
create or replace function private.price_block_on() returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((select (value ->> 'on') = 'true' from public.app_settings where key = 'price_block' order by id limit 1), false)
$$;
create or replace function private.price_blocked(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select private.price_block_on() and coalesce((
    select g.a <> '{}' and g.a <@ array['SITE', 'DESIGN'] and not g.t && array['MD', 'SYSADMIN', 'BACKUPADMIN', 'HR', 'PROC']
    from (select array(select upper(x) from regexp_split_to_table(btrim(coalesce(s.groups, '')), '[\s,;]+') x where x <> '') a,
                 array(select upper(x) from regexp_split_to_table(btrim(coalesce(s.tags, '')), '[\s,;]+') x where x <> '') t
          from public.staff s where s.id = p_staff) g), false)
$$;
create or replace function public.gid_price_blocked() returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select private.price_blocked(public.gid_req_staff())
$$;
create or replace function private.price_text(p text) returns text
language sql immutable set search_path = pg_catalog as $$
  select regexp_replace(p, '(\$|USD)\s?[0-9][0-9,]*(\.[0-9]+)?', '$ …', 'g')
$$;
revoke all on function private.price_block_on(), private.price_blocked(text), private.price_text(text) from public, anon, authenticated;
revoke all on function public.gid_price_blocked() from public;
grant execute on function public.gid_price_blocked() to anon, authenticated;

-- ---------- reading ----------
create or replace function private.price_mask(p_table text, r jsonb, p_me text) returns jsonb
language plpgsql stable set search_path = pg_catalog, private, pg_temp as $$
declare h jsonb := r;
begin
  if p_table = 'requests' then
    -- the person's own Petty cash / Payment request: the amount they typed stays
    if r ->> 'requester_id' = p_me and r ->> 'type' in ('Petty cash', 'Payment') then return r; end if;
    h := h || jsonb_build_object('amount', null);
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

-- Up to 1000 rows of one of the price tables, from row p_from (order: id), or only the rows with these ids.
create or replace function public.gid_price_rows(p_table text, p_ids text[] default null, p_from int default 0) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); hide boolean; res jsonb;
begin
  if me is null then return '[]'::jsonb; end if;
  if p_table is null or p_table not in ('projects', 'requests', 'purchase_orders', 'variations', 'stock_items', 'site_visits', 'plan_versions', 'sub_contracts', 'sub_payments', 'cost_lines', 'claims', 'invoices', 'monthly_costs') then
    raise exception 'unknown table'; end if;
  hide := private.price_blocked(me);
  if hide and p_table in ('cost_lines', 'claims', 'invoices', 'monthly_costs') then return '[]'::jsonb; end if;
  execute format('select coalesce(jsonb_agg(case when $4 then private.price_mask(%L, to_jsonb(q), $3) else to_jsonb(q) end order by q.id), ''[]''::jsonb) from (select * from public.%I where $1 is null or id = any ($1) order by id offset greatest($2, 0) limit 1000) q', p_table, p_table)
    into res using p_ids, coalesce(p_from, 0), me, hide;
  return res;
end $$;
revoke all on function public.gid_price_rows(text, text[], int) from public;
grant execute on function public.gid_price_rows(text, text[], int) to anon, authenticated;

-- Direct reading: only the id, the date and the record number
do $$ declare t text; begin
  foreach t in array array['projects:code', 'requests:ref_no', 'purchase_orders:po_no', 'variations:vo_no', 'stock_items:code', 'site_visits:svr_no', 'plan_versions:version', 'sub_contracts:id', 'sub_payments:id', 'cost_lines:id', 'claims:id', 'invoices:inv_no', 'monthly_costs:id'] loop
    execute format('revoke select on public.%I from anon, authenticated', split_part(t, ':', 1));
    execute format('grant select (id, created_at, %I) on public.%I to anon, authenticated', nullif(split_part(t, ':', 2), ''), split_part(t, ':', 1));
  end loop;
end $$;

-- Activity log lines with an amount, and other people's alerts, are not shown to these people
drop policy if exists "price log read" on public.audit_log;
create policy "price log read" on public.audit_log as restrictive for select to anon, authenticated
  using (not (select public.gid_price_blocked()) or actor_id = (select public.gid_req_staff()) or coalesce(summary, '') !~ '(\$|USD)\s?[0-9]');
drop policy if exists "price alerts read" on public.notifications;
create policy "price alerts read" on public.notifications as restrictive for select to anon, authenticated
  using (not (select public.gid_price_blocked()) or to_id = (select public.gid_req_staff()));

-- ---------- saving by site and design staff ----------
-- They save what they do as before, but never a price: the price already on the record stays.
create or replace function private.price_history(o jsonb, n jsonb) returns jsonb
language sql immutable set search_path = pg_catalog as $$
  select case when jsonb_typeof(o) = 'array' and jsonb_typeof(n) = 'array'
    then o || (select coalesce(jsonb_agg(x order by i), '[]') from jsonb_array_elements(n) with ordinality t(x, i) where i > jsonb_array_length(o)) else n end
$$;
create or replace function private.price_keep() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare j jsonb; o jsonb; k text; keep text[]; amt numeric; st jsonb; at_ int;
begin
  -- the role that asked (this function runs as its owner): server functions and the SQL editor pass
  if coalesce(current_setting('role', true), 'none') not in ('anon', 'authenticated') or not private.price_blocked(public.gid_req_staff()) then return new; end if;
  j := to_jsonb(new);
  if tg_op = 'UPDATE' then
    o := to_jsonb(old);
    keep := case tg_table_name
      when 'projects' then array['contract_value', 'budget'] when 'requests' then array['amount', 'items', 'requester_id', 'type']
      when 'purchase_orders' then array['amount', 'items', 'split_flag', 'request_id'] when 'variations' then array['amount', 'lines', 'markup_pct']
      when 'stock_items' then array['unit_cost'] when 'sub_contracts' then array['contract_value', 'retention_pct']
      when 'sub_payments' then array['claimed', 'certified', 'retention_amt']
      when 'site_visits' then case when o ->> 'author_id' = public.gid_req_staff() then array['author_id'] else array['author_id', 'budget_min', 'budget_max', 'est_value', 'quote_value'] end
      else '{}'::text[] end;
    -- a new variation waiting for its price: the person who raised it can still change its lines (no price on them yet)
    if tg_table_name = 'variations' and coalesce((o ->> 'amount')::numeric, 0) = 0 then keep := array['amount', 'markup_pct']; end if;
    foreach k in array keep loop j := j || jsonb_build_object(k, o -> k); end loop;
    if j ? 'history' then j := j || jsonb_build_object('history', private.price_history(o -> 'history', j -> 'history')); end if;
  elsif tg_table_name = 'requests' and j ->> 'type' in ('Material', 'Purchase') and jsonb_typeof(j -> 'items') = 'array' and jsonb_array_length(j -> 'items') > 0 then
    -- the app does not know the unit rates here: take them from the stock list, work out the amount, add the MD step from USD 500
    j := jsonb_set(j, '{items}', (select jsonb_agg(case when s.id is not null then x || jsonb_build_object('unit_cost', coalesce(s.unit_cost, 0)) else x end order by n)
      from jsonb_array_elements(j -> 'items') with ordinality t(x, n) left join public.stock_items s on s.id = x ->> 'item_id'));
    select round(coalesce(sum(coalesce((x ->> 'to_order')::numeric, 0) * coalesce((x ->> 'unit_cost')::numeric, 0)), 0), 2) into amt from jsonb_array_elements(j -> 'items') x;
    st := coalesce(j -> 'steps', '[]'::jsonb);
    if amt >= 500 and not exists (select 1 from jsonb_array_elements(st) x where x ->> 'role' = 'MD') then
      select min(n)::int - 1 into at_ from jsonb_array_elements(st) with ordinality t(x, n) where x ->> 'role' in ('PROC', 'FIN');
      st := jsonb_insert(st, array[coalesce(at_, jsonb_array_length(st))::text], jsonb_build_object('role', 'MD', 'label', 'MD approves (USD 500 or more)'));
    end if;
    j := j || jsonb_build_object('amount', amt, 'steps', st);
  elsif tg_table_name = 'invoices' then
    -- the supplier bill made when the site confirms a delivery: the amount of the order
    if j ->> 'source_type' = 'po' then
      select p.amount into amt from public.purchase_orders p where p.id = j ->> 'source_id';
      j := j || jsonb_build_object('amount', amt);
    end if;
  end if;
  new := jsonb_populate_record(new, j);
  return new;
end $$;
revoke all on function private.price_history(jsonb, jsonb), private.price_keep() from public, anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['projects', 'requests', 'purchase_orders', 'variations', 'stock_items', 'site_visits', 'sub_contracts', 'sub_payments', 'invoices'] loop
    -- the name starts with "a" so it runs before the USD 500 check of the requests table
    execute format('drop trigger if exists a_price_keep on public.%I', t);
    execute format('create trigger a_price_keep before insert or update on public.%I for each row execute function private.price_keep()', t);
  end loop;
end $$;

-- Alerts (bell, Telegram, pop-ups): no amounts to these people; an alert they cause for others gets its amount here
create or replace function private.price_alert() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare amt numeric;
begin
  if new.tbl is null or new.tbl not in ('projects', 'requests', 'purchase_orders', 'variations', 'stock_items', 'site_visits', 'sub_contracts', 'sub_payments', 'cost_lines', 'claims', 'invoices') then return new; end if;
  if private.price_blocked(new.to_id) then
    if new.tbl = 'requests' and exists (select 1 from public.requests r where r.id = new.record_id and r.requester_id = new.to_id and r.type in ('Petty cash', 'Payment')) then return new; end if;
    new.amount := ''; new.title := private.price_text(new.title); new.body := private.price_text(new.body);
    new.title_km := private.price_text(new.title_km); new.body_km := private.price_text(new.body_km);
  elsif new.tbl in ('requests', 'purchase_orders') and private.price_blocked(public.gid_req_staff()) then
    execute format('select amount from public.%I where id = $1', new.tbl) into amt using new.record_id;
    if amt > 0 then new.amount := '$' || case when amt = trunc(amt) then to_char(amt, 'FM999,999,999,990') else to_char(amt, 'FM999,999,999,990.00') end; end if;
  end if;
  return new;
end $$;
revoke all on function private.price_alert() from public, anon, authenticated;
drop trigger if exists a_price_alert on public.notifications;
create trigger a_price_alert before insert or update of to_id, title, body, amount, tbl, record_id on public.notifications for each row execute function private.price_alert();

-- ---------- the switch ----------
create or replace function public.app_settings_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; ok boolean;
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if tg_op = 'DELETE' then raise exception 'Settings are never deleted.' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' and (new.key is distinct from old.key or new.id is distinct from old.id) then raise exception 'This setting cannot be renamed.' using errcode = '42501'; end if;
  ok := case
    when me is null then false
    when new.key in ('ui:' || me, 'notify:' || me) then true
    when new.key in ('permissions', 'price_block') then roles && array['MD', 'SYSADMIN']
    when new.key = 'pm_scope' then roles && array['MD', 'SYSADMIN', 'G:QS']
    else false end;
  if ok is not true then raise exception 'You are not allowed to change this setting.' using errcode = '42501'; end if;
  new.updated_by := me;
  return new;
end $$;
-- the block starts switched on (running this file again keeps the choice made in Settings)
insert into public.app_settings (id, key, value, updated_by, updated_at)
select 'set-price_block', 'price_block', '{"on": true}'::jsonb, 'system', now()
where not exists (select 1 from public.app_settings where key = 'price_block');

notify pgrst, 'reload schema';

-- Check: 9 save triggers, 1 alert trigger, 2 reading rules, switch on
select (select count(*) from pg_trigger where tgname = 'a_price_keep') as save_triggers, (select count(*) from pg_trigger where tgname = 'a_price_alert') as alert_trigger,
  (select count(*) from pg_policies where policyname in ('price log read', 'price alerts read')) as reading_rules, private.price_block_on() as switch_on;
