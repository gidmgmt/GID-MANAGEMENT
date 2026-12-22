"""v110 (approved by Jack): dashboard money panel.
Client owe us = every client invoice (billed), paid or not: a claim marked received by Finance stays in it (it used to vanish).
Cards in order Client owe us > Total spent > Total paid > We owe > Net balance (= billed - spent).
One chart: last 6 months, bars Billed / Received / Spent + line Net balance so far.
New claim: no Milestone box; a milestone claim is saved as "Milestone N · P%"."""
import asyncio, sys, os, re
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
num = lambda s: (-1 if s.strip().startswith(("−", "-")) else 1) * float(re.sub(r"[^\d.]", "", s) or 0)
# one sheet row on DEMO-101 (p1): amount 1,000.25, paid 200 (dated 5 days ago)
AP = "window.GID_TEST_AP = [['Cent Supply', 'DEMO-101', 'CS-1', -5, 10, 1000.25, 200]]"

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b, viewport={"width": 1440, "height": 900}); await ctx.add_init_script(AP)
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        async def claims_tab(sid):
            await login(pg, sid, "cost"); await pg.locator(".main .tabs .tab", has_text="Client claims").click(); await pg.wait_for_timeout(300)
        # 1. QS: new milestone claim, no Milestone box
        await claims_tab("s31")
        n = await pg.evaluate(f"Math.max(0, ...{DB}.claims.filter(c => c.project_id === 'p1' && c.claim_type === 'Milestone').map(c => Number(c.ipc_no) || 0)) + 1")
        await pg.locator(".main .btn", has_text="New claim").click(); await pg.wait_for_timeout(400)
        await pg.select_option('#modal [name="project_id"]', "p1"); await pg.select_option('#modal [name="claim_type"]', "Milestone")
        check(await pg.locator('#modal [name="milestone"]').count() == 0, "New claim form has no Milestone box")
        await pg.fill('#modal [name="pct"]', "12.5"); await pg.wait_for_timeout(200)
        check(f"Milestone {n} · 12.5%" in await pg.locator("#nc-info").inner_text(), "form shows the name it will get")
        await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(700)
        c = await pg.evaluate(f"{DB}.claims.find(c => c.project_id === 'p1' && c.claim_type === 'Milestone' && c.ipc_no === {n})")
        check(c and c["milestone"] == f"Milestone {n} · 12.5%" and c["status"] == "Sent to Finance", f"saved milestone = 'Milestone {n} · 12.5%' ({c and c['milestone']})")
        amt = c["claimed"]
        check(f"Milestone {n} · 12.5% of contract" in await pg.locator("table.list").inner_text(), "claims list reads Milestone N · P% of contract")
        # 2. Finance raises the invoice
        await claims_tab("s34"); await pg.locator("table.list tbody tr", has_text=f"Milestone {n} ·").first.click(); await pg.wait_for_timeout(400)
        await pg.locator("#modal .btn", has_text="Raise invoice").click(); await pg.wait_for_timeout(300); await pg.locator("#mform button[type=submit]").click(); await pg.wait_for_timeout(700)
        inv = await pg.evaluate(f"(() => {{ const d = {DB}; return d.invoices.find(i => i.source_id === '{c['id']}'); }})()")
        check(inv and inv["status"] == "Unpaid" and abs(inv["amount"] - amt) < 0.001, "invoice raised for the claim amount")

        exp_js = f"""(() => {{ const d = {DB}, ar = d.invoices.filter(i => i.direction === 'Receivable' && (PID ? i.project_id === PID : true));
            const ap = d.invoices.filter(i => i.direction === 'Payable' && (PID ? i.project_id === PID : true));
            return {{ billed: ar.reduce((a, i) => a + Number(i.amount), 0), rec: ar.filter(i => i.status === 'Paid').reduce((a, i) => a + Number(i.amount), 0), appSpent: ap.reduce((a, i) => a + Number(i.amount), 0) }}; }})()"""
        async def panel(pid):
            await pg.select_option(".arap select", pid or "all"); await pg.wait_for_timeout(700)
            ks = await pg.evaluate("[...document.querySelectorAll('.arap .apk')].map(e => e.dataset.k)")
            vals = {k: num(await pg.locator(f'.arap .apk[data-k="{k}"] b').inner_text()) for k in ks}
            sub = await pg.locator('.arap .apk[data-k="ar"] span').first.inner_text()
            e = await pg.evaluate(exp_js.replace("PID", repr(pid) if pid else "''"))
            return ks, vals, sub, e
        async def dash():
            await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1500)
            await pg.locator(".dz-tabs button", has_text="Money").click(); await pg.wait_for_timeout(600)
        # 3. dashboard after invoicing
        await dash()
        ks, v, sub, e = await panel("p1")
        check(ks == ["ar", "sp", "pd", "ap", "net"], f"card order Client owe us > Total spent > Total paid > We owe > Net balance {ks}")
        labels = await pg.evaluate("[...document.querySelectorAll('.arap .apk small')].map(e => e.textContent)")
        check(labels == ["Client owe us", "Total spent", "Total paid", "We owe", "Net balance"], f"card names {labels}")
        check(abs(v["ar"] - e["billed"]) < 0.01 and e["billed"] >= amt, f"p1 Client owe us = all billed incl. the new invoice ({v['ar']} = {e['billed']})")
        nr = e["billed"] - e["rec"]
        check(f"${nr:,.2f}".replace(".00", "") + " not received" in sub and "received" in sub, f"sub shows not received = unpaid ({sub})")
        spent = e["appSpent"] + 1000.25
        check(abs(v["sp"] - spent) < 0.01, f"Total spent = sheet + app bills ({v['sp']} = {spent})")
        check(abs(v["net"] - (e["billed"] - spent)) < 0.01, f"Net balance = billed − spent ({v['net']})")
        net_cls = await pg.locator('.arap .apk[data-k="net"]').get_attribute("class")
        check(("ok" in net_cls) == (v["net"] >= 0), "Net balance green when ≥ 0, red when negative")
        check("Client owe us − Total spent" in await pg.locator('.arap .apk[data-k="net"]').inner_text(), "Net balance sub line")
        check(await pg.locator(".arap .seg").count() == 0, "By age / Monthly buttons removed")
        # chart: this month's Billed bar includes the new invoice
        cur = await pg.evaluate("document.querySelectorAll('.arap .mcol').length")
        check(cur == 6 and await pg.locator(".arap .bk").count() == 18 and await pg.locator(".arap circle.nl").count() == 6, "chart: 6 months × 3 bars + net line")
        billed_now = float(await pg.locator('.arap .bk[data-i="5"][data-j="0"]').get_attribute("data-v"))
        check(billed_now >= amt - 0.001, f"this month's Billed bar includes the invoice ({billed_now})")
        await pg.locator('.arap .bk[data-i="5"][data-j="0"] rect').first.click(force=True); await pg.wait_for_timeout(400)
        check(inv["inv_no"] in await pg.locator("#modal").inner_text(), "tap the Billed bar → the invoice is in the list")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        ks2, v_all, sub_all, e_all = await panel("")
        check(v_all["ar"] >= v["ar"] and abs(v_all["ar"] - e_all["billed"]) < 0.01, f"All projects: Client owe us = all billed ({v_all['ar']} = {e_all['billed']})")
        before_p1, before_all = v["ar"], v_all["ar"]
        # 4. Finance marks it received
        await login(pg, "s34", "finance"); await pg.locator(".main .tabs .tab", has_text="Client invoices").click(); await pg.wait_for_timeout(300)
        await pg.locator("table.list tbody tr", has_text=inv["inv_no"]).first.click(); await pg.wait_for_timeout(300)
        await pg.locator("#modal .btn", has_text="Mark received").click(); await pg.wait_for_timeout(700)
        st = await pg.evaluate(f"{DB}.invoices.find(i => i.id === '{inv['id']}').status")
        check(st == "Paid", "Finance marked the invoice received")
        await dash()
        ks, v, sub, e = await panel("p1")
        check(abs(v["ar"] - before_p1) < 0.01, f"p1 Client owe us unchanged after Paid ({before_p1} → {v['ar']})")
        check(abs(e["billed"] - e["rec"]) > 0.001 or "$0 not received" in sub, f"not received updates ({sub})")
        check(abs(v["net"] - (e["billed"] - spent)) < 0.01, "Net balance unchanged by the payment (billed − spent)")
        rec_now = float(await pg.locator('.arap .bk[data-i="5"][data-j="1"]').get_attribute("data-v"))
        check(rec_now >= amt - 0.001, f"this month's Received bar has the payment ({rec_now})")
        ks2, v_all, sub_all, e_all = await panel("")
        check(abs(v_all["ar"] - before_all) < 0.01, "All projects: Client owe us unchanged after Paid")
        # only-this-invoice check: a fresh project with just this claim → received = amount, not received 0
        await pg.evaluate(f"""() => {{ const d = JSON.parse(localStorage.getItem('gid-demo-v6')); d.invoices.forEach(i => {{ if (i.direction === 'Receivable' && i.project_id === 'p1' && i.id !== '{inv['id']}') i.project_id = 'p2'; }}); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }}""")
        await dash(); ks, v, sub, e = await panel("p1")
        check(abs(v["ar"] - amt) < 0.01 and f"${amt:,.2f}".replace(".00", "") + " received" in sub and "$0 not received" in sub, f"only this claim: billed = received = amount, not received 0 ({v['ar']} · {sub})")
        # 5. Khmer + dark: no English left in the panel
        await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(1200)
        await pg.evaluate("document.querySelectorAll('.dz-tabs button').forEach(b => { if (b.dataset.k === 'money') b.click(); })"); await pg.wait_for_timeout(900)
        txt = await pg.locator(".arap").inner_text()
        left = [w for w in re.findall(r"[A-Za-z][A-Za-z ]{2,}", txt) if w.strip() not in ("DEMO", "Riverside Office Fit", "out") and not re.match(r"^(DEMO|GID)", w)]
        left = [w for w in left if not any(w.strip() in pn for pn in await pg.evaluate("[...document.querySelectorAll('.arap select option')].map(o => o.textContent)"))]
        check(not left, f"Khmer: no English left in the panel {left[:8]}")
        svgt = await pg.evaluate("[...document.querySelectorAll('.arap svg text')].map(t => t.textContent).join(' ')")
        check(not re.search(r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b", svgt), f"Khmer: chart months in Khmer ({svgt[-60:]})")
        await ctx.close()
        # 6. screenshots + phone layout
        os.makedirs("/tmp/v110shots", exist_ok=True)
        ctx = await new_context(b, viewport={"width": 1440, "height": 900}); await ctx.add_init_script(AP); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1500)
        await pg.locator(".dz-tabs button", has_text="Money").click(); await pg.wait_for_timeout(900)
        tops = await pg.evaluate("[...document.querySelectorAll('.arap .apk')].map(e => Math.round(e.getBoundingClientRect().top))")
        check(len(set(tops)) == 1, f"desktop: 5 cards in one row {tops}")
        await pg.locator(".arap").screenshot(path="/tmp/v110shots/v110-money-desktop.png")
        await ctx.close()
        ctx = await new_context(b, phone=True); await ctx.add_init_script(AP); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "dashboard"); await pg.wait_for_timeout(1500)
        await pg.evaluate("document.querySelectorAll('.dz-tabs button').forEach(b => { if (b.dataset.k === 'money') b.click(); })"); await pg.wait_for_timeout(900)
        check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), "phone: money tab fits (no sideways scroll)")
        r = await pg.evaluate("[...document.querySelectorAll('.arap .apk')].map(e => { const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.width)]; })")
        check(r[0][0] == r[1][0] and r[2][0] == r[3][0] and r[4][0] > r[3][0] and r[4][1] > r[0][1] * 1.8, f"phone: 2 per row, Net balance full width {r}")
        await pg.locator(".arap").screenshot(path="/tmp/v110shots/v110-money-phone.png")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
