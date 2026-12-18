"""v90 QA sweep: "save traps". A hurried site user fills a form and taps the main Save / Submit / Send without tapping a
secondary button (+ Add item, + Add trade, Add ticked, + Add scope, + Add item in a site assessment...). What was on the
screen must be saved (localStorage gid-demo-v6), or a clear warning must be shown. Also: values edited in tables are kept,
and a second edit + Save saves the second value.

Each check prints PASS / FAIL. Known open bugs are reported as FAIL (they stay red until fixed).
Run: GID_TEST_LIBS=... python3 tests/test_v90_save_traps.py [name ...]   (names = the test functions below, optional)
"""
import asyncio, json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, img_bytes

passes, fails, errs = 0, [], []
def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)

async def D(pg, tbl=None):
    d = await pg.evaluate("() => JSON.parse(localStorage.getItem('gid-demo-v6'))")
    return d.get(tbl, []) if tbl else d

async def toasts(pg):
    return " | ".join(await pg.locator("#toasts .toast").all_inner_texts())

async def page(b, who, route, phone=False):
    ctx = await new_context(b, phone=phone); pg = await ctx.new_page()
    tag = f"{who} {'phone' if phone else 'desktop'}"
    pg.on("pageerror", lambda e: errs.append(f"{tag} {route}: {str(e)[:200]}"))
    pg.set_default_timeout(8000)
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    await login(pg, who, route); await pg.wait_for_timeout(300)
    return ctx, pg

async def mbtn(pg, text, scope="#modal"):
    await pg.locator(f"{scope} .btn, {scope} button", has_text=text).first.click(); await pg.wait_for_timeout(350)

async def close_all(pg):
    for _ in range(4):
        if not await pg.locator("#modal").is_visible(): return
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(250)

async def main_btn(pg, text):
    await close_all(pg)
    await pg.locator(".main .btn:visible", has_text=text).first.click(); await pg.wait_for_timeout(400)

async def submit(pg):
    await pg.click("#modal #mform button[type=submit]"); await pg.wait_for_timeout(600)

async def modal_open(pg):
    return await pg.locator("#modal .modal-body").count() > 0 and await pg.locator("#modal").is_visible()

PHOTO = {"name": "p.png", "mimeType": "image/png", "buffer": img_bytes()}


# ---------------------------------------------------------------- requests
async def t_material(b, phone=False):
    tag = "material s10 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s10", "requests", phone)
    n0 = len(await D(pg, "requests"))
    await main_btn(pg, "New request"); await pg.locator("#modal .typebtn", has_text="Material").click(); await pg.wait_for_timeout(400)
    sel = pg.locator('#modal select[data-k="item_id"]').first
    opt = await sel.locator("option").nth(1).get_attribute("value")
    await sel.select_option(opt); await pg.wait_for_timeout(250)
    # hurried: type the quantity and tap Submit at once (no blur, no + Add item)
    await pg.locator('#modal input[data-k="qty"]').first.fill("7")
    await pg.click("#mr-go"); await pg.wait_for_timeout(700)
    r = await D(pg, "requests")
    new = r[len(r) - 1] if len(r) > n0 else None
    check(new and new["items"] and new["items"][0]["qty"] == 7, f"{tag}: qty typed then Submit at once is saved ({new and new['items']})")
    # note typed first, then the quantity changed (change event redraws the form) -> note must stay
    await main_btn(pg, "New request"); await pg.locator("#modal .typebtn", has_text="Material").click(); await pg.wait_for_timeout(400)
    await pg.fill("#mr-n", "Urgent for slab pour")
    await pg.fill("#mr-d", "2027-01-20")
    sel = pg.locator('#modal select[data-k="item_id"]').first
    await sel.select_option(opt); await pg.wait_for_timeout(250)
    note1 = await pg.input_value("#mr-n")
    await pg.locator('#modal input[data-k="qty"]').first.fill("3"); await pg.locator('#modal input[data-k="qty"]').first.press("Tab"); await pg.wait_for_timeout(250)
    note2 = await pg.input_value("#mr-n"); d2 = await pg.input_value("#mr-d")
    await pg.click("#mr-add"); await pg.wait_for_timeout(250)
    note3 = await pg.input_value("#mr-n"); d3 = await pg.input_value("#mr-d")
    check(note1 == note2 == note3 == "Urgent for slab pour", f"{tag}: Note kept when item/qty/+Add item redraws the form (after item: '{note1}', after qty: '{note2}', after +Add: '{note3}')")
    check(d2 == d3 == "2027-01-20", f"{tag}: Needed-by kept when the form redraws (after qty: {d2}, after +Add: {d3})")
    # second line added but left empty, then Submit -> only line 1 saved, no error
    await pg.click("#mr-go"); await pg.wait_for_timeout(700)
    r2 = await D(pg, "requests"); last = r2[-1]
    check(len(r2) == len(r) + 1 and last["items"][0]["qty"] == 3, f"{tag}: request with an empty extra line saved")
    check(last.get("details") == "Urgent for slab pour" and last.get("needed_by") == "2027-01-20", f"{tag}: saved note/needed-by = what was on screen ({last.get('details')!r}, {last.get('needed_by')})")
    await ctx.close()

