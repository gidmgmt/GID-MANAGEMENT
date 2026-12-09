"""v65: inside a project, Design reports shows only that project's designers and that project's part of each report;
the Daily report module still shows the whole design team."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b, viewport={"width": 1280, "height": 900}); pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "projects/p1"); await pg.wait_for_timeout(400)
        await pg.locator(".ptabs button", has_text="Daily reports").first.click(); await pg.wait_for_timeout(400)
        await pg.locator(".main .tabs .tab", has_text="Design reports").click(); await pg.wait_for_timeout(500)
        names = await pg.evaluate("[...document.querySelectorAll('.today-card .pill b')].map(b => b.textContent.replace('✓ ', ''))")
        exp = await pg.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')), des = new Set(d.staff.filter(s => /DESIGN|ENG/.test(s.groups || '')).map(s => s.id)), all = des.size;
          return all; })()""")
        check(0 < len(names) < exp, f"only this project's designers ({len(names)} of {exp}): {names}")
        rows = await pg.evaluate("[...document.querySelectorAll('table.list tbody tr')].map(r => r.textContent)")
        ok = await pg.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6'));
          return d.daily_reports.filter(r => r.kind === 'Design' && (r.entries || []).some(x => x.project_id === 'p1')).length; })()""")
        check(len(rows) == ok, f"list = reports with this project only ({len(rows)} = {ok})")
        other = await pg.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6'));
          const e = d.daily_reports.filter(r => r.kind === 'Design').flatMap(r => r.entries || []).find(x => x.project_id && x.project_id !== 'p1'); return e ? e.label : ''; })()""")
        check(not other or all(other not in r for r in rows), "other projects' work is not shown")
        await login(pg, "s01", "daily"); await pg.locator(".main .tabs .tab", has_text="Design reports").click(); await pg.wait_for_timeout(500)
        whole = await pg.locator(".today-card .pill").count()
        check(whole > len(names), f"Daily report module keeps the whole design team ({whole})")
        check(not errs, f"no page errors {errs[:2]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)
asyncio.run(main())
