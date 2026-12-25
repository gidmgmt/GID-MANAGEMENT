// GID Management System · v138: the nightly locked copy of the database. Runs as the Supabase Edge Function "gid-backup".
// Deploy with the JWT check OFF: only the database calls it, with the header x-gid-hook (private.settings backup_hook_secret).
// No new secrets: it uses the Google Drive sign-in of gid-files (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET, gdrive_refresh).
//
//   POST /run { id: private.backup_log id } → answers at once, then: reads every table page by page, locks the copy (pack.js),
//   puts it in Google Drive "GID Management/Backup", on Sundays also in the System Admin's Telegram, and removes its own old copies:
//   it keeps the last 30 days and the first copy of every month.

import { createClient } from "npm:@supabase/supabase-js@2";
import "./pack.js";
import { tooOld, NAME_RX } from "./keep.js";

const PACK = (globalThis as any).GID_PACK;
const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const API = "https://www.googleapis.com/drive/v3", UP = "https://www.googleapis.com/upload/drive/v3", FOLDER = "application/vnd.google-apps.folder";
const PAGE = 1000, TG_MAX = 49 * 1024 * 1024;

async function rpc(name: string, args: Record<string, unknown>) { const { data, error } = await db.rpc(name, args); if (error) throw new Error(name + ": " + error.message); return data as any; }
const setting = async (key: string) => String((await rpc("gid_files_get", { p_key: key })) || "");

async function driveToken() {
  const refresh = await setting("gdrive_refresh"); if (!refresh) throw new Error("Google Drive is not connected.");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: Deno.env.get("GOOGLE_CLIENT_ID") ?? "", client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET") ?? "", grant_type: "refresh_token", refresh_token: refresh }) });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.access_token) throw new Error("Google Drive sign-in failed: " + (j.error || r.status));
  return j.access_token as string;
}
async function folder(tok: string) {
  let parent = "root";
  for (const name of ["GID Management", "Backup"]) {
    const q = `name = '${name}' and mimeType = '${FOLDER}' and '${parent}' in parents and trashed = false`;
    const r = await fetch(API + "/files?" + new URLSearchParams({ q, fields: "files(id)", pageSize: "1" }), { headers: { authorization: "Bearer " + tok } }), j = await r.json();
    if (!r.ok) throw new Error("Google Drive folder: " + r.status);
    let id = j.files && j.files[0] && j.files[0].id;
    if (!id) {
      const c = await fetch(API + "/files?fields=id", { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }) });
      id = (await c.json()).id; if (!c.ok || !id) throw new Error("Google Drive folder: " + c.status);
    }
    parent = id;
  }
  return parent;
}
async function toDrive(tok: string, dir: string, name: string, body: Uint8Array) {
  const s = await fetch(UP + "/files?uploadType=resumable&fields=id,size,md5Checksum", { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json; charset=UTF-8",
    "x-upload-content-type": "application/octet-stream", "x-upload-content-length": String(body.length) }, body: JSON.stringify({ name, parents: [dir] }) });
  const loc = s.headers.get("location"); if (!s.ok || !loc) throw new Error("Google Drive upload: " + s.status);
  const r = await fetch(loc, { method: "PUT", body }), j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id || Number(j.size) !== body.length) throw new Error("Google Drive upload: " + r.status);
}
async function tidy(tok: string, dir: string, today: string) {
  const r = await fetch(API + "/files?" + new URLSearchParams({ q: `'${dir}' in parents and trashed = false`, fields: "files(id,name)", pageSize: "500" }), { headers: { authorization: "Bearer " + tok } });
  if (!r.ok) return;
  const files = ((await r.json()).files || []).filter((f: any) => NAME_RX.test(f.name));   // only files with our own name
  const old = new Set(tooOld(files.map((f: any) => f.name), today));
  for (const f of files) if (old.has(f.name)) await fetch(API + "/files/" + f.id, { method: "PATCH", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify({ trashed: true }) });
}
async function toTelegram(chat: string, name: string, body: Uint8Array, day: string) {
  const key = await setting("telegram_bot_token"); if (!key || body.length > TG_MAX) return false;
  const f = new FormData(); f.set("chat_id", chat); f.set("disable_notification", "true"); f.set("document", new Blob([body]), name);
  f.set("caption", "GID backup " + day + " (locked). Keep this message. Only the recovery key file opens it.");
  const r = await fetch("https://api.telegram.org/bot" + key.trim() + "/sendDocument", { method: "POST", body: f }); return r.ok;
}
async function oldFiles() {
  const out: any[] = [];
  const walk = async (dir: string) => {
    for (let at = 0; ; at += 100) {
      const { data, error } = await db.storage.from("gid-demo-files").list(dir, { limit: 100, offset: at }); if (error) throw error;
      for (const x of data || []) {
        const p = dir ? dir + "/" + x.name : x.name;
        if (!x.id) { await walk(p); continue; }
        const d = await db.storage.from("gid-demo-files").download(p); if (d.error) throw d.error;
        const a = new Uint8Array(await d.data.arrayBuffer()); let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192));
        out.push({ path: p, type: d.data.type, data: btoa(s) });
      }
      if ((data || []).length < 100) return;
    }
  };
  await walk(""); return out;
}

