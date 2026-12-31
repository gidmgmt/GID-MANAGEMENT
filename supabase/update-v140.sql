-- Version 140: the database checks who does each money and approval step, with the same rules as the app.
-- Needs update-v139.sql. Safe to run again. Undo: supabase/undo-v140.sql
--
-- Rules (decided by Jack, see CLAUDE.md "Business rules"): requests and their steps, orders and deliveries, bills and "Paid",
-- client claims, variations, subcontractor contracts and payments, BOQ budgets, contract values, the project's PM and team.
-- Only requests that come straight from the app are checked. Server functions, the helpers and the SQL editor are not limited.
--
-- private.settings key "money_guard":  watch = nothing is refused, what would be refused is written in private.guard_log
--                                      on    = refused          off = no check
-- It starts on "watch". Change it: update private.settings set value = 'on' where key = 'money_guard';

create table if not exists private.guard_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(), staff_id text, tbl text, op text, record_id text, why text, changed text[]
);
alter table private.guard_log enable row level security;
revoke all on private.guard_log from public, anon, authenticated;
insert into private.settings (key, value) values ('money_guard', 'watch') on conflict (key) do nothing;

-- ---------- who is who (same as app.js) ----------
create or replace function private.mg_words(p text) returns text[] language sql immutable set search_path = pg_catalog as $$
  select array(select upper(x) from regexp_split_to_table(btrim(coalesce(p, '')), '[\s,;]+') x where x <> '')
$$;
create or replace function private.mg_has_tag(p_staff text, p_tag text) returns boolean language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce((select p_tag = any (private.mg_words(tags)) from public.staff where id = p_staff), false)
$$;
create or replace function private.mg_in_group(p_staff text, p_group text) returns boolean language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce((select p_group = any (private.mg_words(groups)) from public.staff where id = p_staff), false)
$$;
create or replace function private.mg_is_sys(p_staff text) returns boolean language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select private.mg_has_tag(p_staff, 'SYSADMIN') or private.mg_has_tag(p_staff, 'MD')
$$;
create or replace function private.mg_is_pm_role(p_staff text) returns boolean language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select private.mg_in_group(p_staff, 'PM') or private.mg_has_tag(p_staff, 'PD')
$$;
create or replace function private.mg_the_md() returns text language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select id from public.staff where left_on is null and 'MD' = any (private.mg_words(tags)) order by id limit 1
$$;
create or replace function private.mg_with_tag(p_tag text) returns text[] language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce(array_agg(id order by id), '{}') from public.staff where left_on is null and p_tag = any (private.mg_words(tags))
$$;
create or replace function private.mg_of_group(p_group text, p_tag text default null) returns text[] language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce(array_agg(id order by id), '{}') from public.staff where left_on is null and p_group = any (private.mg_words(groups)) and (p_tag is null or p_tag = any (private.mg_words(tags)))
$$;
create or replace function private.mg_project_pms(p_project text) returns text[] language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce(array_agg(distinct x), '{}') from (
    select pm_id x from public.projects where id = p_project
    union select m.staff_id from public.project_members m where m.project_id = p_project and exists (select 1 from public.projects where id = p_project)
      and (coalesce(m.role, '') ~* 'project manager' or private.mg_is_pm_role(m.staff_id))) q where coalesce(x, '') <> ''
$$;
create or replace function private.mg_is_pm_of(p_staff text, p_project text) returns boolean language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select coalesce(p_staff = any (private.mg_project_pms(p_project)), false)
$$;
-- the permission table of Settings → Permissions: 0 none, 1 view, 2 own, 3 edit, 4 approve, 5 admin
create or replace function private.mg_perm(p_staff text, p_mod text) returns int language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare std constant jsonb := '{
  "requests":{"EXEC":"admin","PM":"approve","SITE":"own","DESIGN":"own","ENG":"own","QS":"admin","FIN":"approve","ADMIN":"admin"},
  "cost":{"EXEC":"approve","PM":"approve","SITE":"none","DESIGN":"none","ENG":"none","QS":"admin","FIN":"view","ADMIN":"view"},
  "procurement":{"EXEC":"approve","PM":"view","SITE":"own","DESIGN":"none","ENG":"none","QS":"admin","FIN":"view","ADMIN":"admin"},
  "finance":{"EXEC":"approve","PM":"none","SITE":"none","DESIGN":"none","ENG":"none","QS":"view","FIN":"admin","ADMIN":"admin"},
  "vo":{"EXEC":"approve","PM":"approve","SITE":"edit","DESIGN":"view","ENG":"view","QS":"approve","FIN":"view","ADMIN":"none"},
  "subs":{"EXEC":"approve","PM":"approve","SITE":"view","DESIGN":"none","ENG":"none","QS":"approve","FIN":"approve","ADMIN":"view"},
  "svr":{"EXEC":"approve","PM":"approve","SITE":"edit","DESIGN":"edit","ENG":"edit","QS":"edit","FIN":"none","ADMIN":"view"}}';
  lv constant text[] := array['none', 'view', 'own', 'edit', 'approve', 'admin']; saved jsonb; g text; l int; best int := 0;
