"""v137 voice messages in Chat: pause sign, moving bars, running time; a redrawn bubble keeps playing; one voice at a time;
leaving the room stops it; a file that cannot play says so.
Run from the repo root:  python3 tests/test_v137_voice.py   (exit code 1 if anything fails)
Local mode only (tests/harness.py). Screenshots go to $GID_SHOTS (default /tmp/v137shots), never into the repository."""
import asyncio, base64, io, json, math, os, struct, subprocess, sys, wave
from urllib.parse import urlparse, parse_qs
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, route as base_route, ROOT, LIBS

SHOTS = os.environ.get("GID_SHOTS", "/tmp/v137shots")
os.makedirs(SHOTS, exist_ok=True)
passes, fails = 0, []


def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)


def tone(sec):
    f = io.BytesIO(); w = wave.open(f, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000)
    w.writeframes(b"".join(struct.pack("<h", int(6000 * math.sin(i / 4))) for i in range(int(8000 * sec)))); w.close()
    return "data:audio/wav;base64," + base64.b64encode(f.getvalue()).decode()


ADD = """(list) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); d.chat_messages = d.chat_messages.filter((m) => !m.id.startsWith('vx-'));
  list.forEach((x, i) => d.chat_messages.push({ id: x.id, room_id: 'cr-p1', sender_id: x.by, kind: 'voice', body: '', mentions: [], record: null, edited_at: null, removed_at: null,
    attachments: [{ ref: x.ref, name: 'voice', type: 'audio/wav', size: 9000, dur: x.dur }], created_at: new Date(Date.now() - 60000 + i * 1000).toISOString() }));
  localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }"""
STATE = """(id) => { const v = document.querySelector(`#chat-msgs .cm-voice[data-voice='${id}']`); if (!v) return null; const i = v.querySelector('.cm-wave i:nth-child(5)');
  return { cls: v.className, label: v.querySelector('.cm-play').getAttribute('aria-label'), icon: v.querySelector('.cm-play svg').innerHTML, t: v.querySelector('small').textContent,
    on: v.querySelectorAll('.cm-wave i.on').length, anim: getComputedStyle(i).animationName }; }"""


async def run(b, phone, anim=True, km=False):
    tag = ("phone" if phone else "computer") + (" khmer" if km else "") + ("" if anim else " no motion")
    ctx = await new_context(b, phone=phone, **({"has_touch": True, "is_mobile": True} if phone else {}))
    await ctx.add_init_script(("window.GID_TEST_ANIM = true;" if anim else "") + """
      window.__au = []; const A = window.Audio; window.Audio = function (...x) { const a = new A(...x); window.__au.push(a); return a; };""")
    pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await login(pg, "s03", "chat"); await pg.wait_for_selector("#chat-rows .cl-row")
    await pg.evaluate(ADD, [{"id": "vx-1", "by": "s03", "ref": tone(4), "dur": 4}, {"id": "vx-2", "by": "s01", "ref": tone(2), "dur": 2},
                            {"id": "vx-3", "by": "s01", "ref": "data:audio/wav;base64,AAAA", "dur": 3}])
    if km: await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({ theme: 'dark', lang: 'km' }))")
    await pg.goto("http://localhost/index.html#chat/cr-p1"); await pg.reload(); await pg.wait_for_selector("#chat-msgs .cm-voice")
    await pg.wait_for_timeout(800)
    st = lambda i: pg.evaluate(STATE, i)
    tap = lambda i: pg.locator(f"#chat-msgs .cm-voice[data-voice='{i}'] .cm-play").click()
    s0 = await st("vx-1"); check(s0["t"] == "0:04" and "started" not in s0["cls"], tag + ": before the tap the full length shows")
    await tap("vx-1"); await pg.wait_for_timeout(1500); s1 = await st("vx-1")
    check("playing" in s1["cls"] and s1["icon"] != s0["icon"] and s1["label"] != s0["label"], tag + ": the play sign becomes a pause sign")
    check(s1["t"] == "0:01" and 0 < s1["on"] < 22, tag + ": the time runs and the bars fill up")
    check(s1["anim"] == ("cmVoice" if anim else "none"), tag + (": the bars move" if anim else ": the bars stand still without motion"))
    await pg.screenshot(path=f"{SHOTS}/{tag.replace(' ', '-')}.png")
    if km: check(not s1["label"].isascii(), tag + ": the sign's name is in Khmer")
    # the bubble is drawn again by a real change of the message (a reaction pill is drawn inside the bubble's block)
    await pg.evaluate("document.querySelector(\"#chat-msgs [data-k='vx-1']\")._old = true")
    await pg.evaluate("document.querySelector(\"#chat-msgs [data-k='vx-1']\")._h = 'old'")
    await pg.fill("#chat-in", "ok"); await pg.click("#chat-send"); await pg.wait_for_timeout(500)
    check(not await pg.evaluate("document.querySelector(\"#chat-msgs [data-k='vx-1']\")._old"), tag + ": (the bubble was drawn again)")
    s2 = await st("vx-1"); check("playing" in s2["cls"] and s2["on"] > 0 and not await pg.evaluate("window.__au.at(-1).paused"), tag + ": a redrawn bubble keeps playing and shows it")
    await tap("vx-1"); await pg.wait_for_timeout(300); s3 = await st("vx-1"); await pg.wait_for_timeout(400); s4 = await st("vx-1")
    check("playing" not in s3["cls"] and s3["icon"] == s0["icon"] and s3["on"] > 0 and s3["on"] == s4["on"], tag + ": tap again pauses and keeps the place")
    await tap("vx-1"); await pg.wait_for_timeout(300); check("playing" in (await st("vx-1"))["cls"], tag + ": tap once more goes on")
    await tap("vx-2"); await pg.wait_for_timeout(500); a, c = await st("vx-1"), await st("vx-2")
    check("started" not in a["cls"] and a["t"] == "0:04" and "playing" in c["cls"], tag + ": another voice stops the first")
    await pg.wait_for_timeout(2300); c = await st("vx-2")
    check("started" not in c["cls"] and c["t"] == "0:02" and c["on"] == 0 and c["icon"] == s0["icon"], tag + ": at the end it goes back to the play sign")
    await tap("vx-3"); await pg.wait_for_timeout(700); d = await st("vx-3")
    check("started" not in d["cls"] and await pg.locator(".toast").count() >= 1, tag + ": a file that cannot play says so and goes back")
    await tap("vx-1"); await pg.wait_for_timeout(400); await pg.evaluate("location.hash = '#dashboard'"); await pg.wait_for_timeout(700)
    check(await pg.evaluate("window.__au.at(-1).paused"), tag + ": leaving the room stops the sound")
    check(not errs, tag + ": no script errors " + str(errs[:2])); await ctx.close()


