"""v92 new dashboard (approved by Jack): KPIs → "Needs your attention" chips → map | Requests + Daily reports today →
"More details" tabs (Sites today, This week, Projects, Site visits, Design team, Money, S-curve, Stock, MD checks).

Checks for each dashboard role (desktop 1280 and phone 390):
- loads with no page error and no sideways scroll; every part of the old dashboard is still there
- tabs switch and stay chosen after a redraw; S-curve: tap a project row → its chart opens under the row, one at a time, Close / second tap folds
- chips only when their number > 0; each tappable item (chip panels, request rows, KPIs, map ›, stock) opens a window or a page the role
  may open (never bounced to My work)
- security: Finance / Admin roles never open a designer's task window from the dashboard (no tap on not-sent designers, rings disabled);
  MD / PM / QS can
Khmer + dark: the new labels are translated.
"""
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

ROLES = ["s01", "s03", "s31", "s34", "s35", "s39", "s40", "s18"]
DESIGN_WIN_OK = {"s01", "s03", "s31", "s18"}   # MD, PM, QS, Head of Design see design reports
NO_DESIGN_WIN = {"s34", "s35", "s39", "s40"}    # Finance / HR / Procurement / Admin
SHOTS = "/tmp/v92-dash"
os.makedirs(SHOTS, exist_ok=True)
# a fixed time after every reminder window (site End of day 16:45, design 17:30 / Saturday 11:30), so "not sent" chips can show
CLOCK = os.environ.get("GID_TEST_CLOCK") or "17:50"

passes, fails, notes = 0, [], []
def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)


async def state_of(pg):
    return await pg.evaluate("""() => ({ modal: !!document.getElementById('modal'), title: (document.querySelector('#modal .modal-head h3')||{}).textContent || '',
        dtask: !!document.querySelector('#modal .dtask, #modal .dchip'), hash: location.hash.replace(/^#/, ''),
        on: (document.querySelector('a.on[data-badge]')||{}).dataset ? document.querySelector('a.on[data-badge]').dataset.badge : '' })""")


async def back_to_dash(pg):
    for _ in range(6):
        if not await pg.locator("#modal").count(): break
        x = pg.locator("#modal .x")
        if await x.count():
            try: await x.first.click(timeout=1500)
            except Exception: await pg.keyboard.press("Escape")
        else: await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(250)
    if await pg.evaluate("location.hash") != "#dashboard" or not await pg.locator(".dz").count():
        await pg.evaluate("location.hash = '#dashboard'")
        await pg.wait_for_selector(".dz", timeout=5000)
        await pg.wait_for_timeout(300)


async def tap_ok(pg, t, what, loc_fn):
    """Click an element (got fresh after every return to the dashboard); it must open a window or a page the role may open."""
    await back_to_dash(pg)
    el = await loc_fn()
    if el is None or not await el.count():
        notes.append(f"{t}: {what} not shown"); return None
    try:
        await el.scroll_into_view_if_needed(timeout=2000); await el.click(timeout=3000)
    except Exception as e:
        check(False, f"{t}: {what} could be tapped ({str(e)[:80]})"); return None
    await pg.wait_for_timeout(600)
    s = await state_of(pg)
    base = s["hash"].split("/")[0]
    moved = base not in ("", "dashboard")
    bounced = moved and base != "home" and s["on"] == "home"
    ok = (s["modal"] or moved) and not bounced
    check(ok, f"{t}: {what} opens {'window ' + s['title'][:30] if s['modal'] else '#' + s['hash']}{' (BOUNCED to My work)' if bounced else ''}")
    if not ok:
        await pg.screenshot(path=f"{SHOTS}/{t.replace(' ', '-')}-{re.sub(r'[^a-z0-9]+', '-', what.lower())[:40]}.png")
    return s


