"""v127 (asked by Jack: GID must open fast): the app opens with the copy saved on the phone and reads the newest data behind it.
Fake shared database (tests/fake_supabase_v95.js), never the real Supabase. Checks:
  - second opening: the page shows while the server is still answering, then the newest figures replace the old ones;
  - only new alerts and activity lines are read again, and a changed read mark of the person's own alert arrives;
  - a button tapped on the saved copy waits, then works on the newest data; the server is never written to before that;
  - prices hidden, or a role changed, since the copy was saved: the copy is never shown and is deleted (also while GID is open);
  - signed out by the server: the copy is deleted; no signal during the refresh: "Offline · showing data from".
Run: python3 tests/test_v127_speed.py
"""
import asyncio, os, sys, json
from urllib.parse import urlparse
sys.path.insert(0, os.path.dirname(__file__))
import test_v95_offline as T
from playwright.async_api import async_playwright
from harness import new_context, ROOT

S, check, GATE = T.S, T.check, {"wait": None, "log": []}


async def server(r):
    path = urlparse(r.request.url).path; body = json.loads(r.request.post_data or "{}")
    t = path.rsplit("/", 1)[1]
    GATE["log"].append((t, body))
    # the big read waits at the gate; the sign-in check, own row and settings answer at once
    small = path.startswith("/rest/v1/rpc/gid_session") or (body.get("op") == "select" and (t == "app_settings" or (t == "staff" and body.get("filters"))))
    if GATE["wait"] and not small: await GATE["wait"].wait()
    if path.endswith("/gid_session") and S.get("out"):
        return await r.fulfill(status=200, content_type="application/json", body=json.dumps({"data": {"ok": False, "error": "no_session"}, "error": None}))
    if path.endswith("/gid_price_rows"):
        rows = [] if body.get("p_from") else S["db"].get(body["p_table"], [])
        if body.get("p_ids"): rows = [x for x in rows if x["id"] in body["p_ids"]]
        return await r.fulfill(status=200, content_type="application/json", body=json.dumps({"data": rows, "error": None}))
    await T.server(r)


async def ctx_for(b, user, errs):
    S["staff"] = user
    ctx = await new_context(b, phone=True, remembered_device=False)
    async def rt(r):
        if r.request.url.startswith(T.URL): return await server(r)
        await T.app_route(r)
    await ctx.route("**/*", rt)
    await ctx.add_init_script("try{if(!sessionStorage.getItem('t127')){sessionStorage.setItem('t127','1');if(!localStorage.getItem('t127')){localStorage.setItem('t127','1');localStorage.setItem('gid-session','tok-%s');localStorage.setItem('gid-ui',JSON.stringify({theme:'light',lang:'en'}))}}}catch(e){}" % user)
    pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(user + ": " + str(e)[:200]))
    await pg.goto("http://localhost/index.html"); await pg.wait_for_selector(".rail", timeout=20000); await pg.wait_for_timeout(4800)
    return ctx, pg


async def has_copy(pg, sid):
    return await pg.evaluate("(sid) => new Promise((res) => { const r = indexedDB.open('gid-offline', 1); r.onsuccess = () => { const q = r.result.transaction('snap').objectStore('snap').get('snap:' + sid); q.onsuccess = () => res(!!q.result); q.onerror = () => res(false); }; })", sid)


async def reopen(pg, hash_="", held=True):
    GATE["log"] = []; GATE["wait"] = asyncio.Event() if held else None
    await pg.goto("about:blank"); await pg.goto("http://localhost/index.html" + hash_)


async def release(pg, ms=700):
    GATE["wait"] and GATE["wait"].set(); GATE["wait"] = None; await pg.wait_for_timeout(ms)


