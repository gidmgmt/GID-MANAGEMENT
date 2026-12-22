"""v72: money is never rounded: $9,749.50 stays $9,749.50 (cards, bar labels, tables); whole amounts stay $9,750."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login
passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b, viewport={"width": 1440, "height": 900})
        await ctx.add_init_script("window.GID_TEST_AP = [['Cent Supply', 'DEMO-101', 'CS-1', -5, 10, 9749.5, 0], ['Small Co', 'DEMO-101', 'SC-2', -2, 20, 1234.56, 0]]")
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1500)
        await pg.locator(".dz-tabs button", has_text="Money").click(); await pg.wait_for_timeout(600)  # v92: money is a tab in More details
        await pg.locator(".arap select").first.select_option(value=await pg.evaluate("[...document.querySelector('.arap select').options].find(o => /DEMO-101/.test(o.textContent)).value")); await pg.wait_for_timeout(800)  # v101: All projects is the default
        out = await pg.evaluate("() => [0, 9750, 9749.5, 1234.56, -9749.5, 0.1, 1e6].map(v => window.GID_money ? window.GID_money(v) : null)")
        check(out == ["$0", "$9,750", "$9,749.50", "$1,234.56", "-$9,749.50", "$0.10", "$1,000,000"], f"money format {out}")
        txt = await pg.locator(".arap").first.inner_text()
        check("$10,984.06" in txt, f"payable total keeps cents ({[l for l in txt.splitlines() if '$' in l][:4]})")
        # v110: one chart (Billed / Received / Spent per month); the bars carry the exact amount, the tooltip shows it with cents
        spent = await pg.evaluate("() => [...document.querySelectorAll('.arap .bk[data-j=\"2\"]')].reduce((a, g) => a + Number(g.dataset.v), 0)")
        check(abs(spent - 10984.06) < 0.001, f"Spent bars keep the exact amount ({spent})")
        i = await pg.evaluate("() => [...document.querySelectorAll('.arap .bk[data-j=\"2\"]')].find(g => Number(g.dataset.v) > 0).dataset.i")
        await pg.locator(f'.arap .mcol[data-i="{i}"] > rect').first.hover(force=True); await pg.wait_for_timeout(300)
        tip = await pg.locator(".arap .tip").inner_text()
        check("$10,984.06" in tip or "$9,749.50" in tip, f"tooltip shows exact money ({tip[:80]})")
        check(not errs, f"no errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)
asyncio.run(main())
