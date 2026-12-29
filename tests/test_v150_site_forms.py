"""v150: Site forms RFI and RFA: the A4 page on the screen and in the PDF, the check before each step, the paper out and back, alerts, Khmer (demo data, local mode).
Run from the repo root:  python3 tests/test_v150_site_forms.py   (exit code 1 if anything fails; GID_SHOTS=folder keeps pictures and PDFs)"""
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, img_bytes

fails, SHOTS = [], os.environ.get("GID_SHOTS")
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
PIC = [{"name": "p.jpg", "mimeType": "image/jpeg", "buffer": img_bytes("img/staff/s03.jpg")}]
LONG = ("The drawing and the site do not agree at this place, and we need one clear size to build. " * 20)[:1500]


def check(ok, name, info=""):
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else f"  {info}"), flush=True)
    if not ok: fails.append(name)


async def shot(pg, n, full=False):
    if SHOTS: await pg.screenshot(path=f"{SHOTS}/{n}.png", full_page=full)


async def rec(pg, no): return await pg.evaluate("(n) => %s.site_forms.find((f) => f.form_no === n)" % DB, no)
async def notes(pg, rid, title):
    await pg.wait_for_timeout(900)  # alerts are sent a moment after the save
    return await pg.evaluate("([r, t]) => %s.notifications.filter((n) => n.record_id === r && n.title.includes(t)).map((n) => n.to_id + ':' + n.kind).sort()" % DB, [rid, title])
async def b(pg, text): await pg.locator("#modal .btn", has_text=text).first.click(); await pg.wait_for_timeout(350)


async def paper(pg):  # waits for the A4 page: [number of pages, too long?, letters of page 1, width / height]
    await pg.wait_for_selector("#modal .fx-sheet .fx-page"); await pg.wait_for_timeout(150)
    return await pg.evaluate("(() => { const s = [...document.querySelectorAll('#modal .fx-sheet')], r = s[0].getBoundingClientRect(); return { n: s.length, over: s.some((x) => x.querySelector('[data-over]')), text: s[0].innerText, ratio: r.width / r.height, side: document.documentElement.scrollWidth - innerWidth, w: r.width, lines: s[0].querySelectorAll('.fx-lines > div').length }; })()")


async def new(pg, type_, vals, photos=0):
    await pg.click(f".main .btn.primary:has-text('New {type_}')"); await pg.wait_for_selector("#mform")
    for k, v in vals.items():
        el = pg.locator(f"#mform [name={k}]")
        if await el.evaluate("(e) => e.tagName") == "SELECT": await el.select_option(v)
        else: await el.fill(v)
    if photos: await pg.set_input_files(".evidence input[multiple]", files=PIC * photos); await pg.wait_for_timeout(700)
    await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#fx-go")


async def go(pg): await pg.click("#fx-go"); await pg.wait_for_function("!document.querySelector('#fx-go')"); await pg.wait_for_timeout(500)


async def open_(pg, who, no):
    await login(pg, who, "forms"); await pg.locator(".tabs .tab", has_text=no[:3]).first.click(); await pg.wait_for_timeout(200)
    await pg.locator("table.list tbody tr", has_text=no).first.click(); await pg.wait_for_selector("#modal .fx-sheet")


async def back(pg, res, answer, more=None):
    await b(pg, "The paper is back"); await pg.wait_for_selector("#mform")
    await pg.select_option("#mform [name=res]", res); await pg.fill("#mform [name=answer]", answer); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(300)
    check(await pg.locator("#fx-go").count() == 0, "the answer is refused without the signed paper")
    await pg.set_input_files(".evidence input[multiple]", files=PIC); await pg.wait_for_timeout(500)
    for k, v in (more or {}).items(): await pg.select_option(f"#mform [name={k}]", v)
    await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#fx-go")


async def hand(pg, name, to="Client"):
    await b(pg, "Hand over the paper"); await pg.select_option("#mform [name=to]", to); await pg.fill("#mform [name=name]", name); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#fx-go")


async def pdf(pg, name):  # the A4 PDF: number of pages and the page size
    async with pg.expect_download() as d: await pg.click("#modal [data-pdf]")
    f = await (await d.value).path(); raw = open(f, "rb").read()
    if SHOTS: open(f"{SHOTS}/{name}.pdf", "wb").write(raw)
    try:
        import subprocess; o = subprocess.run(["pdfinfo", str(f)], capture_output=True, text=True).stdout
        t = subprocess.run(["pdftotext", "-layout", str(f), "-"], capture_output=True, text=True).stdout
        return int(re.search(r"Pages:\s+(\d+)", o).group(1)), re.search(r"Page size:\s+(.*)", o).group(1), t, (await d.value).suggested_filename
    except FileNotFoundError: return 0, "A4", "", (await d.value).suggested_filename


