"""v157: after the MD approved, a higher total goes back to him (unit rates and "Check stock and order"); lower totals go on."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login
fails = []
def check(ok, name):
    print(("PASS " if ok else "FAIL ") + name)
    if not ok: fails.append(name)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
SETUP = """() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)), it=d.stock_items[0], s=(r)=>({role:r,label:r}), n=new Date().toISOString();
  d.stock_moves.push({id:'mv-157',move_date:'2026-12-01',item_id:it.id,store_id:d.stores.find(s=>!s.project_id).id,to_store_id:'',qty:500,move_type:'Receive',project_id:'',ref:'T',by_id:'s39',note:''});
  const mk=(id,f)=>d.requests.push({id,ref_no:'REQ-'+id,type:'Material',title:'v157 '+id,project_id:'p1',requester_id:'s11',amount:(10-f)*100,status:'Pending',step_index:2,steps:['PM','QS','MD','PROC'].map(s),
    items:[{item_id:it.id,name:it.name,unit:'pc',qty:10,from_stock:f,to_order:10-f,unit_cost:100}],history:[{at:n,by:'s11',action:'Submitted',note:''}],created_at:n,needed_by:'2027-01-20'});
  mk('7157',0); mk('7158',5); localStorage.setItem(k, JSON.stringify(d)); }"""
async def open_(pg, who, ref, lang=None):
    await login(pg, who, "requests"); await pg.wait_for_timeout(300)
    for t in ["Waiting for my approval", "All"]:
        if await pg.locator("table.list tbody tr", has_text=ref).count(): break
        await pg.locator(".main .tabs .tab", has_text=t).first.click(); await pg.wait_for_timeout(300)
    await pg.locator("table.list tbody tr", has_text=ref).first.click(); await pg.wait_for_timeout(300)
async def approve(pg, ref):
    await open_(pg, "s01", ref); await pg.locator("#modal .btn.primary", has_text="Approve").click(); await pg.wait_for_timeout(300); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500)
async def rate(pg, who, ref, v):
    await open_(pg, who, ref); await pg.locator("#modal .btn", has_text="Unit rates").click(); await pg.wait_for_timeout(250)
    txt = await pg.locator("#modal").last.inner_text(); await pg.fill('#mform [name="r0"]', str(v)); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500); return txt
async def run(b, phone):
    t = "phone: " if phone else "desktop: "; errs = []
    ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    get = lambda i: pg.evaluate(f"(() => {{ const d={DB}; return [d.requests.find(x=>x.id==='{i}'), d.purchase_orders.filter(x=>x.request_id==='{i}'), d.stock_moves.filter(m=>m.ref==='REQ-{i}').length, d.notifications.filter(n=>n.record_id==='{i}')]; }})()")
    await login(pg, "s01", "home"); await pg.evaluate(SETUP)
    await approve(pg, "REQ-7157"); r, *_ = await get("7157"); check(r["step_index"] == 3 and r["md_amount"] == 1000, t + "the MD approves, his total is kept")
    txt = await rate(pg, "s39", "REQ-7157", 90); check("A higher total goes back to the MD" in txt, t + "the unit rate window says so")
    r, *_ = await get("7157"); check(r["step_index"] == 3 and r["amount"] == 900, t + "a lower total stays at Procurement")
    await rate(pg, "s39", "REQ-7157", 100); r, *_ = await get("7157"); check(r["step_index"] == 3 and r["amount"] == 1000, t + "up to what the MD approved: stays")
    await rate(pg, "s31", "REQ-7157", 101); r, po, mv, notes = await get("7157")
    check(r["step_index"] == 2 and r["status"] == "Pending" and r["amount"] == 1010 and r["md_amount"] == 1000 and not r["proc_status"], t + "one dollar a piece more by QS: back to the MD")
    check(r["history"][-1]["action"] == "Back to the MD" and "$1,010" in r["history"][-1]["note"] and "$1,000" in r["history"][-1]["note"], t + "written in the history with both totals")
    await pg.wait_for_timeout(300); r, po, mv, notes = await get("7157")
    md = [n for n in notes if n["to_id"] == "s01" and "Total went up" in n["title"]]; oth = [n for n in notes if n["to_id"] == "s11" and "Back to the MD" in n["title"]]
    check(len(md) == 1 and "$1,000" in md[0]["body"] and "$1,010" in md[0]["body"], t + "the MD gets an alert with both totals"); check(oth and "$" not in oth[0]["title"] + oth[0]["body"], t + "the others only that it went back")
    await open_(pg, "s01", "REQ-7157"); txt = await pg.locator("#modal").last.inner_text(); check("The MD approved before" in txt and "$1,000" in txt, t + "the MD sees what he approved before")
    if os.environ.get("SHOT"): await pg.screenshot(path=os.environ["SHOT"] + ("-phone" if phone else "-desk") + "-md.png")
    await approve(pg, "REQ-7157"); r, *_ = await get("7157"); check(r["step_index"] == 3 and r["md_amount"] == 1010, t + "he approves the new total")
    # the stores give less than expected
    await approve(pg, "REQ-7158"); r, *_ = await get("7158"); check(r["md_amount"] == 500, t + "second request approved")
    await open_(pg, "s39", "REQ-7158"); await pg.locator("#modal .btn", has_text="Check stock and order").click(); await pg.wait_for_timeout(300)
    f = pg.locator("#modal .pw-fs").first; await f.fill("5"); check(not await pg.locator(".pw-sum .warnline").count(), t + "same split: no warning")
    await f.fill("4"); check(await pg.locator(".pw-sum .warnline").count() == 1, t + "one piece more to order: warning on the screen")
    if os.environ.get("SHOT"): await pg.screenshot(path=os.environ["SHOT"] + ("-phone" if phone else "-desk") + "-order.png")
    await pg.locator("#modal .btn.primary", has_text="Confirm").click(); await pg.wait_for_timeout(600); r, po, mv, _ = await get("7158")
    check(r["step_index"] == 2 and r["amount"] == 600 and not po and not mv, t + "back to the MD, nothing ordered and nothing taken from stock")
    await approve(pg, "REQ-7158"); await open_(pg, "s39", "REQ-7158"); await pg.locator("#modal .btn", has_text="Check stock and order").click(); await pg.wait_for_timeout(300)
    await pg.locator("#modal .pw-fs").first.fill("4"); await pg.locator("#modal .btn.primary", has_text="Confirm").click(); await pg.wait_for_timeout(700); r, po, mv, _ = await get("7158")
    check(r["status"] == "Approved" and len(po) == 1 and po[0]["amount"] == 600, t + "after the MD the order is made")
    # a total that changed while the MD had the window open
    await pg.evaluate("""() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)), r=d.requests.find(x=>x.id==='7157'); r.step_index=2; localStorage.setItem(k, JSON.stringify(d)); }""")
    await pg.reload(); await open_(pg, "s01", "REQ-7157"); await pg.locator("#modal .btn", has_text="Unit rates").click(); await pg.wait_for_timeout(250); await pg.fill('#mform [name="r0"]', "110"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500)
    await pg.locator("#modal .btn.primary", has_text="Approve").click(); await pg.wait_for_timeout(300); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500)
    r, *_ = await get("7157"); check(r["step_index"] == 3 and r["md_amount"] == 1100, t + "the MD changes the rate, then approves in the same window")
    # the MD himself at the Procurement step
    await rate(pg, "s01", "REQ-7157", 120); r, *_ = await get("7157"); check(r["step_index"] == 3 and r["amount"] == 1200 and r["md_amount"] == 1200, t + "the MD's own change counts as his approval")
    check(not errs, t + "no script errors " + str(errs)); await ctx.close()
async def khmer(b):
    ctx = await new_context(b); pg = await ctx.new_page(); await login(pg, "s01", "home")
    for s in ["Back to the MD", "The MD approved before", "The total is higher than the MD approved. It goes back to the MD.", "This order is higher than the MD approved. Confirm sends it back to the MD.",
              "The MD approved $1,000. A higher total goes back to the MD.", "Pipe: $1 → $2 · total $1,010, the MD approved $1,000", "The total is higher than the MD approved. It goes back to the MD first: update GID and try again."]:
        k = await pg.evaluate("(s) => I18N.km(s) || ''", s)
        check(any("\u1780" <= c <= "\u17ff" for c in k), "Khmer: " + s[:60])
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); await asyncio.gather(run(b, False), run(b, True), khmer(b)); await b.close()
    print("ALL PASS" if not fails else "FAILED: %s" % fails); sys.exit(1 if fails else 0)
asyncio.run(main())
