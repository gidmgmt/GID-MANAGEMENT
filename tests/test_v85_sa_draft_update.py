"""v85 (bug, Jack on site):
1) An older device draft of an existing site assessment must never drop photos saved in the database
   (saEditor merges: database photos kept + draft photos).
2) When version.json differs from the app's version while a window is open, banner #gid-upd "New version ready"
   with "Update now" shows; Update now closes the window (then the app reloads with ?v=new)."""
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

COLOURS = [(200, 30, 30), (30, 160, 60), (30, 60, 200), (220, 180, 20), (140, 40, 160)]
def jpgs(n):
    out = []
    for i in range(n):
        f = os.path.join(OUT, f"d{i:02d}.jpg"); Image.new("RGB", (64 + i, 48 + i), COLOURS[i % 5]).save(f, "JPEG"); out.append(f)
    return out

GAL = '.sa-pcard[data-it="GF-02"] input[type=file][multiple][data-cam]'
THUMB = '.sa-pcard[data-it="GF-02"] .sa-ph'

async def rec_of(pg, name):
    rows = await pg.evaluate(f"{DB}.site_assessments") or []
    rows = [r for r in rows if r.get("project_name") == name and not r.get("removed_at")]
    return rows[-1] if rows else None

def nphotos(r, ref="GF-02"):
    return len(((r or {}).get("items") or {}).get(ref, {}).get("photos") or [])

async def wait_saved(pg, timeout_s=40):
    t = ""
    for _ in range(timeout_s * 10):
        t = (await pg.locator("#sa-state").inner_text()).strip()
        if t.startswith("Saved"): return t
        await pg.wait_for_timeout(100)
    return t

async def open_new(pg, name):
    await pg.locator(".main .tabs .tab", has_text="Site assessments").click(); await pg.wait_for_timeout(300)
    await pg.locator(".main .btn", has_text="New assessment").click(); await pg.wait_for_timeout(400)
    await pg.fill('#saform input[data-k="project_name"]', name); await pg.select_option('#saform select[data-k="project_type"]', "House")
    await pg.fill('#saform input[data-k="house_no"]', "H1")
    await pg.locator("#sa-next").click(); await pg.wait_for_timeout(700)
    await pg.locator('.sa-stp[data-go="4"]').click(); await pg.wait_for_timeout(250)
    await pg.locator(".sa-ih", has_text="GF-02").first.click(); await pg.wait_for_timeout(250)
    await pg.locator('.sa-it.open .sa-seg button[data-f="st"][data-v="Partial"]').click(); await pg.wait_for_timeout(250)
    await pg.locator('.sa-stp[data-go="5"]').click(); await pg.wait_for_timeout(300)

async def close_editor(pg):
    await pg.locator("#modal .x").first.click()
    for _ in range(300):
        await pg.wait_for_timeout(100)
        if not await pg.locator("#saform").count(): return True
    return False

async def draft_test(b, errs, phone, label):
    ctx = await new_context(b, phone=phone); pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{label}: " + str(e)[:300]))
    await login(pg, "s01", "svr")
    name = "Draft test " + label
    await open_new(pg, name)
    await pg.set_input_files(GAL, jpgs(5)); await pg.wait_for_timeout(500)
    st = await wait_saved(pg, 60)
    check(st.startswith("Saved"), f"{label}: autosave finishes ({st})")
    check(await close_editor(pg), f"{label}: window closes")
    await pg.wait_for_timeout(500)
    r = await rec_of(pg, name)
    check(nphotos(r) == 5, f"{label}: row has 5 photos before the draft (got {nphotos(r)})")
    photos = r["items"]["GF-02"]["photos"]
    # older device draft: only the first 2 photos
    items = json.loads(json.dumps(r.get("items") or {})); items["GF-02"]["photos"] = photos[:2]
    f = {k: r.get(k, "") for k in ("project_name", "project_type", "house_no", "house_type", "survey_date", "weather", "site_visit_id")}
    f["surveyed_by"] = "Test"
    draft = {"at": "2026-01-01T01:00:00.000Z", "v": {"f": f, "items": items, "extra": r.get("extra") or [], "levels": r.get("levels"), "scopes": r.get("scopes"), "loc": None}}
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [f"gid-fd-local-s01-sa-{r['id']}", json.dumps(draft)])
    await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(400)
    await pg.locator(".main .tabs .tab", has_text="Site assessments").click(); await pg.wait_for_timeout(300)
    await pg.locator(".sa-card", has_text=name).first.click(); await pg.wait_for_timeout(400)
    await pg.locator("#modal .btn", has_text="Continue filling in").click(); await pg.wait_for_timeout(600)
    check(await pg.locator("#saform").count() == 1, f"{label}: editor reopens")
    if await pg.locator('.sa-stp[data-go="5"]').count():
        await pg.locator('.sa-stp[data-go="5"]').click(); await pg.wait_for_timeout(300)
    n = await pg.locator(THUMB).count()
    check(n == 5, f"{label}: GF-02 shows 5 photos with an older 2-photo draft (got {n})")
    srcs = await pg.eval_on_selector_all(f"{THUMB} img", "e => e.map(x => x.src)")
    check(len(set(srcs)) == len(srcs), f"{label}: no duplicate photos after merge")
    await pg.screenshot(path=os.path.join(OUT, f"{label}-draft.png"))
    await pg.wait_for_timeout(1500)
    r2 = await rec_of(pg, name)
    check(nphotos(r2) == 5, f"{label}: saved row still has 5 photos after reopening (got {nphotos(r2)})")
    check(set((r2 or {}).get("items", {}).get("GF-02", {}).get("photos") or []) == set(photos), f"{label}: same 5 photos kept")
    await ctx.close()

