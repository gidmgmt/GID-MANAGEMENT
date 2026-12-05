"""v29 costs: budget as one total shared by percentage; QS adds expenses (to Finance as bills linked to supplier /
subcontractor); POs and requests carry a cost line; Finance "Project expenses" with filters; Settings switch for
what PMs see; the former Site Manager sees only his projects. Local mode only.  python3 tests/test_v29_costs.py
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


def section(pg, code):
    return pg.locator(".main section.card", has_text=code).first


async def submit(pg, wait=800):
    await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(wait)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        errs = []

        # ---- QS: set budget, add expense ----
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        await login(pg, "s31", "cost")
        sec = section(pg, "DEMO-101")
        ok("QS sees the BOQ budget button and Add expense", await sec.locator(".btn", has_text="BOQ budget").count() == 1 and await sec.locator(".btn", has_text="Add expense").count() == 1)
        await sec.locator(".btn", has_text="BOQ budget").click(); await pg.wait_for_selector("#modal .bq-row")
        n0 = await pg.locator("#modal .bq-row").count()
        ok(f"editor opens with the project's sections ({n0})", n0 == 5)
        first = await pg.input_value("#modal .bq-row >> nth=0 >> .bq-name")
        await pg.click("#bq-add"); await pg.fill("#modal .bq-row >> nth=-1 >> .bq-name", first.upper())
        await pg.fill("#modal .bq-row >> nth=-1 >> .bq-amt", "5")
        await submit(pg, 400)
        ok("a section listed twice is refused", await pg.locator("#modal .bq-row").count() == n0 + 1)
        await pg.fill("#modal .bq-row >> nth=-1 >> .bq-name", "Landscape")
        await pg.fill("#modal .bq-row >> nth=-1 >> .bq-amt", "10000")
        await pg.fill("#modal .bq-row >> nth=0 >> .bq-amt", "100000")
        removed = await pg.input_value("#modal .bq-row >> nth=1 >> .bq-name")
        await pg.locator("#modal .bq-row >> nth=1 >> .bq-rm").click()
        if OUT:
            await pg.screenshot(path=os.path.join(OUT, "boq-budget-editor.png"), full_page=False)
        await submit(pg)
        cl = await pg.evaluate(f"{DB}.cost_lines.filter(c => c.project_id === 'p1')")
        by = {c["category"]: c["budget"] for c in cl}
        ok("new section saved", by.get("Landscape") == 10000)
        ok("first section updated", by.get(first) == 100000)
        ok("removed section kept with no budget", removed in by and by[removed] is None)
        total = sum(v for v in by.values() if v is not None)
        ok("project total = sum of sections", await pg.evaluate(f"{DB}.projects.find(p => p.id === 'p1').budget") == total)
        txt = await section(pg, "DEMO-101").inner_text()
        ok("Landscape row shows its budget", "Landscape" in txt and "10,000" in txt and removed not in txt)
        sub = await pg.evaluate(f"{DB}.subcontractors.find(s => s.status === 'Active').id")
        await section(pg, "DEMO-101").locator(".btn", has_text="Add expense").click(); await pg.wait_for_selector('#modal select[name="pay_to"]')
        await pg.select_option('#modal select[name="cost_category"]', "Landscape")
        await pg.select_option('#modal select[name="pay_to"]', "sub:" + sub)
        await pg.fill('#modal input[name="amount"]', "1234")
        await pg.fill('#modal textarea[name="note"]', "Labour team week 1")
        await submit(pg)
        bill = await pg.evaluate(f"{DB}.invoices.find(i => i.note === 'Labour team week 1')")
        ok("expense goes to Finance as an unpaid bill", bill and bill["direction"] == "Payable" and bill["status"] == "Unpaid" and bill["source_type"] == "manual")
        ok("expense linked to the subcontractor and cost line", bill and bill["sub_id"] == sub and bill["cost_category"] == "Landscape" and bill["project_id"] == "p1" and bill["created_by"] == "s31")
        row = await section(pg, "DEMO-101").locator("table.list tbody tr", has_text="Landscape").first.inner_text()
        ok("Landscape actual shows the expense", "1,234" in row)
        if OUT:
            await pg.screenshot(path=os.path.join(OUT, "cost-budget.png"), full_page=False)
        # Settings: QS can switch what PMs see
        await login(pg, "s31", "admin")
        ok("QS reaches Settings with the Projects card", await pg.locator(".projset").count() == 1)
        await pg.check('input[name="pmscope"][value="all"]'); await pg.wait_for_timeout(500)
        ok("switch saved: PMs see all", await pg.evaluate(f"({DB}.app_settings.find(s => s.key === 'pm_scope') || {{}}).value.mode") == "all")
        if OUT:
            await pg.screenshot(path=os.path.join(OUT, "settings-projects.png"), full_page=False)

        # PM s04 now sees p1 too; then back to own projects
        await login(pg, "s04", "projects")
        ok("with the switch on, PM s04 sees DEMO-101", "DEMO-101" in await pg.inner_text(".main"))
        await login(pg, "s01", "admin/perm")
        await pg.check('input[name="pmscope"][value="own"]'); await pg.wait_for_timeout(500)
        await login(pg, "s04", "projects")
        ok("switched back: PM s04 no longer sees DEMO-101", "DEMO-101" not in await pg.inner_text(".main"))

        # former Site Manager s06: only his projects (p3, p5)
        await login(pg, "s06", "projects")
        t = await pg.inner_text(".main")
        ok("s06 sees only DEMO-103 and DEMO-105", "DEMO-103" in t and "DEMO-105" in t and "DEMO-101" not in t and "DEMO-102" not in t)

        # Finance: not allowed to add expenses; Project expenses tab with filters; pays the bill
        await login(pg, "s34", "cost")
        ok("Finance has no Add expense", await pg.locator(".main .btn", has_text="Add expense").count() == 0)
        await login(pg, "s34", "finance")
        await pg.locator(".main .tabs .tab", has_text="Project expenses").click(); await pg.wait_for_timeout(300)
        await pg.select_option('select[data-change-tab="fx_p"]', "p1"); await pg.wait_for_timeout(250)
        await pg.select_option('select[data-change-tab="fx_sub"]', sub); await pg.wait_for_timeout(250)
        rows = await pg.locator("table.list tbody tr").all_inner_texts()
        ok(f"filter by project + subcontractor finds the expense ({len(rows)} rows)", any("Labour team week 1" in r for r in rows) and all("DEMO-101" in r for r in rows))
        sup = await pg.evaluate(f"(() => {{ const d = {DB}; const i = d.invoices.find(x => x.source_type === 'po'); const po = i && d.purchase_orders.find(o => o.id === i.source_id); return po ? po.supplier_id : ''; }})()")
        await pg.select_option('select[data-change-tab="fx_sub"]', ""); await pg.select_option('select[data-change-tab="fx_p"]', ""); await pg.wait_for_timeout(200)
        if sup:
            await pg.select_option('select[data-change-tab="fx_sup"]', sup); await pg.wait_for_timeout(250)
            rows = await pg.locator("table.list tbody tr").all_inner_texts()
            name = await pg.evaluate(f"{DB}.suppliers.find(s => s.id === '{sup}').name")
            ok(f"filter by supplier shows only that supplier ({len(rows)})", rows and all(name in r for r in rows))
            await pg.select_option('select[data-change-tab="fx_sup"]', ""); await pg.wait_for_timeout(200)
        if OUT:
            await pg.screenshot(path=os.path.join(OUT, "finance-expenses.png"), full_page=False)
        await pg.locator("table.list tbody tr", has_text="Labour team week 1").first.click(); await pg.wait_for_timeout(300)
        mt = await pg.inner_text("#modal")
        ok("bill shows paid to, BOQ section and note", all(x in mt for x in ("Paid to", "Landscape", "Labour team week 1")))
        await pg.locator("#modal .btn", has_text="Mark paid").click(); await pg.wait_for_timeout(600)
        ok("Finance pays the expense", await pg.evaluate(f"{DB}.invoices.find(i => i.note === 'Labour team week 1').status") == "Paid")

        # Procurement: PO needs a project and carries a cost line; shows as committed
        await login(pg, "s39", "procurement")
        await pg.locator(".main .btn", has_text="New PO").click(); await pg.wait_for_selector('#modal select[name="cost_category"]')
        await pg.select_option('#modal select[name="project_id"]', "p1")
        await pg.select_option('#modal select[name="cost_category"]', "Landscape")
        await pg.fill('#modal input[name="description"]', "Scaffold hire test")
        await pg.fill('#modal input[name="amount"]', "321")
        await submit(pg)
        po = await pg.evaluate(f"{DB}.purchase_orders.find(o => o.description === 'Scaffold hire test')")
        ok("PO saved with project and cost line", po and po["project_id"] == "p1" and po["cost_category"] == "Landscape")
        await login(pg, "s31", "cost")
        line = section(pg, "DEMO-101").locator("table.list tbody tr", has_text="Landscape").first
        ok("open PO shows as committed on Landscape", "321" in await line.inner_text())
        await line.click(); await pg.wait_for_timeout(300)
        ok("cost line window lists the open PO", "Scaffold" in await pg.inner_text("#modal") or (po and po["po_no"] in await pg.inner_text("#modal")))

        # Payment request must say who is paid
        await login(pg, "s07", "requests")
        await pg.locator(".main .btn", has_text="New request").first.click(); await pg.wait_for_timeout(300)
        await pg.locator("#modal .typebtn", has_text="Payment").click(); await pg.wait_for_selector('#modal select[name="pay_to"]')
        ok("Payment request has Pay to and BOQ section", await pg.locator('#modal select[name="cost_category"]').count() == 1)

        # Project codes: GID-<NAME>-<number>, number across all projects
        await login(pg, "s01", "projects")
        await pg.evaluate("""() => { const k = 'gid-demo-v6', d = JSON.parse(localStorage.getItem(k)); d.projects.find(p => p.id === 'p5').code = 'GID-ORCHID-001'; localStorage.setItem(k, JSON.stringify(d)); }""")
        await login(pg, "s01", "projects")
        await pg.locator(".main .btn", has_text="New project").first.click(); await pg.wait_for_selector('#modal input[name="code_name"]')
        await pg.fill('#modal input[name="code_name"]', "river side")
        hint = await pg.inner_text("#modal")
        ok("code preview shows GID-RIVER-SIDE-002", "GID-RIVER-SIDE-002" in hint)
        await pg.keyboard.press("Escape")
        ok("no page errors " + str(errs[:2]), not errs)
        await ctx.close()
        await b.close()
    print("\n%d failed" % len(fails) if fails else "\nALL PASS")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    asyncio.run(main())
