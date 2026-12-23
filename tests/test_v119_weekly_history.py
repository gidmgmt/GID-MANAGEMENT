"""v119 (bug, Jack: ORCHID weekly report W51 all 0%): progress saved before the weekly rows is read from the history.
p3 like ORCHID: history 54 / 69 / 73, first weekly row this week 81.8, a draft for last week saved with 0%."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
fails, n = [], 0
def check(ok, name):
    global n
    n += 1; print(("PASS " if ok else "FAIL ") + name, flush=True)
    if not ok: fails.append(name)
SEED = """((sent) => { const d = %s;
  const pp = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Phnom_Penh'}).format(new Date());
  const add = (s, n) => { const x = new Date(s + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const sun = add(pp, (7 - new Date(pp + 'T00:00:00Z').getUTCDay()) %% 7), mon = add(sun, -6), p = d.projects.find(x => x.id === 'p3');
  const T = ['Structure','Architecture','Electrical','MVAC','HVAC','ELV'], W = [7,60,10,6,9,8];
  p.start_date = add(mon, -56); p.end_date = add(sun, -2); p.status = 'Active'; p.progress = 81.8;
  const mk = v => T.map((t, i) => ({ scope: t, weight: W[i], progress: v[i] }));
  p.scopes = mk([100,75,95,90,90,85]);
  for (const t of ['progress_snapshots','plan_versions','weekly_reports']) d[t] = (d[t] || []).filter(x => x.project_id !== 'p3');
  d.audit_log = d.audit_log.filter(x => x.record_id !== 'p3');
  const lg = (day, tot, v) => d.audit_log.push({ id: 'lg' + day, at: day + 'T08:00:00.000Z', actor_id: 's05', action: 'Updated', tbl: 'projects', record_id: 'p3', summary: p.code + ' progress ' + tot + '%% (' + T.map((t, i) => t + ' ' + v[i] + '%%').join(', ') + ')' });
  lg(add(mon, -15), 54, [100,30,30,30,35,30]); lg(add(mon, -10), 69, [95,65,70,60,70,75]); lg(add(mon, -7), 73, [98,70,75,65,75,75]); lg(add(mon, 1), 81.8, [100,75,95,90,90,85]);
  d.progress_snapshots.push({ id: 'ps-p3-' + sun, project_id: 'p3', week_end: sun, actual: 81.8, updated_by: 's05', entered_by: 's05', packages: mk([100,75,95,90,90,85]), history: [] });
  d.weekly_reports.push({ id: 'wr0', project_id: 'p3', week_start: add(mon, -7), week_no: 51, status: sent ? 'Sent to client' : 'Draft', actual: 0, planned: 98.1, summary: 'Works done. Overall progress is 0%% against a planned 98.1%%.', works: 'a', lookahead: 'b', issues: [], safety: {}, prepared_by: 's05',
    packages: mk([0,0,0,0,0,0]).map(x => ({ ...x, last: 0, planned: 98.1 })) });
  localStorage.setItem('gid-demo-v6', JSON.stringify(d)); })""" % DB
async def openrep(pg):
    await pg.evaluate("location.hash = '#daily'"); await pg.wait_for_timeout(500)
    await pg.locator("button, [role=tab]").filter(has_text="Weekly (client)").first.click(); await pg.wait_for_timeout(500)
    row = pg.locator("tr").filter(has_text="W51").first; t = await row.inner_text(); await row.click(); await pg.wait_for_timeout(700)
    return t
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); errs = []
        for sent in (False, True):
            ctx = await new_context(b, phone=True); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(400)
            await pg.evaluate(SEED + "(" + str(sent).lower() + ")"); await pg.reload(); await pg.wait_for_timeout(800)
            row = await openrep(pg); txt = await pg.locator("#modal").inner_text()
            if sent:
                check("73%" not in txt, "sent report is never changed"); await ctx.close(); continue
            check("73%" in row, "list shows 73%: " + row.replace("\n", " ")[:80])
            check("Overall progress is 73%" in txt, "summary text 73%")
            sc = pg.locator("#modal .wk-sheet table").first
            check(all(x in txt for x in ["98%", "70%", "65%", "95%"]) and "Not started" not in txt and "+4.4%" in txt, "trades from the history, last week 68.6, +4.4 this week")
            await pg.locator("#modal .wr-sc").scroll_into_view_if_needed(); await pg.screenshot(path="/tmp/v119-report.png")
            await pg.get_by_role("button", name="Edit", exact=True).click(); await pg.wait_for_timeout(500)
            t2 = await pg.locator("#modal").inner_text(); check("Overall: 73%" in t2, "editor shows 73%")
            await pg.locator("#wk-save").click(); await pg.wait_for_timeout(600)
            check(await pg.evaluate(f"{DB}.weekly_reports.find(x => x.id === 'wr0').actual") == 73, "Save draft stores 73%")
            await pg.evaluate("location.hash = '#projects/p3'"); await pg.wait_for_timeout(1200)
            fig = pg.locator(".scv-info").first; await fig.scroll_into_view_if_needed()
            await pg.wait_for_timeout(300); await pg.screenshot(path="/tmp/v119-curve.png")
            ys = await pg.evaluate("[...document.querySelectorAll('.fig svg')].flatMap(s => [...s.querySelectorAll('.scv-dot')]).map(c => +c.getAttribute('cy'))")
            check(len(ys) == 4 and ys == sorted(ys, reverse=True), f"S-curve: 4 real points, rising {ys}")
            lab = await pg.evaluate("(() => { const s = [...document.querySelectorAll('.fig svg')].find(s => s.querySelector('.scv-dot')); const y = t => +[...s.querySelectorAll('text')].find(e => e.textContent === t).getAttribute('y') - 4; const y0 = y('0%'), y1 = y('100%'); return [...s.querySelectorAll('.scv-dot')].map(c => Math.round((y0 - +c.getAttribute('cy')) / (y0 - y1) * 1000) / 10); })()")
            check(all(abs(a - b) < .3 for a, b in zip(lab, [54, 69, 73, 81.8])), f"S-curve points = exactly what the team saved {lab}")
            await ctx.close()
        for e in errs: check(False, "page error " + e)
        await b.close()
    print(f"{n - len(fails)} passed, {len(fails)} failed"); sys.exit(bool(fails))
asyncio.run(main())
