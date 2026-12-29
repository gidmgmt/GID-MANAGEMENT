"""v152: site mobilization plans with the shared database (a fake one, answered here): the layout goes to the file storage and only its address into the
table, a save whose answer is lost, no internet, two people drawing at once, and ticks of two people that are both kept.
Run: python3 tests/test_v152_shared.py"""
import asyncio, copy, json, os, sys
from urllib.parse import urlparse
sys.path.insert(0, os.path.dirname(__file__))
import test_v95_offline as V
from harness import new_context, ROOT, img_bytes
from playwright.async_api import async_playwright

fails = []; M = {"lose": 0, "patches": [], "uploads": 0}
PNG = img_bytes("img/logo-landscape.png"); PIC = [{"name": "p.jpg", "mimeType": "image/jpeg", "buffer": img_bytes("img/staff/s03.jpg")}]
PUB = V.URL + "/storage/v1/object/public/gid-demo-files/"


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {str(info)[:500]}"), flush=True)
    if not ok: fails.append(name)


async def route(r):
    u = r.request.url; path = urlparse(u).path; CORS = {"access-control-allow-origin": "*"}
    if "supabase-js" in u:
        js = open(os.path.join(ROOT, "tests", "fake_supabase_v95.js")).read().replace("https://example.invalid/", PUB).replace("getPublicUrl:", "createSignedUrls: function (l) { return Promise.resolve({ data: l.map(function (p) { return { path: p, signedUrl: url + '/storage/v1/object/sign/' + p }; }), error: null }); }, getPublicUrl:")
        return await r.fulfill(body=js, content_type="text/javascript")
    if u.startswith(V.URL) and "/object/sign/" in path and not V.S["down"]: return await r.fulfill(body=PNG, content_type="image/png", headers=CORS)
    if path.startswith("/storage/v1/object") and r.request.method == "POST" and not V.S["down"]: M["uploads"] += 1; return await r.fulfill(status=200, content_type="application/json", body='{"data": {}}', headers=CORS)
    if path == "/rest/v1/mob_plans" and not V.S["down"]:
        b = json.loads(r.request.post_data or "{}"); T = V.S["db"]["mob_plans"]
        if b.get("op") == "insert":
            for x in b["body"]: x.update(edit_n=1, setup={}); T.append(x)
            M["patches"].append(b["body"][0])
            if M["lose"]: M["lose"] -= 1; return await r.abort("connectionreset")
            return await r.fulfill(status=200, content_type="application/json", body=json.dumps({"data": b["body"], "error": None}))
        if b.get("op") == "update":
            p = copy.deepcopy(b["body"]); row = next(x for x in T if x["id"] == b["filters"][0][2]); M["patches"].append(copy.deepcopy(p))
            if ("plan" in p) and p.get("edit_n") != row["edit_n"] + 1: return await r.fulfill(status=200, content_type="application/json", body=json.dumps({"data": None, "error": {"message": "Somebody else changed this plan. Close it and open it again."}}))
            if "setup" in p: p["setup"] = {**(row.get("setup") or {}), **p["setup"]}
            row.update(p)
            if M["lose"]: M["lose"] -= 1; return await r.abort("connectionreset")
            return await r.fulfill(status=200, content_type="application/json", body='{"data": [], "error": null}')
    await V.app_route(r)


