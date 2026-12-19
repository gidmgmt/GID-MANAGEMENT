"""Bug (found by QA, v91 run): saving "Edit announcement" closes the window twice (annEdit's own closeAllModals in a
setTimeout + formModal's closeModal), so syncHistory() runs history.back() twice and the person lands on the page
before Settings (often Dashboard). It is a race, so this test saves the edit several times and checks the page stays.
Run from the repo root:  python3 tests/test_ann_edit_back.py   (exit code 1 if anything fails)"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

ROUNDS = int(os.environ.get("GID_ROUNDS", "6"))
passes, fails = 0, []


def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)


async def run(b, phone):
    tag = "phone" if phone else "desktop"
    ctx = await new_context(b, phone=phone, **({"has_touch": True, "is_mobile": True} if phone else {}))
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    await login(pg, "s01", "admin/ann")
    await pg.locator(".card.ann .btn.primary", has_text="New announcement").click(); await pg.wait_for_selector("#mform")
    await pg.fill("#mform input[name=title]", "Back test 0"); await pg.fill("#mform textarea[name=message]", "x")
    await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(900)
    for who in ("s35", "s01"):  # HR (short Settings page) and the MD (Settings tabs)
        route = "admin" if who == "s35" else "admin/ann"
        await login(pg, who, route)
        bad = []
        for k in range(ROUNDS):
            row = pg.locator(".card.ann tr", has_text="Back test")
            if not await row.count(): bad.append(f"round {k}: list gone, page {await pg.evaluate('location.hash')!r}"); break
            await row.first.locator("button", has_text="Edit").click(); await pg.wait_for_selector("#mform")
            await pg.fill("#mform input[name=title]", f"Back test {who}-{k + 1}")
            await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(700)
            h = await pg.evaluate("location.hash")
            if h != "#" + route: bad.append(f"round {k + 1}: page {h!r}")
        check(not bad, f"{tag} {who}: after Save changes the page stays on #{route} ({ROUNDS} rounds) {bad[:3]}")
    check(not errs, f"{tag}: no page errors {errs[:3]}")
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await run(b, False); await run(b, True)
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
