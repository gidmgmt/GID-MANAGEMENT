-- GID Management System · update v46: close-out (asked and approved by Jack, 5 Dec 2026)
-- Settings → Close-out (MD and System Admin only):
--   * a project archived for 1 year or more can be deleted from the system after its package (PDF + Excel + restore
--     file) was exported to Google Drive or downloaded. The project row stays as a small "removed" line with the
--     package link; every other record of the project is deleted.
--   * company data of a year that is 2 or more years old (activity log, alerts, leave and overtime requests, stock
--     movements, announcements) can be exported and deleted the same way.
-- Stock balances are worked out from stock movements, so deleted movements are replaced by one "Carried forward"
-- movement per item and store: balances never change. A project is refused while its own site store still holds stock.
-- Safe to run more than once.

alter table public.projects add column if not exists removed_at timestamptz;
alter table public.projects add column if not exists removed_by text;
alter table public.projects add column if not exists removed_note text;
alter table public.projects add column if not exists package_ref text;

-- who may close out: the MD or the System Admin (tags MD / SYSADMIN), still employed
create or replace function private.gid_can_closeout(s text) returns boolean
language sql stable security definer set search_path = public, private as $$
  select exists (select 1 from public.staff st where st.id = s and st.left_on is null
                 and (',' || replace(coalesce(st.tags, ''), ' ', '') || ',') ~ ',(MD|SYSADMIN),');
$$;

-- the work itself (not callable from the app; the public functions below check who is asking first)
create or replace function private.gid_closeout_project_do(p_id text, s text, p_reason text, p_package text)
returns json language plpgsql security definer set search_path = public, private as $$
declare p public.projects; ids text[]; tmp text[]; stores_del text[]; total int := 0; counts jsonb := '{}'::jsonb; cnt int;
  t text; tabs text[] := array['daily_reports','requests','purchase_orders','documents','cost_lines','claims','invoices','inspections','defects',
    'safety','monthly_costs','variations','tests','warranties','handover_items','events','tasks','project_members','site_visits'];
begin
  select * into p from public.projects where id = p_id for update;
  if p.id is null then raise exception 'project_not_found'; end if;
  if p.removed_at is not null then raise exception 'already_removed'; end if;
  if p.archived_on is null or p.archived_on > current_date - 365 then raise exception 'not_ready'; end if;
  if coalesce(btrim(p_package), '') = '' then raise exception 'no_package'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'no_reason'; end if;

  -- the project's own site stores must be empty (stock left there would disappear)
  select array_agg(id) into stores_del from public.stores where project_id = p_id;
  if stores_del is not null then
    if exists (select 1 from public.stock_moves where store_id = any(stores_del) group by item_id having sum(qty) <> 0) then raise exception 'site_store_not_empty'; end if;
  end if;

  -- every record id of the project (for the alerts and activity-log lines about them)
  ids := array[p_id];
  foreach t in array tabs || array['sub_contracts','stores','stock_moves'] loop
    execute format('select coalesce(array_agg(id), array[]::text[]) from public.%I where project_id = $1', t) into tmp using p_id;
    ids := ids || tmp;
  end loop;
  ids := ids || coalesce((select array_agg(sp.id) from public.sub_payments sp join public.sub_contracts sc on sc.id = sp.contract_id where sc.project_id = p_id), array[]::text[]);

  -- stock: the project's movements in other stores become one "Carried forward" line per item and store
  insert into public.stock_moves (id, move_date, item_id, store_id, qty, move_type, project_id, ref, by_id, note)
  select gen_random_uuid()::text, current_date, item_id, store_id, sum(qty), 'Carried forward', null, p.code, s, 'Close-out of ' || p.code
  from public.stock_moves where project_id = p_id and (stores_del is null or store_id <> all(stores_del))
  group by item_id, store_id having sum(qty) <> 0;
  delete from public.stock_moves where project_id = p_id or (stores_del is not null and store_id = any(stores_del));
  get diagnostics cnt = row_count; counts := counts || jsonb_build_object('stock_moves', cnt); total := total + cnt;

  delete from public.sub_payments where contract_id in (select id from public.sub_contracts where project_id = p_id);
  get diagnostics cnt = row_count; counts := counts || jsonb_build_object('sub_payments', cnt); total := total + cnt;
  foreach t in array tabs || array['sub_contracts','stores'] loop
    execute format('delete from public.%I where project_id = $1', t) using p_id;
    get diagnostics cnt = row_count; counts := counts || jsonb_build_object(t, cnt); total := total + cnt;
  end loop;
  delete from public.notifications where record_id = any(ids);
  get diagnostics cnt = row_count; counts := counts || jsonb_build_object('notifications', cnt);
  delete from public.audit_log where record_id = any(ids);
  get diagnostics cnt = row_count; counts := counts || jsonb_build_object('audit_log', cnt);

  update public.projects set status = 'Removed', removed_at = now(), removed_by = s, removed_note = btrim(p_reason), package_ref = btrim(p_package) where id = p_id;
  insert into public.audit_log (id, at, actor_id, action, tbl, record_id, summary)
  values (gen_random_uuid()::text, now(), s, 'Closed out', 'projects', p_id, p.code || ' ' || p.name || ' deleted after export (' || total || ' records). Package: ' || btrim(p_package) || '. Reason: ' || btrim(p_reason));
  return json_build_object('ok', true, 'records', total, 'counts', counts);
