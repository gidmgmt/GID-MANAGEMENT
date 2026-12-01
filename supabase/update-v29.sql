-- GID Management System - update for version 29. Safe to run twice; keeps all data.
-- 1. Project costs: every request, PO and bill carries a cost line; bills are linked to the supplier or subcontractor;
--    QS can add an expense (amount + note) that goes to Finance as a bill; the budget is one total shared by percentage.
-- 2. The Site Manager role becomes a Senior Site Engineer (sees only his own projects, like the site engineers).
--    Whether PMs see all projects or only their own is a switch in Settings (app_settings key "pm_scope").

alter table public.requests add column if not exists cost_category text;
alter table public.requests add column if not exists pay_to text;
alter table public.purchase_orders add column if not exists cost_category text;
alter table public.invoices add column if not exists cost_category text;
alter table public.invoices add column if not exists supplier_id text;
alter table public.invoices add column if not exists sub_id text;
alter table public.invoices add column if not exists note text;
alter table public.invoices add column if not exists created_by text;
alter table public.projects add column if not exists budget_split jsonb;

-- Fill the links on bills that already exist (nothing is removed)
update public.invoices i set supplier_id = po.supplier_id
  from public.purchase_orders po where i.source_type = 'po' and i.source_id = po.id and coalesce(i.supplier_id, '') = '';
update public.invoices i set sub_id = k.sub_id
  from public.sub_payments x join public.sub_contracts k on k.id = x.contract_id
  where i.source_type = 'sub_payment' and i.source_id = x.id and coalesce(i.sub_id, '') = '';
update public.invoices i set sub_id = k.sub_id
  from public.sub_contracts k where i.source_type = 'retention' and i.source_id = k.id and coalesce(i.sub_id, '') = '';
update public.invoices set cost_category = 'Subcontractors'
  where source_type in ('sub_payment', 'retention') and cost_category is null;

-- Eng Phea: Site Manager -> Senior Site Engineer (only if still marked as Site Manager)
update public.staff set title = 'Senior Site Engineer',
  tags = btrim(regexp_replace(coalesce(tags, ''), '(^|,|\s)SITEMGR(?=$|,|\s)', '', 'g'), ', ')
where tags ilike '%SITEMGR%';

notify pgrst, 'reload schema';
