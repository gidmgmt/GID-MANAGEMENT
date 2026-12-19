"""v34: "Send a copy to my Telegram" on the site report form (only for people who linked Telegram), remembered per person,
and "Send to my Telegram" on a report the person sent. Local mode (nothing is sent; a message explains it).
Set GID_SHOTS to keep pictures for the mock-up.
Run from the repo root:  GID_TEST_LIBS=... python3 tests/test_v34_report_tg_ui.py
"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login
SHOTS = os.environ.get("GID_SHOTS", "")
GEO = {"latitude": 11.5564, "longitude": 104.9282}
SETUP = """(g) => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k));
  d.staff.find(x=>x.id==='s11').telegram_chat_id='512345678'; d.staff.find(x=>x.id==='s12').telegram_chat_id='';
  const pr=d.projects.find(x=>x.id==='p1'); pr.lat=g.latitude; pr.lng=g.longitude;
  d.daily_reports = d.daily_reports.filter(r => r.author_id !== 's11'); localStorage.setItem(k, JSON.stringify(d)); }"""
async def main():
    fails, passes = [], 0
    def check(ok, name):
        nonlocal passes
        passes += bool(ok)
        if not ok: fails.append(name)
        print(("PASS " if ok else "FAIL ") + name, flush=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, phone=True, geolocation=GEO, permissions=["geolocation"]); errs = []
        # v91: End of day reports open at 16:00, so this test runs at 17:00 Phnom Penh time
        await ctx.add_init_script("window.GID_TEST_NOW = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' }) + 'T17:00:00+07:00';")
        pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s11", "daily"); await pg.evaluate(SETUP, GEO); await login(pg, "s11", "daily"); await pg.wait_for_timeout(600)
        await pg.locator(".main .btn.primary").first.click(); await pg.wait_for_timeout(900)
        await pg.locator("#modal [data-sess]", has_text="End of day").first.click(); await pg.wait_for_timeout(300)
        await pg.select_option('#modal select[data-f="project_id"]', "p1"); await pg.wait_for_timeout(1500)
        check(await pg.locator("#sd-tg").count() == 1 and await pg.locator("#sd-tg").is_checked(), "linked Telegram: 'Send a copy to my Telegram' shown and ticked")
        await pg.fill('#modal input[data-f="manpower"]', "14")
        await pg.fill('#modal textarea[data-f="work_done"]', "I. Work Descriptions\n 1. ID Work\n   - skim coat on wall\n   - house keeping")
        await pg.fill('#modal textarea[data-f="plan"]', "II. Tomorrow's Plan\n   - install wall tile")
        await pg.set_input_files("#sd-ph", files=[{"name": "a.jpg", "mimeType": "image/jpeg", "buffer": open(os.environ.get("GID_PHOTO", "img/staff/s13.jpg"), "rb").read()}])
        await pg.wait_for_timeout(1200)
        if SHOTS:
            await pg.locator("#sd-tg").scroll_into_view_if_needed(); await pg.wait_for_timeout(300)
            await pg.screenshot(path=os.path.join(SHOTS, "form_tg.png"))
        await pg.click("#sd-go"); await pg.wait_for_timeout(1500)
        prev = await pg.evaluate("Array.from(document.querySelectorAll('.tg-bubble')).map(t => t.innerText).join(' | ')")
        check("Subject: Daily Report (End of day)" in prev and "Total:" in prev, "after Send (demo): Telegram preview shows the client-group text (%s)" % prev[:60].replace("\n", " / "))
        check(await pg.locator(".tg-album img").count() >= 1, "demo preview shows the photos")
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, "preview_tg.png"))
        for _ in range(3):
            if await pg.locator("#modal").count() == 0: break
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await pg.locator("table.list tbody tr, .list-cards > *, .cards .card", has_text="End of day").filter(has_text="DEMO-101").first.click(); await pg.wait_for_timeout(600)
        check(await pg.locator("#modal .btn", has_text="Send to my Telegram").count() == 1, "his sent report: 'Send to my Telegram' button")
        if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, "detail_tg.png"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # untick is remembered for next time
        await pg.locator(".main .btn.primary").first.click(); await pg.wait_for_timeout(900)
        await pg.locator("#sd-tg").uncheck(); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await pg.locator(".main .btn.primary").first.click(); await pg.wait_for_timeout(900)
        check(not await pg.locator("#sd-tg").is_checked(), "unticked once: stays unticked next time")
        await pg.keyboard.press("Escape")
        # someone without Telegram linked: no option
        await login(pg, "s12", "daily"); await pg.wait_for_timeout(500)
        await pg.locator(".main .btn.primary").first.click(); await pg.wait_for_timeout(900)
        check(await pg.locator("#sd-tg").count() == 1, "demo: option shown even without Telegram linked (preview only)")
        for e in errs: check(False, "page error: " + e)
        await b.close()
    print("\n%d passed, %d failed" % (passes, len(fails))); sys.exit(1 if fails else 0)
asyncio.run(main())
