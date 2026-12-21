"""v93 (approved by Jack): S-curve plan from the BOQ + weekly ticked progress.

Parts (run all, or V93_PART=plan,week,cutoff,floor,curve,same,km):
- plan   Plan & weights: QS s31 / MD s01 open it (desktop + phone); weights drafted from the BOQ per selected trade, total 100;
         Save plan makes plan_versions pv-<pid>-<n> with a frozen weekly list (Sundays, rising to 100); a second save = n+1, the old
         row is kept unchanged; frozen = a new holiday does not move a saved plan; holidays not counted (Even curve, Pchum Ben week);
         site engineer s10 and Finance s34 have no Plan & weights; an archived project cannot be planned.
- week   Progress this week, site engineer s10 on a phone (390): tick a step, save -> row ps-<pid>-<sunday>; steps of earlier weeks
         locked (tap = toast, stays ticked); buttons >= 40 px; no sideways scroll.
- cutoff week closes Sunday 23:59 (device clock, Playwright clock): Sunday 23:58 -> this week; Monday 00:01 -> next week with last
         week's steps locked; a window opened before midnight and saved after it is refused (nothing written).
- floor  s10 cannot go below last week's % (Progress this week, Update progress, weekly editor); PM s05 / s03 can with a reason
         (history line in the row); Update progress saved with no change is never refused.
- curve  project S-curve panel: hollow dot + broken line for a missed week, tap it -> its line under the chart; holiday band
         (Pchum Ben, Khmer New Year) with legend; old plan line Hide / Show after a second plan version; tap a week shows details.
- same   one planned % on the project page, S-curve panel, dashboard S-curve row / behind-plan chip and this week's weekly report.
- km     Khmer + dark: no English left on the new screens (Plan & weights, Progress this week, S-curve panel), phone no sideways scroll.
Any page error is a failure. Screenshots in /tmp/v93-scurve.
"""
import asyncio, datetime, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

SHOTS = "/tmp/v93-scurve"
os.makedirs(SHOTS, exist_ok=True)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
PARTS = (os.environ.get("V93_PART") or "plan,week,cutoff,floor,curve,same,km").split(",")

passes, fails, notes = 0, [], []
def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)


def pp_today():
    return datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).date()

def sun_of(d):
    return d + datetime.timedelta(days=(6 - d.weekday()) % 7)

def iso(d):
    return d.isoformat()


async def ctx_page(b, errs, tag, phone=False):
    ctx = await new_context(b, phone=phone); pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{tag}: {str(e)[:200]}"))
    return ctx, pg

async def db(pg, expr):
    return await pg.evaluate(f"(() => {{ const d = {DB}; return {expr}; }})()")

async def edit_db(pg, js):
    """change the local demo data, then reload so the app reads it again"""
    await pg.evaluate(f"(() => {{ const d = {DB}; {js}; localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }})()")
    await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(400)

async def toasts(pg):
    return " | ".join(await pg.locator("#toasts .toast").all_inner_texts())

async def clear_toasts(pg):
    await pg.evaluate("document.querySelectorAll('#toasts .toast').forEach(t => t.remove())")

async def no_hscroll(pg):
    return not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")

async def small_buttons(pg, sel):
    """visible buttons under sel shorter than 40 px: [text, height]"""
    return await pg.evaluate("""(sel) => [...document.querySelectorAll(sel)].filter(b => b.offsetParent && b.getBoundingClientRect().height > 0)
        .map(b => [b.innerText.trim().slice(0, 30) || b.getAttribute('aria-label') || b.className, Math.round(b.getBoundingClientRect().height)]).filter(x => x[1] < 40)""", sel)

def acts_btn(pg, text):
    return pg.locator(".phub-acts .btn", has_text=text)

async def open_plan(pg):
    await acts_btn(pg, "Plan & weights").first.click()
    await pg.wait_for_selector("#modal .plw", timeout=5000); await pg.wait_for_timeout(300)

async def open_week(pg):
    await acts_btn(pg, "Progress this week").first.click()
    await pg.wait_for_selector("#modal .prw", timeout=5000); await pg.wait_for_timeout(300)

async def weights(pg):
    return await pg.evaluate("[...document.querySelectorAll('#modal .plw-row')].map(r => [r.querySelector('.plw-tr b').textContent, Number(r.querySelector('.plw-wi').value)])")


