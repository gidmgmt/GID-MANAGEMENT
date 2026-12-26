// v144: the daily executive report from start to end (Edge Function gid-daily) with a made-up Supabase, Google Drive and Telegram, and the slides
// with far too much text. Nothing leaves this computer.   node tests/test_v144_daily_run.mjs [file.pdf]
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url"; import { stripTypeScriptTypes, createRequire } from "node:module";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), dir = path.join(root, "supabase/functions/gid-daily"), need = createRequire(import.meta.url); let bad = 0;
const ok = (n, c, i = "") => { console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(i))); if (!c) bad++; };
if (!fs.existsSync(root + "/tests/.libs/node_modules/pdf-lib")) { console.log("SKIPPED: install tests/.libs first (see CLAUDE.md)"); process.exit(0); }
globalThis.window = globalThis; need(root + "/data.js"); need(root + "/tests/.libs/node_modules/regenerator-runtime/runtime.js");
globalThis.__lib = { PDFLib: need(root + "/tests/.libs/node_modules/pdf-lib"), fontkit: need(root + "/tests/.libs/node_modules/@pdf-lib/fontkit"), XLSX: need(root + "/tests/.libs/node_modules/xlsx") };
const HOOK = "h".repeat(64), T = GID.seed(), now = new Date(), day = new Date(+now + 7 * 36e5).toISOString().slice(0, 10), add = (n) => new Date(+now + 7 * 36e5 + n * 864e5).toISOString().slice(0, 10);
// a real small JPEG 40 x 30 from its headers only (sizeOf and pdf-lib read no more than that)
const jpg = (w, h) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);
T.daily_reports.length = 0; const rep = (id, x) => T.daily_reports.push(Object.assign({ id, kind: "Site", project_id: "p1", report_date: day, author_id: "s07", session: "End of day", manpower: 12, work_done: "- Ceiling grid\n- Paint", issues: "No", photos: [], captions: [], submitted_at: new Date(+now - 6e4).toISOString() }, x));
rep("r1", { session: "Morning", photos: ["gd:a1", "gd:a2"], captions: ["Photo taken 07:42", "ក្រុមការងារពេលព្រឹក"] }); rep("r2", { photos: Array.from({ length: 9 }, (_, i) => "gd:b" + i), work_done: "ដំឡើងពិដានជាន់ទី 3 and level 3 lights", plan: "Paint level 3", issues: "Lift is broken" });
rep("r3", { project_id: "", project_name: "Villa Kep", author_id: "s08", photos: ["gd:c1", "https://evil.example/x.jpg", "gd:gone"] }); rep("r4", { kind: "Design", session: null, author_id: "s19", project_id: "", photos: ["gd:d1"], entries: [{ project_id: "p2", title: "Plan" }] });
rep("old", { report_date: add(-9), submitted_at: new Date(+now - 9 * 864e5).toISOString(), photos: ["gd:old"] });
const S = { kept: null, tg: [], notes: [], done: [], sent: new Set(), fail: "", wait: false, calls: [], fetched: [] }, PEOPLE = [{ id: "s01", chat: "91" }, { id: "s02", chat: "92" }, { id: "s31", chat: "" }];
const RPC = { gid_files_get: ({ p_key }) => ({ gdrive_refresh: "R", telegram_bot_token: "T:1", payables_sheet: '{"id":"SHEET"}' })[p_key],
  gid_exec_job: (a) => a.p_hook !== HOOK ? { ok: false } : { ok: true, day, active: T.staff.map((s) => s.id), to: PEOPLE.filter((p) => !S.sent.has(p.id)) },
  gid_exec_claim: (a) => !S.sent.has(a.p_staff) && !!S.sent.add(a.p_staff), gid_exec_done: (a) => { S.done.push(a); }, gid_exec_me: (a) => a.p_token !== "PM" ? { ok: false } : { ok: true, id: "s02", chat: "92", active: [], wait: a.p_send && S.wait } };
const q = (t) => { const f = []; let rg = [0, 999], one = null; const o = { select: () => o, order: () => o, range: (a, b) => { rg = [a, b]; return o; }, gte: (k, v) => { f.push((x) => x[k] >= v); return o; }, eq: (_k, v) => { one = v; return o; }, maybeSingle: async () => ({ data: S.kept && S.kept.id === one ? { data: S.kept.data } : null }),
  insert: async (r) => { S.kept = JSON.parse(JSON.stringify(r)); return {}; }, update: (r) => ({ eq: async () => { S.kept.data = JSON.parse(JSON.stringify(r.data)); return {}; } }), upsert: async (r) => { S.notes.push(r); return {}; }, then: (r) => r({ data: (T[t] || []).filter((x) => f.every((g) => g(x))).slice(rg[0], rg[1] + 1), error: null }) }; return o; };
