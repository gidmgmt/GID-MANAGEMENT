// v116: Firebase sender for GID's own Android app (supabase/functions/gid-push/fcm.js), with a fake Google server.
// Run: node tests/test_v116_fcm.mjs
import { isAppEndpoint, readServiceAccount, sendApp, accessToken } from "../supabase/functions/gid-push/fcm.js";
let pass = 0, fail = 0; const ok = (c, n) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n); };
const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
const pem = "-----BEGIN PRIVATE KEY-----\n" + btoa(String.fromCharCode(...der)).match(/.{1,64}/g).join("\n") + "\n-----END PRIVATE KEY-----\n";
const sa = readServiceAccount(JSON.stringify({ client_email: "x@gid.iam.gserviceaccount.com", private_key: pem, project_id: "gid-management-6233e" }));
ok(sa && sa.project_id === "gid-management-6233e", "service account read");
ok(readServiceAccount("") === null && readServiceAccount("{bad") === null && readServiceAccount('{"a":1}') === null, "missing/broken secret → null");
const tok = "f".repeat(30) + ":APA91b" + "x".repeat(140);
ok(isAppEndpoint("fcmapp:" + tok) && !isAppEndpoint("fcmapp:short") && !isAppEndpoint("https://fcm.googleapis.com/x") && !isAppEndpoint("fcmapp:" + tok + " x"), "app endpoint check");
const calls = []; let mode = "ok";
const fake = async (url, init) => {
  calls.push({ url, init });
  if (url.startsWith("https://oauth2.googleapis.com/token")) {
    const a = new URLSearchParams(init.body).get("assertion").split(".");
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", kp.publicKey, Uint8Array.from(atob(a[2].replace(/-/g, "+").replace(/_/g, "/") + "==".slice(0, (4 - a[2].length % 4) % 4)), (c) => c.charCodeAt(0)), new TextEncoder().encode(a[0] + "." + a[1]));
    const claims = JSON.parse(atob(a[1].replace(/-/g, "+").replace(/_/g, "/")));
    return new Response(JSON.stringify(valid && claims.scope.includes("firebase.messaging") ? { access_token: "AT-1", expires_in: 3599 } : { error: "bad" }), { status: valid ? 200 : 400 });
  }
  if (mode === "gone") return new Response(JSON.stringify({ error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } }), { status: 404 });
  if (mode === "busy") return new Response(JSON.stringify({ error: { status: "UNAVAILABLE" } }), { status: 503 });
  return new Response("{}", { status: 200 });
};
const r1 = await sendApp(sa, "fcmapp:" + tok, { title: "GID test ✓", body: "Pop-ups work", url: "#notifications", tag: "gid-test:5", test: true, n: 3 }, "high", fake);
const send = calls.find((c) => c.url.includes("/messages:send"));
const body = JSON.parse(send.init.body);
ok(r1 === "ok", "sent → ok");
ok(calls[0].url.startsWith("https://oauth2.googleapis.com/token") && send.url === "https://fcm.googleapis.com/v1/projects/gid-management-6233e/messages:send", "signed sign-in, then the project's send address");
ok(send.init.headers.authorization === "Bearer AT-1" && send.init.redirect === "error", "access token used, no redirects");
ok(body.message.token === tok && body.message.android.priority === "HIGH" && body.message.data.title === "GID test ✓" && body.message.data.test === "true" && body.message.data.n === "3", "data message with strings, high priority");
ok(!body.message.notification, "data only (the app shows it itself)");
const before = calls.length; await sendApp(sa, "fcmapp:" + tok, { title: "a" }, "normal", fake);
ok(calls.length === before + 1 && JSON.parse(calls.at(-1).init.body).message.android.priority === "NORMAL", "token kept (no second sign-in), normal priority");
mode = "gone"; ok((await sendApp(sa, "fcmapp:" + tok, { title: "a" }, "high", fake)) === "gone", "unregistered phone → gone");
mode = "busy"; ok((await sendApp(sa, "fcmapp:" + tok, { title: "a" }, "high", fake)).startsWith("failed:503"), "server busy → failed (kept)");
ok((await sendApp(sa, "fcmapp:bad", { title: "a" }, "high", fake)) === "gone", "broken address → gone, nothing sent");
console.log(`\n${pass} passed, ${fail} failed`); if (fail) process.exit(1);
