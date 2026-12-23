"""v109 GID Chat speed: own message / sticker / reaction show at once (pending clock, even with a slow server), a failed send
can be retried, a poll with no change touches nothing, a new message adds one bubble (photos and the typing box are kept),
room open / switch, typing and the emoji / sticker panels are quick. Prints timings (ms).
Run from the repo root:  python3 tests/test_v109_chat_speed.py   (exit code 1 if anything fails)
Local mode only (tests/harness.py). window.GID_TEST_CHAT_LAG (ms) makes the pretend server slow; window.GID_TEST_CHAT_FEED
(list of rows) plays the part of new messages read from the server; window.GID_TEST_CHAT_FAIL makes the next send fail.
GID_V109_BASE=/path/app.js measures another app.js (only prints the timings, no checks)."""
import asyncio, os, sys, json, subprocess
from datetime import datetime, timezone
from urllib.parse import urlparse
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, img_bytes, ROOT, route as base_route

BASE = os.environ.get("GID_V109_BASE", "")
RID, RID2 = "cr-p1", "cr-d-s01-s03"
LAG = 700
passes, fails, times = 0, [], {}


def check(ok, name):
    global passes
    if BASE: return
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)


def t(name, ms):
    times[name] = round(ms, 1); print(f"TIME {name}: {ms:.0f} ms")


# waits (inside the page) until fn() is true; gives the time since t0 in ms (-1 after `max` ms)
WAIT = """window.__wait = (fn, t0, max) => new Promise((ok) => { const go = () => { let v = false; try { v = fn(); } catch (e) {}
  if (v) return ok(performance.now() - t0); if (performance.now() - t0 > (max || 6000)) return ok(-1); requestAnimationFrame(go); }; go(); });"""


