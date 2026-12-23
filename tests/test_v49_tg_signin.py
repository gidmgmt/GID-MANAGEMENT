"""v49 fixes, with a fake Supabase (tests/fake_supabase.js); never touches the real database.
  A. Sign in on a phone whose old device id was marked "signed out": the person stays in (new device id), no sign-out call.
  B. A real sign-out of the device by the System Admin, later, still signs the person out.
  C. Sign out, then sign in again on the same phone: a new device id, the person stays in.
  D. Send to my Telegram: two quick taps = one request; the button shows Sending… and is locked while it sends.
Run from the repo root:  python3 tests/test_v49_tg_signin.py
"""
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import harness
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SUPA = "https://abcdefghijk.supabase.co"
CALLS = []
BEAT = {"mode": "stale"}   # stale: the id STALE answers "signed out"; kill: every id answers "terminated"
STALE = "stale-device-id-0001"
fails = []
def ok(name, cond):
    print(("PASS " if cond else "FAIL ") + name, flush=True)
    if not cond: fails.append(name)

async def route(r):
    u = r.request.url
    if "supabase-js" in u:
        js = open(os.path.join(HERE, "fake_supabase.js")).read()
        js = js.replace("DB = window.GID.seed();", "DB = window.GID.seed(); DB.staff.forEach(function(s){ if (s.id==='s33') s.telegram_chat_id='999'; });")
        return await r.fulfill(body=js, content_type="text/javascript")
    if u.endswith("/config.js") or "/config.js?" in u:
        return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon"};' % SUPA, content_type="text/javascript")
    if u.startswith(SUPA):
        path = u[len(SUPA):]
        try: body_in = json.loads(r.request.post_data or "{}")
        except Exception: body_in = {}
        CALLS.append((path, body_in))
        if "/gid-files/report-telegram" in path:
            if r.request.method == "OPTIONS": return await r.fulfill(status=200, body="")
            await asyncio.sleep(1.5)
            return await r.fulfill(body=json.dumps({"ok": True, "photos": 3, "missing": 0}), content_type="application/json")
        if "/rpc/gid_sign_in" in path:
            body = {"ok": True, "token": "TOKEN-T1", "staff_id": "s33", "name": "Admin", "must_change_password": False, "expires_at": "2099-01-01T00:00:00Z"}
        elif "/rpc/gid_session" in path:
            body = {"ok": True, "staff_id": "s33", "name": "Admin", "account_id": "a1", "login": "012345678", "must_change_password": False}
        elif "/rpc/gid_sign_out" in path:
            body = {"ok": True}
        elif "/rpc/device_beat" in path:
            pid = body_in.get("p_id")
            body = "terminated" if BEAT["mode"] == "kill" else ("signed out" if pid == STALE else "active")
        else:
            body = []
        return await r.fulfill(body=json.dumps(body), content_type="application/json")
    return await harness.route(r)

def count(p): return len([c for c in CALLS if p in c[0]])

async def sign_in(pg):
    await pg.wait_for_selector("#gin", timeout=15000)
    await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "good1234"); await pg.click("#gin .gate-go")
    await pg.wait_for_selector(".rail", timeout=15000)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for phone in (False, True):
            tag = "phone" if phone else "desktop"
            ctx = await b.new_context(viewport={"width": 390, "height": 844} if phone else {"width": 1280, "height": 800}, timezone_id="Asia/Phnom_Penh")
            await ctx.route("**/*", route)
            await ctx.add_init_script("try{ if(!sessionStorage.getItem('seeded')){ localStorage.setItem('gid-device-id','%s'); sessionStorage.setItem('seeded','1'); } }catch(e){}" % STALE)
            pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            CALLS.clear(); BEAT["mode"] = "stale"
            await pg.goto("http://localhost/index.html")
            await sign_in(pg); await pg.wait_for_timeout(3000)
            dev = await pg.evaluate("localStorage.getItem('gid-device-id')")
            ok(f"{tag} A: still signed in after sign-in on a phone marked signed out", await pg.locator(".rail").count() == 1 and await pg.locator("#gin").count() == 0)
            ok(f"{tag} A: no sign-out sent to the server", count("/rpc/gid_sign_out") == 0)
            ok(f"{tag} A: the phone got a new device id ({dev})", dev and dev != STALE)
            ok(f"{tag} A: fresh sign-in mark cleared", await pg.evaluate("sessionStorage.getItem('gid-fresh-signin')") is None)
            # D. Telegram: open a site report and tap twice quickly
            await pg.evaluate("location.hash='#daily'"); await pg.wait_for_timeout(1200)
            row = pg.locator("table.list tbody tr, .list-cards > *").filter(has_text="End of day").first
            if await row.count() == 0: row = pg.locator("table.list tbody tr, .list-cards > *").first
            await row.click(); await pg.wait_for_timeout(800)
            tg = pg.locator("#modal .btn", has_text="Send to my Telegram").first
            ok(f"{tag} D: report has Send to my Telegram", await tg.count() == 1)
            n0 = count("/gid-files/report-telegram")
            await tg.click()
            await pg.wait_for_timeout(150)
            label = await pg.locator("#modal button:has-text('Sending…')").count()
            await pg.evaluate("() => { const b=[...document.querySelectorAll('#modal button')].find(x=>/Sending|Send to my Telegram/.test(x.textContent)); if(b){ b.disabled=false; b.click(); b.click(); } }")
            await pg.wait_for_timeout(2500)
            posts = len([c for c in CALLS[n0:] if "/gid-files/report-telegram" in c[0]])
            ok(f"{tag} D: button showed Sending… while sending", label == 1)
            ok(f"{tag} D: three taps sent ONE request ({posts})", posts == 1)
            toasts = await pg.evaluate("[...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | ')")
            ok(f"{tag} D: told the person it was sent", "sent to your Telegram with 3 photos" in toasts)
            ok(f"{tag} D: button back to normal", await pg.locator("#modal .btn", has_text="Send to my Telegram").count() == 1)
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
            # B. the System Admin signs this device out later: the person is signed out
            BEAT["mode"] = "kill"
            await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(2500)
            ok(f"{tag} B: a real device sign-out by the System Admin still signs out", count("/rpc/gid_sign_out") >= 1)
            await pg.wait_for_timeout(1500)
            # C. sign in again on the same phone, then sign out and in again
            BEAT["mode"] = "stale"
            if await pg.locator("#gin").count() == 0: await pg.goto("http://localhost/index.html")
            await sign_in(pg); await pg.wait_for_timeout(2500)
            ok(f"{tag} C: signed in again after the device sign-out", await pg.locator(".rail").count() == 1)
            before = await pg.evaluate("localStorage.getItem('gid-device-id')")
            await pg.evaluate("document.querySelector('.lockbtn').click()"); await pg.wait_for_timeout(2000)
            ok(f"{tag} C: Sign out forgets the device id", await pg.evaluate("localStorage.getItem('gid-device-id')") != before)
            if await pg.locator("#gin").count() == 0: await pg.goto("http://localhost/index.html")
            outs = count("/rpc/gid_sign_out")
            await sign_in(pg); await pg.wait_for_timeout(3000)
            ok(f"{tag} C: signed in again and stays in", await pg.locator(".rail").count() == 1 and count("/rpc/gid_sign_out") == outs)
            ok(f"{tag}: no page errors {errs[:2]}", not errs)
            await ctx.close()
        await b.close()
    print("\n" + ("ALL OK" if not fails else "%d failed" % len(fails)))
    sys.exit(1 if fails else 0)

asyncio.run(main())
