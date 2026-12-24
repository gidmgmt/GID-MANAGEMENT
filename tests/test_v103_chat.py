"""v103 GID Chat: project rooms, @mention, unread badge, photo, record card, voice (stubbed recorder), privacy of 1-to-1 chats,
edit/delete own message only, Chat in the phone bar with the bell at the top, Khmer dark phone without sideways scroll.
Run from the repo root:  python3 tests/test_v103_chat.py   (exit code 1 if anything fails)
Local mode only (tests/harness.py). Screenshots go to $GID_SHOTS (default /tmp/v103shots), never into the repository."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, img_bytes

SHOTS = os.environ.get("GID_SHOTS", "/tmp/v103shots")
os.makedirs(SHOTS, exist_ok=True)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
passes, fails = 0, []


def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)


# a pretend microphone: the recorder gives a small audio blob (no real recording in the test browser)
FAKE_MIC = """(() => {
  window.MediaRecorder = class { constructor() { this.state = 'inactive'; this.mimeType = 'audio/webm'; }
    static isTypeSupported(t) { return String(t).startsWith('audio/webm'); }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; if (this.ondataavailable) this.ondataavailable({ data: new Blob([new Uint8Array(300)], { type: 'audio/webm' }) }); setTimeout(() => this.onstop && this.onstop(), 0); } };
  const md = navigator.mediaDevices || {}; md.getUserMedia = async () => ({ getTracks: () => [{ stop() {} }] });
  try { Object.defineProperty(navigator, 'mediaDevices', { value: md, configurable: true }); } catch (e) {}
})()"""


async def phone_ctx(b):
    ctx = await new_context(b, phone=True, has_touch=True, is_mobile=True)
    await ctx.add_init_script(FAKE_MIC)
    return ctx


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await phone_ctx(b); pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))

        # ---- s03 (PM) opens Chat: project rooms ----
        await login(pg, "s03", "chat")
        await pg.wait_for_selector("#chat-rows .cl-row")
        rooms = await pg.evaluate("[...document.querySelectorAll('#chat-rows .cl-row')].map((a) => a.dataset.room)")
        check("cr-p1" in rooms, "s03 sees the project room cr-p1")
        check("cr-d-s01-s03" in rooms, "s03 sees his 1-to-1 chat with the MD")
        # a room that has both s03 and s10
        rid = await pg.evaluate(f"(() => {{ const d = {DB}; const has = (r, s) => d.chat_members.some((m) => m.room_id === r && m.staff_id === s && !m.left_at);"
                                " const r = d.chat_rooms.find((x) => x.kind === 'project' && has(x.id, 's03') && has(x.id, 's10')); return r ? r.id : ''; })()")
        if not rid:  # make s10 part of p1's team so the test can run
            await pg.evaluate("(() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); d.chat_members.push({ id: 'cm-t10', room_id: 'cr-p1', staff_id: 's10', role: 'member', joined_at: new Date().toISOString(), left_at: null, last_read_at: null, muted: false, created_at: new Date().toISOString() }); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); })()")
            rid = "cr-p1"; await pg.reload()
        await pg.screenshot(path=f"{SHOTS}/01-chat-list-phone.png")
        tab = pg.locator(".tabbar a[href='#chat']")
        check(await tab.count() == 1, "phone bar shows Chat")
        check(await pg.locator(".tabbar button.bell-ring").count() == 0, "Alerts left the phone bar")
        check(await pg.locator(".tools #bell").is_visible(), "bell is at the top on the phone")
        await pg.click(".tools #bell"); await pg.wait_for_timeout(300)
        check(await pg.locator("#drawer").count() == 1, "the bell at the top opens the alerts")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)

        await pg.goto("http://localhost/index.html#chat/" + rid); await pg.wait_for_selector("#chat-in")
        await pg.fill("#chat-in", "Please check the ceiling @Kha")
        await pg.wait_for_timeout(200)
        at = pg.locator("#chat-at [data-at='s10']")
        check(await at.count() == 1, "@ shows the room members")
        if await at.count(): await at.click()
        await pg.type("#chat-in", "today")
        await pg.click("#chat-send"); await pg.wait_for_timeout(400)
        last = await pg.evaluate(f"(() => {{ const d = {DB}; return d.chat_messages.filter((m) => m.room_id === '{rid}').sort((a, b) => a.created_at.localeCompare(b.created_at)).pop(); }})()")
        check(last and last["sender_id"] == "s03" and "s10" in (last.get("mentions") or []), "s03 message saved with the @mention of s10")
        mid03 = last["id"] if last else ""

        # ---- s10 (site engineer, phone) ----
        await login(pg, "s10", "dashboard"); await pg.wait_for_timeout(400)
        nb = await pg.locator(".tabbar a[href='#chat'] .nb").all_text_contents()
        check(bool(nb) and nb[0].strip() not in ("", "0"), "s10 sees the unread number on Chat")
        await pg.goto("http://localhost/index.html#chat"); await pg.wait_for_selector("#chat-rows .cl-row")
        rooms10 = await pg.evaluate("[...document.querySelectorAll('#chat-rows .cl-row')].map((a) => a.dataset.room)")
        check("cr-d-s01-s03" not in rooms10, "s10 does not see the MD - PM 1-to-1 chat")
        await pg.goto("http://localhost/index.html#chat/cr-d-s01-s03"); await pg.wait_for_timeout(400)
        check(await pg.locator("#chat-msgs").count() == 0, "s10 cannot open the 1-to-1 chat by its link")
        await pg.goto("http://localhost/index.html#chat/" + rid); await pg.wait_for_selector("#chat-msgs")
        await pg.wait_for_timeout(600)
        check(await pg.locator(f".cm[data-mid='{mid03}'] .cm-at").count() >= 1, "s10 sees the message with the mention")
        unread = await pg.evaluate(f"(() => {{ const d = {DB}; const m = d.chat_members.find((x) => x.room_id === '{rid}' && x.staff_id === 's10'); return m && m.last_read_at; }})()")
        check(bool(unread), "opening the room marks it read")
        nb2 = await pg.locator(".tabbar a[href='#chat'] .nb").count()
        check(await pg.locator(f".cm[data-mid='{mid03}'] .cm-more").count() == 0, "s10 has no options on s03's message")
        box = await pg.locator(f".cm[data-mid='{mid03}'] .cb").bounding_box()
        await pg.mouse.move(box["x"] + 20, box["y"] + 20); await pg.mouse.down(); await pg.wait_for_timeout(800); await pg.mouse.up()
        check(await pg.locator("#modal").count() == 0, "long press on someone else's message opens no window")
        # v107: it shows the reaction bar only (no Edit / Delete on someone else's message); Escape closes it
        check(await pg.locator("#cm-pop .rx-bar").count() == 1 and await pg.locator("#cm-pop [data-pa='edit'], #cm-pop [data-pa='del']").count() == 0, "long press on someone else's message: reactions, no Edit or Delete")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
        # photo reply
        await pg.click("#chat-clip"); await pg.wait_for_timeout(150)
        await pg.set_input_files("#chat-ph", files=[{"name": "site.png", "mimeType": "image/png", "buffer": img_bytes()}])
        await pg.wait_for_selector(".cm.me .cm-img img", timeout=8000)
        check(True, "s10 replies with a photo")
        await pg.click(".cm.me .cm-img"); await pg.wait_for_timeout(300)
        check(await pg.locator("#lightbox").count() == 1, "tapping the photo opens the viewer")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        # voice (pretend microphone): hold, recording bar, release = send
        mic = await pg.locator("#chat-send.mic").bounding_box()
        check(mic is not None and mic["height"] >= 40, "mic button shows (40 px or more)")
        await pg.mouse.move(mic["x"] + mic["width"] / 2, mic["y"] + mic["height"] / 2); await pg.mouse.down()
        await pg.wait_for_timeout(1400)
        check(await pg.locator("#chat-recbar").is_visible(), "red recording bar while holding the mic")
        await pg.screenshot(path=f"{SHOTS}/03-recording-bar-phone.png")
        await pg.mouse.up(); await pg.wait_for_selector(".cm.me .cm-voice", timeout=8000)
        check(True, "voice message sent on release")
        # text reply, then edit and delete it
        await pg.fill("#chat-in", "Checked, ceiling is fine"); await pg.click("#chat-send"); await pg.wait_for_timeout(400)
        mine = pg.locator(".cm.me").filter(has_text="Checked, ceiling is fine")
        await mine.locator(".cm-more").click(); await pg.wait_for_timeout(200)
        await pg.locator("#modal button", has_text="Edit").click(); await pg.wait_for_timeout(200)
        await pg.fill("#modal textarea[name=body]", "Checked, ceiling is fine (level 2)")
        await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(400)
        check(await pg.locator(".cm.me", has_text="(level 2)").locator(".cm-t em").count() == 1, "own message edited (marked edited)")
        await pg.locator(".cm.me", has_text="(level 2)").locator(".cm-more").click(); await pg.wait_for_timeout(200)
        await pg.locator("#modal button", has_text="Delete").click(); await pg.wait_for_timeout(300)
        check("Telegram" in (await pg.locator("#modal").inner_text()) and await pg.locator("#cm-del-yes").count() == 1, "delete asks first and says the Telegram copy cannot be taken back")
        await pg.click("#cm-del-yes"); await pg.wait_for_timeout(400)
        check(await pg.locator(".cm.me .cm-del").count() >= 1, "own message deleted (shows Message deleted)")
        # record card from a request
        # (a card opens only what the person may see on the Requests page: here s10's own request)
        req = await pg.evaluate("(() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); let r = d.requests.find((x) => x.requester_id === 's10');"
                                " if (!r) { r = Object.assign(JSON.parse(JSON.stringify(d.requests[0])), { id: 'rq-s10-test', ref_no: 'REQ-S10-1', requester_id: 's10' }); d.requests.push(r); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }"
                                " return r.id; })()")
        await pg.goto("http://localhost/index.html#open=requests:" + req); await pg.reload(); await pg.wait_for_selector("#modal")
        sb = pg.locator("#modal button", has_text="Send to chat")
        check(await sb.count() == 1, "request window has Send to chat")
        await sb.click(); await pg.wait_for_selector("#cs-list")
        await pg.fill("#cs-note", "Please approve today")
        await pg.click(f"#cs-list [data-to='{rid}']"); await pg.wait_for_timeout(400)
        await pg.keyboard.press("Escape")
        await pg.goto("http://localhost/index.html#chat/" + rid); await pg.wait_for_selector(".cm-rec")
        check(await pg.locator(".cm.me .cm-rec").count() >= 1, "record card shows in the room")
        await pg.wait_for_timeout(300)
        await pg.evaluate("document.getElementById('chat-msgs').scrollTop = 1e6")
        await pg.screenshot(path=f"{SHOTS}/02-project-room-phone.png")
        await pg.locator(".cm.me .cm-ro").last.click(); await pg.wait_for_timeout(400)
        check(await pg.locator("#modal").count() == 1, "Open → opens the request")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)

        # ---- Khmer dark phone: no sideways scroll ----
        await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({ theme: 'dark', lang: 'km' }))")
        for h in ("chat", "chat/" + rid):
            await pg.goto("http://localhost/index.html#" + h); await pg.reload(); await pg.wait_for_timeout(700)
            sw = await pg.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            check(sw[0] <= sw[1] + 1, "Khmer dark phone #" + h.split("/")[0] + (" room" if "/" in h else " list") + " has no sideways scroll")
            await pg.screenshot(path=f"{SHOTS}/04-km-dark-{'room' if '/' in h else 'list'}-phone.png")
        check(not errs, "no page errors on the phone: " + "; ".join(errs[:3]))
        await ctx.close()

        # ---- desktop two panes ----
        ctx = await new_context(b, phone=False); pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await login(pg, "s03", "chat/cr-p1"); await pg.wait_for_selector("#chat-msgs")
        l, r = await pg.locator(".chat-list").bounding_box(), await pg.locator(".chat-room").bounding_box()
        check(l and r and l["x"] + l["width"] <= r["x"], "desktop: list left, room right")
        check(await pg.locator("nav.nav a[href='#chat']").count() == 1, "desktop menu has Chat")
        await pg.fill("#chat-in", "Desktop message"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(300)
        check(await pg.locator(".cm.me", has_text="Desktop message").count() == 1, "Enter sends on the computer")
        await pg.screenshot(path=f"{SHOTS}/05-desktop-two-pane.png")

        # ---- security: hostile text, links and record cards (written straight into the browser demo data) ----
        XSS = "<img src=x onerror=window.__x=1>"
        await pg.evaluate("""(xss) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')), at = (n) => new Date(Date.now() - 60000 + n * 1000).toISOString();
          const mine = (pid) => d.projects.some((p) => p.id === pid && p.pm_id === 's03') || d.project_members.some((m) => m.project_id === pid && m.staff_id === 's03');
          const other = d.projects.find((p) => !mine(p.id));
          const base = d.requests.find((r) => r.requester_id !== 's03') || d.requests[0];
          const rq = Object.assign(JSON.parse(JSON.stringify(base)), { id: 'rq-sec-test', ref_no: 'REQ-SEC-1', title: 'Other project request', requester_id: 's01', project_id: other.id, status: 'Approved' });
          d.requests.push(rq);
          const msg = (id, n, o) => Object.assign({ id, created_at: at(n), room_id: 'cr-p1', sender_id: 's01', kind: 'text', body: '', attachments: [], record: null, mentions: [], edited_at: null, removed_at: null }, o);
          d.chat_messages.push(
            msg('sx-1', 1, { body: xss }),
            msg('sx-2', 2, { kind: 'file', attachments: [{ ref: 'javascript:alert(1)', name: xss, type: 'application/pdf', size: 10 }, { ref: 'data:text/html,<b>x</b>', name: 'page.html', type: 'text/html', size: 10 }] }),
            msg('sx-3', 3, { kind: 'photo', attachments: [{ ref: 'javascript:alert(1)', name: 'p.jpg', type: 'image/jpeg', size: 10 }] }),
            msg('sx-4', 4, { kind: 'record', record: { tbl: 'invoices', id: (d.invoices[0] || {}).id || 'x', label: 'Bill card' } }),
            msg('sx-5', 5, { kind: 'record', record: { tbl: 'requests', id: 'rq-sec-test', label: 'Other project request' } }),
            msg('sx-6', 6, { body: 'LEFTOVER-SECRET', attachments: [{ ref: 'data:image/png;base64,AAAA', name: 'left.png', type: 'image/png' }], removed_at: at(7) }));
          d.chat_rooms.push({ id: 'cr-g-sec', created_at: at(0), kind: 'group', project_id: '', title: xss, direct_key: '', created_by: 's01', removed_at: null });
          ['s01', 's03'].forEach((sid) => d.chat_members.push({ id: 'cm-sec-' + sid, created_at: at(0), room_id: 'cr-g-sec', staff_id: sid, role: 'member', joined_at: at(0), left_at: null, last_read_at: null, muted: false }));
          localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }""", XSS)
        # a full page load (not a hash change first: the open page could save its older copy over the test data)
        await pg.goto("http://localhost/index.html?sec=1#chat/cr-p1"); await pg.wait_for_selector(".cm[data-mid='sx-6']"); await pg.wait_for_timeout(500)
        check(await pg.evaluate("window.__x === undefined"), "hostile message text, file name and group name never run")
        check(XSS in await pg.locator(".cm[data-mid='sx-1'] .cm-tx").inner_text(), "hostile message text shows as plain text")
        check(XSS in await pg.locator(".cm[data-mid='sx-2']").inner_text(), "hostile file name shows as plain text")
        check(XSS in await pg.locator(".cl-row[data-room='cr-g-sec'] .cl-nm").inner_text(), "hostile group name shows as plain text")
        check(await pg.locator(".cm[data-mid='sx-2'] a").count() == 0 and await pg.locator(".cm[data-mid='sx-3'] img, .cm[data-mid='sx-3'] a").count() == 0, "javascript: and data:text/html links are not links")
        check(await pg.locator("#chat-msgs [href^='javascript'], #chat-msgs [src^='javascript'], #chat-msgs [href^='data:text']").count() == 0, "no javascript:/data:text link anywhere in the room")
        check(await pg.locator(".cm[data-mid='sx-2']").get_by_text("File unavailable").count() == 2, "untrusted files say File unavailable")
        t6 = await pg.locator(".cm[data-mid='sx-6']").inner_text()
        check("Message deleted" in t6 and "LEFTOVER" not in t6 and await pg.locator(".cm[data-mid='sx-6'] img").count() == 0, "a removed message shows only Message deleted")
        await pg.locator(".cm[data-mid='sx-4'] .cm-ro").click(); await pg.wait_for_timeout(400)
        check(await pg.locator("#modal").count() == 0, "a record card for a bill (invoices) does nothing")
        await pg.locator(".cm[data-mid='sx-5'] .cm-ro").click(); await pg.wait_for_timeout(400)
        check(await pg.locator("#modal").count() == 0 and await pg.locator(".toast", has_text="You cannot open this").count() >= 1, "a PM cannot open another project's request from a card")
        await pg.goto("http://localhost/index.html#chat/%E0"); await pg.wait_for_timeout(500)
        check(await pg.locator("#chat-wrap").count() == 1, "#chat/%E0 does not break the app (chat list shows)")
        await pg.goto("http://localhost/index.html#chat/cr-p1"); await pg.wait_for_selector("#chat-msgs")
        check(await pg.locator("#chat-msgs").count() == 1, "routing still works after the broken link")
        check(not errs, "no page errors on the computer: " + "; ".join(errs[:3]))
        # the cleaner (no access) has no Chat
        await login(pg, "s43", "chat"); await pg.wait_for_timeout(300)
        check(await pg.locator("#chat-wrap").count() == 0 and await pg.locator("nav.nav a[href='#chat']").count() == 0, "the Cleaner (no access) has no Chat")
        await ctx.close(); await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)


asyncio.run(main())
