"""v131: Continue with Google / Telegram: buttons, connect once, new account, My account. Fake server only, never Google, Telegram or the
real database.   python3 tests/test_v131_ui.py      (SHOTS=<folder> also saves pictures)"""
import asyncio, json, os, sys, urllib.parse as up
sys.path.insert(0, os.path.dirname(__file__))
import harness
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); SUPA = "https://abcdefghijk.supabase.co"; APP = "http://localhost/index.html"
CFG = {"redirect": "http://localhost/index.html", "google": {"id": "GID1", "auth": "https://accounts.google.com/o/oauth2/v2/auth", "scope": "openid email profile"}, "telegram": {"id": "TID1", "auth": "https://oauth.telegram.org/auth", "scope": "openid profile phone"}}
OK = {"ok": True, "token": "TOK", "staff_id": "s13", "name": "Site", "must_change_password": False, "expires_at": "2099-01-01T00:00:00Z", "code_on": False, "backup_left": 0}
LINK = {"ok": False, "error": "link", "provider": "google", "label": "dara@gmail.com", "name": "Dara Sok", "phone": "", "email": "dara@gmail.com"}
CALLS, WENT, ANS, fails = [], [], {}, []
BASE = {"gid_session": {k: v for k, v in dict(OK, account_id="a1", login="012345678").items() if k != "token"}, "device_beat": "active", "gid_sign_in": OK, "gid_oauth_sign_in": OK, "gid_oauth_link": {"ok": True}, "gid_oauth_unlink": {"ok": True},
        "gid_oauth_sign_up": {"ok": True, "status": "pending"}, "gid_my_sign_in": {"ok": True, "no_password": False, "list": [{"provider": "google", "label": "dara@gmail.com"}]}, "gid_sign_out": {"ok": True}}


def ok(name, cond, info=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else "  " + str(info)), flush=True)
    if not cond: fails.append(name)


async def route(r):
    u = r.request.url
    if "supabase-js" in u: return await r.fulfill(path=os.path.join(HERE, "fake_supabase.js"), content_type="text/javascript")
    if "/config.js" in u: return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon"};' % SUPA, content_type="text/javascript")
    if u.startswith(("https://accounts.google.com", "https://oauth.telegram.org")):
        WENT.append(u); return await r.fulfill(body="<h1>provider</h1>", content_type="text/html")
    if u.startswith(SUPA):
        name = u.split("?")[0].split("/")[-1]
        try: body = json.loads(r.request.post_data or "{}")
        except Exception: body = {}
        CALLS.append((name, body)); H = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
        if r.request.method == "OPTIONS": return await r.fulfill(status=200, headers=H)
        if name == "config": return await (r.fulfill(body=json.dumps(ANS.get("config", CFG)), headers=H, content_type="application/json") if ANS.get("config", 1) else r.fulfill(status=404, body="{}", headers=H))
        if name == "exchange": return await r.fulfill(body=json.dumps(ANS.get("exchange", {"ok": True, "ticket": "T" * 64})), headers=H, content_type="application/json")
        return await r.fulfill(body=json.dumps(ANS.get(name, BASE.get(name, []))), content_type="application/json")
    return await harness.route(r)


