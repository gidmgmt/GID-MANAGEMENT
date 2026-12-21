// v102: one tab per project in the GID Payables sheet. Pure logic test (no Google, no browser).
// Run: node tests/test_v102_payables_tabs.mjs   (needs xlsx@0.18.5 and fflate in tests/.libs or GID_TEST_LIBS)
import { createRequire } from "module";
import path from "path";
import { fileURLToPath } from "url";
import { readBook, buildBook, dashRows, tabsModeError } from "../supabase/functions/gid-files/payables_xlsx.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const libs = process.env.GID_TEST_LIBS || path.join(here, ".libs", "node_modules");
const req = createRequire(path.join(libs, "x.js"));
const XLSX = req(path.join(libs, "xlsx")), fflate = req(path.join(libs, "fflate"));
const lib = { XLSX, fflate };
let fails = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };

const CODES = ["GID-ORCHID-001", "GID-DIMSUM-001", "GID-GPP-001", "GID-NEW-001"];
const MOVE = { "GID-ORCHID-002": "GID-ORCHID-001", "GID-ORCHID-003": "GID-ORCHID-001", "GID-ORCHID-004": "GID-ORCHID-001", "GID-ORCHID-005": "GID-ORCHID-001" };
// old layout: one tab, Project code in column B, 25 rows (rows 22-25 have the wrong ORCHID-002..005 codes)
const head = ["Paid to", "Project code", "Bill no.", "Bill date", "Due date", "Amount (USD)", "Paid (USD)", "Note"];
const rows = [];
for (let i = 1; i <= 25; i++) {
  const proj = i === 1 ? "GID-DIMSUM-001" : i >= 22 ? "GID-ORCHID-00" + (i - 20) : i % 3 === 0 ? "GID-GPP-001" : i === 7 ? "OLD-999" : "GID-ORCHID-001";
  rows.push(["Supplier " + i, proj, "B-" + i, { t: "n", v: 46000 + i, z: "d-mmm-yyyy" }, i === 5 ? "pending" : "15/01/2026", i === 1 ? 500 : 100 * i + 0.25, i === 1 ? 500 : i % 2 ? 50 : 0, i === 4 ? "note 4" : ""]);
}
const ws = XLSX.utils.aoa_to_sheet([head, ...rows]);
const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
const extra = XLSX.utils.aoa_to_sheet([["Finance notes"], ["keep me"]]); XLSX.utils.book_append_sheet(wb, extra, "Notes");
const old = XLSX.write(wb, { type: "array", bookType: "xlsx" });

const r0 = readBook(lib, old, CODES);
ok(r0.rows.length === 25 && !r0.tabbed && r0.single, "old layout read: 25 rows, single tab, not tabbed");
ok(r0.rows[0].project === "GID-DIMSUM-001" && r0.rows[0].d.iso === "2025-12-10", "old layout: project from column, date from serial (" + r0.rows[0].d.iso + ")");