globalThis.__db = { rpc: async (n, a) => ({ data: RPC[n](a), error: null }), from: q, storage: { from: () => ({ download: async () => ({ data: null }) }) } };
const xl = () => { const X = globalThis.__lib.XLSX, wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([["Paid to", "Bill no.", "Bill date", "Deadline", "Amount (USD)", "Paid (USD)", "Note"], ["Angkor Steel", "AS-1", add(-5), add(3), 1200.5, 200, ""]]), T.projects[0].code); return new Uint8Array(X.write(wb, { type: "array", bookType: "xlsx" })); };
const R = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
globalThis.fetch = async (u, o = {}) => { u = String(u); S.fetched.push(u);
  if (u.includes("oauth2.googleapis.com")) return R({ access_token: "A", expires_in: 3600 });
  if (u.includes("/files/SHEET/export")) return S.fail === "sheet" ? R({}, 500) : new Response(xl());
  if (/drive\/v3\/files\/gone/.test(u)) return R({}, 404);
  if (/drive\/v3\/files\/\w+\?alt=media/.test(u)) return new Response(jpg(...(/\/b[0-4]\?/.test(u) ? [750, 1000] : [1000, 750])));
  if (u.startsWith("https://gidmgmt.github.io/GID-MANAGEMENT/")) return new Response(fs.readFileSync(path.join(root, u.split("GID-MANAGEMENT/")[1])));
  if (u.endsWith("/gid-daily/send")) { S.calls.push(o.headers["x-gid-hook"]); return R({ ok: true }); }
  if (u.includes("api.telegram.org")) { const d = o.body.get("document"); if (S.fail === "tg" && o.body.get("chat_id") === "92") return R({ ok: false, description: "blocked" }, 403); S.tg.push({ chat: o.body.get("chat_id"), cap: o.body.get("caption"), file: typeof d === "string" ? d : new Uint8Array(await d.arrayBuffer()), kb: o.body.get("reply_markup") }); return R({ ok: true, result: { document: { file_id: "F1" } } }); }
  throw new Error("unexpected " + u); };
