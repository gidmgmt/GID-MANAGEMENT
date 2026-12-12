"""v66 documents: DC uploads for the client, client answer A–D (DC only), Upload revision (counted), history,
site sees the latest with a banner, reminder after 7 days, transmittal + PDF, register Excel, superseded mark, design quality."""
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
PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000101 00000 n \ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n170\n%%EOF"
open("/tmp/rev.pdf", "wb").write(PDF)
DATA = "data:application/pdf;base64," + base64.b64encode(PDF).decode()

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b, viewport={"width": 1280, "height": 900}, accept_downloads=True); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "home")
        await pg.evaluate(f"""() => {{ const d = JSON.parse(localStorage.getItem('gid-demo-v6'));
          d.documents.push({{ id: 'zd1', project_id: 'p1', doc_no: 'ZZ-100', title: 'Test counter', discipline: 'Interior', doc_type: 'Drawing', revision: 0, status: 'Approved', owner_id: 's22', due_date: '', notes: '', file_url: '{DATA}', file_name: 'zz.pdf', progress: 100 }},
            {{ id: 'zd2', project_id: 'p1', doc_no: 'ZZ-200', title: 'Test ceiling', discipline: 'Interior', doc_type: 'Drawing', revision: 0, status: 'Approved', owner_id: 's22', notes: '', file_url: '{DATA}', progress: 100 }},
            {{ id: 'zd3', project_id: 'p1', doc_no: 'ZZ-300', title: 'Test wall', discipline: 'Interior', doc_type: 'Drawing', revision: 0, status: 'Approved', owner_id: 's22', notes: '', file_url: '{DATA}', progress: 100 }});
          localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }}""")
        async def open_doc(sid, no):
            await login(pg, sid, "docs"); await pg.wait_for_timeout(300)
            await pg.locator("table.list tbody tr", has_text=no).first.click(); await pg.wait_for_timeout(400)
        # designer: no client answer, no upload for client
        await open_doc("s22", "ZZ-100")
        check(await pg.locator("#modal .btn", has_text="Upload for client").count() == 0 and await pg.locator("#modal .btn", has_text="Client answer").count() == 0, "designer cannot upload for the client or set the client answer")
        # DC uploads for the client
        await open_doc("s30", "ZZ-100"); await pg.locator("#modal .btn", has_text="Upload for client").click(); await pg.wait_for_timeout(700)
        d = await pg.evaluate(f"{DB}.documents.find(x => x.id === 'zd1')")
        check(d["status"] == "Issued" and d["sent_at"] and d["sent_by"] == "s30", "DC: Upload for client → with the client, date kept")
        # client answer C, GID mistake
        await open_doc("s30", "ZZ-100"); await pg.locator("#modal .btn", has_text="Client answer").click(); await pg.wait_for_timeout(300)
        await pg.select_option('#modal [name="client_status"]', "C"); await pg.fill('#modal [name="client_comment"]', "Counter top to quartz"); await pg.select_option('#modal [name="revise_reason"]', "GID mistake")
        await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(700)
        d = await pg.evaluate(f"{DB}.documents.find(x => x.id === 'zd1')")
        check(d["client_status"] == "C" and d["revise_reason"] == "GID mistake" and d["client_comment"] == "Counter top to quartz", "client answer C saved with comment and reason")
        await pg.wait_for_timeout(1500)
        notes = await pg.evaluate(f"{DB}.notifications.filter(n => (n.title || '').includes('ZZ-100') && n.title.includes('Client C')).map(n => n.to_id)")
        check("s22" in notes, f"designer gets 'please revise' alert ({notes})")
        # upload revision → rev 1, rev 0 superseded
        await open_doc("s30", "ZZ-100"); await pg.locator("#modal .btn", has_text="Upload revision").click(); await pg.wait_for_timeout(300)
        await pg.set_input_files('#modal input[type=file]', "/tmp/rev.pdf"); await pg.wait_for_timeout(400); await pg.fill('#modal [name="notes"]', "Quartz top"); await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(900)
        sib = await pg.evaluate(f"{DB}.documents.filter(x => x.doc_no === 'ZZ-100').map(x => [x.revision, x.status, x.sent_at ? 1 : 0])")
        check(sorted(sib) == [[0, "Superseded", 1], [1, "Issued", 1]], f"revision 1 uploaded, rev 0 superseded {sib}")
        await login(pg, "s30", "docs"); await pg.wait_for_timeout(300)
        row = await pg.locator("table.list tbody tr", has_text="ZZ-100").first.inner_text()
        check("Rev 1" in row and "With client" in row, "register: Rev 1 with the client")
        await pg.locator("table.list tbody tr", has_text="ZZ-100").first.click(); await pg.wait_for_timeout(400)
        hist = await pg.locator("#modal .dhist").inner_text()
        check("Rev 1" in hist and "Rev 0" in hist and "Counter top to quartz" in hist and "revised 1 time" in (await pg.locator("#modal").inner_text()).lower(), "history shows both revisions and the client comment")
        check(await pg.locator("#modal .dhist .f.sup").count() == 1, "old revision opens with the SUPERSEDED mark")
        async with pg.expect_download(timeout=20000) as dl:
            await pg.locator("#modal .dhist .f.sup").click(); await pg.wait_for_timeout(1200)
            if await pg.locator("#modal .btn", has_text="Download").count(): await pg.locator("#modal .btn", has_text="Download").first.click()
        sp = await (await dl.value).path(); data = open(sp, "rb").read()
        check(data[:4] == b"%PDF" and len(data) > len(PDF), "superseded PDF made with the mark")
        await pg.keyboard.press("Escape")
        # client answer A → site sees it with the green banner
        await open_doc("s30", "ZZ-100"); await pg.locator("#modal .btn", has_text="Client answer").click(); await pg.wait_for_timeout(300)
        await pg.select_option('#modal [name="client_status"]', "A"); await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(700)
        site = await pg.evaluate(f"(() => {{ const d = {DB}; return (d.project_members.find(m => m.project_id === 'p1' && /SITE/.test((d.staff.find(s => s.id === m.staff_id) || {{}}).groups || '')) || {{}}).staff_id; }})()")
        await login(pg, site, "docs"); await pg.wait_for_timeout(300)
        rows = await pg.evaluate("[...document.querySelectorAll('table.list tbody tr')].map(r => r.textContent)")
        zz = [r for r in rows if "ZZ-100" in r]
        check(len(zz) == 1 and "Rev 1" in zz[0] and "Approved for construction" in zz[0], f"site sees only the latest, approved for construction {zz}")
        a101 = [r for r in rows if "E-301" in r]
        check(a101 and "Not approved yet" in a101[0], "site sees 'Not approved yet' for a drawing still with the client")
        # reminder after 7 days (E-301 sent 9 days ago)
        await login(pg, "s30", "docs"); await pg.wait_for_timeout(2000)
        e = await pg.evaluate(f"{DB}.documents.find(x => x.doc_no === 'E-301' && x.status === 'Issued')")
        nn = await pg.evaluate(f"{DB}.notifications.filter(n => (n.title || '').includes('E-301') && n.title.includes('days with the client')).length")
        check(e.get("reminded_at") and nn >= 1, f"reminder after 7 days ({nn} alerts)")
        # transmittal
        await pg.locator(".main .btn", has_text="New transmittal").click(); await pg.wait_for_timeout(400)
        await pg.select_option('#modal [name="project_id"]', "p1"); await pg.wait_for_timeout(200); await pg.fill('#modal [name="to_name"]', "Demo Client A")
        boxes = await pg.locator("#tr-docs input").count()
        await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(500)
        async with pg.expect_download(timeout=30000) as trdl:
            await pg.locator("#modal .btn", has_text="Submit and make PDF").click()
        trp = open(await (await trdl.value).path(), "rb").read()
        check(trp[:4] == b"%PDF" and len(trp) > 5000, "transmittal PDF letter is made")
        t = await pg.evaluate(f"{DB}.transmittals[0]")
        st = await pg.evaluate(f"{DB}.documents.filter(x => ['zd2','zd3'].includes(x.id)).map(x => [x.status, x.transmittal_no])")
        check(boxes == 2 and t and len(t["doc_ids"]) == 2 and all(s == ["Issued", t["no"]] for s in st), f"transmittal {t and t['no']} sends 2 drawings {st}")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # register Excel
        await login(pg, "s30", "docs"); await pg.wait_for_timeout(300)
        async with pg.expect_download(timeout=20000) as dl: await pg.locator(".main .btn", has_text="Download register").click()
        check((await dl.value).suggested_filename.endswith(".xlsx"), "register downloads as Excel")
        # design quality for the Head of Design
        await login(pg, "s18", "docs"); await pg.locator(".main .tabs .tab", has_text="Design quality").click(); await pg.wait_for_timeout(400)
        q = await pg.locator(".main").inner_text()
        check("first-time approval" in q.lower() and "gid mistakes" in q.lower() and await pg.locator("table.list tbody tr").count() >= 1, "design quality numbers for the Head of Design")
        await login(pg, "s22", "docs"); await pg.wait_for_timeout(300)
        check(await pg.locator(".main .tabs .tab", has_text="Design quality").count() == 0, "a designer does not see design quality")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)
asyncio.run(main())