begin
  if private.mg_is_sys(p_staff) then return 5; end if;
  select value into saved from public.app_settings where key = 'permissions' order by id limit 1;
  for g in select unnest(private.mg_words(groups)) from public.staff where id = p_staff loop
    l := coalesce(array_position(lv, saved -> p_mod ->> g), array_position(lv, std -> p_mod ->> g), 1) - 1; best := greatest(best, l);
  end loop;
  if p_mod = 'procurement' and (private.mg_has_tag(p_staff, 'PROC') or private.mg_in_group(p_staff, 'QS')) then best := 5; end if;
  return best;
end $$;
-- may see this project (projectScope in app.js), for site staff
create or replace function private.mg_on_project(p_staff text, p_project text) returns boolean language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce(p_project, '') = '' or private.mg_is_sys(p_staff) or private.mg_is_pm_of(p_staff, p_project)
    or exists (select 1 from public.project_members where project_id = p_project and staff_id = p_staff)
    or exists (select 1 from public.staff where id = p_staff and private.mg_words(groups) && array['EXEC', 'QS', 'FIN', 'ADMIN', 'ENG'])
    or (private.mg_is_pm_role(p_staff) and exists (select 1 from public.app_settings where key = 'pm_scope' and value ->> 'mode' = 'all'))
$$;

create or replace function private.mg_head_of(p_staff text) returns text[] language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare s public.staff%rowtype; g text[]; t text[]; md text := private.mg_the_md(); p text; pm text;
begin
  select * into s from public.staff where id = p_staff; if s.id is null then return array[md]; end if;
  g := private.mg_words(s.groups); t := private.mg_words(s.tags);
  if 'MD' = any (t) then return '{}'; end if;
  if 'PM' = any (g) or t && array['PD', 'HEAD', 'SITEMGR'] or 'ENG' = any (g) then return array[md]; end if;
  if 'SITE' = any (g) then
    select project_id into p from public.project_members where staff_id = p_staff order by id limit 1;
    select pm_id into pm from public.projects where id = p; if found then return array[pm]; end if;
    return array[coalesce((private.mg_with_tag('SITEMGR'))[1], md)];
  end if;
  if 'DESIGN' = any (g) then return private.mg_of_group('DESIGN', 'HEAD'); end if;
  if 'QS' = any (g) then return private.mg_of_group('QS', 'HEAD'); end if;
  if 'FIN' = any (g) then return private.mg_with_tag('FINMGR'); end if;
  return array[md];
end $$;
-- who approves a step of a request (approversFor in app.js)
create or replace function private.mg_req_approvers(r jsonb, p_role text) returns text[] language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare ids text[] := '{}'; md text := private.mg_the_md(); who text := r ->> 'requester_id'; pid text := nullif(r ->> 'project_id', ''); has_p boolean; pm text;
begin
  select pm_id into pm from public.projects where id = pid; has_p := found;
  if p_role is null then return '{}'; end if;
  case p_role
    when 'PM' then ids := case when has_p then private.mg_project_pms(pid) else private.mg_head_of(who) end; if who = any (ids) then ids := array[md]; end if;
    when 'QS' then
      if pid is not null then select coalesce(array_agg(m.staff_id), '{}') into ids from public.project_members m where m.project_id = pid and private.mg_in_group(m.staff_id, 'QS'); end if;
      if ids = '{}' then ids := private.mg_of_group('QS'); end if;
    when 'MD' then ids := array[md];
    when 'PROC', 'STORE' then ids := private.mg_with_tag('PROC');
    when 'FIN' then ids := private.mg_of_group('FIN');
    when 'HEAD' then ids := private.mg_head_of(who);
    when 'LINE' then ids := case when has_p and private.mg_in_group(who, 'SITE') then array[pm] else private.mg_head_of(who) end; if who = any (ids) then ids := private.mg_head_of(who); end if;
    when 'HR' then ids := private.mg_with_tag('HR');
    else ids := '{}';
  end case;
  ids := array(select x from unnest(ids) x where coalesce(x, '') <> '' and x is distinct from who);
  return case when ids = '{}' then array[md] else ids end;
end $$;
create or replace function private.mg_req_can(p_me text, r jsonb) returns boolean language plpgsql stable security definer set search_path = pg_catalog, private, pg_temp as $$
declare rl text := r -> 'steps' -> coalesce((r ->> 'step_index')::int, 0) ->> 'role';
begin
  if r ->> 'status' is distinct from 'Pending' then return false; end if;
  return p_me = any (private.mg_req_approvers(r, rl)) or private.mg_has_tag(p_me, 'MD') or (rl in ('PROC', 'STORE') and (private.mg_is_sys(p_me) or private.mg_in_group(p_me, 'QS')));
end $$;
create or replace function private.mg_can_receive(p_me text, p_project text) returns boolean language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select (private.mg_in_group(p_me, 'SITE') and private.mg_on_project(p_me, p_project)) or private.mg_is_pm_of(p_me, p_project) or private.mg_is_sys(p_me) or private.mg_has_tag(p_me, 'PROC') or private.mg_in_group(p_me, 'QS')
$$;

