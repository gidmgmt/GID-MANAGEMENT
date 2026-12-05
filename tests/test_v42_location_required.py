"""v42 (asked by Jack): a site report cannot be sent when the phone gives no location; a window explains how to
turn location on (iPhone and Android). Away from site still needs a reason; editing a sent report is not blocked."""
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

async def open_form(pg):
    await login(pg, "s11", "daily"); await pg.wait_for_timeout(300)
    await pg.evaluate("() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)); d.daily_reports = d.daily_reports.filter(r => !(r.author_id==='s11' && r.report_date==='2026-12-04' && r.session==='Morning')); localStorage.setItem(k, JSON.stringify(d)); }")
    await login(pg, "s11", "daily"); await pg.wait_for_timeout(300)
    await pg.click(".main .btn.primary:has-text('Site report')"); await pg.wait_for_timeout(1500)
    await pg.click("#modal .sessions button:has-text('Morning')"); await pg.wait_for_timeout(300)
    await pg.fill('#modal [data-f="plan"]', "Ceiling grid level 3")
    await pg.fill('#modal [data-f="manpower"]', "10")

async def count(pg):
    return await pg.evaluate("() => JSON.parse(localStorage.getItem('gid-demo-v6')).daily_reports.filter(r => r.author_id==='s11' && r.session==='Morning' && r.report_date==='2026-12-04').length")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for phone in (True, False):
            tag = "phone" if phone else "desktop"
            ctx = await new_context(b, phone=phone, permissions=[]); pg = await ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            await pg.clock.install(time="2026-12-04T01:30:00Z")
            await open_form(pg)
            check(await pg.locator("#sd-loc", has_text="Location is off").count() == 1, f"{tag}: red bar says location is off")
            check(await pg.locator('#sd-loc [data-f="loc_note"]').count() == 0, f"{tag}: no reason box (a reason no longer lets you send)")
            await pg.click("#sd-go"); await pg.wait_for_timeout(500)
            check(await pg.locator("#modal .lochelp").count() == 1, f"{tag}: Send shows the Turn on location window")
            txt = await pg.locator("#modal .lochelp").inner_text()
            await pg.screenshot(path=f"/tmp/loc-{tag}.png")
            t = txt.lower(); check("iphone" in t and "android" in t and "location services" in t and "permissions" in t, f"{tag}: window has iPhone and Android steps")
            check(await count(pg) == 0, f"{tag}: report not sent")
            await pg.click("#modal .form-actions .btn:has-text('Close')"); await pg.wait_for_timeout(300)
            check(await pg.locator("#sd-go").count() == 1 and await pg.input_value('#modal [data-f="plan"]') == "Ceiling grid level 3", f"{tag}: Close goes back to the report with the text kept")
            await pg.click("#sd-lochelp"); await pg.wait_for_timeout(300)
            check(await pg.locator("#modal .lochelp").count() == 1, f"{tag}: How to turn on location button opens the window")
            # location turned on, then Try again -> on site -> sends
            await ctx.grant_permissions(["geolocation"]); await ctx.set_geolocation({"latitude": 11.5564, "longitude": 104.9282})
            await pg.evaluate("() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)); }")
            await pg.click("#modal .form-actions .btn:has-text('Try again')"); await pg.wait_for_timeout(1500)
            bar = await pg.locator("#sd-loc").inner_text()
            check("Location is off" not in bar, f"{tag}: Try again finds the location ({bar[:40]!r})")
            await ctx.close()
        # away from site: still allowed with a reason
        ctx = await new_context(b, phone=True, geolocation={"latitude": 11.60, "longitude": 104.95}, permissions=["geolocation"]); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.clock.install(time="2026-12-04T01:30:00Z")
        await open_form(pg)
        check(await pg.locator("#sd-loc", has_text="Away from site").count() == 1, "away: Away from site bar")
        await pg.fill('#sd-loc [data-f="loc_note"]', "Writing at the office after the site walk")
        await pg.click("#sd-go"); await pg.wait_for_timeout(1500)
        check(await count(pg) == 1, "away: sends with a reason")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