async def main_local():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, phone=True, has_touch=True, is_mobile=True)
        if BASE:
            async def base(r): await r.fulfill(path=BASE, content_type="text/javascript")
            await ctx.route("**/app.js*", base)
        await ctx.add_init_script(WAIT + f"window.GID_TEST_CHAT_LAG = {LAG};")
        pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await login(pg, "s03", "chat")
        await pg.wait_for_selector("#chat-rows .cl-row")
        await pg.wait_for_timeout(600)

        # ---- open a room from the list ----
        ms = await pg.evaluate(f"""() => {{ const t0 = performance.now(); document.querySelector('#chat-rows [data-room="{RID}"]').click();
          return window.__wait(() => document.querySelector('#chat-room[data-room="{RID}"] #chat-msgs .cm'), t0); }}""")
        t("open room from list", ms)
        await pg.wait_for_timeout(500)

        # ---- send text with a slow server ----
        await pg.fill("#chat-in", "Speed test one")
        ms = await pg.evaluate("""() => { const t0 = performance.now(); document.querySelector('#chat-send').click();
          return window.__wait(() => [...document.querySelectorAll('#chat-msgs .cm.me .cm-tx')].some((x) => x.textContent.includes('Speed test one')), t0); }""")
        t("send text -> bubble visible", ms)
        check(0 <= ms < 300, f"own message shows before the server answers ({ms:.0f} ms, server {LAG} ms)")
        pend = await pg.evaluate("""() => { const b = [...document.querySelectorAll('#chat-msgs .cm.me')].pop(); return !!b && b.classList.contains('pend') && !!b.querySelector('.cm-k.wait'); }""")
        check(pend, "the new bubble shows the waiting clock until the server answers")
        ms = await pg.evaluate("""() => window.__wait(() => { const b = [...document.querySelectorAll('#chat-msgs .cm.me')].pop(); return b && !b.classList.contains('pend') && b.querySelector('.cm-k:not(.wait)'); }, performance.now())""")
        check(ms >= 0, "after the server answers the clock turns into the sent tick")
        await pg.wait_for_timeout(300)
        saved = await pg.evaluate(f"(() => {{ const d = JSON.parse(localStorage.getItem('gid-demo-v6')); return d.chat_messages.filter((m) => m.room_id === '{RID}' && m.body === 'Speed test one').length; }})()")
        check(saved == 1, f"message saved once ({saved})")
        dom = await pg.evaluate("[...document.querySelectorAll('#chat-msgs .cm-tx')].filter((x) => x.textContent.includes('Speed test one')).length")
        check(dom == 1, f"message shown once ({dom})")

        # ---- a failed send: Retry ----
        if not BASE:
            await pg.evaluate("window.GID_TEST_CHAT_FAIL = 1")
            await pg.fill("#chat-in", "Speed test fail")
            await pg.click("#chat-send"); await pg.wait_for_timeout(LAG + 400)
            failed = await pg.evaluate("""() => { const b = [...document.querySelectorAll('#chat-msgs .cm.me')].pop(); return !!b && b.classList.contains('fail') && !!b.querySelector('[data-retry]'); }""")
            check(failed, "a send that fails is marked Not sent with Retry")
            await pg.click("#chat-msgs [data-retry]"); await pg.wait_for_timeout(LAG + 500)
            ok = await pg.evaluate("""() => { const b = [...document.querySelectorAll('#chat-msgs .cm.me')].pop(); return !!b && !b.classList.contains('fail') && !b.classList.contains('pend') && b.textContent.includes('Speed test fail'); }""")
            check(ok, "Retry sends it")
            saved = await pg.evaluate(f"(() => {{ const d = JSON.parse(localStorage.getItem('gid-demo-v6')); return d.chat_messages.filter((m) => m.room_id === '{RID}' && m.body === 'Speed test fail').length; }})()")
            check(saved == 1, f"retried message saved once ({saved})")

        # ---- emoji panel (first open loads the list) and sticker panel ----
        ms = await pg.evaluate("""() => { const t0 = performance.now(); document.querySelector('#chat-emo').click(); return window.__wait(() => document.querySelector('#chat-ep .ep-e'), t0, 9000); }""")
        t("emoji panel first open", ms)
        await pg.evaluate("document.querySelector('#chat-ep [data-epx]').click()"); await pg.wait_for_timeout(200)
        ms = await pg.evaluate("""() => { const t0 = performance.now(); document.querySelector('#chat-emo').click(); return window.__wait(() => document.querySelector('#chat-ep .ep-e'), t0); }""")
        t("emoji panel second open", ms)
        check(0 <= ms < 150, f"emoji panel opens at once after the first time ({ms:.0f} ms)")
        ms = await pg.evaluate("""() => { const t0 = performance.now(); document.querySelector('#chat-ep [data-ept="stk"]').click(); return window.__wait(() => document.querySelector('#chat-ep .ep-s'), t0); }""")
        t("sticker tab open", ms)
        check(0 <= ms < 150, f"sticker panel opens at once ({ms:.0f} ms)")

        # ---- sticker ----
        n0 = await pg.locator("#chat-msgs .cb.stk").count()
        ms = await pg.evaluate("""(n0) => { const t0 = performance.now(); document.querySelector('#chat-ep [data-stk]').click();
          return window.__wait(() => document.querySelectorAll('#chat-msgs .cb.stk').length > n0, t0); }""", n0)
        t("sticker tap -> visible", ms)
        check(0 <= ms < 300, f"sticker shows at once ({ms:.0f} ms)")
        await pg.evaluate("document.querySelector('#chat-ep [data-epx]').click()"); await pg.wait_for_timeout(LAG + 400)

        # ---- reaction ----
        mid = await pg.evaluate("""() => { const b = [...document.querySelectorAll('#chat-msgs .cm.them')].pop(); return b ? b.dataset.mid : ''; }""")
        await pg.evaluate(f"""() => {{ const c = document.querySelector('.cm[data-mid="{mid}"] .cb'); c.dispatchEvent(new MouseEvent('contextmenu', {{ bubbles: true, cancelable: true, clientX: 50, clientY: 50 }})); }}""")
        await pg.wait_for_selector("#cm-pop [data-rq]")
        ms = await pg.evaluate(f"""() => {{ const t0 = performance.now(); document.querySelector('#cm-pop [data-rq="💪"]').click();
          return window.__wait(() => [...document.querySelectorAll('.cm[data-mid="{mid}"] .rx.me')].some((x) => x.dataset.e === '💪'), t0); }}""")
        t("reaction tap -> chip", ms)
        check(0 <= ms < 300, f"reaction chip shows at once ({ms:.0f} ms)")
        await pg.wait_for_timeout(LAG + 300)
        rx = await pg.evaluate(f"(() => {{ const d = JSON.parse(localStorage.getItem('gid-demo-v6')); return (d.chat_reactions || []).filter((x) => x.message_id === '{mid}' && x.staff_id === 's03' && x.emoji === '💪' && !x.removed_at).length; }})()")
        check(rx == 1, f"reaction saved ({rx})")
        ms = await pg.evaluate(f"""() => {{ const t0 = performance.now(); const c = [...document.querySelectorAll('.cm[data-mid="{mid}"] .rx.me')].find((x) => x.dataset.e === '💪'); c.click();
          return window.__wait(() => ![...document.querySelectorAll('.cm[data-mid="{mid}"] .rx.me')].some((x) => x.dataset.e === '💪'), t0); }}""")
        t("reaction off -> chip gone", ms)
        check(0 <= ms < 300, f"taking a reaction off shows at once ({ms:.0f} ms)")
        await pg.wait_for_timeout(LAG + 300)

        # ---- a photo in the room (to see it is not loaded again) ----
        await pg.set_input_files("#chat-ph", files=[{"name": "p.png", "mimeType": "image/png", "buffer": img_bytes()}])
        await pg.wait_for_selector("#chat-msgs .cm-img img", timeout=8000); await pg.wait_for_timeout(LAG + 500)

        # ---- idle: polls with no change, then two new messages from another person ----
        await pg.evaluate("""() => { const box = document.querySelector('#chat-msgs'); window.__rm = 0; window.__add = 0; window.__app = 0;
          window.__mo = new MutationObserver((l) => l.forEach((r) => { r.removedNodes.forEach((n) => { if (n.nodeType === 1) window.__rm++; }); r.addedNodes.forEach((n) => { if (n.nodeType === 1) window.__add++; }); }));
          window.__mo.observe(box, { childList: true });
          window.__mo2 = new MutationObserver(() => window.__app++); window.__mo2.observe(document.querySelector('#app'), { childList: true });
          window.__img = [...document.querySelectorAll('#chat-msgs .cm-img img')].pop(); window.__ta = document.querySelector('#chat-in'); window.__box = box; }""")
        await pg.wait_for_timeout(9000)
        idle = await pg.evaluate("({ rm: window.__rm, add: window.__add, app: window.__app })")
        print("IDLE 9 s:", idle)
        t("idle 9 s: bubbles removed", idle["rm"]); t("idle 9 s: full page redraws", idle["app"])
        check(idle["rm"] == 0 and idle["add"] == 0 and idle["app"] == 0, "polls with no change touch nothing")
        # typing while a message comes in
        await pg.click("#chat-in"); await pg.type("#chat-in", "half typed", delay=20)
        feed = """(n) => { const now = new Date().toISOString(); window.GID_TEST_CHAT_FEED = (window.GID_TEST_CHAT_FEED || []).concat([{ id: 'feed-' + n + '-' + Date.now(), created_at: now, room_id: '%s', sender_id: 's01', kind: 'text', body: 'Incoming ' + n, attachments: [], record: null, mentions: [], edited_at: null, removed_at: null }]); }""" % RID
        await pg.evaluate(feed, 1)
        ms = await pg.evaluate("() => window.__wait(() => [...document.querySelectorAll('#chat-msgs .cm-tx')].some((x) => x.textContent.includes('Incoming 1')), performance.now(), 9000)")
        t("incoming message shown after (poll wait)", ms)
        await pg.type("#chat-in", " more", delay=20)
        await pg.evaluate(feed, 2)
        await pg.evaluate("() => window.__wait(() => [...document.querySelectorAll('#chat-msgs .cm-tx')].some((x) => x.textContent.includes('Incoming 2')), performance.now(), 9000)")
        st = await pg.evaluate("""() => ({ rm: window.__rm, add: window.__add, app: window.__app, img: !!window.__img && window.__img.isConnected, ta: window.__ta === document.querySelector('#chat-in') && document.activeElement === window.__ta,
          val: document.querySelector('#chat-in').value, box: window.__box === document.querySelector('#chat-msgs') })""")
        print("TWO NEW MESSAGES:", st)
        t("2 incoming: bubbles removed", st["rm"]); t("2 incoming: full page redraws", st["app"])
        check(st["rm"] == 0 and st["app"] == 0 and st["add"] <= 3, f"two new messages add only their bubbles ({st})")
        check(st["img"], "the photo above is not loaded again")
        check(st["ta"] and st["val"] == "half typed more", "the typing box keeps focus and text")

        # ---- typing cost (30 keystrokes) ----
        ms = await pg.evaluate("""() => { const ta = document.querySelector('#chat-in'); ta.value = ''; const t0 = performance.now();
          for (let i = 0; i < 30; i++) { ta.value += 'x'; ta.dispatchEvent(new Event('input', { bubbles: true })); } return performance.now() - t0; }""")
        t("30 keystrokes (handler time)", ms)
        await pg.fill("#chat-in", "")

        # ---- switch rooms ----
        ms = await pg.evaluate(f"""() => {{ const t0 = performance.now(); location.hash = '#chat/{RID2}';
          return window.__wait(() => document.querySelector('#chat-room[data-room="{RID2}"] #chat-msgs .cm'), t0); }}""")
        t("switch room (hash)", ms)
        ms = await pg.evaluate(f"""() => {{ const t0 = performance.now(); location.hash = '#chat/{RID}';
          return window.__wait(() => document.querySelector('#chat-room[data-room="{RID}"] #chat-msgs .cm'), t0); }}""")
        t("switch back", ms)
        await pg.wait_for_timeout(400)
        end = await pg.evaluate("(() => { const b = document.querySelector('#chat-msgs'); return b.scrollHeight - b.scrollTop - b.clientHeight; })()")
        check(end < 60, f"room opens at the newest message ({end:.0f} px from the end)")

        # ---- desktop + dark: no sideways scroll ----
        if not BASE:
            await pg.set_viewport_size({"width": 1280, "height": 800}); await pg.wait_for_timeout(300)
            w = await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
            check(w, "desktop: no sideways scroll")
            await pg.set_viewport_size({"width": 390, "height": 844})
            await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector("#chat-in"); await pg.wait_for_timeout(500)
            w = await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
            check(w, "phone Khmer dark: no sideways scroll")
            await pg.screenshot(path="/tmp/v109-km-dark.png")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()

