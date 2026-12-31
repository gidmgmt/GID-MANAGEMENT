"""v121 (chosen by Jack): new sign-in screen (River / Daylight), one question at a time, day / night menu, EN / Khmer slider.
The sign-in rules and messages are the old ones. Fake server only.   python3 tests/test_v121_login.py"""
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import harness
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); SUPA = "https://abcdefghijk.supabase.co"
SHOTS = os.environ.get("V121_SHOTS", "/tmp/v121"); os.makedirs(SHOTS, exist_ok=True)
CALLS, ANS, fails, n = [], {}, [], 0
def ok(name, c):
    global n
    n += 1; print(("PASS " if c else "FAIL ") + name, flush=True)
    if not c: fails.append(name)
async def route(r):
    u = r.request.url
    if "supabase-js" in u: return await r.fulfill(path=os.path.join(HERE, "fake_supabase.js"), content_type="text/javascript")
    if "/config.js" in u: return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon"};' % SUPA, content_type="text/javascript")
    if u.startswith(SUPA):
        path = u[len(SUPA):]; name = path.split("/rpc/")[-1].split("?")[0]
        try: body = json.loads(r.request.post_data or "{}")
        except Exception: body = {}
        CALLS.append((name, body))
        if name == "gid_session": res = {"ok": True, "staff_id": "s33", "name": "Admin", "account_id": "a1", "login": "012345678", "must_change_password": False}
        elif name == "device_beat": res = "active"
        else: res = ANS.get(name, [])
        return await r.fulfill(body=json.dumps(res), content_type="application/json")
    return await harness.route(r)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"]); errs = []
        async def page(w=1280, h=800, init="", phone=False, **kw):
            ctx = await b.new_context(viewport={"width": w, "height": h}, timezone_id="Asia/Phnom_Penh", has_touch=phone, is_mobile=phone, device_scale_factor=2 if phone else 1, **kw)
            await ctx.route("**/*", route); await ctx.add_init_script("window.GID_MEDAL_START='2999-01-01';" + init)
            pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" and "Failed to load" not in m.text else None)
            await pg.goto("http://localhost/index.html"); await pg.wait_for_selector("#gin", timeout=15000); await pg.wait_for_function("!document.getElementById('gid-splash')", timeout=15000); return ctx, pg
        vis = lambda pg, s: pg.locator(s).is_visible()
        slide = lambda pg, d: slide_(pg, d)
        async def slide_(pg, d):
            q = await pg.locator(".lg-lang").bounding_box(); y = q["y"] + q["height"] / 2; x = q["x"] + (28 if d > 0 else q["width"] - 28)
            await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x + d * 20, y, steps=4); await pg.mouse.move(x + d * 50, y, steps=4); await pg.mouse.up(); await pg.wait_for_timeout(500)

        # 1. staff sign-in on a computer
        ctx, pg = await page()
        ok("night is the normal look", await pg.evaluate("!document.querySelector('.lg').classList.contains('lt') && !!document.querySelector('.lg > canvas')"))
        ok("first question only: phone number", await vis(pg, "#li") and not await vis(pg, "#lp") and await pg.inner_text("#gin .gate-go") == "Next")
        await pg.screenshot(path=SHOTS + "/pc-night-1.png")
        await pg.click("#gin .gate-go"); ok("empty phone refused", "Enter your phone number or email." in await pg.inner_text("#lerr") and not await vis(pg, "#lp"))
        await pg.fill("#li", "012 345 678"); await pg.keyboard.press("Enter")
        ok("Enter goes to the password, cursor in it", await vis(pg, "#lp") and not await vis(pg, "#li") and await pg.evaluate("document.activeElement.id") == "lp")
        ok("the number typed is shown", await pg.inner_text(".lg-wt >> visible=true") == "012 345 678")
        ok("nothing sent to the server yet", not [c for c in CALLS if c[0] == "gid_sign_in"])
        await pg.keyboard.press("Enter"); ok("empty password refused", "your password" in await pg.inner_text("#lerr") and not [c for c in CALLS if c[0] == "gid_sign_in"])
        await pg.fill("#lp", "bad"); await pg.click("#p-in .gate-eye"); ok("Show", await pg.get_attribute("#lp", "type") == "text"); await pg.click("#p-in .gate-eye")
        ANS["gid_sign_in"] = {"ok": False, "error": "wrong"}; await pg.click("#gin .gate-go"); await pg.wait_for_timeout(400)
        ok("wrong password: old message, box emptied, still on the password", "Wrong phone/email or password." in await pg.inner_text("#lerr") and await pg.input_value("#lp") == "" and await vis(pg, "#lp"))
        ok("button says Sign in again", await pg.inner_text("#gin .gate-go") == "Sign in")
        for e, t in (("locked", "Too many wrong tries"), ("pending", "waiting for approval"), ("disabled", "cannot sign in")):
            ANS["gid_sign_in"] = {"ok": False, "error": e, "minutes": 15}; await pg.fill("#lp", "x1"); await pg.click("#gin .gate-go"); await pg.wait_for_timeout(300); ok("message: " + e, t in await pg.inner_text("#lerr"))
        ANS["gid_sign_in"] = {"ok": False, "error": "invalid_login"}; await pg.click("#gin .gate-go"); await pg.wait_for_timeout(300)
        ok("bad number: back to the first question", await vis(pg, "#li") and "012 345 678" in await pg.inner_text("#lerr"))
        await pg.click("#gin .gate-go"); await pg.click("[data-lgback] >> visible=true"); ok("Back", await vis(pg, "#li") and await pg.inner_text("#gin .gate-go") == "Next")

        # 2. day / night menu
        await pg.click("[data-lgmenu] >> visible=true"); ok("menu: Auto, Day, Night; Night ticked", [x.split("\n")[0] for x in await pg.locator(".lg-mn >> visible=true").locator("button").all_inner_texts()] == ["Auto", "Day", "Night"] and await pg.get_attribute("[data-lgmode=night].on >> nth=0", "aria-checked") == "true")
        await pg.screenshot(path=SHOTS + "/pc-menu.png")
        await pg.click("[data-lgmode=day] >> visible=true"); await pg.wait_for_timeout(500)
        ok("Day: bright, number kept, menu closed", await pg.evaluate("document.querySelector('.lg').classList.contains('lt')") and await pg.input_value("#li") == "012 345 678" and not await pg.locator(".lg-mn >> visible=true").count())
        await pg.screenshot(path=SHOTS + "/pc-day-1.png")
        await pg.click("#gin .gate-go")

        # 3. language: slide, not tap
        await pg.fill("#lp", "keep1234"); await pg.locator(".lg-lang").click(); await pg.wait_for_timeout(500); ok("a tap does not change the language", await pg.evaluate("I18N.lang") == "en")
        await slide(pg, 1); t = await pg.inner_text(".lg")
        ok("slide: Khmer, everything kept", await pg.evaluate("I18N.lang") == "km" and "គ្រប់ការដ្ឋាន" in t and await pg.input_value("#lp") == "keep1234" and await vis(pg, "#lp") and await pg.input_value("#li") == "012 345 678")
        left = await pg.evaluate("(() => { const w = document.createTreeWalker(document.querySelector('.lg'), 4); const o = []; let x; while (x = w.nextNode()) if (/[A-Za-z]{3,}/.test(x.nodeValue) && !x.parentElement.closest('.notr')) o.push(x.nodeValue.trim()); return o; })()")
        ok(f"no English left in Khmer {left}", [x for x in left if x.strip(" ·") not in ("MEP · ELV", "MEP", "ELV") and "MEP" not in x and "GID" not in x and "HR" not in x] == [])
        await pg.screenshot(path=SHOTS + "/pc-km.png")
        await slide(pg, -1); ok("slide back: English", await pg.evaluate("I18N.lang") == "en" and "Every site." in await pg.inner_text(".lg") and await pg.input_value("#lp") == "keep1234")
        await pg.focus(".lg-lang"); await pg.keyboard.press("ArrowRight"); await pg.wait_for_timeout(500); ok("keyboard arrow works too", await pg.evaluate("I18N.lang") == "km"); await pg.keyboard.press("ArrowLeft"); await pg.wait_for_timeout(500)
        await pg.reload(); await pg.wait_for_selector("#gin"); await pg.wait_for_function("!document.getElementById('gid-splash')", timeout=15000); ok("the look is remembered (Day)", await pg.evaluate("document.querySelector('.lg').classList.contains('lt')"))

        # 4. create account, five questions
        await pg.click("#t-up"); seen = []
        await pg.click("#gup .gate-go"); ok("name needed", "Enter your full name." in await pg.inner_text("#p-up"))
        for i, v in (("un", "New Person"), ("ul", "099 111 222"), ("up1", "short"), ("up1", "good1234"), ("up2", "other123"), ("up2", "good1234")):
            await pg.fill("#" + i, v); await pg.click("#gup .gate-go"); seen.append(await pg.inner_text("#p-up"))
        ok("weak password refused", "At least 8 characters" in seen[2] and "3 / 5" in seen[2]); ok("different passwords refused", "not the same" in seen[4]); ok("last question", await vis(pg, "#uj") and await pg.inner_text("#gup .gate-go") == "Create account")
        ANS["gid_sign_up"] = {"ok": False, "error": "exists"}; await pg.fill("#uj", "Site"); await pg.click("#gup .gate-go"); await pg.wait_for_timeout(400)
        ok("number already used: goes back to that box", await vis(pg, "#ul") and "already has an account" in await pg.inner_text("#p-up")); await pg.screenshot(path=SHOTS + "/pc-up.png")
        for e, t in (("many", "Try again in one hour, or ask HR."), ("busy", "GID is very busy. Try again in a moment.")):   # v156
            ANS["gid_sign_up"] = {"ok": False, "error": e}
            for _ in range(4):
                if await vis(pg, "#uj"): break
                await pg.click("#gup .gate-go")
            await pg.click("#gup .gate-go"); await pg.wait_for_timeout(300); ok("new account refused: " + e, t in await pg.inner_text("#p-up"))
        ANS["gid_sign_up"] = {"ok": True}
        for _ in range(4):
            if "Request sent" in await pg.inner_text("#p-up"): break
            await pg.click("#gup .gate-go"); await pg.wait_for_timeout(200)
        await pg.wait_for_timeout(400); sent = [c[1] for c in CALLS if c[0] == "gid_sign_up"][-1]
        ok("request sent with the right values", "Request sent" in await pg.inner_text("#p-up") and sent == {"p_login": "099 111 222", "p_password": "good1234", "p_name": "New Person", "p_note": "Site"})
        await pg.click("#p-up [data-goto=in]"); ok("back to sign in with the number", await pg.input_value("#li") == "099 111 222")

        # 5. passkey, forgot, admin
        await pg.click("#t-pk"); await pg.fill("#pk", "no"); await pg.click("#gate .gate-go"); await pg.wait_for_timeout(300); ok("wrong passkey refused", "Wrong passkey" in await pg.inner_text("#pkerr")); await pg.screenshot(path=SHOTS + "/pc-demo.png")
        await pg.click("#t-in"); await pg.click("#gin .gate-go"); await pg.click("#lforgot"); await pg.wait_for_selector("#gfg"); ok("forgot: number carried over", await pg.input_value("#fl") == "099 111 222"); await pg.screenshot(path=SHOTS + "/pc-forgot.png"); await pg.click("#fback")
        await pg.click("#gadmin"); await pg.wait_for_selector("#gad"); ok("admin screen, page colours back", not await pg.evaluate("document.documentElement.classList.contains('lg-on')")); await pg.click("#aback"); await pg.wait_for_selector("#gin")

        # 6. really in
        ANS["gid_sign_in"] = {"ok": True, "token": "T1", "staff_id": "s33", "name": "Admin", "must_change_password": False, "expires_at": "2099-01-01T00:00:00Z"}
        await pg.fill("#li", "012345678"); await pg.keyboard.press("Enter"); await pg.fill("#lp", "good1234"); await pg.keyboard.press("Enter"); await pg.wait_for_selector(".rail", timeout=15000); await pg.wait_for_timeout(500)
        c = [c[1] for c in CALLS if c[0] == "gid_sign_in"][-1]
        ok("signed in, same request as before", c["p_login"] == "012345678" and c["p_password"] == "good1234" and "p_device" in c and await pg.evaluate("localStorage.getItem('gid-session')") == "T1")
        ok("app keeps its own colours", not await pg.evaluate("document.documentElement.className.includes('lg-')") and await pg.evaluate("document.querySelector('meta[name=theme-color]').content") in ("#dcefdf", "#0e1912"))
        await ctx.close()

        # 7. phones, small screens, no graphics chip, moving water
        for w, h, tag in ((390, 844, "phone"), (360, 640, "small"), (320, 568, "tiny"), (820, 1180, "tablet")):
            ctx, pg = await page(w, h, phone=True); await pg.screenshot(path=f"{SHOTS}/{tag}-1.png"); await pg.fill("#li", "012 345 678"); await pg.tap("#gin .gate-go"); await pg.wait_for_timeout(500); await pg.screenshot(path=f"{SHOTS}/{tag}-2.png")
            q = await pg.evaluate("(() => { const a = document.querySelector('#p-in .gate-chk').getBoundingClientRect(), b = document.querySelector('#lforgot').getBoundingClientRect(); return [document.documentElement.scrollWidth, innerWidth, a.right <= b.left + 1 || b.top >= a.bottom - 1, document.documentElement.scrollHeight] })()")
            ok(f"{tag} {w}x{h}: no sideways scroll, Remember / Forgot apart {q}", q[0] <= q[1] and q[2])
            await slide(pg, 1); await pg.screenshot(path=f"{SHOTS}/{tag}-km.png"); ok(f"{tag}: Khmer fits", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth")); await ctx.close()
        ctx, pg = await page(init="HTMLCanvasElement.prototype.getContext=function(){return null};"); ok("no graphics chip: plain colours, form works", await pg.locator(".lg > canvas").count() == 0 and await vis(pg, "#li")); await ctx.close()
        ctx, pg = await page(1366, 640, init="window.GID_TEST_LOGIN_ANIM=1;"); a = await pg.screenshot(path=SHOTS + "/laptop.png"); await pg.wait_for_timeout(900); ok("the water moves", a != await pg.screenshot()); ok("laptop: fits without scrolling", await pg.evaluate("document.documentElement.scrollHeight <= innerHeight + 1")); await ctx.close()
        for e in sorted(set(errs)): ok("page error " + e, False)
        await b.close()
    print(f"\n{n - len(fails)} passed, {len(fails)} failed"); [print("  FAIL", f) for f in fails]; sys.exit(bool(fails))
asyncio.run(main())
