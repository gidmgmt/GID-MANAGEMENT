"""v53 (asked by Jack): designer daily report in the design team's Telegram form.
One block per project (several projects), stage, done today (discipline from the list or own, item, floor, %, rev,
hours box), next / pending, issue (None when empty), tomorrow's plan; Submit sends the copy to the sender's Telegram.
The Telegram text matches the form; hours never appear in it."""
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

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for phone in (False, True):
            tag = "phone" if phone else "desktop"
            ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            # a designer with work on two projects (one open task on each of the first two projects)
            await login(pg, "s20", "daily"); await pg.wait_for_timeout(300)
            await pg.evaluate("""() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k));
              d.daily_reports = d.daily_reports.filter(r => !(r.kind==='Design' && r.author_id==='s20'));
              d.documents.forEach(x => { if (x.owner_id==='s20') x.owner_id='s19'; }); d.tasks.forEach(t => { if (t.assignee_id==='s20') t.status='Done'; });
              const [p1, p2] = d.projects; const now = new Date().toISOString().slice(0,10);
              d.tasks.push({id:'tk-a', project_id:p1.id, title:'Interior layout', assignee_id:'s20', due_date:now, priority:'Normal', created_by:'s18', status:'To do'});
              d.tasks.push({id:'tk-b', project_id:p2.id, title:'Exterior wall', assignee_id:'s20', due_date:now, priority:'Normal', created_by:'s18', status:'To do'});
              localStorage.setItem(k, JSON.stringify(d)); }""")
            await login(pg, "s20", "daily"); await pg.wait_for_timeout(500)
            await pg.locator(".main .btn", has_text="My daily work").first.click(); await pg.wait_for_selector(".ddp")
            blocks = pg.locator("#modal .ddp")
            check(await blocks.count() == 2, f"{tag}: one block per project with open work ({await blocks.count()})")
            check("DESIGN DAILY REPORT" in await pg.inner_text("#modal .ddh"), f"{tag}: header like the Telegram form")
            # block 1: prefilled task, plus an own item with a custom discipline and hours
            b1 = blocks.nth(0)
            r1 = b1.locator(".ddp-items .ddi").first
            await r1.locator(".ddi-d").select_option("ID"); await r1.locator(".ddi-a").fill("GF"); await r1.locator(".ddi-pv").fill("100"); await r1.locator(".ddi-hv").fill("3")
            await b1.locator(".ddp-add").click()
            r2 = b1.locator(".ddp-items .ddi").nth(1)
            await r2.locator(".ddi-d").select_option("__own"); await r2.locator(".ddi-dc").fill("LIGHT"); await r2.locator(".ddi-t").fill("Cabinet detail"); await r2.locator(".ddi-a").fill("1F"); await r2.locator(".ddi-pv").fill("90"); await r2.locator(".ddi-r").fill("Rev.1")
            await b1.locator("[data-stage=CD]").click(); await b1.locator(".ddp-next").fill("Finish cabinet revision")
            # block 2: untouched prefilled task is left out; remove it and use an Other project typed by name instead
            b2 = blocks.nth(1)
            await b2.locator(".ddp-x").click()
            await pg.click("#dd-addp")
            nb = pg.locator("#modal .ddp").last
            await nb.locator(".ddp-name").select_option("__other"); await nb.locator(".ddp-pn").fill("Orchid – Procedure Room")
            await nb.locator("[data-stage=CD]").click()
            rr = nb.locator(".ddp-items .ddi").first
            await rr.locator(".ddi-d").select_option("ARC"); await rr.locator(".ddi-t").fill("Signage"); await rr.locator(".ddi-pv").fill("50")
            await pg.fill("#dd-plan", "Orchid signage to 100%\nDL cabinet revision to 100%")
            check(await pg.locator("#modal .ddi .ddi-hf").count() >= 3, f"{tag}: hours box on each item")
            check(await pg.locator("#modal .ddi-d").first.evaluate("e => e.tagName") == "SELECT", f"{tag}: discipline is a real list (opens on iPhone and Android)")
            check(await pg.locator("#modal .ddp").first.locator("[data-stage]").count() == 8, f"{tag}: stage buttons")
            wide = await pg.evaluate("() => { const b = document.querySelector('#modal .ddi-t').getBoundingClientRect(), m = document.querySelector('#modal .modal').getBoundingClientRect(); return b.width / m.width; }")
            check(wide > 0.6, f"{tag}: item name uses the full width ({wide:.2f})")
            fits = await pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#modal .ddi input:not([type=range]):not([hidden]), #modal .ddi select')].filter(e => e.offsetParent).every(e => e.getBoundingClientRect().width >= 44)")
            check(fits, f"{tag}: no box too narrow, nothing off the screen")
            await pg.click("#dd-go"); await pg.wait_for_timeout(1500)
            rep = await pg.evaluate(f"() => {DB}.daily_reports.find(r => r.kind==='Design' && r.author_id==='s20')")
            check(rep is not None, f"{tag}: report saved")
            if rep:
                meta = rep.get("design_meta") or []
                check(len(meta) == 2 and meta[0]["stage"] == "CD" and meta[0]["next"] == "Finish cabinet revision" and meta[1]["project_name"] == "Orchid – Procedure Room", f"{tag}: two projects with stage and next saved")
                en = rep.get("entries") or []
                cab = [x for x in en if x["label"] == "Cabinet detail"]
                check(len(en) == 3 and cab and cab[0]["disc"] == "LIGHT" and cab[0]["rev"] == "Rev.1" and cab[0]["area"] == "1F", f"{tag}: items with own discipline, floor and rev ({len(en)})")
                check(rep.get("plan", "").startswith("Orchid signage"), f"{tag}: tomorrow plan saved")
                tasks = await pg.evaluate(f"() => {DB}.tasks.filter(t => t.assignee_id==='s20').map(t => [t.title, t.status])")
                check(["tk-a"] and any(t[0].startswith("LIGHT Cabinet detail") for t in tasks), f"{tag}: new items saved as own tasks")
            # the Telegram preview (demo) = the message the bot sends
            await pg.wait_for_timeout(800)
            txt = await pg.inner_text(".tg-bubble") if await pg.locator(".tg-bubble").count() else ""
            for want in ["📐 DESIGN DAILY REPORT", "👤 Name: Seng Amatak", "🏗️ PROJECT:", "Stage: CD", "✅ Done today:", "- ID Interior layout – GF = 100%",
                         "- LIGHT Cabinet detail – 1F = 90% (Rev.1)", "⏳ Next / Pending:\n- Finish cabinet revision", "⚠️ Issue / Need decision:\n- None",
                         "🏗️ PROJECT: Orchid – Procedure Room", "- ARC Signage = 50%", "📌 Tomorrow plan:\n- Orchid signage to 100%\n- DL cabinet revision to 100%"]:
                check(want in txt, f"{tag}: Telegram text has {want.splitlines()[0]!r}")
            check(" h)" not in txt and "hours" not in txt.lower(), f"{tag}: no hours in Telegram")
            check(txt.count("Exterior wall") == 0, f"{tag}: untouched item left out")
            await ctx.close()
        # Khmer form
        ctx = await new_context(b, phone=True); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await pg.add_init_script("try{localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))}catch(e){}")
        await login(pg, "s21", "daily"); await pg.wait_for_timeout(500)
        await pg.evaluate("() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)); d.daily_reports = d.daily_reports.filter(r => !(r.kind==='Design' && r.author_id==='s21')); localStorage.setItem(k, JSON.stringify(d)); }")
        await login(pg, "s21", "daily"); await pg.wait_for_timeout(500)
        await pg.evaluate("() => [...document.querySelectorAll('.main .btn')].find(b => /My daily work|ការងារ/.test(b.textContent)).click()")
        await pg.wait_for_selector(".ddp")
        t = await pg.inner_text("#modal")
        check("បានធ្វើថ្ងៃនេះ" in t and "ផែនការថ្ងៃស្អែក" in t, "Khmer: form translated")
        over = await pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        check(over, "phone: form fits the screen")
        await ctx.close()
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", fails); sys.exit(1)

asyncio.run(main())