# ---------------------------------------------------------------- plan
async def part_plan(b, errs):
    # 1. QS s31 on p2 (no plan yet): BOQ draft, Save -> pv-p2-1, second save -> pv-p2-2, old row kept
    for phone in (False, True):
        tag = f"plan s31 {'phone' if phone else 'desktop'}"
        ctx, pg = await ctx_page(b, errs, tag, phone)
        await login(pg, "s31", "projects/p2")
        check(await acts_btn(pg, "Plan & weights").count() == 1, f"{tag}: QS sees Plan & weights")
        await open_plan(pg)
        w = dict(await weights(pg))
        # p2 BOQ: Chillers and HVAC 310000 (HVAC), Electrical 150000, Plumbing 70000, preliminaries not a trade; ELV none
        exp = {"Electrical": 28.3, "Plumbing": 13.2, "HVAC": 58.5, "ELV": 0}
        check(w == exp, f"{tag}: weights drafted from the BOQ ({w})")
        check(round(sum(w.values()), 1) == 100.0, f"{tag}: drafted weights add up to 100")
        tt = await pg.locator("#modal .plw-tt").inner_text()
        check("100%" in tt and "ready" in tt, f"{tag}: total tile says 100% ready ({tt!r})")
        notes_txt = await pg.locator("#modal .plw-notes").inner_text()
        check("Labour and preliminaries" in notes_txt and "not a trade" in notes_txt, f"{tag}: preliminaries shown as spread, not a trade")
        check("ELV" in await pg.locator("#modal .plw-card .warnline").first.inner_text(), f"{tag}: warning for a trade with no BOQ section (ELV)")
        if phone:
            check(await no_hscroll(pg), f"{tag}: no sideways scroll in Plan & weights")
            sb = await small_buttons(pg, "#modal .form-actions .btn, #modal .plw-pm")
            check(not sb, f"{tag}: Plan & weights buttons >= 40px {sb[:4]}")
        await pg.screenshot(path=f"{SHOTS}/plan-s31-{'p' if phone else 'd'}.png", full_page=True)
        # weights not 100 -> refused
        await pg.locator("#modal .plw-row").nth(0).locator(".plw-wi").fill("30"); await pg.wait_for_timeout(200)
        await pg.click("#modal #pd-go"); await pg.wait_for_timeout(400)
        check("100%" in await toasts(pg) and await db(pg, "(d.plan_versions || []).filter(v => v.project_id === 'p2').length") == 0, f"{tag}: weights not 100 refused, nothing saved")
        await pg.click("#modal #plw-reset"); await pg.wait_for_timeout(300)
        check(dict(await weights(pg)) == exp, f"{tag}: Reset weights to BOQ brings the draft back")
        # dates: each trade its own dates
        n = await pg.locator("#modal .plw-row").count()
        for i in range(n):
            r = pg.locator("#modal .plw-row").nth(i)
            await r.locator(".pd-s").fill("2026-10-01"); await r.locator(".pd-e").fill(["2027-03-31", "2027-04-30", "2027-05-29", "2027-05-29"][i % 4])
        if not phone:
            # lead fix: desktop date boxes show the full year (13px font); picture of the dates for the report
            await pg.locator("#modal .plw-row").nth(0).screenshot(path=f"{SHOTS}/plan-dates-desktop.png")
            wd = await pg.evaluate("Math.min(...[...document.querySelectorAll('#modal .pd-s, #modal .pd-e')].map(e => e.getBoundingClientRect().width))")
            check(wd >= 120, f"{tag}: date boxes wide enough for dd/mm/yyyy ({round(wd)} px)")
        await pg.click("#modal #pd-go"); await pg.wait_for_timeout(900)
        pv = await db(pg, "(d.plan_versions || []).filter(v => v.project_id === 'p2')")
        check(len(pv) == 1 and pv[0]["id"] == "pv-p2-1" and pv[0]["version"] == 1 and pv[0]["created_by"] == "s31", f"{tag}: Save plan makes pv-p2-1 ({[x['id'] for x in pv]})")
        if pv:
            wk = pv[0].get("weekly") or []
            suns = all(datetime.date.fromisoformat(x["week_end"][:10]).weekday() == 6 for x in wk)
            vals = [x["planned"] for x in wk]
            check(len(wk) > 20 and suns, f"{tag}: frozen weekly list, every point a Sunday ({len(wk)} weeks)")
            check(vals == sorted(vals) and vals[-1] == 100 and vals[0] < 5, f"{tag}: frozen planned rises to 100 ({vals[:2]}…{vals[-2:]})")
            check({x["scope"]: x["weight"] for x in pv[0]["packages"]} == exp and all(x.get("boq_sections") is not None for x in pv[0]["packages"]), f"{tag}: packages keep weights and BOQ sections")
            sc = await db(pg, "d.projects.find(p => p.id === 'p2').scopes")
            check(all(s.get("plan_start") == "2026-10-01" for s in sc) and {s["scope"]: s["weight"] for s in sc} == exp, f"{tag}: project scopes follow the plan (weights and dates)")
        # second save -> version 2, version 1 unchanged
        await open_plan(pg)
        check("Plan version 1" in await pg.locator("#modal .plw-ver").inner_text(), f"{tag}: window shows Plan version 1")
        await pg.locator("#modal .plw-row").nth(0).locator(".pd-e").fill("2027-02-28")
        await pg.fill("#modal .plw-why", "Client moved the handover")
        await pg.click("#modal #pd-go"); await pg.wait_for_timeout(900)
        pv2 = await db(pg, "(d.plan_versions || []).filter(v => v.project_id === 'p2').sort((a, b) => a.version - b.version)")
        check([x["id"] for x in pv2] == ["pv-p2-1", "pv-p2-2"] and pv2[1]["reason"] == "Client moved the handover", f"{tag}: second save makes pv-p2-2 with its reason")
        if len(pv2) == 2 and pv:
            check(pv2[0]["weekly"] == pv[0]["weekly"] and pv2[0]["packages"] == pv[0]["packages"], f"{tag}: version 1 kept unchanged (old line)")
        check(await pg.locator(".scv-proj .scv-oldb").count() == 1, f"{tag}: S-curve offers Hide old plan after version 2")
        await ctx.close()

    # 2. MD s01 desktop on p1 (has version 1): opens, saves version 2; frozen against a new holiday; Even curve skips holidays
    tag = "plan s01 desktop"
    ctx, pg = await ctx_page(b, errs, tag)
    await login(pg, "s01", "projects/p1")
    await open_plan(pg)
    check("Plan version 1" in await pg.locator("#modal .plw-ver").inner_text(), f"{tag}: p1 shows Plan version 1")
    await pg.click("#modal #plw-reset"); await pg.wait_for_timeout(300)
    w = dict(await weights(pg))
    check(w == {"Architecture": 60.0, "Electrical": 26.9, "Plumbing": 13.1, "MVAC": 0, "ELV": 0}, f"{tag}: p1 weights from its BOQ ({w})")
    await pg.click("#modal #pd-go"); await pg.wait_for_timeout(900)
    pv = await db(pg, "(d.plan_versions || []).filter(v => v.project_id === 'p1').sort((a, b) => a.version - b.version)")
    check([x["id"] for x in pv] == ["pv-p1-1", "pv-p1-2"], f"{tag}: MD save makes pv-p1-2 ({[x['id'] for x in pv]})")
    # frozen: add a non-working holiday inside the plan -> the saved weekly values and the drawn planned points stay
    before = await pg.evaluate("[...document.querySelectorAll('#pscfig circle.scv-dot')].length")
    kpi0 = await pg.locator(".scv-proj .apk").first.inner_text()
    await edit_db(pg, "d.holidays.push({ id: 'hx', date: '" + iso(pp_today() - datetime.timedelta(days=30)) + "', name: 'Pchum Ben (test)' })")
    pv_after = await db(pg, "(d.plan_versions || []).filter(v => v.project_id === 'p1').sort((a, b) => a.version - b.version)")
    check(pv_after[-1]["weekly"] == pv[-1]["weekly"], f"{tag}: a new holiday does not change the saved weekly plan")
    kpi1 = await pg.locator(".scv-proj .apk").first.inner_text()
    check(kpi0.split("\n")[1:2] == kpi1.split("\n")[1:2], f"{tag}: Planned to date unchanged on a Sunday after a new holiday ({kpi0!r} vs {kpi1!r})")
    check(before == await pg.evaluate("[...document.querySelectorAll('#pscfig circle.scv-dot')].length"), f"{tag}: curve redrawn the same")
    await ctx.close()

    # 3. Even curve on p3 over Pchum Ben (10-12 Oct 2026): that week counts 4 days, other weeks 7
    tag = "plan s05 desktop"
    ctx, pg = await ctx_page(b, errs, tag)
    await login(pg, "s05", "projects/p3")
    check(await acts_btn(pg, "Plan & weights").count() == 1, f"{tag}: PM of the project sees Plan & weights")
    await open_plan(pg)
    n = await pg.locator("#modal .plw-row").count()
    for i in range(n):
        r = pg.locator("#modal .plw-row").nth(i)
        await r.locator(".pd-s").fill("2026-09-07"); await r.locator(".pd-e").fill("2026-11-15")   # Monday .. Sunday, 70 days, 3 holidays
        await r.locator(".plw-cs").select_option("even")
    await pg.click("#modal #pd-go"); await pg.wait_for_timeout(900)
    pv = await db(pg, "(d.plan_versions || []).find(v => v.id === 'pv-p3-1')")
    check(bool(pv), f"{tag}: PM saved pv-p3-1")
    if pv:
        wk = {x["week_end"][:10]: x["planned"] for x in pv["weekly"]}
        a, bb, c = wk.get("2026-10-04"), wk.get("2026-10-11"), wk.get("2026-10-18")
        # 67 working days: a normal week +7/67 = 10.45 points, the Pchum Ben week (Sat 10, Sun 11 in it) +5/67 = 7.46
        ok = None not in (a, bb, c) and abs((bb - a) - 500 / 67) < 0.05 and abs((c - bb) - (700 / 67 - 100 / 67)) < 0.05
        check(ok, f"{tag}: holidays not counted (week to 11 Oct +{round(bb - a, 2) if ok is not None and a is not None and bb is not None else '?'} pts, expected 7.46)")
        check(wk.get("2026-11-15") == 100, f"{tag}: Even plan reaches 100 on its finish Sunday")
    await ctx.close()

    # 4. who must NOT: site engineer s10 (own project p3) and Finance s34; archived project for the MD
    for who, pid in (("s10", "p3"), ("s34", "p1")):
        for phone in (False, True):
            tag = f"plan {who} {'phone' if phone else 'desktop'}"
            ctx, pg = await ctx_page(b, errs, tag, phone)
            await login(pg, who, "projects/" + pid)
            n = await pg.locator(".btn", has_text="Plan & weights").count()
            check(n == 0, f"{tag}: no Plan & weights button ({n})")
            await ctx.close()
    tag = "plan archived"
    ctx, pg = await ctx_page(b, errs, tag)
    await login(pg, "s01", "projects/p5")
    await edit_db(pg, "const p = d.projects.find(x => x.id === 'p5'); p.status = 'Completed'; p.archived_on = '" + iso(pp_today()) + "'")
    await pg.evaluate("location.hash = '#projects/p5'"); await pg.wait_for_timeout(600)
    check(await pg.locator(".btn", has_text="Plan & weights").count() == 0, f"{tag}: archived project has no Plan & weights")
    await ctx.close()
    # lead fix: no progress on an archived project (canUpdateProgress false), for its PM s04 and the MD, desktop + phone
    for who in ("s04", "s01"):
        for phone in (False, True):
            tag = f"progress archived {who} {'phone' if phone else 'desktop'}"
            ctx, pg = await ctx_page(b, errs, tag, phone)
            await login(pg, who, "projects/p5")
            await edit_db(pg, "const p = d.projects.find(x => x.id === 'p5'); p.status = 'Completed'; p.archived_on = '" + iso(pp_today()) + "'")
            await pg.evaluate("location.hash = '#projects/p5'"); await pg.wait_for_timeout(600)
            n = await pg.locator(".main .btn").filter(has_text=re.compile("Update progress|Progress this week|^Update$")).count()
            check(n == 0, f"{tag}: no Update progress / Progress this week buttons ({n})")
            await pg.evaluate("location.hash = '#daily'"); await pg.wait_for_timeout(500)
            await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(400)
            nb = pg.locator(".main .btn", has_text="New weekly report")
            if await nb.count():
                await nb.first.click(); await pg.wait_for_timeout(400)
                opts = await pg.evaluate("[...document.querySelectorAll('#modal select[name=project_id] option')].map(o => o.value)")
                check("p5" not in opts, f"{tag}: archived project not offered for a weekly report ({opts})")
            await ctx.close()


