"""v29: MD and QS can give out tasks; default design tasks; PM, MD and QS put subcontractors on a project;
a PM sees only their own projects. Local mode only. Run from the repo root:  python3 tests/test_v29.py
"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import new_context, login
from playwright.async_api import async_playwright

DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
OUT = os.environ.get("GID_SHOTS", "")
fails = []


def ok(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond:
        fails.append(name)


async def tasks_tab(pg):
    await pg.locator(".main .tabs .tab", has_text="Tasks").first.click()
    await pg.wait_for_timeout(300)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        errs = []
        # 6. who sees "New task"
        for sid, want in (("s01", True), ("s31", True), ("s03", True), ("s34", False)):
            ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
            await login(pg, sid, "projects"); await tasks_tab(pg)
            has = await pg.locator(".main .btn", has_text="New task").count() > 0
            ok(f"{sid} New task button = {want}", has == want)
            await ctx.close()

        # 7. design tasks for a designer (QS gives them out)
        for phone in (False, True):
            tag = "phone" if phone else "desktop"
            ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
            await login(pg, "s31", "projects"); await tasks_tab(pg)
            before = await pg.evaluate(f"{DB}.tasks.length")
            await pg.locator(".main .btn", has_text="New task").first.click(); await pg.wait_for_selector("#modal .mt-row")
            await pg.select_option('#modal select[name="project_id"]', "p1")
            await pg.select_option("#modal .mt-row .mt-who", "s20")
            lst = await pg.get_attribute("#modal .mt-row .mt-title", "list")
            ok(f"{tag}: designer row suggests design tasks", lst == "task-presets-design")
            await pg.click("#mt-pick")
            vis = await pg.evaluate("[...document.querySelectorAll('#modal .mt-plist')].filter(l => !l.hidden).map(l => l.dataset.k)")
            ok(f"{tag}: pick list opens on Design ({vis})", vis == ["design"])
            await pg.fill("#modal .mt-q", "rebar")
            shown = await pg.evaluate("[...document.querySelectorAll('#modal .mt-plist[data-k=design] label')].filter(l => !l.hidden).map(l => l.textContent.trim())")
            ok(f"{tag}: search finds design task {shown}", shown == ["Rebar detailing and bar schedule"])
            heads = await pg.evaluate("[...document.querySelectorAll('#modal .mt-plist[data-k=design] .mt-grp')].filter(h => !h.hidden).map(h => h.textContent)")
            ok(f"{tag}: only the matching heading stays {heads}", heads == ["Structure"])
            await pg.locator("#modal .mt-plist label", has_text="Rebar detailing").locator("input").check()
            await pg.fill("#modal .mt-q", "")
            await pg.locator("#modal .mt-plist[data-k=design] label", has_text="3D model").locator("input").check()
            await pg.click("#mt-addp")
            rows = pg.locator("#modal .mt-row")
            ok(f"{tag}: two design rows added", await rows.count() == 2)
            for i in range(await rows.count()):
                await rows.nth(i).locator(".mt-who").select_option("s20")
            if OUT:
                await pg.click("#mt-pick"); await pg.wait_for_timeout(200)
                await pg.screenshot(path=os.path.join(OUT, f"design-tasks-{tag}.png"))
                await pg.click("#mt-pick")
            await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(900)
            new = await pg.evaluate(f"{DB}.tasks.slice({before})")
            ok(f"{tag}: QS saved 2 design tasks for s20", len(new) == 2 and all(t["assignee_id"] == "s20" and t["created_by"] == "s31" for t in new))
            await ctx.close()

        # 11. a PM sees only their own projects; MD sees all
        for sid, want in (("s03", {"p1", "p4"}), ("s04", {"p2", "p5"})):
            ctx = await new_context(b); pg = await ctx.new_page()
            await login(pg, sid, "projects")
            # what the screen shows: project codes in the list
            codes = await pg.evaluate("[...document.querySelectorAll('.main')].map(m => m.innerText).join(' ')")
            allp = await pg.evaluate(f"{DB}.projects.map(p => [p.id, p.code])")
            seen = {pid for pid, code in allp if code and code in codes}
            ok(f"{sid} sees only own projects {sorted(seen)}", seen == want)
            await pg.goto(pg.url.split("#")[0] + "#projects/p3"); await pg.wait_for_timeout(500)
            body = await pg.evaluate("document.querySelector('.main').innerText")
            ok(f"{sid} cannot open another PM's project p3", "DEMO-103" not in body or "not" in body.lower())
            await ctx.close()
        ctx = await new_context(b); pg = await ctx.new_page()
        await login(pg, "s01", "projects")
        codes = await pg.evaluate("document.querySelector('.main').innerText")
        allp = await pg.evaluate(f"{DB}.projects.filter(p => !p.archived_on).map(p => p.code)")
        ok("MD sees all projects", all(c in codes for c in allp))
        await ctx.close()

        # 9. assign a subcontractor from inside a project
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        await login(pg, "s03", "projects/p1")
        await pg.locator(".ptabs button", has_text="Subcontractors").first.click(); await pg.wait_for_timeout(300)
        before = await pg.evaluate(f"{DB}.sub_contracts.length")
        await pg.locator(".main .btn", has_text="Assign subcontractor").first.click(); await pg.wait_for_selector('#modal select[name="sub_id"]')
        sub = await pg.evaluate("[...document.querySelectorAll('#modal select[name=sub_id] option')].map(o => o.value).filter(Boolean)[0]")
        await pg.select_option('#modal select[name="sub_id"]', sub)
        await pg.locator("#modal button[type=submit]").click()
        await pg.wait_for_selector('#modal input[name="scope"]', timeout=4000)
        pv = await pg.eval_on_selector('#modal select[name="project_id"]', "s => s.value")
        ok("contract form opens for this project", pv == "p1")
        popts = await pg.evaluate("[...document.querySelectorAll('#modal select[name=project_id] option')].map(o => o.value).filter(Boolean)")
        ok(f"PM can only choose own projects {popts}", set(popts) <= {"p1", "p4"})
        await pg.fill('#modal input[name="scope"]', "Ceiling and partition")
        await pg.fill('#modal input[name="contract_value"]', "12000")
        await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(900)
        new = await pg.evaluate(f"{DB}.sub_contracts.slice({before})")
        ok("subcontract saved on p1", len(new) == 1 and new[0]["project_id"] == "p1" and new[0]["sub_id"] == sub)
        await ctx.close()
        for sid, want in (("s31", True), ("s01", True), ("s34", False)):
            ctx = await new_context(b); pg = await ctx.new_page()
            await login(pg, sid, "projects/p1")
            await pg.locator(".ptabs button", has_text="Subcontractors").first.click(); await pg.wait_for_timeout(300)
            has = await pg.locator(".main .btn", has_text="Assign subcontractor").count() > 0
            ok(f"{sid} Assign subcontractor button = {want}", has == want)
            await ctx.close()
        ok("no page errors " + str(errs[:2]), not errs)
        await b.close()
    print("\n%d failed" % len(fails) if fails else "\nALL PASS")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    asyncio.run(main())
