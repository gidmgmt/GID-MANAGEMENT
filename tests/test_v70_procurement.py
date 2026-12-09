"""v70 procurement: Check stock and order (stock first, the rest ordered, no supplier/price typed), tracking to
Delivered to site, request photos, Received on site with photos (stock path and PO path)."""
import asyncio, sys, os, base64
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login
passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
open("/tmp/v70.png", "wb").write(PNG)
SETUP = """() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)), p = 'p1';
  const st = d.stores.find(s => !s.project_id); const it = d.stock_items[0];
  d.stock_moves.push({ id:'mv-v70', move_date:'2026-12-01', item_id: it.id, store_id: st.id, to_store_id:'', qty: 5, move_type:'Receive', project_id:'', ref:'TEST', by_id:'s39', note:'' });
  const ok = new Set(d.stores.filter(s => !s.project_id || s.project_id === p).map(s => s.id));
  const av = d.stock_moves.filter(m => m.item_id === it.id).reduce((a, m) => a + (ok.has(m.store_id) ? m.qty : 0) - (ok.has(m.to_store_id) ? 0 : 0), 0);
  const mk = (id, ref, items, amt) => ({ id, ref_no: ref, type:'Material', title:'v70 '+ref, project_id:p, requester_id:'s11', amount:amt, status:'Pending', step_index:2,
    steps:[{role:'PM',label:'Project Manager approves'},{role:'QS',label:'QS checks budget'},{role:'PROC',label:'Procurement'}], items,
    history:[{at:new Date().toISOString(), by:'s11', action:'Submitted', note:''}], created_at:new Date().toISOString(), needed_by:'2026-12-20' });
  d.requests.push(mk('rq-a', 'REQ-7001', [{ item_id: it.id, name: it.name, unit: it.unit || 'pc', qty: av + 3, from_stock: 0, to_order: av + 3, unit_cost: 4 }, { item_id:'', name:'Special lamp', unit:'pc', qty:2, from_stock:0, to_order:2, unit_cost:10 }], 52));
  d.requests.push(mk('rq-b', 'REQ-7002', [{ item_id: it.id, name: it.name, unit: it.unit || 'pc', qty: 3, from_stock: 0, to_order: 3, unit_cost: 4 }], 12));
  localStorage.setItem(k, JSON.stringify(d)); return [it.id, av]; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "dashboard"); item, AV = await pg.evaluate(SETUP)
        # A: 5 in stock, 8 asked + a non-stock item -> 5 from stock, 3 + 2 ordered, PO without supplier, amount from rates
        await login(pg, "s39", "requests"); await pg.wait_for_timeout(300)
        for t in ["Waiting for my approval", "All"]:
            if await pg.locator("table.list tbody tr", has_text="REQ-7001").count(): break
            await pg.locator(".main .tabs .tab", has_text=t).first.click(); await pg.wait_for_timeout(300)
        await pg.locator("table.list tbody tr", has_text="REQ-7001").first.click(); await pg.wait_for_timeout(300)
        check(await pg.locator("#modal .btn", has_text="Check stock and order").count() == 1, "Procurement sees Check stock and order")
        await pg.locator("#modal .btn", has_text="Mark in progress").click(); await pg.wait_for_timeout(500)
        check(await pg.evaluate(f"{DB}.requests.find(x => x.id === 'rq-a').proc_status") == "In progress", "Mark in progress saved")
        await pg.locator("table.list tbody tr", has_text="REQ-7001").first.click(); await pg.wait_for_timeout(300)
        await pg.locator("#modal .btn", has_text="Check stock and order").click(); await pg.wait_for_timeout(400)
        check(await pg.locator("#modal select[name=supplier_id], #modal [name=amount]").count() == 0, "no supplier or price to type")
        vals = await pg.locator("#modal .pw-fs").evaluate_all("els => els.map(e => [e.value, e.disabled])")
        check(vals[0] == [str(AV), False] and vals[1][1] is True, f"stock filled first ({AV} of {AV + 3}), non-stock item cannot come from stock {vals}")
        await pg.screenshot(path="/tmp/shots/R2-check-stock.png")
        await pg.locator("#modal .btn.primary", has_text="Confirm").click(); await pg.wait_for_timeout(800)
        r = await pg.evaluate(f"{DB}.requests.find(x => x.id === 'rq-a')"); po = await pg.evaluate(f"{DB}.purchase_orders.find(x => x.request_id === 'rq-a')")
        left = await pg.evaluate(f"(() => {{ const d = {DB}; return d.stock_moves.filter(m => m.item_id === '{item}' && m.ref === 'REQ-7001').reduce((a, m) => a + m.qty, 0); }})()")
        check(r["status"] == "Approved" and r["proc_status"] == "Ordered" and r["items"][0]["from_stock"] == AV and r["items"][0]["to_order"] == 3, f"request ordered, items split {r['proc_status']}")
        check(po and not po.get("supplier_id") and abs(po["amount"] - (3 * 4 + 2 * 10)) < 0.01 and po["status"] == "Ordered", f"PO made with no supplier, amount from approved rates ({po and po['amount']})")
        check(left == -AV, f"{AV} released from stock ({left})")
        # site engineer receives the PO with photos
        await login(pg, "s11", "requests"); await pg.wait_for_timeout(300)
        await pg.locator("table.list tbody tr", has_text="REQ-7001").first.click(); await pg.wait_for_timeout(300)
        check(await pg.locator("#modal .btn", has_text="Received on site").count() == 1, "requester sees Received on site")
        await pg.locator("#modal .btn", has_text="Received on site").click(); await pg.wait_for_timeout(500)
        await pg.fill('#mform [name="delivered_note"]', "All arrived")
        await pg.set_input_files('#mform input[data-photos="delivered_photos"]', ["/tmp/v70.png", "/tmp/v70.png"]); await pg.wait_for_timeout(600)
        sel = pg.locator('#mform [name="to_stock"]')
        if await sel.count(): await sel.select_option("no")
        await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(900)
        r = await pg.evaluate(f"{DB}.requests.find(x => x.id === 'rq-a')"); po = await pg.evaluate(f"{DB}.purchase_orders.find(x => x.request_id === 'rq-a')")
        check(po["status"] == "Delivered" and len(po.get("delivered_photos") or []) == 2 and r["proc_status"] == "Delivered to site", "PO received with 2 photos, request Delivered to site")
        # B: all from stock -> no PO, Released from stock, then Received with photos
        await pg.evaluate(f"""() => {{ const d = {DB}; const st = d.stores.find(s => !s.project_id); d.stock_moves.push({{ id:'mv-v70b', move_date:'2026-12-02', item_id:'{item}', store_id: st.id, to_store_id:'', qty: 3, move_type:'Receive', project_id:'', ref:'TEST2', by_id:'s39', note:'' }}); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }}""")
        await login(pg, "s39", "requests"); await pg.wait_for_timeout(300)
        for t in ["Waiting for my approval", "All"]:
            if await pg.locator("table.list tbody tr", has_text="REQ-7002").count(): break
            await pg.locator(".main .tabs .tab", has_text=t).first.click(); await pg.wait_for_timeout(300)
        await pg.locator("table.list tbody tr", has_text="REQ-7002").first.click(); await pg.wait_for_timeout(300)
        await pg.locator("#modal .btn", has_text="Check stock and order").click(); await pg.wait_for_timeout(400)
        check("no order needed" in await pg.inner_text("#modal .pw-sum"), "summary says no order needed")
        await pg.locator("#modal .btn.primary", has_text="Confirm").click(); await pg.wait_for_timeout(800)
        r = await pg.evaluate(f"{DB}.requests.find(x => x.id === 'rq-b')"); po = await pg.evaluate(f"{DB}.purchase_orders.find(x => x.request_id === 'rq-b') || null")
        check(r["proc_status"] == "Released from stock" and po is None, "all from stock: no PO")
        await login(pg, "s11", "requests"); await pg.wait_for_timeout(300)
        await pg.locator("table.list tbody tr", has_text="REQ-7002").first.click(); await pg.wait_for_timeout(300)
        await pg.locator("#modal .btn", has_text="Received on site").click(); await pg.wait_for_timeout(400)
        await pg.fill('#mform [name="received_note"]', "Got it")
        await pg.set_input_files('#mform input[data-photos="received_photos"]', ["/tmp/v70.png"]); await pg.wait_for_timeout(500)
        await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(800)
        r = await pg.evaluate(f"{DB}.requests.find(x => x.id === 'rq-b')")
        check(r["proc_status"] == "Delivered to site" and len(r.get("received_photos") or []) == 1 and r.get("received_by") == "s11", "stock items received with photo")
        tr = await pg.locator("#modal .ptrack li").all_inner_texts()
        check(tr == ["In progress", "Stock checked", "Released from stock", "Delivered to site"] and await pg.locator("#modal .ptrack li.done").count() == 4, f"tracker for stock path {tr}")
        await pg.screenshot(path="/tmp/shots/R3-received.png"); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200); await pg.keyboard.press("Escape")
        # request with photos (generic Purchase)
        await pg.locator(".main .btn", has_text="New request").click(); await pg.wait_for_timeout(300)
        await pg.locator("#modal .typebtn", has_text="Purchase").click(); await pg.wait_for_timeout(300)
        await pg.fill('#mform [name="title"]', "v70 photo test"); await pg.fill('#mform [name="amount"]', "40")
        await pg.set_input_files('#mform input[data-photos="photos"]', ["/tmp/v70.png"]); await pg.wait_for_timeout(500)
        await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(800)
        r = await pg.evaluate(f"{DB}.requests.find(x => x.title === 'v70 photo test')")
        check(r and len(r.get("photos") or []) == 1, "purchase request saved with a photo")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # material request with photos
        await pg.locator(".main .btn", has_text="New request").click(); await pg.wait_for_timeout(300)
        await pg.locator("#modal .typebtn", has_text="Material").click(); await pg.wait_for_timeout(300)
        await pg.select_option('#modal select[data-k="item_id"]', item); await pg.wait_for_timeout(200)
        await pg.fill('#modal input[data-k="qty"]', "2"); await pg.locator('#modal input[data-k="qty"]').dispatch_event("change"); await pg.wait_for_timeout(200)
        await pg.set_input_files('#mr-ph', ["/tmp/v70.png"]); await pg.wait_for_timeout(500)
        check(await pg.locator("#modal .gallery img").count() == 1, "material request shows the photo")
        await pg.screenshot(path="/tmp/shots/R1-material-photo.png")
        await pg.locator("#mr-go").click(); await pg.wait_for_timeout(800)
        n = await pg.evaluate(f"{DB}.requests.filter(x => x.type === 'Material' && x.requester_id === 's11' && (x.photos || []).length === 1).length")
        check(n >= 1, "material request saved with a photo")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)
asyncio.run(main())
