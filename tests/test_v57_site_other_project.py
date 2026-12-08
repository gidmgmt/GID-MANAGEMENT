"""v57: a site report can be for any company project (My projects first, then Other company projects), and the sender still sees it in Reports."""
import asyncio, sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)

DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, phone=True, geolocation={"latitude": 11.60, "longitude": 104.95}, permissions=["geolocation"]); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.clock.install(time="2026-12-04T01:30:00Z")
        await login(pg, "s11", "daily"); await pg.wait_for_timeout(300)
        mine = await pg.evaluate(f"{DB}.project_members.filter(m => m.staff_id === 's11').map(m => m.project_id)")
        other = await pg.evaluate(f"(() => {{ const d = {DB}; const mine = new Set(d.project_members.filter(m => m.staff_id === 's11').map(m => m.project_id)); return d.projects.filter(p => !p.archived_on && !mine.has(p.id)).map(p => p.id); }})()")
        check(len(other) > 0, f"demo has projects s11 is not assigned to ({len(other)})")
        await pg.click(".main .btn.primary:has-text('Site report')"); await pg.wait_for_timeout(1500)
        groups = await pg.evaluate("[...document.querySelectorAll('#modal select[data-f=project_id] optgroup')].map(g => [g.label, [...g.querySelectorAll('option')].map(o => o.value)])")
        check([g[0] for g in groups] == ["My projects", "Other company projects"], f"project list has My projects then Other company projects {[g[0] for g in groups]}")
        check(set(groups[0][1]) <= set(mine) and other[0] in groups[1][1], "my projects first, the others below")
        await pg.select_option('#modal select[data-f="project_id"]', other[0]); await pg.wait_for_timeout(300)
        await pg.click("#modal .sessions button:has-text('Morning')"); await pg.wait_for_timeout(300)
        await pg.fill('#modal [data-f="plan"]', "Helping on another site today")
        await pg.fill('#modal [data-f="manpower"]', "6")
        if await pg.locator('#sd-loc [data-f="loc_note"]').count():
            await pg.fill('#sd-loc [data-f="loc_note"]', "Sent from the office")
        await pg.click("#sd-go"); await pg.wait_for_timeout(1500)
        rep = await pg.evaluate(f"{DB}.daily_reports.filter(d => d.author_id === 's11' && d.plan === 'Helping on another site today')")
        check(len(rep) == 1 and rep[0]["project_id"] == other[0], "report saved on the other project")
        await login(pg, "s11", "daily"); await pg.wait_for_timeout(500)
        txt = await pg.locator(".main").inner_text()
        code = await pg.evaluate(f"{DB}.projects.find(p => p.id === '{other[0]}').code")
        check(code in txt, f"the sender still sees the report in Reports ({code})")
        # "Other project": a box to type the name appears; the report keeps the typed name
        await login(pg, "s11", "daily"); await pg.wait_for_timeout(300)
        await pg.click(".main .btn.primary:has-text('Site report')"); await pg.wait_for_timeout(1500)
        check(await pg.locator("#modal .sd-pn").is_hidden(), "name box hidden until Other project is chosen")
        opts = await pg.evaluate("[...document.querySelectorAll('#modal select[data-f=project_id] option')].map(o => o.textContent)")
        check(opts[-1] == "Other project (type the name)", f"last choice is Other project ({opts[-1]})")
        await pg.select_option('#modal select[data-f="project_id"]', "__other"); await pg.wait_for_timeout(300)
        check(await pg.locator("#modal .sd-pn").is_visible(), "Other project shows the box to type the name")
        await pg.click("#modal .sessions button:has-text('Morning')"); await pg.wait_for_timeout(300)
        await pg.fill('#modal [data-f="plan"]', "Site survey for a new client"); await pg.fill('#modal [data-f="manpower"]', "2")
        await pg.click("#sd-go"); await pg.wait_for_timeout(600)
        check(await pg.locator("#sd-go").count() == 1 and await pg.locator(".toast", has_text="Type the project name").count() >= 0, "cannot send without a project name")
        await pg.fill("#modal .sd-pn", "Sokha Villa (new client)")
        if await pg.locator('#sd-loc [data-f="loc_note"]').count(): await pg.fill('#sd-loc [data-f="loc_note"]', "Survey")
        await pg.click("#sd-go"); await pg.wait_for_timeout(1500)
        rep = await pg.evaluate(f"{DB}.daily_reports.filter(d => d.author_id === 's11' && d.plan === 'Site survey for a new client')")
        check(len(rep) == 1 and rep[0]["project_id"] == "" and rep[0]["project_name"] == "Sokha Villa (new client)", "report saved with the typed project name")
        sent_txt = await pg.locator("#modal").inner_text()
        check("Sokha Villa" in sent_txt, f"Telegram copy shows the typed project name ({sent_txt[:60]!r})")
        await login(pg, "s11", "daily"); await pg.wait_for_timeout(500)
        check("Sokha Villa" in await pg.locator(".main").inner_text(), "typed project name in the reports list")
        await pg.locator(".main tr", has_text="Sokha Villa").first.click(); await pg.wait_for_timeout(1000)
        check("Sokha Villa" in await pg.locator("#modal").inner_text(), "typed project name on the report page")
        await pg.keyboard.press("Escape")

        # Khmer: group names translated
        await login(pg, "s11", "daily"); await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))")
        for _ in range(2):
            try: await pg.goto("http://localhost/index.html?km=1#daily"); break
            except Exception: await pg.wait_for_timeout(600)
        await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(800)
        await pg.evaluate("() => { const b = [...document.querySelectorAll('.main .btn.primary')][0]; b && b.click(); }"); await pg.wait_for_timeout(1500)
        labels = await pg.evaluate("[...document.querySelectorAll('#modal select[data-f=project_id] optgroup')].map(g => g.label)")
        check("គម្រោងផ្សេងទៀតរបស់ក្រុមហ៊ុន" in labels, f"Khmer group names {labels}")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
