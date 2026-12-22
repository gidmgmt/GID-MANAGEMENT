"""v112 (asked by Jack): pop-up notifications when GID is closed (Web Push), app side.
A fake shared database (answered here, never the real Supabase) runs the app in staff-account mode; the browser push parts
(Notification, PushManager, service worker registration) are stand-ins, so nothing is sent anywhere. Checks:
  - demo / local mode: no switch, no card;
  - staff account + push key: the switch "Pop-up notifications on this device" in My account; turning it on asks the browser,
    subscribes with the server key and sends endpoint + keys + browser name with rpc gid_push_subscribe;
  - permission refused: help text how to allow it, nothing sent; no key from the server: feature hidden;
  - iPhone not on the Home Screen: "Add to Home Screen" help, the browser is never asked;
  - the one-time card on the start page (Not now = never again on this device), Khmer, phone width;
  - a message { type: "gid-open", url } from the service worker opens that page (only "#..." links);
  - Sign out: rpc gid_push_unsubscribe with the endpoint and the browser push address dropped;
  - sw.js: the push handler builds the pop-up (title, body, icon, badge, tag, renotify, url) and sets the app icon number;
    a tap focuses an open GID window (message gid-open) or opens a new one; outside links are refused.
Run: python3 tests/test_v112_push.py
"""
import asyncio, base64, json, os, subprocess, sys
from urllib.parse import urlparse
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, route as base_route, ROOT

URL = "https://abcdefghij.supabase.co"
KEY = base64.urlsafe_b64encode(bytes([4]) + bytes(range(1, 65))).decode().rstrip("=")
IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1"
passes, fails = 0, []
S = {"db": None, "staff": "s04", "key": KEY, "calls": [], "sub_answer": {"ok": True, "id": "ps-1"}}
NAMES = {}


def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)


def seed():
    js = 'global.window=global; require(process.argv[1]); process.stdout.write(JSON.stringify(window.GID.seed()))'
    return json.loads(subprocess.check_output(["node", "-e", js, os.path.join(ROOT, "data.js")]))


def rpcs(name):
    return [b for n, b in S["calls"] if n == name]


async def server(r):
    path = urlparse(r.request.url).path
    body = json.loads(r.request.post_data or "{}")
    out = {"data": None, "error": None}
    if path.startswith("/rest/v1/rpc/"):
        n = path.rsplit("/", 1)[1]
        S["calls"].append((n, body))
        if n == "gid_session":
            out["data"] = {"ok": True, "staff_id": S["staff"], "name": NAMES.get(S["staff"], ""), "account_id": "acc-" + S["staff"], "login": "012000000"}
        elif n == "device_beat":
            out["data"] = "active"
        elif n == "gid_push_public_key":
            out["data"] = S["key"]
        elif n == "gid_push_subscribe":
            out["data"] = S["sub_answer"]
        elif n == "gid_push_unsubscribe":
            out["data"] = {"ok": True, "removed": 1}
        else:
            out["data"] = {"ok": True}
    elif path.startswith("/rest/v1/"):
        t = path.split("/rest/v1/", 1)[1]
        op = body.get("op")
        if op in ("insert", "upsert"): out["data"] = body.get("body") or []
        elif op in ("update", "delete"): out["data"] = []
        else:
            rows = S["db"].get(t, [])
            for o, c, v in body.get("filters") or []:
                if o == "eq": rows = [x for x in rows if str(x.get(c)) == str(v)]
            out["data"] = rows
    else:
        out = {"data": {}, "error": None, "ok": False, "message": "not in this test"}
    await r.fulfill(status=200, content_type="application/json", body=json.dumps(out))


async def app_route(r):
    u = r.request.url
    if u.startswith(URL): return await server(r)
    if "supabase-js" in u: return await r.fulfill(path=os.path.join(ROOT, "tests", "fake_supabase_v95.js"), content_type="text/javascript")
    if u.endswith("/config.js") or "/config.js?" in u:
        return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon-test"};' % URL, content_type="text/javascript")
    return await base_route(r)


