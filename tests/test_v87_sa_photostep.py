"""v87 (asked by Jack): site assessment = 6 steps. Step 4 Items = information only (no photos);
step 5 Photos = one card per filled item with Camera + Gallery; step 6 Sign-off (Finish)."""
import asyncio, sys, os, re, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from harness import new_context, login
from playwright.async_api import async_playwright
from PIL import Image

OUT = tempfile.mkdtemp()
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)

def jpgs(n, tag):
    out = []
    for i in range(n):
        f = os.path.join(OUT, f"{tag}{i}.jpg"); Image.new("RGB", (80 + i, 60 + i), (40 * i % 255, 120, 200 - 30 * i)).save(f, "JPEG"); out.append(f)
    return out

async def open_new(pg, name, km=False):
    tab = pg.locator(".main .tabs .tab").nth(1) if km else pg.locator(".main .tabs .tab", has_text="Site assessments")
    await tab.click(); await pg.wait_for_timeout(300)
    if km: await pg.evaluate("[...document.querySelectorAll('.main .btn')].find(b => /[＋+]/.test(b.textContent)).click()")
    else: await pg.locator(".main .btn", has_text="New assessment").click()
    await pg.wait_for_timeout(400)
    await pg.fill('#saform input[data-k="project_name"]', name); await pg.select_option('#saform select[data-k="project_type"]', "House")
    await pg.fill('#saform input[data-k="house_no"]', "P1")
    await pg.locator("#sa-next").click(); await pg.wait_for_timeout(700)

async def fill_item(pg, ref, st="Done"):
    await pg.locator(".sa-ih", has_text=ref).first.click(); await pg.wait_for_timeout(200)
    await pg.locator(f'.sa-it.open .sa-seg button[data-f="st"][data-v="{st}"]').click(); await pg.wait_for_timeout(200)

async def no_hscroll(pg):
    return await pg.evaluate("""() => { const W = innerWidth, d = document.scrollingElement.scrollWidth <= W + 1;
      const mb = document.querySelector('#modal .modal-body') || document.querySelector('#modal .modal');
      const m = !mb || mb.scrollWidth <= mb.clientWidth + 1;
      const st = [...document.querySelectorAll('#sa-steps .sa-stp')].every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.right <= W + 1; });
      return {d, m, st}; }""")

async def run(b, errs, who, phone, label):
    ctx = await new_context(b, phone=phone); pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{label}: " + str(e)[:300]))
    await login(pg, who, "svr"); await pg.wait_for_timeout(300)
    name = "Photo step " + label
    await open_new(pg, name)
    # (d) 6 steps, fits
    n = await pg.locator("#sa-steps .sa-stp").count()
    check(n == 6, f"{label}: step bar has 6 steps ({n})")
    labels = [t.strip() for t in await pg.eval_on_selector_all("#sa-steps .sa-stp span", "e => e.map(x => x.textContent)")]
    check(len(labels) == 6 and "Photos" in labels[4], f"{label}: step 5 is Photos ({labels})")
    if phone:
        f = await no_hscroll(pg)
        check(all(f.values()), f"{label}: step bar fits 390 px, no sideways scroll ({f})")
    # (c) nothing filled -> empty message
    await pg.locator('.sa-stp[data-go="5"]').click(); await pg.wait_for_timeout(300)
    body = await pg.locator("#sa-body").inner_text()
    check("No items filled in yet" in body and await pg.locator(".sa-pcard").count() == 0, f"{label}: step 5 with nothing filled shows the empty message")
    # (a) step 4: no photo inputs in an open item
    await pg.locator('.sa-stp[data-go="4"]').click(); await pg.wait_for_timeout(250)
    await fill_item(pg, "GF-02", "Partial")
    check(await pg.locator(".sa-it.open").count() == 1 and await pg.locator(".sa-it.open input[type=file], #sa-body input[type=file]").count() == 0, f"{label}: step 4 open item has no photo inputs")
    await fill_item(pg, "GF-03", "Done")
    # (b) step 5 lists only filled items
    await pg.locator('.sa-stp[data-go="5"]').click(); await pg.wait_for_timeout(300)
    refs = await pg.eval_on_selector_all(".sa-pcard", "e => e.map(x => x.dataset.it)")
    check(sorted(refs) == ["GF-02", "GF-03"], f"{label}: step 5 lists only the 2 filled items ({refs})")
    body = await pg.locator("#sa-body").inner_text()
    check(re.search(r"2 item\(s\) · 0 photo\(s\)", body) is not None, f"{label}: counts line 2 item(s) · 0 photo(s)")
    card = '.sa-pcard[data-it="GF-02"]'
    check(await pg.locator(f'{card} input[type=file][capture][data-cam="GF-02"]').count() == 1 and await pg.locator(f'{card} input[type=file][multiple][data-cam="GF-02"]').count() == 1, f"{label}: card has Camera and Gallery")
    await pg.set_input_files(f'{card} input[type=file][multiple][data-cam="GF-02"]', jpgs(3, label[:2])); await pg.wait_for_timeout(800)
    th = await pg.locator(f"{card} .sa-ph").count()
    check(th == 3, f"{label}: 3 thumbnails on the card ({th})")
    body = await pg.locator("#sa-body").inner_text()
    check("2 item(s) · 3 photo(s)" in body, f"{label}: counts line updates to 3 photo(s)")
    saved = None
    for _ in range(100):
        await pg.wait_for_timeout(200)
        rows = [r for r in (await pg.evaluate(f"{DB}.site_assessments") or []) if r.get("project_name") == name]
        saved = len((((rows or [{}])[-1].get("items") or {}).get("GF-02") or {}).get("photos") or [])
        if saved == 3: break
    check(saved == 3, f"{label}: saved row GF-02 has 3 photos ({saved})")
    # remove one
    await pg.locator(f"{card} .sa-ph button.rm").first.click(); await pg.wait_for_timeout(300)
    check(await pg.locator(f"{card} .sa-ph").count() == 2, f"{label}: remove button takes a photo off")
    # step 6 = sign-off with Finish
    await pg.locator('.sa-stp[data-go="6"]').click(); await pg.wait_for_timeout(250)
    check((await pg.locator("#sa-next").inner_text()).strip().startswith("Finish") and await pg.locator("#sa-auto").count() == 1, f"{label}: step 6 is Sign-off with Finish")
    await pg.locator('.sa-stp[data-go="5"]').click(); await pg.wait_for_timeout(250)
    check((await pg.locator("#sa-next").inner_text()).strip().startswith("Next"), f"{label}: step 5 shows Next")
    await pg.screenshot(path=os.path.join(OUT, f"{label}-step5.png"), full_page=True)
    if phone:
        f = await no_hscroll(pg)
        check(f["d"] and f["m"], f"{label}: step 5 no sideways scroll ({f})")
    await ctx.close()