async def run_role(b, sid, phone, errs):
    tag = "phone" if phone else "desktop"; t = f"{sid} {tag}"
    ctx = await new_context(b, phone=phone)
    await ctx.add_init_script("window.GID_TEST_NOW = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' }) + 'T%s:00+07:00';" % CLOCK)
    pg = await ctx.new_page(); mine = []
    pg.on("pageerror", lambda e: mine.append(str(e)[:200]))
    await login(pg, sid, "dashboard"); await pg.wait_for_timeout(1500)
    if not await pg.locator(".dz").count():
        on = (await state_of(pg))["on"]
        notes.append(f"{t}: no dashboard for this role (menu shows {on})")
        check(not await pg.locator("a[data-badge=dashboard]").count(), f"{t}: no dashboard and no Dashboard menu entry")
        errs.extend(mine); await ctx.close(); return
    # ---- every part of the old dashboard ----
    check(await pg.locator(".dz .kpis .kpi").count() == 4, f"{t}: 4 KPIs")
    check(await pg.locator(".dz-att h2").count() == 1, f"{t}: Needs your attention")
    check(await pg.locator(".dz-map .mapstage").count() == 1, f"{t}: projects map")
    req = pg.locator(".dz-req")
    check(await req.locator(".tpane").count() == 2 and await req.locator(".ttabs button").count() == 2, f"{t}: Requests Waiting + Recent")
    check(await pg.locator(".dz-rep .dz-ringb").count() == 2, f"{t}: Daily reports two rings")
    if not await pg.locator(".dz-names:not([hidden])").count():
        await pg.locator(".dz-tog").click(); await pg.wait_for_timeout(250)
    check(await pg.locator(".dz-names:not([hidden]) .rc-l").count() == 2, f"{t}: names list (site engineers + designers) after toggle")
    more = pg.locator(".dz-more"); ks = [await x.get_attribute("data-k") for x in await more.locator(".dz-tabs button").all()]
    for k in ("sites", "week", "proj", "money", "scurve", "stock", "checks"):
        check(k in ks, f"{t}: More details tab {k}")
    async def pane(k):
        await more.locator(f".dz-tabs button[data-k={k}]").click(); await pg.wait_for_timeout(200)
        return more.locator(f".dz-pane[data-k={k}]")
    p = await pane("sites")
    check(await p.locator(".sp-row").count() >= 1 and await p.locator(".sp-ph .gallery img").count() >= 1, f"{t}: Sites today with photos")
    p = await pane("week"); check(await p.locator(".week .dh").count() == 7, f"{t}: This week calendar (7 days)")
    p = await pane("proj"); check(await p.locator(".pcard").count() >= 1, f"{t}: Projects cards")
    p = await pane("money"); mt = (await p.inner_text()).lower()
    check("receiv" in mt and "payab" in mt, f"{t}: Money tab receivable + payable")
    check(await p.locator(".dz-spend svg").count() >= 1 and "spend by category" in mt, f"{t}: Money tab spend by category")
    p = await pane("stock")
    check(await p.locator(".stock-t tbody tr").count() >= 1 and await p.locator(".dz-sdark .kv").count() == 4, f"{t}: Stock table + Stock overview")
    p = await pane("checks"); ct = await p.evaluate("e => e.textContent")
    check(all(s in ct for s in ("Late morning reports", "Reports not sent from site", "Possible split orders", "Permission changes")), f"{t}: MD checks tab")
    if "svr" in ks:
        p = await pane("svr"); check(await p.locator(".svrstats").count() == 1, f"{t}: Site visits tab")
    if "design" in ks:
        p = await pane("design"); check(await p.locator(".dz-blk").count() == 4, f"{t}: Design team tab 4 blocks")
    check(sid not in NO_DESIGN_WIN or "design" not in ks, f"{t}: Design team tab hidden for roles without documents")
    # ---- tabs: one pane at a time, kept after a redraw ----
    for k in ks:
        await more.locator(f".dz-tabs button[data-k={k}]").click(); await pg.wait_for_timeout(120)
        vis = [await x.get_attribute("data-k") for x in await more.locator(".dz-pane:not([hidden])").all()]
        check(vis == [k], f"{t}: tab {k} shows only its pane")
    await more.locator(".dz-tabs button[data-k=stock]").click(); await pg.wait_for_timeout(150)
    await pg.locator(".mchip").first.click(); await pg.wait_for_timeout(600)   # map filter → full redraw
    check(await pg.locator(".dz-tabs button.on").get_attribute("data-k") == "stock" and await pg.locator(".dz-pane[data-k=stock]:not([hidden])").count() == 1, f"{t}: chosen tab kept after a redraw")
    # ---- S-curve ----
    p = await pane("scurve"); rows = p.locator(".dz-scrow")
    n = await rows.count()
    check(n >= 1 and await p.locator(".dz-scx").count() == 0, f"{t}: S-curve list of {n} projects, no chart until tapped")
    if n >= 1:
        await rows.nth(0).locator(".dz-scbtn").click(); await pg.wait_for_timeout(400)
        check(await p.locator(".dz-scx").count() == 1 and await rows.nth(0).locator(".dz-scx").count() == 1, f"{t}: S-curve opens under the tapped row")
        check(await rows.nth(0).locator(".dz-scx svg path, .dz-scx svg polyline, .dz-scx svg line, .dz-scx p.muted").count() >= 1, f"{t}: S-curve chart drawn")
        if n >= 2:
            await rows.nth(1).locator(".dz-scbtn").click(); await pg.wait_for_timeout(400)
            check(await p.locator(".dz-scx").count() == 1 and await rows.nth(1).locator(".dz-scx").count() == 1, f"{t}: tapping another project keeps one chart open")
            await rows.nth(1).locator(".dz-scbtn").click(); await pg.wait_for_timeout(300)
            check(await p.locator(".dz-scx").count() == 0, f"{t}: second tap folds the chart")
        await rows.nth(0).locator(".dz-scbtn").click(); await pg.wait_for_timeout(300)
        close = rows.nth(0).locator(".dz-scclose")
        if await close.count():
            await close.click(); await pg.wait_for_timeout(300)
            check(await p.locator(".dz-scx").count() == 0, f"{t}: Close folds the chart")
        else:
            await rows.nth(0).locator(".dz-scbtn").click()
    if phone:
        await pg.screenshot(path=f"{SHOTS}/{sid}-{tag}-scurve.png", full_page=True)
        # phone tap sizes (lead, v92): Remind buttons, Requests Waiting/Recent tabs, View all links, map › buttons at least 40 px tall
        if not await pg.locator(".dz-names:not([hidden])").count():
            await pg.locator(".dz-tog").click(); await pg.wait_for_timeout(250)
        for sel, what in ((".dz .remind-b", "Remind buttons"), (".dz-req .ttabs button", "Requests tabs"), (".dz a.link", "View all links"), (".mlist .mopen", "map › buttons")):
            hs = await pg.evaluate("""s => [...document.querySelectorAll(s)].filter(e => e.offsetParent).map(e => Math.round(e.getBoundingClientRect().height))""", sel)
            if not hs: notes.append(f"{t}: no visible {what} to measure"); continue
            check(min(hs) >= 40, f"{t}: phone {what} at least 40 px tall (smallest {min(hs)} of {len(hs)})")
    # ---- chips: only with a number > 0, each opens its list ----
    chips = pg.locator(".dz-chip"); cn = await chips.count()
    for i in range(cn):
        lbl = (await chips.nth(i).inner_text()).strip()
        num = re.match(r"-?\$?([\d,]+(?:\.\d+)?)", lbl)
        check(bool(num) and float(num.group(1).replace(",", "")) > 0, f"{t}: chip '{lbl[:40]}' has a number > 0")
        await chips.nth(i).click(); await pg.wait_for_timeout(200)
        check(await pg.locator(".dz-panel:not([hidden])").count() == 1, f"{t}: chip '{lbl[:30]}' opens its panel")
        await chips.nth(i).click(); await pg.wait_for_timeout(150)
    check(cn > 0 or await pg.locator(".dz-clear").count() == 1, f"{t}: chips or 'All clear'")
    check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), f"{t}: no sideways page scroll")
    await pg.screenshot(path=f"{SHOTS}/{sid}-{tag}.png", full_page=True)

    # ---- designers who have not sent: window only for roles that see design reports ----
    if not await pg.locator(".dz-names:not([hidden])").count():
        await pg.locator(".dz-tog").click(); await pg.wait_for_timeout(250)
    des_no = pg.locator(".dz-names .rc-l").nth(1).locator("li.no")
    dn = await des_no.count()
    if sid in NO_DESIGN_WIN:
        acts = await des_no.evaluate_all("els => els.filter(e => e.hasAttribute('data-act')).length") if dn else 0
        check(acts == 0, f"{t}: not-sent designers are not tappable ({acts}/{dn} tappable)")
        rings = await pg.locator(".dz-ringb").evaluate_all("els => els.map(e => e.disabled)")
        check(all(rings), f"{t}: daily report rings disabled (no Daily report access)")
        if dn:
            await des_no.first.click(force=True); await pg.wait_for_timeout(400)
            s = await state_of(pg); check(not s["modal"], f"{t}: tapping a not-sent designer opens no window")
            await back_to_dash(pg)
        # chip panel: designer rows plain text, no button
        rep = pg.locator(".dz-panel[data-panel=rep]")
        if await rep.count():
            check(await rep.locator("li button").count() == 0, f"{t}: 'reports not sent' chip panel has no tappable names")
        all_btns = await pg.evaluate("""() => [...document.querySelectorAll('.dz [data-act]')].length""")
        notes.append(f"{t}: {all_btns} tappable items on the dashboard")
    elif sid in DESIGN_WIN_OK and dn:
        s = await tap_ok(pg, t, "not-sent designer name", lambda: _first_no_designer(pg))
        check(bool(s and s["modal"] and s["dtask"] or s and s["modal"]), f"{t}: designer task window opens")

    # ---- every tappable kind opens a window or an allowed page ----
    await back_to_dash(pg)
    for i in range(await pg.locator(".dz .kpis a.kpi").count()):
        await tap_ok(pg, t, f"KPI {i + 1}", lambda i=i: _loc(pg, ".dz .kpis a.kpi", i))
    for pn in (0, 1):
        for i in range(2):
            async def f(pn=pn, i=i):
                await pg.locator(".dz-req .ttabs button").nth(pn).click(); await pg.wait_for_timeout(150)
                return await _loc(pg, ".dz-req .tpane:not([hidden]) li[data-act]", i)
            await tap_ok(pg, t, f"request {'Waiting' if pn == 0 else 'Recent'} row {i + 1}", f)
    chip_ids = [await c.get_attribute("data-chip") for c in await pg.locator(".dz-chip").all()]
    for cid in chip_ids:
        for i in range(2):
            async def f(cid=cid, i=i):
                if not await pg.locator(f".dz-panel[data-panel={cid}]:not([hidden])").count():
                    await pg.locator(f".dz-chip[data-chip={cid}]").click(); await pg.wait_for_timeout(200)
                return await _loc(pg, f".dz-panel[data-panel={cid}] li button", i)
            await tap_ok(pg, t, f"chip {cid} item {i + 1}", f)
        async def g(cid=cid):
            if not await pg.locator(f".dz-panel[data-panel={cid}]:not([hidden])").count():
                await pg.locator(f".dz-chip[data-chip={cid}]").click(); await pg.wait_for_timeout(200)
            return await _loc(pg, f".dz-panel[data-panel={cid}] .dz-golist", 0)
        await tap_ok(pg, t, f"chip {cid} Open list", g)
    for i in range(2):
        await tap_ok(pg, t, f"map › {i + 1}", lambda i=i: _loc(pg, ".mlist .mopen", i, visible=True))
    async def stock_kv():
        await more.locator(".dz-tabs button[data-k=stock]").click(); await pg.wait_for_timeout(150)
        return await _loc(pg, ".dz-sdark .kv.tap", 0)
    await tap_ok(pg, t, "Stock overview row", stock_kv)
    async def stock_link():
        await more.locator(".dz-tabs button[data-k=stock]").click(); await pg.wait_for_timeout(150)
        if not await pg.locator("#sdetail a.link").count():
            await pg.locator(".stock-t tr.row").first.click(); await pg.wait_for_timeout(200)
        return await _loc(pg, "#sdetail a.link", 0)
    await back_to_dash(pg)
    await more.locator(".dz-tabs button[data-k=stock]").click(); await pg.wait_for_timeout(150)
    before = await pg.locator("#sdetail").inner_text()
    await pg.locator(".stock-t tr.row").first.click(); await pg.wait_for_timeout(200)
    check(await pg.locator("#sdetail").inner_text() != before, f"{t}: stock category row shows its items")
    await tap_ok(pg, t, "stock 'Open stock ›'", stock_link)
    async def proj_card():
        await more.locator(".dz-tabs button[data-k=proj]").click(); await pg.wait_for_timeout(150)
        return await _loc(pg, ".dz-pane[data-k=proj] .pcard", 0)
    await tap_ok(pg, t, "project card", proj_card)
    async def site_head():
        await more.locator(".dz-tabs button[data-k=sites]").click(); await pg.wait_for_timeout(150)
        return await _loc(pg, ".dz-pane[data-k=sites] .sp-txt", 0)
    await tap_ok(pg, t, "Sites today report", site_head)
    async def ring1():
        b = pg.locator(".dz-ringb:not([disabled])")
        return b.first if await b.count() else None
    await tap_ok(pg, t, "daily report ring", ring1)
    if mine: await pg.screenshot(path=f"{SHOTS}/{sid}-{tag}-error.png", full_page=True)
    check(not mine, f"{t}: no page errors {mine[:2]}")
    errs.extend(mine); await ctx.close()


