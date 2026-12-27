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
        pg = await c.new_page(); pg.set_default_timeout(12000); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); same = {}
        for s, sees in (("s01", 1), ("s31", 1), ("s02", 1), ("s03", 1), ("s33", 1), ("s13", 0), ("s18", 0), ("s34", 0), ("s35", 0), ("s39", 0), ("s30", 0)):
            await login(pg, s, "exec"); nav = await pg.locator('.rail a[href="#exec"]').count()
            if sees:
                await pg.wait_for_selector(".xr-l.doc .xr-s"); await pg.wait_for_timeout(600); short = await pg.evaluate("[...document.querySelectorAll('.xr-l svg')].map(x=>x.textContent).join('|')")
                if s == "s01": check("What needs action" in short and "On site" in short and "Design and office" in short and await pg.locator(".xr-l .xr-s").count() <= 4, "v145: the page opens with the short daily report")
                await pg.click('[data-xk="p"]'); await pg.wait_for_selector(".xr-l:not(.doc) .xr-s"); await pg.wait_for_timeout(1200)
                same[s] = await pg.evaluate("[...document.querySelectorAll('.xr-l svg')].map(x=>x.textContent).join('|')")
            else: await pg.wait_for_timeout(300)
            check(nav == sees and await pg.locator("#xr").count() == sees, "%s %s the page" % (s, "sees" if sees else "does not see"), nav)
        check(len(set(same.values())) == 1, "MD, QS and PMs get the same report", {k: len(v) for k, v in same.items()})
        await login(pg, "s02", "exec"); await pg.wait_for_selector(".xr-l .xr-s")
        if os.path.isdir(os.path.join(os.path.dirname(__file__), ".libs/node_modules/pdf-lib")):
            async with pg.expect_download() as d: await pg.click("text=Download PDF")
            f = await (await d.value).path(); check(open(f, "rb").read(5) == b"%PDF-" and (await d.value).suggested_filename.startswith("GID-Daily-Report-2"), "v145: the daily report PDF downloads"); await login(pg, "s02", "exec"); await pg.wait_for_selector(".xr-l .xr-s")
        await pg.click('[data-xk="p"]'); await pg.wait_for_timeout(1500); n = await pg.locator(".xr-l .xr-s").count(); txt = same["s01"]
        for w in ("Waiting for a decision", "Progress and work today", "Money and requests", "Budget by project", "Claims to clients", "next 14 days", "Stock and deliveries", "Problems to watch", "Leave, today", "Design team today", "Quality and safety", "ALL PHOTOS"): check(w in txt, "slide: " + w)
        pics = await pg.evaluate("[...document.querySelectorAll('.xr-l img.rd')].map(i=>{i.loading='eager';return i.getAttribute('src')}).length"); reps = await pg.evaluate("(()=>{const d=JSON.parse(localStorage.getItem('gid-demo-v6')),t=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Phnom_Penh'});return d.daily_reports.filter(r=>r.report_date===t).reduce((n,r)=>n+(r.photos||[]).length,0)})()")
        check(pics >= reps > 0, "every photo of today's reports is on a slide", (pics, reps))
        await pg.click("text=Show as presentation"); check(await pg.locator(".xr-full .xr-s").count() == 1, "presentation opens")
        await pg.keyboard.press("ArrowRight"); await pg.keyboard.press("ArrowRight"); check(("3 / %d" % n) in await pg.locator(".xr-n").inner_text(), "arrow keys change the slide"); await pg.keyboard.press("ArrowLeft"); await pg.click('.xr-n [data-g="1"]')
        check(("3 / %d" % n) in await pg.locator(".xr-n").inner_text(), "buttons change the slide"); await pg.keyboard.press("Escape"); check(await pg.locator(".xr-full").count() == 0 and await pg.locator(".xr-l").count() == 1, "Escape closes it")
        if os.path.isdir(os.path.join(os.path.dirname(__file__), ".libs/node_modules/pdf-lib")):
            async with pg.expect_download() as d: await pg.click("text=Download PDF")
            f = await (await d.value).path(); data = open(f, "rb").read(); check(data[:5] == b"%PDF-" and len(data) > 100000 and (await d.value).suggested_filename.startswith("GID-Daily-Report-Presentation-"), "the presentation PDF downloads", len(data))
        await login(pg, "s02", "exec"); await pg.wait_for_selector(".xr-l .xr-s"); await pg.click('[data-xk="d"]'); await pg.wait_for_selector(".xr-l.doc .a4"); await pg.wait_for_timeout(500); doc = await pg.evaluate("[...document.querySelectorAll('.xr-l svg')].map(x=>x.textContent).join('|')")
        check("Every site and design report" in doc and "Fire alarm cable pulling on L3 corridor completed" in doc and await pg.locator("text=Choose what to show").count() == 0, "full document: every report in full; a PM has no button to change it")
        if os.path.isdir(os.path.join(os.path.dirname(__file__), ".libs/node_modules/pdf-lib")):
            async with pg.expect_download() as d: await pg.click("text=Download PDF")
            f = await (await d.value).path(); data = open(f, "rb").read(); check(data[:5] == b"%PDF-" and len(data) > 100000 and (await d.value).suggested_filename.startswith("GID-Daily-Report-Full-Document-"), "the full document PDF downloads", len(data))
        # GID Chat: the card opens the report for a PM, not for a site engineer; a message from the system itself shows GID
        await login(pg, "s03", "exec"); await pg.wait_for_selector(".xr-l .xr-s"); await pg.wait_for_timeout(800); await pg.click("text=Send to chat"); await pg.wait_for_selector("#cs-list [data-to]"); check("Only the MD" in await pg.locator(".modal").last.inner_text(), "the window says who can open it")
        await pg.locator('#cs-list [data-to]', has_text="Riverside").first.click(); await pg.wait_for_timeout(700); rid = await pg.evaluate("JSON.parse(localStorage.getItem('gid-demo-v6')).chat_messages.find(m=>m.record&&m.record.tbl==='exec_reports').room_id")
        await pg.evaluate("location.hash='chat/'+encodeURIComponent('%s')" % rid); await pg.click(".cm-rec .cm-ro"); await pg.wait_for_selector(".xr-l .xr-s"); check(True, "a PM opens the report from the chat")
        await login(pg, "s11", "chat/" + rid); await pg.wait_for_selector(".cm-rec .cm-ro"); await pg.click(".cm-rec .cm-ro"); await pg.wait_for_timeout(500); check(await pg.locator("#xr").count() == 0 and "You cannot open this" in await pg.locator("body").inner_text(), "a site engineer in the same chat cannot open it")
        await pg.evaluate("""(rid)=>{const k='gid-demo-v6',d=JSON.parse(localStorage.getItem(k));d.chat_messages.push({id:'exec-x',created_at:new Date().toISOString(),room_id:rid,sender_id:null,kind:'record',body:'• Clients',attachments:[],record:{tbl:'exec_reports',id:'der-x',label:'Daily executive report'},mentions:[]});localStorage.setItem(k,JSON.stringify(d))}""", rid)
        await login(pg, "s03", "chat/" + rid); await pg.wait_for_selector('[data-mid="exec-x"]'); check("GID" in await pg.locator('[data-mid="exec-x"]').inner_text() and "?" not in await pg.locator('[data-mid="exec-x"]').inner_text(), "a message from the system is from GID"); await pg.screenshot(path="/tmp/chatcard.png")
        # Settings → Daily report
        for s, sees in (("s33", 1), ("s30", 0)): await login(pg, s, "admin"); check(await pg.locator(".st-tabs .tab", has_text="Daily report").count() == sees, "%s %s the setting" % (s, "sees" if sees else "does not see"))
        await login(pg, "s01", "exec"); await pg.wait_for_selector(".xr-l .xr-s"); await pg.wait_for_timeout(1000); await pg.click("text=Choose what to show"); await pg.wait_for_selector("#dr-set [data-dk]")
        check(await pg.locator("#dr-set [data-dk]").count() == 58 and await pg.locator("#dr-set [data-dk]:not(:checked)").count() == 0, "20 parts, everything ticked at the start")
        await pg.click('#dr-set [data-da="p"]'); await pg.click("#dr-set .toolbar .btn.primary"); await pg.wait_for_timeout(300); check(await pg.locator("#dr-note").is_visible() and await pg.evaluate("!JSON.parse(localStorage.getItem('gid-demo-v6')).app_settings.some(x=>x.key==='daily_report')"), "a file with nothing in it is not saved")
        await pg.click('#dr-set [data-da="p"]'); await pg.uncheck('[data-dk="money"][data-df="p"]'); await pg.uncheck('[data-dk="budget"][data-df="p"]'); await pg.check('input[name="drsend"][value="p"]')
        await pg.evaluate("location.hash='projects'"); await pg.wait_for_timeout(400); await pg.evaluate("location.hash='admin'"); await pg.wait_for_selector("#dr-set"); check(not await pg.is_checked('[data-dk="money"][data-df="p"]') and await pg.locator("#dr-note").is_visible(), "ticks are not lost before Save")
        await pg.click("#dr-set .toolbar .btn.primary"); await pg.wait_for_timeout(600); check(not await pg.locator("#dr-note").is_visible() and await pg.is_checked('input[name="drsend"][value="p"]'), "saved")
        heads = "[...document.querySelectorAll('.xr-l .xr-s')].map(x=>x.textContent).join('|')"; await pg.click("text=Open the report"); await pg.wait_for_selector(".xr-l .xr-s"); await pg.click('[data-xk="p"]'); await pg.wait_for_timeout(600); t = await pg.evaluate(heads)
        check("Budget by project" not in t and "Money and requests" not in t and "Clients owe us" not in t.split("Claims")[0] and "Progress and work today" in t, "money is off in the presentation"); await pg.click('[data-xk="s"]'); await pg.wait_for_timeout(300); check("We owe suppliers" in await pg.evaluate(heads), "and still in the daily report"); await pg.click('[data-xk="d"]'); await pg.wait_for_timeout(300); t = await pg.evaluate(heads); check("Budget by project" in t and "Money and requests" in t, "and still in the full document")
        ph = await new_context(b, phone=True); await ph.add_init_script(NOW); m = await ph.new_page(); m.on("pageerror", lambda e: errs.append(str(e))); await login(m, "s01", "exec")
        await m.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await m.reload(); await m.wait_for_selector(".xr-l .xr-s"); await m.wait_for_timeout(800)
        check(await m.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "phone: nothing is wider than the screen"); t = await m.locator(".main").inner_text() if await m.locator(".main").count() else await m.locator("body").inner_text()
        check("របាយការណ៍ប្រតិបត្តិ" in t and "Show as presentation" not in t and "Download PDF" not in t, "Khmer page")
        await m.evaluate("location.hash='admin'"); await m.wait_for_selector(".st-tabs .tab"); await m.locator(".st-tabs .tab").nth(3).click(); await m.wait_for_selector("#dr-set [data-dk]"); await m.wait_for_timeout(400); t = await m.locator("#dr-set").inner_text(); left = [w for w in ("Daily report", "Full document", "Presentation", "Waiting", "Budget", "Leave", "Save", "Send", "Money", "Both") if w in t]
        check(not left and await m.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "Khmer setting on a phone", left)
        check(not errs, "no errors", errs[:3]); await b.close()
    print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)

asyncio.run(main())
