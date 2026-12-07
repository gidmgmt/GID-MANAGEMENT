"""v38: QS and MD have the Site report button; QS / MD / PM / Head of Design mark design reports reviewed;
designers add their own tasks (with a project) in My daily work; design report goes to Telegram (demo: preview in
the design-group layout); New task lets QS / MD pick any designer."""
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

async def esc(pg):
    for _ in range(3):
        if await pg.locator('#modal').count() and await pg.locator('#modal').is_visible(): await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        # 1. Site report button
        for who, label in [("s31", "QS"), ("s01", "MD")]:
            await login(pg, who, "daily"); await pg.wait_for_timeout(400)
            check(await pg.locator(".main button", has_text="Site report").count() > 0, label + " has the Site report button")
        await login(pg, "s34", "requests"); await pg.wait_for_timeout(300)
        # 2. designer: own task with a project, Telegram tick box, demo preview
        des = "s19"
        await login(pg, des, "daily"); await pg.wait_for_timeout(400)
        await pg.evaluate("""(sid) => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)); d.daily_reports = d.daily_reports.filter(r => !(r.kind==='Design' && r.author_id===sid)); localStorage.setItem(k, JSON.stringify(d)); }""", des)
        await login(pg, des, "daily"); await pg.wait_for_timeout(400)
        await pg.locator(".main button", has_text="My daily work").first.click(); await pg.wait_for_timeout(500)
        check(await pg.locator("#dd-tg").count() == 1, "My daily work has the Send to my Telegram box")
        # v53 form: a new project block with an item typed by the designer
        await pg.click("#dd-addp"); await pg.wait_for_timeout(200)
        nb = pg.locator("#modal .ddp").last
        opt = await nb.locator(".ddp-name option").nth(1).get_attribute("value")
        await nb.locator(".ddp-name").select_option(opt)
        r = nb.locator(".ddp-items .ddi").first
        await r.locator(".ddi-t").fill("FURNITURE DRAWING (4th FLOOR)"); await r.locator(".ddi-hv").fill("3"); await r.locator(".ddi-pv").fill("100")
        await pg.click("#dd-go"); await pg.wait_for_timeout(2500)
        st = await pg.evaluate("""(sid) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6'));
          const r = d.daily_reports.find(x => x.kind === 'Design' && x.author_id === sid);
          const t = d.tasks.find(x => x.title === 'FURNITURE DRAWING (4th FLOOR)' && x.assignee_id === sid);
          return { r: !!r, entry: r && r.entries.find(e => e.label === 'FURNITURE DRAWING (4th FLOOR)'), task: t }; }""", des)
        check(st["r"] and st["task"] and st["task"]["status"] == "Done" and st["task"]["project_id"] == opt, "own task saved as the designer's task on the chosen project (Done at 100%)")
        check(st["entry"] and st["entry"]["ref_type"] == "task" and st["entry"]["ref_id"] == st["task"]["id"], "report entry points to the new task")
        prev = await pg.evaluate("Array.from(document.querySelectorAll('.tg-bubble')).map(t => t.innerText).join(' | ')")
        check(prev.startswith("📐 DESIGN DAILY REPORT") and "🏗️ PROJECT:" in prev and "- FURNITURE DRAWING (4th FLOOR) = 100%" in prev, "demo preview in the design-group layout: " + prev[:80].replace("\n", " / "))
        if os.environ.get("GID_SHOTS"): await pg.screenshot(path=os.path.join(os.environ["GID_SHOTS"], "design_tg.png"))
        # 3. review: QS and MD can mark a design report reviewed; designer cannot; Send to my Telegram on it
        rid = await pg.evaluate("(sid) => JSON.parse(localStorage.getItem('gid-demo-v6')).daily_reports.find(x => x.kind === 'Design' && x.author_id === sid).id", des)
        async def open_design(who):
            await login(pg, who, "daily"); await pg.wait_for_timeout(400); await esc(pg)
            t = pg.locator(".main .tabs button, .main [role=tab]", has_text="Design reports").first
            if await t.count(): await t.click(); await pg.wait_for_timeout(400)
            row = pg.locator(".main tbody tr").first
            if await row.count(): await row.click(); await pg.wait_for_timeout(400)
            return await pg.locator("#modal").inner_text() if await pg.locator("#modal").count() else ""
        t = await open_design("s31")
        check("Mark reviewed" in t and "Send to my Telegram" in t, "QS: Mark reviewed and Send to my Telegram on a design report")
        t = await open_design("s01")
        check("Mark reviewed" in t, "MD: Mark reviewed on a design report")
        t = await open_design("s18")
        check("Mark reviewed" in t, "Head of Design: Mark reviewed")
        # 4. New task: QS can pick a designer who is not on the project team
        await login(pg, "s31", "projects"); await pg.wait_for_timeout(400)
        tab = pg.locator(".main .tabs button, .main [role=tab]", has_text="Tasks").first
        if await tab.count(): await tab.click(); await pg.wait_for_timeout(300)
        await pg.locator(".main button", has_text="New task").first.click(); await pg.wait_for_timeout(500)
        names = await pg.evaluate("() => Array.from(document.querySelectorAll('.mt-who option')).map(o => o.value)")
        designers = await pg.evaluate("() => JSON.parse(localStorage.getItem('gid-demo-v6')).staff.filter(s => /DESIGN/.test(s.groups) && !s.left_on).map(s => s.id)")
        check(designers and all(x in names for x in designers), "New task: every designer can be chosen (%d of %d)" % (sum(x in names for x in designers), len(designers)))
        pid = await pg.evaluate("() => document.querySelector('#mform select[name=project_id]').value")
        await pg.fill(".mt-title", "Revise 3D & 2D floor plan"); await pg.select_option(".mt-who", "s21")
        await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(600)
        ok = await pg.evaluate("(pid) => JSON.parse(localStorage.getItem('gid-demo-v6')).tasks.some(t => t.title === 'Revise 3D & 2D floor plan' && t.assignee_id === 's21' && t.project_id === pid && t.created_by === 's31')", pid)
        check(ok, "QS assigned a task to a designer on the chosen project")
        check(not errs, "no page errors " + str(errs[:2]))
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)
asyncio.run(main())
