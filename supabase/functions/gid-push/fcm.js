// GID Management System · v116 Firebase Cloud Messaging sender for GID's own Android app 3.0 (no secrets in this file).
// The service account comes from the Edge Function secret FCM_SERVICE_ACCOUNT (the JSON file from Firebase → Project settings
// → Service accounts). An OAuth access token is made from it (JWT signed RS256 with WebCrypto) and kept for 50 minutes.
// Endpoints in push_subscriptions look like "fcmapp:<token>".

const te = new TextEncoder();
const b64u = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uStr = (s) => b64u(te.encode(s));

export const isAppEndpoint = (e) => /^fcmapp:[A-Za-z0-9_:-]{100,400}$/.test(String(e || ""));

export function readServiceAccount(raw) {
  try {
    const sa = JSON.parse(String(raw || ""));
    if (sa && sa.client_email && sa.private_key && sa.project_id) return sa;
  } catch (_) { /* not set or broken */ }
  return null;
}

function pemToDer(pem) {
  const body = String(pem).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const bin = atob(body), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let cached = { token: "", until: 0, email: "" };
export async function accessToken(sa, fetchFn = fetch, nowSec = Math.floor(Date.now() / 1000)) {
  if (cached.token && cached.email === sa.client_email && cached.until > nowSec + 60) return cached.token;
  const head = b64uStr(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64uStr(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: nowSec, exp: nowSec + 3600,
  }));
  const key = await crypto.subtle.importKey("pkcs8", pemToDer(sa.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, te.encode(head + "." + claims)));
  const res = await fetchFn("https://oauth2.googleapis.com/token", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=" + encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer") + "&assertion=" + head + "." + claims + "." + b64u(sig),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error("fcm_auth " + res.status);
  cached = { token: j.access_token, until: nowSec + Math.min(3000, Number(j.expires_in) || 3000), email: sa.client_email };
  return cached.token;
}

// payload {title, body, url, tag, n, test} → one FCM data message. Returns "ok" | "gone" | "failed:<why>"
export async function sendApp(sa, endpoint, payload, urgency, fetchFn = fetch) {
  if (!isAppEndpoint(endpoint)) return "gone";
  const token = endpoint.slice(7);
  const data = {};
  for (const [k, v] of Object.entries(payload || {})) if (v !== undefined && v !== null) data[k] = String(v).slice(0, 1000);
  const msg = { message: { token, data, android: { priority: urgency === "high" ? "HIGH" : "NORMAL", ttl: "86400s" } } };
  const at = await accessToken(sa, fetchFn);
  const res = await fetchFn("https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(sa.project_id) + "/messages:send", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "content-type": "application/json", authorization: "Bearer " + at },
    body: JSON.stringify(msg),
  });
  if (res.ok) { await res.body?.cancel(); return "ok"; }
  const j = await res.json().catch(() => ({}));
  const code = String((j && j.error && (j.error.status || "")) || "");
  const detail = JSON.stringify((j && j.error && j.error.details) || []);
  if (res.status === 404 || code === "NOT_FOUND" || /UNREGISTERED/.test(detail)) return "gone";
  if (res.status === 400 && /registration token/i.test(String(j?.error?.message || ""))) return "gone";
  return "failed:" + res.status + " " + code;
}
