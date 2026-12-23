"""v27: forgot password, administrator sign-in, removing old accounts, archiving completed projects.
Uses tests/fake_supabase.js for the sign-in screens (never the real database) and local mode for projects.
Run from the repo root:  python3 tests/test_v27.py   (exit code 1 if anything fails)
"""
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import harness
from harness import new_context, login
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SUPA = "https://abcdefghijk.supabase.co"
CALLS = []
ADMIN = {"ok": True}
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
        body = {}
        try:
            body = json.loads(r.request.post_data or "{}")
        except Exception:
            pass
        CALLS.append((path, body))
        if path.endswith("/rpc/gid_forgot_password"):
            res = {"ok": True}
        elif path.endswith("/rpc/gid_admin_sign_in"):
            res = {"ok": True, "token": "TOK-ADMIN", "staff_id": "s33", "name": "Admin", "must_change_password": False, "expires_at": "2099-01-01T00:00:00Z", "admin": True} if ADMIN["ok"] else {"ok": False, "error": "not_admin"}
        elif path.endswith("/rpc/gid_session"):
            res = {"ok": True, "staff_id": "s33", "name": "Admin", "account_id": "a1", "login": "012345678", "must_change_password": False}
        elif path.endswith("/rpc/gid_accounts"):
            res = {"ok": True, "can_remove": True, "accounts": [
                {"id": "acc-1", "full_name": "Old Tester", "login_phone": "85512000111", "status": "disabled", "staff_id": "s12", "created_at": "2026-11-01T01:00:00Z"},
                {"id": "acc-me", "full_name": "Admin", "login_phone": "85512345678", "status": "active", "staff_id": "s33", "created_at": "2026-11-01T01:00:00Z"}]}
        elif path.endswith("/rpc/device_beat"):
            res = "active"
        elif path.endswith("/rpc/gid_remove_account"):
            res = {"ok": True}
        else:
            res = []
        return await r.fulfill(body=json.dumps(res), content_type="application/json")
    return await harness.route(r)


