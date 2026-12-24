"""v126 Chat: Reply to a message. Hold → Reply, the bar above the message box, the quoted line, jump to the first message,
deleted messages, phone / computer / Khmer, and (pretend shared database of test_v109) an answered message older than the loaded page.
Run from the repo root:  python3 tests/test_v126_reply.py   (exit code 1 if anything fails). Never touches the real Supabase."""
import asyncio, json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(__file__))
from datetime import datetime, timedelta, timezone
from playwright.async_api import async_playwright
from harness import new_context, login, ROOT

passes, fails = 0, []
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
RID = "cr-p1"


def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)


# the pretend server of test_v109_chat_speed.py (its code without its own run)
V109 = {"__file__": os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_v109_chat_speed.py"), "__name__": "v109"}
exec(open(V109["__file__"], encoding="utf-8").read().replace("asyncio.run(run_all())", ""), V109)


async def hold(pg, mid):
    await pg.locator(f"#chat-msgs > .cm[data-mid='{mid}'] .cb").dispatch_event("contextmenu"); await pg.wait_for_selector("#cm-pop"); await pg.wait_for_timeout(120)


async def room(pg, rid=RID):
    await pg.evaluate("(r) => { location.hash = '#chat/' + r; }", rid); await pg.wait_for_selector("#chat-msgs"); await pg.wait_for_timeout(300)


async def reply(pg, mid):
    await hold(pg, mid); await pg.locator("#cm-pop [data-pa=reply]").click(); await pg.wait_for_timeout(150)


async def send(pg, text):
    await pg.fill("#chat-in", text); await pg.click("#chat-send"); await pg.wait_for_timeout(400)
    return await pg.evaluate(f"(t) => {DB}.chat_messages.filter((m) => m.body === t).pop()", text)


async def local(b, ph):
    w = "phone" if ph else "computer"
    ctx = await new_context(b, ph); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await login(pg, "s03", "chat"); await room(pg)
    d = await pg.evaluate(f"(() => {{ const d = {DB}, l = d.chat_messages.filter((m) => m.room_id === '{RID}'), o = l.find((m) => m.sender_id !== 's03' && m.kind === 'text'); return {{ id: o.id, body: o.body, name: d.staff.find((s) => s.id === o.sender_id).name, mine: l.find((m) => m.sender_id === 's03' && m.kind === 'text').id }}; }})()")
    check(await pg.locator("#chat-reply").is_hidden(), w + ": no reply bar at the start")
    await reply(pg, d["id"]); bar = await pg.locator("#chat-reply").inner_text()
    check(d["name"] in bar and d["body"][:20] in bar, w + ": the bar shows who and what")
    check(await pg.evaluate("document.activeElement.id") == "chat-in", w + ": ready to type")
    await pg.click("#chat-reply .cq-x"); check(await pg.locator("#chat-reply").is_hidden(), w + ": ✕ stops the reply")
    m = await send(pg, "Plain one"); check(not m.get("reply_to"), w + ": then a normal message is sent")
    await reply(pg, d["id"]); m = await send(pg, "My answer")
    check(m.get("reply_to") == d["id"], w + ": the answer is linked"); check(await pg.locator("#chat-reply").is_hidden(), w + ": the bar closes after sending")
    q = pg.locator(f".cm[data-mid='{m['id']}'] .cq"); t = await q.inner_text(); check(d["name"] in t and d["body"][:15] in t, w + ": the answer shows the quoted line")
    m2 = await send(pg, "Next one"); check(not m2.get("reply_to"), w + ": the next message is a normal one")
    await reply(pg, d["mine"]); check("You" in await pg.locator("#chat-reply").inner_text(), w + ": my own message says You")
    await pg.evaluate("location.hash = '#chat'"); await pg.wait_for_timeout(300); await room(pg); check(await pg.locator("#chat-reply").is_visible(), w + ": still there after leaving and coming back")
    await pg.click("#chat-reply .cq-x")
    # a sticker as an answer
    await reply(pg, d["id"]); await pg.click("#chat-emo"); await pg.wait_for_timeout(500); await pg.locator("#chat-ep").get_by_text("Stickers").click(); await pg.wait_for_timeout(500)
    await pg.locator("#chat-ep [data-stk]").first.click(); await pg.wait_for_timeout(500)
    s = await pg.evaluate(f"{DB}.chat_messages.filter((m) => m.kind === 'sticker').pop()"); check(bool(s) and s.get("reply_to") == d["id"], w + ": a sticker can be the answer")
    if await pg.locator("#chat-ep").is_visible(): await pg.click("#chat-emo")
    # jump
    for i in range(8): await send(pg, f"Line {i}\n\nmore")
    a = pg.locator(f"#chat-msgs > .cm[data-mid='{d['id']}']")
    await q.scroll_into_view_if_needed(); await pg.evaluate("(() => { const b = document.querySelector('#chat-msgs'); b.scrollTop = b.scrollHeight; })()")
    await q.click(); await pg.wait_for_timeout(300)
    see = await a.evaluate("(e) => { const r = e.getBoundingClientRect(), b = document.querySelector('#chat-msgs').getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom && e.classList.contains('hit'); }"); check(see, w + ": a tap on the quoted line goes to the message")
    # deleted: the words are gone from the quoted line too
    await reply(pg, m2["id"]); m3 = await send(pg, "Answer to be orphaned")
    await reply(pg, m2["id"])
    await hold(pg, m2["id"]); await pg.locator("#cm-pop [data-pa=del]").click(); await pg.wait_for_timeout(200); await pg.click("#cm-del-yes"); await pg.wait_for_timeout(500)
    t = await pg.locator(f".cm[data-mid='{m3['id']}'] .cq").inner_text(); check(t == "Message deleted", w + ": a deleted message shows no words: " + t)
    check(await pg.locator("#chat-reply").is_hidden(), w + ": and cannot be answered any more")
    # a failed send keeps the link on Retry
    await reply(pg, d["id"]); await pg.evaluate("window.GID_TEST_CHAT_FAIL = 1"); await pg.fill("#chat-in", "Weak signal"); await pg.click("#chat-send"); await pg.wait_for_selector(".cm-retry")
    await pg.click(".cm-retry"); await pg.wait_for_timeout(500)
    r = await pg.evaluate(f"{DB}.chat_messages.find((m) => m.body === 'Weak signal')"); check(bool(r) and r.get("reply_to") == d["id"], w + ": Retry keeps the reply")
    check(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), w + ": nothing wider than the screen"); check(not errs, w + ": no page errors " + str(errs))
    # Khmer
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await room(pg)
    await hold(pg, d["id"]); t = await pg.locator("#cm-pop [data-pa=reply]").inner_text(); check("ឆ្លើយតប" in t, w + ": Khmer Reply")
    await ctx.close()


