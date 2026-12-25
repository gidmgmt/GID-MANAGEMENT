// GID Management System · v136: sends the sign-in code by email. Runs as the Supabase Edge Function "gid-mail".
//   - Deploy with the JWT check OFF. Only the database calls it (pg_net), with the header x-gid-hook = private.settings mail_hook_secret.
//   - Secrets (Supabase → Edge Functions → Secrets): MAIL_USER = the Gmail address made for GID, MAIL_PASS = its 16-letter app password.
//   - Gmail over port 465 (Supabase blocks 25 and 587). Never logs an address or a code.
// Routes (POST): /send { to, code, kind, info, at } → one email   ·   /check → signs in to Gmail, sends nothing
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.10.1";
import { letter, readJob } from "./mail.js";

const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
const USER = (Deno.env.get("MAIL_USER") ?? "").trim(), PASS = (Deno.env.get("MAIL_PASS") ?? "").replace(/\s+/g, "");
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const box = () => nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: USER, pass: PASS }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000 });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);
  const { data: good, error } = await db.rpc("gid_mail_hook", { p_hook: req.headers.get("x-gid-hook") ?? "" });
  if (error || good !== true) return json({ ok: false, error: "hook" }, 401);
  if (!USER || !PASS) return json({ ok: false, error: "no_secrets" }, 503);
  const path = new URL(req.url).pathname.split("/").pop();
  try {
    if (path === "check") { await box().verify(); return json({ ok: true }); }
    if (path !== "send") return json({ ok: false, error: "path" }, 404);
    const job = readJob(await req.json().catch(() => null));
    if (!job) return json({ ok: false, error: "bad" }, 400);
    await box().sendMail({ from: { name: "GID Management", address: USER }, to: job.to, ...letter(job) });
    return json({ ok: true });
  } catch (e) {
    const x = e as { code?: string; responseCode?: number };
    console.error("mail failed", x?.code ?? "?", x?.responseCode ?? "");
    return json({ ok: false, error: "smtp", code: x?.code ?? "", smtp: x?.responseCode ?? 0 }, 502);
  }
});