# browser push stand-ins: permission answer in __push.ask, subscription kept in __push.sub
STUBS = """
(() => {
  const keep = JSON.parse(localStorage.getItem('__pushkeep') || 'null');
  const P = window.__push = { perm: keep ? keep.perm : 'default', ask: 'granted', asked: 0, sub: null, subOpts: null, unsub: 0 };
  window.addEventListener('pagehide', () => localStorage.setItem('__pushkeep', JSON.stringify({ perm: P.perm, sub: !!P.sub })));
  const ios = /iPhone/.test(navigator.userAgent);
  window.Notification = class { static get permission() { return P.perm; } static requestPermission() { P.asked++; P.perm = P.ask; return Promise.resolve(P.perm); } };
  if (!ios) window.PushManager = function () {}; else { try { delete window.PushManager; } catch (e) {} window.PushManager = undefined; delete window.PushManager; }
  const mkSub = (o) => ({ endpoint: 'https://push.example.test/ep-123', options: { applicationServerKey: o.applicationServerKey.buffer },
    toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'P256-key', auth: 'AUTH-key' } }; },
    unsubscribe() { P.unsub++; localStorage.setItem('__unsubN', String(Number(localStorage.getItem('__unsubN') || 0) + 1)); P.sub = null; return Promise.resolve(true); } });
  if (keep && keep.sub) P.sub = mkSub({ applicationServerKey: new Uint8Array([4]) });
  const reg = { active: {}, scope: location.origin + '/', pushManager: { getSubscription() { return Promise.resolve(P.sub); },
    subscribe(o) { P.subOpts = { userVisibleOnly: o.userVisibleOnly, key: Array.from(new Uint8Array(o.applicationServerKey)) }; P.sub = mkSub(o); return Promise.resolve(P.sub); } } };
  const sw = new EventTarget(); sw.getRegistration = () => Promise.resolve(reg); sw.register = () => Promise.resolve(reg); sw.ready = Promise.resolve(reg);
  Object.defineProperty(navigator, 'serviceWorker', { get() { return sw; }, configurable: true });
})();
"""


async def page(b, errs, user, phone=False, ua=None, lang="en"):
    S["staff"] = user
    kw = {"user_agent": ua} if ua else {}
    ctx = await new_context(b, phone=phone, remembered_device=False, **kw)
    await ctx.route("**/*", app_route)
    await ctx.add_init_script(STUBS)
    await ctx.add_init_script("try{localStorage.setItem('gid-session','tok-%s');if(!localStorage.getItem('gid-ui'))localStorage.setItem('gid-ui',JSON.stringify({theme:'%s',lang:'%s'}))}catch(e){}" % (user, "dark" if lang == "km" else "light", lang))
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{user}: {str(e)[:200]}"))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto("http://localhost/index.html#dashboard")
    await pg.wait_for_selector(".rail", timeout=20000)
    await pg.wait_for_timeout(2500)
    return ctx, pg


async def open_menu(pg):
    await pg.click("#who"); await pg.wait_for_selector("#modal"); await pg.wait_for_timeout(500)


async def part_demo(b, errs):
    ctx = await new_context(b)
    await ctx.add_init_script(STUBS)
    pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append("demo: " + str(e)[:200]))
    await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1500)
    check(await pg.locator("#push-ask").count() == 0, "demo: no pop-up card on the dashboard")
    await pg.click("#who"); await pg.wait_for_timeout(500)
    check(await pg.locator("#push-tg").count() == 0, "demo: no pop-up switch")
    check(not [1 for n, _ in S["calls"]], "demo: no server calls")
    await ctx.close()


