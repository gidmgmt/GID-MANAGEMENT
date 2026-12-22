// GID Management System · v112 Web Push helpers (pure functions, no secrets in this file).
// Uses only WebCrypto (globalThis.crypto.subtle), so the same file runs in Supabase Edge (Deno) and in Node 18+ for tests.
//   - RFC 8291 message encryption, "aes128gcm" content coding (one record)
//   - RFC 8292 VAPID (JWT signed with ES256)
//   - buildPayload(): the JSON the service worker shows (title, body, url, tag, n)
// Written by hand instead of npm:web-push because web-push depends on Node's crypto/https layers; this has no dependencies.

const te = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;

export function b64u(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unb64u(str) {
  let s = String(str || "").trim().replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (!/^[A-Za-z0-9+/]*$/.test(s)) throw new Error("bad_base64");
  while (s.length % 4) s += "=";
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function concat(...parts) {
  const len = parts.reduce((a, p) => a + p.length, 0), out = new Uint8Array(len);
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
async function hmac(key, data) {
  const k = await subtle().importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await subtle().sign("HMAC", k, data));
}

// Only real browser push services (same list as private.gid_push_endpoint_ok in update-v112.sql): the helper never posts anywhere else.
const PUSH_HOST = /^([a-z0-9-]+\.)*(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
export function isPushEndpoint(endpoint) {
  try {
    const s = String(endpoint || "");
    if (s.length >= 1000) return false;
    const u = new URL(s);
    return u.protocol === "https:" && (u.port === "" || u.port === "443") && !u.username && !u.password && PUSH_HOST.test(u.hostname);
  } catch (_) { return false; }
}

// ---------- VAPID keys ----------
// public = uncompressed P-256 point (65 bytes) base64url; private = the 32-byte "d" base64url
export async function generateVapidKeys() {
  const kp = await subtle().generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = new Uint8Array(await subtle().exportKey("raw", kp.publicKey));
  const jwk = await subtle().exportKey("jwk", kp.privateKey);
  return { publicKey: b64u(pub), privateKey: jwk.d };
}
async function vapidSigningKey(publicKey, privateKey) {
  const pub = unb64u(publicKey);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error("bad_vapid_public");
  const jwk = { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)), d: privateKey, ext: true };
  return subtle().importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}
// Authorization header value for one push service (aud = the endpoint's origin), valid 12 hours
export async function vapidAuth(endpoint, publicKey, privateKey, subject, nowSec) {
  const now = Math.floor(nowSec ?? Date.now() / 1000);
  const head = b64u(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: now + 12 * 3600, sub: subject })));
  const key = await vapidSigningKey(publicKey, privateKey);
  const sig = new Uint8Array(await subtle().sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(head + "." + claims)));
  return "vapid t=" + head + "." + claims + "." + b64u(sig) + ", k=" + publicKey;
}

// ---------- RFC 8291 aes128gcm ----------
// p256dh / auth = the browser subscription keys (base64url). opts.salt / opts.serverKeys only for tests.
export async function encryptPayload(p256dh, auth, plaintext, opts = {}) {
  const ua = unb64u(p256dh), secret = unb64u(auth);
  if (ua.length !== 65 || ua[0] !== 4) throw new Error("bad_p256dh");
  if (secret.length !== 16) throw new Error("bad_auth");
  const data = typeof plaintext === "string" ? te.encode(plaintext) : plaintext;
  if (data.length > 3000) throw new Error("payload_too_big");
  const as = opts.serverKeys || await subtle().generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await subtle().exportKey("raw", as.publicKey));
  const uaKey = await subtle().importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await subtle().deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  const prkKey = await hmac(secret, ecdh);
  const ikm = await hmac(prkKey, concat(te.encode("WebPush: info\0"), ua, asPub, new Uint8Array([1])));
  const salt = opts.salt || globalThis.crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(te.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(te.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const key = await subtle().importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, key, concat(data, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 0x10, 0]); // record size 4096
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

// ---------- what the phone / computer shows ----------
const oneLine = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
export function clip(s, max) { const a = Array.from(oneLine(s)); return a.length <= max ? a.join("") : a.slice(0, max - 1).join("") + "…"; }

// n = the notification row; badge = unread count for the app icon. English only (the app language is not known on the server).
export function buildPayload(n, badge) {
  const tbl = oneLine(n && n.tbl), rid = oneLine(n && n.record_id);
  return {
    title: clip(n && n.title, 100) || "GID",
    body: clip(n && n.body, 180),
    url: tbl === "chat_messages" && rid ? "#chat/" + encodeURIComponent(rid) : "#notifications",
    tag: clip(tbl ? tbl + ":" + rid : "gid:" + oneLine(n && n.id), 120),
    n: Math.max(0, Math.floor(Number(badge) || 0)),
  };
}
export const urgencyOf = (n) => (n && (n.kind === "chat" || n.kind === "action" || n.tbl === "chat_messages") ? "high" : "normal");

// The whole HTTP request for one subscription { endpoint, p256dh, auth }
export async function pushRequest(sub, payload, vapid, opts = {}) {
  if (!isPushEndpoint(sub.endpoint)) throw new Error("bad_endpoint");
  const body = await encryptPayload(sub.p256dh, sub.auth, JSON.stringify(payload));
  return {
    url: sub.endpoint,
    init: {
      method: "POST",
      body,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Encoding": "aes128gcm",
        "TTL": String(opts.ttl ?? 86400),
        "Urgency": opts.urgency || "normal",
        "Authorization": await vapidAuth(sub.endpoint, vapid.publicKey, vapid.privateKey, vapid.subject),
      },
    },
  };
}
