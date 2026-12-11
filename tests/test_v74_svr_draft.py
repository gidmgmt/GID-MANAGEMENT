"""v74: a half-filled site visit report is kept as a draft on the device; a tap outside a window with typing does not close it."""
import asyncio, sys, os, base64
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)
PNG = "/tmp/v74-photo.png"
open(PNG, "wb").write(base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGNgYGD4z8DAwMDAAAAOAAFxZDPCAAAAAElFTkSuQmCC"))

async def outside(pg):  # tap the dark area beside the window
    await pg.mouse.click(8, 300); await pg.wait_for_timeout(400)

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, viewport={"width": 1280, "height": 900})
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s03", "svr"); await pg.wait_for_timeout(500)
        check(await pg.locator(".svr-drafts").count() == 0, "no draft card at the start")
        await pg.locator(".btn", has_text="New site visit").first.click(); await pg.wait_for_timeout(600)
        check(await pg.locator("#modal .svr-dhint").count() == 1, "new form says typing is kept as a draft")
        # untouched form still closes on an outside tap, and leaves no draft
        await outside(pg)
        check(await pg.locator("#modal").count() == 0 and await pg.locator(".svr-drafts").count() == 0, "untouched form: outside tap closes, no draft")
        await pg.locator(".btn", has_text="New site visit").first.click(); await pg.wait_for_timeout(600)
        await pg.fill('#modal [data-k="client"]', "Ms. Dara Café"); await pg.fill('#modal [data-k="address"]', "St. 51, Daun Penh")
        await pg.fill('#modal [data-k="requirements"]', "Coffee shop fit-out, 2 floors")
        await pg.locator('#modal input[name="cons"][value="truck"]').check()
        await pg.fill("#modal #site_loc", "11.556400, 104.928200")
        await pg.wait_for_timeout(700)
        await outside(pg)
        check(await pg.locator("#modal").count() == 1, "typed form: outside tap does NOT close")
        check(await pg.locator(".toast", has_text="Not closed").count() >= 1, "it says why it stayed open")
        await pg.locator("#modal .x").click(); await pg.wait_for_timeout(500)
        check(await pg.locator("#modal").count() == 0, "× closes it")
        check(await pg.locator(".toast", has_text="Kept as a draft").count() >= 1, "closing says it was kept as a draft")
        card = pg.locator(".svr-drafts")
        check(await card.count() == 1 and "Ms. Dara Café" in await card.inner_text(), "draft card on Site visits shows the client")
        # reload: still there
        await pg.reload(); await pg.wait_for_timeout(1200)
        check(await pg.locator(".svr-drafts", has_text="Ms. Dara Café").count() == 1, "draft survives a page reload")
        await pg.locator(".svr-drafts .btn", has_text="Continue").click(); await pg.wait_for_timeout(700)
        check(await pg.locator("#modal .svr-dnote").count() == 1, "draft note shown")
        vals = await pg.evaluate("""() => [document.querySelector('#modal [data-k=client]').value, document.querySelector('#modal [data-k=requirements]').value, document.querySelector('#modal #site_loc').value, document.querySelector('#modal input[name=cons][value=truck]').checked]""")
        check(vals == ["Ms. Dara Café", "Coffee shop fit-out, 2 floors", "11.556400, 104.928200", True], f"everything typed came back {vals}")
        # Cancel keeps it too; Start new gives a clean form
        await pg.locator("#modal .btn", has_text="Cancel").click(); await pg.wait_for_timeout(500)
        check(await pg.locator(".svr-drafts", has_text="Ms. Dara Café").count() == 1, "Cancel keeps the draft")
        await pg.locator(".svr-drafts .btn", has_text="Continue").click(); await pg.wait_for_timeout(700)
        await pg.click("#sv-fresh"); await pg.wait_for_timeout(700)
        check(await pg.locator("#modal [data-k=client]").input_value() == "" and await pg.locator("#modal .svr-dnote").count() == 0, "Start new: clean form, draft gone")
        await pg.locator("#modal .x").click(); await pg.wait_for_timeout(500)
        check(await pg.locator(".svr-drafts").count() == 0, "no card after Start new + close without typing")
        # fill, close, continue, finish and save: the draft is cleared
        await pg.locator(".btn", has_text="New site visit").first.click(); await pg.wait_for_timeout(600)
        await pg.fill('#modal [data-k="client"]', "Mr. Sok Villa"); await pg.fill('#modal [data-k="contact_phone"]', "012 111 222"); await pg.fill('#modal [data-k="address"]', "Borey Peng Huoth")
        await pg.fill('#modal [data-k="requirements"]', "New villa, 3 floors"); await pg.fill("#modal #site_loc", "11.5500, 104.9200")
        await pg.locator('#modal input[name="scope"]').first.check()
        await pg.locator("#sv-ph").set_input_files(PNG); await pg.wait_for_timeout(2500)
        await pg.locator("#modal .x").click(); await pg.wait_for_timeout(500)
        await pg.locator(".svr-drafts .btn", has_text="Continue").click(); await pg.wait_for_timeout(700)
        check(await pg.locator("#modal #sv-photos img").count() == 1, "the photo came back with the draft")
        await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(1500)
        saved = await pg.evaluate("JSON.parse(localStorage.getItem('gid-demo-v6')).site_visits.some(v => v.client === 'Mr. Sok Villa')")
        check(saved, "report saved")
        check(await pg.locator(".svr-drafts").count() == 0, "draft cleared after saving")
        # edit an existing report: unsaved changes kept for that report
        await pg.locator("table.list tbody tr", has_text="Mr. Sok Villa").first.click(); await pg.wait_for_timeout(600)
        await pg.locator("#modal .btn", has_text="Edit").first.click(); await pg.wait_for_timeout(600)
        await pg.fill('#modal [data-k="timeline"]', "Start March"); await pg.wait_for_timeout(600)
        await pg.locator("#modal .x").click(); await pg.wait_for_timeout(600)
        check(await pg.locator(".svr-drafts", has_text="unsaved changes").count() == 1, "edit: unsaved changes card")
        await pg.locator(".svr-drafts .btn", has_text="Continue").click(); await pg.wait_for_timeout(700)
        check(await pg.locator('#modal [data-k="timeline"]').input_value() == "Start March", "edit draft restored")
        await pg.click("#sv-fresh"); await pg.wait_for_timeout(700)
        check(await pg.locator('#modal [data-k="timeline"]').input_value() == "", "Discard changes restores the saved report")
        await pg.locator("#modal .x").click(); await pg.wait_for_timeout(400)
        # drafts are per person: another staff member does not see it
        await pg.locator(".btn", has_text="New site visit").first.click(); await pg.wait_for_timeout(600)
        await pg.fill('#modal [data-k="client"]', "Private draft"); await pg.wait_for_timeout(700); await pg.locator("#modal .x").click(); await pg.wait_for_timeout(400)
        await login(pg, "s31", "svr"); await pg.wait_for_timeout(500)
        check(await pg.locator(".svr-drafts").count() == 0, "another person does not see my draft")
        # any other form: typing + outside tap keeps the window
        await login(pg, "s03", "requests"); await pg.wait_for_timeout(500)
        await pg.locator(".btn", has_text="New request").first.click(); await pg.wait_for_timeout(600)
        if await pg.locator("#modal textarea, #modal input[type=text]").count():
            await pg.locator("#modal textarea, #modal input[type=text]").first.fill("half typed"); await outside(pg)
            check(await pg.locator("#modal").count() == 1, "other forms: outside tap keeps a typed window")
        # phone + Khmer
        await pg.set_viewport_size({"width": 390, "height": 844}); await login(pg, "s03", "svr"); await pg.wait_for_timeout(600)
        check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), "phone: draft card fits")
        await pg.screenshot(path="/tmp/v74-phone.png")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