# ---------------------------------------------------------------- week
async def part_week(b, errs):
    we = iso(sun_of(pp_today()))
    tag = "week s10 phone"
    ctx, pg = await ctx_page(b, errs, tag, True)
    await login(pg, "s10", "dashboard")
    q = pg.locator(".main .btn", has_text="Progress this week")
    check(await q.count() >= 1, f"{tag}: dashboard quick button Progress this week")
    await pg.evaluate("location.hash = '#projects/p3'"); await pg.wait_for_timeout(600)
    await open_week(pg)
    ban = await pg.locator("#modal .prw-ban").inner_text()
    check("Closes Sunday 23:59" in ban, f"{tag}: banner shows the Sunday cut-off ({ban!r})")
    # Architecture card: partitions, ceiling, doors locked from last week; finishes free
    await pg.locator("#modal .prw-th", has_text="Architecture").click(); await pg.wait_for_timeout(250)
    card = pg.locator("#modal .prw-card.open", has=pg.locator(".prw-th", has_text="Architecture"))
    locked = await card.locator(".prw-step.lock").count()
    check(locked == 3, f"{tag}: last week's steps shown locked ({locked})")
    await card.locator('.prw-step[data-k="partitions"]').click(); await pg.wait_for_timeout(300)
    card = pg.locator("#modal .prw-card.open", has=pg.locator(".prw-th", has_text="Architecture"))
    check("earlier week" in await toasts(pg) and await card.locator('.prw-step[data-k="partitions"].on').count() == 1, f"{tag}: tapping a locked step keeps it (toast)")
    check(await pg.locator("#modal .prw-why").count() == 0, f"{tag}: no correction box for a site engineer")
    pc0 = await card.locator(".prw-pc").inner_text()
    await card.locator('.prw-step[data-k="finishes"]').click(); await pg.wait_for_timeout(300)
    card = pg.locator("#modal .prw-card.open", has=pg.locator(".prw-th", has_text="Architecture"))
    pc1 = await card.locator(".prw-pc").inner_text()
    check(pc0 == "55%" and pc1 == "90%", f"{tag}: ticking Finishes adds 35% ({pc0} -> {pc1})")
    check(await no_hscroll(pg), f"{tag}: no sideways scroll")
    sb = await small_buttons(pg, "#modal .prw-step, #modal .prw-th, #modal .prw-acts .btn")
    check(not sb, f"{tag}: step / save buttons >= 40px {sb[:4]}")
    await pg.screenshot(path=f"{SHOTS}/week-s10-phone.png", full_page=True)
    await pg.click("#modal #prw-save"); await pg.wait_for_timeout(900)
    row = await db(pg, f"(d.progress_snapshots || []).find(s => s.id === 'ps-p3-{we}')")
    check(bool(row), f"{tag}: row ps-p3-{we} saved")
    if row:
        a = next((x for x in row["packages"] if x["scope"] == "Architecture"), {})
        check(set(a.get("steps_done", [])) == {"partitions", "ceiling", "finishes", "doors"} and a.get("progress") == 90, f"{tag}: Architecture steps and 90% in the row ({a})")
        check(row["entered_by"] == "s10" and row["week_end"][:10] == we, f"{tag}: row entered by s10 for week {we}")
        pr = await db(pg, "d.projects.find(p => p.id === 'p3').progress")
        check(pr == row["actual"], f"{tag}: Progress this week: project progress = row actual ({pr} vs {row['actual']})")
        sc = await db(pg, "d.projects.find(p => p.id === 'p3').scopes.find(s => s.scope === 'Architecture')")
        check(sc["progress"] == 90, f"{tag}: project scope follows the row ({sc['progress']})")
    # earlier week rows are never changed by this save
    prev = await db(pg, f"(d.progress_snapshots || []).filter(s => s.project_id === 'p3' && s.week_end < '{we}').slice(-1)[0]")
    check(prev and next(x for x in prev["packages"] if x["scope"] == "Architecture")["progress"] == 55, f"{tag}: last week's row unchanged")
    # reopen: this week's ticks (not locked) can be unticked by the engineer
    await open_week(pg)
    await pg.locator("#modal .prw-th", has_text="Architecture").click(); await pg.wait_for_timeout(250)
    card = pg.locator("#modal .prw-card.open", has=pg.locator(".prw-th", has_text="Architecture"))
    check(await card.locator('.prw-step[data-k="finishes"].on:not(.lock)').count() == 1, f"{tag}: this week's tick stays editable")
    await ctx.close()


