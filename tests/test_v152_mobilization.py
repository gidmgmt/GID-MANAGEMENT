"""v152: site mobilization plan: open a PDF or picture, set its real size, mark the site, let GID arrange it, the A3 paper (screen and PDF), PM check,
paper out and back, set up on site with photos, new revision, who may do what, Khmer, phone (demo data, local mode).
Run from the repo root:  python3 tests/test_v152_mobilization.py   (exit code 1 if anything fails; GID_SHOTS=folder keeps pictures and PDFs)"""
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, img_bytes, LIBS

fails, SHOTS = [], os.environ.get("GID_SHOTS")
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
PIC = [{"name": "p.jpg", "mimeType": "image/jpeg", "buffer": img_bytes("img/staff/s03.jpg")}]
# a made-up layout, 1000 x 700: the site is 800 wide (80 m), the new building in the middle
LAY = """<html><body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700"><rect width="1000" height="700" fill="#fff"/><path d="M100 100H900V600H100Z M350 180H650V380H350Z" fill="none" stroke="#333" stroke-width="3"/><text x="430" y="290" font-size="26">PARKING BLOCK</text></svg></body></html>"""


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {info}"), flush=True)
    if not ok: fails.append(name)


async def shot(pg, n):
    if SHOTS: await pg.screenshot(path=f"{SHOTS}/{n}.png")


async def rec(pg, no): return await pg.evaluate("(n) => %s.mob_plans.find((f) => f.plan_no === n)" % DB, no)
async def notes(pg, rid, title):
    await pg.wait_for_timeout(900)
    return await pg.evaluate("([r, t]) => %s.notifications.filter((n) => n.record_id === r && n.title.includes(t)).map((n) => n.to_id + ':' + n.kind).sort()" % DB, [rid, title])
async def b(pg, text): await pg.locator("#modal .btn", has_text=text).first.click(); await pg.wait_for_timeout(350)
async def ma(pg, a): await pg.locator(f'#mob-root [data-ma="{a}"]').first.click(); await pg.wait_for_timeout(120)
async def go(pg, n): await pg.locator(f'#mob-steps [data-mgo="{n}"]').click(); await pg.wait_for_timeout(200)


async def tap(pg, x, y):  # x, y on the 1000 x 700 layout
    p = await pg.evaluate("([x, y]) => { const B = GID_TEST_MOB.B, m = document.querySelector('#mob-cam').getScreenCTM(); return [m.a * x / 1000 * B.w + m.e, m.d * y / 700 * B.h + m.f]; }", [x, y])
    await pg.mouse.click(*p); await pg.wait_for_timeout(60)


async def draw(pg, tool, pts, done=True):
    await pg.locator(f'#mob-panel [data-mt="{tool}"]').click(); await pg.wait_for_timeout(150)
    for q in pts: await tap(pg, *q)
    if done: await ma(pg, "tok")


async def start(pg, title, f):
    await pg.click(".main .btn.primary:has-text('New plan')"); await pg.wait_for_selector("#mform"); await pg.select_option("#mform [name=project_id]", "p1"); await pg.fill("#mform [name=title]", title)
    await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#mob-fi", state="attached"); await pg.set_input_files("#mob-fi", f)
    await pg.wait_for_function("window.GID_TEST_MOB && GID_TEST_MOB.B", timeout=15000); await pg.wait_for_timeout(300)


async def mark(pg):
    await ma(pg, "meas"); await tap(pg, 100, 100); await tap(pg, 900, 100); await pg.fill("#mob-mlen", "80"); await ma(pg, "mok")
    w = await pg.evaluate("GID_TEST_MOB.B.w"); check(abs(w - 100) < .8, "the real size comes from one measured line", w)
    await go(pg, 1); await draw(pg, "edge", [(100, 100), (900, 100), (900, 600), (100, 600)]); await draw(pg, "blds", [(350, 180), (650, 180), (650, 380), (350, 380)]); await draw(pg, "gates", [(500, 600)], False)


