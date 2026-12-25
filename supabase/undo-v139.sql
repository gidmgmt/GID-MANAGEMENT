-- Undo of version 139: the same tables as before get the delete right back.
alter default privileges in schema public grant delete, truncate, references, trigger on tables to anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['announcements', 'app_settings', 'audit_log', 'claims', 'cost_lines', 'daily_reports', 'defects', 'device_sessions', 'documents', 'events', 'handover_items', 'holidays',
    'inspections', 'invoices', 'monthly_costs', 'notifications', 'project_members', 'projects', 'purchase_orders', 'requests', 'safety', 'site_visits', 'staff', 'stock_items', 'stock_moves', 'stores',
    'sub_contracts', 'sub_payments', 'subcontractors', 'suppliers', 'tasks', 'tests', 'variations', 'warranties'] loop
    execute format('grant delete on public.%I to anon, authenticated', t);
  end loop;
end $$;
