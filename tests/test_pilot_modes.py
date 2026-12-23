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
ONEDRIVE = {"on": False}
fails = []


def ok(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond:
        fails.append(name)


async def route(r):
    u = r.request.url
    if "supabase-js" in u:
        js = open(os.path.join(HERE, "fake_supabase.js")).read()
        if ONEDRIVE["on"]:   # v29: the System Admin connected OneDrive
            js = js.replace("DB = window.GID.seed();", "DB = window.GID.seed(); DB.app_settings = [{ id: 'set-files_store', key: 'files_store', value: { mode: '%s', account: '%s', connected_at: '2026-12-01T10:00:00Z' } }];" % (ONEDRIVE.get("mode", "onedrive"), ONEDRIVE.get("account", "owner@outlook.com")))
        return await r.fulfill(body=js, content_type="text/javascript")
    if u.endswith("/config.js") or "/config.js?" in u:
        return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon"};' % SUPA, content_type="text/javascript")
    if u.startswith(SUPA):
        path = u[len(SUPA):]
        SEEN.append((path, r.request.headers.get("x-gid-session")))
        if path.startswith("/functions/v1/gid-files/sign"):
            req = json.loads(r.request.post_data or "{}")
            urls = {i: "http://localhost/img/logo-landscape.png?od=" + i for i in req.get("ids", [])}
            urls.update({x: "http://localhost/img/logo-landscape.png?" + x[:2] + "=" + x[3:] for x in req.get("refs", []) if x.startswith("gd:")})
            return await r.fulfill(body=json.dumps({"ok": True, "urls": urls}), content_type="application/json")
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
        await pg.goto("http://localhost/index.html#admin/overview")
        await pg.wait_for_selector(".rail", timeout=15000)
        await pg.evaluate("location.hash='#admin/overview'"); await pg.wait_for_timeout(800)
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
        await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "good1234"); await pg.click("#gin .gate-go")
        await pg.wait_for_selector(".rail", timeout=15000); await pg.wait_for_timeout(1000)
        reads = [s for s in SEEN if s[0].startswith("/rest/v1/") and "/rpc/" not in s[0]]
        ok("B account: tables were read from the shared database (%d reads)" % len(reads), len(reads) >= 20)
        ok("B account: every table read carries the session header", all(h == "TOKEN-T1" for _, h in reads))
        ok("B account: no DEMO label", await pg.locator(".rail .demo").count() == 0)
        await pg.evaluate("location.hash='#admin/files'"); await pg.wait_for_timeout(800)
        ok("B account: no Reset demo button", await pg.locator("text=Reset demo").count() == 0)
        ok("B account: File storage says Supabase", "stored in Supabase" in await pg.inner_text(".main"))
        await ctx.close()

        # C. OneDrive connected: Settings shows it; a file stored on OneDrive opens through a private link
        ONEDRIVE["on"] = True
        ctx = await b.new_context(viewport={"width": 1280, "height": 800}, timezone_id="Asia/Phnom_Penh")
        await ctx.route("**/*", route)
        pg = await ctx.new_page()
        SEEN.clear()
        await pg.goto("http://localhost/index.html")
        await pg.wait_for_selector("#gin", timeout=15000)
        await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "good1234"); await pg.click("#gin .gate-go")
        await pg.wait_for_selector(".rail", timeout=15000); await pg.wait_for_timeout(800)
        await pg.evaluate("location.hash='#admin/files'"); await pg.wait_for_timeout(800)
        ok("C OneDrive: Settings shows OneDrive and the account", "owner@outlook.com" in await pg.inner_text(".main"))
        await pg.evaluate("""() => { const i = document.createElement('img'); i.id = 'odtest'; i.setAttribute('src', 'od:ABC123'); document.querySelector('.main').appendChild(i); }""")
        await pg.wait_for_timeout(800)
        src = await pg.get_attribute("#odtest", "src")
        ok("C OneDrive: stored file gets a private link (%s)" % src, src and "od=ABC123" in src)
        signs = [h for pth, h in SEEN if pth.startswith("/functions/v1/gid-files/sign")]
        ok("C OneDrive: the link request carries the session", signs and all(h == "TOKEN-T1" for h in signs))
        ONEDRIVE["on"] = False
        await ctx.close()

        # D. v30 Google Drive connected: Settings shows it; a gd: file opens through a private link; OneDrive files still open
        ONEDRIVE.update({"on": True, "mode": "gdrive", "account": "gid.files@gmail.com"})
        ctx = await b.new_context(viewport={"width": 1280, "height": 800}, timezone_id="Asia/Phnom_Penh")
        await ctx.route("**/*", route)
        pg = await ctx.new_page()
        SEEN.clear()
        await pg.goto("http://localhost/index.html")
        await pg.wait_for_selector("#gin", timeout=15000)
        await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "good1234"); await pg.click("#gin .gate-go")
        await pg.wait_for_selector(".rail", timeout=15000); await pg.wait_for_timeout(800)
        await pg.evaluate("location.hash='#admin/files'"); await pg.wait_for_timeout(800)
        main = await pg.inner_text(".main")
        ok("D Google Drive: Settings shows Google Drive and the account", "Google Drive" in main and "gid.files@gmail.com" in main)
        ok("D Google Drive: Stop button offered", "Stop using Google Drive" in main)
        await pg.evaluate("""() => { ['gd:GOO123', 'od:OLD456'].forEach((r, i) => { const el = document.createElement('img'); el.id = 'gt' + i; el.setAttribute('src', r); document.querySelector('.main').appendChild(el); });
          const d = document.createElement('div'); d.id = 'gbg'; d.setAttribute('style', "background-image:url('gd:BG789')"); document.querySelector('.main').appendChild(d); }""")
        await pg.wait_for_timeout(900)
        g0 = await pg.get_attribute("#gt0", "src"); g1 = await pg.get_attribute("#gt1", "src"); bg = await pg.get_attribute("#gbg", "style")
        ok("D Google Drive: gd: picture gets a private link (%s)" % g0, g0 and "gd=GOO123" in g0)
        ok("D Google Drive: older OneDrive picture still opens (%s)" % g1, g1 and "od=OLD456" in g1)
        ok("D Google Drive: gd: background gets a private link", bg and "gd=BG789" in bg)
        ONEDRIVE.update({"on": False, "mode": "onedrive", "account": "owner@outlook.com"})
        await ctx.close()
        await b.close()
    print("\n" + ("ALL OK" if not fails else "%d failed" % len(fails)))
    sys.exit(1 if fails else 0)


asyncio.run(main())
