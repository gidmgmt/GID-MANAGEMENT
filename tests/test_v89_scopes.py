"""v89 (bug, Jack): Update progress -> Scopes in this project -> tick more scopes -> Save progress did not save the new
scopes (they waited for an "Apply scopes" button). Now ticking/unticking changes the table at once, kept scopes keep
their share and progress, a new scope starts at share 0 with a "New" tag and a note; Save still needs shares = 100%."""
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)

KM = re.compile(r"[\u1780-\u17FF]")

async def proj(pg):
    return await pg.evaluate("() => JSON.parse(localStorage.getItem('gid-demo-v6')).projects.find(p => p.id === 'p1')")

def row(pg, scope):
    return pg.locator("#modal #pform tbody tr", has=pg.locator("td b", has_text=re.compile("^" + scope + "$")))

async def no_plan(pg):
    # v93: with a saved plan version the weights come from Plan & weights (read-only here); this test checks the "no plan yet" path
    await pg.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); d.plan_versions = (d.plan_versions || []).filter(x => x.project_id !== 'p1');
      d.progress_snapshots = (d.progress_snapshots || []).filter(x => x.project_id !== 'p1'); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); })()""")
    await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(300)

async def open_progress(pg):
    await pg.locator(".main .btn", has_text="Update progress").first.click()
    await pg.wait_for_selector("#modal #pform")
    d = pg.locator("#modal details.scdet")
    if await d.count() and not await d.evaluate("e => e.open"):
        await d.locator("summary").click()

async def tick(pg, scope, on=True):
    box = pg.locator(f'#modal input[name="scope"][value="{scope}"]')
    if (await box.is_checked()) != on:
        await box.locator("xpath=..").click()   # the label (the input may be styled hidden)
    await pg.wait_for_timeout(150)

async def toasts(pg):
    return " | ".join(await pg.locator("#toasts .toast").all_inner_texts())

async def run_role(b, who, phone, errs):
    tag = f"{who} {'phone' if phone else 'desktop'}"
    ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(f"{tag}: {str(e)[:200]}"))
    await login(pg, who, "projects/p1"); await pg.wait_for_timeout(400); await no_plan(pg)
    before = await proj(pg)
    await open_progress(pg)
    check(await pg.locator("#modal .scopepick").count() == 1, f"{tag}: scope picker shown")
    check(await pg.locator("#modal button", has_text="Apply scopes").count() == 0, f"{tag}: no Apply scopes button")
    # 1. change a progress, then tick Landscape
    await row(pg, "Architecture").locator(".sc-p").fill("60")
    await tick(pg, "Landscape")
    land = row(pg, "Landscape")
    check(await land.count() == 1, f"{tag}: Landscape row added at once")
    check(await land.locator(".sc-w").input_value() == "0", f"{tag}: new scope share 0")
    check(await land.locator(".tag", has_text="New").count() == 1, f"{tag}: New tag on new scope")
    check(await pg.locator("#modal .sc-newnote").count() == 1 and "Landscape" in await pg.locator("#modal .sc-newnote").inner_text(), f"{tag}: new-scope note shown")
    check(await row(pg, "Architecture").locator(".sc-p").input_value() == "60", f"{tag}: typed progress kept after tick")
    check(await row(pg, "Electrical").locator(".sc-w").input_value() == "25", f"{tag}: other share kept")
    if not phone: await pg.screenshot(path=f"/tmp/v89-{who}-tick.png")
    # 2. shares 110 -> refused
    await land.locator(".sc-w").fill("10"); await land.locator(".sc-p").fill("15")
    await pg.click("#modal #pform button[type=submit]"); await pg.wait_for_timeout(400)
    t = await toasts(pg)
    check("100%" in t and await pg.locator("#modal #pform").count() == 1, f"{tag}: shares not 100 refused ({t[-80:]})")
    check(not any(s["scope"] == "Landscape" for s in (await proj(pg))["scopes"]), f"{tag}: nothing saved on refusal")
    await row(pg, "Architecture").locator(".sc-w").fill("30")
    await pg.click("#modal #pform button[type=submit]"); await pg.wait_for_timeout(600)
    pr = await proj(pg); sc = {s["scope"]: s for s in pr["scopes"]}
    check(await pg.locator("#modal #pform").count() == 0, f"{tag}: window closed after save")
    check("Landscape" in sc and sc["Landscape"]["weight"] == 10 and sc["Landscape"]["progress"] == 15, f"{tag}: new scope saved with share/progress ({sc.get('Landscape')})")
    check(sc.get("Architecture", {}).get("weight") == 30 and sc["Architecture"]["progress"] == 60, f"{tag}: Architecture saved 30/60")
    old = {s["scope"]: s for s in before["scopes"]}
    check(all(sc[k]["weight"] == old[k]["weight"] and sc[k]["progress"] == old[k]["progress"] for k in ("Electrical", "Plumbing", "MVAC", "ELV")), f"{tag}: other scopes unchanged")
    exp = round(sum(s["weight"] * s["progress"] for s in pr["scopes"]) / 100, 1)   # v93: one decimal; the demo % now comes from the newest progress row
    check(pr["progress"] == exp, f"{tag}: project progress weighted ({pr['progress']} vs {exp})")
    # 3. untick MVAC
    await open_progress(pg)
    check(await row(pg, "Landscape").locator(".tag", has_text="New").count() == 0, f"{tag}: saved scope no longer tagged New")
    await tick(pg, "MVAC", False)
    check(await row(pg, "MVAC").count() == 0, f"{tag}: unticked scope leaves the table")
    await row(pg, "Architecture").locator(".sc-w").fill("40")
    await pg.click("#modal #pform button[type=submit]"); await pg.wait_for_timeout(600)
    pr = await proj(pg)
    check(not any(s["scope"] == "MVAC" for s in pr["scopes"]) and sum(s["weight"] for s in pr["scopes"]) == 100, f"{tag}: MVAC removed in saved row")
    # 4. Full scope + Use usual shares
    await open_progress(pg)
    await pg.locator("#modal .sc-full").locator("xpath=..").click(); await pg.wait_for_timeout(200)
    check(await pg.locator("#modal #pform tbody tr").count() == 8, f"{tag}: Full scope shows all 8 scopes")
    check(await row(pg, "Architecture").locator(".sc-p").input_value() == "60", f"{tag}: Full scope keeps progress")
    await pg.locator("#modal .sc-even").click(); await pg.wait_for_timeout(200)
    tw = await pg.locator("#modal .sc-tw").inner_text()
    check(tw.strip() == "100%", f"{tag}: Use usual shares totals 100 ({tw})")
    await pg.click("#modal #pform button[type=submit]"); await pg.wait_for_timeout(600)
    pr = await proj(pg)
    check(len(pr["scopes"]) == 8 and sum(s["weight"] for s in pr["scopes"]) == 100, f"{tag}: full scope saved")
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for who in ("s03", "s33"):
            for phone in (False, True):
                await run_role(b, who, phone, errs)
        # 5. site engineer of p1: progress only
        for phone in (False, True):
            tag = f"s11 {'phone' if phone else 'desktop'}"
            ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(f"{tag}: {str(e)[:200]}"))
            await login(pg, "s11", "projects/p1"); await pg.wait_for_timeout(400); await no_plan(pg)
            bt = pg.locator(".main .btn", has_text="Update progress")
            check(await bt.count() >= 1, f"{tag}: site engineer sees Update progress")
            if await bt.count():
                await bt.first.click(); await pg.wait_for_selector("#modal #pform")
                check(await pg.locator("#modal .scopepick, #modal details.scdet").count() == 0, f"{tag}: no scope picker")
                check(await pg.locator("#modal .sc-w[readonly]").count() == 5 and await pg.locator("#modal .sc-even").count() == 0, f"{tag}: shares read-only")
                check(await pg.locator("#modal .sc-p:not([readonly])").count() == 5, f"{tag}: progress inputs editable")
            await ctx.close()
        # 6. Khmer dark phone
        ctx = await new_context(b, phone=True); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(f"km: {str(e)[:200]}"))
        await login(pg, "s03", "projects/p1"); await no_plan(pg)
        await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(500)
        await pg.locator(".main .btn").filter(has_text=re.compile("វឌ្ឍនភាព")).first.click()
        await pg.wait_for_selector("#modal #pform")
        d = pg.locator("#modal details.scdet")
        if not await d.evaluate("e => e.open"): await d.locator("summary").click()
        await tick(pg, "Landscape"); await pg.wait_for_timeout(300)
        help_t = await pg.locator("#modal details.scdet p.muted").inner_text()
        note_t = await pg.locator("#modal .sc-newnote").inner_text()
        check(KM.search(help_t) and "Tick or untick" not in help_t, f"km: help line Khmer ({help_t[:40]})")
        check(KM.search(note_t) and "New scope added" not in note_t, f"km: new-scope note Khmer ({note_t[:40]})")
        newtag = await pg.locator("#modal #pform tbody tr.sc-new .tag").all_inner_texts()
        check(len(newtag) == 1 and KM.search(newtag[0]), f"km: New tag Khmer ({newtag})")
        if "Landscape" in note_t: print("  NOTE km: scope name in the new-scope note stays English while the table shows it in Khmer")
        await pg.screenshot(path="/tmp/v89-km-dark.png")
        await ctx.close()
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    for f in fails: print("  FAIL", f)
    sys.exit(1 if fails else 0)

asyncio.run(main())