async def t_generic(b, phone=False):
    v = "phone" if phone else "desktop"
    ctx, pg = await page(b, "s10", "requests", phone)
    for typ, fill in (("Petty cash", {"title": "Drinking water", "amount": "35"}), ("Leave", {"title": "Family", "leave_days": "2"}), ("Overtime", {"title": "Slab pour night"}), ("Purchase", {"title": "Drill", "amount": "120"})):
        n0 = len(await D(pg, "requests"))
        await main_btn(pg, "New request"); await pg.locator("#modal .typebtn", has_text=typ).first.click(); await pg.wait_for_timeout(400)
        for k, val in fill.items(): await pg.fill(f'#mform [name="{k}"]', val)
        await submit(pg)
        r = await D(pg, "requests")
        ok = len(r) == n0 + 1 and r[-1]["type"] == typ and r[-1]["title"] == fill["title"]
        check(ok, f"{typ} s10 {v}: saved ({await toasts(pg) if not ok else ''})")
    await ctx.close()


# ---------------------------------------------------------------- site daily report
async def t_site_daily(b, phone=False):
    tag = "site report s10 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s10", "daily", phone)
    n0 = len(await D(pg, "daily_reports"))
    await main_btn(pg, "Site report"); await pg.wait_for_timeout(800)
    await pg.locator('#modal [data-sess="Morning"]').click(); await pg.wait_for_timeout(300)
    # type the first trade row, tap + Add trade, type the second row, then Send (no blur)
    await pg.locator('#modal [data-t="0"][data-tk="workers"]').fill("4")
    await pg.click("#sd-addt"); await pg.wait_for_timeout(250)
    w0 = await pg.locator('#modal [data-t="0"][data-tk="workers"]').input_value()
    check(w0 == "4", f"{tag}: first trade workers kept after + Add trade ({w0})")
    await pg.locator('#modal [data-t="1"][data-tk="trade"]').fill("Rebar crew")
    await pg.locator('#modal [data-t="1"][data-tk="workers"]').fill("6")
    await pg.locator('#modal textarea[data-f="plan"]').fill("Column C3 rebar")
    await pg.set_input_files("#sd-ph", PHOTO); await pg.wait_for_timeout(800)
    await pg.locator('#modal [data-cap="0"]').fill("Rebar at C3")
    if await pg.locator('#sd-loc [data-f="loc_note"]').count(): await pg.fill('#sd-loc [data-f="loc_note"]', "Test away")
    await pg.click("#sd-go"); await pg.wait_for_timeout(1500)
    t = await toasts(pg)
    r = await D(pg, "daily_reports")
    new = r[-1] if len(r) > n0 else None
    tr = {x["trade"]: x["workers"] for x in (new or {}).get("trades", [])}
    check(new is not None, f"{tag}: report saved ({t[-120:]})")
    if new:
        check(tr.get("Rebar crew") in (6, "6") and tr.get("GID site staff") in (4, "4"), f"{tag}: both trade rows saved ({tr})")
        check(str(new.get("manpower")) == "10", f"{tag}: workers total from trades = 10 ({new.get('manpower')})")
        check((new.get("captions") or [""])[0] == "Rebar at C3", f"{tag}: photo caption typed last is saved ({new.get('captions')})")
        check(new.get("plan") == "Column C3 rebar", f"{tag}: plan saved")
    await ctx.close()


