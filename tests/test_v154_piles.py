"""v154: piles in the site mobilization plan: foundation, piles by GID and by hand, two stages with the same office, the machine, the checks, two A3 pages, set up on site
by stage, the old plans unchanged, Khmer, phone (demo data, local mode).
Run from the repo root:  python3 tests/test_v154_piles.py   (exit code 1 if anything fails; GID_SHOTS=folder keeps pictures)"""
import asyncio, os, re, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, img_bytes

fails, SHOTS = [], os.environ.get("GID_SHOTS")
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
PIC = [{"name": "p.jpg", "mimeType": "image/jpeg", "buffer": img_bytes("img/staff/s03.jpg")}]
LAY = """<html><body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700"><rect width="1000" height="700" fill="#fff"/><path d="M100 100H900V600H100Z M350 180H650V380H350Z" fill="none" stroke="#333" stroke-width="3"/></svg></body></html>"""
KM = """(sel) => { const out = new Set(), w = document.createTreeWalker(document.querySelector(sel), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const p = n.parentElement; if (!p || p.closest('.notr, svg, script, style, textarea, .skm') || (!p.offsetParent && p.tagName !== 'OPTION')) continue;
  const t = n.nodeValue.trim(); if (/[A-Za-z]{3,}/.test(t.replace(/\\b(GID|PDF|JPG|PNG|AutoCAD|MOB-\\S+|rev \\d+|PM|DEMO-\\d+|Mr|Dara|Client|Dec|Jan)\\b/g, ''))) out.add(t); } return [...out]; }"""


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {info}"), flush=True)
    if not ok: fails.append(name)


async def shot(pg, n):
    if SHOTS: await pg.screenshot(path=f"{SHOTS}/{n}.png")
async def rec(pg, no): return await pg.evaluate("(n) => %s.mob_plans.find((f) => f.plan_no === n)" % DB, no)
async def ma(pg, a): await pg.locator(f'#mob-root [data-ma="{a}"]').first.click(); await pg.wait_for_timeout(120)
async def go(pg, n): await pg.locator(f'#mob-steps [data-mgo="{n}"]').click(); await pg.wait_for_timeout(200)
async def b(pg, text): await pg.locator("#modal .btn", has_text=text).first.click(); await pg.wait_for_timeout(350)
async def S(pg, js): return await pg.evaluate("(() => { const S = GID_TEST_MOB.S, M = GID_MOB; return " + js + "; })()")
async def stage(pg, k): await pg.locator(f'#mob-panel [data-mst="{k}"]').first.click(); await pg.wait_for_timeout(150)


async def tap(pg, x, y):
    p = await pg.evaluate("([x, y]) => { const B = GID_TEST_MOB.B, m = document.querySelector('#mob-cam').getScreenCTM(); return [m.a * x / 1000 * B.w + m.e, m.d * y / 700 * B.h + m.f]; }", [x, y])
    await pg.mouse.click(*p); await pg.wait_for_timeout(60)


async def new_plan(pg, png):
    await pg.click(".main .btn.primary:has-text('New plan')"); await pg.wait_for_selector("#mform"); await pg.select_option("#mform [name=project_id]", "p1"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#mob-fi", state="attached")
    await pg.set_input_files("#mob-fi", {"name": "l.png", "mimeType": "image/png", "buffer": png}); await pg.wait_for_function("window.GID_TEST_MOB && GID_TEST_MOB.B", timeout=15000); await pg.wait_for_timeout(300)
    await ma(pg, "meas"); await tap(pg, 100, 100); await tap(pg, 900, 100); await pg.fill("#mob-mlen", "80"); await ma(pg, "mok"); await go(pg, 1)
    for t, q in (("edge", [(100, 100), (900, 100), (900, 600), (100, 600)]), ("blds", [(350, 180), (650, 180), (650, 380), (350, 380)]), ("gates", [(200, 600)])):
        await pg.locator(f'#mob-panel [data-mt="{t}"]').click(); await pg.wait_for_timeout(150)
        for c in q: await tap(pg, *c)
        if t != "gates": await ma(pg, "tok")
    await go(pg, 2)


async def ctx_of(br, png_only=False, **k):
    ctx = await new_context(br, **k); await ctx.add_init_script("window.GID_TEST_MOB_WAIT = 200"); lay = await br.new_page(); await lay.set_content(LAY); png = await lay.screenshot(clip={"x": 0, "y": 0, "width": 1000, "height": 700}); await lay.close()
    pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); return ctx, pg, errs, png


