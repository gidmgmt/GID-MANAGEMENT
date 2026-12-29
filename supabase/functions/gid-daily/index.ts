// GID Management System · v144: the daily executive report (asked by Jack). Runs as the Supabase Edge Function "gid-daily".
// Deploy with the JWT check OFF: the database calls /run and /send with the header x-gid-hook (private.settings daily_hook_secret),
// the app calls /now and /mine with the signed-in person's x-gid-session (only MD, System Admin, QS and project managers).
// No new secrets: Google Drive sign-in and the bot key are the ones of gid-files.
//
//   POST /run            18:30: collects the day, keeps it in exec_reports, puts a card in GID Chat, then calls /send (a second call, so each part has its own computing time)
//   POST /send { n }     makes PDF number n (v145: normally only one, the daily report of about 3 pages; or full document, then presentation) once, sends it to everybody who has not got it yet, then calls itself for
//                        the next one; people who did not get the first PDF have an alert in the app
//   POST /now            today so far, for the screen only (nothing is kept or sent)
//   POST /mine { id, file }  "Send to my Telegram": file "s" = daily report, "d" = full document, "p" = presentation
// What each file shows and which files are sent: app_settings "daily_report" (Settings → Daily report). A part that is off in both files is not kept at all.

import { createClient } from "npm:@supabase/supabase-js@2";
import "./proto.js";
import "npm:regenerator-runtime@0.14.1/runtime.js";
import * as PDFLib from "npm:pdf-lib@1.17.1";
import fontkit from "npm:@pdf-lib/fontkit@1.1.1";
import * as XLSX from "npm:xlsx@0.18.5/xlsx.mjs";
import { readBook, dashRows } from "./payables_xlsx.js"; // the same file as in gid-files (copied when deploying)
import "./parts.js";
import "./facts.js";
import "./slides.js";
import "./document.js";
import "./short.js";

