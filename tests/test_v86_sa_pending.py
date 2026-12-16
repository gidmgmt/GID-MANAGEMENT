"""v86 (bug, Jack on site): photos added to a site assessment item are kept in the phone's IndexedDB ("gid-sa-photos")
until their upload is saved. A reload in the middle of uploads must never lose or duplicate photos.
Empty (null) photo places from an old device draft are never shown or saved.
Local mode: window.GID_TEST_PEND = true turns the IndexedDB keeping on; GID_TEST_SLOW_UPLOAD = ms per photo."""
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

COLOURS = [(200, 30, 30), (30, 160, 60), (30, 60, 200), (220, 180, 20), (140, 40, 160), (20, 170, 170), (240, 120, 30), (90, 90, 90)]
def jpgs(n, tag):
    out = []
    for i in range(n):
        f = os.path.join(OUT, f"{tag}{i:02d}.jpg"); Image.new("RGB", (64 + i, 48 + i), COLOURS[i % len(COLOURS)]).save(f, "JPEG"); out.append(f)
    return out

GAL = '.sa-pcard[data-it="GF-02"] input[type=file][multiple][data-cam]'
THUMB = '.sa-pcard[data-it="GF-02"] .sa-ph'
IDB_COUNT = """() => new Promise((res) => { const r = indexedDB.open('gid-sa-photos', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'k' });
  r.onsuccess = () => { try { const t = r.result.transaction('p', 'readonly').objectStore('p').count(); t.onsuccess = () => { res(t.result); r.result.close(); }; t.onerror = () => res(-1); } catch (e) { res(-2); } };
  r.onerror = () => res(-3); })"""

async def rec_of(pg, name):
    rows = await pg.evaluate(f"{DB}.site_assessments") or []
    rows = [r for r in rows if r.get("project_name") == name and not r.get("removed_at")]
    return rows[-1] if rows else None

def photos_of(r, ref="GF-02"):
    return ((r or {}).get("items") or {}).get(ref, {}).get("photos") or []

async def wait_saved(pg, timeout_s=40):
    t = ""
    for _ in range(timeout_s * 10):
        try: t = (await pg.locator("#sa-state").inner_text()).strip()
        except Exception: t = ""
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

async def reopen(pg, name, reload=True):
    if reload:
        await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(400)
    await pg.locator(".main .tabs .tab", has_text="Site assessments").click(); await pg.wait_for_timeout(300)
    await pg.locator(".sa-card", has_text=name).first.click(); await pg.wait_for_timeout(400)
    await pg.locator("#modal .btn", has_text="Continue filling in").click(); await pg.wait_for_timeout(700)
    if await pg.locator('.sa-stp[data-go="5"]').count():
        await pg.locator('.sa-stp[data-go="5"]').click(); await pg.wait_for_timeout(500)

async def close_editor(pg):
    await pg.locator("#modal .x").first.click()
    for _ in range(400):
        await pg.wait_for_timeout(100)
        if not await pg.locator("#saform").count(): return True
    return False

async def thumbs(pg):
    srcs = await pg.eval_on_selector_all(f"{THUMB} img", "e => e.map(x => x.getAttribute('src') || '')")
    return srcs

