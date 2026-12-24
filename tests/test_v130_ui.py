"""v130: code screen, backup codes, My devices. Fake Supabase (tests/fake_supabase.js), never the real database.
Run from the repo root:  python3 tests/test_v130_ui.py      (SHOTS=<folder> also saves pictures)
"""
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import harness
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SUPA = "https://abcdefghijk.supabase.co"
CALLS, ST = [], {"old_db": False, "sent": True, "code": "ok"}
fails = []
DEVS = """[{id:"d1",staff_id:"s33",device_name:"Android phone · Chrome",kind:"Phone",os:"Android phone",browser:"Chrome",status:"active",first_seen:"2026-12-01T01:00:00Z",last_seen:"2026-12-20T01:00:00Z"},
 {id:"d2",staff_id:"s13",device_name:"iPhone · Safari",kind:"Phone",os:"iPhone",browser:"Safari",status:"active",first_seen:"2026-12-01T01:00:00Z",last_seen:"2026-12-20T01:00:00Z"}]"""
OK = {"ok": True, "token": "TOK", "staff_id": "s33", "name": "Admin", "must_change_password": False, "expires_at": "2099-01-01T00:00:00Z", "code_on": True, "backup_left": 2}


def ok(name, cond, info=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else "  " + str(info)), flush=True)
    if not cond: fails.append(name)


async def route(r):
    u = r.request.url
    if "supabase-js" in u:
        js = open(os.path.join(HERE, "fake_supabase.js")).read().replace("DB = window.GID.seed();", "DB = window.GID.seed(); DB.device_sessions = " + DEVS + ";")
        js = js.replace("return { data: j, error: null, status: 200 };", "return j && j.__error ? { data: null, error: { message: j.__error }, status: 404 } : { data: j, error: null, status: 200 };")
        return await r.fulfill(body=js, content_type="text/javascript")
    if "/config.js" in u:
        return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon"};' % SUPA, content_type="text/javascript")
    if u.startswith(SUPA):
        path = u[len(SUPA):]
        try: body = json.loads(r.request.post_data or "{}")
        except Exception: body = {}
        name = path.split("/")[-1].split("?")[0]; CALLS.append((name, body))
        if name in ("gid_sign_in", "gid_admin_sign_in"):
            if ST["old_db"]: res = {"__error": "Could not find the function public.gid_sign_in(p_device, p_info, ...) in the schema cache"} if "p_trust" in body else OK
            elif "MARK" in body.get("p_trust", ""): res = OK
            else: res = {"ok": False, "error": "code", "challenge": "CH%d" % len(CALLS), "sent": ST["sent"], "backup": True}
        elif name == "gid_sign_in_code": res = dict(OK, trust="MARK" + "0" * 60) if ST["code"] == "ok" else {"ok": False, "error": ST["code"]}
        else:
            res = {"gid_session": {"ok": True, "staff_id": "s33", "name": "Admin", "account_id": "a1", "login": "012345678", "must_change_password": False, "code_on": True, "backup_left": 2},
                   "gid_backup_codes": {"ok": True, "codes": ["ABCDE-23456", "BBCDE-23456", "CBCDE-23456", "DBCDE-23456", "EBCDE-23456"]}, "device_beat": "active", "gid_sign_out_others": {"ok": True, "ended": 1}, "gid_sign_out": {"ok": True}, "gid_link_telegram": {"ok": True}, "telegram_status": {"ready": True, "bot": "gid_bot"}, "telegram_last_result": {"state": "none"}}.get(name, [])
        return await r.fulfill(body=json.dumps(res), content_type="application/json")
    return await harness.route(r)


async def ctx_(b, phone=False, lang=None):
    ctx = await b.new_context(viewport={"width": 390, "height": 844} if phone else {"width": 1400, "height": 900}, device_scale_factor=2, timezone_id="Asia/Phnom_Penh", has_touch=phone, is_mobile=phone)
    await ctx.route("**/*", route)
    if lang: await ctx.add_init_script("try{localStorage.setItem('gid-ui', JSON.stringify({lang:'%s'}))}catch(e){}" % lang)
    pg = await ctx.new_page(); pg.errs = []; pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    return ctx, pg


