"""v74: drafts in every form window: site daily report, design daily work, ordinary forms (formModal); typed windows stay open on an outside tap or the phone Back button."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)

async def outside(pg):
    await pg.mouse.click(6, 300); await pg.wait_for_timeout(400)

async def open_defect(pg):
    for lab in ["Report a defect", "Report defect", "New defect"]:
        if await pg.locator(".btn", has_text=lab).count(): await pg.locator(".btn", has_text=lab).first.click(); await pg.wait_for_timeout(600); return True
    return False

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, viewport={"width": 1280, "height": 900})
        await ctx.grant_permissions(["geolocation"]); await ctx.set_geolocation({"latitude": 11.5564, "longitude": 104.9282})
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        # ---- site daily report (site engineer); v91: opened from the "Today's reports" card button (the quick button is gone when the card shows)
        await login(pg, "s07", "mywork"); await pg.wait_for_timeout(600)
        await pg.locator(".trc .btn").first.click(); await pg.wait_for_timeout(900)
        ta = pg.locator("#modal .modal-body textarea").first
        await ta.fill("Column formwork level 2"); await pg.locator('#modal [data-f="manpower"]').fill("12"); await pg.wait_for_timeout(700)
        await outside(pg)
        check(await pg.locator("#modal").count() == 1, "site report: outside tap keeps the typed window")
        await pg.go_back(); await pg.wait_for_timeout(500)
        check(await pg.locator("#modal").count() == 1, "site report: phone Back keeps the typed window")
        await pg.locator("#modal .modal-head .x").click(); await pg.wait_for_timeout(500)
        check(await pg.locator("#modal").count() == 0, "× closes it")
        await pg.locator(".trc .btn").first.click(); await pg.wait_for_timeout(900)
        check(await pg.locator("#modal .draft-note").count() == 1, "site report: draft note")
        check(await pg.locator("#modal .modal-body textarea").first.input_value() == "Column formwork level 2" and await pg.locator('#modal [data-f="manpower"]').input_value() == "12", "site report: typing came back")
        await pg.locator("#modal .draft-fresh").click(); await pg.wait_for_timeout(900)
        check(await pg.locator("#modal .modal-body textarea").first.input_value() == "" and await pg.locator("#modal .draft-note").count() == 0, "site report: Start new gives a clean form")
        await pg.locator("#modal .modal-head .x").click(); await pg.wait_for_timeout(400)
        # ---- design daily work (designer)
        await login(pg, "s19", "mywork"); await pg.wait_for_timeout(600)
        await pg.locator(".btn", has_text="My daily work").first.click(); await pg.wait_for_timeout(900)
        await pg.locator("#modal .ddi-t").first.fill("Ground floor plan, kitchen"); await pg.locator("#modal [data-stage]").first.click()
        await pg.locator("#modal .ddi-pv").first.fill("40"); await pg.locator("#modal .ddp-add").first.click(); await pg.wait_for_timeout(200)
        await pg.locator("#modal .ddp-items").first.locator(".ddi-t").last.fill("Toilet details"); await pg.fill("#dd-plan", "Section A-A")
        await pg.wait_for_timeout(700); await outside(pg)
        check(await pg.locator("#modal").count() == 1, "design report: outside tap keeps the typed window")
        rows_before = await pg.locator("#modal .ddi").count()
        await pg.locator("#modal .modal-head .x").click(); await pg.wait_for_timeout(500)
        await pg.locator(".btn", has_text="My daily work").first.click(); await pg.wait_for_timeout(900)
        got = await pg.evaluate("""() => ({ t: [...document.querySelectorAll('#modal .ddi-t')].map(x => x.value), pv: document.querySelector('#modal .ddi-pv').value, plan: document.querySelector('#dd-plan').value,
          stage: document.querySelectorAll('#modal [data-stage].on').length, rows: document.querySelectorAll('#modal .ddi').length })""")
        check(got["t"][0] == "Ground floor plan, kitchen" and "Toilet details" in got["t"] and got["pv"] == "40" and got["plan"] == "Section A-A", f"design report: items, %, plan came back {got}")
        check(got["stage"] == 1 and got["rows"] == rows_before, "design report: stage and added rows came back")
        check(await pg.locator("#modal .draft-note").count() == 1, "design report: draft note")
        await pg.locator("#modal .draft-fresh").click(); await pg.wait_for_timeout(800)
        check(await pg.locator("#modal .ddi-t").first.input_value() != "Ground floor plan, kitchen" and await pg.locator("#modal .draft-note").count() == 0, "design report: Start new")
        await pg.locator("#modal .modal-head .x").click(); await pg.wait_for_timeout(400)
        # ---- ordinary form window (formModal): Report a defect
        await login(pg, "s29", "qaqc"); await pg.wait_for_timeout(600)
        opened = False
        for lab in ["Report a defect", "Report defect", "New defect"]:
            if await pg.locator(".btn", has_text=lab).count(): await pg.locator(".btn", has_text=lab).first.click(); opened = True; break
        await pg.wait_for_timeout(700)
        check(opened and await pg.locator("#modal #mform").count() == 1, "defect form opened")
        first = pg.locator("#modal #mform textarea, #modal #mform input[type=text], #modal #mform input:not([type])").first
        await first.fill("Crack at beam B3"); await pg.wait_for_timeout(700)
        await outside(pg)
        check(await pg.locator("#modal").count() == 1, "form: outside tap keeps the typed window")
        await pg.locator("#modal .btn", has_text="Cancel").click(); await pg.wait_for_timeout(500)
        check(await pg.locator(".toast", has_text="Kept as a draft").count() >= 1, "form: Cancel says kept as a draft")
        for lab in ["Report a defect", "Report defect", "New defect"]:
            if await pg.locator(".btn", has_text=lab).count(): await pg.locator(".btn", has_text=lab).first.click(); break
        await pg.wait_for_timeout(700)
        check(await first.input_value() == "Crack at beam B3" and await pg.locator("#modal .draft-note").count() == 1, "form: typing came back with a note")
        await pg.locator("#modal .draft-fresh").click(); await pg.wait_for_timeout(300)
        check(await first.input_value() == "" and await pg.locator("#modal .draft-note").count() == 0, "form: Start new clears it")
        await pg.locator("#modal .modal-head .x").click(); await pg.wait_for_timeout(300)
        await open_defect(pg)
        check(await pg.locator("#modal .draft-note").count() == 0, "no draft after Start new and closing untouched")
        await pg.locator("#modal .modal-head .x").click(); await pg.wait_for_timeout(300)
        # untouched windows still close on an outside tap
        await open_defect(pg); await outside(pg)
        check(await pg.locator("#modal").count() == 0, "untouched window: outside tap closes")
        # demo drafts never show for the same id in another mode (key holds the mode)
        keys = await pg.evaluate("Object.keys(localStorage).filter(k => k.startsWith('gid-fd-') || k.startsWith('gid-svrd-'))")
        check(all(k.startswith("gid-fd-local-") or k.startswith("gid-svrd-local-") for k in keys), f"draft keys carry the mode {keys}")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
