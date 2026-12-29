/* GID Management System - service worker (v95, decided by Jack: the app opens and works with no internet).
   It keeps a copy of the app files on the phone. It never keeps company data: Supabase (database, sign-in, photos)
   and the gid-files helper always go to the network. The version comes from sw.js?v=NN (set by tools/bump-version.js
   through index.html), so every deploy makes a new cache and the old one is deleted. */
"use strict";
const V = new URL(self.location.href).searchParams.get("v") || "0";
const CACHE = "gid-shell-" + V, LIBS = "gid-libs-1";
const q = "?v=" + V;
const SHELL = ["./", "index.html", "app.js" + q, "data.js" + q, "i18n-km.js" + q, "i18n.js" + q, "map.js" + q, "help.js" + q, "helper.js" + q, "login.js" + q, "login.css" + q, "oauth.js" + q, "splash-particles.js" + q, "emoji-data.js" + q, "stickers.js" + q, "mob.js" + q,
  "config.js" + q, "styles.css" + q, "manifest.webmanifest", "img/logo-landscape.png", "img/logo-mark.png", "img/logo-square.png", "img/icon-64.png",
  "img/icon-192.png", "img/badge-96.png", "img/apple-touch-icon.png", "fonts/krasar-400.woff2", "fonts/krasar-400.woff"];
// libraries from public CDNs (Supabase client, PDF / Excel / map tools, web fonts): kept once used, refreshed in the background
const LIB_HOSTS = /^(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com)$/;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("gid-shell-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const never = (url) => /\.supabase\.(co|in)$/i.test(url.hostname) || /\/functions\/v1\//.test(url.pathname) || /\/(rest|auth|storage|realtime)\/v1\//.test(url.pathname)
  || /version\.json$/.test(url.pathname) || /\.(mp4|webm|mov)$/i.test(url.pathname);

// network first (6 s on a weak signal), then the copy on the phone
// v127: the page itself waits at most 1.5 s for the network when this version is on the phone; the answer still renews the copy
async function pageFast(req) {
  const c = await caches.open(CACHE), hit = await c.match("index.html"), net = netFirst(req, true);
  if (!hit) return net;
  net.catch(() => {});
  return Promise.race([net.catch(() => hit.clone()), new Promise((res) => setTimeout(() => res(hit.clone()), 1500))]);
}
async function netFirst(req, nav) {
  const c = await caches.open(CACHE);
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
    const res = await fetch(req, { signal: ctl.signal }); clearTimeout(t);
    if (res && res.ok && res.type === "basic") c.put(nav ? "index.html" : req, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const hit = (nav && await c.match("index.html")) || await c.match(req) || await c.match(req, { ignoreSearch: true })
      || await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}
// pictures and fonts of the app: the copy first, refreshed in the background
async function cacheFirst(req, name) {
  const c = await caches.open(name), hit = await c.match(req);
  const net = fetch(req).then((res) => { if (res && (res.ok || res.type === "opaque")) c.put(req, res.clone()).catch(() => {}); return res; });
  if (hit) { net.catch(() => {}); return hit; }
  return net;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  let url; try { url = new URL(req.url); } catch (x) { return; }
  if (never(url)) return; // company data, sign-in and files: always the network, never kept here
  if (url.origin === self.location.origin) {
    const uv = url.searchParams.get("v");
    const app = new URL(self.registration.scope).pathname, page = url.pathname === app || url.pathname === app + "index.html"; // privacy.html and admin.html are their own pages
    if (req.mode === "navigate" && !page) return;
    if (req.mode === "navigate") return e.respondWith(uv && uv !== V ? netFirst(req, true) : pageFast(req)); // ?v=<new version> = an update: always the network
    // v127 (speed): files of this version (?v=NN) come from the phone at once and are checked again in the background
    if (uv === V && /\.(js|css)$/i.test(url.pathname)) return e.respondWith(cacheFirst(req, CACHE));
    if (/\.(js|css|html|webmanifest|json)$/i.test(url.pathname)) return e.respondWith(netFirst(req, false));
    if (/\.(png|jpe?g|svg|webp|gif|woff2?|ico)$/i.test(url.pathname)) return e.respondWith(cacheFirst(req, CACHE));
    return;
  }
  if (LIB_HOSTS.test(url.hostname)) return e.respondWith(cacheFirst(req, LIBS));
});

// v111: the number on the installed app icon. Today the open app sets it; a message { type: "gid-badge", n } sets it from here
// too (ready for push alerts later), and the open app windows are asked to count again.
function swBadge(n) {
  try { if (self.navigator && "setAppBadge" in self.navigator) return (n > 0 ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge()).catch(() => {}); } catch (x) { /* not supported */ }
  return Promise.resolve();
}
self.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.type !== "gid-badge") return;
  const n = Math.max(0, Math.floor(Number(d.n) || 0));
  e.waitUntil(swBadge(n).then(() => self.clients.matchAll({ type: "window" })).then((list) => list.forEach((c) => { if (!e.source || c.id !== e.source.id) c.postMessage({ type: "gid-badge" }); })).catch(() => {}));
});

