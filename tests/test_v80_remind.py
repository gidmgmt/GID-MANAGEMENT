"""v80: Remind button on people who have not sent their daily report (line manager, QS, MD, System Admin; Head of Design for designers)."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from harness import new_context, login
from playwright.async_api import async_playwright
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)
async def counts(pg):
    await pg.locator(".main .tabs .tab", has_text="Site reports").click(); await pg.wait_for_timeout(400)
    site = await pg.locator(".today-card .remind-b").count()
    await pg.locator(".main .tabs .tab", has_text="Design reports").click(); await pg.wait_for_timeout(400)
    return site, await pg.locator(".today-card .remind-b").count()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for who, site_exp, des_exp in [("s03", True, False), ("s18", False, True), ("s10", False, False), ("s21", False, False), ("s31", True, True), ("s01", True, True), ("s36", False, False)]:
            ctx = await new_context(b, viewport={"width": 1280, "height": 900}); pg = await ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            await login(pg, who, "daily"); await pg.wait_for_timeout(400)
            if await pg.locator(".main .tabs .tab", has_text="Design reports").count() == 0:
                check(not site_exp and not des_exp, f"{who}: no Remind (no report tabs)"); await ctx.close(); continue
            s, d = await counts(pg)
            check((s > 0) == site_exp, f"{who}: site Remind buttons {s} (expected {'some' if site_exp else 'none'})")
            check((d > 0) == des_exp, f"{who}: design Remind buttons {d} (expected {'some' if des_exp else 'none'})")
            if who == "s18":
                me = await pg.evaluate("[...document.querySelectorAll('.today-card .pill')].filter(p => p.querySelector('.remind-b') && p.innerText.includes('Sean Pisal')).length")
                check(me == 0, "Head of Design has no Remind on himself")
                n0 = await pg.evaluate(f"{DB}.notifications.length")
                await pg.locator(".today-card .remind-b").first.click(); await pg.wait_for_timeout(600)
                last = await pg.evaluate(f"{DB}.notifications.slice(-1)[0]")
                check(await pg.evaluate(f"{DB}.notifications.length") == n0 + 1 and last["kind"] == "reminder" and last["actor_id"] == "s18" and "design report" in last["title"], "Remind saves one reminder alert")
                check(await pg.locator("#modal").count() == 0, "Remind does not open the designer window")
                await pg.wait_for_timeout(300); await pg.locator(".today-card .remind-b").first.click(); await pg.wait_for_timeout(500)
                check(await pg.evaluate(f"{DB}.notifications.length") == n0 + 1, "second tap within 30 minutes sends nothing")
            if who == "s31":
                await pg.locator(".today-card .remind-b").first.click(); await pg.wait_for_timeout(600)
                last = await pg.evaluate(f"{DB}.notifications.slice(-1)[0]")
                check(last["actor_id"] == "s01" and last["body"].startswith("Reminder from ") and "Savath" not in last["body"], f"QS reminder goes out in the MD's name ({last['body']})")
            await ctx.close()
        check(not errs, f"no page errors {errs[:2]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
asyncio.run(main())
