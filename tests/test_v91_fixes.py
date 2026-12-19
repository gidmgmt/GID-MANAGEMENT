"""v91 fix round: swipe-to-approve limits, stale swipe confirm, Procurement Confirm guard, closing picture safety, pull-to-refresh offline.
Run from the repo root:  python3 tests/test_v91_fixes.py   (exit code 1 if anything fails)
Local mode only (tests/harness.py). Screenshots go to $GID_SHOTS (default /tmp/gid-shots/v91fix), never into the repository.

(a) Finance (Mark paid), Procurement and Store rows have no data-swipe (My work and Requests > Waiting for my approval); PM/QS/MD rows do.
(b) swipe confirm refuses when the request's step changed while the confirm was open: toast, nothing recorded.
(c) Procurement "Check stock and order" Confirm tapped 3 times fast: exactly 1 PO and 1 history entry.
(d) closing picture (.mghost, motion on): no iframe/video, password and code inputs empty.
(e) pull-to-refresh offline: toast, no crash; Khmer dark toast in Khmer."""
import asyncio, os, re, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

SHOTS = os.environ.get("GID_SHOTS", "/tmp/gid-shots/v91fix")
os.makedirs(SHOTS, exist_ok=True)
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
passes, fails = 0, []


def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)


# every toast text and every closing picture, recorded the moment it appears
WATCH = """(() => { window.__t = []; window.__g = [];
  const go = () => new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType !== 1) return;
    if (n.classList.contains('toast')) window.__t.push(n.textContent);
    if (n.classList.contains('mghost')) window.__g.push({ frames: n.querySelectorAll('iframe, video, audio, object, embed').length,
      vals: [...n.querySelectorAll('input, textarea')].map((i) => [i.type, i.value, i.getAttribute('value') || '']), html: n.outerHTML }); })))
    .observe(document.documentElement, { childList: true, subtree: true });
  if (document.documentElement) go(); else document.addEventListener('DOMContentLoaded', go);
  try { if (localStorage.getItem('qa-anim') === '1') window.GID_TEST_ANIM = true; } catch (e) {} })()"""


async def mkctx(b, phone=False, **kw):
    if phone: kw.setdefault("has_touch", True); kw.setdefault("is_mobile", True)
    ctx = await new_context(b, phone=phone, **kw)
    await ctx.add_init_script(WATCH)
    pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    return ctx, pg, errs


SWIPE = """([sel, dx]) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); const y = r.top + r.height / 2, x0 = r.left + r.width / 2;
  const mk = (type, x) => { const t = new Touch({ identifier: 7, target: el, clientX: x, clientY: y }); const end = type === 'touchend';
    el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: end ? [] : [t], targetTouches: end ? [] : [t], changedTouches: [t] })); };
  mk('touchstart', x0); for (let k = 1; k <= 6; k++) mk('touchmove', x0 + Math.sign(dx) * k * Math.abs(dx) / 6); mk('touchend', x0 + dx); return true; }"""

PULL = """(dy) => { const el = document.querySelector('.main h1') || document.querySelector('.main'); const r = el.getBoundingClientRect(); const x = r.left + 40, y0 = r.top + 10;
  const mk = (type, y) => { const t = new Touch({ identifier: 9, target: el, clientX: x, clientY: y }); const end = type === 'touchend';
    el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: end ? [] : [t], targetTouches: end ? [] : [t], changedTouches: [t] })); };
  mk('touchstart', y0); for (let k = 1; k <= 8; k++) mk('touchmove', y0 + k * dy / 8); mk('touchend', y0 + dy); return true; }"""

