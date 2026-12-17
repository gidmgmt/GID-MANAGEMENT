"""v88 Edit a sent announcement (annEdit): new text for everyone, no new alerts, read flags kept.
Run from the repo root:  python3 tests/test_v88_ann_edit.py   (exit code 1 if anything fails)
Screenshots go to $GID_SHOTS (default /tmp/gid-shots/v88), never into the repository."""
import asyncio, os, sys, re
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

SHOTS = os.environ.get("GID_SHOTS", "/tmp/gid-shots/v88")
os.makedirs(SHOTS, exist_ok=True)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"


async def shot(pg, name, full=False):
    await pg.screenshot(path=os.path.join(SHOTS, name + ".png"), full_page=full)


async def compose(pg, title, message, important=True):
    await pg.locator(".card.ann .btn.primary", has_text="New announcement").click(); await pg.wait_for_selector("#mform")
    await pg.fill("#mform input[name=title]", title)
    await pg.fill("#mform textarea[name=message]", message)
    await pg.select_option("#mform select[name=importance]", "Important" if important else "Normal")
    await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(800)


async def ui(pg, lang, theme):
    await pg.evaluate(f"localStorage.setItem('gid-ui', JSON.stringify({{theme:'{theme}',lang:'{lang}'}}))")
    await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(300)


def notes_js(aid):
    return f"{DB}.notifications.filter(n=>n.tbl==='announcements'&&n.record_id==='{aid}')"


# English words left in the window, not counting what the user typed (inputs, textarea, the user's own text)
LEFT_EN = """(() => { const m = document.querySelector('#modal .modal') || document.querySelector('#modal'); const c = m.cloneNode(true);
  c.querySelectorAll('input,textarea,.notr').forEach(e => e.remove());
  c.querySelectorAll('select option').forEach(o => { if (/^[A-Za-z]/.test(o.value) && o.textContent === o.value) {} });
  return (c.innerText.match(/[A-Za-z]{2,}/g) || []).filter(w => w !== 'Telegram'); })()  // Telegram = brand name"""


