"""v122: photos and PDFs in Supabase storage are private; the app opens them with short links for signed-in staff.
Uses the REAL Supabase library with a stand-in server on this machine (never the real Supabase). The stand-in storage
refuses the old public address and refuses anyone without a staff session, like update-v122.sql.
Needs once: npm install --prefix tests/.libs @supabase/supabase-js@2.120.1   (skipped if missing)
Run: python3 tests/test_v122_private_files.py
"""
import asyncio, json, os, subprocess, sys
from urllib.parse import urlparse, parse_qs
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, route as base_route, ROOT, LIBS, img_bytes

URL, TOK, PUB = "https://abcdefghij.supabase.co", "tok-good", "/storage/v1/object/public/gid-demo-files/"
LIB = os.path.join(LIBS, "@supabase", "supabase-js", "dist", "umd", "supabase.js")
if not os.path.exists(LIB): print("SKIPPED: supabase-js is not in tests/.libs"); sys.exit(0)
fails = []
S = {"signs": [], "bad": [], "opened": [], "uploads": [], "patches": [], "private": True}


def check(ok, name):
    print(("PASS " if ok else "FAIL ") + name, flush=True)
    if not ok: fails.append(name)


def seed():
    js = 'global.window=global; require(process.argv[1]); process.stdout.write(JSON.stringify(window.GID.seed()))'
    db = json.loads(subprocess.check_output(["node", "-e", js, os.path.join(ROOT, "data.js")]))
    next(s for s in db["staff"] if s["id"] == "s30")["photo"] = URL + PUB + "2026-12-01/me-photo.jpg"
    return db


async def server(r):
    q = r.request; u = urlparse(q.url); h = q.headers
    cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*, authorization, x-gid-session, apikey, content-type, x-client-info, x-upsert, range, prefer, accept-profile, content-profile, cache-control", "access-control-allow-methods": "*"}
    async def js(o, st=200): await r.fulfill(status=st, headers=cors, content_type="application/json", body=json.dumps(o))
    if q.method == "OPTIONS": return await r.fulfill(status=204, headers=cors, body="")
    staff = h.get("x-gid-session") == TOK
    p = u.path
    if p.startswith(PUB):
        S["opened"].append("public")
        return await js({"error": "Bucket not found"}, 400) if S["private"] else await r.fulfill(headers=cors, content_type="image/png", body=img_bytes())
    if p == "/storage/v1/object/sign/gid-demo-files" and q.method == "POST":
        paths = json.loads(q.post_data)["paths"]; (S["signs"] if staff else S["bad"]).append(paths)
        return await js([{"path": x, "error": None if staff and "missing" not in x else "no access", "signedURL": "/object/sign/gid-demo-files/" + x + "?token=T1" if staff and "missing" not in x else None} for x in paths])
    if p.startswith("/storage/v1/object/sign/gid-demo-files/"):
        ok = parse_qs(u.query).get("token") == ["T1"]; S["opened"].append("signed" if ok else "refused")
        return await r.fulfill(status=200 if ok else 400, headers=cors, content_type="image/png", body=img_bytes())
    if p.startswith("/storage/v1/object/gid-demo-files/") and q.method == "POST":
        if not staff: return await js({"statusCode": "403", "error": "Unauthorized", "message": "new row violates row-level security policy"}, 400)
        S["uploads"].append(p); return await js({"Key": p, "Id": "1"})
    if p.startswith("/rest/v1/rpc/"):
        n = p.rsplit("/", 1)[1]
        return await js({"ok": True, "staff_id": "s30", "name": "Doc", "account_id": "a", "login": "0"} if n == "gid_session" else "active" if n == "device_beat" else {"ok": True})
    if p.startswith("/rest/v1/"):
        t = p.split("/rest/v1/")[1]
        if q.method == "PATCH": S["patches"].append((t, json.loads(q.post_data or "{}")))
        return await js(S["db"].get(t, []) if q.method == "GET" and parse_qs(u.query).get("offset", ["0"]) == ["0"] else [])
    return await js({"ok": False, "message": "not in this test"}, 404)


async def app_route(r):
    u = r.request.url
    if u.startswith(URL): return await server(r)
    if "supabase-js" in u: return await r.fulfill(path=LIB, content_type="text/javascript")
    if "/config.js" in u: return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon-test"};' % URL, content_type="text/javascript")
    return await base_route(r)


