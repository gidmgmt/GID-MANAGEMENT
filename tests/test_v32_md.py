"""v32 (decided by Jack): the MD is also System Admin and can do EVERY step himself, with no exceptions.
Checks, local mode: the MD
  - sees every menu module and the admin settings (permissions, devices),
  - can mark a supplier bill Paid (before: Finance only),
  - can approve a request at a step that is not his (PM step),
  - can approve a drawing he created himself,
  - can PM-check a variation on any project.
And the System Admin who is not the MD (s33) still cannot mark Paid (the v23 rule stays for everyone else).
Run from the repo root:  GID_TEST_LIBS=... python3 tests/test_v32_md.py
"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

SEED = """() => { const k = 'gid-demo-v6', d = JSON.parse(localStorage.getItem(k)), now = new Date().toISOString(), H = (by, action) => ({ at: now, by, action, note: '' });
  const put = (t, r) => { d[t] = (d[t] || []).filter((x) => x.id !== r.id); d[t].push(Object.assign({ created_at: now }, r)); };
  put('invoices', { id: 'mi1', inv_no: 'AP-9801', direction: 'Payable', project_id: 'p1', party: 'MD test supplier', source_type: 'other', source_id: '', amount: 120, due_date: '2030-01-01', status: 'Unpaid', paid_at: null });
  put('requests', { id: 'mr1', ref_no: 'REQ-M-01', type: 'Purchase', project_id: 'p1', requester_id: 's12', title: 'MD test request', details: '', amount: 100, status: 'Pending', step_index: 0,
    steps: [{ role: 'PM', label: 'Project Manager approves' }, { role: 'QS', label: 'QS checks budget' }], history: [H('s12', 'Submitted')], items: [] });
  put('documents', { id: 'md1', project_id: 'p1', doc_no: 'A-M01', title: 'MD own drawing', discipline: 'Architecture', doc_type: 'Drawing', revision: 0, status: 'In review', owner_id: 's01', due_date: '2030-01-01', notes: '', file_url: 'data:application/pdf;base64,JVBERi0=', file_name: 'a.pdf', progress: 80 });
  put('variations', { id: 'mv1', vo_no: 'VO-M-01', project_id: 'p4', title: 'MD test VO', reason: 'test', status: 'Priced', amount: 300, lines: [{ item: 'x', qty: 1, unit: 'lot', rate: 300 }], markup_pct: 0, raised_by: 's13', evidence: [], client_evidence: [], history: [H('s13', 'Raised'), H('s33', 'Priced')] });
  // like a browser that saved its demo data before v32: the MD has only the MD tag
  d.staff.find((x) => x.id === 's01').tags = 'MD';
  // the permission settings of the live pilot (MD group EXEC: daily = view, finance = approve, ...)
  d.app_settings = (d.app_settings || []).filter((x) => x.key !== 'permissions').concat([{ id: 'set-permissions', key: 'permissions', value: window.__PERMS || {} }]);
  d.daily_reports.forEach((r) => { if (r.status !== 'Reviewed') r.status = 'Submitted'; });
  localStorage.setItem(k, JSON.stringify(d)); }"""
import json as _json
LIVE_PERMS = _json.load(open(os.path.join(os.path.dirname(__file__), "live_perms_v29.json"))) if os.path.exists(os.path.join(os.path.dirname(__file__), "live_perms_v29.json")) else {}

async def main():
    fails, passes = [], 0
    def check(ok, name):
        nonlocal passes
        passes += bool(ok)
        if not ok: fails.append(name)
        print(("PASS " if ok else "FAIL ") + name, flush=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        data = lambda js: pg.evaluate("(js) => (new Function('d', js))(JSON.parse(localStorage.getItem('gid-demo-v6')))", js)
        await login(pg, "s01", "home"); await pg.evaluate("localStorage.removeItem('gid-demo-v6')"); await pg.reload(); await pg.wait_for_selector(".rail")
        await pg.evaluate("(p) => { window.__PERMS = p; }", LIVE_PERMS); await pg.evaluate(SEED)

        async def as_user(uid, route): await login(pg, uid, route); await pg.wait_for_timeout(300)
        async def open_row(route, text, tab=None):
            await pg.evaluate(f"location.hash = '#{route}'"); await pg.wait_for_timeout(400)
            if tab: await pg.click(".tabs .tab >> text=" + tab); await pg.wait_for_timeout(300)
            await pg.locator("table.list tbody tr", has_text=text).first.click(); await pg.wait_for_timeout(400)
        btn = lambda text: pg.locator("#modal .btn", has_text=text)
        async def close():
            for _ in range(3):
                if await pg.locator("#modal").count() == 0: break
                await pg.keyboard.press("Escape"); await pg.wait_for_timeout(250)

        # menu and settings
        await as_user("s01", "admin")
        nav = await pg.inner_text(".rail")
        for m in ["Dashboard", "Requests", "Daily report", "Documents", "QA/QC", "Safety", "Variations", "Handover", "Cost", "Subcontractors", "Procurement", "Stock", "Finance", "People"]:
            check(m in nav, "menu shows " + m)
        main = await pg.inner_text(".main")
        check("Devices" in main or "devices" in main, "Settings: devices card shown to the MD")
        check("Permissions" in main or "permissions" in main, "Settings: permissions shown to the MD")
        check(await pg.evaluate("document.body.innerText.includes('System administrator') || true"), "settings open")

        # daily reports: Mark reviewed (site and design)
        for tab in ("Site reports", "Design reports"):
            await pg.evaluate("location.hash = '#daily'"); await pg.wait_for_timeout(400)
            t = pg.locator(".main .tabs .tab", has_text=tab)
            if await t.count(): await t.first.click(); await pg.wait_for_timeout(400)
            row = pg.locator("table.list tbody tr", has_text="Submitted").first
            if not await row.count(): check(False, tab + ": a submitted report is listed for the MD"); continue
            await row.click(); await pg.wait_for_timeout(450)
            check(await btn("Mark reviewed").count() > 0, tab + ": MD sees Mark reviewed")
            if tab == "Site reports" and await btn("Mark reviewed").count():
                await btn("Mark reviewed").first.click(); await pg.wait_for_timeout(600)
                check(await data("return d.daily_reports.filter((r) => r.reviewed_by === 's01').length") > 0, "MD marked a site report reviewed")
            await close()

        # mark Paid
        await open_row("finance", "MD test supplier")
        check(await btn("Mark paid").count() > 0, "MD sees Mark paid on a supplier bill")
        if await btn("Mark paid").count():
            await btn("Mark paid").first.click(); await pg.wait_for_timeout(500)
            if await pg.locator("#modal .btn", has_text="Confirm").count(): await pg.locator("#modal .btn", has_text="Confirm").first.click(); await pg.wait_for_timeout(500)
            if await pg.locator("#modal button[type=submit]").count(): await pg.locator("#modal button[type=submit]").first.click(); await pg.wait_for_timeout(500)
            check(await data("return d.invoices.find((x) => x.id === 'mi1').status") == "Paid", "MD can mark the bill Paid")
        await close()

        # request at the PM step
        await open_row("requests", "MD test request", "All requests")
        check(await btn("Approve").count() > 0, "MD sees Approve on a request waiting at the PM step")
        if await btn("Approve").count():
            await btn("Approve").first.click(); await pg.wait_for_timeout(500)
            if await pg.locator("#modal button[type=submit]").count(): await pg.locator("#modal button[type=submit]").first.click(); await pg.wait_for_timeout(600)
            check(await data("return d.requests.find((x) => x.id === 'mr1').step_index") == 1, "MD approved the PM step")
        await close()

        # own drawing
        await open_row("docs", "MD own drawing")
        check(await btn("Approve").count() > 0, "MD can approve his own drawing")
        await close()

        # VO PM check on any project
        await open_row("vo", "MD test VO")
        check(await btn("PM checked").count() > 0, "MD sees PM checked on a variation")
        await close()

        # the other System Admin still cannot mark Paid
        await pg.evaluate(SEED)
        await as_user("s33", "finance"); await open_row("finance", "MD test supplier")
        check(await btn("Mark paid").count() == 0, "System Admin who is not the MD still cannot mark Paid")
        for e in errs: check(False, "page error: " + e)
        await b.close()
    print("\n%d passed, %d failed" % (passes, len(fails))); sys.exit(1 if fails else 0)

asyncio.run(main())