async def test_a(b, errs, phone, label):
    ctx = await new_context(b, phone=phone)
    await ctx.add_init_script("window.GID_TEST_PEND = true; window.GID_TEST_SLOW_UPLOAD = 2500;")
    pg = await ctx.new_page(); toasts = []
    pg.on("pageerror", lambda e: errs.append(f"{label}: " + str(e)[:300]))
    await login(pg, "s01", "svr")
    name = "Pending test " + label
    await open_new(pg, name)
    await pg.set_input_files(GAL, jpgs(8, "a" + label[:1])); await pg.wait_for_timeout(3000)
    n0 = await pg.locator(THUMB).count()
    check(n0 == 8, f"{label}: 8 photos shown before reload (got {n0})")
    idb0 = await pg.evaluate(IDB_COUNT)
    check(idb0 >= 1, f"{label}: photos waiting are kept in IndexedDB before reload ({idb0})")
    await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(400)
    await reopen(pg, name, reload=False)
    src = await thumbs(pg)
    check(len(src) == 8, f"{label}: after reload GF-02 shows 8 photos (got {len(src)})")
    check(len(set(src)) == len(src), f"{label}: no duplicate photos after reload")
    await pg.screenshot(path=os.path.join(OUT, f"{label}-after-reload.png"))
    st = await wait_saved(pg, 40)
    check(st.startswith("Saved"), f"{label}: autosave finishes after reload ({st})")
    await pg.wait_for_timeout(800)
    ph = photos_of(await rec_of(pg, name))
    check(len(ph) == 8 and all(isinstance(p, str) and p for p in ph), f"{label}: saved row has 8 photos, none empty (got {len(ph)}, nulls {sum(1 for p in ph if not p)})")
    check(len(set(ph)) == len(ph), f"{label}: saved photos have no duplicates")
    check(await close_editor(pg), f"{label}: window closes")
    await pg.wait_for_timeout(1000)
    idb = await pg.evaluate(IDB_COUNT)
    check(idb == 0, f"{label}: IndexedDB 'gid-sa-photos' emptied after save (count {idb})")
    await reopen(pg, name)
    src2 = await thumbs(pg)
    check(len(src2) == 8 and len(set(src2)) == 8, f"{label}: reopen again still 8 photos (got {len(src2)}, unique {len(set(src2))})")
    await pg.wait_for_timeout(1500)
    ph2 = photos_of(await rec_of(pg, name))
    check(len(ph2) == 8, f"{label}: saved row still 8 after second reopen (got {len(ph2)})")
    await ctx.close()

async def test_b(b, errs, phone, label):
    ctx = await new_context(b, phone=phone)
    await ctx.add_init_script("window.GID_TEST_PEND = true;")
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{label}: " + str(e)[:300]))
    await login(pg, "s01", "svr")
    name = "Null draft " + label
    await open_new(pg, name)
    await pg.set_input_files(GAL, jpgs(2, "b" + label[:1])); await pg.wait_for_timeout(500)
    st = await wait_saved(pg, 40)
    check(st.startswith("Saved"), f"{label}: autosave finishes ({st})")
    check(await close_editor(pg), f"{label}: window closes")
    await pg.wait_for_timeout(500)
    r = await rec_of(pg, name); ph = photos_of(r)
    check(len(ph) == 2, f"{label}: row has 2 photos (got {len(ph)})")
    f = {k: r.get(k, "") for k in ("project_name", "project_type", "house_no", "house_type", "survey_date", "weather", "site_visit_id")}
    f["surveyed_by"] = "Test"
    draft = {"at": "2026-01-01T01:00:00.000Z", "v": {"f": f, "items": {"GF-02": {"photos": [None, None, ph[0]]}}}}
    await pg.evaluate("([k, v]) => localStorage.setItem(k, v)", [f"gid-fd-local-s01-sa-{r['id']}", json.dumps(draft)])
    await reopen(pg, name)
    await pg.wait_for_timeout(500)
    n = await pg.locator(THUMB).count()
    widths = await pg.eval_on_selector_all(".sa-ph img", "e => e.map(x => x.complete ? x.naturalWidth : -1)")
    srcs = await pg.eval_on_selector_all(".sa-ph img", "e => e.map(x => x.getAttribute('src') || '')")
    check(n == 2, f"{label}: GF-02 shows 2 photos with a draft holding empty places (got {n})")
    check(all(w > 0 for w in widths), f"{label}: no broken images (naturalWidth {widths})")
    check(not any(s in ("", "null", "undefined") for s in srcs), f"{label}: no empty/null image source")
    await pg.screenshot(path=os.path.join(OUT, f"{label}-nulldraft.png"))
    await pg.wait_for_timeout(1500)
    ph2 = photos_of(await rec_of(pg, name))
    check(len(ph2) == 2 and all(isinstance(p, str) and p for p in ph2), f"{label}: saved row 2 photos, no null (got {ph2 and [type(p).__name__ for p in ph2]})")
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        await test_a(b, errs, False, "A-desktop")
        await test_a(b, errs, True, "A-phone")
        await test_b(b, errs, False, "B-desktop")
        await test_b(b, errs, True, "B-phone")
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed. Screenshots: {OUT}")
    for f in fails: print("  FAIL:", f)
    sys.exit(1 if fails else 0)

asyncio.run(main())
