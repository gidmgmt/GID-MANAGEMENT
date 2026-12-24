// GID Management System: photos and PDFs on the owner's Google Drive (v30) or OneDrive (v29, Microsoft Graph).
// Runs as the Supabase Edge Function "gid-files" (deployed with JWT check off: it checks the staff session itself).
//
// Secrets: set by the owner in Supabase → Edge Functions → Secrets, NEVER in a file or a chat:
//   MS_CLIENT_ID      Application (client) ID of the Microsoft app registration
//   MS_CLIENT_SECRET  a client secret of that registration
//   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET   the Google OAuth client (Google Cloud → Google Auth Platform → Clients)
// Google Drive uses only the drive.file permission: the app sees and changes ONLY the files it created itself.
// Supabase provides SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. The OneDrive sign-in (refresh token) is kept in
// private.settings through service-role-only functions (supabase/update-v29.sql), never sent to a browser.
//
// Routes (all but /callback and /file need the x-gid-session header of a signed-in staff member):
//   POST /status      connected or not
//   POST /connect     System Admin / backup admin: returns the Microsoft sign-in link
//   GET  /callback    Microsoft returns here after the owner signs in; saves the sign-in, switches the app to OneDrive
//   POST /disconnect  System Admin / backup admin: new files go back to Supabase storage
//   POST /google/connect, GET /google/callback : the same for Google Drive
//   POST /upload      body = the file; headers x-file-name, x-folder → { id, ref } (ref "gd:<id>" or "od:<id>"),
//                     to the store the System Admin chose (app_settings files_store.mode: gdrive | onedrive)
//   POST /purge-trash (v87, signed in): deletes only the files listed in private.file_trash by gid_sa_delete (MD / System Admin)
//   POST /sign        { ids: [OneDrive ids], refs: ["gd:…", "od:…"] } → { urls: { id or ref: short private link } } (30 minutes)
//   GET  /file        ?id&p&e&s : the short private link (p = g for Google Drive); streams the file
//   POST /payables/rows|create|share|tabs (v62, v102): the GID Payables Google Sheet, one tab per project code
//   POST /report-telegram { id } (v34, v37: anyone signed in): a site report sent to the CALLER's own chat with the GID bot,
//                     text in the client-group layout and the photos as an album, ready to forward to the client group

import { createClient } from "npm:@supabase/supabase-js@2";
import { reportText, designText, photoCaption } from "./report_text.js";
import * as XLSX from "npm:xlsx@0.18.5/xlsx.mjs"; // the ESM build (the package has no "exports" field)
import * as fflate from "npm:fflate@0.8.2";
import { readBook, buildBook, dashRows, tabsModeError, okTabName, AP_TAB_HEAD } from "./payables_xlsx.js";

const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SR_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CID = Deno.env.get("MS_CLIENT_ID") ?? "";
const CSEC = Deno.env.get("MS_CLIENT_SECRET") ?? "";
const APP_URL = Deno.env.get("GID_APP_URL") ?? "https://gidmgmt.github.io/GID-MANAGEMENT/";
const APP_ORIGIN = new URL(APP_URL).origin;
const MS = "https://login.microsoftonline.com/consumers/oauth2/v2.0";
const GRAPH = "https://graph.microsoft.com/v1.0";
const SCOPE = "offline_access Files.ReadWrite User.Read";
const ROOT = "GID Management";
const MAX_BYTES = 60 * 1024 * 1024;
const REDIRECT = SB_URL.replace(/\/$/, "") + "/functions/v1/gid-files/callback";
const GID_ = Deno.env.get("GOOGLE_CLIENT_ID") ?? "";
const GSEC = Deno.env.get("GOOGLE_CLIENT_SECRET") ?? "";
const G_AUTH = "https://accounts.google.com/o/oauth2/v2/auth", G_TOKEN = "https://oauth2.googleapis.com/token";
const G_API = "https://www.googleapis.com/drive/v3", G_UP = "https://www.googleapis.com/upload/drive/v3";
const G_SCOPE = "https://www.googleapis.com/auth/drive.file openid email";
const G_REDIRECT = SB_URL.replace(/\/$/, "") + "/functions/v1/gid-files/google/callback";

const db = createClient(SB_URL, SR_KEY, { auth: { persistSession: false } });
const CORS = {
  "Access-Control-Allow-Origin": APP_ORIGIN,
  "Access-Control-Allow-Headers": "content-type, x-gid-session, x-file-name, x-folder, authorization, apikey, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
};
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json" } });
const fail = (message, status = 400) => json({ ok: false, message }, status);

