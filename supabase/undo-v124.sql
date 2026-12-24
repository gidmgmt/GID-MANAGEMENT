-- GID Management System - takes away the price block of update-v124.sql. Everyone signed in can read the tables again.
-- To only switch the block off, use Settings → Permissions instead. No data is changed. The v124 app works with and without the update.
do $$ declare t text; begin
  foreach t in array array['projects', 'requests', 'purchase_orders', 'variations', 'stock_items', 'site_visits', 'plan_versions', 'sub_contracts', 'sub_payments', 'cost_lines', 'claims', 'invoices', 'monthly_costs'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('drop trigger if exists a_price_keep on public.%I', t);
  end loop;
end $$;
drop trigger if exists a_price_alert on public.notifications;
drop policy if exists "price log read" on public.audit_log;
drop policy if exists "price alerts read" on public.notifications;
drop function if exists public.gid_price_rows(text, text[], int);
drop function if exists public.gid_price_blocked();
drop function if exists private.price_alert();
drop function if exists private.price_keep();
drop function if exists private.price_history(jsonb, jsonb);
drop function if exists private.price_mask(text, jsonb, text);
drop function if exists private.price_text(text);
drop function if exists private.price_blocked(text);
drop function if exists private.price_block_on();
-- "off" stays on record, so the app shows prices again
update public.app_settings set value = '{"on": false}'::jsonb, updated_at = now() where key = 'price_block';
notify pgrst, 'reload schema';
