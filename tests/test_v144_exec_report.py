"""v144: the Executive report page: who sees it, the slides, the presentation, the PDF, phone and Khmer. Local mode, sample data only.
Run: python3 tests/test_v144_exec_report.py
"""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

fails = []


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  " + str(info)))
    if not ok: fails.append(name)


NOW = "window.GID_TEST_NOW=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Phnom_Penh'})+'T18:30:00+07:00'"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); c = await new_context(b); await c.add_init_script(NOW)
        pg = await c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); same = {}
        for s, sees in (("s01", 1), ("s31", 1), ("s02", 1), ("s03", 1), ("s33", 1), ("s13", 0), ("s18", 0), ("s34", 0), ("s35", 0), ("s39", 0), ("s30", 0)):
            await login(pg, s, "exec"); nav = await pg.locator('.rail a[href="#exec"]').count()
            if sees:
                await pg.wait_for_selector(".xr-l .xr-s"); await pg.wait_for_timeout(1200)
                same[s] = await pg.evaluate("[...document.querySelectorAll('.xr-l svg')].map(x=>x.textContent).join('|')")
            else: await pg.wait_for_timeout(300)
            check(nav == sees and await pg.locator("#xr").count() == sees, "%s %s the page" % (s, "sees" if sees else "does not see"), nav)
        check(len(set(same.values())) == 1, "MD, QS and PMs get the same report", {k: len(v) for k, v in same.items()})
        await login(pg, "s02", "exec"); await pg.wait_for_selector(".xr-l .xr-s"); await pg.wait_for_timeout(1500); n = await pg.locator(".xr-l .xr-s").count(); txt = same["s01"]
        for w in ("Waiting for a decision", "Progress and work today", "Money and requests", "Budget by project", "Claims to clients", "next 14 days", "Stock and deliveries", "Problems to watch", "Leave, today", "Design team today", "Quality and safety", "ALL PHOTOS"): check(w in txt, "slide: " + w)
        pics = await pg.evaluate("[...document.querySelectorAll('.xr-l img.rd')].map(i=>{i.loading='eager';return i.getAttribute('src')}).length"); reps = await pg.evaluate("(()=>{const d=JSON.parse(localStorage.getItem('gid-demo-v6')),t=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Phnom_Penh'});return d.daily_reports.filter(r=>r.report_date===t).reduce((n,r)=>n+(r.photos||[]).length,0)})()")
        check(pics >= reps > 0, "every photo of today's reports is on a slide", (pics, reps))
        await pg.click("text=Show as presentation"); check(await pg.locator(".xr-full .xr-s").count() == 1, "presentation opens")
        await pg.keyboard.press("ArrowRight"); await pg.keyboard.press("ArrowRight"); check(("3 / %d" % n) in await pg.locator(".xr-n").inner_text(), "arrow keys change the slide"); await pg.keyboard.press("ArrowLeft"); await pg.click('.xr-n [data-g="1"]')
        check(("3 / %d" % n) in await pg.locator(".xr-n").inner_text(), "buttons change the slide"); await pg.keyboard.press("Escape"); check(await pg.locator(".xr-full").count() == 0 and await pg.locator(".xr-l").count() == 1, "Escape closes it")
        if os.path.isdir(os.path.join(os.path.dirname(__file__), ".libs/node_modules/pdf-lib")):
            async with pg.expect_download() as d: await pg.click("text=Download PDF")
            f = await (await d.value).path(); data = open(f, "rb").read(); check(data[:5] == b"%PDF-" and len(data) > 100000 and (await d.value).suggested_filename.startswith("GID-Daily-Executive-Report-"), "the PDF downloads", len(data))
        ph = await new_context(b, phone=True); await ph.add_init_script(NOW); m = await ph.new_page(); m.on("pageerror", lambda e: errs.append(str(e))); await login(m, "s01", "exec")
        await m.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await m.reload(); await m.wait_for_selector(".xr-l .xr-s"); await m.wait_for_timeout(800)
        check(await m.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "phone: nothing is wider than the screen"); t = await m.locator(".main").inner_text() if await m.locator(".main").count() else await m.locator("body").inner_text()
        check("របាយការណ៍ប្រតិបត្តិ" in t and "Show as presentation" not in t and "Download PDF" not in t, "Khmer page")
        check(not errs, "no errors", errs[:3]); await b.close()
    print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)

asyncio.run(main())
