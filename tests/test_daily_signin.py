"""v33 (decided by Jack): sign in once. A sign-in no longer ends at 03:00; it lasts until the person signs out, the device
is signed out by the System Admin, or the server ends the session. New versions of the app load by themselves without
signing in again (version.json). Replaces the v23 "sign in every day" checks.
Passkey mode (local) and account mode (with a small fake of the Supabase library; nothing leaves this machine).
Run from the repo root:  python3 tests/test_daily_signin.py     (about 1 minute; exit code 1 if anything fails)"""
import asyncio, os, sys, json, re
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
import harness
from harness import new_context, login, remember_script, _pass_hash, WORKDAY_JS

SHOTS = os.environ.get("GID_SHOTS", "/tmp/gid-shots/v23")
os.makedirs(SHOTS, exist_ok=True)
YESTERDAY_JS = "new Date(Date.now()-27*3600000).toLocaleDateString('en-CA',{timeZone:'Asia/Phnom_Penh'})"
MSG = "Everyone signs in again each day after 3:00 am. Please sign in."

# Stand-in for supabase-js: tables come from seed(), inserts are kept in window.__inserts, rpc() posts to /rest/v1/rpc/<name>
FAKE_SUPA = r"""(function(){
  var DB=null; function db(){ if(!DB) DB=window.GID.seed(); return DB; }
  window.__inserts=[];
  function q(t){ var res={data:(db()[t]||[]).slice(),error:null,status:200};
    var p={select:function(){return p},limit:function(){return p},range:function(){return p},order:function(){return p},eq:function(){return p},neq:function(){return p},gt:function(){res.data=[];return p},
      insert:function(r){var l=Array.isArray(r)?r:[r]; window.__inserts.push([t,l]); res={data:l,error:null,status:201}; return p},update:function(){res={data:[],error:null,status:200};return p},delete:function(){return p},upsert:function(){return p},
      then:function(a,b){return Promise.resolve(res).then(a,b)}}; return p; }
  window.supabase={createClient:function(url,key){return {
    from:q, storage:{from:function(){return {upload:function(){return Promise.resolve({data:{},error:null})},getPublicUrl:function(){return {data:{publicUrl:""}}}}}},
    rpc:function(n,a){ if(!/^gid_/.test(n)) return Promise.resolve({data:null,error:{message:"x"},status:404});
      return fetch(url+"/rest/v1/rpc/"+n,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(a)})
      .then(function(r){return r.json().then(function(j){return r.ok?{data:j,error:null,status:r.status}:{data:null,error:j,status:r.status}})},function(e){return {data:null,error:{message:String(e)},status:0}}); }
  };}};
})();"""
STATE = {"session": {"ok": True, "staff_id": "s07", "name": "Se Sothavan", "account_id": "a1", "login": "012345678", "must_change_password": False}}
CALLS = []


async def acct_route(r):
    u = r.request.url
    if "supabase-js" in u:
        return await r.fulfill(body=FAKE_SUPA, content_type="text/javascript")
    if u.endswith("/config.js") or "/config.js?" in u:
        return await r.fulfill(body='window.GID_CONFIG={SUPABASE_URL:"https://abcdefghijk.supabase.co",SUPABASE_ANON_KEY:"anon"};', content_type="text/javascript")
    if "/rest/v1/rpc/" in u:
        n = u.split("/rest/v1/rpc/")[1]; CALLS.append(n)
        d = {"gid_sign_in": {"ok": True, "token": "T2", "staff_id": "s07", "name": "Se Sothavan", "must_change_password": False},
             "gid_session": STATE["session"], "gid_sign_out": {"ok": True}}.get(n, {"ok": False, "error": "server"})
        return await r.fulfill(body=json.dumps(d), content_type="application/json")
    if "supabase.co" in u:
        return await r.fulfill(body="[]", content_type="application/json")
    return await harness.route(r)

OUTBOX_ITEM = {"qid": "q1", "t": "daily_reports", "row": {"id": "dr-offline-1", "kind": "Site", "project_id": "p1", "author_id": "s07", "session": "Morning", "manpower": 5, "work_done": "Queued while offline"},
               "photos": [], "summary": "Morning report P1", "at": "2026-11-25T01:00:00.000Z", "by": "s07", "label": "Morning report P1"}


