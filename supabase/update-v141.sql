-- Version 141: the database checks who changes documents, stock, reports, tasks, alerts and quality records, with the same rules as the app.
-- Needs update-v140.sql. Safe to run again. Undo: supabase/undo-v141.sql
--
-- Only saves that come straight from the app are checked. Server functions, the helpers and the SQL editor are not limited.
-- private.settings key "records_guard":  watch = nothing is refused, what would be refused is written in private.guard_log
--                                        on    = refused          off = no check
-- It starts on "watch". Change it: update private.settings set value = 'on' where key = 'records_guard';

set lock_timeout = '5s';
insert into private.settings (key, value) values ('records_guard', 'watch') on conflict (key) do nothing;
create index if not exists guard_log_recent_idx on private.guard_log (at);

-- ---------- who may do what (same as level() and projectScope() in app.js) ----------
create or replace function private.rg_level(p_staff text, p_mod text) returns int language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare std constant jsonb := '{
  "projects":{"EXEC":"view","PM":"admin","SITE":"edit","DESIGN":"edit","ENG":"edit","QS":"view","FIN":"view","ADMIN":"view"},
  "docs":{"EXEC":"view","PM":"view","SITE":"view","DESIGN":"edit","ENG":"admin","QS":"view","FIN":"none","ADMIN":"none"},
  "procurement":{"EXEC":"approve","PM":"view","SITE":"own","DESIGN":"none","ENG":"none","QS":"admin","FIN":"view","ADMIN":"admin"},
  "qaqc":{"EXEC":"view","PM":"approve","SITE":"edit","DESIGN":"view","ENG":"admin","QS":"view","FIN":"none","ADMIN":"none"},
  "safety":{"EXEC":"view","PM":"approve","SITE":"edit","DESIGN":"none","ENG":"view","QS":"none","FIN":"none","ADMIN":"view"},
  "subs":{"EXEC":"approve","PM":"approve","SITE":"view","DESIGN":"none","ENG":"none","QS":"approve","FIN":"approve","ADMIN":"view"},
  "handover":{"EXEC":"approve","PM":"approve","SITE":"edit","DESIGN":"edit","ENG":"edit","QS":"view","FIN":"none","ADMIN":"view"},
  "stock":{"EXEC":"view","PM":"approve","SITE":"edit","DESIGN":"none","ENG":"view","QS":"view","FIN":"view","ADMIN":"admin"}}';
  lv constant text[] := array['none', 'view', 'own', 'edit', 'approve', 'admin']; saved jsonb; g text; l int; best int := 0;
begin
  if private.mg_is_sys(p_staff) then return 5; end if;
  select value into saved from public.app_settings where key = 'permissions' order by id limit 1;
  for g in select unnest(private.mg_words(groups)) from public.staff where id = p_staff loop
    l := coalesce(array_position(lv, saved -> p_mod ->> g), array_position(lv, std -> p_mod ->> g), 1) - 1; best := greatest(best, l);
  end loop;
  if p_mod = 'qaqc' and private.mg_has_tag(p_staff, 'QAQC') then best := greatest(best, 3); end if;
  if p_mod = 'procurement' and (private.mg_has_tag(p_staff, 'PROC') or private.mg_in_group(p_staff, 'QS')) then best := 5; end if;
  if p_mod = 'docs' and private.mg_has_tag(p_staff, 'DOC') then best := 5; end if;
  return best;
end $$;
create or replace function private.rg_scope(p_staff text, p_project text) returns boolean language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce(p_project, '') = '' or private.mg_is_sys(p_staff)
    or exists (select 1 from public.staff where id = p_staff and private.mg_words(groups) && array['EXEC', 'QS', 'FIN', 'ADMIN', 'ENG'])
    or case when private.mg_is_pm_role(p_staff) then private.mg_is_pm_of(p_staff, p_project) or exists (select 1 from public.app_settings where key = 'pm_scope' and value ->> 'mode' = 'all')
         else (private.mg_in_group(p_staff, 'DESIGN') and private.mg_has_tag(p_staff, 'HEAD')) or exists (select 1 from public.project_members where project_id = p_project and staff_id = p_staff) end