async def main():
    V.S["db"] = V.seed(); D = V.S["db"]; V.NAMES.update({s["id"]: s["name"] for s in D["staff"]})
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path="/opt/pw-browsers/chromium" if os.path.exists("/opt/pw-browsers/chromium") else None); V.S["staff"] = "s12"
        ctx = await new_context(br, remembered_device=False); await ctx.route("**/*", route); errs = []
        await ctx.add_init_script("window.GID_TEST_MOB_WAIT = 150; try{localStorage.setItem('gid-session','tok-s12');localStorage.setItem('gid-ui',JSON.stringify({theme:'light',lang:'en'}))}catch(e){}")
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); await pg.goto("http://localhost/index.html#mob"); await pg.wait_for_selector(".main .btn.primary:has-text('New plan')", timeout=20000); await pg.wait_for_timeout(1200)
        await pg.click(".main .btn.primary:has-text('New plan')"); await pg.select_option("#mform [name=project_id]", "p1"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#mob-fi", state="attached"); await pg.set_input_files("#mob-fi", {"name": "lay.png", "mimeType": "image/png", "buffer": PNG}); await pg.wait_for_function("window.GID_TEST_MOB && GID_TEST_MOB.B")
        M["lose"] = 1  # the first save arrives, its answer does not
        bx = await pg.locator("#mob-cv").bounding_box(); await pg.locator('[data-ma="meas"]').click(); await pg.wait_for_timeout(150); await pg.mouse.click(bx["x"] + 200, bx["y"] + 330); await pg.mouse.click(bx["x"] + 600, bx["y"] + 330); await pg.fill("#mob-mlen", "60"); await pg.locator('[data-ma="mok"]').click(); await pg.wait_for_timeout(900)
        mine = [x for x in D["mob_plans"] if x["raised_by"] == "s12" and x["title"] == "Site mobilization plan"]; check(len(mine) == 1 and await pg.locator("#mob-saved").inner_text() == "Saved", "a lost answer on the first save: saved once, not twice", (len(mine), await pg.locator("#mob-saved").inner_text())); R = mine[0]
        check(R["base"]["ref"].startswith(PUB) and M["uploads"] == 1 and len(json.dumps(R["base"])) < 600, "the layout is in the file storage, only its address in the table", R["base"])
        S0 = "GID_TEST_MOB.S.edge = [[2,2],[70,2],[70,40],[2,40]]; GID_TEST_MOB.S.blds = [[[25,10],[45,10],[45,22],[25,22]]]; GID_TEST_MOB.S.gates = [[30,40]]"
        await pg.evaluate(S0); await pg.locator('#mob-steps [data-mgo="2"]').click(); M["lose"] = 1; await pg.locator('[data-ma="goarr"]').click(); await pg.wait_for_timeout(700)
        st1 = await pg.locator("#mob-saved").inner_text(); await pg.locator('[data-mway="1"]').click(); await pg.wait_for_timeout(700)
        check(await pg.locator("#mob-saved").inner_text() == "Saved" and R["plan"]["way"] == 1 and M["uploads"] == 1, "a lost answer later: the next save goes through by itself, the layout is not sent again", (st1, await pg.locator("#mob-saved").inner_text(), R["edit_n"]))
        # no internet: kept on the device
        n = R["edit_n"]; V.S["down"] = True; await ctx.set_offline(True); await pg.locator('[data-mway="2"]').click(); await pg.wait_for_timeout(700); check(await pg.locator("#mob-saved.bad").count() == 1 and R["edit_n"] == n, "no internet: the screen says it is not saved"); await pg.locator("#modal .x").click(); await pg.wait_for_timeout(400)
        V.S["down"] = False; await ctx.set_offline(False); await pg.wait_for_timeout(1500); await pg.locator("table.list tbody tr", has_text=R["plan_no"]).first.click(); await pg.locator("#modal .btn", has_text="Go on with the plan").click(); await pg.wait_for_selector("#mob-steps"); await pg.wait_for_timeout(300); check(await pg.evaluate("GID_TEST_MOB.S.way") == 2, "opened again: the work that was not saved is back")
        await pg.locator('[data-mway="0"]').click(); await pg.wait_for_timeout(600); check(R["plan"]["way"] == 0 and R["edit_n"] == n + 1, "and is saved now", R["edit_n"])
        # another person saves the same plan meanwhile
        R["edit_n"] += 1; R["info"] = {"tk": "other"}; R["plan"] = dict(R["plan"], workers=99); await pg.locator('[data-mway="1"]').click(); await pg.wait_for_timeout(700)
        check(R["plan"]["workers"] == 99 and await pg.locator("#mob-dlg[open]").count() == 1 and "Somebody else changed this plan" in await pg.locator("#mob-dlg").inner_text(), "two people at once: the other person's drawing is never overwritten, and it says so"); await pg.evaluate("document.querySelector('#mob-dlg').close()"); await pg.locator("#modal .x").click(); await pg.wait_for_timeout(500)
        # ticks: only the changed one is sent, the other person's tick stays
        P = next(x for x in D["mob_plans"] if x["id"] == "mb2"); P.update(status="Ready to hand over", setup={"office-d6": {"on": True, "by": "s11", "at": "2026-12-20T02:00:00Z", "photos": []}}); await pg.evaluate("location.hash = '#home'"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(2500); await pg.evaluate("location.hash = '#mob'"); await pg.wait_for_timeout(300)
        await pg.locator("table.list tbody tr", has_text="MOB-101-001").first.click(); await pg.wait_for_selector(".mp-it"); P["setup"]["store-d9"] = {"on": True, "by": "s11", "at": "2026-12-20T02:00:00Z", "photos": []}  # ticked by a colleague a second ago
        await pg.locator(".mp-it", has_text="Guard house").click(); await pg.set_input_files(".evidence input[multiple]", files=PIC); await pg.wait_for_timeout(500); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(900)
        check(sorted(P["setup"]) == ["guard-d1", "office-d6", "store-d9"] and list(M["patches"][-1]["setup"]) == ["guard-d1"] and P["setup"]["guard-d1"]["photos"][0]["url"].startswith(PUB), "ticks of two people are both kept, the photo is in the file storage", (list(P["setup"]), M["patches"][-1]))
        check(not errs, "no page errors", errs); await br.close()
    print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)
asyncio.run(asyncio.wait_for(main(), 100))
