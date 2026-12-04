// v34: the gid-files helper sends a site report to the reporter's own Telegram. Runs the real index.ts (compiled with
// esbuild) with stand-ins for the database, Google Drive and Telegram; nothing leaves this machine.
//   node tests/test_v34_report_telegram.mjs
import { execSync } from "child_process"; import fs from "fs";
const out = "/tmp/gid-files-test.mjs";
execSync(`npx --yes esbuild@0.24.0 supabase/functions/gid-files/index.ts --bundle --format=esm --platform=neutral --outfile=${out} --log-level=error --external:npm:@supabase/supabase-js@2`);
let src = fs.readFileSync(out, "utf8").replace(/import \{ createClient \} from "npm:@supabase\/supabase-js@2";/, "const createClient = globalThis.__createClient;");
fs.writeFileSync(out, src);
let fails = 0; const check = (ok, name) => { console.log((ok ? "PASS " : "FAIL ") + name); if (!ok) fails++; };
const REPORT = { id: "r1", author_id: "s13", project_id: "p1", session: "End of day", report_date: "2026-12-03", manpower: 14, trades: [{ trade: "Internal ", workers: 4 }, { trade: "ELV", workers: 10 }],
  work_done: "I. Work Descriptions\n 1. ID Work\n   - skim coat", plan: "II. Tomorrow's Plan\n  - install wall tile", issues: "", photos: Array.from({ length: 12 }, (_, i) => "gd:FILE" + i), captions: ["Photo taken 17:17", "GF corridor"] };
const DB = { daily_reports: [REPORT], staff: [{ id: "s13", name: "Yim Chamroen", title: "Site Engineer", telegram_chat_id: "555" }, { id: "s14", name: "Other", telegram_chat_id: "" }, { id: "s01", name: "Boss MD", title: "Managing Director", telegram_chat_id: "777" }],
  projects: [{ id: "p1", code: "GID-ORCHID-001", name: "ORCHID (OSS-ER, PR)", start_date: "2026-10-26", end_date: "2026-12-25" }], audit_log: [], app_settings: [] };
const SETTINGS = { telegram_bot_token: "TEST-TOKEN", gdrive_refresh: "R" };
globalThis.__createClient = () => ({
  rpc: async (n, a) => n === "gid_files_check" ? { data: { staff: a.p_token, admin: false } } : n === "gid_files_get" ? { data: SETTINGS[a.p_key] || "" } : { data: null },
  from: (t) => { let rows = (DB[t] || []).slice(); const q = { select: () => q, eq: (k, v) => { rows = rows.filter((x) => x[k] === v); return q; }, maybeSingle: async () => ({ data: rows[0] || null }),
    insert: async (row) => { (DB[t] = DB[t] || []).push(row); return {}; }, update: () => q }; return q; } });
globalThis.Deno = { env: { get: (k) => ({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "srk", GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "gs" })[k] }, serve: (h) => { globalThis.__handler = h; } };
const TG = [];
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.startsWith("https://oauth2.googleapis.com/token")) return new Response(JSON.stringify({ access_token: "A", expires_in: 3600 }), { status: 200 });
  if (url.startsWith("https://www.googleapis.com/drive/v3/files/")) return new Response(new Uint8Array([255, 216, 255, 1]), { status: 200, headers: { "content-type": "image/jpeg" } });
  if (url.startsWith("https://api.telegram.org/")) {
    const method = url.split("/").pop(); let body = init.body, media = null, files = 0, chat;
    if (body instanceof FormData) { chat = body.get("chat_id"); media = body.get("media") ? JSON.parse(body.get("media")) : null; for (const [k, v] of body.entries()) if (typeof v !== "string") files++; }
    else { body = JSON.parse(body); chat = body.chat_id; }
    TG.push({ method, chat, text: body.text, media, files, token: url.split("/")[3] });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }
  throw new Error("unexpected fetch " + url);
};
await import(out);
const call = (staff, body) => globalThis.__handler(new Request("https://x.supabase.co/functions/v1/gid-files/report-telegram", { method: "POST", headers: { "x-gid-session": staff, "content-type": "application/json" }, body: JSON.stringify(body) }));
let r = await call("s13", { id: "r1" }); let j = await r.json();
check(r.status === 200 && j.ok && j.photos === 12, "the reporter gets his report: 12 photos");
const msg = TG.find((x) => x.method === "sendMessage");
check(msg && msg.chat === "555", "sent to his own chat only");
check(msg && msg.text.startsWith("Project: ORCHID (OSS-ER, PR)\nSubject: Daily Report (End of day)\nReminding date: 39d/61d\nDate: 03/12/2026"), "message starts like the client-group report");
check(msg && /- Internal: 04 pax\n- ELV: 10 pax/.test(msg.text) && msg.text.includes("*Total: 14 pax"), "manpower list and total");
check(msg && msg.text.includes("I. Work Descriptions") && !msg.text.includes("I. Work Descriptions\nI. Work"), "his own heading kept, not repeated");
check(msg && msg.text.includes("III. Site issues\n  N/A"), "empty site issues shown as N/A");
const albums = TG.filter((x) => x.method === "sendMediaGroup");
check(albums.length === 2 && albums[0].files === 10 && albums[1].files === 2, "photos in albums of 10 + 2 (Telegram limit)");
check(albums[0] && albums[0].media[0].caption.startsWith("Photos · Daily Report (End of day) · 03/12/2026") && !albums[0].media[0].caption.includes("Photo taken"), "album caption names the report; automatic 'Photo taken' captions left out");
check(albums[0] && albums[0].media[1].caption === "GF corridor", "a caption the reporter typed is kept");
check(TG.every((x) => x.token === "botTEST-TOKEN"), "bot key used on the server only");
check(DB.audit_log.some((a) => a.action === "Report sent to Telegram"), "recorded in the activity log");
TG.length = 0; r = await call("s01", { id: "r1" }); j = await r.json();
check(r.status === 200 && TG.length > 0 && TG.every((x) => x.chat === "777"), "v37: someone else (MD) gets it in HIS OWN chat only, never the author's");
check(TG.some((x) => /Reported by Yim Chamroen, Site Engineer/.test(x.text || "")), "v37: the text still names the person who sent the report");
TG.length = 0; r = await call("s14", { id: "r1" }); j = await r.json();
check(r.status === 409 && TG.length === 0, "v37: someone without Telegram linked: nothing sent");
REPORT.author_id = "s14"; TG.length = 0; r = await call("s14", { id: "r1" }); j = await r.json();
check(r.status === 409 && /Link your Telegram/.test(j.message) && TG.length === 0, "no Telegram linked: clear message, nothing sent");
console.log("\n" + (fails ? fails + " failing" : "all passed")); process.exit(fails ? 1 : 0);
