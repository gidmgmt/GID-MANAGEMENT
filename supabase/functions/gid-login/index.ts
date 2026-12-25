// GID Management System · v131: sign in with Google or Telegram. Runs as the Supabase Edge Function "gid-login".
//
// Deploy with the JWT check OFF (verify_jwt = false): people who are not signed in yet call it.
// Secrets: set by Jack in Supabase → Edge Functions → Secrets, NEVER in a file or a chat (steps: docs/GOOGLE-TELEGRAM-SIGNIN.md):
//   LOGIN_GOOGLE_ID / LOGIN_GOOGLE_SECRET       a Google OAuth client of its own (not the one of Google Drive)
//   LOGIN_TELEGRAM_ID / LOGIN_TELEGRAM_SECRET   from @BotFather → the bot → Login Widget
// A button shows only when both values of its provider are set. Supabase provides SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
//
// Routes:
//   GET  /config    { redirect, google: {id, auth, scope} | null, telegram: ... | null }: nothing secret
//   POST /exchange  { provider, code, verifier, nonce } → { ok, ticket }: asks Google / Telegram who this is, checks the signed answer and
//                   gives a ticket (15 minutes, once). The ticket opens nothing by itself: the database decides (update-v131.sql).
import { createClient } from "npm:@supabase/supabase-js@2";
import { PROVIDERS, checkIdToken, personOf, tokenRequest } from "./oidc.js";

const APP_ORIGIN = "https://gidmgmt.github.io", REDIRECT = APP_ORIGIN + "/GID-MANAGEMENT/";
const CORS = { "Access-Control-Allow-Origin": APP_ORIGIN, "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Vary": "Origin" };
const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
const creds = (p: string) => { const k = "LOGIN_" + p.toUpperCase(), id = (Deno.env.get(k + "_ID") ?? "").trim(), secret = (Deno.env.get(k + "_SECRET") ?? "").trim(); return id && secret ? { id, secret } : null; };

const KEYS: Record<string, { at: number; keys: unknown[] }> = {};
async function keysOf(p: string, fresh = false) {
  const k = KEYS[p]; if (k && !fresh && Date.now() - k.at < 3600000) return k.keys;
  const r = await fetch((PROVIDERS as any)[p].jwks, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error("jwks " + r.status);
  KEYS[p] = { at: Date.now(), keys: (await r.json()).keys || [] }; return KEYS[p].keys;
}

async function exchange(b: any) {
  const p = String(b?.provider || ""), prov = Object.hasOwn(PROVIDERS, p) ? (PROVIDERS as any)[p] : null, c = prov && creds(p);
  if (!c) return json({ ok: false, error: "off" }, 400);
  const code = String(b.code || ""), verifier = String(b.verifier || ""), nonce = String(b.nonce || "");
  if (!code || code.length > 2000 || !/^[\w.~-]{43,128}$/.test(verifier) || nonce.length < 20) return json({ ok: false, error: "bad" }, 400);
  const r = await fetch(prov.token, { ...tokenRequest(p, c.id, c.secret, code, verifier, REDIRECT), signal: AbortSignal.timeout(10000) });
  const t = await r.json().catch(() => ({}));
  if (!r.ok || !t.id_token) { console.warn("login exchange", p, r.status, String(t.error || "").slice(0, 60)); return json({ ok: false, error: "refused" }, 400); }
  const opt = { iss: prov.iss, aud: c.id, nonce, nonceRequired: p === "google" };
  let claims;
  try { claims = await checkIdToken(t.id_token, await keysOf(p), opt); }
  catch (e) { if ((e as Error).message !== "kid") throw e; claims = await checkIdToken(t.id_token, await keysOf(p, true), opt); }   // new keys since the last look
  const w = personOf(p, claims);
  const { data, error } = await db.rpc("gid_oauth_ticket", { p_provider: p, p_subject: w.subject, p_label: w.label, p_name: w.name, p_email: w.email, p_phone: w.phone });
  if (error || !data) throw new Error("ticket " + (error?.message || ""));
  return json({ ok: true, ticket: data });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const path = new URL(req.url).pathname.replace(/^.*\/gid-login/, "").replace(/\/$/, "");
  try {
    if (req.method === "GET" && path === "/config") {
      const one = (p: string) => { const c = creds(p); return c ? { id: c.id, auth: (PROVIDERS as any)[p].auth, scope: (PROVIDERS as any)[p].scope } : null; };
      return json({ redirect: REDIRECT, google: one("google"), telegram: one("telegram") });
    }
    if (req.method === "POST" && path === "/exchange") return await exchange(await req.json().catch(() => ({})));
    return json({ ok: false, error: "not_found" }, 404);
  } catch (e) {
    console.warn("login error", String((e as Error)?.message || e).slice(0, 160));   // never a code, a token or a name
    return json({ ok: false, error: "server" }, 500);
  }
});
