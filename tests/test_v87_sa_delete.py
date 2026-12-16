"""v87: Delete forever for removed site assessments (MD / System Admin only), desktop + phone + Khmer dark."""
import asyncio, sys, os, re, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from harness import new_context, login
from playwright.async_api import async_playwright
OUT = tempfile.mkdtemp()
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)

async def sa_tab(pg):
    await pg.locator(".main .tabs .tab", has_text="Site assessments").click(); await pg.wait_for_timeout(300)

async def create(pg, name, no):
    await sa_tab(pg)
    await pg.locator(".main .btn", has_text="New assessment").click(); await pg.wait_for_timeout(400)
    await pg.fill('#saform input[data-k="project_name"]', name); await pg.select_option('#saform select[data-k="project_type"]', "House")
    await pg.fill('#saform input[data-k="house_no"]', no)
    await pg.locator("#sa-next").click(); await pg.wait_for_timeout(600)
    await pg.locator("#sa-draft").click(); await pg.wait_for_timeout(900)
    return [r for r in await pg.evaluate(f"{DB}.site_assessments") if r.get("house_no") == no][-1]

async def remove(pg, no, sa_no):
    await pg.locator(".sa-card", has_text=no).click(); await pg.wait_for_timeout(300)
    await pg.locator("#sa-more").click(); await pg.wait_for_timeout(200); await pg.locator(".sa-tile", has_text="Remove").click(); await pg.wait_for_timeout(300)
    await pg.fill('#mform textarea[name="reason"]', "test remove"); await pg.fill('#mform input[name="confirm_no"]', sa_no)
    await pg.locator("#mform button[type=submit]").click(); await pg.wait_for_timeout(500)

async def removed_row(pg, sa_no):
    for _ in range(4):
        if not await pg.locator("#modal").count(): break
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        if await pg.locator("#modal .mback").count(): await pg.locator("#modal .mback").first.click(); await pg.wait_for_timeout(200)
        elif await pg.locator("#modal .btn", has_text="Close").count(): await pg.locator("#modal .btn", has_text="Close").first.click(); await pg.wait_for_timeout(200)
    await pg.evaluate("location.hash = '#svr'"); await pg.wait_for_timeout(300); await sa_tab(pg)
    if not await pg.locator(".sa-removed").count(): return None
    await pg.locator(".sa-removed summary").click(); await pg.wait_for_timeout(150)
    return pg.locator(".sa-removed .svr-draft", has_text=sa_no)

def rec(lst, i): return next((r for r in lst if r["id"] == i), None)