async def types(br):
    ctx, pg, errs, png = await ctx_of(br); await login(pg, "s12", "mob"); await new_plan(pg, png)
    check(await pg.locator("#mob-panel h3", has_text="Piling works").count() == 0, "no piling list before piles are chosen"); await ma(pg, "goarr"); await pg.wait_for_timeout(500)
    one = await S(pg, "({n: S.items.length, st: S.items.filter((i) => i.st).length, seg: document.querySelectorAll('[data-mst]').length, sheets: M.sheets(S, GID_TEST_MOB.B).length})"); check(one["st"] == 0 and one["seg"] == 0 and one["sheets"] == 1, "without a foundation it is one stage, as before", one)
    need = {"bored": {"pcrane", "cage", "fluid", "spoil", "conc"}, "spun": {"pyard", "trailer", "weld"}, "driven": {"pcrane", "pyard", "trailer", "weld"}}
    for t, ks in need.items():
        await go(pg, 2); await pg.select_option("#mob-ft", t); await pg.wait_for_timeout(150); n = await S(pg, "S.piles.length"); check(n > 20 and await S(pg, "S.piles.every((p) => M.G.inside(p, S.blds[0]))"), f"{t}: the building is filled with piles", n); await shot(pg, f"d-{t}-list")
        await ma(pg, "goarr"); await pg.wait_for_timeout(500); await shot(pg, f"d-{t}")
        r = await S(pg, "({p: [...new Set(S.items.filter((i) => i.st === 'p').map((i) => i.k))], b: [...new Set(S.items.filter((i) => i.st === 'b').map((i) => i.k))], both: S.items.filter((i) => !i.st).map((i) => i.k), bad: M.check(S).filter((c) => c.l === 'bad').map((c) => c.t), ids: new Set(S.items.map((i) => i.id)).size === S.items.length, pins: S.items.filter((i) => i.pin).length, clear: S.items.filter((i) => i.st === 'p').every((i) => !M.G.hit(M.G.rect(i, 3.9), S.blds[0]))})")
        check(set(r["p"]) == ks and {"rebar", "form", "sand", "unload"} <= set(r["b"]) and {"office", "toilet"} <= set(r["both"]) and r["ids"] and not r["pins"], f"{t}: the right facilities in the right stage, office and toilets once", r)
        check(not r["bad"] and r["clear"], f"{t}: everything fits in both stages, 4 m free around the building for the machine", r["bad"])
    await go(pg, 2); await pg.select_option("#mob-ft", "none"); await pg.wait_for_timeout(150); r = await S(pg, "[S.piles.length, S.items.filter((i) => i.st || M.FAC[i.k].g === 'pile').length, S.found.type, M.stagesOf(S).length]"); check(r == [0, 0, "none", 1], "No piles: back to one stage, nothing of the piling is left", r)
    await ma(pg, "undo"); check(await S(pg, "S.found.type === 'driven' && S.piles.length > 20 && S.items.some((i) => i.st === 'p')"), "undo brings the piles back"); check(not errs, "no page errors (types)", errs); await ctx.close()


