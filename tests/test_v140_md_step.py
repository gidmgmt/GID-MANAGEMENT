"""v140: at Procurement, when the stores have less than expected and the order reaches USD 500, the MD step is added first."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login
fails = []
def check(ok, name):
    print(("PASS " if ok else "FAIL ") + name)
    if not ok: fails.append(name)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
SETUP = """() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)), it=d.stock_items[0], st=d.stores.find(s=>!s.project_id), s=(r)=>({role:r,label:r});
  d.stock_moves.push({id:'mv-140',move_date:'2026-12-01',item_id:it.id,store_id:st.id,to_store_id:'',qty:50,move_type:'Receive',project_id:'',ref:'T',by_id:'s39',note:''});
  d.requests.push({id:'rq-140',ref_no:'REQ-7140',type:'Material',title:'v140',project_id:'p1',requester_id:'s11',amount:60,status:'Pending',step_index:2,steps:[s('PM'),s('QS'),s('PROC')],
    items:[{item_id:it.id,name:it.name,unit:'pc',qty:10,from_stock:9,to_order:1,unit_cost:60}],history:[{at:new Date().toISOString(),by:'s11',action:'Submitted',note:''}],created_at:new Date().toISOString(),needed_by:'2026-12-20'});
  localStorage.setItem(k, JSON.stringify(d)); }"""
async def open_(pg, who):
    await login(pg, who, "requests"); await pg.wait_for_timeout(300)
    for t in ["Waiting for my approval", "All"]:
        if await pg.locator("table.list tbody tr", has_text="REQ-7140").count(): break
        await pg.locator(".main .tabs .tab", has_text=t).first.click(); await pg.wait_for_timeout(300)
    await pg.locator("table.list tbody tr", has_text="REQ-7140").first.click(); await pg.wait_for_timeout(300)
async def order(pg, n):
    await pg.locator("#modal .btn", has_text="Check stock and order").click(); await pg.wait_for_timeout(300)
    await pg.locator("#modal .pw-fs").first.fill(str(n)); await pg.locator("#modal .btn.primary", has_text="Confirm").click(); await pg.wait_for_timeout(700)
async def run(b, phone):
    t = "phone: " if phone else "desktop: "; errs = []
    ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    get = lambda: pg.evaluate(f"(() => {{ const d={DB}; return [d.requests.find(x=>x.id==='rq-140'), d.purchase_orders.filter(x=>x.request_id==='rq-140'), d.stock_moves.filter(m=>m.ref==='REQ-7140').length]; }})()")
    await login(pg, "s01", "home"); await pg.evaluate(SETUP)
    await open_(pg, "s39"); await order(pg, 0); r, po, mv = await get()
    check([s["role"] for s in r["steps"]] == ["PM", "QS", "MD", "PROC"] and r["step_index"] == 2 and r["status"] == "Pending", t + "the MD step is added and waits")
    check(r["amount"] == 600 and not po and not mv, t + "new total, no order and no stock moved yet")
    check(r["history"][-1]["action"] == "MD approval added", t + "written in the history")
    await open_(pg, "s01"); await pg.locator("#modal .btn.primary", has_text="Approve").click(); await pg.wait_for_timeout(300); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500)
    await open_(pg, "s39"); await order(pg, 0); r, po, mv = await get()
    check(r["status"] == "Approved" and len(po) == 1 and po[0]["amount"] == 600, t + "after the MD the order is made")
    check(not errs, t + "no script errors " + str(errs)); await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); await asyncio.gather(run(b, False), run(b, True)); await b.close()
    print("ALL PASS" if not fails else "FAILED: %s" % fails); sys.exit(1 if fails else 0)
asyncio.run(main())