// Once a month, after the copy is safe: the old photos in Supabase storage, as their own locked file. A problem here is only noted.
async function photos(hook: string, id: string, job: any, tok: string, dir: string) {
  const say = (o: unknown) => rpc("gid_backup_done", { p_hook: hook, p_id: id, p_ok: true, p_info: o }).catch(() => {});
  try {
    const files = await oldFiles();
    if (files.length) await toDrive(tok, dir, `GID-photos-${job.day}.gidbak`, await PACK.lock({ made: new Date().toISOString(), tables: {}, files }, job.key, job.key_id));
    await say({ photos: files.length });
  } catch (e) { await say({ photos: null, note: "The database copy is good. The old photos were not copied: " + String((e as Error)?.message || e).slice(0, 200) }); }
}

async function run(hook: string, id: string, job: any) {
  const info: any = { name: "", bytes: 0, rows: 0, telegram: false, note: null };
  try {
    const data: any = { made: new Date().toISOString(), tables: {} };
    for (const [sch, tbl] of job.tables) {
      const pages: string[] = []; let n = 0, after: string | null = null;
      for (;;) {
        const p = await rpc("gid_backup_rows", { p_hook: hook, p_schema: sch, p_table: tbl, p_after: after, p_n: PAGE });
        if (p.n) pages.push(p.rows); n += p.n;
        if (p.n < PAGE) break; after = p.last;
      }
      data.tables[sch + "." + tbl] = { n, pages }; info.rows += n;
    }
    const body: Uint8Array = await PACK.lock(data, job.key, job.key_id);
    info.name = `GID-backup-${job.day}-${job.time}.gidbak`; info.bytes = body.length;
    // Telegram first, on its own: a problem with one place must not stop the other
    if (job.telegram) info.telegram = await toTelegram(job.telegram, info.name, body, job.day).catch(() => false);
    const tok = await driveToken(), dir = await folder(tok);
    await toDrive(tok, dir, info.name, body);
    await tidy(tok, dir, job.day).catch(() => {});
    if (job.telegram && !info.telegram) info.note = "The copy is on Google Drive. It could not be sent to Telegram.";
    await rpc("gid_backup_done", { p_hook: hook, p_id: id, p_ok: true, p_info: info });
    if (job.files) await photos(hook, id, job, tok, dir);
  } catch (e) {
    info.note = String((e as Error)?.message || e).slice(0, 300); console.error("backup failed", info.note);
    await rpc("gid_backup_done", { p_hook: hook, p_id: id, p_ok: false, p_info: info }).catch(() => {});
  }
}

Deno.serve(async (req) => {
  const route = new URL(req.url).pathname.replace(/^.*\/gid-backup/, "") || "/", hook = req.headers.get("x-gid-hook") || "";
  if (req.method !== "POST" || route !== "/run" || hook.length < 32) return json({ ok: false }, 404);
  const id = String((await req.json().catch(() => ({}))).id || ""); if (!/^[0-9a-f-]{36}$/.test(id)) return json({ ok: false }, 400);
  let job; try { job = await rpc("gid_backup_job", { p_hook: hook, p_id: id }); } catch (_e) { return json({ ok: false }, 500); }
  if (!job?.ok) return json({ ok: false, error: job?.error }, job?.error === "hook" ? 401 : 400);
  (globalThis as any).EdgeRuntime.waitUntil(run(hook, id, job));
  return json({ ok: true });
});