-- ---------- small helpers ----------
create or replace function private.mg_num(j jsonb, k text) returns numeric language sql immutable set search_path = pg_catalog as $$ select coalesce(nullif(j ->> k, '')::numeric, 0) $$;
create or replace function private.mg_near(a numeric, b numeric) returns boolean language sql immutable set search_path = pg_catalog as $$ select abs(coalesce(a, 0) - coalesce(b, 0)) < 0.02 $$;
-- the columns that changed; empty, null and "" count as the same
create or replace function private.mg_changed(o jsonb, n jsonb) returns text[] language sql immutable set search_path = pg_catalog as $$
  select coalesce(array_agg(k order by k), '{}') from jsonb_object_keys(n) k
  where coalesce(nullif(nullif(n -> k, 'null'), '""'), 'null') is distinct from coalesce(nullif(nullif(o -> k, 'null'), '""'), 'null')
$$;
-- the history only grows, and every new line carries the name of the person who saves it
create or replace function private.mg_hist_ok(o jsonb, n jsonb, p_me text, p_must boolean) returns boolean language plpgsql immutable set search_path = pg_catalog as $$
declare a jsonb := case when jsonb_typeof(o) = 'array' then o else '[]' end; b jsonb := case when jsonb_typeof(n) = 'array' then n else '[]' end; k int := jsonb_array_length(a); m int := jsonb_array_length(b);
begin
  if m < k or (p_must and m = k) then return false; end if;
  return not exists (select 1 from jsonb_array_elements(b) with ordinality t(x, i) where (i <= k and x is distinct from a -> (i - 1)::int) or (i > k and x ->> 'by' is distinct from p_me));
end $$;
create or replace function private.mg_last_by(h jsonb, p_action text) returns text language sql immutable set search_path = pg_catalog as $$
  select x ->> 'by' from jsonb_array_elements(case when jsonb_typeof(h) = 'array' then h else '[]' end) with ordinality t(x, i) where x ->> 'action' = p_action order by i desc limit 1
$$;
create or replace function private.mg_roles_of(p_steps jsonb) returns text[] language sql immutable set search_path = pg_catalog as $$
  select coalesce(array_agg(x ->> 'role' order by i), '{}') from jsonb_array_elements(case when jsonb_typeof(p_steps) = 'array' then p_steps else '[]' end) with ordinality t(x, i)
$$;
-- items of a request without the parts a step may change
create or replace function private.mg_items_bare(p_items jsonb, p_drop text[]) returns jsonb language sql immutable set search_path = pg_catalog as $$
  select coalesce(jsonb_agg(x - p_drop order by i), '[]') from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]' end) with ordinality t(x, i)
$$;
create or replace function private.mg_items_sum(p_items jsonb, p_qty text) returns numeric language sql immutable set search_path = pg_catalog, private as $$
  select round(coalesce(sum(private.mg_num(x, p_qty) * private.mg_num(x, 'unit_cost')), 0), 2) from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]' end) x
$$;

-- every line of a request: no negative or impossible numbers, and from stock + to order = asked
create or replace function private.mg_items_ok(p_items jsonb) returns boolean language sql immutable set search_path = pg_catalog, private as $$
  select not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]' end) x
    where not (private.mg_num(x, 'qty') between 0 and 1e9 and private.mg_num(x, 'from_stock') between 0 and 1e9 and private.mg_num(x, 'to_order') between 0 and 1e9 and private.mg_num(x, 'unit_cost') between 0 and 1e9)
      or not private.mg_near(private.mg_num(x, 'from_stock') + private.mg_num(x, 'to_order'), private.mg_num(x, 'qty')))
$$;

-- ---------- the rules: null = fine, 'skip' = the same bill or order again after a lost connection, otherwise the reason in plain words ----------
create or replace function private.mg_money_why(p_tbl text, p_op text, o jsonb, n jsonb, me text) returns text
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare ch text[]; st text := n ->> 'status'; was text := o ->> 'status'; md boolean := private.mg_has_tag(me, 'MD'); sys boolean := private.mg_is_sys(me); qs boolean := private.mg_in_group(me, 'QS');
  pay boolean := private.mg_in_group(me, 'FIN') or private.mg_has_tag(me, 'MD'); pid text := coalesce(n ->> 'project_id', o ->> 'project_id'); pm boolean; r jsonb; k jsonb; want text[]; got text[]; i int; rl text; amt numeric;
  not_yours constant text := 'This step is waiting for someone else.'; not_pm constant text := 'Only the Project Manager of this project (or the MD) can do this.';
  only_fin constant text := 'Only Finance staff can mark this as paid.'; stale constant text := 'This record changed. Close it, open it again and check.'; payee constant text := 'The bill must be for the company of this record.'; fixed constant text := 'This part of the record cannot be changed.';