async def main():
    out = []
    ok = lambda k, v: out.append((k, bool(v)))
    async with async_playwright() as p:
        b = await p.chromium.launch()
        errs = []

        # ---- passkey mode (demo): a passkey entered yesterday still opens the app today ----
        ctx = await new_context(b, remembered_device=False)
        await ctx.add_init_script(remember_script(YESTERDAY_JS))
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("http://localhost/index.html"); await pg.wait_for_selector(".rail", timeout=10000)
        ok("passkey from yesterday: app opens, no sign-in screen", await pg.locator(".rail").count() == 1)
        ok("no 'Signed in until' line any more", await pg.locator(".rail-until").count() == 0)
        # the day changes while the app is open: still signed in
        await pg.evaluate(f"localStorage.setItem('gid-pass-day', {YESTERDAY_JS}); document.dispatchEvent(new Event('visibilitychange'))")
        await pg.wait_for_timeout(1500)
        ok("day changes while open: still signed in", await pg.locator(".rail").count() == 1 and await pg.locator("#gate:not([hidden])").count() == 0)
        await ctx.close()

        # ---- account mode ----
        async def acct_ctx(init):
            c = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, timezone_id="Asia/Phnom_Penh")
            await c.route("**/*", acct_route)
            await c.add_init_script("if(!sessionStorage.getItem('t-init')){sessionStorage.setItem('t-init','1');" + init + "}")
            return c
        CALLS.clear()
        ctx = await acct_ctx(f"localStorage.setItem('gid-session','T1');localStorage.setItem('gid-session-day',{YESTERDAY_JS});localStorage.setItem('gid-outbox',JSON.stringify([{json.dumps(OUTBOX_ITEM)}]));")
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("http://localhost/index.html"); await pg.wait_for_selector(".rail", timeout=10000)
        ok("account signed in yesterday: app opens without signing in", await pg.locator(".rail").count() == 1)
        ok("account: the sign-in is kept", await pg.evaluate("localStorage.getItem('gid-session')") == "T1")
        ok("account: not signed out on the server", "gid_sign_out" not in CALLS)
        await pg.wait_for_timeout(3500)
        sent = await pg.evaluate("window.__inserts.some(x => x[0]==='daily_reports' && x[1].some(r => r.id==='dr-offline-1'))")
        ok("account: a report waiting on the phone is sent", sent)
        await pg.click("#who"); await pg.wait_for_selector("#modal")
        ok("My account: no 'Signed in until' line", await pg.locator("#modal .acct-until").count() == 0)
        await ctx.close()

        # the server can still end a session (device signed out, account disabled): sign-in screen
        STATE["session"] = {"ok": False, "error": "no_session"}
        ctx = await acct_ctx("localStorage.setItem('gid-session','T1');")
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("http://localhost/index.html"); await pg.wait_for_selector("#gin", timeout=10000)
        ok("session ended by the System Admin: sign-in screen", await pg.locator("#gin").is_visible())
        await ctx.close()
        STATE["session"] = {"ok": True, "staff_id": "s07", "name": "Se Sothavan", "account_id": "a1", "login": "012345678", "must_change_password": False}

        # ---- updates load by themselves, without signing in again ----
        VER = {"v": open(os.path.join(os.path.dirname(__file__), "..", "version.json")).read().split('"v":"')[1].split('"')[0]}
        async def ver_route(r):
            if "/version.json" in r.request.url: return await r.fulfill(body=json.dumps(VER), content_type="application/json")
            return await acct_route(r)
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, timezone_id="Asia/Phnom_Penh")
        await ctx.route("**/*", ver_route)
        await ctx.add_init_script("if(!sessionStorage.getItem('t-init')){sessionStorage.setItem('t-init','1');localStorage.setItem('gid-session','T1');}")
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("http://localhost/index.html"); await pg.wait_for_selector(".rail", timeout=10000)
        # a window is open: the update waits
        await pg.locator(".main .btn.primary", has_text="New request").first.click(); await pg.wait_for_selector("#modal")
        VER["v"] = "999"
        await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(1500)
        ok("update waits while a window is open", "v=999" not in pg.url and await pg.locator("#modal").count() == 1)
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        if await pg.locator("#modal").count(): await pg.keyboard.press("Escape")
        await pg.wait_for_url("**v=999**", timeout=25000)
        await pg.wait_for_selector(".rail", timeout=10000)
        ok("after the window closes: the new version loads", "v=999" in pg.url)
        ok("still signed in after the update (no sign-in screen)", await pg.locator(".rail").count() == 1 and await pg.evaluate("localStorage.getItem('gid-session')") == "T1")
        await ctx.close()
        ok("no page errors", not errs)
        await b.close()
    bad = 0
    for k, v in out:
        print(("OK   " if v else "FAIL ") + k)
        bad += not v
    if errs: print(errs[:5])
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    asyncio.run(main())
