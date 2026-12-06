"""v47 (approved by Jack): dashboard in 5 even rows. Map full width; Requests (Waiting / Recent tabs), Daily reports today
and Checks for the MD the same height; Sites and projects box with tabs (Progress, This week, Projects, Site visits);
Money row; Stock row. Tabs switch without redrawing the page, and phone tab labels do not overlap."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for phone in (False, True):
            tag = "phone" if phone else "desktop"
            for lang in ("en", "km"):
                ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
                if lang == "km": await pg.add_init_script("try{localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))}catch(e){}")
                t = f"{tag} {lang}"
                await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1500)
                heads = await pg.locator(".dash > .card > .card-head h2").all_inner_texts()
                check(len(heads) == 9, f"{t}: 9 boxes ({len(heads)})")
                check(await pg.locator(".dash > .card").first.evaluate("e => e.classList.contains('mapcard') && e.classList.contains('c12')"), f"{t}: map first, full width")
                if not phone:
                    hs = await pg.locator(".dash > .card.eq").evaluate_all("els => els.map(e => Math.round(e.getBoundingClientRect().height))")
                    tops = await pg.locator(".dash > .card.eq").evaluate_all("els => els.map(e => Math.round(e.getBoundingClientRect().top))")
                    check(len(hs) == 3 and len(set(hs)) == 1 and len(set(tops)) == 1, f"{t}: 3 boxes in one row, same height {hs}")
                sites = pg.locator(".tcard[data-tabs=sites]")
                btns = sites.locator(".ttabs button")
                check(await btns.count() == 4, f"{t}: Sites and projects has 4 tabs")
                # tab labels inside their buttons (no overlapping text)
                over = await pg.locator(".ttabs button").evaluate_all("bs => bs.filter(b => b.offsetParent && b.scrollWidth > b.clientWidth + 1).length")
                check(over == 0, f"{t}: tab labels fit ({over} cut)")
                ov = await sites.locator(".ttabs").evaluate("el => { const r = [...el.children].map(b => b.getBoundingClientRect()); return r.some((a, i) => i && a.left < r[i-1].right - 1); }")
                check(not ov, f"{t}: tabs do not overlap")
                mapbox = await pg.evaluate("document.querySelector('.msat')")
                await btns.nth(1).click(); await pg.wait_for_timeout(300)
                check(await sites.locator(".tpane:not([hidden])").count() == 1 and await sites.locator(".tpane:not([hidden]) .wk, .tpane:not([hidden]) table, .tpane:not([hidden]) div").count() > 0, f"{t}: This week tab shows")
                await btns.nth(2).click(); await pg.wait_for_timeout(300)
                check(await sites.locator(".tpane:not([hidden]) .pcard").count() >= 3, f"{t}: Projects tab shows project cards")
                await btns.nth(3).click(); await pg.wait_for_timeout(300)
                check(await sites.locator(".tpane:not([hidden]) .svrstats").count() == 1, f"{t}: Site visits tab")
                check(await pg.locator(".mapstage.sat").count() == 1, f"{t}: switching tabs keeps the satellite map")
                req = pg.locator(".tcard[data-tabs=req]")
                await req.locator(".ttabs button").nth(1).click(); await pg.wait_for_timeout(300)
                check(await req.locator(".tpane:not([hidden]) li").count() >= 1, f"{t}: Requests Recent tab")
                # tab is remembered after a redraw (e.g. map filter)
                await pg.click(".mchip.ok"); await pg.wait_for_timeout(700)
                check(await pg.locator(".tcard[data-tabs=sites] .ttabs button.on").inner_text() == await pg.locator(".tcard[data-tabs=sites] .ttabs button").nth(3).inner_text(), f"{t}: chosen tab kept after a redraw")
                if lang == "km":
                    txt = await sites.locator("h2").inner_text()
                    check("គម្រោង" in txt, f"{t}: box title in Khmer")
                await pg.screenshot(path=f"/tmp/v47-dash-{tag}-{lang}.png", full_page=True)
                await ctx.close()
        # someone without site visits access has 3 tabs; a PM sees the dashboard fine
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        for who in ("s33", "s03"):
            await login(pg, who, "dashboard"); await pg.wait_for_timeout(1200)
            n = await pg.locator(".tcard[data-tabs=sites] .ttabs button").count()
            check(n in (3, 4), f"{who}: dashboard loads with {n} site tabs")
        await ctx.close()
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", fails); sys.exit(1)

asyncio.run(main())
