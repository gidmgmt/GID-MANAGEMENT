"""v52: staff names in Khmer when the app is in Khmer (English otherwise), the Name in Khmer field in the staff form,
and the map list number = work progress (not share of contract value)."""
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
UI = "try{localStorage.setItem('gid-ui', JSON.stringify({theme:'light',lang:'%s'}))}catch(e){}"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for phone in (False, True):
            tag = "phone" if phone else "desktop"
            for lang in ("en", "km"):
                ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
                await pg.add_init_script(UI % lang)
                await login(pg, "s01", "people"); await pg.wait_for_timeout(900)
                t = await pg.inner_text(".main")
                if lang == "km":
                    check("ផាន វិបុល" in t and "ប្រាក់ វុទ្ធី" in t and "phan vibol" not in t.lower(), f"{tag} km: staff names in Khmer")
                else:
                    check("phan vibol" in t.lower() and "ផាន វិបុល" not in t, f"{tag} en: staff names in English")
                await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(900)
                ems = await pg.locator(".mlist em.mprog").all_inner_texts()
                prog = await pg.evaluate("() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); return Object.fromEntries(d.projects.map(p => [p.id, Math.round(Number(p.progress)||0)])); }")
                pids = await pg.locator(".mlist li[data-pid]").evaluate_all("els => els.map(e => e.dataset.pid)")
                ok = len(ems) == len(pids) > 0 and all(e.splitlines()[0].strip() == f"{prog[pid]}%" for e, pid in zip(ems, pids))
                check(ok, f"{tag} {lang}: map list shows each project's work progress {ems[:3]}")
                await ctx.close()
        # staff form: Name in Khmer saved
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s35", "people"); await pg.wait_for_timeout(500)
        await pg.evaluate("() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)); d.staff.find(s=>s.id==='s45').name_km=''; localStorage.setItem(k, JSON.stringify(d)); }")
        await login(pg, "s35", "people"); await pg.wait_for_timeout(600)
        await pg.locator(".main button").filter(has_text="Na Panhapich").first.click(); await pg.wait_for_timeout(500)
        ed = pg.locator("#badges .btn, #modal .btn").filter(has_text="Edit").first
        if await ed.count():
            await ed.click(); await pg.wait_for_selector("#mform")
            check(await pg.locator('#mform input[name="name_km"]').count() == 1, "HR: staff form has Name in Khmer")
            await pg.fill('#mform input[name="name_km"]', "ណា បញ្ញាពេជ្រ"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(600)
            v = await pg.evaluate("() => JSON.parse(localStorage.getItem('gid-demo-v6')).staff.find(s=>s.id==='s45').name_km")
            check(v == "ណា បញ្ញាពេជ្រ", "HR: Khmer name saved")
        else:
            check(False, "HR: Edit button on a staff profile")
        await ctx.close()
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", fails); sys.exit(1)
asyncio.run(main())