# QA requests on project p1 (PM s03), requester s07, one per step kind
SEED = """() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); const now = new Date().toISOString();
  const S = (role, label) => ({ role, label });
  const item = [{ item_id: '', name: 'QA bolts M12', unit: 'box', qty: 5, unit_cost: 10 }];
  const mk = (id, type, steps, at, amount) => ({ id, ref_no: 'REQ-97' + id.slice(-2), type, project_id: 'p1', requester_id: 's07', title: 'QA ' + id, details: '', amount, leave_days: 0,
    needed_by: '', status: 'Pending', step_index: at, steps, items: type === 'Payment' ? [] : JSON.parse(JSON.stringify(item)), photos: [],
    history: [{ at: now, by: 's07', action: 'Submitted', note: '' }].concat(Array.from({ length: at }, () => ({ at: now, by: 's01', action: 'Approved', note: '' }))), created_at: now });
  const full = [S('PM', 'Project Manager approves'), S('QS', 'QS checks budget'), S('MD', 'MD approves (USD 500 or more)'), S('PROC', 'Procurement issues PO')];
  d.requests = d.requests.filter((r) => !String(r.id).startsWith('qa-'));
  d.requests.push(mk('qa-pm01', 'Material', full, 0, 50), mk('qa-pm02', 'Material', full, 0, 50), mk('qa-qs03', 'Material', full, 1, 50), mk('qa-md04', 'Material', full, 2, 600),
    mk('qa-pr05', 'Material', full, 3, 50), mk('qa-pr06', 'Material', full, 3, 50), mk('qa-st07', 'Material', [S('PM', 'Project Manager approves'), S('STORE', 'Store releases stock to site')], 1, 50),
    mk('qa-fn08', 'Payment', [S('PM', 'Project Manager approves'), S('QS', 'QS checks budget'), S('MD', 'MD approves'), S('FIN', 'Finance pays')], 3, 700));
  localStorage.setItem('gid-demo-v6', JSON.stringify(d));
  const qs = d.project_members.filter((m) => m.project_id === 'p1').map((m) => d.staff.find((s) => s.id === m.staff_id)).filter((s) => s && String(s.groups).split(',').includes('QS')).map((s) => s.id);
  return qs; }"""


async def req(pg, rid):
    return await pg.evaluate(f"(() => {{ const r = {DB}.requests.find((x) => x.id === '{rid}'); return {{ status: r.status, step: r.step_index, hist: (r.history || []).length, proc: r.proc_status || '' }}; }})()")


async def rows_mywork(pg):
    return await pg.evaluate("""() => [...document.querySelectorAll('.todo li')].map((li) => [li.textContent, li.dataset.swipe || ''])""")


async def rows_requests(pg):
    await pg.locator(".main .tabs .tab", has_text="Waiting for my approval").first.click(); await pg.wait_for_timeout(400)
    return await pg.evaluate("""() => [...document.querySelectorAll('.main table.list tbody tr')].map((tr) => [tr.textContent, tr.dataset.swipe || ''])""")


def swipe_of(rows, ref):
    """'' when the row exists without data-swipe, the id when it has one, None when the row is not there"""
    for t, s in rows:
        if ref in t: return s
    return None


async def part_a(b):
    for phone in (True, False):
        scr = "phone" if phone else "desktop"
        ctx, pg, errs = await mkctx(b, phone=phone)
        await login(pg, "s01", "home"); qs = await pg.evaluate(SEED)
        qs_user = qs[0] if qs else "s31"
        cases = [("s03", "REQ-9701", True, "PM"), ("s03", "REQ-9702", True, "PM"), (qs_user, "REQ-9703", True, "QS"), ("s01", "REQ-9704", True, "MD"),
                 ("s39", "REQ-9705", False, "Procurement"), ("s39", "REQ-9707", False, "Store"), ("s34", "REQ-9708", False, "Finance (Mark paid)"), ("s36", "REQ-9708", False, "Finance (Mark paid)")]
        for who, ref, want, label in cases:
            await login(pg, who, "home")
            s = swipe_of(await rows_mywork(pg), ref)
            check(s is not None and (bool(s) == want), f"{scr} My work {who} {label} {ref}: {'has' if want else 'no'} data-swipe (got {s!r})")
            await login(pg, who, "requests")
            s = swipe_of(await rows_requests(pg), ref)
            check(s is not None and (bool(s) == want), f"{scr} Requests > Waiting for my approval {who} {label} {ref}: {'has' if want else 'no'} data-swipe (got {s!r})")
            if not want and s and phone and label == "Procurement":
                await pg.screenshot(path=os.path.join(SHOTS, "a-proc-row-swipe-p.png"))
        # a role with no approvals: s07 (requester) sees no swipe rows anywhere
        await login(pg, "s07", "home")
        check(not any(s for _, s in await rows_mywork(pg)), f"{scr} requester s07: no swipe rows on My work")
        if phone:
            # behaviour even if a swipe row exists: swiping a Procurement row must never ask "Approve ...?", only open the request
            await login(pg, "s39", "requests"); await rows_requests(pg)
            before = await req(pg, "qa-pr05")
            sel = '.main table.list tbody tr[data-swipe="qa-pr05"]'
            if await pg.locator(sel).count():
                await pg.evaluate(SWIPE, [sel, 150]); await pg.wait_for_timeout(600)
                title = await pg.inner_text("#modal h3") if await pg.locator("#modal h3").count() else ""
                check(not title.startswith("Approve "), f"phone s39 swipe on Procurement row: no 'Approve ?' confirm ({title!r})")
                check(await req(pg, "qa-pr05") == before, "phone s39 swipe on Procurement row: nothing decided")
        check(not errs, f"{scr} (a): no page errors {errs[:3]}")
        await ctx.close()


