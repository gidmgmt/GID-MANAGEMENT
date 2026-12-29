"""v151: Site forms INS (inspection with checklist), SI (site instruction) and EOT (extension of time): the whole way of each paper, one A4 page, the alerts,
the checklists page, who sees money, Khmer (demo data, local mode).
Run from the repo root:  python3 tests/test_v151_ins_si_eot.py   (exit code 1 if anything fails; GID_SHOTS=folder keeps pictures and PDFs)"""
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login
import test_v150_site_forms as F
from test_v150_site_forms import check, shot, rec, notes, b, paper, go, hand, pdf, PIC, DB, fails


async def open_(pg, who, no):
    await login(pg, who, "forms"); await pg.locator(".tabs .tab", has_text=re.compile("^" + no.split("-")[0])).click(); await pg.wait_for_timeout(200)
    await pg.locator("table.list tbody tr", has_text=no).first.click(); await pg.wait_for_selector("#modal .fx-sheet")


async def form(pg, vals, photos=0):  # fills the open window and goes to the check of the paper
    for k, v in vals.items():
        el = pg.locator(f"#mform [name={k}]")
        if await el.evaluate("(e) => e.tagName") == "SELECT": await el.select_option(v)
        else: await el.fill(v)
    if photos: await pg.set_input_files("#mform .evidence input[multiple]", files=PIC * photos); await pg.wait_for_timeout(500)
    await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#fx-go")


async def lines(pg, marks):  # ticks the checklist: y / n / x for each line; the last known answers stay when None
    for i, m in enumerate(marks):
        if m: await pg.locator(f"#mform .fx-check [data-i='{i}'] .c-{m[0]}").click()
        if m and m[0] == "n": await pg.fill(f"#mform [name=note_{i}]", m[1:])


async def back(pg, vals): await b(pg, "The paper is back"); await pg.wait_for_selector("#mform"); await form(pg, vals, 1)


async def acts(pg): return await pg.locator("#modal .fx-acts .btn").all_inner_texts()


async def start(br, phone):
    ctx = await new_context(br, phone=phone); ctx.set_default_timeout(15000); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    return ctx, pg, errs, "phone" if phone else "computer"