# ---------------------------------------------------------------- cutoff
async def part_cutoff(b, errs):
    tsun = sun_of(pp_today())
    tag = "cutoff s10 phone"
    ctx, pg = await ctx_page(b, errs, tag, True)
    sun_late = datetime.datetime.fromisoformat(iso(tsun) + "T23:58:00+07:00")
    await pg.clock.set_fixed_time(sun_late)
    await login(pg, "s10", "projects/p3")
    await open_week(pg)
    ban = await pg.locator("#modal .prw-ban").inner_text()
    mon = tsun - datetime.timedelta(days=6)
    check(str(tsun.day) in ban and str(mon.day) in ban, f"{tag}: Sunday 23:58 is still this week ({ban!r})")
    await pg.locator("#modal .prw-th", has_text="Architecture").click(); await pg.wait_for_timeout(200)
    await pg.locator('#modal .prw-step[data-k="finishes"]').click(); await pg.wait_for_timeout(200)
    # the clock passes midnight while the window is open -> refused, nothing written
    await pg.clock.set_fixed_time(datetime.datetime.fromisoformat(iso(tsun + datetime.timedelta(days=1)) + "T00:00:30+07:00"))
    await pg.click("#modal #prw-save"); await pg.wait_for_timeout(800)
    t = await toasts(pg)
    rows = await db(pg, f"(d.progress_snapshots || []).filter(s => s.project_id === 'p3' && s.week_end >= '{iso(tsun)}').map(s => s.id)")
    check("week closed" in t and not rows, f"{tag}: save after midnight refused, nothing written ({t[-90:]!r}, {rows})")
    await ctx.close()
    # Sunday 23:58 save, then Monday 00:01: the new week starts from it with the steps locked
    ctx, pg = await ctx_page(b, errs, tag + " b", True)
    await pg.clock.set_fixed_time(sun_late)
    await login(pg, "s10", "projects/p3")
    await open_week(pg)
    await pg.locator("#modal .prw-th", has_text="Architecture").click(); await pg.wait_for_timeout(200)
    await pg.locator('#modal .prw-step[data-k="finishes"]').click(); await pg.wait_for_timeout(200)
    await pg.click("#modal #prw-save"); await pg.wait_for_timeout(900)
    check(await db(pg, f"!!(d.progress_snapshots || []).find(s => s.id === 'ps-p3-{iso(tsun)}')"), f"{tag}: saved at Sunday 23:58 into week ending {iso(tsun)}")
    await pg.clock.set_fixed_time(datetime.datetime.fromisoformat(iso(tsun + datetime.timedelta(days=1)) + "T00:01:00+07:00"))
    await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(500)
    await open_week(pg)
    ban = await pg.locator("#modal .prw-ban").inner_text()
    nsun = tsun + datetime.timedelta(days=7)
    check(str(nsun.day) in ban, f"{tag}: Monday 00:01 opens the next week ({ban!r})")
    await pg.locator("#modal .prw-th", has_text="Architecture").click(); await pg.wait_for_timeout(200)
    check(await pg.locator('#modal .prw-step[data-k="finishes"].lock').count() == 1, f"{tag}: Sunday's tick is locked in the new week")
    await ctx.close()
    # GID_TEST_NOW (app test clock) is not used for the week: note only
    ctx, pg = await ctx_page(b, errs, tag + " c", True)
    await pg.add_init_script("window.GID_TEST_NOW = '" + iso(tsun + datetime.timedelta(days=1)) + "T08:00:00+07:00'")
    await login(pg, "s10", "projects/p3")
    await open_week(pg)
    ban = await pg.locator("#modal .prw-ban").inner_text()
    if str((tsun + datetime.timedelta(days=7)).day) not in ban:
        notes.append("week cut-off follows the device clock (today()), not window.GID_TEST_NOW: tests must move the clock (page.clock)")
    await ctx.close()