# ================= shared database mode (a pretend server answered here, with a delay; never the real Supabase) =================
URL = "https://abcdefghij.supabase.co"
SLOW = 0.45  # seconds per server answer
FAKE_JS = r"""(function () { window.supabase = { createClient: function (url, key, opts) {
  var f = (opts && opts.global && opts.global.fetch) || fetch.bind(window);
  function call(path, body) { return f(url + path, { method: "POST", headers: { "content-type": "application/json", apikey: key }, body: JSON.stringify(body || {}) })
    .then(function (r) { return r.json(); }).then(function (j) { return { data: j.data === undefined ? null : j.data, error: j.error || null, status: j.error ? 400 : 200 }; },
      function () { return { data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 }; }); }
  function q(t) { var st = { op: "select", cols: "*", filters: [], body: null, order: null, asc: true, limit: null }, p = {};
    ["eq", "neq", "gt", "gte", "lt", "in", "is"].forEach(function (k) { p[k] = function (c, v) { st.filters.push([k, c, v]); return p; }; });
    p.or = function (x) { st.filters.push(["or", x]); return p; };
    p.select = function (c) { if (st.op === "select") st.cols = c || "*"; return p; };
    p.limit = function (n) { st.limit = n; return p; }; p.range = function () { return p; }; p.order = function (c, o) { st.order = c; st.asc = !(o && o.ascending === false); return p; };
    p.insert = function (r) { st.op = "insert"; st.body = Array.isArray(r) ? r : [r]; return p; };
    p.upsert = function (r) { st.op = "upsert"; st.body = Array.isArray(r) ? r : [r]; return p; };
    p.update = function (b) { st.op = "update"; st.body = b; return p; }; p["delete"] = function () { st.op = "delete"; return p; };
    p.then = function (a, b) { return call("/rest/v1/" + t, st).then(a, b); }; return p; }
  return { from: q, rpc: function (n, a) { return call("/rest/v1/rpc/" + n, a || {}); },
    storage: { from: function () { return { upload: function () { return Promise.resolve({ data: {}, error: null }); }, getPublicUrl: function (x) { return { data: { publicUrl: "https://example.invalid/" + x } }; } }; } } };
} }; })();"""
SV = {"db": None, "calls": []}


