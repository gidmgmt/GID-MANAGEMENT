"""v132: Bidding org charts: who sees them, nobody gets an alert, drag to arrange, A3 PDF (demo data, local mode).
Run from the repo root:  python3 tests/test_v132_bid_charts.py   (exit code 1 if anything fails; GID_SHOTS=folder keeps pictures)"""
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

fails, SHOTS = [], os.environ.get("GID_SHOTS")
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
TEAM = ["s06", "s08", "s11", "s31", "s18", "s20", "s22", "s28"]


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {info}"), flush=True)
    if not ok: fails.append(name)


async def shot(pg, n):
    if SHOTS: await pg.screenshot(path=f"{SHOTS}/{n}.png")


async def drag(pg, a, b, fx, fy, touch=None):  # person a (or a team name) to a place on person b
    s, t = await pg.locator(a).bounding_box(), await pg.locator(b).bounding_box()
    x0, y0, x1, y1 = s["x"] + s["width"] / 2, s["y"] + s["height"] * .3, t["x"] + t["width"] * fx, t["y"] + t["height"] * fy
    if touch:
        await touch.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x0, "y": y0}]})
        for i in range(1, 9): await touch.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x0 + (x1 - x0) * i / 8, "y": y0 + (y1 - y0) * i / 8}]})
        await touch.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    else:
        await pg.mouse.move(x0, y0); await pg.mouse.down(); await pg.mouse.move(x1, y1, steps=8); await pg.mouse.up()
    await pg.wait_for_timeout(450)


def person(i): return f'#ba-view .bp-n[data-id="{i}"]'
def btn(pg, t): return pg.locator("#modal .btn", has_text=re.compile("^" + t + "$"))
async def places(pg): return await pg.evaluate("Object.fromEntries([...document.querySelectorAll('#modal .bp-n')].map(e => [e.dataset.id, [parseFloat(e.style.left), parseFloat(e.style.top)]]))")


async def make(pg):
    await pg.locator("main .btn", has_text="New org chart").click()
    await pg.fill('#bidf [name="name"]', "School Tender"); await pg.fill('#bidf [name="client"]', "Client F")
    await pg.select_option('#bidf [name="pm_id"]', "s03")
    await pg.evaluate("(t) => { document.querySelectorAll('#bidf details').forEach(d => d.open = true); t.forEach(i => document.querySelector(`#bidf [name=mem][value=${i}]`).click()); }", TEAM)


