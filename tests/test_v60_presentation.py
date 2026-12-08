"""v60: weekly report as a presentation: choose/reorder slides, own slide, PDF slides and an editable PowerPoint file."""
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

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, viewport={"width": 1280, "height": 900}, accept_downloads=True); pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        await login(pg, "s03", "daily"); await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(400)
        await pg.locator(".wk-due .btn", has_text="DEMO-101").first.click(); await pg.wait_for_timeout(800)
        await pg.click("#wk-ready"); await pg.wait_for_timeout(1200)
        await pg.locator("#modal .btn", has_text="Presentation").click(); await pg.wait_for_timeout(900)
        check(await pg.locator("#modal .pr-list li").count() == 11, "11 slides listed (v62: with the S-curve)")
        check(await pg.locator("#modal .pr-scale .gs.green").count() == 1, "preview shows the cover (green, no photo)")
        check(await pg.locator("#modal .pr-scale .gs.green [style*='p6'], #modal .pr-scale .gs.green img[src*='staff']").count() == 0, "cover has no photo")
        # reorder: move slide 3 up, untick safety, add an own slide
        await pg.locator("#modal .pr-up").nth(2).click(); await pg.wait_for_timeout(300)
        names = await pg.evaluate("[...document.querySelectorAll('#modal .pr-list li .chk span')].map(s => s.textContent)")
        check(names[1] == "Progress by work package" and names[2] == "Week summary", f"order changed {names[:3]}")
        await pg.locator("#modal .pr-list li", has_text="Health, safety and quality").locator("input").uncheck(); await pg.wait_for_timeout(200)
        await pg.click("#pr-add"); await pg.wait_for_timeout(400)
        await pg.fill('#modal [name="title"]', "Request to the client"); await pg.fill('#modal textarea[name="text"]', "Approve the access panel size\nConfirm the paint colour")
        await pg.locator("#modal .btn.primary", has_text="Save slide").click(); await pg.wait_for_timeout(700)
        names = await pg.evaluate("[...document.querySelectorAll('#modal .pr-list li .chk span')].map(s => s.textContent)")
        check("Request to the client" in names and names.index("Request to the client") == len(names) - 2, "own slide added before Thank you")
        saved = await pg.evaluate(f"{DB}.weekly_reports[0].slides")
        check(saved and saved[1]["k"] == "packages" and any(x["k"] == "custom" for x in saved) and next(x for x in saved if x["k"] == "safety")["on"] is False, "slide choice saved on the report")
        # PowerPoint
        async with pg.expect_download(timeout=40000) as dl: await pg.click("#pr-pptx")
        d = await dl.value; path = "/tmp/v60.pptx"; await d.save_as(path)
        z = zipfile.ZipFile(path); slides = [n for n in z.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", n)]
        txt = " ".join(z.read(n).decode("utf8", "ignore") for n in slides)
        check(len(slides) == 11, f"PowerPoint has 11 slides (10 chosen + own) ({len(slides)})")
        check("Request to the client" in txt and "Riverside Office Fit-out" in txt and "Thank you" in txt, "PowerPoint has the project, the own slide and Thank you")
        check("Toolbox talks held" not in txt, "unticked slide left out of the PowerPoint")
        check(any(n.startswith("ppt/charts/") for n in z.namelist()), "PowerPoint charts are real (editable) charts")
        await pg.locator("#modal .btn", has_text="Close").last.click(); await pg.wait_for_timeout(400)
        # PDF slides
        if not await pg.locator("#pr-pdf").count():
            await login(pg, "s03", "daily"); await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(400)
            await pg.locator("table.list tbody tr").first.click(); await pg.wait_for_timeout(700); await pg.locator("#modal .btn", has_text="Presentation").click(); await pg.wait_for_timeout(800)
        names = await pg.evaluate("[...document.querySelectorAll('#modal .pr-list li .chk span')].map(s => s.textContent)")
        check(names[1] == "Progress by work package", "saved order comes back when reopened")
        async with pg.expect_download(timeout=60000) as dl: await pg.click("#pr-pdf")
        d = await dl.value; await d.save_as("/tmp/v60.pdf")
        n = open("/tmp/v60.pdf", "rb").read().count(b"/Type /Page\n") or len(re.findall(rb"/Type\s*/Page[^s]", open("/tmp/v60.pdf", "rb").read()))
        check(n == 11, f"PDF slides: 11 pages ({n})")
        # Khmer PowerPoint
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await login(pg, "s03", "daily"); await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(400)
        await pg.locator("table.list tbody tr").first.click(); await pg.wait_for_timeout(700); await pg.locator("#modal .btn", has_text="Presentation").click(); await pg.wait_for_timeout(800)
        await pg.select_option("#pr-lang", "km"); await pg.wait_for_timeout(500)
        async with pg.expect_download(timeout=40000) as dl: await pg.click("#pr-pptx")
        d = await dl.value; await d.save_as("/tmp/v60-km.pptx")
        z = zipfile.ZipFile("/tmp/v60-km.pptx"); txt = " ".join(z.read(n).decode("utf8", "ignore") for n in z.namelist() if n.startswith("ppt/slides/slide"))
        check("សូមអរគុណ" in txt and "Noto Sans Khmer" in txt, "Khmer PowerPoint with a Khmer font")
        # phone
        await pg.keyboard.press("Escape"); await pg.set_viewport_size({"width": 390, "height": 844}); await pg.wait_for_timeout(300)
        await login(pg, "s03", "daily"); await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(400)
        await pg.locator("table.list tbody tr, .list .row").first.click(); await pg.wait_for_timeout(700); await pg.locator("#modal .btn", has_text="Presentation").click(); await pg.wait_for_timeout(800)
        check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), "phone: presentation window fits")
        await pg.screenshot(path="/tmp/v60-phone.png")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