async def part_b(b):
    ctx, pg, errs = await mkctx(b, phone=True)
    await login(pg, "s01", "home"); await pg.evaluate(SEED)
    await login(pg, "s03", "home")
    for rid, how in (("qa-pm01", "approved by someone else (step +1)"), ("qa-pm02", "sent back to the same step index but other role")):
        sel = f'.todo li[data-swipe="{rid}"]'
        if not await pg.locator(sel).count():
            check(False, f"(b) s03 has a swipe row for {rid}"); continue
        await pg.evaluate(SWIPE, [sel, 150]); await pg.wait_for_selector("#mform")
        title = await pg.inner_text("#modal h3")
        check(title.startswith("Approve "), f"(b) {rid}: swipe opens the confirm ({title!r})")
        await pg.fill("#mform textarea[name=note]", "QA stale")
        # change the request in the app's store while the confirm is open (like news from another phone)
        changed = await pg.evaluate("""([rid, how]) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); const r = d.requests.find((x) => x.id === rid);
          if (how === 0) { r.step_index = 1; r.history.push({ at: new Date().toISOString(), by: 's01', action: 'Approved', note: 'MD' }); }
          else { r.steps = [{ role: 'QS', label: 'QS checks budget' }].concat(r.steps.slice(1)); }
          const v = JSON.stringify(d); localStorage.setItem('gid-demo-v6', v);
          window.dispatchEvent(new StorageEvent('storage', { key: 'gid-demo-v6', newValue: v })); return { step: r.step_index, hist: r.history.length }; }""",
                                      [rid, 0 if "+1" in how else 1])
        n0 = len(await pg.evaluate("__t"))
        await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(1200)
        after = await req(pg, rid)
        toasts = (await pg.evaluate("__t"))[n0:]
        check(any("This request changed. Open it to check." in t for t in toasts), f"(b) {rid} {how}: toast 'This request changed. Open it to check.' ({toasts})")
        check(after["hist"] == changed["hist"] and after["step"] == changed["step"] and after["status"] == "Pending", f"(b) {rid} {how}: no decision recorded {changed} -> {after}")
        check(await pg.locator("#modal").count() == 0, f"(b) {rid}: confirm closed")
        await pg.screenshot(path=os.path.join(SHOTS, f"b-stale-{rid}-p.png"))
        await login(pg, "s03", "home")
    # Khmer dark: the same refusal shows in Khmer
    await pg.evaluate(SEED)
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(500)
    sel = '.todo li[data-swipe="qa-pm01"]'
    if await pg.locator(sel).count():
        await pg.evaluate(SWIPE, [sel, 150]); await pg.wait_for_selector("#mform")
        await pg.evaluate("""() => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); const r = d.requests.find((x) => x.id === 'qa-pm01'); r.step_index = 1;
          const v = JSON.stringify(d); localStorage.setItem('gid-demo-v6', v); window.dispatchEvent(new StorageEvent('storage', { key: 'gid-demo-v6', newValue: v })); }""")
        await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500)
        txt = await pg.evaluate("[...document.querySelectorAll('#toasts .toast')].map((t) => t.innerText).join(' | ')")
        check("សំណើនេះបានផ្លាស់ប្តូរ" in txt and not re.search(r"[A-Za-z]{3,}", txt), f"(b) Khmer dark: refusal toast in Khmer ({txt!r})")
        await pg.screenshot(path=os.path.join(SHOTS, "b-stale-km-dark-p.png"))
    else:
        check(False, "(b) Khmer dark: s03 swipe row found")
    check(not errs, f"(b): no page errors {errs[:3]}")
    await ctx.close()