async def loaded(pg, sel): return await pg.evaluate("(s) => [...document.querySelectorAll(s)].map((i) => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 }))", sel)


async def main():
    S["db"] = seed(); errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, remembered_device=False, service_workers="block"); await ctx.route("**/*", app_route)
        await ctx.add_init_script("try{localStorage.setItem('gid-session','%s');localStorage.setItem('gid-ui',JSON.stringify({theme:'light',lang:'en'}))}catch(e){}" % TOK)
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.goto("http://localhost/index.html"); await pg.wait_for_selector(".rail", timeout=20000); await pg.wait_for_timeout(1500)
        me = await loaded(pg, 'img[src*="me-photo"]')
        check(bool(me) and all("/object/sign/" in x["src"] and x["ok"] for x in me), "a photo saved with the old public address opens through a short link (%d on screen)" % len(me))
        check(bool(S["signs"]) and not S["bad"], "the real Supabase library sends the staff session when asking for the link")
        # picture as a background, a PDF link, an outside picture, a missing file
        await pg.evaluate("""([a, b, c, d]) => { const x = document.createElement('div'); x.id = 'tst';
          x.innerHTML = `<i id="t1" style="background-image:url('${a}')"></i><a id="t2" href="${b}">PDF</a><i id="t3" style="background-image:url('${c}')"></i><img id="t4" src="${d}">`; document.body.appendChild(x); }""",
          [URL + PUB + "2026-12-01/bg.jpg", URL + PUB + "2026-12-01/dwg.pdf", "https://tiles.example.com/1.jpg", URL + PUB + "2026-12-01/missing.jpg"])
        await pg.wait_for_timeout(800)
        st = await pg.evaluate("['t1','t3'].map((i) => document.getElementById(i).getAttribute('style')).concat(document.getElementById('t2').getAttribute('href'))")
        check("/object/sign/gid-demo-files/2026-12-01/bg.jpg?token=" in st[0], "background photo gets a short link")
        check("https://tiles.example.com/1.jpg" in st[1], "outside pictures (map tiles) are left alone")
        check("/object/sign/gid-demo-files/2026-12-01/dwg.pdf?token=" in st[2], "a PDF link gets a short link")
        n = sum("missing.jpg" in x for l in S["signs"] for x in l)
        for k in range(5): await pg.evaluate("document.body.appendChild(document.createElement('img')).setAttribute('src','data:,')"); await pg.wait_for_timeout(80)
        check(n == 1 and sum("missing.jpg" in x for l in S["signs"] for x in l) == 1, "a missing file is not asked for again and again")
        await pg.evaluate("document.getElementById('tst').remove()")
        # upload a PDF on a draft drawing
        await pg.evaluate("location.hash = '#docs'"); await pg.wait_for_timeout(800)
        d = next(x for x in S["db"]["documents"] if x["status"] == "Draft")
        row = pg.locator("table.list tbody tr", has_text=d["doc_no"])
        if not await row.count(): await pg.locator(".tabs .tab", has_text="register").first.click(); await pg.wait_for_timeout(400)
        await row.first.click(); await pg.wait_for_timeout(500)
        await pg.locator("#modal .btn", has_text="PDF").filter(has_text="Upload").or_(pg.locator("#modal .btn", has_text="Replace PDF")).first.click(); await pg.wait_for_timeout(400)
        await pg.set_input_files("#mform input[type=file]", {"name": "plan.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-1.4\n%%EOF"}); await pg.wait_for_timeout(500)
        await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(1200)
        saved = [x.get("file_url", "") for t, x in S["patches"] if t == "documents"]
        check(len(S["uploads"]) == 1, "signed-in staff can upload (session sent with the file)")
        check(bool(saved) and saved[-1].startswith(URL + PUB) and "token" not in saved[-1], "the record keeps the lasting address, never the short link")
        # rules not changed yet (app live before the SQL): everything still opens
        S["private"] = False; await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(1500)
        check(all(x["ok"] for x in await loaded(pg, 'img[src*="me-photo"]')), "works before the database update too")
        check(not errs, "no page errors " + str(errs[:3])); await b.close()
    print("\n" + (str(len(fails)) + " failing" if fails else "all passed")); sys.exit(1 if fails else 0)

asyncio.run(main())
