"""v91 (decided by Jack): an End of day site report can be sent only from 16:00 Phnom Penh time.
Before 16:00 the End of day choice is grey ("from 16:00"), the form opens on Morning, Send refuses End of day, and a
kept draft on End of day goes back to Morning (with a message). From 16:00 the form opens on End of day and it sends.
Run from the repo root:  python3 tests/test_v91_eod.py   (exit code 1 if anything fails). Local mode only."""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, img_bytes

passes, fails, errs = 0, [], []
TODAY_JS = "new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' })"
CLOCK = ("(() => { try { const hm = localStorage.getItem('qa-now'); if (hm) window.GID_TEST_NOW = " + TODAY_JS + " + 'T' + hm + ':00+07:00'; } catch (e) {} })()")
PHOTO = {"name": "p.png", "mimeType": "image/png", "buffer": img_bytes()}
MSG = "End of day report can be sent from 16:00. Choose Morning."


def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name, flush=True)
    else: fails.append(name); print("FAIL", name, flush=True)


async def mk(b, who, phone=False):
    ctx = await new_context(b, phone=phone); await ctx.add_init_script(CLOCK)
    pg = await ctx.new_page(); pg.set_default_timeout(8000)
    pg.on("pageerror", lambda e: errs.append(f"{who}: {str(e)[:200]}"))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    await login(pg, who, "daily")
    # no site reports of today for this person, so nothing is "already sent"
    await pg.evaluate("""(who) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); const t = """ + TODAY_JS + """;
      d.daily_reports = d.daily_reports.filter((r) => !(r.author_id === who && r.report_date === t)); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }""", who)
    return ctx, pg


async def at(pg, who, hm):
    await pg.evaluate(f"localStorage.setItem('qa-now', '{hm}')")
    await login(pg, who, "daily"); await pg.wait_for_timeout(300)


async def set_clock(pg, hm):  # change the clock without reloading (the open form stays)
    await pg.evaluate(f"window.GID_TEST_NOW = {TODAY_JS} + 'T{hm}:00+07:00'; localStorage.setItem('qa-now', '{hm}')")


async def open_form(pg):
    await pg.locator(".main .btn:visible", has_text="Site report").first.click(); await pg.wait_for_timeout(700)


async def on(pg):
    return await pg.evaluate("(document.querySelector('#modal .sessions button.on b') || {}).textContent || ''")


async def eod_btn(pg):  # the second session button = End of day (also in Khmer)
    return await pg.evaluate("""() => { const b = document.querySelectorAll('#modal .sessions button')[1];
      return b ? { dis: b.disabled, wait: b.classList.contains('wait'), sess: b.hasAttribute('data-sess'), txt: b.innerText.replace(/\\s+/g, ' ').trim(),
        smallShown: getComputedStyle(b.querySelector('small')).display !== 'none' } : null; }""")


async def toasts(pg):
    return " | ".join(await pg.locator("#toasts .toast").all_inner_texts())


async def site_reports(pg, who):
    return await pg.evaluate("""(who) => JSON.parse(localStorage.getItem('gid-demo-v6')).daily_reports.filter((r) => r.author_id === who && r.kind !== 'Design' && r.report_date === """ + TODAY_JS + """)
      .map((r) => r.session)""", who)


