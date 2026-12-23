"""v116 (asked by Jack): the GID web app inside GID's own Android app 3.0 (window.GIDNative stand-in), on the v112 fake
shared database. Checks: pop-up switch shown without browser push; Turn on asks the app (askNotify), waits for the answer,
gets the Firebase address and sends it with rpc gid_push_subscribe_app; refused → Android app help; the icon number goes
to GIDNative.setBadge; a test pop-up event plays the chime and says it arrived;
sign-out takes the address off (gid_push_unsubscribe "fcmapp:<token>"). Run: python3 tests/test_v116_native.py
"""
import os, sys, json, asyncio
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "test_v112_push.py"), encoding="utf-8").read().rsplit("asyncio.run(main())", 1)[0]
sys.path.insert(0, HERE)
G = {"__file__": os.path.join(HERE, "test_v112_push.py"), "__name__": "v112"}
exec(compile(src, "test_v112_push.py", "exec"), G)
S, check, rpcs, seed, NAMES, new_context, app_route = G["S"], G["check"], G["rpcs"], G["seed"], G["NAMES"], G["new_context"], G["app_route"]
from playwright.async_api import async_playwright
TOKEN = "f" * 30 + ":APA91b" + "x" * 140

NATIVE = """
(() => {
  const N = window.__nat = { asked: 0, answer: 'granted', state: localStorage.getItem('__natstate') || 'default', token: '', badge: [], files: [] };
  window.Notification = undefined; try { delete window.PushManager; } catch (e) {}
  window.GIDNative = {
    info: () => JSON.stringify({ app: 'gid', v: '3.0', push: true }),
    notifyState: () => N.state,
    askNotify: () => { N.asked++; setTimeout(() => { N.state = N.answer; localStorage.setItem('__natstate', N.state); window.GIDNativeEvent && window.GIDNativeEvent('notify', N.state); }, 300); },
    pushToken: () => { if (!N.token) setTimeout(() => { N.token = '%s'; window.GIDNativeEvent && window.GIDNativeEvent('token', N.token); }, 400); return N.token; },
    setBadge: (n) => { N.badge.push(n); },
    saveFile: (b64, name, mime) => { N.files.push([b64.length, name, mime]); return true; },
    openExternal: () => {}
  };
})();
""" % TOKEN


async def page(b, errs, user, answer="granted", phone=True, lang="en"):
    S["staff"] = user
    ctx = await new_context(b, phone=phone, remembered_device=False)
    await ctx.route("**/*", app_route)
    await ctx.add_init_script(NATIVE)
    await ctx.add_init_script("window.__nat.answer='%s';try{localStorage.setItem('gid-session','tok-%s');localStorage.setItem('gid-ui',JSON.stringify({theme:'%s',lang:'%s'}))}catch(e){}" % (answer, user, "dark" if lang == "km" else "light", lang))
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{user}: {str(e)[:200]}"))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto("http://localhost/index.html#dashboard")
    await pg.wait_for_selector(".rail", timeout=20000); await pg.wait_for_timeout(2500)
    return ctx, pg


