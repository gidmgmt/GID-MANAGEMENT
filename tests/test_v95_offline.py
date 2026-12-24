"""v95 (decided by Jack): the app works with no internet.
A fake shared database (answered here, never the real Supabase) runs the app in staff-account mode. Checks:
  - the app opens offline from the copy on the phone, with the "Offline · showing data from" line;
  - a site report (old outbox), a progress save, a material request and a PM approval made offline wait on the phone,
    show on screen and in the "Waiting to send" chip, and are sent when the internet is back;
  - an approval whose step was changed by someone else meanwhile is NOT sent, and the person is told;
  - a change the server refuses stays as "Not sent: reason" and can be deleted.
Run: python3 tests/test_v95_offline.py
"""
import asyncio, json, os, re, subprocess, sys
from urllib.parse import urlparse
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, route as base_route, ROOT, remember_script
import threading, http.server, functools

SHOTS = os.path.join(ROOT, "tests", "shots-v95"); os.makedirs(SHOTS, exist_ok=True)
URL = "https://abcdefghij.supabase.co"
passes, fails = 0, []


def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)


def seed():
    js = 'global.window=global; require(process.argv[1]); process.stdout.write(JSON.stringify(window.GID.seed()))'
    return json.loads(subprocess.check_output(["node", "-e", js, os.path.join(ROOT, "data.js")]))


S = {"db": None, "down": False, "staff": "s04", "refuse": {}, "calls": []}
NAMES = {}
DIALOGS = []


def rows_match(row, filters):
    for op, c, v in filters:
        if op == "eq" and str(row.get(c)) != str(v): return False
        if op == "gt" and not str(row.get(c) or "") > str(v): return False
    return True


async def server(r):
    u = r.request.url
    if S["down"]:
        return await r.abort("internetdisconnected")
    path = urlparse(u).path
    body = json.loads(r.request.post_data or "{}")
    S["calls"].append(path)
    out = {"data": None, "error": None}
    if path.startswith("/rest/v1/rpc/"):
        n = path.rsplit("/", 1)[1]
        if n == "gid_session":
            out["data"] = {"ok": True, "staff_id": S["staff"], "name": NAMES.get(S["staff"], ""), "account_id": "acc-" + S["staff"], "login": "012000000"}
        elif n == "device_beat":
            out["data"] = "active"
        else:
            out["data"] = {"ok": True}
    elif not path.startswith("/rest/v1/"):  # storage, gid-files helper
        out = {"data": {}, "error": None, "ok": False, "message": "not in this test"}
    else:
        t = path.split("/rest/v1/", 1)[1]
        D = S["db"]; T = D.setdefault(t, [])
        op, f = body.get("op"), body.get("filters") or []
        if op in ("insert", "upsert") and t in S["refuse"]:
            out["error"] = {"message": S["refuse"][t]}
        elif op in ("insert", "upsert"):
            new = body.get("body") or []
            if op == "insert" and any(x.get("id") == y.get("id") for x in new for y in T):
                out["error"] = {"message": 'duplicate key value violates unique constraint "%s_pkey"' % t, "code": "23505"}
            else:
                T.extend(new); out["data"] = new
        elif op == "update":
            for x in T:
                if rows_match(x, f): x.update(body.get("body") or {})
            out["data"] = []
        elif op == "delete":
            D[t] = [x for x in T if not rows_match(x, f)]; out["data"] = []
        else:
            out["data"] = [x for x in T if rows_match(x, f)]
    await r.fulfill(status=200, content_type="application/json", body=json.dumps(out))


async def app_route(r):
    u = r.request.url
    if u.startswith(URL):
        return await server(r)
    if "supabase-js" in u:  # the library is kept by the service worker on a real phone: always served here
        return await r.fulfill(path=os.path.join(ROOT, "tests", "fake_supabase_v95.js"), content_type="text/javascript")
    if u.endswith("/config.js") or "/config.js?" in u:
        return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon-test"};' % URL, content_type="text/javascript")
    return await base_route(r)


