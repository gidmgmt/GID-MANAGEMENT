"""v125 Chat, new look: people strip, project names, "+" panel, sending a record, hold menu (copy, task, who), Chat info,
who may do what, Khmer, phone and computer.
Run from the repo root:  python3 tests/test_v125_chat_look.py   (exit code 1 if anything fails). Local mode only (tests/harness.py)."""
import asyncio, os, sys, re
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

passes, fails = 0, []
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
RID = "cr-p1"


def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)


async def hold(pg, mid):
    await pg.locator(f".cm[data-mid='{mid}'] .cb").dispatch_event("contextmenu"); await pg.wait_for_selector("#cm-pop"); await pg.wait_for_timeout(150)


async def acts(pg):
    return await pg.locator("#cm-pop [data-pa]").evaluate_all("(l) => l.map((x) => x.dataset.pa)")


async def room(pg, rid=RID):
    await pg.evaluate("(r) => { location.hash = '#chat/' + r; }", rid); await pg.wait_for_selector("#chat-msgs"); await pg.wait_for_timeout(400)


async def phone(b):
    ctx = await new_context(b, True); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.add_init_script("window.__copied = ''; try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } }); } catch (e) {}")
    await login(pg, "s03", "chat"); await pg.wait_for_selector("#chat-rows")
    name = await pg.evaluate(f"{DB}.projects.find((p) => p.id === 'p1').name")
    check(name in await pg.locator("#chat-rows").inner_text(), "the list shows the project name")
    check(await pg.locator(".gsearch").is_hidden(), "phone: one search box on the chat page")
    n = await pg.locator(".cl-face").count(); check(0 < n <= 14, f"people strip shows people ({n})")
    check(await pg.locator(".cl-face[data-face='s03']").count() == 0, "I am not in my own strip")
    sid = await pg.locator(".cl-face").first.get_attribute("data-face"); await pg.locator(".cl-face").first.click(); await pg.wait_for_selector("#chat-msgs")
    h = await pg.evaluate("location.hash"); check("cr-d-" in h and sid in h, "a tap on a person opens our private chat")
    await room(pg)
    # + panel and the emoji panel: one at a time
    await pg.click("#chat-clip"); check(await pg.locator("#chat-menu").is_visible(), "+ opens the panel")
    check(await pg.locator("#chat-menu [data-pick]").evaluate_all("(l) => l.map((x) => x.dataset.pick).join()") == "camera,photo,file,requests,daily_reports,tasks", "PM on a phone: six choices")
    check(await pg.evaluate("document.querySelector('#chat-cam').getAttribute('capture')") == "environment", "Camera opens the camera")
    await pg.click("#chat-emo"); check(await pg.locator("#chat-menu").is_hidden() and await pg.locator("#chat-ep").is_visible(), "emoji panel closes the + panel")
    await pg.click("#chat-clip"); check(await pg.locator("#chat-ep").is_hidden() and await pg.locator("#chat-menu").is_visible(), "+ closes the emoji panel")
    # send a request, with the typed words
    await pg.fill("#chat-in", "Please check this one"); await pg.click("#chat-clip")
    if await pg.locator("#chat-menu").is_hidden(): await pg.click("#chat-clip")
    await pg.click("[data-pick=requests]"); await pg.wait_for_selector("#cr-list [data-send]")
    ids = await pg.locator("#cr-list [data-send]").evaluate_all("(l) => l.map((x) => x.dataset.send)")
    check(await pg.evaluate(f"(ids) => ids.every((i) => {DB}.requests.find((r) => r.id === i).project_id === 'p1')", ids), "the list holds only requests of this project")
    await pg.fill("#cr-q", "zzzz"); check(await pg.locator("#cr-list [data-send]").count() == 0, "search with no match"); await pg.fill("#cr-q", "")
    pend = await pg.evaluate(f"(ids) => ids.find((i) => {DB}.requests.find((r) => r.id === i).status === 'Pending') || ids[0]", ids)
    await pg.locator(f"#cr-list [data-send='{pend}']").click(); await pg.wait_for_timeout(600)
    m = await pg.evaluate(f"{DB}.chat_messages.filter((x) => x.kind === 'record').pop()")
    check(m["record"]["tbl"] == "requests" and m["record"]["id"] == pend and m["body"] == "Please check this one", "the request is sent with the typed words")
    check(await pg.input_value("#chat-in") == "" and "#chat/" + RID in await pg.evaluate("location.hash"), "box empty, still in the chat")
    card = pg.locator(f".cm[data-mid='{m['id']}'] .cm-rec"); txt = await card.inner_text()
    check(await card.locator(".badge").count() == 1, "the card shows the status: " + txt.replace("\n", " "))
    check("$" not in txt and "USD" not in txt, "no price on the card")
    # hold menu
    await pg.fill("#chat-in", "Paint level 3 corridor"); await pg.click("#chat-send"); await pg.wait_for_timeout(400)
    mine = await pg.evaluate(f"{DB}.chat_messages.filter((x) => x.body === 'Paint level 3 corridor').pop().id")
    await hold(pg, mine); check(await acts(pg) == ["reply", "copy", "task", "edit", "del"], "my text: reply, copy, task, edit, delete")
    check(await pg.locator("#cm-pop .pop-c .cb").count() == 1, "phone: the held message is shown")
    await pg.locator("#cm-pop [data-pa=copy]").click(); await pg.wait_for_timeout(200)
    check(await pg.evaluate("window.__copied") == "Paint level 3 corridor", "Copy text")
    await hold(pg, mine); await pg.locator("#cm-pop [data-pa=task]").click(); await pg.wait_for_selector("#modal .mt-title")
    check(await pg.locator("#modal .mt-title").first.input_value() == "Paint level 3 corridor", "the task starts with the message")
    check(await pg.locator("#modal [name=project_id], #modal [name=project]").first.input_value() == "p1", "the task starts on this project")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
    if await pg.locator("#modal").count(): await pg.evaluate("history.back()"); await pg.wait_for_timeout(400)
    if await pg.locator("#modal").count(): await pg.locator("#modal .close, #modal [aria-label=Close]").first.click(); await pg.wait_for_timeout(400)
    await hold(pg, mine); await pg.locator("#cm-pop [data-rq='👍']").click(); await pg.wait_for_timeout(300)
    rx = await pg.evaluate("(i) => { const c = document.querySelector(`.cm[data-mid='${i}']`), r = c.querySelector('.cm-rx').getBoundingClientRect(), b = c.querySelector('.cb').getBoundingClientRect(); return [c.querySelector('.cb .cm-rx') === null, r.top < b.bottom && r.bottom > b.bottom]; }", mine)
    check(rx == [True, True], "the reaction sits on the edge of the message")
    await hold(pg, mine); check("who" in await acts(pg), "See who reacted appears"); await pg.locator("#cm-pop [data-pa=who]").click(); await pg.wait_for_timeout(200)
    check("You" in await pg.locator("#cm-pop").inner_text(), "it lists me"); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
    # chat info
    await pg.click(".cr-info"); await pg.wait_for_selector("#ci-mute")
    check(await pg.is_checked("#ci-mute"), "alerts are on"); await pg.click("#ci-mute"); await pg.wait_for_timeout(300)
    check(await pg.evaluate(f"{DB}.chat_members.find((x) => x.room_id === '{RID}' && x.staff_id === 's03').muted") is True, "the switch turns alerts off")
    await pg.click("#ci-mute"); await pg.wait_for_timeout(200)
    check(await pg.evaluate(f"{DB}.chat_members.find((x) => x.room_id === '{RID}' && x.staff_id === 's03').muted") is False, "and on again")
    check(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "nothing wider than the phone")
    check(not errs, "phone: no page errors " + str(errs)); await ctx.close()


