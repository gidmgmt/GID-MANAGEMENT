"""v94 (decided by Jack): ONE "Progress" window per project replaces Update progress, Progress this week, Plan & weights
and the % boxes of the weekly report.

- site    s10 site engineer on a phone (390): project p3 → Progress; + button (steps of 5), typed value; Save writes this week's
          row ps-p3-<sunday> and the project's scopes; buttons >= 40 px; no sideways scroll; no plan version made by s10.
- floor   s10 cannot save below last week's saved % (toast, nothing written); − stops at the floor.
- pm      s05 (PM of p3) goes below with a Reason box → history line with the reason; first save by a planner = plan version 1.
- qs      s31 QS on p1: Weights (QS) total must be 100 (refused at 105); Use BOQ → 100 → Save makes plan version 2, version 1 kept.
- same    project page Progress = S-curve Actual = saved %; dashboard S-curve row; weekly report shows the row read-only with
          "Update in Progress".
- old     no "Update progress" / "Progress this week" / "Plan & weights" button anywhere (home, project page, weekly editor).
Screenshots in /tmp/v94shots.
"""
import asyncio, datetime, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

SHOTS = "/tmp/v94shots"
os.makedirs(SHOTS, exist_ok=True)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
OLD = ["Update progress", "Progress this week", "Plan & weights", "Plan &amp; weights"]
passes, fails = 0, []


def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)


async def db(pg, expr):
    return await pg.evaluate(f"(() => {{ const d = {DB}; return {expr}; }})()")


async def page(b, errs, tag, phone=False, user="s01", route="dashboard"):
    ctx = await new_context(b, phone=phone); pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{tag}: {str(e)[:200]}"))
    await login(pg, user, route); await pg.wait_for_timeout(500)
    return ctx, pg


async def sunday(pg):
    return await pg.evaluate("(() => { const s = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Phnom_Penh'}).format(new Date()); const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + (7 - d.getUTCDay()) % 7); return d.toISOString().slice(0, 10); })()")


async def no_old(pg, tag):
    txt = await pg.evaluate("[...document.querySelectorAll('button, .btn')].map(b => b.textContent.trim()).join('|')")
    left = [o for o in OLD if o in txt]
    check(not left, f"{tag}: no old progress buttons ({left})")


async def open_prog(pg, pid):
    await pg.evaluate(f"location.hash = '#projects/{pid}'"); await pg.wait_for_timeout(600)
    await pg.locator(".phub-acts .btn", has_text=re.compile(r"^\s*Progress\s*$")).first.click()
    await pg.wait_for_selector("#modal .pgw"); await pg.wait_for_timeout(200)


async def vals(pg):
    return await pg.locator("#modal .pgw-in").evaluate_all("els => els.map(e => Number(e.value))")


async def toast_text(pg):
    await pg.wait_for_timeout(300)
    return " ".join(await pg.locator(".toast, #toast, .toasts > *").all_inner_texts())