# ---------------------------------------------------------------- floor
async def part_floor(b, errs):
    we = iso(sun_of(pp_today()))
    prev_we = iso(sun_of(pp_today()) - datetime.timedelta(days=7))
    # last week's Architecture typed 80% (steps only 55%): the floor is 80
    TYPED = f"const s = d.progress_snapshots.find(x => x.id === 'ps-p3-{prev_we}'); const a = s.packages.find(x => x.scope === 'Architecture'); a.progress = 80; a.typed = true"
    # (a) Update progress saved with no change is never refused (s10)
    tag = "floor s10 desktop"
    ctx, pg = await ctx_page(b, errs, tag)
    await login(pg, "s10", "projects/p3")
    await acts_btn(pg, "Update progress").first.click(); await pg.wait_for_selector("#modal #pform")
    await pg.click("#modal #pform button[type=submit]"); await pg.wait_for_timeout(800)
    t = await toasts(pg)
    check(await pg.locator("#modal #pform").count() == 0, f"{tag}: Update progress with no change saves (not refused: {t[-140:]!r})")
    await ctx.close()
    # (b) Progress this week: typed 80 last week, ticking a step gives 90 OK; unticking to 55 refused for s10
    ctx, pg = await ctx_page(b, errs, tag + " week")
    await login(pg, "s10", "projects/p3")
    await edit_db(pg, TYPED)
    await open_week(pg)
    await pg.locator("#modal .prw-th", has_text="Architecture").click(); await pg.wait_for_timeout(200)
    card = pg.locator("#modal .prw-card.open", has=pg.locator(".prw-th", has_text="Architecture"))
    check(await card.locator(".prw-pc").inner_text() == "80%", f"{tag}: last week's typed 80% shown")
    # untick a step ticked earlier? locked -> toast. Tick then untick snag -> 55%+10 = 65 < 80 -> refused
    await card.locator('.prw-step[data-k="snag"]').click(); await pg.wait_for_timeout(200)
    card = pg.locator("#modal .prw-card.open", has=pg.locator(".prw-th", has_text="Architecture"))
    pc = await card.locator(".prw-pc").inner_text()
    await clear_toasts(pg)
    await pg.click("#modal #prw-save"); await pg.wait_for_timeout(700)
    t = await toasts(pg)
    row = await db(pg, f"(d.progress_snapshots || []).find(s => s.id === 'ps-p3-{we}')")
    check(pc == "65%" and "cannot go below" in t and not row, f"{tag}: Progress this week below last week refused for s10 ({pc}, {t[-100:]!r})")
    await pg.screenshot(path=f"{SHOTS}/floor-s10-week.png")
    await ctx.close()
    # (c) Update progress lower than last week: refused for s10
    ctx, pg = await ctx_page(b, errs, tag + " upd")
    await login(pg, "s10", "projects/p3")
    await acts_btn(pg, "Update progress").first.click(); await pg.wait_for_selector("#modal #pform")
    r = pg.locator("#modal #pform tbody tr", has=pg.locator("td b", has_text=re.compile("^Architecture$")))
    await r.locator(".sc-p").fill("40")
    await pg.click("#modal #pform button[type=submit]"); await pg.wait_for_timeout(700)
    t = await toasts(pg)
    check("cannot go below" in t and await pg.locator("#modal #pform").count() == 1, f"{tag}: Update progress below last week refused ({t[-100:]!r})")
    await ctx.close()
    # (d) weekly editor, this week (open): s10 types lower -> refused
    ctx, pg = await ctx_page(b, errs, tag + " weekly")
    await login(pg, "s10", "daily")
    await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(400)
    nb = pg.locator(".main .btn", has_text="New weekly report")
    if await nb.count():
        await nb.first.click(); await pg.wait_for_timeout(400)
        await pg.select_option('#modal select[name="project_id"]', "p3")
        await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(900)
        rowp = pg.locator("#modal .wk-p").nth(1)
        ro = await rowp.get_attribute("readonly")
        check(ro is None, f"{tag}: this week's % editable in the weekly editor")
        await rowp.fill("40")
        await pg.fill('#modal [data-f="summary"]', "Test summary")
        await clear_toasts(pg)
        await pg.click("#modal #wk-save"); await pg.wait_for_timeout(700)
        t = await toasts(pg)
        check("cannot go below" in t and not await db(pg, f"!!(d.progress_snapshots || []).find(s => s.id === 'ps-p3-{we}')"), f"{tag}: weekly editor below last week refused ({t[-100:]!r})")
    else:
        check(False, f"{tag}: New weekly report button for s10")
    await ctx.close()
    # (e) PM s05 corrects a locked step with a reason (Progress this week) -> history line
    tag = "floor s05 phone"
    ctx, pg = await ctx_page(b, errs, tag, True)
    await login(pg, "s05", "projects/p3")
    await open_week(pg)
    await pg.locator("#modal .prw-th", has_text="Architecture").click(); await pg.wait_for_timeout(200)
    await pg.locator('#modal .prw-step[data-k="doors"]').click(); await pg.wait_for_timeout(250)
    check(await pg.locator("#modal .prw-why").count() == 1, f"{tag}: PM gets the correction box on a locked step")
    await pg.locator("#modal [data-fixok]").click(); await pg.wait_for_timeout(250)
    check("reason" in await toasts(pg) and await pg.locator('#modal .prw-step[data-k="doors"].on').count() == 1, f"{tag}: untick without a reason refused")
    await pg.fill("#modal .prw-why", "Doors removed for rework"); await pg.locator("#modal [data-fixok]").click(); await pg.wait_for_timeout(250)
    check(await pg.locator('#modal .prw-step[data-k="doors"].on').count() == 0, f"{tag}: step unticked with a reason")
    await pg.click("#modal #prw-save"); await pg.wait_for_timeout(900)
    row = await db(pg, f"(d.progress_snapshots || []).find(s => s.id === 'ps-p3-{we}')")
    h = (row or {}).get("history") or []
    check(row and any(x.get("step") == "doors" and x.get("reason") == "Doors removed for rework" and x.get("by") == "s05" for x in h), f"{tag}: history line for the correction ({h})")
    if row:
        a = next(x for x in row["packages"] if x["scope"] == "Architecture")
        check(a["progress"] == 45 and "doors" not in a["steps_done"], f"{tag}: Architecture 45% after the correction ({a['progress']})")
    await ctx.close()
    # (f) PM s05 Update progress lower with a typed reason -> history; (g) PM s03 Progress this week on p1 below typed floor
    tag = "floor s05 desktop"
    ctx, pg = await ctx_page(b, errs, tag)
    await login(pg, "s05", "projects/p3")
    await acts_btn(pg, "Update progress").first.click(); await pg.wait_for_selector("#modal #pform")
    r = pg.locator("#modal #pform tbody tr", has=pg.locator("td b", has_text=re.compile("^Architecture$")))
    await r.locator(".sc-p").fill("41")
    await pg.click("#modal #pform button[type=submit]"); await pg.wait_for_timeout(500)
    check(await pg.locator("#modal .sc-why").count() == 1, f"{tag}: PM asked for a reason when lower")
    await pg.fill("#modal .sc-why", "Partitions failed inspection")
    await pg.click("#modal #pform button[type=submit]"); await pg.wait_for_timeout(900)
    row = await db(pg, f"(d.progress_snapshots || []).find(s => s.id === 'ps-p3-{we}')")
    h = (row or {}).get("history") or []
    check(await pg.locator("#modal #pform").count() == 0 and any(x.get("scope") == "Architecture" and x.get("from") == 55 and x.get("to") == 41 and x.get("reason") == "Partitions failed inspection" for x in h), f"{tag}: lower % saved with history ({h})")
    pr = await db(pg, "d.projects.find(p => p.id === 'p3').progress")
    check(row and pr == row["actual"], f"{tag}: Update progress: project progress = this week's row actual ({pr} vs {(row or {}).get('actual')})")
    await ctx.close()
    tag = "floor s03 desktop"
    ctx, pg = await ctx_page(b, errs, tag)
    await login(pg, "s03", "projects/p1")
    await edit_db(pg, f"const s = d.progress_snapshots.find(x => x.id === 'ps-p1-{prev_we}'); const a = s.packages.find(x => x.scope === 'Electrical'); a.progress = a.progress + 7; a.typed = true")
    await open_week(pg)
    await pg.locator("#modal .prw-th", has_text="Electrical").click(); await pg.wait_for_timeout(200)
    # tick and untick a free step: now the steps value (below the typed %)
    card = pg.locator("#modal .prw-card.open", has=pg.locator(".prw-th", has_text="Electrical"))
    free = card.locator(".prw-step:not(.on)").first
    k = await free.get_attribute("data-k")
    await free.click(); await pg.wait_for_timeout(150); await pg.locator(f'#modal .prw-step[data-k="{k}"]').click(); await pg.wait_for_timeout(150)
    await pg.click("#modal #prw-save"); await pg.wait_for_timeout(500)
    check(await pg.locator("#modal .prw-gwhy").count() == 1, f"{tag}: PM asked for a reason below last week's typed %")
    await pg.fill("#modal .prw-gwhy", "Typed too high last week"); await pg.click("#modal #prw-save"); await pg.wait_for_timeout(900)
    row = await db(pg, f"(d.progress_snapshots || []).find(s => s.id === 'ps-p1-{we}')")
    h = (row or {}).get("history") or []
    check(any(x.get("scope") == "Electrical" and x.get("reason") == "Typed too high last week" for x in h), f"{tag}: correction saved with history ({h})")
    await ctx.close()