const G = globalThis as any, FACTS = G.GID_DAILY_FACTS, SLIDES = G.GID_DAILY_SLIDES, DOC = G.GID_DAILY_DOCUMENT, SHORT = G.GID_DAILY_SHORT, PARTS = G.GID_DAILY_PARTS;
const SB = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, ""), KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const APP_URL = Deno.env.get("GID_APP_URL") ?? "https://gidmgmt.github.io/GID-MANAGEMENT/", ORIGIN = new URL(APP_URL).origin;
const db = createClient(SB, KEY, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Headers": "content-type, x-gid-session, authorization, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json" } });
const DRIVE = "https://www.googleapis.com/drive/v3/files/", MAX = 44 * 1024 * 1024;

async function rpc(name: string, args: Record<string, unknown>) { const { data, error } = await db.rpc(name, args); if (error) throw new Error(name + ": " + error.message); return data as any; }
const setting = async (key: string) => String((await rpc("gid_files_get", { p_key: key })) || "").trim();

let TOK = { v: "", exp: 0 };
async function drive(path: string) {
  if (TOK.exp < Date.now()) {
    const refresh = await setting("gdrive_refresh"); if (!refresh) throw new Error("Google Drive is not connected.");
    const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: Deno.env.get("GOOGLE_CLIENT_ID") ?? "", client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET") ?? "", grant_type: "refresh_token", refresh_token: refresh }) });
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.access_token) throw new Error("Google Drive sign-in failed: " + (j.error || r.status));
    TOK = { v: j.access_token, exp: Date.now() + (Number(j.expires_in || 3600) - 120) * 1000 };
  }
  return await fetch(DRIVE + path, { headers: { authorization: "Bearer " + TOK.v }, signal: AbortSignal.timeout(30000) });
}
// a photo by its saved reference: only our own stores (Google Drive, Supabase storage), never another address
async function photo(ref: string): Promise<Uint8Array | null> {
  if (ref.startsWith("gd:")) { const r = await drive(encodeURIComponent(ref.slice(3)) + "?alt=media"); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; }
  const pub = SB + "/storage/v1/object/public/gid-demo-files/";
  if (ref.startsWith(pub)) { const { data } = await db.storage.from("gid-demo-files").download(decodeURIComponent(ref.slice(pub.length).split(/[?#]/)[0])); return data ? new Uint8Array(await data.arrayBuffer()) : null; }
  return null;
}

// ---------- the facts ----------
// every table the report reads, page by page (the server gives at most 1000 rows at a time); old site reports are not needed
const TABLES = ["staff", "projects", "project_members", "holidays", "requests", "daily_reports", "plan_versions", "variations", "sub_contracts", "subcontractors", "sub_payments", "documents", "claims", "invoices",
  "purchase_orders", "suppliers", "cost_lines", "stock_items", "stores", "stock_moves", "tasks", "defects", "inspections", "safety", "site_visits", "events", "site_forms"];
async function rows(t: string, now: string) {
  const out: any[] = [];
  for (let at = 0; at < 50000; at += 1000) {
    let q = db.from(t).select("*").order("id").range(at, at + 999);
    if (t === "daily_reports") q = q.gte("report_date", new Date(Date.parse(now) - 15 * 864e5).toISOString().slice(0, 10));
    const { data, error } = await q; if (error) throw new Error(t + ": " + error.message);
    out.push(...(data || [])); if ((data || []).length < 1000) break;
  }
  return out;
}
async function bills(codes: string[]) { // the GID Payables Google Sheet; a problem there never stops the report
  try {
    const id = JSON.parse((await setting("payables_sheet")) || "{}").id; if (!id) return null;
    const r = await drive(encodeURIComponent(id) + "/export?mimeType=" + encodeURIComponent("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")); if (!r.ok) throw new Error("sheet " + r.status);
    return dashRows(readBook({ XLSX }, new Uint8Array(await r.arrayBuffer()), codes).rows);
  } catch (e) { console.error("payables sheet not read", String((e as Error)?.message || e).slice(0, 200)); return null; }
}
async function collect(active: string[]) {
  const now = new Date().toISOString(), T: any = {};
  await Promise.all(TABLES.map(async (t) => { T[t] = await rows(t, now); }));
  const codes = T.projects.filter((p: any) => !p.removed_at && p.status !== "Removed").map((p: any) => String(p.code || "").trim()).filter(Boolean);
  return PARTS.pick(FACTS(T, { now, active, bills: await bills(codes) }), await choice(), "any");
}
// what the MD or the System Admin ticked in Settings → Daily report (nothing saved = everything)
async function choice() { const { data, error } = await db.from("app_settings").select("value").eq("key", "daily_report").limit(1).maybeSingle(); if (error) throw new Error("app_settings: " + error.message); return (data && (data as any).value) || {}; }
const NAME: Record<string, string> = { s: "", d: "Full-Document-", p: "Presentation-" };

// ---------- the PDF ----------
async function makePdf(all: any, kind: string) {
  const rep = PARTS.pick(all, await choice(), kind);
  const get = async (p: string) => { const r = await fetch(APP_URL + p, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(p + " " + r.status); return new Uint8Array(await r.arrayBuffer()); };
  const [k400, j400, j600, j700, j800, logo, mark] = await Promise.all(["fonts/krasar-400.ttf", "fonts/plus-jakarta-sans-400.woff", "fonts/plus-jakarta-sans-600.woff", "fonts/plus-jakarta-sans-700.woff", "fonts/plus-jakarta-sans-800.woff", "img/logo-landscape.png", "img/logo-mark.png"].map(get));
  const files: any = { logo: { bytes: logo }, mark: { bytes: mark } }, list = kind === "s" ? SHORT.photos(rep) : rep.photos.flatMap((g: any) => g.photos); let at = 0, total = 0, lost = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (at < list.length) { const p = list[at++]; let b = null; for (let i = 0; i < 2 && !b; i++) b = await photo(p.ref).catch(() => null);
    const s = SLIDES.sizeOf(b); if (b && s && total + b.length < MAX) { total += b.length; files[p.ref] = { bytes: b }; p.s = s; } else lost++; } }));
  const tools = { PDFLib, fontkit: (fontkit as any).default || fontkit, fonts: { k400, j400, j600, j700, j800 } }, kit = SLIDES.textKit(tools), pages = kind === "s" ? SHORT(rep, kit.measure) : kind === "d" ? DOC(rep, kit.measure) : SLIDES.build(rep, kit.measure);
  return { pdf: await SLIDES.pdf(tools, pages, files, kit), lost, rep };
}

// ---------- Telegram ----------
const h = (t: unknown) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function caption(rep: any, kind: string, summary: boolean) {
  let t = "📊 <b>Daily report" + (kind === "s" ? "" : kind === "d" ? " · full document" : " · presentation") + "</b>\n" + h(SLIDES.longDate(rep.day)) + "\n";
  if (kind === "s") { // the day in one line, then who has to do what
    if (!rep.off?.short) t += "\n<b>" + h(SHORT.headline(rep)) + "</b>\n";
    SHORT.actions(rep).slice(0, 5).forEach((a: any, i: number) => { const l = "\n" + (i + 1) + ". " + h(a.t) + (a.who ? " (" + h(a.who) + ")" : ""); if ((t + l).length <= 980) t += l; }); return t;
  }
  if (summary) for (const s of rep.short) { const l = "\n• " + h(s.t); if ((t + l).length > 980) break; t += l; } // Telegram allows 1024 characters
  return t;
}
async function sendDoc(bot: string, chat: string, rep: any, file: Uint8Array | string, kind: string, summary: boolean) {
  const f = new FormData(); f.set("chat_id", chat); f.set("caption", caption(rep, kind, summary)); f.set("parse_mode", "HTML");
  f.set("reply_markup", JSON.stringify({ inline_keyboard: [[{ text: "Open in GID", url: APP_URL + "#open=exec_reports:der-" + rep.day }]] }));
  if (typeof file === "string") f.set("document", file); else f.set("document", new Blob([file], { type: "application/pdf" }), "GID-Daily-Report-" + NAME[kind] + rep.day + ".pdf");
  const r = await fetch("https://api.telegram.org/bot" + bot + "/sendDocument", { method: "POST", body: f, signal: AbortSignal.timeout(90000) }), j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(String(j.description || r.status));
  return String(j.result?.document?.file_id || "");
}
async function saved(id: string) { const { data, error } = await db.from("exec_reports").select("data").eq("id", id).maybeSingle(); if (error) throw error; return data && (data as any).data; }

async function run(hook: string, job: any) {
  const id = "der-" + job.day;
  if (!(await saved(id))) {
    const rep = await collect(job.active);
    const { error } = await db.from("exec_reports").insert({ id, day: job.day, made_at: rep.made, data: rep }); if (error && error.code !== "23505") throw error;
  }
  await chat(hook, id).catch((e) => console.error("chat", String(e?.message || e).slice(0, 200))); // a chat problem never stops Telegram
  await callSend(hook, 0);
}
// the same report as a card in the GID Chat group "Daily executive report" (Settings → Daily report; one message a day)
async function chat(hook: string, id: string) {
  const cfg = await choice(); if (cfg.chat === false) return;
  const all = await saved(id), rep = PARTS.pick(all, cfg, PARTS.files(cfg)[0]);
  await rpc("gid_exec_chat", { p_hook: hook, p_day: rep.day, p_label: "Daily executive report · " + SLIDES.longDate(rep.day), p_body: rep.short.map((s: any) => "• " + s.t).join("\n") });
}
async function callSend(hook: string, n: number) { const r = await fetch(SB + "/functions/v1/gid-daily/send", { method: "POST", headers: { "content-type": "application/json", "x-gid-hook": hook }, body: JSON.stringify({ n }) }); await r.body?.cancel(); }
// one PDF per call: two PDFs with all photos are too much work for one
async function sendAll(hook: string, n: number) {
  const list = PARTS.files(await choice()); if (!list[n]) return;
  try { await sendFile(hook, list[n], n === 0); } finally { if (list[n + 1]) await callSend(hook, n + 1); }
}
async function sendFile(hook: string, kind: string, first: boolean) {
  const job = await rpc("gid_exec_job", { p_hook: hook, p_file: kind }); if (!job?.ok) return;
  const id = "der-" + job.day, rep = await saved(id); if (!rep || !job.to.length) return;
  const bot = await setting("telegram_bot_token"), linked = job.to.filter((p: any) => p.chat); let file: Uint8Array | string = "", bad = "", view: any = rep;
  if (bot && linked.length) try { const m = await makePdf(rep, kind); file = m.pdf; view = m.rep; await db.from("exec_reports").update({ data: rep }).eq("id", id); if (m.lost) console.warn(m.lost + " photos not found"); } catch (e) { bad = "PDF: " + String((e as Error)?.message || e); console.error(bad); }
  for (const p of job.to) {
    if (!(await rpc("gid_exec_claim", { p_hook: hook, p_day: job.day, p_staff: p.id, p_file: kind }))) continue;
    let ok = false, note = p.chat ? bad : "no Telegram";
    if (p.chat && file) try { const f = await sendDoc(bot, p.chat, view, file, kind, first); if (f) file = f; ok = true; } catch (e) { note = "Telegram: " + String((e as Error)?.message || e); }
    // in the app for everybody, one time; a normal alert only for people who did not get the first PDF
    if (first) await db.from("notifications").upsert({ id: id + "-" + p.id, to_id: p.id, actor_id: p.id, title: "Daily executive report", title_km: "របាយការណ៍ប្រតិបត្តិប្រចាំថ្ងៃ", body: SLIDES.longDate(rep.day), body_km: SLIDES.longDate(rep.day),
      tbl: "exec_reports", record_id: id, kind: "info", module: "exec", read: false, at: new Date().toISOString(), silent: ok }, { onConflict: "id", ignoreDuplicates: true });
    await rpc("gid_exec_done", { p_hook: hook, p_day: job.day, p_staff: p.id, p_file: kind, p_ok: ok, p_note: note });
  }
}
async function sendMine(id: string, me: any, kind: string) {
  const rep = await saved(id), bot = await setting("telegram_bot_token"); if (!rep || !bot || !me.chat) return;
  const m = await makePdf(rep, kind); await sendDoc(bot, me.chat, m.rep, m.pdf, kind, true);
}

const later = (p: Promise<unknown>) => G.EdgeRuntime.waitUntil(p.catch((e: any) => console.error("gid-daily", String(e?.message || e).slice(0, 300))));
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const route = new URL(req.url).pathname.replace(/^.*\/gid-daily/, "") || "/"; if (req.method !== "POST") return json({ ok: false }, 404);
  try {
    if (route === "/run" || route === "/send") {
      const hook = req.headers.get("x-gid-hook") || ""; if (hook.length < 32) return json({ ok: false }, 401);
      const job = await rpc("gid_exec_job", { p_hook: hook, p_file: "" }); if (!job?.ok) return json({ ok: false }, 401);
      const n = Number((await req.json().catch(() => ({}))).n) || 0; later(route === "/run" ? run(hook, job) : sendAll(hook, n)); return json({ ok: true });
    }
    if (route === "/now" || route === "/mine") {
      const me = await rpc("gid_exec_me", { p_token: req.headers.get("x-gid-session") || "", p_send: false, p_file: "" }); if (!me?.ok) return json({ ok: false, message: "You do not have access to this page." }, 403);
      if (route === "/now") return json({ ok: true, report: await collect(me.active) });
      const ask = await req.json().catch(() => ({})), id = String(ask.id || ""), kind = ["s", "d"].includes(ask.file) ? ask.file : "p"; if (!/^der-\d{4}-\d\d-\d\d$/.test(id) || !(await saved(id))) return json({ ok: false, message: "This report was not found." }, 404);
      if (!me.chat) return json({ ok: false, message: "Link your Telegram first: Alerts → Settings." }, 409);
      if ((await rpc("gid_exec_me", { p_token: req.headers.get("x-gid-session") || "", p_send: true, p_file: kind })).wait) return json({ ok: false, message: "This report was sent to your Telegram a moment ago." }, 429);
      later(sendMine(id, me, kind)); return json({ ok: true });
    }
  } catch (e) { console.error("gid-daily", route, String((e as Error)?.message || e).slice(0, 300)); return json({ ok: false, message: "The report could not be read. Try again." }, 500); }
  return json({ ok: false }, 404);
});
