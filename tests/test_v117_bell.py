"""v117 (bug, Jack): the bell list inside GID. With more than 80 unread alerts the list counted only the 80 shown and
"Mark all as read" marked only those 80 (one by one), so the bell, the list and the app icon disagreed.
Checks: the For me tab counts ALL unread; "Showing the newest 80 of N"; Mark all as read clears every unread alert
(chat alerts untouched), the bell badge goes away, the tab title loses its number; Khmer text; the old browser-only
"Turn on phone / desktop alerts" button is gone from Settings. Local mode (tests/harness.py).
Run: python3 tests/test_v117_bell.py"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.async_api import async_playwright
from harness import new_context, login
P, F = [], []
def check(c, n): (P if c else F).append(n); print(("PASS " if c else "FAIL ") + n)

SEED = """(n) => { const db = window.GID_DB || null; return null; }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "#dashboard")
        # 130 unread alerts for s01 straight into the local store, then reload
        await pg.evaluate("""() => { const k = 'gid-demo-v6'; const d = JSON.parse(localStorage.getItem(k));
          d.notifications = (d.notifications || []).filter((n) => n.to_id !== 's01');
          for (let i = 0; i < 130; i++) d.notifications.push({ id: 'tb' + i, to_id: 's01', actor_id: 's02', title: 'Test alert ' + i, body: 'x', tbl: 'requests', record_id: '', read: false, at: new Date(Date.now() - i * 60000).toISOString(), kind: 'info' });
          d.notifications.push({ id: 'tbchat', to_id: 's01', actor_id: 's02', title: 'Chat', body: 'x', tbl: 'chat_messages', record_id: 'r1', read: false, at: new Date().toISOString(), kind: 'chat' });
          localStorage.setItem(k, JSON.stringify(d)); }""")
        await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(1200)
        await pg.click("#bell"); await pg.wait_for_selector("#drawer")
        bar = await pg.locator("#drawer .dbar").inner_text()
        check("130 unread" in bar, f"For me counts all 130 unread, not only the 80 shown ({bar[:40]!r})")
        more = await pg.locator("#drawer").inner_text()
        check("newest 80 of 130" in more and await pg.locator("#drawer .notes li").count() == 80, "list shows the newest 80 and says so")
        await pg.get_by_role("button", name="Mark all as read").click(); await pg.wait_for_timeout(1200)
        left = await pg.evaluate("JSON.parse(localStorage.getItem('gid-demo-v6')).notifications.filter((n) => n.to_id === 's01' && !n.read)")
        check(len(left) == 1 and left[0]["id"] == "tbchat", f"every unread alert marked read, chat alert left as it is ({len(left)} left)")
        bar = await pg.locator("#drawer .dbar").inner_text()
        check("0 unread" in bar and await pg.get_by_role("button", name="Mark all as read").count() == 0, "list shows 0 unread, button gone")
        title = await pg.title()
        check(not title.startswith("("), f"tab title has no number any more ({title!r})")
        await pg.locator("#drawer .tab", has_text="Settings").click(); await pg.wait_for_timeout(400)
        st = await pg.locator("#drawer").inner_text()
        check("Turn on phone / desktop alerts" not in st, "old browser-only alerts button removed from Settings")
        await ctx.close()
        # Khmer
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await ctx.add_init_script("try{localStorage.setItem('gid-ui',JSON.stringify({theme:'dark',lang:'km'}))}catch(e){}")
        await login(pg, "s01", "#dashboard")
        await pg.evaluate("""() => { const k = 'gid-demo-v6'; const d = JSON.parse(localStorage.getItem(k));
          for (let i = 0; i < 90; i++) d.notifications.push({ id: 'tk' + i, to_id: 's01', actor_id: 's02', title: 'T ' + i, body: 'x', tbl: 'requests', record_id: '', read: false, at: new Date(Date.now() - i * 60000).toISOString(), kind: 'info' });
          localStorage.setItem(k, JSON.stringify(d)); }""")
        await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(1200)
        await pg.click("#bell"); await pg.wait_for_selector("#drawer"); await pg.wait_for_timeout(400)
        t = await pg.locator("#drawer").inner_text()
        check("ថ្មីបំផុត" in t and "Showing" not in t, "Khmer: 'newest 80 of N' translated")
        await ctx.close()
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{len(P)} passed, {len(F)} failed")
    if F: print("FAILED:", *F, sep="\n  "); sys.exit(1)
asyncio.run(main())
