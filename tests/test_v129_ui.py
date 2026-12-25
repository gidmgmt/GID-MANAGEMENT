"""v129: signing out a lost phone, key accounts, messages. Fake Supabase (tests/fake_supabase.js), never the real database.
Run from the repo root:  python3 tests/test_v129_ui.py
"""
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import harness
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SUPA = "https://abcdefghijk.supabase.co"
CALLS, WHO, ANS = [], {"id": "s33"}, {}
fails = []
ACCS = [{"id": "a-" + s, "full_name": "Acc " + s, "login_phone": "855120000" + s[1:], "status": "active", "staff_id": s, "created_at": "2026-11-01T01:00:00Z"} for s in ("s01", "s30", "s33", "s35", "s13")]
ACCS.append({"id": "a-new", "full_name": "New one", "login_phone": "85512999888", "status": "pending", "created_at": "2026-12-01T01:00:00Z"})
DEVS = """[{id:"d1",staff_id:"s13",device_name:"Android phone · Chrome",kind:"Phone",os:"Android phone",browser:"Chrome",status:"active",first_seen:"2026-12-01T01:00:00Z",last_seen:new Date().toISOString()}]"""


def ok(name, cond, info=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else "  " + str(info)), flush=True)
    if not cond: fails.append(name)


async def route(r):
    u = r.request.url
    if "supabase-js" in u:
        js = open(os.path.join(HERE, "fake_supabase.js")).read().replace("DB = window.GID.seed();", "DB = window.GID.seed(); DB.device_sessions = " + DEVS + ";")
        return await r.fulfill(body=js, content_type="text/javascript")
    if "/config.js" in u:
        return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon"};' % SUPA, content_type="text/javascript")
    if u.startswith(SUPA):
        path = u[len(SUPA):]
        try: body = json.loads(r.request.post_data or "{}")
        except Exception: body = {}
        CALLS.append((path, body)); name = path.split("/")[-1].split("?")[0]
        res = ANS.get(name)
        if res is None:
            res = {"gid_sign_in": {"ok": True, "token": "TOK", "staff_id": WHO["id"], "name": "X", "must_change_password": False, "expires_at": "2099-01-01T00:00:00Z"},
                   "gid_session": {"ok": True, "staff_id": WHO["id"], "name": "X", "account_id": "a-" + WHO["id"], "login": "012345678", "must_change_password": False},
                   "gid_accounts": {"ok": True, "can_remove": True, "accounts": ACCS}, "device_beat": "active", "gid_sign_out_person": {"ok": True, "ended": 3}}.get(name, [])
        return await r.fulfill(body=json.dumps(res), content_type="application/json")
    return await harness.route(r)


async def page(b, who, phone=False, lang=None):
    WHO["id"] = who
    ctx = await b.new_context(viewport={"width": 390, "height": 844} if phone else {"width": 1400, "height": 900}, timezone_id="Asia/Phnom_Penh", has_touch=phone, is_mobile=phone)
    await ctx.route("**/*", route); pg = await ctx.new_page(); pg.errs = []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)))
    if lang: await ctx.add_init_script("try{localStorage.setItem('gid-lang','%s')}catch(e){}" % lang)
    await pg.goto("http://localhost/index.html")
    await pg.wait_for_selector("#gin", timeout=15000)
    await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "good1234"); await pg.click("#gin .gate-go")
    await pg.wait_for_selector(".rail" if not phone else "#app main", state="attached", timeout=15000); await pg.wait_for_timeout(900)
    return ctx, pg


async def accounts(pg):
    await pg.evaluate("location.hash='#people'"); await pg.wait_for_timeout(500)
    await pg.locator(".main .tabs .tab").last.evaluate("(x) => { const t=[...document.querySelectorAll('.main .tabs .tab')].find(e=>/Accounts/.test(e.textContent)); if(t) t.click(); }")
    await pg.wait_for_selector(".accounts table", timeout=8000); await pg.wait_for_timeout(300)
    return {s: await pg.locator(".accounts tr", has_text="Acc " + s).inner_text() for s in ("s01", "s30", "s33", "s35", "s13")}


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        # lost phone
        ctx, pg = await page(b, "s33")
        await pg.evaluate("location.hash='#admin/devices'"); await pg.wait_for_selector(".devices tbody tr", timeout=8000)
        async def end(pick):
            await pg.locator(".devices tbody button", has_text="Sign out").first.click(); await pg.wait_for_selector("#modal select[name=all]")
            await pg.select_option("#modal select[name=all]", pick); await pg.fill("#modal [name=why]", "lost")
            await pg.click("#modal button[type=submit]"); await pg.wait_for_timeout(800)
        ANS["gid_sign_out_person"] = {"ok": False, "error": "not_allowed"}; await end("all")
        ok("a refusal is shown and the window stays open", "Only the System Admin" in await pg.inner_text("body") and await pg.locator("#modal").count() == 1)
        await pg.evaluate("document.querySelector('#modal .x, #modal [aria-label*=lose]').click()"); await pg.wait_for_timeout(400)
        del ANS["gid_sign_out_person"]; CALLS.clear(); await end("all")
        c = [x[1] for x in CALLS if x[0].endswith("gid_sign_out_person")]
        ok("all phones of the person: one call to the server", c == [{"p_staff": "s13", "p_why": "lost"}], c)
        ok("no error", not pg.errs, pg.errs); await ctx.close()
        # key accounts
        ctx, pg = await page(b, "s35"); t = await accounts(pg)
        ok("HR: MD, System Admin and backup admin are not theirs to reset", all("MD or System Admin only" in t[s] and "Reset" not in t[s] for s in ("s01", "s30", "s33")), t)
        ok("HR: still resets others", "Reset password" in t["s13"], t["s13"])
        await pg.locator(".accounts button", has_text="Approve").first.click(); await pg.wait_for_selector("#modal")
        ids = await pg.evaluate("[...document.querySelectorAll('#modal select option')].map(o=>o.value)")
        ok("HR: key people are not offered when approving", not {"s01", "s30", "s33"} & set(ids) and len(ids) > 5, ids); await ctx.close()
        ctx, pg = await page(b, "s01"); t = await accounts(pg)
        ok("MD: resets every other account", all("Reset password" in t[s] for s in ("s30", "s33", "s35", "s13")), t); await ctx.close()
        # change password while locked
        ctx, pg = await page(b, "s13"); ANS["gid_change_password"] = {"ok": False, "error": "locked", "minutes": 7}
        await pg.evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(x=>/Change password/.test(x.textContent)); if(b) b.click();})()")
        if not await pg.locator("#cpm").count():
            await pg.locator(".me, .userbtn, .who").first.click(); await pg.locator("#modal button", has_text="Change password").click()
        await pg.wait_for_selector("#cpm"); await pg.fill("#cp0", "aaaaaaa1"); await pg.fill("#cp1", "bbbbbbb2"); await pg.fill("#cp2", "bbbbbbb2"); await pg.click("#cpm button[type=submit]"); await pg.wait_for_timeout(500)
        ok("change password: wait message", "Try again in 7 minutes" in await pg.inner_text("#cperr")); await ctx.close()
        await b.close()
    print("\n%d failed" % len(fails) if fails else "\nALL PASSED"); sys.exit(1 if fails else 0)

asyncio.run(main())
