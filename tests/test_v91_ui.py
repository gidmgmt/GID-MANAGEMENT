"""v91: greeting by Phnom Penh time, "Today's reports" card for site staff, phone (i) header button, UI animation.
Run from the repo root:  python3 tests/test_v91_ui.py   (exit code 1 if anything fails)
Local mode only (tests/harness.py). Screenshots go to $GID_SHOTS (default /tmp/gid-shots/v91), never into the repository.
Animation is off for automated browsers; this test turns it on with window.GID_TEST_ANIM = true where it checks motion."""
import asyncio, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

SHOTS = os.environ.get("GID_SHOTS", "/tmp/gid-shots/v91")
os.makedirs(SHOTS, exist_ok=True)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
TODAY_JS = "new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' })"

passes, fails = 0, []


def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)


# Phnom Penh clock for the app: localStorage 'qa-now' (HH:MM) on today's date; GID_TEST_ANIM from 'qa-anim'
CLOCK = ("(() => { try { const hm = localStorage.getItem('qa-now'); if (hm) window.GID_TEST_NOW = " + TODAY_JS + " + 'T' + hm + ':00+07:00';"
         " if (localStorage.getItem('qa-anim') === '1') window.GID_TEST_ANIM = true; } catch (e) {} })()")
# watches the page: closing pictures (.mghost) must carry no ids/handlers; never two windows; counts green ticks
WATCH = """(() => { window.__qa = { ghostBad: 0, ghosts: 0, dupModal: 0, dupIds: [], ticks: 0 };
  const scan = () => { const q = window.__qa; const g = document.querySelectorAll('.mghost'); if (g.length) q.ghosts++;
    g.forEach((x) => { if (x.querySelector('[id], [data-act], [name]') || x.id) q.ghostBad++; });
    if (document.querySelectorAll('#modal').length > 1) q.dupModal++;
    const seen = new Set(); document.querySelectorAll('[id]').forEach((e) => { if (seen.has(e.id) && q.dupIds.length < 10 && !q.dupIds.includes(e.id)) q.dupIds.push(e.id); seen.add(e.id); }); };
  const go = () => new MutationObserver((ms) => { ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.classList.contains('ok-tick')) window.__qa.ticks++; })); scan(); })
    .observe(document.documentElement, { childList: true, subtree: true });
  if (document.documentElement) go(); else document.addEventListener('DOMContentLoaded', go); })()"""


async def mkctx(b, phone=False, **kw):
    if phone: kw.setdefault("has_touch", True); kw.setdefault("is_mobile", True)
    ctx = await new_context(b, phone=phone, **kw)
    await ctx.add_init_script(CLOCK)
    await ctx.add_init_script(WATCH)
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    return ctx, pg, errs


async def set_now(pg, hm, anim=False):
    await pg.evaluate(f"localStorage.setItem('qa-now', '{hm}'); localStorage.setItem('qa-anim', '{'1' if anim else ''}')")


async def ui(pg, lang, theme):
    await pg.evaluate(f"localStorage.setItem('gid-ui', JSON.stringify({{theme:'{theme}',lang:'{lang}'}}))")
    await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(400)


async def s07_reports(pg, sent):
    """Replace s07's site reports of today with `sent` = [(session, 'HH:MM', late)] for each of his projects."""
    return await pg.evaluate("""(sent) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); const t = """ + TODAY_JS + """;
      d.daily_reports = d.daily_reports.filter((r) => !(r.author_id === 's07' && r.report_date === t));
      const ps = [...new Set(d.project_members.filter((m) => m.staff_id === 's07').map((m) => m.project_id))];
      sent.forEach(([s, hm, late], i) => ps.forEach((pid) => d.daily_reports.push({ id: 'qa-' + i + '-' + pid, kind: 'Site', session: s, project_id: pid, report_date: t, author_id: 's07',
        manpower: 5, weather: 'Sunny', plan: 'x', work_done: 'x', issues: '', status: 'Submitted', late: !!late, submitted_at: t + 'T' + hm + ':00+07:00', created_at: t + 'T' + hm + ':00+07:00', photos: [], trades: [] })));
      localStorage.setItem('gid-demo-v6', JSON.stringify(d)); return ps; }""", [list(x) for x in sent])


