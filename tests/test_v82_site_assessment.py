"""v82: site assessments in the Site visits module (fill in, photos, sign-off, PDF EN/KM, Excel, slides, PowerPoint)."""
import asyncio, sys, os, tempfile, zipfile
sys.path.insert(0, os.path.dirname(__file__))
from harness import new_context, login
from playwright.async_api import async_playwright
OUT = tempfile.mkdtemp()
def mkphotos():
    from PIL import Image
    out = []
    for i, c in enumerate([(150, 120, 90), (90, 110, 130), (120, 140, 100)]):
        f = os.path.join(OUT, "p%d.jpg" % i); Image.new("RGB", (900, 700), c).save(f, quality=80); out.append(f)
    return out
P = mkphotos()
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
        ctx = await new_context(b, viewport={"width": 1280, "height": 900}, accept_downloads=True); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:300])); pg.on("console", lambda m: errs.append("C:" + m.text[:300]) if m.type in ("error", "warning", "log") and "ERR_" not in m.text else None)
        await login(pg, "s03", "svr"); await pg.wait_for_timeout(400)
        await pg.locator(".main .tabs .tab", has_text="Site assessments").click(); await pg.wait_for_timeout(300)
        await pg.locator(".main .btn", has_text="New assessment").click(); await pg.wait_for_timeout(400)
        await pg.fill('#saform input[data-k="project_name"]', "Borey Villas – Chbar Ampov"); await pg.select_option('#saform select[data-k="project_type"]', "House"); await pg.fill('#saform input[data-k="house_no"]', "H01"); await pg.fill('#saform input[data-k="house_type"]', "Type A"); await pg.fill('#saform input[data-k="weather"]', "Sunny")
        await pg.locator("#sa-next").click(); await pg.wait_for_timeout(700)
        rows0 = await pg.evaluate("JSON.parse(localStorage.getItem('gid-demo-v6')).site_assessments")
        check(len(rows0) == 1 and rows0[0].get("status") == "Draft", "Next on step 1 saves the assessment silently as a draft")
        check(await pg.locator('.sa-step[data-step="2"]').is_visible(), "Next goes to step 2 (Scopes)")
        await pg.locator("#sa-next").click(); await pg.wait_for_timeout(200); await pg.locator("#sa-next").click(); await pg.wait_for_timeout(300)
        PH = {}
        async def fill(sec, ref, st, pct, cond, actv, rem, photos):
            await pg.locator(".sa-tab", has_text=sec).click(); await pg.wait_for_timeout(150)
            await pg.locator(".sa-ih", has_text=ref).first.click(); await pg.wait_for_timeout(150)
            await pg.locator(f'.sa-seg button[data-f="st"][data-v="{st}"]').click()
            if pct: await pg.fill(".sa-pct", pct)
            if cond: await pg.locator(f'.sa-seg button[data-f="cond"][data-v="{cond}"]').click()
            if actv: await pg.locator(f'.sa-seg button[data-f="act"][data-v="{actv}"]').click()
            check(not await pg.locator(".sa-it.open input[type=file]").count(), f"{ref}: no photo inputs in step 4")
            if photos: PH[ref] = photos
            if rem: await pg.fill('textarea[data-fi="rem"]', rem)
        await fill("Structure", "GF-01", "Done", "", "G", "A", "", [P[0]])
        await fill("Structure", "GF-03", "Partial", "80", "U", "X", "C3, C5 spalling + rusty rebar, approx. 1.2 m² each", P)
        await fill("Structure", "1F-04", "Rework", "40", "P", "R", "Balcony edge spalling", [P[1]])
        await fill("Architecture", "GF-10", "Partial", "70", "F", "R", "Rear wall missing 12 m²", [])
        await fill("MEP", "GF-31", "Not started", "", "", "N", "Wiring stolen", [P[2]])
        await fill("MEP", "GF-32", "Partial", "50", "", "T", "Pressure test needed", [])
        await pg.wait_for_timeout(900)
        rows1 = await pg.evaluate("JSON.parse(localStorage.getItem('gid-demo-v6')).site_assessments")
        check(len(rows1) == 1 and "GF-32" in rows1[0].get("items", {}), "items saved automatically while filling (no Save tap)")
        await pg.locator('.sa-stp[data-go="5"]').click(); await pg.wait_for_timeout(300)
        check(await pg.locator(".sa-pcard").count() == 6, f"step 5 lists the 6 filled items ({await pg.locator('.sa-pcard').count()})")
        for ref, ph in PH.items():
            await pg.set_input_files(f'.sa-pcard[data-it="{ref}"] input[data-cam="{ref}"][multiple]', ph); await pg.wait_for_timeout(600)
        check(await pg.locator('.sa-pcard[data-it="GF-03"] .sa-ph').count() == 3, "step 5: GF-03 shows 3 photos")
        await pg.locator('.sa-stp[data-go="6"]').click(); await pg.wait_for_timeout(200)
        await pg.locator("#sa-auto").click(); await pg.wait_for_timeout(150)
        await pg.fill('input[data-so="gid_name"]', "Kum Sophea"); await pg.fill('input[data-so="gid_pos"]', "Project Manager"); await pg.fill('input[data-so="cl_name"]', "Mr. Sok"); await pg.fill('input[data-so="cl_pos"]', "Owner")
        for k in ["gid_sig", "cl_sig"]:
            cv = pg.locator(f'canvas[data-sig="{k}"]'); await cv.scroll_into_view_if_needed(); bb = await cv.bounding_box()
            await pg.mouse.move(bb["x"]+20, bb["y"]+60); await pg.mouse.down(); await pg.mouse.move(bb["x"]+120, bb["y"]+25, steps=8); await pg.mouse.move(bb["x"]+230, bb["y"]+80, steps=8); await pg.mouse.up()
        await pg.locator("#sa-next").click(); await pg.wait_for_timeout(1500)
        rows = await pg.evaluate("JSON.parse(localStorage.getItem('gid-demo-v6')).site_assessments")
        r = rows[-1] if rows else {}
        check(len(rows) == 1 and r.get("sa_no", "").startswith("SA-") and r.get("house_no") == "H01", "assessment saved with number and house")
        check(len(r.get("items", {})) == 6 and len(r["items"]["GF-03"]["photos"]) == 3 and r["items"]["GF-03"]["cond"] == "U", "items with status, condition and 3 photos saved")
        check(bool(r.get("signoff", {}).get("gid_sig")) and bool(r["signoff"].get("cl_sig")) and r["signoff"].get("gid_date"), "both signatures (and the date) saved")
        check("GF-03" in r["signoff"].get("unsafe", ""), "summary filled from the checklist")
        downs = []
        pg.on("download", lambda d: downs.append(d))
        async def dl(label, name, wait=120):
            n0 = len(downs)
            await sa_dl(pg, label)
            for _ in range(wait * 2):
                await pg.wait_for_timeout(500)
                if len(downs) > n0: break
                bt = pg.locator("#modal .btn", has_text="Download PDF")
                if await bt.count(): await bt.first.click(); await pg.wait_for_timeout(800); break
                bt = pg.locator("#modal .btn", has_text="Download")
                if await bt.count() and not await pg.locator("#modal .btn", has_text="⬇ Download").count(): await bt.first.click(); await pg.wait_for_timeout(800); break
            for _ in range(20):
                if len(downs) > n0: break
                await pg.wait_for_timeout(300)
            d = downs[-1]; await d.save_as(os.path.join(OUT, name)); print("got", name, d.suggested_filename)
            for _ in range(3):
                if await pg.locator("#modal .btn", has_text="⬇ Download").count(): break
                if await pg.locator("#modal .mback").count(): await pg.locator("#modal .mback").click()
                elif await pg.locator("#modal .btn", has_text="Close").count(): await pg.locator("#modal .btn", has_text="Close").click()
                await pg.wait_for_timeout(400)
        await dl("Excel", "sa.xlsx")
        await dl("PDF English", "sa-en.pdf")
        await dl("PDF ខ្មែរ", "sa-km.pdf")
        await dl("Presentation (PDF)", "sa-slides.pdf")
        await dl("PowerPoint", "sa.pptx")
        import openpyxl
        wb = openpyxl.load_workbook(os.path.join(OUT, "sa.xlsx")); ws = wb["Structure"]
        row = next(r for r in range(8, 40) if ws.cell(r, 1).value == "GF-03")
        check(ws.cell(row, 6).value == "☑" and ws.cell(row, 10).value == "80%" and ws.cell(row, 11).value == "U Unsafe" and "H01-GF-03-03" in ws.cell(row, 13).value, "Excel: the checklist file filled in")
        check(wb["Sign-off"]["B31"].value == "Kum Sophea" and wb["Sign-off"]["J31"].value == "Mr. Sok", "Excel: sign-off names")
        for f in ["sa-en.pdf", "sa-km.pdf", "sa-slides.pdf"]:
            b_ = open(os.path.join(OUT, f), "rb").read(); check(b_[:5] == b"%PDF-" and len(b_) > 20000, f + " made")
        check(zipfile.is_zipfile(os.path.join(OUT, "sa.pptx")), "PowerPoint made")
        # access: Procurement has no Site visits; a site engineer can start an assessment
        for who, ok in [("s39", False), ("s10", True)]:
            c2 = await new_context(b, viewport={"width": 390, "height": 860}); p2 = await c2.new_page(); await login(p2, who, "svr"); await p2.wait_for_timeout(300)
            if await p2.locator(".main .tabs .tab", has_text="Site assessments").count(): await p2.locator(".main .tabs .tab", has_text="Site assessments").click(); await p2.wait_for_timeout(300)
            can_new = await p2.locator(".main .btn", has_text="New assessment").count() > 0
            check(can_new == ok, f"{who}: New assessment {'shown' if ok else 'hidden'}"); await c2.close()
        # a half-filled form is kept as a draft when the window is closed by mistake
        c3 = await new_context(b, viewport={"width": 390, "height": 860}); p3 = await c3.new_page(); await login(p3, "s10", "svr"); await p3.wait_for_timeout(300)
        await p3.locator(".main .tabs .tab", has_text="Site assessments").click(); await p3.wait_for_timeout(300)
        await p3.locator(".main .btn", has_text="New assessment").click(); await p3.wait_for_timeout(300)
        await p3.fill('#saform input[data-k="project_name"]', "Draft test"); await p3.wait_for_timeout(900)
        await p3.locator("#modal .x").click(); await p3.wait_for_timeout(500)
        check(await p3.locator(".svr-draft", has_text="New site assessment").count() == 1, "draft card shown after closing")
        await p3.locator(".svr-draft .btn", has_text="Continue").click(); await p3.wait_for_timeout(400)
        check(await p3.input_value('#saform input[data-k="project_name"]') == "Draft test", "draft comes back")
        check(not await p3.locator("#sa-housef").is_visible(), "house fields hidden until a type is chosen")
        await p3.select_option('#saform select[data-k="project_type"]', "Commercial"); await p3.wait_for_timeout(100)
        check(not await p3.locator("#sa-housef").is_visible(), "Commercial: no house type / plot no.")
        await p3.select_option('#saform select[data-k="project_type"]', "House"); await p3.wait_for_timeout(100)
        check(await p3.locator('#saform input[data-k="house_type"]').is_visible(), "House: house type appears")
        await p3.fill('#saform input[data-k="house_no"]', "D-9"); await p3.locator("#sa-next").click(); await p3.wait_for_timeout(600)
        await p3.locator('.sa-stp[data-go="4"]').click(); await p3.wait_for_timeout(200)
        await p3.locator(".sa-ih", has_text="GF-02").click(); await p3.locator('.sa-seg button[data-f="st"][data-v="Done"]').click(); await p3.wait_for_timeout(1000)
        st = (await p3.locator("#sa-state").inner_text()).strip()
        check(st.startswith("Saved"), f"the Saved sign shows ({st})")
        await p3.reload(); await p3.wait_for_timeout(1200)
        rows = await p3.evaluate("JSON.parse(localStorage.getItem('gid-demo-v6')).site_assessments")
        d9 = [r for r in rows if r.get("house_no") == "D-9"]
        check(len(d9) == 1 and d9[0]["items"].get("GF-02", {}).get("st") == "Done", "after a reload the work is already saved")
        await c3.close()
        bad = [e for e in errs if "OTS" not in e and "decode" not in e and "font" not in e.lower()]
        check(not bad, "no page errors " + str(bad[:2]))
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
asyncio.run(main())