async def shared(b):
    SV, RID2 = V109["SV"], V109["RID2"]
    js = 'global.window=global; require(process.argv[1]); process.stdout.write(JSON.stringify(window.GID.seed()))'
    SV["db"] = json.loads(subprocess.check_output(["node", "-e", js, os.path.join(ROOT, "data.js")]))
    at = lambda mins: (datetime.now(timezone.utc) - timedelta(minutes=mins)).isoformat().replace("+00:00", "Z")
    base = dict(room_id=RID2, kind="text", attachments=[], record=None, mentions=[], edited_at=None, removed_at=None, reply_to=None)
    SV["db"]["chat_messages"] = [m for m in SV["db"]["chat_messages"] if m["room_id"] != RID2] + [dict(base, id=f"o{i}", sender_id="s01", body=f"Old line {i}", created_at=at(60000 - i)) for i in range(120)]
    SV["db"]["chat_messages"] += [dict(base, id="ans", sender_id="s01", body="About the first line", created_at=at(5), reply_to="o3"), dict(base, id="ans2", sender_id="s01", body="About nothing", created_at=at(4), reply_to="gone")]
    ctx = await new_context(b, phone=True, remembered_device=False); await ctx.route("**/*", V109["sv_route"])
    await ctx.add_init_script("try{localStorage.setItem('gid-session','tok-s03');localStorage.setItem('gid-ui',JSON.stringify({theme:'light',lang:'en'}))}catch(e){}")
    pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    await pg.goto("http://localhost/index.html#chat/" + RID2); await pg.wait_for_selector("#chat-msgs .cm", timeout=30000)
    try: await pg.wait_for_function("document.querySelector(\".cm[data-mid='ans'] .cq\")?.innerText.includes('Old line 3')", timeout=8000); ok = True
    except Exception: ok = False
    check(ok, "shared database: the quoted line of an old message is read")
    check(await pg.locator(".cm[data-mid='o3']").count() == 0, "shared database: the old message is not mixed into the conversation")
    check("Message not available" in await pg.locator(".cm[data-mid='ans2'] .cq").inner_text(), "shared database: a missing message says so")
    await pg.locator(".cm[data-mid='ans'] .cq").click()
    try: await pg.wait_for_selector("#chat-msgs > .cm.hit[data-mid='o3']", timeout=8000); ok = True
    except Exception: ok = False
    check(ok, "shared database: a tap loads the older pages and goes there")
    n = await pg.locator("#chat-msgs > .cm[data-mid]").evaluate_all("(l) => [l.length, new Set(l.map((x) => x.dataset.mid)).size]"); check(n[0] == n[1] and n[0] >= 119, f"shared database: every line once, none skipped {n}")
    await pg.evaluate("(() => { const b = document.querySelector('#chat-msgs'); b.scrollTop = b.scrollHeight; })()"); await reply(pg, "ans"); await pg.fill("#chat-in", "Noted"); await pg.click("#chat-send"); await pg.wait_for_timeout(1500)
    s = next((m for m in SV["db"]["chat_messages"] if m.get("body") == "Noted"), {}); check(s.get("reply_to") == "ans", "shared database: the reply is saved")
    await pg.fill("#chat-in", "Plain"); await pg.click("#chat-send"); await pg.wait_for_timeout(1000)
    s = next((m for m in SV["db"]["chat_messages"] if m.get("body") == "Plain"), {"reply_to": 1}); check(not s.get("reply_to"), "shared database: a normal message has no link")
    check(not errs, "shared database: no page errors " + str(errs)); await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); await asyncio.gather(local(b, True), local(b, False), shared(b)); await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:"); [print(" -", f) for f in fails]
    sys.exit(1 if fails else 0)

asyncio.run(main())