$$;
create or replace function private.rg_is_dc(p_staff text) returns boolean language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select private.mg_has_tag(p_staff, 'DOC') or private.mg_is_sys(p_staff)
$$;
create or replace function private.rg_store_ok(p_staff text, p_store text) returns boolean language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare pid text; l int := private.rg_level(p_staff, 'stock');
begin
  select coalesce(project_id, '') into pid from public.stores where id = p_store; if not found then return false; end if;
  return l = 5 or (l = 4 and (pid = '' or private.mg_is_pm_of(p_staff, pid))) or (l = 3 and pid <> '' and private.rg_scope(p_staff, pid));
end $$;
-- the person has a name on the record: null when it did not change, otherwise it must be the one who saves
create or replace function private.rg_me(ch text[], n jsonb, f text, me text) returns boolean language sql immutable set search_path = pg_catalog as $$
  select not f = any (ch) or coalesce(n ->> f, '') = '' or n ->> f = me
$$;

-- ---------- the rules: null = fine, otherwise the reason in plain words ----------
create or replace function private.rg_why(p_tbl text, p_op text, o jsonb, n jsonb, me text) returns text
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare ch text[]; st text := n ->> 'status'; was text := o ->> 'status'; md boolean; sys boolean; qs boolean; pm boolean; dc boolean; ok boolean; pid text := coalesce(n ->> 'project_id', o ->> 'project_id'); k jsonb; q numeric; have numeric;
  not_yours constant text := 'This step is waiting for someone else.'; not_pm constant text := 'Only the Project Manager of this project (or the MD) can do this.';
  own_name constant text := 'This is always saved in your own name.'; fixed constant text := 'This part of the record cannot be changed.'; stale constant text := 'This record changed. Close it, open it again and check.';
