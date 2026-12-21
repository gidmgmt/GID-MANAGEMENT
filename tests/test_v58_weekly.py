"""v58: weekly progress report for the client: draft from the week's daily reports, planned dates once per project,
latest 6 photos, MD review shown on the sheet only after the MD reviews it, PDF in English and Khmer without a generated date."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login
_src = open(os.path.join(os.path.dirname(__file__), "test_pdf_export.py")).read()
HOOK = _src.split('HOOK = r"""', 1)[1].split('"""', 1)[0]  # the PDF check of test_pdf_export.py (text cut or overflowing)

passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
TEXTS = """(() => { window.__pdfTexts = []; let real; Object.defineProperty(window, 'html2canvas', { configurable: true,
  get: () => real && ((el, o) => { try { window.__pdfTexts.push(el.innerText); } catch (e) {} return real(el, o); }), set: (v) => { real = v; } }); })();"""

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, viewport={"width": 1280, "height": 900}); await ctx.add_init_script(HOOK); await ctx.add_init_script(TEXTS); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s03", "daily"); await pg.wait_for_timeout(2000)   # let the start-up saves (document reminders, alerts, ~1.5 s) finish first, or they overwrite the photos written below
        # give last week's DEMO-101 site reports 9 photos at different times (the sheet must take the newest 6)
        await pg.evaluate(f"""(() => {{ const d = {DB}; const pp = (x) => x.toLocaleDateString('en-CA', {{ timeZone: 'Asia/Phnom_Penh' }});
          const t = new Date(pp(new Date()) + 'T12:00:00+07:00'); const dow = (t.getUTCDay() + 6) % 7; const mon = new Date(t); mon.setUTCDate(t.getUTCDate() - dow - 7);
          const day = (k) => {{ const x = new Date(mon); x.setUTCDate(mon.getUTCDate() + k); return pp(x); }};
          const px = (c) => 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="' + c + '"/></svg>');
          const cols = ['#111', '#222', '#333', '#444', '#555', '#666', '#777', '#888', '#999'];
          [0, 2, 4].forEach((k, j) => d.daily_reports.push({{ id: 'wk-ph' + k, kind: 'Site', session: 'End of day', project_id: 'p1', author_id: 's11', report_date: day(k), submitted_at: day(k) + 'T10:0' + j + ':00Z',
            manpower: 20 + k, weather: 'Sunny', work_done: 'Item ' + k, issues: '', plan: 'Next ' + k, photos: cols.slice(j * 3, j * 3 + 3).map(px), captions: ['a', 'b', 'c'], status: 'Submitted', trades: [] }}));
          localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }})()""")
        await login(pg, "s03", "daily"); await pg.wait_for_timeout(400)
        await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(500)
        check(await pg.locator(".wk-due").count() == 1, "PM sees the draft ready to check for last week")
        await pg.locator(".wk-due .btn", has_text="DEMO-101").first.click(); await pg.wait_for_timeout(800)
        summ = await pg.input_value('#modal [data-f="summary"]')
        check(len(summ) > 30, f"summary written by the system ({summ[:60]!r})")
        check(await pg.locator("#modal .wk-p").count() >= 2, "progress per work package")
        # latest 6 photos of last week
        want = await pg.evaluate(f"""(() => {{ const d = {DB}; const pp = (x) => x.toLocaleDateString('en-CA', {{ timeZone: 'Asia/Phnom_Penh' }});
          const t = new Date(pp(new Date()) + 'T12:00:00+07:00'); const dow = (t.getUTCDay() + 6) % 7; const mon = new Date(t); mon.setUTCDate(t.getUTCDate() - dow - 7); const ws = pp(mon); const sat = new Date(mon); sat.setUTCDate(mon.getUTCDate() + 5); const we = pp(sat);
          const reps = d.daily_reports.filter(r => r.kind !== 'Design' && r.project_id === 'p1' && r.report_date >= ws && r.report_date <= we);
          const ph = []; reps.forEach(r => (r.photos || []).forEach((s, i) => ph.push([String(r.submitted_at || r.report_date), i, s])));
          ph.sort((a, b) => b[0].localeCompare(a[0]) || b[1] - a[1]); return {{ n: ph.length, top: ph.slice(0, 6).map(x => x[2].slice(0, 60)) }}; }})()""")
        got = await pg.evaluate("[...document.querySelectorAll('#modal .wk-ph img')].map(i => i.getAttribute('src').slice(0, 60))")
        check(want["n"] >= 9 and len(got) == 6 and got == want["top"], f"photos = the newest {len(got)} of {want['n']} photos of the week")
        # planned dates once per project
        await pg.click("#wk-plan"); await pg.wait_for_timeout(500)
        n = await pg.locator("#modal .pd-s").count()
        for i in range(n):
            await pg.locator("#modal .pd-s").nth(i).fill("2026-08-01"); await pg.locator("#modal .pd-e").nth(i).fill("2027-03-31")
        await pg.click("#pd-go"); await pg.wait_for_timeout(800)
        sc = await pg.evaluate(f"{DB}.projects.find(p => p.id === 'p1').scopes")
        check(all(x.get("plan_start") == "2026-08-01" for x in sc), "planned dates saved on the project")
        check(await pg.locator("#modal .warn-t").count() == 0, "planned progress is now worked out")
        await pg.locator("#modal .wk-p").first.fill("66")
        await pg.click("#wk-ready"); await pg.wait_for_timeout(600)
        # v93: last week is closed, so changing its % is a correction: the PM types a reason
        if await pg.locator("#modal #wk-why").count():
            await pg.fill("#modal #wk-why", "Corrected after site walk"); await pg.click("#wk-ready")
        await pg.wait_for_timeout(1200)
        w = await pg.evaluate(f"{DB}.weekly_reports")
        check(len(w) == 1 and w[0]["status"] == "Ready" and w[0]["planned"] is not None, f"weekly report saved ({w[0]['status'] if w else '-'}, planned {w[0].get('planned') if w else '-'})")
        sc2 = await pg.evaluate(f"{DB}.projects.find(p => p.id === 'p1').scopes")
        check(sc2[0]["progress"] == 66 and sc2[0].get("plan_start") == "2026-08-01", "progress typed in the report updates the project (planned dates kept)")
        sheet = await pg.locator("#modal .wk-sheet").inner_text()
        check("Approved by" not in sheet and "APPROVED BY" not in sheet.upper(), "not reviewed by the MD: no Approved by on the sheet")
        check(await pg.locator("#modal", has_text="Waiting for your review").count() == 0, "the PM does not see the MD review status")
        check("generated" not in sheet.lower(), "no generated date on the sheet")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        check(await pg.locator("table.list th", has_text="MD review").count() == 0, "no MD review column for the PM")
        # MD (same browser, so the same demo data)
        await login(pg, "s01", "daily"); await pg.wait_for_timeout(300)
        await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(500)
        check(await pg.locator("table.list td", has_text="Not yet").count() == 1, "MD sees MD review: Not yet")
        await pg.locator("table.list tbody tr").first.click(); await pg.wait_for_timeout(800)
        check(await pg.locator("#modal", has_text="Waiting for your review").count() == 1, "MD sees Waiting for your review")
        for lang, label in (("en", "PDF English"), ("km", "PDF ខ្មែរ")):
            await pg.evaluate("window.__pdfTexts = []; window.__pdfIssues = []")
            if not await pg.locator("#modal .btn", has_text=label).count():
                await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
                await login(pg, "s01", "daily"); await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(400)
                await pg.locator("table.list tbody tr").first.click(); await pg.wait_for_timeout(800)
            try:
                async with pg.expect_download(timeout=30000): await pg.locator("#modal .btn", has_text=label).first.click()
                ok = True
            except Exception as e: ok = False
            texts = " ".join(await pg.evaluate("window.__pdfTexts"))
            check(ok, f"PDF {lang} made")
            check("generated" not in texts.lower() and "Green In Design" in texts, f"PDF {lang}: footer without a generated date")
            check(("Approved by" not in texts) if lang == "en" else True, f"PDF {lang}: no Approved by before the MD review")
            issues = await pg.evaluate("window.__pdfIssues")
            check(not issues, f"PDF {lang}: no text cut or overflowing {issues[:3]}")
        if not await pg.locator("#modal .btn", has_text="Mark reviewed").count():
            await login(pg, "s01", "daily"); await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(400)
            await pg.locator("table.list tbody tr").first.click(); await pg.wait_for_timeout(800)
        await pg.locator("#modal .btn", has_text="Mark reviewed").click(); await pg.wait_for_timeout(1000)
        w = await pg.evaluate(f"{DB}.weekly_reports[0]")
        check(w.get("md_reviewed_by") == "s01", "MD review saved")
        await pg.locator("table.list tbody tr").first.click(); await pg.wait_for_timeout(800)
        sheet = await pg.locator("#modal .wk-sheet").inner_text()
        check("Phan Vibol" in sheet and "APPROVED BY" in sheet.upper(), "after the review the sheet shows Approved by the MD")
        # v59: remove (kept as Removed, hidden), then a new draft can be made for the same week
        await login(pg, "s03", "daily"); await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(400)
        await pg.locator("table.list tbody tr").first.click(); await pg.wait_for_timeout(700)
        await pg.locator("#modal .btn", has_text="Remove").first.click(); await pg.wait_for_timeout(400)
        await pg.fill('#modal textarea[name="reason"]', "Made by mistake"); await pg.locator("#modal .btn.primary", has_text="Remove").click(); await pg.wait_for_timeout(1000)
        w = await pg.evaluate(f"{DB}.weekly_reports[0]")
        check(bool(w.get("removed_at")) and w.get("removed_reason") == "Made by mistake", "Remove keeps the report as removed with the reason")
        await login(pg, "s03", "daily"); await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(500)
        check(await pg.locator("table.list tbody tr", has_text="WPR-").count() == 0 and await pg.locator(".wk-due .btn", has_text="DEMO-101").count() == 1, "removed report hidden; a new draft for that week is offered again")

        # phone: editor fits
        await pg.set_viewport_size({"width": 390, "height": 844})
        await login(pg, "s03", "daily"); await pg.wait_for_timeout(300)
        await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(400)
        await pg.locator(".wk-due .btn", has_text="DEMO-101").first.click(); await pg.wait_for_timeout(900)
        wide = await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
        check(not wide, "phone: the editor fits the screen")
        await pg.screenshot(path="/tmp/v58-phone-editor.png", full_page=False)
        await ctx.close()
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