async def part_on_off(b, errs):
    tag = "PM s04"
    S["calls"].clear()
    ctx, pg = await page(b, errs, "s04")
    check(len(rpcs("gid_push_public_key")) >= 1, f"{tag}: key asked from the server")
    check(await pg.locator("#push-ask").count() == 1, f"{tag}: one-time card on the start page")
    await open_menu(pg)
    check(await pg.locator("#push-tg").count() == 1 and await pg.locator("#snd-tg").count() == 1, f"{tag}: switch under the sound switch")
    check(not await pg.is_checked("#push-tg"), f"{tag}: off at first")
    await pg.click("#push-tg"); await pg.wait_for_timeout(1200)
    P = await pg.evaluate("window.__push")
    sub = rpcs("gid_push_subscribe")
    check(P["asked"] == 1 and P["subOpts"] and P["subOpts"]["userVisibleOnly"] is True, f"{tag}: browser asked once, userVisibleOnly ({P['asked']})")
    check(P["subOpts"] and P["subOpts"]["key"] == list(base64.urlsafe_b64decode(KEY + "==")), f"{tag}: subscribed with the server key")
    check(len(sub) == 1 and sub[0].get("p_endpoint") == "https://push.example.test/ep-123" and sub[0].get("p_p256dh") == "P256-key" and sub[0].get("p_auth") == "AUTH-key" and "Mozilla" in (sub[0].get("p_ua") or ""),
          f"{tag}: gid_push_subscribe got endpoint/keys/browser ({sub})")
    check(await pg.is_checked("#push-tg"), f"{tag}: switch stays on")
    check(await pg.evaluate("localStorage.getItem('gid-push-s04')") == "1", f"{tag}: choice kept on this device")
    # off and on again
    await pg.click("#push-tg"); await pg.wait_for_timeout(900)
    un = rpcs("gid_push_unsubscribe")
    check(len(un) == 1 and un[0].get("p_endpoint") == "https://push.example.test/ep-123" and (await pg.evaluate("window.__push.unsub")) == 1, f"{tag}: off = server told + browser address dropped")
    await pg.click("#push-tg"); await pg.wait_for_timeout(900)
    check(await pg.is_checked("#push-tg") and len(rpcs("gid_push_subscribe")) == 2, f"{tag}: on again")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
    await pg.evaluate("location.hash = '#dashboard'"); await pg.wait_for_timeout(600)
    check(await pg.locator("#push-ask").count() == 0, f"{tag}: card gone once chosen")
    # every app start sends this device again (the server ties it to the sign-in session), no question asked
    n0 = len(rpcs("gid_push_subscribe"))
    await pg.reload(); await pg.wait_for_selector(".rail", timeout=20000); await pg.wait_for_timeout(2500)
    check(len(rpcs("gid_push_subscribe")) == n0 + 1 and (await pg.evaluate("window.__push.asked")) == 0, f"{tag}: app start sends gid_push_subscribe again ({len(rpcs('gid_push_subscribe')) - n0})")
    # pop-up link #notifications opens the alerts list
    await pg.evaluate("navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'gid-open', url: '#notifications' } }))"); await pg.wait_for_timeout(900)
    check(await pg.locator("#drawer").count() == 1 and await pg.evaluate("location.hash") == "#dashboard", f"{tag}: #notifications opens the alerts list ({await pg.evaluate('location.hash')})")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    await pg.goto("http://localhost/index.html#notifications"); await pg.wait_for_selector(".rail", timeout=20000); await pg.wait_for_timeout(1500)
    check(await pg.locator("#drawer").count() == 1, f"{tag}: opening GID on #notifications shows the alerts list")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    await pg.evaluate("location.hash = '#dashboard'"); await pg.wait_for_timeout(500)
    # message from the service worker: open a page
    await pg.evaluate("navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'gid-open', url: '#requests' } }))"); await pg.wait_for_timeout(600)
    check(await pg.evaluate("location.hash") == "#requests", f"{tag}: gid-open message opens #requests")
    await pg.evaluate("navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'gid-open', url: 'https://evil.example/x' } }))"); await pg.wait_for_timeout(400)
    check((await pg.evaluate("location.href")).startswith("http://localhost/"), f"{tag}: outside link ignored")
    # sign out: this device is taken off
    before = len(rpcs("gid_push_unsubscribe"))
    await open_menu(pg)
    await pg.locator("#modal .btn", has_text="Sign out").click(); await pg.wait_for_timeout(2500)
    un = rpcs("gid_push_unsubscribe")
    check(len(un) == before + 1 and un[-1].get("p_endpoint") == "https://push.example.test/ep-123", f"{tag}: sign-out sends gid_push_unsubscribe ({len(un) - before})")
    names = [n for n, _ in S["calls"]]
    check("gid_sign_out" in names and names.index("gid_sign_out") > max(i for i, n in enumerate(names) if n == "gid_push_unsubscribe"), f"{tag}: unsubscribe sent before the session ends")
    # the test opens GID signed in again as s04 (its start script puts the sign-in back): the same person gets pop-ups back with no question
    await pg.wait_for_selector(".rail", timeout=20000); await pg.wait_for_timeout(2500)
    ls = await pg.evaluate("[Number(localStorage.getItem('__unsubN') || 0), localStorage.getItem('gid-push-s04'), window.__push.asked]")
    check(ls[0] >= 2 and ls[1] == "1", f"{tag}: browser push address dropped on sign-out, own choice kept ({ls})")
    names = [n for n, _ in S["calls"]]
    check(names[names.index("gid_sign_out"):].count("gid_push_subscribe") == 1 and ls[2] == 0, f"{tag}: next own sign-in sends this device again without asking")
    await ctx.close()


