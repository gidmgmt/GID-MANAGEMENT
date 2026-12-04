"""v35: PM / QS / MD / Procurement can type or change unit rates of a material request at their step.
Site engineer s13 asks for an item not in the stock list with no rate; PM sets it; above USD 500 the MD step is added."""
import asyncio, json, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

ok = fail = 0
def check(c, msg):
    global ok, fail
    if c: ok += 1; print("OK  ", msg)
    else: fail += 1; print("FAIL", msg)

async def req(pg, ref):
    return await pg.evaluate("(ref) => JSON.parse(localStorage.getItem('gid-demo-v6')).requests.find(r => r.ref_no === ref)", ref)

async def open_req(pg, ref):
    for _ in range(3):
        if await pg.locator('#modal').count() and await pg.locator('#modal').is_visible(): await pg.keyboard.press('Escape'); await pg.wait_for_timeout(250)
    await pg.wait_for_timeout(300)
    for label in ["All requests", "Waiting for my approval", "My requests"]:
        t = pg.locator(".main .tabs button, .main [role=tab]", has_text=label).first
        if await t.count(): await t.click(); await pg.wait_for_timeout(300)
        row = pg.locator(".main tr", has_text=ref).first
        if await row.count(): await row.click(); await pg.wait_for_timeout(400); return True
    print("  (could not find", ref, ")"); return False

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b)
        pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await login(pg, "s13", "requests")
        # make a material request: one item not in stock, no price
        pid = await pg.evaluate("""() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6'));
          const m = d.project_members.find(x => x.staff_id === 's13'); return m ? m.project_id : d.projects[0].id; }""")
        await pg.evaluate("""(pid) => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k));
          d.requests.push({ id: 'rq-v35', ref_no: 'REQ-9035', type: 'Material', project_id: pid, title: 'Stainless Steel Water Tank x2', details: '', amount: 0, leave_days: 0,
            needed_by: '', items: [{ item_id: '', name: 'Stainless Steel Water Tank', unit: 'pc', qty: 2, from_stock: 0, to_order: 2, unit_cost: 0 }],
            requester_id: 's13', status: 'Pending', step_index: 0, steps: [{role:'PM',label:'Project Manager approves'},{role:'QS',label:'QS checks budget'},{role:'PROC',label:'Procurement releases stock and orders the rest'}],
            history: [{ at: new Date().toISOString(), by: 's13', action: 'Submitted', note: '' }], created_at: new Date().toISOString() });
          localStorage.setItem(k, JSON.stringify(d)); }""", pid)
        await login(pg, "s13", "requests")
        r = await req(pg, 'REQ-9035')
        check(r and r["amount"] == 0 and r["items"][0]["unit_cost"] == 0, "request sent with no rate (amount 0)")
        ref = r["ref_no"]
        check([s["role"] for s in r["steps"]] == ["PM", "QS", "PROC"], "route PM → QS → Procurement")
        # site engineer cannot set rates
        await open_req(pg, ref)
        check(await pg.locator("#modal:has-text('No rate yet')").count() > 0, "detail shows 'No rate yet'")
        check(await pg.locator("#modal button:has-text('Unit rates')").count() == 0, "requester cannot edit unit rates")
        # PM of the project
        pm = await pg.evaluate("(ref) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); const r = d.requests.find(x => x.ref_no === ref); return d.projects.find(p => p.id === r.project_id).pm_id; }", ref)
        await login(pg, pm, "requests"); await open_req(pg, ref)
        check(await pg.locator("#modal button:has-text('Unit rates')").count() > 0, "PM sees Unit rates")
        await pg.locator("#modal button:has-text('Unit rates')").first.click(); await pg.wait_for_timeout(300)
        await pg.fill("#mform input[name='r0']", "180"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500)
        r = await req(pg, ref)
        check(r["items"][0]["unit_cost"] == 180 and r["amount"] == 360, "PM set rate 180 → amount 360")
        check(r["history"][-1]["action"] == "Unit rates updated" and "no rate → $180" in r["history"][-1]["note"].replace("USD ", "$"), "history records the change: " + r["history"][-1]["note"])
        check("MD" not in [s["role"] for s in r["steps"]], "under 500: no MD step")
        # PM approves, QS revises above 500 → MD step added
        await pg.evaluate("""(ref) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); const r = d.requests.find(x => x.ref_no === ref);
          r.step_index = 1; r.history.push({at: new Date().toISOString(), by: 'x', action: 'Approved', note: ''}); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }""", ref)
        qs = await pg.evaluate("(ref) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); return 's31'; }", ref)
        for q in ["s31", "s32", "s33"]:
            await login(pg, q, "requests"); await open_req(pg, ref)
            if await pg.locator("#modal button:has-text('Unit rates')").count(): break
        check(await pg.locator("#modal button:has-text('Unit rates')").count() > 0, "QS sees Unit rates at the QS step")
        await pg.locator("#modal button:has-text('Unit rates')").first.click(); await pg.wait_for_timeout(300)
        await pg.fill("#mform input[name='r0']", "300"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500)
        r = await req(pg, ref)
        check(r["amount"] == 600 and [s["role"] for s in r["steps"]] == ["PM", "QS", "MD", "PROC"] and r["step_index"] == 1, "600 → MD step added before Procurement, still at QS step")
        # negative rate refused
        await open_req(pg, ref); await pg.locator("#modal button:has-text('Unit rates')").first.click(); await pg.wait_for_timeout(300)
        await pg.fill("#mform input[name='r0']", "-5"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(400)
        r = await req(pg, ref); check(r["amount"] == 600, "negative rate refused")
        # Finance (not a reviewer) cannot
        await login(pg, "s34", "requests"); await open_req(pg, ref)
        check(await pg.locator("#modal button:has-text('Unit rates')").count() == 0, "Finance cannot edit rates")
        # MD can at any step
        await login(pg, "s01", "requests"); await open_req(pg, ref)
        check(await pg.locator("#modal button:has-text('Unit rates')").count() > 0, "MD can edit rates")
        # Khmer
        await pg.evaluate("localStorage.setItem('gid-lang','km')")
        check(not errs, "no page errors " + str(errs[:2]))
    print(f"\n{ok} passed, {fail} failed"); sys.exit(1 if fail else 0)

asyncio.run(main())
