"""v143 GID helper: understanding (Khmer / English), what each role may see, the on/off setting, Ask a person, Khmer speak-to-type, phone and computer.
Run from the repo root:  python3 tests/test_v143_helper.py   (exit code 1 if anything fails). Local mode only, never touches the real Supabase."""
import asyncio, json, os, subprocess, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login, ROOT

passes, fails = 0, []
DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"


def check(ok, name):
    global passes
    if ok: passes += 1; print("PASS", name)
    else: fails.append(name); print("FAIL", name)


CASES = [("ថ្ងៃនេះខ្ញុំមានការងារអ្វីខ្លះ?", "tasks"), ("ថ្ងៃ នេះ ខ្ញុំ មាន ការងារ អ្វី ខ្លះ", "tasks"), ("what are my tasks today", "tasks"), ("wat are my taks today", "tasks"),
    ("អ្នកណាមិនទាន់ផ្ញើរបាយការណ៍?", "late"), ("who hasn’t sent the report", "late"), ("តើសុំច្បាប់យ៉ាងម៉េច?", "leave"), ("ខ្ញុំឈឺ ចង់សុំច្បាប់ថ្ងៃនេះ", "leave"), ("how do I request leave", "leave"), ("I am sick today", "leave"),
    ("ទុយោនៅសល់ប៉ុន្មាន?", "stock"), ("មានថ្នាំលាបក្នុងស្ដុកទេ", "stock"), ("how much cable is left?", "stock"), ("តម្លៃទុយោប៉ុន្មាន", "price"), ("pipe price", "price"), ("how much is paint", "price"),
    ("ធ្វើរបាយការណ៍ពេលព្រឹកយ៉ាងម៉េច?", "morning"), ("How do I send a morning report?", "morning"), ("ធ្វើរបាយការណ៍ចុងថ្ងៃយ៉ាងម៉េច?", "eod"), ("How do I send an end of day report?", "eod"),
    ("តើស្នើថែមម៉ោងយ៉ាងម៉េច?", "ot"), ("How do I request overtime?", "ot"), ("តើស្នើសុំសម្ភារៈយ៉ាងម៉េច?", "mat"), ("I need cement", "mat"), ("ត្រូវការស៊ីម៉ង់ត៍ 50 បាវ", "mat"),
    ("ថ្ងៃឈប់សម្រាកបន្ទាប់ថ្ងៃណា?", "hol"), ("When is the next public holiday?", "hol"), ("សំណើរបស់ខ្ញុំដល់ណាហើយ?", "status"), ("What is the status of my request?", "status"), ("is my leave request approved yet", "status"),
    ("តើខ្ញុំត្រូវអនុម័តអ្វីខ្លះ?", "approve"), ("What do I need to approve?", "approve"), ("មានអ្នករបួសនៅការដ្ឋាន", "safety"), ("someone is hurt", "safety"), ("ខ្ញុំហត់ណាស់", "tired"), ("អរគុណ", "thanks"), ("សួស្តី", "hello"), ("good morning", "hello"),
    ("who are you", "who"), ("របាយការណ៍", "report"), ("How do I send my daily work?", "report"), ("វីដេអូជំនួយ", "video"), ("សួរបុគ្គលិកពិត", "person"), ("ask a person", "person"),
    ("asdf qwer", "miss"), ("អាកាសធាតុថ្ងៃស្អែក", "miss"), ("where do I park my car", "miss"), ("ចង់ញ៉ាំបាយ", "miss")]


