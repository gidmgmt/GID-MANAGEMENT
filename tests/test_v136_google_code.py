"""v136: Google instead of the code from Telegram: code screen, coming back, My account. Fake server only.
python3 tests/test_v136_google_code.py      (SHOTS=<folder> also saves pictures)"""
import asyncio, os, sys, urllib.parse as up
sys.path.insert(0, os.path.dirname(__file__))
import test_v133_app_signin as T
from playwright.async_api import async_playwright

ok, said, CALLS, BASE, APP = T.ok, T.said, T.CALLS, T.BASE, T.APP
CODE = {"ok": False, "error": "code", "challenge": "CH1", "sent": True, "backup": False, "google": True}
ME = dict(T.OK, staff_id="s33", code_on=True)
BASE.update(gid_sign_in=CODE, gid_admin_sign_in=CODE, gid_sign_in_google=ME, gid_session=dict({k: v for k, v in ME.items() if k != "token"}, account_id="a1", login="012345678"))
B = "#cgoo [data-oauth=google]"
LEFT = "(sel) => { const w = document.createTreeWalker(document.querySelector(sel), 4), o = []; let x; while (x = w.nextNode()) if (/[A-Za-z]{3,}/.test(x.nodeValue.replace(/Google|GID|Telegram|Green In Design|Management System/g, '')) && !x.parentElement.closest('.notr')) o.push(x.nodeValue.trim()); return o; }"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs, went = [], []

        async def route(r):
            if r.request.url.startswith("https://accounts.google.com"): went.append(r.request.url); return await r.fulfill(body="<h1>provider</h1>", content_type="text/html")
            return await T.route(r)

        async def page(init="", lang=None, w=390, h=844):
            ctx = await b.new_context(viewport={"width": w, "height": h}, timezone_id="Asia/Phnom_Penh", device_scale_factor=2, has_touch=w < 500, is_mobile=w < 500); await ctx.route("**/*", route)
            await ctx.add_init_script("window.GID_MEDAL_START='2999-01-01';" + init + ("try{localStorage.setItem('gid-ui', JSON.stringify({lang:'%s'}))}catch(e){}" % lang if lang else ""))
            pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); CALLS.clear(); went.clear(); await pg.goto(APP); await pg.wait_for_selector("#gin"); return ctx, pg

        async def enter(pg):
            await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "Pass1234"); await pg.click("#gin .gate-go"); await pg.wait_for_selector("#gcode")

        async def away(pg):
            await pg.wait_for_selector(B); await pg.click(B); await pg.wait_for_selector("h1:text('provider')"); return dict(up.parse_qsl(up.urlparse(went[-1]).query))

        async def shot(pg, n):
            if os.environ.get("SHOTS"): await pg.wait_for_timeout(400); await pg.screenshot(path=os.path.join(os.environ["SHOTS"], n + ".png"))

        # ---- password, Google, in ----
        ctx, pg = await page(); await enter(pg); await pg.wait_for_selector(B); await shot(pg, "code-google")
        ok("code screen: Google only, under the code box", await pg.locator("#gcode [data-oauth]").count() == 1 and await pg.is_visible("#cc") and "sent a 6-digit code" in await pg.inner_text("#chow"))
        ok("fits a phone", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth && document.querySelector('.lg-card').getBoundingClientRect().bottom <= innerHeight + 2"))
        q = await away(pg); await pg.goto(APP + "?" + up.urlencode({"code": "C1", "state": q["state"]})); await pg.wait_for_selector("#who", state="attached", timeout=15000)
        c = said("gid_sign_in_google"); ok("back: the same request is finished, no second kind of sign-in", len(c) == 1 and c[0]["p_challenge"] == "CH1" and c[0]["p_ticket"] == "T" * 64 and not said("gid_oauth_sign_in"), c)
        kept = await pg.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)"); ok("stays signed in; no password and no request kept on the phone", "TOK" in kept and "Pass1234" not in kept and "CH1" not in kept)
        # My account
        await pg.evaluate("document.getElementById('who').click()"); await pg.wait_for_selector("#ways-rec"); ok("My account: connect Google now", "Connect Google now" in await pg.inner_text("#ways-rec")); await shot(pg, "account-connect")
        BASE["gid_my_sign_in"] = {"ok": True, "no_password": False, "list": [{"provider": "google", "label": "me@example.com"}]}; await pg.reload(); await pg.wait_for_selector("#who", state="attached", timeout=15000); await pg.evaluate("document.getElementById('who').click()"); await pg.wait_for_selector("#ways-rec")
        ok("connected: how to use it", "type your password, then continue with Google" in await pg.inner_text("#ways-rec")); await shot(pg, "account-ok"); await ctx.close()
        BASE["gid_session"]["code_on"] = False; ctx, pg = await page(); await pg.evaluate("localStorage.setItem('gid-session','TOK')"); await pg.reload(); await pg.wait_for_selector("#who", state="attached", timeout=15000); await pg.evaluate("document.getElementById('who').click()"); await pg.wait_for_selector(".ways li")
        ok("other staff: no such line", not await pg.locator("#ways-rec").count()); await ctx.close(); BASE["gid_session"]["code_on"] = True

        # ---- wrong Google, too late, cancelled ----
        for ans, text in (("google_wrong", "not the Google account you connected"), ("code_old", "took too long"), ("ticket_old", "took too long")):
            BASE["gid_sign_in_google"] = {"ok": False, "error": ans}; ctx, pg = await page(); await enter(pg); q = await away(pg); await pg.goto(APP + "?" + up.urlencode({"code": "C1", "state": q["state"]})); await pg.wait_for_selector("#gin"); await pg.wait_for_timeout(200)
            ok("message: " + ans, text in await pg.inner_text("#gmsg"), await pg.inner_text("#gmsg")); await ctx.close()
        BASE["gid_sign_in_google"] = ME; ctx, pg = await page(); await enter(pg); q = await away(pg); await pg.goto(APP + "?" + up.urlencode({"error": "access_denied", "state": q["state"]})); await pg.wait_for_selector("#gin"); ok("cancelled at Google", "did not finish" in await pg.inner_text("#gmsg")); await ctx.close()

        # ---- no Telegram; nothing connected; Google came first; older database ----
        BASE["gid_sign_in"] = dict(CODE, sent=False); ctx, pg = await page(); await enter(pg); await pg.wait_for_selector(B); ok("no Telegram: Google is the way in", "Continue with the Google account" in await pg.inner_text("#chow"), await pg.inner_text("#chow")); await shot(pg, "no-telegram"); await ctx.close()
        BASE["gid_sign_in"] = {k: v for k, v in CODE.items() if k != "google"}; ctx, pg = await page(); await enter(pg); await pg.wait_for_timeout(500); ok("database not updated yet: the screen is as before", not await pg.is_visible("#cgoo")); await ctx.close()
        BASE["gid_oauth_sign_in"] = dict(CODE, google=False); BASE["gid_sign_in"] = CODE; ctx, pg = await page(); await pg.wait_for_selector("#p-in [data-oauth=google]"); await pg.click("#p-in [data-oauth=google]"); await pg.wait_for_selector("h1:text('provider')"); q = dict(up.parse_qsl(up.urlparse(went[-1]).query))
        await pg.goto(APP + "?" + up.urlencode({"code": "C1", "state": q["state"]})); await pg.wait_for_selector("#gcode"); await pg.wait_for_timeout(500); ok("Google came first: no Google button, and it says what to do", not await pg.is_visible("#cgoo") and "phone number and password first" in await pg.inner_text("#gcode")); await shot(pg, "google-first"); await ctx.close(); BASE["gid_oauth_sign_in"] = T.OK

        # ---- a new code; administrator screen; shared computer ----
        ctx, pg = await page(); await enter(pg); BASE["gid_sign_in"] = dict(CODE, challenge="CH2"); await pg.click("#cnew"); await pg.wait_for_timeout(400); q = await away(pg); await pg.goto(APP + "?" + up.urlencode({"code": "C1", "state": q["state"]})); await pg.wait_for_selector("#who", state="attached", timeout=15000); ok("after a new code: the newest request is used", said("gid_sign_in_google")[-1]["p_challenge"] == "CH2"); await ctx.close(); BASE["gid_sign_in"] = CODE
        ctx, pg = await page(w=1366, h=768); await pg.goto(APP + "?admin"); await pg.wait_for_selector("#gad"); await pg.fill("#al", "012345678"); await pg.fill("#ap", "Pass1234"); await pg.click("#gad .gate-go"); await pg.wait_for_selector("#gcode"); await pg.wait_for_selector(B); await shot(pg, "computer"); q = await away(pg)
        await pg.goto(APP + "?" + up.urlencode({"code": "C1", "state": q["state"]})); await pg.wait_for_selector("#who", state="attached", timeout=15000)
        ok("administrator: lands on Settings; Remember off: nothing is kept", "#admin" in pg.url and await pg.evaluate("localStorage.getItem('gid-session')") is None, pg.url); await ctx.close()

        # ---- Android app ----
        ctx, pg = await page(T.NATIVE); await enter(pg); await pg.wait_for_selector(B); await pg.click(B); await pg.wait_for_function("window.OUT.length === 1"); q = dict(up.parse_qsl(up.urlparse((await pg.evaluate("window.OUT"))[0]).query))
        ok("app: the browser opens, the code can still be typed", q["state"].startswith("app.") and await pg.is_enabled("#gcode .gate-go") and await pg.is_enabled(B))
        await pg.evaluate("(q) => { setTimeout(() => GID_OAUTH.arrived(q), 0); }", up.urlencode({"code": "C5", "state": q["state"]})); await pg.wait_for_selector("#who", state="attached", timeout=15000); ok("app: in", len(said("gid_sign_in_google")) == 1); await ctx.close()
        BASE["gid_sign_in"] = dict(CODE, sent=False, backup=True); ctx, pg = await page("window.GIDNative={info:()=>'{\"app\":\"gid\"}'};"); await enter(pg); await pg.wait_for_timeout(500); ok("old app: no button, asks for a backup code", not await pg.is_visible("#cgoo") and "backup codes" in await pg.inner_text("#chow")); await ctx.close()

        # ---- Khmer ----
        ctx, pg = await page(lang="km"); await enter(pg); await pg.wait_for_selector(B); await pg.wait_for_timeout(400); left = await pg.evaluate(LEFT, ".lg-card"); ok("code screen all in Khmer", not left, left); await shot(pg, "km-code"); q = await away(pg)
        await pg.goto(APP + "?" + up.urlencode({"code": "C1", "state": q["state"]})); await pg.wait_for_selector("#who", state="attached", timeout=15000); await pg.evaluate("document.getElementById('who').click()"); await pg.wait_for_selector("#ways-rec"); await pg.wait_for_timeout(400); left = await pg.evaluate(LEFT, "#ways-box"); ok("My account line in Khmer", not left, left); await ctx.close()
        ok("no page errors", not errs, errs); await b.close()
    print("\n%d failed" % len(T.fails) if T.fails else "\nall passed"); sys.exit(1 if T.fails else 0)

asyncio.run(main())