# ---------------------------------------------------------------- design daily
async def t_design_daily(b, phone=False):
    tag = "design daily s19 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s19", "daily", phone)
    n0 = len(await D(pg, "daily_reports"))
    await main_btn(pg, "My daily work"); await pg.wait_for_timeout(700)
    blk = pg.locator("#modal .ddp").first
    o = await blk.locator(".ddp-name option").nth(1).get_attribute("value")
    await blk.locator(".ddp-name").select_option(o)
    rows = blk.locator(".ddp-items .ddi")
    await rows.first.locator(".ddi-t").fill("Ground floor plan")
    await rows.first.locator(".ddi-pv").fill("40")
    await blk.locator(".ddp-add").click(); await pg.wait_for_timeout(200)
    await rows.nth(rows_n := (await rows.count()) - 1).locator(".ddi-t").fill("Section A-A")
    await rows.nth(rows_n).locator(".ddi-pv").fill("20")
    await blk.locator(".ddp-next").fill("Elevations")
    # second project block typed, no extra button
    await pg.click("#dd-addp"); await pg.wait_for_timeout(250)
    b2 = pg.locator("#modal .ddp").nth(1)
    o2 = await b2.locator(".ddp-name option").nth(2).get_attribute("value")
    await b2.locator(".ddp-name").select_option(o2)
    await b2.locator(".ddi-t").first.fill("MEP coordination"); await b2.locator(".ddi-pv").first.fill("50")
    await pg.fill("#dd-plan", "Finish sections")
    await pg.locator("#modal .form-actions .btn.primary").click(); await pg.wait_for_timeout(1200)
    r = await D(pg, "daily_reports"); new = r[-1] if len(r) > n0 else None
    t = await toasts(pg)
    check(new is not None, f"{tag}: report saved ({t[-120:]})")
    if new:
        txt = json.dumps(new)
        check(all(s in txt for s in ("Ground floor plan", "Section A-A", "MEP coordination")), f"{tag}: all 3 items of 2 projects saved")
        check("Elevations" in txt and new.get("plan") == "Finish sections", f"{tag}: next/plan saved")
    await ctx.close()


# ---------------------------------------------------------------- weekly report (PM)
async def t_weekly(b, phone=False):
    tag = "weekly s03 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s03", "daily", phone)
    await pg.locator(".tabs .tab", has_text="Weekly").first.click(); await pg.wait_for_timeout(400)
    await main_btn(pg, "New weekly report"); await pg.wait_for_timeout(400)
    if await pg.locator("#mform").count(): await submit(pg); await pg.wait_for_timeout(600)
    if not await pg.locator("#wk-save").count():
        check(False, f"{tag}: weekly editor opened"); await ctx.close(); return
    await pg.locator('#modal textarea[data-f="summary"]').fill("Summary one")
    await pg.click("#wk-addi"); await pg.wait_for_timeout(250)
    await pg.locator("#modal .wk-ir .wk-id").last.fill("Client to confirm tiles")
    pk = pg.locator("#modal .wk-p")
    if await pk.count(): await pk.first.fill("55")
    await pg.click("#wk-save"); await pg.wait_for_timeout(900)
    w = await D(pg, "weekly_reports"); new = w[-1]
    check(new.get("summary") == "Summary one" and any(i["desc"] == "Client to confirm tiles" for i in new.get("issues", [])), f"{tag}: issue typed after + Add issue saved")
    if await pk.count() if False else True:
        check(not new.get("packages") or new["packages"][0]["progress"] == 55, f"{tag}: package % typed is saved ({(new.get('packages') or [{}])[0].get('progress')})")
    # second edit
    await pg.locator(".main table tr.click", has_text="WPR").first.click(); await pg.wait_for_timeout(500)
    await mbtn(pg, "Edit"); await pg.wait_for_timeout(400)
    if await pg.locator('#modal textarea[data-f="summary"]').count():
        await pg.locator('#modal textarea[data-f="summary"]').fill("Summary two")
        await pg.click("#wk-save"); await pg.wait_for_timeout(900)
        w2 = await D(pg, "weekly_reports"); x = [y for y in w2 if y["id"] == new["id"]][0]
        check(x["summary"] == "Summary two", f"{tag}: second edit saved ({x['summary']})")
    else:
        check(False, f"{tag}: Edit reopened the weekly editor")
    await ctx.close()