async def shared_page(b, url="http://localhost/index.html", phone=False):
    vp = {"width": 390, "height": 844} if phone else {"width": 1280, "height": 800}
    ctx = await b.new_context(viewport=vp, timezone_id="Asia/Phnom_Penh", has_touch=phone, is_mobile=phone)
    await ctx.route("**/*", route)
    pg = await ctx.new_page()
    await pg.goto(url)
    return ctx, pg


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()

        # 1. Forgot password
        ctx, pg = await shared_page(b)
        await pg.wait_for_selector("#gin", timeout=15000)
        await pg.fill("#li", "012 000 111")
        await pg.click("#gin .gate-go"); await pg.click("#lforgot")
        await pg.wait_for_selector("#gfg")
        ok("forgot: phone carried over", await pg.input_value("#fl") == "012 000 111")
        await pg.click("#gfg .gate-go"); await pg.wait_for_timeout(600)
        sent = [c for c in CALLS if c[0].endswith("gid_forgot_password")]
        ok("forgot: request sent with the login", bool(sent) and sent[-1][1].get("p_login") == "012 000 111")
        ok("forgot: confirmation shown", "Request sent" in await pg.inner_text("#gcard"))
        await pg.click("#fdone"); await pg.wait_for_selector("#gin")
        ok("forgot: back to sign in", await pg.locator("#gadmin").count() == 1)
        await ctx.close()

        # 2. Administrator sign-in (separate screen, ?admin address)
        ADMIN["ok"] = False
        ctx, pg = await shared_page(b, "http://localhost/index.html?admin")
        await pg.wait_for_selector("#gad", timeout=15000)
        ok("admin: own screen at ?admin", await pg.locator(".admin-card h1").inner_text() == "Administrator sign-in")
        await pg.fill("#al", "012 345 678"); await pg.fill("#ap", "good1234"); await pg.click("#gad .gate-go"); await pg.wait_for_timeout(500)
        ok("admin: non-admin refused with a clear message", "not a System Admin" in await pg.inner_text("#aerr"))
        ADMIN["ok"] = True
        await pg.fill("#ap", "good1234"); await pg.click("#gad .gate-go")
        await pg.wait_for_selector(".rail", timeout=15000); await pg.wait_for_timeout(800)
        ok("admin: lands on Settings", (await pg.evaluate("location.hash")) == "#admin")
        ok("admin: ADMINISTRATOR label", await pg.locator(".admin-chip").count() == 1)
        # 3. Remove a disabled account (People > Accounts)
        await pg.evaluate("location.hash='#people'"); await pg.wait_for_timeout(500)
        t = pg.locator(".main .tabs .tab", has_text="Accounts")
        if await t.count():
            await t.first.click(); await pg.wait_for_timeout(800)
        rm = pg.locator(".accounts button", has_text="Remove")
        ok("accounts: Remove offered for the disabled account only", await rm.count() == 1)
        if await rm.count():
            await rm.first.click(); await pg.wait_for_selector("#modal")
            await pg.locator("#modal .form-actions .primary, #modal button[type=submit]").first.click(); await pg.wait_for_timeout(700)
            ok("accounts: remove call sent", any(c[0].endswith("gid_remove_account") and c[1].get("p_account_id") == "acc-1" for c in CALLS))
        await ctx.close()

        # staff screen links back and forth
        ctx, pg = await shared_page(b)
        await pg.wait_for_selector("#gadmin", timeout=15000); await pg.click("#gadmin")
        ok("staff screen opens the administrator sign-in", await pg.locator("#gad").count() == 1)
        await pg.click("#aback"); ok("and back to staff sign-in", await pg.locator("#gin").count() == 1)
        await ctx.close()

        # 4. Archive a completed project (local mode): desktop button, phone swipe, restore
        ctx = await new_context(b)
        pg = await ctx.new_page()
        await login(pg, "s01", "projects")
        await pg.evaluate("""() => { const k='gid-demo-v6'; const d=JSON.parse(localStorage.getItem(k)); d.projects[0].status='Completed'; localStorage.setItem(k, JSON.stringify(d)); }""")
        await login(pg, "s01", "projects"); await pg.wait_for_timeout(400)
        n0 = await pg.locator(".main table.list tbody tr").count()
        ab = pg.locator(".main .proj-arch button", has_text="Archive")
        ok("projects: Archive shown on the completed project only", await ab.count() == 1)
        await ab.first.click(); await pg.wait_for_selector("#modal")
        await pg.locator("#modal .form-actions .primary, #modal button[type=submit]").first.click(); await pg.wait_for_timeout(600)
        ok("projects: archived project left the list", await pg.locator(".main table.list tbody tr").count() == n0 - 1)
        arch = pg.locator(".main .tabs .tab", has_text="Archived (1)")
        ok("projects: Archived (1) tab next to Projects and Tasks", await arch.count() == 1)
        await arch.first.click(); await pg.wait_for_timeout(300)
        await pg.locator(".main .proj-arch button", has_text="Restore").first.click(); await pg.wait_for_timeout(500)
        ok("projects: Archived tab goes away when nothing is archived", await pg.locator(".main .tabs .tab", has_text="Archived").count() == 0)
        ok("projects: restored project is back", await pg.locator(".main table.list tbody tr").count() == n0)
        await ctx.close()

        ctx = await new_context(b, phone=True)
        pg = await ctx.new_page()
        await login(pg, "s01", "projects")
        await pg.evaluate("""() => { const k='gid-demo-v6'; const d=JSON.parse(localStorage.getItem(k)); d.projects[0].status='Completed'; localStorage.setItem(k, JSON.stringify(d)); }""")
        await login(pg, "s01", "projects"); await pg.wait_for_timeout(400)
        row = pg.locator(".main tr.swipe").first
        ok("phone: completed project row can be swiped", await row.count() == 1)
        ok("phone: Archive hidden before the swipe", not await pg.locator(".main tr.swipe .proj-arch").first.is_visible())
        box = await row.bounding_box()
        y = box["y"] + 30
        await pg.evaluate("""([x0, x1, y]) => { const tr = document.querySelector('.main tr.swipe');
            const t = (x) => new Touch({ identifier: 1, target: tr, clientX: x, clientY: y });
            tr.dispatchEvent(new TouchEvent('touchstart', { touches: [t(x0)], changedTouches: [t(x0)], bubbles: true }));
            tr.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(x1)], bubbles: true })); }""", [box["x"] + 300, box["x"] + 120, y])
        await pg.wait_for_timeout(300)
        ok("phone: swipe left shows Archive", await pg.locator(".main tr.swipe .proj-arch").first.is_visible())
        ok("phone: no horizontal overflow", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
        await ctx.close()
        await b.close()
    print("\n" + ("ALL OK" if not fails else "%d failed" % len(fails)))
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    asyncio.run(main())
