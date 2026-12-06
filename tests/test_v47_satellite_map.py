"""v47 (approved by Jack): the dashboard map box shows a real satellite photo map (Esri imagery through Leaflet).
Opens on all of Cambodia; tapping a bubble or a list row flies to the site (zoom 16) with a small pin, a 200 m circle
and the project card; "All Cambodia" flies back. The rest of the map box (chips, Value/Workers/Issues, numbers, list)
is unchanged. Without Leaflet (offline) the old drawn map still works. Photo tiles are never fetched in tests."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, route as hroute

passes, fails = 0, []
def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)

Z = "document.querySelector('.msat')._map.getZoom()"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for phone in (False, True):
            tag = "phone" if phone else "desktop"
            ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1200)
            check(await pg.locator(".mapstage.sat").count() == 1, f"{tag}: satellite map is on")
            check(await pg.locator(".mapstage.sat > svg").is_hidden(), f"{tag}: old drawn map hidden")
            z0 = await pg.evaluate(Z)
            check(z0 <= 7.5, f"{tag}: opens on all of Cambodia (zoom {z0})")
            nb = await pg.locator(".sbub").count()
            check(nb >= 3, f"{tag}: project bubbles shown ({nb})")
            check(await pg.locator(".mchip").count() == 4 and await pg.locator(".mseg button").count() == 3 and await pg.locator(".mkpi > div").count() == 3, f"{tag}: chips, size switch and numbers unchanged")
            rows = await pg.locator(".mlist li[data-pid]").count()
            check(rows >= 3, f"{tag}: project list unchanged ({rows})")
            li = pg.locator(".mlist li[data-pid]").first; pid = await li.get_attribute("data-pid")
            await li.click(); await pg.wait_for_timeout(2000)
            z1 = await pg.evaluate(Z)
            check(abs(z1 - 16) < 0.01, f"{tag}: tap a project flies to its site (zoom {z1})")
            check(await pg.locator(f".spin[data-pid='{pid}'] b").count() == 1, f"{tag}: small pin with project code at the site")
            check(await pg.locator(".sbub").count() == 0, f"{tag}: no big bubbles when zoomed in")
            check(await pg.locator(".mtip.show .mt").count() == 1 and "Open project" in await pg.inner_text(".mtip"), f"{tag}: project card shown")
            check(await pg.locator(".msat path.leaflet-interactive, .msat path").count() >= 3, f"{tag}: border and 200 m circle drawn")
            check(await pg.locator(".mback").is_visible(), f"{tag}: All Cambodia button shown")
            await pg.click(".mback"); await pg.wait_for_timeout(1600)
            z2 = await pg.evaluate(Z)
            check(z2 <= 7.5 and await pg.locator(".mtip.show").count() == 0 and await pg.locator(".mback").is_hidden(), f"{tag}: All Cambodia flies back (zoom {z2})")
            # cluster / bubble tap and the zoom buttons
            await pg.locator(".sbub").first.click(); await pg.wait_for_timeout(1500)
            check(await pg.evaluate(Z) > z2, f"{tag}: tapping a bubble zooms in")
            await pg.click(".mzoom button[data-z=reset]"); await pg.wait_for_timeout(1500)
            check(await pg.evaluate(Z) <= 7.5, f"{tag}: ⤢ shows all Cambodia")
            zr = await pg.evaluate(Z)
            await pg.click(".mzoom button[data-z=in]"); await pg.wait_for_timeout(600)
            check(await pg.evaluate(Z) > zr, f"{tag}: + zooms in")
            # filter chip keeps working
            await pg.click(".mchip.risk"); await pg.wait_for_timeout(1200)
            check(await pg.locator(".mapstage.sat").count() == 1 and await pg.locator(".mlist li[data-pid]").count() <= rows, f"{tag}: At risk filter redraws the satellite map")
            await pg.screenshot(path=f"/tmp/v47-{tag}.png", full_page=True)
            await ctx.close()
        # Khmer
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.add_init_script("try{localStorage.setItem('gid-ui', JSON.stringify({theme:'light',lang:'km'}))}catch(e){}")
        await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1200)
        await pg.locator(".mlist li[data-pid]").first.click(); await pg.wait_for_timeout(1800)
        check("កម្ពុជា" in await pg.inner_text(".mback"), "Khmer: All Cambodia button translated")
        await ctx.close()
        # offline: Leaflet does not load -> the old drawn map keeps working
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        async def noleaf(r):
            if "leaflet" in r.request.url: return await r.abort()
            return await hroute(r)
        await ctx.route("**/*", noleaf)
        await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1200)
        check(await pg.locator(".mapstage.sat").count() == 0 and await pg.locator(".mapstage svg .mpin").count() >= 3, "offline: drawn map with bubbles still shown")
        await pg.locator(".mlist li[data-pid]").last.click(); await pg.wait_for_timeout(900)
        check(await pg.locator(".mtip.show").count() == 1, "offline: tapping a project still shows its card")
        await ctx.close()
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", fails); sys.exit(1)

asyncio.run(main())
