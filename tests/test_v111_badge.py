"""v111 notification badge + sound (works while GID is open).
Checks: browser tab title "(N) " = unread alerts + unread chat, red-dot tab picture (data: URL) and back, setAppBadge(N) /
clearAppBadge, a chime for a NEW alert or chat message from someone else (not on first load, not for my own alert, not when
muted), the "Sound for new alerts" switch saved per person, its Khmer label.
Run from the repo root:  python3 tests/test_v111_badge.py   (exit code 1 if anything fails). Local mode only (tests/harness.py)."""
import asyncio, os, sys, re
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []


def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)


# stubs: the app icon number and the browser sound (counts the notes played)
STUBS = """
window.__badge = []; window.__osc = 0;
try { navigator.setAppBadge = (n) => { window.__badge.push(n); return Promise.resolve(); };
      navigator.clearAppBadge = () => { window.__badge.push(0); return Promise.resolve(); }; } catch (e) {}
class FakeParam { setValueAtTime() {} linearRampToValueAtTime() {} exponentialRampToValueAtTime() {} }
class FakeNode { constructor() { this.gain = new FakeParam(); this.frequency = new FakeParam(); this.delayTime = new FakeParam(); } connect() {} start() {} stop() {} }
class FakeCtx { constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
  resume() { return Promise.resolve(); } createOscillator() { window.__osc++; return new FakeNode(); } createGain() { return new FakeNode(); }
  createBuffer() { return {}; } createDelay() { return new FakeNode(); } createBiquadFilter() { return new FakeNode(); } createBufferSource() { return new FakeNode(); } }
window.AudioContext = FakeCtx; window.webkitAudioContext = FakeCtx;
"""

# writes into the demo data from a second page (same browser): the app page hears it like news from another person
PUSH = """([tbl, row]) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); d[tbl].push(row); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }"""


