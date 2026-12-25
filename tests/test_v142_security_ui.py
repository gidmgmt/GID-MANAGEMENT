"""v142: Settings → Devices: the Security card and "Sign everybody out". Fake server only.
python3 tests/test_v142_security_ui.py      (SHOTS=<folder> also saves pictures)"""
import asyncio, os, re, sys
from datetime import datetime, timedelta, timezone
sys.path.insert(0, os.path.dirname(__file__))
import test_v133_app_signin as T
from playwright.async_api import async_playwright
ok, said, CALLS, BASE, APP = T.ok, T.said, T.CALLS, T.BASE, T.APP
iso = lambda h: (datetime.now(timezone.utc) - timedelta(hours=h)).isoformat()
QUIET = {"ok": True, "can_all": True, "wrong": 1, "people": 26, "list": []}
LOUD = dict(QUIET, wrong=14, list=[{"at": iso(2), "note": "10 wrong passwords in one hour for Eng <b>Phea</b>."}, {"at": iso(400), "note": "Old one"}])


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []

        async def page(staff="s33", lang=None, w=1280, h=900):
            me = dict(T.OK, staff_id=staff); BASE.update(gid_sign_in=me, gid_session=dict({k: v for k, v in me.items() if k != "token"}, account_id="a1", login="012345678"))
            ctx = await b.new_context(viewport={"width": w, "height": h}, timezone_id="Asia/Phnom_Penh", device_scale_factor=2); await ctx.route("**/*", T.route)
            await ctx.add_init_script("window.GID_MEDAL_START='2999-01-01';" + ("try{localStorage.setItem('gid-ui', JSON.stringify({lang:'%s'}))}catch(e){}" % lang if lang else ""))
            pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); CALLS.clear(); await pg.goto(APP); await pg.wait_for_selector("#gin")
            await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "Pass1234"); await pg.click("#gin .gate-go"); await pg.wait_for_selector("#who", state="attached", timeout=15000)
            await pg.evaluate("location.hash = '#admin/devices'"); await pg.wait_for_timeout(1500); return ctx, pg

        async def shot(pg, n):
            if os.environ.get("SHOTS"): await pg.wait_for_timeout(400); await pg.screenshot(path=os.path.join(os.environ["SHOTS"], n + ".png"))

        BASE["gid_security_status"] = QUIET; ctx, pg = await page(); t = await pg.inner_text(".seccard"); ok("quiet week: says so", "No warnings in the last 7 days" in t and "24 hours: 1" in t, t); await shot(pg, "sec-quiet")
        await pg.click(".seccard button:text('Sign everybody out')"); await pg.wait_for_selector("[name=sep]"); ok("the window says what happens", "26 people" in await pg.inner_text("#modal") and "Nothing is deleted" in await pg.inner_text("#modal")); await shot(pg, "sec-window")
        await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(300); ok("not without the password", not said("gid_sign_out_everyone"))
        BASE["gid_sign_out_everyone"] = {"ok": False, "error": "wrong"}; await pg.fill("[name=sep]", "x"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(400); ok("wrong password: the window stays", await pg.is_visible("[name=sep]") and "wrong" in await pg.inner_text("body"))
        BASE["gid_sign_out_everyone"] = {"ok": True, "people": 25}; BASE["gid_security_status"] = LOUD; await pg.fill("[name=why]", "phone stolen"); await pg.fill("[name=sep]", "Pass1234"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(900)
        c = said("gid_sign_out_everyone")[-1]; ok("sent once with password and reason", c == {"p_token": "TOK", "p_password": "Pass1234", "p_why": "phone stolen"} and len(said("gid_sign_out_everyone")) == 2, c); ok("says how many", "25 people" in await pg.inner_text("body"))
        ok("the password is not kept on the device", "Pass1234" not in await pg.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)")); await ctx.close()

        ctx, pg = await page(); t = await pg.inner_text(".seccard"); ok("warnings are listed, as plain text", "last 7 days: 1" in t and "<b>Phea</b>" in t and "Old one" in t, t); await shot(pg, "sec-loud"); await ctx.close()
        BASE["gid_security_status"] = dict(LOUD, can_all=False); ctx, pg = await page("s30"); t = await pg.inner_text(".seccard"); ok("backup admin: sees warnings, no emergency button", "last 7 days" in t and "Sign everybody out" not in t, t); await ctx.close()
        for st in ("s13", "s35"): ctx, pg = await page(st); ok("%s: nothing" % st, not await pg.locator(".seccard").count() and not said("gid_security_status")); await ctx.close()
        BASE["gid_security_status"] = []; ctx, pg = await page(); ok("older database: no card, devices still there", not await pg.is_visible(".seccard") and await pg.is_visible(".devices")); await ctx.close()
        BASE["gid_security_status"] = dict(LOUD, list=[]); ctx, pg = await page(lang="km", w=390, h=844); t = await pg.inner_text(".seccard"); left = re.findall(r"[A-Za-z]{4,}", t.replace("Telegram", "")); ok("Khmer: nothing left in English, fits a phone", not left and await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), left); await shot(pg, "sec-km")
        await pg.click(".seccard button"); await pg.wait_for_selector("[name=sep]"); t = await pg.inner_text("#modal"); left = re.findall(r"[A-Za-z]{4,}", re.sub("Telegram|Google", "", t)); ok("Khmer window", not left, left); await shot(pg, "sec-km-window"); await ctx.close()
        ok("no page errors", not errs, errs); await b.close()
    print("\n%d failed" % len(T.fails) if T.fails else "\nall passed"); sys.exit(1 if T.fails else 0)

asyncio.run(main())