# ---------------------------------------------------------------- tasks
async def t_tasks(b, phone=False):
    tag = "tasks s01 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s01", "projects", phone)
    await pg.locator(".tabs .tab", has_text="Tasks").first.click(); await pg.wait_for_timeout(300)
    n0 = len(await D(pg, "tasks"))
    await main_btn(pg, "New task"); await pg.wait_for_timeout(400)
    ps = pg.locator('#mform select[name="project_id"]')
    await ps.select_option("p1"); await pg.wait_for_timeout(200)
    row = pg.locator("#modal .mt-row").first
    await row.locator(".mt-title").fill("Check formwork")
    who = await row.locator(".mt-who option").nth(1).get_attribute("value")
    await row.locator(".mt-who").select_option(who)
    # Pick from list: tick 2 presets, do NOT tap "Add ticked"
    await pg.click("#mt-pick"); await pg.wait_for_timeout(300)
    boxes = pg.locator("#modal .mt-plist:not([hidden]) input[type=checkbox]")
    await boxes.nth(0).check(); await boxes.nth(1).check()
    picked = [await boxes.nth(0).get_attribute("value"), await boxes.nth(1).get_attribute("value")]
    n_rows = await pg.locator("#modal .mt-row").count()
    check(n_rows == 3, f"{tag}: ticking presets adds their rows at once ({n_rows} rows)")
    await submit(pg)
    t = await toasts(pg)
    check(await modal_open(pg) and "who" in t.lower(), f"{tag}: rows without a person -> clear warning ('{t[-60:]}')")
    for i in range(1, n_rows): await pg.locator("#modal .mt-row").nth(i).locator(".mt-who").select_option(who)
    await submit(pg)
    t = await toasts(pg); tk = await D(pg, "tasks"); new = tk[n0:]
    titles = [x["title"] for x in new]
    still = await pg.locator("#modal .mt-picks").count() and await modal_open(pg)
    check("Check formwork" in titles, f"{tag}: typed task saved")
    check(all(p in titles for p in picked) or (still and "tick" in t.lower()), f"{tag}: ticked presets (not added) are saved or warned (saved {titles}; toast '{t[-100:]}')")
    if still: await pg.keyboard.press("Escape")
    # edit task twice
    await login(pg, "s01", "projects"); await pg.locator(".tabs .tab", has_text="Tasks").first.click(); await pg.wait_for_timeout(300)
    tid = [x for x in await D(pg, "tasks") if x["title"] == "Check formwork"][0]["id"]
    for i, nm in enumerate(("Check formwork B", "Check formwork C")):
        await pg.locator("table.list tbody tr", has_text="Check formwork").first.click(); await pg.wait_for_timeout(400)
        await mbtn(pg, "Edit"); await pg.wait_for_timeout(300)
        await pg.fill('#mform [name="title"]', nm); await submit(pg)
        x = [y for y in await D(pg, "tasks") if y["id"] == tid][0]
        check(x["title"] == nm, f"{tag}: edit task #{i + 1} saved ({x['title']})")
        if await modal_open(pg): await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
    await ctx.close()


# ---------------------------------------------------------------- team + project settings
async def t_team(b, phone=False):
    for who in ("s01", "s03"):
        tag = f"team {who} " + ("phone" if phone else "desktop")
        ctx, pg = await page(b, who, "projects/p1", phone)
        cur = {m["staff_id"] for m in await D(pg, "project_members") if m["project_id"] == "p1"}
        await pg.locator(".main button", has_text=re.compile("^Team$")).first.click(); await pg.wait_for_timeout(300)
        await main_btn(pg, "Manage team"); await pg.wait_for_timeout(300)
        box = pg.locator('#tform input[name="mem"]:not(:checked)').first
        sid = await box.get_attribute("value"); await box.locator("xpath=..").click()
        await pg.click("#tform button[type=submit]"); await pg.wait_for_timeout(700)
        now = {m["staff_id"] for m in await D(pg, "project_members") if m["project_id"] == "p1"}
        check(sid in now and cur <= now, f"{tag}: ticked person added ({sid}) ({await toasts(pg)})")
        # project settings: edit twice
        for i, nm in enumerate(("Name edit one", "Name edit two")):
            await login(pg, who, "projects/p1")
            await main_btn(pg, "Project settings"); await pg.wait_for_timeout(300)
            await pg.fill('#mform [name="name"]', nm); await submit(pg)
            p = [x for x in await D(pg, "projects") if x["id"] == "p1"][0]
            check(p["name"] == nm, f"{tag}: project settings edit #{i + 1} saved ({p['name']}; {await toasts(pg)})")
            if await modal_open(pg): await pg.keyboard.press("Escape")
        await ctx.close()


# ---------------------------------------------------------------- VO pricing (QS)
async def t_vo(b, phone=False):
    tag = "VO price s31 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s31", "vo", phone)
    vos = [v for v in await D(pg, "variations") if v["status"] in ("Raised", "Priced")]
    if not vos: check(False, f"{tag}: a Raised VO exists"); await ctx.close(); return
    v = vos[0]
    await pg.locator("table.list tbody tr", has_text=v["vo_no"]).first.click(); await pg.wait_for_timeout(400)
    if not await pg.locator("#modal .btn", has_text=re.compile("Price it|Edit price|Re-price")).count():
        check(False, f"{tag}: Price button on {v['vo_no']} ({v['status']})"); await ctx.close(); return
    await pg.locator("#modal .btn", has_text=re.compile("Price it|Edit price|Re-price")).first.click(); await pg.wait_for_timeout(400)
    l0 = pg.locator('#voform .voline[data-i="0"]')
    await l0.locator(".l-item").fill("Cable 4mm"); await l0.locator(".l-qty").fill("100"); await l0.locator(".l-rate").fill("2.5")
    await pg.click("#vo-add"); await pg.wait_for_timeout(200)
    l1 = pg.locator('#voform .voline[data-i="1"]')
    await l1.locator(".l-item").fill("Labour"); await l1.locator(".l-qty").fill("1"); await l1.locator(".l-rate").fill("80")
    check(await l0.locator(".l-rate").input_value() == "2.5", f"{tag}: line 1 kept after + Add line")
    await pg.click("#voform button[type=submit]"); await pg.wait_for_timeout(700)
    x = [y for y in await D(pg, "variations") if y["id"] == v["id"]][0]
    check(len(x.get("lines", [])) == 2 and x["lines"][1]["rate"] == 80, f"{tag}: both lines saved ({x.get('lines')})")
    await ctx.close()