// ---------- small helpers ----------
async function getSetting(key) { const { data, error } = await db.rpc("gid_files_get", { p_key: key }); if (error) throw error; return data || ""; }
async function setSetting(key, value) { const { error } = await db.rpc("gid_files_set", { p_key: key, p_value: value }); if (error) throw error; }
async function who(req) {
  const token = req.headers.get("x-gid-session") || "";
  if (!token) return null;
  const { data, error } = await db.rpc("gid_files_check", { p_token: token });
  if (error || !data || !data.staff) return null;
  return data; // { staff, admin }
}
function b64url(buf) { return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
let HMAC = null;
async function sign(text) {
  if (!HMAC) HMAC = await crypto.subtle.importKey("raw", new TextEncoder().encode("gid-files:" + SR_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", HMAC, new TextEncoder().encode(text)));
}
function sameText(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
const cleanSeg = (s) => String(s || "").replace(/\s*·\s*/g, " - ").replace(/,/g, "").replace(/[^\w .()-]+/g, "_").replace(/^[.\s]+|[.\s]+$/g, "").slice(0, 80) || "file";
const cleanPath = (p) => String(p || "").split("/").map(cleanSeg).filter(Boolean).slice(0, 6);
const enc = (parts) => parts.map(encodeURIComponent).join("/");
const okId = (id) => /^[A-Za-z0-9!._-]{3,120}$/.test(String(id || ""));
async function storeMode() { const { data } = await db.from("app_settings").select("value").eq("key", "files_store").maybeSingle(); return (data && data.value && data.value.mode) || "supabase"; }
async function saveStore(value, by, action, summary) {
  const { data: row } = await db.from("app_settings").select("id").eq("key", "files_store").maybeSingle();
  if (row) await db.from("app_settings").update({ value, updated_by: by, updated_at: value.connected_at }).eq("id", row.id);
  else await db.from("app_settings").insert({ id: "set-files_store", key: "files_store", value, updated_by: by, updated_at: value.connected_at });
  await db.from("audit_log").insert({ at: value.connected_at, actor_id: by, action, tbl: "app_settings", record_id: "set-files_store", summary });
}

// ---------- Microsoft sign-in ----------
let ACCESS = { token: "", exp: 0 };
async function tokenCall(params) {
  const r = await fetch(MS + "/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(Object.assign({ client_id: CID, client_secret: CSEC, scope: SCOPE, redirect_uri: REDIRECT }, params)) });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error("Microsoft sign-in failed: " + (j.error_description || j.error || r.status));
  ACCESS = { token: j.access_token, exp: Date.now() + (Number(j.expires_in || 3600) - 120) * 1000 };
  if (j.refresh_token) await setSetting("onedrive_refresh", j.refresh_token); // Microsoft gives a new one each time: keep the newest
  return j.access_token;
}
async function accessToken() {
  if (ACCESS.token && ACCESS.exp > Date.now()) return ACCESS.token;
  const rt = await getSetting("onedrive_refresh");
  if (!rt) throw new Error("OneDrive is not connected. Ask the System Admin to connect it in Settings.");
  return await tokenCall({ grant_type: "refresh_token", refresh_token: rt });
}
async function graph(path, init = {}) {
  const r = await fetch(GRAPH + path, { ...init, headers: { ...(init.headers || {}), authorization: "Bearer " + (await accessToken()) } });
  return r;
}


// ---------- Google sign-in and Drive ----------
let G_ACCESS = { token: "", exp: 0 };
async function gTokenCall(params) {
  const r = await fetch(G_TOKEN, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(Object.assign({ client_id: GID_, client_secret: GSEC, redirect_uri: G_REDIRECT }, params)) });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error("Google sign-in failed: " + (j.error_description || j.error || r.status));
  G_ACCESS = { token: j.access_token, exp: Date.now() + (Number(j.expires_in || 3600) - 120) * 1000 };
  if (j.refresh_token) await setSetting("gdrive_refresh", j.refresh_token); // Google sends it on the first sign-in; keep it
  return j;
}
let G_PENDING: Promise<string> | null = null;
async function gAccess() {
  if (G_ACCESS.token && G_ACCESS.exp > Date.now()) return G_ACCESS.token;
  if (G_PENDING) return await G_PENDING; // v49: many photos at once share one token refresh
  G_PENDING = (async () => {
    const rt = await getSetting("gdrive_refresh");
    if (!rt) throw new Error("Google Drive is not connected. Ask the System Admin to connect it in Settings.");
    return (await gTokenCall({ grant_type: "refresh_token", refresh_token: rt })).access_token;
  })();
  try { return await G_PENDING; } finally { G_PENDING = null; }
}
async function gfetch(url, init = {}) { return await fetch(url, { ...init, headers: { ...(init.headers || {}), authorization: "Bearer " + (await gAccess()) } }); }
const FOLDER = "application/vnd.google-apps.folder";
const G_FOLDERS = new Map(); // "a/b/c" → folder id, for this running copy of the helper
const qs = (v) => String(v).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
async function gFolder(parts) {
  let parent = "root", key = "";
  for (const name of parts) {
    key += "/" + name;
    if (G_FOLDERS.has(key)) { parent = G_FOLDERS.get(key); continue; }
    const q = `name = '${qs(name)}' and mimeType = '${FOLDER}' and '${parent}' in parents and trashed = false`;
    const r = await gfetch(G_API + "/files?" + new URLSearchParams({ q, fields: "files(id)", pageSize: "1", spaces: "drive" }));
    const j = await r.json().catch(() => ({}));
    let id = r.ok && j.files && j.files[0] && j.files[0].id;
    if (!id) {
      const c = await gfetch(G_API + "/files?fields=id", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }) });
      const cj = await c.json().catch(() => ({})); if (!c.ok || !cj.id) throw new Error("Google Drive folder failed: " + ((cj.error && cj.error.message) || c.status));
      id = cj.id;
    }
    G_FOLDERS.set(key, id); parent = id;
  }
  return parent;
}
async function gUpload(body, name, folderParts, type) {
  const parent = await gFolder([ROOT].concat(folderParts));
  const s = await gfetch(G_UP + "/files?uploadType=resumable&fields=id,name,size", { method: "POST",
    headers: { "content-type": "application/json; charset=UTF-8", "x-upload-content-type": type, "x-upload-content-length": String(body.length) },
    body: JSON.stringify({ name, parents: [parent] }) });
  const loc = s.headers.get("location");
  if (!s.ok || !loc) { const e = await s.json().catch(() => ({})); throw new Error("Google Drive upload failed: " + ((e.error && e.error.message) || s.status)); }
  const r = await fetch(loc, { method: "PUT", headers: { "content-type": type }, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error("Google Drive upload failed: " + ((j.error && j.error.message) || r.status));
  return j;
}
async function gConnect(me) {
  if (!me.admin) return fail("Only the System Admin or backup admin can connect Google Drive.", 403);
  if (!GID_ || !GSEC) return fail("The Google keys are not set in Supabase yet (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET).", 409);
  const state = b64url(crypto.getRandomValues(new Uint8Array(24)));
  await setSetting("gdrive_state", JSON.stringify({ state, by: me.staff, exp: Date.now() + 10 * 60000 }));
  const u = new URL(G_AUTH);
  u.search = new URLSearchParams({ client_id: GID_, response_type: "code", redirect_uri: G_REDIRECT, scope: G_SCOPE, state,
    access_type: "offline", prompt: "consent select_account", include_granted_scopes: "true" }).toString();
  return json({ ok: true, url: u.toString() });
}
async function gCallback(url) {
  const back = (ok) => Response.redirect(APP_URL + "?gdrive=" + (ok ? "ok" : "error") + "#admin", 302);
  try {
    const saved = JSON.parse((await getSetting("gdrive_state")) || "{}"), st = url.searchParams.get("state") || "", code = url.searchParams.get("code") || "";
    await setSetting("gdrive_state", "");
    if (!code || !saved.state || !sameText(st, saved.state) || !(saved.exp > Date.now())) return back(false);
    const scope = url.searchParams.get("scope") || "";
    if (scope && !scope.includes("auth/drive.file")) return back(false); // the owner un-ticked the Drive permission
    const tok = await gTokenCall({ grant_type: "authorization_code", code });
    if (!(await getSetting("gdrive_refresh"))) return back(false);
    let account = "Google Drive";
    try { const p = JSON.parse(atob(String(tok.id_token || "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); account = p.email || account; } catch (_e) { /* name only */ }
    const value = { mode: "gdrive", account, connected_at: new Date().toISOString(), by: saved.by };
    await saveStore(value, saved.by, "Google Drive connected", "Photos and PDFs now go to Google Drive (" + account + ")");
    return back(true);
  } catch (_e) { return back(false); }
}

// ---------- v34: a site report to the reporter's own Telegram ----------
async function fileBytes(ref) {
  const r0 = String(ref || "");
  let r;
  if (r0.startsWith("gd:")) r = await gfetch(G_API + "/files/" + encodeURIComponent(r0.slice(3)) + "?alt=media");
  else if (r0.startsWith("od:")) r = await graph("/me/drive/items/" + encodeURIComponent(r0.slice(3)) + "/content");
  else if (r0.startsWith("data:")) { const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(r0); if (!m) return null;
    const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return { bytes: u, type: m[1] || "image/jpeg" }; }
  else if (r0.startsWith(SB_URL.replace(/\/$/, "") + "/storage/v1/object/public/gid-demo-files/")) { // v122: Supabase storage is private, so the helper reads it with its own key
    const { data, error } = await db.storage.from("gid-demo-files").download(decodeURIComponent(r0.split("/public/gid-demo-files/")[1].split(/[?#]/)[0]));
    if (error || !data) return null;
    return { bytes: new Uint8Array(await data.arrayBuffer()), type: data.type || "image/jpeg" }; }
  else if (/^https:\/\//.test(r0)) r = await fetch(r0);
  else return null;
  if (!r || !r.ok) return null;
  return { bytes: new Uint8Array(await r.arrayBuffer()), type: r.headers.get("content-type") || "image/jpeg" };
}
const tgSay = (d) => /blocked|deactivated|chat not found|user not found/i.test(d) ? "Open the GID bot in Telegram, press Start, then try again." : d;
async function tgCall(token, method, body) {
  const isForm = body instanceof FormData;
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: isForm ? undefined : { "content-type": "application/json" }, body: isForm ? body : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(tgSay(String(j.description || "Telegram did not accept the message.")));
  return j;
}
async function reportTelegram(req, me) {
  const j = await req.json().catch(() => ({}));
  const id = String(j.id || "");
  const { data: r } = await db.from("daily_reports").select("*").eq("id", id).maybeSingle();
  if (!r) return fail("Report not found.", 404);
  // v37: any signed-in staff member may get the client-group copy, always in his OWN chat only
  const { data: who } = await db.from("staff").select("name, title, telegram_chat_id").eq("id", me.staff).maybeSingle();
  const { data: author } = r.author_id === me.staff ? { data: who } : await db.from("staff").select("name, title").eq("id", r.author_id).maybeSingle();
  const chat = String((who && who.telegram_chat_id) || "").trim();
  if (!chat) return fail("Link your Telegram first: Alerts → Settings.", 409);
  const token = await getSetting("telegram_bot_token");
  if (!token) return fail("The GID bot is not set up yet. Tell the System Admin.", 409);
  let text;
  if (r.kind === "Design") { // v38: a designer's daily work, grouped by project
    const ids = [...new Set((Array.isArray(r.entries) ? r.entries : []).map((x) => x && x.project_id).filter(Boolean))];
    const { data: ps } = ids.length ? await db.from("projects").select("id, code, name").in("id", ids) : { data: [] };
    text = designText(r, Object.fromEntries((ps || []).map((x) => [x.id, x])), author || {});
  } else {
    const { data: p } = await db.from("projects").select("code, name, start_date, end_date").eq("id", r.project_id).maybeSingle();
    text = reportText(r, p || {}, author || {});
  }
  // the text, in pieces of at most 4000 characters (Telegram's limit is 4096), cut between lines
  const parts = []; let cur = "";
  for (const line of text.split("\n")) { if ((cur + "\n" + line).length > 4000 && cur) { parts.push(cur); cur = line; } else cur = cur ? cur + "\n" + line : line; }
  if (cur) parts.push(cur);
  const refs = (Array.isArray(r.photos) ? r.photos : []).filter(Boolean);
  const caps = Array.isArray(r.captions) ? r.captions : [];
  // v49: one tap = one message. The same report, unchanged, sent by the same person in the last 2 minutes is not sent again
  // (a second tap, or the phone repeating a slow request). An edited report has a new key, so it can be sent at once.
  const lockKey = r.id + ":" + me.staff + ":" + (await sha(text + "|" + refs.join("|")));
  await db.from("tg_send_lock").delete().lt("at", new Date(Date.now() - 120000).toISOString());
  const { error: lockErr } = await db.from("tg_send_lock").insert({ key: lockKey });
  if (lockErr && (lockErr.code === "23505" || /duplicate/i.test(lockErr.message || ""))) return json({ ok: true, already: true, photos: 0 }); // any other problem: send anyway
  try {
  // v49: fetch every photo at the same time BEFORE sending anything, so the text and the photos arrive together
  const files = await Promise.all(refs.map((ref) => fileBytes(ref).catch(() => null)));
  for (const t of parts) await tgCall(token, "sendMessage", { chat_id: chat, text: t, disable_web_page_preview: true });
  // the photos, as albums of up to 10 (Telegram's limit), first caption = which report
  const [y, m, d] = String(r.report_date).slice(0, 10).split("-");
  const head = `Photos · ${r.kind === "Design" ? "Design Daily Report" : "Daily Report (" + (r.session || "End of day") + ")"} · ${d}/${m}/${y}`;
  let sent = 0;
  for (let at = 0; at < refs.length; at += 10) {
    const batch = [];
    for (let i = at; i < Math.min(at + 10, refs.length); i++) { const f = files[i]; if (f) batch.push({ f, cap: photoCaption(caps[i]) }); }
    if (!batch.length) continue;
    const fd = new FormData(); fd.append("chat_id", chat);
    const capOf = (k, x) => ((at === 0 && k === 0 ? head : "") + (x.cap ? (at === 0 && k === 0 ? "\n" : "") + x.cap : "")).slice(0, 1000);
    if (batch.length === 1) {
      fd.append("photo", new Blob([batch[0].f.bytes], { type: batch[0].f.type }), "photo.jpg");
      const c = capOf(0, batch[0]); if (c) fd.append("caption", c);
      await tgCall(token, "sendPhoto", fd);
    } else {
      fd.append("media", JSON.stringify(batch.map((x, k) => Object.assign({ type: "photo", media: "attach://p" + k }, capOf(k, x) ? { caption: capOf(k, x) } : {}))));
      batch.forEach((x, k) => fd.append("p" + k, new Blob([x.f.bytes], { type: x.f.type }), "photo" + (at + k + 1) + ".jpg"));
      await tgCall(token, "sendMediaGroup", fd);
    }
    sent += batch.length;
  }
  await db.from("audit_log").insert({ at: new Date().toISOString(), actor_id: me.staff, action: "Report sent to Telegram", tbl: "daily_reports", record_id: r.id,
    summary: (r.kind === "Design" ? "Design" : r.session || "") + " report " + r.report_date + " · " + sent + " photo" + (sent === 1 ? "" : "s") + " · to the own chat of " + ((who && who.name) || me.staff) });
  return json({ ok: true, photos: sent, missing: refs.length - sent });
  } catch (e) { await db.from("tg_send_lock").delete().eq("key", lockKey); throw e; } // failed: the person can try again at once
}
async function sha(t) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)); return Array.from(new Uint8Array(b).slice(0, 12)).map((x) => x.toString(16).padStart(2, "0")).join(""); }

// ---------- routes ----------
async function upload(req, me) {
  const size = Number(req.headers.get("content-length") || 0);
  if (size > MAX_BYTES) return fail("This file is too big (more than 60 MB).", 413);
  const body = new Uint8Array(await req.arrayBuffer());
  if (!body.length) return fail("The file is empty.");
  if (body.length > MAX_BYTES) return fail("This file is too big (more than 60 MB).", 413);
  const name = cleanSeg(req.headers.get("x-file-name") || "file");
  const path = [ROOT].concat(cleanPath(req.headers.get("x-folder")), [name]);
  const type = req.headers.get("content-type") || "application/octet-stream";
  const mode = await storeMode();
  if (mode === "gdrive") {
    const g = await gUpload(body, name, path.slice(1, -1), type);
    await db.from("audit_log").insert({ at: new Date().toISOString(), actor_id: me.staff, action: "File stored on Google Drive", tbl: "files", record_id: g.id, summary: path.slice(1).join("/") });
    return json({ ok: true, id: g.id, ref: "gd:" + g.id, name: g.name, size: Number(g.size || body.length) });
  }
  if (mode !== "onedrive") return fail("No cloud storage is switched on. Files go to Supabase.", 409);
  let item;
  if (body.length <= 4 * 1024 * 1024) {
    const r = await graph("/me/drive/root:/" + enc(path) + ":/content?@microsoft.graph.conflictBehavior=rename", { method: "PUT", headers: { "content-type": type }, body });
    item = await r.json(); if (!r.ok) throw new Error("OneDrive upload failed: " + ((item.error && item.error.message) || r.status));
  } else {
    const s = await graph("/me/drive/root:/" + enc(path) + ":/createUploadSession", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "rename" } }) });
    const sj = await s.json(); if (!s.ok || !sj.uploadUrl) throw new Error("OneDrive upload failed: " + ((sj.error && sj.error.message) || s.status));
    const CH = 320 * 1024 * 10; // 3.2 MB pieces (a multiple of 320 KB, as Microsoft asks)
    for (let at = 0; at < body.length; at += CH) {
      const part = body.subarray(at, Math.min(at + CH, body.length));
      const r = await fetch(sj.uploadUrl, { method: "PUT", headers: { "content-length": String(part.length), "content-range": `bytes ${at}-${at + part.length - 1}/${body.length}` }, body: part });
      if (r.status === 200 || r.status === 201) { item = await r.json(); break; }
      if (r.status !== 202) throw new Error("OneDrive upload failed: " + r.status);
    }
  }
  if (!item || !item.id) throw new Error("OneDrive upload failed.");
  await db.from("audit_log").insert({ at: new Date().toISOString(), actor_id: me.staff, action: "File stored on OneDrive", tbl: "files", record_id: item.id, summary: path.slice(1).join("/") });
  return json({ ok: true, id: item.id, ref: "od:" + item.id, name: item.name, size: item.size });
}
async function signLinks(req) {
  const j = await req.json().catch(() => ({}));
  const ids = (Array.isArray(j.ids) ? j.ids : []).filter(okId).slice(0, 200);
  const refs = (Array.isArray(j.refs) ? j.refs : []).map(String).filter((r) => /^(gd|od):/.test(r) && okId(r.slice(3))).slice(0, 200);
  const e = Math.floor(Date.now() / 1000) + 30 * 60, urls = {}, base = SB_URL.replace(/\/$/, "") + "/functions/v1/gid-files/file";
  const link = async (id, p) => `${base}?id=${encodeURIComponent(id)}&p=${p}&e=${e}&s=${await sign(p + "." + id + "." + e)}`;
  for (const id of ids) urls[id] = await link(id, "o");
  for (const r of refs) urls[r] = await link(r.slice(3), r.startsWith("gd:") ? "g" : "o");
  return json({ ok: true, urls });
}
async function getFile(url) {
  const id = url.searchParams.get("id") || "", p = url.searchParams.get("p") === "g" ? "g" : "o", e = Number(url.searchParams.get("e") || 0), s = url.searchParams.get("s") || "";
  if (!okId(id) || !(e > Date.now() / 1000) || !sameText(s, await sign(p + "." + id + "." + e))) return new Response("This link has expired. Open the record again.", { status: 403, headers: CORS });
  const r = p === "g" ? await gfetch(G_API + "/files/" + encodeURIComponent(id) + "?alt=media") : await graph("/me/drive/items/" + encodeURIComponent(id) + "/content");
  if (!r.ok || !r.body) return new Response("File not found in the file storage.", { status: r.status === 404 ? 404 : 502, headers: CORS });
  return new Response(r.body, { status: 200, headers: { ...CORS, "content-type": r.headers.get("content-type") || "application/octet-stream",
    "cache-control": "private, max-age=1500", "content-disposition": "inline", "x-content-type-options": "nosniff" } });
}
async function connect(me) {
  if (!me.admin) return fail("Only the System Admin or backup admin can connect OneDrive.", 403);
  if (!CID || !CSEC) return fail("The Microsoft app keys are not set in Supabase yet (MS_CLIENT_ID and MS_CLIENT_SECRET).", 409);
  const state = b64url(crypto.getRandomValues(new Uint8Array(24)));
  await setSetting("onedrive_state", JSON.stringify({ state, by: me.staff, exp: Date.now() + 10 * 60000 }));
  const u = new URL(MS + "/authorize");
  u.search = new URLSearchParams({ client_id: CID, response_type: "code", redirect_uri: REDIRECT, response_mode: "query", scope: SCOPE, state, prompt: "select_account" }).toString();
  return json({ ok: true, url: u.toString() });
}
async function callback(url) {
  const back = (ok) => Response.redirect(APP_URL + "?onedrive=" + (ok ? "ok" : "error") + "#admin", 302);
  try {
    const saved = JSON.parse((await getSetting("onedrive_state")) || "{}"), st = url.searchParams.get("state") || "", code = url.searchParams.get("code") || "";
    await setSetting("onedrive_state", "");
    if (!code || !saved.state || !sameText(st, saved.state) || !(saved.exp > Date.now())) return back(false);
    await tokenCall({ grant_type: "authorization_code", code });
    const meR = await graph("/me"), meJ = await meR.json().catch(() => ({}));
    const account = meJ.userPrincipalName || meJ.mail || meJ.displayName || "OneDrive";
    const value = { mode: "onedrive", account, connected_at: new Date().toISOString(), by: saved.by };
    await saveStore(value, saved.by, "OneDrive connected", "Photos and PDFs now go to OneDrive (" + account + ")");
    return back(true);
  } catch (_e) { return back(false); }
}
async function disconnect(me) {
  if (!me.admin) return fail("Only the System Admin or backup admin can change this.", 403);
  const now = new Date().toISOString();
  const { data: row } = await db.from("app_settings").select("id, value").eq("key", "files_store").maybeSingle();
  // the Google / OneDrive sign-in is kept, so files already stored there still open
  if (row) await db.from("app_settings").update({ value: Object.assign({}, row.value || {}, { mode: "supabase", stopped_at: now }), updated_by: me.staff, updated_at: now }).eq("id", row.id);
  await db.from("audit_log").insert({ at: now, actor_id: me.staff, action: "Cloud file storage stopped", tbl: "app_settings", record_id: "set-files_store", summary: "New files go to Supabase storage again" });
  return json({ ok: true });
}

// ---------- v62 big files (documents up to 500 MB): the phone/computer sends the file straight to Google Drive ----------
// This helper only opens a resumable upload session (with the app's address as Origin, so the browser may send to it)
// and, at the end, checks the file and writes the audit line. The Google key never leaves the helper.
const BIG_MAX = 500 * 1024 * 1024;
async function uploadStart(req, me) {
  const j = await req.json().catch(() => ({})), size = Number(j.size || 0);
  if (!(size > 0)) return fail("The file is empty.");
  if (size > BIG_MAX) return fail("This file is too big (more than 500 MB).", 413);
  if ((await storeMode()) !== "gdrive") return fail("Big files need Google Drive switched on in Settings → Files.", 409);
  const name = cleanSeg(j.name || "file"), type = String(j.type || "application/pdf").slice(0, 100);
  const parent = await gFolder([ROOT].concat(cleanPath(j.folder)));
  const r = await gfetch(G_UP + "/files?uploadType=resumable&fields=id,name,size", { method: "POST",
    headers: { "content-type": "application/json; charset=UTF-8", "x-upload-content-type": type, "x-upload-content-length": String(size), origin: APP_ORIGIN },
    body: JSON.stringify({ name, parents: [parent] }) });
  const url = r.headers.get("location");
  if (!r.ok || !url) { const e = await r.json().catch(() => ({})); return fail("Google Drive upload could not start: " + ((e.error && e.error.message) || r.status), 502); }
  return json({ ok: true, url });
}
async function uploadDone(req, me) {
  const j = await req.json().catch(() => ({})), id = String(j.id || "");
  if (!okId(id)) return fail("Unknown file.");
  const r = await gfetch(G_API + "/files/" + encodeURIComponent(id) + "?fields=id,name,size,trashed");
  const f = await r.json().catch(() => ({}));
  if (!r.ok || !f.id || f.trashed) return fail("The file is not in Google Drive.", 404);
  await db.from("audit_log").insert({ at: new Date().toISOString(), actor_id: me.staff, action: "File stored on Google Drive", tbl: "files", record_id: f.id,
    summary: cleanPath(j.folder).concat([f.name]).join("/") + " · " + (Number(f.size || 0) / 1048576).toFixed(1) + " MB" });
  return json({ ok: true, id: f.id, ref: "gd:" + f.id, name: f.name, size: Number(f.size || 0) });
}

// ---------- v62 payables Google Sheet (asked by Jack): Finance types bills in a Google Sheet; the dashboard reads it ----------
// The sheet is made by this helper (drive.file can only read files the app made) and shared with the Finance team by email.
const SHEET_MIME = "application/vnd.google-apps.spreadsheet";
const AP_HEAD = ["Paid to", "Project code", "Bill no.", "Bill date", "Due date", "Amount (USD)", "Paid (USD)", "Note"];
async function staffRow(id) { const { data } = await db.from("staff").select("id, name, groups, tags, email, left_on").eq("id", id).maybeSingle(); return data || {}; }
const listOf = (v) => String(v || "").split(",").map((x) => x.trim()).filter(Boolean);
const isFinanceMgr = (s) => listOf(s.groups).includes("FIN") || ["MD", "SYSADMIN"].some((t) => listOf(s.tags).includes(t));
const seesMoney = (s) => isFinanceMgr(s) || ["EXEC", "PM", "QS", "FIN", "ADMIN"].some((g) => listOf(s.groups).includes(g)) || listOf(s.tags).includes("BACKUPADMIN");
let AP_CACHE: any = { at: 0, id: "", rows: [] as any[] };
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const AP_LIB = { XLSX, fflate };
async function apSheet() { try { return JSON.parse((await getSetting("payables_sheet")) || "{}"); } catch (_e) { return {}; } }
async function payablesCreate(me) {
  const s = await staffRow(me.staff);
  if (!isFinanceMgr(s)) return fail("Only Finance, the MD or the System Admin can make the payables sheet.", 403);
  if (!(await getSetting("gdrive_refresh"))) return fail("Google Drive is not connected yet. Ask the System Admin to connect it in Settings → Files.", 409);
  const have = await apSheet();
  if (have.id) return json({ ok: true, id: have.id, url: have.url, existed: true });
  const parent = await gFolder([ROOT, "Finance"]), bd = "gidap" + crypto.randomUUID().replace(/-/g, "");
  const csv = AP_HEAD.join(",") + "\r\n";
  const body = `--${bd}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: "GID Payables", mimeType: SHEET_MIME, parents: [parent] })}\r\n--${bd}\r\ncontent-type: text/csv\r\n\r\n${csv}\r\n--${bd}--`;
  const r = await gfetch(G_UP + "/files?uploadType=multipart&fields=id,webViewLink", { method: "POST", headers: { "content-type": "multipart/related; boundary=" + bd }, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) return fail("Could not make the Google Sheet: " + ((j.error && j.error.message) || r.status), 502);
  const val = { id: j.id, url: j.webViewLink || "https://docs.google.com/spreadsheets/d/" + j.id + "/edit", by: me.staff, at: new Date().toISOString() };
  await setSetting("payables_sheet", JSON.stringify(val));
  const shared = await payablesShareAll(j.id);
  await db.from("audit_log").insert({ at: val.at, actor_id: me.staff, action: "Payables sheet made", tbl: "app_settings", record_id: "payables_sheet", summary: "Google Sheet GID Payables made and shared with " + shared + " Finance staff" });
  return json({ ok: true, id: j.id, url: val.url, shared });
}
async function payablesShareAll(id) {
  const { data } = await db.from("staff").select("email, groups, tags, left_on").is("left_on", null);
  const emails = [...new Set((data || []).filter((s) => isFinanceMgr(s) && /@/.test(String(s.email || ""))).map((s) => String(s.email).trim().toLowerCase()))];
  let n = 0;
  for (const email of emails) {
    const r = await gfetch(G_API + "/files/" + encodeURIComponent(id) + "/permissions?sendNotificationEmail=true", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ role: "writer", type: "user", emailAddress: email }) });
    if (r.ok) n++;
  }
  return n;
}
async function payablesShare(me) {
  const s = await staffRow(me.staff); if (!isFinanceMgr(s)) return fail("Only Finance, the MD or the System Admin can share the payables sheet.", 403);
  const have = await apSheet(); if (!have.id) return fail("There is no payables sheet yet.", 404);
  return json({ ok: true, shared: await payablesShareAll(have.id) });
}
async function payablesRows(req, me) {
  const s = await staffRow(me.staff); if (!seesMoney(s)) return fail("You can't see payables.", 403);
  const have = await apSheet(), mgr = isFinanceMgr(s);
  if (!have.id) return json({ ok: true, sheet: null, rows: [], canMake: mgr });
  const body = await req.json().catch(() => ({}));
  if (!(!body.fresh && AP_CACHE.id === have.id && Date.now() - AP_CACHE.at < 60000)) {
    const rd = await apRead(have.id); if (rd.err) return fail(rd.err, 502);
    AP_CACHE = { at: Date.now(), id: have.id, rows: dashRows(rd.read.rows), tabbed: rd.read.tabbed, single: rd.read.single, tabs: rd.read.tabs.map((t) => t.name) };
  }
  // v102 security review: a PM limited to his own projects gets only their rows and tab names (same rule as projectScope in app.js)
  const own = await ownCodes(s);
  const rows = own ? AP_CACHE.rows.filter((r) => own.has(String(r.project || "").toLowerCase())) : AP_CACHE.rows;
  const tabs = own ? AP_CACHE.tabs.filter((t) => own.has(String(t).toLowerCase())) : AP_CACHE.tabs;
  return json({ ok: true, sheet: { url: have.url, tabbed: AP_CACHE.tabbed, single: AP_CACHE.single, tabs }, rows, readAt: new Date(AP_CACHE.at).toISOString(), canMake: mgr });
}
// null = sees every project; else the lower-case codes of the projects the caller may see
async function ownCodes(s) {
  const g = listOf(s.groups), t = listOf(s.tags);
  if (t.includes("MD") || t.includes("SYSADMIN") || g.some((x) => ["EXEC", "QS", "FIN", "ADMIN", "ENG"].includes(x))) return null;
  const isPM = g.includes("PM") || t.includes("PD");
  if (isPM) { const { data } = await db.from("app_settings").select("value").eq("key", "pm_scope").maybeSingle(); if (data && data.value && data.value.mode === "all") return null; }
  const { data: mem } = await db.from("project_members").select("project_id, role").eq("staff_id", s.id);
  const ids = new Set((mem || []).filter((m) => isPM || /project manager/i.test(m.role || "")).map((m) => m.project_id));
  const { data: ps } = await db.from("projects").select("id, code, pm_id");
  return new Set((ps || []).filter((p) => p.pm_id === s.id || ids.has(p.id)).map((p) => String(p.code || "").trim().toLowerCase()).filter(Boolean));
}
// v102 (decided by Jack): read EVERY tab. Drive exports the whole Google Sheet as xlsx (the CSV export gave only the first
// tab), so the Google Sheets API is not needed. A row belongs to the project of its tab (tab name = project code).
// live projects only (not Removed); a tab of a removed project is read like any other tab and keeps its name as the code
async function projectCodes() { const { data } = await db.from("projects").select("code, status, removed_at").is("removed_at", null); return (data || []).filter((p) => p.status !== "Removed").map((p) => String(p.code || "").trim()).filter(Boolean); }
async function apRead(id) {
  const r = await gfetch(G_API + "/files/" + encodeURIComponent(id) + "/export?mimeType=" + encodeURIComponent(XLSX_MIME));
  if (!r.ok) { const e = await r.json().catch(() => ({})); return { err: "Could not read the payables sheet: " + ((e.error && e.error.message) || r.status) }; }
  const data = new Uint8Array(await r.arrayBuffer());
  return { read: readBook(AP_LIB, data, await projectCodes()) };
}
const ppStamp = () => { const d = new Date(Date.now() + 7 * 36e5).toISOString(); return d.slice(0, 10) + " " + d.slice(11, 16); }; // Phnom Penh time
// POST /payables/tabs { mode, projects: [{code, name}], move: {from: to} }
//   mode "add"    (quiet call after New project, PM / QS, Finance): adds EMPTY tabs for missing project codes with the Google
//                 Sheets API (addSheet + header row). Never rebuilds, never copies. If the API fails: {ok:false, reason}.
//   mode "layout" (Finance / MD / System Admin, confirmed button only): backup copy, rebuild with one tab per project code,
//                 row check, then replace the content of the same file. The move map is used only on the old one-tab layout.
async function payablesTabs(req, me) {
  const s = await staffRow(me.staff), mgr = isFinanceMgr(s);
  const body = await req.json().catch(() => ({}));
  const mode = String(body.mode || "");
  const bad = tabsModeError(mode, { mgr, adder: mgr || ["PM", "QS"].some((g) => listOf(s.groups).includes(g)) });
  if (bad) return fail(bad, 403);
  const have = await apSheet(); if (!have.id) return fail("There is no payables sheet yet.", 404);
  const known = await projectCodes(), knownSet = new Set(known.map((c) => c.toLowerCase()));
  const codes = (Array.isArray(body.projects) ? body.projects : []).map((p) => String((p && p.code) || p || "").trim()).filter((c) => c && knownSet.has(c.toLowerCase())).slice(0, 300);
  if (!codes.length) return fail("No project codes given.", 400);
  return mode === "add" ? await apAddTabs(have, codes, knownSet, me) : await apLayout(have, codes, knownSet, body, me);
}
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets/";
async function apAddTabs(have, codes, knownSet, me) {
  const quiet = (reason) => json({ ok: false, reason });
  try {
    const g = await gfetch(SHEETS + encodeURIComponent(have.id) + "?fields=sheets.properties(sheetId,title)");
    if (!g.ok) { const e = await g.json().catch(() => ({})); return quiet("Google Sheets API: " + ((e.error && e.error.message) || g.status)); }
    const props = ((await g.json()).sheets || []).map((x) => x.properties || {});
    const titles = new Set(props.map((p) => String(p.title || "").trim().toLowerCase()));
    if (![...titles].some((t) => knownSet.has(t))) return quiet("The sheet has no project tabs yet: Finance must make them first.");
    const missing = codes.filter((c) => !titles.has(c.toLowerCase()) && okTabName(c));
    if (!missing.length) return json({ ok: true, added: [], unchanged: true });
    const ids = new Set(props.map((p) => p.sheetId)), widths = [240, 110, 105, 105, 120, 120, 300], requests: any[] = [];
    for (const title of missing) {
      let sheetId; do { sheetId = 1 + Math.floor(Math.random() * 2e9); } while (ids.has(sheetId)); ids.add(sheetId);
      requests.push({ addSheet: { properties: { sheetId, title, gridProperties: { frozenRowCount: 1 } } } });
      requests.push({ updateCells: { start: { sheetId, rowIndex: 0, columnIndex: 0 }, fields: "userEnteredValue,userEnteredFormat.textFormat.bold",
        rows: [{ values: AP_TAB_HEAD.map((h) => ({ userEnteredValue: { stringValue: h }, userEnteredFormat: { textFormat: { bold: true } } })) }] } });
      widths.forEach((px, i) => requests.push({ updateDimensionProperties: { range: { sheetId, dimension: "COLUMNS", startIndex: i, endIndex: i + 1 }, properties: { pixelSize: px }, fields: "pixelSize" } }));
    }
    const r = await gfetch(SHEETS + encodeURIComponent(have.id) + ":batchUpdate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requests }) });
    if (!r.ok) { const e = await r.json().catch(() => ({})); return quiet("Google Sheets API: " + ((e.error && e.error.message) || r.status)); }
    AP_CACHE = { at: 0, id: "", rows: [] };
    await db.from("audit_log").insert({ at: new Date().toISOString(), actor_id: me.staff, action: "Payables sheet: project tabs added", tbl: "app_settings", record_id: "payables_sheet", summary: "Empty tabs added: " + missing.join(", ") });
    return json({ ok: true, added: missing });
  } catch (e) { return quiet(String((e && e.message) || e).slice(0, 200)); }
}
async function apLayout(have, codes, knownSet, body, me) {
  let lk = "";
  try { lk = await getSetting("payables_lock"); } catch (_e) { return fail("The payables lock is not set up yet (run supabase/update-v102.sql).", 409); }
  if (lk && Date.now() - Date.parse(lk) < 120000) return fail("Someone is changing the payables sheet right now. Try again in 2 minutes.", 409);
  try { await setSetting("payables_lock", new Date().toISOString()); } catch (_e) { return fail("The payables lock is not set up yet (run supabase/update-v102.sql).", 409); }
  try {
    const rd = await apRead(have.id); if (rd.err) return fail(rd.err, 502);
    const read = rd.read, firstLayout = !read.tabbed;
    const applyMove = firstLayout && read.single; // the move map is used only on the old one-tab layout
    const move = {}; if (applyMove && body.move && typeof body.move === "object") for (const [a, b] of Object.entries(body.move)) if (typeof b === "string" && knownSet.has(b.toLowerCase())) move[String(a)] = b;
    let built;
    try { built = buildBook(AP_LIB, read, { codes, move, applyMove }); } catch (e) { return fail(String((e && e.message) || e), 409); }
    if (built.count !== read.rows.length) return fail("Check failed: row count changed. Nothing was changed.", 409);
    const tabOf = (x) => built.tabs.find((c) => c.toLowerCase() === String(x._target || "").toLowerCase()) || "Unsorted";
    const shifts = read.rows.filter((x) => tabOf(x).toLowerCase() !== String(x.tab).toLowerCase()).length;
    if (!firstLayout && !built.added.length && !shifts) return json({ ok: true, tabs: built.tabs, added: [], moved: 0, rows: built.count, unchanged: true });
    // backup copy in the same folder
    const meta = await (await gfetch(G_API + "/files/" + encodeURIComponent(have.id) + "?fields=parents")).json().catch(() => ({}));
    const cp = await gfetch(G_API + "/files/" + encodeURIComponent(have.id) + "/copy?fields=id,webViewLink", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "GID Payables backup " + ppStamp(), parents: meta.parents || undefined }) });
    const cj = await cp.json().catch(() => ({}));
    if (!cp.ok || !cj.id) return fail("Could not make the backup copy, so nothing was changed: " + ((cj.error && cj.error.message) || cp.status), 502);
    // replace the content of the same file: Drive converts the xlsx into the Google Sheet (id, link and sharing stay)
    const up = await gfetch(G_UP + "/files/" + encodeURIComponent(have.id) + "?uploadType=media&fields=id", { method: "PATCH", headers: { "content-type": XLSX_MIME }, body: built.data });
    if (!up.ok) { const e = await up.json().catch(() => ({})); return fail("Could not update the payables sheet (the backup is kept): " + ((e.error && e.error.message) || up.status), 502); }
    AP_CACHE = { at: 0, id: "", rows: [] };
    const backup_url = cj.webViewLink || "https://docs.google.com/spreadsheets/d/" + cj.id + "/edit";
    await db.from("audit_log").insert({ at: new Date().toISOString(), actor_id: me.staff, action: firstLayout ? "Payables sheet: one tab per project" : "Payables sheet: project tabs added", tbl: "app_settings", record_id: "payables_sheet",
      summary: (firstLayout ? built.tabs.length + " project tabs made, " : "Tabs added: " + (built.added.join(", ") || "none") + ", ") + built.count + " rows kept" + (built.moved ? ", " + built.moved + " rows moved by the code fix" : "") + (built.unsorted ? ", " + built.unsorted + " rows in Unsorted" : "") + ". Backup: " + cj.id });
    return json({ ok: true, tabs: built.tabs, added: built.added, moved: built.moved, unsorted: built.unsorted, rows: built.count, backup_url });
  } finally { await setSetting("payables_lock", "").catch(() => {}); }
}

// v87 (decided by Jack): photos of a permanently deleted site assessment. The database function gid_sa_delete (MD / System Admin
// only) lists them in private.file_trash; this only deletes what is on that list, so nobody can delete other files through it.
// Google Drive files go to the Drive trash (Google empties it after 30 days); Supabase storage files are deleted.
async function purgeTrash() {
  const { data, error } = await db.rpc("gid_file_trash_list", { p_limit: 200 }); if (error) throw error;
  const done = [], failed = [];
  for (const row of data || []) {
    const ref = String(row.ref || "");
    try {
      let ok = false;
      // only files the site assessment itself uploaded (names "<date>-<code>-sa-…" / storage "<date>/<id>-sa-…"); anything else is left alone
      const SA_NAME = /^\d{4}-\d{2}-\d{2}-[\w]{1,12}-sa-[\w.-]*$/;
      if (/^gd:/.test(ref)) {
        const m0 = await gfetch(G_API + "/files/" + encodeURIComponent(ref.slice(3)) + "?fields=id,name,trashed");
        if (m0.status === 404) { done.push(ref); continue; }
        const f0 = await m0.json().catch(() => ({})); if (!m0.ok) { failed.push(ref); continue; }
        if (!SA_NAME.test(String(f0.name || "")) || f0.trashed) { done.push(ref); continue; }
        const r = await gfetch(G_API + "/files/" + encodeURIComponent(ref.slice(3)), { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ trashed: true }) }); ok = r.ok || r.status === 404; }
      else if (/^od:/.test(ref)) {
        const m0 = await graph("/me/drive/items/" + encodeURIComponent(ref.slice(3)) + "?select=id,name");
        if (m0.status === 404) { done.push(ref); continue; }
        const f0 = await m0.json().catch(() => ({})); if (!m0.ok) { failed.push(ref); continue; }
        if (!SA_NAME.test(String(f0.name || ""))) { done.push(ref); continue; }
        const r = await graph("/me/drive/items/" + encodeURIComponent(ref.slice(3)), { method: "DELETE" }); ok = r.ok || r.status === 404; }
      else { const m = ref.match(/\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/([^?#]+)/);
        const p0 = m ? decodeURIComponent(m[2]) : "";
        if (m && m[1] === "gid-demo-files" && /^\d{4}-\d{2}-\d{2}\/[\w-]+-sa-[\w.-]*$/.test(p0) && ref.startsWith(SB_URL.replace(/\/$/, "") + "/")) {
          const { error: e } = await db.storage.from(m[1]).remove([p0]); ok = !e; } else ok = true; }
      (ok ? done : failed).push(ref);
    } catch (_e) { failed.push(ref); }
  }
  if (done.length) { const { error: e2 } = await db.rpc("gid_file_trash_done", { p_refs: done }); if (e2) throw e2; }
  return json({ ok: true, deleted: done.length, failed: failed.length, left: Math.max(0, (data || []).length - done.length) });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url), route = url.pathname.replace(/^.*\/gid-files/, "") || "/";
  try {
    if (req.method === "GET" && route === "/callback") return await callback(url);
    if (req.method === "GET" && route === "/google/callback") return await gCallback(url);
    if (req.method === "GET" && route === "/file") return await getFile(url);
    if (req.method !== "POST") return fail("Not found.", 404);
    const me = await who(req);
    if (!me) return fail("Please sign in again.", 401);
    if (route === "/status") return json({ ok: true, configured: !!(CID && CSEC), connected: !!(await getSetting("onedrive_refresh")),
      google: { configured: !!(GID_ && GSEC), connected: !!(await getSetting("gdrive_refresh")) } });
    if (route === "/connect") return await connect(me);
    if (route === "/google/connect") return await gConnect(me);
    if (route === "/disconnect") return await disconnect(me);
    if (route === "/upload") return await upload(req, me);
    if (route === "/sign") return await signLinks(req);
    if (route === "/report-telegram") return await reportTelegram(req, me);
    if (route === "/upload-start") return await uploadStart(req, me);
    if (route === "/upload-done") return await uploadDone(req, me);
    if (route === "/payables/rows") return await payablesRows(req, me);
    if (route === "/payables/create") return await payablesCreate(me);
    if (route === "/payables/share") return await payablesShare(me);
    if (route === "/payables/tabs") return await payablesTabs(req, me);
    if (route === "/purge-trash") return await purgeTrash();
    return fail("Not found.", 404);
  } catch (e) {
    return fail(String((e && e.message) || e).slice(0, 300), 500);
  }
});