async def page(b, errs, user, phone):
    S["staff"] = user
    ctx = await new_context(b, phone=phone, remembered_device=False)
    await ctx.route("**/*", app_route)
    await ctx.add_init_script("try{localStorage.setItem('gid-session','tok-%s');if(!localStorage.getItem('gid-ui'))localStorage.setItem('gid-ui',JSON.stringify({theme:'light',lang:'en'}))}catch(e){}" % user)
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{user}: {str(e)[:200]}"))
    def _dlg(d):
        DIALOGS.append(d.message); asyncio.ensure_future(d.accept())
    pg.on("dialog", _dlg)
    await pg.goto("http://localhost/index.html")
    await pg.wait_for_selector(".rail", timeout=20000)
    await pg.wait_for_timeout(5000)  # the copy for no-internet use is written 4 s after the data loads
    return ctx, pg


async def offline(ctx, pg, on=True):
    S["down"] = on
    await ctx.set_offline(on)


async def snap_ok(pg, sid):
    return await pg.evaluate("""(sid) => new Promise((res) => { const r = indexedDB.open('gid-offline', 1);
      r.onsuccess = () => { try { const q = r.result.transaction('snap').objectStore('snap').get('snap:' + sid); q.onsuccess = () => res(!!(q.result && q.result.staff_id === sid && q.result.data && q.result.data.requests.length)); q.onerror = () => res(false); } catch (e) { res(false); } };
      r.onerror = () => res(false); })""", sid)


async def local(pg, expr):
    return await pg.evaluate("() => { const out = {}; return (" + expr + "); }")


async def chip(pg):
    q = pg.locator(".queue")
    return (await q.inner_text()) if await q.count() else ""


async def toasts(pg):
    return " ".join(await pg.locator(".toast").all_inner_texts())


async def close_all(pg):
    for _ in range(4):
        if not await pg.locator("#modal").count(): return
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(250)


def srv(t, rid):
    return next((x for x in S["db"].get(t, []) if x.get("id") == rid), None)


def pp_today():
    return subprocess.check_output(["node", "-e", "process.stdout.write(new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Phnom_Penh'}))"]).decode()


async def sunday(pg):
    return await pg.evaluate("(() => { const s = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Phnom_Penh'}).format(new Date()); const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + (7 - d.getUTCDay()) % 7); return d.toISOString().slice(0, 10); })()")


async def approve(pg, ref):
    await close_all(pg)
    await pg.evaluate("location.hash = '#requests'"); await pg.wait_for_timeout(400)
    tab = pg.locator(".tabs .tab", has_text="All requests")
    if await tab.count(): await tab.first.click(); await pg.wait_for_timeout(250)
    await pg.locator("table.list tbody tr", has_text=ref).first.click(); await pg.wait_for_timeout(400)
    await pg.locator("#modal .form-actions .btn", has_text="Approve").first.click(); await pg.wait_for_timeout(400)
    await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(700)


async def material(pg, note):
    await close_all(pg)
    await pg.evaluate("location.hash = '#requests'"); await pg.wait_for_timeout(400)
    await pg.locator(".main .btn:visible", has_text="New request").first.click(); await pg.wait_for_timeout(400)
    await pg.locator("#modal .typebtn", has_text="Material").click(); await pg.wait_for_timeout(400)
    await pg.fill("#mr-n", note)
    sel = pg.locator('#modal select[data-k="item_id"]').first
    await sel.select_option(await sel.locator("option").nth(1).get_attribute("value")); await pg.wait_for_timeout(250)
    await pg.locator('#modal input[data-k="qty"]').first.fill("4")
    await pg.click("#mr-go"); await pg.wait_for_timeout(900)
    await close_all(pg)