async def km_left(pg, sel):  # English words left on the Khmer screen
    return await pg.evaluate("""(sel) => { const out = new Set(), w = document.createTreeWalker(document.querySelector(sel), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const p = n.parentElement; if (!p || p.closest('.notr, svg, script, style, textarea, .skm') || !p.offsetParent) continue;
      const t = n.nodeValue.trim(); if (/[A-Za-z]{3,}/.test(t.replace(/\\b(GID|PDF|JPG|PNG|AutoCAD|MOB-\\S+|DEMO-\\d+|rev \\d+|PM|Level 3 works|Phase 1|parking)\\b/g, ''))) out.add(t); } return [...out]; }""", sel)


async def desktop(br):
    ctx = await new_context(br, accept_downloads=True); await ctx.add_init_script("window.GID_TEST_MOB_WAIT = 200"); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    lay = await ctx.new_page(); await lay.set_content(LAY); png = await lay.screenshot(clip={"x": 0, "y": 0, "width": 1000, "height": 700}); await lay.close()
    await login(pg, "s12", "mob"); await start(pg, "Phase 1 parking", {"name": "layout.png", "mimeType": "image/png", "buffer": png})
    check(await rec(pg, "MOB-101-002") is None and await pg.locator('#mob-panel [data-mgo="1"]').is_disabled(), "nothing is saved and no next step before the real size is set")
    await mark(pg); await pg.wait_for_timeout(500); r = await rec(pg, "MOB-101-002")
    check(r and r["status"] == "Draft" and r["raised_by"] == "s12" and len(r["plan"]["edge"]) == 4 and r["base"]["ref"].startswith("data:image/jpeg"), "saved by itself as a draft with its own number", r and r["status"])
    check(not await notes(pg, r["id"], "MOB"), "a draft alerts nobody")
    await go(pg, 2); await pg.fill("#mob-wk", "60"); await pg.keyboard.press("Tab"); await pg.wait_for_timeout(150); await pg.locator('[data-mq="crane:1"]').click(); await shot(pg, "d-facilities"); await ma(pg, "goarr"); await pg.wait_for_timeout(600)
    for way in (0, 1, 2):
        await pg.locator(f'[data-mway="{way}"]').click(); await pg.wait_for_timeout(300)
        c = await pg.evaluate("GID_MOB.check(GID_TEST_MOB.S)"); n = await pg.evaluate("GID_TEST_MOB.S.items.length"); check(n >= 22 and not [x for x in c if x["l"] == "bad"], f"arrangement {way + 1}: everything is on the site, nothing overlaps", c)
    await shot(pg, "d-arrange")
    # drag one onto the building: it is flagged; undo brings it back
    q = await pg.evaluate("(() => { const i = GID_TEST_MOB.S.items.find((x) => x.k === 'office'), r = document.querySelector(`#mob-top [data-id=\"${i.id}\"]`).getBoundingClientRect(), B = GID_TEST_MOB.B, m = document.querySelector('#mob-cam').getScreenCTM(); return [i.id, r.x + r.width / 2, r.y + r.height / 2, m.a * 50 + m.e, m.d * 28 + m.f]; })()")
    await pg.mouse.move(q[1], q[2]); await pg.mouse.down(); await pg.mouse.move(q[3] - 20, q[4], steps=5); await pg.mouse.move(q[3], q[4]); await pg.mouse.up(); await pg.wait_for_timeout(200)
    check(await pg.locator(".mob-ck .bad", has_text="on the new building").count() > 0, "dragged onto the building: GID says so"); await ma(pg, "undo"); check(await pg.locator(".mob-ck .bad").count() == 0, "undo puts it back")
    # name, size, turn, keep, remove
    await pg.locator(".mob-li", has_text="Site office").first.click(); await pg.fill("#mob-in", '<img src=x onerror="window.HACK=1">'); await pg.keyboard.press("Tab"); await pg.wait_for_timeout(100); await ma(pg, "turn"); await ma(pg, "off")
    check(await pg.evaluate("!window.HACK && GID_TEST_MOB.S.items.some((i) => i.k === 'office' && i.pin && i.name)"), "a typed name is only text; a changed item is kept in place")
    await pg.locator(".mob-li", has_text="<img").first.click(); await pg.fill("#mob-in", "GID office"); await pg.keyboard.press("Tab"); await ma(pg, "off"); await ma(pg, "undo"); await ma(pg, "redo")
    n0 = await pg.evaluate("GID_TEST_MOB.S.items.length"); await pg.locator(".mob-li", has_text="Fire point").first.click(); await pg.locator("#mob-cv").focus(); await pg.keyboard.press("Delete"); await pg.wait_for_timeout(150); check(await pg.evaluate("GID_TEST_MOB.S.items.length") == n0 - 1, "the Delete key removes the chosen item")
    await go(pg, 4); await pg.wait_for_selector("#mob-paper svg"); t = await pg.inner_text("#mob-paper"); check("Site mobilization plan" in t and "Riverside Office" in t and "MOB-101-002" in t and re.search(r"1:\d+, A3", t) and "Green In Design Management System" in t, "the A3 paper is shown before it is sent", t[:200])
    check(await pg.evaluate("(() => { const s = document.querySelector('#mob-paper svg'); return [...s.querySelectorAll('text')].every((t) => { const r = t.getBBox(); return true; }) && s.viewBox.baseVal.width === 420; })()") and "generated" not in t.lower(), "A3 size, no generated date in the foot")
    await shot(pg, "d-paper"); await pg.locator('[data-ml="km"]').click(); await pg.wait_for_timeout(300); check("ផែនការរៀបចំការដ្ឋាន" in await pg.inner_text("#mob-paper"), "the paper is also in Khmer"); await shot(pg, "d-paper-km"); await pg.locator('[data-ml="en"]').click()
    await pg.locator('[data-ma="pdf"]').click(); await pg.wait_for_selector("#modal iframe.pdf, #modal .btn:has-text('Download PDF')", timeout=30000)
    async with pg.expect_download() as d: await pg.locator("#modal .btn", has_text="Download PDF").click()
    f = SHOTS + "/plan.pdf" if SHOTS else "/tmp/gid-v152.pdf"; await (await d.value).save_as(f); raw = open(f, "rb").read(); mb = re.search(rb"/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)", raw); check(mb and abs(float(mb[1]) - 1190.55) < 1 and abs(float(mb[2]) - 841.89) < 1 and len(raw) > 100000, "the PDF is one real A3 page", (mb and mb.groups(), len(raw)))
    await pg.locator("#modal .btn", has_text="Close").last.click(); await pg.wait_for_selector("#mob-paper svg"); await b(pg, "It is correct, send to the PM"); await pg.wait_for_selector("#modal .mp-paper svg", timeout=8000)
    r = await rec(pg, "MOB-101-002"); check(r["status"] == "PM to check" and any(i.get("name") == "GID office" for i in r["plan"]["items"]), "sent to the PM with the last change in it", r["status"]); check("s03:action" in await notes(pg, r["id"], "Please check the site mobilization plan"), "the PM gets an alert")
    check(await pg.locator("#modal .btn", has_text="Checked").count() == 0 and await pg.locator("#modal .btn", has_text="Change").count() == 0, "the maker cannot check it")
    # another PM does not see it, Finance has no menu
    await login(pg, "s04", "mob"); check(await pg.locator("table.list tbody tr", has_text="MOB-101-002").count() == 0, "a PM of another project does not see it")
    await login(pg, "s34", "mob"); check(await pg.locator(".main .btn", has_text="New plan").count() == 0 and await pg.locator(".rail a[href='#mob']").count() == 0, "Finance has no site plans")
    await login(pg, "s31", "mob"); check(await pg.locator("h1", has_text="Site mobilization plan").count() == 1 and await pg.locator(".main table.list tbody tr", has_text="MOB-101-001").count() == 1, "QS sees the plans")
    # PM: My work, checks, paper out
    await login(pg, "s03", "home"); check(await pg.locator(".main", has_text="Check site plan").count() > 0, "My work of the PM shows it"); await login(pg, "s03", "mob"); await pg.locator("table.list tbody tr", has_text="MOB-101-002").click(); await pg.wait_for_selector("#modal .mp-paper svg"); await b(pg, "Checked, make the paper"); await pg.wait_for_timeout(600)
    r = await rec(pg, "MOB-101-002"); check(r["status"] == "Ready to hand over" and r["checked_by"] == "s03", "the PM checks it")
    await login(pg, "s12", "mob"); await pg.locator("table.list tbody tr", has_text="MOB-101-002").click(); await pg.wait_for_selector("#modal .mp-paper svg"); check("Kum Sophea" in await pg.inner_text("#modal .mp-paper"), "the PM's name is on the paper")
    await b(pg, "Hand over the paper"); await pg.fill("#mform [name=name]", "Mr. Dara"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#modal .mp-paper svg"); check((await rec(pg, "MOB-101-002"))["status"] == "Ready to hand over", "nothing is saved before the paper was read"); await b(pg, "It is correct, paper handed over"); await pg.wait_for_timeout(700)
    r = await rec(pg, "MOB-101-002"); check(r["status"] == "Paper outside" and r["rounds"][0]["snap"]["plan"] == r["plan"] and r["due_date"], "the paper is outside, with a copy of the plan")
    # comes back to correct; the scan is required
    await b(pg, "The paper is back"); await pg.select_option("#mform [name=res]", "C"); await pg.fill("#mform [name=answer]", "Move the toilets away from the entrance"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(300); check(await pg.locator("#modal .mp-paper").count() == 0, "refused without the signed paper")
    await pg.set_input_files(".evidence input[multiple]", files=PIC); await pg.wait_for_timeout(500); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#modal .mp-paper svg"); await b(pg, "It is the same, save the answer"); await pg.wait_for_timeout(700)
    r = await rec(pg, "MOB-101-002"); check(r["status"] == "To correct" and r["rev"] == 1 and r["rounds"][0]["files"], "back with changes: revision 1 starts")
    await b(pg, "Correct it"); await pg.wait_for_selector("#mob-steps"); await pg.wait_for_function("GID_TEST_MOB.S.items.length > 5"); await pg.locator(".mob-li", has_text="Toilets").first.click(); await pg.fill("#mob-iw", "7.2"); await pg.keyboard.press("Tab"); await pg.wait_for_timeout(100); await pg.locator("#modal .x").click(); await pg.wait_for_timeout(600)
    r = await rec(pg, "MOB-101-002"); check(any(i["k"] == "toilet" and i["w"] == 7.2 for i in r["plan"]["items"]) and not any(i["k"] == "toilet" and i["w"] == 7.2 for i in r["rounds"][0]["snap"]["plan"]["items"]), "closing the window at once still saves; the old paper keeps its own drawing")
    # the MD does the rest: approved
    await login(pg, "s01", "mob"); await pg.locator("table.list tbody tr", has_text="MOB-101-002").click(); await b(pg, "Correct it"); await pg.wait_for_selector("#mob-steps"); await go(pg, 4); await b(pg, "It is correct, make the paper"); await pg.wait_for_selector("#modal .mp-view svg")
    await b(pg, "Hand over the paper"); await pg.fill("#mform [name=name]", "Mr. Dara"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#modal .mp-paper svg"); await b(pg, "It is correct, paper handed over"); await pg.wait_for_timeout(500); await b(pg, "The paper is back"); await pg.select_option("#mform [name=res]", "A"); await pg.set_input_files(".evidence input[multiple]", files=PIC); await pg.wait_for_timeout(500); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#modal .mp-paper svg"); await b(pg, "It is the same, save the answer"); await pg.wait_for_selector("#modal .mp-it")
    r = await rec(pg, "MOB-101-002"); check(r["status"] == "Approved" and len(r["rounds"]) == 2 and r["rounds"][1]["rev"] == 1, "signed by the client: approved"); check("s12:approved" in await notes(pg, r["id"], "Approved by the client"), "the site gets the news")
    # set up on site with a photo
    await login(pg, "s12", "mob"); await pg.locator("table.list tbody tr", has_text="MOB-101-002").click(); await pg.wait_for_selector("#modal .mp-it"); await pg.locator(".mp-it", has_text="Guard house").click(); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(250); check(await pg.locator("#mform").count() == 1, "no tick without a photo")
    await pg.set_input_files(".evidence input[multiple]", files=PIC); await pg.wait_for_timeout(500); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#modal .mp-it.on"); check(await pg.locator(".mp-it.on").count() == 1 and len((await rec(pg, "MOB-101-002"))["setup"]) == 1, "the guard house is set up, 1 ticked"); await shot(pg, "d-setup")
    # new revision: the site keeps the approved plan
    await b(pg, "New revision"); await pg.fill("#mform [name=note]", "Crane moves"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(700); r = await rec(pg, "MOB-101-002"); check(r["status"] == "Draft" and r["rev"] == 2 and await pg.locator(".mp-it.on").count() == 1, "a new revision starts; the approved plan and its ticks stay for the site", r["status"])
    # project page, search, Khmer
    await login(pg, "s03", "projects/p1"); check(await pg.locator(".ptabs button", has_text="Site mobilization").count() == 1, "the project page has the tab"); await pg.locator(".ptabs button", has_text="Site mobilization").click(); await pg.wait_for_timeout(200); check(await pg.locator(".embed table.list tbody tr").count() == 2, "with only the plans of this project")
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.goto("http://localhost/index.html#mob"); await pg.reload(); await pg.wait_for_selector("table.list tbody tr"); left = await km_left(pg, ".main"); await pg.locator("table.list tbody tr", has_text="MOB-101-001").click(); await pg.wait_for_selector("#modal .mp-paper svg"); left += await km_left(pg, "#modal"); await b(pg, "ប្តូរ"); await pg.wait_for_selector("#mob-steps")
    for n in range(5): await go(pg, n); left += await km_left(pg, "#modal"); await shot(pg, f"d-km-{n}")
    check(not left, "nothing in English on the Khmer screens", sorted(set(left))); check(not errs, "no page errors", errs); await ctx.close()


async def phone(br):
    ctx = await new_context(br, phone=True, has_touch=True, is_mobile=True); await ctx.add_init_script("window.GID_TEST_MOB_WAIT = 200"); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    lay = await br.new_page(); await lay.set_content(LAY + LAY); pdf = await lay.pdf(width="1000px", height="700px", print_background=True); await lay.close()
    await login(pg, "s12", "mob"); await pg.click(".main .btn.primary:has-text('New plan')"); await pg.wait_for_selector("#mform"); await pg.select_option("#mform [name=project_id]", "p1"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#mob-fi", state="attached")
    if not os.path.exists(os.path.join(LIBS, "pdfjs-dist")): print("SKIP the PDF part: pdfjs-dist is not in tests/.libs"); await ctx.close(); return
    await pg.set_input_files("#mob-fi", {"name": "layout.pdf", "mimeType": "application/pdf", "buffer": pdf}); await pg.wait_for_selector("#mob-pg button:nth-child(2)", timeout=20000); await shot(pg, "p-pages"); await pg.locator("#mob-pg button").nth(0).click(); await pg.wait_for_function("GID_TEST_MOB.B", timeout=15000); await pg.wait_for_timeout(400)
    check(await pg.locator("#mob-ps").count() == 1, "a PDF can also use its own scale"); await mark(pg); await shot(pg, "p-mark"); await go(pg, 2); await ma(pg, "goarr"); await pg.wait_for_timeout(700); await shot(pg, "p-arrange")
    c = await pg.evaluate("GID_MOB.check(GID_TEST_MOB.S)"); check(not [x for x in c if x["l"] == "bad"], "arranged without a problem", c)
    for n in range(5):
        await go(pg, n); await pg.wait_for_timeout(150); w = await pg.evaluate("(() => { const r = document.querySelector('.mob-modal'), p = document.querySelector('#mob-panel'); return [document.documentElement.scrollWidth - innerWidth, p.scrollWidth - p.clientWidth, r.getBoundingClientRect().bottom - innerHeight]; })()"); check(all(x <= 1 for x in w), f"step {n + 1} fits the phone", w)
    await shot(pg, "p-paper"); await pg.evaluate("history.back()"); await pg.wait_for_timeout(700); r = await rec(pg, "MOB-101-002"); check(r and len(r["plan"]["items"]) > 15 and await pg.locator("#modal").count() == 0, "the phone Back button closes it and everything is kept")
    check(not errs, "no page errors on the phone", errs); await ctx.close()


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/opt/pw-browsers/chromium" if os.path.exists("/opt/pw-browsers/chromium") else None)
        for r in await asyncio.gather(desktop(br), phone(br), return_exceptions=True):
            if isinstance(r, Exception): check(False, "the test ran to its end", repr(r)[:900])
        await br.close()
    print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)
asyncio.run(main())