begin
  if me is null then return 'Please sign in again.'; end if;
  ch := case when p_op = 'UPDATE' then private.mg_changed(o, n) else '{}' end;
  if p_op = 'UPDATE' and ch = '{}' then return null; end if;
  if ch && array['id', 'created_at'] then return fixed; end if;
  -- sent a second time after a lost connection: the normal "already there" answer of the database follows
  if p_op = 'INSERT' then execute format('select exists (select 1 from public.%I where id = $1)', p_tbl) into ok using n ->> 'id'; if ok then return null; end if; end if;
  md := private.mg_has_tag(me, 'MD'); sys := private.mg_is_sys(me); qs := private.mg_in_group(me, 'QS');

  if p_tbl = 'documents' then
    dc := private.rg_is_dc(me); ok := private.rg_level(me, 'docs') >= 3 and private.rg_scope(me, pid);
    if p_op = 'INSERT' then
      if coalesce(n ->> 'client_status', '') <> '' or coalesce(n ->> 'client_by', '') <> '' then return fixed; end if;
      if exists (select 1 from public.documents d where d.project_id = pid and upper(btrim(d.doc_no)) = upper(btrim(n ->> 'doc_no')) and coalesce(d.revision::text, '0') = coalesce(n ->> 'revision', '0')) then return 'This number and revision already exist on this project.'; end if;
      if st = 'Issued' then
        if not dc or n ->> 'sent_by' is distinct from me then return 'Only the Document Controller can upload for the client.'; end if;
        return case when exists (select 1 from public.documents d where d.project_id = pid and upper(btrim(d.doc_no)) = upper(btrim(n ->> 'doc_no')) and d.status in ('Issued', 'Superseded')) then null else fixed end;
      end if;
      if st is distinct from 'Draft' or coalesce(n ->> 'sent_at', '') <> '' or coalesce(n ->> 'sent_by', '') <> '' then return 'A new document starts as a draft.'; end if;
      if n ->> 'owner_id' is distinct from me then return own_name; end if;
      return case when ok then null else not_yours end;
    end if;
    if ch && array['project_id', 'owner_id', 'revision'] then return fixed; end if;
    if not 'status' = any (ch) then
      if ch = array['progress'] then return case when private.rg_level(me, 'docs') >= 3 then null else not_yours end; end if;
      if ch = array['reminded_at'] then return case when dc or private.mg_in_group(me, 'PM') then null else not_yours end; end if;
      if ch <@ array['file_url', 'file_name'] then return case when ok and was = 'Draft' then null else 'The PDF can only be changed while the document is a draft.' end; end if;
      if ch <@ array['client_status', 'client_date', 'client_comment', 'client_file', 'client_by', 'revise_reason'] then
        if was <> 'Issued' or coalesce(n ->> 'client_status', '') not in ('A', 'B', 'C', 'D') then return fixed; end if;
        return case when not dc then 'Only the Document Controller can save the client''s answer.' when n ->> 'client_by' is distinct from me then own_name end;
      end if;
      if ch <@ array['doc_no', 'title', 'doc_type', 'discipline', 'due_date', 'notes'] then
        if was = 'Superseded' then return fixed; end if;
        if not (dc or (ok and was in ('Draft', 'In review'))) then return not_yours; end if;
        if 'doc_no' = any (ch) and (coalesce(o ->> 'sent_at', '') <> '' or was = 'Issued') then return 'The number cannot be changed after the document was sent.'; end if;
        if 'doc_no' = any (ch) and exists (select 1 from public.documents d where d.id <> o ->> 'id' and d.project_id = pid and upper(btrim(d.doc_no)) in (upper(btrim(n ->> 'doc_no')), upper(btrim(o ->> 'doc_no')))) then return 'This number already exists on this project.'; end if;
        return null;
      end if;
      return fixed;
    end if;
    if was = 'Draft' and st = 'In review' then
      if coalesce(n ->> 'file_url', '') = '' then return 'Upload the PDF before sending for approval.'; end if;
      return case when not ch <@ array['status', 'progress'] then fixed when ok then null else not_yours end;
    end if;
    if was = 'In review' and st in ('Draft', 'Approved') then
      if not (md or qs or private.mg_is_pm_of(me, pid)) then return not_yours; end if;
      if st = 'Draft' then return case when ch <@ array['status', 'notes'] then null else fixed end; end if;
      if not ch <@ array['status', 'progress'] then return fixed; end if;
      return case when md or o ->> 'owner_id' is distinct from me then null else 'You made this revision, so another person must approve it.' end;
    end if;
    if not dc then return 'Only the Document Controller can do this step.'; end if;
    if was = 'Approved' and st = 'Issued' then return case when not ch <@ array['status', 'sent_at', 'sent_by', 'transmittal_no'] then fixed when n ->> 'sent_by' is distinct from me then own_name end; end if;
    if was = 'Issued' and st = 'Approved' then return case when coalesce(o ->> 'client_status', '') = '' and ch <@ array['status', 'sent_at', 'sent_by', 'transmittal_no', 'reminded_at'] then null else fixed end; end if;
    if (was = 'Issued' and st = 'Superseded' or was = 'Superseded' and st = 'Issued') and ch = array['status'] then return null; end if;
    return stale;

  elsif p_tbl = 'transmittals' then
    if not private.rg_is_dc(me) then return 'Only the Document Controller can do this step.'; end if;
    if p_op = 'INSERT' then return case when n ->> 'created_by' is distinct from me then own_name when coalesce(n ->> 'removed_at', '') <> '' then fixed end; end if;
    if ch && array['project_id', 'no', 'sent_on', 'created_by'] or coalesce(o ->> 'removed_at', '') <> '' then return fixed; end if;
    if 'removed_at' = any (ch) then return case when not ch <@ array['removed_at', 'removed_by', 'removed_reason'] or btrim(coalesce(n ->> 'removed_reason', '')) = '' then fixed when n ->> 'removed_by' is distinct from me then own_name end; end if;
    return case when n ->> 'edited_by' = me and 'edited_at' = any (ch) then null else own_name end;

  elsif p_tbl = 'stock_moves' then
    if p_op = 'UPDATE' then return 'A stock movement is never changed. Make a new one.'; end if;
    if n ->> 'by_id' is distinct from me then return own_name; end if;
    q := private.mg_num(n, 'qty'); if not abs(q) < 1e9 then return 'A number is not right.'; end if;
    if not exists (select 1 from public.stock_items where id = n ->> 'item_id') or not exists (select 1 from public.stores where id = n ->> 'store_id') then return fixed; end if;
    if n ->> 'move_type' = 'Adjust' then return case when private.rg_level(me, 'stock') >= 5 then null else 'Only the store keeper can save a stock count.' end; end if;
    if q < 0 then
      select coalesce(sum(qty), 0) into have from public.stock_moves where item_id = n ->> 'item_id' and store_id = n ->> 'store_id';
      if have + q < -0.0001 then return 'There is not enough of this item in that store.'; end if;
    end if;
    if n ->> 'move_type' = 'Receive' then
      if not q > 0 then return 'A number is not right.'; end if;
      if private.rg_store_ok(me, n ->> 'store_id') then return null; end if;
      -- a delivery just confirmed by the same person: the ordered items up to the ordered quantity, or one item when the order has no item list
      select to_jsonb(p) into k from public.purchase_orders p where p.po_no = n ->> 'ref' and p.status in ('Delivered', 'Paid') and p.delivered_by = me and coalesce(p.project_id, '') = coalesce(pid, '') order by p.id limit 1;
      if k is not null then
        if exists (select 1 from jsonb_array_elements(case when jsonb_typeof(k -> 'items') = 'array' then k -> 'items' else '[]' end) x where coalesce(x ->> 'item_id', '') <> '') then
          select coalesce(sum(private.mg_num(x, 'qty')), 0) into have from jsonb_array_elements(k -> 'items') x where x ->> 'item_id' = n ->> 'item_id';
          select have - coalesce(sum(qty), 0) into have from public.stock_moves where ref = n ->> 'ref' and item_id = n ->> 'item_id' and move_type = 'Receive';
          if q <= have + 0.0001 then return null; end if;
        elsif not exists (select 1 from public.stock_moves where ref = n ->> 'ref' and move_type = 'Receive') then return null; end if;
      end if;
      return 'You can''t move stock in this store.';
    elsif n ->> 'move_type' = 'Issue' then
      if not q < 0 then return 'A number is not right.'; end if;
      if private.rg_store_ok(me, n ->> 'store_id') then return null; end if;
      -- released for a request that is waiting for this person
      select to_jsonb(r) into k from public.requests r where r.ref_no = n ->> 'ref' order by r.id limit 1;
      return case when k is not null and k -> 'steps' -> private.mg_num(k, 'step_index')::int ->> 'role' in ('PROC', 'STORE') and private.mg_req_can(me, k) and coalesce(k ->> 'project_id', '') = coalesce(pid, '')
        and (select coalesce(sum(private.mg_num(x, 'qty')), 0) from jsonb_array_elements(case when jsonb_typeof(k -> 'items') = 'array' then k -> 'items' else '[]' end) x where x ->> 'item_id' = n ->> 'item_id')
          + (select coalesce(sum(m.qty), 0) from public.stock_moves m where m.ref = n ->> 'ref' and m.item_id = n ->> 'item_id' and m.move_type = 'Issue') + q >= -0.0001 then null else 'You can''t move stock in this store.' end;
    elsif n ->> 'move_type' = 'Transfer' then
      if q < 0 then return case when coalesce(n ->> 'to_store_id', '') in ('', n ->> 'store_id') then fixed when private.rg_store_ok(me, n ->> 'store_id') then null else 'You can''t move stock in this store.' end; end if;
      -- every arrival needs its own departure
      return case when q > 0 and (select count(*) from public.stock_moves m where m.move_type = 'Transfer' and m.by_id = me and m.item_id = n ->> 'item_id' and m.to_store_id = n ->> 'store_id' and m.qty = -q and m.move_date = (n ->> 'move_date')::date)
        > (select count(*) from public.stock_moves m where m.move_type = 'Transfer' and m.by_id = me and m.item_id = n ->> 'item_id' and m.store_id = n ->> 'store_id' and m.qty = q and m.move_date = (n ->> 'move_date')::date) then null else 'You can''t move stock in this store.' end;
    end if;
    return fixed;

  elsif p_tbl in ('stock_items', 'stores') then return case when private.rg_level(me, 'stock') >= 5 then null else 'Only the store keeper can change this list.' end;
  elsif p_tbl = 'suppliers' then return case when private.rg_level(me, 'procurement') >= 5 then null else 'Only Procurement or QS can change suppliers.' end;
  elsif p_tbl = 'subcontractors' then return case when private.rg_level(me, 'subs') >= 4 then null else 'You cannot change subcontractors.' end;
  elsif p_tbl = 'holidays' then return case when sys or private.mg_has_tag(me, 'HR') or private.mg_has_tag(me, 'BACKUPADMIN') then null else 'Only HR or the System Admin can change public holidays.' end;

  elsif p_tbl = 'announcements' then
    if not (sys or private.mg_has_tag(me, 'BACKUPADMIN') or private.mg_has_tag(me, 'HR')) then return 'Only the System Admin, HR or the MD can send announcements.'; end if;
    if p_op = 'INSERT' then return case when n ->> 'sent_by' is distinct from me then own_name when st is distinct from 'Sent' then fixed end; end if;
    if ch = array['status'] then return case when st = 'Withdrawn' then null else fixed end; end if;
    return case when not ch <@ array['title', 'message', 'importance', 'pin_until', 'edited_at', 'edited_by'] or was = 'Withdrawn' then fixed when n ->> 'edited_by' is distinct from me or not 'edited_at' = any (ch) then own_name end;

  elsif p_tbl = 'work_status' then return case when n ->> 'staff_id' = me and not 'staff_id' = any (ch) then null else own_name end;

  elsif p_tbl = 'tasks' then
    ok := private.mg_in_group(me, 'DESIGN') and not private.mg_has_tag(me, 'HEAD') and not md and not qs and not private.mg_is_pm_role(me);   -- gives tasks only to himself
    if p_op = 'INSERT' then
      if n ->> 'created_by' is distinct from me then return own_name; end if;
      if ok and n ->> 'assignee_id' is distinct from me then return 'You can give tasks only to yourself.'; end if;
      return case when md or qs or private.rg_level(me, 'projects') >= 3 or n ->> 'assignee_id' = me then null else 'You can''t give out tasks.' end;
    end if;
    if 'created_by' = any (ch) then return fixed; end if;
    if ch = array['status'] and coalesce(o ->> 'assignee_id', '') = me then return null; end if;
    if not (coalesce(o ->> 'created_by', '') = me or sys or private.mg_is_pm_of(me, o ->> 'project_id') or private.mg_has_tag(me, 'HEAD')) then return not_yours; end if;
    return case when ok and 'assignee_id' = any (ch) and n ->> 'assignee_id' is distinct from me then 'You can give tasks only to yourself.' end;

  elsif p_tbl = 'daily_reports' then
    if p_op = 'INSERT' then return case when n ->> 'author_id' is distinct from me then own_name when st is distinct from 'Submitted' or coalesce(n ->> 'reviewed_by', '') <> '' then fixed end; end if;
    if 'author_id' = any (ch) then return fixed; end if;
    if st = 'Reviewed' and was = 'Submitted' then
      if not ch <@ array['status', 'reviewed_by'] then return fixed; end if;
      if n ->> 'reviewed_by' is distinct from me then return own_name; end if;
      if n ->> 'kind' = 'Design' then
        ok := private.mg_has_tag(me, 'HEAD') and private.mg_in_group(me, 'DESIGN') or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(n -> 'entries') = 'array' then n -> 'entries' else '[]' end) x where private.mg_is_pm_of(me, x ->> 'project_id'));
      else ok := private.mg_has_tag(me, 'SITEMGR') or private.mg_is_pm_of(me, pid); end if;
      return case when ok or qs or sys then null else not_yours end;
    end if;
    if n ->> 'kind' = 'Design' or not (coalesce(o ->> 'author_id', '') = me or md or qs) then return 'Only the person who sent this report, QS or the MD can edit it.'; end if;
    if 'reviewed_by' = any (ch) and coalesce(n ->> 'reviewed_by', '') <> '' or ('status' = any (ch) and st is distinct from 'Submitted') then return fixed; end if;
    return case when n ->> 'edited_by' = me and 'edited_at' = any (ch) then null else own_name end;

  elsif p_tbl = 'inspections' then
    if p_op = 'INSERT' then
      if n ->> 'inspector_id' is distinct from me then return own_name; end if; if n ->> 'result' is distinct from 'Open' then return fixed; end if;
      return case when private.rg_raise_ok(me) then null else 'Only QA/QC, a Project Manager, QS or the MD can do this.' end;
    end if;
    if o ->> 'result' is distinct from 'Open' or n ->> 'result' not in ('Passed', 'Failed') or not ch <@ array['result', 'result_note', 'result_evidence', 'checked_at'] then return fixed; end if;
    return case when private.rg_close_ok(me, pid) then null else 'Only the QA/QC inspector, the Project Manager of this project or the MD can do this.' end;

  elsif p_tbl = 'defects' then
    if p_op = 'INSERT' then
      if n ->> 'raised_by' is distinct from me then return own_name; end if; if st is distinct from 'Open' then return fixed; end if;
      return case when private.rg_raise_ok(me) or (private.rg_level(me, 'handover') >= 3 and private.rg_scope(me, pid)) then null else 'Only QA/QC, a Project Manager, QS or the MD can do this.' end;
    end if;
    if was = 'Open' and st = 'Fixed' then
      if not ch <@ array['status', 'correction', 'close_evidence', 'fixed_by', 'fixed_at'] then return fixed; end if; if n ->> 'fixed_by' is distinct from me then return own_name; end if;
      return case when coalesce(o ->> 'assigned_to', '') = me or private.rg_level(me, 'qaqc') >= 3 or private.mg_is_pm_of(me, pid) then null else not_yours end;
    end if;
    if was = 'Fixed' and st in ('Closed', 'Open') then
      if not ch <@ array['status', 'verify_note', 'closed_by', 'closed_at'] then return fixed; end if; if st = 'Closed' and n ->> 'closed_by' is distinct from me then return own_name; end if;
      return case when private.rg_close_ok(me, pid) then null else 'Only the QA/QC inspector, the Project Manager of this project or the MD can do this.' end;
    end if;
    return stale;

  elsif p_tbl = 'safety' then
    if p_op = 'INSERT' then return case when n ->> 'reported_by' is distinct from me then own_name when private.rg_level(me, 'safety') < 3 then not_yours when n ->> 'rec_type' in ('Near miss', 'Incident') and st is distinct from 'Open' then 'A near miss or an incident starts open.' end; end if;
    if was is distinct from 'Open' or st is distinct from 'Closed' or not ch <@ array['status', 'correction', 'preventive', 'lessons', 'close_evidence', 'closed_by', 'closed_at'] then return fixed; end if;
    if n ->> 'closed_by' is distinct from me then return own_name; end if; pm := private.mg_is_pm_of(me, pid);
    return case when (private.rg_level(me, 'safety') >= 4 or private.mg_has_tag(me, 'SITEMGR') or (private.mg_in_group(me, 'SITE') and private.rg_scope(me, pid)) or pm) and not (private.mg_is_pm_role(me) and not pm and not sys) then null else not_yours end;

  elsif p_tbl in ('tests', 'handover_items', 'warranties') then
    return case when private.rg_level(me, 'handover') >= 3 and private.rg_scope(me, pid) and private.rg_scope(me, coalesce(o ->> 'project_id', pid)) then null else 'You cannot change this record.' end;

  elsif p_tbl = 'weekly_reports' then
    pm := private.mg_is_pm_of(me, pid);
    ok := sys or qs or pm or (private.mg_in_group(me, 'SITE') and (private.mg_has_tag(me, 'SITEMGR') or exists (select 1 from public.project_members where project_id = pid and staff_id = me)));
    if not ok then return not_yours; end if;
    if p_op = 'INSERT' then return case when coalesce(n ->> 'md_reviewed_by', '') <> '' or coalesce(n ->> 'removed_at', '') <> '' then fixed end; end if;
    if 'project_id' = any (ch) or coalesce(o ->> 'removed_at', '') <> '' then return fixed; end if;
    if ch && array['md_reviewed_by', 'md_reviewed_at'] and coalesce(n ->> 'md_reviewed_by', '') <> '' then return case when md and n ->> 'md_reviewed_by' = me then null else 'Only the MD can do this.' end; end if;
    if was = 'Sent to client' and 'status' = any (ch) then return 'This report was already sent to the client.'; end if;
    if 'removed_at' = any (ch) then return case when not md and was = 'Sent to client' then 'Only the MD can remove a report that was sent to the client.' when n ->> 'removed_by' is distinct from me then own_name end; end if;
    return null;

  elsif p_tbl = 'projects' then
    if p_op = 'INSERT' then return null; end if;   -- update-v140.sql
    pid := o ->> 'id'; pm := private.mg_is_pm_of(me, pid);
    if ch && array['removed_at', 'removed_by', 'removed_note', 'package_ref'] or coalesce(o ->> 'removed_at', '') <> '' then return fixed; end if;
    if ch && array['archived_on', 'archived_by'] then
      if not ch <@ array['archived_on', 'archived_by'] or (coalesce(n ->> 'archived_on', '') <> '' and was is distinct from 'Completed') then return fixed; end if;
      return case when sys or pm then null else not_pm end;
    end if;
    if 'progress' = any (ch) and not private.mg_num(n, 'progress') between 0 and 100 or 'scopes' = any (ch) and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(n -> 'scopes') = 'array' then n -> 'scopes' else '[]' end) x where not private.mg_num(x, 'progress') between 0 and 100) then return 'Progress is between 0 and 100%.'; end if;
    if ch <@ array['scopes', 'progress'] then
      -- the list of trades and their weights: only the PM, QS and the MD
      if 'scopes' = any (ch) and not (sys or pm or qs) and exists (
        select 1 from (select x ->> 'scope' s, x ->> 'weight' w from jsonb_array_elements(case when jsonb_typeof(o -> 'scopes') = 'array' then o -> 'scopes' else '[]' end) x) a
          full join (select x ->> 'scope' s, x ->> 'weight' w from jsonb_array_elements(case when jsonb_typeof(n -> 'scopes') = 'array' then n -> 'scopes' else '[]' end) x) b on a.s = b.s
        where a.s is null or b.s is null or coalesce(abs(nullif(a.w, '')::numeric - nullif(b.w, '')::numeric) > 0.06, nullif(a.w, '') is distinct from nullif(b.w, ''))) then return 'Only the Project Manager, QS or the MD can change the trades and their weights.'; end if;
      return case when sys or pm or qs or (private.mg_in_group(me, 'SITE') and (private.mg_has_tag(me, 'SITEMGR') or exists (select 1 from public.project_members where project_id = pid and staff_id = me))) then null else not_yours end;
    end if;
    if ch <@ array['handover_date', 'dlp_months'] then return case when sys or pm then null else not_pm end; end if;
    return case when sys or pm or qs then null else not_pm end;
  end if;
  return null;