async def run(b, phone, out):
    ok = lambda k, v: out.append((("phone " if phone else "desktop ") + k, bool(v)))
    tag = "p" if phone else "d"
    ctx = await new_context(b, phone=phone, **({"has_touch": True, "is_mobile": True} if phone else {}))
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))

    # s01 (MD + System Admin) sends one to everyone
    await login(pg, "s01", "admin/ann")
    await compose(pg, "Site meeting Friday", "Meet at 8:00 at the office.")
    a = await pg.evaluate(f"{DB}.announcements.find(x=>x.title==='Site meeting Friday')")
    aid = a["id"]
    n_before = await pg.evaluate(f"{notes_js(aid)}.length")
    ok("announcement sent with alerts", a["status"] == "Sent" and n_before > 5)

    # s10 reads it first (so one read flag is true before the edit)
    await login(pg, "s10", "home")
    ok("s10 sees banner with old title", "Site meeting Friday" in await pg.inner_text(".main"))
    ok("s10 (cannot announce) has no Edit on the banner", await pg.locator(".main .annc button", has_text="Edit").count() == 0)
    await pg.evaluate("document.getElementById('bell').click()"); await pg.wait_for_selector("#drawer")
    await pg.locator("#drawer li", has_text="Site meeting Friday").first.click(); await pg.wait_for_selector("#modal")
    ok("s10 sees no Edit / Withdraw in the announcement window",
       await pg.locator("#modal button", has_text=re.compile(r"^(Edit|Withdraw)$")).count() == 0)
    await pg.click("#modal .x"); await pg.wait_for_timeout(400)
    await login(pg, "s10", "admin")
    ok("s10 has no Announcements card (no Edit in list)", await pg.locator(".card.ann").count() == 0)
    reads_before = await pg.evaluate(f"Object.fromEntries({notes_js(aid)}.map(n=>[n.id, !!n.read]))")
    ok("s10 alert is read before the edit", any(v for v in reads_before.values()))

    # HR (s35) edits from the list
    await login(pg, "s35", "admin")
    row = pg.locator(".card.ann tr", has_text="Site meeting Friday")
    ok("HR sees Edit next to Withdraw in the list", await row.locator("button", has_text="Edit").count() == 1 and await row.locator("button", has_text="Withdraw").count() == 1)
    await row.locator("button", has_text="Edit").click(); await pg.wait_for_selector("#mform")
    ok("form title is Edit announcement", "Edit announcement" in await pg.inner_text("#modal h3"))
    ok("form filled with current values",
       await pg.input_value("#mform input[name=title]") == "Site meeting Friday"
       and await pg.input_value("#mform textarea[name=message]") == "Meet at 8:00 at the office."
       and await pg.input_value("#mform select[name=importance]") == "Important"
       and await pg.input_value("#mform input[name=pin_until]") == (a.get("pin_until") or ""))
    wide = await pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1")
    ok("edit window: no sideways scroll", not wide)
    await shot(pg, f"edit-form-{tag}")
    await pg.fill("#mform input[name=title]", "Site meeting Saturday")
    await pg.fill("#mform textarea[name=message]", "Meet at 9:00 at the office.\nBring helmet.")
    await pg.select_option("#mform select[name=importance]", "Normal")
    await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(900)
    ok("edit window closed", await pg.locator("#mform").count() == 0)
    a2 = await pg.evaluate(f"{DB}.announcements.find(x=>x.id==='{aid}')")
    ok("row updated (title, message, importance, edited_at, edited_by=s35)",
       a2["title"] == "Site meeting Saturday" and a2["message"] == "Meet at 9:00 at the office.\nBring helmet."
       and a2["importance"] == "Normal" and a2.get("edited_at") and a2.get("edited_by") == "s35" and a2["status"] == "Sent")
    notes = await pg.evaluate(notes_js(aid))
    ok(f"no new notifications ({n_before} before, {len(notes)} after)", len(notes) == n_before)
    ok("existing alerts got new title/body", all(n["title"] == "Site meeting Saturday" and n["body"] == a2["message"] for n in notes))
    ok("read flags unchanged", {n["id"]: bool(n["read"]) for n in notes} == reads_before)
    ok("list shows new title", "Site meeting Saturday" in await pg.inner_text(".card.ann"))

    # edit from the window (MD)
    await login(pg, "s01", "admin/ann")
    await pg.locator(".card.ann tr", has_text="Site meeting Saturday").locator("td").first.click(); await pg.wait_for_selector("#modal")
    mt = await pg.inner_text("#modal")
    ok("window shows Edited line with editor name", "Edited" in mt)
    ok("window has Edit button", await pg.locator("#modal .btn", has_text=re.compile(r"^Edit$")).count() == 1)
    await shot(pg, f"window-edited-{tag}")
    await pg.locator("#modal .btn", has_text=re.compile(r"^Edit$")).click(); await pg.wait_for_selector("#mform")
    await pg.fill("#mform input[name=title]", "Site meeting Sunday")
    await pg.select_option("#mform select[name=importance]", "Important")
    await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(900)
    ok("edit from window saved, modal closed", await pg.locator("#modal .modal").count() == 0
       and await pg.evaluate(f"{DB}.announcements.find(x=>x.id==='{aid}').title") == "Site meeting Sunday")
    ok("still no new notifications", await pg.evaluate(f"{notes_js(aid)}.length") == n_before)

    # others see the new text: s11 (unread) on the banner, s10 in the window
    await login(pg, "s11", "home")
    mt = await pg.inner_text(".main")
    ok("s11 banner shows the new title and message", "Site meeting Sunday" in mt and "Meet at 9:00" in mt and "Site meeting Friday" not in mt)
    await shot(pg, f"banner-s11-{tag}")
    await login(pg, "s10", "home")
    await pg.evaluate("document.getElementById('bell').click()"); await pg.wait_for_selector("#drawer")
    ok("s10 alert list shows the new title", "Site meeting Sunday" in await pg.inner_text("#drawer"))
    await pg.locator("#drawer li", has_text="Site meeting Sunday").first.click(); await pg.wait_for_selector("#modal")
    mt = await pg.inner_text("#modal")
    ok("s10 window shows new text and Edited line", "Site meeting Sunday" in mt and "Bring helmet." in mt and "Edited" in mt)
    await pg.click("#modal .x"); await pg.wait_for_timeout(300)

    # withdrawn: no Edit
    await login(pg, "s01", "admin/ann")
    await pg.locator(".card.ann tr", has_text="Site meeting Sunday").locator("button", has_text="Withdraw").click(); await pg.wait_for_timeout(700)
    row = pg.locator(".card.ann tr", has_text="Site meeting Sunday")
    ok("withdrawn: no Edit in list", await row.locator("button", has_text="Edit").count() == 0)
    await row.locator("td").first.click(); await pg.wait_for_selector("#modal")
    ok("withdrawn: no Edit in window", await pg.locator("#modal .btn", has_text=re.compile(r"^Edit$")).count() == 0)
    await pg.click("#modal .x"); await pg.wait_for_timeout(300)

    # Khmer + dark
    await compose(pg, "Khmer check", "Text kept as typed.")
    await ui(pg, "km", "dark")
    row = pg.locator(".card.ann tr", has_text="Khmer check")
    btns = row.locator("button")
    ok("Khmer: list buttons translated (no 'Edit'/'Withdraw')", await btns.count() == 2 and not re.search(r"Edit|Withdraw", await row.inner_text()))
    await btns.first.click(); await pg.wait_for_selector("#mform"); await pg.wait_for_timeout(300)
    left = await pg.evaluate(LEFT_EN)
    ok(f"Khmer: no English left in the edit form {left}", not left)
    wide = await pg.evaluate("document.documentElement.scrollWidth > innerWidth + 1")
    ok("Khmer: edit window no sideways scroll", not wide)
    await shot(pg, f"edit-form-km-dark-{tag}")
    await pg.fill("#mform input[name=title]", "Khmer check 2")
    await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(900)
    ok("Khmer: save works", await pg.evaluate(f"{DB}.announcements.some(x=>x.title==='Khmer check 2' && x.edited_by==='s01')"))
    await pg.locator(".card.ann tr", has_text="Khmer check 2").locator("td").first.click(); await pg.wait_for_selector("#modal"); await pg.wait_for_timeout(300)
    mt = await pg.inner_text("#modal")
    ed = [l for l in mt.split("\n") if "·" in l and re.search(r"\d\d:\d\d", l)]
    ok(f"Khmer: Edited line translated {ed}", ed and not re.search(r"[A-Za-z]{2,}", ed[-1]))
    ok("Khmer: window buttons translated", not re.search(r"\b(Edit|Withdraw)\b", mt))
    await shot(pg, f"window-km-dark-{tag}")
    ok(f"no page errors {errs[:3]}", not errs)
    await ctx.close()


async def main():
    out = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await run(b, False, out)
        await run(b, True, out)
        await b.close()
    bad = 0
    for k, v in out:
        print(("OK   " if v else "FAIL ") + k)
        bad += not v
    print(f"{len(out) - bad} passed, {bad} failed. screenshots:", SHOTS)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    asyncio.run(main())