async def bored(br):
    ctx, pg, errs, png = await ctx_of(br, accept_downloads=True); await login(pg, "s12", "mob"); await new_plan(pg, png); await pg.select_option("#mob-ft", "bored"); await pg.wait_for_timeout(100)
    # numbers follow, and piles by hand
    await pg.fill("#mob-f-sp", "6"); await pg.keyboard.press("Tab"); await pg.wait_for_timeout(100); a = await S(pg, "S.piles.length"); await pg.fill("#mob-f-sp", "4"); await pg.keyboard.press("Tab"); await pg.wait_for_timeout(100); c = await S(pg, "S.piles.length"); check(c > a > 5, "a smaller spacing gives more piles", (a, c))
    await pg.fill("#mob-f-d", "99"); await pg.keyboard.press("Tab"); await pg.wait_for_timeout(100); check(await S(pg, "S.found.d") == 4, "a size that is not possible is held back"); await pg.fill("#mob-f-d", "1"); await pg.keyboard.press("Tab"); await pg.fill("#mob-f-sp", "5"); await pg.keyboard.press("Tab"); await pg.wait_for_timeout(100)
    n = await S(pg, "S.piles.length"); await pg.locator('#mob-panel [data-mt="piles"]').click(); await pg.wait_for_timeout(200); q = await S(pg, "[S.piles[0][0] / GID_TEST_MOB.B.w * 1000, S.piles[0][1] / GID_TEST_MOB.B.h * 700]"); await tap(pg, *q); await pg.wait_for_timeout(100); check(await S(pg, "S.piles.length") == n - 1, "tapping a pile takes it away"); await tap(pg, *q); check(await S(pg, "S.piles.length") == n and await S(pg, "S.found.auto") == 0, "tapping again puts one there"); await shot(pg, "d-tap"); await ma(pg, "tx")
    await pg.fill("#mob-wk", "60"); await pg.keyboard.press("Tab"); await pg.wait_for_timeout(100); check(await S(pg, "S.want.cage.n === 1 && S.want.office.n === 1"), "changing the workers keeps the piling list"); await ma(pg, "goarr"); await pg.wait_for_timeout(600)
    # the machine
    await pg.evaluate("(() => { const e = document.querySelector('#mob-at'); e.value = 8; e.dispatchEvent(new Event('input', { bubbles: true })); })()"); await pg.wait_for_timeout(100); check(await pg.locator('#mob-top .it[data-id="rig"]').count() == 1 and "9 /" in await pg.inner_text("#mob-atx"), "the machine stands at the chosen pile"); await shot(pg, "d-machine")
    c = await S(pg, "(() => { const c = M.pileCalc(M.part(S, 'p')), d = S.found.day, ok = c.list.every((q, n) => c.near.has(n) || c.list.slice(Math.max(0, n - d), n).every((o) => M.G.dist(o, q) >= 8)); return { ok, all: c.list.length === S.piles.length && new Set(c.list.map(String)).size === S.piles.length, no: c.no.length, near: c.near.size }; })()"); check(c["ok"] and c["all"] and c["no"] == 0, "every pile once, new holes 8 m from fresh piles or told so", c)
    await ma(pg, "play"); await pg.wait_for_timeout(1100); at = await pg.evaluate("+document.querySelector('#mob-at').value"); await ma(pg, "play"); check(at >= 9, "Move the machine goes on by itself", at)
    # a facility in the way: red, cage yard dragged onto the piles
    q = await pg.evaluate("(() => { const i = GID_TEST_MOB.S.items.find((x) => x.k === 'cage'), r = document.querySelector(`#mob-top [data-id=\"${i.id}\"]`).getBoundingClientRect(), m = document.querySelector('#mob-cam').getScreenCTM(); return [r.x + r.width / 2, r.y + r.height / 2, m.a * GID_TEST_MOB.S.piles[8][0] + m.e, m.d * GID_TEST_MOB.S.piles[8][1] + m.f]; })()")
    await pg.mouse.move(q[0], q[1]); await pg.mouse.down(); await pg.mouse.move(q[2] - 20, q[3], steps=5); await pg.mouse.move(q[2], q[3]); await pg.mouse.up(); await pg.wait_for_timeout(300)
    check(await pg.locator(".mob-ck .bad", has_text="The machine cannot stand at").count() == 1, "a facility on the piles: GID says where the machine cannot stand", await pg.locator(".mob-ck").inner_text()); await shot(pg, "d-blocked"); await ma(pg, "undo"); check(await pg.locator(".mob-ck .bad").count() == 0, "undo puts it back")
    # the office moves in both stages; one item only in one stage
    o = await S(pg, "(() => { const i = S.items.find((x) => x.k === 'office'); return i.id; })()"); await stage(pg, "b"); await shot(pg, "d-build"); check(await pg.locator(f'#mob-top [data-id="{o}"]').count() == 1 and await pg.locator('#mob-top [data-id="rig"], #mob-top .pl').count() == 0, "the building stage shows the same office, no machine and no piles")
    no = await S(pg, "[M.numbers(M.part(S, 'p')).office, M.numbers(M.part(S, 'b')).office]"); check(no[0] == no[1], "the office has the same number on both papers", no)
    check(await pg.locator(".mob-li", has_text="Closed store").count() == 2, "two stores for 60 workers"); await pg.locator(".mob-li", has_text="Closed store").first.click(); await pg.select_option("#mob-st", "b"); await pg.wait_for_timeout(150); await ma(pg, "off"); await stage(pg, "p"); check(await pg.locator(".mob-li", has_text="Closed store").count() == 1, "an item can be for one stage only")
    k = await S(pg, "S.items.filter((i) => i.k === 'store').length"); await pg.locator('[data-mway="1"]').click(); await pg.wait_for_timeout(300); check(await S(pg, "S.items.filter((i) => i.k === 'store' && i.st === 'b').length") == 1 and await S(pg, "S.items.filter((i) => i.k === 'store').length") == k, "arranging again keeps it there, and makes no second one")
    check(await pg.locator(".mob-ck .bad").count() == 0, "still no problem", await pg.locator(".mob-ck").inner_text())
    # paper: two pages, both in the PDF, both in Khmer
    await go(pg, 4); await pg.wait_for_selector("#mob-paper svg"); t = [await pg.locator("#mob-paper svg").nth(i).inner_html() for i in range(await pg.locator("#mob-paper svg").count())]
    check(len(t) == 2 and "Sheet 1 of 2" in t[0] and "Bored pile" in t[0] and "Drilling machine" in t[0] and "Steel cage yard" in t[0] and "Steel bar yard" not in t[0] and "Sheet 2 of 2" in t[1] and "Steel bar yard" in t[1] and "Steel cage yard" not in t[1], "two A3 papers, each with its own list"); await shot(pg, "d-paper")
    await pg.locator('[data-ml="km"]').click(); await pg.wait_for_timeout(300); check("សសរគ្រឹះខួង" in await pg.locator("#mob-paper").inner_html(), "the papers in Khmer"); await shot(pg, "d-paper-km"); await pg.locator('[data-ml="en"]').click()
    await pg.locator('[data-ma="pdf"]').click(); await pg.wait_for_selector("#modal .btn:has-text('Download PDF')", timeout=40000)
    async with pg.expect_download() as d: await pg.locator("#modal .btn", has_text="Download PDF").click()
    f = (SHOTS or "/tmp") + "/v154-plan.pdf"; await (await d.value).save_as(f); raw = open(f, "rb").read(); check(len(re.findall(rb"/Type\s*/Page\b", raw)) == 2, "the PDF has two A3 pages"); await pg.locator("#modal .btn", has_text="Close").last.click(); await pg.wait_for_selector("#mob-paper svg")
    # PM, paper out and back, set up by stage
    await b(pg, "It is correct, send to the PM"); await pg.wait_for_selector("#modal .mp-paper svg"); r = await rec(pg, "MOB-101-002"); check(r["status"] == "PM to check" and r["plan"]["found"]["type"] == "bored" and len(r["plan"]["piles"]) > 10 and not any(i["k"] == "rig" for i in r["plan"]["items"]), "saved with its piles, without the machine as a facility")
    await login(pg, "s03", "mob"); await pg.locator("table.list tbody tr", has_text="MOB-101-002").click(); await pg.wait_for_function("document.querySelectorAll('#modal .mp-paper svg').length === 2"); check(True, "the PM reads both papers"); await b(pg, "Checked, make the paper"); await pg.wait_for_timeout(500)
    await login(pg, "s12", "mob"); await pg.locator("table.list tbody tr", has_text="MOB-101-002").click(); await pg.wait_for_selector("#modal .mp-paper svg"); await b(pg, "Hand over the paper"); await pg.fill("#mform [name=name]", "Mr. Dara"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#modal .mp-paper svg"); await b(pg, "It is correct, paper handed over"); await pg.wait_for_timeout(500)
    r = await rec(pg, "MOB-101-002"); check(r["status"] == "Paper outside" and r["rounds"][0]["snap"]["plan"] == r["plan"], "handed over with a copy of both stages"); await pg.wait_for_selector("#modal .mob-seg"); check(await pg.locator(".mp-it", has_text="Steel cage yard").count() == 1 and await pg.locator(".mp-it", has_text="Steel bar yard").count() == 0, "set up on site: the piling stage first"); await shot(pg, "d-setup")
    await pg.locator('#modal .mob-seg [data-k="b"]').click(); await pg.wait_for_timeout(200); check(await pg.locator(".mp-it", has_text="Steel bar yard").count() == 1 and await pg.locator(".mp-it", has_text="Steel cage yard").count() == 0, "then the building stage"); await pg.locator(".mp-it", has_text="Steel bar yard").click(); await pg.set_input_files(".evidence input[multiple]", files=PIC); await pg.wait_for_timeout(500); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(900); await shot(pg, "d-tick"); await pg.wait_for_selector("#modal .mp-it.on", timeout=6000); check(len((await rec(pg, "MOB-101-002"))["setup"]) == 1, "a tick in the building stage is saved")
    # Khmer screens
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await login(pg, "s03", "mob"); await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector("table.list tbody tr"); await pg.locator("table.list tbody tr", has_text="MOB-101-002").click(); await pg.wait_for_selector("#modal .mob-seg"); await pg.wait_for_timeout(400); left = await pg.evaluate(KM, "#modal"); check(not left, "nothing in English on the Khmer plan", left)
    check(not errs, "no page errors (bored)", errs); await ctx.close()


async def km_phone(br):
    ctx, pg, errs, png = await ctx_of(br, phone=True, has_touch=True, is_mobile=True); await login(pg, "s12", "mob"); await new_plan(pg, png); left = []
    async def fits(n): w = await pg.evaluate("(() => { const p = document.querySelector('#mob-panel'); return [document.documentElement.scrollWidth - innerWidth, p.scrollWidth - p.clientWidth]; })()"); check(all(x <= 1 for x in w), f"{n} fits the phone", w)
    await pg.select_option("#mob-ft", "spun"); await pg.wait_for_timeout(150); await fits("foundation"); await pg.evaluate("document.querySelector('#mob-ft').scrollIntoView()"); await shot(pg, "p-found"); await ma(pg, "goarr"); await pg.wait_for_timeout(500); await fits("arrange"); await pg.evaluate("document.querySelector('#mob-panel').scrollTop = 0"); await shot(pg, "p-arrange"); await go(pg, 4); await fits("papers"); await shot(pg, "p-paper")
    await pg.evaluate("history.back()"); await pg.wait_for_timeout(600); r = await rec(pg, "MOB-101-002"); check(r and r["plan"]["found"]["type"] == "spun", "phone Back closes it and everything is kept")
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'light',lang:'km'}))"); await pg.goto("http://localhost/index.html#mob"); await pg.reload(); await pg.wait_for_selector("table.list tbody tr, .rowcard"); await pg.locator("table.list tbody tr, .rowcard", has_text="MOB-101-002").first.click(); await pg.wait_for_selector("#modal .fx-acts .btn"); await pg.locator("#modal .fx-acts .btn").first.click(); await pg.wait_for_selector("#mob-steps")
    for t in ("bored", "driven", "spun"):
        await go(pg, 2); await pg.select_option("#mob-ft", t); await pg.wait_for_timeout(200); left += await pg.evaluate(KM, "#mob-root"); await ma(pg, "goarr"); await pg.wait_for_timeout(400); left += await pg.evaluate(KM, "#mob-root"); await pg.locator(".mob-li").first.click(); await pg.wait_for_timeout(150); left += await pg.evaluate(KM, "#mob-root")
    await ma(pg, "off"); await shot(pg, "p-km"); await go(pg, 2); await pg.locator('#mob-panel [data-mt="piles"]').click(); await pg.wait_for_timeout(150); left += await pg.evaluate(KM, "#mob-root"); await shot(pg, "p-km-tap"); check(not left, "nothing in English on the Khmer phone screens", sorted(set(left))); check(not errs, "no page errors (phone)", errs); await ctx.close()