async def main():
    S["db"] = seed()
    for s in S["db"]["staff"]: NAMES[s["id"]] = s["name"]
    async with async_playwright() as p:
        b = await p.chromium.launch(); errs = []
        # v117: the app asks Android by itself after sign-in (no tap) and turns pop-ups on
        S["calls"].clear()
        ctx, pg = await page(b, errs, "s04")
        await pg.wait_for_timeout(2500)
        sub = rpcs("gid_push_subscribe_app")
        check(await pg.evaluate("window.__nat.asked") == 1, "app asked Android for notifications by itself, once")
        check(len(sub) >= 1 and sub[0].get("p_token") == TOKEN and "p_ua" in sub[0], f"Firebase address sent with gid_push_subscribe_app ({str(sub)[:80]})")
        check(not rpcs("gid_push_subscribe"), "browser subscribe not used in the app")
        diag = rpcs("gid_push_diag")
        check(any("app-auto" == d.get("p_step") for d in diag) and any(d.get("p_step") == "app-enable" and "on" in d.get("p_detail", "") for d in diag), f"turn-on steps logged for the team ({[d.get('p_step') for d in diag]})")
        await pg.click("#who"); await pg.wait_for_selector("#modal"); await pg.wait_for_timeout(500)
        check(await pg.locator("#push-tg").count() == 1, "app: pop-up switch shown (no browser push needed)")
        check(await pg.is_checked("#push-tg") and await pg.locator("#push-test-b").count() == 1, "switch already on, test button shown")
        # test pop-up arrives while open
        await pg.evaluate("window.GIDNativeEvent('push-test', '#notifications')"); await pg.wait_for_timeout(400)
        st = await pg.locator("#push-test-st").inner_text()
        check("arrived" in st, f"test pop-up from the app: 'arrived' shown ({st!r})")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
        # icon number goes to the app
        bd = await pg.evaluate("window.__nat.badge")
        check(len(bd) > 0 and isinstance(bd[-1], int), f"icon number sent to the app ({bd[-3:]})")
        # restart: address sent again without asking
        n0 = len(rpcs("gid_push_subscribe_app"))
        await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(3000)
        n1 = len(rpcs("gid_push_subscribe_app")); a1 = await pg.evaluate("window.__nat.asked")
        check(n1 >= n0 + 1 and a1 == 0, f"app start sends the address again, no question (sent {n1 - n0}, asked {a1})")
        # sign out takes it off
        await pg.evaluate("() => { const b = [...document.querySelectorAll('button,a')].find((x) => /Sign out/i.test(x.textContent)); if (b) b.click(); }")
        await pg.wait_for_timeout(300)
        await pg.click("#who"); await pg.wait_for_timeout(500)
        so = await pg.evaluate("() => { const b = [...document.querySelectorAll('#modal button, #modal a')].find((x) => /Sign out/i.test(x.textContent)); if (b) { b.click(); return true; } return false; }")
        await pg.wait_for_timeout(2500)
        un = rpcs("gid_push_unsubscribe")
        check(so and any(u.get("p_endpoint") == "fcmapp:" + TOKEN for u in un), f"sign-out takes the app address off ({str(un)[:90]})")
        await ctx.close()
        # refused in Android (asked by itself at start)
        S["calls"].clear()
        ctx, pg = await page(b, errs, "s04", answer="denied")
        await pg.wait_for_timeout(1500)
        check(await pg.evaluate("window.__nat.asked") == 1 and not rpcs("gid_push_subscribe_app"), "refused at start: nothing sent")
        await pg.click("#who"); await pg.wait_for_selector("#modal"); await pg.wait_for_timeout(500)
        t = await pg.locator("#push-help").inner_text()
        check(not await pg.is_checked("#push-tg") and "Apps" in t and "GID" in t, f"refused: switch off, Android app help ({t[:60]!r})")
        # asked only once per device: a refused person is not asked again at every start
        await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(2500)
        check(await pg.evaluate("window.__nat.asked") == 0, "not asked again on the next start")
        await ctx.close()
        # Khmer
        ctx, pg = await page(b, errs, "s04", lang="km")
        await pg.wait_for_timeout(2000)
        await pg.click("#who"); await pg.wait_for_selector("#modal"); await pg.wait_for_timeout(500)
        txt = await pg.locator(".push-test").inner_text()
        check("សាកល្បង" in txt, f"Khmer test button in the app ({txt[:30]!r})")
        await ctx.close()
        check(not errs, f"no page errors {errs[:3]}")
        await b.close()
    print(f"\n{G['passes']} passed, {len(G['fails'])} failed")
    if G["fails"]: print("FAILED:", *G["fails"], sep="\n  "); sys.exit(1)

asyncio.run(main())
