"""v69 transmittal: the app drafts the letter (To = project client, subject, text), it can be edited before Submit;
after Submit the DC can Edit (letter + drawings) and Delete (soft, reason); drawings taken off go back to Approved."""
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
PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"
DATA = "data:application/pdf;base64," + base64.b64encode(PDF).decode()

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b, viewport={"width": 1280, "height": 900}, accept_downloads=True); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s01", "home")
        await pg.evaluate(f"""() => {{ const d = {DB};
          ['t1','t2','t3'].forEach((id, i) => d.documents.push({{ id, project_id: 'p1', doc_no: 'TT-' + (i + 1), title: 'Trans test ' + (i + 1), discipline: 'Interior', doc_type: 'Drawing', revision: 0, status: 'Approved', owner_id: 's22', notes: '', file_url: '{DATA}', progress: 100 }}));
          localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }}""")
        client = await pg.evaluate(f"{DB}.projects.find(x => x.id === 'p1').client")
        await login(pg, "s30", "docs"); await pg.wait_for_timeout(300)
        await pg.locator(".main .btn", has_text="New transmittal").click(); await pg.wait_for_timeout(300)
        await pg.select_option('#modal [name="project_id"]', "p1"); await pg.wait_for_timeout(200)
        check(await pg.input_value('#modal [name="to_name"]') == client, f"To is filled with the project's client ({client})")
        # untick TT-3
        await pg.locator("#tr-docs label", has_text="TT-3").locator("input").uncheck()
        await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(500)
        subj = await pg.input_value('#modal [name="subject"]'); body = await pg.input_value('#modal [name="body"]')
        pname = await pg.evaluate(f"{DB}.projects.find(x => x.id === 'p1').name")
        check(pname in subj and "for your review and approval" in body, "letter drafted: subject with project name, text by purpose")
        check(await pg.locator("#modal .trl-t tbody tr", has_text="TT-3").count() == 1 and not await pg.locator("#modal .trl-t tbody tr", has_text="TT-3").locator(".tr-on").is_checked(), "unticked drawing can still be added in the letter")
        await pg.fill('#modal [name="body"]', "Dear Sir,\n\nEdited text for the client.\n\nBest regards,")
        await pg.locator("#modal .trl-t tbody tr", has_text="TT-1").locator(".tr-cp").fill("2 A1 prints")
        await pg.locator("#modal .trl-t tbody tr", has_text="TT-1").locator(".tr-rm").fill("Urgent")
        await pg.select_option('#modal [name="purpose"]', "For information")
        check("Edited text" in await pg.input_value('#modal [name="body"]'), "own text kept when purpose changes")
        async with pg.expect_download(timeout=30000) as dl:
            await pg.locator("#modal .btn", has_text="Submit and make PDF").click()
        data = open(await (await dl.value).path(), "rb").read()
        check(data[:4] == b"%PDF" and len(data) > 5000, "PDF letter made on Submit")
        t = await pg.evaluate(f"{DB}.transmittals.find(x => x.project_id === 'p1')")
        st = await pg.evaluate(f"Object.fromEntries({DB}.documents.filter(x => ['t1','t2','t3'].includes(x.id)).map(x => [x.id, x.status]))")
        check(t and t["doc_ids"] == ["t1", "t2"] and "Edited text" in t["body"] and t["purpose"] == "For information" and t["lines"][0]["copies"] == "2 A1 prints" and t["lines"][0]["remark"] == "Urgent", "transmittal saved with the edited letter")
        check(st == {"t1": "Issued", "t2": "Issued", "t3": "Approved"}, f"sent drawings with client, unticked one still ready {st}")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        # client answers t2 -> cannot be taken off
        await pg.evaluate(f"""() => {{ const d = {DB}; d.documents.find(x => x.id === 't2').client_status = 'A'; localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }}""")
        await login(pg, "s30", "docs"); await pg.wait_for_timeout(300)
        await pg.locator(".main .tabs .tab", has_text="Transmittals").click(); await pg.wait_for_timeout(300)
        await pg.locator("table.list tbody tr", has_text=t["no"]).first.click(); await pg.wait_for_timeout(300)
        check(await pg.locator("#modal .btn", has_text="Edit").count() == 1 and await pg.locator("#modal .btn", has_text="Delete").count() == 1, "DC sees Edit and Delete")
        await pg.locator("#modal .btn", has_text="Edit").click(); await pg.wait_for_timeout(300)
        check(await pg.locator("#modal .trl-t tbody tr", has_text="TT-2").locator(".tr-on").is_disabled(), "answered drawing cannot be taken off")
        await pg.locator("#modal .trl-t tbody tr", has_text="TT-1").locator(".tr-on").uncheck()
        await pg.locator("#modal .trl-t tbody tr", has_text="TT-3").locator(".tr-on").check()
        await pg.fill('#modal [name="attn"]', "Mr. Dara")
        await pg.locator("#modal .btn", has_text="Save changes").click(); await pg.wait_for_timeout(800)
        t2 = await pg.evaluate(f"{DB}.transmittals.find(x => x.id === '{t['id']}')")
        st = await pg.evaluate(f"Object.fromEntries({DB}.documents.filter(x => ['t1','t2','t3'].includes(x.id)).map(x => [x.id, [x.status, x.transmittal_no || '']]))")
        check(sorted(t2["doc_ids"]) == ["t2", "t3"] and t2["attn"] == "Mr. Dara" and t2.get("edited_by") == "s30", "edit saved (drawings and attention)")
        check(st["t1"] == ["Approved", ""] and st["t3"] == ["Issued", t["no"]], f"taken-off drawing back to ready, added one sent {st}")
        await pg.keyboard.press("Escape")
        # designer cannot edit
        await login(pg, "s22", "docs"); await pg.wait_for_timeout(300)
        await pg.locator(".main .tabs .tab", has_text="Transmittals").click(); await pg.wait_for_timeout(300)
        await pg.locator("table.list tbody tr", has_text=t["no"]).first.click(); await pg.wait_for_timeout(300)
        check(await pg.locator("#modal .btn", has_text="Edit").count() == 0 and await pg.locator("#modal .btn", has_text="Delete").count() == 0, "designer cannot edit or delete")
        await pg.keyboard.press("Escape")
        # delete
        await login(pg, "s30", "docs"); await pg.wait_for_timeout(300)
        await pg.locator(".main .tabs .tab", has_text="Transmittals").click(); await pg.wait_for_timeout(300)
        await pg.locator("table.list tbody tr", has_text=t["no"]).first.click(); await pg.wait_for_timeout(300)
        await pg.locator("#modal .btn", has_text="Delete").click(); await pg.wait_for_timeout(300)
        await pg.fill('#modal [name="reason"]', "Wrong client")
        await pg.locator("#modal button[type=submit]").click(); await pg.wait_for_timeout(800)
        t3 = await pg.evaluate(f"{DB}.transmittals.find(x => x.id === '{t['id']}')")
        st = await pg.evaluate(f"Object.fromEntries({DB}.documents.filter(x => ['t1','t2','t3'].includes(x.id)).map(x => [x.id, x.status]))")
        check(t3 and t3.get("removed_at") and t3.get("removed_reason") == "Wrong client", "delete is soft with the reason")
        check(st == {"t1": "Approved", "t2": "Issued", "t3": "Approved"}, f"after delete: unanswered back to ready, answered stays {st}")
        check(await pg.locator("table.list tbody tr", has_text=t["no"]).count() == 0, "deleted transmittal hidden from the list")
        # khmer + phone render
        await pg.evaluate("() => { localStorage.setItem('gid-lang', 'km'); }")
        check(not errs, f"no page errors {errs}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)
asyncio.run(main())
