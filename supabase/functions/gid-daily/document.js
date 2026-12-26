// GID Management System · v144: the daily executive report as a full document (A4 pages, asked by Jack: two PDFs, 1 full document, 2 presentation).
//   GID_DAILY_DOCUMENT(report, measure, sizes) → pages made of the same drawing steps as the slides (GID_DAILY_SLIDES.svg and .pdf draw both)
// The same facts and tables as the presentation, nothing cut off, plus every site and design report word for word.
(function () {
  const S = globalThis.GID_DAILY_SLIDES, { pen, tables, keyCards, moneyCards, qualityCards, nothingIn, C, date, s_, pct, longDate } = S;
  const W = 794, H = 1123, L = 48, R = 746, CW = R - L, TOP = 84, END = 1062;

  globalThis.GID_DAILY_DOCUMENT = function (D, measure, sizes) {
    sizes = Object.assign({}, sizes); D.photos.forEach((g) => g.photos.forEach((x) => { if (x.s && !sizes[x.ref]) sizes[x.ref] = x.s; }));
    const pages = [], P = pen(measure), { wide, box, say, pic, wrap } = P, B = tables(D), off = D.off || {}; let y = 0, no = 0;
    const page = () => { pages.push({ title: "Page " + (pages.length + 1), w: W, h: H, ops: (P.ops = []) }); if (pages.length > 1) { pic("logo", L, 28, 130, 28, 0, "contain"); say("Daily executive report · " + longDate(D.day), R, 47, 11, 700, C.soft, { right: true }); box(L, 64, CW, 1, C.line); } y = TOP; };
    const need = (h) => { if (y + h > END) { page(); return true; } return false; };
    const small = (kind, t, x, yy) => { const c = { ok: ["#dff1e3", "#1f6b38"], wr: ["#fff1d2", "#8a5a00"], bd: ["#fbe1df", "#a3302b"] }[kind] || ["#eef3ee", "#5d6e63"], w = wide(t, 10.5, 700) + 16; box(x, yy - 13, w, 19, c[0], 9.5); say(t, x + 8, yy, 10.5, 700, c[1]); return w; };
    const section = (title, keep) => { if (y > TOP) y += 14; need(34 + (keep || 90)); no++; box(L, y, 5, 22, C.g2, 2.5); say(no + ". " + title, L + 14, y + 17, 17, 800, C.deep); y += 34; };
    const sub = (title, note, keep) => { need(24 + (keep || 0)); say(title, L, y + 12, 13, 800, C.deep); if (note) say(note, R, y + 12, 11, 700, C.soft, { right: true }); y += 22; };

    // cards with one figure, four or three in a row
    function cards(list, n) {
      const g = 10, w = (CW - (n - 1) * g) / n, h = 74;
      for (let i = 0; i < list.length; i += n) { need(h + g);
        list.slice(i, i + n).forEach(([a, b, note, tone], k) => { const x = L + k * (w + g); let z = 23; box(x, y, w, h, C.box, 9, C.edge); say(wrap(a.toUpperCase(), w - 24, 9, 700, 1)[0], x + 12, y + 18, 9, 700, C.soft); while (z > 11 && wide(b, z, 800) > w - 24) z--;
          say(b, x + 12, y + 44, z, 800, tone === "bad" ? C.bad : C.deep); if (note) say(wrap(note, w - 24, 10.5, 700, 1)[0], x + 12, y + 62, 10.5, 700, tone === "bad" ? C.bad : tone ? C.warn : C.g2); }); y += h + g; }
    }
    // a table over as many pages as it needs; the head is repeated, a text is never cut off
    function table(b) {
      if (!b.rows.length) return;
      const tot = b.cols.reduce((s, c) => s + c.w, 0), cols = b.cols.map((c) => Object.assign({}, c, { px: (c.w * CW) / tot })), Z = 11.5, LH = 15.5;
      const rows = b.rows.map((r) => { const cells = cols.map((c) => { const v = c.get(r), o = v == null ? { t: "" } : typeof v === "object" ? v : { t: String(v) }, w = c.px - 16; return Object.assign({}, o, { lines: o.tag || o.bar ? [] : wrap(o.t, w, Z, o.b ? 700 : 400, 40), subs: o.sub ? wrap(o.sub, w, 10, 400, 4) : [] }); });
        return { cells, h: Math.max(28, ...cells.map((c) => 13 + c.lines.length * LH + c.subs.length * 13)), hot: b.hot && b.hot(r) }; });
      const head = (again) => { if (b.title) sub(b.title + (again ? " (more)" : ""), again ? "" : b.note); box(L, y, CW, 24, C.g); let x = L; cols.forEach((c) => { say(wrap(c.h, c.px - 12, 10.5, 700, 1)[0], c.right ? x + c.px - 8 : x + 8, y + 16, 10.5, 700, "#ffffff", { right: c.right }); x += c.px; }); y += 24; };
      need((b.title ? 22 : 0) + 24 + Math.min(300, rows[0].h + (rows[1] ? rows[1].h : 0))); head(false);
      rows.forEach((r) => {
        if (need(r.h)) head(true);
        if (r.hot) box(L, y, CW, r.h, "#fff8e6");
        let x = L; r.cells.forEach((c, i) => { const k = cols[i], X = k.right ? x + k.px - 8 : x + 8, o = { right: k.right };
          if (c.tag) small(c.tag, c.t, x + 8, y + 18); else if (c.bar) { const [done, plan] = c.bar, w = k.px - 16, f = (v) => Math.max(0, Math.min(100, v || 0)) * w / 100; box(x + 8, y + 8, w, 12, C.track, 3); if (plan) box(x + 8, y + 8, f(plan), 12, C.plan, 3); if (done) box(x + 8, y + 11, f(done), 6, C.g, Math.min(2, f(done) / 2)); if (plan != null) box(x + 8 + Math.min(w - 2, f(plan)), y + 7, 2, 14, C.soft); }
          c.lines.forEach((q, j) => say(q, X, y + 18 + j * LH, Z, c.b ? 700 : 400, c.c || C.ink, o)); c.subs.forEach((q, j) => say(q, X, y + 18 + c.lines.length * LH - 2 + j * 13, 10, 400, C.pale, o)); x += k.px; });
        y += r.h; box(L, y - 1, CW, 1, C.line);
      });
      y += 16;
    }
    // a part: its tables under one heading; a part without news is named in one line on the first page
    const part = (key, title, list) => { if (off[key]) return; const full = list.filter((b) => b.rows.length); if (!full.length) return; section(title); full.forEach((b) => table(full.length === 1 ? Object.assign({}, b, { title: "" }) : b)); };

    // ---- first page: the head of the weekly report ----
    page(); pic("logo", L, 40, 190, 42, 0, "contain"); say("Daily Executive Report", R, 58, 23, 800, C.deep, { right: true }); say(longDate(D.day), R, 79, 13, 700, C.g2, { right: true }); box(L, 98, CW, 3, C.g);
    const mt = new Date(Date.parse(D.made) + 7 * 36e5).toISOString(); say("For the MD, the QS team and the project managers", L, 120, 11, 400, C.soft); say("From " + date(D.prevDay) + " 18:30 to " + date(D.day) + " " + mt.slice(11, 16), R, 120, 11, 400, C.soft, { right: true }); y = 138;
    const none = nothingIn(D);
    if (!off.short) {
      section("Today at a glance"); cards(keyCards(D), D.money ? 3 : 4); y += 4;
      D.short.forEach((q) => { const a = wrap(q.t, CW - 24, 12.5, 400); need(a.length * 18 + 4); box(L + 6, y + 6, 6, 6, C.g2, 3); a.forEach((z) => { say(z, L + 22, y + 13, 12.5, 400); y += 18; }); y += 4; });
      if (none.length) { const a = wrap("Nothing to report today: " + none.join(", ") + ".", CW, 11, 400); need(a.length * 15 + 6); a.forEach((z) => { say(z, L, y + 14, 11, 400, C.soft); y += 15; }); y += 6; }
    }
    part("waiting", "Waiting for a decision", [B.waiting]);
    part("problems", "Problems to watch", [B.problems]);
    part("projects", "Progress and work today", [{ rows: D.projects, cols: [{ h: "Project", w: 26, get: (r) => ({ t: r.name, sub: r.pm ? "PM: " + r.pm : r.code, b: 1 }) }, { h: "Done, line = plan", w: 19, get: (r) => ({ bar: [r.done, r.plan] }) }, { h: "Done", w: 11, right: 1, get: (r) => ({ t: pct(r.done), b: 1 }) }, { h: "Plan", w: 11, right: 1, get: (r) => pct(r.plan) },
      { h: "", w: 15, get: (r) => (r.plan == null ? "No plan yet" : { t: r.late ? r.gap + " behind" : "On plan", tag: r.late ? "wr" : "ok" }) }, { h: "Workers", w: 12, right: 1, get: (r) => String(r.workers) }, { h: "Main work today", w: 36, get: (r) => ({ t: r.point, c: r.reports ? C.ink : C.soft }) }] }]);
    if (D.money) { section("Money and requests", 100); moneyCards(D).forEach(([h, a]) => { sub(h, "", 84); cards(a, 4); y += 4; }); }
    part("budget", "Budget by project", [B.budget]);
    part("claims", "Claims to clients", [B.claims]);
    part("upcoming", "Invoices in the next 14 days", [B.upIn, B.upOut].map((b) => Object.assign({}, b, { title: b.title.replace(", next 14 days", "") })));
    part("stock", "Stock", [B.stock, B.low]);
    part("orders", "Orders and deliveries", [B.orders]);
    part("leave", "Leave, today and the next 14 days", [B.leave]);
    part("missing", "Reports not complete", [B.missing]);
    part("tasks", "Late tasks", [B.tasks]);
    part("team", "Design team today", [B.team]);
    part("drawings", "Drawings", [B.drawings]);
    if (D.quality) { section("Quality and safety", 90); cards(qualityCards(D.quality), 3); y += 4; table(B.quality); }
    part("business", "Site visits and quotations", [B.business]);
    part("next", "Plan for " + longDate(D.nextDay).replace(/ \d{4}$/, ""), [B.next]);

    // ---- every report word for word ----
    if (D.reports.length) {
      section("Every site and design report", 120); let now = "";
      D.reports.forEach((r) => {
        if (r.project !== now) { now = r.project; if (y > TOP) y += 4; const t = wrap(now, CW - 24, 13, 800, 2), h = t.length * 17 + 9; need(h + 90); box(L, y, CW, h, "#eaf4ec", 5); t.forEach((z, i) => say(z, L + 12, y + 18 + i * 17, 13, 800, C.deep)); y += h + 8; }
        need(54); const w = small(r.what === "Overtime" ? "wr" : "ok", r.what, L, y + 14);
        say(wrap([r.by, [r.date && date(r.date), r.at].filter(Boolean).join(" "), r.ot && "Overtime " + r.ot, r.workers != null && s_(r.workers, "worker"), r.weather].filter(Boolean).join(" · "), CW - w - 80, 12, 700, 1)[0], L + w + 10, y + 14, 12, 700); if (r.late) say("Sent late", R, y + 14, 11, 700, C.warn, { right: true }); y += 26;
        if (!r.parts.length) { say("No text in this report.", L + 12, y + 11, 11.5, 400, C.pale); y += 18; }
        r.parts.forEach(([h, a]) => { const bad = /^Problem/.test(h); need(34); say(wrap(h, CW - 12, 11, 700, 1)[0], L + 12, y + 11, 11, 700, bad ? C.bad : C.g2); y += 17;
          a.forEach((t) => { wrap(t, CW - 36, 11.5, 400).forEach((z, i) => { need(16); if (!i) box(L + 14, y + 6, 4, 4, bad ? C.bad : C.g2, 2); say(z, L + 26, y + 11, 11.5, 400); y += 16; }); }); y += 5; });
        y += 4; need(6); box(L, y - 2, CW, 1, C.line); y += 8;
      });
    }

    // ---- all photos: wide ones two in a row, upright ones three in a row ----
    if (D.photos.length) {
      section("All photos of the team's reports", 270);
      D.photos.forEach((g) => {
        const tall = (x) => { const s = sizes[x.ref]; return !!s && s[1] > s[0] * 1.05; }, rows = [];
        [[g.photos.filter((x) => !tall(x)), 2, 206], [g.photos.filter(tall), 3, 286]].forEach(([a, n, h]) => { for (let i = 0; i < a.length; i += n) rows.push([a.slice(i, i + n), n, h]); });
        rows.forEach(([a, n, h], k) => {
          const title = k ? "" : g.project; if (y + h + 36 + (title ? 24 : 0) > END) page(); if (title) { say(wrap(title, CW - 110, 13, 800, 1)[0], L, y + 13, 13, 800, C.deep); say(s_(g.photos.length, "photo"), R, y + 13, 11, 700, C.soft, { right: true }); y += 24; }
          const gap = 12, w = (CW - (n - 1) * gap) / n;
          a.forEach((x, i) => { const px = L + i * (w + gap), sz = sizes[x.ref], q = sz ? (sz[0] / sz[1]) / (w / h) : 1; box(px, y, w, h, C.track, 8); pic(x.ref, px, y, w, h, 8, q > 0.72 && q < 1.4 ? "cover" : "contain");
            say(wrap(x.cap || x.what, w - 4, 11, 700, 1)[0], px + 2, y + h + 14, 11, 700); say(wrap([x.by, x.cap ? x.what : "", [x.date && date(x.date), x.at].filter(Boolean).join(" ")].filter(Boolean).join(" · "), w - 4, 10, 400, 1)[0], px + 2, y + h + 27, 10, 400, C.pale); });
          y += h + 38;
        });
        y += 6;
      });
    }
    pages.forEach((p, i) => { P.ops = p.ops; box(L, 1078, CW, 1, C.line); say("Green In Design Management System · For the MD, QS and project managers only", L, 1095, 10, 400, C.pale); say("Page " + (i + 1) + " of " + pages.length, R, 1095, 10, 400, C.pale, { right: true }); });
    return pages;
  };
})();
