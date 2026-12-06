"""v48 (approved by Jack): project code GID-<NAME>-<number> with a live preview in New project and Project settings.
Project settings (MD, QS, System Admin, the project's PM) can correct the name part; the number stays the same.
An old-style code (DEMO-101) stays unless the short name is changed. The change is in the activity log."""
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

DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
async def code(pg, pid):
    return await pg.evaluate(f"() => {DB}.projects.find(p => p.id === '{pid}').code")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for phone in (False, True):
            tag = "phone" if phone else "desktop"
            ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            await login(pg, "s01", "projects"); await pg.wait_for_timeout(400)
            # a misspelt GID code on p1, and an old-style code on p2
            await pg.evaluate("""() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)); d.projects.find(p=>p.id==='p1').code='GID-RIVERSID-001'; localStorage.setItem(k, JSON.stringify(d)); }""")
            # New project preview
            await login(pg, "s01", "projects"); await pg.wait_for_timeout(400)
            await pg.click(".main button:has-text('New project')"); await pg.wait_for_selector("#mform")
            check(await pg.locator("#codeprev").count() == 1, f"{tag}: New project shows the code preview")
            await pg.fill('#mform input[name="code_name"]', "Orchid Tower"); await pg.wait_for_timeout(150)
            pv = await pg.inner_text("#codeprev .cp-code")
            check(pv.startswith("GID-ORCHID-TOWER-") and pv[-3:].isdigit(), f"{tag}: preview updates while typing ({pv})")
            await pg.fill('#mform input[name="code_name"]', ""); await pg.wait_for_timeout(100)
            check(await pg.locator("#codeprev.empty").count() == 1, f"{tag}: empty short name shows a grey example")
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
            # Project settings: correct the name part, number stays
            await login(pg, "s03", "projects/p1"); await pg.wait_for_timeout(400)
            await pg.locator(".main .btn", has_text="Project settings").first.click(); await pg.wait_for_selector("#mform")
            check(await pg.input_value('#mform input[name="code_name"]') == "RIVERSID", f"{tag}: settings start with the current short name")
            await pg.fill('#mform input[name="code_name"]', "riverside"); await pg.wait_for_timeout(150)
            check(await pg.inner_text("#codeprev .cp-code") == "GID-RIVERSIDE-001", f"{tag}: preview keeps the number 001")
            check("GID-RIVERSID-001" in await pg.inner_text("#codeprev"), f"{tag}: preview shows the old code")
            await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(700)
            check(await code(pg, "p1") == "GID-RIVERSIDE-001", f"{tag}: PM of the project corrected the code")
            log = await pg.evaluate(f"() => {DB}.audit_log.map(a => a.summary).filter(s => /GID-RIVERSID-001 → GID-RIVERSIDE-001/.test(s))")
            check(len(log) >= 1, f"{tag}: old and new code in the activity log")
            check("GID-RIVERSIDE-001" in await pg.inner_text(".main"), f"{tag}: project page shows the new code")
            # old-style code stays when only other fields change
            await login(pg, "s01", "projects/p2"); await pg.wait_for_timeout(400)
            old2 = await code(pg, "p2")
            await pg.locator(".main .btn", has_text="Project settings").first.click(); await pg.wait_for_selector("#mform")
            check(await pg.locator("#codeprev.same").count() == 1, f"{tag}: old-style code shows No change")
            await pg.fill('#mform input[name="client"]', "New Client Co."); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(700)
            check(await code(pg, "p2") == old2, f"{tag}: old-style code {old2} not changed by saving other fields")
            # QS may correct too
            await login(pg, "s31", "projects/p2"); await pg.wait_for_timeout(400)
            await pg.locator(".main .btn", has_text="Project settings").first.click(); await pg.wait_for_selector("#mform")
            await pg.fill('#mform input[name="code_name"]', "Hotel MEP"); await pg.wait_for_timeout(150)
            await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(700)
            c2 = await code(pg, "p2")
            check(c2.startswith("GID-HOTEL-MEP-") and c2[-3:].isdigit() and c2 != "GID-HOTEL-MEP-001", f"{tag}: QS gave the old project a GID code with the next number ({c2})")
            # people who may not change project settings
            for who in ("s11", "s39", "s18", "s04"):
                await login(pg, who, "projects/p1"); await pg.wait_for_timeout(300)
                check(await pg.locator(".main .btn", has_text="Project settings").count() == 0, f"{tag}: {who} has no Project settings")
            await ctx.close()
        # Khmer
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.add_init_script("try{localStorage.setItem('gid-ui', JSON.stringify({theme:'light',lang:'km'}))}catch(e){}")
        await login(pg, "s01", "projects/p1"); await pg.wait_for_timeout(500)
        await pg.locator(".main .btn").filter(has_text="គម្រោង").first.wait_for(timeout=3000)
        await pg.evaluate("() => [...document.querySelectorAll('.main .btn')].find(b => /ការកំណត់គម្រោង|Project settings/.test(b.textContent)).click()")
        await pg.wait_for_selector("#mform")
        check("លេខកូដគម្រោង" in await pg.inner_text("#mform"), "Khmer: code field and preview translated")
        await ctx.close()
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", fails); sys.exit(1)

asyncio.run(main())
