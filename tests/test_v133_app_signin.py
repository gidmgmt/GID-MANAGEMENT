"""v133: Continue with Google / Telegram inside GID's own Android app (3.3). The app side is a small stand-in for window.GIDNative; fake server
only.   python3 tests/test_v133_app_signin.py      (SHOTS=<folder> also saves pictures)"""
import asyncio, json, os, sys, urllib.parse as up
sys.path.insert(0, os.path.dirname(__file__))
import harness
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); SUPA = "https://abcdefghijk.supabase.co"; APP = "http://localhost/index.html"
CFG = {"redirect": APP, "google": {"id": "GID1", "auth": "https://accounts.google.com/o/oauth2/v2/auth", "scope": "openid email profile"}, "telegram": {"id": "TID1", "auth": "https://oauth.telegram.org/auth", "scope": "openid profile phone"}}
OK = {"ok": True, "token": "TOK", "staff_id": "s13", "name": "Site", "must_change_password": False, "expires_at": "2099-01-01T00:00:00Z", "code_on": False, "backup_left": 0}
BASE = {"config": CFG, "exchange": {"ok": True, "ticket": "T" * 64}, "gid_oauth_sign_in": OK, "device_beat": "active", "gid_session": {k: v for k, v in dict(OK, account_id="a1", login="012345678").items() if k != "token"},
        "gid_my_sign_in": {"ok": True, "no_password": False, "list": []}, "gid_oauth_link": {"ok": True}}
NATIVE = "window.OUT=[];window.GIDNative={info:()=>'{\"app\":\"gid\",\"v\":\"3.3\"}',notifyState:()=>'denied',pushToken:()=>'',askNotify(){},setBadge(){},saveFile:()=>true,openExternal(){},signIn(u){window.OUT.push(u)}};"
CALLS, fails = [], []


def ok(name, cond, info=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else "  " + str(info)), flush=True)
    if not cond: fails.append(name)


async def route(r):
    u = r.request.url
    if "supabase-js" in u: return await r.fulfill(path=os.path.join(HERE, "fake_supabase.js"), content_type="text/javascript")
    if "/config.js" in u: return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon"};' % SUPA, content_type="text/javascript")
    if u.startswith(SUPA):
        name = u.split("?")[0].split("/")[-1]; H = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
        if r.request.method == "OPTIONS": return await r.fulfill(status=200, headers=H)
        try: CALLS.append((name, json.loads(r.request.post_data or "{}")))
        except Exception: CALLS.append((name, {}))
        return await r.fulfill(body=json.dumps(BASE.get(name, [])), headers=H, content_type="application/json")
    return await harness.route(r)