async def part_pm(b, errs):
    tag = "PM s04"
    ctx, pg = await page(b, errs, "s04", phone=False)
    check(await snap_ok(pg, "s04"), f"{tag}: last data kept on the phone after loading")
    check(await pg.locator(".offbar").count() == 0, f"{tag}: no offline line while online")
    # ---- no internet: open the app again
    await offline(ctx, pg)
    await pg.reload(); await pg.wait_for_selector(".rail", timeout=20000); await pg.wait_for_timeout(600)
    bar = (await pg.locator(".offbar").inner_text()) if await pg.locator(".offbar").count() else ""
    check("Offline · showing data from" in bar, f"{tag}: opens offline with the banner ({bar!r})")
    check(await local(pg, "document.querySelector('.who') && document.querySelector('.who').textContent.includes('" + NAMES["s04"] + "')"), f"{tag}: still signed in as the same person")
    await pg.evaluate("location.hash = '#requests'"); await pg.wait_for_timeout(400)
    await pg.locator(".tabs .tab", has_text="All requests").first.click(); await pg.wait_for_timeout(250)
    check(await pg.locator(".main", has_text="REQ-0002").count() > 0, f"{tag}: requests readable offline")
    # ---- PM approvals offline (REQ-0002 stays free, REQ-0009 will be decided by the MD meanwhile)
    await approve(pg, "REQ-0002")
    await approve(pg, "REQ-0009")
    c = await chip(pg)
    check("Waiting to send · 2" in c, f"{tag}: chip counts the two approvals ({c!r})")
    # ---- material request offline
    await material(pg, "Offline order v95")
    c = await chip(pg)
    check("Waiting to send · 3" in c, f"{tag}: material request waits too ({c!r})")
    await pg.evaluate("location.hash = '#requests'"); await pg.wait_for_timeout(400)
    tab = pg.locator(".tabs .tab", has_text="All requests")
    if await tab.count(): await tab.first.click(); await pg.wait_for_timeout(250)
    check(await pg.locator(".main", has_text="Offline order v95").count() + await pg.locator(".main table.list", has_text="Material").count() > 0, f"{tag}: the new request shows on screen")
    # ---- progress offline (project p2)
    await close_all(pg)
    await pg.evaluate("location.hash = '#projects/p2'"); await pg.wait_for_timeout(600)
    await pg.locator(".phub-acts .btn", has_text=re.compile(r"^\s*Progress\s*$")).first.click()
    await pg.wait_for_selector("#modal .pgw"); await pg.wait_for_timeout(200)
    v0 = await pg.locator("#modal .pgw-in").evaluate_all("els => els.map(e => Number(e.value))")
    await pg.locator("#modal .pgw-row").nth(1).locator(".pgw-b[data-d='5']").click(); await pg.wait_for_timeout(150)
    v1 = await pg.locator("#modal .pgw-in").evaluate_all("els => els.map(e => Number(e.value))")
    await pg.locator("#pgw-save").click(); await pg.wait_for_timeout(900)
    check(await pg.locator("#modal .pgw").count() == 0, f"{tag}: progress window closes after Save offline")
    c = await chip(pg)
    check(re.search(r"Waiting to send · [4-9]", c) is not None, f"{tag}: progress waits too ({c!r})")
    await pg.screenshot(path=f"{SHOTS}/pm-offline-desktop.png")
    # the list
    await pg.locator(".queue .q-open").click(); await pg.wait_for_timeout(400)
    lst = await pg.locator("#modal .q-list").inner_text()
    check("REQ-0002" in lst and "Progress" in lst, f"{tag}: Waiting to send list names the changes ({lst[:160]!r})")
    await close_all(pg)
    # nothing reached the server
    check(srv("requests", "r2")["step_index"] == 0, f"{tag}: nothing sent while offline")
    # ---- meanwhile the MD approves REQ-0009 on his own phone
    r9 = srv("requests", "r9"); r9["step_index"] = 1; r9["history"] = (r9.get("history") or []) + [{"at": "2026-12-21T02:00:00Z", "by": "s01", "action": "Approved", "note": ""}]
    md = NAMES["s01"]
    # ---- internet back
    await offline(ctx, pg, False)
    await pg.wait_for_timeout(7000)
    r2 = srv("requests", "r2")
    check(r2["step_index"] == 1 and any(h.get("by") == "s04" for h in r2.get("history") or []), f"{tag}: offline approval sent ({r2['step_index']})")
    r9 = srv("requests", "r9")
    check(r9["step_index"] == 1 and not any(h.get("by") == "s04" for h in r9.get("history") or []), f"{tag}: approval of a request decided meanwhile NOT sent ({[h.get('by') for h in r9.get('history') or []]})")
    notes = [n for n in S["db"].get("notifications", []) if n.get("to_id") == "s04" and "offline approval was not sent" in (n.get("body") or "")]
    check(notes and md in notes[0]["body"], f"{tag}: told 'Already decided by {md}' ({notes[0]['body'] if notes else None})")
    leak = [n for n in S["db"].get("notifications", []) if n.get("record_id") == "r9" and n.get("actor_id") == "s04" and n.get("to_id") != "s04"]
    check(not leak, f"{tag}: no alerts sent for the dropped approval ({len(leak)})")
    mr = [x for x in S["db"].get("requests", []) if "Offline order v95" in json.dumps(x)]
    check(len(mr) == 1 and mr[0].get("type") == "Material", f"{tag}: offline material request sent once ({len(mr)})")
    we = await sunday(pg)
    ps = srv("progress_snapshots", f"ps-p2-{we}")
    check(ps is not None, f"{tag}: offline progress row sent (ps-p2-{we})")
    p2 = srv("projects", "p2")
    check(p2 and v1 != v0, f"{tag}: progress values changed on screen ({v0} → {v1})")
    c = await chip(pg)
    check(c == "", f"{tag}: chip gone after sending ({c!r})")
    check(await pg.locator(".offbar").count() == 0, f"{tag}: offline line gone")
    # ---- a change the server refuses stays as Not sent, with Delete
    S["refuse"]["requests"] = "new row violates row-level security policy for table requests"
    await offline(ctx, pg)
    await pg.wait_for_timeout(300)
    await material(pg, "Refused order v95")
    await offline(ctx, pg, False)
    await pg.wait_for_timeout(6000)
    c = await chip(pg)
    check("Not sent · 1" in c, f"{tag}: refused change shown as Not sent ({c!r})")
    await pg.locator(".queue .q-open").click(); await pg.wait_for_timeout(400)
    lst = await pg.locator("#modal .q-list").inner_text()
    check("Not sent:" in lst and "row-level security" in lst, f"{tag}: the list shows the reason ({lst[:200]!r})")
    await pg.locator("#modal .q-row.bad .btn", has_text="Delete").first.click(); await pg.wait_for_timeout(1200)
    check(await chip(pg) == "", f"{tag}: Delete removes it from the phone")
    S["refuse"].clear()
    # ---- sign out with a change still waiting: warned, then the phone copy and the queue are deleted
    await offline(ctx, pg)
    await material(pg, "Left behind v95")
    DIALOGS.clear()
    await pg.click("#who"); await pg.wait_for_timeout(300)
    await pg.locator("#modal .btn", has_text="Sign out").first.click(); await pg.wait_for_timeout(2500)
    check(any("not sent yet" in m for m in DIALOGS), f"{tag}: sign out warns about unsent changes ({DIALOGS})")
    left = await pg.evaluate("""() => new Promise((res) => { const r = indexedDB.open('gid-offline', 1);
      r.onsuccess = () => { const t = r.result.transaction(['wq', 'snap']); const a = t.objectStore('wq').getAll(), k = t.objectStore('snap').getAllKeys();
        t.oncomplete = () => res([a.result.filter((x) => x.by === 's04').length, k.result.length, localStorage.getItem('gid-off-who')]); }; r.onerror = () => res(null); })""")
    check(left == [0, 0, None], f"{tag}: sign out deletes the waiting changes and the data copy ({left})")
    await offline(ctx, pg, False)
    await ctx.close()


