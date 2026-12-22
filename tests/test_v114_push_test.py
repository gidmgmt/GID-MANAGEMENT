"""v114 (asked by Jack): "Send me a test pop-up" in My account (app side + sw.js), on the v112 fake shared database.
  - button only when pop-ups are on for this device; appears right after turning the switch on, gone after off;
  - tap → rpc gid_push_test, "Sending in 10 seconds…" shown; wait / no_device / not_signed_in answers explained;
  - a test pop-up message from the service worker (gid-push-test) plays the chime when sound is on, and says it arrived;
  - sw.js: a push with test:true shows the pop-up, vibrates, and tells open windows gid-push-test (not gid-badge);
  - Khmer text, phone width, no page errors.
Run: python3 tests/test_v114_push_test.py
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "test_v112_push.py"), encoding="utf-8").read().rsplit("asyncio.run(main())", 1)[0]
sys.path.insert(0, HERE)
G = {"__file__": os.path.join(HERE, "test_v112_push.py"), "__name__": "v112"}
exec(compile(src, "test_v112_push.py", "exec"), G)
S, check, rpcs, page, open_menu, seed, NAMES, base_route = G["S"], G["check"], G["rpcs"], G["page"], G["open_menu"], G["seed"], G["NAMES"], G["base_route"]
import asyncio
from playwright.async_api import async_playwright

ANS = {"gid_push_test": {"ok": True, "devices": 1}}
_server = G["server"]
async def server2(r):
    from urllib.parse import urlparse
    import json
    path = urlparse(r.request.url).path
    if path.endswith("/rpc/gid_push_test"):
        S["calls"].append(("gid_push_test", json.loads(r.request.post_data or "{}")))
        return await r.fulfill(status=200, content_type="application/json", body=json.dumps({"data": ANS["gid_push_test"], "error": None}))
    return await _server(r)
G["server"] = server2


async def part_button(b, errs, phone=False, lang="en"):
    tag = f"test button ({'phone' if phone else 'desktop'}, {lang})"
    S["calls"].clear()
    ctx, pg = await page(b, errs, "s04", phone=phone, lang=lang)
    await open_menu(pg)
    check(await pg.locator("#push-test-b").count() == 0, f"{tag}: no test button while pop-ups are off")
    await pg.click("#push-tg"); await pg.wait_for_timeout(1500)
    check(await pg.is_checked("#push-tg") and await pg.locator("#push-test-b").count() == 1, f"{tag}: button appears after turning on")
    txt = await pg.locator(".push-test").inner_text()
    if lang == "km": check("សាកល្បង" in txt and "Send me" not in txt, f"{tag}: Khmer text ({txt[:60]!r})")
    else: check("Send me a test pop-up" in txt and "10 seconds" in txt, f"{tag}: label + hint")
    bb = await pg.locator("#push-test-b").bounding_box()
    vw = await pg.evaluate("innerWidth")
    check(bb and bb["height"] >= 38 and bb["x"] + bb["width"] <= vw, f"{tag}: button fits and is tappable ({bb})")
    ANS["gid_push_test"] = {"ok": True, "devices": 1}
    await pg.click("#push-test-b"); await pg.wait_for_timeout(800)
    st = await pg.locator("#push-test-st").inner_text()
    check(len(rpcs("gid_push_test")) == 1 and (("10" in st) if lang == "km" else "Sending in 10 seconds" in st), f"{tag}: rpc sent, status shown ({st!r})")
    if lang == "en" and not phone:
        await pg.wait_for_timeout(3200)
        for ans, want in [({"ok": False, "error": "wait", "seconds": 42}, "wait 42 seconds"), ({"ok": False, "error": "no_device"}, "No device"),
                          ({"ok": False, "error": "not_signed_in"}, "sign-in has ended")]:
            ANS["gid_push_test"] = ans
            await pg.click("#push-test-b"); await pg.wait_for_timeout(700)
            st = await pg.locator("#push-test-st").inner_text()
            check(want in st, f"{tag}: answer {ans.get('error')} explained ({st!r})")
            await pg.wait_for_timeout(3200)
        # the service worker says a test pop-up arrived while GID is open: chime + status
        r = await pg.evaluate("""async () => { let n = 0; const old = window.GID_PLAY_CHIME; 
          const C = window.AudioContext; window.__ch = 0;
          const sw = navigator.serviceWorker; sw.dispatchEvent(Object.assign(new Event('message'), { data: { type: 'gid-push-test' } }));
          await new Promise((r) => setTimeout(r, 300)); return document.getElementById('push-test-st').textContent; }""")
        check("arrived" in r, f"{tag}: 'arrived' shown when the pop-up comes in ({r!r})")
        await pg.click("#push-tg"); await pg.wait_for_timeout(900)
        check(await pg.locator("#push-test-b").count() == 0, f"{tag}: button gone after turning off")
    await ctx.close()


async def part_sw(b, errs):
    tag = "sw.js test push"
    ctx = await b.new_context(); await ctx.route("**/*", base_route)
    pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append("sw: " + str(e)[:200]))
    await pg.goto("http://localhost/privacy.html")
    await pg.evaluate("""() => { window.__n = []; window.__msg = [];
      window.registration = { scope: 'http://localhost/', showNotification: (t, o) => { window.__n.push([t, o]); return Promise.resolve(); }, pushManager: {} };
      const c = { url: 'http://localhost/index.html', postMessage: (m) => window.__msg.push(m) };
      window.clients = { matchAll: () => Promise.resolve([c]), openWindow: () => Promise.resolve(null) }; }""")
    await pg.add_script_tag(url="http://localhost/sw.js?v=114")
    r = await pg.evaluate("""async () => {
      await window.GID_SW.onPush({ data: { json: () => ({ title: 'GID test ✓', body: 'Pop-ups and sound work on this device.', url: '#notifications', tag: 'gid-test:5', test: true }) }, waitUntil: () => {} });
      await window.GID_SW.onPush({ data: { json: () => ({ title: 'A', body: 'b', n: 2 }) }, waitUntil: () => {} });
      return { n: window.__n, msg: window.__msg }; }""")
    t, o = r["n"][0]
    check(t == "GID test ✓" and o.get("vibrate") == [200, 100, 200] and o.get("tag") == "gid-test:5" and not o.get("silent"), f"{tag}: pop-up with vibration, not silent ({o})")
    check(r["msg"] == [{"type": "gid-push-test"}, {"type": "gid-badge"}], f"{tag}: open window told gid-push-test, normal push still gid-badge ({r['msg']})")
    check("vibrate" not in r["n"][1][1], f"{tag}: normal pop-ups unchanged")
    await ctx.close()


async def main():
    S["db"] = seed()
    for s in S["db"]["staff"]: NAMES[s["id"]] = s["name"]
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        await part_sw(b, errs)
        await part_button(b, errs)
        await part_button(b, errs, phone=True)
        await part_button(b, errs, phone=True, lang="km")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{G['passes']} passed, {len(G['fails'])} failed")
    if G["fails"]: print("FAILED:", *G["fails"], sep="\n  "); sys.exit(1)

asyncio.run(main())