async def part_denied(b, errs):
    tag = "denied"
    S["calls"].clear()
    ctx, pg = await page(b, errs, "s04")
    await pg.evaluate("window.__push.ask = 'denied'")
    await open_menu(pg)
    await pg.click("#push-tg"); await pg.wait_for_timeout(800)
    help_ = (await pg.locator("#push-help").inner_text()) if await pg.locator("#push-help:visible").count() else ""
    check("blocked" in help_ and "Chrome / Edge" in help_ and "Safari" in help_, f"{tag}: help how to allow it ({help_[:60]!r})")
    check(not await pg.is_checked("#push-tg") and not rpcs("gid_push_subscribe"), f"{tag}: switch off, nothing sent")
    await ctx.close()
    # the server refuses the push address: plain message, switch off
    S["sub_answer"] = {"ok": False, "error": "bad_endpoint"}
    ctx, pg = await page(b, errs, "s05")
    await open_menu(pg); await pg.click("#push-tg"); await pg.wait_for_timeout(1000)
    t = " ".join(await pg.locator(".toast").all_inner_texts())
    check("not supported" in t and "Firefox" in t and not await pg.is_checked("#push-tg"), f"bad_endpoint: told to use another browser ({t[:70]!r})")
    S["sub_answer"] = {"ok": True, "id": "ps-1"}
    await ctx.close()
    # another person's push address left on a shared device is dropped when someone else opens GID
    S["calls"].clear()
    ctx, pg = await page(b, errs, "s03")
    await pg.evaluate("localStorage.setItem('gid-push-owner', 's04'); localStorage.setItem('__pushkeep', JSON.stringify({ perm: 'granted', sub: true }))")
    await pg.evaluate("window.__push.sub = {}")
    await pg.reload(); await pg.wait_for_selector(".rail", timeout=20000); await pg.wait_for_timeout(2500)
    P = await pg.evaluate("[window.__push.unsub, localStorage.getItem('gid-push-owner')]")
    check(P[0] == 1 and P[1] is None and not rpcs("gid_push_subscribe"), f"shared device: old person's push address dropped, nothing sent for s03 ({P})")
    await ctx.close()


async def part_ios(b, errs):
    tag = "iPhone not on Home Screen"
    S["calls"].clear()
    ctx, pg = await page(b, errs, "s04", phone=True, ua=IPHONE)
    await open_menu(pg)
    check(await pg.locator("#push-tg").count() == 1, f"{tag}: switch shown")
    help_ = (await pg.locator("#push-help").inner_text()) if await pg.locator("#push-help:visible").count() else ""
    check("Home Screen" in help_ and "Share" in help_, f"{tag}: Add to Home Screen help ({help_[:60]!r})")
    await pg.click("#push-tg"); await pg.wait_for_timeout(600)
    check((await pg.evaluate("window.__push.asked")) == 0 and not await pg.is_checked("#push-tg") and not rpcs("gid_push_subscribe"), f"{tag}: browser never asked, switch stays off")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
    if await pg.locator("#push-ask").count():
        await pg.locator("#push-ask .btn", has_text="Turn on").click(); await pg.wait_for_timeout(600)
        t = await pg.locator("#modal").inner_text() if await pg.locator("#modal").count() else ""
        check("Add to Home Screen" in t and (await pg.evaluate("window.__push.asked")) == 0, f"{tag}: card Turn on shows the Home Screen help")
    else:
        check(False, f"{tag}: card shown on iPhone too")
    await ctx.close()


async def part_nokey(b, errs):
    tag = "no key"
    S["calls"].clear(); S["key"] = None
    ctx, pg = await page(b, errs, "s04")
    check(await pg.locator("#push-ask").count() == 0, f"{tag}: no card")
    await open_menu(pg)
    check(await pg.locator("#push-tg").count() == 0 and await pg.locator("#snd-tg").count() == 1, f"{tag}: no switch (sound switch still there)")
    S["key"] = KEY
    await ctx.close()


async def part_card(b, errs):
    tag = "card phone Khmer"
    S["calls"].clear()
    ctx, pg = await page(b, errs, "s10", phone=True, lang="km")
    await pg.evaluate("location.hash = '#home'"); await pg.wait_for_timeout(800)
    card = pg.locator("#push-ask")
    check(await card.count() == 1, f"{tag}: card on the start page")
    if await card.count():
        t = await card.inner_text()
        check("ចង់ទទួលដំណឹងលោតឡើង" in t and "មិនមែនពេលនេះ" in t, f"{tag}: Khmer text ({t[:50]!r})")
        sw = await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        bb = await card.bounding_box()
        check(sw and bb and bb["x"] >= 0 and bb["x"] + bb["width"] <= 391, f"{tag}: fits 390 px ({bb})")
        await card.locator(".btn").nth(1).click(); await pg.wait_for_timeout(400)
        check(await pg.locator("#push-ask").count() == 0, f"{tag}: Not now hides it")
    await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(2500)
    await pg.evaluate("location.hash = '#dashboard'"); await pg.wait_for_timeout(500)
    c1 = await pg.locator("#push-ask").count()
    await pg.evaluate("location.hash = '#home'"); await pg.wait_for_timeout(500)
    check(c1 == 0 and await pg.locator("#push-ask").count() == 0, f"{tag}: never shown again on this device")
    await open_menu(pg)
    t = await pg.locator("#modal").inner_text()
    check("ការជូនដំណឹងលោតឡើងលើឧបករណ៍នេះ" in t, f"{tag}: Khmer switch label")
    await ctx.close()


