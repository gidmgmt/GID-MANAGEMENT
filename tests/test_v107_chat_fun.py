"""v107 GID Chat: emoji panel (complete set, search, recent row), reactions (add / toggle / count by two people, who reacted,
none on deleted messages), stickers (send, picture, chat list preview, Khmer label), phone layout light and Khmer dark.
Run from the repo root:  python3 tests/test_v107_chat_fun.py   (exit code 1 if anything fails)
Local mode only (tests/harness.py). Screenshots go to $GID_SHOTS (default /tmp/v107shots), never into the repository."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

SHOTS = os.environ.get("GID_SHOTS", "/tmp/v107shots")
os.makedirs(SHOTS, exist_ok=True)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
RID = "cr-p1"
passes, fails = 0, []


def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)


async def hold(pg, loc, ms=800):
    await loc.scroll_into_view_if_needed(); await pg.wait_for_timeout(100)
    b = await loc.bounding_box()
    await pg.mouse.move(b["x"] + min(20, b["width"] / 2), b["y"] + min(14, b["height"] / 2)); await pg.mouse.down()
    await pg.wait_for_timeout(ms); await pg.mouse.up(); await pg.wait_for_timeout(250)


async def chip(pg, mid, emo="👍"):
    """(count, mine) of a reaction chip under a message; (0, False) when there is none"""
    return await pg.evaluate("""([mid, e]) => { const b = [...document.querySelectorAll(`.cm[data-mid="${mid}"] .rx`)].find((x) => x.dataset.e === e);
      return b ? [Number(b.querySelector('b').textContent), b.classList.contains('me')] : [0, false]; }""", [mid, emo])


async def open_room(pg):
    await pg.goto(f"http://localhost/index.html#chat/{RID}"); await pg.wait_for_selector("#chat-in"); await pg.wait_for_timeout(400)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, phone=True, has_touch=True, is_mobile=True); pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))

        # ---- s03 (PM of p1): emoji panel ----
        await login(pg, "s03", f"chat/{RID}"); await pg.wait_for_selector("#chat-in"); await pg.wait_for_timeout(400)
        check(await pg.evaluate("!window.GID_EMOJI"), "emoji list is not loaded at start")
        n0, m0 = await chip(pg, "cmsg1")
        check(n0 == 1 and not m0, "demo reaction 👍 1 shows under cmsg1 (from s11)")
        await pg.click("#chat-emo")
        await pg.wait_for_selector("#chat-ep .ep-e", timeout=8000)
        n = await pg.locator("#chat-ep .ep-e").count()
        check(n > 1800, f"complete emoji set in the panel ({n})")
        cats = await pg.locator("#chat-ep .ep-cat").count()
        check(cats >= 8, "category bar has the 8 groups")
        heads = await pg.locator("#chat-ep .ep-sec h5").all_text_contents()
        check(all(h in heads for h in ("Smileys & People", "Animals & Nature", "Food & Drink", "Travel & Places", "Activities", "Objects", "Symbols", "Flags")), "all categories present")
        msgs = await pg.locator("#chat-msgs").bounding_box(); ep = await pg.locator("#chat-ep").bounding_box()
        check(msgs["height"] > 200 and 300 <= ep["height"] <= 420, f"panel ~45% of the screen, messages still visible ({int(ep['height'])}/{int(msgs['height'])})")
        check(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "no sideways scroll with the panel open")
        await pg.screenshot(path=f"{SHOTS}/01-emoji-panel-phone.png")
        await pg.fill("#ep-q", "thumbs up"); await pg.wait_for_timeout(200)
        hits = await pg.locator("#chat-ep .ep-e").evaluate_all("(l) => l.map((x) => x.dataset.emo)")
        check("👍" in hits, "search 'thumbs up' finds 👍")
        await pg.fill("#chat-in", "Good work "); await pg.wait_for_timeout(100)
        check(await pg.locator("#chat-ep").is_hidden(), "phone: tapping the message box gives the keyboard back (panel closes)")
        await pg.click("#chat-emo"); await pg.wait_for_selector("#chat-ep .ep-e")
        await pg.fill("#ep-q", "thumbs up"); await pg.wait_for_timeout(200)
        await pg.locator("#chat-ep .ep-e[data-emo='👍']").first.click(); await pg.wait_for_timeout(150)
        check((await pg.input_value("#chat-in")) == "Good work 👍", "tapping the emoji puts it in the message box")
        await pg.click("#chat-emo"); await pg.wait_for_timeout(150)
        check(await pg.locator("#chat-ep").is_hidden(), "smiley button closes the panel")
        await pg.click("#chat-emo"); await pg.wait_for_selector("#chat-ep .ep-sec[data-sec='recent']")
        rec = await pg.locator("#chat-ep .ep-sec[data-sec='recent'] .ep-e").evaluate_all("(l) => l.map((x) => x.dataset.emo)")
        check(rec[:1] == ["👍"], "Recent row shows the emoji just used")
        await pg.locator("#chat-ep .ep-cat[data-cat='food']").click(); await pg.wait_for_timeout(250)
        check(await pg.locator("#chat-ep .ep-cat[data-cat='food']").evaluate("(x) => x.classList.contains('on')"), "category bar jumps to Food & Drink")
        await pg.click("#chat-send"); await pg.wait_for_timeout(400)
        last = await pg.evaluate(f"(() => {{ const d = {DB}; return d.chat_messages.filter((m) => m.room_id === '{RID}').sort((a, b) => a.created_at.localeCompare(b.created_at)).pop(); }})()")
        check(last and last["body"] == "Good work 👍", "message with emoji sent")

        # ---- stickers ----
        await pg.locator("#chat-ep [data-ept='stk']").click(); await pg.wait_for_selector("#chat-ep .ep-s svg")
        check(await pg.locator("#chat-ep .ep-s").count() == 8, "sticker set shows 8 stickers")
        check(await pg.locator("#chat-ep .ep-sets button").count() == 4, "4 sticker sets (Team, Builder, Dee, Stamps)")
        check(await pg.locator("#chat-ep .ep-s image").count() == 8, "Team set opens first with 8 photo stickers")
        check(await pg.evaluate("Promise.all([1,2,3,4,5,6,7,8].map(n => fetch('img/stk/d'+n+'.webp').then(r => r.ok))).then(a => a.every(Boolean))"), "Team sticker pictures are served")
        await pg.screenshot(path=f"{SHOTS}/02-sticker-panel-phone.png")
        for s in ("b", "c"):
            await pg.locator(f"#chat-ep [data-eps='{s}']").click(); await pg.wait_for_timeout(100)
            check(await pg.locator(f"#chat-ep .ep-s[data-stk='{s}4']").count() == 1, f"set {s.upper()} opens")
        await pg.locator("#chat-ep [data-eps='a']").click(); await pg.wait_for_timeout(100)
        await pg.locator("#chat-ep .ep-s[data-stk='a1']").click(); await pg.wait_for_timeout(500)
        last = await pg.evaluate(f"(() => {{ const d = {DB}; return d.chat_messages.filter((m) => m.room_id === '{RID}').sort((a, b) => a.created_at.localeCompare(b.created_at)).pop(); }})()")
        check(last and last["kind"] == "sticker" and last["body"] == "a1" and last["attachments"] == [] and last["record"] is None, "sticker saved as kind sticker, body a1")
        stk_mid = last["id"] if last else ""
        check(await pg.locator(f".cm[data-mid='{stk_mid}'] .cm-stk svg.gidst").count() == 1, "sticker message shows the picture")
        check(await pg.locator(f".cm[data-mid='{stk_mid}'] .cb.stk").count() == 1, "sticker has no bubble")
        await pg.locator("#chat-ep [data-eps='c']").click(); await pg.locator("#chat-ep .ep-s[data-stk='c4']").click(); await pg.wait_for_timeout(800)
        await pg.locator("#chat-ep [data-eps='b']").click(); await pg.locator("#chat-ep .ep-s[data-stk='b2']").click(); await pg.wait_for_timeout(500)
        await pg.click("#chat-ep [data-epx]"); await pg.wait_for_timeout(150)
        check(await pg.locator("#chat-ep").is_hidden(), "✕ closes the panel")
        # an unknown key (old app / bad data) is shown as the word Sticker
        await pg.evaluate(f"(() => {{ const d = {DB}; d.chat_messages.push({{ id: 'cm-x-stk', room_id: '{RID}', sender_id: 's11', kind: 'sticker', body: 'zz9', attachments: [], record: null, mentions: [], edited_at: null, removed_at: null, created_at: new Date(Date.now() - 1000).toISOString() }}); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }})()")
        await pg.reload(); await pg.wait_for_selector("#chat-in"); await pg.wait_for_timeout(500)
        check((await pg.locator(".cm[data-mid='cm-x-stk'] .cm-stk-x").all_text_contents()) == ["Sticker"], "unknown sticker key shows 'Sticker'")
        await pg.evaluate(f"(() => {{ const d = {DB}; d.chat_messages = d.chat_messages.filter((m) => m.id !== 'cm-x-stk'); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }})()")
        await open_room(pg); await pg.reload(); await pg.wait_for_selector("#chat-in"); await pg.wait_for_timeout(400)

        # ---- reactions by s03 ----
        await hold(pg, pg.locator(".cm[data-mid='cmsg1'] .cb"))
        check(await pg.locator("#cm-pop .rx-bar .rx-q").count() == 7, "hold a message: 6 quick reactions + '+'")
        check(await pg.locator("#cm-pop [data-pa='edit'], #cm-pop [data-pa='del']").count() == 2, "own message (cmsg1 is s03's): Edit and Delete with the reactions")
        check(await pg.locator("#modal").count() == 0, "the reaction bar is not a window over the page")
        await pg.locator("#cm-pop [data-rq='👍']").click(); await pg.wait_for_timeout(300)
        check(await chip(pg, "cmsg1") == [2, True], "s03 adds 👍: count 2, own highlighted")
        await pg.locator(".cm[data-mid='cmsg1'] .rx[data-e='👍']").click(); await pg.wait_for_timeout(300)
        check(await chip(pg, "cmsg1") == [1, False], "tap own chip: reaction off (count 1)")
        await pg.locator(".cm[data-mid='cmsg1'] .rx[data-e='👍']").click(); await pg.wait_for_timeout(300)
        check(await chip(pg, "cmsg1") == [2, True], "tap again: back on (same row, count 2)")
        rows = await pg.evaluate(f"{DB}.chat_reactions.filter((x) => x.message_id === 'cmsg1' && x.staff_id === 's03')")
        check(len(rows) == 1 and rows[0]["removed_at"] is None and rows[0]["room_id"] == RID, "one row per person + emoji, toggled by removed_at")
        # '+' = full emoji panel in reaction mode
        await hold(pg, pg.locator(".cm[data-mid='cmsg1'] .cb"))
        await pg.locator("#cm-pop [data-rq='+']").click(); await pg.wait_for_selector("#chat-ep.react .ep-e")
        check(await pg.locator("#chat-ep [data-ept]").count() == 0, "reaction mode: no Stickers tab")
        await pg.fill("#ep-q", "flexed"); await pg.wait_for_timeout(150)
        await pg.locator("#chat-ep .ep-e[data-emo='💪']").first.click(); await pg.wait_for_timeout(300)
        check(await chip(pg, "cmsg1", "💪") == [1, True] and await pg.locator("#chat-ep").is_hidden(), "'+' picks 💪 from the full list")
        # react on my own sticker too, and my own message menu keeps Edit/Delete (no Edit for a sticker)
        await hold(pg, pg.locator(f".cm[data-mid='{stk_mid}'] .cb"))
        acts = await pg.locator("#cm-pop [data-pa]").evaluate_all("(l) => l.map((x) => x.dataset.pa)")
        check(acts == ["reply", "del"], "own sticker: Reply and Delete only (no Edit)")
        await pg.locator("#cm-pop [data-rq='😊']").click(); await pg.wait_for_timeout(300)
        own_txt = await pg.evaluate(f"(() => {{ const d = {DB}; return d.chat_messages.filter((m) => m.room_id === '{RID}' && m.sender_id === 's03' && m.kind === 'text').sort((a, b) => a.created_at.localeCompare(b.created_at)).pop().id; }})()")
        await hold(pg, pg.locator(f".cm[data-mid='{own_txt}'] .cb"))
        acts = await pg.locator("#cm-pop [data-pa]").evaluate_all("(l) => l.map((x) => x.dataset.pa)")
        check(acts == ["reply", "copy", "task", "edit", "del"], "own text: Edit and Delete in the same window")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
        check(await pg.locator("#cm-pop").count() == 0, "Escape closes the reaction window")
        # list preview
        await pg.goto("http://localhost/index.html#chat"); await pg.wait_for_selector("#chat-rows .cl-row")
        await pg.evaluate(f"(() => {{ const d = {DB}; return 1; }})()")
        prev = await pg.locator(f"#chat-rows .cl-row[data-room='{RID}'] .cl-p").inner_text()
        check("Sticker: Thank you!" in prev, f"chat list preview 'Sticker: <label>' ({prev.strip()})")
        check(not errs, "no page errors (s03) " + "; ".join(errs[:3]))

        # ---- s11 (site engineer in p1) ----
        await login(pg, "s11", f"chat/{RID}"); await pg.wait_for_selector("#chat-in"); await pg.wait_for_timeout(500)
        check(await chip(pg, "cmsg1") == [2, True], "s11 sees 👍 2 with his own highlighted")
        await pg.locator(".cm[data-mid='cmsg1'] .rx[data-e='👍']").click(); await pg.wait_for_timeout(300)
        check(await chip(pg, "cmsg1") == [1, False], "s11 takes his 👍 off: count 1 (s03 stays)")
        await hold(pg, pg.locator(".cm[data-mid='cmsg1'] .cb"))
        check(await pg.locator("#cm-pop .rx-bar").count() == 1 and await pg.locator("#cm-pop [data-pa='edit'], #cm-pop [data-pa='del']").count() == 0, "s11 on s03's message: reactions only, no Edit/Delete")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
        await hold(pg, pg.locator(".cm[data-mid='cmsg1'] .rx[data-e='👍']"))
        who = await pg.locator("#cm-pop .rx-who").inner_text() if await pg.locator("#cm-pop .rx-who").count() else ""
        s03name = await pg.evaluate(f"{DB}.staff.find((s) => s.id === 's03').name")
        check(s03name in who, "hold a reaction: shows who reacted")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
        check(await chip(pg, stk_mid, "😊") == [1, False], "s11 sees s03's 😊 on the sticker (not his)")
        # deleted message: no reactions
        await pg.fill("#chat-in", "Wrong room, sorry"); await pg.click("#chat-send"); await pg.wait_for_timeout(400)
        mine = pg.locator(".cm.me").filter(has_text="Wrong room, sorry")
        mid = await mine.get_attribute("data-mid")
        await hold(pg, mine.locator(".cb")); await pg.locator("#cm-pop [data-rq='✅']").click(); await pg.wait_for_timeout(300)
        check(await chip(pg, mid, "✅") == [1, True], "s11 reacts to his own message")
        await hold(pg, mine.locator(".cb")); await pg.locator("#cm-pop [data-pa='del']").click(); await pg.wait_for_timeout(300)
        await pg.click("#cm-del-yes"); await pg.wait_for_timeout(400)
        check(await pg.locator(f".cm[data-mid='{mid}'] .cm-del").count() == 1 and await pg.locator(f".cm[data-mid='{mid}'] .cm-rx").count() == 0, "deleted message shows no reactions")
        await hold(pg, pg.locator(f".cm[data-mid='{mid}'] .cb"))
        check(await pg.locator("#cm-pop").count() == 0, "no reaction window on a deleted message")
        await pg.evaluate("document.getElementById('chat-msgs').scrollTop = 1e6"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=f"{SHOTS}/03-room-reactions-stickers-phone.png")

        # ---- Khmer dark phone ----
        await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({ theme: 'dark', lang: 'km' }))")
        await pg.reload(); await pg.wait_for_selector("#chat-in"); await pg.wait_for_timeout(600)
        txt = await pg.locator(f".cm[data-mid='{stk_mid}'] svg.gidst text").all_text_contents()
        check("បាទបង!" in txt, "Khmer mode: sticker label in Khmer")
        await pg.click("#chat-emo"); await pg.wait_for_selector("#chat-ep .ep-e")
        tabs = await pg.locator("#chat-ep [data-ept]").all_text_contents()
        check(tabs == ["អ៊ីម៉ូជី", "ស្ទីគ័រ"], "panel tabs in Khmer")
        check(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "Khmer dark: no sideways scroll")
        await pg.locator("#chat-ep [data-ept='stk']").click(); await pg.wait_for_selector("#chat-ep .ep-s svg")
        await pg.screenshot(path=f"{SHOTS}/04-sticker-panel-km-dark.png")
        await pg.locator("#chat-ep [data-eps='b']").click(); await pg.locator("#chat-ep .ep-s[data-stk='b1']").click(); await pg.wait_for_timeout(500)
        await pg.goto("http://localhost/index.html#chat"); await pg.wait_for_selector("#chat-rows .cl-row"); await pg.wait_for_timeout(300)
        prev = await pg.locator(f"#chat-rows .cl-row[data-room='{RID}'] .cl-p").inner_text()
        check("ស្ទីគ័រ" in prev, "Khmer list preview")
        check(not errs, "no page errors " + "; ".join(errs[:3]))

        # ---- desktop: right-click opens the reactions ----
        dctx = await new_context(b); dp = await dctx.new_page(); derr = []; dp.on("pageerror", lambda e: derr.append(str(e)))
        await login(dp, "s03", f"chat/{RID}"); await dp.wait_for_selector("#chat-in"); await dp.wait_for_timeout(400)
        await dp.locator(".cm[data-mid='cmsg2'] .cb").click(button="right"); await dp.wait_for_timeout(200)
        check(await dp.locator("#cm-pop .rx-bar").count() == 1, "desktop: right-click shows the reaction bar")
        await dp.locator("#cm-pop [data-rq='🙏']").click(); await dp.wait_for_timeout(300)
        check(await chip(dp, "cmsg2", "🙏") == [1, True], "desktop: reaction added")
        await dp.click("#chat-emo"); await dp.wait_for_selector("#chat-ep .ep-e")
        await dp.fill("#chat-in", "ab"); await dp.evaluate("(() => { const t = document.getElementById('chat-in'); t.setSelectionRange(1, 1); })()")
        await dp.locator("#chat-ep .ep-e[data-emo='😀']").first.click(); await dp.wait_for_timeout(100)
        check((await dp.input_value("#chat-in")) == "a😀b", "desktop: emoji goes in at the cursor")
        check(not derr, "no page errors (desktop) " + "; ".join(derr[:3]))
        await b.close()

    print(f"\n{passes} passed, {len(fails)} failed")
    if fails:
        print("FAILED:", *fails, sep="\n  ")
        sys.exit(1)


asyncio.run(main())