# ---------------------------------------------------------------- site visit report
async def t_svr(b, phone=False):
    tag = "SVR s01 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s01", "svr", phone)
    n0 = len(await D(pg, "site_visits"))
    await main_btn(pg, "New site visit"); await pg.wait_for_timeout(600)
    f = pg.locator("#svform")
    for k, val in (("client", "Mr Dara"), ("contact_phone", "012 345 678"), ("address", "St 271"), ("requirements", "3-storey house")):
        await f.locator(f'[data-k="{k}"]').fill(val)
    for sel in ('input[name="vby"]', 'input[name="scope"][value="Structure"]'):
        bx = f.locator(sel).first
        if not await bx.is_checked(): await bx.locator("xpath=..").click()
    await pg.fill("#site_loc", "11.5561, 104.9283")
    await pg.set_input_files("#sv-ph", PHOTO); await pg.wait_for_timeout(800)
    # follow-up action typed in the first row, no + Add action; then a second action after + Add action
    acts = f.locator(".svract")
    await acts.first.locator(".a-act").fill("Send quotation")
    await pg.click("#sv-addact"); await pg.wait_for_timeout(200)
    check(await acts.first.locator(".a-act").input_value() == "Send quotation", f"{tag}: action 1 kept after + Add action")
    await acts.last.locator(".a-act").fill("Measure again")
    await f.locator("button[type=submit]").click(); await pg.wait_for_timeout(1200)
    t = await toasts(pg); s = await D(pg, "site_visits")
    new = s[-1] if len(s) > n0 else None
    check(new is not None, f"{tag}: SVR saved ({t[-150:]})")
    if new:
        check([a["action"] for a in new.get("actions", [])] == ["Send quotation", "Measure again"], f"{tag}: both actions saved ({new.get('actions')})")
        check("Structure" in (new.get("scopes") or []), f"{tag}: ticked scope saved")
    await ctx.close()


# ---------------------------------------------------------------- site assessment
async def sa_open_new(pg):
    await pg.locator(".tabs .tab", has_text="Site assessments").first.click(); await pg.wait_for_timeout(300)
    await pg.locator(".main .btn:visible", has_text="New assessment").first.click(); await pg.wait_for_timeout(600)

async def t_sa(b, phone=False):
    tag = "SA s01 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s01", "svr", phone)
    await sa_open_new(pg)
    if not await pg.locator("#sa-next").count():
        check(False, f"{tag}: SA editor opened"); await ctx.close(); return
    await pg.locator('#modal [data-k="project_name"]').fill("Borey test")
    await pg.select_option('#saform select[data-k="project_type"]', "House"); await pg.fill('#saform input[data-k="house_no"]', "P1")
    await pg.click("#sa-next"); await pg.wait_for_timeout(900)
    # step 2: switch to Preset + custom, type a new scope but do NOT tap + Add scope, tap Next
    await pg.locator('#modal [data-su="custom"]').check(); await pg.wait_for_timeout(300)
    await pg.fill("#sa-newsc", "Fire protection")
    await pg.click("#sa-next"); await pg.wait_for_timeout(600)
    t = await toasts(pg)
    sa = (await D(pg, "site_assessments"))[-1]
    has = any((c.get("name") == "Fire protection") for c in (sa.get("scopes") or []))
    check(has or "scope" in t.lower(), f"{tag}: step 2 scope typed but not added -> saved or warned (saved={has}; toast '{t[-100:]}')")
    # step 3: add floor? the floor buttons add at once; check the step for any typed box
    step3_inputs = await pg.locator('#sa-floors input:not([data-su])').count()
    await pg.click("#sa-next"); await pg.wait_for_timeout(600)
    # step 4: type a new item, do NOT tap + Add item, tap Next
    if await pg.locator("#sa-newel").count():
        await pg.fill("#sa-newel", "Water tank stand")
        await pg.keyboard.press("Escape") if False else None
        await pg.click("#sa-next"); await pg.wait_for_timeout(1200)
        t = await toasts(pg)
        sa = [x for x in await D(pg, "site_assessments") if x["id"] == sa["id"]][0]
        has = "Water tank stand" in json.dumps(sa.get("extra") or [])
        check(has or "item" in t.lower(), f"{tag}: step 4 item typed but not added -> saved or warned (saved={has}; toast '{t[-100:]}')")
        # same with Save draft
        await pg.click("#sa-back"); await pg.wait_for_timeout(500)
        await pg.fill("#sa-newel", "Gate motor")
        await pg.click("#sa-draft"); await pg.wait_for_timeout(1500)
        t = await toasts(pg)
        sa = [x for x in await D(pg, "site_assessments") if x["id"] == sa["id"]][0]
        has = "Gate motor" in json.dumps(sa.get("extra") or [])
        check(has or "item" in t.lower(), f"{tag}: step 4 item typed + Save draft -> saved or warned (saved={has}; toast '{t[-100:]}')")
    else:
        check(False, f"{tag}: step 4 add-item box found")
    await ctx.close()

