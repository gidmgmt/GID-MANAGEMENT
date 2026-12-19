"""v47 dashboard layout, updated for v92 (approved by Jack): KPIs → "Needs your attention" → map | Requests + Daily reports today →
"More details" box with tabs (Sites today, This week, Projects, Site visits, Design team, Money, S-curve, Stock, MD checks).
Tabs switch without redrawing the page, the chosen tab is kept after a redraw, and nothing is wider than a phone."""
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
                check(await pg.locator(".dz .kpis .kpi").count() == 4, f"{t}: 4 KPI boxes")
                check(await pg.locator(".dz-att").count() == 1, f"{t}: Needs your attention bar")
                check(await pg.locator(".dz-row .mapcard .mapstage.sat").count() == 1, f"{t}: satellite map in the map card")
                check(await pg.locator(".dz-side .tcard[data-tabs=req]").count() == 1 and await pg.locator(".dz-side .dz-rep").count() == 1, f"{t}: Requests and Daily reports beside the map")
                if not phone:
                    mx = await pg.locator(".dz-row .mapcard").evaluate("e => e.getBoundingClientRect().width")
                    sx = await pg.locator(".dz-side").evaluate("e => e.getBoundingClientRect().width")
                    check(mx > sx * 1.3, f"{t}: map card wider than the side column ({mx:.0f} / {sx:.0f})")
                more = pg.locator(".dz-more"); btns = more.locator(".dz-tabs button")
                check(await btns.count() == 9, f"{t}: More details has 9 tabs ({await btns.count()})")
                for i in range(await btns.count()):
                    await btns.nth(i).click(); await pg.wait_for_timeout(200)
                    check(await more.locator(".dz-pane:not([hidden])").count() == 1, f"{t}: tab {i} shows one pane")
                check(await pg.locator(".mapstage.sat").count() == 1, f"{t}: switching tabs keeps the satellite map")
                await more.locator(".dz-tabs button[data-k=proj]").click(); await pg.wait_for_timeout(200)
                check(await more.locator(".dz-pane:not([hidden]) .pcard").count() >= 3, f"{t}: Projects tab shows project cards")
                await more.locator(".dz-tabs button[data-k=svr]").click(); await pg.wait_for_timeout(200)
                check(await more.locator(".dz-pane:not([hidden]) .svrstats").count() == 1, f"{t}: Site visits tab")
                req = pg.locator(".tcard[data-tabs=req]")
                await req.locator(".ttabs button").nth(1).click(); await pg.wait_for_timeout(300)
                check(await req.locator(".tpane:not([hidden]) li").count() >= 1, f"{t}: Requests Recent tab")
                await pg.click(".mchip.ok"); await pg.wait_for_timeout(700)
                check(await pg.locator(".dz-tabs button.on").get_attribute("data-k") == "svr", f"{t}: chosen tab kept after a redraw")
                # chips and names open in place
                if await pg.locator(".dz-chip").count():
                    await pg.locator(".dz-chip").first.click(); await pg.wait_for_timeout(300)
                    check(await pg.locator(".dz-panel:not([hidden]) li button").count() >= 1, f"{t}: tapping a chip lists its items")
                await pg.locator(".dz-tog").click(); await pg.wait_for_timeout(300)
                check(await pg.locator(".dz-names:not([hidden]) .rc-l li").count() >= 2, f"{t}: names shown after the toggle")
                check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), f"{t}: no sideways page scroll")
                if lang == "km":
                    txt = await pg.locator(".dz-req h2").inner_text()
                    check(txt.strip() != "Requests", f"{t}: box title in Khmer")
                await pg.screenshot(path=f"/tmp/v47-dash-{tag}-{lang}.png", full_page=True)
                await ctx.close()
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        for who in ("s33", "s03", "s31", "s34"):
            await login(pg, who, "dashboard"); await pg.wait_for_timeout(1200)
            n = await pg.locator(".dz-tabs button").count()
            check(n >= 7, f"{who}: dashboard loads with {n} detail tabs")
        await ctx.close()
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", fails); sys.exit(1)

asyncio.run(main())
