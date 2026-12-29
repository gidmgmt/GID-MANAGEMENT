"""v153: site mobilization plan for a project GID is still bidding for: made by the QS (typed name or a site visit), checked by the chosen PM, the tender
paper, moved to the real project when GID wins, Khmer, phone (demo data, local mode).
Run: python3 tests/test_v153_bid_plans.py   (GID_SHOTS=folder keeps pictures)"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, img_bytes

fails, SHOTS = [], os.environ.get("GID_SHOTS")
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
PNG = {"name": "lay.png", "mimeType": "image/png", "buffer": img_bytes("img/logo-landscape.png")}


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {str(info)[:500]}"), flush=True)
    if not ok: fails.append(name)


async def rec(pg, no): return await pg.evaluate("(n) => %s.mob_plans.find((f) => f.plan_no === n)" % DB, no)
async def notes(pg, rid): await pg.wait_for_timeout(900); return await pg.evaluate("(r) => %s.notifications.filter((n) => n.record_id === r).map((n) => n.to_id + ' ' + n.title + ' ' + n.project)" % DB, rid)
async def b(pg, text): await pg.locator("#modal .btn", has_text=text).first.click(); await pg.wait_for_timeout(400)
async def shot(pg, n):
    if SHOTS: await pg.screenshot(path=f"{SHOTS}/{n}.png")
async def op(pg, u, no): await login(pg, u, "mob"); await pg.locator("table.list tbody tr, .main .mcard", has_text=no).first.click(); await pg.wait_for_selector("#modal .mp-paper svg"); await pg.wait_for_timeout(300)


async def run(br, phone):
    t = "phone" if phone else "computer"; ctx = await new_context(br, phone=phone); await ctx.add_init_script("window.GID_TEST_MOB_WAIT = 150"); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await login(pg, "s31", "mob"); await pg.click(".main .btn.primary:has-text('New plan')"); await pg.wait_for_selector("#mform")
    o = await pg.locator("#mform [name=project_id] option").all_inner_texts(); check(o == ["Bidding project (not awarded yet)"], f"{t}: QS can only choose a bidding project", o)
    vis = await pg.evaluate("%s.site_visits.filter((v) => ['Lead', 'Quoted'].includes(v.status)).map((v) => [v.id, v.client])" % DB); await pg.select_option("#mform [name=site_visit_id]", vis[0][0])
    check(await pg.input_value("#mform [name=bid_name]") == vis[0][1], f"{t}: a site visit fills in the name"); await pg.fill("#mform [name=bid_name]", ""); await pg.select_option("#mform [name=checker]", "s04"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(300)
    check(await pg.locator("#mform").count() == 1, f"{t}: the name is needed"); await pg.fill("#mform [name=bid_name]", "Sunrise Hotel <b>bid</b>"); await shot(pg, t[0] + "-bid-new"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#mob-fi", state="attached")
    await pg.set_input_files("#mob-fi", PNG); await pg.wait_for_function("window.GID_TEST_MOB && GID_TEST_MOB.B"); bx = await pg.locator("#mob-cv").bounding_box()
    await pg.locator('[data-ma="meas"]').click(); await pg.wait_for_timeout(150); await pg.mouse.click(bx["x"] + bx["width"] * .2, bx["y"] + bx["height"] * .5); await pg.mouse.click(bx["x"] + bx["width"] * .8, bx["y"] + bx["height"] * .5); await pg.fill("#mob-mlen", "60"); await pg.locator('[data-ma="mok"]').click(); await pg.wait_for_timeout(600)
    r = await rec(pg, "MOB-BID-002"); check(r and r["project_id"] == "" and r["bid_name"] == "Sunrise Hotel <b>bid</b>" and r["checker"] == "s04" and r["site_visit_id"] == vis[0][0], f"{t}: saved as a bidding plan with its own number", r and {k: r[k] for k in ("project_id", "bid_name", "checker")})
    await pg.evaluate("GID_TEST_MOB.S.edge = [[2,2],[70,2],[70,40],[2,40]]; GID_TEST_MOB.S.blds = [[[25,10],[45,10],[45,22],[25,22]]]; GID_TEST_MOB.S.gates = [[30,40]]")
    await pg.locator('#mob-steps [data-mgo="2"]').click(); await pg.locator('[data-ma="goarr"]').click(); await pg.wait_for_timeout(500); await pg.locator('#mob-steps [data-mgo="4"]').click(); await pg.wait_for_timeout(500)
    T = await pg.locator("#mob-root svg").last.text_content(); check("Plan for the tender" in T and "Sunrise Hotel <b>bid</b>" in T and "Approved with comments" not in T, f"{t}: the A3 paper is a tender paper with the name of the bid", T[-400:])
    await pg.locator("#mob-root .btn", has_text="send to the PM").click(); await pg.wait_for_selector("#modal .mp-paper svg"); await pg.wait_for_timeout(300); n = await notes(pg, r["id"])
    check(any(x.startswith("s04 ") and "Please check" in x and "Sunrise" in x for x in n) and not any(x.startswith("s03 ") for x in n), f"{t}: only the chosen PM is asked to check", n)
    check(await pg.locator("#modal h3", has_text="Paper trips").count() == 0 and await pg.locator("#modal b", has_text="bid").count() == 0, f"{t}: no paper trips; the typed name is shown as text"); await shot(pg, t[0] + "-bid-record")
    await op(pg, "s03", "MOB-BID-002"); check(await pg.locator("#modal .btn", has_text="Checked").count() == 0, f"{t}: another PM cannot check it")
    await login(pg, "s04", "home"); check(await pg.locator(".todo li", has_text="MOB-BID-002").count() == 1, f"{t}: it is in the work list of the chosen PM")
    await op(pg, "s04", "MOB-BID-002"); await b(pg, "Bid details"); await pg.fill("#mform [name=bid_name]", "Sunrise Hotel"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(700); check((await rec(pg, "MOB-BID-002"))["bid_name"] == "Sunrise Hotel", f"{t}: the name can be corrected")
    await b(pg, "Checked, make the paper"); await pg.wait_for_timeout(700); tx = await pg.inner_text("#modal"); check("Ready for the tender" in tx and "Hand over the paper" not in tx and "Set up on site" not in tx, f"{t}: ready for the tender, nothing to hand over or to set up", tx[:400]); await shot(pg, t[0] + "-bid-ready")
    await b(pg, "GID won"); await pg.select_option("#mform [name=project_id]", index=1); pid = await pg.input_value("#mform [name=project_id]"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(900); r = await rec(pg, "MOB-BID-002")
    check(r["project_id"] == pid and r["status"] == "PM to check" and len(r["plan"]["items"]) > 10, f"{t}: GID won: the plan is in the project, its PM checks it again", (r["project_id"], r["status"])); await b(pg, "Checked, make the paper"); await pg.wait_for_timeout(600)
    check(await pg.locator("#modal .btn", has_text="Hand over the paper").count() == 1 and await pg.locator("#modal h3", has_text="Set up on site").count() == 1, f"{t}: then the normal steps go on")
    await op(pg, "s31", "MOB-BID-002"); check(await pg.locator("#modal .fx-acts .btn").count() == 0, f"{t}: QS only looks now")
    # a PM with projects: both kinds in one list, the bid boxes only for a bid
    await login(pg, "s03", "mob"); await pg.click(".main .btn.primary:has-text('New plan')"); await pg.wait_for_selector("#mform"); v = lambda: pg.locator("#mform [name=bid_name]").is_visible()
    x0 = await pg.input_value("#mform [name=project_id]"); await pg.select_option("#mform [name=project_id]", "p1"); a = await v(); await pg.select_option("#mform [name=project_id]", "__bid"); check(x0 == "" and not a and await v() and await pg.input_value("#mform [name=checker]") == "s03", f"{t}: the bid boxes show only for a bidding project")
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(300); await pg.click(".main .btn.primary"); await pg.wait_for_selector("#mform"); await pg.select_option("#mform [name=project_id]", "__bid")
    lab = await pg.locator("#mform .field span, #mform option[value=__bid]").all_inner_texts(); check(not any(w in " ".join(lab) for w in ("Name of", "Who checks", "Bidding", "Site visit")), f"{t}: the form is in Khmer", lab); await shot(pg, t[0] + "-bid-km")
    await login(pg, "s31", "mob"); await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'light',lang:'km'}))"); await pg.reload(); await pg.locator("table.list tbody tr, .main .mcard", has_text="MOB-BID-001").first.click(); await pg.wait_for_selector("#modal .mp-paper svg"); await pg.wait_for_timeout(300); tx = await pg.locator("#modal .fx-top, #modal .fx-turn, #modal .stepper").all_inner_texts(); await shot(pg, t[0] + "-bid-km2"); check("move to" not in " ".join(tx) and "Bidding" not in " ".join(tx), f"{t}: the plan window is in Khmer", tx)
    check(not await pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1"), f"{t}: no sideways scroll"); check(not errs, f"{t}: no page errors", errs); await ctx.close()


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/opt/pw-browsers/chromium" if os.path.exists("/opt/pw-browsers/chromium") else None)
        for x in await asyncio.gather(run(br, False), run(br, True), return_exceptions=True):
            if isinstance(x, BaseException): check(False, "the test ended early", repr(x))
        await br.close()
    print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)
asyncio.run(asyncio.wait_for(main(), 170))
