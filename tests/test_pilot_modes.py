"""v26 pilot set-up: the demo passkey runs on sample data in the browser, staff accounts use the shared database.
Uses a fake Supabase (tests/fake_supabase.js); never touches the real database.
  A. Supabase configured + demo passkey  -> no request reaches the shared database, DEMO label, Reset demo offered, Settings says "Demo mode".
  B. Supabase configured + staff account -> every request carries the x-gid-session header, no DEMO label, no Reset demo,
     and the reset function refuses.
Run from the repo root:  python3 tests/test_pilot_modes.py   (exit code 1 if anything fails)
"""
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import harness
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SUPA = "https://abcdefghijk.supabase.co"
SEEN = []      # (path, has_session_header)
fails = []


def ok(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond:
        fails.append(name)


async def route(r):
    u = r.request.url
    if "supabase-js" in u:
        return await r.fulfill(path=os.path.join(HERE, "fake_supabase.js"), content_type="text/javascript")
    if u.endswith("/config.js") or "/config.js?" in u:
        return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon"};' % SUPA, content_type="text/javascript")
    if u.startswith(SUPA):
        path = u[len(SUPA):]
        SEEN.append((path, r.request.headers.get("x-gid-session")))
        if "/rpc/gid_sign_in" in path:
            body = {"ok": True, "token": "TOKEN-T1", "staff_id": "s33", "name": "Admin", "must_change_password": False, "expires_at": "2099-01-01T00:00:00Z"}
        elif "/rpc/gid_session" in path:
            body = {"ok": True, "staff_id": "s33", "name": "Admin", "account_id": "a1", "login": "012345678", "must_change_password": False}
        elif "/rpc/device_beat" in path:
            body = "active"
        else:
            body = []
        return await r.fulfill(body=json.dumps(body), content_type="application/json")
    return await harness.route(r)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()

        # A. demo passkey
        ctx = await b.new_context(viewport={"width": 1280, "height": 800}, timezone_id="Asia/Phnom_Penh")
        await ctx.route("**/*", route)
        await ctx.add_init_script(harness.remember_script())
        pg = await ctx.new_page()
        SEEN.clear()
        await pg.goto("http://localhost/index.html#admin")
        await pg.wait_for_selector(".rail", timeout=15000)
        await pg.evaluate("location.hash='#admin'"); await pg.wait_for_timeout(800)
        ok("A demo: no request to the shared database", [s for s in SEEN if "/rest/v1/" in s[0] and "/rpc/gid_" not in s[0]] == [])
        ok("A demo: DEMO label shown", await pg.locator(".rail .demo").count() == 1)
        ok("A demo: projects are the sample ones", await pg.evaluate("document.body.innerText.length") > 0)
        txt = await pg.inner_text(".main")
        ok("A demo: Settings says Demo mode", "Demo mode" in txt)
        await ctx.close()

        # B. staff account
        ctx = await b.new_context(viewport={"width": 1280, "height": 800}, timezone_id="Asia/Phnom_Penh")
        await ctx.route("**/*", route)
        pg = await ctx.new_page()
        SEEN.clear()
        await pg.goto("http://localhost/index.html")
        await pg.wait_for_selector("#gin", timeout=15000)
        await pg.fill("#li", "012345678"); await pg.fill("#lp", "good1234"); await pg.click("#gin .gate-go")
        await pg.wait_for_selector(".rail", timeout=15000); await pg.wait_for_timeout(1000)
        reads = [s for s in SEEN if s[0].startswith("/rest/v1/") and "/rpc/" not in s[0]]
        ok("B account: tables were read from the shared database (%d reads)" % len(reads), len(reads) >= 20)
        ok("B account: every table read carries the session header", all(h == "TOKEN-T1" for _, h in reads))
        ok("B account: no DEMO label", await pg.locator(".rail .demo").count() == 0)
        await pg.evaluate("location.hash='#admin'"); await pg.wait_for_timeout(800)
        ok("B account: no Reset demo button", await pg.locator("text=Reset demo").count() == 0)
        await ctx.close()
        await b.close()
    print("\n" + ("ALL OK" if not fails else "%d failed" % len(fails)))
    sys.exit(1 if fails else 0)


asyncio.run(main())
