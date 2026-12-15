"""v83: site assessment floors & scopes: Preset, or Preset + custom (add / rename / remove / move floors and scopes)."""
import asyncio, sys, os, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from harness import new_context, login
from playwright.async_api import async_playwright
OUT = tempfile.mkdtemp()
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)
PATHS = {"Excel": ["Excel sheet"], "PDF English": ["PDF report", "English"], "PDF ខ្មែរ": ["PDF report", "ខ្មែរ"], "Presentation (PDF)": ["Slides", "Presentation (PDF)"], "PowerPoint": ["Slides", "PowerPoint"]}
async def sa_dl(pg, label):
    await pg.locator("#sa-dl").click(); await pg.wait_for_timeout(250)
    for t in PATHS[label]:
        await pg.locator(".sa-tile", has_text=t).first.click(); await pg.wait_for_timeout(250)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        ctx = await new_context(b, viewport={"width": 390, "height": 860}, accept_downloads=True); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        downs = []; pg.on("download", lambda d: downs.append(d))
        await login(pg, "s03", "svr"); await pg.wait_for_timeout(300)
        await pg.locator(".main .tabs .tab", has_text="Site assessments").click(); await pg.wait_for_timeout(300)
        await pg.locator(".main .btn", has_text="New assessment").click(); await pg.wait_for_timeout(400)
        await pg.fill('#saform input[data-k="project_name"]', "Tower test"); await pg.select_option('#saform select[data-k="project_type"]', "House"); await pg.fill('#saform input[data-k="house_no"]', "T1")
        await pg.locator("#sa-next").click(); await pg.wait_for_timeout(600)
        check(await pg.locator('[data-su="preset"]').is_checked(), "new assessment starts on Preset")
        await pg.locator('[data-su="custom"]').check(); await pg.wait_for_timeout(200)
        await pg.locator('.sa-stp[data-go="3"]').click(); await pg.wait_for_timeout(150)
        await pg.locator('[data-su="add-up"]').click(); await pg.locator('[data-su="add-b"]').click(); await pg.wait_for_timeout(200)
        codes = await pg.eval_on_selector_all("#sa-floors .sa-lv .sa-code", "e => e.map(x => x.textContent)")
        check(codes[:7] == ["B1", "GF", "1F", "2F", "3F", "RF", "LS"], f"Basement and Third floor added in order ({codes[:7]})")
        # remove Second floor (nothing filled, removed straight away)
        i2 = codes.index("2F"); await pg.locator(f'[data-su="lvdel"][data-i="{i2}"]').click(); await pg.wait_for_timeout(200)
        codes = await pg.eval_on_selector_all("#sa-floors .sa-lv .sa-code", "e => e.map(x => x.textContent)")
        check("2F" not in codes, "Second floor removed")
        await pg.fill('[data-su="lvname"][data-i="2"]', "Level 1"); await pg.wait_for_timeout(100)
        await pg.locator("#sa-back").click(); await pg.wait_for_timeout(150)
        await pg.fill("#sa-newsc", "Fire protection"); await pg.locator('[data-su="add-sc"]').click(); await pg.wait_for_timeout(200)
        tabs = await pg.eval_on_selector_all(".sa-tab b", "e => e.map(x => x.textContent)")
        check("Fire protection" in tabs, "new scope has its own tab")
        # remove ELV scope
        sc = await pg.eval_on_selector_all('[data-su="scname"]', "e => e.map(x => x.value)")
        await pg.locator(f'[data-su="scdel"][data-i="{sc.index("ELV")}"]').click(); await pg.wait_for_timeout(200)
        tabs = await pg.eval_on_selector_all(".sa-tab b", "e => e.map(x => x.textContent)")
        check("ELV" not in tabs, "ELV scope removed")
        await pg.locator('.sa-stp[data-go="4"]').click(); await pg.wait_for_timeout(150)
        # Structure has 3F-xx and B1-xx items, no 2F
        await pg.locator(".sa-tab", has_text="Structure").click(); await pg.wait_for_timeout(200)
        refs = await pg.eval_on_selector_all(".sa-ih .sa-ref", "e => e.map(x => x.textContent)")
        check("3F-01" in refs and "B1-01" in refs and not any(r.startswith("2F") for r in refs), "Structure items follow the floors (3F-01, B1-01, no 2F)")
        await pg.locator(".sa-ih", has_text="3F-03").click(); await pg.locator('.sa-seg button[data-f="st"][data-v="Done"]').click()
        await pg.locator(".sa-tab", has_text="Fire protection").click(); await pg.wait_for_timeout(200)
        await pg.select_option("#sa-newlv", "3F"); await pg.fill("#sa-newel", "Sprinkler heads and pipes"); await pg.locator("#sa-addx").click(); await pg.wait_for_timeout(200)
        await pg.locator('.sa-seg button[data-f="st"][data-v="Partial"]').click(); await pg.fill(".sa-pct", "30"); await pg.wait_for_timeout(200)
        # a floor with a filled item asks before it is removed
        await pg.locator('.sa-stp[data-go="3"]').click(); await pg.wait_for_timeout(150)
        codes = await pg.eval_on_selector_all("#sa-floors .sa-lv .sa-code", "e => e.map(x => x.textContent)")
        await pg.locator(f'[data-su="lvdel"][data-i="{codes.index("3F")}"]').click(); await pg.wait_for_timeout(200)
        codes2 = await pg.eval_on_selector_all("#sa-floors .sa-lv .sa-code", "e => e.map(x => x.textContent)")
        check("3F" in codes2, "a floor with filled items is not removed on the first tap")
        await pg.screenshot(path=os.path.join(OUT, "setup.png"))
        await pg.locator('.sa-stp[data-go="5"]').click(); await pg.wait_for_timeout(150)
        check((await pg.locator("#sa-next").inner_text()).strip().startswith("Finish"), "last step shows Finish")
        await pg.locator("#sa-next").click(); await pg.wait_for_timeout(1200)
        r = (await pg.evaluate(f"{DB}.site_assessments"))[-1]
        check([l["code"] for l in r["levels"]] == ["B1", "GF", "1F", "3F", "RF", "LS"] and r["levels"][2]["name"] == "Level 1", "floors saved (renamed Level 1)")
        check([c["name"] for c in r["scopes"]] == ["Structure", "Architecture", "MEP", "Landscape", "Fire protection"], "scopes saved")
        check("3F-03" in r["items"] and any(k.startswith("3F-FI") for k in r["items"]), "items on the new floor and new scope saved")
        body = await pg.locator("#modal").inner_text()
        check("Fire protection" in body and "1 / " in body, "view shows the new scope")
        async def dl(label):
            n0 = len(downs); await sa_dl(pg, label)
            for _ in range(240):
                await pg.wait_for_timeout(500)
                if len(downs) > n0: break
                bt = pg.locator("#modal .btn", has_text="Download")
                if await bt.count() and not await pg.locator("#modal .btn", has_text="⬇ Download").count(): await bt.first.click(); await pg.wait_for_timeout(800)
            d = downs[-1]; f = os.path.join(OUT, d.suggested_filename); await d.save_as(f)
            for _ in range(3):
                if await pg.locator("#modal .btn", has_text="⬇ Download").count(): break
                if await pg.locator("#modal .mback").count(): await pg.locator("#modal .mback").click()
                elif await pg.locator("#modal .btn", has_text="Close").count(): await pg.locator("#modal .btn", has_text="Close").click()
                await pg.wait_for_timeout(400)
            return f
        import openpyxl
        f = await dl("Excel"); wb = openpyxl.load_workbook(f)
        check(wb.sheetnames == ["Structure", "Architecture", "MEP", "Landscape", "Fire protection", "Sign-off"], f"custom Excel: one sheet per scope ({wb.sheetnames})")
        ws = wb["Fire protection"]; check(any(str(ws.cell(rr, 1).value or "").startswith("3F-FI") and ws.cell(rr, 5).value == "Partial" for rr in range(1, 12)), "custom Excel: own item filled")
        f = await dl("PDF English"); data = open(f, "rb").read()
        check(data[:5] == b"%PDF-" and len(data) > 20000, "PDF made")
        import subprocess
        txt = subprocess.run(["pdftotext", f, "-"], capture_output=True, text=True).stdout
        check("Fire protection" in txt and "Level 1" in txt and "3F-03" in txt and "Second floor" not in txt, "PDF follows the floors and scopes")
        # Custom (start blank): no items, then search and pick from the preset list
        c2 = await new_context(b, viewport={"width": 390, "height": 844}); p2 = await c2.new_page(); p2.on("pageerror", lambda e: errs.append(str(e)[:300]))
        await login(p2, "s03", "svr"); await p2.wait_for_timeout(300)
        await p2.locator(".main .tabs .tab", has_text="Site assessments").click(); await p2.locator(".main .btn", has_text="New assessment").click(); await p2.wait_for_timeout(400)
        h = await p2.evaluate("document.querySelector('#modal .modal').getBoundingClientRect().height")
        check(h >= 840, f"the window fills the phone screen ({h:.0f} px)")
        await p2.fill('#saform input[data-k="project_name"]', "Blank test"); await p2.select_option('#saform select[data-k="project_type"]', "House"); await p2.fill('#saform input[data-k="house_no"]', "B-1")
        hb = await p2.evaluate("document.querySelector('#saform input[data-k=house_no]').getBoundingClientRect().height")
        check(hb >= 50, f"text boxes are big ({hb:.0f} px)")
        await p2.locator("#sa-next").click(); await p2.wait_for_timeout(600)
        await p2.locator('[data-su="blank"]').check(); await p2.wait_for_timeout(200)
        tabs = await p2.eval_on_selector_all(".sa-tab small", "e => e.map(x => x.textContent)")
        check(all(t.strip().startswith("0 / 0") for t in tabs[:5]), f"start blank: no items ({tabs[:5]})")
        await p2.locator("#sa-next").click(); await p2.wait_for_timeout(150); await p2.locator("#sa-next").click(); await p2.wait_for_timeout(150)
        await p2.locator(".sa-tab", has_text="Structure").click(); await p2.wait_for_timeout(200)
        await p2.fill("#sa-newel", "column"); await p2.wait_for_timeout(200)
        sug = await p2.eval_on_selector_all("#sa-sugg button b", "e => e.map(x => x.textContent)")
        check(any("Columns" in x for x in sug), "search shows preset items")
        await p2.locator("#sa-sugg button").first.click(); await p2.wait_for_timeout(200)
        txt = await p2.locator(".sa-it.open").inner_text()
        check("Columns" in txt and "Check method" in txt, "picked item added with its check method")
        await p2.fill("#sa-newel", "Gate motor works"); await p2.locator("#sa-addx").click(); await p2.wait_for_timeout(200)
        check(await p2.locator(".sa-it").count() == 2, "own typed item added too")
        await p2.locator("#sa-draft").click(); await p2.wait_for_timeout(900)
        check(not await p2.locator("#saform").count(), "Save draft saves and closes the window")
        r = (await p2.evaluate(f"{DB}.site_assessments"))[-1]
        check(r.get("status") == "Draft" and all(not l["base"] for l in r["levels"]) and all(not c["base"] for c in r["scopes"]) and len(r["extra"]) == 2, "blank assessment saved as a draft with 2 own items")
        # removing needs the number typed, then it can be restored
        await p2.locator(".sa-card", has_text="B-1").click(); await p2.wait_for_timeout(300)
        await p2.locator("#sa-more").click(); await p2.wait_for_timeout(200); await p2.locator(".sa-tile", has_text="Remove").click(); await p2.wait_for_timeout(300)
        await p2.fill('#mform textarea[name="reason"]', "made by mistake"); await p2.fill('#mform input[name="confirm_no"]', "SA-WRONG")
        await p2.locator("#mform button[type=submit]").click(); await p2.wait_for_timeout(400)
        r = (await p2.evaluate(f"{DB}.site_assessments"))[-1]
        check(not r.get("removed_at"), "a wrong number does not remove it")
        await p2.fill('#mform input[name="confirm_no"]', r["sa_no"]); await p2.locator("#mform button[type=submit]").click(); await p2.wait_for_timeout(500)
        r = (await p2.evaluate(f"{DB}.site_assessments"))[-1]
        check(bool(r.get("removed_at")), "the right number removes it (kept in the database)")
        await p2.evaluate("location.hash = '#svr'"); await p2.wait_for_timeout(300)
        await p2.locator(".main .tabs .tab", has_text="Site assessments").click(); await p2.wait_for_timeout(300)
        await p2.locator(".sa-removed summary").click(); await p2.locator(".sa-removed .btn", has_text="Restore").click(); await p2.wait_for_timeout(500)
        r = (await p2.evaluate(f"{DB}.site_assessments"))[-1]
        check(not r.get("removed_at") and await p2.locator(".sa-card", has_text="B-1").count() == 1, "Restore brings it back")
        await c2.close()
        check(not errs, "no page errors " + str(errs[:2]))
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
asyncio.run(main())
