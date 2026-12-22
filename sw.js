/* GID Management System - service worker (v95, decided by Jack: the app opens and works with no internet).
   It keeps a copy of the app files on the phone. It never keeps company data: Supabase (database, sign-in, photos)
   and the gid-files helper always go to the network. The version comes from sw.js?v=NN (set by tools/bump-version.js
   through index.html), so every deploy makes a new cache and the old one is deleted. */
"use strict";
const V = new URL(self.location.href).searchParams.get("v") || "0";
const CACHE = "gid-shell-" + V, LIBS = "gid-libs-1";
const q = "?v=" + V;
const SHELL = ["./", "index.html", "app.js" + q, "data.js" + q, "i18n-km.js" + q, "i18n.js" + q, "map.js" + q, "help.js" + q, "splash-particles.js" + q, "emoji-data.js" + q, "stickers.js" + q,
  "config.js" + q, "styles.css" + q, "manifest.webmanifest", "img/logo-landscape.png", "img/logo-mark.png", "img/logo-square.png", "img/icon-64.png",
  "img/icon-192.png", "img/apple-touch-icon.png", "fonts/krasar-400.woff2", "fonts/krasar-400.woff"];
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
    if (req.mode === "navigate") return e.respondWith(netFirst(req, true));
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
