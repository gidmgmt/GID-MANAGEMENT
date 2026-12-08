// v34: the text of a site report as sent to the reporter's own Telegram, in the layout the site team already sends to
// the client group (Project / Subject / Reminding date / Date / manpower / I. II. III.). Used by the gid-files helper,
// and by the mock-up and the tests, so all three show exactly the same text.
// A section the reporter already started with his own heading ("I. Work Descriptions", "II. Tomorrow's Plan") is kept
// as written; otherwise the heading is added.

const PP = 7 * 3600000; // Phnom Penh is UTC+7 all year
const dayNo = (iso) => Math.floor((Date.parse(String(iso).slice(0, 10) + "T00:00:00Z")) / 86400000);
const ddmmyyyy = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-"); return `${d}/${m}/${y}`; };
const hasHeading = (t) => /^\s*(I|II|III|IV|V|VI)\s*[.)]\s*\S/.test(t);
const clean = (t) => String(t || "").replace(/\r/g, "").replace(/[ \t]+$/gm, "").replace(/^\n+|\s+$/g, "");
const pax = (n) => String(Math.max(0, Number(n) || 0)).padStart(2, "0") + " pax";

export function reportText(r, p, author) {
  const s = r.session || "End of day";
  const out = [];
  out.push(`Project: ${p.name || p.code || r.project_name || ""}`);
  out.push(`Subject: Daily Report (${s})`);
  if (p.start_date && p.end_date) {
    const total = dayNo(p.end_date) - dayNo(p.start_date) + 1, now = dayNo(r.report_date) - dayNo(p.start_date) + 1;
    if (total > 0 && now > 0) out.push(`Reminding date: ${now}d/${total}d`);
  }
  out.push(`Date: ${ddmmyyyy(r.report_date)}`);
  out.push("──────────────────");
  const trades = (r.trades || []).filter((t) => t && String(t.trade || "").trim());
  out.push(s === "Overtime" ? "Here's the overtime manpower" : "Here's the manpower report for today");
  for (const t of trades) out.push(`- ${String(t.trade).trim()}: ${pax(t.workers)}`);
  const total = r.manpower != null && r.manpower !== "" ? Number(r.manpower) : trades.reduce((a, t) => a + (Number(t.workers) || 0), 0);
  out.push("", `*Total: ${pax(total)}`);
  const sec = (num, title, text, ifEmpty) => {
    const t = clean(text);
    if (!t && !ifEmpty) return;
    out.push("");
    if (t && hasHeading(t)) out.push(t);
    else out.push(`${num}. ${title}`, t ? t.split("\n").map((l) => (/^\s/.test(l) ? l : "  " + l)).join("\n") : "  " + ifEmpty);
  };
  if (s === "Morning") {
    sec("I", "Today's Plan", r.plan || r.work_done, "");
    sec("II", "Safety briefing", r.safety_note, "");
  } else if (s === "Overtime") {
    out.push("", `Overtime: ${r.ot_start || ""}–${r.ot_end || ""}`);
    sec("I", "Reason for overtime", r.plan, "");
    sec("II", "Work done", r.work_done, "");
  } else {
    sec("I", "Work Descriptions", r.work_done, "N/A");
    sec("II", "Tomorrow's Plan", r.plan, "N/A");
    sec("III", "Site issues", r.issues, "N/A");
    if (clean(r.safety_note)) sec("IV", "Safety", r.safety_note, "");
  }
  if (author && author.name) out.push("", `Reported by ${author.name}${author.title ? ", " + author.title : ""}`);
  return out.join("\n");
}

// Photo captions worth showing: what the reporter typed, not the automatic "Photo taken 17:17"
export function photoCaption(c) { const t = String(c || "").trim(); return /^Photo taken \d\d:\d\d$/.test(t) ? "" : t; }
export const _forTests = { ddmmyyyy, hasHeading, PP };

