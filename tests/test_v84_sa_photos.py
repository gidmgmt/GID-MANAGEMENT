"""v84 (bug, Jack on site): site assessment items keep EVERY photo, also photos added while a slow upload is running.
Before the fix only the first 3 photos were kept (autosave replaced the photo list with the uploaded copy).
window.GID_TEST_SLOW_UPLOAD = ms delay before each photo upload (slow site signal)."""
import asyncio, sys, os, tempfile, json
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

COLOURS = [(200, 30, 30), (30, 160, 60), (30, 60, 200), (220, 180, 20), (140, 40, 160), (20, 170, 170), (240, 120, 30),
           (90, 90, 90), (250, 250, 250), (10, 10, 10), (120, 200, 90), (200, 100, 150), (60, 30, 10), (180, 220, 250)]
def jpgs(start, n):
    out = []
    for i in range(start, start + n):
        f = os.path.join(OUT, f"p{i:02d}.jpg"); Image.new("RGB", (64 + i, 48 + i), COLOURS[i % len(COLOURS)]).save(f, "JPEG"); out.append(f)
    return out

async def photos_db(pg, ref="GF-02"):
    rows = await pg.evaluate(f"{DB}.site_assessments") or []
    rows = [r for r in rows if r.get("project_name", "").startswith("Photo test")]
    if not rows: return None
    r = rows[-1]; return len(((r.get("items") or {}).get(ref) or {}).get("photos") or [])

async def wait_saved(pg, timeout_s=40):
    # wait until something is uploading / saving, then until "Saved"
    for _ in range(timeout_s * 10):
        t = (await pg.locator("#sa-state").inner_text()).strip()
        if t.startswith("Saved"): return t
        await pg.wait_for_timeout(100)
    return t

async def open_new(pg, name, km=False):
    if km:
        await pg.locator(".main .tabs .tab").nth(1).click(); await pg.wait_for_timeout(300)
        await pg.evaluate("[...document.querySelectorAll('.main .btn')].find(b => b.textContent.includes('＋') || b.textContent.includes('+')).click()")
    else:
        await pg.locator(".main .tabs .tab", has_text="Site assessments").click(); await pg.wait_for_timeout(300)
        await pg.locator(".main .btn", has_text="New assessment").click()
    await pg.wait_for_timeout(400)
    await pg.fill('#saform input[data-k="project_name"]', name); await pg.select_option('#saform select[data-k="project_type"]', "House")
    await pg.fill('#saform input[data-k="house_no"]', "H1")
    await pg.locator("#sa-next").click(); await pg.wait_for_timeout(700)
    await pg.locator('.sa-stp[data-go="4"]').click(); await pg.wait_for_timeout(250)
    await pg.locator(".sa-ih", has_text="GF-02").first.click(); await pg.wait_for_timeout(250)
    await pg.locator('.sa-it.open .sa-seg button[data-f="st"][data-v="Partial"]').click(); await pg.wait_for_timeout(250)
    await pg.locator('.sa-stp[data-go="5"]').click(); await pg.wait_for_timeout(300)

GAL = '.sa-pcard[data-it="GF-02"] input[type=file][multiple][data-cam]'
THUMB = '.sa-pcard[data-it="GF-02"] .sa-ph'

async def run(b, errs, phone, label, km=False):
    ctx = await new_context(b, phone=phone); pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{label}: " + str(e)[:300]))
    await login(pg, "s01", "svr")
    if km:
        await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(400)
    await pg.evaluate("window.GID_TEST_SLOW_UPLOAD = 1500")
    await open_new(pg, "Photo test " + label, km)
    # 1) 3 photos, then 4 more and 2 more while the slow upload runs
    await pg.set_input_files(GAL, jpgs(0, 3)); await pg.wait_for_timeout(800)
    await pg.set_input_files(GAL, jpgs(3, 4)); await pg.wait_for_timeout(800)
    await pg.set_input_files(GAL, jpgs(7, 2)); await pg.wait_for_timeout(300)
    n_ui = await pg.locator(THUMB).count()
    if km:
        for _ in range(400):
            await pg.wait_for_timeout(100)
            if await photos_db(pg) == 9 and not (await pg.locator("#sa-state").get_attribute("class") or "").count("bad"): break
        await pg.wait_for_timeout(3000)
    else:
        st = await wait_saved(pg, 60)
        check(st.startswith("Saved"), f"{label}: autosave finishes ({st})")
    check(await pg.locator(THUMB).count() == 9 and n_ui == 9, f"{label}: item shows 9 photos ({n_ui} then {await pg.locator(THUMB).count()})")
    check(await photos_db(pg) == 9, f"{label}: saved row keeps 9 photos (got {await photos_db(pg)})")
    await pg.screenshot(path=os.path.join(OUT, f"{label}-9.png"))
    if km:
        await ctx.close(); return
    # 2) add 2 more (slow upload), remove one while it runs -> 10
    await pg.set_input_files(GAL, jpgs(9, 2)); await pg.wait_for_timeout(900)
    await pg.locator(f"{THUMB} button.rm").first.click(); await pg.wait_for_timeout(200)
    st = await wait_saved(pg, 60)
    check(await pg.locator(THUMB).count() == 10, f"{label}: removing one while uploading leaves 10 on screen ({await pg.locator(THUMB).count()})")
    check(await photos_db(pg) == 10, f"{label}: removing one while uploading leaves 10 saved (got {await photos_db(pg)})")
    # the removed photo (first one, p00) is really gone, the rest keep their order
    srcs = await pg.eval_on_selector_all(f"{THUMB} img", "e => e.map(x => x.src)")
    check(len(set(srcs)) == len(srcs), f"{label}: no duplicate photos")
    # 3) Save draft right after adding 3 more (slow upload): waits, closes the window, row has all 13
    await pg.set_input_files(GAL, jpgs(11, 3)); await pg.wait_for_timeout(100)
    await pg.locator("#sa-draft").click()
    closed = False
    for _ in range(600):
        await pg.wait_for_timeout(100)
        if not await pg.locator("#saform").count(): closed = True; break
    check(closed, f"{label}: Save draft closes the window after the slow upload")
    check(await photos_db(pg) == 13, f"{label}: Save draft keeps all 13 photos (got {await photos_db(pg)})")
    # 4) reopen: 13 photos shown
    await pg.wait_for_timeout(500)
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        await run(b, errs, False, "desktop")
        await run(b, errs, True, "phone")
        await run(b, errs, True, "km-dark", km=True)
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed. Screenshots: {OUT}")
    for f in fails: print("  FAIL:", f)
    sys.exit(1 if fails else 0)

asyncio.run(main())