end $$;

create or replace function private.gid_closeout_year_do(p_year int, s text, p_reason text, p_package text)
returns json language plpgsql security definer set search_path = public, private as $$
declare a timestamptz := make_date(p_year, 1, 1); b timestamptz := make_date(p_year + 1, 1, 1); cnt int; total int := 0; counts jsonb := '{}'::jsonb; newids text[];
begin
  if p_year > extract(year from current_date)::int - 2 then raise exception 'not_ready'; end if;
  if coalesce(btrim(p_package), '') = '' then raise exception 'no_package'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'no_reason'; end if;

  with ins as (
    insert into public.stock_moves (id, move_date, item_id, store_id, qty, move_type, project_id, ref, by_id, note)
    select gen_random_uuid()::text, make_date(p_year, 12, 31), item_id, store_id, sum(qty), 'Carried forward', null, 'Year ' || p_year, s, 'Close-out of year ' || p_year
    from public.stock_moves where move_date >= a::date and move_date < b::date
    group by item_id, store_id having sum(qty) <> 0 returning id)
  select coalesce(array_agg(id), array[]::text[]) into newids from ins;
  delete from public.stock_moves where move_date >= a::date and move_date < b::date and id <> all(newids);
  get diagnostics cnt = row_count; counts := counts || jsonb_build_object('stock_moves', cnt); total := total + cnt;
  delete from public.requests where type in ('Leave', 'Overtime') and created_at >= a and created_at < b;
  get diagnostics cnt = row_count; counts := counts || jsonb_build_object('leave_overtime', cnt); total := total + cnt;
  delete from public.announcements where coalesce(sent_at, created_at) >= a and coalesce(sent_at, created_at) < b;
  get diagnostics cnt = row_count; counts := counts || jsonb_build_object('announcements', cnt); total := total + cnt;
  delete from public.notifications where coalesce(at, created_at) >= a and coalesce(at, created_at) < b;
  get diagnostics cnt = row_count; counts := counts || jsonb_build_object('notifications', cnt); total := total + cnt;
  delete from public.audit_log where coalesce(at, created_at) >= a and coalesce(at, created_at) < b;
  get diagnostics cnt = row_count; counts := counts || jsonb_build_object('audit_log', cnt); total := total + cnt;

  insert into public.audit_log (id, at, actor_id, action, tbl, record_id, summary)
  values (gen_random_uuid()::text, now(), s, 'Closed out', 'year', p_year::text, 'Year ' || p_year || ' company data deleted after export (' || total || ' records). Package: ' || btrim(p_package) || '. Reason: ' || btrim(p_reason));
  insert into public.app_settings (id, key, value, updated_by, updated_at)
  values (gen_random_uuid()::text, 'closeout_year:' || p_year, jsonb_build_object('at', now(), 'by', s, 'package', btrim(p_package), 'records', total), s, now())
  on conflict do nothing;
  return json_build_object('ok', true, 'records', total, 'counts', counts);
end $$;

-- called by the app (Settings → Close-out); only the MD / System Admin of a valid session
create or replace function public.gid_closeout_project(p_id text, p_reason text, p_package text) returns json
language plpgsql security definer set search_path = public, private as $$
declare s text := public.gid_req_staff();
begin
  if s is null then raise exception 'not_signed_in'; end if;
  if not private.gid_can_closeout(s) then raise exception 'not_allowed'; end if;
  return private.gid_closeout_project_do(p_id, s, p_reason, p_package);
end $$;
create or replace function public.gid_closeout_year(p_year int, p_reason text, p_package text) returns json
language plpgsql security definer set search_path = public, private as $$
declare s text := public.gid_req_staff();
begin
  if s is null then raise exception 'not_signed_in'; end if;
  if not private.gid_can_closeout(s) then raise exception 'not_allowed'; end if;
  return private.gid_closeout_year_do(p_year, s, p_reason, p_package);
end $$;

revoke all on function private.gid_closeout_project_do(text, text, text, text) from public, anon, authenticated;
revoke all on function private.gid_closeout_year_do(int, text, text, text) from public, anon, authenticated;
revoke all on function private.gid_can_closeout(text) from public, anon, authenticated;
grant execute on function public.gid_closeout_project(text, text, text) to anon, authenticated;
grant execute on function public.gid_closeout_year(int, text, text) to anon, authenticated;