let H, job; const tsLater = []; globalThis.Deno = { env: { get: (k) => k === "SUPABASE_URL" ? "https://sb.example" : k === "GID_APP_URL" ? undefined : "x" }, serve: (f) => { H = f; } }; globalThis.EdgeRuntime = { waitUntil: (p) => { job = p; tsLater.push(p); } };
let src = stripTypeScriptTypes(fs.readFileSync(dir + "/index.ts", "utf8")).replace(/import \{ createClient \}[^\n]+/, "const createClient = () => globalThis.__db;").replace(/import "npm:regenerator[^\n]+/, "").replace(/import \* as PDFLib[^\n]+/, "const PDFLib = globalThis.__lib.PDFLib;")
  .replace(/import fontkit[^\n]+/, "const fontkit = globalThis.__lib.fontkit;").replace(/import \* as XLSX[^\n]+/, "const XLSX = globalThis.__lib.XLSX;").replace(/"\.\//g, '"' + pathToFileURL(dir).href + "/");
await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
const call = (p, h, body = {}, method = "POST") => H(new Request("https://x/gid-daily" + p, { method, headers: h, body: method === "POST" ? JSON.stringify(body) : undefined })), hk = { "x-gid-hook": HOOK };

ok("no or wrong secret, no or wrong person: refused", (await call("/run", {})).status === 401 && (await call("/send", { "x-gid-hook": "w".repeat(64) })).status === 401 && (await call("/now", {})).status === 403 && (await call("/mine", { "x-gid-session": "site" }, { id: "der-" + day })).status === 403 && (await call("/run", hk, {}, "GET")).status === 404 && !job);
ok("18:30 answers at once", (await call("/run", hk)).status === 200); await job; const D = S.kept.data;
ok("the report is kept and the sending is started", S.kept.id === "der-" + day && D.v === 1 && S.calls.join() === HOOK);
const ph = D.photos.map((g) => g.project + "|" + g.team + "|" + g.photos.length).join(" ; "); ok("ALL photos of today's reports, project by project, design last, old reports not", ph === "Riverside Office Fit-out|Site|11 ; Villa Kep|Site|3 ; Hotel MEP Upgrade|Design|1", ph);
ok("a caption stays, 'Photo taken' does not", D.photos[0].photos[0].cap === "" && D.photos[0].photos[1].cap === "ក្រុមការងារពេលព្រឹក");
ok("the payables sheet is counted", D.money.sheet && D.budget[0].spent >= 1200.5 && D.upcoming.some((x) => x.party === "Angkor Steel" && x.amount === 1000.5), D.budget[0]);
ok("site problem shown, 'No' is not a problem", D.problems.some((x) => x.what === "Lift is broken") && !D.problems.some((x) => x.what === "No"));
await call("/send", hk); await job; ok("the PDF goes to the people with Telegram, uploaded once", S.tg.length === 2 && S.tg[0].file.length > 20000 && S.tg[1].file === "F1" && Buffer.from(S.tg[0].file.slice(0, 5)).toString() === "%PDF-", S.done);
ok("caption fits Telegram, button opens the report", S.tg[0].cap.length <= 1024 && S.tg[0].kb.includes("#open=exec_reports:der-" + day));
ok("alert in the app: quiet with the PDF, normal without", S.notes.map((n) => n.to_id + n.silent).join() === "s01true,s02true,s31false", S.notes);
ok("an address that is not ours is never opened", !S.fetched.some((u) => u.includes("evil")));
ok("the photo shapes are kept for the screen", S.kept.data.photos[0].photos[2].s.join() === "750,1000");
if (process.argv[2]) fs.writeFileSync(process.argv[2], S.tg[0].file);
await call("/send", hk); await job; ok("a second call sends nothing", S.tg.length === 2);
S.sent.clear(); S.fail = "tg"; S.notes = []; S.done = []; await call("/send", hk); await job; ok("Telegram refuses one person: that one gets a normal alert", S.notes.find((n) => n.to_id === "s02").silent === false && S.done.find((d) => d.p_staff === "s02").p_ok === false && S.done.find((d) => d.p_staff === "s01").p_ok);
S.fail = "sheet"; const nowR = await (await call("/now", { "x-gid-session": "PM" })).json(); ok("today so far; no sheet: still a report", nowR.ok && nowR.report.day === day && nowR.report.money.sheet === false); S.fail = "";
S.tg = []; await call("/mine", { "x-gid-session": "PM" }, { id: "der-" + day }); await job; ok("Send to my Telegram: own chat only", S.tg.length === 1 && S.tg[0].chat === "92"); S.wait = true;
ok("twice in 2 minutes: told so; unknown day: not found", (await call("/mine", { "x-gid-session": "PM" }, { id: "der-" + day })).status === 429 && (await call("/mine", { "x-gid-session": "PM" }, { id: "der-2020-01-01" })).status === 404 && (await call("/mine", { "x-gid-session": "PM" }, { id: "x" })).status === 404);

// ---- slides: too much of everything, and nothing at all ----
const SL = GID_DAILY_SLIDES, b = (f) => new Uint8Array(fs.readFileSync(path.join(root, "fonts", f))), fk = globalThis.__lib.fontkit;
const kit = SL.textKit({ PDFLib: globalThis.__lib.PDFLib, fontkit: fk.default || fk, fonts: { k400: b("krasar-400.ttf"), j400: b("plus-jakarta-sans-400.woff"), j600: b("plus-jakarta-sans-600.woff"), j700: b("plus-jakarta-sans-700.woff"), j800: b("plus-jakarta-sans-800.woff") } });
const outside = (slides) => slides.flatMap((s, i) => s.ops.filter((o) => o.t === "text" && (o.x < 55 || o.x + kit.measure(o.s, o.z, o.w) > 1226 || o.y > 690 || o.y < 40) || o.t === "box" && (o.y + o.h > 672 || o.x + o.w > 1226)).map((o) => [i + 1, s.title, o.s || o.y + o.h]));
const long = JSON.parse(JSON.stringify(D)), big = (o) => { for (const k in o) if (typeof o[k] === "string" && !/^(day|prevDay|nextDay|made|from|due|to|need|quote|end|kind|role|now|ref|team|dir|date|at)$/.test(k)) o[k] = (o[k] + " ការងារដំឡើងប្រព័ន្ធភ្លើង very long name of a thing ").repeat(6); else if (typeof o[k] === "number" && !/level|days|v|plan|done|late|s$/.test(k)) o[k] *= 1; else if (o[k] && typeof o[k] === "object") big(o[k]); }; big(long);
for (const k of ["waiting", "projects", "budget", "claims", "upcoming", "problems", "team", "next", "low", "orders", "leave", "missing", "drawings", "business"]) while (long[k].length && long[k].length < 40) long[k].push(...long[k]); long.waiting.length = 40;
const sl = SL.build(long, kit.measure); ok("40 of everything with very long names: nothing leaves the page", !outside(sl).length, outside(sl).slice(0, 5));
ok("today's report: nothing leaves the page", !outside(SL.build(D, kit.measure)).length, outside(SL.build(D, kit.measure)).slice(0, 5));
const empty = GID_DAILY_FACTS({ staff: T.staff }, { now: now.toISOString() }), e = SL.build(empty, kit.measure); ok("an empty day still gives a report", e.length >= 3 && !outside(e).length && /NaN|undefined|null/.test(e.flatMap((s) => s.ops.map((o) => o.s || "")).join("\n")) === false, e.map((s) => s.title));
ok("no undefined or NaN on any slide", !/NaN|undefined|\bnull\b/.test(SL.build(D, kit.measure).flatMap((s) => s.ops.map((o) => o.s || "")).join("\n")));
ok("text is safe on the screen", !SL.svg(SL.build(Object.assign({}, D, { short: ["<img src=x onerror=alert(1)>"] }), kit.measure)[1]).includes("<img"));
// Monday's report starts on Saturday 18:30; the evening of a report day goes to the next report
const f2 = (iso) => GID_DAILY_FACTS(T, { now: iso }); ok("Monday covers Saturday evening and Sunday; next day after Saturday is Monday", f2("2027-02-22T11:30:00Z").from === "2027-02-20T11:30:00.000Z" && f2("2027-02-20T11:30:00Z").nextDay === "2027-02-22");
console.log(bad ? `\n${bad} FAILED` : "\nALL PASS"); process.exit(bad ? 1 : 0);