async def title_n(pg):
    t = await pg.title(); m = re.match(r"^\((\d+\+?)\) ", t)
    return (int(m.group(1).rstrip("+")) if m else 0), t


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b)
        await ctx.add_init_script(STUBS)
        pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await login(pg, "s01", "dashboard")
        # chats read for s01, so the number is only the alerts at first
        await pg.evaluate("""() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); const now = new Date().toISOString();
          d.chat_members.forEach((m) => { if (m.staff_id === 's01') m.last_read_at = now; }); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }""")
        await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(900)
        alerts = await pg.evaluate("() => JSON.parse(localStorage.getItem('gid-demo-v6')).notifications.filter((x) => x.to_id === 's01' && !x.read && x.kind !== 'chat').length")
        n, t = await title_n(pg)
        check(alerts > 0 and n == min(alerts, 99) and t.endswith("GID Management System · Demo"), f"title shows ({alerts}) unread alerts: {t!r}")
        fav = await pg.evaluate("document.querySelector('link[rel=icon]').getAttribute('href')")
        check(fav.startswith("data:image/png"), "tab picture has the red number (data: URL)")
        bd = await pg.evaluate("window.__badge")
        check(bd and bd[-1] == alerts, f"setAppBadge called with N (calls {bd})")
        check(await pg.evaluate("window.__osc") == 0, "no chime on first load")

        # read everything: title, picture and app icon go back
        await pg.click("#bell"); await pg.wait_for_selector("#drawer")
        await pg.get_by_role("button", name="Mark all as read").click(); await pg.wait_for_timeout(900)
        n, t = await title_n(pg)
        check(n == 0 and t == "GID Management System · Demo", f"title back to normal after reading: {t!r}")
        fav = await pg.evaluate("document.querySelector('link[rel=icon]').getAttribute('href')")
        check(fav == "img/icon-64.png", f"tab picture back to the GID icon ({fav[:30]})")
        check((await pg.evaluate("window.__badge"))[-1] == 0, "clearAppBadge at 0")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await pg.mouse.click(5, 790)  # a first tap (unlocks sound in real browsers)

        # v115: news that comes in while GID is opening: counted, but no chime (quiet 8 s after start)
        pg2 = await ctx.new_page(); await pg2.goto("http://localhost/privacy.html")
        await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(1500)
        o0 = await pg.evaluate("window.__osc"); now = await pg.evaluate("new Date().toISOString()")
        await pg2.evaluate(PUSH, ["notifications", {"id": "t115q", "to_id": "s01", "actor_id": "s02", "title": "While opening", "body": "x", "tbl": "requests", "record_id": "", "read": False, "at": now, "kind": "info", "module": "requests"}])
        await pg.wait_for_timeout(1500)
        n, t = await title_n(pg)
        check(n == 1 and await pg.evaluate("window.__osc") == o0, f"v115: alert while GID opens counts (1) but no chime ({t!r})")
        await pg.click("#bell"); await pg.wait_for_selector("#drawer")
        await pg.get_by_role("button", name="Mark all as read").click(); await pg.wait_for_timeout(600)
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(8000)
        await pg.mouse.click(5, 790)
        await pg.evaluate("window.__osc = 0")
        # a new alert from someone else: number 1 + chime
        now = await pg.evaluate("new Date().toISOString()")
        await pg2.evaluate(PUSH, ["notifications", {"id": "t111a", "to_id": "s01", "actor_id": "s02", "title": "Test alert", "body": "x", "tbl": "requests", "record_id": "", "read": False, "at": now, "kind": "info", "module": "requests"}])
        await pg.wait_for_timeout(1500)
        n, t = await title_n(pg)
        check(n == 1, f"new alert shows (1): {t!r}")
        osc = await pg.evaluate("window.__osc")
        check(osc == 6, f"chime played for a new alert (notes {osc})")
        check((await pg.evaluate("window.__badge"))[-1] == 1, "app icon number 1")

        # my own alert: no chime (wait past the 4 s gap first)
        await pg.wait_for_timeout(4200)
        now = await pg.evaluate("new Date().toISOString()")
        await pg2.evaluate(PUSH, ["notifications", {"id": "t111b", "to_id": "s01", "actor_id": "s01", "title": "Own", "body": "x", "tbl": "requests", "record_id": "", "read": False, "at": now, "kind": "info", "module": "requests"}])
        await pg.wait_for_timeout(1500)
        n, _ = await title_n(pg)
        check(n == 2 and await pg.evaluate("window.__osc") == 6, "own alert counts but gives no chime")

        # a new chat message from someone else (room not open): chime
        await pg.wait_for_timeout(3000)
        now = await pg.evaluate("new Date().toISOString()")
        rid, who = await pg.evaluate("""() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6'));
          for (const m of d.chat_members.filter((x) => x.staff_id === 's01' && !x.left_at && !x.muted)) { const o = d.chat_members.find((x) => x.room_id === m.room_id && x.staff_id !== 's01' && !x.left_at); if (o) return [m.room_id, o.staff_id]; } return ['', '']; }""")
        check(bool(rid), f"s01 has a chat room ({rid}, other person {who})")
        await pg2.evaluate(PUSH, ["chat_messages", {"id": "t111c", "room_id": rid, "sender_id": who, "kind": "text", "body": "hello", "attachments": [], "record": None, "mentions": [], "created_at": now}])
        await pg.wait_for_timeout(1500)
        n, _ = await title_n(pg)
        check(n == 3, f"chat message counts in N ({n})")
        check(await pg.evaluate("window.__osc") == 12, "chime for a new chat message")

        # mute in the person menu: saved per person, no chime
        await pg.click("#who"); await pg.wait_for_selector("#snd-tg")
        check(await pg.is_checked("#snd-tg"), "sound is on by default")
        await pg.uncheck("#snd-tg")
        check(await pg.evaluate("localStorage.getItem('gid-sound-s01')") == "0", "switch saved as gid-sound-s01 = 0")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(4300)
        now = await pg.evaluate("new Date().toISOString()")
        await pg2.evaluate(PUSH, ["notifications", {"id": "t111d", "to_id": "s01", "actor_id": "s03", "title": "Muted", "body": "x", "tbl": "requests", "record_id": "", "read": False, "at": now, "kind": "info", "module": "requests"}])
        await pg.wait_for_timeout(1500)
        n, _ = await title_n(pg)
        check(n == 4 and await pg.evaluate("window.__osc") == 12, "muted: number goes up, no chime")

        # Khmer label
        await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))")
        await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(600)
        await pg.click("#who"); await pg.wait_for_selector("#snd-tg"); await pg.wait_for_timeout(300)
        lab = (await pg.inner_text(".snd-t b")).strip()
        check(lab == "សំឡេងសម្រាប់ដំណឹងថ្មី", f"Khmer label of the switch ({lab})")
        check(not await pg.is_checked("#snd-tg"), "mute kept after reload")
        sw = await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        check(sw, "no sideways scroll with the menu open")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)


asyncio.run(main())
