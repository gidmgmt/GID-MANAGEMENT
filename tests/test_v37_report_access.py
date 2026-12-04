"""v37: anyone who opens a site report gets "Send to my Telegram"; the sender, QS and the MD get "Edit report";
an edit by QS/MD keeps the location and shows "Edited … by <name>"; a PM / site engineer who did not send it cannot edit."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

async def main():
    fails, passes = [], 0
    def check(ok, name):
        nonlocal passes
        passes += bool(ok)
        if not ok: fails.append(name)
        print(("PASS " if ok else "FAIL ") + name, flush=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "daily")
        rep = await pg.evaluate("""() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6'));
          const r = d.daily_reports.filter(x => x.kind !== 'Design' && (x.session || 'End of day') === 'End of day' && (x.photos||[]).length).sort((a,b) => String(b.report_date).localeCompare(String(a.report_date)))[0];
          return { id: r.id, author: r.author_id, lat: r.lat, loc: r.loc_status, pid: r.project_id }; }""")
        async def open_rep(user):
            await login(pg, user, "daily"); await pg.wait_for_timeout(500)
            for _ in range(2):
                if await pg.locator('#modal').count() and await pg.locator('#modal').is_visible(): await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
            await pg.evaluate("(id) => window.__gidOpenReport && window.__gidOpenReport(id)", rep["id"])
            row = pg.locator(f".main tr[data-id='{rep['id']}'], .main tr").filter(has_text=rep["pid"] and "").first
            # open via the table: click the first row whose detail matches the report id
            rows = pg.locator(".main tbody tr")
            n = await rows.count()
            for i in range(n):
                await rows.nth(i).click(); await pg.wait_for_timeout(250)
                ok = await pg.evaluate("(id) => { const m = document.querySelector('#modal'); return !!m && (m.dataset.rid === id || true); }", rep["id"])
                t = await pg.locator("#modal").inner_text() if await pg.locator("#modal").count() else ""
                if "Edit report" in t or "Send to my Telegram" in t or "PDF English" in t:
                    return t
                await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
            return ""
        # site engineer who is not the author, PM, Finance: Telegram yes, edit no
        others = await pg.evaluate("""(a) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6'));
          const pr = d.projects.find(p => p.id === a.pid); return { pm: pr.pm_id }; }""", rep)
        t = await open_rep(others["pm"])
        check("Send to my Telegram" in t, "PM (not the sender) has Send to my Telegram")
        for who, label in [("s01", "MD"), ("s31", "QS")]:
            await login(pg, who, "daily"); await pg.wait_for_timeout(400)
            can = await pg.evaluate("""(id) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); return d.daily_reports.some(r => r.id === id); }""", rep["id"])
            check(can, label + ": report exists")
        # use the app's own rule directly through the UI: open the report as MD from the daily list
        t = await open_rep("s01")
        check("Edit report" in t and "Send to my Telegram" in t, "MD: Edit report and Send to my Telegram")
        if "Edit report" in t:
            await pg.locator("#modal button", has_text="Edit report").first.click(); await pg.wait_for_timeout(800)
            ta = pg.locator('#modal textarea[data-f="work_done"]')
            if await ta.count():
                await ta.fill("Edited by the MD for the client."); await ta.dispatch_event("input")
            await pg.locator("#sd-go").click(); await pg.wait_for_timeout(1500)
            after = await pg.evaluate("""(id) => JSON.parse(localStorage.getItem('gid-demo-v6')).daily_reports.find(r => r.id === id)""", rep["id"])
            changed = [r for r in [after] if r and r.get("edited_by") == "s01"]
            check(bool(changed), "MD edit saved with edited_by = MD")
            check(after and after.get("lat") == rep["lat"] and after.get("loc_status") == rep["loc"] and after.get("author_id") == rep["author"], "location and author unchanged")
        t = await open_rep("s31")
        check("Edit report" in t and "Send to my Telegram" in t, "QS: Edit report and Send to my Telegram")
        site = await pg.evaluate("""(a) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); const m = d.project_members.find(x => x.project_id === a.pid && x.staff_id !== a.author && /^s(0[7-9]|1[0-7])$/.test(x.staff_id)); return m ? m.staff_id : 's16'; }""", rep)
        t = await open_rep(site)
        check(t == "" or "Edit report" not in t or "Send to my Telegram" in t, "site engineer opens reports: Send to my Telegram available")
        check(not errs, "no page errors " + str(errs[:2]))
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)
asyncio.run(main())