async def run(b, phone, errs):
    tag = "phone" if phone else "desktop"
    ctx = await new_context(b, phone=phone); pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{tag}: " + str(e)[:300]))
    # author = PM s03 (not MD / System Admin)
    await login(pg, "s03", "svr")
    a = await create(pg, "Delete test", "D1"); k = await create(pg, "Keep test", "K1")
    await remove(pg, "D1", a["sa_no"])
    check(bool(rec(await pg.evaluate(f"{DB}.site_assessments"), a["id"]).get("removed_at")), f"{tag}: assessment removed (setup)")
    row = await removed_row(pg, a["sa_no"])
    check(row is not None and await row.locator(".btn", has_text="Restore").count() == 1, f"{tag}: author s03 sees Restore")
    check(row is not None and await row.locator(".btn", has_text="Delete forever").count() == 0, f"{tag}: author s03 does NOT see Delete forever")
    # QS without SYSADMIN
    await login(pg, "s31", "svr"); await sa_tab(pg)
    if await pg.locator(".sa-removed summary").count(): await pg.locator(".sa-removed summary").click()
    check(await pg.locator(".btn", has_text="Delete forever").count() == 0, f"{tag}: QS s31 does NOT see Delete forever")
    # QS + System Admin
    await login(pg, "s33", "svr"); row = await removed_row(pg, a["sa_no"])
    check(row is not None and await row.locator(".btn", has_text="Delete forever").count() == 1, f"{tag}: s33 (QS + System Admin) sees Delete forever")
    # MD: a live assessment has no Delete forever anywhere
    await login(pg, "s01", "svr"); await sa_tab(pg)
    await pg.locator(".sa-card", has_text="K1").click(); await pg.wait_for_timeout(300)
    check(await pg.locator("#modal .btn", has_text="Delete forever").count() == 0, f"{tag}: live assessment view has no Delete forever")
    await pg.locator("#sa-more").click(); await pg.wait_for_timeout(250)
    tiles = [t.strip() for t in await pg.eval_on_selector_all(".sa-tile", "e => e.map(x => x.innerText)")]
    check(not any("Delete" in t for t in tiles) and any("Remove" in t for t in tiles), f"{tag}: More menu of a live assessment has no Delete ({tiles})")
    row = await removed_row(pg, a["sa_no"])
    check(await pg.locator(".sa-removed .svr-draft", has_text=k["sa_no"]).count() == 0, f"{tag}: live assessment not in Removed list")
    check(row is not None and await row.locator(".btn", has_text="Delete forever").count() == 1, f"{tag}: MD sees Delete forever")
    if phone:  # Khmer dark: the delete form fully translated
        await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail")
        row = await removed_row(pg, a["sa_no"]) if await pg.locator(".main .tabs .tab", has_text="Site assessments").count() else None
        if row is None:  # tab label in Khmer: open by index
            await pg.evaluate("location.hash = '#svr'"); await pg.wait_for_timeout(300)
            await pg.locator(".main .tabs .tab").nth(1).click(); await pg.wait_for_timeout(300)
            await pg.locator(".sa-removed summary").click(); await pg.wait_for_timeout(150)
            row = pg.locator(".sa-removed .svr-draft", has_text=a["sa_no"])
        await row.locator(".btn.danger").click(); await pg.wait_for_timeout(400)
        txt = await pg.locator("#modal").inner_text()
        await pg.screenshot(path=os.path.join(OUT, "km-delete-form.png"))
        left = re.sub(r"SA-[\w-]+|Google Drive|Drive|Google|MD|\d+", "", txt)
        eng = re.findall(r"[A-Za-z]{3,}", left)
        check(not eng, f"phone KM dark: delete form has no English words ({eng[:8]})")
        check(await pg.evaluate("document.documentElement.dataset.theme") == "dark", "phone KM dark: dark theme on")
        check(not await pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1"), "phone: no sideways scroll")
    else:
        await row.locator(".btn", has_text="Delete forever").click(); await pg.wait_for_timeout(400)
        txt = await pg.locator("#modal").inner_text()
        check("Delete forever · " + a["sa_no"] in txt and "This cannot be undone" in txt, f"{tag}: form title + red warning")
        col = await pg.evaluate("getComputedStyle(document.querySelector('.sa-delwarn')).borderTopColor")
        check(bool(re.match(r"rgb\((\d+)", col)) and int(re.match(r"rgb\((\d+)", col).group(1)) > 150, f"{tag}: warning box has a red border ({col})")
    # wrong number
    await pg.fill('#mform textarea[name="reason"]', "duplicate by mistake"); await pg.fill('#mform input[name="confirm_no"]', "SA-WRONG")
    await pg.locator("#mform button[type=submit]").click(); await pg.wait_for_timeout(500)
    body = await pg.locator("body").inner_text()
    check(rec(await pg.evaluate(f"{DB}.site_assessments"), a["id"]) is not None, f"{tag}: wrong number deletes nothing")
    check(await pg.locator("#mform").count() == 1 and ("does not match" in body or "លេខមិនត្រូវគ្នា" in body), f"{tag}: wrong number shows an error, form stays")
    await pg.screenshot(path=os.path.join(OUT, f"{tag}-wrong.png"))
    # right number (lower case also accepted)
    await pg.fill('#mform input[name="confirm_no"]', a["sa_no"].lower()); await pg.locator("#mform button[type=submit]").click(); await pg.wait_for_timeout(700)
    d = await pg.evaluate(DB)
    check(rec(d["site_assessments"], a["id"]) is None, f"{tag}: right number deletes the record from local data")
    check(rec(d["site_assessments"], k["id"]) is not None, f"{tag}: other assessment untouched")
    check(any(x.get("action") == a["sa_no"] + " deleted forever: duplicate by mistake" and x.get("actor_id") == "s01" for x in d.get("audit_log", [])), f"{tag}: audit_log row written")
    body = await pg.locator("body").inner_text()
    check((a["sa_no"] + " deleted forever") in body or (a["sa_no"] + " ត្រូវបានលុបជាអចិន្ត្រៃយ៍") in body, f"{tag}: toast shown")
    check(await pg.locator(".sa-removed .svr-draft", has_text=a["sa_no"]).count() == 0, f"{tag}: gone from Removed list")
    await pg.screenshot(path=os.path.join(OUT, f"{tag}-done.png"))
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        await run(b, False, errs); await run(b, True, errs)
        check(not errs, "no page errors " + str(errs[:2]))
        await b.close()
    print(f"\nscreenshots: {OUT}\n{passes} passed, {len(fails)} failed")
    sys.exit(1 if fails else 0)
asyncio.run(main())
