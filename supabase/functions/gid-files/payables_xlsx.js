// v102 (decided by Jack): the "GID Payables" Google Sheet has ONE TAB PER PROJECT (tab name = exact project code).
// Pure helpers, used by the gid-files Edge Function (Deno) and by tests/test_v102_payables_tabs.mjs (Node).
// XLSX (SheetJS 0.18.5) and fflate are passed in, so this file imports nothing.
//
// readBook(lib, data, codes)   reads every tab of an xlsx export. A row belongs to the project of its tab when the tab
//                              name is a project code; any other tab (Unsorted, Sheet1, ...) keeps its Project code column.
// dashRows(rows)               the rows the dashboard needs (same shape as before + tab).
// buildBook(lib, read, opts)   one tab per project code, every row in the tab of its project, never a row lost.

export const AP_TAB_HEAD = ["Paid to", "Bill no.", "Bill date", "Deadline", "Amount (USD)", "Paid (USD)", "Note"];
export const AP_UNSORTED = "Unsorted";
const UNSORTED_HEAD = ["Paid to", "Project code", "Bill no.", "Bill date", "Deadline", "Amount (USD)", "Paid (USD)", "Note"];
const KEYS = ["party", "project", "no", "date", "due", "amount", "paid", "note"];
const DATE_FMT = "d-mmm-yyyy", MONEY_FMT = "$#,##0.00";
const WIDTHS = { party: 30, project: 18, no: 14, date: 13, due: 13, amount: 15, paid: 15, note: 40 };

const low = (v) => String(v == null ? "" : v).trim().toLowerCase();
const str = (v) => String(v == null ? "" : v).trim();
export const num = (v) => { if (typeof v === "number") return isFinite(v) ? v : 0; const n = Number(String(v || "").replace(/[$,\s]/g, "").replace(/^\((.*)\)$/, "-$1")); return isFinite(n) ? n : 0; };
const isNumText = (v) => /^\(?-?\$?\s*[\d,]*\.?\d+\)?$/.test(String(v).trim());
export function isoDay(v) {
  const t = String(v || "").trim(); if (!t) return "";
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t); if (m) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
  m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/.exec(t); if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return y + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0"); } // day/month/year (Cambodia)
  const d = new Date(t); return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}
const serialToIso = (XLSX, n) => { const p = XLSX.SSF.parse_date_code(n); return p && p.y ? p.y + "-" + String(p.m).padStart(2, "0") + "-" + String(p.d).padStart(2, "0") : ""; };
const isoToSerial = (iso) => { const [y, m, d] = iso.split("-").map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5; };
// Excel / Google tab names: at most 31 characters, none of : \ / ? * [ ]
export const okTabName = (n) => !!n && n.length <= 31 && !/[:\\\/?*\[\]]/.test(n) && !/^'|'$/.test(n);

// header row: the first of the top 10 rows that names at least two known columns, one of them Paid to or Amount
function findHead(aoa) {
  for (let i = 0; i < Math.min(10, aoa.length); i++) {
    const C = mapCols(aoa[i] || []);
    const hits = KEYS.filter((k) => C[k] >= 0).length;
    if (hits >= 2 && (C.party >= 0 || C.amount >= 0)) return { at: i, C };
  }
  return null;
}
function mapCols(row) {
  const head = row.map(low), used = new Set(), C = {};
  const pick = (k, re) => { const i = head.findIndex((h, j) => h && !used.has(j) && re.test(h)); C[k] = i; if (i >= 0) used.add(i); };
  pick("date", /bill date|invoice date|^date/); pick("due", /due|deadline/);
  pick("paid", /^paid( \(|$)|paid \(usd|amount paid/); pick("party", /paid to|supplier|payee|name/);
  pick("project", /project/); pick("no", /bill no|invoice no|bill|invoice|^no\.?$|number/);
  pick("amount", /amount|total/); pick("note", /note|remark/);
  C.extra = head.map((h, j) => (h && !used.has(j) ? j : -1)).filter((j) => j >= 0);
  return C;
}

export function readBook(lib, data, codes) {
  const { XLSX } = lib;
  const codeOf = new Map((codes || []).map((c) => [low(c), str(c)]).filter(([k]) => k));
  const wb = XLSX.read(data, { type: "array", cellDates: false, cellNF: true, cellFormula: false });
  const tabs = [], rows = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "", blankrows: true });
    const H = findHead(aoa), tabCode = codeOf.get(low(name)) || "";
    const tab = { name, project: tabCode, header: !!H, ws, rows: [], extraHead: [] };
    tabs.push(tab);
    if (!H) continue; // a tab without the bill columns is kept as it is
    const C = H.C, hrow = aoa[H.at];
    tab.extraHead = C.extra.map((j) => str(hrow[j]));
    for (let i = H.at + 1; i < aoa.length; i++) {
      const r = aoa[i] || [];
      if (!r.some((v) => str(v) !== "")) continue;
      const raw = (k) => (C[k] >= 0 ? r[C[k]] : "");
      const day = (k) => { const v = raw(k); return typeof v === "number" ? { iso: serialToIso(XLSX, v), raw: v } : { iso: isoDay(v), raw: str(v) }; };
      const cash = (k) => { const v = raw(k); return typeof v === "number" ? { n: v, raw: v } : { n: num(v), raw: str(v) }; };
      const extra = {}; C.extra.forEach((j, x) => { if (str(r[j]) !== "") extra[tab.extraHead[x]] = r[j]; });
      const row = { tab: name, line: i + 1, party: str(raw("party")), col_project: str(raw("project")), no: str(raw("no")),
        d: day("date"), u: day("due"), a: cash("amount"), p: cash("paid"), note: str(raw("note")), extra };
      row.project = tabCode || row.col_project || (C.project < 0 ? str(name) : ""); // a non-project tab with no Project code column keeps its name as the code
      tab.rows.push(row); rows.push(row);
    }
  }
  return { tabs, rows, tabbed: tabs.some((t) => t.project), single: tabs.filter((t) => t.header).length === 1 && tabs.some((t) => t.header && !t.project) };
}

