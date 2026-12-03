"""v31: PDF never finished on iPhone ("Making the PDF…", then nothing).
html2canvas copies the whole app into a hidden frame and waits for every picture in it, without a time limit.
iPhone Safari never loads lazy pictures there, so the wait never ended. This test copies that: a picture in the app
that never finishes loading. Checks, with an iPhone user agent:
  - the PDF still finishes and the save window appears,
  - each step is written to the activity log ("PDF check"), ending with the save window,
  - the PDF page looks exactly the same as when the whole app was copied (pixel check),
  - on a computer nothing is written to the activity log.
Run from the repo root:  GID_TEST_LIBS=... python3 tests/test_v31_pdf_hang.py
"""
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
# Compare the page drawn as now (only the page copied) with the page drawn the old way (whole app copied)
HOOK = r"""(() => { window.__diff = []; let real;
  Object.defineProperty(window, 'html2canvas', { configurable: true, get: () => real && (async (el, o) => {
    const now = await real(el, o);
    if (window.__compare) { const old = await real(el, Object.assign({}, o, { ignoreElements: undefined }));
      const a = now.getContext('2d').getImageData(0, 0, now.width, now.height).data, b = old.getContext('2d').getImageData(0, 0, old.width, old.height).data;
      let d = 0; if (a.length !== b.length) d = -1; else for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) d++;
      window.__diff.push(d); }
    return now; }), set: (v) => { real = v; } });
})();"""
STUCK = """() => { const i = document.createElement('img'); i.loading = 'lazy'; i.src = 'https://stuck.example.com/never.jpg'; i.style.cssText = 'width:40px;height:40px'; document.querySelector('.main').appendChild(i); }"""

async def run(b, iphone, compare=False):
    kw = dict(user_agent=IPHONE_UA) if iphone else {}
    ctx = await new_context(b, phone=iphone, **kw); pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    async def never(r):  # the picture that never finishes loading
        await asyncio.sleep(120)
    await ctx.route("https://stuck.example.com/**", never)
    await ctx.add_init_script(HOOK)
    await login(pg, "s01", "daily"); await pg.wait_for_timeout(600)
    if compare: await pg.evaluate("window.__compare = true")
    await pg.locator("table.list tbody tr, .cards .card, .list-cards > *").filter(has_text="DEMO-101").filter(has_text="End of day").first.click()
    await pg.wait_for_timeout(500)
    if not compare: await pg.evaluate(STUCK)
    await pg.locator("#modal .btn", has_text="PDF English").first.click()
    out = []
    try:
        await pg.wait_for_function("document.querySelector('#modal') && /ready|saved/i.test(document.querySelector('#modal').innerText) || !!document.querySelector('#modal iframe.pdf')", timeout=40000)
    except Exception:
        out.append("PDF did not finish within 40 s (it waits for the stuck picture)")
    await pg.wait_for_timeout(600)
    trace = await pg.evaluate("JSON.parse(localStorage.getItem('gid-demo-v6')).audit_log.filter((a) => a.action === 'PDF check').map((a) => a.summary)")
    if iphone:
        steps = [t.split(" ")[0] for t in trace]
        for want in ("1", "2", "3", "4", "5", "6"):
            if want not in steps: out.append("iPhone: step %s missing from the activity log (%s)" % (want, steps))
        if any(t.startswith("ERROR") for t in trace): out.append("iPhone: error recorded: " + str(trace))
    elif trace:
        out.append("computer: PDF steps were recorded (%d)" % len(trace))
    if compare:
        diff = await pg.evaluate("window.__diff")
        if not diff: out.append("no page compared")
        elif any(d != 0 for d in diff): out.append("PDF page looks different from before: %s differing pixels per page" % diff)
    out += ["page error: " + e for e in errs]
    await ctx.close(); return out

async def main():
    fails = 0
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name, iphone, cmp in (("iPhone, stuck picture in the app", True, False), ("computer, stuck picture in the app", False, False), ("computer, page looks the same as before (no stuck picture)", False, True)):
            iss = await run(b, iphone, cmp)
            print(("PASS" if not iss else "FAIL"), name, *(["\n    - " + i for i in iss] if iss else []))
            fails += bool(iss)
        await b.close()
    print("\n%d failing" % fails); sys.exit(1 if fails else 0)

asyncio.run(main())