async def part_site(b, errs):
    tag = "site s10 phone"
    today = pp_today()
    S["db"]["daily_reports"] = [x for x in S["db"]["daily_reports"] if not (x.get("author_id") == "s10" and x.get("report_date") == today)]
    ctx, pg = await page(b, errs, "s10", phone=True)
    await pg.evaluate("localStorage.setItem('gid-outbox', JSON.stringify([{qid:'x11', t:'daily_reports', row:{id:'other-11', kind:'Site', session:'Morning', author_id:'s11', project_id:'p1', report_date:'2026-12-01'}, photos:[], summary:'Secret report of s11', label:'Secret report of s11', at:'2026-12-01T01:00:00Z', by:'s11'}]))")
    await offline(ctx, pg)
    await pg.reload(); await pg.wait_for_selector(".rail", timeout=20000); await pg.wait_for_timeout(600)
    ob = pg.locator(".offbar")
    box = await ob.bounding_box() if await ob.count() else None
    check(box and box["height"] >= 40 and box["y"] >= 0, f"{tag}: offline line visible, >= 40 px ({box})")
    sw = await pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
    check(sw[0] <= sw[1], f"{tag}: no sideways scroll offline {sw}")
    await pg.screenshot(path=f"{SHOTS}/site-offline-phone.png")
    await pg.evaluate("location.hash = '#daily'"); await pg.wait_for_timeout(500)
    await pg.locator(".main .btn.primary", has_text="Site report").first.click(); await pg.wait_for_timeout(1500)
    await pg.click("#modal .sessions button:has-text('Morning')"); await pg.wait_for_timeout(300)
    await pg.fill('#modal [data-f="plan"]', "Offline plan v95")
    await pg.fill('#modal [data-f="manpower"]', "8")
    if await pg.locator('#sd-loc [data-f="loc_note"]').count():
        await pg.fill('#sd-loc [data-f="loc_note"]', "Testing away")
    await pg.click("#sd-go"); await pg.wait_for_timeout(1200)
    c = await chip(pg)
    check("Waiting to send · 1" in c and "Secret" not in c, f"{tag}: site report waits on the phone, another person's report not shown ({c!r})")
    qb = await pg.locator(".queue .q-open").bounding_box()
    check(qb and qb["height"] >= 40, f"{tag}: chip tap area >= 40 px ({qb})")
    await pg.screenshot(path=f"{SHOTS}/site-queue-phone.png")
    # Khmer + dark: banner and chip translated
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))")
    await pg.reload(); await pg.wait_for_selector(".rail", timeout=20000); await pg.wait_for_timeout(800)
    km = (await pg.locator(".offbar").inner_text()) if await pg.locator(".offbar").count() else ""
    kc = await chip(pg)
    check("ក្រៅបណ្តាញ" in km and "រង់ចាំផ្ញើ" in kc, f"{tag}: Khmer banner and chip ({km!r} / {kc[:40]!r})")
    await pg.screenshot(path=f"{SHOTS}/site-offline-phone-km-dark.png")
    await offline(ctx, pg, False)
    await pg.wait_for_timeout(7000)
    sent = [x for x in S["db"]["daily_reports"] if x.get("author_id") == "s10" and x.get("plan") == "Offline plan v95"]
    check(len(sent) == 1, f"{tag}: site report sent when online ({len(sent)})")
    check(await chip(pg) == "", f"{tag}: chip gone")
    await ctx.close()