begin
  if me is null then return 'Please sign in again.'; end if;
  ch := case when p_op = 'UPDATE' then private.mg_changed(o, n) else '{}' end;
  if p_op = 'UPDATE' and ch = '{}' then return null; end if;
  if ch && array['id', 'created_at'] then return fixed; end if;

  if exists (select 1 from unnest(array['amount', 'claimed', 'certified', 'retention_amt', 'retention_pct', 'contract_value', 'budget', 'actual', 'spent', 'billed', 'markup_pct', 'pct']) f where n ->> f in ('NaN', 'Infinity', '-Infinity')) then return 'A number is not right.'; end if;
  if p_op = 'INSERT' and st is null and p_tbl in ('requests', 'purchase_orders', 'invoices', 'claims', 'variations', 'sub_contracts', 'sub_payments') then return fixed; end if;

  if p_tbl = 'requests' then
    if p_op = 'INSERT' then
      if n ->> 'requester_id' is distinct from me then return 'A request is always sent in your own name.'; end if;
      if st is distinct from 'Pending' or private.mg_num(n, 'step_index') <> 0 or coalesce(n ->> 'proc_status', '') <> '' or coalesce(n ->> 'received_by', '') <> '' then return 'A new request starts at the first step.'; end if;
      if not private.mg_hist_ok('[]', n -> 'history', me, false) then return stale; end if;
      amt := private.mg_num(n, 'amount');
      if amt < 0 or not private.mg_items_ok(n -> 'items') then return 'A number is not right.'; end if;
      want := case n ->> 'type'
        when 'Material' then case when private.mg_items_sum(jsonb_path_query_array(coalesce(n -> 'items', '[]'), '$[*]'), 'to_order') = 0 and not exists (select 1 from jsonb_array_elements(coalesce(nullif(n -> 'items', 'null'), '[]')) x where private.mg_num(x, 'to_order') > 0)
          then array['PM', 'STORE'] else array['PM', 'QS'] || case when amt >= 500 then array['MD'] else '{}' end || array['PROC'] end
        when 'Purchase' then array['PM', 'QS'] || case when amt >= 500 then array['MD'] else '{}' end || array['PROC']
        when 'Payment' then array['PM', 'QS'] || case when amt >= 500 then array['MD'] else '{}' end || array['FIN']
        when 'Petty cash' then array['PM'] || case when amt >= 500 then array['MD'] else '{}' end || array['FIN']
        when 'Overtime' then array['LINE'] when 'Leave' then array['HEAD', 'HR'] end;
      if want is null or private.mg_roles_of(n -> 'steps') is distinct from want then return 'The approval steps of this request are not right. Update GID and send it again.'; end if;
      if (n ->> 'type' = 'Material' or jsonb_array_length(case when jsonb_typeof(n -> 'items') = 'array' then n -> 'items' else '[]' end) > 0) and not private.mg_near(amt, private.mg_items_sum(n -> 'items', 'to_order')) then return 'The amount does not match the items.'; end if;
      return null;
    end if;
    if ch && array['requester_id', 'type', 'ref_no', 'project_id', 'details', 'leave_days', 'needed_by', 'cost_category', 'pay_to', 'photos'] then return fixed; end if;
    if 'history' = any (ch) and not private.mg_hist_ok(o -> 'history', n -> 'history', me, true) then return stale; end if;
    rl := o -> 'steps' -> private.mg_num(o, 'step_index')::int ->> 'role';
    -- delivered to site
    if not ch && array['status', 'step_index', 'steps', 'amount', 'items', 'title', 'history'] and n ->> 'proc_status' = 'Delivered to site' then
      if coalesce(o ->> 'proc_status', '') not in ('Ordered', 'Released from stock')   -- older requests have no order status: their order was delivered
        and not exists (select 1 from public.purchase_orders q where q.request_id = o ->> 'id' and q.status in ('Delivered', 'Paid')) then return stale; end if;
      if 'received_by' = any (ch) and n ->> 'received_by' is distinct from me then return fixed; end if;
      if o ->> 'requester_id' = me or private.mg_can_receive(me, pid) then return null; end if; return not_pm;
    end if;
    if was is distinct from 'Pending' then return stale; end if;
    if st = 'Cancelled' then if o ->> 'requester_id' = me and ch <@ array['status', 'history'] then return null; end if; return 'Only the person who sent the request can cancel it.'; end if;
    if not private.mg_req_can(me, o) then return not_yours; end if;
    if st = 'Rejected' then if ch <@ array['status', 'history'] and 'history' = any (ch) then return null; end if; return fixed; end if;
    if not 'step_index' = any (ch) then
      if ch = array['proc_status'] and n ->> 'proc_status' = 'In progress' and rl = 'PROC' then return null; end if;
      -- unit rates
      if st <> 'Pending' or not 'history' = any (ch) or not ch <@ array['items', 'amount', 'steps', 'title', 'history'] or rl not in ('PM', 'QS', 'MD', 'PROC') then return fixed; end if;
      -- at the Procurement step also the split between stock and order (then the MD step is added when the order reaches USD 500)
      want := case when rl = 'PROC' then array['unit_cost', 'from_stock', 'to_order'] else array['unit_cost'] end;
      if private.mg_items_bare(o -> 'items', want) is distinct from private.mg_items_bare(n -> 'items', want) or not private.mg_items_ok(n -> 'items') then return fixed; end if;
      if not private.mg_near(private.mg_num(n, 'amount'), private.mg_items_sum(n -> 'items', 'to_order')) then return 'The amount does not match the items.'; end if;
      if 'steps' = any (ch) then
        got := private.mg_roles_of(n -> 'steps'); want := private.mg_roles_of(o -> 'steps'); i := array_position(got, 'MD');
        if 'MD' = any (want) or i is null or i - 1 < private.mg_num(o, 'step_index') or array_remove(got, 'MD') is distinct from want or cardinality(got) <> cardinality(want) + 1 or coalesce(got[i + 1], '') not in ('PROC', 'FIN') then return fixed; end if;
      end if;
      return null;
    end if;
    -- approved: exactly one step further
    if private.mg_num(n, 'step_index') <> private.mg_num(o, 'step_index') + 1 or not 'history' = any (ch) or not ch <@ array['status', 'step_index', 'history', 'proc_status', 'items'] then return fixed; end if;
    if st is distinct from (case when private.mg_num(n, 'step_index') >= jsonb_array_length(o -> 'steps') then 'Approved' else 'Pending' end) then return fixed; end if;
    if ch && array['items', 'proc_status'] then
      if rl not in ('PROC', 'STORE') or coalesce(n ->> 'proc_status', '') not in ('Ordered', 'Released from stock') then return fixed; end if;
      if private.mg_items_bare(o -> 'items', array['from_stock', 'to_order']) is distinct from private.mg_items_bare(n -> 'items', array['from_stock', 'to_order']) or not private.mg_items_ok(n -> 'items') then return fixed; end if;
    end if;
    return null;

  elsif p_tbl = 'purchase_orders' then
    if p_op = 'INSERT' then
      if st is distinct from 'Ordered' or coalesce(n ->> 'delivered_by', '') <> '' then return fixed; end if;
      if private.mg_num(n, 'amount') < 0 then return 'The amount is not right.'; end if;
      if coalesce(n ->> 'request_id', '') = '' then
        if private.mg_perm(me, 'procurement') < 5 then return 'Only Procurement or QS can make an order.'; end if;
        if private.mg_num(n, 'amount') >= 500 then return 'USD 500 or more needs MD approval: create a Material or Purchase request instead.'; end if;
        if coalesce(pid, '') = '' then return 'Choose the project for this PO.'; end if;
        return null;
      end if;
      select to_jsonb(q) into r from public.requests q where q.id = n ->> 'request_id';
      if r is null or r -> 'steps' -> private.mg_num(r, 'step_index')::int ->> 'role' is distinct from 'PROC' or not private.mg_req_can(me, r) then return not_yours; end if;
      if coalesce(n ->> 'project_id', '') <> coalesce(r ->> 'project_id', '') then return fixed; end if;
      amt := private.mg_num(n, 'amount');
      if amt > greatest(private.mg_num(r, 'amount'), private.mg_items_sum(r -> 'items', 'qty')) + 0.02 then return 'An order cannot be more than the approved amount.'; end if;
      if amt >= 500 and not 'MD' = any (private.mg_roles_of(r -> 'steps')) then return 'This order is USD 500 or more: the MD approves it first.'; end if;
      if exists (select 1 from public.purchase_orders q where q.request_id = r ->> 'id') then
        return case when exists (select 1 from public.purchase_orders q where q.request_id = r ->> 'id' and private.mg_near(q.amount, amt)) then 'skip' else 'This request already has an order.' end;
      end if;
      return null;
    end if;
    if was = 'Ordered' and st = 'Delivered' then
      if not ch <@ array['status', 'delivered_note', 'delivered_photo', 'delivered_photos', 'delivered_by', 'delivered_at'] or n ->> 'delivered_by' is distinct from me then return fixed; end if;
      return case when private.mg_can_receive(me, pid) then null else not_pm end;
    end if;
    if st = 'Paid' and ch = array['status'] then return case when pay then null else only_fin end; end if;
    return fixed;

  elsif p_tbl = 'invoices' then
    if p_op = 'UPDATE' then
      if was = 'Unpaid' and st = 'Paid' and ch <@ array['status', 'paid_at'] then return case when pay then null else only_fin end; end if;
      return case when was = 'Paid' then stale else fixed end;
    end if;
    amt := private.mg_num(n, 'amount');
    if coalesce(n ->> 'direction', '') not in ('Payable', 'Receivable') then return fixed; end if;
    if st not in ('Unpaid', 'Paid') or (st = 'Paid' and n ->> 'source_type' is distinct from 'request') then return 'A new bill starts as not paid.'; end if;
    case coalesce(n ->> 'source_type', '')
      when 'request' then
        select to_jsonb(q) into r from public.requests q where q.id = n ->> 'source_id';
        if r is null or not pay or not private.mg_req_can(me, r) or coalesce(n ->> 'project_id', '') <> coalesce(r ->> 'project_id', '') or r -> 'steps' -> private.mg_num(r, 'step_index')::int ->> 'role' is distinct from 'FIN' then return only_fin; end if;
        if not private.mg_near(amt, private.mg_num(r, 'amount')) or n ->> 'direction' <> 'Payable' then return 'The bill must be the approved amount.'; end if;
        if coalesce(n ->> 'supplier_id', '') <> coalesce(substring(r ->> 'pay_to' from '^sup:(.*)$'), '') or coalesce(n ->> 'sub_id', '') <> coalesce(substring(r ->> 'pay_to' from '^sub:(.*)$'), '') then return payee; end if;
      when 'po' then
        select to_jsonb(q) into r from public.purchase_orders q where q.id = n ->> 'source_id';
        if r is null or r ->> 'status' <> 'Delivered' or not private.mg_can_receive(me, r ->> 'project_id') then return not_pm; end if;
        if not private.mg_near(amt, private.mg_num(r, 'amount')) or n ->> 'direction' <> 'Payable' then return 'The bill must be the amount of the order.'; end if;
        if coalesce(n ->> 'supplier_id', '') <> coalesce(r ->> 'supplier_id', '') or coalesce(n ->> 'sub_id', '') <> '' or btrim(coalesce(n ->> 'party', '')) <> coalesce((select btrim(s.name) from public.suppliers s where s.id = r ->> 'supplier_id'), '') then return payee; end if;
      when 'claim' then
        select to_jsonb(q) into r from public.claims q where q.id = n ->> 'source_id';
        if r is null or r ->> 'status' not in ('Sent to Finance', 'QS checked', 'PM verified', 'MD approved') or n ->> 'direction' <> 'Receivable' then return stale; end if;
        if private.mg_perm(me, 'finance') < 5 then return 'Only Finance staff can do this.'; end if;
      when 'sub_payment' then
        select to_jsonb(q) || jsonb_build_object('pid', c.project_id, 'sid', c.sub_id) into r from public.sub_payments q join public.sub_contracts c on c.id = q.contract_id where q.id = n ->> 'source_id';
        if r is null or r ->> 'status' <> 'QS checked' or n ->> 'direction' <> 'Payable' then return stale; end if;
        if not (private.mg_is_pm_of(me, r ->> 'pid') or md) then return not_pm; end if;
        if not private.mg_near(amt, private.mg_num(r, 'certified') - private.mg_num(r, 'retention_amt')) then return 'The bill must be the certified amount.'; end if;
        if coalesce(n ->> 'sub_id', '') <> coalesce(r ->> 'sid', '') or coalesce(n ->> 'supplier_id', '') <> '' or btrim(coalesce(n ->> 'party', '')) <> coalesce((select btrim(s.name) from public.subcontractors s where s.id = r ->> 'sid'), '') then return payee; end if;
      when 'retention' then
        if private.mg_perm(me, 'subs') < 4 then return not_yours; end if;
        if not amt > 0 then return 'A number is not right.'; end if;
        select coalesce(sum(retention_amt), 0) - coalesce((select sum(amount) from public.invoices q where q.source_type = 'retention' and q.source_id = n ->> 'source_id'), 0) into amt
          from public.sub_payments where contract_id = n ->> 'source_id' and status in ('PM approved', 'Paid');
        if private.mg_num(n, 'amount') > amt + 0.02 or n ->> 'direction' <> 'Payable' then return 'This is more than the retention kept.'; end if;
        if not exists (select 1 from public.sub_contracts c left join public.subcontractors s on s.id = c.sub_id where c.id = n ->> 'source_id' and coalesce(c.project_id, '') = coalesce(n ->> 'project_id', '') and coalesce(c.sub_id, '') = coalesce(n ->> 'sub_id', '')
          and coalesce(btrim(s.name), '') = btrim(coalesce(n ->> 'party', ''))) or coalesce(n ->> 'supplier_id', '') <> '' then return payee; end if;
      when 'manual' then
        if not (qs or md) then return 'Only QS can add an expense.'; end if;
        if amt <= 0 or n ->> 'direction' <> 'Payable' or n ->> 'created_by' is distinct from me then return fixed; end if;
      else return fixed;
    end case;
    if amt < 0 then return 'A number is not right.'; end if;
    if n ->> 'source_type' in ('request', 'po', 'claim', 'sub_payment') then
      if n ->> 'source_type' <> 'claim' and coalesce(n ->> 'project_id', '') <> coalesce(r ->> 'project_id', r ->> 'pid', '') then return fixed; end if;
      if n ->> 'source_type' = 'claim' and n ->> 'project_id' is distinct from r ->> 'project_id' then return fixed; end if;
      if exists (select 1 from public.invoices q where q.source_type = n ->> 'source_type' and q.source_id = n ->> 'source_id') then
        return case when exists (select 1 from public.invoices q where q.source_type = n ->> 'source_type' and q.source_id = n ->> 'source_id' and private.mg_near(q.amount, amt)) then 'skip' else 'This already has a bill.' end;
      end if;
    end if;
    return null;

  elsif p_tbl = 'claims' then
    if p_op = 'INSERT' then
      if private.mg_perm(me, 'cost') < 5 then return 'Only QS can make a claim.'; end if;
      if st not in ('Draft', 'Sent to Finance') or private.mg_num(n, 'certified') <> 0 or private.mg_num(n, 'claimed') <= 0 or not private.mg_hist_ok('[]', n -> 'history', me, false) then return fixed; end if;
      return null;
    end if;
    if not ch <@ array['status', 'history', 'certified'] or not 'status' = any (ch) or not private.mg_hist_ok(o -> 'history', n -> 'history', me, true) then return stale; end if;
    if 'certified' = any (ch) and st <> 'Invoiced' then return fixed; end if;
    if was = 'Draft' and st = 'Sent to Finance' then return case when qs or md then null else 'Only QS can send a claim to Finance.' end; end if;
    if was in ('Sent to Finance', 'QS checked', 'PM verified', 'MD approved') and st = 'Invoiced' then return case when private.mg_perm(me, 'finance') >= 5 then null else 'Only Finance staff can do this.' end; end if;
    if was = 'Invoiced' and st = 'Paid' then return case when pay then null else only_fin end; end if;
    return stale;

  elsif p_tbl = 'variations' then
    if p_op = 'INSERT' then
      if private.mg_perm(me, 'vo') < 3 then return not_yours; end if;
      if st is distinct from 'Raised' or n ->> 'raised_by' is distinct from me or private.mg_num(n, 'amount') <> 0 or not private.mg_hist_ok('[]', n -> 'history', me, false) then return fixed; end if;
      return null;
    end if;
    if not 'history' = any (ch) or not private.mg_hist_ok(o -> 'history', n -> 'history', me, true) then return stale; end if;
    pm := private.mg_is_pm_of(me, pid);
    if was in ('Raised', 'Priced') and st = 'Priced' and not ch <@ array['status', 'history'] or (was = 'Priced' and st = 'Priced') then
      if not (qs or sys) then return 'Only QS can set the price.'; end if;
      if not ch <@ array['lines', 'markup_pct', 'time_days', 'amount', 'status', 'history'] then return fixed; end if;
      select sum(private.mg_num(x, 'qty') * private.mg_num(x, 'rate')) * (1 + private.mg_num(n, 'markup_pct') / 100) into amt from jsonb_array_elements(coalesce(nullif(n -> 'lines', 'null'), '[]')) x;
      if not abs(coalesce(amt, 0)) < 1e12 then return 'A number is not right.'; end if;
      return case when abs(coalesce(amt, 0) - private.mg_num(n, 'amount')) <= 1 then null else 'The amount does not match the lines.' end;
    end if;
    if not 'status' = any (ch) then return fixed; end if;
    if st = 'Priced' then return case when qs or sys then null else 'Only QS can set the price.' end; end if;   -- priced at zero: nothing but the step changed
    if st = 'In claim' then
      if not ch <@ array['status', 'claim_id', 'history'] or was <> 'Client approved' then return stale; end if;
      if not (qs or pm or md) then return not_yours; end if;
      return case when exists (select 1 from public.claims c where c.id = n ->> 'claim_id' and c.project_id = pid and c.status <> 'Paid') then null else 'Choose an open claim of this project.' end;
    end if;
    if not ch <@ array['status', 'history', 'client_ref', 'client_evidence'] then return fixed; end if;
    if st = 'PM checked' and was = 'Priced' then
      if md then return null; end if;
      if not pm then return 'Only the Project Manager of this project can do the PM check.'; end if;
      return case when private.mg_last_by(o -> 'history', 'Priced') = me then 'You did the previous check on this variation, so another person must do this step.' end;
    elsif st = 'Raised' and was = 'Priced' then return case when md or (pm and private.mg_last_by(o -> 'history', 'Priced') is distinct from me) then null else not_yours end;
    elsif st in ('Raised', 'MD approved') and was = 'PM checked' then return case when md then null else not_yours end;
    elsif st = 'Sent to client' and was = 'MD approved' then return case when md or pm or qs then null else not_yours end;
    elsif st in ('Client approved', 'Client rejected') and was = 'Sent to client' then
      if not (md or pm or qs) then return not_yours; end if;
      return case when st = 'Client approved' and coalesce(jsonb_array_length(case when jsonb_typeof(n -> 'client_evidence') = 'array' then n -> 'client_evidence' end), 0) = 0 then 'Attach the client''s signed copy.' end;
    elsif st = 'Cancelled' and was in ('Raised', 'Priced', 'PM checked') then return case when md or pm or o ->> 'raised_by' = me then null else not_yours end;
    end if;
    return stale;

  elsif p_tbl = 'sub_contracts' then
    pm := private.mg_is_pm_of(me, pid);
    if p_op = 'INSERT' then
      if not (md or qs or pm) then return 'Only the PM of this project, the MD or QS can put a subcontractor on it.'; end if;
      return case when st is distinct from 'Active' or coalesce(n ->> 'retention_released', 'false') = 'true' or private.mg_num(n, 'contract_value') < 0 then fixed end;
    end if;
    if ch = array['retention_released'] then return case when private.mg_perm(me, 'subs') >= 4 then null else not_yours end; end if;
    if ch = array['ratings'] then return case when (md or pm) and private.mg_hist_ok(o -> 'ratings', n -> 'ratings', me, true) then null else not_pm end; end if;
    if ch && array['retention_released', 'ratings', 'sub_id'] then return fixed; end if;
    return case when md or qs or (pm and private.mg_is_pm_of(me, o ->> 'project_id')) then null else 'Only the PM of this project, the MD or QS can put a subcontractor on it.' end;

  elsif p_tbl = 'sub_payments' then
    select to_jsonb(c) into k from public.sub_contracts c where c.id = n ->> 'contract_id'; if k is null then return fixed; end if;
    pm := private.mg_is_pm_of(me, k ->> 'project_id') or md;
    if p_op = 'INSERT' then
      if not (pm or qs or private.mg_perm(me, 'subs') >= 3) then return not_yours; end if;
      return case when st is distinct from 'Claimed' or private.mg_num(n, 'certified') <> 0 or private.mg_num(n, 'retention_amt') <> 0 or private.mg_num(n, 'claimed') < 0 or not private.mg_hist_ok('[]', n -> 'history', me, false) then fixed end;
    end if;
    if not 'status' = any (ch) or not private.mg_hist_ok(o -> 'history', n -> 'history', me, true) then return stale; end if;
    if was = 'Claimed' and st = 'QS checked' then
      if not (qs or sys) then return not_yours; end if;
      if not ch <@ array['status', 'history', 'certified', 'retention_amt', 'note'] then return fixed; end if;
      if private.mg_num(n, 'certified') < 0 or private.mg_num(n, 'certified') > private.mg_num(o, 'claimed') then return 'The certified amount cannot be more than the amount claimed.'; end if;
      return case when private.mg_near(private.mg_num(n, 'retention_amt'), private.mg_num(n, 'certified') * private.mg_num(k, 'retention_pct') / 100) then null else 'The retention does not match the contract.' end;
    end if;
    if not ch <@ array['status', 'history', 'paid_at'] then return fixed; end if;
    if was = 'QS checked' and st in ('Claimed', 'PM approved') then return case when pm then null else not_pm end; end if;
    if was = 'PM approved' and st = 'Paid' then return case when pay then null else only_fin end; end if;
    return stale;

  elsif p_tbl in ('cost_lines', 'monthly_costs') then return case when qs or md then null else 'Only QS or the MD can set the budget.' end;

  elsif p_tbl = 'projects' then
    if p_op = 'INSERT' and not sys and coalesce(n ->> 'pm_id', '') <> '' and not private.mg_is_pm_role(n ->> 'pm_id') then return 'Choose a Project Manager from the project management team.'; end if;
    if p_op = 'INSERT' then return case when sys or private.mg_is_pm_role(me) or private.mg_perm(me, 'svr') >= 3 then null else not_pm end; end if;
    if 'pm_id' = any (ch) and not sys then return 'Only the MD or the System Admin can change the Project Manager.'; end if;
    if ch && array['contract_value', 'budget'] and not (sys or qs or private.mg_is_pm_of(me, o ->> 'id')) then return 'Only the MD, QS or the Project Manager can change the contract value.'; end if;
    return null;

  elsif p_tbl = 'project_members' then
    if sys or private.mg_is_pm_of(me, coalesce(o ->> 'project_id', n ->> 'project_id')) and (o is null or n is null or o ->> 'project_id' = n ->> 'project_id') then return null; end if;
    if p_op = 'DELETE' and private.mg_has_tag(me, 'HR') then return null; end if;   -- Remove staff takes the person off the teams
    return not_pm;
  end if;
  return null;