async def pills(pg):
    """First project row of the card: [(class list, session, word)]"""
    return await pg.evaluate("""() => [...(document.querySelector('.trc .trc-row') || document.createElement('i')).querySelectorAll('.trc-pill')]
      .map((p) => [p.className.replace('trc-pill', '').trim(), p.querySelector('b').textContent.trim(), p.querySelector('small').textContent.trim()])""")


async def modal_session(pg):
    return await pg.evaluate("(document.querySelector('#modal .sessions button.on b') || {}).textContent || ''")


async def close_modal(pg):
    if await pg.locator("#modal .modal-head .x").count():
        await pg.locator("#modal .modal-head .x").first.click(); await pg.wait_for_timeout(450)


def no_wide_js():
    return "document.documentElement.scrollWidth <= innerWidth + 1"


async def greeting_and_card(b):
    # ---------------- desktop: greeting + every card state for s07 (site engineer)
    ctx, pg, errs = await mkctx(b)
    await login(pg, "s07", "home")
    for hm, word in (("08:30", "Good morning"), ("13:00", "Good afternoon"), ("19:00", "Good evening")):
        await set_now(pg, hm); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(300)
        h = await pg.inner_text(".head h1")
        check(h.startswith(word + ", Sothsothavan"), f"desktop s07 {hm}: greeting '{word}, <last name>' ({h!r})")
    # Khmer: Khmer words + Khmer name; greeting icon kept
    for hm, km in (("08:30", "អរុណសួស្តី"), ("13:00", "ទិវាសួស្តី"), ("19:00", "សាយណ្ហសួស្តី")):
        await set_now(pg, hm); await ui(pg, "km", "dark")
        h = await pg.inner_text(".head h1")
        check(h.startswith(km) and "សុទ្ធសុថាវណ្ណ" in h and not re.search(r"[A-Za-z]{2,}", h), f"Khmer {hm}: greeting {km} + Khmer name ({h!r})")
    await ui(pg, "en", "light")

    ps = await s07_reports(pg, [])
    check(len(ps) >= 1, f"s07 is on a project {ps}")
    states = {}

    async def at(hm, sent):
        await s07_reports(pg, sent); await set_now(pg, hm); await login(pg, "s07", "home"); await pg.wait_for_timeout(300)
        states[hm] = await pills(pg)
        return states[hm]

    p = await at("08:30", [])
    check(await pg.locator(".trc").count() == 1, "08:30: Today's reports card shows for site staff")
    check(p and p[0][0] == "no" and p[0][2] == "due now", f"08:30: Morning red 'due now' {p[:1]}")
    check(len(p) == 3 and p[1][0] == "wait" and "16:00" in p[1][2], f"08:30: End of day grey 'from 16:00' {p[1:2]}")
    check(len(p) == 3 and p[2][0] == "wait" and "18:30" in p[2][2], f"08:30: Overtime grey 'from 18:30' {p[2:]}")
    go = pg.locator(".trc .btn")
    check(await go.count() == 1 and "Send Morning report" in await go.first.inner_text(), "08:30: big button = Send Morning report")
    quick = await pg.locator(".quick .btn").all_inner_texts()
    check(not any("Site daily report" in q for q in quick), f"quick 'Site daily report' button removed while the card shows {quick}")
    check(await pg.locator(".main .alert", has_text="haven't sent today's").count() == 0 or
          await pg.locator(".main .alert", has_text="daily work report").count() > 0, "old yellow 'You haven't sent today's ... report' alert removed")
    await pg.screenshot(path=os.path.join(SHOTS, "card-0830-d.png"))
    await go.first.click(); await pg.wait_for_timeout(900)
    check(await modal_session(pg) == "Morning", f"08:30: button opens the site report on Morning ({await modal_session(pg)!r})")
    await close_modal(pg)

    p = await at("09:30", [])
    check(p and p[0][0] == "no" and p[0][2] == "late", f"09:30: Morning red 'late' {p[:1]}")
    check("Send Morning report" in (await pg.locator(".trc .btn").first.inner_text()), "09:30: button still Send Morning report")

    p = await at("13:00", [("Morning", "08:40", False)])
    check(p and p[0][0] == "ok" and p[0][2] == "08:40", f"13:00 after Morning sent: green with time {p[:1]}")
    check(p[1][0] == "wait" and p[2][0] == "wait", f"13:00: End of day + Overtime grey {p[1:]}")
    check(await pg.locator(".trc .trc-done", has_text="All sent for now").count() == 1 and await pg.locator(".trc .btn").count() == 0,
          "13:00: 'All sent for now ✓' and no button")
    await pg.screenshot(path=os.path.join(SHOTS, "card-1300-d.png"))

    p = await at("13:00", [("Morning", "09:20", True)])
    check(p and p[0][0].startswith("late") and p[0][2] == "09:20", f"13:00 Morning sent late: amber with time {p[:1]}")

    p = await at("16:30", [("Morning", "08:40", False)])
    check(p[1][0] == "no" and p[1][2] == "due now", f"16:30: End of day red 'due now' {p[1:2]}")
    check(p[2][0] == "wait", f"16:30: Overtime still grey {p[2:]}")
    await pg.locator(".trc .btn").first.click(); await pg.wait_for_timeout(900)
    check(await modal_session(pg) == "End of day", f"16:30: button opens End of day ({await modal_session(pg)!r})")
    await close_modal(pg)

    p = await at("17:45", [("Morning", "08:40", False)])
    check(p[1][0] == "no" and p[1][2] == "late", f"17:45: End of day red 'late' {p[1:2]}")
    check(p[2][0] == "wait" and "no" not in p[2][0], f"17:45: Overtime grey, never red {p[2:]}")

    p = await at("19:00", [("Morning", "08:40", False), ("End of day", "17:05", False)])
    check(p[0][0] == "ok" and p[1][0] == "ok" and p[1][2] == "17:05", f"19:00: Morning + End of day green {p[:2]}")
    check(p[2][0] == "open" and p[2][2] == "if you worked overtime", f"19:00: Overtime blue optional {p[2:]}")
    check(await pg.locator(".trc .trc-done").count() == 1, "19:00: 'All sent for now ✓'")
    ot = pg.locator(".trc .btn.trc-ot")
    check(await ot.count() == 1 and "Send Overtime report" in await ot.inner_text(), "19:00: small 'Send Overtime report' button")
    await pg.screenshot(path=os.path.join(SHOTS, "card-1900-d.png"))
    await ot.click(); await pg.wait_for_timeout(900)
    check(await modal_session(pg) == "Overtime", f"19:00: Overtime button opens Overtime ({await modal_session(pg)!r})")
    await close_modal(pg)

    p = await at("19:00", [])
    check(p[0][2] == "late" and p[1][2] == "late" and p[2][0] == "open", f"19:00 nothing sent: Morning + End of day late, Overtime blue (never red) {p}")
    check("Send End of day report" in await pg.locator(".trc .btn").first.inner_text(), "19:00 nothing sent: button = End of day (like the reminders)")
    await pg.locator(".trc .btn").first.click(); await pg.wait_for_timeout(900)
    check(await modal_session(pg) == "End of day", "19:00: opens End of day")
    await close_modal(pg)

    p = await at("19:00", [("Morning", "08:40", False), ("End of day", "17:05", False), ("Overtime", "18:50", False)])
    check(p[2][0] == "ot" and p[2][2] == "18:50", f"19:00 Overtime sent: purple with time {p[2:]}")
    check(await pg.locator(".trc .btn").count() == 0, "19:00 all three sent: no button")

    # Khmer dark: the card is all Khmer (codes and times aside)
    await s07_reports(pg, []); await set_now(pg, "08:30"); await login(pg, "s07", "home"); await ui(pg, "km", "dark")
    left = await pg.evaluate("""() => { const c = document.querySelector('.trc').cloneNode(true); c.querySelectorAll('.trc-code, .trc-p').forEach((e) => e.remove());
      return (c.innerText.match(/[A-Za-z]{2,}/g) || []); }""")
    check(not left, f"Khmer dark: no English left in the card {left}")
    await pg.screenshot(path=os.path.join(SHOTS, "card-km-dark-d.png"))
    await ui(pg, "en", "light")

    # roles that must NOT see it: designer s19, PM s03 (and the quick buttons they had stay)
    await set_now(pg, "08:30")
    await login(pg, "s19", "home")
    check(await pg.locator(".trc").count() == 0, "designer s19: no Today's reports card")
    check(await pg.locator(".quick .btn", has_text="My daily work").count() == 1, "designer s19 keeps 'My daily work'")
    await login(pg, "s03", "home")
    check(await pg.locator(".trc").count() == 0, "PM s03: no Today's reports card")
    check(not errs, f"desktop card: no page errors {errs[:3]}")
    await ctx.close()

    # ---------------- phone: card, Khmer dark, no sideways scroll
    ctx, pg, errs = await mkctx(b, phone=True)
    await login(pg, "s07", "home"); await s07_reports(pg, []); await set_now(pg, "08:30"); await login(pg, "s07", "home")
    check(await pg.locator(".trc .trc-pill").count() >= 3, "phone s07: card with three pills")
    check(await pg.evaluate(no_wide_js()), "phone s07 (EN): no sideways scroll at 390 px")
    await pg.screenshot(path=os.path.join(SHOTS, "card-0830-p.png"), full_page=True)
    await pg.locator(".trc .btn").first.click(); await pg.wait_for_timeout(900)
    check(await modal_session(pg) == "Morning", "phone: card button opens Morning")
    await close_modal(pg)
    await ui(pg, "km", "dark")
    check(await pg.evaluate(no_wide_js()), "phone s07 Khmer dark: no sideways scroll")
    await pg.screenshot(path=os.path.join(SHOTS, "card-km-dark-p.png"), full_page=True)
    await ui(pg, "en", "light")
    for who in ("s03", "s19", "s01"):
        await login(pg, who, "home")
        check(await pg.evaluate(no_wide_js()), f"phone {who} My work: no sideways scroll")
    check(not errs, f"phone card: no page errors {errs[:3]}")
    await ctx.close()