# ---------------------------------------------------------------- curve
async def svg_click(pg, fig, i):
    """tap week i on the chart (x of that week)"""
    await pg.locator("#" + fig).scroll_into_view_if_needed(); await pg.wait_for_timeout(200)
    box = await pg.evaluate("""([fig, i]) => { const s = document.querySelector('#' + fig + ' svg'), r = s.getBoundingClientRect(), n = Number(s.dataset.n || 0);
        const dots = [...s.querySelectorAll('circle.scv-dot')]; const d = dots.find(c => Number(c.dataset.i) === i);
        return d ? { x: r.left + Number(d.getAttribute('cx')), y: r.top + Number(d.getAttribute('cy')) } : null; }""", [fig, i])
    if box: await pg.mouse.click(box["x"], box["y"]); await pg.wait_for_timeout(300)
    return box

async def part_curve(b, errs):
    for phone in (False, True):
        tag = f"curve s01 {'phone' if phone else 'desktop'}"
        ctx, pg = await ctx_page(b, errs, tag, phone)
        await login(pg, "s01", "projects/p1")
        await pg.wait_for_selector("#pscfig svg circle", timeout=5000)
        check(await pg.locator(".scv-proj .apk").count() == 4, f"{tag}: 4 numbers on the S-curve panel")
        hollow = await pg.evaluate("[...document.querySelectorAll('#pscfig circle.scv-dot')].filter(c => c.getAttribute('stroke-width') === '2').map(c => Number(c.dataset.i))")
        check(len(hollow) == 1, f"{tag}: one hollow dot for the missed week ({hollow})")
        check("Week with no progress saved" in await pg.locator(".scv-proj .scv-leg").inner_text(), f"{tag}: legend explains the hollow dot")
        runs = await pg.evaluate("[...document.querySelectorAll('#pscfig path')].filter(p => p.getAttribute('stroke-width') === '3').length")
        check(runs == 2, f"{tag}: actual line broken at the missed week ({runs} runs)")
        if hollow:
            await svg_click(pg, "pscfig", hollow[0])
            info = await pg.locator(".scv-proj .scv-info").inner_text()
            check("no progress saved" in info, f"{tag}: tapping the hollow dot explains it ({info!r})")
        # tap another week with a point
        await svg_click(pg, "pscfig", 5)
        info = await pg.locator(".scv-proj .scv-info").inner_text()
        check(re.search(r"Week 6 .*actual [\d.]+%.*planned [\d.]+%.*ticked by", info) is not None, f"{tag}: tapping a week shows actual / planned / who ({info!r})")
        check(await no_hscroll(pg), f"{tag}: no sideways scroll")
        await pg.screenshot(path=f"{SHOTS}/curve-p1-{'p' if phone else 'd'}.png", full_page=True)
        # holiday band: p3 (Pchum Ben) and p4 (Khmer New Year)
        for pid, hol in (("p3", "Pchum Ben"), ("p4", "Khmer New Year")):
            await pg.evaluate(f"location.hash = '#projects/{pid}'"); await pg.wait_for_timeout(700)
            leg = await pg.locator(".scv-proj .scv-leg").inner_text()
            rect = await pg.evaluate("[...document.querySelectorAll('#pscfig rect')].filter(r => !r.classList.contains('hit')).length")
            check("Holiday, not counted" in leg and rect >= 1, f"{tag}: {pid} holiday band shown ({rect} bands)")
            if not phone:
                txt = await pg.evaluate("[...document.querySelectorAll('#pscfig text')].map(t => t.textContent).join('|')")
                check(hol in txt, f"{tag}: {pid} band named {hol}")
        await ctx.close()
    # old plan line toggle (after a second version on p1)
    tag = "curve old plan"
    ctx, pg = await ctx_page(b, errs, tag)
    await login(pg, "s31", "projects/p1")
    check(await pg.locator(".scv-proj .scv-oldb").count() == 0, f"{tag}: no old plan button with one version")
    await open_plan(pg)
    await pg.locator("#modal .plw-row").nth(0).locator(".pd-e").fill(iso(pp_today() + datetime.timedelta(days=90)))
    await pg.click("#modal #pd-go"); await pg.wait_for_timeout(900)
    await pg.wait_for_selector("#pscfig svg path", timeout=5000)
    old = lambda: pg.evaluate("[...document.querySelectorAll('#pscfig path')].filter(p => p.getAttribute('stroke-dasharray') === '2 5').length")
    ob = pg.locator(".scv-proj .scv-oldb")
    check(await ob.count() == 1 and await ob.inner_text() == "Hide old plan" and await old() == 1, f"{tag}: old plan drawn, button Hide old plan")
    await ob.click(); await pg.wait_for_timeout(300)
    check(await ob.inner_text() == "Show old plan" and await old() == 0 and await pg.locator(".scv-proj .scv-oldk").is_hidden(), f"{tag}: Hide old plan removes the faint line")
    await ob.click(); await pg.wait_for_timeout(300)
    check(await ob.inner_text() == "Hide old plan" and await old() == 1, f"{tag}: Show old plan brings it back")
    leg = await pg.locator(".scv-proj .scv-leg").inner_text()
    check("version 2" in leg and "Old plan (version 1)" in leg, f"{tag}: legend names versions ({leg[:120]!r})")
    await ctx.close()