// v102 security review: two modes. "layout" = full rebuild (backup + row check), only Finance / MD / System Admin from the
// confirmed button. "add" = only adds empty project tabs (never rebuilds), for the quiet call after New project and PM / QS.
export function tabsModeError(mode, who) {
  if (mode !== "layout" && mode !== "add") return "Unknown mode.";
  if (!who || !(who.mgr || who.adder)) return "Only Finance, the MD, the System Admin, a PM or QS can add project tabs.";
  if (mode === "layout" && !who.mgr) return "Only Finance, the MD or the System Admin can rebuild the payables sheet.";
  return "";
}

export function dashRows(rows) {
  return rows.map((x) => ({ tab: x.tab, line: x.line, party: x.party, project: x.project, no: x.no, date: x.d.iso, due: x.u.iso, amount: x.a.n, paid: x.p.n, note: x.note.slice(0, 200) }))
    .filter((x) => x.party || x.amount).slice(0, 5000);
}

const sig = (x, project) => [low(project), x.party, x.no, x.d.iso || str(x.d.raw), x.u.iso || str(x.u.raw), x.a.n, str(x.a.raw) && !isNumText(x.a.raw) && typeof x.a.raw !== "number" ? str(x.a.raw) : "", x.p.n, x.note, JSON.stringify(Object.keys(x.extra).sort().map((k) => [k, str(x.extra[k])]))].join("|");