// v112 (asked by Jack): pop-up alerts when GID is closed (Web Push). The server sends { title, body, url, tag, n }; this shows the
// pop-up and puts n on the app icon. A tap opens GID (or the open GID window) on url. Only links inside GID are opened.
const PUSH_ICON = "img/icon-192.png", PUSH_BADGE = "img/badge-96.png";
function pushData(e) {
  let d = null;
  try { d = e && e.data ? e.data.json() : null; } catch (x) {
    try { const t = e.data.text(); d = t ? { body: String(t) } : null; } catch (y) { d = null; }
  }
  return d && typeof d === "object" ? d : {};
}
// a safe link: "#route" stays as it is; anything else must be inside the GID site, else the home page
function pushUrl(url, scope) {
  const u = String(url || "");
  if (/^#[^\s<>"']*$/.test(u)) return u;
  try { const a = new URL(u, scope), b = new URL(scope); if (a.origin === b.origin && a.pathname.startsWith(b.pathname)) return a.pathname.slice(b.pathname.length) + a.search + a.hash; } catch (x) { /* broken link */ }
  return "";
}
function pushView(d, scope) {
  d = d && typeof d === "object" ? d : {};
  const cut = (v, n) => String(v == null ? "" : v).slice(0, n);
  const n = Number(d.n), url = pushUrl(d.url, scope);
  const opts = { body: cut(d.body, 400), icon: PUSH_ICON, badge: PUSH_BADGE, data: { url } };
  if (d.tag) { opts.tag = cut(d.tag, 120); opts.renotify = true; }
  return { title: cut(d.title, 120) || "GID Management System", opts, n: Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), 9999) : null };
}
function onPush(e) {
  const d = pushData(e), v = pushView(d, self.registration.scope);
  // v114: a test pop-up also asks an open GID window to play the chime (the phone plays its own notification sound)
  if (d.test === true) { v.opts.vibrate = [200, 100, 200]; v.opts.requireInteraction = false; }
  const work = Promise.all([
    self.registration.showNotification(v.title, v.opts),
    v.n === null ? Promise.resolve() : swBadge(v.n),
    self.clients.matchAll({ type: "window" }).then((list) => list.forEach((c) => c.postMessage({ type: d.test === true ? "gid-push-test" : "gid-badge" }))).catch(() => {})
  ]);
  if (e.waitUntil) e.waitUntil(work);
  return work;
}
function onNoteClick(e) {
  if (e.notification) e.notification.close();
  const scope = self.registration.scope, url = pushUrl(e.notification && e.notification.data && e.notification.data.url, scope);
  const work = self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    const c = list.find((x) => String(x.url || "").startsWith(scope));
    if (c) {
      const f = c.focus ? c.focus().catch(() => c) : Promise.resolve(c);
      return f.then(() => { if (url.startsWith("#")) c.postMessage({ type: "gid-open", url }); else if (url && c.navigate) return c.navigate(scope + url).catch(() => {}); });
    }
    return self.clients.openWindow ? self.clients.openWindow(scope + url) : null;
  }).catch(() => {});
  if (e.waitUntil) e.waitUntil(work);
  return work;
}
// the browser renewed the push address: subscribe again with the same key, and ask the open GID windows to tell the server
function onSubChange(e) {
  const old = e.oldSubscription, key = old && old.options && old.options.applicationServerKey;
  const tell = () => self.clients.matchAll({ type: "window" }).then((list) => list.forEach((c) => c.postMessage({ type: "gid-push-renew" }))).catch(() => {});
  const work = (key ? self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => null) : Promise.resolve(null)).then(tell);
  if (e.waitUntil) e.waitUntil(work);
  return work;
}
self.addEventListener("push", onPush);
self.addEventListener("notificationclick", onNoteClick);
self.addEventListener("pushsubscriptionchange", onSubChange);
self.GID_SW = { pushData, pushUrl, pushView, onPush, onNoteClick, onSubChange }; // for tests (tests/test_v112_push.py)
