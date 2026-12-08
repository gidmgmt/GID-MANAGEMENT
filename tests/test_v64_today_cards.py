"""v64: a person added twice to a project team shows once in 'Site reports today'; the Head of Design is in the designers' panel."""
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
        await login(pg, "s01", "daily"); await pg.wait_for_timeout(500)
        before = await pg.locator(".today-card .pill").count()
        await pg.evaluate("""() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); const m = d.project_members.find((x) => { const s = d.staff.find((y) => y.id === x.staff_id); return s && /SITE/.test(s.groups || ''); });
          d.project_members.push(Object.assign({}, m, { id: 'dup-1' })); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }""")
        await login(pg, "s01", "daily"); await pg.wait_for_timeout(500)
        after = await pg.locator(".today-card .pill").count()
        names = await pg.evaluate("[...document.querySelectorAll('.today-card .pill')].map(p => p.textContent)")
        check(after == before and len(names) == len(set(names)), f"no person shown twice ({before} → {after})")
        await pg.locator(".main .tabs .tab", has_text="Design reports").click(); await pg.wait_for_timeout(500)
        head = await pg.evaluate("JSON.parse(localStorage.getItem('gid-demo-v6')).staff.find(s => s.id === 's18').name")
        check(await pg.locator(".today-card .pill", has_text=head).count() == 1, f"Head of Design ({head}) is in the designers' panel")
        check(not errs, f"no page errors {errs[:2]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)
asyncio.run(main())