const b1 = buildBook(lib, r0, { codes: CODES, move: MOVE, applyMove: true });
ok(b1.count === 25 && b1.moved === 4, "build: 25 rows kept, 4 moved (" + b1.count + ", " + b1.moved + ")");
ok(JSON.stringify(b1.names) === JSON.stringify(["GID-ORCHID-001", "GID-DIMSUM-001", "GID-GPP-001", "GID-NEW-001", "Notes", "Unsorted"]), "tabs: " + b1.names.join(", "));
const r1 = readBook(lib, b1.data, CODES);
const inTab = (t) => r1.rows.filter((x) => x.tab === t);
ok(inTab("GID-DIMSUM-001").length === 1 && inTab("GID-DIMSUM-001")[0].a.n === 500, "DIMSUM tab has 1 row of 500");
ok(inTab("GID-ORCHID-001").length === 25 - 1 - 7 - 1 && inTab("GID-ORCHID-001").some((x) => x.party === "Supplier 22"), "ORCHID-001 tab has its rows + rows 22-25 (" + inTab("GID-ORCHID-001").length + ")");
ok(inTab("GID-NEW-001").length === 0, "new project tab is empty");
ok(inTab("Unsorted").length === 1 && inTab("Unsorted")[0].project === "OLD-999", "unknown code row kept in Unsorted with its code");
ok(r1.rows.every((x) => x.tab === "Unsorted" || x.project === x.tab), "row project = its tab");
const s5 = r1.rows.find((x) => x.party === "Supplier 5"); ok(s5 && s5.u.raw === "pending" && s5.u.iso === "", "text in a date cell kept as text");
const s4 = r1.rows.find((x) => x.party === "Supplier 4"); ok(s4 && s4.note === "note 4" && s4.a.n === 400.25 && s4.u.iso === "2026-01-15", "note, cents and typed date kept");
const sum = (l, f) => l.reduce((a, x) => a + f(x), 0);
ok(Math.abs(sum(r0.rows, (x) => x.a.n) - sum(r1.rows, (x) => x.a.n)) < 1e-9 && Math.abs(sum(r0.rows, (x) => x.p.n) - sum(r1.rows, (x) => x.p.n)) < 1e-9, "amount and paid totals the same");
const z = fflate.unzipSync(b1.data), sh1 = fflate.strFromU8(z["xl/worksheets/sheet1.xml"]);
ok(/state="frozen"/.test(sh1) && /<c r="A1" s="\d+"/.test(sh1) && /<b\/>/.test(fflate.strFromU8(z["xl/styles.xml"])), "header bold and frozen");
const r1b = readBook(lib, b1.data, CODES); ok(r1b.tabs.find((t) => t.name === "Notes").header === false, "Notes tab kept as it is");

// second run: a new project → only its tab is added, nothing else moves
const b2 = buildBook(lib, r1, { codes: CODES.concat(["GID-VILLA-002"]), move: MOVE, applyMove: false });
ok(b2.count === 25 && JSON.stringify(b2.added) === '["GID-VILLA-002"]' && b2.moved === 0, "add missing tab: 25 rows, VILLA tab added");
ok(b2.names.indexOf("GID-VILLA-002") === 4, "existing tabs keep order, new tab after them: " + b2.names.join(", "));
const d2 = dashRows(readBook(lib, b2.data, CODES.concat(["GID-VILLA-002"])).rows);
ok(d2.length === 25 && d2.filter((x) => x.project === "GID-DIMSUM-001").length === 1 && d2.every((x) => x.tab), "dashboard rows: 25, DIMSUM 1, all with tab");
const b3 = buildBook(lib, r1, { codes: CODES, applyMove: false }); ok(b3.added.length === 0, "nothing missing → nothing added");
// bad tab name skipped, row goes Unsorted with its code
const b4 = buildBook(lib, r0, { codes: ["GID/BAD:1", "GID-ORCHID-001"], applyMove: false }); ok(b4.skipped.includes("GID/BAD:1") && b4.count === 25, "invalid tab name skipped, no rows lost");

// security review: modes
ok(!!tabsModeError("layout", { mgr: false, adder: true }), "layout refused for a PM / QS (add-only caller)");
ok(tabsModeError("add", { mgr: false, adder: true }) === "", "add allowed for a PM / QS");
ok(tabsModeError("layout", { mgr: true, adder: true }) === "", "layout allowed for Finance / MD / System Admin");
ok(!!tabsModeError("add", { mgr: false, adder: false }) && !!tabsModeError("", { mgr: true, adder: true }) && !!tabsModeError("rebuild", { mgr: true }), "no rights or unknown mode refused");
// a removed project's tab (its code no longer live) keeps its rows under its own name
const r5 = readBook(lib, b1.data, CODES.filter((c) => c !== "GID-GPP-001"));
ok(r5.rows.filter((x) => x.tab === "GID-GPP-001").every((x) => x.project === "GID-GPP-001") && r5.rows.length === 25, "removed project tab: rows keep its code");
const b5 = buildBook(lib, r5, { codes: CODES.filter((c) => c !== "GID-GPP-001"), applyMove: false });
const r6 = readBook(lib, b5.data, CODES); ok(b5.count === 25 && r6.rows.filter((x) => x.project === "GID-GPP-001").length === 7, "rebuild without it: 7 rows kept in Unsorted with their code");

console.log(fails ? fails + " failed" : "all passed");
process.exit(fails ? 1 : 0);
