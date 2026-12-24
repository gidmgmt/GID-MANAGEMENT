"""v124: site and design staff see no prices on any screen while the switch in Settings is on (demo data, local mode),
and the app reads and saves correctly when the database leaves the prices out (fake server, never the real one).
Run from the repo root:  python3 tests/test_v124_price_ui.py [ui|server]   (exit code 1 if anything fails)"""
import asyncio, json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login
import importlib.util

fails = []
ROUTES = ["home", "projects", "projects/p1", "requests", "procurement", "stock", "subs", "vo", "svr", "docs", "handover", "daily", "schedule", "people", "dashboard", "cost", "finance"]
MONEY = re.compile(r"(?:\$\s?\d|USD\s?\d)[\d,.]*k?M?")
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
SWITCH = """(on) => { const d = JSON.parse(localStorage.getItem('gid-demo-v6')); d.app_settings = (d.app_settings || []).filter(x => x.key !== 'price_block');
  d.app_settings.push({ id: 'set-price_block', key: 'price_block', value: { on } }); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }"""


def check(ok, name):
    print(("PASS " if ok else "FAIL ") + name, flush=True)
    if not ok: fails.append(name)


def money_in(txt): return [m for m in MONEY.findall(txt) if re.sub(r"\D", "", m) != "500"]  # "USD 500" = the MD approval rule


async def sweep(pg):  # every screen, every tab on it, and the first records of each list
    found, own = {}, {f"${x:,}" for x in await pg.evaluate(DB + ".requests.filter(r => r.requester_id === window.__sid && ['Petty cash', 'Payment'].includes(r.type)).map(r => r.amount)")}
    async def look(where):
        t = await pg.evaluate("document.body.innerText + ' ' + [...document.querySelectorAll('[title],[aria-label]')].map(e => e.title + ' ' + (e.getAttribute('aria-label') || '')).join(' ')")
        m = [x.rstrip(".,") for x in money_in(t) if x.rstrip(".,") not in own]
        if m: found.setdefault(where, m[:4])
    for r in ROUTES:
        await pg.evaluate("(r) => { location.hash = '#' + r; }", r); await pg.wait_for_timeout(150)
        for i in range(min(await pg.locator("main .tabs .tab").count(), 9)):
            tab = pg.locator("main .tabs .tab").nth(i)
            if not await tab.is_visible(): continue
            await tab.evaluate("e => e.click()"); await pg.wait_for_timeout(60); await look(f"{r} tab {i}")
            for k in range(3):
                row = pg.locator("main tr[data-act], main tr.click, main li[data-act]").nth(k)
                if not await row.count(): break
                await row.evaluate("e => e.click()"); await pg.wait_for_timeout(60); await look(f"{r} tab {i} record {k}")
                for _ in range(3):
                    if not await pg.locator("#modal, #drawer, #badges").count(): break
                    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(40)
                    x = pg.locator("#modal .modal-head button, #modal [aria-label='Close window'], #drawer [aria-label='Close']").first
                    if await x.count(): await x.evaluate("e => e.click()")
                if await pg.evaluate("location.hash") != "#" + r: await pg.evaluate("(r) => { location.hash = '#' + r; }", r); await pg.wait_for_timeout(80)
        await look(r)
    return found


async def ui(b):
    async def one(sid, on, want_none):
        ctx = await new_context(b, phone=sid == "s13"); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
        await login(pg, sid, "home"); await pg.evaluate(SWITCH, on); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.evaluate("(s) => { window.__sid = s; }", sid)
        f = await sweep(pg)
        check(not errs, f"{sid} switch {'on' if on else 'off'}: no page error {errs[:2]}")
        check((not f) if want_none else bool(f), f"{sid} switch {'on' if on else 'off'}: {'no price on any screen' if want_none else 'prices shown'} {f if want_none else ''}")
        await ctx.close()
    await asyncio.gather(one("s13", True, True), one("s18", True, True), one("s19", True, True))
    await asyncio.gather(one("s06", True, True), one("s13", False, False), one("s31", True, False))
    # Settings: the MD has the switch, QS does not
    ctx = await new_context(b); pg = await ctx.new_page(); await login(pg, "s01", "admin/perm")
    check(await pg.locator('input[name=priceblock][value=off]').is_checked(), "MD sees the switch (off in the demo at first)")
    await pg.locator('input[name=priceblock][value=on]').check(); await pg.wait_for_timeout(500)
    check(await pg.evaluate(DB + ".app_settings.find(x => x.key === 'price_block').value.on") is True and await pg.locator('input[name=priceblock][value=on]').is_checked(), "the MD switches it on")
    check(await pg.evaluate(DB + ".audit_log.some(x => x.summary === 'Prices hidden from site and design staff')"), "the change is in the activity log")
    await ctx.close()
    ctx = await new_context(b); pg = await ctx.new_page(); await login(pg, "s31", "admin"); check(await pg.locator("input[name=priceblock]").count() == 0, "QS has no switch"); await ctx.close()


