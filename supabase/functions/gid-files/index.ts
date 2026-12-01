// GID Management System: photos and PDFs on the owner's OneDrive (Microsoft Graph, personal Microsoft account).
// Runs as the Supabase Edge Function "gid-files" (deployed with JWT check off: it checks the staff session itself).
//
// Secrets: set by the owner in Supabase → Edge Functions → Secrets, NEVER in a file or a chat:
//   MS_CLIENT_ID      Application (client) ID of the Microsoft app registration
//   MS_CLIENT_SECRET  a client secret of that registration
// Supabase provides SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. The OneDrive sign-in (refresh token) is kept in
// private.settings through service-role-only functions (supabase/update-v29.sql), never sent to a browser.
//
// Routes (all but /callback and /file need the x-gid-session header of a signed-in staff member):
//   POST /status      connected or not
//   POST /connect     System Admin / backup admin: returns the Microsoft sign-in link
//   GET  /callback    Microsoft returns here after the owner signs in; saves the sign-in, switches the app to OneDrive
//   POST /disconnect  System Admin / backup admin: new files go back to Supabase storage
//   POST /upload      body = the file; headers x-file-name, x-folder → { id }
//   POST /sign        { ids: [...] } → { urls: { id: short private link } } (30 minutes)
//   GET  /file        ?id&e&s : the short private link; streams the file from OneDrive

import { createClient } from "npm:@supabase/supabase-js@2";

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
const cleanSeg = (s) => String(s || "").replace(/[^\w .()-]+/g, "_").replace(/^[.\s]+|[.\s]+$/g, "").slice(0, 80) || "file";
const cleanPath = (p) => String(p || "").split("/").map(cleanSeg).filter(Boolean).slice(0, 6);
const enc = (parts) => parts.map(encodeURIComponent).join("/");
const okId = (id) => /^[A-Za-z0-9!._-]{3,120}$/.test(String(id || ""));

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
  return json({ ok: true, id: item.id, name: item.name, size: item.size });
}
async function signLinks(req) {
  const j = await req.json().catch(() => ({}));
  const ids = (Array.isArray(j.ids) ? j.ids : []).filter(okId).slice(0, 200);
  const e = Math.floor(Date.now() / 1000) + 30 * 60, urls = {};
  for (const id of ids) urls[id] = `${SB_URL.replace(/\/$/, "")}/functions/v1/gid-files/file?id=${encodeURIComponent(id)}&e=${e}&s=${await sign(id + "." + e)}`;
  return json({ ok: true, urls });
}
async function getFile(url) {
  const id = url.searchParams.get("id") || "", e = Number(url.searchParams.get("e") || 0), s = url.searchParams.get("s") || "";
  if (!okId(id) || !(e > Date.now() / 1000) || !sameText(s, await sign(id + "." + e))) return new Response("This link has expired. Open the record again.", { status: 403, headers: CORS });
  const r = await graph("/me/drive/items/" + encodeURIComponent(id) + "/content");
  if (!r.ok || !r.body) return new Response("File not found on OneDrive.", { status: r.status === 404 ? 404 : 502, headers: CORS });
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
    const { data: row } = await db.from("app_settings").select("id").eq("key", "files_store").maybeSingle();
    if (row) await db.from("app_settings").update({ value, updated_by: saved.by, updated_at: value.connected_at }).eq("id", row.id);
    else await db.from("app_settings").insert({ id: "set-files_store", key: "files_store", value, updated_by: saved.by, updated_at: value.connected_at });
    await db.from("audit_log").insert({ at: value.connected_at, actor_id: saved.by, action: "OneDrive connected", tbl: "app_settings", record_id: "set-files_store", summary: "Photos and PDFs now go to OneDrive (" + account + ")" });
    return back(true);
  } catch (_e) { return back(false); }
}
async function disconnect(me) {
  if (!me.admin) return fail("Only the System Admin or backup admin can change this.", 403);
  const now = new Date().toISOString();
  const { data: row } = await db.from("app_settings").select("id, value").eq("key", "files_store").maybeSingle();
  // the OneDrive sign-in is kept, so files already on OneDrive still open
  if (row) await db.from("app_settings").update({ value: Object.assign({}, row.value || {}, { mode: "supabase", stopped_at: now }), updated_by: me.staff, updated_at: now }).eq("id", row.id);
  await db.from("audit_log").insert({ at: now, actor_id: me.staff, action: "OneDrive stopped", tbl: "app_settings", record_id: "set-files_store", summary: "New files go to Supabase storage again" });
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url), route = url.pathname.replace(/^.*\/gid-files/, "") || "/";
  try {
    if (req.method === "GET" && route === "/callback") return await callback(url);
    if (req.method === "GET" && route === "/file") return await getFile(url);
    if (req.method !== "POST") return fail("Not found.", 404);
    const me = await who(req);
    if (!me) return fail("Please sign in again.", 401);
    if (route === "/status") return json({ ok: true, configured: !!(CID && CSEC), connected: !!(await getSetting("onedrive_refresh")) });
    if (route === "/connect") return await connect(me);
    if (route === "/disconnect") return await disconnect(me);
    if (route === "/upload") return await upload(req, me);
    if (route === "/sign") return await signLinks(req);
    return fail("Not found.", 404);
  } catch (e) {
    return fail(String((e && e.message) || e).slice(0, 300), 500);
  }
});