async def part_site(b, errs):
    tag = "site s10 phone"
    ctx, pg = await page(b, errs, tag, phone=True, user="s10")
    await no_old(pg, tag + " home")
    home = await pg.evaluate("[...document.querySelectorAll('.btn')].some(b => b.textContent.trim() === 'Progress')")
    check(home, f"{tag}: home has one Progress button")
    await open_prog(pg, "p3")
    await no_old(pg, tag + " project page")
    sizes = await pg.locator("#modal .pgw-b").evaluate_all("els => els.map(e => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); })")
    check(sizes and min(sizes) >= 40, f"{tag}: − / + buttons >= 40 px ({min(sizes) if sizes else None})")
    sw = await pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
    check(sw[0] <= sw[1], f"{tag}: no sideways scroll {sw}")
    v0 = await vals(pg)
    # row 1 (Architecture) +, row 2 (Landscape) typed
    await pg.locator("#modal .pgw-row").nth(1).locator(".pgw-b[data-d='5']").click()
    exp1 = min(100, (int(v0[1] // 5) + 1) * 5)
    typed = min(100, v0[2] + 2.5)
    await pg.locator("#modal .pgw-row").nth(2).locator(".pgw-in").fill(str(typed))
    await pg.locator("#modal .pgw-row").nth(2).locator(".pgw-in").dispatch_event("change")
    v1 = await vals(pg)
    check(v1[1] == exp1, f"{tag}: + goes to the next step of 5 ({v0[1]} → {v1[1]}, want {exp1})")
    check(v1[2] == typed, f"{tag}: typed value kept with one decimal ({v1[2]})")
    done = await pg.locator("#pgw-done").inner_text()
    await pg.screenshot(path=f"{SHOTS}/s10-progress-phone.png")
    await pg.locator("#pgw-save").click(); await pg.wait_for_timeout(700)
    check(await pg.locator("#modal .pgw").count() == 0, f"{tag}: window closes after Save")
    we = await sunday(pg)
    snap = await db(pg, f"d.progress_snapshots.find(s => s.id === 'ps-p3-{we}')")
    pk = {x["scope"]: x["progress"] for x in (snap or {}).get("packages", [])}
    check(snap and pk.get("Architecture") == exp1 and pk.get("Landscape") == typed, f"{tag}: this week's row saved ({pk})")
    sc = await db(pg, "Object.fromEntries(d.projects.find(p => p.id === 'p3').scopes.map(s => [s.scope, s.progress]))")
    check(sc.get("Architecture") == exp1 and sc.get("Landscape") == typed, f"{tag}: project scopes follow ({sc})")
    prog = await db(pg, "d.projects.find(p => p.id === 'p3').progress")
    check(f"{prog}%" == done.strip(), f"{tag}: Done tile = saved project % ({done} / {prog})")
    check(await db(pg, "(d.plan_versions || []).filter(v => v.project_id === 'p3').length") == 0, f"{tag}: site engineer makes no plan version")
    # floor: last week's row says Architecture 90 → typing 60 is refused, − stops at 90
    await pg.evaluate(f"(() => {{ const d = {DB}; const s = d.progress_snapshots.filter(x => x.project_id === 'p3' && x.week_end < '{we}').sort((a, b) => a.week_end < b.week_end ? 1 : -1)[0]; s.packages.find(x => x.scope === 'Architecture').progress = 90; s.packages.find(x => x.scope === 'Architecture').typed = true; d.progress_snapshots = d.progress_snapshots.filter(x => x.id !== 'ps-p3-{we}'); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }})()")
    await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(400)
    await open_prog(pg, "p3")
    v2 = await vals(pg)
    check(v2[1] == 90, f"{tag} floor: starts at last week's 90 ({v2[1]})")
    await pg.locator("#modal .pgw-row").nth(1).locator(".pgw-b[data-d='-5']").click()
    t = await toast_text(pg)
    check((await vals(pg))[1] == 90 and "cannot go below" in t, f"{tag} floor: − stops at the floor with a message ({t[:80]!r})")
    await pg.locator("#modal .pgw-row").nth(1).locator(".pgw-in").fill("60")
    await pg.locator("#pgw-save").click()
    t = await toast_text(pg)
    check("cannot go below" in t and await pg.locator("#pgw-why").count() == 0, f"{tag} floor: Save refused, no reason box ({t[:80]!r})")
    check(await db(pg, f"!d.progress_snapshots.some(s => s.id === 'ps-p3-{we}')"), f"{tag} floor: nothing written")
    await pg.screenshot(path=f"{SHOTS}/s10-progress-floor.png")
    await ctx.close()


async def part_pm(b, errs):
    tag = "pm s05"
    ctx, pg = await page(b, errs, tag, phone=True, user="s05")
    we = await sunday(pg)
    await pg.evaluate(f"(() => {{ const d = {DB}; const s = d.progress_snapshots.filter(x => x.project_id === 'p3' && x.week_end < '{we}').sort((a, b) => a.week_end < b.week_end ? 1 : -1)[0]; s.packages.find(x => x.scope === 'Architecture').progress = 80; s.packages.find(x => x.scope === 'Architecture').typed = true; localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }})()")
    await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(400)
    await open_prog(pg, "p3")
    await no_old(pg, tag + " project page")
    await pg.locator("#modal .pgw-row").nth(1).locator(".pgw-in").fill("70")
    await pg.locator("#pgw-save").click(); await pg.wait_for_timeout(400)
    check(await pg.locator("#pgw-why").count() == 1, f"{tag}: lower than last week → Reason box")
    await pg.fill("#pgw-why", "Work redone after inspection")
    await pg.locator("#pgw-save").click(); await pg.wait_for_timeout(800)
    snap = await db(pg, f"d.progress_snapshots.find(s => s.id === 'ps-p3-{we}')")
    h = [x for x in (snap or {}).get("history", []) if x.get("scope") == "Architecture"]
    check(h and h[-1].get("reason") == "Work redone after inspection" and h[-1].get("to") == 70, f"{tag}: reason kept in the row's history ({h[-1:]})")
    pv = await db(pg, "(d.plan_versions || []).filter(v => v.project_id === 'p3').map(v => [v.version, v.packages.reduce((a, x) => a + x.weight, 0), v.packages.every(x => x.plan_start && x.plan_end)])")
    check(len(pv) == 1 and abs(pv[0][1] - 100) < 0.01 and pv[0][2], f"{tag}: first save by the PM makes plan version 1 (weights 100, project dates) ({pv})")
    await ctx.close()


async def part_qs(b, errs):
    tag = "qs s31 phone"
    ctx, pg = await page(b, errs, tag, phone=True, user="s31")
    old1 = await db(pg, "JSON.stringify(d.plan_versions.find(v => v.id === 'pv-p1-1'))")
    await open_prog(pg, "p1")
    await pg.locator("#modal .pgw-wd summary").click(); await pg.wait_for_timeout(200)
    w = pg.locator("#modal .pgw-wi").first
    await w.fill(str(float(await w.input_value()) + 5)); await pg.wait_for_timeout(100)
    tt = await pg.locator("#pgw-wt").inner_text()
    check("105" in tt, f"{tag}: total shows 105 ({tt})")
    await pg.locator("#pgw-save").click()
    t = await toast_text(pg)
    await pg.wait_for_timeout(4000)
    check("must add up to 100" in t and await db(pg, "d.plan_versions.filter(v => v.project_id === 'p1').length") == 1, f"{tag}: weights not 100 → refused ({t[:70]!r})")
    await pg.locator("#pgw-boq").click(); await pg.wait_for_timeout(200)
    tt = await pg.locator("#pgw-wt").inner_text()
    check("Total 100%" in tt, f"{tag}: Use BOQ → total 100 ({tt})")
    sw = await pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
    check(sw[0] <= sw[1], f"{tag}: no sideways scroll {sw}")
    await pg.wait_for_timeout(4500); await pg.locator("#pgw-wt").scroll_into_view_if_needed()
    await pg.screenshot(path=f"{SHOTS}/s31-weights-phone.png")
    await pg.locator("#pgw-save").click(); await pg.wait_for_timeout(800)
    pv = await db(pg, "d.plan_versions.filter(v => v.project_id === 'p1').map(v => v.version).sort()")
    check(pv == [1, 2], f"{tag}: Save makes plan version 2 ({pv})")
    check(await db(pg, "JSON.stringify(d.plan_versions.find(v => v.id === 'pv-p1-1'))") == old1, f"{tag}: plan version 1 unchanged")
    # BOQ change after a plan exists never changes the weights
    await pg.evaluate(f"(() => {{ const d = {DB}; d.cost_lines.filter(c => c.project_id === 'p1').forEach(c => c.budget = Number(c.budget) * 2 + 1000); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }})()")
    await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(400)
    pw = await db(pg, "JSON.stringify(d.projects.find(p => p.id === 'p1').scopes.map(s => s.weight))")
    await open_prog(pg, "p1"); await pg.locator("#pgw-save").click(); await pg.wait_for_timeout(700)
    check(await db(pg, "d.plan_versions.filter(v => v.project_id === 'p1').length") == 2 and await db(pg, "JSON.stringify(d.projects.find(p => p.id === 'p1').scopes.map(s => s.weight))") == pw,
          f"{tag}: a BOQ change does not change the weights or make a version")
    await ctx.close()


async def part_same(b, errs):
    tag = "same s01"
    ctx, pg = await page(b, errs, tag, user="s01")
    await open_prog(pg, "p3")
    await pg.locator("#modal .pgw-row").nth(2).locator(".pgw-in").fill("63.5")
    await pg.locator("#pgw-save").click(); await pg.wait_for_timeout(800)
    prog = await db(pg, "d.projects.find(p => p.id === 'p3').progress")
    await pg.evaluate("location.hash = '#projects/p3'"); await pg.wait_for_timeout(700)
    await no_old(pg, tag + " project page")
    body = await pg.locator(".ptab-body").inner_text()
    m0 = re.search(r"Progress\s*\n?\s*([\d.]+)%", body)
    apk = await pg.locator(".scv-proj .apks").inner_text()
    m1 = re.search(r"Actual\s*\n?\s*([\d.]+)%", apk, re.I)
    check(m0 and m0.group(1) == str(prog), f"{tag}: project page Progress = saved ({m0.group(1) if m0 else None} / {prog})")
    check(m1 and m1.group(1) == str(prog), f"{tag}: S-curve Actual = saved ({m1.group(1) if m1 else None})")
    await pg.evaluate("location.hash = '#dashboard'"); await pg.wait_for_selector(".dz"); await pg.wait_for_timeout(400)
    await pg.locator(".dz-tabs button", has_text="S-curve").click(); await pg.wait_for_timeout(400)
    rowt = await pg.locator(".dz-scrow", has_text="DEMO-103").first.inner_text()
    check(f"{prog}%" in rowt, f"{tag}: dashboard S-curve row shows {prog}% ({rowt[:80]!r})")
    await pg.evaluate("location.hash = '#daily'"); await pg.wait_for_timeout(500)
    await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(400)
    await pg.locator(".main .btn", has_text="New weekly report").first.click(); await pg.wait_for_timeout(400)
    await pg.select_option('#modal select[name="project_id"]', "p3")
    await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(900)
    tbl = await pg.locator("#modal .scopet").first.inner_text()
    check("63.5%" in tbl, f"{tag}: weekly report shows the saved % read-only ({tbl[:120]!r})")
    check(await pg.locator("#modal .wk-p, #modal .scopet input").count() == 0, f"{tag}: weekly report has no % boxes")
    check(await pg.locator("#modal #wk-prog").count() == 1, f"{tag}: weekly report has Update in Progress")
    await no_old(pg, tag + " weekly editor")
    await pg.locator("#modal #wk-prog").click(); await pg.wait_for_selector("#modal .pgw")
    await pg.locator("#modal .pgw-row").nth(2).locator(".pgw-in").fill("66")
    await pg.locator("#pgw-save").click(); await pg.wait_for_timeout(900)
    tbl = await pg.locator("#modal .scopet").first.inner_text() if await pg.locator("#modal .scopet").count() else ""
    check("66%" in tbl, f"{tag}: back in the weekly report the new % shows ({tbl[:120]!r})")
    await ctx.close()


async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        parts = (os.environ.get("V94_PART") or "site,pm,qs,same").split(",")
        for f in [globals()["part_" + x] for x in parts]:
            try: await f(b, errs)
            except Exception as e: check(False, f"{f.__name__} crashed: {str(e)[:300]}")
        await b.close()
    for e in errs: check(False, "page error " + e)
    print(f"\n{passes} passed, {len(fails)} failed")
    for f in fails: print("  FAIL", f)
    sys.exit(1 if fails else 0)

asyncio.run(main())
