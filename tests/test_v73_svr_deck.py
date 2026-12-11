"""v73: site visit report presentations: internal (all slides) and for the client (choose what to show, slides fit the choice). PDF slides and PowerPoint."""
import asyncio, sys, os, zipfile, re
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"

def pptx_text(path):
    z = zipfile.ZipFile(path); sl = sorted([n for n in z.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", n)], key=lambda n: int(re.findall(r"\d+", n)[0]))
    return len(sl), " ".join(z.read(n).decode("utf8", "ignore") for n in sl)

def pdf_pages(path):
    raw = open(path, "rb").read(); return raw.count(b"/Type /Page\n") or len(re.findall(rb"/Type\s*/Page[^s]", raw))

async def open_svr(pg, who="s03"):
    await login(pg, who, "svr"); await pg.wait_for_timeout(500)
    await pg.locator("table.list tbody tr, .list .row", has_text="SVR-2026-0001").first.click(); await pg.wait_for_timeout(700)

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, viewport={"width": 1280, "height": 900}, accept_downloads=True)
        await ctx.add_init_script("window.GID_NO_TILES = 1;")
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await open_svr(pg)
        check(await pg.locator("#modal .btn", has_text="Presentation (internal)").count() == 1, "internal presentation button")
        check(await pg.locator("#modal .btn", has_text="Presentation for client").count() == 1, "client presentation button")
        # ---- internal
        await pg.locator("#modal .btn", has_text="Presentation (internal)").click(); await pg.wait_for_timeout(800)
        names = await pg.evaluate("[...document.querySelectorAll('#modal .pr-list li .chk span')].map(s => s.textContent)")
        check(len(names) == 9 and names[0] == "Cover" and names[-1] == "Thank you", f"internal: 9 slides listed {names}")
        check(await pg.locator("#modal .pr-scale .gs.green").count() == 1, "internal preview shows the green cover")
        await pg.locator("#modal .pr-list li", has_text="Site constraints").locator("input").uncheck(); await pg.wait_for_timeout(200)
        await pg.click("#pr-add"); await pg.wait_for_timeout(400)
        await pg.fill('#modal [name="title"]', "Notes for the MD"); await pg.fill('#modal textarea[name="text"]', "Owner pays 30% deposit")
        await pg.locator("#modal .btn.primary", has_text="Save slide").click(); await pg.wait_for_timeout(700)
        saved = await pg.evaluate(f"{DB}.site_visits.find(x => x.id === 'v1').deck")
        check(saved and any(x["k"] == "custom" for x in saved["internal"]) and next(x for x in saved["internal"] if x["k"] == "cons")["on"] is False, "internal choice saved on the report")
        async with pg.expect_download(timeout=40000) as dl: await pg.click("#pr-pptx")
        d = await dl.value; await d.save_as("/tmp/v73-int.pptx"); n, txt = pptx_text("/tmp/v73-int.pptx")
        check(d.suggested_filename == "SVR-2026-0001-internal-EN.pptx", f"internal file name {d.suggested_filename}")
        check(n == 9, f"internal PowerPoint: 8 ticked + own slide = 9 ({n})")
        check("Notes for the MD" in txt and "Go: prepare quotation" in txt and "Referral from past client" in txt and "$135,000" in txt, "internal PowerPoint carries the internal facts")
        check("Truck access" not in txt, "unticked slide left out")
        await pg.locator("#modal .btn", has_text="Close").last.click(); await pg.wait_for_timeout(300)
        async with pg.expect_download(timeout=60000) as dl: await pg.click("#pr-pdf")
        d = await dl.value; await d.save_as("/tmp/v73-int.pdf")
        check(pdf_pages("/tmp/v73-int.pdf") == 9, f"internal PDF: 9 pages ({pdf_pages('/tmp/v73-int.pdf')})")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # ---- client: defaults hide the internal things
        await open_svr(pg)
        await pg.locator("#modal .btn", has_text="Presentation for client").click(); await pg.wait_for_timeout(900)
        check(await pg.locator("#modal .svp-f").count() == 21, "client: 21 items to choose")
        off = await pg.evaluate("[...document.querySelectorAll('#modal .svp-f')].filter(c => !c.checked).map(c => c.value)")
        check(set(["budget", "risk", "opp", "decision", "est", "lead", "acts", "contact"]) <= set(off), f"budget, risks, decision, value, lead, actions, contact off at the start {off}")
        check(await pg.locator("#modal .svp-int").count() == 4, "4 items marked Internal")
        nav = await pg.locator("#modal .svp-nav b").inner_text()
        check(nav == "7 slides", f"default choice = 7 slides ({nav})")
        async with pg.expect_download(timeout=40000) as dl: await pg.click("#pr-pptx")
        d = await dl.value; await d.save_as("/tmp/v73-cl.pptx"); n, txt = pptx_text("/tmp/v73-cl.pptx")
        check(d.suggested_filename == "SVR-2026-0001-client-EN.pptx" and n == 7, f"client PowerPoint 7 slides ({n})")
        check("Prepared for Mr. Lim Chhay (owner) by Green In Design" in txt and "We send you our quotation by" in txt, "client wording")
        bad = [w for w in ["Referral from past client", "$135,000", "Go: prepare quotation", "120,000", "Slab crack may need", "012 888 456", "Ask EDC about 3-phase"] if w in txt]
        check(not bad, f"nothing internal in the client file {bad}")
        await pg.locator("#modal .btn", has_text="Close").last.click(); await pg.wait_for_timeout(300)
        # smaller choice: no notes -> table and site notes share a slide; 3 photos; opportunities on
        await pg.locator("#modal .svp-f[value=condnote]").uncheck(); await pg.wait_for_timeout(200)
        for k in ["map", "team", "pteam", "meas"]: await pg.locator(f"#modal .svp-f[value={k}]").uncheck(); await pg.wait_for_timeout(150)
        await pg.locator("#modal .svp-f[value=opp]").check(); await pg.wait_for_timeout(200)
        for i in [1, 3, 5]: await pg.locator(f"#modal .svp-p[data-p='{i}']").click(); await pg.wait_for_timeout(150)
        nav = await pg.locator("#modal .svp-nav b").inner_text()
        check(nav == "7 slides", f"merged found slide + Our view slide = 7 ({nav})")
        async with pg.expect_download(timeout=40000) as dl: await pg.click("#pr-pptx")
        d = await dl.value; await d.save_as("/tmp/v73-cl2.pptx"); n, txt = pptx_text("/tmp/v73-cl2.pptx")
        check("The site today" in txt and "Owner plans 2 more shophouses" in txt and "Kum Sophea · QS" not in txt, "client file follows the new choice")
        pics = [x for x in zipfile.ZipFile("/tmp/v73-cl2.pptx").namelist() if x.startswith("ppt/media/")]
        saved = await pg.evaluate(f"{DB}.site_visits.find(x => x.id === 'v1').deck.client")
        check(saved and saved["photos"] == [0, 2, 4] and "opp" in saved["sel"] and "map" not in saved["sel"], f"client choice remembered {saved}")
        await pg.locator("#modal .btn", has_text="Close").last.click(); await pg.wait_for_timeout(300)
        async with pg.expect_download(timeout=60000) as dl: await pg.click("#pr-pdf")
        d = await dl.value; await d.save_as("/tmp/v73-cl.pdf")
        check(pdf_pages("/tmp/v73-cl.pdf") == 7, f"client PDF 7 pages ({pdf_pages('/tmp/v73-cl.pdf')})")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # reopen: remembered
        await open_svr(pg); await pg.locator("#modal .btn", has_text="Presentation for client").click(); await pg.wait_for_timeout(800)
        check(not await pg.locator("#modal .svp-f[value=map]").is_checked() and await pg.locator("#modal .svp-f[value=opp]").is_checked(), "remembered choice comes back")
        await pg.locator("#modal [data-none='What we found']").click(); await pg.wait_for_timeout(200)
        check(not await pg.locator("#modal .svp-f[value=cond]").is_checked(), "None clears a group")
        # Khmer
        await pg.select_option("#pr-lang", "km"); await pg.wait_for_timeout(400)
        async with pg.expect_download(timeout=40000) as dl: await pg.click("#pr-pptx")
        d = await dl.value; await d.save_as("/tmp/v73-km.pptx"); n, txt = pptx_text("/tmp/v73-km.pptx")
        check("សូមអរគុណ" in txt and "Noto Sans Khmer" in txt and d.suggested_filename.endswith("-KH.pptx"), "Khmer client PowerPoint")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # who: Finance has no SVR access; a site engineer can open but not save choices
        await login(pg, "s34", "svr"); await pg.wait_for_timeout(300)
        check(await pg.locator("text=SVR-2026-0001").count() == 0, "Finance: no site visits")
        # phone
        await pg.set_viewport_size({"width": 390, "height": 844}); await open_svr(pg)
        await pg.locator("#modal .btn", has_text="Presentation for client").click(); await pg.wait_for_timeout(800)
        check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), "phone: client window fits")
        await pg.screenshot(path="/tmp/v73-phone.png")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