async def old(br):  # plans made before v154, and bad data from outside
    ctx, pg, errs, _ = await ctx_of(br); await login(pg, "s01", "mob"); await pg.locator("table.list tbody tr", has_text="MOB-103-001").click(); await pg.wait_for_selector("#modal .mp-it"); await pg.wait_for_selector("#modal .mp-paper svg")
    check(await pg.locator("#modal .mp-paper svg").count() == 1 and await pg.locator("#modal .mob-seg").count() == 0, "an older plan is the same single paper")
    r = await pg.evaluate("""() => { const M = GID_MOB, P = %s.mob_plans.find((x) => x.plan_no === 'MOB-103-001').plan, S = M.norm(P, {}), w = M.norm({ edge: [[0,0],[30,0],[30,30],[0,30]], found: { type: 'constructor' }, piles: 'x', items: [{ k: 'rig', id: 'a' }, { k: 'cage', id: 'b' }] }, {});
      const z = M.norm({ edge: [[0,0],[30,0],[30,30],[0,30]], blds: [[[8,8],[20,8],[20,20],[8,20]]], found: { type: 'bored', d: '"><img src=x onerror=1>', day: 0, rw: 1e9 }, piles: Array(2000).fill([5, 5]), items: [{ k: 'cage', id: 'c"<b>', x: 5, y: 5, st: '"x' }] }, {}); const h = M.sheets(z, { src: 'data:,', w: 30, h: 30 }).map((x) => x.svg).join('');
      return { st: S.items.some((i) => i.st), found: S.found, n: S.items.length === P.items.length, bad: M.check(S).filter((c) => c.l === 'bad').length, w: [w.found, w.piles.length, w.items.length], z: [z.found.d, z.found.day, z.found.rw, z.piles.length, z.items[0].st || '', z.items[0].id], html: /<img|<b>/.test(h) }; }""" % DB)
    check(r["n"] and not r["st"] and r["found"] is None and r["bad"] == 0, "its facilities and its check are unchanged", r); check(r["w"] == [None, 0, 0] and r["z"] == [1, 1, 30, 600, "", "cb"] and not r["html"], "wrong data from outside is cleaned", r); check(not errs, "no page errors (old)", errs); await ctx.close()


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/opt/pw-browsers/chromium" if os.path.exists("/opt/pw-browsers/chromium") else None)
        for r in await asyncio.gather(types(br), bored(br), km_phone(br), old(br), return_exceptions=True):
            if isinstance(r, Exception): check(False, "the test ran to its end", repr(r)[:900])
        await br.close()
    print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)
asyncio.run(main())
