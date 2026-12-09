"""v70 site reports today card: ✓/✗ + time per session in colour; overtime report only from 18:30."""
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
async def run(b, now, errs):
    ctx = await new_context(b, viewport={"width": 1280, "height": 900})
    await ctx.add_init_script(f"window.GID_TEST_NOW = (() => {{ const d = new Date(); const ymd = d.toLocaleDateString('en-CA', {{ timeZone: 'Asia/Phnom_Penh' }}); return ymd + 'T{now}:00+07:00'; }})()")
    pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    return ctx, pg
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx, pg = await run(b, "17:40", errs)
        await login(pg, "s01", "home")
        who = await pg.evaluate(f"""() => {{ const d = {DB}; const t = new Date().toLocaleDateString('en-CA', {{ timeZone: 'Asia/Phnom_Penh' }});
          const m = d.project_members.find(m => {{ const s = d.staff.find(x => x.id === m.staff_id); return s && /SITE/.test(s.groups) && !s.left_on; }});
          d.daily_reports = d.daily_reports.filter(r => !(r.author_id === m.staff_id && r.report_date === t));
          d.daily_reports.push({{ id: 'mk1', kind: 'Site', session: 'Morning', project_id: m.project_id, report_date: t, author_id: m.staff_id, manpower: 5, plan: 'x', status: 'Submitted', late: true, late_minutes: 12, submitted_at: t + 'T09:12:00+07:00', photos: [] }});
          localStorage.setItem('gid-demo-v6', JSON.stringify(d)); return [m.staff_id, m.project_id, d.staff.find(x => x.id === m.staff_id).name]; }}""")
        await login(pg, "s01", "daily"); await pg.wait_for_timeout(500)
        pill = pg.locator(".today-card .pill", has_text=who[2]).first
        marks = await pill.locator(".sm").evaluate_all("els => els.map(e => [e.className, e.innerText.replace(/\\s+/g, ' ').trim()])")
        check(marks[0][0] == "sm late" and "09:12" in marks[0][1], f"late morning: amber tick with time {marks[0]}")
        check(marks[1][0] == "sm no" and "✗" in marks[1][1], f"end of day after 17:00 not sent: red cross {marks[1]}")
        check(marks[2][0] == "sm wait", f"overtime not sent: grey {marks[2]}")
        check(await pg.locator(".today-card .slegend").count() == 1, "legend explains the colours")
        await pg.screenshot(path="/tmp/shots/S1-marks.png", clip={"x": 270, "y": 180, "width": 1000, "height": 520})
        # overtime blocked before 18:30
        await login(pg, who[0], "daily"); await pg.wait_for_timeout(400)
        await pg.locator(".main .btn", has_text="Site report").first.click(); await pg.wait_for_timeout(500)
        txt = await pg.locator('#modal [data-sess="Overtime"]').inner_text()
        check("18:30" in txt, f"overtime button says from 18:30 ({txt!r})")
        await pg.locator('#modal [data-sess="Overtime"]').click(); await pg.wait_for_timeout(300)
        await pg.locator("#sd-go").click(); await pg.wait_for_timeout(500)
        toast = await pg.locator(".toast, #toasts").all_inner_texts()
        check(any("opens at 18:30" in t for t in toast), f"overtime refused before 18:30 {toast}")
        await ctx.close()
        ctx, pg = await run(b, "18:45", errs)
        await login(pg, who[0], "daily"); await pg.wait_for_timeout(400)
        await pg.locator(".main .btn", has_text="Site report").first.click(); await pg.wait_for_timeout(500)
        await pg.locator('#modal [data-sess="Overtime"]').click(); await pg.wait_for_timeout(300)
        await pg.locator("#sd-go").click(); await pg.wait_for_timeout(500)
        toast = await pg.locator(".toast, #toasts").all_inner_texts()
        check(not any("opens at 18:30" in t for t in toast), f"after 18:30 the time rule does not block {toast}")
        await ctx.close()
        check(not errs, f"no errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)
asyncio.run(main())
