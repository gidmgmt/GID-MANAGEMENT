"""v71: editing a task keeps "Other project (type the name)" and the typed name; designers keep their own task."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login
passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
async def open_task(pg, who, title):
    await login(pg, who, "schedule"); await pg.wait_for_timeout(300)
    await pg.evaluate(f"""() => {{ const d = {DB}; const t = d.tasks.find(x => x.title === {title!r}); window.__tid = t && t.id; }}""")
    await pg.evaluate("() => { location.hash = '#open=tasks:' + window.__tid; }")
    await pg.wait_for_timeout(600)
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b, viewport={"width": 1280, "height": 900}); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        # designer (not Head of Design) makes a task on a typed project
        await login(pg, "s22", "projects"); await pg.wait_for_timeout(400)
        tb = pg.locator(".main .tabs button, .main [role=tab]", has_text="Tasks").first
        if await tb.count(): await tb.click(); await pg.wait_for_timeout(300)
        await pg.locator(".main button", has_text="New task").first.click(); await pg.wait_for_timeout(500)
        await pg.select_option('#mform [name="project_id"]', "__other"); await pg.fill("#mt-pname", "DIMSUM EMPRER")
        await pg.fill("#mform .mt-title", "Ceiling layot"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(700)
        t = await pg.evaluate(f"{DB}.tasks.find(x => x.title === 'Ceiling layot')")
        check(t and t["project_id"] == "" and t["project_name"] == "DIMSUM EMPRER" and t["assignee_id"] == "s22", "task saved on a typed project")
        await pg.keyboard.press("Escape")
        # edit it: Other kept, name filled, fix the spelling
        await login(pg, "s22", f"open=tasks:{t['id']}"); await pg.wait_for_selector("#modal"); await pg.wait_for_timeout(300)
        await pg.locator("#modal .btn", has_text="Edit").first.click(); await pg.wait_for_timeout(400)
        check(await pg.input_value('#mform [name="project_id"]') == "__other", "edit opens on Other project")
        check(await pg.input_value('#mform [name="project_name"]') == "DIMSUM EMPRER" and await pg.locator('#mform [name="project_name"]').is_visible(), "typed name shown and editable")
        check(await pg.locator('#mform [name="assignee_id"]').is_disabled(), "designer's own task stays his own")
        await pg.fill('#mform [name="project_name"]', "DIMSUM EMPEROR"); await pg.fill('#mform [name="title"]', "Ceiling layout")
        await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(700)
        t2 = await pg.evaluate(f"{DB}.tasks.find(x => x.id === '{t['id']}')")
        check(t2["project_name"] == "DIMSUM EMPEROR" and t2["title"] == "Ceiling layout" and t2["project_id"] == "" and t2["assignee_id"] == "s22", "name and task fixed, still own task")
        # empty name refused
        await pg.keyboard.press("Escape"); await login(pg, "s22", f"open=tasks:{t['id']}"); await pg.wait_for_selector("#modal")
        await pg.locator("#modal .btn", has_text="Edit").first.click(); await pg.wait_for_timeout(300)
        await pg.fill('#mform [name="project_name"]', ""); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500)
        check(await pg.evaluate(f"{DB}.tasks.find(x => x.id === '{t['id']}').project_name") == "DIMSUM EMPEROR", "empty project name refused")
        # move it to a company project
        pid = await pg.evaluate(f"{DB}.projects.find(x => x.status === 'Active').id")
        await pg.select_option('#mform [name="project_id"]', pid); await pg.wait_for_timeout(200)
        check(not await pg.locator('#mform [name="project_name"]').is_visible(), "name box hidden for a company project")
        await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(600)
        t3 = await pg.evaluate(f"{DB}.tasks.find(x => x.id === '{t['id']}')")
        check(t3["project_id"] == pid and t3["project_name"] == "", "moved to a company project")
        # Head of Design edits someone's company task: assignee list has design team
        await pg.keyboard.press("Escape")
        await login(pg, "s18", f"open=tasks:{t['id']}"); await pg.wait_for_selector("#modal")
        await pg.locator("#modal .btn", has_text="Edit").first.click(); await pg.wait_for_timeout(300)
        n = await pg.locator('#mform [name="assignee_id"] option').count()
        check(n > 1 and await pg.input_value('#mform [name="assignee_id"]') == "s22", f"Head of Design can choose from {n} people, current kept")
        check(not errs, f"no errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)
asyncio.run(main())
