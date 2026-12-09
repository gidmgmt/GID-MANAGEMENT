"""v67: New document: Type and Discipline can be typed ("Other (type your own)"), then offered in the list next time."""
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
        await login(pg, "s30", "docs"); await pg.locator(".main .btn", has_text="New document").click(); await pg.wait_for_timeout(400)
        check(await pg.locator('#modal [name="doc_type_other"]').is_hidden(), "own-type box hidden until 'Other' is chosen")
        await pg.select_option('#modal [name="project_id"]', "p1"); await pg.fill('#modal [name="doc_no"]', "LS-001"); await pg.fill('#modal [name="title"]', "Garden plan")
        await pg.select_option('#modal [name="doc_type"]', "__other"); await pg.fill('#modal [name="doc_type_other"]', "Planting schedule")
        await pg.select_option('#modal [name="discipline"]', "__other"); await pg.fill('#modal [name="discipline_other"]', "Landscape design")
        check(await pg.locator('#modal [name="doc_type_other"]').is_visible(), "own-type box shows for 'Other'")
        await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(700)
        d = await pg.evaluate(f"{DB}.documents.find(x => x.doc_no === 'LS-001')")
        check(d and d["doc_type"] == "Planting schedule" and d["discipline"] == "Landscape design" and "doc_type_other" not in d, f"typed type and discipline saved {d and (d['doc_type'], d['discipline'])}")
        await pg.locator(".main .btn", has_text="New document").click(); await pg.wait_for_timeout(400)
        opts = await pg.evaluate("[...document.querySelectorAll('#modal [name=doc_type] option')].map(o => o.textContent)")
        dis = await pg.evaluate("[...document.querySelectorAll('#modal [name=discipline] option')].map(o => o.textContent)")
        check("Planting schedule" in opts and "Landscape design" in dis and opts[-1].startswith("Other"), "typed ones are in the list next time")
        await pg.select_option('#modal [name="project_id"]', "p1"); await pg.fill('#modal [name="doc_no"]', "LS-002"); await pg.fill('#modal [name="title"]', "x")
        await pg.select_option('#modal [name="doc_type"]', "__other"); await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(500)
        check(await pg.evaluate(f"!{DB}.documents.some(x => x.doc_no === 'LS-002')"), "'Other' with nothing typed is not saved")
        check(not errs, f"no page errors {errs[:2]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)
asyncio.run(main())