class _H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/config.js") or self.path.startswith("/splash-particles.js"):
            b = b'window.GID_CONFIG={SUPABASE_URL:"",SUPABASE_ANON_KEY:""};' if "config" in self.path else b""
            self.send_response(200); self.send_header("Content-Type", "text/javascript"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
            return
        return super().do_GET()

    def log_message(self, *a):
        pass


async def part_sw(b, errs):
    """the service worker (real browser, real local web server, demo mode): the app opens with no internet from its copy"""
    tag = "service worker"
    hs = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_H, directory=ROOT))
    threading.Thread(target=hs.serve_forever, daemon=True).start()
    base = "http://localhost:%d/" % hs.server_address[1]
    ctx = await b.new_context(viewport={"width": 390, "height": 844})
    await ctx.route(lambda u: not u.startswith(base), lambda r: asyncio.ensure_future(r.abort()))  # nothing leaves the machine
    await ctx.add_init_script(remember_script())
    await ctx.add_init_script("window.GID_TEST_SW = true; window.GID_MEDAL_START = '2999-01-01';")
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"sw: {str(e)[:200]}"))
    await pg.goto(base + "index.html"); await pg.wait_for_selector(".rail", timeout=20000)
    ok = await pg.evaluate("navigator.serviceWorker.ready.then(() => true, () => false)")
    await pg.wait_for_timeout(1500)
    keys = await pg.evaluate("caches.keys()")
    check(ok and any(k.startswith("gid-shell-") for k in keys), f"{tag}: installed with a versioned cache ({keys})")
    urls = await pg.evaluate("(async () => { const out = []; for (const k of await caches.keys()) { const c = await caches.open(k); (await c.keys()).forEach((r) => out.push(r.url)); } return out; })()")
    check(any("app.js?v=" in u for u in urls) and not any("supabase" in u or "version.json" in u for u in urls), f"{tag}: app files kept, no data or version.json ({len(urls)} files)")
    await ctx.set_offline(True)
    await pg.reload(); 
    try:
        await pg.wait_for_selector(".rail", timeout=15000); opened = True
    except Exception:
        opened = False
    check(opened, f"{tag}: the app opens with no internet")
    await ctx.close(); hs.shutdown()


