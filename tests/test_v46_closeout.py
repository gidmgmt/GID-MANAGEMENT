"""v46 (asked and approved by Jack): Settings → Close-out, MD and System Admin only. Export (ZIP with record book PDF,
Excel, restore file, READ ME and photos), then delete after 4 confirmations; stock balances never change; a project whose
site store still holds stock is refused; deleted projects stay as a line in Archived; yearly close-out of company data."""
import asyncio, os, sys, zipfile, json, datetime
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    passes += bool(ok)
    if not ok: fails.append(name)
    print(("PASS " if ok else "FAIL ") + name, flush=True)

D = "() => JSON.parse(localStorage.getItem('gid-demo-v6'))"
SETUP = """() => { const k='gid-demo-v6', d=JSON.parse(localStorage.getItem(k)); const ago=(n)=>{const t=new Date(); t.setDate(t.getDate()-n); return t.toISOString().slice(0,10);};
  const p3=d.projects.find(p=>p.code==='DEMO-103'); p3.status='Completed'; p3.archived_on=ago(400);
  const p5=d.projects.find(p=>p.code==='DEMO-105'); p5.status='Completed'; p5.archived_on=ago(10);
  const p1=d.projects.find(p=>p.code==='DEMO-101'); p1.status='Completed'; p1.archived_on=ago(500);
  d.stores.push({id:'st-p3', name:'DEMO-103 site store', store_type:'Site', project_id:p3.id});
  d.stock_moves.push({id:'zm1', move_date:ago(450), item_id:d.stock_items[0].id, store_id:d.stores[0].id, qty:-12, move_type:'Issue', project_id:p3.id, ref:'test'},
                     {id:'zm2', move_date:ago(450), item_id:d.stock_items[0].id, store_id:'st-p3', qty:12, move_type:'Receive', project_id:p3.id},
                     {id:'zm3', move_date:ago(420), item_id:d.stock_items[0].id, store_id:'st-p3', qty:-12, move_type:'Use', project_id:p3.id});
  d.daily_reports.push({id:'zr3', kind:'Site', session:'End of day', project_id:p3.id, report_date:ago(430), author_id:'s11', manpower:9, work_done:'Ceiling works', photos:[d.daily_reports.find(r=>(r.photos||[]).length).photos[0]], captions:['Ceiling']});
  d.stores.filter(x=>x.project_id===p3.id && x.id!=='st-p3').forEach(st=>{ const g={}; d.stock_moves.filter(m=>m.store_id===st.id).forEach(m=>{g[m.item_id]=(g[m.item_id]||0)+Number(m.qty||0)});
    Object.entries(g).forEach(([it,q])=>{ if(q){ d.stock_moves.push({id:'zr-'+it+st.id, move_date:ago(380), item_id:it, store_id:st.id, qty:-q, move_type:'Return', project_id:p3.id}, {id:'zr2-'+it+st.id, move_date:ago(380), item_id:it, store_id:d.stores[0].id, qty:q, move_type:'Return', project_id:p3.id}); } }); });
  const y=new Date().getFullYear()-2;
  d.stock_moves.push({id:'zy1', move_date:y+'-03-01', item_id:d.stock_items[1].id, store_id:d.stores[0].id, qty:40, move_type:'Receive'}, {id:'zy2', move_date:y+'-07-01', item_id:d.stock_items[1].id, store_id:d.stores[0].id, qty:-15, move_type:'Issue'});
  d.audit_log.push({id:'zya', at:y+'-05-05T03:00:00Z', actor_id:'s01', action:'Test', summary:'old line'});
  d.requests.push({id:'zyl', ref_no:'REQ-9001', type:'Leave', requester_id:'s11', title:'Old leave', status:'Approved', steps:[], history:[], created_at:y+'-04-04T03:00:00Z'});
  localStorage.setItem(k, JSON.stringify(d)); }"""
BAL = """(item) => { const d=JSON.parse(localStorage.getItem('gid-demo-v6')); const g={}; d.stock_moves.filter(m=>m.item_id===item).forEach(m=>{g[m.store_id]=(g[m.store_id]||0)+Number(m.qty||0)}); return JSON.stringify(Object.fromEntries(Object.entries(g).filter(([k,v])=>v).sort())); }"""