async def fill_eod(pg):
    await pg.locator('#modal [data-t="0"][data-tk="workers"]').fill("5")
    await pg.locator('#modal textarea[data-f="work_done"]').fill("Ceiling grid level 2")
    await pg.set_input_files("#sd-ph", PHOTO); await pg.wait_for_timeout(800)
    if await pg.locator('#sd-loc [data-f="loc_note"]').count(): await pg.fill('#sd-loc [data-f="loc_note"]', "Test away")


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()

        # ---- 08:59: End of day grey, form on Morning, a forced tap on End of day does nothing
        ctx, pg = await mk(b, "s10")
        await at(pg, "s10", "08:59"); await open_form(pg)
        check(await on(pg) == "Morning", f"08:59: form opens on Morning ({await on(pg)!r})")
        e = await eod_btn(pg)
        check(e and e["dis"] and e["wait"] and not e["sess"] and "End of day" in e["txt"] and "from 16:00" in e["txt"], f"08:59: End of day greyed 'from 16:00' {e}")
        await pg.evaluate("() => { const b = document.querySelectorAll('#modal .sessions button')[1]; b.disabled = false; b.click(); }")
        await pg.wait_for_timeout(200)
        check(await on(pg) == "Morning", "08:59: forcing a click on End of day keeps Morning")
        o = await pg.evaluate("(document.querySelector('#modal [data-sess=\"Overtime\"]') || {}).innerText || ''")
        check("18:30" in o, f"08:59: Overtime still says from 18:30 ({o!r})")

        # ---- form opened at 16:05 on End of day, clock back to 08:59 when Send is pressed -> refused, nothing saved
        await pg.evaluate("Object.keys(localStorage).filter((k) => k.startsWith('gid-fd-')).forEach((k) => localStorage.removeItem(k))")
        await at(pg, "s10", "16:05"); await open_form(pg)
        check(await on(pg) == "End of day", f"16:05: form opens on End of day ({await on(pg)!r})")
        e = await eod_btn(pg)
        check(e and not e["dis"] and not e["wait"] and "from 16:00" in e["txt"], f"16:05: End of day open, label 'from 16:00' {e}")
        await fill_eod(pg)
        await set_clock(pg, "08:59")
        n0 = len(await site_reports(pg, "s10"))
        await pg.click("#sd-go"); await pg.wait_for_timeout(800)
        t = await toasts(pg)
        check(MSG in t, f"08:59: Send End of day refused with a clear message ({t[-140:]})")
        check(len(await site_reports(pg, "s10")) == n0, "08:59: no report saved")
        check(await pg.locator("#sd-go").is_enabled(), "08:59: the form stays usable after the refusal")

        # ---- 16:05: the same form now sends
        await set_clock(pg, "16:05")
        await pg.click("#sd-go"); await pg.wait_for_timeout(1500)
        s = await site_reports(pg, "s10")
        check("End of day" in s, f"16:05: End of day report sent ({s}; {(await toasts(pg))[-120:]})")
        await ctx.close()

        # ---- a kept draft on End of day, opened again before 16:00 -> Morning + message
        ctx, pg = await mk(b, "s11")
        await at(pg, "s11", "16:10"); await open_form(pg)
        check(await on(pg) == "End of day", "s11 16:10: End of day")
        await pg.locator('#modal textarea[data-f="work_done"]').fill("Draft text kept")
        await pg.wait_for_timeout(3300)  # the draft is saved every 3 s
        has = await pg.evaluate("Object.keys(localStorage).some((k) => k.startsWith('gid-fd-') && k.endsWith('site-report'))")
        check(has, "s11: draft kept on the device")
        await at(pg, "s11", "10:00"); await open_form(pg); await pg.wait_for_timeout(500)
        check(await on(pg) == "Morning", f"s11 10:00: draft on End of day switched to Morning ({await on(pg)!r})")
        t = await toasts(pg)
        check("Your draft was switched to the Morning report" in t, f"s11 10:00: message about the switch ({t[-140:]})")
        nt = await pg.locator('#modal textarea[data-f="work_done"]').input_value()
        check(nt == "Draft text kept", f"s11 10:00: typed text kept ({nt!r})")
        await ctx.close()

        # ---- phone 390 px, Khmer dark: grey End of day shows its time, no sideways scroll
        ctx, pg = await mk(b, "s12", phone=True)
        await at(pg, "s12", "09:30")
        await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))")
        await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(500)
        await pg.evaluate("() => { const b = document.querySelector('.main .btn.primary'); b && b.click(); }")
        await pg.wait_for_timeout(700)
        e = await eod_btn(pg)
        check(e and e["dis"] and e["smallShown"] and "16:00" in e["txt"] and "ចាប់ពី" in e["txt"], f"phone Khmer 09:30: End of day grey, 'ចាប់ពី 16:00' visible {e}")
        check(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "phone: no sideways scroll")
        os.makedirs("/tmp/gid-shots/v91", exist_ok=True)
        await pg.screenshot(path="/tmp/gid-shots/v91/eod-phone-km.png")
        await ctx.close()

        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); sys.exit(1 if fails else 0)

asyncio.run(main())
