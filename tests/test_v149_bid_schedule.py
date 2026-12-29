"""v149: team composition and schedule on the Bidding org charts: the choice after saving, the months, the second A3 page (demo data, local mode).
Run from the repo root:  python3 tests/test_v149_bid_schedule.py   (exit code 1 if anything fails; GID_SHOTS=folder keeps pictures)"""
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

fails, SHOTS = [], os.environ.get("GID_SHOTS")
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
TEAM = ["s06", "s08", "s11", "s31", "s18", "s20", "s22", "s28"]
HOOK = "() => { window.__t = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__t.push(String(t)); return f.call(this, t, ...a); }; }"


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {info}"), flush=True)
    if not ok: fails.append(name)


async def shot(pg, n):
    if SHOTS: await pg.screenshot(path=f"{SHOTS}/{n}.png")


def btn(pg, t): return pg.locator("#modal .btn", has_text=re.compile("^" + t + "$"))
async def plan(pg): return await pg.evaluate(DB + ".bid_charts[0].plan")
async def row(pg, i): return await pg.evaluate("(i) => [...document.querySelectorAll(`#bs-g [data-r='${i}']`)].map(e => e.getAttribute('aria-pressed') === 'true' ? 1 : 0).join('')", i)


async def seed(pg, team, ui=None):
    await pg.wait_for_timeout(900)
    await pg.evaluate("([t, ui]) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); d.bid_charts = [{ id: 'b1', chart_no: 'BOC-2026-0001', name: 'School Building Tender', client: 'Demo Client F', location: 'Kampot', md_id: 's01', pm_id: 's03', team: t, author_id: 's31', created_at: new Date().toISOString() }]; localStorage.setItem('gid-demo-v6', JSON.stringify(d)); if (ui) localStorage.setItem('gid-ui', JSON.stringify(ui)); }", [team, ui]); await pg.reload()
    await pg.locator("main tbody tr, main .mcard").first.click(); await pg.wait_for_selector("#modal .bp-n"); await pg.wait_for_timeout(400)


async def pdf(pg, name):
    async with pg.expect_download(timeout=30000) as d: await btn(pg, name).click()
    data = open(await (await d.value).path(), "rb").read(); await pg.locator("#modal .mback").click(); await btn(pg, "Arrange layout").wait_for()
    return data, await pg.evaluate("window.__t.splice(0)")


