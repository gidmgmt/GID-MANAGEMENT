// v112 Web Push: pure logic test of supabase/functions/gid-push/webpush.js (no network, no keys from anywhere: all made here).
// Run: node tests/test_v112_push.mjs   (Node 18+, no packages needed)
// Checks: the payload JSON, the push-service allow list, the aes128gcm message decrypts with an independent receiver
// written with node:crypto (RFC 8291), and the VAPID JWT verifies with the public key (RFC 8292).
import crypto from "node:crypto";
import { buildPayload, urgencyOf, isPushEndpoint, encryptPayload, vapidAuth, generateVapidKeys, pushRequest, b64u, unb64u, clip } from "../supabase/functions/gid-push/webpush.js";

let fails = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };

// ---------- payload ----------
{
  const p = buildPayload({ id: "n1", title: "💬 Sok Dara · Orchid", body: "x".repeat(400), tbl: "chat_messages", record_id: "cr-p1", kind: "chat" }, 7);
  ok(p.url === "#chat/cr-p1", "chat url = #chat/<room>");
  ok(p.tag === "chat_messages:cr-p1", "tag = tbl:record_id");
  ok(Array.from(p.body).length === 180 && p.body.endsWith("…"), "body cut to 180 characters");
  ok(p.n === 7 && p.title === "💬 Sok Dara · Orchid", "badge number and title kept");
  ok(JSON.stringify(Object.keys(p)) === JSON.stringify(["title", "body", "url", "tag", "n"]), "payload has exactly title, body, url, tag, n");
  const q = buildPayload({ id: "n2", title: "Material request MR-0001 waits for you", body: "Line1\nLine2", tbl: "requests", record_id: "r9", kind: "action" }, -3);
  ok(q.url === "#notifications" && q.tag === "requests:r9" && q.body === "Line1 Line2" && q.n === 0, "other tables → #notifications, body on one line, badge never negative");
  const e = buildPayload({ id: "n3", title: "", body: null }, "x");
  ok(e.title === "GID" && e.body === "" && e.tag === "gid:n3" && e.n === 0, "empty row → safe defaults");
  ok(buildPayload({ title: "a", tbl: "chat_messages", record_id: "a b/c" }, 1).url === "#chat/a%20b%2Fc", "room id is URL-encoded");
  ok(urgencyOf({ kind: "chat" }) === "high" && urgencyOf({ kind: "action" }) === "high" && urgencyOf({ kind: "info" }) === "normal", "urgency high for chat / approvals");
  ok(Array.from(clip("ក".repeat(200), 180)).length === 180, "Khmer text cut by characters");
}

// ---------- endpoints ----------
{
  const good = ["https://fcm.googleapis.com/fcm/send/abc", "https://updates.push.services.mozilla.com/wpush/v2/abc", "https://web.push.apple.com/QAbc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc"];
  const bad = ["http://fcm.googleapis.com/fcm/send/abc", "https://evil.example.com/x", "https://fcm.googleapis.com.evil.com/x", "https://user:pw@fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x", "https://localhost/x", "https://bsqbdfpgsrsostronjyv.supabase.co/rest/v1/x", "https://fcm.googleapis.com/" + "a".repeat(1000), "", null];
  ok(good.every(isPushEndpoint), "real push services accepted");
  ok(bad.every((u) => !isPushEndpoint(u)), "other addresses refused");
}

