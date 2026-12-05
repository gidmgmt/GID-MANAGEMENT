"""v45 (asked by Jack): Project settings on the project page. The creator, the project's PM, the MD and the System Admin
can change name, client, city, dates, contract value and the site location; only the MD / System Admin change the PM;
the code stays fixed. Other people do not see the button."""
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

async def proj(pg):
    return await pg.evaluate("() => JSON.parse(localStorage.getItem('gid-demo-v6')).projects.find(p => p.id === 'p1')")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for phone in (False, True):
            tag = "phone" if phone else "desktop"
            ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            # PM of p1 (s03)
            await login(pg, "s03", "projects/p1"); await pg.wait_for_timeout(500)
            btn = pg.locator(".main .btn", has_text="Project settings")
            check(await btn.count() >= 1, f"{tag}: PM sees Project settings")
            check(await pg.locator(".main .btn", has_text="Site location").count() == 0, f"{tag}: old Site location button is gone")
            await btn.first.click(); await pg.wait_for_selector("#mform")
            check(await pg.locator('#mform select[name="pm_id"]').count() == 0, f"{tag}: PM cannot change the PM")
            check(await pg.locator("#site_loc").count() == 1, f"{tag}: site location is inside Project settings")
            await pg.fill('#mform input[name="name"]', "Riverside Office Fit-out Phase 2")
            await pg.fill('#mform input[name="client"]', "Riverside Holdings")
            await pg.fill("#site_loc", "11.556400, 104.928200")
            if not phone: await pg.screenshot(path="/tmp/ps-form.png")
            await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(700)
            pr = await proj(pg)
            check(pr["name"] == "Riverside Office Fit-out Phase 2" and pr["client"] == "Riverside Holdings", f"{tag}: name and client saved")
            check(abs(float(pr["lat"]) - 11.5564) < 1e-6, f"{tag}: site location saved")
            log = await pg.evaluate("() => JSON.parse(localStorage.getItem('gid-demo-v6')).audit_log.filter(a => /project settings changed/.test(a.summary)).map(a => a.summary)")
            check(any("name" in x and "client" in x for x in log), f"{tag}: change is in the activity log ({log[-1:] if log else log})")
            # bad dates
            await pg.locator(".main .btn", has_text="Project settings").first.click(); await pg.wait_for_selector("#mform")
            await pg.fill('#mform input[name="start_date"]', "2027-05-01"); await pg.fill('#mform input[name="end_date"]', "2027-01-01")
            await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500)
            check(await pg.locator("#mform").count() == 1 and (await proj(pg))["start_date"] != "2027-05-01", f"{tag}: finish before start is refused")
            await pg.keyboard.press("Escape")
            # MD can change the PM
            await login(pg, "s01", "projects/p1"); await pg.wait_for_timeout(400)
            await pg.locator(".main .btn", has_text="Project settings").first.click(); await pg.wait_for_selector("#mform")
            check(await pg.locator('#mform select[name="pm_id"]').count() == 1, f"{tag}: MD can change the PM")
            await pg.keyboard.press("Escape")
            # others: no button
            for who in ("s11", "s04", "s31"):
                await login(pg, who, "projects/p1"); await pg.wait_for_timeout(400)
                check(await pg.locator(".main .btn", has_text="Project settings").count() == 0, f"{tag}: {who} has no Project settings")
            await ctx.close()
        # creator who is not PM of the project (new project made by PM s04, then PM changed by MD)
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s04", "projects")
        await pg.evaluate("""() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)); d.projects.push({id:'pz', code:'GID-TEST-099', name:'Test job', client:'X', pm_id:'s05', status:'Active', progress:0, lat:11.5, lng:104.9, start_date:'2026-12-01', end_date:'2027-06-01'});
          d.audit_log.push({id:'az', at:new Date().toISOString(), actor_id:'s04', action:'Created', tbl:'projects', record_id:'pz', summary:'New project GID-TEST-099'}); localStorage.setItem(k, JSON.stringify(d)); }""")
        await login(pg, "s01", "projects")
        await pg.evaluate("() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)); const s=d.app_settings.find(x=>x.key==='pm_scope'); if (s) s.value={mode:'all'}; else d.app_settings.push({key:'pm_scope', value:{mode:'all'}}); localStorage.setItem(k, JSON.stringify(d)); }")
        await login(pg, "s04", "projects/pz"); await pg.wait_for_timeout(400)
        check(await pg.locator(".main .btn", has_text="Project settings").count() >= 1, "creator (not the PM) sees Project settings")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)
asyncio.run(main())