async def flow(b):
    ctx = await new_context(b, accept_downloads=True); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.set_default_timeout(8000)
    await login(pg, "s31", "bid"); before = await pg.evaluate("(() => { const d = %s; return [d.notifications.length, d.project_members.length, d.events.length]; })()" % DB)
    await pg.locator("main .btn", has_text="New org chart").click(); await pg.fill('#bidf [name="name"]', "School Building Tender"); await pg.select_option('#bidf [name="pm_id"]', "s03")
    await pg.evaluate("(t) => { document.querySelectorAll('#bidf details').forEach(d => d.open = true); t.forEach(i => document.querySelector(`#bidf [name=mem][value=${i}]`).click()); }", TEAM)
    await btn(pg, "Save org chart").click(); await pg.wait_for_selector("[data-ask]"); await shot(pg, "ask"); check(await plan(pg) is None, "saving asks; nothing is made yet")
    await pg.locator('[data-ask="no"]').click(); await btn(pg, "Add team schedule").wait_for(); check(await pg.locator("#modal .bp-box").count() == 1, "Org chart only: one page")
    await pg.evaluate(HOOK); data, _ = await pdf(pg, "PDF English"); check(data.count(b"/Type /Page\n") == 1, "Org chart only: the PDF has one page")

    await btn(pg, "Add team schedule").click(); await pg.wait_for_selector("#bs-g .c"); await pg.wait_for_timeout(300); await shot(pg, "sched")
    check(await pg.locator("#bs-g [data-m]").count() == 10 and await pg.locator("#bs-g [data-p]").count() == 12, "10 people, 12 months to start with")
    modes = await pg.evaluate("[...document.querySelectorAll('#bs-g [data-m]')].map(e => e.value)"); check(modes[0] == "call" and modes[1] == "d3" and modes[2:5] == ["full"] * 3, "filled in from the position: MD on call, PM 3 days, site full time", modes)
    await pg.select_option("#bs-m", "11"); await pg.select_option("#bs-n", "10"); heads = await pg.evaluate("[...document.querySelectorAll('#bs-g .h')].slice(2, 5).map(e => e.innerText.replace(/\\s+/g, ' '))"); y = await pg.input_value("#bs-y")
    check(heads == ["Nov " + y[2:], "Dec " + y[2:], "Jan " + str(int(y[2:]) + 1)], "months go over the new year", heads)
    c = pg.locator("#bs-g [data-r='2'][data-c='9']"); await c.click(); check(await row(pg, 2) == "1111111110" and await pg.inner_text("[data-t='2']") == "9.0", "a click switches a month off; man-months follow", await row(pg, 2))
    i = await pg.evaluate("Number([...document.querySelectorAll('#bs-g [data-m]')].find(e => e.getAttribute('aria-label') === 'Sean Pisal').dataset.m)"); was = await row(pg, i); k = was.count("1")
    s, t = await pg.locator(f"#bs-g [data-r='{i}'][data-c='{k}']").bounding_box(), await pg.locator(f"#bs-g [data-r='{i}'][data-c='{k + 2}']").bounding_box()
    await pg.mouse.move(s["x"] + 9, s["y"] + 20); await pg.mouse.down(); await pg.mouse.move(t["x"] + 9, t["y"] + 20, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(100)
    check(await row(pg, i) == "1" * (k + 3) + "0" * (7 - k), "dragging along the row adds the months", (was, await row(pg, i)))
    await pg.select_option(f"#bs-g [data-m='{i}']", "d3"); check(await pg.inner_text(f"[data-t='{i}']") == f"{(k + 3) / 2:.1f}", "3 days a week = half a man-month for each month")
    await pg.focus("#bs-g [data-r='0'][data-c='0']"); await pg.keyboard.press("Space"); check((await row(pg, 0))[0] == "0", "the keyboard works too")
    await pg.mouse.click(4, 400); check(await pg.locator("#bs-g").count() == 1, "a tap outside does not lose the work")
    await pg.select_option("#bs-n", "14"); check(await row(pg, 3) == "1" * 14 and (await row(pg, 2)).endswith("00000"), "a longer project: who is there at the end stays")
    await pg.select_option("#bs-n", "10"); at = await pg.inner_text("[data-p='0']"); await shot(pg, "changed"); await btn(pg, "Save schedule").click(); await btn(pg, "Team schedule").wait_for(); await pg.wait_for_timeout(300)
    P = await plan(pg); check(P["on"] and P["n"] == 10 and P["start"] == y + "-11" and P["people"]["s18"]["m"] == "d3" and P["people"]["s06"]["on"] == "1111111110", "the schedule is saved on the chart", P)
    check(await pg.locator("#modal .bp-box").count() == 2 and "Team Composition and Schedule" in await pg.inner_text("#bid-page"), "the chart shows two pages"); await pg.locator("#modal .bp-box").nth(1).scroll_into_view_if_needed(); await shot(pg, "two")
    for lang, name in (("EN", "PDF English"), ("KH", "PDF ខ្មែរ")):
        data, txt = await pdf(pg, name); j = " ".join(txt)
        check(data.count(b"/Type /Page\n") == 2 and len(re.findall(rb"/MediaBox \[0 0 1190\.\d+ 841\.\d+\]", data)) == 2, f"PDF {lang}: two A3 landscape pages")
        check(txt.count("Green In Design Management System") == 2 and "BOC-" not in j and "012 555 106" in txt, f"PDF {lang}: foot, no number, phone numbers")
        if lang == "KH": check(not re.search(r"[A-Za-z]{4}", re.sub(r"Structure · .*?ELV|Green In Design Management System|School Building Tender|MACH SOPHANITH|Mach Sophanith", "", j)), "PDF KH: every word is Khmer", [t for t in txt if re.search(r"[A-Za-z]{4}", t)])
        if SHOTS: open(f"{SHOTS}/{lang}.pdf", "wb").write(data)
    await btn(pg, "Edit").click(); await pg.evaluate("() => { document.querySelectorAll('#bidf details').forEach(d => d.open = true); document.querySelector('#bidf [name=mem][value=s12]').click(); }"); await btn(pg, "Save org chart").click(); await btn(pg, "Team schedule").wait_for()
    await btn(pg, "Team schedule").click(); await pg.wait_for_selector("#bs-g .c"); check(await pg.locator("#bs-g [data-m]").count() == 11 and at != await pg.inner_text("[data-p='0']"), "a person added later gets a line by position; changing the chart does not ask again")
    await btn(pg, "Cancel").click(); await btn(pg, "Copy for another bid").click(); await pg.fill('#bidf [name="name"]', "Second"); await btn(pg, "Save org chart").click(); await btn(pg, "Team schedule").wait_for(); r = await pg.evaluate(DB + ".bid_charts"); check(len(r) == 2 and all((x.get("plan") or {}).get("on") for x in r), "a copy keeps the schedule")
    await btn(pg, "Team schedule").click(); await btn(pg, "Take the schedule off").click(); await btn(pg, "Add team schedule").wait_for(); check(await pg.locator("#modal .bp-box").count() == 1, "taking it off leaves the org chart")
    r = await pg.evaluate(DB + ".bid_charts"); check(any(x["plan"]["on"] is False and x["plan"]["people"]["s18"]["m"] == "d3" for x in r), "the months are kept for later")
    after = await pg.evaluate("(() => { const d = %s; return [d.notifications.length, d.project_members.length, d.events.length]; })()" % DB); check(after == before, "no alert, no project team, no calendar line", (before, after)); check(not errs, "no page error", errs); await ctx.close()


async def big(b):  # everybody in the office on one chart, the longest project
    ctx = await new_context(b, accept_downloads=True); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.set_default_timeout(8000)
    await login(pg, "s31", "bid"); await seed(pg, ["s%02d" % i for i in range(4, 46) if i not in (25, 37, 43)]); await btn(pg, "Add team schedule").click(); await pg.select_option("#bs-n", "24"); await btn(pg, "Save schedule").click(); await btn(pg, "Team schedule").wait_for(); await pg.wait_for_timeout(300)
    check(await pg.locator("#modal .bp-s").count() == 2, "41 people: the list goes on to a second page")
    low = await pg.evaluate("[...document.querySelectorAll('#modal .bp-s')].map(s => { const f = [...s.querySelectorAll('rect')].filter(r => +r.getAttribute('y') < 915).map(r => +r.getAttribute('y') + +r.getAttribute('height')); return Math.max(...f); })"); check(max(low) <= 912, "nothing runs into the foot", low)
    over = await pg.evaluate("[...document.querySelectorAll('#modal .bp-s text')].filter(t => { const b = t.getBBox(); return b.x < 38 || b.x + b.width > 1362; }).length"); check(over == 0, "nothing runs off the page", over)
    if SHOTS: await pg.evaluate(HOOK); open(f"{SHOTS}/BIG.pdf", "wb").write((await pdf(pg, "PDF ខ្មែរ"))[0])
    check(not errs, "big chart: no page error", errs); await ctx.close()


async def phone(b):
    ctx = await new_context(b, phone=True, has_touch=True, is_mobile=True); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.set_default_timeout(8000)
    await login(pg, "s30", "bid"); await seed(pg, TEAM, {"theme": "dark", "lang": "km"}); await pg.locator("#modal .btn", has_text="បន្ថែមកាលវិភាគក្រុម").tap(); await pg.wait_for_selector("#bs-g .c"); await pg.wait_for_timeout(500); await shot(pg, "ph")
    eng = await pg.evaluate("[...document.querySelectorAll('#modal *')].filter(e => !e.closest('.notr') && e.children.length === 0 && /[A-Za-z]{3}/.test(e.textContent.replace(/BOC-|GID|Mach Sophanith/g, ""))).map(e => e.textContent)")
    check(not eng, "phone Khmer: every word is translated", eng)
    await pg.locator("#bs-g [data-r='2'][data-c='1']").tap(); await pg.wait_for_timeout(100); check((await row(pg, 2))[:3] == "101", "phone: a tap switches one month", await row(pg, 2))
    check(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth && document.querySelector('.bs-scr').scrollWidth > innerWidth"), "phone: only the table scrolls sideways")
    await pg.evaluate("document.querySelector('.bs-scr').scrollLeft = 400"); await shot(pg, "ph2"); x = await pg.locator("#bs-g .bsw").nth(3).bounding_box(); check(0 <= x["x"] < 40, "phone: the names stay in sight", x)
    check(not errs, "phone: no page error", errs); await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); await asyncio.gather(flow(b), big(b), phone(b)); await b.close()
    print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)

asyncio.run(main())