// v38: a designer's daily work in the layout the design team posts in Telegram:
//   Design Daily Report / Date / Project Name: X / - item = 100% ... / Other work / Notes / Reported by
// projects: { id: { code, name } }
// v53 (asked by Jack): the design team's Telegram form, one block per project:
//   📐 DESIGN DAILY REPORT / 📅 Date / 👤 Name / ─ / 🏗️ PROJECT: name / Stage / ✅ Done today: - ID Interior layout – GF = 100% (Rev.1)
//   / ⏳ Next / Pending / ⚠️ Issue / Need decision (None when empty) / ─ / 📌 Tomorrow plan. Hours are never shown.
// Reports sent before v53 (no design_meta) keep the older layout below.
const DLINE = "________________";
const bullets = (t) => clean(t).split("\n").map((l) => l.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean).map((l) => "- " + l);
export function designItemText(x) {
  const p = Math.max(0, Math.min(100, Number(x.progress) || 0));
  return [String(x.disc || "").trim(), String(x.label || "").trim()].filter(Boolean).join(" ") + (String(x.area || "").trim() ? " – " + String(x.area).trim() : "") + " = " + p + "%" + (String(x.rev || "").trim() ? " (" + String(x.rev).trim() + ")" : "");
}
export function designText(r, projects, author) {
  if (Array.isArray(r.design_meta) && r.design_meta.length) return designTextV53(r, projects, author);
  return designTextOld(r, projects, author);
}
function designTextV53(r, projects, author) {
  const out = ["📐 DESIGN DAILY REPORT", `📅 Date: ${ddmmyyyy(r.report_date)}`, `👤 Name: ${(author && author.name) || ""}`];
  const en = (r.entries || []).filter((x) => x && String(x.label || "").trim());
  const keyOf = (x) => (x.project_id ? "id:" + x.project_id : x.project_name ? "name:" + String(x.project_name).trim().toLowerCase() : "");
  for (const m of r.design_meta) {
    const k = keyOf(m), items = en.filter((x) => x.ref_type !== "other" && keyOf(x) === k);
    if (!items.length && !clean(m.next) && !clean(m.issue)) continue;
    const p = (m.project_id && projects && projects[m.project_id]) || {};
    out.push("", DLINE, `🏗️ PROJECT: ${p.name || p.code || m.project_name || ""}`);
    if (String(m.stage || "").trim()) out.push(`Stage: ${String(m.stage).trim()}`);
    if (items.length) { out.push("", "✅ Done today:"); for (const x of items) out.push("- " + designItemText(x)); }
    const nx = bullets(m.next); if (nx.length) out.push("", "⏳ Next / Pending:", ...nx);
    const is = bullets(m.issue); out.push("", "⚠️ Issue / Need decision:", ...(is.length ? is : ["- None"]));
  }
  const other = en.filter((x) => x.ref_type === "other");
  if (other.length) { out.push("", DLINE, "🗒️ Other work:"); for (const x of other) out.push("- " + String(x.label).trim()); }
  const tm = bullets(r.plan); if (tm.length) out.push("", DLINE, "📌 Tomorrow plan:", ...tm);
  return out.join("\n");
}
function designTextOld(r, projects, author) {
  const out = ["Design Daily Report", `Date: ${ddmmyyyy(r.report_date)}`];
  const en = (r.entries || []).filter((x) => x && String(x.label || "").trim());
  const groups = new Map();
  // v39: a task may carry a typed project name (project not in the system yet)
  const keyOf = (x) => (x.project_id ? "id:" + x.project_id : x.project_name ? "name:" + String(x.project_name).trim().toLowerCase() : "");
  for (const x of en) { const k = keyOf(x); if (x.ref_type === "other" || !k) continue; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
  for (const [, list] of groups) {
    const x0 = list[0], p = (x0.project_id && projects && projects[x0.project_id]) || {};
    out.push("", `Project Name: ${p.name || p.code || x0.project_name || ""}`);
    for (const x of list) out.push(`- ${String(x.label).trim()} = ${Math.max(0, Math.min(100, Number(x.progress) || 0))}%`);
  }
  const other = en.filter((x) => x.ref_type === "other" || !keyOf(x));
  if (other.length) { out.push("", "Other work"); for (const x of other) out.push(`- ${String(x.label).trim()}${Number(x.hours) ? ` (${Number(x.hours)} h)` : ""}`); }
  const note = clean(r.work_done);
  if (note) out.push("", "Notes / problems:", note);
  if (author && author.name) out.push("", `Reported by ${author.name}${author.title ? ", " + author.title : ""}`);
  return out.join("\n");
}