async def part_sw(b, errs):
    tag = "sw.js"
    ctx = await b.new_context()
    await ctx.route("**/*", base_route)
    pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append("sw: " + str(e)[:200]))
    await pg.goto("http://localhost/privacy.html")
    await pg.evaluate("""() => { window.__n = []; window.__b = []; window.__msg = []; window.__open = []; window.__list = [];
      window.registration = { scope: 'http://localhost/', showNotification: (t, o) => { window.__n.push([t, o]); return Promise.resolve(); }, pushManager: {} };
      window.clients = { matchAll: () => Promise.resolve(window.__list), openWindow: (u) => { window.__open.push(u); return Promise.resolve(null); } };
      navigator.setAppBadge = (n) => { window.__b.push(n); return Promise.resolve(); }; navigator.clearAppBadge = () => { window.__b.push(0); return Promise.resolve(); }; }""")
    await pg.add_script_tag(url="http://localhost/sw.js?v=112")
    r = await pg.evaluate("""async () => { let wu = null;
      await window.GID_SW.onPush({ data: { json: () => ({ title: 'Request approved', body: 'REQ-0002 approved by PM', url: '#requests', tag: 'n-1', n: 3 }) }, waitUntil: (p) => { wu = p; } });
      return { n: window.__n.slice(), b: window.__b.slice(), wu: !!wu }; }""")
    t, o = r["n"][0] if r["n"] else ("", {})
    check(t == "Request approved" and o.get("body") == "REQ-0002 approved by PM" and o.get("icon") == "img/icon-192.png" and o.get("badge") == "img/badge-96.png", f"{tag}: pop-up title/body/icon/badge ({t}, {o})")
    check(o.get("tag") == "n-1" and o.get("renotify") is True and (o.get("data") or {}).get("url") == "#requests", f"{tag}: tag, renotify, url")
    check(r["b"] == [3] and r["wu"], f"{tag}: app icon number 3, inside waitUntil")
    r = await pg.evaluate("""async () => { window.__n = []; window.__b = [];
      await window.GID_SW.onPush({ data: { json: () => { throw new Error('x'); }, text: () => 'plain text' }, waitUntil: () => {} });
      await window.GID_SW.onPush({ data: { json: () => ({ title: 'X', url: 'https://evil.example/', n: 0 }) }, waitUntil: () => {} });
      return { n: window.__n, b: window.__b }; }""")
    check(r["n"][0][0] == "GID Management System" and r["n"][0][1]["body"] == "plain text", f"{tag}: bad JSON still shows a pop-up")
    check(r["n"][1][1]["data"]["url"] == "" and r["b"] == [0], f"{tag}: outside link dropped, number 0 clears the icon")
    check(not await pg.evaluate("'tag' in window.GID_SW.pushView({ title: 'a' }, 'http://localhost/').opts"), f"{tag}: no tag → no renotify")
    r = await pg.evaluate("""async () => { let closed = 0, focused = 0; const c = { url: 'http://localhost/index.html#dashboard', focus() { focused++; return Promise.resolve(c); }, postMessage(m) { window.__msg.push(m); } };
      window.__list = [c];
      await window.GID_SW.onNoteClick({ notification: { close() { closed++; }, data: { url: '#requests' } }, waitUntil: () => {} });
      window.__list = [];
      await window.GID_SW.onNoteClick({ notification: { close() { closed++; }, data: { url: '#chat' } }, waitUntil: () => {} });
      return { closed, focused, msg: window.__msg, open: window.__open }; }""")
    check(r["closed"] == 2 and r["focused"] == 1 and r["msg"] == [{"type": "gid-open", "url": "#requests"}], f"{tag}: tap focuses the open GID window and sends gid-open ({r['msg']})")
    check(r["open"] == ["http://localhost/#chat"], f"{tag}: no open window: opens GID on the page ({r['open']})")
    await ctx.close()


async def main():
    S["db"] = seed()
    for s in S["db"]["staff"]: NAMES[s["id"]] = s["name"]
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        await part_sw(b, errs)
        await part_demo(b, errs)
        await part_on_off(b, errs)
        await part_denied(b, errs)
        await part_ios(b, errs)
        await part_nokey(b, errs)
        await part_card(b, errs)
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