async def flow(b):
    ctx = await new_context(b, accept_downloads=True); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.set_default_timeout(8000)
    await login(pg, "s31", "bid"); before = await pg.evaluate("(() => { const d = %s; return [d.notifications.length, d.project_members.length, (d.chat_rooms || []).length]; })()" % DB)
    await make(pg); await pg.wait_for_timeout(400); await shot(pg, "edit")
    check("10 people. Nobody gets an alert." in await pg.inner_text("#bid-q"), "the form counts the people and says nobody is alerted", await pg.inner_text("#bid-q"))
    check(await pg.locator("#bid-pv .bp-n").count() == 10, "the A3 preview shows everyone")
    await pg.reload(); await pg.wait_for_selector(".rail"); await pg.locator("main .btn", has_text="New org chart").click()
    check(await pg.input_value('#bidf [name="name"]') == "School Tender" and await pg.locator("#bidf [name=mem]:checked").count() == 8, "a draft comes back after a reload")
    await btn(pg, "Save org chart").click(); await pg.locator('#modal [data-ask="no"]').click(); await btn(pg, "Arrange layout").wait_for(); await pg.wait_for_timeout(300); await shot(pg, "open")
    row = await pg.evaluate(DB + ".bid_charts[0]")
    check(re.fullmatch(r"BOC-\d{4}-0001", row["chart_no"]) and row["author_id"] == "s31" and not row.get("layout"), "saved with a number, arranged by the app", row)

    # v147: phone numbers
    ph = lambda i: pg.locator(f'#modal .bp-n[data-id="{i}"] em')
    check(await ph("s31").inner_text() == "012 555 131" and await pg.locator("#modal .bp-n em").count() == 10, "everyone has the staff list number under the position")
    await pg.locator('#modal .bp-n[data-id="s31"] .bp-p').click(); await pg.wait_for_selector("#bidph"); await pg.wait_for_timeout(200)
    check(await pg.evaluate("document.activeElement.name") == "s31", "a tap on a person opens that number")
    await pg.fill('#bidph [name="s31"]', "abc"); await btn(pg, "Save phone numbers").click(); await pg.wait_for_timeout(200); check(await pg.locator("#bidph").count() == 1, "letters are refused")
    await pg.fill('#bidph [name="s31"]', "+855 12 888 999"); await pg.fill('#bidph [name="s20"]', ""); await shot(pg, "phones"); await btn(pg, "Save phone numbers").click(); await btn(pg, "Arrange layout").wait_for(); await pg.wait_for_timeout(300); await shot(pg, "phoned")
    d = await pg.evaluate(DB); check(d["bid_charts"][0]["phones"] == {"s31": "+855 12 888 999", "s20": ""}, "only the changed numbers are kept on the chart", d["bid_charts"][0].get("phones"))
    check(next(s for s in d["staff"] if s["id"] == "s31")["phone"] == "012 555 131", "the staff list keeps its number")
    check(await ph("s31").inner_text() == "+855 12 888 999" and await ph("s20").count() == 0, "the chart shows the corrected number; an empty one is hidden")

    await btn(pg, "Arrange layout").click(); await pg.wait_for_selector("#ba-view"); await pg.wait_for_timeout(400); await shot(pg, "arrange")
    p = await places(pg); check(p["s22"][1] > p["s18"][1] or p["s20"][1] > p["s18"][1], "design team starts under each other")
    check(await btn(pg, "Undo").is_disabled(), "nothing to undo yet")
    await drag(pg, person("s22"), person("s18"), .95, .5); q = await places(pg); await shot(pg, "dragged")
    check(q["s22"][1] == q["s18"][1] and q["s22"][0] > q["s18"][0], "dragged beside: same row, on the right", q)
    await drag(pg, person("s22"), person("s20"), .5, .97); q = await places(pg)
    check(q["s22"][1] > q["s20"][1], "dragged below: own row under", q)
    await btn(pg, "Undo").click(); await btn(pg, "Undo").click(); await pg.wait_for_timeout(450); check(await places(pg) == p, "Undo goes back to the start")
    await drag(pg, person("s22"), person("s28"), .5, .5); q = await places(pg); check((await pg.evaluate("document.querySelectorAll('.ba-ghost, .ba-bar').length")) == 0 and abs(q["s22"][0] - q["s18"][0]) < 700, "a person stays inside the team")
    await pg.locator('#ba-view .bp-l[data-g="SITE"]').click(); await btn(pg, "All in one row").click(); await pg.wait_for_timeout(450); q = await places(pg)
    check(len({q[i][1] for i in ("s06", "s08", "s11")}) == 1, "team name: all in one row")
    await btn(pg, "All in a column").click(); await pg.wait_for_timeout(450); q = await places(pg); check(len({q[i][1] for i in ("s06", "s08", "s11")}) == 3 and len({q[i][0] for i in ("s06", "s08", "s11")}) == 1, "team name: all in a column")
    await drag(pg, '#ba-view .bp-l[data-g="ENG"]', '#ba-view .bp-l[data-g="SITE"]', 0, .5); q = await places(pg); check(q["s28"][0] < q["s06"][0], "a team name drags the whole team", q)
    await pg.focus(person("s08")); await pg.keyboard.press("ArrowUp"); await pg.wait_for_timeout(450); q = await places(pg); check(q["s08"][1] == q["s06"][1] or q["s08"][1] == q["s11"][1], "arrow keys move a person", q)
    await pg.mouse.click(4, 400); check(await pg.locator("#ba-view").count() == 1, "a tap outside does not lose the work")
    await btn(pg, "Save layout").click(); await btn(pg, "Arrange layout").wait_for(); await pg.wait_for_timeout(400); r = await places(pg)
    check(r == q, "the saved chart keeps the arrangement", (r, q)); await shot(pg, "saved")
    foot = await pg.inner_text("#modal .bp-f"); check(foot == "Green In Design Management System", "foot line: only the system name, no date", foot)
    await pg.evaluate("() => { window.__t = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__t.push(t); return f.call(this, t, ...a); }; }")
    for lang, name in (("EN", "PDF English"), ("KH", "PDF ខ្មែរ")):
        async with pg.expect_download(timeout=20000) as d: await btn(pg, name).click()
        f = await (await d.value).path(); data = open(f, "rb").read(); txt = await pg.evaluate("window.__t.splice(0)")
        box = [round(float(v)) for v in re.search(rb"/MediaBox \[([\d. ]+)\]", data).group(1).split()]
        check(box == [0, 0, 1191, 842] and data.count(b"/Type /Page\n") == 1, f"PDF {lang}: one A3 landscape page", box)
        check("Green In Design Management System" in txt and not re.search(r"enerated|BOC-|\b20\d\d\b", " ".join(txt)), f"PDF {lang}: no date and no number", txt)
        check("+855 12 888 999" in txt and "012 555 106" in txt and "012 555 120" not in txt, f"PDF {lang}: phone numbers", txt)
        check((d and (await d.value).suggested_filename) == row["chart_no"] + f"-OrgChart-{lang}.pdf", f"PDF {lang}: file name")
        if SHOTS: open(f"{SHOTS}/{lang}.pdf", "wb").write(data)
        await pg.locator("#modal .mback").click(); await btn(pg, "Arrange layout").wait_for()
    await btn(pg, "Edit").click(); await pg.evaluate("() => { document.querySelectorAll('#bidf details').forEach(d => d.open = true); document.querySelector('#bidf [name=mem][value=s28]').click(); document.querySelector('#bidf [name=mem][value=s12]').click(); }")
    await btn(pg, "Save org chart").click(); await btn(pg, "Arrange layout").wait_for(); await pg.wait_for_timeout(300); r2 = await places(pg)
    check("s28" not in r2 and "s12" in r2 and r2["s08"][1] < r2["s12"][1], "changing people keeps the layout; a new person gets a new line")
    await btn(pg, "Copy for another bid").click(); await pg.fill('#bidf [name="name"]', "Second bid"); await btn(pg, "Save org chart").click(); await pg.locator('#modal [data-ask="no"]').click(); await btn(pg, "Arrange layout").wait_for(); await pg.wait_for_timeout(300)
    rows = await pg.evaluate(DB + ".bid_charts"); check(len(rows) == 2 and {x["chart_no"][-4:] for x in rows} == {"0001", "0002"} and all(x.get("layout") and x["phones"]["s31"] == "+855 12 888 999" for x in rows), "a copy keeps the layout, the phone numbers and gets its own number")
    await btn(pg, "Remove").click(); await pg.fill('#modal [name="reason"]', "test"); await pg.locator("#modal .btn.danger, #modal .btn.primary").last.click(); await pg.wait_for_timeout(500)
    rows = await pg.evaluate(DB + ".bid_charts"); check(len(rows) == 2 and sum(1 for x in rows if x.get("removed_at")) == 1 and await pg.locator("main tbody tr").count() == 1, "Remove hides the chart and keeps the row")
    after = await pg.evaluate("(() => { const d = %s; return [d.notifications.length, d.project_members.length, (d.chat_rooms || []).length]; })()" % DB)
    check(after == before, "nobody got an alert, a project or a chat room", (before, after)); check(not errs, "no page error", errs); await ctx.close()