async def ins(br, phone):
    ctx, pg, errs, tag = await start(br, phone)
    # ---------- INS ----------
    await login(pg, "s12", "forms"); check([x.split()[0] for x in await pg.locator(".tabs .tab").all_inner_texts()][:5] == ["RFI", "RFA", "INS", "SI", "EOT"], "five lists")
    await pg.locator(".tabs .tab", has_text="INS").first.click(); await pg.wait_for_timeout(200)
    await pg.click(".main .btn.primary:has-text('New INS')"); await pg.wait_for_selector("#mform")
    check(await pg.locator("#mform [name=list] option").count() == 19, "18 checklists to choose from")
    await pg.select_option("#mform [name=project_id]", "p1"); await pg.select_option("#mform [name=list]", "rebar"); check("10 lines to check, before concrete" in await pg.inner_text("#fx-list"), "the checklist opens by the kind of work")
    await form(pg, {"subject": "Slab rebar, level 4", "area": "Grid A to D", "ref_docs": "S-210"}, 1)
    P = await paper(pg); await shot(pg, tag + "-ins-1"); check(P["n"] == 2 and not P["over"] and P["lines"] >= 2 and P["side"] <= 1 and "Lap length" in P["text"] and "Rebar, before concrete" in P["text"], "INS: the list is on one A4 page with room to write", P)
    n0 = len(await pg.evaluate(DB + ".site_forms")); await go(pg); no = "INS-101-003"; f = await rec(pg, no); check(f["status"] == "GID to check" and len(await pg.evaluate(DB + ".site_forms")) == n0 + 1 and len(f["details"]["items"]) == 10, "sent for the GID check")
    check("Do not cover yet" in await pg.inner_text("#modal"), "site sees Do not cover yet"); check("Open the checklist" not in await acts(pg), "the site engineer cannot pass his own check")
    N = await notes(pg, f["id"], "Please check with the list"); check("s29:action" in N and "s03:action" in N, "the inspector and the PM get the alert", N)
    await open_(pg, "s29", no); await b(pg, "Open the checklist"); await lines(pg, ["y"] * 9); check("1 line left" in await pg.inner_text("#fx-left"), "it counts the lines left")
    await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(300); check(await pg.locator("#fx-go").count() == 0, "every line must be checked")
    await lines(pg, [None] * 4 + ["nCover only 15 mm at grid B", "x"] + [None] * 3 + ["y"]); await shot(pg, tag + "-ins-2")
    await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(300); check(await pg.locator("#fx-go").count() == 0, "a line that is not OK needs a photo")
    await form(pg, {}, 1); check("goes back to site" in await pg.inner_text("#modal .fx-rv"), "the inspector reads the result first"); await go(pg)
    f = await rec(pg, no); check(f["status"] == "To correct" and f["details"]["checks"][4]["v"] == "n" and f["rounds"] == [], "not OK: back to site, no paper goes out", f["status"])
    check("s12:rejected" in await notes(pg, f["id"], "do not cover"), "site is told not to cover")
    await open_(pg, "s12", no); await b(pg, "Correct it"); await form(pg, {}); await go(pg)
    await open_(pg, "s29", no); await b(pg, "Open the checklist"); check("Last time: Cover only" in await pg.inner_text("#modal") and "1 line left" in await pg.inner_text("#fx-left"), "after the correction only the wrong line is checked again")
    await lines(pg, [None] * 4 + ["y"]); await form(pg, {}); await go(pg); f = await rec(pg, no); check(f["status"] == "Ready to hand over" and f["checked_by"] == "s29" and f["rev"] == 0, "GID check passed", f["status"])
    await open_(pg, "s12", no); await hand(pg, "Mr. Dara", "Consultant"); await go(pg)
    await b(pg, "The paper is back"); await pg.select_option("#mform [name=res]", "F"); check(await pg.locator("#fx-no input").count() == 10 and await pg.locator("#fx-no").is_visible(), "failed: which lines"); await pg.check("#fx-no [name=no_3]"); await form(pg, {"answer": "Lap too short"}, 1)
    P = await paper(pg); await shot(pg, tag + "-ins-3"); check(P["n"] == 3 and not P["over"], "the signed paper is shown before saving", P["n"]); await go(pg); f = await rec(pg, no)
    check(f["status"] == "To correct" and [c["v"] for c in f["details"]["checks"]].count("n") == 1 and f["rounds"][0]["no"] == [3], "failed by the consultant: that line is checked again", f["details"]["checks"])
    await b(pg, "Correct it"); await form(pg, {}); await go(pg); f = await rec(pg, no); check(f["rev"] == 1, "the next paper is revision 1")
    await open_(pg, "s03", no); await b(pg, "Open the checklist"); await lines(pg, [None] * 3 + ["y"]); await form(pg, {}); await go(pg); await open_(pg, "s12", no); await hand(pg, "Mr. Dara", "Consultant"); await go(pg)
    await back(pg, {"res": "P"}); await go(pg); f = await rec(pg, no); check(f["status"] == "Passed" and "OK to cover" in await pg.inner_text("#modal .fx-flag.ok"), "passed: OK to cover", f["status"])
    n, size, txt, fname = await pdf(pg, tag + "-ins"); check(n in (0, 3) and "A4" in size and fname == no + "-Rev1-EN.pdf" and (not txt or "Lap length and lap position" in txt), "the INS PDF is A4 with real text", (n, size, fname))
    check("s13:info" in await notes(pg, f["id"], "OK to cover"), "the site team gets OK to cover")
    await login(pg, "s12", "schedule"); check("Slab rebar, plant room" in await pg.inner_text(".main"), "the inspection is in the Schedule")
    await login(pg, "s29", "qaqc"); await pg.locator(".tabs .tab", has_text="Inspections").click(); await pg.wait_for_timeout(200); await b_main(pg, "Open the inspections"); check(await pg.locator(".tabs .tab.on", has_text="INS").count() == 1, "QA/QC leads to INS")
    # ---------- checklists ----------
    await pg.locator(".tabs .tab", has_text="Checklists").click(); await pg.wait_for_timeout(200); await shot(pg, tag + "-lists"); check(await pg.locator(".fx-lists .card").count() == 18, "the 18 checklists")
    await pg.locator(".fx-lists .card", has_text="Painting").locator(".btn", has_text="Change").click(); await pg.fill("#mform [name=items]", "\n".join("Line %d" % i for i in range(15))); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(300); check(await pg.locator("#mform").count() == 1, "15 lines are refused")
    await pg.fill("#mform [name=items]", "Wall is dry\nTwo coats"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500); check("Two coats" in await pg.locator(".fx-lists .card", has_text="Painting").inner_text(), "the inspector changes a list")
    await b_main(pg, "New checklist"); await pg.fill("#mform [name=kind]", "Glass wall"); await pg.fill("#mform [name=before]", "handing over"); await pg.fill("#mform [name=items]", "\n".join(("Check number %d of the glass wall, frame, silicone and every joint of it, all OK now" % i)[:80] for i in range(1, 15))); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500)
    await pg.locator(".fx-lists .card", has_text="Props and bracing").locator(".btn", has_text="Stop using").click(); await pg.wait_for_timeout(400)
    await login(pg, "s12", "forms"); await pg.locator(".tabs .tab", has_text="Checklists").click(); await pg.wait_for_timeout(200); check(await pg.locator(".fx-lists .btn").count() == 0 and await pg.locator(".fx-lists .card").count() == 18, "site reads the lists, without the stopped one")
    await pg.locator(".tabs .tab", has_text="INS").first.click(); await pg.click(".main .btn.primary:has-text('New INS')"); await pg.select_option("#mform [name=project_id]", "p1"); await pg.select_option("#mform [name=list]", label="Glass wall · Architecture"); await form(pg, {"subject": "Glass wall " * 10, "area": "Level 1 " * 9, "ref_docs": "A-1, " * 15})
    P = await paper(pg); await shot(pg, tag + "-ins-14"); check(P["n"] == 1 and not P["over"] and P["lines"] >= 2, "14 long lines still fit on one A4 page", P)
    await pg.click("#modal [data-l=km]"); await pg.wait_for_timeout(600); P = await paper(pg); check(not P["over"], "also in Khmer")
    await pg.click("#modal [data-l=en]"); await pg.wait_for_timeout(300)
    check(not errs, tag + ": no errors in the app (INS)", errs[:3]); await ctx.close()


