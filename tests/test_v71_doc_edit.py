"""v71: document window has Edit details. Before sending: number, title, type, discipline, due, comments.
After sending: only the DC / MD / System Admin, and the number is locked. Document shows its transmittal."""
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
async def open_doc(pg, who, no):
    await login(pg, who, "docs"); await pg.wait_for_timeout(300)
    await pg.locator(".main table.list tbody tr", has_text=no).first.click(); await pg.wait_for_timeout(400)
async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b, viewport={"width": 1280, "height": 900}); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "home")
        await pg.evaluate(f"""() => {{ const d = {DB};
          d.documents.push({{ id: 'e1', project_id: 'p1', doc_no: 'ED-1', title: 'Edit me', discipline: 'ELV', doc_type: 'Material approval', revision: 0, status: 'Draft', owner_id: 's22', notes: '', file_url: '' }},
            {{ id: 'e2', project_id: 'p1', doc_no: 'ED-2', title: 'Sent one', discipline: 'ELV', doc_type: 'Drawing', revision: 0, status: 'Issued', owner_id: 's22', notes: '', file_url: '', sent_at: '2026-12-01', transmittal_no: 'TR-X-001' }});
          d.transmittals = d.transmittals || []; d.transmittals.push({{ id: 'tx1', project_id: 'p1', no: 'TR-X-001', sent_on: '2026-12-01', to_name: 'Client', purpose: 'For approval', doc_ids: ['e2'], note: '', created_by: 's30' }});
          localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }}""")
        # designer edits a draft: number, title, own type
        await open_doc(pg, "s22", "ED-1")
        check(await pg.locator("#modal .btn", has_text="Edit details").count() == 1, "designer sees Edit details on a draft")
        await pg.locator("#modal .btn", has_text="Edit details").click(); await pg.wait_for_timeout(300)
        await pg.fill('#mform [name="doc_no"]', "ed-1a"); await pg.fill('#mform [name="title"]', "Edited title")
        await pg.select_option('#mform [name="doc_type"]', "__other"); await pg.fill('#mform [name="doc_type_other"]', "Data sheet")
        await pg.fill('#mform [name="notes"]', "Checked by Head of Design")
        await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(700)
        d = await pg.evaluate(f"{DB}.documents.find(x => x.id === 'e1')")
        check(d["doc_no"] == "ED-1A" and d["title"] == "Edited title" and d["doc_type"] == "Data sheet" and d["notes"] == "Checked by Head of Design", f"draft saved {d['doc_no']} {d['doc_type']}")
        # duplicate number refused
        await pg.keyboard.press("Escape"); await open_doc(pg, "s22", "ED-1A")
        await pg.locator("#modal .btn", has_text="Edit details").click(); await pg.wait_for_timeout(300)
        await pg.fill('#mform [name="doc_no"]', "ED-2"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500)
        check(await pg.evaluate(f"{DB}.documents.find(x => x.id === 'e1').doc_no") == "ED-1A", "number already used is refused")
        await pg.keyboard.press("Escape")
        # designer cannot edit a sent one
        await open_doc(pg, "s22", "ED-2")
        check(await pg.locator("#modal .btn", has_text="Edit details").count() == 0, "designer cannot edit after it was sent")
        await pg.keyboard.press("Escape")
        # DC edits a sent one, number locked; transmittal link
        await open_doc(pg, "s30", "ED-2")
        check(await pg.locator("#modal a", has_text="TR-X-001").count() == 1, "document shows its transmittal")
        await pg.locator("#modal .btn", has_text="Edit details").click(); await pg.wait_for_timeout(300)
        check(await pg.locator('#mform [name="doc_no"]').count() == 0, "number locked after sending")
        await pg.fill('#mform [name="title"]', "Sent one, new title"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(600)
        d = await pg.evaluate(f"{DB}.documents.find(x => x.id === 'e2')")
        check(d["title"] == "Sent one, new title" and d["doc_no"] == "ED-2" and d["status"] == "Issued", "DC changed the title; number and status kept")
        # site engineer: no edit
        await login(pg, "s11", "docs"); await pg.wait_for_timeout(300)
        rows = pg.locator(".main table.list tbody tr", has_text="ED-2")
        if await rows.count():
            await rows.first.click(); await pg.wait_for_timeout(300)
            check(await pg.locator("#modal .btn", has_text="Edit details").count() == 0, "site engineer cannot edit")
        else: check(True, "site engineer cannot edit (not listed)")
        check(not errs, f"no errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)
asyncio.run(main())
