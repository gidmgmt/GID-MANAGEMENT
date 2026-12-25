/* GID Management System - v131 (chosen by Jack): Continue with Google / Continue with Telegram.
   This file only goes to Google / Telegram and back. Who may come in is decided by the database (supabase/update-v131.sql):
     GID_OAUTH.config()          which buttons are switched on (Edge Function gid-login)
     GID_OAUTH.buttons(mode)     the two buttons; mode: in | up | link | code (instead of the code from Telegram)
     GID_OAUTH.start(p, o)       leave for Google / Telegram; o = { mode, rem }, for mode code also { ch, admin }
     GID_OAUTH.back              what this page came back with, or null: { p, mode, rem, code, verifier, nonce } or { p, mode, error }
     GID_OAUTH.arrived(qs)       called by the GID Android app (3.3) with the answer from the phone's browser
     GID_OAUTH.ticket(back)      the proof for the database (works once, 15 minutes)
   The secret half of the request (verifier) never leaves this phone before the answer is back, so a copied link opens nothing. */
(function () {
  "use strict";
  var CFG = window.GID_CONFIG || {}, KEY = "gid-oauth", SAVED = "gid-oauth-cfg";
  var FN = String(CFG.SUPABASE_URL || "").replace(/\/$/, "") + "/functions/v1/gid-login";
  var NAMES = { google: "Google", telegram: "Telegram" };
  var IC = {
    google: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
    telegram: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#1f8fc9"/><path d="M5.2 11.7 17.6 6.9c.6-.2 1.1.1.9 1l-2.1 9.9c-.1.7-.6.9-1.1.5l-3.2-2.3-1.6 1.5c-.2.2-.3.3-.7.3l.2-3.3 5.9-5.4c.3-.2-.1-.4-.4-.1l-7.3 4.6-3.1-1c-.7-.2-.7-.7.1-.9z" fill="#fff"/></svg>'
  };
  // Google refuses its sign-in inside GID's own Android app window. From app 3.3 (GIDNative.signIn) it opens in the phone's browser and
  // handover() brings the answer back into the app; older apps show no buttons.
  function inApp() { return !!window.GIDNative && typeof window.GIDNative.signIn === "function"; }
  function gidApp() { return !!window.GIDNative || / GIDApp\//.test(navigator.userAgent); }   // also on an old phone, where the app has no GIDNative
  function blocked() { return gidApp() && !inApp(); }
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function write(k, v) { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); return true; } catch (e) { return false; } }
  function rnd() { return b64(crypto.getRandomValues(new Uint8Array(32))); }
  function b64(u) { return btoa(String.fromCharCode.apply(null, u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function ask(path, body) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 20000);
    return fetch(FN + path, { method: body ? "POST" : "GET", signal: ctl.signal, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json(); }).then(function (j) { clearTimeout(t); return j; }, function (e) { clearTimeout(t); throw e; });
  }
  var asked = null;
  // the last known answer first (no jump on the screen), then the server's
  function config(fresh) {
    if (!CFG.SUPABASE_URL || blocked()) return Promise.resolve(null);
    if (!asked) asked = ask("/config").then(function (j) { if (j && j.redirect) { write(SAVED, j); return j; } throw new Error("config"); });
    var old = read(SAVED);
    return old && !fresh ? (asked.catch(function () {}), Promise.resolve(old)) : asked.catch(function () { asked = null; return old; });
  }
  function on(c) { return c ? ["google", "telegram"].filter(function (p) { return c[p] && c[p].id; }) : []; }
  function buttons(c, mode) {
    return on(c).map(function (p) { return '<button type="button" class="lg-oab" data-oauth="' + p + '" data-mode="' + mode + '">' + IC[p] + "<span>Continue with " + NAMES[p] + "</span></button>"; }).join("");
  }
  function start(p, o) {
    return config().then(function (c) {
      if (!c || !c[p]) throw new Error("off");
      var rec = { p: p, mode: o.mode, rem: o.rem !== false, state: (inApp() ? "app." : "") + rnd(), verifier: rnd(), nonce: rnd(), at: Date.now() };
      if (o.mode === "code") { rec.ch = o.ch; rec.admin = !!o.admin; }
      if (!write(KEY, rec)) throw new Error("storage");
      return crypto.subtle.digest("SHA-256", new TextEncoder().encode(rec.verifier)).then(function (h) {
        var q = { client_id: c[p].id, redirect_uri: c.redirect, response_type: "code", scope: c[p].scope, state: rec.state, nonce: rec.nonce, code_challenge: b64(new Uint8Array(h)), code_challenge_method: "S256" };
        if (p === "google") q.prompt = "select_account";
        var to = c[p].auth + "?" + new URLSearchParams(q);
        if (inApp()) { window.GIDNative.signIn(to); return "app"; }   // this page stays open behind the browser
        location.assign(to);
      });
    });
  }
  // Back from Google / Telegram? Clean the address at once; an answer this phone did not ask for is ignored.
  function take() {
    var q = new URLSearchParams(location.search), st = q.get("state"), code = q.get("code"), err = q.get("error"), rec = read(KEY);
    if (!st || (!code && !err)) return null;
    try { history.replaceState(null, "", location.pathname + location.hash.replace(/^#tgAuth.*/, "")); } catch (e) { /* ignore */ }
    if (/^app\.[\w-]{43}$/.test(st) && !gidApp() && String(code || err).length <= 2000) { handover(st, code, err); return null; }
    if (!rec || rec.state !== st) return null;
    write(KEY, null);
    var b = { p: rec.p, mode: rec.mode, rem: rec.rem }; if (rec.mode === "code") { b.ch = rec.ch; b.admin = !!rec.admin; }
    if (Date.now() - rec.at > 15 * 60000) return Object.assign(b, { error: "failed" });
    if (err) return Object.assign(b, { error: err === "access_denied" ? "cancel" : "failed" });
    return Object.assign(b, { code: code, verifier: rec.verifier, nonce: rec.nonce });
  }
  // In the phone's browser, for a sign-in that began in the GID app: give the answer to the app and nothing else (this page never uses it;
  // without the secret half inside the app it opens nothing). Chrome may want a tap, so there is always a button.
  function handover(st, code, err) {
    var q = new URLSearchParams(code ? { code: code, state: st } : { error: err, state: st });
    var to = "intent://signin?" + q + "#Intent;scheme=gidapp;package=com.greenindesign.gid;end";
    function show() {
      var d = document.createElement("div"); d.id = "gid-toapp"; d.className = "notr"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Back to the GID app");
      d.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;background:#04140c;color:#fff;text-align:center;font:600 17px/1.6 'Plus Jakarta Sans','Noto Sans Khmer',system-ui,sans-serif";
      d.innerHTML = '<img src="img/icon-192.png" alt="" width="72" height="72" style="border-radius:18px"><div>Almost done. Go back to the GID app.<br><span lang="km">ជិតរួចរាល់ហើយ។ សូមត្រឡប់ទៅកម្មវិធី GID វិញ។</span></div>' +
        '<a style="display:block;width:100%;max-width:340px;padding:15px 18px;border-radius:16px;background:#8fd14f;color:#06210f;font-weight:800;text-decoration:none">Open the GID app<br><span lang="km">បើកកម្មវិធី GID</span></a>' +
        '<button type="button" style="background:none;border:0;color:#b9d8c6;font:inherit;font-size:15px;padding:10px;cursor:pointer">Stay in the browser<br><span lang="km">នៅក្នុងកម្មវិធីរុករក</span></button>';
      d.querySelector("button").onclick = function () { d.remove(); };
      d.querySelector("a").href = to; document.body.appendChild(d);
      var go = function () { setTimeout(function () { location.href = to; }, 200); };
      if (document.readyState === "complete") go(); else window.addEventListener("load", go);
    }
    if (document.body) show(); else document.addEventListener("DOMContentLoaded", show);
  }
  // The GID app calls this with "code=…&state=…" when the browser hands the answer back. Only an answer this page asked for loads it.
  function arrived(qs) {
    var rec = read(KEY), st = new URLSearchParams(qs).get("state");
    if (!rec || !st || rec.state !== st) return false;
    location.replace(location.pathname + "?" + qs); return true;
  }
  function ticket(b) {
    if (b.error) return Promise.reject(new Error(b.error));
    return ask("/exchange", { provider: b.p, code: b.code, verifier: b.verifier, nonce: b.nonce }).then(function (j) { if (!j || !j.ok) throw new Error("failed"); return j.ticket; }, function () { throw new Error("network"); });
  }
  function why(b, e) {
    return e && e.message === "cancel" ? "You did not finish signing in with " + NAMES[b.p] + "." : e && e.message === "network" ? "Can't reach the server. Check the internet and try again." : "Signing in with " + NAMES[b.p] + " did not work. Try again.";
  }
  window.GID_OAUTH = { config: config, on: on, buttons: buttons, start: start, ticket: ticket, why: why, icon: IC, names: NAMES, blocked: blocked, arrived: arrived, back: take() };
})();