async def t_sa_fill(b, phone=False):
    """Step 4 remarks typed then Next at once: kept; second edit kept."""
    tag = "SA items s01 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s01", "svr", phone)
    await sa_open_new(pg)
    await pg.locator('#modal [data-k="project_name"]').fill("Borey fill")
    await pg.select_option('#saform select[data-k="project_type"]', "House"); await pg.fill('#saform input[data-k="house_no"]', "P1")
    await pg.click("#sa-next"); await pg.wait_for_timeout(900)
    await pg.click("#sa-next"); await pg.wait_for_timeout(400); await pg.click("#sa-next"); await pg.wait_for_timeout(500)
    it = pg.locator("#sa-body .sa-ih").first
    ref = await pg.locator("#sa-body .sa-it").first.get_attribute("data-it")
    await it.click(); await pg.wait_for_timeout(200)
    await pg.locator("#sa-body .sa-seg button", has_text="Done").first.click(); await pg.wait_for_timeout(200)
    await pg.locator(f'#sa-body textarea[data-fi="rem"]').fill("Crack 2 m")
    await pg.click("#sa-next"); await pg.wait_for_timeout(1500)
    sa = (await D(pg, "site_assessments"))[-1]
    check(((sa.get("items") or {}).get(ref) or {}).get("rem") == "Crack 2 m", f"{tag}: remark typed then Next at once saved ({(sa.get('items') or {}).get(ref)})")
    await pg.click("#sa-back"); await pg.wait_for_timeout(400)
    await pg.locator("#sa-body .sa-ih").first.click(); await pg.wait_for_timeout(200)
    await pg.locator(f'#sa-body textarea[data-fi="rem"]').fill("Crack 3 m")
    await pg.click("#sa-draft"); await pg.wait_for_timeout(1500)
    sa = [x for x in await D(pg, "site_assessments") if x["id"] == sa["id"]][0]
    check(((sa.get("items") or {}).get(ref) or {}).get("rem") == "Crack 3 m", f"{tag}: second remark + Save draft saved ({(sa.get('items') or {}).get(ref)})")
    await ctx.close()


# ---------------------------------------------------------------- announcements + staff
async def t_ann(b, phone=False):
    tag = "announcement s01 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s01", "admin/ann", phone)
    n0 = len(await D(pg, "announcements"))
    await main_btn(pg, "New announcement"); await pg.wait_for_timeout(300)
    await pg.fill('#mform [name="title"]', "Tile delivery"); await pg.fill('#mform [name="message"]', "Tomorrow 8 am")
    await pg.select_option('#mform [name="audience"]', "some"); await pg.wait_for_timeout(200)
    await pg.fill("#modal .pp-q", "Sok"); await pg.wait_for_timeout(200)
    rows = pg.locator("#modal .pp-row:not([hidden]) input")
    a = await rows.nth(0).get_attribute("value"); await rows.nth(0).check()
    await submit(pg); await pg.wait_for_timeout(500)
    an = await D(pg, "announcements"); new = an[-1] if len(an) > n0 else None
    check(new is not None and new["recipients"] == [a], f"{tag}: ticked person (after search) is the recipient ({new and new['recipients']}; {await toasts(pg)})")
    await ctx.close()

async def t_staff(b, phone=False):
    tag = "staff edit s35 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s35", "people", phone)
    s = [x for x in await D(pg, "staff") if x["id"] == "s12"][0]
    for i, ttl in enumerate(("Site Engineer A", "Site Engineer B")):
        await login(pg, "s35", "people")
        await pg.locator(".main .tab", has_text="List").first.click(); await pg.wait_for_timeout(300)
        await pg.locator(".main [data-act]", has_text=s["name"]).first.click(); await pg.wait_for_timeout(900)
        eb = pg.locator(".btn:visible", has_text=re.compile("^\\s*Edit\\s*$"))
        if not await eb.count(): check(False, f"{tag}: Edit button on the staff badge"); break
        await eb.first.click(); await pg.wait_for_timeout(500)
        await pg.fill('#mform [name="title"]', ttl)
        if i == 0:
            al = pg.locator('#mform input[name="also"]:not(:checked)').first
            await al.locator("xpath=..").click()
        await submit(pg)
        x = [y for y in await D(pg, "staff") if y["id"] == "s12"][0]
        check(x["title"] == ttl, f"{tag}: edit #{i + 1} title saved ({x['title']}; {await toasts(pg)})")
        if i == 0: check(len(x["groups"].split(",")) >= 2, f"{tag}: 'Also works in' tick saved ({x['groups']})")
    await ctx.close()


