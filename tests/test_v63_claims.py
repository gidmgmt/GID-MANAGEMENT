"""v63: client claims are IPC or Milestone (% of contract); QS sends straight to Finance; Finance raises the invoice.
Receivable and payable box: one project at a time (picker) or All projects."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b, viewport={"width": 1280, "height": 900}); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        async def claims_tab(sid):
            await login(pg, sid, "cost"); await pg.locator(".main .tabs .tab", has_text="Client claims").click(); await pg.wait_for_timeout(300)
        # 1. QS: IPC sent straight to Finance
        await claims_tab("s32")
        await pg.locator(".main .btn", has_text="New claim").click(); await pg.wait_for_timeout(400)
        await pg.select_option('#modal [name="project_id"]', "p1")
        await pg.fill('#modal [name="period"]', "Dec 2026"); await pg.fill('#modal [name="claimed"]', "50000")
        await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(600)
        c = await pg.evaluate(f"{DB}.claims.find(c => c.period === 'Dec 2026')")
        check(c and c["status"] == "Sent to Finance" and c["claim_type"] == "IPC" and c["ipc_no"] == 3, f"QS IPC claim goes straight to Finance ({c and c['status']}, IPC {c and c['ipc_no']})")
        # 2. Milestone: % of the contract value
        await pg.locator(".main .btn", has_text="New claim").click(); await pg.wait_for_timeout(400)
        await pg.select_option('#modal [name="project_id"]', "p1"); await pg.select_option('#modal [name="claim_type"]', "Milestone")
        check(await pg.locator('#modal [name="period"]').is_hidden() and await pg.locator('#modal [name="pct"]').is_visible() and await pg.locator('#modal [name="milestone"]').count() == 0, "milestone form shows % instead of period (v110: no Milestone box)")
        await pg.fill('#modal [name="pct"]', "30"); await pg.wait_for_timeout(200)
        cv = await pg.evaluate(f"{DB}.projects.find(p => p.id === 'p1').contract_value")
        check(float(await pg.locator('#modal [name="claimed"]').input_value() or 0) == round(cv * 0.30, 2), "amount = 30% of the contract value")
        check("left" in await pg.locator("#nc-info").inner_text(), "shows what is left of the contract")
        await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(600)
        m = await pg.evaluate(f"{DB}.claims.find(c => c.claim_type === 'Milestone')")
        check(m and m["ipc_no"] == 1 and m["pct"] == 30 and m["status"] == "Sent to Finance" and m["milestone"] == "Milestone 1 · 30%", "Milestone 1 saved (named Milestone 1 · 30%) and sent to Finance")
        await pg.locator(".main .btn", has_text="New claim").click(); await pg.wait_for_timeout(400)
        await pg.select_option('#modal [name="project_id"]', "p1"); await pg.select_option('#modal [name="claim_type"]', "Milestone")
        await pg.fill('#modal [name="pct"]', "80"); await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(500)
        check(await pg.evaluate(f"{DB}.claims.filter(c => c.claim_type === 'Milestone').length") == 1, "milestones cannot pass 100% of the contract")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        check("Milestone 1" in await pg.locator("table.list").inner_text(), "claims list shows Milestone 1")
        # 3. a PM does not send claims; no PM/MD step
        await pg.evaluate("""() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); d.claims.push({ id: 'dr1', project_id: 'p1', claim_type: 'IPC', ipc_no: 9, period: 'Draft test', claimed: 1000, certified: 0, status: 'Draft', history: [] }); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }""")
        await claims_tab("s03"); await pg.locator("table.list tbody tr", has_text="Draft test").click(); await pg.wait_for_timeout(400)
        check(await pg.locator("#modal .btn", has_text="Send to Finance").count() == 0, "PM has no Send to Finance")
        await claims_tab("s32"); await pg.locator("table.list tbody tr", has_text="Draft test").click(); await pg.wait_for_timeout(400)
        check(await pg.locator("#modal .btn", has_text="Send to Finance").count() == 1 and "PM verified" not in await pg.locator("#modal").inner_text(), "QS sends a draft; route has no PM/MD step")
        # 4. Finance raises the invoices
        await claims_tab("s34"); await pg.locator("table.list tbody tr", has_text="Milestone 1").click(); await pg.wait_for_timeout(400)
        await pg.locator("#modal .btn", has_text="Raise invoice").click(); await pg.wait_for_timeout(300); await pg.locator("#mform button[type=submit]").click(); await pg.wait_for_timeout(700)
        inv = await pg.evaluate(f"(() => {{ const d = {DB}, c = d.claims.find(c => c.claim_type === 'Milestone'); return [c.status, d.invoices.filter(i => i.source_id === c.id).length]; }})()")
        check(inv == ["Invoiced", 1], f"Finance raises the milestone invoice {inv}")
        await claims_tab("s34"); await pg.locator("table.list tbody tr", has_text="QS checked").first.click(); await pg.wait_for_timeout(400)
        check(await pg.locator("#modal .btn", has_text="Raise invoice").count() == 1, "an older claim (QS checked) can be invoiced by Finance")
        # 5. Receivable and payable: one project, or all
        await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1500)
        await pg.locator(".dz-tabs button", has_text="Money").click(); await pg.wait_for_timeout(600)  # v92: money is a tab in More details
        opts = await pg.evaluate("[...document.querySelectorAll('.arap select option')].map(o => o.value)")
        check(len(opts) > 2 and opts[-1] == "all" and await pg.locator(".arap select").input_value() == "all", "project picker: All projects by default (v101), All projects last")
        one = await pg.locator(".arap .apk.ar b").inner_text()
        await pg.select_option(".arap select", "all"); await pg.wait_for_timeout(800)
        allv = await pg.locator(".arap .apk.ar b").inner_text()
        num = lambda s: float(s.replace("$", "").replace(",", "") or 0)
        check(num(allv) >= num(one) and num(allv) > 0, f"All projects adds up more ({one} → {allv})")
        await pg.select_option(".arap select", "p1"); await pg.wait_for_timeout(800)
        p1 = num(await pg.locator(".arap .apk.ar b").inner_text())
        exp = await pg.evaluate(f"{DB}.invoices.filter(i => i.direction === 'Receivable' && i.project_id === 'p1').reduce((a, i) => a + Number(i.amount), 0)")
        check(abs(p1 - exp) < 1, f"one project shows only its own billed total (v110: paid included) ({p1} = {exp})")
        await ctx.close()
        ctx = await new_context(b, phone=True); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1500)
        check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), "phone: dashboard fits")
        await pg.evaluate("document.querySelectorAll('.dz-tabs button').forEach(b => { if (b.dataset.k === 'money') b.click(); })"); await pg.wait_for_timeout(600)
        check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), "phone: money tab fits")
        await pg.locator(".arap").screenshot(path="/tmp/v63-arap-phone.png")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
