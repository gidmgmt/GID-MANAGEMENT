"""v41: help videos. The sign-in screen has a Help video link that plays only chapters 2 and 3; inside the app,
everyone has Help videos (chapters 1-21; chapter 22 only for QS, DC and MD) with their own team shown first; every video and poster file exists."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, ROOT

passes, fails = 0, []
def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        # 1. sign-in screen (not remembered): link opens chapters 2 and 3 only
        for phone in (False, True):
            ctx = await new_context(b, phone=phone, remembered_device=False); pg = await ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            await pg.goto("http://localhost/index.html"); await pg.wait_for_selector("#ghelp")
            tag = "phone" if phone else "desktop"
            check(await pg.locator("#ghelp").is_visible(), f"{tag}: Help video link on the sign-in screen")
            await pg.click("#ghelp"); await pg.wait_for_selector("#hv-box")
            items = await pg.evaluate("() => [...document.querySelectorAll('#hv-box .hv-item')].map(b => +b.dataset.no)")
            check(items == [2, 3], f"{tag}: sign-in player lists only chapters 2 and 3 ({items})")
            src = await pg.evaluate("() => document.querySelector('#hv-video').getAttribute('src')")
            check("GID-Help-02-" in (src or ""), f"{tag}: starts with chapter 2")
            await pg.click("#hv-box .hv-item[data-no='3']")
            src = await pg.evaluate("() => document.querySelector('#hv-video').getAttribute('src')")
            check("GID-Help-03-" in (src or ""), f"{tag}: chapter 3 plays when chosen")
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
            check(await pg.locator("#hv-box").count() == 0, f"{tag}: Escape closes the player")
            await ctx.close()
        # 2. inside the app: every role has Help videos; own team first
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        for who, team, _ in (("s11", "site", 6), ("s20", "design", 11), ("s03", "pm", 14), ("s34", "all", 1), ("s31", "all", 1), ("s30", None, None), ("s01", None, None)):
            await login(pg, who, "help"); await pg.wait_for_timeout(300)
            check(await pg.locator(".rail a[href='#help']").count() == 1, f"{who}: Help videos in the menu")
            nos = await pg.evaluate("() => [...document.querySelectorAll('.hv-card small')].map(s => +s.textContent.match(/\\d+/)[0])")
            R = {"site": [*range(6, 11), 18], "design": [*range(11, 14), 21], "pm": [*range(14, 18), 19], "all": []}
            check((22 in nos) == (who in ("s31", "s30", "s01")), f"{who}: chapter 22 only for QS, DC and MD")
            if team: check(set(nos) == set(range(1, 6)) | {20} | set(R[team]) | ({22} if who == "s31" else set()), f"{who}: Everyone + own team chapters ({nos})")
        await pg.click(".hv-filter button:has-text('All chapters')"); await pg.wait_for_timeout(300)
        n = await pg.locator(".hv-card").count()
        check(n == 22, f"All chapters shows 22 videos ({n})")
        await pg.locator(".hv-card").nth(16).click(); await pg.wait_for_selector("#hv-box")
        check(await pg.locator("#hv-box .hv-item").count() == 22, "in-app player lists all 22")
        await pg.click("#hv-box .hv-x")
        # Khmer
        await pg.evaluate("() => { window.I18N && I18N.set ? I18N.set('km') : 0 }")
        # 4. material request: typing a quantity then pressing "+ Add item" / "Submit request" works on the first tap
        await login(pg, "s11", "home"); await pg.wait_for_timeout(300)
        await pg.click(".main button:has-text('New request')"); await pg.click("#modal button:has-text('Material')"); await pg.wait_for_timeout(300)
        v = await pg.evaluate("() => [...document.querySelector('[data-i=\"0\"][data-k=item_id]').options].find(o => o.value && o.value !== '__new').value")
        await pg.select_option('[data-i="0"][data-k="item_id"]', v); await pg.wait_for_timeout(200)
        await pg.click('[data-i="0"][data-k="qty"]'); await pg.keyboard.type("5")
        await pg.click("#mr-add"); await pg.wait_for_timeout(200)
        check(await pg.locator('[data-k="item_id"]').count() == 2, "first tap on + Add item adds a line")
        check(await pg.input_value('[data-i="0"][data-k="qty"]') == "5", "typed quantity kept")
        await pg.click("#mr-rm, [data-rm='1']"); await pg.wait_for_timeout(200)
        await pg.click('[data-i="0"][data-k="qty"]'); await pg.keyboard.press("End"); await pg.keyboard.type("0")
        n0 = await pg.evaluate("() => JSON.parse(localStorage.getItem('gid-demo-v6')).requests.length")
        await pg.click("#mr-go"); await pg.wait_for_timeout(600)
        n1 = await pg.evaluate("() => JSON.parse(localStorage.getItem('gid-demo-v6')).requests.length")
        check(n1 == n0 + 1, "first tap on Submit request sends it")
        # 3. files
        chs = await pg.evaluate("() => GID_HELP.chapters.map(c => [c.src.split('?')[0], c.poster.split('?')[0]])")
        missing = [f for pair in chs for f in pair if not os.path.isfile(os.path.join(ROOT, f))]
        check(not missing, f"every video and poster file exists ({missing[:4]})")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
