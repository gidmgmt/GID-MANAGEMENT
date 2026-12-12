"""v76: PDFs are real documents (text you can select and search, embedded fonts, Khmer shaped), not page pictures;
the site visit PDF asks who it is for, and the client PDF shows only what was ticked."""
import asyncio, sys, os, subprocess
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)

def pdf_text(path):
    return subprocess.run(["pdftotext", "-layout", path, "-"], capture_output=True, text=True).stdout

def pdf_info(path):
    raw = open(path, "rb").read()
    fonts = subprocess.run(["pdffonts", path], capture_output=True, text=True).stdout
    pages = int([l for l in subprocess.run(["pdfinfo", path], capture_output=True, text=True).stdout.splitlines() if l.startswith("Pages:")][0].split()[1])
    return raw, fonts, pages

async def get_pdf(pg, click, path, timeout=90000):
    async with pg.expect_download(timeout=timeout) as dl:
        await click()
    d = await dl.value; await d.save_as(path); return d.suggested_filename

async def main():
    warns = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await new_context(b, viewport={"width": 1280, "height": 900}, accept_downloads=True)
        await ctx.add_init_script("window.GID_NO_TILES = 1;")
        pg = await ctx.new_page()
        pg.on("console", lambda m: warns.append(m.text) if ("GID real PDF failed" in m.text or "GID PDF text skipped" in m.text or "GID PDF picture skipped" in m.text) else None)
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        # ---- site visit: the PDF asks who it is for
        await login(pg, "s03", "svr"); await pg.wait_for_timeout(500)
        await pg.locator("table.list tbody tr", has_text="SVR-2026-0001").first.click(); await pg.wait_for_timeout(600)
        await pg.locator("#modal .btn", has_text="PDF English").click(); await pg.wait_for_timeout(500)
        check(await pg.locator("#modal #pw-int").count() == 1 and await pg.locator("#modal #pw-cl").count() == 1, "PDF asks: for the team or for the client")
        name = await get_pdf(pg, lambda: pg.click("#pw-int"), "/tmp/v76t-int.pdf")
        raw, fonts, n = pdf_info("/tmp/v76t-int.pdf"); t = pdf_text("/tmp/v76t-int.pdf")
        check(name == "SVR-2026-0001-EN.pdf", f"internal file name {name}")
        check(any("PlusJakartaSans" in l and " yes " in l for l in fonts.splitlines()), "internal PDF has embedded fonts (real text)")
        check("Site Visit & Survey Report" in t and "Referral from past client" in t and "$135,000" in t and "Hair-line crack L2 slab" in t, "internal PDF text can be read and searched")
        check(os.path.getsize("/tmp/v76t-int.pdf") < 1500000, f"internal PDF is light ({os.path.getsize('/tmp/v76t-int.pdf') // 1024} KB)")
        imgs = subprocess.run(["pdfimages", "-list", "/tmp/v76t-int.pdf"], capture_output=True, text=True).stdout
        big_page_pics = [l for l in imgs.splitlines()[2:] if l.split() and int(l.split()[3]) >= 1500 and int(l.split()[4]) >= 2000]
        check(not big_page_pics, "no full-page pictures inside")
        check(len([l for l in imgs.splitlines()[2:] if l.strip() and " image " in l]) >= 6, "photos are in as pictures")
        # client: chooser then PDF
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        if not await pg.locator("#modal .btn", has_text="PDF English").count():
            await pg.locator("table.list tbody tr", has_text="SVR-2026-0001").first.click(); await pg.wait_for_timeout(600)
        await pg.locator("#modal .btn", has_text="PDF English").click(); await pg.wait_for_timeout(400)
        await pg.click("#pw-cl"); await pg.wait_for_timeout(800)
        check(await pg.locator("#modal .svp-f").count() == 21 and await pg.locator("#modal #pr-make").count() == 1, "client chooser with Make PDF")
        out = await pg.evaluate("[...document.querySelectorAll('#modal .svp-outline li')].map(x => x.textContent)")
        check(out[0] == "Visit details" and any("Site photos" in x for x in out), f"outline of the PDF {out}")
        await pg.locator("#modal .svp-f[value=meas]").uncheck(); await pg.wait_for_timeout(200)
        out2 = await pg.evaluate("[...document.querySelectorAll('#modal .svp-outline li')].map(x => x.textContent)")
        check(len(out2) == len(out) - 1 and not any("measure" in x.lower() for x in out2), "unticking a section takes it out of the outline")
        await pg.locator("#modal [data-pnone]").click(); await pg.locator("#modal .svp-p[data-p='0']").click(); await pg.locator("#modal .svp-p[data-p='3']").click(); await pg.wait_for_timeout(200)
        name = await get_pdf(pg, lambda: pg.click("#pr-make"), "/tmp/v76t-cl.pdf")
        t = pdf_text("/tmp/v76t-cl.pdf"); raw, fonts, n = pdf_info("/tmp/v76t-cl.pdf")
        check(name == "SVR-2026-0001-client-EN.pdf", f"client file name {name}")
        check("Site Visit Summary" in t and "Prepared for Mr. Lim Chhay" in t, "client PDF title and wording")
        bad = [w for w in ["Referral from past client", "$135,000", "120,000", "Slab crack may need", "012 888 456", "Hang Sokpanha\n", "Approved by", "Ask EDC about", "LEAD", "Rough measurements", "4.2 m x 18 m"] if w in t]
        check(not bad, f"nothing unticked or internal in the client PDF {bad}")
        check("1 · Front of the shophouse" in t and "2 · Rear yard" in t and "Ground floor, existing" not in t, "client PDF has only the 2 chosen photos, numbered again")
        check("Not existing" in t, "None shows as Not existing")
        saved = await pg.evaluate("JSON.parse(localStorage.getItem('gid-demo-v6')).site_visits.find(v => v.id === 'v1').deck.pdf")
        check(saved and saved["photos"] == [0, 3] and "meas" not in saved["sel"], f"client PDF choice remembered separately {saved}")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # Khmer internal
        await login(pg, "s03", "svr"); await pg.wait_for_timeout(500)
        await pg.locator("table.list tbody tr", has_text="SVR-2026-0001").first.click(); await pg.wait_for_timeout(600)
        await pg.locator("#modal .btn", has_text="PDF ខ្មែរ").click(); await pg.wait_for_timeout(400)
        await get_pdf(pg, lambda: pg.click("#pw-int"), "/tmp/v76t-km.pdf")
        raw, fonts, n = pdf_info("/tmp/v76t-km.pdf"); t = pdf_text("/tmp/v76t-km.pdf")
        check("NotoSansKhmer" in fonts, "Khmer PDF embeds Noto Sans Khmer")
        check("ទំនាក់ទំនង" in t.replace("​", "") or "ទំនាក់" in t, "Khmer words with marks are written (ទំនាក់ទំនង)")
        # site daily report PDF
        await login(pg, "s01", "daily"); await pg.wait_for_timeout(500)
        await pg.locator("table.list tbody tr").filter(has_text="DEMO-101").filter(has_text="End of day").first.click(); await pg.wait_for_timeout(500)
        await get_pdf(pg, lambda: pg.locator("#modal .btn", has_text="PDF English").first.click(), "/tmp/v76t-daily.pdf")
        raw, fonts, n = pdf_info("/tmp/v76t-daily.pdf"); t = pdf_text("/tmp/v76t-daily.pdf")
        check("PlusJakartaSans" in fonts and len(t.strip()) > 200, "site daily report PDF is real text")
        # the old picture maker still works when asked (fallback)
        await login(pg, "s01", "daily"); await pg.wait_for_timeout(500); await pg.evaluate("window.GID_RASTER_PDF = 1")
        await pg.locator("table.list tbody tr").filter(has_text="DEMO-101").filter(has_text="End of day").first.click(); await pg.wait_for_timeout(500)
        await get_pdf(pg, lambda: pg.locator("#modal .btn", has_text="PDF English").first.click(), "/tmp/v76t-raster.pdf")
        raw2, fonts2, n2 = pdf_info("/tmp/v76t-raster.pdf")
        check(n2 == n, f"picture fallback has the same pages ({n2} vs {n})")
        check(not warns, f"no fallbacks or skipped text {warns[:3]}")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
