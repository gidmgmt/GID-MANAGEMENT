// GID Management System · v145: the daily report of about 3 pages (asked by Jack, 27 Dec 2026: the two long files are too much to read every day).
//   GID_DAILY_SHORT(report, measure, sizes) → A4 pages made of the same drawing steps as the slides (GID_DAILY_SLIDES.svg and .pdf draw them)
//   GID_DAILY_SHORT.photos(report)          → the photos it shows (at most 4 for each site), so only these are downloaded
//   GID_DAILY_SHORT.actions(report)         → what needs action, the most important first: { t, who, note }
//   GID_DAILY_SHORT.headline(report)        → the day in one or two sentences
// Page 1 = what needs action, projects, money. Page 2 = every site: done, tomorrow, problems, photos. Page 3 = design and office.
// Pages 1 and 3 stay one page also on a busy day: the lists get shorter ("and N more in GID"). Everything is in the full document.
(function () {
  const S = globalThis.GID_DAILY_SLIDES, { pen, C, date, usd, s_, pct, longDate, nothingIn } = S;
  const W = 794, H = 1123, L = 48, R = 746, CW = R - L, END = 1062, MAXLINES = 8, NPH = 4;
  const most = (a, f) => a.reduce((m, x) => Math.max(m, f(x)), 0), uniq = (a) => [...new Set(a.filter(Boolean))], one = (a) => (uniq(a).length === 1 ? uniq(a)[0] : "");
  const days = (n) => s_(n, "day"), lateDays = (r) => Number((/^Late (\d+)/.exec(r.now) || [])[1]) || 0;

  // ---------- what needs action ----------
  function actions(D) {
    const out = [], off = D.off || {}, put = (rank, t, who, note) => out.push({ rank, t, who: who || "", note: note || "" }), forP = (p) => (p ? " for " + p : ""), names = (a) => { const u = uniq(a); return u.length > 2 ? u[0] + " and " + (u.length - 1) + " more" : u.join(", "); }, P = (re) => D.problems.filter((x) => re.test(x.what));
    P(/^(Incident|Near miss): /).forEach((x) => put(x.level === 0 ? 0 : 1, x.what, x.who, [x.project, x.next].filter(Boolean).join(". ")));
    uniq(D.waiting.map((w) => w.role)).filter((r) => r !== "Client").forEach((role) => {
      const a = D.waiting.filter((w) => w.role === role), old = most(a, (w) => w.days), when = (w) => (w.days ? "waiting " + days(w.days) : "new today"), who = /^(PM|Line manager|Head of team)$/.test(role) ? names(a.map((w) => w.who)) || role : role;
      put(role === "MD" ? 2 : old >= 3 ? 3 : 8, "Decide " + s_(a.length, "item") + forP(one(a.map((w) => w.project || "the office"))), who, a.length < 3 ? a.map((w) => (w.amount ? usd(w.amount) : w.what.split(" · ")[0]) + " " + when(w)).join(", ") : "The oldest has waited " + days(old)); });
    if (!off.problems) { const past = D.projects.filter((p) => p.left != null && p.left < 0 && p.done < 100), slow = D.projects.filter((p) => p.late && !past.includes(p));
      if (past.length) put(4, past.length > 1 ? "Set new finish dates for " + past.length + " projects" : "Set a new finish date for " + past[0].name, names(past.map((p) => p.pm)), past.length > 1 ? past.map((p) => p.name).join(", ") : "Finish date passed on " + date(past[0].end) + ", work is " + past[0].done + "% done");
      if (slow.length) put(5, slow.length > 1 ? "Agree catch-up plans for " + slow.length + " projects" : "Agree a catch-up plan for " + slow[0].name, names(slow.map((p) => p.pm)), slow.length > 1 ? slow.map((p) => p.name + " " + p.gap + " points behind").join(", ") : slow[0].gap + " points behind the plan"); }
    P(/^Client has not paid/).forEach((x) => put(3.5, "Call the client" + forP(x.project), x.who, x.what)); P(/^Over the budget/).forEach((x) => put(4.5, "Check the cost" + forP(x.project), x.who, x.what));
    const dr = D.drawings.filter(lateDays); if (dr.length) put(6, "Send " + s_(dr.length, "late drawing") + forP(one(dr.map((d) => d.project))), names(dr.map((d) => d.note)), dr.length > 1 ? "The oldest is " + days(most(dr, lateDays)) + " late" : dr[0].title + ", " + days(lateDays(dr[0])) + " late");
    const tk = D.tasks.rows; if (tk.length) { const n = new Map(); tk.forEach((x) => n.set(x.who, (n.get(x.who) || 0) + 1)); const top = [...n].sort((a, b) => b[1] - a[1])[0]; put(6.5, "Finish " + s_(tk.length, "late task"), top[0] + (n.size > 1 ? " and " + (n.size - 1) + " more" : ""), (n.size > 1 && top[1] > 1 ? top[0] + " has " + top[1] + ". " : "") + (tk.length > 1 ? "The oldest is " : "It is ") + days(most(tk, (x) => x.days)) + " late"); }
    const od = D.orders.filter((o) => o.now === "Late"); if (od.length) put(7, "Get " + s_(od.length, "late delivery", "late deliveries") + forP(one(od.map((o) => o.project))), (P(/^Delivery late/)[0] || {}).who || "Procurement", od.length > 1 ? "The oldest is " + days(most(od, (o) => -o.days)) + " late" : (od[0].what || od[0].no) + ", " + days(-od[0].days) + " late");
    P(/^Client has not answered/).slice(0, 1).forEach((x) => { const a = P(/^Client has not answered/); put(7.5, "Ask the client to answer " + s_(a.length, "drawing"), x.who, a.map((y) => y.what.replace("Client has not answered drawing ", "")).slice(0, 3).join(", ")); });
    P(/not fixed in time$/).forEach((x) => put(6.2, "Fix the late defects", x.who, x.what)); P(/below the minimum/).forEach((x) => put(7.8, "Order more stock", x.who, x.what)); P(/did not send a full report$/).forEach((x) => put(7.2, "Remind the team to report", "", x.what + ": " + x.who));
    return out.sort((a, b) => a.rank - b.rank);
  }
  function headline(D) {
    const n = D.projects.length, b = D.projects.filter((p) => p.late).length, Q = D.quality, t = [], w = D.waiting.filter((x) => x.role !== "Client").length;
    if (Q && Q.incidents) t.push(s_(Q.incidents, "accident") + " today.");
    if (n) t.push(!b ? "No project is behind the plan." : b === n ? (n === 1 ? "The project is behind the plan." : n === 2 ? "Both projects are behind the plan." : "All " + n + " projects are behind the plan.") : b + " of " + n + " projects " + (b === 1 ? "is" : "are") + " behind the plan.");
    if (w) t.push(s_(w, "item") + (w === 1 ? " waits" : " wait") + " for a decision."); else if (!(D.off || {}).waiting) t.push("Nothing waits for a decision.");
    return t.join(" ");
  }

  // ---------- the sites: one block for each, from the reports and photos of the day ----------
  const flat = (t) => t.toLowerCase().replace(/[^a-z0-9ក-៿]+/g, " ").trim(), head = (t) => /^[IVX]+\s*[.)]/.test(t) || /^[A-Za-z]{2,4}\s+works?\s*:?$/i.test(t); // "II. Tomorrow plan", "MEP Work" are only headings
  function sites(D) {
    const known = new Set(D.projects.map((p) => p.name)), out = [];
    const words = (t) => new Set(flat(t).split(" ").filter((x) => x.length > 3)), find = (name, by) => out.find((s) => s.name === name) || (known.has(name) ? null : out.find((s) => { if (known.has(s.name) || !s.by.includes(by)) return false; const a = words(name); return [...words(s.name)].filter((x) => a.has(x)).length > 1; })); // a typed name written in two ways by one person
    const get = (name, by) => { let s = find(name, by); if (!s) out.push((s = { name, by: [], reps: [], photos: [] })); if (by && !s.by.includes(by)) s.by.push(by); return s; };
    D.reports.filter((r) => r.team === "Site").forEach((r) => get(r.project, r.by).reps.push(r));
    D.photos.filter((g) => g.team === "Site").forEach((g) => g.photos.forEach((x) => get(g.project, x.by).photos.push(x)));
    return out.map((s) => {
      const list = (h, what) => { const seen = new Set(); return s.reps.filter((r) => !what || r.what === what).flatMap((r) => r.parts.filter(([k]) => k === h).flatMap(([, a]) => a)).filter((t) => { const k = flat(t); if (head(t) || seen.has(k)) return false; seen.add(k); return true; }); };
      const eod = s.reps.some((r) => r.what === "End of day"), ot = s.reps.filter((r) => r.what === "Overtime"), done = list("Work done", "End of day"), extra = list("Work done", "Overtime").filter((t) => !done.some((x) => flat(x) === flat(t)));
      // the newest work first: End of day photos, then Overtime, then Morning; spread over the whole report
      const pool = ["End of day", "Overtime", "Morning"].map((w) => s.photos.filter((x) => x.what === w)), show = []; pool.forEach((a) => { const n = Math.min(NPH - show.length, a.length); for (let i = 0; i < n; i++) show.push(a[Math.floor(i * a.length / n)]); });
      return { name: s.name, by: s.by.join(", "), workers: most(s.reps.filter((r) => r.what !== "Overtime"), (r) => r.workers || 0), ot: ot.map((r) => r.ot).filter(Boolean)[0] || "", left: eod || extra.length ? ["Done today", done.concat(extra.map((t) => "Overtime: " + t))] : ["Plan today", list("Plan today")], next: list("Plan for tomorrow"), bad: list("Problems"), show, all: s.photos.length };
    });
  }

  function short(D, measure, sizes) {
    sizes = Object.assign({}, sizes); D.photos.forEach((g) => g.photos.forEach((x) => { if (x.s && !sizes[x.ref]) sizes[x.ref] = x.s; }));
    const pages = [], P = pen(measure), { wide, box, say, pic, wrap } = P, off = D.off || {}, K = D.kpi, M = D.money; let y = 0, name = "";
    const page = (title) => { name = title; pages.push({ title: title || "Daily report", w: W, h: H, ops: (P.ops = []) }); if (title) { say(title, L, 62, 23, 800); say(longDate(D.day), R, 61, 13, 400, C.soft, { right: true }); box(L, 76, CW, 2, C.g); y = 92; } };
    const need = (h) => { if (y + h <= END) return false; page(name || "Summary"); return true; };
    const h2 = (t, keep) => { need(34 + (keep || 40)); say(t, L, y + 19, 17, 800, C.g2); y += 28; };
    const rule = () => box(L, y - 1, CW, 1, C.line), more = (n) => { if (n > 0) { need(20); say("and " + n + " more in GID", L, y + 14, 12, 400, C.soft); y += 20; } };
    // figures in one row: [big, note, bad]
    const figures = (a) => { const g = 14, w = (CW - g * (a.length - 1)) / a.length, notes = a.map((c) => wrap(c[1], w, 13, 400, 3)), h = 30 + Math.max(...notes.map((n) => n.length)) * 17; need(h + 8); a.forEach((c, i) => { const x = L + i * (w + g); let z = 23; while (z > 13 && wide(c[0], z, 800) > w) z--; say(c[0], x, y + 24, z, 800, c[2] ? C.bad : C.ink); notes[i].forEach((q, j) => say(q, x, y + 43 + j * 17, 13, 400, C.soft)); }); y += h + 12; };
    // a plain table: cols [head, width, right]; a cell = text or { t, b, c }
    const table = (cols, rows, max, tight) => {
      const tot = cols.reduce((s, c) => s + c[1], 0), px = cols.map((c) => c[1] * CW / tot), heads = cols.some((c) => c[0]), top = () => { if (!heads) return; let x = L; cols.forEach((c, i) => { say(c[0], c[2] ? x + px[i] : x, y + 14, 12, 600, C.soft, { right: c[2] }); x += px[i]; }); y += 21; rule(); };
      const lines = (r) => r.map((c, i) => { const o = c && typeof c === "object" ? c : { t: c }; return Object.assign({ l: wrap(o.t, px[i] - (i < cols.length - 1 ? 12 : 0), 13, o.b ? 700 : 400, tight ? 1 : 3) }, o); });
      top(); rows.slice(0, max).forEach((r) => { const c = lines(r), h = 11 + Math.max(1, ...c.map((q) => q.l.length)) * 17; if (need(h)) top(); let x = L; c.forEach((q, i) => { q.l.forEach((t, j) => say(t, cols[i][2] ? x + px[i] : x, y + 18 + j * 17, 13, q.b ? 700 : 400, q.c || C.ink, { right: cols[i][2] })); x += px[i]; }); y += h; rule(); });
      more(rows.length - max); y += tight ? 5 : 12;
    };
    // draw a part on one page: when it does not fit, draw it again with shorter lists (level 0 = everything); a day that needs two pages anyway keeps the longer lists
    const fit = (levels, draw) => { const n = pages.length, at = y, ops = P.ops, k = ops && ops.length, nm = name, back = () => { pages.length = n; y = at; name = nm; P.ops = ops; if (ops) ops.length = k; }; for (let i = 0; i < levels; i++) { draw(i); if (pages.length <= n + 1) return; back(); } draw(1); };
    const B = (t) => ({ t, b: 1 }), red = (t) => ({ t, b: 1, c: C.bad });

    // ---- page 1 ----
    fit(4, (lv) => { page(""); pic("logo", L, 36, 135, 40, 0, "contain"); say("Daily report", R, 53, 20, 800, C.ink, { right: true }); say(longDate(D.day), R, 73, 13.5, 400, C.soft, { right: true }); y = 96;
    if (!off.short) { const t = wrap(headline(D), CW, 25, 800, 3); t.forEach((q, i) => say(q, L, y + 24 + i * 32, 25, 800)); y += t.length * 32 + 14; }
    const act = actions(D);
    if (act.length) {
      h2("What needs action", 100);
      act.slice(0, lv > 2 ? 4 : 5).forEach((a, i) => { const ww = 170, tw = CW - 30 - ww - 14, t = wrap(a.t, tw, 15, 700, 2), n = wrap(a.note, tw, 13, 400, 2), w = wrap(a.who, ww, 14, 700, 2), h = 15 + t.length * 19 + n.length * 17; need(h); say(String(i + 1), L, y + h / 2 + 4, 15, 800, C.g2);
        t.forEach((q, j) => say(q, L + 30, y + 21 + j * 19, 15, 700)); n.forEach((q, j) => say(q, L + 30, y + 21 + t.length * 19 - 1 + j * 17, 13, 400, C.soft)); w.forEach((q, j) => say(q, R, y + h / 2 + 5 + (j - (w.length - 1) / 2) * 17, 14, 700, C.ink, { right: true })); y += h; rule(); });
      if (act.length > (lv > 2 ? 4 : 5)) { const t = wrap("Also: " + act.slice(lv > 2 ? 4 : 5).map((a) => a.t.charAt(0).toLowerCase() + a.t.slice(1)).join(", ") + ".", CW, 13, 400, 2); need(t.length * 17 + 8); t.forEach((q, j) => say(q, L, y + 19 + j * 17, 13, 400, C.soft)); y += t.length * 17 + 8; }
      y += 14;
    }
    if (D.projects.length) {
      h2("Projects", 60);
      const show = lv > 1 ? D.projects.slice().sort((a, b) => (b.gap || -99) - (a.gap || -99)).slice(0, lv > 2 ? 6 : 9) : D.projects;
      if (lv) show.forEach((p) => { const x = L + 220, bw = 150, f = (v) => Math.max(0, Math.min(100, v || 0)) * bw / 100; need(29); say(wrap(p.name, 210, 13.5, 700, 1)[0], L, y + 19, 13.5, 700); box(x, y + 9, bw, 11, C.track, 5.5); if (f(p.done) > 0) box(x, y + 9, f(p.done), 11, C.g2, Math.min(5.5, f(p.done) / 2)); if (p.plan != null) box(x + Math.min(bw - 2, f(p.plan)), y + 6, 2.5, 17, C.ink); // many projects: one line for each
        say(pct(p.done) + (p.plan == null ? "" : ", plan " + pct(p.plan)), x + bw + 14, y + 19, 13, 400, C.soft); say(p.plan == null ? "No plan yet" : p.late ? p.gap + " points behind" : "On plan", R, y + 19, 13, 700, p.late ? C.bad : C.g2, { right: true }); y += 29; rule(); });
      else show.forEach((p) => { const nm = wrap(p.name, 224, 15, 700, 2), h = 34 + nm.length * 18, x = L + 240, bw = 268, f = (v) => Math.max(0, Math.min(100, v || 0)) * bw / 100; need(h);
        nm.forEach((q, j) => say(q, L, y + 22 + j * 18, 15, 700)); say(p.left != null && p.left < 0 && p.done < 100 ? "Finish date passed" : p.end ? "Finish " + date(p.end, true) : "No finish date", L, y + 22 + nm.length * 18 - 1, 13, 400, C.soft);
        box(x, y + 11, bw, 14, C.track, 7); if (f(p.done) > 0) box(x, y + 11, f(p.done), 14, C.g2, Math.min(7, f(p.done) / 2)); if (p.plan != null) box(x + Math.min(bw - 3, f(p.plan)), y + 7, 3, 22, C.ink);
        say(pct(p.done) + " done" + (p.plan == null ? ", no plan yet" : ", plan " + pct(p.plan) + " (black line)"), x, y + 45, 13, 400, C.soft); say(p.plan == null ? "" : p.late ? p.gap + " points behind" : "On plan", R, y + 22, 14.5, 700, p.late ? C.bad : C.g2, { right: true }); say(s_(p.workers, "worker"), R, y + 45, 13, 400, C.soft, { right: true }); y += h; rule(); });
      more(D.projects.length - show.length); y += 14;
    }
    if (M) {
      h2("Money", 80); figures([[usd(M.owe), M.late ? "Clients owe us, " + usd(M.late) + " is late" : "Clients owe us, nothing late", M.late], [usd(M.weOwe), "We owe suppliers"], [usd(M.inToday), "Received today, " + usd(M.received) + " in total"], [usd(M.outToday), "Paid today"]]);
      const b = D.budget.filter((x) => x.budget).sort((a, b) => b.used - a.used).slice(0, 2), no = D.budget.filter((x) => !x.budget).map((x) => x.name), t = b.map((x) => x.name + " has used " + pct(x.used) + " of its " + usd(x.budget) + " budget.").concat(no.length ? ["No budget in GID yet: " + no.slice(0, 3).join(", ") + (no.length > 3 ? " and " + (no.length - 3) + " more" : "") + "."] : []).join(" ");
      if (t) { const a = wrap(t, CW, 13.5, 400, 4); need(a.length * 18); a.forEach((q, j) => say(q, L, y + 12 + j * 18, 13.5, 400)); y += a.length * 18 + 14; }
    }
    if (!off.short) { h2("The day in numbers", 80); const no = K.expected - K.reported; figures([[String(K.reports), "Team reports, " + (no ? no + (no === 1 ? " person" : " people") + " not complete" : "none missing"), no], [String(K.workers), "Workers on the projects" + (K.before ? ", " + K.before + " the day before" : "")]].concat(off.tasks ? [] : [[String(D.tasks.late), "Late tasks, " + D.tasks.open + " open", D.tasks.late]], D.quality ? [[String(D.quality.incidents), "Accidents, " + s_(D.quality.defectsOpen, "open defect"), D.quality.incidents]] : [])); }
    });

    // ---- page 2: on site ----
    const st = off.projects && off.photos ? [] : sites(D), quiet = off.projects ? [] : D.projects.filter((p) => !p.reports && !st.some((s) => s.name === p.name));
    if (st.length || quiet.length) {
      page("On site"); const col = (CW - 24) / 2;
      const lay = (blocks) => { const o = []; blocks.filter((b) => b[1].length).forEach(([h, a, bad]) => { o.push([h, bad ? C.bad : C.g2, 700, o.length ? 8 : 0]); a.slice(0, MAXLINES).forEach((t) => wrap(t, col - 16, 13.5, 400, 2).forEach((q, i) => o.push([q, C.ink, 400, 0, !i, bad]))); if (a.length > MAXLINES) o.push(["and " + (a.length - MAXLINES) + " more in GID", C.soft, 400, 0]); }); return { o, h: o.reduce((s, q) => s + 18 + q[3], 0) }; };
      const put = (c, x) => { let z = y; c.o.forEach(([t, k, w, gap, dot, bad]) => { z += gap; if (dot) box(x + 2, z + 7, 4, 4, bad ? C.bad : C.g2, 2); say(t, x + (dot === undefined ? 0 : 14), z + 13, w === 700 ? 13 : 13.5, w, k); z += 18; }); };
      st.forEach((s, i) => {
        const text = off.projects ? { l: lay([]), r: lay([]) } : { l: lay([s.left]), r: lay([["Tomorrow", s.next], ["Problems", s.bad, 1]]) }, th = Math.max(text.l.h, text.r.h), ph = off.photos ? [] : s.show, rt = ph.map((x) => { const z = sizes[x.ref]; return z && z[1] ? Math.max(0.5, Math.min(2.2, z[0] / z[1])) : 4 / 3; }), gap = 8;
        const hh = ph.length ? Math.min(118, (CW - gap * (ph.length - 1)) / rt.reduce((a, b) => a + b, 0)) : 0;
        if (y + 32 + th + (hh ? hh + 10 : 0) > END && y > 100) page("On site");
        const info = off.projects ? s.by : [s.by, s_(s.workers, "worker"), s.ot && "overtime " + s.ot].filter(Boolean).join(", "), iw = Math.min(wide(info, 13, 400), 340); say(wrap(s.name, CW - iw - 20, 17, 800, 1)[0], L, y + 17, 17, 800); say(wrap(info, 345, 13, 400, 1)[0], R, y + 16, 13, 400, C.soft, { right: true }); y += 28;
        if (!th && !off.projects) { say("No text in the report.", L, y + 13, 13.5, 400, C.soft); y += 20; } put(text.l, L); put(text.r, L + col + 24); y += th;
        if (hh) { y += 8; let x = L; ph.forEach((p, j) => { const w = hh * rt[j]; box(x, y, w, hh, C.track, 6); pic(p.ref, x, y, w, hh, 6, "cover"); x += w + gap; }); y += hh + 2; }
        y += 12; if (i < st.length - 1) { rule(); y += 10; }
      });
      if (quiet.length) { const a = wrap("No site report today: " + quiet.map((p) => p.name).join(", ") + ".", CW, 13.5, 700, 4); need(a.length * 18 + 10); a.forEach((q, j) => say(q, L, y + 18 + j * 18, 13.5, 700, C.bad)); y += a.length * 18 + 10; }
    }

    // ---- page 3: design and office ----
    const parts = [], part = (t, cols, rows, max) => { if (rows.length) parts.push([t, cols, rows, max]); };
    const work = (who) => D.reports.filter((r) => r.team === "Design" && r.by === who).flatMap((r) => r.parts.filter(([h]) => !/^(Next, |Problem, |Notes$|Tomorrow$)/.test(h)).map(([h, a]) => h + ": " + a.join("; "))).join(". ");
    part("Design team", [["Who", 22], ["Work today", 64], ["Late tasks", 14, 1]], D.team.filter((t) => t.sent || t.away || t.late).map((t) => [B(t.who), t.away ? { t: "On leave", c: C.soft } : t.sent ? work(t.who) || t.on || "Report sent" : { t: "No report today", c: C.bad }, t.late ? red(String(t.late)) : "0"]), 14);
    part("Drawings", [["Project", 26], ["Drawing", 54], ["Now", 20, 1]], D.drawings.slice().sort((a, b) => lateDays(b) - lateDays(a)).map((d) => [B(d.project), d.title || d.no, lateDays(d) ? { t: d.now, c: C.bad } : d.now]), 8);
    const wait = (w) => (w.days ? "Waits for " + w.role + ", " + days(w.days) : "New, for " + w.role);
    part("Requests, orders and claims", [["", 18], ["", 54], ["", 28, 1]], D.waiting.map((w) => [B(w.no || "Decision"), [w.project || "Office", w.what, w.amount && usd(w.amount)].filter(Boolean).join(", "), w.days >= 3 ? { t: wait(w), c: C.bad } : wait(w)])
      .concat(D.orders.map((o) => [B(o.no), [o.project, o.what, o.amount && usd(o.amount)].filter(Boolean).join(", "), o.now === "Late" ? { t: "Delivery late, " + days(-o.days), c: C.bad } : o.now === "On order" && o.need ? "Needed on " + date(o.need) : o.now]),
        D.claims.map((c) => [B(c.name), c.project + ", " + usd(c.amount), c.late ? { t: "Payment is late", c: C.bad } : c.now === "Invoiced" && c.due ? "Client pays by " + date(c.due) : c.now === "Paid" ? "Paid" : c.next])), 12);
    part("Invoices in the next 14 days", [["", 18], ["", 54], ["", 28, 1]], D.upcoming.map((x) => [B(x.dir === "in" ? "We receive" : "We pay"), [x.party || x.no, x.project, usd(x.amount)].filter(Boolean).join(", "), x.days < 0 ? { t: days(-x.days) + " late", c: C.bad } : date(x.due)]), 6);
    part("Leave", [["", 26], ["", 46], ["", 28, 1]], D.leave.map((l) => [B(l.who), l.why, date(l.from) + (l.to !== l.from ? " to " + date(l.to) : "") + (/Waiting/.test(l.now) ? ", not approved yet" : "")]), 6);
    if (D.missing.length) parts.splice(parts.length && parts[0][0] === "Design team" ? 1 : 0, 0, ["Reports not complete", null, [D.missing.map((m) => m.who + (m.team === "Site" && !/ and /.test(m.what) ? " (" + m.what + ")" : "")).join(", ") + "."], 1]);
    part("Stock", [["", 40], ["", 32], ["", 28, 1]], D.stock.map((s) => [B(s.item), [s.where + (s.to ? " to " + s.to : ""), s.project].filter(Boolean).join(", "), (s.qty > 0 ? "In " : "Out ") + Math.abs(s.qty) + " " + s.unit]).concat(D.low.map((x) => [B(x.item), "Minimum " + x.min + " " + x.unit, { t: "Only " + x.left + " " + x.unit + " left", c: C.bad }])), 6);
    part("Quality and safety", [["", 54], ["", 26], ["", 20, 1]], (D.quality ? D.quality.rows : []).map((q) => [B(q.what), q.project, /fail|late/i.test(q.now) ? { t: q.now, c: C.bad } : q.now]), 6);
    part("New business", [["", 30], ["", 42], ["", 28, 1]], D.business.map((v) => [B(v.client || v.no), [v.work, v.where].filter(Boolean).join(", "), v.late ? { t: "Quote was due " + date(v.quote), c: C.bad } : v.quote ? "Quote by " + date(v.quote) : v.now]), 5);
    part("Next working day, " + longDate(D.nextDay).replace(/ \d{4}$/, ""), [["", 18], ["", 54], ["", 28, 1]], D.next.filter((n) => n.kind !== "Site work").map((n) => [B(n.kind), n.what + (n.project ? ", " + n.project : ""), n.who]), 6);
    fit(5, (lv) => { if (parts.length) { if (name === "On site" && y < 560) { name = "Design and office"; y += 26; say(name, L, y + 20, 23, 800); box(L, y + 34, CW, 2, C.g); y += 50; } else page("Design and office"); // half a page is free: go on there
      parts.forEach(([t, cols, rows, max]) => { h2(t, 60); if (cols) return table(cols, rows, Math.max(2, Math.ceil(max * [1, 0.75, 0.55, 0.4, 0.25][lv])), lv > 2);
      const a = wrap(rows[0], CW, 13, 400, lv > 1 ? 2 : 4); a.forEach((q, j) => say(q, L, y + 13 + j * 17, 13, 400)); y += a.length * 17 + 14; }); }
    const none = nothingIn(D); if (none.length) { const a = wrap("Nothing new today in " + none.join(", ") + ".", CW, 13, 400, 3); need(a.length * 17 + 6); a.forEach((q, j) => say(q, L, y + 13 + j * 17, 13, 400, C.soft)); }
    });

    pages.forEach((p, i) => { P.ops = p.ops; box(L, 1078, CW, 1, C.line); say("All " + s_(K.reports, "report") + " and " + s_(K.photos, "photo") + " are in GID, menu Executive report. For the MD, QS and project managers only.", L, 1095, 10.5, 400, C.soft); say("Page " + (i + 1) + " of " + pages.length, R, 1095, 10.5, 400, C.soft, { right: true }); });
    return pages;
  }
  short.photos = (D) => sites(D).flatMap((s) => s.show); short.actions = actions; short.headline = headline;
  globalThis.GID_DAILY_SHORT = short;
})();