async def km_dark(b, errs):
    ctx = await new_context(b, phone=True); pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append("km: " + str(e)[:300]))
    await login(pg, "s03", "svr")
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(400)
    await open_new(pg, "KM photo step", km=True)
    await pg.locator('.sa-stp[data-go="5"]').click(); await pg.wait_for_timeout(300)
    empty = await pg.locator("#sa-body").inner_text()
    await pg.locator('.sa-stp[data-go="4"]').click(); await pg.wait_for_timeout(250)
    await fill_item(pg, "GF-02", "Partial")
    await pg.locator('.sa-stp[data-go="5"]').click(); await pg.wait_for_timeout(300)
    await pg.set_input_files('.sa-pcard[data-it="GF-02"] input[type=file][multiple]', jpgs(2, "km")); await pg.wait_for_timeout(800)
    txt = empty + "\n" + await pg.locator("#sa-body").inner_text() + "\n" + await pg.locator("#sa-steps").inner_text() + "\n" + await pg.locator(".sa-actions").inner_text()
    # checklist item names come from Jack's Excel (GID.SA_ITEMS) and are English in step 4 too: not counted here
    els = await pg.evaluate("(window.GID && GID.SA_ITEMS || []).map(x => Array.isArray(x) ? x[3] : (x.el || ''))")
    for e in sorted(els, key=len, reverse=True):
        if e: txt = txt.replace(e, " ")
    left = re.sub(r"\b[A-Z0-9]{1,3}-\d{2}(-\d{2})?\b|\bP1-[A-Z0-9-]+\b", " ", txt)
    eng = sorted(set(w for w in re.findall(r"[A-Za-z]{2,}", left) if w not in ("GF", "SA", "GID")))
    check(not eng, f"km dark: no English left on step 5 ({eng[:15]})")
    dark = await pg.evaluate("document.documentElement.dataset.theme")
    check(dark == "dark", "km dark: dark theme on")
    f = await no_hscroll(pg)
    check(f["d"] and f["m"] and f["st"], f"km dark: step 5 + step bar fit 390 px ({f})")
    await pg.screenshot(path=os.path.join(OUT, "km-dark-step5.png"), full_page=True)
    await ctx.close()

async def no_access(b, errs):
    ctx = await new_context(b, phone=False); pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append("s39: " + str(e)[:300]))
    await login(pg, "s39", "svr"); await pg.wait_for_timeout(300)
    check(await pg.locator(".main .btn", has_text="New assessment").count() == 0, "s39 Procurement: no New assessment")
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        await run(b, errs, "s03", False, "PM-desktop")
        await run(b, errs, "s10", True, "SE-phone")
        await run(b, errs, "s01", True, "MD-phone")
        await km_dark(b, errs)
        await no_access(b, errs)
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed. Screenshots: {OUT}")
    for f in fails: print("  FAIL:", f)
    sys.exit(1 if fails else 0)

asyncio.run(main())