async def si_eot(br, phone):
    ctx, pg, errs, tag = await start(br, phone)
    # ---------- SI ----------
    await login(pg, "s12", "forms"); await pg.locator(".tabs .tab", has_text=re.compile("^SI")).click(); await pg.wait_for_timeout(200)
    await pg.click(".main .btn.primary:has-text('New SI')"); check(await pg.locator("#mform [name=cost]").count() == 0, "site does not answer cost and time")
    await form(pg, {"project_id": "p1", "subject": "Add six sockets", "body": "Add six double sockets on the south wall. " * 20, "area": "Meeting room 1", "from": "Client PM", "said": "By phone"}); P = await paper(pg); await shot(pg, tag + "-si-1"); check(P["n"] == 1 and not P["over"], "SI on one A4 page", P); await go(pg)
    no = "SI-101-002"; f = await rec(pg, no); check(f["status"] == "PM to check", "SI goes to the PM"); check("s03:action" in await notes(pg, f["id"], "New site instruction"), "the PM is asked")
    await open_(pg, "s03", no); await b(pg, "Check the cost and the time"); await form(pg, {"cost": "Yes", "time": "Yes"}); check("a price will follow" in (await paper(pg))["text"], "the paper says a price will follow"); await go(pg)
    await open_(pg, "s12", no); check("Wait for the signed paper" in await pg.inner_text("#modal"), "site waits for the paper"); await hand(pg, "Client PM"); await go(pg)
    await back(pg, {"res": "YC", "answer": "Only four sockets"}); await go(pg); f = await rec(pg, no); check(f["status"] == "Confirmed with changes" and "You can do the work" in await pg.inner_text("#modal"), "confirmed", f["status"])
    await open_(pg, "s03", no); await b(pg, "Start a variation"); check(no in await pg.input_value("#mform [name=reason]"), "a variation starts from the SI"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(600)
    v = await pg.evaluate(DB + ".variations.filter((v) => v.title === 'Add six sockets')"); check(len(v) == 1 and len(v[0]["evidence"]) == 1, "the signed paper is attached to the variation", len(v))
    # ---------- EOT ----------
    await pg.evaluate("(() => { const k = 'gid-demo-v6', d = JSON.parse(localStorage.getItem(k)); const t = d.daily_reports.find((r) => r.project_id === 'p1'); for (let i = 1; i < 5; i++) d.daily_reports.push(Object.assign({}, t, { id: 'wet' + i, kind: 'Site', session: 'End of day', report_date: new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA'), weather: 'Rain (all day)', issues: i === 1 ? 'Water in the lift pit all day' : '' })); localStorage.setItem(k, JSON.stringify(d)); })()"); await pg.reload(); await pg.wait_for_selector(".rail")
    await open_(pg, "s03", no); await b(pg, "Start an EOT"); T = await pg.inner_text("#fx-proof"); check(no in T, "an EOT starts from the SI, the SI is the first proof", T)
    await pg.select_option("#mform [name=cause]", "Heavy rain or flood"); since = await pg.evaluate("new Date(Date.now() - 10 * 864e5).toLocaleDateString('en-CA')"); await pg.fill("#mform [name=since]", since); await pg.locator("#mform [name=since]").dispatch_event("change"); await pg.wait_for_timeout(200)
    T = await pg.inner_text("#fx-proof"); ticked = await pg.locator("#fx-proof input:checked").evaluate_all("(x) => x.map((i) => i.value)"); check("4 days with rain" in T and "lift pit" in T and any("rain" in x for x in ticked) and not any("lift pit" in x for x in ticked), "GID finds the rain and the problems by itself, the rain is ticked", (T, ticked))
    await form(pg, {"lost": "4", "body": "No outside work was possible.", "proof_more": "Photos of the site gate"}); P = await paper(pg); await shot(pg, tag + "-eot-1"); check(P["n"] == 1 and not P["over"] and "4 days with rain" in P["text"] and "site gate" in P["text"], "EOT on one A4 page with the proof", P); await go(pg)
    no = "EOT-101-002"; f = await rec(pg, no); check(f["status"] == "QS to count" and (await pg.evaluate("([a, b]) => (Date.parse(b) - Date.parse(a)) / 864e5", [since, f["due_date"]])) == 28, "28 days to tell the client", f["due_date"])
    check({"s31:action", "s33:action"} <= set(await notes(pg, f["id"], "count the days")), "the QS team is asked")
    await open_(pg, "s31", no); await b(pg, "Count the days and the cost"); await form(pg, {"days": "6", "cost": "1250.50", "how": "4 rain days and 2 drying days"}); P = await paper(pg); check("$1,250.50" in P["text"] and "6 days" in P["text"], "days and cost are on the paper"); await go(pg)
    check("Approve, make the paper" not in await acts(pg), "the QS cannot approve it"); await open_(pg, "s03", no); check("Approve, make the paper" not in await acts(pg), "nor the PM")
    await open_(pg, "s01", no); check("2 drying days" in await pg.inner_text("#modal .fx-turn"), "the MD reads how it was counted"); await b(pg, "Approve, make the paper"); await pg.wait_for_timeout(500)
    await open_(pg, "s30", no); await hand(pg, "Client PM"); await go(pg); await back(pg, {"res": "MP", "answer": "Send the rain record"}); await go(pg); f = await rec(pg, no); check(f["status"] == "QS to count", "more proof: back to the QS")
    await open_(pg, "s31", no); await b(pg, "Count the days and the cost"); await form(pg, {}); await go(pg); check((await rec(pg, no))["rev"] == 1, "revision 1"); await open_(pg, "s01", no); await b(pg, "Approve, make the paper"); await pg.wait_for_timeout(500)
    await open_(pg, "s30", no); await hand(pg, "Client PM"); await go(pg); await b(pg, "The paper is back"); await pg.select_option("#mform [name=res]", "GP"); await pg.fill("#mform [name=got]", "6"); await pg.fill("#mform [name=answer]", "Five days only"); await pg.set_input_files("#mform .evidence input[multiple]", files=PIC); await pg.wait_for_timeout(400); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(300); check(await pg.locator("#fx-go").count() == 0, "fewer days must be fewer")
    await pg.fill("#mform [name=got]", "5"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#fx-go"); await shot(pg, tag + "-eot-2"); await go(pg)
    old = await pg.evaluate(DB + ".projects.find((p) => p.id === 'p1').end_date"); await open_(pg, "s03", no); await b(pg, "Move the finish date"); await pg.wait_for_timeout(700); f = await rec(pg, no); new_ = await pg.evaluate(DB + ".projects.find((p) => p.id === 'p1').end_date")
    check(f["status"] == "Granted in part" and (await pg.evaluate("([a, b]) => (Date.parse(b) - Date.parse(a)) / 864e5", [old, new_])) == 5 and "The finish date moved" in await pg.inner_text("#modal"), "the PM moves the finish date by 5 days", (old, new_, f["status"]))
    n, size, txt, fname = await pdf(pg, tag + "-eot"); check(n in (0, 2) and (not txt or "Granted, fewer days" in txt), "the EOT PDF", (n, fname))
    # the countdown, and who sees an EOT
    await pg.evaluate("(() => { const k = 'gid-demo-v6', d = JSON.parse(localStorage.getItem(k)); d.site_forms.find((f) => f.id === 'sf7').due_date = new Date(Date.now() + 3 * 864e5).toLocaleDateString('en-CA'); d.app_settings.push({ id: 'pb', key: 'price_block', value: { on: true } }); localStorage.setItem(k, JSON.stringify(d)); })()")
    await login(pg, "s03", "forms"); await pg.wait_for_timeout(2500); N = await notes(pg, "sf7", "left to tell the client"); check("s31:action" in N and "s01:action" in N, "3 days left: the QS and the MD are warned", N)
    await login(pg, "s12", "forms"); check(await pg.locator(".tabs .tab", has_text="EOT").count() == 0 and not await pg.evaluate(DB + ".notifications.some((n) => n.to_id === 's12' && /^EOT/.test(n.title))"), "with prices hidden, site does not see EOTs and gets no alert")
    await login(pg, "s31", "forms"); await pg.locator(".tabs .tab", has_text="RFI").click(); await pg.wait_for_timeout(200); check(await pg.locator(".main .btn", has_text="New RFI").count() == 0, "a QS makes only EOTs")
    check(not errs, tag + ": no errors in the app (SI, EOT)", errs[:3]); await ctx.close()


async def khmer(br, phone):
    ctx, pg, errs, tag = await start(br, phone)
    async def kl(who): await login(pg, who, "forms"); await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(500)
    await kl("s29")
    LEFT = r"""(sel) => { const out = new Set(), w = document.createTreeWalker(document.querySelector(sel), 4); let n; while ((n = w.nextNode())) { const p = n.parentElement; if (p.closest('.notr, .fx-paper, script, style, .hist, .fx-trip, option[value^="p"]')) continue; const t = n.nodeValue.trim(); if (/[A-Za-z]{4,}/.test(t.replace(/(RF[IA]|INS|EOT|SI)-\S+( · Slab.*)?|Structure consultant|DEMO-\S+|Telegram|chiller|Green In Design|CCTV/gi, ''))) out.add(t); } return [...out]; }"""
    skip = ("Slab", "Waterproofing of", "Structure consultant", "Glass", "Line ", "Wall is dry", "Two coats", "Check number", "Kum Sophea", "Kim Keo", "Client's architect", "Konthosochivo")
    async def km(sel, name): left = [x for x in await pg.evaluate(LEFT, sel) if not x.startswith(skip)]; check(not left, name + " in Khmer", left)
    await pg.locator(".tabs .tab").nth(2).click(); await pg.wait_for_timeout(300); await km(".main", "the INS list"); await pg.locator("table.list tbody tr", has_text="INS-101-001").click(); await pg.wait_for_selector("#modal .fx-sheet"); await km("#modal", "the INS window"); await shot(pg, tag + "-km-1")
    await pg.locator("#modal .fx-acts .btn").first.click(); await pg.wait_for_timeout(300); await km("#modal", "the checklist"); await shot(pg, tag + "-km-2")
    await lines(pg, ["y"] * 10); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#fx-go"); await pg.click("#modal [data-l=km]"); await pg.wait_for_timeout(600); P = await paper(pg); check("ប្រវែង និងទីតាំងតដែក" in P["text"] and not P["over"], "the Khmer INS paper", P); await km("#modal", "the check window"); await shot(pg, tag + "-km-3"); await go(pg)
    n, size, txt, fname = await pdf(pg, tag + "-ins-km"); check(n in (0, 1), "the Khmer INS PDF is one page", n)
    await kl("s29"); await pg.locator(".tabs .tab").nth(6).click(); await pg.wait_for_timeout(300); await km(".main", "the checklists page")
    await kl("s03")
    for i, name in ((3, "SI"), (4, "EOT")):
        await pg.locator(".tabs .tab").nth(i).click(); await pg.wait_for_timeout(300); await pg.locator(".main .toolbar .btn.primary").click(); await pg.wait_for_selector("#mform"); await km("#modal", "the new " + name + " form"); await kl("s03")
    check(not errs, "no errors in the app", errs[:3]); await ctx.close()


async def b_main(pg, text): await pg.locator(".main .btn", has_text=text).first.click(); await pg.wait_for_timeout(400)


async def main():
    async with async_playwright() as p:
        kw = {"executable_path": "/opt/pw-browsers/chromium"} if os.path.exists("/opt/pw-browsers/chromium") else {}
        br = await p.chromium.launch(**kw); R = await asyncio.gather(*[f(br, x) for f in (ins, si_eot, khmer) for x in (False, True)], return_exceptions=True); await br.close()
        for r in R:
            if isinstance(r, BaseException): fails.append("stopped"); print("STOPPED", repr(r)[:600]); import traceback; traceback.print_tb(r.__traceback__, 1)
    print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)

if __name__ == "__main__": asyncio.run(main())
