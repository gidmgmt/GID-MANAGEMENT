"""v33: site reports
1. Copy last report, then change the text: the report sent is exactly what is on the screen, even when the phone
   keyboard did not report the change to the app (the cause of the 4 Dec 2026 complaint is covered by the send-later
   test in test_pilot_modes; this covers the screen side).
2. A second morning report on the same day is refused with a message that points to Edit report.
3. Edit report: only the person who sent it sees it; text, weather, workers and photos change; location, distance,
   project, date, session and send time do not; the edit time is shown; a reviewed report goes back to Submitted.
Run from the repo root:  GID_TEST_LIBS=... python3 tests/test_v33_daily_edit.py
"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

SEED = """() => { const k = 'gid-demo-v6', d = JSON.parse(localStorage.getItem(k));
  const pp = (off) => new Date(Date.now() + off * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' });
  d.daily_reports = d.daily_reports.filter((r) => r.author_id !== 's11');
  d.daily_reports.push({ id: 'yd1', kind: 'Site', session: 'Morning', project_id: 'p1', report_date: pp(-1), author_id: 's11', weather: 'Sunny', manpower: 12,
    trades: [{ trade: 'GID site staff', workers: 12 }], work_done: '', issues: '', plan: 'OLD PLAN FROM YESTERDAY', safety_note: '', photos: [], captions: [], status: 'Submitted', reviewed_by: '',
    submitted_at: new Date(Date.now() - 86400000).toISOString(), created_at: new Date(Date.now() - 86400000).toISOString(), lat: 11.55, lng: 104.92, distance_m: 35, loc_status: 'On site', loc_note: '', late: false, late_minutes: 0 });
  localStorage.setItem(k, JSON.stringify(d)); }"""
GEO = {"latitude": 11.5564, "longitude": 104.9282}

async def main():
    fails, passes = [], 0
    def check(ok, name):
        nonlocal passes
        passes += bool(ok)
        if not ok: fails.append(name)
        print(("PASS " if ok else "FAIL ") + name, flush=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, phone=True, geolocation=GEO, permissions=["geolocation"]); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        data = lambda js: pg.evaluate("(js) => (new Function('d', js))(JSON.parse(localStorage.getItem('gid-demo-v6')))", js)
        await login(pg, "s11", "daily"); await pg.evaluate(SEED)
        # the project's site pin at the test location, so the report is "On site"
        await pg.evaluate("""(g) => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)); const pr=d.projects.find(x=>x.id==='p1'); pr.lat=g.latitude; pr.lng=g.longitude; localStorage.setItem(k, JSON.stringify(d)); }""", GEO)
        await login(pg, "s11", "daily"); await pg.wait_for_timeout(600)

        async def open_form(session):
            await pg.locator(".main .btn.primary").first.click(); await pg.wait_for_timeout(900)
            await pg.locator("#modal [data-sess]", has_text=session).first.click(); await pg.wait_for_timeout(300)
            # choose the project of the seeded report
            await pg.select_option('#modal select[data-f="project_id"]', "p1"); await pg.wait_for_timeout(1500)

        # 1. copy, then a change the keyboard never reported (value set without an input event)
        await open_form("Morning")
        await pg.click("#sd-copy"); await pg.wait_for_timeout(400)
        check(await pg.input_value('#modal textarea[data-f="plan"]') == "OLD PLAN FROM YESTERDAY", "Copy last report fills yesterday's plan")
        await pg.evaluate("""() => { const t = document.querySelector('#modal textarea[data-f="plan"]'); t.value = 'NEW PLAN TODAY: tiles level 3'; }""")
        await pg.click("#sd-go"); await pg.wait_for_timeout(1500)
        plan = await data("const r = d.daily_reports.filter((x) => x.author_id === 's11' && x.id !== 'yd1'); return r.length ? r[r.length - 1].plan : null")
        check(plan == "NEW PLAN TODAY: tiles level 3", "report sent with the text on the screen (got %r)" % plan)
        for _ in range(3):
            if await pg.locator("#modal").count() == 0: break
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)

        # 2. a second morning report today is refused, pointing to Edit report
        await open_form("Morning")
        await pg.fill('#modal textarea[data-f="plan"]', "second try")
        await pg.fill('#modal input[data-f="manpower"]', "5")
        await pg.click("#sd-go"); await pg.wait_for_timeout(700)
        toast = await pg.evaluate("Array.from(document.querySelectorAll('.toast')).map(t => t.innerText).join(' | ')")
        check("Edit report" in toast, "second morning report refused with a pointer to Edit report (%s)" % toast[:120])
        for _ in range(3):
            if await pg.locator("#modal").count() == 0: break
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)

        # 3. edit the report just sent
        rid = await data("const r = d.daily_reports.filter((x) => x.author_id === 's11' && x.id !== 'yd1'); return r[r.length - 1].id")
        before = await data(f"return d.daily_reports.find((x) => x.id === '{rid}')")
        await pg.evaluate(f"""() => {{ const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)); const r=d.daily_reports.find(x=>x.id==='{rid}'); r.status='Reviewed'; r.reviewed_by='s03'; localStorage.setItem(k, JSON.stringify(d)); }}""")
        await login(pg, "s11", "daily"); await pg.wait_for_timeout(600)
        await pg.locator("table.list tbody tr, .list-cards > *, .cards .card", has_text="Morning").filter(has_text="DEMO-101").first.click(); await pg.wait_for_timeout(600)
        check(await pg.locator("#modal .btn", has_text="Edit report").count() == 1, "the person who sent it sees Edit report")
        await pg.locator("#modal .btn", has_text="Edit report").first.click(); await pg.wait_for_timeout(700)
        check(await pg.locator("#modal [data-sess]").count() == 0, "edit: the session cannot be changed")
        check(await pg.locator('#modal select[data-f="project_id"]').is_disabled(), "edit: the project cannot be changed")
        loc = await pg.inner_text("#sd-loc")
        check("Location when sent" in loc and "cannot be changed" in loc, "edit: location shown as fixed")
        check(await pg.locator("#sd-copy").count() == 0, "edit: no Copy last report")
        await pg.fill('#modal textarea[data-f="plan"]', "EDITED PLAN: ceiling grid")
        await pg.select_option('#modal select[data-f="weather"]', "Cloudy")
        await pg.locator("#modal .btn", has_text="Save changes").click(); await pg.wait_for_timeout(1200)
        after = await data(f"return d.daily_reports.find((x) => x.id === '{rid}')")
        check(after["plan"] == "EDITED PLAN: ceiling grid" and after["weather"] == "Cloudy", "edit saved: plan and weather changed")
        same = all(after.get(k) == before.get(k) for k in ("lat", "lng", "distance_m", "loc_status", "submitted_at", "project_id", "report_date", "session", "author_id", "late"))
        check(same, "edit kept location, distance, send time, project, date and session")
        check(bool(after.get("edited_at")) and after.get("edited_by") == "s11", "edit time and person recorded")
        check(after["status"] == "Submitted" and not after.get("reviewed_by"), "a reviewed report goes back to Submitted after an edit")
        log = await data(f"return d.audit_log.filter((a) => a.record_id === '{rid}' && /Edited/.test(a.summary)).length")
        check(log >= 1, "the edit is in the activity log")
        await pg.locator("table.list tbody tr, .list-cards > *, .cards .card", has_text="Morning").filter(has_text="DEMO-101").first.click(); await pg.wait_for_timeout(600)
        check("Edited" in await pg.inner_text("#modal"), "the report shows it was edited")
        await pg.keyboard.press("Escape")

        # someone else (the PM) sees no Edit report
        await login(pg, "s03", "daily"); await pg.wait_for_timeout(600)
        row = pg.locator("table.list tbody tr, .list-cards > *, .cards .card", has_text="DEMO-101").filter(has_text="Morning").first
        if await row.count():
            await row.click(); await pg.wait_for_timeout(500)
            check(await pg.locator("#modal .btn", has_text="Edit report").count() == 0, "another person does not see Edit report")
        for e in errs: check(False, "page error: " + e)
        await b.close()
    print("\n%d passed, %d failed" % (passes, len(fails))); sys.exit(1 if fails else 0)

asyncio.run(main())