# ---------------------------------------------------------------- same
async def part_same(b, errs):
    tag = "same s01 desktop"
    ctx, pg = await ctx_page(b, errs, tag)
    await login(pg, "s01", "projects/p1")
    kp = await pg.locator(".kpis .kpi, .kpi5 > div, .kp5 > div").all_inner_texts()
    plan_today = None
    body = await pg.locator(".ptab-body").inner_text()
    m = re.search(r"Plan today\s*\n?\s*([\d.]+)%", body, re.I)
    plan_today = m.group(1) if m else None
    m2 = re.search(r"Planned to date\s*\n?\s*([\d.]+)%", await pg.locator(".scv-proj .apks").inner_text(), re.I)
    sc_plan = m2.group(1) if m2 else None
    m0 = re.search(r"Progress\s*\n?\s*([\d.]+)%", body, re.I)
    m1 = re.search(r"Actual \(ticked\)\s*\n?\s*([\d.]+)%", await pg.locator(".scv-proj .apks").inner_text(), re.I)
    check(m0 and m1 and m0.group(1) == m1.group(1), f"{tag}: project page Progress = S-curve Actual (demo data) ({m0.group(1) if m0 else None} / {m1.group(1) if m1 else None})")
    check(plan_today is not None and plan_today == sc_plan, f"{tag}: project page Plan today = S-curve Planned to date ({plan_today} / {sc_plan})")
    await pg.evaluate("location.hash = '#dashboard'"); await pg.wait_for_selector(".dz"); await pg.wait_for_timeout(400)
    await pg.locator(".dz-tabs button", has_text="S-curve").click(); await pg.wait_for_timeout(400)
    rowt = await pg.locator(".dz-scrow", has_text="DEMO-101").first.inner_text()
    m3 = re.search(r"planned ([\d.]+)%", rowt)
    check(m3 and m3.group(1) == sc_plan, f"{tag}: dashboard S-curve row planned = project page ({m3.group(1) if m3 else None})")
    await pg.locator(".dz-scrow", has_text="DEMO-101").first.locator(".dz-scbtn").click(); await pg.wait_for_timeout(600)
    m4 = re.search(r"Planned to date\s*\n?\s*([\d.]+)%", await pg.locator(".dz-scx .apks").inner_text(), re.I)
    check(m4 and m4.group(1) == sc_plan, f"{tag}: dashboard S-curve panel planned = project page")
    # behind-plan chip: make p1 far behind and compare its line
    await edit_db(pg, "d.progress_snapshots.filter(s => s.project_id === 'p1').forEach(s => { s.actual = 1; }); d.projects.find(p => p.id === 'p1').progress = 1")
    chip = pg.locator(".dz-chip, .dz-att button, [data-chip]", has_text="behind plan")
    if await chip.count():
        await chip.first.click(); await pg.wait_for_timeout(400)
        pt = await pg.locator('.dz-panel[data-panel="plan"]').inner_text()
        m5 = re.search(r"DEMO-101[^\n]*?vs plan ([\d.]+)%", pt)
        check(m5 and m5.group(1) == sc_plan, f"{tag}: behind-plan chip shows the same planned % ({m5.group(1) if m5 else None} vs {sc_plan}; {pt[:300]!r})")
    else:
        check(False, f"{tag}: behind-plan chip shown when p1 is far behind")
    # weekly report for this week: planned = the planned % of its Sunday (today's week)
    await pg.evaluate("location.hash = '#daily'"); await pg.wait_for_timeout(500)
    await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(400)
    await pg.locator(".main .btn", has_text="New weekly report").first.click(); await pg.wait_for_timeout(400)
    await pg.select_option('#modal select[name="project_id"]', "p1")
    await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(900)
    tot = await pg.locator("#modal #wk-tot").inner_text()
    m6 = re.search(r"planned ([\d.]+)%", tot)
    today_is_sun = pp_today().weekday() == 6
    if today_is_sun:
        check(m6 and m6.group(1) == sc_plan, f"{tag}: this week's weekly report planned = project page on Sunday ({tot!r})")
    else:
        check(m6 is not None, f"{tag}: weekly report shows a planned % ({tot!r})")
        notes.append("same: weekly report planned = its Sunday, project page = today (equal only on Sundays); run on a Sunday for the equality check")
    await ctx.close()


