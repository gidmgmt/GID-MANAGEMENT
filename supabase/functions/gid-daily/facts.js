// GID Management System · v144: the daily executive report (asked by Jack, 26 Dec 2026), part 1: the facts.
// One plain function, no screen and no network: tables in → report out. The same file runs in the Edge Function gid-daily
// (the real report, every working day 18:30) and in the app (demo), so both always say the same.
//   GID_DAILY_FACTS(tables, { now: ISO time, bills: rows of the payables sheet or null, active: [staff ids with an open account] or null })
// "Today" = everything since the last report (18:30 of the working day before) until now, so an evening overtime report,
// a late report or a Sunday report is never lost.
(function () {
  const SEND_AT = "18:30", BEHIND = 5, SOON = 14;
  const NON_WORK = ["khmer new year", "pchum ben"]; // days the site plan does not count (same as GID.NON_WORKING_HOLIDAYS)

  const list = (v) => (Array.isArray(v) ? v : []);
  const num = (v) => Number(v) || 0;
  const cents = (v) => Math.round(num(v) * 100) / 100;
  const r1 = (v) => Math.round(num(v) * 10) / 10;
  const sum = (a, f) => cents(a.reduce((t, x) => t + num(f(x)), 0));
  const day10 = (v) => String(v || "").slice(0, 10);
  const ppDay = (iso) => new Date(Date.parse(iso) + 7 * 36e5).toISOString().slice(0, 10);
  const ppTime = (iso) => new Date(Date.parse(iso) + 7 * 36e5).toISOString().slice(11, 16);
  const idx = (d) => Math.round(Date.parse(day10(d) + "T00:00:00Z") / 864e5);
  const add = (d, n) => new Date((idx(d) + n) * 864e5).toISOString().slice(0, 10);
  const dow = (d) => new Date(idx(d) * 864e5).getUTCDay();
  const split = (v) => String(v || "").split(/[\s,;]+/).filter(Boolean);
  const lines = (v) => String(v || "").split(/\n+/).map((x) => x.replace(/^[\s\-•*·\d.)]+(?=\S)/, (m) => (/\d/.test(m) && !/[.)]/.test(m) ? m : "")).trim()).filter(Boolean);
  const nothing = (t) => /^(no|none|nil|n\/?a|nothing|no issues?|no problems?|គ្មាន|មិនមាន)[\s.!។]*$/i.test(String(t || "").trim());
  const plural = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");

  function facts(T, opt) {
    const t = (name) => list(T[name]).filter((x) => x && !x.removed_at);
    const now = opt.now, day = ppDay(now);
    const map = (rows) => new Map(rows.map((x) => [x.id, x]));
    const staff = map(list(T.staff)), proj = map(list(T.projects));
    const holiday = new Map(t("holidays").map((h) => [day10(h.date), h.name || "Public holiday"]));
    const working = (d) => dow(d) !== 0 && !holiday.has(d);
    const stepDay = (d, n) => { let x = add(d, n), i = 0; while (!working(x) && i++ < 30) x = add(x, n); return x; };
    const prevDay = stepDay(day, -1), nextDay = stepDay(day, 1);
    const from = new Date(prevDay + "T" + SEND_AT + ":00+07:00").toISOString();
    const tNow = Date.parse(now), tFrom = Date.parse(from);
    const fresh = (iso, d) => { const x = iso ? Date.parse(iso) : NaN; return isNaN(x) ? day10(d) === day : (x > tFrom && x <= tNow) || (ppDay(iso) === day && x <= tNow); };
    const since = (iso) => (iso ? Math.max(0, idx(day) - idx(ppDay(iso))) : 0);
    const nm = (id) => (staff.get(id) || {}).name || "";
    const hasG = (s, g) => split(s && s.groups).includes(g), hasT = (s, g) => split(s && s.tags).includes(g);
    const people = [...staff.values()].filter((s) => !s.left_on), open = opt.active ? new Set(opt.active) : null;
    const withT = (g) => people.filter((s) => hasT(s, g)), withG = (g) => people.filter((s) => hasG(s, g));
    const names = (ids) => [...new Set(ids)].map(nm).filter(Boolean).slice(0, 2).join(", ");
    const pname = (id, typed) => { const p = proj.get(id); return p ? p.name || p.code : typed || ""; };
    const active = t("projects").filter((p) => p.status === "Active" && !p.archived_on).sort((a, b) => String(a.code).localeCompare(String(b.code)));

    // ---------- leave ----------
    const requests = t("requests");
    const leaveDays = (r) => { const out = []; let d = day10(r.needed_by), left = Math.max(1, Math.ceil(num(r.leave_days) || 1)), i = 0; if (!d) return out;
      while (left > 0 && i++ < 120) { if (working(d)) { out.push(d); left--; } d = add(d, 1); } return out; };
    const leaves = requests.filter((r) => r.type === "Leave" && r.needed_by && ["Approved", "Pending"].includes(r.status)).map((r) => ({ r, days: leaveDays(r) })).filter((x) => x.days.length);
    const away = new Set(leaves.filter((x) => x.r.status === "Approved" && x.days.includes(day)).map((x) => x.r.requester_id));
    const leave = leaves.filter((x) => x.days[x.days.length - 1] >= day && x.days[0] <= add(day, SOON)).sort((a, b) => a.days[0].localeCompare(b.days[0]))
      .map((x) => ({ who: nm(x.r.requester_id), title: (staff.get(x.r.requester_id) || {}).title || "", why: x.r.title || "Leave", from: x.days[0], to: x.days[x.days.length - 1], days: num(x.r.leave_days) || 1,
        now: x.r.status === "Pending" ? "Waiting for approval" : x.days.includes(day) ? "On leave today" : "Approved" }));

    // ---------- the team's reports ----------
    const reps = t("daily_reports").filter((d) => fresh(d.submitted_at || d.created_at, d.report_date) || day10(d.report_date) === day);
    const site = reps.filter((d) => d.kind !== "Design"), design = reps.filter((d) => d.kind === "Design"), today = (d) => day10(d.report_date) === day;
    const isSite = (s) => s && !s.left_on && hasG(s, "SITE") && !hasT(s, "SITEMGR"), live = new Set(active.map((p) => p.id));
    const canReport = (s) => (!open || open.has(s.id)) && !away.has(s.id);
    const siteTeam = [...new Set(t("project_members").filter((m) => live.has(m.project_id)).map((m) => m.staff_id))].map((id) => staff.get(id)).filter((s) => isSite(s) && canReport(s));
    const designTeam = people.filter((s) => hasG(s, "DESIGN") && canReport(s));
    const missing = [];
    siteTeam.forEach((s) => { const mine = site.filter((d) => d.author_id === s.id && today(d)), no = ["Morning", "End of day"].filter((k) => !mine.some((d) => (d.session || "End of day") === k)); if (no.length) missing.push({ who: s.name, team: "Site", what: no.join(" and ") }); });
    designTeam.forEach((s) => { if (!design.some((d) => d.author_id === s.id && today(d))) missing.push({ who: s.name, team: "Design", what: "Design report" }); });
    const expected = siteTeam.length + designTeam.length, reported = expected - missing.length;
    const workersOn = (pid, d) => Math.max(0, ...t("daily_reports").filter((x) => x.kind !== "Design" && x.project_id === pid && day10(x.report_date) === d && x.session !== "Overtime").map((x) => num(x.manpower)));
    // every photo of the team's reports (asked by Jack), grouped by project: site first (Morning, End of day, Overtime), then design
    const order = { "Morning": 0, "End of day": 1, "Overtime": 2 }, groups = new Map();
    const sorted = reps.slice().sort((a, b) => (a.kind === "Design") - (b.kind === "Design") || day10(a.report_date).localeCompare(day10(b.report_date)) || (order[a.session] ?? 1) - (order[b.session] ?? 1) || String(a.submitted_at).localeCompare(String(b.submitted_at)));
    sorted.forEach((d) => {
      const src = list(d.photos).filter(Boolean); if (!src.length && d.photo) src.push(d.photo); if (!src.length) return;
      const isD = d.kind === "Design", ids = isD ? [...new Set(list(d.entries).map((e) => e && (e.project_id || e.project_name)).filter(Boolean))] : [];
      const name = isD ? (ids.length === 1 ? pname(ids[0], ids[0]) : "Design team") : pname(d.project_id, d.project_name) || "Other project", key = (isD ? "2" : "1") + "|" + name;
      if (!groups.has(key)) groups.set(key, { project: name, team: isD ? "Design" : "Site", photos: [] });
      src.forEach((ref, i) => { const c = String(list(d.captions)[i] || "").trim(); groups.get(key).photos.push({ ref: String(ref), cap: /^Photo taken \d\d:\d\d$/.test(c) ? "" : c, by: nm(d.author_id),
        what: isD ? "Design report" : d.session || "End of day", at: d.submitted_at ? ppTime(d.submitted_at) : "", date: today(d) ? "" : day10(d.report_date) }); });
    });
    const code = (g) => { const i = active.findIndex((p) => (p.name || p.code) === g.project); return i < 0 ? 999 : i; };
    const photos = [...groups.values()].sort((a, b) => (a.team === "Design") - (b.team === "Design") || code(a) - code(b) || a.project.localeCompare(b.project));

    // every report word for word, for the full document: project by project, design last
    const said = (v) => lines(v).filter((x) => !nothing(x)), item = (e) => [e.disc, e.label || e.title || e.text].filter(Boolean).join(" ") + (e.area ? ", " + e.area : "") + (e.progress != null && e.progress !== "" ? " = " + num(e.progress) + "%" : "") + (e.rev ? " (" + e.rev + ")" : "") + (e.note ? ". " + e.note : "");
    const reports = sorted.map((d) => {
      const isD = d.kind === "Design", s = d.session || "End of day", parts = [], put = (h, a) => { if (a.length) parts.push([h, a]); };
      if (isD) {
        const by = new Map(), key = (e) => pname(e.project_id, e.project_name) || "Other work"; list(d.entries).filter(Boolean).forEach((e) => { const k = key(e); if (!by.has(k)) by.set(k, []); by.get(k).push(item(e)); });
        by.forEach((a, k) => put(k, a)); list(d.design_meta).filter(Boolean).forEach((m) => { put("Next, " + key(m), said(m.next)); put("Problem, " + key(m), said(m.issue)); }); put("Notes", said(d.work_done)); put("Tomorrow", said(d.plan));
      } else {
        put("Work done", said(d.work_done)); put(s === "Morning" ? "Plan today" : s === "Overtime" ? "Why overtime" : "Plan for tomorrow", said(d.plan)); put("Problems", said(d.issues)); put("Safety", said(d.safety_note));
        const tr = list(d.trades).filter((x) => x && String(x.trade || "").trim()).map((x) => String(x.trade).trim() + ": " + num(x.workers)).join(", "); put("Workers by team", tr ? [tr] : []);
      }
      return { project: isD ? "Design team" : pname(d.project_id, d.project_name) || "Other project", team: isD ? "Design" : "Site", what: isD ? "Design report" : s, by: nm(d.author_id), at: d.submitted_at ? ppTime(d.submitted_at) : "", date: today(d) ? "" : day10(d.report_date), late: !!d.late,
        workers: isD ? null : num(d.manpower), weather: d.weather || "", ot: s === "Overtime" && d.ot_start ? d.ot_start + " to " + (d.ot_end || "") : "", parts };
    }).sort((a, b) => (a.team === "Design") - (b.team === "Design") || code(a) - code(b) || a.project.localeCompare(b.project));

    // ---------- progress (the same planned % as everywhere in the app) ----------
    const noWork = [...holiday.entries()].filter(([, n]) => NON_WORK.some((k) => String(n).toLowerCase().includes(k))).map(([d]) => d);
    const workDays = (a, b) => (b < a ? 0 : Math.max(0, idx(b) - idx(a) + 1 - noWork.filter((d) => d >= a && d <= b).length));
    const tradePct = (x, d) => { const a = day10(x.plan_start), b = day10(x.plan_end); if (!a || !b || b < a) return null; if (d < a) return 0; if (d >= b) return 100;
      const n = workDays(a, b); if (!n) return 0; const f = Math.min(1, workDays(a, d) / n); return 100 * (x.curve === "even" ? f : f * f * (3 - 2 * f)); };
    const planAt = (pk, d) => { const ok = pk.filter((x) => num(x.weight) > 0 && tradePct(x, d) != null), w = ok.reduce((s, x) => s + num(x.weight), 0); return w ? ok.reduce((s, x) => s + num(x.weight) * tradePct(x, d), 0) / w : null; };
    const planned = (p, d) => {
      const dated = (x) => num(x.weight) > 0 && x.plan_start && x.plan_end;
      const pv = t("plan_versions").filter((v) => v.project_id === p.id).sort((a, b) => num(b.version) - num(a.version))[0];
      if (pv && list(pv.packages).some(dated)) {
        const at = (we) => { const w = list(pv.weekly).find((x) => day10(x.week_end) === we); return w && w.planned != null ? num(w.planned) : null; };
        const we = add(d, (7 - dow(d)) % 7), b = at(we), a = at(add(we, -7));
        if (b != null && d === we) return b;
        if (a != null && b != null) return a + (b - a) * (idx(d) - idx(add(we, -7))) / 7;
        return planAt(pv.packages, d);
      }
      if (list(p.scopes).some(dated)) return planAt(p.scopes, d);
      if (p.start_date && p.end_date && day10(p.end_date) > day10(p.start_date)) return planAt([{ weight: 100, plan_start: p.start_date, plan_end: p.end_date }], d);
      return null;
    };
    const projects = active.map((p) => {
      const all = site.filter((d) => d.project_id === p.id), now_ = all.filter(today), mine = now_.length ? now_ : all, eod = mine.filter((d) => (d.session || "End of day") === "End of day"), src = (eod.length ? eod : mine).slice(-1)[0] || {};
      const done = r1(p.progress), pl = planned(p, day), plan = pl == null ? null : r1(pl), gap = plan == null ? null : r1(plan - done), workers = workersOn(p.id, day);
      const dw = design.flatMap((d) => list(d.entries)).filter((e) => e && e.project_id === p.id && (e.title || e.text || e.note)).length;
      return { id: p.id, code: p.code || "", name: p.name || p.code || "", pm: nm(p.pm_id), done, plan, gap, late: gap != null && gap > BEHIND, workers, before: workersOn(p.id, prevDay), reports: now_.length,
        point: lines(src.work_done).slice(0, 3).map((x) => x.replace(/[.;]+$/, "")).join("; ") || (now_.length ? (eod.length ? "End of day report without work done." : "Morning report sent, no End of day report yet.") : dw ? "No site report today. Design work done." : "No site report today."), end: day10(p.end_date) || "", left: p.end_date ? idx(p.end_date) - idx(day) : null };
    });
    const workers = projects.reduce((s, p) => s + p.workers, 0), before = projects.reduce((s, p) => s + p.before, 0);

    // ---------- waiting for a decision ----------
    const ROLE = { PM: "PM", QS: "QS", MD: "MD", PROC: "Procurement", STORE: "Procurement", FIN: "Finance", HEAD: "Head of team", LINE: "Line manager", HR: "HR" };
    const pmOf = (pid) => [(proj.get(pid) || {}).pm_id].filter(Boolean), md = withT("MD").map((s) => s.id);
    const who = { MD: names(md), QS: names(withG("QS").map((s) => s.id)), PROC: names(withT("PROC").map((s) => s.id)), FIN: "", HR: names(withT("HR").map((s) => s.id)) }; who.STORE = who.PROC;
    const waiting = [], wait = (what, pid, amount, at, role, person, no) => waiting.push({ what, no: no || "", project: pname(pid), amount: amount ? cents(amount) : null, days: since(at), role: ROLE[role] || role, who: person || "" });
    const lastAt = (x) => (list(x.history).slice(-1)[0] || {}).at || x.created_at;
    requests.filter((r) => r.status === "Pending").forEach((r) => { const st = list(r.steps)[num(r.step_index)] || {}, role = st.role || "PM", rq = staff.get(r.requester_id);
      const p = role === "PM" || (role === "LINE" && hasG(rq, "SITE") && r.project_id) ? names(pmOf(r.project_id)) : who[role] || "";
      wait(r.type + (r.type === "Leave" ? " · " + nm(r.requester_id) : r.title ? " · " + r.title : ""), r.project_id, r.type === "Leave" || r.type === "Overtime" ? 0 : r.amount, lastAt(r), role, p, r.ref_no); });
    const VO = { "Raised": ["QS", "price it"], "Priced": ["PM", "check it"], "PM checked": ["MD", "approve the price"], "MD approved": ["PM", "send it to the client"], "Sent to client": ["Client", "answer"] };
    t("variations").forEach((v) => { const n = VO[v.status]; if (n) wait("Variation · " + v.title, v.project_id, v.amount, lastAt(v), n[0], n[0] === "PM" ? names(pmOf(v.project_id)) : n[0] === "Client" ? (proj.get(v.project_id) || {}).client : who[n[0]], v.vo_no); });
    const contracts = map(t("sub_contracts")), subs = map(t("subcontractors"));
    t("sub_payments").forEach((x) => { const role = { "Claimed": "QS", "QS checked": "PM", "PM approved": "Finance" }[x.status], k = contracts.get(x.contract_id) || {}; if (!role) return;
      wait("Subcontractor payment · " + ((subs.get(k.sub_id) || {}).name || ""), k.project_id, num(x.certified) || num(x.claimed), lastAt(x), role, role === "PM" ? names(pmOf(k.project_id)) : role === "QS" ? who.QS : "", x.pc_no); });
    const docs = t("documents");
    docs.filter((d) => d.status === "In review").forEach((d) => wait("Drawing to approve · " + (d.title || d.doc_no), d.project_id, 0, d.updated_at || d.created_at, "PM", names(pmOf(d.project_id)), d.doc_no));
    // v150 site forms: waiting for the PM, for the design team, or a paper that is late with the client / consultant / contractor
    t("site_forms").forEach((f) => { const last = list(f.rounds).slice(-1)[0] || {}, name = f.form_type + " · " + (f.subject || "");
      if (f.status === "PM to check") wait(name, f.project_id, 0, lastAt(f), "PM", names(pmOf(f.project_id)), f.form_no);
      // v151: INS waits for the QA/QC check, EOT for the QS, the MD, then the PM
      if (f.status === "GID to check") wait(name, f.project_id, 0, lastAt(f), "QA/QC", "", f.form_no);
      if (f.status === "QS to count") wait(name, f.project_id, 0, lastAt(f), "QS", who.QS, f.form_no);
      if (f.status === "MD to approve") wait(name, f.project_id, 0, lastAt(f), "MD", who.MD, f.form_no);
      if (f.status === "PM to confirm") wait(name + " (new finish date)", f.project_id, 0, lastAt(f), "PM", names(pmOf(f.project_id)), f.form_no);
      if (f.status === "With design team") wait(name, f.project_id, 0, lastAt(f), "Design team", "", f.form_no);
      if (f.status === "Paper outside" && f.due_date && day10(f.due_date) < day) wait(name + " (paper is late)", f.project_id, 0, last.out_on ? last.out_on + "T05:00:00Z" : lastAt(f), last.to || "Client", last.name || "", f.form_no); });
    const claimName = (c) => (c.claim_type === "Milestone" ? "Milestone " : "IPC ") + (c.ipc_no || "");
    const claims = t("claims"), toInvoice = ["Sent to Finance", "QS checked", "PM verified", "MD approved"];
    claims.filter((c) => toInvoice.includes(c.status)).forEach((c) => wait("Client claim " + claimName(c) + " to invoice", c.project_id, c.claimed, lastAt(c), "Finance", ""));
    const rank = (w) => { const i = ["MD", "QS", "PM"].indexOf(w.role); return i < 0 ? 3 : i; };
    waiting.sort((a, b) => rank(a) - rank(b) || b.days - a.days);
    const decided = { approved: 0, rejected: 0 };
    requests.forEach((r) => { const last = list(r.history).slice(-1)[0] || {}; if (["Approved", "Rejected"].includes(r.status) && fresh(last.at, "")) decided[r.status.toLowerCase()]++; });
    const isNew = requests.filter((r) => fresh((list(r.history)[0] || {}).at || r.created_at, ""));

    // ---------- money ----------
    const okInv = (i) => !["Cancelled", "Removed", "Void"].includes(i.status), inv = t("invoices").filter(okInv);
    const bills = list(opt.bills).map((b) => { const p = b.project ? t("projects").find((x) => String(x.code || "").toLowerCase() === String(b.project).toLowerCase()) : null; return { pid: p ? p.id : "", project: p ? p.name || p.code : b.project || "", party: b.party, no: b.no, due: day10(b.due), amount: num(b.amount), paid: num(b.paid) }; });
    const nos = new Set(bills.map((b) => String(b.no || "").toLowerCase()).filter(Boolean));
    const pay = bills.concat(inv.filter((i) => i.direction === "Payable" && !nos.has(String(i.inv_no || "").toLowerCase())).map((i) => ({ pid: i.project_id || "", project: pname(i.project_id), party: i.party, no: i.inv_no, due: day10(i.due_date), amount: num(i.amount), paid: i.status === "Paid" ? num(i.amount) : 0 })));
    const rec = inv.filter((i) => i.direction === "Receivable").map((i) => ({ pid: i.project_id || "", project: pname(i.project_id), party: i.party, no: i.inv_no, due: day10(i.due_date), amount: num(i.amount), paid: i.status === "Paid" ? num(i.amount) : 0, src: i.source_id }));
    const pos = t("purchase_orders"), billed = new Set(inv.filter((i) => i.source_type === "po").map((i) => i.source_id)), openPo = pos.filter((o) => o.status !== "Paid" && !["Cancelled", "Removed"].includes(o.status) && !billed.has(o.id));
    const budget = active.map((p) => { const b = sum(t("cost_lines").filter((c) => c.project_id === p.id), (c) => c.budget), spent = sum(pay.filter((x) => x.pid === p.id), (x) => x.amount), ordered = sum(openPo.filter((o) => o.project_id === p.id), (o) => o.amount);
      return { name: p.name || p.code, budget: b, spent, ordered, left: cents(b - spent - ordered), used: b ? r1((spent + ordered) * 100 / b) : null, done: r1(p.progress) }; });
    const paidNow = (dir) => sum(inv.filter((i) => i.direction === dir && i.status === "Paid" && i.paid_at && fresh(i.paid_at, "")), (i) => i.amount);
    const owe = sum(rec, (x) => x.amount - x.paid), weOwe = sum(pay, (x) => Math.max(0, x.amount - x.paid));
    const lateIn = rec.filter((x) => x.amount > x.paid && x.due && x.due < day);
    const money = { budget: sum(budget, (x) => x.budget), spent: sum(budget, (x) => x.spent), ordered: sum(budget, (x) => x.ordered), billed: sum(rec, (x) => x.amount), received: sum(rec, (x) => x.paid), owe, late: sum(lateIn, (x) => x.amount - x.paid), weOwe, inToday: paidNow("Receivable"), outToday: paidNow("Payable"), sheet: !!opt.bills, withBudget: budget.filter((x) => x.budget).length };
    money.left = cents(money.budget - money.spent - money.ordered); // budget, spent, ordered and left: the active projects
    const NEXT = { "Draft": "QS sends it to Finance", "Sent to Finance": "Finance makes the invoice", "Invoiced": "The client pays" };
    const claimRows = claims.filter((c) => c.status !== "Cancelled" && (c.status !== "Paid" || fresh(lastAt(c), ""))).map((c) => { const i = rec.find((x) => x.src === c.id), st = i && i.paid >= i.amount && i.amount ? "Paid" : c.status;
      return { name: claimName(c), project: pname(c.project_id), amount: cents(num(c.certified) || num(c.claimed)), now: st, next: st === "Paid" ? "Money received" : NEXT[st] || "Finance makes the invoice", due: st === "Invoiced" && i ? i.due : "", late: !!(st === "Invoiced" && i && i.due && i.due < day) }; });
    const upcoming = rec.map((x) => Object.assign({ dir: "in" }, x)).concat(pay.map((x) => Object.assign({ dir: "out" }, x))).filter((x) => x.amount > x.paid && x.due && x.due <= add(day, SOON)).sort((a, b) => a.due.localeCompare(b.due))
      .map((x) => ({ dir: x.dir, party: x.party || "", no: x.no || "", project: x.project, due: x.due, amount: cents(x.amount - x.paid), days: idx(x.due) - idx(day) }));

    // ---------- stock ----------
    const items = map(t("stock_items")), stores = map(t("stores")), moves = t("stock_moves"), qty = new Map(); moves.forEach((m) => qty.set(m.item_id, num(qty.get(m.item_id)) + num(m.qty)));
    const stock = moves.filter((m) => fresh(m.created_at, m.move_date) && num(m.qty)).map((m) => { const i = items.get(m.item_id) || {}, left = cents(qty.get(m.item_id));
      return { item: i.name || "", unit: i.unit || "", qty: cents(m.qty), type: m.move_type || "", where: (stores.get(m.store_id) || {}).name || "", to: (stores.get(m.to_store_id) || {}).name || "", project: pname(m.project_id), by: nm(m.by_id), left, low: left < num(i.min_qty) }; });
    const low = [...items.values()].filter((i) => num(i.min_qty) > 0 && num(qty.get(i.id)) < num(i.min_qty)).map((i) => ({ item: i.name, unit: i.unit || "", left: cents(qty.get(i.id)), min: num(i.min_qty) }));

    // ---------- orders and deliveries ----------
    const reqBy = map(requests), sup = map(t("suppliers"));
    const orders = pos.filter((o) => o.status === "Ordered" || fresh(o.delivered_at, "") && o.delivered_at).map((o) => { const need = day10((reqBy.get(o.request_id) || {}).needed_by), here = o.status !== "Ordered";
      return { no: o.po_no, what: o.description || (reqBy.get(o.request_id) || {}).title || "", from: (sup.get(o.supplier_id) || {}).name || "", project: pname(o.project_id), amount: cents(o.amount), need, now: here ? "Delivered today" : need && need < day ? "Late" : "On order", days: need ? idx(need) - idx(day) : null }; })
      .sort((a, b) => (a.now === "Late" ? 0 : a.now === "On order" ? 1 : 2) - (b.now === "Late" ? 0 : b.now === "On order" ? 1 : 2) || String(a.need || "9").localeCompare(String(b.need || "9")));

    // ---------- tasks, drawings, quality, safety, new business ----------
    const DONE = ["Done", "Completed", "Cancelled", "Closed"], tasks = t("tasks").filter((x) => !DONE.includes(x.status)), late = (x) => x.due_date && day10(x.due_date) < day;
    const team = designTeam.concat(people.filter((s) => hasG(s, "DESIGN") && away.has(s.id))).map((s) => { const mine = design.filter((d) => d.author_id === s.id), tk = tasks.filter((x) => x.assignee_id === s.id);
      const on = [...new Set(mine.flatMap((d) => list(d.entries)).map((e) => e && pname(e.project_id, e.project_name)).filter(Boolean))];
      return { who: s.name, on: on.join(", "), sent: mine.length > 0, away: away.has(s.id), open: tk.length, late: tk.filter(late).length }; });
    const answered = docs.filter((d) => d.client_status && fresh("", d.client_date)), sentOut = docs.filter((d) => fresh("", d.sent_at)), withClient = docs.filter((d) => d.status === "Issued" && d.sent_at && !d.client_status);
    const ANS = { A: "Approved", B: "Approved with comments", C: "Revise", D: "Rejected" };
    const drawRow = (d, now2, note) => ({ no: d.doc_no || "", title: d.title || "", project: pname(d.project_id), rev: num(d.revision), now: now2, note });
    const drawings = answered.map((d) => drawRow(d, "Client: " + (ANS[String(d.client_status).slice(0, 1)] || d.client_status), d.client_comment || "")).concat(sentOut.filter((d) => !answered.includes(d)).map((d) => drawRow(d, "Sent to client today", d.transmittal_no || "")))
      .concat(docs.filter((d) => d.status === "In review").map((d) => drawRow(d, "Waiting for approval", "PM, QS or MD"))).concat(withClient.filter((d) => idx(day) - idx(d.sent_at) >= 7).map((d) => drawRow(d, "With client " + (idx(day) - idx(d.sent_at)) + " days", "Remind the client")))
      .concat(docs.filter((d) => ["Draft", "In review"].includes(d.status) && d.due_date && day10(d.due_date) < day).map((d) => drawRow(d, "Late " + plural(idx(day) - idx(d.due_date), "day"), nm(d.owner_id))));
    const defects = t("defects"), openDef = defects.filter((d) => !["Closed", "Cancelled"].includes(d.status)), safe = t("safety");
    const safeNew = safe.filter((s) => fresh(s.created_at, s.rec_date)), accident = (s) => ["Incident", "Near miss"].includes(s.rec_type);
    // inspections: the old QA/QC records and the INS papers (v151)
    const insp = t("inspections").concat(t("site_forms").filter((f) => f.form_type === "INS" && f.status !== "Cancelled").map((f) => { const back = f.answered_on && list(f.rounds).slice(-1)[0] || {}; return { insp_date: (f.details || {}).on || f.due_date, result: /^Passed/.test(f.status) ? "Passed" : f.status === "To correct" ? "Failed" : "Open", checked_at: back.back_on ? back.back_on + "T05:00:00Z" : "" }; }));
    const inspNow = insp.filter((i) => day10(i.insp_date) === day || fresh(i.checked_at, "") && i.checked_at);
    const quality = { inspections: inspNow.length, passed: inspNow.filter((i) => /pass/i.test(i.result || "")).length, failed: inspNow.filter((i) => /fail/i.test(i.result || "")).length, defectsNew: defects.filter((d) => fresh(d.created_at, "")).length, defectsClosed: defects.filter((d) => d.closed_at && fresh(d.closed_at, "")).length, defectsOpen: openDef.length, defectsLate: openDef.filter(late).length,
      toolbox: safeNew.filter((s) => s.rec_type === "Toolbox talk").length + new Set(site.filter((d) => d.session === "Morning" && today(d) && String(d.safety_note || "").trim() && !nothing(d.safety_note)).map((d) => d.project_id || d.id)).size,
      incidents: safeNew.filter((s) => s.rec_type === "Incident").length, near: safeNew.filter((s) => s.rec_type === "Near miss").length,
      rows: safeNew.filter(accident).map((s) => ({ what: s.rec_type + ": " + (s.description || ""), project: pname(s.project_id), now: s.status || "Open" })).concat(inspNow.map((i) => ({ what: "Inspection: " + (i.title || ""), project: pname(i.project_id), now: i.result || "Planned" })), defects.filter((d) => fresh(d.created_at, "") || (d.closed_at && fresh(d.closed_at, "")) || (late(d) && openDef.includes(d))).map((d) => ({ what: "Defect: " + (d.description || ""), project: pname(d.project_id), now: late(d) && openDef.includes(d) ? "Late" : d.status || "Open" }))) };
    const WON = ["Won", "Lost", "Cancelled", "Closed"], sv = t("site_visits");
    const business = sv.filter((v) => fresh(v.created_at, v.visit_date) || (!WON.includes(v.status) && v.quote_due && day10(v.quote_due) <= add(day, SOON)) || (WON.includes(v.status) && fresh(v.updated_at || v.approved_at, "")&& (v.updated_at || v.approved_at)))
      .map((v) => ({ no: v.svr_no || "", client: v.client || "", work: v.work_type || "", where: v.city || v.address || "", now: v.status || "", quote: day10(v.quote_due), late: !!(v.quote_due && day10(v.quote_due) < day && !WON.includes(v.status)), value: cents(v.est_value) || null }));

    // ---------- problems to watch ----------
    const problems = [], bad = (level, what, project, who2, next, of) => problems.push({ level, what, project: project || "", who: who2 || "", next: next || "", of: of || "" }); // of = the part of the report its figures belong to (parts.js)
    safeNew.filter(accident).forEach((s) => bad(s.rec_type === "Incident" ? 0 : 1, s.rec_type + ": " + (s.description || ""), pname(s.project_id), names(pmOf(s.project_id)), s.action || "Close the safety record"));
    projects.filter((p) => p.late).forEach((p) => bad(1, "Behind the plan by " + p.gap + " points (" + p.done + "% done, " + p.plan + "% planned)", p.name, p.pm, "Agree a catch-up plan"));
    projects.filter((p) => p.left != null && p.left < 0 && p.done < 100).forEach((p) => bad(1, "Finish date passed " + plural(-p.left, "day") + " ago, " + p.done + "% done", p.name, p.pm, "Set a new finish date"));
    site.forEach((d) => lines(d.issues).filter((x) => !nothing(x)).forEach((x) => bad(2, x, pname(d.project_id, d.project_name), nm(d.author_id), "Reported from site")));
    budget.filter((b) => b.budget && b.left < 0).forEach((b) => bad(1, "Over the budget by $" + (-b.left).toLocaleString("en-US"), b.name, who.QS, "Check the cost and the variations", "budget"));
    lateIn.forEach((x) => bad(1, "Client has not paid " + (x.no || "an invoice") + ", " + plural(idx(day) - idx(x.due), "day") + " late", x.project, "Finance", "Call the client", "money"));
    orders.filter((o) => o.now === "Late").forEach((o) => bad(2, "Delivery late: " + (o.what || o.no), o.project, who.PROC, "Call " + (o.from || "the supplier")));
    [...new Set(waiting.map((w) => w.role))].filter((r) => r !== "Client").forEach((r) => { const w = waiting.filter((x) => x.role === r && x.days >= 3); if (!w.length) return; const top = w.reduce((m, x) => (x.days > m.days ? x : m));
      bad(2, plural(w.length, "item") + " waiting 3 days or more for " + r + ". Oldest: " + top.what + " (" + top.days + " days)", w.length === 1 ? top.project : "", top.who || r, "Decide"); });
    withClient.filter((d) => idx(day) - idx(d.sent_at) >= 7).forEach((d) => bad(2, "Client has not answered drawing " + (d.doc_no || d.title), pname(d.project_id), names(withT("DOC").map((s) => s.id)), "Remind the client"));
    if (low.length) bad(2, plural(low.length, "stock item") + " below the minimum: " + low.slice(0, 3).map((x) => x.item).join(", "), "", who.PROC, "Order more");
    const lateTasks = tasks.filter(late), lateDef = openDef.filter(late);
    if (lateTasks.length) bad(2, plural(lateTasks.length, "task") + " late", "", names(lateTasks.map((x) => x.assignee_id)), "Finish or move the deadline");
    if (lateDef.length) bad(2, plural(lateDef.length, "defect") + " not fixed in time", "", names(lateDef.map((x) => x.assigned_to)), "Fix and close");
    if (missing.length) bad(3, plural(missing.length, "person", "people") + " did not send a full report", "", missing.slice(0, 3).map((x) => x.who).join(", "), "Remind them");
    const seen = new Set(); const watch = problems.filter((x) => { const k = x.what + "|" + x.project; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.level - b.level);

    // ---------- the next working day ----------
    const next = [], plan = (kind, what, project, who2, of) => next.push({ kind, what, project: project || "", who: who2 || "", of: of || "" });
    t("events").filter((e) => day10(e.date) > day && day10(e.date) <= nextDay && e.status !== "Cancelled").forEach((e) => plan("Meeting", (e.all_day || !e.start_time ? "" : e.start_time + " ") + (e.title || ""), pname(e.project_id), nm(e.organiser_id)));
    insp.filter((i) => day10(i.insp_date) > day && day10(i.insp_date) <= nextDay).forEach((i) => plan("Inspection", i.title || "", pname(i.project_id), nm(i.inspector_id)));
    pos.filter((o) => o.status === "Ordered").forEach((o) => { const n = day10((reqBy.get(o.request_id) || {}).needed_by); if (n > day && n <= nextDay) plan("Delivery", o.description || o.po_no, pname(o.project_id), who.PROC); });
    active.forEach((p) => { const r = site.filter((d) => d.project_id === p.id && lines(d.plan).length).slice(-1)[0]; if (r) lines(r.plan).filter((x) => !nothing(x)).slice(0, 3).forEach((x) => plan("Site work", x, p.name || p.code, nm(r.author_id))); });
    docs.filter((d) => ["Draft", "In review", "Approved"].includes(d.status) && day10(d.due_date) > day && day10(d.due_date) <= nextDay).forEach((d) => plan("Drawing", (d.doc_no ? d.doc_no + " " : "") + (d.title || ""), pname(d.project_id), nm(d.owner_id)));
    tasks.filter((x) => day10(x.due_date) > day && day10(x.due_date) <= nextDay).forEach((x) => plan("Task", x.title || "", pname(x.project_id, x.project_name), nm(x.assignee_id)));
    upcoming.filter((x) => x.due > day && x.due <= nextDay).forEach((x) => plan(x.dir === "in" ? "Money in" : "Money out", (x.party || x.no) + " $" + x.amount.toLocaleString("en-US"), x.project, "Finance", "upcoming"));

    // ---------- the day in short ----------
    const usd = (v) => "$" + num(v).toLocaleString("en-US", { maximumFractionDigits: 2 }), short = [], tell = (t, of) => short.push({ t, of: of || "" }), md_ = waiting.filter((w) => w.role === "MD").length, nPh = photos.reduce((s, g) => s + g.photos.length, 0);
    tell(projects.length ? plural(projects.filter((p) => p.reports).length, "project") + " of " + projects.length + " sent a site report, " + plural(workers, "worker") + " on site" + (before ? " (" + before + " the working day before)" : "") + "." : "No active project.");
    const behind = projects.filter((p) => p.late); if (projects.length) tell(behind.length ? "Behind the plan: " + behind.map((p) => p.name + " (" + p.gap + " points)").join(", ") + "." : "No project is behind the plan.");
    if (waiting.length) tell(plural(waiting.length, "item") + " waiting for a decision" + (md_ ? ", " + md_ + " for the MD" : "") + (waiting.some((w) => w.days >= 3) ? ". The oldest has waited " + Math.max(...waiting.map((w) => w.days)) + " days." : "."));
    if (money.inToday || money.outToday) tell("Received " + usd(money.inToday) + " and paid " + usd(money.outToday) + " today.", "money");
    if (money.owe) tell("Clients owe us " + usd(money.owe) + (money.late ? ", " + usd(money.late) + " is late." : "."), "money");
    if (quality.incidents || quality.near) tell([quality.incidents && plural(quality.incidents, "incident"), quality.near && plural(quality.near, "near miss", "near misses")].filter(Boolean).join(" and ") + " reported."); else tell("No accident reported.");
    if (missing.length) tell(reported + " of " + expected + " people sent their full report.");
    return { v: 1, day, prevDay, nextDay, made: now, from, short, waiting, kpi: { projects: projects.length, workers, before, reported, expected, reports: reps.length, photos: nPh, waiting: waiting.length, forMd: md_, isNew: isNew.length, approved: decided.approved, rejected: decided.rejected }, projects, next, money, budget, claims: claimRows,
      upcoming, stock, low, problems: watch, orders, leave, missing, team, tasks: { open: tasks.length, late: lateTasks.length, rows: lateTasks.map((x) => ({ what: x.title || "", who: nm(x.assignee_id), project: pname(x.project_id, x.project_name), days: idx(day) - idx(x.due_date) })).sort((a, b) => b.days - a.days) },
      drawings, quality, business, reports, photos, holiday: holiday.get(day) || "" };
  }
  globalThis.GID_DAILY_FACTS = facts;
})();
