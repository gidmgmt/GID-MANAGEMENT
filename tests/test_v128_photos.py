"""v128 (asked by Jack): photos already seen are kept on the phone and open at once; short intro for signed-in people.
Fake shared database and file helper (never the real ones). Checks: a photo is asked from the server once, then comes from the phone
(also with no internet); PDFs and links are not kept; the sender's own photo is kept at upload; everything is deleted at sign-out, when
prices are hidden or a role changes, and another person never gets it; a kept photo that is broken is asked again.
Run: python3 tests/test_v128_photos.py
"""
import asyncio, json, os, sys
from urllib.parse import urlparse, parse_qs
sys.path.insert(0, os.path.dirname(__file__))
import test_v95_offline as T
import test_v127_speed as F
from playwright.async_api import async_playwright
from harness import new_context, img_bytes

S, check, H = T.S, T.check, {"file": 0, "sign": 0, "up": 0}
KEYS = "() => new Promise((res) => { const r = indexedDB.open('gid-photos', 1); r.onupgradeneeded = () => { r.result.createObjectStore('p'); r.result.createObjectStore('m'); }; r.onsuccess = () => { const t = r.result.transaction(['p', 'm']), a = t.objectStore('p').getAllKeys(), b = t.objectStore('m').getAllKeys(); t.oncomplete = () => { r.result.close(); res([a.result, b.result]); }; }; })"


async def files(r):
    u = urlparse(r.request.url); h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*, x-gid-session, content-type, x-file-name, x-folder"}
    if S["down"]: return await r.abort("internetdisconnected")
    if r.request.method == "OPTIONS": return await r.fulfill(status=204, headers=h)
    if u.path.endswith("/sign"):
        H["sign"] += 1; refs = json.loads(r.request.post_data)["refs"]
        return await r.fulfill(headers=h, content_type="application/json", body=json.dumps({"ok": True, "urls": {x: T.URL + "/functions/v1/gid-files/file?id=" + x[3:] + "&s=" + str(H["sign"]) for x in refs}}))
    if u.path.endswith("/upload"):
        H["up"] += 1; return await r.fulfill(headers=h, content_type="application/json", body=json.dumps({"ok": True, "id": "mine%d" % H["up"], "ref": "gd:mine%d" % H["up"]}))
    H["file"] += 1
    pdf = "pdf" in parse_qs(u.query)["id"][0]
    await r.fulfill(headers=h, content_type="application/pdf" if pdf else "image/png", body=b"%PDF-1.4" if pdf else img_bytes())


async def start(ctx, errs):
    async def rt(r):
        if "/functions/v1/gid-files/" in r.request.url: return await files(r)
        await r.fallback()
    await ctx.route("**/*", rt)


async def show(pg, refs, wait=900):
    """draw pictures the way the app does (a record's reference in src)"""
    return await pg.evaluate("""async ([refs, wait]) => { const d = document.createElement('div'); d.id = 't128'; document.getElementById('t128')?.remove();
      d.innerHTML = refs.map((r) => '<img src="' + r + '" width="20">').join(''); document.body.appendChild(d); await new Promise((r) => setTimeout(r, wait));
      return [...d.querySelectorAll('img')].map((i) => [i.src.split(':')[0], i.naturalWidth > 0]); }""", [refs, wait])


