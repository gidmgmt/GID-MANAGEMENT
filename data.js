/* GID Management System - DEMO
   data.js: table definitions, permissions and demo data.
   The same table list is used to generate supabase/schema.sql, so the app and the database always match. */
(function (root) {
  "use strict";

  // ---------- Tables (column: type). Every table also has id (text) and created_at. ----------
  const TABLES = {
    staff: { name: "text", title: "text", groups: "text", tags: "text", phone: "text", email: "text", telegram_chat_id: "text",
      short_name: "text", telegram_user: "text", start_date: "date", desk: "text", photo: "text", left_on: "date", staff_no: "text", name_km: "text" },
    projects: { code: "text", name: "text", client: "text", location: "text", pm_id: "text", status: "text",
      start_date: "date", end_date: "date", contract_value: "numeric", budget: "numeric", progress: "numeric", lat: "numeric", lng: "numeric", scopes: "jsonb",
      handover_date: "date", dlp_months: "int", archived_on: "date", archived_by: "text",
      removed_at: "timestamptz", removed_by: "text", removed_note: "text", package_ref: "text", eot_days: "int" },
    project_members: { project_id: "text", staff_id: "text", role: "text" },
    tasks: { project_id: "text", project_name: "text", title: "text", assignee_id: "text", due_date: "date", status: "text", priority: "text", created_by: "text" },
    daily_reports: { project_id: "text", report_date: "date", author_id: "text", weather: "text", manpower: "int",
      work_done: "text", issues: "text", photo: "text", status: "text", reviewed_by: "text", kind: "text", photos: "jsonb", entries: "jsonb",
      session: "text", plan: "text", trades: "jsonb", captions: "jsonb", ot_start: "text", ot_end: "text", safety_note: "text", submitted_at: "timestamptz",
      lat: "numeric", lng: "numeric", loc_acc: "numeric", distance_m: "numeric", loc_status: "text", loc_note: "text", late: "boolean", late_minutes: "int", edited_at: "timestamptz", edited_by: "text", design_meta: "jsonb", project_name: "text" },
    requests: { ref_no: "text", type: "text", project_id: "text", requester_id: "text", title: "text", details: "text",
      amount: "numeric", leave_days: "numeric", needed_by: "date", status: "text", step_index: "int", steps: "jsonb", history: "jsonb", items: "jsonb",
      cost_category: "text", pay_to: "text", proc_status: "text",
      photos: "jsonb", received_note: "text", received_photos: "jsonb", received_by: "text", received_at: "timestamptz", md_amount: "numeric" },
    suppliers: { name: "text", trade: "text", contact: "text", phone: "text" },
    purchase_orders: { po_no: "text", request_id: "text", project_id: "text", supplier_id: "text", description: "text",
      amount: "numeric", status: "text", delivered_note: "text", delivered_photo: "text", delivered_by: "text",
      delivered_at: "timestamptz", split_flag: "boolean", items: "jsonb", cost_category: "text", delivered_photos: "jsonb" },
    documents: { project_id: "text", doc_no: "text", title: "text", discipline: "text", doc_type: "text", revision: "int",
      status: "text", owner_id: "text", due_date: "date", notes: "text", file_url: "text", file_name: "text", progress: "numeric",
      // v66 client answer, set by the Document Controller (asked by Jack): A Approved · B Approved with comments · C Revise · D Rejected
      sent_at: "date", sent_by: "text", client_status: "text", client_date: "date", client_comment: "text", client_file: "text", client_by: "text", revise_reason: "text", transmittal_no: "text", reminded_at: "date" },
    // v66 transmittals: several drawings sent to the client at once (TR-<project>-001), with a PDF letter
    transmittals: { project_id: "text", no: "text", sent_on: "date", to_name: "text", purpose: "text", doc_ids: "jsonb", note: "text", created_by: "text",
      // v69: the letter can be edited (attention, subject, letter text, copies/remarks per drawing); Delete is soft
      attn: "text", subject: "text", body: "text", lines: "jsonb", edited_at: "timestamptz", edited_by: "text", removed_at: "timestamptz", removed_by: "text", removed_reason: "text" },
    cost_lines: { project_id: "text", category: "text", budget: "numeric", actual: "numeric" },
    claims: { project_id: "text", ipc_no: "int", period: "text", claimed: "numeric", certified: "numeric", status: "text", history: "jsonb", claim_type: "text", milestone: "text", pct: "numeric" },
    invoices: { inv_no: "text", direction: "text", project_id: "text", party: "text", source_type: "text", source_id: "text",
      amount: "numeric", due_date: "date", status: "text", paid_at: "timestamptz",
      cost_category: "text", supplier_id: "text", sub_id: "text", note: "text", created_by: "text" },
    inspections: { project_id: "text", title: "text", area: "text", discipline: "text", inspector_id: "text",
      insp_date: "date", result: "text", notes: "text", evidence: "jsonb", result_evidence: "jsonb", result_note: "text", checked_at: "timestamptz" },
    defects: { project_id: "text", location: "text", description: "text", assigned_to: "text", due_date: "date",
      status: "text", photo: "text", raised_by: "text", discipline: "text", priority: "text", evidence: "jsonb", close_evidence: "jsonb", correction: "text",
      fixed_by: "text", fixed_at: "timestamptz", closed_by: "text", closed_at: "timestamptz", verify_note: "text", inspection_id: "text" },
    safety: { project_id: "text", rec_type: "text", rec_date: "date", description: "text", severity: "text",
      reported_by: "text", status: "text", action: "text", area: "text", evidence: "jsonb", close_evidence: "jsonb", closed_by: "text", closed_at: "timestamptz", correction: "text",
      injury: "text", people_involved: "text", likelihood: "int", consequence: "int", root_cause: "text", preventive: "text", lessons: "text" },
    audit_log: { at: "timestamptz", actor_id: "text", action: "text", tbl: "text", record_id: "text", summary: "text" },
    stores: { name: "text", store_type: "text", project_id: "text", location: "text" },
    stock_items: { code: "text", name: "text", category: "text", unit: "text", min_qty: "numeric", unit_cost: "numeric" },
    stock_moves: { move_date: "date", item_id: "text", store_id: "text", to_store_id: "text", qty: "numeric", move_type: "text",
      project_id: "text", ref: "text", by_id: "text", note: "text" },
    monthly_costs: { project_id: "text", month: "text", spent: "numeric", billed: "numeric" },
    app_settings: { key: "text", value: "jsonb", updated_by: "text", updated_at: "timestamptz" },
    // Site Visit Reports (SVR): visits to a possible new job. Not part of a project until the job is won.
    site_visits: { svr_no: "text", status: "text", client: "text", contact_name: "text", contact_phone: "text", contact_telegram: "text", address: "text", city: "text",
      lat: "numeric", lng: "numeric", loc_acc: "numeric", visit_date: "date", time_from: "text", time_to: "text", visited_by: "text", lead_source: "text", work_type: "text",
      requirements: "text", budget_min: "numeric", budget_max: "numeric", timeline: "text", scopes: "jsonb", conditions: "jsonb", constraints: "jsonb",
      plot_size: "text", floors: "text", floor_height: "text", floor_area: "text", risks: "text", opportunities: "text", photos: "jsonb", captions: "jsonb",
      decision: "text", est_value: "numeric", proposed_team: "text", actions: "jsonb", quote_due: "date", quote_value: "numeric", lost_reason: "text",
      project_id: "text", author_id: "text", approved_by: "text", approved_at: "timestamptz", deck: "jsonb" },
    // Variation orders: changes to the contract. Raised → QS price → PM check → MD approves the price → sent to client → client approves → added to an IPC claim
    // v150 Site forms: RFI (question) and RFA (material, sample, method statement); v151 INS (inspection with checklist), SI (site instruction), EOT (extension of time). The paper goes out, is filled in by hand and comes back;
    // rounds = every trip of the paper: [{ n, rev, to, name, how, out_on, out_by, back_by, proof, snap, back_on, saved_by, res, answer, signer, position, cost, time, files }]
    site_forms: { form_type: "text", form_no: "text", project_id: "text", subject: "text", body: "text", discipline: "text", area: "text", ref_docs: "text", details: "jsonb", evidence: "jsonb",
      due_date: "date", status: "text", rev: "int", answer_code: "text", answer: "text", answered_by: "text", answered_on: "date", rounds: "jsonb", history: "jsonb",
      raised_by: "text", checked_by: "text", checked_at: "timestamptz", reminded_at: "date", closed_by: "text", closed_at: "timestamptz" },
    // v152 Site mobilization plan: the site facilities arranged on the project's own layout. base = {ref, w, h, name, paper} (the picture of the layout and its real size in metres), plan = the marks and the facilities,
    // rounds = every trip of the A3 paper with a copy of the plan (snap), setup = {facility id: {on, by, at, photos}} ticked on site, edit_n = counts the saves so two people never overwrite each other
    mob_plans: { plan_no: "text", project_id: "text", bid_name: "text", checker: "text", site_visit_id: "text", title: "text", base: "jsonb", plan: "jsonb", info: "jsonb", edit_n: "int", setup: "jsonb", due_date: "date", status: "text", rev: "int",
      answer_code: "text", answer: "text", rounds: "jsonb", history: "jsonb", raised_by: "text", checked_by: "text", checked_at: "timestamptz", reminded_at: "date" },
    variations: { vo_no: "text", project_id: "text", title: "text", reason: "text", asked_by: "text", asked_date: "date", time_days: "int", lines: "jsonb", markup_pct: "numeric",
      amount: "numeric", status: "text", evidence: "jsonb", client_evidence: "jsonb", client_ref: "text", claim_id: "text", raised_by: "text", history: "jsonb" },
    // Subcontractors, their contracts per project (retention is optional) and their payment certificates (QS → PM → Finance)
    subcontractors: { name: "text", trade: "text", contact: "text", phone: "text", telegram: "text", patent: "boolean", vat: "boolean", insurance_until: "date", status: "text", notes: "text" },
    sub_contracts: { sub_id: "text", project_id: "text", scope: "text", boq_section: "text", contract_value: "numeric", retention_pct: "numeric", start_date: "date", end_date: "date", status: "text",
      ratings: "jsonb", retention_released: "boolean" },
    sub_payments: { contract_id: "text", pc_no: "text", period_to: "date", claimed: "numeric", certified: "numeric", retention_amt: "numeric", status: "text", note: "text",
      evidence: "jsonb", history: "jsonb", paid_at: "timestamptz" },
    // Testing & commissioning sheets, handover pack and warranties
    tests: { test_no: "text", project_id: "text", system: "text", test_type: "text", location: "text", instrument: "text", instrument_sn: "text", calib_until: "date", limit_value: "numeric",
      rows: "jsonb", result: "text", tested_by: "text", witness: "text", test_date: "date", photos: "jsonb", defect_ids: "jsonb", note: "text" },
    handover_items: { project_id: "text", category: "text", title: "text", status: "text", due_date: "date", evidence: "jsonb", note: "text", updated_by: "text" },
    warranties: { project_id: "text", item: "text", supplier: "text", start_date: "date", end_date: "date", evidence: "jsonb", note: "text" },
    // v23: kind (action|approved|rejected|reminder|announcement|info|welcome), module, ref, project ("CODE · Name"), amount, due, Khmer title and detail (docs/NOTIFICATIONS.md); silent = bell only, no Telegram
    notifications: { to_id: "text", actor_id: "text", title: "text", body: "text", tbl: "text", record_id: "text", read: "boolean", at: "timestamptz",
      kind: "text", module: "text", ref: "text", project: "text", amount: "text", due: "text", title_km: "text", body_km: "text", silent: "boolean" },
    // v22 Schedule & Meetings: staff events (meetings, inspections, site visits, claim dates…) and Cambodia's official public holidays
    events: { no: "text", title: "text", type: "text", date: "date", start_time: "text", end_time: "text", all_day: "boolean", project_id: "text", location: "text",
      organiser_id: "text", attendees: "jsonb", notes: "text", minutes: "text", status: "text", link_module: "text", link_id: "text", created_by: "text", updated_at: "timestamptz" },
    holidays: { date: "date", name: "text", name_km: "text", year: "int" },
    // v55 report medals: one row per medal won (id = md-<staff>-<tier>-<first day of the streak>, so a medal is never given twice for one streak);
    // seen_at = when the winner saw the pop-up
    // v58 weekly progress report for the client (one per project and week, Monday to Saturday)
    // v62 designers say what they do when they have no open task ("I'm available" / "Helping on ..."), one row per person and day (id ws-<staff>-<date>)
    work_status: { staff_id: "text", date: "date", status: "text", note: "text", updated_at: "timestamptz" },
    site_assessments: { sa_no: "text", status: "text", project_name: "text", project_type: "text", house_no: "text", house_type: "text", survey_date: "date", weather: "text", surveyed_by: "text",
      lat: "numeric", lng: "numeric", site_visit_id: "text", items: "jsonb", extra: "jsonb", signoff: "jsonb", levels: "jsonb", scopes: "jsonb", author_id: "text", checked_by: "text", checked_at: "timestamptz",
      removed_at: "timestamptz", removed_by: "text", removed_reason: "text" },
    // v132 org charts for tenders: seen by QS, the Document Controller and the MD only; never linked to projects, teams, alerts or chat
    bid_charts: { chart_no: "text", name: "text", client: "text", location: "text", site_visit_id: "text", md_id: "text", pm_id: "text", team: "jsonb", layout: "jsonb", phones: "jsonb", plan: "jsonb", author_id: "text",
      updated_by: "text", updated_at: "timestamptz", removed_at: "timestamptz", removed_by: "text", removed_reason: "text" },
    weekly_reports: { project_id: "text", week_start: "date", week_no: "int", status: "text", summary: "text", works: "text", lookahead: "text", issues: "jsonb", packages: "jsonb",
      planned: "numeric", actual: "numeric", safety: "jsonb", photos: "jsonb", prepared_by: "text", prepared_at: "timestamptz", md_reviewed_by: "text", md_reviewed_at: "timestamptz", sent_at: "timestamptz",
      removed_at: "timestamptz", removed_by: "text", removed_reason: "text", slides: "jsonb" },
    medal_awards: { staff_id: "text", tier: "text", streak_start: "date", days: "int", awarded_on: "date", seen_at: "timestamptz" },
    // v93 S-curve plan from the BOQ: one row per save (id pv-<project>-<version>); the highest live version (removed_at empty) is the current plan.
    // packages = [{scope, weight, boq_sections:[...], boq_amount, plan_start, plan_end, curve:"s"|"even"}];
    // weekly = [{week_end:"YYYY-MM-DD" (a Sunday), planned:%}] worked out once at save so the planned line never moves. No approval step (Jack).
    plan_versions: { project_id: "text", version: "int", reason: "text", packages: "jsonb", weekly: "jsonb", created_by: "text", removed_at: "timestamptz" },
    // v93 weekly ticked progress: one row per project and week (id ps-<project>-<week_end>), cut-off Sunday.
    // packages = [{scope, weight, steps_done:[step keys], progress}]; history = corrections [{at, by, scope, step, from, to, reason}]
    progress_snapshots: { project_id: "text", week_end: "date", packages: "jsonb", actual: "numeric", planned: "numeric", plan_version: "int", imported: "boolean",
      entered_by: "text", entered_at: "timestamptz", updated_by: "text", updated_at: "timestamptz", history: "jsonb" },
    // v103 GID Chat (decided by Jack): rooms = one per project (that project's team, made by gid_chat_sync), 1-to-1 (direct_key "sA|sB" sorted,
    // private to the two people) and groups. Leavers (left_at) lose access. Messages are never deleted (removed_at). See supabase/update-v103.sql.
    chat_rooms: { kind: "text", project_id: "text", title: "text", direct_key: "text", created_by: "text", removed_at: "timestamptz" },
    chat_members: { room_id: "text", staff_id: "text", role: "text", joined_at: "timestamptz default now()", left_at: "timestamptz", last_read_at: "timestamptz", muted: "boolean default false" },
    // kind text|photo|file|voice|record|sticker|system (v107 sticker: body = set a/b/c + 1-8, e.g. "c3", no attachments/record); attachments [{ref,name,type,size,dur}]; record {tbl,id,label}; mentions [staff ids]
    // v126: reply_to = the id of the message that is answered (same room; checked by the database, update-v126.sql)
    chat_messages: { room_id: "text", sender_id: "text", kind: "text", body: "text", attachments: "jsonb default '[]'::jsonb", record: "jsonb", mentions: "jsonb default '[]'::jsonb",
      edited_at: "timestamptz", removed_at: "timestamptz", reply_to: "text" },
    // v107 emoji reactions: one row per message + person + emoji (unique). Toggle off = removed_at set; toggle back on = removed_at null
    // (update the old row, never insert a second one). room_id is filled by the database from the message. See supabase/update-v107.sql.
    chat_reactions: { room_id: "text", message_id: "text", staff_id: "text", emoji: "text", removed_at: "timestamptz" },
    // online dots: one row per person, id = staff_id; seen_at set by the database
    staff_presence: { staff_id: "text", seen_at: "timestamptz" },
    // v112 Web Push: one row per browser/device that allowed pop-ups. Own rows only (read); written only by rpc gid_push_subscribe /
    // gid_push_unsubscribe (removed_at = switched off). Sent by the Edge Function gid-push. See supabase/update-v112.sql.
    push_subscriptions: { staff_id: "text", endpoint: "text", p256dh: "text", auth: "text", ua: "text", last_ok_at: "timestamptz", removed_at: "timestamptz" },
    // v23 Announcements: a message from the System Admin (or backup admin) to everyone or to chosen departments / people.
    // audience = {"all":true} or {"groups":[...],"staff":[...]}; recipients = the staff ids it was sent to; never deleted (Withdrawn)
    announcements: { title: "text", message: "text", importance: "text", audience: "jsonb", recipients: "jsonb", sent_by: "text", sent_at: "timestamptz", pin_until: "date", status: "text", edited_at: "timestamptz", edited_by: "text" }
  };

  // ---------- User groups (from the 2026 org chart) ----------
  const GROUPS = {
    EXEC: "Executive", PM: "Project management", SITE: "Site team", DESIGN: "Architecture & design",
    ENG: "Engineering & technical", QS: "Quantity surveying", FIN: "Finance", ADMIN: "Administration"
  };

  // ---------- Permission matrix (levels: none, view, own, edit, approve, admin) ----------
  const PERMS = {
    requests:    { EXEC: "admin", PM: "approve", SITE: "own", DESIGN: "own", ENG: "own", QS: "admin", FIN: "approve", ADMIN: "admin" },
    people:      { EXEC: "view", PM: "view", SITE: "own", DESIGN: "own", ENG: "own", QS: "own", FIN: "own", ADMIN: "admin" },
    projects:    { EXEC: "view", PM: "admin", SITE: "edit", DESIGN: "edit", ENG: "edit", QS: "view", FIN: "view", ADMIN: "view" },
    daily:       { EXEC: "view", PM: "approve", SITE: "edit", DESIGN: "edit", ENG: "view", QS: "view", FIN: "none", ADMIN: "none" },
    docs:        { EXEC: "view", PM: "view", SITE: "view", DESIGN: "edit", ENG: "admin", QS: "view", FIN: "none", ADMIN: "none" },
    cost:        { EXEC: "approve", PM: "approve", SITE: "none", DESIGN: "none", ENG: "none", QS: "admin", FIN: "view", ADMIN: "view" },
    procurement: { EXEC: "approve", PM: "view", SITE: "own", DESIGN: "none", ENG: "none", QS: "admin", FIN: "view", ADMIN: "admin" },
    finance:     { EXEC: "approve", PM: "none", SITE: "none", DESIGN: "none", ENG: "none", QS: "view", FIN: "admin", ADMIN: "admin" },
    qaqc:        { EXEC: "view", PM: "approve", SITE: "edit", DESIGN: "view", ENG: "admin", QS: "view", FIN: "none", ADMIN: "none" },
    safety:      { EXEC: "view", PM: "approve", SITE: "edit", DESIGN: "none", ENG: "view", QS: "none", FIN: "none", ADMIN: "view" },
    vo:          { EXEC: "approve", PM: "approve", SITE: "edit", DESIGN: "view", ENG: "view", QS: "approve", FIN: "view", ADMIN: "none" },
    subs:        { EXEC: "approve", PM: "approve", SITE: "view", DESIGN: "none", ENG: "none", QS: "approve", FIN: "approve", ADMIN: "view" },
    // Site forms (v150): site, design and technical staff make them, the PM checks; the Document Controller (tag DOC) has full control, procurement (tag PROC) can make an RFA
    forms:       { EXEC: "approve", PM: "approve", SITE: "edit", DESIGN: "edit", ENG: "edit", QS: "view", FIN: "none", ADMIN: "view" },
    // Site mobilization plan (v152): site, design and technical staff draw it, the PM checks; the Document Controller (tag DOC) has full control
    mob:         { EXEC: "approve", PM: "approve", SITE: "edit", DESIGN: "edit", ENG: "edit", QS: "view", FIN: "none", ADMIN: "view" },
    handover:    { EXEC: "approve", PM: "approve", SITE: "edit", DESIGN: "edit", ENG: "edit", QS: "view", FIN: "none", ADMIN: "view" },
    svr:         { EXEC: "approve", PM: "approve", SITE: "edit", DESIGN: "edit", ENG: "edit", QS: "edit", FIN: "none", ADMIN: "view" },
    dashboard:   { EXEC: "admin", PM: "view", SITE: "none", DESIGN: "none", ENG: "none", QS: "admin", FIN: "view", ADMIN: "view" },
    stock:       { EXEC: "view", PM: "approve", SITE: "edit", DESIGN: "none", ENG: "view", QS: "view", FIN: "view", ADMIN: "admin" },
    // Schedule: everyone plans their own events; PMs manage events on their projects; MD (and HR, System Admin, backup admin by tag) manage all
    schedule:    { EXEC: "admin", PM: "edit", SITE: "own", DESIGN: "own", ENG: "own", QS: "own", FIN: "own", ADMIN: "own" }
  };


  // ---------- Cambodia official public holidays (HR and the System Admin can add or change them in Schedule → Public holidays) ----------
  // 2026: Sub-Decree 167. 2027: sub-decree of 16 Sep 2026 (22 days); lunar dates marked "to be confirmed" may move.
  const HOL_KM = {
    "International New Year Day": "ទិវាចូលឆ្នាំសកល",
    "Victory over Genocide Day": "ទិវាជ័យជម្នះលើរបបប្រល័យពូជសាសន៍",
    "International Women's Day": "ទិវាសិទ្ធិនារីអន្តរជាតិ",
    "Khmer New Year": "ពិធីបុណ្យចូលឆ្នាំខ្មែរ",
    "International Labour Day": "ទិវាពលកម្មអន្តរជាតិ",
    "International Labour Day and Visak Bochea Day": "ទិវាពលកម្មអន្តរជាតិ និងពិធីបុណ្យវិសាខបូជា",
    "Visak Bochea Day": "ពិធីបុណ្យវិសាខបូជា",
    "Royal Ploughing Ceremony": "ព្រះរាជពិធីច្រត់ព្រះនង្គ័ល",
    "King Norodom Sihamoni's Birthday": "ព្រះរាជពិធីបុណ្យចម្រើនព្រះជន្ម ព្រះករុណា ព្រះបាទ នរោត្តម សីហមុនី",
    "Queen Mother Norodom Monineath Sihanouk's Birthday": "ព្រះរាជពិធីបុណ្យចម្រើនព្រះជន្ម សម្តេចព្រះមហាក្សត្រី នរោត្តម មុនិនាថ សីហនុ",
    "Constitution Day": "ទិវារដ្ឋធម្មនុញ្ញ",
    "Pchum Ben": "ពិធីបុណ្យភ្ជុំបិណ្ឌ",
    "Commemoration Day of the late King Father Norodom Sihanouk": "ទិវាប្រារព្ធពិធីគោរពព្រះវិញ្ញាណក្ខន្ធ ព្រះករុណា ព្រះបាទសម្តេចព្រះ នរោត្តម សីហនុ ព្រះវររាជបិតា",
    "King Norodom Sihamoni's Coronation Day": "ព្រះរាជពិធីគ្រងព្រះបរមរាជសម្បត្តិ ព្រះករុណា ព្រះបាទ នរោត្តម សីហមុនី",
    "Independence Day": "ទិវាឯករាជ្យជាតិ",
    "Water Festival": "បុណ្យអុំទូក បណ្តែតប្រទីប និងសំពះព្រះខែ អកអំបុក",
    "Peace Day in Cambodia": "ទិវាសន្តិភាពនៅកម្ពុជា"
  };
  const HOL_LIST = {
    2026: [["01-01", "International New Year Day"], ["01-07", "Victory over Genocide Day"], ["03-08", "International Women's Day"],
      ["04-14", "Khmer New Year"], ["04-15", "Khmer New Year"], ["04-16", "Khmer New Year"], ["05-01", "International Labour Day and Visak Bochea Day"],
      ["05-05", "Royal Ploughing Ceremony"], ["05-14", "King Norodom Sihamoni's Birthday"], ["06-18", "Queen Mother Norodom Monineath Sihanouk's Birthday"],
      ["09-24", "Constitution Day"], ["10-10", "Pchum Ben"], ["10-11", "Pchum Ben"], ["10-12", "Pchum Ben"], ["10-15", "Commemoration Day of the late King Father Norodom Sihanouk"],
      ["10-29", "King Norodom Sihamoni's Coronation Day"], ["11-09", "Independence Day"], ["11-23", "Water Festival"], ["11-24", "Water Festival"], ["11-25", "Water Festival"],
      ["12-29", "Peace Day in Cambodia"]],
    2027: [["01-01", "International New Year Day"], ["01-07", "Victory over Genocide Day"], ["03-08", "International Women's Day"],
      ["04-14", "Khmer New Year"], ["04-15", "Khmer New Year"], ["04-16", "Khmer New Year"], ["05-01", "International Labour Day"],
      ["05-14", "King Norodom Sihamoni's Birthday"], ["05-20", "Visak Bochea Day", 1], ["05-24", "Royal Ploughing Ceremony", 1], ["06-18", "Queen Mother Norodom Monineath Sihanouk's Birthday"],
      ["09-24", "Constitution Day"], ["09-29", "Pchum Ben", 1], ["09-30", "Pchum Ben", 1], ["10-01", "Pchum Ben", 1], ["10-15", "Commemoration Day of the late King Father Norodom Sihanouk"],
      ["10-29", "King Norodom Sihamoni's Coronation Day"], ["11-09", "Independence Day"], ["11-12", "Water Festival", 1], ["11-13", "Water Festival", 1], ["11-14", "Water Festival", 1],
      ["12-29", "Peace Day in Cambodia"]]
  };
  const HOLIDAYS = [];
  Object.keys(HOL_LIST).forEach((y) => HOL_LIST[y].forEach(([md, name, tbc]) => HOLIDAYS.push({ id: "hol-" + y + "-" + md, date: y + "-" + md,
    name: name + (tbc ? " (to be confirmed)" : ""), name_km: HOL_KM[name] + (tbc ? " (រង់ចាំបញ្ជាក់)" : ""), year: Number(y) })));

  const APPROVAL_LIMIT = 500; // USD per order: at or above this, the MD must also approve

  // ---------- Demo data ----------
  const day = 86400000;
  const iso = (d) => new Date(d).toLocaleDateString("en-CA");
  const ago = (n) => iso(Date.now() - n * day);
  const ahead = (n) => iso(Date.now() + n * day);
  const ts = (n) => new Date(Date.now() - n * day).toISOString();

  const STAFF_NAME_KM = {"s01": "ផាន វិបុល", "s31": "សុវ៉ាត សុផារិទ្ធិ", "s03": "គុំ សុភា", "s10": "ឃន ប៊ុនថាន់", "s35": "តាំង ស៊ីវហ្គេក", "s36": "ស៊ូ សោភា", "s18": "ស៊ាន ពិសាល", "s43": "លឹម ផល្លា", "s05": "ឈុន ឆៃពិសិដ្ឋ", "s33": "ហង្ស សុខបញ្ញា", "s19": "បញ្ញា សក្តិវីតា", "s39": "ប្រាក់ វុទ្ធី", "s21": "អ៊ុង រុស្សី", "s20": "សេង អៈមៈតៈ", "s40": "បូ ប៊ុនហេង", "s11": "ចំរើន វឌ្ឍនៈ", "s12": "គឹម កែវពេជមនិត", "s09": "ចេវ ថុណា", "s14": "មាស ឧត្ដម", "s30": "គ្រី ម៉េងឡុង", "s23": "ឈឿន សុភាព", "s07": "សែ សុទ្ធសុថាវណ្ណ", "s08": "គំ សុវណ្ណ", "s32": "រឿន រ៉ាដា", "s06": "អេង សុភា", "s16": "វ៉ាយ ថុនា", "s38": "ផន ហ្គេកសៀង", "s28": "ចាន់ណា គឹមទី", "s17": "បឿន សម្រស់", "s24": "ម៉ុន បុប្ផាវត្តី", "s13": "យឹម ចំរើន", "s15": "យិន សុធារៈ", "s34": "ចាន់ ស្រីពៅ", "s04": "ឃី សុខឃីម", "s29": "គន្ធោ សុជីវោរ", "s02": "សួស ពិសិដ្ឋ", "s44": "ឈន់ ឈួរ", "s45": "ណា បញ្ញាពេជ្រ", "s26": "ហេង ឆាយរ៉ុង", "s27": "គង់ ស្រីឡែន", "s42": "ផាន ជិន", "s41": "ប៉ុស ដានិត"};
  function seed() {
    // demo phone numbers only (012 555 xxx); HR replaces them with the real numbers
    const DESK = { EXEC: "the Managing Director's office", PM: "the Project Management area at the head office", SITE: "the site office", DESIGN: "the Design studio at the head office", ENG: "the Engineering area at the head office", QS: "the QS area at the head office", FIN: "the Finance room at the head office", ADMIN: "the Admin desk at the head office" };
    // v52: Khmer names from HR's staff list (Dec 2026); shown when the app is in Khmer
    const NAME_KM = STAFF_NAME_KM;
    const S = (id, name, title, groups, tags) => ({ id, name, title, groups, tags: tags || "", phone: "012 555 " + String(100 + Number(id.slice(1))).padStart(3, "0"), email: "",
      desk: DESK[String(groups).split(",")[0]] || "", start_date: "2024-0" + (1 + Number(id.slice(1)) % 9) + "-01", staff_no: "GID-" + id.slice(1).padStart(3, "0"), name_km: NAME_KM[id] || "" });
    const staff = [
      S("s01", "Phan Vibol", "Managing Director", "EXEC", "MD,SYSADMIN"),
      S("s02", "Suos Piseth", "Senior Project Manager", "PM"),
      S("s03", "Kum Sophea", "Project Manager", "PM"),
      S("s04", "Khy Sokhim", "Project Manager", "PM"),
      S("s05", "Chhun Chhaypiseth", "Project Manager", "PM"),
      S("s06", "Eng Sophea", "Senior Site Engineer", "SITE", ""),
      S("s07", "Se Sothsothavan", "Senior Site Engineer", "SITE"),
      S("s08", "Kum Sovann", "Senior Site Engineer", "SITE"),
      S("s09", "Chev Thona", "Senior Site Engineer", "SITE"),
      S("s10", "Khaun Bunthann", "Senior Site Engineer", "SITE"),
      S("s11", "Chomroeun Vatanak", "Site Engineer", "SITE"),
      S("s12", "Kim Keo Pich Monith", "Site Engineer", "SITE"),
      S("s13", "Yim Chamroen", "Site Engineer", "SITE"),
      S("s14", "Meas Oukdom", "Site Engineer", "SITE"),
      S("s15", "Yin Sothearak", "Site Engineer", "SITE"),
      S("s16", "Vay Thona", "Site Engineer", "SITE"),
      S("s17", "Boeurn Samros", "Site Engineer", "SITE"),
      S("s18", "Sean Pisal", "Senior Architect", "DESIGN", "HEAD"),
      S("s19", "Panha Sakvita", "Senior Architect", "DESIGN"),
      S("s20", "Seng Amatak", "Architect", "DESIGN"),
      S("s21", "Oung Russy", "Designer", "DESIGN"),
      S("s22", "Mach Sophanith", "Designer", "DESIGN"),
      S("s23", "Chhoeurn Sopheap", "Architect Designer", "DESIGN"),
      S("s24", "Mon Bophavatey", "Designer", "DESIGN"),
      Object.assign(S("s25", "Tep Remy", "Designer", "DESIGN"), { left_on: "2026-12-01" }),
      S("s26", "Heng Chhairong", "Designer", "DESIGN"),
      S("s27", "Kong Srey Len", "Designer", "DESIGN"),
      S("s28", "Koemty Channa", "Structural Engineer", "ENG"),
      S("s29", "Konthosochivo", "MEP Inspector", "ENG", "QAQC"),
      S("s30", "Kry Meng Long", "Document Engineer", "ENG", "DOC,BACKUPADMIN"),
      S("s31", "Savath Sopharith", "Senior Quantity Surveyor", "QS", "HEAD,GOLD"),
      S("s32", "Roeurn Rada", "IPC Claim", "QS", "QAQC"),
      S("s33", "Hang Sokpanha", "Quantity Surveyor", "QS", "SYSADMIN,GOLD"),
      S("s34", "Chan Sreypeov", "Finance Manager", "FIN", "HEAD,FINMGR"),
      S("s35", "Taing Sivgech", "Administration", "FIN,ADMIN", "HR,GOLD"),
      S("s36", "Sou Sorphea", "Accountant", "FIN"),
      Object.assign(S("s37", "Moeng Sopheakneath", "Ass. Accountant", "FIN"), { left_on: "2026-12-01" }),
      S("s38", "Phorn Gekseang", "Book Keeping Officer", "FIN"),
      S("s39", "Prak Vuthy", "Procurement", "ADMIN", "PROC"),
      S("s40", "Bo Bunheng", "Ass. Admin | Delivery", "ADMIN"),
      // joined in the 2026 company profile
      S("s41", "Pos Danith", "Ass. Accountant", "FIN"),
      S("s42", "Phan Chin", "Ass. Procurement", "ADMIN"),
      S("s43", "Lim Phala", "Cleaner", ""),
      S("s44", "Chhon Chhor", "Structural Design", "ENG"),
      S("s45", "Na Panhapich", "Internship Site Engineer", "SITE")
    ];

    const projects = [
      { id: "p1", code: "DEMO-101", name: "Riverside Office Fit-out", client: "Demo Client A", location: "Phnom Penh",
        pm_id: "s03", status: "Active", start_date: ago(120), end_date: ahead(90), contract_value: 420000, budget: 360000, progress: 45, lat: 11.556, lng: 104.928,
        scopes: [{ scope: "Architecture", weight: 40, progress: 58 }, { scope: "Electrical", weight: 25, progress: 44 }, { scope: "Plumbing", weight: 10, progress: 30 }, { scope: "MVAC", weight: 10, progress: 40 }, { scope: "ELV", weight: 15, progress: 24 }] },
      { id: "p2", code: "DEMO-102", name: "Hotel MEP Upgrade", client: "Demo Client B", location: "Phnom Penh",
        pm_id: "s04", status: "Active", start_date: ago(80), end_date: ahead(160), contract_value: 680000, budget: 590000, progress: 30, lat: 11.575, lng: 104.895,
        scopes: [{ scope: "Electrical", weight: 40, progress: 35 }, { scope: "Plumbing", weight: 20, progress: 30 }, { scope: "HVAC", weight: 25, progress: 28 }, { scope: "ELV", weight: 15, progress: 20 }] },
      { id: "p3", code: "DEMO-103", name: "Bank Branch Renovation", client: "Demo Client C", location: "Siem Reap",
        pm_id: "s05", status: "Active", start_date: ago(150), end_date: ahead(40), contract_value: 250000, budget: 215000, progress: 70, lat: 13.363, lng: 103.856,
        scopes: [{ scope: "Structure", weight: 15, progress: 100 }, { scope: "Architecture", weight: 35, progress: 72 }, { scope: "Landscape", weight: 5, progress: 20 }, { scope: "Electrical", weight: 15, progress: 70 }, { scope: "Plumbing", weight: 10, progress: 75 }, { scope: "MVAC", weight: 5, progress: 60 }, { scope: "HVAC", weight: 10, progress: 55 }, { scope: "ELV", weight: 5, progress: 50 }] },
      { id: "p4", code: "DEMO-104", name: "Resort MEP Works", client: "Demo Client D", location: "Sihanoukville",
        pm_id: "s03", status: "Active", start_date: ago(40), end_date: ahead(240), contract_value: 540000, budget: 470000, progress: 14, lat: 10.627, lng: 103.522,
        scopes: [{ scope: "Electrical", weight: 35, progress: 18 }, { scope: "Plumbing", weight: 20, progress: 15 }, { scope: "MVAC", weight: 10, progress: 10 }, { scope: "HVAC", weight: 25, progress: 12 }, { scope: "ELV", weight: 10, progress: 10 }] },
      { id: "p5", code: "DEMO-105", name: "Warehouse ELV Installation", client: "Demo Client E", location: "Battambang",
        pm_id: "s04", status: "Active", start_date: ago(100), end_date: ahead(30), contract_value: 160000, budget: 138000, progress: 55, lat: 13.095, lng: 103.202,
        scopes: [{ scope: "ELV", weight: 100, progress: 55 }] }
    ];

    let m = 0;
    const M = (project_id, staff_id, role) => ({ id: "m" + (++m), project_id, staff_id, role });
    const project_members = [
      M("p1", "s30", "Document Engineer"), M("p2", "s29", "MEP Inspector"), M("p3", "s28", "Structural Engineer"),
      M("p1", "s07", "Senior Site Engineer"), M("p1", "s11", "Site Engineer"), M("p1", "s12", "Site Engineer"), M("p1", "s13", "Site Engineer"),
      M("p2", "s08", "Senior Site Engineer"), M("p2", "s09", "Senior Site Engineer"), M("p2", "s14", "Site Engineer"), M("p2", "s15", "Site Engineer"),
      M("p3", "s10", "Senior Site Engineer"), M("p3", "s16", "Site Engineer"), M("p3", "s17", "Site Engineer"),
      M("p4", "s13", "Site Engineer"), M("p5", "s15", "Site Engineer"), M("p3", "s06", "Senior Site Engineer"), M("p5", "s06", "Senior Site Engineer"),
      M("p1", "s20", "Designer"), M("p1", "s22", "Designer"), M("p1", "s26", "Intern"), M("p2", "s21", "Designer"), M("p2", "s24", "Designer"),
      M("p2", "s27", "Designer"), M("p3", "s23", "Designer"), M("p4", "s26", "Designer"), M("p5", "s21", "Designer")
    ];

    let t = 0;
    const T = (project_id, title, assignee_id, due, status, priority) =>
      ({ id: "t" + (++t), project_id, title, assignee_id, due_date: due, status, priority, created_by: "s02" });
    const tasks = [
      T("p1", "Ceiling grid level 3 complete", "s11", ahead(5), "In progress", "High"),
      T("p1", "Submit shop drawing for reception counter", "s20", ahead(3), "To do", "Normal"),
      T("p1", "Fire alarm loop test", "s12", ago(2), "To do", "High"),
      T("p2", "Chiller replacement method statement", "s29", ahead(7), "In progress", "High"),
      T("p2", "Riser cable tray installation", "s14", ahead(10), "To do", "Normal"),
      T("p2", "Update MS Project schedule", "s04", ahead(1), "To do", "Normal"),
      T("p3", "Snag walk with client", "s10", ahead(2), "To do", "High"),
      T("p3", "As-built drawings for electrical", "s30", ahead(14), "In progress", "Normal"),
      T("p3", "Signage installation", "s16", ago(5), "Done", "Normal")
    ];

    // Sample site photos (drawn, not real photographs) so the demo has pictures to show
    const photo = (label, v) => {
      const sky = ["#a9cbe8", "#c4dbee", "#f3cfa6", "#b9d6c9"][v % 4], wall = ["#d9d4cb", "#cfd8dc", "#e3d9c6", "#d7d2e0"][v % 4];
      const cols = Array.from({ length: 6 }, (_, i) => `<rect x="${120 + i * 70}" y="${150 - (v % 3) * 20}" width="10" height="${210 + (v % 3) * 20}" fill="#8d8a84"/>`).join("");
      const floors = Array.from({ length: 4 }, (_, i) => `<rect x="110" y="${170 + i * 55 - (v % 3) * 20}" width="370" height="8" fill="#9b968e"/>`).join("");
      const scaf = Array.from({ length: 8 }, (_, i) => `<line x1="${490 + (i % 2) * 30}" y1="${160 + i * 26}" x2="${520 - (i % 2) * 30}" y2="${186 + i * 26}" stroke="#e08a2c" stroke-width="3"/>`).join("");
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky}"/><stop offset="1" stop-color="#eef3f6"/></linearGradient></defs><rect width="640" height="420" fill="url(#g)"/><rect y="360" width="640" height="60" fill="#b59f86"/><rect x="100" y="${140 - (v % 3) * 20}" width="390" height="${225 + (v % 3) * 20}" fill="${wall}"/>${floors}${cols}<rect x="488" y="150" width="4" height="215" fill="#e08a2c"/><rect x="518" y="150" width="4" height="215" fill="#e08a2c"/>${scaf}<line x1="60" y1="365" x2="60" y2="40" stroke="#f2b01e" stroke-width="8"/><line x1="40" y1="48" x2="330" y2="48" stroke="#f2b01e" stroke-width="8"/><line x1="${200 + v * 20}" y1="48" x2="${200 + v * 20}" y2="130" stroke="#555" stroke-width="2"/><rect x="${185 + v * 20}" y="130" width="30" height="16" fill="#666"/><rect x="0" y="380" width="640" height="40" fill="rgba(0,0,0,.45)"/><text x="16" y="406" font-family="Arial" font-size="17" fill="#fff">Sample photo · ${label}</text></svg>`;
      return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    };

    let d = 0;
    const at = (n, hm) => { const x = new Date(Date.now() - n * day); const [h, mi] = hm.split(":"); x.setHours(+h, +mi, 0, 0); return x.toISOString(); };
    const D = (project_id, n, author_id, weather, manpower, work_done, issues, status, photos, extra) => {
      const ph = photos || [];
      return Object.assign({ id: "d" + (++d), kind: "Site", session: "End of day", project_id, report_date: ago(n), author_id, weather, manpower, work_done, issues, photo: "",
        photos: ph.map((x) => x[0]), captions: ph.map((x) => x[1]), entries: [], status, reviewed_by: status === "Reviewed" ? "s06" : "", plan: "", trades: [], ot_start: "", ot_end: "", safety_note: "",
        submitted_at: at(n, "17:05"), loc_status: "On site", distance_m: 18 + (d * 37) % 140, loc_note: "", late: false, late_minutes: 0 }, extra || {});
    };
    const P = (label, v, cap) => [photo(label, v), cap];
    const DS = (n, author_id, entries, note) =>
      ({ id: "d" + (++d), kind: "Design", project_id: "", report_date: ago(n), author_id, weather: "", manpower: 0, work_done: note || "", issues: "", photo: "", photos: [], entries, status: n === 0 ? "Submitted" : "Reviewed", reviewed_by: n === 0 ? "" : "s18" });
    const E = (ref_type, ref_id, label, project_id, hours, progress, note) => ({ ref_type, ref_id, label, project_id, hours, progress, note: note || "" });
    const daily_reports = [
      D("p1", 0, "s11", "Sunny", 24, "Toolbox talk done. Teams on ceiling grid L3 and east wing partitions.", "", "Reviewed", [P("DEMO-101 Morning start L3", 1, "Level 3 at start of work")],
        { session: "Morning", plan: "Ceiling grid level 3 grid lines A-D; start east wing boarding; fire alarm cable L3 corridor.", safety_note: "Toolbox talk 07:30: working at height on scaffold towers, 24 attended.",
          trades: [{ trade: "GID site staff", workers: 3 }, { trade: "Drywall and ceiling (sub.)", workers: 11 }, { trade: "Electrical (sub.)", workers: 7 }, { trade: "Fire alarm (sub.)", workers: 3 }], submitted_at: at(0, "07:42") }),
      D("p1", 0, "s11", "Sunny", 26, "Level 3 ceiling grid: grid lines A-D complete, about 75% of the floor.\nEast wing partition boarding started: 14 of 40 boards fixed.\nFire alarm cable pulling on L3 corridor completed.", "Gypsum board running short for the east wing: 120 more sheets needed by Wednesday.", "Submitted", [P("DEMO-101 Level 3 ceiling grid", 0, "Level 3 ceiling grid"), P("DEMO-101 East wing partitions", 1, "East wing partitions"), P("DEMO-101 Cable pulling", 2, "Fire alarm cable pulling, corridor L3")],
        { plan: "Finish ceiling grid D-F; east wing boarding second side; fire alarm device bases L3.", trades: [{ trade: "GID site staff", workers: 3 }, { trade: "Drywall and ceiling (sub.)", workers: 12 }, { trade: "Electrical (sub.)", workers: 8 }, { trade: "Fire alarm (sub.)", workers: 3 }] }),
      D("p1", 1, "s11", "Sunny", 24, "Level 3 ceiling grid 60% done. Partition boarding east wing.", "Gypsum board delivery late by 1 day.", "Reviewed", [P("DEMO-101 Ceiling grid", 3, "Ceiling grid")]),
      D("p1", 1, "s12", "Sunny", 6, "Fire alarm cable pulling level 3.", "", "Reviewed", []),
      D("p1", 3, "s12", "Rain (afternoon)", 18, "Cable pulling level 3.", "Work stopped 2 hours due to rain.", "Reviewed", []),
      D("p2", 0, "s14", "Cloudy", 33, "Chiller plinth concrete poured. Riser tray floors 6-7.", "Waiting for RFI-007 answer on plinth size.", "Submitted", [P("DEMO-102 Chiller plinth", 2, "Chiller plinth"), P("DEMO-102 Riser tray", 1, "Riser tray")]),
      D("p2", 1, "s14", "Cloudy", 31, "Chiller plinth formwork. Riser tray brackets floors 4-6.", "Need RFI answer on chiller plinth size.", "Reviewed", [P("DEMO-102 Plinth formwork", 0, "Plinth formwork")]),
      D("p2", 1, "s14", "Cloudy", 9, "Riser tray floors 6-7 completed to catch up with programme.", "", "Reviewed", [P("DEMO-102 Overtime riser", 3, "Riser tray floor 7 under work lights")],
        { session: "Overtime", ot_start: "17:30", ot_end: "21:00", plan: "Catch up riser tray before chiller delivery.", trades: [{ trade: "Electrical (sub.)", workers: 8 }, { trade: "GID site staff", workers: 1 }], submitted_at: at(1, "21:10") }),
      D("p2", 2, "s15", "Sunny", 29, "Riser tray brackets floors 2-4.", "", "Reviewed", []),
      D("p3", 0, "s16", "Sunny", 10, "Snag fixing banking hall. Paint touch-ups at columns.", "", "Submitted", [P("DEMO-103 Banking hall", 3, "Banking hall"), P("DEMO-103 Paint touch-up", 2, "Paint touch-up"), P("DEMO-103 ATM lobby", 1, "ATM lobby"), P("DEMO-103 Signage", 0, "Signage")]),
      D("p3", 1, "s16", "Sunny", 12, "Final painting banking hall. Signage fixed.", "", "Reviewed", []),
      D("p3", 2, "s17", "Sunny", 14, "Painting banking hall, ATM lobby lighting.", "", "Reviewed", [], { loc_status: "Away from site", distance_m: 1450, loc_note: "Wrote the report at the office after the site visit" }),
      D("p4", 0, "s13", "Sunny", 15, "", "", "Submitted", [], { session: "Morning", plan: "Plant room sleeves; start chilled water riser brackets.", trades: [{ trade: "GID site staff", workers: 2 }, { trade: "Mechanical (sub.)", workers: 13 }],
        submitted_at: at(0, "09:24"), late: true, late_minutes: 24 }),
      D("p4", 3, "s13", "Sunny", 14, "", "", "Reviewed", [], { session: "Morning", plan: "Setting out plant room.", submitted_at: at(3, "09:12"), late: true, late_minutes: 12 }),
      D("p4", 1, "s13", "Rain (morning)", 15, "Setting out plant room. Sleeves for chilled water pipes.", "Rain delayed start by 2 hours.", "Reviewed", [P("DEMO-104 Plant room setting out", 1, "Plant room setting out")]),
      D("p5", 0, "s15", "Sunny", 8, "CCTV cabling zone B. Access control door 3 and 4.", "", "Submitted", [P("DEMO-105 CCTV cabling", 0, "CCTV cabling")]),
      DS(0, "s20", [E("doc", "doc2", "A-101 rev 2 Level 3 floor plan (markups)", "p1", 3, 100), E("task", "t2", "Shop drawing for reception counter", "p1", 4, 60)], "Client markups on A-101 picked up."),
      DS(0, "s22", [E("doc", "doc3", "A-205 Reception counter details", "p1", 6, 80, "Waiting for review")], ""),
      DS(0, "s24", [E("doc", "doc5", "M-110 Chiller plant layout", "p2", 7, 45)], "Coordinating plinth size with structure."),
      DS(1, "s20", [E("task", "t2", "Shop drawing for reception counter", "p1", 7, 40)], ""),
      DS(1, "s23", [E("doc", "doc9", "SUB-012 Paint colour samples (as-built list)", "p3", 4, 100), E("other", "", "Office: material board update", "", 3, 0)], "")
    ];

    const H = (n, by, action, note) => ({ at: ts(n), by, action, note: note || "" });
    const requests = [
      { id: "r1", ref_no: "REQ-0001", type: "Material", project_id: "p1", requester_id: "s11", title: "Gypsum board 12mm x 120 sheets",
        details: "For level 3 partitions.", amount: 980, leave_days: 0, needed_by: ahead(4), status: "Pending", step_index: 1,
        steps: [{ role: "PM", label: "Project Manager approves" }, { role: "QS", label: "QS checks budget" }, { role: "MD", label: "MD approves (USD 500 or more)" }, { role: "PROC", label: "Procurement issues PO" }],
        history: [H(1, "s11", "Submitted"), H(0.8, "s03", "Approved", "Needed this week")] },
      { id: "r2", ref_no: "REQ-0002", type: "Material", project_id: "p2", requester_id: "s14", title: "Cable tray 300mm x 40 lengths",
        details: "Riser floors 6-9.", amount: 420, leave_days: 0, needed_by: ahead(6), status: "Pending", step_index: 0,
        steps: [{ role: "PM", label: "Project Manager approves" }, { role: "QS", label: "QS checks budget" }, { role: "PROC", label: "Procurement issues PO" }],
        history: [H(0.3, "s14", "Submitted")] },
      { id: "r3", ref_no: "REQ-0003", type: "Payment", project_id: "p3", requester_id: "s05", title: "Painting subcontractor progress payment 2",
        details: "Banking hall and ATM lobby.", amount: 3200, leave_days: 0, needed_by: ahead(3), status: "Pending", step_index: 2,
        steps: [{ role: "PM", label: "Project Manager approves" }, { role: "QS", label: "QS checks budget" }, { role: "MD", label: "MD approves (USD 500 or more)" }, { role: "FIN", label: "Finance pays" }],
        history: [H(3, "s05", "Submitted"), H(2.9, "s01", "Approved", "Requester is the PM, so the MD approved"), H(2, "s31", "Approved", "Within budget")] },
      { id: "r4", ref_no: "REQ-0004", type: "Leave", project_id: "", requester_id: "s21", title: "Annual leave 2 days",
        details: "Family event.", amount: 0, leave_days: 2, needed_by: ahead(9), status: "Pending", step_index: 0,
        steps: [{ role: "HEAD", label: "Line manager approves" }, { role: "HR", label: "HR records" }],
        history: [H(0.5, "s21", "Submitted")] },
      { id: "r5", ref_no: "REQ-0005", type: "Petty cash", project_id: "p1", requester_id: "s07", title: "Site consumables (tape, blades, gloves)",
        details: "", amount: 85, leave_days: 0, needed_by: ahead(1), status: "Approved", step_index: 2,
        steps: [{ role: "PM", label: "Project Manager approves" }, { role: "FIN", label: "Finance pays" }],
        history: [H(6, "s07", "Submitted"), H(5.8, "s03", "Approved"), H(5, "s36", "Approved", "Paid in cash")] },
      { id: "r6", ref_no: "REQ-0006", type: "Material", project_id: "p3", requester_id: "s16", title: "LED downlights x 30",
        details: "ATM lobby.", amount: 360, leave_days: 0, needed_by: ago(5), status: "Approved", step_index: 3,
        steps: [{ role: "PM", label: "Project Manager approves" }, { role: "QS", label: "QS checks budget" }, { role: "PROC", label: "Procurement issues PO" }],
        history: [H(12, "s16", "Submitted"), H(11.5, "s05", "Approved"), H(11, "s32", "Approved"), H(10, "s39", "Approved", "PO-0001 issued")] },
      { id: "r7", ref_no: "REQ-0007", type: "Overtime", project_id: "p2", requester_id: "s15", title: "Overtime Saturday 4 hours",
        details: "Riser tray catch-up.", amount: 0, leave_days: 0, needed_by: ahead(2), status: "Rejected", step_index: 0,
        steps: [{ role: "LINE", label: "Line manager approves (MD and HR informed)" }],
        history: [H(2, "s15", "Submitted"), H(1.5, "s04", "Rejected", "Not needed, tray delivery moved")] }
    ];

    const suppliers = [
      { id: "v1", name: "Demo Building Materials Co.", trade: "Drywall and ceiling", contact: "Sales desk", phone: "" },
      { id: "v2", name: "Demo Electrical Supply", trade: "Cable, tray, lighting", contact: "Sales desk", phone: "" },
      { id: "v3", name: "Demo HVAC Trading", trade: "Chillers, ducting", contact: "Sales desk", phone: "" },
      { id: "v4", name: "Demo Paint House", trade: "Paint and coatings", contact: "Sales desk", phone: "" },
      { id: "v5", name: "Demo Plumbing Parts", trade: "Pipes and fittings", contact: "Sales desk", phone: "" }
    ];

    const purchase_orders = [
      { id: "po1", po_no: "PO-0001", request_id: "r6", project_id: "p3", supplier_id: "v2", description: "LED downlights x 30", amount: 345,
        status: "Delivered", delivered_note: "All 30 received, 1 box dented but OK.", delivered_photo: "", delivered_by: "s16", delivered_at: ts(7), split_flag: false },
      { id: "po2", po_no: "PO-0002", request_id: "", project_id: "p1", supplier_id: "v1", description: "Ceiling grid main tee x 400", amount: 1450,
        status: "Ordered", delivered_note: "", delivered_photo: "", delivered_by: "", delivered_at: null, split_flag: false },
      { id: "po3", po_no: "PO-0003", request_id: "", project_id: "p2", supplier_id: "v3", description: "Flexible duct and clamps", amount: 470,
        status: "Paid", delivered_note: "Received complete.", delivered_photo: "", delivered_by: "s09", delivered_at: ts(20), split_flag: false }
    ];

    let doc = 0;
    const DOC = (project_id, doc_no, title, discipline, doc_type, revision, status, owner_id, due) =>
      ({ id: "doc" + (++doc), project_id, doc_no, title, discipline, doc_type, revision, status, owner_id, due_date: due, notes: "", file_url: "", file_name: "",
        progress: status === "Draft" ? 40 : status === "In review" ? 80 : 100 });
    const documents = [
      DOC("p1", "A-101", "Level 3 floor plan", "Architecture", "Drawing", 1, "Superseded", "s20", ago(30)),
      DOC("p1", "A-101", "Level 3 floor plan", "Architecture", "Drawing", 2, "Issued", "s20", ago(10)),
      DOC("p1", "A-205", "Reception counter details", "Interior", "Drawing", 0, "In review", "s22", ahead(3)),
      DOC("p1", "E-301", "Level 3 lighting layout", "Electrical", "Drawing", 1, "Issued", "s29", ago(12)),
      DOC("p2", "M-110", "Chiller plant layout", "Mechanical", "Drawing", 0, "Draft", "s24", ahead(6)),
      DOC("p2", "RFI-007", "Chiller plinth dimensions", "Mechanical", "RFI", 0, "In review", "s30", ahead(2)),
      DOC("p2", "S-020", "Chiller plinth reinforcement", "Structure", "Drawing", 0, "Approved", "s28", ago(1)),
      DOC("p3", "E-401", "As-built electrical", "Electrical", "Drawing", 0, "Draft", "s30", ahead(14)),
      DOC("p3", "SUB-012", "Paint colour samples", "Interior", "Submittal", 0, "Issued", "s23", ago(25))
    ];
    // v66 sample client answers (A–D) and upload dates, so the register, history and design quality have something to show
    Object.assign(documents[0], { sent_at: ago(28), sent_by: "s30", client_status: "C", client_date: ago(25), client_comment: "Move the meeting room door 600 mm east", client_by: "s30", revise_reason: "Client change" });
    Object.assign(documents[1], { sent_at: ago(9), sent_by: "s30", client_status: "A", client_date: ago(6), client_comment: "", client_by: "s30" });
    Object.assign(documents[3], { sent_at: ago(9), sent_by: "s30" });
    Object.assign(documents[8], { sent_at: ago(20), sent_by: "s30", client_status: "B", client_date: ago(17), client_comment: "Use colour sample 2 for the lobby", client_by: "s30" });

    let c = 0;
    const CL = (project_id, category, budget, actual) => ({ id: "c" + (++c), project_id, category, budget, actual });
    const cost_lines = [
      CL("p1", "Drywall and ceiling", 95000, 51000), CL("p1", "Electrical", 82000, 30500), CL("p1", "Fire protection", 40000, 12000),
      CL("p1", "Finishes", 88000, 22000), CL("p1", "Labour and preliminaries", 55000, 31000),
      CL("p2", "Chillers and HVAC", 310000, 70000), CL("p2", "Electrical", 150000, 52000), CL("p2", "Plumbing", 70000, 21000),
      CL("p2", "Labour and preliminaries", 60000, 24000),
      CL("p3", "Civil and finishes", 90000, 79000), CL("p3", "Electrical", 60000, 51000), CL("p3", "Security and ELV", 35000, 28000),
      CL("p3", "Labour and preliminaries", 30000, 24500),
      CL("p4", "Chillers and HVAC", 220000, 28000), CL("p4", "Electrical", 150000, 21000), CL("p4", "Plumbing", 60000, 6500), CL("p4", "Labour and preliminaries", 40000, 9000),
      CL("p5", "Security and ELV", 70000, 41000), CL("p5", "Electrical", 45000, 26000), CL("p5", "Labour and preliminaries", 23000, 12500)
    ];

    // Monthly cost snapshots (entered by QS each month) for the line chart
    const monthly_costs = [];
    const monthKey = (back) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - back); return d.toLocaleDateString("en-CA").slice(0, 7); };
    projects.forEach((p, pi) => {
      const total = cost_lines.filter((c) => c.project_id === p.id).reduce((a, c) => a + c.actual, 0);
      const started = Math.max(1, Math.min(11, Math.ceil((Date.now() - new Date(p.start_date)) / (30 * day))));
      const weights = Array.from({ length: started }, (_, i) => 0.7 + ((i * 7 + pi * 3) % 5) * 0.15);
      const wsum = weights.reduce((a, b) => a + b, 0);
      weights.forEach((w, i) => {
        const back = started - 1 - i;
        const spent = Math.round((total * w) / wsum / 100) * 100;
        const billed = i % 2 === 1 ? Math.round((spent * 2.3) / 100) * 100 : 0;
        monthly_costs.push({ id: "mc" + p.id + "-" + back, project_id: p.id, month: monthKey(back), spent, billed });
      });
    });

    // Stock: stores, items and movements (stock level = sum of movements)
    const stores = [
      { id: "st1", name: "Main store, Phnom Penh", store_type: "Main", project_id: "", location: "Phnom Penh" },
      { id: "st2", name: "Site store DEMO-101", store_type: "Site", project_id: "p1", location: "Phnom Penh" },
      { id: "st3", name: "Site store DEMO-102", store_type: "Site", project_id: "p2", location: "Phnom Penh" },
      { id: "st4", name: "Site store DEMO-103", store_type: "Site", project_id: "p3", location: "Siem Reap" }
    ];
    const I = (id, code, name, category, unit, min_qty, unit_cost) => ({ id, code, name, category, unit, min_qty, unit_cost });
    const stock_items = [
      I("k1", "CW-025", "THHN wire 2.5 mm²", "Cable and wire", "roll", 20, 38), I("k2", "CW-060", "Earth cable 6 mm²", "Cable and wire", "roll", 10, 85),
      I("k3", "CW-CAT6", "CAT6 network cable", "Cable and wire", "box", 8, 120), I("k4", "CW-TRY3", "Cable tray 300 mm", "Cable and wire", "length", 20, 22),
      I("k5", "PF-PPR25", "PPR elbow 25 mm", "Pipes and fittings", "pc", 100, 0.8), I("k6", "PF-PVC110", "PVC pipe 110 mm", "Pipes and fittings", "length", 25, 14),
      I("k7", "DC-GB12", "Gypsum board 12 mm", "Drywall and ceiling", "sheet", 150, 7.5), I("k8", "DC-MT", "Ceiling main tee", "Drywall and ceiling", "pc", 300, 3.6),
      I("k9", "DC-CT6", "Cross tee 600", "Drywall and ceiling", "pc", 300, 1.4), I("k10", "DC-SCR25", "Drywall screws 25 mm", "Drywall and ceiling", "box", 30, 6),
      I("k11", "LD-DL12", "LED downlight 12 W", "Lighting and devices", "pc", 30, 11.5), I("k12", "LD-SW1", "1-gang switch", "Lighting and devices", "pc", 50, 2.2),
      I("k13", "FE-SD", "Smoke detector with base", "Fire and ELV", "pc", 25, 18), I("k14", "FE-CAM", "IP dome camera", "Fire and ELV", "pc", 6, 95),
      I("k15", "PT-EMW", "Emulsion paint white 18 L", "Paint and finishes", "bucket", 15, 42), I("k16", "PT-PRM", "Primer 18 L", "Paint and finishes", "bucket", 8, 36)
    ];
    let sm = 0;
    const MV = (n, item_id, store_id, qty, move_type, extra) => Object.assign({ id: "sm" + (++sm), move_date: ago(n), item_id, store_id, to_store_id: "", qty, move_type, project_id: "", ref: "", by_id: "s39", note: "" }, extra || {});
    const stock_moves = [
      MV(60, "k1", "st1", 40, "Receive", { ref: "Opening stock" }), MV(60, "k2", "st1", 18, "Receive", { ref: "Opening stock" }), MV(60, "k3", "st1", 14, "Receive", { ref: "Opening stock" }),
      MV(60, "k4", "st1", 80, "Receive", { ref: "Opening stock" }), MV(60, "k5", "st1", 260, "Receive", { ref: "Opening stock" }), MV(60, "k6", "st1", 60, "Receive", { ref: "Opening stock" }),
      MV(60, "k7", "st1", 300, "Receive", { ref: "Opening stock" }), MV(60, "k8", "st1", 500, "Receive", { ref: "Opening stock" }), MV(60, "k9", "st1", 900, "Receive", { ref: "Opening stock" }),
      MV(60, "k10", "st1", 70, "Receive", { ref: "Opening stock" }), MV(60, "k11", "st1", 60, "Receive", { ref: "Opening stock" }), MV(60, "k12", "st1", 120, "Receive", { ref: "Opening stock" }),
      MV(60, "k13", "st1", 40, "Receive", { ref: "Opening stock" }), MV(60, "k14", "st1", 10, "Receive", { ref: "Opening stock" }), MV(60, "k15", "st1", 30, "Receive", { ref: "Opening stock" }),
      MV(60, "k16", "st1", 14, "Receive", { ref: "Opening stock" }),
      MV(30, "k7", "st1", -180, "Transfer", { to_store_id: "st2", note: "Level 3 partitions" }), MV(30, "k7", "st2", 180, "Transfer", { note: "From main store" }),
      MV(20, "k7", "st2", -150, "Issue", { project_id: "p1", by_id: "s11", note: "Level 3 east wing" }),
      MV(25, "k8", "st1", -260, "Issue", { project_id: "p1", by_id: "s07" }), MV(25, "k9", "st1", -560, "Issue", { project_id: "p1", by_id: "s07" }),
      MV(18, "k1", "st1", -28, "Issue", { project_id: "p2", by_id: "s14", note: "Riser floors 2-6" }), MV(15, "k4", "st1", -55, "Issue", { project_id: "p2", by_id: "s14" }),
      MV(12, "k5", "st1", -190, "Issue", { project_id: "p2", by_id: "s15" }), MV(10, "k11", "st1", -30, "Transfer", { to_store_id: "st4" }), MV(10, "k11", "st4", 30, "Transfer", { note: "ATM lobby" }),
      MV(9, "k11", "st4", -18, "Issue", { project_id: "p3", by_id: "s16" }), MV(8, "k13", "st1", -22, "Issue", { project_id: "p1", by_id: "s12" }),
      MV(7, "k11", "st1", 30, "Receive", { ref: "PO-0001", by_id: "s16", note: "Delivered to site" }), MV(7, "k11", "st1", -30, "Transfer", { to_store_id: "st4" }), MV(7, "k11", "st4", 30, "Transfer"),
      MV(6, "k10", "st1", -38, "Issue", { project_id: "p1", by_id: "s11" }), MV(5, "k15", "st1", -12, "Issue", { project_id: "p3", by_id: "s17" }),
      MV(4, "k3", "st1", -9, "Issue", { project_id: "p2", by_id: "s09" }), MV(3, "k6", "st1", -14, "Issue", { project_id: "p2", by_id: "s14" })
    ];

    const claims = [
      { id: "ipc1", project_id: "p1", ipc_no: 1, period: "Aug 2026", claimed: 84000, certified: 80000, status: "Paid", history: [H(90, "s32", "Created")] },
      { id: "ipc2", project_id: "p1", ipc_no: 2, period: "Oct 2026", claimed: 105000, certified: 0, status: "QS checked", history: [H(10, "s32", "Created"), H(8, "s31", "QS checked")] },
      { id: "ipc3", project_id: "p2", ipc_no: 1, period: "Oct 2026", claimed: 150000, certified: 142000, status: "Invoiced", history: [H(25, "s32", "Created")] },
      { id: "ipc4", project_id: "p3", ipc_no: 3, period: "Oct 2026", claimed: 60000, certified: 0, status: "Draft", history: [H(3, "s32", "Created")] }
    ];

    const invoices = [
      { id: "inv1", inv_no: "AR-0001", direction: "Receivable", project_id: "p1", party: "Demo Client A", source_type: "claim", source_id: "ipc1",
        amount: 80000, due_date: ago(60), status: "Paid", paid_at: ts(55) },
      { id: "inv2", inv_no: "AR-0002", direction: "Receivable", project_id: "p2", party: "Demo Client B", source_type: "claim", source_id: "ipc3",
        amount: 142000, due_date: ahead(5), status: "Unpaid", paid_at: null },
      { id: "inv3", inv_no: "AP-0001", direction: "Payable", project_id: "p3", party: "Demo Electrical Supply", source_type: "po", source_id: "po1",
        amount: 345, due_date: ahead(7), status: "Unpaid", paid_at: null },
      { id: "inv4", inv_no: "AP-0002", direction: "Payable", project_id: "p2", party: "Demo HVAC Trading", source_type: "po", source_id: "po3",
        amount: 470, due_date: ago(10), status: "Paid", paid_at: ts(12) },
      { id: "inv5", inv_no: "AP-0003", direction: "Payable", project_id: "p2", party: "Cool Air Engineering", source_type: "sub_payment", source_id: "pc5",
        amount: 24948, due_date: ago(4), status: "Unpaid", paid_at: null },
      { id: "inv6", inv_no: "AP-0004", direction: "Payable", project_id: "p3", party: "Bright Paint Team", source_type: "sub_payment", source_id: "pc6",
        amount: 4900, due_date: ahead(12), status: "Unpaid", paid_at: null }
    ];

    const EV = (label, v) => [{ type: "image", name: label.replace(/\W+/g, "-").toLowerCase() + ".jpg", url: photo(label, v) }];
    const inspections = [
      { id: "i1", project_id: "p1", title: "Fire alarm devices level 3", area: "Level 3", discipline: "Fire", inspector_id: "s29", insp_date: ago(4), result: "Failed", notes: "Check detector bases, cabling and labels against drawing FA-301.",
        evidence: EV("Inspection · fire alarm L3", 0), result_note: "3 detectors missing bases. Defect raised.", result_evidence: EV("Missing detector bases", 1), checked_at: ts(4) },
      { id: "i2", project_id: "p2", title: "Riser tray supports floors 2-4", area: "Riser", discipline: "Electrical", inspector_id: "s32", insp_date: ago(2), result: "Passed", notes: "Support spacing 1.5 m max; earth bonding.",
        evidence: EV("Inspection · riser trays", 2), result_note: "All supports at spacing; bonding complete.", result_evidence: EV("Riser trays passed", 3), checked_at: ts(2) },
      { id: "i3", project_id: "p3", title: "Banking hall finishes", area: "Ground floor", discipline: "Architecture", inspector_id: "s31", insp_date: ahead(1), result: "Open", notes: "Pre-handover walk.", evidence: EV("Banking hall before walk", 0), result_evidence: [] }
    ];

    const defects = [
      { id: "f1", project_id: "p1", location: "Level 3 corridor", description: "Smoke detector base missing (3 nos)", discipline: "Fire", priority: "High", assigned_to: "s12", due_date: ahead(2), status: "Open", photo: "", raised_by: "s29", inspection_id: "i1",
        evidence: EV("Detector base missing", 1), close_evidence: [] },
      { id: "f2", project_id: "p3", location: "Banking hall", description: "Paint touch-up at column C4", discipline: "Architecture", priority: "Low", assigned_to: "s16", due_date: ahead(1), status: "Fixed", photo: "", raised_by: "s05",
        evidence: EV("Paint damage column C4", 2), correction: "Sanded, primed and two coats applied to match.", close_evidence: EV("Column C4 repainted", 3), fixed_by: "s16", fixed_at: ts(0.5) },
      { id: "f3", project_id: "p3", location: "ATM lobby", description: "Downlight flickering", discipline: "Electrical", priority: "Medium", assigned_to: "s17", due_date: ago(1), status: "Open", photo: "", raised_by: "s33",
        evidence: EV("Downlight flickering ATM lobby", 0), close_evidence: [] },
      { id: "f4", project_id: "p2", location: "Floor 4 riser", description: "Tray cover not fixed", discipline: "Electrical", priority: "Medium", assigned_to: "s14", due_date: ahead(4), status: "Closed", photo: "", raised_by: "s32",
        evidence: EV("Tray cover missing", 3), correction: "Covers fixed with all screws.", close_evidence: EV("Tray covers fixed", 2), fixed_by: "s14", fixed_at: ts(3), closed_by: "s32", closed_at: ts(2), verify_note: "Checked on site, OK." }
      ,{ id: "f5", project_id: "p1", location: "Level 3 · L3-C05 Sockets", description: "Test failed TC-101-002: insulation resistance L3-C05 (0.4 MΩ)", discipline: "Electrical", priority: "High", assigned_to: "s12", due_date: ahead(2), status: "Open", photo: "", raised_by: "s12",
        evidence: [], close_evidence: [] }
    ];

    const safety = [
      { id: "sf1", project_id: "p1", rec_type: "Toolbox talk", rec_date: ago(1), description: "Working at height on scaffold towers", severity: "Low", reported_by: "s07", status: "Closed", action: "24 workers attended", area: "Level 3", evidence: [{ type: "image", name: "toolbox-talk.jpg", url: photo("Toolbox talk 07:30 · 24 workers", 1) }] },
      { id: "sf2", project_id: "p2", rec_type: "Near miss", rec_date: ago(3), description: "Unsecured duct section fell from 2 m", severity: "High", reported_by: "s09", status: "Open", action: "Area barricaded; rigging crew stopped", area: "Plant room, level B1", injury: "None", people_involved: "2 riggers (MEP sub.)", likelihood: 3, consequence: 4, root_cause: "Temporary support removed before the permanent bracket was fixed", evidence: [{ type: "image", name: "near-miss.jpg", url: photo("Near miss · duct support missing", 2) }], correction: "" },
      { id: "sf3", project_id: "p3", rec_type: "Inspection", rec_date: ago(6), description: "Weekly PPE and housekeeping check", severity: "Low", reported_by: "s10", status: "Closed", action: "", area: "Whole site", evidence: [{ type: "image", name: "ppe-check.jpg", url: photo("Weekly PPE check", 3) }] }
    ];

    const SP = (label, v) => photo(label, v);
    const site_visits = [
      { id: "v1", svr_no: "SVR-2026-0001", status: "Lead", client: "Mr. Lim Chhay (owner)", contact_name: "Lim Chhay", contact_phone: "012 888 456", contact_telegram: "@limchhay",
        address: "St. 271, Sangkat Tuol Tumpung, Phnom Penh", city: "Phnom Penh", lat: 11.54412, lng: 104.91388, loc_acc: 12, visit_date: ago(0), time_from: "09:40", time_to: "11:05",
        visited_by: "s03,s33,s28", lead_source: "Referral from past client", work_type: "Renovation", requirements: "Café on ground floor (40 seats, kitchen), offices on levels 2-3, new façade, rooftop terrace later.",
        budget_min: 120000, budget_max: 150000, timeline: "Start Jan 2027, open by May 2027", scopes: ["Structure", "Architecture", "Electrical", "Plumbing", "HVAC", "ELV"],
        conditions: [{ scope: "Structure", cond: "Fair", note: "Hair-line crack L2 slab near stair; columns OK" }, { scope: "Architecture", cond: "Poor", note: "Old tiles, water stains on L3 ceiling, no fire exit" },
          { scope: "Electrical", cond: "Poor", note: "Main DB unsafe, no earthing, cables undersized" }, { scope: "Plumbing", cond: "Fair", note: "Rear drain blocked; no grease trap for café" },
          { scope: "HVAC", cond: "Poor", note: "Split units over 15 years old, to be replaced" }, { scope: "ELV", cond: "None", note: "Nothing existing; client wants CCTV, Wi-Fi, access door" }],
        constraints: ["truck", "parking", "neighbours", "power", "water", "hours"], plot_size: "4.2 m x 18 m", floors: "3 + roof", floor_height: "3.6 m (GF 4.2 m)", floor_area: "about 230 m2",
        risks: "Slab crack may need strengthening; single-phase power may not be enough for café kitchen and AC.", opportunities: "Owner plans 2 more shophouses on the same street.",
        photos: [SP("Front of the shophouse", 0), SP("Ground floor, existing", 1), SP("Main DB, old wiring", 2), SP("Rear yard and drain", 3), SP("Level 2 slab, crack", 1), SP("Water meter", 2)],
        captions: ["Front of the shophouse", "Ground floor, existing", "Main DB, old wiring", "Rear yard and blocked drain", "Level 2 slab, hair-line crack", "Water meter and incoming pipe"],
        decision: "Go", est_value: 135000, proposed_team: "PM Kum Sophea · QS Hang Sokpanha · Design Seng Amatak · Site Se Sothsothavan",
        actions: [{ action: "Structural check of L2 slab crack", who: "s28", by: ahead(3), done: false }, { action: "Ask EDC about 3-phase supply", who: "s03", by: ahead(4), done: false },
          { action: "Concept layout café + office", who: "s20", by: ahead(5), done: false }, { action: "Quotation to client", who: "s33", by: ahead(7), done: false }],
        quote_due: ahead(7), author_id: "s03" },
      { id: "v2", svr_no: "SVR-2026-0002", status: "Quoted", client: "Sunrise Clinic Co., Ltd.", contact_name: "Dr. Chea Sopheap", contact_phone: "017 222 310", contact_telegram: "",
        address: "Street 2004, Sen Sok, Phnom Penh", city: "Phnom Penh", lat: 11.58121, lng: 104.87310, loc_acc: 15, visit_date: ago(12), time_from: "14:00", time_to: "15:30",
        visited_by: "s04,s31", lead_source: "Facebook page", work_type: "Fit-out", requirements: "Two-floor clinic fit-out: 6 rooms, X-ray room with lead lining, medical gas later.",
        budget_min: 80000, budget_max: 100000, timeline: "Start Feb 2027", scopes: ["Architecture", "Electrical", "Plumbing", "MVAC", "ELV"],
        conditions: [{ scope: "Architecture", cond: "Good", note: "New bare shell" }, { scope: "Electrical", cond: "Fair", note: "3-phase supply ready, no distribution" }, { scope: "Plumbing", cond: "Fair", note: "Risers ready" }],
        constraints: ["truck", "power", "water"], plot_size: "10 m x 20 m", floors: "2", floor_height: "3.8 m", floor_area: "about 400 m2", risks: "X-ray room needs a licensed shielding design.",
        opportunities: "Group plans a second clinic in Siem Reap.", photos: [SP("Clinic bare shell", 1), SP("Rear access", 3)], captions: ["Bare shell, level 1", "Rear access for deliveries"],
        decision: "Go", est_value: 92000, proposed_team: "PM Khy Sokhim · QS Savath Sopharith", actions: [{ action: "Quotation to client", who: "s31", by: ago(4), done: true }],
        quote_due: ago(4), quote_value: 94500, author_id: "s04" },
      { id: "v3", svr_no: "SVR-2026-0003", status: "Won", client: "Demo Client E", contact_name: "Mr. Heng", contact_phone: "012 400 900", address: "National Road 4, Kambol", city: "Phnom Penh",
        lat: 11.5182, lng: 104.7731, loc_acc: 20, visit_date: ago(70), time_from: "10:00", time_to: "11:00", visited_by: "s04,s29", lead_source: "Past client", work_type: "MEP upgrade",
        requirements: "CCTV, access control and data network for the warehouse.", budget_min: 25000, budget_max: 35000, timeline: "Start in one month", scopes: ["ELV"],
        conditions: [{ scope: "ELV", cond: "Poor", note: "Old analogue cameras, no network" }], constraints: ["truck", "crane", "power"], plot_size: "60 m x 90 m", floors: "1", floor_height: "9 m", floor_area: "5,400 m2",
        risks: "Work at height inside a working warehouse.", opportunities: "", photos: [SP("Warehouse inside", 0)], captions: ["Warehouse inside"], decision: "Go", est_value: 30000,
        proposed_team: "PM Khy Sokhim", actions: [], quote_due: ago(60), quote_value: 31000, project_id: "p5", author_id: "s04", approved_by: "s01", approved_at: ts(65) },
      { id: "v4", svr_no: "SVR-2026-0004", status: "Lost", client: "Golden Mart", contact_name: "Ms. Srey Leak", contact_phone: "010 555 777", address: "Kampot town centre", city: "Kampot",
        lat: 10.6104, lng: 104.1815, visit_date: ago(30), time_from: "09:00", time_to: "10:00", visited_by: "s05", lead_source: "Tender invitation", work_type: "New construction",
        requirements: "Single-storey mini-mart, 600 m2.", budget_min: 150000, budget_max: 180000, timeline: "Start Dec 2026", scopes: ["Structure", "Architecture", "Electrical", "Plumbing"], conditions: [],
        constraints: ["truck", "crane"], photos: [SP("Empty plot Kampot", 3)], captions: ["Empty plot"], decision: "Go", est_value: 165000, quote_due: ago(20), quote_value: 171000,
        lost_reason: "Client chose a cheaper local builder.", author_id: "s05", actions: [] }
    ];

    const HH = (d, by, a, n) => ({ at: ts(d), by, action: a, note: n || "" });
    const variations = [
      { id: "vo1", vo_no: "VO-101-001", project_id: "p1", title: "Move pantry sink to east wall", reason: "Client changed the pantry layout at the site meeting.", asked_by: "Client (site meeting)", asked_date: ago(40), time_days: 2,
        lines: [{ item: "Relocate sink, new water and drain lines", qty: 1, unit: "lot", rate: 2600 }, { item: "Wall tiling repair", qty: 8, unit: "m2", rate: 62 }], markup_pct: 5, amount: 3251, status: "In claim", claim_id: "ipc2",
        evidence: [], client_evidence: [], client_ref: "Signed VO 15 Oct", raised_by: "s12", history: [HH(40, "s12", "Raised"), HH(38, "s33", "Priced"), HH(37, "s03", "PM checked"), HH(36, "s01", "MD approved price"), HH(35, "s03", "Sent to client"), HH(30, "s03", "Client approved"), HH(10, "s32", "Added to claim", "IPC 2")] },
      { id: "vo2", vo_no: "VO-101-002", project_id: "p1", title: "Extra 24 data points, level 3", reason: "Client added 8 desks on level 3 after the layout was approved.", asked_by: "Client email", asked_date: ago(5), time_days: 3,
        lines: [{ item: "Cat6 data point complete", qty: 24, unit: "no", rate: 185 }, { item: "Cable tray extension 150 mm", qty: 36, unit: "m", rate: 28 }, { item: "Patch panel 24 port + labelling", qty: 1, unit: "set", rate: 420 }], markup_pct: 5,
        amount: 6203, status: "Sent to client", evidence: [{ type: "image", name: "layout.jpg", url: photo("Marked-up layout L3", 2) }], client_evidence: [], raised_by: "s12",
        history: [HH(5, "s12", "Raised"), HH(4, "s33", "Priced"), HH(3, "s03", "PM checked"), HH(2, "s01", "MD approved price"), HH(1, "s03", "Sent to client")] },
      { id: "vo3", vo_no: "VO-101-003", project_id: "p1", title: "Upgrade lobby downlights to dimmable", reason: "Architect instruction AI-07.", asked_by: "Architect", asked_date: ago(12), time_days: 0,
        lines: [{ item: "Dimmable LED downlight 12 W", qty: 40, unit: "no", rate: 165 }, { item: "Dimmer module", qty: 4, unit: "no", rate: 380 }], markup_pct: 5, amount: 8526, status: "Client approved", evidence: [], client_evidence: [],
        client_ref: "Client signed 18 Nov", raised_by: "s03", history: [HH(12, "s03", "Raised"), HH(11, "s33", "Priced"), HH(11, "s03", "PM checked"), HH(10, "s01", "MD approved price"), HH(9, "s03", "Sent to client"), HH(4, "s03", "Client approved")] },
      { id: "vo4", vo_no: "VO-101-004", project_id: "p1", title: "Fire-rated door to server room", reason: "Fire consultant comment on drawing A-210.", asked_by: "Fire consultant", asked_date: ago(1), time_days: 0, lines: [], markup_pct: 5, amount: 0,
        status: "Raised", evidence: [], client_evidence: [], raised_by: "s12", history: [HH(1, "s12", "Raised")] },
      { id: "vo5", vo_no: "VO-103-001", project_id: "p3", title: "Extra power for ATM machines", reason: "Bank added 2 ATMs.", asked_by: "Client", asked_date: ago(6), time_days: 1,
        lines: [{ item: "Dedicated 20 A circuit with UPS socket", qty: 2, unit: "no", rate: 640 }], markup_pct: 5, amount: 1344, status: "Priced", evidence: [], client_evidence: [], raised_by: "s16", history: [HH(6, "s16", "Raised"), HH(5, "s31", "Priced")] }
    ];
    const subcontractors = [
      { id: "sc1", name: "Angkor MEP Works", trade: "Electrical", contact: "Mr. Sok Rith", phone: "012 300 111", telegram: "@angkormep", patent: true, vat: true, insurance_until: ahead(220), status: "Active", notes: "" },
      { id: "sc2", name: "Mekong Ceiling Co.", trade: "Ceiling & partition", contact: "Ms. Dany", phone: "017 220 330", telegram: "", patent: true, vat: false, insurance_until: ahead(13), status: "Active", notes: "" },
      { id: "sc3", name: "Cool Air Engineering", trade: "HVAC / MVAC", contact: "Mr. Vanna", phone: "011 888 120", telegram: "@coolair", patent: true, vat: true, insurance_until: ahead(300), status: "Active", notes: "" },
      { id: "sc4", name: "Phnom Penh Plumbing", trade: "Plumbing", contact: "Mr. Dara", phone: "016 777 909", telegram: "", patent: true, vat: true, insurance_until: ahead(90), status: "Active", notes: "Slow on defects" },
      { id: "sc5", name: "Bright Paint Team", trade: "Painting", contact: "Mr. Thy", phone: "015 404 202", telegram: "", patent: false, vat: false, insurance_until: null, status: "Active", notes: "Small team, no retention" }
    ];
    const RT = (d, by, q, t, s, n) => ({ at: ts(d), by, quality: q, time: t, safety: s, note: n || "" });
    const sub_contracts = [
      { id: "sk1", sub_id: "sc1", project_id: "p1", scope: "Electrical installation L1-L3", contract_value: 86000, retention_pct: 5, start_date: ago(110), end_date: ahead(80), status: "Active", ratings: [RT(30, "s03", 4, 4, 5, "Good cable work")], retention_released: false },
      { id: "sk2", sub_id: "sc2", project_id: "p1", scope: "Ceiling and partitions", contract_value: 41500, retention_pct: 5, start_date: ago(60), end_date: ahead(50), status: "Active", ratings: [RT(20, "s03", 3, 3, 4, "Late on L2")], retention_released: false },
      { id: "sk3", sub_id: "sc1", project_id: "p3", scope: "Electrical and ELV", contract_value: 62000, retention_pct: 5, start_date: ago(90), end_date: ahead(20), status: "Active", ratings: [RT(15, "s05", 5, 4, 5)], retention_released: false },
      { id: "sk4", sub_id: "sc3", project_id: "p2", scope: "VRF and ventilation", contract_value: 126000, retention_pct: 10, start_date: ago(70), end_date: ahead(140), status: "Active", ratings: [RT(10, "s04", 5, 5, 5)], retention_released: false },
      { id: "sk5", sub_id: "sc4", project_id: "p3", scope: "Plumbing and sanitary", contract_value: 52000, retention_pct: 5, start_date: ago(95), end_date: ahead(15), status: "Active", ratings: [RT(12, "s05", 2, 2, 4, "Two pipe leaks")], retention_released: false },
      { id: "sk6", sub_id: "sc5", project_id: "p3", scope: "Painting banking hall", contract_value: 9800, retention_pct: 0, start_date: ago(20), end_date: ahead(10), status: "Active", ratings: [], retention_released: false }
    ];
    const SP2 = (d, by, a, n) => ({ at: ts(d), by, action: a, note: n || "" });
    const sub_payments = [
      { id: "pc1", contract_id: "sk1", pc_no: "PC-01", period_to: ago(70), claimed: 22000, certified: 21000, retention_amt: 1050, status: "Paid", note: "", evidence: [], history: [SP2(72, "s33", "Created"), SP2(71, "s33", "QS checked"), SP2(70, "s03", "PM approved"), SP2(66, "s36", "Paid")], paid_at: ts(66) },
      { id: "pc2", contract_id: "sk1", pc_no: "PC-02", period_to: ago(40), claimed: 24000, certified: 22300, retention_amt: 1115, status: "Paid", note: "", evidence: [], history: [SP2(41, "s33", "Created"), SP2(40, "s33", "QS checked"), SP2(39, "s03", "PM approved"), SP2(35, "s36", "Paid")], paid_at: ts(35) },
      { id: "pc3", contract_id: "sk1", pc_no: "PC-03", period_to: ago(3), claimed: 9800, certified: 9200, retention_amt: 460, status: "QS checked", note: "Less 600 for unfinished DB labels", evidence: [], history: [SP2(4, "s33", "Created"), SP2(3, "s33", "QS checked")] },
      { id: "pc4", contract_id: "sk2", pc_no: "PC-01", period_to: ago(10), claimed: 16600, certified: 0, retention_amt: 0, status: "Claimed", note: "", evidence: [], history: [SP2(9, "s12", "Created")] },
      { id: "pc5", contract_id: "sk4", pc_no: "PC-01", period_to: ago(20), claimed: 28000, certified: 27720, retention_amt: 2772, status: "PM approved", note: "", evidence: [], history: [SP2(21, "s31", "Created"), SP2(20, "s31", "QS checked"), SP2(18, "s04", "PM approved")] },
      { id: "pc6", contract_id: "sk6", pc_no: "PC-01", period_to: ago(2), claimed: 4900, certified: 4900, retention_amt: 0, status: "PM approved", note: "No retention for this team", evidence: [], history: [SP2(3, "s31", "Created"), SP2(3, "s31", "QS checked"), SP2(2, "s05", "PM approved")] }
    ];
    const IR = (c, a, b, d) => ({ id: c, v1: a, v2: b, v3: d });
    const tests = [
      { id: "t1", test_no: "TC-101-001", project_id: "p1", system: "Electrical", test_type: "IR", location: "DB-L2", instrument: "Fluke 1507", instrument_sn: "44812", calib_until: ahead(120), limit_value: 1,
        rows: [IR("L2-C01 Lighting", 200, 200, 180), IR("L2-C02 Lighting", 200, 150, 160), IR("L2-C03 Sockets", 200, 120, 140), IR("L2-C04 Sockets", 180, 200, 150)], result: "Pass", tested_by: "s12", witness: "Client engineer Mr. Heng", test_date: ago(6),
        photos: [photo("IR meter reading DB-L2", 2)], defect_ids: [], note: "" },
      { id: "t2", test_no: "TC-101-002", project_id: "p1", system: "Electrical", test_type: "IR", location: "DB-L3", instrument: "Fluke 1507", instrument_sn: "44812", calib_until: ahead(120), limit_value: 1,
        rows: [IR("L3-C01 Lighting", 200, 200, 180), IR("L3-C05 Sockets", 0.6, 0.4, 95), IR("L3-C06 Sockets", 200, 120, 140)], result: "Fail", tested_by: "s12", witness: "", test_date: ago(2), photos: [photo("IR meter L3-C05", 1)], defect_ids: ["f5"], note: "C05 damaged cable in ceiling" },
      { id: "t3", test_no: "TC-103-001", project_id: "p3", system: "Plumbing", test_type: "PT", location: "Riser water supply", instrument: "Pressure gauge 0-25 bar", instrument_sn: "PG-08", calib_until: ahead(40), limit_value: 0.2,
        rows: [{ id: "Riser L1-L2", v1: 10, v2: 10, v3: 9.95, v4: 120 }, { id: "Toilet branch L1", v1: 10, v2: 10, v3: 10, v4: 120 }], result: "Pass", tested_by: "s16", witness: "", test_date: ago(9), photos: [], defect_ids: [], note: "" },
      { id: "t4", test_no: "TC-103-002", project_id: "p3", system: "ELV", test_type: "CCTV", location: "Banking hall and ATM lobby", instrument: "", instrument_sn: "", calib_until: null, limit_value: null,
        rows: [{ id: "CAM-01 Entrance", v1: "Yes", v2: "Yes", v3: "Yes" }, { id: "CAM-02 ATM lobby", v1: "Yes", v2: "Yes", v3: "Yes" }, { id: "CAM-03 Teller line", v1: "Yes", v2: "", v3: "" }], result: "Open", tested_by: "s17", witness: "", test_date: ago(0), photos: [], defect_ids: [], note: "" }
    ];
    const handover_items = [
      { id: "h1", project_id: "p3", category: "As-built drawings", title: "Electrical as-built set (12 sheets)", status: "Received", due_date: ahead(10), evidence: [], note: "", updated_by: "s30" },
      { id: "h2", project_id: "p3", category: "As-built drawings", title: "Plumbing as-built set (6 sheets)", status: "Pending", due_date: ahead(10), evidence: [], note: "", updated_by: "" },
      { id: "h3", project_id: "p3", category: "O&M manuals", title: "CCTV and access control O&M manual", status: "Pending", due_date: ahead(14), evidence: [], note: "", updated_by: "" },
      { id: "h4", project_id: "p3", category: "Keys & access cards", title: "Keys for DB rooms and riser doors (14 keys)", status: "Handed over", due_date: ahead(14), evidence: [], note: "Signed by bank facility", updated_by: "s05" },
      { id: "h5", project_id: "p3", category: "Training", title: "Client training: CCTV NVR and access system", status: "Pending", due_date: ahead(15), evidence: [], note: "", updated_by: "" }
    ];
    const warranties = [
      { id: "w1", project_id: "p3", item: "Split AC units (6 nos)", supplier: "Cool Air Engineering", start_date: ahead(15), end_date: ahead(15 + 730), evidence: [], note: "2 years parts and labour" },
      { id: "w2", project_id: "p3", item: "CCTV NVR and 18 cameras", supplier: "Angkor MEP Works", start_date: ahead(15), end_date: ahead(15 + 365), evidence: [], note: "" },
      { id: "w3", project_id: "p1", item: "Old lobby lighting (existing)", supplier: "Previous contractor", start_date: ago(700), end_date: ahead(30), evidence: [], note: "Ask client before touching" },
      { id: "w4", project_id: "p5", item: "Access door controllers", supplier: "Angkor MEP Works", start_date: ago(300), end_date: ahead(12), evidence: [], note: "" }
    ];

    // Schedule: a few planned events around today (meetings, inspection, site visit, claim submission)
    const EVT = (n, title, type, d, st, en, project_id, location, organiser_id, attendees, notes, link_module, link_id) =>
      ({ id: "ev" + n, no: "EV-" + String(n).padStart(4, "0"), title, type, date: d, start_time: st, end_time: en, all_day: !st, project_id, location, organiser_id, attendees,
        notes: notes || "", minutes: "", status: "Planned", link_module: link_module || "", link_id: link_id || "", created_by: organiser_id });
    const events = [
      EVT(1, "Weekly site coordination meeting", "Meeting", ahead(1), "08:30", "09:30", "p1", "DEMO-101 site office", "s03", ["s07", "s11", "s12", "s13", "s20", "s30"], "MEP and ceiling programme, gypsum board delivery."),
      EVT(2, "Fire alarm re-inspection level 3", "Inspection", ahead(2), "10:00", "11:00", "p1", "Level 3 corridor", "s29", ["s12", "s03"], "Check the detector bases fixed after the failed inspection.", "inspections", "i1"),
      EVT(3, "Site visit with client: chiller plinth", "Site visit", ahead(1), "14:00", "15:30", "p2", "DEMO-102 plant room", "s04", ["s08", "s09", "s24", "s28"], ""),
      EVT(4, "Submit IPC 2 to the client", "Progress claim", ahead(3), "", "", "p1", "", "s32", ["s03", "s31"], "Include VO-101-001.", "claims", "ipc2"),
      EVT(5, "Management meeting", "Meeting", ahead(6), "09:00", "10:30", "", "Head office meeting room", "s01", ["s02", "s03", "s04", "s05", "s31", "s34"], "Monthly cash flow and new tenders."),
      EVT(6, "Working at height refresher", "Training", ahead(8), "07:30", "08:30", "p3", "DEMO-103 site", "s06", ["s10", "s16", "s17"], "")
    ];

    const audit_log = [
      { id: "a1", at: ts(4), actor_id: "s33", action: "Permission change", tbl: "staff", record_id: "s32", summary: "Added QA/QC tag to Roeurn Rada" }
    ];

    // v93 S-curve demo: a plan version for p1 and weekly ticked progress (cut-off Sunday) for p1-p5, from each start to last Sunday.
    // Same rule as app.js (tradePct / planAt): every day counts except Khmer New Year and Pchum Ben; S = smoothstep over working days.
    const dIdx = (d) => Math.round(Date.parse(String(d).slice(0, 10) + "T00:00:00Z") / day);
    const dAdd = (d, n) => new Date((dIdx(d) + n) * day).toISOString().slice(0, 10);
    const sunAfter = (d) => dAdd(d, (7 - new Date(dIdx(d) * day).getUTCDay()) % 7);
    const nwDays = HOLIDAYS.filter((h) => NON_WORKING_HOLIDAYS.some((k) => h.name.toLowerCase().includes(k.toLowerCase()))).map((h) => h.date);
    const wDays = (a, b) => (b < a ? 0 : Math.max(0, dIdx(b) - dIdx(a) + 1 - nwDays.filter((d) => d >= a && d <= b).length));
    const tPct = (x, d) => { if (d < x.plan_start) return 0; if (d >= x.plan_end) return 100; const n = wDays(x.plan_start, x.plan_end); if (!n) return 0;
      const f = Math.min(1, wDays(x.plan_start, d) / n); return 100 * (x.curve === "even" ? f : f * f * (3 - 2 * f)); };
    const pAt = (pk, d) => { const ok = pk.filter((x) => Number(x.weight) > 0), tw = ok.reduce((a, x) => a + x.weight, 0); return tw ? ok.reduce((a, x) => a + x.weight * tPct(x, d), 0) / tw : null; };
    const r2 = (x) => Math.round(x * 100) / 100;
    const p1Plan = { Architecture: [120, -60, ["Drywall and ceiling", "Finishes"]], Electrical: [100, -80, ["Electrical"]], Plumbing: [90, -70, ["Fire protection"]],
      MVAC: [80, -85, []], ELV: [60, -90, []] };
    const p1 = projects[0], p1Pk = p1.scopes.map((x) => { const q = p1Plan[x.scope]; const secs = q[2];
      return { scope: x.scope, weight: x.weight, boq_sections: secs, boq_amount: secs.reduce((a, c) => a + ({ "Drywall and ceiling": 95000, Finishes: 88000, Electrical: 82000, "Fire protection": 40000 })[c], 0),
        plan_start: ago(q[0]), plan_end: q[1] < 0 ? ahead(-q[1]) : ago(q[1]), curve: x.scope === "ELV" ? "even" : "s" }; });
    const p1Weekly = []; for (let we = sunAfter(p1.start_date); we <= sunAfter(p1.end_date); we = dAdd(we, 7)) p1Weekly.push({ week_end: we, planned: r2(pAt(p1Pk, we)) });
    const plan_versions = [{ id: "pv-p1-1", project_id: "p1", version: 1, reason: "First plan (from the BOQ)", packages: p1Pk, weekly: p1Weekly, created_by: "s31", created_at: ts(118) }];
    const todayIso = ago(0), lastSun = dAdd(todayIso, -(new Date(dIdx(todayIso) * day).getUTCDay() || 7));
    // set of steps (keeping last week's ticks) whose % is closest to the target (ties: the lower %); work runs in order with one step of overlap
    // (a step needs every step before the previous one), ties keep the earlier steps
    const pickSteps = (steps, prev, target) => {
      let best = { sum: -1, keys: prev.slice(), rank: 1e9 };
      for (let mask = 0; mask < (1 << steps.length); mask++) {
        const on = steps.map((_, i) => !!(mask & (1 << i)));
        if (steps.some((st, i) => prev.includes(st.key) && !on[i])) continue;
        if (on.some((v, i) => v && on.slice(0, Math.max(0, i - 1)).some((w) => !w))) continue;
        const sum = steps.reduce((a, st, i) => a + (on[i] ? st.pct : 0), 0), rank = on.reduce((a, v, i) => a + (v ? i : 0), 0);
        const gap = Math.abs(sum - target), bg = best.sum < 0 ? 1e9 : Math.abs(best.sum - target);
        if (gap < bg - 0.001 || (Math.abs(gap - bg) <= 0.001 && (sum < best.sum || (sum === best.sum && rank < best.rank)))) best = { sum, keys: steps.filter((_, i) => on[i]).map((st) => st.key), rank };
      }
      if (best.sum < 0) best = { sum: steps.filter((st) => prev.includes(st.key)).reduce((a, st) => a + st.pct, 0), keys: prev.slice() };
      return { keys: best.keys, sum: best.sum };
    };
    const progress_snapshots = [];
    projects.forEach((p) => {
      const eng = (project_members.find((x) => x.project_id === p.id && /Site Engineer/.test(x.role)) || {}).staff_id || p.pm_id;
      const std = [{ scope: "", weight: 100, plan_start: p.start_date, plan_end: p.end_date, curve: "s" }];
      const weeks = []; for (let we = sunAfter(p.start_date); we <= lastSun; we = dAdd(we, 7)) weeks.push(we);
      const prev = {}, N = weeks.length;
      weeks.forEach((we, i) => {
        const f = (i + 1) / N, g = 0.5 * f + 0.5 * f * f * (3 - 2 * f);
        const packages = p.scopes.map((x) => { const steps = GID_STEPS(x.scope), r = pickSteps(steps, prev[x.scope] || [], x.progress * g); prev[x.scope] = r.keys;
          return { scope: x.scope, weight: x.weight, steps_done: r.keys, progress: r.sum }; });
        if (p.id === "p1" && i === N - 5) return;   // one closed week left without a row on purpose (hollow dot on the S-curve)
        const tw = packages.reduce((a, x) => a + x.weight, 0), planned = p.id === "p1" ? (p1Weekly.find((w) => w.week_end === we) || {}).planned : r2(pAt(std, we));
        progress_snapshots.push({ id: "ps-" + p.id + "-" + we, project_id: p.id, week_end: we, packages, actual: r2(packages.reduce((a, x) => a + x.weight * x.progress, 0) / tw),
          planned: planned == null ? null : planned, plan_version: p.id === "p1" ? 1 : null, imported: false, entered_by: eng, entered_at: dAdd(we, 0) + "T11:00:00.000Z",
          updated_by: null, updated_at: null, history: [], created_at: dAdd(we, 0) + "T11:00:00.000Z" });
      });
      // v93: the project's own % = its newest progress row (one decimal), so the project page, Update progress and the S-curve agree
      const last = progress_snapshots.filter((x) => x.project_id === p.id).slice(-1)[0];
      if (last) { p.scopes.forEach((x) => { const q = last.packages.find((y) => y.scope === x.scope); if (q) x.progress = q.progress; }); p.progress = Math.round(Number(last.actual) * 10) / 10; }
    });

    // v152 Site mobilization plan demo: a made-up bank site; one plan signed by the client and partly set up on site, one waiting for the PM
    const mob_plans = [];
    {
      const l = (d, w, c, x) => `<path d="${d}" fill="none" stroke="${c || "#333"}" stroke-width="${w || .1}" ${x || ""}/>`, t = (x, y, s, z, r) => `<text x="${x}" y="${y}" font-size="${z || 1}" fill="#333" text-anchor="middle" ${r ? `transform="rotate(${r} ${x} ${y})"` : ""}>${s}</text>`, X = [44, 50.5, 57, 63.5, 70], Y = [11, 20, 29];
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1680" height="1280" viewBox="0 0 84 64" font-family="Arial, sans-serif"><path fill="#fff" d="M0 0h84v64H0z"/><path fill="#ececec" d="M0 53h84v8H0z"/>${l("M0 53H84M0 61H84")}${l("M0 57H84", .12, "#999", 'stroke-dasharray="2 1.5"')}${t(20, 59.6, "PUBLIC STREET", 1.3)}${l("M6 5L76 7L78 51H6Z", .16)}
        <path fill="#f1f1ee" d="M10 10h22v15H10z"/>${l("M10 10H32V25H10ZM10.4 10.4H31.6V24.6H10.4ZM17 10V18H10M24 10V16H32M17 18H24V16", .12)}${t(21, 21.5, "EXISTING BANK BRANCH", 1.1)}${t(13.5, 14.5, "OFFICE", .8)}${t(28, 13.5, "MEETING", .8)}${[0, 1, 2, 3, 4, 5, 6].map((i) => l(`M12 ${29 + i * 2.6}h5v2.6h-5z`, .08)).join("")}${t(14.6, 28.2, "CUSTOMER PARKING", .8)}${l("M20 26V51M25 26V51", .06, "#888")}${t(22.6, 39, "CUSTOMER ENTRANCE", .9, -90)}
        ${l("M43.6 10.6H70.4V29.4H43.6Z", .14)}${X.map((x, i) => l(`M${x} 8.6V31`, .05, "#a33", 'stroke-dasharray="1.4 .3 .2 .3"') + t(x, 32.3, i + 1)).join("")}${Y.map((y, i) => l(`M42 ${y}H72`, .05, "#a33", 'stroke-dasharray="1.4 .3 .2 .3"') + t(41, y + .35, "ABC"[i])).join("")}${X.map((x) => Y.map((y) => `<path fill="#333" d="M${x - .3} ${y - .3}h.6v.6h-.6z"/>`).join("")).join("")}</svg>`;
      const base = { ref: "data:image/svg+xml," + encodeURIComponent(svg), w: 84, h: 64, name: "Bank site layout.pdf", paper: 0 };
      const items = [["wheel",50,46.5,6,3,90],["guard",45.8,49.3,2.4,2.4,0],["sign",54.5,50.7,4,0.4,0],["unload",45.85,35.5,9,3.5,90],["rebar",39.1,22.4,13,5,90],["office",55.45,48.2,6.1,2.4,0],["meet",55.45,44.7,6.1,2.4,0],["aid",60.8,49,3,2.4,90],["form",74,27.6,8,4,90],["store",74.6,35.55,6.1,2.4,90],["car",43.85,44.5,7.5,5,0],["sand",69.5,38.4,6,4,0],["rest",74.4,19.1,6,4,90],["toilet",71.4,7.8,3.6,1.6,0],["wash",74.99,9.05,3,1.2,87.4],["water",74.75,12.56,2,2,87.4],["moto",35.5,49.5,16,2,0],["gen",60.1,7.6,3,2,0],["waste",75.59,42.05,5,3,87.4],["muster",54.9,40,5,5,90],["fire",49.3,31.2,1.6,0.8,0],["fire",63.3,31.2,1.6,0.8,0]].map((i, n) => ({ id: i[0] + "-d" + n, k: i[0], x: i[1], y: i[2], w: i[3], h: i[4], a: i[5] }));
      const plan = { edge: [[6, 5], [76, 7], [78, 51], [6, 51]], blds: [[[43.6, 10.6], [70.4, 10.6], [70.4, 29.4], [43.6, 29.4]]], keeps: [[[6.3, 5.4], [32, 6.1], [32, 25], [26, 25], [26, 50.7], [6.3, 50.7]]], gates: [[50, 51]], road: [[50, 51], [50, 34], [73, 34]], scaled: true, workers: 40, way: 0, items };
      plan.want = {}; items.forEach((i) => { plan.want[i.k] = { n: ((plan.want[i.k] || {}).n || 0) + 1, w: i.w, h: i.h }; });
      const at = (d) => ahead(d) + "T02:00:00.000Z", H = (d, by, action, note) => ({ at: at(d), by, action, note: note || "" }), J = (x) => JSON.parse(JSON.stringify(x)), P = (id, no, pid, title, by, status, d, x) => mob_plans.push(Object.assign({ id, created_at: at(d), plan_no: no, project_id: pid, title, base: J(base), plan: J(plan), info: { place: "", north: 0 }, edit_n: 1, setup: {}, due_date: null, status, rev: 0,
        answer_code: "", answer: "", rounds: [], history: [H(d, by, "Plan started")], raised_by: by, checked_by: "", checked_at: null, reminded_at: null }, x));
      const dm = (d) => d.slice(8, 10) + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.slice(5, 7) - 1] + " " + d.slice(2, 4);
      const info = { project: "Bank Branch Renovation", place: "Siem Reap", north: 0, no: "MOB-103-001", rev: "0", by: "s28", date: dm(ahead(-12)), checked: "", checked_on: "" }, set = {}; ["guard", "sign", "office", "toilet", "gen", "store"].forEach((k) => { const i = items.find((x) => x.k === k); set[i.id] = { on: true, by: "s28", at: at(-2), photos: [], note: "" }; });
      const pm3 = projects.find((p) => p.id === "p3").pm_id, nm = (id) => (staff.find((x) => x.id === id) || {}).name || ""; info.by = nm("s28"); info.checked = nm(pm3); info.checked_on = dm(ahead(-12));
      P("mb1", "MOB-103-001", "p3", "Site mobilization plan", "s28", "Approved", -14, { info: { place: "Siem Reap", north: 0 }, answer_code: "A", checked_by: pm3, checked_at: at(-12), setup: set, rounds: [{ n: 1, rev: 0, to: "Client", name: "Branch manager", how: "By hand", out_on: ahead(-11), out_by: "s28", back_by: ahead(-4), proof: [], snap: { plan: J(plan), base: J(base), info }, back_on: ahead(-6), saved_by: "s28", res: "A", answer: "", signer: "Branch manager", position: "", files: [] }],
        history: [H(-14, "s28", "Plan started"), H(-13, "s28", "Sent to the PM"), H(-12, pm3, "Checked by the PM"), H(-11, "s28", "Paper handed over", "Client, Branch manager"), H(-6, "s28", "Signed paper came back: Approved")] });
      // v154: the tender plan has bored piles: two stages (st "p" = only while piling, "b" = only while building, 0 = both)
      const pItems = [["wheel",50,46.5,6,3,90,0],["cage",41.1,36,13,5,0,"p"],["conc",68,40.15,9,3.5,0,"p"],["pcrane",37,25.4,7,5,90,"p"],["fluid",37,9.4,6,5,90,"p"],["spoil",59.55,40.9,5.9,5,0,"p"],["guard",45.8,49.3,2.4,2.4,0,0],["sign",54.5,50.7,4,0.4,0,0],["office",40.45,49.3,6.1,2.4,0,0],["meet",44.55,45.8,6.1,2.4,0,0],["aid",35.3,49,3,2.4,90,0],["store",75.7,31.15,6.1,2.4,90,0],["car",56.15,47,7.5,5,0,0],["rest",75.4,41,6,4,90,0],["toilet",75.3,12.9,3.6,1.6,90,0],["wash",75.36,17.04,3,1.2,87.4,0],["water",75.5,20.6,2,2,90,0],["moto",69,49.5,16,2,0,0],["gen",75.5,24.1,3,2,90,0],["waste",28.5,48,5,3,90,0],["muster",36.28,43.35,5,5,0,0],["fire",74.2,35.9,1.6,0.8,0,0],["fire",54.7,38.8,1.6,0.8,0,0],["unload",45.85,35.5,9,3.5,90,"b"],["rebar",39.1,22.4,13,5,90,"b"],["form",39.86,10.47,8,4,91.64,"b"],["sand",69.5,40.4,6,4,0,"b"]].map((i, n) => Object.assign({ id: i[0] + "-t" + n, k: i[0], x: i[1], y: i[2], w: i[3], h: i[4], a: i[5] }, i[6] ? { st: i[6] } : {}));
      const pPlan = Object.assign(J(plan), { road: [[50, 51], [50, 36], [73, 36]], found: {type: "bored", d: 1, l: 30, sp: 5, day: 3, rw: 9, rh: 4.8, auto: 1}, piles: [[44.6,11.6],[50.8,11.6],[57,11.6],[63.2,11.6],[69.4,11.6],[44.6,17.2],[50.8,17.2],[57,17.2],[63.2,17.2],[69.4,17.2],[44.6,22.8],[50.8,22.8],[57,22.8],[63.2,22.8],[69.4,22.8],[44.6,28.4],[50.8,28.4],[57,28.4],[63.2,28.4],[69.4,28.4]], items: pItems, want: {} }); pItems.forEach((i) => { pPlan.want[i.k] = { n: ((pPlan.want[i.k] || {}).n || 0) + 1, w: i.w, h: i.h }; });
      P("mb3", "MOB-BID-001", "", "Site mobilization plan", "s31", "PM to check", -2, { plan: pPlan, bid_name: "Lakeside Tower tender", checker: "s02", site_visit_id: "", info: { place: "Phnom Penh", north: 0 }, history: [H(-2, "s31", "Plan started"), H(-2, "s31", "Sent to the PM")] }); // v153: a project GID is still bidding for
      P("mb2", "MOB-101-001", "p1", "Level 3 works", "s12", "PM to check", -1, { history: [H(-1, "s12", "Plan started"), H(-1, "s12", "Sent to the PM")] });
    }

    // v150 Site forms demo: one of each stage, on the demo projects
    const site_forms = [];
    {
      const code = (pid) => String((projects.find((p) => p.id === pid) || {}).code || "").replace(/^[A-Z]+-/, ""), H = (d, by, action, note) => ({ at: ahead(d) + "T02:00:00.000Z", by, action, note: note || "" });
      const F = (id, form_type, n, pid, by, subject, body, status, due, x) => { x = x || {}; site_forms.push(Object.assign({ id, created_at: ahead(x.d || -3) + "T01:00:00.000Z", form_type, form_no: form_type + "-" + code(pid) + "-" + String(n).padStart(3, "0"), project_id: pid,
        subject, body, discipline: "", area: "", ref_docs: "", details: {}, evidence: [], due_date: ahead(due), status, rev: 0, answer_code: "", answer: "", answered_by: "", answered_on: null, rounds: [], history: [H(x.d || -3, by, "Sent to the PM")],
        raised_by: by, checked_by: "", checked_at: null, reminded_at: null, closed_by: "", closed_at: null }, x.f)); };
      const trip = (n, rev, out, to, name, snap, back) => Object.assign({ n, rev, to, name, how: "By hand", out_on: ahead(out), out_by: "s30", back_by: ahead(out + 7), proof: [], snap }, back || {});
      F("sf1", "RFI", 1, "p1", "s12", "Chiller base size is different on two drawings", "M-201 shows a base of 2.4 x 1.2 m. S-110 shows 2.0 x 1.0 m.\nWhich size do we build?", "PM to check", 5, { d: -1, f: { discipline: "Mechanical", area: "Roof, grid B-3", ref_docs: "M-201, S-110", details: { suggest: "Build 2.4 x 1.2 m, as the chiller supplier asks." } } });
      const q2 = { subject: "Height of cable tray in the corridor", body: "The ceiling is lower than on the drawing. Can the tray go to 2.55 m?", area: "Level 3 corridor", discipline: "Electrical", ref_docs: "E-301", details: {}, evidence: [], due_date: ahead(-2) };
      F("sf2", "RFI", 2, "p1", "s12", q2.subject, q2.body, "Paper outside", -2, { d: -10, f: Object.assign({}, q2, { checked_by: "s03", rounds: [trip(1, 0, -9, "Consultant", "MEP consultant", q2)], history: [H(-10, "s12", "Sent to the PM"), H(-9, "s03", "Checked by the PM"), H(-9, "s30", "Paper handed over", "Consultant, MEP consultant")] }) });
      const q3 = { subject: "Ceiling tile 600 x 600, mineral fibre", body: "For all offices on level 3. The sample board is handed over with this paper.", area: "Level 3 offices", discipline: "Interior", ref_docs: "ID-120", details: { kind: "Sample", brand: "Mineral fibre, white, square edge", supplier: "", origin: "Thailand", qty: "850 m2", spec: "" }, evidence: [], due_date: ahead(6) };
      F("sf3", "RFA", 1, "p1", "s12", q3.subject, q3.body, "Ready to hand over", 12, { d: -2, f: Object.assign({}, q3, { due_date: ahead(12), checked_by: "s03", history: [H(-2, "s12", "Sent to the PM"), H(-1, "s03", "Checked by the PM")] }) });
      // v151: INS, SI and EOT
      const rebar = INS_LISTS.find((l) => l.k === "rebar"), wp = INS_LISTS.find((l) => l.k === "waterproofing"), ins = (l, on, at, checks) => ({ list: l.k, kind: l.kind, before: l.before, items: l.items.slice(), on: ahead(on), at, checks }), ok = (l) => l.items.map(() => ({ v: "y", t: "" }));
      const insq = (l, on, at, checks, subject, area, ref_docs) => ({ subject, body: l.kind + ", before " + l.before, area, ref_docs, discipline: l.disc, details: ins(l, on, at, checks), evidence: [], due_date: ahead(on) });
      const i1 = insq(rebar, 1, "09:00", [], "Slab rebar, plant room", "Grid A to C, ground floor", "S-204"), i2 = insq(wp, 0, "14:00", ok(wp), "Waterproofing of the roof garden", "Roof, west side", "A-410");
      F("sf4", "INS", 1, "p1", "s12", i1.subject, i1.body, "GID to check", 1, { d: -1, f: Object.assign({}, i1, { history: [H(-1, "s12", "Asked for the check")] }) });
      F("sf5", "INS", 2, "p1", "s12", i2.subject, i2.body, "Paper outside", 0, { d: -2, f: Object.assign({}, i2, { checked_by: "s29", rounds: [trip(1, 0, -1, "Consultant", "Structure consultant", i2, { back_by: ahead(0) })], history: [H(-2, "s12", "Asked for the check"), H(-1, "s29", "GID check passed"), H(-1, "s12", "Paper handed over", "Consultant, Structure consultant")] }) });
      const si = { subject: "Move the glass door one metre to the left", body: "Move the glass door of the reception one metre to the left, so the desk fits.", area: "Ground floor, reception", ref_docs: "", discipline: "", details: { from: "Client's architect", said: "In a meeting", from_on: ahead(-1), cost: "", time: "", start: "" }, evidence: [], due_date: ahead(1) };
      F("sf6", "SI", 1, "p1", "s12", si.subject, si.body, "PM to check", 1, { d: -1, f: si });
      const eo = { subject: "Roof was handed over late", body: "The client gave the roof 12 days late, so the chiller base started late.", details: { cause: "Client gave access late", since: ahead(-19), lost: 12, going: false, proof: ["Site reports: no access to the roof, 12 days"] }, evidence: [], due_date: ahead(9) };
      F("sf7", "EOT", 1, "p1", "s03", eo.subject, eo.body, "QS to count", 9, { d: -1, f: Object.assign({}, eo, { history: [H(-1, "s03", "Delay recorded")] }) });
    }

    const all = { staff, projects, project_members, tasks, daily_reports, requests, suppliers, purchase_orders, documents,
      cost_lines, claims, invoices, inspections, defects, safety, site_visits, variations, subcontractors, sub_contracts, sub_payments, tests, handover_items, warranties, audit_log, stores, stock_items, stock_moves, monthly_costs, app_settings: [], notifications: [],
      events, holidays: HOLIDAYS.map((h) => Object.assign({}, h)), announcements: [], medal_awards: [], weekly_reports: [], bid_charts: [], site_forms, mob_plans, site_assessments: [], work_status: [], transmittals: [], plan_versions, progress_snapshots,
      chat_rooms: [], chat_members: [], chat_messages: [], chat_reactions: [], staff_presence: [], push_subscriptions: [] };
    // v103 GID Chat demo: one room per project for p1 and p2 (PM + team), one 1-to-1 chat MD s01 - PM s03, a few messages
    {
      const at = (mins) => new Date(Date.now() - mins * 60000).toISOString();
      const room = (id, kind, project_id, title, direct_key, created_by, mins) => all.chat_rooms.push({ id, kind, project_id, title, direct_key, created_by, removed_at: null, created_at: at(mins) });
      let cm = 0;
      const mem = (room_id, staff_id, role, readMins) => all.chat_members.push({ id: "cm" + (++cm), room_id, staff_id, role, joined_at: at(4000), left_at: null, last_read_at: readMins == null ? null : at(readMins), muted: false, created_at: at(4000) });
      let mm = 0;
      const msg = (room_id, sender_id, mins, body, extra) => all.chat_messages.push(Object.assign({ id: "cmsg" + (++mm), room_id, sender_id, kind: "text", body, attachments: [], record: null, mentions: [], edited_at: null, removed_at: null, created_at: at(mins) }, extra || {}));
      projects.filter((p) => p.id === "p1" || p.id === "p2").forEach((p) => {
        const rid = "cr-" + p.id;
        room(rid, "project", p.id, p.code, null, p.pm_id, 4000);
        const team = [p.pm_id].concat(project_members.filter((x) => x.project_id === p.id).map((x) => x.staff_id)).filter((v, i, a) => a.indexOf(v) === i);
        team.forEach((sid) => mem(rid, sid, sid === p.pm_id ? "admin" : "member", sid === p.pm_id ? 30 : null));
      });
      msg("cr-p1", "s03", 180, "Good morning team. Gypsum board delivery is today at 2 pm, please keep the loading area clear.");
      msg("cr-p1", "s11", 150, "Noted. Level 2 ceiling grid is 80% done.");
      msg("cr-p1", "s07", 40, "@Kum Sophea the delivery truck has arrived.", { mentions: ["s03"] });
      msg("cr-p2", "s04", 300, "Cable tray for level 3 is approved, Procurement will order it.");
      msg("cr-p2", "s14", 20, "Thank you. We will start the containment on Monday.");
      room("cr-d-s01-s03", "direct", null, null, "s01|s03", "s01", 600);
      mem("cr-d-s01-s03", "s01", "member", 5);
      mem("cr-d-s01-s03", "s03", "member", 100);
      msg("cr-d-s01-s03", "s01", 90, "Can you send me the progress photos of Riverside before the client meeting?");
      msg("cr-d-s01-s03", "s03", 60, "Yes, I will send them this afternoon.");
      // v107 demo reactions
      all.chat_reactions.push({ id: "crx1", room_id: "cr-p1", message_id: "cmsg1", staff_id: "s11", emoji: "👍", removed_at: null, created_at: at(170) });
      all.chat_reactions.push({ id: "crx2", room_id: "cr-p2", message_id: "cmsg5", staff_id: "s04", emoji: "🙏", removed_at: null, created_at: at(15) });
    }
    // A few starting notifications so the bell is not empty in the demo
    let nn = 0;
    const N = (to_id, actor_id, hrs, title, body, tbl, record_id, read) => all.notifications.push({ id: "n" + (++nn), to_id, actor_id, title, body, tbl, record_id, read: !!read, at: new Date(Date.now() - hrs * 3600000).toISOString() });
    N("s01", "s05", 50, "REQ-0003 needs your approval", "Painting subcontractor progress payment 2 · USD 3,200 · DEMO-103", "requests", "r3");
    N("s01", "s11", 0.9, "DEMO-101 end of day report", "Chomreon Vathanak · 26 workers · 3 photos · issue: gypsum board running short", "daily_reports", "d2");
    N("s01", "s09", 70, "High severity near miss on DEMO-102", "Unsecured duct section fell from 2 m", "safety", "sf2");
    N("s01", "s33", 96, "Permission change", "Added QA/QC tag to Roeurn Rada", "staff", "s32", true);
    N("s03", "s11", 0.9, "DEMO-101 end of day report", "Chomreon Vathanak · 26 workers · 3 photos", "daily_reports", "d2");
    N("s03", "s11", 20, "REQ-0001 approved by you, now with QS", "Gypsum board 12mm x 120 sheets", "requests", "r1", true);
    N("s04", "s14", 7, "REQ-0002 needs your approval", "Cable tray 300mm x 40 lengths · USD 420 · DEMO-102", "requests", "r2");
    N("s11", "s03", 19, "REQ-0001 approved by Kum Sophea", "Now waiting for the QS budget check", "requests", "r1");
    N("s39", "s05", 2, "PO-0002 is waiting for delivery", "Ceiling grid main tee x 400 · Demo Building Materials Co.", "purchase_orders", "po2");
    N("s39", "s14", 3, "Stock below minimum: PPR elbow 25 mm", "70 pc left, minimum 100", "stock_items", "k5");
    N("s31", "s03", 19, "REQ-0001 needs your budget check", "Gypsum board 12mm x 120 sheets · USD 980 · DEMO-101", "requests", "r1");
    N("s36", "s16", 168, "PO-0001 delivered: supplier bill ready to pay", "Demo Electrical Supply · USD 345", "invoices", "inv3");
    for (const t of Object.keys(all)) for (const r of all[t]) r.created_at = r.created_at || (r.history && r.history[0] && r.history[0].at) || r.delivered_at || r.at || ts(30);
    return all;
  }

  // v55 report medals start counting on this day (no medal for days before it); medals: working days on time in a row
  const MEDAL_START = "2026-12-08";
  const MEDAL_TIERS = [["crown", 78], ["gold", 26], ["bronze", 6]];
  // v93 (asked by Jack): weekly progress steps per scope; ticking a step adds its % to that scope's progress. Each list sums to 100.
  const MEP_WET = (k, n) => [{ key: "rough_in", name: "Rough-in and sleeves", pct: 25 }, { key: k, name: n, pct: 35 }, { key: "equipment", name: "Equipment set", pct: 15 }];
  const HVAC_STEPS = MEP_WET("duct", "Duct install").concat([{ key: "tnc", name: "Testing and commissioning", pct: 20 }, { key: "handover", name: "Handover", pct: 5 }]);
  const PROGRESS_STEPS = {
    Structure: [{ key: "setting_out", name: "Setting out and excavation", pct: 10 }, { key: "foundation", name: "Foundation", pct: 20 }, { key: "frame", name: "Frame (columns, beams, slabs)", pct: 45 },
      { key: "walls", name: "Walls", pct: 15 }, { key: "roof", name: "Roof and handover", pct: 10 }],
    Architecture: [{ key: "partitions", name: "Partitions", pct: 25 }, { key: "ceiling", name: "Ceiling", pct: 20 }, { key: "finishes", name: "Finishes", pct: 35 },
      { key: "doors", name: "Doors and ironmongery", pct: 10 }, { key: "snag", name: "Snag and clean", pct: 10 }],
    Landscape: [{ key: "earthworks", name: "Earthworks", pct: 20 }, { key: "hardscape", name: "Hardscape", pct: 35 }, { key: "softscape", name: "Planting", pct: 30 },
      { key: "irrigation", name: "Irrigation", pct: 10 }, { key: "handover", name: "Handover", pct: 5 }],
    Electrical: [{ key: "first_fix", name: "First fix (conduit, boxes)", pct: 30 }, { key: "wiring", name: "Wiring and cabling", pct: 30 }, { key: "second_fix", name: "Second fix (devices, panels)", pct: 20 },
      { key: "tnc", name: "Testing and commissioning", pct: 15 }, { key: "handover", name: "Handover", pct: 5 }],
    Plumbing: MEP_WET("pipe", "Pipe install").concat([{ key: "test", name: "Pressure test", pct: 20 }, { key: "handover", name: "Handover", pct: 5 }]),
    MVAC: HVAC_STEPS.map((x) => Object.assign({}, x)),
    HVAC: HVAC_STEPS.map((x) => Object.assign({}, x)),
    ELV: [{ key: "first_fix", name: "First fix (conduit, boxes)", pct: 30 }, { key: "cabling", name: "Cabling", pct: 30 }, { key: "devices", name: "Devices", pct: 20 },
      { key: "testing", name: "Testing", pct: 15 }, { key: "handover", name: "Handover", pct: 5 }],
    // any other / custom scope
    default: [{ key: "started", name: "Started", pct: 10 }, { key: "half", name: "About half done", pct: 40 }, { key: "mostly", name: "Mostly done", pct: 30 }, { key: "done", name: "Finished and checked", pct: 20 }]
  };
  const GID_STEPS = (scope) => PROGRESS_STEPS[scope] || PROGRESS_STEPS.default;
  // v93: scope -> BOQ section keywords (case-insensitive "contains" on cost_lines.category). A section named "MEP" is shared by
  // Electrical / Plumbing / HVAC / MVAC when they have no own section (MEP_SHARED).
  const SCOPE_BOQ_MAP = {
    Architecture: ["architect", "finish", "fit-out", "interior", "ceiling", "drywall", "partition"], Structure: ["structur", "civil"], Electrical: ["electric"],
    Plumbing: ["plumb", "sanitary", "water supply", "drainage", "fire"],
    HVAC: ["air-con", "air con", "aircon", "hvac", "mvac", "mechanical", "ventilat"], MVAC: ["air-con", "air con", "aircon", "hvac", "mvac", "mechanical", "ventilat"],
    ELV: ["elv", "low voltage", "cctv", "data"], Landscape: ["landscape"],
    MEP_SHARED: { keyword: "mep", scopes: ["Electrical", "Plumbing", "HVAC", "MVAC"] }
  };
  // v93 (Jack): every day, Saturday and Sunday too, is a working day except these holidays (names as in HOLIDAYS); the week cut-off is Sunday.
  const NON_WORKING_HOLIDAYS = ["Khmer New Year", "Pchum Ben"];
  // v82 (asked by Jack): site assessment checklist, copied from GID_site_assessment_checklist.xlsx (one house = one assessment).
  // [ref, section, location, element / what to look for, check method]
  const SA_ITEMS = [
    ["GF-01", "Structure", "Ground floor", "Foundation / plinth: settlement cracks, exposed footing, erosion", "Visual; trial pit if doubtful"],
    ["GF-02", "Structure", "Ground floor", "Slab on grade: cracks, hollow areas, level", "Visual + tap test + level"],
    ["GF-03", "Structure", "Ground floor", "Columns: cracks, honeycombing, spalling, exposed / rusty rebar", "Visual + rebound hammer"],
    ["GF-04", "Structure", "Ground floor", "Beams: cracks, sagging, spalling at soffit", "Visual + string line"],
    ["GF-05", "Structure", "Ground floor", "Slab above (soffit): cracks, deflection, leak stains", "Visual + laser level"],
    ["GF-06", "Structure", "Ground floor", "Porch / entrance canopy: deflection, edge spalling", "Visual + level"],
    ["GF-07", "Structure", "Ground floor", "Staircase flight from this level: complete, riser / tread, headroom", "Measure"],
    ["GF-08", "Structure", "Ground floor", "Grid, floor-to-floor height, FFL, plumb vs drawings", "Tape + laser level"],
    ["GF-09", "Structure", "Ground floor", "Concrete strength / cover of doubtful elements", "Rebound hammer, cover meter; core if low"],
    ["1F-01", "Structure", "First floor", "Columns: cracks, honeycombing, spalling, exposed / rusty rebar", "Visual + rebound hammer"],
    ["1F-02", "Structure", "First floor", "Beams: cracks, sagging, spalling at soffit", "Visual + string line"],
    ["1F-03", "Structure", "First floor", "Slab above (soffit): cracks, deflection, leak stains", "Visual + laser level"],
    ["1F-04", "Structure", "First floor", "Cantilever balconies: deflection, edge spalling, water damage, exposed rebar", "Visual, level, tap test"],
    ["1F-05", "Structure", "First floor", "Staircase flight from this level: complete, riser / tread, headroom", "Measure"],
    ["1F-06", "Structure", "First floor", "Grid, floor-to-floor height, FFL, plumb vs drawings", "Tape + laser level"],
    ["1F-07", "Structure", "First floor", "Concrete strength / cover of doubtful elements", "Rebound hammer, cover meter; core if low"],
    ["2F-01", "Structure", "Second floor", "Columns: cracks, honeycombing, spalling, exposed / rusty rebar", "Visual + rebound hammer"],
    ["2F-02", "Structure", "Second floor", "Beams: cracks, sagging, spalling at soffit", "Visual + string line"],
    ["2F-03", "Structure", "Second floor", "Slab above (soffit): cracks, deflection, leak stains", "Visual + laser level"],
    ["2F-04", "Structure", "Second floor", "Cantilever balconies: deflection, edge spalling, water damage, exposed rebar", "Visual, level, tap test"],
    ["2F-05", "Structure", "Second floor", "Staircase flight from this level: complete, riser / tread, headroom", "Measure"],
    ["2F-06", "Structure", "Second floor", "Grid, floor-to-floor height, FFL, plumb vs drawings", "Tape + laser level"],
    ["2F-07", "Structure", "Second floor", "Concrete strength / cover of doubtful elements", "Rebound hammer, cover meter; core if low"],
    ["RF-01", "Structure", "Roof", "Roof slab / roof structure: completed or not, cracks", "Visual + drone"],
    ["RF-02", "Structure", "Roof", "Exposed starter bars at roof: corrosion, section loss, lap length", "Wire-brush sample, measure"],
    ["RF-03", "Structure", "Roof", "Parapet / roof upstand walls", "Visual"],
    ["RF-04", "Structure", "Roof", "Stair / roof access cover structure", "Visual"],
    ["GF-10", "Architecture", "Ground floor", "Block / brick walls: built per floor plan, missing walls", "Compare with floor plan"],
    ["GF-11", "Architecture", "Ground floor", "Wall cracks, gaps at column / beam junction", "Visual"],
    ["GF-12", "Architecture", "Ground floor", "Internal plaster: hollow, cracked, out of plumb", "Tap test + 2 m straightedge"],
    ["GF-13", "Architecture", "Ground floor", "External plaster / render at this level", "Tap test + visual"],
    ["GF-14", "Architecture", "Ground floor", "Mouldings, cornices, pilasters at this level vs elevation / mock-up", "Compare with elevation & mock-up"],
    ["GF-15", "Architecture", "Ground floor", "Window openings: size vs window schedule", "Measure each opening"],
    ["GF-16", "Architecture", "Ground floor", "Door openings: size vs door schedule", "Measure each opening"],
    ["GF-17", "Architecture", "Ground floor", "Lintels and sills", "Visual"],
    ["GF-18", "Architecture", "Ground floor", "Floor screed: hollow, level, falls to drains", "Tap test + level"],
    ["GF-19", "Architecture", "Ground floor", "Wet area waterproofing (toilets, kitchen)", "Visual"],
    ["GF-20", "Architecture", "Ground floor", "Floor & wall tiling", "Visual + tap test"],
    ["GF-21", "Architecture", "Ground floor", "Ceilings", "Visual"],
    ["GF-22", "Architecture", "Ground floor", "Painting", "Visual"],
    ["GF-23", "Architecture", "Ground floor", "Windows & glazing", "Visual vs schedule"],
    ["GF-24", "Architecture", "Ground floor", "Doors, frames & ironmongery", "Visual vs schedule"],
    ["GF-25", "Architecture", "Ground floor", "Stair finish & handrail", "Visual"],
    ["GF-26", "Architecture", "Ground floor", "Sanitary fixtures & kitchen", "Visual"],
    ["1F-08", "Architecture", "First floor", "Block / brick walls: built per floor plan, missing walls", "Compare with floor plan"],
    ["1F-09", "Architecture", "First floor", "Wall cracks, gaps at column / beam junction", "Visual"],
    ["1F-10", "Architecture", "First floor", "Internal plaster: hollow, cracked, out of plumb", "Tap test + 2 m straightedge"],
    ["1F-11", "Architecture", "First floor", "External plaster / render at this level", "Tap test + visual"],
    ["1F-12", "Architecture", "First floor", "Mouldings, cornices, pilasters at this level vs elevation / mock-up", "Compare with elevation & mock-up"],
    ["1F-13", "Architecture", "First floor", "Window openings: size vs window schedule", "Measure each opening"],
    ["1F-14", "Architecture", "First floor", "Door openings: size vs door schedule", "Measure each opening"],
    ["1F-15", "Architecture", "First floor", "Lintels and sills", "Visual"],
    ["1F-16", "Architecture", "First floor", "Floor screed: hollow, level, falls to drains", "Tap test + level"],
    ["1F-17", "Architecture", "First floor", "Wet area waterproofing (toilets, kitchen, balcony)", "Visual"],
    ["1F-18", "Architecture", "First floor", "Floor & wall tiling", "Visual + tap test"],
    ["1F-19", "Architecture", "First floor", "Ceilings", "Visual"],
    ["1F-20", "Architecture", "First floor", "Painting", "Visual"],
    ["1F-21", "Architecture", "First floor", "Windows & glazing", "Visual vs schedule"],
    ["1F-22", "Architecture", "First floor", "Doors, frames & ironmongery", "Visual vs schedule"],
    ["1F-23", "Architecture", "First floor", "Balcony railings / balustrades", "Visual"],
    ["1F-24", "Architecture", "First floor", "Stair finish & handrail", "Visual"],
    ["1F-25", "Architecture", "First floor", "Sanitary fixtures", "Visual"],
    ["2F-08", "Architecture", "Second floor", "Block / brick walls: built per floor plan, missing walls", "Compare with floor plan"],
    ["2F-09", "Architecture", "Second floor", "Wall cracks, gaps at column / beam junction", "Visual"],
    ["2F-10", "Architecture", "Second floor", "Internal plaster: hollow, cracked, out of plumb", "Tap test + 2 m straightedge"],
    ["2F-11", "Architecture", "Second floor", "External plaster / render at this level", "Tap test + visual"],
    ["2F-12", "Architecture", "Second floor", "Mouldings, cornices, pilasters at this level vs elevation / mock-up", "Compare with elevation & mock-up"],
    ["2F-13", "Architecture", "Second floor", "Window openings: size vs window schedule", "Measure each opening"],
    ["2F-14", "Architecture", "Second floor", "Door openings: size vs door schedule", "Measure each opening"],
    ["2F-15", "Architecture", "Second floor", "Lintels and sills", "Visual"],
    ["2F-16", "Architecture", "Second floor", "Floor screed: hollow, level, falls to drains", "Tap test + level"],
    ["2F-17", "Architecture", "Second floor", "Wet area waterproofing (toilets, kitchen, balcony)", "Visual"],
    ["2F-18", "Architecture", "Second floor", "Floor & wall tiling", "Visual + tap test"],
    ["2F-19", "Architecture", "Second floor", "Ceilings", "Visual"],
    ["2F-20", "Architecture", "Second floor", "Painting", "Visual"],
    ["2F-21", "Architecture", "Second floor", "Windows & glazing", "Visual vs schedule"],
    ["2F-22", "Architecture", "Second floor", "Doors, frames & ironmongery", "Visual vs schedule"],
    ["2F-23", "Architecture", "Second floor", "Balcony railings / balustrades", "Visual"],
    ["2F-24", "Architecture", "Second floor", "Stair finish & handrail", "Visual"],
    ["2F-25", "Architecture", "Second floor", "Sanitary fixtures", "Visual"],
    ["RF-05", "Architecture", "Roof", "Roof waterproofing", "Visual; flood test if existing"],
    ["RF-06", "Architecture", "Roof", "Ponding and falls to outlets", "Visual after rain / water test"],
    ["RF-07", "Architecture", "Roof", "Roof finish / roof tiles / screed", "Visual"],
    ["GF-27", "MEP", "Ground floor", "Main incoming power & DB position", "Visual"],
    ["GF-28", "MEP", "Ground floor", "Electrical conduits: route vs drawing", "Visual at ends + drawing"],
    ["GF-29", "MEP", "Ground floor", "Conduits blocked, crushed or cut", "Draw-wire / pull test"],
    ["GF-30", "MEP", "Ground floor", "Switch / socket box positions and heights", "Measure vs layout"],
    ["GF-31", "MEP", "Ground floor", "Wiring installed (often missing or stolen)", "Visual"],
    ["GF-32", "MEP", "Ground floor", "Cold / hot water pipes", "Pressure test"],
    ["GF-33", "MEP", "Ground floor", "Drainage, soil pipes & floor traps: blockage, falls", "Flush / CCTV camera"],
    ["GF-34", "MEP", "Ground floor", "Sleeves through beams / slabs vs MEP drawing", "Visual vs drawing"],
    ["GF-35", "MEP", "Ground floor", "AC provisions: refrigerant sleeves, condensate drain, unit position", "Visual vs drawing"],
    ["1F-26", "MEP", "First floor", "Electrical conduits: route vs drawing", "Visual at ends + drawing"],
    ["1F-27", "MEP", "First floor", "Conduits blocked, crushed or cut", "Draw-wire / pull test"],
    ["1F-28", "MEP", "First floor", "Switch / socket box positions and heights", "Measure vs layout"],
    ["1F-29", "MEP", "First floor", "Wiring installed (often missing or stolen)", "Visual"],
    ["1F-30", "MEP", "First floor", "Cold / hot water pipes", "Pressure test"],
    ["1F-31", "MEP", "First floor", "Drainage, soil pipes & floor traps: blockage, falls", "Flush / CCTV camera"],
    ["1F-32", "MEP", "First floor", "Sleeves through beams / slabs vs MEP drawing", "Visual vs drawing"],
    ["1F-33", "MEP", "First floor", "AC provisions: refrigerant sleeves, condensate drain, unit position", "Visual vs drawing"],
    ["2F-26", "MEP", "Second floor", "Electrical conduits: route vs drawing", "Visual at ends + drawing"],
    ["2F-27", "MEP", "Second floor", "Conduits blocked, crushed or cut", "Draw-wire / pull test"],
    ["2F-28", "MEP", "Second floor", "Switch / socket box positions and heights", "Measure vs layout"],
    ["2F-29", "MEP", "Second floor", "Wiring installed (often missing or stolen)", "Visual"],
    ["2F-30", "MEP", "Second floor", "Cold / hot water pipes", "Pressure test"],
    ["2F-31", "MEP", "Second floor", "Drainage, soil pipes & floor traps: blockage, falls", "Flush / CCTV camera"],
    ["2F-32", "MEP", "Second floor", "Sleeves through beams / slabs vs MEP drawing", "Visual vs drawing"],
    ["2F-33", "MEP", "Second floor", "AC provisions: refrigerant sleeves, condensate drain, unit position", "Visual vs drawing"],
    ["RF-08", "MEP", "Roof", "Rainwater outlets & downpipes", "Visual + flush"],
    ["RF-09", "MEP", "Roof", "Water tank & pump base", "Visual"],
    ["RF-10", "MEP", "Roof", "Lightning protection", "Visual"],
    ["RF-11", "MEP", "Roof", "AC outdoor unit platform (if on roof)", "Visual vs drawing"],
    ["GF-36", "ELV", "Ground floor", "Data / TV conduits & outlet boxes", "Draw-wire test"],
    ["GF-37", "ELV", "Ground floor", "CCTV, intercom, doorbell provisions", "Visual vs ELV drawing"],
    ["1F-34", "ELV", "First floor", "Data / TV conduits & outlet boxes", "Draw-wire test"],
    ["1F-35", "ELV", "First floor", "CCTV, intercom, doorbell provisions", "Visual vs ELV drawing"],
    ["2F-34", "ELV", "Second floor", "Data / TV conduits & outlet boxes", "Draw-wire test"],
    ["2F-35", "ELV", "Second floor", "CCTV, intercom, doorbell provisions", "Visual vs ELV drawing"],
    ["LS-01", "Landscape", "External", "Boundary wall: cracks, leaning, height vs drawing", "Visual + measure"],
    ["LS-02", "Landscape", "External", "Gate posts & gate canopy frame", "Visual vs drawing"],
    ["LS-03", "Landscape", "External", "Driveway, carport & hardscape", "Visual"],
    ["LS-04", "Landscape", "External", "Site levels & surface drainage (ponding)", "Laser level"],
    ["LS-05", "Landscape", "External", "Planting areas / softscape", "Visual"],
    ["LS-06", "Landscape", "MEP", "Manholes & connection to main drain", "Open and inspect"],
    ["LS-07", "Landscape", "MEP", "Septic tank / grease trap: built, cracked, connected", "Open and inspect"],
    ["LS-08", "Landscape", "MEP", "Utility connections: EDC power, water supply", "Ask client + visual"],
    ["LS-09", "Landscape", "MEP", "Earthing pit", "Earth resistance test"],
    ["LS-10", "Landscape", "ELV", "Incoming telecom duct & ELV cabinet", "Visual"],
    ["LS-11", "Landscape", "External", "External lighting provisions", "Visual vs drawing"],
    ["LS-12", "Landscape", "External", "Debris & leftover materials (who owns them, removal)", "Visual; confirm with client"],
    ["LS-13", "Landscape", "External", "Safety hazards: open edges, exposed rebar, stair voids", "Visual"]
  ];
  // v151: the checklists of an inspection request (INS): [kind of work, before what, what to check]. First version by the system;
  // the QA/QC inspector, the MD and the System Admin change them in Site forms → Checklists (app_settings "ins_lists")
  const INS_LISTS = [
    { k: "setting-out", kind: "Setting out", disc: "Structure", before: "excavation or the next level", items: ["Grid lines match the approved drawing", "Bench mark and levels checked", "Diagonals measured, building is square", "Distance to the site boundary is correct", "Column and wall positions marked", "Marks protected and easy to see"] },
    { k: "excavation-and-foundation-base", kind: "Excavation and foundation base", disc: "Structure", before: "lean concrete", items: ["Position and size as the drawing", "Bottom level checked", "Soil is firm, no soft spots or water", "Sides are safe, slope or support in place", "Pipes and cables under the ground found and protected", "Compaction done, test result attached if required", "Termite treatment done if specified"] },
    { k: "rebar", kind: "Rebar", disc: "Structure", before: "concrete", items: ["Drawing is the latest approved revision", "Bar size and number as the drawing", "Spacing as the drawing", "Lap length and lap position", "Concrete cover, spacers in place", "Hooks, links and extra bars at openings", "Bars tied well, clean, no loose rust or oil", "Sleeves, boxes and cast-in items fixed in place", "Starter bars for the next level", "Area clean, ready for concrete"] },
    { k: "formwork", kind: "Formwork", disc: "Structure", before: "concrete", items: ["Line, level and size as the drawing", "Props and bracing strong and on a firm base", "Joints closed, no gaps for leaking", "Release oil applied, surface clean", "Openings and sleeves in the right place", "Safe access and edge protection for the team"] },
    { k: "concrete-pouring", kind: "Concrete pouring", disc: "Structure", before: "pouring and removing the formwork", items: ["Rebar and formwork inspections passed", "Concrete strength on the delivery note is correct", "Slump test done and written down", "Test cubes or cylinders taken and numbered", "Vibrators ready, one spare", "Rain cover and lighting ready", "Top level marked", "Curing method and days agreed"] },
    { k: "block-wall", kind: "Block wall", disc: "Architecture", before: "plaster", items: ["Wall position and thickness as the drawing", "Straight, level and plumb", "Joints full and even", "Ties to columns and stiffener columns fixed", "Lintels over doors and windows", "Pipes and boxes inside the wall finished", "Mesh where block meets concrete"] },
    { k: "waterproofing", kind: "Waterproofing", disc: "Architecture", before: "screed or tiles", items: ["Approved product is used (RFA number)", "Surface clean, dry and smooth", "Corners and pipe holes sealed first", "Number of coats and thickness", "Turned up on the wall as the drawing", "Water test done, hours written down, no leak", "Protected from damage after the test"] },
    { k: "tiles-and-stone", kind: "Tiles and stone", disc: "Architecture", before: "handing over the room", items: ["Tile, colour and batch as the approved sample", "Layout and start point as the drawing", "Level and slope to the drain", "Joints straight and the same width", "No hollow sound when tapped", "Edges, corners and cuts are neat", "Grout and silicone complete, surface clean"] },
    { k: "ceiling-before-closing", kind: "Ceiling, before closing", disc: "Architecture", before: "closing the ceiling", items: ["Ceiling height as the drawing", "Hangers and frame fixed well", "Air-conditioning, pipes and cable trays above are finished", "Pressure tests above the ceiling passed", "Wiring above the ceiling passed", "Pipe insulation complete, no gaps", "Access panels in the right place", "Extra support for lights and heavy items", "Area above is clean, photos taken"] },
    { k: "painting", kind: "Painting", disc: "Architecture", before: "handing over the room", items: ["Paint and colour as the approved sample", "Wall dry, smooth and clean", "Primer and number of coats", "Same colour, no marks or drips", "Edges, sockets and frames are clean"] },
    { k: "conduit-and-boxes", kind: "Conduit and boxes", disc: "Electrical", before: "concrete or plaster", items: ["Route and size as the drawing", "Boxes level, at the right height", "Joints and bends tight, nothing crushed", "Distance from water and gas pipes", "Pull wire inside, ends closed", "Fixed well before concrete or plaster"] },
    { k: "wiring-and-panel", kind: "Wiring and panel", disc: "Electrical", before: "power on", items: ["Cable size and type as the drawing", "Colours correct: line, neutral, earth", "Joints only inside boxes", "Circuits labelled at both ends", "Earth connected everywhere", "Breaker sizes as the drawing", "Insulation test passed, sheet attached", "Panel clean, covers on, drawing inside"] },
    { k: "water-pipe", kind: "Water pipe", disc: "Plumbing", before: "closing the wall or ceiling", items: ["Pipe size and material as approved", "Route and slope as the drawing", "Supports at the right distance", "Valves in place and easy to reach", "Sleeves through walls and slabs sealed", "Pressure test passed: bar and hours written down", "Insulation on hot water pipes", "Pipe flushed and ends closed"] },
    { k: "drain-pipe", kind: "Drain pipe", disc: "Plumbing", before: "covering", items: ["Pipe size as the drawing", "Slope checked with a level", "Clean-outs and floor traps in place", "Vent pipe connected", "Water test passed, no leak", "Supported well, or bedded in sand"] },
    { k: "air-conditioning-pipe-and-duct", kind: "Air-conditioning pipe and duct", disc: "Mechanical", before: "closing the ceiling", items: ["Pipe and duct size as the drawing", "Insulation thickness, all joints sealed", "Nitrogen pressure test passed, sheet attached", "Vacuum done before gas", "Drain pipe slope and water test", "Hangers and vibration rubber", "Duct joints sealed", "Fire dampers and access doors in place"] },
    { k: "fire-pipe-and-sprinkler", kind: "Fire pipe and sprinkler", disc: "Fire", before: "closing the ceiling", items: ["Pipe size and route as the approved drawing", "Hangers as the drawing", "Sprinkler heads: type and distance", "Valves and flow switch in place", "Pressure test passed: bar and hours written down", "Pipe painted and labelled"] },
    { k: "fire-alarm", kind: "Fire alarm", disc: "Fire", before: "handing over", items: ["Detector position and distance as the drawing", "Cable is the fire-rated type", "Every device has its address label", "Bells and call points can be heard and reached", "Test of each zone passed", "Panel has battery and no fault"] },
    { k: "data-cctv-and-access-control", kind: "Data, CCTV and access control", disc: "ELV", before: "closing the ceiling", items: ["Cable type and route as the drawing", "Separated from power cables", "Bend is not too tight, cable not pulled hard", "Both ends labelled", "Cable test passed, results attached", "Camera view or card reader position agreed with the client"] }
  ];
  root.GID = { INS_LISTS, TABLES, GROUPS, PERMS, APPROVAL_LIMIT, HOLIDAYS, seed, STAFF_NAME_KM, MEDAL_START, MEDAL_TIERS, SA_ITEMS, PROGRESS_STEPS, SCOPE_BOQ_MAP, NON_WORKING_HOLIDAYS };
})(typeof window !== "undefined" ? window : globalThis);