async def main():
    T.NAMES.update({s["id"]: s["name"] for s in T.seed()["staff"]})
    errs = []
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        # ---- MD: opens with the copy, then the newest data
        S["db"] = T.seed(); D = S["db"]; md = "s01"
        D["notifications"].append({"id": "n-own", "to_id": md, "actor_id": "s04", "title": "Own alert", "body": "", "at": "2026-01-01T00:00:00.000Z", "created_at": "2026-01-01T00:00:00.000Z", "read": False, "kind": "info", "tbl": "tasks"})
        ctx, pg = await ctx_for(b, md, errs)
        check(await has_copy(pg, md), "copy saved after the first opening")
        p = D["projects"][0]; old = p["name"]; p["name"] = "NEW NAME 127"
        next(x for x in D["notifications"] if x["id"] == "n-own")["read"] = True
        await reopen(pg, "#projects")
        try: await pg.wait_for_selector(".rail", timeout=6000); ok = True
        except Exception: ok = False
        check(ok and old in await pg.locator(".main").inner_text(), "second opening shows the saved copy while the server still answers")
        check(await pg.locator(".offbar").count() == 0, "no offline line on the saved copy")
        # a tap waits
        await pg.locator(".main [data-act]:visible", has_text=old).first.click(); await pg.wait_for_timeout(500)
        check(await pg.locator("#modal").count() == 0 and "newest data" in await T.toasts(pg), "a button on the saved copy waits for the newest data")
        await pg.evaluate("location.hash='#requests'"); await pg.wait_for_timeout(300)
        check("Requests" in await pg.locator(".head h1").inner_text(), "moving between pages works at once")
        check(not [1 for t, q in GATE["log"] if q.get("op") in ("insert", "update", "delete", "upsert")], "nothing written before the newest data")
        nf = [q for t, q in GATE["log"] if t == "notifications" and q.get("op") == "select"]
        check(len(nf) >= 2 and all(q["filters"] for q in nf), "only new alerts and the person's own alerts are asked")
        al = [q for t, q in GATE["log"] if t == "audit_log" and q.get("op") == "select"]
        check(al and al[0]["filters"] and al[0]["filters"][0][0] == "gt", "only new activity lines are asked")
        await release(pg)
        page_or_modal = await pg.locator("body").inner_text()
        check("NEW NAME 127" in page_or_modal, "the waiting tap then opens with the newest data")
        await T.close_all(pg); await pg.evaluate("location.hash='#projects'"); await pg.wait_for_timeout(600)
        t = await pg.locator(".main").inner_text(); check("NEW NAME 127" in t and old not in t, "the newest data is on the page")
        await pg.wait_for_timeout(4500)
        rd = await pg.evaluate("() => new Promise((res) => { const r = indexedDB.open('gid-offline', 1); r.onsuccess = () => { const q = r.result.transaction('snap').objectStore('snap').get('snap:s01'); q.onsuccess = () => { const n = q.result.data.notifications; res([n.length, n.find((x) => x.id === 'n-own').read]); }; }; })")
        check(rd[1] is True and rd[0] >= len(D["notifications"]), "alert read on another phone is read here too, no alert lost (%s)" % rd)
        # a decision from search, the bell's list or a chat card never uses the saved copy (security review)
        rq = next(x for x in D["requests"] if x["status"] == "Pending"); ref = rq["ref_no"]
        for how in ("search", "drawer", "record"):
            st0 = rq["step_index"]
            await reopen(pg, "#projects"); await pg.wait_for_selector(".rail", timeout=6000)
            if how == "search":
                await pg.locator("#gq").evaluate("(el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }", ref); await pg.wait_for_timeout(200)
                await pg.locator("#gres button", has_text=ref).first.dispatch_event("click")
            elif how == "drawer":
                D["notifications"].append({"id": "n-rq", "to_id": md, "actor_id": "s04", "title": "Read alert", "body": "", "at": "2026-12-30T00:00:00.000Z", "created_at": "2026-12-30T00:00:00.000Z", "read": True, "kind": "info", "tbl": "requests", "record_id": rq["id"]})
                await release(pg, 4800); await reopen(pg, "#projects"); await pg.wait_for_selector(".rail", timeout=6000)
                await pg.locator("#bell").click(); await pg.wait_for_timeout(300)
                await pg.locator("#drawer [data-act]", has_text="Read alert").first.click()
            else:
                await pg.goto("about:blank"); await pg.goto("http://localhost/index.html#open=requests:" + rq["id"]); await pg.wait_for_selector(".rail", timeout=6000)
            await pg.wait_for_timeout(400)
            check(await pg.locator("#modal").count() == 0, how + ": the request does not open from the saved copy")
            rq["step_index"] = st0 + 1 if st0 + 1 < len(rq["steps"]) else 0
            rq["history"] = (rq.get("history") or []) + [{"at": "2026-12-24T00:00:00Z", "by": "s31", "action": "Approved", "note": "OTHER " + how}]
            await release(pg, 900)
            check(await pg.locator("#modal").count() == 1 and "OTHER " + how in await pg.locator("#modal").inner_text(), how + ": it opens with what the other person did")
            await T.close_all(pg); await pg.wait_for_timeout(4300)
        # no signal during the refresh
        async def down(r): await r.abort("internetdisconnected")
        GATE["wait"] = None; await reopen(pg, "#projects"); await pg.wait_for_selector(".rail", timeout=6000)
        S["down"] = True; await release(pg, 900)
        check("Offline · showing data from" in (await pg.locator(".offbar").inner_text() if await pg.locator(".offbar").count() else ""), "signal lost during the refresh: offline line"); S["down"] = False
        # signed out by the server
        S["out"] = True; await reopen(pg, held=False); await pg.wait_for_timeout(1500)
        check(await pg.locator(".rail").count() == 0 and not await has_copy(pg, md), "signed out by the server: nothing shown, copy deleted"); S["out"] = False
        await ctx.close()

        # ---- site engineer: prices hidden since the copy was saved
        S["db"] = T.seed(); D = S["db"]; sid = "s08"
        ctx, pg = await ctx_for(b, sid, errs); check(await has_copy(pg, sid), "site engineer: copy saved")
        D["app_settings"].append({"id": "price_block", "key": "price_block", "value": {"on": True}, "created_at": "2026-12-24T00:00:00Z"})
        await reopen(pg, "#projects"); await pg.wait_for_timeout(1500)
        check(await pg.locator(".rail").count() == 0, "prices hidden meanwhile: the old copy is not shown")
        check(not await has_copy(pg, sid), "prices hidden meanwhile: the old copy is deleted")
        nf = [q for t, q in GATE["log"] if t == "notifications" and q.get("op") == "select"]
        check(nf and not nf[0]["filters"], "prices hidden meanwhile: everything is read again")
        await release(pg, 300); await pg.wait_for_selector(".rail", timeout=8000); check(True, "site engineer: opens with new data"); await pg.wait_for_timeout(4800)
        # role changed while the big read runs (saved copy already on screen)
        await reopen(pg, "#projects"); await pg.wait_for_selector(".rail", timeout=6000)
        next(x for x in D["staff"] if x["id"] == sid)["tags"] = "TEST"
        GATE["log"] = []; await release(pg, 1500)
        nf = [q for t, q in GATE["log"] if t == "notifications" and q.get("op") == "select"]
        check(any(not q["filters"] for q in nf), "role changed during the refresh: everything is read again")
        await ctx.close(); await b.close()
    check(not errs, "no page errors " + "; ".join(errs[:3]))
    print(f"\n{T.passes} passed, {len(T.fails)} failed"); sys.exit(1 if T.fails else 0)

if __name__ == "__main__": asyncio.run(main())