end $$;
create or replace function private.rg_raise_ok(p_staff text) returns boolean language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce((select private.mg_words(groups) && array['EXEC', 'PM', 'QS'] from public.staff where id = p_staff), false) or private.mg_has_tag(p_staff, 'QAQC') or private.rg_level(p_staff, 'qaqc') >= 5
$$;
create or replace function private.rg_close_ok(p_staff text, p_project text) returns boolean language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select private.mg_has_tag(p_staff, 'QAQC') or private.mg_has_tag(p_staff, 'MD') or private.mg_is_pm_of(p_staff, p_project)
$$;

-- ---------- alerts: always in your own name (only a reminder by QS carries the MD's name); you can only mark your own as read ----------
create or replace function private.rg_note_why(n public.notifications, me text) returns text
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if me is null then return 'Please sign in again.'; end if;
    if n.actor_id is distinct from me and not (n.tbl = 'daily_reports' and n.kind = 'reminder' and private.mg_in_group(me, 'QS') and n.actor_id = private.mg_the_md()
      and n.title ~ '^Please send your (daily work \(design report\)|(Morning|End of day) report)$' and n.body = 'Reminder from ' || (select name from public.staff where id = n.actor_id)) then return 'An alert is always sent in your own name.'; end if;
    if (n.tbl = 'announcements' or n.kind = 'announcement') and not (private.mg_is_sys(me) or private.mg_has_tag(me, 'BACKUPADMIN') or private.mg_has_tag(me, 'HR')) then return 'Only the System Admin, HR or the MD can send announcements.'; end if;
    return null;
end $$;

-- the same person, table and reason is written at most once a minute, so the list stays short
create or replace function private.rg_note(me text, p_tbl text, p_op text, p_id text, p_why text, p_ch text[]) returns void language plpgsql security definer set search_path = pg_catalog, private, pg_temp as $$
begin
  insert into private.guard_log (staff_id, tbl, op, record_id, why, changed) select me, p_tbl, p_op, p_id, p_why, p_ch
  where not exists (select 1 from private.guard_log g where g.at > now() - interval '1 minute' and g.staff_id is not distinct from me and g.tbl = p_tbl and g.op = p_op and g.why = p_why);
exception when others then null;   -- watching never stops a save
end $$;
create or replace function private.rg_guard() returns trigger language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare mode text; me text; o jsonb; n jsonb; why text; ch text[];
begin
  select value into mode from private.settings where key = 'records_guard';
  if coalesce(mode, 'off') in ('watch', 'on') then
    me := public.gid_req_staff();
    begin
      -- one after the other for the same item in the same store, so that two people cannot take the last pieces at the same moment
      if tg_table_name = 'stock_moves' and tg_op = 'INSERT' then perform pg_advisory_xact_lock(hashtext('gid_stock'), hashtext((to_jsonb(new) ->> 'item_id') || ' ' || (to_jsonb(new) ->> 'store_id'))); end if;
      if tg_table_name = 'notifications' then why := private.rg_note_why(new, me);
      else o := case when tg_op <> 'INSERT' then to_jsonb(old) end; n := case when tg_op <> 'DELETE' then to_jsonb(new) end; why := private.rg_why(tg_table_name, tg_op, o, n, me);
        if why is not null and tg_op = 'UPDATE' then ch := private.mg_changed(o, n); end if; end if;
    exception when others then if mode = 'on' then raise; end if; why := 'check failed: ' || sqlerrm; end;
    if why is not null then
      if mode = 'on' then raise exception '%', why using errcode = '42501'; end if;
      perform private.rg_note(me, tg_table_name, tg_op, case when tg_op = 'DELETE' then old.id else new.id end, why, ch);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if; return new;
end $$;

-- alerts that change: one look at the whole save, so "Mark all as read" stays quick
create or replace function private.rg_note_change() returns trigger language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp set enable_nestloop = off as $$
declare mode text; me text; ann boolean; why text; rid text;
begin
  select value into mode from private.settings where key = 'records_guard';
  if coalesce(mode, 'off') not in ('watch', 'on') then return null; end if;
  me := public.gid_req_staff();
  begin
  ann := private.mg_is_sys(me) or private.mg_has_tag(me, 'BACKUPADMIN') or private.mg_has_tag(me, 'HR');
  select n.id, case when me is null then 'Please sign in again.' when n.to_id is distinct from me then 'This alert belongs to someone else.' else 'An alert cannot be changed.' end into rid, why
    from new_rows n join old_rows o on o.id = n.id
    where not (ann and o.tbl = 'announcements' and (to_jsonb(n) - array['title', 'title_km', 'body', 'read']) = (to_jsonb(o) - array['title', 'title_km', 'body', 'read']))
      and (me is null or n.to_id is distinct from me or o.to_id is distinct from me or (to_jsonb(n) - 'read') is distinct from (to_jsonb(o) - 'read')) limit 1;
  if why is null and (select count(*) from new_rows) = (select count(*) from new_rows n join old_rows o on o.id = n.id) then return null; end if;
  why := coalesce(why, 'An alert cannot be changed.');
  exception when others then if mode = 'on' then raise; end if; why := 'check failed: ' || sqlerrm; end;
  if mode = 'on' then raise exception '%', why using errcode = '42501'; end if;
  perform private.rg_note(me, 'notifications', 'UPDATE', rid, why, null);
  return null;
end $$;

-- The name starts with "n": after the price rules (a_...), the number check (gid_number) and the money rules (m_...)
do $$ declare t text; begin
  foreach t in array array['documents', 'transmittals', 'stock_moves', 'stock_items', 'stores', 'suppliers', 'subcontractors', 'holidays', 'announcements', 'work_status', 'tasks', 'daily_reports', 'inspections', 'defects', 'safety', 'tests', 'handover_items', 'warranties', 'weekly_reports', 'projects', 'notifications'] loop
    execute format('drop trigger if exists n_records_guard on public.%I', t);
    execute format('create trigger n_records_guard before insert%s on public.%I for each row when (current_user in (''anon'', ''authenticated'')) execute function private.rg_guard()', case t when 'holidays' then ' or update or delete' when 'notifications' then '' else ' or update' end, t);
  end loop;
end $$;
drop trigger if exists n_records_guard_change on public.notifications;
create trigger n_records_guard_change after update on public.notifications referencing old table as old_rows new table as new_rows
  for each statement when (current_user in ('anon', 'authenticated')) execute function private.rg_note_change();
do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'private' and p.proname like 'rg\_%' loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
  end loop;
end $$;
reset lock_timeout;