def iso(x):
    try: return datetime.fromisoformat(str(x).strip('"').replace("Z", "+00:00"))
    except Exception: return None


def test1(row, op, c, v):
    a = row.get(c)
    if op == "eq": return str(a) == str(v)
    if op == "neq": return str(a) != str(v)
    if op == "is": return a is None if v in (None, "null") else a == v
    if op == "in": return a in (v or [])
    if op in ("gt", "gte", "lt"):
        da, dv = iso(a), iso(v)
        if da is None or dv is None: return False
        return da > dv if op == "gt" else da >= dv if op == "gte" else da < dv
    return True


def match(row, filters):
    for f in filters:
        if f[0] == "or":
            ok = False
            for part in f[1].split(","):
                c, op, v = part.split(".", 2)
                if test1(row, op, c, v): ok = True; break
            if not ok: return False
        elif not test1(row, f[0], f[1], f[2]): return False
    return True


async def sv_route(r):
    u = r.request.url
    if u.startswith(URL):
        await asyncio.sleep(SLOW)
        path = urlparse(u).path; body = json.loads(r.request.post_data or "{}"); out = {"data": None, "error": None}
        if path.startswith("/rest/v1/rpc/"):
            n = path.rsplit("/", 1)[1]
            out["data"] = {"ok": True, "staff_id": "s03", "name": "PM", "account_id": "acc-s03", "login": "012000000"} if n == "gid_session" else "active" if n == "device_beat" else {"ok": True}
        elif path.startswith("/rest/v1/"):
            t = path.split("/rest/v1/", 1)[1]; T = SV["db"].setdefault(t, []); op = body.get("op"); f = body.get("filters") or []
            SV["calls"].append((t, op, body.get("cols"), json.dumps(f)))
            now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
            if op in ("insert", "upsert"):
                new = body.get("body") or []
                for x in new:
                    if t in ("chat_messages", "chat_reactions"): x["created_at"] = now
                    if t == "chat_reactions": x.setdefault("staff_id", "s03"); x.setdefault("removed_at", None)
                    old = next((y for y in T if y.get("id") == x.get("id")), None)
                    if old and op == "insert": out["error"] = {"message": "duplicate key 23505"}; break
                    if old: old.update(x)
                    else: T.append(x)
                if not out["error"]: out["data"] = new
            elif op == "update":
                for x in T:
                    if match(x, f): x.update(body.get("body") or {})
                out["data"] = []
            elif op == "delete":
                SV["db"][t] = [x for x in T if not match(x, f)]; out["data"] = []
            else:
                rows = [x for x in T if match(x, f)]
                if body.get("order"): rows.sort(key=lambda x: str(x.get(body["order"]) or ""), reverse=not body.get("asc", True))
                if body.get("limit"): rows = rows[: body["limit"]]
                cols = body.get("cols") or "*"
                if cols != "*": rows = [{k: x.get(k) for k in cols.split(",")} for x in rows]
                out["data"] = rows
        return await r.fulfill(status=200, content_type="application/json", body=json.dumps(out))
    if "supabase-js" in u: return await r.fulfill(body=FAKE_JS, content_type="text/javascript")
    if u.endswith("/config.js") or "/config.js?" in u:
        return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon-test"};' % URL, content_type="text/javascript")
    return await base_route(r)


