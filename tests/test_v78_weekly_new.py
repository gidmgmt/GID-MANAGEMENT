"""v78: New weekly report with more than one project opens the editor (the form used to close it at once)."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from harness import new_context, login
from playwright.async_api import async_playwright
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
async def run(b, who):
    ctx = await new_context(b, viewport={"width": 1280, "height": 900}); pg = await ctx.new_page(); errs=[]
    pg.on("pageerror", lambda e: errs.append(str(e)[:300])); pg.on("console", lambda m: errs.append("C:"+m.text[:200]) if m.type=="error" and "ERR_FAILED" not in m.text else None)
    await login(pg, who, "daily"); await pg.wait_for_timeout(300)
    await ctx.add_init_script(f"""(() => {{ if (sessionStorage.getItem("dimdone")) return; const raw = localStorage.getItem("gid-demo-v6"); if (!raw) return; const d = JSON.parse(raw); sessionStorage.setItem("dimdone","1");
      d.projects.push({{ id: 'pdim', code: 'GID-DIMSUM-002', name: 'DIMSUM Emperor', status: 'Active', pm_id: 's03', start_date: '2026-11-19', end_date: '2027-02-04', progress: 0,
        scopes: [{{scope:'Structure',weight:38,progress:0}},{{scope:'Architecture',weight:38,progress:60}},{{scope:'Electrical',weight:15,progress:0}},{{scope:'Plumbing',weight:9,progress:20}}] }});
      [['s31','Senior Quantity Surveyor'],['s10','Senior Site Engineer']].forEach(([s,r],i) => d.project_members.push({{ id:'pm-dim'+i, project_id:'pdim', staff_id:s, role:r }}));
      ['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12'].forEach((day,k) => d.daily_reports.push({{ id:'dimr'+k, kind:'Site', session: k%2?'Morning':'End of day', project_id:'pdim', author_id:'s10', report_date: day, submitted_at: day+'T02:00:00Z', manpower: 10, weather:'Sunny', work_done:'Work '+k, issues:'', plan:'Plan', photos:[], status:'Submitted', trades:[] }}));
      localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }})()""")
    await login(pg, who, "daily"); await pg.wait_for_timeout(400)
    await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(500)
    print(who, "due card:", await pg.locator(".wk-due").count(), "new btn:", await pg.locator(".main .btn", has_text="New weekly report").count())
    await pg.locator(".main .btn", has_text="New weekly report").click(); await pg.wait_for_timeout(500)
    if await pg.locator("#modal select[name=project_id]").count():
        print(" options:", await pg.evaluate("[...document.querySelectorAll('#modal select[name=project_id] option')].map(o=>o.textContent)"))
        wk = await pg.input_value("#modal input[name=week]"); td = await pg.evaluate("new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' })")
        if wk != td: FAILS.append(who + " day is not today: " + wk)
        await pg.select_option("#modal select[name=project_id]", "pdim"); await pg.fill("#modal input[name=week]", "2026-12-12")
        print(" modal btns:", await pg.evaluate("[...document.querySelectorAll('#modal button')].map(b=>b.textContent+'|'+b.className)"))
        await pg.locator("#modal button", has_text="Start").click(); await pg.wait_for_timeout(1000)
        print(" modal now:", (await pg.locator("#modal").inner_text())[:300].replace("\n"," / "))
    print(" editor head:", await pg.locator("#modal .wk-head").all_inner_texts())
    if await pg.locator("#wk-save").count():
        await pg.click("#wk-save"); await pg.wait_for_timeout(800)
        saved = await pg.evaluate(f"{DB}.weekly_reports.filter(w=>w.project_id==='pdim').map(w=>[w.week_start,w.status])")
        print(" saved:", saved)
        if saved != [["2026-12-07", "Draft"]]: FAILS.append(who + " not saved")
    else: FAILS.append(who + " editor did not open")
    if errs: FAILS.append(who + " errors")
    print(" toasts:", await pg.locator(".toast").all_inner_texts()); print(" errs:", errs)
    await ctx.close()
FAILS = []
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w in ["s03","s33","s01","s10","s31"]: await run(b, w)
        await b.close()
    print(("%d failed: %s" % (len(FAILS), FAILS)) if FAILS else "5 passed, 0 failed")
asyncio.run(main())