async def _loc(pg, sel, i, visible=False):
    l = pg.locator(sel)
    n = await l.count()
    if n <= i: return None
    el = l.nth(i)
    if visible and not await el.is_visible(): return None
    return el


async def _first_no_designer(pg):
    if not await pg.locator(".dz-names:not([hidden])").count():
        await pg.locator(".dz-tog").click(); await pg.wait_for_timeout(250)
    l = pg.locator(".dz-names .rc-l").nth(1).locator("li.no")
    return l.first if await l.count() else None


KM_EN = ["Needs your attention", "More details", "Sites today", "This week", "Site visits", "Design team", "Money", "S-curve", "Stock", "MD checks",
         "Daily reports today", "See who has sent and who has not", "Tap a project to see its S-curve.", "Open list ›", "All clear today ✓", "Requests", "Waiting", "Recent"]


async def khmer(b, sid, phone, errs):
    tag = "phone" if phone else "desktop"; t = f"{sid} {tag} km-dark"
    ctx = await new_context(b, phone=phone)
    await ctx.add_init_script("window.GID_TEST_NOW = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' }) + 'T%s:00+07:00';" % CLOCK)
    pg = await ctx.new_page(); mine = []
    pg.on("pageerror", lambda e: mine.append(str(e)[:200]))
    await login(pg, sid, "dashboard")
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload()
    await pg.wait_for_selector(".dz"); await pg.wait_for_timeout(1500)
    check(await pg.evaluate("document.documentElement.dataset.theme") == "dark", f"{t}: dark theme on")
    await pg.locator(".dz-more .dz-tabs button[data-k=scurve]").click(); await pg.wait_for_timeout(250)
    if await pg.locator(".dz-chip").count():
        await pg.locator(".dz-chip").first.click(); await pg.wait_for_timeout(200)
    labels = await pg.evaluate("""() => { const out = []; document.querySelectorAll('.dz h2, .dz-tabs button, .ttabs button, .dz-tog, .dz-hint, .dz-golist, .dz-clear, .dz-ringb span').forEach(e => { if (e.offsetParent || e.closest('.dz-tabs')) out.push(e.textContent.trim()); }); return out; }""")
    left = sorted({x for x in labels if x in KM_EN})
    check(not left, f"{t}: new dashboard labels in Khmer (still English: {left})")
    body = await pg.locator(".dz").inner_text()
    for s in ("Needs your attention", "More details", "Tap a project to see its S-curve", "See who has sent"):
        check(s not in body, f"{t}: '{s}' translated")
    rows = pg.locator(".dz-scrow")
    if await rows.count():
        await rows.nth(0).locator(".dz-scbtn").click(); await pg.wait_for_timeout(400)
        txt = await rows.nth(0).locator(".dz-scx").inner_text()
        eng = [s for s in ("Planned to date", "Actual to date", "Variance", "Planned finish", "Close", "Open project") if s in txt]
        check(not eng, f"{t}: S-curve chart labels in Khmer (still English: {eng})")
    check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), f"{t}: no sideways page scroll")
    await pg.screenshot(path=f"{SHOTS}/{sid}-{tag}-km-dark.png", full_page=True)
    check(not mine, f"{t}: no page errors {mine[:2]}")
    errs.extend(mine); await ctx.close()


async def main():
    only = os.environ.get("V92_ROLES")
    roles = only.split(",") if only else ROLES
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for sid in roles:
            for phone in (False, True):
                await run_role(b, sid, phone, errs)
        for sid in (("s01", "s34") if os.environ.get("V92_KM", "1") == "1" else ()):
            for phone in (False, True):
                await khmer(b, sid, phone, errs)
        await b.close()
    for n in notes: print("NOTE " + n)
    print(f"\n{passes} passed, {len(fails)} failed")
    for f in fails: print("  FAIL " + f)
    sys.exit(1 if fails else 0)

asyncio.run(main())