// ---------- RFC 8291: decrypt with an independent receiver ----------
function receiverDecrypt(body, uaEcdh, authSecret) {
  const salt = body.subarray(0, 16), rs = body.readUInt32BE(16), idlen = body[20], keyid = body.subarray(21, 21 + idlen), ct = body.subarray(21 + idlen);
  const uaPub = uaEcdh.getPublicKey();
  const ecdh = uaEcdh.computeSecret(keyid);
  const h = (k, d) => crypto.createHmac("sha256", k).update(d).digest();
  const ikm = h(h(authSecret, ecdh), Buffer.concat([Buffer.from("WebPush: info\0"), uaPub, keyid, Buffer.from([1])]));
  const prk = h(salt, ikm);
  const cek = h(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = h(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  const end = plain.lastIndexOf(2);
  return { rs, idlen, text: plain.subarray(0, end).toString("utf8"), pad: plain.subarray(end + 1) };
}
{
  const ua = crypto.createECDH("prime256v1"); ua.generateKeys();
  const auth = crypto.randomBytes(16);
  const msg = JSON.stringify(buildPayload({ title: "សួស្តី GID 🔔", body: "Leave request waits for you", tbl: "requests", record_id: "r1" }, 3));
  const enc = Buffer.from(await encryptPayload(b64u(ua.getPublicKey()), b64u(auth), msg));
  const r = receiverDecrypt(enc, ua, auth);
  ok(r.rs === 4096 && r.idlen === 65, "header: record size 4096, 65-byte server key");
  ok(r.text === msg && r.pad.every((b) => b === 0), "message decrypts to the same JSON (Khmer + emoji)");
  const enc2 = Buffer.from(await encryptPayload(b64u(ua.getPublicKey()), b64u(auth), msg));
  ok(!enc.equals(enc2), "each message uses a fresh key and salt");
  let threw = false; try { await encryptPayload("AAAA", b64u(auth), "x"); } catch (_) { threw = true; } ok(threw, "a broken browser key is refused");
  threw = false; try { await encryptPayload(b64u(ua.getPublicKey()), b64u(auth), "x".repeat(5000)); } catch (_) { threw = true; } ok(threw, "oversized message refused");
}

// ---------- RFC 8292: VAPID ----------
{
  const k = await generateVapidKeys();
  ok(unb64u(k.publicKey).length === 65 && unb64u(k.privateKey).length === 32, "VAPID keys: 65-byte public, 32-byte private");
  const now = 1_800_000_000;
  const h = await vapidAuth("https://fcm.googleapis.com/fcm/send/abc", k.publicKey, k.privateKey, "https://gidmgmt.github.io/GID-MANAGEMENT/", now);
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h);
  ok(!!m && m[4] === k.publicKey, "Authorization = vapid t=<jwt>, k=<public key>");
  const claims = JSON.parse(Buffer.from(unb64u(m[2])).toString());
  ok(claims.aud === "https://fcm.googleapis.com" && claims.exp === now + 43200 && claims.sub.startsWith("https://"), "claims: aud = push origin, exp 12 h, sub");
  const pub = unb64u(k.publicKey);
  const key = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) }, format: "jwk" });
  const good = crypto.verify("sha256", Buffer.from(m[1] + "." + m[2]), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(unb64u(m[3])));
  ok(good, "JWT signature verifies with the public key (ES256)");
  const other = await generateVapidKeys();
  const pub2 = unb64u(other.publicKey);
  const key2 = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64u(pub2.subarray(1, 33)), y: b64u(pub2.subarray(33)) }, format: "jwk" });
  ok(!crypto.verify("sha256", Buffer.from(m[1] + "." + m[2]), { key: key2, dsaEncoding: "ieee-p1363" }, Buffer.from(unb64u(m[3]))), "and not with another key");

  const ua = crypto.createECDH("prime256v1"); ua.generateKeys();
  const sub = { endpoint: "https://web.push.apple.com/QAbc", p256dh: b64u(ua.getPublicKey()), auth: b64u(crypto.randomBytes(16)) };
  const rq = await pushRequest(sub, { title: "t", body: "b", url: "#notifications", tag: "x:1", n: 1 }, { ...k, subject: "mailto:it@example.com" }, { ttl: 86400, urgency: "high" });
  const H = rq.init.headers;
  ok(rq.url === sub.endpoint && H.TTL === "86400" && H.Urgency === "high" && H["Content-Encoding"] === "aes128gcm" && H.Authorization.startsWith("vapid t="), "request headers: TTL, Urgency, aes128gcm, VAPID");
  let threw = false; try { await pushRequest({ ...sub, endpoint: "https://evil.example.com/x" }, {}, { ...k, subject: "x" }); } catch (_) { threw = true; }
  ok(threw, "pushRequest refuses a non-push address");
}

console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
