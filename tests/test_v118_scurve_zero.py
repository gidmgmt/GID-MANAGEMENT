"""v118 (bug, Jack: ORCHID S-curve flat at 0% for weeks 1-8, then a jump to 81.8% in week 9).
Cause: a weekly client report made for week 8 (no progress row that week) was saved with actual 0%; the S-curve took it as a
real point, and the weeks before it were scaled to 0.

- chart   project p3, start 8 weeks ago, only this week's progress row (81.8%) + a weekly report last week with actual 0:
          the actual line must rise from the start (no run of 0% points), not sit at 0 and jump.
- (weekly drafts: weekProgress uses the project progress for a recent week with no row; covered by test_v94 same part)
"""
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
passes, fails = 0, []


def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)


SEED = """(() => {
  const d = %s;
  const pp = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Phnom_Penh'}).format(new Date());
  const add = (s, n) => { const x = new Date(s + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const dow = new Date(pp + 'T00:00:00Z').getUTCDay(), sun = add(pp, (7 - dow) %% 7), mon = add(sun, -6);
  const p = d.projects.find(x => x.id === 'p3');
  p.start_date = add(mon, -56); p.end_date = add(sun, 2); p.status = 'Active'; p.progress = 81.8;
  const W = (p.scopes || []).filter(s => Number(s.share) > 0);
  d.progress_snapshots = (d.progress_snapshots || []).filter(x => x.project_id !== 'p3');
  d.plan_versions = (d.plan_versions || []).filter(x => x.project_id !== 'p3');
  d.progress_snapshots.push({ id: 'ps-p3-' + sun, project_id: 'p3', week_end: sun, actual: 81.8, imported: false, updated_by: 's05', updated_at: new Date().toISOString(),
    packages: W.map(s => ({ scope: s.scope, weight: Number(s.share), progress: 81.8, typed: true, steps_done: [] })) });
  d.weekly_reports = (d.weekly_reports || []).filter(x => x.project_id !== 'p3');
  d.weekly_reports.push({ id: 'wr-zero', project_id: 'p3', week_start: add(mon, -7), week_no: 1, status: 'Draft', actual: 0, planned: 90, packages: [], prepared_by: 's05', created_at: new Date().toISOString() });
  localStorage.setItem('gid-demo-v6', JSON.stringify(d));
  return { sun, mon };
})()""" % DB


async def main():
    errs = []
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        ctx = await new_context(b); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(500)
        wk = await pg.evaluate(SEED)
        await pg.reload(); await pg.wait_for_timeout(800)
        await pg.evaluate("location.hash = '#projects/p3'"); await pg.wait_for_timeout(1200)
        fig = pg.locator(".scurve .fig svg, .fig svg").first
        await fig.wait_for(timeout=10000)
        info = await pg.evaluate("""(() => {
          const svg = [...document.querySelectorAll('.fig svg')].find(s => s.querySelector('path[stroke-width="3"]'));
          if (!svg) return null;
          const path = svg.querySelector('path[stroke-width="3"]').getAttribute('d');
          const nums = path.match(/-?[0-9.]+/g).map(Number), pts = [];
          // endpoints: M x y, then every 6th pair (C x1 y1 x2 y2 x y)
          pts.push([nums[0], nums[1]]); for (let i = 2; i + 5 < nums.length + 1; i += 6) pts.push([nums[i + 4], nums[i + 5]]);
          const zero = [...svg.querySelectorAll('text')].find(t => t.textContent === '0%');
          return { pts, zeroY: zero ? Number(zero.getAttribute('y')) - 4 : null };
        })()""")
        check(info is not None, "chart: actual line drawn")
        if info:
            pts, zy = info["pts"], info["zeroY"]
            at0 = [p for p in pts[1:] if zy is not None and abs(p[1] - zy) < 0.6]
            check(len(pts) >= 8, f"chart: actual line runs from the start ({len(pts)} points)")
            check(not at0, f"chart: no week after the first sits at 0% ({len(at0)} at 0%)")
            ys = [p[1] for p in pts]
            check(all(ys[i + 1] <= ys[i] + 0.6 for i in range(len(ys) - 1)), "chart: actual never goes down")
        txt = await pg.evaluate("document.querySelector('.scurve, .apks.sc4') ? document.querySelector('.apks.sc4').innerText : ''")
        check("81.8%" in txt, "chart: Actual box shows 81.8%")
        await ctx.close()
        await b.close()
    for e in errs: check(False, "page error " + e)
    print(f"\n{passes} passed, {len(fails)} failed")
    for f in fails: print("  FAIL", f)
    sys.exit(1 if fails else 0)

asyncio.run(main())