async def server(b):
    spec = importlib.util.spec_from_file_location("v95", os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_v95_offline.py")); V = importlib.util.module_from_spec(spec); spec.loader.exec_module(V)
    V.S["db"] = V.seed(); D = V.S["db"]; V.NAMES.update({s["id"]: s["name"] for s in D["staff"]})
    D["app_settings"].append({"id": "set-price_block", "key": "price_block", "value": {"on": True}})
    PRICE = {"projects", "requests", "purchase_orders", "variations", "stock_items", "site_visits", "plan_versions", "sub_contracts", "sub_payments", "cost_lines", "claims", "invoices", "monthly_costs"}
    hide = {"contract_value", "budget", "amount", "unit_cost", "claimed", "certified", "est_value", "quote_value", "budget_min", "budget_max", "retention_amt", "markup_pct"}
    direct, inner = [], V.server
    async def srv(r):
        path = V.urlparse(r.request.url).path; body = json.loads(r.request.post_data or "{}") if r.request.method == "POST" else {}
        if path.endswith("/rpc/gid_price_rows"):
            t, ids = body["p_table"], body["p_ids"]; rows = [x for x in D.get(t, []) if not ids or x["id"] in ids]
            if V.S["staff"] == "s13":
                rows = [] if t in ("cost_lines", "claims", "invoices", "monthly_costs") else [{k: (None if k in hide else [{a: c for a, c in i.items() if a != "unit_cost"} for i in v] if k == "items" and v else v) for k, v in x.items()} for x in rows]
            return await r.fulfill(status=200, content_type="application/json", body=json.dumps({"data": rows[body["p_from"]:body["p_from"] + 1000], "error": None}))
        t = path.split("/rest/v1/")[-1]
        if t in PRICE and body.get("op") == "select":
            direct.append(t); return await r.fulfill(status=200, content_type="application/json", body=json.dumps({"data": None, "error": {"code": "42501", "message": "permission denied for table " + t}}))
        await inner(r)
    V.server = srv
    errs = []
    ctx, pg = await V.page(b, errs, "s13", False)
    check(not direct, "the price tables are read only through gid_price_rows " + str(direct[:3]))
    await pg.evaluate("location.hash = '#requests'"); await pg.wait_for_timeout(300)
    n = len(D["requests"])
    await pg.locator("main .btn", has_text="New request").click(); await pg.locator(".typebtn", has_text="Material").first.click(); await pg.wait_for_selector("#mr-go")
    await pg.locator("#modal select[data-k=item_id]").first.select_option(index=1); await pg.locator("#modal input[data-k=qty]").first.fill("9999"); await pg.locator("#modal input[data-k=qty]").first.press("Tab"); await pg.wait_for_timeout(200)
    check(not money_in(await pg.inner_text("#modal")), "material request form shows no price"); check("Route: PM" in await pg.inner_text("#modal"), "it shows the route")
    await pg.click("#mr-go"); await pg.wait_for_timeout(1500)
    check(len(D["requests"]) == n + 1 and D["requests"][-1]["requester_id"] == "s13", "site sends a material request")
    check("REQ-" in await pg.inner_text("main") and not money_in(await pg.inner_text("main")), "it is in the list, without a price")
    po = next((p for p in D["purchase_orders"] if p["status"] == "Ordered" and any(m["project_id"] == p["project_id"] and m["staff_id"] == "s13" for m in D["project_members"])), None)
    if po:
        await pg.evaluate("location.hash = '#procurement'"); await pg.wait_for_timeout(300); await pg.locator("main tr", has_text=po["po_no"]).first.click(); await pg.wait_for_timeout(200)
        await pg.locator("#modal .btn", has_text="Confirm delivery").click(); await pg.fill("#mform textarea[name=delivered_note]", "All good"); await pg.click("#mform button[type=submit]"); await pg.wait_for_timeout(1500)
        check(po["status"] == "Delivered" and "amount" in po and po["amount"], "site confirms a delivery, the order keeps its amount")
        check(any(i.get("source_id") == po["id"] for i in D["invoices"]), "the supplier bill is made")
    else: check(False, "an open order for s13 in the demo data")
    await ctx.close()
    ctx, pg = await V.page(b, errs, "s31", False); await pg.evaluate("location.hash = '#requests'"); await pg.wait_for_timeout(300)
    await pg.locator("main .tab", has_text="All requests").click(); await pg.wait_for_timeout(200); check(bool(money_in(await pg.inner_text("main"))), "QS sees the amounts from the same server"); await ctx.close()
    check(not direct and not errs, "no direct reading and no page error " + str(errs[:2]))


async def main():
    which = sys.argv[1] if len(sys.argv) > 1 else ""
    async with async_playwright() as p:
        b = await p.chromium.launch()
        if which in ("", "ui"): await ui(b)
        if which in ("", "server"): await server(b)
        await b.close()
    print("\n" + (str(len(fails)) + " failing" if fails else "all passed")); sys.exit(1 if fails else 0)

if __name__ == "__main__": asyncio.run(main())