async def part_c(b):
    for phone in (False, True):
        scr = "phone" if phone else "desktop"
        ctx, pg, errs = await mkctx(b, phone=phone)
        await login(pg, "s01", "home"); await pg.evaluate(SEED)
        for rid, ref, how in (("qa-pr05", "REQ-9705", "js"), ("qa-pr06", "REQ-9706", "mouse")):
            await login(pg, "s39", "requests"); await rows_requests(pg)
            before = await req(pg, rid)
            po0 = await pg.evaluate(f"{DB}.purchase_orders.filter((p) => p.request_id === '{rid}').length")
            await pg.locator(".main table.list tbody tr", has_text=ref).first.click(); await pg.wait_for_selector("#modal")
            await pg.locator("#modal .btn", has_text="Check stock and order").click(); await pg.wait_for_timeout(400)
            btn = pg.locator("#modal .form-actions .btn.primary", has_text="Confirm")
            if how == "js":   # three taps in the same moment
                await pg.evaluate("() => { const b = [...document.querySelectorAll('#modal .form-actions .btn.primary')].find((x) => /Confirm/.test(x.textContent)); b.click(); b.click(); b.click(); }")
            else:
                await btn.click(click_count=3, delay=20)
            await pg.wait_for_timeout(1800)
            after = await req(pg, rid)
            po = await pg.evaluate(f"{DB}.purchase_orders.filter((p) => p.request_id === '{rid}').length")
            check(po - po0 == 1, f"{scr} (c) {ref} Confirm x3 ({how}): exactly 1 PO (made {po - po0})")
            check(after["hist"] == before["hist"] + 1 and after["step"] == before["step"] + 1 and after["status"] == "Approved", f"{scr} (c) {ref} Confirm x3 ({how}): one history entry {before} -> {after}")
            check(after["proc"] == "Ordered", f"{scr} (c) {ref}: proc_status Ordered ({after['proc']!r})")
            await pg.screenshot(path=os.path.join(SHOTS, f"c-proc-{how}-{'p' if phone else 'd'}.png"))
        # QS s31 (may do the Procurement step, v51) cannot... (rule check only): a PM s03 has no Check stock and order on a PROC-step request
        await pg.evaluate(SEED); await login(pg, "s03", "requests")
        await pg.locator(".main .tabs .tab", has_text="All requests").first.click() if await pg.locator(".main .tabs .tab", has_text="All requests").count() else None
        await pg.wait_for_timeout(300)
        r = pg.locator(".main table.list tbody tr", has_text="REQ-9705")
        if await r.count():
            await r.first.click(); await pg.wait_for_selector("#modal")
            check(await pg.locator("#modal .btn", has_text="Check stock and order").count() == 0, f"{scr} (c) PM s03: no 'Check stock and order' on a Procurement step")
        else:
            check(True, f"{scr} (c) PM s03 does not list REQ-9705 to act on")
        check(not errs, f"{scr} (c): no page errors {errs[:3]}")
        await ctx.close()


SECRET = "Qa-Secret-9137"


async def part_d(b):
    for phone in (True, False):
        scr = "phone" if phone else "desktop"
        ctx, pg, errs = await mkctx(b, phone=phone)
        await login(pg, "s01", "home"); await pg.evaluate(SEED)
        await pg.evaluate("localStorage.setItem('qa-anim', '1')"); await login(pg, "s03", "home"); await pg.wait_for_timeout(300)
        check(await pg.evaluate("window.GID_TEST_ANIM === true && document.documentElement.classList.contains('anim')"), f"{scr} (d) motion on")
        # a request window: add a PDF frame, a video and secret fields, then close with ×
        await pg.locator(".todo li", has_text="REQ-9701").first.click(); await pg.wait_for_selector("#modal .modal")
        await pg.evaluate(f"""() => {{ const w = document.querySelector('#modal .modal-body') || document.querySelector('#modal .modal');
          w.insertAdjacentHTML('beforeend', '<iframe class="pdf" src="about:blank" title="PDF preview"></iframe><video src=""></video>'
            + '<input type="password" id="cp0" value="{SECRET}"><input type="text" name="otp_code" value="{SECRET}"><input type="text" name="token" value="{SECRET}"><input type="text" name="plain" value="keep-me">');
          w.querySelectorAll('input').forEach((i) => {{ if (i.value === '{SECRET}' || i.getAttribute('value') === '{SECRET}') i.value = '{SECRET}'; }}); }}""")
        g0 = len(await pg.evaluate("__g"))
        await pg.locator("#modal .modal-head .x").click(); await pg.wait_for_timeout(400)
        gs = (await pg.evaluate("__g"))[g0:]
        check(len(gs) >= 1, f"{scr} (d) closing picture shown ({len(gs)})")
        for g in gs[:1]:
            check(g["frames"] == 0, f"{scr} (d) closing picture has no iframe/video ({g['frames']})")
            check(SECRET not in g["html"] and not any(SECRET in (v or "") or SECRET in (a or "") for _, v, a in g["vals"]), f"{scr} (d) password / code / token fields empty in the closing picture")
            check(any(v == "keep-me" for _, v, _a in g["vals"]), f"{scr} (d) a plain field keeps its look in the picture")
        check(await pg.locator(".mghost").count() == 0 and await pg.locator("#modal").count() == 0, f"{scr} (d) nothing left after closing")
        # a real form with typed text closed by Cancel: the picture shows it, nothing named or clickable inside
        await login(pg, "s03", "home")
        await pg.locator(".todo li", has_text="REQ-9702").first.click(); await pg.wait_for_selector("#modal")
        await pg.locator("#modal .btn", has_text=re.compile(r"^Reject$")).click(); await pg.wait_for_selector("#mform")
        await pg.fill("#mform textarea[name=note]", "qa typed"); g0 = len(await pg.evaluate("__g"))
        await pg.locator("#modal .btn", has_text="Cancel").click(); await pg.wait_for_timeout(400)
        gs = (await pg.evaluate("__g"))[g0:]
        check(all(' id="' not in g["html"].split(">", 1)[1] and "data-act=" not in g["html"] and ' name="' not in g["html"] for g in gs),
              f"{scr} (d) closing picture of the Reject form carries no ids / names / handlers ({len(gs)})")
        while await pg.locator("#modal").count():
            await pg.locator("#modal .modal-head .x").first.click(); await pg.wait_for_timeout(350)
        check(not errs, f"{scr} (d): no page errors {errs[:3]}")
        await ctx.close()


