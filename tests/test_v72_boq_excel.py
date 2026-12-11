"""v72: Set BOQ budget → Upload Excel fills sections and amounts (cents kept), skips totals/VAT, rows stay editable; saving works."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login
passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)
def make_files():
    import openpyxl
    os.makedirs("/tmp/boq", exist_ok=True)
    wb = openpyxl.Workbook(); wb.active.title = "Cover"; wb.active["A1"] = "BOQ"
    sh = wb.create_sheet("Summary")
    for r in [["Project"], [], ["No.", "Description", "Amount (USD)"], ["A", "Preliminaries", 4250.5], ["B", "Structure works", 18760.25], ["C", "Architectural works", 32480],
              ["D", "MEP", 21990.75], ["E", "ELV - Data system & IP telephone", 9749.5], ["", "Sub-total", 87231], ["", "VAT 10%", 8723.1], ["", "GRAND TOTAL", 95954.1]]: sh.append(r)
    wb.save("/tmp/boq/boq-summary.xlsx")
    wb = openpyxl.Workbook(); ws = wb.active; ws.title = "BOQ"
    for r in [["Item", "Description", "Unit", "Qty", "Rate", "Amount"], ["A", "PRELIMINARIES"], ["A1", "Site office", "LS", 1, 800, 800], ["A2", "Insurance", "LS", 1, 450.5, 450.5], ["", "Sub-total A", None, None, None, 1250.5],
              ["B", "STRUCTURE WORKS"], ["B1", "Concrete C30", "m3", 20, 95.25, 1905], ["B2", "Rebar", "kg", 1000, 1.1, 1100], ["", "Sub-total B", None, None, None, 3005],
              ["C", "MEP"], ["C1", "Cable", "m", 500, 2.4, 1200], ["C2", "Lights", "nos", 40, 35.75, 1430], ["", "Sub-total C", None, None, None, 2630], ["", "GRAND TOTAL", None, None, None, 6885.5]]: ws.append(r)
    wb.save("/tmp/boq/boq-detailed.xlsx")
    open("/tmp/boq/boq-noheader.csv", "w").write('Preliminaries,1200\nStructure works,"3,450.40"\nMEP,2200\nTotal,6850.40\n')
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
async def open_budget(pg, code):
    await login(pg, "s31", "cost"); await pg.wait_for_timeout(500)
    card = pg.locator(".main .card", has_text=code).first
    await card.locator("button", has_text="BOQ budget").first.click(); await pg.wait_for_timeout(400)
async def main():
    make_files()
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b, viewport={"width": 1280, "height": 900}); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "home")
        code = await pg.evaluate(f"{DB}.projects.find(x => x.id === 'p2').code")
        await open_budget(pg, code)
        check(await pg.locator("#bq-xl").count() == 1, "Upload Excel button in the BOQ budget window")
        await pg.set_input_files("#bq-file", "/tmp/boq/boq-summary.xlsx"); await pg.wait_for_timeout(1500)
        rows = await pg.evaluate("() => [...document.querySelectorAll('#mform .bq-row')].map(r => [r.querySelector('.bq-name').value, r.querySelector('.bq-amt').value])")
        check(rows == [["Preliminaries", "4250.5"], ["Structure works", "18760.25"], ["Architectural works", "32480"], ["MEP", "21990.75"], ["ELV - Data system & IP telephone", "9749.5"]], f"sections read, totals and VAT skipped {rows}")
        check("$87,231" in await pg.inner_text("#bq-tot"), "total shown")
        check("Filled 5 sections" in await pg.inner_text("#bq-note") and "Summary" in await pg.inner_text("#bq-note"), "note says what was read, from the Summary sheet")
        # edit one, add one by hand, remove one
        await pg.locator("#mform .bq-row").nth(2).locator(".bq-amt").fill("32480.80")
        await pg.click("#bq-add"); await pg.locator("#mform .bq-row").last.locator(".bq-name").fill("Landscape"); await pg.locator("#mform .bq-row").last.locator(".bq-amt").fill("1500")
        await pg.locator("#mform .bq-row").nth(0).locator(".bq-rm").click()
        await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(1000)
        got = await pg.evaluate(f"{DB}.cost_lines.filter(c => c.project_id === 'p2' && c.budget != null && c.budget !== '').map(c => [c.category, c.budget]).sort()")
        exp = sorted([["Structure works", 18760.25], ["Architectural works", 32480.8], ["MEP", 21990.75], ["ELV - Data system & IP telephone", 9749.5], ["Landscape", 1500]])
        check(got == exp, f"saved after editing {got}")
        pb = await pg.evaluate(f"{DB}.projects.find(x => x.id === 'p2').budget")
        check(abs(pb - (18760.25 + 32480.8 + 21990.75 + 9749.5 + 1500)) < 0.01, f"project budget = total with cents ({pb})")
        # CSV without headings
        await pg.keyboard.press("Escape"); await open_budget(pg, code)
        await pg.set_input_files("#bq-file", "/tmp/boq/boq-noheader.csv"); await pg.wait_for_timeout(1200)
        rows = await pg.evaluate("() => [...document.querySelectorAll('#mform .bq-row')].map(r => [r.querySelector('.bq-name').value, r.querySelector('.bq-amt').value])")
        check(rows == [["Preliminaries", "1200"], ["Structure works", "3450.4"], ["MEP", "2200"]], f"CSV without headings read {rows}")
        # detailed BOQ: section titles, item lines and sub-totals -> one line per section
        await pg.set_input_files("#bq-file", "/tmp/boq/boq-detailed.xlsx"); await pg.wait_for_timeout(1200)
        rows = await pg.evaluate("() => [...document.querySelectorAll('#mform .bq-row')].map(r => [r.querySelector('.bq-name').value, r.querySelector('.bq-amt').value])")
        check(rows == [["PRELIMINARIES", "1250.5"], ["STRUCTURE WORKS", "3005"], ["MEP", "2630"]], f"detailed BOQ: one line per section from the sub-totals {rows}")
        # wrong file type
        open("/tmp/boq/x.txt", "w").write("hello")
        await pg.set_input_files("#bq-file", "/tmp/boq/x.txt"); await pg.wait_for_timeout(500)
        check("Excel" in await pg.inner_text("#bq-note"), "a wrong file type gets a clear message")
        check(await pg.locator("#mform .bq-row").count() == 3, "rows kept after a wrong file")
        check(not errs, f"no errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)
asyncio.run(main())
