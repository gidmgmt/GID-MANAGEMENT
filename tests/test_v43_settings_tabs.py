"""v43 (approved by Jack): Settings for System Admin / MD / backup admin = 4 summary tiles + tabs; activity log search,
filter and CSV; HR and QS keep their short page; #admin/<tab> opens a tab."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for phone in (False, True):
            tag = "phone" if phone else "desktop"
            ctx = await new_context(b, phone=phone, accept_downloads=True); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            for who in ("s01", "s33", "s30"):
                await login(pg, who, "admin"); await pg.wait_for_timeout(500)
                tabs = await pg.locator(".st-tabs .tab").all_inner_texts()
                check(await pg.locator(".st-tile").count() == 4, f"{tag} {who}: 4 summary tiles")
                check(tabs[:1] == ["Overview"] and "Permissions" in tabs and "Devices" in tabs and "Activity log" in tabs and "Files & data" in tabs, f"{tag} {who}: tabs {tabs}")
                check(await pg.locator(".main .card.health").count() == 1 and await pg.locator("table.perm").count() == 0, f"{tag} {who}: Overview shows only system health")
            # tiles open tabs
            await login(pg, "s01", "admin"); await pg.wait_for_timeout(400)
            await pg.locator(".st-tile", has_text="Last change").click(); await pg.wait_for_timeout(400)
            check(await pg.locator(".card.audit").count() == 1, f"{tag}: Last change tile opens the activity log")
            await pg.locator(".st-tile", has_text="Devices online").click(); await pg.wait_for_timeout(400)
            check(await pg.locator(".card.devices").count() == 1, f"{tag}: Devices tile opens Devices")
            await pg.click(".st-tabs .tab:has-text('Permissions')"); await pg.wait_for_timeout(400)
            check(await pg.locator("table.perm").count() == 1 and await pg.locator(".card.projset").count() == 1, f"{tag}: Permissions tab has the PM switch and the table")
            await pg.click(".st-tabs .tab:has-text('Files & data')"); await pg.wait_for_timeout(400)
            check("File storage" in await pg.inner_text(".main") and "Download all data" in await pg.inner_text(".main"), f"{tag}: Files & data tab")
            await ctx.close()
        # activity log: filters + CSV
        ctx = await new_context(b, accept_downloads=True); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "admin")
        await pg.evaluate("""() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)); const now=Date.now();
          d.audit_log.push({id:'a1',at:new Date(now-3600e3).toISOString(),actor_id:'s35',action:'Sign in',summary:'Phone'},
                           {id:'a2',at:new Date(now-20*864e5).toISOString(),actor_id:'s03',action:'Approval',summary:'REQ-0042 approved'});
          localStorage.setItem(k, JSON.stringify(d)); }""")
        await login(pg, "s01", "admin/log"); await pg.wait_for_timeout(500)
        check(await pg.locator(".card.audit").count() == 1, "#admin/log opens the Activity log tab")
        txt = await pg.inner_text(".card.audit")
        check("REQ-0042" not in txt and "Sign in" in txt, "Last 7 days hides older entries")
        await pg.select_option("#al-days", "30"); await pg.wait_for_timeout(400)
        check("REQ-0042" in await pg.inner_text(".card.audit"), "Last 30 days shows them")
        await pg.select_option("#al-act", "Approval"); await pg.wait_for_timeout(400)
        rows = await pg.locator(".card.audit tbody tr").count()
        check(rows == 1, f"action filter ({rows} rows)")
        await pg.select_option("#al-act", ""); await pg.wait_for_timeout(300)
        await pg.fill("#al-q", "phone"); await pg.wait_for_timeout(200)
        vis = await pg.evaluate("() => [...document.querySelectorAll('.card.audit tbody tr')].filter(t => t.style.display !== 'none').length")
        check(vis == 1, f"search filters rows ({vis})")
        async with pg.expect_download() as dl: await pg.click(".card.audit .btn:has-text('Download CSV')")
        d = await dl.value; path = await d.path(); data = open(path, encoding="utf-8-sig").read()
        check(data.startswith('"Date","Time","Who","Action","Details"') and "Phone" in data and "REQ-0042" not in data, "CSV has the filtered rows")
        # HR and QS: short page, no tabs
        for who, want in (("s35", "Announcements"), ("s31", "What Project Managers see")):
            await login(pg, who, "admin"); await pg.wait_for_timeout(400)
            check(await pg.locator(".st-tabs").count() == 0 and want in await pg.inner_text(".main"), f"{who}: short Settings page with {want}")
        # Khmer
        await login(pg, "s01", "admin"); await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".st-tabs"); await pg.wait_for_timeout(400)
        t = await pg.inner_text(".st-tabs")
        check("ឯកសារ និងទិន្នន័យ" in t, f"Khmer tab names ({t[:60]!r})")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)
asyncio.run(main())