def said(n): return [b for x, b in CALLS if x == n]


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []

        async def page(phone=False, lang=None, init="", w=1366, h=768):
            ctx = await b.new_context(viewport={"width": 390, "height": 844} if phone else {"width": w, "height": h}, timezone_id="Asia/Phnom_Penh", has_touch=phone, is_mobile=phone, device_scale_factor=2 if phone else 1)
            await ctx.route("**/*", route)
            await ctx.add_init_script("window.GID_MEDAL_START='2999-01-01';" + init + ("try{localStorage.setItem('gid-ui', JSON.stringify({lang:'%s'}))}catch(e){}" % lang if lang else ""))
            pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); await pg.goto(APP); await pg.wait_for_selector("#gin"); return ctx, pg

        async def shot(pg, n):
            if os.environ.get("SHOTS"): await pg.wait_for_timeout(400); await pg.screenshot(path=os.path.join(os.environ["SHOTS"], n + ".png"))

        async def away(pg, sel):
            WENT.clear(); await pg.click(sel); await pg.wait_for_selector("h1:text('provider')"); return dict(up.parse_qsl(up.urlparse(WENT[0]).query))

        async def back(pg, q, **kw): await pg.goto(APP + "?" + up.urlencode(dict({"code": "CODE1", "state": q["state"]}, **kw)))
        G = "#p-in [data-oauth=google]"; T = "#p-in [data-oauth=telegram]"

        # ---- the buttons ----
        ctx, pg = await page(phone=True); await pg.wait_for_selector(G)
        ok("both buttons under Next", await pg.is_visible(G) and await pg.is_visible(T))
        ok("phone: everything fits in the screen", await pg.evaluate("document.documentElement.scrollWidth <= 390 && document.querySelector('.lg-card').getBoundingClientRect().bottom <= 846 && document.querySelector('.lg-sl').getBoundingClientRect().bottom <= document.querySelector('.lg-card').getBoundingClientRect().top + 1"), await pg.evaluate("JSON.stringify([document.querySelector('.lg-card').getBoundingClientRect(), document.querySelector('.lg-sl').getBoundingClientRect()])"))
        await shot(pg, "phone-1"); await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); ok("not on the password question", not await pg.is_visible(G)); await pg.click("[data-lgback] >> visible=true")
        q = await away(pg, G)
        ok("goes to Google with a one-time secret kept on the phone", WENT[0].startswith("https://accounts.google.com/") and q["code_challenge_method"] == "S256" and len(q["code_challenge"]) == 43 and len(q["state"]) == 43 and q["client_id"] == "GID1" and "verifier" not in WENT[0], q)

        # ---- one tap ----
        CALLS.clear(); await back(pg, q); await pg.wait_for_selector(".rail, .mnav, #who", state="attached", timeout=15000)
        x = said("exchange")[0]; ok("back: signed in", x["code"] == "CODE1" and x["nonce"] == q["nonce"] and said("gid_oauth_sign_in")[0]["p_ticket"] == "T" * 64)
        ok("address cleaned", "code=" not in pg.url and "state=" not in pg.url, pg.url); ok("stays signed in", await pg.evaluate("localStorage.getItem('gid-session')") == "TOK")

        # ---- My account ----
        await pg.evaluate("document.getElementById('who').click()"); await pg.wait_for_selector(".ways li"); t = await pg.inner_text("#ways-box")
        ok("My account: Google connected, Telegram not, password always", "dara@gmail.com" in t and "Not connected" in t and "Always works" in t, t); await shot(pg, "account")
        await pg.click(".ways button:text('Remove')"); await pg.click("#modal button[type=submit]"); await pg.wait_for_timeout(500); ok("Remove", said("gid_oauth_unlink") and said("gid_oauth_unlink")[0]["p_provider"] == "google")
        await pg.wait_for_selector(".ways li"); q = await away(pg, ".ways button:text('Connect')"); ok("Connect goes to Telegram", WENT[0].startswith("https://oauth.telegram.org/auth") and "phone" in q["scope"])
        CALLS.clear(); await back(pg, q); await pg.wait_for_selector("input[name=oap]", timeout=15000); ok("the password is asked first", not said("gid_oauth_link")); await shot(pg, "connect")
        ANS["gid_oauth_link"] = {"ok": False, "error": "wrong"}; await pg.fill("input[name=oap]", "bad"); await pg.click("#modal button[type=submit]"); await pg.wait_for_timeout(400); ok("wrong password: stays open", await pg.is_visible("input[name=oap]"))
        ANS.pop("gid_oauth_link"); await pg.fill("input[name=oap]", "Pass1234"); await pg.click("#modal button[type=submit]"); await pg.wait_for_timeout(500); ok("connected", said("gid_oauth_link")[-1] == {"p_token": "TOK", "p_ticket": "T" * 64, "p_password": "Pass1234"})
        await ctx.close()

        # ---- first time: connect once ----
        ANS["gid_oauth_sign_in"] = LINK; ctx, pg = await page(phone=True); await pg.wait_for_selector(G); q = await away(pg, G); CALLS.clear(); await back(pg, q); await pg.wait_for_selector("#glk")
        ok("shows which Google account", "dara@gmail.com" in await pg.inner_text(".lg-card")); await shot(pg, "link")
        ANS["gid_sign_in"] = {"ok": False, "error": "wrong"}; await pg.fill("#kl", "012345678"); await pg.fill("#kp", "bad"); await pg.click("#glk .gate-go"); await pg.wait_for_timeout(300); ok("wrong password: message, nothing connected", "Wrong phone/email or password." in await pg.inner_text("#kerr") and not said("gid_oauth_link"))
        ANS["gid_sign_in"] = {"ok": False, "error": "code", "challenge": "CH", "sent": True, "backup": False}; ANS["gid_sign_in_code"] = OK
        await pg.fill("#kp", "Pass1234"); await pg.click("#glk .gate-go"); await pg.wait_for_selector("#gcode"); ok("MD, admin, HR: the code first", not said("gid_oauth_link"))
        await pg.fill("#cc", "123456"); await pg.click("#gcode .gate-go"); await pg.wait_for_selector("#who", state="attached", timeout=15000); ok("then connected and in", len(said("gid_oauth_link")) == 1 and said("gid_oauth_link")[0]["p_password"] == "Pass1234")
        await ctx.close()
        ctx, pg = await page(); await pg.wait_for_selector(G); q = await away(pg, G); CALLS.clear(); await back(pg, q); await pg.wait_for_selector("#glk"); await pg.fill("#kl", "012345678"); await pg.fill("#kp", "Pass1234"); await pg.click("#glk .gate-go"); await pg.wait_for_selector("#gcode")
        await pg.click("#cback"); await pg.wait_for_selector("#gin"); ANS.pop("gid_sign_in"); await pg.fill("#li", "012999999"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "Other123"); await pg.click("#gin .gate-go"); await pg.wait_for_selector("#who", state="attached", timeout=15000)
        ok("going back forgets it: the next person is not connected to it", not said("gid_oauth_link")); await ctx.close()

        # ---- new account ----
        ctx, pg = await page(phone=True); await pg.click("#t-up"); await pg.wait_for_selector("#p-up [data-oauth=google]"); await shot(pg, "up"); q = await away(pg, "#p-up [data-oauth=google]"); CALLS.clear(); await back(pg, q); await pg.wait_for_selector("#gnw")
        ok("name filled in, no password asked", await pg.input_value("#wn") == "Dara Sok" and not await pg.locator("#gnw input[type=password]").count()); await shot(pg, "new")
        await pg.fill("#wj", "Site"); await pg.click("#gnw .gate-go"); await pg.wait_for_selector("#gin"); ok("waits for approval", "Request sent" in await pg.inner_text("#gmsg") and said("gid_oauth_sign_up")[0]["p_note"] == "Site"); await ctx.close()

        # ---- messages ----
        for ans, text in (({"ok": False, "error": "pending"}, "waiting for approval"), ({"ok": False, "error": "use_password"}, "sign in with your phone number and password"), ({"ok": False, "error": "disabled"}, "cannot sign in")):
            ANS["gid_oauth_sign_in"] = ans; ctx, pg = await page(); await pg.wait_for_selector(T); q = await away(pg, T); await back(pg, q); await pg.wait_for_selector("#gin"); ok("message: " + ans["error"], text in await pg.inner_text("#gmsg")); await ctx.close()
        ANS.pop("gid_oauth_sign_in"); ctx, pg = await page(); await pg.wait_for_selector(G); q = await away(pg, G); await pg.goto(APP + "?error=access_denied&state=" + q["state"]); await pg.wait_for_selector("#gin"); ok("cancelled at Google", "did not finish" in await pg.inner_text("#gmsg"))
        CALLS.clear(); q = await away(pg, G); await pg.goto(APP + "?code=EVIL&state=other"); await pg.wait_for_selector("#gin"); await pg.wait_for_timeout(500); ok("an answer this phone did not ask for is ignored", not said("exchange") and "EVIL" not in pg.url)
        await back(pg, q); await pg.wait_for_selector("#who", state="attached", timeout=15000); CALLS.clear(); await ctx.close()
        ANS["exchange"] = {"ok": False, "error": "refused"}; ctx, pg = await page(); await pg.wait_for_selector(G); q = await away(pg, G); await back(pg, q); await pg.wait_for_selector("#gin"); ok("Google refuses: try again", "did not work" in await pg.inner_text("#gmsg")); ANS.pop("exchange"); await ctx.close()

        # ---- switched off, Android app, Khmer ----
        ANS["config"] = dict(CFG, telegram=None); ctx, pg = await page(); await pg.wait_for_selector(G); ok("only Google switched on", not await pg.locator("[data-oauth=telegram]").count()); await ctx.close()
        ANS["config"] = 0; ctx, pg = await page(); await pg.wait_for_timeout(800); ok("helper not there: the screen is as before", not await pg.locator("[data-oauth]").count() and not await pg.locator(".lg-or").count()); await ctx.close(); ANS.pop("config")
        ctx, pg = await page(init="window.GIDNative={info:()=>'{\"app\":\"gid\"}'};"); await pg.wait_for_timeout(800); ok("GID's Android app before 3.3: no buttons", not await pg.locator("[data-oauth]").count()); await ctx.close()
        ctx, pg = await page(phone=True, lang="km"); await pg.wait_for_selector(G); ok("Khmer button", "បន្តជាមួយ Google" in await pg.inner_text(G)); await shot(pg, "km-1")
        ANS["gid_oauth_sign_in"] = LINK; q = await away(pg, G); await back(pg, q); await pg.wait_for_selector("#glk"); await shot(pg, "km-link")
        left = await pg.evaluate("(() => { const w = document.createTreeWalker(document.querySelector('.lg-card'), 4), o = []; let x; while (x = w.nextNode()) if (/[A-Za-z]{3,}/.test(x.nodeValue.replace(/Google|GID/g, '')) && !x.parentElement.closest('.notr')) o.push(x.nodeValue.trim()); return o; })()"); ok("connect screen all in Khmer", not left, left); await ctx.close()
        for w, h in ((1366, 768), (360, 640)):
            ctx, pg = await page(w=w, h=h); await pg.wait_for_selector(G); ok("no sideways scroll %dx%d" % (w, h), await pg.evaluate("document.documentElement.scrollWidth <= innerWidth")); await shot(pg, "w%d" % w); await ctx.close()
        ok("no page errors", not errs, errs); await b.close()
    print("\n%d failed" % len(fails) if fails else "\nall passed"); sys.exit(1 if fails else 0)

asyncio.run(main())