# a voice kept in the private storage (real Supabase library, stand-in server): the short link is asked for; an old one is asked again once
URL, REF = "https://bsqbdfpgsrsostronjyv.supabase.co", "/storage/v1/object/public/gid-demo-files/2026-12-01/chat-voice.wav"  # answered by the stand-in below, never the real one
LIB = os.path.join(LIBS, "@supabase", "supabase-js", "dist", "umd", "supabase.js")


async def stored(b):
    if not os.path.exists(LIB): print("SKIPPED: supabase-js is not in tests/.libs"); return
    js_ = 'global.window=global; require(process.argv[1]); process.stdout.write(JSON.stringify(window.GID.seed()))'
    db = json.loads(subprocess.check_output(["node", "-e", js_, os.path.join(ROOT, "data.js")]))
    db["chat_messages"].append({"id": "vx-9", "room_id": "cr-p1", "sender_id": "s01", "kind": "voice", "body": "", "mentions": [], "record": None, "edited_at": None, "removed_at": None,
                                "attachments": [{"ref": URL + REF, "name": "voice", "type": "audio/wav", "size": 9, "dur": 4}], "created_at": "2026-12-20T03:00:00+00:00"})
    S = {"n": 0, "good": 2, "opened": []}; wav = base64.b64decode(tone(4).split(",")[1])

    async def srv(r):
        q = r.request; u = urlparse(q.url); p = u.path
        cors = {"access-control-allow-origin": "*", "access-control-allow-headers": q.headers.get("access-control-request-headers", "*"), "access-control-allow-methods": "*"}
        async def js(o, st=200): await r.fulfill(status=st, headers=cors, content_type="application/json", body=json.dumps(o))
        if not q.url.startswith(URL):
            if "supabase-js" in q.url: return await r.fulfill(path=LIB, content_type="text/javascript")
            if "/config.js" in q.url: return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"%s",SUPABASE_ANON_KEY:"anon-test"};' % URL, content_type="text/javascript")
            return await base_route(r)
        if q.method == "OPTIONS": return await r.fulfill(status=204, headers=cors, body="")
        if p == "/storage/v1/object/sign/gid-demo-files":
            paths = json.loads(q.post_data)["paths"]; S["n"] += any("voice" in x for x in paths)
            return await js([{"path": x, "error": None, "signedURL": f"/object/sign/gid-demo-files/{x}?token=T{S['n']}"} for x in paths])
        if p.startswith("/storage/v1/object/sign/"):
            t = parse_qs(u.query)["token"][0]; S["opened"].append(t)
            return await (r.fulfill(headers=cors, content_type="audio/wav", body=wav) if int(t[1:]) >= S["good"] else js({"error": "expired"}, 400))
        if p.startswith("/rest/v1/rpc/"):
            n = p.rsplit("/", 1)[1]
            return await js({"ok": True, "staff_id": "s03", "name": "PM", "account_id": "a", "login": "0"} if n == "gid_session" else "active" if n == "device_beat" else {"ok": True})
        if p.startswith("/rest/v1/"): return await js(db.get(p.split("/rest/v1/")[1], []) if q.method == "GET" and parse_qs(u.query).get("offset", ["0"]) == ["0"] else [])
        return await js({"ok": False}, 404)
    ctx = await new_context(b, phone=True, remembered_device=False, service_workers="block"); await ctx.route("**/*", srv)
    await ctx.add_init_script("try{localStorage.setItem('gid-session','tok');localStorage.setItem('gid-ui',JSON.stringify({theme:'light',lang:'en'}))}catch(e){}")
    pg = await ctx.new_page(); await pg.goto("http://localhost/index.html#chat/cr-p1")
    try: await pg.wait_for_selector("#chat-msgs .cm-voice[data-voice='vx-9']", timeout=20000)
    except Exception: check(False, "stored file: the voice shows in the room"); return
    await pg.wait_for_timeout(1500); await pg.locator(".cm-voice[data-voice='vx-9'] .cm-play").click(); await pg.wait_for_timeout(1500)
    s = await pg.evaluate(STATE, "vx-9")
    check("playing" in s["cls"] and s["on"] > 0, "stored file: plays and shows it, also when the first short link is too old " + str(S["opened"]))
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        await run(b, True); await run(b, False); await run(b, True, anim=False); await run(b, True, km=True); await stored(b)
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)

asyncio.run(main())
