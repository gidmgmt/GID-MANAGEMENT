"""v39: a designer giving a task can only give it to himself; any task can be for a company project or a typed
project name (also in My daily work); the design Telegram text uses the typed name; QS can mark site reports reviewed."""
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

async def tasks_tab(pg, who):
    await login(pg, who, "projects"); await pg.wait_for_timeout(400)
    t = pg.locator(".main .tabs button, .main [role=tab]", has_text="Tasks").first
    if await t.count(): await t.click(); await pg.wait_for_timeout(300)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        db = lambda js, *a: pg.evaluate("(a) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); return (" + js + ")(d, a); }", list(a))
        # 1. designer: New task only for himself, typed project name
        await tasks_tab(pg, "s19")
        btn = pg.locator(".main button", has_text="New task").first
        check(await btn.count() > 0, "designer has New task")
        await btn.click(); await pg.wait_for_timeout(500)
        opts = await pg.evaluate("() => Array.from(document.querySelectorAll('.mt-who option')).map(o => o.value)")
        check(opts == ["s19"] and await pg.locator(".mt-who").is_disabled(), "designer: Assign to is only himself (%s)" % opts)
        check(not await pg.locator("#mt-pname").is_visible(), "a company project: no project-name box")
        await pg.select_option("#mform select[name=project_id]", "__other"); await pg.wait_for_timeout(200)
        check(await pg.locator("#mt-pname").is_visible(), "Other project shows the project-name box")
        first = await pg.evaluate("() => document.querySelector('#mform select[name=project_id]').options[0].value")
        await pg.select_option("#mform select[name=project_id]", first); await pg.wait_for_timeout(200)
        check(not await pg.locator("#mt-pname").is_visible(), "back to a company project: box hidden again")
        await pg.select_option("#mform select[name=project_id]", "__other"); await pg.wait_for_timeout(200)
        await pg.fill(".mt-title", "3D 2Floor"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(400)
        check(await db("(d) => d.tasks.some(t => t.title === '3D 2Floor')") is False, "Other project without a name is refused")
        await pg.fill("#mt-pname", "SHOP BAG"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(600)
        t = await db("(d) => d.tasks.find(t => t.title === '3D 2Floor')")
        check(t and t["assignee_id"] == "s19" and t["project_id"] == "" and t["project_name"] == "SHOP BAG", "task saved for himself on typed project SHOP BAG")
        await tasks_tab(pg, "s19")
        check(await pg.locator(".main tr", has_text="3D 2Floor").filter(has_text="SHOP BAG").count() > 0, "task list shows the typed project name")
        # v40: a designer picks a company project he is not on the team of, and still sees the task in his list
        await pg.locator(".main button", has_text="New task").first.click(); await pg.wait_for_timeout(500)
        n = await pg.evaluate("() => document.querySelectorAll('#mform select[name=project_id] option').length")
        check(n > 3, "designer can choose from the company's projects (%d choices)" % n)
        pid = await pg.evaluate("() => document.querySelector('#mform select[name=project_id]').value")
        await pg.fill(".mt-title", "ELEVATION PLAN"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(600)
        await tasks_tab(pg, "s19")
        check(await pg.locator(".main tr", has_text="ELEVATION PLAN").count() > 0, "designer sees his task on a company project")
        # Head of Design can still assign to others
        await tasks_tab(pg, "s18"); await pg.locator(".main button", has_text="New task").first.click(); await pg.wait_for_timeout(500)
        opts = await pg.evaluate("() => Array.from(document.querySelectorAll('.mt-who option')).map(o => o.value).filter(Boolean)")
        check(len(opts) > 3 and not await pg.locator(".mt-who").is_disabled(), "Head of Design can assign to others (%d people)" % len(opts))
        # QS with a typed project name, to a designer
        await tasks_tab(pg, "s31"); await pg.locator(".main button", has_text="New task").first.click(); await pg.wait_for_timeout(500)
        await pg.select_option("#mform select[name=project_id]", "__other"); await pg.fill("#mt-pname", "DIMSUM EMPEROR")
        await pg.fill(".mt-title", "research reference"); await pg.select_option(".mt-who", "s21"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(600)
        t = await db("(d) => d.tasks.find(t => t.title === 'research reference')")
        check(t and t["assignee_id"] == "s21" and t["project_name"] == "DIMSUM EMPEROR", "QS gave a designer a task on a typed project")
        # 2. My daily work: own task with typed project; Telegram text groups by the typed name
        await db("(d) => { d.daily_reports = d.daily_reports.filter(r => !(r.kind==='Design' && r.author_id==='s19')); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }")
        await login(pg, "s19", "daily"); await pg.wait_for_timeout(400)
        await pg.locator(".main button", has_text="My daily work").first.click(); await pg.wait_for_timeout(500)
        # the assigned SHOP BAG task appears with its typed project
        blk = pg.locator("#modal .ddp").filter(has=pg.locator(".ddp-pn[value='SHOP BAG']"))
        row = blk.locator(".ddi").filter(has_text="3D 2Floor") if False else blk.locator(".ddi").nth(await blk.locator(".ddi-t").evaluate_all("els => els.findIndex(e => e.value === '3D 2Floor')"))
        check(await blk.count() == 1 and await row.count() == 1, "My daily work lists the task with its typed project")
        await row.locator(".ddi-hv").fill("2"); await row.locator(".ddi-pv").fill("100")
        await pg.click("#dd-addp"); await pg.wait_for_timeout(200)
        nb = pg.locator("#modal .ddp").last
        check(not await nb.locator(".ddp-pn").is_visible(), "own task: no project-name box before choosing Other")
        await nb.locator(".ddp-name").select_option("__other"); await pg.wait_for_timeout(150)
        check(await nb.locator(".ddp-pn").is_visible(), "own task: Other project shows the name box")
        await nb.locator(".ddp-pn").fill("Room For Rent (Veal Sbov)")
        r = nb.locator(".ddp-items .ddi").first
        await r.locator(".ddi-t").fill("Revise 3D&2D Floor Plan"); await r.locator(".ddi-hv").fill("3"); await r.locator(".ddi-pv").fill("100")
        await pg.click("#dd-go"); await pg.wait_for_timeout(2500)
        prev = await pg.evaluate("Array.from(document.querySelectorAll('.tg-bubble')).map(t => t.innerText).join(' | ')")
        check("🏗️ PROJECT: SHOP BAG" in prev and "- 3D 2Floor = 100%" in prev and "🏗️ PROJECT: Room For Rent (Veal Sbov)" in prev and "- Revise 3D&2D Floor Plan = 100%" in prev, "Telegram text uses the typed project names")
        t = await db("(d) => d.tasks.find(t => t.title === 'Revise 3D&2D Floor Plan')")
        check(t and t["project_name"] == "Room For Rent (Veal Sbov)" and t["assignee_id"] == "s19", "own task saved with the typed project")
        # 3. QS marks a site report reviewed
        rid = await db("(d) => (d.daily_reports.find(r => r.kind !== 'Design' && r.status === 'Submitted') || {}).id")
        await login(pg, "s31", "daily"); await pg.wait_for_timeout(500)
        rows = pg.locator(".main tbody tr"); found = False
        for k in range(min(await rows.count(), 12)):
            await rows.nth(k).click(); await pg.wait_for_timeout(250)
            txt = await pg.locator("#modal").inner_text() if await pg.locator("#modal").count() else ""
            if "Submitted" in txt and "PDF English" in txt: found = "Mark reviewed" in txt; break
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
        check(found, "QS can Mark reviewed on a submitted site report")
        check(not errs, "no page errors " + str(errs[:2]))
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)
asyncio.run(main())