async def others(b):
    # a site engineer: only records they may open, no Edit/Delete on others' messages
    ctx = await new_context(b, True); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await login(pg, "s03", "chat"); await pg.wait_for_selector("#chat-rows")
    who = await pg.evaluate(f"(() => {{ const d = {DB}; return d.chat_members.filter((x) => x.room_id === '{RID}').map((x) => d.staff.find((s) => s.id === x.staff_id)).find((s) => /^s(0[7-9]|1[0-7])$/.test(s.id)).id; }})()")
    await login(pg, who, "chat"); await room(pg); await pg.click("#chat-clip")
    picks = await pg.locator("#chat-menu [data-pick]").evaluate_all("(l) => l.map((x) => x.dataset.pick)")
    if "requests" in picks:
        await pg.click("[data-pick=requests]"); await pg.wait_for_selector("#cr-list"); shown = await pg.locator("#cr-list [data-send]").evaluate_all("(l) => l.map((x) => x.dataset.send)")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await pg.evaluate("() => { location.hash = '#requests'; }"); await pg.wait_for_timeout(500)
        seen = await pg.evaluate(f"(ids) => {{ const d = {DB}, t = document.querySelector('main, #main, body').innerText; return ids.filter((i) => {{ const r = d.requests.find((x) => x.id === i); return !(r.requested_by === '{who}' || t.includes(r.request_no || r.title)); }}); }}", shown)
        check(not seen, f"{who} can send only requests they can see ({len(shown)}) {seen}")
        await room(pg)
    mid = await pg.evaluate(f"{DB}.chat_messages.find((x) => x.room_id === '{RID}' && x.sender_id === 's03' && x.kind === 'text').id")
    await hold(pg, mid); a = await acts(pg); check("copy" in a and "edit" not in a and "del" not in a, "another person's message: " + ",".join(a))
    await pg.keyboard.press("Escape"); check(not errs, who + ": no page errors " + str(errs)); await ctx.close()
    # Khmer
    ctx = await new_context(b, True); pg = await ctx.new_page(); await login(pg, "s03", "chat")
    await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))"); await pg.reload(); await pg.wait_for_selector(".rail"); await room(pg)
    await pg.click("#chat-clip"); await pg.wait_for_timeout(200); t = await pg.locator("#chat-menu").inner_text()
    check(not re.search("[A-Za-z]{3}", t), "Khmer: + panel " + t.replace("\n", " "))
    await pg.click("#chat-clip"); await pg.click(".cr-info"); await pg.wait_for_selector("#ci-mute"); await pg.wait_for_timeout(200)
    t = await pg.locator(".ci-mute").inner_text(); check(not re.search("[A-Za-z]{3}", t), "Khmer: alerts switch"); await ctx.close()
    # computer
    ctx = await new_context(b, False); pg = await ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await login(pg, "s03", "chat"); await room(pg)
    check(await pg.locator("#chat-rows").is_visible() and await pg.locator("#chat-msgs").is_visible(), "computer: list and chat side by side")
    check(await pg.locator("[data-pick=camera]").count() == 0, "computer: no Camera choice")
    mid = await pg.locator(".cm[data-mid]").last.get_attribute("data-mid"); await hold(pg, mid)
    check(await pg.locator("#cm-pop .pop-c").count() == 0, "computer: menu without the copy")
    bx = await pg.locator("#cm-pop").bounding_box(); check(bx["y"] >= 0 and bx["y"] + bx["height"] <= pg.viewport_size["height"], "computer: the menu is inside the screen")
    check(not errs, "computer: no page errors " + str(errs)); await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); await asyncio.gather(phone(b), others(b)); await b.close()
    print(f"\n{passes} passed, {len(fails)} failed")
    if fails: print("FAILED:"); [print(" -", f) for f in fails]
    sys.exit(1 if fails else 0)

asyncio.run(main())
