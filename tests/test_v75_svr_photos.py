"""v75: site visit presentations take any number of photos (6 to a slide, shared out evenly), no 6-photo limit; All / None for photos; internal deck shows every photo."""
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
        await login(pg, "s03", "svr"); await pg.wait_for_timeout(500)
        # a site visit with 19 photos, each with its own caption
        await pg.evaluate("""() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')), v = d.site_visits.find(x => x.id === 'v1'), p0 = v.photos[0];
          v.photos = Array.from({ length: 19 }, () => p0); v.captions = Array.from({ length: 19 }, (_, i) => 'Cap-' + (i + 1)); v.deck = null;
          localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }""")
        await pg.reload(); await pg.wait_for_timeout(800)
        await open_svr(pg)
        # ---- client
        await pg.locator("#modal .btn", has_text="Presentation for client").click(); await pg.wait_for_timeout(900)
        check(await pg.locator("#modal .svp-p").count() == 19, "19 photos to choose from")
        cnt = lambda: pg.locator("#modal .svp-cnt").inner_text()
        check(await cnt() == "6 of 19 selected", f"starts with the first 6 ({await cnt()})")
        await pg.locator("#modal [data-pnone]").click(); await pg.wait_for_timeout(200)
        check(await cnt() == "0 of 19 selected", "None clears the photos")
        for i in range(7): await pg.locator(f"#modal .svp-p[data-p='{i}']").click(); await pg.wait_for_timeout(120)
        check(await cnt() == "7 of 19 selected", f"a 7th photo can be ticked ({await cnt()})")
        check(await pg.locator("#toast, .toast", has_text="Up to 6").count() == 0, "no 'Up to 6 photos' message")
        await pg.locator("#modal [data-pall]").click(); await pg.wait_for_timeout(300)
        check(await cnt() == "19 of 19 selected", "All ticks every photo")
        nav = await pg.locator("#modal .svp-nav b").inner_text()
        check(nav == "10 slides", f"19 photos = 4 photo slides, 10 slides in all ({nav})")
        async with pg.expect_download(timeout=60000) as dl: await pg.click("#pr-pptx")
        d = await dl.value; await d.save_as("/tmp/v75-cl.pptx"); n, txt = pptx_text("/tmp/v75-cl.pptx")
        check(n == 10, f"client PowerPoint 10 slides ({n})")
        check(all(f" · Cap-{i}</a:t>" in txt for i in range(1, 20)), "every caption is in the PowerPoint")
        check("1/4" in txt and "4/4" in txt, "photo slides are marked 1/4 … 4/4")
        pics = [x for x in zipfile.ZipFile("/tmp/v75-cl.pptx").namelist() if x.startswith("ppt/media/")]
        check(len(pics) >= 1, f"pictures are in the file ({len(pics)})")
        saved = await pg.evaluate(f"{DB}.site_visits.find(x => x.id === 'v1').deck.client")
        check(saved and len(saved["photos"]) == 19, "all 19 remembered for the report")
        await pg.locator("#modal .btn", has_text="Close").last.click(); await pg.wait_for_timeout(300)
        async with pg.expect_download(timeout=90000) as dl: await pg.click("#pr-pdf")
        d = await dl.value; await d.save_as("/tmp/v75-cl.pdf")
        check(pdf_pages("/tmp/v75-cl.pdf") == 10, f"client PDF 10 pages ({pdf_pages('/tmp/v75-cl.pdf')})")
        # 6 or fewer photos: still one slide, no page marks
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await open_svr(pg); await pg.locator("#modal .btn", has_text="Presentation for client").click(); await pg.wait_for_timeout(800)
        await pg.locator("#modal [data-pnone]").click(); await pg.wait_for_timeout(150)
        for i in range(6): await pg.locator(f"#modal .svp-p[data-p='{i}']").click(); await pg.wait_for_timeout(100)
        nav = await pg.locator("#modal .svp-nav b").inner_text()
        check(nav == "7 slides", f"6 photos still make one photo slide ({nav})")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # ---- internal: every photo, not only the first 6
        await open_svr(pg)
        await pg.locator("#modal .btn", has_text="Presentation (internal)").click(); await pg.wait_for_timeout(800)
        async with pg.expect_download(timeout=60000) as dl: await pg.click("#pr-pptx")
        d = await dl.value; await d.save_as("/tmp/v75-int.pptx"); n, txt = pptx_text("/tmp/v75-int.pptx")
        check(n == 12, f"internal PowerPoint: 9 + 3 more photo slides = 12 ({n})")
        check(all(f" · Cap-{i}</a:t>" in txt for i in range(1, 20)), "internal: every caption is in the PowerPoint")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # ---- phone
        await pg.set_viewport_size({"width": 390, "height": 844}); await open_svr(pg)
        await pg.locator("#modal .btn", has_text="Presentation for client").click(); await pg.wait_for_timeout(800)
        check(not await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"), "phone: client window fits with 19 photos")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