async def part_money(b, errs):
    tag = "MD s01 money step"
    ctx, pg = await page(b, errs, "s01", phone=False)
    await offline(ctx, pg)
    await pg.reload()
    await pg.wait_for_selector(".rail", timeout=20000); await pg.wait_for_timeout(600)
    await pg.evaluate("location.hash = '#requests'"); await pg.wait_for_timeout(400)
    await pg.locator(".tabs .tab", has_text="All requests").first.click(); await pg.wait_for_timeout(250)
    await pg.locator("table.list tbody tr", has_text="REQ-0008").first.click(); await pg.wait_for_timeout(400)
    await pg.locator("#modal .form-actions .btn", has_text="Check stock and order").first.click(); await pg.wait_for_timeout(500)
    t = await toasts(pg)
    check("Needs internet for this step" in t and await pg.locator("#modal .pw-fs").count() == 0, f"{tag}: Check stock and order refused offline ({t[:80]!r})")
    check(await chip(pg) == "", f"{tag}: nothing queued")
    await offline(ctx, pg, False)
    await ctx.close()


async def main():
    S["db"] = seed()
    for s in S["db"]["staff"]: NAMES[s["id"]] = s["name"]
    r9 = dict(srv("requests", "r2")); r9.update({"id": "r9", "ref_no": "REQ-0009", "title": "Second offline test", "history": []})
    S["db"]["requests"].append(r9)
    r8 = dict(srv("requests", "r2")); r8.update({"id": "r8", "ref_no": "REQ-0008", "title": "Money step offline", "step_index": 2, "history": []})
    S["db"]["requests"].append(r8)
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        await part_pm(b, errs)
        await part_site(b, errs)
        await part_money(b, errs)
        await part_sw(b, errs)
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

if __name__ == "__main__": asyncio.run(main())