end $$;

create or replace function private.mg_money_guard() returns trigger language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare mode text; me text; o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end; why text;
begin
  select value into mode from private.settings where key = 'money_guard';
  if coalesce(mode, 'off') in ('watch', 'on') then
    me := public.gid_req_staff();
    begin why := private.mg_money_why(tg_table_name, tg_op, o, n, me);
    exception when others then if mode = 'on' then raise; end if; why := 'check failed: ' || sqlerrm; end;
    if why is not null then
      if mode = 'on' and why = 'skip' then return null; end if;   -- already saved the first time: nothing is added, the app goes on
      if mode = 'on' then raise exception '%', why using errcode = '42501'; end if;
      insert into private.guard_log (staff_id, tbl, op, record_id, why, changed) values (me, tg_table_name, tg_op, coalesce(n, o) ->> 'id', why, case when tg_op = 'UPDATE' then private.mg_changed(o, n) end);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if; return new;
end $$;

-- The name starts with "m": after the price rules (a_...) and the number check (gid_number)
do $$ declare t text; begin
  foreach t in array array['requests', 'purchase_orders', 'invoices', 'claims', 'variations', 'sub_contracts', 'sub_payments', 'cost_lines', 'monthly_costs', 'projects', 'project_members'] loop
    execute format('drop trigger if exists m_money_guard on public.%I', t);
    execute format('create trigger m_money_guard before insert or update%s on public.%I for each row when (current_user in (''anon'', ''authenticated'')) execute function private.mg_money_guard()', case when t = 'project_members' then ' or delete' else '' end, t);
  end loop;
end $$;

do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'private' and p.proname like 'mg\_%' loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
  end loop;
end $$;
