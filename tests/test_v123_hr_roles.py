"""v123 Special roles: HR can set them on staff, but not MD, SYSADMIN or BACKUPADMIN; the MD can set all of them.
Run from the repo root:  python3 tests/test_v123_hr_roles.py   (exit code 1 if anything fails)"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

fails = []
TAGS = "(id) => JSON.parse(localStorage.getItem('gid-demo-v6')).staff.find(s => s.id === id).tags || ''"


def check(ok, name):
    print(("PASS " if ok else "FAIL ") + name)
    if not ok: fails.append(name)


async def edit(pg, name):  # People → open the person → Edit
    await pg.evaluate("document.querySelectorAll('.toast').forEach(t => t.remove())")
    await pg.locator("main [data-act]", has_text=name).first.click(); await pg.wait_for_timeout(400)
    await pg.locator("#badges .bdg-actions .btn", has_text="Edit").click(); await pg.wait_for_selector("#mform input[name=tags]")


async def save(pg, tags):
    await pg.fill("#mform input[name=tags]", tags); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(700)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for sid, admin in (("s35", False), ("s01", True)):
            ctx = await new_context(b); pg = await ctx.new_page(); await login(pg, sid, "people")
            name = await pg.evaluate("JSON.parse(localStorage.getItem('gid-demo-v6')).staff.find(s => s.id === 's14').name")
            await edit(pg, name)
            check("special roles" in (await pg.inner_text("#mform")).lower(), sid + " sees the Special roles box")
            await save(pg, "QAQC"); check(await pg.evaluate(TAGS, "s14") == "QAQC", sid + " gives an ordinary role")
            await pg.evaluate("location.reload()"); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(400)
            await edit(pg, name); await save(pg, "QAQC, sysadmin"); got = await pg.evaluate(TAGS, "s14")
            if admin: check("sysadmin" in got, "the MD gives a system role")
            else:
                check(got == "QAQC", "HR cannot give a system role")
                check("Only the MD or the System Admin can give or remove" in await pg.inner_text("body"), "HR is told why")
                check(await pg.locator("#mform").count() == 1, "the form stays open with what HR typed")
            await ctx.close()
        await b.close()
    print("\n" + (str(len(fails)) + " failing" if fails else "all passed")); sys.exit(1 if fails else 0)

asyncio.run(main())
