// v131: the checks of "Sign in with Google / Telegram" (OpenID Connect, authorization code + PKCE). No Deno parts: tested by tests/test_v131_oidc.mjs.
export const PROVIDERS = {
  google: { auth: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", jwks: "https://www.googleapis.com/oauth2/v3/certs", iss: ["https://accounts.google.com", "accounts.google.com"], scope: "openid email profile" },
  telegram: { auth: "https://oauth.telegram.org/auth", token: "https://oauth.telegram.org/token", jwks: "https://oauth.telegram.org/.well-known/jwks.json", iss: ["https://oauth.telegram.org"], scope: "openid profile phone" },
};
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const part = (s) => JSON.parse(new TextDecoder().decode(b64(s)));
const ALG = {
  RS256: [{ name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, { name: "RSASSA-PKCS1-v1_5" }],
  ES256: [{ name: "ECDSA", namedCurve: "P-256" }, { name: "ECDSA", hash: "SHA-256" }],
};

// The claims of a genuine, fresh id token meant for this app and this sign-in; anything else throws
export async function checkIdToken(token, keys, o) {
  const p = String(token || "").split("."); if (p.length !== 3) throw new Error("token");
  const h = part(p[0]), c = part(p[1]), alg = Object.hasOwn(ALG, h.alg) ? ALG[h.alg] : null;
  if (!alg) throw new Error("alg");
  const jwk = (keys || []).find((k) => k.kid === h.kid && (!k.alg || k.alg === h.alg)); if (!jwk) throw new Error("kid");
  const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, crv: jwk.crv, x: jwk.x, y: jwk.y }, alg[0], false, ["verify"]);
  if (!await crypto.subtle.verify(alg[1], key, b64(p[2]), new TextEncoder().encode(p[0] + "." + p[1]))) throw new Error("signature");
  const now = Math.floor((o.now ?? Date.now()) / 1000);
  if (!o.iss.includes(c.iss)) throw new Error("iss");
  if (Array.isArray(c.aud) ? !(c.aud.length === 1 && String(c.aud[0]) === String(o.aud)) : String(c.aud) !== String(o.aud)) throw new Error("aud");
  if (!(Number(c.exp) > now - 60) || Number(c.iat) > now + 300) throw new Error("time");
  if (c.nonce !== undefined || o.nonceRequired) { if (!o.nonce || c.nonce !== o.nonce) throw new Error("nonce"); }
  if (!c.sub) throw new Error("sub");
  return c;
}

// What GID keeps: the fixed id, a line to show, the name; the email only when Google checked it
export function personOf(provider, c) {
  const name = String(c.name || "").trim();
  if (provider === "google") {
    const email = c.email && (c.email_verified === true || c.email_verified === "true") ? String(c.email).toLowerCase() : "";
    return { subject: String(c.sub), label: email || name || "Google", name, email, phone: "" };
  }
  const digits = String(c.phone_number || "").replace(/\D/g, "");
  return { subject: String(c.sub), label: name || (c.preferred_username ? "@" + c.preferred_username : "Telegram"), name, email: "", phone: digits ? "+" + digits : "" };
}

export function tokenRequest(provider, id, secret, code, verifier, redirect) {
  const body = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirect, client_id: id, code_verifier: verifier });
  const headers = { "content-type": "application/x-www-form-urlencoded" };
  if (provider === "telegram") headers.authorization = "Basic " + btoa(id + ":" + secret); else body.set("client_secret", secret);
  return { method: "POST", headers, body };
}