async def t_money(b, phone=False):
    v = "phone" if phone else "desktop"
    # BOQ budget: + Add section, type the new section, Save (no blur)
    ctx, pg = await page(b, "s31", "cost", phone)
    await pg.locator(".main .btn:visible", has_text=re.compile("(Set|Update) BOQ budget")).first.click(); await pg.wait_for_timeout(400)
    await pg.click("#bq-add"); await pg.wait_for_timeout(200)
    r = pg.locator("#modal .bq-row").last
    await r.locator(".bq-name").fill("Signage works"); await r.locator(".bq-amt").fill("1234.5")
    await submit(pg)
    cl = [c for c in await D(pg, "cost_lines") if c["category"] == "Signage works"]
    check(cl and cl[0]["budget"] == 1234.5, f"BOQ s31 {v}: section typed after + Add section saved ({cl}; {await toasts(pg)})")
    # client claim
    n0 = len(await D(pg, "claims"))
    await close_all(pg); await pg.locator(".main .tab", has_text="Client claims").first.click(); await pg.wait_for_timeout(300)
    await main_btn(pg, "New claim"); await pg.fill('#mform [name="claimed"]', "4321"); await submit(pg)
    c = await D(pg, "claims")
    check(len(c) == n0 + 1 and c[-1]["claimed"] == 4321, f"client claim s31 {v}: saved ({await toasts(pg)})")
    # subcontractor claim
    await pg.evaluate("location.hash='subs'"); await pg.wait_for_timeout(400)
    n0 = len(await D(pg, "sub_payments"))
    await pg.locator("table.list tbody tr", has_text="Angkor").first.click(); await pg.wait_for_timeout(300)
    await pg.locator("#modal .btn", has_text="Claim").first.click(); await pg.wait_for_timeout(300)
    await pg.fill("#mform input[name=claimed]", "777"); await submit(pg)
    sp = await D(pg, "sub_payments")
    check(len(sp) == n0 + 1 and sp[-1]["claimed"] == 777, f"sub claim s31 {v}: saved ({await toasts(pg)})")
    await ctx.close()
    # PO + stock receive (Procurement)
    ctx, pg = await page(b, "s39", "procurement", phone)
    n0 = len(await D(pg, "purchase_orders"))
    await main_btn(pg, "New PO")
    await pg.select_option('#mform [name="project_id"]', index=0); await pg.fill('#mform [name="description"]', "Cable ties"); await pg.fill('#mform [name="amount"]', "45")
    await submit(pg)
    po = await D(pg, "purchase_orders")
    check(len(po) == n0 + 1 and po[-1]["description"] == "Cable ties", f"PO s39 {v}: saved ({await toasts(pg)})")
    await pg.evaluate("location.hash='stock'"); await pg.wait_for_timeout(500)
    n0 = len(await D(pg, "stock_moves"))
    await pg.locator(".main tr.click").first.locator("td").first.click(); await pg.wait_for_timeout(400)
    await mbtn(pg, "Receive"); await pg.fill('#mform [name="qty"]', "12"); await submit(pg)
    sm = await D(pg, "stock_moves")
    check(len(sm) == n0 + 1 and sm[-1]["qty"] == 12, f"stock receive s39 {v}: saved ({await toasts(pg)})")
    await ctx.close()

async def t_docs_tests(b, phone=False):
    v = "phone" if phone else "desktop"
    ctx, pg = await page(b, "s30", "docs", phone)
    n0 = len(await D(pg, "documents"))
    await main_btn(pg, "New document")
    await pg.fill('#mform [name="doc_no"]', "E-901"); await pg.fill('#mform [name="title"]', "Lighting layout")
    await submit(pg)
    d = await D(pg, "documents")
    check(len(d) == n0 + 1 and d[-1]["doc_no"] == "E-901", f"new document s30 {v}: saved ({await toasts(pg)})")
    await ctx.close()
    # test sheet: + Add line, type the 4th line, Save without blur
    ctx, pg = await page(b, "s12", "handover", phone)
    await main_btn(pg, "New test sheet")
    await pg.select_option("#mform select[name=project_id]", "p1"); await pg.select_option("#mform select[name=test_type]", "RCD"); await pg.fill("#mform input[name=location]", "DB-T9"); await submit(pg)
    await pg.wait_for_timeout(300)
    rows = pg.locator("#tform .tgrid .tr")
    await rows.nth(0).locator("[data-k=id]").fill("C01"); await rows.nth(0).locator("[data-k=v1]").fill("30"); await rows.nth(0).locator("[data-k=v2]").fill("20")
    await pg.click("#t-add"); await pg.wait_for_timeout(200)
    check(await rows.nth(0).locator("[data-k=v2]").input_value() == "20", f"test sheet s12 {v}: line 1 kept after + Add line")
    await rows.nth(3).locator("[data-k=id]").fill("C04"); await rows.nth(3).locator("[data-k=v1]").fill("30"); await rows.nth(3).locator("[data-k=v2]").fill("22")
    await pg.click("#tform button[type=submit]"); await pg.wait_for_timeout(800)
    t = [x for x in await D(pg, "tests") if x["location"] == "DB-T9"][0]
    check([r["id"] for r in t["rows"]] == ["C01", "C04"], f"test sheet s12 {v}: typed lines saved ({[r.get('id') for r in t['rows']]}; {await toasts(pg)})")
    await ctx.close()