def brain():
    js = "const H=require('./helper.js');const C=%s;const it=[{id:'a',name:'PVC pipe 110 mm'},{id:'b',name:'Emulsion paint white 18 L'},{id:'c',name:'CAT6 network cable'}];const o=C.map(q=>H.think(q,'km',it).id);" % json.dumps([c[0] for c in CASES])
    js += "const asks=Object.keys(H.ASK).flatMap(k=>H.ASK[k].map(t=>[k,H.think(t,'km',it).id]));console.log(JSON.stringify({o,asks,km:H.think('hello ខ្មែរ','en',it).lang,en:H.think('hello','km',it).lang,pipe:H.think('ទុយោនៅសល់ប៉ុន្មាន','km',it).items,none:H.think('cement left','en',it)}))"
    r = json.loads(subprocess.run(["node", "-e", js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    bad = [(q, want, got) for (q, want), got in zip(CASES, r["o"]) if want != got]
    check(not bad, f"understands {len(CASES)} questions {bad}")
    check(all(a == b for a, b in r["asks"]), "every button question gets its own answer " + str([a for a in r["asks"] if a[0] != a[1]]))
    check(r["km"] == "km" and r["en"] == "en", "answers in the language of the question")
    check(r["pipe"] == ["a"] and r["none"]["items"] == [] and r["none"]["mat"], "finds stock items by their Khmer name")


FAKE_MIC = """window.webkitSpeechRecognition = undefined; window.SpeechRecognition = class { start() { window.__lang = this.lang; window.__on = 1; setTimeout(() => { if (window.__mic === 'no') this.onerror({ error: 'not-allowed' }); else this.onresult({ results: [[{ transcript: 'តើ សុំ ច្បាប់ យ៉ាង ម៉េច' }]] }); window.__on = 0; this.onend(); }, 120); } stop() {} abort() { window.__on = 0; } };"""


async def ask(pg, q):
    await pg.fill("#hlp-in", q); await pg.click("#hlp-send"); await pg.wait_for_timeout(120)
    return await pg.locator("#hlp-msgs .cm:not(.me)").last.inner_text()


async def person(b, sid, phone=False, clock="10:00", setup=None, mic=True):
    ctx = await new_context(b, phone=phone); pg = await ctx.new_page(); pg.set_default_timeout(6000); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    await ctx.add_init_script("window.GID_TEST_NOW = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' }) + 'T%s:00+07:00';" % clock)
    await ctx.add_init_script(FAKE_MIC if mic else "window.SpeechRecognition = window.webkitSpeechRecognition = undefined;")
    await login(pg, sid, "chat")
    if setup:
        await pg.evaluate("(f) => { const d = %s; (new Function('d', f))(d); localStorage.setItem('gid-demo-v6', JSON.stringify(d)); }" % DB, setup); await pg.reload(); await pg.wait_for_selector(".rail")
    return ctx, pg, errs


async def open_helper(pg):
    await pg.click(".hlp-row"); await pg.wait_for_selector("#hlp-msgs")


async def roles(b):
    # site engineer
    ctx, pg, errs = await person(b, "s13", phone=True); await open_helper(pg)
    d = await pg.evaluate(f"(() => {{ const d = {DB}; return {{ mine: d.tasks.filter((t) => t.assignee_id === 's13' && !['Done', 'Cancelled'].includes(t.status)).map((t) => t.title), other: d.tasks.filter((t) => t.assignee_id !== 's13').map((t) => t.title) }} }})()")
    t = await ask(pg, "what are my tasks"); check((str(len(d["mine"])) in t if d["mine"] else "no open tasks" in t) and not any(o in t for o in d["other"] if o not in d["mine"]), "site: only my own tasks")
    t = await ask(pg, "How do I send an end of day report?"); check("16:00" in t and "Write the report now" in t, "site: end of day from 16:00")
    check(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "phone: no sideways scroll")
    box = await pg.locator("#hlp-comp").bounding_box(); hint = await pg.locator("#hlp-hint").bounding_box(); check(box["y"] > 600 and hint["y"] + hint["height"] <= 845, "phone: the message box is at the bottom of the screen")
    await pg.locator("#hlp-msgs button", has_text="Write the report now").click(); await pg.wait_for_timeout(400); check(await pg.locator("#modal").inner_text() != "", "site: the button opens the real report form")
    check(not errs, "site: no page errors " + str(errs)); await ctx.close()
    # prices: the switch hides them from site staff
    block = "d.app_settings = d.app_settings.filter((x) => x.key !== 'price_block').concat([{ id: 'pb', key: 'price_block', value: { on: true } }])"
    ctx, pg, errs = await person(b, "s13", setup=block); await open_helper(pg); t = await ask(pg, "pipe price"); check("hidden" in t and "$" not in t, "site: no prices while the switch is on"); await ctx.close()
    ctx, pg, errs = await person(b, "s31", setup=block); await open_helper(pg); t = await ask(pg, "pipe price"); check("PVC pipe" in t and any(ch.isdigit() for ch in t.split("mm")[-1]), "QS: sees the price"); t = await ask(pg, "ទុយោនៅសល់ប៉ុន្មាន"); check("ក្នុងស្តុក" in t and "PVC pipe" in t, "QS: Khmer stock question"); t = await ask(pg, "cement left"); check("can't find" in t, "an item not on the list is said plainly"); await ctx.close()
    ctx, pg, errs = await person(b, "s31", setup="d.stock_items = []; d.stock_moves = []"); await open_helper(pg); t = await ask(pg, "What is left in stock?"); check("No stock has been recorded" in t, "empty stock list is said plainly"); await ctx.close()
    # project manager: the same people as the card on Daily reports
    ctx, pg, errs = await person(b, "s03", setup="d.daily_reports = d.daily_reports.filter((r) => r.report_date < new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' }))"); await open_helper(pg)
    t = await ask(pg, "Who hasn't sent a report?"); await pg.evaluate("location.hash = '#daily'"); await pg.wait_for_selector(".today-card")
    names = await pg.evaluate("[...document.querySelectorAll('.today-card .who-list .pill > b')].map((x) => x.textContent.replace('✓ ', ''))")
    check(names and all(n in t for n in names[:8]) and "Morning" in t and "End of day" not in t, "PM: missing reports match the Daily reports page at 10:00 " + str(names))
    check(not errs, "PM: no page errors " + str(errs)); await ctx.close()
    # designer
    ctx, pg, errs = await person(b, "s20", clock="17:00"); await open_helper(pg); t = await ask(pg, "How do I send a morning report?"); check("My daily work" in t, "designer: told about My daily work")
    vis = await pg.evaluate("!!document.querySelector('.nav a[data-badge=stock]')"); t = await ask(pg, "What is left in stock?"); check(vis != ("can't see stock" in t), "designer: stock follows the menu rights"); await ctx.close()


async def switch(b):
    S = "d.app_settings = d.app_settings.filter((x) => x.key !== 'helper').concat([{ id: 'h', key: 'helper', value: %s }])"
    for val, sid, want in (('{ on: true, who: ["s03"] }', "s03", 1), ('{ on: true, who: ["s03"] }', "s13", 0), ('{ on: false, who: "all" }', "s03", 0), ('{ on: true, who: "all" }', "s13", 1)):
        ctx, pg, errs = await person(b, sid, setup=S % val); n = await pg.locator(".hlp-row").count(); await pg.evaluate("location.hash = '#helper'"); await pg.wait_for_timeout(300)
        check(n == want and await pg.locator("#hlp-msgs").count() == want, f"switch {val} for {sid}: {'shown' if want else 'hidden, also by link'}"); await ctx.close()
    src = open(os.path.join(ROOT, "app.js"), encoding="utf-8").read(); check('if (!v) return Store.mode === "local";' in src, "shared database: off until the setting exists")


async def talk(b):
    ctx, pg, errs = await person(b, "s13"); await open_helper(pg); n0 = await pg.evaluate(f"{DB}.chat_messages.length"); q = "where do I park <b>my</b> car"
    t = await ask(pg, q); check("don't understand" in t and await pg.locator("#hlp-msgs .cb b").count() == 0, "not understood, and typed code stays text")
    await pg.locator("#hlp-msgs button", has_text="Ask a person").last.click(); t = await pg.locator("#hlp-msgs .cm").last.inner_text(); check(q in t and "Send this message to" in t and await pg.evaluate(f"{DB}.chat_messages.length") == n0, "Ask a person: shows who and what, nothing sent yet")
    await pg.locator("#hlp-msgs button", has_text="Don't send").click(); check(await pg.evaluate(f"{DB}.chat_messages.length") == n0, "Don't send: nothing sent")
    await pg.locator("#hlp-msgs button", has_text="Ask a person").last.click(); await pg.locator("#hlp-msgs button.primary").last.click(); await pg.wait_for_timeout(500)
    m = await pg.evaluate(f"(() => {{ const d = {DB}, l = d.chat_messages.slice().sort((a, b) => a.created_at < b.created_at ? -1 : 1).pop(), p = d.projects.find((p) => p.id === d.project_members.find((x) => x.staff_id === 's13').project_id); return {{ n: d.chat_messages.length, body: l.body, from: l.sender_id, to: d.chat_members.filter((x) => x.room_id === l.room_id).map((x) => x.staff_id), pm: p.pm_id }} }})()")
    check(m["n"] == n0 + 1 and m["body"] == q and m["from"] == "s13" and sorted(m["to"]) == sorted(["s13", m["pm"]]), "Send: one chat message to the line manager " + str(m)); check("Sent!" in await pg.locator("#hlp-msgs .cm").last.inner_text(), "says it was sent")
    await pg.evaluate("window.GID_TEST_CHAT_FAIL = 1"); await ask(pg, "where is my bike"); await pg.locator("#hlp-msgs button", has_text="Ask a person").last.click(); await pg.locator("#hlp-msgs button.primary").last.click(); await pg.wait_for_timeout(500)
    check("could not be sent" in await pg.locator("#hlp-msgs .cm").last.inner_text() and await pg.evaluate(f"{DB}.chat_messages.length") == n0 + 1, "a failed send is said plainly")
    await pg.evaluate("location.hash = '#home'"); await pg.wait_for_timeout(300); await pg.evaluate("location.hash = '#helper'"); await pg.wait_for_selector("#hlp-msgs"); check(await pg.locator("#hlp-msgs .cm").count() > 5, "the talk is still there after another page")
    check(not errs, "talk: no page errors " + str(errs)); await ctx.close()


async def voice(b):
    ctx, pg, errs = await person(b, "s13", phone=True); await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({ theme: 'dark', lang: 'km' }))"); await pg.reload(); await pg.wait_for_selector(".hlp-row")
    check("ជំនួយការ GID" in await pg.locator(".hlp-row").inner_text(), "Khmer: the row in Chat"); await open_helper(pg); check("សួស្តី" in await pg.locator("#hlp-msgs").inner_text(), "Khmer: greeting")
    await pg.click("#hlp-mic"); await pg.wait_for_timeout(300); check(await pg.evaluate("__lang") == "km-KH" and "ច្បាប់" in await pg.input_value("#hlp-in") and await pg.locator(".cm.me").count() == 0, "speech: Khmer, fills the box, not sent by itself")
    await pg.click("#hlp-send"); t = await pg.locator("#hlp-msgs .cm").last.inner_text(); check("សុំច្បាប់ធ្វើដូច្នេះ" in t, "speech: the question is answered")
    if os.environ.get("GID_SHOTS"): await pg.screenshot(path=os.environ["GID_SHOTS"] + "/km.png")
    await pg.evaluate("window.__mic = 'no'"); await pg.click("#hlp-mic"); await pg.wait_for_timeout(300); check(await pg.locator("#hlp-mic").count() == 0 and "ក្តារចុច" in await pg.locator("#hlp-hint").inner_text(), "microphone refused: points to the keyboard's microphone")
    check(not errs, "voice: no page errors " + str(errs)); await ctx.close()
    ctx, pg, errs = await person(b, "s13", mic=False); await open_helper(pg); check(await pg.locator("#hlp-mic").count() == 0 and "keyboard" in await pg.locator("#hlp-hint").inner_text(), "no speech in this browser: no dead button")
    await ctx.close()
    ctx, pg, errs = await person(b, "s13"); await open_helper(pg); await pg.click("#hlp-mic"); await pg.evaluate("location.hash = '#home'"); await pg.wait_for_timeout(60); check(await pg.evaluate("__on") == 0, "leaving the page stops listening"); await ctx.close()


async def main():
    brain()
    async with async_playwright() as p:
        b = await p.chromium.launch(); await asyncio.gather(roles(b), switch(b), talk(b), voice(b)); await b.close()
    print(f"\n{passes} passed, {len(fails)} failed"); [print("  FAILED:", f) for f in fails]; sys.exit(1 if fails else 0)

asyncio.run(main())
