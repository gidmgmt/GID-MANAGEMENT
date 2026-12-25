// v138: the Edge Function gid-backup from start to end with a made-up Supabase, Google Drive and Telegram. Nothing leaves this computer.
//   node tests/test_v138_backup_run.mjs
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url"; import { stripTypeScriptTypes } from "node:module";
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../supabase/functions/gid-backup"); let bad = 0;
const ok = (n, c, i = "") => { console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(i))); if (!c) bad++; };
await import(pathToFileURL(dir + "/pack.js")); const P = globalThis.GID_PACK, key = await P.makeKey(), HOOK = "h".repeat(64), ID = "11111111-2222-3333-4444-555555555555";
const S = { drive: [], trashed: [], tg: [], done: [], fail: "", job: {} }, big = Array.from({ length: 2300 }, (_, i) => ({ id: String(i).padStart(5, "0"), n: i }));
const RPC = {
  gid_files_get: ({ p_key }) => ({ gdrive_refresh: "R", telegram_bot_token: "T:1" })[p_key],
  gid_backup_job: (a) => a.p_hook !== HOOK ? { ok: false, error: "hook" } : { ok: true, key: key.public, key_id: key.id, day: "2027-02-20", time: "0200", files: true, telegram: "933", tables: [["public", "audit_log"], ["private", "accounts"]], ...S.job },
  gid_backup_rows: (a) => { const all = a.p_table === "audit_log" ? big : [{ id: "a", pass_hash: "$2a$x" }], r = all.filter((x) => a.p_after == null || x.id > a.p_after).slice(0, a.p_n); return { rows: JSON.stringify(r), n: r.length, last: r.length ? r.at(-1).id : null }; },
  gid_backup_done: (a) => { S.done.push(a); return { ok: true }; } };
globalThis.__db = { rpc: async (n, a) => ({ data: RPC[n](a), error: null }), storage: { from: () => ({
  list: async (d) => ({ data: d === "" ? [{ name: "2026", id: null }] : [{ name: "p.jpg", id: "1" }], error: null }), download: async () => ({ data: new Blob([new Uint8Array([1, 2, 250])], { type: "image/jpeg" }), error: null }) }) } };
const R = (o, h = {}, status = 200) => new Response(JSON.stringify(o), { status, headers: h });
globalThis.fetch = async (u, o = {}) => { u = String(u); const m = o.method || "GET";
  if (u.includes("oauth2.googleapis.com/token")) return S.fail === "google" ? R({ error: "invalid_grant" }, {}, 400) : R({ access_token: "A" });
  if (u.includes("api.telegram.org")) { if (S.fail === "tg") return R({ ok: false }, {}, 500); S.tg.push({ chat: o.body.get("chat_id"), doc: new Uint8Array(await o.body.get("document").arrayBuffer()) }); return R({ ok: true }); }
  if (u.includes("/upload/drive")) { S.meta = JSON.parse(o.body); return R({}, { location: "https://up.example/1" }); }
  if (u === "https://up.example/1") { S.drive.push({ name: S.meta.name, body: new Uint8Array(o.body) }); return R({ id: "F", size: String(S.fail === "short" ? 1 : o.body.length) }); }
  if (m === "PATCH") { S.trashed.push(u.split("/").pop()); return R({}); }
  if (u.includes("in+parents+and+trashed") && u.includes("pageSize=500")) return R({ files: ["GID-backup-2027-01-01-0200.gidbak", "GID-backup-2027-01-02-0200.gidbak", "GID-backup-2027-02-19-0200.gidbak", "Contract.pdf"].map((name) => ({ id: name, name })) });
  if (u.includes("/drive/v3/files?")) return R({ files: [{ id: "DIR" }] });
  throw new Error("unexpected " + u); };
let H, job; globalThis.Deno = { env: { get: () => "x" }, serve: (f) => { H = f; } }; globalThis.EdgeRuntime = { waitUntil: (p) => { job = p; } };
const src = stripTypeScriptTypes(fs.readFileSync(dir + "/index.ts", "utf8")).replace(/import \{ createClient \}[^\n]+/, "const createClient = () => globalThis.__db;").replace(/"\.\//g, '"' + pathToFileURL(dir).href + "/");
await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
const call = (hook = HOOK, id = ID, p = "/gid-backup/run", method = "POST") => H(new Request("https://x" + p, { method, headers: { "x-gid-hook": hook }, body: method === "POST" ? JSON.stringify({ id }) : undefined }));

ok("no or wrong secret: refused", (await call("")).status === 404 && (await call("w".repeat(64))).status === 401 && !job && !S.drive.length);
ok("a bad id, another address: refused", (await call(HOOK, "x")).status === 400 && (await call(HOOK, ID, "/gid-backup/")).status === 404 && (await call(HOOK, ID, "/gid-backup/run", "GET")).status === 404);
ok("answers at once", (await call()).status === 200); await job;
ok("on Google Drive and in Telegram, the same file", S.drive.length === 2 && S.drive[0].name === "GID-backup-2027-02-20-0200.gidbak" && S.tg[0].chat === "933" && Buffer.compare(S.tg[0].doc, S.drive[0].body) === 0);
const d = await P.open(S.drive[0].body, P.readKeyFile(P.keyFile(key, "x")));
ok("all pages are in it", d.tables["public.audit_log"].n === 2300 && d.tables["public.audit_log"].pages.flatMap((x) => JSON.parse(x)).length === 2300 && d.tables["private.accounts"].n === 1);
const f = (await P.open(S.drive[1].body, key)).files; ok("the old photos in their own file", !d.files && S.drive[1].name === "GID-photos-2027-02-20.gidbak" && f.length === 1 && f[0].path === "2026/p.jpg" && atob(f[0].data).charCodeAt(2) === 250, f);
ok("the result is saved", S.done[0].p_ok && S.done[0].p_info.rows === 2301 && S.done[0].p_info.telegram && S.done[1].p_info.photos === 1, S.done[0]);
ok("only our own old copy goes to the bin", S.trashed.join() === "GID-backup-2027-01-02-0200.gidbak", S.trashed);
S.job = { files: false, telegram: null }; await call(); await job; ok("a normal night: Drive only, no photos", S.drive.length === 3 && S.tg.length === 1 && S.done.length === 3);
S.job = { files: false }; S.done = [{}, {}]; S.fail = "tg"; await call(); await job; ok("Telegram down: still a good copy, with a note", S.done[2].p_ok && !S.done[2].p_info.telegram && /Google Drive/.test(S.done[2].p_info.note));
S.trashed = []; S.fail = "short"; await call(); await job; ok("a broken upload counts as failed, nothing is removed", !S.done[3].p_ok && !S.trashed.length, S.done[3]);
S.fail = "google"; await call(); await job; ok("Google sign-in lost: failed, but Telegram got it", !S.done[4].p_ok && S.done[4].p_info.telegram && /sign-in/.test(S.done[4].p_info.note), S.done[4]);
console.log(bad ? `\n${bad} FAILED` : "\nALL PASS"); process.exit(bad ? 1 : 0);
