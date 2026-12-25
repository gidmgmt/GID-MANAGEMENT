"""v136: sign-in code by email, Telegram as the spare: code screen and My account. Fake server only, nothing is sent.
python3 tests/test_v136_email_ui.py      (SHOTS=<folder> also saves pictures)"""
import asyncio, os, sys, urllib.parse as up
sys.path.insert(0, os.path.dirname(__file__))
import test_v133_app_signin as T
from playwright.async_api import async_playwright

ok, said, CALLS, BASE, APP = T.ok, T.said, T.CALLS, T.BASE, T.APP
CODE = {"ok": False, "error": "code", "challenge": "CH1", "sent": True, "backup": False, "via": "email", "to": "d•••@gmail.com", "telegram": True}
ME = dict(T.OK, staff_id="s33", code_on=True)
BASE.update(gid_sign_in=CODE, gid_admin_sign_in=CODE, gid_sign_in_code=ME, gid_code_telegram={"ok": True}, gid_my_code_email={"ok": True, "on": True, "email": None}, gid_code_email_ask={"ok": True}, gid_code_email_set={"ok": True},
            gid_session=dict({k: v for k, v in ME.items() if k != "token"}, account_id="a1", login="012345678"))
LEFT = "(sel) => { const w = document.createTreeWalker(document.querySelector(sel), 4), o = []; let x; while (x = w.nextNode()) if (/[A-Za-z]{3,}/.test(x.nodeValue.replace(/Google|GID|Telegram|Spam|Green In Design|Management System|\\S+@\\S+/g, '')) && !x.parentElement.closest('.notr,style,script')) o.push(x.nodeValue.trim()); return o; }"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []

        async def page(lang=None, w=390, h=844):
            ctx = await b.new_context(viewport={"width": w, "height": h}, timezone_id="Asia/Phnom_Penh", device_scale_factor=2, has_touch=w < 500, is_mobile=w < 500); await ctx.route("**/*", T.route)
            await ctx.add_init_script("window.GID_MEDAL_START='2999-01-01';" + ("try{localStorage.setItem('gid-ui', JSON.stringify({lang:'%s'}))}catch(e){}" % lang if lang else ""))
            pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); CALLS.clear(); await pg.goto(APP); await pg.wait_for_selector("#gin"); return ctx, pg

        async def enter(pg):
            await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "Pass1234"); await pg.click("#gin .gate-go"); await pg.wait_for_selector("#gcode")

        async def account(pg):
            await pg.wait_for_selector("#who", state="attached", timeout=15000); await pg.evaluate("document.getElementById('who').click()"); await pg.wait_for_selector(".acct-menu"); await pg.wait_for_timeout(500)

        async def shot(pg, n):
            if os.environ.get("SHOTS"): await pg.wait_for_timeout(400); await pg.screenshot(path=os.path.join(os.environ["SHOTS"], n + ".png"))

        # ---- code by email, Telegram as the spare ----
        ctx, pg = await page(); await enter(pg); t = await pg.inner_text("#gcode"); how = await pg.inner_text("#chow"); await shot(pg, "email-code")
        ok("says where the code went", "d•••@gmail.com" in how and "Spam" in how and await pg.is_visible("#ctg") and "backup" not in t, how)
        ok("fits a phone", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth && document.querySelector('.lg-card').getBoundingClientRect().bottom <= innerHeight + 2"))
        await pg.fill("#cc", "12"); await pg.click("#gcode .gate-go"); ok("too short: not sent", not said("gid_sign_in_code") and "6-digit" in await pg.inner_text("#cerr"))
        BASE["gid_code_telegram"] = {"ok": False, "error": "no_telegram"}; await pg.click("#ctg"); await pg.wait_for_timeout(300); ok("Telegram not working: says so", "emergency code" in await pg.inner_text("#cerr") and await pg.is_visible("#ctg"))
        BASE["gid_code_telegram"] = {"ok": True}; await pg.click("#ctg"); await pg.wait_for_timeout(300); ok("Telegram instead: same request, button gone", said("gid_code_telegram")[-1]["p_challenge"] == "CH1" and "arrives first" in await pg.inner_text("#chow") and not await pg.is_visible("#ctg")); await shot(pg, "email-telegram")
        BASE["gid_sign_in"] = dict(CODE, challenge="CH2"); await pg.click("#cnew"); await pg.wait_for_timeout(300); ok("a new code: the Telegram button is back", await pg.is_visible("#ctg") and "d•••" in await pg.inner_text("#chow"))
        await pg.fill("#cc", "123456"); await pg.click("#gcode .gate-go"); await pg.wait_for_selector("#who", state="attached", timeout=15000); ok("in, with the newest request", said("gid_sign_in_code")[-1]["p_challenge"] == "CH2" and said("gid_sign_in_code")[-1]["p_code"] == "123456"); BASE["gid_sign_in"] = CODE

        # ---- My account: add the address ----
        await account(pg); t = await pg.inner_text("#cem-box"); ok("My account: no address yet", "Not saved yet" in t and "Add email" in t and "Backup codes" not in await pg.inner_text(".acct-menu"), t); await shot(pg, "email-add")
        BASE["gid_code_email_ask"] = {"ok": False, "error": "wrong"}; await pg.click("#cem-box button"); await pg.fill("[name=cem]", "me@gmail.com"); await pg.fill("[name=cep]", "bad"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(400); ok("wrong password: stays open", await pg.is_visible("[name=cem]"))
        BASE["gid_code_email_ask"] = {"ok": True}; await pg.fill("[name=cep]", "Pass1234"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("[name=cec]"); ok("then the code from that email", said("gid_code_email_ask")[-1] == {"p_token": "TOK", "p_password": "Pass1234", "p_email": "me@gmail.com"} and "me@gmail.com" in await pg.inner_text("#modal")); await shot(pg, "email-confirm")
        BASE["gid_code_email_set"] = {"ok": False, "error": "code_wrong"}; await pg.fill("[name=cec]", "000000"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(400); ok("wrong code: stays open", await pg.is_visible("[name=cec]"))
        BASE["gid_code_email_set"] = {"ok": True}; BASE["gid_my_code_email"] = {"ok": True, "on": True, "email": "me@gmail.com"}; await pg.fill("[name=cec]", "123 456"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#cem-box li"); ok("saved and shown", "me@gmail.com" in await pg.inner_text("#cem-box") and "Change" in await pg.inner_text("#cem-box"))
        kept = await pg.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)"); ok("no password or code kept on the phone", "Pass1234" not in kept and "123456" not in kept and "123 456" not in kept); await ctx.close()

        # ---- not for others, not switched on, older database ----
        BASE["gid_my_code_email"] = {"ok": True, "on": False, "email": None}; ctx, pg = await page(); await enter(pg); await pg.fill("#cc", "123456"); await pg.click("#gcode .gate-go"); await account(pg); ok("not switched on: nothing in My account", not (await pg.inner_text("#cem-box")).strip()); await ctx.close()
        BASE["gid_sign_in"] = {"ok": False, "error": "code", "challenge": "CH1", "sent": True, "backup": False}; ctx, pg = await page(); await enter(pg); ok("database not updated yet: Telegram as before", "to your Telegram" in await pg.inner_text("#chow") and not await pg.is_visible("#ctg")); await ctx.close()
        BASE["gid_sign_in"] = dict(CODE, telegram=False); ctx, pg = await page(); await enter(pg); ok("no Telegram linked: no such button", not await pg.is_visible("#ctg")); await ctx.close(); BASE["gid_sign_in"] = CODE

        # ---- Google first without Telegram; administrator; Khmer ----
        BASE["gid_oauth_sign_in"] = {"ok": False, "error": "password_first"}; ctx, pg = await page(); q = "S" * 43
        await pg.evaluate("(s) => localStorage.setItem('gid-oauth', JSON.stringify({p:'google',mode:'in',rem:true,state:s,verifier:'V',nonce:'N',at:Date.now()}))", q); await pg.goto(APP + "?" + up.urlencode({"code": "C", "state": q})); await pg.wait_for_selector("#gin"); await pg.wait_for_timeout(300); ok("came with Google: asked for the password", "phone number and password" in await pg.inner_text("#gmsg")); await ctx.close()
        ctx, pg = await page(w=1366, h=768); await pg.goto(APP + "?admin"); await pg.wait_for_selector("#gad"); await pg.fill("#al", "012345678"); await pg.fill("#ap", "Pass1234"); await pg.click("#gad .gate-go"); await pg.wait_for_selector("#gcode"); await shot(pg, "email-computer"); ok("administrator screen: the same", "d•••@gmail.com" in await pg.inner_text("#chow")); await ctx.close()
        BASE["gid_my_code_email"] = {"ok": True, "on": True, "email": None}; ctx, pg = await page("km"); await enter(pg); await pg.wait_for_timeout(300); left = await pg.evaluate(LEFT, ".lg-card"); ok("code screen all in Khmer", not left, left); await shot(pg, "email-km")
        await pg.click("#ctg"); await pg.wait_for_timeout(300); left = await pg.evaluate(LEFT, ".lg-card"); ok("also after Telegram", not left, left); await pg.fill("#cc", "123456"); await pg.click("#gcode .gate-go"); await account(pg); left = await pg.evaluate(LEFT, "#cem-box"); ok("My account in Khmer", not left, left)
        await pg.click("#cem-box button"); await pg.wait_for_selector("[name=cem]"); await pg.wait_for_timeout(300); left = await pg.evaluate(LEFT, "#mform"); await pg.fill("[name=cem]", "me@gmail.com"); await pg.fill("[name=cep]", "Pass1234"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("[name=cec]"); await pg.wait_for_timeout(300); left += await pg.evaluate(LEFT, "#mform"); ok("both windows in Khmer", not left, left); await ctx.close()
        ok("no page errors", not errs, errs); await b.close()
    print("\n%d failed" % len(T.fails) if T.fails else "\nall passed"); sys.exit(1 if T.fails else 0)

asyncio.run(main())