// opts: { codes: [project codes to have a tab for], move: {from: to}, applyMove: bool }
export function buildBook(lib, read, opts) {
  const { XLSX } = lib;
  const want = [], wantSet = new Set(), skipped = [];
  const addTab = (c) => { const k = low(c); if (!k || wantSet.has(k) || k === low(AP_UNSORTED)) return; if (!okTabName(str(c))) { skipped.push(str(c)); return; } wantSet.add(k); want.push(str(c)); };
  read.tabs.filter((t) => t.project).forEach((t) => addTab(t.name)); // existing project tabs first, in their order
  const before = want.length;
  (opts.codes || []).forEach(addTab);
  const added = want.slice(before);
  const move = new Map(Object.entries(opts.move || {}).map(([a, b]) => [low(a), str(b)]));
  const byTab = new Map(want.map((c) => [low(c), []])), unsorted = [];
  let moved = 0;
  for (const x of read.rows) {
    let target = x.project;
    if (opts.applyMove && move.has(low(target)) && wantSet.has(low(move.get(low(target))))) { target = move.get(low(target)); moved++; }
    x._target = target;
    if (byTab.has(low(target))) byTab.get(low(target)).push(x); else unsorted.push(x);
  }
  const wb = XLSX.utils.book_new(), styled = [];
  const cell = (x, k) => {
    if (k === "party") return x.party || null; if (k === "project") return x._target || null; if (k === "no") return x.no || null; if (k === "note") return x.note || null;
    if (k === "date" || k === "due") { const v = k === "date" ? x.d : x.u; return v.iso ? { t: "n", v: isoToSerial(v.iso), z: DATE_FMT } : str(v.raw) || null; }
    const v = k === "amount" ? x.a : x.p; if (typeof v.raw === "number" || (str(v.raw) && isNumText(v.raw))) return { t: "n", v: v.n, z: MONEY_FMT }; return str(v.raw) || null;
  };
  const sheetOf = (head, keys, list) => {
    const extra = []; list.forEach((x) => Object.keys(x.extra).forEach((h) => { if (!extra.includes(h)) extra.push(h); }));
    const aoa = [head.concat(extra)].concat(list.map((x) => keys.map((k) => cell(x, k)).concat(extra.map((h) => (x.extra[h] === undefined ? null : x.extra[h])))));
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = keys.map((k) => ({ wch: WIDTHS[k] })).concat(extra.map(() => ({ wch: 16 })));
    return ws;
  };
  const tabKeys = ["party", "no", "date", "due", "amount", "paid", "note"];
  for (const c of want) { XLSX.utils.book_append_sheet(wb, sheetOf(AP_TAB_HEAD, tabKeys, byTab.get(low(c))), c); styled.push(wb.SheetNames.length); }
  const names = new Set(want.map(low));
  for (const t of read.tabs) if (!t.header && !names.has(low(t.name)) && low(t.name) !== low(AP_UNSORTED) && okTabName(t.name)) { XLSX.utils.book_append_sheet(wb, t.ws, t.name); names.add(low(t.name)); } // kept as it is
  if (unsorted.length) { XLSX.utils.book_append_sheet(wb, sheetOf(UNSORTED_HEAD, KEYS, unsorted), AP_UNSORTED); styled.push(wb.SheetNames.length); }
  // a raw (no bill columns) tab named Unsorted would clash: keep it under another name
  for (const t of read.tabs) if (!t.header && low(t.name) === low(AP_UNSORTED)) { let n = "Unsorted (old)", i = 2; while (names.has(low(n))) n = "Unsorted (old " + i++ + ")"; XLSX.utils.book_append_sheet(wb, t.ws, n); names.add(low(n)); }
  const out = styleBook(lib, XLSX.write(wb, { type: "array", bookType: "xlsx" }), styled);
  // check: read the new file back; every row must be there once, in the tab of its project
  const allCodes = want.slice();
  const back = readBook(lib, out, allCodes);
  const a = read.rows.map((x) => sig(x, x._target)).sort(), b = back.rows.map((x) => sig(x, x.project)).sort();
  if (a.length !== b.length || a.some((s, i) => s !== b[i])) throw new Error("Check failed: the new sheet would not hold the same " + a.length + " rows (it has " + b.length + "). Nothing was changed.");
  return { data: out, tabs: want, added, moved, unsorted: unsorted.length, count: back.rows.length, skipped, names: back.tabs.map((t) => t.name) };
}

// bold header + first row frozen on the tabs we built (SheetJS community edition does not write styles itself)
function styleBook(lib, data, sheetNos) {
  const { fflate } = lib;
  const z = fflate.unzipSync(new Uint8Array(data));
  let st = fflate.strFromU8(z["xl/styles.xml"]);
  const fonts = /<fonts count="(\d+)">/.exec(st), xfs = /<cellXfs count="(\d+)">/.exec(st);
  if (!fonts || !xfs) return data;
  const fontId = Number(fonts[1]), xfId = Number(xfs[1]);
  st = st.replace(/<fonts count="\d+">([\s\S]*?)<\/fonts>/, (_m, inner) => `<fonts count="${fontId + 1}">${inner}<font><b/><sz val="12"/><color theme="1"/><name val="Calibri"/><family val="2"/><scheme val="minor"/></font></fonts>`)
    .replace(/<cellXfs count="\d+">([\s\S]*?)<\/cellXfs>/, (_m, inner) => `<cellXfs count="${xfId + 1}">${inner}<xf numFmtId="0" fontId="${fontId}" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>`);
  z["xl/styles.xml"] = fflate.strToU8(st);
  for (const n of sheetNos) {
    const k = "xl/worksheets/sheet" + n + ".xml"; if (!z[k]) continue;
    let x = fflate.strFromU8(z[k]);
    x = x.replace(/<sheetView workbookViewId="0"\/>/, '<sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView>')
      .replace(/<c r="([A-Z]+)1"( s="\d+")?/g, (_m, col) => `<c r="${col}1" s="${xfId}"`);
    z[k] = fflate.strToU8(x);
  }
  return fflate.zipSync(z, { level: 6 });
}
