"""v51 (asked by Jack): QS, the MD and the System Admin watch procurement and can do the Procurement step themselves
(Release stock and order / Issue PO, Reject, Unit rates) and confirm PO deliveries. Others still cannot.
s33 = QS + System Admin, s31 = QS, s01 = MD, s39 = Procurement, s03 = PM, s11 = site engineer, s34 = Finance."""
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

# put one pending Material request at its Procurement step (made by a site engineer, items to order)
SETUP = """() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k));
  const sup = d.suppliers[0].id, p = d.projects[0].id;
  d.requests.push({ id:'rq-proc', ref_no:'REQ-9001', type:'Material', title:'Leveling clip x3', project_id:p, requester_id:'s11', amount:14, status:'Pending',
    step_index:2, steps:[{role:'PM',label:'Project Manager approves'},{role:'QS',label:'QS checks budget'},{role:'PROC',label:'Procurement releases stock and orders the rest'}],
    items:[{name:'Leveling clip', unit:'pc', qty:3, from_stock:0, to_order:3, unit_cost:3}, {name:'Rubber mallet', unit:'pc', qty:2, from_stock:0, to_order:2, unit_cost:2.5}],
    history:[{at:new Date().toISOString(), by:'s11', action:'Submitted', note:''}], created_at:new Date().toISOString(), needed_by:'2026-12-10' });
  localStorage.setItem(k, JSON.stringify(d)); return sup; }"""

async def open_req(pg, who):
    await login(pg, who, "requests"); await pg.wait_for_timeout(400)
    await pg.evaluate("() => { location.hash = '#requests'; }")
    row = pg.locator("table.list tbody tr, .list-cards > *").filter(has_text="REQ-9001").first
    if await row.count() == 0:
        for t in ["All", "Everything", "Pending"]:
            b = pg.locator(".main .tabs button, .main .ptabs button, .main .seg button").filter(has_text=t)
            if await b.count(): await b.first.click(); await pg.wait_for_timeout(300)
            if await row.count(): break
    if await row.count() == 0:
        await pg.evaluate("() => { const r = (window.__gidDb || null); }")
        return False
    await row.click(); await pg.wait_for_timeout(500)
    return True

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        for phone in (False, True):
            tag = "phone" if phone else "desktop"
            ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            await login(pg, "s01", "dashboard"); await pg.evaluate(SETUP)
            # who sees the Procurement-step buttons
            for who, should in (("s33", True), ("s31", True), ("s01", True), ("s39", True), ("s03", False), ("s11", False), ("s34", False)):
                found = await open_req(pg, who)
                if not found:
                    check(not should, f"{tag}: {who} cannot even open REQ-9001 (should act: {should})"); continue
                m = pg.locator("#modal")
                has = await m.locator(".btn", has_text="Release stock and order").count() == 1
                rej = await m.locator(".btn", has_text="Reject").count() == 1
                rates = await m.locator(".btn", has_text="Unit rates").count() == 1
                check(has == should and rej == should and rates == should, f"{tag}: {who} Procurement step buttons {'shown' if should else 'hidden'} (order {has}, reject {rej}, rates {rates})")
                await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
            # QS + System Admin does the step: PO issued, history shows who
            await open_req(pg, "s33")
            await pg.locator("#modal .btn", has_text="Release stock and order").click(); await pg.wait_for_selector("#mform")
            await pg.select_option('#mform select[name="supplier_id"]', index=1)
            await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(800)
            st = await pg.evaluate("() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); const r = d.requests.find(x => x.id === 'rq-proc'); const po = d.purchase_orders.find(x => x.request_id === 'rq-proc'); return [r.status, r.history[r.history.length-1].by, po && po.po_no, po && po.status]; }")
            check(st[0] == "Approved" and st[1] == "s33" and st[2] and st[3] == "Ordered", f"{tag}: System Admin did the Procurement step, PO issued {st}")
            # QS (not admin) confirms the delivery of that PO
            await login(pg, "s31", "procurement"); await pg.wait_for_timeout(500)
            po_no = st[2]
            row = pg.locator("table.list tbody tr, .list-cards > *").filter(has_text=po_no).first
            if await row.count():
                await row.click(); await pg.wait_for_timeout(400)
                check(await pg.locator("#modal .btn", has_text="Confirm delivery").count() == 1, f"{tag}: QS can confirm delivery of {po_no}")
                await pg.keyboard.press("Escape")
            else:
                check(False, f"{tag}: QS sees {po_no} in Procurement")
            await ctx.close()
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", fails); sys.exit(1)

asyncio.run(main())