def said(n): return [b for x, b in CALLS if x == n]


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []

        async def page(init=""):
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, timezone_id="Asia/Phnom_Penh", has_touch=True, is_mobile=True, device_scale_factor=2)
            await ctx.route("**/*", route); await ctx.add_init_script("window.GID_MEDAL_START='2999-01-01';" + init)
            pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); return ctx, pg

        # ---- the app opens the browser and stays where it is ----
        ctx, pg = await page(NATIVE); await pg.goto(APP); G = "#p-in [data-oauth=google]"; await pg.wait_for_selector(G)
        await pg.click(G); await pg.wait_for_function("window.OUT.length === 1"); u = (await pg.evaluate("window.OUT"))[0]; q = dict(up.parse_qsl(up.urlparse(u).query))
        ok("app: Google opens in the phone's browser", u.startswith("https://accounts.google.com/") and q["state"].startswith("app.") and len(q["state"]) == 47 and q["redirect_uri"] == APP and "verifier" not in u, u)
        ok("app: GID stays open, button works again", pg.url == APP and await pg.is_enabled(G))

        # ---- the browser hands the answer over and keeps nothing ----
        bctx, bp = await page(); CALLS.clear(); await bp.goto(APP + "?" + up.urlencode({"code": "4/0A#b;c&d", "state": q["state"], "scope": "email"})); await bp.wait_for_selector("#gid-toapp a")
        to = await bp.get_attribute("#gid-toapp a", "href"); mid = to[len("intent://signin?"):to.index("#Intent")]; back = dict(up.parse_qsl(mid))
        ok("browser: button to the GID app only", to.startswith("intent://signin?") and to.endswith("#Intent;scheme=gidapp;package=com.greenindesign.gid;end") and back == {"code": "4/0A#b;c&d", "state": q["state"]}, to)
        await bp.wait_for_timeout(800); ok("browser: the answer is not used there and is gone from the address", not said("exchange") and "code=" not in bp.url, bp.url)
        if os.environ.get("SHOTS"): await bp.screenshot(path=os.path.join(os.environ["SHOTS"], "handover.png"))
        await bp.click("#gid-toapp button"); ok("browser: can stay in the browser", not await bp.locator("#gid-toapp").count())
        await bp.goto(APP + "?code=x&state=app.short"); await bp.wait_for_selector("#gin"); ok("browser: a made-up link shows nothing", not await bp.locator("#gid-toapp").count())
        await bctx.close()

        # ---- back in the app ----
        ok("app: an answer nobody asked for changes nothing", await pg.evaluate("GID_OAUTH.arrived('code=EVIL&state=app.other')") is False and pg.url == APP)
        CALLS.clear(); await pg.evaluate("(q) => { setTimeout(() => GID_OAUTH.arrived(q), 0); }", mid); await pg.wait_for_selector("#who", state="attached", timeout=15000)
        ok("app: signed in", said("exchange") and said("exchange")[0]["code"] == "4/0A#b;c&d" and said("exchange")[0]["nonce"] == q["nonce"] and len(said("gid_oauth_sign_in")) == 1)
        ok("app: the same answer works once", await pg.evaluate("(q) => GID_OAUTH.arrived(q)", mid) is False)

        # ---- Connect in My account ----
        await pg.evaluate("document.getElementById('who').click()"); await pg.wait_for_selector(".ways li"); await pg.click(".ways li:has-text('Telegram') button:text('Connect')"); await pg.wait_for_function("window.OUT.length === 1")
        u = (await pg.evaluate("window.OUT"))[0]; q = dict(up.parse_qsl(up.urlparse(u).query)); ok("app: Connect opens Telegram", u.startswith("https://oauth.telegram.org/auth"))
        await pg.evaluate("(q) => { setTimeout(() => GID_OAUTH.arrived(q), 0); }", up.urlencode({"code": "C2", "state": q["state"]})); await pg.wait_for_selector("input[name=oap]", timeout=15000)
        ok("app: Connect asks for the password", not said("gid_oauth_link")); await ctx.close()

        # ---- Android closed GID meanwhile: the app starts with the answer in its address; cancelled; no app ----
        ctx, pg = await page(NATIVE); await pg.goto(APP); await pg.wait_for_selector(G); await pg.click(G); await pg.wait_for_function("window.OUT.length === 1"); q = dict(up.parse_qsl(up.urlparse((await pg.evaluate("window.OUT"))[0]).query))
        await pg.goto(APP + "?" + up.urlencode({"error": "access_denied", "state": q["state"]})); await pg.wait_for_selector("#gin"); ok("app: cancelled at Google", "did not finish" in await pg.inner_text("#gmsg"))
        await pg.wait_for_selector(G); await pg.click(G); await pg.wait_for_function("window.OUT.length === 1"); q = dict(up.parse_qsl(up.urlparse((await pg.evaluate("window.OUT"))[0]).query))
        await pg.goto(APP + "?" + up.urlencode({"code": "C3", "state": q["state"]})); await pg.wait_for_selector("#who", state="attached", timeout=15000); ok("app: signed in after a restart", True); await ctx.close()
        ctx, pg = await page(NATIVE); await pg.goto(APP); await pg.wait_for_selector(G); await pg.click(G); await pg.wait_for_function("window.OUT.length === 1"); q = dict(up.parse_qsl(up.urlparse((await pg.evaluate("window.OUT"))[0]).query))
        await pg.evaluate("(() => { const r = JSON.parse(localStorage.getItem('gid-oauth')); r.at -= 16 * 60000; localStorage.setItem('gid-oauth', JSON.stringify(r)); })()"); CALLS.clear()
        await pg.goto(APP + "?" + up.urlencode({"code": "C4", "state": q["state"]})); await pg.wait_for_selector("#gin"); ok("app: too late: try again", "did not work" in await pg.inner_text("#gmsg") and not said("exchange")); await ctx.close()
        ctx, pg = await page("Object.defineProperty(navigator,'userAgent',{get:()=>'Mozilla/5.0 GIDApp/3.3'});"); await pg.goto(APP); await pg.wait_for_selector("#gin"); await pg.wait_for_timeout(600); ok("app on an old phone: no buttons", not await pg.locator("[data-oauth]").count()); await ctx.close()
        ok("no page errors", not errs, errs); await b.close()
    print("\n%d failed" % len(fails) if fails else "\nall passed"); sys.exit(1 if fails else 0)

if __name__ == "__main__": asyncio.run(main())
