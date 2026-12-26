// GID Management System · v144: the parts of the daily executive report (asked by Jack: choose in Settings what each file shows).
//   GID_DAILY_PARTS.list                → [key, name, group]
//   GID_DAILY_PARTS.on(cfg, key, kind)  → is the part ticked for "d" (full document) or "p" (presentation); "any" = in one of the two
//   GID_DAILY_PARTS.pick(report, cfg, kind) → the report without the parts that are off (the report itself is not changed)
//   GID_DAILY_PARTS.files(cfg)          → which files are sent, in this order: ["d", "p"], ["d"] or ["p"]
// cfg = the value of app_settings "daily_report": { parts: { money: { d: true, p: false }, … }, send: "both" | "d" | "p" }. Nothing saved = everything on.
(function () {
  const list = [
    ["short", "Today at a glance", "Summary"], ["waiting", "Waiting for a decision", "Summary"], ["problems", "Problems to watch", "Summary"], ["next", "Plan for the next working day", "Summary"],
    ["projects", "Progress and work today", "Projects"], ["reports", "Every site and design report in full", "Projects"], ["photos", "All photos of the reports", "Projects"], ["quality", "Quality and safety", "Projects"],
    ["money", "Money and requests", "Money"], ["budget", "Budget by project", "Money"], ["claims", "Claims to clients", "Money"], ["upcoming", "Invoices in the next 14 days", "Money"],
    ["stock", "Stock movement and low stock", "Materials"], ["orders", "Orders and deliveries", "Materials"],
    ["leave", "Leave", "People and design"], ["missing", "Reports not complete", "People and design"], ["tasks", "Late tasks", "People and design"], ["team", "Design team today", "People and design"], ["drawings", "Drawings", "People and design"],
    ["business", "Site visits and quotations", "New business"]];
  const DOC_ONLY = ["reports"]; // too long for a slide
  const on = (cfg, key, kind) => { if (kind === "any") return on(cfg, key, "d") || on(cfg, key, "p"); if (kind === "p" && DOC_ONLY.includes(key)) return false; const x = ((cfg && cfg.parts) || {})[key]; return !(x && x[kind] === false); };
  function pick(D, cfg, kind) {
    const R = Object.assign({}, D), off = (R.off = Object.assign({}, D.off));
    list.forEach(([k]) => { if (!on(cfg, k, kind)) off[k] = 1; });
    Object.keys(off).forEach((k) => { if (k === "money" || k === "quality") R[k] = null; else if (k === "tasks") R.tasks = { open: 0, late: 0, rows: [] }; else R[k] = []; if (k === "stock") R.low = []; });
    // a figure of a money part that is off leaves the summary, the problems and the plan too
    ["short", "problems", "next"].forEach((k) => { R[k] = R[k].filter((x) => !(x.of && off[x.of])); });
    return R;
  }
  const files = (cfg) => { const s = cfg && cfg.send; return s === "d" || s === "p" ? [s] : ["d", "p"]; };
  globalThis.GID_DAILY_PARTS = { list, on, pick, files, DOC_ONLY };
})();