async def info_button(b):
    routes = ["requests", "daily", "docs", "projects", "cost", "procurement", "svr", "qaqc", "safety", "subs", "stock", "admin", "home"]
    ctx, pg, errs = await mkctx(b, phone=True)
    await login(pg, "s01", "home")
    found = ""
    for r in routes:
        await pg.goto("http://localhost/index.html#" + r); await pg.wait_for_timeout(350)
        if await pg.locator(".head .hinfo-b").count(): found = r; break
    check(bool(found), f"a page with a long header text has the (i) button ({found})")
    if found:
        btn, txt = pg.locator(".head .hinfo-b"), pg.locator(".head .hinfo")
        check(await btn.is_visible() and not await txt.is_visible(), f"phone #{found}: (i) shown, long text folded")
        await btn.click(); await pg.wait_for_timeout(300)
        check(await txt.is_visible() and await btn.get_attribute("aria-expanded") == "true", "phone: (i) opens the text")
        check(await pg.evaluate(no_wide_js()), "phone: open header text, no sideways scroll")
        await pg.screenshot(path=os.path.join(SHOTS, "hinfo-open-p.png"))
        await btn.click(); await pg.wait_for_timeout(300)
        check(not await txt.is_visible() and await btn.get_attribute("aria-expanded") == "false", "phone: (i) again folds it")
        await ui(pg, "km", "dark")
        check(await pg.locator(".head .hinfo-b").is_visible(), "phone Khmer dark: (i) shown")
        await pg.locator(".head .hinfo-b").click(); await pg.wait_for_timeout(300)
        check(await pg.locator(".head .hinfo").is_visible() and await pg.evaluate(no_wide_js()), "phone Khmer dark: text opens, no sideways scroll")
        await pg.screenshot(path=os.path.join(SHOTS, "hinfo-km-dark-p.png"))
        await ui(pg, "en", "light")
    check(not errs, f"phone (i): no page errors {errs[:3]}")
    await ctx.close()
    if found:
        ctx, pg, errs = await mkctx(b)
        await login(pg, "s01", found)
        check(not await pg.locator(".head .hinfo-b").is_visible() and await pg.locator(".head .htitle p").is_visible(),
              f"desktop #{found}: no (i) button, explanation shown as before")
        check(not errs, f"desktop (i): no page errors {errs[:3]}")
        await ctx.close()


