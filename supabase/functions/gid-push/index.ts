// GID Management System · v112 Web Push: pop-ups and the app icon number even when GID is closed.
// Runs as the Supabase Edge Function "gid-push".
//
// DEPLOY NOTES
//   - Deploy with the JWT check OFF (verify_jwt = false), e.g. `supabase functions deploy gid-push --no-verify-jwt`
//     or the connector's deploy_edge_function with verify_jwt false. The function checks the header x-gid-hook instead.
//   - No secrets to set: Supabase provides SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. The hook secret
//     (private.settings push_hook_secret) is made inside SQL by update-v112.sql and never shown. The VAPID keys are made by
//     /setup and kept in private.settings (vapid_public / vapid_private); the private key is never returned.
//   - Files: index.ts (this), webpush.js (pure encryption / VAPID / payload, tested by tests/test_v112_push.mjs).
//   - Not for browsers: no CORS headers. Only the database (pg_net) calls it.
//
// Routes (POST, header x-gid-hook required on both):
//   /setup  makes the VAPID key pair once if it is missing → { ok, created, public_key }
//   /send   { id: notification id } (sent by the trigger notifications_push) → Web Push to that person's live devices
//           payload { title, body (≤180), url ("#chat/<room>" or "#notifications"), tag ("<tbl>:<record_id>"), n (badge) }

import { createClient } from "npm:@supabase/supabase-js@2";
import { generateVapidKeys, buildPayload, urgencyOf, pushRequest, isPushEndpoint } from "./webpush.js";

const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SR_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const DEFAULT_SUBJECT = "https://gidmgmt.github.io/GID-MANAGEMENT/";
const db = createClient(SB_URL, SR_KEY, { auth: { persistSession: false } });

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const hostOf = (u: string) => { try { return new URL(u).hostname; } catch (_) { return "?"; } };

async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(name + ": " + error.message);
  return typeof data === "string" ? JSON.parse(data) : data;
}

async function setup(hook: string) {
  const st = await rpc("gid_push_setup_state", { p_hook: hook });
  if (!st?.ok) return json({ ok: false, error: "hook" }, 401);
  if (st.ready) return json({ ok: true, created: false, public_key: st.public_key });
  const k = await generateVapidKeys();
  const r = await rpc("gid_push_save_keys", { p_hook: hook, p_public: k.publicKey, p_private: k.privateKey });
  if (!r?.ok) return json({ ok: false, error: r?.error || "save" }, 500);
  return json({ ok: true, created: !!r.created, public_key: r.public_key });
}

async function send(hook: string, id: string) {
  const job = await rpc("gid_push_job", { p_hook: hook, p_id: id });
  if (!job?.ok) return json({ ok: false, error: job?.error || "hook" }, job?.error === "hook" ? 401 : 400);
  if (job.skip) return json({ ok: true, skip: job.skip });
  const payload = buildPayload(job.n, job.badge);
  const vapid = { publicKey: job.vapid_public, privateKey: job.vapid_private, subject: job.subject || DEFAULT_SUBJECT };
  const urgency = urgencyOf(job.n);
  const ok: string[] = [], gone: string[] = [], failed: string[] = [];
  await Promise.all((job.subs || []).map(async (s: { id: string; endpoint: string; p256dh: string; auth: string }) => {
    if (!isPushEndpoint(s.endpoint)) { gone.push(s.id); return; }
    try {
      const { url, init } = await pushRequest(s, payload, vapid, { ttl: 86400, urgency });
      const res = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(10000) });
      await res.body?.cancel();
      if (res.status >= 200 && res.status < 300) ok.push(s.id);
      else if (res.status === 404 || res.status === 410) gone.push(s.id);
      else { failed.push(s.id); console.warn("push refused", hostOf(s.endpoint), res.status); }
    } catch (e) {
      // a broken key in one subscription (bad_p256dh / bad_auth) will never work: switch it off; network errors are kept
      const m = String((e as Error)?.message || e);
      if (/^bad_(p256dh|auth|base64)/.test(m)) gone.push(s.id); else { failed.push(s.id); console.warn("push error", hostOf(s.endpoint), m); }
    }
  }));
  if (ok.length || gone.length) await rpc("gid_push_result", { p_hook: hook, p_ok: ok, p_gone: gone });
  return json({ ok: true, sent: ok.length, gone: gone.length, failed: failed.length });
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);
    const hook = (req.headers.get("x-gid-hook") || "").trim();
    if (hook.length < 32) return json({ ok: false, error: "hook" }, 401);
    const route = new URL(req.url).pathname.replace(/^.*\/gid-push/, "").replace(/\/+$/, "");
    if (route === "/setup") return await setup(hook);
    if (route === "/send") {
      let body: { id?: unknown } = {};
      try { body = await req.json(); } catch (_) { /* empty */ }
      const id = typeof body.id === "string" ? body.id.slice(0, 200) : "";
      if (!id) return json({ ok: false, error: "id" }, 400);
      return await send(hook, id);
    }
    return json({ ok: false, error: "route" }, 404);
  } catch (e) {
    console.error("gid-push", String((e as Error)?.message || e));
    return json({ ok: false, error: "server" }, 500);
  }
});