async def t_sa_close(b, phone=False):
    """Step 4: item typed in the add box, then the window is closed (X): kept or warned?"""
    tag = "SA close s01 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s01", "svr", phone)
    await sa_open_new(pg)
    await pg.locator('#modal [data-k="project_name"]').fill("Borey close")
    await pg.select_option('#saform select[data-k="project_type"]', "House"); await pg.fill('#saform input[data-k="house_no"]', "P1")
    await pg.click("#sa-next"); await pg.wait_for_timeout(900)
    await pg.click('.sa-stp[data-go="4"]'); await pg.wait_for_timeout(400)
    await pg.fill("#sa-newel", "Roof drain cover")
    await pg.locator("#modal .modal-head .x").first.click(); await pg.wait_for_timeout(1800)
    if not phone: await pg.screenshot(path="/tmp/v90-sa-close.png")
    t = await toasts(pg)
    sa = [x for x in await D(pg, "site_assessments") if x.get("project_name") == "Borey close"]
    has = sa and "Roof drain cover" in json.dumps(sa[0].get("extra") or [])
    still = await pg.locator("#sa-newel").count() > 0
    check(has or still, f"{tag}: item typed in the add box, window closed -> saved or window kept open (saved={bool(has)}; open={still}; toast '{t[-90:]}')")
    await ctx.close()


async def t_km(b, phone=False):
    """Khmer + dark: the forms above open with no JS error and their add buttons are in Khmer."""
    tag = "km-dark s01 " + ("phone" if phone else "desktop")
    ctx, pg = await page(b, "s01", "svr", phone)
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(500)
    await pg.locator(".main .tabs .tab").nth(1).click(); await pg.wait_for_timeout(300)
    await pg.evaluate("[...document.querySelectorAll('.main .btn')].find(b => /[＋+]/.test(b.textContent)).click()"); await pg.wait_for_timeout(500)
    await pg.fill('#saform input[data-k="project_name"]', "KM test"); await pg.select_option('#saform select[data-k="project_type"]', "House"); await pg.fill('#saform input[data-k="house_no"]', "P1")
    await pg.click("#sa-next"); await pg.wait_for_timeout(900)
    await pg.click('.sa-stp[data-go="4"]'); await pg.wait_for_timeout(400)
    txt = await pg.inner_text("#sa-addx")
    check(re.search(r"[\u1780-\u17FF]", txt) is not None, f"{tag}: SA + Add item button in Khmer ({txt})")
    await pg.fill("#sa-newel", "ធុងទឹក"); await pg.click("#sa-next"); await pg.wait_for_timeout(1200)
    sa = [x for x in await D(pg, "site_assessments") if x.get("project_name") == "KM test"][0]
    check("ធុងទឹក" in json.dumps(sa.get("extra") or [], ensure_ascii=False), f"{tag}: Khmer item typed + Next saved")
    if not phone: await pg.screenshot(path="/tmp/v90-km-sa.png")
    await ctx.close()


TESTS = [t_material, t_generic, t_site_daily, t_design_daily, t_weekly, t_tasks, t_team, t_vo, t_svr, t_sa, t_sa_fill, t_ann, t_staff, t_money, t_docs_tests, t_sa_close, t_km]

async def main():
    want = sys.argv[1:]
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for fn in TESTS:
            if want and fn.__name__ not in want: continue
            for phone in (False, True):
                try: await fn(b, phone)
                except Exception as e: check(False, f"{fn.__name__} {'phone' if phone else 'desktop'}: crashed {str(e)[:300]}")
        await b.close()
    for e in errs: print("PAGE ERROR", e)
    check(not errs, f"no JS errors ({len(errs)})")
    print(f"\n{passes} passed, {len(fails)} failed")
    for f in fails: print(" -", f)
    sys.exit(1 if fails else 0)

asyncio.run(main())