async def shot(pg, n):
    if os.environ.get("SHOTS"): await pg.wait_for_timeout(300); await pg.screenshot(path=os.path.join(os.environ["SHOTS"], n + ".png"))


async def start(pg, url="http://localhost/index.html"):
    await pg.goto(url); await pg.wait_for_selector("#gin", timeout=15000)
    await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "good1234"); await pg.click("#gin .gate-go")


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for phone, lang in ((False, None), (True, None), (True, "km")):
            tag = ("phone" if phone else "computer") + (" " + lang if lang else ""); CALLS.clear(); ST["code"] = "ok"
            ctx, pg = await ctx_(b, phone, lang); await start(pg); await pg.wait_for_selector("#gcode", timeout=8000); await shot(pg, "code-" + tag.replace(" ", "-"))
            c = [x for x in CALLS if x[0] == "gid_sign_in"][-1][1]; ok(tag + ": the device name is sent, no mark yet", bool(c["p_info"]) and c["p_trust"] == "", c)
            if lang: ok("Khmer: nothing left in English", "We sent" not in await pg.inner_text("#gcard") and "Send a new code" not in await pg.inner_text("#gcard"))
            await pg.click("#gcode .gate-go"); await pg.wait_for_timeout(200)
            ok(tag + ": empty code is not sent", not [x for x in CALLS if x[0] == "gid_sign_in_code"] and bool(await pg.inner_text("#cerr")))
            ST["code"] = "code_wrong"; await pg.fill("#cc", "111 111"); await pg.click("#gcode .gate-go"); await pg.wait_for_timeout(300)
            ok(tag + ": wrong code message, box emptied", bool(await pg.inner_text("#cerr")) and await pg.input_value("#cc") == "" and await pg.locator("#gcode").count() == 1)
            await pg.click("#cnew"); await pg.wait_for_timeout(300); ST["code"] = "ok"; await pg.fill("#cc", "123456"); await pg.click("#gcode .gate-go")
            await pg.wait_for_selector(".rail", state="attached", timeout=15000); await pg.wait_for_timeout(900)
            last = [x[1] for x in CALLS if x[0] == "gid_sign_in_code"][-1]; n = [i for i, x in enumerate(CALLS) if x[0] == "gid_sign_in"][-1] + 1
            ok(tag + ": the newest code request is used", last["p_challenge"] == "CH%d" % n and last["p_code"] == "123456", last)
            over = await pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1"); ok(tag + ": no sideways scroll", not over)
            # my account
            await pg.evaluate("(()=>{ const b=[...document.querySelectorAll('button,[data-act]')].find(x=>x.matches('.me,.userbtn,.who,.whoami')); if (b) b.click(); })()"); await pg.wait_for_timeout(500)
            if not await pg.locator(".acct-menu").count(): await pg.locator("header button:has(img.av), header button:has(.av), .top button:has(.av)").first.click()
            await pg.wait_for_selector(".acct-menu", timeout=5000); await shot(pg, "account-" + tag.replace(" ", "-"))
            await pg.locator(".acct-menu button").nth(2).click(); await pg.wait_for_selector(".mydev li button", timeout=5000); await shot(pg, "devices-" + tag.replace(" ", "-"))
            txt = await pg.inner_text(".mydev"); ok(tag + ": only my own devices", "Android" in txt and "iPhone · Safari" not in txt, txt)
            await pg.locator("#mydev .form-actions button.danger").click(); await pg.wait_for_selector("#mform"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(600)
            ok(tag + ": sign out everywhere else", any(x[0] == "gid_sign_out_others" for x in CALLS))
            await pg.evaluate("document.querySelectorAll('#modal .x').forEach(x=>x.click())"); await pg.wait_for_timeout(500)
            ok(tag + ": no errors", not pg.errs, pg.errs); await ctx.close()
        # backup codes + the mark is kept after signing out
        ctx, pg = await ctx_(b); await start(pg); await pg.wait_for_selector("#gcode"); await pg.fill("#cc", "ABCDE-23456"); CALLS.clear(); await pg.click("#gcode .gate-go"); await pg.wait_for_selector(".rail", timeout=15000)
        ok("a backup code goes the same way", CALLS[0][1].get("p_code") == "ABCDE23456", CALLS[0]); await pg.wait_for_timeout(900)
        await pg.locator("header button:has(.av), .top button:has(.av)").first.click(); await pg.wait_for_selector(".acct-menu"); await pg.locator(".acct-menu button", has_text="Backup codes").click()
        await pg.wait_for_selector("#mform"); await shot(pg, "backup-ask"); await pg.fill("[name=bcp]", "good1234"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector(".bcodes", timeout=5000); await shot(pg, "backup-codes")
        ok("five codes are shown", await pg.locator(".bcodes li").count() == 5)
        ok("the password is not kept on the device", "good1234" not in await pg.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)"))
        ok("nor the codes", "BBCDE" not in await pg.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)"))
        await pg.locator("#modal .btn.primary").click(); await pg.wait_for_timeout(400)
        # moving the own Telegram asks for the password
        await pg.locator("header button[aria-label*='otification'], .top button[aria-label*='otification']").first.click(); await pg.wait_for_selector("#drawer"); await pg.locator("#drawer .tabs .tab").last.click()
        await pg.wait_for_selector("#tgid", timeout=8000); CALLS.clear(); await pg.fill("#tgid", "512345678"); await pg.locator("#tgbox .tg-row button").click(); await pg.wait_for_selector("[name=tgp]", timeout=5000); await shot(pg, "telegram-password")
        await pg.fill("[name=tgp]", "good1234"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(800)
        c = [x[1] for x in CALLS if x[0] == "gid_link_telegram"]; ok("changing my Telegram asks for the password", len(c) == 1 and c[0]["p_chat"] == "512345678" and c[0]["p_password"] == "good1234", c)
        await pg.evaluate("document.querySelectorAll('#drawer .x').forEach(x=>x.click())"); await pg.wait_for_timeout(400)
        await pg.locator("header button:has(.av), .top button:has(.av)").first.click(); await pg.wait_for_selector(".acct-menu"); await pg.locator(".acct-menu button.danger").click()
        await pg.wait_for_selector("#gin", timeout=15000); CALLS.clear(); await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "good1234"); await pg.click("#gin .gate-go")
        await pg.wait_for_selector(".rail", timeout=15000); ok("after signing out: same phone, no code", not any(x[0] == "gid_sign_in_code" for x in CALLS)); await ctx.close()
        # Remember this device off: nothing is kept
        ctx, pg = await ctx_(b); await pg.goto("http://localhost/index.html"); await pg.wait_for_selector("#gin"); await pg.evaluate("document.getElementById('lrem').checked = false")
        await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "good1234"); await pg.click("#gin .gate-go"); await pg.wait_for_selector("#gcode"); await pg.fill("#cc", "123456"); await pg.click("#gcode .gate-go"); await pg.wait_for_selector(".rail")
        ok("shared computer (Remember off): it stays unknown", await pg.evaluate("localStorage.getItem('gid-trust')") is None); await ctx.close()
        # administrator screen, no Telegram
        ST["sent"] = False; ctx, pg = await ctx_(b); await pg.goto("http://localhost/index.html?admin"); await pg.wait_for_selector("#gad"); await pg.fill("#al", "012345678"); await pg.fill("#ap", "good1234"); await pg.click("#gad .gate-go"); await pg.wait_for_selector("#gcode")
        ok("no Telegram: asks for a backup code, no 'send a new code'", "backup codes" in await pg.inner_text("#chow") and await pg.locator("#cnew").count() == 0)
        await pg.click("#cback"); ok("back goes to the administrator screen", await pg.locator("#gad").count() == 1)
        await pg.fill("#al", "012345678"); await pg.fill("#ap", "good1234"); await pg.click("#gad .gate-go"); await pg.wait_for_selector("#gcode"); await pg.fill("#cc", "ABCDE-23456"); await pg.click("#gcode .gate-go"); await pg.wait_for_selector(".rail")
        ok("administrator lands on Settings", (await pg.evaluate("location.hash")) == "#admin"); await ctx.close(); ST["sent"] = True
        # app online before the database update
        ST["old_db"] = True; ctx, pg = await ctx_(b); await start(pg); await pg.wait_for_selector(".rail", timeout=15000); ok("database not updated yet: sign-in works as before", True); await ctx.close()
        await b.close()
    print("\n%d failed" % len(fails) if fails else "\nALL PASSED"); sys.exit(1 if fails else 0)

asyncio.run(main())