async def export_zip(pg, tag):
    async with pg.expect_download(timeout=90000) as dl:
        await pg.click("#modal [data-co=export]")
    d = await dl.value; path = await d.path(); z = zipfile.ZipFile(path); names = z.namelist()
    await pg.wait_for_selector("#modal .co-list", timeout=30000)
    return z, names

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        ctx = await new_context(b, accept_downloads=True); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "admin"); await pg.evaluate(SETUP)
        for who, want in (("s30", False), ("s31", False), ("s33", True), ("s01", True)):
            await login(pg, who, "admin"); await pg.wait_for_timeout(300)
            check((await pg.locator(".st-tabs .tab", has_text="Close-out").count() == 1) == want, f"{who}: Close-out tab {'shown' if want else 'hidden'}")
        await login(pg, "s01", "admin/closeout"); await pg.wait_for_timeout(500)
        rows = pg.locator(".closeout .co-row")
        txt = await pg.inner_text(".main")
        check("DEMO-103" in txt and "DEMO-105" in txt and "Ready to close out" in txt, "archived projects listed, the old one ready")
        r5 = rows.filter(has_text="DEMO-105")
        check(await r5.locator("button.danger").is_disabled(), "project archived 10 days: Delete is not possible")
        # export only
        r3 = rows.filter(has_text="DEMO-103")
        await r3.locator(".btn", has_text="Export").click(); await pg.wait_for_selector("#modal [data-co=export]")
        check(await pg.locator('#modal input[value="drive"]').is_disabled(), "demo: Google Drive option off, Download chosen")
        z, names = await export_zip(pg, "export")
        base = names[0].split("/")[0]
        need = ["DEMO-103 - Project record book.pdf", "DEMO-103 - Project data.xlsx", "DEMO-103 - Restore file (for System Admin).json", "READ ME.txt"]
        check(all(any(n.endswith(x) for n in names) for x in need), f"ZIP has PDF, Excel, restore file, READ ME ({len(names)} files)")
        check(any("/Photos/" in n for n in names), "ZIP has the photos")
        pdf = z.read([n for n in names if n.endswith(".pdf")][0]); check(pdf[:4] == b"%PDF" and len(pdf) > 20000, f"record book is a real PDF ({len(pdf)//1024} KB)")
        xl = z.read([n for n in names if n.endswith(".xlsx")][0]); check(xl[:2] == b"PK", "Excel file is a real .xlsx")
        rest = json.loads(z.read([n for n in names if n.endswith(".json")][0])); check(rest["kind"] == "project" and any(r["id"] == "zr3" for r in rest["tables"]["daily_reports"]), "restore file holds the project's records")
        check(await pg.locator("#modal [data-co=next2]").count() == 0, "Export only: no delete step")
        await pg.click("#modal [data-co=cancel]"); await pg.wait_for_timeout(300)
        check(not [x for x in (await pg.evaluate(D))["projects"] if x["code"] == "DEMO-103"][0].get("removed_at"), "export alone deletes nothing")
        # site store holding stock blocks the delete (DEMO-101 has a site store with stock)
        bal0 = await pg.evaluate(BAL, (await pg.evaluate(D))["stock_items"][0]["id"])
        r1 = rows.filter(has_text="DEMO-101")
        await r1.locator("button.danger").click(); await pg.wait_for_selector("#modal [data-co=export]")
        await export_zip(pg, "p1")
        await pg.check("#co-checked"); await pg.click("#modal [data-co=next2]")
        await pg.fill("#co-code", "DEMO-101"); await pg.click("#modal [data-co=next3]"); await pg.click("#modal [data-co=delete]"); await pg.wait_for_timeout(800)
        d = await pg.evaluate(D); p1 = [x for x in d["projects"] if x["code"] == "DEMO-101"][0]
        site_has = any(s.get("project_id") == p1["id"] for s in d["stores"])
        check(not p1.get("removed_at") and (site_has), "project whose site store holds stock is refused")
        await pg.keyboard.press("Escape"); await login(pg, "s01", "admin/closeout"); await pg.wait_for_timeout(400)
        # full delete of DEMO-103 with the 4 confirmations
        item0 = d["stock_items"][0]["id"]; bal_before = await pg.evaluate(BAL, item0)
        await pg.locator(".closeout .co-row", has_text="DEMO-103").locator("button.danger").click(); await pg.wait_for_selector("#modal [data-co=export]")
        check(await pg.locator("#modal .co-steps span").count() == 4, "delete shows 4 steps")
        await export_zip(pg, "p3")
        await pg.click("#modal [data-co=next2]"); await pg.wait_for_timeout(200)
        check(await pg.locator("#co-code").count() == 0, "step 2: must tick 'I opened and checked'")
        await pg.check("#co-checked"); await pg.click("#modal [data-co=next2]"); await pg.wait_for_selector("#co-code")
        await pg.fill("#co-code", "DEMO-999"); await pg.click("#modal [data-co=next3]"); await pg.wait_for_timeout(200)
        check(await pg.locator("#modal [data-co=delete]").count() == 0, "step 3: wrong code refused")
        await pg.fill("#co-code", "demo-103"); await pg.click("#modal [data-co=next3]"); await pg.wait_for_selector("#modal [data-co=delete]")
        await pg.click("#modal [data-co=cancel]"); await pg.wait_for_timeout(200)
        check(not [x for x in (await pg.evaluate(D))["projects"] if x["code"] == "DEMO-103"][0].get("removed_at"), "Cancel at step 4 deletes nothing")
        await pg.locator(".closeout .co-row", has_text="DEMO-103").locator("button.danger").click(); await pg.wait_for_selector("#modal [data-co=export]")
        await export_zip(pg, "p3b"); await pg.check("#co-checked"); await pg.click("#modal [data-co=next2]")
        await pg.fill("#co-code", "DEMO-103"); await pg.click("#modal [data-co=next3]"); await pg.click("#modal [data-co=delete]"); await pg.wait_for_timeout(900)
        d = await pg.evaluate(D); p3 = [x for x in d["projects"] if x["code"] == "DEMO-103"][0]
        check(p3.get("removed_at") and p3["status"] == "Removed" and "Downloaded" in (p3.get("package_ref") or ""), "project marked removed with the package noted")
        check(not [r for r in d["daily_reports"] if r["project_id"] == p3["id"]] and not [r for r in d["stores"] if r.get("project_id") == p3["id"]], "its reports and site store are deleted")
        check(await pg.evaluate(BAL, item0) == bal_before, f"stock balances unchanged ({bal_before})")
        check(any(a["action"] == "Closed out" for a in d["audit_log"]), "activity log has the close-out line")
        check(any(n.get("title") == "Close-out done" and n["to_id"] == "s01" for n in d["notifications"]), "MD gets a message")
        await login(pg, "s01", "projects"); await pg.click(".main .tabs .tab:has-text('Archived')"); await pg.wait_for_timeout(300)
        check("Deleted after close-out" in await pg.inner_text(".main"), "Archived tab keeps a line for the deleted project")
        await pg.locator(".main tbody tr", has_text="DEMO-103").first.click(); await pg.wait_for_timeout(300)
        check(await pg.locator(".phub-h").count() == 0, "a deleted project does not open")
        # yearly
        y = datetime.date.today().year - 2
        item1 = d["stock_items"][1]["id"]; b1 = await pg.evaluate(BAL, item1)
        await login(pg, "s01", "admin/closeout"); await pg.wait_for_timeout(400)
        yr = pg.locator(".closeout .co-row", has_text=f"Year {y}")
        check(await yr.count() == 1 and "Ready" in await yr.inner_text(), f"year {y} listed as ready")
        await yr.locator("button.danger").click(); await pg.wait_for_selector("#modal [data-co=export]")
        z, names = await export_zip(pg, "year")
        check(any(n.endswith(f"GID {y} - Company data.xlsx") for n in names), "year package has the Excel file")
        await pg.check("#co-checked"); await pg.click("#modal [data-co=next2]"); await pg.fill("#co-code", str(y)); await pg.click("#modal [data-co=next3]"); await pg.click("#modal [data-co=delete]"); await pg.wait_for_timeout(800)
        d = await pg.evaluate(D)
        check(not [a for a in d["audit_log"] if a["id"] == "zya"] and not [r for r in d["requests"] if r["id"] == "zyl"], "old year's log line and leave are deleted")
        check(await pg.evaluate(BAL, item1) == b1, f"stock balances unchanged after the yearly close-out ({b1})")
        await pg.wait_for_timeout(200)
        check("Done" in await pg.locator(".closeout .co-row", has_text=f"Year {y}").inner_text(), "year marked done")
        # phone + Khmer look
        ctx2 = await new_context(b, phone=True); pg2 = await ctx2.new_page(); pg2.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg2, "s01", "admin/closeout"); await pg2.wait_for_timeout(500); await pg2.screenshot(path="/tmp/co-phone.png", full_page=True)
        await pg.screenshot(path="/tmp/co-desk.png", full_page=True)
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)
asyncio.run(main())