async def phone(b):
    ctx = await new_context(b, phone=True, has_touch=True, is_mobile=True); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.set_default_timeout(8000)
    await login(pg, "s30", "bid"); await pg.wait_for_timeout(900); await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({ theme: 'dark', lang: 'km' }))"); await pg.reload(); await pg.wait_for_selector("main .btn.primary"); await pg.wait_for_timeout(900)  # the app has saved its own start data
    await pg.evaluate("([t]) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); d.bid_charts = [{ id: 'b1', chart_no: 'BOC-2026-0001', name: 'School Tender', md_id: 's01', pm_id: 's03', team: t, author_id: 's30', created_at: new Date().toISOString() }]; localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }", [TEAM]); await pg.reload()
    await pg.locator("main tbody tr, main .mcard").first.click(); await pg.wait_for_selector("#modal .bp-n"); await pg.wait_for_timeout(500); await shot(pg, "ph-open")
    await pg.locator("#modal .btn", has_text="រៀបចំប្លង់").click(); await pg.wait_for_selector("#ba-view"); await pg.wait_for_timeout(500)
    await pg.evaluate("(s) => document.querySelector(s).scrollIntoView({ block: 'center', inline: 'center' })", person("s20")); await pg.wait_for_timeout(200)
    cdp = await ctx.new_cdp_session(pg); await shot(pg, "ph-arr"); await drag(pg, person("s20"), person("s18"), .95, .5, cdp); q = await places(pg); await shot(pg, "ph-drag")
    check(q["s20"][1] == q["s18"][1], "phone: a finger moves a person beside another", q)
    eng = await pg.evaluate("[...document.querySelectorAll('#modal *')].filter(e => !e.closest('.notr') && e.children.length === 0 && /[A-Za-z]{4}/.test(e.textContent)).map(e => e.textContent)")
    check(not eng, "phone Khmer: every word is translated", eng)
    check(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "phone: no sideways scroll"); check(not errs, "phone: no page error", errs); await ctx.close()


async def roles(b):
    async def one(sid, ok):
        ctx = await new_context(b); pg = await ctx.new_page(); await login(pg, sid, "bid"); n = await pg.locator('.nav a[href="#bid"], .nav [data-route="bid"]').count(); t = await pg.inner_text("main")
        check((n > 0) == ok and ("New org chart" in t) == ok, f"{sid}: {'sees' if ok else 'does not see'} Bidding org charts", (n, t[:80])); await ctx.close()
    await asyncio.gather(*[one(s, s in ("s01", "s30", "s31", "s33")) for s in ("s01", "s30", "s31", "s33")]); await asyncio.gather(*[one(s, False) for s in ("s02", "s06", "s18", "s34", "s35", "s39")])


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); await asyncio.gather(flow(b), phone(b), roles(b)); await b.close()
    print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)

asyncio.run(main())
