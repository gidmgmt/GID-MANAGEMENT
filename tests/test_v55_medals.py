"""v55 report medals: streak rules, the medal on photos, the third "Report streak" card, the pop-up (once), the message to everyone."""
import asyncio, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.async_api import async_playwright
from harness import new_context, login

DB = "JSON.parse(localStorage.getItem('gid-demo-v6'))"
OK = []
def check(cond, msg):
    if not cond: raise SystemExit("FAIL: " + msg)
    OK.append(msg); print("OK", msg)

# Build reports in the browser (Phnom Penh dates): 40 days of history before today.
SEED = r"""(() => {
  const d = JSON.parse(localStorage.getItem('gid-demo-v6'));
  const pp = (x) => x.toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' });
  const today = pp(new Date()); const iso = (day, hm) => new Date(day + 'T' + hm + ':00+07:00').toISOString();
  const add = (day, n) => { const t = new Date(day + 'T12:00:00+07:00'); t.setUTCDate(t.getUTCDate() + n); return pp(t); };
  const dow = (day) => new Date(day + 'T12:00:00+07:00').getUTCDay();
  const start = add(today, -40); localStorage.setItem('medal-start', start);
  const hol = new Set((d.holidays || []).map((h) => String(h.date).slice(0, 10)));
  d.daily_reports = d.daily_reports.filter((r) => !['s23', 's13', 's15', 's20', 's21'].includes(r.author_id));
  let n = 0; const R = (o) => d.daily_reports.push(Object.assign({ id: 'mx' + (++n), status: 'Submitted', project_id: 'p1', photos: [], entries: [] }, o));
  const design = (sid, day, hm) => R({ kind: 'Design', author_id: sid, report_date: day, submitted_at: iso(day, hm), entries: [{ ref_type: 'task', ref_id: '', label: 'Plan L2', project_id: 'p1', hours: 8, progress: 60 }] });
  const site = (sid, day, mhm, late) => { R({ kind: 'Site', session: 'Morning', author_id: sid, report_date: day, submitted_at: iso(day, mhm), late: !!late }); R({ kind: 'Site', session: 'End of day', author_id: sid, report_date: day, submitted_at: iso(day, '17:10') }); };
  const work = []; for (let k = 0; k <= 40; k++) { const day = add(start, k); if (dow(day) !== 0 && !hol.has(day)) work.push(day); }
  // s23 designer: every working day on time (Saturday by 11:30) -> 30+ working days -> Gold
  work.forEach((day) => design('s23', day, dow(day) === 6 ? '11:30' : '17:40'));
  // s13 site engineer: on time for the last 8 working days -> Bronze; a late morning before that breaks the streak
  work.slice(-8).forEach((day) => site('s13', day, '08:20')); site('s13', work[work.length - 9], '09:25', true);
  // s15 site engineer: on time, but yesterday's morning was late -> streak 1 (today), no medal
  work.slice(-10, -2).forEach((day) => site('s15', day, '08:10')); site('s15', work[work.length - 2], '09:40', true); site('s15', work[work.length - 1], '08:05');
  // s20 designer: on time, but one report after 18:00 three days ago -> no medal yet
  work.slice(-12).forEach((day, i, a) => design('s20', day, i === a.length - 3 ? '18:25' : '17:30'));
  // s21 designer: a Saturday report at 12:40 (half day: after 12:00) does not count
  const sats = work.filter((day) => dow(day) === 6); const lastSat = sats[sats.length - 1];
  work.filter((day) => day <= lastSat && day > add(lastSat, -7)).forEach((day) => design('s21', day, day === lastSat ? '12:40' : '17:30'));
  work.filter((day) => day > lastSat).forEach((day) => design('s21', day, '17:30'));
  d.medal_awards = []; d.notifications = d.notifications || [];
  localStorage.setItem('gid-demo-v6', JSON.stringify(d));
  return { start, today, work: work.length, lastSat };
})()"""

