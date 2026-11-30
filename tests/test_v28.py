"""v28: New tasks panel (several tasks at once) and the landscape project org chart (only the teams the project has).
Local mode only. Run from the repo root:  python3 tests/test_v28.py   (exit code 1 if anything fails)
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


async def open_new_tasks(pg):
    await pg.locator(".main .tabs .tab", has_text="Tasks").first.click()
    await pg.wait_for_timeout(300)
    await pg.locator(".main .btn", has_text="New task").first.click()
    await pg.wait_for_selector("#modal .mt-row")


async def tasks_flow(b, phone):
    tag = "phone" if phone else "desktop"
    ctx = await new_context(b, phone=phone)
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await login(pg, "s03", "projects")
    before = await pg.evaluate(f"{DB}.tasks.length")
    await open_new_tasks(pg)
    await pg.select_option('#modal select[name="project_id"]', "p1")
    who = await pg.evaluate("[...document.querySelectorAll('#modal .mt-row .mt-who option')].map(o => o.value).filter(Boolean)")
    ok(f"{tag}: Assign to lists only the p1 team", "s11" in who and "s14" not in who)
    # row 1: typed (custom) task
    await pg.fill("#modal .mt-row .mt-title", "Fix door frame at room 204")
    await pg.select_option("#modal .mt-row .mt-who", "s11")
    await pg.select_option("#modal .mt-row .mt-pri", "High")
    # two more from the pick list
    await pg.click("#mt-pick")
    await pg.fill("#modal .mt-q", "paint")
    vis = await pg.evaluate("[...document.querySelectorAll('#modal .mt-plist label')].filter(l => !l.hidden).length")
    ok(f"{tag}: pick list search filters", 1 <= vis <= 3)
    await pg.fill("#modal .mt-q", "")
    await pg.locator("#modal .mt-plist label", has_text="Painting").locator("input").check()
    await pg.locator("#modal .mt-plist label", has_text="Ceiling works").locator("input").check()
    await pg.click("#mt-addp")
    n = await pg.locator("#modal .mt-row").count()
    ok(f"{tag}: ticked tasks become rows", n == 3)
    if OUT:
        await pg.screenshot(path=os.path.join(OUT, f"new-tasks-{tag}.png"))
    # save with a missing person: refused
    await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(400)
    ok(f"{tag}: missing person is refused", await pg.evaluate(f"{DB}.tasks.length") == before)
    rows = pg.locator("#modal .mt-row")
    await rows.nth(1).locator(".mt-who").select_option("s12")
    await rows.nth(2).locator(".mt-who").select_option("s20")
    await rows.nth(2).locator(".mt-due").fill("2026-12-20")
    await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(900)
    new = await pg.evaluate(f"{DB}.tasks.slice({before})")
    ok(f"{tag}: 3 tasks saved", len(new) == 3)
    got = {(t["title"], t["assignee_id"], t["priority"], t["status"], t["project_id"], t["created_by"]) for t in new}
    ok(f"{tag}: each task has its own person and priority", got == {
        ("Fix door frame at room 204", "s11", "High", "To do", "p1", "s03"),
        ("Ceiling works", "s12", "Normal", "To do", "p1", "s03"),
        ("Painting", "s20", "Normal", "To do", "p1", "s03")})
    ok(f"{tag}: due date kept", any(t["due_date"] == "2026-12-20" for t in new))
    for sid, title in (("s11", "Fix door frame"), ("s12", "Ceiling works"), ("s20", "Painting")):
        hit = await pg.evaluate(f"{DB}.notifications.some(n => n.to_id === '{sid}' && /New task for you/.test(n.title) && n.title.includes('{title}'))")
        ok(f"{tag}: {sid} gets the alert for '{title}'", hit)
    ok(f"{tag}: no page errors", not errs)
    await ctx.close()


async def org_flow(b, phone):
    tag = "phone" if phone else "desktop"
    ctx = await new_context(b, phone=phone)
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await login(pg, "s01", "projects/p4")
    if not await pg.locator(".btn", has_text="Full view and PDF").count():
        await pg.locator(".main").get_by_text("Team", exact=True).first.click(); await pg.wait_for_timeout(300)
    await pg.locator(".btn", has_text="Full view and PDF").first.click(); await pg.wait_for_selector("#modal .oc-land")
    labels = await pg.evaluate("[...document.querySelectorAll('#modal .oc-d > .oc-l')].map(e => e.textContent)")
    ok(f"{tag}: p4 chart shows only its teams ({labels})", "Quantity Surveyor" not in labels and len(labels) >= 1)
    ok(f"{tag}: no 'not assigned' boxes", not await pg.locator("#modal .oc-none").count())
    tops = await pg.evaluate("[...document.querySelectorAll('#modal .oc-d')].map(e => Math.round(e.offsetTop))")
    ok(f"{tag}: teams side by side (landscape) {tops}", len(set(tops)) == 1)
    if OUT:
        await pg.screenshot(path=os.path.join(OUT, f"org-p4-{tag}.png"))
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    # p1 has more teams: still one row
    await login(pg, "s01", "projects/p1")
    if not await pg.locator(".btn", has_text="Full view and PDF").count():
        await pg.locator(".main").get_by_text("Team", exact=True).first.click(); await pg.wait_for_timeout(300)
    await pg.locator(".btn", has_text="Full view and PDF").first.click(); await pg.wait_for_selector("#modal .oc-land")
    tops = await pg.evaluate("[...document.querySelectorAll('#modal .oc-d')].map(e => Math.round(e.offsetTop))")
    ok(f"{tag}: p1 teams in one row ({len(tops)} teams)", len(tops) >= 2 and len(set(tops)) == 1)
    if OUT:
        await pg.screenshot(path=os.path.join(OUT, f"org-p1-{tag}.png"))
    ok(f"{tag}: org chart no page errors", not errs)
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for phone in (False, True):
            await tasks_flow(b, phone)
            await org_flow(b, phone)
        await b.close()
    print("\n%d failed" % len(fails) if fails else "\nALL PASS")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    asyncio.run(main())
