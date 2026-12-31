-- GID Management System - DEMO database
-- Paste this whole file into Supabase: SQL Editor > New query > Run.
-- It is safe to run again: it drops and recreates the demo tables.
--
-- DEMO ONLY: the access rules at the bottom let anyone who has the app link read and change the data.
-- Use fake data only. The live Phase 1 system will use real staff logins and strict per-role rules.

drop table if exists public.announcements cascade;
drop table if exists public.push_subscriptions cascade;
drop table if exists public.staff_presence cascade;
drop table if exists public.chat_reactions cascade;
drop table if exists public.chat_messages cascade;
drop table if exists public.chat_members cascade;
drop table if exists public.chat_rooms cascade;
drop table if exists public.progress_snapshots cascade;
drop table if exists public.plan_versions cascade;
drop table if exists public.medal_awards cascade;
drop table if exists public.weekly_reports cascade;
drop table if exists public.bid_charts cascade;
drop table if exists public.site_assessments cascade;
drop table if exists public.work_status cascade;
drop table if exists public.holidays cascade;
drop table if exists public.events cascade;
drop table if exists public.notifications cascade;
drop table if exists public.warranties cascade;
drop table if exists public.handover_items cascade;
drop table if exists public.tests cascade;
drop table if exists public.sub_payments cascade;
drop table if exists public.sub_contracts cascade;
drop table if exists public.subcontractors cascade;
drop table if exists public.variations cascade;
drop table if exists public.mob_plans cascade;
drop table if exists public.site_forms cascade;
drop table if exists public.site_visits cascade;
drop table if exists public.app_settings cascade;
drop table if exists public.monthly_costs cascade;
drop table if exists public.stock_moves cascade;
drop table if exists public.stock_items cascade;
drop table if exists public.stores cascade;
drop table if exists public.audit_log cascade;
drop table if exists public.safety cascade;
drop table if exists public.defects cascade;
drop table if exists public.inspections cascade;
drop table if exists public.invoices cascade;
drop table if exists public.claims cascade;
drop table if exists public.cost_lines cascade;
drop table if exists public.transmittals cascade;
drop table if exists public.documents cascade;
drop table if exists public.purchase_orders cascade;
drop table if exists public.suppliers cascade;
drop table if exists public.requests cascade;
drop table if exists public.daily_reports cascade;
drop table if exists public.tasks cascade;
drop table if exists public.project_members cascade;
drop table if exists public.projects cascade;
drop table if exists public.staff cascade;

create table public.staff (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  name text,
  title text,
  groups text,
  tags text,
  phone text,
  email text,
  telegram_chat_id text,
  short_name text,
  telegram_user text,
  start_date date,
  desk text,
  photo text,
  left_on date,
  staff_no text,
  name_km text
);

create table public.projects (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  code text,
  name text,
  client text,
  location text,
  pm_id text,
  status text,
  start_date date,
  end_date date,
  contract_value numeric,
  budget numeric,
  progress numeric,
  lat numeric,
  lng numeric,
  scopes jsonb,
  handover_date date,
  dlp_months int,
  archived_on date,
  archived_by text,
  removed_at timestamptz,
  removed_by text,
  removed_note text,
  package_ref text,
  eot_days int
);

create table public.project_members (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  staff_id text,
  role text
);

create table public.tasks (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  project_name text,
  title text,
  assignee_id text,
  due_date date,
  status text,
  priority text,
  created_by text
);

create table public.daily_reports (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  report_date date,
  author_id text,
  weather text,
  manpower int,
  work_done text,
  issues text,
  photo text,
  status text,
  reviewed_by text,
  kind text,
  photos jsonb,
  entries jsonb,
  session text,
  plan text,
  trades jsonb,
  captions jsonb,
  ot_start text,
  ot_end text,
  safety_note text,
  submitted_at timestamptz,
  lat numeric,
  lng numeric,
  loc_acc numeric,
  distance_m numeric,
  loc_status text,
  loc_note text,
  late boolean,
  late_minutes int,
  edited_at timestamptz,
  edited_by text,
  design_meta jsonb,
  project_name text
);

create table public.requests (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  ref_no text,
  type text,
  project_id text,
  requester_id text,
  title text,
  details text,
  amount numeric,
  leave_days numeric,
  needed_by date,
  status text,
  step_index int,
  steps jsonb,
  history jsonb,
  items jsonb,
  cost_category text,
  pay_to text,
  proc_status text,
  photos jsonb,
  received_note text,
  received_photos jsonb,
  received_by text,
  received_at timestamptz,
  md_amount numeric
);

create table public.suppliers (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  name text,
  trade text,
  contact text,
  phone text
);

create table public.purchase_orders (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  po_no text,
  request_id text,
  project_id text,
  supplier_id text,
  description text,
  amount numeric,
  status text,
  delivered_note text,
  delivered_photo text,
  delivered_by text,
  delivered_at timestamptz,
  split_flag boolean,
  items jsonb,
  cost_category text,
  delivered_photos jsonb
);

create table public.documents (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  doc_no text,
  title text,
  discipline text,
  doc_type text,
  revision int,
  status text,
  owner_id text,
  due_date date,
  notes text,
  file_url text,
  file_name text,
  progress numeric,
  sent_at date,
  sent_by text,
  client_status text,
  client_date date,
  client_comment text,
  client_file text,
  client_by text,
  revise_reason text,
  transmittal_no text,
  reminded_at date
);

create table public.transmittals (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  no text,
  sent_on date,
  to_name text,
  purpose text,
  doc_ids jsonb,
  note text,
  created_by text,
  attn text,
  subject text,
  body text,
  lines jsonb,
  edited_at timestamptz,
  edited_by text,
  removed_at timestamptz,
  removed_by text,
  removed_reason text
);

create table public.cost_lines (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  category text,
  budget numeric,
  actual numeric
);

create table public.claims (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  ipc_no int,
  period text,
  claimed numeric,
  certified numeric,
  status text,
  history jsonb,
  claim_type text,
  milestone text,
  pct numeric
);

create table public.invoices (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  inv_no text,
  direction text,
  project_id text,
  party text,
  source_type text,
  source_id text,
  amount numeric,
  due_date date,
  status text,
  paid_at timestamptz,
  cost_category text,
  supplier_id text,
  sub_id text,
  note text,
  created_by text
);

create table public.inspections (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  title text,
  area text,
  discipline text,
  inspector_id text,
  insp_date date,
  result text,
  notes text,
  evidence jsonb,
  result_evidence jsonb,
  result_note text,
  checked_at timestamptz
);

create table public.defects (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  location text,
  description text,
  assigned_to text,
  due_date date,
  status text,
  photo text,
  raised_by text,
  discipline text,
  priority text,
  evidence jsonb,
  close_evidence jsonb,
  correction text,
  fixed_by text,
  fixed_at timestamptz,
  closed_by text,
  closed_at timestamptz,
  verify_note text,
  inspection_id text
);

create table public.safety (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  rec_type text,
  rec_date date,
  description text,
  severity text,
  reported_by text,
  status text,
  action text,
  area text,
  evidence jsonb,
  close_evidence jsonb,
  closed_by text,
  closed_at timestamptz,
  correction text,
  injury text,
  people_involved text,
  likelihood int,
  consequence int,
  root_cause text,
  preventive text,
  lessons text
);

create table public.audit_log (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  at timestamptz,
  actor_id text,
  action text,
  tbl text,
  record_id text,
  summary text
);

create table public.stores (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  name text,
  store_type text,
  project_id text,
  location text
);

create table public.stock_items (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  code text,
  name text,
  category text,
  unit text,
  min_qty numeric,
  unit_cost numeric
);

create table public.stock_moves (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  move_date date,
  item_id text,
  store_id text,
  to_store_id text,
  qty numeric,
  move_type text,
  project_id text,
  ref text,
  by_id text,
  note text
);

create table public.monthly_costs (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  month text,
  spent numeric,
  billed numeric
);

create table public.app_settings (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  key text,
  value jsonb,
  updated_by text,
  updated_at timestamptz
);

create table public.site_visits (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  svr_no text,
  status text,
  client text,
  contact_name text,
  contact_phone text,
  contact_telegram text,
  address text,
  city text,
  lat numeric,
  lng numeric,
  loc_acc numeric,
  visit_date date,
  time_from text,
  time_to text,
  visited_by text,
  lead_source text,
  work_type text,
  requirements text,
  budget_min numeric,
  budget_max numeric,
  timeline text,
  scopes jsonb,
  conditions jsonb,
  constraints jsonb,
  plot_size text,
  floors text,
  floor_height text,
  floor_area text,
  risks text,
  opportunities text,
  photos jsonb,
  captions jsonb,
  decision text,
  est_value numeric,
  proposed_team text,
  actions jsonb,
  quote_due date,
  quote_value numeric,
  lost_reason text,
  project_id text,
  author_id text,
  approved_by text,
  approved_at timestamptz,
  deck jsonb
);

create table public.site_forms (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  form_type text,
  form_no text,
  project_id text,
  subject text,
  body text,
  discipline text,
  area text,
  ref_docs text,
  details jsonb,
  evidence jsonb,
  due_date date,
  status text,
  rev int,
  answer_code text,
  answer text,
  answered_by text,
  answered_on date,
  rounds jsonb,
  history jsonb,
  raised_by text,
  checked_by text,
  checked_at timestamptz,
  reminded_at date,
  closed_by text,
  closed_at timestamptz
);

create table public.mob_plans (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  plan_no text,
  project_id text,
  bid_name text,
  checker text,
  site_visit_id text,
  title text,
  base jsonb,
  plan jsonb,
  info jsonb,
  edit_n int,
  setup jsonb,
  due_date date,
  status text,
  rev int,
  answer_code text,
  answer text,
  rounds jsonb,
  history jsonb,
  raised_by text,
  checked_by text,
  checked_at timestamptz,
  reminded_at date
);

create table public.variations (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  vo_no text,
  project_id text,
  title text,
  reason text,
  asked_by text,
  asked_date date,
  time_days int,
  lines jsonb,
  markup_pct numeric,
  amount numeric,
  status text,
  evidence jsonb,
  client_evidence jsonb,
  client_ref text,
  claim_id text,
  raised_by text,
  history jsonb
);

create table public.subcontractors (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  name text,
  trade text,
  contact text,
  phone text,
  telegram text,
  patent boolean,
  vat boolean,
  insurance_until date,
  status text,
  notes text
);

create table public.sub_contracts (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  sub_id text,
  project_id text,
  scope text,
  boq_section text,
  contract_value numeric,
  retention_pct numeric,
  start_date date,
  end_date date,
  status text,
  ratings jsonb,
  retention_released boolean
);

create table public.sub_payments (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  contract_id text,
  pc_no text,
  period_to date,
  claimed numeric,
  certified numeric,
  retention_amt numeric,
  status text,
  note text,
  evidence jsonb,
  history jsonb,
  paid_at timestamptz
);

create table public.tests (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  test_no text,
  project_id text,
  system text,
  test_type text,
  location text,
  instrument text,
  instrument_sn text,
  calib_until date,
  limit_value numeric,
  rows jsonb,
  result text,
  tested_by text,
  witness text,
  test_date date,
  photos jsonb,
  defect_ids jsonb,
  note text
);

create table public.handover_items (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  category text,
  title text,
  status text,
  due_date date,
  evidence jsonb,
  note text,
  updated_by text
);

create table public.warranties (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  item text,
  supplier text,
  start_date date,
  end_date date,
  evidence jsonb,
  note text
);

create table public.notifications (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  to_id text,
  actor_id text,
  title text,
  body text,
  tbl text,
  record_id text,
  read boolean,
  at timestamptz,
  kind text,
  module text,
  ref text,
  project text,
  amount text,
  due text,
  title_km text,
  body_km text,
  silent boolean
);

create table public.events (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  no text,
  title text,
  type text,
  date date,
  start_time text,
  end_time text,
  all_day boolean,
  project_id text,
  location text,
  organiser_id text,
  attendees jsonb,
  notes text,
  minutes text,
  status text,
  link_module text,
  link_id text,
  created_by text,
  updated_at timestamptz
);

create table public.holidays (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  date date,
  name text,
  name_km text,
  year int
);

create table public.work_status (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  staff_id text,
  date date,
  status text,
  note text,
  updated_at timestamptz
);

create table public.site_assessments (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  sa_no text,
  status text,
  project_name text,
  project_type text,
  house_no text,
  house_type text,
  survey_date date,
  weather text,
  surveyed_by text,
  lat numeric,
  lng numeric,
  site_visit_id text,
  items jsonb,
  extra jsonb,
  signoff jsonb,
  levels jsonb,
  scopes jsonb,
  author_id text,
  checked_by text,
  checked_at timestamptz,
  removed_at timestamptz,
  removed_by text,
  removed_reason text
);

create table public.bid_charts (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  chart_no text,
  name text,
  client text,
  location text,
  site_visit_id text,
  md_id text,
  pm_id text,
  team jsonb,
  layout jsonb,
  phones jsonb,
  plan jsonb,
  author_id text,
  updated_by text,
  updated_at timestamptz,
  removed_at timestamptz,
  removed_by text,
  removed_reason text
);

create table public.weekly_reports (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  week_start date,
  week_no int,
  status text,
  summary text,
  works text,
  lookahead text,
  issues jsonb,
  packages jsonb,
  planned numeric,
  actual numeric,
  safety jsonb,
  photos jsonb,
  prepared_by text,
  prepared_at timestamptz,
  md_reviewed_by text,
  md_reviewed_at timestamptz,
  sent_at timestamptz,
  removed_at timestamptz,
  removed_by text,
  removed_reason text,
  slides jsonb
);

create table public.medal_awards (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  staff_id text,
  tier text,
  streak_start date,
  days int,
  awarded_on date,
  seen_at timestamptz
);

create table public.plan_versions (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  version int,
  reason text,
  packages jsonb,
  weekly jsonb,
  created_by text,
  removed_at timestamptz
);

create table public.progress_snapshots (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text,
  week_end date,
  packages jsonb,
  actual numeric,
  planned numeric,
  plan_version int,
  imported boolean,
  entered_by text,
  entered_at timestamptz,
  updated_by text,
  updated_at timestamptz,
  history jsonb
);

create table public.chat_rooms (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  kind text,
  project_id text,
  title text,
  direct_key text,
  created_by text,
  removed_at timestamptz
);

create table public.chat_members (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  room_id text,
  staff_id text,
  role text,
  joined_at timestamptz default now(),
  left_at timestamptz,
  last_read_at timestamptz,
  muted boolean default false
);

create table public.chat_messages (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  room_id text,
  sender_id text,
  kind text,
  body text,
  attachments jsonb default '[]'::jsonb,
  record jsonb,
  mentions jsonb default '[]'::jsonb,
  edited_at timestamptz,
  removed_at timestamptz,
  reply_to text
);

create table public.chat_reactions (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  room_id text,
  message_id text,
  staff_id text,
  emoji text,
  removed_at timestamptz
);

create table public.staff_presence (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  staff_id text,
  seen_at timestamptz
);

create table public.push_subscriptions (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  staff_id text,
  endpoint text,
  p256dh text,
  auth text,
  ua text,
  last_ok_at timestamptz,
  removed_at timestamptz
);

create table public.announcements (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  title text,
  message text,
  importance text,
  audience jsonb,
  recipients jsonb,
  sent_by text,
  sent_at timestamptz,
  pin_until date,
  status text,
  edited_at timestamptz,
  edited_by text
);

-- The USD 500 rule is also checked by the database, not only by the app:
-- a Material, Purchase or Payment request of USD 500 or more must include an MD approval step.
create or replace function public.check_md_step() returns trigger language plpgsql as $$
begin
  if new.type in ('Material','Purchase','Payment','Petty cash') and coalesce(new.amount,0) >= 500
     and not exists (select 1 from jsonb_array_elements(coalesce(new.steps,'[]'::jsonb)) s where s->>'role' = 'MD') then
    raise exception 'Requests of USD 500 or more need MD approval';
  end if;
  return new;
end $$;
create trigger requests_md_rule before insert or update on public.requests
  for each row execute function public.check_md_step();

-- Demo access rules (open). Replace before going live.
alter table public.staff enable row level security;
create policy "demo open access" on public.staff for all to anon, authenticated using (true) with check (true);
alter table public.projects enable row level security;
create policy "demo open access" on public.projects for all to anon, authenticated using (true) with check (true);
alter table public.project_members enable row level security;
create policy "demo open access" on public.project_members for all to anon, authenticated using (true) with check (true);
alter table public.tasks enable row level security;
create policy "demo open access" on public.tasks for all to anon, authenticated using (true) with check (true);
alter table public.daily_reports enable row level security;
create policy "demo open access" on public.daily_reports for all to anon, authenticated using (true) with check (true);
alter table public.requests enable row level security;
create policy "demo open access" on public.requests for all to anon, authenticated using (true) with check (true);
alter table public.suppliers enable row level security;
create policy "demo open access" on public.suppliers for all to anon, authenticated using (true) with check (true);
alter table public.purchase_orders enable row level security;
create policy "demo open access" on public.purchase_orders for all to anon, authenticated using (true) with check (true);
alter table public.documents enable row level security;
create policy "demo open access" on public.documents for all to anon, authenticated using (true) with check (true);
alter table public.transmittals enable row level security;
create policy "demo open access" on public.transmittals for all to anon, authenticated using (true) with check (true);
alter table public.cost_lines enable row level security;
create policy "demo open access" on public.cost_lines for all to anon, authenticated using (true) with check (true);
alter table public.claims enable row level security;
create policy "demo open access" on public.claims for all to anon, authenticated using (true) with check (true);
alter table public.invoices enable row level security;
create policy "demo open access" on public.invoices for all to anon, authenticated using (true) with check (true);
alter table public.inspections enable row level security;
create policy "demo open access" on public.inspections for all to anon, authenticated using (true) with check (true);
alter table public.defects enable row level security;
create policy "demo open access" on public.defects for all to anon, authenticated using (true) with check (true);
alter table public.safety enable row level security;
create policy "demo open access" on public.safety for all to anon, authenticated using (true) with check (true);
alter table public.audit_log enable row level security;
create policy "demo open access" on public.audit_log for all to anon, authenticated using (true) with check (true);
alter table public.stores enable row level security;
create policy "demo open access" on public.stores for all to anon, authenticated using (true) with check (true);
alter table public.stock_items enable row level security;
create policy "demo open access" on public.stock_items for all to anon, authenticated using (true) with check (true);
alter table public.stock_moves enable row level security;
create policy "demo open access" on public.stock_moves for all to anon, authenticated using (true) with check (true);
alter table public.monthly_costs enable row level security;
create policy "demo open access" on public.monthly_costs for all to anon, authenticated using (true) with check (true);
alter table public.app_settings enable row level security;
create policy "demo open access" on public.app_settings for all to anon, authenticated using (true) with check (true);
alter table public.site_visits enable row level security;
create policy "demo open access" on public.site_visits for all to anon, authenticated using (true) with check (true);
alter table public.site_forms enable row level security;
create policy "demo open access" on public.site_forms for all to anon, authenticated using (true) with check (true);
alter table public.mob_plans enable row level security;
create policy "demo open access" on public.mob_plans for all to anon, authenticated using (true) with check (true);
alter table public.variations enable row level security;
create policy "demo open access" on public.variations for all to anon, authenticated using (true) with check (true);
alter table public.subcontractors enable row level security;
create policy "demo open access" on public.subcontractors for all to anon, authenticated using (true) with check (true);
alter table public.sub_contracts enable row level security;
create policy "demo open access" on public.sub_contracts for all to anon, authenticated using (true) with check (true);
alter table public.sub_payments enable row level security;
create policy "demo open access" on public.sub_payments for all to anon, authenticated using (true) with check (true);
alter table public.tests enable row level security;
create policy "demo open access" on public.tests for all to anon, authenticated using (true) with check (true);
alter table public.handover_items enable row level security;
create policy "demo open access" on public.handover_items for all to anon, authenticated using (true) with check (true);
alter table public.warranties enable row level security;
create policy "demo open access" on public.warranties for all to anon, authenticated using (true) with check (true);
alter table public.notifications enable row level security;
create policy "demo open access" on public.notifications for all to anon, authenticated using (true) with check (true);
alter table public.events enable row level security;
create policy "demo open access" on public.events for all to anon, authenticated using (true) with check (true);
alter table public.holidays enable row level security;
create policy "demo open access" on public.holidays for all to anon, authenticated using (true) with check (true);
alter table public.work_status enable row level security;
create policy "demo open access" on public.work_status for all to anon, authenticated using (true) with check (true);
alter table public.site_assessments enable row level security;
create policy "demo open access" on public.site_assessments for all to anon, authenticated using (true) with check (true);
alter table public.bid_charts enable row level security;
create policy "demo open access" on public.bid_charts for all to anon, authenticated using (true) with check (true);
alter table public.weekly_reports enable row level security;
create policy "demo open access" on public.weekly_reports for all to anon, authenticated using (true) with check (true);
alter table public.medal_awards enable row level security;
create policy "demo open access" on public.medal_awards for all to anon, authenticated using (true) with check (true);
alter table public.plan_versions enable row level security;
create policy "demo open access" on public.plan_versions for all to anon, authenticated using (true) with check (true);
alter table public.progress_snapshots enable row level security;
create policy "demo open access" on public.progress_snapshots for all to anon, authenticated using (true) with check (true);
alter table public.chat_rooms enable row level security;
create policy "demo open access" on public.chat_rooms for all to anon, authenticated using (true) with check (true);
alter table public.chat_members enable row level security;
create policy "demo open access" on public.chat_members for all to anon, authenticated using (true) with check (true);
alter table public.chat_messages enable row level security;
create policy "demo open access" on public.chat_messages for all to anon, authenticated using (true) with check (true);
alter table public.chat_reactions enable row level security;
create policy "demo open access" on public.chat_reactions for all to anon, authenticated using (true) with check (true);
alter table public.staff_presence enable row level security;
create policy "demo open access" on public.staff_presence for all to anon, authenticated using (true) with check (true);
alter table public.push_subscriptions enable row level security;
create policy "demo open access" on public.push_subscriptions for all to anon, authenticated using (true) with check (true);
alter table public.announcements enable row level security;
create policy "demo open access" on public.announcements for all to anon, authenticated using (true) with check (true);

-- Let the app reach these tables through the Supabase API.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;

-- File storage for photos and drawing PDFs: private bucket, closed until update-v122.sql adds the rules for signed-in staff.
insert into storage.buckets (id, name, public) values ('gid-demo-files', 'gid-demo-files', false) on conflict (id) do nothing;
drop policy if exists "demo files read" on storage.objects;
drop policy if exists "demo files upload" on storage.objects;

-- ================= Telegram alerts =================
-- Every new notification is also sent to the person's Telegram, if they saved their Telegram chat ID.
-- The bot token is kept in a private table that the app and the public API cannot read.
-- Set the token once with supabase/telegram-setup.sql (it is kept when this file is run again).
create extension if not exists pg_net;
create schema if not exists private;
revoke all on schema private from anon, authenticated;
create table if not exists private.settings (key text primary key, value text);
revoke all on private.settings from anon, authenticated;
-- Which Telegram message went to which chat, so the app can show whether it arrived
create table if not exists private.telegram_log (request_id bigint primary key, chat text, notification_id text, at timestamptz default now());
revoke all on private.telegram_log from anon, authenticated;

create or replace function public.tg_esc(t text) returns text language sql immutable as $$
  select replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
$$;

create or replace function public.notify_telegram() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare tok text; app text; chat text; actor text; msg text; body jsonb; rid bigint;
begin
  select value into tok from private.settings where key = 'telegram_bot_token';
  if coalesce(btrim(tok), '') = '' or tok like 'PASTE%' then return new; end if;
  select telegram_chat_id into chat from public.staff where id = new.to_id;
  if coalesce(btrim(chat), '') = '' then return new; end if;
  select value into app from private.settings where key = 'app_url';
  select name into actor from public.staff where id = new.actor_id;
  if new.tbl = 'welcome' then
    -- welcome message for a new staff member: sent exactly as HR wrote it
    msg := '🎉 <b>' || tg_esc(new.title) || E'</b>

' || tg_esc(coalesce(new.body, ''));
  else
  msg := '🔔 <b>' || tg_esc(new.title) || '</b>'
      || case when coalesce(new.body, '') <> '' then E'
' || tg_esc(new.body) else '' end
      || E'
<i>' || tg_esc(coalesce(actor, 'GID system')) || ' · '
      || to_char(coalesce(new.at, now()) at time zone 'Asia/Phnom_Penh', 'DD Mon YYYY HH24:MI') || '</i>';
  end if;
  body := jsonb_build_object('chat_id', btrim(chat), 'text', msg, 'parse_mode', 'HTML', 'disable_web_page_preview', true);
  if coalesce(btrim(app), '') like 'https://%' and new.tbl is not null and new.record_id is not null then
    body := body || jsonb_build_object('reply_markup', jsonb_build_object('inline_keyboard', jsonb_build_array(jsonb_build_array(
      jsonb_build_object('text', 'Open in GID', 'url', rtrim(btrim(app), '/') || '/#open=' || new.tbl || ':' || new.record_id)))));
  end if;
  rid := net.http_post(url := 'https://api.telegram.org/bot' || btrim(tok) || '/sendMessage', body := body);
  insert into private.telegram_log (request_id, chat, notification_id) values (rid, btrim(chat), new.id) on conflict do nothing;
  delete from private.telegram_log where at < now() - interval '7 days';
  return new;
exception when others then
  return new; -- a Telegram problem must never stop work in the app
end $$;
drop trigger if exists notifications_telegram on public.notifications;
create trigger notifications_telegram after insert on public.notifications
  for each row execute function public.notify_telegram();

-- Lets the app show whether Telegram is set up (never returns the token)
create or replace function public.telegram_status() returns jsonb
language sql security definer set search_path = public, private as $$
  select jsonb_build_object(
    'ready', exists (select 1 from private.settings where key = 'telegram_bot_token' and coalesce(btrim(value), '') <> '' and value not like 'PASTE%'),
    'bot', (select value from private.settings where key = 'bot_username'))
$$;
grant execute on function public.telegram_status() to anon, authenticated;

-- What Telegram answered to the last message sent to one chat (never returns the token)
create or replace function public.telegram_last_result(p_chat text) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare l record; r record;
begin
  select * into l from private.telegram_log where chat = btrim(p_chat) order by at desc limit 1;
  if l is null then return jsonb_build_object('state', 'none'); end if;
  select status_code, content, error_msg, timed_out into r from net._http_response where id = l.request_id;
  if not found then return jsonb_build_object('state', 'sending', 'at', l.at); end if;
  return jsonb_build_object('state', case when r.status_code = 200 then 'delivered' else 'failed' end, 'at', l.at, 'status', r.status_code,
    'description', coalesce(case when r.content is not null and left(btrim(r.content), 1) = '{' then (r.content::jsonb)->>'description' end, r.error_msg,
                            case when r.timed_out then 'timed out' end));
exception when others then
  return jsonb_build_object('state', 'unknown', 'description', sqlerrm);
end $$;
grant execute on function public.telegram_last_result(text) to anon, authenticated;

-- ================= Site reports: server send time and late morning reports =================
-- The app sends late_minutes = -1 for a new site report; the database then sets the real send time (Phnom Penh)
-- and the late flag, so a phone with a wrong clock cannot change them. Starting demo data keeps its own values.
create or replace function public.daily_report_server_time() returns trigger language plpgsql as $$
declare loc timestamp; mins int;
begin
  if coalesce(new.kind, 'Site') <> 'Design' and new.late_minutes = -1 then
    loc := now() at time zone 'Asia/Phnom_Penh';
    new.submitted_at := now();
    new.report_date := loc::date;
    mins := extract(hour from loc)::int * 60 + extract(minute from loc)::int - 9 * 60;
    if new.session = 'Morning' and mins >= 0 then new.late := true; new.late_minutes := mins;
    else new.late := false; new.late_minutes := 0; end if;
  end if;
  return new;
end $$;
drop trigger if exists daily_reports_server_time on public.daily_reports;
create trigger daily_reports_server_time before insert on public.daily_reports for each row execute function public.daily_report_server_time();

-- GID Management System - update for version 18: Devices (who is signed in on which phone or computer). Safe to run; keeps all data.
create table if not exists public.device_sessions (
  id text primary key,
  created_at timestamptz not null default now(),
  staff_id text,
  device_name text,
  label text,
  os text,
  browser text,
  kind text,
  user_agent text,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  status text not null default 'active',
  ended_at timestamptz,
  ended_by text,
  ended_note text
);
create index if not exists device_sessions_last_seen on public.device_sessions (last_seen desc);
alter table public.device_sessions enable row level security;
drop policy if exists "demo open access" on public.device_sessions;
create policy "demo open access" on public.device_sessions for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.device_sessions to anon, authenticated;

-- Each open app calls this once a minute. It uses the server's clock, and it never turns a signed-out device back on:
-- it returns 'terminated' or 'signed out' so the app locks itself.
create or replace function public.device_beat(p_id text, p_staff text, p_name text, p_os text, p_browser text, p_kind text, p_ua text)
returns text language plpgsql security definer set search_path = public as $$
declare st text;
begin
  select status into st from public.device_sessions where id = p_id;
  if st is not null and st <> 'active' then return st; end if;
  insert into public.device_sessions (id, staff_id, device_name, os, browser, kind, user_agent, first_seen, last_seen, status)
  values (p_id, p_staff, p_name, p_os, p_browser, p_kind, left(p_ua, 300), now(), now(), 'active')
  on conflict (id) do update set staff_id = excluded.staff_id, device_name = excluded.device_name, os = excluded.os, browser = excluded.browser,
    kind = excluded.kind, user_agent = excluded.user_agent, last_seen = now()
  where public.device_sessions.status = 'active';
  return 'active';
end $$;
revoke all on function public.device_beat(text, text, text, text, text, text, text) from public;
grant execute on function public.device_beat(text, text, text, text, text, text, text) to anon, authenticated;

-- GID Management System - update for version 20: Sign in / Sign up with our own staff accounts. Safe to run twice; keeps all data.
-- Accounts and sign-in sessions live in the "private" schema: the public app key can never read them.
-- Passwords are stored only as bcrypt hashes; sign-in tokens are stored only as sha256 hashes.
-- The app talks to them only through the gid_* functions below. They answer {"ok":false,"error":"<code>"} for user mistakes.
-- Codes: invalid_login, weak_password, exists, wrong, pending, rejected, disabled, locked, no_session, not_allowed, not_found.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from anon, authenticated;

-- ================= Tables =================
create table if not exists private.accounts (
  id uuid primary key default gen_random_uuid(),
  login_phone text unique,
  login_email text unique,
  full_name text not null,
  pass_hash text not null,
  staff_id text,                              -- public.staff.id, set when HR / System Admin approves (no foreign key: Reset demo reloads staff)
  status text not null default 'pending',     -- pending | active | rejected | disabled
  note text,
  created_at timestamptz default now(),
  decided_by text,
  decided_at timestamptz,
  last_sign_in timestamptz,
  failed_count int default 0,
  locked_until timestamptz,
  must_change_password bool default false,
  constraint accounts_login_set check (login_phone is not null or login_email is not null),
  constraint accounts_status_ok check (status in ('pending', 'active', 'rejected', 'disabled'))
);
-- One active account per staff profile
create unique index if not exists accounts_one_active_per_staff on private.accounts (staff_id) where status = 'active';

create table if not exists private.sessions (
  token_hash text primary key,
  account_id uuid references private.accounts (id) on delete cascade,
  created_at timestamptz default now(),
  expires_at timestamptz,
  last_seen timestamptz,
  device_id text,
  revoked_at timestamptz
);
create index if not exists sessions_account on private.sessions (account_id);
create index if not exists sessions_expires on private.sessions (expires_at);

alter table private.accounts enable row level security;   -- no policies: nobody but the functions below can touch them
alter table private.sessions enable row level security;
revoke all on private.accounts from public, anon, authenticated;
revoke all on private.sessions from public, anon, authenticated;

-- ================= Helpers (private, not callable by the app) =================
-- Login text -> kind ('email' | 'phone' | null when invalid) and the normalised value.
-- Phone: digits only; "0..." -> "855..."; "+855"/"855" kept; "855 0..." (extra trunk zero) -> "855..."; must be 11-12 digits.
create or replace function private.norm_login(p text, out kind text, out val text)
language plpgsql immutable set search_path = public, private, extensions as $$
declare t text := btrim(coalesce(p, '')); d text;
begin
  if position('@' in t) > 0 then
    t := lower(t);
    if t ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then kind := 'email'; val := t; end if;
    return;
  end if;
  d := regexp_replace(t, '\D', '', 'g');
  if d like '8550%' then d := '855' || substr(d, 5);
  elsif d like '0%' then d := '855' || substr(d, 2);
  end if;
  if d like '855%' and length(d) between 11 and 12 then kind := 'phone'; val := d; end if;
end $$;

-- Is a tag (MD, HR, SYSADMIN...) in a comma/space separated tag list?
create or replace function private.has_tag(p_tags text, p_tag text) returns boolean
language sql immutable set search_path = public, private, extensions as $$
  select upper(p_tag) = any (regexp_split_to_array(upper(btrim(coalesce(p_tags, ''))), '[\s,;]+'))
$$;

create or replace function private.token_hash(p_token text) returns text
language sql immutable set search_path = public, private, extensions as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
$$;

create or replace function private.pw_ok(p text) returns boolean
language sql immutable set search_path = public, private, extensions as $$
  select length(coalesce(p, '')) >= 8 and p ~ '[A-Za-z]' and p ~ '[0-9]'
$$;

-- The account behind a valid session (not revoked, not expired, account active, staff profile current), or null.
create or replace function private.session_account(p_token text) returns uuid
language sql stable security definer set search_path = public, private, extensions as $$
  select a.id
  from private.sessions s
  join private.accounts a on a.id = s.account_id
  join public.staff st on st.id = a.staff_id
  where s.token_hash = private.token_hash(p_token)
    and s.revoked_at is null and s.expires_at > now()
    and a.status = 'active' and st.left_on is null
  limit 1
$$;

-- The staff id of the session if that person may approve accounts (HR, SYSADMIN, BACKUPADMIN or MD), or null.
create or replace function private.approver_staff(p_token text) returns text
language sql stable security definer set search_path = public, private, extensions as $$
  select st.id
  from private.accounts a join public.staff st on st.id = a.staff_id
  where a.id = private.session_account(p_token)
    and (private.has_tag(st.tags, 'HR') or private.has_tag(st.tags, 'SYSADMIN')
         or private.has_tag(st.tags, 'BACKUPADMIN') or private.has_tag(st.tags, 'MD'))
$$;

-- A current staff profile with the same phone / email as this account and no active account of its own.
create or replace function private.suggest_staff(p_phone text, p_email text) returns text
language sql stable security definer set search_path = public, private, extensions as $$
  select st.id from public.staff st
  where st.left_on is null
    and ((p_phone is not null and (private.norm_login(st.phone)).val = p_phone)
      or (p_email is not null and lower(btrim(st.email)) = p_email))
    and not exists (select 1 from private.accounts x where x.staff_id = st.id and x.status = 'active')
  order by st.id limit 1
$$;

revoke all on function private.norm_login(text) from public, anon, authenticated;
revoke all on function private.has_tag(text, text) from public, anon, authenticated;
revoke all on function private.token_hash(text) from public, anon, authenticated;
revoke all on function private.pw_ok(text) from public, anon, authenticated;
revoke all on function private.session_account(text) from public, anon, authenticated;
revoke all on function private.approver_staff(text) from public, anon, authenticated;
revoke all on function private.suggest_staff(text, text) from public, anon, authenticated;

-- ================= 1. Sign up =================
create or replace function public.gid_sign_up(p_login text, p_password text, p_name text, p_note text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; nm text := left(btrim(coalesce(p_name, '')), 100); acc uuid;
begin
  n := private.norm_login(p_login);
  if n.kind is null or nm = '' then
    return jsonb_build_object('ok', false, 'error', 'invalid_login', 'field', case when n.kind is null then 'login' else 'name' end);
  end if;
  if not private.pw_ok(p_password) then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  if exists (select 1 from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)) then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end if;
  begin
    insert into private.accounts (login_phone, login_email, full_name, pass_hash, note, status)
    values (case when n.kind = 'phone' then n.val end, case when n.kind = 'email' then n.val end,
            nm, crypt(p_password, gen_salt('bf', 10)), nullif(left(btrim(coalesce(p_note, '')), 500), ''), 'pending')
    returning id into acc;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end;
  -- Alert HR, System Admin and backup admin (bell + Telegram through the notify_telegram trigger)
  insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, read, at)
  select st.id, null, 'New sign-up waiting for approval', nm || ' · ' || btrim(p_login), 'accounts', acc::text, false, now()
  from public.staff st
  where st.left_on is null
    and (private.has_tag(st.tags, 'HR') or private.has_tag(st.tags, 'SYSADMIN') or private.has_tag(st.tags, 'BACKUPADMIN'));
  return jsonb_build_object('ok', true, 'status', 'pending');
end $$;

-- ================= 2. Sign in =================
create or replace function public.gid_sign_in(p_login text, p_password text, p_device text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; st_left date; st_found boolean; tok text; exp timestamptz;
begin
  -- housekeeping: forget sessions that ended more than 7 days ago
  delete from private.sessions where expires_at < now() - interval '7 days';

  n := private.norm_login(p_login);
  if n.kind is not null then
    select * into a from private.accounts
    where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)
    for update;
  end if;
  if a.id is null then
    perform crypt(coalesce(p_password, ''), gen_salt('bf', 10));   -- same time as a real check: do not reveal which logins exist
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;

  if a.locked_until is not null and a.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'locked',
      'minutes', greatest(1, ceil(extract(epoch from (a.locked_until - now())) / 60)::int));
  end if;

  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    if coalesce(a.failed_count, 0) + 1 >= 5 then
      update private.accounts set failed_count = 0, locked_until = now() + interval '15 minutes' where id = a.id;
    else
      update private.accounts set failed_count = coalesce(failed_count, 0) + 1 where id = a.id;
    end if;
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;

  -- password is right: clear the wrong-try counter, then check the status
  update private.accounts set failed_count = 0, locked_until = null where id = a.id;
  if a.status <> 'active' then return jsonb_build_object('ok', false, 'error', a.status); end if;
  select true, left_on into st_found, st_left from public.staff where id = a.staff_id;
  if st_found is null or st_left is not null then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;

  tok := encode(gen_random_bytes(32), 'hex');
  exp := now() + interval '30 days';
  insert into private.sessions (token_hash, account_id, created_at, expires_at, last_seen, device_id)
  values (private.token_hash(tok), a.id, now(), exp, now(), nullif(left(btrim(coalesce(p_device, '')), 100), ''));
  update private.accounts set last_sign_in = now() where id = a.id;
  return jsonb_build_object('ok', true, 'token', tok, 'staff_id', a.staff_id, 'name', a.full_name,
    'must_change_password', coalesce(a.must_change_password, false), 'expires_at', exp);
end $$;

-- ================= 3. Session check =================
create or replace function public.gid_session(p_token text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare acc uuid; a private.accounts%rowtype;
begin
  acc := private.session_account(p_token);
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  update private.sessions set last_seen = now() where token_hash = private.token_hash(p_token);
  select * into a from private.accounts where id = acc;
  return jsonb_build_object('ok', true, 'staff_id', a.staff_id, 'name', a.full_name, 'account_id', a.id,
    'login', coalesce(a.login_phone, a.login_email), 'must_change_password', coalesce(a.must_change_password, false));
end $$;

-- ================= 4. Sign out =================
create or replace function public.gid_sign_out(p_token text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
begin
  update private.sessions set revoked_at = now() where token_hash = private.token_hash(p_token) and revoked_at is null;
  return jsonb_build_object('ok', true);
end $$;

-- ================= 5. Change password =================
create or replace function public.gid_change_password(p_token text, p_old text, p_new text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare acc uuid; h text;
begin
  acc := private.session_account(p_token);
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select pass_hash into h from private.accounts where id = acc for update;
  if crypt(coalesce(p_old, ''), h) <> h then return jsonb_build_object('ok', false, 'error', 'wrong'); end if;
  if not private.pw_ok(p_new) then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  update private.accounts set pass_hash = crypt(p_new, gen_salt('bf', 10)), must_change_password = false where id = acc;
  update private.sessions set revoked_at = now()
  where account_id = acc and revoked_at is null and token_hash <> private.token_hash(p_token);
  return jsonb_build_object('ok', true);
end $$;

-- ================= 6. Approvers: list, decide, reset =================
create or replace function public.gid_accounts(p_token text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me text;
begin
  me := private.approver_staff(p_token);
  if me is null then
    return jsonb_build_object('ok', false, 'error', case when private.session_account(p_token) is null then 'no_session' else 'not_allowed' end);
  end if;
  return jsonb_build_object('ok', true, 'accounts', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'full_name', a.full_name, 'login_phone', a.login_phone, 'login_email', a.login_email,
      'status', a.status, 'staff_id', a.staff_id, 'note', a.note, 'created_at', a.created_at,
      'decided_by', a.decided_by, 'decided_at', a.decided_at, 'last_sign_in', a.last_sign_in,
      'suggested_staff_id', case when a.status = 'pending' then private.suggest_staff(a.login_phone, a.login_email) end)
      order by a.created_at desc)
    from private.accounts a), '[]'::jsonb));
end $$;

create or replace function public.gid_decide_account(p_token text, p_account_id text, p_action text, p_staff_id text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me text; acc uuid; a private.accounts%rowtype; act text := lower(btrim(coalesce(p_action, ''))); sid text; label text; new_status text;
begin
  me := private.approver_staff(p_token);
  if me is null then
    return jsonb_build_object('ok', false, 'error', case when private.session_account(p_token) is null then 'no_session' else 'not_allowed' end);
  end if;
  if act not in ('approve', 'reject', 'disable', 'enable') then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  begin acc := p_account_id::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'not_found'); end;
  select * into a from private.accounts where id = acc for update;
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  -- nobody may approve, reject or disable their own account (so the last admin cannot lock themselves out)
  if a.id = private.session_account(p_token) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;

  if act = 'approve' or (act = 'enable' and a.staff_id is not null) then
    sid := case when act = 'approve' then btrim(coalesce(p_staff_id, '')) else a.staff_id end;
    if not exists (select 1 from public.staff where id = sid and left_on is null) then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if exists (select 1 from private.accounts where staff_id = sid and status = 'active' and id <> a.id) then
      return jsonb_build_object('ok', false, 'error', 'exists');
    end if;
    new_status := 'active';
  elsif act = 'enable' then
    new_status := 'pending';    -- a rejected sign-up that was never linked goes back to the waiting list
  elsif act = 'reject' then
    new_status := 'rejected';
  else
    new_status := 'disabled';
  end if;

  begin
    update private.accounts set status = new_status, staff_id = coalesce(sid, staff_id), decided_by = me, decided_at = now(),
      failed_count = case when new_status = 'active' then 0 else failed_count end,
      locked_until = case when new_status = 'active' then null else locked_until end
    where id = a.id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end;
  if new_status in ('rejected', 'disabled') then
    update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;
  end if;

  label := case act when 'approve' then 'Account approved' when 'reject' then 'Account rejected'
                    when 'disable' then 'Account disabled' else 'Account enabled' end;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, label, 'accounts', a.id::text,
          a.full_name || ' · ' || coalesce(a.login_phone, a.login_email)
          || case when new_status = 'active' then ' → staff ' || coalesce(sid, a.staff_id) else '' end);
  return jsonb_build_object('ok', true, 'status', new_status);
end $$;

create or replace function public.gid_reset_password(p_token text, p_account_id text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me text; acc uuid; a private.accounts%rowtype; pw text; b bytea; i int;
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';   -- no 0 O 1 l I
begin
  me := private.approver_staff(p_token);
  if me is null then
    return jsonb_build_object('ok', false, 'error', case when private.session_account(p_token) is null then 'no_session' else 'not_allowed' end);
  end if;
  begin acc := p_account_id::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'not_found'); end;
  select * into a from private.accounts where id = acc for update;
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  loop
    pw := ''; b := gen_random_bytes(64); i := 0;
    while length(pw) < 10 and i < 64 loop
      if get_byte(b, i) < 224 then pw := pw || substr(abc, get_byte(b, i) % 56 + 1, 1); end if;   -- 224 = 4 x 56, no bias
      i := i + 1;
    end loop;
    exit when length(pw) = 10 and private.pw_ok(pw);
  end loop;
  update private.accounts set pass_hash = crypt(pw, gen_salt('bf', 10)), must_change_password = true,
    failed_count = 0, locked_until = null where id = a.id;
  update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, 'Password reset', 'accounts', a.id::text, a.full_name || ' · ' || coalesce(a.login_phone, a.login_email));
  return jsonb_build_object('ok', true, 'temp_password', pw);
end $$;

-- ================= Who may call the functions =================
revoke all on function public.gid_sign_up(text, text, text, text) from public;
revoke all on function public.gid_sign_in(text, text, text) from public;
revoke all on function public.gid_session(text) from public;
revoke all on function public.gid_sign_out(text) from public;
revoke all on function public.gid_change_password(text, text, text) from public;
revoke all on function public.gid_accounts(text) from public;
revoke all on function public.gid_decide_account(text, text, text, text) from public;
revoke all on function public.gid_reset_password(text, text) from public;
grant execute on function public.gid_sign_up(text, text, text, text) to anon, authenticated;
grant execute on function public.gid_sign_in(text, text, text) to anon, authenticated;
grant execute on function public.gid_session(text) to anon, authenticated;
grant execute on function public.gid_sign_out(text) to anon, authenticated;
grant execute on function public.gid_change_password(text, text, text) to anon, authenticated;
grant execute on function public.gid_accounts(text) to anon, authenticated;
grant execute on function public.gid_decide_account(text, text, text, text) to anon, authenticated;
grant execute on function public.gid_reset_password(text, text) to anon, authenticated;

notify pgrst, 'reload schema';

-- =====================================================================================================
-- TEST BLOCK for the lead (do NOT run as part of the update). Copy everything between the /* */ markers
-- into ONE execute_sql call: it creates "TEST ..." accounts, runs every function, and lists each step with pass = true/false.
-- Telegram alerts from the test sign-ups are switched off inside the block (set send_tg := true to see them).
-- Then run the CLEANUP block (a second call) and check it returns 0 left.
-- =====================================================================================================
/*
create temp table if not exists gid_test_out (n serial, step text, result jsonb, pass boolean);
truncate gid_test_out;
do $t$
declare
  send_tg boolean := false;
  r jsonb; acc uuid; adm_acc uuid; adm_staff text; who_staff text; tok_admin text; tok text; tok2 text; tmp text; i int;
begin
  if not send_tg then alter table public.notifications disable trigger notifications_telegram; end if;
  -- start clean if an earlier test was not cleaned up
  delete from public.notifications where tbl = 'accounts' and record_id in (select id::text from private.accounts where full_name like 'TEST %');
  delete from public.audit_log where tbl = 'accounts' and record_id in (select id::text from private.accounts where full_name like 'TEST %');
  delete from private.accounts where full_name like 'TEST %';

  -- approver: s33 (System Admin) unless s33 already has an active real account; then another HR/admin profile
  select id into adm_staff from public.staff st where id in ('s33', 's35', 's30', 's01') and left_on is null
    and not exists (select 1 from private.accounts a where a.staff_id = st.id and a.status = 'active')
    order by case id when 's33' then 1 when 's35' then 2 when 's30' then 3 else 4 end limit 1;
  -- staff profile for TEST Sophea: a current person with no approver tags and no active account
  select id into who_staff from public.staff st where left_on is null
    and not (private.has_tag(tags, 'HR') or private.has_tag(tags, 'SYSADMIN') or private.has_tag(tags, 'BACKUPADMIN') or private.has_tag(tags, 'MD'))
    and not exists (select 1 from private.accounts a where a.staff_id = st.id and a.status = 'active')
    order by id desc limit 1;
  insert into gid_test_out (step, result, pass) values ('0 staff used', jsonb_build_object('approver', adm_staff, 'sophea', who_staff), adm_staff is not null and who_staff is not null);

  r := public.gid_sign_up('099 000 0020', 'Sophea2026', 'TEST Sophea', 'Site engineer, project A');
  insert into gid_test_out (step, result, pass) values ('1 sign up by phone', r, r->>'status' = 'pending');
  select id into acc from private.accounts where full_name = 'TEST Sophea';
  insert into gid_test_out (step, result, pass) values ('1b stored phone normalised', to_jsonb((select login_phone from private.accounts where id = acc)),
    (select login_phone from private.accounts where id = acc) = '855990000020');
  insert into gid_test_out (step, result, pass) select '1c HR/admin alerts created', to_jsonb(count(*)), count(*) > 0
    from public.notifications where tbl = 'accounts' and record_id = acc::text;
  r := public.gid_sign_up('+855 99 000 0020', 'Other2026x', 'TEST Sophea twice', null);
  insert into gid_test_out (step, result, pass) values ('1d same phone other format', r, r->>'error' = 'exists');
  r := public.gid_sign_up('test.weak.v20@example.invalid', 'short1', 'TEST Weak', null);
  insert into gid_test_out (step, result, pass) values ('1e weak password', r, r->>'error' = 'weak_password');
  r := public.gid_sign_up('12', 'Sophea2026', 'TEST Bad login', null);
  insert into gid_test_out (step, result, pass) values ('1f invalid login', r, r->>'error' = 'invalid_login');

  r := public.gid_sign_in('0990000020', 'Sophea2026', 'test-device');
  insert into gid_test_out (step, result, pass) values ('2 sign in before approval', r, r->>'error' = 'pending');
  r := public.gid_sign_in('0990000020', 'NotHerPw99', 'test-device');
  insert into gid_test_out (step, result, pass) values ('2b wrong password while pending', r, r->>'error' = 'wrong');
  r := public.gid_sign_in('011 222 3334', 'Whatever99', 'test-device');
  insert into gid_test_out (step, result, pass) values ('2c unknown login', r, r->>'error' = 'wrong');

  -- TEST approver: signed up normally, made active by a direct UPDATE (test only)
  r := public.gid_sign_up('test.approver.v20@example.invalid', 'Approver2026', 'TEST Approver', 'test approver');
  update private.accounts set status = 'active', staff_id = adm_staff, decided_by = 'test', decided_at = now()
    where login_email = 'test.approver.v20@example.invalid' returning id into adm_acc;
  r := public.gid_sign_in('TEST.Approver.v20@example.invalid ', 'Approver2026', 'test-device');
  tok_admin := r->>'token';
  insert into gid_test_out (step, result, pass) values ('3 approver signs in (email, any case)', r - 'token', r->>'ok' = 'true' and r->>'staff_id' = adm_staff);

  r := public.gid_accounts(tok_admin);
  insert into gid_test_out (step, result, pass) values ('4 approver lists accounts', jsonb_build_object('count', jsonb_array_length(r->'accounts')),
    r->>'ok' = 'true' and exists (select 1 from jsonb_array_elements(r->'accounts') e where e->>'id' = acc::text and e->>'status' = 'pending')
    and not (r::text like '%pass_hash%' or r::text like '%$2a$%'));
  r := public.gid_decide_account(tok_admin, adm_acc::text, 'disable', null);
  insert into gid_test_out (step, result, pass) values ('4b cannot disable own account', r, r->>'error' = 'not_allowed');
  r := public.gid_decide_account(tok_admin, acc::text, 'approve', 'nobody-x');
  insert into gid_test_out (step, result, pass) values ('4c approve with unknown staff', r, r->>'error' = 'not_found');
  r := public.gid_decide_account(tok_admin, acc::text, 'approve', adm_staff);
  insert into gid_test_out (step, result, pass) values ('4d approve with a staff already used', r, r->>'error' = 'exists');
  r := public.gid_decide_account(tok_admin, acc::text, 'approve', who_staff);
  insert into gid_test_out (step, result, pass) values ('5 approve TEST Sophea', r, r->>'ok' = 'true');
  insert into gid_test_out (step, result, pass) select '5b activity log row', to_jsonb(count(*)), count(*) = 1
    from public.audit_log where tbl = 'accounts' and record_id = acc::text and action = 'Account approved';

  r := public.gid_sign_in('+855 99 000 0020', 'Sophea2026', 'test-device');
  tok := r->>'token';
  insert into gid_test_out (step, result, pass) values ('6 sign in after approval', r - 'token', r->>'ok' = 'true' and r->>'staff_id' = who_staff and length(tok) = 64);
  insert into gid_test_out (step, result, pass) values ('6b token stored only as hash', null,
    not exists (select 1 from private.sessions where token_hash = tok) and exists (select 1 from private.sessions where token_hash = private.token_hash(tok)));
  r := public.gid_accounts(tok);
  insert into gid_test_out (step, result, pass) values ('6c normal staff cannot list accounts', r, r->>'error' = 'not_allowed');

  r := public.gid_session(tok);
  insert into gid_test_out (step, result, pass) values ('7 session check', r, r->>'ok' = 'true' and r->>'staff_id' = who_staff and r->>'login' = '855990000020');
  r := public.gid_session('not-a-real-token');
  insert into gid_test_out (step, result, pass) values ('7b bad token', r, r->>'error' = 'no_session');

  r := public.gid_sign_in('0990000020', 'Sophea2026', 'second-device');
  tok2 := r->>'token';
  r := public.gid_change_password(tok, 'WrongOld11', 'NewSophea77');
  insert into gid_test_out (step, result, pass) values ('8 change password, wrong old', r, r->>'error' = 'wrong');
  r := public.gid_change_password(tok, 'Sophea2026', 'abcdefgh');
  insert into gid_test_out (step, result, pass) values ('8b change password, weak new', r, r->>'error' = 'weak_password');
  r := public.gid_change_password(tok, 'Sophea2026', 'NewSophea77');
  insert into gid_test_out (step, result, pass) values ('8c change password', r, r->>'ok' = 'true');
  insert into gid_test_out (step, result, pass) values ('8d this session kept, other device signed out',
    jsonb_build_object('this', public.gid_session(tok)->>'ok', 'other', public.gid_session(tok2)->>'error'),
    public.gid_session(tok)->>'ok' = 'true' and public.gid_session(tok2)->>'error' = 'no_session');
  r := public.gid_sign_in('0990000020', 'NewSophea77', 'test-device');
  insert into gid_test_out (step, result, pass) values ('8e sign in with new password', r - 'token', r->>'ok' = 'true');

  for i in 1..5 loop
    r := public.gid_sign_in('0990000020', 'Wrong' || i || 'xxxx', 'test-device');
    insert into gid_test_out (step, result, pass) values ('9 wrong password #' || i, r, r->>'error' = 'wrong');
  end loop;
  r := public.gid_sign_in('0990000020', 'NewSophea77', 'test-device');
  insert into gid_test_out (step, result, pass) values ('9b locked even with right password', r, r->>'error' = 'locked' and (r->>'minutes')::int between 1 and 15);

  r := public.gid_reset_password(tok_admin, acc::text);
  tmp := r->>'temp_password';
  insert into gid_test_out (step, result, pass) values ('10 reset password', jsonb_build_object('ok', r->'ok', 'length', length(tmp)),
    r->>'ok' = 'true' and length(tmp) = 10 and tmp !~ '[0O1l]');
  insert into gid_test_out (step, result, pass) values ('10b old sessions ended', to_jsonb(public.gid_session(tok)->>'error'), public.gid_session(tok)->>'error' = 'no_session');
  r := public.gid_sign_in('0990000020', tmp, 'test-device');
  tok := r->>'token';
  insert into gid_test_out (step, result, pass) values ('10c sign in with temporary password', r - 'token', r->>'ok' = 'true' and r->>'must_change_password' = 'true');

  r := public.gid_sign_out(tok);
  insert into gid_test_out (step, result, pass) values ('11 sign out', r, r->>'ok' = 'true');
  r := public.gid_session(tok);
  insert into gid_test_out (step, result, pass) values ('11b session after sign out', r, r->>'error' = 'no_session');

  r := public.gid_decide_account(tok_admin, acc::text, 'disable', null);
  insert into gid_test_out (step, result, pass) values ('12 disable', r, r->>'status' = 'disabled');
  r := public.gid_sign_in('0990000020', tmp, 'test-device');
  insert into gid_test_out (step, result, pass) values ('12b sign in when disabled', r, r->>'error' = 'disabled');
  r := public.gid_decide_account(tok_admin, acc::text, 'enable', null);
  insert into gid_test_out (step, result, pass) values ('12c enable', r, r->>'status' = 'active');

  if not send_tg then alter table public.notifications enable trigger notifications_telegram; end if;
end $t$;
select n, step, pass, result from gid_test_out order by n;
*/

-- CLEANUP (second call): removes every TEST account, its sessions, alerts and activity-log rows.
/*
with gone as (select id::text as id from private.accounts where full_name like 'TEST %'),
     n as (delete from public.notifications where tbl = 'accounts' and record_id in (select id from gone) returning 1),
     l as (delete from public.audit_log where tbl = 'accounts' and record_id in (select id from gone) returning 1)
delete from private.accounts where id::text in (select id from gone);
select (select count(*) from private.accounts where full_name like 'TEST %') as accounts_left,
       (select count(*) from public.notifications n where tbl = 'accounts' and not exists (select 1 from private.accounts a where a.id::text = n.record_id)) as orphan_alerts,
       (select count(*) from public.audit_log l where tbl = 'accounts' and not exists (select 1 from private.accounts a where a.id::text = l.record_id)) as orphan_log_rows;
*/

-- GID Management System - update for version 22: Schedule & Meetings, and Cambodia public holidays. Safe to run twice; keeps all data.
-- events: meetings, inspections, site visits, claim dates… (attendees = jsonb list of staff ids). holidays: official public holidays (HR keeps them up to date).

create table if not exists public.events (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  no text,
  title text,
  type text,
  date date,
  start_time text,
  end_time text,
  all_day boolean,
  project_id text,
  location text,
  organiser_id text,
  attendees jsonb,
  notes text,
  minutes text,
  status text,
  link_module text,
  link_id text,
  created_by text,
  updated_at timestamptz
);
alter table public.events add column if not exists no text;
alter table public.events add column if not exists title text;
alter table public.events add column if not exists type text;
alter table public.events add column if not exists date date;
alter table public.events add column if not exists start_time text;
alter table public.events add column if not exists end_time text;
alter table public.events add column if not exists all_day boolean;
alter table public.events add column if not exists project_id text;
alter table public.events add column if not exists location text;
alter table public.events add column if not exists organiser_id text;
alter table public.events add column if not exists attendees jsonb;
alter table public.events add column if not exists notes text;
alter table public.events add column if not exists minutes text;
alter table public.events add column if not exists status text;
alter table public.events add column if not exists link_module text;
alter table public.events add column if not exists link_id text;
alter table public.events add column if not exists created_by text;
alter table public.events add column if not exists updated_at timestamptz;
alter table public.events enable row level security;
drop policy if exists "demo open access" on public.events;
create policy "demo open access" on public.events for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.events to anon, authenticated;

create table if not exists public.holidays (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  date date,
  name text,
  name_km text,
  year int
);
alter table public.holidays add column if not exists date date;
alter table public.holidays add column if not exists name text;
alter table public.holidays add column if not exists name_km text;
alter table public.holidays add column if not exists year int;
alter table public.holidays enable row level security;
drop policy if exists "demo open access" on public.holidays;
create policy "demo open access" on public.holidays for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.holidays to anon, authenticated;

create index if not exists events_date on public.events (date);
create index if not exists holidays_date on public.holidays (date);

-- Official public holidays 2026 (Sub-Decree 167) and 2027 (sub-decree of 16 Sep 2026; lunar dates "to be confirmed" may move)
insert into public.holidays (id, date, name, name_km, year) values
  ('hol-2026-01-01', '2026-01-01', 'International New Year Day', 'ទិវាចូលឆ្នាំសកល', 2026),
  ('hol-2026-01-07', '2026-01-07', 'Victory over Genocide Day', 'ទិវាជ័យជម្នះលើរបបប្រល័យពូជសាសន៍', 2026),
  ('hol-2026-03-08', '2026-03-08', 'International Women''s Day', 'ទិវាសិទ្ធិនារីអន្តរជាតិ', 2026),
  ('hol-2026-04-14', '2026-04-14', 'Khmer New Year', 'ពិធីបុណ្យចូលឆ្នាំខ្មែរ', 2026),
  ('hol-2026-04-15', '2026-04-15', 'Khmer New Year', 'ពិធីបុណ្យចូលឆ្នាំខ្មែរ', 2026),
  ('hol-2026-04-16', '2026-04-16', 'Khmer New Year', 'ពិធីបុណ្យចូលឆ្នាំខ្មែរ', 2026),
  ('hol-2026-05-01', '2026-05-01', 'International Labour Day and Visak Bochea Day', 'ទិវាពលកម្មអន្តរជាតិ និងពិធីបុណ្យវិសាខបូជា', 2026),
  ('hol-2026-05-05', '2026-05-05', 'Royal Ploughing Ceremony', 'ព្រះរាជពិធីច្រត់ព្រះនង្គ័ល', 2026),
  ('hol-2026-05-14', '2026-05-14', 'King Norodom Sihamoni''s Birthday', 'ព្រះរាជពិធីបុណ្យចម្រើនព្រះជន្ម ព្រះករុណា ព្រះបាទ នរោត្តម សីហមុនី', 2026),
  ('hol-2026-06-18', '2026-06-18', 'Queen Mother Norodom Monineath Sihanouk''s Birthday', 'ព្រះរាជពិធីបុណ្យចម្រើនព្រះជន្ម សម្តេចព្រះមហាក្សត្រី នរោត្តម មុនិនាថ សីហនុ', 2026),
  ('hol-2026-09-24', '2026-09-24', 'Constitution Day', 'ទិវារដ្ឋធម្មនុញ្ញ', 2026),
  ('hol-2026-10-10', '2026-10-10', 'Pchum Ben', 'ពិធីបុណ្យភ្ជុំបិណ្ឌ', 2026),
  ('hol-2026-10-11', '2026-10-11', 'Pchum Ben', 'ពិធីបុណ្យភ្ជុំបិណ្ឌ', 2026),
  ('hol-2026-10-12', '2026-10-12', 'Pchum Ben', 'ពិធីបុណ្យភ្ជុំបិណ្ឌ', 2026),
  ('hol-2026-10-15', '2026-10-15', 'Commemoration Day of the late King Father Norodom Sihanouk', 'ទិវាប្រារព្ធពិធីគោរពព្រះវិញ្ញាណក្ខន្ធ ព្រះករុណា ព្រះបាទសម្តេចព្រះ នរោត្តម សីហនុ ព្រះវររាជបិតា', 2026),
  ('hol-2026-10-29', '2026-10-29', 'King Norodom Sihamoni''s Coronation Day', 'ព្រះរាជពិធីគ្រងព្រះបរមរាជសម្បត្តិ ព្រះករុណា ព្រះបាទ នរោត្តម សីហមុនី', 2026),
  ('hol-2026-11-09', '2026-11-09', 'Independence Day', 'ទិវាឯករាជ្យជាតិ', 2026),
  ('hol-2026-11-23', '2026-11-23', 'Water Festival', 'បុណ្យអុំទូក បណ្តែតប្រទីប និងសំពះព្រះខែ អកអំបុក', 2026),
  ('hol-2026-11-24', '2026-11-24', 'Water Festival', 'បុណ្យអុំទូក បណ្តែតប្រទីប និងសំពះព្រះខែ អកអំបុក', 2026),
  ('hol-2026-11-25', '2026-11-25', 'Water Festival', 'បុណ្យអុំទូក បណ្តែតប្រទីប និងសំពះព្រះខែ អកអំបុក', 2026),
  ('hol-2026-12-29', '2026-12-29', 'Peace Day in Cambodia', 'ទិវាសន្តិភាពនៅកម្ពុជា', 2026),
  ('hol-2027-01-01', '2027-01-01', 'International New Year Day', 'ទិវាចូលឆ្នាំសកល', 2027),
  ('hol-2027-01-07', '2027-01-07', 'Victory over Genocide Day', 'ទិវាជ័យជម្នះលើរបបប្រល័យពូជសាសន៍', 2027),
  ('hol-2027-03-08', '2027-03-08', 'International Women''s Day', 'ទិវាសិទ្ធិនារីអន្តរជាតិ', 2027),
  ('hol-2027-04-14', '2027-04-14', 'Khmer New Year', 'ពិធីបុណ្យចូលឆ្នាំខ្មែរ', 2027),
  ('hol-2027-04-15', '2027-04-15', 'Khmer New Year', 'ពិធីបុណ្យចូលឆ្នាំខ្មែរ', 2027),
  ('hol-2027-04-16', '2027-04-16', 'Khmer New Year', 'ពិធីបុណ្យចូលឆ្នាំខ្មែរ', 2027),
  ('hol-2027-05-01', '2027-05-01', 'International Labour Day', 'ទិវាពលកម្មអន្តរជាតិ', 2027),
  ('hol-2027-05-14', '2027-05-14', 'King Norodom Sihamoni''s Birthday', 'ព្រះរាជពិធីបុណ្យចម្រើនព្រះជន្ម ព្រះករុណា ព្រះបាទ នរោត្តម សីហមុនី', 2027),
  ('hol-2027-05-20', '2027-05-20', 'Visak Bochea Day (to be confirmed)', 'ពិធីបុណ្យវិសាខបូជា (រង់ចាំបញ្ជាក់)', 2027),
  ('hol-2027-05-24', '2027-05-24', 'Royal Ploughing Ceremony (to be confirmed)', 'ព្រះរាជពិធីច្រត់ព្រះនង្គ័ល (រង់ចាំបញ្ជាក់)', 2027),
  ('hol-2027-06-18', '2027-06-18', 'Queen Mother Norodom Monineath Sihanouk''s Birthday', 'ព្រះរាជពិធីបុណ្យចម្រើនព្រះជន្ម សម្តេចព្រះមហាក្សត្រី នរោត្តម មុនិនាថ សីហនុ', 2027),
  ('hol-2027-09-24', '2027-09-24', 'Constitution Day', 'ទិវារដ្ឋធម្មនុញ្ញ', 2027),
  ('hol-2027-09-29', '2027-09-29', 'Pchum Ben (to be confirmed)', 'ពិធីបុណ្យភ្ជុំបិណ្ឌ (រង់ចាំបញ្ជាក់)', 2027),
  ('hol-2027-09-30', '2027-09-30', 'Pchum Ben (to be confirmed)', 'ពិធីបុណ្យភ្ជុំបិណ្ឌ (រង់ចាំបញ្ជាក់)', 2027),
  ('hol-2027-10-01', '2027-10-01', 'Pchum Ben (to be confirmed)', 'ពិធីបុណ្យភ្ជុំបិណ្ឌ (រង់ចាំបញ្ជាក់)', 2027),
  ('hol-2027-10-15', '2027-10-15', 'Commemoration Day of the late King Father Norodom Sihanouk', 'ទិវាប្រារព្ធពិធីគោរពព្រះវិញ្ញាណក្ខន្ធ ព្រះករុណា ព្រះបាទសម្តេចព្រះ នរោត្តម សីហនុ ព្រះវររាជបិតា', 2027),
  ('hol-2027-10-29', '2027-10-29', 'King Norodom Sihamoni''s Coronation Day', 'ព្រះរាជពិធីគ្រងព្រះបរមរាជសម្បត្តិ ព្រះករុណា ព្រះបាទ នរោត្តម សីហមុនី', 2027),
  ('hol-2027-11-09', '2027-11-09', 'Independence Day', 'ទិវាឯករាជ្យជាតិ', 2027),
  ('hol-2027-11-12', '2027-11-12', 'Water Festival (to be confirmed)', 'បុណ្យអុំទូក បណ្តែតប្រទីប និងសំពះព្រះខែ អកអំបុក (រង់ចាំបញ្ជាក់)', 2027),
  ('hol-2027-11-13', '2027-11-13', 'Water Festival (to be confirmed)', 'បុណ្យអុំទូក បណ្តែតប្រទីប និងសំពះព្រះខែ អកអំបុក (រង់ចាំបញ្ជាក់)', 2027),
  ('hol-2027-11-14', '2027-11-14', 'Water Festival (to be confirmed)', 'បុណ្យអុំទូក បណ្តែតប្រទីប និងសំពះព្រះខែ អកអំបុក (រង់ចាំបញ្ជាក់)', 2027),
  ('hol-2027-12-29', '2027-12-29', 'Peace Day in Cambodia', 'ទិវាសន្តិភាពនៅកម្ពុជា', 2027)
on conflict (id) do nothing;

-- GID Management System - update for version 23: Announcements, sign in every day, clearer Telegram alerts. Safe to run twice; keeps all data.
-- 1. announcements: company announcements (MD / HR / Admin write them; the app sends one notification per recipient).
-- 2. Sign in every day: every new sign-in ends at the next 03:00 Phnom Penh time. Sessions already open are cut to the next 03:00 too.
-- 3. Telegram alerts: new columns on notifications (kind, module, ref, project, amount, due, title_km, body_km) and a new message layout.
--    Old app versions that do not fill the new columns still get today's message look. See docs/NOTIFICATIONS.md.

-- ================= 1. Announcements =================
create table if not exists public.announcements (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  title text,
  message text,
  importance text,          -- Normal | High
  audience jsonb,           -- who it was meant for, as chosen in the form, e.g. {"all":true} or {"groups":["SITE"],"projects":["p1"]}
  recipients jsonb,         -- the staff ids it was actually sent to (list)
  sent_by text,             -- staff id
  sent_at timestamptz,
  pin_until date,           -- shown at the top of the home screen until this date (Phnom Penh)
  status text               -- Draft | Sent | Withdrawn
);
alter table public.announcements add column if not exists title text;
alter table public.announcements add column if not exists message text;
alter table public.announcements add column if not exists importance text;
alter table public.announcements add column if not exists audience jsonb;
alter table public.announcements add column if not exists recipients jsonb;
alter table public.announcements add column if not exists sent_by text;
alter table public.announcements add column if not exists sent_at timestamptz;
alter table public.announcements add column if not exists pin_until date;
alter table public.announcements add column if not exists status text;
alter table public.announcements enable row level security;
drop policy if exists "demo open access" on public.announcements;
create policy "demo open access" on public.announcements for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.announcements to anon, authenticated;
create index if not exists announcements_sent_at on public.announcements (sent_at);

-- ================= 2. Sign in every day =================
-- The next 03:00 in Phnom Penh after p_at. Signing in at 01:30 -> 03:00 the same night; at 03:00 or 03:10 -> 03:00 the next day.
-- (Shift the clock back 3 hours, take the start of that day, add 1 day and 3 hours. Cambodia has no summer time.)
create or replace function private.gid_next_cutoff(p_at timestamptz default now()) returns timestamptz
language sql stable set search_path = public, private, extensions as $$
  select (date_trunc('day', (p_at at time zone 'Asia/Phnom_Penh') - interval '3 hours') + interval '1 day 3 hours') at time zone 'Asia/Phnom_Penh'
$$;
revoke all on function private.gid_next_cutoff(timestamptz) from public, anon, authenticated;

-- Same as update-v20.sql; only the expiry line changed (was now() + interval '30 days').
create or replace function public.gid_sign_in(p_login text, p_password text, p_device text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; st_left date; st_found boolean; tok text; exp timestamptz;
begin
  -- housekeeping: forget sessions that ended more than 7 days ago
  delete from private.sessions where expires_at < now() - interval '7 days';

  n := private.norm_login(p_login);
  if n.kind is not null then
    select * into a from private.accounts
    where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)
    for update;
  end if;
  if a.id is null then
    perform crypt(coalesce(p_password, ''), gen_salt('bf', 10));   -- same time as a real check: do not reveal which logins exist
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;

  if a.locked_until is not null and a.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'locked',
      'minutes', greatest(1, ceil(extract(epoch from (a.locked_until - now())) / 60)::int));
  end if;

  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    if coalesce(a.failed_count, 0) + 1 >= 5 then
      update private.accounts set failed_count = 0, locked_until = now() + interval '15 minutes' where id = a.id;
    else
      update private.accounts set failed_count = coalesce(failed_count, 0) + 1 where id = a.id;
    end if;
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;

  -- password is right: clear the wrong-try counter, then check the status
  update private.accounts set failed_count = 0, locked_until = null where id = a.id;
  if a.status <> 'active' then return jsonb_build_object('ok', false, 'error', a.status); end if;
  select true, left_on into st_found, st_left from public.staff where id = a.staff_id;
  if st_found is null or st_left is not null then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;

  tok := encode(gen_random_bytes(32), 'hex');
  exp := private.gid_next_cutoff();   -- v23: everyone signs in again every day; the session ends at the next 03:00 Phnom Penh
  insert into private.sessions (token_hash, account_id, created_at, expires_at, last_seen, device_id)
  values (private.token_hash(tok), a.id, now(), exp, now(), nullif(left(btrim(coalesce(p_device, '')), 100), ''));
  update private.accounts set last_sign_in = now() where id = a.id;
  return jsonb_build_object('ok', true, 'token', tok, 'staff_id', a.staff_id, 'name', a.full_name,
    'must_change_password', coalesce(a.must_change_password, false), 'expires_at', exp);
end $$;
revoke all on function public.gid_sign_in(text, text, text) from public;
grant execute on function public.gid_sign_in(text, text, text) to anon, authenticated;

-- The rule applies from day one: sessions already open end at the next 03:00 as well (running this again changes nothing new).
update private.sessions set expires_at = least(expires_at, private.gid_next_cutoff())
where revoked_at is null and (expires_at is null or expires_at > private.gid_next_cutoff());

-- ================= 3. Clearer Telegram alerts =================
-- New optional columns. The app fills them; empty = the old message look. Meanings: docs/NOTIFICATIONS.md ("For developers").
alter table public.notifications add column if not exists kind text;      -- action | approved | rejected | reminder | announcement | info | welcome
alter table public.notifications add column if not exists module text;    -- requests, procurement, stock, daily, docs, projects, cost, finance, qaqc, safety, svr, vo, subs, handover, people, admin, schedule, announcements
alter table public.notifications add column if not exists ref text;       -- reference number, e.g. REQ-0012, PO-0007, VO-101-003
alter table public.notifications add column if not exists project text;   -- project number and name, e.g. "DEMO-101 · Tower A Office Fit-out" (a bare code or project id is completed from public.projects)
alter table public.notifications add column if not exists amount text;    -- ready-to-show amount, e.g. "$650"
alter table public.notifications add column if not exists due text;       -- ready-to-show date or time, e.g. "28 Nov 2026" or "28 Nov 2026 09:00-10:30"
alter table public.notifications add column if not exists title_km text;  -- Khmer title
alter table public.notifications add column if not exists body_km text;   -- Khmer detail line(s)
alter table public.staff add column if not exists staff_no text;          -- staff ID number shown on the badge (HR edits it)
-- give existing demo staff (ids s01…s40) their staff ID number, same as the app's demo data (GID-001…); never overwrites a number HR typed
update public.staff t set staff_no = 'GID-' || lpad(substring(t.id from 2), 3, '0') where coalesce(btrim(t.staff_no), '') = '' and t.id ~ '^s[0-9]+$'
  and not exists (select 1 from public.staff o where o.staff_no = 'GID-' || lpad(substring(t.id from 2), 3, '0'));  -- never create a duplicate number
alter table public.notifications add column if not exists silent boolean;  -- true = in-app bell only, no Telegram (owner: drawing uploads, progress changes)

-- Cut a text to n characters (… at the end) before it is escaped, so an HTML entity is never cut in half.
create or replace function private.tg_cut(p text, n int) returns text
language sql immutable set search_path = public, private as $$
  select case when p is null then null when length(p) > n then rtrim(left(p, n - 1)) || '…' else p end
$$;
revoke all on function private.tg_cut(text, int) from public, anon, authenticated;

-- Module code (or a table name from older app versions) -> English and Khmer module name for the message header.
create or replace function private.tg_module(p_code text, p_tbl text, out code text, out en text, out km text)
language plpgsql immutable set search_path = public, private as $$
begin
  code := lower(btrim(coalesce(nullif(btrim(p_code), ''), case p_tbl
    when 'requests' then 'requests' when 'purchase_orders' then 'procurement' when 'suppliers' then 'procurement'
    when 'stock_moves' then 'stock' when 'stock_items' then 'stock' when 'stores' then 'stock'
    when 'daily_reports' then 'daily' when 'documents' then 'docs'
    when 'tasks' then 'projects' when 'projects' then 'projects' when 'project_members' then 'projects'
    when 'claims' then 'cost' when 'cost_lines' then 'cost' when 'monthly_costs' then 'cost' when 'invoices' then 'finance'
    when 'defects' then 'qaqc' when 'inspections' then 'qaqc' when 'safety' then 'safety' when 'site_visits' then 'svr'
    when 'variations' then 'vo' when 'subcontractors' then 'subs' when 'sub_contracts' then 'subs' when 'sub_payments' then 'subs'
    when 'tests' then 'handover' when 'handover_items' then 'handover' when 'warranties' then 'handover'
    when 'staff' then 'people' when 'accounts' then 'people' when 'welcome' then 'people' when 'app_settings' then 'admin'
    when 'events' then 'schedule' when 'holidays' then 'schedule' when 'announcements' then 'announcements'
    else '' end)));
  select x.en, x.km into en, km from (values
    ('requests', 'Requests', 'សំណើ'),
    ('procurement', 'Procurement', 'លទ្ធកម្ម'),
    ('stock', 'Stock', 'ស្តុក'),
    ('daily', 'Daily reports', 'របាយការណ៍ប្រចាំថ្ងៃ'),
    ('docs', 'Documents', 'ឯកសារ'),
    ('projects', 'Projects & Tasks', 'គម្រោង និងកិច្ចការ'),
    ('cost', 'Cost & Claims (IPC)', 'ចំណាយ និងការស្នើសុំទូទាត់ (IPC)'),
    ('finance', 'Finance', 'ហិរញ្ញវត្ថុ'),
    ('qaqc', 'QA/QC', 'ត្រួតពិនិត្យគុណភាព'),
    ('safety', 'Safety', 'សុវត្ថិភាព'),
    ('svr', 'Site visits', 'ចុះពិនិត្យទីតាំង'),
    ('vo', 'Variations (VO)', 'ការងារកែប្រែ (VO)'),
    ('subs', 'Subcontractors', 'អ្នកម៉ៅការបន្ត'),
    ('handover', 'Testing & Handover', 'តេស្ត និងប្រគល់ការងារ'),
    ('people', 'People', 'បុគ្គលិក'),
    ('admin', 'Settings', 'ការកំណត់'),
    ('schedule', 'Schedule & Meetings', 'កាលវិភាគ និងកិច្ចប្រជុំ'),
    ('announcements', 'Announcements', 'សេចក្តីជូនដំណឹង')
  ) as x (c, en, km) where x.c = code;
  if en is null then en := 'GID'; km := 'GID'; end if;
end $$;
revoke all on function private.tg_module(text, text) from public, anon, authenticated;

create or replace function public.notify_telegram() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare
  tok text; app text; chat text; actor text; msg text; body jsonb; rid bigint;
  nl constant text := E'\n';
  k text := lower(btrim(coalesce(new.kind, '')));
  md record; icon text; kind_en text; kind_km text;
  t text; t_km text; foot text; a_title text; a_msg text; a_imp text; full_len int; proj text;
begin
  if coalesce(new.silent, false) then return new; end if;  -- bell only
  select value into tok from private.settings where key = 'telegram_bot_token';
  if coalesce(btrim(tok), '') = '' or tok like 'PASTE%' then return new; end if;
  select telegram_chat_id into chat from public.staff where id = new.to_id;
  if coalesce(btrim(chat), '') = '' then return new; end if;
  select value into app from private.settings where key = 'app_url';
  select name into actor from public.staff where id = new.actor_id;
  foot := '<i>' || tg_esc(coalesce(actor, 'GID system')) || ' · '
      || to_char(coalesce(new.at, now()) at time zone 'Asia/Phnom_Penh', 'DD Mon YYYY HH24:MI') || '</i>';

  if new.tbl = 'announcements' or k = 'announcement' then
    -- Announcement: the full message exactly as it was written (read from the announcement itself, not the shortened bell text)
    if new.tbl = 'announcements' then
      select title, message, importance into a_title, a_msg, a_imp from public.announcements where id = new.record_id;
    end if;
    a_title := coalesce(nullif(btrim(a_title), ''), new.title, '');
    a_msg := coalesce(nullif(a_msg, ''), new.body, '');
    full_len := length(a_msg);
    msg := case when lower(coalesce(a_imp, '')) in ('high', 'urgent', 'important')
                then '📢 <b>IMPORTANT ANNOUNCEMENT · សេចក្តីជូនដំណឹងសំខាន់</b>'
                else '📢 <b>ANNOUNCEMENT · សេចក្តីជូនដំណឹង</b>' end
      || nl || '<b>' || tg_esc(private.tg_cut(a_title, 250)) || '</b>'
      || case when a_msg <> '' then nl || nl || tg_esc(private.tg_cut(a_msg, 3300)) else '' end
      || case when full_len > 3300 then nl || '<i>Read the rest in GID / អានបន្តនៅក្នុង GID</i>' else '' end
      || nl || nl || foot;

  elsif new.tbl = 'welcome' and k in ('', 'welcome') then
    -- welcome message for a new staff member: sent exactly as HR wrote it
    msg := '🎉 <b>' || tg_esc(private.tg_cut(new.title, 250)) || '</b>' || nl || nl || tg_esc(private.tg_cut(coalesce(new.body, ''), 2200))
      || case when coalesce(new.title_km, '') <> '' or coalesce(new.body_km, '') <> '' then
           nl || nl || '<b>' || tg_esc(private.tg_cut(coalesce(new.title_km, ''), 200)) || '</b>'
           || case when coalesce(new.body_km, '') <> '' then nl || tg_esc(private.tg_cut(new.body_km, 1200)) else '' end
         else '' end;

  elsif k = '' then
    -- Older app version (no kind): today's look
    msg := '🔔 <b>' || tg_esc(private.tg_cut(new.title, 300)) || '</b>'
        || case when coalesce(new.body, '') <> '' then nl || tg_esc(private.tg_cut(new.body, 3000)) else '' end
        || nl || foot;

  else
    -- v23 layout: kind · module, title with reference, details, Khmer, footer
    select * into md from private.tg_module(new.module, new.tbl);
    select x.i, x.e, x.km into icon, kind_en, kind_km from (values
      ('action', '⚠️', 'ACTION NEEDED', 'អ្នកត្រូវចាត់ការ'),
      ('approved', '✅', 'APPROVED / DONE', 'បានអនុម័ត / រួចរាល់'),
      ('rejected', '❌', 'REJECTED / RETURNED', 'បានបដិសេធ / បញ្ជូនមកវិញ'),
      ('reminder', '📅', 'REMINDER', 'ការរំលឹក'),
      ('info', 'ℹ️', 'FOR YOUR INFORMATION', 'សម្រាប់ជាព័ត៌មាន'),
      ('welcome', '🎉', 'WELCOME', 'សូមស្វាគមន៍')
    ) as x (c, i, e, km) where x.c = k;
    if icon is null then icon := 'ℹ️'; kind_en := 'FOR YOUR INFORMATION'; kind_km := 'សម្រាប់ជាព័ត៌មាន'; end if;

    t := coalesce(nullif(btrim(new.title), ''), kind_en);
    t_km := nullif(btrim(coalesce(new.title_km, '')), '');
    if coalesce(btrim(new.ref), '') <> '' then
      if position(btrim(new.ref) in t) = 0 then t := btrim(new.ref) || ' · ' || t; end if;
      if t_km is not null and position(btrim(new.ref) in t_km) = 0 then t_km := btrim(new.ref) || ' · ' || t_km; end if;
    end if;

    -- Project: always number AND name ("DEMO-101 · Tower A Office Fit-out"). If the app sent only the code or the project id, add the name.
    proj := nullif(btrim(coalesce(new.project, '')), '');
    if proj is not null then
      select p.code || ' · ' || p.name into proj
      from public.projects p
      where (p.code = proj or p.id = proj) and coalesce(btrim(p.name), '') <> ''
      order by (p.code = proj) desc limit 1;
      if proj is null then proj := btrim(new.project); end if;
    end if;

    msg := icon || ' <b>' || tg_esc(kind_en) || ' · ' || tg_esc(md.en) || '</b>'
      || nl || '<b>' || tg_esc(private.tg_cut(t, 250)) || '</b>'
      || case when coalesce(btrim(new.body), '') <> '' then nl || tg_esc(private.tg_cut(btrim(new.body), 1200)) else '' end
      || case when proj is not null then nl || 'Project / គម្រោង: ' || tg_esc(private.tg_cut(proj, 150)) else '' end
      || case when coalesce(btrim(new.amount), '') <> '' then nl || 'Amount / ទឹកប្រាក់: <b>' || tg_esc(private.tg_cut(btrim(new.amount), 60)) || '</b>' else '' end
      || case when coalesce(btrim(new.due), '') <> '' then nl || 'Date / កាលបរិច្ឆេទ: ' || tg_esc(private.tg_cut(btrim(new.due), 80)) else '' end
      -- Khmer: always at least the kind and module in Khmer, then the Khmer title and text when the app sent them
      || nl || nl || tg_esc(kind_km) || ' · ' || tg_esc(md.km)
      || case when t_km is not null then nl || '<b>' || tg_esc(private.tg_cut(t_km, 250)) || '</b>' else '' end
      || case when coalesce(btrim(new.body_km), '') <> '' then nl || tg_esc(private.tg_cut(btrim(new.body_km), 1200)) else '' end
      || nl || nl || foot;
  end if;

  -- Telegram takes at most 4096 characters (counted after the <b>/<i> marks and &amp; are read). The cuts above keep every message
  -- under about 3,900, so nothing is cut here (cutting the finished text could break a <b> mark and Telegram would refuse it).
  body := jsonb_build_object('chat_id', btrim(chat), 'text', msg, 'parse_mode', 'HTML', 'disable_web_page_preview', true);
  if coalesce(btrim(app), '') like 'https://%' and new.tbl is not null and new.record_id is not null then
    body := body || jsonb_build_object('reply_markup', jsonb_build_object('inline_keyboard', jsonb_build_array(jsonb_build_array(
      jsonb_build_object('text', 'Open in GID / បើកក្នុង GID', 'url', rtrim(btrim(app), '/') || '/#open=' || new.tbl || ':' || new.record_id)))));
  end if;
  rid := net.http_post(url := 'https://api.telegram.org/bot' || btrim(tok) || '/sendMessage', body := body);
  insert into private.telegram_log (request_id, chat, notification_id) values (rid, btrim(chat), new.id) on conflict do nothing;
  delete from private.telegram_log where at < now() - interval '7 days';
  return new;
exception when others then
  return new; -- a Telegram problem must never stop work in the app
end $$;
drop trigger if exists notifications_telegram on public.notifications;
create trigger notifications_telegram after insert on public.notifications
  for each row execute function public.notify_telegram();

-- The sign-up alert to HR / System Admin / backup admin, now in the new layout (same as update-v20.sql otherwise).
create or replace function public.gid_sign_up(p_login text, p_password text, p_name text, p_note text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; nm text := left(btrim(coalesce(p_name, '')), 100); acc uuid;
begin
  n := private.norm_login(p_login);
  if n.kind is null or nm = '' then
    return jsonb_build_object('ok', false, 'error', 'invalid_login', 'field', case when n.kind is null then 'login' else 'name' end);
  end if;
  if not private.pw_ok(p_password) then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  if exists (select 1 from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)) then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end if;
  begin
    insert into private.accounts (login_phone, login_email, full_name, pass_hash, note, status)
    values (case when n.kind = 'phone' then n.val end, case when n.kind = 'email' then n.val end,
            nm, crypt(p_password, gen_salt('bf', 10)), nullif(left(btrim(coalesce(p_note, '')), 500), ''), 'pending')
    returning id into acc;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end;
  -- Alert HR, System Admin and backup admin (bell + Telegram through the notify_telegram trigger)
  insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, read, at, kind, module, title_km, body_km)
  select st.id, null, 'New account waiting for approval: ' || nm,
         'Signed up with ' || btrim(p_login) || coalesce(' · "' || nullif(left(btrim(coalesce(p_note, '')), 120), '') || '"', '')
           || '. Check who it is, link the staff profile and approve, or reject.',
         'accounts', acc::text, false, now(), 'action', 'people',
         'គណនីថ្មីរង់ចាំការអនុម័ត៖ ' || nm,
         'សូមពិនិត្យថាជានរណា ភ្ជាប់ទៅប្រវត្តិរូបបុគ្គលិក រួចអនុម័ត ឬបដិសេធ។'
  from public.staff st
  where st.left_on is null
    and (private.has_tag(st.tags, 'HR') or private.has_tag(st.tags, 'SYSADMIN') or private.has_tag(st.tags, 'BACKUPADMIN'));
  return jsonb_build_object('ok', true, 'status', 'pending');
end $$;
revoke all on function public.gid_sign_up(text, text, text, text) from public;
grant execute on function public.gid_sign_up(text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

-- =====================================================================================================
-- CHECKS for the lead (do NOT run as part of the update; each is one execute_sql call).
-- =====================================================================================================
-- A. The 03:00 rule (all four must be true):
/*
select private.gid_next_cutoff('2026-11-25 01:30+07') = '2026-11-25 03:00+07' as at_0130_same_night,
       private.gid_next_cutoff('2026-11-25 03:00+07') = '2026-11-26 03:00+07' as at_0300_next_day,
       private.gid_next_cutoff('2026-11-25 03:10+07') = '2026-11-26 03:00+07' as at_0310_next_day,
       private.gid_next_cutoff('2026-12-31 23:59+07') = '2027-01-01 03:00+07' as new_year,
       private.gid_next_cutoff() at time zone 'Asia/Phnom_Penh' as next_cutoff_phnom_penh;
*/
-- B. No open session lasts past the next 03:00 (should be 0):
/*
select count(*) as too_long from private.sessions where revoked_at is null and expires_at > private.gid_next_cutoff();
*/
-- C. A new sign-in ends at the next 03:00 Phnom Penh. Run the TEST block of update-v20.sql first (it leaves TEST accounts),
--    then this; expect ends_local = next 03:00 and pass = true. Then run the CLEANUP block of update-v20.sql.
/*
select s.created_at at time zone 'Asia/Phnom_Penh' as signed_in_local, s.expires_at at time zone 'Asia/Phnom_Penh' as ends_local,
       s.expires_at = private.gid_next_cutoff(s.created_at) as pass
from private.sessions s join private.accounts a on a.id = s.account_id
where a.full_name like 'TEST %' order by s.created_at desc limit 3;
*/
-- D. New columns and table exist:
/*
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'notifications'
          and column_name in ('kind', 'module', 'ref', 'project', 'amount', 'due', 'title_km', 'body_km')) as new_note_columns,   -- 8
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'announcements') as announcement_columns,  -- 11
       (select count(*) from pg_policies where schemaname = 'public' and tablename = 'announcements') as announcement_policies;  -- 1
*/

-- GID Management System - update for version 24: a phone number or email can sign up again after the staff member left
-- or the account was rejected / disabled. Safe to run twice; keeps all data (the old login is kept in old_login_phone / old_login_email).
-- 1. When HR removes a staff member (left_on is set), their account is disabled at once and their sign-ins end.
-- 2. When someone signs up with a phone/email that belongs to a disabled or rejected account (or to someone who left),
--    the old account gives up that login (kept as history) and the new sign-up goes ahead to HR for approval as usual.
--    A login that is waiting for approval or in use by a current staff member still says "already has an account".

alter table private.accounts add column if not exists old_login_phone text;
alter table private.accounts add column if not exists old_login_email text;
alter table private.accounts add column if not exists released_at timestamptz;
-- an account must still have a login, or (once released) its old login kept as history
alter table private.accounts drop constraint if exists accounts_login_set;
alter table private.accounts add constraint accounts_login_set check (login_phone is not null or login_email is not null
  or (released_at is not null and (old_login_phone is not null or old_login_email is not null)));

-- Free a login held by an account that can no longer be used. Returns how many accounts gave it up.
create or replace function private.gid_release_login(p_kind text, p_val text) returns int
language plpgsql security definer set search_path = public, private as $$
declare n int;
begin
  if p_kind is null or coalesce(p_val, '') = '' then return 0; end if;
  with gone as (
    update private.accounts a set
      old_login_phone = coalesce(a.login_phone, a.old_login_phone),
      old_login_email = coalesce(a.login_email, a.old_login_email),
      login_phone = case when p_kind = 'phone' then null else a.login_phone end,
      login_email = case when p_kind = 'email' then null else a.login_email end,
      status = case when a.status in ('active', 'pending') then 'disabled' else a.status end,
      released_at = now()
    where ((p_kind = 'phone' and a.login_phone = p_val) or (p_kind = 'email' and a.login_email = p_val))
      and (a.status in ('rejected', 'disabled')
           or exists (select 1 from public.staff s where s.id = a.staff_id and s.left_on is not null))
    returning a.id)
  select count(*) into n from gone;
  update private.sessions set revoked_at = now()
  where revoked_at is null and account_id in (select id from private.accounts where released_at is not null and login_phone is null and login_email is null);
  return n;
end $$;
revoke all on function private.gid_release_login(text, text) from public, anon, authenticated;

-- 1. Staff member removed -> account disabled, sign-ins ended (history kept)
create or replace function private.staff_left_account() returns trigger
language plpgsql security definer set search_path = public, private as $$
begin
  if new.left_on is not null and old.left_on is null then
    update private.accounts set status = 'disabled', decided_by = 'left company', decided_at = now()
    where staff_id = new.id and status in ('active', 'pending');
    update private.sessions set revoked_at = now()
    where revoked_at is null and account_id in (select id from private.accounts where staff_id = new.id);
  end if;
  return new;
end $$;
revoke all on function private.staff_left_account() from public, anon, authenticated;
drop trigger if exists staff_left_account on public.staff;
create trigger staff_left_account after update of left_on on public.staff
  for each row execute function private.staff_left_account();

-- Staff who already left before this update: disable their accounts now
update private.accounts a set status = 'disabled', decided_by = 'left company', decided_at = now()
where a.status in ('active', 'pending') and exists (select 1 from public.staff s where s.id = a.staff_id and s.left_on is not null);
update private.sessions set revoked_at = now()
where revoked_at is null and account_id in (select id from private.accounts where status = 'disabled');

-- 2. Sign-up: same as update-v23.sql, plus "free the login from an old unusable account first"
create or replace function public.gid_sign_up(p_login text, p_password text, p_name text, p_note text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; nm text := left(btrim(coalesce(p_name, '')), 100); acc uuid;
begin
  n := private.norm_login(p_login);
  if n.kind is null or nm = '' then
    return jsonb_build_object('ok', false, 'error', 'invalid_login', 'field', case when n.kind is null then 'login' else 'name' end);
  end if;
  if not private.pw_ok(p_password) then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  perform private.gid_release_login(n.kind, n.val);   -- v24: a login of someone who left / a rejected or disabled account can be used again
  if exists (select 1 from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)) then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end if;
  begin
    insert into private.accounts (login_phone, login_email, full_name, pass_hash, note, status)
    values (case when n.kind = 'phone' then n.val end, case when n.kind = 'email' then n.val end,
            nm, crypt(p_password, gen_salt('bf', 10)), nullif(left(btrim(coalesce(p_note, '')), 500), ''), 'pending')
    returning id into acc;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end;
  insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, read, at, kind, module, title_km, body_km)
  select st.id, null, 'New account waiting for approval: ' || nm,
         'Signed up with ' || btrim(p_login) || coalesce(' · "' || nullif(left(btrim(coalesce(p_note, '')), 120), '') || '"', '')
           || '. Check who it is, link the staff profile and approve, or reject.',
         'accounts', acc::text, false, now(), 'action', 'people',
         'គណនីថ្មីរង់ចាំការអនុម័ត៖ ' || nm,
         'សូមពិនិត្យថាជានរណា ភ្ជាប់ទៅប្រវត្តិរូបបុគ្គលិក រួចអនុម័ត ឬបដិសេធ។'
  from public.staff st
  where st.left_on is null
    and (private.has_tag(st.tags, 'HR') or private.has_tag(st.tags, 'SYSADMIN') or private.has_tag(st.tags, 'BACKUPADMIN'));
  return jsonb_build_object('ok', true, 'status', 'pending');
end $$;
revoke all on function public.gid_sign_up(text, text, text, text) from public;
grant execute on function public.gid_sign_up(text, text, text, text) to anon, authenticated;

-- Accounts list for HR / admins: same as update-v20.sql, plus the released (old) login
create or replace function public.gid_accounts(p_token text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me text;
begin
  me := private.approver_staff(p_token);
  if me is null then
    return jsonb_build_object('ok', false, 'error', case when private.session_account(p_token) is null then 'no_session' else 'not_allowed' end);
  end if;
  return jsonb_build_object('ok', true, 'accounts', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'full_name', a.full_name, 'login_phone', a.login_phone, 'login_email', a.login_email,
      'old_login_phone', a.old_login_phone, 'old_login_email', a.old_login_email, 'released_at', a.released_at,
      'status', a.status, 'staff_id', a.staff_id, 'note', a.note, 'created_at', a.created_at,
      'decided_by', a.decided_by, 'decided_at', a.decided_at, 'last_sign_in', a.last_sign_in,
      'suggested_staff_id', case when a.status = 'pending' then private.suggest_staff(a.login_phone, a.login_email) end)
      order by a.created_at desc)
    from private.accounts a), '[]'::jsonb));
end $$;
revoke all on function public.gid_accounts(text) from public;
grant execute on function public.gid_accounts(text) to anon, authenticated;

-- An account whose login was given to a new sign-up cannot be enabled again (it has no phone/email to sign in with)
create or replace function public.gid_decide_account(p_token text, p_account_id text, p_action text, p_staff_id text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me text; acc uuid; a private.accounts%rowtype; act text := lower(btrim(coalesce(p_action, ''))); sid text; label text; new_status text;
begin
  me := private.approver_staff(p_token);
  if me is null then
    return jsonb_build_object('ok', false, 'error', case when private.session_account(p_token) is null then 'no_session' else 'not_allowed' end);
  end if;
  if act not in ('approve', 'reject', 'disable', 'enable') then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  begin acc := p_account_id::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'not_found'); end;
  select * into a from private.accounts where id = acc for update;
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if a.id = private.session_account(p_token) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if act in ('approve', 'enable') and a.login_phone is null and a.login_email is null then
    return jsonb_build_object('ok', false, 'error', 'released');   -- v24
  end if;

  if act = 'approve' or (act = 'enable' and a.staff_id is not null) then
    sid := case when act = 'approve' then btrim(coalesce(p_staff_id, '')) else a.staff_id end;
    if not exists (select 1 from public.staff where id = sid and left_on is null) then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if exists (select 1 from private.accounts where staff_id = sid and status = 'active' and id <> a.id) then
      return jsonb_build_object('ok', false, 'error', 'exists');
    end if;
    new_status := 'active';
  elsif act = 'enable' then
    new_status := 'pending';
  elsif act = 'reject' then
    new_status := 'rejected';
  else
    new_status := 'disabled';
  end if;

  begin
    update private.accounts set status = new_status, staff_id = coalesce(sid, staff_id), decided_by = me, decided_at = now(),
      failed_count = case when new_status = 'active' then 0 else failed_count end,
      locked_until = case when new_status = 'active' then null else locked_until end
    where id = a.id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end;
  if new_status in ('rejected', 'disabled') then
    update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;
  end if;

  label := case act when 'approve' then 'Account approved' when 'reject' then 'Account rejected'
                    when 'disable' then 'Account disabled' else 'Account enabled' end;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, label, 'accounts', a.id::text,
          a.full_name || ' · ' || coalesce(a.login_phone, a.login_email, a.old_login_phone, a.old_login_email)
          || case when new_status = 'active' then ' → staff ' || coalesce(sid, a.staff_id) else '' end);
  return jsonb_build_object('ok', true, 'status', new_status);
end $$;
revoke all on function public.gid_decide_account(text, text, text, text) from public;
grant execute on function public.gid_decide_account(text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

-- GID Management System - update for version 25: simple account commands for the owner to run in the Supabase SQL Editor.
-- Each one takes the phone number as people write it (012 345 678, +855 12 345 678) or an email, and answers in plain words.
-- Only the database owner can run them (SQL Editor); the app and the public key cannot. Safe to run twice; changes no data by itself.
--   select * from private.accounts_list();                       -- every account, its status, signed-in devices
--   select * from private.find_staff('sok');                     -- find a staff profile (id / staff number)
--   select private.kick_out('012 345 678');                      -- sign out on every device (can sign in again)
--   select private.block_account('012 345 678');                 -- switch off + sign out
--   select private.unblock_account('012 345 678');               -- switch back on
--   select private.approve_account('012 345 678', 'GID-007');    -- approve a waiting sign-up and link the staff profile
--   select private.add_account('012 345 678', 'Full Name', 'GID-007', 'Temp1234');  -- create an account yourself
--   select private.reset_password('012 345 678', 'Temp1234');    -- temporary password, must change; also unlocks

-- find the account that signs in with this phone/email
create or replace function private.acc_by_login(p_login text) returns uuid
language plpgsql stable set search_path = public, private, extensions as $$
declare n record; r uuid;
begin
  n := private.norm_login(p_login);
  if n.kind is null then return null; end if;
  select id into r from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val);
  return r;
end $$;

-- staff profile from its staff number (GID-007), id (s07) or a unique part of the name
create or replace function private.staff_by_key(p_key text) returns text
language plpgsql stable set search_path = public, private as $$
declare k text := btrim(coalesce(p_key, '')); r text; c int;
begin
  if k = '' then return null; end if;
  select id into r from public.staff where left_on is null and (upper(staff_no) = upper(k) or id = k) limit 1;
  if r is not null then return r; end if;
  select count(*), min(id) into c, r from public.staff where left_on is null and name ilike '%' || k || '%';
  return case when c = 1 then r else null end;
end $$;

create or replace function private.accounts_list()
returns table (name text, sign_in_with text, status text, staff_profile text, staff_number text, signed_up text, last_sign_in text, devices_signed_in int, locked text)
language sql stable set search_path = public, private as $$
  select a.full_name,
         coalesce('0' || substr(a.login_phone, 4), a.login_email, '0' || substr(a.old_login_phone, 4) || ' (released)', a.old_login_email || ' (released)'),
         case a.status when 'pending' then 'WAITING for approval' when 'active' then 'ACTIVE (can sign in)'
                       when 'rejected' then 'REJECTED' when 'disabled' then 'BLOCKED (switched off)' else a.status end,
         s.name, s.staff_no,
         to_char(a.created_at at time zone 'Asia/Phnom_Penh', 'DD Mon YYYY HH24:MI'),
         coalesce(to_char(a.last_sign_in at time zone 'Asia/Phnom_Penh', 'DD Mon YYYY HH24:MI'), 'never'),
         (select count(*)::int from private.sessions x where x.account_id = a.id and x.revoked_at is null and x.expires_at > now()),
         case when a.locked_until > now() then 'LOCKED until ' || to_char(a.locked_until at time zone 'Asia/Phnom_Penh', 'HH24:MI') else '' end
  from private.accounts a left join public.staff s on s.id = a.staff_id
  order by case a.status when 'pending' then 0 when 'active' then 1 else 2 end, a.created_at desc
$$;

create or replace function private.find_staff(p_name text)
returns table (staff_number text, staff_id text, name text, job_title text, has_account text)
language sql stable set search_path = public, private as $$
  select s.staff_no, s.id, s.name, s.title,
         case when exists (select 1 from private.accounts a where a.staff_id = s.id and a.status = 'active') then 'yes, active' else 'no' end
  from public.staff s
  where s.left_on is null and (s.name ilike '%' || btrim(coalesce(p_name, '')) || '%' or upper(coalesce(s.staff_no, '')) = upper(btrim(coalesce(p_name, ''))) or s.id = btrim(coalesce(p_name, '')))
  order by s.name
$$;

create or replace function private.kick_out(p_login text) returns text
language plpgsql set search_path = public, private as $$
declare a uuid := private.acc_by_login(p_login); nm text; n int;
begin
  if a is null then return 'NOT DONE: no account signs in with ' || coalesce(p_login, '') || '. Check the number with: select * from private.accounts_list();'; end if;
  select full_name into nm from private.accounts where id = a;
  update private.sessions set revoked_at = now() where account_id = a and revoked_at is null and expires_at > now();
  get diagnostics n = row_count;
  return 'DONE: ' || nm || ' was signed out on ' || n || ' device(s). They can sign in again with their password.';
end $$;

create or replace function private.block_account(p_login text) returns text
language plpgsql set search_path = public, private as $$
declare a uuid := private.acc_by_login(p_login); nm text;
begin
  if a is null then return 'NOT DONE: no account signs in with ' || coalesce(p_login, '') || '.'; end if;
  update private.accounts set status = 'disabled', decided_by = 'owner (SQL Editor)', decided_at = now() where id = a returning full_name into nm;
  update private.sessions set revoked_at = now() where account_id = a and revoked_at is null;
  return 'DONE: ' || nm || ' is blocked and signed out everywhere. Undo with: select private.unblock_account(''' || p_login || ''');';
end $$;

create or replace function private.unblock_account(p_login text) returns text
language plpgsql set search_path = public, private as $$
declare a uuid := private.acc_by_login(p_login); r private.accounts%rowtype;
begin
  if a is null then return 'NOT DONE: no account signs in with ' || coalesce(p_login, '') || '.'; end if;
  select * into r from private.accounts where id = a;
  if r.staff_id is null then return 'NOT DONE: ' || r.full_name || ' is not linked to a staff profile yet. Use approve_account instead.'; end if;
  if exists (select 1 from public.staff where id = r.staff_id and left_on is not null) then
    return 'NOT DONE: ' || r.full_name || '''s staff profile was removed (left the company). Restore the profile in People first.'; end if;
  if exists (select 1 from private.accounts where staff_id = r.staff_id and status = 'active' and id <> a) then
    return 'NOT DONE: this staff profile already has another active account. Block that one first.'; end if;
  update private.accounts set status = 'active', decided_by = 'owner (SQL Editor)', decided_at = now(), failed_count = 0, locked_until = null where id = a;
  return 'DONE: ' || r.full_name || ' can sign in again.';
end $$;

create or replace function private.approve_account(p_login text, p_staff text) returns text
language plpgsql set search_path = public, private as $$
declare a uuid := private.acc_by_login(p_login); sid text := private.staff_by_key(p_staff); nm text; sn text;
begin
  if a is null then return 'NOT DONE: no account signs in with ' || coalesce(p_login, '') || '.'; end if;
  if sid is null then return 'NOT DONE: staff profile "' || coalesce(p_staff, '') || '" not found (or more than one match). Find it with: select * from private.find_staff(''name'');'; end if;
  if exists (select 1 from private.accounts where staff_id = sid and status = 'active' and id <> a) then
    return 'NOT DONE: this staff profile already has an active account. Block that one first.'; end if;
  update private.accounts set status = 'active', staff_id = sid, decided_by = 'owner (SQL Editor)', decided_at = now(), failed_count = 0, locked_until = null
  where id = a returning full_name into nm;
  select name into sn from public.staff where id = sid;
  return 'DONE: ' || nm || ' is approved and linked to the staff profile ' || sn || '. They can sign in now.';
end $$;

create or replace function private.add_account(p_login text, p_full_name text, p_staff text, p_temp_password text) returns text
language plpgsql set search_path = public, private, extensions as $$
declare n record; sid text := private.staff_by_key(p_staff); sn text;
begin
  n := private.norm_login(p_login);
  if n.kind is null then return 'NOT DONE: "' || coalesce(p_login, '') || '" is not a phone number (e.g. 012 345 678) or an email.'; end if;
  if coalesce(btrim(p_full_name), '') = '' then return 'NOT DONE: write the person''s full name.'; end if;
  if sid is null then return 'NOT DONE: staff profile "' || coalesce(p_staff, '') || '" not found (or more than one match). Find it with: select * from private.find_staff(''name'');'; end if;
  if not private.pw_ok(p_temp_password) then return 'NOT DONE: the temporary password needs at least 8 characters with letters and numbers.'; end if;
  perform private.gid_release_login(n.kind, n.val);
  if private.acc_by_login(p_login) is not null then return 'NOT DONE: ' || p_login || ' already has an account. See it with: select * from private.accounts_list();'; end if;
  if exists (select 1 from private.accounts where staff_id = sid and status = 'active') then
    return 'NOT DONE: this staff profile already has an active account. Block that one first.'; end if;
  insert into private.accounts (login_phone, login_email, full_name, pass_hash, staff_id, status, must_change_password, decided_by, decided_at)
  values (case when n.kind = 'phone' then n.val end, case when n.kind = 'email' then n.val end, btrim(p_full_name),
          crypt(p_temp_password, gen_salt('bf', 10)), sid, 'active', true, 'owner (SQL Editor)', now());
  select name into sn from public.staff where id = sid;
  return 'DONE: account created for ' || btrim(p_full_name) || ' (staff profile ' || sn || '). Give them the temporary password in person; the app will ask them to choose a new one.';
end $$;

create or replace function private.reset_password(p_login text, p_temp_password text) returns text
language plpgsql set search_path = public, private, extensions as $$
declare a uuid := private.acc_by_login(p_login); nm text;
begin
  if a is null then return 'NOT DONE: no account signs in with ' || coalesce(p_login, '') || '.'; end if;
  if not private.pw_ok(p_temp_password) then return 'NOT DONE: the temporary password needs at least 8 characters with letters and numbers.'; end if;
  update private.accounts set pass_hash = crypt(p_temp_password, gen_salt('bf', 10)), must_change_password = true, failed_count = 0, locked_until = null
  where id = a returning full_name into nm;
  update private.sessions set revoked_at = now() where account_id = a and revoked_at is null;
  return 'DONE: ' || nm || ' has a temporary password and is unlocked. Give it to them in person; the app will ask them to choose a new one.';
end $$;

-- owner only: the app (anon key) can never call these
revoke all on function private.acc_by_login(text), private.staff_by_key(text), private.accounts_list(), private.find_staff(text),
  private.kick_out(text), private.block_account(text), private.unblock_account(text), private.approve_account(text, text),
  private.add_account(text, text, text, text), private.reset_password(text, text) from public, anon, authenticated;

-- GID Management System - update for version 26: the pilot with real data.
-- The shared database now opens ONLY for staff signed in with their own account. The app sends the session in the
-- header x-gid-session on every request; each table's policy checks it. The demo passkey no longer uses this database
-- (it runs on sample data in the browser). Safe to run twice. Run it only AFTER the v26 app is live (older app versions
-- do not send the header and would see empty tables).
-- v103 note: the policy loop below skips the GID Chat tables (chat_rooms, chat_members, chat_messages, staff_presence,
-- and since v107 chat_reactions); their rules live only in update-v103.sql / update-v107.sql. Since v112 also push_subscriptions
-- (own rows only, update-v112.sql).

-- Who is signed in on this request (the staff id), or null
create or replace function public.gid_req_staff() returns text
language plpgsql stable security definer set search_path = public, private, extensions as $$
declare t text; a uuid; s text;
begin
  begin
    t := nullif(btrim(current_setting('request.headers', true)::json ->> 'x-gid-session'), '');
  exception when others then return null;
  end;
  if t is null then return null; end if;
  a := private.session_account(t);
  if a is null then return null; end if;
  select staff_id into s from private.accounts where id = a;
  return s;
end $$;
revoke all on function public.gid_req_staff() from public;
grant execute on function public.gid_req_staff() to anon, authenticated;

-- Every app table: signed-in staff only (replaces "demo open access")
-- NOTE (v103, v107): the GID Chat tables (chat_rooms, chat_members, chat_messages, staff_presence, chat_reactions) are skipped here. They have
-- their own member-only rules in update-v103.sql; the broad "signed-in staff" rule would let every staff member read
-- every private chat. Running this file again must never add it back to them.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public'
             and tablename not in ('chat_rooms', 'chat_members', 'chat_messages', 'staff_presence', 'chat_reactions', 'push_subscriptions', 'bid_charts', 'exec_reports') loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "demo open access" on public.%I', t);
    execute format('drop policy if exists "signed-in staff" on public.%I', t);
    execute format('create policy "signed-in staff" on public.%I for all to anon, authenticated using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null)', t);
  end loop;
end $$;

-- Database helpers the app calls directly: signed-in staff only
create or replace function public.device_beat(p_id text, p_staff text, p_name text, p_os text, p_browser text, p_kind text, p_ua text)
returns text language plpgsql security definer set search_path to 'public' as $$
declare st text;
begin
  if public.gid_req_staff() is null then return 'active'; end if;   -- v26: nothing is written for someone not signed in
  select status into st from public.device_sessions where id = p_id;
  if st is not null and st <> 'active' then return st; end if;
  insert into public.device_sessions (id, staff_id, device_name, os, browser, kind, user_agent, first_seen, last_seen, status)
  values (p_id, p_staff, p_name, p_os, p_browser, p_kind, left(p_ua, 300), now(), now(), 'active')
  on conflict (id) do update set staff_id = excluded.staff_id, device_name = excluded.device_name, os = excluded.os, browser = excluded.browser,
    kind = excluded.kind, user_agent = excluded.user_agent, last_seen = now()
  where public.device_sessions.status = 'active';
  return 'active';
end $$;

create or replace function public.telegram_last_result(p_chat text)
returns jsonb language plpgsql security definer set search_path to 'public', 'private' as $$
declare l record; r record;
begin
  if public.gid_req_staff() is null then return jsonb_build_object('state', 'none'); end if;   -- v26
  select * into l from private.telegram_log where chat = btrim(p_chat) order by at desc limit 1;
  if l is null then return jsonb_build_object('state', 'none'); end if;
  select status_code, content, error_msg, timed_out into r from net._http_response where id = l.request_id;
  if not found then return jsonb_build_object('state', 'sending', 'at', l.at); end if;
  return jsonb_build_object('state', case when r.status_code = 200 then 'delivered' else 'failed' end, 'at', l.at, 'status', r.status_code,
    'description', coalesce(case when r.content is not null and left(btrim(r.content), 1) = '{' then (r.content::jsonb)->>'description' end, r.error_msg,
                            case when r.timed_out then 'timed out' end));
exception when others then
  return jsonb_build_object('state', 'unknown', 'description', sqlerrm);
end $$;

-- Photos and PDFs (storage) keep their current rules for the pilot: each file opens only by its own long, random link.
-- Tightening storage is a later step, so that site photo uploads cannot break during the pilot.

notify pgrst, 'reload schema';

-- GID Management System - update for version 27. Safe to run twice; keeps all data.
-- 1. Forgot password: a staff member asks on the sign-in screen; a temporary password goes to the System Admin
--    (email if set up, and Telegram). The old password keeps working until the temporary one is used, so nobody can
--    lock someone else out by asking. The temporary password lasts 24 hours and must be changed at first sign-in.
-- 2. Administrator sign-in: a separate sign-in for System Admin / backup admin accounts only, recorded in the activity log.
-- 3. The System Admin can remove disabled / rejected accounts from the list (kept as history, never deleted).
-- 4. Completed projects can be archived (hidden from the project lists, never deleted).

alter table private.accounts add column if not exists temp_hash text;
alter table private.accounts add column if not exists temp_expires timestamptz;
alter table private.accounts add column if not exists reset_count int;
alter table private.accounts add column if not exists reset_window timestamptz;
alter table private.accounts add column if not exists removed_at timestamptz;
alter table private.accounts add column if not exists removed_by text;
alter table public.projects add column if not exists archived_on date;
alter table public.projects add column if not exists archived_by text;

-- Is this staff member a System Admin or backup admin?
create or replace function private.is_admin_staff(p_staff text) returns boolean
language sql stable security definer set search_path = public, private as $$
  select exists (select 1 from public.staff s where s.id = p_staff and s.left_on is null
                 and (private.has_tag(s.tags, 'SYSADMIN') or private.has_tag(s.tags, 'BACKUPADMIN')))
$$;
revoke all on function private.is_admin_staff(text) from public, anon, authenticated;

-- ---------- 1. sign-in (same as update-v23.sql, plus the temporary password) ----------
create or replace function public.gid_sign_in(p_login text, p_password text, p_device text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; st_left date; st_found boolean; tok text; exp timestamptz; used_temp boolean := false;
begin
  delete from private.sessions where expires_at < now() - interval '7 days';
  n := private.norm_login(p_login);
  if n.kind is not null then
    select * into a from private.accounts
    where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)
    for update;
  end if;
  if a.id is null then
    perform crypt(coalesce(p_password, ''), gen_salt('bf', 10));
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if a.locked_until is not null and a.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'locked',
      'minutes', greatest(1, ceil(extract(epoch from (a.locked_until - now())) / 60)::int));
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    if a.temp_hash is not null and a.temp_expires > now() and crypt(coalesce(p_password, ''), a.temp_hash) = a.temp_hash then
      used_temp := true;   -- v27: the temporary password from "Forgot password"
    else
      if coalesce(a.failed_count, 0) + 1 >= 5 then
        update private.accounts set failed_count = 0, locked_until = now() + interval '15 minutes' where id = a.id;
      else
        update private.accounts set failed_count = coalesce(failed_count, 0) + 1 where id = a.id;
      end if;
      return jsonb_build_object('ok', false, 'error', 'wrong');
    end if;
  end if;
  update private.accounts set failed_count = 0, locked_until = null where id = a.id;
  if a.status <> 'active' then return jsonb_build_object('ok', false, 'error', a.status); end if;
  select true, left_on into st_found, st_left from public.staff where id = a.staff_id;
  if st_found is null or st_left is not null then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;
  if used_temp then
    update private.accounts set pass_hash = a.temp_hash, temp_hash = null, temp_expires = null, must_change_password = true where id = a.id;
    a.must_change_password := true;
  end if;
  tok := encode(gen_random_bytes(32), 'hex');
  exp := private.gid_next_cutoff();
  insert into private.sessions (token_hash, account_id, created_at, expires_at, last_seen, device_id)
  values (private.token_hash(tok), a.id, now(), exp, now(), nullif(left(btrim(coalesce(p_device, '')), 100), ''));
  update private.accounts set last_sign_in = now() where id = a.id;
  return jsonb_build_object('ok', true, 'token', tok, 'staff_id', a.staff_id, 'name', a.full_name,
    'must_change_password', coalesce(a.must_change_password, false), 'expires_at', exp);
end $$;
revoke all on function public.gid_sign_in(text, text, text) from public;
grant execute on function public.gid_sign_in(text, text, text) to anon, authenticated;

-- ---------- 1b. forgot password ----------
-- Settings (set by the owner in the SQL Editor, never in a file): admin_email, email_api_key (Resend), email_from.
create or replace function public.gid_forgot_password(p_login text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; temp text := ''; i int; chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  tok text; app text; em_key text; em_to text; em_from text; who text; staff_name text; sent text := ''; msg text; c record;
begin
  n := private.norm_login(p_login);
  if n.kind is null then return jsonb_build_object('ok', false, 'error', 'invalid_login'); end if;
  select * into a from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val) for update;
  -- The answer is the same whether or not the account exists, so nobody can test which numbers have accounts.
  if a.id is null or a.status <> 'active' then return jsonb_build_object('ok', true); end if;
  -- at most 3 requests an hour for one account
  if a.reset_window is not null and a.reset_window > now() - interval '1 hour' and coalesce(a.reset_count, 0) >= 3 then
    return jsonb_build_object('ok', true);
  end if;
  for i in 1..10 loop temp := temp || substr(chars, 1 + floor(random() * length(chars))::int, 1); end loop;
  temp := temp || (2 + floor(random() * 8))::int::text;   -- always has a number
  update private.accounts set temp_hash = crypt(temp, gen_salt('bf', 10)), temp_expires = now() + interval '24 hours',
    reset_count = case when reset_window is not null and reset_window > now() - interval '1 hour' then coalesce(reset_count, 0) + 1 else 1 end,
    reset_window = case when reset_window is not null and reset_window > now() - interval '1 hour' then reset_window else now() end
  where id = a.id;
  select name into staff_name from public.staff where id = a.staff_id;
  who := coalesce(staff_name, a.full_name) || ' (' || coalesce('0' || substr(a.login_phone, 4), a.login_email) || ')';
  msg := 'Password reset request: ' || who || '. Temporary password: ' || temp
      || ' . It works for 24 hours and must be changed at first sign-in. Check that the request really came from this person, then give it to them in person.';
  -- email to the System Admin (Resend), if set up
  select value into em_key from private.settings where key = 'email_api_key';
  select value into em_to from private.settings where key = 'admin_email';
  select value into em_from from private.settings where key = 'email_from';
  if coalesce(btrim(em_key), '') <> '' and coalesce(btrim(em_to), '') <> '' then
    perform net.http_post(url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || btrim(em_key), 'Content-Type', 'application/json'),
      body := jsonb_build_object('from', coalesce(nullif(btrim(em_from), ''), 'GID Management <onboarding@resend.dev>'), 'to', jsonb_build_array(btrim(em_to)),
        'subject', 'GID: password reset for ' || coalesce(staff_name, a.full_name),
        'text', msg || E'\n\nIf this person did not ask, ignore this email: their current password still works.'));
    sent := 'email';
  end if;
  -- Telegram to every System Admin / backup admin who linked Telegram
  select value into tok from private.settings where key = 'telegram_bot_token';
  if coalesce(btrim(tok), '') <> '' and tok not like 'PASTE%' then
    for c in select telegram_chat_id from public.staff where left_on is null and coalesce(btrim(telegram_chat_id), '') <> ''
             and (private.has_tag(tags, 'SYSADMIN') or private.has_tag(tags, 'BACKUPADMIN')) loop
      perform net.http_post(url := 'https://api.telegram.org/bot' || btrim(tok) || '/sendMessage',
        body := jsonb_build_object('chat_id', btrim(c.telegram_chat_id), 'parse_mode', 'HTML',
          'text', '🔑 <b>PASSWORD RESET · ' || tg_esc(coalesce(staff_name, a.full_name)) || '</b>' || E'\n' || tg_esc(who)
            || E'\nTemporary password: <code>' || temp || '</code>' || E'\nWorks for 24 hours; must be changed at first sign-in.'
            || E'\nCheck it is really them, then give it in person.'));
      sent := case when sent = '' then 'telegram' else sent || '+telegram' end;
    end loop;
  end if;
  -- a record without the password
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), a.staff_id, 'Password reset requested', 'accounts', a.id::text, who || ' · sent to the System Admin by ' || coalesce(nullif(sent, ''), 'nothing (no email or Telegram set up)'));
  return jsonb_build_object('ok', true);
exception when others then
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.gid_forgot_password(text) from public;
grant execute on function public.gid_forgot_password(text) to anon, authenticated;

-- ---------- 2. administrator sign-in ----------
create or replace function public.gid_admin_sign_in(p_login text, p_password text, p_device text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare r jsonb;
begin
  r := public.gid_sign_in(p_login, p_password, p_device);
  if coalesce((r ->> 'ok')::boolean, false) then
    if not private.is_admin_staff(r ->> 'staff_id') then
      update private.sessions set revoked_at = now() where token_hash = private.token_hash(r ->> 'token');
      return jsonb_build_object('ok', false, 'error', 'not_admin');
    end if;
    insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
    values (now(), r ->> 'staff_id', 'Administrator sign-in', 'accounts', r ->> 'staff_id', coalesce(nullif(left(btrim(coalesce(p_device, '')), 60), ''), 'device not named'));
    r := r || jsonb_build_object('admin', true);
  end if;
  return r;
end $$;
revoke all on function public.gid_admin_sign_in(text, text, text) from public;
grant execute on function public.gid_admin_sign_in(text, text, text) to anon, authenticated;

-- ---------- 3. remove disabled / rejected accounts (System Admin / backup admin) ----------
create or replace function public.gid_remove_account(p_token text, p_account_id text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me_acc uuid; me text; a private.accounts%rowtype; acc uuid;
begin
  me_acc := private.session_account(p_token);
  if me_acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select staff_id into me from private.accounts where id = me_acc;
  if not private.is_admin_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  begin acc := p_account_id::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'not_found'); end;
  select * into a from private.accounts where id = acc for update;
  if a.id is null or a.removed_at is not null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if a.status not in ('disabled', 'rejected') then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  update private.accounts set removed_at = now(), removed_by = me,
    old_login_phone = coalesce(login_phone, old_login_phone), old_login_email = coalesce(login_email, old_login_email),
    login_phone = null, login_email = null, released_at = coalesce(released_at, now()), temp_hash = null, temp_expires = null
  where id = a.id;
  update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, 'Account removed', 'accounts', a.id::text, a.full_name || ' · ' || coalesce(a.login_phone, a.login_email, a.old_login_phone, a.old_login_email, ''));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.gid_remove_account(text, text) from public;
grant execute on function public.gid_remove_account(text, text) to anon, authenticated;

-- Accounts list: same as update-v24.sql, without removed accounts
create or replace function public.gid_accounts(p_token text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me text;
begin
  me := private.approver_staff(p_token);
  if me is null then
    return jsonb_build_object('ok', false, 'error', case when private.session_account(p_token) is null then 'no_session' else 'not_allowed' end);
  end if;
  return jsonb_build_object('ok', true, 'can_remove', private.is_admin_staff(me), 'accounts', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'full_name', a.full_name, 'login_phone', a.login_phone, 'login_email', a.login_email,
      'old_login_phone', a.old_login_phone, 'old_login_email', a.old_login_email, 'released_at', a.released_at,
      'status', a.status, 'staff_id', a.staff_id, 'note', a.note, 'created_at', a.created_at,
      'decided_by', a.decided_by, 'decided_at', a.decided_at, 'last_sign_in', a.last_sign_in,
      'suggested_staff_id', case when a.status = 'pending' then private.suggest_staff(a.login_phone, a.login_email) end)
      order by a.created_at desc)
    from private.accounts a where a.removed_at is null), '[]'::jsonb));
end $$;
revoke all on function public.gid_accounts(text) from public;
grant execute on function public.gid_accounts(text) to anon, authenticated;

notify pgrst, 'reload schema';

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

-- GID Management System · Version 30
-- Google Drive for photos and PDFs (OneDrive cannot be set up from Cambodia: no Azure account there).
-- The Google sign-in (refresh token) is kept in private.settings, reachable only by the gid-files helper (service role).
-- Safe to run more than once.

create or replace function public.gid_files_get(p_key text) returns text
language sql stable security definer set search_path = public, private as $$
  select value from private.settings where key = p_key and p_key in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state')
$$;
create or replace function public.gid_files_set(p_key text, p_value text) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  if p_key not in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state') then raise exception 'not allowed'; end if;
  insert into private.settings(key, value) values (p_key, coalesce(p_value, '')) on conflict (key) do update set value = excluded.value;
end $$;
revoke all on function public.gid_files_get(text) from public, anon, authenticated;
revoke all on function public.gid_files_set(text, text) from public, anon, authenticated;
grant execute on function public.gid_files_get(text) to service_role;
grant execute on function public.gid_files_set(text, text) to service_role;

-- GID Management System · Version 33
-- 1. Site reports can be edited by the person who sent them. The edit time is kept (edited_at, edited_by).
-- 2. The location of a sent report can never change: the database keeps the place, distance, time sent, late flag,
--    project, date, session and author of the first send, whatever the app sends.
-- 3. Sign in once: sessions no longer end at 03:00 every night. They last until the person signs out, the System Admin
--    signs the device out, or the account is disabled.
-- Safe to run more than once.

alter table public.daily_reports add column if not exists edited_at timestamptz;
alter table public.daily_reports add column if not exists edited_by text;

create or replace function public.daily_report_keep_place() returns trigger
language plpgsql set search_path = public as $$
begin
  new.lat := old.lat; new.lng := old.lng; new.loc_acc := old.loc_acc; new.distance_m := old.distance_m;
  new.loc_status := old.loc_status; new.loc_note := old.loc_note;
  new.submitted_at := old.submitted_at; new.late := old.late; new.late_minutes := old.late_minutes;
  new.project_id := old.project_id; new.report_date := old.report_date; new.session := old.session;
  new.author_id := old.author_id; new.kind := old.kind;
  return new;
end $$;
drop trigger if exists daily_reports_keep_place on public.daily_reports;
create trigger daily_reports_keep_place before update on public.daily_reports for each row execute function public.daily_report_keep_place();

-- Sign in once: a new sign-in lasts ten years (in practice: until signed out), and open sign-ins are extended the same way.
create or replace function private.gid_next_cutoff(p_at timestamptz default now()) returns timestamptz
language sql stable set search_path = public, private, extensions as $$ select p_at + interval '10 years' $$;
update private.sessions set expires_at = now() + interval '10 years'
where revoked_at is null and expires_at > now();

-- GID Management System · Version 34
-- Site report to the reporter's own Telegram: the gid-files helper (service role only) may read the GID bot key to send
-- the report and its photos to the person who sent it. The key is never sent to a browser. Safe to run more than once.
create or replace function public.gid_files_get(p_key text) returns text
language sql stable security definer set search_path = public, private as $$
  select value from private.settings where key = p_key
    and p_key in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state', 'telegram_bot_token')
$$;
revoke all on function public.gid_files_get(text) from public, anon, authenticated;
grant execute on function public.gid_files_get(text) to service_role;

-- v39 (asked by Jack): a task can be for a project that is not in the system yet: its name is kept in project_name.
alter table public.tasks add column if not exists project_name text;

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

-- v49: one tap = one Telegram send. The gid-files helper keeps a short-lived key per (report, person, report content);
-- a second request for the same unchanged report within 2 minutes is not sent again. Only the helper (service role) uses it.
create table if not exists public.tg_send_lock (key text primary key, at timestamptz not null default now());
alter table public.tg_send_lock enable row level security;
revoke all on public.tg_send_lock from anon, authenticated;

-- v52 (asked by Jack): staff names in Khmer, shown when the app is in Khmer. Names from HR's staff list (Dec 2026).
alter table public.staff add column if not exists name_km text;
update public.staff set name_km = 'ផាន វិបុល' where id = 's01' and coalesce(name_km, '') = '';
update public.staff set name_km = 'សួស ពិសិដ្ឋ' where id = 's02' and coalesce(name_km, '') = '';
update public.staff set name_km = 'គុំ សុភា' where id = 's03' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ឃី សុខឃីម' where id = 's04' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ឈុន ឆៃពិសិដ្ឋ' where id = 's05' and coalesce(name_km, '') = '';
update public.staff set name_km = 'អេង សុភា' where id = 's06' and coalesce(name_km, '') = '';
update public.staff set name_km = 'សែ សុទ្ធសុថាវណ្ណ' where id = 's07' and coalesce(name_km, '') = '';
update public.staff set name_km = 'គំ សុវណ្ណ' where id = 's08' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ចេវ ថុណា' where id = 's09' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ឃន ប៊ុនថាន់' where id = 's10' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ចំរើន វឌ្ឍនៈ' where id = 's11' and coalesce(name_km, '') = '';
update public.staff set name_km = 'គឹម កែវពេជមនិត' where id = 's12' and coalesce(name_km, '') = '';
update public.staff set name_km = 'យឹម ចំរើន' where id = 's13' and coalesce(name_km, '') = '';
update public.staff set name_km = 'មាស ឧត្ដម' where id = 's14' and coalesce(name_km, '') = '';
update public.staff set name_km = 'យិន សុធារៈ' where id = 's15' and coalesce(name_km, '') = '';
update public.staff set name_km = 'វ៉ាយ ថុនា' where id = 's16' and coalesce(name_km, '') = '';
update public.staff set name_km = 'បឿន សម្រស់' where id = 's17' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ស៊ាន ពិសាល' where id = 's18' and coalesce(name_km, '') = '';
update public.staff set name_km = 'បញ្ញា សក្តិវីតា' where id = 's19' and coalesce(name_km, '') = '';
update public.staff set name_km = 'សេង អៈមៈតៈ' where id = 's20' and coalesce(name_km, '') = '';
update public.staff set name_km = 'អ៊ុង រុស្សី' where id = 's21' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ឈឿន សុភាព' where id = 's23' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ម៉ុន បុប្ផាវត្តី' where id = 's24' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ហេង ឆាយរ៉ុង' where id = 's26' and coalesce(name_km, '') = '';
update public.staff set name_km = 'គង់ ស្រីឡែន' where id = 's27' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ចាន់ណា គឹមទី' where id = 's28' and coalesce(name_km, '') = '';
update public.staff set name_km = 'គន្ធោ សុជីវោរ' where id = 's29' and coalesce(name_km, '') = '';
update public.staff set name_km = 'គ្រី ម៉េងឡុង' where id = 's30' and coalesce(name_km, '') = '';
update public.staff set name_km = 'សុវ៉ាត សុផារិទ្ធិ' where id = 's31' and coalesce(name_km, '') = '';
update public.staff set name_km = 'រឿន រ៉ាដា' where id = 's32' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ហង្ស សុខបញ្ញា' where id = 's33' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ចាន់ ស្រីពៅ' where id = 's34' and coalesce(name_km, '') = '';
update public.staff set name_km = 'តាំង ស៊ីវហ្គេក' where id = 's35' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ស៊ូ សោភា' where id = 's36' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ផន ហ្គេកសៀង' where id = 's38' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ប្រាក់ វុទ្ធី' where id = 's39' and coalesce(name_km, '') = '';
update public.staff set name_km = 'បូ ប៊ុនហេង' where id = 's40' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ប៉ុស ដានិត' where id = 's41' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ផាន ជិន' where id = 's42' and coalesce(name_km, '') = '';
update public.staff set name_km = 'លឹម ផល្លា' where id = 's43' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ឈន់ ឈួរ' where id = 's44' and coalesce(name_km, '') = '';
update public.staff set name_km = 'ណា បញ្ញាពេជ្រ' where id = 's45' and coalesce(name_km, '') = '';
-- English spellings as on HR's staff list (Jack, 7 Dec 2026); only changed when the old spelling is still there
update public.staff set name = 'Prak Vuthy' where id = 's39' and name = 'Park Vuthy';
update public.staff set name = 'Savath Sopharith' where id = 's31' and name = 'Sovath Sopharith';
update public.staff set name = 'Eng Sophea' where id = 's06' and name = 'Eng Phea';
update public.staff set name = 'Chomroeun Vatanak' where id = 's11' and name = 'Chom Vathanak';
update public.staff set name = 'Chev Thona' where id = 's09' and name = 'Chev Thuna';
update public.staff set name = 'Meas Oukdom' where id = 's14' and name = 'Meas Oudom';
update public.staff set name = 'Se Sothsothavan' where id = 's07' and name = 'Se Sothavan';
update public.staff set name = 'Kim Keo Pich Monith' where id = 's12' and name = 'Kim Keopichmonith';
update public.staff set name = 'Koemty Channa' where id = 's28' and name = 'Channa Koemty';
update public.staff set name = 'Chhon Chhor' where id = 's44' and name = 'Chhon Chhour';
update public.staff set name = 'Chhun Chhaypiseth' where id = 's05' and name = 'Chhun Chhay Piseth';
update public.staff set name = 'Bo Bunheng' where id = 's40' and name = 'Bo Bun Heng';
update public.staff set name = 'Konthosochivo' where id = 's29' and name = 'Kontho Sochivo';
update public.staff set name = 'Kong Srey Len' where id = 's27' and name = 'Kong Sreylen';

-- v53 (asked by Jack): design daily report in the design team's Telegram form: per project stage, next / pending, issue.
alter table public.daily_reports add column if not exists design_meta jsonb;

-- v55 (approved by Jack): report medals. One row per medal won; the id (md-<staff>-<tier>-<first day of the streak>) stops a second
-- medal (and a second company message) for the same streak, even from two phones at once.
create table if not exists public.medal_awards (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  staff_id text,
  tier text,
  streak_start date,
  days int,
  awarded_on date,
  seen_at timestamptz
);
alter table public.medal_awards enable row level security;
drop policy if exists "signed-in staff" on public.medal_awards;
create policy "signed-in staff" on public.medal_awards for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.medal_awards to anon, authenticated;
revoke delete on public.medal_awards from anon, authenticated;

-- A medal is given only by the winner's own signed-in app, and only Bronze / Gold / Crown; afterwards only "seen" can change.
create or replace function private.medal_awards_guard() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare me text := public.gid_req_staff();
begin
  if me is null then raise exception 'not signed in'; end if;
  if tg_op = 'INSERT' then
    if new.staff_id is distinct from me then raise exception 'a medal is given only by the winner''s own app'; end if;
    if new.tier not in ('bronze', 'gold', 'crown') then raise exception 'unknown medal'; end if;
    if new.id is distinct from ('md-' || new.staff_id || '-' || new.tier || '-' || new.streak_start::text) then raise exception 'medal id does not match'; end if;
  else
    if old.staff_id is distinct from me then raise exception 'only the winner marks a medal as seen'; end if;
    new.id := old.id; new.staff_id := old.staff_id; new.tier := old.tier; new.streak_start := old.streak_start;
    new.days := old.days; new.awarded_on := old.awarded_on; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists medal_awards_guard on public.medal_awards;
create trigger medal_awards_guard before insert or update on public.medal_awards for each row execute function private.medal_awards_guard();

-- The medal message on Telegram: its own heading, English then Khmer (added to the live notify_telegram function once).
do $$
declare def text; add text;
begin
  select pg_get_functiondef('public.notify_telegram()'::regprocedure) into def;
  if position('medal_awards' in def) = 0 and position('elsif new.tbl = ''welcome''' in def) > 0 then
    add := $a$elsif new.tbl = 'medal_awards' then
    msg := '🏅 <b>NEW MEDAL · មេដាយថ្មី</b>' || nl || nl || '<b>' || tg_esc(private.tg_cut(new.title, 250)) || '</b>'
      || case when coalesce(new.body, '') <> '' then nl || tg_esc(private.tg_cut(new.body, 800)) else '' end
      || case when coalesce(new.title_km, '') <> '' then nl || nl || '<b>' || tg_esc(private.tg_cut(new.title_km, 250)) || '</b>' else '' end
      || case when coalesce(new.body_km, '') <> '' then nl || tg_esc(private.tg_cut(new.body_km, 800)) else '' end
      || nl || nl || foot;

  $a$;
    def := replace(def, 'elsif new.tbl = ''welcome''', add || 'elsif new.tbl = ''welcome''');
    execute def;
  end if;
end $$;

-- Role badge (approved by Jack): the GID logo after the name of the MD, Project Managers and QS. Gold for the MD and the GOLD tag
-- (Hang Sokpanha, Taing Sivgech, Savath Sopharith); green for the others. The tag is added once and can be changed in Edit staff.
update public.staff set tags = case when coalesce(btrim(tags), '') = '' then 'GOLD' else tags || ',GOLD' end
where id in ('s31', 's33', 's35') and name in ('Savath Sopharith', 'Hang Sokpanha', 'Taing Sivgech')
  and not ((',' || coalesce(tags, '') || ',') like '%,GOLD,%');

-- v57 (asked by Jack): a site report can be for "Other project" with a typed name (no company project yet).
alter table public.daily_reports add column if not exists project_name text;

-- v58 (approved by Jack): weekly progress report for the client, one per project and week (Monday to Saturday).
create table if not exists public.weekly_reports (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text, week_start date, week_no int, status text, summary text, works text, lookahead text,
  issues jsonb, packages jsonb, planned numeric, actual numeric, safety jsonb, photos jsonb,
  prepared_by text, prepared_at timestamptz, md_reviewed_by text, md_reviewed_at timestamptz, sent_at timestamptz
);
alter table public.weekly_reports enable row level security;
drop policy if exists "signed-in staff" on public.weekly_reports;
create policy "signed-in staff" on public.weekly_reports for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.weekly_reports to anon, authenticated;
revoke delete on public.weekly_reports from anon, authenticated;

-- v59 (asked by Jack): a weekly report can be removed. It is kept (soft delete) and hidden in the app.
alter table public.weekly_reports add column if not exists removed_at timestamptz;
alter table public.weekly_reports add column if not exists removed_by text;
alter table public.weekly_reports add column if not exists removed_reason text;

-- v60: weekly report presentation. Keeps the PM's slide choice, order and own slides on the report.
alter table public.weekly_reports add column if not exists slides jsonb;

-- v62 (asked by Jack): designers say what they do when they have no open task ("I'm available" / "Helping on ...").
-- One row per person and day (id ws-<staff>-<date>). The payables Google Sheet link is kept in private.settings by the gid-files helper.
create table if not exists public.work_status (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  staff_id text, date date, status text, note text, updated_at timestamptz
);
alter table public.work_status enable row level security;
drop policy if exists "signed-in staff" on public.work_status;
create policy "signed-in staff" on public.work_status for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.work_status to anon, authenticated;
revoke delete on public.work_status from anon, authenticated;

-- v62 fix: the gid-files helper may keep the payables Google Sheet link (key payables_sheet) in private.settings
create or replace function public.gid_files_get(p_key text) returns text language sql stable security definer set search_path to 'public', 'private' as $$
  select value from private.settings where key = p_key
    and p_key in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state', 'telegram_bot_token', 'payables_sheet')
$$;
create or replace function public.gid_files_set(p_key text, p_value text) returns void language plpgsql security definer set search_path to 'public', 'private' as $$
begin
  if p_key not in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state', 'payables_sheet') then raise exception 'not allowed'; end if;
  insert into private.settings(key, value) values (p_key, coalesce(p_value, '')) on conflict (key) do update set value = excluded.value;
end $$;

-- v63 (asked by Jack): client claims are IPC (progress) or Milestone (% of the contract value). QS sends straight to Finance.
alter table public.claims add column if not exists claim_type text;
alter table public.claims add column if not exists milestone text;
alter table public.claims add column if not exists pct numeric;

-- v66 (asked by Jack): documents keep the client's answer (A Approved, B Approved with comments, C Revise, D Rejected) set by the
-- Document Controller, the upload date, the revise reason and the transmittal; transmittals send several drawings at once.
alter table public.documents add column if not exists sent_at date;
alter table public.documents add column if not exists sent_by text;
alter table public.documents add column if not exists client_status text;
alter table public.documents add column if not exists client_date date;
alter table public.documents add column if not exists client_comment text;
alter table public.documents add column if not exists client_file text;
alter table public.documents add column if not exists client_by text;
alter table public.documents add column if not exists revise_reason text;
alter table public.documents add column if not exists transmittal_no text;
alter table public.documents add column if not exists reminded_at date;
create table if not exists public.transmittals (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text, no text, sent_on date, to_name text, purpose text, doc_ids jsonb, note text, created_by text
);
alter table public.transmittals enable row level security;
drop policy if exists "signed-in staff" on public.transmittals;
create policy "signed-in staff" on public.transmittals for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.transmittals to anon, authenticated;
revoke delete on public.transmittals from anon, authenticated;

-- v69 (asked by Jack): the transmittal letter is drafted by the app and can be edited before and after Submit;
-- a transmittal can be deleted (soft: removed_at, removed_by, removed_reason; the row is kept).
alter table public.transmittals add column if not exists attn text;
alter table public.transmittals add column if not exists subject text;
alter table public.transmittals add column if not exists body text;
alter table public.transmittals add column if not exists lines jsonb;
alter table public.transmittals add column if not exists edited_at timestamptz;
alter table public.transmittals add column if not exists edited_by text;
alter table public.transmittals add column if not exists removed_at timestamptz;
alter table public.transmittals add column if not exists removed_by text;
alter table public.transmittals add column if not exists removed_reason text;

-- v70 (asked by Jack): Procurement checks stock first and orders the rest without typing a supplier or price;
-- the request is tracked to "Delivered to site"; requests carry photos; the site confirms receipt with photos.
alter table public.requests add column if not exists proc_status text;
alter table public.requests add column if not exists photos jsonb;
alter table public.requests add column if not exists received_note text;
alter table public.requests add column if not exists received_photos jsonb;
alter table public.requests add column if not exists received_by text;
alter table public.requests add column if not exists received_at timestamptz;
alter table public.purchase_orders add column if not exists delivered_photos jsonb;

-- v73 (asked by Jack): site visit report presentations. The slide choice (internal deck order, and what the client may see) is kept on the report.
alter table public.site_visits add column if not exists deck jsonb;

-- v80 (asked by Jack, 12 Dec): daily report reminders on Telegram.
--  * Before the deadline: a reminder to each person who has not sent yet.
--  * After the deadline: one message to the line manager (project PM / Head of Design), every QS and the MD
--    listing who is still missing.
--  Times (Phnom Penh): site Morning 08:30 / 09:15, site End of day 16:45 / 17:30,
--  design Mon-Fri 17:30 / 18:15, design Saturday 11:30 / 12:15. No messages on Sundays, holidays or approved leave.
--  Messages are rows in public.notifications, so the existing trigger notify_telegram sends them to Telegram.
--  Safe to run again.

create extension if not exists pg_cron;

-- approved leave covers this day? (same rule as the app: leave starts on needed_by, counts leave_days working days,
-- Sundays and holidays are skipped)
create or replace function private.gid_on_leave(p_staff text, p_day date) returns boolean
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare r record; d date; left_days int; guard int;
begin
  for r in select needed_by, leave_days from public.requests
           where requester_id = p_staff and type = 'Leave' and status = 'Approved' and needed_by is not null
             and needed_by::date <= p_day and needed_by::date > p_day - 200 loop
    d := r.needed_by::date; left_days := greatest(1, ceil(coalesce(r.leave_days, 1))::int); guard := 0;
    while left_days > 0 and guard < 200 loop
      guard := guard + 1;
      if extract(dow from d) <> 0 and not exists (select 1 from public.holidays h where h.date = d) then
        if d = p_day then return true; end if;
        left_days := left_days - 1;
      end if;
      d := d + 1;
      exit when d > p_day;
    end loop;
  end loop;
  return false;
end $$;

-- active staff who can sign in
create or replace function private.gid_active_staff(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select exists (select 1 from public.staff s join private.accounts a on a.staff_id = s.id
                 where s.id = p_staff and s.left_on is null and a.status = 'active' and a.removed_at is null);
$$;

-- the messages for one step and day (nothing is sent here; used by the sender below and to preview)
-- p_step: site_m_remind, site_m_late, site_e_remind, site_e_late, design_remind, design_late
create or replace function private.gid_report_reminder_rows(p_step text, p_day date)
returns table (id text, to_id text, title text, title_km text, body text, body_km text, kind text, due text)
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
#variable_conflict use_column
declare
  d date := p_day;
  ds text := to_char(p_day, 'DD Mon');
  sess text; sess_km text; deadline text; rec record;
begin
  if extract(dow from d) = 0 or exists (select 1 from public.holidays h where h.date = d) then return; end if;

  if p_step like 'site_%' then
    sess := case when p_step like 'site_m_%' then 'Morning' else 'End of day' end;
    sess_km := case when sess = 'Morning' then 'ពេលព្រឹក' else 'ចុងថ្ងៃ' end;
    deadline := case when sess = 'Morning' then '09:00' else '17:00' end;

    create temp table if not exists _rr_miss (staff_id text, project_id text, code text, staff_name text) on commit drop;
    truncate _rr_miss;
    insert into _rr_miss
    select distinct m.staff_id, p.id, coalesce(p.code, p.name), s.name
    from public.project_members m
    join public.projects p on p.id = m.project_id
    join public.staff s on s.id = m.staff_id
    where coalesce(p.status, '') not in ('Completed', 'Removed') and p.archived_on is null and p.removed_at is null
      and s.groups ilike '%SITE%' and coalesce(s.tags, '') not ilike '%SITEMGR%'
      and private.gid_active_staff(s.id) and not private.gid_on_leave(s.id, d)
      and not exists (select 1 from public.daily_reports r
                      where r.author_id = m.staff_id and r.project_id = p.id and r.report_date = d
                        and coalesce(r.kind, 'Site') <> 'Design' and coalesce(r.session, 'End of day') = sess);

    if p_step like '%_remind' then
      for rec in select staff_id, string_agg(code, ', ' order by code) codes from _rr_miss group by staff_id loop
        id := 'rr-' || to_char(d, 'YYYYMMDD') || '-' || p_step || '-' || rec.staff_id; to_id := rec.staff_id;
        title := 'Please send your ' || sess || ' report'; title_km := 'សូមផ្ញើរបាយការណ៍' || sess_km || 'របស់អ្នក';
        body := rec.codes || ' · deadline ' || deadline; body_km := rec.codes || ' · ត្រឹមម៉ោង ' || deadline;
        kind := 'reminder'; due := ds;
        return next;
      end loop;
    else
      -- line manager = PM(s) of the project; plus every QS and the MD; never the missing person himself
      for rec in
        with rcpt as (
          select x.staff_id miss, x.code, x.staff_name, pm.id to_id
          from _rr_miss x join public.projects p on p.id = x.project_id
          join public.staff pm on pm.left_on is null and (pm.id = p.pm_id or pm.id in (
              select mm.staff_id from public.project_members mm join public.staff ps on ps.id = mm.staff_id
              where mm.project_id = p.id and (mm.role ilike '%project manager%' or ps.groups ilike '%PM%')))
          union
          select x.staff_id, x.code, x.staff_name, q.id from _rr_miss x
          join public.staff q on q.left_on is null and (q.groups ilike '%QS%' or q.tags ilike '%MD%'))
        select to_id, string_agg(code || ' · ' || staff_name, E'\n' order by code, staff_name) lines, count(*) cnt
        from rcpt where to_id <> miss group by to_id loop
        id := 'rr-' || to_char(d, 'YYYYMMDD') || '-' || p_step || '-' || rec.to_id; to_id := rec.to_id;
        title := sess || ' report not sent (' || rec.cnt || ')'; title_km := 'មិនទាន់ផ្ញើរបាយការណ៍' || sess_km || ' (' || rec.cnt || ')';
        body := rec.lines || E'\nDeadline ' || deadline; body_km := rec.lines || E'\nត្រឹមម៉ោង ' || deadline;
        kind := 'action'; due := ds;
        return next;
      end loop;
    end if;

  elsif p_step like 'design_%' then
    deadline := case when extract(dow from d) = 6 then '12:00' else '18:00' end;
    create temp table if not exists _rr_dmiss (staff_id text, staff_name text, is_head boolean) on commit drop;
    truncate _rr_dmiss;
    insert into _rr_dmiss
    select s.id, s.name, coalesce(s.tags, '') ilike '%HEAD%' from public.staff s
    where s.groups ilike '%DESIGN%' and private.gid_active_staff(s.id) and not private.gid_on_leave(s.id, d)
      and not exists (select 1 from public.daily_reports r where r.author_id = s.id and r.report_date = d and r.kind = 'Design');

    if p_step = 'design_remind' then
      for rec in select staff_id from _rr_dmiss loop
        id := 'rr-' || to_char(d, 'YYYYMMDD') || '-' || p_step || '-' || rec.staff_id; to_id := rec.staff_id;
        title := 'Please send your daily work (design report)'; title_km := 'សូមផ្ញើការងារប្រចាំថ្ងៃរបស់អ្នក (របាយការណ៍រចនា)';
        body := 'Deadline ' || deadline; body_km := 'ត្រឹមម៉ោង ' || deadline;
        kind := 'reminder'; due := ds;
        return next;
      end loop;
    else
      -- line manager = Head of Design (for the Head himself: the MD); plus every QS and the MD
      for rec in
        with rcpt as (
          select x.staff_id miss, x.staff_name, h.id to_id from _rr_dmiss x
          join public.staff h on h.left_on is null and h.groups ilike '%DESIGN%' and h.tags ilike '%HEAD%'
          union
          select x.staff_id, x.staff_name, q.id from _rr_dmiss x
          join public.staff q on q.left_on is null and (q.groups ilike '%QS%' or q.tags ilike '%MD%'))
        select to_id, string_agg(staff_name, E'\n' order by staff_name) lines, count(*) cnt
        from rcpt where to_id <> miss group by to_id loop
        id := 'rr-' || to_char(d, 'YYYYMMDD') || '-' || p_step || '-' || rec.to_id; to_id := rec.to_id;
        title := 'Design daily work not sent (' || rec.cnt || ')'; title_km := 'មិនទាន់ផ្ញើការងារប្រចាំថ្ងៃ (រចនា) (' || rec.cnt || ')';
        body := rec.lines || E'\nDeadline ' || deadline; body_km := rec.lines || E'\nត្រឹមម៉ោង ' || deadline;
        kind := 'action'; due := ds;
        return next;
      end loop;
    end if;
  end if;
end $$;

-- the sender (run by the schedules): saves the messages; notify_telegram sends them. Once per person, step and day.
create or replace function private.gid_report_reminders(p_step text) returns int
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare n int;
begin
  insert into public.notifications (id, to_id, actor_id, title, title_km, body, body_km, tbl, record_id, read, at, kind, module, due)
  select r.id, r.to_id, null, r.title, r.title_km, r.body, r.body_km, 'daily_reports', null, false, now(), r.kind, 'daily', r.due
  from private.gid_report_reminder_rows(p_step, (now() at time zone 'Asia/Phnom_Penh')::date) r
  on conflict (id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function private.gid_report_reminder_rows(text, date) from public, anon, authenticated;
revoke all on function private.gid_report_reminders(text) from public, anon, authenticated;
revoke all on function private.gid_on_leave(text, date) from public, anon, authenticated;
revoke all on function private.gid_active_staff(text) from public, anon, authenticated;

-- schedules (cron runs in UTC; Phnom Penh = UTC+7)
do $$
declare j record;
begin
  for j in select jobname from cron.job where jobname like 'gid-rr-%' loop perform cron.unschedule(j.jobname); end loop;
  perform cron.schedule('gid-rr-site-m-remind', '30 1 * * 1-6',  $c$select private.gid_report_reminders('site_m_remind')$c$);
  perform cron.schedule('gid-rr-site-m-late',   '15 2 * * 1-6',  $c$select private.gid_report_reminders('site_m_late')$c$);
  perform cron.schedule('gid-rr-site-e-remind', '45 9 * * 1-6',  $c$select private.gid_report_reminders('site_e_remind')$c$);
  perform cron.schedule('gid-rr-site-e-late',   '30 10 * * 1-6', $c$select private.gid_report_reminders('site_e_late')$c$);
  perform cron.schedule('gid-rr-design-remind', '30 10 * * 1-5', $c$select private.gid_report_reminders('design_remind')$c$);
  perform cron.schedule('gid-rr-design-late',   '15 11 * * 1-5', $c$select private.gid_report_reminders('design_late')$c$);
  perform cron.schedule('gid-rr-design-remind-sat', '30 4 * * 6', $c$select private.gid_report_reminders('design_remind')$c$);
  perform cron.schedule('gid-rr-design-late-sat',   '15 5 * * 6', $c$select private.gid_report_reminders('design_late')$c$);
end $$;

-- v82 (asked by Jack): site assessments (GID site assessment checklist, one house = one assessment), in the Site visits module.
create table if not exists public.site_assessments (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  sa_no text, status text, project_name text, house_no text, house_type text, survey_date date, weather text, surveyed_by text,
  lat numeric, lng numeric, site_visit_id text, items jsonb, extra jsonb, signoff jsonb, author_id text, checked_by text, checked_at timestamptz,
  removed_at timestamptz, removed_by text, removed_reason text
);
alter table public.site_assessments enable row level security;
drop policy if exists "signed-in staff" on public.site_assessments;
create policy "signed-in staff" on public.site_assessments for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.site_assessments to anon, authenticated;
revoke delete on public.site_assessments from anon, authenticated;

-- v83 (asked by Jack): site assessments can have their own floors and scopes ("Preset + custom").
alter table public.site_assessments add column if not exists levels jsonb;
alter table public.site_assessments add column if not exists scopes jsonb;
alter table public.site_assessments add column if not exists project_type text;  -- House / Commercial / Residential

-- GID Management System · update v87: delete a site assessment forever (decided by Jack, 16 Dec 2026)
--   * only the MD or the System Admin (private.gid_can_closeout), only from "Removed assessments" (removed_at set),
--     with a reason. The row is deleted; its photos and signatures are listed in private.file_trash and the
--     gid-files Edge Function (service role) deletes the files, then marks them done.
--   * one activity-log line is written; older activity-log lines of the record are kept (history).
-- Safe to run more than once.

-- files waiting to be deleted by gid-files (refs 'gd:<id>', 'od:<id>' or a Supabase storage URL)
create table if not exists private.file_trash (
  ref text primary key,
  src text not null,
  staff_id text,
  added_at timestamptz default now()
);
revoke all on private.file_trash from public, anon, authenticated;

-- the work itself (not callable from the app; public.gid_sa_delete checks who is asking first)
create or replace function private.gid_sa_delete_do(p_id text, s text, p_reason text)
returns json language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare a public.site_assessments; refs text[]; cnt int;
begin
  select * into a from public.site_assessments where id = p_id for update;
  if a.id is null then raise exception 'not_found'; end if;
  if a.removed_at is null then raise exception 'not_removed'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'no_reason'; end if;

  -- every photo of every item, plus the two signatures (data: pictures were never uploaded, skip them)
  select coalesce(array_agg(distinct r), array[]::text[]) into refs from (
    select ph.v as r
    from jsonb_each(case when jsonb_typeof(a.items) = 'object' then a.items else '{}'::jsonb end) it(k, val)
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(it.val) = 'object' and jsonb_typeof(it.val->'photos') = 'array' then it.val->'photos' else '[]'::jsonb end) ph(v)
    union all select a.signoff->>'gid_sig' where jsonb_typeof(a.signoff) = 'object'
    union all select a.signoff->>'cl_sig'  where jsonb_typeof(a.signoff) = 'object'
  ) x
  where r is not null and btrim(r) <> '' and r not like 'data:%';

  -- a photo that another assessment also uses is never deleted
  insert into private.file_trash (ref, src, staff_id)
  select r, 'sa:' || coalesce(a.sa_no, a.id), s from unnest(refs) r
  where not exists (select 1 from public.site_assessments o where o.id <> p_id
                    and (o.items::text like '%' || to_json(r)::text || '%' or o.signoff::text like '%' || to_json(r)::text || '%'))
  on conflict do nothing;
  cnt := coalesce(array_length(refs, 1), 0);

  delete from public.notifications where record_id = p_id;
  insert into public.audit_log (id, at, actor_id, action, tbl, record_id, summary)
  values (gen_random_uuid()::text, now(), s, 'Deleted forever', 'site_assessments', p_id,
          coalesce(a.sa_no, p_id) || ' deleted forever (' || cnt || ' photos): ' || btrim(p_reason));
  delete from public.site_assessments where id = p_id;
  return json_build_object('ok', true, 'sa_no', a.sa_no, 'photos', cnt);
end $$;

-- called by the app (Removed assessments → Delete forever); only the MD / System Admin of a valid session
create or replace function public.gid_sa_delete(p_id text, p_reason text) returns json
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare s text := public.gid_req_staff();
begin
  if s is null then raise exception 'not_signed_in'; end if;
  if not private.gid_can_closeout(s) then raise exception 'not_allowed'; end if;
  return private.gid_sa_delete_do(p_id, s, p_reason);
end $$;

-- for the gid-files Edge Function only (service role): list files to delete, then mark them done
create or replace function public.gid_file_trash_list(p_limit int default 200)
returns table(ref text, src text) language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select t.ref, t.src from private.file_trash t order by t.added_at, t.ref limit greatest(1, least(coalesce(p_limit, 200), 1000));
$$;
create or replace function public.gid_file_trash_done(p_refs text[]) returns int
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare cnt int;
begin
  delete from private.file_trash where ref = any(coalesce(p_refs, array[]::text[]));
  get diagnostics cnt = row_count;
  return cnt;
end $$;

revoke all on function private.gid_sa_delete_do(text, text, text) from public, anon, authenticated;
revoke all on function public.gid_sa_delete(text, text) from public;
grant execute on function public.gid_sa_delete(text, text) to anon, authenticated;
revoke all on function public.gid_file_trash_list(int) from public, anon, authenticated;
revoke all on function public.gid_file_trash_done(text[]) from public, anon, authenticated;
grant execute on function public.gid_file_trash_list(int) to service_role;
grant execute on function public.gid_file_trash_done(text[]) to service_role;

notify pgrst, 'reload schema';

-- GID Management System · update v88 (asked by Jack, 17 Dec 2026): edit a sent announcement.
-- The app saves the new text and when / who edited it; existing alerts get the new title quietly (Telegram fires only on insert).
-- Safe to run more than once.
alter table public.announcements add column if not exists edited_at timestamptz;
alter table public.announcements add column if not exists edited_by text;
notify pgrst, 'reload schema';

-- GID Management System · update v91 (decided by Jack, 19 Dec 2026): a site "End of day" report can be sent only from 16:00.
-- Why: a site engineer pressed End of day in the morning by mistake; later the real End of day was refused as "already sent".
-- How: the existing insert trigger daily_reports_server_time (new site reports, late_minutes = -1) now refuses an
-- End of day report when the server time in Phnom Penh is before 16:00. The send time is what counts (an offline
-- report sent later is fine). Edits (UPDATE), Design reports, Morning and Overtime reports are not affected.
-- Everything the trigger did before (server send time, report date, late morning flag) is kept exactly.
-- Safe to run more than once.

-- Pure helper (no data read): is the End of day report open at this moment? 16:00 Phnom Penh or later.
create or replace function public.gid_eod_open(at_time timestamptz) returns boolean
language sql stable set search_path = pg_catalog, public as $$
  select ((at_time at time zone 'Asia/Phnom_Penh')::time >= time '16:00');
$$;
grant execute on function public.gid_eod_open(timestamptz) to anon, authenticated;

create or replace function public.daily_report_server_time() returns trigger language plpgsql set search_path = public, pg_catalog as $$
declare loc timestamp; mins int;
begin
  if coalesce(new.kind, 'Site') <> 'Design' and new.late_minutes = -1 then
    -- v91: End of day only from 16:00 Phnom Penh time (server clock).
    if new.session = 'End of day' and not public.gid_eod_open(now()) then
      raise exception 'eod_too_early: End of day report can be sent from 16:00'
        using errcode = 'P0001', hint = 'Send a Morning report now, or send End of day after 16:00.';
    end if;
    loc := now() at time zone 'Asia/Phnom_Penh';
    new.submitted_at := now();
    new.report_date := loc::date;
    mins := extract(hour from loc)::int * 60 + extract(minute from loc)::int - 9 * 60;
    if new.session = 'Morning' and mins >= 0 then new.late := true; new.late_minutes := mins;
    else new.late := false; new.late_minutes := 0; end if;
  end if;
  return new;
end $$;

-- Same trigger as before: BEFORE INSERT only (edits go through daily_reports_keep_place, untouched).
drop trigger if exists daily_reports_server_time on public.daily_reports;
create trigger daily_reports_server_time before insert on public.daily_reports for each row execute function public.daily_report_server_time();

notify pgrst, 'reload schema';

-- v93 (approved by Jack): S-curve plan from the BOQ + weekly ticked progress.
-- Safe to run twice; keeps all data.

-- One row per plan save (app id pv-<project>-<version>). The highest version with no removed_at is the current plan.
-- packages = [{scope, weight, boq_sections:[...], boq_amount, plan_start, plan_end, curve:"s"|"even"}]
-- weekly   = [{week_end:"YYYY-MM-DD" (a Sunday), planned:%}] worked out once at save, so the planned line never moves.
-- No approval step (decided by Jack).
create table if not exists public.plan_versions (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text, version int, reason text, packages jsonb, weekly jsonb, created_by text, removed_at timestamptz
);
create unique index if not exists plan_versions_project_version_uq on public.plan_versions (project_id, version);
alter table public.plan_versions enable row level security;
drop policy if exists "signed-in staff" on public.plan_versions;
create policy "signed-in staff" on public.plan_versions for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.plan_versions to anon, authenticated;
revoke delete on public.plan_versions from anon, authenticated;

-- One row per project and week (app id ps-<project>-<week_end>), cut-off Sunday.
-- packages = [{scope, weight, steps_done:[step keys], progress}]; history = corrections [{at, by, scope, step, from, to, reason}]
create table if not exists public.progress_snapshots (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  project_id text, week_end date, packages jsonb, actual numeric, planned numeric, plan_version int, imported boolean,
  entered_by text, entered_at timestamptz, updated_by text, updated_at timestamptz, history jsonb
);
create unique index if not exists progress_snapshots_project_week_uq on public.progress_snapshots (project_id, week_end);
alter table public.progress_snapshots enable row level security;
drop policy if exists "signed-in staff" on public.progress_snapshots;
create policy "signed-in staff" on public.progress_snapshots for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.progress_snapshots to anon, authenticated;
revoke delete on public.progress_snapshots from anon, authenticated;

-- Protection (security review): a weekly row keeps its project, week and first author; corrections are only added to
-- history, never edited or wiped; updated_by = the signed-in staff member when the request carries a session.
create or replace function public.progress_snapshot_guard() returns trigger
language plpgsql set search_path = public, pg_catalog as $$
declare oh jsonb := coalesce(old.history, '[]'::jsonb); nh jsonb := coalesce(new.history, '[]'::jsonb); n int; i int; who text;
begin
  new.id := old.id; new.created_at := old.created_at;
  new.project_id := old.project_id; new.week_end := old.week_end;
  new.entered_by := old.entered_by; new.entered_at := old.entered_at;
  if jsonb_typeof(oh) <> 'array' then oh := '[]'::jsonb; end if;
  if jsonb_typeof(nh) <> 'array' then raise exception 'history_append_only'; end if;
  n := jsonb_array_length(oh);
  if jsonb_array_length(nh) < n then raise exception 'history_append_only'; end if;
  for i in 0 .. n - 1 loop
    if (nh -> i) is distinct from (oh -> i) then raise exception 'history_append_only'; end if;
  end loop;
  who := public.gid_req_staff();
  if who is not null then new.updated_by := who; end if;
  return new;
end $$;
drop trigger if exists progress_snapshots_guard on public.progress_snapshots;
create trigger progress_snapshots_guard before update on public.progress_snapshots for each row execute function public.progress_snapshot_guard();

-- New weekly row: the author is the signed-in staff member (when the request carries a session), and any history it starts
-- with must be that person's own entries.
create or replace function public.progress_snapshot_new() returns trigger
language plpgsql set search_path = public, pg_catalog as $$
declare who text := public.gid_req_staff(); h jsonb := coalesce(new.history, '[]'::jsonb);
begin
  if new.entered_at is null then new.entered_at := now(); end if;
  if jsonb_typeof(h) <> 'array' then raise exception 'history_forged'; end if;
  if who is not null then
    new.entered_by := who; new.updated_by := who;
    if exists (select 1 from jsonb_array_elements(h) e where jsonb_typeof(e) <> 'object' or (e ->> 'by') is distinct from who) then
      raise exception 'history_forged';
    end if;
  end if;
  new.history := h;
  return new;
end $$;
drop trigger if exists progress_snapshots_new on public.progress_snapshots;
create trigger progress_snapshots_new before insert on public.progress_snapshots for each row execute function public.progress_snapshot_new();

-- New plan version: created_by is the signed-in staff member (when the request carries a session).
create or replace function public.plan_version_new() returns trigger
language plpgsql set search_path = public, pg_catalog as $$
declare who text := public.gid_req_staff();
begin
  if who is not null then new.created_by := who; end if;
  return new;
end $$;
drop trigger if exists plan_versions_new on public.plan_versions;
create trigger plan_versions_new before insert on public.plan_versions for each row execute function public.plan_version_new();

-- Protection (security review): a saved plan version is fully frozen (the planned line never moves; there is no remove
-- feature yet, so removed_at is frozen too). A new plan = a new row with the next version number.
create or replace function public.plan_version_guard() returns trigger
language plpgsql set search_path = public, pg_catalog as $$
begin
  if new.id is distinct from old.id or new.project_id is distinct from old.project_id or new.version is distinct from old.version
     or new.packages is distinct from old.packages or new.weekly is distinct from old.weekly
     or new.created_by is distinct from old.created_by or new.reason is distinct from old.reason
     or new.removed_at is distinct from old.removed_at then
    raise exception 'plan_version_frozen';
  end if;
  new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists plan_versions_guard on public.plan_versions;
create trigger plan_versions_guard before update on public.plan_versions for each row execute function public.plan_version_guard();

notify pgrst, 'reload schema';

-- v100 (bug, Jack): a site report counts for the person whatever project it was sent from
-- (Meas Oukdom: Morning at ORCHID, End of day from "Additional Worker GPP villa" was listed as missing).
CREATE OR REPLACE FUNCTION private.gid_report_reminder_rows(p_step text, p_day date)
 RETURNS TABLE(id text, to_id text, title text, title_km text, body text, body_km text, kind text, due text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'pg_temp'
AS $function$
#variable_conflict use_column
declare
  d date := p_day;
  ds text := to_char(p_day, 'DD Mon');
  sess text; sess_km text; deadline text; rec record;
begin
  if extract(dow from d) = 0 or exists (select 1 from public.holidays h where h.date = d) then return; end if;

  if p_step like 'site_%' then
    sess := case when p_step like 'site_m_%' then 'Morning' else 'End of day' end;
    sess_km := case when sess = 'Morning' then 'ពេលព្រឹក' else 'ចុងថ្ងៃ' end;
    deadline := case when sess = 'Morning' then '09:00' else '17:00' end;

    create temp table if not exists _rr_miss (staff_id text, project_id text, code text, staff_name text) on commit drop;
    truncate _rr_miss;
    insert into _rr_miss
    select distinct m.staff_id, p.id, coalesce(p.code, p.name), s.name
    from public.project_members m
    join public.projects p on p.id = m.project_id
    join public.staff s on s.id = m.staff_id
    where coalesce(p.status, '') not in ('Completed', 'Removed') and p.archived_on is null and p.removed_at is null
      and s.groups ilike '%SITE%' and coalesce(s.tags, '') not ilike '%SITEMGR%'
      and private.gid_active_staff(s.id) and not private.gid_on_leave(s.id, d)
      and not exists (select 1 from public.daily_reports r
                      where r.author_id = m.staff_id and r.report_date = d  -- v100: any project (also a typed "other project")
                        and coalesce(r.kind, 'Site') <> 'Design' and coalesce(r.session, 'End of day') = sess);

    if p_step like '%_remind' then
      for rec in select staff_id, string_agg(code, ', ' order by code) codes from _rr_miss group by staff_id loop
        id := 'rr-' || to_char(d, 'YYYYMMDD') || '-' || p_step || '-' || rec.staff_id; to_id := rec.staff_id;
        title := 'Please send your ' || sess || ' report'; title_km := 'សូមផ្ញើរបាយការណ៍' || sess_km || 'របស់អ្នក';
        body := rec.codes || ' · deadline ' || deadline; body_km := rec.codes || ' · ត្រឹមម៉ោង ' || deadline;
        kind := 'reminder'; due := ds;
        return next;
      end loop;
    else
      for rec in
        with rcpt as (
          select x.staff_id miss, x.code, x.staff_name, pm.id to_id
          from _rr_miss x join public.projects p on p.id = x.project_id
          join public.staff pm on pm.left_on is null and (pm.id = p.pm_id or pm.id in (
              select mm.staff_id from public.project_members mm join public.staff ps on ps.id = mm.staff_id
              where mm.project_id = p.id and (mm.role ilike '%project manager%' or ps.groups ilike '%PM%')))
          union
          select x.staff_id, x.code, x.staff_name, q.id from _rr_miss x
          join public.staff q on q.left_on is null and (q.groups ilike '%QS%' or q.tags ilike '%MD%'))
        select to_id, string_agg(code || ' · ' || staff_name, E'\n' order by code, staff_name) lines, count(*) cnt
        from rcpt where to_id <> miss group by to_id loop
        id := 'rr-' || to_char(d, 'YYYYMMDD') || '-' || p_step || '-' || rec.to_id; to_id := rec.to_id;
        title := sess || ' report not sent (' || rec.cnt || ')'; title_km := 'មិនទាន់ផ្ញើរបាយការណ៍' || sess_km || ' (' || rec.cnt || ')';
        body := rec.lines || E'\nDeadline ' || deadline; body_km := rec.lines || E'\nត្រឹមម៉ោង ' || deadline;
        kind := 'action'; due := ds;
        return next;
      end loop;
    end if;

  elsif p_step like 'design_%' then
    deadline := case when extract(dow from d) = 6 then '12:00' else '18:00' end;
    create temp table if not exists _rr_dmiss (staff_id text, staff_name text, is_head boolean) on commit drop;
    truncate _rr_dmiss;
    insert into _rr_dmiss
    select s.id, s.name, coalesce(s.tags, '') ilike '%HEAD%' from public.staff s
    where s.groups ilike '%DESIGN%' and private.gid_active_staff(s.id) and not private.gid_on_leave(s.id, d)
      and not exists (select 1 from public.daily_reports r where r.author_id = s.id and r.report_date = d and r.kind = 'Design');

    if p_step = 'design_remind' then
      for rec in select staff_id from _rr_dmiss loop
        id := 'rr-' || to_char(d, 'YYYYMMDD') || '-' || p_step || '-' || rec.staff_id; to_id := rec.staff_id;
        title := 'Please send your daily work (design report)'; title_km := 'សូមផ្ញើការងារប្រចាំថ្ងៃរបស់អ្នក (របាយការណ៍រចនា)';
        body := 'Deadline ' || deadline; body_km := 'ត្រឹមម៉ោង ' || deadline;
        kind := 'reminder'; due := ds;
        return next;
      end loop;
    else
      for rec in
        with rcpt as (
          select x.staff_id miss, x.staff_name, h.id to_id from _rr_dmiss x
          join public.staff h on h.left_on is null and h.groups ilike '%DESIGN%' and h.tags ilike '%HEAD%'
          union
          select x.staff_id, x.staff_name, q.id from _rr_dmiss x
          join public.staff q on q.left_on is null and (q.groups ilike '%QS%' or q.tags ilike '%MD%'))
        select to_id, string_agg(staff_name, E'\n' order by staff_name) lines, count(*) cnt
        from rcpt where to_id <> miss group by to_id loop
        id := 'rr-' || to_char(d, 'YYYYMMDD') || '-' || p_step || '-' || rec.to_id; to_id := rec.to_id;
        title := 'Design daily work not sent (' || rec.cnt || ')'; title_km := 'មិនទាន់ផ្ញើការងារប្រចាំថ្ងៃ (រចនា) (' || rec.cnt || ')';
        body := rec.lines || E'\nDeadline ' || deadline; body_km := rec.lines || E'\nត្រឹមម៉ោង ' || deadline;
        kind := 'action'; due := ds;
        return next;
      end loop;
    end if;
  end if;
end $function$;

-- v102 (decided by Jack): the payables Google Sheet has one tab per project. The gid-files helper keeps a short lock
-- (key payables_lock, an ISO time) in private.settings while it rebuilds the sheet, so two rebuilds never run at once.
-- Same two functions as update-v62.sql, with payables_lock added to the allowed keys. Safe to run twice.
create or replace function public.gid_files_get(p_key text) returns text language sql stable security definer set search_path to 'public', 'private' as $$
  select value from private.settings where key = p_key
    and p_key in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state', 'telegram_bot_token', 'payables_sheet', 'payables_lock')
$$;
create or replace function public.gid_files_set(p_key text, p_value text) returns void language plpgsql security definer set search_path to 'public', 'private' as $$
begin
  if p_key not in ('onedrive_refresh', 'onedrive_state', 'gdrive_refresh', 'gdrive_state', 'payables_sheet', 'payables_lock') then raise exception 'not allowed'; end if;
  insert into private.settings(key, value) values (p_key, coalesce(p_value, '')) on conflict (key) do update set value = excluded.value;
end $$;
revoke all on function public.gid_files_get(text) from public, anon, authenticated;
revoke all on function public.gid_files_set(text, text) from public, anon, authenticated;
grant execute on function public.gid_files_get(text) to service_role;
grant execute on function public.gid_files_set(text, text) to service_role;

-- GID Management System · update v103 (decided by Jack, 21 Dec 2026): GID Chat.
-- Rooms: one per project (that project's team, made and kept in step by gid_chat_sync), 1-to-1 chats (private to the two
-- people, gid_chat_direct) and groups (gid_chat_group). Only active members (left_at empty) can read a room; leavers lose access.
-- Messages are not deleted as rows (removed_at); on Delete the text and files are cleared from the shared table and the
-- original is kept only in private.chat_removed (no app access). A Telegram copy goes only to members not online in GID (no presence for 2 minutes),
-- at most one unread alert per room every 5 minutes; @mentions always alert (same 5-minute guard).
-- Safe to run twice; keeps all data.

-- ---------------- Tables ----------------
create table if not exists public.chat_rooms (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  kind text, project_id text, title text, direct_key text, created_by text, removed_at timestamptz
);
create table if not exists public.chat_members (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  room_id text, staff_id text, role text, joined_at timestamptz default now(), left_at timestamptz, last_read_at timestamptz,
  muted boolean default false
);
create table if not exists public.chat_messages (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  room_id text, sender_id text, kind text, body text, attachments jsonb default '[]'::jsonb, record jsonb,
  mentions jsonb default '[]'::jsonb, edited_at timestamptz, removed_at timestamptz
);
-- one row per person (id = staff_id, the database fills both)
create table if not exists public.staff_presence (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  staff_id text, seen_at timestamptz
);
-- (schema.sql makes the tables from data.js, so defaults and keys are also set here)
alter table public.chat_members alter column joined_at set default now();
alter table public.chat_members alter column muted set default false;
alter table public.chat_messages alter column attachments set default '[]'::jsonb;
alter table public.chat_messages alter column mentions set default '[]'::jsonb;
create unique index if not exists chat_rooms_direct_key_uq on public.chat_rooms (direct_key) where direct_key is not null;
create unique index if not exists chat_rooms_project_uq on public.chat_rooms (project_id) where kind = 'project';
create unique index if not exists chat_members_room_staff_uq on public.chat_members (room_id, staff_id);
create index if not exists chat_members_staff_idx on public.chat_members (staff_id) where left_at is null;
create index if not exists chat_messages_room_at_idx on public.chat_messages (room_id, created_at);
create unique index if not exists staff_presence_staff_uq on public.staff_presence (staff_id);
create index if not exists notifications_chat_guard_idx on public.notifications (to_id, record_id, at) where tbl = 'chat_messages';

-- ---------------- Helpers ----------------
-- Is the signed-in caller an active member of this room? (security definer: no policy loop on chat_members)
create or replace function public.gid_chat_member(p_room text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from public.chat_members m join public.chat_rooms r on r.id = m.room_id
                 where m.room_id = p_room and m.staff_id = public.gid_req_staff() and m.left_at is null and r.removed_at is null);
$$;
create or replace function public.gid_chat_admin(p_room text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from public.chat_members m join public.chat_rooms r on r.id = m.room_id
                 where m.room_id = p_room and m.staff_id = public.gid_req_staff() and m.left_at is null and m.role = 'admin'
                   and r.kind = 'group' and r.removed_at is null);
$$;
-- May this staff member use GID Chat? Same rule as the app's canChat: not left, and in at least one group or System Admin / MD.
create or replace function public.gid_chat_can(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from public.staff s
                 where s.id = p_staff and s.left_on is null
                   and (regexp_replace(coalesce(s.groups, ''), '[\s,]', '', 'g') <> ''
                        or (',' || regexp_replace(coalesce(s.tags, ''), '\s', '', 'g') || ',') ~ ',(SYSADMIN|MD),'));
$$;
revoke all on function public.gid_chat_member(text) from public;
revoke all on function public.gid_chat_admin(text) from public;
revoke all on function public.gid_chat_can(text) from public;
grant execute on function public.gid_chat_member(text) to anon, authenticated;
grant execute on function public.gid_chat_admin(text) to anon, authenticated;
grant execute on function public.gid_chat_can(text) to anon, authenticated;

-- Removed messages: the original text / attachments are kept here (history), never in the public table.
-- No grants to anon / authenticated: only the database owner and service role can read it.
create table if not exists private.chat_removed (
  message_id text primary key,
  room_id text, sender_id text, kind text, body text, attachments jsonb, record jsonb, mentions jsonb,
  sent_at timestamptz, edited_at timestamptz, removed_at timestamptz not null default now(), removed_by text
);
revoke all on private.chat_removed from public, anon, authenticated;

-- Copies one message into private.chat_removed just before it is cleared. Only the sender's own, not yet removed message.
-- (Called by the chat_messages trigger; calling it alone only makes a copy, it never changes the message.)
create or replace function public.gid_chat_keep_removed(p_id text) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff();
begin
  if me is null then return; end if;
  insert into private.chat_removed (message_id, room_id, sender_id, kind, body, attachments, record, mentions, sent_at, edited_at, removed_at, removed_by)
  select m.id, m.room_id, m.sender_id, m.kind, m.body, m.attachments, m.record, m.mentions, m.created_at, m.edited_at, now(), me
  from public.chat_messages m where m.id = p_id and m.sender_id = me and m.removed_at is null
  on conflict (message_id) do nothing;
end $$;
revoke all on function public.gid_chat_keep_removed(text) from public;
grant execute on function public.gid_chat_keep_removed(text) to anon, authenticated;

-- Guards below apply to requests from the app (roles anon / authenticated). The gid_chat_* functions run as the owner and are trusted.

-- ---------------- chat_rooms ----------------
create or replace function public.chat_rooms_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff();
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'INSERT' then
    raise exception 'chat_use_rpc';   -- rooms are made only by gid_chat_sync / gid_chat_direct / gid_chat_group
  else
    new.id := old.id; new.created_at := old.created_at; new.kind := old.kind; new.project_id := old.project_id;
    new.direct_key := old.direct_key; new.created_by := old.created_by;   -- only title / removed_at may change
  end if;
  new.title := left(btrim(coalesce(new.title, '')), 80);
  return new;
end $$;
drop trigger if exists chat_rooms_guard on public.chat_rooms;
create trigger chat_rooms_guard before insert or update on public.chat_rooms for each row execute function public.chat_rooms_guard();

-- ---------------- chat_members ----------------
create or replace function public.chat_members_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff(); rk text;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  select kind into rk from public.chat_rooms where id = new.room_id;
  if tg_op = 'INSERT' then
    -- only a group admin adds people (policy checks it); new rows start clean
    if rk is distinct from 'group' or new.staff_id = me then raise exception 'chat_member_denied'; end if;
    if not public.gid_chat_can(new.staff_id) then raise exception 'chat_no_access'; end if;
    if (select count(*) from public.chat_members where room_id = new.room_id and left_at is null) >= 100 then raise exception 'chat_group_too_big'; end if;
    new.role := case when new.role = 'admin' then 'admin' else 'member' end;
    new.joined_at := now(); new.left_at := null; new.last_read_at := null; new.muted := false; new.created_at := now();
    return new;
  end if;
  new.id := old.id; new.created_at := old.created_at; new.room_id := old.room_id; new.staff_id := old.staff_id;
  if old.staff_id = me then
    -- own row: read mark and mute; may leave a group (not come back by himself)
    new.role := old.role; new.joined_at := old.joined_at;
    if new.left_at is distinct from old.left_at then
      if rk <> 'group' or old.left_at is not null or new.left_at is null then raise exception 'chat_member_denied'; end if;
      new.left_at := now();
    end if;
  else
    -- a group admin: add back / remove (left_at) and role only
    new.last_read_at := old.last_read_at; new.muted := old.muted;
    if new.role not in ('admin', 'member') then new.role := old.role; end if;
    if new.left_at is distinct from old.left_at then
      if new.left_at is null then
        -- adding someone back: same checks as a new member
        if not public.gid_chat_can(old.staff_id) then raise exception 'chat_no_access'; end if;
        if (select count(*) from public.chat_members where room_id = old.room_id and left_at is null) >= 100 then raise exception 'chat_group_too_big'; end if;
        new.joined_at := now();
      else new.left_at := now(); new.joined_at := old.joined_at; end if;
    else new.joined_at := old.joined_at; end if;
  end if;
  return new;
end $$;
drop trigger if exists chat_members_guard on public.chat_members;
create trigger chat_members_guard before insert or update on public.chat_members for each row execute function public.chat_members_guard();

-- ---------------- chat_messages ----------------
create or replace function public.chat_messages_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare a jsonb; att jsonb := '[]'::jsonb; rt text;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'INSERT' then
    -- server clock, never the phone's
    new.sender_id := public.gid_req_staff(); new.created_at := now(); new.edited_at := null; new.removed_at := null;
    if new.kind is null then new.kind := 'text'; end if;
    if new.kind not in ('text', 'photo', 'file', 'voice', 'record') then raise exception 'chat_bad_kind'; end if;

    -- attachments: only our own file links (Google Drive gd:, OneDrive od:, small inline image/audio, this project's storage)
    if new.attachments is null or jsonb_typeof(new.attachments) = 'null' then new.attachments := '[]'::jsonb; end if;
    if jsonb_typeof(new.attachments) <> 'array' or jsonb_array_length(new.attachments) > 20 then raise exception 'chat_bad_attachment'; end if;
    for a in select value from jsonb_array_elements(new.attachments) loop
      if jsonb_typeof(a) <> 'object' or jsonb_typeof(a -> 'ref') is distinct from 'string'
         or (a ->> 'ref') !~ '^(gd:|od:|data:(image|audio)/|https://bsqbdfpgsrsostronjyv\.supabase\.co/storage/)'
         or position('..' in (a ->> 'ref')) > 0 then
        raise exception 'chat_bad_attachment';
      end if;
      if a ? 'name' then a := a || jsonb_build_object('name', left(coalesce(a ->> 'name', ''), 200)); end if;
      att := att || jsonb_build_array(a);
    end loop;
    new.attachments := att;

    -- linked record: only requests / site reports / tasks / documents, kept as {tbl, id, label}
    if new.record is not null and jsonb_typeof(new.record) <> 'null' then
      rt := case when jsonb_typeof(new.record) = 'object' then new.record ->> 'tbl' end;
      if rt is null or rt not in ('requests', 'daily_reports', 'tasks', 'documents')
         or jsonb_typeof(new.record -> 'id') is distinct from 'string' then
        raise exception 'chat_bad_record';
      end if;
      new.record := jsonb_build_object('tbl', rt, 'id', left(new.record ->> 'id', 100), 'label', left(coalesce(new.record ->> 'label', ''), 200));
    else
      new.record := null;
    end if;

    -- @mentions: only people who are active members of this room, at most 50
    if new.mentions is null or jsonb_typeof(new.mentions) <> 'array' then new.mentions := '[]'::jsonb; end if;
    new.mentions := coalesce((
      select jsonb_agg(q.sid) from (
        select distinct x.sid from jsonb_array_elements_text(new.mentions) as x(sid)
        join public.chat_members m on m.room_id = new.room_id and m.staff_id = x.sid and m.left_at is null
        limit 50) q), '[]'::jsonb);
  else
    new.id := old.id; new.created_at := old.created_at; new.room_id := old.room_id; new.sender_id := old.sender_id;
    new.kind := old.kind; new.attachments := old.attachments; new.record := old.record; new.mentions := old.mentions;
    if old.removed_at is not null then
      new.removed_at := old.removed_at; new.body := old.body; new.edited_at := old.edited_at;   -- removed stays removed
    elsif new.removed_at is not null then
      -- Delete = the text and files leave the shared table. A private copy is kept (private.chat_removed) for history.
      perform public.gid_chat_keep_removed(old.id);
      new.removed_at := now(); new.body := ''; new.attachments := '[]'::jsonb; new.record := null; new.edited_at := old.edited_at;
    elsif new.body is distinct from old.body then
      new.edited_at := now();
    else
      new.edited_at := old.edited_at;
    end if;
  end if;
  new.body := left(coalesce(new.body, ''), 4000);
  return new;
end $$;
drop trigger if exists chat_messages_guard on public.chat_messages;
create trigger chat_messages_guard before insert or update on public.chat_messages for each row execute function public.chat_messages_guard();

-- ---------------- staff_presence ----------------
create or replace function public.staff_presence_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff();
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'UPDATE' and old.staff_id is distinct from me then raise exception 'presence_denied'; end if;
  new.staff_id := me; new.id := me; new.seen_at := now();
  if tg_op = 'UPDATE' then new.created_at := old.created_at; end if;
  return new;
end $$;
drop trigger if exists staff_presence_guard on public.staff_presence;
create trigger staff_presence_guard before insert or update on public.staff_presence for each row execute function public.staff_presence_guard();

-- ---------------- Access rules (RLS) ----------------
do $$
declare t text;
begin
  foreach t in array array['chat_rooms', 'chat_members', 'chat_messages', 'staff_presence'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "demo open access" on public.%I', t);
    execute format('drop policy if exists "signed-in staff" on public.%I', t);
    execute format('drop policy if exists "chat select" on public.%I', t);
    execute format('drop policy if exists "chat insert" on public.%I', t);
    execute format('drop policy if exists "chat update" on public.%I', t);
    execute format('grant select, insert, update on public.%I to anon, authenticated', t);
    execute format('revoke delete, truncate on public.%I from anon, authenticated', t);
  end loop;
end $$;
-- Rooms are made only by the gid_chat_* functions (they run as the owner): no direct insert from the app.
revoke insert on public.chat_rooms from anon, authenticated;

create policy "chat select" on public.chat_rooms for select to anon, authenticated using (public.gid_chat_member(id));
create policy "chat update" on public.chat_rooms for update to anon, authenticated
  using (public.gid_chat_admin(id)) with check (kind = 'group');

create policy "chat select" on public.chat_members for select to anon, authenticated using (public.gid_chat_member(room_id));
create policy "chat insert" on public.chat_members for insert to anon, authenticated with check (public.gid_chat_admin(room_id));
create policy "chat update" on public.chat_members for update to anon, authenticated
  using ((staff_id = (select public.gid_req_staff()) and public.gid_chat_member(room_id)) or public.gid_chat_admin(room_id))
  with check (staff_id = (select public.gid_req_staff()) or public.gid_chat_admin(room_id));

create policy "chat select" on public.chat_messages for select to anon, authenticated using (public.gid_chat_member(room_id));
create policy "chat insert" on public.chat_messages for insert to anon, authenticated
  with check (public.gid_chat_member(room_id) and sender_id is not distinct from (select public.gid_req_staff()));
create policy "chat update" on public.chat_messages for update to anon, authenticated
  using (sender_id = (select public.gid_req_staff()) and public.gid_chat_member(room_id))
  with check (sender_id = (select public.gid_req_staff()));

create policy "chat select" on public.staff_presence for select to anon, authenticated using ((select public.gid_req_staff()) is not null);
create policy "chat insert" on public.staff_presence for insert to anon, authenticated
  with check ((select public.gid_req_staff()) is not null and staff_id = (select public.gid_req_staff()));
create policy "chat update" on public.staff_presence for update to anon, authenticated
  using (staff_id = (select public.gid_req_staff())) with check (staff_id = (select public.gid_req_staff()));

-- Chat alerts carry message text. Extra (restrictive) rules on notifications that only touch rows with tbl = 'chat_messages';
-- every other alert keeps the normal "signed-in staff" rule. Read: the person it is for, or the sender. Change / delete
-- (mark read): only the person it is for. Insert: never from the app; chat alerts are made only by the chat_message_notify
-- trigger (security definer, runs as the table owner, which is not held back by these rules).
drop policy if exists "chat alerts private" on public.notifications;
drop policy if exists "chat alerts read" on public.notifications;
drop policy if exists "chat alerts change" on public.notifications;
drop policy if exists "chat alerts delete" on public.notifications;
drop policy if exists "chat alerts insert" on public.notifications;
create policy "chat alerts read" on public.notifications as restrictive for select to anon, authenticated
  using (tbl is distinct from 'chat_messages' or to_id = (select public.gid_req_staff()) or actor_id = (select public.gid_req_staff()));
create policy "chat alerts change" on public.notifications as restrictive for update to anon, authenticated
  using (tbl is distinct from 'chat_messages' or to_id = (select public.gid_req_staff()))
  with check (tbl is distinct from 'chat_messages' or to_id = (select public.gid_req_staff()));
create policy "chat alerts delete" on public.notifications as restrictive for delete to anon, authenticated
  using (tbl is distinct from 'chat_messages' or to_id = (select public.gid_req_staff()));
create policy "chat alerts insert" on public.notifications as restrictive for insert to anon, authenticated
  with check (tbl is distinct from 'chat_messages');

-- ---------------- RPCs the app calls ----------------
-- Project rooms: every active project of the caller (PM or team member, or still in its room) gets a room whose members are
-- the project PM + project_members who have not left the company. Returns the caller's project room ids.
create or replace function public.gid_chat_sync() returns setof text
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff(); p record; rid text;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  for p in
    select pr.id, pr.code, pr.name, pr.pm_id from public.projects pr
    where coalesce(pr.status, '') not in ('Completed', 'Removed') and pr.archived_on is null and pr.removed_at is null
      and (pr.pm_id = me
           or exists (select 1 from public.project_members pm where pm.project_id = pr.id and pm.staff_id = me)
           or exists (select 1 from public.chat_rooms r join public.chat_members m on m.room_id = r.id
                      where r.kind = 'project' and r.project_id = pr.id and m.staff_id = me and m.left_at is null))
  loop
    insert into public.chat_rooms (kind, project_id, title, created_by)
    values ('project', p.id, coalesce(nullif(btrim(p.code), ''), p.name), p.pm_id)
    on conflict (project_id) where kind = 'project' do nothing;
    select id into rid from public.chat_rooms where kind = 'project' and project_id = p.id;
    update public.chat_rooms set title = coalesce(nullif(btrim(p.code), ''), p.name), removed_at = null
      where id = rid and (title is distinct from coalesce(nullif(btrim(p.code), ''), p.name) or removed_at is not null);

    with team as (
      select distinct x.sid from (
        select p.pm_id as sid union all select pm.staff_id from public.project_members pm where pm.project_id = p.id) x
      join public.staff s on s.id = x.sid and s.left_on is null
      where x.sid is not null and x.sid <> '')
    insert into public.chat_members (room_id, staff_id, role, joined_at)
    select rid, t.sid, case when t.sid = p.pm_id then 'admin' else 'member' end, now() from team t
    on conflict (room_id, staff_id) do update
      set left_at = null, role = excluded.role,
          joined_at = case when public.chat_members.left_at is not null then now() else public.chat_members.joined_at end
      where public.chat_members.left_at is not null or public.chat_members.role is distinct from excluded.role;

    update public.chat_members m set left_at = now()
    where m.room_id = rid and m.left_at is null
      and not exists (select 1 from public.staff s where s.id = m.staff_id and s.left_on is null
                        and (s.id = p.pm_id or exists (select 1 from public.project_members pm where pm.project_id = p.id and pm.staff_id = s.id)));

    if exists (select 1 from public.chat_members where room_id = rid and staff_id = me and left_at is null) then
      return next rid;
    end if;
  end loop;
  return;
end $$;

-- 1-to-1: find or make the private room of the caller and one other active staff member
create or replace function public.gid_chat_direct(p_other text) returns text
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff(); k text; rid text;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  p_other := btrim(coalesce(p_other, ''));
  if p_other = '' or p_other = me then raise exception 'chat_bad_person'; end if;
  if not public.gid_chat_can(me) then raise exception 'chat_no_access'; end if;
  if not public.gid_chat_can(p_other) then raise exception 'chat_bad_person'; end if;
  k := least(me, p_other) || '|' || greatest(me, p_other);
  insert into public.chat_rooms (kind, direct_key, created_by) values ('direct', k, me)
  on conflict (direct_key) where direct_key is not null do nothing;
  select id into rid from public.chat_rooms where direct_key = k;
  insert into public.chat_members (room_id, staff_id, role, joined_at)
  values (rid, me, 'member', now()), (rid, p_other, 'member', now())
  on conflict (room_id, staff_id) do update set left_at = null where public.chat_members.left_at is not null;
  return rid;
end $$;

-- Group: the caller is admin; members = the listed staff who may use chat (the caller is always added); at most 100 people
create or replace function public.gid_chat_group(p_title text, p_members text[]) returns text
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff(); rid text; t text := left(btrim(coalesce(p_title, '')), 80); ids text[];
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if not public.gid_chat_can(me) then raise exception 'chat_no_access'; end if;
  if t = '' then raise exception 'chat_title_required'; end if;
  select coalesce(array_agg(distinct x), '{}') into ids
  from unnest(coalesce(p_members, '{}')) as x where x is distinct from me and public.gid_chat_can(x);
  if cardinality(ids) + 1 > 100 then raise exception 'chat_group_too_big'; end if;
  insert into public.chat_rooms (kind, title, created_by) values ('group', t, me) returning id into rid;
  insert into public.chat_members (room_id, staff_id, role, joined_at)
  select rid, x, case when x = me then 'admin' else 'member' end, now()
  from unnest(array_append(ids, me)) as x
  on conflict (room_id, staff_id) do nothing;
  return rid;
end $$;

revoke all on function public.gid_chat_sync() from public;
revoke all on function public.gid_chat_direct(text) from public;
revoke all on function public.gid_chat_group(text, text[]) from public;
grant execute on function public.gid_chat_sync() to anon, authenticated;
grant execute on function public.gid_chat_direct(text) to anon, authenticated;
grant execute on function public.gid_chat_group(text, text[]) to anon, authenticated;

-- ---------------- Telegram copy for people not online ----------------
-- One alert row per member who is away (no presence in 2 minutes) and not muted, or who was @mentioned; skipped while the
-- person still has an unread chat alert for this room from the last 5 minutes. notify_telegram then sends it.
create or replace function public.chat_message_notify() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; m record; sname text; ttl text; bd text; a jsonb; mentioned boolean;
begin
  if new.kind = 'system' or new.removed_at is not null then return new; end if;
  select * into r from public.chat_rooms where id = new.room_id;
  if r.id is null or r.removed_at is not null then return new; end if;
  select coalesce(nullif(btrim(name), ''), new.sender_id) into sname from public.staff where id = new.sender_id;
  sname := coalesce(sname, 'GID');
  ttl := '💬 ' || sname || case when r.kind = 'direct' then '' else ' · ' || coalesce(nullif(btrim(r.title), ''), 'Group') end;
  a := case when jsonb_typeof(new.attachments) = 'array' then new.attachments -> 0 end;
  bd := case new.kind
          when 'photo' then '📷 Photo'
          when 'file' then '📎 ' || coalesce(a ->> 'name', 'File')
          when 'voice' then '🎤 Voice message'
          when 'record' then '🔗 ' || coalesce(new.record ->> 'label', 'Record')
          else '' end;
  if coalesce(btrim(new.body), '') <> '' then
    bd := case when bd = '' then left(new.body, 300) else bd || ' · ' || left(new.body, 300 - length(bd)) end;
  end if;
  for m in
    select cm.staff_id, cm.muted, sp.seen_at from public.chat_members cm
    join public.staff s on s.id = cm.staff_id and s.left_on is null
    left join public.staff_presence sp on sp.staff_id = cm.staff_id
    where cm.room_id = new.room_id and cm.left_at is null and cm.staff_id is distinct from new.sender_id
  loop
    mentioned := jsonb_typeof(new.mentions) = 'array' and new.mentions @> to_jsonb(m.staff_id);
    if not mentioned and (coalesce(m.muted, false) or (m.seen_at is not null and m.seen_at > now() - interval '2 minutes')) then continue; end if;
    if exists (select 1 from public.notifications n where n.tbl = 'chat_messages' and n.to_id = m.staff_id and n.record_id = new.room_id
                 and coalesce(n.read, false) = false and n.at > now() - interval '5 minutes') then continue; end if;
    insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, kind, module, read, at, silent)
    values (m.staff_id, new.sender_id, left(ttl, 200), bd, 'chat_messages', new.room_id, 'chat', 'chat', false, now(), false);
  end loop;
  return new;
exception when others then
  return new; -- an alert problem must never stop a message
end $$;
revoke all on function public.chat_message_notify() from public, anon, authenticated;
drop trigger if exists chat_messages_notify on public.chat_messages;
create trigger chat_messages_notify after insert on public.chat_messages for each row execute function public.chat_message_notify();

-- Telegram layout for chat alerts (added to the live notify_telegram function once)
do $$
declare def text; add text;
begin
  select pg_get_functiondef('public.notify_telegram()'::regprocedure) into def;
  if position('''chat_messages''' in def) = 0 and position('elsif new.tbl = ''welcome''' in def) > 0 then
    add := $a$elsif new.tbl = 'chat_messages' then
    msg := '<b>' || tg_esc(private.tg_cut(new.title, 250)) || '</b>'
      || case when coalesce(new.body, '') <> '' then nl || tg_esc(private.tg_cut(new.body, 1500)) else '' end
      || nl || nl || '<i>Reply in GID Chat / ឆ្លើយតបក្នុង GID Chat</i>' || nl || foot;

  $a$;
    def := replace(def, 'elsif new.tbl = ''welcome''', add || 'elsif new.tbl = ''welcome''');
    execute def;
  end if;
exception when undefined_function then null;  -- no Telegram set up on this database
end $$;

-- ---------------- Checks after running (copy and run by hand) ----------------
-- 1) Rules on the chat tables and notifications. Expect: chat_rooms = "chat select" + "chat update" only (no "chat insert",
--    no "signed-in staff" / "demo open access"); chat_members / chat_messages / staff_presence = chat select/insert/update;
--    notifications = "signed-in staff" (permissive) + 4 restrictive "chat alerts …" (read / change / delete / insert).
-- select tablename, policyname, permissive, cmd, roles from pg_policies
--  where schemaname = 'public' and tablename in ('chat_rooms', 'chat_members', 'chat_messages', 'staff_presence', 'notifications')
--  order by tablename, policyname;
--
-- 2) The app cannot insert rooms directly. Expect: no row with privilege_type = 'INSERT'.
-- select grantee, privilege_type from information_schema.role_table_grants
--  where table_schema = 'public' and table_name = 'chat_rooms' and grantee in ('anon', 'authenticated') order by 1, 2;
--
-- 3) notify_telegram has the chat branch exactly once. Expect: chat_branches = 1.
-- select (length(d) - length(replace(d, 'elsif new.tbl = ''chat_messages''', ''))) / length('elsif new.tbl = ''chat_messages''') as chat_branches
--   from (select pg_get_functiondef('public.notify_telegram()'::regprocedure) as d) f;
--
-- 4) The chat alert trigger can still write past the new notifications rules (owner of the function owns the table,
--    or has bypassrls). Expect: same_owner = true or owner_bypass = true.
-- select pg_get_userbyid(p.proowner) as fn_owner, pg_get_userbyid(c.relowner) as table_owner,
--        p.proowner = c.relowner as same_owner, r.rolbypassrls as owner_bypass, c.relforcerowsecurity as forced
--   from pg_proc p, pg_class c, pg_roles r
--  where p.oid = 'public.chat_message_notify()'::regprocedure and c.oid = 'public.notifications'::regclass and r.oid = p.proowner;
--
-- 5) The removed-message copies are private. Expect: no rows.
-- select grantee, privilege_type from information_schema.role_table_grants
--  where table_schema = 'private' and table_name = 'chat_removed' and grantee in ('anon', 'authenticated');

notify pgrst, 'reload schema';

-- GID Management System · update v107 (approved by Jack, 21 Dec 2026): GID Chat stickers + emoji reactions.
-- 1) Stickers: chat_messages kind 'sticker', body = one key a1..a8 / b1..b8 / c1..c8 (no files, no linked record). A sticker
--    cannot be edited (only deleted). The Telegram copy says "🏷 Sticker: <label>".
-- 2) Reactions: table chat_reactions, one row per message + person + emoji. Only members of the room see and add them; a
--    person changes only his own row and only removed_at (toggle off / on). Rows are never deleted. No Telegram alerts.
-- Needs update-v103.sql first. Safe to run twice; keeps all data. Only the two chat functions below are replaced; everything
-- else in them is exactly as in update-v103.sql.

-- ---------------- 1) Stickers: message guard (v103 + sticker rules) ----------------
create or replace function public.chat_messages_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare a jsonb; att jsonb := '[]'::jsonb; rt text;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'INSERT' then
    -- server clock, never the phone's
    new.sender_id := public.gid_req_staff(); new.created_at := now(); new.edited_at := null; new.removed_at := null;
    if new.kind is null then new.kind := 'text'; end if;
    if new.kind not in ('text', 'photo', 'file', 'voice', 'record', 'sticker') then raise exception 'chat_bad_kind'; end if;
    -- v107 sticker: body = one sticker key (set a/b/c, number 1-8, e.g. 'c3'), no files, no linked record
    if new.kind = 'sticker' then
      if coalesce(new.body, '') !~ '^[abcd][1-8]$' then raise exception 'chat_bad_sticker'; end if;
      if new.attachments is not null and jsonb_typeof(new.attachments) <> 'null' and new.attachments <> '[]'::jsonb then raise exception 'chat_bad_sticker'; end if;
      if new.record is not null and jsonb_typeof(new.record) <> 'null' then raise exception 'chat_bad_sticker'; end if;
    end if;

    -- attachments: only our own file links (Google Drive gd:, OneDrive od:, small inline image/audio, this project's storage)
    if new.attachments is null or jsonb_typeof(new.attachments) = 'null' then new.attachments := '[]'::jsonb; end if;
    if jsonb_typeof(new.attachments) <> 'array' or jsonb_array_length(new.attachments) > 20 then raise exception 'chat_bad_attachment'; end if;
    for a in select value from jsonb_array_elements(new.attachments) loop
      if jsonb_typeof(a) <> 'object' or jsonb_typeof(a -> 'ref') is distinct from 'string'
         or (a ->> 'ref') !~ '^(gd:|od:|data:(image|audio)/|https://bsqbdfpgsrsostronjyv\.supabase\.co/storage/)'
         or position('..' in (a ->> 'ref')) > 0 then
        raise exception 'chat_bad_attachment';
      end if;
      if a ? 'name' then a := a || jsonb_build_object('name', left(coalesce(a ->> 'name', ''), 200)); end if;
      att := att || jsonb_build_array(a);
    end loop;
    new.attachments := att;

    -- linked record: only requests / site reports / tasks / documents, kept as {tbl, id, label}
    if new.record is not null and jsonb_typeof(new.record) <> 'null' then
      rt := case when jsonb_typeof(new.record) = 'object' then new.record ->> 'tbl' end;
      if rt is null or rt not in ('requests', 'daily_reports', 'tasks', 'documents')
         or jsonb_typeof(new.record -> 'id') is distinct from 'string' then
        raise exception 'chat_bad_record';
      end if;
      new.record := jsonb_build_object('tbl', rt, 'id', left(new.record ->> 'id', 100), 'label', left(coalesce(new.record ->> 'label', ''), 200));
    else
      new.record := null;
    end if;

    -- @mentions: only people who are active members of this room, at most 50
    if new.mentions is null or jsonb_typeof(new.mentions) <> 'array' then new.mentions := '[]'::jsonb; end if;
    new.mentions := coalesce((
      select jsonb_agg(q.sid) from (
        select distinct x.sid from jsonb_array_elements_text(new.mentions) as x(sid)
        join public.chat_members m on m.room_id = new.room_id and m.staff_id = x.sid and m.left_at is null
        limit 50) q), '[]'::jsonb);
  else
    new.id := old.id; new.created_at := old.created_at; new.room_id := old.room_id; new.sender_id := old.sender_id;
    new.kind := old.kind; new.attachments := old.attachments; new.record := old.record; new.mentions := old.mentions;
    if old.removed_at is not null then
      new.removed_at := old.removed_at; new.body := old.body; new.edited_at := old.edited_at;   -- removed stays removed
    elsif new.removed_at is not null then
      -- Delete = the text and files leave the shared table. A private copy is kept (private.chat_removed) for history.
      perform public.gid_chat_keep_removed(old.id);
      new.removed_at := now(); new.body := ''; new.attachments := '[]'::jsonb; new.record := null; new.edited_at := old.edited_at;
    elsif old.kind = 'sticker' then
      new.body := old.body; new.edited_at := old.edited_at;   -- v107: a sticker cannot be edited into text (only deleted)
    elsif new.body is distinct from old.body then
      new.edited_at := now();
    else
      new.edited_at := old.edited_at;
    end if;
  end if;
  new.body := left(coalesce(new.body, ''), 4000);
  return new;
end $$;
drop trigger if exists chat_messages_guard on public.chat_messages;
create trigger chat_messages_guard before insert or update on public.chat_messages for each row execute function public.chat_messages_guard();

-- ---------------- 1b) Telegram copy: sticker label (v103 + sticker branch) ----------------
create or replace function public.chat_message_notify() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; m record; sname text; ttl text; bd text; a jsonb; mentioned boolean;
begin
  if new.kind = 'system' or new.removed_at is not null then return new; end if;
  select * into r from public.chat_rooms where id = new.room_id;
  if r.id is null or r.removed_at is not null then return new; end if;
  select coalesce(nullif(btrim(name), ''), new.sender_id) into sname from public.staff where id = new.sender_id;
  sname := coalesce(sname, 'GID');
  ttl := '💬 ' || sname || case when r.kind = 'direct' then '' else ' · ' || coalesce(nullif(btrim(r.title), ''), 'Group') end;
  a := case when jsonb_typeof(new.attachments) = 'array' then new.attachments -> 0 end;
  bd := case new.kind
          when 'photo' then '📷 Photo'
          when 'file' then '📎 ' || coalesce(a ->> 'name', 'File')
          when 'voice' then '🎤 Voice message'
          when 'record' then '🔗 ' || coalesce(new.record ->> 'label', 'Record')
          when 'sticker' then '🏷 Sticker: ' || case new.body
            when 'a1' then 'OK boss!' when 'a2' then 'On my way!' when 'a3' then 'So hot!' when 'a4' then 'Done!'
            when 'a5' then 'Rain - stop work' when 'a6' then 'Lunch time!' when 'a7' then 'Need help!' when 'a8' then 'Good morning!'
            when 'b1' then 'Great job!' when 'b2' then 'Thank you!' when 'b3' then 'Let me check' when 'b4' then 'Well done team!'
            when 'b5' then 'Sorry!' when 'b6' then 'Wow!' when 'b7' then 'Hurry up!' when 'b8' then 'Good night!'
            when 'c1' then 'Approved' when 'c2' then 'Checked' when 'c3' then 'Received' when 'c4' then 'Need fix'
            when 'c5' then 'Urgent' when 'c6' then 'Done' when 'c7' then 'On hold' when 'c8' then 'Call me'
            else 'Sticker' end
          else '' end;
  -- (v107: a sticker's body is only its key, so it is not added after the label)
  if coalesce(btrim(new.body), '') <> '' and new.kind is distinct from 'sticker' then
    bd := case when bd = '' then left(new.body, 300) else bd || ' · ' || left(new.body, 300 - length(bd)) end;
  end if;
  for m in
    select cm.staff_id, cm.muted, sp.seen_at from public.chat_members cm
    join public.staff s on s.id = cm.staff_id and s.left_on is null
    left join public.staff_presence sp on sp.staff_id = cm.staff_id
    where cm.room_id = new.room_id and cm.left_at is null and cm.staff_id is distinct from new.sender_id
  loop
    mentioned := jsonb_typeof(new.mentions) = 'array' and new.mentions @> to_jsonb(m.staff_id);
    if not mentioned and (coalesce(m.muted, false) or (m.seen_at is not null and m.seen_at > now() - interval '2 minutes')) then continue; end if;
    if exists (select 1 from public.notifications n where n.tbl = 'chat_messages' and n.to_id = m.staff_id and n.record_id = new.room_id
                 and coalesce(n.read, false) = false and n.at > now() - interval '5 minutes') then continue; end if;
    insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, kind, module, read, at, silent)
    values (m.staff_id, new.sender_id, left(ttl, 200), bd, 'chat_messages', new.room_id, 'chat', 'chat', false, now(), false);
  end loop;
  return new;
exception when others then
  return new; -- an alert problem must never stop a message
end $$;
revoke all on function public.chat_message_notify() from public, anon, authenticated;
drop trigger if exists chat_messages_notify on public.chat_messages;
create trigger chat_messages_notify after insert on public.chat_messages for each row execute function public.chat_message_notify();

-- ---------------- 2) Reactions ----------------
create table if not exists public.chat_reactions (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  room_id text, message_id text, staff_id text, emoji text, removed_at timestamptz
);
create unique index if not exists chat_reactions_msg_staff_emoji_uq on public.chat_reactions (message_id, staff_id, emoji);
create index if not exists chat_reactions_room_idx on public.chat_reactions (room_id, created_at);

-- Insert: the database fills staff_id (the caller), created_at (server clock) and room_id (from the message); the message must
-- exist, be visible to the caller and not be deleted. Update: own row only, and only removed_at (set = now(), cleared = null).
create or replace function public.chat_reactions_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text := public.gid_req_staff(); mr text; mrm timestamptz;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'INSERT' then
    select m.room_id, m.removed_at into mr, mrm from public.chat_messages m where m.id = new.message_id;
    if mr is null or mrm is not null then raise exception 'chat_reaction_no_message'; end if;
    new.emoji := btrim(coalesce(new.emoji, ''));
    if new.emoji !~ '^[^<>[:space:]]{1,16}$' or new.emoji ~ '[[:alpha:]]' then raise exception 'chat_bad_emoji'; end if;
    if (select count(*) from public.chat_reactions r where r.message_id = new.message_id and r.staff_id = me and r.removed_at is null) >= 20 then
      raise exception 'chat_bad_emoji';   -- at most 20 different reactions per person per message
    end if;
    new.staff_id := me; new.room_id := mr; new.created_at := now(); new.removed_at := null;
    return new;
  end if;
  if old.staff_id is distinct from me then raise exception 'chat_reaction_denied'; end if;
  new.id := old.id; new.created_at := old.created_at; new.room_id := old.room_id; new.message_id := old.message_id;
  new.staff_id := old.staff_id; new.emoji := old.emoji;
  if new.removed_at is null then
    if old.removed_at is not null then
      -- toggle back on: only while the message still exists
      if not exists (select 1 from public.chat_messages m where m.id = old.message_id and m.removed_at is null) then
        raise exception 'chat_reaction_no_message';
      end if;
      new.created_at := now();        -- changed time, so other phones see it in the quick check
    end if;
  elsif old.removed_at is null then
    new.removed_at := now();          -- toggle off
    new.created_at := now();
  else
    new.removed_at := old.removed_at; -- already off
  end if;
  return new;
end $$;
drop trigger if exists chat_reactions_guard on public.chat_reactions;
create trigger chat_reactions_guard before insert or update on public.chat_reactions for each row execute function public.chat_reactions_guard();

-- Access rules (RLS): members of the room only (same style as the other chat tables; never the broad "signed-in staff" rule)
alter table public.chat_reactions enable row level security;
drop policy if exists "demo open access" on public.chat_reactions;
drop policy if exists "signed-in staff" on public.chat_reactions;
drop policy if exists "chat select" on public.chat_reactions;
drop policy if exists "chat insert" on public.chat_reactions;
drop policy if exists "chat update" on public.chat_reactions;
drop policy if exists "chat delete" on public.chat_reactions;
grant select, insert, update on public.chat_reactions to anon, authenticated;
revoke delete, truncate on public.chat_reactions from anon, authenticated;

create policy "chat select" on public.chat_reactions for select to anon, authenticated using (public.gid_chat_member(room_id));
create policy "chat insert" on public.chat_reactions for insert to anon, authenticated
  with check (public.gid_chat_member(room_id) and staff_id is not distinct from (select public.gid_req_staff()));
create policy "chat update" on public.chat_reactions for update to anon, authenticated
  using (staff_id = (select public.gid_req_staff()) and public.gid_chat_member(room_id))
  with check (staff_id = (select public.gid_req_staff()));

-- ---------------- Checks after running (copy and run by hand) ----------------
-- 1) Rules on chat_reactions. Expect exactly "chat select", "chat insert", "chat update" (no "signed-in staff",
--    no "demo open access", no delete rule).
-- select tablename, policyname, permissive, cmd, roles from pg_policies
--  where schemaname = 'public' and tablename = 'chat_reactions' order by policyname;
--
-- 2) Grants: anon / authenticated have SELECT, INSERT, UPDATE only (no DELETE, no TRUNCATE).
-- select grantee, privilege_type from information_schema.role_table_grants
--  where table_schema = 'public' and table_name = 'chat_reactions' and grantee in ('anon', 'authenticated') order by 1, 2;
--
-- 3) The guards are in place. Expect 3 rows: chat_messages_guard, chat_messages_notify, chat_reactions_guard.
-- select tgrelid::regclass as tbl, tgname from pg_trigger
--  where not tgisinternal and tgname in ('chat_messages_guard', 'chat_messages_notify', 'chat_reactions_guard') order by 2;
--
-- 4) The new rules are in the live functions. Expect sticker_guard = true, sticker_lock = true, sticker_label = true.
-- select position('chat_bad_sticker' in pg_get_functiondef('public.chat_messages_guard()'::regprocedure)) > 0 as sticker_guard,
--        position('a sticker cannot be edited' in pg_get_functiondef('public.chat_messages_guard()'::regprocedure)) > 0 as sticker_lock,
--        position('Sticker: ' in pg_get_functiondef('public.chat_message_notify()'::regprocedure)) > 0 as sticker_label;
--
-- 5) Guard behaviour without touching data (rolls back). Run as a whole in the SQL editor. The editor runs as the owner,
--    so the guards let it through; this only checks the sticker key pattern and the emoji pattern used by the guards.
--    Expect: c3 true, d1 false, a9 false, 'c3 ' false | 👍 true, 👨‍👩‍👧 true, '<b>' false, 'a b' false, 17 chars false.
-- select 'c3' ~ '^[abcd][1-8]$', 'd1' ~ '^[abc][1-8]$', 'a9' ~ '^[abc][1-8]$', 'c3 ' ~ '^[abc][1-8]$',
--        '👍' ~ '^[^<>[:space:]]{1,16}$', '👨‍👩‍👧' ~ '^[^<>[:space:]]{1,16}$', '<b>' ~ '^[^<>[:space:]]{1,16}$',
--        'a b' ~ '^[^<>[:space:]]{1,16}$', repeat('x', 17) ~ '^[^<>[:space:]]{1,16}$';
--
-- 6) Real app test (needs a signed-in app session, so do it from the app): send a sticker 'c3' → appears; send kind 'sticker'
--    body 'hello' → error chat_bad_sticker; react 👍 twice → second insert fails on the unique key (the app must update
--    removed_at instead); react to a deleted message → chat_reaction_no_message; change someone else's reaction → no row
--    changed (the update rule hides other people's rows).

notify pgrst, 'reload schema';

-- GID Management System · update v108 (asked by Jack, 22 Dec 2026): sticker set D "Team" (GID staff 3D avatars, d1..d8).
-- Changes only the sticker key pattern in chat_messages_guard ([abc] -> [abcd]) and adds the d1..d8 labels to the Telegram
-- copy in chat_message_notify. Everything else in both functions stays as in update-v107.sql. Safe to run twice.
do $$
declare def text;
begin
  def := pg_get_functiondef('public.chat_messages_guard()'::regprocedure);
  if position('^[abc][1-8]$' in def) > 0 then execute replace(def, '^[abc][1-8]$', '^[abcd][1-8]$'); end if;
  def := pg_get_functiondef('public.chat_message_notify()'::regprocedure);
  if position('''d1''' in def) = 0 then
    execute replace(def, $o$when 'c1' then 'Approved'$o$,
      $n$when 'd1' then 'OK boss!' when 'd2' then 'Thank you!' when 'd3' then 'On my way!' when 'd4' then 'Done!'
            when 'd5' then 'Good morning!' when 'd6' then 'Let me check' when 'd7' then 'Lunch time!' when 'd8' then 'Great job!'
            when 'c1' then 'Approved'$n$);
  end if;
end $$;
-- Check: expect true, true, 1
-- select position('^[abcd][1-8]$' in pg_get_functiondef('public.chat_messages_guard()'::regprocedure)) > 0,
--        position('''d8'' then ''Great job!''' in pg_get_functiondef('public.chat_message_notify()'::regprocedure)) > 0,
--        (select count(*) from pg_trigger where tgname = 'chat_messages_guard');

-- GID Management System · update v112 (asked by Jack, 22 Dec 2026): Web Push, step 2 of notifications.
-- Pop-ups and the app icon number on phones and computers even when GID is closed.
--   - public.push_subscriptions: one row per browser/device that said "yes" to notifications. A person sees only his own rows;
--     the app never writes the table directly: it calls gid_push_subscribe / gid_push_unsubscribe.
--   - Each subscription is tied to the sign-in session that made it (private.push_links). When that session ends (Sign out,
--     the System Admin signs the device out, account disabled, staff left) the device gets no more pop-ups.
--   - Trigger notifications_push: after a new notification (not silent, with a person) → pg_net → Edge Function gid-push /send.
--     It never blocks or fails the insert. Only called when that person has a device and push is set up.
--   - Keys in private.settings (never readable by the app): push_hook_secret (made here, random, never shown),
--     vapid_public / vapid_private (made by gid-push /setup), push_subject (optional, "mailto:..." or https URL).
-- Safe to run twice; keeps all data.

create extension if not exists pg_net;
create schema if not exists private;
revoke all on schema private from anon, authenticated;
create table if not exists private.settings (key text primary key, value text);
revoke all on private.settings from anon, authenticated;

-- ---------------- Table ----------------
create table if not exists public.push_subscriptions (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  staff_id text, endpoint text, p256dh text, auth text, ua text, last_ok_at timestamptz, removed_at timestamptz
);
alter table public.push_subscriptions add column if not exists staff_id text;
alter table public.push_subscriptions add column if not exists endpoint text;
alter table public.push_subscriptions add column if not exists p256dh text;
alter table public.push_subscriptions add column if not exists auth text;
alter table public.push_subscriptions add column if not exists ua text;
alter table public.push_subscriptions add column if not exists last_ok_at timestamptz;
alter table public.push_subscriptions add column if not exists removed_at timestamptz;
create unique index if not exists push_subscriptions_endpoint_uq on public.push_subscriptions (endpoint);
create index if not exists push_subscriptions_staff_idx on public.push_subscriptions (staff_id) where removed_at is null;

-- which sign-in session made each subscription (sha256 of the session token, like private.sessions.token_hash)
create table if not exists private.push_links (endpoint text primary key, token_hash text not null, at timestamptz not null default now());
-- each notification is pushed once (a repeated /send call does nothing)
create table if not exists private.push_sent (notification_id text primary key, at timestamptz not null default now());
revoke all on private.push_links from public, anon, authenticated;
revoke all on private.push_sent from public, anon, authenticated;

-- the hook secret between the database and gid-push: random, made once, never shown
insert into private.settings (key, value)
values ('push_hook_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

-- ---------------- Helpers ----------------
-- Only real browser push services (same list as isPushEndpoint in supabase/functions/gid-push/webpush.js)
create or replace function private.gid_push_endpoint_ok(p text) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(p is not null and length(p) < 1000 and p !~ '\s'
    and p ~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)(:443)?/', false)
$$;
-- Is p_hook the hook secret? (compares digests)
create or replace function private.gid_push_hook_ok(p_hook text) returns boolean
language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select coalesce(length(p_hook) >= 32 and exists (
    select 1 from private.settings where key = 'push_hook_secret' and length(btrim(value)) >= 32
      and sha256(convert_to(btrim(value), 'UTF8')) = sha256(convert_to(p_hook, 'UTF8'))), false)
$$;
revoke all on function private.gid_push_endpoint_ok(text) from public, anon, authenticated;
revoke all on function private.gid_push_hook_ok(text) from public, anon, authenticated;

-- ---------------- Guard ----------------
create or replace function public.push_subscriptions_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.gid_push_endpoint_ok(new.endpoint) then raise exception 'push_bad_endpoint'; end if;
  if current_user in ('anon', 'authenticated') then
    -- (no write grants for the app; kept in case grants change) the row is always the caller's, server clock
    if tg_op = 'INSERT' then
      new.staff_id := public.gid_req_staff(); new.created_at := now(); new.last_ok_at := null;
    else
      new.id := old.id; new.created_at := old.created_at; new.staff_id := old.staff_id; new.endpoint := old.endpoint; new.last_ok_at := old.last_ok_at;
    end if;
    if new.staff_id is null or new.staff_id is distinct from public.gid_req_staff() then raise exception 'not_signed_in'; end if;
  end if;
  new.ua := left(new.ua, 300);
  return new;
end $$;
drop trigger if exists push_subscriptions_guard on public.push_subscriptions;
create trigger push_subscriptions_guard before insert or update on public.push_subscriptions
  for each row execute function public.push_subscriptions_guard();

-- ---------------- Access rules: own rows, read only ----------------
-- (update-v26.sql skips this table, so running it again never adds the broad "signed-in staff" rule; the restrictive
--  rule below keeps it own-rows-only even if it did.)
alter table public.push_subscriptions enable row level security;
drop policy if exists "demo open access" on public.push_subscriptions;
drop policy if exists "signed-in staff" on public.push_subscriptions;
drop policy if exists "push own read" on public.push_subscriptions;
drop policy if exists "push own only" on public.push_subscriptions;
create policy "push own read" on public.push_subscriptions for select to anon, authenticated
  using (staff_id = (select public.gid_req_staff()));
create policy "push own only" on public.push_subscriptions as restrictive for all to anon, authenticated
  using (staff_id = (select public.gid_req_staff())) with check (staff_id = (select public.gid_req_staff()));
revoke all on public.push_subscriptions from anon, authenticated;
grant select on public.push_subscriptions to anon, authenticated;

-- ---------------- App functions ----------------
-- Save this browser's subscription for the signed-in person. Re-subscribing moves the endpoint to the current person
-- and the current session. At most 10 live devices per person (the least recently used extra ones are switched off).
-- Returns {ok:true, id} or {ok:false, error: not_signed_in | bad_endpoint | bad_key}.
create or replace function public.gid_push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_ua text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); tok text; sid text;
  e text := btrim(coalesce(p_endpoint, '')); k text := btrim(coalesce(p_p256dh, '')); a text := btrim(coalesce(p_auth, ''));
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  begin
    tok := nullif(btrim(current_setting('request.headers', true)::json ->> 'x-gid-session'), '');
  exception when others then tok := null;
  end;
  if tok is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if not private.gid_push_endpoint_ok(e) then return jsonb_build_object('ok', false, 'error', 'bad_endpoint'); end if;
  if k !~ '^[A-Za-z0-9_+/=-]{80,100}$' or a !~ '^[A-Za-z0-9_+/=-]{16,32}$' then return jsonb_build_object('ok', false, 'error', 'bad_key'); end if;
  insert into public.push_subscriptions as s (staff_id, endpoint, p256dh, auth, ua, removed_at)
  values (me, e, k, a, left(coalesce(p_ua, ''), 300), null)
  on conflict (endpoint) do update set staff_id = excluded.staff_id, p256dh = excluded.p256dh, auth = excluded.auth,
    ua = excluded.ua, removed_at = null,
    last_ok_at = case when s.staff_id = excluded.staff_id then s.last_ok_at end
  returning s.id into sid;
  insert into private.push_links (endpoint, token_hash, at) values (e, private.token_hash(tok), now())
  on conflict (endpoint) do update set token_hash = excluded.token_hash, at = now();
  update public.push_subscriptions set removed_at = now()
  where id in (select x.id from public.push_subscriptions x where x.staff_id = me and x.removed_at is null
               order by greatest(x.last_ok_at, x.created_at) desc nulls last offset 10);
  return jsonb_build_object('ok', true, 'id', sid);
end $$;

-- Switch off pop-ups on this browser (only the caller's own row). Returns {ok, removed: 0|1}.
create or replace function public.gid_push_unsubscribe(p_endpoint text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); n int;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  update public.push_subscriptions set removed_at = now()
  where endpoint = btrim(coalesce(p_endpoint, '')) and staff_id = me and removed_at is null;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'removed', n);
end $$;

-- The VAPID public key the browser needs to subscribe (null when push is not set up, or no session)
create or replace function public.gid_push_public_key() returns text
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if public.gid_req_staff() is null then return null; end if;
  return (select nullif(btrim(value), '') from private.settings where key = 'vapid_public');
end $$;

revoke all on function public.gid_push_subscribe(text, text, text, text) from public;
revoke all on function public.gid_push_unsubscribe(text) from public;
revoke all on function public.gid_push_public_key() from public;
grant execute on function public.gid_push_subscribe(text, text, text, text) to anon, authenticated;
grant execute on function public.gid_push_unsubscribe(text) to anon, authenticated;
grant execute on function public.gid_push_public_key() to anon, authenticated;

-- ---------------- gid-push Edge Function only (service role + hook secret) ----------------
create or replace function public.gid_push_setup_state(p_hook text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare pub text; prv text;
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  select nullif(btrim(value), '') into pub from private.settings where key = 'vapid_public';
  select nullif(btrim(value), '') into prv from private.settings where key = 'vapid_private';
  return jsonb_build_object('ok', true, 'ready', pub is not null and prv is not null, 'public_key', case when prv is not null then pub end);
end $$;

-- Stores a new key pair only when it is missing (never replaces working keys: every browser would have to subscribe again)
create or replace function public.gid_push_save_keys(p_hook text, p_public text, p_private text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare pub text; prv text;
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  perform pg_advisory_xact_lock(hashtext('gid_push_keys'));
  select nullif(btrim(value), '') into pub from private.settings where key = 'vapid_public';
  select nullif(btrim(value), '') into prv from private.settings where key = 'vapid_private';
  if pub is not null and prv is not null then return jsonb_build_object('ok', true, 'created', false, 'public_key', pub); end if;
  if coalesce(p_public, '') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(p_private, '') !~ '^[A-Za-z0-9_-]{43}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_key');
  end if;
  insert into private.settings (key, value) values ('vapid_public', p_public) on conflict (key) do update set value = excluded.value;
  insert into private.settings (key, value) values ('vapid_private', p_private) on conflict (key) do update set value = excluded.value;
  return jsonb_build_object('ok', true, 'created', true, 'public_key', p_public);
end $$;

-- Everything /send needs for one notification: text, badge number, live devices (whose session is still valid), keys.
create or replace function public.gid_push_job(p_hook text, p_id text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare n record; pub text; prv text; subj text; subs jsonb; alerts int := 0; chats int := 0; fresh boolean;
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  select nullif(btrim(value), '') into pub from private.settings where key = 'vapid_public';
  select nullif(btrim(value), '') into prv from private.settings where key = 'vapid_private';
  if pub is null or prv is null then return jsonb_build_object('ok', true, 'skip', 'not_set_up'); end if;
  select x.id, x.to_id, x.title, x.body, x.tbl, x.record_id, x.kind, x.silent, x.at into n from public.notifications x where x.id = p_id;
  if not found then return jsonb_build_object('ok', true, 'skip', 'no_row'); end if;
  if coalesce(n.silent, false) or n.to_id is null then return jsonb_build_object('ok', true, 'skip', 'silent'); end if;
  if coalesce(n.at, now()) < now() - interval '1 day' then return jsonb_build_object('ok', true, 'skip', 'old'); end if;
  insert into private.push_sent (notification_id) values (n.id) on conflict do nothing returning true into fresh;
  if fresh is null then return jsonb_build_object('ok', true, 'skip', 'done'); end if;
  if random() < 0.05 then delete from private.push_sent where at < now() - interval '3 days'; end if;
  -- flood guard: at most 30 pop-ups to one person in 10 minutes (the alert itself still shows in the app and on Telegram)
  if (select count(*) from private.push_sent ps join public.notifications nn on nn.id = ps.notification_id
      where nn.to_id = n.to_id and ps.at > now() - interval '10 minutes') > 30 then
    return jsonb_build_object('ok', true, 'skip', 'too_many');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb) into subs
  from public.push_subscriptions s
  join private.push_links l on l.endpoint = s.endpoint
  join private.sessions ss on ss.token_hash = l.token_hash and ss.revoked_at is null and ss.expires_at > now()
  join private.accounts ac on ac.id = ss.account_id and ac.status = 'active' and ac.staff_id = s.staff_id
  join public.staff st on st.id = s.staff_id and st.left_on is null
  where s.staff_id = n.to_id and s.removed_at is null;
  if jsonb_array_length(subs) = 0 then return jsonb_build_object('ok', true, 'skip', 'no_device'); end if;

  -- badge = unread alerts (not chat; same as the app's unreadCount) + unread chat messages in rooms not muted
  select count(*) into alerts from public.notifications x
  where x.to_id = n.to_id and coalesce(x.read, false) = false and x.kind is distinct from 'chat';
  begin
    select count(*) into chats from public.chat_messages m
    join public.chat_members cm on cm.room_id = m.room_id and cm.staff_id = n.to_id and cm.left_at is null and not coalesce(cm.muted, false)
    join public.chat_rooms r on r.id = m.room_id and r.removed_at is null
    where m.sender_id is distinct from n.to_id and m.kind is distinct from 'system' and m.removed_at is null
      and m.created_at > coalesce(cm.last_read_at, cm.joined_at, '-infinity'::timestamptz);
  exception when others then chats := 0;
  end;
  select nullif(btrim(value), '') into subj from private.settings where key = 'push_subject';
  if subj is not null and subj !~ '^(mailto:|https://)' then subj := null; end if;
  return jsonb_build_object('ok', true,
    'n', jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'tbl', n.tbl, 'record_id', n.record_id, 'kind', n.kind),
    'badge', alerts + chats, 'subs', subs, 'vapid_public', pub, 'vapid_private', prv,
    'subject', coalesce(subj, 'https://gidmgmt.github.io/GID-MANAGEMENT/'));
end $$;

-- Results: delivered → last_ok_at; 404/410 from the push service (browser unsubscribed) → removed_at
create or replace function public.gid_push_result(p_hook text, p_ok text[], p_gone text[]) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  update public.push_subscriptions set last_ok_at = now() where id = any(coalesce(p_ok, array[]::text[])) and removed_at is null;
  update public.push_subscriptions set removed_at = now() where id = any(coalesce(p_gone, array[]::text[])) and removed_at is null;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.gid_push_setup_state(text) from public, anon, authenticated;
revoke all on function public.gid_push_save_keys(text, text, text) from public, anon, authenticated;
revoke all on function public.gid_push_job(text, text) from public, anon, authenticated;
revoke all on function public.gid_push_result(text, text[], text[]) from public, anon, authenticated;
grant execute on function public.gid_push_setup_state(text) to service_role;
grant execute on function public.gid_push_save_keys(text, text, text) to service_role;
grant execute on function public.gid_push_job(text, text) to service_role;
grant execute on function public.gid_push_result(text, text[], text[]) to service_role;

-- ---------------- Trigger: new notification → gid-push ----------------
create or replace function public.notify_push() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare hook text;
begin
  if coalesce(new.silent, false) or new.to_id is null then return new; end if;
  if not exists (select 1 from public.push_subscriptions s where s.staff_id = new.to_id and s.removed_at is null) then return new; end if;
  if not exists (select 1 from private.settings where key = 'vapid_public' and coalesce(btrim(value), '') <> '') then return new; end if;
  select btrim(value) into hook from private.settings where key = 'push_hook_secret';
  if coalesce(length(hook), 0) < 32 then return new; end if;
  perform net.http_post(
    url := 'https://bsqbdfpgsrsostronjyv.supabase.co/functions/v1/gid-push/send',
    body := jsonb_build_object('id', new.id),
    headers := jsonb_build_object('content-type', 'application/json', 'x-gid-hook', hook),
    timeout_milliseconds := 15000);
  return new;
exception when others then
  return new; -- a push problem must never stop work in the app
end $$;
revoke all on function public.notify_push() from public, anon, authenticated;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications for each row execute function public.notify_push();

-- ---------------- Checks (read only) ----------------
-- 1. table, rules, grants: expect 2 policies, anon/authenticated = SELECT only
-- select policyname, permissive, cmd from pg_policies where tablename = 'push_subscriptions' order by 1;
-- select grantee, privilege_type from information_schema.role_table_grants
--  where table_schema = 'public' and table_name = 'push_subscriptions' and grantee in ('anon', 'authenticated') order by 1, 2;
-- 2. settings present (lengths only, never the values): push_hook_secret 64; after /setup vapid_public 87, vapid_private 43
-- select key, length(value) from private.settings where key in ('push_hook_secret', 'vapid_public', 'vapid_private', 'push_subject') order by 1;
-- 3. trigger and functions
-- select tgname from pg_trigger where tgrelid = 'public.notifications'::regclass and tgname in ('notifications_push', 'notifications_telegram');
-- select proname from pg_proc where proname like 'gid_push_%' order by 1;
-- 4. last calls to gid-push (status only)
-- select id, status_code, left(content, 120) from net._http_response order by id desc limit 5;

notify pgrst, 'reload schema';

-- v112 security review: the app's sign-in roles should never read pg_net's outgoing queue or responses (they hold hook headers).
-- NOTE (run 22 Dec 2026): Supabase grants these to PUBLIC as supabase_admin, so these revokes change nothing; the protection is
-- that schema "net" is not in the Data API's exposed schemas (Settings → API → Exposed schemas: keep it to public/graphql_public).
revoke all on net.http_request_queue from anon, authenticated;
revoke all on net._http_response from anon, authenticated;

-- GID Management System · v114 (asked by Jack): "Send me a test pop-up" in My account.
-- The person taps the button → public.gid_push_test() → gid-push /test waits 10 s (time to close GID) → a pop-up with sound
-- on every device where this person turned pop-ups on. Not saved as an alert, never sent to Telegram. Once a minute per person.
-- Safe to run more than once.

create table if not exists private.push_tests (
  id bigint generated always as identity primary key,
  staff_id text not null,
  at timestamptz not null default now(),
  used_at timestamptz
);
create index if not exists push_tests_staff_at on private.push_tests (staff_id, at desc);
revoke all on private.push_tests from public, anon, authenticated;

-- the person's live devices (same rule as gid_push_job: valid sign-in session, active account, not left)
create or replace function private.gid_push_live_subs(p_staff text) returns jsonb
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
  from public.push_subscriptions s
  join private.push_links l on l.endpoint = s.endpoint
  join private.sessions ss on ss.token_hash = l.token_hash and ss.revoked_at is null and ss.expires_at > now()
  join private.accounts ac on ac.id = ss.account_id and ac.status = 'active' and ac.staff_id = s.staff_id
  join public.staff st on st.id = s.staff_id and st.left_on is null
  where s.staff_id = p_staff and s.removed_at is null
$$;
revoke all on function private.gid_push_live_subs(text) from public, anon, authenticated;

-- App: ask for a test pop-up for myself. {ok:true, devices} | {ok:false, error: not_signed_in | wait (seconds) | no_device | not_set_up}
create or replace function public.gid_push_test() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); last timestamptz; n int; hook text; tid bigint;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  perform pg_advisory_xact_lock(hashtext('gid_push_test:' || me)); -- two taps at once: still one test a minute
  select max(t.at) into last from private.push_tests t where t.staff_id = me;
  if last is not null and last > now() - interval '60 seconds' then
    return jsonb_build_object('ok', false, 'error', 'wait', 'seconds', greatest(1, ceil(60 - extract(epoch from now() - last))::int));
  end if;
  n := jsonb_array_length(private.gid_push_live_subs(me));
  if n = 0 then return jsonb_build_object('ok', false, 'error', 'no_device'); end if;
  if not exists (select 1 from private.settings where key = 'vapid_public' and coalesce(btrim(value), '') <> '') then
    return jsonb_build_object('ok', false, 'error', 'not_set_up');
  end if;
  select btrim(value) into hook from private.settings where key = 'push_hook_secret';
  if coalesce(length(hook), 0) < 32 then return jsonb_build_object('ok', false, 'error', 'not_set_up'); end if;
  insert into private.push_tests (staff_id) values (me) returning id into tid;
  delete from private.push_tests where at < now() - interval '30 days';
  perform net.http_post(
    url := 'https://bsqbdfpgsrsostronjyv.supabase.co/functions/v1/gid-push/test',
    body := jsonb_build_object('id', tid),
    headers := jsonb_build_object('content-type', 'application/json', 'x-gid-hook', hook),
    timeout_milliseconds := 30000);
  return jsonb_build_object('ok', true, 'devices', n);
end $$;
revoke all on function public.gid_push_test() from public;
grant execute on function public.gid_push_test() to anon, authenticated;

-- gid-push /test (service role): the devices + keys for one test request, used once, within 2 minutes
create or replace function public.gid_push_test_job(p_hook text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare who text; pub text; prv text; subj text; subs jsonb;
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  update private.push_tests set used_at = now()
  where id = p_id and used_at is null and at > now() - interval '2 minutes' returning staff_id into who;
  if who is null then return jsonb_build_object('ok', true, 'skip', 'no_row'); end if;
  select nullif(btrim(value), '') into pub from private.settings where key = 'vapid_public';
  select nullif(btrim(value), '') into prv from private.settings where key = 'vapid_private';
  if pub is null or prv is null then return jsonb_build_object('ok', true, 'skip', 'not_set_up'); end if;
  subs := private.gid_push_live_subs(who);
  if jsonb_array_length(subs) = 0 then return jsonb_build_object('ok', true, 'skip', 'no_device'); end if;
  select nullif(btrim(value), '') into subj from private.settings where key = 'push_subject';
  if subj is not null and subj !~ '^(mailto:|https://)' then subj := null; end if;
  return jsonb_build_object('ok', true, 'subs', subs, 'vapid_public', pub, 'vapid_private', prv,
    'subject', coalesce(subj, 'https://gidmgmt.github.io/GID-MANAGEMENT/'));
end $$;
revoke all on function public.gid_push_test_job(text, bigint) from public, anon, authenticated;
grant execute on function public.gid_push_test_job(text, bigint) to service_role;

-- Checks (read only)
-- select proname, prosecdef from pg_proc where proname in ('gid_push_test', 'gid_push_test_job', 'gid_push_live_subs');
-- select staff_id, at, used_at from private.push_tests order by id desc limit 5;

-- GID Management System · v116 (asked by Jack): GID's own Android app 3.0 (no Chrome) gets pop-ups straight from
-- Firebase Cloud Messaging. The app's Firebase address is kept in push_subscriptions as endpoint 'fcmapp:<token>'
-- (same rules as browser devices: own rows, tied to the sign-in session, max 10 devices). gid-push sends to it with the
-- Firebase service account in the Edge Function secret FCM_SERVICE_ACCOUNT (never in the database, files or chat).
-- Safe to run more than once.

create or replace function private.gid_push_endpoint_ok(p text) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(p is not null and length(p) < 1000 and p !~ '\s' and (
    p ~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)(:443)?/'
    or (p ~ '^fcmapp:[A-Za-z0-9_:-]+$' and length(p) between 107 and 407)), false)  -- (Postgres allows at most {255} in a pattern)
$$;
revoke all on function private.gid_push_endpoint_ok(text) from public, anon, authenticated;

-- App 3.0: save this phone's Firebase address for the signed-in person. {ok, id} | {ok:false, error: not_signed_in | bad_token}
create or replace function public.gid_push_subscribe_app(p_token text, p_ua text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); tok text; sid text; t text := btrim(coalesce(p_token, '')); e text;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  begin
    tok := nullif(btrim(current_setting('request.headers', true)::json ->> 'x-gid-session'), '');
  exception when others then tok := null;
  end;
  if tok is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if t !~ '^[A-Za-z0-9_:-]+$' or length(t) not between 100 and 400 then return jsonb_build_object('ok', false, 'error', 'bad_token'); end if;
  e := 'fcmapp:' || t;
  insert into public.push_subscriptions as s (staff_id, endpoint, p256dh, auth, ua, removed_at)
  values (me, e, 'app', 'app', left(coalesce(p_ua, ''), 300), null)
  on conflict (endpoint) do update set staff_id = excluded.staff_id, ua = excluded.ua, removed_at = null,
    last_ok_at = case when s.staff_id = excluded.staff_id then s.last_ok_at end
  returning s.id into sid;
  insert into private.push_links (endpoint, token_hash, at) values (e, private.token_hash(tok), now())
  on conflict (endpoint) do update set token_hash = excluded.token_hash, at = now();
  update public.push_subscriptions set removed_at = now()
  where id in (select x.id from public.push_subscriptions x where x.staff_id = me and x.removed_at is null
               order by greatest(x.last_ok_at, x.created_at) desc nulls last offset 10);
  return jsonb_build_object('ok', true, 'id', sid);
end $$;
revoke all on function public.gid_push_subscribe_app(text, text) from public;
grant execute on function public.gid_push_subscribe_app(text, text) to anon, authenticated;

-- Checks (read only)
-- select private.gid_push_endpoint_ok('fcmapp:' || repeat('a', 150)), private.gid_push_endpoint_ok('fcmapp:bad token');
-- select staff_id, left(endpoint, 12), created_at, last_ok_at from public.push_subscriptions where endpoint like 'fcmapp:%';

-- GID Management System · v117 (asked by Jack): pop-ups for everyone, the right number on the app icon, and a log of
-- turn-on attempts so a phone that "does nothing" can be checked from here. Safe to run more than once.

-- 1. one place that counts the icon number (= the app's own badge: unread alerts that are not chat + unread chat messages)
create or replace function private.gid_push_badge(p_staff text) returns int
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare alerts int := 0; chats int := 0;
begin
  select count(*) into alerts from public.notifications x
  where x.to_id = p_staff and coalesce(x.read, false) = false and x.kind is distinct from 'chat';
  begin
    select count(*) into chats from public.chat_messages m
    join public.chat_members cm on cm.room_id = m.room_id and cm.staff_id = p_staff and cm.left_at is null and not coalesce(cm.muted, false)
    join public.chat_rooms r on r.id = m.room_id and r.removed_at is null
    where m.sender_id is distinct from p_staff and m.kind is distinct from 'system' and m.removed_at is null
      and m.created_at > coalesce(cm.last_read_at, cm.joined_at, '-infinity'::timestamptz);
  exception when others then chats := 0;
  end;
  return alerts + chats;
end $$;
revoke all on function private.gid_push_badge(text) from public, anon, authenticated;

-- 2. the test pop-up carries the real number too
create or replace function public.gid_push_test_job(p_hook text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare who text; pub text; prv text; subj text; subs jsonb;
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  update private.push_tests set used_at = now()
  where id = p_id and used_at is null and at > now() - interval '2 minutes' returning staff_id into who;
  if who is null then return jsonb_build_object('ok', true, 'skip', 'no_row'); end if;
  select nullif(btrim(value), '') into pub from private.settings where key = 'vapid_public';
  select nullif(btrim(value), '') into prv from private.settings where key = 'vapid_private';
  if pub is null or prv is null then return jsonb_build_object('ok', true, 'skip', 'not_set_up'); end if;
  subs := private.gid_push_live_subs(who);
  if jsonb_array_length(subs) = 0 then return jsonb_build_object('ok', true, 'skip', 'no_device'); end if;
  select nullif(btrim(value), '') into subj from private.settings where key = 'push_subject';
  if subj is not null and subj !~ '^(mailto:|https://)' then subj := null; end if;
  return jsonb_build_object('ok', true, 'subs', subs, 'vapid_public', pub, 'vapid_private', prv, 'badge', private.gid_push_badge(who),
    'subject', coalesce(subj, 'https://gidmgmt.github.io/GID-MANAGEMENT/'));
end $$;
revoke all on function public.gid_push_test_job(text, bigint) from public, anon, authenticated;
grant execute on function public.gid_push_test_job(text, bigint) to service_role;

-- 3. reading alerts or chat anywhere (computer, other phone) updates the number on the GID app icon (quiet, no pop-up)
create table if not exists private.push_badge_sync (staff_id text primary key, at timestamptz not null default now());
revoke all on private.push_badge_sync from public, anon, authenticated;

create or replace function private.gid_push_badge_kick(p_staff text) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare hook text;
begin
  if p_staff is null then return; end if;
  if not exists (select 1 from public.push_subscriptions s where s.staff_id = p_staff and s.removed_at is null and s.endpoint like 'fcmapp:%') then return; end if;
  insert into private.push_badge_sync as b (staff_id, at) values (p_staff, now())
  on conflict (staff_id) do update set at = now() where b.at < now() - interval '3 seconds';
  if not found then return; end if;                                   -- sent in the last 3 s
  select btrim(value) into hook from private.settings where key = 'push_hook_secret';
  if coalesce(length(hook), 0) < 32 then return; end if;
  perform net.http_post(
    url := 'https://bsqbdfpgsrsostronjyv.supabase.co/functions/v1/gid-push/badge',
    body := jsonb_build_object('staff', p_staff),
    headers := jsonb_build_object('content-type', 'application/json', 'x-gid-hook', hook),
    timeout_milliseconds := 20000);
exception when others then null;                                      -- never break the save that marked something read
end $$;
revoke all on function private.gid_push_badge_kick(text) from public, anon, authenticated;

create or replace function private.notifications_badge_sync() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare s text;
begin
  for s in select distinct n.to_id from new_rows n join old_rows o on o.id = n.id
           where coalesce(n.read, false) and not coalesce(o.read, false) loop
    perform private.gid_push_badge_kick(s);
  end loop;
  return null;
end $$;
drop trigger if exists notifications_badge_sync on public.notifications;
create trigger notifications_badge_sync after update on public.notifications
  referencing new table as new_rows old table as old_rows for each statement execute function private.notifications_badge_sync();

create or replace function private.chat_read_badge_sync() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare s text;
begin
  for s in select distinct n.staff_id from new_rows n join old_rows o on o.room_id = n.room_id and o.staff_id = n.staff_id
           where n.last_read_at is distinct from o.last_read_at loop
    perform private.gid_push_badge_kick(s);
  end loop;
  return null;
end $$;
drop trigger if exists chat_read_badge_sync on public.chat_members;
create trigger chat_read_badge_sync after update on public.chat_members
  referencing new table as new_rows old table as old_rows for each statement execute function private.chat_read_badge_sync();

-- gid-push /badge (service role): the person's app devices + the number
create or replace function public.gid_push_badge_job(p_hook text, p_staff text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare subs jsonb;
begin
  if not private.gid_push_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into subs from jsonb_array_elements(private.gid_push_live_subs(p_staff)) x
  where x ->> 'endpoint' like 'fcmapp:%';
  if jsonb_array_length(subs) = 0 then return jsonb_build_object('ok', true, 'skip', 'no_device'); end if;
  return jsonb_build_object('ok', true, 'subs', subs, 'badge', private.gid_push_badge(p_staff));
end $$;
revoke all on function public.gid_push_badge_job(text, text) from public, anon, authenticated;
grant execute on function public.gid_push_badge_job(text, text) to service_role;

-- 4. what happened when someone tried to turn pop-ups on (read by the team from here; staff cannot read it)
create table if not exists private.push_diag (
  id bigint generated always as identity primary key,
  staff_id text not null, at timestamptz not null default now(), step text not null, detail text, ua text);
create index if not exists push_diag_staff_at on private.push_diag (staff_id, at desc);
revoke all on private.push_diag from public, anon, authenticated;

create or replace function public.gid_push_diag(p_step text, p_detail text, p_ua text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff();
begin
  if me is null then return jsonb_build_object('ok', false); end if;
  if (select count(*) from private.push_diag d where d.staff_id = me and d.at > now() - interval '1 hour') >= 60 then return jsonb_build_object('ok', false); end if;
  insert into private.push_diag (staff_id, step, detail, ua) values (me, left(coalesce(p_step, ''), 40), left(coalesce(p_detail, ''), 400), left(coalesce(p_ua, ''), 300));
  if random() < 0.02 then delete from private.push_diag where at < now() - interval '30 days'; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.gid_push_diag(text, text, text) from public;
grant execute on function public.gid_push_diag(text, text, text) to anon, authenticated;

-- Checks (read only)
-- select private.gid_push_badge('s33');
-- select staff_id, at, step, detail, left(ua, 60) from private.push_diag order by id desc limit 30;

-- GID Management System - update for version 122: photos and PDFs in Supabase storage open only for signed-in staff.
-- The bucket gid-demo-files is private. Reading (also the 30-minute links the app asks for) and uploading need a valid staff
-- session in the header x-gid-session, the same check as every table since v26 (public.gid_req_staff).
-- Nobody can change or delete a file from the app; only the gid-files helper can.
-- Files on Google Drive are not touched: gid-files already checks the staff session.
--
-- Run it only AFTER (1) the v122 app is live and (2) the gid-files function of v122 is deployed: older app versions
-- cannot open private files. Needs update-v26.sql. Safe to run twice. No file is moved, changed or deleted.
-- To go back: supabase/undo-v122.sql.

do $$
begin
  if to_regprocedure('public.gid_req_staff()') is null then
    raise exception 'Run supabase/update-v26.sql first (public.gid_req_staff is missing). Nothing was changed.';
  end if;
end $$;

update storage.buckets set public = false where id = 'gid-demo-files';

drop policy if exists "demo files read" on storage.objects;
drop policy if exists "demo files upload" on storage.objects;
drop policy if exists "staff files read" on storage.objects;
drop policy if exists "staff files upload" on storage.objects;
create policy "staff files read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'gid-demo-files' and (select public.gid_req_staff()) is not null);
create policy "staff files upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'gid-demo-files' and (select public.gid_req_staff()) is not null);

-- Check: the answer must show public_bucket = false and only the two "staff files" rules.
-- Any other rule in the list was added by hand and must be looked at.
select (select public from storage.buckets where id = 'gid-demo-files') as public_bucket,
       policyname, cmd, roles, qual, with_check
  from pg_policies where schemaname = 'storage' and tablename = 'objects' order by policyname;

-- GID Management System - update for version 123: staff details and settings are checked by the database too.
-- Same rules as the app, decided by Jack (24 Dec 2026): HR, the System Admin and the MD change staff details, departments and tags.
--   staff:        HR, MD, System Admin: everything. MD, SYSADMIN and BACKUPADMIN tags: only the MD and the System Admin.
--                 Everyone: their own phone and Telegram. No deletes (use "left on").
--   app_settings: own display and alert choices: each person. Permissions: MD, System Admin. "PMs see": MD, System Admin, QS.
--                 Everything else is written only by the server (Google Drive connection, close-out).
-- Requests that come straight from the app run as anon / authenticated and are checked. Server functions, the gid-files helper and
-- the SQL editor are not limited. Works with app versions 122 and 123. Needs update-v26.sql. Safe to run twice.
-- To go back: supabase/undo-v123.sql.

-- The signed-in person's tags and departments (departments as "G:QS"), or an empty list. Only about the caller.
create or replace function public.gid_req_roles() returns text[]
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce((
    select array(select upper(t) from regexp_split_to_table(btrim(coalesce(s.tags, '')), '[\s,;]+') t where t <> '')
        || array(select 'G:' || upper(g) from regexp_split_to_table(btrim(coalesce(s.groups, '')), '[\s,;]+') g where g <> '')
    from public.staff s where s.id = public.gid_req_staff() and s.left_on is null), '{}'::text[])
$$;
revoke all on function public.gid_req_roles() from public;
grant execute on function public.gid_req_roles() to anon, authenticated;

create or replace function public.staff_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; own constant text[] := array['phone', 'telegram_user', 'telegram_chat_id'];
  pow constant text := '[\s,;]+'; was text[]; now_ text[];
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if tg_op = 'DELETE' then raise exception 'Staff records are never deleted. Use Remove staff.' using errcode = '42501'; end if;
  if roles && array['MD', 'SYSADMIN'] then
    if tg_op = 'UPDATE' and new.id is distinct from old.id then raise exception 'The staff record number cannot change.' using errcode = '42501'; end if;
    return new;
  end if;
  if 'HR' = any (roles) then
    now_ := array(select distinct upper(t) from regexp_split_to_table(coalesce(new.tags, ''), pow) t where upper(t) in ('MD', 'SYSADMIN', 'BACKUPADMIN') order by 1);
    was := case when tg_op = 'UPDATE'
      then array(select distinct upper(t) from regexp_split_to_table(coalesce(old.tags, ''), pow) t where upper(t) in ('MD', 'SYSADMIN', 'BACKUPADMIN') order by 1)
      else '{}'::text[] end;
    if now_ is distinct from was then raise exception 'Only the MD or the System Admin can give or remove the MD, SYSADMIN and BACKUPADMIN roles.' using errcode = '42501'; end if;
    if tg_op = 'UPDATE' and new.id is distinct from old.id then raise exception 'The staff record number cannot change.' using errcode = '42501'; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and old.id = me and (to_jsonb(new) - own) = (to_jsonb(old) - own) then return new; end if;
  raise exception 'Only HR, the MD or the System Admin can change staff details.' using errcode = '42501';
end $$;
drop trigger if exists staff_guard on public.staff;
create trigger staff_guard before insert or update or delete on public.staff for each row execute function public.staff_guard();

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
    when new.key = 'permissions' then roles && array['MD', 'SYSADMIN']
    when new.key = 'pm_scope' then roles && array['MD', 'SYSADMIN', 'G:QS']
    else false end;
  if ok is not true then raise exception 'You are not allowed to change this setting.' using errcode = '42501'; end if;
  new.updated_by := me;
  return new;
end $$;
drop trigger if exists app_settings_guard on public.app_settings;
create trigger app_settings_guard before insert or update or delete on public.app_settings for each row execute function public.app_settings_guard();

notify pgrst, 'reload schema';

-- Check: two rows, staff_guard and app_settings_guard, both enabled ("O")
select tgrelid::regclass::text as on_table, tgname, tgenabled from pg_trigger where tgname in ('staff_guard', 'app_settings_guard') order by 1;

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

-- GID Management System · update v126 (asked by Jack, 24 Dec 2026): Reply to a message in GID Chat.
-- Adds one column, chat_messages.reply_to = the id of the message that is answered, and one small guard:
--   * a message can only answer a message of the same chat (anything else is saved as a normal message);
--   * the link cannot be changed afterwards.
-- The words of the answered message are not copied, so a deleted message stays deleted everywhere.
-- Who may read or send is unchanged (members of the chat only, update-v103.sql). Needs update-v103.sql.
-- Run it BEFORE the v126 app goes online. Safe to run twice; no data is changed. To go back: undo-v126.sql.
do $$
begin
  if to_regprocedure('public.chat_messages_guard()') is null then
    raise exception 'Run supabase/update-v103.sql first (the GID Chat tables are missing). Nothing was changed.';
  end if;
end $$;

alter table public.chat_messages add column if not exists reply_to text;

create or replace function public.chat_reply_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'UPDATE' then new.reply_to := old.reply_to; return new; end if;
  if new.reply_to is not null and not exists (
    select 1 from public.chat_messages m where m.id = new.reply_to and m.room_id = new.room_id and m.kind is distinct from 'system') then
    new.reply_to := null;
  end if;
  return new;
end $$;
drop trigger if exists chat_reply_guard on public.chat_messages;
create trigger chat_reply_guard before insert or update on public.chat_messages for each row execute function public.chat_reply_guard();

-- the app sees the new column at once
notify pgrst, 'reload schema';

-- Check: expect true, 1
select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'chat_messages' and column_name = 'reply_to') as has_column,
       (select count(*) from pg_trigger where tgname = 'chat_reply_guard') as guard;

-- GID Management System - update for version 129: stronger sign-in, step 1 (approved by Jack, 24 Dec 2026).
--   Devices:      signing a device out ends its sign-in on the server at once. Only the System Admin and the backup admin sign out
--                 or rename another person's device. gid_sign_out_person ends every sign-in of one person (lost phone).
--   Activity log: lines are only added, always under the name of the person who is signed in.
--   Key accounts: the accounts of the MD, System Admin and backup admin are reset, approved, disabled and removed only by the MD / System Admin.
--                 "Forgot password" for them goes to their own Telegram.
--   Temporary password: opens only the "choose a new password" screen until it is changed.
--   Wrong tries:  kept 90 days in private.sign_in_log; 30 wrong tries from one internet connection in 15 minutes pause sign-in from it.
-- Nobody is signed out by this file. Works with app versions 127 to 129. Needs update-v26, v27, v29 and v123. Safe to run twice.
-- To go back: supabase/undo-v129.sql.

-- ---------- 1. small helpers ----------
create or replace function private.req_token_hash() returns text
language plpgsql stable set search_path = pg_catalog, private, pg_temp as $$
declare t text;
begin
  t := nullif(btrim(current_setting('request.headers', true)::json ->> 'x-gid-session'), '');
  return case when t is null then null else private.token_hash(t) end;
exception when others then return null;
end $$;

-- The internet address of the caller, as reported by the network in front of the database (null when unknown)
create or replace function private.req_ip() returns text
language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare h json;
begin
  h := current_setting('request.headers', true)::json;
  return left(nullif(btrim(h ->> 'cf-connecting-ip'), ''), 60);
exception when others then return null;
end $$;

-- Key accounts = MD, System Admin, backup admin. Boss = MD, System Admin.
create or replace function private.is_key_staff(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select exists (select 1 from public.staff s where s.id = p_staff and (private.has_tag(s.tags, 'MD') or private.has_tag(s.tags, 'SYSADMIN') or private.has_tag(s.tags, 'BACKUPADMIN')))
$$;
create or replace function private.is_boss_staff(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select exists (select 1 from public.staff s where s.id = p_staff and s.left_on is null and (private.has_tag(s.tags, 'MD') or private.has_tag(s.tags, 'SYSADMIN')))
$$;

-- The account of a sign-in that may read and change data: not while a temporary password still has to be changed
create or replace function private.session_ready(p_token text) returns uuid
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select a.id from private.accounts a where a.id = private.session_account(p_token) and not coalesce(a.must_change_password, false)
$$;

-- ---------- 2. sign-in tries ----------
create table if not exists private.sign_in_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  account_id uuid,
  ip text,
  result text not null
);
create index if not exists sign_in_log_ip on private.sign_in_log (ip, at desc);
create index if not exists sign_in_log_at on private.sign_in_log (at);
alter table private.sign_in_log enable row level security;
revoke all on private.sign_in_log from public, anon, authenticated;

create or replace function private.sign_in_note(p_account uuid, p_result text) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if p_result = 'ip_limit' then
    -- one line per connection and hour, here and in the activity log
    if exists (select 1 from private.sign_in_log where ip = private.req_ip() and result = 'ip_limit' and at > now() - interval '1 hour') then return; end if;
    insert into public.audit_log (at, action, tbl, record_id, summary)
    values (now(), 'Sign-in paused', 'accounts', '', 'Too many wrong passwords from one internet connection');
  end if;
  insert into private.sign_in_log (account_id, ip, result) values (p_account, private.req_ip(), left(p_result, 30));
  delete from private.sign_in_log where at < now() - interval '90 days';
end $$;

-- Minutes to wait when this connection has 30 or more wrong tries in the last 15 minutes, else 0
create or replace function private.sign_in_wait() returns int
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce((select greatest(1, ceil(extract(epoch from (l.at + interval '15 minutes' - now())) / 60)::int)
    from private.sign_in_log l where l.ip = private.req_ip() and l.result = 'wrong' and l.at > now() - interval '15 minutes'
    order by l.at desc offset 29 limit 1), 0)
$$;

-- One more wrong password for this account; the fifth locks it for 15 minutes and is written in the activity log
create or replace function private.wrong_password(p_account uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare a private.accounts%rowtype;
begin
  select * into a from private.accounts where id = p_account for update;
  if coalesce(a.failed_count, 0) + 1 >= 5 then
    update private.accounts set failed_count = 0, locked_until = now() + interval '15 minutes' where id = a.id;
    insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
    values (now(), a.staff_id, 'Account locked', 'accounts', a.id::text, a.full_name || ' · 5 wrong passwords, locked for 15 minutes');
  else
    update private.accounts set failed_count = coalesce(failed_count, 0) + 1 where id = a.id;
  end if;
end $$;

revoke all on function private.req_token_hash(), private.req_ip(), private.is_key_staff(text), private.is_boss_staff(text), private.session_ready(text),
  private.sign_in_note(uuid, text), private.sign_in_wait(), private.wrong_password(uuid) from public;

-- ---------- 3. the sign-in functions, with the rules above (the rest is unchanged) ----------
create or replace function public.gid_sign_in(p_login text, p_password text, p_device text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; st_left date; st_found boolean; tok text; exp timestamptz; used_temp boolean := false; wait_min int;
begin
  delete from private.sessions where expires_at < now() - interval '7 days';
  n := private.norm_login(p_login);
  if n.kind is not null then
    select * into a from private.accounts
    where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)
    for update;
  end if;
  -- many wrong tries from this connection: wait, except for people who signed in from it before (their own account lock still counts)
  wait_min := private.sign_in_wait();
  if wait_min > 0 and not exists (select 1 from private.sign_in_log l where l.account_id = a.id and l.ip = private.req_ip() and l.result = 'ok' and l.at > now() - interval '30 days') then
    perform private.sign_in_note(null, 'ip_limit');
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', wait_min);
  end if;
  if a.id is null then
    perform crypt(coalesce(p_password, ''), gen_salt('bf', 10));
    perform private.sign_in_note(null, 'wrong');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if a.locked_until is not null and a.locked_until > now() then
    perform private.sign_in_note(a.id, 'locked');
    return jsonb_build_object('ok', false, 'error', 'locked',
      'minutes', greatest(1, ceil(extract(epoch from (a.locked_until - now())) / 60)::int));
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    if a.temp_hash is not null and a.temp_expires > now() and crypt(coalesce(p_password, ''), a.temp_hash) = a.temp_hash then
      used_temp := true;   -- v27: the temporary password from "Forgot password"
    else
      perform private.sign_in_note(a.id, 'wrong');
      perform private.wrong_password(a.id);
      return jsonb_build_object('ok', false, 'error', 'wrong');
    end if;
  end if;
  update private.accounts set failed_count = 0, locked_until = null where id = a.id;
  if a.status <> 'active' then perform private.sign_in_note(a.id, a.status); return jsonb_build_object('ok', false, 'error', a.status); end if;
  select true, left_on into st_found, st_left from public.staff where id = a.staff_id;
  if st_found is null or st_left is not null then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;
  if used_temp then
    update private.accounts set pass_hash = a.temp_hash, temp_hash = null, temp_expires = null, must_change_password = true where id = a.id;
    update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;   -- the other phones ask for the new password
    a.must_change_password := true;
  end if;
  perform private.sign_in_note(a.id, 'ok');
  tok := encode(gen_random_bytes(32), 'hex');
  exp := private.gid_next_cutoff();
  insert into private.sessions (token_hash, account_id, created_at, expires_at, last_seen, device_id)
  values (private.token_hash(tok), a.id, now(), exp, now(), nullif(left(btrim(coalesce(p_device, '')), 100), ''));
  update private.accounts set last_sign_in = now() where id = a.id;
  return jsonb_build_object('ok', true, 'token', tok, 'staff_id', a.staff_id, 'name', a.full_name,
    'must_change_password', coalesce(a.must_change_password, false), 'expires_at', exp);
end $$;

create or replace function private.approver_staff(p_token text) returns text
language sql stable security definer set search_path = public, private, extensions as $$
  select st.id
  from private.accounts a join public.staff st on st.id = a.staff_id
  where a.id = private.session_ready(p_token)
    and (private.has_tag(st.tags, 'HR') or private.has_tag(st.tags, 'SYSADMIN')
         or private.has_tag(st.tags, 'BACKUPADMIN') or private.has_tag(st.tags, 'MD'))
$$;

create or replace function public.gid_reset_password(p_token text, p_account_id text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me text; acc uuid; a private.accounts%rowtype; pw text; b bytea; i int;
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';   -- no 0 O 1 l I
begin
  me := private.approver_staff(p_token);
  if me is null then
    return jsonb_build_object('ok', false, 'error', case when private.session_account(p_token) is null then 'no_session' else 'not_allowed' end);
  end if;
  begin acc := p_account_id::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'not_found'); end;
  select * into a from private.accounts where id = acc for update;
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if private.is_key_staff(a.staff_id) and not private.is_boss_staff(me) then return jsonb_build_object('ok', false, 'error', 'key_account'); end if;
  loop
    pw := ''; b := gen_random_bytes(64); i := 0;
    while length(pw) < 10 and i < 64 loop
      if get_byte(b, i) < 224 then pw := pw || substr(abc, get_byte(b, i) % 56 + 1, 1); end if;   -- 224 = 4 x 56, no bias
      i := i + 1;
    end loop;
    exit when length(pw) = 10 and private.pw_ok(pw);
  end loop;
  update private.accounts set pass_hash = crypt(pw, gen_salt('bf', 10)), must_change_password = true,
    failed_count = 0, locked_until = null, temp_hash = null, temp_expires = null where id = a.id;
  update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, 'Password reset', 'accounts', a.id::text, a.full_name || ' · ' || coalesce(a.login_phone, a.login_email));
  return jsonb_build_object('ok', true, 'temp_password', pw);
end $$;

create or replace function public.gid_decide_account(p_token text, p_account_id text, p_action text, p_staff_id text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me text; acc uuid; a private.accounts%rowtype; act text := lower(btrim(coalesce(p_action, ''))); sid text; label text; new_status text;
begin
  me := private.approver_staff(p_token);
  if me is null then
    return jsonb_build_object('ok', false, 'error', case when private.session_account(p_token) is null then 'no_session' else 'not_allowed' end);
  end if;
  if act not in ('approve', 'reject', 'disable', 'enable') then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  begin acc := p_account_id::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'not_found'); end;
  select * into a from private.accounts where id = acc for update;
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if a.id = private.session_account(p_token) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if (private.is_key_staff(a.staff_id) or (act = 'approve' and private.is_key_staff(btrim(coalesce(p_staff_id, ''))))) and not private.is_boss_staff(me) then
    return jsonb_build_object('ok', false, 'error', 'key_account');
  end if;
  if act in ('approve', 'enable') and a.login_phone is null and a.login_email is null then
    return jsonb_build_object('ok', false, 'error', 'released');   -- v24
  end if;

  if act = 'approve' or (act = 'enable' and a.staff_id is not null) then
    sid := case when act = 'approve' then btrim(coalesce(p_staff_id, '')) else a.staff_id end;
    if not exists (select 1 from public.staff where id = sid and left_on is null) then
      return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
    if exists (select 1 from private.accounts where staff_id = sid and status = 'active' and id <> a.id) then
      return jsonb_build_object('ok', false, 'error', 'exists');
    end if;
    new_status := 'active';
  elsif act = 'enable' then
    new_status := 'pending';
  elsif act = 'reject' then
    new_status := 'rejected';
  else
    new_status := 'disabled';
  end if;

  begin
    update private.accounts set status = new_status, staff_id = coalesce(sid, staff_id), decided_by = me, decided_at = now(),
      failed_count = case when new_status = 'active' then 0 else failed_count end,
      locked_until = case when new_status = 'active' then null else locked_until end
    where id = a.id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end;
  if new_status in ('rejected', 'disabled') then
    update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;
  end if;

  label := case act when 'approve' then 'Account approved' when 'reject' then 'Account rejected'
                    when 'disable' then 'Account disabled' else 'Account enabled' end;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, label, 'accounts', a.id::text,
          a.full_name || ' · ' || coalesce(a.login_phone, a.login_email, a.old_login_phone, a.old_login_email)
          || case when new_status = 'active' then ' → staff ' || coalesce(sid, a.staff_id) else '' end);
  return jsonb_build_object('ok', true, 'status', new_status);
end $$;

create or replace function public.gid_remove_account(p_token text, p_account_id text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me_acc uuid; me text; a private.accounts%rowtype; acc uuid;
begin
  me_acc := private.session_ready(p_token);
  if me_acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select staff_id into me from private.accounts where id = me_acc;
  if not private.is_admin_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  begin acc := p_account_id::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'not_found'); end;
  select * into a from private.accounts where id = acc for update;
  if a.id is null or a.removed_at is not null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if private.is_key_staff(a.staff_id) and not private.is_boss_staff(me) then return jsonb_build_object('ok', false, 'error', 'key_account'); end if;
  if a.status not in ('disabled', 'rejected') then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  update private.accounts set removed_at = now(), removed_by = me,
    old_login_phone = coalesce(login_phone, old_login_phone), old_login_email = coalesce(login_email, old_login_email),
    login_phone = null, login_email = null, released_at = coalesce(released_at, now()), temp_hash = null, temp_expires = null
  where id = a.id;
  update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, 'Account removed', 'accounts', a.id::text, a.full_name || ' · ' || coalesce(a.login_phone, a.login_email, a.old_login_phone, a.old_login_email, ''));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gid_forgot_password(p_login text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; temp text := ''; i int; chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  tok text; app text; em_key text; em_to text; em_from text; who text; staff_name text; sent text := ''; msg text; c record; own_chat text; key_acc boolean := false; b bytea;
begin
  n := private.norm_login(p_login);
  if n.kind is null then return jsonb_build_object('ok', false, 'error', 'invalid_login'); end if;
  select * into a from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val) for update;
  -- The answer is the same whether or not the account exists, so nobody can test which numbers have accounts.
  if a.id is null or a.status <> 'active' then return jsonb_build_object('ok', true); end if;
  -- at most 3 requests an hour for one account
  if a.reset_window is not null and a.reset_window > now() - interval '1 hour' and coalesce(a.reset_count, 0) >= 3 then
    return jsonb_build_object('ok', true);
  end if;
  b := gen_random_bytes(64); i := 0;
  while length(temp) < 10 and i < 64 loop
    if get_byte(b, i) < 216 then temp := temp || substr(chars, get_byte(b, i) % 54 + 1, 1); end if;
    i := i + 1;
  end loop;
  temp := temp || (2 + get_byte(gen_random_bytes(1), 0) % 8)::text;   -- always has a number
  update private.accounts set temp_hash = crypt(temp, gen_salt('bf', 10)), temp_expires = now() + interval '24 hours',
    reset_count = case when reset_window is not null and reset_window > now() - interval '1 hour' then coalesce(reset_count, 0) + 1 else 1 end,
    reset_window = case when reset_window is not null and reset_window > now() - interval '1 hour' then reset_window else now() end
  where id = a.id;
  select name, nullif(btrim(coalesce(telegram_chat_id, '')), '') into staff_name, own_chat from public.staff where id = a.staff_id;
  -- MD, System Admin, backup admin: only to their own Telegram. Without one, to the other MD / System Admin (not by email).
  key_acc := private.is_key_staff(a.staff_id);
  who := coalesce(staff_name, a.full_name) || ' (' || coalesce('0' || substr(a.login_phone, 4), a.login_email) || ')';
  msg := 'Password reset request: ' || who || '. Temporary password: ' || temp
      || ' . It works for 24 hours and must be changed at first sign-in. Check that the request really came from this person, then give it to them in person.';
  -- email to the System Admin (Resend), if set up
  select value into em_key from private.settings where key = 'email_api_key';
  select value into em_to from private.settings where key = 'admin_email';
  select value into em_from from private.settings where key = 'email_from';
  if not key_acc and coalesce(btrim(em_key), '') <> '' and coalesce(btrim(em_to), '') <> '' then
    perform net.http_post(url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || btrim(em_key), 'Content-Type', 'application/json'),
      body := jsonb_build_object('from', coalesce(nullif(btrim(em_from), ''), 'GID Management <onboarding@resend.dev>'), 'to', jsonb_build_array(btrim(em_to)),
        'subject', 'GID: password reset for ' || coalesce(staff_name, a.full_name),
        'text', msg || E'\n\nIf this person did not ask, ignore this email: their current password still works.'));
    sent := 'email';
  end if;
  -- Telegram to every System Admin / backup admin who linked Telegram
  select value into tok from private.settings where key = 'telegram_bot_token';
  if coalesce(btrim(tok), '') <> '' and tok not like 'PASTE%' then
    for c in select telegram_chat_id, id = a.staff_id as self from public.staff where left_on is null and coalesce(btrim(telegram_chat_id), '') <> ''
             and case when not key_acc then private.has_tag(tags, 'SYSADMIN') or private.has_tag(tags, 'BACKUPADMIN')
                      when own_chat is not null then id = a.staff_id
                      else private.is_boss_staff(id) end loop
      perform net.http_post(url := 'https://api.telegram.org/bot' || btrim(tok) || '/sendMessage',
        body := jsonb_build_object('chat_id', btrim(c.telegram_chat_id), 'parse_mode', 'HTML',
          'text', '🔑 <b>PASSWORD RESET · ' || tg_esc(coalesce(staff_name, a.full_name)) || '</b>' || E'\n' || tg_esc(who)
            || E'\nTemporary password: <code>' || temp || '</code>' || E'\nWorks for 24 hours; must be changed at first sign-in.'
            || case when key_acc and c.self then E'\nIf you did not ask for this, ignore it and tell the System Admin: your current password still works.'
                    else E'\nCheck it is really them, then give it in person.' end));
      sent := case when sent = '' then 'telegram' else sent || '+telegram' end;
    end loop;
  end if;
  -- a record without the password
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), a.staff_id, 'Password reset requested', 'accounts', a.id::text, who || case when key_acc and own_chat is not null then ' · sent to the person''s own Telegram: ' else ' · sent to the System Admin by ' end || coalesce(nullif(sent, ''), 'nothing (no email or Telegram set up)'));
  return jsonb_build_object('ok', true);
exception when others then
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gid_change_password(p_token text, p_old text, p_new text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare acc uuid; h text;
begin
  acc := private.session_account(p_token);
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select pass_hash into h from private.accounts where id = acc for update;
  -- five wrong tries in 15 minutes: wait (separate from the sign-in lock, so nobody outside can block a new password)
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_old, ''), h) <> h then
    perform private.sign_in_note(acc, 'wrong_current');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if not private.pw_ok(p_new) or crypt(p_new, h) = h then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  update private.accounts set pass_hash = crypt(p_new, gen_salt('bf', 10)), must_change_password = false, failed_count = 0, temp_hash = null, temp_expires = null where id = acc;
  update private.sessions set revoked_at = now()
  where account_id = acc and revoked_at is null and token_hash <> private.token_hash(p_token);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gid_req_staff() returns text
language plpgsql stable security definer set search_path = public, private, extensions as $$
declare t text; a uuid; s text;
begin
  begin
    t := nullif(btrim(current_setting('request.headers', true)::json ->> 'x-gid-session'), '');
  exception when others then return null;
  end;
  if t is null then return null; end if;
  a := private.session_ready(t);
  if a is null then return null; end if;
  select staff_id into s from private.accounts where id = a;
  return s;
end $$;

create or replace function public.gid_files_check(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, private as $$
declare acc uuid; st text;
begin
  acc := private.session_ready(p_token);
  if acc is null then return null; end if;
  select a.staff_id into st from private.accounts a join public.staff s on s.id = a.staff_id
  where a.id = acc and a.status = 'active' and s.left_on is null;
  if st is null then return null; end if;
  return jsonb_build_object('staff', st, 'admin', private.is_admin_staff(st));
end $$;

create or replace function public.staff_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; own constant text[] := array['phone', 'telegram_user', 'telegram_chat_id'];
  pow constant text := '[\s,;]+'; was text[]; now_ text[];
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if tg_op = 'DELETE' then raise exception 'Staff records are never deleted. Use Remove staff.' using errcode = '42501'; end if;
  if roles && array['MD', 'SYSADMIN'] then
    if tg_op = 'UPDATE' and new.id is distinct from old.id then raise exception 'The staff record number cannot change.' using errcode = '42501'; end if;
    return new;
  end if;
  if 'HR' = any (roles) then
    now_ := array(select distinct upper(t) from regexp_split_to_table(coalesce(new.tags, ''), pow) t where upper(t) in ('MD', 'SYSADMIN', 'BACKUPADMIN') order by 1);
    was := case when tg_op = 'UPDATE'
      then array(select distinct upper(t) from regexp_split_to_table(coalesce(old.tags, ''), pow) t where upper(t) in ('MD', 'SYSADMIN', 'BACKUPADMIN') order by 1)
      else '{}'::text[] end;
    if now_ is distinct from was then raise exception 'Only the MD or the System Admin can give or remove the MD, SYSADMIN and BACKUPADMIN roles.' using errcode = '42501'; end if;
    if tg_op = 'UPDATE' and new.id is distinct from old.id then raise exception 'The staff record number cannot change.' using errcode = '42501'; end if;
    -- v129: temporary passwords of these three go to their own Telegram, so only they, the MD or the System Admin link it
    if tg_op = 'UPDATE' and old.id is distinct from me and cardinality(was) > 0 and coalesce(btrim(new.telegram_chat_id), '') <> ''
       and new.telegram_chat_id is distinct from old.telegram_chat_id then
      raise exception 'Only this person, the MD or the System Admin can change this Telegram link.' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and cardinality(was) > 0 and new.left_on is distinct from old.left_on then
      raise exception 'Only the MD or the System Admin can remove or restore this person.' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and old.id = me and (to_jsonb(new) - own) = (to_jsonb(old) - own) then return new; end if;
  raise exception 'Only HR, the MD or the System Admin can change staff details.' using errcode = '42501';
end $$;

-- ---------- 4. devices ----------
create or replace function public.device_beat(p_id text, p_staff text, p_name text, p_os text, p_browser text, p_kind text, p_ua text)
returns text language plpgsql security definer set search_path = public, private, extensions as $$
declare st text; owner_ text; me text; th text; mine uuid;
begin
  me := public.gid_req_staff();
  th := private.req_token_hash();
  if me is null then
    -- the sign-in was ended (here or by the System Admin): the app on this device signs out within a minute
    select status into st from public.device_sessions where id = p_id;
    if st is not null and st <> 'active' then return st; end if;
    if th is not null and not exists (select 1 from private.sessions s join private.accounts a on a.id = s.account_id join public.staff p on p.id = a.staff_id
      where s.token_hash = th and s.revoked_at is null and s.expires_at > now() and a.status = 'active' and p.left_on is null) then return 'signed out'; end if;
    return 'active';
  end if;
  if coalesce(btrim(p_id), '') = '' or length(p_id) > 100 then return 'active'; end if;
  select account_id into mine from private.sessions where token_hash = th;
  select status, staff_id into st, owner_ from public.device_sessions where id = p_id;
  if st is not null and st <> 'active' then return st; end if;
  -- a device that may still be in use by someone else is never taken over: the app then makes a new device id
  if owner_ is distinct from me and exists (select 1 from private.sessions s join private.accounts a on a.id = s.account_id
    where a.staff_id = owner_ and a.id <> mine and s.revoked_at is null and s.expires_at > now() and coalesce(s.device_id, p_id) = p_id) then
    return 'new id';
  end if;
  insert into public.device_sessions (id, staff_id, device_name, os, browser, kind, user_agent, first_seen, last_seen, status)
  values (p_id, me, left(p_name, 100), left(p_os, 60), left(p_browser, 60), left(p_kind, 30), left(p_ua, 300), now(), now(), 'active')
  on conflict (id) do update set staff_id = excluded.staff_id, device_name = excluded.device_name, os = excluded.os, browser = excluded.browser,
    kind = excluded.kind, user_agent = excluded.user_agent, last_seen = now()
  where public.device_sessions.status = 'active';
  -- the sign-in belongs to this device, so signing the device out ends it here too
  update private.sessions set device_id = p_id where token_hash = th and device_id is distinct from p_id;
  return 'active';
end $$;

create or replace function public.device_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; adm boolean; own constant text[] := array['label', 'status', 'ended_at', 'ended_by', 'ended_note'];
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  me := public.gid_req_staff(); adm := public.gid_req_roles() && array['SYSADMIN', 'BACKUPADMIN'];
  if tg_op <> 'UPDATE' then raise exception 'Devices are listed by the system only.' using errcode = '42501'; end if;
  if me is null or not (adm or old.staff_id = me) then raise exception 'Only the System Admin can change another person''s device.' using errcode = '42501'; end if;
  if (to_jsonb(new) - own) is distinct from (to_jsonb(old) - own) then raise exception 'These device details cannot be changed.' using errcode = '42501'; end if;
  if new.status is distinct from old.status then
    if old.status is distinct from 'active' then raise exception 'This device is already signed out.' using errcode = '42501'; end if;
    if new.status not in ('signed out', 'terminated') or (new.status = 'terminated' and not adm) then raise exception 'This device status is not allowed.' using errcode = '42501'; end if;
    new.ended_at := now(); new.ended_by := me; new.ended_note := left(new.ended_note, 300);
  else
    new.ended_at := old.ended_at; new.ended_by := old.ended_by; new.ended_note := old.ended_note;
  end if;
  new.label := left(new.label, 100);
  return new;
end $$;
drop trigger if exists device_guard on public.device_sessions;
create trigger device_guard before insert or update or delete on public.device_sessions for each row execute function public.device_guard();

-- Signing a device out ends its sign-in. When an admin does it, sign-ins of this person that are not linked to a device yet end too,
-- because one of them can be this device. (The caller's own sign-in is ended by the app itself a moment later.)
create or replace function private.device_ended() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if new.status is distinct from 'active' and old.status = 'active' then
    update private.sessions s set revoked_at = now()
    where (s.device_id = new.id or (s.device_id is null and new.status = 'terminated')) and s.revoked_at is null and s.token_hash is distinct from private.req_token_hash()
      and s.account_id in (select a.id from private.accounts a where a.staff_id = new.staff_id);
  end if;
  return null;
end $$;
revoke all on function private.device_ended() from public;
drop trigger if exists device_ended on public.device_sessions;
create trigger device_ended after update of status on public.device_sessions for each row execute function private.device_ended();

-- Each person sees their own devices; the MD, System Admin and backup admin see all
drop policy if exists "own devices" on public.device_sessions;
create policy "own devices" on public.device_sessions as restrictive for select to anon, authenticated
  using (staff_id = (select public.gid_req_staff()) or (select public.gid_req_roles()) && array['MD', 'SYSADMIN', 'BACKUPADMIN']);

-- Lost phone: end every sign-in of one person (the caller's own current sign-in stays)
create or replace function public.gid_sign_out_person(p_staff text, p_why text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); th text := private.req_token_hash(); keep_dev text; n int; nm text; why text := nullif(left(btrim(coalesce(p_why, '')), 300), '');
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  if not private.is_admin_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  select name into nm from public.staff where id = p_staff;
  if nm is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select device_id into keep_dev from private.sessions where token_hash = th;
  update private.sessions set revoked_at = now()
  where revoked_at is null and expires_at > now() and token_hash <> th and account_id in (select id from private.accounts where staff_id = p_staff);
  get diagnostics n = row_count;
  update public.device_sessions set status = 'terminated', ended_at = now(), ended_by = me, ended_note = why
  where staff_id = p_staff and status = 'active' and not (p_staff = me and id = coalesce(keep_dev, ''));
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, 'Signed out device', 'device_sessions', p_staff, nm || ' · all phones and computers' || coalesce(' · ' || why, ''));
  return jsonb_build_object('ok', true, 'ended', n);
end $$;
revoke all on function public.gid_sign_out_person(text, text) from public;
grant execute on function public.gid_sign_out_person(text, text) to anon, authenticated;

-- ---------- 5. activity log: lines are only added, under the name of the person who is signed in ----------
create or replace function public.audit_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op <> 'INSERT' then raise exception 'The activity log cannot be changed.' using errcode = '42501'; end if;
  if new.tbl = 'accounts' then raise exception 'Account lines are written by the system only.' using errcode = '42501'; end if;
  new.actor_id := public.gid_req_staff();
  -- changes made without internet arrive later, at most 7 days
  if new.at is null or new.at > now() + interval '10 minutes' or new.at < now() - interval '8 days' then new.at := now(); end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists audit_guard on public.audit_log;
create trigger audit_guard before insert or update or delete on public.audit_log for each row execute function public.audit_guard();

-- Temporary passwords asked for before this update went to more people: the MD and the admins ask again if they still need one
update private.accounts set temp_hash = null, temp_expires = null where temp_hash is not null and private.is_key_staff(staff_id);

notify pgrst, 'reload schema';

-- Check: three rows, audit_guard, device_ended and device_guard, all enabled ("O")
select tgrelid::regclass::text as on_table, tgname, tgenabled from pg_trigger where tgname in ('audit_guard', 'device_guard', 'device_ended') order by 2;

-- GID Management System - update for version 130: stronger sign-in, step 2 (approved by Jack, 24 Dec 2026).
--   Code:       MD, System Admin, backup admin and HR also type a 6-digit code on a new phone or computer. It comes from the GID bot
--               to their own Telegram. Each of them can make 5 one-time backup codes (My account).
--   New device: everyone gets an alert about a sign-in on a phone or computer that was not used before.
--   My devices: everyone sees their own devices and can sign them out (gid_sign_out_others: all except this one).
-- Nobody is signed out by this file. Needs update-v129.sql (if that file is ever run again, run this one again after it). Safe to run twice. Put version 130 of the app online FIRST: on an older version
-- the four roles cannot type the code. To go back: supabase/undo-v130.sql.
-- Somebody shut out (no Telegram, no backup codes)? SQL Editor: select private.give_code('012 345 678');  makes one backup code for 24 hours: read it to that person.

-- ---------- 1. tables ----------
create table if not exists private.trusted_devices (
  token_hash text primary key,
  account_id uuid not null references private.accounts (id) on delete cascade,
  verified boolean not null default true,   -- false: no code was typed on this device
  created_at timestamptz not null default now(),
  last_used timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists trusted_devices_account on private.trusted_devices (account_id);
create table if not exists private.sign_in_codes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.accounts (id) on delete cascade,
  code_hash text not null,
  used_temp boolean not null default false,
  admin boolean not null default false,
  pass_mark text not null,
  created_at timestamptz not null default now(),
  sent boolean not null default true,
  tries int not null default 0,
  done_at timestamptz
);
create index if not exists sign_in_codes_account on private.sign_in_codes (account_id, created_at desc);
create table if not exists private.backup_codes (
  account_id uuid not null references private.accounts (id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now(),
  used_at timestamptz,
  expires_at timestamptz,
  primary key (account_id, code_hash)
);
-- People who have (or once had) one of the four roles: their Telegram link stays protected
create table if not exists private.code_staff (staff_id text primary key, since timestamptz not null default now());
alter table private.sessions add column if not exists trust_hash text;
alter table private.accounts add column if not exists code_since timestamptz;   -- typed a code once, or made backup codes: from then on never without a code
alter table private.trusted_devices enable row level security;
alter table private.sign_in_codes enable row level security;
alter table private.backup_codes enable row level security;
alter table private.code_staff enable row level security;
revoke all on private.trusted_devices, private.sign_in_codes, private.backup_codes, private.code_staff from public, anon, authenticated;

-- ---------- 2. helpers ----------
-- Has, or once had, one of the four roles. Once is enough: taking the role away for a moment must not switch the code off.
create or replace function private.needs_code(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select exists (select 1 from public.staff s where s.id = p_staff and (private.has_tag(s.tags, 'MD') or private.has_tag(s.tags, 'SYSADMIN')
    or private.has_tag(s.tags, 'BACKUPADMIN') or private.has_tag(s.tags, 'HR')))
    or exists (select 1 from private.code_staff c where c.staff_id = p_staff)
$$;

insert into private.code_staff (staff_id) select s.id from public.staff s where private.needs_code(s.id) on conflict do nothing;

-- Used by staff_guard, which runs with the rights of the app
create or replace function public.gid_code_person(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select public.gid_req_staff() is not null and private.needs_code(p_staff)
$$;

create or replace function private.backup_left(p_account uuid) returns int
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select count(*)::int from private.backup_codes b where b.account_id = p_account and b.used_at is null and (b.expires_at is null or b.expires_at > now())
$$;

-- One new backup code (32 letters and numbers: no bias)
create or replace function private.new_backup(p_account uuid, p_until timestamptz) returns text
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea := gen_random_bytes(10); s text := ''; j int;
begin
  for j in 0..9 loop s := s || substr(abc, get_byte(b, j) % 32 + 1, 1); end loop;
  insert into private.backup_codes (account_id, code_hash, expires_at) values (p_account, private.token_hash(p_account::text || s), p_until);
  return substr(s, 1, 5) || '-' || substr(s, 6);
end $$;

-- The saved mark of this device for this account (a device keeps up to 5, separated by commas); unused for 90 days = new again
create or replace function private.trust_of(p_account uuid, p_trust text) returns text
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select d.token_hash from private.trusted_devices d
  where d.account_id = p_account and d.revoked_at is null and d.last_used > now() - interval '90 days'
    and d.token_hash in (select private.token_hash(btrim(t)) from unnest((string_to_array(left(coalesce(p_trust, ''), 400), ','))[1:5]) t where length(btrim(t)) = 64)
  order by d.verified desc, d.last_used desc limit 1
$$;

-- Forget the known devices of an account, except the one of the given sign-in
create or replace function private.drop_trust(p_account uuid, p_token text, p_is_hash boolean default false) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare keep_ text;
begin
  select trust_hash into keep_ from private.sessions where token_hash = case when p_is_hash then p_token else private.token_hash(p_token) end and p_token is not null;
  update private.trusted_devices set revoked_at = now() where account_id = p_account and revoked_at is null and token_hash is distinct from keep_;
end $$;

create or replace function private.tg_send(p_chat text, p_html text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare tok text;
begin
  select value into tok from private.settings where key = 'telegram_bot_token';
  if coalesce(btrim(tok), '') = '' or tok like 'PASTE%' or coalesce(btrim(p_chat), '') = '' then return false; end if;
  perform net.http_post(url := 'https://api.telegram.org/bot' || btrim(tok) || '/sendMessage',
    body := jsonb_build_object('chat_id', btrim(p_chat), 'parse_mode', 'HTML', 'text', p_html));
  return true;
exception when others then return false;
end $$;

-- A device name for people to read, never trusted
create or replace function private.info_txt(p_info text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(nullif(btrim(left(regexp_replace(coalesce(p_info, ''), '[^[:alnum:] ·()]', '', 'g'), 60)), ''), 'unknown device')
$$;

drop function if exists private.ask_code(uuid, boolean, boolean, text, text, boolean);   -- the form of update-v136.sql: run that file again after this one
-- Send a code. Returns the answer for the app, or null when this person never used a code and has no way to receive one yet.
create or replace function private.ask_code(p_account uuid, p_used_temp boolean, p_admin boolean, p_device text, p_info text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare a private.accounts%rowtype; chat text; code text; ch uuid; b bytea; n int; first_ timestamptz; sent boolean := false; has_backup boolean; mark text;
begin
  select * into a from private.accounts where id = p_account for update;
  mark := md5(case when p_used_temp then a.temp_hash else a.pass_hash end);
  select btrim(telegram_chat_id) into chat from public.staff where id = a.staff_id;
  has_backup := private.backup_left(a.id) > 0;
  -- counted per password, so a new or temporary password is not held up by somebody who knew the earlier one
  select count(*), min(created_at) into n, first_ from private.sign_in_codes c where c.account_id = a.id and c.pass_mark = mark and c.sent and c.created_at > now() - interval '1 hour';
  if n >= 6 and not has_backup then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', greatest(1, ceil(extract(epoch from (first_ + interval '1 hour' - now())) / 60)::int));
  end if;
  b := gen_random_bytes(8);
  code := lpad((abs(('x' || encode(substr(b, 1, 7), 'hex'))::bit(56)::bigint) % 1000000)::text, 6, '0');
  if n < 6 and chat ~ '^[0-9]+$' then   -- a person's own chat only: a group starts with a minus
    sent := private.tg_send(chat, '🔐 <b>GID sign-in code: <code>' || code || '</code></b>' || E'\n' || public.tg_esc(private.info_txt(p_info)) || ' · '
      || to_char(now() at time zone 'Asia/Phnom_Penh', 'DD Mon HH24:MI') || E'\nIt works for 10 minutes. Never give it to anyone, not even GID staff.'
      || E'\n<b>Not you?</b> Somebody knows your password: change it in GID now.'
      || E'\n\nលេខកូដចូល GID៖ <code>' || code || '</code> ប្រើបាន ១០ នាទី។ កុំប្រាប់អ្នកណាឱ្យសោះ។ បើមិនមែនជាអ្នក សូមប្តូរពាក្យសម្ងាត់ភ្លាម។');
  end if;
  if not sent and not has_backup and a.code_since is null then return null; end if;
  if not sent then code := encode(gen_random_bytes(16), 'hex'); end if;   -- only a backup code can answer
  insert into private.sign_in_codes (account_id, code_hash, used_temp, admin, pass_mark, sent)
  values (a.id, crypt(code, gen_salt('bf', 6)), p_used_temp, p_admin, mark, sent) returning id into ch;
  delete from private.sign_in_codes where created_at < now() - interval '1 day';
  delete from private.sign_in_codes where id in (select c.id from private.sign_in_codes c where c.account_id = a.id and not c.sent order by c.created_at desc offset 50);
  if sent then perform private.sign_in_note(a.id, 'code_sent'); end if;
  return jsonb_build_object('ok', false, 'error', 'code', 'challenge', ch, 'sent', sent, 'backup', has_backup);
end $$;

-- The last step of every sign-in. p_verified: true = code typed, false = no code possible yet, null = not needed or a known device.
create or replace function private.finish_sign_in(p_account uuid, p_used_temp boolean, p_admin boolean, p_device text, p_info text, p_known text, p_verified boolean) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare a private.accounts%rowtype; tok text; exp timestamptz; mark text; mark_hash text := p_known; first_ boolean; at_ text;
begin
  select * into a from private.accounts where id = p_account for update;
  if p_used_temp then
    update private.accounts set pass_hash = a.temp_hash, temp_hash = null, temp_expires = null, must_change_password = true where id = a.id;
    update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;   -- the other phones ask for the new password
    update private.trusted_devices set revoked_at = now() where account_id = a.id and revoked_at is null and token_hash is distinct from p_known;
    a.must_change_password := true;
  end if;
  first_ := not exists (select 1 from private.sessions where account_id = a.id);
  if mark_hash is null or p_verified then
    mark := encode(gen_random_bytes(32), 'hex'); mark_hash := private.token_hash(mark);
    insert into private.trusted_devices (token_hash, account_id, verified) values (mark_hash, a.id, coalesce(p_verified, false));
    if p_known is not null then update private.trusted_devices set revoked_at = now() where token_hash = p_known; end if;
  else
    update private.trusted_devices set last_used = now() where token_hash = mark_hash;
  end if;
  perform private.sign_in_note(a.id, 'ok');
  tok := encode(gen_random_bytes(32), 'hex');
  exp := private.gid_next_cutoff();
  insert into private.sessions (token_hash, account_id, created_at, expires_at, last_seen, device_id, trust_hash)
  values (private.token_hash(tok), a.id, now(), exp, now(), nullif(left(btrim(coalesce(p_device, '')), 100), ''), mark_hash);
  update private.accounts set last_sign_in = now(), code_since = case when p_verified then coalesce(code_since, now()) else code_since end where id = a.id;
  if p_known is null and not first_ then
    at_ := to_char(now() at time zone 'Asia/Phnom_Penh', 'DD Mon HH24:MI');
    begin
      insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, read, at, kind, module, title_km, body_km)
      values (a.staff_id, null, 'New sign-in to your GID account', private.info_txt(p_info) || ' · ' || at_ || '. Not you? Open My devices, sign it out and change your password.',
        'device_sessions', 'mine', false, now(), 'info', 'admin', 'មានការចូលគណនី GID របស់អ្នកថ្មី',
        private.info_txt(p_info) || ' · ' || at_ || '។ មិនមែនអ្នក? បើក «ឧបករណ៍របស់ខ្ញុំ» ចាកចេញពីវា ហើយប្តូរពាក្យសម្ងាត់។');
    exception when others then null;   -- an alert never blocks a sign-in
    end;
  end if;
  if p_verified = false then perform private.sign_in_note(a.id, 'no_code'); end if;   -- not in the activity log, which staff can read
  if p_admin then
    insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
    values (now(), a.staff_id, 'Administrator sign-in', 'accounts', a.staff_id, private.info_txt(p_info));
  end if;
  return jsonb_strip_nulls(jsonb_build_object('ok', true, 'token', tok, 'staff_id', a.staff_id, 'name', a.full_name,
    'must_change_password', coalesce(a.must_change_password, false), 'expires_at', exp, 'trust', mark, 'code_on', private.needs_code(a.staff_id),
    'backup_left', private.backup_left(a.id), 'admin', case when p_admin then true end));
end $$;

-- For the SQL Editor only (see the top of this file)
create or replace function private.give_code(p_login text) returns text
language plpgsql set search_path = public, private as $$
declare a uuid := private.acc_by_login(p_login);
begin
  if a is null then return 'NOT DONE: no account signs in with ' || coalesce(p_login, '') || '.'; end if;
  return 'DONE. Backup code, works once in the next 24 hours: ' || private.new_backup(a, now() + interval '24 hours');
end $$;

-- ---------- 3. signing in ----------
create or replace function private.sign_in(p_login text, p_password text, p_device text, p_trust text, p_info text, p_admin boolean)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; st_left date; st_found boolean; used_temp boolean := false; wait_min int; known text; r jsonb;
begin
  delete from private.sessions where expires_at < now() - interval '7 days';
  n := private.norm_login(p_login);
  if n.kind is not null then
    select * into a from private.accounts
    where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)
    for update;
  end if;
  -- many wrong tries from this connection: wait, except for people who signed in from it before (their own account lock still counts)
  wait_min := private.sign_in_wait();
  if wait_min > 0 and not exists (select 1 from private.sign_in_log l where l.account_id = a.id and l.ip = private.req_ip() and l.result = 'ok' and l.at > now() - interval '30 days') then
    perform private.sign_in_note(null, 'ip_limit');
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', wait_min);
  end if;
  if a.id is null then
    perform crypt(coalesce(p_password, ''), gen_salt('bf', 10));
    perform private.sign_in_note(null, 'wrong');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if a.locked_until is not null and a.locked_until > now() then
    perform private.sign_in_note(a.id, 'locked');
    return jsonb_build_object('ok', false, 'error', 'locked',
      'minutes', greatest(1, ceil(extract(epoch from (a.locked_until - now())) / 60)::int));
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    if a.temp_hash is not null and a.temp_expires > now() and crypt(coalesce(p_password, ''), a.temp_hash) = a.temp_hash then
      used_temp := true;   -- v27: the temporary password from "Forgot password"
    else
      perform private.sign_in_note(a.id, 'wrong');
      perform private.wrong_password(a.id);
      return jsonb_build_object('ok', false, 'error', 'wrong');
    end if;
  end if;
  update private.accounts set failed_count = 0, locked_until = null where id = a.id;
  if a.status <> 'active' then perform private.sign_in_note(a.id, a.status); return jsonb_build_object('ok', false, 'error', a.status); end if;
  select true, left_on into st_found, st_left from public.staff where id = a.staff_id;
  if st_found is null or st_left is not null then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;
  if p_admin and not private.is_admin_staff(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'not_admin'); end if;
  known := private.trust_of(a.id, p_trust);
  if private.needs_code(a.staff_id) and not exists (select 1 from private.trusted_devices d where d.token_hash = known and d.verified) then
    r := private.ask_code(a.id, used_temp, p_admin, p_device, p_info);
    if r is not null then return r; end if;   -- null: this person has no Telegram and no backup codes yet
    return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, false);
  end if;
  return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, null);
end $$;

-- The app of version 130 sends the marks of known devices (p_trust) and a device name (p_info). The three-value forms stay for older apps.
create or replace function public.gid_sign_in(p_login text, p_password text, p_device text, p_trust text, p_info text) returns jsonb
language sql security definer set search_path = pg_catalog, public, private, pg_temp as $$ select private.sign_in(p_login, p_password, p_device, p_trust, p_info, false) $$;
create or replace function public.gid_sign_in(p_login text, p_password text, p_device text) returns jsonb
language sql security definer set search_path = pg_catalog, public, private, pg_temp as $$ select private.sign_in(p_login, p_password, p_device, null, null, false) $$;
create or replace function public.gid_admin_sign_in(p_login text, p_password text, p_device text, p_trust text, p_info text) returns jsonb
language sql security definer set search_path = pg_catalog, public, private, pg_temp as $$ select private.sign_in(p_login, p_password, p_device, p_trust, p_info, true) $$;
create or replace function public.gid_admin_sign_in(p_login text, p_password text, p_device text) returns jsonb
language sql security definer set search_path = pg_catalog, public, private, pg_temp as $$ select private.sign_in(p_login, p_password, p_device, null, null, true) $$;

-- Second step: the code from Telegram, or a backup code
create or replace function public.gid_sign_in_code(p_challenge text, p_code text, p_device text, p_info text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare c private.sign_in_codes%rowtype; a private.accounts%rowtype; t text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')); good boolean := false; left_ int;
begin
  begin select * into c from private.sign_in_codes where id = p_challenge::uuid; exception when others then c.id := null; end;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'code_old'); end if;
  select * into a from private.accounts where id = c.account_id for update;   -- one try at a time for one account
  select * into c from private.sign_in_codes where id = c.id;
  if c.done_at is not null or c.tries >= 5 or c.created_at < now() - interval '10 minutes' or a.status <> 'active'
     or c.pass_mark is distinct from md5(case when c.used_temp then a.temp_hash else a.pass_hash end) or (c.used_temp and coalesce(a.temp_expires, now()) <= now())
     or not exists (select 1 from public.staff s where s.id = a.staff_id and s.left_on is null) or (c.admin and not private.is_admin_staff(a.staff_id)) then
    return jsonb_build_object('ok', false, 'error', 'code_old');
  end if;
  update private.sign_in_codes set tries = tries + 1 where id = c.id;
  if t ~ '^[0-9]{6}$' then
    good := crypt(t, c.code_hash) = c.code_hash;
  elsif length(t) = 10 then
    update private.backup_codes set used_at = now() where account_id = a.id and used_at is null and (expires_at is null or expires_at > now()) and code_hash = private.token_hash(a.id::text || t);
    good := found;
    if good then
      left_ := private.backup_left(a.id);
      insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, 'Backup code used', 'accounts', a.id::text, a.full_name || ' · ' || left_ || ' left');
      perform private.tg_send((select telegram_chat_id from public.staff where id = a.staff_id), '🔐 <b>A backup code was used to sign in to your GID account.</b>' || E'\n' || left_ || ' left. Not you? Change your password now.');
    end if;
  end if;
  if not good then
    perform private.sign_in_note(a.id, 'wrong');
    return jsonb_build_object('ok', false, 'error', case when c.tries + 1 >= 5 then 'code_old' else 'code_wrong' end);
  end if;
  update private.sign_in_codes set done_at = now() where account_id = a.id and done_at is null;
  return private.finish_sign_in(a.id, c.used_temp, c.admin, p_device, p_info, null, true);
end $$;

-- Five new backup codes, shown once; the earlier ones stop working. Asks for the password again.
create or replace function public.gid_backup_codes(p_token text, p_password text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; codes text[] := '{}'; i int;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  if not private.needs_code(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    perform private.sign_in_note(acc, 'wrong_current');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  delete from private.backup_codes where account_id = acc;
  for i in 1..5 loop codes := codes || private.new_backup(acc, null); end loop;
  update private.accounts set code_since = coalesce(code_since, now()) where id = acc;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, 'Backup codes made', 'accounts', acc::text, a.full_name);
  perform private.tg_send((select telegram_chat_id from public.staff where id = a.staff_id), '🔐 <b>New backup codes were made for your GID account.</b>' || E'\nNot you? Change your password now.');
  return jsonb_build_object('ok', true, 'codes', to_jsonb(codes));
end $$;

-- Link my Telegram: people who type codes give their password too, so an open phone alone cannot move their codes
create or replace function public.gid_link_telegram(p_token text, p_password text, p_chat text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; chat text := btrim(coalesce(p_chat, ''));
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  if chat <> '' and chat !~ '^[0-9]{5,15}$' then return jsonb_build_object('ok', false, 'error', 'bad_chat'); end if;
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    perform private.sign_in_note(acc, 'wrong_current');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  update public.staff set telegram_chat_id = chat where id = a.staff_id;
  return jsonb_build_object('ok', true);
end $$;

-- My devices: end every other sign-in of the person who asks
create or replace function public.gid_sign_out_others() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); th text := private.req_token_hash(); acc uuid; dev text; n int;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select account_id, device_id into acc, dev from private.sessions where token_hash = th;
  update private.sessions set revoked_at = now() where account_id = acc and revoked_at is null and expires_at > now() and token_hash <> th;
  get diagnostics n = row_count;
  perform private.drop_trust(acc, th, true);
  update public.device_sessions set status = 'signed out', ended_at = now(), ended_by = me where staff_id = me and status = 'active' and id <> dev;   -- dev unknown: the list corrects itself, the sign-ins are ended above
  return jsonb_build_object('ok', true, 'ended', n);
end $$;

-- ---------- 4. the earlier functions, now with known devices ----------
create or replace function public.gid_session(p_token text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare acc uuid; a private.accounts%rowtype;
begin
  acc := private.session_account(p_token);
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  update private.sessions set last_seen = now() where token_hash = private.token_hash(p_token);
  select * into a from private.accounts where id = acc;
  return jsonb_build_object('ok', true, 'staff_id', a.staff_id, 'name', a.full_name, 'account_id', a.id,
    'login', coalesce(a.login_phone, a.login_email), 'must_change_password', coalesce(a.must_change_password, false), 'code_on', private.needs_code(a.staff_id),
    'backup_left', private.backup_left(a.id));
end $$;

create or replace function public.gid_reset_password(p_token text, p_account_id text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare me text; acc uuid; a private.accounts%rowtype; pw text; b bytea; i int;
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';   -- no 0 O 1 l I
begin
  me := private.approver_staff(p_token);
  if me is null then
    return jsonb_build_object('ok', false, 'error', case when private.session_account(p_token) is null then 'no_session' else 'not_allowed' end);
  end if;
  begin acc := p_account_id::uuid; exception when others then return jsonb_build_object('ok', false, 'error', 'not_found'); end;
  select * into a from private.accounts where id = acc for update;
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if private.is_key_staff(a.staff_id) and not private.is_boss_staff(me) then return jsonb_build_object('ok', false, 'error', 'key_account'); end if;
  loop
    pw := ''; b := gen_random_bytes(64); i := 0;
    while length(pw) < 10 and i < 64 loop
      if get_byte(b, i) < 224 then pw := pw || substr(abc, get_byte(b, i) % 56 + 1, 1); end if;   -- 224 = 4 x 56, no bias
      i := i + 1;
    end loop;
    exit when length(pw) = 10 and private.pw_ok(pw);
  end loop;
  update private.accounts set pass_hash = crypt(pw, gen_salt('bf', 10)), must_change_password = true,
    failed_count = 0, locked_until = null, temp_hash = null, temp_expires = null where id = a.id;
  update private.sessions set revoked_at = now() where account_id = a.id and revoked_at is null;
  perform private.drop_trust(a.id, null);
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, 'Password reset', 'accounts', a.id::text, a.full_name || ' · ' || coalesce(a.login_phone, a.login_email));
  return jsonb_build_object('ok', true, 'temp_password', pw);
end $$;

create or replace function public.gid_change_password(p_token text, p_old text, p_new text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare acc uuid; h text;
begin
  acc := private.session_account(p_token);
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select pass_hash into h from private.accounts where id = acc for update;
  -- five wrong tries in 15 minutes: wait (separate from the sign-in lock, so nobody outside can block a new password)
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_old, ''), h) <> h then
    perform private.sign_in_note(acc, 'wrong_current');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if not private.pw_ok(p_new) or crypt(p_new, h) = h then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  update private.accounts set pass_hash = crypt(p_new, gen_salt('bf', 10)), must_change_password = false, failed_count = 0, temp_hash = null, temp_expires = null where id = acc;
  update private.sessions set revoked_at = now()
  where account_id = acc and revoked_at is null and token_hash <> private.token_hash(p_token);
  perform private.drop_trust(acc, p_token);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gid_sign_out_person(p_staff text, p_why text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); th text := private.req_token_hash(); keep_dev text; n int; nm text; why text := nullif(left(btrim(coalesce(p_why, '')), 300), '');
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  if not private.is_admin_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  select name into nm from public.staff where id = p_staff;
  if nm is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select device_id into keep_dev from private.sessions where token_hash = th;
  update private.sessions set revoked_at = now()
  where revoked_at is null and expires_at > now() and token_hash <> th and account_id in (select id from private.accounts where staff_id = p_staff);
  get diagnostics n = row_count;
  perform private.drop_trust((select id from private.accounts where staff_id = p_staff and status = 'active' limit 1), (select t.token_hash from private.sessions t join private.accounts a on a.id = t.account_id where t.token_hash = th and a.staff_id = p_staff), true);
  update public.device_sessions set status = 'terminated', ended_at = now(), ended_by = me, ended_note = why
  where staff_id = p_staff and status = 'active' and not (p_staff = me and id = coalesce(keep_dev, ''));
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), me, 'Signed out device', 'device_sessions', p_staff, nm || ' · all phones and computers' || coalesce(' · ' || why, ''));
  return jsonb_build_object('ok', true, 'ended', n);
end $$;

create or replace function private.device_ended() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if new.status is distinct from 'active' and old.status = 'active' then
    with gone as (
      update private.sessions s set revoked_at = now()
      where (s.device_id = new.id or (s.device_id is null and new.status = 'terminated')) and s.revoked_at is null and s.token_hash is distinct from private.req_token_hash()
        and s.account_id in (select a.id from private.accounts a where a.staff_id = new.staff_id)
      returning s.trust_hash)
    update private.trusted_devices d set revoked_at = now() where d.revoked_at is null and d.token_hash in (select trust_hash from gone);
  end if;
  return null;
end $$;

create or replace function public.staff_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; own constant text[] := array['phone', 'telegram_user', 'telegram_chat_id'];
  pow constant text := '[\s,;]+'; was text[]; now_ text[];
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if tg_op = 'DELETE' then raise exception 'Staff records are never deleted. Use Remove staff.' using errcode = '42501'; end if;
  if tg_op = 'UPDATE' and old.id = me and coalesce(btrim(new.telegram_chat_id), '') <> coalesce(btrim(old.telegram_chat_id), '') and public.gid_code_person(me) then
    raise exception 'Change your own Telegram in My account. It asks for your password.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.id is distinct from me and coalesce(btrim(new.telegram_chat_id), '') not in ('', coalesce(btrim(old.telegram_chat_id), '')) and public.gid_code_person(old.id) then
    raise exception 'Only this person can change this Telegram link.' using errcode = '42501';   -- their sign-in codes go there
  end if;
  if roles && array['MD', 'SYSADMIN'] then
    if tg_op = 'UPDATE' and new.id is distinct from old.id then raise exception 'The staff record number cannot change.' using errcode = '42501'; end if;
    return new;
  end if;
  if 'HR' = any (roles) then
    now_ := array(select distinct upper(t) from regexp_split_to_table(coalesce(new.tags, ''), pow) t where upper(t) in ('MD', 'SYSADMIN', 'BACKUPADMIN') order by 1);
    was := case when tg_op = 'UPDATE'
      then array(select distinct upper(t) from regexp_split_to_table(coalesce(old.tags, ''), pow) t where upper(t) in ('MD', 'SYSADMIN', 'BACKUPADMIN') order by 1)
      else '{}'::text[] end;
    if now_ is distinct from was then raise exception 'Only the MD or the System Admin can give or remove the MD, SYSADMIN and BACKUPADMIN roles.' using errcode = '42501'; end if;
    if tg_op = 'UPDATE' and new.id is distinct from old.id then raise exception 'The staff record number cannot change.' using errcode = '42501'; end if;
    -- temporary passwords and sign-in codes go to their own Telegram, so only they, the MD or the System Admin link it (v130: also HR)
    if tg_op = 'UPDATE' and old.id is distinct from me and coalesce(btrim(new.telegram_chat_id), '') <> coalesce(btrim(old.telegram_chat_id), '')
       and (cardinality(was) > 0 or public.gid_code_person(old.id))
       and not (cardinality(was) = 0 and coalesce(btrim(new.telegram_chat_id), '') = '' and new.left_on is not null and old.left_on is null) then   -- Remove staff empties the link
      raise exception 'Only this person, the MD or the System Admin can change this Telegram link.' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and cardinality(was) > 0 and new.left_on is distinct from old.left_on then
      raise exception 'Only the MD or the System Admin can remove or restore this person.' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and old.id = me and (to_jsonb(new) - own) = (to_jsonb(old) - own) then return new; end if;
  raise exception 'Only HR, the MD or the System Admin can change staff details.' using errcode = '42501';
end $$;

-- When the Telegram of the MD, an admin or HR is changed, the earlier Telegram is told
create or replace function private.telegram_moved() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if coalesce(btrim(old.telegram_chat_id), '') <> '' and new.telegram_chat_id is distinct from old.telegram_chat_id
     and exists (select 1 from private.code_staff c where c.staff_id = new.id) then
    perform private.tg_send(old.telegram_chat_id, '🔐 <b>The Telegram of your GID account was changed.</b>' || E'\nSign-in codes no longer come here. Not you? Tell the MD or the System Admin now.');
  end if;
  return null;
end $$;
drop trigger if exists telegram_moved on public.staff;
create trigger telegram_moved after update of telegram_chat_id on public.staff for each row execute function private.telegram_moved();

-- Remembers who got one of the four roles. Somebody who left starts again with unknown devices.
create or replace function private.code_staff_note() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if private.needs_code(new.id) then insert into private.code_staff (staff_id) values (new.id) on conflict do nothing; end if;
  if new.left_on is not null then
    update private.trusted_devices set revoked_at = now() where revoked_at is null and account_id in (select id from private.accounts where staff_id = new.id);
    -- somebody who comes back needs a code again, also when no code was used before
    update private.accounts set code_since = now() where staff_id = new.id and code_since is null and private.needs_code(new.id);
  end if;
  return null;
end $$;
drop trigger if exists code_staff_note on public.staff;
create trigger code_staff_note after insert or update of tags, left_on on public.staff for each row execute function private.code_staff_note();

-- A disabled account (for example a lost phone) starts again with unknown devices
create or replace function private.account_closed() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if new.status is distinct from 'active' then update private.trusted_devices set revoked_at = now() where account_id = new.id and revoked_at is null; end if;
  return null;
end $$;
drop trigger if exists account_closed on private.accounts;
create trigger account_closed after update of status on private.accounts for each row execute function private.account_closed();

revoke all on function private.needs_code(text), private.backup_left(uuid), private.new_backup(uuid, timestamptz), private.code_staff_note(), private.account_closed(), private.trust_of(uuid, text), private.drop_trust(uuid, text, boolean), private.tg_send(text, text), private.info_txt(text),
  private.ask_code(uuid, boolean, boolean, text, text), private.finish_sign_in(uuid, boolean, boolean, text, text, text, boolean), private.give_code(text),
  private.sign_in(text, text, text, text, text, boolean), private.telegram_moved() from public;
revoke all on function public.gid_sign_in(text, text, text, text, text), public.gid_admin_sign_in(text, text, text, text, text), public.gid_sign_in_code(text, text, text, text),
  public.gid_backup_codes(text, text), public.gid_link_telegram(text, text, text), public.gid_code_person(text), public.gid_sign_out_others() from public;
grant execute on function public.gid_sign_in(text, text, text, text, text), public.gid_admin_sign_in(text, text, text, text, text), public.gid_sign_in_code(text, text, text, text),
  public.gid_backup_codes(text, text), public.gid_link_telegram(text, text, text), public.gid_code_person(text), public.gid_sign_out_others() to anon, authenticated;

notify pgrst, 'reload schema';

-- Check: who types a code, and whether a code can reach their own Telegram. Anyone with "f" links it first, or makes backup codes.
select s.name, coalesce(btrim(s.telegram_chat_id), '') ~ '^[0-9]+$' as telegram_linked from public.staff s
where s.left_on is null and private.needs_code(s.id) and exists (select 1 from private.accounts a where a.staff_id = s.id and a.status = 'active') order by 1;

-- GID Management System - update for version 131: sign in with Google or Telegram (chosen by Jack, 25 Dec 2026).
--   Connect:    a Google or Telegram account is connected once, with the GID password. It is never matched by email or phone alone.
--   Sign in:    after that, one tap. The code of version 130 stays for the MD, System Admin, backup admin and HR. For them Telegram
--               opens only a phone or computer they already used, because their code goes to the same Telegram.
--   New staff:  can ask for an account with Google or Telegram. HR or the System Admin still approves it.
--   Remove:     My account. A new password, "Sign out everywhere else", a device signed out from another one, and a disabled, rejected
--               or removed account also take the connection away: it is then connected again with the password.
-- Nobody is signed out by this file. Needs update-v130.sql (if update-v130 is ever run again, run this one again after it). Safe to run twice.
-- The buttons stay hidden until the Edge Function gid-login has its secrets (docs/GOOGLE-TELEGRAM-SIGNIN.md). To go back: supabase/undo-v131.sql.

-- ---------- 1. tables ----------
create table if not exists private.identities (
  provider text not null check (provider in ('google', 'telegram')),
  subject text not null,                       -- the fixed id Google / Telegram gives this person, never the email
  account_id uuid not null references private.accounts (id) on delete cascade,
  label text not null default '',              -- shown to the person: the email address or the Telegram name
  created_at timestamptz not null default now(),
  last_used timestamptz,
  primary key (provider, subject),
  unique (account_id, provider)
);
-- "Google says this is really ...": made only by the Edge Function gid-login, works once, 15 minutes
create table if not exists private.oauth_tickets (
  ticket_hash text primary key,
  provider text not null,
  subject text not null,
  label text not null default '',
  name text not null default '',
  email text,
  phone text,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
alter table private.accounts add column if not exists no_password boolean not null default false;   -- signed up with Google / Telegram, no password yet
alter table private.identities enable row level security;
alter table private.oauth_tickets enable row level security;
revoke all on private.identities, private.oauth_tickets from public, anon, authenticated;

-- ---------- 2. helpers ----------
create or replace function private.oauth_label(p_provider text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$ select case p_provider when 'google' then 'Google' else 'Telegram' end $$;

-- The ticket row, locked, when it still works
create or replace function private.ticket_of(p_ticket text) returns private.oauth_tickets
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare t private.oauth_tickets%rowtype;
begin
  if length(coalesce(p_ticket, '')) <> 64 then return null; end if;
  select * into t from private.oauth_tickets where ticket_hash = private.token_hash(p_ticket) and used_at is null and created_at > now() - interval '15 minutes' for update;
  return t;
end $$;

-- A new password, or a closed account: connect again
create or replace function private.identities_drop() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if new.pass_hash is distinct from old.pass_hash then
    new.no_password := false;
    delete from private.identities where account_id = new.id;
  end if;
  if new.status in ('disabled', 'rejected') or new.removed_at is not null then delete from private.identities where account_id = new.id; end if;
  return new;
end $$;
drop trigger if exists identities_drop on private.accounts;
create trigger identities_drop before update of pass_hash, status, removed_at on private.accounts for each row execute function private.identities_drop();

-- Same as in version 130, and the connections go too: a lost phone is often still signed in to Google and Telegram.
-- Used by a reset or changed password, "Sign out everywhere else" and "All phones and computers of this person".
create or replace function private.drop_trust(p_account uuid, p_token text, p_is_hash boolean default false) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare keep_ text;
begin
  select trust_hash into keep_ from private.sessions where token_hash = case when p_is_hash then p_token else private.token_hash(p_token) end and p_token is not null;
  update private.trusted_devices set revoked_at = now() where account_id = p_account and revoked_at is null and token_hash is distinct from keep_;
  delete from private.identities where account_id = p_account;
end $$;
-- One device signed out from another one (My devices, Settings → Devices). A person's own Sign out changes nothing here.
create or replace function private.identities_device() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if new.status is distinct from 'active' and old.status = 'active'
     and exists (select 1 from private.sessions s where s.token_hash = private.req_token_hash() and s.device_id is distinct from new.id) then
    delete from private.identities where account_id in (select id from private.accounts where staff_id = new.staff_id);
  end if;
  return null;
end $$;
drop trigger if exists identities_device on public.device_sessions;
create trigger identities_device after update of status on public.device_sessions for each row execute function private.identities_device();

-- ---------- 3. only for the Edge Function gid-login (service role) ----------
create or replace function public.gid_oauth_ticket(p_provider text, p_subject text, p_label text, p_name text, p_email text, p_phone text) returns text
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare t text := encode(gen_random_bytes(32), 'hex');
begin
  if p_provider not in ('google', 'telegram') or coalesce(btrim(p_subject), '') = '' then raise exception 'bad ticket'; end if;
  delete from private.oauth_tickets where created_at < now() - interval '1 day';
  insert into private.oauth_tickets (ticket_hash, provider, subject, label, name, email, phone)
  values (private.token_hash(t), p_provider, left(p_subject, 200), left(btrim(coalesce(p_label, '')), 120), left(btrim(coalesce(p_name, '')), 100),
    case when (private.norm_login(p_email)).kind = 'email' then lower(btrim(p_email)) end, case when (private.norm_login(p_phone)).kind = 'phone' then btrim(p_phone) end);   -- a number GID cannot use: the person types one
  return t;
end $$;

-- ---------- 4. for the app ----------
create or replace function public.gid_oauth_sign_in(p_ticket text, p_device text, p_trust text, p_info text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare t private.oauth_tickets%rowtype; a private.accounts%rowtype; acc uuid; known text; ver boolean; r jsonb;
begin
  t := private.ticket_of(p_ticket);
  if t.ticket_hash is null then return jsonb_build_object('ok', false, 'error', 'ticket_old'); end if;
  select account_id into acc from private.identities where provider = t.provider and subject = t.subject;
  if acc is null then   -- not connected yet: the ticket stays good for connecting or for a new account
    return jsonb_build_object('ok', false, 'error', 'link', 'provider', t.provider, 'label', t.label, 'name', t.name, 'phone', coalesce(t.phone, ''), 'email', coalesce(t.email, ''));
  end if;
  update private.oauth_tickets set used_at = now() where ticket_hash = t.ticket_hash;
  select * into a from private.accounts where id = acc for update;
  if a.status <> 'active' then perform private.sign_in_note(a.id, a.status); return jsonb_build_object('ok', false, 'error', a.status); end if;
  if not exists (select 1 from public.staff s where s.id = a.staff_id and s.left_on is null) then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;
  known := private.trust_of(a.id, p_trust);
  if private.needs_code(a.staff_id) then
    ver := exists (select 1 from private.trusted_devices d where d.token_hash = known and d.verified);
    if not ver then
      -- the code goes to the same Telegram: Telegram alone would be the only check
      if t.provider = 'telegram' then return jsonb_build_object('ok', false, 'error', 'use_password'); end if;
      r := private.ask_code(a.id, false, false, p_device, p_info);
      if r is not null then return r; end if;
      update private.identities set last_used = now() where provider = t.provider and subject = t.subject;
      return private.finish_sign_in(a.id, false, false, p_device, p_info, known, false);
    end if;
  end if;
  update private.identities set last_used = now() where provider = t.provider and subject = t.subject;
  return private.finish_sign_in(a.id, false, false, p_device, p_info, known, null);
end $$;

-- Connect to the account that is signed in. Always asks for the GID password.
create or replace function public.gid_oauth_link(p_token text, p_ticket text, p_password text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; t private.oauth_tickets%rowtype; other uuid; nm text; at_ text;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  t := private.ticket_of(p_ticket);
  if t.ticket_hash is null then return jsonb_build_object('ok', false, 'error', 'ticket_old'); end if;
  if a.no_password then return jsonb_build_object('ok', false, 'error', 'no_password'); end if;
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    perform private.sign_in_note(acc, 'wrong_current');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  select account_id into other from private.identities where provider = t.provider and subject = t.subject;
  if other is not null and other <> acc then return jsonb_build_object('ok', false, 'error', 'taken'); end if;
  update private.oauth_tickets set used_at = now() where ticket_hash = t.ticket_hash;
  begin
    insert into private.identities (provider, subject, account_id, label) values (t.provider, t.subject, acc, t.label)
    on conflict (account_id, provider) do update set subject = excluded.subject, label = excluded.label, created_at = now(), last_used = null;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'taken');
  end;
  nm := private.oauth_label(t.provider);
  at_ := to_char(now() at time zone 'Asia/Phnom_Penh', 'DD Mon HH24:MI');
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, nm || ' sign-in connected', 'accounts', acc::text, a.full_name);
  begin
    insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, read, at, kind, module, title_km, body_km)
    values (a.staff_id, null, nm || ' was connected to your GID account', at_ || '. It can now sign you in. Not you? Remove it in My account and change your password.',
      'device_sessions', 'mine', false, now(), 'info', 'admin', nm || ' ត្រូវបានភ្ជាប់ទៅគណនី GID របស់អ្នក',
      at_ || '។ ឥឡូវអាចប្រើវាដើម្បីចូលបាន។ មិនមែនអ្នក? សូមដកវាចេញនៅ «គណនីរបស់ខ្ញុំ» ហើយប្តូរពាក្យសម្ងាត់។');
  exception when others then null;   -- an alert never blocks the work
  end;
  return jsonb_build_object('ok', true, 'provider', t.provider, 'label', t.label);
end $$;

create or replace function public.gid_oauth_unlink(p_token text, p_provider text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  if a.no_password then return jsonb_build_object('ok', false, 'error', 'no_password'); end if;   -- it would be the last way in
  delete from private.identities where account_id = acc and provider = p_provider;
  if found then
    insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, private.oauth_label(p_provider) || ' sign-in removed', 'accounts', acc::text, a.full_name);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- My account: what is connected
create or replace function public.gid_my_sign_in(p_token text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare acc uuid := private.session_ready(p_token);
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  return jsonb_build_object('ok', true, 'no_password', (select no_password from private.accounts where id = acc),
    'list', coalesce((select jsonb_agg(jsonb_build_object('provider', provider, 'label', label) order by provider) from private.identities where account_id = acc), '[]'::jsonb));
end $$;

-- A new account with Google or Telegram. Waits for approval like every other one.
create or replace function public.gid_oauth_sign_up(p_ticket text, p_name text, p_phone text, p_note text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare t private.oauth_tickets%rowtype; lg text; n record; r jsonb; acc uuid;
begin
  t := private.ticket_of(p_ticket);
  if t.ticket_hash is null then return jsonb_build_object('ok', false, 'error', 'ticket_old'); end if;
  if exists (select 1 from private.identities where provider = t.provider and subject = t.subject) then return jsonb_build_object('ok', false, 'error', 'exists'); end if;
  lg := coalesce(t.email, t.phone, nullif(btrim(coalesce(p_phone, '')), ''), '');
  r := public.gid_sign_up(lg, 'a1' || encode(gen_random_bytes(24), 'hex'), p_name,
    '[' || private.oauth_label(t.provider) || ' · ' || t.label || case when t.email is null and t.phone is null then ' · phone number typed, not checked' else '' end || '] ' || left(btrim(coalesce(p_note, '')), 300));   -- nobody knows this password; HR gives a real one when asked
  if (r ->> 'ok')::boolean is not true then return r; end if;
  n := private.norm_login(lg);
  select id into acc from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val);
  update private.accounts set no_password = true where id = acc;
  insert into private.identities (provider, subject, account_id, label) values (t.provider, t.subject, acc, t.label);
  update private.oauth_tickets set used_at = now() where ticket_hash = t.ticket_hash;
  return r;
end $$;

revoke all on function private.oauth_label(text), private.ticket_of(text), private.identities_drop(), private.identities_device() from public;
revoke all on function public.gid_oauth_ticket(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.gid_oauth_ticket(text, text, text, text, text, text) to service_role;
revoke all on function public.gid_oauth_sign_in(text, text, text, text), public.gid_oauth_link(text, text, text), public.gid_oauth_unlink(text, text),
  public.gid_my_sign_in(text), public.gid_oauth_sign_up(text, text, text, text) from public;
grant execute on function public.gid_oauth_sign_in(text, text, text, text), public.gid_oauth_link(text, text, text), public.gid_oauth_unlink(text, text),
  public.gid_my_sign_in(text), public.gid_oauth_sign_up(text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

-- GID Management System - update for version 132: Bidding org charts (asked by Jack, 25 Dec 2026).
-- One new table, bid_charts: org charts made for tenders. Being on one of these charts gives a person nothing and tells them nothing:
-- the table is not connected to projects, project teams, alerts, chat rooms or report reminders.
-- Who: only Quantity Surveying, the Document Controller (tag DOC) and the MD can read, make, change or remove a chart. The database checks it.
-- layout = who sits beside or under whom on the A3 page (empty = the app arranges the people itself).
-- Nothing is ever deleted: Remove only marks the chart. The database keeps who made it and who changed it last.
-- Needs update-v29.sql (numbers) and update-v123.sql (roles). Run it BEFORE version 132 of the app goes online. Safe to run twice.
-- After running this file again, run update-v147.sql and update-v149.sql too (phone numbers, team schedule).
-- To go back: supabase/undo-v132.sql.
do $$
begin
  if to_regprocedure('public.gid_req_roles()') is null or to_regprocedure('private.gid_number()') is null then
    raise exception 'Run supabase/update-v29.sql and update-v123.sql first. Nothing was changed.';
  end if;
end $$;

create table if not exists public.bid_charts (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  chart_no text, name text, client text, location text, site_visit_id text, md_id text, pm_id text, team jsonb, layout jsonb,
  author_id text, updated_by text, updated_at timestamptz, removed_at timestamptz, removed_by text, removed_reason text
);
create unique index if not exists bid_charts_no_uq on public.bid_charts (chart_no) where chart_no is not null;

-- only this one rule may stand on the table (any wider one is taken away)
alter table public.bid_charts enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'bid_charts' loop
    execute format('drop policy %I on public.bid_charts', p.policyname);
  end loop;
end $$;
create policy "bidding team" on public.bid_charts for all to anon, authenticated
  using ((select public.gid_req_roles()) && array['MD', 'DOC', 'G:QS']) with check ((select public.gid_req_roles()) && array['MD', 'DOC', 'G:QS']);
grant select, insert, update on public.bid_charts to anon, authenticated;
revoke delete, truncate on public.bid_charts from anon, authenticated;

create or replace function public.bid_charts_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  me := public.gid_req_staff();
  if tg_op = 'INSERT' then
    new.author_id := me; new.created_at := now(); new.removed_at := null; new.removed_by := null; new.removed_reason := null;
  else
    if old.removed_at is not null then raise exception 'This org chart was removed.' using errcode = '42501'; end if;
    new.id := old.id; new.chart_no := old.chart_no; new.author_id := old.author_id; new.created_at := old.created_at;
    if new.removed_at is not null then new.removed_at := now(); new.removed_by := me; end if;
  end if;
  if coalesce(btrim(new.name), '') = '' then raise exception 'Type the bid or project name.' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(new.team, '[]'::jsonb)) <> 'array' then raise exception 'The team list is not valid.' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(new.layout, '[]'::jsonb)) not in ('array', 'null') then raise exception 'The layout is not valid.' using errcode = '22023'; end if;
  new.updated_by := me; new.updated_at := now();
  return new;
end $$;
drop trigger if exists bid_charts_guard on public.bid_charts;
create trigger bid_charts_guard before insert or update on public.bid_charts for each row execute function public.bid_charts_guard();
-- two people saving at the same moment never get the same number
drop trigger if exists gid_number on public.bid_charts;
create trigger gid_number before insert on public.bid_charts for each row execute function private.gid_number('chart_no');

notify pgrst, 'reload schema';

-- Check: expect 1 rule, 2 triggers
select (select count(*) from pg_policies where schemaname = 'public' and tablename = 'bid_charts') as rules,
       (select count(*) from pg_trigger where tgrelid = 'public.bid_charts'::regclass and not tgisinternal) as triggers;

-- GID Management System - update for version 136: the sign-in code by email, Telegram as the spare (chosen by Jack, 25 Dec 2026).
--   The MD, System Admins, backup admin and HR on a new phone or computer: first the GID password, then a 6-digit code. It goes to the email
--   address they saved in My account; "Send it to Telegram instead" sends a second code there. No email saved yet: Telegram, as before.
--   Each person saves that address with the GID password and a code sent to it. Nobody else can see or change it.
--   Backup codes are gone. For somebody shut out there is still private.give_code (see update-v130.sql): one emergency code for 24 hours.
--   Google first, and no Telegram: the password is asked. A code by email is never sent to somebody who came with Google.
-- Emails go out through Resend, with the key already in private.settings (email_api_key, used by "Forgot password"). See docs/EMAIL-CODES.md.
-- Nothing is sent by email until private.settings mail_on = 1. Without an own web domain (setting email_from) Resend sends only to its owner:
-- the address in the setting admin_email. Everybody else keeps getting the code by Telegram.
-- Nobody is signed out by this file. Needs update-v131.sql (if update-v130 or update-v131 is ever run again, run this one again after them).
-- Safe to run twice. Put version 136 of the app online first. To go back: supabase/undo-v136.sql.

-- ---------- 1. tables ----------
create table if not exists private.code_emails (
  account_id uuid primary key references private.accounts (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);
-- "Is this your address?": one waiting check per account, 10 minutes, 5 tries
create table if not exists private.email_checks (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references private.accounts (id) on delete cascade,
  email text not null,
  code_hash text not null,
  tries int not null default 0,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
alter table private.sign_in_codes add column if not exists via text not null default 'telegram';
alter table private.sign_in_codes add column if not exists code_hash2 text;   -- the second code, sent to Telegram on request
alter table private.code_emails enable row level security;
alter table private.email_checks enable row level security;
revoke all on private.code_emails, private.email_checks from public, anon, authenticated;

-- ---------- 2. helpers ----------
create or replace function private.mail_on() returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select exists (select 1 from private.settings where key = 'mail_on' and btrim(value) = '1')
$$;

create or replace function private.mail_mask(p_email text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$ select left(p_email, 1) || '•••@' || split_part(p_email, '@', 2) $$;

create or replace function private.six_digits() returns text
language sql volatile security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
  select lpad((abs(('x' || encode(gen_random_bytes(7), 'hex'))::bit(56)::bigint) % 1000000)::text, 6, '0')
$$;

-- Can Resend deliver to this address? Any address with an own domain (email_from), else only the owner's.
create or replace function private.mail_can(p_to text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select private.mail_on() and exists (select 1 from private.settings where key = 'email_api_key' and btrim(value) <> '')
    and (exists (select 1 from private.settings where key = 'email_from' and btrim(value) <> '' and value !~* '@resend[.]dev')
      or exists (select 1 from private.settings where key = 'admin_email' and lower(btrim(value)) = lower(p_to)))
$$;

-- p_kind: code (signing in) or check (saving the address). Fixed words, so this can send nothing else. The code is not in the subject (lock screens show it).
create or replace function private.mail_code(p_to text, p_code text, p_info text, p_kind text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare k text; f text; inn boolean := p_kind = 'code'; top text; why text; nott text; km text; never text := 'Never give it to anyone, not even GID staff.';
begin
  if p_to is null or p_code !~ '^[0-9]{6}$' or not private.mail_can(p_to) then return false; end if;
  select btrim(value) into k from private.settings where key = 'email_api_key';
  select nullif(btrim(value), '') into f from private.settings where key = 'email_from';
  top := case when inn then 'Your GID sign-in code' else 'Confirm your email for GID' end;
  why := case when inn then 'Asked on ' || private.info_txt(p_info) || ' · '
      || to_char(now() at time zone 'Asia/Phnom_Penh', 'DD Mon HH24:MI') || '. It works for 10 minutes.'
    else 'Type this code in My account. It works for 10 minutes.' end;
  nott := case when inn then 'Not you? Somebody knows your password: change it in GID now.' else 'Not you? Ignore this email.' end;
  km := case when inn then 'លេខកូដចូល GID របស់អ្នក ប្រើបាន ១០ នាទី។ កុំប្រាប់អ្នកណាឱ្យសោះ។ បើមិនមែនជាអ្នក សូមប្តូរពាក្យសម្ងាត់ភ្លាម។'
    else 'សូមវាយលេខកូដនេះនៅ «គណនីរបស់ខ្ញុំ»។ ប្រើបាន ១០ នាទី។ បើមិនមែនជាអ្នក សូមកុំខ្វល់។' end;
  perform net.http_post(url := 'https://api.resend.com/emails', timeout_milliseconds := 20000,
    headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Content-Type', 'application/json'),
    body := jsonb_build_object('from', coalesce(f, 'GID Management <onboarding@resend.dev>'), 'to', jsonb_build_array(p_to), 'subject', top,
      'text', top || ': ' || p_code || E'\n\n' || why || E'\n' || never || E'\n' || nott || E'\n\n' || km || E'\n\nGreen In Design Management System',
      'html', '<div style="font-family:Arial,''Noto Sans Khmer'',sans-serif;max-width:460px;margin:auto;color:#14261c;font-size:15px;line-height:1.6"><p style="margin:0 0 6px;font-weight:bold">' || top
        || '</p><p style="margin:0 0 14px;padding:14px 18px;background:#eaf5e4;border-radius:12px;font-size:32px;font-weight:bold;letter-spacing:6px">' || p_code
        || '</p><p style="margin:0 0 10px">' || public.tg_esc(why) || '<br>' || never || '<br><b>' || nott || '</b></p><p style="margin:0 0 14px">' || km
        || '</p><p style="margin:0;color:#62756a;font-size:13px">Green In Design Management System</p></div>'));
  return true;
exception when others then return false;
end $$;

create or replace function private.tg_code(p_chat text, p_code text, p_info text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if p_chat is null or p_chat !~ '^[0-9]+$' then return false; end if;   -- a person's own chat only: a group starts with a minus
  return private.tg_send(p_chat, '🔐 <b>GID sign-in code: <code>' || p_code || '</code></b>' || E'\n' || public.tg_esc(private.info_txt(p_info)) || ' · '
      || to_char(now() at time zone 'Asia/Phnom_Penh', 'DD Mon HH24:MI') || E'\nIt works for 10 minutes. Never give it to anyone, not even GID staff.'
      || E'\n<b>Not you?</b> Somebody knows your password: change it in GID now.'
      || E'\n\nលេខកូដចូល GID៖ <code>' || p_code || '</code> ប្រើបាន ១០ នាទី។ កុំប្រាប់អ្នកណាឱ្យសោះ។ បើមិនមែនជាអ្នក សូមប្តូរពាក្យសម្ងាត់ភ្លាម។');
end $$;

-- ---------- 3. signing in ----------
-- Same as in version 130, with the email first (p_pass: the password was just typed)
drop function if exists private.ask_code(uuid, boolean, boolean, text, text);
create or replace function private.ask_code(p_account uuid, p_used_temp boolean, p_admin boolean, p_device text, p_info text, p_pass boolean default false) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare a private.accounts%rowtype; chat text; code text; ch uuid; b bytea; n int; first_ timestamptz; sent boolean := false; has_backup boolean; mark text; mailto text; way text := '';
begin
  select * into a from private.accounts where id = p_account for update;
  mark := md5(case when p_used_temp then a.temp_hash else a.pass_hash end);
  select btrim(telegram_chat_id) into chat from public.staff where id = a.staff_id;
  has_backup := private.backup_left(a.id) > 0;
  -- by email only after the password: somebody who came with Google may be holding the same mailbox
  if p_pass and private.mail_on() then select e.email into mailto from private.code_emails e where e.account_id = a.id; end if;
  -- "Forgot password" sends the temporary password of these people to admin_email: the code must not go to the same mailbox
  if p_used_temp and not private.is_key_staff(a.staff_id) and exists (select 1 from private.settings where key = 'admin_email' and lower(btrim(value)) = mailto) then mailto := null; end if;
  -- counted per password, so a new or temporary password is not held up by somebody who knew the earlier one
  select count(*), min(created_at) into n, first_ from private.sign_in_codes c where c.account_id = a.id and c.pass_mark = mark and c.sent and c.created_at > now() - interval '1 hour';
  if n >= 6 and not has_backup then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', greatest(1, ceil(extract(epoch from (first_ + interval '1 hour' - now())) / 60)::int));
  end if;
  b := gen_random_bytes(8);
  code := lpad((abs(('x' || encode(substr(b, 1, 7), 'hex'))::bit(56)::bigint) % 1000000)::text, 6, '0');
  if n < 6 and mailto is not null and private.mail_code(mailto, code, p_info, 'code') then way := 'email';
  elsif n < 6 and private.tg_code(chat, code, p_info) then way := 'telegram'; end if;
  sent := way <> '';
  if not sent and not has_backup and not p_pass then return jsonb_build_object('ok', false, 'error', 'password_first'); end if;   -- Google alone is not enough
  if not sent and not has_backup and a.code_since is null then return null; end if;
  if not sent then code := encode(gen_random_bytes(16), 'hex'); end if;   -- only a backup code can answer
  insert into private.sign_in_codes (account_id, code_hash, used_temp, admin, pass_mark, sent, via)
  values (a.id, crypt(code, gen_salt('bf', 6)), p_used_temp, p_admin, mark, sent, way) returning id into ch;
  delete from private.sign_in_codes where created_at < now() - interval '1 day';
  delete from private.sign_in_codes where id in (select c.id from private.sign_in_codes c where c.account_id = a.id and not c.sent order by c.created_at desc offset 50);
  if sent then perform private.sign_in_note(a.id, 'code_sent'); end if;
  return jsonb_build_object('ok', false, 'error', 'code', 'challenge', ch, 'sent', sent, 'backup', has_backup, 'via', way,
    'to', case when way = 'email' then private.mail_mask(mailto) end, 'telegram', way = 'email' and chat ~ '^[0-9]+$' and not (p_used_temp and private.is_key_staff(a.staff_id)));
end $$;

-- Same as in version 130: it tells ask_code that the password was right
create or replace function private.sign_in(p_login text, p_password text, p_device text, p_trust text, p_info text, p_admin boolean)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; st_left date; st_found boolean; used_temp boolean := false; wait_min int; known text; r jsonb;
begin
  delete from private.sessions where expires_at < now() - interval '7 days';
  n := private.norm_login(p_login);
  if n.kind is not null then
    select * into a from private.accounts
    where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)
    for update;
  end if;
  -- many wrong tries from this connection: wait, except for people who signed in from it before (their own account lock still counts)
  wait_min := private.sign_in_wait();
  if wait_min > 0 and not exists (select 1 from private.sign_in_log l where l.account_id = a.id and l.ip = private.req_ip() and l.result = 'ok' and l.at > now() - interval '30 days') then
    perform private.sign_in_note(null, 'ip_limit');
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', wait_min);
  end if;
  if a.id is null then
    perform crypt(coalesce(p_password, ''), gen_salt('bf', 10));
    perform private.sign_in_note(null, 'wrong');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if a.locked_until is not null and a.locked_until > now() then
    perform private.sign_in_note(a.id, 'locked');
    return jsonb_build_object('ok', false, 'error', 'locked',
      'minutes', greatest(1, ceil(extract(epoch from (a.locked_until - now())) / 60)::int));
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    if a.temp_hash is not null and a.temp_expires > now() and crypt(coalesce(p_password, ''), a.temp_hash) = a.temp_hash then
      used_temp := true;   -- v27: the temporary password from "Forgot password"
    else
      perform private.sign_in_note(a.id, 'wrong');
      perform private.wrong_password(a.id);
      return jsonb_build_object('ok', false, 'error', 'wrong');
    end if;
  end if;
  update private.accounts set failed_count = 0, locked_until = null where id = a.id;
  if a.status <> 'active' then perform private.sign_in_note(a.id, a.status); return jsonb_build_object('ok', false, 'error', a.status); end if;
  select true, left_on into st_found, st_left from public.staff where id = a.staff_id;
  if st_found is null or st_left is not null then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;
  if p_admin and not private.is_admin_staff(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'not_admin'); end if;
  known := private.trust_of(a.id, p_trust);
  if private.needs_code(a.staff_id) and not exists (select 1 from private.trusted_devices d where d.token_hash = known and d.verified) then
    r := private.ask_code(a.id, used_temp, p_admin, p_device, p_info, true);
    if r is not null then return r; end if;   -- null: this person has no email or Telegram for codes yet
    return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, false);
  end if;
  return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, null);
end $$;

-- The email did not arrive: one more code for the same request, to Telegram. Both codes work, together 5 tries.
create or replace function public.gid_code_telegram(p_challenge text, p_info text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare c private.sign_in_codes%rowtype; a private.accounts%rowtype; chat text; code text := private.six_digits();
begin
  begin select * into c from private.sign_in_codes where id = p_challenge::uuid; exception when others then c.id := null; end;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'code_old'); end if;
  select * into a from private.accounts where id = c.account_id for update;
  select * into c from private.sign_in_codes where id = c.id;
  if c.id is null or c.via <> 'email' or c.done_at is not null or c.tries >= 5 or c.created_at < now() - interval '10 minutes' or a.status <> 'active'
     or c.pass_mark is distinct from md5(case when c.used_temp then a.temp_hash else a.pass_hash end) or (c.used_temp and coalesce(a.temp_expires, now()) <= now())
     or not exists (select 1 from public.staff s where s.id = a.staff_id and s.left_on is null) then
    return jsonb_build_object('ok', false, 'error', 'code_old');
  end if;
  if c.code_hash2 is not null then return jsonb_build_object('ok', true); end if;   -- once per request
  -- the temporary password of these people came by Telegram: a code there too would make Telegram the only check
  if c.used_temp and private.is_key_staff(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'no_telegram'); end if;
  select btrim(telegram_chat_id) into chat from public.staff where id = a.staff_id;
  if not private.tg_code(chat, code, p_info) then return jsonb_build_object('ok', false, 'error', 'no_telegram'); end if;
  update private.sign_in_codes set code_hash2 = crypt(code, gen_salt('bf', 6)) where id = c.id;
  return jsonb_build_object('ok', true);
end $$;

-- Second step: the code from the email or from Telegram, or an emergency code
create or replace function public.gid_sign_in_code(p_challenge text, p_code text, p_device text, p_info text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare c private.sign_in_codes%rowtype; a private.accounts%rowtype; t text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')); good boolean := false;
begin
  begin select * into c from private.sign_in_codes where id = p_challenge::uuid; exception when others then c.id := null; end;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'code_old'); end if;
  select * into a from private.accounts where id = c.account_id for update;   -- one try at a time for one account
  select * into c from private.sign_in_codes where id = c.id;
  if c.done_at is not null or c.tries >= 5 or c.created_at < now() - interval '10 minutes' or a.status <> 'active'
     or c.pass_mark is distinct from md5(case when c.used_temp then a.temp_hash else a.pass_hash end) or (c.used_temp and coalesce(a.temp_expires, now()) <= now())
     or not exists (select 1 from public.staff s where s.id = a.staff_id and s.left_on is null) or (c.admin and not private.is_admin_staff(a.staff_id)) then
    return jsonb_build_object('ok', false, 'error', 'code_old');
  end if;
  update private.sign_in_codes set tries = tries + 1 where id = c.id;
  if t ~ '^[0-9]{6}$' then
    good := crypt(t, c.code_hash) = c.code_hash or (c.code_hash2 is not null and crypt(t, c.code_hash2) = c.code_hash2);   -- the one by email or the one by Telegram
  elsif length(t) = 10 then
    update private.backup_codes set used_at = now() where account_id = a.id and used_at is null and (expires_at is null or expires_at > now()) and code_hash = private.token_hash(a.id::text || t);
    good := found;
    if good then
      insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, 'Emergency code used', 'accounts', a.id::text, a.full_name);
      perform private.tg_send((select telegram_chat_id from public.staff where id = a.staff_id), '🔐 <b>An emergency code was used to sign in to your GID account.</b>' || E'\nNot you? Change your password now.');
    end if;
  end if;
  if not good then
    perform private.sign_in_note(a.id, 'wrong');
    return jsonb_build_object('ok', false, 'error', case when c.tries + 1 >= 5 then 'code_old' else 'code_wrong' end);
  end if;
  update private.sign_in_codes set done_at = now() where account_id = a.id and done_at is null;
  return private.finish_sign_in(a.id, c.used_temp, c.admin, p_device, p_info, null, true);
end $$;

-- ---------- 4. My account: the address for the codes ----------
create or replace function public.gid_my_code_email(p_token text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare acc uuid := private.session_ready(p_token);
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  return jsonb_build_object('ok', true, 'on', private.mail_on() and private.needs_code((select staff_id from private.accounts where id = acc)),
    'email', (select email from private.code_emails where account_id = acc));
end $$;

-- First step: password and address; a code goes to that address
create or replace function public.gid_code_email_ask(p_token text, p_password text, p_email text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; em text := lower(btrim(coalesce(p_email, ''))); code text := private.six_digits();
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  if not private.needs_code(a.staff_id) or not private.mail_on() then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if em !~ '^[a-z0-9._%+-]{1,64}@[a-z0-9-]+([.][a-z0-9-]+)*[.][a-z]{2,24}$' or length(em) > 120 then return jsonb_build_object('ok', false, 'error', 'bad_email'); end if;
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    perform private.sign_in_note(acc, 'wrong_current');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if (select count(*) from private.email_checks where account_id = acc and created_at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 60);
  end if;
  if not private.mail_can(em) then return jsonb_build_object('ok', false, 'error', 'mail_owner'); end if;   -- no own domain yet: Resend sends only to its owner
  if not private.mail_code(em, code, '', 'check') then return jsonb_build_object('ok', false, 'error', 'mail'); end if;
  update private.email_checks set done_at = now() where account_id = acc and done_at is null;   -- only the newest one counts
  insert into private.email_checks (account_id, email, code_hash) values (acc, em, crypt(code, gen_salt('bf', 6)));
  delete from private.email_checks where created_at < now() - interval '1 day';
  return jsonb_build_object('ok', true);
end $$;

-- Second step: the code from that email
create or replace function public.gid_code_email_set(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; k private.email_checks%rowtype; old text;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  select * into k from private.email_checks where account_id = acc and done_at is null order by created_at desc limit 1;
  if k.id is null or k.tries >= 5 or k.created_at < now() - interval '10 minutes' then return jsonb_build_object('ok', false, 'error', 'code_old'); end if;
  update private.email_checks set tries = tries + 1 where id = k.id;
  if crypt(regexp_replace(coalesce(p_code, ''), '[^0-9]', '', 'g'), k.code_hash) <> k.code_hash then return jsonb_build_object('ok', false, 'error', 'code_wrong'); end if;
  update private.email_checks set done_at = now() where id = k.id;
  select email into old from private.code_emails where account_id = acc;
  insert into private.code_emails (account_id, email) values (acc, k.email) on conflict (account_id) do update set email = excluded.email, created_at = now();
  update private.accounts set code_since = coalesce(code_since, now()) where id = acc;   -- from now on never without a code
  if old is distinct from k.email then
    insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, 'Email for sign-in codes saved', 'accounts', acc::text, a.full_name);
    begin
      insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, read, at, kind, module, title_km, body_km)
      values (a.staff_id, null, 'The email for your GID sign-in codes was saved', 'Codes now go to ' || private.mail_mask(k.email) || '. Not you? Change your password now and tell the System Admin.',
        'device_sessions', 'mine', false, now(), 'info', 'admin', 'បានរក្សាទុកអ៊ីមែលសម្រាប់លេខកូដចូល GID របស់អ្នក',
        'លេខកូដទៅ ' || private.mail_mask(k.email) || '។ មិនមែនអ្នក? សូមប្តូរពាក្យសម្ងាត់ភ្លាម ហើយប្រាប់អ្នកគ្រប់គ្រងប្រព័ន្ធ។');
    exception when others then null;   -- an alert never blocks the work
    end;
  end if;
  return jsonb_build_object('ok', true, 'email', k.email);
end $$;

-- ---------- 5. no more backup codes ----------
drop function if exists public.gid_backup_codes(text, text);
delete from private.backup_codes where expires_at is null;   -- the ones on paper; emergency codes from private.give_code stay

revoke all on function private.ask_code(uuid, boolean, boolean, text, text, boolean), private.mail_on(), private.mail_can(text), private.mail_mask(text), private.six_digits(),
  private.mail_code(text, text, text, text), private.tg_code(text, text, text) from public;
revoke all on function public.gid_code_telegram(text, text), public.gid_my_code_email(text), public.gid_code_email_ask(text, text, text), public.gid_code_email_set(text, text) from public;
grant execute on function public.gid_code_telegram(text, text), public.gid_my_code_email(text), public.gid_code_email_ask(text, text, text), public.gid_code_email_set(text, text) to anon, authenticated;

notify pgrst, 'reload schema';

-- Version 138: a locked copy of the whole database every night.
-- Safe to run again. Undo: supabase/undo-v138.sql. Guide in plain words: docs/BACKUP.md
--
-- How it works: at 02:00 Phnom Penh time the database calls the Edge Function "gid-backup". It reads every table, locks the copy with
-- the public half of the recovery key and puts it on Google Drive; on Sundays also in the Telegram chat of the person who made the key.
-- The other half of the key exists only in the file that person downloaded: nothing on the server can open a copy.

create table if not exists private.backup_log (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'night',          -- night | hand
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  file_name text, bytes bigint, rows_n bigint, files_n int, telegram boolean, note text
);
alter table private.backup_log enable row level security;
revoke all on private.backup_log from public, anon, authenticated;

insert into private.settings (key, value) values ('backup_hook_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict (key) do nothing;

create or replace function private.backup_hook_ok(p_hook text) returns boolean
language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select exists (select 1 from private.settings where key = 'backup_hook_secret' and length(value) >= 32 and value = p_hook)
$$;

-- What goes into the copy. Left out on purpose: secret keys, open sign-ins and codes, push addresses and send logs. They are made again after a restore.
create or replace function private.backup_tables() returns table (sch text, tbl text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select n.nspname::text, c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and ((n.nspname = 'public' and c.relname not in ('push_subscriptions', 'tg_send_lock', 'device_sessions', 'staff_presence'))
     or (n.nspname = 'private' and c.relname in ('accounts', 'identities', 'code_emails', 'code_staff', 'chat_removed', 'file_trash')))
  order by 1 desc, 2
$$;

-- ---------- for the Edge Function (service role only, and only with the hook secret) ----------
create or replace function public.gid_backup_job(p_hook text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare l private.backup_log%rowtype; k jsonb;
begin
  if not private.backup_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  select * into l from private.backup_log where id = p_id and finished_at is null and started_at > now() - interval '15 minutes';
  if l.id is null then return jsonb_build_object('ok', false, 'error', 'job'); end if;
  select value::jsonb into k from private.settings where key = 'backup_key';
  if k is null then return jsonb_build_object('ok', false, 'error', 'no_key'); end if;
  return jsonb_build_object('ok', true, 'key', k ->> 'public', 'key_id', k ->> 'id', 'day', to_char(now() at time zone 'Asia/Phnom_Penh', 'YYYY-MM-DD'),
    'time', to_char(now() at time zone 'Asia/Phnom_Penh', 'HH24MI'),
    -- the old photos in Supabase storage: with the first copy of every month
    'files', not exists (select 1 from private.backup_log b where b.ok and b.files_n is not null and to_char(b.started_at at time zone 'Asia/Phnom_Penh', 'YYYY-MM') = to_char(now() at time zone 'Asia/Phnom_Penh', 'YYYY-MM')),
    'telegram', case when l.kind = 'hand' or extract(isodow from now() at time zone 'Asia/Phnom_Penh') = 7
      or not exists (select 1 from private.backup_log b where b.ok and b.telegram and b.started_at > now() - interval '7 days')
      then (select nullif(btrim(coalesce(s.telegram_chat_id, '')), '') from public.staff s where s.id = k ->> 'by' and private.is_boss_staff(s.id)) end,
    'tables', (select jsonb_agg(jsonb_build_array(sch, tbl)) from private.backup_tables()));
end $$;

create or replace function public.gid_backup_rows(p_hook text, p_schema text, p_table text, p_after text, p_n int) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare r jsonb; pk text;
begin
  if not private.backup_hook_ok(p_hook) or not exists (select 1 from private.backup_tables() where sch = p_schema and tbl = p_table) then raise exception 'not allowed' using errcode = '42501'; end if;
  -- page by the primary key, as text (two columns: joined). The rows travel as text, so no program on the way can round a number.
  select string_agg(format('t.%I::text', a.attname), ' || chr(31) || ' order by a.attnum) into pk
  from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey) where i.indrelid = format('%I.%I', p_schema, p_table)::regclass and i.indisprimary;
  if pk is null then raise exception 'table % has no primary key', p_table; end if;
  execute format('select jsonb_build_object(''rows'', coalesce(jsonb_agg(x.j order by x.k), ''[]''::jsonb)::text, ''n'', count(*), ''last'', max(x.k)) from (select to_jsonb(t) j, (%s) collate "C" k from %I.%I t where $1 is null or ((%s) collate "C") > $1 order by 2 limit $2) x',
    pk, p_schema, p_table, pk) into r using p_after, least(greatest(p_n, 1), 5000);
  return r;
end $$;

create or replace function public.gid_backup_done(p_hook text, p_id uuid, p_ok boolean, p_info jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.backup_hook_ok(p_hook) then return jsonb_build_object('ok', false, 'error', 'hook'); end if;
  if p_info ? 'photos' then   -- the photo file comes after the copy itself and never changes its result
    update private.backup_log set files_n = (p_info ->> 'photos')::int, note = coalesce(left(p_info ->> 'note', 400), note) where id = p_id and ok;
    return jsonb_build_object('ok', true);
  end if;
  update private.backup_log set finished_at = now(), ok = p_ok, file_name = left(p_info ->> 'name', 200), bytes = (p_info ->> 'bytes')::bigint, rows_n = (p_info ->> 'rows')::bigint,
    telegram = (p_info ->> 'telegram')::boolean, note = left(p_info ->> 'note', 400)
  where id = p_id and finished_at is null;
  delete from private.backup_log where started_at < now() - interval '400 days';
  return jsonb_build_object('ok', true);
end $$;

-- ---------- start and watch ----------
create or replace function private.backup_start(p_kind text) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare hook text; v uuid;
begin
  if not exists (select 1 from private.settings where key = 'backup_key') then return null; end if;   -- not switched on yet
  select value into hook from private.settings where key = 'backup_hook_secret';
  insert into private.backup_log (kind) values (p_kind) returning id into v;
  perform net.http_post(url := 'https://bsqbdfpgsrsostronjyv.supabase.co/functions/v1/gid-backup/run', body := jsonb_build_object('id', v),
    headers := jsonb_build_object('content-type', 'application/json', 'x-gid-hook', hook), timeout_milliseconds := 5000);
  return v;
end $$;

-- 03:30: no good copy in the last 26 hours → Telegram to the MD, the System Admin and the backup admin
create or replace function private.backup_watch() returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare s record; last_ timestamptz; why text;
begin
  if not exists (select 1 from private.settings where key = 'backup_key' and (value::jsonb ->> 'at')::timestamptz < now() - interval '26 hours') then return; end if;
  select max(started_at) into last_ from private.backup_log where ok;
  if last_ > now() - interval '26 hours' then return; end if;
  select note into why from private.backup_log order by started_at desc limit 1;
  for s in select telegram_chat_id c from public.staff where left_on is null and private.is_key_staff(id) and coalesce(btrim(telegram_chat_id), '') <> '' loop
    perform private.tg_send(s.c, '⚠️ <b>GID backup did not work last night</b>' || chr(10) || 'Last good copy: ' || coalesce(to_char(last_ at time zone 'Asia/Phnom_Penh', 'DD Mon YYYY HH24:MI'), 'none yet')
      || coalesce(chr(10) || public.tg_esc(left(why, 200)), '') || chr(10) || 'GID still works. Open Settings → Backup and press Back up now, or ask your developer.');
  end loop;
end $$;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'gid-backup') then perform cron.unschedule('gid-backup'); end if;
  if exists (select 1 from cron.job where jobname = 'gid-backup-watch') then perform cron.unschedule('gid-backup-watch'); end if;
  perform cron.schedule('gid-backup', '0 19 * * *', $c$select private.backup_start('night')$c$);         -- 02:00 Phnom Penh
  perform cron.schedule('gid-backup-watch', '30 20 * * *', $c$select private.backup_watch()$c$);          -- 03:30 Phnom Penh
end $$;

-- ---------- for the app: Settings → Backup ----------
create or replace function public.gid_backup_status() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff(); k jsonb;
begin
  if me is null or not private.is_key_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  select value::jsonb into k from private.settings where key = 'backup_key';
  return jsonb_build_object('ok', true, 'on', k is not null, 'key_id', k ->> 'id', 'key_by', k ->> 'by', 'key_at', k ->> 'at', 'can_key', private.is_boss_staff(me),
    'last_ok', (select max(started_at) from private.backup_log where ok),
    'list', coalesce((select jsonb_agg(to_jsonb(x) order by x.started_at desc) from (select kind, started_at, finished_at, ok, file_name, bytes, rows_n, files_n, telegram, note
      from private.backup_log order by started_at desc limit 14) x), '[]'::jsonb));
end $$;

-- Save the public half of a new recovery key: MD / System Admin, with the password. The others with a key role are told.
create or replace function public.gid_backup_set_key(p_token text, p_password text, p_public text, p_id text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; s record; again boolean;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  if not private.is_boss_staff(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15);
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    perform private.sign_in_note(acc, 'wrong_current'); return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if coalesce(p_public, '') !~ '^[A-Za-z0-9+/=]+$' or length(p_public) not between 500 and 800 or coalesce(p_id, '') !~ '^[0-9A-F]{8}$' then return jsonb_build_object('ok', false, 'error', 'bad_key'); end if;
  again := exists (select 1 from private.settings where key = 'backup_key');
  insert into private.settings (key, value) values ('backup_key', jsonb_build_object('public', p_public, 'id', p_id, 'by', a.staff_id, 'at', now())::text) on conflict (key) do update set value = excluded.value;
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, case when again then 'Backup recovery key changed' else 'Daily backup switched on' end, 'accounts', p_id, 'Recovery key ' || p_id);
  for s in select telegram_chat_id c from public.staff where left_on is null and private.is_key_staff(id) and coalesce(btrim(telegram_chat_id), '') <> '' loop
    perform private.tg_send(s.c, '🔐 <b>' || case when again then 'GID backup: the recovery key was changed' else 'GID daily backup is on' end || '</b>' || chr(10) || 'Recovery key ' || p_id || ', by ' || public.tg_esc(a.full_name)
      || '. If nobody in the team did this, tell the System Admin now.');
  end loop;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.gid_backup_now() returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff();
begin
  if me is null or not private.is_key_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  perform pg_advisory_xact_lock(hashtext('gid_backup_now'));
  if exists (select 1 from private.backup_log where started_at > now() - interval '10 minutes' and (ok or finished_at is null)) then return jsonb_build_object('ok', false, 'error', 'wait'); end if;
  if private.backup_start('hand') is null then return jsonb_build_object('ok', false, 'error', 'no_key'); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function private.backup_hook_ok(text), private.backup_tables(), private.backup_start(text), private.backup_watch() from public, anon, authenticated;
revoke all on function public.gid_backup_job(text, uuid), public.gid_backup_rows(text, text, text, text, int), public.gid_backup_done(text, uuid, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.gid_backup_job(text, uuid), public.gid_backup_rows(text, text, text, text, int), public.gid_backup_done(text, uuid, boolean, jsonb) to service_role;
revoke all on function public.gid_backup_status(), public.gid_backup_set_key(text, text, text, text), public.gid_backup_now() from public;
grant execute on function public.gid_backup_status(), public.gid_backup_set_key(text, text, text, text), public.gid_backup_now() to anon, authenticated;

notify pgrst, 'reload schema';

-- Version 139: the app can no longer delete records. Safe to run again. Undo: supabase/undo-v139.sql
-- GID never deletes: people and records get a status ("Removed", "left") and stay in the history. The database keeps to that rule too.
-- Two lists are really shortened by the app and keep it: a project's team and the holidays.
-- Close-out, "Delete forever" of a site assessment and the clean-up jobs run inside the database and are not touched by this.
revoke delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
grant delete on public.project_members, public.holidays to anon, authenticated;
alter default privileges in schema public revoke delete, truncate, references, trigger on tables from anon, authenticated;   -- also for new tables

-- Check (read only), expect holidays and project_members:
-- select table_name from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and privilege_type = 'DELETE' order by 1;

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

-- Version 142: early warning and the emergency button.
-- Needs update-v138.sql. Safe to run again. Undo: supabase/undo-v142.sql
--
--   The MD, the System Admin and the backup admin get a Telegram message at once when:
--     1. there are many wrong passwords (one account, one internet connection, or together),
--     2. one person changes unusually many records in ten minutes,
--     3. somebody becomes MD, System Admin or backup admin.
--   Settings → Devices: the last warnings, and "Sign everybody out" for the MD and the System Admin (with their own password).
--   private.settings "warn_changes" = how many changed records in ten minutes give a warning (standard 200).
--   private.settings "end_unused_days" = sign-ins not used for so many days end by themselves (not set = off).

set lock_timeout = '5s';
create table if not exists private.warnings (
  id bigint generated always as identity primary key, at timestamptz not null default now(), kind text not null, about text not null default '', note text not null);
create index if not exists warnings_at on private.warnings (at desc);
create table if not exists private.change_count (staff_id text not null, slot timestamptz not null, n int not null, primary key (staff_id, slot));
alter table private.warnings enable row level security; alter table private.change_count enable row level security;
revoke all on private.warnings, private.change_count from public, anon, authenticated;

-- One warning: written down and sent to the MD and the admins. The same warning at most once in p_gap. Wrong passwords: at most 12 messages an hour, counted
-- alone, so they can never hold back a warning about a new admin, many changes or the emergency button.
create or replace function private.warn(p_kind text, p_about text, p_note text, p_todo text, p_gap interval default interval '1 hour') returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp set lock_timeout = '2s' as $$
declare s record; many boolean;
begin
  perform pg_advisory_xact_lock(hashtext('gid_warn'));
  if exists (select 1 from private.warnings where kind = p_kind and about = p_about and at > now() - p_gap) then return; end if;
  many := p_kind in ('password', 'passwords', 'connection') and (select count(*) from private.warnings where kind in ('password', 'passwords', 'connection') and at > now() - interval '1 hour') >= 12;
  insert into private.warnings (kind, about, note) values (p_kind, p_about, left(p_note, 300));
  if many then return; end if;
  for s in select telegram_chat_id c from public.staff where left_on is null and private.is_key_staff(id) and coalesce(btrim(telegram_chat_id), '') <> '' loop
    perform private.tg_send(s.c, '⚠️ <b>GID security warning</b>' || chr(10) || public.tg_esc(left(p_note, 300)) || chr(10) || public.tg_esc(p_todo));
  end loop;
exception when others then null;   -- a warning never stops the work itself
end $$;

-- 1. wrong passwords
create or replace function private.warn_sign_in() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare who text; key_ boolean; n int; todo constant text := 'If it was not a colleague who forgot the password: open Settings → Devices, and change the password of this account.';
begin
  if new.result not in ('wrong', 'wrong_current', 'locked', 'ip_limit') then return null; end if;
  if new.account_id is not null then
    select s.name, private.is_key_staff(s.id) into who, key_ from private.accounts a join public.staff s on s.id = a.staff_id where a.id = new.account_id;
    select count(*) into n from private.sign_in_log l where l.account_id = new.account_id and l.result in ('wrong', 'wrong_current', 'locked') and l.at > now() - interval '1 hour';
    if n >= (case when key_ then 5 else 10 end) then perform private.warn('password', new.account_id::text, n || ' wrong passwords in one hour for ' || coalesce(who, 'an account') || '.', todo, interval '3 hours'); return null; end if;
  end if;
  if new.result = 'ip_limit' or (select count(*) from private.sign_in_log l where l.ip = new.ip and l.result in ('wrong', 'locked') and l.at > now() - interval '15 minutes') >= 20 then
    perform private.warn('connection', coalesce(new.ip, ''), 'Many wrong passwords from one internet connection (' || coalesce(new.ip, 'unknown') || '). GID pauses it by itself.', 'Nothing to do if this was the office. If it goes on, tell your developer.', interval '3 hours'); return null;
  end if;
  select count(*) into n from private.sign_in_log l where l.result in ('wrong', 'locked') and l.at > now() - interval '15 minutes';
  if n >= 40 then perform private.warn('passwords', '', n || ' wrong passwords in 15 minutes, from different places.', 'Somebody may be guessing passwords. Tell your developer.', interval '3 hours'); end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists warn_sign_in on private.sign_in_log;
create trigger warn_sign_in after insert on private.sign_in_log for each row execute function private.warn_sign_in();

-- 2. many changed records: counted in the database, so it also counts what does not come through the screens
create or replace function private.count_changes() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp set lock_timeout = '2s' as $$
declare me text; add_ int; total int; lim int;
begin
  select count(*) into add_ from changed_rows; if add_ = 0 then return null; end if;
  me := public.gid_req_staff(); if me is null then return null; end if;
  insert into private.change_count as c (staff_id, slot, n) values (me, to_timestamp(floor(extract(epoch from now()) / 600) * 600), add_) on conflict (staff_id, slot) do update set n = c.n + excluded.n returning c.n into total;
  lim := coalesce((select case when value ~ '^\d{2,6}$' then value::int end from private.settings where key = 'warn_changes'), 200);
  if total >= lim and total - add_ < lim then
    perform private.warn('changes', me, coalesce((select name from public.staff where id = me), me) || ' changed ' || total || ' records in ten minutes (last: ' || replace(tg_table_name, '_', ' ') || ').', 'Ask this person. If it was not them: Settings → Devices → sign the person out on all phones and computers.');
  end if;
  return null;
exception when others then return null;
end $$;
do $$ declare t text; begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    and c.relname not in ('notifications', 'audit_log', 'chat_messages', 'chat_members', 'chat_rooms', 'chat_reactions', 'staff_presence', 'device_sessions', 'push_subscriptions', 'tg_send_lock', 'site_assessments', 'medal_awards') loop
    execute format('drop trigger if exists z_count_new on public.%I', t); execute format('drop trigger if exists z_count_change on public.%I', t);
    execute format('create trigger z_count_new after insert on public.%I referencing new table as changed_rows for each statement when (current_user in (''anon'', ''authenticated'')) execute function private.count_changes()', t);
    execute format('create trigger z_count_change after update on public.%I referencing new table as changed_rows for each statement when (current_user in (''anon'', ''authenticated'')) execute function private.count_changes()', t);
  end loop;
end $$;

-- 3. a new MD, System Admin or backup admin (also somebody who comes back with that role)
create or replace function private.warn_new_admin() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare t text; me text;
begin
  foreach t in array array['MD', 'SYSADMIN', 'BACKUPADMIN'] loop
    if private.has_tag(new.tags, t) and new.left_on is null and not (tg_op = 'UPDATE' and private.has_tag(old.tags, t) and old.left_on is null) then
      me := public.gid_req_staff();
      perform private.warn('admin', new.id || ' ' || t, new.name || ' is now ' || case t when 'MD' then 'MD' when 'SYSADMIN' then 'System Admin' else 'backup admin' end || ', given by ' || coalesce((select name from public.staff where id = me), 'the database itself') || '.',
        'If you did not agree to this: open People, take the role away, and sign the person out in Settings → Devices.', interval '1 minute');
    end if;
  end loop;
  return null;
exception when others then return null;
end $$;
drop trigger if exists warn_new_admin on public.staff;
create trigger warn_new_admin after insert or update of tags, left_on on public.staff for each row execute function private.warn_new_admin();

-- ---------- Settings → Devices ----------
create or replace function public.gid_security_status() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_req_staff();
begin
  if me is null or not private.is_key_staff(me) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  return jsonb_build_object('ok', true, 'can_all', private.is_boss_staff(me),
    'wrong', (select count(*) from private.sign_in_log where result in ('wrong', 'wrong_current') and at > now() - interval '24 hours'),
    'people', (select count(distinct account_id) from private.sessions where revoked_at is null and expires_at > now()),
    'list', coalesce((select jsonb_agg(jsonb_build_object('at', w.at, 'note', w.note) order by w.at desc) from (select * from private.warnings where at > now() - interval '90 days' order by at desc limit 10) w), '[]'));
end $$;

-- The emergency button: every phone and computer except the one in the hand of the person who presses it
create or replace function public.gid_sign_out_everyone(p_token text, p_password text, p_why text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, extensions, pg_temp as $$
declare acc uuid := private.session_ready(p_token); a private.accounts%rowtype; th text := private.token_hash(p_token); keep_dev text; keep_trust text; n int; why text := nullif(left(btrim(coalesce(p_why, '')), 300), '');
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into a from private.accounts where id = acc for update;
  if not private.is_boss_staff(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if (select count(*) from private.sign_in_log l where l.account_id = acc and l.result = 'wrong_current' and l.at > now() - interval '15 minutes') >= 5 then return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', 15); end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then perform private.sign_in_note(acc, 'wrong_current'); return jsonb_build_object('ok', false, 'error', 'wrong'); end if;
  select device_id, trust_hash into keep_dev, keep_trust from private.sessions where token_hash = th;
  select count(distinct account_id) into n from private.sessions where revoked_at is null and expires_at > now() and token_hash <> th and account_id <> acc;
  update public.device_sessions set status = 'terminated', ended_at = now(), ended_by = a.staff_id, ended_note = why where status = 'active' and id is distinct from keep_dev;
  update private.sessions set revoked_at = now() where revoked_at is null and token_hash <> th;
  update private.trusted_devices set revoked_at = now() where revoked_at is null and token_hash is distinct from keep_trust;   -- the MD, the admins and HR need a new code
  delete from private.oauth_tickets where true; delete from private.sign_in_codes where true;   -- sign-ins that are half done ("where" is needed: the live database refuses a delete without it)
  delete from private.identities where true;                                                    -- connected Google and Telegram sign-ins
  update private.accounts set temp_hash = null, temp_expires = null where temp_hash is not null; -- temporary passwords nobody used yet
  update private.backup_codes set used_at = now() where used_at is null;                        -- emergency codes nobody used yet
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary) values (now(), a.staff_id, 'Everybody signed out', 'accounts', '', n || ' people' || coalesce(' · ' || why, ''));
  perform private.warn('everyone', '', a.full_name || ' signed everybody out (' || n || ' people)' || coalesce(': ' || why, '') || '.', 'Everybody signs in again with their own password. If nobody in the team did this, tell your developer now.', interval '0');
  return jsonb_build_object('ok', true, 'people', n);
end $$;

-- every night: old counters go, and unused sign-ins end when "end_unused_days" is set
create or replace function private.security_night() returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare d int := (select case when value ~ '^\d{2,3}$' then value::int end from private.settings where key = 'end_unused_days');
begin
  delete from private.change_count where slot < now() - interval '2 days'; delete from private.warnings where at < now() - interval '1 year';
  if d >= 14 then update private.sessions set revoked_at = now() where revoked_at is null and coalesce(last_seen, created_at) < now() - make_interval(days => d); end if;
end $$;
do $$ begin perform cron.unschedule('gid-security-night'); exception when others then null; end $$;
do $$ begin perform cron.schedule('gid-security-night', '45 20 * * *', $c$select private.security_night()$c$); end $$;   -- 03:45 Phnom Penh

revoke all on function private.warn(text, text, text, text, interval), private.warn_sign_in(), private.count_changes(), private.warn_new_admin(), private.security_night() from public, anon, authenticated;
revoke all on function public.gid_security_status(), public.gid_sign_out_everyone(text, text, text) from public;
grant execute on function public.gid_security_status(), public.gid_sign_out_everyone(text, text, text) to anon, authenticated;
reset lock_timeout;
notify pgrst, 'reload schema';

-- GID Management System - update for version 144: the daily executive report (asked by Jack, 26 Dec 2026).
-- Every working day at 18:30 Phnom Penh the database calls the Edge Function "gid-daily". It collects the day from every module, keeps the report
-- in public.exec_reports and sends it to the Telegram of the MD, the QS team and every project manager as two PDFs: the full document and the presentation.
-- All get the same report (Jack). What each file shows, and which files are sent: app_settings "daily_report", MD and System Admin only (Settings → Daily report).
-- Who may read: MD, System Admin, Quantity Surveying and project managers. The app can only read; only the function writes.
-- Needs update-v124.sql (roles, settings guard). Run it BEFORE version 144 of the app goes online, and after the Edge Function is deployed. Safe to run twice. Undo: supabase/undo-v144.sql
do $$
begin
  if to_regprocedure('public.gid_req_roles()') is null or to_regprocedure('public.gid_files_check(text)') is null or to_regprocedure('private.price_block_on()') is null then
    raise exception 'Run supabase/update-v29.sql, update-v123.sql and update-v124.sql first. Nothing was changed.';
  end if;
end $$;

create table if not exists public.exec_reports (
  id text primary key,                       -- der-YYYY-MM-DD
  created_at timestamptz not null default now(),
  day date not null unique, made_at timestamptz not null default now(), data jsonb not null
);
alter table public.exec_reports enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'exec_reports' loop
    execute format('drop policy %I on public.exec_reports', p.policyname);
  end loop;
end $$;
create policy "management reads" on public.exec_reports for select to anon, authenticated
  using ((select public.gid_req_roles()) && array['MD', 'SYSADMIN', 'G:QS', 'G:PM']);
revoke all on public.exec_reports from public, anon, authenticated;
grant select on public.exec_reports to anon, authenticated;
grant select, insert, update on public.exec_reports to service_role;

-- who already got which file of a day (d = full document, p = presentation; one time per person), and the last "Send to my Telegram"
create table if not exists private.exec_sends (day date not null, staff_id text not null, file text not null, at timestamptz not null default now(), ok boolean, note text, primary key (day, staff_id, file));
create table if not exists private.exec_mine (staff_id text not null, file text not null, at timestamptz not null default now(), primary key (staff_id, file));
alter table private.exec_sends enable row level security; alter table private.exec_mine enable row level security;
revoke all on private.exec_sends, private.exec_mine from public, anon, authenticated;

insert into private.settings (key, value) values ('daily_hook_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict (key) do nothing;

create or replace function private.exec_hook_ok(p_hook text) returns boolean
language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select exists (select 1 from private.settings where key = 'daily_hook_secret' and length(value) >= 32 and value = p_hook)
$$;
create or replace function private.exec_reader(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select exists (select 1 from public.staff s join private.accounts a on a.staff_id = s.id and a.status = 'active' and a.removed_at is null
    where s.id = p_staff and s.left_on is null
      and (array(select upper(t) from regexp_split_to_table(btrim(coalesce(s.tags, '')), '[\s,;]+') t) && array['MD', 'SYSADMIN']
        or array(select upper(g) from regexp_split_to_table(btrim(coalesce(s.groups, '')), '[\s,;]+') g) && array['QS', 'PM']))
$$;

-- the files to send: both, or only the one chosen in Settings (the same rule as GID_DAILY_PARTS.files)
create or replace function private.exec_files() returns text[]
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select case (select value ->> 'send' from public.app_settings where key = 'daily_report' order by id limit 1) when 'd' then array['d'] when 'p' then array['p'] else array['d', 'p'] end
$$;
create or replace function private.exec_got(p_day date, p_staff text) returns boolean -- has this person got every file of the day?
language sql stable security definer set search_path = pg_catalog, private, pg_temp as $$
  select not exists (select 1 from unnest(private.exec_files()) f where not exists (select 1 from private.exec_sends x where x.day = p_day and x.staff_id = p_staff and x.file = f))
$$;

-- ---------- for the Edge Function (service role only) ----------
create or replace function public.gid_exec_job(p_hook text, p_file text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare d date := (now() at time zone 'Asia/Phnom_Penh')::date;
begin
  if not private.exec_hook_ok(p_hook) then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'day', d,
    'active', (select coalesce(jsonb_agg(a.staff_id), '[]'::jsonb) from private.accounts a where a.status = 'active' and a.removed_at is null and a.staff_id is not null),
    'to', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'chat', btrim(coalesce(s.telegram_chat_id, ''))) order by s.id), '[]'::jsonb)
      from public.staff s where private.exec_reader(s.id) and case when p_file in ('d', 'p') then not exists (select 1 from private.exec_sends x where x.day = d and x.staff_id = s.id and x.file = p_file) else not private.exec_got(d, s.id) end));
end $$;

-- one person, one day, one file, one time: true only for the first call
create or replace function public.gid_exec_claim(p_hook text, p_day date, p_staff text, p_file text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.exec_hook_ok(p_hook) or not private.exec_reader(p_staff) or p_file is null or p_file not in ('d', 'p') then return false; end if;
  insert into private.exec_sends (day, staff_id, file) values (p_day, p_staff, p_file) on conflict do nothing;
  return found;
end $$;
create or replace function public.gid_exec_done(p_hook text, p_day date, p_staff text, p_file text, p_ok boolean, p_note text) returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.exec_hook_ok(p_hook) then return; end if;
  update private.exec_sends set ok = p_ok, note = left(p_note, 300) where day = p_day and staff_id = p_staff and file = p_file;
  delete from private.exec_sends where day < current_date - 400;
end $$;

-- the signed-in person behind a request from the app: only people who may read the report. p_send = also take the 2-minute send lock of that file.
create or replace function public.gid_exec_me(p_token text, p_send boolean, p_file text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_files_check(p_token) ->> 'staff';
begin
  if me is null or not private.exec_reader(me) then return jsonb_build_object('ok', false); end if;
  if p_send then
    insert into private.exec_mine (staff_id, file) values (me, case when p_file = 'd' then 'd' else 'p' end) on conflict (staff_id, file) do update set at = now() where private.exec_mine.at < now() - interval '2 minutes';
    if not found then return jsonb_build_object('ok', true, 'wait', true); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', me,
    'chat', (select btrim(coalesce(telegram_chat_id, '')) from public.staff where id = me),
    'active', (select coalesce(jsonb_agg(a.staff_id), '[]'::jsonb) from private.accounts a where a.status = 'active' and a.removed_at is null and a.staff_id is not null));
end $$;

-- ---------- the choice in Settings → Daily report: only the MD and the System Admin (the rest is as in update-v124.sql) ----------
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
    when new.key in ('permissions', 'price_block', 'daily_report') then roles && array['MD', 'SYSADMIN']
    when new.key = 'pm_scope' then roles && array['MD', 'SYSADMIN', 'G:QS']
    else false end;
  if ok is not true then raise exception 'You are not allowed to change this setting.' using errcode = '42501'; end if;
  new.updated_by := me;
  return new;
end $$;

-- ---------- GID Chat (asked by Jack): the same report in a chat group of exactly the people who may read it ----------
-- The group "Daily executive report" is made and kept in step here. It has no group admin, so nobody can add another person in the app.
-- The message is a card that opens the report; the report itself is read only by exec_reports' own rule. "Send to chat" on the page uses the same card.
create or replace function public.gid_exec_chat(p_hook text, p_day date, p_label text, p_body text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.exec_hook_ok(p_hook) or not exists (select 1 from public.exec_reports where day = p_day)
    or (select value ->> 'chat' from public.app_settings where key = 'daily_report' order by id limit 1) = 'false' then return false; end if;
  insert into public.chat_rooms (id, kind, title) values ('exec-daily', 'group', 'Daily executive report') on conflict (id) do update set removed_at = null;
  update public.chat_members m set left_at = now() where m.room_id = 'exec-daily' and m.left_at is null and not private.exec_reader(m.staff_id);
  insert into public.chat_members (room_id, staff_id, role, joined_at) select 'exec-daily', s.id, 'member', now() from public.staff s where private.exec_reader(s.id)
  on conflict (room_id, staff_id) do update set left_at = null, role = 'member' where public.chat_members.left_at is not null or public.chat_members.role is distinct from 'member';
  -- sender empty = GID itself; one message a day
  insert into public.chat_messages (id, room_id, sender_id, kind, body, record)
  values ('exec-' || p_day, 'exec-daily', null, 'record', left(coalesce(p_body, ''), 2000), jsonb_build_object('tbl', 'exec_reports', 'id', 'der-' || p_day, 'label', left(p_label, 200))) on conflict (id) do nothing;
  return found;
end $$;
do $$
declare def text;
begin
  -- the card may point to an executive report
  def := pg_get_functiondef('public.chat_messages_guard()'::regprocedure);
  if position('exec_reports' in def) = 0 then
    if position($a$'tasks', 'documents')$a$ in def) = 0 then raise exception 'chat_messages_guard is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$'tasks', 'documents')$a$, $a$'tasks', 'documents', 'exec_reports')$a$);
  end if;
  -- a message from GID itself makes no second Telegram message or pop-up: these people get the report already
  def := pg_get_functiondef('public.chat_message_notify()'::regprocedure);
  if position('new.sender_id is null' in def) = 0 then
    if position($a$new.kind = 'system' or$a$ in def) = 0 then raise exception 'chat_message_notify is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$new.kind = 'system' or$a$, $a$new.kind = 'system' or new.sender_id is null or$a$);
  end if;
end $$;

-- ---------- 18:30 (and 18:45 for whoever did not get it) on working days ----------
create or replace function private.exec_start() returns void
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare d date := (now() at time zone 'Asia/Phnom_Penh')::date; hook text;
begin
  if extract(dow from d) = 0 or exists (select 1 from public.holidays h where h.date = d) then return; end if;
  if exists (select 1 from public.exec_reports r where r.day = d)
    and not exists (select 1 from public.staff s where private.exec_reader(s.id) and not private.exec_got(d, s.id)) then return; end if;
  select value into hook from private.settings where key = 'daily_hook_secret';
  perform net.http_post(url := 'https://bsqbdfpgsrsostronjyv.supabase.co/functions/v1/gid-daily/run', body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-gid-hook', hook), timeout_milliseconds := 5000);
end $$;
do $$
begin
  if exists (select 1 from cron.job where jobname = 'gid-daily') then perform cron.unschedule('gid-daily'); end if;
  perform cron.schedule('gid-daily', '30,45 11 * * 1-6', $c$select private.exec_start()$c$);   -- 18:30 and 18:45 Phnom Penh
end $$;

revoke all on function private.exec_hook_ok(text), private.exec_reader(text), private.exec_files(), private.exec_got(date, text), private.exec_start() from public, anon, authenticated;
revoke all on function public.gid_exec_job(text, text), public.gid_exec_claim(text, date, text, text), public.gid_exec_done(text, date, text, text, boolean, text), public.gid_exec_me(text, boolean, text), public.gid_exec_chat(text, date, text, text) from public, anon, authenticated;
grant execute on function public.gid_exec_job(text, text), public.gid_exec_claim(text, date, text, text), public.gid_exec_done(text, date, text, text, boolean, text), public.gid_exec_me(text, boolean, text), public.gid_exec_chat(text, date, text, text) to service_role;

notify pgrst, 'reload schema';

-- GID Management System - update for version 145: the daily report of about 3 pages (asked by Jack, 27 Dec 2026).
-- The two long files were too much to read every day. Now one file is sent: "s" = the daily report. The full document ("d") and the presentation ("p") stay in the app
-- and can be chosen again in Settings → Daily report. Only four functions of update-v144.sql change; no table and no data.
-- Needs update-v144.sql; running that file again needs this one after it. Run it BEFORE the new Edge Function gid-daily and version 145 of the app. Safe to run twice. Undo: supabase/undo-v145.sql

-- the files to send (the same rule as GID_DAILY_PARTS.files)
create or replace function private.exec_files() returns text[]
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select case (select value ->> 'send' from public.app_settings where key = 'daily_report' order by id limit 1) when 'both' then array['d', 'p'] when 'd' then array['d'] when 'p' then array['p'] else array['s'] end
$$;

-- the same functions as in update-v144.sql, now with the file 's'
create or replace function public.gid_exec_job(p_hook text, p_file text) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare d date := (now() at time zone 'Asia/Phnom_Penh')::date;
begin
  if not private.exec_hook_ok(p_hook) then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'day', d,
    'active', (select coalesce(jsonb_agg(a.staff_id), '[]'::jsonb) from private.accounts a where a.status = 'active' and a.removed_at is null and a.staff_id is not null),
    'to', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'chat', btrim(coalesce(s.telegram_chat_id, ''))) order by s.id), '[]'::jsonb)
      from public.staff s where private.exec_reader(s.id) and case when p_file in ('s', 'd', 'p') then not exists (select 1 from private.exec_sends x where x.day = d and x.staff_id = s.id and x.file = p_file) else not private.exec_got(d, s.id) end));
end $$;

create or replace function public.gid_exec_claim(p_hook text, p_day date, p_staff text, p_file text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
begin
  if not private.exec_hook_ok(p_hook) or not private.exec_reader(p_staff) or p_file is null or p_file not in ('s', 'd', 'p') then return false; end if;
  insert into private.exec_sends (day, staff_id, file) values (p_day, p_staff, p_file) on conflict do nothing;
  return found;
end $$;

create or replace function public.gid_exec_me(p_token text, p_send boolean, p_file text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare me text := public.gid_files_check(p_token) ->> 'staff';
begin
  if me is null or not private.exec_reader(me) then return jsonb_build_object('ok', false); end if;
  if p_send then
    insert into private.exec_mine (staff_id, file) values (me, case when p_file in ('s', 'd') then p_file else 'p' end) on conflict (staff_id, file) do update set at = now() where private.exec_mine.at < now() - interval '2 minutes';
    if not found then return jsonb_build_object('ok', true, 'wait', true); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', me,
    'chat', (select btrim(coalesce(telegram_chat_id, '')) from public.staff where id = me),
    'active', (select coalesce(jsonb_agg(a.staff_id), '[]'::jsonb) from private.accounts a where a.status = 'active' and a.removed_at is null and a.staff_id is not null));
end $$;

-- GID Management System - update for version 147: phone numbers on the Bidding org charts (asked by Jack, 29 Dec 2026).
-- One new column, phones: only the numbers corrected for that chart, {"staff id": "number"} ("" = show no number). All other numbers come from the staff list,
-- which these charts never change. Who may read and save the charts stays as in update-v132.sql.
-- Needs update-v132.sql; running that file again needs this one after it. Run it BEFORE version 147 of the app goes online. Safe to run twice.
-- To go back: supabase/undo-v147.sql.
alter table public.bid_charts add column if not exists phones jsonb;

create or replace function public.bid_charts_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  me := public.gid_req_staff();
  if tg_op = 'INSERT' then
    new.author_id := me; new.created_at := now(); new.removed_at := null; new.removed_by := null; new.removed_reason := null;
  else
    if old.removed_at is not null then raise exception 'This org chart was removed.' using errcode = '42501'; end if;
    new.id := old.id; new.chart_no := old.chart_no; new.author_id := old.author_id; new.created_at := old.created_at;
    if new.removed_at is not null then new.removed_at := now(); new.removed_by := me; end if;
  end if;
  if coalesce(btrim(new.name), '') = '' then raise exception 'Type the bid or project name.' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(new.team, '[]'::jsonb)) <> 'array' then raise exception 'The team list is not valid.' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(new.layout, '[]'::jsonb)) not in ('array', 'null') then raise exception 'The layout is not valid.' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(new.phones, '{}'::jsonb)) not in ('object', 'null') then raise exception 'The phone numbers are not valid.' using errcode = '22023'; end if;
  if jsonb_typeof(new.phones) = 'object' and exists (select 1 from jsonb_each(new.phones) p where jsonb_typeof(p.value) <> 'string' or length(p.value #>> '{}') > 40 or (p.value #>> '{}') ~ '[^0-9 +()./,-]') then
    raise exception 'A phone number has only digits, spaces and + ( ) - / signs.' using errcode = '22023';
  end if;
  new.updated_by := me; new.updated_at := now();
  return new;
end $$;

notify pgrst, 'reload schema';

-- Check: expect 1 column, true
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'bid_charts' and column_name = 'phones') as columns,
       pg_get_functiondef('public.bid_charts_guard()'::regprocedure) like '%new.phones%' as checked;

-- GID Management System - update for version 149: team composition and schedule on the Bidding org charts (asked by Jack, 29 Dec 2026).
-- One new column, plan: {"on": true, "start": "2027-03", "n": 12, "people": {"staff id": {"m": "full", "on": "111111000000"}}}. Empty, or "on": false = org chart only.
-- It is only a page for the tender: no alert, no project team, no work calendar. Who may read and save the charts stays as in update-v132.sql.
-- Needs update-v147.sql; running update-v132.sql or update-v147.sql again needs this one after it. Run it BEFORE version 149 of the app goes online. Safe to run twice.
-- To go back: supabase/undo-v149.sql.
alter table public.bid_charts add column if not exists plan jsonb;

create or replace function public.bid_charts_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  me := public.gid_req_staff();
  if tg_op = 'INSERT' then
    new.author_id := me; new.created_at := now(); new.removed_at := null; new.removed_by := null; new.removed_reason := null;
  else
    if old.removed_at is not null then raise exception 'This org chart was removed.' using errcode = '42501'; end if;
    new.id := old.id; new.chart_no := old.chart_no; new.author_id := old.author_id; new.created_at := old.created_at;
    if new.removed_at is not null then new.removed_at := now(); new.removed_by := me; end if;
  end if;
  if coalesce(btrim(new.name), '') = '' then raise exception 'Type the bid or project name.' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(new.team, '[]'::jsonb)) <> 'array' then raise exception 'The team list is not valid.' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(new.layout, '[]'::jsonb)) not in ('array', 'null') then raise exception 'The layout is not valid.' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(new.phones, '{}'::jsonb)) not in ('object', 'null') then raise exception 'The phone numbers are not valid.' using errcode = '22023'; end if;
  if jsonb_typeof(new.phones) = 'object' and exists (select 1 from jsonb_each(new.phones) p where jsonb_typeof(p.value) <> 'string' or length(p.value #>> '{}') > 40 or (p.value #>> '{}') ~ '[^0-9 +()./,-]') then
    raise exception 'A phone number has only digits, spaces and + ( ) - / signs.' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(new.plan, '{}'::jsonb)) not in ('object', 'null') or length(new.plan::text) > 20000
     or (jsonb_typeof(new.plan) = 'object' and (coalesce(new.plan ->> 'start', '2026-01') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or coalesce(new.plan ->> 'n', '1') !~ '^([1-9]|1[0-9]|2[0-4])$'
         or jsonb_typeof(coalesce(new.plan -> 'people', '{}'::jsonb)) <> 'object')) then
    raise exception 'The team schedule is not valid.' using errcode = '22023';
  end if;
  new.updated_by := me; new.updated_at := now();
  return new;
end $$;

notify pgrst, 'reload schema';

-- Check: expect 1 column, true
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'bid_charts' and column_name = 'plan') as columns,
       pg_get_functiondef('public.bid_charts_guard()'::regprocedure) like '%new.plan%' as checked;

-- GID Management System - update for version 150: Site forms, RFI and RFA with the A4 paper (asked and approved by Jack, 29 Dec 2026).
-- One new table, site_forms. The paper goes out to the client, consultant or contractor, is filled in by hand and comes back signed:
-- rounds keeps every trip of the paper (who took it, when, what they answered, the photo of the signed paper). Nothing is ever deleted.
-- Who: everybody who is signed in can read (like the other tables). Site, design, technical staff, PMs, the Document Controller,
-- procurement and the MD can write. The database also checks:
--   * only the PM of the project or the MD lets a form pass "PM to check";
--   * a paper that comes back needs the photo or scan of the signed paper;
--   * a trip that is finished, the number, the project and the person who asked never change; a finished form is closed for changes.
-- Needs update-v29.sql (numbers), update-v46.sql (close-out), update-v123.sql (roles) and update-v142.sql (counting). Run it BEFORE version 150
-- of the app goes online. Safe to run twice. To go back: supabase/undo-v150.sql.
do $$
begin
  if to_regprocedure('public.gid_req_roles()') is null or to_regprocedure('private.gid_number()') is null or to_regprocedure('private.count_changes()') is null
     or to_regprocedure('private.gid_closeout_project_do(text,text,text,text)') is null then
    raise exception 'Run supabase/update-v29.sql, update-v46.sql, update-v123.sql and update-v142.sql first. Nothing was changed.';
  end if;
end $$;

create table if not exists public.site_forms (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  form_type text, form_no text, project_id text, subject text, body text, discipline text, area text, ref_docs text, details jsonb, evidence jsonb,
  due_date date, status text, rev int, answer_code text, answer text, answered_by text, answered_on date, rounds jsonb, history jsonb,
  raised_by text, checked_by text, checked_at timestamptz, reminded_at date, closed_by text, closed_at timestamptz
);
create unique index if not exists site_forms_no_uq on public.site_forms (form_no) where form_no is not null;
create index if not exists site_forms_project_ix on public.site_forms (project_id);

alter table public.site_forms enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'site_forms' loop
    execute format('drop policy %I on public.site_forms', p.policyname);
  end loop;
end $$;
create policy "signed-in staff" on public.site_forms for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.site_forms to anon, authenticated;
revoke delete, truncate, references, trigger on public.site_forms from anon, authenticated;

-- is the signed-in person the PM of this project (named on it, or a PM in its team), or the MD? null = no such project
create or replace function public.gid_form_pm(p_project text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select public.gid_req_roles() && array['MD'] or (public.gid_req_staff() is not null and (coalesce(p.pm_id = public.gid_req_staff(), false)
      or exists (select 1 from public.project_members m where m.project_id = p.id and m.staff_id = public.gid_req_staff() and (coalesce(m.role, '') ~* 'project manager' or public.gid_req_roles() && array['G:PM', 'PD']))))
  from public.projects p where p.id = p_project
$$;
revoke all on function public.gid_form_pm(text) from public;
grant execute on function public.gid_form_pm(text) to anon, authenticated;

create or replace function public.site_forms_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; pm boolean; nold int; nnew int; last_ jsonb; ok text[];
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if me is null or not (roles && array['MD', 'SYSADMIN', 'DOC', 'PROC', 'G:SITE', 'G:DESIGN', 'G:ENG', 'G:PM']) then raise exception 'You cannot change site forms.' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(new.rounds, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(new.history, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(new.evidence, '[]'::jsonb)) <> 'array' then
    raise exception 'The form is not valid.' using errcode = '22023'; end if;
  if coalesce(btrim(new.subject), '') = '' or coalesce(btrim(new.body), '') = '' then raise exception 'Write the subject and the text.' using errcode = '22023'; end if;
  nnew := jsonb_array_length(coalesce(new.rounds, '[]'::jsonb));
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id then raise exception 'The record number cannot change.' using errcode = '42501'; end if;
    new.form_no := old.form_no; new.form_type := old.form_type; new.project_id := old.project_id; new.raised_by := old.raised_by; new.created_at := old.created_at;
  else
    new.raised_by := me; new.created_at := now();
  end if;
  pm := public.gid_form_pm(new.project_id);
  if tg_op = 'INSERT' then
    if new.form_type is null or new.form_type not in ('RFI', 'RFA') or new.form_no is null or new.form_no not like new.form_type || '-%' then raise exception 'The form number is not valid.' using errcode = '22023'; end if;
    if pm is null then raise exception 'Choose a project.' using errcode = '22023'; end if;
    if nnew <> 0 or new.status is null or new.status not in ('PM to check', 'Ready to hand over') then raise exception 'A new form starts with the PM check.' using errcode = '42501'; end if;
    if new.status = 'Ready to hand over' and not pm then raise exception 'The PM checks the form before the paper goes out.' using errcode = '42501'; end if;
    return new;
  end if;
  pm := coalesce(pm, false);

  if old.status in ('Closed', 'A Approved', 'B Approved with comments', 'D Rejected', 'Cancelled') then raise exception 'This form is finished.' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(new.history, '[]'::jsonb)) < jsonb_array_length(coalesce(old.history, '[]'::jsonb)) then raise exception 'The history cannot be made shorter.' using errcode = '42501'; end if;
  nold := jsonb_array_length(coalesce(old.rounds, '[]'::jsonb));
  if nnew < nold or nnew > nold + 1 then raise exception 'The paper trips cannot be removed.' using errcode = '42501'; end if;
  for i in 0 .. nold - 1 loop
    if old.rounds -> i ->> 'back_on' is not null and old.rounds -> i is distinct from new.rounds -> i then raise exception 'A finished paper trip cannot change.' using errcode = '42501'; end if;
  end loop;
  -- the text of the form is the text of the paper: it changes only before the paper goes out, and after the PM check only by the PM
  if (new.subject, new.body, new.discipline, new.area, new.ref_docs, new.details, new.evidence) is distinct from (old.subject, old.body, old.discipline, old.area, old.ref_docs, old.details, old.evidence)
     and (old.status not in ('PM to check', 'To correct', 'Ready to hand over') or (old.status = 'Ready to hand over' and not pm)) then
    raise exception 'The text of the form cannot change now.' using errcode = '42501'; end if;
  if new.status = old.status and (new.answer_code, new.answer, new.answered_by, new.answered_on) is distinct from (old.answer_code, old.answer, old.answered_by, old.answered_on) then
    raise exception 'The answer changes only with a step.' using errcode = '42501'; end if;
  if new.status is distinct from old.status then
    ok := case old.status
      when 'PM to check' then array['Ready to hand over', 'With design team', 'To correct', 'Cancelled']
      when 'To correct' then array['PM to check', 'Ready to hand over', 'Cancelled']
      when 'With design team' then array['Answered', 'Ready to hand over', 'Cancelled']
      when 'Ready to hand over' then array['Paper outside', 'Cancelled']
      when 'Paper outside' then array['Answered', 'To correct', 'A Approved', 'B Approved with comments', 'D Rejected', 'Cancelled']
      when 'Answered' then array['Closed', 'To correct'] else array[]::text[] end;
    if new.status is null or not new.status = any (ok) then raise exception 'This step is not possible now. Open the form again.' using errcode = '42501'; end if;
    if not pm and (new.status in ('Ready to hand over', 'With design team') or (old.status = 'PM to check' and new.status = 'To correct')) then raise exception 'The PM checks the form before the paper goes out.' using errcode = '42501'; end if;
    last_ := new.rounds -> (nnew - 1);
    if new.status = 'Paper outside' and (nnew <> nold + 1 or last_ ->> 'back_on' is not null or coalesce(btrim(last_ ->> 'name'), '') = '') then raise exception 'Write who takes the paper.' using errcode = '22023'; end if;
    if old.status = 'Paper outside' and new.status <> 'Cancelled'
       and (nnew <> nold or last_ ->> 'back_on' is null or jsonb_typeof(last_ -> 'files') is distinct from 'array' or jsonb_array_length(last_ -> 'files') = 0) then
      raise exception 'Add a photo or scan of the signed paper first.' using errcode = '22023'; end if;
    if old.status = 'With design team' and new.status = 'Answered' and (nnew <> nold + 1 or coalesce(btrim(last_ ->> 'answer'), '') = '') then raise exception 'Write the answer.' using errcode = '22023'; end if;
    if new.status = 'Closed' and not pm and old.raised_by is distinct from me then raise exception 'The person who asked, or the PM, closes it.' using errcode = '42501'; end if;
  elsif nnew <> nold or new.rounds is distinct from old.rounds then
    raise exception 'The paper trips change only with a step.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists site_forms_guard on public.site_forms;
create trigger site_forms_guard before insert or update on public.site_forms for each row execute function public.site_forms_guard();
-- two people saving at the same moment never get the same number
drop trigger if exists gid_number on public.site_forms;
create trigger gid_number before insert on public.site_forms for each row execute function private.gid_number('form_no');
-- counted for the early warning (v142), like the other tables
drop trigger if exists z_count_new on public.site_forms; drop trigger if exists z_count_change on public.site_forms;
create trigger z_count_new after insert on public.site_forms referencing new table as changed_rows for each statement when (current_user in ('anon', 'authenticated')) execute function private.count_changes();
create trigger z_count_change after update on public.site_forms referencing new table as changed_rows for each statement when (current_user in ('anon', 'authenticated')) execute function private.count_changes();

do $$
declare def text;
begin
  -- close-out of a project also takes its site forms
  def := pg_get_functiondef('private.gid_closeout_project_do(text,text,text,text)'::regprocedure);
  if position($a$'site_forms'$a$ in def) = 0 then
    if position($a$'project_members','site_visits']$a$ in def) = 0 then raise exception 'gid_closeout_project_do is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$'project_members','site_visits']$a$, $a$'project_members','site_visits','site_forms']$a$);
  end if;
  -- the name of the module in the Telegram alerts
  def := pg_get_functiondef('private.tg_module(text,text)'::regprocedure);
  if position($a$('forms', 'Site forms'$a$ in def) = 0 then
    if position($a$('vo', 'Variations (VO)'$a$ in def) = 0 then raise exception 'tg_module is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$('vo', 'Variations (VO)'$a$, $a$('forms', 'Site forms', 'ទម្រង់ការដ្ឋាន'),
    ('vo', 'Variations (VO)'$a$);
  end if;
end $$;

notify pgrst, 'reload schema';

-- Check: expect 1 rule, 4 triggers
select (select count(*) from pg_policies where schemaname = 'public' and tablename = 'site_forms') as rules,
       (select count(*) from pg_trigger where tgrelid = 'public.site_forms'::regclass and not tgisinternal) as triggers;

-- GID Management System - update for version 151: INS (inspection request with a checklist), SI (site instruction) and EOT (extension of time)
-- in Site forms (asked and approved by Jack, 29 Dec 2026). Same table and same paper steps as RFI and RFA (update-v150.sql).
--   * INS: the QA/QC inspector, the project's PM or the MD passes the GID check, with every line of the checklist answered, before the paper goes out.
--   * SI: the project's PM or the MD says if it changes the cost or the time, then the paper goes out.
--   * EOT: made by a PM or a QS; a QS counts the days and the cost, only the MD approves, the client answers on paper, the PM moves the finish date.
--     An EOT carries money (also on the signed scan), so people who do not see prices (update-v124.sql) cannot read EOTs at all.
--   * the checklists can be changed by the QA/QC inspector, the MD and the System Admin (app_settings "ins_lists");
--   * projects.eot_days = days to tell the client about a delay (empty = 28).
-- Needs update-v124.sql, update-v144.sql and update-v150.sql. Run it BEFORE version 151 of the app goes online. Safe to run twice.
-- After running update-v144.sql or update-v150.sql again, run this file again. To go back: supabase/undo-v151.sql.
do $$
begin
  if to_regclass('public.site_forms') is null or to_regprocedure('public.gid_form_pm(text)') is null or to_regprocedure('public.gid_price_blocked()') is null
     or to_regprocedure('public.app_settings_guard()') is null then
    raise exception 'Run supabase/update-v124.sql, update-v144.sql and update-v150.sql first. Nothing was changed.';
  end if;
end $$;

alter table public.projects add column if not exists eot_days int;

create or replace function public.site_forms_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; pm boolean; qa boolean; qs boolean; md boolean; nold int; nnew int; last_ jsonb; ok text[]; first_ text; n int; nitems int;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if me is null or not (roles && array['MD', 'SYSADMIN', 'DOC', 'PROC', 'QAQC', 'G:SITE', 'G:DESIGN', 'G:ENG', 'G:PM', 'G:QS']) then raise exception 'You cannot change site forms.' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(new.rounds, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(new.history, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(new.evidence, '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(new.details, '{}'::jsonb)) <> 'object' then
    raise exception 'The form is not valid.' using errcode = '22023'; end if;
  if coalesce(btrim(new.subject), '') = '' or coalesce(btrim(new.body), '') = '' then raise exception 'Write the subject and the text.' using errcode = '22023'; end if;
  nnew := jsonb_array_length(coalesce(new.rounds, '[]'::jsonb));
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id then raise exception 'The record number cannot change.' using errcode = '42501'; end if;
    new.form_no := old.form_no; new.form_type := old.form_type; new.project_id := old.project_id; new.raised_by := old.raised_by; new.created_at := old.created_at;
  else
    new.raised_by := me; new.created_at := now();
  end if;
  pm := public.gid_form_pm(new.project_id); md := roles && array['MD']; qa := coalesce(pm, false) or roles && array['QAQC']; qs := md or roles && array['G:QS'];
  if new.form_type = 'EOT' and public.gid_price_blocked() then raise exception 'You cannot change this form.' using errcode = '42501'; end if;
  if tg_op = 'INSERT' then
    if new.form_type is null or new.form_type not in ('RFI', 'RFA', 'INS', 'SI', 'EOT') or new.form_no is null or new.form_no not like new.form_type || '-%' then raise exception 'The form number is not valid.' using errcode = '22023'; end if;
    if pm is null then raise exception 'Choose a project.' using errcode = '22023'; end if;
    first_ := case new.form_type when 'INS' then 'GID to check' when 'EOT' then 'QS to count' else 'PM to check' end;
    if nnew <> 0 or new.status is null or (new.status <> first_ and not (new.status = 'Ready to hand over' and new.form_type not in ('INS', 'EOT'))) then raise exception 'A new form starts with the check.' using errcode = '42501'; end if;
    if new.status = 'Ready to hand over' and not pm then raise exception 'The PM checks the form before the paper goes out.' using errcode = '42501'; end if;
    if new.form_type = 'EOT' and not (pm or roles && array['MD', 'G:PM', 'G:QS']) then raise exception 'A PM or a QS makes an EOT.' using errcode = '42501'; end if;
    if new.form_type = 'EOT' and new.details ?| array['days', 'cost', 'moved_to'] then raise exception 'The quantity surveyor counts the days and the cost.' using errcode = '42501'; end if;
    if new.form_type = 'INS' and (jsonb_typeof(new.details -> 'items') is distinct from 'array' or jsonb_array_length(new.details -> 'items') = 0) then raise exception 'Choose the kind of work.' using errcode = '22023'; end if;
    return new;
  end if;
  pm := coalesce(pm, false);

  if old.status in ('Closed', 'A Approved', 'B Approved with comments', 'D Rejected', 'Cancelled', 'Passed', 'Passed with comments', 'Confirmed', 'Confirmed with changes', 'Not confirmed', 'Granted', 'Granted in part', 'Refused') then raise exception 'This form is finished.' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(new.history, '[]'::jsonb)) < jsonb_array_length(coalesce(old.history, '[]'::jsonb)) then raise exception 'The history cannot be made shorter.' using errcode = '42501'; end if;
  nold := jsonb_array_length(coalesce(old.rounds, '[]'::jsonb));
  if nnew < nold or nnew > nold + 1 then raise exception 'The paper trips cannot be removed.' using errcode = '42501'; end if;
  for i in 0 .. nold - 1 loop
    if old.rounds -> i ->> 'back_on' is not null and old.rounds -> i is distinct from new.rounds -> i then raise exception 'A finished paper trip cannot change.' using errcode = '42501'; end if;
  end loop;
  -- the text of the form is the text of the paper: it changes only before the paper goes out, and after the check only by the PM (never on an INS or EOT that was checked)
  if (new.subject, new.body, new.discipline, new.area, new.ref_docs, new.evidence) is distinct from (old.subject, old.body, old.discipline, old.area, old.ref_docs, old.evidence)
     and (old.status not in ('PM to check', 'To correct', 'Ready to hand over', 'GID to check', 'QS to count') or (old.status = 'Ready to hand over' and (not pm or old.form_type in ('INS', 'EOT')))) then
    raise exception 'The text of the form cannot change now.' using errcode = '42501'; end if;
  if new.details is distinct from old.details then
    if old.status = 'Paper outside' and old.form_type = 'INS' and new.status = 'To correct' then -- failed: the lines to check again
      if (new.details - 'checks') is distinct from (old.details - 'checks') then raise exception 'The text of the form cannot change now.' using errcode = '42501'; end if;
    elsif old.status = 'PM to confirm' and new.status in ('Granted', 'Granted in part') then
      if (new.details - 'moved_from' - 'moved_to') is distinct from (old.details - 'moved_from' - 'moved_to') then raise exception 'The text of the form cannot change now.' using errcode = '42501'; end if;
    elsif old.status not in ('PM to check', 'To correct', 'Ready to hand over', 'GID to check', 'QS to count') or (old.status = 'Ready to hand over' and (not pm or old.form_type in ('INS', 'EOT'))) then
      raise exception 'The text of the form cannot change now.' using errcode = '42501'; end if;
    if new.form_type = 'EOT' and not qs and (new.details -> 'days', new.details -> 'cost', new.details -> 'how', new.details -> 'finish') is distinct from (old.details -> 'days', old.details -> 'cost', old.details -> 'how', old.details -> 'finish') then
      raise exception 'The quantity surveyor counts the days and the cost.' using errcode = '42501'; end if;
    -- the results of the checklist are written only by the person who checks, or taken from a failed paper
    if new.form_type = 'INS' and (new.details -> 'checks') is distinct from (old.details -> 'checks') and not (old.status = 'GID to check' and qa) and not (old.status = 'Paper outside' and new.status = 'To correct') then
      raise exception 'The QA/QC inspector or the PM checks the list.' using errcode = '42501'; end if;
  end if;
  if new.status = old.status and (new.answer_code, new.answer, new.answered_by, new.answered_on) is distinct from (old.answer_code, old.answer, old.answered_by, old.answered_on) then
    raise exception 'The answer changes only with a step.' using errcode = '42501'; end if;
  if new.status is distinct from old.status then
    ok := case new.form_type
      when 'INS' then case old.status
        when 'GID to check' then array['Ready to hand over', 'To correct', 'Cancelled'] when 'To correct' then array['GID to check', 'Cancelled']
        when 'Ready to hand over' then array['Paper outside', 'Cancelled'] when 'Paper outside' then array['Passed', 'Passed with comments', 'To correct', 'Cancelled'] else array[]::text[] end
      when 'SI' then case old.status
        when 'PM to check' then array['Ready to hand over', 'To correct', 'Cancelled'] when 'To correct' then array['PM to check', 'Ready to hand over', 'Cancelled']
        when 'Ready to hand over' then array['Paper outside', 'Cancelled'] when 'Paper outside' then array['Confirmed', 'Confirmed with changes', 'Not confirmed', 'Cancelled'] else array[]::text[] end
      when 'EOT' then case old.status
        when 'QS to count' then array['MD to approve', 'Cancelled'] when 'MD to approve' then array['Ready to hand over', 'QS to count', 'Cancelled']
        when 'Ready to hand over' then array['Paper outside', 'Cancelled'] when 'Paper outside' then array['PM to confirm', 'QS to count', 'Refused', 'Cancelled']
        when 'PM to confirm' then array['Granted', 'Granted in part'] else array[]::text[] end
      else case old.status
        when 'PM to check' then array['Ready to hand over', 'With design team', 'To correct', 'Cancelled']
        when 'To correct' then array['PM to check', 'Ready to hand over', 'Cancelled']
        when 'With design team' then array['Answered', 'Ready to hand over', 'Cancelled']
        when 'Ready to hand over' then array['Paper outside', 'Cancelled']
        when 'Paper outside' then array['Answered', 'To correct', 'A Approved', 'B Approved with comments', 'D Rejected', 'Cancelled']
        when 'Answered' then array['Closed', 'To correct'] else array[]::text[] end end;
    if new.status is null or not new.status = any (ok) then raise exception 'This step is not possible now. Open the form again.' using errcode = '42501'; end if;
    last_ := new.rounds -> (nnew - 1);
    if old.status = 'GID to check' and new.status <> 'Cancelled' then
      if not qa then raise exception 'The QA/QC inspector or the PM checks the list.' using errcode = '42501'; end if;
      if new.status = 'Ready to hand over' then
        if jsonb_typeof(new.details -> 'items') is distinct from 'array' or jsonb_typeof(new.details -> 'checks') is distinct from 'array' then raise exception 'Check every line of the list first.' using errcode = '22023'; end if;
        nitems := jsonb_array_length(new.details -> 'items'); select count(*) into n from jsonb_array_elements(new.details -> 'checks') c where c ->> 'v' in ('y', 'x');
        if nitems = 0 or n <> nitems or jsonb_array_length(new.details -> 'checks') <> nitems then raise exception 'Check every line of the list first.' using errcode = '22023'; end if;
      end if;
    elsif new.status = 'MD to approve' then
      if not qs then raise exception 'The quantity surveyor counts the days and the cost.' using errcode = '42501'; end if;
      if coalesce(new.details ->> 'days', '') !~ '^[1-9][0-9]{0,2}$' then raise exception 'Write the extra days as a whole number.' using errcode = '22023'; end if;
    elsif old.status = 'MD to approve' and new.status <> 'Cancelled' then
      if not md then raise exception 'Only the MD approves the days and the cost.' using errcode = '42501'; end if;
    elsif old.status = 'PM to confirm' then
      if not pm then raise exception 'The PM moves the finish date.' using errcode = '42501'; end if;
    elsif not pm and (new.status in ('Ready to hand over', 'With design team') or (old.status = 'PM to check' and new.status = 'To correct')) then raise exception 'The PM checks the form before the paper goes out.' using errcode = '42501'; end if;
    if new.form_type = 'SI' and new.status = 'Ready to hand over' and not coalesce(new.details ->> 'cost' in ('Yes', 'No') and new.details ->> 'time' in ('Yes', 'No'), false) then raise exception 'Choose if it changes the cost and the time.' using errcode = '22023'; end if;
    if new.status = 'Paper outside' and (nnew <> nold + 1 or last_ ->> 'back_on' is not null or coalesce(btrim(last_ ->> 'name'), '') = '') then raise exception 'Write who takes the paper.' using errcode = '22023'; end if;
    if old.status = 'Paper outside' and new.status <> 'Cancelled'
       and (nnew <> nold or last_ ->> 'back_on' is null or jsonb_typeof(last_ -> 'files') is distinct from 'array' or jsonb_array_length(last_ -> 'files') = 0) then
      raise exception 'Add a photo or scan of the signed paper first.' using errcode = '22023'; end if;
    if new.status = 'PM to confirm' and (coalesce(last_ ->> 'got', '') !~ '^[1-9][0-9]{0,2}$' or (last_ ->> 'got')::int > (new.details ->> 'days')::int) then raise exception 'Write the days the client granted.' using errcode = '22023'; end if;
    if old.status = 'With design team' and new.status = 'Answered' and (nnew <> nold + 1 or coalesce(btrim(last_ ->> 'answer'), '') = '') then raise exception 'Write the answer.' using errcode = '22023'; end if;
    if new.status = 'Closed' and not pm and old.raised_by is distinct from me then raise exception 'The person who asked, or the PM, closes it.' using errcode = '42501'; end if;
  elsif nnew <> nold or new.rounds is distinct from old.rounds then
    raise exception 'The paper trips change only with a step.' using errcode = '42501';
  end if;
  return new;
end $$;

-- an EOT is not readable for people who do not see prices
drop policy if exists "price eot read" on public.site_forms; drop policy if exists "v151 closed" on public.site_forms;
create policy "price eot read" on public.site_forms as restrictive for select to anon, authenticated
  using (form_type is distinct from 'EOT' or not (select public.gid_price_blocked()));

-- the checklists: the QA/QC inspector, the MD and the System Admin
do $$
declare def text := pg_get_functiondef('public.app_settings_guard()'::regprocedure);
begin
  if position($a$'ins_lists'$a$ in def) = 0 then
    if position($a$when new.key = 'pm_scope' then$a$ in def) = 0 then raise exception 'app_settings_guard is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$when new.key = 'pm_scope' then$a$, $a$when new.key = 'ins_lists' then roles && array['MD', 'SYSADMIN', 'QAQC']
    when new.key = 'pm_scope' then$a$);
  end if;
end $$;

notify pgrst, 'reload schema';

-- Check: expect 2 rules, 4 triggers, true
select (select count(*) from pg_policies where schemaname = 'public' and tablename = 'site_forms') as rules,
       (select count(*) from pg_trigger where tgrelid = 'public.site_forms'::regclass and not tgisinternal) as triggers,
       position('ins_lists' in pg_get_functiondef('public.app_settings_guard()'::regprocedure)) > 0 as lists;

-- GID Management System - update for version 152: Site mobilization plan (asked by Jack, 29 Dec 2026).
-- One new table, mob_plans: the site facilities arranged on the project's own site layout. The A3 paper goes out to the client and comes
-- back signed: rounds keeps every trip with a copy of the plan as it was on the paper. setup = what the site has already set up.
-- Nothing is ever deleted. Who: everybody who is signed in can read. Site, design, technical staff, PMs, the Document Controller and the MD
-- can write. The database also checks:
--   * only the PM of the project or the MD lets a plan pass the PM check, and only they change it after it was sent to the PM;
--   * a paper that comes back needs the photo or scan of the signed paper, and a finished trip never changes;
--   * the number, the project and the person who made it never change, and two people cannot overwrite each other's drawing (edit_n).
-- Needs update-v150.sql. Run it BEFORE version 152 of the app goes online. Safe to run twice. To go back: supabase/undo-v152.sql.
do $$
begin
  if to_regprocedure('public.gid_form_pm(text)') is null or to_regprocedure('private.gid_number()') is null or to_regprocedure('private.count_changes()') is null then
    raise exception 'Run supabase/update-v150.sql first. Nothing was changed.';
  end if;
end $$;

create table if not exists public.mob_plans (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  plan_no text, project_id text, title text, base jsonb, plan jsonb, info jsonb, edit_n int, setup jsonb,
  due_date date, status text, rev int, answer_code text, answer text, rounds jsonb, history jsonb,
  raised_by text, checked_by text, checked_at timestamptz, reminded_at date
);
create unique index if not exists mob_plans_no_uq on public.mob_plans (plan_no) where plan_no is not null;
create index if not exists mob_plans_project_ix on public.mob_plans (project_id);

alter table public.mob_plans enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'mob_plans' loop
    execute format('drop policy %I on public.mob_plans', p.policyname);
  end loop;
end $$;
create policy "signed-in staff" on public.mob_plans for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.mob_plans to anon, authenticated;
revoke delete, truncate, references, trigger on public.mob_plans from anon, authenticated;

create or replace function public.mob_plans_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; pm boolean; nold int; nnew int; last_ jsonb; ok text[]; k text; drawn boolean;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  if me is null or not (roles && array['MD', 'SYSADMIN', 'DOC', 'G:SITE', 'G:DESIGN', 'G:ENG', 'G:PM']) then raise exception 'You cannot change site plans.' using errcode = '42501'; end if;
  new.rounds := coalesce(new.rounds, '[]'::jsonb); new.history := coalesce(new.history, '[]'::jsonb); new.setup := coalesce(new.setup, '{}'::jsonb);
  if jsonb_typeof(new.rounds) <> 'array' or jsonb_typeof(new.history) <> 'array' or jsonb_typeof(new.setup) <> 'object'
     or jsonb_typeof(coalesce(new.plan, '{}'::jsonb)) <> 'object' or jsonb_typeof(coalesce(new.base, '{}'::jsonb)) <> 'object' or jsonb_typeof(coalesce(new.info, '{}'::jsonb)) <> 'object' then
    raise exception 'The plan is not valid.' using errcode = '22023'; end if;
  -- the picture of the layout is a file, only its address is kept here
  if length(coalesce(new.base::text, '')) > 3000 or length(coalesce(new.plan::text, '')) > 300000 or length(coalesce(new.info::text, '')) > 3000 then raise exception 'The plan is too big to save.' using errcode = '22023'; end if;
  if coalesce(btrim(new.title), '') = '' then raise exception 'Write a name for the plan.' using errcode = '22023'; end if;
  nnew := jsonb_array_length(new.rounds);

  if tg_op = 'INSERT' then
    new.raised_by := me; new.created_at := now(); new.edit_n := 1; new.rev := 0; new.setup := '{}'::jsonb;
    if new.plan_no is null or new.plan_no not like 'MOB-%' then raise exception 'The plan number is not valid.' using errcode = '22023'; end if;
    if public.gid_form_pm(new.project_id) is null then raise exception 'Choose a project.' using errcode = '22023'; end if;
    if nnew <> 0 or new.status is distinct from 'Draft' then raise exception 'A new plan starts as a draft.' using errcode = '42501'; end if;
    return new;
  end if;

  if new.id is distinct from old.id then raise exception 'The record number cannot change.' using errcode = '42501'; end if;
  new.plan_no := old.plan_no; new.project_id := old.project_id; new.raised_by := old.raised_by; new.created_at := old.created_at;
  pm := coalesce(public.gid_form_pm(old.project_id), false);
  if old.status = 'Cancelled' then raise exception 'This plan is cancelled.' using errcode = '42501'; end if;
  if jsonb_array_length(new.history) < jsonb_array_length(coalesce(old.history, '[]'::jsonb)) then raise exception 'The history cannot be made shorter.' using errcode = '42501'; end if;
  nold := jsonb_array_length(coalesce(old.rounds, '[]'::jsonb));
  if nnew < nold or nnew > nold + 1 then raise exception 'The paper trips cannot be removed.' using errcode = '42501'; end if;
  for i in 0 .. nold - 1 loop
    if old.rounds -> i ->> 'back_on' is not null and old.rounds -> i is distinct from new.rounds -> i then raise exception 'A finished paper trip cannot change.' using errcode = '42501'; end if;
    if old.rounds -> i -> 'snap' is distinct from new.rounds -> i -> 'snap' then raise exception 'The plan on the paper cannot change.' using errcode = '42501'; end if;
  end loop;

  drawn := (new.title, new.base, new.plan, new.info) is distinct from (old.title, old.base, old.plan, old.info);
  if drawn then
    if not (old.status in ('Draft', 'To correct') or (pm and old.status in ('PM to check', 'Ready to hand over'))) then raise exception 'The plan cannot change now.' using errcode = '42501'; end if;
    if new.edit_n is distinct from coalesce(old.edit_n, 0) + 1 then raise exception 'Somebody else changed this plan. Close it and open it again.' using errcode = '42501'; end if;
  else new.edit_n := old.edit_n; end if;

  -- set up on site: every tick is added to what the others ticked, with the name and the time of the server
  if new.setup is distinct from old.setup then
    if nold = 0 and old.status not in ('Ready to hand over', 'Paper outside') then raise exception 'The PM checks the plan first.' using errcode = '42501'; end if;
    for k in select jsonb_object_keys(new.setup) loop
      if new.setup -> k is distinct from old.setup -> k then
        if jsonb_typeof(new.setup -> k) <> 'object' then raise exception 'The plan is not valid.' using errcode = '22023'; end if;
        new.setup := jsonb_set(new.setup, array[k], (new.setup -> k) || jsonb_build_object('by', me, 'at', now()));
      end if;
    end loop;
    new.setup := coalesce(old.setup, '{}'::jsonb) || new.setup;
  end if;

  if new.status is distinct from old.status then
    ok := case old.status
      when 'Draft' then array['PM to check', 'Ready to hand over', 'Cancelled']
      when 'To correct' then array['PM to check', 'Ready to hand over', 'Cancelled']
      when 'PM to check' then array['Ready to hand over', 'To correct', 'Cancelled']
      when 'Ready to hand over' then array['Paper outside', 'To correct', 'Cancelled']
      when 'Paper outside' then array['Approved', 'Approved with comments', 'To correct', 'Cancelled']
      when 'Approved' then array['Draft'] when 'Approved with comments' then array['Draft'] else array[]::text[] end;
    if new.status is null or not new.status = any (ok) then raise exception 'This step is not possible now. Open the plan again.' using errcode = '42501'; end if;
    if not pm and (new.status = 'Ready to hand over' or (new.status = 'To correct' and old.status in ('PM to check', 'Ready to hand over'))) then raise exception 'The PM checks the plan before the paper goes out.' using errcode = '42501'; end if;
    if new.status in ('PM to check', 'Ready to hand over') and jsonb_array_length(case when jsonb_typeof(new.plan -> 'items') = 'array' then new.plan -> 'items' else '[]'::jsonb end) = 0 then raise exception 'Arrange the facilities first.' using errcode = '22023'; end if;
    last_ := new.rounds -> (nnew - 1);
    if new.status = 'Paper outside' then
      if nnew <> nold + 1 or last_ ->> 'back_on' is not null or coalesce(btrim(last_ ->> 'name'), '') = '' then raise exception 'Write who takes the paper.' using errcode = '22023'; end if;
      if last_ -> 'snap' -> 'plan' is distinct from new.plan then raise exception 'The plan on the paper is not the plan in the system. Open the plan again.' using errcode = '22023'; end if;
    elsif nnew <> nold then raise exception 'The paper trips change only with a step.' using errcode = '42501'; end if;
    if old.status = 'Paper outside' and new.status <> 'Cancelled'
       and (last_ ->> 'back_on' is null or jsonb_typeof(last_ -> 'files') is distinct from 'array' or jsonb_array_length(last_ -> 'files') = 0) then
      raise exception 'Add a photo or scan of the signed paper first.' using errcode = '22023'; end if;
    if old.status <> 'Paper outside' and new.status <> 'Paper outside' and new.rounds is distinct from old.rounds then raise exception 'The paper trips change only with a step.' using errcode = '42501'; end if;
    -- the next revision starts when the paper came back to correct, or when an approved plan is changed
    new.rev := coalesce(old.rev, 0) + case when (old.status = 'Paper outside' and new.status = 'To correct') or new.status = 'Draft' then 1 else 0 end;
  else
    if new.rounds is distinct from old.rounds then raise exception 'The paper trips change only with a step.' using errcode = '42501'; end if;
    if (new.answer_code, new.answer) is distinct from (old.answer_code, old.answer) then raise exception 'The answer changes only with a step.' using errcode = '42501'; end if;
    new.rev := old.rev;
  end if;
  if new.status = 'Ready to hand over' and old.status <> 'Ready to hand over' then new.checked_by := me; new.checked_at := now(); else new.checked_by := old.checked_by; new.checked_at := old.checked_at; end if;
  return new;
end $$;
drop trigger if exists mob_plans_guard on public.mob_plans;
create trigger mob_plans_guard before insert or update on public.mob_plans for each row execute function public.mob_plans_guard();
drop trigger if exists gid_number on public.mob_plans;
create trigger gid_number before insert on public.mob_plans for each row execute function private.gid_number('plan_no');
drop trigger if exists z_count_new on public.mob_plans; drop trigger if exists z_count_change on public.mob_plans;
create trigger z_count_new after insert on public.mob_plans referencing new table as changed_rows for each statement when (current_user in ('anon', 'authenticated')) execute function private.count_changes();
create trigger z_count_change after update on public.mob_plans referencing new table as changed_rows for each statement when (current_user in ('anon', 'authenticated')) execute function private.count_changes();

do $$
declare def text;
begin
  -- close-out of a project also takes its site plans
  def := pg_get_functiondef('private.gid_closeout_project_do(text,text,text,text)'::regprocedure);
  if position($a$'mob_plans'$a$ in def) = 0 then
    if position($a$'site_visits','site_forms']$a$ in def) = 0 then raise exception 'gid_closeout_project_do is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$'site_visits','site_forms']$a$, $a$'site_visits','site_forms','mob_plans']$a$);
  end if;
  -- the name of the module in the Telegram alerts
  def := pg_get_functiondef('private.tg_module(text,text)'::regprocedure);
  if position($a$('mob', 'Site mobilization'$a$ in def) = 0 then
    if position($a$('vo', 'Variations (VO)'$a$ in def) = 0 then raise exception 'tg_module is not as expected. Nothing was changed.'; end if;
    execute replace(def, $a$('vo', 'Variations (VO)'$a$, $a$('mob', 'Site mobilization', 'ផែនការរៀបចំការដ្ឋាន'),
    ('vo', 'Variations (VO)'$a$);
  end if;
end $$;

notify pgrst, 'reload schema';

-- Check: expect 1 rule, 4 triggers
select (select count(*) from pg_policies where schemaname = 'public' and tablename = 'mob_plans') as rules,
       (select count(*) from pg_trigger where tgrelid = 'public.mob_plans'::regclass and not tgisinternal) as triggers;

-- GID Management System - update for version 153: Site mobilization plan also for a project GID is still bidding for (asked by Jack, 29 Dec 2026).
-- Three new columns on mob_plans, nothing else changes for plans of awarded projects: bid_name = the name of the bid, checker = the PM (or the MD) who
-- checks it, site_visit_id = the site visit it came from. Such a plan has an empty project_id. The database also checks:
--   * QS can write only bidding plans; only the chosen PM or the MD lets one pass the check;
--   * a bidding plan has no paper trips and nothing is ticked on site;
--   * when GID wins, the plan moves to a real project once, never back, and a checked plan goes to that project's PM again.
-- Needs update-v152.sql (after running update-v152.sql again, run this file again). Run it BEFORE version 153 of the app goes online.
-- Safe to run twice. To go back: supabase/undo-v153.sql.
do $$
begin
  if to_regclass('public.mob_plans') is null or to_regprocedure('public.mob_plans_guard()') is null then
    raise exception 'Run supabase/update-v152.sql first. Nothing was changed.';
  end if;
end $$;

alter table public.mob_plans add column if not exists bid_name text;
alter table public.mob_plans add column if not exists checker text;
alter table public.mob_plans add column if not exists site_visit_id text;
drop policy if exists "v153 closed" on public.mob_plans;

create or replace function public.mob_plans_guard() returns trigger
language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare me text; roles text[]; pm boolean; nold int; nnew int; last_ jsonb; ok text[]; k text; drawn boolean; bid boolean; moved boolean := false;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  me := public.gid_req_staff(); roles := public.gid_req_roles();
  -- a plan without a project is for a project GID is still bidding for: the bid team (QS) can draw it too
  bid := coalesce(case when tg_op = 'UPDATE' then old.project_id else new.project_id end, '') = '';
  if me is null or not (roles && array['MD', 'SYSADMIN', 'DOC', 'G:SITE', 'G:DESIGN', 'G:ENG', 'G:PM'] or (bid and roles && array['G:QS'])) then raise exception 'You cannot change site plans.' using errcode = '42501'; end if;
  new.rounds := coalesce(new.rounds, '[]'::jsonb); new.history := coalesce(new.history, '[]'::jsonb); new.setup := coalesce(new.setup, '{}'::jsonb);
  if jsonb_typeof(new.rounds) <> 'array' or jsonb_typeof(new.history) <> 'array' or jsonb_typeof(new.setup) <> 'object'
     or jsonb_typeof(coalesce(new.plan, '{}'::jsonb)) <> 'object' or jsonb_typeof(coalesce(new.base, '{}'::jsonb)) <> 'object' or jsonb_typeof(coalesce(new.info, '{}'::jsonb)) <> 'object' then
    raise exception 'The plan is not valid.' using errcode = '22023'; end if;
  -- the picture of the layout is a file, only its address is kept here
  if length(coalesce(new.base::text, '')) > 3000 or length(coalesce(new.plan::text, '')) > 300000 or length(coalesce(new.info::text, '')) > 3000 then raise exception 'The plan is too big to save.' using errcode = '22023'; end if;
  if coalesce(btrim(new.title), '') = '' then raise exception 'Write a name for the plan.' using errcode = '22023'; end if;
  if length(coalesce(new.bid_name, '')) > 200 then raise exception 'The name is too long.' using errcode = '22023'; end if;
  nnew := jsonb_array_length(new.rounds);

  if tg_op = 'INSERT' then
    new.raised_by := me; new.created_at := now(); new.edit_n := 1; new.rev := 0; new.setup := '{}'::jsonb;
    if new.plan_no is null or new.plan_no not like 'MOB-%' then raise exception 'The plan number is not valid.' using errcode = '22023'; end if;
    if bid then
      new.project_id := '';
      if coalesce(btrim(new.bid_name), '') = '' then raise exception 'Write the name of the bidding project.' using errcode = '22023'; end if;
      if coalesce(new.checker, '') = '' then raise exception 'Choose who checks the plan.' using errcode = '22023'; end if;
    elsif public.gid_form_pm(new.project_id) is null then raise exception 'Choose a project.' using errcode = '22023';
    else new.bid_name := null; new.checker := null; new.site_visit_id := null; end if;
    if nnew <> 0 or new.status is distinct from 'Draft' then raise exception 'A new plan starts as a draft.' using errcode = '42501'; end if;
    return new;
  end if;

  if new.id is distinct from old.id then raise exception 'The record number cannot change.' using errcode = '42501'; end if;
  new.plan_no := old.plan_no; new.raised_by := old.raised_by; new.created_at := old.created_at;
  if old.status = 'Cancelled' then raise exception 'This plan is cancelled.' using errcode = '42501'; end if;
  -- GID won the bid: the plan moves to the real project, once
  if bid and coalesce(new.project_id, '') <> '' then
    if public.gid_form_pm(new.project_id) is null then raise exception 'Choose a project.' using errcode = '22023'; end if;
    moved := true;
  else new.project_id := old.project_id; end if;
  -- who checks: the PM of the project or the MD; for a bid, the PM who was chosen or the MD
  if bid then pm := roles && array['MD'] or (roles && array['G:PM'] and coalesce(old.checker = me, false)); else pm := coalesce(public.gid_form_pm(old.project_id), false); end if;
  if jsonb_array_length(new.history) < jsonb_array_length(coalesce(old.history, '[]'::jsonb)) then raise exception 'The history cannot be made shorter.' using errcode = '42501'; end if;
  nold := jsonb_array_length(coalesce(old.rounds, '[]'::jsonb));
  if nnew < nold or nnew > nold + 1 then raise exception 'The paper trips cannot be removed.' using errcode = '42501'; end if;
  for i in 0 .. nold - 1 loop
    if old.rounds -> i ->> 'back_on' is not null and old.rounds -> i is distinct from new.rounds -> i then raise exception 'A finished paper trip cannot change.' using errcode = '42501'; end if;
    if old.rounds -> i -> 'snap' is distinct from new.rounds -> i -> 'snap' then raise exception 'The plan on the paper cannot change.' using errcode = '42501'; end if;
  end loop;

  drawn := (new.title, new.base, new.plan, new.info, new.bid_name, new.checker, new.site_visit_id) is distinct from (old.title, old.base, old.plan, old.info, old.bid_name, old.checker, old.site_visit_id);
  if bid and (coalesce(btrim(new.bid_name), '') = '' or coalesce(new.checker, '') = '') then raise exception 'Write the name of the bidding project and choose who checks the plan.' using errcode = '22023'; end if;
  if moved and drawn then raise exception 'Move the plan first, then change it.' using errcode = '42501'; end if;
  if not bid and (new.bid_name, new.checker, new.site_visit_id) is distinct from (old.bid_name, old.checker, old.site_visit_id) then raise exception 'The bid details cannot change now.' using errcode = '42501'; end if;
  if drawn then
    if not (old.status in ('Draft', 'To correct') or (pm and old.status in ('PM to check', 'Ready to hand over'))) then raise exception 'The plan cannot change now.' using errcode = '42501'; end if;
    if new.edit_n is distinct from coalesce(old.edit_n, 0) + 1 then raise exception 'Somebody else changed this plan. Close it and open it again.' using errcode = '42501'; end if;
  else new.edit_n := old.edit_n; end if;

  -- set up on site: every tick is added to what the others ticked, with the name and the time of the server
  if new.setup is distinct from old.setup then
    if bid then raise exception 'Move the plan to the project first.' using errcode = '42501'; end if;
    if nold = 0 and old.status not in ('Ready to hand over', 'Paper outside') then raise exception 'The PM checks the plan first.' using errcode = '42501'; end if;
    for k in select jsonb_object_keys(new.setup) loop
      if new.setup -> k is distinct from old.setup -> k then
        if jsonb_typeof(new.setup -> k) <> 'object' then raise exception 'The plan is not valid.' using errcode = '22023'; end if;
        new.setup := jsonb_set(new.setup, array[k], (new.setup -> k) || jsonb_build_object('by', me, 'at', now()));
      end if;
    end loop;
    new.setup := coalesce(old.setup, '{}'::jsonb) || new.setup;
  end if;

  if moved then -- a checked plan is checked once more, now by the PM of the real project
    if nnew <> nold then raise exception 'The paper trips change only with a step.' using errcode = '42501'; end if;
    if (new.answer_code, new.answer) is distinct from (old.answer_code, old.answer) then raise exception 'The answer changes only with a step.' using errcode = '42501'; end if;
    new.status := case when old.status = 'Ready to hand over' then 'PM to check' else old.status end; new.rev := old.rev;
  elsif new.status is distinct from old.status then
    if bid and new.status = 'Paper outside' then raise exception 'Move the plan to the project first.' using errcode = '42501'; end if;
    ok := case old.status
      when 'Draft' then array['PM to check', 'Ready to hand over', 'Cancelled']
      when 'To correct' then array['PM to check', 'Ready to hand over', 'Cancelled']
      when 'PM to check' then array['Ready to hand over', 'To correct', 'Cancelled']
      when 'Ready to hand over' then array['Paper outside', 'To correct', 'Cancelled']
      when 'Paper outside' then array['Approved', 'Approved with comments', 'To correct', 'Cancelled']
      when 'Approved' then array['Draft'] when 'Approved with comments' then array['Draft'] else array[]::text[] end;
    if new.status is null or not new.status = any (ok) then raise exception 'This step is not possible now. Open the plan again.' using errcode = '42501'; end if;
    if not pm and (new.status = 'Ready to hand over' or (new.status = 'To correct' and old.status in ('PM to check', 'Ready to hand over'))) then raise exception 'The PM checks the plan before the paper goes out.' using errcode = '42501'; end if;
    if new.status in ('PM to check', 'Ready to hand over') and jsonb_array_length(case when jsonb_typeof(new.plan -> 'items') = 'array' then new.plan -> 'items' else '[]'::jsonb end) = 0 then raise exception 'Arrange the facilities first.' using errcode = '22023'; end if;
    last_ := new.rounds -> (nnew - 1);
    if new.status = 'Paper outside' then
      if nnew <> nold + 1 or last_ ->> 'back_on' is not null or coalesce(btrim(last_ ->> 'name'), '') = '' then raise exception 'Write who takes the paper.' using errcode = '22023'; end if;
      if last_ -> 'snap' -> 'plan' is distinct from new.plan then raise exception 'The plan on the paper is not the plan in the system. Open the plan again.' using errcode = '22023'; end if;
    elsif nnew <> nold then raise exception 'The paper trips change only with a step.' using errcode = '42501'; end if;
    if old.status = 'Paper outside' and new.status <> 'Cancelled'
       and (last_ ->> 'back_on' is null or jsonb_typeof(last_ -> 'files') is distinct from 'array' or jsonb_array_length(last_ -> 'files') = 0) then
      raise exception 'Add a photo or scan of the signed paper first.' using errcode = '22023'; end if;
    if old.status <> 'Paper outside' and new.status <> 'Paper outside' and new.rounds is distinct from old.rounds then raise exception 'The paper trips change only with a step.' using errcode = '42501'; end if;
    -- the next revision starts when the paper came back to correct, or when an approved plan is changed
    new.rev := coalesce(old.rev, 0) + case when (old.status = 'Paper outside' and new.status = 'To correct') or new.status = 'Draft' then 1 else 0 end;
  else
    if new.rounds is distinct from old.rounds then raise exception 'The paper trips change only with a step.' using errcode = '42501'; end if;
    if (new.answer_code, new.answer) is distinct from (old.answer_code, old.answer) then raise exception 'The answer changes only with a step.' using errcode = '42501'; end if;
    new.rev := old.rev;
  end if;
  if new.status = 'Ready to hand over' and old.status <> 'Ready to hand over' then new.checked_by := me; new.checked_at := now(); else new.checked_by := old.checked_by; new.checked_at := old.checked_at; end if;
  return new;
end $$;

notify pgrst, 'reload schema';

-- Check: expect 3 columns, 1 rule, 4 triggers
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'mob_plans' and column_name in ('bid_name', 'checker', 'site_visit_id')) as columns,
       (select count(*) from pg_policies where schemaname = 'public' and tablename = 'mob_plans') as rules,
       (select count(*) from pg_trigger where tgrelid = 'public.mob_plans'::regclass and not tgisinternal) as triggers;

-- Version 156: limits for new accounts and "Forgot password", and a closed account no longer keeps its owner out.
-- Needs update-v136.sql and update-v142.sql (if update-v24, v129, v130 or v136 is ever run again, run this one again after them). Nobody is signed out. Safe to run twice.
-- Undo: supabase/undo-v156.sql
--
--   New accounts:     10 an hour from one internet connection, 40 waiting accounts a day together; 10 in one hour give a warning to the MD and the admins.
--   Forgot password:  10 an hour from one internet connection (and still 3 an hour for one account); 8 in one hour give a warning.
--   Wrong passwords:  a phone or computer GID knows (it signed in before with "Remember this device") has its own five tries.
--                     Tries on a closed account also count for the pause of an internet connection.
--   Many requests:    every 5 minutes GID looks how busy the database is; far more than on a busy morning gives a warning.

set lock_timeout = '5s';
alter table private.sign_in_log add column if not exists mark text;   -- the known device a wrong password was typed on
create index if not exists sign_in_log_account on private.sign_in_log (account_id, at desc);

-- Wait a moment for the one before; false when it is still busy (nobody queues up in the database)
create or replace function private.one_at_a_time(p_what text) returns boolean
language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  for i in 1..4 loop
    if pg_try_advisory_xact_lock(hashtext(p_what)) then return true; end if;
    if i < 4 then perform pg_sleep(0.1); end if;
  end loop;
  return false;
end $$;

-- True when no more new accounts are taken now, from this connection or together
create or replace function private.sign_up_full() returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select count(*) filter (where l.result = 'new_account') >= 10 or count(*) >= 20
    or (select count(*) from private.accounts where status = 'pending' and removed_at is null and created_at > now() - interval '1 day') >= 40
  from private.sign_in_log l where l.ip = private.req_ip() and l.result in ('new_account', 'exists') and l.at > now() - interval '1 hour'
$$;

create or replace function private.req_ip() returns text
language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare h json; t text;
begin
  h := current_setting('request.headers', true)::json;
  t := regexp_replace(left(nullif(btrim(h ->> 'cf-connecting-ip'), ''), 60), '^::ffff:(?=[0-9.]+$)', '', 'i');
  if t like '%:%' then return host(network(set_masklen(t::inet, 64))) || '/64'; end if;   -- one home or office line
  return t;
exception when others then return null;
end $$;

create or replace function private.sign_in_wait() returns int
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select coalesce((select greatest(1, ceil(extract(epoch from (l.at + interval '15 minutes' - now())) / 60)::int)
    from private.sign_in_log l where l.ip = private.req_ip() and l.result in ('wrong', 'locked') and l.at > now() - interval '15 minutes'
    order by l.at desc offset 29 limit 1), 0)
$$;

create or replace function private.sign_in(p_login text, p_password text, p_device text, p_trust text, p_info text, p_admin boolean)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; st_left date; st_found boolean; used_temp boolean := false; wait_min int; known text; r jsonb; here int; since timestamptz;
begin
  delete from private.sessions where expires_at < now() - interval '7 days';
  n := private.norm_login(left(p_login, 200));
  if n.kind is not null then
    select * into a from private.accounts
    where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)
    for update;
  end if;
  -- many wrong tries from this connection: wait, except for people who signed in from it before, or on a device GID knows (their own lock still counts)
  known := private.trust_of(a.id, p_trust);
  wait_min := private.sign_in_wait();
  if wait_min > 0 and known is null and not exists (select 1 from private.sign_in_log l where l.account_id = a.id and l.ip = private.req_ip() and l.result = 'ok' and l.at > now() - interval '30 days') then
    perform private.sign_in_note(null, 'ip_limit');
    return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', wait_min);
  end if;
  if a.id is null then
    perform crypt(coalesce(p_password, ''), gen_salt('bf', 10));
    perform private.sign_in_note(null, 'wrong');
    return jsonb_build_object('ok', false, 'error', 'wrong');
  end if;
  if known is not null then
    -- v156: a device GID knows has its own five tries, so wrong passwords typed by somebody else, somewhere else, do not keep the owner out
    select greatest(now() - interval '15 minutes', coalesce(max(l.at), '-infinity')) into since from private.sign_in_log l where l.account_id = a.id and l.result = 'ok';
    select count(*), ceil(extract(epoch from (min(l.at) + interval '15 minutes' - now())) / 60)::int into here, wait_min from private.sign_in_log l where l.account_id = a.id and l.result = 'wrong_here' and l.mark = known and l.at > since;
    if here >= 5 then
      perform private.sign_in_note(a.id, 'locked');
      return jsonb_build_object('ok', false, 'error', 'locked', 'minutes', greatest(1, wait_min));
    end if;
  elsif a.locked_until is not null and a.locked_until > now() then
    perform private.sign_in_note(a.id, 'locked');
    return jsonb_build_object('ok', false, 'error', 'locked',
      'minutes', greatest(1, ceil(extract(epoch from (a.locked_until - now())) / 60)::int));
  end if;
  if crypt(coalesce(p_password, ''), a.pass_hash) <> a.pass_hash then
    if a.temp_hash is not null and a.temp_expires > now() and crypt(coalesce(p_password, ''), a.temp_hash) = a.temp_hash then
      used_temp := true;   -- v27: the temporary password from "Forgot password"
    else
      perform private.sign_in_note(a.id, 'wrong');
      if known is null then perform private.wrong_password(a.id); else insert into private.sign_in_log (account_id, ip, result, mark) values (a.id, private.req_ip(), 'wrong_here', known); end if;
      return jsonb_build_object('ok', false, 'error', 'wrong');
    end if;
  end if;
  update private.accounts set failed_count = 0, locked_until = null where id = a.id and known is null;
  if a.status <> 'active' then perform private.sign_in_note(a.id, a.status); return jsonb_build_object('ok', false, 'error', a.status); end if;
  select true, left_on into st_found, st_left from public.staff where id = a.staff_id;
  if st_found is null or st_left is not null then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;
  if p_admin and not private.is_admin_staff(a.staff_id) then return jsonb_build_object('ok', false, 'error', 'not_admin'); end if;
  if private.needs_code(a.staff_id) and not exists (select 1 from private.trusted_devices d where d.token_hash = known and d.verified) then
    r := private.ask_code(a.id, used_temp, p_admin, p_device, p_info, true);
    if r is not null then return r; end if;   -- null: this person has no email or Telegram for codes yet
    return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, false);
  end if;
  return private.finish_sign_in(a.id, used_temp, p_admin, p_device, p_info, known, null);
end $$;

create or replace function public.gid_sign_up(p_login text, p_password text, p_name text, p_note text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; nm text := left(btrim(coalesce(p_name, '')), 100); acc uuid; n_new int;
begin
  n := private.norm_login(left(p_login, 200));
  if n.kind is null or nm = '' then
    return jsonb_build_object('ok', false, 'error', 'invalid_login', 'field', case when n.kind is null then 'login' else 'name' end);
  end if;
  if not private.pw_ok(p_password) then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  -- v156: at most 10 new accounts an hour from one internet connection (20 tries), and 40 waiting accounts a day together. One request at a time.
  if private.sign_up_full() then return jsonb_build_object('ok', false, 'error', 'many'); end if;   -- first without waiting
  if not private.one_at_a_time('gid_sign_up') then return jsonb_build_object('ok', false, 'error', 'busy'); end if;
  if private.sign_up_full() then return jsonb_build_object('ok', false, 'error', 'many'); end if;
  perform private.gid_release_login(n.kind, n.val);   -- v24: a login of someone who left / a rejected or disabled account can be used again
  if exists (select 1 from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val)) then
    perform private.sign_in_note(null, 'exists');
    return jsonb_build_object('ok', false, 'error', 'exists');
  end if;
  begin
    insert into private.accounts (login_phone, login_email, full_name, pass_hash, note, status)
    values (case when n.kind = 'phone' then n.val end, case when n.kind = 'email' then n.val end,
            nm, crypt(p_password, gen_salt('bf', 10)), nullif(left(btrim(coalesce(p_note, '')), 500), ''), 'pending')
    returning id into acc;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end;
  perform private.sign_in_note(acc, 'new_account');
  select count(*) into n_new from private.sign_in_log l where l.result = 'new_account' and l.at > now() - interval '1 hour';
  if n_new >= 10 then
    perform private.warn('sign_ups', '', n_new || ' new accounts were asked for in one hour.', 'If these are not new colleagues: do not approve them, and tell your developer. GID stops more by itself.', interval '3 hours');
  end if;
  insert into public.notifications (to_id, actor_id, title, body, tbl, record_id, read, at, kind, module, title_km, body_km)
  select st.id, null, 'New account waiting for approval: ' || nm,
         'Signed up with ' || btrim(p_login) || coalesce(' · "' || nullif(left(btrim(coalesce(p_note, '')), 120), '') || '"', '')
           || '. Check who it is, link the staff profile and approve, or reject.',
         'accounts', acc::text, false, now(), 'action', 'people',
         'គណនីថ្មីរង់ចាំការអនុម័ត៖ ' || nm,
         'សូមពិនិត្យថាជានរណា ភ្ជាប់ទៅប្រវត្តិរូបបុគ្គលិក រួចអនុម័ត ឬបដិសេធ។'
  from public.staff st
  where st.left_on is null
    and (private.has_tag(st.tags, 'HR') or private.has_tag(st.tags, 'SYSADMIN') or private.has_tag(st.tags, 'BACKUPADMIN'));
  return jsonb_build_object('ok', true, 'status', 'pending');
end $$;

create or replace function public.gid_forgot_password(p_login text)
returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare n record; a private.accounts%rowtype; temp text := ''; i int; chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  tok text; app text; em_key text; em_to text; em_from text; who text; staff_name text; sent text := ''; msg text; c record; own_chat text; key_acc boolean := false; b bytea; n_ask int;
begin
  n := private.norm_login(left(p_login, 200));
  if n.kind is null then return jsonb_build_object('ok', false, 'error', 'invalid_login'); end if;
  if (select count(*) from private.sign_in_log l where l.ip = private.req_ip() and l.result in ('forgot', 'forgot_none') and l.at > now() - interval '1 hour') >= 10 then return jsonb_build_object('ok', true); end if;   -- v156: at most 10 an hour from one internet connection
  if not private.one_at_a_time('gid_forgot ' || coalesce(private.req_ip(), '')) then return jsonb_build_object('ok', false, 'error', 'busy'); end if;   -- before looking, so it says nothing about the account
  select * into a from private.accounts where (n.kind = 'phone' and login_phone = n.val) or (n.kind = 'email' and login_email = n.val) for update;
  -- The answer is the same whether or not the account exists, so nobody can test which numbers have accounts.
  if a.id is null or a.status <> 'active' then perform private.sign_in_note(null, 'forgot_none'); return jsonb_build_object('ok', true); end if;
  -- at most 3 requests an hour for one account
  if a.reset_window is not null and a.reset_window > now() - interval '1 hour' and coalesce(a.reset_count, 0) >= 3 then
    return jsonb_build_object('ok', true);
  end if;
  -- once more, now that no other request of this connection is running
  if (select count(*) from private.sign_in_log l where l.ip = private.req_ip() and l.result in ('forgot', 'forgot_none') and l.at > now() - interval '1 hour') >= 10 then return jsonb_build_object('ok', true); end if;
  perform private.sign_in_note(a.id, 'forgot');
  select count(*) into n_ask from private.sign_in_log l where l.result = 'forgot' and l.at > now() - interval '1 hour';
  if n_ask >= 8 then
    perform private.warn('forgot', '', n_ask || ' times "Forgot password" in one hour.', 'Give a temporary password only to the person, face to face or on a phone call. If the people did not ask for it, tell your developer.', interval '3 hours');
  end if;
  b := gen_random_bytes(64); i := 0;
  while length(temp) < 10 and i < 64 loop
    if get_byte(b, i) < 216 then temp := temp || substr(chars, get_byte(b, i) % 54 + 1, 1); end if;
    i := i + 1;
  end loop;
  temp := temp || (2 + get_byte(gen_random_bytes(1), 0) % 8)::text;   -- always has a number
  update private.accounts set temp_hash = crypt(temp, gen_salt('bf', 10)), temp_expires = now() + interval '24 hours',
    reset_count = case when reset_window is not null and reset_window > now() - interval '1 hour' then coalesce(reset_count, 0) + 1 else 1 end,
    reset_window = case when reset_window is not null and reset_window > now() - interval '1 hour' then reset_window else now() end
  where id = a.id;
  select name, nullif(btrim(coalesce(telegram_chat_id, '')), '') into staff_name, own_chat from public.staff where id = a.staff_id;
  -- MD, System Admin, backup admin: only to their own Telegram. Without one, to the other MD / System Admin (not by email).
  key_acc := private.is_key_staff(a.staff_id);
  who := coalesce(staff_name, a.full_name) || ' (' || coalesce('0' || substr(a.login_phone, 4), a.login_email) || ')';
  msg := 'Password reset request: ' || who || '. Temporary password: ' || temp
      || ' . It works for 24 hours and must be changed at first sign-in. Check that the request really came from this person, then give it to them in person.';
  -- email to the System Admin (Resend), if set up
  select value into em_key from private.settings where key = 'email_api_key';
  select value into em_to from private.settings where key = 'admin_email';
  select value into em_from from private.settings where key = 'email_from';
  if not key_acc and coalesce(btrim(em_key), '') <> '' and coalesce(btrim(em_to), '') <> '' then
    perform net.http_post(url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || btrim(em_key), 'Content-Type', 'application/json'),
      body := jsonb_build_object('from', coalesce(nullif(btrim(em_from), ''), 'GID Management <onboarding@resend.dev>'), 'to', jsonb_build_array(btrim(em_to)),
        'subject', 'GID: password reset for ' || coalesce(staff_name, a.full_name),
        'text', msg || E'\n\nIf this person did not ask, ignore this email: their current password still works.'));
    sent := 'email';
  end if;
  -- Telegram to every System Admin / backup admin who linked Telegram
  select value into tok from private.settings where key = 'telegram_bot_token';
  if coalesce(btrim(tok), '') <> '' and tok not like 'PASTE%' then
    for c in select telegram_chat_id, id = a.staff_id as self from public.staff where left_on is null and coalesce(btrim(telegram_chat_id), '') <> ''
             and case when not key_acc then private.has_tag(tags, 'SYSADMIN') or private.has_tag(tags, 'BACKUPADMIN')
                      when own_chat is not null then id = a.staff_id
                      else private.is_boss_staff(id) end loop
      perform net.http_post(url := 'https://api.telegram.org/bot' || btrim(tok) || '/sendMessage',
        body := jsonb_build_object('chat_id', btrim(c.telegram_chat_id), 'parse_mode', 'HTML',
          'text', '🔑 <b>PASSWORD RESET · ' || tg_esc(coalesce(staff_name, a.full_name)) || '</b>' || E'\n' || tg_esc(who)
            || E'\nTemporary password: <code>' || temp || '</code>' || E'\nWorks for 24 hours; must be changed at first sign-in.'
            || case when key_acc and c.self then E'\nIf you did not ask for this, ignore it and tell the System Admin: your current password still works.'
                    else E'\nCheck it is really them, then give it in person.' end));
      sent := case when sent = '' then 'telegram' else sent || '+telegram' end;
    end loop;
  end if;
  -- a record without the password
  insert into public.audit_log (at, actor_id, action, tbl, record_id, summary)
  values (now(), a.staff_id, 'Password reset requested', 'accounts', a.id::text, who || case when key_acc and own_chat is not null then ' · sent to the person''s own Telegram: ' else ' · sent to the System Admin by ' end || coalesce(nullif(sent, ''), 'nothing (no email or Telegram set up)'));
  return jsonb_build_object('ok', true);
exception when others then
  return jsonb_build_object('ok', true);
end $$;

-- Every 5 minutes: how much work the database did since the last look. Far more than on a busy morning = a warning to the MD and the admins.
-- private.settings "warn_requests" = how many in 5 minutes give a warning (standard 12000).
create table if not exists private.traffic (at timestamptz primary key default now(), total bigint not null, per5 int);
alter table private.traffic enable row level security; revoke all on private.traffic from public, anon, authenticated;
create or replace function private.traffic_watch(p_total bigint default null) returns int
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare tot bigint; o private.traffic%rowtype; n int; top int;
begin
  select coalesce(p_total, xact_commit + xact_rollback) into tot from pg_stat_database where datname = current_database();
  select * into o from private.traffic order by at desc limit 1;
  if o.at > now() - interval '1 minute' then return null; end if;
  if o.at > now() - interval '30 minutes' and tot >= o.total then n := least(2000000000, round((tot - o.total) * 300 / extract(epoch from (now() - o.at)))); end if;
  if o.at <= now() - interval '30 minutes' then
    perform private.warn('flood_gap', '', 'GID did not look at the number of requests for a while (last time ' || to_char(o.at at time zone 'Asia/Phnom_Penh', 'DD Mon HH24:MI') || ').', 'The database was stopped, or too busy. If GID was slow, tell your developer.', interval '3 hours');
  end if;
  insert into private.traffic (total, per5) values (tot, n);
  delete from private.traffic where at < now() - interval '30 days';
  select case when value ~ '^[0-9]{2,8}$' then value::int end into top from private.settings where key = 'warn_requests';
  if n >= coalesce(top, 12000) then
    perform private.warn('flood', '', 'GID gets unusually many requests: about ' || round(n, -2) || ' in 5 minutes.', 'GID can be slow. Staff keep the app open: site reports wait on the phone. Tell your developer now.', interval '1 hour');
  end if;
  return n;
exception when others then raise log 'gid traffic_watch: %', sqlerrm; return null;   -- never in the way
end $$;
do $$ begin perform cron.unschedule('gid-traffic'); exception when others then null; end $$;
do $$ begin perform cron.schedule('gid-traffic', '*/5 * * * *', $c$select private.traffic_watch()$c$); end $$;

revoke all on function private.sign_in_wait(), private.req_ip(), private.one_at_a_time(text), private.sign_up_full(), private.traffic_watch(bigint), private.sign_in(text, text, text, text, text, boolean), public.gid_sign_up(text, text, text, text), public.gid_forgot_password(text) from public;
grant execute on function public.gid_sign_up(text, text, text, text), public.gid_forgot_password(text) to anon, authenticated;
notify pgrst, 'reload schema';
reset lock_timeout;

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