async def ctx_for(b, phone=False):
    ctx = await new_context(b, phone=phone)
    await ctx.add_init_script("try { window.GID_MEDAL_START = localStorage.getItem('medal-start') || '2999-01-01'; } catch (e) {}")
    return ctx

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await ctx_for(b); pg = await ctx.new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        await login(pg, "s01", "home")
        info = await pg.evaluate(SEED); print(info)
        staff_n = await pg.evaluate(f"{DB}.staff.filter(s => !s.left_on).length")

        # 1. The winner opens the app: Gold pop-up, one award, one message for every active staff member
        await login(pg, "s23", "home"); await pg.wait_for_selector(".lx", timeout=6000)
        check(await pg.locator(".lx.k-gold").count() == 1, "designer with 30+ working days on time gets the Gold pop-up")
        await pg.wait_for_timeout(2600)
        check((await pg.locator(".lx-word").inner_text()).strip().upper() == "GOLD", "pop-up shows GOLD")
        cnt = await pg.evaluate("document.querySelector('.lx-cnt b').style.getPropertyValue('--to')")
        check(int(cnt) >= 26, "pop-up counts the working days in a row (%s)" % cnt)
        aw = await pg.evaluate(f"{DB}.medal_awards")
        check(len(aw) == 1 and aw[0]["tier"] == "gold" and aw[0]["staff_id"] == "s23" and not aw[0].get("seen_at"), "one Gold award saved for s23")
        notes = await pg.evaluate(f"{DB}.notifications.filter(n => n.tbl === 'medal_awards')")
        check(len(notes) == staff_n, "message to every active staff member (%d), the MD too" % len(notes))
        check(any(n["to_id"] == "s01" for n in notes), "the MD gets the message")
        n0 = notes[0]
        check("Gold medal" in n0["title"] and "Chhoeurn Sopheap" in n0["title"] and "មេដាយមាស" in n0["title_km"] and "១ ខែ" in n0["body_km"], "message has English and Khmer")
        await pg.click(".lx-btn"); await pg.wait_for_timeout(800)
        check(await pg.locator(".lx").count() == 0, "CONTINUE closes the pop-up")
        check(bool(await pg.evaluate(f"{DB}.medal_awards[0].seen_at")), "seen is saved")

        # 2. Again: no second pop-up, no second award, no second message
        await login(pg, "s23", "home"); await pg.wait_for_timeout(2200)
        check(await pg.locator(".lx").count() == 0, "pop-up shows only once")
        check(await pg.evaluate(f"{DB}.medal_awards.length") == 1 and await pg.evaluate(f"{DB}.notifications.filter(n => n.tbl === 'medal_awards').length") == staff_n, "no second award or message")

        # 3. Medal on the photo: top right, bottom of the menu, org chart, badge
        check(await pg.locator("#who .mw-gold").count() == 1, "medal on the profile photo at the top right")
        check(await pg.locator(".me-card .mw-gold").count() == 1, "medal on the profile at the bottom of the menu")
        await login(pg, "s23", "people"); await pg.wait_for_timeout(500)
        check(await pg.locator(".occard .ocn .mw-gold").count() >= 1, "medal in the org chart")
        await pg.locator(".occard img[src*='staff/s23.jpg']").first.click(); await pg.wait_for_timeout(1500)
        check(await pg.locator("#badges .bdg-hang").count() == 3 and await pg.locator("#badges .bdg-dots i").count() == 3, "badge has three cards: front, back, report streak")
        check(await pg.locator("#badges .bdg-hang.front .bdg-photo .mw-gold").count() == 1, "medal on the badge photo")
        sk = await pg.locator("#badges .streak .bdg-card").inner_text()
        check("REPORT STREAK" in sk and "DAYS IN A ROW" in sk and "Next: Crown in" in sk and "Gold ×1" in sk, "streak card: count, next medal, medals won")
        check(await pg.locator("#badges .bdg-hang.front .strk, #badges .bdg-hang.back .sb").count() == 0, "front and back keep only the staff details")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(500)

        # 4. Site rules: on time 8 days -> Bronze; a late morning yesterday breaks it; design after 18:00 and Saturday after 12:00 break it
        await login(pg, "s13", "home"); await pg.wait_for_selector(".lx.k-bronze", timeout=6000)
        check(True, "site engineer with 8 working days on time gets Bronze")
        await pg.wait_for_timeout(2300); await pg.click(".lx-btn"); await pg.wait_for_timeout(500)
        for sid, why in (("s15", "late morning report yesterday"), ("s20", "design report after 18:00"), ("s21", "Saturday design report after 12:00")):
            await login(pg, sid, "home"); await pg.wait_for_timeout(2000)
            check(await pg.locator(".lx").count() == 0 and await pg.locator("#who .mw").count() == 0, "no medal: " + why)
        check(await pg.evaluate(f"{DB}.medal_awards.length") == 2, "two awards in total")

        # 5. Staff who do not send daily reports have no streak card; everyone can open the org chart
        await login(pg, "s39", "people"); await pg.wait_for_timeout(500)
        check(await pg.locator(".occard").count() == 1, "procurement can view the org chart")
        await pg.locator(".occard img[src*='staff/s39.jpg']").first.click(); await pg.wait_for_timeout(1300)
        check(await pg.locator("#badges .bdg-hang").count() == 2, "no streak card for staff without daily reports")

        # 6. Khmer
        await pg.evaluate("localStorage.setItem('gid-ui', JSON.stringify({theme:'dark',lang:'km'}))")
        await pg.goto("http://localhost/index.html#people"); await pg.reload(); await pg.wait_for_selector(".rail"); await pg.wait_for_timeout(600)
        await pg.locator(".occard img[src*='staff/s23.jpg']").first.click(); await pg.wait_for_timeout(1400)
        sk = await pg.locator("#badges .streak .bdg-card").inner_text()
        check("ថ្ងៃជាប់ៗគ្នា" in sk and "មេដាយមាស ×1" in sk and "បន្ទាប់៖ មកុដ" in sk, "streak card in Khmer")
        await ctx.close()

        # 7. Phone: medal on the Menu tab, streak card swipes as the third card, pop-up fits
        ctx = await ctx_for(b, phone=True); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        await login(pg, "s01", "home"); await pg.evaluate(SEED)
        await login(pg, "s23", "home"); await pg.wait_for_selector(".lx", timeout=6000); await pg.wait_for_timeout(2600)
        box = await pg.locator(".lx-btn").bounding_box()
        check(box and box["y"] + box["height"] <= 844 and box["x"] >= 0, "pop-up button fits the phone screen")
        await pg.screenshot(path="/tmp/v55-phone-popup.png")
        await pg.click(".lx-btn"); await pg.wait_for_timeout(700)
        check(await pg.locator(".tabbar .tb-me .mw-gold").count() == 1, "phone: medal on the Menu tab at the bottom")
        await login(pg, "s23", "people"); await pg.wait_for_timeout(500)
        await pg.locator(".occard img[src*='staff/s23.jpg']").first.click(); await pg.wait_for_timeout(1500)
        await pg.evaluate("() => { const s = document.querySelector('#badges .bdg-stage'); s.scrollTo({ left: s.clientWidth * 2, behavior: 'instant' }); }"); await pg.wait_for_timeout(600)
        check(await pg.evaluate("document.querySelectorAll('#badges .bdg-dots i')[2].classList.contains('on')"), "phone: third dot lights for the streak card")
        await pg.screenshot(path="/tmp/v55-phone-streak.png")
        await ctx.close()

        # 9. Role badge: GID logo after the name. Gold: MD, Hang Sokpanha, Taing Sivgech, Savath Sopharith; green: PMs and other QS; none for others
        ctx = await new_context(b); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        await login(pg, "s02", "people"); await pg.wait_for_timeout(500)
        tone = lambda sid: pg.evaluate(f"(() => {{ const n = [...document.querySelectorAll('.occard .ocn')].find(x => x.querySelector(\"img[src*='staff/{sid}.jpg']\")); const r = n && n.querySelector('b .rb'); return r ? (r.classList.contains('rb-gold') ? 'gold' : 'green') : ''; }})()")
        for sid, want in (("s01", "gold"), ("s33", "gold"), ("s35", "gold"), ("s31", "gold"), ("s02", "green"), ("s03", "green"), ("s32", "green"), ("s23", ""), ("s39", "")):
            got = await tone(sid)
            check(got == want, f"role badge {sid}: {want or 'none'} ({got or 'none'})")
        check(await pg.locator("#who .who-t b .rb.rb-green").count() == 1 and await pg.locator(".me-card b .rb.rb-green").count() == 1, "PM sees his own green badge at the top right and at the bottom of the menu")
        await pg.locator(".occard img[src*='staff/s33.jpg']").first.click(); await pg.wait_for_timeout(1500)
        check(await pg.locator("#badges .bdg-who .rbl .rb-gold").count() == 1 and "QUANTITY SURVEYOR" in await pg.locator("#badges .bdg-who .rbl").inner_text(), "gold role strip on the staff card")
        await ctx.close()

        # 10. Phone: the role badge sits on the corner of the photo at the top right (the name is hidden there)
        ctx = await new_context(b, phone=True); pg = await ctx.new_page()
        await login(pg, "s33", "dashboard"); await pg.wait_for_timeout(600)
        check(await pg.locator("#who .rb-on .rb-gold").is_visible(), "phone: gold badge on the photo at the top right")
        await login(pg, "s23", "dashboard"); await pg.wait_for_timeout(600)
        check(await pg.locator("#who .rb-on").count() == 0, "phone: no role badge for a designer")
        await ctx.close()

        # 8. Regular tests never see medals (start day far away)
        ctx = await new_context(b); pg = await ctx.new_page()
        await login(pg, "s13", "home"); await pg.wait_for_timeout(1800)
        check(await pg.locator(".lx").count() == 0 and await pg.locator(".mw").count() == 0, "no medals before the start day")
        await ctx.close()
        check(not errs, "no page errors " + "; ".join(errs[:3]))
        await b.close()
    print(len(OK), "checks passed")

asyncio.run(main())