# ---------------------------------------------------------------- km
ALLOW = {"DEMO", "GID", "BOQ", "PM", "QS", "MD", "ELV", "MEP", "MVAC", "HVAC", "PDF", "USD", "W", "OK"}
ENG = ["Plan & weights", "Weights total", "Save plan", "Planned start", "Planned finish", "Curve shape", "BOQ section", "Reset weights",
       "Progress this week", "Project week", "Closes Sunday", "Project progress", "Last week", "Save progress", "Tick each step", "this week",
       "Planned to date", "Actual (ticked)", "Difference", "Hide old plan", "Show old plan", "Holiday, not counted", "Week with no progress",
       "Every day counts", "weight", "locked", "Cancel", "S-shape", "Even (straight)", "Trades", "How the weight", "Working days", "Changing the plan",
       "Reason for this version", "No approval", "behind", "ahead", "on plan", "Planned", "Actual", "closes Sun", "ready to save", "from project settings"]

def leftovers(txt):
    words = set(re.findall(r"[A-Za-z][A-Za-z'&]{2,}", txt))
    return sorted(w for w in words if w not in ALLOW)

async def km_check(pg, tag, sel):
    txt = await pg.locator(sel).first.inner_text()
    eng = [s for s in ENG if s in txt]
    check(not eng, f"{tag}: no English UI text ({eng[:6]})")
    lo = leftovers(txt)
    if lo: notes.append(f"{tag}: Latin words left (names/trades?) {lo[:25]}")

async def part_km(b, errs):
    for phone in (False, True):
        tag = f"km s01 {'phone' if phone else 'desktop'}"
        ctx, pg = await ctx_page(b, errs, tag, phone)
        await login(pg, "s01", "projects/p1")
        await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(700)
        await km_check(pg, tag + " S-curve panel", ".scv-proj")
        await svg_click(pg, "pscfig", 5)
        await km_check(pg, tag + " week line", ".scv-proj .scv-info")
        check(await no_hscroll(pg), f"{tag}: no sideways scroll (project page)")
        await pg.screenshot(path=f"{SHOTS}/km-curve-{'p' if phone else 'd'}.png", full_page=True)
        # Plan & weights (button text in Khmer: open by its position in the actions)
        btns = pg.locator(".phub-acts .btn")
        n = await btns.count(); opened = False
        for i in range(n):
            await btns.nth(i).click(); await pg.wait_for_timeout(400)
            if await pg.locator("#modal .plw").count(): opened = True; break
            if await pg.locator("#modal").count(): await pg.locator("#modal .x").first.click(); await pg.wait_for_timeout(300)
        check(opened, f"{tag}: Plan & weights opens in Khmer")
        if opened:
            await km_check(pg, tag + " Plan & weights", "#modal .modal")
            if phone: check(await no_hscroll(pg), f"{tag}: no sideways scroll (Plan & weights)")
            await pg.screenshot(path=f"{SHOTS}/km-plan-{'p' if phone else 'd'}.png", full_page=True)
            await pg.locator("#modal .x").first.click(); await pg.wait_for_timeout(300)
        await ctx.close()
    tag = "km s10 phone"
    ctx, pg = await ctx_page(b, errs, tag, True)
    await login(pg, "s10", "projects/p3")
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(700)
    btns = pg.locator(".phub-acts .btn"); n = await btns.count(); opened = False
    for i in range(n):
        await btns.nth(i).click(); await pg.wait_for_timeout(400)
        if await pg.locator("#modal .prw").count(): opened = True; break
        if await pg.locator("#modal").count(): await pg.locator("#modal .x").first.click(); await pg.wait_for_timeout(300)
    check(opened, f"{tag}: Progress this week opens in Khmer")
    if opened:
        await pg.locator("#modal .prw-th").first.click(); await pg.wait_for_timeout(250)
        await km_check(pg, tag + " Progress this week", "#modal .modal")
        check(await no_hscroll(pg), f"{tag}: no sideways scroll")
        sb = await small_buttons(pg, "#modal .prw-step, #modal .prw-th, #modal .prw-acts .btn")
        check(not sb, f"{tag}: buttons >= 40px in Khmer {sb[:4]}")
        await pg.screenshot(path=f"{SHOTS}/km-week-s10.png", full_page=True)
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for name, fn in (("plan", part_plan), ("week", part_week), ("cutoff", part_cutoff), ("floor", part_floor), ("curve", part_curve), ("same", part_same), ("km", part_km)):
            if name in PARTS:
                n0 = len(errs)
                try: await fn(b, errs)
                except Exception as e: check(False, f"{name}: test stopped: {str(e)[:300]}")
                check(len(errs) == n0, f"{name}: no page errors {errs[n0:n0 + 3]}")
        await b.close()
    for n in notes: print("NOTE " + n)
    print(f"\n{passes} passed, {len(fails)} failed")
    for f in fails: print("  FAIL " + f)
    sys.exit(1 if fails else 0)

asyncio.run(main())
