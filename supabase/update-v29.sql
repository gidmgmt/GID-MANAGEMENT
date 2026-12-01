-- GID Management System - update for version 29. Safe to run twice; keeps all data.
-- 1. Project costs: the budget is the project's BOQ sections (cost_lines: category = section, budget = cost amount),
--    set and updated by QS or the MD. Every request, PO, subcontract and bill is booked to a section (cost_category /
--    boq_section); bills are linked to the supplier or subcontractor; QS can add an expense that goes to Finance as a bill.
-- 2. The Site Manager role becomes a Senior Site Engineer (sees only his own projects, like the site engineers).
--    Whether PMs see all projects or only their own is a switch in Settings (app_settings key "pm_scope").
-- 3. Numbers never repeat (see below). 4. Photos and PDFs can go to the owner's OneDrive (see below).

alter table public.requests add column if not exists cost_category text;
alter table public.requests add column if not exists pay_to text;
alter table public.sub_contracts add column if not exists boq_section text;
alter table public.purchase_orders add column if not exists cost_category text;
alter table public.invoices add column if not exists cost_category text;
alter table public.invoices add column if not exists supplier_id text;
alter table public.invoices add column if not exists sub_id text;
alter table public.invoices add column if not exists note text;
alter table public.invoices add column if not exists created_by text;

-- Fill the links on bills that already exist (nothing is removed)
update public.invoices i set supplier_id = po.supplier_id
  from public.purchase_orders po where i.source_type = 'po' and i.source_id = po.id and coalesce(i.supplier_id, '') = '';
update public.invoices i set sub_id = k.sub_id
  from public.sub_payments x join public.sub_contracts k on k.id = x.contract_id
  where i.source_type = 'sub_payment' and i.source_id = x.id and coalesce(i.sub_id, '') = '';
update public.invoices i set sub_id = k.sub_id
  from public.sub_contracts k where i.source_type = 'retention' and i.source_id = k.id and coalesce(i.sub_id, '') = '';

-- Eng Phea: Site Manager -> Senior Site Engineer (only if still marked as Site Manager)
update public.staff set title = 'Senior Site Engineer',
  tags = btrim(regexp_replace(coalesce(tags, ''), '(^|,|\s)SITEMGR(?=$|,|\s)', '', 'g'), ', ')
where tags ilike '%SITEMGR%';

-- 3. Numbers never repeat. The app proposes the next number (REQ-0001, PO-0001, AP-0001, AR-0001, EV-0001, VO-…, TC-…,
--    GID-<NAME>-001). When saving, the database checks it: if someone else took that number a moment earlier, it gives
--    the next free one. Project codes count across all projects (GID-ORCHID-001, GID-RIVER-002…).
create or replace function private.gid_number() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare col text := TG_ARGV[0]; val text; pre text; digits text; num int; mx int; taken boolean; tbl text := format('%I.%I', TG_TABLE_SCHEMA, TG_TABLE_NAME);
begin
  val := to_jsonb(NEW) ->> col;
  if val is null or val !~ '\d+$' then return NEW; end if;
  pre := substring(val from '^(.*?)\d+$'); digits := substring(val from '(\d+)$');
  perform pg_advisory_xact_lock(hashtext(tbl || ':' || col));
  if TG_TABLE_NAME = 'projects' and val like 'GID-%' then
    -- the number after the name runs across all GID project codes
    num := digits::int;
    select exists(select 1 from public.projects where id <> NEW.id and code like 'GID-%' and substring(code from '-(\d+)$')::int = num) into taken;
    if taken then
      select coalesce(max(substring(code from '-(\d+)$')::int), 0) + 1 into mx from public.projects where code ~ '^GID-.+-\d+$';
      NEW := jsonb_populate_record(NEW, jsonb_build_object(col, pre || lpad(mx::text, greatest(length(digits), 3), '0')));
    end if;
    return NEW;
  end if;
  execute format('select exists(select 1 from %s where %I = $1 and id <> $2)', tbl, col) into taken using val, NEW.id;
  if taken then
    execute format('select coalesce(max(substring(%I from ''(\d+)$'')::int), 0) + 1 from %s where left(%I, $1) = $2 and %I ~ ''\d+$''', col, tbl, col, col)
      into mx using length(pre), pre;
    NEW := jsonb_populate_record(NEW, jsonb_build_object(col, pre || lpad(mx::text, length(digits), '0')));
  end if;
  return NEW;
end $$;
revoke all on function private.gid_number() from public, anon, authenticated;

drop trigger if exists gid_number on public.requests;        create trigger gid_number before insert on public.requests        for each row execute function private.gid_number('ref_no');
drop trigger if exists gid_number on public.purchase_orders; create trigger gid_number before insert on public.purchase_orders for each row execute function private.gid_number('po_no');
drop trigger if exists gid_number on public.invoices;        create trigger gid_number before insert on public.invoices        for each row execute function private.gid_number('inv_no');
drop trigger if exists gid_number on public.events;          create trigger gid_number before insert on public.events          for each row execute function private.gid_number('no');
drop trigger if exists gid_number on public.variations;      create trigger gid_number before insert on public.variations      for each row execute function private.gid_number('vo_no');
drop trigger if exists gid_number on public.tests;           create trigger gid_number before insert on public.tests           for each row execute function private.gid_number('test_no');
drop trigger if exists gid_number on public.projects;        create trigger gid_number before insert on public.projects        for each row execute function private.gid_number('code');

