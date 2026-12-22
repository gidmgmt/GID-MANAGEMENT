"""v62: designers 'Available' + status, calendar = events and QA/QC inspections only, receivable/payable box, S-curve."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
SEED = r"""(() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')), t = new Date().toLocaleDateString('en-CA');
  d.tasks = d.tasks.filter((x) => x.assignee_id !== 's23');
  d.tasks.push({ id: 'tk-cal', project_id: 'p1', title: 'Calendar check task', assignee_id: 's24', due_date: t, status: 'To do', priority: 'Normal', created_by: 's01' });
  d.documents.push({ id: 'dc-cal', project_id: 'p1', doc_no: 'DEMO-101-A-901', title: 'Calendar drawing', status: 'Draft', owner_id: 's19', due_date: t, rev: 'A' });
  d.requests.push({ id: 'lv-cal', type: 'Leave', title: 'Leave', requester_id: 's24', status: 'Approved', needed_by: t, leave_days: 1, steps: [], step_index: 0, history: [] });
  d.inspections.push({ id: 'in-cal', project_id: 'p1', title: 'Ceiling inspection L3', insp_date: t, inspector_id: 's29', result: 'Open', items: [] });
  localStorage.setItem('gid-demo-v6', JSON.stringify(d)); })()"""

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, viewport={"width": 1280, "height": 900}); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "home"); await pg.evaluate(SEED)
        # 1. designer with no open task: status card, "I'm available"
        await login(pg, "s23", "daily"); await pg.locator(".main .tabs .tab", has_text="Design reports").click(); await pg.wait_for_timeout(500)
        check(await pg.locator(".mystat").count() == 1, "designer without a task sees 'You have no open task today'")
        await pg.locator(".mystat .btn", has_text="Helping on").click(); await pg.fill('#modal [name="note"]', "Helping on DEMO-103 details"); await pg.locator("#modal .btn.primary").click(); await pg.wait_for_timeout(600)
        ws = await pg.evaluate(f"{DB}.work_status")
        check(len(ws) == 1 and ws[0]["staff_id"] == "s23" and ws[0]["status"] == "helping", "status saved for today")
        # 2. MD sees Available + the note, gives a task
        await login(pg, "s01", "daily"); await pg.locator(".main .tabs .tab", has_text="Design reports").click(); await pg.wait_for_timeout(500)
        pill = pg.locator(".today-card .pill", has_text="Chhoeurn Sopheap")
        check(await pill.locator(".dchip.avl").count() == 1 and "Helping on DEMO-103" in await pill.inner_text(), "MD sees Available and what the designer is helping on")
        check(await pg.locator(".today-card .availbox").count() == 1, "'designers available now' line")
        await pill.click(); await pg.wait_for_timeout(400)
        await pg.locator("#modal .btn.primary", has_text="Give a task").click(); await pg.wait_for_timeout(700)
        check(await pg.locator("#modal .mt-who").first.input_value() == "s23", "Give a task opens New tasks with the designer chosen")
        await pg.locator("#modal .mt-title").first.fill("Detail drawings L2"); await pg.locator("#modal .btn.primary", has_text="Save and assign").click(); await pg.wait_for_timeout(800)
        await login(pg, "s01", "daily"); await pg.locator(".main .tabs .tab", has_text="Design reports").click(); await pg.wait_for_timeout(500)
        pill = pg.locator(".today-card .pill", has_text="Chhoeurn Sopheap")
        check(await pill.locator(".dchip.avl").count() == 0 and "1 task" in await pill.inner_text(), "after the task: no longer Available, shows 1 task")
        # 3. calendar: events and QA/QC inspections only
        await login(pg, "s01", "schedule"); await pg.locator(".main .tabs .tab", has_text="Agenda").click(); await pg.wait_for_timeout(400)
        await pg.locator(".sch-tools .seg button", has_text="Everyone").click(); await pg.wait_for_timeout(500)
        body = await pg.locator(".main").inner_text()
        check("Calendar check task" not in body and "Task deadline" not in body, "no tasks on the calendar")
        check("Ceiling inspection L3" in body, "QA/QC inspection still on the calendar")
        check("Calendar drawing" in body and "drawing deadline" in body.lower(), "drawing deadline still on the calendar")
        check("on leave" in body.lower(), "leave days still on the calendar")
        opts = await pg.evaluate("[...document.querySelectorAll('select[data-change-tab=schedType] option')].map(o => o.textContent)")
        check("Site walk" in opts and "Client visit" in opts and "Deadline" not in opts and "From other pages" in opts, f"event types {opts}")
        # 4. dashboard: receivable and payable
        await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1500)
        await pg.locator(".dz-tabs button", has_text="Money").click(); await pg.wait_for_timeout(600)  # v92: money is a tab in More details
        check(await pg.locator(".arap").count() == 1 and "Spent vs billed" not in await pg.locator(".main").inner_text(), "Receivable and payable box replaces Spent vs billed")
        check(await pg.locator(".arap .bk").count() == 18, "v110: 6 months × 3 bars (Billed, Received, Spent)")
        txt = await pg.evaluate("[...document.querySelectorAll('.main svg text')].map(t => t.textContent).join(' ')")
        check("0000" not in txt, "no broken axis numbers like $0.6000001")
        await pg.select_option(".arap select", "all"); await pg.wait_for_timeout(800)  # v63: one project at a time; All projects for the full list
        i = await pg.evaluate("() => [...document.querySelectorAll('.arap .bk[data-j=\"2\"]')].filter(g => Number(g.dataset.v) > 0).pop().dataset.i")
        await pg.locator(f'.arap .bk[data-i="{i}"][data-j="2"] rect').first.click(force=True); await pg.wait_for_timeout(500)
        check("Spent · " in await pg.locator("#modal").inner_text() and await pg.locator("#modal tbody tr").count() >= 1, "tap a Spent bar: list of bills (sheet rows and app bills)")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        check(await pg.locator(".arap #arapfig circle.nl").count() == 6, "v110: Net balance so far line on the bars")
        # 5. S-curve
        # v92 (asked by Jack): the S-curve tab lists the projects; tapping one opens its chart under the row
        await pg.locator(".dz-tabs button", has_text="S-curve").click(); await pg.wait_for_timeout(400)
        check(await pg.locator(".dz-scrow").count() >= 2 and await pg.locator("#scfig").count() == 0, "S-curve tab: project list, no chart until tapped")
        await pg.locator(".dz-scbtn").first.click(); await pg.wait_for_timeout(700)
        # v93: the demo has no weekly progress rows yet, so the actual is one dot (a line needs two saved weeks; it is never drawn through a missing week)
        check(await pg.locator(".scurve #scfig path").count() >= 1 and await pg.locator(".scurve #scfig circle.scv-dot").count() >= 1 and await pg.locator(".scurve .apk").count() == 4, "S-curve with planned line, actual point(s) and 4 numbers")
        await pg.locator(".dz-scbtn").nth(1).click(); await pg.wait_for_timeout(700)
        check(await pg.locator(".dz-scrow.on").count() == 1 and await pg.locator(".dz-scrow").nth(1).evaluate("e => e.classList.contains('on')") and await pg.locator("#scfig path").count() >= 1, "S-curve project can be changed (one open at a time)")
        await pg.locator(".dz-scclose").click(); await pg.wait_for_timeout(300)
        check(await pg.locator("#scfig").count() == 0, "Close folds the S-curve")
        # 6. Khmer
        await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'light',lang:'km'}))")
        for _ in range(3):
            try: await pg.goto("http://localhost/index.html?km=1#dashboard"); break
            except Exception: await pg.wait_for_timeout(500)
        await pg.wait_for_timeout(1800)
        await pg.evaluate("document.querySelectorAll('.dz-tabs button').forEach(b => { if (b.dataset.k === 'money') b.click(); })"); await pg.wait_for_timeout(500)
        km = await pg.locator(".main").inner_text()
        await pg.evaluate("document.querySelectorAll('.dz-tabs button').forEach(b => { if (b.dataset.k === 'scurve') b.click(); })"); await pg.wait_for_timeout(400)
        await pg.locator(".dz-scbtn").first.click(); await pg.wait_for_timeout(600)
        km += await pg.locator(".main").inner_text()
        check("ប្រាក់ត្រូវទទួល" in km and "ខ្សែកោង S" in km, "Khmer headings")
        await ctx.close()
        # 7. phone
        ctx = await new_context(b, phone=True); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1500)
        check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), "phone: dashboard fits")
        await pg.evaluate("document.querySelectorAll('.dz-tabs button').forEach(b => { if (b.dataset.k === 'scurve') b.click(); })"); await pg.wait_for_timeout(400)
        await pg.locator(".dz-scbtn").first.click(); await pg.wait_for_timeout(600)
        check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), "phone: open S-curve fits")
        await pg.locator(".scurve").screenshot(path="/tmp/v62-scurve-phone.png")
        await login(pg, "s01", "daily"); await pg.locator(".main .tabs .tab", has_text="Design reports").click(); await pg.wait_for_timeout(500)
        check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), "phone: designers panel fits")
        await ctx.close()
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