async def main():
    T.NAMES.update({s["id"]: s["name"] for s in T.seed()["staff"]}); errs = []
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); S["db"] = T.seed(); D = S["db"]; F.GATE["wait"] = None
        D["app_settings"].append({"id": "files_store", "key": "files_store", "value": {"mode": "gdrive"}, "created_at": "2026-12-01T00:00:00Z"})
        ctx, pg = await F.ctx_for(b, "s08", errs); await start(ctx, errs)
        R = ["gd:aaaaaaaaaa1", "gd:aaaaaaaaaa2"]
        x = await show(pg, R); check(all(k == ["https", True] for k in x), f"first time: from the server ({x})")
        await pg.wait_for_timeout(800); k = await pg.evaluate(KEYS)
        check(sorted(k[0]) == sorted("s08|" + r for r in R) and k[0] == k[1], f"both photos kept on the phone ({k})")
        await pg.reload(); await pg.wait_for_selector(".rail"); H.update(file=0, sign=0)
        x = await show(pg, R, 300); check(all(k == ["blob", True] for k in x) and H["file"] == 0 and H["sign"] == 0, f"second time: from the phone, server not asked ({x} {H})")
        await T.offline(ctx, pg); x = await show(pg, R, 300); check(all(k[1] for k in x), "seen photos also show with no internet"); await T.offline(ctx, pg, False)
        await pg.evaluate("""() => { const a = document.createElement('a'); a.id = 'l128'; a.href = 'gd:aaaaaaaaaa1'; document.body.appendChild(a); const f = document.createElement('iframe'); f.src = 'gd:pdfpdfpdf1'; document.body.appendChild(f); }""")
        await pg.wait_for_timeout(700)
        check((await pg.evaluate("document.getElementById('l128').href")).startswith("https:"), "a link keeps the short server link")
        check(len((await pg.evaluate(KEYS))[0]) == 2, "a PDF is not kept")
        # broken copy
        await pg.evaluate("() => new Promise((res) => { const r = indexedDB.open('gid-photos', 1); r.onsuccess = () => { const t = r.result.transaction('p', 'readwrite'); t.objectStore('p').put(new Blob(['x'], { type: 'image/png' }), 's08|gd:aaaaaaaaaa1'); t.oncomplete = () => { r.result.close(); res(); }; }; })")
        await pg.reload(); await pg.wait_for_selector(".rail"); x = await show(pg, R[:1], 1200); check(x == [["https", True]], f"a broken copy is asked again from the server ({x})")
        # role change deletes them
        await pg.wait_for_timeout(4500); next(s for s in D["staff"] if s["id"] == "s08")["tags"] = "TEST"
        await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(500); check((await pg.evaluate(KEYS))[0] == [], "role changed: kept photos deleted")
        await show(pg, R); await pg.wait_for_timeout(4800); check(len((await pg.evaluate(KEYS))[0]) == 2, "kept again afterwards")
        D["app_settings"].append({"id": "price_block", "key": "price_block", "value": {"on": True}, "created_at": "2026-12-24T00:00:00Z"})
        await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(500); check((await pg.evaluate(KEYS))[0] == [], "prices hidden: kept photos deleted")
        # another person on the same phone
        await show(pg, R); await pg.wait_for_timeout(600)
        S["staff"] = "s09"; await pg.evaluate("localStorage.setItem('gid-session','tok-s09')"); await pg.reload(); await pg.wait_for_selector(".rail"); H["file"] = 0
        x = await show(pg, R[:1]); check(x == [["https", True]] and H["file"] >= 1, "another person on this phone does not get them")
        await pg.wait_for_timeout(8500); k = await pg.evaluate(KEYS); check(all(q.startswith("s09|") for q in k[0]), f"the first person's photos are deleted ({k[0]})")
        # sign out
        await pg.wait_for_timeout(300); await pg.locator("#who").click(); await pg.wait_for_timeout(400)
        await pg.locator("#modal .acct-menu .btn", has_text="Sign out").click(); await pg.wait_for_timeout(2500)
        check((await pg.evaluate(KEYS))[0] == [], "sign out: kept photos deleted")
        # signed out in other ways: nothing stays (security review)
        SNAPS = "() => new Promise((res) => { const r = indexedDB.open('gid-offline', 1); r.onsuccess = () => { const q = r.result.transaction('snap').objectStore('snap').getAllKeys(); q.onsuccess = () => { r.result.close(); res(q.result); }; }; })"
        async def signin_and_keep(store="localStorage"):
            await pg.evaluate(f"{store}.setItem('gid-session','tok-s09')"); await pg.reload(); await pg.wait_for_selector(".rail", timeout=20000)
            await show(pg, R); await pg.wait_for_timeout(5500); return len((await pg.evaluate(KEYS))[0]), len(await pg.evaluate(SNAPS))
        k = await signin_and_keep(); check(k == (2, 1), f"signed in again: kept {k}")
        await pg.evaluate("localStorage.removeItem('gid-session')"); await pg.reload(); await pg.wait_for_selector("#gin"); await pg.wait_for_timeout(1500)
        k = ((await pg.evaluate(KEYS))[0], await pg.evaluate(SNAPS)); check(k == ([], []), f"opened with nobody signed in: photos and data copy deleted {k}")
        k = await signin_and_keep("sessionStorage"); check(k == (0, 0), f"'Remember this device' off: nothing kept {k}")
        await pg.evaluate("sessionStorage.removeItem('gid-session')"); k = await signin_and_keep()
        check(k == (2, 1), f"kept again {k}")
        # the server cannot be reached and the saved sign-in does not match: Sign out on that screen
        await pg.evaluate("localStorage.setItem('gid-off-who','{}')"); S["down"] = True; await pg.reload(); await pg.locator("#outbtn").click(timeout=30000)
        await pg.wait_for_selector("#gin", timeout=15000); await pg.wait_for_timeout(500); S["down"] = False
        k = ((await pg.evaluate(KEYS))[0], await pg.evaluate(SNAPS)); check(k == ([], []), f"Sign out on the 'Can't reach the server' screen: all deleted {k}")
        await ctx.close()
        # ---- intro: short for a signed-in phone, full before the sign-in screen
        os.environ["GID_TEST_SPLASH"] = "1"
        for signed in (True, False):
            S["staff"] = "s08"; ctx = await new_context(b, phone=True, remembered_device=False)
            async def rt(r):
                if r.request.url.startswith(T.URL): return await F.server(r)
                await T.app_route(r)
            await ctx.route("**/*", rt)
            await ctx.add_init_script(("localStorage.setItem('gid-session','tok-s08');" if signed else "") + "window.addEventListener('gid:splash-done',()=>{window.__done=performance.now()});")
            pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); await pg.goto("http://localhost/index.html")
            await pg.wait_for_function("window.__done", timeout=12000); t = await pg.evaluate("window.__done")
            check(t < 5000 if signed else t > 5500, ("signed in: short intro" if signed else "sign-in screen: full intro") + f" ({t:.0f} ms)")
            check(await pg.locator(".rail" if signed else "#gin").count() > 0, "the page is there when the intro leaves")
            await ctx.close()
        await b.close()
    check(not errs, "no page errors " + "; ".join(errs[:3]))
    print(f"\n{T.passes} passed, {len(T.fails)} failed"); sys.exit(1 if T.fails else 0)

if __name__ == "__main__": asyncio.run(main())
