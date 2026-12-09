"""v69: project page tab is "Documents" and shows only that project's documents and transmittals; New document / New transmittal start on that project."""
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
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b, viewport={"width": 1280, "height": 900}); pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s30", "projects/p2"); await pg.wait_for_timeout(400)
        check(await pg.locator(".ptabs button", has_text="Drawings").count() == 0, "no Drawings tab any more")
        await pg.locator(".ptabs button", has_text="Documents").first.click(); await pg.wait_for_timeout(500)
        code = await pg.evaluate(f"{DB}.projects.find(x => x.id === 'p2').code")
        rows = await pg.locator(".main table.list tbody tr").all_inner_texts()
        others = await pg.evaluate(f"{DB}.documents.filter(x => x.project_id !== 'p2').map(x => x.doc_no)")
        check(len(rows) > 0 and all(code in r for r in rows), f"only {code} documents ({len(rows)} rows)")
        await pg.screenshot(path="/tmp/shots/P-project-docs.png")
        await pg.locator(".main .btn", has_text="New document").click(); await pg.wait_for_timeout(300)
        check(await pg.input_value('#modal [name="project_id"]') == "p2", "New document starts on this project")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        await pg.locator(".main .btn", has_text="New transmittal").first.click(); await pg.wait_for_timeout(300)
        check(await pg.input_value('#modal [name="project_id"]') == "p2", "New transmittal starts on this project")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        await login(pg, "s30", "docs"); await pg.wait_for_timeout(400)
        pids = await pg.evaluate(f"new Set({DB}.documents.filter(x => x.status !== 'Superseded').map(x => x.project_id)).size")
        n = await pg.locator(".main table.list tbody tr").count()
        check(n > len(rows), f"Documents module still shows all projects ({n} rows, {pids} projects)")
        check(not errs, f"no errors {errs}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)
asyncio.run(main())
