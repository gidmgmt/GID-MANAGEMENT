"""v62: a document file up to 500 MB goes straight to Google Drive in 8 MB pieces (resumable upload), with a progress bar."""
import asyncio, sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await new_context(b, viewport={"width": 1280, "height": 900}); pg = await ctx.new_page()
        puts, size = [], 20 * 1024 * 1024 + 12345
        state = {"fail_once": True}
        async def gsession(route):
            r = route.request; cr = r.headers.get("content-range", ""); puts.append(cr)
            if state["fail_once"] and len(puts) == 2:  # one piece fails with a server error: it is sent again
                state["fail_once"] = False; return await route.fulfill(status=503, body="busy")
            end = int(cr.split("-")[1].split("/")[0])
            if end + 1 >= size: return await route.fulfill(status=200, content_type="application/json", body=json.dumps({"id": "FILE123abc", "name": "x.pdf", "size": str(size)}))
            return await route.fulfill(status=308, headers={"range": f"bytes=0-{end}"}, body="")
        await pg.route("https://upload.example/session**", gsession)
        await login(pg, "s19", "docs")
        out = await pg.evaluate("""async (size) => {
          const calls = [], f = new File([new Uint8Array(size)], 'Big drawing set.pdf', { type: 'application/pdf' });
          const call = async (path, o) => { calls.push([path, JSON.parse(o.body)]); return path === '/upload-start' ? { ok: true, url: 'https://upload.example/session?id=1' } : { ok: true, ref: 'gd:' + JSON.parse(o.body).id }; };
          let seen = 0; const t = setInterval(() => { if (document.getElementById('upbar')) seen++; }, 20);
          const ref = await window.GID_TEST_UPLOAD(f, 'Big drawing set.pdf', 'DEMO-101/Drawings/2026-12', call); clearInterval(t);
          return { ref, calls, seen };
        }""", size)
        check(out["ref"] == "gd:FILE123abc", f"file reference returned ({out['ref']})")
        check(out["calls"][0][0] == "/upload-start" and out["calls"][0][1]["size"] == size and out["calls"][0][1]["folder"] == "DEMO-101/Drawings/2026-12", "upload session asked with size and folder")
        check(out["calls"][-1][0] == "/upload-done" and out["calls"][-1][1]["id"] == "FILE123abc", "upload finished and checked")
        ok = [c for c in puts]
        check(ok[0] == f"bytes 0-{8*1048576-1}/{size}" and ok[-1].endswith(f"-{size-1}/{size}"), f"8 MB pieces, last piece ends at the file end {ok}")
        check(len(ok) == 4 and ok[1] == ok[2], "a failed piece is sent again")
        check(out["seen"] > 0, "progress bar shown while uploading")
        await pg.wait_for_timeout(900)
        check(await pg.locator("#upbar").count() == 0, "progress bar goes away at the end")
        await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:", *fails, sep="\n  "); sys.exit(1)

asyncio.run(main())