async def pending_for(pg, who):
    """Pending requests where `who` can decide now (ids from the Waiting for you list on My work)."""
    return await pg.evaluate("[...document.querySelectorAll('.todo li[data-swipe]')].map((li) => li.dataset.swipe)")


SWIPE = """([sel, dx]) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); const y = r.top + r.height / 2, x0 = r.left + r.width / 2;
  const mk = (type, x) => { const t = new Touch({ identifier: 7, target: el, clientX: x, clientY: y }); const end = type === 'touchend';
    el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: end ? [] : [t], targetTouches: end ? [] : [t], changedTouches: [t] })); };
  mk('touchstart', x0); for (let k = 1; k <= 6; k++) mk('touchmove', x0 + Math.sign(dx) * k * Math.abs(dx) / 6); mk('touchend', x0 + dx); return true; }"""


async def req(pg, rid):
    return await pg.evaluate(f"(() => {{ const r = {DB}.requests.find((x) => x.id === '{rid}'); return {{ status: r.status, step: r.step_index, hist: (r.history || []).length, last: (r.history || []).slice(-1)[0] }}; }})()")


async def animation(b):
    # ---------------- phone, motion on: windows, Back, nested windows, swipe to approve, no tick on Reject
    ctx, pg, errs = await mkctx(b, phone=True)
    await login(pg, "s03", "home")
    # two pending requests at the PM step of s03's project p1 (copies of a seed request), so Reject and swipe-approve each get one
    await pg.evaluate(f"""() => {{ const d = {DB};
      const r = d.requests.find((x) => x.status === 'Pending' && x.steps && (x.steps[x.step_index] || {{}}).role === 'PM');
      ['qa-req1', 'qa-req2'].forEach((id, i) => {{ const c = JSON.parse(JSON.stringify(r)); c.id = id; c.ref_no = 'REQ-990' + (i + 1); c.title = 'QA copy ' + (i + 1); c.project_id = 'p1';
        c.requester_id = 's07'; c.created_at = new Date(Date.now() - i * 1000).toISOString(); d.requests.push(c); }});
      localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }}""")
    await set_now(pg, "10:00", anim=True); await login(pg, "s03", "home"); await pg.wait_for_timeout(500)
    check(await pg.evaluate("document.documentElement.classList.contains('anim')"), "GID_TEST_ANIM: html.anim is on")
    ids = await pending_for(pg, "s03")
    check(len(ids) >= 2, f"s03 has requests to approve with swipe rows {ids}")
    hash0 = await pg.evaluate("location.hash")
    li = lambda rid: pg.locator(f'.todo li[data-swipe="{rid}"]')
    # open / close a window many times (× and Back), then the page is the same and nothing is left over
    for k in range(4):
        await li(ids[0]).click(); await pg.wait_for_selector("#modal"); await pg.wait_for_timeout(120)
        if k % 2: await pg.go_back()
        else: await pg.locator("#modal .modal-head .x").click()
        await pg.wait_for_timeout(450)
    check(await pg.locator("#modal").count() == 0 and await pg.locator(".mghost").count() == 0, "open/close x4 (× and Back): no window or closing picture left")
    check(await pg.evaluate("location.hash") == hash0, f"open/close x4: still on the same page ({hash0})")
    # quick open-close-open: the closing picture never covers the new window
    await li(ids[0]).click(); await pg.wait_for_selector("#modal"); await pg.locator("#modal .modal-head .x").click()
    await li(ids[0]).click(); await pg.wait_for_timeout(500)
    check(await pg.locator("#modal").count() == 1 and await pg.locator(".mghost").count() == 0, "quick close + reopen: one window, no ghost")
    # nested: request -> Reject window -> Cancel -> request still open
    await pg.locator("#modal .btn", has_text=re.compile(r"^Reject$")).click(); await pg.wait_for_selector("#mform"); await pg.wait_for_timeout(200)
    await pg.locator("#modal .btn", has_text="Cancel").click(); await pg.wait_for_timeout(500)
    check(await pg.locator("#modal").count() == 1 and await pg.locator("#modal #mform").count() == 0 and await pg.locator("#modal .btn", has_text=re.compile(r"^Reject$")).count() == 1,
          "nested: Cancel on Reject goes back to the request window")
    # Reject with a reason: no green tick
    before = await req(pg, ids[0]); t0 = await pg.evaluate("__qa.ticks")
    await pg.locator("#modal .btn", has_text=re.compile(r"^Reject$")).click(); await pg.wait_for_selector("#mform")
    await pg.fill("#mform textarea[name=note]", "QA: wrong quantity"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(1400)
    after = await req(pg, ids[0])
    check(after["status"] == "Rejected" and after["hist"] == before["hist"] + 1, f"Reject saved once {before} -> {after}")
    check(await pg.evaluate("__qa.ticks") == t0, "Reject: no green success tick")
    await close_modal(pg); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    while await pg.locator("#modal").count():
        await close_modal(pg)
    check(await pg.evaluate("location.hash") == hash0, f"after Reject: still on the same page ({await pg.evaluate('location.hash')})")
    # swipe right on the other one: confirm, Cancel does nothing
    await login(pg, "s03", "home"); await pg.wait_for_timeout(400)
    rid = ids[1]; before = await req(pg, rid)
    await pg.evaluate(SWIPE, [f'.todo li[data-swipe="{rid}"]', 150]); await pg.wait_for_timeout(600)
    title = await pg.inner_text("#modal h3") if await pg.locator("#modal h3").count() else ""
    check(title.startswith("Approve ") and title.endswith("?"), f"swipe right: asks 'Approve <ref>?' ({title!r})")
    await pg.screenshot(path=os.path.join(SHOTS, "swipe-confirm-p.png"))
    await pg.locator("#modal .btn", has_text="Cancel").click(); await pg.wait_for_timeout(600)
    check(await req(pg, rid) == before and await pg.locator("#modal").count() == 0, "swipe + Cancel: nothing changed")
    # swipe again, OK (double tap): decided exactly once
    t0 = await pg.evaluate("__qa.ticks")
    await pg.evaluate(SWIPE, [f'.todo li[data-swipe="{rid}"]', 150]); await pg.wait_for_selector("#mform")
    await pg.fill("#mform textarea[name=note]", "QA swipe")
    await pg.locator("#mform button[type=submit]").dblclick(); await pg.wait_for_timeout(1500)
    after = await req(pg, rid)
    check(after["hist"] == before["hist"] + 1 and after["step"] == before["step"] + 1 and after["last"].get("by") in ("s03", None) and "Approved" in str(after["last"]),
          f"swipe + OK: approved exactly once {before} -> {after}")
    check(await pg.evaluate("__qa.ticks") == t0 + 1, "approve: one green success tick")
    # swipe left: opens the item
    rest = await pending_for(pg, "s03")
    if rest:
        await pg.evaluate(SWIPE, [f'.todo li[data-swipe="{rest[0]}"]', -150]); await pg.wait_for_timeout(600)
        check(await pg.locator("#modal").count() == 1 and await pg.locator("#modal #mform").count() == 0, "swipe left: opens the request")
        await close_modal(pg)
    q = await pg.evaluate("__qa")
    check(q["ghosts"] > 0, f"closing pictures were shown with motion on ({q['ghosts']})")
    check(q["ghostBad"] == 0, f"closing picture has no ids / names / handlers ({q['ghostBad']})")
    check(q["dupModal"] == 0 and not q["dupIds"], f"never two #modal, no duplicate ids {q['dupIds']}")
    check(await pg.evaluate(no_wide_js()), "phone motion on: no sideways scroll")
    check(not errs, f"phone motion: no page errors {errs[:3]}")
    await ctx.close()

    # ---------------- v78 rule with motion on: a form whose Save opens the next window
    ctx, pg, errs = await mkctx(b, phone=True)
    await login(pg, "s03", "daily"); await set_now(pg, "10:00", anim=True); await login(pg, "s03", "daily")
    await pg.locator(".main .tabs .tab", has_text="Weekly (client)").click(); await pg.wait_for_timeout(500)
    await pg.locator(".main .btn", has_text="New weekly report").first.click(); await pg.wait_for_selector("#mform")
    await pg.locator("#modal button", has_text="Start").click(); await pg.wait_for_timeout(1300)
    check(await pg.locator("#wk-save").count() == 1 and await pg.locator(".mghost").count() == 0, "motion on: New weekly report → Start opens the editor (v78)")
    check(await pg.evaluate("__qa.dupModal") == 0 and not await pg.evaluate("__qa.dupIds"), "weekly: no duplicate windows / ids")
    check(not errs, f"weekly motion: no page errors {errs[:3]}")
    await ctx.close()

    # ---------------- desktop motion on: count-up ends exactly at the money text
    ctx0, pg0, e0 = await mkctx(b)
    await login(pg0, "s01", "dashboard"); await pg0.wait_for_timeout(1200)
    plain = await pg0.evaluate("[...document.querySelectorAll('.kpi b, .kp b, .mkpi b')].map((e) => e.textContent)")
    await ctx0.close()
    ctx, pg, errs = await mkctx(b)
    await login(pg, "s01", "home"); await set_now(pg, "10:00", anim=True)
    await pg.evaluate("""() => { window.__cu = []; new MutationObserver((ms) => ms.forEach((m) => { const b = (m.target.nodeType === 3 ? m.target.parentElement : m.target);
      if (b && b.matches && b.matches('.kpi b, .kp b, .mkpi b')) window.__cu.push(b.textContent); })).observe(document.body, { childList: true, characterData: true, subtree: true }); }""")
    await pg.reload(); await pg.wait_for_selector(".rail")
    await pg.evaluate("""() => { window.__cu = []; new MutationObserver((ms) => ms.forEach((m) => { const b = (m.target.nodeType === 3 ? m.target.parentElement : m.target);
      if (b && b.matches && b.matches('.kpi b, .kp b, .mkpi b')) window.__cu.push(b.textContent); })).observe(document.body, { childList: true, characterData: true, subtree: true }); }""")
    await pg.locator(".nav a[href='#dashboard']").first.click(); await pg.wait_for_timeout(1600)
    fin = await pg.evaluate("[...document.querySelectorAll('.kpi b, .kp b, .mkpi b')].map((e) => [e.textContent, e.dataset.final || null])")
    rolled = [f for f in fin if f[1]]
    check(bool(rolled), f"count-up ran on the dashboard numbers ({len(rolled)} of {len(fin)})")
    check(all(t == f for t, f in rolled), f"count-up ends exactly at its text {[(t, f) for t, f in rolled if t != f][:3]}")
    check([t for t, _ in fin] == plain, f"numbers after count-up = numbers without motion {[t for t, _ in fin][:6]} vs {plain[:6]}")
    check(len(await pg.evaluate("window.__cu")) > len(rolled), "numbers changed while rolling up")
    money = [t for t, _ in fin if "$" in t]
    check(all(re.fullmatch(r"-?\$[\d,]+(\.\d\d)?|\$[\d.]+[kM]", t) for t in money), f"money text kept its format {money[:4]}")
    # menu groups fold, kept after reload; the open page's group never folds
    grp = pg.locator(".nav .ngroup", has_text="Money & materials")
    if await grp.count():
        await grp.click(); await pg.wait_for_timeout(400)
        check(await grp.get_attribute("aria-expanded") == "false" and "c" in (await pg.evaluate("document.evaluate(\"//button[contains(@class,'ngroup')][.//span[text()='Money & materials']]\", document, null, 9, null).singleNodeValue.nextElementSibling.className")).split(),
              "menu: tapping a group folds it")
        check("Money & materials" in (await pg.evaluate("localStorage.getItem('gid-navfold')") or ""), "menu: fold kept in gid-navfold")
        await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(300)
        check(await pg.locator(".nav .ngroup", has_text="Money & materials").get_attribute("aria-expanded") == "false", "menu: still folded after reload")
        await pg.goto("http://localhost/index.html#cost"); await pg.wait_for_timeout(500)
        check(await pg.locator(".nav .ngroup", has_text="Money & materials").get_attribute("aria-expanded") == "true", "menu: the open page's group is always open")
        await pg.locator(".nav .ngroup", has_text="Money & materials").click(); await pg.wait_for_timeout(300)
        check(await pg.locator(".nav .ngroup", has_text="Money & materials").get_attribute("aria-expanded") == "true", "menu: the open page's group does not fold")
        await pg.goto("http://localhost/index.html#home"); await pg.wait_for_timeout(400)
        await pg.locator(".nav .ngroup", has_text="Money & materials").click(); await pg.wait_for_timeout(300)
        check("Money & materials" not in (await pg.evaluate("localStorage.getItem('gid-navfold')") or ""), "menu: unfolding removes it from gid-navfold")
    else:
        check(False, "menu group 'Money & materials' found for s01")
    check(not errs, f"desktop motion: no page errors {errs[:3]}")
    await ctx.close()

    # ---------------- reduced motion: no html.anim even with GID_TEST_ANIM; plain automated browser: no html.anim
    ctx, pg, errs = await mkctx(b, phone=True, reduced_motion="reduce")
    await login(pg, "s03", "home"); await set_now(pg, "10:00", anim=True); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(300)
    check(await pg.evaluate("window.GID_TEST_ANIM === true && !document.documentElement.classList.contains('anim')"), "reduced motion: no html.anim")
    await pg.locator(".todo li").first.click() if await pg.locator(".todo li").count() else None
    await pg.wait_for_timeout(200); await close_modal(pg)
    check(await pg.evaluate("__qa.ghosts") == 0, "reduced motion: no closing picture")
    check(not errs, f"reduced motion: no page errors {errs[:3]}")
    await ctx.close()
    ctx, pg, errs = await mkctx(b)
    await login(pg, "s01", "home")
    check(not await pg.evaluate("document.documentElement.classList.contains('anim')"), "automated browser without GID_TEST_ANIM: no html.anim")
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for part in (greeting_and_card, info_button, animation):
            try:
                await part(b)
            except Exception as e:  # one broken part never hides the others
                check(False, f"{part.__name__} crashed: {str(e)[:300]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed. screenshots: {SHOTS}")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
