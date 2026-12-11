/* GID Management System - DEMO
   app.js: data store (browser or Supabase), permissions, approval engine and all screens. */
(function () {
  "use strict";
  const { TABLES, GROUPS, PERMS: PERMS_STANDARD, APPROVAL_LIMIT, seed } = window.GID;
  const HOLIDAYS_STD = window.GID.HOLIDAYS || []; // v22: official public holidays, used when the saved data has none yet
  const CFG = window.GID_CONFIG || {};
  const LEVEL = { none: 0, view: 1, own: 2, edit: 3, approve: 4, admin: 5 };
  const LS_KEY = "gid-demo-v6";

  // ================= small helpers =================
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : "id" + Date.now().toString(36) + Math.random().toString(36).slice(2));
  const today = () => new Date().toLocaleDateString("en-CA");
  const nowIso = () => new Date().toISOString();
  // v72 (asked by Jack): never round money: whole amounts show as $9,750, amounts with cents keep them ($9,749.50)
  const money = (n) => { if (n == null || n === "") return ""; const v = Math.round(Number(n) * 100) / 100; if (!isFinite(v)) return "";
    const cents = Math.abs(v % 1) > 0.000001; return (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 }); };
  if (window.GID_TEST_LIBS !== undefined || window.GID_MEDAL_START) window.GID_money = money;
  const fmtDate = (d) => { if (!d) return ""; const x = new Date(String(d).length === 10 ? d + "T00:00:00" : d); return isNaN(x) ? esc(d) : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" }); };
  // a date like "2026-12-01" means local midnight (Phnom Penh), not UTC
  const daysSince = (d) => (Date.now() - new Date(String(d).length === 10 ? d + "T00:00:00" : d).getTime()) / 86400000;
  const daysUntil = (d) => -daysSince(d);
  const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const split = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);

  let ACTS = new Map(), actSeq = 0, OPENER = null;
  const act = (fn) => { const k = "a" + ++actSeq; ACTS.set(k, fn); return k; };
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const fn = ACTS.get(el.dataset.act);
    if (!fn) return;
    e.preventDefault();
    OPENER = () => fn(e, el); // a window opened by this tap can be opened again (fresh) when the person comes back to it
    try { fn(e, el); } finally { OPENER = null; }
  });

  // Escape closes the top layer only: the photo viewer first, then the window, then the alerts panel
  document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (closeLightbox()) { e.preventDefault(); return; } if (badgesOnTop()) { e.preventDefault(); closeBadges(); return; } if (document.getElementById("modal")) modalBack(); else if (document.getElementById("drawer")) closeDrawer(); else document.body.classList.remove("nav-open"); });
  function toast(msg, bad) {
    let box = document.getElementById("toasts");
    if (!box) { box = document.createElement("div"); box.id = "toasts"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite"); document.body.appendChild(box); }
    const t = document.createElement("div");
    t.className = "toast" + (bad ? " bad" : "");
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => t.remove(), bad ? 5000 : 3500);
  }


  // Staff photos (colour) come from the 2026 company profile org chart (img/staff/s01.jpg ... s45.jpg). New staff without a photo show initials.
  const hasPhoto = (s) => s && /^s(0[1-9]|[1-3][0-9]|4[0-5])$/.test(s.id);
  const initialsOf = (s) => String((s && s.name) || "?").split(" ").map((x) => x[0]).join("").slice(0, 2);
  function avatar(s, cls) { cls = cls || "av"; const src = s && s.photo ? s.photo : hasPhoto(s) ? `img/staff/${s.id}.jpg?v=29` : ""; return src ? `<img class="${cls} pic" src="${esc(src)}" alt="" loading="lazy">` : `<span class="${cls}">${esc(initialsOf(s))}</span>`; }

  // ================= data store =================
  const db = {};
  const Store = {
    mode: "local", client: null, memory: null,
    // Make the Supabase connection (no network yet). Sign-in calls need it before the data is read.
    connect() {
      if (this.client || !(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY)) return this.client;
      if (!window.supabase) throw new Error("The Supabase library did not load. Check your internet connection.");
      // Clean up common copy-paste mistakes: spaces, a trailing slash, or "/rest/v1" copied with the address
      const url = String(CFG.SUPABASE_URL).trim().replace(/\/+$/, "").replace(/\/rest\/v1$/i, "").replace(/\/+$/, "");
      const key = String(CFG.SUPABASE_ANON_KEY).trim().replace(/^["']|["']$/g, "");
      if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) throw new Error("The Supabase address in config.js looks wrong: \"" + CFG.SUPABASE_URL + "\". It should look like https://abcdefghijk.supabase.co with nothing after .co");
      // v26: every request carries the signed-in person's session, so the database opens only for signed-in staff
      const withSession = (input, init) => {
        const A = window.GID_AUTH;
        if (!A || A.mode !== "account" || !A.token) return fetch(input, init);
        const o = Object.assign({}, init || {});
        const h = new Headers(o.headers || (input && typeof input === "object" && input.headers) || undefined);
        h.set("x-gid-session", A.token); o.headers = h;
        return fetch(input, o);
      };
      this.client = window.supabase.createClient(url, key, { global: { fetch: withSession } });
      return this.client;
    },
    async init() {
      // v26: staff accounts use the shared (real) database; the demo passkey runs on sample data kept in this browser only
      const shared = CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.GID_AUTH && window.GID_AUTH.mode === "account";
      if (shared) {
        this.connect();
        this.mode = "supabase";
        await this.loadAllRemote();
      } else {
        this.mode = "local";
        const saved = this.readLocal();
        Object.assign(db, saved || seed());
        for (const t of Object.keys(TABLES)) db[t] = db[t] || [];
        if (!db.holidays.length) { db.holidays = HOLIDAYS_STD.map((h) => Object.assign({ created_at: nowIso() }, h)); if (saved) this.writeLocal(); } // v22: data saved before the Schedule existed
        if (!saved) this.writeLocal();
      }
    },
    readLocal() { try { const s = localStorage.getItem(LS_KEY); return s ? JSON.parse(s) : null; } catch (e) { return this.memory; } },
    writeLocal() {
      const snap = {}; for (const t of Object.keys(TABLES)) snap[t] = db[t];
      try { localStorage.setItem(LS_KEY, JSON.stringify(snap)); } catch (e) { this.memory = JSON.parse(JSON.stringify(snap)); if (!this.warned) { this.warned = true; toast("This browser's storage is full: new photos and files will be lost when the page reloads. Connect Supabase to keep them.", true); } }
    },
    async loadAllRemote() {
      // All tables are read at the same time (one round trip instead of 22 in a row)
      const names = Object.keys(TABLES);
      const res = await Promise.all(names.map((t) => this.client.from(t).select("*").limit(5000)));
      res.forEach(({ data, error }, i) => {
        // a table added in a newer version (for example site_visits) may not exist yet: start it empty instead of stopping the app
        if (error && ["site_visits", "variations", "subcontractors", "sub_contracts", "sub_payments", "tests", "handover_items", "warranties", "events", "holidays", "announcements", "medal_awards", "weekly_reports", "work_status", "transmittals"].includes(names[i])) { console.warn(names[i] + " table missing: run the newest supabase/update SQL"); db[names[i]] = names[i] === "holidays" ? HOLIDAYS_STD.map((h) => Object.assign({}, h)) : []; this.missing = (this.missing || []).concat(names[i]); return; }
        if (error) throw new Error("Could not read table '" + names[i] + "': " + error.message + ". Did you run schema.sql in Supabase?");
        db[names[i]] = data || [];
      });
      // v64 fix: a person added to a project team twice (a double tap) is counted once everywhere (oldest row kept)
      { const seen = new Set(); db.project_members = (db.project_members || []).slice().sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || ""))).filter((m) => { const k = m.project_id + "|" + m.staff_id; if (seen.has(k)) return false; seen.add(k); return true; }); }
      // reports saved on this phone without internet stay visible until they are sent
      outbox().forEach((it) => { if (db[it.t] && !db[it.t].some((x) => x.id === it.row.id)) db[it.t].push(Object.assign({}, it.row, { photos: it.photos, _pending: true, created_at: it.at })); });
      setTimeout(() => flushOutbox(true), 2000);
    },
    clean(t, row) { const out = { id: row.id, created_at: row.created_at }; for (const c of Object.keys(TABLES[t])) if (c in row) out[c] = row[c] === "" && TABLES[t][c] !== "text" ? null : row[c]; return out; },
    async insert(t, row) {
      row.id = row.id || uid(); row.created_at = row.created_at || nowIso();
      const r = this.clean(t, row);
      if (this.mode === "supabase") {
        const { data, error } = await this.client.from(t).insert(r).select();
        if (error) throw new Error(error.message);
        if (data && data[0]) Object.assign(r, data[0]); // values set by the database (for example the server send time)
      }
      db[t].push(r); if (this.mode === "local") this.writeLocal();
      return r;
    },
    // Many rows of one table in one request (for example one alert per person for an announcement)
    async insertMany(t, rows) {
      const list = rows.map((row) => { row.id = row.id || uid(); row.created_at = row.created_at || nowIso(); return this.clean(t, row); });
      if (!list.length) return [];
      if (this.mode === "supabase") {
        const { data, error } = await this.client.from(t).insert(list).select();
        if (error) throw new Error(error.message);
        (data || []).forEach((d) => { const r = list.find((x) => x.id === d.id); if (r) Object.assign(r, d); });
      }
      db[t].push(...list); if (this.mode === "local") this.writeLocal();
      return list;
    },
    async update(t, id, patch) {
      const cleanPatch = {}; for (const c of Object.keys(patch)) if (c in TABLES[t]) cleanPatch[c] = patch[c] === "" && TABLES[t][c] !== "text" ? null : patch[c];
      if (this.mode === "supabase") { const { error } = await this.client.from(t).update(cleanPatch).eq("id", id); if (error) throw new Error(error.message); }
      const r = db[t].find((x) => x.id === id); Object.assign(r, cleanPatch); if (this.mode === "local") this.writeLocal();
      return r;
    },
    async remove(t, id) {
      if (this.mode === "supabase") { const { error } = await this.client.from(t).delete().eq("id", id); if (error) throw new Error(error.message); }
      db[t] = db[t].filter((x) => x.id !== id); if (this.mode === "local") this.writeLocal();
    },
    // Put the demo back to its starting data. keep.telegram keeps each person's Telegram link; keep.settings keeps permissions and alert choices.
    async reset(keep) {
      if (this.mode !== "local") throw new Error("The real company data cannot be reset."); // v26: only the browser demo resets
      keep = keep || {};
      const fresh = seed();
      const chats = {}; (db.staff || []).forEach((st) => { if (String(st.telegram_chat_id || "").trim()) chats[st.id] = st.telegram_chat_id; });
      const keptSettings = keep.settings ? (db.app_settings || []).filter((x) => x.key === "permissions" || String(x.key).startsWith("notify:")) : [];
      if (keep.settings) { const keys = new Set(keptSettings.map((x) => x.key)); fresh.app_settings = (fresh.app_settings || []).filter((x) => !keys.has(x.key)).concat(keptSettings); }
      // Public holidays are real company settings (HR keeps them up to date): Reset demo keeps HR's list and only adds missing standard days
      if ((db.holidays || []).length && fresh.holidays) { const have = new Set(db.holidays.map((h) => h.id)), days = new Set(db.holidays.map((h) => h.date));
        fresh.holidays = db.holidays.map((h) => Object.assign({}, h)).concat(fresh.holidays.filter((h) => !have.has(h.id) && !days.has(h.date))); }
      if (this.mode === "supabase") {
        const names = Object.keys(TABLES);
        const del = await Promise.all(names.map((t) => this.client.from(t).delete().neq("id", "___")));
        del.forEach(({ error }, i) => { if (error) throw new Error(names[i] + ": " + error.message); });
        // Staff first, without Telegram IDs, so the sample notifications are not sent to anyone's Telegram
        const ins = async (t) => { const rows = fresh[t].map((r) => this.clean(t, Object.assign({ created_at: nowIso() }, r, t === "staff" ? { telegram_chat_id: "" } : {}))); if (rows.length) { const { error } = await this.client.from(t).insert(rows); if (error) throw new Error(t + ": " + error.message); } };
        await ins("staff");
        await Promise.all(names.filter((t) => t !== "staff").map(ins));
        if (keep.telegram) await Promise.all(Object.entries(chats).filter(([id]) => fresh.staff.some((st) => st.id === id)).map(([id, c]) => this.client.from("staff").update({ telegram_chat_id: c }).eq("id", id)));
        await this.loadAllRemote();
      } else {
        for (const t of Object.keys(TABLES)) db[t] = fresh[t];
        if (keep.telegram) db.staff.forEach((st) => { if (chats[st.id]) st.telegram_chat_id = chats[st.id]; });
        this.writeLocal();
      }
    }
  };

  async function save(t, row, summary) { const r = await Store.insert(t, row); await log("Created", t, r.id, typeof summary === "function" ? summary(r) : summary); return r; }
  // (v23) the record as it was before the change goes with the alert, so the alert can say what happened (returned, reviewed, reopened…)
  async function patch(t, id, p, summary) { const old = byId(t, id), before = old ? JSON.parse(JSON.stringify(old)) : null; const r = await Store.update(t, id, p); await log("Updated", t, id, summary, before); return r; }
  async function log(action, tbl, record_id, summary, before) {
    if (tbl === "audit_log") return;
    try { await Store.insert("audit_log", { at: nowIso(), actor_id: state.user, action, tbl, record_id, summary: summary || "" }); } catch (e) { /* logging never blocks work */ }
    queueNotify(action, tbl, record_id, summary, before);
  }

  // ================= lookups =================
  const byId = (t, id) => (db[t] || []).find((x) => x.id === id);
  const staffName = (id) => (byId("staff", id) || {}).name || "";
  const projLabel = (id) => { const p = byId("projects", id); return p ? p.code : ""; };
  // v57: a record may carry a typed project name instead of a company project (site reports for "Other project", tasks)
  const repLabel = (r) => (r && (projLabel(r.project_id) || r.project_name)) || "";
  const repP = (d) => byId("projects", d.project_id) || (d.project_name ? { code: "", name: d.project_name } : {});
  const timeOf = (iso) => { try { return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Phnom_Penh" }); } catch (e) { return String(iso || "").slice(11, 16); } };
  const dateInPP = (iso) => { try { return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Phnom_Penh" }); } catch (e) { return String(iso || "").slice(0, 10); } };
  const supplierName = (id) => (byId("suppliers", id) || {}).name || "";
  // Staff who have left (removed by HR) stay in the records' history but are hidden from lists, pickers and alerts
  const staffNow = () => db.staff.filter((s) => !s.left_on);
  const withTag = (tag) => staffNow().filter((s) => split(s.tags).includes(tag));
  const inGroup = (g) => staffNow().filter((s) => split(s.groups).includes(g));
  const MD = () => (withTag("MD")[0] || {}).id;
  // The Project Director role was merged into Project Manager: every PM now has the former PD functions
  const PD = () => MD();

  // ================= people and permissions =================
  const state = { user: null, route: "home", tab: {}, project: "", search: "", showAll: false };
  const me = () => byId("staff", state.user) || db.staff[0];
  const groupsOf = (u) => split(u.groups);
  const hasTag = (u, t) => split(u.tags).includes(t);
  // v32: the MD is always System Admin too (decided by Jack), whatever tags older saved data still has
  const isSysAdmin = (u) => hasTag(u, "SYSADMIN") || hasTag(u, "MD");
  const isPMRole = (u) => groupsOf(u).includes("PM") || hasTag(u, "PD");
  // Who may manage a project's team and progress: the MD, any Project Manager, the system admin
  const canManageProject = (u, pid) => hasTag(u, "MD") || (pid == null ? isPMRole(u) : isPMof(u, pid)) || isSysAdmin(u); // v23: with a project, only that project's PM
  const isAdminPage = (u) => hasTag(u, "SYSADMIN") || hasTag(u, "BACKUPADMIN") || hasTag(u, "MD");

  // Permission matrix in use: the standard one, with the changes saved by the MD or system admin on top
  const LEVELS = ["none", "view", "own", "edit", "approve", "admin"];
  const MODULE_NAMES = { requests: "Requests & Approvals", people: "People", projects: "Projects & Tasks", daily: "Daily reports", docs: "Document Control", cost: "Cost & Claims",
    procurement: "Procurement", finance: "Finance", qaqc: "QA/QC & Snags", safety: "Safety", dashboard: "Management Dashboard", stock: "Stock",
    vo: "Variations", subs: "Subcontractors", handover: "Testing & Handover", svr: "Site visits (SVR)", schedule: "Schedule & Meetings" };
  const LEVEL_HELP = { none: "Hidden: the module is not in the menu", view: "See all records (in their projects), change nothing", own: "Create and see only their own records",
    edit: "Create and update records", approve: "Edit, plus approve or reject", admin: "Full control, including settings and deleting" };
  const LEVEL_PLAIN = { none: "hidden", view: "see all", own: "own records only", edit: "edit", approve: "approve", admin: "full control" };
  function permSetting() { return (db.app_settings || []).find((x) => x.key === "permissions"); }
  function PERMS_NOW() {
    const saved = (permSetting() || {}).value || {}, out = {};
    for (const m of Object.keys(PERMS_STANDARD)) { out[m] = {}; for (const g of Object.keys(GROUPS)) out[m][g] = (saved[m] && LEVELS.includes(saved[m][g])) ? saved[m][g] : PERMS_STANDARD[m][g]; }
    return out;
  }
  const canManagePerms = (u) => isSysAdmin(u) || hasTag(u, "MD");
  function level(u, mod) {
    if (isSysAdmin(u)) return "admin";
    let best = "none"; const P = PERMS_NOW();
    for (const g of groupsOf(u)) { const l = (P[mod] || {})[g] || "none"; if (LEVEL[l] > LEVEL[best]) best = l; }
    if (mod === "qaqc" && hasTag(u, "QAQC") && LEVEL[best] < LEVEL.edit) best = "edit";
    if (mod === "people" && hasTag(u, "HR")) best = "admin";
    if (mod === "procurement" && (hasTag(u, "PROC") || groupsOf(u).includes("QS"))) best = "admin"; // v51: QS full procurement access
    if (mod === "docs" && hasTag(u, "DOC")) best = "admin";
    if (mod === "schedule" && (hasTag(u, "HR") || hasTag(u, "BACKUPADMIN") || hasTag(u, "MD"))) best = "admin";
    if (mod === "schedule" && LEVEL[best] < LEVEL.own) best = "own"; // everyone keeps their own diary, even if a group is set lower
    return best;
  }
  const can = (u, mod, min) => LEVEL[level(u, mod)] >= LEVEL[min];
  const seesAll = (u, mod) => ["view", "edit", "approve", "admin"].includes(level(u, mod));

  // Which projects a person works on (null = all projects)
  // v29: Settings switch (System Admin, MD, QS): PMs see only their own projects (standard) or all projects
  const pmSeesAll = () => { const x = (db.app_settings || []).find((r) => r.key === "pm_scope"); return !!(x && x.value && x.value.mode === "all"); };
  const canSetPmScope = (u) => !!u && (isSysAdmin(u) || hasTag(u, "MD") || groupsOf(u).includes("QS"));
  function projectScope(u) {
    const g = groupsOf(u);
    if (isSysAdmin(u) || hasTag(u, "MD")) return null;   // v29: the Site Manager role is now a senior site engineer: sees only his projects
    if (g.some((x) => ["EXEC", "QS", "FIN", "ADMIN", "ENG"].includes(x))) return null;
    // v29: a PM sees only the projects they manage (the project's PM, or listed as PM in its team)
    if (isPMRole(u)) return pmSeesAll() ? null : new Set(db.projects.filter((p) => isPMof(u, p.id)).map((p) => p.id));
    if (g.includes("DESIGN")) return hasTag(u, "HEAD") ? null : new Set(db.project_members.filter((m) => m.staff_id === u.id).map((m) => m.project_id));
    if (g.includes("SITE")) return new Set(db.project_members.filter((m) => m.staff_id === u.id).map((m) => m.project_id));
    return new Set();
  }
  const inScope = (u, pid) => { const s = projectScope(u); return !pid || !s || s.has(pid); };
  const myProjects = (u) => db.projects.filter((p) => inScope(u, p.id) && !p.archived_on);   // v27: archived projects are hidden
  const archivedProjects = (u) => db.projects.filter((p) => inScope(u, p.id) && p.archived_on);
  // v23 rules: a PM acts only on their own projects (the project's PM, or listed as a PM in its team). The MD is checked separately where the MD may act.
  const projectPMs = (pid) => { const p = byId("projects", pid); if (!p) return [];
    const ids = [p.pm_id].concat(db.project_members.filter((m) => m.project_id === pid && (/project manager/i.test(m.role || "") || isPMRole(byId("staff", m.staff_id) || { groups: "", tags: "" }))).map((m) => m.staff_id));
    return ids.filter((x, i) => x && ids.indexOf(x) === i); };
  const isPMof = (u, pid) => !!(u && pid && projectPMs(pid).includes(u.id));
  // v29: who may give out tasks: anyone who can edit projects, plus the MD and QS
  const canAssignTasks = (u) => !!u && (can(u, "projects", "edit") || hasTag(u, "MD") || groupsOf(u).includes("QS"));
  // v29: who may put a subcontractor on a project: the PM of that project, the MD and QS
  const canAssignSubs = (u, pid) => !!u && (hasTag(u, "MD") || groupsOf(u).includes("QS") || (pid ? isPMof(u, pid) : isPMRole(u)));
  const isFinance = (u) => groupsOf(u).includes("FIN"); // v23 rules: only Finance marks bills, payments and invoices as paid
  // v32 (decided by Jack): the MD is also System Admin and may do EVERY step himself, with no exceptions:
  // mark Paid, approve any step of a request, PM-check any variation or claim, approve his own drawing, check twice in a row.
  const boss = (u) => !!u && hasTag(u, "MD");
  const canPayU = (u) => isFinance(u) || boss(u);
  // v51 (asked by Jack): QS, the MD and the System Admin watch procurement and may do the Procurement step themselves
  const procMon = (u) => !!u && (boss(u) || isSysAdmin(u) || isQS(u));
  const canDecideReq = (u, r) => !!u && r.status === "Pending" && (approversFor(r).includes(u.id) || boss(u)
    || (["PROC", "STORE"].includes(((r.steps || [])[r.step_index] || {}).role) && procMon(u)));
  const RULE_MSG = { notPM: "Only the Project Manager of this project (or the MD) can do this.", voPM: "Only the Project Manager of this project can do the PM check.",
    twice: "You did the previous check on this variation, so another person must do this step.", finance: "Only Finance staff can mark this as paid.",
    ownDoc: "You created this drawing, so another approver must approve it.", qaClose: "Only the QA/QC inspector, the Project Manager of this project or the MD can pass, fail or close this.",
    notYours: "This step is waiting for someone else." };

  // ================= approval engine =================
  const STEP_LABEL = { PM: "Project Manager approves", QS: "QS checks budget", MD: "MD approves (USD 500 or more)",
    PROC: "Procurement issues PO", FIN: "Finance pays", HEAD: "Line manager approves", HR: "HR records", STORE: "Store releases stock to site", LINE: "Line manager approves (MD and HR informed)" };
  // Who acts at each step, in plain words (the short codes PM, QS, HEAD… are never shown to people)
  const STEP_WHO = { PM: "Project Manager", QS: "Quantity surveyor", MD: "Managing Director", PROC: "Procurement", STORE: "Store", FIN: "Finance", HEAD: "Line manager", LINE: "Line manager", HR: "HR" };
  const stepWho = (step) => (step && (STEP_WHO[step.role] || step.label || step.role)) || "";
  const REQUEST_TYPES = ["Material", "Purchase", "Payment", "Petty cash", "Leave", "Overtime"];
  const MONEY_TYPES = ["Material", "Purchase", "Payment", "Petty cash"];

  function buildSteps(type, amount, opts) {
    const big = Number(amount) >= APPROVAL_LIMIT;
    let roles;
    if (type === "Material" && opts && !opts.order) roles = ["PM", "STORE"];
    else if (type === "Material" || type === "Purchase") roles = ["PM", "QS"].concat(big ? ["MD"] : [], ["PROC"]);
    else if (type === "Payment") roles = ["PM", "QS"].concat(big ? ["MD"] : [], ["FIN"]);
    else if (type === "Petty cash") roles = ["PM"].concat(big ? ["MD"] : [], ["FIN"]);
    else if (type === "Overtime") roles = ["LINE"]; // approved by the line manager only; executives and HR are informed and can view
    else roles = ["HEAD", "HR"];
    return roles.map((role) => ({ role, label: role === "PROC" && type === "Material" ? "Procurement releases stock and orders the rest" : STEP_LABEL[role] }));
  }

  function headOf(id) {
    const u = byId("staff", id); if (!u) return [MD()];
    const g = groupsOf(u);
    if (hasTag(u, "MD")) return [];
    if (isPMRole(u) || hasTag(u, "HEAD")) return [MD()];
    if (hasTag(u, "SITEMGR") || g.includes("ENG")) return [MD()];
    if (g.includes("SITE")) {
      const m = db.project_members.find((x) => x.staff_id === id); const p = m && byId("projects", m.project_id);
      return [p ? p.pm_id : ((withTag("SITEMGR")[0] || {}).id || MD())];
    }
    if (g.includes("DESIGN")) return inGroup("DESIGN").filter((s) => hasTag(s, "HEAD")).map((s) => s.id);
    if (g.includes("QS")) return inGroup("QS").filter((s) => hasTag(s, "HEAD")).map((s) => s.id);
    if (g.includes("FIN")) return withTag("FINMGR").map((s) => s.id);
    return [MD()];
  }

  function approversFor(req, step) {
    step = step || (req.steps || [])[req.step_index];
    if (!step) return [];
    let ids = [];
    const p = byId("projects", req.project_id);
    switch (step.role) {
      case "PM": ids = p ? projectPMs(p.id) : headOf(req.requester_id); if (ids.includes(req.requester_id)) ids = [PD()]; break;
      case "QS": { const qsTeam = req.project_id ? db.project_members.filter((m) => m.project_id === req.project_id && groupsOf(byId("staff", m.staff_id) || { groups: "" }).includes("QS")).map((m) => m.staff_id) : [];
        ids = qsTeam.length ? qsTeam : inGroup("QS").map((s) => s.id); break; }
      case "MD": ids = [MD()]; break;
      case "PROC": case "STORE": ids = withTag("PROC").map((s) => s.id); break;
      case "FIN": ids = inGroup("FIN").map((s) => s.id); break;
      case "HEAD": ids = headOf(req.requester_id); break;
      // line manager: site staff answer to the project's PM; office teams (design, engineering, QS, finance, admin) to their own head
      case "LINE": { const rq = byId("staff", req.requester_id) || { groups: "" };
        ids = p && groupsOf(rq).includes("SITE") ? [p.pm_id] : headOf(req.requester_id); if (ids.includes(req.requester_id)) ids = headOf(req.requester_id); break; }
      case "HR": ids = withTag("HR").map((s) => s.id); break;
    }
    ids = ids.filter((x) => x && x !== req.requester_id);
    return ids.length ? ids : [MD()];
  }
  const waitingOn = (req) => approversFor(req).map(staffName).join(", ");
  const waitDays = (r) => daysSince(((r.history || [])[(r.history || []).length - 1] || {}).at || r.created_at || nowIso());
  const myApprovals = (u) => db.requests.filter((r) => r.status === "Pending" && approversFor(r).includes(u.id));

  async function decide(req, approve, note, extra) {
    extra = extra || {};
    const u = me();
    const step = req.steps[req.step_index];
    if (!canDecideReq(u, req)) throw new Error(RULE_MSG.notYours);
    const history = (req.history || []).concat([{ at: nowIso(), by: u.id, action: approve ? "Approved" : "Rejected", note: note || "" }]);
    if (!approve) { await patch("requests", req.id, { status: "Rejected", history }, req.ref_no + " rejected"); return; }
    const notes = [];
    // v70 (asked by Jack): Procurement checks stock first for every item (extra.split = [{from_stock}] per item), what the
    // stores have is released, the rest is ordered. The PO is made with no supplier and no typed price: its amount comes
    // from the unit rates already approved on the request. The request is then tracked: Ordered → Delivered to site.
    if (step.role === "PROC" && Array.isArray(extra && extra.split) && (req.items || []).length) {
      req = Object.assign({}, req, { items: req.items.map((x, i) => { const q = Number(x.qty) || 0, f = Math.max(0, Math.min(q, Number((extra.split[i] || {}).from_stock) || 0));
        return Object.assign({}, x, { from_stock: x.item_id ? f : 0, to_order: q - (x.item_id ? f : 0) }); }) });
    }
    if (step.role === "STORE" || (step.role === "PROC" && (req.items || []).length)) {
      const rel = await releaseStock(req, u); if (rel.length) notes.push("Released from stock: " + rel.join("; "));
    }
    let proc = null;
    if (step.role === "STORE") proc = "Released from stock";
    if (step.role === "PROC") {
      const lines = (req.items || []).filter((x) => x.to_order > 0).map((x) => ({ item_id: x.item_id, name: x.name, unit: x.unit, qty: x.to_order, unit_cost: x.unit_cost }));
      if (!(req.items || []).length || lines.length) {
        const poAmt = lines.length ? Math.round(sum(lines, (x) => (Number(x.qty) || 0) * (Number(x.unit_cost) || 0)) * 100) / 100 : Number(req.amount) || 0;
        const po = await createPO({ request_id: req.id, project_id: req.project_id, supplier_id: "", cost_category: reqCat(req), description: lines.length ? lines.map((x) => x.name + " x" + x.qty).join(", ").slice(0, 120) : req.title,
          amount: poAmt, items: lines });
        notes.push(po.po_no + " ordered"); proc = "Ordered";
      } else proc = "Released from stock";
    }
    if (notes.length) history[history.length - 1].note = [note].concat(notes).filter(Boolean).join(" · ");
    if (step.role === "FIN") {
      await save("invoices", { inv_no: nextNo("invoices", "inv_no", "AP-"), direction: "Payable", project_id: req.project_id, party: staffName(req.requester_id) + " (" + req.type + ")",
        source_type: "request", source_id: req.id, amount: req.amount, due_date: today(), status: "Paid", paid_at: nowIso(), cost_category: reqCat(req),
        supplier_id: String(req.pay_to || "").startsWith("sup:") ? req.pay_to.slice(4) : "", sub_id: String(req.pay_to || "").startsWith("sub:") ? req.pay_to.slice(4) : "" }, "Paid " + req.ref_no);
    }
    const next = req.step_index + 1;
    await patch("requests", req.id, Object.assign({ step_index: next, status: next >= req.steps.length ? "Approved" : "Pending", history }, proc ? { proc_status: proc, items: req.items } : {}), req.ref_no + " approved: " + step.label);
  }

  // the next number for this prefix only (AP and AR count separately). The database checks it again when saving
  // (update-v29.sql), so two people saving at the same moment never get the same number.
  function nextNo(t, field, prefix) {
    const n = db[t].filter((r) => String(r[field] || "").startsWith(prefix)).map((r) => parseInt(String(r[field] || "").slice(prefix.length).replace(/\D/g, ""), 10) || 0);
    return prefix + String((n.length ? Math.max.apply(null, n) : 0) + 1).padStart(4, "0");
  }

  // ================= v29: project costs =================
  // Budget: the project's total cost budget split over the cost lines by a percentage (company standard, or changed per project).
  // Actual: every supplier/subcontractor bill and paid request on the project (from Finance), plus expenses QS adds.
  // Committed: orders issued but not billed yet. Forecast = Actual + Committed.
  // v29: the budget is the project's BOQ sections. QS or the MD picks the sections (standard list or their own name) and types
  // the cost amount of each, and can update them any time. Every bill, PO, request and expense is booked to one section.
  const BOQ_DEFAULT = ["Preliminaries", "Structure works", "Architectural works", "MEP", "ELV", "Landscape"];
  const NO_SECTION = "Not in a BOQ section";
  const settingVal = (key) => { const x = (db.app_settings || []).find((r) => r.key === key); return x ? x.value : null; };
  async function putSetting(key, value, summary) {
    const x = (db.app_settings || []).find((r) => r.key === key), row = { key, value, updated_by: state.user, updated_at: nowIso() };
    if (x) await patch("app_settings", x.id, row, summary); else await save("app_settings", Object.assign({ id: "set-" + key }, row), summary);
  }
  // the project's BOQ sections (a removed section keeps its row with no budget, so its history stays)
  const boqRows = (pid) => db.cost_lines.filter((c) => c.project_id === pid).sort((a, b) => {
    const ia = BOQ_DEFAULT.indexOf(a.category), ib = BOQ_DEFAULT.indexOf(b.category);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || String(a.created_at || "").localeCompare(String(b.created_at || "")) || String(a.category).localeCompare(String(b.category)); });
  const boqSections = (pid) => boqRows(pid).filter((c) => c.budget != null && c.budget !== "").map((c) => c.category);
  const sectionOptions = (pid) => { const s = pid ? boqSections(pid) : []; return (s.length ? s : BOQ_DEFAULT).concat([NO_SECTION]); };
  const reqCat = (r) => (r && r.cost_category) || "";
  function billCat(i) {
    if (i.cost_category) return i.cost_category;
    if (i.source_type === "sub_payment") { const x = byId("sub_payments", i.source_id), k = x && byId("sub_contracts", x.contract_id); return (k && k.boq_section) || ""; }
    if (i.source_type === "retention") return (byId("sub_contracts", i.source_id) || {}).boq_section || "";
    if (i.source_type === "po") { const po = byId("purchase_orders", i.source_id); return (po && po.cost_category) || reqCat(po && byId("requests", po.request_id)); }
    if (i.source_type === "request") return reqCat(byId("requests", i.source_id));
    return "";
  }
  const poCat = (o) => o.cost_category || reqCat(byId("requests", o.request_id));
  // who the money went to: a supplier, a subcontractor, or someone else (staff for petty cash)
  function billParty(i) {
    let sup = i.supplier_id || "", sub = i.sub_id || "";
    if (!sup && i.source_type === "po") sup = (byId("purchase_orders", i.source_id) || {}).supplier_id || "";
    if (!sub && i.source_type === "sub_payment") { const x = byId("sub_payments", i.source_id), k = x && byId("sub_contracts", x.contract_id); sub = (k && k.sub_id) || ""; }
    if (!sub && i.source_type === "retention") sub = (byId("sub_contracts", i.source_id) || {}).sub_id || "";
    if (!sup && !sub && i.source_type === "request") { const r = byId("requests", i.source_id) || {}; const t = String(r.pay_to || ""); if (t.startsWith("sup:")) sup = t.slice(4); if (t.startsWith("sub:")) sub = t.slice(4); }
    return { supplier_id: sup, sub_id: sub, name: sup ? supplierName(sup) : sub ? ((byId("subcontractors", sub) || {}).name || i.party) : i.party };
  }
  const projectBills = (pid) => db.invoices.filter((i) => i.direction === "Payable" && i.project_id === pid);
  const poBilled = (po) => db.invoices.some((i) => i.source_type === "po" && i.source_id === po.id);
  // Budget, Actual (bills), Committed (orders not billed yet) and Forecast for each BOQ section; spending booked to no
  // section (or a section not in this project's BOQ) shows on its own line so nothing is lost
  function costLinesOf(pid) {
    const secs = boqRows(pid).filter((c) => c.budget != null && c.budget !== ""), names = secs.map((c) => c.category), bills = projectBills(pid);
    const open = db.purchase_orders.filter((o) => o.project_id === pid && o.status !== "Paid" && !poBilled(o));
    const inSec = (c) => (x) => (c === NO_SECTION ? !names.includes(x) : x === c);
    const line = (c, budget, id) => { const actual = sum(bills.filter((i) => inSec(c)(billCat(i))), (i) => i.amount), committed = sum(open.filter((o) => inSec(c)(poCat(o))), (o) => o.amount);
      return { id, category: c, budget, actual, committed, forecast: actual + committed }; };
    const out = secs.map((c) => line(c.category, Number(c.budget) || 0, c.id)), rest = line(NO_SECTION, 0, "");
    if (rest.actual || rest.committed) out.push(rest);
    return out;
  }
  // the "BOQ section" dropdown follows the chosen project
  function wireSections(m) {
    const ps = m.querySelector('select[name="project_id"]'), cs = m.querySelector('select[name="cost_category"]');
    if (!ps || !cs) return;
    const fill = () => { const cur = cs.value, opts = sectionOptions(ps.value);
      cs.innerHTML = opts.map((o) => `<option value="${esc(o === NO_SECTION ? "" : o)}"${o === cur ? " selected" : ""}>${esc(o)}</option>`).join("");
      if (typeof translateNow === "function") translateNow(cs); };
    ps.addEventListener("change", fill); fill();
  }
  const canSetBudget = (u) => !!u && (hasTag(u, "MD") || groupsOf(u).includes("QS"));
  const canAddExpense = (u) => !!u && groupsOf(u).includes("QS");
  // "Paid to" choices: every supplier and subcontractor
  const partyOptions = () => db.suppliers.slice().sort((a, b) => String(a.name).localeCompare(String(b.name))).map((x) => ["sup:" + x.id, x.name + " · supplier"])
    .concat(db.subcontractors.filter((x) => x.status !== "Inactive").sort((a, b) => String(a.name).localeCompare(String(b.name))).map((x) => ["sub:" + x.id, x.name + " · subcontractor"]));

  async function createPO(o) {
    const recent = o.supplier_id ? db.purchase_orders.filter((p) => p.supplier_id === o.supplier_id && p.project_id === o.project_id && daysSince(p.created_at || nowIso()) <= 7) : [];
    const total = sum(recent, (p) => p.amount) + Number(o.amount);
    const flag = Number(o.amount) < APPROVAL_LIMIT && recent.length > 0 && total >= APPROVAL_LIMIT;
    const po = await save("purchase_orders", Object.assign({ po_no: nextNo("purchase_orders", "po_no", "PO-"), status: "Ordered", split_flag: flag,
      delivered_note: "", delivered_photo: "", delivered_by: "", delivered_at: null }, o), "PO for " + (supplierName(o.supplier_id) || o.description));
    if (flag) {
      toast("Possible split order: this supplier has " + money(total) + " on this project in 7 days. Flagged for the MD.", true);
      const md = MD(); // (v23) the MD really gets the alert now
      if (md && md !== state.user) await insertNotes([noteRow(md, state.user, "purchase_orders", po.id, { kind: "action", ref: po.po_no, project: projFull(po.project_id), amount: money(po.amount),
        title: po.po_no + " · Possible split order: please check", title_km: po.po_no + " · អាចជាការបញ្ជាទិញបំបែកជាច្រើនដង៖ សូមពិនិត្យ",
        body: supplierName(po.supplier_id) + " has " + money(total) + " on this project in 7 days", body_km: supplierName(po.supplier_id) + " មាន " + money(total) + " លើគម្រោងនេះក្នុង 7 ថ្ងៃ" }, nowIso())]);
    }
    return po;
  }

  // ================= photos =================
  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => {
        const max = 1000, k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.55));
      };
      img.onerror = reject; img.src = url;
    });
  }

  // ================= files (photos and PDFs) =================
  // Browser demo: files are kept inside the record. Supabase: files go to Storage and the record keeps the link.
  const BUCKET = "gid-demo-files";
  // v29: when the System Admin has connected OneDrive (Settings → File storage), files go to the owner's OneDrive through
  // the secure helper (Supabase function gid-files, which holds the Microsoft key). The record keeps "od:<file id>";
  // showing it asks the helper for a short private link, only for signed-in staff.
  const FILES_FN = () => String((window.GID_CONFIG || {}).SUPABASE_URL || "").replace(/\/$/, "") + "/functions/v1/gid-files";
  const sessionToken = () => (AUTH().mode === "account" && AUTH().token) || "";
  // v30: Google Drive (mode "gdrive", records keep "gd:<id>") works the same way; OneDrive stays for later
  const oneDriveOn = () => Store.mode === "supabase" && !!sessionToken() && ["onedrive", "gdrive"].includes((settingVal("files_store") || {}).mode);
  let UPLOAD_PROJECT = "";   // the project of the form being saved, so files land in that project's folder
  const UPLOAD_FOLDER = { defect: "QA-QC", inspection: "QA-QC", safety: "Safety", site: "Daily reports", design: "Daily reports", svr: "Site visits", vo: "Variations", test: "Testing", handover: "Handover", warranty: "Handover", sub: "Subcontractors" };
  const ROUTE_FOLDER = { docs: "Drawings", qaqc: "QA-QC", safety: "Safety", daily: "Daily reports", svr: "Site visits", vo: "Variations", subs: "Subcontractors", handover: "Handover", procurement: "Deliveries", projects: "Project files" };
  async function filesCall(path, opts) {
    const r = await fetch(FILES_FN() + path, Object.assign({ method: "POST" }, opts, { headers: Object.assign({ "x-gid-session": sessionToken() }, (opts || {}).headers || {}) }));
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.message || "File storage is not reachable. Try again.");
    return j;
  }
  // v34: send a site report (text in the client-group layout + its photos) to the reporter's own Telegram chat with the
  // GID bot, so he can forward it to the client group instead of writing it twice. Only to the person who sent it.
  const hasTg = (u) => !!u && !!String(u.telegram_chat_id || "").trim();
  // demo (local mode): nothing can reach the real bot, so everyone gets the option and sees a preview of the Telegram message
  // v37 (asked by Jack): the sender, QS and the MD can correct a site report (location, project, date and session stay locked)
  const canEditReport = (u, d) => !!u && !!d && d.kind !== "Design" && (d.author_id === u.id || (!d._pending && (boss(u) || groupsOf(u).includes("QS"))));
  const canTg = (u) => hasTg(u) || (!!u && Store.mode !== "supabase");
  const tgPrefKey = (u) => "gid-report-tg-" + u.id;
  const tgPref = (u) => { try { return localStorage.getItem(tgPrefKey(u)) !== "0"; } catch (e) { return true; } };
  // demo: show the exact message the GID bot would send (same text builder as the server)
  async function tgPreview(id) {
    const r = byId("daily_reports", id); if (!r) return;
    let text = "";
    try { const m = await import("./supabase/functions/gid-files/report_text.js?v=" + (window.GID_VERSION || "")); text = r.kind === "Design" ? m.designText(r, Object.fromEntries(db.projects.map((p) => [p.id, p])), byId("staff", r.author_id) || {}) : m.reportText(r, byId("projects", r.project_id) || {}, byId("staff", r.author_id) || {}); }
    catch (e) { toast("In the real system the report and its photos are sent to your Telegram."); return; }
    const photos = (r.photos || []).filter((x) => /^(data:|https?:|blob:)/.test(String(x)));
    openModal("Telegram preview", `<p class="muted small">Demo: in the real system the GID bot sends this message and the photos to your own Telegram. You forward both to the client group.</p>
      <div class="tg-prev"><div class="tg-bubble">${esc(text)}</div>${photos.length ? `<div class="tg-album">${photos.slice(0, 10).map((x, i) => `<img src="${esc(x)}" alt="Photo ${i + 1}">`).join("")}</div>` : ""}</div>
      <div class="form-actions">${btn("Copy text", async () => { try { await navigator.clipboard.writeText(text); toast("Copied"); } catch (e) { toast("Could not copy", true); } })}${btn("Close", modalBack, "primary")}</div>`);
  }
  // v49: one tap = one send. While a report is being sent, more taps are ignored and the button shows "Sending…"
  const TG_BUSY = new Set();
  async function reportToTelegram(id, quiet, el) {
    if (Store.mode !== "supabase" || !sessionToken()) { if (!quiet) tgPreview(id); return; }
    if (TG_BUSY.has(id)) { if (!quiet) toast("Already sending this report to your Telegram…"); return; }
    TG_BUSY.add(id);
    const b = el && el.closest ? el.closest("button") : null, label = b ? b.textContent : "";
    if (b) { b.disabled = true; b.textContent = "Sending…"; }
    if (!quiet) toast("Sending to your Telegram…");
    try {
      const j = await filesCall("/report-telegram", { headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
      if (!quiet) toast(j.already ? "Already sent a moment ago. Check your Telegram." : "Report sent to your Telegram" + (j.photos ? " with " + j.photos + " photo" + (j.photos === 1 ? "" : "s") : "") + ". Forward it to the client group.");
    } catch (e) { toast("Could not send to Telegram: " + e.message, true); }
    finally { TG_BUSY.delete(id); if (b && b.isConnected) { b.disabled = false; b.textContent = label; } }
  }
  // ================= v62 big files (asked by Jack): documents up to 500 MB =================
  // With Google Drive on, a document file goes straight from this phone or computer to Google Drive in 8 MB pieces
  // (a resumable upload session opened by the gid-files helper). The file is never read into memory as a whole.
  const BIG_MAX = 500 * 1024 * 1024, BIG_CHUNK = 8 * 1024 * 1024; // pieces: a multiple of 256 KB, as Google asks
  const bigUploadOn = () => Store.mode === "supabase" && !!sessionToken() && (settingVal("files_store") || {}).mode === "gdrive";
  const PICKED = new Map();
  function pickBig(file) {
    if (file.type && file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) throw new Error("Please choose a PDF file.");
    if (file.size > BIG_MAX) throw new Error("This PDF is " + (file.size / 1048576).toFixed(0) + " MB. The limit is 500 MB.");
    if (!file.size) throw new Error("The file is empty.");
    const k = "pick:" + uid(); PICKED.set(k, file); return k;
  }
  const uploadFolderFor = (name) => { const nm = String(name || "file").replace(/[^\w.-]+/g, "_"), kind = nm.replace(/[-.].*$/, "").toLowerCase();
    return [projLabel(UPLOAD_PROJECT) || "General", UPLOAD_FOLDER[kind] || ROUTE_FOLDER[state.route] || "Files", today().slice(0, 7)].join("/"); };
  function upBar(text, pct) {
    let el = document.getElementById("upbar");
    if (text == null) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "upbar"; el.setAttribute("role", "status"); el.innerHTML = "<b></b><span><i></i></span>"; document.body.appendChild(el); }
    el.querySelector("b").textContent = text; el.querySelector("i").style.width = Math.max(2, Math.min(100, pct || 0)) + "%";
    if (typeof translateNow === "function") translateNow(el);
  }
  async function uploadBig(file, name, folder, call) {
    if (!file) throw new Error("The file was not found. Choose it again.");
    const C = call || filesCall, size = file.size, mb = (n) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0);
    const nm = today() + "-" + uid().slice(0, 6) + "-" + String(name || file.name || "file").replace(/[^\w.-]+/g, "_");
    const s = await C("/upload-start", { headers: { "content-type": "application/json" }, body: JSON.stringify({ name: nm, folder, size, type: file.type || "application/pdf" }) });
    let at = 0, done = null, tries = 0;
    upBar("Uploading " + (name || file.name) + " · 0%", 0);
    try {
      while (!done) {
        const end = Math.min(at + BIG_CHUNK, size), part = file.slice(at, end);
        let r;
        try { r = await fetch(s.url, { method: "PUT", headers: { "content-range": `bytes ${at}-${end - 1}/${size}` }, body: part }); }
        catch (e) { if (++tries > 5) throw new Error("The upload stopped (no internet). Try again."); await new Promise((ok) => setTimeout(ok, 1500 * tries)); continue; }
        if (r.status === 200 || r.status === 201) { done = await r.json().catch(() => ({})); break; }
        if (r.status === 308) { const rg = r.headers.get("range"); at = rg ? Number(rg.split("-")[1]) + 1 : end; tries = 0; }
        else if (r.status >= 500 && ++tries <= 5) { await new Promise((ok) => setTimeout(ok, 1500 * tries)); continue; }
        else throw new Error("Google Drive did not take the file (" + r.status + "). Try again.");
        upBar("Uploading " + (name || file.name) + " · " + Math.floor(at * 100 / size) + "% (" + mb(at) + " of " + mb(size) + " MB)", at * 100 / size);
      }
      if (!done || !done.id) throw new Error("The upload did not finish. Try again.");
      upBar("Uploading " + (name || file.name) + " · 100%", 100);
      const j = await C("/upload-done", { headers: { "content-type": "application/json" }, body: JSON.stringify({ id: done.id, folder, name: nm }) });
      return j.ref || "gd:" + done.id;
    } finally { setTimeout(() => upBar(null), 600); }
  }
  window.GID_TEST_UPLOAD = (file, name, folder, call) => Store.mode === "local" ? uploadBig(file, name, folder, call) : Promise.reject(new Error("tests only")); // the browser demo has no Google Drive
  async function storeFile(dataUrl, name) {
    if (String(dataUrl || "").startsWith("pick:")) return await uploadBig(PICKED.get(String(dataUrl)), name, uploadFolderFor(name));
    if (!dataUrl || Store.mode !== "supabase" || !String(dataUrl).startsWith("data:")) return dataUrl || "";
    const blob = await (await fetch(dataUrl)).blob();
    if (oneDriveOn()) {
      const nm = String(name || "file").replace(/[^\w.-]+/g, "_"), kind = nm.replace(/[-.].*$/, "").toLowerCase();
      const folder = [projLabel(UPLOAD_PROJECT) || "General", UPLOAD_FOLDER[kind] || ROUTE_FOLDER[state.route] || "Files", today().slice(0, 7)].join("/");
      const j = await filesCall("/upload", { headers: { "content-type": blob.type || "application/octet-stream", "x-file-name": today() + "-" + uid().slice(0, 6) + "-" + nm, "x-folder": folder }, body: blob });
      return j.ref || "od:" + j.id;
    }
    const path = today() + "/" + uid() + "-" + String(name || "file").replace(/[^\w.-]+/g, "_");
    const { error } = await Store.client.storage.from(BUCKET).upload(path, blob, { contentType: blob.type });
    if (error) throw new Error("Upload failed: " + error.message);
    return Store.client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }
  // od: references → short private links (cached for 25 minutes), for pictures, links and backgrounds on screen and in PDFs
  const OD_CACHE = new Map(); // full reference ("od:…" or "gd:…") → { url, exp }
  const isRef = (r) => /^(od|gd):/.test(String(r || ""));
  async function resolveRefs(refs) {
    const now = Date.now(), need = [...new Set(refs.map(String).filter(isRef))].filter((r) => !(OD_CACHE.get(r) && OD_CACHE.get(r).exp > now));
    if (need.length && sessionToken()) { try {
      const ids = need.filter((r) => r.startsWith("od:")).map((r) => r.slice(3));
      const j = await filesCall("/sign", { headers: { "content-type": "application/json" }, body: JSON.stringify({ ids, refs: need }) });
      need.forEach((r) => { const url = (j.urls || {})[r] || (r.startsWith("od:") && (j.urls || {})[r.slice(3)]); if (url) OD_CACHE.set(r, { url, exp: now + 25 * 60000 }); });
    } catch (e) { /* shown as a broken picture; tried again next time */ } }
  }
  const odUrl = (ref) => { const c = OD_CACHE.get(String(ref)); return c ? c.url : ""; };
  async function resolveRef(url) { if (!isRef(url)) return url; await resolveRefs([url]); return odUrl(url) || url; }
  async function resolveRefsIn(root) {
    const els = [...root.querySelectorAll('[src^="od:"], [href^="od:"], [style*="od:"], [src^="gd:"], [href^="gd:"], [style*="gd:"]')];
    if (!els.length) return;
    const refs = []; const bg = /url\((['"]?)((?:od|gd):[^'")]+)\1\)/g;
    els.forEach((el) => { ["src", "href"].forEach((a) => { const v = el.getAttribute(a); if (isRef(v)) refs.push(v); }); let m; const st = el.getAttribute("style") || ""; while ((m = bg.exec(st))) refs.push(m[2]); });
    await resolveRefs(refs);
    els.forEach((el) => { ["src", "href"].forEach((a) => { const v = el.getAttribute(a); if (isRef(v) && odUrl(v)) el.setAttribute(a, odUrl(v)); });
      const st = el.getAttribute("style") || ""; if (/(od|gd):/.test(st)) el.setAttribute("style", st.replace(bg, (all, q, ref) => (odUrl(ref) ? "url('" + odUrl(ref) + "')" : all))); });
  }
  if (typeof MutationObserver !== "undefined") {
    let odQ = 0;
    new MutationObserver(() => { if (!odQ) odQ = setTimeout(() => { odQ = 0; resolveRefsIn(document.body).catch(() => {}); }, 30); }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "href", "style"] });
  }
  async function storeFiles(list, prefix, onStep) {
    // v33: each photo is tried up to 3 times (weak site signal). If it still fails, the error carries the photos already
    // uploaded (err.partial), so a report kept on the phone does not upload them a second time.
    const out = (list || []).slice();
    for (let i = 0; i < out.length; i++) {
      if (onStep) onStep(i + 1, out.length);
      for (let tryNo = 1; ; tryNo++) {
        try { out[i] = await storeFile(out[i], prefix + "-" + (i + 1) + ".jpg"); break; }
        catch (e) { if (tryNo >= 3 || !isNetErr(e)) { e.partial = out.slice(); throw e; } await new Promise((r) => setTimeout(r, 1500 * tryNo)); }
      }
    }
    return out;
  }
  // ---------- OUTBOX: site reports made with no internet ----------
  // The report (with its photos) is kept on the phone and sent by itself when the signal comes back.
  // The time and GPS place are those of the moment the report was made, so it is not counted late because it uploaded late.
  const OUTBOX_KEY = "gid-outbox";
  const outbox = () => { try { return JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]"); } catch (e) { return []; } };
  const setOutbox = (l) => { try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(l)); return true; } catch (e) { toast("The phone's storage is full. Free some space, then try again.", true); return false; } };
  const isNetErr = (e) => !navigator.onLine || /failed to fetch|networkerror|load failed|network request failed|fetch failed|timeout/i.test(String((e && e.message) || e));
  const offlineNow = () => Store.mode === "supabase" && !navigator.onLine;
  function queueOffline(t, row, photos, summary) {
    const id = row.id || uid(), item = { qid: uid(), t, row: Object.assign({}, row, { id }), photos: photos || [], summary, at: nowIso(), by: state.user };
    const l = outbox(); l.push(item); if (!setOutbox(l)) throw new Error("Could not save on this phone.");
    // show it in the app straight away, marked as waiting
    (db[t] = db[t] || []).push(Object.assign({}, item.row, { photos: item.photos, _pending: true, created_at: item.at }));
    return db[t][db[t].length - 1];
  }
  let flushing = false;
  async function flushOutbox(quiet) {
    if (flushing || Store.mode !== "supabase" || !navigator.onLine || !state.user) return 0; // (v23) only once someone is signed in
    const l = outbox(); if (!l.length) return 0;
    flushing = true; let sent = 0;
    try {
      for (const it of l.slice()) {
        if (it.by && it.by !== state.user) continue; // another person's queued report waits until they sign in on this phone
        try {
          const photos = await storeFiles(it.photos, it.t === "daily_reports" ? "site" : "file");
          const row = Object.assign({}, it.row, { photos }); delete row._pending;
          const local = (db[it.t] || []).findIndex((x) => x.id === row.id); if (local >= 0) db[it.t].splice(local, 1);
          await save(it.t, row, it.summary);
          setOutbox(outbox().filter((x) => x.qid !== it.qid)); sent++;
          if (it.tg && it.t === "daily_reports") reportToTelegram(row.id, true);
        } catch (e) { if (isNetErr(e)) break; console.warn("outbox item failed", e); }
      }
    } finally { flushing = false; }
    if (sent) { render(); if (!quiet) toast(sent === 1 ? "1 saved report was sent." : sent + " saved reports were sent."); }
    return sent;
  }
  window.addEventListener("online", () => setTimeout(() => flushOutbox(), 1500));
  setInterval(() => { if (outbox().length) flushOutbox(true); }, 60000);
  function outboxBar() {
    const l = outbox(); if (!l.length) return "";
    return `<div class="queue" role="status"><span class="sigdot"></span><span><b>${l.length} waiting to send</b><small>${esc(l.map((x) => x.label || x.summary).slice(0, 2).join(" · "))}${navigator.onLine ? " · sending…" : " · no internet"}</small></span>${navigator.onLine ? `<button class="btn small" data-act="${act(() => flushOutbox())}">Send now</button>` : ""}</div>`;
  }
  window.addEventListener("offline", () => { if (typeof render === "function") render(); });

  function readPdf(file) {
    const max = (Store.mode === "supabase" ? 20 : 1.5) * 1024 * 1024;
    if (file.type && file.type !== "application/pdf") return Promise.reject(new Error("Please choose a PDF file."));
    if (file.size > max) return Promise.reject(new Error("This PDF is " + (file.size / 1048576).toFixed(1) + " MB. The " + (Store.mode === "supabase" ? "limit is 20 MB." : "browser demo keeps files up to 1.5 MB; connect Supabase for larger drawings.")));
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error("Could not read the PDF.")); r.readAsDataURL(file); });
  }
  const blobCache = {};
  function fileHref(url) {
    if (!url) return "";
    if (!String(url).startsWith("data:")) return url;
    if (blobCache[url]) return blobCache[url];
    try { const [h, b] = url.split(","); const bin = atob(b); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); return (blobCache[url] = URL.createObjectURL(new Blob([arr], { type: h.slice(5).split(";")[0] }))); } catch (e) { return url; }
  }

  // ================= PDF photo report (English or Khmer) =================
  // The report is laid out as HTML, drawn page by page with html2canvas and saved with jsPDF, so Khmer script is shaped correctly.
  const PDF_LIBS = ["https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js", "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"];
  const loaded = {};
  function loadScript(src) {
    return loaded[src] || (loaded[src] = new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error("Could not load the PDF tool. Check the internet connection.")); }; document.head.appendChild(s); }));
  }
  const RT = {
    en: { title: "Site Daily Photo Report", no: "No.", submitted: "SUBMITTED", project: "Project", date: "Date", client: "Client", session: "Session", location: "Location", weather: "Weather",
      by: "Reported by", pm: "Project Manager", workers: "WORKERS ON SITE", workersM: "WORKERS ARRIVED", workersO: "WORKERS ON OVERTIME", progress: "PROJECT PROGRESS", photos: "PHOTOS", issuesK: "OPEN ISSUES",
      trades: "Workers by trade", trade: "Trade / company", count: "Workers", total: "Total", morning: "Morning report today", subm: "Submitted", arrived: "Workers arrived", planned: "Planned today", otTonight: "Overtime report",
      done: "Work done today", doneO: "Work done during overtime", notes: "Notes", issues: "Site issues and delays", noIssues: "No issues reported.", planT: "Plan for tomorrow", planD: "Plan for today", reason: "Reason for overtime",
      ot: "Overtime", otTime: "Overtime hours", materials: "Materials today", issued: "Issued", received: "Received", none: "None", safety: "Safety", safetyNote: "Safety briefing", prepared: "Prepared by",
      reviewed: "Reviewed by", waiting: "Waiting for review", inSystem: "Submitted in GID system", fills: "Fills in when the report is marked reviewed", sitePhotos: "Site photos", generated: "GID Management System · generated",
      page: (a, b) => "Page " + a + " of " + b, cont: "continued", nPhotos: (n) => n + " photo" + (n === 1 ? "" : "s"), yes: "Yes", no2: "No",
      sessions: { Morning: "MORNING", "End of day": "END OF DAY", Overtime: "OVERTIME" }, sessionLong: { Morning: "Morning report", "End of day": "End of day (5 PM report)", Overtime: "Overtime report" },
      weatherMap: {}, unit: "", locCheck: "Location check", locMap: {}, late: "Late", fromPin: "from the site pin" },
    km: { title: "របាយការណ៍ប្រចាំថ្ងៃការដ្ឋាន", no: "លេខ", submitted: "ដាក់ជូនម៉ោង", project: "គម្រោង", date: "កាលបរិច្ឆេទ", client: "ម្ចាស់គម្រោង", session: "ប្រភេទរបាយការណ៍", location: "ទីតាំង", weather: "អាកាសធាតុ",
      by: "រាយការណ៍ដោយ", pm: "អ្នកគ្រប់គ្រងគម្រោង", workers: "កម្មករនៅការដ្ឋាន", workersM: "កម្មករមកដល់", workersO: "កម្មករថែមម៉ោង", progress: "វឌ្ឍនភាពគម្រោង", photos: "រូបថត", issuesK: "បញ្ហាមិនទាន់ដោះស្រាយ",
      trades: "ចំនួនកម្មករតាមផ្នែកការងារ", trade: "ផ្នែកការងារ / ក្រុមហ៊ុន", count: "ចំនួន (នាក់)", total: "សរុប", morning: "របាយការណ៍ពេលព្រឹកថ្ងៃនេះ", subm: "ម៉ោងដាក់ជូន", arrived: "កម្មករមកដល់", planned: "ផែនការថ្ងៃនេះ", otTonight: "ការងារថែមម៉ោង",
      done: "ការងារដែលបានធ្វើថ្ងៃនេះ", doneO: "ការងារដែលបានធ្វើក្នុងម៉ោងថែម", notes: "កំណត់សម្គាល់", issues: "បញ្ហា និងការពន្យារពេល", noIssues: "គ្មានបញ្ហា", planT: "ផែនការថ្ងៃស្អែក", planD: "ផែនការថ្ងៃនេះ", reason: "មូលហេតុធ្វើការថែមម៉ោង",
      ot: "ការងារថែមម៉ោង", otTime: "ម៉ោងធ្វើការថែម", materials: "សម្ភារៈប្រើប្រាស់ថ្ងៃនេះ", issued: "បញ្ចេញ", received: "ទទួល", none: "គ្មាន", safety: "សុវត្ថិភាព", safetyNote: "ការណែនាំសុវត្ថិភាពពេលព្រឹក", prepared: "រៀបចំដោយ",
      reviewed: "ត្រួតពិនិត្យដោយ", waiting: "រង់ចាំការត្រួតពិនិត្យ", inSystem: "បានដាក់ជូនក្នុងប្រព័ន្ធ GID", fills: "បំពេញនៅពេលរបាយការណ៍ត្រូវបានត្រួតពិនិត្យ", sitePhotos: "រូបថតការដ្ឋាន", generated: "បង្កើតដោយប្រព័ន្ធគ្រប់គ្រង GID ·",
      page: (a, b) => "ទំព័រ " + a + "/" + b, cont: "បន្ត", nPhotos: (n) => "រូបថត " + n + " សន្លឹក", yes: "មាន", no2: "គ្មាន",
      sessions: { Morning: "ពេលព្រឹក", "End of day": "ចុងថ្ងៃ", Overtime: "ថែមម៉ោង" }, sessionLong: { Morning: "របាយការណ៍ពេលព្រឹក", "End of day": "របាយការណ៍ចុងថ្ងៃ (ម៉ោង 5 ល្ងាច)", Overtime: "របាយការណ៍ថែមម៉ោង" },
      weatherMap: { "Sunny": "មេឃស្រឡះ", "Cloudy": "មេឃស្រទំ", "Rain (morning)": "ភ្លៀងពេលព្រឹក", "Rain (afternoon)": "ភ្លៀងពេលរសៀល", "Rain (all day)": "ភ្លៀងពេញមួយថ្ងៃ" }, unit: " នាក់",
      locCheck: "ពិនិត្យទីតាំង", locMap: { "On site": "នៅការដ្ឋាន", "Away from site": "ក្រៅការដ្ឋាន", "No location": "គ្មានទីតាំង", "No site pin": "គម្រោងមិនទាន់កំណត់ទីតាំង" }, late: "យឺត", fromPin: "ពីចំណុចការដ្ឋាន" }
  };
  const KM_DAYS = ["អាទិត្យ", "ចន្ទ", "អង្គារ", "ពុធ", "ព្រហស្បតិ៍", "សុក្រ", "សៅរ៍"];
  const KM_MONTHS = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];
  const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  // One date format per PDF language, always the Phnom Penh date and Arabic digits: "24 Nov 2026" / "24 វិច្ឆិកា 2026"
  const rDate = (iso, lang) => {
    if (!iso) return "";
    const day = String(iso).length > 10 ? dateInPP(iso) : String(iso);
    const m = day.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return String(iso);
    const d = Number(m[3]), mo = Number(m[2]) - 1;
    return lang === "km" ? d + " " + KM_MONTHS[mo] + " " + m[1] : d + " " + EN_MONTHS[mo] + " " + m[1];
  };
  const rTime = (iso) => (iso ? timeOf(iso) : "");
  const rDT = (iso, lang) => (iso ? rDate(iso, lang) + (String(iso).length > 10 ? " " + timeOf(iso) : "") : "");
  // Khmer for words that come from the data (statuses, scopes, job titles, test columns...) in Khmer PDFs, whatever
  // language the app is showing. The shared dictionary (i18n-km.js) wins; PDF_KM only fills gaps until the
  // Khmer specialist adds the word there. Every word asked for is listed in window.__gidKmAsked (for the word list).
  const PDF_KM = {
    "Circuit": "សៀគ្វី", "Circuit / RCD": "សៀគ្វី / RCD", "Electrode / location": "បង្គោលដី / ទីតាំង", "Reading (Ω)": "តម្លៃវាស់ (Ω)", "Rating (mA)": "កម្រិត (mA)",
    "Trip time (ms)": "រយៈពេលផ្តាច់ (ms)", "Pipe section": "ផ្នែកបំពង់", "Test pressure (bar)": "សម្ពាធតេស្ត (bar)", "Start (bar)": "ចាប់ផ្តើម (bar)", "End (bar)": "បញ្ចប់ (bar)",
    "Time (min)": "រយៈពេល (នាទី)", "Camera": "កាមេរ៉ា", "Image clear": "រូបភាពច្បាស់", "Night vision": "មើលឃើញពេលយប់", "Recording on NVR": "ថតចូល NVR", "Point ID": "លេខចំណុច",
    "Length (m)": "ប្រវែង (m)", "Tester result": "លទ្ធផលឧបករណ៍តេស្ត", "Pass if every reading is at least (MΩ)": "ជាប់ បើតម្លៃវាស់នីមួយៗយ៉ាងតិច (MΩ)",
    "Pass if the reading is at most (Ω)": "ជាប់ បើតម្លៃវាស់មិនលើស (Ω)", "Pass if trip time is at most (ms)": "ជាប់ បើរយៈពេលផ្តាច់មិនលើស (ms)",
    "Allowed pressure drop (bar)": "ការធ្លាក់សម្ពាធអនុញ្ញាត (bar)", "Maximum length (m)": "ប្រវែងអតិបរមា (m)"
  };
  const KM_ASKED = (window.__gidKmAsked = window.__gidKmAsked || {});
  const arabicDigits = (x) => String(x).replace(/[០-៩]/g, (c) => String(c.charCodeAt(0) - 0x17E0));
  function kmText(x) {
    if (x == null) return "";
    const k = String(x).replace(/\s+/g, " ").trim();
    if (!k || !/[A-Za-z]/.test(k)) return arabicDigits(x);
    const d = window.I18N && I18N.km ? I18N.km(k) : null, out = d != null ? d : Object.prototype.hasOwnProperty.call(PDF_KM, k) ? PDF_KM[k] : null;
    KM_ASKED[k] = d != null ? "dictionary" : out != null ? "temporary Khmer in app.js PDF_KM" : "MISSING";
    return arabicDigits(window.I18N && I18N.kmNames ? I18N.kmNames(out != null ? out : k) : out != null ? out : k);
  }
  // Translator for one PDF: Khmer PDFs translate, English PDFs keep the word
  const pdfTr = (lang) => (x) => (lang === "km" ? kmText(x) : String(x == null ? "" : x));
  // Khmer titles: break only between phrases (at spaces), never inside a Khmer word
  const kmTitle = (t, lang) => lang === "km" ? String(t).split(/ +/).map((w) => `<span class="rp-kw">${w}</span>`).join(" ") : t;
  const lines = (t) => String(t || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
  function reportNo(d) { const p = repP(d); return "DR-" + (String(p.code || "").replace(/\D/g, "") || "X") + "-" + String(d.report_date).slice(2).replace(/-/g, "") + "-" + (d.session || "End of day")[0]; }

  function reportBlocks(d, L, lang) {
    const p = repP(d), s = d.session || "End of day", who = byId("staff", d.author_id) || {};
    const ph = reportPhotos(d), w = (x) => esc(L.weatherMap[x] || x || "");
    const morning = s === "End of day" ? db.daily_reports.find((x) => x.kind !== "Design" && x.project_id === d.project_id && x.report_date === d.report_date && x.session === "Morning") : null;
    const ot = s === "End of day" ? db.daily_reports.find((x) => x.kind !== "Design" && x.project_id === d.project_id && x.report_date === d.report_date && x.session === "Overtime") : null;
    const moves = db.stock_moves.filter((m) => m.project_id === d.project_id && m.move_date === d.report_date && ["Issue", "Receive"].includes(m.move_type));
    const safety = db.safety.filter((x) => x.project_id === d.project_id && x.rec_date === d.report_date);
    const openIssues = (d.issues ? 1 : 0) + db.defects.filter((x) => x.project_id === d.project_id && x.status === "Open").length + db.safety.filter((x) => x.project_id === d.project_id && x.status === "Open").length;
    const blocks = [], T = pdfTr(lang);
    blocks.push(`<div class="rp-info">
      <div><span>${L.project}</span><b>${esc(p.code)} ${esc(p.name)}</b></div><div><span>${L.date}</span><b>${esc(rDate(d.report_date, lang))}</b></div>
      <div><span>${L.client}</span>${esc(p.client)}</div><div><span>${L.session}</span>${esc(L.sessionLong[s])}${s === "Overtime" ? " · " + esc(d.ot_start) + "–" + esc(d.ot_end) : ""}</div>
      <div><span>${L.location}</span>${esc(p.location)}</div><div><span>${L.weather}</span>${w(d.weather)}</div>
      <div><span>${L.by}</span>${esc(who.name)}, ${esc(T(who.title))}</div><div><span>${L.pm}</span>${esc(staffName(p.pm_id))}</div>
      ${d.loc_status ? `<div class="rp-wide"><span>${L.locCheck}</span><p><b class="${d.loc_status === "On site" ? "rp-ok" : "rp-bad"}">${esc(L.locMap[d.loc_status] || d.loc_status)}</b>${d.distance_m != null && d.distance_m !== "" ? " · " + esc(fmtDist(d.distance_m)) + " " + L.fromPin : ""}${d.late ? ` · <b class="rp-bad">${L.late} ${rTime(d.submitted_at)}</b>` : ""}${d.loc_note ? " · " + esc(d.loc_note) : ""}</p></div>` : ""}</div>`);
    blocks.push(`<div class="rp-kpis"><div><small>${s === "Morning" ? L.workersM : s === "Overtime" ? L.workersO : L.workers}</small><b>${esc(d.manpower)}</b></div>
      <div><small>${L.progress}</small><b>${esc(p.progress)}%</b><div class="rp-bar"><i style="width:${Number(p.progress) || 0}%"></i></div></div>
      <div><small>${L.photos}</small><b>${ph.length}</b></div><div><small>${L.issuesK}</small><b class="${openIssues ? "rp-red" : ""}">${openIssues}</b></div></div>`);
    const tradesT = (d.trades || []).length ? `<div><h2>${L.trades}</h2><table><thead><tr><th>${L.trade}</th><th class="rp-n">${L.count}</th></tr></thead><tbody>${d.trades.map((t) => `<tr><td>${esc(t.trade)}</td><td class="rp-n">${esc(t.workers)}</td></tr>`).join("")}<tr><td><b>${L.total}</b></td><td class="rp-n"><b>${sum(d.trades, (t) => t.workers)}</b></td></tr></tbody></table></div>` : "";
    const side = s === "End of day" ? `<div><h2>${L.morning}</h2><table><tbody>${morning ? `<tr><td>${L.subm}</td><td class="rp-n">${rTime(morning.submitted_at)}</td></tr><tr><td>${L.arrived}</td><td class="rp-n">${esc(morning.manpower)}</td></tr><tr><td>${L.planned}</td><td>${esc(morning.plan)}</td></tr>` : `<tr><td colspan="2">${L.none}</td></tr>`}
        <tr><td>${L.otTonight}</td><td class="rp-n">${ot ? esc(ot.ot_start) + "–" + esc(ot.ot_end) : L.no2}</td></tr></tbody></table></div>`
      : s === "Overtime" ? `<div><h2>${L.ot}</h2><table><tbody><tr><td>${L.otTime}</td><td class="rp-n">${esc(d.ot_start)} – ${esc(d.ot_end)}</td></tr><tr><td>${L.workersO}</td><td class="rp-n">${esc(d.manpower)}${L.unit}</td></tr></tbody></table></div>` : "";
    if (tradesT || side) blocks.push(`<div class="rp-two">${tradesT || "<div></div>"}${side || "<div></div>"}</div>`);
    if (s === "Morning") {
      blocks.push(`<h2>${L.planD}</h2><ul>${lines(d.plan).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
      if (d.safety_note) blocks.push(`<h2>${L.safetyNote}</h2><p>${esc(d.safety_note)}</p>`);
      if (d.work_done) blocks.push(`<h2>${L.notes}</h2><ul>${lines(d.work_done).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
    } else {
      blocks.push(`<h2>${s === "Overtime" ? L.doneO : L.done}</h2><ul>${lines(d.work_done).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
      if (s === "Overtime") blocks.push(`<h2>${L.reason}</h2><p>${esc(d.plan)}</p>`);
      else blocks.push(`<h2>${L.issues}</h2>${d.issues ? `<div class="rp-issue">${lines(d.issues).map(esc).join("<br>")}</div>` : `<p>${L.noIssues}</p>`}`);
    }
    const mat = `<div><h2>${L.materials}</h2><table><tbody>${moves.length ? moves.map((m) => { const it = byId("stock_items", m.item_id) || {}; return `<tr><td>${m.move_type === "Issue" ? L.issued : L.received}</td><td>${esc(it.name)}${m.ref ? " (" + esc(m.ref) + ")" : ""}</td><td class="rp-n">${Math.abs(m.qty)} ${esc(it.unit)}</td></tr>`; }).join("") : `<tr><td>${L.none}</td></tr>`}</tbody></table></div>`;
    if (s === "End of day") blocks.push(`<div class="rp-two"><div><h2>${L.planT}</h2>${d.plan ? `<ul>${lines(d.plan).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p>${L.none}</p>`}</div>${mat}</div>`);
    else blocks.push(mat);
    const sNote = d.safety_note || (morning && morning.safety_note) || "";
    blocks.push(`<h2>${L.safety}</h2><table><tbody>${sNote ? `<tr><td>${esc(sNote)}</td></tr>` : ""}${safety.map((x) => `<tr><td>${esc(T(x.rec_type))}: ${esc(x.description)}</td><td>${esc(x.action || T(x.status))}</td></tr>`).join("")}${!sNote && !safety.length ? `<tr><td>${L.none}</td></tr>` : ""}</tbody></table>`);
    const rv = byId("staff", d.reviewed_by);
    blocks.push(`<div class="rp-sign"><div><span>${L.prepared}</span><b>${esc(who.name)}</b><br>${esc(T(who.title))} · ${esc(rDate(d.report_date, lang))} ${rTime(d.submitted_at || d.created_at)}<em>${L.inSystem}</em></div>
      <div><span>${L.reviewed}</span>${rv ? `<b>${esc(rv.name)}</b><br>${esc(T(rv.title))}` : `<b>${esc((withTag("SITEMGR")[0] || {}).name || "")}</b><br><span class="rp-pend">${L.waiting}</span>`}<em>${rv ? L.inSystem : L.fills}</em></div></div>`);
    return blocks;
  }

  let LOGO_DATA = "";
  try { fetch("img/logo-landscape.png").then((r) => r.ok ? r.blob() : null).then((b) => { if (!b) return; const fr = new FileReader(); fr.onload = () => { LOGO_DATA = fr.result; }; fr.readAsDataURL(b); }).catch(() => {}); } catch (e) { /* use the file path */ }
  const RP_FONT = `"Plus Jakarta Sans","GID Khmer",Arial,sans-serif`;
  const RP_CSS = `.rp-host{position:fixed;left:-12000px;top:0;width:794px;z-index:-1;color-scheme:light}
  .rp-page{width:794px;height:1123px;padding:53px 53px 60px;position:relative;background:#fff;color:#121a2c;font:13px/1.45 ${RP_FONT};box-sizing:border-box;text-align:left}
  .rp-page *{box-sizing:border-box}.rp-blk{display:flow-root}
  .rp-top{display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:18px;align-items:start;border-bottom:3px solid #2e8540;padding-bottom:10px}
  .rp-brand{display:flex;flex-direction:column;gap:3px;padding-top:2px}.rp-logo{height:44px;width:auto;display:block}.rp-co{color:#6b7488;font-size:10.5px;white-space:nowrap;padding-left:2px}
  .rp-title{text-align:right;min-width:0}.rp-title h1{margin:0;font-size:20px;font-weight:800;line-height:1.25;display:block;color:#121a2c}.rp-kw{white-space:nowrap}
  .rp-title small{color:#6b7488;font-size:11px;display:block;margin-top:2px}.rp-sess{display:inline-block;background:#1f4d2b;color:#fff;font-weight:700;font-size:11px;padding:4px 11px;border-radius:999px;margin-top:4px}
  .rp-info{display:grid;grid-template-columns:1fr 1fr;border:1px solid #dfe3ea;border-radius:7px;margin-top:12px}.rp-info>div{padding:6px 11px;border-bottom:1px solid #eef0f4;display:grid;grid-template-columns:118px 1fr;font-size:12px}
  .rp-info>div:nth-child(odd){border-right:1px solid #eef0f4}.rp-info>div:nth-last-child(-n+2){border-bottom:0}.rp-info span{color:#6b7488}
  .rp-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin-top:11px}.rp-kpis>div{background:#f1f7f1;border-radius:7px;padding:9px 11px}.rp-kpis small{display:block;color:#6b7488;font-size:10px;font-weight:700;letter-spacing:.4px}
  .rp-kpis b{font-size:21px}.rp-kpis b.rp-red{color:#c0362c}.rp-bar{height:7px;background:#dfe3ea;border-radius:4px;margin-top:4px}.rp-bar i{display:block;height:7px;background:#2e8540;border-radius:4px}
  .rp-page h2{display:block;font-size:13px;font-weight:700;margin:14px 0 5px;padding-bottom:4px;border-bottom:1px solid #dfe3ea;text-transform:uppercase;letter-spacing:.5px;color:#1f4d2b;line-height:1.45}
  .rp-page ul{margin:0;padding-left:18px}.rp-page li{margin:1px 0}.rp-page li.rp-cli{list-style:none}.rp-page p{margin:0}.rp-page table{width:100%;border-collapse:collapse;font-size:12px}
  .rp-page th{text-align:left;font-size:10px;color:#6b7488;font-weight:700;padding:4px 7px;border-bottom:1px solid #dfe3ea;text-transform:uppercase;vertical-align:top}.rp-page td{padding:4px 7px;border-bottom:1px solid #eef0f4;vertical-align:top}.rp-two td:first-child{white-space:nowrap}
  .rp-page .rp-n{text-align:right;white-space:nowrap}.rp-issue{background:#fdeceb;border-left:3px solid #c0362c;padding:8px 11px;border-radius:0 7px 7px 0;color:#7a1f18}
  .rp-two{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}.rp-sign{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:12px}
  .rp-sign>div{border:1px solid #dfe3ea;border-radius:7px;padding:7px 11px;min-height:80px;font-size:11.5px;display:flex;flex-direction:column}.rp-sign span{color:#6b7488;font-size:10px;text-transform:uppercase;font-weight:700;display:block}
  .rp-sgb{padding-bottom:20px}.rp-sign .rp-pend{color:#a15c00;text-transform:none;font-size:11.5px;font-weight:400}.rp-sign em{margin-top:auto;display:block;border-top:1px dotted #b8bfcc;padding-top:3px;font-style:normal;color:#8a93a6;font-size:10px}
  .rp-foot{position:absolute;left:53px;right:53px;bottom:26px;display:flex;justify-content:space-between;gap:12px;font-size:10px;color:#8a93a6;border-top:1px solid #eef0f4;padding-top:5px}.rp-foot span:last-child{white-space:nowrap}
  .rp-mini{display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:3px solid #2e8540;padding-bottom:8px;font-size:12px;white-space:nowrap}
  .rp-mini>span{overflow:hidden;text-overflow:ellipsis;min-width:0}.rp-mini>span:first-child{flex:1 1 auto}.rp-mini>span:last-child{flex-shrink:0}.rp-mini b{font-size:15px}
  .rp-grid{display:grid;grid-template-columns:1fr 1fr;gap:11px 13px;margin-top:11px}.rp-fig{border:1px solid #dfe3ea;border-radius:7px;overflow:hidden}
  .rp-fig .rp-img{width:100%;height:232px;background:#f3f5f8 center/contain no-repeat}.rp-fig .rp-cap{display:grid;grid-template-columns:22px 1fr;gap:7px;padding:6px 9px;font-size:11.5px;min-height:34px}
  .rp-fig .rp-cap b{background:#2e8540;color:#fff;border-radius:4px;text-align:center;font-size:11px;height:18px;line-height:18px}
  .rp-info>div.rp-wide{grid-column:1/-1;border-right:0;border-top:1px solid #eef0f4}.rp-ok{color:#1a7f42}.rp-bad{color:#c0362c}
  .rp-page.km,.rp-page.km *{font-family:${RP_FONT}!important;letter-spacing:0!important;text-transform:none!important;font-variant:normal!important;font-style:normal!important}
  .rp-page.km{font-size:13.5px;line-height:1.58}.rp-page.km h1{font-size:21px;font-weight:700;line-height:1.5}.rp-page.km h2{font-size:14px;font-weight:700;line-height:1.55;margin:9px 0 3px;padding-bottom:3px}
  .rp-page.km b,.rp-page.km strong,.rp-page.km th,.rp-page.km .rp-sess{font-weight:700}.rp-page.km .rp-kpis small{font-size:11.5px;font-weight:400;line-height:1.5}.rp-page.km .rp-kpis{margin-top:9px}.rp-page.km .rp-kpis>div{padding:6px 11px}.rp-page.km .rp-kpis b{line-height:1.25}.rp-page.km td{padding:3px 7px}
  .rp-page.km .rp-info>div{grid-template-columns:132px 1fr;line-height:1.55;padding:4px 11px}.rp-page.km td,.rp-page.km th{line-height:1.5}.rp-page.km th{font-size:11.5px}.rp-page.km li{margin:0}
  .rp-page.km .rp-sign span{font-size:11.5px}.rp-page.km .rp-sess{padding:3px 12px 5px;font-size:12px}.rp-page.km .rp-foot{font-size:10.5px}`;
  const pdfCss = () => { if (!document.getElementById("rp-css")) { const st = document.createElement("style"); st.id = "rp-css"; st.textContent = RP_CSS; document.head.appendChild(st); } };

  // ---- Page breaking: a block that does not fit is split (lists by item, tables by row with the header row repeated,
  // text by line); only blocks that must stay whole (sign-off, photos, key figures) move to the next page.
  const PDF_WHOLE = ["rp-sign", "sf-sign", "rp-kpis", "rp-info", "sf-ba", "sf-mx", "svconv", "rp-fig", "rp-grid"];
  const INLINE_TAGS = new Set(["B", "I", "EM", "SPAN", "BR", "SMALL", "A", "STRONG", "U", "S"]);
  const rectBottom = (n) => { if (n.nodeType === 3) { const r = document.createRange(); r.selectNodeContents(n); const rs = [...r.getClientRects()]; return rs.length ? Math.max(...rs.map((x) => x.bottom)) : -Infinity; } return n.getBoundingClientRect().bottom; };
  const pdfShell = (el, cont) => { const c = el.cloneNode(false); if (cont) c.classList.add("rp-contd"); return c; };
  function pdfSplit(el, Y) {
    if (el.nodeType !== 1 || PDF_WHOLE.some((c) => el.classList.contains(c)) || /^H[1-6]$/.test(el.tagName)) return null;
    if (el.tagName === "TABLE") return splitTable(el, Y);
    if (el.classList.contains("rp-two") || el.classList.contains("sf-two")) return splitCols(el, Y);
    const inline = [...el.childNodes].some((n) => (n.nodeType === 3 && n.nodeValue.trim()) || (n.nodeType === 1 && INLINE_TAGS.has(n.tagName)));
    return inline ? splitText(el, Y) : splitKids(el, Y);
  }
  // Tries a split on a copy put in the node's place, so a split that fails half-way never changes (or loses) the original
  function trySplit(node, Y) {
    const copy = node.cloneNode(true); node.replaceWith(copy);
    const parts = pdfSplit(copy, Y);
    if (!parts) { copy.replaceWith(node); return null; }
    copy.replaceWith(parts[0]); parts.undo = () => parts[0].replaceWith(node);
    return parts;
  }
  function splitKids(el, Y) {
    const kids = [...el.children], k = kids.findIndex((c) => c.getBoundingClientRect().bottom > Y + 0.5);
    if (k < 0) return null;
    const sub = trySplit(kids[k], Y);
    let head, tail;
    if (sub) { head = kids.slice(0, k).concat(sub[0]); tail = [sub[1]].concat(kids.slice(k + 1)); }
    else { let j = k; while (j > 0 && /^H[1-6]$/.test(kids[j - 1].tagName)) j--; if (j === 0) return null; head = kids.slice(0, j); tail = kids.slice(j); }
    const a = pdfShell(el), b = pdfShell(el, true);
    head.forEach((n) => a.appendChild(n)); tail.forEach((n) => b.appendChild(n));
    return [a, b];
  }
  function splitCols(el, Y) {
    const cols = [...el.children], plan = [], undo = [];
    let any = false;
    for (const c of cols) {
      if (c.getBoundingClientRect().bottom <= Y + 0.5) { plan.push([c, pdfShell(c)]); any = true; continue; }
      const top = c.getBoundingClientRect().top, sub = trySplit(c, Y);
      if (sub) { plan.push([sub[0], sub[1]]); undo.push(sub.undo); any = true; }
      else if (top >= Y - 40) plan.push([pdfShell(c), c]);
      else { undo.reverse().forEach((f) => f()); return null; }
    }
    if (!any) { undo.reverse().forEach((f) => f()); return null; }
    const a = pdfShell(el), b = pdfShell(el, true);
    plan.forEach(([x, y]) => { a.appendChild(x); b.appendChild(y); });
    return [a, b];
  }
  function splitTable(t, Y) {
    const rows = [...t.rows];
    let nh = 0; while (nh < rows.length && (rows[nh].parentElement.tagName === "THEAD" || (rows[nh].cells.length > 1 && [...rows[nh].cells].every((c) => c.tagName === "TH")))) nh++;
    const k = rows.findIndex((r) => r.getBoundingClientRect().bottom > Y + 0.5);
    if (k <= nh) return null;
    const a = pdfShell(t), b = pdfShell(t, true), ta = document.createElement("tbody"), tb = document.createElement("tbody");
    rows.forEach((r, i) => { if (i < nh) { ta.appendChild(r.cloneNode(true)); tb.appendChild(r.cloneNode(true)); } else if (r.parentElement.tagName !== "TFOOT") (i < k ? ta : tb).appendChild(r.cloneNode(true)); });
    a.appendChild(ta); b.appendChild(tb); if (t.tFoot) b.appendChild(t.tFoot.cloneNode(true));
    return [a, b];
  }
  // Text: split at the last whole word (or Khmer syllable) that still fits above the line Y
  function splitText(el, Y) {
    const nodes = [...el.childNodes], k = nodes.findIndex((n) => rectBottom(n) > Y + 0.5);
    if (k < 0) return null;
    let cut = 0; const n = nodes[k];
    if (n.nodeType === 3) {
      const txt = n.nodeValue, r = document.createRange(); let lo = 0, hi = txt.length;
      const fits = (o) => { r.setStart(n, 0); r.setEnd(n, o); const rs = [...r.getClientRects()]; return !rs.length || Math.max(...rs.map((x) => x.bottom)) <= Y + 0.5; };
      while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fits(mid)) lo = mid; else hi = mid - 1; }
      const ws = Math.max(txt.lastIndexOf(" ", lo), txt.lastIndexOf("\n", lo), txt.lastIndexOf("​", lo));
      cut = ws > 0 ? ws : lo; while (cut > 0 && cut < txt.length && /[ា-៓៝‌‍]/.test(txt[cut])) cut--;
    }
    const headText = nodes.slice(0, k).map((x) => x.textContent).join("") + (n.nodeType === 3 ? n.nodeValue.slice(0, cut) : "");
    if (!headText.trim()) return null;
    const a = pdfShell(el), b = pdfShell(el, true);
    nodes.slice(0, k).forEach((x) => a.appendChild(x));
    if (n.nodeType === 3 && cut > 0) { a.appendChild(document.createTextNode(n.nodeValue.slice(0, cut))); b.appendChild(document.createTextNode(n.nodeValue.slice(cut).replace(/^[ \n​]+/, ""))); }
    else b.appendChild(n);
    nodes.slice(k + 1).forEach((x) => b.appendChild(x));
    while (b.firstChild && b.firstChild.nodeName === "BR") b.firstChild.remove();
    if (b.tagName === "LI") b.classList.add("rp-cli");
    return [a, b];
  }
  // Sign-off boxes: the text sits in its own wrapper so the signature line always stays below it, at the bottom of the box
  const signWrap = (root) => root.querySelectorAll(".rp-sign > div, .sf-sign > div").forEach((box) => {
    const em = box.querySelector(":scope > em"); if (!em || box.querySelector(":scope > .rp-sgb")) return;
    const w = document.createElement("div"); w.className = "rp-sgb"; [...box.childNodes].forEach((c) => { if (c !== em) w.appendChild(c); }); box.insertBefore(w, em);
  });

  // Phones and tablets cannot show a PDF inside the app (an iframe stays blank on Android Chrome, or downloads again)
  const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  // iPhone/iPad Safari re-uses the photo it already showed on screen (loaded without CORS) and then blocks the PDF
  // ("The operation is insecure"). So every outside picture is fetched again as a fresh local copy before drawing.
  const pdfLocalUrls = [];
  async function pdfLocalImg(url) {
    const u = String(url || "");
    if (!u || /^(data:|blob:)/.test(u)) return u;
    let abs; try { abs = new URL(u, location.href); } catch (e) { return u; }
    if (abs.origin === location.origin) return u;
    try {
      const r = await fetch(abs.href, { mode: "cors", cache: "no-store", credentials: "omit" });
      if (!r.ok) throw new Error(r.status);
      const b = URL.createObjectURL(await r.blob()); pdfLocalUrls.push(b); return b;
    } catch (e) { return abs.href + (abs.search ? "&" : "?") + "pdf=" + Date.now(); }
  }
  async function pdfLocalizeImgs(root) {
    for (const im of root.querySelectorAll("img[src]")) { const v = im.getAttribute("src"); const n = await pdfLocalImg(v); if (n !== v) im.setAttribute("src", n); }
    for (const el of root.querySelectorAll('[style*="url("]')) {
      const st = el.getAttribute("style") || "", m = /url\((['"]?)([^'")]+)\1\)/.exec(st); if (!m) continue;
      const n = await pdfLocalImg(m[2]); if (n !== m[2]) el.setAttribute("style", st.replace(m[0], "url('" + n + "')"));
    }
  }
  // v31: draw ONE PDF page. html2canvas copies the whole app into a hidden frame and waits for every picture in it,
  // with no time limit. iPhone Safari never loads "lazy" pictures (staff photos, thumbnails) in that hidden frame, so the
  // PDF waited for ever. Only the page itself (plus styles) is copied now, and a page that takes too long gives a message.
  async function pdfCanvas(el, opts) {
    const keep = (n) => n === el || n.contains(el) || el.contains(n) || /^(HEAD|STYLE|LINK|META|TITLE|BASE)$/.test(n.nodeName);
    let timer;
    const limit = new Promise((res, rej) => { timer = setTimeout(() => rej(new Error("The PDF took too long on this phone. Close other apps and try again.")), 45000); });
    try { return await Promise.race([window.html2canvas(el, Object.assign({ ignoreElements: (n) => !keep(n) }, opts)), limit]); }
    finally { clearTimeout(timer); }
  }
  // v31: on iPhone/iPad, each step of making a PDF is written to the activity log ("PDF check"), so a PDF that fails
  // on a real iPhone shows where it stopped. Nothing is recorded on computers or Android.
  function pdfTrace(step) {
    if (!isIOS()) return;
    try { Store.insert("audit_log", { at: nowIso(), actor_id: state.user, action: "PDF check", tbl: "pdf", record_id: "", summary: String(step).slice(0, 300) + " · " + String(navigator.userAgent || "").replace(/^.*?\(([^)]*)\).*?(Version\/[\d.]+)?.*$/, "$1 $2").slice(0, 120) }).catch(() => {}); } catch (e) { /* never blocks the PDF */ }
  }
  function isPhoneView() { return !!(window.matchMedia && window.matchMedia("(max-width: 640px), (pointer: coarse)").matches); }
  // Saves the finished PDF with one download. Computer: a preview is shown as well. Phone: no preview; one
  // "Open PDF" button (and "Share" where the phone supports it) in case the download is not opened automatically.
  function pdfDeliver(blob, fileName) {
    const url = URL.createObjectURL(blob);
    // iPhone: no automatic download (in the installed app it can leave the app on a PDF page with no way back);
    // the Save / Share button opens the iPhone share sheet: Save to Files, Telegram, Mail…
    if (!isIOS()) try { const a = document.createElement("a"); a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { /* the button below still works */ }
    const close = `<button class="btn" data-act="${act(modalBack)}">Close</button>`;
    if (!isPhoneView()) {
      openModal(fileName, `<iframe class="pdf" src="${url}" title="PDF preview"></iframe><div class="form-actions"><a class="btn primary" href="${url}" download="${esc(fileName)}">Download</a>${close}</div>`);
      return;
    }
    const file = typeof File === "function" ? new File([blob], fileName, { type: "application/pdf" }) : null;
    const canShare = !!(file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] }));
    if (isIOS()) {
      openModal(fileName, `<p>Your PDF is ready.</p><p class="muted small">${esc(fileName)}</p><p class="muted small">Tap Save or share PDF, then Save to Files, or send it in Telegram.</p><div class="form-actions">${canShare ? btn("Save or share PDF", () => navigator.share({ files: [file], title: fileName }).catch(() => {}), "primary") : ""}<a class="btn${canShare ? "" : " primary"}" href="${url}" target="_blank" rel="noopener">Open PDF</a>${close}</div>`);
      return;
    }
    openModal(fileName, `<p>PDF saved to your downloads.</p><p class="muted small">${esc(fileName)}</p><div class="form-actions"><a class="btn primary" href="${url}" target="_blank" rel="noopener">Open PDF</a>${canShare ? btn("Share PDF", () => navigator.share({ files: [file], title: fileName }).catch(() => {})) : ""}${close}</div>`);
  }

  // Shared PDF maker: lays out A4 pages from HTML blocks, then draws each page with html2canvas and saves it with jsPDF.
  // Khmer needs care: the Khmer font is bundled with the app, weights are limited to regular and bold, and no letter
  // spacing or capitals are used, so every Khmer syllable is drawn as one piece and keeps its correct shape.
  // Every page lists the Khmer font, so Khmer typed by staff also prints correctly in English PDFs.
  async function makePdf(o) {
    const lang = o.lang, km = lang === "km";
    toast(km ? "កំពុងបង្កើត PDF…" : "Making the PDF…");
    const host = document.createElement("div"); host.className = "rp-host notr"; document.body.appendChild(host);
    pdfTrace("1 start " + o.fileName + " · standalone " + !!(navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches)));
    try {
      await Promise.all(PDF_LIBS.map(loadScript));
      pdfTrace("2 PDF tools loaded");
      pdfCss();
      const fontLoads = ['400 13px "GID Khmer"', '700 13px "GID Khmer"', '400 13px "Plus Jakarta Sans"', '700 13px "Plus Jakarta Sans"', '800 13px "Plus Jakarta Sans"'].map((f) => document.fonts.load(f, f.includes("Khmer") ? "កខគ" : "Ag"));
      await Promise.race([Promise.all(fontLoads).then(() => document.fonts.ready), new Promise((r) => setTimeout(r, 6000))]).catch(() => {});
      const pages = [], cls = "rp-page" + (km ? " km" : "");
      // the small header on continuation and photo pages stays on one line: long project names are shortened with …
      const fitMini = (pg) => { const sp = pg.querySelector(".rp-mini > span"); if (!sp) return; const tn = [...sp.childNodes].filter((x) => x.nodeType === 3 && x.nodeValue.trim()).pop(); if (!tn) return;
        let t = tn.nodeValue; while (sp.scrollWidth > sp.clientWidth + 1 && t.length > 4) { t = t.slice(0, -2).replace(/[\s·]+$/, ""); tn.nodeValue = t + "…"; } };
      const newPage = (first) => { const pg = document.createElement("div"); pg.className = cls; pg.innerHTML = (first ? o.head : o.mini(o.contTitle)) + '<div class="rp-body"></div><div class="rp-foot"><span>&nbsp;</span></div>'; host.appendChild(pg); pages.push(pg); if (!first) fitMini(pg); return pg.querySelector(".rp-body"); };
      // content may run down to just above the page footer
      let body = newPage(true);
      const lineY = () => body.parentElement.querySelector(".rp-foot").getBoundingClientRect().top - 8;
      const over = (el) => el.getBoundingClientRect().bottom > lineY() + 0.5;
      for (const b of o.blocks) {
        let el = document.createElement("div"); el.className = "rp-blk"; el.innerHTML = b; signWrap(el); body.appendChild(el);
        for (let guard = 0; over(el) && guard < 500; guard++) {
          const parts = trySplit(el, lineY());
          if (parts) { body = newPage(false); body.appendChild(parts[1]); el = parts[1]; continue; }
          if (body.children.length > 1) {
            // a sign-off never stands alone on a page: the section before it (or its last lines) comes along
            const prev = el.previousElementSibling, isSign = !!el.querySelector(".rp-sign, .sf-sign");
            let carry = null;
            if (isSign && prev && body.children.length > 2 && !prev.classList.contains("rp-contd") && prev.getBoundingClientRect().height < 300) { carry = prev; prev.remove(); }
            else if (isSign && prev && prev.getBoundingClientRect().height > 160) { const r = prev.getBoundingClientRect(), cut = trySplit(prev, r.bottom - 110); if (cut) carry = cut[1]; }
            el.remove(); body = newPage(false); if (carry) body.appendChild(carry); body.appendChild(el); continue;
          }
          break;
        }
      }
      const ph = o.photos || [];
      for (const x of ph) x.src = await pdfLocalImg(await resolveRef(x.src));
      await pdfLocalizeImgs(host);
      for (let i = 0; i < ph.length; i += 6) {
        const pg = document.createElement("div"); pg.className = cls;
        pg.innerHTML = o.mini(o.photoTitle) + `<div class="rp-grid">${ph.slice(i, i + 6).map((x, j) => `<div class="rp-fig"><div class="rp-img" style="background-image:url('${String(x.src).replace(/'/g, "%27")}')"></div><div class="rp-cap"><b>${i + j + 1}</b><span>${esc(x.cap || "")}</span></div></div>`).join("")}</div><div class="rp-foot"></div>`;
        host.appendChild(pg); pages.push(pg); fitMini(pg);
      }
      pages.forEach((pg, i) => { pg.querySelector(".rp-foot").innerHTML = `<span>${o.footLeft}</span><span>${esc(o.no)} · ${o.pageLabel(i + 1, pages.length)}</span>`; });
      await Promise.all(ph.map((x) => new Promise((r) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = im.onerror = r; im.src = x.src; })));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      pdfTrace("3 pages laid out: " + pages.length + " pages, " + ph.length + " photos");
      const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
      const scale = isIOS() ? 1.6 : 2; // iPhones have a small drawing memory: a little lighter, still sharp
      for (let i = 0; i < pages.length; i++) {
        const canvas = await pdfCanvas(pages[i], { scale, useCORS: true, backgroundColor: "#ffffff", logging: false, letterRendering: false });
        pdfTrace("4 page " + (i + 1) + " drawn");
        if (i) pdf.addPage();
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, 210, 297);
        canvas.width = canvas.height = 0; // free the memory at once (Safari keeps it otherwise)
      }
      host.remove(); pdfLocalUrls.splice(0).forEach((b) => setTimeout(() => URL.revokeObjectURL(b), 60000));
      const out = pdf.output("blob");
      pdfTrace("5 PDF made, " + Math.round(out.size / 1024) + " KB");
      if (o.returnBlob) return out; // v46: the close-out package keeps the PDF instead of offering it for download
      pdfDeliver(out, o.fileName);
      pdfTrace("6 save window shown · share " + !!(navigator.canShare && navigator.share));
    } catch (err) { pdfTrace("ERROR " + ((err && (err.name + ": " + err.message)) || err)); host.remove(); if (o.returnBlob) throw err; toast(/insecure|tainted|SecurityError/i.test(String(err && (err.name + err.message))) ? "A photo could not be added to the PDF. Check the internet and try again." : (err.message || String(err)), true); }
  }
  const pdfGenerated = (lang) => rDT(nowIso(), lang);
  const pdfLogo = () => `<div class="rp-brand"><img class="rp-logo" src="${LOGO_DATA || "img/logo-landscape.png"}" alt="Green In Design"><small class="rp-co">Structure · Architecture · MEP · ELV</small></div>`;

  async function reportPdf(d, lang) {
    const L = RT[lang], s = d.session || "End of day", p = repP(d), no = reportNo(d), ph = reportPhotos(d), caps = d.captions || [];
    await makePdf({ lang, no, fileName: no + "-" + (lang === "km" ? "KH" : "EN") + ".pdf",
      head: `<div class="rp-top">${pdfLogo()}<div class="rp-title"><h1>${kmTitle(L.title, lang)}</h1><small>${L.no} ${esc(no)}</small><span class="rp-sess">${esc(L.sessions[s])} · ${L.submitted} ${rTime(d.submitted_at || d.created_at)}</span></div></div>`,
      mini: (t) => `<div class="rp-mini"><span><b>${t}</b> · ${esc(p.code)} ${esc(p.name)} · ${esc(rDate(d.report_date, lang))} · ${esc(L.sessions[s])}</span><span>${esc(no)}</span></div>`,
      contTitle: L.title + " (" + L.cont + ")", photoTitle: L.sitePhotos, blocks: reportBlocks(d, L, lang),
      photos: ph.map((src, i) => ({ src, cap: caps[i] || "" })), footLeft: L.generated + " " + esc(pdfGenerated(lang)), pageLabel: L.page });
  }

  // ================= v58 weekly progress report for the client (approved by Jack) =================
  // One report per project and week (Monday to Saturday). The system writes the draft from the week's site reports,
  // inspections, safety records and photos; the PM or a site engineer of the project checks it and sends the PDF to the client.
  // Planned progress comes from the planned start and finish of each scope (set once per project in Update progress).
  // The MD may review it: only then the sheet shows "Approved by"; the review status is shown in the system to the MD only.
  const weekMon = (iso) => isoAdd(iso, -((dOf(iso).getDay() + 6) % 7));
  const weekNo = (iso) => { const d = dOf(isoAdd(weekMon(iso), 3)), y0 = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - y0) / 86400000 - 3 + ((y0.getDay() + 6) % 7)) / 7); };
  const dayIdx = (iso) => Math.floor(dOf(iso).getTime() / 86400000);
  // planned % of one scope on a date: straight line from its planned start to its planned finish
  function plannedOf(x, iso) {
    if (!x.plan_start || !x.plan_end) return null;
    const a = dayIdx(x.plan_start), b = dayIdx(x.plan_end), t = dayIdx(iso);
    if (b < a) return null; if (t < a) return 0; if (t >= b) return 100;
    return Math.round((t - a + 1) * 100 / (b - a + 1));
  }
  function plannedProject(list, iso) {
    const ok = list.filter((x) => plannedOf(x, iso) != null), tw = ok.reduce((a, x) => a + (Number(x.weight) || 0), 0);
    if (!ok.length || ok.length < list.length || !tw) return null;
    return Math.round(ok.reduce((a, x) => a + (Number(x.weight) || 0) * plannedOf(x, iso), 0) / tw);
  }
  // v59 (asked by Jack): a weekly report can be removed (kept in the database as Removed, hidden everywhere)
  const liveWeekly = () => db.weekly_reports.filter((w) => !w.removed_at);
  const canRemoveWeekly = (u, w, p) => !!(u && w && !w.removed_at && (boss(u) || (canWeekly(u, p) && w.status !== "Sent to client")));
  const canWeekly = (u, p) => !!(u && p && (canUpdateProgress(u, p) || boss(u)));
  const wLines = (t) => String(t || "").replace(/\r/g, "").split("\n").map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)]|(?:I|II|III|IV|V|VI)[.)])\s*/, "").trim()).filter(Boolean)
    .filter((l) => !/^(work descriptions?|tomorrow'?s plan|site issues|today'?s plan|safety( briefing)?|n\/a)$/i.test(l)); // the daily report's own headings are not items
  const wUniq = (arr) => { const seen = new Set(); return arr.filter((x) => { const k = x.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }); };
  // everything the sheet needs for one project and week, worked out from the records (nothing is saved here)
  function weeklyFacts(p, ws) {
    const days = [0, 1, 2, 3, 4, 5].map((k) => isoAdd(ws, k)), we = days[5];
    const reps = db.daily_reports.filter((d) => d.kind !== "Design" && d.project_id === p.id && !d._pending && d.report_date >= ws && d.report_date <= we);
    const byDay = days.map((d) => { const rs = reps.filter((r) => r.report_date === d), eod = rs.find((r) => (r.session || "End of day") === "End of day"), mo = rs.find((r) => r.session === "Morning");
      return { date: d, workers: Math.max(0, ...rs.filter((r) => r.session !== "Overtime").map((r) => Number(r.manpower) || 0)), weather: (eod || mo || {}).weather || "", reported: rs.length > 0 }; });
    const eods = reps.filter((r) => (r.session || "End of day") === "End of day").sort((a, b) => String(a.report_date).localeCompare(String(b.report_date)));
    const prev = liveWeekly().filter((w) => w.project_id === p.id && w.week_start < ws).sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)))[0];
    const scopes = scopesOf(p);
    const sat = db.safety.filter((s) => s.project_id === p.id && s.rec_date >= ws && s.rec_date <= we);
    const insp = db.inspections.filter((i) => i.project_id === p.id && i.insp_date >= ws && i.insp_date <= we);
    const inWeek = (iso) => { const d = iso ? dateInPP(iso) : ""; return d >= ws && d <= we; };
    // photos: the 6 newest photos of the week (end of day first, then the others), newest first
    const photos = [];
    reps.slice().sort((a, b) => String(b.submitted_at || b.report_date).localeCompare(String(a.submitted_at || a.report_date))).forEach((r) => {
      reportPhotos(r).forEach((src, i) => photos.push({ src, cap: (r.captions || [])[i] || "", date: r.report_date, at: r.submitted_at || r.report_date, k: i })); });
    photos.sort((a, b) => String(b.at).localeCompare(String(a.at)) || b.k - a.k);
    return {
      days: byDay, reports: reps.length, eods: eods.length,
      manDays: byDay.reduce((a, d) => a + d.workers, 0), avg: Math.round(byDay.filter((d) => d.workers).reduce((a, d) => a + d.workers, 0) / Math.max(1, byDay.filter((d) => d.workers).length)),
      overtime: reps.filter((r) => r.session === "Overtime").length,
      works: wUniq(eods.flatMap((r) => wLines(r.work_done))).slice(0, 14),
      lookahead: wUniq(wLines((eods[eods.length - 1] || {}).plan)).slice(0, 8),
      issues: wUniq(eods.flatMap((r) => wLines(r.issues))).slice(0, 8),
      prevIssues: prev ? (prev.issues || []).filter((x) => x.status !== "Closed") : [],
      prevScopes: prev ? (prev.packages || []) : [],
      scopes, actual: overallProgress(scopes), planned: plannedProject(scopes, we),
      toolbox: reps.filter((r) => r.session === "Morning" && String(r.safety_note || "").trim()).length + sat.filter((s) => s.rec_type === "Toolbox talk").length,
      incidents: sat.filter((s) => s.rec_type === "Incident").length, nearMiss: sat.filter((s) => s.rec_type === "Near miss").length,
      inspections: insp.length, inspPassed: insp.filter((i) => /pass/i.test(i.result || "")).length,
      defectsRaised: db.defects.filter((d) => d.project_id === p.id && inWeek(d.created_at)).length, defectsClosed: db.defects.filter((d) => d.project_id === p.id && inWeek(d.closed_at)).length,
      photos: photos.slice(0, 6), weekEnd: we,
    };
  }
  function weeklyDraft(p, ws) {
    const F = weeklyFacts(p, ws), prevBy = (s) => (F.prevScopes.find((x) => x.scope === s) || {}).progress;
    const packages = F.scopes.map((x) => ({ scope: x.scope, weight: Number(x.weight) || 0, last: prevBy(x.scope) != null ? prevBy(x.scope) : Number(x.progress) || 0, progress: Number(x.progress) || 0, planned: plannedOf(x, F.weekEnd) }));
    const gap = F.planned == null ? ` Overall progress is ${F.actual}%.` : ` Overall progress is ${F.actual}% against a planned ${F.planned}%.`;
    const trim = (x) => x.replace(/[.;\s]+$/, ""), list = (arr) => arr.map(trim).join("; ");
    const summary = (F.works.length ? "Works progressed this week: " + list(F.works.slice(0, 3)) + "." : "Works continued on site this week.") + gap
      + (F.issues.length ? " Open points: " + list(F.issues.slice(0, 2)) + "." : "");
    const issues = F.prevIssues.map((x) => Object.assign({}, x)).concat(F.issues.filter((t) => !F.prevIssues.some((x) => x.desc.toLowerCase() === t.toLowerCase())).map((t) => ({ desc: t, by: "GID", needed: "", status: "Open" })));
    return { project_id: p.id, week_start: ws, week_no: weekNo(ws), status: "Draft", summary, works: F.works.join("\n"), lookahead: F.lookahead.join("\n"), issues, packages,
      planned: F.planned, actual: F.actual, safety: { toolbox: F.toolbox, incidents: F.incidents, near_miss: F.nearMiss } };
  }
  const weeklyNo = (w) => { const p = byId("projects", w.project_id) || {}; return "WPR-" + (String(p.code || "").replace(/\D/g, "") || "X") + "-W" + String(w.week_no || weekNo(w.week_start)).padStart(2, "0"); };
  const wDate = (iso, lang) => (iso ? rDate(iso, lang) : "");
  const WL = {
    en: { title: "WEEKLY PROGRESS REPORT", no: "Report No.", project: "Project", client: "Client", location: "Location", period: "Report period", week: "Week", contract: "Contract period", elapsed: "Time elapsed",
      day: (a, b, c) => `Day ${a} of ${b} (${c}%)`, prepared: "Prepared by", approved: "Approved by", s1: "Executive summary", s2: "Progress overview", planned: "Planned progress", actual: "Actual progress", variance: "Variance",
      thisWeek: "Progress this week", overall: "Overall progress", pkg: "Work package", weight: "Weight", lastW: "Last week", thisW: "This week", status: "Status", s3: "Manpower and weather", dayH: "Day", workers: "Workers", weather: "Weather",
      avg: "Average workers", manDays: "Total man-days", ot: "Overtime", s4: "Works completed this week", s5: "Look-ahead: next week", s6: "Health and safety", toolbox: "Toolbox talks held", lti: "Lost-time incidents", near: "Near misses reported",
      s7: "Quality", insp: "Inspections held", passed: "passed", defects: "Defects raised / closed", s8: "Issues and actions required", desc: "Description", by: "Action by", needed: "Needed by", s9: "Sign-off",
      prepGID: "Prepared by (GID)", appGID: "Approved by (GID)", recv: "Received by (Client)", sig: "Name · Signature · Date", photos: "Progress photographs", photo: "Photo", none: "None this week.",
      noPlan: "Planned dates not set", st: { done: "Completed", ok: "On track", behind: "Behind plan", start: "Not started" }, perDay: "/ day", evenings: (n) => n + (n === 1 ? " evening" : " evenings"),
      page: (a, b) => "Page " + a + " of " + b, cont: "continued", foot: "Green In Design Co., Ltd · Structure · Architecture · MEP · ELV" },
    km: { title: "របាយការណ៍វឌ្ឍនភាពប្រចាំសប្តាហ៍", no: "លេខរបាយការណ៍", project: "គម្រោង", client: "ម្ចាស់គម្រោង", location: "ទីតាំង", period: "រយៈពេលរបាយការណ៍", week: "សប្តាហ៍", contract: "រយៈពេលកិច្ចសន្យា", elapsed: "ពេលវេលាបានកន្លង",
      day: (a, b, c) => `ថ្ងៃទី ${a} នៃ ${b} (${c}%)`, prepared: "រៀបចំដោយ", approved: "អនុម័តដោយ", s1: "សេចក្តីសង្ខេប", s2: "ទិដ្ឋភាពវឌ្ឍនភាព", planned: "វឌ្ឍនភាពតាមផែនការ", actual: "វឌ្ឍនភាពជាក់ស្តែង", variance: "គម្លាត",
      thisWeek: "វឌ្ឍនភាពសប្តាហ៍នេះ", overall: "វឌ្ឍនភាពសរុប", pkg: "ផ្នែកការងារ", weight: "ទម្ងន់", lastW: "សប្តាហ៍មុន", thisW: "សប្តាហ៍នេះ", status: "ស្ថានភាព", s3: "កម្លាំងពលកម្ម និងអាកាសធាតុ", dayH: "ថ្ងៃ", workers: "កម្មករ", weather: "អាកាសធាតុ",
      avg: "កម្មករជាមធ្យម", manDays: "ថ្ងៃពលកម្មសរុប", ot: "ថែមម៉ោង", s4: "ការងារបានបញ្ចប់សប្តាហ៍នេះ", s5: "ផែនការសប្តាហ៍ក្រោយ", s6: "សុខភាព និងសុវត្ថិភាព", toolbox: "ការណែនាំសុវត្ថិភាព", lti: "គ្រោះថ្នាក់បាត់បង់ពេលការងារ", near: "ករណីជិតកើតគ្រោះថ្នាក់",
      s7: "គុណភាព", insp: "ការត្រួតពិនិត្យ", passed: "ឆ្លងកាត់", defects: "កំហុសបានរកឃើញ / បានបិទ", s8: "បញ្ហា និងសកម្មភាពដែលត្រូវការ", desc: "ការពិពណ៌នា", by: "អ្នកទទួលខុសត្រូវ", needed: "ត្រូវការនៅ", s9: "ហត្ថលេខា",
      prepGID: "រៀបចំដោយ (GID)", appGID: "អនុម័តដោយ (GID)", recv: "ទទួលដោយ (ម្ចាស់គម្រោង)", sig: "ឈ្មោះ · ហត្ថលេខា · កាលបរិច្ឆេទ", photos: "រូបថតវឌ្ឍនភាព", photo: "រូបថត", none: "មិនមានសប្តាហ៍នេះ។",
      noPlan: "មិនទាន់កំណត់កាលបរិច្ឆេទផែនការ", st: { done: "បានបញ្ចប់", ok: "តាមផែនការ", behind: "យឺតជាងផែនការ", start: "មិនទាន់ចាប់ផ្តើម" }, perDay: "/ ថ្ងៃ", evenings: (n) => n + " ល្ងាច",
      page: (a, b) => "ទំព័រ " + a + "/" + b, cont: "បន្ត", foot: "Green In Design Co., Ltd · Structure · Architecture · MEP · ELV" },
  };
  const WKM = { "Open": "បើក", "In progress": "កំពុងដំណើរការ", "Closed": "បានបិទ", "Client": "ម្ចាស់គម្រោង", "GID": "GID", "Consultant": "អ្នកប្រឹក្សា" };
  // v62: the S-curve in the weekly report PDF and slides (as on the dashboard, up to the report's week)
  const SC_COL = { line: "#e3eae4", muted: "#6a7d70", good: "#1f6b3a", bad: "#c0362c" };
  function weeklyScurve(p, weekEnd, actual, lang, W, H) {
    const S = p && p.id ? scurveData(p, weekEnd, actual) : null; if (!S) return "";
    const km = lang === "km", w = W || 700, h = H || 220;
    return `<div class="wr-sc"><div class="wr-sc-h"><b>${km ? "ខ្សែកោង S៖ ផែនការ និងជាក់ស្តែង" : "S-curve: planned vs actual"}</b><span><i class="pl"></i>${km ? "ផែនការ" : "Planned"}</span><span><i class="ac"></i>${km ? "ជាក់ស្តែង" : "Actual"}</span></div>
      <svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" font-family="Plus Jakarta Sans, GID Khmer, sans-serif">${scurveSvg(S, w, h, km ? "សប្តាហ៍នេះ · W" : "This week · W", SC_COL)}</svg></div>`;
  }
  function weeklyBlocks(w, lang) {
    const L = WL[lang], p = byId("projects", w.project_id) || {}, F = weeklyFacts(p, w.week_start), km = lang === "km", T = (x) => (km && WKM[x]) || x;
    const pm = byId("staff", w.prepared_by) || byId("staff", p.pm_id) || {}, md = w.md_reviewed_by ? byId("staff", w.md_reviewed_by) : null;
    const tot = p.start_date && p.end_date ? dayIdx(p.end_date) - dayIdx(p.start_date) + 1 : 0, now = p.start_date ? Math.min(tot, dayIdx(F.weekEnd) - dayIdx(p.start_date) + 1) : 0;
    const pkgs = w.packages || [], planned = w.planned, actual = w.actual, lastAct = overallProgress(pkgs.map((x) => ({ weight: x.weight, progress: x.last })));
    const stOf = (x) => x.progress >= 100 ? ["ok", L.st.done] : !x.progress ? ["", L.st.start] : x.planned != null && x.progress < x.planned - 5 ? ["wr", L.st.behind] : ["ok", L.st.ok];
    const kp = (k, v, cls) => `<div><small>${k}</small><b class="${cls || ""}">${v}</b></div>`;
    const info = `<div class="wr-info">${[[L.project, `${esc(p.name || "")} (${esc(p.code || "")})`], [L.client, esc(p.client || "")], [L.location, esc(p.location || "")],
      [L.period, `${L.week} ${w.week_no || weekNo(w.week_start)} · ${esc(wDate(w.week_start, lang))} – ${esc(wDate(F.weekEnd, lang))}`],
      [L.contract, p.start_date && p.end_date ? `${esc(wDate(p.start_date, lang))} – ${esc(wDate(p.end_date, lang))}` : "—"], [L.elapsed, tot > 0 && now > 0 ? L.day(now, tot, Math.round(now * 100 / tot)) : "—"],
      [L.prepared, esc((pm.name || "") + (pm.title ? ", " + pm.title : ""))], md ? [L.approved, esc(md.name + (md.title ? ", " + md.title : ""))] : null].filter(Boolean)
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</div>`;
    const h = (n, t) => `<h2 class="wr-h"><i>${n}</i>${t}</h2>`;
    const blocks = [info, h(1, L.s1) + `<p class="wr-p">${esc(w.summary || "").replace(/\n/g, "<br>")}</p>`];
    blocks.push(h(2, L.s2) + `<div class="wr-kp">${kp(L.planned, planned == null ? "—" : planned + "%")}${kp(L.actual, actual + "%")}${kp(L.variance, planned == null ? "—" : (actual - planned > 0 ? "+" : actual - planned < 0 ? "−" : "") + Math.abs(actual - planned) + "%", planned != null && actual < planned ? "wr-warn" : "")}${kp(L.thisWeek, (actual - lastAct >= 0 ? "+" : "−") + Math.abs(actual - lastAct) + "%")}</div>
      <div class="wr-bar"><i style="width:${Math.min(100, planned || 0)}%" class="pl"></i><i style="width:${Math.min(100, actual)}%" class="ac"></i></div><div class="wr-leg"><span>■ ${L.actual} ${actual}%</span><span>${planned == null ? L.noPlan : "□ " + L.planned + " " + planned + "%"}</span></div>
      ${pkgs.length ? `<table class="wr-t"><thead><tr><th>${L.pkg}</th><th>${L.weight}</th><th>${L.lastW}</th><th>${L.thisW}</th><th>${L.planned}</th><th>${L.status}</th></tr></thead><tbody>${pkgs.map((x) => { const s = stOf(x);
        return `<tr><td><b>${esc(km ? kmText(x.scope) : x.scope)}</b></td><td>${x.weight}%</td><td>${x.last}%</td><td><b>${x.progress}%</b></td><td>${x.planned == null ? "—" : x.planned + "%"}</td><td><span class="wr-st ${s[0]}">${s[1]}</span></td></tr>`; }).join("")}</tbody></table>` : ""}${weeklyScurve(p, F.weekEnd, actual, lang)}`);
    blocks.push(h(3, L.s3) + `<div class="wr-two"><table class="wr-t"><thead><tr><th>${L.dayH}</th><th>${L.workers}</th><th>${L.weather}</th></tr></thead><tbody>${F.days.map((d) => `<tr><td>${esc(lang === "km" ? wDate(d.date, lang) : wDate(d.date, lang).replace(/ \d{4}$/, ""))}</td><td>${d.workers || "—"}</td><td>${esc(km ? kmText(d.weather) : d.weather) || "—"}</td></tr>`).join("")}</tbody></table>
      <div class="wr-kp two">${kp(L.avg, F.avg + " " + L.perDay)}${kp(L.manDays, F.manDays)}${kp(L.ot, L.evenings(F.overtime))}</div></div>`);
    // a long list goes on in a second column on the right instead of running onto the next page
    const ul = (t) => { const l = wLines(t); if (!l.length) return `<p class="wr-p">${L.none}</p>`; const li = (arr) => `<ul class="wr-ul">${arr.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
      if (l.length <= 6) return li(l); const half = Math.ceil(l.length / 2); return `<div class="wr-cols">${li(l.slice(0, half))}${li(l.slice(half))}</div>`; };
    blocks.push(h(4, L.s4) + ul(w.works));
    blocks.push(h(5, L.s5) + ul(w.lookahead));
    const sf = w.safety || {};
    blocks.push(`<div class="wr-two"><div>${h(6, L.s6)}<table class="wr-t"><tbody><tr><td>${L.toolbox}</td><td><b>${Number(sf.toolbox) || 0}</b></td></tr><tr><td>${L.lti}</td><td><b>${Number(sf.incidents) || 0}</b></td></tr><tr><td>${L.near}</td><td><b>${Number(sf.near_miss) || 0}</b></td></tr></tbody></table></div>
      <div>${h(7, L.s7)}<table class="wr-t"><tbody><tr><td>${L.insp}</td><td><b>${F.inspections}</b>${F.inspections ? " · " + F.inspPassed + " " + L.passed : ""}</td></tr><tr><td>${L.defects}</td><td><b>${F.defectsRaised} / ${F.defectsClosed}</b></td></tr></tbody></table></div></div>`);
    const iss = (w.issues || []).filter((x) => String(x.desc || "").trim());
    blocks.push(h(8, L.s8) + (iss.length ? `<table class="wr-t"><thead><tr><th>No.</th><th>${L.desc}</th><th>${L.by}</th><th>${L.needed}</th><th>${L.status}</th></tr></thead><tbody>${iss.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.desc)}</td><td>${x.by === "Client" ? "<b>" + T(x.by) + "</b>" : esc(T(x.by || "GID"))}</td><td>${x.needed ? esc(wDate(x.needed, lang)) : "—"}</td><td><span class="wr-st ${x.status === "Closed" ? "ok" : x.status === "Open" ? "bd" : "wr"}">${esc(T(x.status || "Open"))}</span></td></tr>`).join("")}</tbody></table>` : `<p class="wr-p">${L.none}</p>`));
    blocks.push(h(9, L.s9) + `<div class="wr-sign rp-sign"><div><small>${L.prepGID}</small><span>${esc(pm.name || "")}${pm.title ? " · " + esc(pm.title) : ""}</span></div>${md ? `<div><small>${L.appGID}</small><span>${esc(md.name)}${md.title ? " · " + esc(md.title) : ""}</span></div>` : ""}<div><small>${L.recv}</small><span>${L.sig}</span></div></div>`);
    return blocks;
  }
  const WR_CSS = `<style>.wr-sc{margin-top:10px;border:1px solid #e3eae4;border-radius:6px;padding:8px 10px}.wr-sc svg{display:block;width:100%;height:auto}.wr-sc-h{display:flex;gap:14px;align-items:center;font-size:11px;color:#4d6253;margin-bottom:2px}.wr-sc-h b{color:#17301f;font-size:11.5px;margin-right:auto}.wr-sc-h i{display:inline-block;width:16px;height:3px;border-radius:2px;margin-right:5px;vertical-align:middle}.wr-sc-h i.pl{background:#9fb3a5}.wr-sc-h i.ac{background:#1f6b3a}.wr-info{display:grid;grid-template-columns:1fr 1fr;border:1px solid #d6e0d8;border-radius:6px;overflow:hidden;margin-bottom:4px}.wr-info>div{display:flex;border-bottom:1px solid #e3eae4}.wr-info>div:nth-child(odd){border-right:1px solid #e3eae4}
    .wr-info dt{width:30%;flex:none;background:#f2f6f2;color:#4d5f53;font-weight:700;padding:5px 8px;font-size:9px;text-transform:uppercase}.wr-info dd{margin:0;padding:5px 8px;font-weight:600;font-size:10px}
    .wr-h{font-size:11.5px;line-height:20px;color:#1f5133;margin:12px 0 6px;text-transform:uppercase;letter-spacing:.05em}.wr-h i{font-style:normal;display:inline-block;vertical-align:top;width:20px;height:20px;line-height:20px;text-align:center;border-radius:5px;background:#1f6b3a;color:#fff;font-size:10.5px;margin-right:8px;letter-spacing:0}
    .wr-p{margin:0 0 4px;font-size:10px;line-height:1.5}.wr-cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}.wr-cols .wr-ul{margin:0}.wr-ul{margin:0;padding-left:16px;font-size:10px;line-height:1.5}
    .wr-kp{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}.wr-kp.two{grid-template-columns:1fr 1fr}.wr-kp>div{border:1px solid #d6e0d8;border-radius:6px;padding:6px 9px}.wr-kp small{display:block;font-size:8px;color:#5d6e63;font-weight:700;text-transform:uppercase}.wr-kp b{font-size:16px;color:#1f5133}.wr-kp b.wr-warn{color:#9a6a00}
    .wr-bar{position:relative;height:13px;border-radius:3px;background:#e8eee9;margin:9px 0 3px;overflow:hidden}.wr-bar i{position:absolute;left:0;top:0;bottom:0}.wr-bar .pl{background:#cfe0d3}.wr-bar .ac{background:#1f6b3a}
    .wr-leg{display:flex;justify-content:space-between;font-size:8.5px;color:#5d6e63;margin-bottom:6px}
    .wr-t{width:100%;border-collapse:collapse;font-size:9.5px}.wr-t th{background:#1f6b3a!important;color:#fff!important;text-align:left;padding:4px 6px;font-size:9px}.wr-t td{padding:4px 6px;border-bottom:1px solid #e3eae4}
    .wr-st{display:inline-block;padding:1px 6px;border-radius:9px;font-size:8.5px;font-weight:700;background:#eef2ee}.wr-st.ok{background:#dff1e3;color:#1f6b38}.wr-st.wr{background:#fff1d2;color:#8a5a00}.wr-st.bd{background:#fbe1df;color:#a3302b}
    .wr-two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.wr-sign{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.wr-sign>div{border:1px solid #d6e0d8;border-radius:6px;padding:7px 9px;height:64px;display:flex;flex-direction:column;justify-content:space-between}
    .wr-sign small{font-size:8px;color:#5d6e63;font-weight:700;text-transform:uppercase}.wr-sign span{border-top:1px dotted #9aa;padding-top:3px;font-size:8.5px}</style>`;
  const ensureWrCss = () => { if (document.getElementById("wr-css")) return; const d = document.createElement("div"); d.innerHTML = WR_CSS; const st = d.firstElementChild; st.id = "wr-css"; document.head.appendChild(st); };
  async function weeklyPdf(w, lang) {
    ensureWrCss(); // in the page head, so every PDF page has the styles (not only the first)
    const L = WL[lang], p = byId("projects", w.project_id) || {}, no = weeklyNo(w), F = weeklyFacts(p, w.week_start);
    const ph = F.photos.slice(0, 6); // always the newest 6 photos of that week
    await makePdf({ lang, no, fileName: no + "-" + (lang === "km" ? "KH" : "EN") + ".pdf",
      head: `<div class="rp-top">${pdfLogo()}<div class="rp-title"><h1>${kmTitle(L.title, lang)}</h1><small>${L.no} ${esc(no)}</small></div></div>`,
      mini: (t) => `<div class="rp-mini"><span><b>${t}</b> · ${esc(p.code || "")} ${esc(p.name || "")} · ${L.week} ${w.week_no || weekNo(w.week_start)}</span><span>${esc(no)}</span></div>`,
      contTitle: L.title + " (" + L.cont + ")", photoTitle: L.photos, blocks: weeklyBlocks(w, lang),
      photos: ph.map((x) => ({ src: x.src, cap: (x.cap ? x.cap + " · " : "") + wDate(x.date, lang) })), footLeft: L.foot, pageLabel: L.page });
  }
  // the latest 6 photos are taken again whenever the report is saved, so the sheet always shows the newest photos of that week
  const weeklyPhotos = (w) => weeklyFacts(byId("projects", w.project_id) || {}, w.week_start).photos.map((x) => ({ src: x.src, cap: x.cap, date: x.date }));
  function weeklyEditor(u, p, rec, wsIn) {
    const ws = rec ? rec.week_start : wsIn || weekMon(isoAdd(today(), -7)), base = rec ? JSON.parse(JSON.stringify(rec)) : weeklyDraft(p, ws);
    const f = Object.assign({}, base, { issues: (base.issues || []).map((x) => Object.assign({}, x)), packages: (base.packages || []).map((x) => Object.assign({}, x)), safety: Object.assign({ toolbox: 0, incidents: 0, near_miss: 0 }, base.safety || {}) });
    const F = weeklyFacts(p, ws), photos = F.photos;
    const val = (k) => esc(f[k] == null ? "" : f[k]);
    const body = () => `<div class="wk-head"><b>${esc(p.code)} ${esc(p.name)}</b><span>Week ${f.week_no} · ${esc(fmtDate(ws))} – ${esc(fmtDate(F.weekEnd))} · ${F.reports} daily reports</span></div>
      <label class="field"><span>1. Executive summary *</span><textarea rows="4" data-f="summary">${val("summary")}</textarea><small>Written by the system from the daily reports. Change it as you like.</small></label>
      <div class="field"><span>2. Progress this week</span>${f.packages.length ? `<div class="tscroll"><table class="scopet edit"><thead><tr><th>Work package</th><th>Weight</th><th>Last week</th><th>This week %</th><th>Planned</th></tr></thead><tbody>${f.packages.map((x, i) => `<tr><td><b>${esc(x.scope)}</b></td><td>${x.weight}%</td><td>${x.last}%</td><td><input class="num wk-p" data-i="${i}" type="number" min="0" max="100" inputmode="numeric" value="${x.progress}" aria-label="Progress % ${esc(x.scope)}"></td><td>${x.planned == null ? "—" : x.planned + "%"}</td></tr>`).join("")}</tbody></table></div>
        <small id="wk-tot"></small>${f.planned == null ? '<small class="warn-t">Planned progress is not set for this project yet. Tap “Set planned dates” to add the planned start and finish of each work package (once per project).</small>' : ""}` : '<small>No work packages yet. Tap “Set planned dates” to choose them.</small>'}
        <button type="button" class="btn small" id="wk-plan">Set planned dates</button></div>
      <label class="field"><span>3. Works completed this week</span><textarea rows="5" data-f="works" placeholder="One line per item">${val("works")}</textarea></label>
      <label class="field"><span>4. Look-ahead: next week</span><textarea rows="3" data-f="lookahead" placeholder="One line per item">${val("lookahead")}</textarea></label>
      <div class="field"><span>5. Health and safety</span><div class="row3"><label><small>Toolbox talks</small><input type="number" min="0" data-s="toolbox" value="${esc(f.safety.toolbox)}"></label><label><small>Lost-time incidents</small><input type="number" min="0" data-s="incidents" value="${esc(f.safety.incidents)}"></label><label><small>Near misses</small><input type="number" min="0" data-s="near_miss" value="${esc(f.safety.near_miss)}"></label></div></div>
      <div class="field"><span>6. Issues and actions required</span><div class="wk-iss">${f.issues.map((x, i) => `<div class="wk-ir" data-i="${i}"><textarea rows="2" class="wk-id" placeholder="Issue or decision needed">${esc(x.desc)}</textarea>
        <select class="wk-ib" aria-label="Action by">${["Client", "GID", "Consultant"].map((o) => `<option ${o === (x.by || "GID") ? "selected" : ""}>${o}</option>`).join("")}</select>
        <input type="date" class="wk-in" value="${esc(x.needed || "")}" aria-label="Needed by"><select class="wk-is" aria-label="Status">${["Open", "In progress", "Closed"].map((o) => `<option ${o === (x.status || "Open") ? "selected" : ""}>${o}</option>`).join("")}</select>
        <button type="button" class="btn small wk-ix" data-x="${i}" aria-label="Remove">×</button></div>`).join("")}</div><button type="button" class="btn small" id="wk-addi">+ Add issue</button></div>
      <div class="field"><span>7. Progress photos (the 6 newest photos of the week)</span><div class="wk-ph">${photos.map((x) => `<figure><img src="${esc(x.src)}" alt="" loading="lazy"><figcaption>${esc(x.cap || "")} <small>${esc(fmtDate(x.date))}</small></figcaption></figure>`).join("") || '<small>No photos in this week\'s site reports.</small>'}</div></div>
      <div class="form-actions"><button type="button" class="btn" data-act="${act(modalBack)}">Cancel</button><button type="button" class="btn" id="wk-save">Save draft</button><button type="button" class="btn primary" id="wk-ready">Save and preview</button></div>`;
    const read = (m) => {
      m.querySelectorAll("[data-f]").forEach((el) => { f[el.dataset.f] = el.value; });
      m.querySelectorAll("[data-s]").forEach((el) => { f.safety[el.dataset.s] = Math.max(0, Number(el.value) || 0); });
      m.querySelectorAll(".wk-p").forEach((el) => { f.packages[el.dataset.i].progress = Math.max(0, Math.min(100, Math.round(Number(el.value) || 0))); });
      f.issues = [...m.querySelectorAll(".wk-ir")].map((r) => ({ desc: r.querySelector(".wk-id").value.trim(), by: r.querySelector(".wk-ib").value, needed: r.querySelector(".wk-in").value, status: r.querySelector(".wk-is").value }));
      f.actual = overallProgress(f.packages.map((x) => ({ weight: x.weight, progress: x.progress }))) || (f.packages.length ? 0 : Number(p.progress) || 0);
    };
    const paint = (m) => {
      m.querySelector(".modal-body").innerHTML = body(); if (typeof translateNow === "function") translateNow(m);
      const tot = () => { read(m); const t = m.querySelector("#wk-tot"); if (t) t.textContent = "Overall: " + f.actual + "%" + (f.planned != null ? " · planned " + f.planned + "%" : ""); };
      m.addEventListener("input", tot); tot();
      m.querySelector("#wk-addi").onclick = () => { read(m); f.issues.push({ desc: "", by: "GID", needed: "", status: "Open" }); paint(m); };
      m.querySelectorAll(".wk-ix").forEach((b) => b.onclick = () => { read(m); f.issues.splice(Number(b.dataset.x), 1); paint(m); });
      m.querySelector("#wk-plan").onclick = () => { read(m); planDates(p, () => { const d = weeklyDraft(byId("projects", p.id), ws); f.packages = d.packages.map((x) => Object.assign(x, { progress: (f.packages.find((o) => o.scope === x.scope) || x).progress })); f.planned = d.planned; paint(m); }); };
      const go = async (preview, btnEl) => {
        read(m);
        if (!String(f.summary || "").trim()) { toast("Write the executive summary.", true); return; }
        btnEl.disabled = true;
        const v = { project_id: p.id, week_start: ws, week_no: f.week_no, summary: f.summary.trim(), works: f.works.trim(), lookahead: f.lookahead.trim(), issues: f.issues.filter((x) => x.desc),
          packages: f.packages, planned: f.planned, actual: f.actual, safety: f.safety, photos: weeklyPhotos({ project_id: p.id, week_start: ws }), prepared_by: (rec && rec.prepared_by) || u.id, prepared_at: nowIso(),
          status: rec && rec.status !== "Draft" ? rec.status : preview ? "Ready" : "Draft" };
        try {
          // the progress typed here is the project's progress too (one number everywhere)
          const old = scopesOf(p);
          if (f.packages.length && f.packages.some((x) => { const o = old.find((y) => y.scope === x.scope); return o && Number(o.progress) !== x.progress; })) {
            const now = nowIso(), out = old.map((o) => { const x = f.packages.find((y) => y.scope === o.scope); return x && Number(o.progress) !== x.progress ? Object.assign({}, o, { progress: x.progress, by: u.id, at: now }) : o; });
            await patch("projects", p.id, { scopes: out, progress: overallProgress(out) }, p.code + " progress " + overallProgress(out) + "% (weekly report)");
          }
          let saved;
          if (rec) { await patch("weekly_reports", rec.id, v, weeklyNo(v) + " updated"); saved = byId("weekly_reports", rec.id); }
          else saved = await save("weekly_reports", v, weeklyNo(v) + " " + p.code + " week " + v.week_no);
          closeModal(); render(); toast(preview ? "Weekly report saved" : "Draft saved");
          if (preview && saved) openWeekly(saved);
        } catch (e) { btnEl.disabled = false; toast(e.message, true); }
      };
      m.querySelector("#wk-save").onclick = (e) => go(false, e.target);
      m.querySelector("#wk-ready").onclick = (e) => go(true, e.target);
    };
    openModal("Weekly report · " + p.code, "", (m) => { const mw = m.querySelector(".modal") || m.closest(".modal") || m; mw.classList.add("modal-wide"); paint(m); });
  }
  // planned start and finish of each work package (scope), set once per project by the PM or a site engineer
  function planDates(p, after) {
    const list = scopesOf(p).map((x) => Object.assign({}, x));
    if (!list.length) { toast("Set the project's work packages first: Projects → Update progress.", true); return; }
    openModal("Planned dates · " + p.code, `<p class="muted small">Planned start and finish of each work package. The planned progress of every week is worked out from these dates. Set them once; change them if the programme changes.</p>
      <div class="tscroll"><table class="scopet edit"><thead><tr><th>Work package</th><th>Weight</th><th>Planned start</th><th>Planned finish</th></tr></thead><tbody>${list.map((x, i) => `<tr><td><b>${esc(x.scope)}</b></td><td>${esc(x.weight)}%</td>
      <td><input type="date" class="pd-s" data-i="${i}" value="${esc(x.plan_start || p.start_date || "")}"></td><td><input type="date" class="pd-e" data-i="${i}" value="${esc(x.plan_end || p.end_date || "")}"></td></tr>`).join("")}</tbody></table></div>
      <div class="form-actions"><button type="button" class="btn" data-act="${act(modalBack)}">Cancel</button><button type="button" class="btn primary" id="pd-go">Save planned dates</button></div>`, (m) => {
      m.querySelector("#pd-go").onclick = async (e) => {
        m.querySelectorAll(".pd-s").forEach((el) => { list[el.dataset.i].plan_start = el.value; });
        m.querySelectorAll(".pd-e").forEach((el) => { list[el.dataset.i].plan_end = el.value; });
        const bad = list.find((x) => !x.plan_start || !x.plan_end || x.plan_end < x.plan_start);
        if (bad) { toast("Check the dates of " + bad.scope + ": the finish must be after the start.", true); return; }
        e.target.disabled = true;
        try { await patch("projects", p.id, { scopes: list }, p.code + " planned dates set"); closeModal(); render(); toast("Planned dates saved"); if (after) after(); }
        catch (err) { e.target.disabled = false; toast(err.message, true); }
      };
    });
  }
  function openWeekly(w) {
    const u = me(), p = byId("projects", w.project_id) || {}, no = weeklyNo(w), edit = canWeekly(u, p), md = boss(u);
    const sheet = `<div class="wk-sheet rp-host-inline">${WR_CSS}${weeklyBlocks(w, "en").map((b) => `<div class="rp-blk">${b}</div>`).join("")}
      <h2 class="wr-h">Progress photographs</h2><div class="wk-ph">${weeklyFacts(p, w.week_start).photos.map((x) => `<figure><img src="${esc(x.src)}" alt="" loading="lazy"><figcaption>${esc(x.cap || "")} <small>${esc(fmtDate(x.date))}</small></figcaption></figure>`).join("")}</div></div>`;
    const st = `<p class="quick">${badge(w.status || "Draft")}${md ? (w.md_reviewed_by ? `<span class="tag ok">Reviewed by you ${esc(fmtDate(String(w.md_reviewed_at || "").slice(0, 10)))}</span>` : '<span class="tag warn">Waiting for your review</span>') : ""}</p>`;
    const acts = (edit ? btn("Edit", () => { closeModal(); weeklyEditor(u, p, w); }) : "") + btn("PDF English", () => weeklyPdf(w, "en")) + btn("PDF ខ្មែរ", () => weeklyPdf(w, "km")) + btn("Presentation", () => openPresentation(w))
      + (md && !w.md_reviewed_by ? btn("Mark reviewed", async () => { await patch("weekly_reports", w.id, { md_reviewed_by: u.id, md_reviewed_at: nowIso() }, no + " reviewed by the MD"); closeModal(); render(); toast("Marked reviewed: the sheet now shows Approved by"); }, "primary") : "")
      + (canRemoveWeekly(u, w, p) ? btn("Remove", () => removeWeekly(w)) : "")
      + (edit && w.status !== "Sent to client" ? btn("Mark sent to client", async () => { await patch("weekly_reports", w.id, { status: "Sent to client", sent_at: nowIso() }, no + " sent to the client"); closeModal(); render(); toast("Marked as sent to the client"); }) : "");
    openModal(no + " · " + (p.code || ""), st + sheet + `<div class="form-actions">${acts}</div>`, (m) => { const mw = m.querySelector(".modal") || m.closest(".modal") || m; mw.classList.add("modal-wide"); });
  }
  function removeWeekly(w) {
    const no = weeklyNo(w);
    formModal("Remove " + no + "?", [{ name: "reason", label: "Reason", type: "textarea", required: true, placeholder: "Example: made by mistake, wrong week" }], async (v) => {
      await patch("weekly_reports", w.id, { removed_at: nowIso(), removed_by: me().id, removed_reason: String(v.reason || "").trim() }, no + " removed: " + String(v.reason || "").trim());
      closeAllModals(); render(); toast("Weekly report removed. You can make a new one for that week.");
    }, "Remove", { extraHtml: '<p class="muted small">The report disappears from the list. A new report can then be made for the same week.</p>' });
  }
  function weeklyTab(u) {
    const projs = myProjects(u).filter((p) => p.status !== "Completed" || liveWeekly().some((w) => w.project_id === p.id));
    const lastWs = weekMon(isoAdd(today(), -7)), md = boss(u);
    const due = projs.filter((p) => canWeekly(u, p) && !liveWeekly().some((w) => w.project_id === p.id && w.week_start === lastWs) && db.daily_reports.some((d) => d.project_id === p.id && d.report_date >= lastWs && d.report_date <= isoAdd(lastWs, 5)));
    const rows = liveWeekly().filter((w) => projs.some((p) => p.id === w.project_id)).filter(byProjectFilter).sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)) || String(a.project_id).localeCompare(String(b.project_id)));
    const newBtn = projs.some((p) => canWeekly(u, p)) ? btn("New weekly report", () => {
      const list = projs.filter((p) => canWeekly(u, p)); if (list.length === 1) return weeklyEditor(u, list[0]);
      formModal("New weekly report", [{ name: "project_id", label: "Project", type: "select", options: list.map((p) => [p.id, p.code + " " + p.name]), required: true },
        { name: "week", label: "Week (any day of it)", type: "date", value: lastWs, required: true }], async (v) => {
          const p = byId("projects", v.project_id), ws = weekMon(v.week), ex = liveWeekly().find((w) => w.project_id === p.id && w.week_start === ws);
          closeModal(); if (ex) openWeekly(ex); else weeklyEditor(u, p, null, ws);
        }, "Start");
    }, "primary") : "";
    return `${due.length ? `<div class="card wk-due"><b>Weekly report ready to check</b><p class="muted small">The system has written the draft for week ${weekNo(lastWs)} (${esc(fmtDate(lastWs))} – ${esc(fmtDate(isoAdd(lastWs, 5)))}) from the daily reports. Check it and send it to the client.</p>
      <div class="quick">${due.map((p) => btn(p.code + " · check draft", () => weeklyEditor(u, p))).join("")}</div></div>` : ""}
      ${toolbar(u, { buttons: newBtn })}
      ${table([{ label: "Week", get: (w) => `<b>W${esc(w.week_no)}</b><br><small>${esc(fmtDate(w.week_start))}</small>` }, { label: "Project", get: (w) => esc(repLabel(w)) }, { label: "Report", get: (w) => `<small>${esc(weeklyNo(w))}</small>` },
        { label: "Progress", get: (w) => `${esc(w.actual)}%${w.planned != null && w.planned !== "" ? ` <small class="muted">plan ${esc(w.planned)}%</small>` : ""}` }, { label: "Prepared by", get: (w) => esc(staffName(w.prepared_by)) },
        { label: "Status", get: (w) => badge(w.status || "Draft") }].concat(md ? [{ label: "MD review", get: (w) => w.md_reviewed_by ? '<span class="tag ok">Reviewed</span>' : '<span class="tag warn">Not yet</span>' }] : []), rows, openWeekly)}`;
  }

  // ================= v60 weekly report as a presentation (approved by Jack) =================
  // The same weekly report as 16:9 slides: PDF slides (ready to show) and a PowerPoint file the PM can still edit.
  // The PM chooses which slides go in, their order, and can add own slides (title + points); kept on the report (slides).
  const PPTX_LIB = "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js";
  const SLIDE_KEYS = ["cover", "glance", "packages", "scurve", "summary", "manpower", "safety", "issues", "lookahead", "photos", "thanks"];
  const SL = {
    en: { cover: "Cover", glance: "Week summary", packages: "Progress by work package", scurve: "S-curve: planned vs actual", summary: "Summary and works completed", manpower: "Workers per day", safety: "Health, safety and quality",
      issues: "Issues and actions", lookahead: "Plan for next week", photos: "Site photos", thanks: "Thank you",
      kGlance: "PROJECT AT A GLANCE", tGlance: (n) => "Week " + n + " summary", kPk: "PROGRESS OVERVIEW", kSum: "THIS WEEK", kMan: "MANPOWER AND WEATHER", kSafe: "HEALTH, SAFETY AND QUALITY", tSafe: "Safe and to standard",
      kIss: "ISSUES AND ACTIONS", tIss: "What we need", kLook: "LOOK-AHEAD", kPh: "PROGRESS PHOTOGRAPHS", tPh: "Site photos this week", kCustom: "WEEKLY PROGRESS REPORT",
      weekly: "WEEKLY PROGRESS REPORT", actualRing: "actual progress", workersDay: "per day", peak: (n) => "peak " + n, needsClient: (n) => n + " need the client", ltis: "lost-time incidents",
      days: (a, b) => "Day " + a + " of " + b, variance: (v) => v + " variance", barHelp: "ACTUAL (bar) vs PLANNED (line)", actPlan: "ACTUAL / PLAN", decision: "Client decision needed:",
      thanksSub: (n) => "Questions and decisions: " + n, prepared: (n, no) => "Prepared by " + n + " · Report No. " + no, avg: "Average", perDay: "workers per day", manDays: "Total man-days",
      thisWeekL: "this week", ot: "Overtime", evenings: (n) => n + (n === 1 ? " evening" : " evenings"), held: "held this week", passed: "passed", raised: "Defects raised", closed: "Defects closed" },
    km: { cover: "ទំព័រមុខ", glance: "សង្ខេបសប្តាហ៍", packages: "វឌ្ឍនភាពតាមផ្នែកការងារ", scurve: "ខ្សែកោង S៖ ផែនការ និងជាក់ស្តែង", summary: "សង្ខេប និងការងារបានបញ្ចប់", manpower: "កម្មករប្រចាំថ្ងៃ", safety: "សុខភាព សុវត្ថិភាព និងគុណភាព",
      issues: "បញ្ហា និងសកម្មភាព", lookahead: "ផែនការសប្តាហ៍ក្រោយ", photos: "រូបថតការដ្ឋាន", thanks: "សូមអរគុណ",
      kGlance: "ទិដ្ឋភាពគម្រោង", tGlance: (n) => "សង្ខេបសប្តាហ៍ទី " + n, kPk: "ទិដ្ឋភាពវឌ្ឍនភាព", kSum: "សប្តាហ៍នេះ", kMan: "កម្លាំងពលកម្ម និងអាកាសធាតុ", kSafe: "សុខភាព សុវត្ថិភាព និងគុណភាព", tSafe: "សុវត្ថិភាព និងស្តង់ដារ",
      kIss: "បញ្ហា និងសកម្មភាព", tIss: "អ្វីដែលយើងត្រូវការ", kLook: "ផែនការ", kPh: "រូបថតវឌ្ឍនភាព", tPh: "រូបថតការដ្ឋានសប្តាហ៍នេះ", kCustom: "របាយការណ៍វឌ្ឍនភាពប្រចាំសប្តាហ៍",
      weekly: "របាយការណ៍វឌ្ឍនភាពប្រចាំសប្តាហ៍", actualRing: "វឌ្ឍនភាពជាក់ស្តែង", workersDay: "ក្នុងមួយថ្ងៃ", peak: (n) => "ច្រើនបំផុត " + n, needsClient: (n) => n + " ត្រូវការម្ចាស់គម្រោង", ltis: "គ្រោះថ្នាក់បាត់បង់ពេលការងារ",
      days: (a, b) => "ថ្ងៃទី " + a + " នៃ " + b, variance: (v) => "គម្លាត " + v, barHelp: "ជាក់ស្តែង (របារ) និង ផែនការ (បន្ទាត់)", actPlan: "ជាក់ស្តែង / ផែនការ", decision: "ម្ចាស់គម្រោងត្រូវសម្រេច៖",
      thanksSub: (n) => "សំណួរ និងការសម្រេចចិត្ត៖ " + n, prepared: (n, no) => "រៀបចំដោយ " + n + " · លេខ " + no, avg: "ជាមធ្យម", perDay: "កម្មករក្នុងមួយថ្ងៃ", manDays: "ថ្ងៃពលកម្មសរុប",
      thisWeekL: "សប្តាហ៍នេះ", ot: "ថែមម៉ោង", evenings: (n) => n + " ល្ងាច", held: "ធ្វើសប្តាហ៍នេះ", passed: "ឆ្លងកាត់", raised: "កំហុសបានរកឃើញ", closed: "កំហុសបានបិទ" },
  };
  const slidesOf = (w) => { const saved = Array.isArray(w.slides) ? w.slides.filter((x) => x && (SLIDE_KEYS.includes(x.k) || x.k === "custom")) : [];
    const out = saved.map((x) => Object.assign({}, x)); SLIDE_KEYS.forEach((k, i) => { if (out.some((x) => x.k === k)) return; const prev = i ? out.findIndex((x) => x.k === SLIDE_KEYS[i - 1]) : -1; out.splice(prev + 1, 0, { k, on: true }); }); return out; };
  function deckData(w, lang) {
    const L = WL[lang], S = SL[lang], p = byId("projects", w.project_id) || {}, F = weeklyFacts(p, w.week_start), pm = byId("staff", w.prepared_by) || byId("staff", p.pm_id) || {};
    const pkgs = w.packages || [], lastAct = overallProgress(pkgs.map((x) => ({ weight: x.weight, progress: x.last })));
    const tot = p.start_date && p.end_date ? dayIdx(p.end_date) - dayIdx(p.start_date) + 1 : 0, now = p.start_date ? Math.min(tot, dayIdx(F.weekEnd) - dayIdx(p.start_date) + 1) : 0;
    const issues = (w.issues || []).filter((x) => String(x.desc || "").trim()), km = lang === "km";
    return { L, S, lang, km, p, w, F, pm, no: weeklyNo(w), pkgs, actual: Number(w.actual) || 0, planned: w.planned == null || w.planned === "" ? null : Number(w.planned), lastAct, tot, now,
      elapsed: tot > 0 && now > 0 ? Math.round(now * 100 / tot) : null, issues, works: wLines(w.works), look: wLines(w.lookahead), sf: w.safety || {}, wk: w.week_no || weekNo(w.week_start),
      period: wDate(w.week_start, lang) + " – " + wDate(F.weekEnd, lang), T: (x) => (km ? kmText(x) : x) };
  }
  // ---- HTML slides (PDF slides and the preview) ----
  const SLIDE_CSS = `<style id="gid-slide-css">.gs{width:1280px;height:720px;background:#fff;position:relative;overflow:hidden;font-family:"Plus Jakarta Sans","GID Khmer",system-ui,sans-serif;color:#17301f;box-sizing:border-box}
    .gs *{box-sizing:border-box}.gs .top{position:absolute;left:56px;right:56px;top:40px;display:flex;justify-content:space-between;align-items:flex-start}.gs .top h2{margin:0;font-size:34px;font-weight:800}
    .gs .k{font-size:13px;font-weight:700;letter-spacing:.14em;color:#2f8a4f;margin-bottom:6px}.gs .top img{height:38px}.gs .ft{position:absolute;left:56px;right:56px;bottom:26px;display:flex;justify-content:space-between;font-size:12px;color:#7b8b80;border-top:1px solid #e3eae4;padding-top:10px}
    .gs .body{position:absolute;left:56px;right:56px;top:140px;bottom:70px}.gs .kp{display:grid;gap:16px}.gs .kp>div{border:1px solid #dfe8e1;border-radius:16px;padding:16px 20px;background:#fbfdfb}
    .gs .kp small{display:block;font-size:12px;font-weight:700;color:#5d6e63;letter-spacing:.06em;text-transform:uppercase}.gs .kp b{display:block;font-size:44px;font-weight:800;color:#1f5133;margin-top:4px;line-height:1.1}.gs .kp em{font-style:normal;font-size:14px;color:#2f8a4f;font-weight:700}.gs .kp em.w{color:#9a6a00}
    .gs ul{margin:0;padding-left:22px}.gs li{margin:7px 0;font-size:18px;line-height:1.35}.gs .tag{display:inline-block;border-radius:999px;padding:4px 12px;font-size:13px;font-weight:700}.gs .ok{background:#dff1e3;color:#1f6b38}.gs .wr{background:#fff1d2;color:#8a5a00}.gs .bd{background:#fbe1df;color:#a3302b}
    .gs table{width:100%;border-collapse:collapse;font-size:16px}.gs th{background:#1f6b3a;color:#fff;text-align:left;padding:10px 14px;font-size:13px}.gs td{padding:12px 14px;border-bottom:1px solid #e3eae4}
    .gs.green{background:linear-gradient(120deg,#0f3a22 0%,#1f6b3a 55%,#2f8a4f 100%);color:#fff}.gs .gcp{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.25);border-radius:14px;padding:12px 18px}
    .gs .gcp small{display:block;font-size:12px;letter-spacing:.1em;color:#bfe3c8}.gs .gcp b{font-size:30px;font-weight:800}</style>`;
  const ensureSlideCss = () => { if (document.getElementById("gid-slide-css")) return; const d = document.createElement("div"); d.innerHTML = SLIDE_CSS; document.head.appendChild(d.firstElementChild); };
  function slideHtml(s, D, n) {
    const { L, S, p, F } = D, logo = LOGO_DATA || "img/logo-landscape.png", e = esc;
    const top = (k, t) => `<div class="top"><div><div class="k">${e(k)}</div><h2>${e(t)}</h2></div><img src="${logo}" alt=""></div>`;
    const ft = `<div class="ft"><span>${e(L.foot)}</span><span>${e(D.no)} · ${e(p.name || "")} · ${n}</span></div>`;
    const pct = (v) => v == null ? "—" : v + "%";
    if (s.k === "cover") return `<div class="gs green"><div style="position:absolute;right:-120px;top:50%;transform:translateY(-50%);width:620px;height:620px;background:url('img/logo-mark.png') center/contain no-repeat;opacity:.08;filter:brightness(0) invert(1)"></div>
      <div style="position:absolute;left:64px;top:60px;background:#fff;border-radius:14px;padding:10px 16px"><img src="${logo}" style="height:40px;display:block" alt=""></div>
      <div style="position:absolute;left:64px;top:210px;right:420px"><div style="font-size:15px;font-weight:700;letter-spacing:.2em;color:#bfe3c8">${e(S.weekly)} · ${e(L.week.toUpperCase())} ${D.wk}</div>
      <div style="font-size:${String(p.name || "").length > 26 ? 40 : 50}px;font-weight:800;line-height:1.1;margin:14px 0 18px">${e(p.name || "")}</div><div style="font-size:20px;color:#dceee0">${e([p.code, p.client, p.location].filter(Boolean).join(" · "))}</div>
      <div style="font-size:20px;color:#dceee0;margin-top:6px">${e(D.period)}</div><div style="display:flex;gap:14px;margin-top:40px"><div class="gcp"><small>${e(L.actual.toUpperCase())}</small><b>${pct(D.actual)}</b></div><div class="gcp"><small>${e(L.planned.toUpperCase())}</small><b>${pct(D.planned)}</b></div><div class="gcp"><small>${e(L.elapsed.toUpperCase())}</small><b>${pct(D.elapsed)}</b></div></div></div>
      <div style="position:absolute;left:64px;bottom:40px;color:#bfe3c8;font-size:14px">${e(S.prepared((D.pm.name || "") + (D.pm.title ? ", " + D.pm.title : ""), D.no))}</div></div>`;
    if (s.k === "glance") { const r = 110, c = 2 * Math.PI * r;
      return `<div class="gs">${top(S.kGlance, S.tGlance(D.wk))}<div class="body" style="display:grid;grid-template-columns:330px 1fr;gap:40px;align-items:center"><div style="text-align:center"><svg viewBox="0 0 300 300" width="300" height="300"><circle cx="150" cy="150" r="${r}" fill="none" stroke="#e8eee9" stroke-width="28"/>
        ${D.planned != null ? `<circle cx="150" cy="150" r="${r}" fill="none" stroke="#cfe0d3" stroke-width="28" stroke-dasharray="${(c * D.planned / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 150 150)"/>` : ""}
        <circle cx="150" cy="150" r="${r}" fill="none" stroke="#1f6b3a" stroke-width="28" stroke-linecap="round" stroke-dasharray="${(c * D.actual / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 150 150)"/>
        <text x="150" y="152" text-anchor="middle" font-weight="800" font-size="62" fill="#1f5133">${D.actual}%</text><text x="150" y="188" text-anchor="middle" font-size="16" fill="#5d6e63">${e(S.actualRing)}</text></svg></div>
        <div class="kp" style="grid-template-columns:repeat(3,1fr)"><div><small>${e(L.planned)}</small><b>${pct(D.planned)}</b><em class="w">${D.planned != null ? e(S.variance((D.actual - D.planned >= 0 ? "+" : "−") + Math.abs(D.actual - D.planned) + "%")) : "&nbsp;"}</em></div>
        <div><small>${e(L.thisWeek)}</small><b>${D.actual - D.lastAct >= 0 ? "+" : "−"}${Math.abs(D.actual - D.lastAct)}%</b><em>${D.lastAct}% → ${D.actual}%</em></div><div><small>${e(L.elapsed)}</small><b>${pct(D.elapsed)}</b><em class="w">${D.tot ? e(S.days(D.now, D.tot)) : "&nbsp;"}</em></div>
        <div><small>${e(L.workers)}</small><b>${F.avg}</b><em>${e(S.workersDay)} · ${e(S.peak(Math.max(0, ...F.days.map((d) => d.workers))))}</em></div><div><small>${e(L.s8)}</small><b>${D.issues.filter((x) => x.status !== "Closed").length}</b><em class="w">${e(S.needsClient(D.issues.filter((x) => x.by === "Client" && x.status !== "Closed").length))}</em></div>
        <div><small>${e(L.s6)}</small><b>${Number(D.sf.incidents) || 0}</b><em>${e(S.ltis)}</em></div></div></div>${ft}</div>`; }
    if (s.k === "packages") return `<div class="gs">${top(S.kPk, S.packages)}<div class="body"><div style="display:grid;grid-template-columns:200px 80px 1fr 150px 150px;gap:14px;font-size:13px;font-weight:700;color:#5d6e63;letter-spacing:.05em;padding-bottom:6px;border-bottom:2px solid #1f6b3a"><span>${e(L.pkg.toUpperCase())}</span><span>${e(L.weight.toUpperCase())}</span><span>${e(S.barHelp)}</span><span>${e(S.actPlan)}</span><span>${e(L.status.toUpperCase())}</span></div>
      ${D.pkgs.slice(0, 9).map((x) => { const pl = x.planned, ok = x.progress >= 100 || pl == null || x.progress >= pl - 5;
        return `<div style="display:grid;grid-template-columns:200px 80px 1fr 150px 150px;gap:14px;align-items:center;padding:${D.pkgs.length > 7 ? 9 : 14}px 0;border-bottom:1px solid #eef3ee"><b style="font-size:19px">${e(D.T(x.scope))}</b><span style="color:#5d6e63">${x.weight}%</span>
        <div style="position:relative;height:22px;background:#eef3ee;border-radius:6px;overflow:hidden">${pl != null ? `<i style="position:absolute;left:0;top:0;bottom:0;width:${pl}%;background:#cfe0d3"></i>` : ""}<i style="position:absolute;left:0;top:5px;bottom:5px;width:${x.progress}%;background:#1f6b3a;border-radius:4px"></i>${pl != null ? `<i style="position:absolute;left:${pl}%;top:0;bottom:0;width:2px;background:#5d6e63"></i>` : ""}</div>
        <span style="font-size:18px"><b>${x.progress}%</b> <span style="color:#7b8b80;font-size:14px">/ ${pct(pl)}</span></span><span class="tag ${x.progress >= 100 ? "ok" : ok ? "ok" : "wr"}">${e(x.progress >= 100 ? L.st.done : !x.progress ? L.st.start : ok ? L.st.ok : L.st.behind)}</span></div>`; }).join("")}</div>${ft}</div>`;
    if (s.k === "scurve") { const SC = scurveData(p, F.weekEnd, D.actual);
      return `<div class="gs">${top(S.kPk, S.scurve)}<div class="body">${SC ? `<div class="kp" style="grid-template-columns:repeat(3,1fr);margin-bottom:14px"><div style="padding:10px 18px"><small>${e(L.planned)}</small><b style="font-size:32px">${pct(SC.planNow)}</b></div><div style="padding:10px 18px"><small>${e(L.actual)}</small><b style="font-size:32px">${pct(SC.nowAct)}</b></div><div style="padding:10px 18px"><small>${e(L.variance || "Variance")}</small><b style="font-size:32px;color:${SC.planNow != null && SC.nowAct < SC.planNow ? "#a3302b" : "#1f5133"}">${SC.planNow == null ? "—" : (SC.nowAct - SC.planNow >= 0 ? "+" : "−") + Math.abs(SC.nowAct - SC.planNow) + "%"}</b></div></div>
        <svg viewBox="0 0 1168 380" width="1168" height="380" xmlns="http://www.w3.org/2000/svg" font-family="Plus Jakarta Sans, GID Khmer, sans-serif">${scurveSvg(SC, 1168, 380, D.km ? "សប្តាហ៍នេះ · W" : "This week · W", SC_COL)}</svg>` : `<p style="font-size:20px">${e(L.none)}</p>`}</div>${ft}</div>`; }
    if (s.k === "summary") { const half = Math.ceil(D.works.length / 2), list = (a) => `<ul>${a.map((x) => `<li>${e(x)}</li>`).join("")}</ul>`, two = D.works.length > 7;
      return `<div class="gs">${top(S.kSum, S.summary)}<div class="body" style="display:grid;grid-template-columns:1fr 1.25fr;gap:40px"><div style="background:#f3f8f3;border-radius:18px;padding:24px 26px;overflow:hidden"><div class="k" style="margin-bottom:10px">${e(L.s1.toUpperCase())}</div><p style="font-size:${String(D.w.summary || "").length > 420 ? 15 : 18}px;line-height:1.5;margin:0">${e(D.w.summary || "")}</p></div>
        <div><div class="k">${e(L.s4.toUpperCase())}</div>${two ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px">${list(D.works.slice(0, half))}${list(D.works.slice(half, 28))}</div>` : list(D.works)}</div></div>${ft}</div>`; }
    if (s.k === "manpower") { const mx = Math.max(10, ...F.days.map((d) => d.workers)), WX = { Sunny: "☀", Cloudy: "☁" };
      return `<div class="gs">${top(S.kMan, S.manpower)}<div class="body" style="display:grid;grid-template-columns:1fr 300px;gap:40px"><div style="display:flex;align-items:flex-end;border-bottom:2px solid #dfe8e1;padding-bottom:4px">
        ${F.days.map((d) => `<div style="flex:1;text-align:center"><div style="font-size:20px;font-weight:800;color:#1f5133">${d.workers || "—"}</div><div style="height:${Math.round((d.workers || 0) / mx * 330)}px;background:linear-gradient(180deg,#2f8a4f,#1f6b3a);border-radius:8px 8px 3px 3px;margin:6px 14px 0"></div><div style="font-size:15px;color:#5d6e63;margin-top:8px">${e(wDate(d.date, D.lang).replace(/ \d{4}$/, ""))}</div><div style="font-size:13px;color:#7b8b80;min-height:18px">${e(D.T(d.weather || ""))}</div></div>`).join("")}</div>
        <div class="kp"><div><small>${e(S.avg)}</small><b>${F.avg}</b><em>${e(S.perDay)}</em></div><div><small>${e(S.manDays)}</small><b>${F.manDays}</b><em>${e(S.thisWeekL)}</em></div><div><small>${e(S.ot)}</small><b>${F.overtime}</b><em>${e(S.evenings(F.overtime))}</em></div></div></div>${ft}</div>`; }
    if (s.k === "safety") return `<div class="gs">${top(S.kSafe, S.tSafe)}<div class="body"><div class="kp" style="grid-template-columns:repeat(3,1fr);grid-auto-rows:225px">
      <div><small>${e(L.toolbox)}</small><b>${Number(D.sf.toolbox) || 0}</b><em>${e(S.thisWeekL)}</em></div><div><small>${e(L.lti)}</small><b>${Number(D.sf.incidents) || 0}</b><em>${e(S.thisWeekL)}</em></div><div><small>${e(L.near)}</small><b>${Number(D.sf.near_miss) || 0}</b><em>${e(S.thisWeekL)}</em></div>
      <div><small>${e(L.insp)}</small><b>${F.inspections}</b><em>${F.inspPassed} ${e(S.passed)}</em></div><div><small>${e(S.raised)}</small><b>${F.defectsRaised}</b><em>${e(S.thisWeekL)}</em></div><div><small>${e(S.closed)}</small><b>${F.defectsClosed}</b><em>${e(S.thisWeekL)}</em></div></div></div>${ft}</div>`;
    if (s.k === "issues") { const cl = D.issues.find((x) => x.by === "Client" && x.status !== "Closed");
      return `<div class="gs">${top(S.kIss, S.tIss)}<div class="body"><table><thead><tr><th style="width:50px">No.</th><th>${e(L.desc)}</th><th style="width:150px">${e(L.by)}</th><th style="width:170px">${e(L.needed)}</th><th style="width:150px">${e(L.status)}</th></tr></thead><tbody>
        ${D.issues.slice(0, 8).map((x, i) => `<tr style="${x.by === "Client" ? "background:#fff8e6" : ""}"><td>${i + 1}</td><td>${e(x.desc)}</td><td>${x.by === "Client" ? "<b>" + e(D.T("Client")) + "</b>" : e(D.T(x.by || "GID"))}</td><td>${x.needed ? e(wDate(x.needed, D.lang)) : "—"}</td><td><span class="tag ${x.status === "Closed" ? "ok" : x.status === "Open" ? "bd" : "wr"}">${e(D.T(x.status || "Open"))}</span></td></tr>`).join("") || `<tr><td colspan="5">${e(L.none)}</td></tr>`}</tbody></table>
        ${cl ? `<div style="margin-top:22px;background:#fff8e6;border-left:5px solid #e0a100;border-radius:10px;padding:14px 18px;font-size:17px"><b>${e(S.decision)}</b> ${e(cl.desc)}${cl.needed ? " · " + e(wDate(cl.needed, D.lang)) : ""}</div>` : ""}</div>${ft}</div>`; }
    if (s.k === "lookahead") { const l = D.look.slice(0, 8), cols = l.length > 4 ? 4 : Math.max(1, l.length);
      return `<div class="gs">${top(S.kLook, S.lookahead)}<div class="body" style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:18px;align-content:start">${l.map((x, i) => `<div style="border:1px solid #dfe8e1;border-radius:18px;padding:22px;background:#fbfdfb;min-height:${l.length > 4 ? 190 : 400}px"><div style="width:44px;height:44px;border-radius:12px;background:#1f6b3a;color:#fff;font-weight:800;font-size:20px;line-height:44px;text-align:center">${i + 1}</div><div style="font-size:${l.length > 4 ? 18 : 21}px;font-weight:700;margin-top:16px;line-height:1.3">${e(x)}</div></div>`).join("") || `<p style="font-size:20px">${e(L.none)}</p>`}</div>${ft}</div>`; }
    if (s.k === "photos") return `<div class="gs">${top(S.kPh, S.tPh)}<div class="body" style="top:128px;display:grid;grid-template-columns:repeat(3,1fr);gap:18px 22px;align-content:start">${F.photos.slice(0, 6).map((x, i) => `<div><div style="height:200px;border-radius:14px;background:#eef3ee url('${String(x.src).replace(/'/g, "%27")}') center/cover"></div><div style="font-size:15px;margin-top:8px"><b style="color:#1f6b3a">${i + 1}</b> · ${e(x.cap || "")} <span style="color:#7b8b80">· ${e(wDate(x.date, D.lang))}</span></div></div>`).join("") || `<p style="font-size:20px">${e(L.none)}</p>`}</div>${ft}</div>`;
    if (s.k === "thanks") return `<div class="gs green"><div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center"><div style="background:#fff;border-radius:16px;padding:14px 22px"><img src="${logo}" style="height:52px;display:block" alt=""></div>
      <div style="font-size:46px;font-weight:800;margin-top:36px">${e(S.thanks)}</div><div style="font-size:20px;color:#dceee0;margin-top:10px">${e(S.thanksSub((D.pm.name || "") + (D.pm.title ? ", " + D.pm.title : "")))}</div><div style="font-size:16px;color:#bfe3c8;margin-top:30px">${e(L.foot)}</div></div></div>`;
    // the PM's own slide: a title and points
    const pts = wLines(s.text);
    return `<div class="gs">${top(S.kCustom, s.title || "")}<div class="body">${pts.length > 7 ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:30px"><ul>${pts.slice(0, Math.ceil(pts.length / 2)).map((x) => `<li style="font-size:20px">${e(x)}</li>`).join("")}</ul><ul>${pts.slice(Math.ceil(pts.length / 2), 20).map((x) => `<li style="font-size:20px">${e(x)}</li>`).join("")}</ul></div>` : `<ul>${pts.map((x) => `<li style="font-size:22px;margin:12px 0">${e(x)}</li>`).join("")}</ul>`}</div>${ft}</div>`;
  }
  async function slidesPdf(w, lang, list) {
    const D = deckData(w, lang); ensureSlideCss(); toast(lang === "km" ? "កំពុងបង្កើត PDF…" : "Making the slides…");
    const host = document.createElement("div"); host.className = "notr nonames"; host.style.cssText = "position:fixed;left:-20000px;top:0;width:1280px"; document.body.appendChild(host);
    try {
      await Promise.all(PDF_LIBS.map(loadScript));
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
      host.innerHTML = list.map((s, i) => slideHtml(s, D, i + 1)).join("");
      for (const el of host.querySelectorAll('[style*="url("]')) { const st = el.getAttribute("style"), m = /url\('([^']+)'\)/.exec(st); if (m && isRef(m[1])) el.setAttribute("style", st.replace(m[0], "url('" + (await resolveRef(m[1])) + "')")); }
      await pdfLocalizeImgs(host);
      await new Promise((r) => setTimeout(r, 300));
      const pdf = new window.jspdf.jsPDF({ orientation: "landscape", unit: "px", format: [1280, 720], compress: true, hotfixes: ["px_scaling"] });
      const pages = [...host.querySelectorAll(".gs")];
      for (let i = 0; i < pages.length; i++) {
        const cv = await pdfCanvas(pages[i], { scale: isIOS() ? 1.2 : 1.5, useCORS: true, backgroundColor: "#ffffff", logging: false });
        if (i) pdf.addPage([1280, 720], "landscape");
        pdf.addImage(cv.toDataURL("image/jpeg", 0.88), "JPEG", 0, 0, 1280, 720); cv.width = cv.height = 0;
      }
      host.remove();
      pdfDeliver(pdf.output("blob"), D.no + "-slides-" + (lang === "km" ? "KH" : "EN") + ".pdf");
    } catch (err) { host.remove(); toast("Could not make the slides: " + ((err && err.message) || err), true); }
  }
  // ---- PowerPoint (editable) ----
  async function asDataUrl(src) {
    try { const u = await resolveRef(src); if (/^data:/.test(u)) return u; const r = await fetch(u, { mode: "cors", credentials: "omit" }); if (!r.ok) return null; const b = await r.blob();
      return await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(null); fr.readAsDataURL(b); }); } catch (e) { return null; }
  }
  function deliverFile(blob, name) {
    const url = URL.createObjectURL(blob);
    try { const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { /* the button below still works */ }
    const file = typeof File === "function" ? new File([blob], name, { type: blob.type }) : null, canShare = !!(file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] }));
    openModal(name, `<p>${esc(name)} is ready.</p><div class="form-actions"><a class="btn primary" href="${url}" download="${esc(name)}">Download</a>${canShare ? '<button class="btn" id="df-share">Share</button>' : ""}<button class="btn" data-act="${act(modalBack)}">Close</button></div>`,
      (m) => { const s = m.querySelector("#df-share"); if (s) s.onclick = () => navigator.share({ files: [file], title: name }).catch(() => {}); });
  }
  async function slidesPptx(w, lang, list) {
    const D = deckData(w, lang), { L, S, p, F } = D;
    toast(lang === "km" ? "កំពុងបង្កើត PowerPoint…" : "Making the PowerPoint…");
    try {
      await loadScript(PPTX_LIB);
      const P = new window.PptxGenJS(); P.layout = "LAYOUT_WIDE"; P.title = D.no + " " + (p.name || ""); P.company = "Green In Design Co., Ltd";
      const FONT = D.km ? "Noto Sans Khmer" : "Calibri", G = "1F6B3A", G2 = "2F8A4F", INK = "17301F", MUTE = "5D6E63", LINE = "DFE8E1";
      const logo = await asDataUrl("img/logo-landscape.png"), mark = await asDataUrl("img/logo-mark.png");
      const photos = await Promise.all(F.photos.slice(0, 6).map(async (x) => Object.assign({}, x, { data: await asDataUrl(x.src) })));
      const head = (sl, k, t) => { sl.addText(k, { x: 0.6, y: 0.35, w: 9, h: 0.3, fontFace: FONT, fontSize: 11, bold: true, color: G2, charSpacing: 2 }); sl.addText(t, { x: 0.6, y: 0.62, w: 10, h: 0.6, fontFace: FONT, fontSize: 28, bold: true, color: INK });
        if (logo) sl.addImage({ data: logo, x: 11.0, y: 0.42, w: 1.75, h: 0.45, sizing: { type: "contain", w: 1.75, h: 0.45 } }); };
      const foot = (sl, n) => { sl.addShape(P.ShapeType.line, { x: 0.6, y: 6.95, w: 12.13, h: 0, line: { color: "E3EAE4", width: 0.75 } });
        sl.addText(L.foot, { x: 0.6, y: 7.0, w: 7, h: 0.3, fontFace: FONT, fontSize: 9, color: "7B8B80" }); sl.addText(D.no + " · " + (p.name || "") + " · " + n, { x: 6.7, y: 7.0, w: 6.03, h: 0.3, fontFace: FONT, fontSize: 9, color: "7B8B80", align: "right" }); };
      const tile = (sl, x, y, w, h, label, value, sub, warn) => { sl.addShape(P.ShapeType.roundRect, { x, y, w, h, fill: { color: "FBFDFB" }, line: { color: LINE, width: 0.75 }, rectRadius: 0.12 });
        sl.addText(String(label).toUpperCase(), { x: x + 0.18, y: y + 0.12, w: w - 0.3, h: 0.28, fontFace: FONT, fontSize: 9, bold: true, color: MUTE });
        sl.addText(String(value), { x: x + 0.18, y: y + 0.38, w: w - 0.3, h: 0.7, fontFace: FONT, fontSize: 32, bold: true, color: "1F5133" });
        if (sub) sl.addText(String(sub), { x: x + 0.18, y: y + h - 0.42, w: w - 0.3, h: 0.3, fontFace: FONT, fontSize: 10.5, bold: true, color: warn ? "9A6A00" : G2 }); };
      const pct = (v) => v == null ? "—" : v + "%";
      const green = (sl) => { sl.background = { color: G }; sl.addShape(P.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 7.5, fill: { type: "solid", color: "0F3A22", transparency: 55 }, line: { color: "0F3A22", transparency: 100 } }); };
      list.forEach((s, i) => {
        const n = i + 1, sl = P.addSlide();
        if (s.k === "cover") {
          green(sl); if (mark) sl.addImage({ data: mark, x: 8.6, y: 1.1, w: 5.3, h: 5.3, transparency: 92 });
          sl.addShape(P.ShapeType.roundRect, { x: 0.65, y: 0.6, w: 2.3, h: 0.75, fill: { color: "FFFFFF" }, line: { color: "FFFFFF" }, rectRadius: 0.12 }); if (logo) sl.addImage({ data: logo, x: 0.8, y: 0.68, w: 2.0, h: 0.58, sizing: { type: "contain", w: 2.0, h: 0.58 } });
          sl.addText(S.weekly + " · " + L.week.toUpperCase() + " " + D.wk, { x: 0.65, y: 2.1, w: 8, h: 0.35, fontFace: FONT, fontSize: 13, bold: true, color: "BFE3C8", charSpacing: 3 });
          sl.addText(p.name || "", { x: 0.65, y: 2.5, w: 8.2, h: 1.0, fontFace: FONT, fontSize: 40, bold: true, color: "FFFFFF", fit: "shrink" });
          sl.addText([p.code, p.client, p.location].filter(Boolean).join(" · ") + "\n" + D.period, { x: 0.65, y: 3.5, w: 8, h: 0.8, fontFace: FONT, fontSize: 16, color: "DCEEE0" });
          [[L.actual, pct(D.actual)], [L.planned, pct(D.planned)], [L.elapsed, pct(D.elapsed)]].forEach(([k, v], j) => { const x = 0.65 + j * 2.0;
            sl.addShape(P.ShapeType.roundRect, { x, y: 4.55, w: 1.8, h: 0.95, fill: { color: "FFFFFF", transparency: 88 }, line: { color: "FFFFFF", transparency: 70 }, rectRadius: 0.12 });
            sl.addText(String(k).toUpperCase(), { x: x + 0.15, y: 4.62, w: 1.6, h: 0.25, fontFace: FONT, fontSize: 8.5, color: "BFE3C8" }); sl.addText(v, { x: x + 0.15, y: 4.87, w: 1.6, h: 0.5, fontFace: FONT, fontSize: 24, bold: true, color: "FFFFFF" }); });
          sl.addText(S.prepared((D.pm.name || "") + (D.pm.title ? ", " + D.pm.title : ""), D.no), { x: 0.65, y: 6.85, w: 9, h: 0.3, fontFace: FONT, fontSize: 11, color: "BFE3C8" });
          return;
        }
        if (s.k === "thanks") {
          green(sl); sl.addShape(P.ShapeType.roundRect, { x: 5.17, y: 2.0, w: 3.0, h: 0.95, fill: { color: "FFFFFF" }, line: { color: "FFFFFF" }, rectRadius: 0.14 }); if (logo) sl.addImage({ data: logo, x: 5.35, y: 2.1, w: 2.64, h: 0.75, sizing: { type: "contain", w: 2.64, h: 0.75 } });
          sl.addText(S.thanks, { x: 0, y: 3.3, w: 13.33, h: 0.8, fontFace: FONT, fontSize: 38, bold: true, color: "FFFFFF", align: "center" });
          sl.addText(S.thanksSub((D.pm.name || "") + (D.pm.title ? ", " + D.pm.title : "")), { x: 0, y: 4.1, w: 13.33, h: 0.4, fontFace: FONT, fontSize: 16, color: "DCEEE0", align: "center" });
          sl.addText(L.foot, { x: 0, y: 4.75, w: 13.33, h: 0.35, fontFace: FONT, fontSize: 12, color: "BFE3C8", align: "center" }); return;
        }
        if (s.k === "glance") {
          head(sl, S.kGlance, S.tGlance(D.wk));
          sl.addChart(P.ChartType.doughnut, [{ name: "Progress", labels: [L.actual, ""], values: [D.actual, Math.max(0, 100 - D.actual)] }], { x: 0.7, y: 1.6, w: 3.6, h: 3.6, holeSize: 70, chartColors: [G, "E8EEE9"], showLegend: false, showValue: false, showPercent: false, dataLabelColor: "FFFFFF" });
          sl.addText([{ text: D.actual + "%", options: { fontSize: 36, bold: true, color: "1F5133", breakLine: true } }, { text: S.actualRing, options: { fontSize: 11, color: MUTE } }], { x: 1.2, y: 2.85, w: 2.6, h: 1.1, fontFace: FONT, align: "center" });
          const T6 = [[L.planned, pct(D.planned), D.planned != null ? S.variance((D.actual - D.planned >= 0 ? "+" : "−") + Math.abs(D.actual - D.planned) + "%") : "", true], [L.thisWeek, (D.actual - D.lastAct >= 0 ? "+" : "−") + Math.abs(D.actual - D.lastAct) + "%", D.lastAct + "% → " + D.actual + "%"],
            [L.elapsed, pct(D.elapsed), D.tot ? S.days(D.now, D.tot) : "", true], [L.workers, F.avg, S.workersDay + " · " + S.peak(Math.max(0, ...F.days.map((d) => d.workers)))],
            [L.s8, D.issues.filter((x) => x.status !== "Closed").length, S.needsClient(D.issues.filter((x) => x.by === "Client" && x.status !== "Closed").length), true], [L.s6, Number(D.sf.incidents) || 0, S.ltis]];
          T6.forEach((t, j) => tile(sl, 4.9 + (j % 3) * 2.65, 1.9 + Math.floor(j / 3) * 1.75, 2.45, 1.55, t[0], t[1], t[2], t[3])); foot(sl, n); return;
        }
        if (s.k === "packages") {
          head(sl, S.kPk, S.packages);
          const rows = [[L.pkg, L.weight, L.lastW, L.thisW, L.planned, L.status].map((t) => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: G } } }))].concat(D.pkgs.map((x) => { const ok = x.progress >= 100 || x.planned == null || x.progress >= x.planned - 5;
            return [{ text: D.T(x.scope), options: { bold: true } }, x.weight + "%", x.last + "%", { text: x.progress + "%", options: { bold: true } }, pct(x.planned), { text: x.progress >= 100 ? L.st.done : !x.progress ? L.st.start : ok ? L.st.ok : L.st.behind, options: { color: ok ? "1F6B38" : "8A5A00", bold: true } }]; }));
          sl.addTable(rows, { x: 0.6, y: 1.55, w: 6.4, fontFace: FONT, fontSize: 12, color: INK, border: { type: "solid", color: "E3EAE4", pt: 0.75 }, rowH: 0.42, colW: [1.55, 0.8, 0.9, 0.9, 0.95, 1.3] });
          if (D.pkgs.length) sl.addChart(P.ChartType.bar, [{ name: L.actual, labels: D.pkgs.map((x) => D.T(x.scope)), values: D.pkgs.map((x) => x.progress) }].concat(D.pkgs.some((x) => x.planned != null) ? [{ name: L.planned, labels: D.pkgs.map((x) => D.T(x.scope)), values: D.pkgs.map((x) => x.planned || 0) }] : []),
            { x: 7.3, y: 1.45, w: 5.45, h: 5.2, barDir: "bar", barGrouping: "clustered", chartColors: [G, "CFE0D3"], valAxisMaxVal: 100, valAxisMinVal: 0, showValue: true, dataLabelFontSize: 9, dataLabelFormatCode: '0"%"', catAxisLabelFontFace: FONT, valAxisLabelFontFace: FONT, catAxisLabelFontSize: 11, valAxisLabelFontSize: 9, showLegend: true, legendPos: "b", legendFontFace: FONT, valGridLine: { color: "E6EEE7", size: 0.5 }, catAxisOrientation: "maxMin" });
          foot(sl, n); return;
        }
        if (s.k === "scurve") {
          head(sl, S.kPk, S.scurve); const SC = scurveData(p, F.weekEnd, D.actual);
          if (SC) {
            tile(sl, 0.6, 1.45, 3.9, 1.3, L.planned, pct(SC.planNow), ""); tile(sl, 4.7, 1.45, 3.9, 1.3, L.actual, pct(SC.nowAct), "");
            tile(sl, 8.8, 1.45, 3.93, 1.3, L.variance || "Variance", SC.planNow == null ? "—" : (SC.nowAct - SC.planNow >= 0 ? "+" : "−") + Math.abs(SC.nowAct - SC.planNow) + "%", "", SC.planNow != null && SC.nowAct < SC.planNow);
            const labs = SC.weeks.map((w) => "W" + w.n), last = SC.weeks.reduce((m, w, i) => w.act != null ? i : m, 0);
            // the actual line runs to this week; after it the points are left empty (a gap, not zero)
            sl.addChart(P.ChartType.line, [{ name: L.planned, labels: labs, values: SC.weeks.map((w) => w.plan == null ? null : w.plan) }, { name: L.actual, labels: labs, values: SC.weeks.map((w, i) => i <= last ? (w.act != null ? w.act : null) : null) }],
              { x: 0.6, y: 2.9, w: 12.13, h: 3.9, chartColors: ["9FB3A5", G], lineSize: 2.5, lineDataSymbol: "none", valAxisMaxVal: 100, valAxisMinVal: 0, valAxisLabelFormatCode: '0"%"', displayBlanksAs: "span",
                catAxisLabelFontFace: FONT, valAxisLabelFontFace: FONT, catAxisLabelFontSize: 10, valAxisLabelFontSize: 10, valGridLine: { color: "E6EEE7", size: 0.5 }, showLegend: true, legendPos: "t", legendFontFace: FONT, legendFontSize: 11 });
          } else sl.addText(L.none, { x: 0.6, y: 1.6, w: 10, h: 0.5, fontFace: FONT, fontSize: 16, color: INK });
          foot(sl, n); return;
        }
        if (s.k === "summary") {
          head(sl, S.kSum, S.summary);
          sl.addShape(P.ShapeType.roundRect, { x: 0.6, y: 1.55, w: 5.2, h: 5.15, fill: { color: "F3F8F3" }, line: { color: "F3F8F3" }, rectRadius: 0.18 });
          sl.addText([{ text: L.s1.toUpperCase(), options: { fontSize: 11, bold: true, color: G2, breakLine: true } }, { text: " ", options: { fontSize: 6, breakLine: true } }, { text: D.w.summary || "", options: { fontSize: 15, color: INK } }], { x: 0.85, y: 1.75, w: 4.75, h: 4.8, fontFace: FONT, valign: "top", fit: "shrink" });
          sl.addText(L.s4.toUpperCase(), { x: 6.2, y: 1.55, w: 6, h: 0.3, fontFace: FONT, fontSize: 11, bold: true, color: G2 });
          const half = D.works.length > 7 ? Math.ceil(D.works.length / 2) : D.works.length, bl = (a) => a.map((t) => ({ text: t, options: { bullet: true, breakLine: true } }));
          sl.addText(bl(D.works.slice(0, half)), { x: 6.2, y: 1.9, w: D.works.length > 7 ? 3.2 : 6.5, h: 4.8, fontFace: FONT, fontSize: 13, color: INK, valign: "top", paraSpaceAfter: 4, fit: "shrink" });
          if (D.works.length > 7) sl.addText(bl(D.works.slice(half, 28)), { x: 9.5, y: 1.9, w: 3.25, h: 4.8, fontFace: FONT, fontSize: 13, color: INK, valign: "top", paraSpaceAfter: 4, fit: "shrink" });
          foot(sl, n); return;
        }
        if (s.k === "manpower") {
          head(sl, S.kMan, S.manpower);
          sl.addChart(P.ChartType.bar, [{ name: L.workers, labels: F.days.map((d) => wDate(d.date, D.lang).replace(/ \d{4}$/, "") + (d.weather ? "\n" + D.T(d.weather) : "")), values: F.days.map((d) => d.workers || 0) }],
            { x: 0.6, y: 1.5, w: 8.6, h: 5.2, barDir: "col", chartColors: [G], showValue: true, dataLabelFontSize: 12, dataLabelFontBold: true, dataLabelColor: "1F5133", catAxisLabelFontFace: FONT, valAxisLabelFontFace: FONT, catAxisLabelFontSize: 11, valAxisHidden: true, valGridLine: { style: "none" }, showLegend: false, barGapWidthPct: 60 });
          tile(sl, 9.6, 1.6, 3.1, 1.55, S.avg, F.avg, S.perDay); tile(sl, 9.6, 3.3, 3.1, 1.55, S.manDays, F.manDays, S.thisWeekL); tile(sl, 9.6, 5.0, 3.1, 1.55, S.ot, F.overtime, S.evenings(F.overtime)); foot(sl, n); return;
        }
        if (s.k === "safety") {
          head(sl, S.kSafe, S.tSafe);
          [[L.toolbox, Number(D.sf.toolbox) || 0, S.thisWeekL], [L.lti, Number(D.sf.incidents) || 0, S.thisWeekL], [L.near, Number(D.sf.near_miss) || 0, S.thisWeekL], [L.insp, F.inspections, F.inspPassed + " " + S.passed], [S.raised, F.defectsRaised, S.thisWeekL], [S.closed, F.defectsClosed, S.thisWeekL]]
            .forEach((t, j) => tile(sl, 0.6 + (j % 3) * 4.1, 1.6 + Math.floor(j / 3) * 2.6, 3.9, 2.35, t[0], t[1], t[2])); foot(sl, n); return;
        }
        if (s.k === "issues") {
          head(sl, S.kIss, S.tIss);
          const rows = [["No.", L.desc, L.by, L.needed, L.status].map((t) => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: G } } }))].concat(D.issues.slice(0, 9).map((x, j) => { const f = x.by === "Client" ? { fill: { color: "FFF8E6" } } : {};
            return [{ text: String(j + 1), options: f }, { text: x.desc, options: f }, { text: D.T(x.by || "GID"), options: Object.assign({ bold: x.by === "Client" }, f) }, { text: x.needed ? wDate(x.needed, D.lang) : "—", options: f }, { text: D.T(x.status || "Open"), options: Object.assign({ bold: true, color: x.status === "Closed" ? "1F6B38" : x.status === "Open" ? "A3302B" : "8A5A00" }, f) }]; }));
          if (D.issues.length) sl.addTable(rows, { x: 0.6, y: 1.55, w: 12.13, fontFace: FONT, fontSize: 13, color: INK, border: { type: "solid", color: "E3EAE4", pt: 0.75 }, rowH: 0.45, colW: [0.6, 6.9, 1.5, 1.6, 1.53] });
          else sl.addText(L.none, { x: 0.6, y: 1.6, w: 10, h: 0.5, fontFace: FONT, fontSize: 16, color: INK });
          const cl = D.issues.find((x) => x.by === "Client" && x.status !== "Closed");
          if (cl) sl.addText([{ text: S.decision + " ", options: { bold: true } }, { text: cl.desc + (cl.needed ? " · " + wDate(cl.needed, D.lang) : "") }], { x: 0.6, y: Math.min(6.15, 1.55 + 0.45 * (Math.min(9, D.issues.length) + 1) + 0.3), w: 12.13, h: 0.55, fontFace: FONT, fontSize: 14, color: INK, fill: { color: "FFF8E6" }, line: { color: "E0A100", width: 1 }, margin: 0.15 });
          foot(sl, n); return;
        }
        if (s.k === "lookahead") {
          head(sl, S.kLook, S.lookahead);
          const l = D.look.slice(0, 8), per = l.length > 4 ? 4 : Math.max(1, l.length), cw = (12.13 - (per - 1) * 0.25) / per, chh = l.length > 4 ? 2.4 : 4.8;
          l.forEach((t, j) => { const x = 0.6 + (j % per) * (cw + 0.25), y = 1.6 + Math.floor(j / per) * (chh + 0.25);
            sl.addShape(P.ShapeType.roundRect, { x, y, w: cw, h: chh, fill: { color: "FBFDFB" }, line: { color: LINE, width: 0.75 }, rectRadius: 0.16 });
            sl.addShape(P.ShapeType.roundRect, { x: x + 0.25, y: y + 0.25, w: 0.5, h: 0.5, fill: { color: G }, line: { color: G }, rectRadius: 0.1 }); sl.addText(String(j + 1), { x: x + 0.25, y: y + 0.25, w: 0.5, h: 0.5, fontFace: FONT, fontSize: 16, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
            sl.addText(t, { x: x + 0.25, y: y + 0.9, w: cw - 0.5, h: chh - 1.1, fontFace: FONT, fontSize: 16, bold: true, color: INK, valign: "top", fit: "shrink" }); });
          if (!l.length) sl.addText(L.none, { x: 0.6, y: 1.6, w: 10, h: 0.5, fontFace: FONT, fontSize: 16, color: INK });
          foot(sl, n); return;
        }
        if (s.k === "photos") {
          head(sl, S.kPh, S.tPh);
          photos.forEach((x, j) => { const cx = 0.6 + (j % 3) * 4.1, cy = 1.4 + Math.floor(j / 3) * 2.75;
            if (x.data) sl.addImage({ data: x.data, x: cx, y: cy, w: 3.9, h: 2.15, sizing: { type: "cover", w: 3.9, h: 2.15 } }); else sl.addShape(P.ShapeType.rect, { x: cx, y: cy, w: 3.9, h: 2.15, fill: { color: "EEF3EE" }, line: { color: "EEF3EE" } });
            sl.addText([{ text: String(j + 1), options: { bold: true, color: G } }, { text: " · " + (x.cap || "") + "  " }, { text: wDate(x.date, D.lang), options: { color: "7B8B80" } }], { x: cx, y: cy + 2.18, w: 3.9, h: 0.35, fontFace: FONT, fontSize: 11, color: INK }); });
          if (!photos.length) sl.addText(L.none, { x: 0.6, y: 1.6, w: 10, h: 0.5, fontFace: FONT, fontSize: 16, color: INK });
          foot(sl, n); return;
        }
        head(sl, S.kCustom, s.title || "");
        sl.addText(wLines(s.text).map((t) => ({ text: t, options: { bullet: true, breakLine: true } })), { x: 0.6, y: 1.6, w: 12.13, h: 5.1, fontFace: FONT, fontSize: 18, color: INK, valign: "top", paraSpaceAfter: 8, fit: "shrink" });
        foot(sl, n);
      });
      const PT = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
      let blob = await P.write({ outputType: "blob" });
      try { // drop the empty folder entries: some cloud drives refuse files that carry them
        await loadScript(ZIP_LIB); const z = await window.JSZip.loadAsync(blob), out = new window.JSZip();
        for (const k of Object.keys(z.files)) { const f = z.files[k]; if (!f.dir) out.file(k, await f.async("uint8array"), { createFolders: false }); }
        blob = await out.generateAsync({ type: "blob", mimeType: PT, compression: "DEFLATE" });
      } catch (e) { /* keep the file as made */ }
      deliverFile(blob instanceof Blob ? blob : new Blob([blob], { type: PT }), D.no + "-" + (lang === "km" ? "KH" : "EN") + ".pptx");
    } catch (err) { toast("Could not make the PowerPoint: " + ((err && err.message) || err), true); }
  }
  // ---- choose slides, order, own slides ----
  function openPresentation(w) {
    const u = me(), p = byId("projects", w.project_id) || {}, edit = canWeekly(u, p);
    let list = slidesOf(w), lang = window.I18N && I18N.lang === "km" ? "km" : "en", sel = 0;
    const name = (s) => s.k === "custom" ? (s.title || "My slide") : SL.en[s.k];
    const body = () => `<p class="muted small">Tick the slides to include, change their order with the arrows, or add your own slide. Then make the PDF slides or the PowerPoint file.</p>
      <div class="pr-wrap"><ol class="pr-list">${list.map((s, i) => `<li class="${i === sel ? "on" : ""}" data-i="${i}"><label class="chk"><input type="checkbox" class="pr-on" data-i="${i}" ${s.on !== false ? "checked" : ""}> <span>${esc(name(s))}</span></label>
        <span class="pr-act"><button type="button" class="btn small pr-up" data-i="${i}" aria-label="Move up" ${i ? "" : "disabled"}>↑</button><button type="button" class="btn small pr-dn" data-i="${i}" aria-label="Move down" ${i < list.length - 1 ? "" : "disabled"}>↓</button>${s.k === "custom" ? `<button type="button" class="btn small pr-ed" data-i="${i}">Edit</button><button type="button" class="btn small pr-rm" data-i="${i}" aria-label="Remove slide">×</button>` : ""}</span></li>`).join("")}</ol>
      <div class="pr-prev"><div class="pr-scale"></div></div></div>
      <button type="button" class="btn small" id="pr-add">+ Add my own slide</button>
      <div class="form-actions"><label class="field pr-lang"><span>Language</span><select id="pr-lang"><option value="en" ${lang === "en" ? "selected" : ""}>English</option><option value="km" ${lang === "km" ? "selected" : ""}>ខ្មែរ</option></select></label>
        <button type="button" class="btn" data-act="${act(modalBack)}">Close</button><button type="button" class="btn" id="pr-pdf">PDF slides</button><button type="button" class="btn primary" id="pr-pptx">PowerPoint</button></div>`;
    const keep = async () => { if (!edit) return; try { await Store.update("weekly_reports", w.id, { slides: list }); w.slides = list; } catch (e) { /* the order still works for this time */ } };
    const editCustom = (s, done) => formModal(s.title ? "Edit slide" : "Add my own slide", [{ name: "title", label: "Slide title", value: s.title || "", required: true }, { name: "text", label: "Points (one per line)", type: "textarea", value: s.text || "" }],
      async (v) => { s.title = String(v.title || "").trim(); s.text = String(v.text || ""); modalBack(); done(); return false; }, "Save slide");
    const paint = (m) => {
      m.querySelector(".modal-body").innerHTML = body(); if (typeof translateNow === "function") translateNow(m);
      ensureSlideCss(); const sc = m.querySelector(".pr-scale"), s = list[sel]; if (sc && s) { sc.innerHTML = slideHtml(s, deckData(w, lang), list.filter((x) => x.on !== false).indexOf(s) + 1 || "–"); sc.classList.add("notr"); resolveRefsIn(sc).catch(() => {}); const fit = () => { sc.style.transform = "scale(" + (sc.parentElement.clientWidth / 1280) + ")"; }; fit(); requestAnimationFrame(fit); }
      m.querySelectorAll(".pr-list li").forEach((li) => li.addEventListener("click", (e) => { if (e.target.closest("button, input")) return; sel = Number(li.dataset.i); paint(m); }));
      m.querySelectorAll(".pr-on").forEach((c) => c.onchange = () => { list[c.dataset.i].on = c.checked; keep(); });
      m.querySelectorAll(".pr-up").forEach((b) => b.onclick = () => { const i = Number(b.dataset.i); [list[i - 1], list[i]] = [list[i], list[i - 1]]; sel = i - 1; keep(); paint(m); });
      m.querySelectorAll(".pr-dn").forEach((b) => b.onclick = () => { const i = Number(b.dataset.i); [list[i + 1], list[i]] = [list[i], list[i + 1]]; sel = i + 1; keep(); paint(m); });
      m.querySelectorAll(".pr-rm").forEach((b) => b.onclick = () => { list.splice(Number(b.dataset.i), 1); sel = Math.max(0, sel - 1); keep(); paint(m); });
      m.querySelectorAll(".pr-ed").forEach((b) => b.onclick = () => editCustom(list[b.dataset.i], () => { keep(); paint($("#modal")); }));
      m.querySelector("#pr-add").onclick = () => { const s = { k: "custom", id: "c" + Date.now().toString(36), title: "", text: "", on: true }; editCustom(s, () => { const at = Math.max(0, list.findIndex((x) => x.k === "thanks")); list.splice(at < 0 ? list.length : at, 0, s); sel = list.indexOf(s); keep(); paint($("#modal")); }); };
      m.querySelector("#pr-lang").onchange = (e) => { lang = e.target.value; paint(m); };
      const chosen = () => list.filter((x) => x.on !== false && (x.k !== "custom" || x.title));
      m.querySelector("#pr-pdf").onclick = () => { const c = chosen(); if (!c.length) return toast("Tick at least one slide.", true); slidesPdf(w, lang, c); };
      m.querySelector("#pr-pptx").onclick = () => { const c = chosen(); if (!c.length) return toast("Tick at least one slide.", true); slidesPptx(w, lang, c); };
    };
    openModal("Presentation · " + weeklyNo(w), "", (m) => { const mw = m.querySelector(".modal") || m.closest(".modal") || m; mw.classList.add("modal-wide"); paint(m); });
  }

  // ================= notifications =================
  // Every save is logged. The people concerned by it get one notification per action (several saves from one tap are merged).
  const NOTE_MODULE = { requests: "requests", purchase_orders: "procurement", suppliers: "procurement", stock_moves: "stock", stock_items: "stock", stores: "stock", daily_reports: "daily",
    documents: "docs", tasks: "projects", projects: "projects", project_members: "projects", claims: "cost", cost_lines: "cost", monthly_costs: "cost", invoices: "finance",
    defects: "qaqc", inspections: "qaqc", safety: "safety", site_visits: "svr", variations: "vo", subcontractors: "subs", sub_contracts: "subs", sub_payments: "subs", tests: "handover", handover_items: "handover", warranties: "handover", staff: "people", accounts: "people", app_settings: "admin", events: "schedule", holidays: "schedule", announcements: "admin" };
  const NOTE_ICON = { requests: "requests", purchase_orders: "procurement", suppliers: "procurement", stock_moves: "stock", stock_items: "stock", stores: "stock", daily_reports: "daily", documents: "docs",
    tasks: "projects", projects: "projects", project_members: "people", claims: "cost", cost_lines: "cost", monthly_costs: "cost", invoices: "finance", defects: "qaqc", inspections: "qaqc", safety: "safety", site_visits: "svr", variations: "vo", subcontractors: "subs", sub_contracts: "subs", sub_payments: "subs", tests: "handover", handover_items: "handover", warranties: "handover", staff: "people", accounts: "people", app_settings: "admin", events: "schedule", holidays: "schedule", announcements: "megaphone" };
  const PREF_LABEL = { mine: "Only things for me", projects: "Everything on my projects", all: "Everything in the company" };
  function notifyPref(u) {
    const s = (db.app_settings || []).find((x) => x.key === "notify:" + u.id);
    if (s && s.value && PREF_LABEL[s.value.level]) return s.value.level;
    return hasTag(u, "MD") ? "all" : groupsOf(u).includes("PM") || hasTag(u, "SITEMGR") ? "projects" : "mine";
  }
  async function setNotifyPref(u, level) {
    const key = "notify:" + u.id, s = (db.app_settings || []).find((x) => x.key === key), row = { key, value: { level }, updated_by: u.id, updated_at: nowIso() };
    if (s) await Store.update("app_settings", s.id, row); else await Store.insert("app_settings", Object.assign({ id: "notify-" + u.id }, row));
  }
  const recordProject = (tbl, r) => {
    if (!r) return "";
    if (tbl === "projects") return r.id;
    if (tbl === "stock_moves") return r.project_id || (byId("stores", r.store_id) || {}).project_id || "";
    if (tbl === "stores") return r.project_id || "";
    return r.project_id || "";
  };
  function directRecipients(tbl, r) {
    if (!r) return [];
    const pm = (pid) => (byId("projects", pid) || {}).pm_id, ids = (t) => withTag(t).map((s) => s.id), grp = (g) => inGroup(g).map((s) => s.id);
    const team = (pid, g) => db.project_members.filter((m) => m.project_id === pid && (!g || groupsOf(byId("staff", m.staff_id) || { groups: "" }).includes(g))).map((m) => m.staff_id);
    const pid = recordProject(tbl, r);
    switch (tbl) {
      case "requests": return [r.requester_id, pm(r.project_id)].concat(r.status === "Pending" ? approversFor(r) : [], r.status === "Cancelled" ? approversFor(r) : [], r.status === "Approved" && r.type === "Leave" ? ids("HR") : [],
        r.type === "Overtime" && r.status !== "Pending" ? ids("HR").concat(ids("MD")) : []);
      case "purchase_orders": { const rq = byId("requests", r.request_id); return ids("PROC").concat([pm(pid), rq && rq.requester_id], team(pid, "SITE"), r.status !== "Ordered" ? grp("FIN") : []); }
      case "stock_moves": { const it = byId("stock_items", r.item_id), low = it && stockQty(it.id) < Number(it.min_qty); return ids("PROC").concat([pm(pid), r.by_id], team(pid, "SITE"), low ? grp("QS") : []); }
      case "stock_items": case "stores": case "suppliers": return ids("PROC").concat(grp("ADMIN"));
      case "daily_reports": return r.kind === "Design" ? inGroup("DESIGN").filter((s) => hasTag(s, "HEAD")).map((s) => s.id).concat((r.entries || []).map((e) => pm(e.project_id)))
        : [pm(pid), r.author_id].concat(ids("SITEMGR"), r.late || r.loc_status === "Away from site" || r.loc_status === "No location" ? ids("MD") : [], r.issues ? team(pid, "SITE") : []);
      case "documents": return [r.owner_id, pm(pid)].concat(team(pid, "DESIGN"), r.status === "In review" ? [pm(pid)].concat(projectPMs(pid), grp("QS"), ids("MD")) : [],
        r.status === "Approved" ? ids("DOC") : [], r.status === "Issued" ? team(pid, "SITE").concat(ids("SITEMGR")) : [],
        r.status === "Issued" && r.client_status ? inGroup("DESIGN").filter((s) => hasTag(s, "HEAD")).map((s) => s.id).concat(ids("DOC")) : [], r.status === "Issued" && r.reminded_at ? ids("DOC") : []);
      case "tasks": return [r.assignee_id, r.created_by, pm(pid)];
      case "claims": return [pm(pid)].concat(grp("QS"), r.status === "PM verified" ? ids("MD") : [], ["Sent to Finance", "MD approved", "Invoiced", "Paid"].includes(r.status) ? grp("FIN") : []);
      case "invoices": return grp("FIN").concat([pm(pid)], r.direction === "Receivable" ? ids("MD") : []);
      case "defects": return [r.assigned_to, r.raised_by, pm(pid)];
      case "inspections": return [r.inspector_id, pm(pid)].concat(team(pid, "SITE"));
      case "safety": return [r.reported_by, pm(pid)].concat(ids("SITEMGR"), r.severity === "High" ? ids("MD").concat(grp("PM")) : []);
      case "project_members": return [r.staff_id, pm(pid)];
      case "projects": return [r.pm_id].concat(grp("PM"), ids("MD"));
      case "cost_lines": case "monthly_costs": return [pm(pid)].concat(grp("QS"));
      case "staff": return [r.id].concat(ids("MD"), ids("SYSADMIN"));
      case "variations": { const st = r.status; return [r.raised_by, pm(pid)].concat(st === "Raised" ? grp("QS") : [], st === "PM checked" ? ids("MD") : [], VO_OK.includes(st) ? grp("QS").concat(ids("MD")) : []); }
      case "sub_payments": { const k = byId("sub_contracts", r.contract_id) || {}; return [pm(k.project_id)].concat(r.status === "Claimed" || r.status === "Paid" ? grp("QS") : [], r.status === "PM approved" ? grp("FIN") : [], ids("MD").filter(() => r.status === "PM approved")); }
      case "tests": return [r.tested_by, pm(pid)].concat(r.result === "Fail" ? ids("MD") : []);
      case "warranties": case "handover_items": return [pm(pid)];
      case "site_visits": return ids("MD").concat(inGroup("PM").map((s) => s.id), split(r.visited_by), (r.actions || []).map((a) => a.who), [r.author_id]);
      case "app_settings": return ids("MD").concat(ids("SYSADMIN"), ids("BACKUPADMIN"));
      case "events": return [r.organiser_id].concat(Array.isArray(r.attendees) ? r.attendees : []);
      default: return [];
    }
  }
  function recipientsFor(tbl, r, actor) {
    const out = new Set(directRecipients(tbl, r).filter(Boolean));
    const pid = recordProject(tbl, r), mod = NOTE_MODULE[tbl];
    for (const s of staffNow()) {
      if (out.has(s.id)) continue;
      const pref = notifyPref(s);
      if (pref === "mine" || !mod || !navVisible(s, mod)) continue;
      if (pref === "all" && inScope(s, pid)) out.add(s.id);
      if (pref === "projects" && pid && (isPMof(s, pid) || db.project_members.some((m) => m.project_id === pid && m.staff_id === s.id) || hasTag(s, "SITEMGR"))) out.add(s.id);
    }
    out.delete(actor);
    if (tbl === "events" && r) return [...out].filter((id) => { const s = byId("staff", id); return s && canSeeEvent(s, r); });
    if (tbl === "holidays") return [];
    return [...out].filter((id) => byId("staff", id));
  }
  // A clear title for each kind of record
  function noteTitle(tbl, r, summary) {
    if (!r) return summary;
    if (tbl === "requests") {
      if (r.status === "Pending") { const st = r.steps[r.step_index] || {}; return r.ref_no + " · " + (r.step_index === 0 && (r.history || []).length <= 1 ? "new " + r.type.toLowerCase() + " request" : "waiting: " + st.label); }
      return r.ref_no + " " + r.status.toLowerCase();
    }
    if (tbl === "daily_reports") return r.kind === "Design" ? staffName(r.author_id) + " sent daily work" : repLabel(r) + " " + (r.session || "End of day").toLowerCase() + " report";
    if (tbl === "purchase_orders") return r.po_no + " " + r.status.toLowerCase();
    if (tbl === "stock_moves") { const it = byId("stock_items", r.item_id) || {}, low = stockQty(it.id) < Number(it.min_qty); return "Stock " + r.move_type.toLowerCase() + ": " + it.name + (low ? " (below minimum)" : ""); }
    if (tbl === "documents") return r.doc_no + " rev " + r.revision + " · " + r.status.toLowerCase();
    if (tbl === "claims") return repLabel(r) + " " + claimRef(r) + " · " + r.status.toLowerCase();
    return summary;
  }
  function noteBody(tbl, r, summary) {
    if (!r) return "";
    if (tbl === "requests") return r.title + (r.amount ? " · " + money(r.amount) : "") + (r.project_id ? " · " + repLabel(r) : "") + (r.status === "Pending" ? " · waiting for " + waitingOn(r) : "");
    if (tbl === "daily_reports") return r.kind === "Design" ? sum(r.entries || [], (e) => e.hours) + " hours" : r.manpower + " workers · " + reportPhotos(r).length + " photos" + (r.issues ? " · issue: " + String(r.issues).slice(0, 60) : "");
    if (tbl === "purchase_orders") return r.description + " · " + supplierName(r.supplier_id) + " · " + money(r.amount);
    if (tbl === "events") return [fmtDate(r.date), r.all_day || !r.start_time ? "All day" : r.start_time + (r.end_time ? "–" + r.end_time : ""), r.location, repLabel(r), staffName(r.organiser_id)].filter(Boolean).join(" · ");
    if (tbl === "stock_moves") { const it = byId("stock_items", r.item_id) || {}; return (r.qty > 0 ? "+" : "") + r.qty + " " + it.unit + " · " + ((byId("stores", r.store_id) || {}).name || "") + (r.project_id ? " · " + repLabel(r) : "") + " · now " + stockQty(it.id) + " " + it.unit + " in total"; }
    return summary;
  }
  // ================= v23 alert texts (docs/NOTIFICATIONS.md) =================
  // Each alert has a kind for its reader (action = you must act now; approved / rejected = your own item; info = nothing to do;
  // reminder = schedule), the module, the reference, the project as "CODE · Name", amount, date, and the same title and detail in Khmer.
  const projFull = (id) => { const p = byId("projects", id); return p ? p.code + (p.name ? " · " + p.name : "") : ""; };
  const KMW = (x) => { if (x == null || x === "") return ""; const k = window.I18N && I18N.km ? I18N.km(String(x)) : null; return k || String(x); };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  // "28 Nov 2026" (Phnom Penh date) for alerts
  const dLong = (d) => { if (!d) return ""; const s = String(d).length === 10 ? String(d) : dateInPP(d); const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? Number(m[3]) + " " + MON[Number(m[2]) - 1] + " " + m[1] : String(d); };
  const lastHist = (r, action) => { const h = (r && r.history) || []; for (let i = h.length - 1; i >= 0; i--) if (!action || h[i].action === action) return h[i]; return null; };
  const STEP_SHORT = { PM: "approval", QS: "budget check", MD: "approval", PROC: "order", STORE: "stock release", FIN: "payment", HEAD: "approval", LINE: "approval", HR: "approval" };
  const STEP_SHORT_KM = { approval: "ការអនុម័ត", "budget check": "ការពិនិត្យថវិកា", order: "ការបញ្ជាទិញ", "stock release": "ការបញ្ចេញស្តុក", payment: "ការទូទាត់" };
  const STEP_DONE = { PM: "PM approval", QS: "QS check", MD: "MD approval", PROC: "Procurement", STORE: "Store", FIN: "Finance", HEAD: "Head of department", LINE: "Line manager", HR: "HR" };
  const STEP_DONE_KM = { PM: "PM អនុម័ត", QS: "QS ពិនិត្យ", MD: "នាយកអនុម័ត", PROC: "លទ្ធកម្ម", STORE: "ឃ្លាំង", FIN: "ហិរញ្ញវត្ថុ", HEAD: "ប្រធានផ្នែក", LINE: "ប្រធានផ្ទាល់", HR: "ធនធានមនុស្ស" };
  const ids_ = (t) => withTag(t).map((s) => s.id), grp_ = (g) => inGroup(g).map((s) => s.id);
  const cut = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
  const changed = (b, r, k) => !!b && JSON.stringify(b[k] == null ? null : b[k]) !== JSON.stringify(r[k] == null ? null : r[k]);

  // describe(e) → function (to) → message for that reader, or null for "no alert"
  function describe(e) {
    const tbl = e.tbl, r = e.r, b = e.before, actor = staffName(e.actor);
    if (!r) return null;
    const pid = recordProject(tbl, r);
    const M = (o) => Object.assign({ kind: "info", ref: "", project: projFull(pid), amount: "", due: "", body: "", body_km: "" }, o);
    const pick = (fn) => fn; // readability: the describer returns a function of the reader
    const isNew = !b;
    switch (tbl) {
      case "requests": {
        const ref = r.ref_no, typ = r.type, tk = ({ Purchase: "ទិញ", Payment: "ទូទាត់" })[typ] || KMW(typ), amount = r.amount ? money(r.amount) : "";
        const due = r.needed_by ? (typ === "Leave" ? "from " + dLong(r.needed_by) + (r.leave_days ? ", " + r.leave_days + " days" : "") : "needed by " + dLong(r.needed_by)) : "";
        const base = { ref, amount, due, body: cut(r.title, 160), body_km: "" };
        const mine = (to) => to === r.requester_id;
        if (r.status === "Pending") {
          const st = r.steps[r.step_index] || {}, appr = approversFor(r);
          if (r.step_index === 0 && (isNew || b.status !== "Pending")) return pick((to) => appr.includes(to)
            ? M(Object.assign({}, base, { kind: "action", title: `${ref} · ${typ} request waiting for your approval`, title_km: `${ref} · សំណើ${tk} រង់ចាំការអនុម័តរបស់អ្នក` }))
            : M(Object.assign({}, base, { title: `${ref} · New ${typ.toLowerCase()} request from ${staffName(r.requester_id)}`, title_km: `${ref} · សំណើ${tk}ថ្មីពី ${staffName(r.requester_id)}` })));
          if (isNew || b.step_index === r.step_index) return null; // nothing moved
          const prev = r.steps[r.step_index - 1] || {}, short = STEP_SHORT[st.role] || "approval";
          const by = `Approved by ${actor} (${STEP_DONE[prev.role] || prev.label || ""})`, byKm = `បានអនុម័តដោយ ${actor} (${STEP_DONE_KM[prev.role] || ""})`;
          return pick((to) => appr.includes(to)
            ? M(Object.assign({}, base, { kind: "action", title: `${ref} · ${typ} request waiting for your ${short}`, title_km: `${ref} · សំណើ${tk} រង់ចាំ${STEP_SHORT_KM[short]}របស់អ្នក`, body: base.body + " · " + by, body_km: byKm }))
            : M(Object.assign({}, base, { title: `${ref} · ${typ} request approved by ${actor}, now with ${waitingOn(r)}`, title_km: `${ref} · សំណើ${tk} ត្រូវបានអនុម័តដោយ ${actor} ឥឡូវរង់ចាំ ${waitingOn(r)}` })));
        }
        if (b && b.status === r.status) return null;
        if (r.status === "Approved") {
          const po = db.purchase_orders.find((p) => p.request_id === r.id), last = (r.steps[r.steps.length - 1] || {}).role;
          const next = po ? `${po.po_no} ordered` + (po.supplier_id ? ` from ${supplierName(po.supplier_id)}` : "") : last === "FIN" ? "Paid by Finance" : typ === "Leave" ? "Leave recorded" : last === "STORE" ? "Released from stock" : "";
          const nextKm = po ? `បានបញ្ជាទិញ ${po.po_no}` + (po.supplier_id ? ` ពី ${supplierName(po.supplier_id)}` : "") : last === "FIN" ? "ហិរញ្ញវត្ថុបានទូទាត់" : typ === "Leave" ? "បានកត់ត្រាច្បាប់ឈប់សម្រាក" : last === "STORE" ? "បានបញ្ចេញពីស្តុក" : "";
          return pick((to) => M(Object.assign({}, base, { kind: mine(to) ? "approved" : "info", title: `${ref} · ${typ} request approved`, title_km: `${ref} · សំណើ${tk} ត្រូវបានអនុម័ត`,
            body: [base.body, next].filter(Boolean).join(" · "), body_km: nextKm })));
        }
        if (r.status === "Rejected") {
          const h = lastHist(r, "Rejected") || {};
          return pick((to) => M(Object.assign({}, base, { kind: mine(to) ? "rejected" : "info", title: `${ref} · ${typ} request rejected by ${actor}`, title_km: `${ref} · សំណើ${tk} ត្រូវបានបដិសេធដោយ ${actor}`,
            body: [h.note ? "Reason: " + cut(h.note, 300) : "", base.body].filter(Boolean).join(" · ") })));
        }
        if (r.status === "Cancelled") return pick(() => M(Object.assign({}, base, { title: `${ref} · ${typ} request cancelled by ${actor}`, title_km: `${ref} · សំណើ${tk} ត្រូវបានលុបចោលដោយ ${actor}` })));
        return null;
      }
      case "purchase_orders": {
        const ref = r.po_no, sup = supplierName(r.supplier_id), rq = byId("requests", r.request_id), amount = money(r.amount);
        if (isNew) return pick(() => M({ ref, amount, title: `${ref} · Purchase order sent to ${sup}`, title_km: `${ref} · បានផ្ញើការបញ្ជាទិញទៅ ${sup}`,
          body: [cut(r.description, 160), rq ? "For request " + rq.ref_no : ""].filter(Boolean).join(" · "), body_km: rq ? "សម្រាប់សំណើ " + rq.ref_no : "" }));
        if (!changed(b, r, "status")) return null;
        if (r.status === "Delivered") {
          const inv = db.invoices.find((i) => i.source_type === "po" && i.source_id === r.id), fin = grp_("FIN");
          return pick((to) => fin.includes(to) && inv
            ? M({ ref, amount, kind: "action", due: inv.due_date ? "due " + dLong(inv.due_date) : "", title: `${ref} · Delivered: supplier bill ${inv.inv_no} to pay`, title_km: `${ref} · បានដឹកមកដល់៖ ត្រូវបង់វិក្កយបត្រ ${inv.inv_no}`, body: `${sup} · Received by ${staffName(r.delivered_by)}`, body_km: `${sup} · ទទួលដោយ ${staffName(r.delivered_by)}` })
            : M({ ref, amount, title: `${ref} · Delivered on site`, title_km: `${ref} · បានដឹកមកដល់ការដ្ឋាន`, body: `${sup} · Received by ${staffName(r.delivered_by)}`, body_km: `${sup} · ទទួលដោយ ${staffName(r.delivered_by)}` }));
        }
        if (r.status === "Paid") return pick((to) => M({ ref, amount, kind: rq && to === rq.requester_id ? "approved" : "info", title: `${ref} · Supplier paid`, title_km: `${ref} · បានបង់ប្រាក់អ្នកផ្គត់ផ្គង់`, body: sup }));
        return null;
      }
      case "stock_moves": {
        const it = byId("stock_items", r.item_id) || {}, q = stockQty(it.id), low = Number(it.min_qty) > 0 && q < Number(it.min_qty), st = (byId("stores", r.store_id) || {}).name || "";
        const verb = { Receive: ["received", "បានទទួល"], Issue: ["issued", "បានបញ្ចេញ"], Transfer: ["moved", "បានផ្ទេរ"], Adjust: ["counted", "បានរាប់"] }[r.move_type] || ["changed", "បានកែ"];
        const qty = Math.abs(Number(r.qty) || 0) + " " + (it.unit || "");
        const proc = ids_("PROC");
        return pick((to) => low && proc.includes(to)
          ? M({ ref: r.ref || "", kind: "action", title: `Low stock: ${it.name} (${q} ${it.unit} left, minimum ${it.min_qty})`, title_km: `ស្តុកតិច៖ ${it.name} (នៅសល់ ${q} ${it.unit} អប្បបរមា ${it.min_qty})`, body: st, body_km: "" })
          : M({ ref: r.ref || "", title: low ? `Low stock: ${it.name} (${q} ${it.unit} left, minimum ${it.min_qty})` : `${it.name}: ${qty} ${verb[0]}`, title_km: low ? `ស្តុកតិច៖ ${it.name} (នៅសល់ ${q} ${it.unit} អប្បបរមា ${it.min_qty})` : `${it.name}៖ ${verb[1]} ${qty}`,
            body: [st, `Now ${q} ${it.unit} in total`].filter(Boolean).join(" · "), body_km: `ឥឡូវមានសរុប ${q} ${it.unit}` }));
      }
      case "daily_reports": {
        const who = staffName(r.author_id), date = dLong(r.report_date);
        if (r.kind === "Design") {
          if (!isNew) return null;
          const h = sum(r.entries || [], (x) => x.hours);
          return pick(() => M({ due: date, title: `Daily work from ${who}: ${h} hours`, title_km: `ការងារប្រចាំថ្ងៃពី ${who}៖ ${h} ម៉ោង`, body: cut((r.entries || []).map((x) => x.label).join(", "), 200) }));
        }
        const S = r.session || "End of day", Skm = KMW(S);
        if (!isNew) {
          if (!(changed(b, r, "status") && r.status === "Reviewed")) return null;
          return pick((to) => to === r.author_id
            ? M({ kind: "approved", due: date, title: `Your ${S.toLowerCase()} report of ${date} was reviewed by ${actor}`, title_km: `របាយការណ៍${Skm} ថ្ងៃ ${date} របស់អ្នក ត្រូវបានពិនិត្យដោយ ${actor}` })
            : M({ due: date, title: `${S} report from ${who} reviewed by ${actor}`, title_km: `របាយការណ៍${Skm} ពី ${who} ត្រូវបានពិនិត្យដោយ ${actor}` }));
        }
        const away = r.loc_status === "Away from site" || r.loc_status === "No location";
        const title = r.late && S === "Morning" ? `LATE morning report (${r.late_minutes || 0} min) from ${who}` : `${S} report from ${who}`;
        const title_km = r.late && S === "Morning" ? `របាយការណ៍ពេលព្រឹកយឺត ${r.late_minutes || 0} នាទី ពី ${who}` : `របាយការណ៍${Skm} ពី ${who}`;
        const awayEn = away ? (r.loc_status === "No location" ? " · sent WITHOUT LOCATION" : ` · sent AWAY FROM SITE${r.distance_m ? " (" + Math.round(r.distance_m) + " m)" : ""}`) : "";
        const awayKm = away ? (r.loc_status === "No location" ? " · ផ្ញើដោយគ្មានទីតាំង" : ` · ផ្ញើពីក្រៅការដ្ឋាន${r.distance_m ? " (" + Math.round(r.distance_m) + " m)" : ""}`) : "";
        return pick(() => M({ due: date, title: title + awayEn, title_km: title_km + awayKm,
          body: [`${r.manpower || 0} workers · ${reportPhotos(r).length} photos`, r.issues ? "Issue: " + cut(r.issues, 160) : "", r.loc_note ? cut(r.loc_note, 100) : ""].filter(Boolean).join(" · "),
          body_km: `កម្មករ ${r.manpower || 0} នាក់ · រូបថត ${reportPhotos(r).length} សន្លឹក` }));
      }
      case "documents": {
        const ref = r.doc_no + " rev " + r.revision, t = r.title || "", owner = (to) => to === r.owner_id;
        if (r.status === "Superseded") return null;
        if (isNew) return pick(() => M({ ref, title: `${ref} · ${Number(r.revision) > 0 ? "New revision" : "New drawing"}: ${t}`, title_km: `${ref} · ${Number(r.revision) > 0 ? "កំណែថ្មី" : "ប្លង់ថ្មី"}៖ ${t}`, body: r.discipline || "", body_km: KMW(r.discipline) }));
        if (!changed(b, r, "status")) {
          // v66: the client's answer, set by the DC
          if (changed(b, r, "client_status") && r.client_status) {
            const ok = r.client_status === "A" || r.client_status === "B", site = db.project_members.filter((m) => m.project_id === pid && groupsOf(byId("staff", m.staff_id) || {}).includes("SITE")).map((m) => m.staff_id).concat(ids_("SITEMGR"));
            const lbl = r.client_status + " · " + (CLIENT_CODES[r.client_status] || ""), lblKm = { A: "A · អនុម័ត", B: "B · អនុម័តជាមួយមតិ", C: "C · កែប្រែ ហើយដាក់ម្តងទៀត", D: "D · បដិសេធ" }[r.client_status] || r.client_status;
            return pick((to) => ok
              ? M({ ref, kind: "approved", title: `${ref} · Client ${lbl}: approved for construction`, title_km: `${ref} · ម្ចាស់គម្រោង ${lblKm}៖ អនុម័តសម្រាប់សាងសង់`, body: [t, r.client_comment ? "Comments: " + cut(r.client_comment, 300) : ""].filter(Boolean).join(" · ") })
              : site.includes(to) ? null
              : M({ ref, kind: owner(to) ? "rejected" : "info", title: `${ref} · Client ${lbl}: ${owner(to) ? "please revise" : "revision needed"}`, title_km: `${ref} · ម្ចាស់គម្រោង ${lblKm}៖ ត្រូវកែប្រែ`, body: [r.client_comment ? "Client: " + cut(r.client_comment, 300) : "", r.revise_reason ? "Reason: " + r.revise_reason : "", t].filter(Boolean).join(" · ") }));
          }
          if (changed(b, r, "reminded_at") && r.reminded_at) { const n = r.sent_at ? dayIdx(today()) - dayIdx(r.sent_at) : 0;
            return pick(() => M({ ref, kind: "action", title: `${ref} · ${n} days with the client: please chase the answer`, title_km: `${ref} · ${n} ថ្ងៃនៅម្ចាស់គម្រោង៖ សូមតាមដានចម្លើយ`, body: t })); }
          if (changed(b, r, "file_url")) return pick(() => M({ ref, silent: true, title: `${ref} · PDF added`, title_km: `${ref} · បានបន្ថែម PDF`, body: t }));
          if (changed(b, r, "progress")) return pick(() => M({ ref, silent: true, title: `${ref} · progress ${r.progress}%`, title_km: `${ref} · វឌ្ឍនភាព ${r.progress}%`, body: t }));
          return null;
        }
        if (r.status === "In review") {
          const chk = projectPMs(r.project_id).concat(grp_("QS"), ids_("MD"));
          return pick((to) => chk.includes(to) && to !== r.owner_id
            ? M({ ref, kind: "action", due: r.due_date ? "due " + dLong(r.due_date) : "", title: `${ref} · Drawing waiting for your approval`, title_km: `${ref} · ប្លង់រង់ចាំការអនុម័តរបស់អ្នក`, body: t })
            : M({ ref, title: `${ref} · Sent for approval`, title_km: `${ref} · បានបញ្ជូនទៅអនុម័ត`, body: t }));
        }
        if (r.status === "Draft" && b.status === "In review") return pick((to) => M({ ref, kind: owner(to) ? "rejected" : "info", title: `${ref} · Returned with comments by ${actor}`, title_km: `${ref} · ${actor} បានបញ្ជូនមកវិញ ជាមួយមតិយោបល់`,
          body: [r.notes ? "Comments: " + cut(r.notes, 400) : "", t].filter(Boolean).join(" · ") }));
        if (r.status === "Approved" && (b || {}).status !== "In review") return null;
        if (r.status === "Approved") { const doc = ids_("DOC"); return pick((to) => doc.includes(to)
          ? M({ ref, kind: "action", title: `${ref} · Approved: please issue`, title_km: `${ref} · បានអនុម័ត៖ សូមចេញឯកសារ`, body: t })
          : M({ ref, kind: owner(to) ? "approved" : "info", title: `${ref} · Approved by ${actor}`, title_km: `${ref} · បានអនុម័តដោយ ${actor}`, body: t })); }
        if (r.status === "Issued") return pick((to) => M({ ref, kind: owner(to) ? "approved" : "info", title: `${ref} · Uploaded for the client (not approved yet): ${t}`, title_km: `${ref} · បានបញ្ចូលសម្រាប់ម្ចាស់គម្រោង (មិនទាន់អនុម័ត)៖ ${t}`,
          body: Number(r.revision) > 0 ? "Replaces rev " + (Number(r.revision) - 1) : "", body_km: Number(r.revision) > 0 ? "ជំនួសកំណែ " + (Number(r.revision) - 1) : "" }));
        return pick(() => M({ ref, title: `${ref} · ${r.status}`, title_km: `${ref} · ${KMW(r.status)}`, body: t }));
      }
      case "tasks": {
        const due = r.due_date ? "due " + dLong(r.due_date) : "";
        if (isNew) return pick((to) => to === r.assignee_id
          ? M({ kind: "action", due, title: `New task for you: ${r.title}`, title_km: `កិច្ចការថ្មីសម្រាប់អ្នក៖ ${r.title}`, body: r.priority ? "Priority: " + r.priority : "", body_km: r.priority ? "អាទិភាព៖ " + KMW(r.priority) : "" })
          : M({ due, title: `New task for ${staffName(r.assignee_id)}: ${r.title}`, title_km: `កិច្ចការថ្មីសម្រាប់ ${staffName(r.assignee_id)}៖ ${r.title}` }));
        const w = !changed(b, r, "status") ? ["changed", "បានកែប្រែ"] : r.status === "Done" ? ["done", "រួចរាល់"] : r.status === "In progress" ? ["started", "បានចាប់ផ្តើម"] : b.status === "Done" ? ["reopened", "បានបើកឡើងវិញ"] : ["changed", "បានកែប្រែ"];
        return pick((to) => M({ kind: r.status === "Done" && to === r.created_by && changed(b, r, "status") ? "approved" : "info", due, title: `Task ${w[0]}: ${r.title}`, title_km: `កិច្ចការ${w[1]}៖ ${r.title}`, body: "By " + actor, body_km: "ដោយ " + actor }));
      }
      case "projects": {
        const P = projFull(r.id);
        if (isNew) return pick(() => M({ title: `New project ${P}`, title_km: `គម្រោងថ្មី ${P}`, body: [r.client, r.pm_id ? "PM: " + staffName(r.pm_id) : ""].filter(Boolean).join(" · ") }));
        if (changed(b, r, "pm_id")) return pick(() => M({ title: `${P}: ${staffName(r.pm_id)} is now Project Manager`, title_km: `${P}៖ ${staffName(r.pm_id)} ជាអ្នកគ្រប់គ្រងគម្រោងថ្មី` }));
        if (changed(b, r, "progress")) return pick(() => M({ silent: true, title: `${P} progress now ${r.progress}%`, title_km: `${P} វឌ្ឍនភាពឥឡូវ ${r.progress}%` }));
        if (changed(b, r, "handover_date")) return pick(() => M({ due: dLong(r.handover_date), title: `${P}: handover date ${dLong(r.handover_date)}`, title_km: `${P}៖ ថ្ងៃប្រគល់ការងារ ${dLong(r.handover_date)}`, body: r.dlp_months ? "Defects period: " + r.dlp_months + " months" : "" }));
        if (changed(b, r, "lat") || changed(b, r, "lng")) return pick(() => M({ title: `${P}: site location saved`, title_km: `${P}៖ បានរក្សាទុកទីតាំងការដ្ឋាន` }));
        return pick(() => M({ title: `${P} updated`, title_km: `បានកែប្រែគម្រោង ${P}`, body: e.summary || "" }));
      }
      case "project_members": {
        const P = projFull(r.project_id);
        return pick((to) => to === r.staff_id ? M({ title: `You were added to ${P}`, title_km: `អ្នកត្រូវបានបញ្ចូលក្នុងគម្រោង ${P}`, body: r.role || "" })
          : M({ title: `${staffName(r.staff_id)} added to ${P}`, title_km: `${staffName(r.staff_id)} ត្រូវបានបញ្ចូលក្នុងគម្រោង ${P}`, body: r.role || "" }));
      }
      case "claims": {
        const P = projFull(r.project_id), ref = claimRef(r), amount = money(r.certified || r.claimed);
        if (isNew) return pick(() => M({ ref, amount: money(r.claimed), title: `${P} ${ref} started`, title_km: `${P} · បានបង្កើត ${claimRefKm(r)}`, body: r.period || "" }));
        if (!changed(b, r, "status")) return null;
        if (r.status === "Paid") return pick(() => M({ ref, amount, kind: "approved", title: `${P} ${ref} paid by the client`, title_km: `${P} · ម្ចាស់គម្រោងបានបង់ប្រាក់ ${claimRefKm(r)}` }));
        const nx = { "Sent to Finance": [grp_("FIN"), "invoice", "ការចេញវិក្កយបត្រ"], "QS checked": [[(byId("projects", r.project_id) || {}).pm_id], "verification", "ការផ្ទៀងផ្ទាត់"], "PM verified": [ids_("MD"), "approval", "ការអនុម័ត"], "MD approved": [grp_("FIN"), "invoice", "ការចេញវិក្កយបត្រ"], Invoiced: [grp_("FIN"), "payment collection", "ការប្រមូលប្រាក់"] }[r.status];
        const by = `${r.status} by ${actor}`, byKm = `${KMW(r.status)} ដោយ ${actor}`;
        return pick((to) => nx && nx[0].includes(to)
          ? M({ ref, amount, kind: "action", title: `${P} ${ref} waiting for your ${nx[1]}`, title_km: `${P} ${claimRefKm(r)} រង់ចាំ${nx[2]}របស់អ្នក`, body: by, body_km: byKm })
          : M({ ref, amount, title: `${P} ${ref}: ${by}`, title_km: `${P} ${claimRefKm(r)}៖ ${byKm}`, body: (lastHist(r) || {}).note || "" }));
      }
      case "invoices": {
        const ref = r.inv_no, amount = money(r.amount), due = r.due_date && r.status !== "Paid" ? "due " + dLong(r.due_date) : "";
        if (r.direction === "Receivable") {
          if (isNew) { const c = r.source_type === "claim" ? byId("claims", r.source_id) : null; return pick(() => M({ ref, amount, due, title: `${ref} · Client invoice${c ? " for " + claimRef(c) : ""}`, title_km: `${ref} · វិក្កយបត្រម្ចាស់គម្រោង${c ? " សម្រាប់ IPC " + c.ipc_no : ""}`, body: r.party || "" })); }
          if (changed(b, r, "status") && r.status === "Paid") return pick(() => M({ ref, amount, kind: "approved", title: `${ref} · Received from ${r.party}`, title_km: `${ref} · បានទទួលពី ${r.party}` }));
          return null;
        }
        if ((isNew && r.status === "Paid") || (changed(b, r, "status") && r.status === "Paid")) return pick(() => M({ ref, amount, kind: "approved", title: `${ref} · Paid to ${r.party}`, title_km: `${ref} · បានបង់ឱ្យ ${r.party}` }));
        if (!isNew) return null;
        const src = r.source_type === "po" ? (byId("purchase_orders", r.source_id) || {}).po_no : r.source_type === "sub_payment" ? (byId("sub_payments", r.source_id) || {}).pc_no : r.source_type === "retention" ? "retention" : r.source_type === "request" ? (byId("requests", r.source_id) || {}).ref_no : "";
        const fin = grp_("FIN");
        return pick((to) => M({ ref, amount, due, kind: fin.includes(to) ? "action" : "info", title: `${ref} · New bill to pay: ${r.party}`, title_km: `${ref} · វិក្កយបត្រថ្មីត្រូវបង់៖ ${r.party}`, body: src ? "For " + src : "", body_km: src ? "សម្រាប់ " + (src === "retention" ? "ប្រាក់កាត់ទុក" : src) : "" }));
      }
      case "inspections": {
        const t = r.title, due = r.insp_date ? dLong(r.insp_date) : "";
        if (isNew) return pick((to) => to === r.inspector_id
          ? M({ kind: "action", due, title: `Inspection request: ${t}`, title_km: `សំណើត្រួតពិនិត្យ៖ ${t}`, body: r.area || "" })
          : M({ due, title: `Inspection request: ${t}`, title_km: `សំណើត្រួតពិនិត្យ៖ ${t}`, body: r.area || "" }));
        if (!changed(b, r, "result")) return null;
        if (r.result === "Passed") return pick(() => M({ kind: "approved", title: `Inspection passed: ${t}`, title_km: `ការត្រួតពិនិត្យជាប់៖ ${t}`, body: cut(r.result_note, 200) }));
        if (r.result === "Failed") return pick(() => M({ kind: "rejected", title: `Inspection failed: ${t}`, title_km: `ការត្រួតពិនិត្យមិនជាប់៖ ${t}`, body: r.result_note ? "Reason: " + cut(r.result_note, 300) : "" }));
        return null;
      }
      case "defects": {
        const d = cut(r.description, 90), due = r.due_date && r.status === "Open" ? "due " + dLong(r.due_date) : "";
        if (isNew) return pick((to) => to === r.assigned_to
          ? M({ kind: "action", due, title: `Defect to fix: ${d}`, title_km: `ចំណុចខ្វះខាតត្រូវជួសជុល៖ ${d}`, body: [r.location, r.priority].filter(Boolean).join(" · ") })
          : M({ due, title: `New defect: ${d}`, title_km: `ចំណុចខ្វះខាតថ្មី៖ ${d}`, body: [r.location, "Assigned to " + staffName(r.assigned_to)].filter(Boolean).join(" · ") }));
        if (!changed(b, r, "status")) return null;
        if (r.status === "Fixed") return pick((to) => M({ kind: to === r.raised_by ? "action" : "info", title: `Defect fixed, please check: ${d}`, title_km: `បានជួសជុលរួច សូមពិនិត្យ៖ ${d}`, body: "Fixed by " + staffName(r.fixed_by || e.actor), body_km: "ជួសជុលដោយ " + staffName(r.fixed_by || e.actor) }));
        if (r.status === "Closed") return pick((to) => M({ kind: to === r.assigned_to ? "approved" : "info", title: `Defect closed: ${d}`, title_km: `បានបិទចំណុចខ្វះខាត៖ ${d}` }));
        if (r.status === "Open") return pick((to) => M({ kind: to === r.assigned_to ? "rejected" : "info", due, title: `Defect reopened: ${d}`, title_km: `បានបើកចំណុចខ្វះខាតឡើងវិញ៖ ${d}`, body: r.verify_note ? "Reason: " + cut(r.verify_note, 300) : "" }));
        return null;
      }
      case "safety": {
        const P = projFull(r.project_id), T = r.rec_type || "Safety record", Tk = KMW(T);
        if (isNew) {
          const hi = r.severity === "High", act_ = [ (byId("projects", r.project_id) || {}).pm_id ].concat(ids_("SITEMGR"), ids_("MD"));
          return pick((to) => M({ kind: hi && act_.includes(to) ? "action" : "info", due: dLong(r.rec_date), title: hi ? `HIGH severity ${T.toLowerCase()} on ${P}` : `${T} on ${P}`, title_km: hi ? `${Tk} កម្រិតធ្ងន់ធ្ងរខ្ពស់ នៅ ${P}` : `${Tk} នៅ ${P}`, body: cut(r.description, 200) }));
        }
        if (changed(b, r, "status") && r.status === "Closed") return pick((to) => M({ kind: to === r.reported_by ? "approved" : "info", title: `Safety ${T.toLowerCase()} closed on ${P}`, title_km: `បានបិទ${Tk} នៅ ${P}`, body: cut(r.correction, 200) }));
        return null;
      }
      case "site_visits": {
        const ref = r.svr_no;
        const newActs = (to) => (r.actions || []).filter((a) => a.who === to && !a.done && !((b && b.actions) || []).some((x) => x.who === to && x.action === a.action));
        const forOwner = (to) => { const a = newActs(to)[0]; return a ? M({ ref, kind: "action", due: a.by ? "by " + dLong(a.by) : "", title: `${ref} · Action for you: ${cut(a.action, 120)}`, title_km: `${ref} · សកម្មភាពសម្រាប់អ្នក៖ ${cut(a.action, 120)}`, body: r.client || "" }) : null; };
        if (isNew) return pick((to) => forOwner(to) || M({ ref, due: dLong(r.visit_date), title: `${ref} · Site visit: ${r.client}`, title_km: `${ref} · ចុះពិនិត្យទីតាំង៖ ${r.client}`, body: [r.address, r.city].filter(Boolean).join(", ") }));
        if (changed(b, r, "approved_by") && r.approved_by) return pick((to) => M({ ref, kind: to === r.author_id ? "approved" : "info", title: `${ref} · Report approved by ${actor}`, title_km: `${ref} · របាយការណ៍ត្រូវបានអនុម័តដោយ ${actor}`, body: r.client || "" }));
        if (changed(b, r, "status")) {
          const s = { Quoted: ["Quotation sent", "បានផ្ញើសម្រង់តម្លៃ"], Won: ["Won: project " + projFull(r.project_id), "ទទួលបានការងារ៖ គម្រោង " + projFull(r.project_id)], Lost: ["Lost", "មិនបានការងារ"], Lead: ["Back to lead", "ត្រឡប់ជាអតិថិជនសក្តានុពលវិញ"] }[r.status] || [r.status, KMW(r.status)];
          return pick((to) => M({ ref, kind: r.status === "Won" && to === r.author_id ? "approved" : "info", amount: r.quote_value ? money(r.quote_value) : "", title: `${ref} · ${s[0]}`, title_km: `${ref} · ${s[1]}`,
            body: [r.client, r.status === "Lost" && r.lost_reason ? "Reason: " + cut(r.lost_reason, 200) : ""].filter(Boolean).join(" · ") }));
        }
        return pick((to) => forOwner(to) || M({ ref, title: `${ref} · Site visit updated: ${r.client}`, title_km: `${ref} · បានកែប្រែរបាយការណ៍ចុះពិនិត្យទីតាំង៖ ${r.client}` }));
      }
      case "variations": {
        const ref = r.vo_no, t = r.title, amount = r.amount ? money(r.amount) : "", qs = grp_("QS"), pm = (byId("projects", r.project_id) || {}).pm_id, raiser = (to) => to === r.raised_by;
        const note = (lastHist(r) || {}).note || "";
        if (isNew) return pick((to) => M({ ref, kind: qs.includes(to) ? "action" : "info", title: `${ref} · New variation to price: ${t}`, title_km: `${ref} · ការងារកែប្រែថ្មីត្រូវដាក់តម្លៃ៖ ${t}`, body: cut(r.reason, 200) }));
        if (!changed(b, r, "status")) return null;
        const st = r.status, was = b.status;
        if (st === "Priced") return pick((to) => to === pm ? M({ ref, amount, kind: "action", title: `${ref} · Priced, waiting for your check`, title_km: `${ref} · បានដាក់តម្លៃ រង់ចាំការពិនិត្យរបស់អ្នក`, body: t + (r.time_days ? " · +" + r.time_days + " days" : "") })
          : M({ ref, amount, title: `${ref} · Priced by ${actor}`, title_km: `${ref} · បានដាក់តម្លៃដោយ ${actor}`, body: t }));
        if (st === "PM checked") return pick((to) => ids_("MD").includes(to) ? M({ ref, amount, kind: "action", title: `${ref} · Price waiting for your approval`, title_km: `${ref} · តម្លៃរង់ចាំការអនុម័តរបស់អ្នក`, body: t })
          : M({ ref, amount, title: `${ref} · Checked by ${actor}`, title_km: `${ref} · បានពិនិត្យដោយ ${actor}`, body: t }));
        if (st === "MD approved") return pick((to) => to === pm || qs.includes(to) ? M({ ref, amount, kind: "action", title: `${ref} · Price approved: send to the client`, title_km: `${ref} · តម្លៃត្រូវបានអនុម័ត៖ សូមផ្ញើទៅម្ចាស់គម្រោង`, body: t })
          : M({ ref, amount, kind: raiser(to) ? "approved" : "info", title: `${ref} · Price approved by ${actor}`, title_km: `${ref} · តម្លៃត្រូវបានអនុម័តដោយ ${actor}`, body: t }));
        if (st === "Sent to client") return pick(() => M({ ref, amount, title: `${ref} · Sent to the client`, title_km: `${ref} · បានផ្ញើទៅម្ចាស់គម្រោង`, body: [t, r.client_ref ? "How: " + r.client_ref : ""].filter(Boolean).join(" · ") }));
        if (st === "Client approved") return pick((to) => M({ ref, amount, kind: raiser(to) ? "approved" : "info", title: `${ref} · Client approved: add to the next IPC`, title_km: `${ref} · ម្ចាស់គម្រោងបានយល់ព្រម៖ បញ្ចូលក្នុង IPC បន្ទាប់`, body: t }));
        if (st === "Client rejected") return pick((to) => M({ ref, amount, kind: raiser(to) ? "rejected" : "info", title: `${ref} · Client rejected`, title_km: `${ref} · ម្ចាស់គម្រោងមិនយល់ព្រម`, body: [note ? "Reason: " + cut(note, 300) : "", t].filter(Boolean).join(" · ") }));
        if (st === "Raised" && was !== "Raised") return pick((to) => M({ ref, kind: qs.includes(to) || raiser(to) ? "rejected" : "info", title: `${ref} · Returned to QS by ${actor}`, title_km: `${ref} · ${actor} បានបញ្ជូនត្រឡប់ទៅ QS វិញ`, body: [note ? "Reason: " + cut(note, 300) : "", t].filter(Boolean).join(" · ") }));
        if (st === "Cancelled") return pick((to) => M({ ref, kind: raiser(to) ? "rejected" : "info", title: `${ref} · Cancelled by ${actor}`, title_km: `${ref} · បានលុបចោលដោយ ${actor}`, body: [note ? "Reason: " + cut(note, 300) : "", t].filter(Boolean).join(" · ") }));
        if (st === "In claim") { const c = byId("claims", r.claim_id); return pick(() => M({ ref, amount, title: `${ref} · Added to IPC ${c ? c.ipc_no : ""}`, title_km: `${ref} · បានបញ្ចូលក្នុង IPC ${c ? c.ipc_no : ""}`, body: t })); }
        return pick(() => M({ ref, amount, title: `${ref} · ${st}`, title_km: `${ref} · ${KMW(st)}`, body: t }));
      }
      case "sub_payments": {
        const k = byId("sub_contracts", r.contract_id) || {}, sub = (byId("subcontractors", k.sub_id) || {}).name || "", ref = r.pc_no, pm = (byId("projects", k.project_id) || {}).pm_id;
        const M2 = (o) => Object.assign(M(o), { project: projFull(k.project_id) });
        if (isNew) return pick((to) => M2({ ref, amount: money(r.claimed), kind: grp_("QS").includes(to) ? "action" : "info", title: `${ref} · ${sub} payment claim to check`, title_km: `${ref} · ការស្នើសុំទូទាត់ពី ${sub} ត្រូវពិនិត្យ` }));
        if (!changed(b, r, "status")) return null;
        if (r.status === "QS checked") return pick((to) => M2({ ref, amount: money(r.certified), kind: to === pm ? "action" : "info", title: to === pm ? `${ref} · ${sub} claim checked: waiting for your approval` : `${ref} · ${sub} claim checked by ${actor}`, title_km: to === pm ? `${ref} · ការស្នើសុំទូទាត់ពី ${sub} បានពិនិត្យរួច រង់ចាំការអនុម័តរបស់អ្នក` : `${ref} · ការស្នើសុំទូទាត់ពី ${sub} ត្រូវបានពិនិត្យដោយ ${actor}`,
          body: `Certified ${money(r.certified)} of ${money(r.claimed)} claimed` + (Number(r.retention_amt) ? " · retention " + money(r.retention_amt) : ""), body_km: `បញ្ជាក់ ${money(r.certified)} ក្នុងចំណោម ${money(r.claimed)} ដែលបានស្នើ` + (Number(r.retention_amt) ? " · ប្រាក់កាត់ទុក " + money(r.retention_amt) : "") }));
        if (r.status === "PM approved") { const inv = db.invoices.find((i) => i.source_type === "sub_payment" && i.source_id === r.id), fin = grp_("FIN");
          return pick((to) => M2({ ref, amount: money(Number(r.certified || 0) - Number(r.retention_amt || 0)), due: inv && inv.due_date ? "due " + dLong(inv.due_date) : "", kind: fin.includes(to) ? "action" : "info",
            title: `${ref} · ${sub} approved: bill ${inv ? inv.inv_no : ""} to pay`, title_km: `${ref} · ${sub} PM បានអនុម័ត៖ ត្រូវបង់វិក្កយបត្រ ${inv ? inv.inv_no : ""}` })); }
        if (r.status === "Paid") return pick(() => M2({ ref, amount: money(Number(r.certified || 0) - Number(r.retention_amt || 0)), kind: "approved", title: `${ref} · ${sub} paid`, title_km: `${ref} · បានបង់ប្រាក់ ${sub}` }));
        return pick(() => M2({ ref, title: `${ref} · ${sub}: ${r.status}`, title_km: `${ref} · ${sub}៖ ${KMW(r.status)}`, body: (lastHist(r) || {}).note || "" }));
      }
      case "sub_contracts": {
        const sub = (byId("subcontractors", r.sub_id) || {}).name || "", P = projFull(r.project_id);
        if (isNew) return pick(() => M({ amount: money(r.contract_value), title: `${sub}: new contract on ${P}`, title_km: `${sub}៖ កិច្ចសន្យាថ្មីនៅ ${P}`, body: cut(r.scope, 160) }));
        if (changed(b, r, "retention_released") && r.retention_released) return pick((to) => M({ kind: grp_("FIN").includes(to) ? "action" : "info", title: `Retention to pay: ${sub}`, title_km: `ត្រូវបង់ប្រាក់កាត់ទុកឱ្យ ${sub}` }));
        if (changed(b, r, "ratings")) return pick(() => M({ title: `${sub} rated on ${P}`, title_km: `បានវាយតម្លៃ ${sub} នៅ ${P}` }));
        return pick(() => M({ title: `${sub}: contract changed on ${P}`, title_km: `${sub}៖ បានកែប្រែកិច្ចសន្យានៅ ${P}` }));
      }
      case "subcontractors": return pick(() => M({ title: (isNew ? "New subcontractor: " : "Subcontractor changed: ") + r.name, title_km: (isNew ? "អ្នកម៉ៅការបន្តថ្មី៖ " : "បានកែប្រែអ្នកម៉ៅការបន្ត៖ ") + r.name, body: r.trade || "", body_km: KMW(r.trade) }));
      case "tests": {
        const ref = r.test_no, n = r.test_type || r.system || "";
        if (isNew) return pick(() => M({ ref, title: `${ref} · Test sheet: ${n}`, title_km: `${ref} · សន្លឹកតេស្ត៖ ${n}`, body: r.location || "" }));
        if (!changed(b, r, "result")) return null;
        if (r.result === "Pass") return pick((to) => M({ ref, kind: to === r.tested_by ? "approved" : "info", title: `${ref} · ${n} PASSED`, title_km: `${ref} · ${n} ជាប់`, body: r.location || "" }));
        if (r.result === "Fail") { const nd = (r.defect_ids || []).length; return pick((to) => M({ ref, kind: to === r.tested_by ? "rejected" : "info", title: `${ref} · ${n} FAILED: ${nd} defects raised`, title_km: `${ref} · ${n} មិនជាប់៖ បានបង្កើតចំណុចខ្វះខាត ${nd}`, body: r.location || "" })); }
        return null;
      }
      case "handover_items": return pick(() => M({ title: `Handover item ${String(r.status || "").toLowerCase()}: ${r.title}`, title_km: `មុខប្រគល់ការងារ ${KMW(r.status)}៖ ${r.title}`, due: r.due_date ? "due " + dLong(r.due_date) : "" }));
      case "warranties": return pick(() => M({ due: dLong(r.end_date), title: `Warranty ${r.item} until ${dLong(r.end_date)}`, title_km: `ការធានា ${r.item} រហូតដល់ ${dLong(r.end_date)}`, body: r.supplier || "" }));
      case "staff": {
        if (changed(b, r, "left_on")) return pick(() => r.left_on ? M({ title: `${r.name} left the company (last day ${dLong(r.left_on)})`, title_km: `${r.name} បានចាកចេញពីក្រុមហ៊ុន (ថ្ងៃចុងក្រោយ ${dLong(r.left_on)})` }) : M({ title: `${r.name} is back`, title_km: `${r.name} បានត្រឡប់មកធ្វើការវិញ` }));
        return pick((to) => to === r.id ? M({ title: `Your details were updated by ${actor}`, title_km: `ព័ត៌មានរបស់អ្នកត្រូវបានកែប្រែដោយ ${actor}`, body: r.title || "" })
          : M({ title: `${r.name}'s details updated`, title_km: `បានកែប្រែព័ត៌មានរបស់ ${r.name}`, body: r.title || "" }));
      }
      case "app_settings": return pick(() => M({ title: "Permission changed: " + (e.summary || ""), title_km: "បានប្តូរសិទ្ធិ៖ " + (e.summary || "") }));
      case "events": {
        const t = r.title, due = dLong(r.date) + (r.all_day || !r.start_time ? "" : " " + r.start_time + (r.end_time ? "–" + r.end_time : "")), loc = r.location || "";
        if (isNew) return pick(() => M({ kind: "reminder", ref: r.no || "", due, title: `Invitation: ${t}`, title_km: `ការអញ្ជើញ៖ ${t}`, body: [loc, "By " + actor].filter(Boolean).join(" · "), body_km: "ដោយ " + actor }));
        if (changed(b, r, "status") && r.status === "Cancelled") { const why = String(r.notes || "").split("\n").reverse().find((x) => /^Cancelled: /.test(x)); return pick(() => M({ kind: "reminder", ref: r.no || "", due, title: `CANCELLED: ${t}`, title_km: `បានលុបចោល៖ ${t}`, body: why ? "Reason: " + why.replace(/^Cancelled: /, "") : "" })); }
        if ((changed(b, r, "status") && r.status === "Done") || changed(b, r, "minutes")) return pick(() => M({ ref: r.no || "", due, title: r.minutes ? `Minutes ready: ${t}` : `Meeting done: ${t}`, title_km: r.minutes ? `កំណត់ហេតុប្រជុំរួចរាល់៖ ${t}` : `កិច្ចប្រជុំបានបញ្ចប់៖ ${t}` }));
        const what = [changed(b, r, "date") || changed(b, r, "start_time") || changed(b, r, "end_time") ? "New date / time: " + due : "", changed(b, r, "location") ? "New place: " + loc : ""].filter(Boolean).join(" · ");
        return pick(() => M({ kind: "reminder", ref: r.no || "", due, title: `Changed: ${t}`, title_km: `បានកែប្រែ៖ ${t}`, body: what || loc }));
      }
      case "suppliers": return pick(() => M({ title: (isNew ? "New supplier: " : "Supplier changed: ") + r.name, title_km: (isNew ? "អ្នកផ្គត់ផ្គង់ថ្មី៖ " : "បានកែប្រែអ្នកផ្គត់ផ្គង់៖ ") + r.name, body: [r.trade, r.phone].filter(Boolean).join(" · ") }));
      case "stock_items": return pick(() => M({ title: (isNew ? "New stock item: " : "Stock item changed: ") + r.name, title_km: (isNew ? "មុខទំនិញស្តុកថ្មី៖ " : "បានកែប្រែមុខទំនិញស្តុក៖ ") + r.name, body: [r.unit, r.min_qty ? "minimum " + r.min_qty : ""].filter(Boolean).join(" · ") }));
      case "stores": return pick(() => M({ title: (isNew ? "New store: " : "Store changed: ") + r.name, title_km: (isNew ? "ឃ្លាំងថ្មី៖ " : "បានកែប្រែឃ្លាំង៖ ") + r.name }));
      case "cost_lines": return pick(() => M({ amount: r.budget == null ? "" : money(r.budget), title: `${projFull(r.project_id)} BOQ ${r.category}: ` + (r.budget == null ? "section removed" : "budget " + money(r.budget)), title_km: `${projFull(r.project_id)} BOQ ${KMW(r.category)}៖ ` + (r.budget == null ? "បានដកផ្នែកចេញ" : "ថវិកា " + money(r.budget)), body: e.summary || "", body_km: "" }));
      default: {
        const t = noteTitle(tbl, r, e.summary) || e.summary || "";
        return pick(() => M({ title: t, title_km: KMW(t), body: cut(noteBody(tbl, r, e.summary), 300) }));
      }
    }
  }
  // Save alert rows in one request. If the database is not upgraded yet (no v23 columns), save them the old way (title and body only).
  const V23_NOTE_COLS = ["kind", "module", "ref", "project", "amount", "due", "title_km", "body_km", "silent"];
  async function insertNotes(rows) {
    if (!rows.length) return [];
    try { return await Store.insertMany("notifications", rows); }
    catch (err) {
      if (Store.mode !== "supabase") return [];
      const old = rows.map((x) => { const y = Object.assign({}, x); V23_NOTE_COLS.forEach((c) => delete y[c]); delete y.id; delete y.created_at; return y; });
      try { const saved = await Store.insertMany("notifications", old); console.warn("alerts saved without the v23 columns: run supabase/update-v23.sql", err); return saved; } catch (x) { return []; /* never block the work */ }
    }
  }
  // One alert row (columns of the notifications table) for one reader
  function noteRow(to, actorId, tbl, recordId, m, at) {
    return { to_id: to, actor_id: actorId, title: cut(m.title, 250), body: cut(m.body, 300), tbl, record_id: recordId, read: false, at,
      kind: m.kind || "info", module: NOTE_MODULE[tbl] || "", ref: m.ref || "", project: m.project || "", amount: m.amount || "", due: m.due || "",
      title_km: cut(m.title_km || "", 250), body_km: cut(m.body_km || "", 300), silent: !!m.silent };
  }
  let noteQueue = [], noteTimer = null;
  function queueNotify(action, tbl, record_id, summary, before) {
    if (["audit_log", "notifications", "announcements"].includes(tbl) || (tbl === "app_settings" && String(record_id).startsWith("notify-"))) return;
    // several saves of one record in one go: keep the first "before" (Created = no before) and the latest summary
    const prev = noteQueue.find((x) => x.tbl === tbl && x.record_id === record_id);
    if (prev) { prev.summary = summary; prev.actor = state.user; if (action === "Created") prev.before = null; return; }
    noteQueue.push({ tbl, record_id, summary, actor: state.user, action, before: action === "Created" ? null : before || null });
    clearTimeout(noteTimer); noteTimer = setTimeout(flushNotify, 400);
  }
  async function flushNotify() {
    const q = noteQueue; noteQueue = []; if (!q.length) return;
    // One alert per person: when one tap saved several records, the person gets the one that matters most to them
    // (something they must do first, then a request, then the first record), with its own clear text (no "+N more").
    const per = new Map();
    for (const e of q) {
      const r = e.tbl === "app_settings" ? { id: e.record_id } : byId(e.tbl, e.record_id); e.r = r;
      let msgFor = null; try { msgFor = describe(e); } catch (err) { console.warn("alert text", err); }
      if (!msgFor) continue;
      for (const to of recipientsFor(e.tbl, r, e.actor)) {
        let m = null; try { m = msgFor(to); } catch (err) { console.warn("alert text", err); }
        if (!m || !m.title) continue;
        const rank = (m.kind === "action" ? 0 : m.kind === "rejected" || m.kind === "approved" ? 1 : 2) * 2 + (e.tbl === "requests" ? 0 : 1);
        const cur = per.get(to); if (!cur || rank < cur.rank) per.set(to, { e, m, rank });
      }
    }
    const at = nowIso(), rows = [...per].map(([to, x]) => noteRow(to, x.e.actor, x.e.tbl, x.e.record_id, x.m, at));
    await insertNotes(rows);
    if (Store.mode === "local" && db.notifications.length > 600) { db.notifications = db.notifications.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 500); Store.writeLocal(); }
    updateBell();
  }
  const myNotes = (u) => db.notifications.filter((x) => x.to_id === u.id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const unreadCount = (u) => db.notifications.filter((x) => x.to_id === u.id && !x.read).length;
  // Unread counts per menu item (module), shown as red badges on the menu, the phone tab bar, the browser tab and the installed app icon
  function unreadByModule(u) { const m = {}; db.notifications.forEach((x) => { if (x.to_id === u.id && !x.read) { const r = NOTE_MODULE[x.tbl] || "admin"; m[r] = (m[r] || 0) + 1; } }); return m; }
  const badgeTxt = (n) => n > 99 ? "99+" : String(n);
  let favBase = null, lastBadge = -1;
  function setTabBadge(n) {
    document.title = (n ? "(" + badgeTxt(n) + ") " : "") + "GID Management System · Demo";
    try { if (navigator.setAppBadge) { if (n) navigator.setAppBadge(n).catch(() => {}); else navigator.clearAppBadge().catch(() => {}); } } catch (e) { /* not supported */ }
    if (n === lastBadge) return; lastBadge = n;
    const draw = () => {
      try {
        const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
        g.drawImage(favBase, 2, 2, 60, 60);
        if (n) { const t = badgeTxt(n), w = Math.max(34, 14 + t.length * 13); g.fillStyle = "#e5484d"; g.beginPath(); g.roundRect ? g.roundRect(64 - w, 0, w, 34, 17) : g.arc(47, 17, 17, 0, 7); g.fill(); g.fillStyle = "#fff"; g.font = "bold 24px system-ui, Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, 64 - w / 2, 18); }
        let l = document.querySelector('link[rel="icon"]'); if (!l) { l = document.createElement("link"); l.rel = "icon"; document.head.appendChild(l); }
        l.type = "image/png"; l.href = c.toDataURL("image/png");
      } catch (e) { /* favicon badge not available */ }
    };
    if (favBase && favBase.complete) draw(); else { favBase = new Image(); favBase.onload = draw; favBase.src = "img/icon-64.png"; }
  }
  function updateBell() {
    const u = me(); if (!u) return; const n = unreadCount(u), mods = unreadByModule(u);
    document.querySelectorAll("[data-badge]").forEach((el) => { const k = el.dataset.badge, v = k === "all" ? n : (mods[k] || 0); let d = el.querySelector(".nb"); if (v) { if (!d) { d = document.createElement("span"); d.className = "nb"; el.appendChild(d); } d.textContent = badgeTxt(v); } else if (d) d.remove(); el.classList.toggle("has-nb", !!v); });
    const b = $("#bell"); if (b) b.setAttribute("aria-label", n + " unread notifications");
    setTabBadge(n);
  }
  function ringBell() { document.querySelectorAll(".bell-ring").forEach((b) => { b.classList.remove("ring"); void b.offsetWidth; b.classList.add("ring"); }); }
  // Opening a record from anywhere marks its notifications as read
  async function markSeen(tbl, id) {
    const u = me(); if (!u || !id) return;
    const list = db.notifications.filter((x) => x.to_id === u.id && !x.read && x.tbl === tbl && x.record_id === id);
    for (const x of list) { try { await Store.update("notifications", x.id, { read: true }); } catch (e) { /* ignore */ } }
    if (list.length) updateBell();
  }
  const ago_ = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"; };
  function openRecord(tbl, id) {
    const r = byId(tbl, id);
    const map = { requests: openRequest, purchase_orders: openPO, daily_reports: openDaily, documents: openDoc, tasks: openTask, claims: openClaim, invoices: openInvoice, defects: openDefect, safety: openSafety,
      inspections: openInspection, projects: openProject, staff: openPerson, stock_items: openItem, site_visits: openSvr,
      variations: openVO, subcontractors: openSub, sub_payments: openPayment, tests: openTest, sub_contracts: (k) => openSub(byId("subcontractors", k.sub_id)), events: openEvent, announcements: openAnnouncement };
    if (tbl === "welcome") { const st = byId("staff", id); if (st) return openPerson(st); }
    if (tbl === "medal_awards") { const st = byId("staff", r ? r.staff_id : String(id).replace(/^md-(s\d+|[^-]+)-.*$/, "$1")); if (st) return openPerson(st); }
    if (tbl === "accounts") { state.tab.people = "accounts"; ACC.loaded = false; if (state.route === "people" && (location.hash || "").replace(/^#\/?/, "") === "people") render(); else go("people"); return; }
    if (tbl === "stock_moves" && r) return openItem(byId("stock_items", r.item_id));
    if (tbl === "project_members" && r) return openProject(byId("projects", r.project_id));
    if (tbl === "invoices" && r) return openInvoice(r);
    if (map[tbl] && r) return map[tbl](r);
    const route = NOTE_MODULE[tbl]; if (route) go(route === "admin" ? "admin" : route);
  }
  function noteItem(n, unreadable) {
    // (v23) in Khmer, the alert's own Khmer title and detail when it has them; project, amount and date on their own line
    const km = window.I18N && I18N.lang === "km" && n.title_km, ann = n.tbl === "announcements";
    const title = km ? n.title_km : n.title, body = km && !ann ? [n.body_km].filter(Boolean).join(" · ") : String(n.body || "");
    const extra = [n.project, n.amount, n.due].filter(Boolean).join(" · ");
    return `<li class="${n.read || unreadable ? "" : "unread"} k-${esc(n.kind || "info")}" data-act="${act(async () => { closeDrawer(); if (!n.read && !unreadable) { await Store.update("notifications", n.id, { read: true }); updateBell(); } openRecord(n.tbl, n.record_id); })}">
      <span class="nic">${svgI(NOTE_ICON[n.tbl] || "bell")}</span><span${km || ann ? ' class="notr"' : ""}>${n.kind === "action" ? `<i class="nk">${km ? "រង់ចាំអ្នកចាត់ការ" : "Action needed"}</i>` : ""}<b>${esc(title)}</b><small>${esc(body.length > 160 ? body.slice(0, 157) + "…" : body)}</small>${extra ? `<small class="nx">${esc(extra)}</small>` : ""}<em>${esc(staffName(n.actor_id))} · ${ago_(n.at)}</em></span></li>`;
  }
  // ---------- Telegram alerts ----------
  // The database sends each new notification to the person's Telegram (see supabase/schema.sql and telegram-setup.sql).
  // The bot token never comes to the browser; the app only saves each person's chat ID.
  let tgStatus = { checked: false, ready: false, bot: "" };
  async function loadTelegramStatus() {
    // (v22) no answer within 15 seconds: say so (the card no longer shows "Checking…" for ever)
    const late = new Promise((res) => setTimeout(() => res({ late: true }), 15000));
    try {
      const r = await Promise.race([Store.client.rpc("telegram_status"), late]);
      if (r.late) { tgStatus = { checked: true, ready: false, bot: "", late: true }; return; }
      const { data, error } = r; if (error) throw error; tgStatus = { checked: true, ready: !!(data && data.ready), bot: (data && data.bot) || "" };
    }
    catch (e) { tgStatus = { checked: true, ready: false, bot: "", missing: true }; }
  }
  // Plain-language reasons for Telegram's error answers
  function tgReason(desc) {
    const d = String(desc || "").toLowerCase();
    if (d.includes("chat not found")) return "Telegram does not know this chat. Open the GID bot, press Start, then check the ID number.";
    if (d.includes("blocked")) return "You blocked the GID bot. Open it in Telegram, unblock it and press Start.";
    if (d.includes("deactivated")) return "This Telegram account is deleted or deactivated.";
    if (d.includes("unauthorized") || d.includes("not found") && !d.includes("chat")) return "The bot token in the database is wrong. The system admin must run telegram-setup.sql again with the token from @BotFather.";
    if (d.includes("button") || d.includes("url")) return "The demo link in telegram-setup.sql is not valid. The system admin must fix app_url.";
    if (d.includes("timed out")) return "Telegram did not answer in time. Try Send test again.";
    return desc ? "Telegram answered: " + desc : "";
  }
  let tgLast = {};
  async function checkTelegramResult(chat, tries) {
    for (let i = 0; i < (tries || 1); i++) {
      try { const { data } = await Store.client.rpc("telegram_last_result", { p_chat: String(chat).trim() }); tgLast = data || {}; } catch (e) { tgLast = { state: "unknown" }; }
      if (tgLast.state === "delivered" || tgLast.state === "failed" || tgLast.state === "none") break;
      await new Promise((r) => setTimeout(r, 2000));
    }
    if ($("#drawer") && $("#tgbox")) openDrawer("set");
  }
  function telegramBox(u) {
    const head = `<hr class="sep"><p class="tg-h">${svgI("telegram")}<b>Telegram alerts</b></p>`;
    const me_ = byId("staff", u.id) || u, chat = String(me_.telegram_chat_id || "").trim(), linked = !!chat;
    const isAdmin = isAdminPage(u);
    const row = (ok, title, sub) => `<li class="${ok === true ? "ok" : ok === false ? "no" : "wait"}"><i>${ok === true ? "✓" : ok === false ? "✕" : "…"}</i><span><b>${title}</b>${sub ? `<small>${sub}</small>` : ""}</span></li>`;
    // 1. database
    if (Store.mode !== "supabase") {
      return head + `<div id="tgbox" class="tg"><ul class="tg-check">${row(false, "Shared database not connected", "This website runs in browser-only mode, so messages cannot leave this phone or computer.")}${row(null, "GID bot", "Checked after the database is connected")}${row(null, "Your Telegram", "Linked after the database is connected")}</ul>
        <p class="small muted">${isAdmin ? "To switch Telegram on: put the Supabase Project URL and anon key into <b>config.js</b>, upload the folder to Netlify again, then run <b>schema.sql</b> and <b>telegram-setup.sql</b> in Supabase (SETUP.md, Steps 1 to 5)." : "Ask the system admin to connect the shared database. Telegram alerts start as soon as it is done."}</p></div>`;
    }
    if (!tgStatus.checked) return head + `<p class="muted small" id="tgbox">Checking Telegram set-up…</p>`;
    const bot = String(tgStatus.bot || "").replace(/^@/, "");
    const botRow = tgStatus.missing ? row(false, "Telegram part missing in the database", isAdmin ? "Run the new supabase/schema.sql, then telegram-setup.sql." : "The system admin must update the database.")
      : tgStatus.ready ? row(true, "GID bot ready", bot ? "@" + esc(bot) : "") : row(false, "GID bot not set up", isAdmin ? "Run supabase/telegram-setup.sql with the token from @BotFather." : "The system admin must finish the bot set-up.");
    let lastRow = "";
    if (linked && tgStatus.ready) {
      const L = tgLast || {};
      lastRow = L.state === "delivered" ? row(true, "Last message delivered", L.at ? fmtDate(L.at) + " " + String(new Date(L.at).toTimeString()).slice(0, 5) : "")
        : L.state === "failed" ? row(false, "Last message not delivered", esc(tgReason(L.description)))
        : L.state === "sending" ? row(null, "Sending…", "Waiting for Telegram's answer")
        : L.state === "none" ? row(null, "No message sent yet", "Press Send test message") : "";
    }
    return head + `<div id="tgbox" class="tg">
      <ul class="tg-check">${row(true, "Shared database connected", "")}${botRow}${row(linked, linked ? "Your Telegram is linked" : "Your Telegram is not linked yet", linked ? "Chat ID " + esc(chat) : "Follow the 3 steps below")}${lastRow}</ul>
      ${tgStatus.ready ? `<ol class="tg-steps small">
        <li>Open ${bot ? `<a href="https://t.me/${encodeURIComponent(bot)}" target="_blank" rel="noopener">@${esc(bot)}</a>` : "the GID bot"} in Telegram and press <b>Start</b>. A bot can only write to people who pressed Start.</li>
        <li>Open <a href="https://t.me/userinfobot" target="_blank" rel="noopener">@userinfobot</a> and press <b>Start</b>. It replies with your <b>Id</b> (a number like 512345678).</li>
        <li>Paste that number here, press <b>Save</b>, then <b>Send test message</b>.</li></ol>
      <div class="tg-row"><input id="tgid" inputmode="numeric" autocomplete="off" placeholder="Your Telegram ID, e.g. 512345678" value="${esc(chat)}" aria-label="Your Telegram ID">
        <button class="btn primary" data-act="${act(async () => {
          const v = $("#tgid").value.replace(/\s+/g, "");
          if (v && !/^-?[0-9]{5,15}$/.test(v)) return toast("The Telegram ID is only numbers, like 512345678. Do not use your @username or phone number.", true);
          await Store.update("staff", u.id, { telegram_chat_id: v }); // no alert to others for this
          tgLast = {}; toast(v ? "Telegram linked. Now press Send test message." : "Telegram unlinked"); openDrawer("set");
        })}">Save</button></div>
      ${linked ? `<button class="btn" data-act="${act(async (e, el) => {
          el.disabled = true; el.textContent = "Sending…";
          await insertNotes([Object.assign(noteRow(u.id, u.id, "staff", u.id, { kind: "info", title: "Telegram test from GID: it works", title_km: "សាកល្បង Telegram ពី GID៖ ដំណើរការបាន", body: "Alerts for " + u.name + " now arrive here.", body_km: "ដំណឹងសម្រាប់ " + u.name + " នឹងមកដល់ទីនេះ។" }, nowIso()), { read: true })]);
          tgLast = { state: "sending" }; openDrawer("set");
          await checkTelegramResult(chat, 6);
        })}">Send test message</button>` : ""}` : ""}
    </div>`;
  }
  function closeDrawer() { const d = $("#drawer"); if (d) d.remove(); }
  function openDrawer(tab) {
    closeDrawer();
    const u = me(); tab = tab || "mine";
    const notes = myNotes(u).slice(0, 80), unread = notes.filter((n) => !n.read).length;
    const feed = db.audit_log.filter((a) => { const mod = NOTE_MODULE[a.tbl]; if (!mod || !navVisible(u, mod)) return false; if (a.tbl === "accounts" && !canAccounts(u)) return false; const r = byId(a.tbl, a.record_id); if (a.tbl === "events" && !(r && canSeeEvent(u, r))) return false; return inScope(u, recordProject(a.tbl, r)); })
      .sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 80)
      .map((a) => ({ id: a.id, title: a.summary || a.action, body: a.action + " · " + (MODULE_NAMES[NOTE_MODULE[a.tbl]] || "Settings"), actor_id: a.actor_id, at: a.at, tbl: a.tbl, record_id: a.record_id, read: true }));
    const d = document.createElement("div"); d.id = "drawer"; d.className = "drawer-wrap";
    d.innerHTML = `<aside class="drawer" role="dialog" aria-label="Notifications"><div class="dh"><h3>Notifications</h3><button class="x" data-act="${act(closeDrawer)}" aria-label="Close notifications">×</button></div>
      <div class="tabs"><button class="tab ${tab === "mine" ? "on" : ""}" data-act="${act(() => openDrawer("mine"))}">For me${unread ? ` <span class="dot">${unread}</span>` : ""}</button><button class="tab ${tab === "feed" ? "on" : ""}" data-act="${act(() => openDrawer("feed"))}">All activity</button><button class="tab ${tab === "set" ? "on" : ""}" data-act="${act(() => openDrawer("set"))}">Settings</button></div>
      ${tab === "mine" ? `<div class="dbar"><span class="muted small">${unread} unread · ${esc(PREF_LABEL[notifyPref(u)])}</span>${unread ? `<button class="link" data-act="${act(async () => { for (const n of notes.filter((x) => !x.read)) await Store.update("notifications", n.id, { read: true }); updateBell(); openDrawer("mine"); })}">Mark all as read</button>` : ""}</div>
        <ul class="notes">${notes.map((n) => noteItem(n)).join("") || `<li class="empty">Nothing yet. You'll be told here when something needs you or changes on your work.</li>`}</ul>`
      : tab === "feed" ? `<p class="muted small" style="margin:8px 4px">Every change in the modules and projects you can see, newest first.</p><ul class="notes">${feed.map((n) => noteItem(n, true)).join("") || '<li class="empty">No activity yet.</li>'}</ul>`
      : `<div class="nset"><p><b>Notify me about</b></p>${Object.keys(PREF_LABEL).map((k) => `<label class="radio"><input type="radio" name="np" value="${k}" ${notifyPref(u) === k ? "checked" : ""}><span><b>${esc(PREF_LABEL[k])}</b><small>${k === "mine" ? "Approvals waiting for me, my requests, my tasks, my reports and anything assigned to me." : k === "projects" ? "Plus every report, order, stock movement and drawing on the projects I manage or work on." : "Plus every activity in the modules I can see. Best for the MD and Project Director."}</small></span></label>`).join("")}
        <p class="muted small">You are always told when something needs your approval or action, whatever you choose here.</p>
        ${"Notification" in window ? `<button class="btn" data-act="${act(async () => { try { const p = await Notification.requestPermission(); toast(p === "granted" ? "Phone and desktop alerts are on while the app is open." : "Alerts were not allowed by the browser."); } catch (e) { toast("This browser cannot show alerts here.", true); } })}">Turn on phone / desktop alerts</button>` : ""}${telegramBox(u)}</div>`}
    </aside>`;
    d.addEventListener("click", (e) => { if (e.target === d) closeDrawer(); });
    document.body.appendChild(d);
    if (tab === "set" && Store.mode === "supabase" && !tgStatus.checked) loadTelegramStatus().then(async () => {
      const c = String((byId("staff", u.id) || {}).telegram_chat_id || "").trim();
      if (c && tgStatus.ready && !tgLast.state) await checkTelegramResult(c, 1); else if ($("#drawer") && $("#tgbox")) openDrawer("set");
    });
    d.querySelectorAll('input[name="np"]').forEach((el) => el.addEventListener("change", async () => { await setNotifyPref(u, el.value); toast("Saved: " + PREF_LABEL[el.value]); }));
  }
  // Opening any record from anywhere marks its notifications as read
  openRequest = ((f) => (r, ...a) => { if (r) markSeen("requests", r.id); return f(r, ...a); })(openRequest);
  openPO = ((f) => (r, ...a) => { if (r) markSeen("purchase_orders", r.id); return f(r, ...a); })(openPO);
  openDaily = ((f) => (r, ...a) => { if (r) markSeen("daily_reports", r.id); return f(r, ...a); })(openDaily);
  openDoc = ((f) => (r, ...a) => { if (r) markSeen("documents", r.id); return f(r, ...a); })(openDoc);
  openTask = ((f) => (r, ...a) => { if (r) markSeen("tasks", r.id); return f(r, ...a); })(openTask);
  openClaim = ((f) => (r, ...a) => { if (r) markSeen("claims", r.id); return f(r, ...a); })(openClaim);
  openInvoice = ((f) => (r, ...a) => { if (r) markSeen("invoices", r.id); return f(r, ...a); })(openInvoice);
  openDefect = ((f) => (r, ...a) => { if (r) markSeen("defects", r.id); return f(r, ...a); })(openDefect);
  openSafety = ((f) => (r, ...a) => { if (r) markSeen("safety", r.id); return f(r, ...a); })(openSafety);
  openInspection = ((f) => (r, ...a) => { if (r) markSeen("inspections", r.id); return f(r, ...a); })(openInspection);
  openItem = ((f) => (r, ...a) => { if (r) { markSeen("stock_items", r.id); db.stock_moves.filter((m) => m.item_id === r.id).forEach((m) => { if (db.notifications.some((x) => x.tbl === "stock_moves" && x.record_id === m.id && !x.read)) markSeen("stock_moves", m.id); }); } return f(r, ...a); })(openItem);
  // Keep screens up to date when other people make changes: other browser tabs (browser demo) or the online database (Supabase)
  let lastNoteCheck = nowIso();
  function announceNew(fresh) {
    if (!fresh.length) return;
    // New notifications go to the bell list only (no pop-up); the red badges update and the bell rings once
    updateBell(); ringBell();
    try { if (window.Notification && Notification.permission === "granted" && document.hidden) fresh.slice(0, 3).forEach((n) => new Notification("GID · " + n.title, { body: n.body || "" })); } catch (e) { /* alerts not available */ }
  }
  window.addEventListener("storage", (e) => {
    if (e.key !== LS_KEY || !e.newValue || Store.mode !== "local") return;
    try { const before = new Set(db.notifications.map((n) => n.id)); Object.assign(db, JSON.parse(e.newValue)); const fresh = db.notifications.filter((n) => n.to_id === state.user && !before.has(n.id)); if (!$("#modal")) renderWhenFree(); else updateBell(); announceNew(fresh); } catch (x) { /* ignore */ }
  });
  setInterval(async () => {
    if (Store.mode !== "supabase" || !state.user) return;
    try {
      const { data } = await Store.client.from("notifications").select("id").eq("to_id", state.user).gt("at", lastNoteCheck).limit(50);
      lastNoteCheck = nowIso();
      if (data && data.length) { const known = new Set(db.notifications.map((n) => n.id)); await Store.loadAllRemote(); const fresh = db.notifications.filter((n) => n.to_id === state.user && !known.has(n.id)); if (!$("#modal") && !$("#drawer")) renderWhenFree(); else updateBell(); announceNew(fresh); }
    } catch (e) { /* try again next time */ }
  }, 20000);

  // (v22) Redraw for news from other people, but never under a finger, during a scroll or while typing: wait until the person is free
  function renderWhenFree() {
    clearTimeout(renderWhenFree.t);
    const a = document.activeElement, typing = a && a !== document.body && a.matches && a.matches("input:not([type=checkbox]):not([type=radio]), textarea, [contenteditable]");
    if (handsOn() || typing || document.querySelector("body > #badges, body > #lightbox")) { updateBell(); renderWhenFree.t = setTimeout(renderWhenFree, 1500); return; }
    if ($("#modal") || $("#drawer")) { updateBell(); return; }
    renderKeep();
  }

  // ================= UI building blocks =================
  const badge = (s) => `<span class="badge b-${esc(String(s || "").toLowerCase().replace(/[^a-z]+/g, "-"))}">${esc(s)}</span>`;
  const bar = (v, warn) => `<div class="bar ${warn ? "warn" : ""}"><span style="width:${Math.max(0, Math.min(100, v))}%"></span></div>`;
  const btn = (label, fn, cls) => `<button class="btn ${cls || ""}" data-act="${act(fn)}">${esc(label)}</button>`;
  const empty = (msg) => `<div class="empty">${esc(msg)}</div>`;

  function table(cols, rows, onOpen) {
    if (!rows.length) return empty("Nothing here yet.");
    return `<table class="list"><thead><tr>${cols.map((c) => `<th>${esc(c.label)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) =>
      `<tr ${onOpen ? `data-act="${act(() => onOpen(r))}" class="click"` : ""}>${cols.map((c) => `<td data-label="${esc(c.label)}"><span class="tdv">${c.get(r)}</span></td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }

  function tabs(key, list) {
    const cur = state.tab[key] || list[0][0];
    return { cur, html: `<div class="tabs">${list.map(([k, label]) => `<button class="tab ${k === cur ? "on" : ""}" data-act="${act(() => { state.tab[key] = k; render(); })}">${esc(label)}</button>`).join("")}</div>` };
  }

  function projectFilter(u) {
    const list = myProjects(u);
    return `<select class="pf" data-change="project"><option value="">All my projects</option>${list.map((p) => `<option value="${p.id}" ${state.project === p.id ? "selected" : ""}>${esc(p.code + " " + p.name)}</option>`).join("")}</select>`;
  }
  const byProjectFilter = (r) => !state.project || r.project_id === state.project;
  const matchSearch = (r, fields) => !state.search || fields.some((f) => String(r[f] || "").toLowerCase().includes(state.search.toLowerCase()));

  function toolbar(u, opts) {
    return `<div class="toolbar">${opts.project !== false ? projectFilter(u) : ""}<input class="search" data-change="search" placeholder="Search" value="${esc(state.search)}">${opts.extra || ""}<span class="grow"></span>${opts.buttons || ""}</div>`;
  }

  // ---------- modal and forms ----------
  // Windows open on top of each other. A window opened from inside another one has a Back button
  // (and the phone's back button works too): Back returns to the window underneath, as it was.
  // After saving, the window underneath opens again with the new information.
  const MSTACK = []; let REOPENING = false, POP_SKIP = 0;
  function modalActs(node) { const keep = new Map(); node.querySelectorAll("[data-act]").forEach((el) => { const f = ACTS.get(el.dataset.act); if (f) keep.set(el.dataset.act, f); }); return keep; }
  function openModal(title, bodyHtml, onReady) {
    const cur = $("#modal");
    if (cur) {
      if (!REOPENING && cur.dataset.title !== title) {
        const body = cur.querySelector(".modal-body");
        MSTACK.push({ title: cur.dataset.title, node: cur, acts: modalActs(cur), reopen: cur._reopen || null, scroll: body ? body.scrollTop : 0 });
      }
      cur.remove();
    }
    const m = document.createElement("div"); m.className = "modal-wrap"; m.id = "modal"; m.dataset.title = title;
    m._reopen = REOPENING ? REOPENING : OPENER;
    const back = MSTACK.length ? `<button class="mback" data-act="${act(modalBack)}" aria-label="Back">${svgI("back")}<span>Back</span></button>` : "";
    m.innerHTML = `<div class="modal${MSTACK.length ? " nested" : ""}" role="dialog" aria-modal="true"><div class="modal-head">${back}<h3>${esc(title)}</h3><button class="x" data-act="${act(closeAllModals)}" aria-label="Close window">×</button></div><div class="modal-body">${bodyHtml}</div></div>`;
    m.addEventListener("click", (e) => { if (e.target === m) closeAllModals(); });
    document.body.appendChild(m);
    if (!(history.state && history.state.gidModal)) { try { history.pushState({ gidModal: true }, "", location.href); } catch (e) { /* ignore */ } }
    if (onReady) onReady(m);
    if (typeof translateNow === "function") translateNow(m);
  }
  // Back (Cancel, Back button, phone back): show the window underneath exactly as it was
  function modalBack() {
    const m = $("#modal"); if (m) m.remove();
    const prev = MSTACK.pop();
    if (!prev) { syncHistory(); return; }
    prev.acts.forEach((f, k) => ACTS.set(k, f));
    document.body.appendChild(prev.node);
    const b = prev.node.querySelector(".modal-body"); if (b) b.scrollTop = prev.scroll;
  }
  // After a save: open the window underneath again, so it shows the new information
  function closeModal() {
    const m = $("#modal"); if (m) m.remove();
    const prev = MSTACK.pop();
    if (!prev) { syncHistory(); return; }
    if (prev.reopen) {
      const r = prev.reopen; REOPENING = r;
      try { r(); } catch (e) { console.error(e); } finally { REOPENING = false; }
      const n = $("#modal"); if (n && n.dataset.title === prev.title) { const b = n.querySelector(".modal-body"); if (b) b.scrollTop = prev.scroll; return; }
    }
    if (!$("#modal")) { prev.acts.forEach((f, k) => ACTS.set(k, f)); document.body.appendChild(prev.node); }
  }
  function dropModal() { const m = $("#modal"); if (m) m.remove(); }
  function closeAllModals() { closeLightbox(); MSTACK.length = 0; const m = $("#modal"); if (m) m.remove(); syncHistory(); }
  // The photo viewer sits above every window. Returns true when it was open.
  function closeLightbox() { const lb = document.getElementById("lightbox"); if (!lb) return false; lb.remove(); return true; }
  // Layers on top of the page: a window, the photo viewer, the alerts panel, the phone menu
  const layerOpen = () => !!(document.querySelector("body > #modal, body > #lightbox, body > #drawer, body > #badges") || document.body.classList.contains("nav-open"));
  function pushLayer() { if (!(history.state && history.state.gidModal)) { try { history.pushState({ gidModal: true }, "", location.href); } catch (e) { /* ignore */ } } }
  // While a layer is open the page behind it does not scroll, and the phone's Back button closes the layer (one at a time) instead of leaving the screen
  let layersSeen = "";
  // (v22) The page is locked only while a layer really is on screen. Checked on every change, every redraw and every new touch,
  // so a lock (or an invisible menu backdrop) can never stay behind and freeze the page.
  function syncLayers() {
    document.documentElement.classList.toggle("lock-scroll", !!document.querySelector("body > #modal, body > #lightbox, body > #drawer, body > #badges"));
    // the slide-out menu only exists on phones and tablets (900 px or less); on a wider screen its "open" state is invisible: clear it
    if (document.body.classList.contains("nav-open") && !window.matchMedia("(max-width: 900px)").matches) document.body.classList.remove("nav-open");
  }
  // (v22) Is a finger on the screen, or did the page or a table just scroll? Then nothing is redrawn under the person's hand.
  let TOUCHING = 0, lastScrollAt = 0;
  document.addEventListener("touchstart", (e) => { TOUCHING = e.touches ? e.touches.length : 1; syncLayers(); }, { passive: true, capture: true });
  const touchOff = (e) => { TOUCHING = e.touches ? e.touches.length : 0; lastScrollAt = Date.now(); };
  document.addEventListener("touchend", touchOff, { passive: true, capture: true });
  document.addEventListener("touchcancel", touchOff, { passive: true, capture: true });
  window.addEventListener("scroll", () => { lastScrollAt = Date.now(); }, { passive: true, capture: true });
  const handsOn = () => TOUCHING > 0 || Date.now() - lastScrollAt < 900;
  new MutationObserver(() => {
    syncLayers();
    const now = ["#lightbox", "#drawer", "#badges"].filter((x) => document.querySelector("body > " + x)).concat(document.body.classList.contains("nav-open") ? ["nav"] : []).join(",");
    if (now === layersSeen) return;
    const opened = now.split(",").some((x) => x && !layersSeen.split(",").includes(x));
    layersSeen = now;
    if (opened) pushLayer(); else if (!layerOpen()) syncHistory();
  }).observe(document.body, { childList: true, attributes: true, attributeFilter: ["class"] });
  // A link tapped while a layer is open replaces the layer's Back step, so Back later returns to the screen before
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || !(history.state && history.state.gidModal)) return;
    const h = a.getAttribute("href") || "#";
    e.preventDefault();
    if (h === location.hash || (h === "#" && !location.hash)) { closeLightbox(); closeBadges(true); closeDrawer(); document.body.classList.remove("nav-open"); closeAllModals(); return; }
    // Replace the layer's Back step with the new screen in one go and clear its marker. (Safari on iPhone kept the
    // layer marker with location.replace(), so closing the menu then stepped Back to the old screen.)
    try { history.replaceState(null, "", h); } catch (err) { location.replace(h); return; }
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
  // Keep the phone's back button in step with the windows
  function syncHistory() {
    setTimeout(() => { if (!layerOpen() && history.state && history.state.gidModal) { POP_SKIP++; history.back(); } }, 0);
  }
  window.addEventListener("popstate", () => {
    if (POP_SKIP) { POP_SKIP--; return; }
    // phone Back closes the top layer only: photo viewer, then the staff badges, then alerts panel, then menu, then one window
    let closed = closeLightbox();
    if (!closed && badgesOnTop()) closed = closeBadges();
    if (!closed && $("#drawer")) { closeDrawer(); closed = true; }
    if (!closed && document.body.classList.contains("nav-open")) { document.body.classList.remove("nav-open"); closed = true; }
    if (closed) { if (layerOpen()) pushLayer(); return; }
    if ($("#modal")) {
      modalBack();
      if (layerOpen()) pushLayer();
    }
  });

  // fields: {name,label,type:text|number|date|textarea|select|photo|staff|project|supplier, options, required, value}
  function fieldHtml(f) {
    const v = f.value == null ? "" : f.value; const req = f.required ? "required" : "";
    let input;
    if (f.type === "textarea") input = `<textarea name="${f.name}" rows="3" ${req}>${esc(v)}</textarea>`;
    else if (f.type === "select") input = `<select name="${f.name}" ${req}>${f.blank ? `<option value="">${esc(f.blank)}</option>` : ""}${f.options.map((o) => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v) ? "selected" : ""}>${esc(lab)}</option>`; }).join("")}</select>`;
    else if (f.type === "photo") input = `<input type="file" accept="image/*" capture="environment" data-photo="${f.name}"><input type="hidden" name="${f.name}" value=""><div class="photo-prev" id="prev-${f.name}"></div>`;
    else if (f.type === "photos") input = `<input type="file" accept="image/*" multiple data-photos="${f.name}"><input type="hidden" name="${f.name}" value="[]"><div class="gallery" id="prev-${f.name}"></div><small>Tap again to add more photos. Each photo is made smaller before saving.</small>`;
    else if (f.type === "evidence") input = `<div class="evidence" data-evidence="${f.name}"><input type="hidden" name="${f.name}" value="[]"><div class="evbtns">
      <label class="btn">${svgI("camera")} Take photo<input type="file" accept="image/*" capture="environment" hidden></label>
      <label class="btn">${svgI("doc")} Photo or PDF file<input type="file" accept="image/*,application/pdf" multiple hidden></label></div><div class="evlist gallery"></div></div>`;
    else if (f.type === "pdf") input = `<input type="file" accept="application/pdf" data-pdf="${f.name}" ${req}><input type="hidden" name="${f.name}" value=""><input type="hidden" name="${f.name}_name" value=""><small>PDF, up to ${bigUploadOn() ? "500" : Store.mode === "supabase" ? "20" : "1.5"} MB${Store.mode === "supabase" ? "" : " in the browser demo"}</small>`;
    else input = `<input type="${f.type || "text"}" name="${f.name}" value="${esc(v)}" ${f.type === "number" ? 'step="any" min="0"' : ""} ${req}>`;
    return `<label class="field"><span>${esc(f.label)}${f.required ? " *" : ""}</span>${input}${f.help ? `<small>${esc(f.help)}</small>` : ""}</label>`;
  }

  function formModal(title, fields, onSubmit, submitLabel, opts) {
    opts = opts || {};
    const body = `<form id="mform">${fields.map(fieldHtml).join("")}${opts.extraHtml || ""}<div class="form-actions"><button type="button" class="btn" data-act="${act(modalBack)}">Cancel</button><button type="submit" class="btn primary">${esc(submitLabel || "Save")}</button></div></form>`;
    openModal(title, body, (m) => {
      if (opts.onReady) opts.onReady(m);
      m.querySelectorAll("[data-evidence]").forEach((wrap) => {
        const name = wrap.dataset.evidence, hid = m.querySelector(`input[name="${name}"]`), prev = wrap.querySelector(".evlist"), list = [];
        const paint = () => { hid.value = JSON.stringify(list); prev.innerHTML = list.map((x, i) => `<span class="ph ${x.type === "pdf" ? "pdf" : ""}">${x.type === "pdf" ? `<i>PDF</i><small>${esc(x.name)}</small>` : `<img src="${x.data}" alt="Evidence ${i + 1}">`}<button type="button" class="rm" data-rm="${i}" aria-label="Remove file">×</button></span>`).join(""); };
        prev.addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (b) { e.preventDefault(); list.splice(Number(b.dataset.rm), 1); paint(); } });
        wrap.querySelectorAll("input[type=file]").forEach((inp) => inp.addEventListener("change", async () => {
          for (const f of inp.files) {
            try {
              if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) list.push({ type: "pdf", name: f.name, data: await readPdf(f) });
              else list.push({ type: "image", name: f.name || "photo.jpg", data: await compressImage(f) });
            } catch (e) { toast(e.message || "Could not read that file", true); }
          }
          inp.value = ""; paint();
        }));
      });
      m.querySelectorAll("[data-photo]").forEach((inp) => inp.addEventListener("change", async () => {
        const f = inp.files[0]; if (!f) return;
        try { const data = await compressImage(f); m.querySelector(`input[name="${inp.dataset.photo}"]`).value = data; $("#prev-" + inp.dataset.photo, m).innerHTML = `<img src="${data}" alt="Photo preview">`; } catch (e) { toast("Could not read that photo", true); }
      }));
      m.querySelectorAll("[data-photos]").forEach((inp) => {
        const hid = m.querySelector(`input[name="${inp.dataset.photos}"]`), prev = $("#prev-" + inp.dataset.photos, m), list = [];
        const paint = () => { hid.value = JSON.stringify(list); prev.innerHTML = list.map((p, i) => `<span class="ph"><img src="${p}" alt="Photo ${i + 1}"><button type="button" class="rm" data-rm="${i}" aria-label="Remove photo">×</button></span>`).join(""); };
        prev.addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (b) { e.preventDefault(); list.splice(Number(b.dataset.rm), 1); paint(); } });
        inp.addEventListener("change", async () => { for (const f of inp.files) { try { list.push(await compressImage(f)); } catch (e) { toast("Could not read a photo", true); } } inp.value = ""; paint(); });
      });
      m.querySelectorAll("[data-pdf]").forEach((inp) => inp.addEventListener("change", async () => {
        const f = inp.files[0]; if (!f) return;
        try { m.querySelector(`input[name="${inp.dataset.pdf}"]`).value = bigUploadOn() ? pickBig(f) : await readPdf(f); m.querySelector(`input[name="${inp.dataset.pdf}_name"]`).value = f.name; } catch (e) { inp.value = ""; toast(e.message, true); }
      }));
      const form = $("#mform", m);
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const vals = Object.fromEntries(new FormData(form).entries());
        for (const f of fields) {
          if (f.type === "number" && vals[f.name] !== "" && vals[f.name] != null) vals[f.name] = Number(vals[f.name]);
          if (f.type === "photos") { try { vals[f.name] = JSON.parse(vals[f.name] || "[]"); } catch (x) { vals[f.name] = []; } }
          if (f.type === "evidence") { try { vals[f.name] = JSON.parse(vals[f.name] || "[]"); } catch (x) { vals[f.name] = []; } if (f.required && !vals[f.name].length) { toast(f.requiredMsg || "Attach at least one photo, image or PDF.", true); return; } }
          if (f.type === "pdf") { delete vals[f.name + "_name"]; vals.file_name = form.querySelector(`input[name="${f.name}_name"]`).value; if (f.required && !vals[f.name]) { toast("Choose the PDF file.", true); return; } }
        }
        const b = form.querySelector("button[type=submit]"); b.disabled = true; b.textContent = "Saving…";
        try { UPLOAD_PROJECT = vals.project_id || state.project || ""; const ok = await onSubmit(vals); if (ok !== false) { closeModal(); render(); } } catch (err) { toast(err.message || String(err), true); }
        b.disabled = false; b.textContent = submitLabel || "Save";
      });
    });
  }

  const staffOptions = (list) => (list || staffNow()).map((s) => [s.id, s.name + " · " + s.title]);
  const projectOptions = (u) => myProjects(u).map((p) => [p.id, p.code + " " + p.name]);

  function detail(title, rows, actionsHtml, extraHtml) {
    openModal(title, `<dl class="dl">${rows.filter((r) => r && r[1] !== undefined).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v === "" || v == null ? "—" : v}</dd>`).join("")}</dl>${extraHtml || ""}${actionsHtml ? `<div class="form-actions">${actionsHtml}</div>` : ""}`);
  }

  // Ask for a note (and optional extra fields) before an action
  function confirmAction(title, fields, run, label) { formModal(title, fields, async (v) => { await run(v); toast("Saved"); }, label || "Confirm"); }

  // ================= screens =================
  const SCREENS = {};
  // Menu in groups. Each person sees only the items (and groups) their role allows.
  const NAV = [
    ["dashboard", "Dashboard", "dashboard", ""],
    ["home", "My work", null, "My work"], ["schedule", "Schedule", "schedule", "My work"], ["requests", "Requests", "requests", "My work"], ["daily", "Daily report", "daily", "My work"],
    ["projects", "Projects", "projects", "Projects"], ["svr", "Site visits", "svr", "Projects"], ["docs", "Documents", "docs", "Projects"], ["qaqc", "QA/QC", "qaqc", "Projects"], ["safety", "Safety", "safety", "Projects"],
    ["vo", "Variations", "vo", "Projects"], ["handover", "Handover", "handover", "Projects"],
    ["cost", "Cost & Claims", "cost", "Money & materials"], ["subs", "Subcontractors", "subs", "Money & materials"], ["procurement", "Procurement", "procurement", "Money & materials"],
    ["stock", "Stock", "stock", "Money & materials"], ["finance", "Finance", "finance", "Money & materials"],
    ["people", "People", "people", "Company"], ["admin", "Settings", "admin", "Company"],
    ["help", "Help videos", null, "Help"]
  ];
  const navVisible = (u, mod) => mod === null || (mod === "admin" ? (isAdminPage(u) || canAnnounce(u) || canSetPmScope(u)) : mod === "svr" ? svrAccess(u) : can(u, mod, "view") || level(u, mod) === "own");

  // ---------- HELP VIDEOS ----------
  // Short chapters (English voice, Khmer subtitles) from help.js; the person's own team is shown first.
  const helpTeamOf = (u) => isSiteEng(u) ? "site" : isDesigner(u) ? "design" : (hasTag(u, "PM") || db.projects.some((p) => p.pm_id === u.id)) ? "pm" : "all";
  SCREENS.help = (u) => {
    const H = window.GID_HELP;
    if (!H) return `<h1>Help videos</h1><div class="empty">The help videos could not load. Check your connection and open the page again.</div>`;
    const mine = helpTeamOf(u), pick = state.helpTeam || mine;
    const order = ["all", "site", "design", "pm"];
    const chip = (k, l) => btn(l, () => { state.helpTeam = k; render(); }, "small" + (pick === k ? " primary" : ""));
    const shown = pick === "every" ? H.chapters : H.chapters.filter((c) => c.team === pick || (pick !== "all" && c.team === "all"));
    const card = (c, nos) => `<button class="hv-card" data-act="${act(() => H.open(nos, c.no))}"><span class="hv-thumb" style="background-image:url('${esc(c.poster)}')"><span class="hv-play">${svgI("help")}</span></span>
      <span class="hv-meta"><small>Chapter ${c.no} · ${esc(H.teams[c.team])}</small><b>${esc(c.title)}</b></span></button>`;
    const groups = order.filter((t) => shown.some((c) => c.team === t));
    const nos = shown.map((c) => c.no);
    return `<h1>Help videos</h1><p class="muted">Short videos: English voice with Khmer subtitles. Watch the ones for your team first.</p>
      <div class="hv-filter">${chip("every", "All chapters")}${order.map((k) => chip(k, H.teams[k] + (k === mine && k !== "all" ? " (you)" : ""))).join("")}</div>
      ${groups.map((t) => `<section class="hv-sec"><h3>${esc(H.teams[t])}</h3><div class="hv-grid">${shown.filter((c) => c.team === t).map((c) => card(c, nos)).join("")}</div></section>`).join("")}`;
  };

  // ---------- HOME ----------
  SCREENS.home = (u) => {
    const todo = [];
    const appr = myApprovals(u);
    appr.forEach((r) => todo.push({ kind: "Approval", text: `${r.ref_no} ${r.title}`, sub: `${r.type}${r.amount ? " · " + money(r.amount) : ""} · ${staffName(r.requester_id)}`, go: () => openRequest(r) }));
    if (can(u, "daily", "approve") || hasTag(u, "SITEMGR"))
      db.daily_reports.filter((d) => d.kind !== "Design" && d.status === "Submitted" && inScope(u, d.project_id) && (hasTag(u, "SITEMGR") || isPMof(u, d.project_id)))
        .forEach((d) => todo.push({ kind: "Review report", text: `${repLabel(d)} ${(d.session || "End of day").toLowerCase()} report · ${reportPhotos(d).length} photos`, sub: fmtDate(d.report_date) + " · " + staffName(d.author_id), go: () => openDaily(d) }));
    if (isDesigner(u) && hasTag(u, "HEAD")) db.daily_reports.filter((d) => d.kind === "Design" && d.status === "Submitted").forEach((d) => todo.push({ kind: "Review work", text: staffName(d.author_id) + " daily work", sub: fmtDate(d.report_date) + " · " + sum(d.entries || [], (e) => e.hours) + " hours", go: () => openDaily(d) }));
    db.purchase_orders.filter((p) => p.status === "Ordered" && groupsOf(u).includes("SITE") && inScope(u, p.project_id))
      .forEach((p) => todo.push({ kind: "Confirm delivery", text: `${p.po_no} ${p.description}`, sub: supplierName(p.supplier_id), go: () => openPO(p) }));
    db.documents.filter((d) => d.status === "In review" && canReviewDoc(u, d) && inScope(u, d.project_id)).forEach((d) => todo.push({ kind: "Approve document", text: `${d.doc_no} rev ${d.revision} ${d.title}`, sub: repLabel(d), go: () => openDoc(d) }));
    db.claims.filter((c) => claimActionsFor(u, c).length).forEach((c) => todo.push({ kind: "Client claim", text: `${projLabel(c.project_id)} ${claimRef(c)}`, sub: c.status + " · " + money(c.claimed), go: () => openClaim(c) }));
    if (isFinance(u)) db.invoices.filter((i) => i.status === "Unpaid" && i.direction === "Payable").forEach((i) => todo.push({ kind: "Pay", text: `${i.inv_no} ${i.party}`, sub: money(i.amount) + " · due " + fmtDate(i.due_date), go: () => openInvoice(i) }));
    db.tasks.filter((t) => t.assignee_id === u.id && t.status !== "Done").forEach((t) => todo.push({ kind: "Task", text: t.title, sub: taskProj(t) + " · due " + fmtDate(t.due_date), go: () => openTask(t) }));
    // variations, subcontractor payments, warranties and insurance waiting for this person
    const mineP = (pid) => hasTag(u, "MD") || isQS(u) || isSysAdmin(u) || can(u, "finance", "admin") || (byId("projects", pid) || {}).pm_id === u.id;
    db.variations.filter((v) => inScope(u, v.project_id) && (mineP(v.project_id) || v.raised_by === u.id) && !["In claim", "Client rejected", "Cancelled"].includes(v.status)).forEach((v) => { const a = voActions(u, v).filter((x) => !["Cancelled", "Raised"].includes(x[1]) || x[0] === "Price it"); if (a.length) todo.push({ kind: "Variation", text: v.vo_no + " " + v.title, sub: v.status + (v.amount ? " · " + money(v.amount) : "") + " · next: " + a[a.length - 1][0], go: () => openVO(v) }); });
    db.sub_payments.filter((x) => x.status !== "Paid").forEach((x) => { const k = byId("sub_contracts", x.contract_id); if (!k || !inScope(u, k.project_id) || !mineP(k.project_id)) return; const a = payActions(u, x, k); if (a.length) todo.push({ kind: "Sub payment", text: ((byId("subcontractors", k.sub_id) || {}).name || "") + " " + x.pc_no, sub: projLabel(k.project_id) + " · " + money(x.status === "Claimed" ? x.claimed : x.certified - x.retention_amt) + " · " + a[a.length - 1][0], go: () => openPayment(x) }); });
    if (canManageProject(u) || hasTag(u, "MD")) db.warranties.filter((w) => inScope(u, w.project_id) && wDays(w) >= 0 && wDays(w) <= 60 && (hasTag(u, "MD") || isPMof(u, w.project_id))).forEach((w) => todo.push({ kind: "Warranty", text: w.item + " ends in " + wDays(w) + " days", sub: projLabel(w.project_id) + " · " + (w.supplier || ""), go: () => warrantyForm(u, w.project_id, w) }));
    if (can(u, "subs", "approve") && (hasTag(u, "MD") || hasTag(u, "PROC") || isQS(u))) db.subcontractors.filter((sc) => sc.status === "Active" && insDays(sc) != null && insDays(sc) <= 30).forEach((sc) => todo.push({ kind: "Insurance", text: sc.name + (insDays(sc) < 0 ? " insurance expired" : " insurance ends in " + insDays(sc) + " days"), sub: sc.trade, go: () => openSub(sc) }));
    if (svrAccess(u)) db.site_visits.filter((v) => ["Lead", "Quoted"].includes(v.status)).forEach((v) => (v.actions || []).filter((a) => a.who === u.id && !a.done).forEach((a) => todo.push({ kind: "Site visit", text: a.action, sub: v.svr_no + " · " + v.client + (a.by ? " · by " + fmtDate(a.by) : ""), go: () => openSvr(v) })));
    db.defects.filter((f) => f.assigned_to === u.id && f.status === "Open").forEach((f) => todo.push({ kind: "Defect", text: f.description, sub: projLabel(f.project_id) + " · " + f.location, go: () => openDefect(f) }));

    const quick = [];
    quick.push(btn("New request", () => newRequest(u), "primary"));
    if (isSiteEng(u)) quick.push(btn("Site daily report", () => newSiteDaily(u)));
    if (isDesigner(u)) quick.push(btn("My daily work", () => newDesignDaily(u)));
    if (can(u, "stock", "view") || level(u, "stock") === "edit") quick.push(btn("Check stock", () => go("stock")));
    if (canRaiseQA(u)) quick.push(btn("Report a defect", () => newDefect(u)));
    if (can(u, "safety", "edit")) quick.push(btn("Safety record", () => newSafety(u)));
    if (can(u, "dashboard", "view")) quick.push(btn("Open dashboard", () => go("dashboard")));

    const mine = db.requests.filter((r) => r.requester_id === u.id).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 6);
    const dueSess = new Date().getHours() < 12 ? "Morning" : "End of day";
    const missing = isSiteEng(u) ? db.project_members.filter((m) => m.staff_id === u.id && !db.daily_reports.some((d) => d.kind !== "Design" && d.author_id === u.id && d.project_id === m.project_id && d.report_date === today() && (d.session || "End of day") === dueSess)).map((m) => byId("projects", m.project_id)).filter(Boolean) : [];
    const designMissing = isDesigner(u) && !hasTag(u, "HEAD") && !db.daily_reports.some((d) => d.kind === "Design" && d.author_id === u.id && d.report_date === today());

    return `<h1>Welcome in, ${esc(u.name.split(" ").slice(-1)[0])}</h1>
      <p class="muted">${esc(u.title)} · ${groupsOf(u).map((g) => GROUPS[g]).join(" + ")}${isSysAdmin(u) ? " · System administrator" : hasTag(u, "BACKUPADMIN") ? " · Backup administrator" : ""}</p>
      ${annBanners(u)}
      <div class="quick">${quick.join("")}</div>
      ${missing.length ? `<div class="alert">You haven't sent today's ${dueSess.toLowerCase()} report for ${missing.map((p) => esc(p.code)).join(", ")}. ${btn("Send now", () => newSiteDaily(u), "small")}</div>` : ""}
      ${designMissing ? `<div class="alert">You haven't sent today's daily work report. ${btn("Send now", () => newDesignDaily(u), "small")}</div>` : ""}
      <div class="grid2">
        <section class="card"><h2>Waiting for you <span class="count">${todo.length}</span></h2>
          ${todo.length ? `<ul class="todo">${todo.map((t) => `<li data-act="${act(t.go)}"><span class="kind">${esc(t.kind)}</span><b>${esc(t.text)}</b><small>${esc(t.sub)}</small></li>`).join("")}</ul>` : empty("You're all caught up.")}
        </section>
        <section class="card"><h2>My requests</h2>
          ${mine.length ? `<ul class="todo">${mine.map((r) => `<li data-act="${act(() => openRequest(r))}"><span class="kind">${badge(r.status)}</span><b>${esc(r.ref_no + " " + r.title)}</b><small>${r.status === "Pending" ? "Waiting for " + esc(waitingOn(r)) : esc(r.type)}</small></li>`).join("")}</ul>` : empty("No requests yet.")}
        </section>
      </div>${todayScheduleCard(u, "sch-home")}`;
  };

  // ---------- REQUESTS ----------
  const TYPE_INFO = {
    Material: "Site materials. Checks stock first; only what is missing is ordered.", Purchase: "Tools, equipment or office items to buy.",
    Payment: "Pay a subcontractor or supplier.", "Petty cash": "Small cash for site consumables.", Leave: "Annual or personal leave.", Overtime: "Overtime work approval."
  };
  function newRequest(u, preset) {
    if (preset && preset.type === "Material") return materialRequest(u, preset);
    if (preset && preset.type) return genericRequest(u, preset.type);
    openModal("New request", `<p class="muted">What do you need?</p><div class="typegrid">${REQUEST_TYPES.map((t) => `<button class="typebtn" data-act="${act(() => newRequest(u, { type: t }))}"><b>${esc(t)}</b><small>${esc(TYPE_INFO[t])}</small></button>`).join("")}</div>`);
  }
  function genericRequest(u, type) {
    const projects = projectOptions(u), money_ = MONEY_TYPES.includes(type), leave = type === "Leave";
    formModal(type + " request", [
      { name: "project_id", label: "Project", type: "select", options: projects, blank: "No project (office)", value: state.project || (projects[0] || [])[0] },
      { name: "title", label: type === "Leave" ? "Reason" : "What is it for?", required: true },
      { name: "details", label: "Details", type: "textarea" },
      money_ ? { name: "amount", label: "Amount (USD)", type: "number", required: true, help: "USD " + APPROVAL_LIMIT + " or more also needs MD approval." } : null,
      money_ ? { name: "cost_category", label: "BOQ section", type: "select", options: sectionOptions(state.project || (projects[0] || [])[0]).map((o) => [o === NO_SECTION ? "" : o, o]) } : null,
      type === "Payment" ? { name: "pay_to", label: "Pay to", type: "select", options: partyOptions(), required: true, help: "The supplier or subcontractor this payment goes to." } : null,
      leave ? { name: "leave_days", label: "Number of days", type: "number", required: true } : null,
      { name: "needed_by", label: leave ? "First day" : "Needed by", type: "date", value: today() },
      leave ? null : { name: "photos", label: "Photos (optional)", type: "photos" }
    ].filter(Boolean), async (v) => {
      if (money_ && !(v.amount > 0)) throw new Error("Please enter the amount.");
      if (money_ && !v.project_id && type !== "Petty cash") throw new Error("Please choose the project for this request.");
      if (type === "Payment" && !v.pay_to) throw new Error("Choose who this payment goes to.");
      const steps = buildSteps(type, v.amount || 0);
      v.photos = v.photos && v.photos.length ? await storeFiles(v.photos, "request") : [];
      const r = await save("requests", Object.assign(v, { type, ref_no: nextNo("requests", "ref_no", "REQ-"), requester_id: u.id, status: "Pending", step_index: 0, steps,
        amount: v.amount || 0, leave_days: v.leave_days || 0, items: [], history: [{ at: nowIso(), by: u.id, action: "Submitted", note: "" }] }), "New " + type + " request");
      toast(r.ref_no + " sent to " + waitingOn(r));
    }, "Submit", { onReady: (m) => wireSections(m) });
  }

  // Stock available for a project = its site store(s) + the main store
  const projectStores = (pid) => db.stores.filter((s) => s.project_id === pid);
  const mainStores = () => db.stores.filter((s) => !s.project_id);
  function availableFor(itemId, pid) {
    const site = sum(projectStores(pid), (s) => stockQty(itemId, s.id)), main = sum(mainStores(), (s) => stockQty(itemId, s.id));
    return { site: Math.max(0, site), main: Math.max(0, main), total: Math.max(0, site) + Math.max(0, main) };
  }

  // Material request: pick items, the form checks stock line by line and splits "from stock" and "to order"
  function materialRequest(u, preset) {
    const projects = projectOptions(u);
    const lines = (preset && preset.lines) || [{ item_id: "", name: "", qty: "", cost: "" }], shots = []; // v70: photos on the request
    let pid = (preset && preset.project_id != null) ? preset.project_id : (state.project || (projects[0] || [])[0] || "");
    const itemOpts = `<option value="">Choose item…</option>${[...new Set(db.stock_items.map((i) => i.category))].map((c) => `<optgroup label="${esc(c)}">${db.stock_items.filter((i) => i.category === c).map((i) => `<option value="${i.id}">${esc(i.code + " " + i.name)}</option>`).join("")}</optgroup>`).join("")}<option value="__new">Other item (not in stock list)</option>`;
    const calc = () => lines.map((l) => {
      const it = byId("stock_items", l.item_id), q = Number(l.qty) || 0;
      const av = it && pid ? availableFor(it.id, pid) : { site: 0, main: 0, total: 0 };
      const from = it && pid ? Math.min(q, av.total) : 0;
      return Object.assign({}, l, { it, q, av, from, order: q - from, unit: it ? it.unit : "", unit_cost: it ? Number(it.unit_cost) : Number(l.cost) || 0 });
    });
    const body = () => {
      const c = calc(), orderAmt = sum(c, (x) => x.order * x.unit_cost), anyOrder = c.some((x) => x.order > 0), anyStock = c.some((x) => x.from > 0);
      return `<label class="field"><span>Project *</span><select id="mr-p">${projects.map(([v, l]) => `<option value="${v}" ${v === pid ? "selected" : ""}>${esc(l)}</option>`).join("")}<option value="" ${pid === "" ? "selected" : ""}>Restock main store (no project)</option></select></label>
        <div class="lines">${c.map((x, i) => `<div class="line"><div class="line-top"><select data-i="${i}" data-k="item_id" aria-label="Item">${itemOpts.replace(`value="${x.item_id}"`, `value="${x.item_id}" selected`)}</select>
            <input data-i="${i}" data-k="qty" type="number" min="0" step="any" placeholder="Qty" value="${esc(x.qty)}" aria-label="Quantity"><span class="unit">${esc(x.unit)}</span>
            ${lines.length > 1 ? `<button class="x" data-rm="${i}" aria-label="Remove line">×</button>` : ""}</div>
          ${x.item_id === "__new" ? `<div class="line-top"><input data-i="${i}" data-k="name" placeholder="Item description" value="${esc(x.name)}"><input data-i="${i}" data-k="cost" type="number" min="0" step="any" placeholder="Unit price USD" value="${esc(x.cost)}"></div>` : ""}
          ${x.it ? `<div class="avail">${pid ? `In stock: <b>${x.av.site}</b> at site store · <b>${x.av.main}</b> at main store` : "Restock: all ordered"} ${x.q ? `→ ${x.from ? `<span class="tag ok">${x.from} from stock</span>` : ""} ${x.order ? `<span class="tag order">${x.order} to order · ${money(x.order * x.unit_cost)}</span>` : ""}` : ""}</div>` : x.item_id === "__new" && x.q ? `<div class="avail"><span class="tag order">${x.q} to order · ${money(x.q * x.unit_cost)}</span></div>` : ""}
        </div>`).join("")}</div>
        <button class="btn small" id="mr-add">+ Add item</button>
        <label class="field" style="margin-top:12px"><span>Needed by</span><input id="mr-d" type="date" value="${esc((preset && preset.needed_by) || today())}"></label>
        <label class="field"><span>Note</span><textarea id="mr-n" rows="2">${esc((preset && preset.note) || "")}</textarea></label>
        <div class="field"><span>Photos (optional)</span><input type="file" accept="image/*" multiple id="mr-ph"><div class="gallery">${shots.map((p, i) => `<span class="ph"><img src="${esc(p)}" alt="Photo ${i + 1}"><button type="button" class="rm" data-rmph="${i}" aria-label="Remove photo">×</button></span>`).join("")}</div></div>
        <div class="summary">${anyStock ? `<div><span class="tag ok">From stock</span> ${sum(c, (x) => x.from)} units released by the store after PM approval</div>` : ""}
          ${anyOrder ? `<div><span class="tag order">To order</span> ${money(orderAmt)} · route: PM → QS${orderAmt >= APPROVAL_LIMIT ? " → MD" : ""} → Procurement</div>` : ""}
          ${!anyOrder && anyStock ? "<div>Nothing to buy: route is PM → Store.</div>" : ""}</div>
        <div class="form-actions"><button class="btn" data-act="${act(modalBack)}">Cancel</button><button class="btn primary" id="mr-go">Submit request</button></div>`;
    };
    const paint = () => {
      const m = $("#modal .modal-body"); m.innerHTML = body();
      $("#mr-p", m).onchange = (e) => { pid = e.target.value; paint(); };
      m.querySelectorAll("[data-k]").forEach((el) => el.addEventListener(el.tagName === "SELECT" ? "change" : "change", () => { lines[el.dataset.i][el.dataset.k] = el.value; paint(); }));
      m.querySelectorAll("[data-rm]").forEach((el) => el.onclick = () => { lines.splice(Number(el.dataset.rm), 1); paint(); });
      // keep typed values as they are typed, and keep the box focused when a button is pressed, so the
      // first tap on "+ Add item", "Submit request" or × is not lost to the form redrawing when the box loses focus
      m.querySelectorAll("input[data-k]").forEach((el) => el.addEventListener("input", () => { lines[el.dataset.i][el.dataset.k] = el.value; }));
      m.querySelectorAll("#mr-add, #mr-go, [data-rm]").forEach((b) => b.addEventListener("mousedown", (e) => e.preventDefault()));
      $("#mr-add", m).onclick = () => { lines.push({ item_id: "", name: "", qty: "", cost: "" }); paint(); };
      $("#mr-ph", m).onchange = async (e) => { const n = $("#mr-n", m).value; for (const f of e.target.files) { try { shots.push(await compressImage(f)); } catch (x) { toast("Could not read a photo", true); } } paint(); $("#mr-n").value = n; };
      m.querySelectorAll("[data-rmph]").forEach((b) => b.onclick = () => { const n = $("#mr-n", m).value; shots.splice(Number(b.dataset.rmph), 1); paint(); $("#mr-n").value = n; });
      $("#mr-go", m).onclick = async (e) => {
        const c = calc().filter((x) => x.item_id && x.q > 0);
        if (!c.length) return toast("Add at least one item with a quantity.", true);
        if (c.some((x) => x.item_id === "__new" && !x.name)) return toast("Describe the item that is not in the stock list.", true);
        const items = c.map((x) => ({ item_id: x.it ? x.it.id : "", name: x.it ? x.it.name : x.name, unit: x.unit || "pc", qty: x.q, from_stock: x.from, to_order: x.order, unit_cost: x.unit_cost }));
        const amount = Math.round(sum(items, (x) => x.to_order * x.unit_cost) * 100) / 100;
        const title = items.map((x) => x.name + " x" + x.qty).join(", ").slice(0, 90);
        e.target.disabled = true;
        try {
          const photos = shots.length ? await storeFiles(shots, "request") : [];
          const r = await save("requests", { type: "Material", project_id: pid, title, details: $("#mr-n").value, amount, leave_days: 0, needed_by: $("#mr-d").value, items, photos,
            ref_no: nextNo("requests", "ref_no", "REQ-"), requester_id: u.id, status: "Pending", step_index: 0, steps: buildSteps("Material", amount, { order: items.some((x) => x.to_order > 0) }),
            history: [{ at: nowIso(), by: u.id, action: "Submitted", note: "" }] }, "New material request");
          closeModal(); render(); toast(r.ref_no + " sent to " + waitingOn(r));
        } catch (err) { toast(err.message, true); e.target.disabled = false; }
      };
    };
    openModal("Material request", "", paint);
  }

  function linesTable(items, withStock) {
    if (!items || !items.length) return "";
    const noRate = (x) => (withStock ? Number(x.to_order) > 0 : true) && !(Number(x.unit_cost) > 0);
    return `<h4>Items</h4><div class="scroll"><table class="mini-t"><thead><tr><th>Item</th><th class="n">Qty</th>${withStock ? '<th class="n">From stock</th><th class="n">To order</th>' : ""}<th class="n">Unit rate</th><th class="n">Est. cost</th></tr></thead><tbody>
      ${items.map((x) => `<tr><td>${esc(x.name)}</td><td class="n">${esc(x.qty)} ${esc(x.unit)}</td>${withStock ? `<td class="n">${x.from_stock || "–"}</td><td class="n">${x.to_order || "–"}</td>` : ""}<td class="n">${noRate(x) ? '<span class="tag order">No rate yet</span>' : money(x.unit_cost)}</td><td class="n">${money((withStock ? x.to_order : x.qty) * x.unit_cost)}</td></tr>`).join("")}</tbody></table></div>`;
  }

  // v35 (asked by Jack): site staff often do not know the unit rate. Whoever reviews the request at its current step
  // (the project's PM, QS, MD or Procurement) can type or change the unit rate of the items to order. The amount is worked
  // out again; if it reaches USD 500 and the route had no MD step, the MD step is added before Procurement.
  const RATE_STEPS = ["PM", "QS", "MD", "PROC"];
  const canSetRates = (u, r) => canDecideReq(u, r) && (r.items || []).some((x) => Number(x.to_order) > 0) && RATE_STEPS.includes(((r.steps || [])[r.step_index] || {}).role);
  function editRates(r, u) {
    const lines = (r.items || []).map((x, i) => ({ x, i })).filter((o) => Number(o.x.to_order) > 0);
    const fields = lines.map((o) => ({ name: "r" + o.i, label: o.x.name + " · " + o.x.to_order + " " + (o.x.unit || "") + " · Unit rate (USD)", type: "number", value: Number(o.x.unit_cost) > 0 ? o.x.unit_cost : "" }));
    formModal("Unit rates · " + r.ref_no, fields, async (v) => {
      const cur = byId("requests", r.id) || r;
      if (!canSetRates(u, cur)) throw new Error(RULE_MSG.notYours);
      const changes = [];
      const items = (cur.items || []).map((x, i) => {
        const k = "r" + i; if (!(k in v)) return x;
        const n = v[k] === "" || v[k] == null ? 0 : Number(v[k]);
        if (!isFinite(n) || n < 0) throw new Error("A unit rate cannot be negative.");
        const old = Number(x.unit_cost) || 0;
        if (Math.abs(n - old) > 0.0001) changes.push(x.name + ": " + (old > 0 ? money(old) : "no rate") + " → " + money(n));
        return Object.assign({}, x, { unit_cost: n });
      });
      if (!changes.length) return;
      const amount = Math.round(sum(items, (x) => (Number(x.to_order) || 0) * (Number(x.unit_cost) || 0)) * 100) / 100;
      const steps = (cur.steps || []).slice(); let extra = "";
      if (amount >= APPROVAL_LIMIT && !steps.some((st) => st.role === "MD")) {
        const at = steps.findIndex((st, i) => i >= cur.step_index && (st.role === "PROC" || st.role === "FIN"));
        if (at >= 0) { steps.splice(at, 0, { role: "MD", label: STEP_LABEL.MD }); extra = " · USD " + APPROVAL_LIMIT + " or more: MD approval added"; }
      }
      const title = items.map((x) => x.name + " x" + x.qty).join(", ").slice(0, 90);
      const history = (cur.history || []).concat([{ at: nowIso(), by: u.id, action: "Unit rates updated", note: changes.join("; ") + " · total " + money(amount) + extra }]);
      await patch("requests", cur.id, { items, amount, steps, title, history }, cur.ref_no + " unit rates updated");
      toast("Unit rates saved · total " + money(amount) + (extra ? " · MD approval added" : ""));
    }, "Save rates");
  }

  // Release the "from stock" lines: site store first, then the main store
  async function releaseStock(req, u) {
    const out = [];
    for (const x of (req.items || []).filter((l) => l.item_id && l.from_stock > 0)) {
      let need = Number(x.from_stock);
      const av = availableFor(x.item_id, req.project_id);
      if (av.total < need) throw new Error("Only " + av.total + " " + x.unit + " of " + x.name + " left in stock now. Reject and ask for a new request, or receive stock first.");
      for (const st of projectStores(req.project_id).concat(mainStores())) {
        const have = Math.max(0, stockQty(x.item_id, st.id)), take = Math.min(have, need);
        if (take > 0) {
          await save("stock_moves", { move_date: today(), item_id: x.item_id, store_id: st.id, to_store_id: "", qty: -take, move_type: "Issue", project_id: req.project_id, ref: req.ref_no, by_id: u.id, note: "Released for " + req.ref_no }, "Issued " + take + " " + x.unit + " " + x.name);
          out.push(take + " " + x.unit + " " + x.name + " from " + st.name); need -= take;
        }
        if (need <= 0) break;
      }
    }
    return out;
  }

  function stepsHtml(r) {
    return `<ol class="steps">${(r.steps || []).map((s, i) => {
      const done = i < r.step_index || r.status === "Approved"; const cur = i === r.step_index && r.status === "Pending";
      const rej = i === r.step_index && r.status === "Rejected";
      return `<li class="${done ? "done" : cur ? "cur" : rej ? "rej" : ""}"><b>${esc(s.label)}</b><small>${cur ? "Waiting for " + esc(waitingOn(r)) : rej ? "Rejected here" : done ? "Done" : ""}</small></li>`;
    }).join("")}</ol>`;
  }
  const historyHtml = (h) => `<h4>History</h4><ul class="hist">${(h || []).map((x) => `<li><b>${esc(x.action)}</b> · ${esc(staffName(x.by))} · ${fmtDate(x.at)}${String(x.at || "").length > 10 ? " " + rTime(x.at) : ""}${x.note ? `<br><small>${esc(x.note)}</small>` : ""}</li>`).join("")}</ul>`;

  // ----- v70 procurement step: check stock first, order the rest, track to delivered -----
  const PROC_TYPES = ["Material", "Purchase"];
  const PROC_STEPS = ["In progress", "Stock checked", "Ordered", "Delivered to site"];
  const canReceive = (u, r) => !!u && (r.requester_id === u.id || groupsOf(u).includes("SITE") && inScope(u, r.project_id) || isPMof(u, r.project_id) || hasTag(u, "MD") || isSysAdmin(u) || hasTag(u, "PROC") || isQS(u));
  function procNow(r) {
    if (r.proc_status) return r.proc_status;
    const st = (r.steps || [])[r.step_index] || {};
    return r.status === "Pending" && ["PROC", "STORE"].includes(st.role) ? "Waiting for procurement" : r.status === "Pending" ? "Not at procurement yet" : r.status === "Approved" && (r.steps || []).some((x) => x.role === "PROC") ? "Done" : "";
  }
  function procTrack(r) {
    const cur = procNow(r), hasPO = db.purchase_orders.some((p) => p.request_id === r.id) || cur === "Ordered";
    const list = ["In progress", "Stock checked", hasPO ? "Ordered" : "Released from stock", "Delivered to site"], idx = list.indexOf(cur);
    if (idx < 0) return `<span class="chip">${esc(cur || "—")}</span>`;
    return `<ol class="ptrack">${list.map((x, i) => `<li class="${i < idx || (i === idx && cur === "Delivered to site") ? "done" : i === idx ? "cur" : ""}">${esc(x)}</li>`).join("")}</ol>`;
  }
  function procWindow(r) {
    const items = r.items || [];
    const rows = items.map((x, i) => { const av = x.item_id ? availableFor(x.item_id, r.project_id) : { site: 0, main: 0, total: 0 }, q = Number(x.qty) || 0, def = x.item_id ? Math.min(q, av.total) : 0;
      return `<tr data-i="${i}" data-q="${q}" data-av="${av.total}"><td><b>${esc(x.name)}</b>${x.item_id ? "" : '<br><small class="muted">not a stock item</small>'}</td><td class="n">${esc(q)} ${esc(x.unit || "")}</td>
        <td class="n">${x.item_id ? `<b>${av.site}</b> site · <b>${av.main}</b> main` : "—"}</td>
        <td class="n"><input type="number" class="pw-fs" min="0" max="${Math.min(q, av.total)}" step="any" value="${def}" ${x.item_id && av.total > 0 ? "" : "disabled"} aria-label="From stock"></td><td class="n pw-to">${q - def}</td></tr>`; }).join("");
    const html = `<p class="muted small">Check the stores first. What the stores have is released to the site; the rest is ordered. No supplier or price to type: the order uses the rates already approved.</p>
      ${items.length ? `<div class="tscroll"><table class="list pw-t"><thead><tr><th>Item</th><th class="n">Asked</th><th class="n">In stock</th><th class="n">From stock</th><th class="n">To order</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : `<p><b>${esc(r.title)}</b> · ${money(r.amount)}<br><span class="muted small">No stock items on this request: it will be ordered.</span></p>`}
      <div class="pw-sum"></div><label class="field"><span>Comment</span><textarea name="note" rows="2"></textarea></label>
      <div class="form-actions"><button class="btn" data-act="${act(modalBack)}">Cancel</button><button class="btn primary" data-act="${act(async () => {
        const m = $("#modal"), split = [...m.querySelectorAll(".pw-t tbody tr")].map((tr) => ({ from_stock: Number(tr.querySelector(".pw-fs").value) || 0 }));
        for (const [i, x] of split.entries()) { const tr = m.querySelectorAll(".pw-t tbody tr")[i]; if (x.from_stock > Number(tr.dataset.av) || x.from_stock > Number(tr.dataset.q)) return toast("From stock cannot be more than what is in stock or asked.", true); }
        try { await decide(byId("requests", r.id) || r, true, m.querySelector('[name="note"]').value, { split }); closeAllModals(); render(); toast("Saved"); } catch (e) { toast((e && e.message) || String(e), true); }
      })}">Confirm</button></div>`;
    openModal("Check stock and order · " + r.ref_no, html, (m) => {
      const upd = () => { let st = 0, or = 0; m.querySelectorAll(".pw-t tbody tr").forEach((tr) => { const f = Math.max(0, Math.min(Number(tr.dataset.q), Number(tr.querySelector(".pw-fs").value) || 0)), o = Number(tr.dataset.q) - f; tr.querySelector(".pw-to").textContent = o; st += f; or += o; });
        m.querySelector(".pw-sum").innerHTML = items.length ? `<span class="tag ok">From stock ${st}</span> <span class="tag order">To order ${or}</span> ${or > 0 ? '<span class="muted small">→ a PO is made</span>' : '<span class="muted small">→ no order needed</span>'}` : ""; };
      m.querySelectorAll(".pw-fs").forEach((x) => x.addEventListener("input", upd)); upd();
    });
  }
  function openRequest(r) {
    const u = me(); const acts = [];
    if (canDecideReq(u, r)) {
      const step = r.steps[r.step_index];
      const fields = [{ name: "note", label: "Comment", type: "textarea" }];
      const orders = !(r.items || []).length || r.items.some((x) => x.to_order > 0);
      void orders;
      if (step.role === "PROC" && r.proc_status !== "In progress") acts.push(btn("Mark in progress", async () => { const cur = byId("requests", r.id) || r; if (!canDecideReq(me(), cur) || ((cur.steps || [])[cur.step_index] || {}).role !== "PROC") return toast(RULE_MSG.notYours, true); await patch("requests", r.id, { proc_status: "In progress" }, r.ref_no + " procurement in progress"); closeModal(); render(); toast("Saved"); }));
      acts.push(btn("Reject", () => confirmAction("Reject " + r.ref_no, [{ name: "note", label: "Reason (required)", type: "textarea", required: true }], (v) => decide(r, false, v.note), "Reject"), "danger"));
      acts.push(btn(step.role === "PROC" ? "Check stock and order" : step.role === "STORE" ? "Release stock" : step.role === "FIN" ? "Mark paid" : step.role === "HR" ? "Record" : "Approve",
        () => step.role === "PROC" ? procWindow(r) : confirmAction(step.label + " · " + r.ref_no, fields, (v) => decide(r, true, v.note, v), "Confirm"), "primary"));
    }
    if (canSetRates(u, r)) acts.unshift(btn("Unit rates", () => editRates(r, u)));
    // v70: the site confirms it received the items, with photos (an order goes through its PO delivery, which also makes the supplier bill)
    const rpo = db.purchase_orders.find((p) => p.request_id === r.id);
    if (PROC_TYPES.includes(r.type) && ["Ordered", "Released from stock"].includes(r.proc_status) && canReceive(u, r)) {
      if (rpo && rpo.status === "Ordered") acts.unshift(btn("Received on site", () => openPO(rpo, true), "primary"));
      else if (r.proc_status === "Released from stock") acts.unshift(btn("Received on site", () => formModal("Received on site · " + r.ref_no, [
        { name: "received_note", label: "What arrived? Any damage or shortage?", type: "textarea", required: true }, { name: "received_photos", label: "Photos of what arrived", type: "photos" }],
        async (v) => { if (!canReceive(me(), r)) throw new Error(RULE_MSG.notPM);
          if ((byId("requests", r.id) || r).proc_status !== "Released from stock") throw new Error(r.ref_no + " is already marked received.");
          const ph = v.received_photos && v.received_photos.length ? await storeFiles(v.received_photos, "received") : [];
          await patch("requests", r.id, { proc_status: "Delivered to site", received_note: v.received_note, received_photos: ph, received_by: me().id, received_at: nowIso() }, r.ref_no + " received on site"); }, "Confirm"), "primary"));
    }
    if (r.status === "Pending" && r.requester_id === u.id) acts.unshift(btn("Cancel request", async () => { await patch("requests", r.id, { status: "Cancelled", history: r.history.concat([{ at: nowIso(), by: u.id, action: "Cancelled", note: "" }]) }, r.ref_no + " cancelled"); closeModal(); render(); }));
    const po = db.purchase_orders.find((p) => p.request_id === r.id);
    detail(r.ref_no + " · " + r.title, [
      ["Status", badge(r.status)], ["Type", esc(r.type)], ["Project", esc(repLabel(r))], ["Requested by", esc(staffName(r.requester_id))],
      ["Amount", r.amount ? money(r.amount) : ""], ["Days", r.leave_days ? esc(r.leave_days) : ""], ["Needed by", fmtDate(r.needed_by)], ["Details", esc(r.details)],
      ["Purchase order", po ? `<a href="#" data-act="${act(() => openPO(po))}">${esc(po.po_no)} · ${badge(po.status)}</a>` : ""],
      PROC_TYPES.includes(r.type) ? ["Procurement", procTrack(r)] : null,
      r.received_at ? ["Received on site", esc(fmtDate(String(r.received_at).slice(0, 10)) + " · " + staffName(r.received_by) + (r.received_note ? " · " + r.received_note : ""))] : null
    ].filter(Boolean), acts.join(""), `${(r.photos || []).length ? "<h4>Photos</h4>" + gallery(r.photos) : ""}${(r.received_photos || []).length ? "<h4>Received on site</h4>" + gallery(r.received_photos) : ""}${linesTable(r.items, true)}<h4>Approval route</h4>${stepsHtml(r)}${historyHtml(r.history)}`);
  }

  SCREENS.requests = (u) => {
    const lv = level(u, "requests");
    const hrView = hasTag(u, "HR") || groupsOf(u).includes("EXEC");
    const T = tabs("requests", [["mine", "My requests"], ["approve", "Waiting for my approval (" + myApprovals(u).length + ")"]].concat(LEVEL[lv] >= LEVEL.approve || hrView ? [["all", LEVEL[lv] >= LEVEL.approve ? "All requests" : "Leave and overtime"]] : []));
    let rows = T.cur === "mine" ? db.requests.filter((r) => r.requester_id === u.id) : T.cur === "approve" ? myApprovals(u)
      : db.requests.filter((r) => inScope(u, r.project_id) || lv === "admin" || (hrView && ["Leave", "Overtime"].includes(r.type)));
    rows = rows.filter(byProjectFilter).filter((r) => matchSearch(r, ["ref_no", "title", "type"])).sort((a, b) => String(b.ref_no).localeCompare(String(a.ref_no)));
    return `<h1>Requests & Approvals</h1><p class="muted">Material, purchase, payment, petty cash, leave and overtime. Requests of USD ${APPROVAL_LIMIT} or more per order also go to the MD.</p>
      ${T.html}${toolbar(u, { buttons: btn("New request", () => newRequest(u), "primary") })}
      ${table([
        { label: "Ref", get: (r) => esc(r.ref_no) }, { label: "Request", get: (r) => `<b>${esc(r.title)}</b>` }, { label: "Type", get: (r) => esc(r.type) },
        { label: "Project", get: (r) => esc(repLabel(r)) }, { label: "Amount", get: (r) => (r.amount ? money(r.amount) : "") },
        { label: "Status", get: (r) => badge(r.status) }, { label: "Waiting for", get: (r) => (r.status === "Pending" ? esc(waitingOn(r)) + ` <small class="age">${Math.floor(daysSince((r.history || [])[r.history.length - 1]?.at || r.created_at))}d</small>` : "") }
      ], rows, openRequest)}`;
  };

  // ---------- PROJECTS & TASKS ----------
  // Team of a project by group (Site, QS, Design)
  const teamOf = (pid, g) => db.project_members.filter((m) => m.project_id === pid && groupsOf(byId("staff", m.staff_id) || { groups: "" }).includes(g));
  function manageTeam(p) {
    const cur = new Set(db.project_members.filter((m) => m.project_id === p.id).map((m) => m.staff_id));
    const box = (g, label) => `<fieldset class="pickset"><legend>${label}</legend><div class="pickgrid">${inGroup(g).map((s) => `<label class="pick"><input type="checkbox" name="mem" value="${s.id}" ${cur.has(s.id) ? "checked" : ""}>${avatar(s, "av sm")}<span><b>${esc(s.name)}</b><small>${esc(s.title)}</small></span></label>`).join("")}</div></fieldset>`;
    openModal("Team · " + p.code, `<form id="tform"><label class="field"><span>Project Manager *</span><select name="pm_id" required>${inGroup("PM").map((s) => `<option value="${s.id}" ${s.id === p.pm_id ? "selected" : ""}>${esc(s.name)} · ${esc(s.title)}</option>`).join("")}</select></label>
      ${box("SITE", "Site team")}${box("QS", "QS team")}${box("DESIGN", "Design team")}${box("ENG", "Technical & Engineering team (optional)")}
      <div class="form-actions"><button type="button" class="btn" data-act="${act(modalBack)}">Cancel</button><button type="submit" class="btn primary">Save team</button></div></form>`, (m) => {
      m.querySelector("#tform").addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!canManageProject(me(), p.id)) { toast(RULE_MSG.notPM, true); return; } // checked again at save
        const f = new FormData(e.target), want = new Set(f.getAll("mem")), pmId = f.get("pm_id");
        try {
          if (pmId && pmId !== p.pm_id) await patch("projects", p.id, { pm_id: pmId }, p.code + " Project Manager: " + staffName(pmId));
          for (const id of want) if (!cur.has(id) && !db.project_members.some((m) => m.project_id === p.id && m.staff_id === id)) await save("project_members", { project_id: p.id, staff_id: id, role: (byId("staff", id) || {}).title }, "Assigned " + staffName(id) + " to " + p.code);
          for (const mm of db.project_members.filter((x) => x.project_id === p.id && !want.has(x.staff_id))) { await Store.remove("project_members", mm.id); await log("Removed", "project_members", mm.id, staffName(mm.staff_id) + " removed from " + p.code); }
          closeModal(); render(); toast("Team saved for " + p.code);
        } catch (err) { toast(err.message, true); }
      });
    });
  }
  // ---------- project progress by scope ----------
  // A project has one or more scopes. Each scope has a share of the project (%) and its own progress (%).
  // Project progress = sum of (share × progress) ÷ total share. Example: Structure 40% share at 50% done
  // and Architecture 60% share at 20% done → 40×50% + 60×20% = 20 + 12 = 32% for the project.
  const SCOPES = ["Structure", "Architecture", "Landscape", "Electrical", "Plumbing", "MVAC", "HVAC", "ELV"];
  // Usual shares of a full-scope building project; used as the starting point, the PM or QS can change them
  const SCOPE_SHARE = { Structure: 30, Architecture: 30, Landscape: 5, Electrical: 12, Plumbing: 6, MVAC: 4, HVAC: 8, ELV: 5 };
  const SCOPE_INFO = { MVAC: "Mechanical ventilation and air conditioning", HVAC: "Heating, ventilation and air conditioning", ELV: "Extra-low voltage: CCTV, data, access, fire alarm" };
  function defaultShares(list) {
    const tot = list.reduce((a, k) => a + (SCOPE_SHARE[k] || 10), 0); let left = 100;
    return list.map((k, i) => { const w = i === list.length - 1 ? left : Math.round((SCOPE_SHARE[k] || 10) * 100 / tot); left -= w; return { scope: k, weight: w, progress: 0 }; });
  }
  const scopesOf = (p) => Array.isArray(p.scopes) ? p.scopes : [];
  function overallProgress(list) { const tw = list.reduce((a, x) => a + (Number(x.weight) || 0), 0); return tw ? Math.round(list.reduce((a, x) => a + (Number(x.weight) || 0) * (Number(x.progress) || 0), 0) / tw) : 0; }
  // Who may update progress: the boss, Project Managers, the project's site engineers and the QS team
  function canUpdateProgress(u, p) {
    if (canManageProject(u, p.id) || isSysAdmin(u)) return true;
    const g = groupsOf(u), mine = db.project_members.some((m) => m.project_id === p.id && m.staff_id === u.id);
    if (g.includes("SITE")) return mine || hasTag(u, "SITEMGR");
    if (g.includes("QS")) return mine || !teamOf(p.id, "QS").length;
    return false;
  }
  // Only the boss, PMs and QS change the scopes and their shares; site engineers enter progress only
  const canSetShares = (u, pid) => canManageProject(u, pid) || isSysAdmin(u) || groupsOf(u).includes("QS");
  const HOW_CALC = "How it is calculated: each scope's share of the project × its progress, added together. Example: Structure 40% share at 50% done + Architecture 60% share at 20% done = 20% + 12% = 32% for the project. Shares must add up to 100%.";
  function scopePicker(sel) {
    sel = sel || [];
    return `<fieldset class="pickset scopepick"><legend>Project scope *</legend><label class="pick full"><input type="checkbox" class="sc-full" ${sel.length === SCOPES.length ? "checked" : ""}><span><b>Full scope</b><small>All scopes below</small></span></label>
      <div class="pickgrid">${SCOPES.map((k) => `<label class="pick"><input type="checkbox" name="scope" value="${k}" ${sel.includes(k) ? "checked" : ""}><span><b>${k}</b>${SCOPE_INFO[k] ? `<small>${esc(SCOPE_INFO[k])}</small>` : ""}</span></label>`).join("")}</div></fieldset>`;
  }
  function wireScopePicker(m) {
    const full = m.querySelector(".sc-full"), boxes = [...m.querySelectorAll('input[name="scope"]')];
    if (!full) return;
    full.addEventListener("change", () => boxes.forEach((b) => { b.checked = full.checked; }));
    boxes.forEach((b) => b.addEventListener("change", () => { full.checked = boxes.every((x) => x.checked); }));
  }
  const pickedScopes = (m) => [...m.querySelectorAll('input[name="scope"]:checked')].map((b) => b.value);
  function scopeTable(p) {
    const list = scopesOf(p);
    if (!list.length) return '<p class="muted small">No scopes set yet. Tap Update progress to choose the scopes.</p>';
    return `<table class="scopet"><thead><tr><th>Scope</th><th class="r">Share</th><th>Progress</th></tr></thead><tbody>${list.map((x) => `<tr><td><b>${esc(x.scope)}</b>${x.by ? `<small>${esc(staffName(x.by))} · ${esc(fmtDate(x.at))}</small>` : ""}</td><td class="r">${esc(x.weight)}%</td><td>${bar(x.progress)} <span class="pc">${esc(x.progress)}%</span></td></tr>`).join("")}</tbody>
      <tfoot><tr><td><b>Project</b></td><td class="r">${list.reduce((a, x) => a + (Number(x.weight) || 0), 0)}%</td><td>${bar(overallProgress(list))} <b class="pc">${overallProgress(list)}%</b></td></tr></tfoot></table><p class="muted small howcalc">${esc(HOW_CALC)}</p>`;
  }
  function updateProgress(p) {
    const u = me(), shares = canSetShares(u, p.id), mgr = canManageProject(u, p.id);
    let list = scopesOf(p).map((x) => Object.assign({}, x));
    const rowsHtml = () => list.map((x, i) => `<tr data-i="${i}"><td><b>${esc(x.scope)}</b>${SCOPE_INFO[x.scope] ? `<small>${esc(SCOPE_INFO[x.scope])}</small>` : ""}</td>
        <td><input class="num sc-w" type="number" min="0" max="100" step="1" inputmode="numeric" value="${esc(x.weight)}" ${shares ? "" : "readonly"} aria-label="Share of project % for ${esc(x.scope)}"></td>
        <td><input class="num sc-p" type="number" min="0" max="100" step="1" inputmode="numeric" value="${esc(x.progress)}" aria-label="Progress % for ${esc(x.scope)}"></td></tr>`).join("");
    const body = () => `<form id="pform">${shares ? `<details class="scdet"${list.length ? "" : " open"}><summary>Scopes in this project (${list.length})</summary>${scopePicker(list.map((x) => x.scope))}<button type="button" class="btn small sc-apply">Apply scopes</button></details>` : ""}
      ${list.length ? `<table class="scopet edit"><thead><tr><th>Scope</th><th>Share of project %</th><th>Progress %</th></tr></thead><tbody>${rowsHtml()}</tbody>
      <tfoot><tr><td><b>Project progress</b></td><td><span class="sc-tw"></span></td><td><b class="sc-total"></b></td></tr></tfoot></table>
      ${shares ? '<button type="button" class="btn small sc-even">Use usual shares</button>' : '<p class="muted small">Shares are set by the PM or QS.</p>'}
      <p class="muted small howcalc">${esc(HOW_CALC)}</p>` : '<p class="muted">Choose the scopes of this project first.</p>'}
      ${mgr ? `<label class="field"><span>Status</span><select name="status">${["Active", "On hold", "Completed"].map((x) => `<option ${x === p.status ? "selected" : ""}>${x}</option>`).join("")}</select></label>` : ""}
      <div class="form-actions"><button type="button" class="btn" data-act="${act(modalBack)}">Cancel</button><button type="submit" class="btn primary" ${list.length ? "" : "disabled"}>Save progress</button></div></form>`;
    const wire = (m) => {
      const f = m.querySelector("#pform");
      const read = () => f.querySelectorAll("tbody tr[data-i]").forEach((tr) => { const x = list[tr.dataset.i]; x.weight = Math.max(0, Math.min(100, Math.round(Number(tr.querySelector(".sc-w").value) || 0))); x.progress = Math.max(0, Math.min(100, Math.round(Number(tr.querySelector(".sc-p").value) || 0))); });
      const calc = () => { read(); const tw = list.reduce((a, x) => a + x.weight, 0); const tEl = f.querySelector(".sc-tw"), oEl = f.querySelector(".sc-total");
        if (tEl) { tEl.textContent = tw + "%"; tEl.className = "sc-tw " + (tw === 100 ? "ok" : "bad"); } if (oEl) oEl.textContent = overallProgress(list) + "%"; };
      const redraw = () => { const b = m.querySelector(".modal-body"); b.innerHTML = body(); wire(m); if (typeof translateNow === "function") translateNow(m); };
      wireScopePicker(m);
      f.addEventListener("input", calc); calc();
      const ap = f.querySelector(".sc-apply"); if (ap) ap.addEventListener("click", () => { read(); const pick = pickedScopes(f); if (!pick.length) { toast("Choose at least one scope.", true); return; }
        const fresh = defaultShares(pick); list = fresh.map((x) => Object.assign(x, (list.find((o) => o.scope === x.scope) || {}), { weight: x.weight })); redraw(); });
      const ev = f.querySelector(".sc-even"); if (ev) ev.addEventListener("click", () => { read(); const d = defaultShares(list.map((x) => x.scope)); list.forEach((x, i) => { x.weight = d[i].weight; }); redraw(); });
      f.addEventListener("submit", async (e) => {
        e.preventDefault(); read();
        const tw = list.reduce((a, x) => a + x.weight, 0);
        if (tw !== 100) { toast("The shares must add up to 100% (now " + tw + "%).", true); return; }
        const old = scopesOf(p), now = nowIso();
        const out = list.map((x) => { const o = old.find((y) => y.scope === x.scope) || {}; const changed = o.progress !== x.progress || o.weight !== x.weight; return Object.assign({ scope: x.scope, weight: x.weight, progress: x.progress, by: changed ? u.id : (o.by || u.id), at: changed ? now : (o.at || now) }, o.plan_start ? { plan_start: o.plan_start, plan_end: o.plan_end } : {}); }); // v58: keep the planned dates
        const v = { scopes: out, progress: overallProgress(out) }; const st = f.querySelector('select[name="status"]'); if (st) v.status = st.value;
        const b = f.querySelector("button[type=submit]"); b.disabled = true;
        try { await patch("projects", p.id, v, p.code + " progress " + v.progress + "% (" + out.map((x) => x.scope + " " + x.progress + "%").join(", ") + ")"); closeModal(); render(); toast("Progress saved: " + v.progress + "%"); }
        catch (err) { b.disabled = false; toast(err.message, true); }
      });
    };
    openModal("Progress · " + p.code, body(), wire);
  }

  // Opening a project goes to its own page with tabs
  function openProject(p) {
    if (p && p.removed_at) return toast(p.code + " was deleted after close-out on " + fmtDate(p.removed_at) + ". Package: " + (p.package_ref || "see the activity log"));
    if (p) go("projects/" + encodeURIComponent(p.id));
  }
  function openProjectModal(p) {
    const u = me();
    const canEdit = canManageProject(u, p.id);
    const acts = (canUpdateProgress(u, p) ? btn("Update progress", () => updateProgress(p), canEdit ? "" : "primary") : "") + (canUpdateProgress(u, p) && scopesOf(p).length ? btn("Planned dates", () => planDates(p)) : "")
      + (canEdit ? btn("Manage team", () => manageTeam(p), "primary") + btn("Project settings", () => projectSettings(p)) : btn("Org chart", () => openProjectOrg(p)));
    const li = (m) => `<li>${esc(staffName(m.staff_id))} · <small>${esc(m.role)}</small></li>`;
    const last = db.daily_reports.filter((d) => d.kind !== "Design" && d.project_id === p.id).sort((a, b) => String(b.report_date).localeCompare(String(a.report_date)))[0];
    const teamHtml = `<h4>Progress by scope</h4>${scopeTable(p)}<h4 class="ochead"><span>Project org chart</span>${btn("Full view and PDF", () => openProjectOrg(p))}</h4>${orgChartHtml(projectOrgData(p))}`
      + (last ? `<h4>Latest site report · ${fmtDate(last.report_date)} · ${esc(staffName(last.author_id))}</h4><p>${esc(last.work_done)}</p>${gallery(reportPhotos(last))}` : "");
    detail(p.code + " · " + p.name, [["Client", esc(p.client)], ["Location", esc(p.location)], ["Site pin", hasSitePin(p) ? `<a href="https://maps.google.com/?q=${p.lat},${p.lng}" target="_blank" rel="noopener">${Number(p.lat).toFixed(5)}, ${Number(p.lng).toFixed(5)}</a> · reports must be within ${SITE_RADIUS} m` : '<span class="tag order">Not set</span>'],
      ["Project Manager", esc(staffName(p.pm_id))], ["Status", badge(p.status)],
      ["Dates", fmtDate(p.start_date) + " to " + fmtDate(p.end_date)], ["Progress", bar(p.progress) + " " + esc(p.progress) + "%"],
      can(u, "cost", "view") ? ["Contract value", money(p.contract_value)] : null], acts, teamHtml);
    const pm = $("#modal .modal"); if (pm) pm.classList.add("wide");
  }

  // ---------- site location (GPS) ----------
  const SITE_RADIUS = 200; // metres: a site report must be sent within this distance of the site pin
  const hasSitePin = (p) => p && isFinite(parseFloat(p.lat)) && isFinite(parseFloat(p.lng)) && !(Number(p.lat) === 0 && Number(p.lng) === 0);
  function distanceM(a, b) {
    const R = 6371000, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
    return Math.round(2 * R * Math.asin(Math.sqrt(h)));
  }
  const fmtDist = (m) => m == null || m === "" ? "" : Number(m) >= 1000 ? (Number(m) / 1000).toFixed(1) + " km" : Math.round(Number(m)) + " m";
  // v42 (asked by Jack): a site report cannot be sent without the phone's location. This window explains how to turn it on.
  function locHelp(onRetry) {
    openModal("Turn on location", `<div class="lochelp"><p><b>Your location is off, so the report cannot be sent.</b> Turn on location for GID, then press Try again.</p>
      <h4>iPhone</h4><ol><li>Settings → Privacy &amp; Security → Location Services → turn it on.</li><li>Scroll down to Safari (or Chrome) → choose "While Using the App".</li></ol>
      <h4>Android</h4><ol><li>Turn Location on (pull down from the top of the screen).</li><li>In Chrome, tap the icon left of the web address → Permissions → Location → Allow.</li></ol>
      <p class="muted small">Then stand outside or near a window and wait for the green "On site" bar.</p></div>
      <div class="form-actions"><button class="btn" data-act="${act(modalBack)}">Close</button><button class="btn primary" data-act="${act(() => { modalBack(); if (onRetry) onRetry(); })}">Try again</button></div>`);
  }
  // Reads the phone's GPS. Resolves {lat,lng,acc} or {error}
  function getPosition() {
    return new Promise((res) => {
      if (!navigator.geolocation) return res({ error: "This browser cannot share its location." });
      navigator.geolocation.getCurrentPosition((pos) => res({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 0) }),
        (err) => res({ error: err.code === 1 ? "Location permission was refused. Allow location for this site in the browser settings." : err.code === 3 ? "The phone took too long to find its location. Go outside or near a window and try again." : "The phone could not find its location." }),
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    });
  }
  // Accepts "11.5564, 104.9282" or a Google Maps link
  function parseLatLng(text) {
    const t = String(text || "");
    const m = t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || t.match(/[?&](?:q|ll|query)=(-?\d+\.\d+)[, ]+(-?\d+\.\d+)/) || t.match(/(-?\d{1,2}\.\d{3,})\s*[, ]\s*(-?\d{2,3}\.\d{3,})/);
    if (!m) return null;
    const lat = parseFloat(m[1]), lng = parseFloat(m[2]);
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
  }
  function locationField(p) {
    const v = hasSitePin(p) ? Number(p.lat).toFixed(6) + ", " + Number(p.lng).toFixed(6) : "";
    return `<label class="field"><span>Site location (GPS pin) *</span><div class="locrow"><input name="site_loc" id="site_loc" required placeholder="11.556400, 104.928200 or a Google Maps link" value="${v}">
      <button type="button" class="btn" id="here">${svgI("map")} Use my location</button></div><small class="help">Stand on site and tap <b>Use my location</b>, or paste the pin from Google Maps. Site reports must be sent within ${SITE_RADIUS} m of this pin.</small><small class="help" id="locmsg"></small></label>`;
  }
  function wireLocation(m) {
    const b = m.querySelector("#here"); if (!b) return;
    b.addEventListener("click", async () => {
      b.disabled = true; b.textContent = "Finding location…"; const msg = m.querySelector("#locmsg");
      const g = await getPosition(); b.disabled = false; b.innerHTML = svgI("map") + " Use my location";
      if (g.error) { msg.textContent = g.error; msg.className = "help bad"; return; }
      m.querySelector("#site_loc").value = g.lat.toFixed(6) + ", " + g.lng.toFixed(6);
      msg.textContent = "Location found, accurate to about " + g.acc + " m."; msg.className = "help good";
    });
  }
  // v45 (asked by Jack, rule set 5 Dec): Project settings. The MD, QS, the System Admin and the project's PM can correct
  // the project details and the site location. Only the MD / System Admin change the PM (it moves control of the
  // project). The project code stays fixed because documents, requests and numbers already use it.
  const canEditProject = (u, p) => !!(u && p) && !p.removed_at && (canManageProject(u, p.id) || groupsOf(u).includes("QS"));
  const canChangePM = (u) => hasTag(u, "MD") || isSysAdmin(u);
  function projectSettings(p) {
    const u = me(); if (!canEditProject(u, p)) return toast("Only the MD, QS, the System Admin or the project's PM can change the project settings.", true);
    const pmF = canChangePM(u) ? [{ name: "pm_id", label: "Project Manager", type: "select", options: staffOptions(inGroup("PM")), value: p.pm_id, required: true }] : [];
    formModal("Project settings · " + p.code, [
      Object.assign(codeField(codeName(p.code)), { label: "Project code · short name" }),
      { name: "name", label: "Name", required: true, value: p.name || "" },
      { name: "client", label: "Client", value: p.client || "" },
      { name: "location", label: "City / province", value: p.location || "" }
    ].concat(pmF, [
      { name: "start_date", label: "Start", type: "date", value: p.start_date || "" }, { name: "end_date", label: "Finish", type: "date", value: p.end_date || "" },
      { name: "contract_value", label: "Contract value (USD)", type: "number", value: p.contract_value == null ? "" : p.contract_value }
    ]), async (v) => {
      if (!canEditProject(me(), p)) throw new Error("Only the MD, QS, the System Admin or the project's PM can change the project settings.");
      // v48: correct the project code; only the name part changes, the number stays (a code without a GID number gets the next one)
      const cn = codeName(v.code_name); delete v.code_name;
      if (!cn) throw new Error("Type a short name for the project code, for example ORCHID.");
      v.code = !codeNo(p.code) && cn === codeName(p.code) ? p.code : codeWith(cn, codeNo(p.code));  // an old-style code (e.g. DEMO-101) stays unless the short name is changed
      if (codeTaken(v.code, p.id)) throw new Error("Another project already has the code " + v.code + ".");
      const ll = parseLatLng(v.site_loc); if (!ll) throw new Error("Set the site location: tap Use my location on site, or paste the pin from Google Maps.");
      delete v.site_loc;
      if (!canChangePM(me())) delete v.pm_id;
      if (v.end_date && v.start_date && v.end_date < v.start_date) throw new Error("The finish date is before the start date.");
      v.contract_value = v.contract_value === "" ? null : Number(v.contract_value);
      const changes = Object.keys(v).filter((k) => String(v[k] == null ? "" : v[k]) !== String(p[k] == null ? "" : p[k]));
      const moved = hasSitePin(p) ? Math.round(distanceM({ lat: Number(p.lat), lng: Number(p.lng) }, ll)) : null;
      if (!hasSitePin(p) || moved > 0) changes.push("site location");
      if (!changes.length) { toast("Nothing changed"); return; }
      const label = { code: "code " + p.code + " → " + v.code, name: "name", client: "client", location: "city", pm_id: "PM", start_date: "start", end_date: "finish", contract_value: "contract value" };
      await patch("projects", p.id, Object.assign(v, ll), p.code + " project settings changed: " + changes.map((k) => label[k] || k).join(", "));
      toast(v.code !== p.code ? "Project code changed to " + v.code : "Project settings saved");
    }, "Save settings", { extraHtml: (canChangePM(u) ? "" : `<p class="muted small">Project Manager: <b>${esc(staffName(p.pm_id))}</b>. Only the MD or the System Admin can change the PM.</p>`)
      + codePreviewHtml(p) + locationField(p), onReady: (m) => { wireLocation(m); wireCodePreview(m, p); } });
  }
  function editSiteLocation(p) {
    openModal("Site location · " + p.code, `<form id="lform">${locationField(p)}<div class="form-actions"><button type="button" class="btn" data-act="${act(modalBack)}">Cancel</button><button class="btn primary" type="submit">Save location</button></div></form>`, (m) => {
      wireLocation(m);
      m.querySelector("#lform").addEventListener("submit", async (e) => {
        e.preventDefault(); if (!canManageProject(me(), p.id)) { toast(RULE_MSG.notPM, true); return; }
        const ll = parseLatLng(m.querySelector("#site_loc").value);
        if (!ll) return toast("Enter the location as 11.556400, 104.928200 or paste a Google Maps link.", true);
        await patch("projects", p.id, ll, p.code + " site location set"); closeModal(); render(); toast("Site location saved for " + p.code);
      });
    });
  }
  // v29: project codes are GID-<SHORT NAME>-<number>; the number runs across all projects (GID-ORCHID-001, GID-RIVER-002…).
  // The database checks it again when saving, so two projects never get the same number.
  const codeName = (x) => String(x || "").toUpperCase().replace(/^GID-/, "").replace(/-\d+$/, "").replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
  const nextProjNo = () => 1 + Math.max(0, ...db.projects.map((p) => { const m = /^GID-.+-(\d+)$/.exec(String(p.code || "")); return m ? Number(m[1]) : 0; }));
  const projectCode = (name) => "GID-" + codeName(name) + "-" + String(nextProjNo()).padStart(3, "0");
  const codeField = (val) => ({ name: "code_name", label: "Short name for the project code", required: true, value: val || "", help: "Letters and numbers, for example ORCHID. Spaces become a dash." });
  const codeNo = (code) => { const m = /^GID-.+-(\d+)$/.exec(String(code || "")); return m ? m[1] : null; };
  // the big preview box under the short name: what the code will look like
  const codePreviewHtml = (p) => `<div class="codeprev" id="codeprev"><small>${p ? "New project code" : "Project code"}</small><b class="cp-code">GID-NAME-001</b>
    <span class="cp-note">${p ? `<span>Now:</span> <s>${esc(p.code)}</s> · <span>${codeNo(p.code) ? "The number stays the same." : "A number is given automatically."}</span>` : "The number is given automatically, one after the other."}</span><span class="cp-err"></span></div>`;
  function codeFromForm(v) {
    const n = codeName(v.code_name); delete v.code_name;
    if (!n) throw new Error("Type a short name for the project code, for example ORCHID.");
    v.code = projectCode(n);
    if (codeTaken(v.code)) throw new Error("Another project already has the code " + v.code + ".");
    return v.code;
  }
  // keepNo: project settings keep the project's own number; a new project gets the next number
  const codeWith = (name, keepNo) => "GID-" + (codeName(name) || "NAME") + "-" + (keepNo || String(nextProjNo()).padStart(3, "0"));
  const codeTaken = (code, selfId) => db.projects.some((x) => x.id !== selfId && String(x.code || "").toUpperCase() === code.toUpperCase());
  function wireCodePreview(m, p) {
    const inp = m.querySelector('input[name="code_name"]'), box = m.querySelector("#codeprev"); if (!inp || !box) return;
    const field = inp.closest(".field"); if (field) field.after(box);
    const upd = () => {
      const keepOld = p && !codeNo(p.code) && codeName(inp.value) === codeName(p.code);
      const empty = !codeName(inp.value), code = keepOld ? p.code : codeWith(inp.value, p && codeNo(p.code)), same = p && code === p.code, taken = !empty && codeTaken(code, p && p.id);
      box.querySelector(".cp-code").textContent = code;
      box.classList.toggle("empty", empty); box.classList.toggle("bad", taken); box.classList.toggle("same", !!same);
      box.querySelector(".cp-err").textContent = taken ? "Another project already has this code." : same ? "No change." : "";
    };
    inp.addEventListener("input", upd); upd();
  }
  function newProject(u) {
    formModal("New project", [
      codeField(""), { name: "name", label: "Name", required: true },
      { name: "client", label: "Client" }, { name: "location", label: "City / province", value: "Phnom Penh" },
      { name: "pm_id", label: "Project Manager", type: "select", options: staffOptions(inGroup("PM")), required: true },
      { name: "start_date", label: "Start", type: "date", value: today() }, { name: "end_date", label: "Finish", type: "date" },
      { name: "contract_value", label: "Contract value (USD)", type: "number" }
    ], async (v) => {
      codeFromForm(v);
      const pick = pickedScopes(document.getElementById("mform")); if (!pick.length) throw new Error("Choose the project scope: Full scope, or one or more scopes.");
      const ll = parseLatLng(v.site_loc); if (!ll) throw new Error("Set the site location: tap Use my location on site, or paste the pin from Google Maps.");
      delete v.site_loc; delete v.scope;
      await save("projects", Object.assign(v, ll, { status: "Active", progress: 0, scopes: defaultShares(pick) }), "New project " + v.code);
    }, "Create project", { extraHtml: codePreviewHtml() + scopePicker([]) + '<p class="muted small">Each scope gets a usual share of the project to start with. The PM or QS can change the shares in Update progress.</p>' + locationField({}), onReady: (m) => { wireLocation(m); wireScopePicker(m); wireCodePreview(m); } });
  }

  // people who work on a project: its team plus the PM (everyone if the project has no team yet)
  function projectPeople(pid) {
    const p = byId("projects", pid), ids = db.project_members.filter((m) => m.project_id === pid).map((m) => m.staff_id);
    if (p && p.pm_id) ids.push(p.pm_id);
    const list = staffNow().filter((s) => ids.includes(s.id));
    return list.length ? list : staffNow();
  }
  function wireTeamSelect(m, field) {
    const ps = m.querySelector('select[name="project_id"]'), as = m.querySelector(`select[name="${field}"]`);
    if (!ps || !as) return;
    const fill = () => { const cur = as.value, team = projectPeople(ps.value);
      as.innerHTML = '<option value="">—</option>' + team.map((x) => `<option value="${esc(x.id)}"${x.id === cur ? " selected" : ""}>${esc(x.name + " · " + x.title)}</option>`).join("");
      if (!as.value && team.length) as.value = team[0].id;
      if (typeof translateNow === "function") translateNow(as); };
    ps.addEventListener("change", fill); fill();
  }
  // v71 (asked by Jack): Edit uses the same choices as New task: company projects, or "Other project (type the name)" with the typed
  // name kept and editable; the person list includes the design team; a designer's own task stays his own.
  function taskForm(u, t) {
    const isNew = !t; t = t || {};
    if (isNew) return newTask(u);
    const other = !t.project_id, opts = taskProjectOptions(u).slice();
    if (t.project_id && !opts.some((o) => (Array.isArray(o) ? o[0] : o) === t.project_id)) opts.unshift([t.project_id, projLabel(t.project_id)]);
    opts.push([OTHER_PROJECT, "Other project (type the name)"]);
    const own = selfTasksOnly(u);
    const people = (pid) => { const a = projectPeople(pid), b = taskPeople(pid); const all = a.concat(b.filter((x) => !a.includes(x))); const cur = byId("staff", t.assignee_id);
      if (cur && !all.includes(cur)) all.unshift(cur); return own ? [byId("staff", u.id)].filter(Boolean) : all; };
    formModal("Edit task", [
      { name: "project_id", label: "Project", type: "select", options: opts, required: true, value: other ? OTHER_PROJECT : t.project_id },
      { name: "project_name", label: "Project name", value: t.project_name || "", placeholder: "Example: DIMSUM EMPEROR" },
      { name: "title", label: "Task", required: true, value: t.title || "" },
      { name: "assignee_id", label: "Assign to", type: "select", options: staffOptions(people(t.project_id || "")), value: t.assignee_id || u.id, required: true },
      { name: "due_date", label: "Due", type: "date", value: t.due_date || today() }, { name: "priority", label: "Priority", type: "select", options: ["Normal", "High"], value: t.priority || "Normal" }
    ], async (v) => {
      const cur = byId("tasks", t.id) || t;
      if (!canEditTask(me(), cur)) throw new Error(RULE_MSG.notYours);
      const isOther = v.project_id === OTHER_PROJECT;
      if (!isOther && !opts.some((o) => (Array.isArray(o) ? o[0] : o) === v.project_id)) throw new Error("Choose a project from the list.");
      v.project_name = isOther ? String(v.project_name || "").trim() : "";
      if (isOther && !v.project_name) throw new Error("Type the project name.");
      if (isOther) v.project_id = "";
      if (own) v.assignee_id = u.id;
      if (v.assignee_id !== t.assignee_id && !people(v.project_id).some((x) => x.id === v.assignee_id)) throw new Error("Choose someone on this project's team.");
      await patch("tasks", t.id, v, "Task changed: " + v.title);
    }, "Save changes", { extraHtml: `<datalist id="task-presets-edit">${taskPresetList(isDesignStaff(t.assignee_id) ? "design" : "site").map((x) => `<option value="${esc(x)}">`).join("")}</datalist>`, onReady: (m) => {
      const ps = m.querySelector('[name="project_id"]'), pn = m.querySelector('[name="project_name"]'), box = pn && pn.closest(".field"), who = m.querySelector('[name="assignee_id"]');
      const ti = m.querySelector('[name="title"]'); if (ti) { ti.setAttribute("list", "task-presets-edit"); ti.setAttribute("autocomplete", "off"); }
      const fill = () => { const pid = ps.value === OTHER_PROJECT ? "" : ps.value, cur = who.value;
        who.innerHTML = people(pid).map((x) => `<option value="${esc(x.id)}"${x.id === cur ? " selected" : ""}>${esc(x.name + " · " + x.title)}</option>`).join("");
        if (own) who.disabled = true; if (typeof translateNow === "function") translateNow(who); };
      const show = () => { if (box) box.style.display = ps.value === OTHER_PROJECT ? "" : "none"; };
      ps.addEventListener("change", () => { show(); fill(); if (ps.value === OTHER_PROJECT && pn) pn.focus(); }); show(); fill();
    } });
  }
  const canEditTask = (u, t) => !!u && (t.created_by === u.id || isPMof(u, t.project_id) || isSysAdmin(u) || hasTag(u, "HEAD"));
  function openTask(t) {
    const u = me(); const acts = [];
    const mineOrPM = t.assignee_id === u.id || isPMof(u, t.project_id) || isSysAdmin(u);
    const canEdit = canEditTask(u, t);
    if (mineOrPM && t.status === "To do") acts.push(btn("Start", async () => { await patch("tasks", t.id, { status: "In progress" }, "Task started: " + t.title); closeModal(); render(); }, "primary"));
    if (mineOrPM && t.status !== "Done") acts.push(btn("Mark done", async () => { await patch("tasks", t.id, { status: "Done" }, "Task done: " + t.title); closeModal(); render(); }, "primary"));
    if (canEdit && t.status === "Done") acts.push(btn("Reopen", async () => { await patch("tasks", t.id, { status: "To do" }, "Task reopened: " + t.title); closeModal(); render(); }));
    if (canEdit) acts.push(btn("Edit", () => taskForm(u, t)));
    detail(t.title, [["Project", esc(taskProj(t))], ["Assigned to", esc(staffName(t.assignee_id))], ["Due", fmtDate(t.due_date)], ["Priority", esc(t.priority)], ["Status", badge(t.status)], t.created_by ? ["Created by", esc(staffName(t.created_by))] : null].filter(Boolean), acts.join(""));
  }

  // Common tasks to pick from (anyone can still type their own)
  const TASK_PRESETS = ["Site survey and measurement", "Prepare shop drawings", "Check and approve shop drawings", "Prepare BOQ / cost estimate", "Material submittal", "Order materials", "Check material delivery", "Setting out", "Formwork and rebar check before concrete", "Concrete pouring", "Brick / block work", "Plastering", "Ceiling works", "Floor tiling", "Painting", "Waterproofing", "Electrical rough-in", "Electrical cable pulling", "Lighting and power fit-out", "Plumbing rough-in", "Drainage works", "Air-conditioning installation", "Fire alarm / fire fighting installation", "ELV: CCTV, data and access control", "Testing and commissioning", "Inspection with client / consultant", "Snag list check and fix", "As-built drawings", "Handover documents", "Weekly progress report", "Site safety check", "Site cleaning"];
  // v29: default design tasks, by discipline (anyone can still type their own)
  const DESIGN_PRESETS = [
    ["Architecture", ["Site survey and existing measurement", "Concept design and layout options", "3D model and rendering", "Design development drawings", "Construction (working) drawings", "Building permit drawings", "Interior design drawings", "Facade and elevation details", "Door and window schedule", "Material and finishes schedule"]],
    ["Structure", ["Structural calculation", "Foundation and column layout", "Beam and slab drawings", "Rebar detailing and bar schedule", "Steel structure details"]],
    ["MEP", ["Electrical layout (lighting and power)", "Single-line diagram and load calculation", "Plumbing and drainage layout", "Air-conditioning and ventilation layout", "Fire protection layout"]],
    ["ELV", ["CCTV, data and telephone layout", "Access control and intercom layout", "Sound and public address layout"]],
    ["All design", ["Quantity take-off for BOQ", "Coordination drawings (clash check)", "Revise drawings after client comments", "Client presentation", "Review contractor shop drawings", "Design site inspection", "Issue drawings for construction", "As-built drawings"]]
  ];
  const DESIGN_FLAT = DESIGN_PRESETS.flatMap((g) => g[1]);
  const isDesignStaff = (sid) => { const x = byId("staff", sid); return !!x && groupsOf(x).includes("DESIGN"); };
  function taskPresetList(kind) {
    const u = me(), base = kind === "design" ? DESIGN_FLAT : TASK_PRESETS;
    const used = db.tasks.filter((t) => u && inScope(u, t.project_id) && (kind === "design") === isDesignStaff(t.assignee_id)).map((t) => String(t.title || "").trim()).filter(Boolean);
    return [...new Set(base.concat(used))];
  }
  // New tasks: several tasks at once, each with its own person (from the project team), due date and priority.
  // Saving creates one task each; every person gets the alert for their task automatically.
  // v38 (asked by Jack): tasks can go to the project team and to any designer (designers often are not listed on the project team)
  const taskPeople = (pid) => { const team = projectPeople(pid), ids = team.map((x) => x.id); return team.concat(staffNow().filter((x) => groupsOf(x).includes("DESIGN") && !ids.includes(x.id))); };
  // v39: a task's project: a project in the system, or a name typed by hand (project not in the system yet)
  const taskProj = (t) => (t.project_id ? projLabel(t.project_id) : "") || t.project_name || "";
  // v39 (asked by Jack): a designer (not the Head of Design) gives tasks only to himself
  const selfTasksOnly = (u) => isDesigner(u) && !hasTag(u, "HEAD") && !boss(u) && !groupsOf(u).includes("QS") && !isPMRole(u);
  const OTHER_PROJECT = "__other";
  // v40: designers work for every project, even when they are not listed on its team: they choose from all company projects
  const allActiveProjects = () => db.projects.filter((p) => !p.archived_on).map((p) => [p.id, p.code + " " + p.name]);
  const taskProjectOptions = (u) => { const own = projectOptions(u); return isDesigner(u) || !own.length ? allActiveProjects() : own; };
  function newTask(u, forWho) {
    const rowHtml = () => `<div class="mt-row"><input class="mt-title" list="task-presets" placeholder="Pick or type a task" aria-label="Task" autocomplete="off">
      <select class="mt-who" aria-label="Assign to"></select><input class="mt-due" type="date" value="${today()}" aria-label="Due">
      <select class="mt-pri" aria-label="Priority"><option>Normal</option><option>High</option></select><button type="button" class="btn small mt-rm" aria-label="Remove task">×</button></div>`;
    const extra = `<datalist id="task-presets">${taskPresetList("site").map((t) => `<option value="${esc(t)}">`).join("")}</datalist>
      <datalist id="task-presets-design">${taskPresetList("design").map((t) => `<option value="${esc(t)}">`).join("")}</datalist>
      <label class="field mt-pname" hidden><span>Project name *</span><input id="mt-pname" placeholder="Example: DIMSUM EMPEROR"></label>
      ${selfTasksOnly(u) ? '<p class="muted small">These tasks are for you. To give work to someone else, ask the Head of Design, a PM, QS or the MD.</p>' : ""}
      <div class="mt-head" aria-hidden="true"><span>Task</span><span>Assign to</span><span>Due</span><span>Priority</span><span></span></div>
      <div class="mt-rows">${rowHtml()}</div>
      <div class="mt-tools"><button type="button" class="btn small" id="mt-add">+ Add task</button><button type="button" class="btn small" id="mt-pick">Pick from list</button></div>
      <div class="mt-picks" hidden></div>
      <p class="muted small">Each person gets an alert for their task as soon as you save.</p>`;
    formModal("New tasks", [
      { name: "project_id", label: "Project", type: "select", options: taskProjectOptions(u).concat([[OTHER_PROJECT, "Other project (type the name)"]]), required: true, value: state.project }
    ], async (v) => {
      if (!canAssignTasks(u)) throw new Error("You can't give out tasks.");
      const m = document.getElementById("mform"), own = selfTasksOnly(u), pname = (m.querySelector("#mt-pname") || { value: "" }).value.trim();
      if (v.project_id === OTHER_PROJECT && !pname) throw new Error("Type the project name.");
      const team = own ? [u.id] : taskPeople(v.project_id === OTHER_PROJECT ? "" : v.project_id).map((x) => x.id);
      const rows = [...m.querySelectorAll(".mt-row")].map((r) => ({ title: r.querySelector(".mt-title").value.trim(), assignee_id: r.querySelector(".mt-who").value, due_date: r.querySelector(".mt-due").value, priority: r.querySelector(".mt-pri").value })).filter((r) => r.title);
      if (!rows.length) throw new Error("Add at least one task.");
      if (rows.some((r) => !r.assignee_id || !team.includes(r.assignee_id))) throw new Error("Choose who does each task.");
      if (rows.some((r) => !r.due_date)) throw new Error("Set a due date for every task.");
      const where = v.project_id === OTHER_PROJECT ? { project_id: "", project_name: pname } : { project_id: v.project_id, project_name: "" };
      for (const r of rows) await save("tasks", Object.assign({}, where, { status: "To do", created_by: u.id }, r), "New task: " + r.title);
      toast(rows.length === 1 ? "1 task assigned" : rows.length + " tasks assigned");
    }, "Save and assign", { extraHtml: extra, onReady: (m) => {
      m.querySelector(".modal").classList.add("wide");
      const ps = m.querySelector('select[name="project_id"]'), box = m.querySelector(".mt-rows"), picks = m.querySelector(".mt-picks");
      const pidNow = () => (ps.value === OTHER_PROJECT ? "" : ps.value);
      const fillWho = (sel) => { if (selfTasksOnly(u)) { sel.innerHTML = `<option value="${esc(u.id)}" selected>${esc(u.name + " · " + u.title)}</option>`; sel.disabled = true; return; }
        const cur = sel.value, team = projectPeople(pidNow()), des = taskPeople(pidNow()).filter((x) => !team.includes(x));
        const o = (x) => `<option value="${esc(x.id)}"${x.id === cur ? " selected" : ""}>${esc(x.name + " · " + x.title)}</option>`;
        sel.innerHTML = '<option value="">Choose…</option>' + (des.length ? `<optgroup label="Project team">${team.map(o).join("")}</optgroup><optgroup label="Design team">${des.map(o).join("")}</optgroup>` : team.map(o).join(""));
        if (typeof translateNow === "function") translateNow(sel); };
      const addRow = (title) => { box.insertAdjacentHTML("beforeend", rowHtml()); const r = box.lastElementChild; fillWho(r.querySelector(".mt-who")); if (title) r.querySelector(".mt-title").value = title; if (typeof translateNow === "function") translateNow(r); return r; };
      box.querySelectorAll(".mt-who").forEach(fillWho);
      if (forWho) { const w = box.querySelector(".mt-who"); if (w && [...w.options].some((o) => o.value === forWho)) { w.value = forWho; w.dispatchEvent(new Event("change", { bubbles: true })); } } // v62: Give a task from the designers' panel
      box.addEventListener("change", (e) => { const w = e.target.closest(".mt-who"); if (!w) return; w.closest(".mt-row").querySelector(".mt-title").setAttribute("list", isDesignStaff(w.value) ? "task-presets-design" : "task-presets"); });
      const pnBox = m.querySelector(".mt-pname"), showPn = () => { pnBox.hidden = ps.value !== OTHER_PROJECT; };
      ps.addEventListener("change", () => { showPn(); box.querySelectorAll(".mt-who").forEach(fillWho); }); showPn();
      box.addEventListener("click", (e) => { const b = e.target.closest(".mt-rm"); if (!b) return; e.preventDefault(); b.closest(".mt-row").remove(); if (!box.children.length) addRow(); });
      m.querySelector("#mt-add").addEventListener("click", (e) => { e.preventDefault(); addRow().querySelector(".mt-title").focus(); });
      m.querySelector("#mt-pick").addEventListener("click", (e) => { e.preventDefault();
        if (!picks.hidden) { picks.hidden = true; return; }
        const box1 = (t) => `<label class="chk"><input type="checkbox" value="${esc(t)}"> ${esc(t)}</label>`;
        const usedD = taskPresetList("design").filter((t) => !DESIGN_FLAT.includes(t)), usedS = taskPresetList("site").filter((t) => !TASK_PRESETS.includes(t));
        const designHtml = DESIGN_PRESETS.concat(usedD.length ? [["Used before", usedD]] : []).map((g) => `<div class="mt-grp">${esc(g[0])}</div>` + g[1].map(box1).join("")).join("");
        const siteHtml = `<div class="mt-grp">Site work</div>` + TASK_PRESETS.map(box1).join("") + (usedS.length ? `<div class="mt-grp">Used before</div>` + usedS.map(box1).join("") : "");
        const startDesign = isDesignStaff(state.user) || [...box.querySelectorAll(".mt-who")].some((w) => isDesignStaff(w.value));
        picks.innerHTML = `<div class="mt-kind" role="tablist"><button type="button" class="btn small${startDesign ? "" : " on"}" data-k="site">Site work</button><button type="button" class="btn small${startDesign ? " on" : ""}" data-k="design">Design</button></div>
          <input type="search" class="mt-q" placeholder="Search tasks" aria-label="Search tasks"><div class="mt-plist" data-k="site"${startDesign ? " hidden" : ""}>${siteHtml}</div><div class="mt-plist" data-k="design"${startDesign ? "" : " hidden"}>${designHtml}</div><button type="button" class="btn small primary" id="mt-addp">Add ticked tasks</button>`;
        picks.hidden = false; if (typeof translateNow === "function") translateNow(picks);
        picks.querySelectorAll(".mt-kind .btn").forEach((b) => b.addEventListener("click", (ev) => { ev.preventDefault();
          picks.querySelectorAll(".mt-kind .btn").forEach((x) => x.classList.toggle("on", x === b));
          picks.querySelectorAll(".mt-plist").forEach((l) => { l.hidden = l.dataset.k !== b.dataset.k; }); }));
        picks.querySelector(".mt-q").addEventListener("input", (ev) => { const q = ev.target.value.toLowerCase(); picks.querySelectorAll(".mt-plist label").forEach((l) => { l.hidden = q && !l.textContent.toLowerCase().includes(q); });
          picks.querySelectorAll(".mt-plist .mt-grp").forEach((h) => { let n = h.nextElementSibling, any = false; while (n && !n.classList.contains("mt-grp")) { if (!n.hidden) any = true; n = n.nextElementSibling; } h.hidden = !any; }); });
        picks.querySelector("#mt-addp").addEventListener("click", (ev) => { ev.preventDefault();
          const ticked = [...picks.querySelectorAll(".mt-plist input:checked")].map((c) => c.value); if (!ticked.length) { toast("Tick one or more tasks first", true); return; }
          [...box.querySelectorAll(".mt-row")].filter((r) => !r.querySelector(".mt-title").value.trim()).forEach((r) => r.remove());
          ticked.forEach((t) => addRow(t)); picks.hidden = true; });
      });
    } });
  }

  SCREENS.projects = (u) => {
    if (state.pid) { const pp = byId("projects", state.pid); if (pp && !pp.removed_at && inScope(u, pp.id)) return projectPage(u, pp); }
    // v44 (asked by Jack): archived projects are a third tab next to Projects and Tasks (was a button beside the search)
    const archN = archivedProjects(u).length;
    if (!archN && state.tab.projects === "archived") state.tab.projects = "projects";
    const T = tabs("projects", [["projects", "Projects"], ["tasks", "Tasks"]].concat(archN ? [["archived", "Archived (" + archN + ")"]] : []));
    if (T.cur === "projects" || T.cur === "archived") {
      const arch = T.cur === "archived";
      const rows = (arch ? archivedProjects(u) : myProjects(u)).filter((p) => matchSearch(p, ["code", "name", "client"]));
      const canArch = (p) => p.status === "Completed" && canManageProject(u, p.id);
      const archCol = { label: "", get: (p) => p.removed_at ? '<span class="muted small">Deleted after close-out</span>' : arch ? (canManageProject(u, p.id) ? `<span class="proj-arch">${btn("Restore", () => restoreProject(p), "small")}</span>` : "")
        : canArch(p) ? `<span class="proj-arch">${btn("Archive", () => archiveProject(p), "small")}</span>` : "" };
      const html = table([{ label: "Code", get: (p) => esc(p.code) }, { label: "Project", get: (p) => `<b>${esc(p.name)}</b><br><small>${esc(p.client)}</small>` },
          { label: "PM", get: (p) => esc(staffName(p.pm_id)) }, { label: "Progress", get: (p) => bar(p.progress) + `<small>${esc(p.progress)}%</small>` },
          { label: "Finish", get: (p) => fmtDate(p.end_date) }, { label: arch ? "Archived" : "Status", get: (p) => arch ? fmtDate(p.archived_on) + (p.removed_at ? `<br><small>Deleted ${fmtDate(p.removed_at)} · ${esc(p.package_ref || "")}</small>` : "") : badge(p.status) }, archCol], rows, openProject)
        .replace(/<tr ([^>]*)>(?=(?:(?!<\/tr>)[\s\S])*?proj-arch)/g, (m, a) => `<tr ${a.replace('class="click"', 'class="click swipe"')}>`);
      AFTER.push(swipeRows);
      return `<h1>Projects & Tasks</h1>${T.html}${toolbar(u, { project: false, buttons: !arch && canManageProject(u) ? btn("New project", () => newProject(u), "primary") : "" })}
        ${arch ? '<p class="muted small">Archived projects are hidden from every list. Nothing is deleted: open one to see its records, or restore it.</p>' : ""}${html}
        ${!arch && rows.some(canArch) ? '<p class="muted small only-phone">Swipe a completed project to the left to archive it.</p>' : ""}`;
    }
    const lv = level(u, "projects");
    let rows = db.tasks.filter((t) => t.assignee_id === u.id || t.created_by === u.id || inScope(u, t.project_id)).filter(byProjectFilter) // v40: your own tasks always show.filter((t) => matchSearch(t, ["title"]));
    if (!state.showAll && !(lv === "admin" || lv === "view")) rows = rows.filter((t) => t.assignee_id === u.id);
    rows.sort((a, b) => (a.status === "Done") - (b.status === "Done") || String(a.due_date).localeCompare(String(b.due_date)));
    const toggle = !(lv === "admin" || lv === "view") ? `<label class="chk"><input type="checkbox" data-change="showAll" ${state.showAll ? "checked" : ""}> Show the whole team</label>` : "";
    return `<h1>Projects & Tasks</h1>${T.html}${toolbar(u, { extra: toggle, buttons: canAssignTasks(u) ? btn("New task", () => newTask(u), "primary") : "" })}
      ${table([{ label: "Task", get: (t) => `<b>${esc(t.title)}</b>` }, { label: "Project", get: (t) => esc(taskProj(t)) }, { label: "Assigned to", get: (t) => esc(staffName(t.assignee_id)) },
        { label: "Due", get: (t) => fmtDate(t.due_date) + (t.status !== "Done" && t.due_date < today() ? ' <span class="late">late</span>' : "") }, { label: "Priority", get: (t) => esc(t.priority) }, { label: "Status", get: (t) => badge(t.status) }], rows, openTask)}`;
  };

  // v27: archive a completed project (hidden from the lists, never deleted) and restore it
  function archiveProject(p) {
    formModal("Archive project", [], async () => {
      const cur = byId("projects", p.id) || p;
      if (cur.status !== "Completed") throw new Error("Only completed projects can be archived. Set the status to Completed first.");
      if (!canManageProject(me(), p.id)) throw new Error("Only the project's PM, the MD or the System Admin can archive it.");
      await patch("projects", p.id, { archived_on: today(), archived_by: state.user }, "Archived: " + p.code + " " + p.name);
      toast("Project archived."); render();
    }, "Archive", { extraHtml: `<p><b>${esc(p.code)}</b> · ${esc(p.name)}</p><p class="muted">It disappears from the project lists, filters and dashboards. Nothing is deleted: you can find it under Projects → Archived and restore it at any time.</p>` });
  }
  async function restoreProject(p) {
    if (!canManageProject(me(), p.id)) return toast("Only the project's PM, the MD or the System Admin can restore it.", true);
    if (p.removed_at) return toast("This project was deleted after close-out. Only the restore file in its package can bring it back.", true);
    await patch("projects", p.id, { archived_on: null, archived_by: null }, "Restored: " + p.code + " " + p.name);
    toast("Project restored."); render();
  }
  // Phone: swipe a row to the left to show its button, to the right to hide it
  function swipeRows() {
    document.querySelectorAll("table.list tr.swipe").forEach((tr) => {
      if (tr.dataset.sw) return; tr.dataset.sw = "1"; let x0 = null, y0 = null;
      tr.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
      tr.addEventListener("touchend", (e) => {
        if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
        if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx)) return;
        if (dx < 0) { document.querySelectorAll("tr.swipe.swiped").forEach((o) => o.classList.remove("swiped")); tr.classList.add("swiped"); tr.dataset.justSwiped = "1"; setTimeout(() => delete tr.dataset.justSwiped, 400); }
        else tr.classList.remove("swiped");
      });
      // a swipe is not a tap: do not open the project
      tr.addEventListener("click", (e) => { if (tr.dataset.justSwiped && !e.target.closest(".proj-arch")) { e.stopPropagation(); e.preventDefault(); } }, true);
    });
  }

  // ---------- DAILY REPORTS (site engineers and designers) ----------
  const isDesigner = (u) => groupsOf(u).includes("DESIGN");
  const isSiteEng = (u) => groupsOf(u).includes("SITE") && !hasTag(u, "SITEMGR");

  // ================= v55 report medals (approved by Jack) =================
  // A working day counts when the person reported on time:
  //   site team: a Morning report sent before 09:00 and an End of day report sent the same day;
  //   design team: My daily work (with at least one project update) sent by 18:00, on Saturday by 12:00.
  // Sundays, public holidays and approved leave are skipped (they never break a streak). A missed working day starts the count again.
  // Medal = level of the current streak: Bronze 6 working days (1 week), Gold 26 (1 month), Crown 78 (3 months). Medals won are kept in medal_awards.
  const MEDAL_TIERS = (GID.MEDAL_TIERS || [["crown", 78], ["gold", 26], ["bronze", 6]]);
  const MEDAL_NAME = { bronze: "Bronze", gold: "Gold", crown: "Crown" };
  const MEDAL_PERIOD = { bronze: "1 week", gold: "1 month", crown: "3 months" };
  // v61 (asked by Jack): the design team (designers, architects) has no report streak or medal; only site staff. Set DESIGN_MEDALS to bring it back.
  const DESIGN_MEDALS = false;
  const medalTeam = (s) => !s || s.left_on ? "" : isDesigner(s) ? (DESIGN_MEDALS || (Store.mode === "local" && window.GID_DESIGN_MEDALS === true) ? "design" : "") : groupsOf(s).includes("SITE") ? "site" : "";
  const medalTier = (n) => { const t = MEDAL_TIERS.find(([, d]) => n >= d); return t ? t[0] : ""; };
  const dowOf = (iso) => dOf(iso).getDay();
  const medalStart = () => (Store.mode === "local" && window.GID_MEDAL_START) || GID.MEDAL_START; // tests and the demo can start earlier
  let MEDAL_MEMO = { key: "", map: new Map() };
  function medalLeaveDays(sid) {
    const out = new Set(), hol = new Set((db.holidays || []).map((h) => String(h.date).slice(0, 10)));
    db.requests.filter((r) => r.requester_id === sid && r.type === "Leave" && r.status === "Approved" && r.needed_by).forEach((r) => {
      let d = String(r.needed_by).slice(0, 10), left = Math.max(1, Math.ceil(Number(r.leave_days) || 1)), guard = 0;
      while (left > 0 && guard++ < 120) { if (dowOf(d) !== 0 && !hol.has(d)) { out.add(d); left--; } d = isoAdd(d, 1); }
    });
    return out;
  }
  // per day: "y" on time, "x" missed, "o" day off (Sunday, holiday, leave), "t" today not yet done, "-" before the start
  function medalDayOk(team, reps, day) {
    const sameDay = (d) => !d.submitted_at || dateInPP(d.submitted_at) === day;
    if (team === "design") {
      const end = dowOf(day) === 6 ? "12:00" : "18:00";
      return reps.some((d) => d.kind === "Design" && d.report_date === day && sameDay(d) && (!d.submitted_at || timeOf(d.submitted_at) <= end)
        && (d.entries || []).some((e) => e.ref_type !== "other"));
    }
    const mine = reps.filter((d) => d.kind !== "Design" && d.report_date === day && sameDay(d));
    return mine.some((d) => d.session === "Morning" && !d.late && (!d.submitted_at || timeOf(d.submitted_at) < "09:00")) && mine.some((d) => d.session === "End of day");
  }
  function medalInfo(s) {
    const team = medalTeam(s); if (!team) return null;
    const t = today(), mStart = medalStart(), key = t + "|" + mStart + "|" + db.daily_reports.length + "|" + db.requests.length + "|" + (db.holidays || []).length + "|" + (db.medal_awards || []).length + "|" + db.daily_reports.reduce((a, d) => a + (d.edited_at ? 1 : 0), 0);
    if (MEDAL_MEMO.key !== key) MEDAL_MEMO = { key, map: new Map() };
    if (MEDAL_MEMO.map.has(s.id)) return MEDAL_MEMO.map.get(s.id);
    const start = String(mStart || t).slice(0, 10), hol = new Set((db.holidays || []).map((h) => String(h.date).slice(0, 10))), leave = medalLeaveDays(s.id);
    const reps = db.daily_reports.filter((d) => d.author_id === s.id && !d._pending && d.report_date >= start);
    const days = {}; let cur = 0, curStart = "", best = 0;
    for (let d = start, g = 0; d <= t && g < 1200; d = isoAdd(d, 1), g++) {
      if (dowOf(d) === 0 || hol.has(d) || leave.has(d)) { days[d] = "o"; continue; }
      const ok = medalDayOk(team, reps, d);
      if (ok) { if (!cur) curStart = d; cur++; best = Math.max(best, cur); days[d] = "y"; }
      else if (d === t) days[d] = "t";
      else { cur = 0; curStart = ""; days[d] = "x"; }
    }
    const tier = medalTier(cur), nx = MEDAL_TIERS.slice().reverse().find(([, n]) => n > cur);
    const won = { bronze: 0, gold: 0, crown: 0 }; (db.medal_awards || []).filter((a) => a.staff_id === s.id).forEach((a) => { if (won[a.tier] != null) won[a.tier]++; });
    const info = { team, cur, best, start: curStart, tier, days, won, next: nx ? { tier: nx[0], at: nx[1], left: nx[1] - cur } : null };
    MEDAL_MEMO.map.set(s.id, info); return info;
  }
  const MEDAL_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
 <linearGradient id="gidm-bz" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3b58a"/><stop offset=".5" stop-color="#c47a45"/><stop offset="1" stop-color="#8d4f25"/></linearGradient>
 <linearGradient id="gidm-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1a8"/><stop offset=".45" stop-color="#f5c542"/><stop offset="1" stop-color="#b8860b"/></linearGradient>
 <symbol id="gidm-bronze" viewBox="0 0 64 64"><path d="M20 2h10l6 18-10 4z" fill="#2f8a4f"/><path d="M44 2H34l-6 18 10 4z" fill="#246b3d"/><circle cx="32" cy="40" r="20" fill="url(#gidm-bz)" stroke="#7a4320" stroke-width="2"/><circle cx="32" cy="40" r="14.5" fill="none" stroke="#fde0c8" stroke-opacity=".7" stroke-width="1.5"/><path d="M32 31l2.6 5.4 5.9.8-4.3 4.1 1 5.8L32 44.4l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z" fill="#fde0c8"/></symbol>
 <symbol id="gidm-gold" viewBox="0 0 64 64"><path d="M20 2h10l6 18-10 4z" fill="#d64541"/><path d="M44 2H34l-6 18 10 4z" fill="#8a2523"/><circle cx="32" cy="40" r="21" fill="url(#gidm-gd)" stroke="#9a7208" stroke-width="2"/><path d="M19 42c0-7 4-12 9-14M45 42c0-7-4-12-9-14" fill="none" stroke="#fff6c9" stroke-width="2" stroke-linecap="round"/><path d="M32 30l3 6.2 6.8 1-4.9 4.8 1.2 6.8L32 45.6l-6.1 3.2 1.2-6.8-4.9-4.8 6.8-1z" fill="#fff"/></symbol>
 <symbol id="gidm-crown" viewBox="0 0 64 64"><path d="M6 22l13 11 13-21 13 21 13-11-6 30H12z" fill="url(#gidm-gd)" stroke="#9a7208" stroke-width="2" stroke-linejoin="round"/><rect x="12" y="48" width="40" height="8" rx="3" fill="url(#gidm-gd)" stroke="#9a7208" stroke-width="2"/><circle cx="32" cy="38" r="4.5" fill="#d64541" stroke="#fff" stroke-width="1.5"/><circle cx="19" cy="42" r="3" fill="#2f8a4f" stroke="#fff" stroke-width="1.2"/><circle cx="45" cy="42" r="3" fill="#3b6fd6" stroke="#fff" stroke-width="1.2"/><circle cx="6" cy="22" r="3.2" fill="#fff1a8" stroke="#9a7208" stroke-width="1.5"/><circle cx="32" cy="11" r="3.2" fill="#fff1a8" stroke="#9a7208" stroke-width="1.5"/><circle cx="58" cy="22" r="3.2" fill="#fff1a8" stroke="#9a7208" stroke-width="1.5"/></symbol>
</defs></svg>`;
  const medalSvg = (tier, cls) => `<svg class="${cls || ""}" aria-hidden="true" focusable="false"><use href="#gidm-${tier}"/></svg>`;
  // v55 role badge (approved by Jack): the GID logo after the name of the MD, Project Managers and QS, with a light that passes over it.
  // Gold for the MD and anyone with the GOLD tag (set by the System Admin in Edit staff → Special roles); green for the others.
  const ROLE_LABEL = { md: "Managing Director", pm: "Project Manager", qs: "Quantity Surveyor" };
  // v61 (asked by Jack): the GID logo role badge is switched off for everyone (names, staff card, top-right photo, org chart). Kept here to turn back on.
  const ROLE_BADGE_ON = false;
  function roleBadgeOf(s) {
    if (!ROLE_BADGE_ON || !s || s.left_on) return null;
    const role = hasTag(s, "MD") ? "md" : groupsOf(s).includes("PM") || hasTag(s, "PM") ? "pm" : groupsOf(s).includes("QS") ? "qs" : "";
    const gold = hasTag(s, "MD") || hasTag(s, "GOLD");
    if (!role && !gold) return null;
    return { tone: gold ? "gold" : "green", label: role ? ROLE_LABEL[role] : s.title || "GID" };
  }
  const roleBadge = (s) => { const r = roleBadgeOf(s); return r ? `<span class="rb rb-${r.tone}" title="${esc(r.label)} · GID" aria-hidden="true"><img src="img/logo-mark.png" alt=""></span>` : ""; };
  const roleBadgePill = (s) => { const r = roleBadgeOf(s); return r ? `<span class="rbl">${roleBadge(s)}<span>${esc(r.label.toUpperCase())}</span></span>` : ""; };
  // the person's photo with the medal of their current streak (nothing for people without a streak)
  function avatarM(s, cls) {
    const i = s && medalInfo(s), t = i && i.tier;
    if (!t) return avatar(s, cls);
    return `<span class="mw mw-${t}" title="${esc(MEDAL_NAME[t] + " medal · " + i.cur + " days on time")}">${avatar(s, cls)}${t === "crown" ? medalSvg("crown", "mw-cr") : medalSvg(t, "mw-md")}</span>`;
  }
  // third card next to the staff badge: the report streak
  function streakCard(s) {
    const i = medalInfo(s); if (!i) return "";
    const R = 80, L = 2 * Math.PI * R, goal = i.next ? i.next.at : 78, pct = Math.min(1, i.cur / goal);
    const mon = isoAdd(today(), -((dowOf(today()) + 6) % 7)), wk = [0, 1, 2, 3, 4, 5, 6].map((k) => isoAdd(mon, k));
    const DN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const cell = (d) => { const v = d > today() ? "f" : i.days[d] || "-"; return `<i class="${v}">${v === "y" ? "✓" : v === "t" ? "•" : v === "x" ? "✕" : "–"}</i>`; };
    const rule = i.team === "design" ? "Design · by 18:00" : "Site · before 09:00";
    return `<div class="sk-h"><span>REPORT STREAK</span><small>${esc(rule)}</small></div>
      <div class="sk-ring"><svg class="r" viewBox="0 0 176 176" aria-hidden="true"><defs><linearGradient id="skg-${esc(s.id)}" x1="0" x2="1"><stop offset="0" stop-color="#fff1a8"/><stop offset="1" stop-color="#d99a12"/></linearGradient></defs>
        <circle cx="88" cy="88" r="${R}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="9"/>
        ${i.cur ? `<circle cx="88" cy="88" r="${R}" fill="none" stroke="url(#skg-${esc(s.id)})" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(L * pct).toFixed(1)} ${L.toFixed(1)}"/>` : ""}</svg>
        <div class="c"><div>${i.tier ? medalSvg(i.tier) : '<span class="sk-fire">🔥</span>'}<b>${i.cur}</b><small>DAYS IN A ROW</small></div></div></div>
      <div class="sk-next">${esc(i.next ? `Next: ${MEDAL_NAME[i.next.tier]} in ${i.next.left} working days` : "Crown: the highest medal. Keep it going!")}</div>
      <div class="sk-wk">${wk.map((d, k) => `<div><span>${DN[k]}</span>${cell(d)}</div>`).join("")}</div>
      <div class="sk-tiers">${MEDAL_TIERS.slice().reverse().map(([t]) => `<div class="${i.won[t] || i.tier === t ? "on" : "off"}">${medalSvg(t)}<span>${esc(MEDAL_NAME[t])} ×${i.won[t]}</span><em>${esc(MEDAL_PERIOD[t])}</em></div>`).join("")}</div>
      <div class="sk-best"><span>Best streak</span><b>${i.best} days</b></div>`;
  }
  // The winner's own app gives the medal once (the id stops a second one) and tells everyone; then the pop-up shows on the winner's screen.
  let MEDAL_BUSY = false;
  async function medalCheck() {
    const u = me(); if (MEDAL_BUSY || !u) return;
    const i = medalInfo(u); if (!i) return;
    MEDAL_BUSY = true;
    try {
      if (i.tier && i.start) {
        const id = "md-" + u.id + "-" + i.tier + "-" + i.start;
        if (!byId("medal_awards", id)) {
          let row = null;
          try { row = await Store.insert("medal_awards", { id, staff_id: u.id, tier: i.tier, streak_start: i.start, days: i.cur, awarded_on: today() }); }
          catch (e) { row = null; } // already given by another device: no second message
          if (row) {
            MEDAL_MEMO.key = "";
            const nm = u.name, km = I18N_KM_NAME(u), at = nowIso(), T = MEDAL_NAME[i.tier], TK = { bronze: "មេដាយសំរិទ្ធ", gold: "មេដាយមាស", crown: "មកុដ" }[i.tier];
            const PK = { bronze: "១ សប្តាហ៍", gold: "១ ខែ", crown: "៣ ខែ" }[i.tier], kmNum = (n) => String(n).replace(/\d/g, (c) => "០១២៣៤៥៦៧៨៩"[c]);
            const m = { kind: "info", title: (i.tier === "crown" ? "👑 " : "🏅 ") + T + " medal: " + nm, title_km: (i.tier === "crown" ? "👑 " : "🏅 ") + TK + ": " + km,
              body: "Congratulations " + nm + " (" + u.title + "): daily report on time for " + MEDAL_PERIOD[i.tier] + " in a row (" + i.cur + " working days)." + (i.next ? " Next: " + MEDAL_NAME[i.next.tier] + "." : " The top medal!"),
              body_km: "សូមអបអរសាទរ " + km + " ដែលបានផ្ញើរបាយការណ៍ប្រចាំថ្ងៃទាន់ពេល " + PK + " ជាប់ៗគ្នា (" + kmNum(i.cur) + " ថ្ងៃធ្វើការ)។" };
            await insertNotes(staffNow().map((s) => Object.assign(noteRow(s.id, u.id, "medal_awards", id, m, at), { module: "people" })));
            Store.insert("audit_log", { at: nowIso(), actor_id: u.id, action: "Created", tbl: "medal_awards", record_id: id, summary: T + " medal: " + i.cur + " working days on time" }).catch(() => {});
          }
        }
      }
      const show = (db.medal_awards || []).filter((a) => a.staff_id === u.id && !a.seen_at).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
      if (show && !document.querySelector(".lx")) medalPopup(u, show);
    } finally { MEDAL_BUSY = false; }
  }
  const I18N_KM_NAME = (s) => s.name_km || (GID.STAFF_NAME_KM && GID.STAFF_NAME_KM[s.id]) || s.name;
  function medalPopup(u, a) {
    const i = medalInfo(u) || { cur: a.days, next: null }, tier = a.tier, days = Math.max(Number(a.days) || 0, a.tier === i.tier ? i.cur : 0);
    const nx = MEDAL_TIERS.slice().reverse().find(([, n]) => n > days), pct = nx ? Math.round(days * 100 / nx[1]) : 100;
    const o = document.createElement("div"); o.className = "lx k-" + tier; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", MEDAL_NAME[tier] + " medal");
    let sp = ""; for (let k = 0; k < 44; k++) sp += `<i class="lx-sp" style="--a:${(k * 360 / 44 + Math.random() * 6).toFixed(1)}deg;--h:${(30 + Math.random() * 60).toFixed(0)}px;--t:${(140 + Math.random() * 170).toFixed(0)}px;--d:${(0.6 + Math.random() * 0.12).toFixed(2)}s"></i>`;
    let du = ""; for (let k = 0; k < 26; k++) du += `<i class="lx-du" style="left:${(Math.random() * 100).toFixed(1)}%;--s:${(2 + Math.random() * 3).toFixed(1)}px;--u:${(4 + Math.random() * 4).toFixed(1)}s;--d:${(1 + Math.random() * 3).toFixed(1)}s;--x:${(Math.random() * 60 - 30).toFixed(0)}px"></i>`;
    o.innerHTML = `<div class="lx-beams"></div><div class="lx-halo"></div>${du}<div class="lx-flash"></div><div class="lx-wave"></div><div class="lx-wave w2"></div>${sp}
      <div class="lx-top">${esc(u.name)} · NEW MEDAL</div>
      <div class="lx-med"><div class="tilt">${medalSvg(tier)}</div></div>
      <div class="lx-word">${esc(MEDAL_NAME[tier].toUpperCase())}</div><div class="lx-sub">${esc(MEDAL_PERIOD[tier].toUpperCase())} ON TIME</div>
      <div class="lx-cnt"><b style="--to:${days}"></b><span>working days on time in a row</span></div>
      <div class="lx-bot"><div class="lx-next">${nx ? `Next: ${esc(MEDAL_NAME[nx[0]])} at ${esc(MEDAL_PERIOD[nx[0]])} · ${nx[1] - days} working days to go` : "The highest medal. Keep the streak alive."}<div class="bar"><i style="--p:${pct}%"></i></div></div>
      <button type="button" class="lx-btn">CONTINUE</button></div>`;
    o.classList.add("shake"); document.body.appendChild(o);
    if (typeof translateNow === "function") translateNow(o);
    const btnEl = o.querySelector(".lx-btn"); setTimeout(() => { try { btnEl.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 1800);
    btnEl.addEventListener("click", async () => {
      o.classList.add("lx-out"); setTimeout(() => o.remove(), 380);
      try { await Store.update("medal_awards", a.id, { seen_at: nowIso() }); } catch (e) { a.seen_at = nowIso(); }
      render();
    });
  }
  // Who is expected to report today: each site engineer for each project they are on, and each designer (not the senior architects)
  function siteExpected(u) {
    const seen = new Set();
    return db.project_members.filter((m) => { const s = byId("staff", m.staff_id), k = m.project_id + "|" + m.staff_id; if (!s || !isSiteEng(s) || !inScope(u, m.project_id) || seen.has(k)) return false; seen.add(k); return true; })
      .map((m) => { const rs = db.daily_reports.filter((d) => d.kind !== "Design" && d.author_id === m.staff_id && d.project_id === m.project_id && d.report_date === today());
        return { m, rs, done: rs.find((d) => d.session === "End of day") || rs[0] }; });
  }
  function designExpected() {
    // v64 (asked by Jack): the Head of Design is in the panel too
    return inGroup("DESIGN").map((s) => ({ s, done: db.daily_reports.find((d) => d.kind === "Design" && d.author_id === s.id && d.report_date === today()) }));
  }
  function newDaily(u) { if (isDesigner(u)) return newDesignDaily(u); return newSiteDaily(u); }
  // ----- Site reports: Morning, End of day (5 PM) and Overtime -----
  const SESSIONS = ["Morning", "End of day", "Overtime"];
  const defaultSession = () => { const h = new Date().getHours(); return h < 12 ? "Morning" : h < 18 ? "End of day" : "Overtime"; };
  const TRADES = ["GID site staff", "Drywall and ceiling (sub.)", "Electrical (sub.)", "Plumbing (sub.)", "HVAC (sub.)", "Fire alarm (sub.)", "ELV (sub.)", "Painting (sub.)", "Civil (sub.)", "General labour"];
  const nowHM = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  // Morning reports sent at or after this time (Phnom Penh time) are counted as late
  const LATE_AT = "09:00";
  // v70 (asked by Jack): the overtime report can be sent only from 18:30 (Phnom Penh time)
  const OT_FROM = "18:30";
  const otOpen = () => timeOf(window.GID_TEST_NOW || nowIso()) >= OT_FROM;
  function lateInfo(iso, session) {
    if (session !== "Morning") return { late: false, late_minutes: 0 };
    const t = timeOf(iso), [h, m] = t.split(":").map(Number), [lh, lm] = LATE_AT.split(":").map(Number);
    const mins = h * 60 + m - (lh * 60 + lm);
    return { late: mins >= 0, late_minutes: mins >= 0 ? mins : 0 };
  }
  // Decide the location status of a report from the GPS reading and the project's site pin
  function locCheck(pos, p) {
    if (!hasSitePin(p)) return { loc_status: "No site pin", distance_m: null };
    if (!pos || pos.error) return { loc_status: "No location", distance_m: null };
    const d = distanceM(pos, { lat: Number(p.lat), lng: Number(p.lng) });
    const slack = Math.min(Number(pos.acc) || 0, 100); // allow for GPS accuracy, up to 100 m
    return { loc_status: d - slack <= SITE_RADIUS ? "On site" : "Away from site", distance_m: d };
  }
  function locChip(r) {
    if (!r || !r.loc_status) return "";
    const cls = r.loc_status === "On site" ? "ok" : r.loc_status === "No site pin" ? "muted-tag" : "bad";
    return `<span class="tag ${cls}" title="${esc(r.loc_note || "")}">${svgI("map")}${esc(r.loc_status)}${r.distance_m != null && r.distance_m !== "" ? " · " + fmtDist(r.distance_m) : ""}</span>`;
  }
  const lateChip = (r) => r && r.late ? `<span class="tag bad">${svgI("clock")}Late ${esc(timeOf(r.submitted_at))}${r.late_minutes ? " · " + r.late_minutes + " min" : ""}</span>` : "";
  const sentChip = (r) => r && r.submitted_at ? `<span class="tag">${svgI("clock")}Sent ${esc(timeOf(r.submitted_at))}</span>` : "";
  // v33: editRec = a report already sent (or waiting to send) by this person: everything can be changed except the
  // location, project, date, session and the time it was sent (the database keeps those too).
  function newSiteDaily(u, preset, editRec) {
    // v57 (asked by Jack): like the design report, a site report can be for any company project, not only the ones you are assigned to
    const own = editRec ? (editRec.project_id ? [[editRec.project_id, projLabel(editRec.project_id)]] : []) : projectOptions(u);
    const others = editRec ? [] : allActiveProjects().filter(([id]) => !own.some(([o]) => o === id));
    const projects = own.concat(others);
    if (!projects.length && !editRec) projects.push([OTHER_PROJECT, "Other project"]); // no company project yet: only a typed name
    if (editRec) preset = { project_id: editRec.project_id || OTHER_PROJECT, project_name: editRec.project_name || "", session: editRec.session || "End of day", weather: editRec.weather || "Sunny", manpower: editRec.manpower != null ? String(editRec.manpower) : "",
      work_done: editRec.work_done || "", issues: editRec.issues || "", plan: editRec.plan || "", safety_note: editRec.safety_note || "", ot_start: editRec.ot_start || "17:30", ot_end: editRec.ot_end || "",
      trades: (editRec.trades || []).length ? editRec.trades.map((t) => ({ trade: t.trade, workers: String(t.workers) })) : [{ trade: "GID site staff", workers: "" }],
      photos: reportPhotos(editRec).slice(), captions: (editRec.captions || []).slice(), times: [], loc_note: editRec.loc_note || "" };
    const f = Object.assign({ project_id: state.project || projects[0][0], project_name: "", report_date: today(), session: defaultSession(), weather: "Sunny", manpower: "", work_done: "", issues: "", plan: "", safety_note: "",
      ot_start: "17:30", ot_end: "", trades: [{ trade: "GID site staff", workers: "" }], photos: [], captions: [], times: [], loc_note: "" }, preset || {});
    f.report_date = editRec ? editRec.report_date : today(); // a site report is always for today: the date cannot be changed
    f.tg = editRec ? false : tgPref(u);
    let pos = null, locBusy = !editRec;
    const findPos = async () => { locBusy = true; repaintLoc(); pos = await getPosition(); locBusy = false; repaintLoc(); };
    const locNow = () => locCheck(pos, byId("projects", f.project_id));
    const locBanner = () => {
      if (editRec) return `<div class="locbar ${editRec.loc_status === "On site" ? "ok" : "muted"}">${svgI("map")}<span><b>Location when sent: ${esc(editRec.loc_status || "not recorded")}${editRec.distance_m != null && editRec.distance_m !== "" ? " · " + fmtDist(editRec.distance_m) : ""}</b><small>Sent ${esc(timeOf(editRec.submitted_at || editRec.created_at))}. The location, project, date and session cannot be changed.</small></span></div>`;
      if (locBusy) return `<div class="locbar wait">${svgI("map")}<span><b>Checking your location…</b><small>Allow location when the phone asks. Reports must be sent within ${SITE_RADIUS} m of the site.</small></span></div>`;
      const c = locNow();
      if (c.loc_status === "On site") return `<div class="locbar ok">${svgI("map")}<span><b>On site · ${fmtDist(c.distance_m)} from the site pin</b><small>Location accurate to about ${pos.acc} m</small></span></div>`;
      if (c.loc_status === "No site pin" && f.project_id === OTHER_PROJECT) return `<div class="locbar muted">${svgI("map")}<span><b>Other project: no site pin</b><small>Your location is still recorded with the report.</small></span></div>`;
      if (c.loc_status === "No site pin") return `<div class="locbar muted">${svgI("map")}<span><b>This project has no site pin yet</b><small>The PM sets it in Projects → Site location. Your location is still recorded.</small></span></div>`;
      if (c.loc_status === "No location") return `<div class="locbar bad">${svgI("map")}<span><b>Location is off: turn it on to send</b><small>${esc((pos && pos.error) || "Location not available.")} Site reports need your location.</small></span><button type="button" class="btn small" id="sd-relock">Try again</button></div>
        <button type="button" class="btn small" id="sd-lochelp">How to turn on location</button>`;
      const msg = c.loc_status === "Away from site" ? `You are ${fmtDist(c.distance_m)} from the site pin (limit ${SITE_RADIUS} m).` : (pos && pos.error) || "Location not available.";
      return `<div class="locbar bad">${svgI("map")}<span><b>${c.loc_status === "Away from site" ? "Away from site" : "Location not found"}</b><small>${esc(msg)} You can still send, but you must give a reason and the PM will be told.</small></span><button type="button" class="btn small" id="sd-relock">Try again</button></div>
        <label class="field"><span>Reason *</span><input data-f="loc_note" value="${esc(f.loc_note)}" placeholder="Example: writing the report at the office after the site visit"></label>`;
    };
    const repaintLoc = () => { const el = $("#sd-loc"); if (el) { el.innerHTML = locBanner(); wireLoc(); } };
    const wireLoc = () => { const r = $("#sd-relock"); if (r) r.onclick = findPos; const h = $("#sd-lochelp"); if (h) h.onclick = () => locHelp(findPos); const n = $('#sd-loc [data-f="loc_note"]'); if (n) n.addEventListener("input", () => { f.loc_note = n.value; }); };
    const val = (k) => esc(f[k] == null ? "" : f[k]);
    const sess = () => f.session;
    const body = () => {
      const s = sess(), tradeTotal = sum(f.trades, (t) => Number(t.workers) || 0);
      const workLabel = s === "Morning" ? "Workers arrived" : s === "Overtime" ? "Workers on overtime" : "Workers on site";
      return `<div class="sessions" role="group" aria-label="Session">${SESSIONS.filter((x) => !editRec || x === s).map((x) => `<button type="button" class="${x === s ? "on" : ""}" ${editRec ? "disabled" : `data-sess="${x}"`}><b>${x}</b><small>${x === "Morning" ? "start of work" : x === "End of day" ? "5 PM report" : otOpen() ? "after overtime" : "from " + OT_FROM}</small></button>`).join("")}</div>
        <div class="row2"><label class="field"><span>Project *</span><select data-f="project_id" ${editRec ? "disabled" : ""}>${(() => { const o = (list) => list.map(([v, l]) => `<option value="${v}" ${v === f.project_id ? "selected" : ""}>${esc(l)}</option>`).join("");
          return (others.length && own.length ? `<optgroup label="My projects">${o(own)}</optgroup><optgroup label="Other company projects">${o(others)}</optgroup>` : o(projects))
            + (editRec ? (editRec.project_id ? "" : `<option value="${OTHER_PROJECT}" selected>${esc(editRec.project_name || "Other project")}</option>`) : `<option value="${OTHER_PROJECT}" ${f.project_id === OTHER_PROJECT ? "selected" : ""}>Other project (type the name)</option>`); })()}</select>
          <input class="sd-pn" data-f="project_name" value="${val("project_name")}" placeholder="Type the project name" ${f.project_id === OTHER_PROJECT && !editRec ? "" : "hidden"} aria-label="Project name"></label>
          <label class="field"><span>Date</span><input type="date" value="${val("report_date")}" readonly title="Site reports are always for today"><small>Today. The send time is recorded by the system.</small></label></div>
        <div id="sd-loc">${locBanner()}</div>
        ${s === "Overtime" ? `<div class="row2"><label class="field"><span>Overtime start *</span><input type="time" data-f="ot_start" value="${val("ot_start")}"></label><label class="field"><span>Overtime end *</span><input type="time" data-f="ot_end" value="${val("ot_end")}"></label></div>` : ""}
        <label class="field"><span>Weather</span><select data-f="weather">${["Sunny", "Cloudy", "Rain (morning)", "Rain (afternoon)", "Rain (all day)"].map((w) => `<option ${w === f.weather ? "selected" : ""}>${w}</option>`).join("")}</select></label>
        <div class="field"><span>Workers by trade</span><div class="trades">${f.trades.map((t, i) => `<div class="trade"><input list="trade-list" placeholder="Trade or company" data-t="${i}" data-tk="trade" value="${esc(t.trade)}"><input type="number" min="0" placeholder="0" data-t="${i}" data-tk="workers" value="${esc(t.workers)}"><button type="button" class="x" data-trm="${i}" aria-label="Remove">×</button></div>`).join("")}</div>
          <datalist id="trade-list">${TRADES.map((t) => `<option value="${esc(t)}">`).join("")}</datalist><button type="button" class="btn small" id="sd-addt">+ Add trade</button></div>
        <label class="field"><span>${workLabel} *</span><input type="number" min="0" data-f="manpower" value="${f.manpower !== "" ? val("manpower") : tradeTotal || ""}" placeholder="${tradeTotal || ""}"><small id="sd-tt">${tradeTotal ? "Total from trades: " + tradeTotal : "Fills in from the trades above, or type the total."}</small></label>
        ${s === "Morning" ? `<label class="field"><span>Plan for today *</span><textarea rows="3" data-f="plan">${val("plan")}</textarea></label>
          <label class="field"><span>Safety briefing</span><textarea rows="2" data-f="safety_note" placeholder="Toolbox talk topic and attendance">${val("safety_note")}</textarea></label>
          <label class="field"><span>Notes</span><textarea rows="2" data-f="work_done">${val("work_done")}</textarea></label>`
        : `<label class="field"><span>Work done ${s === "Overtime" ? "during overtime" : "today"} *</span><textarea rows="4" data-f="work_done" placeholder="One line per item">${val("work_done")}</textarea></label>
          <label class="field"><span>${s === "Overtime" ? "Reason for overtime *" : "Site issues and delays"}</span><textarea rows="2" data-f="${s === "Overtime" ? "plan" : "issues"}">${val(s === "Overtime" ? "plan" : "issues")}</textarea></label>
          ${s === "End of day" ? `<label class="field"><span>Plan for tomorrow</span><textarea rows="2" data-f="plan">${val("plan")}</textarea></label>` : ""}`}
        <div class="field"><span>Photos ${s === "Morning" ? "(optional)" : "*"}</span><input type="file" accept="image/*" multiple id="sd-ph">
          <div class="capgrid">${f.photos.map((p, i) => `<div class="cap"><span class="ph"><img src="${p}" alt="Photo ${i + 1}"><button type="button" class="rm" data-prm="${i}" aria-label="Remove photo">×</button></span><input data-cap="${i}" placeholder="Caption for photo ${i + 1}" value="${esc(f.captions[i] || "")}"></div>`).join("")}</div>
          <small>Add as many photos as you need, then write a short caption under each one. Captions go into the PDF report.</small></div>
        ${offlineNow() ? '<div class="offline"><span class="sigdot"></span><span><b>No internet on site</b>You can still fill in and save this report. It will send by itself when the signal comes back. The time and place are recorded now.</span></div>' : ""}
        <div class="form-actions"><button type="button" class="btn" data-act="${act(modalBack)}">Cancel</button>${canTg(u) ? `<label class="chk sd-tg"><input type="checkbox" id="sd-tg" ${f.tg ? "checked" : ""}> ${editRec ? "Send the updated report to my Telegram" : "Send a copy to my Telegram (to forward to the client group)"}</label>` : ""}${editRec ? "" : '<button type="button" class="btn" id="sd-copy">Copy last report</button>'}<button type="button" class="btn primary" id="sd-go">${editRec ? "Save changes" : offlineNow() ? "Save · send when online" : "Send " + s.toLowerCase() + " report"}</button></div>`;
    };
    const paint = () => {
      const m = $("#modal .modal-body"); m.innerHTML = body();
      m.querySelectorAll("[data-sess]").forEach((b) => b.onclick = () => { f.session = b.dataset.sess; paint(); });
      m.querySelectorAll("[data-f]").forEach((el) => el.addEventListener("input", () => { f[el.dataset.f] = el.value; if (el.dataset.f === "project_id") repaintLoc(); }));
      m.querySelectorAll('select[data-f="project_id"]').forEach((el) => el.addEventListener("change", () => { f.project_id = el.value; const pn = m.querySelector(".sd-pn"); if (pn) { pn.hidden = el.value !== OTHER_PROJECT; if (!pn.hidden) pn.focus(); } repaintLoc(); }));
      wireLoc();
      m.querySelectorAll("[data-t]").forEach((el) => el.addEventListener("input", () => { f.trades[el.dataset.t][el.dataset.tk] = el.value; const t = sum(f.trades, (x) => Number(x.workers) || 0); if (f.manpower === "") { const w = m.querySelector('[data-f="manpower"]'); w.placeholder = t || ""; w.value = t || ""; } $("#sd-tt", m).textContent = t ? "Total from trades: " + t : ""; }));
      m.querySelectorAll("[data-trm]").forEach((b) => b.onclick = () => { f.trades.splice(Number(b.dataset.trm), 1); paint(); });
      $("#sd-addt", m).onclick = () => { f.trades.push({ trade: "", workers: "" }); paint(); };
      m.querySelectorAll("[data-cap]").forEach((el) => el.addEventListener("input", () => { f.captions[el.dataset.cap] = el.value; }));
      m.querySelectorAll("[data-prm]").forEach((b) => b.onclick = () => { const i = Number(b.dataset.prm); f.photos.splice(i, 1); f.captions.splice(i, 1); f.times.splice(i, 1); paint(); });
      $("#sd-ph", m).onchange = async (e) => { for (const file of e.target.files) { try { f.photos.push(await compressImage(file)); f.captions.push(""); f.times.push(nowHM()); } catch (x) { toast("Could not read a photo", true); } } paint(); };
      if ($("#sd-copy", m)) $("#sd-copy", m).onclick = () => {
        const last = db.daily_reports.filter((d) => d.kind !== "Design" && d.author_id === u.id && d.project_id === f.project_id).sort((a, b) => String(b.submitted_at || b.report_date).localeCompare(String(a.submitted_at || a.report_date)));
        const exact = last.find((d) => (d.session || "End of day") === f.session), same = exact || last[0];
        if (!same) { toast("No earlier report on this project to copy.", true); return; }
        f.weather = same.weather || f.weather; f.trades = (same.trades || []).map((t) => ({ trade: t.trade, workers: String(t.workers) })); if (!f.trades.length) f.trades = [{ trade: "", workers: "" }];
        f.manpower = same.manpower != null ? String(same.manpower) : "";
        // only copy the written parts from a report of the same kind (morning plan must not become an overtime reason)
        if (exact) { f.plan = exact.plan || ""; f.safety_note = exact.safety_note || ""; f.work_done = f.session === "Morning" ? "" : (exact.work_done || ""); }
        paint(); toast("Copied from " + fmtDate(same.report_date) + ". Check and change what is different today.");
      };
      // v33: take every value from the screen at the moment Send is pressed (never only from typing events), so what
      // the person sees is exactly what is sent, even after Copy last report or with a phone keyboard that does not report each change.
      if ($("#sd-tg", m)) $("#sd-tg", m).onchange = (ev) => { f.tg = ev.target.checked; if (!editRec) try { localStorage.setItem(tgPrefKey(u), f.tg ? "1" : "0"); } catch (x) { /* ignore */ } };
      const readScreen = () => {
        m.querySelectorAll("[data-f]").forEach((el) => { if (!el.readOnly && !el.disabled) f[el.dataset.f] = el.value; });
        m.querySelectorAll("[data-cap]").forEach((el) => { f.captions[el.dataset.cap] = el.value; });
        m.querySelectorAll("[data-t]").forEach((el) => { if (f.trades[el.dataset.t]) f.trades[el.dataset.t][el.dataset.tk] = el.value; });
      };
      const lock = (on) => m.querySelectorAll("input, textarea, select, button").forEach((el) => { if (on) { el.dataset.wasDis = el.disabled ? "1" : ""; el.disabled = true; } else el.disabled = el.dataset.wasDis === "1"; });
      $("#sd-go", m).onclick = async (e) => {
        readScreen();
        if (editRec) return saveEdit(e);
        const s = sess(), trades = f.trades.filter((t) => t.trade && Number(t.workers) > 0).map((t) => ({ trade: t.trade, workers: Number(t.workers) }));
        const workers = f.manpower !== "" ? Number(f.manpower) : sum(trades, (t) => t.workers);
        const need = (ok, msg) => { if (!ok) throw new Error(msg); };
        try {
          need(s !== "Overtime" || otOpen(), "The overtime report opens at " + OT_FROM + ". Send it after " + OT_FROM + ".");
          const isOther = f.project_id === OTHER_PROJECT, pid = isOther ? "" : f.project_id, pname = isOther ? String(f.project_name || "").trim() : "";
          need((pid || pname) && f.report_date, isOther ? "Type the project name." : "Choose the project and date.");
          const plabel = pid ? projLabel(pid) : pname;
          need(workers > 0 || s === "Overtime" && workers >= 0 && trades.length, "Enter the number of workers.");
          if (s === "Morning") need(f.plan.trim(), "Write the plan for today.");
          else { need(f.work_done.trim(), "Write the work done."); need(f.photos.length, "Add at least one photo."); }
          if (s === "Overtime") { need(f.ot_start && f.ot_end, "Enter the overtime start and end time."); need(f.plan.trim(), "Write the reason for overtime."); }
          const dup = db.daily_reports.find((d) => d.kind !== "Design" && d.author_id === u.id && (d.project_id || "") === pid && (pid || String(d.project_name || "").trim().toLowerCase() === pname.toLowerCase()) && d.report_date === f.report_date && (d.session || "End of day") === s);
          need(!dup, dup && dup._pending ? "Your " + s.toLowerCase() + " report is waiting to send. Open it in Daily report and press Edit report to change it." : "You already sent the " + s.toLowerCase() + " report for this project and date. Open it and press Edit report to change it.");
          need(!locBusy, "Still checking your location. Wait a moment.");
          const lc = locNow();
          if (lc.loc_status === "No location") { locHelp(findPos); return; }
          if (lc.loc_status === "Away from site") need(String(f.loc_note || "").trim(), "Give the reason why the report is not sent from site.");
          lock(true); e.target.textContent = "Sending…";
          const sentAt = nowIso(), li = lateInfo(sentAt, s);
          const caps = f.photos.map((_, i) => (f.captions[i] || "").trim() || (f.times[i] ? "Photo taken " + f.times[i] : ""));
          const base = { kind: "Site", session: s, project_id: pid, project_name: pname, report_date: f.report_date, author_id: u.id, weather: f.weather, manpower: workers, trades,
            work_done: f.work_done.trim(), issues: s === "End of day" ? f.issues.trim() : "", plan: f.plan.trim(), safety_note: f.safety_note.trim(), ot_start: s === "Overtime" ? f.ot_start : "", ot_end: s === "Overtime" ? f.ot_end : "",
            captions: caps, photo: "", entries: [], status: "Submitted", reviewed_by: "", submitted_at: sentAt,
            lat: pos && !pos.error ? pos.lat : null, lng: pos && !pos.error ? pos.lng : null, loc_acc: pos && !pos.error ? pos.acc : null, distance_m: lc.distance_m, loc_status: lc.loc_status,
            loc_note: lc.loc_status === "On site" ? "" : String(f.loc_note || "").trim(), late: li.late, late_minutes: li.late_minutes };
          const summ = plabel + " " + s.toLowerCase() + " report " + f.report_date + (li.late ? " · LATE, sent " + timeOf(sentAt) : "") + (lc.loc_status === "Away from site" ? " · away from site " + fmtDist(lc.distance_m) : "");
          const goOffline = (done) => { const r = queueOffline("daily_reports", base, (done || f.photos).slice(), summ); const ob = outbox(); ob[ob.length - 1].label = s + " report " + plabel; ob[ob.length - 1].tg = !!(f.tg && canTg(u)); setOutbox(ob);
            try { localStorage.removeItem("gid-draft-" + u.id); } catch (x) { /* ignore */ }
            render(); closeAllModals(); toast("No internet. The report is saved on this phone and will send by itself.", false); };
          if (offlineNow()) { goOffline(); return; }
          let photos;
          try { photos = await storeFiles(f.photos, "site", (i, n) => { e.target.textContent = "Uploading photo " + i + " of " + n + "…"; }); }
          catch (netE) { if (isNetErr(netE)) { goOffline(netE.partial); return; } throw netE; }
          e.target.textContent = "Sending…";
          let rec;
          try { rec = await save("daily_reports", { kind: "Site", session: s, project_id: pid, project_name: pname, report_date: f.report_date, author_id: u.id, weather: f.weather, manpower: workers, trades,
            work_done: f.work_done.trim(), issues: s === "End of day" ? f.issues.trim() : "", plan: f.plan.trim(), safety_note: f.safety_note.trim(), ot_start: s === "Overtime" ? f.ot_start : "", ot_end: s === "Overtime" ? f.ot_end : "",
            photos, captions: f.photos.map((_, i) => (f.captions[i] || "").trim() || (f.times[i] ? "Photo taken " + f.times[i] : "")), photo: "", entries: [], status: "Submitted", reviewed_by: "", submitted_at: sentAt,
            lat: pos && !pos.error ? pos.lat : null, lng: pos && !pos.error ? pos.lng : null, loc_acc: pos && !pos.error ? pos.acc : null, distance_m: lc.distance_m, loc_status: lc.loc_status,
            loc_note: lc.loc_status === "On site" ? "" : String(f.loc_note || "").trim(),
            // With the shared database the server sets the send time and the late flag, so a wrong phone clock cannot change them
            late: Store.mode === "supabase" ? null : li.late, late_minutes: Store.mode === "supabase" ? -1 : li.late_minutes },
            (r) => plabel + " " + s.toLowerCase() + " report " + r.report_date + (r.late ? " · LATE, sent " + timeOf(r.submitted_at) : "") + (lc.loc_status === "Away from site" ? " · away from site " + fmtDist(lc.distance_m) : lc.loc_status === "No location" ? " · no location" : ""));
          } catch (netE) { if (isNetErr(netE)) { goOffline(photos); return; } throw netE; }
          try { localStorage.removeItem("gid-draft-" + u.id); } catch (x) { /* ignore */ }
          if (f.tg && canTg(u)) reportToTelegram(rec.id); // v34: a copy to his own Telegram, in the background
          render(); dropModal(); // the sent form is finished: Report sent takes its place
          openModal("Report sent", `<div class="sent"><div class="tick">✓</div><p><b>${esc(repLabel(rec))} · ${esc(s)} report</b><br>${photos.length} photo${photos.length === 1 ? "" : "s"} · sent ${esc(timeOf(rec.submitted_at || sentAt))}</p>
            <p class="quick" style="justify-content:center">${locChip(rec)}${lateChip(rec)}</p>${rec.late ? `<p class="muted small">Morning reports are due before ${LATE_AT}. Your PM and the MD have been told.</p>` : ""}
            <p class="muted">Download the photo report as a PDF to share with the client or the office.</p>
            <div class="quick" style="justify-content:center">${btn("PDF in English", () => reportPdf(rec, "en"), "primary")}${btn("PDF ជាភាសាខ្មែរ", () => reportPdf(rec, "km"), "primary")}${btn("Close", closeAllModals)}</div></div>`);
        } catch (err) { toast(err.message, true); lock(false); e.target.textContent = "Send " + s.toLowerCase() + " report"; }
      };
      // v33: save the changes to a report already sent (or still waiting to send on this phone)
      const saveEdit = async (e) => {
        const s = sess(), trades = f.trades.filter((t) => t.trade && Number(t.workers) > 0).map((t) => ({ trade: t.trade, workers: Number(t.workers) }));
        const workers = f.manpower !== "" ? Number(f.manpower) : sum(trades, (t) => t.workers);
        const need = (ok, msg) => { if (!ok) throw new Error(msg); };
        try {
          need(workers > 0 || s === "Overtime" && workers >= 0 && trades.length, "Enter the number of workers.");
          if (s === "Morning") need(String(f.plan).trim(), "Write the plan for today.");
          else { need(String(f.work_done).trim(), "Write the work done."); need(f.photos.length, "Add at least one photo."); }
          if (s === "Overtime") { need(f.ot_start && f.ot_end, "Enter the overtime start and end time."); need(String(f.plan).trim(), "Write the reason for overtime."); }
          lock(true); e.target.textContent = "Saving…";
          const caps = f.photos.map((_, i) => String(f.captions[i] || "").trim() || (f.times[i] ? "Photo taken " + f.times[i] : ""));
          const wasReviewed = editRec.status === "Reviewed" && editRec.author_id === u.id;
          const fields = { weather: f.weather, manpower: workers, trades, work_done: String(f.work_done).trim(), issues: s === "End of day" ? String(f.issues).trim() : "", plan: String(f.plan).trim(),
            safety_note: String(f.safety_note).trim(), ot_start: s === "Overtime" ? f.ot_start : "", ot_end: s === "Overtime" ? f.ot_end : "", captions: caps, edited_at: nowIso(), edited_by: u.id };
          if (wasReviewed && editRec.author_id === u.id) Object.assign(fields, { status: "Submitted", reviewed_by: "" }); // the reviewer looks again at the new version
          if (editRec._pending) {
            const l = outbox(), it = l.find((x) => x.row && x.row.id === editRec.id);
            if (it) { Object.assign(it.row, fields); it.photos = f.photos.slice(); setOutbox(l); }
            Object.assign(editRec, fields, { photos: f.photos.slice() });
            render(); dropModal(); toast("Changes saved. The report will send by itself when the signal is back.");
            return;
          }
          let photos;
          try { photos = await storeFiles(f.photos, "site", (i, n) => { e.target.textContent = "Uploading photo " + i + " of " + n + "…"; }); }
          catch (netE) { throw new Error(isNetErr(netE) ? "No internet. Your changes are still on the screen: try again when the signal is back." : netE.message); }
          await patch("daily_reports", editRec.id, Object.assign(fields, { photos }), "Edited " + projLabel(editRec.project_id) + " " + s.toLowerCase() + " report " + editRec.report_date + (wasReviewed ? " · edited after review" : ""));
          render(); dropModal(); toast("Report updated.");
          if (f.tg && canTg(u)) reportToTelegram(editRec.id);
        } catch (err) { toast(err.message, true); lock(false); e.target.textContent = "Save changes"; }
      };
    };
    openModal(editRec ? "Edit site report" : "Site daily report", "", paint);
    if (!editRec) findPos();
  }

  // v53 (asked by Jack): designer daily report in the design team's Telegram form: one block per project
  // (project, stage, done today = discipline + item + floor + % + rev, next / pending, issue), then tomorrow's plan.
  // A designer may work on several projects: a block is made for each project with his open drawings or tasks.
  // Hours stay as a small box on each item (for the Head of Design), never in Telegram. Discipline: list or own text.
  const DD_DISC = ["ARC", "ID", "FUR", "STR", "MEP", "ELV", "LS"];
  const DD_STAGE = ["Concept", "SD", "DD", "CD", "Tender", "IFC", "As-built"];
  const DISC_OF = { architecture: "ARC", architectural: "ARC", interior: "ID", furniture: "FUR", structure: "STR", structural: "STR", mep: "MEP", elv: "ELV", landscape: "LS" };
  const discOf = (d) => { const t = String(d || "").trim(); if (!t) return ""; const k = t.toLowerCase(); return DISC_OF[k] || (DD_DISC.includes(t.toUpperCase()) ? t.toUpperCase() : t.length <= 5 ? t.toUpperCase() : ""); };
  // v53: stage, next / pending, issue per project and tomorrow's plan, on the report page
  function designMetaHtml(d) {
    const meta = Array.isArray(d.design_meta) ? d.design_meta : [];
    if (!meta.length && !d.plan) return "";
    const lines = (t) => String(t || "").split("\n").map((l) => l.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);
    return `<div class="ddm">${meta.map((m) => `<div class="ddm-p"><b>🏗️ ${esc((byId("projects", m.project_id) || {}).name || projLabel(m.project_id) || m.project_name || "")}</b>${m.stage ? ` <span class="gcp">${esc(m.stage)}</span>` : ""}
      ${lines(m.next).length ? `<div><small>⏳ <span>Next / Pending</span></small><ul>${lines(m.next).map((l) => `<li>${esc(l)}</li>`).join("")}</ul></div>` : ""}
      <div><small>⚠️ <span>Issue / Need decision</span></small><ul>${(lines(m.issue).length ? lines(m.issue) : ["None"]).map((l) => `<li>${esc(l)}</li>`).join("")}</ul></div></div>`).join("")}
      ${lines(d.plan).length ? `<div class="ddm-p"><b>📌 <span>Tomorrow plan</span></b><ul>${lines(d.plan).map((l) => `<li>${esc(l)}</li>`).join("")}</ul></div>` : ""}</div>`;
  }
  function newDesignDaily(u) {
    if (db.daily_reports.some((d) => d.kind === "Design" && d.author_id === u.id && d.report_date === today())) { toast("You already sent today's report.", true); return; }
    const docs = db.documents.filter((d) => d.owner_id === u.id && ["Draft", "In review", "Approved"].includes(d.status));
    const tasks = db.tasks.filter((t) => t.assignee_id === u.id && t.status !== "Done");
    const keyOf = (pid, pname) => (pid ? "id:" + pid : pname ? "name:" + String(pname).trim().toLowerCase() : "");
    // the last stage this designer gave each project
    const lastStage = {};
    db.daily_reports.filter((d) => d.kind === "Design" && d.author_id === u.id && Array.isArray(d.design_meta)).sort((a, b) => String(a.report_date).localeCompare(String(b.report_date)))
      .forEach((d) => d.design_meta.forEach((m) => { const k = keyOf(m.project_id, m.project_name); if (k && m.stage) lastStage[k] = m.stage; }));
    const blocks = new Map(); // key -> { pid, pname, rows }
    const addRow = (pid, pname, r) => { const k = keyOf(pid, pname) || "none"; if (!blocks.has(k)) blocks.set(k, { pid: pid || "", pname: pname || "", rows: [] }); blocks.get(k).rows.push(r); };
    docs.forEach((d) => addRow(d.project_id, "", { ref_type: "doc", ref_id: d.id, disc: discOf(d.discipline), label: d.title || d.doc_no, area: "", rev: d.revision != null && d.revision !== "" ? "Rev." + d.revision : "", cur: Number(d.progress) || 0 }));
    tasks.forEach((t) => addRow(t.project_id, t.project_name || "", { ref_type: "task", ref_id: t.id, disc: "", label: t.title, area: "", rev: "", cur: t.status === "In progress" ? 50 : 0 }));
    const projOpts = taskProjectOptions(u);
    const projSelect = (pid, pname) => `<select class="ddp-name" aria-label="Project"><option value="">Project…</option>${projOpts.map((o) => `<option value="${esc(o[0])}" ${o[0] === pid ? "selected" : ""}>${esc(o[1])}</option>`).join("")}<option value="${OTHER_PROJECT}" ${!pid && pname ? "selected" : ""}>Other project (type the name)</option></select>
      <input class="ddp-pn" placeholder="Project name" aria-label="Project name" value="${esc(pname || "")}" ${!pid && pname ? "" : "hidden"}>`;
    // v54: phone-friendly item card (iPhone and Android): real lists instead of typing suggestions, labels on every box
    const discSel = (v) => { const own = v && !DD_DISC.includes(v);
      return `<select class="ddi-d" aria-label="Discipline">${DD_DISC.map((x) => `<option ${x === v ? "selected" : ""}>${x}</option>`).join("")}<option value="" ${!v ? "selected" : ""}>–</option><option value="__own" ${own ? "selected" : ""}>Other…</option></select>
        <input class="ddi-dc" value="${own ? esc(v) : ""}" placeholder="Type" aria-label="Other discipline" ${own ? "" : "hidden"}>`; };
    const rowHtml = (r) => { const p = r ? r.cur : 0;
      return `<div class="ddi" data-rt="${r ? r.ref_type : "own"}" data-ri="${r ? esc(r.ref_id) : ""}" data-cur="${r ? r.cur : ""}">
        <div class="ddi-top"><textarea class="ddi-t" rows="1" placeholder="What did you work on?" aria-label="Item">${esc(r ? r.label : "")}</textarea>
          <button type="button" class="ddi-x" aria-label="Remove item">×</button></div>
        <div class="ddi-grid">
          <label class="ddi-f"><span>Discipline</span><span class="ddi-dw">${discSel(r ? r.disc : "")}</span></label>
          <label class="ddi-f"><span>Floor</span><input class="ddi-a" value="${esc(r ? r.area : "")}" placeholder="GF" aria-label="Floor or area"></label>
          <label class="ddi-f"><span>Rev</span><input class="ddi-r" value="${esc(r ? r.rev : "")}" placeholder="Rev.1" aria-label="Revision"></label>
          <label class="ddi-f ddi-pf"><span>Progress</span><span class="ddi-pw"><input type="range" class="ddi-pr" min="0" max="100" step="5" value="${p}" aria-label="Progress"><input type="number" inputmode="numeric" class="ddi-pv" min="0" max="100" step="5" value="${p}" aria-label="Progress %"><b>%</b></span></label>
          <label class="ddi-f ddi-hf"><span>Hours</span><input type="number" inputmode="decimal" class="ddi-hv" min="0" max="16" step="0.5" aria-label="Hours"></label>
        </div></div>`; };
    const stageHtml = (v) => { const own = v && !DD_STAGE.includes(v);
      return `<div class="ddp-st"><span>Stage</span><div class="ddp-chips">${DD_STAGE.map((x) => `<button type="button" class="chip-b ${x === v ? "on" : ""}" data-stage="${x}">${x}</button>`).join("")}<button type="button" class="chip-b ${own ? "on" : ""}" data-stage="__own">Other…</button></div>
        <input class="ddp-stc" value="${own ? esc(v) : ""}" placeholder="Type the stage" aria-label="Other stage" ${own ? "" : "hidden"}><input type="hidden" class="ddp-stv" value="${esc(v || "")}"></div>`; };
    const blockHtml = (b) => `<section class="ddp">
        <div class="ddp-h"><span class="ddp-ic" aria-hidden="true">🏗️</span><div class="ddp-pick">${projSelect(b.pid, b.pname)}</div></div>
        ${stageHtml(lastStage[keyOf(b.pid, b.pname)] || "")}
        <div class="ddp-sec"><b>✅ Done today</b><div class="ddp-items">${(b.rows.length ? b.rows : [null]).map(rowHtml).join("")}</div><button type="button" class="btn small ddp-add">+ Add item</button></div>
        <div class="ddp-sec"><b>⏳ Next / Pending</b><textarea class="ddp-next" rows="2" placeholder="One per line"></textarea></div>
        <div class="ddp-sec"><b>⚠️ Issue / Need decision</b><textarea class="ddp-issue" rows="2" placeholder="None"></textarea></div>
        <button type="button" class="ddp-x">Remove this project</button></section>`;
    const list = [...blocks.values()];
    const body = `<div class="ddh"><div>📐 <b>DESIGN DAILY REPORT</b></div><div>📅 <span>Date</span>: ${esc(fmtDate(today()))}</div><div>👤 <span>Name</span>: ${esc(u.name)}</div></div>
      <p class="muted small dd-hint">Change the % of what you worked on today. Items you do not touch are left out.</p>
      <div id="dd-blocks">${(list.length ? list : [{ pid: "", pname: "", rows: [] }]).map(blockHtml).join("")}</div>
      <button type="button" class="btn small dd-addp" id="dd-addp">+ Add project</button>
      <div class="ddp-sec dd-tom"><b>📌 Tomorrow plan</b><textarea id="dd-plan" rows="2" placeholder="One per line"></textarea></div>
      <div class="ddp-sec"><b>🗒️ Other work</b><div class="dd-other"><label class="ddi-f"><span>What</span><input id="dd-other" placeholder="Meetings, site visit, office"></label><label class="ddi-f"><span>Hours</span><input type="number" inputmode="decimal" min="0" max="16" step="0.5" id="dd-oh" aria-label="Hours"></label></div></div>
      <label class="field"><span>Screenshots or photos</span><input type="file" accept="image/*" multiple id="dd-ph"><div class="gallery" id="dd-prev"></div></label>
      <datalist id="dd-disc">${DD_DISC.map((x) => `<option value="${x}">`).join("")}</datalist><datalist id="dd-stage">${DD_STAGE.map((x) => `<option value="${x}">`).join("")}</datalist>
      <datalist id="task-presets-design">${taskPresetList("design").map((t) => `<option value="${esc(t)}">`).join("")}</datalist>
      <div class="form-actions"><button class="btn" data-act="${act(modalBack)}">Cancel</button>${canTg(u) ? `<label class="chk sd-tg"><input type="checkbox" id="dd-tg" ${tgPref(u) ? "checked" : ""}> Send to my Telegram after Submit</label>` : ""}<button class="btn primary" id="dd-go">Submit</button></div>`;
    openModal("My daily work · " + fmtDate(today()), body, (m) => {
      const shots = [];
      const tr = (el) => { if (typeof translateNow === "function") translateNow(el); };
      const mw = m.querySelector(".modal") || m.closest(".modal"); if (mw) mw.classList.add("modal-wide"); // v54: wide window on a computer
      m.addEventListener("change", (ev) => {
        const sel = ev.target.closest(".ddp-name"); if (sel) { const pn = sel.parentElement.querySelector(".ddp-pn"); pn.hidden = sel.value !== OTHER_PROJECT; if (!pn.hidden) pn.focus(); }
        const ds = ev.target.closest(".ddi-d"); if (ds) { const dc = ds.parentElement.querySelector(".ddi-dc"); dc.hidden = ds.value !== "__own"; if (!dc.hidden) dc.focus(); }
      });
      const fit = (t) => { t.style.height = "auto"; t.style.height = Math.max(44, t.scrollHeight + 2) + "px"; };
      m.querySelectorAll(".ddi-t").forEach(fit); setTimeout(() => m.querySelectorAll(".ddi-t").forEach(fit), 60);
      new MutationObserver(() => m.querySelectorAll(".ddi-t").forEach((t) => { if (!t.style.height) fit(t); })).observe(m, { childList: true, subtree: true });
      m.addEventListener("input", (ev) => {
        const t = ev.target; if (t.classList.contains("ddi-t")) { fit(t); return; }
        const w = t.closest(".ddi-pw"); if (!w) return;
        if (t.classList.contains("ddi-pr")) w.querySelector(".ddi-pv").value = t.value;
        if (t.classList.contains("ddi-pv")) w.querySelector(".ddi-pr").value = Math.max(0, Math.min(100, Number(t.value) || 0));
      });
      m.addEventListener("click", (ev) => {
        const chip = ev.target.closest("[data-stage]");
        if (chip) { ev.preventDefault(); const st = chip.closest(".ddp-st"), own = chip.dataset.stage === "__own", c = st.querySelector(".ddp-stc");
          const was = chip.classList.contains("on"); st.querySelectorAll("[data-stage]").forEach((b) => b.classList.remove("on"));
          if (!was) chip.classList.add("on"); c.hidden = !(own && !was); st.querySelector(".ddp-stv").value = was ? "" : own ? c.value.trim() : chip.dataset.stage; if (!c.hidden) c.focus(); return; }
        const add = ev.target.closest(".ddp-add"), x = ev.target.closest(".ddi-x, .ddp-x");
        if (add) { ev.preventDefault(); const box = add.parentElement.querySelector(".ddp-items"); box.insertAdjacentHTML("beforeend", rowHtml(null)); tr(box.lastElementChild); box.lastElementChild.querySelector(".ddi-t").focus(); }
        else if (x && x.classList.contains("ddp-x")) { ev.preventDefault(); x.closest(".ddp").remove(); }
        else if (x) { ev.preventDefault(); const it = x.closest(".ddi"), box = it.parentElement; it.remove(); if (!box.children.length) { box.insertAdjacentHTML("beforeend", rowHtml(null)); tr(box.lastElementChild); } }
      });
      m.addEventListener("input", (ev) => { const c = ev.target.closest(".ddp-stc"); if (c) c.closest(".ddp-st").querySelector(".ddp-stv").value = c.value.trim(); });
      $("#dd-addp", m).onclick = (ev) => { ev.preventDefault(); const bx = $("#dd-blocks", m); bx.insertAdjacentHTML("beforeend", blockHtml({ pid: "", pname: "", rows: [] })); tr(bx.lastElementChild); bx.lastElementChild.querySelector(".ddp-name").focus(); };
      if ($("#dd-tg", m)) $("#dd-tg", m).onchange = (ev) => { try { localStorage.setItem(tgPrefKey(u), ev.target.checked ? "1" : "0"); } catch (x) { /* ignore */ } };
      $("#dd-ph", m).addEventListener("change", async (e) => { for (const f of e.target.files) { try { shots.push(await compressImage(f)); } catch (x) { toast("Could not read a photo", true); } } $("#dd-prev", m).innerHTML = shots.map((s) => `<span class="ph"><img src="${s}" alt=""></span>`).join(""); });
      $("#dd-go", m).onclick = async (e) => {
        const entries = [], meta = []; let bad = "";
        for (const blk of m.querySelectorAll(".ddp")) {
          const sv = blk.querySelector(".ddp-name").value, pname = blk.querySelector(".ddp-pn").value.trim();
          const pid = sv && sv !== OTHER_PROJECT ? sv : "", pn = sv === OTHER_PROJECT ? pname : "";
          const items = [];
          for (const row of blk.querySelectorAll(".ddp-items .ddi")) {
            const rt = row.dataset.rt, cur = row.dataset.cur === "" ? null : Number(row.dataset.cur);
            const label = row.querySelector(".ddi-t").value.trim(), pv = row.querySelector(".ddi-pv").value, hv = row.querySelector(".ddi-hv").value;
            const p = pv === "" ? (cur || 0) : Number(pv), h = Number(hv) || 0;
            const touched = rt === "own" ? !!label : p !== cur || h > 0;
            if (!touched) continue;
            if (!label) { bad = "Write the item for each line you filled in."; continue; }
            if (!(p >= 0 && p <= 100)) bad = "Progress must be between 0 and 100% for “" + label + "”.";
            if (h < 0 || h > 16) bad = "Hours must be between 0 and 16 for “" + label + "”.";
            const dsv = row.querySelector(".ddi-d").value, disc = dsv === "__own" ? row.querySelector(".ddi-dc").value.trim() : dsv;
            items.push({ ref_type: rt, ref_id: row.dataset.ri || "", disc, label, area: row.querySelector(".ddi-a").value.trim(), rev: row.querySelector(".ddi-r").value.trim(),
              project_id: pid, project_name: pn, hours: h, progress: p, note: "" });
          }
          const next = blk.querySelector(".ddp-next").value.trim(), issue = blk.querySelector(".ddp-issue").value.trim(), stage = blk.querySelector(".ddp-stv").value.trim();
          if (!items.length && !next && !issue) continue;
          if (!pid && !pn) { bad = sv === OTHER_PROJECT ? "Type the project name." : "Choose the project for each block you filled in."; continue; }
          entries.push(...items); meta.push({ project_id: pid, project_name: pn, stage, next, issue });
        }
        if (bad) return toast(bad, true);
        const oh = Number($("#dd-oh", m).value) || 0, ot = $("#dd-other", m).value.trim();
        if (oh < 0 || oh > 16) return toast("Hours must be between 0 and 16.", true);
        if (ot || oh) entries.push({ ref_type: "other", ref_id: "", label: ot || "Other work", project_id: "", hours: oh, progress: 0, note: "" });
        if (sum(entries, (x) => x.hours) > 16) return toast("Total hours for one day cannot be more than 16.", true);
        if (!entries.some((x) => x.ref_type !== "other")) return toast("Enter what you did today for at least one project.", true);
        e.target.disabled = true;
        try {
          for (const x of entries) {
            if (x.ref_type === "doc") await patch("documents", x.ref_id, { progress: x.progress }, "Drawing progress " + x.progress + "%: " + x.label);
            if (x.ref_type === "own") {
              const t = await save("tasks", { project_id: x.project_id, project_name: x.project_name || "", title: (x.disc ? x.disc + " " : "") + x.label + (x.area ? " – " + x.area : ""), assignee_id: u.id, due_date: today(), priority: "Normal", created_by: u.id,
                status: x.progress >= 100 ? "Done" : x.progress > 0 ? "In progress" : "To do" }, "Own task: " + x.label);
              Object.assign(x, { ref_type: "task", ref_id: t.id }); continue;
            }
            if (x.ref_type === "task") { const t = byId("tasks", x.ref_id); if (t) { const st = x.progress >= 100 ? "Done" : x.progress > 0 ? "In progress" : t.status; if (st !== t.status) await patch("tasks", t.id, { status: st }, "Task " + st.toLowerCase() + ": " + t.title); } }
          }
          const photos = await storeFiles(shots, "design");
          const tgOn = !!($("#dd-tg", m) && $("#dd-tg", m).checked);
          const rec = await save("daily_reports", { kind: "Design", project_id: "", report_date: today(), author_id: u.id, weather: "", manpower: 0, work_done: "", plan: $("#dd-plan", m).value.trim(), issues: "", photo: "", photos, entries, design_meta: meta, status: "Submitted", reviewed_by: "" }, "Design daily report " + u.name);
          closeModal(); render(); toast("Daily report sent" + (sum(entries, (x) => x.hours) ? ": " + sum(entries, (x) => x.hours) + " hours" : ""));
          if (tgOn && canTg(u)) reportToTelegram(rec.id);
        } catch (err) { toast(err.message, true); e.target.disabled = false; }
      };
    });
  }

  const reportPhotos = (d) => (d.photos && d.photos.length ? d.photos : d.photo ? [d.photo] : []);
  function gallery(photos, cls, caps) {
    if (!photos.length) return "";
    if (caps) return `<div class="capgrid view">${photos.map((p, i) => `<figure><button class="ph" data-act="${act(() => lightbox(photos, i, caps))}" aria-label="Open photo ${i + 1}"><img src="${esc(p)}" alt="${esc(caps[i] || "Photo " + (i + 1))}" loading="lazy"></button><figcaption><b>${i + 1}</b> ${esc(caps[i] || "")}</figcaption></figure>`).join("")}</div>`;
    return `<div class="gallery ${cls || ""}">${photos.map((p, i) => `<button class="ph" data-act="${act(() => lightbox(photos, i))}" aria-label="Open photo ${i + 1}"><img src="${esc(p)}" alt="Photo ${i + 1}" loading="lazy"></button>`).join("")}</div>`;
  }
  function lightbox(photos, i, caps) {
    const old = $("#lightbox"); if (old) old.remove();
    const lb = document.createElement("div"); lb.id = "lightbox"; lb.className = "lightbox";
    const show = () => { lb.innerHTML = `<img src="${esc(photos[i])}" alt="Photo ${i + 1} of ${photos.length}"><div class="lb-bar"><button data-d="-1" aria-label="Previous">‹</button><span>${i + 1} / ${photos.length}${caps && caps[i] ? " · " + esc(caps[i]) : ""}</span><button data-d="1" aria-label="Next">›</button><button data-x aria-label="Close">×</button></div>`; };
    show();
    lb.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && b.dataset.d) { i = (i + Number(b.dataset.d) + photos.length) % photos.length; show(); } else if (!e.target.closest("img")) lb.remove(); });
    document.body.appendChild(lb);
  }
  function openDaily(d) {
    const u = me();
    const design = d.kind === "Design";
    const canReview = d.status === "Submitted" && (design ? (hasTag(u, "HEAD") && isDesigner(u)) || groupsOf(u).includes("QS") || boss(u) || (d.entries || []).some((x) => x.project_id && isPMof(u, x.project_id)) : hasTag(u, "SITEMGR") || groupsOf(u).includes("QS") || isPMof(u, d.project_id)) || (d.status === "Submitted" && isSysAdmin(u)); // v39: QS reviews site reports too
    const act_ = canReview ? btn("Mark reviewed", async () => { await patch("daily_reports", d.id, { status: "Reviewed", reviewed_by: u.id }, "Reviewed report of " + staffName(d.author_id)); closeModal(); render(); }, "primary") : "";
    if (design) {
      const en = d.entries || [];
      const tgB = canTg(u) && !d._pending ? btn("Send to my Telegram", (e, el) => reportToTelegram(d.id, false, el)) : ""; // v38
      detail("Daily work · " + staffName(d.author_id) + " · " + fmtDate(d.report_date), [["Hours", `<b>${sum(en, (x) => x.hours)}</b>`], ["Notes", esc(d.work_done)], ["Status", badge(d.status) + (d.reviewed_by ? " by " + esc(staffName(d.reviewed_by)) : "")]], tgB + act_,
        `${designMetaHtml(d)}<h4>Work done</h4><div class="scroll"><table class="mini-t"><thead><tr><th>Item</th><th>Project</th><th class="n">Hours</th><th class="n">Progress</th></tr></thead><tbody>${en.map((x) => `<tr><td>${esc([x.disc, x.label].filter(Boolean).join(" ") + (x.area ? " – " + x.area : "") + (x.rev ? " (" + x.rev + ")" : ""))}</td><td>${esc(projLabel(x.project_id) || x.project_name || "")}</td><td class="n">${esc(x.hours)}</td><td class="n">${x.ref_type === "other" ? "" : esc(x.progress) + "%"}</td></tr>`).join("")}</tbody></table></div>${gallery(reportPhotos(d))}`);
    } else {
      const ss = d.session || "End of day", ph = reportPhotos(d);
      const pdfBtns = btn("PDF English", () => reportPdf(d, "en")) + btn("PDF ខ្មែរ", () => reportPdf(d, "km"))
        + (canEditReport(u, d) ? btn("Edit report", () => newSiteDaily(u, null, d)) : "") // v33: the sender; v37: also QS and the MD (never the location)
        + (canTg(u) && !d._pending && d.kind !== "Design" ? btn("Send to my Telegram", (e, el) => reportToTelegram(d.id, false, el)) : ""); // v37: anyone who opens it gets the client-group copy
      detail(repLabel(d) + " · " + ss + " · " + fmtDate(d.report_date), [["Session", `${badge(ss)} sent ${rTime(d.submitted_at || d.created_at)}${ss === "Overtime" ? " · overtime " + esc(d.ot_start) + "–" + esc(d.ot_end) : ""} ${lateChip(d)}`],
        ["Location check", (locChip(d) || '<span class="muted">Not recorded (report sent before the location check)</span>') + (d.loc_note ? `<br><small>Reason: ${esc(d.loc_note)}</small>` : "") + (d.lat ? ` <a class="small" href="https://maps.google.com/?q=${d.lat},${d.lng}" target="_blank" rel="noopener">open map</a>` : "")],
        ["By", esc(staffName(d.author_id))], ["Weather", esc(d.weather)], [ss === "Morning" ? "Workers arrived" : ss === "Overtime" ? "Workers on overtime" : "Workers on site", `<b>${esc(d.manpower)}</b>` + ((d.trades || []).length ? `<br><small>${d.trades.map((t) => esc(t.trade) + " " + esc(t.workers)).join(" · ")}</small>` : "")],
        ss === "Morning" ? ["Plan for today", `<span class="pre">${esc(d.plan)}</span>`] : ["Work done", `<span class="pre">${esc(d.work_done)}</span>`],
        ss === "Morning" && d.safety_note ? ["Safety briefing", esc(d.safety_note)] : null, ss === "Morning" && d.work_done ? ["Notes", `<span class="pre">${esc(d.work_done)}</span>`] : null,
        ss === "End of day" ? ["Issues", d.issues ? `<span class="late pre">${esc(d.issues)}</span>` : "None"] : null,
        ss === "End of day" ? ["Plan for tomorrow", `<span class="pre">${esc(d.plan)}</span>`] : null, ss === "Overtime" ? ["Reason", esc(d.plan)] : null,
        ["Status", badge(d.status) + (d.reviewed_by ? " by " + esc(staffName(d.reviewed_by)) : "") + (d.edited_at ? ` <span class="tag">${svgI("clock")}Edited ${esc(rTime(d.edited_at))}${d.edited_by && d.edited_by !== d.author_id ? " by " + esc(staffName(d.edited_by)) : ""}</span>` : "") + (d._pending ? ' <span class="tag bad">Waiting to send</span>' : "")]], pdfBtns + act_,
        ph.length ? `<h4>Photos (${ph.length})</h4>${gallery(ph, "", (d.captions && d.captions.length) ? d.captions : ph.map((_, i) => "Photo " + (i + 1)))}` : "");
    }
  }
  const seesDesignReports = (u) => isDesigner(u) || can(u, "daily", "view");
  // "Who has reported today": one card that explains itself (green = sent, red = not sent yet)
  // v70 (asked by Jack): each person shows ✓ or ✗ with the time for Morning, End of day and Overtime, in colour
  function siteMarks(rs) {
    const now = timeOf(window.GID_TEST_NOW || nowIso());
    return `<span class="smarks">${SESSIONS.map((ss) => { const r = rs.find((d) => (d.session || "End of day") === ss), t = r ? rTime(r.submitted_at || r.created_at) : "";
      const due = ss === "Morning" ? now >= LATE_AT : ss === "End of day" ? now >= "17:00" : false;
      const cls = r ? (r.late ? "late" : ss === "Overtime" ? "ot" : "ok") : due ? "no" : "wait", sym = r ? "✓" : "✗";
      return `<span class="sm ${cls}"><i>${sym}</i>${esc(ss)}${t ? ` <b>${esc(t)}</b>` : ""}</span>`; }).join("")}</span>`;
  }
  function todayStrip(title, list, opts) {
    const done = list.filter((x) => x.done).length, o = opts || {};
    return `<section class="card today-card"><div class="card-head"><h2>${esc(title)}: ${done} of ${list.length} sent</h2>
      <div class="klegend"><span><i class="kdot ok"></i>Sent</span><span><i class="kdot no"></i>Not sent yet</span>${o.design ? '<span><i class="kdot avl"></i>Available (no open task)</span>' : `<span><i class="kdot late"></i>Late morning report (after ${LATE_AT})</span>`}</div>${o.marks ? `<div class="smarks slegend"><span class="sm ok"><i>✓</i>On time</span><span class="sm late"><i>✓</i>Late</span><span class="sm ot"><i>✓</i>Overtime</span><span class="sm no"><i>✗</i>Missing</span><span class="sm wait"><i>✗</i>Not due yet</span></div>` : ""}</div>
      ${bar(list.length ? Math.round(done / list.length * 100) : 0)}${o.top || ""}
      <div class="who-list">${list.map((x) => `<span class="pill ${x.done ? (x.late ? "late" : "ok") : "no"}${x.go ? " tap" : ""}"${x.go ? ` role="button" tabindex="0" data-act="${act(x.go)}"` : ""}><b>${x.done ? "✓ " : ""}${esc(x.label)}</b><small>${x.proj ? esc(x.proj) : ""}${x.sub ? (x.proj ? " · " : "") + esc(x.sub) : ""}</small>${x.marks || ""}${x.chip || ""}</span>`).join("") || '<span class="muted">No one is assigned yet.</span>'}</div></section>`;
  }
  // ================= v62 designers: open tasks and "Available" (asked by Jack, option C) =================
  // A designer with no open task (To do / In progress, from himself, the MD, a PM or QS) is "Available"; he can say "I'm available" or "Helping on ...".
  const openTasksOf = (sid) => db.tasks.filter((t) => t.assignee_id === sid && t.status !== "Done" && t.status !== "Cancelled");
  const workStatusOf = (sid) => (db.work_status || []).find((w) => w.staff_id === sid && String(w.date).slice(0, 10) === today() && w.status);
  function designerNow(s) {
    if (medalLeaveDays(s.id).has(today())) return { k: "leave" };
    const ts = openTasksOf(s.id), late = ts.filter((t) => t.due_date && t.due_date < today()).length, due = ts.filter((t) => t.due_date === today()).length;
    return { k: ts.length ? "busy" : "free", ts, late, due, ws: workStatusOf(s.id) };
  }
  const wsText = (w) => !w ? "" : w.status === "helping" ? "Helping on: " + (w.note || "") : "I'm available";
  function designerChip(d) {
    if (d.k === "leave") return `<span class="dchip lv">On leave</span>`;
    if (d.k === "free") return `<span class="dchip avl">● Available</span>${d.ws ? `<span class="dnote">${esc(wsText(d.ws))}</span>` : ""}`;
    return `<span class="dchip ${d.late ? "od" : "tk"}">${d.late ? esc(d.late === 1 ? "1 task overdue" : d.late + " tasks overdue") : esc(d.ts.length === 1 ? "1 task" : d.ts.length + " tasks")}${!d.late && d.due ? " · " + esc(d.due + " due today") : ""}</span>${d.ws && d.ws.status === "helping" ? `<span class="dnote">${esc(wsText(d.ws))}</span>` : ""}`;
  }
  function designerTasksWin(u, s) {
    const d = designerNow(s), rows = (d.ts || []).slice().sort((a, b) => String(a.due_date || "9").localeCompare(String(b.due_date || "9")));
    openModal(s.name, `${d.k === "leave" ? '<p><span class="dchip lv">On leave</span> today.</p>' : d.k === "free" ? `<p><span class="dchip avl">● Available</span> No open task.${d.ws ? " " + esc(wsText(d.ws)) : ""}</p>` : ""}
      ${rows.length ? `<ul class="dtask">${rows.map((t) => `<li data-act="${act(() => { closeModal(); openTask(t); })}"><b>${esc(t.title)}</b><small>${esc([taskProj(t), t.status, t.due_date ? "due " + fmtDate(t.due_date) : ""].filter(Boolean).join(" · "))}</small>${t.due_date && t.due_date < today() ? '<span class="dchip od">Overdue</span>' : ""}</li>`).join("")}</ul>` : ""}
      <div class="form-actions">${canAssignTasks(u) ? `<button class="btn primary" data-act="${act(() => { closeModal(); newTask(u, s.id); })}">Give a task</button>` : ""}<button class="btn" data-act="${act(closeModal)}">Close</button></div>`);
  }
  function designToday(u, exp) {
    const list = exp.map((x) => { const d = designerNow(x.s); return { s: x.s, d, done: x.done, label: x.s.name, sub: x.done ? "sent" : "not sent yet", chip: designerChip(d), go: () => designerTasksWin(u, x.s) }; });
    const free = list.filter((x) => x.d.k === "free");
    const top = free.length ? `<div class="availbox"><span class="av-dot"></span><div class="grow"><b>${esc(free.length === 1 ? "1 designer available now" : free.length + " designers available now")}</b><small>${esc(free.map((x) => x.s.name).join(" · "))} ${free.length === 1 ? "has" : "have"} no open task</small></div>
      ${canAssignTasks(u) ? free.length > 3 ? `<span class="avbtns">${btn("Give a task", () => newTask(u), "primary small")}</span>` : `<span class="avbtns">${free.map((x) => `<button class="btn small primary" data-act="${act(() => newTask(u, x.s.id))}">Give ${esc(x.s.short_name || x.s.name.split(" ").slice(-1)[0])} a task</button>`).join("")}</span>` : ""}</div>` : "";
    return todayStrip("Designers' daily work today", list, { design: true, top });
  }
  async function setWorkStatus(u, status, note) {
    const id = "ws-" + u.id + "-" + today(), row = { staff_id: u.id, date: today(), status, note: note || "", updated_at: new Date().toISOString() };
    if ((db.work_status || []).some((w) => w.id === id)) await patch("work_status", id, row, status ? "Work status: " + wsText(row) : "Work status cleared");
    else await save("work_status", Object.assign({ id }, row), "Work status: " + wsText(row));
    render();
  }
  function myWorkStatusCard(u) {
    const d = designerNow(u);
    if (d.k !== "free") return "";
    const w = d.ws;
    return `<section class="card mystat"><div><b>You have no open task today.</b><small>${w ? "The team sees: " + esc(wsText(w)) : "Tell the team so the Head of Design, a PM, QS or the MD can give you work."}</small></div>
      <div class="mystat-b">${btn("I'm available", () => setWorkStatus(u, "available", ""), w && w.status === "available" ? "primary" : "")}${btn("Helping on…", () => formModal("What are you helping on?", [{ name: "note", label: "Helping on", value: (w && w.note) || "", required: true, placeholder: "Example: Helping Sakvita with DEMO-103 details" }], async (v) => { await setWorkStatus(u, "helping", String(v.note || "").trim()); }, "Save"), w && w.status === "helping" ? "primary" : "")}${w ? btn("Clear", () => setWorkStatus(u, "", "")) : ""}</div></section>`;
  }
  // ================= v65 project page → Design reports: only this project's designers and work (asked by Jack) =================
  // The Daily report module keeps the whole company. Inside a project: the designers on the project team, with an open task on it,
  // or who wrote about it; "sent" = today's report has an entry for this project; the list shows only reports with this project,
  // and only this project's part of each report.
  let PROJ_VIEW = "";
  const repHasProj = (d, pid) => (d.entries || []).some((x) => x && x.project_id === pid) || (d.design_meta || []).some((m) => m && m.project_id === pid);
  function projectDesigners(pid) {
    const ids = new Set();
    db.project_members.forEach((m) => { if (m.project_id === pid) { const s = byId("staff", m.staff_id); if (s && !s.left_on && isDesigner(s)) ids.add(s.id); } });
    db.tasks.forEach((t) => { if (t.project_id === pid && t.status !== "Done" && t.status !== "Cancelled") { const s = byId("staff", t.assignee_id); if (s && !s.left_on && isDesigner(s)) ids.add(s.id); } });
    db.daily_reports.forEach((d) => { if (d.kind === "Design" && repHasProj(d, pid)) { const s = byId("staff", d.author_id); if (s && !s.left_on && d.report_date >= isoAdd(today(), -30)) ids.add(s.id); } });
    return [...ids].map((id) => byId("staff", id)).sort((a, b) => (hasTag(b, "HEAD") ? 1 : 0) - (hasTag(a, "HEAD") ? 1 : 0) || String(a.name).localeCompare(String(b.name)));
  }
  function designProjectView(u, pid, T, btns) {
    const p = byId("projects", pid) || {}, people = projectDesigners(pid);
    const list = people.map((s) => {
      const rep = db.daily_reports.find((d) => d.kind === "Design" && d.author_id === s.id && d.report_date === today());
      const here = rep && repHasProj(rep, pid), d = designerNow(s), ts = (d.ts || []).filter((t) => t.project_id === pid);
      const late = ts.filter((t) => t.due_date && t.due_date < today()).length;
      const chip = d.k === "leave" ? '<span class="dchip lv">On leave</span>' : ts.length ? `<span class="dchip ${late ? "od" : "tk"}">${esc(late ? (late === 1 ? "1 task overdue" : late + " tasks overdue") : (ts.length === 1 ? "1 task here" : ts.length + " tasks here"))}</span>`
        : d.k === "free" ? '<span class="dchip avl">● Available</span>' : '<span class="dchip tk">No task here</span>';
      return { s, done: !!here, other: !!rep && !here, label: s.name, sub: here ? "sent" : rep ? "sent, other projects" : "not sent yet", chip, go: () => designerTasksWin(u, s) };
    });
    const sent = list.filter((x) => x.done).length;
    const rows = db.daily_reports.filter((d) => d.kind === "Design" && repHasProj(d, pid)).filter((d) => matchSearch(Object.assign({ who: staffName(d.author_id) }, d), ["who", "work_done"]))
      .sort((a, b) => String(b.report_date).localeCompare(String(a.report_date)));
    const mine = (d) => (d.entries || []).filter((x) => x && x.project_id === pid);
    const strip = list.length ? `<section class="card today-card"><div class="card-head"><h2>${esc("Designers on " + (p.code || p.name || "this project") + " today: " + sent + " of " + list.length + " sent")}</h2>
        <div class="klegend"><span><i class="kdot ok"></i>Sent for this project</span><span><i class="kdot other"></i>Sent, other projects only</span><span><i class="kdot no"></i>Not sent yet</span></div></div>
        ${bar(list.length ? Math.round(sent / list.length * 100) : 0)}
        <div class="who-list">${list.map((x) => `<span class="pill ${x.done ? "ok" : x.other ? "other" : "no"} tap" role="button" tabindex="0" data-act="${act(x.go)}"><b>${x.done ? "✓ " : ""}${esc(x.label)}</b><small>${esc(x.sub)}</small>${x.chip}</span>`).join("")}</div></section>`
      : `<section class="card"><p class="muted">No designer on this project yet. Add designers in the Team tab, or give one a task on this project.</p></section>`;
    return `<h1>Daily Reports</h1><p class="muted">Design reports for this project.</p>${T.html}${strip}
      ${toolbar(u, { project: false, buttons: btns })}
      ${table([{ label: "Date", get: (d) => fmtDate(d.report_date) }, { label: "Designer", get: (d) => `<b>${esc(staffName(d.author_id))}</b>` },
        { label: "Worked on (this project)", get: (d) => esc(mine(d).map((x) => (x.disc ? x.disc + " " : "") + x.label + (x.progress != null && x.progress !== "" ? " = " + x.progress + "%" : "")).join(" · ").slice(0, 120) || "—") },
        { label: "Status", get: (d) => (d._pending ? '<span class="chip w">Waiting to send</span>' : badge(d.status)) + (reportPhotos(d).length ? " 📷" : "") }], rows, openDaily)}`;
  }
  SCREENS.daily = (u) => {
    const T = tabs("daily", [["site", "Site reports"]].concat(seesDesignReports(u) ? [["design", "Design reports"]] : [], !isDesigner(u) || boss(u) ? [["weekly", "Weekly (client)"]] : []));
    if (T.cur === "weekly") return `<h1>Daily Reports</h1><p class="muted">Weekly progress report for the client: written by the system from the week's daily reports (Monday to Saturday), checked by the PM or a site engineer, PDF in English or Khmer.</p>${T.html}${weeklyTab(u)}`;
    const btns = (isSiteEng(u) || boss(u) || groupsOf(u).includes("QS") ? btn("Site report", () => newSiteDaily(u), "primary") : "") /* v38: QS and the MD too */ + (isDesigner(u) ? btn("My daily work", () => newDesignDaily(u), "primary") : "");
    if (T.cur === "design" && PROJ_VIEW) return designProjectView(u, PROJ_VIEW, T, btns);
    if (T.cur === "design") {
      const allDesign = (hasTag(u, "HEAD") && isDesigner(u)) || !isDesigner(u);
      const exp = designExpected();
      const rows = db.daily_reports.filter((d) => d.kind === "Design" && (allDesign || d.author_id === u.id)).filter((d) => matchSearch(Object.assign({ who: staffName(d.author_id) }, d), ["who", "work_done"]))
        .sort((a, b) => String(b.report_date).localeCompare(String(a.report_date)));
      return `<h1>Daily Reports</h1><p class="muted">Designers report the hours and progress on their own drawings and tasks every day.</p>${T.html}
        ${allDesign ? designToday(u, exp) : ""}${isDesigner(u) ? myWorkStatusCard(u) : ""}
        ${toolbar(u, { project: false, buttons: btns })}
        ${table([{ label: "Date", get: (d) => fmtDate(d.report_date) }, { label: "Designer", get: (d) => `<b>${esc(staffName(d.author_id))}</b>` },
          { label: "Hours", get: (d) => esc(sum(d.entries || [], (x) => x.hours)) }, { label: "Worked on", get: (d) => esc((d.entries || []).map((x) => x.label.split(" ").slice(0, 4).join(" ")).join(" · ").slice(0, 90)) },
          { label: "Status", get: (d) => (d._pending ? '<span class="chip w">Waiting to send</span>' : badge(d.status)) + (reportPhotos(d).length ? " 📷" : "") }], rows, openDaily)}`;
    }
    const exp = siteExpected(u).filter((x) => !state.project || x.m.project_id === state.project);
    const rows = db.daily_reports.filter((d) => d.kind !== "Design" && (inScope(u, d.project_id) || d.author_id === u.id)).filter(byProjectFilter).filter((d) => matchSearch(d, ["work_done", "issues"]))
      .sort((a, b) => String(b.report_date).localeCompare(String(a.report_date)) || String(b.submitted_at || "").localeCompare(String(a.submitted_at || "")));
    return `<h1>Daily Reports</h1><p class="muted">Site engineers report up to three times a day per project: Morning, End of day (5 PM) and Overtime. Each report can be downloaded as a PDF photo report in English or Khmer.</p>${T.html}
      ${todayStrip("Site reports today", exp.map((x) => ({ done: x.done, late: x.rs.some((r) => r.late), label: staffName(x.m.staff_id), proj: projLabel(x.m.project_id),
        sub: "", marks: siteMarks(x.rs) })), { marks: true })}
      ${toolbar(u, { buttons: btns })}
      ${table([{ label: "Date", get: (d) => fmtDate(d.report_date) + `<br><small>sent ${rTime(d.submitted_at || d.created_at)}</small>` + (d.late ? `<br>${lateChip(d)}` : "") }, { label: "Session", get: (d) => badge(d.session || "End of day") }, { label: "Project", get: (d) => esc(repLabel(d)) }, { label: "By", get: (d) => esc(staffName(d.author_id)) },
        { label: "Workers", get: (d) => esc(d.manpower) }, { label: "Work done", get: (d) => esc(String((d.session === "Morning" ? d.plan : d.work_done) || "").replace(/\n/g, " · ").slice(0, 80)) },
        { label: "Photos", get: (d) => { const ph = reportPhotos(d); return ph.length ? `<span class="thumbs">${ph.slice(0, 3).map((p) => `<img src="${esc(p)}" alt="" loading="lazy">`).join("")}${ph.length > 3 ? `<b>+${ph.length - 3}</b>` : ""}</span>` : ""; } },
        { label: "Location", get: (d) => locChip(d) || '<span class="muted small">not recorded</span>' },
        { label: "Status", get: (d) => (d._pending ? '<span class="chip w">Waiting to send</span>' : badge(d.status)) + (d.issues ? ' <span class="late">issue</span>' : "") + (reportPhotos(d).length ? " 📷" : "") }], rows, openDaily)}`;
  };

  // ---------- DOCUMENT CONTROL ----------
  // v68 (asked by Jack): the designer / Head of Design / DC check the drawing before uploading it; the approval is then by the PM of that project, any QS or the MD
  const canReviewDoc = (u, d) => !!u && (boss(u) || hasTag(u, "MD") || groupsOf(u).includes("QS") || (d ? isPMof(u, d.project_id) : groupsOf(u).includes("PM")));
  const docAuthor = (d) => d.owner_id || ""; // v23 rules: the person who created this revision never approves it
  const canIssueDoc = (u) => hasTag(u, "DOC") || isSysAdmin(u);
  const siteOnly = (u) => !can(u, "docs", "edit") && groupsOf(u).some((g) => ["SITE"].includes(g));
  const canEditDoc = (u, d) => can(u, "docs", "edit") && inScope(u, d.project_id);

  // ================= v66 documents: client answer, revision history, transmittals (asked by Jack) =================
  // After the PM / QS / MD approval (v68), the Document Controller (DC) uploads the drawing (site, PM and MD can see it; it is "with the client").
  // Only the DC (or the MD / System Admin) sets the client's answer A–D and uploads the next revision; revisions are counted.
  const CLIENT_CODES = { A: "Approved", B: "Approved with comments", C: "Revise & resubmit", D: "Rejected" };
  const DOC_WAIT_DAYS = 7, REVISE_REASONS = ["Client change", "GID mistake", "Other"];
  const isDC = (u) => !!u && (canIssueDoc(u) || boss(u));
  const docSiblings = (d) => db.documents.filter((x) => x.project_id === d.project_id && String(x.doc_no).toUpperCase() === String(d.doc_no).toUpperCase());
  const docMaxRev = (d) => Math.max(0, ...docSiblings(d).map((x) => Number(x.revision) || 0));
  const clientOk = (d) => d.client_status === "A" || d.client_status === "B";
  const docDaysWithClient = (d) => d.status === "Issued" && !d.client_status && d.sent_at ? Math.max(0, dayIdx(today()) - dayIdx(d.sent_at)) : null;
  function docStage(d) {
    if (d.status === "Superseded") return ["Superseded", "sup"];
    if (d.status === "Issued") return d.client_status ? [d.client_status + " · " + CLIENT_CODES[d.client_status], "c" + d.client_status] : ["With client", "cW"];
    if (d.status === "In review") return ["Waiting approval (PM / QS / MD)", "cI"];
    if (d.status === "Approved") return ["Approved, ready for client", "cR"];
    return [d.status || "Draft", "cI"];
  }
  const docStageBadge = (d) => { const [t, c] = docStage(d); return `<span class="dst ${c}">${esc(t)}</span>`; };
  const docSiteBanner = (d) => d.status !== "Issued" ? "" : clientOk(d)
    ? `<div class="dban ok">✓ Approved for construction (${esc(d.client_status)} · ${esc(CLIENT_CODES[d.client_status])})${d.client_status === "B" && d.client_comment ? " · follow the client's comments" : ""}</div>`
    : `<div class="dban no">✗ Not approved by the client yet${d.client_status ? " (" + esc(d.client_status) + " · " + esc(CLIENT_CODES[d.client_status]) + ")" : ""}: do not build from this drawing</div>`;
  async function supersedeOlder(d, keepId) {
    for (const o of docSiblings(d).filter((x) => x.id !== keepId && x.status === "Issued")) await patch("documents", o.id, { status: "Superseded" }, o.doc_no + " rev " + o.revision + " superseded");
  }
  function clientAnswer(d) {
    formModal("Client answer · " + d.doc_no + " rev " + d.revision, [
      { name: "client_status", label: "Client status", type: "select", required: true, value: d.client_status || "", options: [["", "Choose…"]].concat(Object.keys(CLIENT_CODES).map((k) => [k, k + " · " + CLIENT_CODES[k]])) },
      { name: "client_date", label: "Date of the client's answer", type: "date", value: d.client_date || today(), required: true },
      { name: "client_comment", label: "Client comments", type: "textarea", value: d.client_comment || "" },
      { name: "revise_reason", label: "Why it must be revised", type: "select", options: REVISE_REASONS, value: d.revise_reason || "Client change", help: "Client change = the client changed their mind (can support a VO). GID mistake = counted in design quality." },
      { name: "client_file", label: "Client's marked-up PDF (optional)", type: "pdf" }
    ], async (v) => {
      if (!CLIENT_CODES[v.client_status]) throw new Error("Choose the client status.");
      const url = v.client_file ? await storeFile(v.client_file, v.client_file_name || d.doc_no + "-client.pdf") : d.client_file || "";
      await patch("documents", d.id, { client_status: v.client_status, client_date: v.client_date, client_comment: v.client_comment || "", client_file: url, client_by: me().id,
        revise_reason: ["C", "D"].includes(v.client_status) ? v.revise_reason || "Other" : "" }, d.doc_no + " rev " + d.revision + " client: " + v.client_status + " · " + CLIENT_CODES[v.client_status]);
      toast("Client answer saved");
    }, "Save client answer", { onReady: (m) => { const s = m.querySelector('[name="client_status"]'), r = m.querySelector('[name="revise_reason"]'), box = r && r.closest(".field");
      const upd = () => { if (box) box.style.display = ["C", "D"].includes(s.value) ? "" : "none"; }; s.addEventListener("change", upd); upd(); } });
  }
  function uploadRevision(d) {
    const next = docMaxRev(d) + 1;
    formModal("Upload revision · " + d.doc_no + " rev " + next, [{ name: "file", label: "Revised drawing PDF", type: "pdf", required: true }, { name: "notes", label: "What changed", type: "textarea" }],
      async (v) => {
        if (docSiblings(d).some((x) => Number(x.revision) >= next)) throw new Error("Rev " + next + " already exists. Open the newest revision.");
        const url = await storeFile(v.file, v.file_name || d.doc_no + "-rev" + next + ".pdf");
        const row = await save("documents", { project_id: d.project_id, doc_no: d.doc_no, title: d.title, discipline: d.discipline, doc_type: d.doc_type, revision: next, status: "Issued", owner_id: d.owner_id || me().id,
          due_date: d.due_date, notes: v.notes || "", file_url: url, file_name: v.file_name || "", progress: 100, sent_at: today(), sent_by: me().id }, d.doc_no + " rev " + next + " uploaded for the client");
        await supersedeOlder(d, (row && row.id) || "");
        toast("Rev " + next + " uploaded · with the client");
      }, "Upload revision");
  }
  // old revisions open with a big SUPERSEDED mark (pdf-lib, up to 80 MB; bigger files open with the mark on the preview only)
  const PDFLIB = "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js";
  async function openSuperseded(d) {
    try {
      toast("Opening with the SUPERSEDED mark…"); await loadScript(PDFLIB);
      const href = await resolveRef(d.file_url), r = await fetch(href); if (!r.ok) throw new Error("file " + r.status);
      if (Number(r.headers.get("content-length") || 0) > 80 * 1048576) { window.open(href, "_blank", "noopener"); return; }
      const P = window.PDFLib, doc = await P.PDFDocument.load(await r.arrayBuffer(), { ignoreEncryption: true }), font = await doc.embedFont(P.StandardFonts.HelveticaBold);
      for (const pg of doc.getPages()) { const { width: W, height: H } = pg.getSize(), size = Math.min(W, H) / 7;
        pg.drawText("SUPERSEDED", { x: W * 0.12, y: H * 0.3, size, font, color: P.rgb(0.78, 0.14, 0.12), opacity: 0.28, rotate: P.degrees(Math.atan2(H, W) * 180 / Math.PI) });
        pg.drawText("SUPERSEDED · rev " + d.revision + " · do not use", { x: 24, y: H - 30, size: 13, font, color: P.rgb(0.78, 0.14, 0.12) }); }
      const blob = new Blob([await doc.save()], { type: "application/pdf" });
      pdfDeliver(blob, d.doc_no + "-rev" + d.revision + "-SUPERSEDED.pdf");
    } catch (e) { toast("Could not add the mark: " + ((e && e.message) || e) + ". Opening the file.", true); const h = fileHref(d.file_url); if (h) window.open(h, "_blank", "noopener"); }
  }
  function docHistoryHtml(d) {
    const sib = docSiblings(d).sort((a, b) => Number(b.revision) - Number(a.revision));
    return `<h4>Revisions (revised ${docMaxRev(d)} ${docMaxRev(d) === 1 ? "time" : "times"})</h4><ul class="dhist">${sib.map((x) => {
      const h = fileHref(x.file_url), ch = x.client_file ? fileHref(x.client_file) : "";
      return `<li class="${x.id === d.id ? "on" : ""}"><div class="r">Rev ${esc(x.revision)}<small>${x.status === "Superseded" ? "superseded" : x.id === sib[0].id ? "latest" : esc(String(x.status).toLowerCase())}</small></div><div class="ev">
        ${x.sent_at ? `<b>${esc(fmtDate(x.sent_at))}</b> uploaded by ${esc(staffName(x.sent_by) || "DC")}${x.transmittal_no ? " · " + esc(x.transmittal_no) : ""}` : `<span class="muted">${esc(docStage(x)[0])}</span>`}
        ${x.client_status ? `<br><b>${esc(fmtDate(x.client_date))}</b> client: <span class="dst c${esc(x.client_status)}">${esc(x.client_status + " · " + CLIENT_CODES[x.client_status])}</span>${x.client_comment ? ` "${esc(x.client_comment)}"` : ""}${x.revise_reason ? ` <span class="muted small">(${esc(x.revise_reason)})</span>` : ""}` : x.status === "Issued" ? `<br><span class="muted">waiting for the client · ${docDaysWithClient(x)} days</span>` : ""}
        ${x.notes ? `<br><span class="muted small">${esc(x.notes)}</span>` : ""}
        <br>${h ? (x.status === "Superseded" ? `<button type="button" class="f sup" data-act="${act(() => openSuperseded(x))}">📄 Rev ${esc(x.revision)} PDF (SUPERSEDED)</button>` : `<a class="f" href="${esc(h)}" target="_blank" rel="noopener">📄 ${esc(x.file_name || "Rev " + x.revision + " PDF")}</a>`) : ""}${ch ? `<a class="f" href="${esc(ch)}" target="_blank" rel="noopener">📎 client mark-up</a>` : ""}</div></li>`; }).join("")}</ul>`;
  }
  // reminder: a drawing with the client for 7 days or more without an answer → alert to the DC and the PM (once a week per drawing)
  async function docReminders() {
    const u = me(); if (!u || !(isDC(u) || groupsOf(u).includes("PM"))) return;
    for (const d of db.documents.filter((x) => x.status === "Issued" && !x.client_status && x.sent_at && inScope(u, x.project_id))) {
      const days = docDaysWithClient(d);
      if (days >= DOC_WAIT_DAYS && (!d.reminded_at || dayIdx(today()) - dayIdx(d.reminded_at) >= DOC_WAIT_DAYS)) {
        try { await patch("documents", d.id, { reminded_at: today() }, d.doc_no + " rev " + d.revision + ": " + days + " days with the client"); } catch (e) { /* next time */ }
      }
    }
  }
  // ----- transmittals -----
  // v69 (asked by Jack): the app drafts the letter from the form and the ticked drawings; it can be edited before Submit.
  // After Submit the DC / MD / System Admin can Edit (letter and drawings with no client answer yet) or Delete (soft, with a reason).
  // Deleting or taking a drawing off sends a drawing with no client answer back to "Approved, ready for client".
  const TR_PURPOSES = ["For approval", "For construction", "For information", "For comment"];
  const liveTr = () => (db.transmittals || []).filter((t) => !t.removed_at);
  const trReady = (pid) => db.documents.filter((x) => x.project_id === pid && x.status === "Approved").sort((a, b) => String(a.doc_no).localeCompare(String(b.doc_no)));
  const trSubject = (p, purpose) => "Submission of drawings " + String(purpose || "For approval").toLowerCase() + " · " + (p.name || "");
  const trBody = (purpose, n) => "Dear Sir / Madam,\n\n" + ({
    "For approval": `Please find attached the following ${n} drawing(s) for your review and approval. Kindly return your answer (A Approved, B Approved with comments, C Revise & resubmit, D Rejected) within 7 days.`,
    "For construction": `Please find attached the following ${n} drawing(s), approved for construction. Please use only these revisions on site.`,
    "For information": `Please find attached the following ${n} drawing(s) for your information. No reply is needed.`,
    "For comment": `Please find attached the following ${n} drawing(s) for your comments. Kindly send us your comments within 7 days.` }[purpose] || "") + "\n\nBest regards,";
  const trLines = (t) => (t.doc_ids || []).map((id) => Object.assign({ id, copies: "1 PDF", remark: "" }, ((t.lines || []).find((l) => l.id === id)) || {}));
  // a drawing taken off a transmittal (no client answer yet) goes back to "Approved"; the older revision it replaced is shown again
  async function trUnsend(d) {
    await patch("documents", d.id, { status: "Approved", sent_at: null, sent_by: "", transmittal_no: "", reminded_at: null }, d.doc_no + " rev " + d.revision + " taken back from the client");
    const sib = docSiblings(d).filter((x) => x.id !== d.id);
    if (!sib.some((x) => x.status === "Issued")) { const old = sib.filter((x) => x.status === "Superseded" && Number(x.revision) < Number(d.revision)).sort((a, b) => Number(b.revision) - Number(a.revision))[0];
      if (old) await patch("documents", old.id, { status: "Issued" }, old.doc_no + " rev " + old.revision + " shown again"); }
  }
  async function trSend(id, no, u) { const d = byId("documents", id); if (!d) return;
    await patch("documents", id, { status: "Issued", sent_at: today(), sent_by: u.id, transmittal_no: no }, d.doc_no + " rev " + d.revision + " sent to the client · " + no); await supersedeOlder(d, id); }
  function newTransmittal(u, pv) {
    formModal("New transmittal", [
      { name: "project_id", label: "Project", type: "select", options: projectOptions(u), required: true, value: pv || state.project },
      { name: "to_name", label: "To (client / consultant)", required: true }, { name: "attn", label: "Attention (person, optional)" },
      { name: "purpose", label: "Purpose", type: "select", options: TR_PURPOSES }
    ], async (v) => {
      const ids = [...document.querySelectorAll("#tr-docs input:checked")].map((c) => c.value);
      if (!ids.length) throw new Error("Tick at least one drawing.");
      const p = byId("projects", v.project_id) || {};
      const draft = { project_id: v.project_id, to_name: v.to_name, attn: v.attn || "", purpose: v.purpose || "For approval", subject: trSubject(p, v.purpose), body: trBody(v.purpose || "For approval", ids.length), note: "", doc_ids: ids, lines: ids.map((id) => ({ id, copies: "1 PDF", remark: "" })) };
      setTimeout(() => trEditor(u, draft, null), 0);
      return false;
    }, "Next: check the letter", { extraHtml: '<div class="field"><span>Drawings approved and ready for the client</span><div id="tr-docs" class="trdocs"></div></div>', onReady: (m) => {
      const sel = m.querySelector('[name="project_id"]'), box = m.querySelector("#tr-docs");
      const fill = () => { const r = trReady(sel.value); box.innerHTML = r.length ? r.map((d) => `<label class="chk"><input type="checkbox" value="${esc(d.id)}" checked> <b>${esc(d.doc_no)}</b> rev ${esc(d.revision)} · ${esc(d.title)}</label>`).join("") : '<span class="muted small">No drawing is approved and ready on this project.</span>'; };
      const to = m.querySelector('[name="to_name"]'); let auto = "";
      const fillTo = () => { const c = (byId("projects", sel.value) || {}).client || ""; if (!to.value || to.value === auto) { to.value = c; auto = c; } };
      sel.addEventListener("change", () => { fill(); fillTo(); }); fill(); fillTo(); } });
  }
  // the letter as the app drafted it: every part can be changed before Submit (or Save changes after)
  function trEditor(u, t, existing) {
    const p = byId("projects", t.project_id) || {};
    const fixed = (d) => existing && (existing.doc_ids || []).includes(d.id) && d.status !== "Approved" && (d.client_status || d.status !== "Issued");
    const pool = (existing ? (existing.doc_ids || []).map((id) => byId("documents", id)).filter(Boolean) : t.doc_ids.map((id) => byId("documents", id)).filter(Boolean))
      .concat(trReady(t.project_id).filter((d) => !(t.doc_ids || []).includes(d.id)));
    const line = (id) => (t.lines || []).find((l) => l.id === id) || { copies: "1 PDF", remark: "" };
    const rows = pool.map((d) => { const on = (t.doc_ids || []).includes(d.id), lk = fixed(d);
      return `<tr data-id="${esc(d.id)}"><td><input type="checkbox" class="tr-on" ${on ? "checked" : ""} ${lk ? "disabled title=\"The client has answered: it stays on this transmittal\"" : ""}></td><td><b>${esc(d.doc_no)}</b></td><td>${esc(d.revision)}</td><td>${esc(d.title)}${lk ? ` <span class="dst c${esc(d.client_status || "W")}">${esc(d.client_status || "")}</span>` : ""}</td>
        <td><input class="tr-cp" value="${esc(line(d.id).copies)}" aria-label="Copies"></td><td><input class="tr-rm" value="${esc(line(d.id).remark)}" aria-label="Remarks"></td></tr>`; }).join("");
    const inp = (n, l, v, req) => `<label class="field"><span>${esc(l)}${req ? " *" : ""}</span><input name="${n}" value="${esc(v || "")}"></label>`;
    const html = `<div class="trletter">
      <div class="trl-head"><div><b>${esc(existing ? existing.no : "TR-" + String(p.code || "GID").replace(/^GID-/, "") + "-…")}</b><small>${esc((p.code || "") + " · " + (p.name || ""))}</small></div><span class="dst cR">${existing ? "Edit" : "Draft"}</span></div>
      <div class="trl-grid">${inp("to_name", "To (client / consultant)", t.to_name, true)}${inp("attn", "Attention", t.attn)}
        <label class="field"><span>Purpose</span><select name="purpose">${TR_PURPOSES.map((x) => `<option${x === t.purpose ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></label>${inp("subject", "Subject", t.subject, true)}</div>
      <label class="field"><span>Letter text</span><textarea name="body" rows="7">${esc(t.body || "")}</textarea></label>
      <div class="field"><span>Drawings (untick to take one off; copies and remarks print on the letter)</span><div class="tscroll"><table class="list trl-t"><thead><tr><th></th><th>Drawing no.</th><th>Rev</th><th>Title</th><th>Copies</th><th>Remarks</th></tr></thead><tbody>${rows}</tbody></table></div></div>
      <label class="field"><span>Note (under the list, optional)</span><textarea name="note" rows="2">${esc(t.note || "")}</textarea></label></div>
      <div class="form-actions"><button class="btn" data-act="${act(modalBack)}">${existing ? "Cancel" : "Back"}</button><button class="btn primary" data-act="${act(() => trSave(u, t, existing))}">${existing ? "Save changes" : "Submit and make PDF"}</button></div>`;
    openModal(existing ? "Edit transmittal " + existing.no : "Transmittal letter (draft)", html, (m) => {
      const pu = m.querySelector('[name="purpose"]'), bo = m.querySelector('[name="body"]'), su = m.querySelector('[name="subject"]');
      pu.addEventListener("change", () => { const n = m.querySelectorAll(".tr-on:checked").length;
        if (bo.value === trBody(t.purpose, n) || !bo.value.trim()) bo.value = trBody(pu.value, n);
        if (su.value === trSubject(p, t.purpose) || !su.value.trim()) su.value = trSubject(p, pu.value); t.purpose = pu.value; });
    });
  }
  async function trSave(u, t, existing) {
    if (!isDC(me())) return toast(RULE_MSG.notYours, true);
    const m = $("#modal"); if (!m) return; const val = (n) => (m.querySelector(`[name="${n}"]`) || {}).value || "";
    const picked = [...m.querySelectorAll(".trl-t tbody tr")].filter((tr) => tr.querySelector(".tr-on").checked).map((tr) => ({ id: tr.dataset.id, copies: tr.querySelector(".tr-cp").value.trim() || "1 PDF", remark: tr.querySelector(".tr-rm").value.trim() }));
    if (!val("to_name").trim()) return toast("Write who it goes to.", true);
    if (!val("subject").trim()) return toast("Write the subject.", true);
    if (!picked.length) return toast("Tick at least one drawing.", true);
    const ids = picked.map((x) => x.id), rec = { to_name: val("to_name").trim(), attn: val("attn").trim(), purpose: val("purpose"), subject: val("subject").trim(), body: val("body"), note: val("note"), doc_ids: ids, lines: picked };
    try {
      if (!existing) {
        const p = byId("projects", t.project_id) || {}, n = db.transmittals.filter((x) => x.project_id === t.project_id).length + 1;
        const no = "TR-" + String(p.code || "GID").replace(/^GID-/, "") + "-" + String(n).padStart(3, "0");
        const saved = await save("transmittals", Object.assign({ project_id: t.project_id, no, sent_on: today(), created_by: u.id }, rec), "Transmittal " + no + " · " + ids.length + " drawings");
        for (const id of ids) await trSend(id, no, u);
        closeAllModals(); render(); toast("Transmittal " + no + " sent");
        setTimeout(() => transmittalPdf(saved || db.transmittals.find((x) => x.no === no)), 300);
      } else {
        const cur = byId("transmittals", existing.id) || existing, before = cur.doc_ids || [];
        for (const id of before.filter((x) => !ids.includes(x))) { const d = byId("documents", id); if (d && d.status === "Issued" && !d.client_status && d.transmittal_no === cur.no) await trUnsend(d); }
        for (const id of ids.filter((x) => !before.includes(x))) await trSend(id, cur.no, u);
        await patch("transmittals", cur.id, Object.assign(rec, { edited_at: nowIso(), edited_by: u.id }), "Transmittal " + cur.no + " edited");
        closeAllModals(); render(); toast("Transmittal " + cur.no + " saved"); openTransmittal(byId("transmittals", cur.id));
      }
    } catch (e) { toast((e && e.message) || String(e), true); }
  }
  const canTr = (u) => isDC(u);
  function openTransmittal(t) {
    if (!t) return; const u = me(), docs = trLines(t).map((l) => Object.assign({ d: byId("documents", l.id) }, l)).filter((x) => x.d);
    const acts = [btn("Make PDF", () => transmittalPdf(byId("transmittals", t.id) || t), "primary")];
    if (canTr(u) && !t.removed_at) {
      acts.push(btn("Edit", () => trEditor(u, JSON.parse(JSON.stringify(byId("transmittals", t.id) || t)), byId("transmittals", t.id) || t)));
      acts.push(btn("Delete", () => confirmAction("Delete transmittal " + t.no, [{ name: "reason", label: "Why delete it?", type: "textarea", required: true }], async (v) => {
        if (!canTr(me())) return toast(RULE_MSG.notYours, true);
        const cur = byId("transmittals", t.id) || t;
        for (const id of cur.doc_ids || []) { const d = byId("documents", id); if (d && d.status === "Issued" && !d.client_status && d.transmittal_no === cur.no) await trUnsend(d); }
        await patch("transmittals", cur.id, { removed_at: nowIso(), removed_by: u.id, removed_reason: v.reason }, "Transmittal " + cur.no + " deleted: " + v.reason);
        closeAllModals(); render();
      }, "Delete")));
    }
    detail("Transmittal " + t.no, [["Project", esc(projLabel(t.project_id))], ["Date", fmtDate(t.sent_on)], ["To", esc(t.to_name)], t.attn ? ["Attention", esc(t.attn)] : null, ["Purpose", esc(t.purpose)], t.subject ? ["Subject", esc(t.subject)] : null,
      ["Made by", esc(staffName(t.created_by))], t.edited_at ? ["Last edited", esc(fmtDate(String(t.edited_at).slice(0, 10)) + " · " + staffName(t.edited_by))] : null, t.removed_at ? ["Deleted", `<span class="late">${esc(staffName(t.removed_by) + ": " + (t.removed_reason || ""))}</span>`] : null].filter(Boolean), acts.join(""),
      `<div class="tscroll"><table class="list"><thead><tr><th>Drawing no.</th><th>Rev</th><th>Title</th><th>Copies</th><th>Remarks</th><th>Now</th></tr></thead><tbody>${docs.map((x) => `<tr><td><b>${esc(x.d.doc_no)}</b></td><td>${esc(x.d.revision)}</td><td>${esc(x.d.title)}</td><td>${esc(x.copies)}</td><td>${esc(x.remark)}</td><td>${docStageBadge(x.d)}</td></tr>`).join("")}</tbody></table></div>`);
  }
  async function transmittalPdf(t, lang) {
    if (!t) return; lang = lang || "en"; ensureWrCss();
    const p = byId("projects", t.project_id) || {}, lines = trLines(t), docs = lines.map((l) => byId("documents", l.id)).filter(Boolean), by = byId("staff", t.created_by) || {}, ln = (d) => lines.find((l) => l.id === d.id) || {};
    const cell = "border:1px solid #d6e0d8;padding:6px 8px;font-size:11px;text-align:left";
    await makePdf({ lang, no: t.no, fileName: t.no + ".pdf",
      head: `<div class="rp-top">${pdfLogo()}<div class="rp-title"><h1>TRANSMITTAL</h1><small>No. ${esc(t.no)}</small></div></div>`,
      mini: (x) => `<div class="rp-mini"><span><b>${x}</b> · ${esc(p.code || "")} ${esc(p.name || "")}</span><span>${esc(t.no)}</span></div>`, contTitle: "Transmittal (continued)", photoTitle: "", photos: [],
      blocks: [`<div class="wr-info">${[["Project", esc((p.name || "") + " (" + (p.code || "") + ")")], ["To", esc(t.to_name)], t.attn ? ["Attention", esc(t.attn)] : null, ["Date", esc(fmtDate(t.sent_on))], ["Purpose", esc(t.purpose)], ["From", esc((by.name || "") + (by.title ? ", " + by.title : ""))], ["Drawings", String(docs.length)]].filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</div>`,
        t.subject ? `<p style="margin:14px 0 6px;font-size:12px"><b>Subject: ${esc(t.subject)}</b></p>` : "",
        t.body ? `<div style="font-size:11px;line-height:1.55;margin-bottom:8px">${esc(t.body).split(/\n{2,}/).map((x) => `<p style="margin:0 0 7px">${x.replace(/\n/g, "<br>")}</p>`).join("")}</div>` : "",
        `<table style="width:100%;border-collapse:collapse;margin-top:10px"><thead><tr>${["No.", "Drawing no.", "Title", "Discipline", "Rev", "Copies", "Remarks"].map((h) => `<th style="${cell};background:#1f6b3a;color:#fff">${h}</th>`).join("")}</tr></thead><tbody>${docs.map((d, i) => `<tr><td style="${cell}">${i + 1}</td><td style="${cell}"><b>${esc(d.doc_no)}</b></td><td style="${cell}">${esc(d.title)}</td><td style="${cell}">${esc(d.discipline || "")}</td><td style="${cell}">${esc(d.revision)}</td><td style="${cell}">${esc(ln(d).copies || "1 PDF")}</td><td style="${cell}">${esc(ln(d).remark || "")}</td></tr>`).join("")}</tbody></table>`,
        t.note ? `<p class="wr-p" style="margin-top:10px"><b>Note:</b> ${esc(t.note)}</p>` : "",
        `<div style="display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:40px;font-size:11px"><div>Sent by (GID)<br><br><br>____________________________<br>${esc(by.name || "")}</div><div>Received by (client)<br><br><br>____________________________<br>Name, signature and date</div></div>`].filter(Boolean),
      footLeft: "Green In Design Co., Ltd · Structure · Architecture · MEP · ELV", pageLabel: (a, b) => "Page " + a + " of " + b });
  }
  // ----- register export (Excel) -----
  async function exportRegister(rows) {
    try {
      await loadScript(XLSX_LIB);
      const aoa = [["Project", "Drawing no.", "Title", "Type", "Discipline", "Rev", "Times revised", "Client status", "Uploaded for client", "Client answer date", "Days with client", "Client comments", "Revise reason", "Transmittal", "Owner"]]
        .concat(rows.map((d) => [repLabel(d), d.doc_no, d.title, d.doc_type || "", d.discipline || "", Number(d.revision) || 0, docMaxRev(d), docStage(d)[0], d.sent_at || "", d.client_date || "", docDaysWithClient(d) == null ? "" : docDaysWithClient(d), d.client_comment || "", d.revise_reason || "", d.transmittal_no || "", staffName(d.owner_id)]));
      const ws = window.XLSX.utils.aoa_to_sheet(aoa), wb = window.XLSX.utils.book_new(); ws["!cols"] = aoa[0].map((h, i) => ({ wch: [18, 14, 34, 12, 14, 5, 8, 26, 12, 12, 8, 40, 14, 16, 20][i] }));
      window.XLSX.utils.book_append_sheet(wb, ws, "Document register");
      window.XLSX.writeFile(wb, "GID-drawing-register-" + today() + ".xlsx");
    } catch (e) { toast("Could not make the Excel file: " + ((e && e.message) || e), true); }
  }
  // ----- design quality (Head of Design, MD, DC) -----
  function docQuality(u) {
    const groups = new Map(); db.documents.filter((d) => inScope(u, d.project_id)).forEach((d) => { const k = d.project_id + "|" + String(d.doc_no).toUpperCase(); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(d); });
    const G = [...groups.values()].map((s) => s.sort((a, b) => Number(a.revision) - Number(b.revision))).filter((s) => s.some((x) => x.client_status));
    const first = (s) => s.find((x) => x.client_status); // the first answer the client gave
    const ftOk = (s) => { const f = first(s); return f && Number(f.revision) === Number(s[0].revision) && (clientOk(f) || f.revise_reason === "Client change"); };
    const mistakes = (s) => s.filter((x) => ["C", "D"].includes(x.client_status) && x.revise_reason === "GID mistake").length;
    const days = G.flatMap((s) => s.filter((x) => x.client_status && x.sent_at && x.client_date).map((x) => Math.max(0, dayIdx(x.client_date) - dayIdx(x.sent_at))));
    const pct = (a, b) => b ? Math.round(a * 100 / b) + "%" : "—";
    const per = new Map(); G.forEach((s) => { const o = s[0].owner_id || "?"; if (!per.has(o)) per.set(o, []); per.get(o).push(s); });
    const rows = [...per.entries()].map(([o, list]) => ({ o, n: list.length, ft: list.filter(ftOk).length, rev: list.reduce((a, s) => a + Math.max(0, ...s.map((x) => Number(x.revision) || 0)), 0) / list.length, mis: list.reduce((a, s) => a + mistakes(s), 0), cc: list.reduce((a, s) => a + s.filter((x) => x.revise_reason === "Client change").length, 0) })).sort((a, b) => b.n - a.n);
    const kp = (l, v, s) => `<div class="apk"><small>${esc(l)}</small><b>${v}</b><span>${esc(s)}</span></div>`;
    return `<section class="card"><h2>Design quality</h2><p class="muted small">From the client's answers. A revision the client asked for because they changed their mind ("Client change") is not counted against the designer.</p>
      <div class="apks sc4" style="grid-template-columns:repeat(4,minmax(0,1fr))">${kp("First-time approval", pct(G.filter(ftOk).length, G.length), "approved at the first submission")}${kp("Avg. revisions", G.length ? (G.reduce((a, s) => a + Math.max(0, ...s.map((x) => Number(x.revision) || 0)), 0) / G.length).toFixed(1) : "—", "per drawing")}
        ${kp("Avg. client time", days.length ? (days.reduce((a, b) => a + b, 0) / days.length).toFixed(1) + " d" : "—", "from upload to answer")}${kp("GID mistakes", String(G.reduce((a, s) => a + mistakes(s), 0)), "revisions caused by GID")}</div>
      ${table([{ label: "Designer", get: (r) => `<b>${esc(staffName(r.o))}</b>` }, { label: "Drawings answered", get: (r) => esc(r.n) }, { label: "First-time approved", get: (r) => bar(Math.round(r.ft * 100 / r.n)) + `<small>${pct(r.ft, r.n)}</small>` },
        { label: "Avg. revisions", get: (r) => esc(r.rev.toFixed(1)) }, { label: "Client changes", get: (r) => esc(r.cc) }, { label: "GID mistakes", get: (r) => r.mis ? `<b style="color:var(--bad)">${r.mis}</b>` : "0" }], rows, null)}</section>`;
  }
  const docSent = (d) => !!d.sent_at || ["Issued", "Superseded"].includes(d.status);
  const canEditDocDetails = (u, d) => !!u && d.status !== "Superseded" && (isDC(u) || (canEditDoc(u, d) && ["Draft", "In review"].includes(d.status)));
  function editDocDetails(u, d) {
    const cur = byId("documents", d.id) || d, numOk = !docSent(cur) && docSiblings(cur).length === 1;
    formModal("Edit details · " + cur.doc_no + " rev " + cur.revision, [
      numOk ? { name: "doc_no", label: "Number", required: true, value: cur.doc_no } : null,
      { name: "title", label: "Title", required: true, value: cur.title },
      { name: "doc_type", label: "Type", type: "select", options: docChoices("doc_type", DOC_TYPES), value: cur.doc_type },
      { name: "doc_type_other", label: "Type (type your own)" },
      { name: "discipline", label: "Discipline", type: "select", options: docChoices("discipline", DOC_DISCS), value: cur.discipline },
      { name: "discipline_other", label: "Discipline (type your own)" },
      { name: "due_date", label: "Due", type: "date", value: cur.due_date || "" },
      { name: "notes", label: "Comments", type: "textarea", value: cur.notes || "" }
    ].filter(Boolean), async (v) => {
      const now = byId("documents", d.id) || cur;
      if (!canEditDocDetails(me(), now)) throw new Error(RULE_MSG.notYours);
      for (const k of ["doc_type", "discipline"]) { if (v[k] === DOC_OTHER) { v[k] = String(v[k + "_other"] || "").trim().replace(/\s+/g, " "); if (!v[k]) throw new Error("Type the " + (k === "doc_type" ? "type" : "discipline") + "."); } delete v[k + "_other"]; }
      if (v.doc_no !== undefined) {
        v.doc_no = String(v.doc_no || "").trim().toUpperCase();
        if (docSent(now) || docSiblings(now).length > 1) delete v.doc_no;
        else if (v.doc_no !== String(now.doc_no).toUpperCase() && db.documents.some((x) => x.id !== now.id && x.project_id === now.project_id && String(x.doc_no).trim().toUpperCase() === v.doc_no)) throw new Error(v.doc_no + " already exists on this project. Choose another number.");
      }
      const changed = Object.keys(v).filter((k) => String(v[k] || "") !== String(now[k] || ""));
      if (!changed.length) return;
      const names = { doc_no: "number", title: "title", doc_type: "type", discipline: "discipline", due_date: "due date", notes: "comments" };
      await patch("documents", now.id, v, now.doc_no + " rev " + now.revision + " details changed: " + changed.map((k) => names[k] || k).join(", "));
      toast("Saved");
    }, "Save", { onReady: (m) => { wireDocOther(m); } });
  }
  function openDoc(d) {
    const u = me(); const acts = []; const go2 = async (status, summary, extra) => { await patch("documents", d.id, Object.assign({ status }, extra || {}), summary); closeModal(); render(); toast("Saved"); };
    const edit = canEditDoc(u, d);
    const sameNo = db.documents.filter((x) => x.project_id === d.project_id && x.doc_no === d.doc_no);
    const maxRev = Math.max.apply(null, sameNo.map((x) => Number(x.revision) || 0));
    if (edit && d.status === "Draft") {
      acts.push(btn(d.file_url ? "Replace PDF" : "Upload PDF", () => formModal("Upload PDF · " + d.doc_no + " rev " + d.revision, [{ name: "file", label: "Drawing PDF", type: "pdf", required: true }],
        async (v) => { const url = await storeFile(v.file, v.file_name || d.doc_no + ".pdf"); await patch("documents", d.id, { file_url: url, file_name: v.file_name }, "PDF uploaded for " + d.doc_no); toast("PDF uploaded"); })));
    }
    if (d.status === "Draft" && edit) acts.push(btn("Send for approval", () => { if (!d.file_url) return toast("Upload the PDF before sending for approval.", true); go2("In review", d.doc_no + " sent for approval", { progress: Math.max(80, Number(d.progress) || 0) }); }, "primary"));
    if (d.status === "In review" && canReviewDoc(u, d)) {
      acts.push(btn("Return with comments", () => !canReviewDoc(me(), byId("documents", d.id) || d) ? toast(RULE_MSG.notYours, true) : confirmAction("Return " + d.doc_no, [{ name: "notes", label: "Comments", type: "textarea", required: true }], (v) => patch("documents", d.id, { status: "Draft", notes: v.notes }, d.doc_no + " returned"))));
      if (docAuthor(d) === u.id && !boss(u)) acts.push(`<p class="muted small">${esc(RULE_MSG.ownDoc)}</p>`);
      else acts.push(btn("Approve", () => { const cur = byId("documents", d.id) || d; if (docAuthor(cur) === me().id && !boss(me())) return toast(RULE_MSG.ownDoc, true); if (!canReviewDoc(me(), cur)) return toast(RULE_MSG.notYours, true); go2("Approved", d.doc_no + " approved", { progress: 100 }); }, "primary"));
    }
    if (d.status === "Approved" && isDC(u)) acts.push(btn("Upload for client", async () => {
      const newer = sameNo.find((x) => x.id !== d.id && x.status === "Issued" && Number(x.revision) > Number(d.revision));
      if (newer) return toast("Rev " + newer.revision + " of " + d.doc_no + " is already issued. An older revision cannot replace it.", true);
      for (const o of db.documents.filter((x) => x.project_id === d.project_id && x.doc_no === d.doc_no && x.id !== d.id && x.status === "Issued")) await patch("documents", o.id, { status: "Superseded" }, o.doc_no + " rev " + o.revision + " superseded");
      await go2("Issued", d.doc_no + " rev " + d.revision + " uploaded for the client", { sent_at: today(), sent_by: u.id });
    }, "primary"));
    // v66: on the newest uploaded revision the DC records the client's answer and uploads the next revision
    const newestOpen = !sameNo.some((x) => x.id !== d.id && Number(x.revision) > Number(d.revision) && x.status !== "Superseded");
    if (d.status === "Issued" && isDC(u) && newestOpen) {
      acts.push(btn(d.client_status ? "Change client answer" : "Client answer", () => clientAnswer(d), d.client_status ? "" : "primary"));
      if (d.client_status !== "A") acts.push(btn("Upload revision (rev " + (maxRev + 1) + ")", () => uploadRevision(d), ["C", "D"].includes(d.client_status) ? "primary" : ""));
    }
    const openNewer = sameNo.some((x) => x.id !== d.id && Number(x.revision) > Number(d.revision) && x.status !== "Superseded");
    if (d.status === "Issued" && edit && !isDC(u) && d.client_status !== "A" && Number(d.revision) === maxRev && !openNewer) acts.push(btn("Start new revision", () => formModal("New revision · " + d.doc_no + " rev " + (Number(d.revision) + 1), [{ name: "file", label: "Revised drawing PDF (can add later)", type: "pdf" }, { name: "notes", label: "What changed", type: "textarea" }],
      async (v) => {
        const url = v.file ? await storeFile(v.file, v.file_name || d.doc_no + ".pdf") : "";
        await save("documents", { project_id: d.project_id, doc_no: d.doc_no, title: d.title, discipline: d.discipline, doc_type: d.doc_type, revision: Number(d.revision) + 1, status: "Draft", owner_id: u.id, due_date: today(), notes: v.notes || "", file_url: url, file_name: v.file_name || "", progress: url ? 60 : 20 }, d.doc_no + " new revision");
        toast("Revision " + (Number(d.revision) + 1) + " created as Draft");
      })));
    // v71 (asked by Jack): Edit details. Before it goes to the client: number, title, type, discipline, due, comments by whoever can edit it.
    // After it was sent (or for the DC / MD / System Admin any time): title, type, discipline, due and comments; the number and project stay.
    if (canEditDocDetails(u, d)) acts.unshift(btn("Edit details", () => editDocDetails(u, d)));
    const trn = d.transmittal_no && (db.transmittals || []).find((t) => t.no === d.transmittal_no && !t.removed_at);
    const href = fileHref(d.file_url);
    detail(d.doc_no + " rev " + d.revision + " · " + d.title, [["Project", esc(repLabel(d))], ["Type", esc(d.doc_type)], ["Discipline", esc(d.discipline)],
      ["Owner", esc(staffName(d.owner_id))], ["Due", fmtDate(d.due_date)], ["Status", docStageBadge(d)],
      trn ? ["Transmittal", `<a href="#" data-act="${act(() => openTransmittal(trn))}">${esc(trn.no)} · ${esc(fmtDate(trn.sent_on))}</a>`] : null,
      d.status === "Issued" && !d.client_status ? ["With the client", esc(docDaysWithClient(d)) + " days" + (docDaysWithClient(d) >= DOC_WAIT_DAYS ? ' <span class="late">chase the client</span>' : "")] : null,
      d.client_comment ? ["Client comments", esc(d.client_comment)] : null, ["Comments", esc(d.notes)],
      ["File", href ? (d.status === "Superseded" ? `<button type="button" class="link" data-act="${act(() => openSuperseded(d))}">📄 Open PDF (marked SUPERSEDED)</button>` : `<a href="${esc(href)}" target="_blank" rel="noopener">📄 ${esc(d.file_name || "Open PDF")}</a>`) : '<span class="muted small">No PDF yet</span>']].filter(Boolean), acts.join(""),
      docSiteBanner(d) + (href && !isPhoneView() ? `<div class="pdfwrap${d.status === "Superseded" ? " sup" : ""}"><iframe class="pdf" src="${esc(href)}" title="PDF preview"></iframe></div>` : "") + (d.status === "Issued" || d.status === "Superseded" || sameNo.length > 1 ? docHistoryHtml(d) : ""));
  }

  // v67 (asked by Jack): document Type and Discipline lists = the standard ones + any typed before + "Other (type your own)"
  const DOC_TYPES = ["Drawing", "Shop drawing", "RFI", "Submittal", "Method statement", "Material approval", "Specification", "BOQ", "Report", "Transmittal"];
  const DOC_DISCS = ["Architecture", "Interior", "Structure", "Mechanical", "Electrical", "Plumbing", "Fire", "ELV", "Landscape", "Civil"];
  const DOC_OTHER = "__other";
  const docChoices = (k, base) => { const seen = new Set(base.map((x) => x.toLowerCase())), extra = [];
    db.documents.forEach((d) => { const x = String(d[k] || "").trim(); if (x && !seen.has(x.toLowerCase())) { seen.add(x.toLowerCase()); extra.push(x); } });
    return base.concat(extra.sort((a, b) => a.localeCompare(b))).map((x) => [x, x]).concat([[DOC_OTHER, "Other (type your own)…"]]); };
  function wireDocOther(m) {
    ["doc_type", "discipline"].forEach((k) => { const s = m.querySelector(`[name="${k}"]`), o = m.querySelector(`[name="${k}_other"]`), box = o && o.closest(".field");
      if (!s || !box) return; const upd = () => { box.style.display = s.value === DOC_OTHER ? "" : "none"; if (s.value === DOC_OTHER) o.focus(); }; s.addEventListener("change", upd); box.style.display = "none"; });
  }
  SCREENS.docs = (u) => {
    const pv = state.project; // v69: inside a project page (embedScreen) new documents and transmittals start on that project
    const site = siteOnly(u), dc = isDC(u), seesQ = dc || hasTag(u, "MD") || (hasTag(u, "HEAD") && isDesigner(u));
    const T = site ? { cur: "register", html: "" } : tabs("docs", [["register", "Document register"], ["transmittals", "Transmittals"]].concat(seesQ ? [["quality", "Design quality"]] : []));
    const intro = isDesigner(u) && !hasTag(u, "HEAD") ? "Drawings for the projects you are assigned to. Upload the checked PDF, then send it for approval."
      : site ? "The latest drawings uploaded by the Document Controller. Build only from drawings marked Approved for construction." : "Designer / DC uploads the checked drawing → PM, QS or MD approves → the Document Controller uploads it for the client → the client's answer A–D → revise until approved. Every revision is kept and counted.";
    if (T.cur === "transmittals") {
      const tr = liveTr().filter((t) => inScope(u, t.project_id)).filter(byProjectFilter).sort((a, b) => String(b.sent_on).localeCompare(String(a.sent_on)) || String(b.no).localeCompare(String(a.no)));
      return `<h1>Document Control</h1><p class="muted">${esc(intro)}</p>${T.html}${toolbar(u, { buttons: dc ? btn("New transmittal", () => newTransmittal(u, pv), "primary") : "" })}
        ${table([{ label: "No.", get: (t) => `<b>${esc(t.no)}</b>` }, { label: "Date", get: (t) => fmtDate(t.sent_on) }, { label: "Project", get: (t) => esc(projLabel(t.project_id)) }, { label: "To", get: (t) => esc(t.to_name) },
          { label: "Purpose", get: (t) => esc(t.purpose) }, { label: "Drawings", get: (t) => esc((t.doc_ids || []).map((id) => (byId("documents", id) || {}).doc_no).filter(Boolean).join(", ")) }], tr, (t) => openTransmittal(t))}`;
    }
    if (T.cur === "quality") return `<h1>Document Control</h1><p class="muted">${esc(intro)}</p>${T.html}${docQuality(u)}`;
    let rows = db.documents.filter((d) => inScope(u, d.project_id)).filter(byProjectFilter).filter((d) => matchSearch(d, ["doc_no", "title", "discipline", "client_comment"]));
    if (site) { const newest = new Map(); rows.filter((d) => d.status === "Issued").forEach((d) => { const k = d.project_id + "|" + String(d.doc_no).toUpperCase(); if (!newest.has(k) || Number(d.revision) > Number(newest.get(k).revision)) newest.set(k, d); }); rows = [...newest.values()]; }
    else if (!state.showAll) rows = rows.filter((d) => d.status !== "Superseded");
    const f = site ? "all" : state.tab.docf || "all", FIL = { all: () => true, client: (d) => d.status === "Issued" && !d.client_status, revise: (d) => d.status === "Issued" && ["C", "D"].includes(d.client_status), ok: (d) => d.status === "Issued" && clientOk(d), internal: (d) => ["Draft", "In review", "Approved"].includes(d.status) };
    const cnt = (k) => rows.filter(FIL[k]).length;
    const seg = site ? "" : `<div class="seg dseg">${[["all", "All"], ["internal", "Internal"], ["client", "With client"], ["revise", "Needs revision"], ["ok", "Approved"]].map(([k, l]) => `<button class="${f === k ? "on" : ""}" data-act="${act(() => { state.tab.docf = k; render(); })}">${esc(l)} ${cnt(k)}</button>`).join("")}</div>`;
    const shown = rows.filter(FIL[f] || FIL.all).sort((a, b) => String(a.doc_no).localeCompare(String(b.doc_no)) || b.revision - a.revision);
    const toggle = site ? `<span class="muted small">Latest uploaded revisions only</span>` : `<label class="chk"><input type="checkbox" data-change="showAll" ${state.showAll ? "checked" : ""}> Show superseded</label>`;
    const times = (d) => { const n = docMaxRev(d); return `<span class="rdots">${Array.from({ length: Math.min(n, 5) }, () => `<i class="${n >= 3 ? "hi" : ""}"></i>`).join("")}</span> ${n}${n >= 3 ? ' <span class="late">⚑ 3+</span>' : ""}`; };
    const wait = (d) => { const n = docDaysWithClient(d); return n == null ? "—" : `<b>${n} d</b>${n >= DOC_WAIT_DAYS ? ' <span class="late">late</span>' : ""}`; };
    const buttons = (can(u, "docs", "view") ? btn("Download register (Excel)", () => exportRegister(shown)) : "") + (dc && !site ? btn("New transmittal", () => newTransmittal(u, pv)) : "") + (can(u, "docs", "edit") && projectOptions(u).length ? btn("New document", () => formModal("New document", [
        { name: "project_id", label: "Project", type: "select", options: projectOptions(u), required: true, value: pv || state.project },
        { name: "doc_no", label: "Number", required: true, help: "Example: A-101 or RFI-008" }, { name: "title", label: "Title", required: true },
        { name: "doc_type", label: "Type", type: "select", options: docChoices("doc_type", DOC_TYPES) },
        { name: "doc_type_other", label: "Type (type your own)", placeholder: "Example: Shop drawing, BOQ, Specification" },
        { name: "discipline", label: "Discipline", type: "select", options: docChoices("discipline", DOC_DISCS) },
        { name: "discipline_other", label: "Discipline (type your own)", placeholder: "Example: Landscape, Signage, Lighting design" },
        { name: "due_date", label: "Due", type: "date", value: today() }, { name: "file", label: "PDF file (can add later)", type: "pdf" }
      ], async (v) => {
        v.doc_no = String(v.doc_no || "").trim().toUpperCase();
        // v67 (asked by Jack): Type and Discipline can be typed; a typed one is offered in the list next time
        for (const k of ["doc_type", "discipline"]) { if (v[k] === DOC_OTHER) { v[k] = String(v[k + "_other"] || "").trim().replace(/\s+/g, " "); if (!v[k]) throw new Error("Type the " + (k === "doc_type" ? "type" : "discipline") + "."); } delete v[k + "_other"]; }
        if (db.documents.some((x) => x.project_id === v.project_id && String(x.doc_no).trim().toUpperCase() === v.doc_no)) throw new Error(v.doc_no + " already exists on this project. Open it and use “Start new revision”, or choose another number.");
        const url = v.file ? await storeFile(v.file, v.file_name || v.doc_no + ".pdf") : ""; delete v.file;
        await save("documents", Object.assign(v, { revision: 0, status: "Draft", owner_id: u.id, notes: "", file_url: url, progress: url ? 50 : 10 }), "New document " + v.doc_no);
      }, "Save", { onReady: wireDocOther }), "primary") : "");
    return `<h1>Document Control</h1><p class="muted">${esc(intro)}</p>${T.html}${seg}
      ${toolbar(u, { extra: toggle, buttons })}
      ${table([{ label: "No.", get: (d) => `<b>${esc(d.doc_no)}</b>` + (d.file_url ? ' <span title="PDF attached">📄</span>' : "") }, { label: "Rev", get: (d) => `<b>Rev ${esc(d.revision)}</b>` }, { label: "Title", get: (d) => esc(d.title) },
        { label: "Project", get: (d) => esc(repLabel(d)) }].concat(site ? [{ label: "Use on site", get: (d) => clientOk(d) ? '<span class="dst cA">✓ Approved for construction</span>' : '<span class="dst cD">✗ Not approved yet</span>' }] : [
        { label: "Times revised", get: times }, { label: "Status", get: docStageBadge }, { label: "With client", get: wait }, { label: "Owner", get: (d) => esc(staffName(d.owner_id)) }]), shown, openDoc)}`;
  };

  // ---------- COST & CLAIMS ----------
  // v63 (asked by Jack): two kinds of client claim, IPC (progress) and Milestone (a % of the contract value);
  // QS sends the claim straight to Finance, who raises the invoice (no PM / MD steps). Claims already in the older steps
  // (QS checked, PM verified, MD approved) can be invoiced by Finance as they are.
  const CLAIM_FLOW = ["Draft", "Sent to Finance", "Invoiced", "Paid"];
  const CLAIM_FLOW_OLD = ["Draft", "QS checked", "PM verified", "MD approved", "Invoiced", "Paid"];
  const isMilestone = (c) => c && c.claim_type === "Milestone";
  const claimRef = (c) => (isMilestone(c) ? "Milestone " : "IPC ") + ((c && c.ipc_no) || "");
  const claimRefKm = (c) => (isMilestone(c) ? "ដំណាក់កាល " : "IPC ") + ((c && c.ipc_no) || "");
  const claimWhat = (c) => isMilestone(c) ? [c.milestone, c.pct != null && c.pct !== "" ? Number(c.pct) + "% of contract" : ""].filter(Boolean).join(" · ") : c.period || "";
  const milestonePctUsed = (pid, exceptId) => sum(db.claims.filter((c) => c.project_id === pid && isMilestone(c) && c.id !== exceptId && c.status !== "Cancelled"), (c) => Number(c.pct) || 0);
  function claimActionsFor(u, c) {
    const s = c.status;
    if (s === "Draft" && (groupsOf(u).includes("QS") || boss(u))) return ["Sent to Finance"];
    if (["Sent to Finance", "QS checked", "PM verified", "MD approved"].includes(s) && can(u, "finance", "admin")) return ["Invoiced"];
    return [];
  }
  // v63: New claim: IPC (period + amount) or Milestone (name + % of the contract value → amount); QS can send it to Finance at once
  function newClaim(u) {
    const extra = `<div class="nc-info muted small" id="nc-info"></div><label class="chk" style="margin-top:6px"><input type="checkbox" id="nc-send" checked> Send to Finance now (Finance raises the invoice)</label>`;
    formModal("New claim", [
      { name: "project_id", label: "Project", type: "select", options: projectOptions(u), required: true, value: state.project },
      { name: "claim_type", label: "Payment term", type: "select", options: [["IPC", "Progress claim (IPC)"], ["Milestone", "Milestone claim (% of contract)"]], value: "IPC" },
      { name: "period", label: "Period", value: new Date().toLocaleDateString("en-GB", { month: "short", year: "numeric" }) },
      { name: "milestone", label: "Milestone", placeholder: "Example: Advance payment / Structure complete / Handover" },
      { name: "pct", label: "Percentage of the contract value (%)", type: "number" },
      { name: "claimed", label: "Amount claimed (USD)", type: "number" }
    ], async (v) => {
      const ms = v.claim_type === "Milestone", p = byId("projects", v.project_id) || {}, cv = Number(p.contract_value) || 0;
      if (ms) {
        if (!String(v.milestone || "").trim()) throw new Error("Type the milestone name.");
        const pct = Number(v.pct); if (!(pct > 0 && pct <= 100)) throw new Error("Type a percentage between 0 and 100.");
        if (!cv) throw new Error("This project has no contract value. Set it first in the project's settings.");
        const used = milestonePctUsed(v.project_id); if (used + pct > 100.0001) throw new Error("Milestones would pass 100% of the contract (already " + used + "%).");
        v.pct = pct; v.claimed = Math.round(cv * pct) / 100; v.period = v.period || "";
      } else {
        if (!String(v.period || "").trim()) throw new Error("Type the period.");
        if (!(Number(v.claimed) > 0)) throw new Error("Type the amount claimed.");
        v.milestone = ""; v.pct = null;
      }
      const send = !!(document.getElementById("nc-send") || {}).checked, kind = ms ? "Milestone" : "IPC";
      const n = Math.max(0, ...db.claims.filter((c) => c.project_id === v.project_id && (c.claim_type || "IPC") === kind).map((c) => Number(c.ipc_no) || 0)) + 1;
      const hist = [{ at: nowIso(), by: u.id, action: "Created", note: "" }].concat(send ? [{ at: nowIso(), by: u.id, action: "Sent to Finance", note: "" }] : []);
      await save("claims", Object.assign(v, { claim_type: kind, ipc_no: n, certified: 0, status: send ? "Sent to Finance" : "Draft", history: hist }), "New " + claimRef({ claim_type: kind, ipc_no: n }) + " " + projLabel(v.project_id));
      toast(send ? "Claim sent to Finance" : "Claim saved as draft");
    }, "Save claim", { extraHtml: extra, onReady: (m) => {
      const f = (n) => m.querySelector(`[name="${n}"]`), box = (n) => f(n) && f(n).closest(".field");
      const info = m.querySelector("#nc-info");
      const upd = () => {
        const ms = f("claim_type").value === "Milestone", p = byId("projects", f("project_id").value) || {}, cv = Number(p.contract_value) || 0;
        box("period").style.display = ms ? "none" : ""; box("milestone").style.display = ms ? "" : "none"; box("pct").style.display = ms ? "" : "none";
        f("claimed").readOnly = ms;
        if (ms) { const used = milestonePctUsed(p.id), pct = Number(f("pct").value) || 0;
          f("claimed").value = cv && pct ? Math.round(cv * pct) / 100 : "";
          info.innerHTML = cv ? `Contract value <b>${money(cv)}</b> · milestones claimed so far <b>${used}%</b> · left <b>${Math.max(0, 100 - used)}%</b>` : '<span style="color:var(--bad)">This project has no contract value yet. Set it in the project\'s settings.</span>'; }
        else info.innerHTML = cv ? `Contract value <b>${money(cv)}</b>` : "";
        if (typeof translateNow === "function") translateNow(info);
      };
      ["claim_type", "project_id", "pct"].forEach((n) => { f(n).addEventListener("change", upd); f(n).addEventListener("input", upd); }); upd();
    } });
  }
  function openClaim(c) {
    const u = me(); const next = claimActionsFor(u, c)[0];
    const run = async (v) => {
      if (claimActionsFor(me(), byId("claims", c.id) || c)[0] !== next) throw new Error(next === "PM verified" ? RULE_MSG.notPM : RULE_MSG.notYours);
      const hist = (c.history || []).concat([{ at: nowIso(), by: u.id, action: next, note: v.note || "" }]);
      const p = { status: next, history: hist };
      if (next === "Invoiced") {
        p.certified = v.certified;
        const proj = byId("projects", c.project_id);
        await save("invoices", { inv_no: nextNo("invoices", "inv_no", "AR-"), direction: "Receivable", project_id: c.project_id, party: proj ? proj.client : "", source_type: "claim", source_id: c.id,
          amount: v.certified, due_date: new Date(Date.now() + 30 * 86400000).toLocaleDateString("en-CA"), status: "Unpaid", paid_at: null }, "Invoice for " + claimRef(c));
      }
      await patch("claims", c.id, p, projLabel(c.project_id) + " " + claimRef(c) + ": " + next);
    };
    const fields = next === "Invoiced" ? [{ name: "certified", label: "Amount certified by client (USD)", type: "number", value: c.claimed, required: true }, { name: "note", label: "Comment", type: "textarea" }] : [{ name: "note", label: "Comment", type: "textarea" }];
    const vos = db.variations.filter((v) => v.claim_id === c.id);
    const flow = ["QS checked", "PM verified", "MD approved"].includes(c.status) || (c.history || []).some((h) => ["QS checked", "PM verified"].includes(h.action)) ? CLAIM_FLOW_OLD : CLAIM_FLOW;
    detail(projLabel(c.project_id) + " · " + claimRef(c), [["Type", isMilestone(c) ? "Milestone claim" : "Progress claim (IPC)"], isMilestone(c) ? ["Milestone", esc(claimWhat(c))] : ["Period", esc(c.period)], ["Claimed", money(c.claimed)], vos.length ? ["Variations included", vos.map((v) => `<a href="#" data-act="${act(() => openVO(v))}">${esc(v.vo_no)}</a> ${money(v.amount)}`).join(" · ") + " = <b>" + money(sum(vos, (v) => v.amount)) + "</b>"] : null, ["Certified", c.certified ? money(c.certified) : ""], ["Status", badge(c.status)]],
      (next ? btn(next === "Invoiced" ? "Raise invoice" : next === "Sent to Finance" ? "Send to Finance" : "Mark " + next, () => confirmAction((next === "Sent to Finance" ? "Send to Finance" : next) + " · " + claimRef(c), fields, run), "primary") : "") + schedBtn(u, "claims", c, { type: "Progress claim", title: "Submit " + claimRef(c) + " · " + projLabel(c.project_id), all_day: true, start_time: "", end_time: "" }),
      `<h4>Route</h4><ol class="steps">${flow.map((s, i) => `<li class="${i <= flow.indexOf(c.status) ? "done" : ""}"><b>${esc(s)}</b></li>`).join("")}</ol>${historyHtml(c.history)}`);
  }

  // v29: BOQ budget: pick sections from the standard list or type your own, enter the cost amount of each; update any time.
  // A section taken off keeps its row (no budget) so its history and spending stay visible.
  // v72: read BOQ sections and amounts from an Excel / CSV file (SheetJS). Finds the description and amount columns by their
  // headings (Description / Section / Scope / Item, and Amount / Total / Budget / Cost), else guesses them; skips total / VAT lines;
  // a name that appears twice is added up.
  const boqNum = (v) => { if (typeof v === "number") return v; const t = String(v == null ? "" : v).replace(/[$,\s]/g, "").replace(/^\((.*)\)$/, "-$1"); return t && isFinite(Number(t)) ? Number(t) : NaN; };
  function boqFromSheetRows(all) {
    const rows = all.map((r) => (r || []).map((c) => (c == null ? "" : c)));
    const isText = (c) => typeof c === "string" && c.trim() && !isFinite(boqNum(c));
    const NAME = /descr|section|scope|work|item\s*name|particular|^item$|^name$/i, AMT = /amount|total|budget|cost|price|value|usd/i, SKIP_AMT = /unit\s*(rate|price)|rate|qty|quantity/i;
    let hr = -1, nc = -1, ac = -1;
    for (let i = 0; i < Math.min(rows.length, 40) && hr < 0; i++) {
      const r = rows[i].map((c) => String(c).trim());
      const pri = [/descr|particular/i, /section|scope|work/i, /^name$|item\s*name/i, /^item$/i], n = pri.reduce((f, re) => (f >= 0 ? f : r.findIndex((c) => re.test(c))), -1), amts = r.map((c, j) => (AMT.test(c) && !SKIP_AMT.test(c) ? j : -1)).filter((j) => j >= 0 && j !== n);
      if (n >= 0 && amts.length) { hr = i; nc = n; ac = amts.find((j) => /total|amount/i.test(r[j])) ?? amts[amts.length - 1]; }
    }
    if (hr < 0) { // no headings: the most text column is the name, the right-most mostly-number column is the amount
      const w = Math.max(0, ...rows.map((r) => r.length)), tx = [], nu = [];
      for (let j = 0; j < w; j++) { tx[j] = rows.filter((r) => isText(r[j])).length; nu[j] = rows.filter((r) => isFinite(boqNum(r[j])) && boqNum(r[j]) > 0).length; }
      nc = tx.indexOf(Math.max(...tx)); const best = Math.max(...nu.map((v, j) => (j === nc ? 0 : v)));
      ac = best ? nu.map((v, j) => (j !== nc && v === best ? j : -1)).filter((j) => j >= 0).pop() : -1;
    }
    if (nc < 0 || ac < 0) return [];
    const SKIP = /^(grand\s*)?total\b|sub[\s-]*total|^total\s|\bvat\b|\btax\b|^sum\b|carried\s*(forward|to)|brought\s*forward/i, out = new Map();
    // a detailed BOQ: section title row (no amount) → item lines → "Sub-total" row. Then the sections are the sub-totals.
    const GRAND = /grand\s*total|\bvat\b|\btax\b|total\s*(contract|project|amount|cost)\b|net\s*total/i, SUB = /sub[\s-]*total|^total\b|total\s*(of|for)\b|section\s*total/i;
    let head = "";
    const subs = new Map();
    rows.slice(hr + 1).forEach((r) => {
      const txt = r.slice(0, ac).filter((c) => isText(c)).map((c) => String(c).trim()), a = boqNum(r[ac]), label = (String(r[nc] || "").trim() || txt[0] || "").replace(/\s+/g, " ");
      if (!txt.length) return;
      if (!(isFinite(a) && a !== 0)) { if (!SUB.test(label) && !GRAND.test(label)) head = label.replace(/^(total\s*(of|for)?\s*)/i, ""); return; }
      if (SUB.test(label) && !GRAND.test(label)) { const rest = label.replace(/^(sub[\s-]*total|total)\s*(of|for)?[\s:–-]*/i, "").trim(); let nm = rest.length > 3 ? rest : head || rest; if (nm) { const k = nm.toLowerCase(), cur = subs.get(k); subs.set(k, { name: cur ? cur.name : nm, amount: Math.round(((cur ? cur.amount : 0) + a) * 100) / 100 }); } }
    });
    if (subs.size >= 2) return [...subs.values()];
    rows.slice(hr + 1).forEach((r) => {
      let name = String(r[nc] || "").trim();
      if (!name) { const t = r.slice(0, ac).find((c) => isText(c)); name = t ? String(t).trim() : ""; }
      const a = boqNum(r[ac]); name = name.replace(/\s+/g, " ");
      if (!name || !isFinite(a) || a <= 0 || SKIP.test(name)) return;
      const k = name.toLowerCase(), cur = out.get(k); out.set(k, { name: cur ? cur.name : name, amount: Math.round(((cur ? cur.amount : 0) + a) * 100) / 100 });
    });
    return [...out.values()];
  }
  async function boqFromFile(file) {
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) throw new Error("Choose an Excel (.xlsx, .xls) or CSV file.");
    await loadScript(XLSX_LIB);
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const names = wb.SheetNames.slice().sort((a, b) => (/summary|recap|sum/i.test(b) ? 1 : 0) - (/summary|recap|sum/i.test(a) ? 1 : 0));
    for (const n of names) { const rows = boqFromSheetRows(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" })); if (rows.length) return { rows, sheet: wb.SheetNames.length > 1 ? n : "" }; }
    return { rows: [], sheet: "" };
  }
  function setBudget(u, p) {
    if (!canSetBudget(u)) return toast("Only QS or the MD can set the budget", true);
    const cur = boqRows(p.id).filter((c) => c.budget != null && c.budget !== "");
    const start = cur.length ? cur.map((c) => ({ name: c.category, amount: c.budget })) : BOQ_DEFAULT.map((n) => ({ name: n, amount: "" }));
    const row = (r) => `<div class="bq-row"><input class="bq-name" list="boq-sections" value="${esc(r.name || "")}" placeholder="Pick or type a section" aria-label="BOQ section" autocomplete="off">
      <input class="bq-amt" type="number" min="0" step="any" inputmode="decimal" value="${esc(r.amount == null ? "" : r.amount)}" placeholder="Cost amount (USD)" aria-label="Cost amount (USD)">
      <button type="button" class="btn small bq-rm" aria-label="Remove section">×</button></div>`;
    const extra = `<datalist id="boq-sections">${BOQ_DEFAULT.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
      <div class="bq-head" aria-hidden="true"><span>BOQ section</span><span>Cost amount (USD)</span><span></span></div>
      <div class="bq-rows">${start.map(row).join("")}</div>
      <div class="mt-tools"><button type="button" class="btn small" id="bq-add">+ Add section</button><button type="button" class="btn small" id="bq-xl">Upload Excel</button><input type="file" id="bq-file" accept=".xlsx,.xls,.csv" hidden></div>
      <p class="bq-note muted small" id="bq-note" hidden></p>
      <p class="bq-total">Total budget: <b id="bq-tot">${money(sum(start, (r) => Number(r.amount) || 0))}</b></p>
      <p class="muted small">Pick a standard section or type your own name. Leave a line out to remove it: what was already spent on it still shows.</p>`;
    formModal("BOQ budget · " + p.code, [], async () => {
      if (!canSetBudget(me())) throw new Error("Only QS or the MD can set the budget.");
      const m = document.getElementById("mform");
      const rows = [...m.querySelectorAll(".bq-row")].map((r) => ({ name: r.querySelector(".bq-name").value.trim().replace(/\s+/g, " "), amount: r.querySelector(".bq-amt").value }))
        .filter((r) => r.name || r.amount !== "");
      if (rows.some((r) => !r.name)) throw new Error("Give every amount a section name.");
      if (rows.some((r) => r.name === NO_SECTION)) throw new Error("Choose another name for this section.");
      if (rows.some((r) => r.amount === "" || !(Number(r.amount) >= 0))) throw new Error("Enter the cost amount for every section.");
      const low = rows.map((r) => r.name.toLowerCase());
      if (low.some((n, i) => low.indexOf(n) !== i)) throw new Error("A section is listed twice.");
      const all = boqRows(p.id), changes = [];
      for (const r of rows) {
        const ex = all.find((c) => String(c.category).toLowerCase() === r.name.toLowerCase());
        if (!ex) { await save("cost_lines", { project_id: p.id, category: r.name, budget: Number(r.amount), actual: 0 }, p.code + " BOQ section added: " + r.name + " " + money(r.amount)); changes.push(r.name); }
        else if (Number(ex.budget) !== Number(r.amount) || ex.budget == null || ex.category !== r.name) { await patch("cost_lines", ex.id, { category: r.name, budget: Number(r.amount) }, p.code + " BOQ " + r.name + ": " + (ex.budget == null ? "added back" : money(ex.budget) + " → " + money(r.amount))); changes.push(r.name); }
      }
      for (const c of all.filter((c) => c.budget != null && c.budget !== "" && !low.includes(String(c.category).toLowerCase()))) { await patch("cost_lines", c.id, { budget: null }, p.code + " BOQ section removed: " + c.category); changes.push(c.category); }
      const total = sum(rows, (r) => Number(r.amount));
      if (Number(p.budget) !== total) await patch("projects", p.id, { budget: total }, p.code + " cost budget " + money(total));
      toast(changes.length ? "Budget saved" : "No changes");
    }, "Save budget", { extraHtml: extra, onReady: (m) => {
      m.querySelector(".modal").classList.add("wide");
      const box = m.querySelector(".bq-rows"), tot = m.querySelector("#bq-tot");
      const recalc = () => { tot.textContent = money(sum([...box.querySelectorAll(".bq-amt")], (i) => Number(i.value) || 0)); };
      box.addEventListener("input", recalc);
      box.addEventListener("click", (e) => { const b = e.target.closest(".bq-rm"); if (!b) return; e.preventDefault(); b.closest(".bq-row").remove(); recalc(); });
      // v72 (asked by Jack): Upload Excel fills the sections and amounts; the QS checks and edits them, then saves as before
      const fi = m.querySelector("#bq-file"), note = m.querySelector("#bq-note");
      m.querySelector("#bq-xl").addEventListener("click", (e) => { e.preventDefault(); fi.value = ""; fi.click(); });
      fi.addEventListener("change", async () => {
        const f = fi.files && fi.files[0]; if (!f) return;
        try {
          note.hidden = false; note.textContent = "Reading " + f.name + "…";
          const got = await boqFromFile(f);
          if (!got.rows.length) { note.textContent = "No sections with amounts were found in " + f.name + ". Check the file has a description column and an amount column."; return; }
          box.innerHTML = got.rows.map(row).join(""); if (typeof translateNow === "function") translateNow(box); recalc();
          note.textContent = "Filled " + got.rows.length + " sections from " + f.name + (got.sheet ? " (sheet " + got.sheet + ")" : "") + ". Check and edit them, then press Save budget." + (got.rows.length > 25 ? " Many lines: keep only the BOQ sections." : "");
          if (typeof translateNow === "function") translateNow(note);
        } catch (err) { note.hidden = false; note.textContent = "Could not read the file: " + ((err && err.message) || err); }
      });
      m.querySelector("#bq-add").addEventListener("click", (e) => { e.preventDefault(); box.insertAdjacentHTML("beforeend", row({})); const r = box.lastElementChild; if (typeof translateNow === "function") translateNow(r); r.querySelector(".bq-name").focus(); });
    } });
  }
  // v29: QS adds an expense (amount and note); it goes to Finance as a bill linked to the supplier or subcontractor
  function addExpense(u, pid) {
    if (!canAddExpense(u)) return toast("Only QS can add an expense", true);
    formModal("Add expense", [
      { name: "project_id", label: "Project", type: "select", options: projectOptions(u), required: true, value: pid || state.project },
      { name: "cost_category", label: "BOQ section", type: "select", options: sectionOptions(pid || state.project).map((o) => [o === NO_SECTION ? "" : o, o]) },
      { name: "pay_to", label: "Paid to", type: "select", options: partyOptions().concat([["other", "Someone else (write the name)"]]), required: true },
      { name: "other_name", label: "Name (if someone else)", help: "Only when it is not a supplier or subcontractor, for example a labour team." },
      { name: "amount", label: "Amount (USD)", type: "number", required: true },
      { name: "due_date", label: "Date", type: "date", value: today() },
      { name: "note", label: "Note", type: "textarea", required: true }
    ], async (v) => {
      if (!canAddExpense(me())) throw new Error("Only QS can add an expense.");
      if (!(Number(v.amount) > 0)) throw new Error("Enter the amount.");
      if (!v.project_id) throw new Error("Choose the project.");
      const t = String(v.pay_to || ""), sup = t.startsWith("sup:") ? t.slice(4) : "", sub = t.startsWith("sub:") ? t.slice(4) : "";
      const party = sup ? supplierName(sup) : sub ? (byId("subcontractors", sub) || {}).name : String(v.other_name || "").trim();
      if (!party) throw new Error("Choose who was paid, or write the name.");
      const r = await save("invoices", { inv_no: nextNo("invoices", "inv_no", "AP-"), direction: "Payable", project_id: v.project_id, party, source_type: "manual", source_id: "",
        supplier_id: sup, sub_id: sub, cost_category: v.cost_category, note: v.note, created_by: u.id, amount: Number(v.amount), due_date: v.due_date || today(), status: "Unpaid", paid_at: null },
        "Expense added by QS: " + party + " " + money(v.amount));
      toast(r.inv_no + " sent to Finance to pay");
    }, "Add expense", { onReady: (m) => wireSections(m) });
  }
  // v29: what makes up one cost line
  function openCostLine(u, p, l) {
    const names = boqSections(p.id), inLine = (x) => (l.category === NO_SECTION ? !names.includes(x) : x === l.category);
    const bills = projectBills(p.id).filter((i) => inLine(billCat(i))).sort((a, b) => String(b.due_date).localeCompare(String(a.due_date)));
    const pos = db.purchase_orders.filter((o) => o.project_id === p.id && o.status !== "Paid" && !poBilled(o) && inLine(poCat(o)));
    openModal(p.code + " · " + l.category, `<p class="muted small">Budget ${money(l.budget)} · Actual ${money(l.actual)} · Committed ${money(l.committed)}</p>
      <h3>Bills (actual)</h3>${bills.length ? `<div class="tscroll">${table([{ label: "No.", get: (i) => `<b>${esc(i.inv_no)}</b>` }, { label: "Paid to", get: (i) => esc(billParty(i).name) },
        { label: "Note", get: (i) => esc(i.note || "") }, { label: "Amount", get: (i) => money(i.amount) }, { label: "Status", get: (i) => badge(i.status) }], bills, openInvoice)}</div>` : empty("No bills on this line yet.")}
      ${pos.length ? `<h3>Orders not billed yet (committed)</h3><div class="tscroll">${table([{ label: "PO", get: (o) => `<b>${esc(o.po_no)}</b>` }, { label: "Supplier", get: (o) => esc(supplierName(o.supplier_id)) },
        { label: "Amount", get: (o) => money(o.amount) }, { label: "Status", get: (o) => badge(o.status) }], pos, openPO)}</div>` : ""}`);
  }
  SCREENS.cost = (u) => {
    const T = tabs("cost", [["budget", "Budget vs actual"], ["claims", "Client claims"]]);
    const projs = myProjects(u).filter((p) => !state.project || p.id === state.project);
    if (T.cur === "budget") {
      const blocks = projs.map((p) => {
        const lines = costLinesOf(p.id), b = sum(lines, (l) => l.budget), a = sum(lines, (l) => l.actual), c = sum(lines, (l) => l.committed);
        const used = (l) => pct(l.actual, l.budget);
        const btns = (canSetBudget(u) ? btn(costLinesOf(p.id).some((l) => l.id) ? "Update BOQ budget" : "Set BOQ budget", () => setBudget(u, p), "small") : "") + (canAddExpense(u) ? btn("Add expense", () => addExpense(u, p.id), "small primary") : "");
        return `<section class="card"><div class="card-head"><h2>${esc(p.code + " " + p.name)}</h2><span class="grow"></span>${btns}</div>
          <p class="muted small">Budget ${money(b)} · Actual ${money(a)} (${pct(a, b)}%) · Committed ${money(c)} · Forecast ${money(a + c)} · Progress ${esc(p.progress)}%</p>
          ${b ? "" : `<p class="note">No budget set yet.${canSetBudget(u) ? " Press Set BOQ budget, pick the sections and enter their cost amounts." : ""}</p>`}
          <div class="tscroll">${table([{ label: "BOQ section", get: (l) => esc(l.category) }, { label: "Budget", get: (l) => (l.id ? money(l.budget) : "") }, { label: "Actual", get: (l) => money(l.actual) },
            { label: "Committed", get: (l) => (l.committed ? money(l.committed) : "") }, { label: "Forecast", get: (l) => money(l.forecast) },
            { label: "Used", get: (l) => (l.budget ? bar(used(l), used(l) > Number(p.progress) + 15) + `<small>${used(l)}%</small>` : "") }], lines, (l) => openCostLine(u, p, l))}</div></section>`;
      }).join("");
      return `<h1>Cost & Claims</h1>${T.html}${toolbar(u, {})}<p class="muted small">Actual comes from Finance: supplier and subcontractor bills, paid requests and expenses added by QS. Committed = orders issued but not billed yet. An orange bar means that section has used more than 15 points above the project's progress.</p>${blocks || empty("No projects.")}`;
    }
    const rows = db.claims.filter((c) => inScope(u, c.project_id)).filter(byProjectFilter).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return `<h1>Cost & Claims</h1>${T.html}${toolbar(u, { buttons: can(u, "cost", "admin") ? btn("New claim", () => newClaim(u), "primary") : "" })}
      ${table([{ label: "Project", get: (c) => esc(projLabel(c.project_id)) }, { label: "Claim", get: (c) => `<b>${esc(claimRef(c))}</b>` }, { label: "Period / milestone", get: (c) => esc(claimWhat(c)) },
        { label: "Claimed", get: (c) => money(c.claimed) }, { label: "Certified", get: (c) => (c.certified ? money(c.certified) : "") }, { label: "Status", get: (c) => badge(c.status) }], rows, openClaim)}`;
  };

  // ---------- PROCUREMENT ----------
  function openPO(p, receiveNow) {
    const u = me(); const acts = [];
    const deliveryOk = (x) => groupsOf(x).includes("SITE") && inScope(x, p.project_id) || isPMof(x, p.project_id) || hasTag(x, "MD") || isSysAdmin(x) || hasTag(x, "PROC") || isQS(x); // v51: QS too
    const onSite = deliveryOk(u);
    const stockLines = (p.items || []).filter((x) => x.item_id);
    const defStore = (projectStores(p.project_id)[0] || mainStores()[0] || {}).id;
    if (p.status === "Ordered" && onSite) acts.push(btn("Confirm delivery", () => formModal("Confirm delivery · " + p.po_no, [
      { name: "delivered_note", label: "What arrived? Any damage or shortage?", type: "textarea", required: true }, { name: "delivered_photos", label: "Photos of the delivery", type: "photos" }]
      .concat(stockLines.length ? [{ name: "to_stock", label: "Put the " + stockLines.length + " stock item" + (stockLines.length > 1 ? "s" : "") + " into stock?", type: "select", options: [["yes", "Yes, receive into stock"], ["no", "No, used straight away"]], value: "yes" },
        { name: "stock_store", label: "Into store", type: "select", options: db.stores.map((s) => [s.id, s.name]), value: defStore }]
        : [{ name: "stock_item", label: "Add to stock (optional)", type: "select", options: db.stock_items.map((i) => [i.id, i.code + " " + i.name]), blank: "Not a stock item" },
          { name: "stock_qty", label: "Quantity received into stock", type: "number" }, { name: "stock_store", label: "Into store", type: "select", options: db.stores.map((s) => [s.id, s.name]), value: defStore }]),
      async (v) => {
        if (!deliveryOk(me())) throw new Error(RULE_MSG.notPM);
        if ((byId("purchase_orders", p.id) || p).status !== "Ordered") throw new Error(p.po_no + " is already " + (byId("purchase_orders", p.id) || p).status + ".");
        const toStock = v.to_stock === "yes", one = v.stock_item, oneQ = Number(v.stock_qty), store = v.stock_store;
        ["to_stock", "stock_item", "stock_qty", "stock_store"].forEach((k) => delete v[k]);
        v.delivered_photos = v.delivered_photos && v.delivered_photos.length ? await storeFiles(v.delivered_photos, "delivery") : []; v.delivered_photo = v.delivered_photos[0] || "";
        if (one && !(oneQ > 0)) throw new Error("Enter the quantity received into stock, or choose 'Not a stock item'.");
        await patch("purchase_orders", p.id, Object.assign(v, { status: "Delivered", delivered_by: u.id, delivered_at: nowIso() }), p.po_no + " delivered");
        if (p.request_id && byId("requests", p.request_id)) await patch("requests", p.request_id, { proc_status: "Delivered to site" }, byId("requests", p.request_id).ref_no + " delivered to site");
        const mv = (item_id, qty) => save("stock_moves", { move_date: today(), item_id, store_id: store, to_store_id: "", qty, move_type: "Receive", project_id: p.project_id, ref: p.po_no, by_id: u.id, note: "Delivered on site" }, "Received into stock from " + p.po_no);
        if (toStock) for (const x of stockLines) await mv(x.item_id, Number(x.qty));
        if (one) await mv(one, oneQ);
        await save("invoices", { inv_no: nextNo("invoices", "inv_no", "AP-"), direction: "Payable", project_id: p.project_id, party: supplierName(p.supplier_id), source_type: "po", source_id: p.id, supplier_id: p.supplier_id || "", cost_category: p.cost_category || reqCat(byId("requests", p.request_id)),
          amount: p.amount, due_date: new Date(Date.now() + 14 * 86400000).toLocaleDateString("en-CA"), status: "Unpaid", paid_at: null }, "Supplier bill for " + p.po_no);
        toast("Delivery confirmed" + (toStock || one ? " and stock updated" : "") + ". Finance can now pay the supplier.");
      }, "Confirm"), "primary"));
    const req = byId("requests", p.request_id);
    detail(p.po_no + " · " + p.description, [["Supplier", p.supplier_id ? esc(supplierName(p.supplier_id)) : '<span class="muted">Not set</span>'], ["Project", esc(projLabel(p.project_id) || "Main store restock")], ["Amount", money(p.amount)], ["Status", badge(p.status)],
      ["From request", req ? `<a href="#" data-act="${act(() => openRequest(req))}">${esc(req.ref_no)}</a>` : ""],
      ["Split-order check", p.split_flag ? '<span class="late">Flagged: same supplier and project within 7 days adds up to USD ' + APPROVAL_LIMIT + " or more</span>" : "OK"],
      ["Delivered", p.delivered_at ? fmtDate(p.delivered_at) + " by " + esc(staffName(p.delivered_by)) : ""], ["Delivery note", esc(p.delivered_note)]], acts.join(""),
      linesTable(p.items, false) + ((p.delivered_photos || []).length ? gallery(p.delivered_photos) : p.delivered_photo ? `<img class="photo" src="${esc(p.delivered_photo)}" alt="Delivery photo">` : ""));
    if (receiveNow) { const b = [...document.querySelectorAll("#modal .btn")].find((x) => /Confirm delivery/.test(x.textContent)); if (b) b.click(); }
  }

  SCREENS.procurement = (u) => {
    const T = tabs("proc", [["po", "Purchase orders"], ["sup", "Suppliers"]]);
    if (T.cur === "sup") {
      return `<h1>Procurement</h1>${T.html}${toolbar(u, { project: false, buttons: can(u, "procurement", "admin") ? btn("Add supplier", () => formModal("Add supplier", [
        { name: "name", label: "Company", required: true }, { name: "trade", label: "Supplies" }, { name: "contact", label: "Contact person" }, { name: "phone", label: "Phone" }
      ], async (v) => { await save("suppliers", v, "New supplier " + v.name); }), "primary") : "" })}
        ${table([{ label: "Supplier", get: (s) => `<b>${esc(s.name)}</b>` }, { label: "Supplies", get: (s) => esc(s.trade) }, { label: "Contact", get: (s) => esc(s.contact) },
          { label: "Orders", get: (s) => esc(db.purchase_orders.filter((p) => p.supplier_id === s.id).length) }], db.suppliers.filter((s) => matchSearch(s, ["name", "trade"])),
          can(u, "procurement", "admin") ? (s) => formModal("Edit supplier · " + s.name, [
            { name: "name", label: "Company", required: true, value: s.name }, { name: "trade", label: "Supplies", value: s.trade || "" }, { name: "contact", label: "Contact person", value: s.contact || "" }, { name: "phone", label: "Phone", value: s.phone || "" }
          ], async (v) => { await patch("suppliers", s.id, v, "Supplier changed: " + v.name); }, "Save changes") : null)}`;
    }
    const rows = db.purchase_orders.filter((p) => inScope(u, p.project_id)).filter(byProjectFilter).filter((p) => matchSearch(p, ["po_no", "description"])).sort((a, b) => String(b.po_no).localeCompare(String(a.po_no)));
    return `<h1>Procurement</h1><p class="muted">Material requests check stock first; only the shortfall becomes a purchase order. Site confirms delivery with a photo, the items go into stock, then Finance pays.</p>${T.html}
      ${toolbar(u, { buttons: can(u, "procurement", "admin") ? btn("New PO", () => formModal("New purchase order", [
        { name: "project_id", label: "Project", type: "select", options: projectOptions(u), required: true, value: state.project },
        { name: "supplier_id", label: "Supplier", type: "select", options: db.suppliers.map((s) => [s.id, s.name]), required: true },
        { name: "cost_category", label: "BOQ section", type: "select", options: sectionOptions(state.project).map((o) => [o === NO_SECTION ? "" : o, o]) },
        { name: "description", label: "Items", required: true }, { name: "amount", label: "Amount (USD)", type: "number", required: true,
          help: "Orders of USD " + APPROVAL_LIMIT + " or more should come through a request so the MD approves first." }
      ], async (v) => { if (!v.project_id) throw new Error("Choose the project for this PO."); if (v.amount >= APPROVAL_LIMIT) throw new Error("USD " + APPROVAL_LIMIT + " or more needs MD approval: create a Material or Purchase request instead."); await createPO(Object.assign(v, { request_id: "" })); }, "Save", { onReady: (m) => wireSections(m) }), "primary") : "" })}
      ${table([{ label: "PO", get: (p) => `<b>${esc(p.po_no)}</b>` + (p.split_flag ? ' <span class="late">split?</span>' : "") }, { label: "Items", get: (p) => esc(p.description) },
        { label: "Supplier", get: (p) => esc(supplierName(p.supplier_id)) }, { label: "Project", get: (p) => esc(projLabel(p.project_id)) }, { label: "Amount", get: (p) => money(p.amount) },
        { label: "Status", get: (p) => badge(p.status) }], rows, openPO)}`;
  };

  // ---------- FINANCE ----------
  function openInvoice(i) {
    const u = me();
    const canPay = i.status === "Unpaid" && canPayU(u); // v23 rules: Finance only; v32: and the MD
    const pt = i.direction === "Payable" ? billParty(i) : null;
    detail(i.inv_no + " · " + i.party, [["Type", esc(i.direction)], ["Project", esc(projLabel(i.project_id))], ["Amount", money(i.amount)], ["Due", fmtDate(i.due_date)],
      pt ? ["Paid to", esc(pt.name) + (pt.supplier_id ? " · supplier" : pt.sub_id ? " · subcontractor" : "")] : null, pt ? ["BOQ section", esc(billCat(i) || NO_SECTION)] : null,
      i.note ? ["Note", esc(i.note)] : null, i.source_type === "manual" ? ["Added by", esc(staffName(i.created_by) + " (QS)")] : null,
      ["Status", badge(i.status)], ["Paid on", i.paid_at ? fmtDate(i.paid_at) : ""], ["Source", esc(i.source_type === "po" ? (byId("purchase_orders", i.source_id) || {}).po_no : i.source_type === "claim" ? (byId("claims", i.source_id) ? claimRef(byId("claims", i.source_id)) : "Client claim") : i.source_type === "sub_payment" ? "Subcontractor payment " + ((byId("sub_payments", i.source_id) || {}).pc_no || "") : i.source_type === "retention" ? "Retention release" : i.source_type)]],
      canPay ? btn(i.direction === "Payable" ? "Mark paid" : "Mark received", async () => {
        if (!canPayU(me())) return toast(RULE_MSG.finance, true);
        await patch("invoices", i.id, { status: "Paid", paid_at: nowIso() }, i.inv_no + (i.direction === "Payable" ? " paid" : " received"));
        if (i.source_type === "po") await patch("purchase_orders", i.source_id, { status: "Paid" }, "PO paid");
        if (i.source_type === "sub_payment") { const x = byId("sub_payments", i.source_id); if (x && x.status !== "Paid") await patch("sub_payments", x.id, { status: "Paid", paid_at: nowIso(), history: (x.history || []).concat([{ at: nowIso(), by: u.id, action: "Paid", note: i.inv_no }]) }, x.pc_no + " paid"); }
        if (i.source_type === "claim") { const c = byId("claims", i.source_id); if (c) await patch("claims", c.id, { status: "Paid", history: (c.history || []).concat([{ at: nowIso(), by: u.id, action: "Paid", note: "Client payment received" }]) }, "IPC paid"); }
        closeModal(); render(); toast("Saved");
      }, "primary") : "");
  }

  // v29: every project expense in one list, filtered by project, supplier, subcontractor, cost line and status
  function expensesView(u) {
    const f = (k) => state.tab["fx_" + k] || "";
    const sel = (k, label, opts) => `<select data-change-tab="fx_${k}" aria-label="${esc(label)}"><option value="">${esc(label)}</option>${opts.map(([v, l]) => `<option value="${esc(v)}" ${f(k) === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
    const projs = db.projects.filter((p) => inScope(u, p.id)).sort((a, b) => String(a.code).localeCompare(String(b.code)));
    const bills = db.invoices.filter((i) => i.direction === "Payable" && (!i.project_id || inScope(u, i.project_id))).map((i) => Object.assign({ _p: billParty(i), _c: billCat(i) }, i));
    const usedSup = [...new Set(bills.map((i) => i._p.supplier_id).filter(Boolean))], usedSub = [...new Set(bills.map((i) => i._p.sub_id).filter(Boolean))];
    const rows = bills.filter((i) => (!f("p") || (f("p") === "office" ? !i.project_id : i.project_id === f("p"))) && (!f("sup") || i._p.supplier_id === f("sup")) && (!f("sub") || i._p.sub_id === f("sub"))
      && (!f("c") || i._c === f("c")) && (!f("st") || i.status === f("st")) && matchSearch(i, ["inv_no", "party", "note"]))
      .sort((a, b) => String(b.paid_at || b.due_date || "").localeCompare(String(a.paid_at || a.due_date || "")));
    const paid = rows.filter((i) => i.status === "Paid"), unpaid = rows.filter((i) => i.status !== "Paid");
    const filters = `<div class="toolbar fx">${sel("p", "All projects", projs.map((p) => [p.id, p.code + " " + p.name]).concat([["office", "No project (office)"]]))}
      ${sel("sup", "All suppliers", usedSup.map((id) => [id, supplierName(id)]).sort((a, b) => a[1].localeCompare(b[1])))}
      ${sel("sub", "All subcontractors", usedSub.map((id) => [id, (byId("subcontractors", id) || {}).name || id]).sort((a, b) => a[1].localeCompare(b[1])))}
      ${sel("c", "All BOQ sections", [...new Set(bills.map((i) => i._c).filter(Boolean))].sort().map((c) => [c, c]))}${sel("st", "Paid and unpaid", [["Paid", "Paid"], ["Unpaid", "Unpaid"]])}
      <input class="search" data-change="search" placeholder="Search" value="${esc(state.search)}"></div>`;
    return `<div class="tiles"><div class="tile"><small>Total expenses</small><b>${money(sum(rows, (i) => i.amount))}</b><span>${rows.length} bills</span></div>
      <div class="tile"><small>Paid</small><b>${money(sum(paid, (i) => i.amount))}</b><span>${paid.length} bills</span></div>
      <div class="tile ${unpaid.length ? "warn" : ""}"><small>Still to pay</small><b>${money(sum(unpaid, (i) => i.amount))}</b><span>${unpaid.length} bills</span></div></div>
      ${filters}<div class="tscroll">${table([{ label: "No.", get: (i) => `<b>${esc(i.inv_no)}</b>` }, { label: "Date", get: (i) => fmtDate(i.paid_at || i.due_date) },
        { label: "Project", get: (i) => esc(projLabel(i.project_id) || "Office") }, { label: "Paid to", get: (i) => esc(i._p.name) + (i._p.supplier_id ? ' <small class="muted">supplier</small>' : i._p.sub_id ? ' <small class="muted">subcontractor</small>' : "") },
        { label: "BOQ section", get: (i) => esc(i._c || "—") }, { label: "Note", get: (i) => esc(i.note || (i.source_type === "po" ? (byId("purchase_orders", i.source_id) || {}).po_no || "" : "")) },
        { label: "Amount", get: (i) => money(i.amount) }, { label: "Status", get: (i) => badge(i.status) }], rows, (i) => openInvoice(byId("invoices", i.id)))}</div>`;
  }
  SCREENS.finance = (u) => {
    const T = tabs("fin", [["Payable", "Supplier bills (payable)"], ["Receivable", "Client invoices (receivable)"], ["expenses", "Project expenses"]]);
    if (T.cur === "expenses") return `<h1>Finance</h1>${T.html}${expensesView(u)}`;
    const all = db.invoices.filter(byProjectFilter);
    const ap = all.filter((i) => i.direction === "Payable" && i.status === "Unpaid"), ar = all.filter((i) => i.direction === "Receivable" && i.status === "Unpaid");
    const overdue = all.filter((i) => i.status === "Unpaid" && i.due_date < today());
    const rows = all.filter((i) => i.direction === T.cur).filter((i) => matchSearch(i, ["inv_no", "party"])).sort((a, b) => (a.status === "Paid") - (b.status === "Paid") || String(a.due_date).localeCompare(String(b.due_date)));
    return `<h1>Finance</h1>
      <div class="tiles"><div class="tile"><small>To pay suppliers</small><b>${money(sum(ap, (i) => i.amount))}</b><span>${ap.length} bills</span></div>
      <div class="tile"><small>To collect from clients</small><b>${money(sum(ar, (i) => i.amount))}</b><span>${ar.length} invoices</span></div>
      <div class="tile ${overdue.length ? "warn" : ""}"><small>Overdue</small><b>${overdue.length}</b><span>${money(sum(overdue, (i) => i.amount))}</span></div></div>
      ${T.html}${toolbar(u, {})}
      ${table([{ label: "No.", get: (i) => `<b>${esc(i.inv_no)}</b>` }, { label: "Party", get: (i) => esc(i.party) }, { label: "Project", get: (i) => esc(projLabel(i.project_id)) },
        { label: "Amount", get: (i) => money(i.amount) }, { label: "Due", get: (i) => fmtDate(i.due_date) + (i.status === "Unpaid" && i.due_date < today() ? ' <span class="late">overdue</span>' : "") },
        { label: "Status", get: (i) => badge(i.status) }], rows, openInvoice)}`;
  };

  // ---------- QA/QC ----------
  const qaqcBoss = (u) => can(u, "qaqc", "admin") || hasTag(u, "QAQC");
  // ---------- QA/QC: defects and inspections ----------
  // Raised ("imposed") by the executive, Project Managers, the QS team and QA/QC inspectors, always with a photo or PDF.
  // The site team corrects the defect, again with a photo or PDF; the person who raised it (or the PM) checks and closes it.
  const canCloseQA = (u, pid) => hasTag(u, "QAQC") || isPMof(u, pid) || hasTag(u, "MD"); // v23 rules: pass/fail and close
  const canRaiseQA = (u) => groupsOf(u).some((g) => ["EXEC", "PM", "QS"].includes(g)) || hasTag(u, "QAQC") || qaqcBoss(u);
  const QA_DISC = ["Architecture", "Structure", "Mechanical", "Electrical", "Plumbing", "Fire", "ELV"];
  const defectNo = (f) => "DEF-" + String(db.defects.slice().sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")) || String(a.id).localeCompare(String(b.id))).indexOf(f) + 1).padStart(4, "0");
  const inspNo = (i) => "INS-" + String(db.inspections.slice().sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")) || String(a.id).localeCompare(String(b.id))).indexOf(i) + 1).padStart(4, "0");
  const qaEvidence = (f) => (f.evidence && f.evidence.length ? f.evidence : f.photo ? [{ type: "image", name: "defect.jpg", url: f.photo }] : []);
  function newDefect(u, preset) {
    preset = preset || {};
    // who can fix it: the site team of that project, then its PM; only the whole site group if the project has no team yet
    const siteTeam = (pid) => {
      const p = pid ? byId("projects", pid) : null;
      const t = pid ? teamOf(pid, "SITE").map((m) => byId("staff", m.staff_id)).filter(Boolean) : [];
      if (p && p.pm_id && byId("staff", p.pm_id) && !t.some((x) => x.id === p.pm_id)) t.push(byId("staff", p.pm_id));
      return t.length ? t : inGroup("SITE");
    };
    formModal("Report a defect", [
      { name: "project_id", label: "Project", type: "select", options: projectOptions(u), required: true, value: preset.project_id || state.project },
      { name: "location", label: "Location", required: true, value: preset.location || "" }, { name: "discipline", label: "Discipline", type: "select", options: QA_DISC, value: preset.discipline || "" },
      { name: "description", label: "Defect", type: "textarea", required: true },
      { name: "priority", label: "Priority", type: "select", options: ["Low", "Medium", "High"], value: "Medium" },
      { name: "assigned_to", label: "Who fixes it", type: "select", options: staffOptions(siteTeam(preset.project_id || state.project)), required: true },
      { name: "due_date", label: "Fix by", type: "date", value: today() },
      { name: "evidence", label: "Photos or files", type: "evidence", required: true, requiredMsg: "Attach at least one photo, image or PDF of the defect.", help: "Required. Take a photo with the camera, or attach images or a PDF." }
    ], async (v) => {
      if (!siteTeam(v.project_id).some((x) => x.id === v.assigned_to)) throw new Error("The person who fixes it must be on this project's team.");
      v.evidence = await storeEvidence(v.evidence, "defect");
      await save("defects", Object.assign(v, { status: "Open", raised_by: u.id, photo: "", close_evidence: [], inspection_id: preset.inspection_id || "" }), "Defect: " + v.description);
    }, "Send defect", { onReady: (m) => {
      const ps = m.querySelector('select[name="project_id"]'), as = m.querySelector('select[name="assigned_to"]');
      if (!ps || !as) return;
      const fill = () => { const cur = as.value, team = siteTeam(ps.value);
        as.innerHTML = '<option value="">—</option>' + team.map((x) => `<option value="${esc(x.id)}"${x.id === cur ? " selected" : ""}>${esc(x.name + " · " + x.title)}</option>`).join("");
        if (!as.value && team.length) as.value = team[0].id;
        if (typeof translateNow === "function") translateNow(as); };
      ps.addEventListener("change", fill); fill();
    } });
  }
  function newInspection(u) {
    formModal("New inspection", [
      { name: "project_id", label: "Project", type: "select", options: projectOptions(u), required: true, value: state.project }, { name: "title", label: "What is inspected", required: true },
      { name: "area", label: "Area" }, { name: "discipline", label: "Discipline", type: "select", options: QA_DISC },
      { name: "insp_date", label: "Date", type: "date", value: today() }, { name: "notes", label: "Checklist notes", type: "textarea" },
      { name: "evidence", label: "Photos or files", type: "evidence", required: true, requiredMsg: "Attach at least one photo, image or PDF (for example the checklist or drawing).", help: "Required. Photo of the work, the signed checklist or the drawing." }
    ], async (v) => { v.evidence = await storeEvidence(v.evidence, "inspection"); await save("inspections", Object.assign(v, { inspector_id: u.id, result: "Open", result_evidence: [] }), "Inspection: " + v.title); }, "Send inspection");
  }
  function inspectionResult(i, result) {
    formModal((result === "Passed" ? "Passed" : "Failed") + " · " + i.title, [
      { name: "result_note", label: result === "Passed" ? "What was checked" : "What failed", type: "textarea", required: true },
      { name: "result_evidence", label: "Photos or files of the result", type: "evidence", required: true, requiredMsg: "Attach a photo, image or PDF of the result.", help: "Required. Photo of the work as inspected, or the signed checklist." }
    ], async (v) => {
      if (!canCloseQA(me(), i.project_id)) throw new Error(RULE_MSG.qaClose);
      const ev = await storeEvidence(v.result_evidence, "inspection-result");
      await patch("inspections", i.id, { result, result_note: v.result_note, result_evidence: ev, checked_at: nowIso() }, "Inspection " + result.toLowerCase() + ": " + i.title);
    }, result === "Passed" ? "Save: passed" : "Save: failed");
  }
  function openInspection(i) {
    const u = me(); const acts = [];
    if (i.result === "Open" && canCloseQA(u, i.project_id)) {
      acts.push(btn("Failed", () => inspectionResult(i, "Failed"), "danger"));
      acts.push(btn("Passed", () => inspectionResult(i, "Passed"), "primary"));
    }
    if (i.result === "Failed" && canRaiseQA(u)) acts.push(btn("Raise defect", () => newDefect(u, { project_id: i.project_id, location: i.area, discipline: i.discipline, inspection_id: i.id })));
    acts.push(btn("PDF English", () => qaPdf("insp", i, "en")) + btn("PDF ខ្មែរ", () => qaPdf("insp", i, "km")));
    if (i.result === "Open") acts.push(schedBtn(u, "inspections", i, { type: "Inspection", title: i.title, date: i.insp_date && i.insp_date >= today() ? i.insp_date : today(), location: i.area || "", attendees: [i.inspector_id].filter(Boolean) }));
    const raised = db.defects.filter((f) => f.inspection_id === i.id);
    detail(inspNo(i) + " · " + i.title, [["Project", esc(projLabel(i.project_id))], ["Area", esc(i.area)], ["Discipline", esc(i.discipline)], ["Inspector", esc(staffName(i.inspector_id))], ["Date", fmtDate(i.insp_date)], ["Result", badge(i.result)],
      ["Checklist notes", esc(i.notes)], i.result_note ? ["Result notes", esc(i.result_note)] : null, raised.length ? ["Defects raised", raised.map((f) => esc(defectNo(f)) + " " + badge(f.status)).join(" ")] : null], acts.join(""),
      `<h4>Evidence: inspection</h4>${evidenceHtml(i.evidence)}${(i.result_evidence || []).length ? `<h4>Evidence: result</h4>${evidenceHtml(i.result_evidence)}` : ""}`);
  }
  function fixDefect(f) {
    formModal("Correction · " + defectNo(f), [
      { name: "correction", label: "What was corrected", type: "textarea", required: true, value: f.correction || "" },
      { name: "close_evidence", label: "Photos or files of the correction", type: "evidence", required: true, requiredMsg: "Attach a photo, image or PDF that shows the correction.", help: "Required. Show the defect fixed, from the same angle as the first photo if possible." }
    ], async (v) => {
      const ev = await storeEvidence(v.close_evidence, "defect-fix");
      await patch("defects", f.id, { status: "Fixed", correction: v.correction, close_evidence: ev, fixed_by: me().id, fixed_at: nowIso() }, "Defect fixed: " + f.description);
    }, "Send correction");
  }
  function verifyDefect(f, ok) {
    formModal((ok ? "Close" : "Reopen") + " · " + defectNo(f), [{ name: "verify_note", label: ok ? "Checked on site (note)" : "Why it is not accepted", type: "textarea", required: !ok }],
      async (v) => { if (!canCloseQA(me(), f.project_id)) throw new Error(RULE_MSG.qaClose); await patch("defects", f.id, ok ? { status: "Closed", verify_note: v.verify_note, closed_by: me().id, closed_at: nowIso() } : { status: "Open", verify_note: v.verify_note }, "Defect " + (ok ? "closed" : "reopened") + ": " + f.description); },
      ok ? "Close defect" : "Reopen");
  }
  function openDefect(f) {
    const u = me(); const acts = [];
    if (f.status === "Open" && (f.assigned_to === u.id || can(u, "qaqc", "edit") || isPMof(u, f.project_id))) acts.push(btn("Send correction", () => fixDefect(f), "primary"));
    if (f.status === "Fixed" && canCloseQA(u, f.project_id)) { acts.push(btn("Reopen", () => verifyDefect(f, false))); acts.push(btn("Close", () => verifyDefect(f, true), "primary")); }
    acts.push(btn("PDF English", () => qaPdf("defect", f, "en")) + btn("PDF ខ្មែរ", () => qaPdf("defect", f, "km")));
    detail(defectNo(f) + " · " + f.description, [["Project", esc(projLabel(f.project_id))], ["Location", esc(f.location)], ["Discipline", esc(f.discipline)], ["Priority", f.priority ? badge(f.priority) : ""],
      ["Raised by", esc(staffName(f.raised_by))], ["Assigned to", esc(staffName(f.assigned_to))], ["Fix by", fmtDate(f.due_date)], ["Status", badge(f.status)],
      f.correction ? ["Correction", esc(f.correction) + (f.fixed_by ? ` <small>· ${esc(staffName(f.fixed_by))} ${f.fixed_at ? esc(fmtDate(f.fixed_at)) : ""}</small>` : "")] : null,
      f.verify_note || f.closed_by ? ["Checked", esc(f.verify_note || "") + (f.closed_by ? ` <small>· ${esc(staffName(f.closed_by))} ${f.closed_at ? esc(fmtDate(f.closed_at)) : ""}</small>` : "")] : null], acts.join(""),
      `<h4>Evidence: defect</h4>${evidenceHtml(qaEvidence(f))}${(f.close_evidence || []).length ? `<h4>Evidence: correction</h4>${evidenceHtml(f.close_evidence)}` : f.status === "Open" ? '<p class="muted small">A photo or file of the correction is required.</p>' : ""}`);
  }
  // ---------- QA/QC PDF forms (English or Khmer) ----------
  const QAT = {
    en: { titleD: "Quality Defect & Corrective Action Report", titleI: "Quality Inspection Report", formD: "Form GID-QA-F01", formI: "Form GID-QA-F02", details: "Details", project: "Project", loc: "Location / area",
      disc: "Discipline", pri: "Priority", raised: "Raised by", date: "Date", assigned: "To be fixed by", due: "Fix by", found: "Defect found", evidence: "Evidence: before and after", before: "BEFORE · defect", after: "AFTER · correction",
      noAfter: "Waiting for the correction photo", correction: "Correction", corrected: "What was corrected", fixedBy: "Corrected by", verify: "Verification", note: "Note", status: "Status",
      sign: "Sign-off", raiser: "Raised by", fixer: "Corrected by", checker: "Checked and closed by", pm: "Project Manager", sigLine: "Signature / date", photos: "Evidence photos",
      inspector: "Inspector", checklist: "Checklist notes", result: "Result", passed: "PASSED", failed: "FAILED", open: "OPEN", closed: "CLOSED", fixed: "FIXED · TO CHECK", resultNote: "Result notes",
      inspEv: "Evidence: inspection and result", inspPh: "INSPECTION", resPh: "RESULT", defectsRaised: "Defects raised", none: "None", priMap: {}, discMap: {}, from: "From inspection",
      generated: "GID Management System · generated", page: (a, b) => "Page " + a + " of " + b, cont: "continued", files: (n) => n + " file" + (n === 1 ? "" : "s"), attachments: "Attachments" },
    km: { titleD: "របាយការណ៍ចំណុចខ្វះខាតគុណភាព និងវិធានការកែតម្រូវ", titleI: "របាយការណ៍ត្រួតពិនិត្យគុណភាព", formD: "ទម្រង់ GID-QA-F01", formI: "ទម្រង់ GID-QA-F02", details: "ព័ត៌មានលម្អិត", project: "គម្រោង", loc: "ទីតាំង / តំបន់",
      disc: "ផ្នែក", pri: "អាទិភាព", raised: "រាយការណ៍ដោយ", date: "កាលបរិច្ឆេទ", assigned: "អ្នកជួសជុល", due: "ជួសជុលត្រឹម", found: "ចំណុចខ្វះខាតដែលរកឃើញ", evidence: "ភស្តុតាង៖ មុន និងក្រោយ", before: "មុន · ចំណុចខ្វះខាត", after: "ក្រោយ · ការកែតម្រូវ",
      noAfter: "រង់ចាំរូបថតការកែតម្រូវ", correction: "ការកែតម្រូវ", corrected: "អ្វីដែលបានកែតម្រូវ", fixedBy: "កែតម្រូវដោយ", verify: "ការផ្ទៀងផ្ទាត់", note: "កំណត់ចំណាំ", status: "ស្ថានភាព",
      sign: "ហត្ថលេខា", raiser: "រាយការណ៍ដោយ", fixer: "កែតម្រូវដោយ", checker: "ពិនិត្យ និងបិទដោយ", pm: "អ្នកគ្រប់គ្រងគម្រោង", sigLine: "ហត្ថលេខា / កាលបរិច្ឆេទ", photos: "រូបថតភស្តុតាង",
      inspector: "អ្នកត្រួតពិនិត្យ", checklist: "កំណត់ចំណាំបញ្ជីត្រួតពិនិត្យ", result: "លទ្ធផល", passed: "ជាប់", failed: "មិនជាប់", open: "មិនទាន់បិទ", closed: "បានបិទ", fixed: "បានជួសជុល · រង់ចាំពិនិត្យ", resultNote: "កំណត់ចំណាំលទ្ធផល",
      inspEv: "ភស្តុតាង៖ ការត្រួតពិនិត្យ និងលទ្ធផល", inspPh: "ការត្រួតពិនិត្យ", resPh: "លទ្ធផល", defectsRaised: "ចំណុចខ្វះខាតដែលបានបង្កើត", none: "គ្មាន", from: "ពីការត្រួតពិនិត្យ",
      priMap: { Low: "ទាប", Medium: "មធ្យម", High: "ខ្ពស់" }, discMap: { Architecture: "ស្ថាបត្យកម្ម", Structure: "រចនាសម្ព័ន្ធ", Mechanical: "មេកានិច", Electrical: "អគ្គិសនី", Plumbing: "ទឹក និងលូ", Fire: "ប្រព័ន្ធអគ្គិភ័យ", ELV: "ប្រព័ន្ធតង់ស្យុងទាប (ELV)" },
      generated: "បង្កើតដោយប្រព័ន្ធគ្រប់គ្រង GID ·", page: (a, b) => "ទំព័រ " + a + "/" + b, cont: "បន្ត", files: (n) => "ឯកសារ " + n, attachments: "ឯកសារភ្ជាប់" }
  };
  async function qaPdf(kind, r, lang) {
    const L = QAT[lang], p = byId("projects", r.project_id) || {}, tr = pdfTr(lang), T = (m, v) => esc((m && m[v]) || tr(v || ""));
    const imgs = (l) => (l || []).filter((x) => x.type !== "pdf"), pdfs = (l) => (l || []).filter((x) => x.type === "pdf");
    const ph = (x, empty) => x ? `<div class="sf-img" style="background-image:url('${String(x.url).replace(/'/g, "%27")}')"></div>` : `<div class="sf-noimg">${empty}</div>`;
    const person = (id) => byId("staff", id) || {};
    let no, title, form, stamp, blocks, before, after;
    if (kind === "defect") {
      no = defectNo(r); title = L.titleD; form = L.formD; before = qaEvidence(r); after = r.close_evidence || [];
      stamp = r.status === "Closed" ? L.closed : r.status === "Fixed" ? L.fixed : L.open;
      const rb = person(r.raised_by), fx = person(r.fixed_by), cl = person(r.closed_by), pm = person(p.pm_id), insp = r.inspection_id ? byId("inspections", r.inspection_id) : null;
      const files = pdfs(before).concat(pdfs(after));
      blocks = [
        `<h2><i>1</i>${L.details}</h2><table class="sf-t"><tr><th>${L.project}</th><td>${esc(p.code)} ${esc(p.name)}</td><th>${L.loc}</th><td>${esc(r.location || "")}</td></tr>
          <tr><th>${L.disc}</th><td>${T(L.discMap, r.discipline)}</td><th>${L.pri}</th><td>${T(L.priMap, r.priority)}</td></tr>
          <tr><th>${L.raised}</th><td>${esc(rb.name || "")} · ${esc(tr(rb.title || ""))}</td><th>${L.date}</th><td>${esc(rDate(r.created_at ? dateInPP(r.created_at) : today(), lang))}</td></tr>
          <tr><th>${L.assigned}</th><td>${esc(person(r.assigned_to).name || "")}</td><th>${L.due}</th><td>${esc(rDate(r.due_date, lang))}</td></tr>
          ${insp ? `<tr><th>${L.from}</th><td colspan="3">${esc(inspNo(insp))} · ${esc(insp.title)}</td></tr>` : ""}</table>`,
        `<h2><i>2</i>${L.found}</h2><div class="sf-box">${esc(r.description || "")}</div>`,
        `<h2><i>3</i>${L.evidence}</h2><div class="sf-ba"><div class="sf-bf"><div class="sf-hd">${L.before}</div>${ph(imgs(before)[0], L.none)}<p>${esc(rb.name || "")}</p></div><div class="sf-af"><div class="sf-hd">${L.after}</div>${ph(imgs(after)[0], L.noAfter)}<p>${r.fixed_by ? esc(fx.name || "") + " · " + esc(rDate(r.fixed_at, lang)) : "—"}</p></div></div>`,
        `<h2><i>4</i>${L.correction}</h2><table class="sf-t"><tr><th>${L.corrected}</th><td>${esc(r.correction || "—")}</td></tr><tr><th>${L.fixedBy}</th><td>${r.fixed_by ? esc(fx.name) + " · " + esc(rDT(r.fixed_at, lang)) : "—"}</td></tr>
          <tr><th>${L.verify}</th><td>${esc(r.verify_note || "—")}${r.closed_by ? " · " + esc(cl.name) + " · " + esc(rDate(r.closed_at, lang)) : ""}</td></tr>
          <tr><th>${L.attachments}</th><td>${L.files(before.length + after.length)}${files.length ? " · " + files.map((f) => esc(f.name)).join(", ") : ""}</td></tr></table>`,
        `<h2><i>5</i>${L.sign}</h2><div class="sf-sign"><div><small>${L.raiser}</small><b>${esc(rb.name || "—")}</b><em>${esc(tr(rb.title || ""))}</em></div><div><small>${L.fixer}</small><b>${r.fixed_by ? esc(fx.name) : "—"}</b><em>${L.sigLine}</em></div>
          <div><small>${L.checker}</small><b>${r.closed_by ? esc(cl.name) : "—"}</b><em>${L.sigLine}</em></div><div><small>${L.pm}</small><b>${esc(pm.name || "—")}</b><em>${L.sigLine}</em></div></div>`];
    } else {
      no = inspNo(r); title = L.titleI; form = L.formI; before = r.evidence || []; after = r.result_evidence || [];
      stamp = r.result === "Passed" ? L.passed : r.result === "Failed" ? L.failed : L.open;
      const ins = person(r.inspector_id), pm = person(p.pm_id), raised = db.defects.filter((f) => f.inspection_id === r.id);
      const tick = sfTick;
      blocks = [
        `<h2><i>1</i>${L.details}</h2><table class="sf-t"><tr><th>${L.project}</th><td>${esc(p.code)} ${esc(p.name)}</td><th>${L.loc}</th><td>${esc(r.area || "")}</td></tr>
          <tr><th>${L.disc}</th><td>${T(L.discMap, r.discipline)}</td><th>${L.date}</th><td>${esc(rDate(r.insp_date, lang))}</td></tr><tr><th>${L.inspector}</th><td colspan="3">${esc(ins.name || "")} · ${esc(tr(ins.title || ""))}</td></tr></table>`,
        `<h2><i>2</i>${L.checklist}</h2><div class="sf-box">${esc(r.notes || "—")}</div>`,
        `<h2><i>3</i>${L.result}</h2><table class="sf-t"><tr><th>${L.result}</th><td>${tick(r.result === "Passed", L.passed)}${tick(r.result === "Failed", L.failed)}${tick(r.result === "Open", L.open)}</td></tr>
          <tr><th>${L.resultNote}</th><td>${esc(r.result_note || "—")}</td></tr><tr><th>${L.defectsRaised}</th><td>${raised.length ? raised.map((f) => esc(defectNo(f) + " · " + f.description)).join("<br>") : L.none}</td></tr></table>`,
        `<h2><i>4</i>${L.inspEv}</h2><div class="sf-ba"><div class="sf-bf"><div class="sf-hd">${L.inspPh}</div>${ph(imgs(before)[0], L.none)}<p>${esc(rDate(r.insp_date, lang))}</p></div><div class="sf-af"><div class="sf-hd">${L.resPh}</div>${ph(imgs(after)[0], L.none)}<p>${r.checked_at ? esc(rDT(r.checked_at, lang)) : "—"}</p></div></div>`,
        `<h2><i>5</i>${L.sign}</h2><div class="sf-sign"><div><small>${L.inspector}</small><b>${esc(ins.name || "—")}</b><em>${L.sigLine}</em></div><div><small>${L.pm}</small><b>${esc(pm.name || "—")}</b><em>${L.sigLine}</em></div><div><small>&nbsp;</small><b>&nbsp;</b><em>${L.sigLine}</em></div><div><small>&nbsp;</small><b>&nbsp;</b><em>${L.sigLine}</em></div></div>`];
    }
    const more = imgs(before).concat(imgs(after));
    sfCss();
    await makePdf({ lang, no, fileName: no + "-" + (lang === "km" ? "KH" : "EN") + ".pdf",
      head: `<div class="rp-top">${pdfLogo()}<div class="rp-title"><h1 class="sf-h1">${kmTitle(title, lang)}</h1><small>${esc(no)} · ${form}</small><span class="rp-sess ${/OPEN|FIXED|FAILED|មិន|រង់ចាំ/.test(stamp) ? "sf-open" : ""}">${stamp}</span></div></div>`,
      mini: (t) => `<div class="rp-mini"><span><b>${t}</b> · ${esc(p.code)} · ${esc(no)}</span><span>${form}</span></div>`,
      contTitle: title + " (" + L.cont + ")", photoTitle: L.photos, blocks,
      photos: more.length > 2 ? more.map((x, i) => ({ src: x.url, cap: i < imgs(before).length ? (kind === "defect" ? L.before : L.inspPh) : (kind === "defect" ? L.after : L.resPh) })) : [],
      footLeft: L.generated + " " + esc(pdfGenerated(lang)), pageLabel: L.page });
  }
  SCREENS.qaqc = (u) => {
    const T = tabs("qaqc", [["defects", "Defects (snag list)"], ["insp", "Inspections"]]);
    if (T.cur === "insp") {
      const rows = db.inspections.filter((i) => inScope(u, i.project_id)).filter(byProjectFilter).filter((i) => matchSearch(i, ["title", "area"])).sort((a, b) => String(b.insp_date).localeCompare(String(a.insp_date)));
      return `<h1>QA/QC & Snags</h1>${T.html}${toolbar(u, { buttons: canRaiseQA(u) ? btn("New inspection", () => newInspection(u), "primary") : "" })}
        ${table([{ label: "Date", get: (i) => fmtDate(i.insp_date) }, { label: "Inspection", get: (i) => `<small>${esc(inspNo(i))}</small> <b>${esc(i.title)}</b>` }, { label: "Project", get: (i) => esc(projLabel(i.project_id)) },
          { label: "Inspector", get: (i) => esc(staffName(i.inspector_id)) }, { label: "Result", get: (i) => badge(i.result) }], rows, openInspection)}`;
    }
    const rows = db.defects.filter((f) => inScope(u, f.project_id)).filter(byProjectFilter).filter((f) => matchSearch(f, ["description", "location"])).sort((a, b) => (a.status === "Closed") - (b.status === "Closed"));
    return `<h1>QA/QC & Snags</h1>${T.html}${toolbar(u, { buttons: canRaiseQA(u) ? btn("Report defect", () => newDefect(u), "primary") : "" })}
      ${table([{ label: "No.", get: (f) => `<small>${esc(defectNo(f))}</small>` }, { label: "Defect", get: (f) => `<b>${esc(f.description)}</b>` + (qaEvidence(f).length ? " 📷" : "") }, { label: "Location", get: (f) => esc(f.location) }, { label: "Project", get: (f) => esc(projLabel(f.project_id)) },
        { label: "Assigned to", get: (f) => esc(staffName(f.assigned_to)) }, { label: "Fix by", get: (f) => fmtDate(f.due_date) + (f.status === "Open" && f.due_date < today() ? ' <span class="late">late</span>' : "") },
        { label: "Status", get: (f) => badge(f.status) }], rows, openDefect)}`;
  };

  // ---------- SAFETY ----------
  // Evidence files (photos and PDFs) shown as thumbnails; images open in the photo viewer, PDFs in a new tab
  function evidenceHtml(list) {
    list = list || [];
    if (!list.length) return '<span class="muted">None</span>';
    return `<div class="gallery evshow">${list.map((x, i) => x.type === "pdf"
      ? `<a class="ph pdf" href="${fileHref(x.url)}" target="_blank" rel="noopener" download="${esc(x.name || "file.pdf")}"><i>PDF</i><small>${esc(x.name || "file.pdf")}</small></a>`
      : `<a class="ph" href="#" data-act="${act(() => lightbox(list.filter((y) => y.type !== "pdf").map((y) => y.url), list.filter((y) => y.type !== "pdf").indexOf(x)))}"><img src="${esc(x.url)}" alt="Evidence ${i + 1}"></a>`).join("")}</div>`;
  }
  async function storeEvidence(list, prefix) {
    const out = [];
    for (let i = 0; i < (list || []).length; i++) { const x = list[i]; out.push({ type: x.type, name: x.name, url: await storeFile(x.data, prefix + "-" + (i + 1) + (x.type === "pdf" ? ".pdf" : ".jpg")) }); }
    return out;
  }
  const SAFETY_OPEN_TYPES = ["Near miss", "Incident"];
  function newSafety(u) {
    formModal("Safety record", [
      { name: "project_id", label: "Project", type: "select", options: projectOptions(u), required: true, value: state.project },
      { name: "rec_type", label: "Type", type: "select", options: ["Toolbox talk", "Inspection", "PPE check", "Near miss", "Incident"], required: true },
      { name: "rec_date", label: "Date", type: "date", value: today() }, { name: "area", label: "Exact location / area", help: "Example: Level 3, east slab edge, grid A-B" },
      { name: "description", label: "What happened / what was covered", type: "textarea", required: true },
      { name: "severity", label: "Severity", type: "select", options: ["Low", "Medium", "High"] }, { name: "action", label: "Immediate action taken", type: "textarea" },
      { name: "injury", label: "Injury (near miss and incident)", type: "select", options: ["None", "First aid", "Medical treatment", "Lost time"] },
      { name: "people_involved", label: "People involved / witnesses", help: "Near miss and incident only" },
      { name: "likelihood", label: "Likelihood (1 rare – 5 almost certain)", type: "select", options: ["", "1", "2", "3", "4", "5"], help: "For incidents and High severity: used for the 5×5 risk rating" },
      { name: "consequence", label: "Consequence (1 minor – 5 severe)", type: "select", options: ["", "1", "2", "3", "4", "5"] },
      { name: "root_cause", label: "Root cause (why did it happen?)", type: "textarea" },
      { name: "evidence", label: "Photos or files", type: "evidence", required: true, requiredMsg: "Attach at least one photo, image or PDF of the finding.", help: "Required. Take a photo with the camera, or attach images or a PDF." }
    ], async (v) => {
      v.evidence = await storeEvidence(v.evidence, "safety");
      v.likelihood = v.likelihood ? Number(v.likelihood) : null; v.consequence = v.consequence ? Number(v.consequence) : null;
      await save("safety", Object.assign(v, { reported_by: u.id, status: SAFETY_OPEN_TYPES.includes(v.rec_type) ? "Open" : "Closed", close_evidence: [] }), "Safety: " + v.rec_type + (v.severity ? " (" + v.severity + ")" : ""));
    }, "Send record");
  }
  // PMs, the Site Manager and site engineers on the project may close an open record, with proof of the correction
  const canCloseSafety = (u, s) => s.status === "Open" && (can(u, "safety", "approve") || hasTag(u, "SITEMGR") || (groupsOf(u).includes("SITE") && inScope(u, s.project_id)) || isPMof(u, s.project_id)) && !(isPMRole(u) && !isPMof(u, s.project_id) && !isSysAdmin(u));
  function closeSafety(s) {
    formModal("Close · " + s.rec_type, [
      { name: "correction", label: "What was corrected", type: "textarea", required: true, value: s.correction || "" },
      { name: "preventive", label: "What will stop it happening again", type: "textarea", value: s.preventive || "", help: "Example: permit before removing edge protection; toolbox talk for all trades" },
      { name: "lessons", label: "Lesson learned", value: s.lessons || "" },
      { name: "close_evidence", label: "Photos or files of the correction", type: "evidence", required: true, requiredMsg: "Attach a photo, image or PDF that shows the correction.", help: "Required. Show the problem fixed, for example the guardrail now installed." }
    ], async (v) => {
      if (!canCloseSafety(me(), byId("safety", s.id) || s)) throw new Error("You cannot close this record.");
      const ev = await storeEvidence(v.close_evidence, "safety-close");
      await patch("safety", s.id, { status: "Closed", correction: v.correction, preventive: v.preventive, lessons: v.lessons, close_evidence: ev, closed_by: me().id, closed_at: nowIso() }, "Safety record closed: " + s.rec_type);
    }, "Close record");
  }
  function openSafety(s) {
    const u = me();
    const form = safetyForm(s);
    const acts = (canCloseSafety(u, s) ? btn("Close with correction", () => closeSafety(s), "primary") : "") + btn("PDF English", () => safetyPdf(s, "en")) + btn("PDF ខ្មែរ", () => safetyPdf(s, "km"));
    detail(s.rec_type + " · " + projLabel(s.project_id), [["Date", fmtDate(s.rec_date)], ["Location / area", esc(s.area)], ["Description", esc(s.description)], ["Severity", badge(s.severity)],
      ["Reported by", esc(staffName(s.reported_by))], ["Immediate action", esc(s.action)], ["Status", badge(s.status)],
      s.status === "Closed" && s.closed_by ? ["Closed by", esc(staffName(s.closed_by)) + (s.closed_at ? " · " + fmtDate(s.closed_at) + " " + timeOf(s.closed_at) : "")] : null,
      s.correction ? ["Correction", esc(s.correction)] : null, s.preventive ? ["Prevent it happening again", esc(s.preventive)] : null,
      ["Report form", form === "B" ? "Form B · HSE incident and near-miss investigation (2 pages)" : "Form A · Safety observation and corrective action (1 page)"]], acts,
      `<h4>Evidence: finding</h4>${evidenceHtml(s.evidence)}${(s.close_evidence || []).length ? `<h4>Evidence: correction</h4>${evidenceHtml(s.close_evidence)}` : s.status === "Open" ? '<p class="muted small">A photo or file of the correction is required to close this record.</p>' : ""}`);
  }
  // ---------- Safety report PDF: Form A (everyday records) or Form B (incidents and High severity) ----------
  const safetyForm = (s) => s.rec_type === "Incident" || s.severity === "High" ? "B" : "A";
  const safetyNo = (s) => "SAF-" + String(db.safety.slice().sort((a, b) => String(a.created_at || a.rec_date).localeCompare(String(b.created_at || b.rec_date))).indexOf(s) + 1).padStart(4, "0");
  const SFT = {
    en: { titleA: "Safety Observation & Corrective Action Report", titleB: "HSE Incident & Near-miss Investigation Report", formA: "Form GID-HSE-F01", formB: "Form GID-HSE-F02",
      open: "OPEN", closed: "CLOSED", details: "Record details", event: "Event", project: "Project", area: "Location / area", dt: "Date", reportedAt: "Reported", by: "Reported by", pm: "Project Manager",
      type: "Type", sev: "Severity", found: "What was found", desc: "Description", evidence: "Evidence: before and after", before: "BEFORE · finding", after: "AFTER · correction",
      noAfter: "Waiting for the correction photo", action: "Corrective action", immediate: "Immediate action", correction: "Correction", preventive: "Prevent it happening again",
      attachments: "Attachments", people: "People and injury", involved: "People involved / witnesses", injury: "Injury", risk: "Risk rating", root: "Root cause",
      likely: "Likelihood", conseq: "Consequence", rating: "Rating", levels: ["", "Low", "Low", "Medium", "High", "High"], capa: "Actions", closure: "Closure", closedOn: "Closed on", timeOpen: "Time open",
      lessons: "Lesson learned", sign: "Sign-off", reporter: "Reported by", closer: "Corrected / closed by", verifier: "Verified by (PM)", officer: "Safety officer", toAssign: "To be assigned",
      sigLine: "Signature / date", photos: "Evidence photos", files: (n) => n + " file" + (n === 1 ? "" : "s"), none: "None", stop: "Work stops until the hazard is controlled.",
      types: {}, sevs: {}, injuries: {}, lik: ["", "Rare", "Unlikely", "Possible", "Likely", "Almost certain"], con: ["", "Minor", "Low", "Moderate", "Major", "Severe"],
      generated: "GID Management System · generated", page: (a, b) => "Page " + a + " of " + b, cont: "continued", inSystem: "Signed in GID system" },
    km: { titleA: "របាយការណ៍សង្កេតសុវត្ថិភាព និងវិធានការកែតម្រូវ", titleB: "របាយការណ៍ស៊ើបអង្កេតឧប្បត្តិហេតុ និងហេតុការណ៍ជិតគ្រោះថ្នាក់", formA: "ទម្រង់ GID-HSE-F01", formB: "ទម្រង់ GID-HSE-F02",
      open: "មិនទាន់បិទ", closed: "បានបិទ", details: "ព័ត៌មានកំណត់ត្រា", event: "ព្រឹត្តិការណ៍", project: "គម្រោង", area: "ទីតាំង / តំបន់", dt: "កាលបរិច្ឆេទ", reportedAt: "រាយការណ៍ម៉ោង", by: "រាយការណ៍ដោយ", pm: "អ្នកគ្រប់គ្រងគម្រោង",
      type: "ប្រភេទ", sev: "កម្រិតធ្ងន់ធ្ងរ", found: "អ្វីដែលបានរកឃើញ", desc: "ការពិពណ៌នា", evidence: "ភស្តុតាង៖ មុន និងក្រោយ", before: "មុន · អ្វីដែលរកឃើញ", after: "ក្រោយ · ការកែតម្រូវ",
      noAfter: "រង់ចាំរូបថតការកែតម្រូវ", action: "វិធានការកែតម្រូវ", immediate: "វិធានការភ្លាមៗ", correction: "ការកែតម្រូវ", preventive: "វិធានការការពារកុំឱ្យកើតឡើងម្តងទៀត",
      attachments: "ឯកសារភ្ជាប់", people: "អ្នកពាក់ព័ន្ធ និងរបួស", involved: "អ្នកពាក់ព័ន្ធ / សាក្សី", injury: "របួស", risk: "ការវាយតម្លៃហានិភ័យ", root: "មូលហេតុដើម",
      likely: "លទ្ធភាពកើតឡើង", conseq: "ផលវិបាក", rating: "កម្រិតហានិភ័យ", levels: ["", "ទាប", "ទាប", "មធ្យម", "ខ្ពស់", "ខ្ពស់"], capa: "សកម្មភាព", closure: "ការបិទកំណត់ត្រា", closedOn: "បិទនៅ", timeOpen: "រយៈពេលបើក",
      lessons: "មេរៀនដែលទទួលបាន", sign: "ហត្ថលេខា", reporter: "រាយការណ៍ដោយ", closer: "កែតម្រូវ / បិទដោយ", verifier: "ផ្ទៀងផ្ទាត់ដោយ (អ្នកគ្រប់គ្រងគម្រោង)", officer: "មន្ត្រីសុវត្ថិភាព", toAssign: "មិនទាន់កំណត់",
      sigLine: "ហត្ថលេខា / កាលបរិច្ឆេទ", photos: "រូបថតភស្តុតាង", files: (n) => "ឯកសារ " + n, none: "គ្មាន", stop: "ត្រូវផ្អាកការងាររហូតដល់គ្រោះថ្នាក់ត្រូវបានគ្រប់គ្រង។",
      types: { "Toolbox talk": "កិច្ចប្រជុំសុវត្ថិភាពពេលព្រឹក", "Inspection": "ការត្រួតពិនិត្យ", "PPE check": "ពិនិត្យឧបករណ៍ការពារខ្លួន", "Near miss": "ហេតុការណ៍ជិតគ្រោះថ្នាក់", "Incident": "ឧប្បត្តិហេតុ" },
      sevs: { Low: "ទាប", Medium: "មធ្យម", High: "ខ្ពស់" }, injuries: { "None": "គ្មាន", "First aid": "សង្គ្រោះបឋម", "Medical treatment": "ព្យាបាលដោយគ្រូពេទ្យ", "Lost time": "បាត់បង់ម៉ោងធ្វើការ" },
      lik: ["", "កម្រ", "មិនសូវកើត", "អាចកើតមាន", "ទំនងកើត", "ប្រាកដជាកើត"], con: ["", "តិចតួច", "ទាប", "មធ្យម", "ធ្ងន់", "ធ្ងន់ធ្ងរ"],
      generated: "បង្កើតដោយប្រព័ន្ធគ្រប់គ្រង GID ·", page: (a, b) => "ទំព័រ " + a + "/" + b, cont: "បន្ត", inSystem: "ចុះហត្ថលេខាក្នុងប្រព័ន្ធ GID" }
  };
  function safetyBlocks(s, form, L, lang) {
    const p = byId("projects", s.project_id) || {}, who = byId("staff", s.reported_by) || {}, closer = byId("staff", s.closed_by);
    const tr = pdfTr(lang), T = (map, v) => esc((map && map[v]) || tr(v || ""));
    const imgs = (list) => (list || []).filter((x) => x.type !== "pdf"), pdfs = (list) => (list || []).filter((x) => x.type === "pdf");
    const b1 = imgs(s.evidence)[0], a1 = imgs(s.close_evidence)[0];
    const tick = sfTick;
    const typeRow = ["Toolbox talk", "Inspection", "PPE check", "Near miss", "Incident"].map((t) => tick(s.rec_type === t, T(L.types, t))).join("");
    const sevRow = ["Low", "Medium", "High"].map((v) => `<span class="sf-sev ${s.severity === v ? "sf-on sf-" + v.toLowerCase() : ""}">${T(L.sevs, v)}</span>`).join("");
    const ba = `<div class="sf-ba"><div class="sf-bf"><div class="sf-hd">${L.before}</div>${b1 ? `<div class="sf-img" style="background-image:url('${String(b1.url).replace(/'/g, "%27")}')"></div>` : `<div class="sf-noimg">${L.none}</div>`}<p>${esc(who.name || "")} · ${esc(rDate(s.rec_date, lang))}</p></div>
      <div class="sf-af"><div class="sf-hd">${L.after}</div>${a1 ? `<div class="sf-img" style="background-image:url('${String(a1.url).replace(/'/g, "%27")}')"></div>` : `<div class="sf-noimg">${L.noAfter}</div>`}<p>${closer ? esc(closer.name) + " · " + esc(rDT(s.closed_at, lang)) : "—"}</p></div></div>`;
    const files = pdfs(s.evidence).concat(pdfs(s.close_evidence));
    const verifier = s.status === "Closed" ? (byId("staff", p.pm_id) || {}) : null;
    const sign = `<div class="sf-sign"><div><small>${L.reporter}</small><b>${esc(who.name || "")}</b><em>${esc(tr(who.title || ""))} · ${esc(rDate(s.rec_date, lang))}</em></div>
      <div><small>${L.closer}</small><b>${closer ? esc(closer.name) : "—"}</b><em>${closer ? esc(tr(closer.title)) + " · " + esc(rDate(s.closed_at, lang)) : L.sigLine}</em></div>
      <div><small>${L.verifier}</small><b>${verifier ? esc(verifier.name) : "—"}</b><em>${L.sigLine}</em></div><div><small>${L.officer}</small><b>${L.toAssign}</b><em>${L.sigLine}</em></div></div>`;
    const blocks = [];
    if (form === "A") {
      blocks.push(`<h2><i>1</i>${L.details}</h2><table class="sf-t"><tr><th>${L.project}</th><td>${esc(p.code)} ${esc(p.name)}</td><th>${L.area}</th><td>${esc(s.area || "")}</td></tr>
        <tr><th>${L.dt}</th><td>${esc(rDate(s.rec_date, lang))}</td><th>${L.by}</th><td>${esc(who.name || "")} · ${esc(tr(who.title || ""))}</td></tr></table>`);
      blocks.push(`<h2><i>2</i>${L.type} · ${L.sev}</h2><table class="sf-t"><tr><th>${L.type}</th><td>${typeRow}</td></tr><tr><th>${L.sev}</th><td>${sevRow}</td></tr></table>`);
      blocks.push(`<h2><i>3</i>${L.found}</h2><div class="sf-box">${esc(s.description || "")}</div>`);
      blocks.push(`<h2><i>4</i>${L.evidence}</h2>${ba}`);
      blocks.push(`<h2><i>5</i>${L.action}</h2><table class="sf-t"><tr><th>${L.immediate}</th><td>${esc(s.action || L.none)}</td></tr><tr><th>${L.correction}</th><td>${esc(s.correction || "—")}</td></tr>
        ${s.preventive ? `<tr><th>${L.preventive}</th><td>${esc(s.preventive)}</td></tr>` : ""}<tr><th>${L.attachments}</th><td>${L.files((s.evidence || []).length + (s.close_evidence || []).length)}${files.length ? " · " + files.map((f) => esc(f.name)).join(", ") : ""}</td></tr></table>`);
      blocks.push(`<h2><i>6</i>${L.sign}</h2>${sign}`);
    } else {
      const lk = Number(s.likelihood) || 0, cq = Number(s.consequence) || 0, score = lk * cq;
      const cell = (l, c) => { const v = l * c, cls = v >= 15 ? "sf-r" : v >= 8 ? "sf-o" : v >= 4 ? "sf-y" : "sf-g"; return `<td class="${cls}${l === lk && c === cq ? " sf-sel" : ""}">${v}</td>`; };
      const matrix = `<table class="sf-mx"><tbody>${[5, 4, 3, 2, 1].map((l) => `<tr><th>${esc(L.lik[l])} (${l})</th>${[1, 2, 3, 4, 5].map((c) => cell(l, c)).join("")}</tr>`).join("")}<tr><th></th>${[1, 2, 3, 4, 5].map((c) => `<th class="sf-c">${esc(L.con[c])}</th>`).join("")}</tr></tbody></table>`;
      blocks.push(`<h2><i>A</i>${L.event}</h2><table class="sf-t"><tr><th>${L.project}</th><td>${esc(p.code)} ${esc(p.name)}</td><th>${L.dt}</th><td>${esc(rDate(s.rec_date, lang))}</td></tr>
        <tr><th>${L.area}</th><td>${esc(s.area || "")}</td><th>${L.by}</th><td>${esc(who.name || "")}</td></tr><tr><th>${L.type}</th><td colspan="3">${typeRow}</td></tr>
        <tr><th>${L.desc}</th><td colspan="3">${esc(s.description || "")}</td></tr></table>`);
      blocks.push(`<h2><i>B</i>${L.people}</h2><table class="sf-t"><tr><th>${L.involved}</th><td>${esc(s.people_involved || L.none)}</td><th>${L.injury}</th><td>${T(L.injuries, s.injury || "None")}</td></tr><tr><th>${L.sev}</th><td colspan="3">${sevRow}</td></tr></table>`);
      blocks.push(`<div class="sf-two"><div><h2><i>C</i>${L.risk}</h2>${lk && cq ? matrix + `<div class="sf-note">${L.likely} ${lk} × ${L.conseq} ${cq} = <b>${score} · ${esc(L.levels[score >= 15 ? 5 : score >= 8 ? 4 : score >= 4 ? 3 : 1])}</b>${score >= 15 ? " " + L.stop : ""}</div>` : `<p>${L.none}</p>`}</div>
        <div><h2><i>D</i>${L.root}</h2><div class="sf-box">${esc(s.root_cause || "—")}</div></div></div>`);
      blocks.push(`<h2><i>E</i>${L.evidence}</h2>${ba}`);
      blocks.push(`<h2><i>F</i>${L.capa}</h2><table class="sf-t"><tr><th>${L.immediate}</th><td>${esc(s.action || L.none)}</td></tr><tr><th>${L.correction}</th><td>${esc(s.correction || "—")}</td></tr><tr><th>${L.preventive}</th><td>${esc(s.preventive || "—")}</td></tr>
        <tr><th>${L.attachments}</th><td>${L.files((s.evidence || []).length + (s.close_evidence || []).length)}${files.length ? " · " + files.map((f) => esc(f.name)).join(", ") : ""}</td></tr></table>`);
      const openH = s.closed_at ? Math.max(0, Math.round((new Date(s.closed_at) - new Date(s.created_at || s.rec_date)) / 3600000)) : null;
      blocks.push(`<h2><i>G</i>${L.closure}</h2><table class="sf-t"><tr><th>${L.closedOn}</th><td>${s.closed_at ? esc(rDT(s.closed_at, lang)) : "—"}</td><th>${L.timeOpen}</th><td>${openH != null ? openH + " h" : "—"}</td></tr><tr><th>${L.lessons}</th><td colspan="3">${esc(s.lessons || "—")}</td></tr></table>`);
      blocks.push(`<h2><i>H</i>${L.sign}</h2>${sign}`);
    }
    return blocks;
  }
  async function safetyPdf(s, lang) {
    const L = SFT[lang], form = safetyForm(s), no = safetyNo(s), p = byId("projects", s.project_id) || {};
    const title = form === "B" ? L.titleB : L.titleA;
    const more = (s.evidence || []).concat(s.close_evidence || []).filter((x) => x.type !== "pdf");
    sfCss();
    await makePdf({ lang, no, fileName: no + "-Form" + form + "-" + (lang === "km" ? "KH" : "EN") + ".pdf",
      head: `<div class="rp-top">${pdfLogo()}<div class="rp-title"><h1 class="sf-h1">${kmTitle(title, lang)}</h1><small>${esc(no)} · ${form === "B" ? L.formB : L.formA}</small><span class="rp-sess ${s.status === "Open" ? "sf-open" : ""}">${s.status === "Open" ? L.open : L.closed}</span></div></div>`,
      mini: (t) => `<div class="rp-mini"><span><b>${t}</b> · ${esc(p.code)} · ${esc(no)}</span><span>${form === "B" ? L.formB : L.formA}</span></div>`,
      contTitle: title + " (" + L.cont + ")", photoTitle: L.photos, blocks: safetyBlocks(s, form, L, lang),
      photos: more.length > 2 ? more.map((x, i) => ({ src: x.url, cap: (i < (s.evidence || []).filter((y) => y.type !== "pdf").length ? L.before : L.after) })) : [],
      footLeft: L.generated + " " + esc(pdfGenerated(lang)), pageLabel: L.page });
  }
  const SF_CSS = `.rp-page .sf-h1{font-size:17px;line-height:1.3}.rp-page.km .sf-h1{font-size:17px;line-height:1.55}
  .rp-page h2 i{font-style:normal;background:#2e8540;color:#fff;border-radius:4px;padding:0 6px;margin-right:6px;font-size:11px}
  .sf-t th{background:#eef6ef;width:20%;text-transform:none!important;font-size:11px!important;color:#3b4b41!important;border:1px solid #d5dfd6;vertical-align:top}.sf-t td{border:1px solid #d5dfd6;vertical-align:top}
  .sf-t.sf-cols th{width:auto}.sf-t .sf-wide{width:46%!important}.rp-page .sf-t .sf-num{text-align:right;white-space:nowrap}
  .sf-chk{display:inline-flex;align-items:center;gap:5px;margin:0 10px 2px 0;white-space:nowrap;vertical-align:top}
  .sf-chk i{position:relative;flex:0 0 12px;width:12px;height:12px;border:1.4px solid #3b4b41;border-radius:2px;display:block;font-style:normal}
  .sf-chk i.sf-on{background:#2e8540;border-color:#2e8540}.sf-chk i.sf-on::after{content:"";position:absolute;left:2.6px;top:.4px;width:3.2px;height:6.4px;border:solid #fff;border-width:0 1.8px 1.8px 0;transform:rotate(45deg)}
  .sf-sev{display:inline-block;padding:1px 10px;border-radius:4px;margin-right:6px;border:1px solid #d5dfd6;color:#8a93a6}.sf-sev.sf-on{color:#fff;font-weight:700}.sf-sev.sf-low{background:#1a7f42;border-color:#1a7f42}.sf-sev.sf-medium{background:#b97800;border-color:#b97800}.sf-sev.sf-high{background:#c0362c;border-color:#c0362c}
  .sf-box{border:1px solid #d5dfd6;border-radius:6px;padding:8px 10px;min-height:44px;white-space:pre-wrap}.sf-box.rp-contd{min-height:0}
  .sf-ba{display:grid;grid-template-columns:1fr 1fr;gap:12px}.sf-ba>div{border:1px solid #d5dfd6;border-radius:8px;overflow:hidden}.sf-ba .sf-hd{display:block;padding:5px 9px;color:#fff;font-weight:700;font-size:11.5px}.sf-ba .sf-bf .sf-hd{background:#c0362c}.sf-ba .sf-af .sf-hd{background:#1a7f42}
  .sf-ba .sf-img{height:200px;background:#f3f5f8 center/contain no-repeat}.sf-ba .sf-noimg{height:200px;background:#f3f5f8;display:flex;align-items:center;justify-content:center;color:#8a93a6;font-size:12px;text-align:center;padding:0 12px}.sf-ba p{padding:5px 9px;font-size:11px;color:#4a5a50}
  .sf-sign{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.sf-sign>div{border:1px solid #d5dfd6;border-radius:6px;padding:7px 9px;min-height:76px;font-size:11.5px;display:flex;flex-direction:column}.sf-sign small{display:block;color:#6b7488;font-size:10px}.sf-sign em{margin-top:auto;display:block;border-top:1px dashed #9aa79f;padding-top:3px;font-style:normal;font-size:9.5px;color:#7d8c83}
  .sf-two{display:grid;grid-template-columns:1.1fr .9fr;gap:14px;align-items:start}.sf-mx{width:auto!important;border-collapse:separate!important;border-spacing:2px}.sf-mx td{width:34px;height:22px;text-align:center;font-weight:700;border:0!important;border-radius:3px;padding:0!important;font-size:10.5px;vertical-align:middle!important}
  .sf-mx th{font-size:9.5px!important;padding:0 5px!important;border:0!important;text-transform:none!important;color:#5b6b61!important;white-space:nowrap;vertical-align:middle!important}.sf-mx th.sf-c{text-align:center;white-space:normal;line-height:1.2}
  .sf-mx .sf-g{background:#cfe9d4}.sf-mx .sf-y{background:#fbe7a6}.sf-mx .sf-o{background:#f7c08a}.sf-mx .sf-r{background:#f2a39c}.sf-mx td.sf-sel{outline:2.5px solid #121a2c;outline-offset:-2px}
  .sf-note{background:#f4f8f2;border-left:3px solid #2e8540;padding:6px 9px;font-size:11.5px;margin-top:6px}.rp-sess.sf-open{background:#c0362c}
  .rp-page.km .sf-chk i{flex-basis:13px;width:13px;height:13px}`;
  SCREENS.safety = (u) => {
    const rows = db.safety.filter((s) => inScope(u, s.project_id)).filter(byProjectFilter).filter((s) => matchSearch(s, ["description", "rec_type"])).sort((a, b) => String(b.rec_date).localeCompare(String(a.rec_date)));
    const open = rows.filter((s) => s.status === "Open").length;
    return `<h1>Safety</h1><div class="alert info">Every record needs a photo, image or PDF. Near misses and incidents stay open until a PM, the Site Manager or a site engineer closes them with proof of the correction.</div>
      <div class="tiles"><div class="tile"><small>Toolbox talks (30 days)</small><b>${rows.filter((s) => s.rec_type === "Toolbox talk" && daysSince(s.rec_date) <= 30).length}</b></div>
      <div class="tile ${open ? "warn" : ""}"><small>Open near misses / incidents</small><b>${open}</b></div></div>
      ${toolbar(u, { buttons: can(u, "safety", "edit") ? btn("New record", () => newSafety(u), "primary") : "" })}
      ${table([{ label: "Date", get: (s) => fmtDate(s.rec_date) }, { label: "Type", get: (s) => esc(s.rec_type) }, { label: "Description", get: (s) => esc(s.description) },
        { label: "Project", get: (s) => esc(projLabel(s.project_id)) }, { label: "Severity", get: (s) => badge(s.severity) }, { label: "Status", get: (s) => badge(s.status) }], rows, openSafety)}`;
  };

  // ================= SITE VISIT REPORTS (SVR) =================
  // A visit to a possible new job (new client, renovation or new construction). Not part of a project.
  // When the job is won, one tap turns the SVR into a new project and the SVR stays linked as its first site report.
  // Everyone can use it except the Finance and Procurement teams.
  const SVR_STATUS = ["Lead", "Quoted", "Won", "Lost"];
  const SVR_WORK = ["New construction", "Renovation", "Fit-out", "MEP upgrade", "Assessment only"];
  const SVR_COND = ["Good", "Fair", "Poor", "None"];
  const SVR_CONSTRAINTS = [["truck", "Truck access"], ["crane", "Crane possible"], ["parking", "Parking nearby"], ["neighbours", "Neighbours close: noise/dust control"],
    ["power", "EDC power available"], ["power3", "3-phase power"], ["water", "City water"], ["sewer", "Sewer connection"], ["hours", "Work hours limited by Sangkat"]];
  const SVR_DECISION = [["Go", "Go: prepare quotation"], ["More info", "Need more information"], ["No", "Not for GID"]];
  const svrAccess = (u) => isSysAdmin(u) || (can(u, "svr", "view") && !hasTag(u, "PROC") && groupsOf(u)[0] !== "FIN");
  const svrCanEdit = (u, v) => svrAccess(u) && can(u, "svr", "edit") && (!v || v.author_id === u.id || split(v.visited_by).includes(u.id) || can(u, "svr", "approve"));
  const svrVisitors = (v) => split(v.visited_by).map((id) => byId("staff", id)).filter(Boolean);
  function nextSvrNo() {
    const y = today().slice(0, 4), re = new RegExp("^SVR-" + y + "-(\\d+)$");
    const n = Math.max(0, ...db.site_visits.map((v) => { const m = String(v.svr_no || "").match(re); return m ? Number(m[1]) : 0; }));
    return "SVR-" + y + "-" + String(n + 1).padStart(4, "0");
  }
  const svrValue = (v) => v.quote_value || v.est_value || 0;
  function newSvr(u, v) {
    const isNew = !v; v = v || {};
    const f = {
      client: v.client || "", contact_name: v.contact_name || "", contact_phone: v.contact_phone || "", contact_telegram: v.contact_telegram || "", address: v.address || "", city: v.city || "Phnom Penh",
      visit_date: v.visit_date || today(), time_from: v.time_from || nowHM(), time_to: v.time_to || "", visited_by: split(v.visited_by || u.id), lead_source: v.lead_source || "", work_type: v.work_type || "Renovation",
      requirements: v.requirements || "", budget_min: v.budget_min || "", budget_max: v.budget_max || "", timeline: v.timeline || "", scopes: (v.scopes || []).slice(),
      conditions: (v.conditions || []).map((x) => Object.assign({}, x)), constraints: (v.constraints || []).slice(), plot_size: v.plot_size || "", floors: v.floors || "", floor_height: v.floor_height || "", floor_area: v.floor_area || "",
      risks: v.risks || "", opportunities: v.opportunities || "", photos: (v.photos || []).slice(), captions: (v.captions || []).slice(), decision: v.decision || "Go", est_value: v.est_value || "", proposed_team: v.proposed_team || "",
      actions: (v.actions && v.actions.length ? v.actions : [{ action: "Quotation to client", who: "", by: "" }]).map((x) => Object.assign({}, x)), quote_due: v.quote_due || ""
    };
    const inp = (k, label, opt) => { opt = opt || {}; return `<label class="field${opt.cls ? " " + opt.cls : ""}"><span>${label}${opt.req ? " *" : ""}</span><input data-k="${k}" ${opt.type ? `type="${opt.type}"` : ""} ${opt.ph ? `placeholder="${esc(opt.ph)}"` : ""} ${opt.mode ? `inputmode="${opt.mode}"` : ""} value="${esc(f[k])}"></label>`; };
    const area = (k, label, ph) => `<label class="field"><span>${label}</span><textarea data-k="${k}" rows="3" ${ph ? `placeholder="${esc(ph)}"` : ""}>${esc(f[k])}</textarea></label>`;
    const sel = (k, label, opts) => `<label class="field"><span>${label}</span><select data-k="${k}">${opts.map((o) => { const [val, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${f[k] === val ? "selected" : ""}>${esc(t)}</option>`; }).join("")}</select></label>`;
    const people = staffNow().filter((s) => svrAccess(s)).sort(orgSort);
    const condRows = () => f.scopes.length ? `<table class="scopet edit svrcond"><thead><tr><th>Scope</th><th>Condition</th><th>Notes</th></tr></thead><tbody>${f.scopes.map((k) => { const c = f.conditions.find((x) => x.scope === k) || { scope: k, cond: "", note: "" };
        return `<tr data-scope="${esc(k)}"><td><b>${esc(k)}</b></td><td><select class="c-cond"><option value="">–</option>${SVR_COND.map((o) => `<option ${c.cond === o ? "selected" : ""}>${o}</option>`).join("")}</select></td><td><input class="c-note" value="${esc(c.note || "")}" placeholder="What did you see?"></td></tr>`; }).join("")}</tbody></table>` : '<p class="muted small">Choose the scope above first.</p>';
    const actRows = () => f.actions.map((a, i) => `<div class="svract" data-i="${i}"><input class="a-act" placeholder="Action" value="${esc(a.action || "")}"><select class="a-who"><option value="">Who</option>${people.map((s) => `<option value="${s.id}" ${a.who === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select><input class="a-by" type="date" value="${esc(a.by || "")}"><button type="button" class="rm" data-arm="${i}" aria-label="Remove action">×</button></div>`).join("");
    const photosHtml = () => `<div class="capgrid">${f.photos.map((p, i) => `<div class="cap"><span class="ph"><img src="${p}" alt="Photo ${i + 1}"><button type="button" class="rm" data-prm="${i}" aria-label="Remove photo">×</button></span><input data-cap="${i}" placeholder="Caption for photo ${i + 1}" value="${esc(f.captions[i] || "")}"></div>`).join("")}</div>`;
    const sec = (n, t) => `<h4 class="svrh"><i>${n}</i>${t}</h4>`;
    const html = `<form id="svform" novalidate>
      <p class="muted small">${isNew ? "Report number is given when you save: " + esc(nextSvrNo()) : esc(v.svr_no)} · Option B: Site Visit &amp; Survey Report</p>
      ${sec(1, "Visit details")}<div class="grid2f">${inp("client", "Client / prospect", { req: 1, ph: "Company or owner name" })}${inp("contact_name", "Contact person")}${inp("contact_phone", "Contact phone", { req: 1, mode: "tel", ph: "012 345 678" })}${inp("contact_telegram", "Telegram", { ph: "@username" })}</div>
      ${inp("address", "Site address", { req: 1, ph: "Street, Sangkat, Khan, city" })}<div class="grid2f">${inp("city", "City / province")}${sel("work_type", "Type of work", SVR_WORK)}</div>
      ${locationField({ lat: v.lat, lng: v.lng })}
      <div class="grid3f">${inp("visit_date", "Visit date", { type: "date", req: 1 })}${inp("time_from", "From", { type: "time" })}${inp("time_to", "To", { type: "time" })}</div>
      <fieldset class="pickset"><legend>Visited by *</legend><div class="pickgrid">${people.map((s) => `<label class="pick"><input type="checkbox" name="vby" value="${s.id}" ${f.visited_by.includes(s.id) ? "checked" : ""}>${avatar(s)}<span><b>${esc(s.name)}</b><small>${esc(s.title)}</small></span></label>`).join("")}</div></fieldset>
      ${inp("lead_source", "Lead source", { ph: "Referral, Facebook, tender, past client…" })}
      ${sec(2, "Client requirements")}${area("requirements", "What the client wants *", "Use of the building, size, special needs")}
      <div class="grid3f">${inp("budget_min", "Budget from (USD)", { type: "number", mode: "numeric" })}${inp("budget_max", "Budget to (USD)", { type: "number", mode: "numeric" })}${inp("timeline", "Wanted timeline", { ph: "Start / finish" })}</div>
      ${scopePicker(f.scopes)}
      ${sec(3, "Existing condition by scope")}<div id="sv-cond">${condRows()}</div>
      ${sec(4, "Site constraints")}<div class="pickgrid svrcons">${SVR_CONSTRAINTS.map(([k, t]) => `<label class="pick"><input type="checkbox" name="cons" value="${k}" ${f.constraints.includes(k) ? "checked" : ""}><span><b>${t}</b></span></label>`).join("")}</div>
      ${sec(5, "Rough measurements")}<div class="grid2f">${inp("plot_size", "Plot", { ph: "4.2 m x 18 m" })}${inp("floors", "Floors", { ph: "3 + roof" })}${inp("floor_height", "Floor-to-floor height", { ph: "3.6 m" })}${inp("floor_area", "Total floor area", { ph: "about 230 m2" })}</div>
      ${sec(6, "Risks and opportunities")}${area("risks", "Risks")}${area("opportunities", "Opportunities")}
      ${sec(7, "Photo log *")}<div class="field"><label class="btn"><input type="file" accept="image/*" capture="environment" id="sv-cam" hidden>${svgI("camera")} Take photo</label> <label class="btn"><input type="file" accept="image/*" multiple id="sv-ph" hidden>Choose photos</label><div id="sv-photos">${photosHtml()}</div><small class="help">At least one photo. Write a short caption under each; captions go into the PDF.</small></div>
      ${sec(8, "Recommendation")}${sel("decision", "Go / no-go", SVR_DECISION)}<div class="grid2f">${inp("est_value", "Estimated value (USD)", { type: "number", mode: "numeric" })}${inp("quote_due", "Quotation due", { type: "date" })}</div>${inp("proposed_team", "Proposed team if awarded", { ph: "PM, QS, design, site" })}
      ${sec(9, "Follow-up actions")}<div id="sv-acts">${actRows()}</div><button type="button" class="btn small" id="sv-addact">+ Add action</button>
      <div class="form-actions"><button type="button" class="btn" data-act="${act(modalBack)}">Cancel</button><button type="submit" class="btn primary">${isNew ? "Save site visit" : "Save changes"}</button></div></form>`;
    openModal(isNew ? "New site visit" : "Edit · " + v.svr_no, html, (m) => {
      const form = m.querySelector("#svform");
      wireLocation(m); wireScopePicker(m);
      const readCond = () => m.querySelectorAll(".svrcond tr[data-scope]").forEach((tr) => { const k = tr.dataset.scope; let c = f.conditions.find((x) => x.scope === k); if (!c) { c = { scope: k }; f.conditions.push(c); } c.cond = tr.querySelector(".c-cond").value; c.note = tr.querySelector(".c-note").value; });
      const readActs = () => m.querySelectorAll(".svract").forEach((d) => { const a = f.actions[d.dataset.i]; a.action = d.querySelector(".a-act").value; a.who = d.querySelector(".a-who").value; a.by = d.querySelector(".a-by").value; });
      const paintCond = () => { readCond(); f.scopes = pickedScopes(form); m.querySelector("#sv-cond").innerHTML = condRows(); translateNow(m.querySelector("#sv-cond")); };
      const paintActs = () => { m.querySelector("#sv-acts").innerHTML = actRows(); m.querySelectorAll("[data-arm]").forEach((b) => b.onclick = () => { readActs(); f.actions.splice(Number(b.dataset.arm), 1); paintActs(); }); translateNow(m.querySelector("#sv-acts")); };
      const paintPh = () => { m.querySelector("#sv-photos").innerHTML = photosHtml();
        m.querySelectorAll("[data-prm]").forEach((b) => b.onclick = () => { const i = Number(b.dataset.prm); f.photos.splice(i, 1); f.captions.splice(i, 1); paintPh(); });
        m.querySelectorAll("[data-cap]").forEach((x) => x.oninput = () => { f.captions[Number(x.dataset.cap)] = x.value; }); translateNow(m.querySelector("#sv-photos")); };
      const addPh = async (e) => { for (const file of e.target.files) { try { f.photos.push(await compressImage(file)); f.captions.push(""); } catch (x) { toast("Could not read a photo", true); } } e.target.value = ""; paintPh(); };
      m.querySelector("#sv-cam").onchange = addPh; m.querySelector("#sv-ph").onchange = addPh; paintPh(); paintActs();
      form.addEventListener("input", (e) => { const k = e.target.dataset && e.target.dataset.k; if (k) f[k] = e.target.value; });
      form.addEventListener("change", (e) => { const k = e.target.dataset && e.target.dataset.k; if (k) f[k] = e.target.value; if (e.target.name === "scope" || e.target.classList.contains("sc-full")) paintCond(); });
      m.querySelector("#sv-addact").onclick = () => { readActs(); f.actions.push({ action: "", who: "", by: "" }); paintActs(); };
      form.addEventListener("submit", async (e) => {
        e.preventDefault(); readCond(); readActs();
        f.scopes = pickedScopes(form); f.visited_by = [...form.querySelectorAll('input[name="vby"]:checked')].map((x) => x.value); f.constraints = [...form.querySelectorAll('input[name="cons"]:checked')].map((x) => x.value);
        const miss = [!f.client.trim() && "client", !f.contact_phone.trim() && "contact phone", !f.address.trim() && "site address", !f.visit_date && "visit date", !f.visited_by.length && "who visited", !f.requirements.trim() && "what the client wants", !f.scopes.length && "scope", !f.photos.length && "at least one photo"].filter(Boolean);
        if (miss.length) { toast("Please fill in: " + miss.join(", ") + ".", true); return; }
        const ll = parseLatLng(form.querySelector("#site_loc").value);
        if (!ll) { toast("Please set the site location (GPS pin): tap “Use my location” or paste the map link.", true); return; }
        const b = form.querySelector("button[type=submit]"); b.disabled = true; b.textContent = "Saving…";
        try {
          const photos = await storeFiles(f.photos, "svr");
          const row = Object.assign({}, f, { visited_by: f.visited_by.join(","), photos, captions: f.photos.map((_, i) => (f.captions[i] || "").trim()), conditions: f.conditions.filter((c) => f.scopes.includes(c.scope) && (c.cond || c.note)),
            actions: f.actions.filter((a) => (a.action || "").trim()).map((a) => Object.assign({ done: false }, a)), budget_min: Number(f.budget_min) || null, budget_max: Number(f.budget_max) || null, est_value: Number(f.est_value) || null,
            quote_due: f.quote_due || null, lat: ll ? ll.lat : null, lng: ll ? ll.lng : null });
          if (isNew) { row.svr_no = nextSvrNo(); row.status = "Lead"; row.author_id = u.id; await save("site_visits", row, (r) => r.svr_no + " site visit: " + r.client); toast(row.svr_no + " saved"); }
          else { await patch("site_visits", v.id, row, v.svr_no + " updated"); toast(v.svr_no + " updated"); }
          closeModal(); render();
        } catch (err) { b.disabled = false; b.textContent = "Save"; toast(err.message || String(err), true); }
      });
    });
  }
  function svrSetStatus(v, status) {
    const u = me();
    if (status === "Quoted") return formModal("Quotation sent · " + v.svr_no, [{ name: "quote_value", label: "Quotation value (USD)", type: "number", required: true, value: v.quote_value || v.est_value || "" }],
      async (x) => { await patch("site_visits", v.id, { status: "Quoted", quote_value: Number(x.quote_value) || null }, v.svr_no + " quotation sent: " + money(x.quote_value)); }, "Save");
    if (status === "Lost") return formModal("Lost · " + v.svr_no, [{ name: "lost_reason", label: "Why did we lose it?", type: "textarea", required: true }],
      async (x) => { await patch("site_visits", v.id, { status: "Lost", lost_reason: x.lost_reason }, v.svr_no + " lost: " + x.lost_reason); }, "Save");
    if (status === "Lead") return patch("site_visits", v.id, { status: "Lead" }, v.svr_no + " back to lead").then(() => { closeModal(); render(); });
    if (status === "Won") {
      const pms = inGroup("PM");
      return formModal("Won · make project from " + v.svr_no, [
        codeField(""),
        { name: "name", label: "Project name", required: true, value: (v.work_type || "Project") + " · " + String(v.client).replace(/\s*\(.*\)$/, "") },
        { name: "pm_id", label: "Project Manager", type: "select", options: staffOptions(pms), required: true },
        { name: "start_date", label: "Start", type: "date" }, { name: "end_date", label: "Finish", type: "date" },
        { name: "contract_value", label: "Contract value (USD)", type: "number", value: v.quote_value || v.est_value || "" }
      ], async (x) => {
        if (!hasSitePin(v)) throw new Error("This site visit has no GPS pin. Edit the SVR and set the site location first.");
        codeFromForm(x);
        const p = await save("projects", Object.assign(x, { client: v.client, location: v.city || "", lat: v.lat, lng: v.lng, status: "Active", progress: 0, budget: null, scopes: defaultShares(v.scopes && v.scopes.length ? v.scopes : ["Architecture"]) }), "New project " + x.code + " from " + v.svr_no);
        await patch("site_visits", v.id, { status: "Won", project_id: p.id }, v.svr_no + " won: project " + x.code);
        toast(p.code + " created from " + v.svr_no);
      }, "Create project", { onReady: (m) => wireCodePreview(m) });
    }
  }
  function openSvr(v) {
    const u = me(), acts = [];
    if (svrCanEdit(u, v) && v.status !== "Won") acts.push(btn("Edit", () => newSvr(u, v)));
    if (svrCanEdit(u, v)) {
      if (v.status === "Lead") acts.push(btn("Quotation sent", () => svrSetStatus(v, "Quoted")));
      if (["Lead", "Quoted"].includes(v.status)) { acts.push(btn("Lost", () => svrSetStatus(v, "Lost"), "danger")); if (canManageProject(u)) acts.push(btn("Won: make project", () => svrSetStatus(v, "Won"), "primary")); }
      if (v.status === "Lost") acts.push(btn("Reopen", () => svrSetStatus(v, "Lead")));
    }
    if (hasTag(u, "MD") && !v.approved_by) acts.push(btn("Approve report", async () => { await patch("site_visits", v.id, { approved_by: u.id, approved_at: nowIso() }, v.svr_no + " approved by " + u.name); closeModal(); render(); }, "primary"));
    acts.push(btn("PDF English", () => svrPdf(v, "en")) + btn("PDF ខ្មែរ", () => svrPdf(v, "km")));
    const p = v.project_id ? byId("projects", v.project_id) : null;
    const cons = (v.constraints || []).map((k) => (SVR_CONSTRAINTS.find((c) => c[0] === k) || [k, k])[1]);
    const condT = (v.conditions || []).length ? `<table class="scopet"><thead><tr><th>Scope</th><th>Condition</th><th>Notes</th></tr></thead><tbody>${v.conditions.map((c) => `<tr><td><b>${esc(c.scope)}</b></td><td>${c.cond ? badge(c.cond) : ""}</td><td>${esc(c.note || "")}</td></tr>`).join("")}</tbody></table>` : '<p class="muted small">Not recorded.</p>';
    const actT = (v.actions || []).length ? `<ul class="hist svracts">${v.actions.map((a, i) => `<li><label class="check"><input type="checkbox" data-done="${i}" ${a.done ? "checked" : ""} ${can(u, "svr", "edit") ? "" : "disabled"}> <span><b>${esc(a.action)}</b> <small>${esc(staffName(a.who))}${a.by ? " · by " + esc(fmtDate(a.by)) : ""}</small></span></label></li>`).join("")}</ul>` : '<p class="muted small">None.</p>';
    detail(v.svr_no + " · " + v.client, [["Status", badge(v.status) + (p ? ` → <a href="#" data-act="${act(() => openProject(p))}">${esc(p.code)}</a>` : "") + (v.approved_by ? ` <span class="tag ok">Approved by ${esc(staffName(v.approved_by))}</span>` : "")],
      ["Contact", esc([v.contact_name, v.contact_phone, v.contact_telegram].filter(Boolean).join(" · "))], ["Site", esc(v.address) + (hasSitePin(v) ? ` · <a href="https://maps.google.com/?q=${v.lat},${v.lng}" target="_blank" rel="noopener">open map</a>` : "")],
      ["Visit", fmtDate(v.visit_date) + " · " + esc([v.time_from, v.time_to].filter(Boolean).join("–"))], ["Visited by", esc(svrVisitors(v).map((s) => s.name).join(", "))], ["Type of work", esc(v.work_type)], ["Lead source", esc(v.lead_source)],
      ["Client wants", esc(v.requirements)], ["Budget", v.budget_min || v.budget_max ? esc(money(v.budget_min || 0) + " – " + money(v.budget_max || 0)) : ""], ["Timeline", esc(v.timeline)], ["Scope", esc((v.scopes || []).join(", "))],
      ["Site constraints", esc(cons.join(", "))], ["Measurements", esc([v.plot_size && "Plot " + v.plot_size, v.floors && v.floors + " floors", v.floor_height && "height " + v.floor_height, v.floor_area].filter(Boolean).join(" · "))],
      ["Risks", esc(v.risks)], ["Opportunities", esc(v.opportunities)], ["Recommendation", esc((SVR_DECISION.find((d) => d[0] === v.decision) || ["", v.decision || ""])[1]) + (v.est_value ? " · est. " + money(v.est_value) : "")],
      v.quote_value ? ["Quotation", money(v.quote_value) + (v.quote_due ? " · due " + fmtDate(v.quote_due) : "")] : v.quote_due ? ["Quotation due", fmtDate(v.quote_due)] : null, v.lost_reason ? ["Lost because", esc(v.lost_reason)] : null, ["Proposed team", esc(v.proposed_team)]],
      acts.join(""), `<h4>Existing condition by scope</h4>${condT}<h4>Follow-up actions</h4>${actT}<h4>Photo log</h4>${gallery(v.photos || [], "", v.captions || [])}`);
    const md = $("#modal"); if (md) { md.querySelector(".modal").classList.add("wide");
      md.querySelectorAll("[data-done]").forEach((cb) => cb.onchange = async () => { const list = (v.actions || []).map((a) => Object.assign({}, a)); list[cb.dataset.done].done = cb.checked; await patch("site_visits", v.id, { actions: list }, v.svr_no + ": " + list[cb.dataset.done].action + (cb.checked ? " done" : " reopened")); }); }
  }
  SCREENS.svr = (u) => {
    if (!svrAccess(u)) return `<h1>Site visits</h1>${empty("You do not have access to site visit reports.")}`;
    const all = db.site_visits.slice().sort((a, b) => String(b.visit_date).localeCompare(String(a.visit_date)) || String(b.svr_no).localeCompare(String(a.svr_no)));
    const T = tabs("svr", [["open", "Open leads"], ["all", "All"], ["Won", "Won"], ["Lost", "Lost"]]);
    const rows = all.filter((v) => T.cur === "all" ? true : T.cur === "open" ? ["Lead", "Quoted"].includes(v.status) : v.status === T.cur).filter((v) => matchSearch(v, ["svr_no", "client", "address", "contact_name"]));
    const y = today().slice(0, 4), done = all.filter((v) => ["Won", "Lost"].includes(v.status) && String(v.visit_date).startsWith(y));
    const due = all.filter((v) => v.status === "Lead" && v.quote_due && daysUntil(v.quote_due) <= 7);
    return `<h1>Site visits</h1><p class="muted">Site Visit Reports (SVR) for possible new jobs. When a job is won, make it a project in one tap.</p>
      <div class="tiles"><div class="tile"><small>Open leads</small><b>${all.filter((v) => v.status === "Lead").length}</b></div><div class="tile ${due.length ? "warn" : ""}"><small>Quotations due in 7 days</small><b>${due.length}</b></div>
      <div class="tile"><small>Quoted, waiting</small><b>${all.filter((v) => v.status === "Quoted").length}</b></div><div class="tile"><small>Won ${y} (win rate)</small><b>${done.filter((v) => v.status === "Won").length} <small>${done.length ? Math.round(done.filter((v) => v.status === "Won").length * 100 / done.length) + "%" : ""}</small></b></div></div>
      ${T.html}${toolbar(u, { project: false, buttons: can(u, "svr", "edit") ? btn("New site visit", () => newSvr(u), "primary") : "" })}
      ${table([{ label: "No.", get: (v) => `<small>${esc(v.svr_no)}</small>` }, { label: "Client", get: (v) => `<b>${esc(v.client)}</b><br><small>${esc(v.address)}</small>` }, { label: "Visit", get: (v) => fmtDate(v.visit_date) },
        { label: "Type", get: (v) => esc(v.work_type) }, { label: "Scope", get: (v) => `<small>${esc((v.scopes || []).join(", "))}</small>` }, { label: "Value", get: (v) => svrValue(v) ? money(svrValue(v)) : "" },
        { label: "Status", get: (v) => badge(v.status) + (v.project_id ? ` <small>${esc(projLabel(v.project_id))}</small>` : "") }], rows, openSvr)}`;
  };
  function svrDashCard() {
    const all = db.site_visits, open = all.filter((v) => ["Lead", "Quoted"].includes(v.status)), y = today().slice(0, 4);
    const won = all.filter((v) => v.status === "Won" && String(v.visit_date).startsWith(y)), lost = all.filter((v) => v.status === "Lost" && String(v.visit_date).startsWith(y));
    const recent = all.slice().sort((a, b) => String(b.visit_date).localeCompare(String(a.visit_date))).slice(0, 4);
    return `<section class="card c4 svrcard"><div class="card-head"><h2>Site visits</h2><a class="link" href="#svr">View all</a></div>${svrDashBody()}</section>`;
  }
  function svrDashBody() {
    const all = db.site_visits, open = all.filter((v) => ["Lead", "Quoted"].includes(v.status)), y = today().slice(0, 4);
    const won = all.filter((v) => v.status === "Won" && String(v.visit_date).startsWith(y)), lost = all.filter((v) => v.status === "Lost" && String(v.visit_date).startsWith(y));
    const recent = all.slice().sort((a, b) => String(b.visit_date).localeCompare(String(a.visit_date))).slice(0, 4);
    return `<div class="svrcard"><div class="svrstats"><div><b>${open.length}</b><small>Open leads</small></div><div><b>${money(open.reduce((a, v) => a + svrValue(v), 0))}</b><small>Pipeline value</small></div><div><b>${won.length}/${won.length + lost.length}</b><small>Won ${y}</small></div></div>
      <ul class="hist">${recent.map((v) => `<li data-act="${act(() => openSvr(v))}" class="click"><b>${esc(v.svr_no)}</b> ${esc(v.client)} ${badge(v.status)}<small>${esc(fmtDate(v.visit_date))} · ${esc(v.work_type)}</small></li>`).join("") || "<li>No site visits yet.</li>"}</ul></div>`;
  }
  // ---------- SVR PDF (Option B: Site Visit & Survey Report) ----------
  const SVT = {
    en: { title: "Site Visit & Survey Report", form: "Form GID-SVR-B", details: "Visit details", client: "Client / prospect", contact: "Contact", address: "Site address", gps: "GPS pin", visit: "Visit date / time", by: "Visited by",
      source: "Lead source", work: "Type of work", req: "Client requirements", wants: "What the client wants", budget: "Budget range", timeline: "Wanted timeline", scope: "Scope asked", cond: "Existing condition by scope",
      cScope: "Scope", cCond: "Condition", cNote: "Notes", cons: "Site constraints", meas: "Rough measurements", plot: "Plot", floors: "Floors", height: "Floor-to-floor", area: "Total floor area", risks: "Risks and opportunities",
      risk: "Risks", opp: "Opportunity", photos: "Photo log", rec: "Recommendation", go: "Go / no-go", est: "Estimated value", team: "Proposed team if awarded", acts: "Follow-up actions", aAct: "Action", aWho: "Who", aBy: "By", aSt: "Status",
      open: "Open", done: "Done", conv: "When the job is awarded: the system turns this SVR into a new project (client, site pin, scope and photos copied), and the SVR stays linked as the first site report.",
      convDone: (c) => "Awarded: this SVR became project " + c + ".", sign: "Sign-off", sVisit: "Visited by", sQs: "QS / estimator", sAppr: "Approved by", sClient: "Client (optional)", sig: "Signature / date", md: "Managing Director",
      recorded: "recorded on site", none: "—", status: { Lead: "LEAD", Quoted: "QUOTED", Won: "WON", Lost: "LOST" }, due: "QUOTE DUE",
      condMap: {}, workMap: {}, decMap: { Go: "Go: prepare quotation", "More info": "Need more information", No: "Not for GID" }, consMap: Object.fromEntries(SVR_CONSTRAINTS),
      generated: "GID Management System · generated", page: (a, b) => "Page " + a + " of " + b, cont: "continued", lost: "Lost because" },
    km: { title: "របាយការណ៍ចុះពិនិត្យ និងស្ទង់ទីតាំង", form: "ទម្រង់ GID-SVR-B", details: "ព័ត៌មានការចុះពិនិត្យ", client: "អតិថិជន", contact: "ទំនាក់ទំនង", address: "អាសយដ្ឋានទីតាំង", gps: "ចំណុច GPS", visit: "កាលបរិច្ឆេទ / ម៉ោង", by: "ចុះពិនិត្យដោយ",
      source: "ប្រភពអតិថិជន", work: "ប្រភេទការងារ", req: "តម្រូវការអតិថិជន", wants: "អ្វីដែលអតិថិជនចង់បាន", budget: "ថវិកាប្រហាក់ប្រហែល", timeline: "ពេលវេលាដែលចង់បាន", scope: "វិសាលភាពដែលស្នើ", cond: "ស្ថានភាពបច្ចុប្បន្នតាមផ្នែក",
      cScope: "ផ្នែក", cCond: "ស្ថានភាព", cNote: "កំណត់ចំណាំ", cons: "លក្ខខណ្ឌទីតាំង", meas: "ការវាស់វែងប្រហាក់ប្រហែល", plot: "ដី", floors: "ជាន់", height: "កម្ពស់ជាន់", area: "ផ្ទៃក្រឡាសរុប", risks: "ហានិភ័យ និងឱកាស",
      risk: "ហានិភ័យ", opp: "ឱកាស", photos: "រូបថត", rec: "អនុសាសន៍", go: "សម្រេចចិត្ត", est: "តម្លៃប៉ាន់ស្មាន", team: "ក្រុមដែលស្នើ បើទទួលបានការងារ", acts: "សកម្មភាពបន្ត", aAct: "សកម្មភាព", aWho: "អ្នកទទួលខុសត្រូវ", aBy: "ត្រឹម", aSt: "ស្ថានភាព",
      open: "មិនទាន់", done: "រួចរាល់", conv: "ពេលទទួលបានការងារ៖ ប្រព័ន្ធបង្កើតគម្រោងថ្មីពី SVR នេះ (អតិថិជន ទីតាំង វិសាលភាព និងរូបថត) ហើយ SVR ក្លាយជារបាយការណ៍ទីតាំងដំបូងរបស់គម្រោង។",
      convDone: (c) => "ទទួលបានការងារ៖ SVR នេះបានក្លាយជាគម្រោង " + c + "។", sign: "ហត្ថលេខា", sVisit: "ចុះពិនិត្យដោយ", sQs: "QS / អ្នកប៉ាន់ស្មាន", sAppr: "អនុម័តដោយ", sClient: "អតិថិជន (មិនចាំបាច់)", sig: "ហត្ថលេខា / កាលបរិច្ឆេទ", md: "នាយកគ្រប់គ្រង",
      recorded: "កត់ត្រានៅទីតាំង", none: "—", status: { Lead: "អតិថិជនសក្តានុពល", Quoted: "បានផ្ញើតារាងតម្លៃ", Won: "ទទួលបានការងារ", Lost: "មិនបានការងារ" }, due: "ផុតកំណត់តារាងតម្លៃ",
      condMap: { Good: "ល្អ", Fair: "មធ្យម", Poor: "ខ្សោយ", None: "គ្មាន" }, workMap: { "New construction": "សាងសង់ថ្មី", Renovation: "ជួសជុលកែលម្អ", "Fit-out": "តុបតែងខាងក្នុង", "MEP upgrade": "កែលម្អប្រព័ន្ធ MEP", "Assessment only": "វាយតម្លៃតែប៉ុណ្ណោះ" },
      decMap: { Go: "យល់ព្រម៖ រៀបចំតារាងតម្លៃ", "More info": "ត្រូវការព័ត៌មានបន្ថែម", No: "មិនសមស្របសម្រាប់ GID" },
      consMap: { truck: "ឡានធំចូលបាន", crane: "អាចប្រើស្ទូច", parking: "មានចំណតក្បែរ", neighbours: "ផ្ទះជិតខាង៖ គ្រប់គ្រងសំឡេង/ធូលី", power: "មានភ្លើង EDC", power3: "ភ្លើង 3 ហ្វាស", water: "ទឹករដ្ឋ", sewer: "ភ្ជាប់លូក្រុង", hours: "ម៉ោងការងារកំណត់ដោយសង្កាត់" },
      generated: "បង្កើតដោយប្រព័ន្ធគ្រប់គ្រង GID ·", page: (a, b) => "ទំព័រ " + a + "/" + b, cont: "បន្ត", lost: "មូលហេតុមិនបាន" }
  };
  async function svrPdf(v, lang) {
    const L = SVT[lang], tr = pdfTr(lang), T = (m, x) => esc((m && m[x]) || tr(x || "")), vis = svrVisitors(v), qs = vis.find((s) => groupsOf(s).includes("QS")), md = withTag("MD")[0] || {};
    const tick = sfTick;
    const proj = v.project_id ? byId("projects", v.project_id) : null;
    const blocks = [
      `<h2><i>1</i>${L.details}</h2><table class="sf-t"><tr><th>${L.client}</th><td>${esc(v.client)}</td><th>${L.contact}</th><td>${esc([v.contact_name, v.contact_phone, v.contact_telegram].filter(Boolean).join(" · "))}</td></tr>
        <tr><th>${L.address}</th><td>${esc(v.address)}</td><th>${L.gps}</th><td>${hasSitePin(v) ? esc(Number(v.lat).toFixed(5) + ", " + Number(v.lng).toFixed(5)) + " · " + L.recorded : L.none}</td></tr>
        <tr><th>${L.visit}</th><td>${esc(rDate(v.visit_date, lang))} · ${esc([v.time_from, v.time_to].filter(Boolean).join("–"))}</td><th>${L.by}</th><td>${esc(vis.map((s) => s.name).join(", "))}</td></tr>
        <tr><th>${L.source}</th><td>${v.lead_source ? esc(tr(v.lead_source)) : L.none}</td><th>${L.work}</th><td>${T(L.workMap, v.work_type)}</td></tr></table>`,
      `<h2><i>2</i>${L.req}</h2><table class="sf-t"><tr><th>${L.wants}</th><td colspan="3">${esc(v.requirements || "")}</td></tr>
        <tr><th>${L.budget}</th><td>${v.budget_min || v.budget_max ? esc(money(v.budget_min || 0) + " – " + money(v.budget_max || 0)) : L.none}</td><th>${L.timeline}</th><td>${esc(v.timeline || L.none)}</td></tr>
        <tr><th>${L.scope}</th><td colspan="3">${SCOPES.map((k) => tick((v.scopes || []).includes(k), esc(tr(k)))).join("")}</td></tr></table>`,
      `<h2><i>3</i>${L.cond}</h2><table class="sf-t sf-cols"><tr><th>${L.cScope}</th><th>${L.cCond}</th><th class="sf-wide">${L.cNote}</th></tr>${(v.conditions || []).map((c) => `<tr><td><b>${esc(tr(c.scope))}</b></td><td><span class="svc svc-${esc(String(c.cond).toLowerCase())}">${T(L.condMap, c.cond)}</span></td><td>${esc(c.note || "")}</td></tr>`).join("") || `<tr><td colspan="3">${L.none}</td></tr>`}</table>`,
      `<h2><i>4</i>${L.cons}</h2><div class="sf-box">${SVR_CONSTRAINTS.map(([k]) => tick((v.constraints || []).includes(k), esc(L.consMap[k]))).join("")}</div>`,
      `<h2><i>5</i>${L.meas}</h2><table class="sf-t"><tr><th>${L.plot}</th><td>${esc(v.plot_size || L.none)}</td><th>${L.floors}</th><td>${esc(v.floors || L.none)}</td></tr><tr><th>${L.height}</th><td>${esc(v.floor_height || L.none)}</td><th>${L.area}</th><td>${esc(v.floor_area || L.none)}</td></tr></table>`,
      `<h2><i>6</i>${L.risks}</h2><div class="sf-box"><b>${L.risk}:</b> ${esc(v.risks || L.none)}<br><b>${L.opp}:</b> ${esc(v.opportunities || L.none)}</div>`,
      `<h2><i>7</i>${L.rec}</h2><table class="sf-t"><tr><th>${L.go}</th><td>${SVR_DECISION.map(([k]) => tick(v.decision === k, esc(L.decMap[k]))).join("")}</td></tr><tr><th>${L.est}</th><td>${v.est_value ? esc(money(v.est_value)) : L.none}${v.quote_value ? " · " + esc(money(v.quote_value)) : ""}</td></tr>
        <tr><th>${L.team}</th><td>${esc(v.proposed_team || L.none)}</td></tr>${v.lost_reason ? `<tr><th>${L.lost}</th><td>${esc(v.lost_reason)}</td></tr>` : ""}</table>`,
      `<h2><i>8</i>${L.acts}</h2><table class="sf-t sf-cols"><tr><th class="sf-wide">${L.aAct}</th><th>${L.aWho}</th><th>${L.aBy}</th><th>${L.aSt}</th></tr>${(v.actions || []).map((a) => `<tr><td>${esc(a.action)}</td><td>${esc(staffName(a.who))}</td><td>${esc(a.by ? rDate(a.by, lang) : "")}</td><td>${a.done ? L.done : L.open}</td></tr>`).join("") || `<tr><td colspan="4">${L.none}</td></tr>`}</table>
        <div class="svconv">${proj ? L.convDone(esc(proj.code + " " + proj.name)) : L.conv}</div>`,
      `<h2><i>9</i>${L.sign}</h2><div class="sf-sign"><div><small>${L.sVisit}</small><b>${esc((byId("staff", v.author_id) || vis[0] || {}).name || "")}</b><em>${L.sig}</em></div><div><small>${L.sQs}</small><b>${esc(qs ? qs.name : "")}</b><em>${L.sig}</em></div>
        <div><small>${L.sAppr}</small><b>${esc(v.approved_by ? staffName(v.approved_by) : md.name || "")}</b><em>${v.approved_at ? esc(rDate(v.approved_at, lang)) : L.md}</em></div><div><small>${L.sClient}</small><b>${esc(v.contact_name || "")}</b><em>${L.sig}</em></div></div>`];
    sfCss();
    if (!document.getElementById("svr-css")) { const st = document.createElement("style"); st.id = "svr-css"; st.textContent = ".svc{font-weight:700;padding:1px 7px;border-radius:4px;font-size:11px}.svc.svc-good{background:#e3f4e8;color:#1a7f42}.svc.svc-fair{background:#fff4d6;color:#8a5a00}.svc.svc-poor{background:#fdeceb;color:#c0362c}.svc.svc-none{background:#eef1ef;color:#5b6b61}.svconv{border:1.5px dashed #2e8540;border-radius:8px;padding:7px 10px;margin-top:8px;background:#f4f8f2;font-size:12px}"; document.head.appendChild(st); }
    const stamp = (L.status[v.status] || v.status) + (v.status === "Lead" && v.quote_due ? " · " + L.due + " " + esc(rDate(v.quote_due, lang)) : "");
    await makePdf({ lang, no: v.svr_no, fileName: v.svr_no + "-" + (lang === "km" ? "KH" : "EN") + ".pdf",
      head: `<div class="rp-top">${pdfLogo()}<div class="rp-title"><h1 class="sf-h1">${kmTitle(L.title, lang)}</h1><small>${esc(v.svr_no)} · ${L.form}</small><span class="rp-sess ${v.status === "Lost" ? "sf-open" : ""}">${stamp}</span></div></div>`,
      mini: (t) => `<div class="rp-mini"><span><b>${t}</b> · ${esc(v.svr_no)} · ${esc(v.client)}</span><span>${L.form}</span></div>`,
      contTitle: L.title + " (" + L.cont + ")", photoTitle: L.photos, blocks,
      photos: (v.photos || []).map((src, i) => ({ src, cap: (i + 1) + " · " + ((v.captions || [])[i] || "") })),
      footLeft: L.generated + " " + esc(pdfGenerated(lang)), pageLabel: L.page });
  }

  // ================= SHARED for the new modules =================
  const stars = (n) => { n = Math.round(Number(n) || 0); return `<span class="stars" aria-label="${n} of 5">${"★".repeat(n)}<s>${"★".repeat(5 - n)}</s></span>`; };
  const chip = (t, k) => `<span class="chip ${k || "n"}">${esc(t)}</span>`;
  const kpis5 = (list) => `<div class="kp">${list.filter(Boolean).map(([l, v, s, cls]) => `<div><small>${esc(l)}</small><b class="${cls || ""}">${v}</b>${s ? `<small>${s}</small>` : ""}</div>`).join("")}</div>`;
  const stepper = (flow, cur, done) => `<div class="step">${flow.map(([k, l, who], i) => { const ci = flow.findIndex((f) => f[0] === cur); const st = done || i < ci ? "ok" : i === ci ? "cur" : ""; return `<div class="${st}" data-n="${i + 1}">${esc(l)}<br><small>${esc(who)}</small></div>`; }).join("")}</div>`;
  const histList = (h) => (h || []).length ? `<ul class="hist">${h.slice().reverse().map((x) => `<li><small>${esc(fmtDate(x.at))} ${esc(timeOf(x.at))} · ${esc(staffName(x.by))}</small><br><b>${esc(x.action)}</b>${x.note ? " · " + esc(x.note) : ""}</li>`).join("")}</ul>` : "";
  function nextCode(list, field, prefix, pad) { const n = Math.max(0, ...list.map((x) => { const m = String(x[field] || "").match(/(\d+)$/); return String(x[field] || "").startsWith(prefix) && m ? Number(m[1]) : 0; })); return prefix + String(n + 1).padStart(pad || 3, "0"); }
  const projShort = (p) => p ? String(p.code || "").replace(/^[A-Z]+-/, "") : "";
  const sfTick = (on, t) => `<span class="sf-chk"><i class="${on ? "sf-on" : ""}"></i><span>${t}</span></span>`;
  const sfCss = () => { if (!document.getElementById("sf-css")) { const st = document.createElement("style"); st.id = "sf-css"; st.textContent = SF_CSS; document.head.appendChild(st); } };

  // ================= VARIATION ORDERS =================
  // Raised (site/PM) → priced by QS → checked by PM → MD approves the price → sent to the client → client approves (signed copy) → added to an IPC claim
  const VO_FLOW = [["Raised", "Raised", "Site / PM"], ["Priced", "Priced", "QS"], ["PM checked", "Checked", "PM"], ["MD approved", "Price approved", "MD"], ["Sent to client", "Sent to client", "PM"], ["Client approved", "Client approved", "signed copy"], ["In claim", "In claim", "next IPC"]];
  const VO_OK = ["Client approved", "In claim"];
  const voSum = (lines, markup) => Math.round((lines || []).reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0) * (1 + (Number(markup) || 0) / 100));
  const voApproved = (pid) => sum(db.variations.filter((v) => v.project_id === pid && VO_OK.includes(v.status)), (v) => v.amount);
  const revisedContract = (p) => Number(p.contract_value || 0) + voApproved(p.id);
  const isQS = (u) => groupsOf(u).includes("QS");
  function voActions(u, v) {
    const pm = isPMof(u, v.project_id) || hasTag(u, "MD"), out = [];
    const pmOnly = (isPMof(u, v.project_id) && voLastBy(v, "Priced") !== u.id) || boss(u); // v23 rules: only this project's PM, never the person who priced it; v32: or the MD
    const step = (label, to, cls, fields, extra) => out.push([label, to, cls, fields, extra]);
    if (["Raised", "Priced"].includes(v.status) && (isQS(u) || isSysAdmin(u))) step(v.status === "Raised" ? "Price it" : "Change price", "price", v.status === "Raised" ? "primary" : "");
    if (v.status === "Priced" && pmOnly) { step("Back to QS", "Raised", "", [{ name: "note", label: "What to change", type: "textarea", required: true }]); step("PM checked", "PM checked", "primary"); }
    if (v.status === "PM checked" && boss(u)) { step("Back to QS", "Raised", "", [{ name: "note", label: "What to change", type: "textarea", required: true }]); step("Approve price", "MD approved", "primary"); }
    if (v.status === "MD approved" && (pm || isQS(u))) step("Sent to client", "Sent to client", "primary", [{ name: "client_ref", label: "How it was sent", value: "Email to client", required: true }]);
    if (v.status === "Sent to client" && (pm || isQS(u))) {
      step("Client rejected", "Client rejected", "danger", [{ name: "note", label: "Why did the client reject it?", type: "textarea", required: true }]);
      step("Client approved", "Client approved", "primary", [{ name: "client_evidence", label: "Client signed copy", type: "evidence", required: true, requiredMsg: "Attach the signed VO, the client's email or a photo of the signature.", help: "Required. Signed VO, client email (PDF) or a photo." }, { name: "note", label: "Note" }]);
    }
    if (v.status === "Client approved" && (isQS(u) || pm)) step("Add to claim", "claim", "primary");
    if (["Raised", "Priced", "PM checked"].includes(v.status) && (v.raised_by === u.id || pm)) step("Cancel VO", "Cancelled", "danger", [{ name: "note", label: "Why?", type: "textarea", required: true }]);
    return out;
  }
  const voLastBy = (v, action) => { const h = (v.history || []).filter((x) => x.action === action); return (h[h.length - 1] || {}).by; };
  function voRefusal(u, v, to) {
    if (to === "PM checked" && !isPMof(u, v.project_id) && !boss(u)) return RULE_MSG.voPM;
    if (!boss(u) && ((to === "PM checked" && voLastBy(v, "Priced") === u.id) || (to === "MD approved" && voLastBy(v, "PM checked") === u.id))) return RULE_MSG.twice;
    return voActions(u, v).some((a) => a[1] === to) ? "" : RULE_MSG.notYours;
  }
  async function voMove(v, to, x) {
    const why = voRefusal(me(), byId("variations", v.id) || v, to); if (why) throw new Error(why);
    const u = me(), hist = (v.history || []).concat([{ at: nowIso(), by: u.id, action: to === "Raised" ? "Back to QS" : to === "MD approved" ? "MD approved price" : to, note: (x && (x.note || x.client_ref)) || "" }]);
    const p = { status: to, history: hist };
    if (x && x.client_ref) p.client_ref = x.client_ref;
    if (x && x.client_evidence) p.client_evidence = await storeEvidence(x.client_evidence, "vo-client");
    await patch("variations", v.id, p, v.vo_no + " " + v.title + ": " + to);
  }
  function newVO(u, pid) {
    formModal("New variation", [
      { name: "project_id", label: "Project", type: "select", options: projectOptions(u), required: true, value: pid || state.project },
      { name: "title", label: "What is the change?", required: true, help: "Example: Extra 24 data points, level 3" },
      { name: "reason", label: "Why (who asked, what changed)", type: "textarea", required: true },
      { name: "asked_by", label: "Asked by", type: "select", options: ["Client", "Client (site meeting)", "Client email", "Architect", "Consultant", "Site condition", "GID (our proposal)"] },
      { name: "asked_date", label: "Date asked", type: "date", value: today() },
      { name: "evidence", label: "Photos or files (optional)", type: "evidence", help: "Client email, marked-up drawing or site photos" }
    ], async (x) => {
      const p = byId("projects", x.project_id);
      x.evidence = await storeEvidence(x.evidence || [], "vo");
      await save("variations", Object.assign(x, { vo_no: nextCode(db.variations, "vo_no", "VO-" + projShort(p) + "-"), status: "Raised", lines: [], markup_pct: 5, amount: 0, time_days: 0, client_evidence: [], raised_by: u.id,
        history: [{ at: nowIso(), by: u.id, action: "Raised", note: "" }] }), (r) => r.vo_no + " raised: " + r.title);
    }, "Raise variation");
  }
  function priceVO(v) {
    let lines = (v.lines || []).map((l) => Object.assign({}, l)); if (!lines.length) lines = [{ item: "", qty: 1, unit: "lot", rate: 0 }];
    const rowsHtml = () => lines.map((l, i) => `<div class="voline" data-i="${i}"><label class="cl"><span class="cl-t">Item</span><input class="l-item" placeholder="Item" value="${esc(l.item)}"></label><label class="cl"><span class="cl-t">Qty</span><input class="l-qty num" type="number" step="any" inputmode="decimal" value="${esc(l.qty)}" aria-label="Quantity" placeholder="Qty"></label><label class="cl"><span class="cl-t">Unit</span><input class="l-unit" value="${esc(l.unit)}" aria-label="Unit" placeholder="Unit"></label><label class="cl"><span class="cl-t">Rate $</span><input class="l-rate num" type="number" step="any" inputmode="decimal" value="${esc(l.rate)}" aria-label="Rate USD" placeholder="Rate $"></label><b class="l-amt"></b><button type="button" class="rm" data-rm="${i}" aria-label="Remove line">×</button></div>`).join("");
    openModal("Price · " + v.vo_no, `<form id="voform"><p class="muted small">${esc(v.title)}</p><div class="voline head"><span>Item</span><span>Qty</span><span>Unit</span><span>Rate $</span><span>Amount</span><span></span></div><div id="vo-lines">${rowsHtml()}</div>
      <button type="button" class="btn small" id="vo-add">+ Add line</button>
      <div class="grid3f" style="margin-top:12px"><label class="field"><span>Overhead & profit %</span><input id="vo-mk" type="number" step="any" value="${esc(v.markup_pct == null ? 5 : v.markup_pct)}"></label><label class="field"><span>Extra time (days)</span><input id="vo-days" type="number" value="${esc(v.time_days || 0)}"></label><div class="field"><span>Total variation</span><b id="vo-total" class="vo-total"></b></div></div>
      <div class="form-actions"><button type="button" class="btn" data-act="${act(modalBack)}">Cancel</button><button type="submit" class="btn primary">Save price</button></div></form>`, (m) => {
      const f = m.querySelector("#voform");
      const read = () => f.querySelectorAll(".voline[data-i]").forEach((r) => { const l = lines[r.dataset.i]; l.item = r.querySelector(".l-item").value; l.qty = Number(r.querySelector(".l-qty").value) || 0; l.unit = r.querySelector(".l-unit").value; l.rate = Number(r.querySelector(".l-rate").value) || 0; r.querySelector(".l-amt").textContent = money(l.qty * l.rate); });
      const calc = () => { read(); f.querySelector("#vo-total").textContent = money(voSum(lines, f.querySelector("#vo-mk").value)); };
      const paint = () => { f.querySelector("#vo-lines").innerHTML = rowsHtml(); f.querySelectorAll("[data-rm]").forEach((b) => b.onclick = () => { read(); lines.splice(Number(b.dataset.rm), 1); if (!lines.length) lines.push({ item: "", qty: 1, unit: "lot", rate: 0 }); paint(); }); calc(); translateNow(f); };
      f.addEventListener("input", calc); f.querySelector("#vo-add").onclick = () => { read(); lines.push({ item: "", qty: 1, unit: "no", rate: 0 }); paint(); }; paint();
      f.addEventListener("submit", async (e) => {
        e.preventDefault(); read();
        const noName = lines.findIndex((l) => !l.item.trim() && (Number(l.qty) * Number(l.rate)) !== 0);
        if (noName >= 0) { toast("Line " + (noName + 1) + " has a price but no item name. Write what it is, or remove the line.", true); return; }
        const ls = lines.filter((l) => l.item.trim());
        if (!ls.length) { toast("Add at least one priced line.", true); return; }
        const mk = Number(f.querySelector("#vo-mk").value) || 0, amount = voSum(ls, mk);
        try { await patch("variations", v.id, { lines: ls, markup_pct: mk, time_days: Number(f.querySelector("#vo-days").value) || 0, amount, status: "Priced", history: (v.history || []).concat([{ at: nowIso(), by: me().id, action: "Priced", note: money(amount) }]) }, v.vo_no + " priced: " + money(amount));
          closeModal(); render(); toast(v.vo_no + " priced: " + money(amount)); } catch (err) { toast(err.message, true); }
      });
    });
  }
  function voToClaim(v) {
    const open = db.claims.filter((c) => c.project_id === v.project_id && c.status !== "Paid").sort((a, b) => b.ipc_no - a.ipc_no);
    if (!open.length) { toast("There is no open IPC claim for this project. Ask the QS to create the next IPC first.", true); return; }
    formModal("Add to claim · " + v.vo_no, [{ name: "claim_id", label: "IPC claim", type: "select", options: open.map((c) => [c.id, claimRef(c) + " · " + claimWhat(c) + " · " + c.status]), required: true }], async (x) => {
      const c = byId("claims", x.claim_id);
      await patch("variations", v.id, { status: "In claim", claim_id: c.id, history: (v.history || []).concat([{ at: nowIso(), by: me().id, action: "Added to claim", note: "IPC " + c.ipc_no }]) }, v.vo_no + " added to IPC " + c.ipc_no);
    }, "Add to claim");
  }
  function openVO(v) {
    const u = me(), acts = voActions(u, v).map(([label, to, cls, fields]) => btn(label, () => to === "price" ? priceVO(v) : to === "claim" ? voToClaim(v) : fields ? formModal(label + " · " + v.vo_no, fields, (x) => voMove(v, to, x), label) : voMove(v, to).then(() => { closeModal(); render(); toast(v.vo_no + ": " + to); }, (e) => toast(e.message, true)), cls));
    acts.push(btn("PDF English", () => voPdf(v, "en")) + btn("PDF ខ្មែរ", () => voPdf(v, "km")));
    if (!["In claim", "Client rejected", "Cancelled"].includes(v.status)) acts.push(schedBtn(u, "variations", v, { type: "Meeting", title: v.vo_no + " · " + v.title }));
    const p = byId("projects", v.project_id) || {}, c = v.claim_id ? byId("claims", v.claim_id) : null;
    const lines = (v.lines || []).length ? `<table class="boq"><thead><tr><th>Item</th><th class="r">Qty</th><th>Unit</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${v.lines.map((l) => `<tr><td>${esc(l.item)}</td><td class="r">${esc(l.qty)}</td><td>${esc(l.unit)}</td><td class="r">${money(l.rate)}</td><td class="r">${money(l.qty * l.rate)}</td></tr>`).join("")}
      <tr><td colspan="4">Overhead & profit ${esc(v.markup_pct)}%</td><td class="r">${money(v.amount - sum(v.lines, (l) => l.qty * l.rate))}</td></tr></tbody><tfoot><tr><td colspan="4">Total variation</td><td class="r">${money(v.amount)}</td></tr></tfoot></table>` : '<p class="muted small">Not priced yet. The QS prices it line by line.</p>';
    detail(v.vo_no + " · " + v.title, [["Status", badge(v.status) + (c ? " · IPC " + esc(c.ipc_no) : "")], ["Project", esc(p.code + " " + p.name)], ["Reason", esc(v.reason)], ["Asked by", esc(v.asked_by) + (v.asked_date ? " · " + fmtDate(v.asked_date) : "")],
      ["Time effect", (v.time_days > 0 ? "+" : "") + esc(v.time_days || 0) + " days"], ["Raised by", esc(staffName(v.raised_by))], v.client_ref ? ["Client", esc(v.client_ref)] : null], acts.join(""),
      `${["Client rejected", "Cancelled"].includes(v.status) ? "" : stepper(VO_FLOW, v.status)}<h4>Price</h4>${lines}${(v.evidence || []).length ? `<h4>Evidence</h4>${evidenceHtml(v.evidence)}` : ""}${(v.client_evidence || []).length ? `<h4>Client approval</h4>${evidenceHtml(v.client_evidence)}` : ""}<h4>History</h4>${histList(v.history)}`);
    const md = $("#modal .modal"); if (md) md.classList.add("wide");
  }
  function voTable(rows) {
    return table([{ label: "No.", get: (v) => `<small>${esc(v.vo_no)}</small>` }, { label: "Variation", get: (v) => `<b>${esc(v.title)}</b><br><small>${esc(projLabel(v.project_id))}</small>` }, { label: "Asked by", get: (v) => esc(v.asked_by) },
      { label: "Value", get: (v) => v.amount ? "+" + money(v.amount) : '<span class="muted">pricing…</span>' }, { label: "Days", get: (v) => v.time_days ? "+" + esc(v.time_days) : "—" }, { label: "Status", get: (v) => badge(v.status) },
      { label: "In claim", get: (v) => v.claim_id ? "IPC " + esc((byId("claims", v.claim_id) || {}).ipc_no || "") : "—" }], rows, openVO);
  }
  function voKpis(rows, p) {
    return kpis5([["Approved variations", "+" + money(sum(rows.filter((v) => VO_OK.includes(v.status)), (v) => v.amount)), rows.filter((v) => VO_OK.includes(v.status)).length + " VOs", "g"],
      ["Waiting for client", money(sum(rows.filter((v) => v.status === "Sent to client"), (v) => v.amount)), rows.filter((v) => v.status === "Sent to client").length + " VOs", "o"],
      ["Being priced / checked", String(rows.filter((v) => ["Raised", "Priced", "PM checked", "MD approved"].includes(v.status)).length)],
      ["Rejected", String(rows.filter((v) => v.status === "Client rejected").length)],
      p ? ["Revised contract", money(revisedContract(p)), "was " + money(p.contract_value)] : ["Projects with variations", String(new Set(rows.map((v) => v.project_id)).size)]]);
  }
  SCREENS.vo = (u) => {
    const rows = db.variations.filter((v) => inScope(u, v.project_id)).filter(byProjectFilter).filter((v) => matchSearch(v, ["vo_no", "title", "reason"])).sort((a, b) => String(b.vo_no).localeCompare(String(a.vo_no)));
    const p = state.project ? byId("projects", state.project) : null;
    return `<h1>Variations</h1><p class="muted">Changes to the contract. The QS prices it, the PM checks, the MD approves the price, then it goes to the client. Approved variations go into the next IPC claim.</p>
      ${voKpis(rows, p)}${toolbar(u, { buttons: can(u, "vo", "edit") ? btn("New variation", () => newVO(u), "primary") : "" })}${voTable(rows)}`;
  };
  const VOT = {
    en: { title: "Variation Order", form: "Form GID-VO-01", details: "Details", project: "Project", client: "Client", asked: "Asked by", reason: "Reason for the change", time: "Time effect", days: "days", price: "Price",
      item: "Item", qty: "Qty", unit: "Unit", rate: "Rate (USD)", amt: "Amount (USD)", oh: "Overhead & profit", total: "Total variation", contract: "Contract value", prev: "Approved variations before this one", revised: "Revised contract value with this VO",
      sign: "Approvals", qs: "Priced by (QS)", pm: "Checked by (PM)", md: "Price approved by (MD)", cl: "Approved by the client", sig: "Signature / date", page: (a, b) => "Page " + a + " of " + b, gen: "GID Management System · generated", photos: "Evidence", cont: "continued" },
    km: { title: "លិខិតកែប្រែការងារ (VO)", form: "ទម្រង់ GID-VO-01", details: "ព័ត៌មានលម្អិត", project: "គម្រោង", client: "ម្ចាស់គម្រោង", asked: "ស្នើដោយ", reason: "មូលហេតុនៃការកែប្រែ", time: "ផលប៉ះពាល់ពេលវេលា", days: "ថ្ងៃ", price: "តម្លៃ",
      item: "មុខការងារ", qty: "បរិមាណ", unit: "ឯកតា", rate: "តម្លៃឯកតា (ដុល្លារ)", amt: "ទឹកប្រាក់ (ដុល្លារ)", oh: "ចំណាយទូទៅ និងប្រាក់ចំណេញ", total: "តម្លៃកែប្រែសរុប", contract: "តម្លៃកិច្ចសន្យា", prev: "ការកែប្រែដែលបានអនុម័តមុននេះ", revised: "តម្លៃកិច្ចសន្យាថ្មី រួមទាំង VO នេះ",
      sign: "ការអនុម័ត", qs: "គណនាតម្លៃដោយ (QS)", pm: "ពិនិត្យដោយ (PM)", md: "អនុម័តតម្លៃដោយ (នាយក)", cl: "អនុម័តដោយម្ចាស់គម្រោង", sig: "ហត្ថលេខា / កាលបរិច្ឆេទ", page: (a, b) => "ទំព័រ " + a + "/" + b, gen: "បង្កើតដោយប្រព័ន្ធគ្រប់គ្រង GID ·", photos: "ភស្តុតាង", cont: "បន្ត" }
  };
  async function voPdf(v, lang) {
    const L = VOT[lang], tr = pdfTr(lang), p = byId("projects", v.project_id) || {}, by = (a) => ((v.history || []).filter((h) => h.action === a).slice(-1)[0] || {});
    const prev = sum(db.variations.filter((x) => x.project_id === v.project_id && VO_OK.includes(x.status) && x.id !== v.id), (x) => x.amount);
    const sg = (lab, h) => `<div><small>${lab}</small><b>${esc(h.by ? staffName(h.by) : "")}</b><em>${h.at ? esc(rDate(h.at, lang)) : L.sig}</em></div>`;
    const blocks = [
      `<h2><i>1</i>${L.details}</h2><table class="sf-t"><tr><th>${L.project}</th><td>${esc(p.code)} ${esc(p.name)}</td><th>${L.client}</th><td>${esc(p.client || "")}</td></tr><tr><th>${L.asked}</th><td>${esc(tr(v.asked_by || ""))}${v.asked_date ? " · " + esc(rDate(v.asked_date, lang)) : ""}</td><th>${L.time}</th><td>${esc((v.time_days > 0 ? "+" : "") + (v.time_days || 0))} ${L.days}</td></tr></table>`,
      `<h2><i>2</i>${L.reason}</h2><div class="sf-box">${esc(v.reason || "")}</div>`,
      `<h2><i>3</i>${L.price}</h2><table class="sf-t sf-cols"><tr><th class="sf-wide">${L.item}</th><th class="sf-num">${L.qty}</th><th>${L.unit}</th><th class="sf-num">${L.rate}</th><th class="sf-num">${L.amt}</th></tr>${(v.lines || []).map((l) => `<tr><td>${esc(l.item)}</td><td class="sf-num">${esc(l.qty)}</td><td>${esc(l.unit)}</td><td class="sf-num">${money(l.rate)}</td><td class="sf-num">${money(l.qty * l.rate)}</td></tr>`).join("")}
        <tr><td colspan="4">${L.oh} ${esc(v.markup_pct || 0)}%</td><td class="sf-num">${money(v.amount - sum(v.lines || [], (l) => l.qty * l.rate))}</td></tr><tr><td colspan="4"><b>${L.total}</b></td><td class="sf-num"><b>${money(v.amount)}</b></td></tr></table>
        <table class="sf-t sf-sum" style="margin-top:6px"><tr><th style="width:60%">${L.contract}</th><td class="sf-num">${money(p.contract_value)}</td></tr><tr><th>${L.prev}</th><td class="sf-num">${money(prev)}</td></tr><tr><th>${L.revised}</th><td class="sf-num"><b>${money(Number(p.contract_value || 0) + prev + Number(v.amount || 0))}</b></td></tr></table>`,
      `<h2><i>4</i>${L.sign}</h2><div class="sf-sign">${sg(L.qs, by("Priced"))}${sg(L.pm, by("PM checked"))}${sg(L.md, by("MD approved price"))}${sg(L.cl, by("Client approved"))}</div>`];
    sfCss();
    await makePdf({ lang, no: v.vo_no, fileName: v.vo_no + "-" + (lang === "km" ? "KH" : "EN") + ".pdf",
      head: `<div class="rp-top">${pdfLogo()}<div class="rp-title"><h1 class="sf-h1">${kmTitle(L.title, lang)}</h1><small>${esc(v.vo_no)} · ${L.form}</small><span class="rp-sess ${["Client rejected", "Cancelled"].includes(v.status) ? "sf-open" : ""}">${esc(tr(v.status))}</span></div></div>`,
      mini: (t) => `<div class="rp-mini"><span><b>${t}</b> · ${esc(p.code)} · ${esc(v.vo_no)}</span><span>${L.form}</span></div>`, contTitle: L.title + " (" + L.cont + ")", photoTitle: L.photos, blocks,
      photos: (v.evidence || []).concat(v.client_evidence || []).filter((x) => x.type !== "pdf").map((x) => ({ src: x.url, cap: x.name })), footLeft: L.gen + " " + esc(pdfGenerated(lang)), pageLabel: L.page });
  }

  // ================= SUBCONTRACTORS =================
  // Each subcontractor can have contracts on several projects. Retention is optional (0% = none).
  // Payment certificate: claimed → QS checks (certified) → PM approves → Finance pays (the bill appears in Finance)
  const PC_FLOW = [["Claimed", "Claimed", "site / QS"], ["QS checked", "QS checked", "QS"], ["PM approved", "PM approved", "PM"], ["Paid", "Paid", "Finance"]];
  const contractsOf = (sid) => db.sub_contracts.filter((k) => k.sub_id === sid);
  const paysOf = (kid) => db.sub_payments.filter((x) => x.contract_id === kid);
  const kCertified = (k) => sum(paysOf(k.id).filter((x) => x.status !== "Claimed"), (x) => x.certified);
  const kPaid = (k) => sum(paysOf(k.id).filter((x) => x.status === "Paid"), (x) => x.certified - x.retention_amt);
  // retention held = all retention kept on approved claims minus what was already released (each release makes a retention bill)
  const kRetentionKept = (k) => sum(paysOf(k.id).filter((x) => ["PM approved", "Paid"].includes(x.status)), (x) => x.retention_amt);
  const kRetentionReleased = (k) => sum(db.invoices.filter((i) => i.source_type === "retention" && i.source_id === k.id), (i) => i.amount);
  const kRetention = (k) => Math.max(0, Math.round((kRetentionKept(k) - kRetentionReleased(k)) * 100) / 100);
  const subRating = (sid) => { const r = contractsOf(sid).flatMap((k) => k.ratings || []); return r.length ? sum(r, (x) => (x.quality + x.time + x.safety) / 3) / r.length : 0; };
  const insDays = (s) => s.insurance_until ? Math.floor(daysUntil(s.insurance_until)) : null;
  function subStatusChip(s) {
    const d = insDays(s);
    if (s.status !== "Active") return chip(s.status, "n");
    if (d != null && d < 0) return chip("Insurance expired", "r");
    if (d != null && d <= 30) return chip("Insurance ends " + fmtDate(s.insurance_until), "w");
    return chip("Active", "g");
  }
  function subForm(s) {
    s = s || {};
    formModal(s.id ? "Edit · " + s.name : "Add subcontractor", [
      { name: "name", label: "Company name", required: true, value: s.name || "" }, { name: "trade", label: "Trade", required: true, value: s.trade || "", help: "Example: Electrical, Plumbing, Ceiling" },
      { name: "contact", label: "Contact person", value: s.contact || "" }, { name: "phone", label: "Phone", required: true, value: s.phone || "" }, { name: "telegram", label: "Telegram", value: s.telegram || "" },
      { name: "patent", label: "Patent (business licence)", type: "select", options: [["yes", "Yes"], ["no", "No"]], value: s.patent ? "yes" : "no" }, { name: "vat", label: "VAT registered", type: "select", options: [["yes", "Yes"], ["no", "No"]], value: s.vat ? "yes" : "no" },
      { name: "insurance_until", label: "Insurance valid until", type: "date", value: s.insurance_until || "" }, { name: "status", label: "Status", type: "select", options: ["Active", "On hold", "Blacklisted"], value: s.status || "Active" },
      { name: "notes", label: "Notes", type: "textarea", value: s.notes || "" }
    ], async (x) => {
      x.patent = x.patent === "yes"; x.vat = x.vat === "yes"; x.insurance_until = x.insurance_until || null;
      if (s.id) await patch("subcontractors", s.id, x, "Subcontractor updated: " + x.name); else await save("subcontractors", x, "New subcontractor: " + x.name);
    }, s.id ? "Save" : "Add subcontractor");
  }
  // v29: from inside a project: choose the subcontractor, then fill in the contract for this project
  function assignSub(u, p) {
    if (!canAssignSubs(u, p.id)) return toast("Only the PM of this project, the MD or QS can do this", true);
    const subs = db.subcontractors.filter((x) => x.status === "Active").sort((a, b) => String(a.name).localeCompare(String(b.name)));
    if (!subs.length) return toast("Add the subcontractor first in Subcontractors", true);
    formModal("Assign subcontractor · " + p.code, [
      { name: "sub_id", label: "Subcontractor", type: "select", required: true, options: [["", "Choose…"]].concat(subs.map((x) => [x.id, x.name + (x.trade ? " · " + x.trade : "")])) }
    ], async (v) => { const sub = byId("subcontractors", v.sub_id); if (!sub) throw new Error("Choose a subcontractor.");
      setTimeout(() => contractForm(sub, { project_id: p.id }), 50); }, "Next");
  }
  function contractForm(s, k) {
    const u = me(); k = k || {};
    // v29: only projects this person may put a subcontractor on (PM of that project, MD, QS)
    const popts = projectOptions(u).filter((o) => { const id = Array.isArray(o) ? o[0] : (o && o.value != null ? o.value : o); return !id || canAssignSubs(u, id); });
    formModal(k.id ? "Edit contract" : "New contract · " + s.name, [
      { name: "project_id", label: "Project", type: "select", options: popts, required: true, value: k.project_id || state.project },
      { name: "scope", label: "Scope of work", required: true, value: k.scope || "" },
      { name: "cost_category", label: "BOQ section", type: "select", options: sectionOptions(k.project_id || state.project).map((o) => [o === NO_SECTION ? "" : o, o]), value: k.boq_section || "", help: "Payments to this subcontractor are booked to this section." }, { name: "contract_value", label: "Contract value (USD)", type: "number", required: true, value: k.contract_value || "" },
      { name: "retention_pct", label: "Retention", type: "select", options: [["0", "No retention"], ["5", "5%"], ["10", "10%"]], value: String(k.retention_pct == null ? 5 : k.retention_pct), help: "Not every subcontractor has retention. Choose No retention for small teams." },
      { name: "start_date", label: "Start", type: "date", value: k.start_date || today() }, { name: "end_date", label: "Finish", type: "date", value: k.end_date || "" }
    ], async (x) => {
      if (!canAssignSubs(u, x.project_id)) throw new Error("Only the PM of this project, the MD or QS can put a subcontractor on it.");
      x.contract_value = Number(x.contract_value) || 0; x.retention_pct = Number(x.retention_pct) || 0; x.end_date = x.end_date || null;
      x.boq_section = x.cost_category || ""; delete x.cost_category;
      if (k.id) await patch("sub_contracts", k.id, x, s.name + " contract updated");
      else await save("sub_contracts", Object.assign(x, { sub_id: s.id, status: "Active", ratings: [], retention_released: false }), s.name + " contract on " + projLabel(x.project_id) + ": " + money(x.contract_value));
    }, k.id ? "Save" : "Add contract", { onReady: (m) => wireSections(m) });
  }
  function newPayment(k) {
    const s = byId("subcontractors", k.sub_id) || {};
    formModal("Payment claim · " + s.name, [
      { name: "period_to", label: "Work done up to", type: "date", value: today(), required: true }, { name: "claimed", label: "Amount claimed by the subcontractor (USD)", type: "number", required: true },
      { name: "evidence", label: "Their claim / measurement (optional)", type: "evidence" }, { name: "note", label: "Note", type: "textarea" }
    ], async (x) => {
      const ev = await storeEvidence(x.evidence || [], "sub-claim");
      await save("sub_payments", { contract_id: k.id, pc_no: nextCode(paysOf(k.id), "pc_no", "PC-", 2), period_to: x.period_to, claimed: Number(x.claimed) || 0, certified: 0, retention_amt: 0, status: "Claimed", note: x.note || "", evidence: ev,
        history: [{ at: nowIso(), by: me().id, action: "Claimed", note: money(x.claimed) }] }, s.name + " payment claim " + money(x.claimed) + " · " + projLabel(k.project_id));
    }, "Save claim");
  }
  function payActions(u, x, k) {
    const pm = isPMof(u, k.project_id) || hasTag(u, "MD"), out = [];
    if (x.status === "Claimed" && (isQS(u) || isSysAdmin(u))) out.push(["QS check", "QS checked", "primary", [{ name: "certified", label: "Amount certified (USD)", type: "number", value: x.claimed, required: true, help: k.retention_pct ? "Retention " + k.retention_pct + "% is kept from this amount." : "No retention on this contract." }, { name: "note", label: "Note", type: "textarea" }]]);
    if (x.status === "QS checked" && pm) { out.push(["Back to QS", "Claimed", "", [{ name: "note", label: "What to check again", type: "textarea", required: true }]]); out.push(["PM approve", "PM approved", "primary", null]); }
    if (x.status === "PM approved" && canPayU(u)) out.push(["Mark paid", "Paid", "primary", null]);
    return out;
  }
  async function payMove(x, k, to, v) {
    const u = me(), s = byId("subcontractors", k.sub_id) || {}, p = { status: to, history: (x.history || []).concat([{ at: nowIso(), by: u.id, action: to, note: (v && v.note) || "" }]) };
    if (!payActions(u, byId("sub_payments", x.id) || x, k).some((a) => a[1] === to)) throw new Error(to === "Paid" ? RULE_MSG.finance : ["PM approved", "Claimed"].includes(to) && x.status === "QS checked" ? RULE_MSG.notPM : RULE_MSG.notYours);
    if (to === "QS checked") {
      const cert = Number(v.certified);
      if (!(cert >= 0)) throw new Error("Enter the amount certified.");
      if (cert > Number(x.claimed)) throw new Error("Certified (" + money(cert) + ") cannot be more than the subcontractor claimed (" + money(x.claimed) + ").");
      p.certified = cert; p.retention_amt = Math.round(p.certified * (Number(k.retention_pct) || 0)) / 100; if (v.note) p.note = v.note; }
    if (to === "PM approved") {
      const net = Number(x.certified) - Number(x.retention_amt);
      await save("invoices", { inv_no: nextNo("invoices", "inv_no", "AP-"), direction: "Payable", project_id: k.project_id, party: s.name, source_type: "sub_payment", source_id: x.id, sub_id: k.sub_id || "", cost_category: k.boq_section || "", amount: net,
        due_date: new Date(Date.now() + 14 * 86400000).toLocaleDateString("en-CA"), status: "Unpaid", paid_at: null }, "Subcontractor bill " + s.name + " " + x.pc_no + ": " + money(net));
    }
    if (to === "Paid") { p.paid_at = nowIso(); const inv = db.invoices.find((i) => i.source_type === "sub_payment" && i.source_id === x.id && i.status === "Unpaid"); if (inv) await patch("invoices", inv.id, { status: "Paid", paid_at: nowIso() }, inv.inv_no + " paid"); }
    await patch("sub_payments", x.id, p, s.name + " " + x.pc_no + ": " + to);
  }
  function openPayment(x) {
    const u = me(), k = byId("sub_contracts", x.contract_id) || {}, s = byId("subcontractors", k.sub_id) || {};
    const acts = payActions(u, x, k).map(([label, to, cls, fields]) => btn(label, () => fields ? formModal(label + " · " + x.pc_no, fields, (v) => payMove(x, k, to, v), label) : payMove(x, k, to).then(() => { closeModal(); render(); toast(x.pc_no + ": " + to); }, (e) => toast(e.message, true)), cls)).join("");
    detail(s.name + " · " + x.pc_no, [["Project", esc(projLabel(k.project_id))], ["Scope", esc(k.scope)], ["Work done up to", fmtDate(x.period_to)], ["Claimed", money(x.claimed)],
      ["Certified by QS", x.status === "Claimed" ? "—" : money(x.certified)], ["Retention kept", k.retention_pct ? money(x.retention_amt) + " (" + esc(k.retention_pct) + "%)" : "No retention"], ["To pay", x.status === "Claimed" ? "—" : "<b>" + money(x.certified - x.retention_amt) + "</b>"],
      ["Status", badge(x.status)], x.note ? ["Note", esc(x.note)] : null], acts, `${stepper(PC_FLOW, x.status, x.status === "Paid")}${(x.evidence || []).length ? `<h4>Claim documents</h4>${evidenceHtml(x.evidence)}` : ""}<h4>History</h4>${histList(x.history)}`);
  }
  function rateContract(k) {
    const s = byId("subcontractors", k.sub_id) || {}, o = [["5", "5 · Excellent"], ["4", "4 · Good"], ["3", "3 · OK"], ["2", "2 · Poor"], ["1", "1 · Very poor"]];
    formModal("Rate · " + s.name, [{ name: "quality", label: "Quality of work", type: "select", options: o, value: "4" }, { name: "time", label: "On time", type: "select", options: o, value: "4" }, { name: "safety", label: "Safety", type: "select", options: o, value: "4" }, { name: "note", label: "Comment", type: "textarea" }],
      async (x) => { await patch("sub_contracts", k.id, { ratings: (k.ratings || []).concat([{ at: nowIso(), by: me().id, quality: Number(x.quality), time: Number(x.time), safety: Number(x.safety), note: x.note || "" }]) }, s.name + " rated on " + projLabel(k.project_id)); }, "Save rating");
  }
  async function releaseRetention(k) {
    const s = byId("subcontractors", k.sub_id) || {}, amt = kRetention(k);
    if (!amt) { toast("No retention held on this contract.", true); return; }
    await save("invoices", { inv_no: nextNo("invoices", "inv_no", "AP-"), direction: "Payable", project_id: k.project_id, party: s.name, source_type: "retention", source_id: k.id, sub_id: k.sub_id || "", cost_category: k.boq_section || "", amount: amt, due_date: new Date(Date.now() + 14 * 86400000).toLocaleDateString("en-CA"), status: "Unpaid", paid_at: null }, "Retention release " + s.name + ": " + money(amt));
    await patch("sub_contracts", k.id, { retention_released: true }, s.name + " retention released: " + money(amt)); closeModal(); render(); toast("Retention " + money(amt) + " sent to Finance to pay");
  }
  function openSub(s) {
    const u = me(), mgr = can(u, "subs", "approve"), ks = contractsOf(s.id), r = subRating(s.id);
    const kt = ks.length ? `<div class="tscroll"><table class="boq"><thead><tr><th>Project</th><th>Scope</th><th class="r">Contract</th><th class="r">Retention</th><th class="r">Certified</th><th class="r">Paid</th><th class="r">Held</th><th></th></tr></thead><tbody>${ks.map((k) => `<tr><td>${esc(projLabel(k.project_id))}</td><td>${esc(k.scope)}</td><td class="r">${money(k.contract_value)}</td><td class="r">${k.retention_pct ? esc(k.retention_pct) + "%" : "None"}</td><td class="r">${money(kCertified(k))}</td><td class="r">${money(kPaid(k))}</td><td class="r">${kRetention(k) ? money(kRetention(k)) : kRetentionReleased(k) ? "Released" : money(0)}</td>
      <td class="r nowrap">${can(u, "subs", "edit") || isQS(u) || isPMof(u, k.project_id) ? `<button class="btn small" data-act="${act(() => newPayment(k))}">Claim</button>` : ""}${isPMof(u, k.project_id) || hasTag(u, "MD") ? ` <button class="btn small" data-act="${act(() => rateContract(k))}">Rate</button>` : ""}${mgr && kRetention(k) ? ` <button class="btn small" data-act="${act(() => releaseRetention(k))}">Release retention</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted small">No contract yet.</p>';
    const pays = ks.flatMap((k) => paysOf(k.id)).sort((a, b) => String(b.period_to).localeCompare(String(a.period_to)));
    const rts = ks.flatMap((k) => (k.ratings || []).map((x) => Object.assign({ pid: k.project_id }, x))).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    detail(s.name + " · " + s.trade, [["Contact", esc([s.contact, s.phone, s.telegram].filter(Boolean).join(" · "))], ["Company documents", (s.patent ? "Patent ✓" : "Patent ✗") + " · " + (s.vat ? "VAT ✓" : "VAT ✗") + " · Insurance " + (s.insurance_until ? fmtDate(s.insurance_until) : "not set")],
      ["Status", subStatusChip(s)], ["Rating", r ? stars(r) + " " + r.toFixed(1) + " from " + rts.length + " ratings" : "Not rated yet"], s.notes ? ["Notes", esc(s.notes)] : null],
      (mgr ? btn("Edit", () => subForm(s)) : "") + (canAssignSubs(u) && s.status === "Active" ? btn("New contract", () => contractForm(s), "primary") : ""),
      `<h4>Contracts</h4>${kt}<h4>Payment certificates</h4>${pays.length ? `<ul class="mini-l">${pays.map((x) => { const k = byId("sub_contracts", x.contract_id); return `<li data-act="${act(() => openPayment(x))}" class="click">${badge(x.status)}<span><b>${esc(x.pc_no)} · ${esc(projLabel(k.project_id))}</b><small>to ${esc(fmtDate(x.period_to))} · claimed ${money(x.claimed)}${x.status !== "Claimed" ? " · certified " + money(x.certified) : ""}</small></span></li>`; }).join("")}</ul>` : '<p class="muted small">None yet.</p>'}
      ${rts.length ? `<h4>Ratings</h4><ul class="hist">${rts.map((x) => `<li><small>${esc(fmtDate(x.at))} · ${esc(staffName(x.by))} · ${esc(projLabel(x.pid))}</small><br>Quality ${stars(x.quality)} Time ${stars(x.time)} Safety ${stars(x.safety)}${x.note ? "<br>" + esc(x.note) : ""}</li>`).join("")}</ul>` : ""}`);
    const md = $("#modal .modal"); if (md) md.classList.add("wide");
  }
  function payTable(rows) {
    return table([{ label: "No.", get: (x) => `<small>${esc(x.pc_no)}</small>` }, { label: "Subcontractor", get: (x) => { const k = byId("sub_contracts", x.contract_id) || {}; return `<b>${esc((byId("subcontractors", k.sub_id) || {}).name || "")}</b><br><small>${esc(projLabel(k.project_id))}</small>`; } },
      { label: "Up to", get: (x) => fmtDate(x.period_to) }, { label: "Claimed", get: (x) => money(x.claimed) }, { label: "Certified", get: (x) => x.status === "Claimed" ? "—" : money(x.certified) },
      { label: "Retention", get: (x) => x.retention_amt ? money(x.retention_amt) : "—" }, { label: "Status", get: (x) => badge(x.status) }], rows, openPayment);
  }
  function subTable(list, pid) {
    return table([{ label: "Subcontractor", get: (s) => `<b>${esc(s.name)}</b><br><small>${esc([s.contact, s.phone].filter(Boolean).join(" · "))}</small>` }, { label: "Trade", get: (s) => esc(s.trade) },
      { label: "Projects", get: (s) => `<small>${esc(contractsOf(s.id).map((k) => (byId("projects", k.project_id) || {}).code).join(", "))}</small>` },
      { label: "Contract", get: (s) => money(sum(contractsOf(s.id).filter((k) => !pid || k.project_id === pid), (k) => k.contract_value)) },
      { label: "Paid", get: (s) => { const ks = contractsOf(s.id).filter((k) => !pid || k.project_id === pid), v = sum(ks, (k) => k.contract_value), pd = sum(ks, kPaid); return `${pct(pd, v)}% ${bar(pct(pd, v))}`; } },
      { label: "Retention held", get: (s) => { const h = sum(contractsOf(s.id).filter((k) => !pid || k.project_id === pid), kRetention); return h ? money(h) : contractsOf(s.id).some((k) => k.retention_pct) ? "$0" : "None"; } },
      { label: "Rating", get: (s) => subRating(s.id) ? stars(subRating(s.id)) : '<span class="muted">—</span>' }, { label: "Status", get: (s) => subStatusChip(s) }], list, openSub);
  }
  SCREENS.subs = (u) => {
    const T = tabs("subs", [["subs", "Subcontractors"], ["pay", "Payment certificates"]]);
    const all = db.subcontractors.filter((s) => matchSearch(s, ["name", "trade", "contact", "phone"])).filter((s) => !state.project || contractsOf(s.id).some((k) => k.project_id === state.project));
    const ks = db.sub_contracts.filter((k) => k.status === "Active" && byProjectFilter(k)), pays = db.sub_payments.filter((x) => { const k = byId("sub_contracts", x.contract_id); return k && byProjectFilter(k); });
    const waiting = pays.filter((x) => x.status !== "Paid"), ins = db.subcontractors.filter((s) => s.status === "Active" && insDays(s) != null && insDays(s) <= 30);
    const head = `<h1>Subcontractors</h1><p class="muted">Contracts, payment claims, retention (optional), insurance and rating. Payments: claimed → QS checks → PM approves → Finance pays.</p>
      ${kpis5([["Active subcontractors", String(db.subcontractors.filter((s) => s.status === "Active").length)], ["Active contracts", money(sum(ks, (k) => k.contract_value))], ["Payments in progress", String(waiting.length), money(sum(waiting, (x) => x.status === "Claimed" ? x.claimed : x.certified - x.retention_amt)), waiting.length ? "o" : ""],
        ["Retention held", money(sum(ks, kRetention)), ks.filter((k) => !k.retention_pct).length + " contracts without retention"], ["Insurance ending ≤ 30 days", String(ins.length), ins.map((s) => s.name).join(", "), ins.length ? "r" : ""]])}${T.html}`;
    if (T.cur === "pay") return head + toolbar(u, {}) + payTable(pays.filter((x) => matchSearch(x, ["pc_no", "note"])).sort((a, b) => (a.status === "Paid") - (b.status === "Paid") || String(b.period_to).localeCompare(String(a.period_to))));
    return head + toolbar(u, { buttons: can(u, "subs", "approve") ? btn("Add subcontractor", () => subForm(), "primary") : "" }) + subTable(all);
  };

  // ================= TESTING, HANDOVER & WARRANTY =================
  const TT = {
    IR: { name: "Insulation resistance", system: "Electrical", limitLabel: "Pass if every reading is at least (MΩ)", limit: 1, instrument: "Insulation tester",
      cols: [["id", "Circuit"], ["v1", "L–N (MΩ)", "n"], ["v2", "L–E (MΩ)", "n"], ["v3", "N–E (MΩ)", "n"]], pass: (r, L) => [r.v1, r.v2, r.v3].every((v) => Number(v) >= L) },
    ER: { name: "Earth electrode resistance", system: "Electrical", limitLabel: "Pass if the reading is at most (Ω)", limit: 5, instrument: "Earth tester",
      cols: [["id", "Electrode / location"], ["v1", "Reading (Ω)", "n"]], pass: (r, L) => Number(r.v1) <= L },
    RCD: { name: "RCD trip test", system: "Electrical", limitLabel: "Pass if trip time is at most (ms)", limit: 300, instrument: "Multifunction tester",
      cols: [["id", "Circuit / RCD"], ["v1", "Rating (mA)", "n"], ["v2", "Trip time (ms)", "n"]], pass: (r, L) => Number(r.v2) > 0 && Number(r.v2) <= L },
    PT: { name: "Pipe pressure test", system: "Plumbing", limitLabel: "Allowed pressure drop (bar)", limit: 0.2, instrument: "Pressure gauge",
      cols: [["id", "Pipe section"], ["v1", "Test pressure (bar)", "n"], ["v2", "Start (bar)", "n"], ["v3", "End (bar)", "n"], ["v4", "Time (min)", "n"]], pass: (r, L) => Number(r.v2) - Number(r.v3) <= L && Number(r.v4) >= 30 && Number(r.v2) >= Number(r.v1) },
    CCTV: { name: "CCTV commissioning", system: "ELV", limitLabel: "", limit: null, instrument: "",
      cols: [["id", "Camera"], ["v1", "Image clear", "yn"], ["v2", "Night vision", "yn"], ["v3", "Recording on NVR", "yn"]], pass: (r) => r.v1 === "Yes" && r.v2 === "Yes" && r.v3 === "Yes" },
    DATA: { name: "Data point test (Cat6)", system: "ELV", limitLabel: "Maximum length (m)", limit: 90, instrument: "Cable certifier",
      cols: [["id", "Point ID"], ["v1", "Length (m)", "n"], ["v2", "Tester result", "pf"]], pass: (r, L) => r.v2 === "Pass" && Number(r.v1) <= L }
  };
  const rowDone = (t, r) => TT[t].cols.every(([k]) => r[k] !== "" && r[k] != null);
  const rowPass = (test, r) => rowDone(test.test_type, r) ? TT[test.test_type].pass(r, Number(test.limit_value == null ? TT[test.test_type].limit : test.limit_value)) : null;
  const testResult = (test) => { const rs = (test.rows || []).map((r) => rowPass(test, r)); return !rs.length || rs.some((x) => x === null) ? (rs.some((x) => x === false) ? "Fail" : "Open") : rs.every(Boolean) ? "Pass" : "Fail"; };
  const HO_CATS = ["As-built drawings", "O&M manuals", "Warranty certificates", "Test reports", "Keys & access cards", "Training", "Spare parts", "Other"];
  const canTest = (u, pid) => can(u, "handover", "edit") && inScope(u, pid);
  function newTest(u, pid) {
    formModal("New test sheet", [
      { name: "project_id", label: "Project", type: "select", options: projectOptions(u), required: true, value: pid || state.project },
      { name: "test_type", label: "Test", type: "select", options: Object.keys(TT).map((k) => [k, TT[k].system + " · " + TT[k].name]), required: true },
      { name: "location", label: "Location / board / system", required: true, help: "Example: DB-L3, riser L1-L2, CCTV banking hall" },
      { name: "test_date", label: "Test date", type: "date", value: today() }
    ], async (x) => {
      const p = byId("projects", x.project_id), T = TT[x.test_type];
      const r = await save("tests", Object.assign(x, { test_no: nextCode(db.tests, "test_no", "TC-" + projShort(p) + "-"), system: T.system, instrument: T.instrument, instrument_sn: "", calib_until: null, limit_value: T.limit,
        rows: [{ id: "" }, { id: "" }, { id: "" }], result: "Open", tested_by: u.id, witness: "", photos: [], defect_ids: [], note: "" }), (t) => t.test_no + " " + T.name + " · " + t.location);
      setTimeout(() => editTest(byId("tests", r.id) || r), 60); // open the sheet to fill in the results
    }, "Create test sheet");
  }
  function editTest(t0) {
    const t = Object.assign({}, t0, { rows: (t0.rows || []).map((r) => Object.assign({}, r)), photos: (t0.photos || []).slice() }), T = TT[t.test_type];
    const cell = (r, i, [k, l, ty]) => ty === "yn" ? `<select data-r="${i}" data-k="${k}" aria-label="${esc(l)}"><option value="">${esc(l)}</option>${["Yes", "No"].map((o) => `<option ${r[k] === o ? "selected" : ""}>${o}</option>`).join("")}</select>`
      : ty === "pf" ? `<select data-r="${i}" data-k="${k}" aria-label="${esc(l)}"><option value="">${esc(l)}</option>${["Pass", "Fail"].map((o) => `<option ${r[k] === o ? "selected" : ""}>${o}</option>`).join("")}</select>`
      : `<input data-r="${i}" data-k="${k}" ${ty === "n" ? 'type="number" step="any" inputmode="decimal"' : ""} value="${esc(r[k] == null ? "" : r[k])}" aria-label="${esc(l)}" placeholder="${esc(l)}">`;
    const grid = () => `<div class="tgrid" style="--tc:${T.cols.length}"><div class="th">${T.cols.map(([, l]) => `<span>${esc(l)}</span>`).join("")}<span>Result</span><span></span></div>${t.rows.map((r, i) => { const ps = rowPass(t, r); return `<div class="tr ${ps === false ? "bad" : ps ? "good" : ""}">${T.cols.map((c) => `<label class="cl"><span class="cl-t">${esc(c[1])}</span>${cell(r, i, c)}</label>`).join("")}<span class="res">${ps == null ? "—" : ps ? chip("Pass", "g") : chip("Fail", "r")}</span><button type="button" class="rm" data-rmr="${i}" aria-label="Remove line">×</button></div>`; }).join("")}</div>`;
    const calibWarn = () => t.calib_until && t.calib_until < (t.test_date || today()) ? '<div class="alert warn">The instrument calibration has expired. Results may not be accepted by the client.</div>' : "";
    const body = () => `<form id="tform"><p class="muted small">${esc(projLabel(t.project_id))} · ${esc(T.system)} · ${esc(t.location)}</p>
      <div class="grid3f"><label class="field"><span>Instrument</span><input data-f="instrument" value="${esc(t.instrument || "")}"></label><label class="field"><span>Serial no.</span><input data-f="instrument_sn" value="${esc(t.instrument_sn || "")}"></label><label class="field"><span>Calibrated until</span><input type="date" data-f="calib_until" value="${esc(t.calib_until || "")}"></label></div>
      <div id="t-cal">${calibWarn()}</div>
      ${T.limitLabel ? `<label class="field"><span>${esc(T.limitLabel)}</span><input type="number" step="any" data-f="limit_value" value="${esc(t.limit_value == null ? T.limit : t.limit_value)}"></label>` : ""}
      <div id="t-grid">${grid()}</div><button type="button" class="btn small" id="t-add">+ Add line</button>
      <p class="muted small">A failed line creates a defect automatically when you save, so the correction is tracked in QA/QC.</p>
      <div class="grid2f"><label class="field"><span>Witnessed by (client / consultant)</span><input data-f="witness" value="${esc(t.witness || "")}"></label><label class="field"><span>Test date</span><input type="date" data-f="test_date" value="${esc(t.test_date || today())}"></label></div>
      <label class="field"><span>Note</span><textarea data-f="note" rows="2">${esc(t.note || "")}</textarea></label>
      <div class="field"><span>Photos of readings (optional)</span><label class="btn"><input type="file" accept="image/*" capture="environment" id="t-cam" hidden>${svgI("camera")} Take photo</label> <label class="btn"><input type="file" accept="image/*" multiple id="t-ph" hidden>Choose photos</label><div class="capgrid" id="t-phs"></div></div>
      <div class="form-actions"><button type="button" class="btn" data-act="${act(modalBack)}">Cancel</button><button type="submit" class="btn primary">Save test</button></div></form>`;
    openModal(t.test_no + " · " + T.name, body(), (m) => {
      const f = m.querySelector("#tform");
      const paintPh = () => { f.querySelector("#t-phs").innerHTML = t.photos.map((p, i) => `<div class="cap"><span class="ph"><img src="${p}" alt="Photo ${i + 1}"><button type="button" class="rm" data-prm="${i}">×</button></span></div>`).join(""); f.querySelectorAll("[data-prm]").forEach((b) => b.onclick = () => { t.photos.splice(Number(b.dataset.prm), 1); paintPh(); }); };
      const repaint = () => { f.querySelector("#t-grid").innerHTML = grid(); f.querySelectorAll("[data-rmr]").forEach((b) => b.onclick = () => { t.rows.splice(Number(b.dataset.rmr), 1); repaint(); }); translateNow(f.querySelector("#t-grid")); };
      // update only the result of the line being typed in, so the phone keyboard and focus are never lost
      const resCell = (i) => { const row = f.querySelectorAll("#t-grid .tr")[i]; if (!row) return; const ps = rowPass(t, t.rows[i]); row.classList.toggle("bad", ps === false); row.classList.toggle("good", !!ps); row.querySelector(".res").innerHTML = ps == null ? "—" : ps ? chip("Pass", "g") : chip("Fail", "r"); translateNow(row); };
      const setCell = (el) => { const i = Number(el.dataset.r); t.rows[i][el.dataset.k] = el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value; resCell(i); };
      f.addEventListener("input", (e) => { const el = e.target; if (el.dataset.r != null) setCell(el); if (el.dataset.f) { t[el.dataset.f] = el.type === "number" ? (el.value === "" ? null : Number(el.value)) : el.value; if (el.dataset.f === "limit_value") t.rows.forEach((_, i) => resCell(i)); if (el.dataset.f === "calib_until" || el.dataset.f === "test_date") f.querySelector("#t-cal").innerHTML = calibWarn(); } });
      f.addEventListener("change", (e) => { const el = e.target; if (el.dataset.r != null) setCell(el); });
      f.querySelector("#t-add").onclick = () => { t.rows.push({ id: "" }); repaint(); };
      const addPh = async (e) => { for (const file of e.target.files) { try { t.photos.push(await compressImage(file)); } catch (x) { toast("Could not read a photo", true); } } e.target.value = ""; paintPh(); };
      f.querySelector("#t-cam").onchange = addPh; f.querySelector("#t-ph").onchange = addPh; paintPh(); repaint();
      f.addEventListener("submit", async (e) => {
        e.preventDefault(); const b = f.querySelector("button[type=submit]"); b.disabled = true;
        try {
          t.rows = t.rows.filter((r) => String(r.id || "").trim() || TT[t.test_type].cols.slice(1).some(([k]) => r[k] !== "" && r[k] != null));
          if (!t.rows.length) throw new Error("Add at least one line.");
          const noId = t.rows.findIndex((r) => !String(r.id || "").trim());
          if (noId >= 0) throw new Error("Line " + (noId + 1) + " has readings but no " + TT[t.test_type].cols[0][1].toLowerCase() + ". Write it so the result can be judged.");
          const u = me(), ids = (t.defect_ids || []).slice();
          // a failed line is fixed by the project's site team (then the PM), not by the tester
          const proj = byId("projects", t.project_id) || {};
          const fixer = (teamOf(t.project_id, "SITE")[0] || {}).staff_id || proj.pm_id || t.tested_by || u.id;
          for (const r of t.rows) if (rowPass(t, r) === false && !r.defect_id) {
            const d = await save("defects", { project_id: t.project_id, location: t.location + " · " + r.id, description: "Test failed " + t.test_no + ": " + T.name.toLowerCase() + " " + r.id, discipline: T.system, priority: "High",
              assigned_to: fixer, due_date: new Date(Date.now() + 3 * 86400000).toLocaleDateString("en-CA"), status: "Open", photo: "", raised_by: u.id, evidence: [], close_evidence: [], inspection_id: "" }, "Defect from failed test " + t.test_no + " · " + r.id);
            r.defect_id = d.id; ids.push(d.id);
          }
          const photos = await storeFiles(t.photos, "test");
          const res = testResult(t);
          await patch("tests", t.id, { rows: t.rows, result: res, instrument: t.instrument, instrument_sn: t.instrument_sn, calib_until: t.calib_until || null, limit_value: t.limit_value == null ? null : Number(t.limit_value), witness: t.witness, test_date: t.test_date, note: t.note, photos, defect_ids: ids }, t.test_no + " " + T.name + ": " + res);
          closeModal(); render(); toast(t.test_no + ": " + res + (ids.length > (t0.defect_ids || []).length ? " · defect created for failed lines" : ""));
        } catch (err) { b.disabled = false; toast(err.message, true); }
      });
    });
    const md = $("#modal .modal"); if (md) md.classList.add("wide");
  }
  function openTest(t) {
    const u = me(), T = TT[t.test_type];
    const rows = `<table class="boq"><thead><tr>${T.cols.map(([, l]) => `<th>${esc(l)}</th>`).join("")}<th>Result</th></tr></thead><tbody>${(t.rows || []).map((r) => { const ps = rowPass(t, r); return `<tr>${T.cols.map(([k]) => `<td>${esc(r[k] == null ? "" : r[k])}</td>`).join("")}<td>${ps == null ? "—" : ps ? chip("Pass", "g") : chip("Fail", "r")}</td></tr>`; }).join("")}</tbody></table>`;
    const defs = (t.defect_ids || []).map((id) => byId("defects", id)).filter(Boolean);
    detail(t.test_no + " · " + T.name, [["Project", esc(projLabel(t.project_id))], ["Location", esc(t.location)], ["Result", badge(t.result)], ["Instrument", esc([t.instrument, t.instrument_sn && "SN " + t.instrument_sn].filter(Boolean).join(" · ")) + (t.calib_until ? " · calibrated to " + fmtDate(t.calib_until) + (t.calib_until < t.test_date ? ' <span class="tag bad">expired</span>' : " ✓") : "")],
      T.limitLabel ? ["Pass rule", esc(T.limitLabel) + " " + esc(t.limit_value == null ? T.limit : t.limit_value)] : null, ["Tested by", esc(staffName(t.tested_by)) + " · " + fmtDate(t.test_date)], ["Witness", esc(t.witness)], t.note ? ["Note", esc(t.note)] : null,
      defs.length ? ["Defects", defs.map((d) => `<a href="#" data-act="${act(() => openDefect(d))}">${esc(defectNo(d))}</a> ${badge(d.status)}`).join(" ")] : null],
      (canTest(u, t.project_id) ? btn("Edit results", () => editTest(t), "primary") : "") + btn("PDF English", () => testPdf(t, "en")) + btn("PDF ខ្មែរ", () => testPdf(t, "km")),
      rows + ((t.photos || []).length ? `<h4>Photos</h4>${gallery(t.photos)}` : ""));
    const md = $("#modal .modal"); if (md) md.classList.add("wide");
  }
  const TTK = { IR: "ការធ្វើតេស្តភាពធន់អ៊ីសូឡង់", ER: "ការធ្វើតេស្តភាពធន់ដីដី (Earth)", RCD: "ការធ្វើតេស្តឧបករណ៍ RCD", PT: "ការធ្វើតេស្តសម្ពាធបំពង់", CCTV: "ការដំណើរការកាមេរ៉ា CCTV", DATA: "ការធ្វើតេស្តចំណុចបណ្តាញ (Cat6)" };
  async function testPdf(t, lang) {
    const km = lang === "km", T = TT[t.test_type], p = byId("projects", t.project_id) || {}, title = km ? TTK[t.test_type] : /test|commissioning/i.test(T.name) ? T.name : T.name + " test", tr = pdfTr(lang);
    const L = km ? { form: "ទម្រង់ GID-TC-" + t.test_type, d: "ព័ត៌មានលម្អិត", pr: "គម្រោង", loc: "ទីតាំង", ins: "ឧបករណ៍", cal: "ក្រិតតាមខ្នាតរហូតដល់", rule: "លក្ខខណ្ឌជាប់", res: "លទ្ធផល", lines: "លទ្ធផលតាមខ្សែ", pass: "ជាប់", fail: "មិនជាប់", yes: "ត្រឹមត្រូវ", no: "មិនត្រឹមត្រូវ", open: "មិនទាន់ចប់", sign: "ហត្ថលេខា", by: "ធ្វើតេស្តដោយ", wit: "សាក្សី", pm: "អ្នកគ្រប់គ្រងគម្រោង", sig: "ហត្ថលេខា / កាលបរិច្ឆេទ", ph: "រូបថត", gen: "បង្កើតដោយប្រព័ន្ធគ្រប់គ្រង GID ·", page: (a, b) => "ទំព័រ " + a + "/" + b, date: "កាលបរិច្ឆេទ", note: "កំណត់ចំណាំ" }
      : { form: "Form GID-TC-" + t.test_type, d: "Details", pr: "Project", loc: "Location", ins: "Instrument", cal: "Calibrated until", rule: "Pass rule", res: "Result", lines: "Results", pass: "PASS", fail: "FAIL", yes: "Yes", no: "No", open: "OPEN", sign: "Sign-off", by: "Tested by", wit: "Witness", pm: "Project Manager", sig: "Signature / date", ph: "Photos", gen: "GID Management System · generated", page: (a, b) => "Page " + a + " of " + b, date: "Date", note: "Note" };
    const cellV = (ty, v) => v == null ? "" : ty === "yn" ? (v === "Yes" ? L.yes : v === "No" ? L.no : tr(v)) : ty === "pf" ? (v === "Pass" ? L.pass : v === "Fail" ? L.fail : tr(v)) : v;
    const R = (x) => x === "Pass" ? L.pass : x === "Fail" ? L.fail : L.open;
    const blocks = [`<h2><i>1</i>${L.d}</h2><table class="sf-t"><tr><th>${L.pr}</th><td>${esc(p.code)} ${esc(p.name)}</td><th>${L.loc}</th><td>${esc(t.location)}</td></tr><tr><th>${L.ins}</th><td>${esc([t.instrument, t.instrument_sn && "SN " + t.instrument_sn].filter(Boolean).join(" · "))}</td><th>${L.cal}</th><td>${t.calib_until ? esc(rDate(t.calib_until, lang)) : "—"}</td></tr>
      <tr><th>${L.date}</th><td>${esc(rDate(t.test_date, lang))}</td><th>${L.rule}</th><td>${T.limitLabel ? esc(tr(T.limitLabel) + " " + (t.limit_value == null ? T.limit : t.limit_value)) : T.cols.filter((c) => c[2] === "yn").map(() => L.yes).join(" / ")}</td></tr></table>`,
      `<h2><i>2</i>${L.lines}</h2><table class="sf-t sf-cols"><tr>${T.cols.map(([, l, ty], i) => `<th${i ? (ty === "n" ? ' class="sf-num"' : "") : ' class="sf-wide"'}>${esc(tr(l))}</th>`).join("")}<th>${L.res}</th></tr>${(t.rows || []).map((r) => { const ps = rowPass(t, r); return `<tr>${T.cols.map(([k, , ty]) => `<td${ty === "n" ? ' class="sf-num"' : ""}>${esc(cellV(ty, r[k]))}</td>`).join("")}<td><b>${ps == null ? "—" : ps ? L.pass : L.fail}</b></td></tr>`; }).join("")}</table>${t.note ? `<div class="sf-box"><b>${L.note}:</b> ${esc(t.note)}</div>` : ""}`,
      `<h2><i>3</i>${L.sign}</h2><div class="sf-sign"><div><small>${L.by}</small><b>${esc(staffName(t.tested_by))}</b><em>${L.sig}</em></div><div><small>${L.wit}</small><b>${esc(t.witness || "")}</b><em>${L.sig}</em></div><div><small>${L.pm}</small><b>${esc(staffName(p.pm_id))}</b><em>${L.sig}</em></div><div><small>&nbsp;</small><b>&nbsp;</b><em>${L.sig}</em></div></div>`];
    sfCss();
    await makePdf({ lang, no: t.test_no, fileName: t.test_no + "-" + (km ? "KH" : "EN") + ".pdf", head: `<div class="rp-top">${pdfLogo()}<div class="rp-title"><h1 class="sf-h1">${kmTitle(esc(title), lang)}</h1><small>${esc(t.test_no)} · ${L.form}</small><span class="rp-sess ${t.result === "Pass" ? "" : "sf-open"}">${R(t.result)}</span></div></div>`,
      mini: (x) => `<div class="rp-mini"><span><b>${x}</b> · ${esc(p.code)} · ${esc(t.test_no)}</span><span>${L.form}</span></div>`, contTitle: esc(title) + " (" + (km ? "បន្ត" : "continued") + ")", photoTitle: L.ph, blocks, photos: (t.photos || []).map((src) => ({ src, cap: "" })), footLeft: L.gen + " " + esc(pdfGenerated(lang)), pageLabel: L.page });
  }
  function hoItemForm(u, pid, it) {
    it = it || {};
    formModal(it.id ? "Update · " + it.title : "Add handover item", [
      { name: "project_id", label: "Project", type: "select", options: projectOptions(u), required: true, value: it.project_id || pid || state.project }, { name: "category", label: "Type", type: "select", options: HO_CATS, value: it.category || HO_CATS[0] },
      { name: "title", label: "Item", required: true, value: it.title || "" }, { name: "status", label: "Status", type: "select", options: ["Pending", "Received", "Handed over"], value: it.status || "Pending" },
      { name: "due_date", label: "Due", type: "date", value: it.due_date || "" }, { name: "evidence", label: "File or photo (optional)", type: "evidence", help: "As-built PDF, signed handover note…" }, { name: "note", label: "Note", type: "textarea", value: it.note || "" }
    ], async (x) => {
      const ev = (it.evidence || []).concat(await storeEvidence(x.evidence || [], "handover")); x.evidence = ev; x.due_date = x.due_date || null; x.updated_by = u.id;
      if (it.id) await patch("handover_items", it.id, x, "Handover item " + x.title + ": " + x.status); else await save("handover_items", x, "Handover item added: " + x.title);
    }, it.id ? "Save" : "Add item");
  }
  function warrantyForm(u, pid, w) {
    w = w || {};
    formModal(w.id ? "Edit warranty" : "Add warranty", [
      { name: "project_id", label: "Project", type: "select", options: projectOptions(u), required: true, value: w.project_id || pid || state.project }, { name: "item", label: "Equipment / work", required: true, value: w.item || "" },
      { name: "supplier", label: "Supplier / subcontractor", value: w.supplier || "" }, { name: "start_date", label: "Warranty starts", type: "date", required: true, value: w.start_date || today() },
      { name: "end_date", label: "Warranty ends", type: "date", required: true, value: w.end_date || "" }, { name: "evidence", label: "Warranty certificate (optional)", type: "evidence" }, { name: "note", label: "Note", type: "textarea", value: w.note || "" }
    ], async (x) => {
      x.evidence = (w.evidence || []).concat(await storeEvidence(x.evidence || [], "warranty"));
      if (w.id) await patch("warranties", w.id, x, "Warranty updated: " + x.item); else await save("warranties", x, "Warranty added: " + x.item + " until " + x.end_date);
    }, w.id ? "Save" : "Add warranty");
  }
  const wDays = (w) => Math.ceil(daysUntil(w.end_date));
  const wChip = (w) => { const d = wDays(w); return d < 0 ? chip("Ended", "n") : d <= 14 ? chip("Ends in " + d + " days", "r") : d <= 60 ? chip("Ends in " + d + " days", "w") : chip("Valid", "g"); };
  const dlpEnd = (p) => { if (!p.handover_date) return null; const d = new Date(p.handover_date + "T00:00:00"), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + Number(p.dlp_months || 12)); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return d.toLocaleDateString("en-CA"); };
  function setHandoverDate(p) {
    formModal("Handover date · " + p.code, [{ name: "handover_date", label: "Handover date", type: "date", required: true, value: p.handover_date || today() }, { name: "dlp_months", label: "Defect liability period", type: "select", options: [["6", "6 months"], ["12", "12 months"], ["24", "24 months"]], value: String(p.dlp_months || 12) }],
      async (x) => { if (!canManageProject(me(), p.id)) throw new Error(RULE_MSG.notPM); await patch("projects", p.id, { handover_date: x.handover_date, dlp_months: Number(x.dlp_months) }, p.code + " handover date " + x.handover_date); }, "Save");
  }
  function handoverBody(u, pids, pid) {
    const tests = db.tests.filter((t) => pids.has(t.project_id)).filter((t) => matchSearch(t, ["test_no", "location"])).sort((a, b) => String(b.test_date).localeCompare(String(a.test_date)));
    const items = db.handover_items.filter((h) => pids.has(h.project_id)), ws = db.warranties.filter((w) => pids.has(w.project_id)).sort((a, b) => String(a.end_date).localeCompare(String(b.end_date)));
    const p = pid ? byId("projects", pid) : null, dl = p ? dlpEnd(p) : null, edit = can(u, "handover", "edit");
    const sys = ["Electrical", "ELV", "Plumbing"].map((s) => { const ts = tests.filter((t) => t.system === s); const ok = ts.filter((t) => t.result === "Pass").length;
      return `<div class="tc"><h4>${esc(s)} ${chip(ok + "/" + ts.length + (ts.some((t) => t.result === "Fail") ? " · " + ts.filter((t) => t.result === "Fail").length + " failed" : ""), ts.some((t) => t.result === "Fail") ? "r" : ts.length && ok === ts.length ? "g" : "w")}</h4>${bar(pct(ok, ts.length), ts.some((t) => t.result === "Fail"))}<small>${esc(Object.values(TT).filter((x) => x.system === s).map((x) => x.name).join(" · "))}</small></div>`; }).join("")
      + `<div class="tc"><h4>Handover pack ${chip(items.filter((h) => h.status !== "Pending").length + "/" + items.length, items.length && items.every((h) => h.status !== "Pending") ? "g" : "w")}</h4>${bar(pct(items.filter((h) => h.status !== "Pending").length, items.length))}<small>${esc(HO_CATS.slice(0, 6).join(" · "))}</small></div>`;
    return `${kpis5([["Tests passed", tests.filter((t) => t.result === "Pass").length + " / " + tests.length, "", "g"], ["Tests failed", String(tests.filter((t) => t.result === "Fail").length), "defect raised for each failed line", tests.some((t) => t.result === "Fail") ? "r" : ""],
      ["Handover items done", items.filter((h) => h.status !== "Pending").length + " / " + items.length], ["Warranties ending ≤ 60 days", String(ws.filter((w) => wDays(w) >= 0 && wDays(w) <= 60).length), "", ws.some((w) => wDays(w) >= 0 && wDays(w) <= 14) ? "r" : ""],
      p ? ["Defect liability ends", dl ? fmtDate(dl) : "—", p.handover_date ? (p.dlp_months || 12) + " months after handover " + fmtDate(p.handover_date) : "Set the handover date"] : ["Projects", String(pids.size)]])}
      <div class="tc-grid">${sys}</div>
      <div class="sec-h"><h2>Test sheets</h2>${edit ? btn("New test sheet", () => newTest(u, pid), "primary") : ""}${p && canManageProject(u, p.id) ? btn("Set handover date", () => setHandoverDate(p)) : ""}</div>
      ${table([{ label: "No.", get: (t) => `<small>${esc(t.test_no)}</small>` }, { label: "Test", get: (t) => `<b>${esc(TT[t.test_type].name)}</b><br><small>${esc(t.location)}</small>` }, pid ? null : { label: "Project", get: (t) => esc(projLabel(t.project_id)) }, { label: "System", get: (t) => esc(t.system) },
        { label: "Date", get: (t) => fmtDate(t.test_date) }, { label: "Lines", get: (t) => String((t.rows || []).length) }, { label: "Result", get: (t) => badge(t.result) }].filter(Boolean), tests, openTest)}
      <div class="sec-h"><h2>Handover pack</h2>${edit ? btn("Add item", () => hoItemForm(u, pid)) : ""}</div>
      ${table([{ label: "Type", get: (h) => esc(h.category) }, { label: "Item", get: (h) => `<b>${esc(h.title)}</b>${(h.evidence || []).length ? " 📎" : ""}` }, pid ? null : { label: "Project", get: (h) => esc(projLabel(h.project_id)) }, { label: "Due", get: (h) => fmtDate(h.due_date) }, { label: "Status", get: (h) => badge(h.status) }].filter(Boolean), items, (h) => edit ? hoItemForm(u, pid, h) : null)}
      <div class="sec-h"><h2>Warranties</h2>${edit ? btn("Add warranty", () => warrantyForm(u, pid)) : ""}</div>
      ${table([{ label: "Equipment / work", get: (w) => `<b>${esc(w.item)}</b>${w.note ? `<br><small>${esc(w.note)}</small>` : ""}` }, pid ? null : { label: "Project", get: (w) => esc(projLabel(w.project_id)) }, { label: "Supplier", get: (w) => esc(w.supplier) }, { label: "From", get: (w) => fmtDate(w.start_date) }, { label: "Until", get: (w) => fmtDate(w.end_date) }, { label: "Alert", get: wChip }].filter(Boolean), ws, (w) => edit ? warrantyForm(u, pid, w) : null)}`;
  }
  SCREENS.handover = (u) => {
    const pids = new Set(myProjects(u).filter((p) => !state.project || p.id === state.project).map((p) => p.id));
    return `<h1>Handover & warranty</h1><p class="muted">Test sheets with pass/fail, the handover pack for the client, and warranties with alerts 60 and 14 days before they end.</p>${toolbar(u, {})}${handoverBody(u, pids, state.project || null)}`;
  };

  // ================= PROJECT PAGE (everything about one job in one place) =================
  const PTABS = [["overview", "Overview", "projects"], ["daily", "Daily reports", "daily"], ["docs", "Documents", "docs"], ["requests", "Requests", "requests"], ["qaqc", "QA/QC", "qaqc"], ["safety", "Safety", "safety"],
    ["vo", "Variations", "vo"], ["subs", "Subcontractors", "subs"], ["cost", "Cost", "cost"], ["handover", "Handover", "handover"], ["team", "Team", "projects"]];
  function embedScreen(key, u, pid) {
    const keep = state.project; state.project = pid; PROJ_VIEW = pid;
    if (key === "requests" && !state.tab.requests && LEVEL[level(u, "requests")] >= LEVEL.approve) state.tab.requests = "all";
    try { let h = SCREENS[key](u); h = h.replace(/^\s*<h1>[\s\S]*?<\/h1>(\s*<p class="muted">[\s\S]*?<\/p>)?/, ""); return `<div class="embed">${h}</div>`; } finally { state.project = keep; PROJ_VIEW = ""; }
  }
  function projectCounts(pid) {
    return { requests: db.requests.filter((r) => r.project_id === pid && r.status === "Pending").length, qaqc: db.defects.filter((f) => f.project_id === pid && f.status !== "Closed").length,
      safety: db.safety.filter((s) => s.project_id === pid && s.status === "Open").length, vo: db.variations.filter((v) => v.project_id === pid && ["Raised", "Priced", "PM checked", "MD approved", "Sent to client"].includes(v.status)).length };
  }
  function planPct(p) { if (!p.start_date || !p.end_date) return null; const a = new Date(p.start_date).getTime(), b = new Date(p.end_date).getTime(); return Math.max(0, Math.min(100, Math.round((Date.now() - a) * 100 / Math.max(1, b - a)))); }
  function projectOverview(u, p) {
    const L = costLinesOf(p.id), cu = pct(sum(L, (l) => l.actual), sum(L, (l) => l.budget)), plan = planPct(p), gap = plan == null ? 0 : Number(p.progress) - plan;
    const odDef = db.defects.filter((f) => f.project_id === p.id && f.status === "Open"), openSafe = db.safety.filter((s) => s.project_id === p.id && s.status === "Open");
    const voWait = db.variations.filter((v) => v.project_id === p.id && ["Raised", "Priced", "PM checked", "MD approved", "Sent to client"].includes(v.status));
    const reqs = db.requests.filter((r) => r.project_id === p.id && r.status === "Pending"), failT = db.tests.filter((t) => t.project_id === p.id && t.result === "Fail");
    const exp = new Date().getHours() >= 9 ? siteExpected(u).filter((x) => x.m.project_id === p.id && !x.rs.some((d) => d.session === "Morning")) : [];
    const att = [].concat(
      odDef.slice(0, 4).map((f) => [chip("QA/QC", "r"), defectNo(f) + " " + f.description, f.location + (f.due_date < today() ? " · overdue" : " · fix by " + fmtDate(f.due_date)), () => openDefect(f)]),
      openSafe.map((s) => [chip("Safety", "r"), s.rec_type + ": " + s.description, s.severity + " · " + fmtDate(s.rec_date), () => openSafety(s)]),
      voWait.map((v) => [chip("Variation", "w"), v.vo_no + " " + v.title, v.status + (v.amount ? " · " + money(v.amount) : ""), () => openVO(v)]),
      reqs.slice(0, 3).map((r) => [chip("Request", "w"), r.ref_no + " " + r.title, "Waiting for " + stepWho((r.steps || [])[r.step_index]), () => openRequest(r)]),
      failT.map((t) => [chip("Test", "r"), t.test_no + " " + TT[t.test_type].name + " failed", t.location, () => openTest(t)]),
      exp.map((x) => [chip("Report", "n"), x.s ? x.s.name : staffName(x.m.staff_id), "Morning report not sent yet", null]));
    const lastReps = db.daily_reports.filter((d) => d.kind !== "Design" && d.project_id === p.id).sort((a, b) => String(b.submitted_at || b.report_date).localeCompare(String(a.submitted_at || a.report_date))).slice(0, 3);
    const ks = db.sub_contracts.filter((k) => k.project_id === p.id);
    return `${kpis5([["Progress", esc(p.progress) + "%", bar(p.progress)], plan == null ? null : ["Plan today", plan + "%", gap >= 0 ? "on or ahead of plan" : Math.abs(gap) + " points behind", gap < -15 ? "r" : gap < -5 ? "o" : "g"],
      can(u, "cost", "view") ? ["Cost used", cu + "%", "of " + money(sum(L, (l) => l.budget)) + " budget", cu > Number(p.progress) + 15 ? "r" : cu > Number(p.progress) + 5 ? "o" : ""] : null,
      can(u, "vo", "view") ? ["Variations", "+" + money(voApproved(p.id)), voWait.length + " in progress" + (can(u, "cost", "view") ? " · contract " + money(revisedContract(p)) : "")] : null,
      ["Open issues", String(odDef.length + openSafe.length + failT.length), odDef.length + " defects · " + openSafe.length + " safety · " + failT.length + " failed tests", odDef.length + openSafe.length + failT.length ? "r" : "g"]])}
      <div class="g3"><section class="card"><div class="card-head"><h2>Needs attention on this project</h2></div>${att.length ? `<ul class="mini-l">${att.slice(0, 8).map(([c, t, s, go]) => `<li ${go ? `data-act="${act(go)}" class="click"` : ""}>${c}<span><b>${esc(t)}</b><small>${esc(s)}</small></span>${go ? '<span class="rt btn small">Open</span>' : ""}</li>`).join("")}</ul>` : '<p class="muted">Nothing waiting. 👍</p>'}</section>
      <section class="card"><div class="card-head"><h2>Progress by scope</h2>${canUpdateProgress(u, p) ? `<button class="btn small" data-act="${act(() => updateProgress(p))}">Update</button>` : ""}</div>${scopeTable(p)}</section></div>
      <div class="g2"><section class="card"><div class="card-head"><h2>Latest site reports</h2><a class="link" href="#" data-act="${act(() => { state.tab["p:" + p.id] = "daily"; render(); })}">View all</a></div>${lastReps.length ? `<ul class="mini-l">${lastReps.map((d) => `<li data-act="${act(() => openDaily(d))}" class="click">${chip(d.report_date === today() ? "Today" : fmtDate(d.report_date), d.report_date === today() ? "g" : "n")}<span><b>${esc(d.session || "Report")} · ${esc(d.manpower || 0)} workers</b><small>${esc(staffName(d.author_id))}${d.submitted_at ? " · " + esc(timeOf(d.submitted_at)) : ""}${d.loc_status ? " · " + esc(d.loc_status) : ""} · ${reportPhotos(d).length} photos</small></span></li>`).join("")}</ul>${gallery(lastReps.flatMap(reportPhotos).slice(0, 4), "small")}` : '<p class="muted">No site report yet.</p>'}</section>
      ${can(u, "subs", "view") ? `<section class="card"><div class="card-head"><h2>Subcontractors on this job</h2></div>${ks.length ? `<ul class="mini-l">${ks.map((k) => { const s = byId("subcontractors", k.sub_id) || {}; const r = (k.ratings || []).length ? sum(k.ratings, (x) => (x.quality + x.time + x.safety) / 3) / k.ratings.length : 0;
        return `<li data-act="${act(() => openSub(s))}" class="click"><span><b>${esc(s.name)}</b><small>${esc(k.scope)} · ${money(k.contract_value)}${k.retention_pct ? " · retention " + esc(k.retention_pct) + "%" : " · no retention"}</small></span><span class="rt"><b>${pct(kPaid(k), k.contract_value)}% paid</b><br>${r ? stars(r) : ""}</span></li>`; }).join("")}</ul>` : '<p class="muted">None yet.</p>'}</section>` : ""}</div>`;
  }
  function projectTeam(u, p) {
    const mem = db.project_members.filter((m) => m.project_id === p.id).map((m) => [m, byId("staff", m.staff_id)]).filter(([, s]) => s && !s.left_on);
    return `<section class="card"><div class="card-head"><h2>Project org chart</h2>${btn("Full view and PDF", () => openProjectOrg(p))}${canManageProject(u, p.id) ? btn("Manage team", () => manageTeam(p), "primary") : ""}</div>${orgChartHtml(projectOrgData(p))}</section>
      <section class="card"><div class="card-head"><h2>Team list <span class="count">${mem.length + 1}</span></h2></div><ul class="people">${[byId("staff", p.pm_id)].filter(Boolean).map((s) => `<li data-act="${act(() => openPerson(s))}">${avatar(s)}<b>${esc(s.name)}</b><small>Project Manager${s.phone ? " · " + esc(s.phone) : ""}</small></li>`).join("")}${mem.map(([m, s]) => `<li data-act="${act(() => openPerson(s))}">${avatar(s)}<b>${esc(s.name)}</b><small>${esc(s.title)}${s.phone ? " · " + esc(s.phone) : ""}</small></li>`).join("")}</ul></section>`;
  }
  function projectPage(u, p) {
    const tabsOk = PTABS.filter(([, , mod]) => navVisible(u, mod));
    const key = "p:" + p.id; let cur = state.tab[key] || "overview"; if (!tabsOk.some((t) => t[0] === cur)) cur = "overview";
    const n = projectCounts(p.id);
    const tabHtml = `<div class="ptabs" role="tablist">${tabsOk.map(([k, l]) => `<button role="tab" aria-selected="${k === cur}" class="${k === cur ? "on" : ""}" data-act="${act(() => { state.tab[key] = k; state.search = ""; render(); const el = document.querySelector(".ptabs .on"); if (el) el.scrollIntoView({ inline: "center", block: "nearest" }); })}">${esc(l)}${n[k] ? `<i>${n[k]}</i>` : ""}</button>`).join("")}</div>`;
    let body;
    if (cur === "overview") body = projectOverview(u, p);
    else if (cur === "team") body = projectTeam(u, p);
    else if (cur === "vo") { const rows = db.variations.filter((v) => v.project_id === p.id).sort((a, b) => String(b.vo_no).localeCompare(String(a.vo_no))); body = voKpis(rows, p) + `<div class="sec-h"><span class="grow"></span>${can(u, "vo", "edit") ? btn("New variation", () => newVO(u, p.id), "primary") : ""}</div>` + voTable(rows); }
    else if (cur === "subs") { const list = db.subcontractors.filter((s) => contractsOf(s.id).some((k) => k.project_id === p.id)); const pays = db.sub_payments.filter((x) => (byId("sub_contracts", x.contract_id) || {}).project_id === p.id);
      body = (canAssignSubs(u, p.id) ? `<div class="sec-h"><span></span>${btn("Assign subcontractor", () => assignSub(u, p), "primary")}</div>` : "") + (list.length ? subTable(list, p.id) : empty("No subcontractors on this project yet.")) + `<div class="sec-h"><h2>Payment certificates</h2></div>` + payTable(pays.sort((a, b) => (a.status === "Paid") - (b.status === "Paid") || String(b.period_to).localeCompare(String(a.period_to)))); }
    else if (cur === "handover") body = handoverBody(u, new Set([p.id]), p.id);
    else body = embedScreen(cur, u, p.id);
    const acts = (canUpdateProgress(u, p) ? btn("Update progress", () => updateProgress(p), "primary") : "") + (canUpdateProgress(u, p) && scopesOf(p).length ? btn("Planned dates", () => planDates(p)) : "") + (canEditProject(u, p) ? btn("Project settings", () => projectSettings(p)) : "")
      + schedBtn(u, "projects", p, { type: "Site visit", title: "Site visit · " + p.code, location: p.name });
    return `<h1>Projects</h1><p class="muted">${esc(p.code)} · everything about this job in one place</p>
      <a class="backlink" href="#projects">‹ All projects</a>
      <div class="phub-h"><div><span class="pc">${esc(p.code)} · ${esc(p.location || "")} · ${esc(p.status)}</span><h2>${esc(p.name)}</h2><span class="meta">Client: ${esc(p.client || "")} · PM ${esc(staffName(p.pm_id))} · ${fmtDate(p.start_date)} → ${fmtDate(p.end_date)}${can(u, "cost", "view") ? " · Contract " + money(revisedContract(p)) : ""}</span></div><div class="phub-acts">${acts}</div></div>
      ${tabHtml}<div class="ptab-body">${body}</div>`;
  }

  // ---------- PEOPLE ----------
  const leaveTaken = (id) => sum(db.requests.filter((r) => r.requester_id === id && r.type === "Leave" && r.status === "Approved"), (r) => r.leave_days);
  // ---------- staff: add, edit, remove (HR, MD and the system administrator) ----------
  const COMPANY = "Green In Design (GID)";
  const canManageStaff = (u) => hasTag(u, "HR") || hasTag(u, "MD") || isSysAdmin(u);
  const DEPT_NAME = { EXEC: "Executive", PM: "Project Management", SITE: "Site", DESIGN: "Architecture & Design", ENG: "Engineering & Technical", QS: "Quantity Surveying", FIN: "Finance", ADMIN: "Administration" };
  const DEPT_DESK = { EXEC: "the Managing Director's office", PM: "the Project Management area at the head office", SITE: "the site office", DESIGN: "the Design studio at the head office",
    ENG: "the Engineering area at the head office", QS: "the QS area at the head office", FIN: "the Finance room at the head office", ADMIN: "the Admin desk at the head office" };
  // Khmer names put the family name first, so people are usually called by the last part of the name
  const calledName = (name) => { const w = String(name || "").trim().split(/\s+/); return w[w.length - 1] || ""; };
  function welcomeText(v, by) {
    const nm = v.name, called = v.short_name || calledName(nm), dept = DEPT_NAME[v.dept] || v.dept;
    const contact = [v.phone, v.telegram_user ? "Telegram " + (String(v.telegram_user).startsWith("@") ? v.telegram_user : "@" + v.telegram_user) : ""].filter(Boolean).join(" / ") || "the office";
    return { title: "Welcome " + nm + " to " + COMPANY + "!",
      body: "Hi team,\nI'm excited to share that " + nm + " is joining " + COMPANY + " as our new " + v.title + " in the " + dept + " team starting " + (v.start_date ? fmtLong(v.start_date) : "today") + ".\n"
        + "Please join me in giving " + called + " a warm welcome! You can reach them at " + contact + " or stop by " + (v.desk || DEPT_DESK[v.dept] || "the office") + " to say hello.\n\nBest,\n" + by.name + "\n" + by.title };
  }
  const fmtLong = (d) => { try { return new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); } catch (e) { return d; } };
  function staffForm(s) {
    const u = me(), isNew = !s; s = s || {};
    const g = groupsOf(s), dept = g[0] || "SITE", also = g.slice(1), admin = isSysAdmin(u) || hasTag(u, "MD");
    const fields = [
      { name: "name", label: "Full name", required: true, value: s.name || "", help: "Family name first, as on the ID card. Example: Sok Dara" },
      { name: "name_km", label: "Name in Khmer", value: s.name_km || "", help: "Shown when the app is in Khmer. Example: សុខ ដារា" },
      { name: "short_name", label: "Called (short name)", value: s.short_name || "", help: "How the team calls this person. Empty = the last part of the name." },
      { name: "title", label: "Job title", required: true, value: s.title || "", help: "Example: Site Engineer" },
      { name: "staff_no", label: "Staff ID number", value: isNew ? nextStaffNo() : (s.staff_no || ""), help: "Example: GID-041. Shown on the staff badge." },
      { name: "dept", label: "Department", type: "select", required: true, options: Object.keys(DEPT_NAME).map((k) => [k, DEPT_NAME[k]]), value: dept },
      { name: "phone", label: "Phone number", required: true, value: s.phone || "", help: "Example: 012 345 678" },
      { name: "telegram_user", label: "Telegram username", value: s.telegram_user || "", help: "Example: @sokdara (optional)" },
      { name: "email", label: "Email", value: s.email || "" },
      { name: "start_date", label: "Start date", type: "date", value: s.start_date || today() },
      { name: "desk", label: "Desk / work location", value: s.desk || DEPT_DESK[dept], help: "Where the team can find this person" },
      { name: "photo", label: "Profile photo", type: "evidence", value: s.photo ? JSON.stringify([{ type: "image", name: "photo.jpg", url: s.photo }]) : "", help: "Optional. Take a photo or choose one." }
    ];
    if (admin) fields.push({ name: "tags", label: "Special roles (system admin)", value: s.tags || "", help: "MD, HEAD, SITEMGR, QAQC, DOC, HR, PROC, FINMGR, SYSADMIN, BACKUPADMIN, GOLD (gold GID badge)" });
    const alsoHtml = `<fieldset class="pickset"><legend>Also works in (optional)</legend><div class="pickgrid alsogrid">${Object.keys(DEPT_NAME).map((k) => `<label class="pick"><input type="checkbox" name="also" value="${k}" ${also.includes(k) ? "checked" : ""}><span><b>${DEPT_NAME[k]}</b></span></label>`).join("")}</div></fieldset>`;
    const welcomeHtml = isNew ? `<label class="check wl-on"><input type="checkbox" id="wl-send" checked> <span>Send the welcome message to the whole team (in the app and on Telegram)</span></label><div class="wl-prev" id="wl-prev" aria-live="polite"></div>` : "";
    formModal(isNew ? "Add staff" : "Edit · " + s.name, fields, async (v) => {
      if (!canManageStaff(me())) throw new Error("Only HR, the MD or the System Admin can change staff details.");
      const f = document.getElementById("mform");
      const extra = [...f.querySelectorAll('input[name="also"]:checked')].map((x) => x.value).filter((k) => k !== v.dept);
      const ph = (v.photo || []).filter((x) => x.type !== "pdf");
      const photo = ph.length ? (await storeEvidence(ph.slice(0, 1), "staff-photo"))[0].url : (s.photo || "");
      const row = { name: v.name.trim(), name_km: String(v.name_km || "").trim(), short_name: v.short_name || "", title: v.title.trim(), groups: [v.dept].concat(extra).join(","), phone: v.phone, telegram_user: v.telegram_user || "", email: v.email || "",
        start_date: v.start_date || null, desk: v.desk || "", photo, staff_no: checkStaffNo(v.staff_no, s.id) };
      if (admin) row.tags = v.tags || ""; else if (isNew) row.tags = "";
      if (!isNew) { await patch("staff", s.id, row, "Staff details updated: " + row.name + " · " + row.title); return; }
      if (db.staff.some((x) => !x.left_on && x.name.toLowerCase() === row.name.toLowerCase())) throw new Error(row.name + " is already in the staff list.");
      const r = await Store.insert("staff", row);
      try { await Store.insert("audit_log", { at: nowIso(), actor_id: u.id, action: "Created", tbl: "staff", record_id: r.id, summary: "New staff: " + row.name + " · " + row.title }); } catch (e) { /* ignore */ }
      if (document.getElementById("wl-send") ? document.getElementById("wl-send").checked : true) {
        const w = welcomeText(Object.assign({}, row, { dept: v.dept }), u); let n = 0; const at = nowIso();
        const wkm = { title: "សូមស្វាគមន៍ " + row.name + " មកកាន់ GID", body: row.title + " · " + (DEPT_NAME[v.dept] ? KMW(DEPT_NAME[v.dept]) : "") };
        const saved = await insertNotes(staffNow().map((t) => Object.assign(noteRow(t.id, u.id, "welcome", r.id, { kind: "welcome", title: w.title, title_km: wkm.title, body_km: wkm.body }, at), { body: w.body, module: "people", read: t.id === u.id })));
        n = saved.length;
        toast("Added " + row.name + ". Welcome message sent to " + n + " people.");
      } else toast("Added " + row.name + ".");
    }, isNew ? "Add staff" : "Save", { extraHtml: alsoHtml + welcomeHtml, onReady: (m) => {
      const f = m.querySelector("#mform"), dsel = f.querySelector('[name="dept"]'), desk = f.querySelector('[name="desk"]');
      let deskTouched = !isNew && !!s.desk; desk.addEventListener("input", () => { deskTouched = true; });
      const prev = () => {
        const box = m.querySelector("#wl-prev"); if (!box) return;
        const vals = Object.fromEntries(new FormData(f).entries());
        const w = welcomeText({ name: vals.name || "[New Hire's Name]", short_name: vals.short_name, title: vals.title || "[Job Title]", dept: vals.dept, phone: vals.phone, telegram_user: vals.telegram_user, start_date: vals.start_date, desk: vals.desk }, me());
        box.innerHTML = `<small class="muted">Preview of the message</small><b>${esc(w.title)}</b><p>${esc(w.body).replace(/\n/g, "<br>")}</p>`;
      };
      dsel.addEventListener("change", () => { if (!deskTouched) desk.value = DEPT_DESK[dsel.value] || ""; prev(); });
      f.addEventListener("input", prev); prev();
    } });
  }
  function removeStaff(s) {
    formModal("Remove · " + s.name, [
      { name: "left_on", label: "Last working day", type: "date", value: today(), required: true },
      { name: "note", label: "Note (optional)", type: "textarea" }
    ], async (v) => {
      if (s.id === me().id) throw new Error("You cannot remove yourself.");
      await patch("staff", s.id, { left_on: v.left_on, telegram_chat_id: "" }, "Staff removed: " + s.name + " (last day " + v.left_on + ")" + (v.note ? " · " + v.note : ""));
      db.project_members.filter((m) => m.staff_id === s.id).forEach((m) => { Store.remove ? Store.remove("project_members", m.id).catch(() => {}) : 0; });
      toast(s.name + " removed. Their past records stay in the history.");
    }, "Remove staff");
  }
  async function restoreStaff(s) { await patch("staff", s.id, { left_on: null }, "Staff restored: " + s.name); closeModal(); render(); toast(s.name + " is back in the staff list."); }

  // ---------- (v22) staff profile: two hanging badges (front and back) that drop in from the top of the screen ----------
  // Shows exactly what the old profile window showed (same permission checks). Back button, Escape and the phone's Back close it.
  const staffNo = (s) => { if (String(s.staff_no || "").trim()) return String(s.staff_no).trim(); const id = String(s.id || ""); return (/^s\d+$/i.test(id) ? id : id.slice(0, 8)).toUpperCase(); };
  // (v23) Staff ID number: HR, the MD and the System Admin set it; two active staff never share one
  const nextStaffNo = () => "GID-" + String(Math.max(0, ...db.staff.map((x) => parseInt(String(x.staff_no || "").replace(/\D/g, ""), 10) || 0)) + 1).padStart(3, "0");
  function checkStaffNo(no, selfId) {
    no = String(no || "").trim().toUpperCase();
    const other = no && db.staff.find((x) => !x.left_on && x.id !== selfId && String(x.staff_no || "").trim().toUpperCase() === no);
    if (other) throw new Error("Staff ID number " + no + " is already used by " + other.name + ". Choose another number.");
    return no;
  }
  function editStaffNo(s) {
    formModal("Staff ID number · " + s.name, [{ name: "staff_no", label: "Staff ID number", value: s.staff_no || "", help: "Example: GID-041. Shown on the staff badge." }], async (v) => {
      if (!canManageStaff(me())) throw new Error("Only HR, the MD or the System Admin can change the Staff ID number.");
      const no = checkStaffNo(v.staff_no, s.id);
      await patch("staff", s.id, { staff_no: no }, "Staff ID number of " + s.name + ": " + (no || "removed"));
      toast("Staff ID number saved");
    }, "Save");
  }
  const STRAP_TXT = Array(14).fill("GREEN IN DESIGN").join(" · ");
  const BADGE_CLIP = `<svg class="bdg-clip" viewBox="0 0 48 92" aria-hidden="true"><defs>
      <linearGradient id="bdgm" x1="0" x2="1"><stop offset="0" stop-color="#8d9a92"/><stop offset=".35" stop-color="#f4f7f5"/><stop offset=".6" stop-color="#b9c4bd"/><stop offset="1" stop-color="#6d7a72"/></linearGradient>
      <linearGradient id="bdgs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e8540"/><stop offset="1" stop-color="#1f5f30"/></linearGradient></defs>
    <path d="M9 0h30v12q0 7-7 9H16q-7-2-7-9z" fill="url(#bdgs)"/>
    <ellipse cx="24" cy="24" rx="11" ry="8" fill="none" stroke="url(#bdgm)" stroke-width="3.4"/>
    <rect x="19" y="30" width="10" height="13" rx="3" fill="url(#bdgm)"/>
    <rect x="21.5" y="43" width="5" height="5" fill="url(#bdgm)"/>
    <path d="M24 47c-7 0-10 5-10 11v14c0 9 4 15 10 15s10-6 10-15v-6" fill="none" stroke="url(#bdgm)" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M34 66l-4-8" stroke="url(#bdgm)" stroke-width="3" stroke-linecap="round"/></svg>`;
  let badgeFocus = null;
  function badgeSide(cls, inner, label) {
    return `<div class="bdg-hang ${cls}"><div class="bdg-strap" aria-hidden="true"><span>${STRAP_TXT}</span></div>${BADGE_CLIP}
      <article class="bdg-card" aria-label="${esc(label)}"><i class="bdg-slot" aria-hidden="true"></i>${inner}</article></div>`;
  }
  function openPerson(s) {
    const u = me(); const full = seesAll(u, "people") || s.id === u.id;
    const projects = db.projects.filter((p) => p.pm_id === s.id || db.project_members.some((m) => m.project_id === p.id && m.staff_id === s.id)).map((p) => p.code).join(", ");
    const lates = db.daily_reports.filter((d) => d.author_id === s.id && d.late);
    const tel = String(s.phone || "").replace(/[^\d+]/g, ""), tg = String(s.telegram_user || "").replace(/^@/, "");
    const depts = groupsOf(s).map((g) => DEPT_NAME[g] || GROUPS[g]).filter(Boolean);
    // the same buttons (and the same rules) as before; a button that opens a window first puts the badges away
    const off = (f) => () => { closeBadges(true); f(); };
    const actions = canManageStaff(u) ? (s.left_on ? btn("Restore", off(() => restoreStaff(s)), "primary") : btn("Remove", off(() => removeStaff(s)), "danger") + btn("Edit", off(() => staffForm(s)), "primary"))
      : s.id === u.id ? btn("Edit my phone and Telegram", off(() => formModal("My contact details", [{ name: "phone", label: "Phone number", value: s.phone || "", required: true }, { name: "telegram_user", label: "Telegram username", value: s.telegram_user || "" }], async (v) => { await patch("staff", s.id, v, "Contact details updated: " + s.name); })), "primary") : "";
    const row = (k, v) => v === null ? "" : `<div class="bdg-row"><dt>${esc(k)}</dt><dd>${v === "" || v == null ? "—" : v}</dd></div>`;
    const front = `<div class="bdg-mark" aria-hidden="true"><img src="img/logo-mark.png" alt=""></div>
      <div class="bdg-top"><span class="bdg-co">GREEN IN DESIGN</span>${s.left_on ? `<span class="bdg-left">Left on ${esc(fmtDate(s.left_on))}</span>` : `<span class="bdg-kind">Staff</span>`}</div>
      <div class="bdg-photo">${avatarM(s, "bdg-ph")}</div>
      <div class="bdg-who"><h2 class="bdg-name">${esc(s.name)}</h2>${s.short_name && s.short_name !== s.name ? `<p class="bdg-short">“${esc(s.short_name)}”</p>` : ""}${roleBadgePill(s)}</div>
      <hr><div class="bdg-pos"><small>Position</small><b>${esc(s.title)}</b></div><hr>
      <div class="bdg-foot"><span class="bdg-id"><small>Staff ID</small><b>${esc(staffNo(s))}</b>${canManageStaff(u) && !s.left_on ? `<button type="button" class="bdg-noedit" data-act="${act(off(() => editStaffNo(s)))}" aria-label="Change Staff ID number" title="Change Staff ID number">✎</button>` : ""}</span><span class="bdg-dept"><small>Department</small><b>${depts.map((d) => `<span>${esc(d)}</span>`).join("")}</b></span></div>`;
    const back = `<div class="bdg-brand"><img src="img/logo-mark.png" alt="GID"><span><b>Green In Design</b><small>Structure · Architecture · MEP · ELV</small></span></div>
      <dl class="bdg-info">${[
        row("Phone", s.phone ? `<a href="tel:${esc(tel)}">${esc(s.phone)}</a>` : '<span class="bdg-muted">Not set</span>'),
        tg ? row("Telegram", `<a href="https://t.me/${esc(tg)}" target="_blank" rel="noopener">@${esc(tg)}</a>`) : "",
        s.email ? row("Email", `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>`) : "",
        s.start_date ? row("Start date", fmtDate(s.start_date)) : "", s.desk ? row("Desk / location", esc(s.desk)) : "",
        s.left_on ? row("Left on", esc(fmtDate(s.left_on))) : "",
        row("Projects", esc(projects)),
        groupsOf(s).includes("SITE") ? row("Late morning reports", lates.length ? `<b class="late">${lates.length}</b> <small>(${lates.filter((d) => String(d.report_date).slice(0, 7) === today().slice(0, 7)).length} this month)</small>` : "0") : "",
        full ? row("Leave taken (approved days)", esc(leaveTaken(s.id))) : "", full ? row("System tags", esc(s.tags)) : "",
        full ? row("Telegram alerts", String(s.telegram_chat_id || "").trim() ? "Linked" : "Not linked") : ""].join("")}</dl>
      <div class="bdg-foot bdg-foot-b"><span>Structure</span><span>Architecture</span><span>MEP</span><span>ELV</span></div>`;
    const skc = s.left_on ? "" : streakCard(s);
    const old = document.querySelector("body > #badges, body > #badges-out"); if (old) old.remove();
    badgeFocus = document.activeElement;
    const w = document.createElement("div"); w.id = "badges"; w.className = "bdg-wrap prep";
    w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-label", "Staff badge · " + s.name);
    w.innerHTML = `<button type="button" class="bdg-back" data-act="${act(() => closeBadges())}" aria-label="Back">${svgI("back")}<span>Back</span></button>
      <div class="bdg-stage${skc ? " three" : ""}">${badgeSide("front", front, "Front of the badge")}${badgeSide("back", back, "Back of the badge")}${skc ? badgeSide("streak", skc, "Report streak") : ""}</div>
      <div class="bdg-dots" aria-hidden="true"><i class="on"></i><i></i>${skc ? "<i></i>" : ""}</div><p class="bdg-hint">${skc ? "Swipe to see the back and the report streak" : "Swipe to see the back of the badge"}</p>
      ${actions ? `<div class="bdg-actions">${actions}</div>` : ""}`;
    w.addEventListener("click", (e) => { if (e.target === w || e.target.classList.contains("bdg-stage")) closeBadges(); });
    document.body.appendChild(w);
    if (typeof translateNow === "function") translateNow(w);
    // the strap reaches from the top edge of the screen down to the clip; the swing turns around that top point
    const stage = w.querySelector(".bdg-stage"), dots = w.querySelectorAll(".bdg-dots i");
    w.querySelectorAll(".bdg-hang").forEach((h) => { h.style.setProperty("--sl", String(Math.max(40, Math.round(h.getBoundingClientRect().top)))); });
    stage.addEventListener("scroll", () => { const i = Math.min(dots.length - 1, Math.round(stage.scrollLeft / Math.max(1, stage.clientWidth))); dots.forEach((d, k) => d.classList.toggle("on", k === i)); }, { passive: true });
    w.classList.remove("prep"); w.classList.add("in");
    try { w.querySelector(".bdg-back").focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  // instant = true: remove at once (another window opens, the screen changes). Otherwise the badges are pulled up out of the screen.
  function closeBadges(instant) {
    const w = document.querySelector("body > #badges"); if (!w) return false;
    w.id = "badges-out"; syncLayers(); // no longer counts as an open layer (phone Back and the scroll lock see that at once)
    const done = () => { if (w.parentNode) w.remove(); };
    const f = badgeFocus; badgeFocus = null;
    if (instant) done();
    else {
      const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      w.classList.remove("in"); w.classList.add("out"); setTimeout(done, reduce ? 220 : 520);
    }
    if (f && f.isConnected && f.focus) try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    return true;
  }
  // The badges sit above the page; a window opened later sits above the badges. True when the badges are the top layer.
  const badgesOnTop = () => { const b = document.querySelector("body > #badges"), m = $("#modal"); return !!b && !(m && (b.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING)); };
  // ================= organization charts (same look as the GID company org chart) =================
  // Departments in the order of the company chart: Administration, Finance, Quantity Surveyor, Engineering & Technical, Architect, Project
  const ORG_DEPTS = [["ADMIN", "Administration"], ["FIN", "Finance"], ["QS", "Quantity Surveyor"], ["ENG", "Engineering & Technical"], ["DESIGN", "Architect"], ["PROJECT", "Project"]];
  const sidNo = (s) => Number(String(s.id).replace(/\D/g, "")) || 999;
  // Seniority inside a department: managers and directors, then senior staff, then staff, then interns
  const orgTier = (s) => /\bMD\b/.test(s.tags || "") ? 0 : /director|manager|head/i.test(s.title) ? 1 : /senior/i.test(s.title) ? 2 : /intern/i.test(s.title) ? 4 : 3;
  const orgSort = (a, b) => orgTier(a) - orgTier(b) || sidNo(a) - sidNo(b);
  function orgDeptOf(s) { const g = groupsOf(s); if (g.includes("EXEC")) return "EXEC"; if (g[0] === "PM" || g[0] === "SITE") return "PROJECT"; return g[0] || "ADMIN"; }
  // Rows inside a department: one row for each level, like the company chart
  function orgRows(list, dept) {
    if (dept === "PROJECT") {
      // like the company chart: the Senior Project Manager on top, then the Project Managers, then the site team in one row
      const pms = list.filter((s) => groupsOf(s)[0] === "PM").sort(orgSort), site = list.filter((s) => groupsOf(s)[0] !== "PM").sort(orgSort);
      const spm = pms.filter((s) => /senior/i.test(s.title)), opm = pms.filter((s) => !/senior/i.test(s.title));
      return [spm, opm, site].filter((r) => r.length);
    }
    const rows = {}; list.slice().sort(orgSort).forEach((s) => { const t = Math.max(1, orgTier(s)); (rows[t] = rows[t] || []).push(s); });
    return Object.keys(rows).sort().map((k) => rows[k]);
  }
  const ocNode = (s, cls) => `<button type="button" class="ocn${cls ? " " + cls : ""}" data-act="${act(() => openPerson(s))}">${avatarM(s, "ocp")}<b>${esc(s.name)}${roleBadge(s)}</b><i>${esc(s.title)}</i></button>`;
  // o = { levels: [[staff], [staff]] (top of the chart), branches: [{ label, rows: [[staff]], empty }] }
  function orgChartHtml(o) {
    const lv = (o.levels || []).filter((l) => l && l.length), land = o.grid === "land";
    if (land) return `<div class="oc-land" style="--occols:${Math.max(1, o.branches.length)}">${orgChartHtml(Object.assign({}, o, { grid: "landr" }))}</div>`;
    return `<div class="oc">${lv.map((l, i) => `${i ? '<div class="oc-v"></div>' : ""}${l.label ? `<span class="oc-l top">${esc(l.label)}</span>` : ""}<div class="oc-top">${l.map((s) => ocNode(s, i ? "" : "lead")).join("")}</div>`).join("")}
      ${o.branches.length ? `<div class="oc-v"></div><div class="oc-br${o.grid ? " " + o.grid : ""}${o.branches.length <= 2 ? " few" : ""}"${o.grid && o.grid !== "landr" ? "" : ` style="--occols:${o.branches.length}"`}>${o.branches.map((b, i, all) => `<section class="oc-d ${b.cls || ((i === 0 ? "rs " : "") + (i === all.length - 1 ? "re" : ""))}">${/trunk/.test(b.cls || "") ? '<i class="oc-trunk"></i>' : ""}<span class="oc-l">${esc(b.label)}</span>${b.rows.length ? b.rows.map((r) => `<div class="oc-r">${r.map((s) => ocNode(s)).join("")}</div>`).join("") : `<p class="muted small oc-none">${esc(b.empty || "Not assigned yet")}</p>`}</section>`).join("")}</div>` : ""}</div>`;
  }
  // A landscape project chart wider than the screen is shrunk to fit (like a landscape photo on a phone), never wrapped
  function fitOrgCharts() {
    document.querySelectorAll(".oc-land").forEach((w) => {
      if (w.closest(".oc-print")) return;
      const oc = w.firstElementChild; if (!oc) return;
      oc.style.zoom = ""; const need = oc.scrollWidth, have = w.clientWidth;
      if (need > have + 2 && have > 0) oc.style.zoom = String(Math.max(0.42, have / need));
    });
  }
  if (typeof MutationObserver !== "undefined") {
    let fitQ = 0; const q = () => { if (!fitQ) fitQ = requestAnimationFrame(() => { fitQ = 0; fitOrgCharts(); }); };
    new MutationObserver((ms) => { if (ms.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && (n.matches(".oc-land") || n.querySelector(".oc-land"))))) q(); }).observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener("resize", q);
  }
  function companyOrg(filter) {
    const list = staffNow().filter(filter || (() => true));
    const top = list.filter((s) => orgDeptOf(s) === "EXEC").sort(orgSort);
    // Same layout as the company chart: Administration and Finance; then QS, Engineering and Architect; then Project across the full width
    // Row 1: Administration, Finance, Quantity Surveyor, Engineering & Technical. Row 2: Architect and Project.
    const LAYOUT = { ADMIN: "c3 rs", FIN: "c3 trunk", QS: "c3", ENG: "c3 re", DESIGN: "c6 rs", PROJECT: "c6 re" };
    const branches = ORG_DEPTS.map(([k, label]) => { const inDept = list.filter((s) => orgDeptOf(s) === k); return { label, rows: orgRows(inDept, k), n: inDept.length, cls: LAYOUT[k] }; }).filter((b) => b.n);
    const full = branches.length === ORG_DEPTS.length;
    if (!full) branches.forEach((b, i, all) => { b.cls = (i === 0 ? "rs " : "") + (i === all.length - 1 ? "re" : ""); });
    return orgChartHtml({ levels: [top], branches, grid: full ? "co" : "" });
  }
  // A project's own org chart: Managing Director, the Project Manager, then the teams assigned to the project
  function projectOrgData(p) {
    const md = withTag("MD")[0], pm = byId("staff", p.pm_id);
    const mem = (g) => teamOf(p.id, g).map((m) => byId("staff", m.staff_id)).filter((x) => x && !x.left_on).filter((s, i, a) => a.indexOf(s) === i && s.id !== p.pm_id);
    const site = mem("SITE").sort(orgSort);
    const branches = [
      { label: "Site team", rows: [site.filter((s) => orgTier(s) <= 1), site.filter((s) => orgTier(s) === 2), site.filter((s) => orgTier(s) >= 3)].filter((r) => r.length), empty: "No site team assigned yet" },
      { label: "Quantity Surveyor", rows: orgRows(mem("QS"), "QS"), empty: "No QS assigned yet" },
      { label: "Architect", rows: orgRows(mem("DESIGN"), "DESIGN"), empty: "No designer assigned yet" }
    ];
    branches.push({ label: "Engineering & Technical", rows: orgRows(mem("ENG"), "ENG"), empty: "Not assigned" });
    // Only the teams this project really has; always laid out side by side (landscape)
    return { levels: [md ? [md] : [], pm ? Object.assign([pm], { label: "Project Manager" }) : []], branches: branches.filter((b) => b.rows.length), grid: "land" };
  }
  async function orgChartPdf(p, lang) {
    const km = lang === "km", data = projectOrgData(p), host = document.createElement("div");
    // notr: the screen translator must never touch the hidden print copy (the English chart stays English in a Khmer app)
    host.className = "oc-print notr" + (km ? " km" : "");
    host.innerHTML = `<div class="ocp-head">${pdfLogo()}<div class="ocp-title"><h1>${km ? kmTitle("តារាងរចនាសម្ព័ន្ធគម្រោង", lang) : "Project Organization Chart"}</h1><p><b>${esc(p.code)} · ${esc(p.name)}</b> · ${esc(p.client || "")} · ${esc(p.location || "")}</p></div></div>`
      + orgChartHtml(data).replace(/data-act="[^"]*"/g, "").replace(/ loading="lazy"/g, ' loading="eager"') + `<div class="ocp-foot"><span>${km ? "បង្កើតដោយប្រព័ន្ធគ្រប់គ្រង GID · " : "GID Management System · generated "}${esc(pdfGenerated(lang))}</span><span>${esc(p.code)}</span></div>`;
    if (km) host.querySelectorAll(".oc-l, .oc-none, .ocn i").forEach((el) => { el.textContent = kmText(el.textContent); });
    host.querySelectorAll(".oc-l.top").forEach((el) => el.remove());
    toast(km ? "កំពុងបង្កើត PDF…" : "Making the PDF…");
    document.body.appendChild(host);
    try {
      await Promise.all(PDF_LIBS.map(loadScript));
      pdfCss();
      await Promise.race([Promise.all(['400 13px "GID Khmer"', '700 13px "GID Khmer"'].map((f) => document.fonts.load(f, "កខគ"))).then(() => document.fonts.ready), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
      await resolveRefsIn(host); await pdfLocalizeImgs(host);
      // photos in the hidden copy must load now (lazy photos off screen never load), and never wait more than 8 seconds
      await Promise.race([Promise.all([...host.querySelectorAll("img")].map((im) => im.complete && im.naturalWidth ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))), new Promise((r) => setTimeout(r, 8000))]);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const canvas = await pdfCanvas(host, { scale: isIOS() ? 1.6 : 2, useCORS: true, backgroundColor: "#ffffff", logging: false });
      const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "landscape", compress: true });
      const w = 297, h = Math.min(210, (canvas.height / canvas.width) * w), iw = h < 210 ? w : (canvas.width / canvas.height) * 210;
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", (297 - iw) / 2, 0, iw, h);
      host.remove();
      pdfDeliver(pdf.output("blob"), p.code + "-OrgChart-" + (km ? "KH" : "EN") + ".pdf");
    } catch (err) { host.remove(); toast(err.message || String(err), true); }
  }
  function openProjectOrg(p) {
    openModal("Org chart · " + p.code, `<p class="muted small">${esc(p.name)} · made from the team assigned in Manage team. Tap a person to see details.</p>${orgChartHtml(projectOrgData(p))}
      <div class="form-actions">${canManageProject(me(), p.id) ? btn("Manage team", () => manageTeam(p)) : ""}${btn("PDF English", () => orgChartPdf(p, "en"), "primary")}${btn("PDF ខ្មែរ", () => orgChartPdf(p, "km"), "primary")}</div>`, (m) => m.querySelector(".modal").classList.add("wide"));
  }

  SCREENS.people = (u) => {
    const rows = staffNow().filter((s) => matchSearch(s, ["name", "title", "phone", "staff_no"]));
    if (state.tab.people === "accounts" && !canAccounts(u)) state.tab.people = "chart";
    const t = tabs("people", [["chart", "Org chart"], ["list", "List"]].concat(canAccounts(u) ? [["accounts", "Accounts"]] : []));
    let content;
    if (t.cur === "accounts") content = accountsTab(u);
    else if (t.cur === "chart") content = rows.length ? `<section class="card occard">${companyOrg((s) => rows.includes(s))}</section>` : '<div class="empty">No one matches.</div>';
    else {
      const top = rows.filter((s) => orgDeptOf(s) === "EXEC");
      const depts = [["EXEC", "Managing Director"]].concat(ORG_DEPTS).map(([k, label]) => { const list = (k === "EXEC" ? top : rows.filter((s) => orgDeptOf(s) === k)); const ordered = k === "EXEC" ? list : [].concat(...orgRows(list, k));
        return ordered.length ? `<section class="card"><h2>${esc(label)} <span class="count">${ordered.length}</span></h2><ul class="people">${ordered.map((s) => `<li data-act="${act(() => openPerson(s))}">${avatar(s)}<b>${esc(s.name)}</b><small>${esc(s.title)}${groupsOf(s).length > 1 ? " · also " + esc(groupsOf(s).slice(1).map((x) => GROUPS[x]).join(", ")) : ""}</small></li>`).join("")}</ul></section>` : ""; }).join("");
      content = `<div class="grid2">${depts}</div>`;
    }
    const former = db.staff.filter((s) => s.left_on && matchSearch(s, ["name", "title", "phone", "staff_no"]));
    if (t.cur === "list" && former.length && canManageStaff(u)) content += `<section class="card"><h2>Former staff <span class="count">${former.length}</span></h2><ul class="people">${former.map((s) => `<li data-act="${act(() => openPerson(s))}">${avatar(s)}<b>${esc(s.name)}</b><small>${esc(s.title)} · left ${esc(fmtDate(s.left_on))}</small></li>`).join("")}</ul></section>`;
    return `<h1>People</h1><p class="muted">${staffNow().length} staff. HR owner: ${esc(withTag("HR").map((s) => s.name).join(", "))}.</p>${t.html}${toolbar(u, { project: false, buttons: canManageStaff(u) && t.cur !== "accounts" ? btn("Add staff", () => staffForm(null), "primary") : "" })}${content}`;
  };

  // ---------- DASHBOARD ----------
  const SVGI = {
    back: '<path d="M15 18l-6-6 6-6"/>',
    schedule: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 14h2M14 14h2M8 17h2"/>',
    vo: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 11v6M9 14h6"/>',
    subs: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3 3 0 0 1 0 6M18 14.5c1.8.9 3 2.9 3 5.5"/>',
    handover: '<path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1z"/><path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><path d="m9 14 2 2 4-4"/>',
    svr: '<path d="M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10z"/><path d="M9.5 10.5l1.8 1.8 3.4-3.6"/>',
    dashboard: '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-4H4zM14 4v4h6V4z"/>',
    help: '<circle cx="12" cy="12" r="9.5"/><path d="M10 8.5v7l6-3.5z"/>',
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
    requests: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
    projects: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    daily: '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 2v4M16 2v4M4 10h16"/>',
    docs: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    cost: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    procurement: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h11.5l2-8H6.5"/>',
    stock: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
    finance: '<rect x="2.5" y="6" width="19" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/>',
    qaqc: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    safety: '<path d="M4 15a8 8 0 0 1 16 0v2H4z"/><path d="M12 7V4M9 15v2M15 15v2"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.8 2.7 2.5 3 5.2"/>',
    admin: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    money: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2-1.4 0-2.6-.6-3-1.6M12 6v2M12 16v2"/>',
    megaphone: '<path d="M3 10v4a1 1 0 0 0 1 1h3l6 4V5L7 9H4a1 1 0 0 0-1 1z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',
    map: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    telegram: '<path d="M21.5 4.5 2.8 11.7c-.9.4-.9 1.6.1 1.9l4.6 1.4 1.8 5.4c.3.8 1.3 1 1.9.4l2.6-2.5 4.7 3.5c.7.5 1.7.1 1.9-.7l3-14.6c.2-1-.8-1.8-1.9-1.4z"/><path d="m8 15 10-8"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    "Cable and wire": '<path d="M7 3v5a5 5 0 0 0 10 0V3M5 3h4M15 3h4M12 13v8"/>',
    "Pipes and fittings": '<path d="M4 9h10a3 3 0 0 1 3 3v8M4 5v8M20 20h-6"/>',
    "Drywall and ceiling": '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 10h18M3 15h18M9 5v5M15 10v5M9 15v4"/>',
    "Lighting and devices": '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
    "Paint and finishes": '<path d="M18 3l3 3-9 9-3-3z"/><path d="M9 12c-3 0-5 2-5 5 0 1-1 2-2 2 2 2 7 2 9-1 1-1.5 1-3.5-2-6z"/>',
    "Fire and ELV": '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/>'
  };
  const svgI = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVGI[k] || SVGI.stock}</svg>`;
  const SERIES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];
  const CHARTS = {};
  const AFTER = [];

  function donut(id, items, fmt, centerLabel, centerSub, onSelect) {
    const total = sum(items, (i) => i.value);
    const r = 70, C = 2 * Math.PI * r, live = items.filter((i) => i.value > 0).length, gap = live > 1 ? 3 : 0;
    let off = 0;
    CHARTS[id] = { items, fmt, total, centerLabel, centerSub, onSelect, active: null };
    const slices = items.map((it, i) => {
      if (!(it.value > 0)) return "";
      const len = (it.value / (total || 1)) * C;
      const s = `<circle class="sl" data-i="${i}" data-act="${act(() => selectDonut(id, i))}" cx="95" cy="95" r="${r}" fill="none" stroke="${it.color}" stroke-width="24" stroke-dasharray="${Math.max(0.1, len - gap)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 95 95)"><title>${esc(it.label)}: ${esc(fmt(it.value))}</title></circle>`;
      off += len; return s;
    }).join("");
    return `<div class="donut-wrap" id="${id}"><div class="donut"><svg viewBox="0 0 190 190" role="img" aria-label="${esc(centerLabel)}">${total ? slices : `<circle cx="95" cy="95" r="${r}" fill="none" stroke="var(--line)" stroke-width="24"/>`}</svg>
      <div class="donut-c"><small data-c="label">${esc(centerLabel)}</small><b data-c="value">${esc(fmt(total))}</b><span data-c="sub">${esc(centerSub)}</span></div></div>
      <div class="legend">${items.map((it, i) => `<button class="lg" data-i="${i}" data-act="${act(() => selectDonut(id, i))}"><i style="background:${it.color}"></i><span>${esc(it.label)}</span><b>${esc(fmt(it.value))} · ${pct(it.value, total)}%</b></button>`).join("")}</div></div>`;
  }
  function selectDonut(id, i) {
    const C = CHARTS[id], root = document.getElementById(id); if (!C || !root) return;
    C.active = C.active === i ? null : i;
    const on = C.active;
    root.querySelector(".donut").classList.toggle("has-on", on != null);
    root.querySelectorAll("[data-i]").forEach((el) => el.classList.toggle("on", on != null && Number(el.dataset.i) === on));
    const it = on != null ? C.items[on] : null;
    root.querySelector('[data-c="label"]').textContent = it ? it.label : C.centerLabel;
    root.querySelector('[data-c="value"]').textContent = C.fmt(it ? it.value : C.total);
    root.querySelector('[data-c="sub"]').textContent = it ? pct(it.value, C.total) + "% of total" : C.centerSub;
    if (C.onSelect) C.onSelect(on);
  }

  // Line chart with crosshair; drawn after the page is in the DOM, at real pixel size
  let lineRO = null;
  // ================= v62 receivable and payable (asked by Jack) =================
  // Receivable = client invoices not paid (made from approved IPCs). Payable = the app's own bills not paid + the rows Finance types
  // in the "GID Payables" Google Sheet (read through the gid-files helper; a row with the same bill no. as an app bill replaces it).
  const isFinanceMgr = (u) => !!u && (groupsOf(u).includes("FIN") || hasTag(u, "MD") || isSysAdmin(u));
  const AP = { rows: null, sheet: null, readAt: "", canMake: false, err: "", busy: false, asked: false };
  function demoApRows() {
    const ps = db.projects.filter((p) => p.status === "Active").slice(0, 3), c = (i) => (ps[i % Math.max(1, ps.length)] || {}).code || "";
    if (Array.isArray(window.GID_TEST_AP)) return window.GID_TEST_AP.map(([party, project, no, d, due, amount, paid], i) => ({ line: i + 2, party, project, no, date: isoAdd(today(), d), due: isoAdd(today(), due), amount, paid, note: "" }));
    return [["Angkor Steel Co.", c(0), "AS-2291", -48, -18, 18400, 10000], ["KH Electric (subcontractor)", c(1), "PC-04", -7, 3, 12600, 2700], ["Golden Tile Supply", c(0), "GT-118", -6, 25, 6250, 6250],
      ["Mekong Concrete", c(2), "MC-77", 0, 30, 24000, 0], ["Phnom Penh Paint", c(1), "PP-310", -75, -45, 5450, 0], ["Sun Glass & Aluminium", c(0), "SG-52", -40, -2, 9800, 4000]]
      .map(([party, project, no, d, due, amount, paid], i) => ({ line: i + 2, party, project, no, date: isoAdd(today(), d), due: isoAdd(today(), due), amount, paid, note: "" }));
  }
  async function apLoad(fresh) {
    if (AP.busy) return; AP.busy = true; AP.asked = true;
    try {
      if (Store.mode === "local") { AP.rows = demoApRows(); AP.sheet = { demo: true }; AP.readAt = new Date().toISOString(); AP.canMake = false; AP.err = ""; }
      else { const j = await filesCall("/payables/rows", { headers: { "content-type": "application/json" }, body: JSON.stringify({ fresh: !!fresh }) });
        AP.rows = j.rows || []; AP.sheet = j.sheet; AP.readAt = j.readAt || ""; AP.canMake = !!j.canMake; AP.err = ""; }
    } catch (e) { AP.err = (e && e.message) || String(e); AP.rows = AP.rows || []; }
    AP.busy = false; if ((location.hash || "#dashboard").startsWith("#dashboard")) renderKeep();
  }
  const apAge = (due) => { if (!due || due >= today()) return 0; const d = Math.round((dOf(today()) - dOf(due)) / 864e5); return d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4; };
  const AGE_CATS = ["Not due yet", "1–30 days late", "31–60 days late", "61–90 days late", "Over 90 days late"];
  function arapData(u, pids, only) {
    const scoped = !!projectScope(u), inP = (pid) => only ? pid === only : !pid ? !scoped : pids.has(pid);
    const ar = db.invoices.filter((i) => i.direction === "Receivable" && i.status !== "Paid" && inP(i.project_id))
      .map((i) => ({ kind: "ar", party: i.party, no: i.inv_no, pid: i.project_id, date: i.created_at ? dateInPP(i.created_at) : "", due: i.due_date, amount: Number(i.amount) || 0, paid: 0, go: () => openInvoice ? openInvoice(i) : go("finance") }));
    const sheet = (AP.rows || []).map((r) => { const p = r.project ? db.projects.find((x) => String(x.code || "").toLowerCase() === r.project.toLowerCase()) : null;
      return { kind: "ap", src: "sheet", party: r.party, no: r.no, pid: p ? p.id : "", pname: p ? "" : r.project, date: r.date, due: r.due, amount: r.amount, paid: r.paid, line: r.line, note: r.note }; })
      .filter((x) => x.pid ? inP(x.pid) : !scoped);
    const nos = new Set(sheet.map((x) => String(x.no || "").toLowerCase()).filter(Boolean));
    const app = db.invoices.filter((i) => i.direction === "Payable" && i.status !== "Paid" && inP(i.project_id) && !nos.has(String(i.inv_no || "").toLowerCase()))
      .map((i) => ({ kind: "ap", src: "app", party: i.party, no: i.inv_no, pid: i.project_id, date: i.created_at ? dateInPP(i.created_at) : "", due: i.due_date, amount: Number(i.amount) || 0, paid: 0, go: () => openInvoice ? openInvoice(i) : go("finance") }));
    const ap = sheet.concat(app).map((x) => Object.assign(x, { bal: Math.max(0, x.amount - x.paid) })).filter((x) => x.bal > 0);
    ar.forEach((x) => { x.bal = x.amount; });
    return { ar, ap, apAll: sheet.concat(app) };
  }
  function arapBox(u, pids) {
    if (!AP.asked) setTimeout(() => apLoad(false), 0);
    // v63 (asked by Jack): one project at a time, picked like the S-curve; "All projects" adds everything you may see
    const plist = db.projects.filter((p) => pids.has(p.id) && p.status !== "Removed").sort((a, b) => (a.status === "Active" ? 0 : 1) - (b.status === "Active" ? 0 : 1) || String(a.code).localeCompare(String(b.code)));
    const only = state.tab.arapP === "all" ? "" : plist.some((p) => p.id === state.tab.arapP) ? state.tab.arapP : (plist[0] || {}).id || "";
    const psel = `<select class="sc-p" aria-label="Project" data-change-tab="arapP">${plist.map((x) => `<option value="${esc(x.id)}" ${x.id === only ? "selected" : ""}>${esc(projLabel(x.id))}</option>`).join("")}<option value="all" ${!only ? "selected" : ""}>All projects</option></select>`;
    const D = arapData(u, pids, only), v = state.tab.arap || "age", wk = isoAdd(today(), 7);
    const arT = sum(D.ar, (x) => x.bal), apT = sum(D.ap, (x) => x.bal), arOver = sum(D.ar.filter((x) => apAge(x.due) > 0), (x) => x.bal);
    const apWeek = sum(D.ap.filter((x) => x.due && x.due <= wk), (x) => x.bal), net = arT - apT;
    const seg = (k, l) => `<button class="${v === k ? "on" : ""}" data-act="${act(() => { state.tab.arap = k; render(); })}">${esc(l)}</button>`;
    const fm = isFinanceMgr(u), sh = AP.sheet;
    const tools = sh && sh.demo ? `<span class="muted small">Demo: sample sheet rows</span>`
      : sh && sh.url ? `${fm ? `<a class="btn small" href="${esc(sh.url)}" target="_blank" rel="noopener">Open payables sheet</a>` : ""}<button class="btn small" data-act="${act(() => apLoad(true))}">${AP.busy ? "Reading…" : "Refresh"}</button>`
      : AP.canMake ? `<button class="btn small primary" data-act="${act(apMakeSheet)}">Make the payables Google Sheet</button>` : "";
    const kp = (label, val, sub, cls) => `<div class="apk ${cls}"><small>${esc(label)}</small><b>${val < 0 ? "−" + money(-val) : money(val)}</b><span>${sub}</span></div>`;
    AFTER.push(() => {
      const el = $("#arapfig"); if (!el) return;
      if (v === "age") {
        const bk = (list) => AGE_CATS.map((_, i) => sum(list.filter((x) => apAge(x.due) === i), (x) => x.bal));
        barChart(el, AGE_CATS, [{ name: "Clients owe us", color: "var(--s2)", values: bk(D.ar) }, { name: "We owe", color: "#e0a100", values: bk(D.ap) }], money,
          (ci, si) => apList(si === 0 ? "Clients owe us · " + AGE_CATS[ci] : "We owe · " + AGE_CATS[ci], (si === 0 ? D.ar : D.ap).filter((x) => apAge(x.due) === ci)));
      } else {
        const ks = Array.from({ length: 6 }, (_, i) => isoAddMonths(today().slice(0, 7) + "-01", i - 5).slice(0, 7));
        const per = (list) => ks.map((k) => sum(list.filter((x) => String(x.date || "").slice(0, 7) === k), (x) => x.amount));
        const arAll = db.invoices.filter((i) => i.direction === "Receivable" && (only ? i.project_id === only : !projectScope(u) || pids.has(i.project_id))).map((i) => ({ date: i.created_at ? dateInPP(i.created_at) : i.due_date, amount: Number(i.amount) || 0 }));
        lineChart(el, ks.map(monthLabel), [{ name: "Billed to clients", color: "var(--s2)", values: per(arAll) }, { name: "Bills received", color: "#e0a100", values: per(D.apAll) }], money);
      }
    });
    return `<section class="card c8 arap"><div class="card-head"><h2>Receivable and payable</h2><div class="arap-h">${psel}<div class="seg">${seg("age", "By age")}${seg("month", "Monthly")}</div></div></div>
      <div class="apks">${kp("Clients owe us", arT, arOver ? `<span class="dn">${money(arOver)} overdue</span>` : "none overdue", "ar")}${kp("We owe", apT, apWeek ? `<span class="wn">${money(apWeek)} due within 7 days</span>` : "nothing due this week", "ap")}${kp("Net", net, net >= 0 ? "receivable − payable" : '<span class="dn">we owe more</span>', net >= 0 ? "ok" : "bad")}</div>
      <div class="legend-row"><span><i style="background:var(--s2)"></i>${v === "age" ? "Clients owe us" : "Billed to clients"}</span><span><i style="background:#e0a100"></i>${v === "age" ? "We owe" : "Bills received"}</span><span class="aptools">${tools}</span></div>
      <div class="fig" id="arapfig"><svg role="img" aria-label="Receivable and payable"></svg><div class="tip"></div></div>
      ${AP.err ? `<p class="muted small">Payables sheet: ${esc(AP.err)}</p>` : AP.readAt && sh && !sh.demo ? `<p class="muted small">Payables sheet read ${esc(new Date(AP.readAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }))}${v === "age" ? " · tap a bar to see the bills" : ""}</p>` : v === "age" ? '<p class="muted small">Tap a bar to see the bills.</p>' : ""}</section>`;
  }
  function apList(title, list) {
    const rows = list.slice().sort((a, b) => String(a.due || "").localeCompare(String(b.due || "")));
    openModal(title, `<div class="tscroll"><table class="list"><thead><tr><th>Paid to / client</th><th>Bill no.</th><th>Project</th><th>Due</th><th class="num">Amount</th><th class="num">Balance</th><th>From</th></tr></thead><tbody>
      ${rows.map((x) => `<tr ${x.go ? `data-act="${act(() => { closeModal(); x.go(); })}"` : ""}><td><b>${esc(x.party || "")}</b></td><td>${esc(x.no || "")}</td><td>${esc(x.pid ? projLabel(x.pid) : x.pname || "")}</td><td>${x.due ? fmtDate(x.due) : "—"}</td><td class="num">${money(x.amount)}</td><td class="num"><b>${money(x.bal)}</b></td><td>${x.kind === "ar" ? "Client invoice" : x.src === "sheet" ? "Sheet row " + x.line : "App bill"}</td></tr>`).join("") || '<tr><td colspan="7">Nothing here.</td></tr>'}</tbody></table></div>
      <div class="form-actions"><button class="btn" data-act="${act(closeModal)}">Close</button></div>`, (m) => { const mw = m.querySelector(".modal") || m; mw.classList.add("modal-wide"); });
  }
  async function apMakeSheet() {
    try { toast("Making the Google Sheet…"); const j = await filesCall("/payables/create"); toast(j.shared ? "Sheet made and shared with " + j.shared + " Finance staff" : "Sheet made"); await apLoad(true); if (j.url) window.open(j.url, "_blank", "noopener"); }
    catch (e) { toast(e.message || String(e), true); }
  }
  // bars side by side per group; onPick(groupIndex, seriesIndex) when a bar is tapped
  function barChart(el, labels, series, fmt, onPick) {
    const svg = el.querySelector("svg"), tip = el.querySelector(".tip");
    const draw = () => {
      const W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return;
      const pad = { l: 52, r: 8, t: 22, b: 30 }, iw = W - pad.l - pad.r, ih = H - pad.t - pad.b, small = W < 480;
      const top = Math.max(1000, ...series.flatMap((s) => s.values)), mag = Math.pow(10, Math.floor(Math.log10(top)));
      const step = [0.2, 0.25, 0.5, 1, 2].map((f) => f * mag).find((st) => top / st <= 5) || mag, max = Math.ceil(top / step) * step;
      const Y = (v) => pad.t + ih - (v / max) * ih, gw = iw / labels.length, bw = Math.min(34, (gw - 14) / series.length - 4);
      const k = (v) => (v >= 1000 ? "$" + +(v / 1000).toFixed(2) + "k" : "$" + +v.toFixed(2)), kk = (v) => money(v);
      const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
      svg.innerHTML = ticks.map((t) => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${pad.l - 8}" y="${Y(t) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${k(t)}</text>`).join("")
        + labels.map((l, i) => { const cx = pad.l + gw * i + gw / 2, x0 = cx - (series.length * (bw + 4) - 4) / 2;
          return series.map((s, j) => { const v = s.values[i] || 0, x = x0 + j * (bw + 4), h = Math.max(v ? 2 : 0, ih - (Y(v) - pad.t));
            return `<g class="bk" data-i="${i}" data-j="${j}" style="cursor:pointer"><rect x="${x}" y="${pad.t}" width="${bw}" height="${ih}" fill="transparent"/><rect x="${x}" y="${pad.t + ih - h}" width="${bw}" height="${h}" rx="4" fill="${s.color}"/>${v && !small ? `<text x="${x + bw / 2}" y="${pad.t + ih - h - 6}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--ink)">${kk(v)}</text>` : ""}</g>`; }).join("")
            + `<text x="${cx}" y="${H - 9}" text-anchor="middle" font-size="${small ? 9.5 : 11.5}" fill="var(--muted)">${esc(small ? l.replace(" days late", "d").replace("Not due yet", "Not due").replace("Over 90d", "90+d") : l)}</text>`; }).join("");
      svg.querySelectorAll(".bk").forEach((g) => {
        const i = +g.dataset.i, j = +g.dataset.j;
        g.addEventListener("pointerenter", () => { tip.innerHTML = `<b>${esc(labels[i])}</b><span><span><i style="background:${series[j].color}"></i>${esc(series[j].name)}</span>${esc(fmt(series[j].values[i] || 0))}</span>`;
          const r = g.getBBox(); let left = r.x + r.width + 8; if (left + tip.offsetWidth > W) left = r.x - tip.offsetWidth - 8; tip.style.left = Math.max(0, left) + "px"; tip.style.top = Math.max(0, pad.t) + "px"; tip.style.opacity = 1; });
        g.addEventListener("pointerleave", () => { tip.style.opacity = 0; });
        if (onPick) g.addEventListener("click", () => onPick(i, j));
      });
    };
    draw(); if (window.ResizeObserver) { const ro = new ResizeObserver(() => draw()); ro.observe(svg); }
  }
  // ================= v62 S-curve: planned vs actual progress (asked by Jack) =================
  // Planned: each work package's planned start/finish and weight (Update progress → Planned dates); without them, a standard
  // S-curve over the project's start and finish dates. Actual: the progress saved in each weekly client report, and today's progress.
  function scurveData(p, asOf, actAsOf) {
    const sc = (p.scopes || []).filter((x) => Number(x.weight) > 0), s0 = p.start_date, e0 = p.end_date;
    if (!s0 || !e0 || dayIdx(e0) <= dayIdx(s0)) return null;
    const hasPlan = sc.length && sc.every((x) => x.plan_start && x.plan_end);
    const start = weekMon(hasPlan ? sc.map((x) => x.plan_start).concat([s0]).sort()[0] : s0), end = hasPlan ? sc.map((x) => x.plan_end).concat([e0]).sort().slice(-1)[0] : e0;
    const weeks = []; for (let d = start, i = 1; d <= end && i <= 260; d = isoAdd(d, 7), i++) weeks.push({ n: i, mon: d, sat: isoAdd(d, 5) });
    if (!weeks.length) return null;
    const std = (iso) => { const t = Math.max(0, Math.min(1, (dayIdx(iso) - dayIdx(s0)) / (dayIdx(e0) - dayIdx(s0)))); return Math.round(100 * t * t * (3 - 2 * t)); };
    weeks.forEach((w) => { w.plan = hasPlan ? plannedProject(sc, w.sat) : std(w.sat); });
    const t = asOf || today();
    const reps = liveWeekly().filter((w) => w.project_id === p.id && w.actual != null && w.actual !== "" && w.week_start <= t);
    weeks.forEach((w) => { const r = reps.find((x) => x.week_start === w.mon); if (r) w.act = Number(r.actual) || 0; });
    const cur = weeks.findIndex((w) => w.mon <= t && t <= isoAdd(w.mon, 6));
    const nowAct = actAsOf != null ? Number(actAsOf) || 0 : overallProgress(p.scopes || []);
    if (cur >= 0) weeks[cur].act = nowAct; else if (t > end) weeks[weeks.length - 1].act = nowAct;
    // a line from 0 at the first week to every known point
    if (weeks[0].act == null) weeks[0].act = 0;
    const planNow = hasPlan ? plannedProject(sc, t) : std(t);
    let behindWeeks = null;
    if (planNow != null && nowAct < planNow) { const at = weeks.findIndex((w) => w.plan != null && w.plan >= nowAct); if (at >= 0 && cur >= 0) behindWeeks = Math.max(0, cur - at); }
    return { weeks, hasPlan, cur, nowAct, planNow, behindWeeks, end };
  }
  function scurveBox(u, projs) {
    const list = projs.filter((p) => ["Active", "On hold"].includes(p.status) && p.start_date && p.end_date);
    if (!list.length) return "";
    const pid = list.some((p) => p.id === state.tab.scurveP) ? state.tab.scurveP : list[0].id, p = byId("projects", pid), S = scurveData(p);
    const sel = `<select class="sc-p" aria-label="Project" data-change-tab="scurveP">${list.map((x) => `<option value="${esc(x.id)}" ${x.id === pid ? "selected" : ""}>${esc(projLabel(x.id))}</option>`).join("")}</select>`;
    if (!S) return `<section class="card c12 scurve"><div class="card-head"><h2>S-curve</h2>${sel}</div><p class="muted">Set the project's start and finish dates to see the S-curve.</p></section>`;
    const v = S.planNow == null ? null : S.nowAct - S.planNow, wkNow = S.cur >= 0 ? S.cur + 1 : null;
    const kp = (l, val, sub, cls) => `<div class="apk ${cls || ""}"><small>${esc(l)}</small><b>${val}</b><span>${sub || "&nbsp;"}</span></div>`;
    AFTER.push(() => { const el = $("#scfig"); if (el) scurveChart(el, S); });
    return `<section class="card c12 scurve"><div class="card-head"><h2>S-curve · planned vs actual</h2>${sel}</div>
      <div class="apks sc4">${kp("Planned to date", S.planNow == null ? "—" : S.planNow + "%")}${kp("Actual to date", S.nowAct + "%", "", "ok")}
        ${kp("Variance", v == null ? "—" : (v >= 0 ? "+" : "−") + Math.abs(v) + "%", v == null ? "" : v >= 0 ? "on or ahead of plan" : `<span class="dn">${S.behindWeeks ? "about " + S.behindWeeks + (S.behindWeeks === 1 ? " week" : " weeks") + " behind" : "behind plan"}</span>`, v == null ? "" : v >= 0 ? "ok" : "bad")}
        ${kp("Planned finish", fmtDate(p.end_date), wkNow ? "week " + wkNow + " of " + S.weeks.length : "")}</div>
      <div class="legend-row"><span><i style="background:#9fb3a5"></i>Planned</span><span><i style="background:var(--good)"></i>Actual</span><span><i style="background:var(--bad)"></i>Today</span></div>
      <div class="fig" id="scfig"><svg role="img" aria-label="S-curve"></svg><div class="tip"></div></div>
      <p class="muted small">${S.hasPlan ? "Planned line from each work package's planned dates and weight." : "Standard S-curve from the project dates. Set planned dates for each work package (Projects → Update progress → Planned dates) for the real plan."} Actual from the weekly client reports and today's progress.</p></section>`;
  }
  function scurveGeo(S, W, H) {
    const pad = { l: 42, r: 12, t: 14, b: 28 }, iw = W - pad.l - pad.r, ih = H - pad.t - pad.b, n = S.weeks.length;
    return { pad, iw, ih, n, X: (i) => pad.l + (n < 2 ? iw / 2 : (i / (n - 1)) * iw), Y: (v) => pad.t + ih - (v / 100) * ih };
  }
  // the S-curve drawing itself (dashboard, weekly PDF and slides); colours as plain values so it also works outside the app page
  function scurveSvg(S, W, H, todayLabel, col) {
    const C = Object.assign({ line: "var(--line)", muted: "var(--muted)", good: "var(--good)", bad: "var(--bad)" }, col || {});
    const { pad, iw, ih, n, X, Y } = scurveGeo(S, W, H), W8 = S.weeks;
    const every = Math.max(1, Math.ceil(n / (W < 480 ? 5 : 10)));
    const pl = W8.map((w, i) => w.plan == null ? null : [X(i), Y(w.plan)]).filter(Boolean), ac = W8.map((w, i) => w.act == null ? null : [X(i), Y(w.act)]).filter(Boolean);
    const path = (pts) => pts.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join("");
    return [0, 25, 50, 75, 100].map((t) => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="${C.line}"/><text x="${pad.l - 8}" y="${Y(t) + 4}" text-anchor="end" font-size="11" fill="${C.muted}">${t}%</text>`).join("")
        + W8.map((w, i) => (i % every === 0 || i === n - 1) ? `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="${C.muted}">W${w.n}</text>` : "").join("")
        + (ac.length > 1 ? `<path d="${path(ac)} L${ac[ac.length - 1][0]} ${Y(0)} L${ac[0][0]} ${Y(0)} Z" fill="${C.good}" opacity=".08"/>` : "")
        + `<path d="${path(pl)}" fill="none" stroke="#9fb3a5" stroke-width="2.5" stroke-dasharray="7 6"/>`
        + `<path d="${path(ac)}" fill="none" stroke="${C.good}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
        + ac.map((q) => `<circle cx="${q[0]}" cy="${q[1]}" r="3.5" fill="${C.good}" stroke="#fff" stroke-width="1.5"/>`).join("")

        + (S.cur >= 0 ? `<line x1="${X(S.cur)}" x2="${X(S.cur)}" y1="${pad.t}" y2="${pad.t + ih}" stroke="${C.bad}" stroke-dasharray="3 4"/><text x="${X(S.cur) + (X(S.cur) > W - 90 ? -6 : 6)}" y="${pad.t + 12}" text-anchor="${X(S.cur) > W - 90 ? "end" : "start"}" font-size="11.5" font-weight="700" fill="${C.bad}">${esc(todayLabel)}${S.cur + 1}</text>` : "");
  }
  function scurveChart(el, S) {
    const svg = el.querySelector("svg"), tip = el.querySelector(".tip"), W8 = S.weeks;
    const draw = () => {
      const W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return;
      const G = scurveGeo(S, W, H), { pad, iw, ih, n, X } = G;
      svg.innerHTML = scurveSvg(S, W, H, "Today · W")
        + `<line class="xh" y1="${pad.t}" y2="${pad.t + ih}" stroke="var(--ink-2)" stroke-dasharray="3 3" opacity="0"/><rect class="hit" x="${pad.l - 10}" y="0" width="${iw + 20}" height="${H}" fill="transparent"/>`;
      const show = (e) => {
        const rr = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - rr.left - pad.l) / iw) * (n - 1)))), w = W8[i];
        const xh = svg.querySelector(".xh"); xh.setAttribute("x1", X(i)); xh.setAttribute("x2", X(i)); xh.setAttribute("opacity", 1);
        tip.innerHTML = `<b>Week ${w.n} · ${esc(fmtDate(w.mon))}</b><span><span><i style="background:#9fb3a5"></i>Planned</span>${w.plan == null ? "—" : w.plan + "%"}</span><span><span><i style="background:var(--good)"></i>Actual</span>${w.act == null ? "—" : w.act + "%"}</span>${w.act != null && w.plan != null ? `<span><span>Gap</span>${w.act - w.plan >= 0 ? "+" : "−"}${Math.abs(w.act - w.plan)}%</span>` : ""}`;
        let left = X(i) + 14; if (left + tip.offsetWidth > W) left = X(i) - tip.offsetWidth - 14; tip.style.left = Math.max(0, left) + "px"; tip.style.top = pad.t + "px"; tip.style.opacity = 1;
      };
      const hit = svg.querySelector(".hit"); hit.addEventListener("pointermove", show); hit.addEventListener("pointerdown", show); hit.addEventListener("pointerleave", () => { tip.style.opacity = 0; svg.querySelector(".xh").setAttribute("opacity", 0); });
    };
    draw(); if (window.ResizeObserver) { const ro = new ResizeObserver(() => draw()); ro.observe(svg); }
  }
  function lineChart(el, labels, series, fmt) {
    const svg = el.querySelector("svg"), tip = el.querySelector(".tip");
    const draw = () => {
      const W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return;
      const pad = { l: 48, r: 12, t: 10, b: 28 }, iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
      const top = Math.max(1000, ...series.flatMap((s) => s.values)), mag = Math.pow(10, Math.floor(Math.log10(top)));
      const step = [0.2, 0.25, 0.5, 1, 2].map((f) => f * mag).find((st) => top / st <= 5) || mag;
      const max = Math.ceil(top / step) * step;
      const X = (i) => pad.l + (labels.length < 2 ? iw / 2 : (i / (labels.length - 1)) * iw), Y = (v) => pad.t + ih - (v / max) * ih;
      const small = W < 420;
      const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
      const k = (v) => (v >= 1000 ? "$" + +(v / 1000).toFixed(2) + "k" : "$" + +v.toFixed(2));
      svg.innerHTML = ticks.map((t) => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${pad.l - 8}" y="${Y(t) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${t ? k(t) : "0"}</text>`).join("")
        + labels.map((m, i) => (!small || (labels.length - 1 - i) % 2 === 0) ? `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" font-size="11.5" fill="var(--muted)">${esc(m)}</text>` : "").join("")
        + series.map((s) => `<path d="${s.values.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("")}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`).join("")
        + series.map((s) => s.values.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="4" fill="${s.color}" stroke="#fff" stroke-width="2"/>`).join("")).join("")
        + `<line class="xh" y1="${pad.t}" y2="${pad.t + ih}" stroke="var(--ink-2)" stroke-dasharray="3 3" opacity="0"/>`
        + series.map((s, j) => `<circle class="xp" data-j="${j}" r="7" fill="${s.color}" stroke="#fff" stroke-width="3" opacity="0"/>`).join("")
        + `<rect class="hit" x="${pad.l - 10}" y="0" width="${iw + 20}" height="${H}" fill="transparent"/>`;
      const show = (e) => {
        const rr = svg.getBoundingClientRect(), x = e.clientX - rr.left;
        const i = Math.max(0, Math.min(labels.length - 1, Math.round(((x - pad.l) / iw) * (labels.length - 1))));
        const xh = svg.querySelector(".xh"); xh.setAttribute("x1", X(i)); xh.setAttribute("x2", X(i)); xh.setAttribute("opacity", 1);
        svg.querySelectorAll(".xp").forEach((c) => { const s = series[c.dataset.j]; c.setAttribute("cx", X(i)); c.setAttribute("cy", Y(s.values[i])); c.setAttribute("opacity", 1); });
        tip.innerHTML = `<b>${esc(labels[i])}</b>` + series.map((s) => `<span><span><i style="background:${s.color}"></i>${esc(s.name)}</span>${esc(fmt(s.values[i]))}</span>`).join("");
        const tw = tip.offsetWidth; let left = X(i) + 14; if (left + tw > W) left = X(i) - tw - 14;
        tip.style.left = Math.max(0, left) + "px"; tip.style.top = Math.max(0, Math.min(Y(Math.max(...series.map((s) => s.values[i]))) - 20, H - 90)) + "px"; tip.style.opacity = 1;
      };
      const hide = () => { tip.style.opacity = 0; svg.querySelectorAll(".xh,.xp").forEach((c) => c.setAttribute("opacity", 0)); };
      const hit = svg.querySelector(".hit");
      hit.addEventListener("pointermove", show); hit.addEventListener("pointerdown", show); hit.addEventListener("pointerleave", hide);
    };
    if (lineRO) lineRO.disconnect();
    lineRO = new ResizeObserver(draw); lineRO.observe(svg);
  }

  // Cambodia map with project pins (positions come from each project's latitude and longitude)
  // ---------- Interactive project map (zoom, pan, bubbles sized by value, coloured by schedule health) ----------
  const CITIES = [["Phnom Penh", 11.556, 104.928], ["Siem Reap", 13.362, 103.86], ["Battambang", 13.095, 103.202], ["Sihanoukville", 10.627, 103.522], ["Kampot", 10.594, 104.164],
    ["Kampong Cham", 11.993, 105.465], ["Kratie", 12.488, 106.019], ["Stung Treng", 13.525, 105.969], ["Poipet", 13.659, 102.564], ["Koh Kong", 11.616, 102.984], ["Banlung", 13.739, 106.987], ["Takeo", 10.99, 104.785]];
  function projHealth(p) {
    const st = Date.parse(p.start_date), en = Date.parse(p.end_date), now = Date.now();
    const plan = isFinite(st) && isFinite(en) && en > st ? Math.max(0, Math.min(100, (now - st) / (en - st) * 100)) : null;
    const gap = plan == null ? 0 : (Number(p.progress) || 0) - plan;
    if (p.status === "Completed") return { key: "done", label: "Completed", plan, gap };
    if (p.status === "On hold") return { key: "hold", label: "On hold", plan, gap };
    return gap >= -5 ? { key: "ok", label: "On track", plan, gap } : gap >= -15 ? { key: "risk", label: "At risk", plan, gap } : { key: "late", label: "Behind", plan, gap };
  }
  const moneyShort = (v) => { v = Number(v) || 0; return v >= 1e6 ? "$" + (v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace(/\.?0+$/, "") + "M" : v >= 1e4 ? "$" + Math.round(v / 1e3) + "k" : money(v); };
  function projectMap(projs) {
    const M = window.GID_MAP; if (!M) return empty("Map not loaded.");
    const P = M.proj, mp = (lon, lat) => [(lon - P.lon0) * P.k * P.sx, (P.lat1 - lat) * P.sx];
    const located = projs.filter((p) => hasSitePin(p));
    const T = today();
    const info = located.map((p) => {
      const h = projHealth(p), [x, y] = mp(Number(p.lng), Number(p.lat));
      const todayReps = db.daily_reports.filter((d) => d.kind !== "Design" && d.project_id === p.id && d.report_date === T);
      const workers = Math.max(0, ...todayReps.map((d) => Number(d.manpower) || 0), 0);
      const issues = db.defects.filter((x) => x.project_id === p.id && x.status === "Open").length + db.safety.filter((x) => x.project_id === p.id && x.status === "Open").length;
      return { p, h, x, y, workers, issues, reported: todayReps.length > 0 };
    });
    const st = (state.mapUI = state.mapUI || { filter: "all", size: "value", sel: null });
    const maxOf = (k) => Math.max(1, ...info.map((i) => k === "value" ? Number(i.p.contract_value) || 0 : k === "workers" ? i.workers : i.issues));
    const radius = (i) => { const k = st.size, v = k === "value" ? Number(i.p.contract_value) || 0 : k === "workers" ? i.workers : i.issues; return 7 + 17 * Math.sqrt(v / maxOf(k)); };
    const counts = { all: info.length, ok: 0, risk: 0, late: 0 }; info.forEach((i) => { if (counts[i.h.key] != null) counts[i.h.key]++; });
    const totalValue = sum(info, (i) => i.p.contract_value);
    const chip = (k, label) => `<button class="mchip ${st.filter === k ? "on" : ""} ${k}" data-act="${act(() => { st.filter = k; st.sel = null; render(); })}"><i></i>${label}<b>${counts[k] || 0}</b></button>`;
    const sizeBtn = (k, label) => `<button class="${st.size === k ? "on" : ""}" data-act="${act(() => { st.size = k; render(); })}">${label}</button>`;
    const vis = info.filter((i) => st.filter === "all" || i.h.key === st.filter);
    AFTER.push(() => initMap(info, vis, radius, mp));
    return `<div class="mapbi">
      <div class="mapbar">${chip("all", "All")}${chip("ok", "On track")}${chip("risk", "At risk")}${chip("late", "Behind")}
        <div class="mseg" role="group" aria-label="Bubble size">${sizeBtn("value", "Value")}${sizeBtn("workers", "Workers today")}${sizeBtn("issues", "Open issues")}</div></div>
      <div class="mapgrid"><div class="mapstage" id="pmap">
        <svg viewBox="0 0 ${M.W} ${M.H}" role="img" aria-label="Interactive map of Cambodia with GID projects" preserveAspectRatio="xMidYMid meet">
          <defs><radialGradient id="mglow" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#1d5a33" stop-opacity=".55"/><stop offset="1" stop-color="#0b1610" stop-opacity="0"/></radialGradient>
            <linearGradient id="mland" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#23593a"/><stop offset="1" stop-color="#173f28"/></linearGradient>
            <filter id="mblur"><feGaussianBlur stdDeviation="6"/></filter>
            <pattern id="mgrid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#7fd39a" stroke-opacity=".07" stroke-width="1"/></pattern></defs>
          <g class="mview">
            <rect x="-600" y="-600" width="1800" height="1700" fill="url(#mgrid)"/>
            <rect x="0" y="0" width="${M.W}" height="${M.H}" fill="url(#mglow)"/>
            <path d="${M.paths.TH}" class="mn"/><path d="${M.paths.LA}" class="mn"/><path d="${M.paths.VN}" class="mn"/>
            <path d="${M.paths.KH}" class="mkh-glow" filter="url(#mblur)"/><path d="${M.paths.KH}" class="mkh"/>
            <g class="mcities">${CITIES.map(([n, la, lo]) => { const [x, y] = mp(lo, la); return `<g class="mcity" transform="translate(${x.toFixed(1)},${y.toFixed(1)})"><circle r="2.2"/><text x="5" y="3.5">${esc(n)}</text></g>`; }).join("")}</g>
            <g class="mlinks"></g><g class="mpins"></g>
          </g></svg>
        <div class="msat"></div><button class="mback" hidden>← All Cambodia</button>
        <div class="mzoom"><button aria-label="Zoom in" data-z="in">+</button><button aria-label="Zoom out" data-z="out">−</button><button aria-label="Show all Cambodia" data-z="reset">⤢</button></div>
        <div class="mtip" role="status"></div>
        <div class="mlegend"><span><i class="ok"></i>On track</span><span><i class="risk"></i>At risk</span><span><i class="late"></i>Behind schedule</span><span class="msz">Bubble size: ${st.size === "value" ? "contract value" : st.size === "workers" ? "workers on site today" : "open issues"}</span></div>
      </div>
      <div class="mside"><div class="mkpi"><div><small>Projects</small><b>${vis.length}</b></div><div><small>Contract value</small><b>${moneyShort(sum(vis, (i) => i.p.contract_value))}</b></div><div><small>Workers today</small><b>${sum(vis, (i) => i.workers)}</b></div></div>
        <ul class="mlist">${vis.sort((a, b) => (Number(b.p.contract_value) || 0) - (Number(a.p.contract_value) || 0)).map((i) => `<li data-pid="${i.p.id}" class="${st.sel === i.p.id ? "on" : ""}" data-act="${act(() => selectMapProject(i.p.id))}">
          <i class="hd ${i.h.key}"></i><span><b>${esc(i.p.code)}</b> ${esc(i.p.name)}<small>${esc(i.p.location || "")} · ${esc(i.h.label)}${i.h.plan != null ? ` · ${esc(i.p.progress)}% vs plan ${Math.round(i.h.plan)}%` : ""}</small>${bar(i.p.progress)}</span>
          <em class="mprog ${i.h.key}" title="Work progress">${Math.round(Number(i.p.progress) || 0)}%<small>done</small></em></li>`).join("") || '<li class="muted">No project in this filter.</li>'}</ul></div></div></div>`;
  }
  const mapTipHtml = (x) => `<div class="mt"><div class="mt-h"><i class="hd ${x.h.key}"></i><b>${esc(x.p.code)}</b><span>${esc(x.h.label)}</span></div><div class="mt-n">${esc(x.p.name)}</div>
    <div class="mt-g"><span>Progress</span><b>${esc(x.p.progress)}%</b><span>Plan today</span><b>${x.h.plan != null ? Math.round(x.h.plan) + "%" : "–"}</b><span>Contract</span><b>${money(x.p.contract_value)}</b><span>Workers today</span><b>${x.workers || "–"}</b><span>Open issues</span><b class="${x.issues ? "badc" : ""}">${x.issues}</b><span>PM</span><b>${esc(staffName(x.p.pm_id))}</b></div>
    ${bar(x.p.progress)}<button class="btn small primary" data-pid="${x.p.id}">Open project</button></div>`;
  // Selecting a project highlights it on the map and in the list (cross-filter)
  function selectMapProject(pid) {
    const st = state.mapUI; st.sel = st.sel === pid ? null : pid;
    document.querySelectorAll(".mlist li").forEach((li) => li.classList.toggle("on", li.dataset.pid === st.sel));
    document.querySelectorAll(".mpin").forEach((g) => { g.classList.toggle("on", g.dataset.pid === st.sel); g.classList.toggle("dim", !!st.sel && g.dataset.pid !== st.sel); });
    if (st.sel && window.__mapFocus) window.__mapFocus(st.sel);
    if (!st.sel) { const t = $(".mtip"); if (t) t.classList.remove("show"); if (window.__mapReset) window.__mapReset(); }
  }
  function initMap(info, vis, radius, mp) {
    const stage = $("#pmap"); if (!stage) return;
    const svg = stage.querySelector("svg"), view = svg.querySelector(".mview"), pins = svg.querySelector(".mpins"), links = svg.querySelector(".mlinks"), tip = stage.querySelector(".mtip");
    const M = window.GID_MAP, NS = "http://www.w3.org/2000/svg";
    let z = 1, tx = 0, ty = 0;
    const HQ = mp(104.928, 11.556);
    const paint = () => {
      view.setAttribute("transform", `translate(${tx},${ty}) scale(${z})`);
      svg.style.setProperty("--z", z);
      // bubbles keep their screen size while zooming; projects closer than their bubbles are grouped
      pins.innerHTML = ""; links.innerHTML = "";
      const placed = [];
      vis.forEach((i) => {
        const r = radius(i) / Math.sqrt(z);
        const near = placed.find((c) => Math.hypot(c.x - i.x, c.y - i.y) * z < (c.r + r) * z * 0.9);
        if (near) { near.items.push(i); near.r = Math.max(near.r, r) * 1.06; } else placed.push({ x: i.x, y: i.y, r, items: [i] });
      });
      placed.forEach((c) => {
        const l = document.createElementNS(NS, "path"); l.setAttribute("d", `M${HQ[0]} ${HQ[1]} Q ${(HQ[0] + c.x) / 2} ${Math.min(HQ[1], c.y) - 40 / z} ${c.x} ${c.y}`); l.setAttribute("class", "mlink"); links.appendChild(l);
        const g = document.createElementNS(NS, "g"); const one = c.items.length === 1, i0 = c.items[0];
        const worst = c.items.map((x) => x.h.key).sort((a, b) => ["late", "risk", "ok", "hold", "done"].indexOf(a) - ["late", "risk", "ok", "hold", "done"].indexOf(b))[0];
        g.setAttribute("class", "mpin " + worst + (one && state.mapUI.sel === i0.p.id ? " on" : "") + (state.mapUI.sel && !c.items.some((x) => x.p.id === state.mapUI.sel) ? " dim" : ""));
        if (one) g.dataset.pid = i0.p.id;
        g.setAttribute("transform", `translate(${c.x},${c.y})`); g.setAttribute("tabindex", "0"); g.setAttribute("role", "button");
        g.setAttribute("aria-label", c.items.map((x) => x.p.code + " " + x.p.name + ", " + x.h.label).join("; "));
        g.innerHTML = `<circle class="ring" r="${c.r * 1.55}"/><circle class="bub" r="${c.r}"/>${one ? (i0.reported ? `<circle class="live" r="${Math.max(2.4, c.r * 0.22)}" cx="${c.r * 0.72}" cy="${-c.r * 0.72}"/>` : "") : `<text class="cnt" y="${4 / Math.sqrt(z)}" style="font-size:${12 / Math.sqrt(z)}px">${c.items.length}</text>`}`;
        const show = (ev) => {
          tip.innerHTML = c.items.map(mapTipHtml).join("");
          tip.querySelectorAll("button[data-pid]").forEach((b) => b.onclick = () => openProject(byId("projects", b.dataset.pid)));
          const rect = stage.getBoundingClientRect(), pt = g.getBoundingClientRect();
          const cx = pt.left + pt.width / 2 - rect.left, cy = pt.top - rect.top;
          tip.classList.add("show");
          const tw = tip.offsetWidth, th = tip.offsetHeight;
          tip.style.left = Math.max(8, Math.min(rect.width - tw - 8, cx - tw / 2)) + "px";
          tip.style.top = (cy - th - 10 > 8 ? cy - th - 10 : Math.min(rect.height - th - 8, pt.bottom - rect.top + 10)) + "px";
        };
        g.addEventListener("mouseenter", show); g.addEventListener("focus", show);
        g.addEventListener("click", (e) => { e.stopPropagation(); show(e); if (one) selectMapProject(i0.p.id); else zoomTo(c.x, c.y, Math.min(z * 2.4, 14)); });
        g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); g.dispatchEvent(new MouseEvent("click")); } });
        pins.appendChild(g);
      });
    };
    const box = () => svg.getBoundingClientRect();
    const toSvg = (cx, cy) => { const b = box(), s = M.W / b.width; return [(cx - b.left) * s, (cy - b.top) * s]; };
    const clamp = () => { z = Math.max(1, Math.min(14, z)); const m = 0.15; tx = Math.min(M.W * m, Math.max(M.W * (1 - m) - M.W * z, tx)); ty = Math.min(M.H * m, Math.max(M.H * (1 - m) - M.H * z, ty)); };
    const zoomAt = (sx, sy, nz) => { nz = Math.max(1, Math.min(14, nz)); tx = sx - (sx - tx) * (nz / z); ty = sy - (sy - ty) * (nz / z); z = nz; clamp(); paint(); };
    let anim = 0;
    const zoomTo = (x, y, nz) => {
      cancelAnimationFrame(anim); const z0 = z, tx0 = tx, ty0 = ty, tx1 = M.W / 2 - x * nz, ty1 = M.H / 2 - y * nz, t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 450), e = 1 - Math.pow(1 - k, 3); z = z0 + (nz - z0) * e; tx = tx0 + (tx1 - tx0) * e; ty = ty0 + (ty1 - ty0) * e; clamp(); paint(); if (k < 1) anim = requestAnimationFrame(step); };
      anim = requestAnimationFrame(step);
    };
    window.__mapFocus = (pid) => { const i = info.find((x) => x.p.id === pid); if (i) { zoomTo(i.x, i.y, Math.max(z, 5)); setTimeout(() => { const g = stage.querySelector(`.mpin[data-pid="${pid}"]`); if (g) g.dispatchEvent(new MouseEvent("mouseenter")); }, 480); } };
    svg.addEventListener("wheel", (e) => { e.preventDefault(); const [sx, sy] = toSvg(e.clientX, e.clientY); zoomAt(sx, sy, z * (e.deltaY < 0 ? 1.25 : 0.8)); }, { passive: false });
    const ptrs = new Map(); let last = null, pinch = null, moved = false;
    svg.addEventListener("pointerdown", (e) => { if (e.target.closest(".mpin")) return; svg.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY]; moved = false; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z }; } });
    svg.addEventListener("pointermove", (e) => {
      if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); const [sx, sy] = toSvg((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); zoomAt(sx, sy, pinch.z * d / pinch.d); moved = true; return; }
      const s = M.W / box().width; tx += (e.clientX - last[0]) * s; ty += (e.clientY - last[1]) * s; last = [e.clientX, e.clientY];
      if (Math.abs(tx) + Math.abs(ty) > 0) moved = true; clamp(); view.setAttribute("transform", `translate(${tx},${ty}) scale(${z})`);
    });
    const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (!ptrs.size && !moved && !e.target.closest(".mpin")) { tip.classList.remove("show"); } };
    svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
    stage.querySelectorAll(".mzoom button").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.z === "reset") { zoomTo(M.W / 2, M.H / 2, 1); tip.classList.remove("show"); return; }
      const nz = z * (b.dataset.z === "in" ? 1.6 : 0.62), cx = (M.W / 2 - tx) / z, cy = (M.H / 2 - ty) / z; zoomTo(cx, cy, Math.max(1, Math.min(14, nz)));
    }));
    document.querySelectorAll(".mlist li[data-pid]").forEach((li) => { li.addEventListener("mouseenter", () => document.querySelectorAll(".mpin").forEach((g) => g.classList.toggle("hl", g.dataset.pid === li.dataset.pid))); li.addEventListener("mouseleave", () => document.querySelectorAll(".mpin").forEach((g) => g.classList.remove("hl"))); });
    paint();
    window.__mapReset = null;
    if (state.mapUI.sel) setTimeout(() => window.__mapFocus(state.mapUI.sel), 50);
    // v47: real satellite photo map (Esri World Imagery through Leaflet). The drawn map above stays as the fallback when offline.
    if (navigator.onLine !== false) Promise.all([loadCss(LEAF + "leaflet.min.css"), loadScript(LEAF + "leaflet.min.js")]).then(() => { if (document.body.contains(stage) && window.L) satMap(stage, info, vis, radius); }).catch(() => {});
  }
  const LEAF = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/", ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/";
  function loadCss(href) {
    return loaded[href] || (loaded[href] = new Promise((res, rej) => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; l.onload = res; l.onerror = () => { delete loaded[href]; rej(new Error("css")); }; document.head.appendChild(l); }));
  }
  let khRingsCache = null;
  const khRings = () => khRingsCache || (khRingsCache = (() => {
    const M = window.GID_MAP, P = M.proj;
    return M.paths.KH.split("Z").filter((r) => r.trim()).map((r) => r.replace("M", "").split("L").map((pt) => { const [x, y] = pt.trim().split(/\s+/).map(Number); return [P.lat1 - y / P.sx, x / (P.k * P.sx) + P.lon0]; }));
  })());
  function satMap(stage, info, vis, radius) {
    const st = state.mapUI, box = stage.querySelector(".msat"), tip = stage.querySelector(".mtip"), back = stage.querySelector(".mback");
    if (!box || box._map) return;
    stage.classList.add("sat");
    const KHB = L.latLngBounds([10.35, 102.3], [14.75, 107.65]), SITE_Z = 16, ll = (i) => [Number(i.p.lat), Number(i.p.lng)];
    const map = (box._map = L.map(box, { zoomControl: false, minZoom: 6, maxZoom: 19, zoomSnap: 0.25, maxBounds: KHB.pad(0.6) }));
    map.attributionControl.setPrefix(false);
    L.tileLayer(ESRI + "World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, updateWhenZooming: false, keepBuffer: 3, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" }).addTo(map);
    L.tileLayer(ESRI + "Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", { maxZoom: 12, opacity: 0.9, updateWhenZooming: false }).addTo(map);
    const KH = khRings();
    L.polygon([[[-85, -180], [-85, 180], [85, 180], [85, -180]], ...KH], { stroke: false, fillColor: "#06100a", fillOpacity: 0.72, interactive: false }).addTo(map);
    L.polygon(KH, { color: "#3ddc84", weight: 5, opacity: 0.35, fill: false, interactive: false }).addTo(map);
    L.polygon(KH, { color: "#bff3d0", weight: 1, opacity: 0.55, fill: false, interactive: false }).addTo(map);
    map.fitBounds(KHB, { padding: [8, 8], animate: false });
    const layer = L.layerGroup().addTo(map); let ring = null;
    const order = ["late", "risk", "ok", "hold", "done"];
    const icon = (key, r, html, pid) => L.divIcon({ className: "", iconSize: [r * 2, r * 2], html: `<div class="sbub ${key}" ${pid ? `data-pid="${pid}"` : ""} style="width:${r * 2}px;height:${r * 2}px">${html}</div>` });
    const draw = () => {
      layer.clearLayers(); const z = map.getZoom(), done = new Set();
      vis.forEach((i) => {
        if (done.has(i.p.id)) return;
        const pt = map.latLngToLayerPoint(ll(i));
        const near = vis.filter((q) => !done.has(q.p.id) && map.latLngToLayerPoint(ll(q)).distanceTo(pt) < 34);
        near.forEach((q) => done.add(q.p.id));
        if (near.length > 1) {
          const c = [near.reduce((a, q) => a + ll(q)[0], 0) / near.length, near.reduce((a, q) => a + ll(q)[1], 0) / near.length];
          const worst = near.map((q) => q.h.key).sort((a, b) => order.indexOf(a) - order.indexOf(b))[0];
          L.marker(c, { icon: icon(worst, 20, `<span>${near.length}</span>`), title: near.map((q) => q.p.code).join(", ") }).addTo(layer)
            .on("click", () => map.flyToBounds(L.latLngBounds(near.map(ll)).pad(1.2), { duration: 1.1, maxZoom: 14 }));
        } else {
          const on = st.sel === i.p.id;
          const m = z >= 13
            ? L.marker(ll(i), { icon: L.divIcon({ className: "", iconSize: [14, 14], html: `<div class="spin ${i.h.key}" data-pid="${i.p.id}">${on ? `<b>${esc(i.p.code)}</b>` : ""}</div>` }), title: i.p.code + " " + i.p.name, zIndexOffset: on ? 500 : 0 })
            : L.marker(ll(i), { icon: icon(i.h.key + (on ? " on" : ""), z >= 10 ? Math.max(8, radius(i) * 0.7) : radius(i), i.reported ? '<i class="live"></i>' : "", i.p.id), title: i.p.code + " " + i.p.name });
          m.addTo(layer).on("click", () => selectMapProject(i.p.id));
        }
      });
    };
    const focus = (pid) => {
      const i = info.find((x) => x.p.id === pid); if (!i) return;
      if (ring) ring.remove();
      ring = L.circle(ll(i), { radius: 200, color: "#3ddc84", weight: 2, dashArray: "6 5", fillColor: "#3ddc84", fillOpacity: 0.12, interactive: false }).addTo(map);
      tip.innerHTML = mapTipHtml(i);
      tip.querySelectorAll("button[data-pid]").forEach((b) => b.onclick = () => openProject(byId("projects", b.dataset.pid)));
      tip.style.left = "10px"; tip.style.top = "auto"; tip.style.bottom = "30px"; tip.classList.add("show");
      // on a phone the card sits across the bottom of the map, so the site is placed in the space above it
      const lift = stage.offsetWidth < 500 ? tip.offsetHeight / 2 + 6 : 0;
      map.flyTo(lift ? map.unproject(map.project(ll(i), SITE_Z).add([0, lift]), SITE_Z) : ll(i), SITE_Z, { duration: 1.3 });
      back.hidden = false; draw();
    };
    const reset = () => {
      st.sel = null; if (ring) { ring.remove(); ring = null; }
      tip.classList.remove("show"); back.hidden = true;
      document.querySelectorAll(".mlist li").forEach((li) => li.classList.remove("on"));
      map.flyToBounds(KHB, { padding: [8, 8], duration: 1.2 }); draw();
    };
    window.__mapFocus = focus; window.__mapReset = () => { if (ring) reset(); };
    back.onclick = reset;
    stage.querySelectorAll(".mzoom button").forEach((b) => { const n = b.cloneNode(true); b.replaceWith(n); n.onclick = () => n.dataset.z === "reset" ? reset() : n.dataset.z === "in" ? map.zoomIn() : map.zoomOut(); });
    map.on("zoomend", draw); draw();
    if (st.sel) focus(st.sel);
    // fetch each project's site photos in the background, once, so a tap shows the site at once
    const pre = (window.__gidMapPre = window.__gidMapPre || new Set());
    setTimeout(() => {
      const sz = map.getSize(), nx = Math.ceil(sz.x / 512), ny = Math.ceil(sz.y / 512), n = 2 ** SITE_Z;
      vis.forEach((i) => {
        if (pre.has(i.p.id)) return; pre.add(i.p.id);
        const [lat, lng] = ll(i), r = lat * Math.PI / 180, x = Math.floor((lng + 180) / 360 * n), y = Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n);
        for (let dx = -nx; dx <= nx; dx++) for (let dy = -ny; dy <= ny; dy++) { const im = new Image(); im.src = `${ESRI}World_Imagery/MapServer/tile/${SITE_Z}/${y + dy}/${x + dx}`; }
      });
    }, 1500);
  }

  // Stock helpers (the level of an item is the sum of its movements)
  const stockQty = (itemId, storeId) => sum(db.stock_moves.filter((m) => m.item_id === itemId && (!storeId || m.store_id === storeId)), (m) => m.qty);
  const stockStatus = (it, q) => (q <= 0 ? "Out of stock" : q < Number(it.min_qty) ? "Low stock" : "OK");
  function stockByCategory() {
    const cats = [...new Set(db.stock_items.map((i) => i.category))];
    return cats.map((c) => {
      const items = db.stock_items.filter((i) => i.category === c).map((i) => ({ it: i, q: stockQty(i.id) }));
      return { c, items, qty: sum(items, (x) => x.q), low: items.filter((x) => x.q < Number(x.it.min_qty)), value: sum(items, (x) => x.q * x.it.unit_cost),
        health: Math.round((sum(items, (x) => Math.min(1, x.q / (2 * (Number(x.it.min_qty) || 1)))) / (items.length || 1)) * 100) };
    });
  }
  function stockCategoryTable(withAll) {
    const rows = stockByCategory();
    let on = null;
    const pickRow = (r, el) => {
      on = on === r.c ? null : r.c;
      el.closest("tbody").querySelectorAll("tr").forEach((tr) => tr.classList.toggle("on", tr === el && on != null));
      const d = $("#sdetail"); if (!d) return;
      d.innerHTML = on ? `<b style="color:var(--ink)">${esc(r.c)}:</b> ` + (r.low.length ? `<span class="badge b-low-stock">${r.low.length} below minimum</span> ` + r.low.map((x) => `${esc(x.it.name)} (${x.q} ${esc(x.it.unit)}, min ${esc(x.it.min_qty)})`).join(" · ") : "All items are at or above their minimum level.") : "Tap a category to see items below their minimum level.";
    };
    return `<table class="stock-t"><thead><tr><th>Category</th><th style="width:22%">Level</th><th class="n">In stock</th><th class="n">Low items</th><th class="n">Value</th></tr></thead><tbody>
      ${rows.map((r) => `<tr class="row" data-act="${act((e, el) => pickRow(r, el))}"><td><span class="cat">${svgI(r.c)}${esc(r.c)}</span></td><td><div class="bar ${r.health < 50 ? "bad" : ""}"><span style="width:${r.health}%"></span></div></td><td class="n">${r.qty.toLocaleString()}</td><td class="n">${r.low.length ? `<span class="lowv">${r.low.length}</span>` : '<span class="gcp">OK</span>'}</td><td class="n">${money(r.value)}</td></tr>`).join("")}</tbody></table>
      <div class="detail" id="sdetail">Tap a category to see items below their minimum level.</div>`;
  }

  const monthKeys = (n) => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (n - 1 - i)); return d.toLocaleDateString("en-CA").slice(0, 7); });
  const monthLabel = (k) => new Date(k + "-01T00:00:00").toLocaleDateString("en-GB", { month: "short" });

  SCREENS.dashboard = (u) => {
    const projs = myProjects(u), pids = new Set(projs.map((p) => p.id));
    const pend = db.requests.filter((r) => r.status === "Pending" && (!r.project_id || pids.has(r.project_id)));
    const aged = pend.filter((r) => waitDays(r) > 2);
    const mc = db.monthly_costs.filter((m) => pids.has(m.project_id));
    const keys = monthKeys(12), thisM = keys[11], lastM = keys[10];
    // spent = costs booked by the QS for the month + every supplier/subcontractor bill and payment request paid in the app that month
    const paidAP = db.invoices.filter((i) => i.direction === "Payable" && i.status === "Paid" && i.paid_at && (!i.project_id || pids.has(i.project_id)));
    const spentM = (k) => sum(mc.filter((m) => m.month === k), (m) => m.spent) + sum(paidAP.filter((i) => dateInPP(i.paid_at).slice(0, 7) === k), (i) => i.amount);
    const chg = pct(spentM(thisM) - spentM(lastM), spentM(lastM) || 1);
    const ar = db.invoices.filter((i) => i.direction === "Receivable" && i.status === "Unpaid" && pids.has(i.project_id));
    const arOver = ar.filter((i) => i.due_date < today());
    const started = db.projects.filter((p) => pids.has(p.id) && daysSince(p.start_date) <= 60).length;
    const kpi = (label, value, icon, sub, route) => `<a class="kpi" href="#${route}"><span class="ic">${svgI(icon)}</span><div><small>${esc(label)}</small><b>${value}</b><span class="chg">${sub}</span></div></a>`;
    const kpis = `<section class="kpis">
      ${kpi("Active projects", projs.filter((p) => p.status === "Active").length, "projects", started ? `<span class="up">↑ ${started}</span> started in 60 days` : "no new starts", "projects")}
      ${kpi("Approvals waiting", pend.length, "requests", aged.length ? `<span class="dn">${aged.length}</span> over 2 days` : '<span class="up">none</span> over 2 days', "requests")}
      ${kpi("Spent this month", money(spentM(thisM)), "money", `<span class="${chg > 0 ? "dn" : "up"}">${chg > 0 ? "↑" : "↓"} ${Math.abs(chg)}%</span> vs last month`, "cost")}
      ${kpi("To collect", money(sum(ar, (i) => i.amount)), "finance", `${ar.length} invoice${ar.length === 1 ? "" : "s"}${arOver.length ? ` · <span class="dn">${arOver.length} overdue</span>` : ""}`, "finance")}</section>`;

    // Line chart: spent vs billed by month, monthly or running total
    const mode = state.tab.dashLine || "run", span = Number(state.tab.dashSpan || 6);
    const ks = keys.slice(12 - span);
    const raw = (f) => ks.map((k) => sum(mc.filter((m) => m.month === k), f));
    const run = (a) => a.reduce((o, v, i) => (o.push((o[i - 1] || 0) + v), o), []);
    const arPaid = db.invoices.filter((i) => i.direction === "Receivable" && i.created_at && (!i.project_id || pids.has(i.project_id)));
    const sp = ks.map(spentM), bl = ks.map((k) => sum(mc.filter((m) => m.month === k), (m) => m.billed) + sum(arPaid.filter((i) => dateInPP(i.created_at).slice(0, 7) === k), (i) => i.amount));
    const series = [{ name: "Spent", color: "var(--s1)", values: mode === "run" ? run(sp) : sp }, { name: "Billed to clients", color: "var(--s2)", values: mode === "run" ? run(bl) : bl }];
    // v62 (asked by Jack): "Spent vs billed" became "Receivable and payable" (payables from the Finance Google Sheet + the app's own bills)
    const arap = arapBox(u, pids);
    const segBtn = (key, val, label) => `<button class="${(state.tab[key] || (key === "dashLine" ? "run" : "6")) === val ? "on" : ""}" data-act="${act(() => { state.tab[key] = val; render(); })}">${label}</button>`;

    // Recent requests
    const recent = db.requests.filter((r) => !r.project_id || pids.has(r.project_id)).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 5);
    const stCls = (r) => (r.status === "Pending" ? "st-wait" : r.status === "Approved" ? (db.purchase_orders.some((p) => p.request_id === r.id) ? "st-po" : "st-ok") : "st-bad");
    const stTxt = (r) => (r.status === "Pending" ? "Waiting · " + stepWho((r.steps || [])[r.step_index]) : r.status === "Approved" && db.purchase_orders.some((p) => p.request_id === r.id) ? "PO " + db.purchase_orders.find((p) => p.request_id === r.id).status.toLowerCase() : r.status);
    const reqIcon = (t) => (["Material", "Purchase"].includes(t) ? "stock" : ["Payment", "Petty cash"].includes(t) ? "money" : "clock");
    const recentHtml = `<ul class="ship">${recent.map((r) => `<li data-act="${act(() => openRequest(r))}"><span class="ic">${svgI(reqIcon(r.type))}</span><span><b>${esc(r.ref_no)} ${esc(r.title)}</b><small><span class="st ${stCls(r)}">${esc(stTxt(r))}</span> · ${esc(repLabel(r) || "Office")} · ${fmtDate(r.created_at)}</small></span></li>`).join("")}</ul>`;

    // Spend by category donut (top three cost lines, the rest grouped)
    const lines = [...pids].flatMap((id) => costLinesOf(id));
    const byCat = {}; lines.forEach((l) => { byCat[l.category] = (byCat[l.category] || 0) + Number(l.actual); });
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const top = cats.slice(0, 3).concat(cats.length > 3 ? [["Other", sum(cats.slice(3), (c) => c[1])]] : []);
    const dn = donut("d-cat", top.map(([l, v], i) => ({ label: l, value: v, color: SERIES[i] })), money, "Total spent", "tap a slice");

    // Stock overview
    const sItems = db.stock_items.map((i) => ({ it: i, q: stockQty(i.id) }));
    const sValue = sum(sItems, (x) => x.q * x.it.unit_cost), sLow = sItems.filter((x) => x.q < Number(x.it.min_qty)).length;
    const storeVals = db.stores.map((s) => ({ s, v: sum(db.stock_items, (i) => stockQty(i.id, s.id) * i.unit_cost) }));
    const maxV = Math.max(1, ...storeVals.map((x) => x.v));
    const stockDark = `<div class="kv"><span>Stores</span><b>${db.stores.length}</b></div><div class="kv"><span>Items tracked</span><b>${db.stock_items.length}</b></div>
      <div class="kv"><span>Stock value</span><b>${money(sValue)}</b></div><div class="kv" style="border:0"><span>Below minimum</span><b style="color:var(--accent-2)">${sLow}</b></div>
      <ul class="stores">${storeVals.map((x) => `<li><span>${esc(x.s.name)}</span><span>${money(x.v)}</span><div class="bar"><span style="width:${pct(x.v, maxV)}%"></span></div></li>`).join("")}</ul>`;

    // Week calendar
    const ws = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; })();
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(ws); d.setDate(ws.getDate() + i); return d; });
    const isoDays = days.map((d) => d.toLocaleDateString("en-CA"));
    // v62: the "This week" box shows the same items as the calendar (events and QA/QC inspections), no tasks
    const WK_LANES = [["Meetings", (t) => t === "Meeting" || t === "Training"], ["Site walks and visits", (t) => /Site|Client visit/.test(t)], ["Inspections", (t) => /Inspection|Testing/.test(t)], ["Other", () => true]];
    const evs = [];
    navVisible(u, "schedule") && scheduleItems(u).filter((x) => isoDays.includes(x.d) && !x.cancelled && (x.mine || !x.pid || pids.has(x.pid))).forEach((x) => {
      const lane = WK_LANES.findIndex(([, f]) => f(String(x.type || "")));
      evs.push({ lane, d: x.d, cls: x.kind === "event" ? "evt t-" + (EV_CLS[x.type] || "other") : "insp", t: (x.time ? x.time + " " : "") + x.title, s: x.pid ? projLabel(x.pid) : x.label, done: x.done, go: x.go || (() => go("schedule")) });
    });
    const week = `<div class="week-scroll"><div class="week"><div></div>${days.map((d) => `<div class="dh ${d.toLocaleDateString("en-CA") === today() ? "today" : ""}">${esc(d.toLocaleDateString("en-GB", { weekday: "short" }))}<b>${d.getDate()}</b></div>`).join("")}
      ${WK_LANES.map(([l], li) => `<div class="lane-label">${l}</div>${isoDays.map((d) => `<div class="cell">${evs.filter((e) => e.lane === li && e.d === d).map((e) => `<button class="ev ${e.cls} ${d < today() && !e.done && e.cls === "insp" ? "late" : ""}" data-act="${act(e.go)}"><b>${esc(e.t)}</b>${esc(e.s)}</button>`).join("")}</div>`).join("")}`).join("")}</div></div>`;

    const approvals = `<ul class="ship">${pend.slice().sort((a, b) => waitDays(b) - waitDays(a)).slice(0, 5).map((r) => { const w = Math.floor(waitDays(r)); return `<li data-act="${act(() => openRequest(r))}"><span class="ic">${svgI(reqIcon(r.type))}</span><span><b>${esc(r.title)}</b><small>Step ${r.step_index + 1}/${r.steps.length} · ${esc(waitingOn(r).split(",")[0])} · <span class="${w > 2 ? "dn" : ""}">${w}d</span></small></span></li>`; }).join("") || '<li><span></span><span>Nothing waiting</span></li>'}</ul>`;

    const days7 = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (6 - i) * 86400000).toLocaleDateString("en-CA"));
    const pcards = `<div class="pcards">${projs.map((p) => { const L = costLinesOf(p.id); const cu = pct(sum(L, (l) => l.actual), sum(L, (l) => l.budget));
      return `<button class="pcard" data-act="${act(() => openProject(p))}"><span class="code">${esc(p.code)} · ${esc(p.location || "")} · ${esc(staffName(p.pm_id))}</span><h3>${esc(p.name)}</h3>
        <div class="mini"><span>Progress</span>${bar(p.progress)}<b>${esc(p.progress)}%</b></div>
        <div class="mini"><span>Cost used</span>${bar(cu, cu > Number(p.progress) + 10)}<b>${cu}%</b></div>
        <div class="mini"><span>Reports</span><span class="dots7">${days7.map((d) => `<i class="${db.daily_reports.some((r) => r.project_id === p.id && r.report_date === d) ? "y" : ""}"></i>`).join("")}</span><b>${db.daily_reports.filter((r) => r.project_id === p.id && days7.includes(r.report_date)).length}/7</b></div></button>`; }).join("")}</div>`;
    const flagged = db.purchase_orders.filter((p) => p.split_flag && pids.has(p.project_id));
    const adminActs = db.audit_log.filter((a) => /permission|assigned|removed/i.test(a.summary + a.action)).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 4);
    const mon = today().slice(0, 7);
    const monthSite = db.daily_reports.filter((d) => d.kind !== "Design" && String(d.report_date).slice(0, 7) === mon && inScope(u, d.project_id));
    const lateBy = {}; monthSite.filter((d) => d.late).forEach((d) => { lateBy[d.author_id] = (lateBy[d.author_id] || []).concat([d]); });
    const awayN = monthSite.filter((d) => d.loc_status === "Away from site" || d.loc_status === "No location");
    const lateHtml = `<h4 style="margin-top:0">Late morning reports this month <small class="muted">(after ${LATE_AT})</small></h4>${Object.keys(lateBy).length ? `<ul class="todo">${Object.entries(lateBy).sort((a, b) => b[1].length - a[1].length).map(([id, list]) => `<li data-act="${act(() => openDaily(list[0]))}"><span class="kind late-k">${list.length}×</span><b>${esc(staffName(id))}</b><small>last: ${fmtDate(list[0].report_date)} sent ${esc(timeOf(list[0].submitted_at))}</small></li>`).join("")}</ul>` : '<p class="muted small">None. Everyone reported on time.</p>'}
      <h4>Reports not sent from site this month</h4>${awayN.length ? `<ul class="todo">${awayN.map((d) => `<li data-act="${act(() => openDaily(d))}"><span class="kind late-k">GPS</span><b>${esc(staffName(d.author_id))} · ${esc(repLabel(d))}</b><small>${esc(d.loc_status)}${d.distance_m ? " · " + fmtDist(d.distance_m) : ""}${d.loc_note ? " · " + esc(d.loc_note) : ""}</small></li>`).join("")}</ul>` : '<p class="muted small">None.</p>'}`;
    const checks = lateHtml + `<h4>Possible split orders</h4>${flagged.length ? `<ul class="todo">${flagged.map((p) => `<li data-act="${act(() => openPO(p))}"><span class="kind">PO</span><b>${esc(p.po_no + " " + p.description)}</b><small>${esc(supplierName(p.supplier_id))} · ${money(p.amount)}</small></li>`).join("")}</ul>` : '<p class="muted small">None flagged.</p>'}
      <h4>Permission changes</h4>${adminActs.length ? `<ul class="hist">${adminActs.map((a) => `<li><small>${fmtDate(a.at)} · ${esc(staffName(a.actor_id))}</small><br>${esc(a.summary)}</li>`).join("")}</ul>` : '<p class="muted small">None.</p>'}`;

    // Site progress with the latest reports and photos, and today's daily report check
    const latestSite = (pid) => { const rs = db.daily_reports.filter((d) => d.kind !== "Design" && d.project_id === pid).sort((a, b) => String(b.report_date).localeCompare(String(a.report_date))); return rs.length ? rs.filter((d) => d.report_date === rs[0].report_date).sort((a, b) => String(b.submitted_at || "").localeCompare(String(a.submitted_at || ""))) : []; };
    const siteProgress = `<div class="sp">${projs.map((p) => { const rs = latestSite(p.id), ph = rs.flatMap(reportPhotos), d0 = rs[0];
      return `<div class="sp-row"><button class="sp-head" data-act="${act(() => openProject(p))}"><b>${esc(p.code)}</b> ${esc(p.name)}<small>${esc(p.location || "")} · ${esc(staffName(p.pm_id))}</small></button>
        <div class="sp-prog">${bar(p.progress)}<b>${esc(p.progress)}%</b></div>
        <div class="sp-rep">${d0 ? `<button class="sp-txt" data-act="${act(() => openDaily(d0))}"><span class="${d0.report_date === today() ? "up" : "dn"}">${d0.report_date === today() ? "Today" : fmtDate(d0.report_date)}</span> · ${esc([...new Set(rs.map((r) => r.session || "End of day"))].join(" + "))} · ${esc([...new Set(rs.map((r) => staffName(r.author_id).split(" ").slice(-1)[0]))].join(", "))} · ${esc(Math.max(...rs.map((r) => Number(r.manpower) || 0)))} workers<br>${esc(String((rs.find((r) => r.session !== "Morning") || d0).work_done || d0.plan || "").replace(/\n/g, " · ").slice(0, 110))}${rs.some((r) => r.issues) ? ' <span class="late">issue</span>' : ""}</button>` : '<span class="muted small">No site report yet</span>'}</div>
        <div class="sp-ph">${gallery(ph.slice(0, 3), "small")}${ph.length > 3 ? `<small>+${ph.length - 3}</small>` : ""}</div></div>`; }).join("")}</div>`;
    const sExp = siteExpected(u), dExp = designExpected();
    const reportCheck = `<div class="rc"><div class="rc-h"><span>Site engineers</span><b>${sExp.filter((x) => x.done).length}/${sExp.length}</b></div>${bar(pct(sExp.filter((x) => x.done).length, sExp.length))}
        <ul class="rc-l">${sExp.map((x) => `<li class="${x.done ? "ok" : "no"}" ${x.done ? `data-act="${act(() => openDaily(x.done))}"` : ""}>${x.done ? "✓" : "–"} ${esc(staffName(x.m.staff_id))} <small>${esc(projLabel(x.m.project_id))}${x.rs.length ? " · " + x.rs.map((r) => r.session || "End of day").join(", ") + " · " + sum(x.rs, (r) => reportPhotos(r).length) + " photos" : " · not sent"}</small></li>`).join("")}</ul>
      <div class="rc-h"><span>Designers</span><b>${dExp.filter((x) => x.done).length}/${dExp.length}</b></div>${bar(pct(dExp.filter((x) => x.done).length, dExp.length))}
        <ul class="rc-l">${dExp.map((x) => `<li class="${x.done ? "ok" : "no"}" ${x.done ? `data-act="${act(() => openDaily(x.done))}"` : ""}>${x.done ? "✓" : "–"} ${esc(x.s.name)} <small>${x.done ? sum(x.done.entries || [], (e) => e.hours) + " h · " + esc((x.done.entries || [])[0] ? x.done.entries[0].label.split(" ").slice(0, 3).join(" ") : "") : "not sent"}</small></li>`).join("")}</ul></div>`;
    const head = (title, route, extra) => `<div class="card-head"><h2>${esc(title)}</h2>${extra || ""}${route ? `<a class="link" href="#${route}">View all</a>` : ""}</div>`;
    // one box with tabs; switching a tab only shows another part of the box (no redraw, the map keeps its place)
    const dTab = (key, title, panes, cls) => {
      const tb = (state.dashTab = state.dashTab || {}), cur = Math.min(tb[key] || 0, panes.length - 1);
      return `<section class="card ${cls} tcard" data-tabs="${key}"><div class="card-head"><h2>${esc(title)}</h2><div class="ttabs" role="tablist">${panes.map(([l], n) => `<button role="tab" aria-selected="${n === cur}" class="${n === cur ? "on" : ""}" data-act="${act((e, el) => { tb[key] = n; const c = el.closest(".tcard"); c.querySelectorAll(".ttabs button").forEach((b, m) => { b.classList.toggle("on", m === n); b.setAttribute("aria-selected", m === n); }); c.querySelectorAll(".tpane").forEach((p, m) => p.hidden = m !== n); })}">${esc(l)}</button>`).join("")}</div></div>
        ${panes.map(([, html, route], n) => `<div class="tpane"${n === cur ? "" : " hidden"}>${html}${route ? `<div class="tlink"><a class="link" href="#${route}">View all</a></div>` : ""}</div>`).join("")}</section>`;
    };
    return `<h1>Dashboard</h1><p class="muted">Welcome back, ${esc(u.name.split(" ").slice(-1)[0])}. Here's what is happening on ${hasTag(u, "MD") || !projectScope(u) ? "GID projects" : "your projects"} today.</p>
      ${annBanners(u)}
      ${kpis}
      <div class="dash">
        <section class="card c12 mapcard">${head("Projects map · live", "projects")}${projectMap(projs)}</section>
        ${dTab("req", "Requests", [["Waiting", approvals, "requests"], ["Recent", recentHtml, "requests"]], "c4 eq")}
        <section class="card c4 eq">${head("Daily reports today", "daily")}${reportCheck}</section>
        <section class="card c4 eq">${head("Checks for the MD", null)}${checks}</section>
        ${dTab("sites", "Sites and projects", [["Progress", siteProgress, "daily"], ["This week", week, "schedule"], ["Projects", pcards, "projects"], ...(svrAccess(u) ? [["Site visits", svrDashBody(), "svr"]] : [])], "c12")}
        ${arap}
        <section class="card c4">${head("Spend by category", "cost")}${dn}</section>
        ${scurveBox(u, projs)}
        <section class="card c8">${head("Stock status", "stock")}${stockCategoryTable()}</section>
        <section class="card dark c4"><div class="card-head"><h2>Stock overview</h2><a class="link" href="#stock" style="color:var(--accent-2)">Open</a></div>${stockDark}</section>
      </div>`;
  };

  // ---------- SCHEDULE & MEETINGS (v22) ----------
  // One diary for everyone: events people plan (meetings, inspections, site visits, claim dates…), Cambodia's public holidays,
  // and the dated items of every other module (task due dates, IPC steps, VO dates, deliveries, tests, handover, leave…) that the person may see.
  // v62 (asked by Jack): the calendar holds only events people plan (and QA/QC inspections, public holidays); old types stay readable
  const EV_TYPES = ["Meeting", "Site walk", "Inspection", "Client visit", "Testing & commissioning", "Handover", "Training", "Other"];
  const EV_CLS = { Meeting: "meet", Inspection: "insp", "Site walk": "site", "Site visit": "site", "Client visit": "claim", "Testing & commissioning": "insp", Handover: "dead", "Progress claim": "claim", Deadline: "dead", Training: "train", Other: "other" };
  const DEPT_ORDER = ["EXEC", "PM", "SITE", "DESIGN", "ENG", "QS", "FIN", "ADMIN"];
  const p2_ = (n) => String(n).padStart(2, "0");
  const isoOf = (d) => d.getFullYear() + "-" + p2_(d.getMonth() + 1) + "-" + p2_(d.getDate()); // local (Phnom Penh) calendar date
  const dOf = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
  const isoAdd = (iso, n) => { const d = dOf(iso); d.setDate(d.getDate() + n); return isoOf(d); };
  const isoAddMonths = (iso, n) => { const d = dOf(iso); d.setMonth(d.getMonth() + Number(n || 0)); return isoOf(d); };
  const weekStartOf = (iso) => isoAdd(iso, -((dOf(iso).getDay() + 6) % 7)); // Monday
  const wdShort = (iso) => dOf(iso).toLocaleDateString("en-GB", { weekday: "short" });
  const isSunday = (iso) => dOf(iso).getDay() === 0;
  const holidaysOn = (iso) => (db.holidays || []).filter((h) => String(h.date).slice(0, 10) === iso);
  const holName = (h) => (window.I18N && I18N.lang === "km" && h.name_km) || h.name;
  const evAttendees = (e) => (Array.isArray(e.attendees) ? e.attendees : []);
  // Admins of the diary: they see and manage every event
  const seesAllEvents = (u) => hasTag(u, "MD") || isSysAdmin(u) || hasTag(u, "BACKUPADMIN");
  const canHolidays = (u) => hasTag(u, "HR") || isSysAdmin(u) || hasTag(u, "BACKUPADMIN");
  const canAddEvent = (u) => can(u, "schedule", "own");
  // A person "belongs" to a project when they are its PM or on its team
  const belongsTo = (u, pid) => { const p = byId("projects", pid); return !!pid && ((p && p.pm_id === u.id) || db.project_members.some((m) => m.project_id === pid && m.staff_id === u.id)); };
  function canSeeEvent(u, e) {
    if (!u || !e) return false;
    return seesAllEvents(u) || e.organiser_id === u.id || e.created_by === u.id || evAttendees(e).includes(u.id) || belongsTo(u, e.project_id);
  }
  function canEditEvent(u, e) {
    if (!u || !e) return false;
    return e.organiser_id === u.id || e.created_by === u.id || can(u, "schedule", "admin") || (!!e.project_id && (byId("projects", e.project_id) || {}).pm_id === u.id && can(u, "schedule", "edit"));
  }
  // May this person open the record an event is linked to? Same rule as the record's own module (money modules need full view).
  function canOpenLink(u, tbl, r) {
    const mod = NOTE_MODULE[tbl]; if (!u || !r || !mod) return false;
    const pid = tbl === "projects" ? r.id : r.project_id;
    if (!navVisible(u, mod) || !inScope(u, pid)) return false;
    if (seesAll(u, mod)) return true;
    if (["cost", "finance", "vo", "subs"].includes(mod)) return false;
    return ["requester_id", "assignee_id", "author_id", "raised_by", "created_by", "owner_id", "inspector_id", "pm_id"].some((k) => r[k] === u.id);
  }
  const evTime = (e) => e.all_day || !e.start_time ? "All day" : e.start_time + (e.end_time ? "–" + e.end_time : "");

  // Every dated item the person may see, from the events table and from the other modules
  function linkedItems(u) {
    const out = [];
    const ok = (mod, pid, who) => navVisible(u, mod) && inScope(u, pid) && (seesAll(u, mod) || (who || []).includes(u.id));
    const add = (o) => { if (o.d && /^\d{4}-\d{2}-\d{2}/.test(String(o.d))) { o.d = String(o.d).slice(0, 10); out.push(o); } };
    const L = (mod, cls, type, label, title, pid, who, go, d, extra) => add(Object.assign({ kind: "link", mod, cls, type, label, title, pid: pid || "", mine: (who || []).includes(u.id), go, d }, extra || {}));
    for (const p of db.projects) {
      if (!navVisible(u, "projects") || !inScope(u, p.id)) continue;
      const w = [p.pm_id], g = () => openProject(p), x = { tbl: "projects", rid: p.id };
      L("projects", "m-proj", "Deadline", "Project start", projFull(p.id), p.id, w, g, p.start_date, x);
      L("projects", "m-proj", "Deadline", "Planned finish", projFull(p.id), p.id, w, g, p.end_date, x);
      if (p.handover_date) { L("projects", "m-proj", "Deadline", "Handover to client", projFull(p.id), p.id, w, g, p.handover_date, x);
        if (Number(p.dlp_months) > 0) L("projects", "m-proj", "Deadline", "Defects liability ends", projFull(p.id), p.id, w, g, isoAddMonths(p.handover_date, p.dlp_months), x); }
    }
    db.tasks.filter((t) => t.status !== "Done").forEach((t) => { const w = [t.assignee_id, t.created_by]; if (ok("projects", t.project_id, w) || isPMof(u, t.project_id) && navVisible(u, "projects") && inScope(u, t.project_id)) L("projects", "m-task", "Deadline", "Task due", t.title, t.project_id, [t.assignee_id], () => openTask(t), t.due_date, { tbl: "tasks", rid: t.id }); });
    db.documents.filter((x) => ["Draft", "In review"].includes(x.status)).forEach((x) => { if (ok("docs", x.project_id, [x.owner_id])) L("docs", "m-docs", "Deadline", "Drawing due", x.doc_no + " " + x.title, x.project_id, [x.owner_id], () => openDoc(x), x.due_date, { tbl: "documents", rid: x.id }); });
    db.claims.forEach((c) => { if (!ok("cost", c.project_id, [])) return; (c.history || []).forEach((h) => L("cost", "m-cost", "Progress claim", claimRef(c) + " · " + h.action, projFull(c.project_id) + " · " + (c.period || ""), c.project_id, [h.by], () => openClaim(c), dateInPP(h.at), { tbl: "claims", rid: c.id })); });
    db.invoices.filter((i) => i.status !== "Paid").forEach((i) => { if (ok("finance", i.project_id, [])) L("finance", "m-fin", "Deadline", i.direction === "Receivable" ? "Client payment due" : "Bill due", i.inv_no + " " + i.party, i.project_id, [], () => openInvoice(i), i.due_date); });
    db.inspections.forEach((i) => { if (ok("qaqc", i.project_id, [i.inspector_id])) L("qaqc", "m-qa", "Inspection", "QA/QC inspection", i.title, i.project_id, [i.inspector_id], () => openInspection(i), i.insp_date, { done: i.result !== "Open", tbl: "inspections", rid: i.id }); });
    db.defects.filter((f) => f.status === "Open").forEach((f) => { if (ok("qaqc", f.project_id, [f.assigned_to, f.raised_by])) L("qaqc", "m-qa", "Deadline", "Defect fix by", f.description, f.project_id, [f.assigned_to], () => openDefect(f), f.due_date, { tbl: "defects", rid: f.id }); });
    db.safety.forEach((x) => { if (ok("safety", x.project_id, [x.reported_by])) L("safety", "m-safe", "Other", "Safety · " + x.rec_type, x.description, x.project_id, [x.reported_by], () => openSafety(x), x.rec_date); });
    db.variations.forEach((v) => { if (!ok("vo", v.project_id, [v.raised_by])) return; L("vo", "m-vo", "Other", "Variation raised", v.vo_no + " " + v.title, v.project_id, [v.raised_by], () => openVO(v), v.asked_date, { tbl: "variations", rid: v.id });
      (v.history || []).filter((h) => ["Sent to client", "Client approved"].includes(h.action)).forEach((h) => L("vo", "m-vo", "Other", "Variation · " + h.action, v.vo_no + " " + v.title, v.project_id, [h.by], () => openVO(v), dateInPP(h.at), { tbl: "variations", rid: v.id })); });
    db.sub_payments.forEach((x) => { const k = byId("sub_contracts", x.contract_id); if (!k || !ok("subs", k.project_id, [])) return; L("subs", "m-subs", "Progress claim", "Subcontractor claim " + x.pc_no, ((byId("subcontractors", k.sub_id) || {}).name || ""), k.project_id, [], () => openPayment(x), x.period_to, { tbl: "sub_payments", rid: x.id }); });
    db.sub_contracts.forEach((k) => { if (!ok("subs", k.project_id, [])) return; const sc = byId("subcontractors", k.sub_id) || {}; L("subs", "m-subs", "Deadline", "Subcontract ends", (sc.name || "") + " · " + k.scope, k.project_id, [], () => openSub(sc), k.end_date); });
    db.subcontractors.filter((s) => s.status === "Active").forEach((s) => { if (ok("subs", "", [])) L("subs", "m-subs", "Deadline", "Insurance ends", s.name, "", [], () => openSub(s), s.insurance_until); });
    db.tests.forEach((t) => { if (!ok("handover", t.project_id, [t.tested_by])) return; L("handover", "m-hand", "Inspection", "Test " + t.test_no, t.system + " · " + (t.location || ""), t.project_id, [t.tested_by], () => openTest(t), t.test_date, { done: t.result !== "Open", tbl: "tests", rid: t.id });
      if (t.calib_until) L("handover", "m-hand", "Deadline", "Instrument calibration ends", (t.instrument || "") + " " + (t.instrument_sn || ""), t.project_id, [t.tested_by], () => openTest(t), t.calib_until); });
    db.handover_items.filter((h) => h.status === "Pending").forEach((h) => { if (ok("handover", h.project_id, [])) L("handover", "m-hand", "Deadline", "Handover item due", h.title, h.project_id, [], () => go("handover"), h.due_date); });
    db.warranties.forEach((w) => { if (ok("handover", w.project_id, [])) L("handover", "m-hand", "Deadline", "Warranty ends", w.item, w.project_id, [], () => go("handover"), w.end_date); });
    if (svrAccess(u)) db.site_visits.forEach((v) => { const w = split(v.visited_by).concat([v.author_id]);
      L("svr", "m-svr", "Site visit", "Site visit (SVR)", v.svr_no + " · " + v.client, v.project_id, w, () => openSvr(v), v.visit_date, { time: v.time_from || "", tbl: "site_visits", rid: v.id });
      if (["Lead", "Quoted"].includes(v.status)) { if (v.quote_due) L("svr", "m-svr", "Deadline", "Quotation due", v.svr_no + " · " + v.client, "", w, () => openSvr(v), v.quote_due);
        (v.actions || []).filter((a) => !a.done && a.by).forEach((a) => L("svr", "m-svr", "Deadline", "Site visit action", a.action, "", [a.who], () => openSvr(v), a.by)); } });
    db.purchase_orders.forEach((po) => { const rq = byId("requests", po.request_id), w = [rq && rq.requester_id, po.delivered_by].filter(Boolean); if (!ok("procurement", po.project_id, w)) return;
      if (po.delivered_at) L("procurement", "m-proc", "Other", "Delivered", po.po_no + " " + po.description, po.project_id, w, () => openPO(po), dateInPP(po.delivered_at));
      else if (po.status === "Ordered" && rq && rq.needed_by) L("procurement", "m-proc", "Deadline", "Delivery expected", po.po_no + " " + po.description, po.project_id, w, () => openPO(po), rq.needed_by); });
    db.requests.forEach((r) => {
      const who = [r.requester_id].concat(r.status === "Pending" ? approversFor(r) : []), mayOpen = who.includes(u.id) || hasTag(u, "HR") || seesAll(u, "requests") && inScope(u, r.project_id);
      if (r.type === "Leave" && ["Approved", "Pending"].includes(r.status)) {
        // who is away is shown to everyone (no reason); a leave still waiting only to the people concerned
        if (r.status === "Pending" && !mayOpen) return;
        const n = Math.max(1, Math.ceil(Number(r.leave_days) || 1));
        for (let i = 0, d = r.needed_by; i < n && d; i++, d = isoAdd(d, 1)) L("requests", "m-leave", "Other", r.status === "Approved" ? "On leave" : "Leave asked", staffName(r.requester_id), "", [r.requester_id], mayOpen ? () => openRequest(r) : null, d, { company: true });
      } else if (r.type === "Overtime" && r.status !== "Rejected") {
        if (mayOpen || isPMof(u, r.project_id) && navVisible(u, "requests")) L("requests", "m-req", "Other", r.status === "Approved" ? "Overtime" : "Overtime asked", staffName(r.requester_id) + (r.project_id ? " · " + projFull(r.project_id) : ""), r.project_id, [r.requester_id], () => openRequest(r), r.needed_by);
      } else if (r.status === "Pending" && r.needed_by && (who.includes(u.id) || seesAll(u, "requests") && inScope(u, r.project_id))) L("requests", "m-req", "Deadline", "Needed by", r.ref_no + " " + r.title, r.project_id, who, () => openRequest(r), r.needed_by);
    });
    return out;
  }
  // v62 (asked by Jack): no tasks on the calendar; from other pages only QA/QC inspections, drawing due dates, leave days and site visits
  const CAL_LINKED = (x) => (x.mod === "qaqc" && x.type === "Inspection") || (x.mod === "docs" && x.label === "Drawing due") || x.cls === "m-leave" || (x.mod === "svr" && x.type === "Site visit");
  function scheduleItems(u) {
    const ev = db.events.filter((e) => canSeeEvent(u, e)).map((e) => ({ kind: "event", ev: e, d: String(e.date || "").slice(0, 10), type: e.type, cls: "t-" + (EV_CLS[e.type] || "other"), label: e.type, title: e.title,
      pid: e.project_id || "", time: e.all_day ? "" : e.start_time || "", mine: e.organiser_id === u.id || e.created_by === u.id || evAttendees(e).includes(u.id), done: e.status !== "Planned", cancelled: e.status === "Cancelled", go: () => openEvent(e) }));
    // an event made from a record (link) already shows that record: the record's own date item on the same day is not repeated
    const linked = new Set(db.events.filter((e) => e.link_module && e.status !== "Cancelled" && canSeeEvent(u, e)).map((e) => e.link_module + ":" + e.link_id + ":" + String(e.date).slice(0, 10)));
    return ev.concat(linkedItems(u).filter((x) => CAL_LINKED(x) && !linked.has((x.tbl || "") + ":" + (x.rid || "") + ":" + x.d)));
  }
  function schedFilter(u, items) {
    const sc = state.tab.schedScope || "projects", ty = state.tab.schedType || "";
    return items.filter((x) => {
      if (state.project && x.pid !== state.project) return false;
      if (ty === "linked" ? x.kind !== "link" : ty && x.type !== ty) return false;
      if (sc === "mine") return x.mine;
      if (sc === "projects") return x.mine || x.company || (x.pid ? belongsTo(u, x.pid) : x.kind === "link");
      return true;
    }).sort((a, b) => a.d.localeCompare(b.d) || (a.kind === "event" ? 0 : 1) - (b.kind === "event" ? 0 : 1) || String(a.time || "").localeCompare(String(b.time || "")));
  }
  const schedItemHtml = (x) => `<li class="sch-it ${x.kind === "link" ? "lnk " + x.cls : x.cls}${x.cancelled ? " cxl" : ""}${x.done && !x.cancelled ? " done" : ""}" ${x.go ? `data-act="${act(x.go)}"` : ""}>
      <span class="sch-tm">${x.kind === "event" ? esc(evTime(x.ev)) : x.time ? esc(x.time) : ""}</span>
      <span class="sch-body"><span class="sch-k">${esc(x.label)}</span>${x.kind === "link" ? `<span class="sch-mod">${esc(MODULE_NAMES[x.mod] || "")}</span>` : ""}${x.cancelled ? `<span class="tag bad">Cancelled</span>` : x.kind === "event" && x.ev.status === "Done" ? `<span class="tag ok">Done</span>` : ""}
        <b>${esc(x.title)}</b><small>${esc([x.pid ? projFull(x.pid) : "", x.kind === "event" ? x.ev.location : "", x.kind === "event" && evAttendees(x.ev).length ? evAttendees(x.ev).length + " people" : ""].filter(Boolean).join(" · "))}</small></span></li>`;
  const holRow = (h) => `<li class="sch-it hol"><span class="sch-tm">All day</span><span class="sch-body"><span class="sch-k">Public holiday</span><b>${esc(holName(h))}</b></span></li>`;
  function dayList(u, iso, items, opts) {
    opts = opts || {};
    const hol = holidaysOn(iso), list = items.filter((x) => x.d === iso);
    const head = opts.head ? `<div class="sch-dh${hol.length ? " hol" : ""}${isSunday(iso) ? " sun" : ""}"><b>${esc(wdShort(iso))} · ${fmtDate(iso)}</b>${iso === today() ? `<span class="tag order">Today</span>` : ""}${opts.add && canAddEvent(u) ? btn("Add", () => eventForm(u, null, { date: iso }), "small") : ""}</div>` : "";
    if (!hol.length && !list.length && opts.skipEmpty) return "";
    return head + `<ul class="sch-list">${hol.map(holRow).join("")}${list.map(schedItemHtml).join("")}${!hol.length && !list.length ? `<li class="sch-none">Nothing planned.</li>` : ""}</ul>`;
  }
  const typeCount = (list, t) => list.filter((x) => x.type === t && !x.cancelled).length;
  function schedTodayCard(u, items) {
    const t = today(), list = items.filter((x) => x.d === t), hol = holidaysOn(t), tomHol = holidaysOn(isoAdd(t, 1));
    const c = (label, n, cls) => `<div class="sch-cnt ${cls}"><b>${n}</b><span>${label}</span></div>`;
    return `<section class="card sch-today"><div class="card-head"><h2>Today</h2><span class="muted">${esc(wdShort(t))} · ${fmtDate(t)}</span></div>
      ${hol.length ? `<div class="sch-holbar">${svgI("schedule")}<span><b>${esc(hol.map(holName).join(" · "))}</b><small>Public holiday</small></span></div>` : ""}
      ${!hol.length && tomHol.length ? `<div class="sch-holbar soon">${svgI("schedule")}<span><b>${esc(tomHol.map(holName).join(" · "))}</b><small>Tomorrow is a public holiday</small></span></div>` : ""}
      <div class="sch-cnts">${c("Meetings", typeCount(list, "Meeting"), "t-meet")}${c("Inspections", typeCount(list, "Inspection") + typeCount(list, "Testing & commissioning"), "t-insp")}${c("Site walks and visits", typeCount(list, "Site walk") + typeCount(list, "Site visit") + typeCount(list, "Client visit"), "t-site")}${c("Other", list.filter((x) => !x.cancelled).length - ["Meeting", "Inspection", "Testing & commissioning", "Site walk", "Site visit", "Client visit"].reduce((n, t) => n + typeCount(list, t), 0), "t-dead")}</div></section>`;
  }
  function monthView(u, items) {
    const t = today(), mon = state.tab.schedMonth || t.slice(0, 7), first = mon + "-01", sel = state.tab.schedDay || (t.slice(0, 7) === mon ? t : first);
    const start = weekStartOf(first), mStart = dOf(first), title = mStart.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    const shift = (n) => { const d = dOf(first); d.setMonth(d.getMonth() + n); state.tab.schedMonth = isoOf(d).slice(0, 7); state.tab.schedDay = state.tab.schedMonth === t.slice(0, 7) ? t : state.tab.schedMonth + "-01"; renderKeep(); };
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = isoAdd(start, i); if (i === 35 && d.slice(0, 7) !== mon) break;
      const hol = holidaysOn(d), list = items.filter((x) => x.d === d), other = d.slice(0, 7) !== mon;
      const cls = ["cal-d", other ? "other" : "", d === t ? "today" : "", hol.length ? "hol" : "", isSunday(d) ? "sun" : "", d === sel ? "sel" : ""].filter(Boolean).join(" ");
      cells.push(`<button type="button" class="${cls}" data-date="${d}" aria-label="${esc(fmtDate(d))}${hol.length ? " · " + esc(hol[0].name) : ""}" data-act="${act(() => { state.tab.schedDay = d; if (other) state.tab.schedMonth = d.slice(0, 7); renderKeep(); const p = document.querySelector(".sch-day"); if (p && window.innerWidth <= 640) p.scrollIntoView({ block: "start", behavior: "smooth" }); })}">
        <span class="cal-n">${dOf(d).getDate()}</span>${hol.length ? `<span class="cal-h">${esc(holName(hol[0]))}</span>` : ""}
        <span class="cal-chips">${list.slice(0, 3).map((x) => `<i class="chip ${x.kind === "link" ? "lnk " + x.cls : x.cls}${x.cancelled ? " cxl" : ""}">${esc(x.title)}</i>`).join("")}${list.length > 3 ? `<i class="chip more">+${list.length - 3}</i>` : ""}</span></button>`);
    }
    const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    return `<div class="sch-month"><section class="card sch-cal"><div class="cal-bar"><button type="button" class="icon" aria-label="Previous month" data-act="${act(() => shift(-1))}">‹</button><h2>${esc(title)}</h2><button type="button" class="icon" aria-label="Next month" data-act="${act(() => shift(1))}">›</button>
        <button type="button" class="btn small" data-act="${act(() => { state.tab.schedMonth = t.slice(0, 7); state.tab.schedDay = t; renderKeep(); })}">Today</button></div>
      <div class="cal-grid">${wd.map((w) => `<div class="cal-wd${w === "Sun" ? " sun" : ""}">${w}</div>`).join("")}${cells.join("")}</div>
      <div class="cal-key"><span><i class="k hol"></i>Public holiday</span><span><i class="k t-meet"></i>Meeting</span><span><i class="k t-insp"></i>Inspection</span><span><i class="k t-site"></i>Site visit</span><span><i class="k t-claim"></i>Progress claim</span><span><i class="k t-dead"></i>Deadline</span><span><i class="k lnk"></i>From other modules</span></div></section>
      <section class="card sch-day">${dayList(u, sel, items, { head: true, add: true })}</section></div>`;
  }
  function agendaView(u, items) {
    const t = today(), tom = isoAdd(t, 1), ws = weekStartOf(t), nextWs = isoAdd(ws, 7);
    const range = (a, b) => { const out = []; for (let d = a; d <= b; d = isoAdd(d, 1)) out.push(d); return out; };
    const sec = (title, days, skip) => { const html = days.map((d) => dayList(u, d, items, { head: true, add: true, skipEmpty: skip })).join(""); return `<section class="card sch-sec"><h2>${esc(title)}</h2>${html || `<p class="muted small">Nothing planned.</p>`}</section>`; };
    const rest = range(isoAdd(tom, 1), isoAdd(ws, 6));
    return sec("Today", [t]) + sec("Tomorrow", [tom]) + (rest.length ? sec("This week", rest, true) : "") + sec("Next week", range(rest.length ? nextWs : isoAdd(tom, 1), isoAdd(nextWs, 6)), true);
  }
  function holidaysView(u) {
    const years = [...new Set((db.holidays || []).map((h) => Number(h.year) || Number(String(h.date).slice(0, 4))))].sort();
    const rows = (y) => db.holidays.filter((h) => String(h.date).slice(0, 4) === String(y)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const add = canHolidays(u) ? btn("Add holiday", () => holidayForm(u), "primary") : "";
    return `<div class="sec-h"><p class="muted small" style="margin:0">Official public holidays of the Kingdom of Cambodia (shown in red on the calendar). Lunar dates can move: HR updates them when the government announces the year's list.</p><span class="grow"></span>${add}</div>
      ${years.map((y) => `<section class="card"><div class="card-head"><h2>${y}</h2><span class="count">${rows(y).length}</span></div><div class="tscroll">${table([{ label: "Date", get: (h) => `<b>${esc(wdShort(String(h.date).slice(0, 10)))} · ${fmtDate(h.date)}</b>` },
        { label: "Holiday", get: (h) => esc(h.name) }, { label: "Khmer", get: (h) => `<span class="km-txt">${esc(h.name_km || "")}</span>` }], rows(y), canHolidays(u) ? (h) => holidayForm(u, h) : null)}</div></section>`).join("") || empty("No public holidays yet.")}`;
  }
  function holidayForm(u, h) {
    const isNew = !h; h = h || {};
    formModal(isNew ? "Add public holiday" : "Edit public holiday", [
      { name: "date", label: "Date", type: "date", required: true, value: String(h.date || today()).slice(0, 10) },
      { name: "name", label: "Holiday name (English)", required: true, value: h.name || "" },
      { name: "name_km", label: "Holiday name (Khmer)", value: h.name_km || "" }
    ], async (v) => {
      if (db.holidays.some((x) => x.id !== h.id && String(x.date).slice(0, 10) === v.date && String(x.name).trim().toLowerCase() === v.name.trim().toLowerCase())) throw new Error("This holiday is already in the list for that date.");
      const row = { date: v.date, name: v.name.trim(), name_km: v.name_km.trim(), year: Number(v.date.slice(0, 4)) };
      if (!canHolidays(me())) throw new Error("Only HR or the System Admin can change public holidays."); if (isNew) await save("holidays", row, "Public holiday added: " + row.name + " · " + fmtDate(row.date)); else await patch("holidays", h.id, row, "Public holiday changed: " + row.name + " · " + fmtDate(row.date));
      toast("Saved");
    }, isNew ? "Add holiday" : "Save changes", { extraHtml: isNew ? "" : `<div class="form-actions" style="justify-content:flex-start;margin-top:0">${btn("Remove holiday", async () => { if (!canHolidays(me())) throw new Error("Only HR or the System Admin can change public holidays."); if (!confirm("Remove " + h.name + " (" + fmtDate(h.date) + ") from the public holidays?")) return; await Store.remove("holidays", h.id); await log("Removed", "holidays", h.id, "Public holiday removed: " + h.name + " · " + fmtDate(h.date)); closeModal(); render(); toast("Removed"); }, "danger")}</div>` });
  }

  // ----- attendee picker: search, grouped by department, select a whole department -----
  function peoplePicker(sel, label) {
    const people = staffNow(), deptOf = (s) => { const g = groupsOf(s)[0]; return DEPT_ORDER.includes(g) ? g : "ADMIN"; };
    const groups = DEPT_ORDER.map((g) => [g, people.filter((s) => deptOf(s) === g).sort((a, b) => a.name.localeCompare(b.name))]).filter((x) => x[1].length);
    const kmD = (g) => (window.I18N && I18N.km ? I18N.km(DEPT_NAME[g]) || "" : "");
    return `<div class="field pp" data-pp><span>${esc(label || "Attendees")}</span>
      <div class="pp-top"><b class="pp-count" aria-live="polite"></b><button type="button" class="link pp-clear">Clear all</button></div>
      <div class="pp-chips"></div>
      <input type="search" class="pp-q" placeholder="Type to search: name, job or department" aria-label="Search people" autocomplete="off">
      <div class="pp-list">${groups.map(([g, list]) => `<div class="pp-grp" data-g="${g}"><div class="pp-gh"><b>${esc(DEPT_NAME[g])}</b><small>${list.length}</small><button type="button" class="btn small pp-all" data-g="${g}">Select all</button></div>
        ${list.map((s) => `<label class="pp-row" data-q="${esc([s.name, s.short_name, s.title, DEPT_NAME[g], kmD(g)].filter(Boolean).join(" ").toLowerCase())}"><input type="checkbox" value="${esc(s.id)}" ${sel.includes(s.id) ? "checked" : ""}>${avatar(s, "av sm")}<span><b>${esc(s.name)}</b><small>${esc(s.title)}</small></span></label>`).join("")}</div>`).join("")}
        <p class="pp-none muted small" hidden>No one matches.</p></div>
      <input type="hidden" name="attendees" value="${esc(JSON.stringify(sel))}"></div>`;
  }
  function wirePeoplePicker(m) {
    const w = m.querySelector("[data-pp]"); if (!w) return;
    const hid = w.querySelector('input[name="attendees"]'), boxes = [...w.querySelectorAll(".pp-row input")], q = w.querySelector(".pp-q");
    const paint = () => {
      const ids = boxes.filter((b) => b.checked).map((b) => b.value); hid.value = JSON.stringify(ids);
      w.querySelector(".pp-count").textContent = ids.length === 1 ? "1 person selected" : ids.length + " people selected";
      w.querySelector(".pp-chips").innerHTML = ids.map((id) => `<span class="pp-chip">${esc((byId("staff", id) || {}).name || id)}<button type="button" data-rm="${esc(id)}" aria-label="Remove ${esc((byId("staff", id) || {}).name || "")}">×</button></span>`).join("");
      w.querySelectorAll(".pp-grp").forEach((g) => { const bs = [...g.querySelectorAll(".pp-row input")], all = bs.length && bs.every((b) => b.checked); const b = g.querySelector(".pp-all"); b.textContent = all ? "Clear" : "Select all"; b.classList.toggle("on", all); });
    };
    boxes.forEach((b) => b.addEventListener("change", paint));
    w.querySelector(".pp-chips").addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (!b) return; e.preventDefault(); const x = boxes.find((y) => y.value === b.dataset.rm); if (x) x.checked = false; paint(); });
    w.querySelectorAll(".pp-all").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); const bs = [...w.querySelectorAll(`.pp-grp[data-g="${b.dataset.g}"] .pp-row input`)], all = bs.every((x) => x.checked); bs.forEach((x) => { x.checked = !all; }); paint(); }));
    w.querySelector(".pp-clear").addEventListener("click", (e) => { e.preventDefault(); boxes.forEach((b) => { b.checked = false; }); paint(); });
    q.addEventListener("input", () => {
      const v = q.value.trim().toLowerCase(); let any = false;
      w.querySelectorAll(".pp-grp").forEach((g) => { let n = 0; g.querySelectorAll(".pp-row").forEach((r) => { const hit = !v || r.dataset.q.includes(v); r.hidden = !hit; if (hit) n++; }); g.hidden = !n; if (n) any = true; });
      w.querySelector(".pp-none").hidden = any;
    });
    q.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });
    paint();
  }

  // ----- create / edit an event -----
  function eventForm(u, ev, preset) {
    const isNew = !ev;
    const e = ev || Object.assign({ type: "Meeting", date: state.tab.schedDay && state.tab.schedDay >= today() ? state.tab.schedDay : today(), start_time: "09:00", end_time: "10:00", all_day: false, project_id: state.project || "", attendees: [], title: "", location: "", notes: "", link_module: "", link_id: "" }, preset || {});
    const projects = projectOptions(u); if (e.project_id && !projects.some((p) => p[0] === e.project_id)) projects.push([e.project_id, projLabel(e.project_id)]);
    const lk = e.link_module && byId(e.link_module, e.link_id);
    formModal(isNew ? "New event" : "Edit event", [
      { name: "title", label: "Title", required: true, value: e.title, help: "Example: Weekly site meeting, MEP inspection level 3, Submit IPC 4" },
      { name: "type", label: "Type", type: "select", options: EV_TYPES, value: e.type },
      { name: "date", label: "Date", type: "date", required: true, value: String(e.date || today()).slice(0, 10) },
      { name: "start_time", label: "Start time", type: "time", value: e.start_time || "" },
      { name: "end_time", label: "End time", type: "time", value: e.end_time || "" },
      { name: "project_id", label: "Project", type: "select", options: projects, blank: "No project (office)", value: e.project_id || "" },
      { name: "location", label: "Location", value: e.location || "", help: "Meeting room, site office, address or online link" },
      { name: "notes", label: "Notes / agenda", type: "textarea", value: e.notes || "" }
    ], async (v) => {
      let att = []; try { att = JSON.parse(v.attendees || "[]"); } catch (x) { att = []; }
      const allDay = v.all_day === "on";
      if (!allDay && !v.start_time) throw new Error("Set the start time, or tick All day.");
      if (!allDay && v.end_time && v.end_time < v.start_time) throw new Error("The end time is before the start time.");
      const row = { title: v.title.trim(), type: v.type, date: v.date, all_day: allDay, start_time: allDay ? "" : v.start_time, end_time: allDay ? "" : v.end_time || "", project_id: v.project_id || "",
        location: v.location || "", notes: v.notes || "", attendees: att.filter((id) => byId("staff", id)), link_module: v.link_module || "", link_id: v.link_id || "", updated_at: nowIso() };
      if (isNew) {
        const r = await save("events", Object.assign(row, { no: nextNo("events", "no", "EV-"), organiser_id: u.id, created_by: u.id, status: "Planned", minutes: "" }), "Invitation: " + row.title + " · " + fmtDate(row.date));
        toast(r.no + " saved" + (row.attendees.length ? " · " + row.attendees.length + " people invited" : ""));
      } else {
        const before = evAttendees(e), removed = before.filter((id) => !row.attendees.includes(id) && id !== u.id);
        if (!canEditEvent(me(), e)) throw new Error("You cannot change this event."); await patch("events", e.id, row, "Event changed: " + row.title + " · " + fmtDate(row.date));
        if (removed.length) await insertNotes(removed.map((id) => noteRow(id, u.id, "events", e.id, { kind: "reminder", ref: e.no || "", project: projFull(row.project_id), due: dLong(row.date), title: "You no longer need to attend: " + row.title, title_km: "អ្នកមិនចាំបាច់ចូលរួមទៀតទេ៖ " + row.title, body: "By " + staffName(u.id), body_km: "ដោយ " + staffName(u.id) }, nowIso())));
        toast("Saved");
      }
      state.tab.schedDay = row.date; state.tab.schedMonth = row.date.slice(0, 7);
    }, isNew ? "Save and invite" : "Save changes", {
      extraHtml: peoplePicker(evAttendees(e)) + `<input type="hidden" name="link_module" value="${esc(e.link_module || "")}"><input type="hidden" name="link_id" value="${esc(e.link_id || "")}">`
        + (lk && canOpenLink(me(), e.link_module, lk) ? `<p class="muted small">Linked to: ${esc(MODULE_NAMES[NOTE_MODULE[e.link_module]] || "")} · ${esc(linkLabel(e.link_module, lk))}</p>` : ""),
      onReady: (m) => {
        const f = m.querySelector("#mform"), dateIn = f.querySelector('input[name="date"]'), st = f.querySelector('input[name="start_time"]'), en = f.querySelector('input[name="end_time"]');
        const dateField = dateIn.closest(".field"), warn = document.createElement("p"); warn.className = "sch-warn"; warn.hidden = true; dateField.appendChild(warn);
        const ad = document.createElement("label"); ad.className = "chk sch-allday"; ad.innerHTML = `<input type="checkbox" name="all_day" ${e.all_day ? "checked" : ""}> <span>All day</span>`; dateField.after(ad);
        const cb = ad.querySelector("input");
        const sync = () => { [st, en].forEach((x) => { x.disabled = cb.checked; x.closest(".field").classList.toggle("off", cb.checked); }); };
        const check = () => { const d = dateIn.value, h = d ? holidaysOn(d) : []; const msg = h.length ? "Public holiday: " + h.map(holName).join(" · ") + ". You can still save." : d && isSunday(d) ? "This date is a Sunday. You can still save." : "";
          warn.textContent = msg; warn.hidden = !msg; };
        cb.addEventListener("change", sync); dateIn.addEventListener("change", check); dateIn.addEventListener("input", check); sync(); check();
        wirePeoplePicker(m);
      } });
  }
  function linkLabel(tbl, r) {
    if (!r) return "";
    const m = { claims: () => projFull(r.project_id) + " " + claimRef(r), variations: () => r.vo_no + " " + r.title, inspections: () => r.title, projects: () => projFull(r.id), tasks: () => r.title, documents: () => r.doc_no + " " + r.title,
      tests: () => r.test_no, sub_payments: () => r.pc_no, site_visits: () => r.svr_no, defects: () => r.description, requests: () => r.ref_no + " " + r.title };
    return (m[tbl] || (() => r.title || r.name || r.id))();
  }
  // Prefilled "Add to schedule" from a record (project, IPC, VO, inspection…)
  function scheduleFrom(u, tbl, r, preset) {
    eventForm(u, null, Object.assign({ project_id: r.project_id || (tbl === "projects" ? r.id : ""), link_module: tbl, link_id: r.id }, preset || {}));
  }
  const schedBtn = (u, tbl, r, preset) => canAddEvent(u) ? btn("Add to schedule", () => scheduleFrom(u, tbl, r, preset)) : "";

  function openEvent(e) {
    const u = me();
    if (!canSeeEvent(u, e)) { toast("This event is private to the people invited.", true); return; }
    markSeen("events", e.id);
    const att = evAttendees(e).map((id) => byId("staff", id)).filter(Boolean), hol = holidaysOn(String(e.date).slice(0, 10)), lk = e.link_module && byId(e.link_module, e.link_id);
    const acts = [];
    if (canEditEvent(u, e) && e.status === "Planned") {
      acts.push(btn("Cancel event", () => confirmAction("Cancel · " + e.title, [{ name: "reason", label: "Reason (sent to the people invited)", type: "textarea" }], async (v) => {
        if (!canEditEvent(me(), e)) throw new Error("You cannot change this event."); await patch("events", e.id, { status: "Cancelled", notes: [e.notes, v.reason ? "Cancelled: " + v.reason : ""].filter(Boolean).join("\n"), updated_at: nowIso() }, "Event cancelled: " + e.title + " · " + fmtDate(e.date)); }, "Cancel event"), "danger"));
      acts.push(btn("Edit", () => eventForm(u, e)));
      acts.push(btn(e.type === "Meeting" ? "Mark done and add minutes" : "Mark done", () => formModal((e.type === "Meeting" ? "Minutes · " : "Done · ") + e.title, [{ name: "minutes", label: e.type === "Meeting" ? "Meeting minutes (decisions, actions, who does what by when)" : "What happened (optional)", type: "textarea", required: e.type === "Meeting", value: e.minutes || "" }],
        async (v) => { if (!canEditEvent(me(), e)) throw new Error("You cannot change this event."); await patch("events", e.id, { status: "Done", minutes: v.minutes || "", updated_at: nowIso() }, "Event done: " + e.title + " · " + fmtDate(e.date)); toast("Saved"); }, "Save"), "primary"));
    } else if (canEditEvent(u, e) && e.status === "Done") {
      acts.push(btn("Edit minutes", () => formModal("Minutes · " + e.title, [{ name: "minutes", label: "Meeting minutes", type: "textarea", value: e.minutes || "" }], async (v) => { if (!canEditEvent(me(), e)) throw new Error("You cannot change this event."); await patch("events", e.id, { minutes: v.minutes || "", updated_at: nowIso() }, "Minutes updated: " + e.title); toast("Saved"); }, "Save")));
    }
    detail((e.no ? e.no + " · " : "") + e.title, [["Type", `<span class="tag sch-tag t-${EV_CLS[e.type] || "other"}">${esc(e.type)}</span>`], ["Status", badge(e.status)],
      ["Date", `${esc(wdShort(String(e.date).slice(0, 10)))} · ${fmtDate(e.date)}${hol.length ? ` <span class="tag bad">Public holiday</span> <small>${esc(hol.map(holName).join(" · "))}</small>` : isSunday(String(e.date).slice(0, 10)) ? ` <span class="tag order">Sunday</span>` : ""}`], ["Time", esc(evTime(e))],
      ["Project", e.project_id ? esc(projFull(e.project_id)) : "No project (office)"], ["Location", esc(e.location)], ["Organiser", esc(staffName(e.organiser_id))],
      lk && !canOpenLink(me(), e.link_module, lk) ? ["Linked record", esc("Linked to a record in " + (MODULE_NAMES[NOTE_MODULE[e.link_module]] || "another module"))] : lk ? ["Linked record", `<a href="#" data-act="${act(() => openRecord(e.link_module, e.link_id))}">${esc(MODULE_NAMES[NOTE_MODULE[e.link_module]] || "")} · ${esc(linkLabel(e.link_module, lk))}</a>`] : null,
      ["Notes", e.notes ? `<span class="sch-pre">${esc(e.notes)}</span>` : ""], e.minutes ? ["Minutes", `<span class="sch-pre">${esc(e.minutes)}</span>`] : null].filter(Boolean), acts.join(""),
      `<h4>Attendees · ${att.length}</h4>${att.length ? `<ul class="sch-att">${att.map((s) => `<li>${avatar(s, "av sm")}<span><b>${esc(s.name)}</b><small>${esc(s.title)} · ${esc(DEPT_NAME[groupsOf(s)[0]] || "")}</small></span></li>`).join("")}</ul>` : `<p class="muted small">No one invited.</p>`}`);
  }

  SCREENS.schedule = (u) => {
    if (!state.tab.schedule) state.tab.schedule = window.innerWidth <= 640 ? "agenda" : "month";
    const T = tabs("schedule", [["agenda", "Agenda"], ["month", "Month"], ["holidays", "Public holidays"]]);
    const all = scheduleItems(u), items = schedFilter(u, all);
    const sc = state.tab.schedScope || "projects";
    const seg = (k, label) => `<button type="button" class="${sc === k ? "on" : ""}" data-act="${act(() => { state.tab.schedScope = k; renderKeep(); })}">${esc(label)}</button>`;
    const ty = state.tab.schedType || "";
    const typeSel = `<select data-change-tab="schedType" aria-label="Type"><option value="">All types</option>${EV_TYPES.map((t) => `<option value="${esc(t)}" ${ty === t ? "selected" : ""}>${esc(t)}</option>`).join("")}<option value="linked" ${ty === "linked" ? "selected" : ""}>From other pages</option></select>`;
    const bar = T.cur === "holidays" ? "" : `<div class="toolbar sch-tools"><div class="seg">${seg("mine", "Mine")}${seg("projects", "My projects")}${seg("all", "Everyone")}</div>${projectFilter(u)}${typeSel}<span class="grow"></span>${canAddEvent(u) ? btn("New event", () => eventForm(u), "primary") : ""}</div>`;
    const body = T.cur === "holidays" ? holidaysView(u) : T.cur === "month" ? monthView(u, items) : agendaView(u, items);
    return `<h1>Schedule</h1><p class="muted">Meetings, site walks, client visits, inspections, drawing due dates, site visits and leave, with Cambodia's public holidays in red. Tasks are in Tasks and My work.</p>
      ${T.cur === "holidays" ? "" : schedTodayCard(u, items)}${T.html}${bar}${body}`;
  };
  // Small "Today's schedule" card for My work and the Dashboard
  function todayScheduleCard(u, cls) {
    if (!navVisible(u, "schedule")) return "";
    const t = today(), mine = scheduleItems(u).filter((x) => x.mine && !x.cancelled && (x.d === t)).sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));
    const hol = holidaysOn(t), tom = holidaysOn(isoAdd(t, 1));
    return `<section class="card ${cls || ""} sch-mini"><div class="card-head"><h2>Today's schedule</h2><a class="link" href="#schedule">Open schedule</a></div>
      ${hol.length ? `<div class="sch-holbar">${svgI("schedule")}<span><b>${esc(hol.map(holName).join(" · "))}</b><small>Public holiday</small></span></div>` : tom.length ? `<div class="sch-holbar soon">${svgI("schedule")}<span><b>${esc(tom.map(holName).join(" · "))}</b><small>Tomorrow is a public holiday</small></span></div>` : ""}
      ${mine.length ? `<ul class="sch-list">${mine.slice(0, 6).map(schedItemHtml).join("")}</ul>${mine.length > 6 ? `<p class="muted small">+${mine.length - 6} more</p>` : ""}` : `<p class="muted small">Nothing planned for you today.</p>`}</section>`;
  }

  // ---------- STOCK ----------
  function canActStore(u, st) {
    const lv = level(u, "stock");
    if (lv === "admin") return true;
    if (lv === "approve") return !st.project_id || isPMof(u, st.project_id);
    if (lv === "edit") return !!st.project_id && inScope(u, st.project_id);
    return false;
  }
  const actStores = (u) => db.stores.filter((s) => canActStore(u, s));
  const onOrder = (itemId) => sum(db.purchase_orders.filter((p) => p.status === "Ordered"), (p) => sum((p.items || []).filter((x) => x.item_id === itemId), (x) => x.qty));
  const storeShort = (s) => (s.project_id ? projLabel(s.project_id).replace("DEMO-", "") : "Main");
  function stockMove(u, kind, it, preset) {
    const stores = actStores(u);
    if (!stores.length) { toast("You can't move stock in any store.", true); return; }
    const so = stores.map((s) => [s.id, s.name + " (" + stockQty(it.id, s.id) + " " + it.unit + ")"]);
    const fields = [{ name: "store_id", label: kind === "Transfer" ? "From store" : "Store", type: "select", options: so, required: true, value: preset && preset.store_id }];
    if (kind === "Transfer") fields.push({ name: "to_store_id", label: "To store", type: "select", options: db.stores.map((s) => [s.id, s.name]), required: true });
    if (kind === "Issue") fields.push({ name: "project_id", label: "Used on project", type: "select", options: projectOptions(u).length ? projectOptions(u) : db.projects.map((p) => [p.id, p.code + " " + p.name]), required: true });
    fields.push({ name: "qty", label: kind === "Adjust" ? "Counted quantity (" + it.unit + ")" : "Quantity (" + it.unit + ")", type: "number", required: true });
    if (kind === "Receive") fields.push({ name: "ref", label: "Delivery reference (PO number)" });
    fields.push({ name: "note", label: "Note", type: "textarea" });
    formModal({ Issue: "Issue to project", Receive: "Receive", Transfer: "Transfer", Adjust: "Stock count" }[kind] + " · " + it.name, fields, async (v) => {
      const q = Number(v.qty), have = stockQty(it.id, v.store_id), date = today();
      if (!(q >= 0) || (kind !== "Adjust" && !(q > 0))) throw new Error("Enter a quantity above zero.");
      const base = { move_date: date, item_id: it.id, by_id: u.id, note: v.note || "", ref: v.ref || "", project_id: v.project_id || "", to_store_id: "" };
      if (kind === "Receive") await save("stock_moves", Object.assign(base, { store_id: v.store_id, qty: q, move_type: "Receive" }), "Received " + q + " " + it.unit + " " + it.name);
      if (kind === "Issue") {
        if (q > have) throw new Error("Only " + have + " " + it.unit + " in that store. Use a Material request to order the rest.");
        await save("stock_moves", Object.assign(base, { store_id: v.store_id, qty: -q, move_type: "Issue" }), "Issued " + q + " " + it.unit + " " + it.name + " to " + projLabel(v.project_id));
      }
      if (kind === "Transfer") {
        if (v.to_store_id === v.store_id) throw new Error("Choose a different store to send to.");
        if (q > have) throw new Error("Only " + have + " " + it.unit + " in that store.");
        await save("stock_moves", Object.assign({}, base, { store_id: v.store_id, to_store_id: v.to_store_id, qty: -q, move_type: "Transfer" }), "Transfer out " + it.name);
        await save("stock_moves", Object.assign({}, base, { store_id: v.to_store_id, qty: q, move_type: "Transfer" }), "Transfer in " + it.name);
      }
      if (kind === "Adjust") await save("stock_moves", Object.assign(base, { store_id: v.store_id, qty: q - have, move_type: "Adjust", note: (v.note || "") + " (count " + q + ", was " + have + ")" }), "Stock count " + it.name);
      toast("Saved. " + it.name + " now " + stockQty(it.id) + " " + it.unit + " in total.");
    }, "Save");
  }
  const reorderQty = (it) => Math.max(1, Math.ceil(Number(it.min_qty) * 2 - stockQty(it.id) - onOrder(it.id)));
  function openItem(it) {
    const u = me(); const q = stockQty(it.id), st = stockStatus(it, q), oo = onOrder(it.id);
    const lv = level(u, "stock");
    const acts = [];
    if (actStores(u).length) {
      acts.push(btn("Issue to project", () => stockMove(u, "Issue", it), "primary"));
      acts.push(btn("Receive", () => stockMove(u, "Receive", it)));
      acts.push(btn("Transfer", () => stockMove(u, "Transfer", it)));
      if (lv === "admin") acts.push(btn("Stock count", () => stockMove(u, "Adjust", it)));
    }
    acts.push(btn(st === "OK" ? "Request this item" : "Reorder", () => materialRequest(u, { project_id: st === "OK" ? undefined : "", lines: [{ item_id: it.id, qty: st === "OK" ? "" : reorderQty(it), name: "", cost: "" }] })));
    const moves = db.stock_moves.filter((m) => m.item_id === it.id).slice().sort((a, b) => String(b.move_date).localeCompare(String(a.move_date)) || String(b.created_at).localeCompare(String(a.created_at))).slice(0, 8);
    const pos = db.purchase_orders.filter((p) => p.status === "Ordered" && (p.items || []).some((x) => x.item_id === it.id));
    detail(it.code + " · " + it.name, [["Category", esc(it.category)], ["In stock", `<b>${q.toLocaleString()} ${esc(it.unit)}</b> ${badge(st)}`], ["On order", oo ? `<b>${oo}</b> ${esc(it.unit)}` : "None"],
      ["Minimum", esc(it.min_qty) + " " + esc(it.unit)], ["Unit cost", money(it.unit_cost)], ["Stock value", money(q * it.unit_cost)]], acts.join(""),
      `<h4>By store</h4><div class="storebars">${db.stores.map((s) => { const v = stockQty(it.id, s.id); return `<div><span>${esc(s.name)}</span><b>${v} ${esc(it.unit)}</b></div>`; }).join("")}</div>
       ${pos.length ? `<h4>On order</h4><ul class="hist">${pos.map((p) => `<li><a href="#" data-act="${act(() => openPO(p))}">${esc(p.po_no)}</a> · ${esc(supplierName(p.supplier_id))} · ${sum((p.items || []).filter((x) => x.item_id === it.id), (x) => x.qty)} ${esc(it.unit)}</li>`).join("")}</ul>` : ""}
       <h4>Recent movements</h4><ul class="hist">${moves.map((m) => `<li>${fmtDate(m.move_date)} · ${badge(m.move_type)} <b>${m.qty > 0 ? "+" : ""}${m.qty}</b> · ${esc((byId("stores", m.store_id) || {}).name || "")}${m.project_id ? " · " + esc(projLabel(m.project_id)) : ""}${m.ref ? " · " + esc(m.ref) : ""} · ${esc(staffName(m.by_id))}</li>`).join("")}</ul>`);
  }
  SCREENS.stock = (u) => {
    const T = tabs("stock", [["list", "Stock list"], ["moves", "Movements"], ["stores", "Stores"]]);
    const lv = level(u, "stock");
    const head = `<h1>Stock</h1><p class="muted">What we have in each store, what is on order, and what is running low. Tap an item to issue, receive, transfer or reorder.</p>`;
    const all = db.stock_items.map((i) => ({ it: i, q: stockQty(i.id), oo: onOrder(i.id) }));
    const low = all.filter((x) => x.q < Number(x.it.min_qty));
    const tiles = `<div class="tiles"><div class="tile"><small>STOCK VALUE</small><b>${money(sum(all, (x) => x.q * x.it.unit_cost))}</b><span>${db.stock_items.length} items · ${db.stores.length} stores</span></div>
      <button class="tile ${low.length ? "warn" : ""} tbtn" data-act="${act(() => { state.tab.stock = "list"; state.tab.stockF = "low"; render(); })}"><small>BELOW MINIMUM</small><b>${low.length}</b><span>${low.filter((x) => x.q <= 0).length} out of stock · tap to see</span></button>
      <div class="tile"><small>ON ORDER</small><b>${all.filter((x) => x.oo > 0).length}</b><span>items on open POs</span></div>
      <div class="tile"><small>ISSUED TO SITES (30 DAYS)</small><b>${db.stock_moves.filter((m) => m.move_type === "Issue" && daysSince(m.move_date) <= 30).length}</b><span>movements</span></div></div>`;
    const quick = `${btn("Material request", () => materialRequest(u), "primary")}${lv === "admin" ? btn("New item", () => formModal("New stock item", [
      { name: "code", label: "Code", required: true }, { name: "name", label: "Name", required: true },
      { name: "category", label: "Category", type: "select", options: [...new Set(db.stock_items.map((i) => i.category))], required: true },
      { name: "unit", label: "Unit", value: "pc", required: true }, { name: "min_qty", label: "Minimum level", type: "number", required: true }, { name: "unit_cost", label: "Unit cost (USD)", type: "number", required: true }
    ], async (v) => { await save("stock_items", v, "New stock item " + v.name); })) : ""}`;
    if (T.cur === "list") {
      const cats = [...new Set(db.stock_items.map((i) => i.category))];
      const cf = state.tab.stockCat || "", f = state.tab.stockF || "all";
      let rows = all.filter((x) => (!cf || x.it.category === cf) && matchSearch(x.it, ["code", "name", "category"]));
      if (f === "low") rows = rows.filter((x) => x.q < Number(x.it.min_qty)); if (f === "order") rows = rows.filter((x) => x.oo > 0);
      const stores = db.stores;
      const chip = (val, label) => `<button class="tab ${f === val ? "on" : ""}" data-act="${act(() => { state.tab.stockF = val; render(); })}">${label}</button>`;
      const groups = cats.filter((c) => rows.some((x) => x.it.category === c));
      return `${head}${T.html}${tiles}
        <div class="toolbar"><input class="search" data-change="search" placeholder="Search item or code" value="${esc(state.search)}">
          <select data-change-tab="stockCat"><option value="">All categories</option>${cats.map((c) => `<option ${cf === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
          <div class="tabs">${chip("all", "All")}${chip("low", "Below minimum (" + low.length + ")")}${chip("order", "On order")}</div><span class="grow"></span>${quick}</div>
        ${rows.length ? `<div class="card" style="padding:6px 10px"><div class="scroll"><table class="stock-list"><thead><tr><th>Item</th>${stores.map((s) => `<th class="n" title="${esc(s.name)}">${esc(storeShort(s))}</th>`).join("")}<th class="n">Total</th><th class="n">On order</th><th class="n">Min</th><th>Status</th><th></th></tr></thead>
          <tbody>${groups.map((c) => `<tr class="grp"><td colspan="${stores.length + 6}">${svgI(c)}${esc(c)}</td></tr>` + rows.filter((x) => x.it.category === c).map((x) => {
            const stt = stockStatus(x.it, x.q), pctv = Math.min(100, Math.round((x.q / (2 * (Number(x.it.min_qty) || 1))) * 100));
            return `<tr class="click" data-act="${act(() => openItem(x.it))}"><td><b>${esc(x.it.name)}</b><small>${esc(x.it.code)} · ${esc(x.it.unit)} · ${money(x.it.unit_cost)}</small></td>
              ${stores.map((s) => { const v = stockQty(x.it.id, s.id); return `<td class="n ${v ? "" : "zero"}" data-label="${esc(storeShort(s))}">${v || "–"}</td>`; }).join("")}
              <td class="n" data-label="Total"><b>${x.q}</b><div class="bar ${stt !== "OK" ? "bad" : ""}" style="min-width:60px"><span style="width:${pctv}%"></span></div></td><td class="n" data-label="On order">${x.oo || "–"}</td><td class="n" data-label="Min">${esc(x.it.min_qty)}</td><td>${badge(stt)}</td>
              <td class="n">${actStores(u).length ? `<button class="btn small" data-act="${act(() => stockMove(u, "Issue", x.it))}">Issue</button>` : ""}${stt !== "OK" ? `<button class="btn small" data-act="${act(() => materialRequest(u, { project_id: "", lines: [{ item_id: x.it.id, qty: reorderQty(x.it), name: "", cost: "" }] }))}">Reorder</button>` : ""}</td></tr>`; }).join("")).join("")}</tbody></table></div></div>
          <p class="muted small">Store columns: ${stores.map((s) => `<b>${esc(storeShort(s))}</b> = ${esc(s.name)}`).join(" · ")}. Green bar = level against twice the minimum.</p>` : empty("No items match.")}`;
    }
    if (T.cur === "moves") {
      const rows = db.stock_moves.slice().filter((m) => { const it = byId("stock_items", m.item_id) || {}; return matchSearch(it, ["name", "code"]) || matchSearch(m, ["ref", "note"]); })
        .sort((a, b) => String(b.move_date).localeCompare(String(a.move_date)) || String(b.created_at).localeCompare(String(a.created_at))).slice(0, 200);
      return `${head}${T.html}<div class="toolbar"><input class="search" data-change="search" placeholder="Search item, PO or request number" value="${esc(state.search)}"></div>
        ${table([{ label: "Date", get: (m) => fmtDate(m.move_date) }, { label: "Item", get: (m) => `<b>${esc((byId("stock_items", m.item_id) || {}).name)}</b>` }, { label: "Type", get: (m) => badge(m.move_type) },
          { label: "Qty", get: (m) => `<b class="${m.qty < 0 ? "dn" : "up"}">${m.qty > 0 ? "+" : ""}${m.qty}</b> ${esc((byId("stock_items", m.item_id) || {}).unit || "")}` }, { label: "Store", get: (m) => esc((byId("stores", m.store_id) || {}).name) },
          { label: "Project / ref", get: (m) => esc([projLabel(m.project_id), m.ref, m.to_store_id ? "to " + (byId("stores", m.to_store_id) || {}).name : ""].filter(Boolean).join(" · ")) }, { label: "By", get: (m) => esc(staffName(m.by_id)) }], rows, (m) => openItem(byId("stock_items", m.item_id)))}`;
    }
    return `${head}${T.html}<div class="toolbar"><span class="grow"></span>${lv === "admin" ? btn("New store", () => formModal("New store", [
      { name: "name", label: "Name", required: true }, { name: "store_type", label: "Type", type: "select", options: ["Site", "Main"] },
      { name: "project_id", label: "Project (site stores)", type: "select", options: db.projects.map((p) => [p.id, p.code + " " + p.name]), blank: "None (main store)" }, { name: "location", label: "Location" }
    ], async (v) => { await save("stores", v, "New store " + v.name); }), "primary") : ""}</div>
      <div class="pcards">${db.stores.map((s) => { const its = db.stock_items.map((i) => ({ it: i, q: stockQty(i.id, s.id) })).filter((x) => x.q > 0);
        return `<button class="pcard" data-act="${act(() => { state.tab.stock = "list"; render(); })}"><span class="code">${esc(s.store_type)} store · ${esc(s.location || "")}</span><h3>${esc(s.name)}</h3><div class="kv"><span>Items held</span><b>${its.length}</b></div><div class="kv"><span>Value</span><b>${money(sum(its, (x) => x.q * x.it.unit_cost))}</b></div><div class="kv" style="border:0"><span>Project</span><b>${esc(projLabel(s.project_id) || "All projects")}</b></div></button>`; }).join("")}</div>`;
  };

  // ---------- SYSTEM ADMIN ----------
  // Permission editor: only the MD and the system administrator can change it; every change is logged
  let permDraft = null;
  function permEditor(u) {
    const cur = PERMS_NOW(), editable = canManagePerms(u);
    if (!permDraft) permDraft = JSON.parse(JSON.stringify(cur));
    const changed = [];
    for (const m of Object.keys(cur)) for (const g of Object.keys(GROUPS)) if (permDraft[m][g] !== cur[m][g]) changed.push([m, g, cur[m][g], permDraft[m][g]]);
    const diffStd = Object.keys(cur).reduce((n, m) => n + Object.keys(GROUPS).filter((g) => cur[m][g] !== PERMS_STANDARD[m][g]).length, 0);
    const ps = permSetting();
    const cell = (m, g) => {
      const v = permDraft[m][g], dirty = v !== cur[m][g], custom = cur[m][g] !== PERMS_STANDARD[m][g];
      if (!editable) return `<td class="lv-${v}">${esc(v)}</td>`;
      return `<td class="pcell ${dirty ? "dirty" : custom ? "custom" : ""}"><select class="lv-${v}" data-perm="${m}|${g}" aria-label="${esc(MODULE_NAMES[m] + ", " + GROUPS[g])}">${LEVELS.map((l) => `<option value="${l}" ${l === v ? "selected" : ""}>${l}</option>`).join("")}</select></td>`;
    };
    // (v22) a change redraws only this card (not the whole page), keeping the table's sideways place and the chosen box
    AFTER.push(() => document.querySelectorAll("[data-perm]").forEach((el) => el.addEventListener("change", () => {
      const [m, g] = el.dataset.perm.split("|"); permDraft[m][g] = el.value;
      const box = $(".main .permwrap"), sl = box ? box.scrollLeft : 0, st = box ? box.scrollTop : 0, y = window.scrollY;
      swapCard(".permcard", () => permEditor(me()), true);
      const nb = $(".main .permwrap"); if (nb) { nb.scrollLeft = sl; nb.scrollTop = st; }
      window.scrollTo(window.scrollX, y);
      const f = document.querySelector('[data-perm="' + el.dataset.perm + '"]'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    })));
    return `<section class="card permcard"><div class="card-head"><h2>Permissions by user group</h2>${editable ? `<div class="quick">
        ${changed.length ? btn("Undo", () => { permDraft = null; render(); }) + btn("Save " + changed.length + " change" + (changed.length > 1 ? "s" : ""), () => savePerms(u, changed), "primary") : ""}
        ${!changed.length && diffStd ? btn("Back to standard", () => confirmAction("Back to the standard permissions", [{ name: "ok", label: "Type STANDARD to undo all " + diffStd + " custom settings", required: true }], async (v) => { if (String(v.ok).trim().toUpperCase() !== "STANDARD") throw new Error("Type STANDARD to confirm."); permDraft = JSON.parse(JSON.stringify(PERMS_STANDARD)); const ch = []; for (const m of Object.keys(cur)) for (const g of Object.keys(GROUPS)) if (permDraft[m][g] !== cur[m][g]) ch.push([m, g, cur[m][g], permDraft[m][g]]); await savePerms(u, ch, true); }, "Reset"), "danger") : ""}</div>` : ""}</div>
      <p class="muted small">${editable ? "Choose what each group can do in each module, then save. Changes apply to everyone straight away and are recorded in the activity log." : "Only the MD and the system administrator can change these."}
        ${ps ? " Last changed by " + esc(staffName(ps.updated_by)) + " on " + fmtDate(ps.updated_at) + "." : ""} ${diffStd ? `<b>${diffStd}</b> setting${diffStd > 1 ? "s differ" : " differs"} from the standard (outlined).` : "All settings are standard."}</p>
      <div class="scroll permwrap"><table class="list matrix perm"><thead><tr><th>Module</th>${Object.keys(GROUPS).map((g) => `<th>${esc(GROUPS[g])}</th>`).join("")}</tr></thead><tbody>
        ${Object.keys(cur).map((m) => `<tr><td><b>${esc(MODULE_NAMES[m] || m)}</b></td>${Object.keys(GROUPS).map((g) => cell(m, g)).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="lvkey">${LEVELS.map((l) => `<span><b class="lv-${l}">${l}</b> ${esc(LEVEL_HELP[l])}</span>`).join("")}</div>
      <p class="muted small">Special roles set on a person in People still apply on top of the group (for example HR, Procurement, Document Engineer, QA/QC). The system administrator always has full access. Approval routes follow the job roles (PM, QS, MD, Procurement, Finance).</p></section>`;
  }
  async function savePerms(u, changed, reset) {
    const value = JSON.parse(JSON.stringify(permDraft)), ps = permSetting();
    const row = { key: "permissions", value, updated_by: u.id, updated_at: nowIso() };
    if (ps) await Store.update("app_settings", ps.id, row); else await Store.insert("app_settings", Object.assign({ id: "permissions" }, row));
    for (const [m, g, a, b] of changed) await log("Permission change", "app_settings", "permissions", (reset ? "Reset to standard · " : "") + (MODULE_NAMES[m] || m) + " · " + GROUPS[g] + ": " + (LEVEL_PLAIN[a] || a) + " → " + (LEVEL_PLAIN[b] || b));
    permDraft = null; render(); toast(changed.length + " permission change" + (changed.length > 1 ? "s" : "") + " saved");
  }
  // Reset the demo: one clear dialog, then the starting data comes back for everyone using this link
  function resetDemo() {
    if (Store.mode !== "local") { toast("The real company data cannot be reset.", true); return; }
    const shared = Store.mode === "supabase";
    openModal("Reset demo data", `<div class="reset-box">
      <p><b>Everything entered during testing is replaced by the starting demo data:</b> 40 staff, 5 demo projects, sample requests, reports, drawings, POs and stock.</p>
      <p class="warnline">${shared ? "This resets the shared database, so it changes the demo for <b>everyone</b> using the link." : "This resets the demo on <b>this device only</b>."}</p>
      <label class="chk"><input type="checkbox" id="rk-tg" checked> Keep everyone's Telegram link</label>
      <label class="chk"><input type="checkbox" id="rk-set" checked> Keep permission settings and alert choices</label>
      <label class="chk"><input type="checkbox" id="rk-ok"> I understand that test records will be deleted</label>
      <div class="form-actions"><button type="button" class="btn" data-act="${act(modalBack)}">Cancel</button>
        <button type="button" class="btn danger-solid" id="rk-go" disabled data-act="${act(async (e, el) => {
          el.disabled = true; el.textContent = "Resetting…";
          try {
            await Store.reset({ telegram: $("#rk-tg").checked, settings: $("#rk-set").checked });
            permDraft = null; tgStatus.checked = false; tgLast = {};
            closeAllModals(); toast("Demo data reset. Everything is back to the starting point.");
            go(can(me(), "dashboard", "view") ? "dashboard" : "home"); render();
          } catch (err) { el.disabled = false; el.textContent = "Reset to demo data"; toast("Reset failed: " + err.message, true); }
        })}">Reset to demo data</button></div></div>`, (m) => {
      const ok = m.querySelector("#rk-ok"), go_ = m.querySelector("#rk-go");
      ok.addEventListener("change", () => { go_.disabled = !ok.checked; });
    });
  }
  // System health for the admin: database, Telegram bot, who has linked Telegram
  function healthCard() {
    const db_ = Store.mode === "supabase";
    if (db_ && !tgStatus.checked && !healthCard.busy) AFTER.push(() => { healthCard.busy = true; loadTelegramStatus().finally(() => { healthCard.busy = false; if (state.route === "admin") swapCard(".health", healthCard); }); });
    const linkedN = staffNow().filter((s) => String(s.telegram_chat_id || "").trim()).length;
    const notLinked = staffNow().filter((s) => !String(s.telegram_chat_id || "").trim()).map((s) => s.name);
    const row = (ok, t, sub) => `<li class="${ok === true ? "ok" : ok === false ? "no" : "wait"}"><i>${ok === true ? "✓" : ok === false ? "✕" : "…"}</i><span><b>${t}</b>${sub ? `<small>${sub}</small>` : ""}</span></li>`;
    return `<section class="card health"><div class="card-head"><h2>System health</h2>${db_ ? btn("Check again", async () => { tgStatus.checked = false; await loadTelegramStatus(); swapCard(".health", healthCard); }) : ""}</div><ul class="tg-check">
      ${row(db_, db_ ? "Shared database connected" : (CFG.SUPABASE_URL ? "Demo mode" : "Shared database not connected"), db_ ? "Everyone using this link sees the same data." : CFG.SUPABASE_URL ? "Sample data on this device only; no Telegram. Sign in with your staff account for the real company data." : "config.js has no Supabase details, so data stays on each device and Telegram cannot send. SETUP.md, Steps 1 to 4.")}
      ${!db_ ? row(null, "Telegram bot", "Checked after the database is connected") : !tgStatus.checked ? row(null, "Telegram bot", "Checking…") : tgStatus.late ? row(null, "Telegram bot did not answer", "Check the internet connection, then press Check again.") : tgStatus.missing ? row(false, "Telegram part missing in the database", "Run the new supabase/schema.sql, then telegram-setup.sql.") : tgStatus.ready ? row(true, "Telegram bot ready", "@" + esc(String(tgStatus.bot || "").replace(/^@/, ""))) : row(false, "Telegram bot not set up", "Run supabase/telegram-setup.sql with the token from @BotFather (SETUP.md, Step 5).")}
      ${row(linkedN ? (linkedN === staffNow().length ? true : null) : false, linkedN + " of " + staffNow().length + " staff linked to Telegram", notLinked.length ? "Not linked yet: " + esc(notLinked.slice(0, 12).join(", ")) + (notLinked.length > 12 ? " and " + (notLinked.length - 12) + " more" : "") : "Everyone is linked.")}
    </ul></section>`;
  }
  // ---------- DEVICES (Settings) ----------
  // Every phone or computer that unlocks the app gets its own ID on that device. It reports in every minute while the app is open.
  // The System Admin can sign a device out: next time it reports in, the app locks and asks for the passkey again.
  const DEV_ID_KEY = "gid-device-id", DEV_LOCAL = "gid-devices", ONLINE_MIN = 3;
  const DEV = { list: [], loaded: 0, missing: false, loading: false };
  function deviceId() {
    let id = null; try { id = localStorage.getItem(DEV_ID_KEY); } catch (e) { /* ignore */ }
    if (!id) { id = uid(); try { localStorage.setItem(DEV_ID_KEY, id); } catch (e) { /* ignore */ } }
    return id;
  }
  function deviceInfo() {
    const ua = navigator.userAgent || "", touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
    const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) || touchMac ? "iPad" : /Android/.test(ua) ? (/Mobile/.test(ua) ? "Android phone" : "Android tablet")
      : /Windows/.test(ua) ? "Windows" : /CrOS/.test(ua) ? "Chromebook" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Other";
    const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Telegram/.test(ua) ? "Telegram" : /FBAN|FBAV/.test(ua) ? "Facebook"
      : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
    const kind = /iPhone|Android phone/.test(os) ? "Phone" : /iPad|tablet/.test(os) ? "Tablet" : "Computer";
    let app = false; try { app = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (e) { /* ignore */ }
    return { os, browser: app ? browser + " (app)" : browser, kind, name: os + " · " + browser + (app ? " app" : "") };
  }
  function devLocal() { try { return JSON.parse(localStorage.getItem(DEV_LOCAL) || "[]"); } catch (e) { return []; } }
  function devLocalSave(list) { try { localStorage.setItem(DEV_LOCAL, JSON.stringify(list)); } catch (e) { /* ignore */ } }
  // One call: register or refresh this device. Returns its status ("active", "signed out" or "terminated").
  async function devBeat() {
    if (!state.user) return "active";
    const i = deviceInfo(), id = deviceId(), now = nowIso();
    if (Store.mode === "supabase") {
      const { data, error } = await Store.client.rpc("device_beat", { p_id: id, p_staff: state.user, p_name: i.name, p_os: i.os, p_browser: i.browser, p_kind: i.kind, p_ua: (navigator.userAgent || "").slice(0, 300) });
      if (error) { if (/device_beat|device_sessions|schema cache|does not exist/i.test(error.message)) DEV.missing = true; throw new Error(error.message); }
      DEV.missing = false; return data || "active";
    }
    const list = devLocal(); let r = list.find((x) => x.id === id);
    if (r && r.status !== "active") return r.status;
    if (!r) { r = { id, first_seen: now, status: "active" }; list.push(r); }
    Object.assign(r, { staff_id: state.user, device_name: r.label ? r.device_name : i.name, os: i.os, browser: i.browser, kind: i.kind, last_seen: now });
    devLocalSave(list); return "active";
  }
  async function devLoad(force) {
    if (DEV.loading || (!force && Date.now() - DEV.loaded < 20000)) return;
    DEV.loading = true;
    try {
      if (Store.mode === "supabase") {
        const { data, error } = await Store.client.from("device_sessions").select("*").order("last_seen", { ascending: false }).limit(1000);
        if (error) { DEV.missing = true; DEV.list = []; } else { DEV.missing = false; DEV.list = data || []; }
      } else DEV.list = devLocal();
      DEV.loaded = Date.now();
    } finally { DEV.loading = false; }
  }
  async function devUpdate(id, p) {
    if (Store.mode === "supabase") { const { error } = await Store.client.from("device_sessions").update(p).eq("id", id); if (error) throw new Error(error.message); }
    else { const list = devLocal(); const r = list.find((x) => x.id === id); if (r) Object.assign(r, p); devLocalSave(list); }
    const r = DEV.list.find((x) => x.id === id); if (r) Object.assign(r, p);
  }
  // This device was signed out: forget it, lock the app and tell the person why on the passkey screen
  async function devKick(status) {
    if (devKick.done) return; devKick.done = true;
    const acc = accountMode();
    try {
      localStorage.removeItem(DEV_ID_KEY);
      sessionStorage.setItem("gid-kicked", acc ? (status === "terminated" ? "This device was signed out by the System Admin. Sign in again." : "This device was signed out. Sign in again.")
        : status === "terminated" ? "This device was signed out by the System Admin. Enter the passkey to sign in again." : "This device was signed out. Enter the passkey to sign in again.");
    } catch (e) { /* ignore */ }
    await endAccountSession(); // also end the account sign-in on this device
    if (window.GID_LOCK) window.GID_LOCK(); else location.reload();
  }
  async function devCheck() {
    if (document.visibilityState === "hidden" || offlineNow()) return;
    try {
      let st = await devBeat();
      let fresh = false; try { fresh = sessionStorage.getItem("gid-fresh-signin") === "1"; } catch (e) { /* ignore */ }
      // v49: the person has just signed in again on this phone: an old "signed out" mark on its device id must not sign him out again
      if (st && st !== "active" && fresh) { try { localStorage.removeItem(DEV_ID_KEY); } catch (e) { /* ignore */ } st = await devBeat(); }
      if (st === "active") { try { sessionStorage.removeItem("gid-fresh-signin"); } catch (e) { /* ignore */ } }
      else if (st) devKick(st);
    } catch (e) { /* no internet or table missing: try again later */ }
  }
  // The lock button: mark this device as signed out by its own user, then lock
  async function lockThisDevice() {
    try { await devUpdate(deviceId(), { status: "signed out", ended_at: nowIso(), ended_by: state.user }); } catch (e) { /* ignore */ }
    try { localStorage.removeItem(DEV_ID_KEY); } catch (e) { /* ignore */ }
    await endAccountSession();
    if (window.GID_LOCK) window.GID_LOCK();
  }
  const canEndDevices = (u) => isSysAdmin(u) || hasTag(u, "BACKUPADMIN");
  const minsAgo = (iso) => iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)) : 1e9;
  function agoTxt(iso) {
    const m = minsAgo(iso);
    if (m >= 1e9) return "never"; if (m < 1) return "just now"; if (m < 60) return m + " min ago";
    const h = Math.round(m / 60); if (h < 24) return h + " h ago"; const d = Math.round(h / 24); return d + (d === 1 ? " day ago" : " days ago");
  }
  function devState(d) {
    if (d.status === "terminated") return ["Signed out by admin", "r"];
    if (d.status === "signed out") return ["Signed out", "n"];
    const m = minsAgo(d.last_seen);
    if (m <= ONLINE_MIN) return ["Online now", "g"];
    if (m > 30 * 1440) return ["Not used 30+ days", "n"];
    return ["Signed in", "w"];
  }
  const devIcon = (d) => d.kind === "Computer" ? "🖥️" : d.kind === "Tablet" ? "📱" : "📱";
  function endDevice(d) {
    const who = staffName(d.staff_id);
    formModal("Sign out device", [{ name: "why", label: "Reason (optional, for the activity log)", help: "For example: phone lost, staff left, shared computer" }], async (v) => {
      await devUpdate(d.id, { status: "terminated", ended_at: nowIso(), ended_by: state.user, ended_note: v.why || "" });
      try { await Store.insert("audit_log", { at: nowIso(), actor_id: state.user, action: "Signed out device", tbl: "device_sessions", record_id: d.id, summary: (d.label || d.device_name) + " · " + who + (v.why ? " · " + v.why : "") }); } catch (e) { /* ignore */ }
      toast("Signed out. The device will lock within a minute if it is open.");
    }, "Sign out device", { extraHtml: `<p><b>${esc(d.label || d.device_name)}</b> · ${esc(who)}</p><p class="muted small">The app on that device locks and asks for the passkey again. Its data on the server is not changed.</p>` });
  }
  function endOthers(list) {
    formModal("Sign out all other devices", [{ name: "why", label: "Reason (optional, for the activity log)" }], async (v) => {
      for (const d of list) await devUpdate(d.id, { status: "terminated", ended_at: nowIso(), ended_by: state.user, ended_note: v.why || "" });
      try { await Store.insert("audit_log", { at: nowIso(), actor_id: state.user, action: "Signed out device", tbl: "device_sessions", record_id: "", summary: list.length + " devices signed out" + (v.why ? " · " + v.why : "") }); } catch (e) { /* ignore */ }
      toast(list.length + " devices signed out.");
    }, "Sign out " + list.length + " devices", { extraHtml: `<p class="muted small">Every device except this one locks and asks for the passkey again (${list.length} devices).</p>` });
  }
  function renameDevice(d) {
    formModal("Name this device", [{ name: "label", label: "Name", value: d.label || "", help: "For example: Site office laptop, Sophea's iPhone" }], async (v) => {
      await devUpdate(d.id, { label: v.label || null });
    }, "Save");
  }
  function openDevice(d) {
    const st = devState(d), mine = d.id === deviceId(), can_ = canEndDevices(me());
    detail(d.label || d.device_name, [["Status", chip(st[0], st[1])], ["Device", esc(devIcon(d) + " " + d.kind + " · " + d.os + " · " + d.browser)], ["Used by", esc(staffName(d.staff_id))],
      ["First signed in", d.first_seen ? fmtDate(d.first_seen) + " " + rTime(d.first_seen) : ""], ["Last active", d.last_seen ? fmtDate(d.last_seen) + " " + rTime(d.last_seen) + " · " + esc(agoTxt(d.last_seen)) : ""],
      d.status !== "active" ? ["Signed out", (d.ended_at ? fmtDate(d.ended_at) + " " + rTime(d.ended_at) : "") + (d.ended_by ? " · " + esc(staffName(d.ended_by)) : "") + (d.ended_note ? " · " + esc(d.ended_note) : "")] : null],
      (can_ ? btn("Rename", () => renameDevice(d)) : "") + (can_ && !mine && d.status === "active" ? btn("Sign out device", () => endDevice(d), "danger") : ""),
      mine ? '<p class="muted small">This is the device you are using now. Use the lock button in the menu to sign it out.</p>' : "");
  }
  function devicesCard(u) {
    if (!DEV.loaded && !DEV.tried) AFTER.push(() => { DEV.tried = true; devLoad().then(() => { if (state.route === "admin") swapCard(".devices", () => devicesCard(me())); }, () => { /* offline: the minute timer tries again */ }); });
    if (DEV.missing) return `<section class="card devices"><h2>Devices</h2><p class="warnline">The devices table is not in the database yet. Paste supabase/update-v18.sql into Supabase → SQL Editor and press Run.</p></section>`;
    const can_ = canEndDevices(u), me_ = deviceId();
    const all = DEV.list.slice().sort((a, b) => String(b.last_seen || "").localeCompare(String(a.last_seen || "")));
    const act_ = all.filter((d) => d.status === "active"), online = act_.filter((d) => minsAgo(d.last_seen) <= ONLINE_MIN);
    const phones = act_.filter((d) => d.kind !== "Computer").length, people = new Set(act_.map((d) => d.staff_id)).size;
    const ended30 = all.filter((d) => d.status !== "active" && minsAgo(d.ended_at || d.last_seen) <= 30 * 1440).length;
    const T = tabs("devices", [["on", "Signed in (" + act_.length + ")"], ["live", "Online now (" + online.length + ")"], ["off", "Signed out"]]);
    const q = String(state.search || "").toLowerCase();
    const rows = (T.cur === "on" ? act_ : T.cur === "live" ? online : all.filter((d) => d.status !== "active"))
      .filter((d) => !q || [d.label, d.device_name, staffName(d.staff_id)].join(" ").toLowerCase().includes(q));
    const others = act_.filter((d) => d.id !== me_);
    return `<section class="card devices"><div class="card-head"><h2>Devices</h2><div class="quick">${btn("Refresh", async () => { await devLoad(true); swapCard(".devices", () => devicesCard(me()), true); })}${can_ && others.length ? btn("Sign out all other devices", () => endOthers(others), "danger") : ""}</div></div>
      <p class="muted small">Every phone or computer that unlocked the app. Online now = used in the last ${ONLINE_MIN} minutes. ${can_ ? "Tap a device to rename it or sign it out." : "Only the System Admin can sign devices out."}</p>
      ${kpis5([["Signed-in devices", String(act_.length), people + " people"], ["Online now", String(online.length), "", online.length ? "g" : ""], ["Phones & tablets", String(phones), (act_.length - phones) + " computers"], ["Signed out (30 days)", String(ended30)]])}
      ${T.html}
      ${table([{ label: "Device", get: (d) => `<b>${devIcon(d)} ${esc(d.label || d.device_name)}</b>${d.id === me_ ? ' <span class="chip g">This device</span>' : ""}${d.label ? `<br><small class="muted">${esc(d.device_name)}</small>` : ""}` },
        { label: "Used by", get: (d) => esc(staffName(d.staff_id)) },
        { label: "Last active", get: (d) => esc(agoTxt(d.last_seen)) },
        { label: "Since", get: (d) => d.first_seen ? fmtDate(d.first_seen) : "" },
        { label: "Status", get: (d) => { const s = devState(d); return chip(s[0], s[1]); } },
        { label: "", get: (d) => can_ && d.id !== me_ && d.status === "active" ? `<button class="btn danger small" data-act="${act(() => endDevice(d))}">Sign out</button>` : "" }], rows, openDevice)}</section>`;
  }
  // report in now, every minute, and whenever the app comes back to the screen
  function devStart() {
    devCheck(); setInterval(devCheck, 60000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") devCheck(); });
    // Settings open: refresh only the Devices card, and never while the person is using the page
    setInterval(() => { if (state.route === "admin" && document.visibilityState === "visible" && !$("#modal") && !handsOn()) devLoad(true).then(() => { if (state.route === "admin") swapCard(".devices", () => devicesCard(me())); }); }, 60000);
  }
  // Replace one card on the page with fresh HTML (no full redraw: scroll, open lists and focus stay as they are)
  // (v22) If the person is busy (finger on the screen, scrolling, a window open, or working inside this card), try again a moment later
  // instead of giving up, so "Checking…" and the devices list always finish updating.
  const SWAP_WAIT = {};
  function swapCard(sel, make, force) {
    const old = document.querySelector(".main " + sel); if (!old) return;
    clearTimeout(SWAP_WAIT[sel]);
    if (!force && ($("#modal") || $("#lightbox") || $("#badges") || handsOn() || old.contains(document.activeElement))) {
      const route = state.route, tries = (SWAP_WAIT[sel + "#n"] || 0) + 1;
      SWAP_WAIT[sel + "#n"] = tries;
      if (tries < 400) SWAP_WAIT[sel] = setTimeout(() => { if (state.route === route) swapCard(sel, make); }, 1500);
      return;
    }
    SWAP_WAIT[sel + "#n"] = 0;
    const keepAfter = AFTER.splice(0);
    const tmp = document.createElement("div"); tmp.innerHTML = make();
    const fresh = tmp.firstElementChild; if (!fresh) { AFTER.push(...keepAfter); return; }
    old.replaceWith(fresh);
    AFTER.splice(0).forEach((f) => f()); AFTER.push(...keepAfter);
    if (typeof translateNow === "function") translateNow(fresh);
  }

  // ================= v23 Announcements: a message from the System Admin to everyone or to chosen departments / people =================
  // Only the System Admin and the backup admin write them. Each person gets one alert (and Telegram message through the
  // notifications trigger); unread ones show as a banner on Dashboard and My work until the person taps "Got it".
  const canAnnounce = (u) => !!u && (isSysAdmin(u) || hasTag(u, "BACKUPADMIN") || hasTag(u, "MD") || hasTag(u, "HR")); // owner: System Admin, backup admin, MD and HR
  const trTxt = (x) => (window.I18N && I18N.t && I18N.t(x)) || x; // Khmer for a browser confirm() question
  const ANN_MAX = 2000;
  const annDept = (s) => { const g = groupsOf(s)[0]; return DEPT_ORDER.includes(g) ? g : "ADMIN"; };
  const annRecipients = (a) => (Array.isArray(a && a.recipients) ? a.recipients : []);
  const annNotes = (a, to) => db.notifications.filter((n) => n.tbl === "announcements" && n.record_id === a.id && (!to || n.to_id === to));
  const annReadCount = (a) => new Set(annNotes(a).filter((n) => n.read).map((n) => n.to_id)).size;
  const annImportant = (a) => a.importance === "Important";
  function annAudienceHtml(a) {
    const au = (a && a.audience) || {};
    if (au.all) return "<span>Everyone</span>";
    const parts = (au.groups || []).map((g) => DEPT_NAME[g] || g), n = (au.staff || []).length;
    if (n) parts.push(n === 1 ? "1 person" : n + " people");
    return parts.length ? parts.map((p) => `<span>${esc(p)}</span>`).join(" · ") : "—";
  }
  // Announcements this person has not read yet and that still belong on the home screens
  function annForMe(u) {
    const t = today();
    return (db.announcements || []).filter((a) => a.status === "Sent" && annRecipients(a).includes(u.id) && annNotes(a, u.id).some((n) => !n.read)
      && (annImportant(a) || (a.pin_until && String(a.pin_until).slice(0, 10) >= t)))
      .sort((a, b) => String(b.sent_at).localeCompare(String(a.sent_at)));
  }
  // The banner (also used for the preview while writing; preview = no working buttons)
  function annBannerHtml(a, preview) {
    const msg = String(a.message || ""), long = !preview && msg.length > 280;
    const gotIt = preview ? `<button type="button" class="btn small primary" tabindex="-1">Got it</button>` : `<button class="btn small primary" data-act="${act(() => annGotIt(a))}">Got it</button>`;
    return `<section class="annc${annImportant(a) ? " imp" : ""}" role="status" aria-label="Announcement"><span class="annc-ic">${svgI("megaphone")}</span>
      <div class="annc-b"><div class="annc-h">${annImportant(a) ? chip("Important", "r") : ""}<b class="notr">${esc(a.title || "")}</b></div>
        <p class="annc-m notr">${esc(long ? msg.slice(0, 270).replace(/\s+\S*$/, "") + "…" : msg)}</p>
        <small class="annc-f"><span>Sent by</span> ${esc(staffName(a.sent_by))} · ${a.sent_at ? fmtDate(a.sent_at) + " " + timeOf(a.sent_at) : ""}</small></div>
      <div class="annc-a">${long ? `<button class="btn small" data-act="${act(() => openAnnouncement(a))}">Read all</button>` : ""}${gotIt}</div></section>`;
  }
  function annBanners(u) {
    const list = annForMe(u); if (!list.length) return "";
    return `<div class="annc-list">${list.slice(0, 3).map((a) => annBannerHtml(a)).join("")}${list.length > 3 ? `<p class="muted small">${list.length - 3} more announcements in Alerts.</p>` : ""}</div>`;
  }
  async function annGotIt(a) { await markSeen("announcements", a.id); renderKeep(); }
  function openAnnouncement(a) {
    if (!a) return;
    const u = me(), admin = canAnnounce(u), gone = a.status === "Withdrawn";
    if (!admin && !isAdminPage(u) && a.sent_by !== u.id && !annRecipients(a).includes(u.id)) { toast("This announcement was not sent to you.", true); return; }
    if (annNotes(a, u.id).some((n) => !n.read)) markSeen("announcements", a.id);
    annNotes(a, u.id).forEach((n) => { n.read = true; }); // (saved by markSeen) so the banner behind the window goes away now
    if (["home", "dashboard"].includes(state.route)) renderKeep();
    const n = annRecipients(a).length;
    detail("Announcement", [
      ["Title", `<b class="notr">${esc(a.title)}</b>`],
      gone && !admin ? ["Message", "This announcement was withdrawn."] : ["Message", `<div class="annc-m notr">${esc(a.message)}</div>`],
      ["Importance", annImportant(a) ? chip("Important", "r") : chip("Normal", "n")],
      ["Sent by", esc(staffName(a.sent_by))], ["Sent", a.sent_at ? fmtDate(a.sent_at) + " " + timeOf(a.sent_at) : ""],
      admin ? ["Sent to", annAudienceHtml(a) + ` <small class="muted">(${n})</small>`] : null,
      admin ? ["Read by", `${annReadCount(a)} / ${n}`] : null,
      ["Status", gone ? chip("Withdrawn", "n") : chip("Sent", "g")]],
      admin && !gone ? btn("Withdraw", () => annWithdraw(a), "danger") : "");
  }
  async function annWithdraw(a) {
    if (!canAnnounce(me())) { toast("Only the System Admin, HR or the MD can send announcements.", true); return; }
    if (!confirm(trTxt("Withdraw this announcement? It disappears from everyone's Dashboard and My work. It stays in the history."))) return;
    try {
      await patch("announcements", a.id, { status: "Withdrawn" }, "Announcement withdrawn: " + a.title);
      // the alerts of a withdrawn message no longer count as unread (one request for everyone)
      if (Store.mode === "supabase") { const { error } = await Store.client.from("notifications").update({ read: true }).eq("tbl", "announcements").eq("record_id", a.id).eq("read", false); if (error) throw new Error(error.message); }
      annNotes(a).forEach((x) => { x.read = true; }); if (Store.mode === "local") Store.writeLocal();
    } catch (e) { toast(e.message || String(e), true); return; }
    closeAllModals(); render(); updateBell(); toast("Announcement withdrawn");
  }
  function annCompose(u) {
    if (!canAnnounce(u)) return;
    formModal("New announcement", [
      { name: "title", label: "Title", required: true, help: "Short, for example: Office closed on Friday" },
      { name: "message", label: "Message", type: "textarea", required: true, help: "Line breaks are kept. Up to 2000 characters." },
      { name: "importance", label: "Importance", type: "select", options: ["Normal", "Important"], help: "Important stays at the top of Dashboard and My work until each person taps Got it. Normal shows there until it is read or until the date below." },
      { name: "pin_until", label: "Show on Dashboard and My work until", type: "date", value: isoAdd(today(), 3) },
      { name: "audience", label: "Send to", type: "select", options: [["all", "Everyone"], ["some", "Chosen departments or people"]] }
    ], async (v) => {
      const title = String(v.title || "").trim(), msg = String(v.message || "").replace(/\r\n?/g, "\n").trim();
      if (!title || !msg) throw new Error("Write a title and a message.");
      if (msg.length > ANN_MAX) throw new Error("The message is too long: up to 2000 characters.");
      const now_ = staffNow(); let ids, audience;
      if (v.audience === "some") {
        let sel = []; try { sel = JSON.parse(v.attendees || "[]"); } catch (x) { sel = []; }
        const live = new Set(now_.map((s) => s.id)); sel = sel.filter((id) => live.has(id));
        // a whole department ticked is saved as that department (the people list is fixed when the message is sent)
        const groups = DEPT_ORDER.filter((g) => { const mem = now_.filter((s) => annDept(s) === g); return mem.length && mem.every((s) => sel.includes(s.id)); });
        const inGroups = new Set(now_.filter((s) => groups.includes(annDept(s))).map((s) => s.id));
        audience = { groups, staff: sel.filter((id) => !inGroups.has(id)) }; ids = sel;
      } else { audience = { all: true }; ids = now_.map((s) => s.id); }
      ids = [...new Set(ids)].filter((id) => id !== u.id);
      if (!canAnnounce(me())) throw new Error("Only the System Admin, HR or the MD can send announcements.");
      if (!ids.length) throw new Error("Choose at least one person (other than you).");
      if (!confirm(trTxt(ids.length === 1 ? "Send to 1 person?" : "Send to " + ids.length + " people?"))) return false;
      const row = await save("announcements", { title: title.slice(0, 150), message: msg, importance: v.importance === "Important" ? "Important" : "Normal", audience, recipients: ids,
        sent_by: u.id, sent_at: nowIso(), pin_until: v.pin_until || "", status: "Sent" }, "Announcement sent: " + title.slice(0, 150));
      const at = nowIso();
      const sent = await insertNotes(ids.map((to) => Object.assign(noteRow(to, u.id, "announcements", row.id, { kind: "announcement", title: row.title, title_km: row.title }, at), { body: msg, module: "announcements" })));
      if (sent.length < ids.length) { toast("The announcement was saved, but the alerts could not be sent: " + (sent.length + " / " + ids.length), true); return; }
      updateBell(); toast(ids.length === 1 ? "Sent to 1 person" : "Sent to " + ids.length + " people");
    }, "Send", {
      extraHtml: `<div class="ann-pick" hidden>${peoplePicker([], "Departments and people")}</div>
        <div class="ann-prev"><span class="ann-prev-h">Preview: how people will see it</span><div class="ann-prev-b"></div></div>`,
      onReady: (m) => {
        wirePeoplePicker(m);
        const f = m.querySelector("#mform"), ta = f.querySelector('textarea[name="message"]'); ta.rows = 6; ta.maxLength = ANN_MAX; const ti = f.querySelector('input[name="title"]'), imp = f.querySelector('select[name="importance"]'); ti.maxLength = 150;
        const pick = m.querySelector(".ann-pick"), aud = f.querySelector('select[name="audience"]'), prev = m.querySelector(".ann-prev-b");
        const paint = () => {
          pick.hidden = aud.value !== "some";
          prev.innerHTML = annBannerHtml({ title: ti.value.trim() || "Title", message: ta.value.replace(/\r\n?/g, "\n").trim() || "Message", importance: imp.value, sent_by: u.id, sent_at: nowIso() }, true);
          if (typeof translateNow === "function") translateNow(prev);
        };
        f.addEventListener("input", paint); f.addEventListener("change", paint); paint();
      }
    });
  }
  function annCard(u) {
    const list = (db.announcements || []).slice().sort((a, b) => String(b.sent_at).localeCompare(String(a.sent_at))).slice(0, 40);
    const missing = (Store.missing || []).includes("announcements");
    return `<section class="card ann"><div class="card-head"><h2>Announcements</h2><div class="quick">${missing ? "" : btn("New announcement", () => annCompose(me()), "primary")}</div></div>
      <p class="muted small">Write a message to everyone, or to chosen departments or people. It shows at the top of their Dashboard and My work, in Alerts, and on Telegram.</p>
      ${missing ? '<p class="warnline">The announcements table is not in the database yet. Paste supabase/update-v23.sql into Supabase → SQL Editor and press Run.</p>' : ""}
      <div class="tscroll">${table([
        { label: "Sent", get: (a) => a.sent_at ? fmtDate(a.sent_at) + ` <small>${timeOf(a.sent_at)}</small>` : "" },
        { label: "Title", get: (a) => `<b class="notr">${esc(a.title)}</b>${annImportant(a) ? " " + chip("Important", "r") : ""}` },
        { label: "Sent by", get: (a) => esc(staffName(a.sent_by)) },
        { label: "Sent to", get: (a) => annAudienceHtml(a) },
        { label: "Read by", get: (a) => `${annReadCount(a)} / ${annRecipients(a).length}` },
        { label: "Status", get: (a) => a.status === "Withdrawn" ? chip("Withdrawn", "n") : chip("Sent", "g") },
        { label: "", get: (a) => a.status === "Sent" ? `<button class="btn danger small" data-act="${act(() => annWithdraw(a))}">Withdraw</button>` : "" }], list, openAnnouncement)}</div></section>`;
  }

  // File storage (System Admin / backup admin): v30 Google Drive (main choice), v29 OneDrive (kept for later)
  let ODBACK = false;
  function fileStorageCard(u) {
    if (!(isSysAdmin(u) || hasTag(u, "BACKUPADMIN"))) return "";
    if (!ODBACK && /[?&](onedrive|gdrive)=/.test(location.search)) { ODBACK = true; const ok = /[?&](onedrive|gdrive)=ok/.test(location.search), g = /[?&]gdrive=/.test(location.search);
      AFTER.push(() => { toast(ok ? (g ? "Google Drive connected. New photos and PDFs now go to Google Drive." : "OneDrive connected. New photos and PDFs now go to OneDrive.") : (g ? "Google Drive was not connected. Please try again, and tick every permission Google asks for." : "OneDrive was not connected. Please try again."), !ok);
        try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* keep the address */ } }); }
    const fs = settingVal("files_store") || {}, mode = fs.mode, gd = mode === "gdrive", od = mode === "onedrive", where = gd ? "Google Drive" : "OneDrive";
    if (Store.mode !== "supabase" || !sessionToken()) return `<section class="card"><h2>File storage</h2><p class="muted">Photos and PDFs are kept in this browser in the demo. In the real system you can connect Google Drive here.</p></section>`;
    const go = (path) => async () => { try { const j = await filesCall(path); location.href = j.url; } catch (e) { toast(e.message, true); } };
    const gBtn = btn(gd ? "Connect Google Drive again" : "Connect Google Drive", go("/google/connect"), gd ? "small" : "primary");
    const oBtn = od ? btn("Connect OneDrive again", go("/connect"), "small") : "";
    const stop = gd || od ? btn("Stop using " + where, () => confirmAction("Stop using " + where, [{ name: "why", label: "Reason (for the activity log)" }], async () => {
      await filesCall("/disconnect"); toast("New files go to Supabase again. Files already on " + where + " still open."); setTimeout(() => location.reload(), 800); }), "danger small") : "";
    return `<section class="card"><h2>File storage</h2>
      <p>${gd || od ? `Photos and PDFs go to <b>${where}</b> (${esc(fs.account || "connected")}), folder <b>GID Management</b>, sorted by project. Since ${fmtDate(fs.connected_at)}.` : "Photos and PDFs are stored in <b>Supabase</b> (free space: 1 GB)."}</p>
      <p class="muted small">${gd || od ? "Only signed-in staff can open the files, through short private links." : "Connect Google Drive to keep photos and PDFs there instead. First make the Google client (steps in docs/GOOGLE-DRIVE-SETUP.md), then press Connect and sign in with the Google account for GID files."}</p>
      <div class="quick">${gBtn}${oBtn}${stop}</div></section>`;
  }
  // v29: who PMs see
  function projectSettingsCard(u) {
    const pm = canSetPmScope(u);
    if (!pm) return "";
    const all = pmSeesAll();
    const pmHtml = `<h3>What Project Managers see</h3>
      <label class="chk"><input type="radio" name="pmscope" value="own" ${all ? "" : "checked"}> Only the projects they manage (standard)</label>
      <label class="chk"><input type="radio" name="pmscope" value="all" ${all ? "checked" : ""}> All projects</label>
      <p class="muted small">The MD, QS, Finance, Admin and the System Admin always see all projects.</p>`;
    if (pm) AFTER.push(() => document.querySelectorAll('input[name="pmscope"]').forEach((el) => el.addEventListener("change", async () => {
      if (!canSetPmScope(me())) return toast("Only the System Admin, MD or QS can change this", true);
      await putSetting("pm_scope", { mode: el.value }, el.value === "all" ? "PMs see all projects" : "PMs see only their own projects"); toast("Saved"); render(); })));
    return `<section class="card projset"><h2>Projects</h2>${pmHtml}</section>`;
  }
  // ================= v46 CLOSE-OUT (asked and approved by Jack, 5 Dec 2026) =================
  // Settings → Close-out, for the MD and the System Admin only. A project archived for 1 year or more, and company data
  // of a year 2 or more years old, can be exported (Google Drive and/or Download: record book PDF + Excel + restore file
  // + photos) and then deleted after 4 confirmations. The database function does the delete (gid_closeout_project /
  // gid_closeout_year); stock balances never change (deleted movements become one "Carried forward" line).
  const XLSX_LIB = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js", ZIP_LIB = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
  const canCloseout = (u) => !!u && (hasTag(u, "MD") || hasTag(u, "SYSADMIN"));
  const CO_TABLES = ["daily_reports", "requests", "purchase_orders", "documents", "cost_lines", "claims", "invoices", "inspections", "defects", "safety", "monthly_costs",
    "variations", "tests", "warranties", "handover_items", "events", "tasks", "project_members", "site_visits", "sub_contracts", "stores", "stock_moves"];
  const CO_NAMES = { daily_reports: "Daily reports", requests: "Requests", purchase_orders: "Purchase orders", documents: "Drawings", cost_lines: "Budget", claims: "Claims IPC",
    invoices: "Invoices", inspections: "Inspections", defects: "Defects", safety: "Safety", monthly_costs: "Monthly costs", variations: "Variations", tests: "Test sheets",
    warranties: "Warranties", handover_items: "Handover", events: "Meetings", tasks: "Tasks", project_members: "Team", site_visits: "Site visits", sub_contracts: "Subcontracts",
    sub_payments: "Subcontractor payments", stores: "Stores", stock_moves: "Stock moves", audit_log: "History", announcements: "Announcements", notifications: "Alerts", leave: "Leave and overtime" };
  const coDays = (d) => Math.floor((Date.parse(today()) - Date.parse(String(d).slice(0, 10))) / 864e5);
  const coReady = (p) => !!p.archived_on && !p.removed_at && coDays(p.archived_on) >= 365;
  const thisYear = () => Number(today().slice(0, 4));
  const yearOf = (x) => Number(String(x || "").slice(0, 4)) || 0;
  function coProjectBundle(p) {
    const tables = {}; const ids = new Set([p.id]);
    for (const t of CO_TABLES) { tables[t] = (db[t] || []).filter((r) => r.project_id === p.id); tables[t].forEach((r) => ids.add(r.id)); }
    const cids = new Set(tables.sub_contracts.map((c) => c.id));
    tables.sub_payments = (db.sub_payments || []).filter((x) => cids.has(x.contract_id)); tables.sub_payments.forEach((r) => ids.add(r.id));
    tables.audit_log = (db.audit_log || []).filter((a) => ids.has(a.record_id)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    tables.projects = [p];
    return { tables, ids };
  }
  function coYearBundle(y) {
    const inY = (d) => yearOf(d) === y;
    return { tables: {
      stock_moves: (db.stock_moves || []).filter((m) => inY(m.move_date)),
      leave: (db.requests || []).filter((r) => (r.type === "Leave" || r.type === "Overtime") && inY(r.created_at)),
      announcements: (db.announcements || []).filter((a) => inY(a.sent_at || a.created_at)),
      notifications: (db.notifications || []).filter((n) => inY(n.at || n.created_at)),
      audit_log: (db.audit_log || []).filter((a) => inY(a.at || a.created_at)) } };
  }
  const yearClosed = (y) => settingVal("closeout_year:" + y);
  function coYears() {
    const ys = new Set();
    (db.stock_moves || []).forEach((m) => ys.add(yearOf(m.move_date)));
    (db.audit_log || []).forEach((a) => ys.add(yearOf(a.at)));
    (db.requests || []).forEach((r) => { if (r.type === "Leave" || r.type === "Overtime") ys.add(yearOf(r.created_at)); });
    (db.announcements || []).forEach((a) => ys.add(yearOf(a.sent_at || a.created_at)));
    (db.app_settings || []).forEach((x) => { const m = /^closeout_year:(\d{4})$/.exec(x.key); if (m) ys.add(Number(m[1])); });
    return [...ys].filter((y) => y > 2000 && y < thisYear()).sort();
  }
  const coCount = (tables) => Object.entries(tables).filter(([t]) => t !== "projects").reduce((n, [, rows]) => n + rows.length, 0);
  const photosOf = (r) => [].concat(r.photos || [], r.photo ? [r.photo] : [], r.delivered_photo ? [r.delivered_photo] : [], r.file_url ? [r.file_url] : [],
    (Array.isArray(r.evidence) ? r.evidence : []).map((e) => (e && (e.url || e.src || e.data)) || e)).filter((x) => typeof x === "string" && x);
  // one Excel cell per value: people by name, files by name, long text cut at Excel's limit
  function coCell(k, v) {
    if (v == null) return "";
    if (typeof v === "string") {
      if (/^data:/.test(v)) return "[file]";
      if ((/(_id|_by|^by)$/.test(k) || ["requester_id", "author_id", "owner_id", "assigned_to", "raised_by", "reported_by", "inspector_id", "pm_id", "actor_id", "to_id"].includes(k)) && byId("staff", v)) return staffName(v);
      return v.length > 32000 ? v.slice(0, 32000) : v;
    }
    if (typeof v === "object") { const j = JSON.stringify(v, (kk, vv) => typeof vv === "string" && /^data:/.test(vv) ? "[file]" : vv); return j.length > 32000 ? j.slice(0, 32000) : j; }
    return v;
  }
  async function coXlsx(sheets) {
    await loadScript(XLSX_LIB);
    const X = window.XLSX, wb = X.utils.book_new();
    for (const [name, rows] of sheets) {
      const flat = rows.map((r) => { const o = {}; for (const k of Object.keys(r)) if (k !== "_pending") o[k] = coCell(k, r[k]); return o; });
      const ws = X.utils.json_to_sheet(flat.length ? flat : [{ Note: "None recorded" }]);
      const keys = Object.keys(flat[0] || { Note: 1 }); ws["!cols"] = keys.map((k) => ({ wch: Math.min(60, Math.max(10, k.length + 2, ...flat.slice(0, 200).map((r) => String(r[k] == null ? "" : r[k]).length + 2))) }));
      X.utils.book_append_sheet(wb, ws, String(name).slice(0, 31));
    }
    return new Blob([X.write(wb, { type: "array", bookType: "xlsx" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  const coT = (head, rows) => rows.length ? `<table class="sf-t sf-cols"><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c == null ? "" : c)}</td>`).join("")}</tr>`).join("")}</table>` : `<p class="muted">None recorded.</p>`;
  const coH = (n, t) => `<h2><i>${n}</i>${esc(t)}</h2>`;
  const money0 = (v) => v == null || v === "" ? "" : "$" + Math.round(Number(v)).toLocaleString("en-US");
  // the readable record book (same sections as the sample Jack approved)
  async function coProjectPdf(p, T) {
    const n = (t) => T[t] || [];
    const hist = n("audit_log").map((a) => [fmtDate(a.at), staffName(a.actor_id), a.action, a.summary]);
    ["requests", "variations", "claims", "sub_payments"].forEach((t) => n(t).forEach((r) => (r.history || []).forEach((h) => hist.push([fmtDate(h.at), staffName(h.by), h.action, (r.ref_no || r.vo_no || r.ipc_no || r.pc_no || "") + " " + (r.title || r.period || "") + (h.note ? " · " + h.note : "")]))));
    const reports = n("daily_reports").slice().sort((a, b) => String(a.report_date + (a.session || "")).localeCompare(String(b.report_date + (b.session || ""))));
    const blocks = [
      coH(1, "Summary and money") + coT(["Item", "Value"], [["Client", p.client], ["Location", p.location], ["Project Manager", staffName(p.pm_id)], ["Dates", fmtDate(p.start_date) + " → " + fmtDate(p.end_date)],
        ["Contract value", money0(p.contract_value)], ["Final progress", (p.progress || 0) + "%"], ["Archived", fmtDate(p.archived_on)], ["Certified (IPCs)", money0(sum(n("claims"), (c) => Number(c.certified) || 0))],
        ["Budget (BOQ)", money0(sum(n("cost_lines"), (c) => Number(c.budget) || 0))], ["Actual cost", money0(sum(n("cost_lines"), (c) => Number(c.actual) || 0))], ["Exported", fmtDate(today()) + " by " + staffName(state.user)]]),
      coH(2, "Team") + coT(["Name", "Role", "Job title"], n("project_members").map((m) => [staffName(m.staff_id), m.role, (byId("staff", m.staff_id) || {}).title])),
      coH(3, "Progress by scope") + coT(["Scope", "Share", "Progress"], (p.scopes || []).map((x) => [x.scope || x.name, (x.weight || "") + "%", (x.progress || 0) + "%"])),
      coH(4, "Daily site reports") + coT(["Date", "Session", "By", "Workers", "Work done / plan", "Issues", "Location"], reports.map((r) => [fmtDate(r.report_date), r.kind === "Design" ? "Design" : r.session || "End of day", staffName(r.author_id), r.manpower, r.work_done || r.plan || "", r.issues || "", r.loc_status || ""])),
      coH(5, "Requests and purchase orders") + coT(["No.", "Type", "Title", "By", "Amount", "Status"], n("requests").map((r) => [r.ref_no, r.type, r.title, staffName(r.requester_id), money0(r.amount), r.status]))
        + coT(["PO", "Supplier", "Description", "Amount", "Status"], n("purchase_orders").map((x) => [x.po_no, (byId("suppliers", x.supplier_id) || {}).name, x.description, money0(x.amount), x.status])),
      coH(6, "Variations (VO)") + coT(["VO", "Title", "Asked by", "Date", "Amount", "Status"], n("variations").map((v) => [v.vo_no, v.title, v.asked_by, fmtDate(v.asked_date), money0(v.amount), v.status])),
      coH(7, "Claims, invoices and payments") + coT(["IPC", "Period", "Claimed", "Certified", "Status"], n("claims").map((c) => [c.ipc_no, c.period, money0(c.claimed), money0(c.certified), c.status]))
        + coT(["No.", "In/Out", "Party", "Amount", "Status"], n("invoices").map((i) => [i.inv_no, i.direction, i.party, money0(i.amount), i.status])),
      coH(8, "Subcontractors") + coT(["Subcontractor", "Scope", "Contract", "Retention", "Status"], n("sub_contracts").map((c) => [(byId("subcontractors", c.sub_id) || {}).name, c.scope, money0(c.contract_value), (c.retention_pct || 0) + "%", c.status]))
        + coT(["Claim", "Claimed", "Certified", "Status"], n("sub_payments").map((x, i) => [x.pc_no || "Claim " + (i + 1), money0(x.claimed), money0(x.certified), x.status])),
      coH(9, "Drawings and documents") + coT(["No.", "Title", "Type", "Rev", "Status", "Owner"], n("documents").map((x) => [x.doc_no, x.title, x.doc_type, x.revision, x.status, staffName(x.owner_id)])),
      coH(10, "QA/QC") + coT(["Inspection", "Area", "Inspector", "Date", "Result"], n("inspections").map((x) => [x.title, x.area, staffName(x.inspector_id), fmtDate(x.insp_date), x.result]))
        + coT(["Defect location", "Description", "Priority", "Status"], n("defects").map((x) => [x.location, x.description, x.priority, x.status]))
        + coT(["Test", "System", "Type", "Result"], n("tests").map((x) => [x.test_no, x.system, x.test_type, x.result])),
      coH(11, "Safety") + coT(["Date", "Type", "Description", "Status"], n("safety").map((x) => [fmtDate(x.rec_date), x.rec_type, x.description, x.status])),
      coH(12, "Stock used on this project") + coT(["Date", "Item", "Qty", "Move", "Ref"], n("stock_moves").map((x) => [fmtDate(x.move_date), (byId("stock_items", x.item_id) || {}).name, x.qty, x.move_type, x.ref])),
      coH(13, "Tasks, meetings, warranties") + coT(["Task", "Assigned to", "Due", "Status"], n("tasks").map((x) => [x.title, staffName(x.assignee_id), fmtDate(x.due_date), x.status]))
        + coT(["Meeting", "Type", "Date"], n("events").map((x) => [x.title, x.type, fmtDate(x.date)])) + coT(["Warranty", "Supplier", "Until"], n("warranties").map((x) => [x.item, x.supplier, fmtDate(x.end_date)])),
      coH(14, "History") + coT(["When", "Who", "Action", "Details"], hist.sort((a, b) => 0))];
    const photos = [];
    reports.forEach((r) => (r.photos || []).forEach((src, i) => photos.push({ src, cap: fmtDate(r.report_date) + " · " + (r.session || "") + ((r.captions || [])[i] ? " · " + r.captions[i] : "") })));
    sfCss();
    return makePdf({ lang: "en", no: p.code, fileName: p.code + " - Project record book.pdf", returnBlob: true,
      head: `<div class="rp-top">${pdfLogo()}<div class="rp-title"><h1 class="sf-h1">Project close-out record</h1><small>${esc(p.code)} · ${esc(p.name)}</small></div></div>`,
      mini: (x) => `<div class="rp-mini"><span><b>${x}</b> · ${esc(p.code)}</span><span>Close-out record</span></div>`, contTitle: "Project close-out record (continued)", photoTitle: "Site photos",
      blocks, photos: photos.slice(0, 300), footLeft: "GID Management System · exported " + esc(fmtDate(today())), pageLabel: (a, b) => "Page " + a + " of " + b });
  }
  async function coYearPdf(y, T) {
    const blocks = [coH(1, "Summary") + coT(["Data", "Records"], Object.entries(T).map(([t, rows]) => [CO_NAMES[t] || t, rows.length])),
      coH(2, "Leave and overtime") + coT(["No.", "Type", "By", "Title", "Status", "Sent"], T.leave.map((r) => [r.ref_no, r.type, staffName(r.requester_id), r.title, r.status, fmtDate(r.created_at)])),
      coH(3, "Stock movements") + coT(["Date", "Item", "Store", "Qty", "Move", "Project"], T.stock_moves.map((m) => [fmtDate(m.move_date), (byId("stock_items", m.item_id) || {}).name, (byId("stores", m.store_id) || {}).name, m.qty, m.move_type, projLabel(m.project_id)])),
      coH(4, "Announcements") + coT(["Sent", "Title", "By"], T.announcements.map((a) => [fmtDate(a.sent_at), a.title, staffName(a.sent_by)])),
      `<p class="muted">The activity log (${T.audit_log.length} lines) and the alerts (${T.notifications.length}) are in the Excel file.</p>`];
    sfCss();
    return makePdf({ lang: "en", no: "Year " + y, fileName: "GID " + y + " - Company record book.pdf", returnBlob: true,
      head: `<div class="rp-top">${pdfLogo()}<div class="rp-title"><h1 class="sf-h1">Company close-out record ${y}</h1><small>Stock, leave and overtime, announcements, activity log</small></div></div>`,
      mini: (x) => `<div class="rp-mini"><span><b>${x}</b> · ${y}</span><span>Close-out record</span></div>`, contTitle: "Company close-out record " + y + " (continued)", photoTitle: "",
      blocks, photos: [], footLeft: "GID Management System · exported " + esc(fmtDate(today())), pageLabel: (a, b) => "Page " + a + " of " + b });
  }
  const coSafe = (x) => String(x || "").replace(/[\\/:*?"<>|]+/g, "-").trim();
  // files of the package: [{ name, blob }] and the list of photos/drawings to add (refs)
  async function coBuild(kind, key, onStep) {
    const step = (t) => { if (onStep) onStep(t); };
    let base, tables, pdf, sheets, files = [];
    if (kind === "project") {
      const p = byId("projects", key); ({ tables } = coProjectBundle(p)); base = coSafe(p.code + " " + p.name);
      step("Making the record book (PDF)…"); pdf = await coProjectPdf(p, tables);
      sheets = [["Summary", [{ Code: p.code, Name: p.name, Client: p.client, Location: p.location, PM: staffName(p.pm_id), Start: p.start_date, Finish: p.end_date, "Contract value": p.contract_value, "Progress %": p.progress, Archived: p.archived_on, Exported: today() }]]]
        .concat(Object.keys(tables).filter((t) => t !== "projects").map((t) => [CO_NAMES[t] || t, tables[t]]));
      files.push({ name: p.code + " - Project record book.pdf", blob: pdf });
    } else {
      ({ tables } = coYearBundle(key)); base = "GID " + key + " company data";
      step("Making the record book (PDF)…"); pdf = await coYearPdf(key, tables);
      sheets = Object.keys(tables).map((t) => [CO_NAMES[t] || t, tables[t]]);
      files.push({ name: "GID " + key + " - Company record book.pdf", blob: pdf });
    }
    step("Making the Excel file…");
    files.push({ name: (kind === "project" ? byId("projects", key).code + " - Project data" : "GID " + key + " - Company data") + ".xlsx", blob: await coXlsx(sheets) });
    const restore = JSON.stringify({ gid_restore: 1, kind, key, exported_at: nowIso(), exported_by: state.user, tables }, (k, v) => v, 1);
    files.push({ name: (kind === "project" ? byId("projects", key).code : "GID " + key) + " - Restore file (for System Admin).json", blob: new Blob([restore], { type: "application/json" }) });
    const media = [];
    const mediaName = (t, r, i) => t === "documents" ? "Drawings/" + coSafe(r.doc_no + " rev " + (r.revision || 0)) + (i ? " (" + (i + 1) + ")" : "")
      : "Photos/" + (CO_NAMES[t] || t) + "/" + coSafe((r.report_date || r.rec_date || r.insp_date || String(r.created_at || "").slice(0, 10)) + " " + (r.session || r.ref_no || r.vo_no || "") + " " + staffName(r.author_id || r.raised_by || "").split(" ")[0] + " " + (i + 1));
    if (kind === "project") Object.entries(tables).forEach(([t, rows]) => rows.forEach((r) => photosOf(r).forEach((ref, i) => media.push({ ref, name: mediaName(t, r, i) }))));
    const links = media.filter((m) => isRef(m.ref)).map((m) => m.name + "\t" + (String(m.ref).startsWith("gd:") ? "https://drive.google.com/file/d/" + String(m.ref).slice(3) + "/view" : m.ref)).join("\r\n");
    files.push({ name: "READ ME.txt", blob: new Blob([`GID Management System - close-out package\r\n${base}\r\nExported ${fmtDate(today())} by ${staffName(state.user)}\r\n\r\n1. Record book (PDF): read everything.\r\n2. Data (Excel): the same data, one sheet per topic.\r\n3. Photos / Drawings: the original files.\r\n4. Restore file: lets the System Admin put the data back into the app. No need to open it.\r\n` + (links ? "\r\nFiles kept in Google Drive:\r\n" + links + "\r\n" : "")], { type: "text/plain" }) });
    return { base, files, media, records: coCount(tables), tables };
  }
  const extOf = (blob, ref) => { const t = String((blob && blob.type) || ""); return t.includes("pdf") ? ".pdf" : t.includes("png") ? ".png" : t.includes("svg") ? ".svg" : /\.pdf$/i.test(ref) ? ".pdf" : ".jpg"; };
  async function coFetchMedia(m) { const url = await resolveRef(m.ref); const r = await fetch(url, { mode: "cors", credentials: "omit" }); if (!r.ok) throw new Error(r.status); return r.blob(); }
  // Download: one ZIP with everything (photos included when they can be read)
  async function coDownload(pk, onStep) {
    await loadScript(ZIP_LIB);
    const zip = new window.JSZip(), root = zip.folder(pk.base); let got = 0, miss = 0;
    pk.files.forEach((f) => root.file(f.name, f.blob));
    for (let i = 0; i < pk.media.length; i++) {
      if (onStep) onStep("Adding photos and drawings " + (i + 1) + " of " + pk.media.length + "…");
      try { const b = await coFetchMedia(pk.media[i]); root.file(pk.media[i].name + extOf(b, pk.media[i].ref), b); got++; } catch (e) { miss++; }
    }
    if (onStep) onStep("Packing the ZIP…");
    const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
    const name = pk.base + " - close-out package.zip", a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return { name, size: blob.size, got, miss };
  }
  // Google Drive: the PDF, Excel, restore file and READ ME go to GID Management/Archive/<year>/<name>; photos already in Drive stay where they are (their links are in READ ME)
  async function coToDrive(pk, onStep) {
    if (!oneDriveOn()) throw new Error("Google Drive is not connected. Connect it in Settings → Files & data, or choose Download.");
    const folder = ["Archive", today().slice(0, 4), pk.base].join("/"); const refs = [];
    for (let i = 0; i < pk.files.length; i++) {
      const f = pk.files[i]; if (onStep) onStep("Saving to Google Drive " + (i + 1) + " of " + pk.files.length + "…");
      const j = await filesCall("/upload", { headers: { "content-type": f.blob.type || "application/octet-stream", "x-file-name": f.name, "x-folder": folder }, body: f.blob });
      refs.push(j.ref || "gd:" + j.id);
    }
    return { folder: "GID Management/" + folder, refs };
  }
  // the delete itself (database function in the real system; same rules in the demo)
  async function coDelete(kind, key, reason, pkgRef) {
    if (Store.mode === "supabase") {
      const fn = kind === "project" ? "gid_closeout_project" : "gid_closeout_year";
      const args = kind === "project" ? { p_id: key, p_reason: reason, p_package: pkgRef } : { p_year: key, p_reason: reason, p_package: pkgRef };
      const { data, error } = await Store.client.rpc(fn, args);
      if (error) throw new Error(CO_ERR[String(error.message).replace(/^.*?(\w+)$/, "$1")] || error.message);
      await Store.loadAllRemote(); return data || {};
    }
    return coDeleteLocal(kind, key, reason, pkgRef);
  }
  const CO_ERR = { not_ready: "Not ready yet: a project after 1 year archived, a year when it is 2 years old.", already_removed: "Already deleted.", site_store_not_empty: "This project's site store still holds stock. Move the stock back to the main store first.",
    not_allowed: "Only the MD or the System Admin can do this.", not_signed_in: "You were signed out. Please sign in again.", no_package: "Export the package first.", no_reason: "Give a reason." };
  function coDeleteLocal(kind, key, reason, pkgRef) {
    const by = state.user, carry = [];
    const carryFwd = (moves, date, ref, note) => { const g = {}; moves.forEach((m) => { const k = m.item_id + "|" + m.store_id; g[k] = (g[k] || 0) + Number(m.qty || 0); });
      Object.entries(g).forEach(([k, q]) => { if (q) { const [item_id, store_id] = k.split("|"); carry.push({ id: uid(), created_at: nowIso(), move_date: date, item_id, store_id, qty: q, move_type: "Carried forward", project_id: null, ref, by_id: by, note }); } }); };
    let total = 0;
    if (kind === "project") {
      const p = byId("projects", key);
      if (!p || p.removed_at) throw new Error(CO_ERR.already_removed); if (!coReady(p)) throw new Error(CO_ERR.not_ready);
      const { tables, ids } = coProjectBundle(p), siteStores = new Set(tables.stores.map((x) => x.id));
      const held = {}; (db.stock_moves || []).filter((m) => siteStores.has(m.store_id)).forEach((m) => { held[m.item_id] = (held[m.item_id] || 0) + Number(m.qty || 0); });
      if (Object.values(held).some((q) => q)) throw new Error(CO_ERR.site_store_not_empty);
      carryFwd(db.stock_moves.filter((m) => m.project_id === p.id && !siteStores.has(m.store_id)), today(), p.code, "Close-out of " + p.code);
      const drop = (t, f) => { const n0 = (db[t] || []).length; db[t] = (db[t] || []).filter((r) => !f(r)); return n0 - db[t].length; };
      total += drop("stock_moves", (m) => m.project_id === p.id || siteStores.has(m.store_id));
      const cids = new Set(tables.sub_contracts.map((c) => c.id)); total += drop("sub_payments", (x) => cids.has(x.contract_id));
      CO_TABLES.filter((t) => t !== "stock_moves").forEach((t) => { total += drop(t, (r) => r.project_id === p.id); });
      drop("notifications", (n) => ids.has(n.record_id)); drop("audit_log", (a) => ids.has(a.record_id));
      Object.assign(p, { status: "Removed", removed_at: nowIso(), removed_by: by, removed_note: reason, package_ref: pkgRef });
      db.audit_log.push({ id: uid(), created_at: nowIso(), at: nowIso(), actor_id: by, action: "Closed out", tbl: "projects", record_id: p.id, summary: p.code + " " + p.name + " deleted after export (" + total + " records). Package: " + pkgRef + ". Reason: " + reason });
    } else {
      const y = Number(key); if (y > thisYear() - 2) throw new Error(CO_ERR.not_ready);
      const inY = (d) => yearOf(d) === y, drop = (t, f) => { const n0 = (db[t] || []).length; db[t] = (db[t] || []).filter((r) => !f(r)); return n0 - db[t].length; };
      carryFwd(db.stock_moves.filter((m) => inY(m.move_date)), y + "-12-31", "Year " + y, "Close-out of year " + y);
      total += drop("stock_moves", (m) => inY(m.move_date));
      total += drop("requests", (r) => (r.type === "Leave" || r.type === "Overtime") && inY(r.created_at));
      total += drop("announcements", (a) => inY(a.sent_at || a.created_at));
      total += drop("notifications", (n) => inY(n.at || n.created_at));
      total += drop("audit_log", (a) => inY(a.at || a.created_at));
      db.audit_log.push({ id: uid(), created_at: nowIso(), at: nowIso(), actor_id: by, action: "Closed out", tbl: "year", record_id: String(y), summary: "Year " + y + " company data deleted after export (" + total + " records). Package: " + pkgRef + ". Reason: " + reason });
      db.app_settings.push({ id: uid(), created_at: nowIso(), key: "closeout_year:" + y, value: { at: nowIso(), by, package: pkgRef, records: total }, updated_by: by, updated_at: nowIso() });
    }
    db.stock_moves.push(...carry); Store.writeLocal();
    return { ok: true, records: total };
  }
  // after a delete: the MD and System Admin are told (Telegram)
  async function coTell(text) {
    const to = staffNow().filter((s) => hasTag(s, "MD") || hasTag(s, "SYSADMIN"));
    try { await Store.insertMany("notifications", to.map((s) => ({ to_id: s.id, actor_id: state.user, title: "Close-out done", body: text, tbl: "projects", record_id: "", read: false, at: nowIso(), kind: "info", module: "admin" }))); } catch (e) { /* the activity log has it anyway */ }
  }
  // Export only, or export then delete: 4 steps with confirmations
  function closeoutWizard(kind, key, mode) {
    const u = me(); if (!canCloseout(u)) return toast(CO_ERR.not_allowed, true);
    const p = kind === "project" ? byId("projects", key) : null, label = p ? p.code : "Year " + key, del = mode === "delete";
    const ready = kind === "project" ? coReady(p) : Number(key) <= thisYear() - 2 && !yearClosed(key);
    if (del && !ready) return toast(CO_ERR.not_ready, true);
    const drive = oneDriveOn();
    let pk = null, saved = null, dl = null, stepNo = 1;
    const steps = (n) => `<div class="co-steps">${(del ? ["1 Export", "2 Check", "3 Type code", "4 Delete"] : ["1 Export", "2 Check"]).map((s, i) => `<span class="${i + 1 === n ? "on" : i + 1 < n ? "done" : ""}">${s}</span>`).join("")}</div>`;
    const title = (del ? "Close out " : "Export ") + label;
    const show = (n, html) => { stepNo = n; const m = $("#modal .modal-body"); if (m && $("#modal").dataset.title === title) { m.innerHTML = steps(n) + html; wire(); } else openModal(title, steps(n) + html, () => wire()); };
    const busy = (t) => { const b = $("#co-busy"); if (b) b.textContent = t; };
    function step1() {
      show(1, `<p>${del ? "Before deleting, keep a copy of" : "Make a copy of"} <b>${esc(label)}</b>${p ? " · " + esc(p.name) : ""}. Choose where:</p>
        <label class="chk"><input type="radio" name="co-w" value="drive" ${drive ? "checked" : "disabled"}> Save to Google Drive (folder GID Management / Archive / ${today().slice(0, 4)})${drive ? "" : ` <small class="muted">· not connected${Store.mode === "supabase" ? ": connect it in Files & data" : " in the demo"}</small>`}</label>
        <label class="chk"><input type="radio" name="co-w" value="download" ${drive ? "" : "checked"}> Download to this device (ZIP)</label>
        <label class="chk"><input type="radio" name="co-w" value="both" ${drive ? "" : "disabled"}> Both</label>
        <p class="muted small" id="co-busy"></p>
        <div class="form-actions"><button type="button" class="btn" data-co="cancel">Cancel</button><button type="button" class="btn primary" data-co="export">Export now</button></div>`);
    }
    function step2() {
      const T = pk.tables, rows = Object.entries(T).filter(([t, r]) => t !== "projects" && r.length).map(([t, r]) => `<li>✓ ${esc(CO_NAMES[t] || t)}: ${r.length}</li>`).join("");
      show(2, `${saved ? `<p class="co-ok"><b>✓ Saved to Google Drive</b> · ${esc(saved.folder)}</p>` : ""}${dl ? `<p class="co-ok"><b>✓ Downloaded</b> · ${esc(dl.name)} (${Math.max(1, Math.round(dl.size / 1024))} KB)${pk.media.length ? ` · ${dl.got} of ${pk.media.length} photos and drawings` : ""}</p>${dl.miss ? `<p class="warnline">${dl.miss} file(s) could not be read; their Google Drive links are in READ ME.txt.</p>` : ""}` : ""}
        <ul class="co-list"><li>✓ Record book (PDF)</li><li>✓ Data (Excel)</li><li>✓ Restore file</li>${rows}</ul><p class="muted small">${pk.records} records in total.</p>
        ${del ? `<label class="chk"><input type="checkbox" id="co-checked"> I opened the package and checked it.</label>
        <div class="form-actions"><button type="button" class="btn" data-co="stop">Stop here (keep the data)</button><button type="button" class="btn danger" data-co="next2">Continue to delete</button></div>`
        : `<div class="form-actions"><button type="button" class="btn primary" data-co="cancel">Done</button></div>`}`);
    }
    function step3() {
      show(3, `<div class="co-danger"><b>This deletes ${esc(label)} from the system for every user.</b><br>${pk.records} records. The package you exported stays.${kind === "project" ? " Stock balances stay the same." : " Staff, stock items and stock balances stay."}</div>
        <label class="field"><span>Type ${esc(kind === "project" ? "the project code" : "the year")} to confirm</span><input id="co-code" autocomplete="off" placeholder="${esc(p ? p.code : String(key))}"></label>
        <label class="field"><span>Reason (for the activity log)</span><input id="co-why" value="${esc(kind === "project" ? "Archived 1 year, close-out done" : "Older than 2 years, close-out done")}"></label>
        <div class="form-actions"><button type="button" class="btn" data-co="cancel">Cancel</button><button type="button" class="btn danger" data-co="next3">Next</button></div>`);
    }
    let why = "";
    function step4() {
      show(4, `<div class="co-danger"><b>Last check: delete ${esc(label)} now?</b><br>This cannot be undone in the app. Only the restore file can bring it back.</div>
        <p class="muted small">${kind === "project" ? `A line stays in Projects → Archived: "${esc(label)} removed ${esc(fmtDate(today()))} by ${esc(staffName(state.user))}", with where the package is.` : "The year is marked as closed out."} The MD and the System Admin get a message.</p>
        <p class="muted small" id="co-busy"></p>
        <div class="form-actions"><button type="button" class="btn" data-co="cancel">Cancel</button><button type="button" class="btn danger" data-co="delete">Delete for good</button></div>`);
    }
    function wire() {
      const m = $("#modal"); if (!m) return;
      m.querySelectorAll("[data-co]").forEach((b) => b.onclick = async () => {
        const a = b.dataset.co;
        if (a === "cancel" || a === "stop") { closeModal(); render(); return; }
        if (a === "export") {
          const w = (m.querySelector('input[name="co-w"]:checked') || {}).value || "download";
          m.querySelectorAll("button").forEach((x) => { x.disabled = true; });
          try {
            pk = await coBuild(kind, key, busy);
            if (w === "drive" || w === "both") saved = await coToDrive(pk, busy);
            if (w === "download" || w === "both") dl = await coDownload(pk, busy);
            await log("Exported", kind === "project" ? "projects" : "year", String(key), label + " close-out package " + (saved ? "saved to Google Drive (" + saved.folder + ")" : "") + (saved && dl ? " and " : "") + (dl ? "downloaded" : ""));
            step2();
          } catch (e) { m.querySelectorAll("button").forEach((x) => { x.disabled = false; }); busy(""); toast("Export failed: " + e.message, true); }
          return;
        }
        if (a === "next2") { if (!$("#co-checked").checked) return toast("Tick that you opened and checked the package.", true); step3(); return; }
        if (a === "next3") {
          const code = String($("#co-code").value || "").trim(); why = String($("#co-why").value || "").trim();
          if (code.toUpperCase() !== String(p ? p.code : key).toUpperCase()) return toast("The " + (p ? "project code" : "year") + " does not match.", true);
          if (!why) return toast("Give a reason.", true);
          step4(); return;
        }
        if (a === "delete") {
          m.querySelectorAll("button").forEach((x) => { x.disabled = true; }); busy("Deleting…");
          const pkg = saved ? "Google Drive: " + saved.folder : "Downloaded: " + dl.name + " (" + fmtDate(today()) + ")";
          try {
            const r = await coDelete(kind, key, why, pkg);
            await coTell(label + " deleted by " + staffName(state.user) + " after export (" + (r.records || 0) + " records). Package: " + pkg);
            closeModal(); render(); toast(label + " deleted. Package: " + pkg);
          } catch (e) { m.querySelectorAll("button").forEach((x) => { x.disabled = false; }); busy(""); toast(e.message, true); }
        }
      });
    }
    step1();
  }
  function closeoutCard(u) {
    const projs = db.projects.filter((p) => p.archived_on).sort((a, b) => String(a.archived_on).localeCompare(String(b.archived_on)));
    const live = projs.filter((p) => !p.removed_at), gone = projs.filter((p) => p.removed_at);
    const pRow = (p) => { const T = coProjectBundle(p).tables, d = coDays(p.archived_on), ready = coReady(p);
      return `<div class="co-row"><div><b>${esc(p.code)}</b> · ${esc(p.name)}<small>Archived ${esc(fmtDate(p.archived_on))} (${d >= 365 ? Math.floor(d / 365) + " year" + (d >= 730 ? "s" : "") : d + " day" + (d === 1 ? "" : "s")})</small></div>
        <div><small>Contains</small>${T.daily_reports.length} reports · ${T.requests.length} requests · ${T.documents.length} drawings · ${coCount(T)} records</div>
        <div>${ready ? '<span class="co-due">Ready to close out</span>' : `<span class="muted small">Ready ${esc(fmtDate(new Date(Date.parse(p.archived_on) + 365 * 864e5).toISOString()))}</span>`}</div>
        <div class="co-acts">${btn("Export", () => closeoutWizard("project", p.id, "export"), "small")}<button class="btn small danger" ${ready ? "" : "disabled"} data-act="${act(() => closeoutWizard("project", p.id, "delete"))}">Delete…</button></div></div>`; };
    const years = coYears();
    const yRow = (y) => { const T = coYearBundle(y).tables, closed = yearClosed(y), ready = y <= thisYear() - 2 && !closed;
      return `<div class="co-row"><div><b>Year ${y}</b><small>${closed ? "Closed out " + esc(fmtDate(closed.at)) : ready ? "2 or more years old" : "Kept until January " + (y + 3)}</small></div>
        <div><small>Contains</small>${T.stock_moves.length} stock moves · ${T.leave.length} leave/overtime · ${T.audit_log.length} log lines</div>
        <div>${closed ? '<span class="muted small">Done</span>' : ready ? '<span class="co-due">Ready</span>' : '<span class="muted small">Not yet</span>'}</div>
        <div class="co-acts">${btn("Export", () => closeoutWizard("year", y, "export"), "small")}<button class="btn small danger" ${ready ? "" : "disabled"} data-act="${act(() => closeoutWizard("year", y, "delete"))}">Delete…</button></div></div>`; };
    return `<section class="card closeout"><h2>Project close-out</h2><p class="muted small">Archived projects. After 1 year a project is ready to close out: export it first (Google Drive or Download), then it can be deleted from the system. Only the MD and the System Admin see this.</p>
      ${live.length ? live.map(pRow).join("") : '<p class="muted">No archived projects.</p>'}
      ${gone.length ? `<h3>Deleted after close-out</h3>${table([{ label: "Project", get: (p) => `<b>${esc(p.code)}</b> · ${esc(p.name)}` }, { label: "Deleted", get: (p) => fmtDate(p.removed_at) + " · " + esc(staffName(p.removed_by)) }, { label: "Package", get: (p) => esc(p.package_ref || "") }], gone)}` : ""}</section>
      <section class="card closeout"><h2>Yearly close-out (company data)</h2><p class="muted small">Stock movements, leave and overtime, announcements, alerts and the activity log of a year 2 or more years old. Staff, stock items and stock balances always stay.</p>
      ${years.length ? years.map(yRow).join("") : '<p class="muted">No earlier years yet.</p>'}</section>`;
  }

  // v43 (approved by Jack): Settings for the System Admin / MD / backup admin = summary tiles + tabs
  // (Overview · Announcements · Permissions · Devices · Activity log · Files & data). Other roles keep their short page.
  function dataCard() {
    return `<section class="card"><h2>Data</h2><p>${Store.mode === "supabase" ? "Connected to Supabase. Every change is saved in the online database and everyone using this link sees it." : "Browser demo: data is saved only in this browser on this device. Connect Supabase (see SETUP.md) to share data between people."}</p>
      <div class="quick">${Store.mode === "local" ? btn("Reset demo data", resetDemo, "danger") : ""}
      ${btn("Download all data (JSON)", () => { const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "gid-data-" + today() + ".json"; a.click(); })}</div></section>`;
  }
  const AL_DAYS = { 7: "Last 7 days", 30: "Last 30 days", 0: "All" };
  function auditRows() {
    const days = state.alDays == null ? 7 : state.alDays, act_ = state.alAct || "";
    const from = days ? Date.now() - days * 864e5 : 0;
    return db.audit_log.filter((a) => (!act_ || a.action === act_) && (!from || new Date(a.at).getTime() >= from))
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }
  function auditCard() {
    const actions = [...new Set(db.audit_log.map((a) => a.action).filter(Boolean))].sort();
    const rows = auditRows(), shown = rows.slice(0, 300);
    const when = (a) => fmtDate(a.at) + ` <small>${timeOf(a.at)}</small>`;
    AFTER.push(() => {
      const q = $("#al-q"), list = document.querySelectorAll(".audit tbody tr");
      const run = () => { const t = String(q.value || "").toLowerCase(); state.alQ = q.value; list.forEach((tr) => { tr.style.display = !t || tr.textContent.toLowerCase().includes(t) ? "" : "none"; }); };
      if (q) { q.addEventListener("input", run); if (q.value) run(); }
      const sa = $("#al-act"); if (sa) sa.onchange = () => { state.alAct = sa.value; render(); };
      const sd = $("#al-days"); if (sd) sd.onchange = () => { state.alDays = Number(sd.value); render(); };
    });
    const csv = () => {
      const t = String(state.alQ || "").toLowerCase();
      const out = rows.filter((a) => !t || [staffName(a.actor_id), a.action, a.summary].join(" ").toLowerCase().includes(t));
      const cell = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
      const text = "﻿" + [["Date", "Time", "Who", "Action", "Details"].map(cell).join(",")].concat(out.map((a) => [dateInPP(a.at), timeOf(a.at), staffName(a.actor_id), a.action, a.summary].map(cell).join(","))).join("\r\n");
      const el = document.createElement("a"); el.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })); el.download = "gid-activity-log-" + today() + ".csv"; el.click();
    };
    return `<section class="card audit"><div class="card-head"><h2>Activity log</h2><div class="quick">${btn("Download CSV", csv, "small")}</div></div>
      <div class="al-filter"><input id="al-q" type="search" placeholder="Search name or details" value="${esc(state.alQ || "")}">
        <select id="al-act" aria-label="Action"><option value="">All actions</option>${actions.map((x) => `<option ${x === state.alAct ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>
        <select id="al-days" aria-label="Period">${Object.keys(AL_DAYS).sort((x, y) => (+x || 999) - (+y || 999)).map((k) => `<option value="${k}" ${+k === (state.alDays == null ? 7 : state.alDays) ? "selected" : ""}>${AL_DAYS[k]}</option>`).join("")}</select></div>
      <p class="muted small">${rows.length} ${rows.length === 1 ? "entry" : "entries"}${rows.length > shown.length ? " · showing the newest " + shown.length + " (Download CSV has all)" : ""}</p>
      <div class="tscroll">${table([{ label: "When", get: when }, { label: "Who", get: (a) => esc(staffName(a.actor_id)) }, { label: "Action", get: (a) => esc(a.action) }, { label: "Details", get: (a) => esc(a.summary) }], shown)}</div></section>`;
  }
  function settingsTiles(go) {
    const db_ = Store.mode === "supabase", all = staffNow(), linked = all.filter((s) => String(s.telegram_chat_id || "").trim()).length;
    const probs = [!db_ ? "Database" : "", db_ && tgStatus.checked && !tgStatus.ready ? "Telegram bot" : "", !linked ? "Telegram" : ""].filter(Boolean);
    if (!DEV.loaded && !DEV.tried && !DEV.missing) AFTER.push(() => { DEV.tried = true; devLoad().then(() => { if (state.route === "admin") render(); }, () => { /* offline */ }); });
    const actv = DEV.list.filter((d) => d.status === "active"), online = actv.filter((d) => minsAgo(d.last_seen) <= ONLINE_MIN).length;
    const last = db.audit_log.slice().sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
    const tile = (k, t, big, sub, bad) => `<button class="st-tile" data-act="${act(() => go(k))}"><small>${t}</small><b class="${bad ? "st-bad" : ""}">${big}</b><span>${sub}</span></button>`;
    return `<div class="st-tiles">
      ${tile("overview", "System health", probs.length ? probs.length + (probs.length === 1 ? " problem" : " problems") : "All good", probs.length ? esc(probs.join(" · ")) : "Database and Telegram working", probs.length)}
      ${tile("devices", "Devices online", DEV.loaded ? String(online) : "…", DEV.loaded ? (() => { const ppl = new Set(actv.map((d) => d.staff_id).filter(Boolean)).size; return `${ppl} ${ppl === 1 ? "person" : "people"} signed in · ${actv.length} ${actv.length === 1 ? "device" : "devices"}`; })() : "Loading…")}
      ${tile("overview", "Telegram linked", `${linked} of ${all.length}`, "staff with alerts", !linked)}
      ${tile("log", "Last change", last ? fmtDate(last.at) + " " + timeOf(last.at) : "None yet", last ? esc(staffName(last.actor_id) + " · " + last.action) : "")}
    </div>`;
  }
  SCREENS.admin = (u) => {
    const sys = isAdminPage(u);
    if (!sys) return `<h1>Settings</h1><p class="muted">${canAnnounce(u) ? "Send announcements to staff." : "Project settings."}</p>${canAnnounce(u) ? annCard(u) : ""}${projectSettingsCard(u)}`; // HR: announcements; QS: project settings
    const list = [["overview", "Overview"]].concat(canAnnounce(u) ? [["ann", "Announcements"]] : [], [["perm", "Permissions"], ["devices", "Devices"], ["log", "Activity log"], ["files", "Files & data"]], canCloseout(u) ? [["closeout", "Close-out"]] : []);
    const go = (k) => { state.tab.settings = k; render(); };
    const T = tabs("settings", list), cur = list.some((x) => x[0] === T.cur) ? T.cur : "overview";
    const body = cur === "overview" ? healthCard() : cur === "ann" ? annCard(u) : cur === "perm" ? projectSettingsCard(u) + permEditor(u)
      : cur === "devices" ? devicesCard(u) : cur === "log" ? auditCard() : cur === "closeout" ? closeoutCard(u) : fileStorageCard(u) + dataCard();
    AFTER.push(() => { const on = document.querySelector(".st-tabs .tab.on"), bar = on && on.parentElement; if (on && bar && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2); });
    return `<h1>Settings</h1><p class="muted">${canManagePerms(u) ? "Control who can see and do what, and check the activity log." : "System settings and activity log."}</p>
      ${settingsTiles(go)}<div class="st-tabs">${T.html}</div>${body}`;
  };

  // From inside a window or panel: take the place of its Back step, so Back returns to the screen before
  function go(route) {
    if (history.state && history.state.gidModal && location.hash !== "#" + route) { // same Safari fix as the menu links: drop the window's Back marker
      try { history.replaceState(null, "", "#" + route); window.dispatchEvent(new HashChangeEvent("hashchange")); } catch (e) { location.replace("#" + route); }
    } else location.hash = "#" + route;
  }
  function routeFromHash() {
    const u = me(); const def = can(u, "dashboard", "view") ? "dashboard" : "home"; let r = (location.hash || "").replace(/^#\/?/, "") || def;
    // a project page: #projects/<id>
    const pm = /^projects\/(.+)$/.exec(r); state.pid = pm ? decodeURIComponent(pm[1]) : ""; if (pm) r = "projects";
    // a Settings tab: #admin/<tab> (overview, ann, perm, devices, log, files)
    const st = /^admin\/(\w+)$/.exec(r); if (st) { state.tab.settings = st[1]; r = "admin"; }
    return SCREENS[r] ? r : def;
  }

  // ================= accounts: sign in with phone/email + password (v20) =================
  // window.GID_AUTH (set by index.html) says how this person came in: "account" (own sign-in, fixed to one staff profile)
  // or "passkey" (demo: switch person works). Every call to the database sign-in functions goes through authRpc,
  // so tests can answer the requests to /rest/v1/rpc/gid_* without a real database.
  const AUTH = () => window.GID_AUTH || { mode: "passkey" };
  const accountMode = () => AUTH().mode === "account";
  const NET_MSG = "Can't reach the server. Check the internet and try again.", SERVER_MSG = "The server could not do this right now. Try again later.";
  const SIGNED_OUT_MSG = "You were signed out. Please sign in again.";
  const strongPw = (p) => String(p || "").length >= 8 && /[A-Za-z]/.test(p) && /[0-9]/.test(p);
  const PW_RULE = "At least 8 characters, with a letter and a number.";
  function authErr(code, detail) { const e = new Error(code === "server" ? SERVER_MSG : NET_MSG); e.code = code; e.detail = detail; return e; }
  async function authRpc(name, args) {
    if (!Store.client) { try { Store.connect(); } catch (e) { /* no library: treated as no internet */ } }
    if (!Store.client) throw authErr("network");
    let res;
    try { res = await Promise.race([Store.client.rpc(name, args || {}), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 15000))]); }
    catch (e) { throw authErr("network", e && e.message); }
    if (res.error) throw authErr(res.status ? "server" : "network", res.error.message);
    let d = res.data; if (typeof d === "string") { try { d = JSON.parse(d); } catch (e) { /* keep */ } }
    return d && typeof d === "object" ? d : { ok: false, error: "server" };
  }
  window.GID_AUTH_API = { rpc: authRpc };
  try { window.dispatchEvent(new CustomEvent("gid:auth-ready")); } catch (e) { /* ignore */ }

  function dropSession() { if (window.GID_DROP_SESSION) window.GID_DROP_SESSION(); else { try { localStorage.removeItem("gid-session"); sessionStorage.removeItem("gid-session"); } catch (e) { /* ignore */ } } }
  // End the account session on the server (best effort) and go back to the sign-in screen
  async function endAccountSession() {
    const A = AUTH();
    if (A.mode === "account" && A.token) { try { await authRpc("gid_sign_out", { p_token: A.token }); } catch (e) { /* no internet: the token is dropped on this device anyway */ } }
    dropSession();
  }
  async function signOut(msg) {
    if (signOut.busy) return; signOut.busy = true;
    try { if (msg) sessionStorage.setItem("gid-kicked", msg); } catch (e) { /* ignore */ }
    try { await devUpdate(deviceId(), { status: "signed out", ended_at: nowIso(), ended_by: state.user }); } catch (e) { /* ignore */ }
    try { localStorage.removeItem(DEV_ID_KEY); } catch (e) { /* ignore */ } // v49: the next sign-in on this phone starts with a new device id
    await endAccountSession();
    if (window.GID_LOCK) window.GID_LOCK(); else location.reload();
  }
  // Full-page message with a Retry button (used before the app opens)
  function netScreen(msg) {
    return new Promise((res) => {
      $("#app").innerHTML = `<main class="gate"><div class="gate-card"><img class="gate-logo" src="img/logo-square.png" alt="Green In Design · Interior &amp; Exterior"><h1>Management System</h1>
        <p class="gate-err" role="alert">${esc(msg || NET_MSG)}</p><button class="btn primary gate-go" id="retry" type="button">Retry</button>
        ${accountMode() ? '<button class="btn gate-go gate-alt" id="outbtn" type="button">Sign out</button>' : ""}</div></main>`;
      $("#retry").onclick = () => { $("#app").innerHTML = '<div class="setup card"><p>Loading…</p></div>'; res(true); };
      const o = $("#outbtn"); if (o) o.onclick = () => { dropSession(); if (window.GID_LOCK) window.GID_LOCK(); else location.reload(); };
      translateNow();
    });
  }
  // The new-password form. temp=true: shown before the app opens (after a password reset)
  function pwFormHtml(temp) {
    const f = (id, label, ac, help) => `<label class="gate-field"><span>${label}</span><span class="gate-in"><input id="${id}" type="password" autocomplete="${ac}" required><button type="button" class="gate-eye" data-eye="${id}" aria-label="Show password">Show</button></span>${help ? `<small class="gate-help">${help}</small>` : ""}</label>`;
    return f("cp0", temp ? "Temporary password" : "Current password", "current-password") + f("cp1", "New password", "new-password", PW_RULE) + f("cp2", "Confirm new password", "new-password") + '<div class="gate-err" id="cperr" role="alert"></div>';
  }
  function wirePwForm(root, onDone) {
    root.addEventListener("click", (e) => { const eye = e.target.closest("[data-eye]"); if (!eye) return; const inp = root.querySelector("#" + eye.dataset.eye), show = inp.type === "password"; inp.type = show ? "text" : "password"; eye.textContent = show ? "Hide" : "Show"; eye.setAttribute("aria-label", show ? "Hide password" : "Show password"); translateNow(eye); });
    const form = root.querySelector("form"), err = root.querySelector("#cperr"), go = form.querySelector("button[type=submit]");
    const say = (t) => { err.textContent = t; translateNow(err); };
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const o = root.querySelector("#cp0").value, n1 = root.querySelector("#cp1").value, n2 = root.querySelector("#cp2").value;
      if (!o || !n1) return say("Fill in every box.");
      if (!strongPw(n1)) return say(PW_RULE);
      if (n1 !== n2) return say("The two passwords are not the same.");
      if (n1 === o) return say("Choose a new password that is different from the old one.");
      const label = go.textContent; go.disabled = true; go.textContent = "Saving…";
      let r;
      try { r = await authRpc("gid_change_password", { p_token: AUTH().token, p_old: o, p_new: n1 }); }
      catch (x) { go.disabled = false; go.textContent = label; return say(x.message); }
      go.disabled = false; go.textContent = label;
      if (r.ok) return onDone();
      if (r.error === "no_session") return signOut(SIGNED_OUT_MSG);
      say(r.error === "wrong" ? "The current password is wrong." : r.error === "weak_password" ? PW_RULE : SERVER_MSG);
    });
  }
  function mustChangeScreen() {
    return new Promise((res) => {
      const A = AUTH();
      $("#app").innerHTML = `<main class="gate"><div class="gate-card" id="cpcard"><img class="gate-logo" src="img/logo-square.png" alt="Green In Design · Interior &amp; Exterior">
        <h1>Choose a new password</h1><p class="gate-sub">${esc(A.name || "")}${A.name ? " · " : ""}Your password was reset. Choose your own new password to continue.</p>
        <form id="cpform" novalidate>${pwFormHtml(true)}<button class="btn primary gate-go" type="submit">Save new password</button></form>
        <button class="btn gate-go gate-alt" id="cpout" type="button">Sign out</button></div></main>`;
      const card = $("#cpcard");
      wirePwForm(card, () => { A.must_change_password = false; $("#app").innerHTML = '<div class="setup card"><p>Loading…</p></div>'; res(true); });
      $("#cpout").onclick = () => signOut();
      translateNow(); const f = $("#cp0"); if (f) f.focus();
    });
  }
  function openChangePassword() {
    openModal("Change password", `<form id="cpm" class="cpm" novalidate>${pwFormHtml(false)}<p class="muted small">Your other phones and computers will be signed out.</p><div class="form-actions"><button type="button" class="btn" data-act="${act(modalBack)}">Cancel</button><button type="submit" class="btn primary">Save new password</button></div></form>`, (m) => {
      wirePwForm(m, () => { closeAllModals(); toast("Password changed. Your other devices were signed out."); });
    });
  }
  // The header name button in account mode: own profile, change password, sign out
  function openAccountMenu() {
    const u = me(), A = AUTH();
    openModal("My account", `<div class="acct-me">${avatar(u, "av lg")}<span><b>${esc(u.name)}</b><small>${esc(u.title)}</small>${A.login ? `<small class="notr">${esc(A.login)}</small>` : ""}</span></div>
      ${untilTxt() ? `<p class="acct-until">${svgI("clock")}<span>${esc(untilTxt())}</span></p>` : ""}
      <div class="acct-menu">${btn("My profile", () => { closeAllModals(); openPerson(u); })}${btn("Change password", openChangePassword)}${btn("Sign out", () => signOut(), "danger")}</div>`);
  }
  // Before the app opens: check a saved sign-in, and ask for a new password when needed.
  async function authGate() {
    for (;;) {
      await gateOpen();
      const A = AUTH();
      if (A.mode !== "account") return;
      if (!A.verified) {
        let r;
        try { r = await authRpc("gid_session", { p_token: A.token }); }
        catch (e) { await netScreen(e.message); continue; }
        if (!r.ok) { if (window.GID_SHOW_GATE) { window.GID_SHOW_GATE(r.error === "no_session" ? SIGNED_OUT_MSG : r.error === "disabled" || r.error === "rejected" ? "This account cannot sign in. Ask HR." : SIGNED_OUT_MSG); continue; } dropSession(); location.reload(); return new Promise(() => {}); }
        Object.assign(A, { staff_id: r.staff_id, name: r.name, account_id: r.account_id, login: r.login, must_change_password: !!r.must_change_password, verified: true });
        if (r.expires_at) A.expires_at = r.expires_at;
      }
      if (A.must_change_password) await mustChangeScreen();
      return;
    }
  }
  // ---------- v33: new versions load by themselves, without signing in again ----------
  // version.json holds the version on the website. When it differs from this copy, the app reloads itself as soon as no
  // window with a form is open (a report being written is never lost), with ?v= so the phone fetches the new files.
  // The sign-in and the reports waiting to send are kept on the phone, so nobody has to sign in again.
  const MY_VERSION = String(window.GID_VERSION || "");
  let newVersion = "";
  async function checkVersion() {
    if (!MY_VERSION || !navigator.onLine) return;
    try {
      const r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) return;
      const v = String((await r.json()).v || ""); if (v && v !== MY_VERSION) { newVersion = v; applyUpdate(); }
    } catch (e) { /* try again later */ }
  }
  function applyUpdate() {
    if (!newVersion) return;
    if ($("#modal") || $("#lightbox")) { setTimeout(applyUpdate, 15000); return; } // wait until the open window is closed
    const q = new URLSearchParams(location.search);
    if (q.get("v") === newVersion) return; // already tried this version once: never reload in a loop
    q.set("v", newVersion);
    location.replace(location.pathname + "?" + q.toString() + location.hash);
  }
  setTimeout(checkVersion, 8000); setInterval(checkVersion, 10 * 60000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkVersion(); });
  // ---------- v23: sign in every day (v33: no more; kept only for sign-ins that carry an end time) ----------
  // A sign-in (account or demo passkey) lasts until 03:00 the next morning, Phnom Penh time. index.html keeps the day stamp
  // (window.GID_SESSION_END); the server also refuses account sessions after that time. The offline report queue is kept.
  const DAILY_MSG = "Everyone signs in again each day after 3:00 am. Please sign in.";
  const signInEnds = () => { try { return window.GID_SESSION_END ? Number(window.GID_SESSION_END()) || 0 : 0; } catch (e) { return 0; } };
  const dayOver = () => { const e = signInEnds(); return !!e && Date.now() >= e; };
  // v33: sign in once; the "signed in until" line only shows if a sign-in really ends within a day
  function untilTxt() { const e = signInEnds(); if (!e || e - Date.now() > 86400000) return ""; return "Signed in until " + timeOf(e) + (dateInPP(e) === dateInPP(Date.now()) ? " today" : " tomorrow"); }
  // A window with a form is open: warn first and give the person time to save (up to 30 minutes), then sign out
  const formOpen = () => { const m = $("#modal"); return !!(m && m.querySelector("form, textarea")); };
  let dayEndWarned = 0;
  function endForToday() {
    if (signOut.busy) return;
    clearTimeout(endForToday.t);
    if (formOpen() && (!dayEndWarned || Date.now() - dayEndWarned < 30 * 60000)) {
      if (!dayEndWarned) { dayEndWarned = Date.now(); dayEndBar(); }
      endForToday.t = setTimeout(endForToday, 20000);
      return;
    }
    signOut(DAILY_MSG);
  }
  function dayEndBar() {
    if ($("#dayend")) return;
    const d = document.createElement("div"); d.id = "dayend"; d.className = "dayend"; d.setAttribute("role", "alert");
    d.innerHTML = `${svgI("clock")}<span><b>Your sign-in for today has ended.</b> <span>Save your work now. You will be asked to sign in again when you close this window.</span></span>`;
    document.body.appendChild(d); if (typeof translateNow === "function") translateNow(d);
  }
  // true when the day is over (the person is being signed out, or will be once the internet is back)
  function dayCheck() {
    if (!dayOver()) return false;
    // account mode with no internet: signing in again is impossible, so wait until the signal is back (the report queue keeps working)
    if (!(accountMode() && !navigator.onLine)) endForToday();
    return true;
  }
  // While the app is open: check the day every minute, and the account sign-in every 5 minutes and when the app comes back to the screen
  function sessionWatch() {
    let last = Date.now();
    const check = async () => {
      if (dayCheck()) return;
      if (!accountMode() || offlineNow()) return; last = Date.now();
      let r; try { r = await authRpc("gid_session", { p_token: AUTH().token }); } catch (e) { return; /* no internet: try again later */ }
      if (r.ok && r.expires_at) AUTH().expires_at = r.expires_at;
      // the server ended the day's session (its clock may be a little ahead of this phone)
      if (!r.ok && (r.error === "expired" || (r.error === "no_session" && signInEnds() && Date.now() >= signInEnds() - 15 * 60000))) endForToday();
      else if (!r.ok || (r.staff_id && r.staff_id !== state.user)) signOut(SIGNED_OUT_MSG);
      else if (r.must_change_password) { AUTH().must_change_password = true; closeAllModals(); await mustChangeScreen(); render(); }
    };
    setInterval(check, 5 * 60000);
    setInterval(dayCheck, 60000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible") return; if (dayCheck()) return; if (Date.now() - last > 30000) check(); });
    window.addEventListener("online", () => setTimeout(check, 2000));
    window.addEventListener("pageshow", () => dayCheck());
  }

  // ---------- People → Accounts (HR, System Admin, backup admin, MD) ----------
  const canAccounts = (u) => ["HR", "SYSADMIN", "BACKUPADMIN", "MD"].some((t) => hasTag(u, t));
  const ACC = { list: [], loaded: false, loading: false, err: "" };
  async function accLoad() {
    if (ACC.loading) return; ACC.loading = true;
    try {
      const r = await authRpc("gid_accounts", { p_token: AUTH().token });
      if (r.ok) { ACC.list = r.accounts || []; ACC.err = ""; ACC.canRemove = !!r.can_remove; }
      else if (r.error === "no_session") { ACC.loading = false; return signOut(SIGNED_OUT_MSG); }
      else ACC.err = r.error === "not_allowed" ? "Only HR, the System Admin and the MD can manage accounts." : SERVER_MSG;
    } catch (e) { ACC.err = e.message; }
    ACC.loaded = true; ACC.loading = false;
    if (state.route === "people" && state.tab.people === "accounts" && !$("#modal")) render();
  }
  function accReload() { ACC.loaded = false; accLoad(); }
  const accLogin = (a) => [a.login_phone, a.login_email].filter(Boolean).join(" · ") || ([a.old_login_phone, a.old_login_email].filter(Boolean).join(" · ") + " (released)");
  const accWhen = (iso) => iso ? fmtDate(iso) + " " + timeOf(iso) : "";
  async function accDecide(a, action, staffId) {
    const r = await authRpc("gid_decide_account", { p_token: AUTH().token, p_account_id: a.id, p_action: action, p_staff_id: staffId || null });
    if (r.ok) return true;
    if (r.error === "no_session") { signOut(SIGNED_OUT_MSG); return false; }
    throw new Error(r.error === "released" ? "This phone number or email now belongs to a newer sign-up, so this old account cannot be used again. Approve the newer one instead." : r.error === "exists" ? "This staff profile is already used by another active account." : r.error === "not_found" ? "This account or staff profile was not found. Press Refresh." : r.error === "not_allowed" ? "Only HR, the System Admin and the MD can manage accounts." : SERVER_MSG);
  }
  function accApprove(a) {
    const used = new Set(ACC.list.filter((x) => x.status === "active" && x.id !== a.id && x.staff_id).map((x) => x.staff_id));
    const opts = staffOptions(staffNow().filter((s) => !used.has(s.id)));
    const sug = a.suggested_staff_id && !used.has(a.suggested_staff_id) && byId("staff", a.suggested_staff_id) ? a.suggested_staff_id : "";
    formModal("Approve account", [{ name: "staff_id", label: "Staff profile", type: "select", options: opts, blank: "Choose a person", value: sug, required: true, help: "The staff profile sets what this person can see and do." }], async (v) => {
      if (!v.staff_id) throw new Error("Choose the staff profile for this person.");
      if (await accDecide(a, "approve", v.staff_id)) {
        // (v23) tell the new user on Telegram (if their Telegram is saved on the staff profile) that the account is ready
        const login = a.login_email || (a.login_phone ? "0" + String(a.login_phone).replace(/^855/, "") : "");
        if (v.staff_id) await insertNotes([noteRow(v.staff_id, state.user, "staff", v.staff_id, { kind: "welcome", title: "Your GID account is ready", title_km: "គណនី GID របស់អ្នករួចរាល់ហើយ",
          body: (login ? "Sign in with " + login + ". " : "") + "Tick Remember this device and you stay signed in.", body_km: (login ? "ចូលប្រើដោយ " + login + "។ " : "") + "ធីក «ចងចាំឧបករណ៍នេះ» ហើយអ្នកនឹងនៅតែចូលប្រើជានិច្ច។" }, nowIso())]);
        toast("Account approved. " + a.full_name + " can sign in now."); accReload();
      }
    }, "Approve", { extraHtml: `<p class="muted small"><b class="notr">${esc(a.full_name)}</b> · <span class="notr">${esc(accLogin(a))}</span>${a.note ? `<br>${esc(a.note)}` : ""}</p>` });
  }
  function accSimple(a, action, title, label, text, done, danger) {
    formModal(title, [], async () => { if (await accDecide(a, action, a.staff_id)) { toast(done); accReload(); } }, label, { extraHtml: `<p><b class="notr">${esc(a.full_name)}</b> · <span class="notr">${esc(accLogin(a))}</span></p><p class="muted small">${text}</p>`, onReady: danger ? (m) => { const b = m.querySelector("button[type=submit]"); if (b) b.classList.add("danger"); } : null });
  }
  // v27: the System Admin / backup admin removes a disabled or rejected account from the list (kept as history in the database)
  function accRemove(a) {
    formModal("Remove account", [], async () => {
      const r = await authRpc("gid_remove_account", { p_token: AUTH().token, p_account_id: a.id });
      if (r.error === "no_session") return signOut(SIGNED_OUT_MSG);
      if (!r.ok) throw new Error(r.error === "not_allowed" ? "Only the System Admin can remove accounts, and only disabled or rejected ones." : SERVER_MSG);
      toast("Account removed."); accReload();
    }, "Remove", { extraHtml: `<p><b class="notr">${esc(a.full_name)}</b> · <span class="notr">${esc(accLogin(a))}</span></p><p class="muted">The account leaves this list and its phone number or email is freed, so the person can sign up again later. It is kept in the history; nothing is deleted.</p>` });
  }
  function accReset(a) {
    let temp = "";
    formModal("Reset password", [], async () => {
      const r = await authRpc("gid_reset_password", { p_token: AUTH().token, p_account_id: a.id });
      if (r.error === "no_session") { signOut(SIGNED_OUT_MSG); return false; }
      if (!r.ok || !r.temp_password) throw new Error(r.error === "not_allowed" ? "Only HR, the System Admin and the MD can manage accounts." : r.error === "not_found" ? "This account or staff profile was not found. Press Refresh." : SERVER_MSG);
      temp = r.temp_password; setTimeout(() => accShowTemp(a, temp), 0);
    }, "Reset password", { extraHtml: `<p><b class="notr">${esc(a.full_name)}</b> · <span class="notr">${esc(accLogin(a))}</span></p><p class="muted small">This makes a new temporary password and signs the person out on every device.</p>` });
  }
  function accShowTemp(a, temp) {
    openModal("Temporary password", `<p><b class="notr">${esc(a.full_name)}</b></p><div class="temppw"><code class="notr" id="tpw">${esc(temp)}</code><button type="button" class="btn primary" id="tpcopy">Copy</button></div>
      <p class="muted small">Give this to the person in person. They must change it when they sign in.</p><div class="form-actions"><button type="button" class="btn" data-act="${act(closeAllModals)}">Done</button></div>`, (m) => {
      m.querySelector("#tpcopy").onclick = async () => {
        try { await navigator.clipboard.writeText(temp); toast("Copied"); }
        catch (e) { const r = document.createRange(); r.selectNodeContents(m.querySelector("#tpw")); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); toast("Select and copy the password by hand.", true); }
      };
    });
    accReload();
  }
  function accountsTab(u) {
    if (Store.mode !== "supabase") return `<section class="card"><h2>Accounts</h2><p class="muted">Accounts need the shared database.</p></section>`;
    if (!accountMode()) return `<section class="card"><h2>Accounts</h2><p class="muted">Sign in with your own account (not the demo passkey) to approve and manage accounts.</p></section>`;
    if (!ACC.loaded) { AFTER.push(accLoad); return `<section class="card"><h2>Accounts</h2><p class="muted">Loading accounts…</p></section>`; }
    const head = `<div class="card-head"><h2>Accounts</h2><div class="quick">${btn("Refresh", accReload)}</div></div>`;
    if (ACC.err) return `<section class="card accounts">${head}<p class="warnline">${esc(ACC.err)}</p>${btn("Retry", accReload, "primary")}</section>`;
    const q = String(state.search || "").toLowerCase();
    const list = ACC.list.filter((a) => !q || [a.full_name, a.login_phone, a.login_email, a.note, staffName(a.staff_id)].join(" ").toLowerCase().includes(q));
    const pend = list.filter((a) => a.status === "pending").sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    const active = list.filter((a) => a.status === "active").sort((a, b) => String(a.full_name).localeCompare(String(b.full_name)));
    const off = list.filter((a) => a.status === "disabled" || a.status === "rejected");
    const isMe = (a) => a.id === AUTH().account_id || (!!a.staff_id && a.staff_id === state.user); // nobody decides on their own account
    const who = (a) => `<b class="notr">${esc(a.full_name)}</b>`;
    const prof = (id) => { const s = byId("staff", id); return s ? `<span class="notr">${esc(s.name)}</span><br><small class="muted">${esc(s.title)}</small>` : ""; };
    const actions = (h) => `<div class="acc-acts">${h}</div>`;
    const sec = (title, rows, cols, emptyMsg) => `<h3 class="acc-h">${esc(title)} <span class="count">${rows.length}</span></h3>${rows.length ? `<div class="tscroll">${table(cols, rows)}</div>` : empty(emptyMsg)}`;
    return `<section class="card accounts">${head}<p class="muted small">People who created an account wait here until you link them to their staff profile. The profile sets what they can see and do.</p>
      ${sec("Waiting for approval", pend, [{ label: "Name", get: who }, { label: "Login", get: (a) => `<span class="notr">${esc(accLogin(a))}</span>` }, { label: "Job / team", get: (a) => `<span class="notr">${esc(a.note || "")}</span>` },
        { label: "Signed up", get: (a) => esc(accWhen(a.created_at)) }, { label: "Suggested profile", get: (a) => prof(a.suggested_staff_id) || '<span class="muted">No match</span>' },
        { label: "", get: (a) => isMe(a) ? '<span class="chip g">You</span>' : actions(btn("Approve", () => accApprove(a), "primary small") + btn("Reject", () => accSimple(a, "reject", "Reject account", "Reject", "This person will not be able to sign in.", "Account rejected.", true), "small")) }], "No one is waiting.")}
      ${sec("Active accounts", active, [{ label: "Name", get: who }, { label: "Login", get: (a) => `<span class="notr">${esc(accLogin(a))}</span>` }, { label: "Staff profile", get: (a) => prof(a.staff_id) },
        { label: "Last sign-in", get: (a) => a.last_sign_in ? esc(accWhen(a.last_sign_in)) : '<span class="muted">Never</span>' },
        { label: "", get: (a) => isMe(a) ? '<span class="chip g">You</span>' : actions(btn("Reset password", () => accReset(a), "small") + btn("Disable", () => accSimple(a, "disable", "Disable account", "Disable", "This person is signed out everywhere and cannot sign in until the account is enabled again.", "Account disabled.", true), "danger small")) }], "No active accounts yet.")}
      ${sec("Disabled / rejected", off, [{ label: "Name", get: who }, { label: "Login", get: (a) => `<span class="notr">${esc(accLogin(a))}</span>` }, { label: "Status", get: (a) => badge(a.status === "rejected" ? "Rejected" : "Disabled") },
        { label: "Decided", get: (a) => esc([accWhen(a.decided_at), staffName(a.decided_by) || ""].filter(Boolean).join(" · ")) },
        { label: "", get: (a) => isMe(a) ? '<span class="chip g">You</span>' : actions((ACC.canRemove ? btn("Remove", () => accRemove(a), "danger small") : "") + (a.staff_id ? btn("Enable", () => accSimple(a, "enable", "Enable account", "Enable", "This person can sign in again with the same staff profile.", "Account enabled.")) : btn("Enable", () => accSimple(a, "enable", "Enable account", "Enable", "The request goes back to Waiting for approval, so you can link it to a staff profile.", "Request moved back to Waiting for approval."), "small"))) }], "None.")}
    </section>`;
  }

  // Switch person (demo): a window with everyone in org chart order, photos and a search box.
  // (The phone's own drop-down list cannot be coloured reliably, so it is not used.)
  function switchUser(id) {
    if (accountMode()) { toast("You are signed in with your own account. Switching person only works with the demo passkey.", true); return; }
    state.user = id; setTimeout(devCheck, 50); try { localStorage.setItem(LS_KEY + "-user", state.user); } catch (x) { /* ignore */ } state.project = ""; state.search = ""; state.showAll = false; permDraft = null; closeDrawer(); closeAllModals(); render(); }
  function openUserPicker() {
    if (accountMode()) return openAccountMenu();
    const u = me();
    const sections = [["EXEC", "Executive"]].concat(ORG_DEPTS).map(([k, label]) => {
      const list = staffNow().filter((s) => orgDeptOf(s) === k); const ordered = k === "EXEC" ? list.sort(orgSort) : [].concat(...orgRows(list, k));
      return ordered.length ? `<h5 class="upk-h">${esc(label)}</h5>${ordered.map((s) => `<button type="button" class="upk${s.id === u.id ? " on" : ""}" data-name="${esc((s.name + " " + s.title).toLowerCase())}" data-act="${act(() => switchUser(s.id))}">${avatar(s)}<span><b>${esc(s.name)}</b><small>${esc(s.title)}</small></span>${s.id === u.id ? '<i class="upk-tick" aria-label="Current person">✓</i>' : ""}</button>`).join("")}` : "";
    }).join("");
    openModal("Switch person", `<p class="muted small">Demo only: choose a person to see the system as they see it.</p><input class="search upk-q" placeholder="Search name or title" aria-label="Search name or title"><div class="upk-list">${sections}</div>`, (m) => {
      const q = m.querySelector(".upk-q");
      q.addEventListener("input", () => { const t = q.value.trim().toLowerCase(); m.querySelectorAll(".upk").forEach((b) => { b.hidden = !!t && !b.dataset.name.includes(t); }); m.querySelectorAll(".upk-h").forEach((h) => { let n = h.nextElementSibling, any = false; while (n && n.classList.contains("upk")) { if (!n.hidden) any = true; n = n.nextElementSibling; } h.hidden = !any; }); });
      const on = m.querySelector(".upk.on"); if (on) on.scrollIntoView({ block: "center" });
    });
  }

  function globalSearch(q) {
    q = q.trim().toLowerCase(); if (q.length < 2) return [];
    const u = me(), hit = (o, f) => f.some((k) => String(o[k] || "").toLowerCase().includes(q)), out = [];
    myProjects(u).filter((p) => hit(p, ["code", "name", "client", "location"])).forEach((p) => out.push(["Project", p.code + " " + p.name, () => openProject(p)]));
    if (navVisible(u, "requests")) db.requests.filter((r) => (r.requester_id === u.id || seesAll(u, "requests") || approversFor(r).includes(u.id)) && hit(r, ["ref_no", "title"])).forEach((r) => out.push(["Request", r.ref_no + " " + r.title, () => openRequest(r)]));
    if (navVisible(u, "procurement")) db.purchase_orders.filter((p) => inScope(u, p.project_id) && hit(p, ["po_no", "description"])).forEach((p) => out.push(["PO", p.po_no + " " + p.description, () => openPO(p)]));
    if (navVisible(u, "docs")) db.documents.filter((d) => inScope(u, d.project_id) && hit(d, ["doc_no", "title"])).forEach((d) => out.push(["Document", d.doc_no + " rev " + d.revision + " " + d.title, () => openDoc(d)]));
    if (navVisible(u, "stock")) db.stock_items.filter((i) => hit(i, ["code", "name", "category"])).forEach((i) => out.push(["Stock", i.code + " " + i.name, () => openItem(i)]));
    staffNow().filter((s) => hit(s, ["name", "title"])).forEach((s) => out.push(["Person", s.name + " · " + s.title, () => openPerson(s)]));
    return out.slice(0, 12);
  }

  // ================= display: theme and language, saved for each person =================
  const UI_LS = "gid-ui";
  function uiPref(u) {
    const sv = u && (db.app_settings || []).find((x) => x.key === "ui:" + u.id);
    let local = {}; try { local = JSON.parse(localStorage.getItem(UI_LS) || "{}"); } catch (e) { /* ignore */ }
    const v = Object.assign({ theme: "system", lang: "en" }, local, sv && sv.value ? sv.value : {});
    if (!["light", "dark", "system"].includes(v.theme)) v.theme = "system";
    if (!["en", "km"].includes(v.lang)) v.lang = "en";
    return v;
  }
  const darkMQ = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function applyUI(v) {
    const dark = v.theme === "dark" || (v.theme === "system" && darkMQ && darkMQ.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.lang = v.lang === "km" ? "km" : "en";
    const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = dark ? "#0e1912" : "#dcefdf";
    try { localStorage.setItem(UI_LS, JSON.stringify({ theme: v.theme, lang: v.lang })); } catch (e) { /* ignore */ }
    I18N.lang = v.lang;
  }
  if (darkMQ && darkMQ.addEventListener) darkMQ.addEventListener("change", () => applyUI(uiPref(me())));
  async function setUI(patch) {
    const u = me(), v = Object.assign(uiPref(u), patch), key = "ui:" + u.id;
    const row = { key, value: { theme: v.theme, lang: v.lang }, updated_by: u.id, updated_at: nowIso() };
    const sv = (db.app_settings || []).find((x) => x.key === key);
    // Change the saved copy on this device first, so the screen uses the new choice straight away (one tap)
    if (sv) sv.value = row.value; // (a new person has no saved row yet: the device copy written by applyUI is used)
    applyUI(v); closeAllModals(); render();
    try { if (sv) await Store.update("app_settings", sv.id, row); else await Store.insert("app_settings", Object.assign({ id: "ui-" + u.id }, row)); } catch (e) { /* the choice still applies on this device */ }
  }
  function openDisplay() {
    const v = uiPref(me());
    const b = (k, val, icon, label) => `<button type="button" class="${v[k] === val ? "on" : ""}" data-act="${act(() => setUI({ [k]: val }))}">${icon ? svgI(icon) : ""}<span>${label}</span></button>`;
    openModal("Display", `<div class="uimenu"><h5>Theme</h5><div class="uiseg">${b("theme", "light", "sun", "Light")}${b("theme", "dark", "moon", "Dark")}${b("theme", "system", "dashboard", "System")}</div>
      <h5>Language</h5><div class="uiseg two">${b("lang", "en", "globe", "English")}${b("lang", "km", "globe", "ខ្មែរ")}</div>
      <p class="muted small">Saved for ${esc(me().name)} and used on every phone or computer. System follows the phone's light or dark setting.</p></div>`);
  }

  // Redraw the page but keep where the person was: page scroll, sideways scroll of tables, and the focused control
  function renderKeep(focusSel) {
    const boxes = () => [...document.querySelectorAll(".main .scroll, .main .tscroll, .main .week-scroll")];
    const sx = boxes().map((e) => [e.scrollLeft, e.scrollTop]), y = window.scrollY;
    render();
    boxes().forEach((e, i) => { if (sx[i]) { e.scrollLeft = sx[i][0]; e.scrollTop = sx[i][1]; } });
    window.scrollTo(window.scrollX, y);
    if (focusSel) { const f = document.querySelector(focusSel); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function render() {
    if (!state.user) return; // (v23) nobody signed in yet (sign-in screen showing): never draw the app behind it
    // keep the buttons of an open window or the alerts panel working when the page behind is redrawn
    const keepActs = new Map(); document.querySelectorAll("#modal [data-act], #drawer [data-act], #badges [data-act]").forEach((el) => { const f = ACTS.get(el.dataset.act); if (f) keepActs.set(el.dataset.act, f); });
    MSTACK.forEach((x) => x.acts.forEach((f, k) => keepActs.set(k, f)));
    ACTS = keepActs; AFTER.length = 0;
    if (window.I18N) { const nm = {}; db.staff.forEach((x) => { const k = x.name_km || (Store.mode !== "supabase" && GID.STAFF_NAME_KM ? GID.STAFF_NAME_KM[x.id] : ""); if (x.name && k) nm[x.name] = k; }); I18N.names = nm; } // v52: Khmer names
    applyUI(uiPref(me()));
    const u = me(), acc = accountMode();
    let route = routeFromHash();
    const mod = (NAV.find((n) => n[0] === route) || [])[2];
    if (route !== "home" && !navVisible(u, mod === undefined ? null : mod)) route = "home";
    state.route = route;
    const pendN = myApprovals(u).length, mods = unreadByModule(u), unread = unreadCount(u);
    const nb = (k, v) => v ? `<span class="nb">${badgeTxt(v)}</span>` : "";
    const navItems = NAV.filter(([, , m]) => navVisible(u, m));
    let lastGroup = "";
    const nav = navItems.map(([r, label, , grp]) => (grp && grp !== lastGroup ? `<div class="ngroup">${esc((lastGroup = grp))}</div>` : "") +
      `<a href="#${r}" class="${r === route ? "on" : ""}${mods[r] ? " has-nb" : ""}" data-badge="${r}">${svgI(r)}<span class="nl">${esc(label)}</span>${r === "requests" && pendN && !mods[r] ? `<span class="pill-n" title="Waiting for your approval">${pendN}</span>` : ""}${nb(r, mods[r])}</a>`).join("");
    let body = SCREENS[route](u);
    let title = "", sub = "";
    const m = body.match(/^\s*<h1>([\s\S]*?)<\/h1>(\s*<p class="muted">([\s\S]*?)<\/p>)?/);
    if (m) { title = m[1]; sub = m[3] || ""; body = body.slice(m[0].length); }
    // Phone tab bar: the four most used places plus the full menu
    const has = (r) => navItems.some((n) => n[0] === r);
    const tabs = [has("dashboard") ? ["dashboard", "Dashboard"] : ["home", "My work"], has("requests") ? ["requests", "Requests"] : ["projects", "Projects"], has("daily") ? ["daily", "Reports"] : has("docs") ? ["docs", "Documents"] : has("schedule") ? ["schedule", "Schedule"] : ["home", "My work"]];
    const tabbar = `<nav class="tabbar" aria-label="Quick menu">${tabs.slice(0, 3).map(([r, l]) => `<a href="#${r}" class="${r === route ? "on" : ""}" data-badge="${r}">${svgI(r)}<span>${l}</span>${nb(r, mods[r])}</a>`).join("")}
      <button class="bell-ring" data-badge="all" data-act="${act(() => openDrawer("mine"))}" aria-label="Notifications">${svgI("bell")}<span>Alerts</span>${nb("all", unread)}</button>
      <button data-act="${act(() => document.body.classList.toggle("nav-open"))}" aria-label="Open full menu">${(medalInfo(u) || {}).tier ? `<span class="tb-me">${avatarM(u, "av")}</span>` : svgI("menu")}<span>Menu</span></button></nav>`;
    $("#app").innerHTML = `<div class="app">
      <aside class="rail" aria-label="Main menu"><a class="logo" href="#" aria-label="GID home"><img src="img/logo-landscape.png" alt="Green In Design · Interior &amp; Exterior"></a>
        <div class="rail-sub">${Store.mode === "local" ? '<span class="demo">DEMO</span>' : ""}${AUTH().admin ? '<span class="admin-chip">ADMINISTRATOR</span>' : ""}${Store.mode === "local" && isAdminPage(u) ? `<button class="resetbtn" title="Put the demo back to its starting data" data-act="${act(resetDemo)}">${svgI("reset")}<span>Reset demo</span></button>` : `<span class="rs-name">Management system</span>`}${accountMode() ? `<button class="lockbtn" title="Sign out" aria-label="Sign out" data-act="${act(() => signOut())}">${svgI("lock")}</button>` : `<button class="lockbtn" title="Lock the demo on this device" aria-label="Lock the demo on this device" data-act="${act(lockThisDevice)}">${svgI("lock")}</button>`}</div>
        <div class="rail-label">Menu</div>
        <nav class="nav">${nav}</nav>
        <button class="me-card" data-act="${act(() => openPerson(u))}" aria-label="My profile">${avatarM(u, "av lg")}<span><b class="nmb"><span class="nm">${esc(u.name)}</span>${roleBadge(u)}</b><small>${esc(u.title)}</small></span></button>
        ${untilTxt() ? `<p class="rail-until">${svgI("clock")}<span>${esc(untilTxt())}</span></p>` : ""}</aside>
      <div class="scrim" data-act="${act(() => document.body.classList.remove("nav-open"))}"></div>
      <main class="main">
        <header class="head"><button class="icon menu-btn" aria-label="Open menu" data-act="${act(() => document.body.classList.toggle("nav-open"))}">${svgI("menu")}</button>
          <img class="mlogo" src="img/logo-mark.png" alt="GID">
          <div class="htitle"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}</div>
          <div class="tools">
            <div class="gsearch"><label>${svgI("search")}<input id="gq" placeholder="Search projects, POs, drawings, stock" aria-label="Search everything" autocomplete="off"></label><div class="gresults" id="gres" hidden></div></div>
            <button class="icon uibtn" id="uibtn" aria-label="Display: theme and language" title="Theme and language" data-act="${act(openDisplay)}">${svgI(document.documentElement.dataset.theme === "dark" ? "moon" : "sun")}</button>
            <button class="icon bell-ring" id="bell" data-badge="all" aria-label="${unread} unread notifications" data-act="${act(() => openDrawer("mine"))}">${svgI("bell")}${nb("all", unread)}</button>
            ${acc ? "" : '<span class="modechip" title="Signed in with the demo passkey: you can switch between sample people">Demo mode</span>'}
            <button type="button" class="who${acc ? " acct" : ""}" id="who" ${acc ? `title="My account" aria-label="${esc(u.name)}. My account"` : `title="Demo: switch person to test each role" aria-label="Acting as ${esc(u.name)}. Switch person"`} data-act="${act(acc ? openAccountMenu : openUserPicker)}"><span class="who-av">${avatarM(u)}${roleBadgeOf(u) ? `<span class="rb-on">${roleBadge(u)}</span>` : ""}</span><span class="who-t"><b class="nmb"><span class="nm">${esc(u.name)}</span>${roleBadge(u)}</b><small>${esc(u.title)}</small></span><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
          </div></header>
        ${acc ? "" : '<div class="banner"><b>Demo:</b> tap your name at the top to switch person and test each role</div>'}
        ${body}
      </main>${tabbar}${outboxBar()}</div>`;
    const gq = $("#gq"), gres = $("#gres");
    gq.addEventListener("input", () => {
      const res = globalSearch(gq.value);
      gres.hidden = gq.value.trim().length < 2;
      gres.innerHTML = res.length ? res.map(([k, t, fn]) => `<button data-act="${act(() => { gres.hidden = true; gq.value = ""; fn(); })}"><small>${esc(k)}</small><span>${esc(t)}</span></button>`).join("") : '<div class="empty">No matches</div>';
    });
    gq.addEventListener("keydown", (e) => { if (e.key === "Escape") { gres.hidden = true; gq.blur(); } });
    document.addEventListener("click", (e) => { if (!e.target.closest(".gsearch")) gres.hidden = true; }, { once: true });
    $("#app").querySelectorAll("[data-change]").forEach((el) => {
      const key = el.dataset.change;
      const handler = () => { state[key] = el.type === "checkbox" ? el.checked : el.value; if (key === "search") { clearTimeout(render.t); render.t = setTimeout(() => { render(); const s = $(".main .search"); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 250); } else render(); };
      el.addEventListener(el.tagName === "INPUT" && el.type !== "checkbox" ? "input" : "change", handler);
    });
    $("#app").querySelectorAll("[data-change-tab]").forEach((el) => el.addEventListener("change", () => { state.tab[el.dataset.changeTab] = el.value; render(); }));
    document.body.classList.remove("nav-open");
    syncLayers();
    setTabBadge(unread);
    AFTER.forEach((f) => f());
    translateNow();
    if (!document.getElementById("gidm-defs")) { const d = document.createElement("div"); d.id = "gidm-defs"; d.innerHTML = MEDAL_DEFS; document.body.appendChild(d); }
    clearTimeout(render.mt); render.mt = setTimeout(() => { medalCheck().catch(() => {}); docReminders().catch(() => {}); }, 900);
  }
  document.documentElement.dataset.skin = "glass";

  window.addEventListener("hashchange", () => { state.search = ""; closeLightbox(); closeBadges(true); closeDrawer(); closeAllModals(); render(); });

  // The app and its data load in the background while the sign-in screen is open; screens appear once the person is in
  const gateOpen = () => window.GID_GATE || Promise.resolve();
  async function start() {
    // Start reading the data now (in the background) while the sign-in screen is open
    let loadErr = null, loaded = false;
    try {
      await authGate();
      // v26: the data is read once we know who signed in: a staff account opens the shared database, the demo passkey the browser demo
      const loading = Store.init().then(() => { loaded = true; }, (e) => { loadErr = e; });
      await Promise.race([loading, new Promise((res) => setTimeout(() => { if (!loaded && Store.mode === "supabase") loadErr = loadErr || authErr("network"); res(); }, 45000))]);
      if (loadErr) throw loadErr;
      if (Store.mode === "supabase" && !db.staff.length) { // v26: the shared database never loads demo data; no staff = not let in
        $("#app").innerHTML = `<main class="gate"><div class="gate-card"><img class="gate-logo" src="img/logo-square.png" alt="Green In Design · Interior &amp; Exterior"><h1>Management System</h1><p class="gate-err" role="alert">Your sign-in could not open the company data. Please sign out and sign in again, or ask the System Admin.</p><button class="bt primary" id="outbtn">Sign out</button></div></main>`;
        $("#outbtn").onclick = () => signOut(); translateNow(); return;
      }
      if (accountMode()) {
        // Signed in with an account: always this person, never switched
        const A = AUTH(), st = byId("staff", A.staff_id);
        if (!st || st.left_on) {
          $("#app").innerHTML = `<main class="gate"><div class="gate-card"><img class="gate-logo" src="img/logo-square.png" alt="Green In Design · Interior &amp; Exterior"><h1>Management System</h1><p class="gate-err" role="alert">Your account is not linked to a current staff profile. Ask HR.</p><button class="btn gate-go" id="outbtn" type="button">Sign out</button></div></main>`;
          $("#outbtn").onclick = () => signOut(); translateNow(); return;
        }
        state.user = st.id;
      } else {
        let saved = null; try { saved = localStorage.getItem(LS_KEY + "-user"); } catch (e) { /* ignore */ }
        state.user = byId("staff", saved) ? saved : "s01";
      }
      sessionWatch();
      const deep = /^#open=([a-z_]+):(.+)$/.exec(location.hash || "");
      if (deep) { history.replaceState(null, "", location.pathname + location.search); render(); devStart(); setTimeout(() => flushOutbox(true), 1500); openRecord(deep[1], decodeURIComponent(deep[2])); return; }
      render();
      devStart();
      setTimeout(() => flushOutbox(true), 1500); // reports saved on this phone without internet (or before signing in again) are sent now
    } catch (e) {
      await gateOpen();
      if (e.code === "network" || /fetch|network|load failed|timeout/i.test(e.message || "")) { await netScreen(NET_MSG); location.reload(); return; }
      $("#app").innerHTML = `<div class="setup card"><h1>Could not start</h1><p>${esc(e.message)}</p><p class="muted">Check config.js and SETUP.md step 3.</p></div>`;
    }
  }
  start();
})();
