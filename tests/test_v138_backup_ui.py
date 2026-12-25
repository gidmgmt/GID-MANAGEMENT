"""v138: Settings → Backup: make the recovery key, turn on, back up now, test a copy. Fake server only.
python3 tests/test_v138_backup_ui.py      (SHOTS=<folder> also saves pictures)"""
import asyncio, json, os, re, subprocess, sys, tempfile
from datetime import datetime, timedelta, timezone
sys.path.insert(0, os.path.dirname(__file__))
import test_v133_app_signin as T
from playwright.async_api import async_playwright
ok, said, CALLS, BASE, APP = T.ok, T.said, T.CALLS, T.BASE, T.APP
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..")); TMP = tempfile.mkdtemp()
iso = lambda h: (datetime.now(timezone.utc) - timedelta(hours=h)).isoformat()
OFF = {"ok": True, "on": False, "can_key": True, "last_ok": None, "list": []}
def ON(k, last=5): return {"ok": True, "on": True, "can_key": True, "key_id": k, "key_by": "s33", "key_at": iso(30), "last_ok": iso(last), "list": [
    {"kind": "night", "started_at": iso(last), "finished_at": iso(last), "ok": True, "bytes": 1300000, "rows_n": 9000, "telegram": True}, {"kind": "night", "started_at": iso(last + 24), "finished_at": iso(last + 24), "ok": False, "note": "Google Drive is not connected."}]}


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []

        async def page(staff="s33", lang=None, w=1280, h=900):
            me = dict(T.OK, staff_id=staff); BASE.update(gid_sign_in=me, gid_session=dict({k: v for k, v in me.items() if k != "token"}, account_id="a1", login="012345678"))
            ctx = await b.new_context(viewport={"width": w, "height": h}, timezone_id="Asia/Phnom_Penh", device_scale_factor=2, accept_downloads=True); await ctx.route("**/*", T.route)
            await ctx.add_init_script("window.GID_MEDAL_START='2999-01-01';" + ("try{localStorage.setItem('gid-ui', JSON.stringify({lang:'%s'}))}catch(e){}" % lang if lang else ""))
            pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); CALLS.clear(); await pg.goto(APP); await pg.wait_for_selector("#gin")
            await pg.fill("#li", "012345678"); await pg.click("#gin .gate-go"); await pg.fill("#lp", "Pass1234"); await pg.click("#gin .gate-go"); await pg.wait_for_selector("#who", state="attached", timeout=15000)
            await pg.evaluate("location.hash = '#admin/backup'"); await pg.wait_for_timeout(1200); return ctx, pg

        async def shot(pg, n):
            if os.environ.get("SHOTS"): await pg.wait_for_timeout(400); await pg.screenshot(path=os.path.join(os.environ["SHOTS"], n + ".png"))

        BASE["gid_backup_status"] = OFF; ctx, pg = await page(); t = await pg.inner_text(".bkcard")
        ok("not on yet: says so", "not on yet" in t and "Back up now" not in t, t); await shot(pg, "backup-off")
        await pg.click(".bkcard button:text('Make the recovery key')"); await pg.wait_for_selector("#bk-save"); await shot(pg, "backup-key")
        async with pg.expect_download() as d: await pg.click("#bk-save")
        f = await d.value; kf = os.path.join(TMP, f.suggested_filename); await f.save_as(kf); txt = open(kf).read(); kid = re.search(r"KEY ([0-9A-F]{8})", txt).group(1)
        ok("the key file is saved", f.suggested_filename == "GID-recovery-key-%s.txt" % kid and "two USB" in txt)
        await pg.fill("[name=bkp]", "Pass1234"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(300)
        ok("not turned on before the file was chosen", not said("gid_backup_set_key") and await pg.is_visible("#bk-save"))
        other = os.path.join(TMP, "other.txt"); subprocess.run(["node", "--input-type=module", "-e", 'import "%s/supabase/functions/gid-backup/pack.js"; import fs from "node:fs"; fs.writeFileSync(process.argv[1], GID_PACK.keyFile(await GID_PACK.makeKey(), "x"))' % ROOT, other], check=True)
        await pg.set_input_files("#bk-file", other); await pg.wait_for_selector("#bk-ok.bad-t"); ok("another key file is refused", "not the key file" in await pg.inner_text("#bk-ok"))
        await pg.set_input_files("#bk-file", kf); await pg.wait_for_selector("#bk-ok.ok-t")
        BASE["gid_backup_set_key"] = {"ok": False, "error": "wrong"}; await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(400); ok("wrong password: the window stays", await pg.is_visible("#bk-save"))
        BASE["gid_backup_set_key"] = {"ok": True}; BASE["gid_backup_status"] = ON(kid); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("text=Last good copy", timeout=9000)
        sent = said("gid_backup_set_key")[-1]; pub = sent["p_public"]
        body = "".join(re.search(r"KEY-----(.+?)-----END", txt, re.S).group(1).split())
        ok("only the public half leaves the browser", sent["p_id"] == kid and 500 < len(pub) < 800 and body[:60] not in json.dumps(CALLS) and body[200:260] not in json.dumps(CALLS))
        ok("the secret half is not kept in the browser", body[200:260] not in await pg.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)"))
        t = await pg.inner_text(".bkcard"); ok("shows the last copy, the key and a failed night", kid in t and "1.2 MB" in t and "Failed" in t and "not connected" in t, t); await shot(pg, "backup-on")
        BASE["gid_backup_now"] = {"ok": False, "error": "wait"}; await pg.click(".bkcard button:text('Back up now')"); await pg.wait_for_timeout(400); ok("back up now", len(said("gid_backup_now")) == 1)
        bak = os.path.join(TMP, "GID-backup-2026-12-26-0200.gidbak")
        subprocess.run(["node", "--input-type=module", "-e", 'import "%s/supabase/functions/gid-backup/pack.js"; import fs from "node:fs"; const A = process.argv.slice(1); fs.writeFileSync(A[0], await GID_PACK.lock({ made: "2026-12-25T19:00:00Z", tables: { "public.projects": { n: 2, pages: ["[]"] }, "public.staff": { n: 46, pages: ["[]"] } } }, A[1], A[2]))' % ROOT, bak, pub, kid], check=True)
        await pg.click(".bkcard button:text('Test a copy')"); await pg.set_input_files("#bk-a", bak); await pg.set_input_files("#bk-b", other); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(500)
        ok("a copy does not open with another key", await pg.is_visible("#bk-a")); await pg.set_input_files("#bk-b", kf); await pg.click("#mform button[type=submit]"); await pg.wait_for_selector("text=The copy opens"); t = await pg.inner_text("#modal")
        ok("a copy opens with the key", "46" in t and "48" in t and "26 Dec 26" in t, t); await shot(pg, "backup-test"); await ctx.close()

        BASE["gid_backup_status"] = dict(ON("ABCDEF12"), can_key=False); ctx, pg = await page("s30"); t = await pg.inner_text(".bkcard"); ok("backup admin: sees it, cannot make a key", "Back up now" in t and "recovery key" in t and "Make a new" not in t, t); await ctx.close()
        for st in ("s13", "s35"): ctx, pg = await page(st); ok("%s: no Backup page" % st, not await pg.locator(".bkcard").count() and not said("gid_backup_status")); await ctx.close()
        BASE["gid_backup_status"] = ON("ABCDEF12"); ctx, pg = await page(lang="km", w=390, h=844); t = await pg.inner_text(".bkcard"); left = re.findall(r"[A-Za-z]{4,}", re.sub(r"Google Drive( is not connected)?|Telegram|ABCDEF12|Hang Sokpanha", "", t))
        if left: print(t)
        ok("Khmer: nothing left in English, fits a phone", not left and await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), left); await shot(pg, "backup-km"); await ctx.close()
        ok("no page errors", not errs, errs); await b.close()
    print("\n%d failed" % len(T.fails) if T.fails else "\nall passed"); sys.exit(1 if T.fails else 0)

asyncio.run(main())