async def update_test(b, errs, phone, label, km=False):
    ctx = await new_context(b, phone=phone); pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{label}: " + str(e)[:300]))
    await login(pg, "s01", "svr")
    if km:
        await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(400)
    ver = await pg.evaluate("window.GID_VERSION")
    # same version: no banner
    await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(600)
    check(await pg.locator("#gid-upd").count() == 0, f"{label}: no banner when version.json = app version ({ver})")
    # open an assessment editor
    await pg.locator(".main .tabs .tab").nth(1).click(); await pg.wait_for_timeout(300)
    await pg.evaluate("[...document.querySelectorAll('.main .btn')].find(b => b.textContent.includes('＋') || b.textContent.includes('+')).click()")
    await pg.wait_for_timeout(400)
    await pg.fill('#saform input[data-k="project_name"]', "Update test " + label)
    await pg.route("**/version.json*", lambda r: r.fulfill(body='{"v":"999"}', content_type="application/json"))
    await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    try:
        await pg.wait_for_selector("#gid-upd", state="visible", timeout=5000); vis = True
    except Exception:
        vis = False
    check(vis, f"{label}: banner #gid-upd shows while the editor is open")
    check(await pg.locator("#saform").count() == 1, f"{label}: editor stays open (no reload while a window is open)")
    if vis:
        await pg.screenshot(path=os.path.join(OUT, f"{label}-banner.png"))
        box = await pg.locator("#gid-upd").bounding_box(); vw = pg.viewport_size["width"]
        check(box and box["x"] >= 0 and box["x"] + box["width"] <= vw + 1, f"{label}: banner fits the screen ({box})")
        btn = pg.locator("#gid-upd button")
        fit = await pg.evaluate("(() => { const b = document.querySelector('#gid-upd button'); return [b.scrollWidth, b.clientWidth]; })()")
        check(fit[0] <= fit[1] + 1, f"{label}: Update now text fits inside its button (text {fit[0]}px, button {fit[1]}px)")
        if phone:
            check(box["width"] >= vw - 40, f"{label}: banner uses the phone width (width {box['width']:.0f} of {vw})")
        check(await btn.count() == 1 and await btn.is_visible(), f"{label}: Update now button visible")
        # keep the page alive to observe the reload target
        urls = []
        pg.on("framenavigated", lambda fr: urls.append(fr.url) if fr == pg.main_frame else None)
        await btn.click()
        closed = False
        for _ in range(100):
            await pg.wait_for_timeout(100)
            try:
                if not await pg.locator("#saform").count(): closed = True; break
            except Exception:
                closed = True; break
        check(closed, f"{label}: Update now closes the window")
        await pg.wait_for_timeout(2500)
        check(any("v=999" in x for x in urls) or "v=999" in pg.url, f"{label}: app reloads with ?v=999 ({urls[-1:] or pg.url})")
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        await draft_test(b, errs, False, "desktop")
        await draft_test(b, errs, True, "phone")
        await update_test(b, errs, False, "upd-desktop")
        await update_test(b, errs, True, "upd-phone")
        await update_test(b, errs, True, "upd-km-dark", km=True)
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed. Screenshots: {OUT}")
    for f in fails: print("  FAIL:", f)
    sys.exit(1 if fails else 0)

asyncio.run(main())