async def part_e(b):
    ctx, pg, errs = await mkctx(b, phone=True)
    await login(pg, "s07", "home")
    await ctx.set_offline(True); await pg.wait_for_timeout(200)
    check(await pg.evaluate("navigator.onLine === false"), "(e) phone offline")
    n0 = len(await pg.evaluate("__t"))
    await pg.evaluate(PULL, 260); await pg.wait_for_timeout(700)
    toasts = (await pg.evaluate("__t"))[n0:]
    check(any("Could not load the newest data" in t for t in toasts), f"(e) pull offline: toast ({toasts})")
    check(await pg.locator(".rail").count() == 1 and await pg.locator(".main h1").count() >= 1, "(e) pull offline: page still there")
    check(await pg.evaluate("(() => { const p = document.getElementById('ptr'); return !p || !p.classList.contains('spin'); })()"), "(e) pull offline: spinner not left spinning")
    await pg.screenshot(path=os.path.join(SHOTS, "e-pull-offline-p.png"))
    # pull again many times offline: still fine
    for _ in range(3): await pg.evaluate(PULL, 260); await pg.wait_for_timeout(200)
    check(not errs, f"(e) repeated offline pulls: no page errors {errs[:3]}")
    # Khmer dark offline toast
    await ctx.set_offline(False)
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(500)
    await ctx.set_offline(True); await pg.wait_for_timeout(200)
    await pg.evaluate(PULL, 260); await pg.wait_for_timeout(400)
    txt = await pg.evaluate("[...document.querySelectorAll('#toasts .toast')].map((t) => t.innerText).join(' | ')")
    check("មិនអាចផ្ទុកទិន្នន័យថ្មីបានទេ" in txt and not re.search(r"[A-Za-z]{3,}", txt), f"(e) Khmer dark: offline toast in Khmer ({txt!r})")
    await pg.screenshot(path=os.path.join(SHOTS, "e-pull-offline-km-dark-p.png"))
    # back online: a pull works (local mode redraws), no error toast
    await ctx.set_offline(False); await pg.wait_for_timeout(200)
    n0 = len(await pg.evaluate("__t"))
    await pg.evaluate(PULL, 260); await pg.wait_for_timeout(900)
    check(not any("Could not load" in t or "មិនអាច" in t for t in (await pg.evaluate("__t"))[n0:]), "(e) pull online: no error toast")
    check(await pg.locator(".rail").count() == 1, "(e) pull online: page still there")
    # desktop: no pull-to-refresh at all
    ctx2, pg2, errs2 = await mkctx(b)
    await login(pg2, "s07", "home"); await ctx2.set_offline(True)
    await pg2.evaluate(PULL, 260); await pg2.wait_for_timeout(500)
    check(not any("Could not load" in t for t in await pg2.evaluate("__t")), "(e) desktop: no pull-to-refresh")
    check(not errs and not errs2, f"(e): no page errors {(errs + errs2)[:3]}")
    await ctx2.close(); await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for part in (part_a, part_b, part_c, part_d, part_e):
            try:
                await part(b)
            except Exception as e:  # one broken part never hides the others
                check(False, f"{part.__name__} crashed: {str(e)[:300]}")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed. screenshots: {SHOTS}")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