async def shared(b):
    js = 'global.window=global; require(process.argv[1]); process.stdout.write(JSON.stringify(window.GID.seed()))'
    SV["db"] = json.loads(subprocess.check_output(["node", "-e", js, os.path.join(ROOT, "data.js")]))
    ctx = await new_context(b, phone=True, remembered_device=False, has_touch=True, is_mobile=True)
    await ctx.route("**/*", sv_route)
    if BASE:
        async def base(r): await r.fulfill(path=BASE, content_type="text/javascript")
        await ctx.route("**/app.js*", base)
    await ctx.add_init_script(WAIT + "try{localStorage.setItem('gid-session','tok-s03');localStorage.setItem('gid-ui',JSON.stringify({theme:'light',lang:'en'}))}catch(e){}")
    pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    await pg.goto("http://localhost/index.html#chat"); await pg.wait_for_selector("#chat-rows .cl-row", timeout=30000)
    await pg.wait_for_timeout(5000)  # list read + background preload of the newest rooms
    ms = await pg.evaluate(f"""() => {{ const t0 = performance.now(); document.querySelector('#chat-rows [data-room="{RID2}"]').click();
      return window.__wait(() => [...document.querySelectorAll('#chat-room[data-room="{RID2}"] #chat-msgs .cm-tx')].some((x) => x.textContent.includes('this afternoon')), t0, 9000); }}""")
    t("SHARED open room (server %d ms)" % (SLOW * 1000), ms)
    check(0 <= ms < 300, f"shared database: a room opens with its messages at once ({ms:.0f} ms)")
    await pg.wait_for_timeout(1500)
    await pg.fill("#chat-in", "Shared speed one")
    ms = await pg.evaluate("""() => { const t0 = performance.now(); document.querySelector('#chat-send').click();
      return window.__wait(() => [...document.querySelectorAll('#chat-msgs .cm.me .cm-tx')].some((x) => x.textContent.includes('Shared speed one')), t0); }""")
    t("SHARED send -> bubble", ms)
    check(0 <= ms < 300, f"shared database: own message shows at once ({ms:.0f} ms)")
    ms = await pg.evaluate("""() => window.__wait(() => { const b = [...document.querySelectorAll('#chat-msgs .cm.me')].pop(); return b && !b.classList.contains('pend') && b.textContent.includes('Shared speed one'); }, performance.now(), 9000)""")
    t("SHARED send -> server confirmed (tick)", ms)
    check(ms >= 0, "shared database: the message is confirmed by the server")
    await pg.wait_for_timeout(1000)
    n = sum(1 for x in SV["db"]["chat_messages"] if x.get("body") == "Shared speed one")
    check(n == 1, f"shared database: saved once ({n})")
    # polls with no news: only small "changed since" asks
    SV["calls"].clear(); await pg.wait_for_timeout(8000)
    full = [c for c in SV["calls"] if c[0] == "chat_messages" and c[1] == "select" and (c[2] or "*") == "*"]
    light = [c for c in SV["calls"] if c[0] == "chat_messages" and c[1] == "select" and (c[2] or "*") != "*"]
    t("SHARED 8 s idle: full message reads", len(full)); t("SHARED 8 s idle: small reads", len(light))
    check(not full and light, f"shared database: idle polls read only id + times ({len(light)} small, {len(full)} full)")
    # a message from the MD arrives on the server
    SV["db"]["chat_messages"].append({"id": "srv-1", "room_id": RID2, "sender_id": "s01", "kind": "text", "body": "From the server", "attachments": [], "record": None, "mentions": [], "edited_at": None, "removed_at": None,
                                      "created_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")})
    ms = await pg.evaluate("() => window.__wait(() => [...document.querySelectorAll('#chat-msgs .cm-tx')].some((x) => x.textContent.includes('From the server')), performance.now(), 12000)")
    t("SHARED new message from someone else -> shown", ms)
    check(0 <= ms < 6000, f"shared database: a new message arrives within a few seconds ({ms:.0f} ms)")
    dup = await pg.evaluate("[...document.querySelectorAll('#chat-msgs .cm-tx')].filter((x) => x.textContent.includes('Shared speed one')).length")
    check(dup == 1, f"shared database: own message shown once after the polls ({dup})")
    # reaction on it
    await pg.evaluate("""() => { const c = document.querySelector('.cm[data-mid="srv-1"] .cb'); c.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 })); }""")
    await pg.wait_for_selector("#cm-pop [data-rq]")
    ms = await pg.evaluate("""() => { const t0 = performance.now(); document.querySelector('#cm-pop [data-rq="👍"]').click();
      return window.__wait(() => document.querySelector('.cm[data-mid="srv-1"] .rx.me'), t0); }""")
    t("SHARED reaction -> chip", ms)
    check(0 <= ms < 300, f"shared database: reaction shows at once ({ms:.0f} ms)")
    await pg.wait_for_timeout(2500)
    rx = [x for x in SV["db"].get("chat_reactions", []) if x.get("message_id") == "srv-1" and not x.get("removed_at")]
    check(len(rx) == 1, f"shared database: reaction saved once ({len(rx)})")
    still = await pg.evaluate("!!document.querySelector('.cm[data-mid=\"srv-1\"] .rx.me')")
    check(still, "shared database: the reaction stays after the polls")
    check(not errs, f"shared database: no page errors {errs[:3]}")
    await ctx.close()


async def run_all():
    if os.environ.get("GID_V109_ONLY") != "shared": await main_local()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await shared(b)
        await b.close()
    print("TIMES", json.dumps(times, ensure_ascii=False))
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("\n".join("  - " + f for f in fails)); sys.exit(1)

asyncio.run(run_all())
