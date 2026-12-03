"""v30: site report PDF on iPhone.
iPhone Safari re-uses a photo it already showed (loaded without CORS) and then blocks the PDF. The app now fetches
every outside photo again as a local copy before drawing, draws a little lighter on iPhone, and offers the share
sheet instead of an automatic download. Chromium with an iPhone user agent checks the app's side of this:
  - the outside photo is fetched again (not cached) and drawn from a local blob: copy,
  - no automatic download on iPhone; the window offers "Save or share PDF" / "Open PDF",
  - a computer still downloads the PDF straight away.
Run from the repo root:  GID_TEST_LIBS=... python3 tests/test_v30_ios_pdf.py
"""
import asyncio, os, sys, base64
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
PHOTO = "https://photos.example.com/storage/site-1.jpg"
# a tiny valid JPEG (1x1 grey)
JPG = base64.b64decode("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=")

HOOK = r"""(() => { window.__bg = []; let real;
  Object.defineProperty(window, 'html2canvas', { configurable: true, get: () => real && ((el, o) => { el.querySelectorAll('.rp-img').forEach((x) => window.__bg.push(x.style.backgroundImage)); window.__scale = o.scale; return real(el, o); }), set: (v) => { real = v; } });
})();"""
ADD_PHOTO = """(u) => { const k = 'gid-demo-v6', d = JSON.parse(localStorage.getItem(k)); const r = d.daily_reports.find((x) => x.id === 'd2'); r.photos = [u]; localStorage.setItem(k, JSON.stringify(d)); }"""

async def run(b, iphone):
    kw = dict(user_agent=IPHONE_UA) if iphone else {}
    ctx = await new_context(b, phone=iphone, **kw); pg = await ctx.new_page(); errs, fetched = [], []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    async def photo(r):
        fetched.append(r.request.resource_type)
        await r.fulfill(body=JPG, content_type="image/jpeg", headers={"Access-Control-Allow-Origin": "*"})
    await ctx.route("https://photos.example.com/**", photo)
    await ctx.add_init_script(HOOK)
    await login(pg, "s01", "daily"); await pg.evaluate(ADD_PHOTO, PHOTO); await pg.reload(); await pg.wait_for_timeout(800)
    await pg.locator("table.list tbody tr, .cards .card, .list-cards > *").filter(has_text="DEMO-101").filter(has_text="End of day").first.click()
    await pg.wait_for_timeout(500)
    downloads = []; pg.on("download", lambda d: downloads.append(d))
    await pg.locator("#modal .btn", has_text="PDF English").first.click()
    out = []
    try:
        await pg.wait_for_function("document.querySelector('#modal') && /ready|saved|preview/i.test(document.querySelector('#modal').innerText + (document.querySelector('#modal iframe.pdf') ? ' preview' : ''))", timeout=25000)
    except Exception as e:
        out.append("no finished PDF window: " + str(e)[:100])
    await pg.wait_for_timeout(800)
    bg = await pg.evaluate("window.__bg || []"); scale = await pg.evaluate("window.__scale")
    txt = await pg.locator("#modal").inner_text() if await pg.locator("#modal").count() else ""
    if not bg: out.append("no photo page drawn")
    elif not all("blob:" in x for x in bg): out.append("photo drawn from the outside address, not a local copy: " + bg[0][:80])
    if "fetch" not in fetched: out.append("photo was not fetched again for the PDF (" + ", ".join(fetched) + ")")
    if iphone:
        if downloads: out.append("iPhone: automatic download happened")
        if "Your PDF is ready" not in txt: out.append("iPhone: ready window missing: " + txt[:80])
        if "Open PDF" not in txt: out.append("iPhone: Open PDF button missing")
        if scale != 1.6: out.append("iPhone: drawing scale %s, expected 1.6" % scale)
    else:
        if not downloads: out.append("computer: PDF was not downloaded")
        if scale != 2: out.append("computer: drawing scale %s, expected 2" % scale)
    out += ["page error: " + e for e in errs]
    await ctx.close(); return out

async def main():
    fails = 0
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name, iphone in (("iPhone", True), ("computer", False)):
            iss = await run(b, iphone)
            print(("PASS" if not iss else "FAIL"), "site report PDF with online photo ·", name, *(["\n    - " + i for i in iss] if iss else []))
            fails += bool(iss)
        await b.close()
    print("\n%d failing" % fails); sys.exit(1 if fails else 0)

asyncio.run(main())