-- last guard: the same number can never be stored twice
create unique index if not exists requests_ref_no_uq on public.requests (ref_no) where ref_no is not null;
create unique index if not exists purchase_orders_po_no_uq on public.purchase_orders (po_no) where po_no is not null;
create unique index if not exists invoices_inv_no_uq on public.invoices (inv_no) where inv_no is not null;
create unique index if not exists events_no_uq on public.events (no) where no is not null;
create unique index if not exists variations_vo_no_uq on public.variations (vo_no) where vo_no is not null;
create unique index if not exists tests_test_no_uq on public.tests (test_no) where test_no is not null;
create unique index if not exists projects_code_uq on public.projects (code) where code is not null;

-- 4. Files on the owner's OneDrive: the Edge Function "gid-files" (supabase/functions/gid-files) uses these three
--    functions with the service role only. Browsers (anon / authenticated) can never call them.
create or replace function public.gid_files_check(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare acc uuid; st text;
begin
  acc := private.session_account(p_token);
  if acc is null then return null; end if;
  select a.staff_id into st from private.accounts a join public.staff s on s.id = a.staff_id
  where a.id = acc and a.status = 'active' and s.left_on is null;
  if st is null then return null; end if;
  return jsonb_build_object('staff', st, 'admin', private.is_admin_staff(st));
end $$;
create or replace function public.gid_files_get(p_key text) returns text
language sql stable security definer set search_path = public, private as $$
  select value from private.settings where key = p_key and p_key in ('onedrive_refresh', 'onedrive_state')
$$;
create or replace function public.gid_files_set(p_key text, p_value text) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  if p_key not in ('onedrive_refresh', 'onedrive_state') then raise exception 'not allowed'; end if;
  insert into private.settings(key, value) values (p_key, coalesce(p_value, '')) on conflict (key) do update set value = excluded.value;
end $$;
revoke all on function public.gid_files_check(text) from public, anon, authenticated;
revoke all on function public.gid_files_get(text) from public, anon, authenticated;
revoke all on function public.gid_files_set(text, text) from public, anon, authenticated;
grant execute on function public.gid_files_check(text) to service_role;
grant execute on function public.gid_files_get(text) to service_role;
grant execute on function public.gid_files_set(text, text) to service_role;

-- 5. Staff list from the 2026 company profile (decided by Jack, 2 Dec 2026). Each change applies only if the old value is
--    still there, so running this twice, or after HR edited someone, changes nothing more. Nobody is deleted.
update public.staff set title = 'Senior Project Manager' where id = 's02' and title = 'Project Manager';
update public.staff set name = 'Chev Thuna' where id = 's09' and name = 'Chiev Thuna';
update public.staff set name = 'Chom Vathanak' where id = 's11' and name = 'Chomreon Vathanak';
update public.staff set name = 'Yim Chamroen' where id = 's13' and name = 'Yim Chomroen';
update public.staff set name = 'Vay Thona' where id = 's16' and name = 'Vay Thuna';
update public.staff set title = 'Architect' where id = 's20' and title = 'Designer';
update public.staff set name = 'Mach Sophanith' where id = 's22' and name = 'Mach Sophannith';
update public.staff set title = 'Architect Designer' where id = 's23' and title = 'Designer';
update public.staff set title = 'Designer' where id in ('s26', 's27') and title = 'Intern';
update public.staff set name = 'Kontho Sochivo' where id = 's29' and name = 'So Chivo';
update public.staff set name = 'Kry Meng Long' where id = 's30' and name = 'Kry Menglong';
update public.staff set name = 'Sou Sorphea' where id = 's36' and name = 'Sou Sophea';
update public.staff set name = 'Park Vuthy' where id = 's39' and name = 'Park Vuthea';
update public.staff set name = 'Bo Bun Heng', title = 'Ass. Admin | Delivery' where id = 's40' and name = 'Bo Bunheng';
-- no longer in the company profile: marked as left (history kept; any sign-in account is switched off by the v24 trigger)
update public.staff set left_on = date '2026-12-01' where id = 's25' and name = 'Tep Remy' and left_on is null;
update public.staff set left_on = date '2026-12-01' where id = 's37' and name = 'Moeng Sopheakneath' and left_on is null;
-- joined (the cleaner gets no group, so no access to any module)
insert into public.staff (id, name, title, groups, tags, staff_no) values
  ('s41', 'Pos Danith', 'Ass. Accountant', 'FIN', '', 'GID-041'),
  ('s42', 'Phan Chin', 'Ass. Procurement', 'ADMIN', '', 'GID-042'),
  ('s43', 'Lim Phala', 'Cleaner', '', '', 'GID-043'),
  ('s44', 'Chhon Chhour', 'Structural Design', 'ENG', '', 'GID-044'),
  ('s45', 'Na Panhapich', 'Internship Site Engineer', 'SITE', '', 'GID-045')
on conflict (id) do nothing;

notify pgrst, 'reload schema';