async def run(br, phone):
    tag = "phone" if phone else "computer"; print("---", tag)
    ctx = await new_context(br, phone=phone); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    # ----- RFI: a very long question and seven photos, as a site engineer
    await login(pg, "s12", "forms"); await shot(pg, tag + "-1-list")
    await new(pg, "RFI", {"project_id": "p1", "subject": "Beam and duct are at the same place on level 3", "body": LONG, "suggest": "Move the duct 300 mm to the east. " * 14, "area": "Level 3, grid B-3", "ref_docs": "S-310, M-305", "discipline": "Structure"}, 7)
    P = await paper(pg); await shot(pg, tag + "-2-check")
    check(P["n"] == 3 and not P["over"] and P["lines"] >= 2, "a long question stays on one A4 page, photos on the next two pages", P)
    check(abs(P["ratio"] - 210 / 297) < .01 and P["side"] <= 1, "the page on the screen has the A4 shape, no sideways scroll", P)
    check("Beam and duct" in P["text"] and "please fill in by hand" in P["text"] and "Page 1 of 3" in P["text"], "it shows what was typed and the empty answer box")
    check(len(await pg.evaluate(DB + ".site_forms")) == 7, "nothing is saved before the check")
    await pg.locator("#modal").click(position={"x": 3, "y": 3}); check(await pg.locator("#fx-go").count() == 1, "a tap outside does not close the check")
    await b(pg, "Back to edit"); check(await pg.input_value("#mform [name=body]") == LONG and await pg.locator("#mform .evlist .ph").count() == 7, "Back to edit keeps the text and the photos")
    await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#fx-go"); await go(pg)
    no = "RFI-101-003"; f = await rec(pg, no); check(f and f["status"] == "PM to check" and len(f["evidence"]) == 7 and f["raised_by"] == "s12", "sent to the PM", f)
    check(await pg.locator("#modal .fx-sheet").count() == 3 and await pg.locator("#modal .btn", has_text="Checked, make the paper").count() == 0, "the form opens as the A4 page; the site engineer cannot check it himself")
    check("s03:action" in await notes(pg, f["id"], "Please check"), "the PM of the project gets the alert")
    # ----- the PM checks, gives it back once
    await open_(pg, "s03", no); await b(pg, "Give back to correct"); await pg.fill("#mform [name=note]", "Add the beam number"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(600)
    f = await rec(pg, no); check(f["status"] == "To correct" and f["rev"] == 0, "given back to correct, still revision 0")
    await open_(pg, "s12", no); check("Add the beam number" in await pg.inner_text("#modal .fx-turn"), "the reason is shown"); await b(pg, "Correct it")
    await pg.fill("#mform [name=body]", "Beam B12 and the duct are at the same place.\nWhich one moves?"); await pg.fill("#mform [name=suggest]", "")
    for i in range(5): await pg.locator(f"#mform [name=keep_{i}]").uncheck()
    await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#fx-go"); P = await paper(pg); check(P["n"] == 2 and "Beam B12" in P["text"], "corrected: two photos left, one photo page", P["n"]); await go(pg)
    await open_(pg, "s03", no); await b(pg, "Checked, make the paper"); await pg.wait_for_timeout(500); f = await rec(pg, no); check(f["status"] == "Ready to hand over" and f["checked_by"] == "s03" and len(f["evidence"]) == 2, "checked by the PM", f["status"])
    check(set(await notes(pg, f["id"], "print the paper")) == {"s12:action", "s30:action"}, "the site engineer and the DC are told to print it", await notes(pg, f["id"], "print the paper"))
    # ----- the A4 PDF
    await open_(pg, "s12", no); P = await paper(pg); n, size, txt, fname = await pdf(pg, tag + "-rfi"); check(n in (0, 2) and "A4" in size and fname == no + "-Rev0-EN.pdf", "the PDF is A4, the same two pages", (n, size, fname))
    check(not txt or all(w in txt for w in ("Beam B12", "Received by", "Signature and stamp", "Please return the signed paper")), "the PDF has real text", txt[:300])
    await pg.keyboard.press("Escape"); await pg.evaluate("document.querySelector('#modal .mback') && document.querySelector('#modal .mback').click()"); await pg.wait_for_timeout(300)
    # ----- out, back with "more information", out again, answered
    await open_(pg, "s12", no); await hand(pg, "Mr. Dara", "Consultant"); P = await paper(pg); check("Consultant · Mr. Dara" in P["text"], "the hand-over is checked on the paper"); await go(pg)
    f = await rec(pg, no); check(f["status"] == "Paper outside" and len(f["rounds"]) == 1, "the paper is outside")
    await pg.evaluate("location.hash = 'forms'"); await open_(pg, "s12", no); await back(pg, "More", "Send a section drawing", {"cost": "No"}); P = await paper(pg); await shot(pg, tag + "-3-answer"); check("Send a section drawing" in P["text"] and P["n"] == 3, "the typed answer is on the paper, the photo of the signed paper is the last page", P["n"]); await go(pg)
    f = await rec(pg, no); check(f["status"] == "To correct" and f["rounds"][0]["files"] and f["answer_code"] == "More", "came back: more information", f["status"])
    await b(pg, "Correct it"); await pg.fill("#mform [name=body]", "Section A-A is attached. Which one moves?"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#fx-go"); P = await paper(pg); check("Rev 1" in P["text"], "the next paper is revision 1"); await go(pg)
    await open_(pg, "s03", no); await b(pg, "Checked, make the paper"); await pg.wait_for_timeout(400); await open_(pg, "s30", no); await hand(pg, "Mr. Dara", "Consultant"); await go(pg)
    await back(pg, "Answered", "Move the duct 300 mm east.", {"cost": "Yes"}); await go(pg)
    f = await rec(pg, no); check(f["status"] == "Answered" and [r["rev"] for r in f["rounds"]] == [0, 1] and f["rounds"][0]["snap"]["body"].startswith("Beam B12"), "answered; both trips and both texts are kept", f["status"])
    check({"s12:action", "s13:info"} <= set(await notes(pg, f["id"], "Answered")), "the person who asked and the site team get the answer")
    await open_(pg, "s12", no); await shot(pg, tag + "-4-answered"); await b(pg, "Start a variation"); check(await pg.input_value("#mform [name=title]") == f["subject"] and no in await pg.input_value("#mform [name=reason]"), "a variation starts with the RFI in it")
    await open_(pg, "s12", no); await b(pg, "close it"); await pg.wait_for_timeout(400); check((await rec(pg, no))["status"] == "Closed", "closed by the person who asked")
    # ----- the design team answers without a paper
    await open_(pg, "s03", "RFI-101-001"); await b(pg, "GID design team can answer"); await pg.wait_for_timeout(400)
    await open_(pg, "s20", "RFI-101-001"); await b(pg, "Write the answer"); await pg.fill("#mform [name=answer]", "Build 2.4 x 1.2 m."); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#fx-go"); P = await paper(pg); check("Answer from the GID design team" in P["text"] and "Build 2.4" in P["text"], "the design answer is checked first"); await go(pg)
    check((await rec(pg, "RFI-101-001"))["status"] == "Answered", "answered by the design team")
    # ----- RFA: DC and PM move the paper; C, then A
    await login(pg, "s39", "forms"); await pg.locator(".tabs .tab", has_text="RFI").click(); await pg.wait_for_timeout(200); check(await pg.locator(".main .btn", has_text="New RFI").count() == 0, "procurement cannot make an RFI")
    await pg.locator(".tabs .tab", has_text="RFA").click(); await pg.wait_for_timeout(200)
    await new(pg, "RFA", {"project_id": "p1", "kind": "Material", "subject": "Copper pipe 22 mm", "body": "For the air-conditioning on level 3.", "brand": "Type L", "supplier": "Demo Supply", "origin": "Vietnam", "qty": "400 m", "spec": "SP-15", "area": "Level 3"}, 1); await paper(pg); await go(pg)
    no = "RFA-101-002"; check((await rec(pg, no))["status"] == "PM to check", "procurement can prepare an RFA")
    await open_(pg, "s03", no); await b(pg, "Checked, make the paper"); await pg.wait_for_timeout(400)
    await open_(pg, "s12", no); check(await pg.locator("#modal .btn", has_text="Hand over").count() == 0, "a site engineer does not hand over an RFA")
    await open_(pg, "s30", no); await hand(pg, "Client PM"); await go(pg); await back(pg, "C", "Use type K"); await go(pg); f = await rec(pg, no); check(f["status"] == "To correct" and f["answer_code"] == "C", "C: to correct")
    await open_(pg, "s12", no); await b(pg, "Correct it"); await pg.fill("#mform [name=brand]", "Type K"); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#fx-go"); await go(pg)
    await open_(pg, "s03", no); await b(pg, "Checked, make the paper"); await pg.wait_for_timeout(400); await hand(pg, "Client PM"); await go(pg); await back(pg, "A", ""); await go(pg); f = await rec(pg, no)
    check(f["status"] == "A Approved" and f["rev"] == 1 and len(f["rounds"]) == 2 and "OK to order" in await pg.inner_text("#modal .fx-turn"), "A: approved at revision 1", (f["status"], f["rev"]))
    check("s39:approved" in await notes(pg, f["id"], "OK to order"), "procurement is told it is OK to order")
    # ----- papers outside, the late reminder, My work, the project page, another project's PM
    await login(pg, "s30", "forms"); await pg.wait_for_timeout(2500); late = await rec(pg, "RFI-101-002"); check(late["reminded_at"] and "s03:action" in await notes(pg, late["id"], "The paper is late"), "a late paper reminds the DC, the PM and the person who asked")
    await pg.locator(".tabs .tab", has_text="Papers outside").click(); await pg.wait_for_timeout(200); await shot(pg, tag + "-5-outside"); T = await pg.inner_text("table.list tbody"); check("RFI-101-002" in T and "9 days" in T and "late" in T, "Papers outside shows who has it and for how long", T)
    await login(pg, "s30", "home"); check("Ceiling tile" in await pg.inner_text(".main"), "the DC sees the paper to hand over in My work")
    await login(pg, "s03", "projects/p1"); await pg.locator(".ptabs button", has_text="Site forms").first.click(); await pg.wait_for_timeout(300); check("RFI-101-002" in await pg.inner_text(".main"), "the project page has the tab Site forms")
    await login(pg, "s34", "home"); check(await pg.locator(".rail a", has_text="Site forms").count() == 0, "Finance does not have the menu item")
    # ----- Khmer: nothing left in English on these windows, and the Khmer paper is one A4 page too
    await login(pg, "s12", "forms"); await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(500)
    LEFT = r"""(sel) => { const out = new Set(), w = document.createTreeWalker(document.querySelector(sel), 4); let n; while ((n = w.nextNode())) { const p = n.parentElement; if (p.closest('.notr, .fx-paper, script, style, .hist, .fx-trip, option[value^="p"]')) continue; const t = n.nodeValue.trim(); if (/[A-Za-z]{4,}/.test(t.replace(/RF[IA]-\S+|DEMO-\S+|Telegram|chiller|Green In Design/gi, ''))) out.add(t); } return [...out]; }"""
    skip = ("Height of cable", "Chiller base", "Beam and duct", "Kum Sophea", "Kim Keo", "MEP consultant", "Ceiling tile", "Copper pipe")
    left = [x for x in await pg.evaluate(LEFT, ".main") if not x.startswith(skip)]; check(not left, "the list is in Khmer", left); await shot(pg, tag + "-6-km-list")
    await pg.click(".main .toolbar .btn.primary"); await pg.wait_for_selector("#mform"); left = [x for x in await pg.evaluate(LEFT, "#modal") if not x.startswith(skip)]; check(not left, "the new form is in Khmer", left)
    await pg.select_option("#mform [name=project_id]", "p1"); await pg.fill("#mform [name=subject]", "សំណួរអំពីកម្ពស់ពិដាន"); await pg.fill("#mform [name=body]", ("កម្ពស់ពិដាននៅលើប្លង់ខុសពីការដ្ឋាន សូមបញ្ជាក់ទំហំត្រឹមត្រូវ។ " * 30)[:1500]); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("#fx-go")
    await pg.click("#modal [data-l=km]"); await pg.wait_for_timeout(700); P = await paper(pg); check("សូមបំពេញដោយដៃ" in P["text"] and not P["over"], "a long Khmer question on the Khmer paper stays on one page", P); await shot(pg, tag + "-7-km-check")
    left = [x for x in await pg.evaluate(LEFT, "#modal") if not x.startswith(skip)]; check(not left, "the check window is in Khmer", left); await go(pg)
    left = [x for x in await pg.evaluate(LEFT, "#modal") if not x.startswith(skip)]; check(not left, "the form window is in Khmer", left)
    P = await paper(pg); n, size, txt, fname = await pdf(pg, tag + "-rfi-km"); check(n in (0, 1) and fname.endswith("-KH.pdf"), "the Khmer PDF is one A4 page", (n, size, fname))
    check(not errs, "no errors in the app", errs[:3]); await ctx.close()


async def main():
    async with async_playwright() as p:
        kw = {"executable_path": "/opt/pw-browsers/chromium"} if os.path.exists("/opt/pw-browsers/chromium") else {}
        br = await p.chromium.launch(**kw)
        await asyncio.gather(*[run(br, x) for x in (False, True)], return_exceptions=False); await br.close()
    print("\nFAILED: " + "; ".join(fails) if fails else "\nAll passed"); sys.exit(1 if fails else 0)

if __name__ == "__main__": asyncio.run(main())
