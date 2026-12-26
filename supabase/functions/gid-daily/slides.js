// GID Management System · v144: the daily executive report, part 2: the slides (1280 x 720, the look of the weekly client presentation).
//   GID_DAILY_SLIDES.build(report, measure, sizes) → slides, each a list of simple drawing steps (box, text, picture)
//   GID_DAILY_SLIDES.svg(slide)                    → the slide as SVG for the screen (the app puts the pictures on top)
//   GID_DAILY_SLIDES.pdf(tools, slides, files)     → the PDF, real text, the same in the app and in the Edge Function
// measure(text, size, weight) = width; sizes[ref] = [w, h] of a photo; files[ref] = { bytes, png } (also "logo" and "mark").
(function () {
  const W = 1280, H = 720, L = 56, R = 1224, TOP = 140, END = 650, CW = R - L;
  const C = { ink: "#17301f", g: "#1f6b3a", g2: "#2f8a4f", deep: "#1f5133", soft: "#5d6e63", pale: "#7b8b80", line: "#e3eae4", box: "#fbfdfb", edge: "#dfe8e1", track: "#eef3ee", plan: "#cfe0d3", warn: "#9a6a00", bad: "#a3302b" };
  const TAG = { ok: ["#dff1e3", "#1f6b38"], wr: ["#fff1d2", "#8a5a00"], bd: ["#fbe1df", "#a3302b"], no: ["#eef3ee", "#5d6e63"] };
  const KM = /[ក-៿᧠-᧿​-‍◌]/;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const date = (d, y) => { const [a, b, c] = String(d || "").split("-").map(Number); return a ? c + " " + MON[b - 1] + (y ? " " + a : "") : ""; };
  const longDate = (d) => DAY[new Date(d + "T00:00:00Z").getUTCDay()] + ", " + date(d, true);
  const usd = (v) => { if (v == null || v === "") return "—"; const n = Math.round(Number(v) * 100) / 100, a = Math.abs(n); return (n < 0 ? "-$" : "$") + a.toLocaleString("en-US", { minimumFractionDigits: a % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
  const pct = (v) => (v == null ? "—" : v + "%"), s_ = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");


  // the pencil: every step goes to P.ops (the page that is open now)
  function pen(measure) {
    const memo = new Map(), wide = (t, z, w) => { const k = z + "|" + w + "|" + t; let v = memo.get(k); if (v === undefined) memo.set(k, (v = measure(t, z, w))); return v; };
    const P = { ops: null };
    const box = (x, y, w, h, fill, r, edge) => P.ops.push({ t: "box", x, y, w, h, fill, r: r || 0, edge });
    const say = (t, x, y, z, w, col, o) => { t = String(t == null ? "" : t); if (!t) return 0; const n = wide(t, z, w || 400) + (o && o.ls ? o.ls * t.length : 0); P.ops.push({ t: "text", s: t, x: o && o.right ? x - n : o && o.mid ? x - n / 2 : x, y, z, w: w || 400, c: col || C.ink, ls: (o && o.ls) || 0 }); return n; };
    const pic = (ref, x, y, w, h, r, fit) => P.ops.push({ t: "pic", ref, x, y, w, h, r: r || 0, fit: fit || "contain" });
    // cut a text into lines that fit; the last allowed line ends with "…" when something is left
    const parts = (word) => (typeof Intl !== "undefined" && Intl.Segmenter ? [...new Intl.Segmenter("km", { granularity: "grapheme" }).segment(word)].map((x) => x.segment) : [...word]);
    function wrap(t, w, z, b, max) {
      const words = String(t == null ? "" : t).replace(/\s+/g, " ").trim().split(" "), out = []; let cur = "";
      for (const q of words) {
        if (wide(cur ? cur + " " + q : q, z, b) <= w) { cur = cur ? cur + " " + q : q; continue; }
        if (cur) out.push(cur); cur = q;
        if (wide(q, z, b) > w) { let c = ""; for (const g of parts(q)) { if (c && wide(c + g, z, b) > w) { out.push(c); c = ""; } c += g; } cur = c; }
      }
      if (cur) out.push(cur);
      if (max && out.length > max) { out.length = max; let g = parts(out[max - 1]); while (g.length && wide(g.join("").trim() + "…", z, b) > w) g.pop(); out[max - 1] = g.join("").trim() + "…"; }
      return out;
    }
    const para = (t, x, y, w, z, b, col, lh, max) => { const a = wrap(t, w, z, b, max); a.forEach((q, i) => say(q, x, y + i * lh, z, b, col)); return a.length * lh; };
    const tagW = (t) => wide(t, 13, 700) + 24;
    const tag = (kind, t, x, y) => { const c = TAG[kind] || TAG.no; box(x, y - 17, tagW(t), 25, c[0], 12.5); say(t, x + 12, y, 13, 700, c[1]); };
    return Object.assign(P, { wide, box, say, pic, wrap, para, tag, tagW });
  }
  // the parts that are on and have no news today
  const nothingIn = (D) => [["stock movement", "stock", D.stock], ["orders and deliveries", "orders", D.orders], ["leave", "leave", D.leave], ["claims", "claims", D.claims], ["invoices in the next 14 days", "upcoming", D.upcoming], ["drawings", "drawings", D.drawings], ["new business", "business", D.business], ["photos", "photos", D.photos], ["inspections and defects", "quality", D.quality ? D.quality.rows : []]]
    .filter(([, k, a]) => !(D.off || {})[k] && !a.length).map(([n]) => n);
  const keyCards = (D) => { const K = D.kpi, M = D.money, up = K.workers - K.before, no = K.expected - K.reported; return [["Workers on site", String(K.workers), K.before ? (up === 0 ? "Same as " : (up > 0 ? "+" : "-") + Math.abs(up) + " from ") + date(D.prevDay) : "On " + s_(K.projects, "project")],
    ["People who reported", K.reported + " of " + K.expected, no ? no + " not complete" : "Everybody reported", no ? "wr" : ""], ["Waiting for a decision", String(K.waiting), K.forMd ? K.forMd + " for the MD" : "None for the MD", K.forMd ? "wr" : ""],
    ["Requests today", String(K.isNew), K.approved + " approved, " + K.rejected + " rejected"]].concat(M ? [["Received today", usd(M.inToday), "Clients owe us " + usd(M.owe), M.late ? "wr" : ""], ["Paid today", usd(M.outToday), "We owe " + usd(M.weOwe)]] : []); };
  const moneyCards = (D) => { const K = D.kpi, M = D.money; return [
    ["Running projects", [["Budget", usd(M.budget), M.withBudget == null ? "" : s_(M.withBudget, "project") + " with a budget"], ["Spent", usd(M.spent), M.budget ? Math.round(M.spent * 1000 / M.budget) / 10 + "% of the budget" : "Bills booked to projects"], ["Ordered, no bill yet", usd(M.ordered), "Open purchase orders"], ["Left", usd(M.left), "Budget minus spent and ordered", M.budget && M.left < 0 ? "bad" : ""]]],
    ["Clients and bills", [["Billed to clients", usd(M.billed), "Received " + usd(M.received)], ["Clients owe us", usd(M.owe), M.late ? usd(M.late) + " is late" : "Nothing late", M.late ? "wr" : ""], ["We owe", usd(M.weOwe), "Bills not paid"], ["Today", usd(Math.round((M.inToday - M.outToday) * 100) / 100), "In " + usd(M.inToday) + ", out " + usd(M.outToday)]]],
    ["Requests", [["Waiting", String(K.waiting), K.forMd ? K.forMd + " for the MD" : "None for the MD", K.forMd ? "wr" : ""], ["New today", String(K.isNew), "Sent by the team"], ["Approved today", String(K.approved), "All steps done"], ["Rejected today", String(K.rejected), "Reason is in the request"]]]]; };
  const qualityCards = (Q) => [["Safety talks", String(Q.toolbox), "Today"], ["Accidents", String(Q.incidents), Q.incidents ? "Look at the report" : "No accident", Q.incidents ? "bad" : ""], ["Near misses", String(Q.near), "Today", Q.near ? "wr" : ""], ["Inspections", String(Q.inspections), Q.passed + " passed, " + Q.failed + " failed", Q.failed ? "wr" : ""], ["New defects", String(Q.defectsNew), Q.defectsClosed + " closed today"], ["Open defects", String(Q.defectsOpen), Q.defectsLate + " late", Q.defectsLate ? "wr" : ""]];
  const lateTag = (days) => (days < 0 ? { t: s_(-days, "day") + " late", tag: "bd" } : { t: days === 0 ? "Today" : days === 1 ? "Tomorrow" : "In " + days + " days", tag: days <= 3 ? "wr" : "no" });
  // every table of the report, one time for both files: rows and columns { h, w, right, get }. A cell = text or { t, sub, b, tag, c }
  function tables(D) {
    const io = (d) => D.upcoming.filter((x) => x.dir === d), tot = (a) => a.reduce((s, x) => s + x.amount, 0);
    const invCols = (who) => [{ h: who, w: 30, get: (r) => ({ t: r.party || "—", sub: r.no, b: 1 }) }, { h: "Project", w: 28, get: (r) => r.project || "Office" }, { h: "Amount", w: 16, right: 1, get: (r) => ({ t: usd(r.amount), b: 1 }) }, { h: "Deadline", w: 14, get: (r) => date(r.due) }, { h: "When", w: 14, get: (r) => lateTag(r.days) }];
    const q_ = (v, u) => Number(v).toLocaleString("en-US") + (u ? " " + u : "");
    function two(a) { const h = Math.ceil(a.length / 2); return a.slice(0, h).map((x, i) => [x, a[h + i]]); }
    return {
      waiting: { rows: D.waiting, hot: (r) => r.role === "MD", cols: [{ h: "What", w: 46, get: (r) => ({ t: r.what, sub: r.no, b: 1 }) }, { h: "Project", w: 24, get: (r) => r.project || "Office" }, { h: "Amount", w: 13, right: 1, get: (r) => usd(r.amount) },
      { h: "Waiting", w: 13, get: (r) => ({ t: r.days ? s_(r.days, "day") : "Today", tag: r.days >= 7 ? "bd" : r.days >= 3 ? "wr" : "ok" }) }, { h: "Who decides", w: 22, get: (r) => ({ t: r.role, sub: r.who, b: 1 }) }] },
      budget: { rows: D.budget, hot: (r) => r.budget && r.left < 0, cols: [{ h: "Project", w: 32, get: (r) => ({ t: r.name, b: 1 }) }, { h: "Budget", w: 15, right: 1, get: (r) => (r.budget ? usd(r.budget) : "Not set") }, { h: "Spent", w: 15, right: 1, get: (r) => usd(r.spent) }, { h: "Ordered", w: 14, right: 1, get: (r) => usd(r.ordered) },
      { h: "Left", w: 15, right: 1, get: (r) => (r.budget ? { t: usd(r.left), b: 1, c: r.left < 0 ? C.bad : C.g } : "—") }, { h: "Used", w: 12, right: 1, get: (r) => pct(r.used) }, { h: "Work done", w: 12, right: 1, get: (r) => pct(r.done) }] },
      problems: { rows: D.problems, hot: (r) => r.level === 0, cols: [{ h: "", w: 10, get: (r) => ({ t: ["Urgent", "High", "Watch", "Note"][r.level], tag: ["bd", "bd", "wr", "no"][r.level] }) }, { h: "Problem", w: 52, get: (r) => ({ t: r.what, b: r.level < 2 }) }, { h: "Project", w: 20, get: (r) => r.project || "Company" }, { h: "Who acts", w: 19, get: (r) => r.who }, { h: "Next step", w: 20, get: (r) => r.next }] },
      claims: { title: "Claims to clients", rows: D.claims, cols: [{ h: "Claim", w: 16, get: (r) => ({ t: r.name, b: 1 }) }, { h: "Project", w: 30, get: (r) => r.project }, { h: "Amount", w: 16, right: 1, get: (r) => ({ t: usd(r.amount), b: 1 }) }, { h: "Where it is now", w: 20, get: (r) => ({ t: r.now, tag: r.now === "Paid" ? "ok" : r.late ? "bd" : r.now === "Draft" ? "no" : "wr" }) }, { h: "Next step", w: 28, get: (r) => ({ t: r.next, sub: r.due ? "Deadline " + date(r.due) : "" }) }] },
      upIn: { title: "Money we receive, next 14 days", note: "Total " + usd(tot(io("in"))), rows: io("in"), hot: (r) => r.days < 0, cols: invCols("Client") },
      upOut: { title: "Money we pay, next 14 days", note: "Total " + usd(tot(io("out"))), rows: io("out"), hot: (r) => r.days < 0, cols: invCols("Paid to") },
      stock: { title: "Stock movement today", rows: D.stock, cols: [{ h: "Item", w: 30, get: (r) => ({ t: r.item, b: 1 }) }, { h: "In / out", w: 16, get: (r) => ({ t: (r.qty > 0 ? "In " : "Out ") + q_(Math.abs(r.qty), r.unit), b: 1, c: r.qty > 0 ? C.g : C.warn }) }, { h: "Store", w: 24, get: (r) => ({ t: r.where + (r.to ? " to " + r.to : ""), sub: r.type }) }, { h: "Project", w: 20, get: (r) => r.project || "—" }, { h: "By", w: 16, get: (r) => r.by }, { h: "Left in all stores", w: 18, right: 1, get: (r) => ({ t: q_(r.left, r.unit), sub: r.low ? "Below the minimum" : "", b: 1, c: r.low ? C.bad : C.ink }) }] },
      orders: { title: "Orders and deliveries", rows: D.orders, hot: (r) => r.now === "Late", cols: [{ h: "Order", w: 36, get: (r) => ({ t: r.what || r.no, sub: [r.no, r.from].filter(Boolean).join(" · "), b: 1 }) }, { h: "Project", w: 24, get: (r) => r.project }, { h: "Amount", w: 14, right: 1, get: (r) => usd(r.amount) }, { h: "Needed on", w: 13, get: (r) => date(r.need) || "No date" }, { h: "Now", w: 16, get: (r) => ({ t: r.now === "Late" ? s_(-r.days, "day") + " late" : r.now, tag: r.now === "Late" ? "bd" : r.now === "On order" ? "wr" : "ok" }) }] },
      low: { title: "Stock below the minimum", rows: D.low, cols: [{ h: "Item", w: 50, get: (r) => ({ t: r.item, b: 1 }) }, { h: "Left", w: 25, right: 1, get: (r) => ({ t: q_(r.left, r.unit), b: 1, c: C.bad }) }, { h: "Minimum", w: 25, right: 1, get: (r) => q_(r.min, r.unit) }] },
      leave: { title: "Leave, today and the next 14 days", rows: D.leave, cols: [{ h: "Name", w: 28, get: (r) => ({ t: r.who, sub: r.title, b: 1 }) }, { h: "Reason", w: 28, get: (r) => r.why }, { h: "From", w: 13, get: (r) => date(r.from) }, { h: "Until", w: 13, get: (r) => date(r.to) }, { h: "Days", w: 9, right: 1, get: (r) => String(r.days) }, { h: "Now", w: 22, get: (r) => ({ t: r.now, tag: /Waiting/.test(r.now) ? "wr" : r.now === "Approved" ? "ok" : "no" }) }] },
      missing: { title: "Report not complete", note: D.kpi.reported + " of " + D.kpi.expected + " people sent their full report", rows: two(D.missing), cols: [{ h: "Name", w: 24, get: (r) => ({ t: r[0].who, b: 1 }) }, { h: "Missing", w: 26, get: (r) => r[0].what }, { h: "Name", w: 24, get: (r) => (r[1] ? { t: r[1].who, b: 1 } : "") }, { h: "Missing", w: 26, get: (r) => (r[1] ? r[1].what : "") }] },
      tasks: { title: "Late tasks", note: D.tasks.open + " open tasks", rows: D.tasks.rows, cols: [{ h: "Task", w: 40, get: (r) => ({ t: r.what, b: 1 }) }, { h: "Who", w: 24, get: (r) => r.who }, { h: "Project", w: 24, get: (r) => r.project || "—" }, { h: "Late", w: 14, get: (r) => ({ t: s_(r.days, "day"), tag: "bd" }) }] },
      team: { title: "Design team today", rows: D.team, cols: [{ h: "Name", w: 26, get: (r) => ({ t: r.who, b: 1 }) }, { h: "Worked on", w: 44, get: (r) => r.on || "—" }, { h: "Report", w: 15, get: (r) => ({ t: r.away ? "On leave" : r.sent ? "Sent" : "Not sent", tag: r.away ? "no" : r.sent ? "ok" : "wr" }) }, { h: "Open tasks", w: 11, right: 1, get: (r) => String(r.open) }, { h: "Late", w: 9, right: 1, get: (r) => ({ t: String(r.late), b: 1, c: r.late ? C.bad : C.ink }) }] },
      drawings: { title: "Drawings", rows: D.drawings, cols: [{ h: "Drawing", w: 38, get: (r) => ({ t: r.title, sub: r.no + (r.rev ? " · Rev " + r.rev : ""), b: 1 }) }, { h: "Project", w: 24, get: (r) => r.project }, { h: "Now", w: 24, get: (r) => ({ t: r.now, tag: /Late|Revise|Rejected/.test(r.now) ? "bd" : /Waiting|With client/.test(r.now) ? "wr" : "ok" }) }, { h: "Note", w: 22, get: (r) => r.note }] },
      quality: { title: "Inspections, defects and safety records", rows: D.quality ? D.quality.rows : [], cols: [{ h: "Record", w: 54, get: (r) => ({ t: r.what, b: 1 }) }, { h: "Project", w: 30, get: (r) => r.project }, { h: "Now", w: 16, get: (r) => ({ t: r.now, tag: /pass|closed|fixed/i.test(r.now) ? "ok" : /fail|late/i.test(r.now) ? "bd" : "wr" }) }] },
      business: { rows: D.business, cols: [{ h: "Client", w: 28, get: (r) => ({ t: r.client || r.no, sub: r.no, b: 1 }) }, { h: "Work", w: 26, get: (r) => r.work }, { h: "Place", w: 20, get: (r) => r.where }, { h: "Value (guess)", w: 14, right: 1, get: (r) => usd(r.value) }, { h: "Quotation by", w: 14, get: (r) => ({ t: date(r.quote) || "—", c: r.late ? C.bad : C.ink, b: r.late }) }, { h: "Now", w: 16, get: (r) => ({ t: r.now || "New", tag: /Won/.test(r.now) ? "ok" : /Lost/.test(r.now) ? "bd" : "wr" }) }] },
      next: { rows: D.next, cols: [{ h: "", w: 13, get: (r) => ({ t: r.kind, tag: /Money|Delivery/.test(r.kind) ? "wr" : /Meeting|Inspection/.test(r.kind) ? "ok" : "no" }) }, { h: "What", w: 52, get: (r) => ({ t: r.what, b: 1 }) }, { h: "Project", w: 26, get: (r) => r.project || "Office" }, { h: "Who", w: 22, get: (r) => r.who }] },
    };
  }

  function build(D, measure, sizes) {
    sizes = Object.assign({}, sizes); D.photos.forEach((g) => g.photos.forEach((x) => { if (x.s && !sizes[x.ref]) sizes[x.ref] = x.s; }));
    const slides = [], P = pen(measure), { wide, box, say, pic, wrap, para, tag } = P, off = D.off || {}, B = tables(D);
    const open = (kicker, title) => { const s = { title, ops: (P.ops = []) }; slides.push(s); say(kicker, L, 53, 13, 700, C.g2, { ls: 1.8 }); say(title, L, 92, 34, 800); pic("logo", R - 190, 40, 190, 38, 0, "right"); return s; };
    const card = (x, y, w, h, small, big, note, tone) => { box(x, y, w, h, C.box, 16, C.edge); say(wrap(small.toUpperCase(), w - 36, 12, 700, 1)[0], x + 20, y + 29, 12, 700, C.soft, { ls: 0.4 });
      let z = 40; while (z > 20 && wide(big, z, 800) > w - 40) z -= 2; say(big, x + 20, y + 29 + z * 1.12, z, 800, tone === "bad" ? C.bad : C.deep); if (note) para(note, x + 20, y + h - 18, w - 36, 14, 700, tone ? (tone === "bad" ? C.bad : C.warn) : C.g2, 18, 1); };

    // tables: columns { h, w, right, get }. A cell = text or { t, sub, b, tag, c }. Long tables go on to the next slide.
    const cellOf = (v) => (v == null ? { t: "" } : typeof v === "object" ? v : { t: String(v) });
    function flow(kicker, title, blocks, below) { // blocks on one topic, one under the other; a new slide when the page is full (below = start here on the slide that is open)
      blocks = blocks.filter((b) => b && b.rows.length); if (!blocks.length) return;
      const first = slides.length - (below ? 1 : 0); let y = below || TOP; if (!below) open(kicker, title);
      const more = () => { open(kicker, title); y = TOP; };
      blocks.forEach((b) => {
        const tot = b.cols.reduce((s, c) => s + c.w, 0), cols = b.cols.map((c) => Object.assign({}, c, { px: (c.w * CW) / tot }));
        const rows = b.rows.map((r) => { const cells = cols.map((c) => { const v = cellOf(c.get(r)), w = c.px - 24; return Object.assign({}, v, { lines: v.tag ? [] : wrap(v.t, w, 16, v.b ? 700 : 400, 2), subs: v.sub ? wrap(v.sub, w, 13, 400, 1) : [] }); });
          return { cells, h: Math.max(44, ...cells.map((c) => 24 + c.lines.length * 20 + c.subs.length * 17)), hot: b.hot && b.hot(r) }; });
        const headH = (b.title ? 34 : 0) + 36;
        if (y > TOP && y + headH + rows[0].h + (rows.length > 1 ? rows[1].h : 0) > END) more();
        const head = (again) => { if (b.title) { say(b.title + (again ? " (more)" : ""), L, y + 17, 17, 800, C.deep); if (b.note && !again) say(b.note, R, y + 17, 14, 700, C.soft, { right: true }); y += 30; }
          box(L, y, CW, 36, C.g, 0); let x = L; cols.forEach((c) => { say(c.h, c.right ? x + c.px - 12 : x + 12, y + 23, 13, 700, "#ffffff", { right: c.right }); x += c.px; }); y += 36; };
        head(false);
        rows.forEach((r) => {
          if (y + r.h > END) { more(); head(true); }
          if (r.hot) box(L, y, CW, r.h, "#fff8e6", 0);
          let x = L; r.cells.forEach((c, i) => { const k = cols[i], h = c.tag ? 0 : c.lines.length * 20 + c.subs.length * 17, y0 = y + (r.h - h) / 2;
            if (c.tag) tag(c.tag, c.t, x + 12, y + r.h / 2 + 5);
            c.lines.forEach((q, j) => say(q, k.right ? x + k.px - 12 : x + 12, y0 + 15 + j * 20, 16, c.b ? 700 : 400, c.c || C.ink, { right: k.right }));
            c.subs.forEach((q, j) => say(q, k.right ? x + k.px - 12 : x + 12, y0 + c.lines.length * 20 + 12 + j * 17, 13, 400, C.pale, { right: k.right })); x += k.px; });
          y += r.h; box(L, y - 1, CW, 1, C.line);
        });
        y += 26;
      });
      const n = slides.length - first; if (n > 1) for (let i = 0; i < n; i++) { slides[first + i].part = i + 1 + "/" + n; P.ops = slides[first + i].ops; const t = P.ops[1]; say("(" + (i + 1) + "/" + n + ")", t.x + wide(t.s, 34, 800) + 12, 92, 18, 700, C.pale); }
    }
    const K = D.kpi, M = D.money, g = 16;

    // ---- cover ----
    P.ops = []; slides.push({ title: "Cover", green: true, ops: P.ops });
    P.ops.push({ t: "grad" }); pic("mark", 780, 50, 620, 620, 0, "mark");
    box(64, 60, 210, 60, "#ffffff", 14); pic("logo", 80, 70, 178, 40, 0, "contain");
    say("DAILY EXECUTIVE REPORT", 64, 236, 15, 700, "#bfe3c8", { ls: 3 }); say(longDate(D.day), 64, 300, 50, 800, "#ffffff");
    say("All projects and the whole team, one day in one report", 64, 340, 20, 400, "#dceee0");
    say("For the MD, the QS team and the project managers", 64, 370, 20, 400, "#dceee0");
    let cx = 64; [["PROJECTS RUNNING", K.projects], ["WORKERS ON SITE", K.workers], ["WAITING FOR A DECISION", K.waiting], ["PEOPLE REPORTED", K.reported + " of " + K.expected]].forEach(([a, b]) => { const w = Math.max(wide(a, 12, 400) + 1.2 * a.length, wide(String(b), 30, 800)) + 36;
      P.ops.push({ t: "box", x: cx, y: 420, w, h: 82, r: 14, fill: "#ffffff", op: 0.14, edge: "#ffffff", eop: 0.28 }); say(a, cx + 18, 447, 12, 400, "#bfe3c8", { ls: 1.2 }); say(b, cx + 18, 484, 30, 800, "#ffffff"); cx += w + 14; });
    const mt = new Date(Date.parse(D.made) + 7 * 36e5).toISOString(); say("Made by the system at " + mt.slice(11, 16) + ", from " + date(D.prevDay) + " 18:30 until then", 64, 676, 14, 400, "#bfe3c8");

    // ---- the day in short ----
    const none = nothingIn(D);
    if (!off.short) {
      open("THE DAY IN SHORT", "Today at a glance"); box(L, TOP, 500, 500, "#f3f8f3", 18);
      let y = TOP + 42; D.short.forEach((q) => { const a = wrap(q.t, 420, 18, 400, 3); if (y + a.length * 24 > TOP + (none.length ? 400 : 480)) return; box(L + 24, y - 11, 8, 8, C.g2, 4); a.forEach((z, i) => say(z, L + 46, y + i * 24, 18, 400)); y += a.length * 24 + 13; });
      if (none.length) { box(L + 24, TOP + 418, 452, 1, C.edge); para("Nothing to report today: " + none.join(", ") + ".", L + 24, TOP + 444, 452, 14, 400, C.soft, 20, 3); }
      const kw = (CW - 500 - 32 - g) / 2, kh = (500 - 2 * g) / 3, kx = L + 532;
      keyCards(D).concat(M ? [] : [["Reports from the team", String(K.reports), "Site and design"], ["Photos", String(K.photos), "In the team's reports"]]).slice(0, 6)
        .forEach((c, i) => card(kx + (i % 2) * (kw + g), TOP + Math.floor(i / 2) * (kh + g), kw, kh, c[0], c[1], c[2], c[3]));
    }

    // ---- waiting for a decision ----
    flow("DECISIONS", "Waiting for a decision", [B.waiting]);

    // ---- projects (the progress bars of the weekly report) ----
    const per = 6, pn = Math.ceil(D.projects.length / per);
    for (let p = 0; p < pn; p++) {
      open("PROJECTS", "Progress and work today"); if (pn > 1) say("(" + (p + 1) + "/" + pn + ")", L + wide("Progress and work today", 34, 800) + 12, 92, 18, 700, C.pale);
      const X = [L, L + 250, L + 560, L + 690, L + 780], hd = (t, x) => say(t, x, TOP + 8, 13, 700, C.soft, { ls: 0.6 });
      hd("PROJECT", X[0]); hd("DONE (bar) vs PLAN (line)", X[1]); hd("DONE / PLAN", X[2]); hd("WORKERS", X[3]); hd("MAIN WORK TODAY", X[4]); box(L, TOP + 20, CW, 2, C.g);
      D.projects.slice(p * per, p * per + per).forEach((r, i) => { const y0 = TOP + 22 + i * 79, m = y0 + 40;
        const nl = wrap(r.name, 236, 17, 700, 2); nl.forEach((q, j) => say(q, X[0], m + (nl.length > 1 ? -12 : -2) + j * 20, 17, 700)); say(wrap(r.pm ? "PM: " + r.pm : r.code, 236, 13, 400, 1)[0], X[0], m + (nl.length > 1 ? 27 : 18), 13, 400, C.pale);
        const bw = 290, pw = Math.min(100, r.plan || 0) * bw / 100, dw = Math.max(0, Math.min(100, r.done)) * bw / 100; box(X[1], m - 11, bw, 22, C.track, 6); if (r.plan) box(X[1], m - 11, pw, 22, C.plan, 6); if (dw) box(X[1], m - 6, dw, 12, C.g, Math.min(4, dw / 2)); if (r.plan != null) box(X[1] + Math.min(bw - 2, pw), m - 11, 2, 22, C.soft);
        const n = say(pct(r.done), X[2], m + (r.plan != null ? -4 : 6), 18, 700); if (r.plan != null) { say(" / " + pct(r.plan), X[2] + n, m - 4, 14, 400, C.pale); tag(r.late ? "wr" : "ok", r.late ? r.gap + " behind" : "On plan", X[2], m + 22); }
        say(String(r.workers), X[3], m + 6, 18, 700); para(r.point, X[4], m - (wrap(r.point, 388, 15, 400, 3).length - 1) * 10 + 5, 388, 15, 400, r.reports ? C.ink : C.pale, 20, 3); box(L, y0 + 78, CW, 1, C.track); });
    }

    // ---- money and requests ----
    if (M) {
      open("MONEY", "Money and requests"); const mw = (CW - 3 * g) / 4;
      moneyCards(D).forEach(([h, a], k) => { say(h, L, TOP + 6 + k * 170, 17, 800, C.deep); a.forEach((c, i) => card(L + i * (mw + g), TOP + 20 + k * 170, mw, 124, ...c)); });
    }
    flow("MONEY", "Budget by project", [B.budget]);

    // ---- claims and invoices ----
    flow("CLAIMS AND INVOICES", off.claims ? "Upcoming invoices" : off.upcoming ? "Claims to clients" : "Claims and upcoming invoices", [B.claims, B.upIn, B.upOut]);

    // ---- stock, orders ----
    flow("STOCK AND DELIVERIES", off.stock ? "Orders and deliveries" : off.orders ? "Stock" : "Stock and deliveries", [B.stock, B.orders, B.low]);

    // ---- problems ----
    flow("PROBLEMS", "Problems to watch", [B.problems]);

    // ---- people ----
    flow("PEOPLE", ["leave", "missing", "tasks"].some((k) => off[k]) ? "People" : "Leave, reports and tasks", [B.leave, B.missing, B.tasks]);

    // ---- design ----
    flow("DESIGN", off.team ? "Drawings" : off.drawings ? "Design team" : "Design team and drawings", [B.team, B.drawings]);

    // ---- quality and safety ----
    const Q = D.quality; if (Q) { open("QUALITY AND SAFETY", "Quality and safety"); const cards = qualityCards(Q), w = (CW - 2 * g) / 3, few = !Q.rows.length ? 225 : 112;
      cards.forEach((c, i) => card(L + (i % 3) * (w + g), TOP + Math.floor(i / 3) * (few + g), w, few, ...c)); }
    if (Q) flow("QUALITY AND SAFETY", "Quality and safety", [B.quality], TOP + 2 * 112 + 48);

    flow("NEW BUSINESS", "Site visits and quotations", [B.business]);
    flow("LOOK-AHEAD", "Plan for " + longDate(D.nextDay).replace(/ \d{4}$/, ""), [B.next]);

    // ---- all photos of the team's reports, project by project: upright photos 4 to a slide, wide photos 6 to a slide, never cut badly ----
    D.photos.forEach((grp) => {
      const tall = (x) => { const s = sizes[x.ref]; return !!s && s[1] > s[0] * 1.05; }, pages = [];
      [[grp.photos.filter((x) => !tall(x)), 6], [grp.photos.filter(tall), 4]].forEach(([a, n]) => { const k = Math.ceil(a.length / n); let at = 0; for (let i = 0; i < k; i++) { const c = Math.ceil((a.length - at) / (k - i)); pages.push(a.slice(at, at + c)); at += c; } });
      pages.forEach((a, p) => {
        const s = open("SITE PHOTOS · ALL PHOTOS OF THE TEAM'S REPORTS".replace("SITE", grp.team.toUpperCase()), wrap(grp.project, 860, 34, 800, 1)[0]); if (pages.length > 1) say("(" + (p + 1) + "/" + pages.length + ")", L + wide(wrap(grp.project, 860, 34, 800, 1)[0], 34, 800) + 12, 92, 18, 700, C.pale); s.photo = true;
        const up_ = tall(a[0]), cols = up_ ? Math.max(3, a.length) : a.length === 1 ? 1 : a.length === 2 || a.length === 4 ? 2 : 3, rows = Math.ceil(a.length / cols), gx = 22, top0 = 124, cap = 44, hm = Math.min((END + 4 - top0 - (rows - 1) * 8) / rows - cap, 470), cw = (CW - (cols - 1) * gx) / cols;
        const rt = a.map((x) => { const z = sizes[x.ref]; return z ? z[0] / z[1] : 1.5; }).sort((m, n) => m - n)[Math.floor(a.length / 2)], ask = up_ ? Math.max(0.56, Math.min(0.95, rt)) : Math.max(1.2, Math.min(1.8, rt)); // the frame follows the shape of the photos
        const w = Math.min(cw, hm * ask), h = w / ask, top = top0 + (rows === 1 ? Math.max(0, (hm - h) / 3) : 0);
        const x0 = L + (up_ || a.length < 3 || cols === 2 ? (CW - (Math.min(cols, a.length) * w + (Math.min(cols, a.length) - 1) * gx)) / 2 : (CW - (cols * w + (cols - 1) * gx)) / 2);
        a.forEach((x, i) => { const px = x0 + (i % cols) * (w + gx), py = top + Math.floor(i / cols) * (h + cap + 8), sz = sizes[x.ref], ratio = sz ? (sz[0] / sz[1]) / (w / h) : 1;
          box(px, py, w, h, C.track, 14); pic(x.ref, px, py, w, h, 14, ratio > 0.72 && ratio < 1.4 ? "cover" : "contain");
          say(wrap(x.cap || x.what, w, 14, 700, 1)[0], px + 2, py + h + 19, 14, 700); say(wrap([x.by, x.cap ? x.what : "", [x.date && date(x.date), x.at].filter(Boolean).join(" ")].filter(Boolean).join(" · "), w, 12, 400, 1)[0], px + 2, py + h + 36, 12, 400, C.pale); });
      });
    });

    slides.forEach((s, i) => { if (s.green) return; P.ops = s.ops; box(L, 668, CW, 1, C.line); say("Green In Design Management System · For the MD, QS and project managers only", L, 688, 12, 400, C.pale); say("Daily executive report · " + date(D.day, true) + " · " + (i + 1) + " / " + slides.length, R, 688, 12, 400, C.pale, { right: true }); });
    return slides;
  }

  // ---------- on the screen ----------
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function svg(s) {
    const w = s.w || W, h = s.h || H; return '<svg viewBox="0 0 ' + w + " " + h + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + esc(s.title) + '">' + (s.green ? '<defs><linearGradient id="gd-g" x1="0" y1="0" x2="1" y2="0.75"><stop offset="0" stop-color="#0f3a22"/><stop offset=".55" stop-color="#1f6b3a"/><stop offset="1" stop-color="#2f8a4f"/></linearGradient></defs>' : '<rect width="' + w + '" height="' + h + '" fill="#fff"/>')
      + s.ops.map((o) => o.t === "grad" ? '<rect width="1280" height="720" fill="url(#gd-g)"/>'
        : o.t === "box" ? `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.r}" fill="${o.fill}"${o.op ? ` fill-opacity="${o.op}"` : ""}${o.edge ? ` stroke="${o.edge}"${o.eop ? ` stroke-opacity="${o.eop}"` : ""}` : ""}/>`
        : o.t === "text" ? `<text x="${o.x}" y="${o.y}" font-size="${o.z}" font-weight="${o.w}" fill="${o.c}"${o.ls ? ` letter-spacing="${o.ls}"` : ""} xml:space="preserve">${esc(o.s)}</text>` : "").join("") + "</svg>";
  }

  // ---------- PDF ----------
  const fontOf = (km, w) => (km ? "k400" : w >= 760 ? "j800" : w >= 650 ? "j700" : w >= 550 ? "j600" : "j400");
  function fixKhmer(fontkit, bytes) { // fontkit stops on Khmer marks that have no attachment point (ំ with ា or ់): skip those, as browsers do
    if (fontkit._gidFix) return;
    try { const f = fontkit.create(bytes); f.layout("ក"); const gp = f._layoutEngine && f._layoutEngine.engine && f._layoutEngine.engine.GPOSProcessor, pr = gp && Object.getPrototypeOf(gp);
      if (pr && pr.applyAnchor && pr.getAnchor) { const oa = pr.applyAnchor, og = pr.getAnchor; pr.applyAnchor = function (m, b, i) { if (!b || !m || !m.markAnchor) return; return oa.call(this, m, b, i); }; pr.getAnchor = function (a) { return a ? og.call(this, a) : { x: 0, y: 0 }; }; }
      fontkit._gidFix = true; } catch (e) { console.warn("fontkit fix", e); }
  }
  // tools: { PDFLib, fontkit, fonts: { k400, j400, j600, j700, j800 } } → the text helper used for measuring and for drawing
  function textKit(tools) {
    fixKhmer(tools.fontkit, tools.fonts.k400);
    const F = {}; Object.keys(tools.fonts).forEach((k) => { F[k] = tools.fontkit.create(tools.fonts[k]); });
    const has = (k, c) => F[k].hasGlyphForCodePoint(c), cp = new Map(), runW = new Map();
    const pick = (ch, w) => { const k = ch + w; let v = cp.get(k); if (v === undefined) { const c = ch.codePointAt(0), a = fontOf(KM.test(ch), w), b = fontOf(!KM.test(ch), w); cp.set(k, (v = has(a, c) ? a : has(b, c) ? b : "")); } return v; };
    const runs = (t, w) => { const out = []; for (const ch of String(t).normalize("NFC")) { const f = pick(ch, w); if (!f) continue; const l = out[out.length - 1]; if (l && (l.f === f || (ch === " " && !/^k/.test(l.f)))) l.t += ch; else out.push({ f, t: ch }); } return out; };
    const em = (f, t) => { // Latin text: the sum of the letters (kerning is not used in the PDF either); Khmer: shaped
      const k = f + t; let v = runW.get(k); if (v !== undefined) return v; const o = F[f]; v = 0;
      if (f[0] === "k") v = o.layout(t).advanceWidth / o.unitsPerEm; else for (const ch of t) { const q = f + ch; let a = cp.get(q); if (a === undefined) cp.set(q, (a = o.glyphForCodePoint(ch.codePointAt(0)).advanceWidth / o.unitsPerEm)); v += a; }
      if (runW.size < 20000) runW.set(k, v); return v; };
    return { runs, em, measure: (t, z, w) => runs(t, w).reduce((s, r) => s + em(r.f, r.t) * z, 0) };
  }
  async function pdf(tools, slides, files, kit, title) {
    const P = tools.PDFLib, { PDFDocument, rgb, PDFName, PDFOperator, pushGraphicsState, popGraphicsState, setCharacterSpacing } = P;
    kit = kit || textKit(tools); const doc = await PDFDocument.create(); doc.registerFontkit(tools.fontkit);
    const F = {}, used = new Set(); slides.forEach((s) => s.ops.forEach((o) => { if (o.t === "text") kit.runs(o.s, o.w).forEach((r) => used.add(r.f)); }));
    for (const k of used) F[k] = await doc.embedFont(tools.fonts[k], { subset: true, features: { liga: false, kern: false, calt: false } });
    const col = (h) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255), k = 0.75, pics = new Map();
    const round = (w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); return r ? `M${r},0 H${w - r} A${r},${r} 0 0 1 ${w},${r} V${h - r} A${r},${r} 0 0 1 ${w - r},${h} H${r} A${r},${r} 0 0 1 0,${h - r} V${r} A${r},${r} 0 0 1 ${r},0 Z` : `M0,0 H${w} V${h} H0 Z`; };
    const c4 = 0.5523, n_ = (v) => P.PDFNumber.of(v), op = (name, ...a) => PDFOperator.of(name, a.map(n_));
    const clip = (x, y, w, h, r) => { const q = r * (1 - c4), x2 = x + w, y2 = y + h; return [op("m", x + r, y), op("l", x2 - r, y), op("c", x2 - q, y, x2, y + q, x2, y + r), op("l", x2, y2 - r), op("c", x2, y2 - q, x2 - q, y2, x2 - r, y2), op("l", x + r, y2), op("c", x + q, y2, x, y2 - q, x, y2 - r), op("l", x, y + r), op("c", x, y + q, x + q, y, x + r, y), PDFOperator.of("W"), PDFOperator.of("n")]; };
    const image = async (ref) => { if (pics.has(ref)) return pics.get(ref); let e = null; const f = files[ref]; if (f && f.bytes) try { e = f.png || (f.bytes[0] === 0x89 && f.bytes[1] === 0x50) ? await doc.embedPng(f.bytes) : await doc.embedJpg(f.bytes); } catch (x) { e = null; } pics.set(ref, e); return e; };
    for (const s of slides) {
      const PH = (s.h || H) * k, page = doc.addPage([(s.w || W) * k, PH]);
      for (const o of s.ops) {
        if (o.t === "grad") {
          const cx = doc.context, seg = (a, b) => ({ FunctionType: 2, Domain: [0, 1], C0: a, C1: b, N: 1 }), A = [0.0588, 0.2275, 0.1333], B = [0.1216, 0.4196, 0.2275], D2 = [0.1843, 0.5412, 0.3098];
          const sh = cx.register(cx.obj({ ShadingType: 2, ColorSpace: "DeviceRGB", Coords: [0, PH, W * k, PH - W * k * 0.42], Function: { FunctionType: 3, Domain: [0, 1], Functions: [seg(A, B), seg(B, D2)], Bounds: [0.55], Encode: [0, 1, 0, 1] }, Extend: [true, true] }));
          page.node.normalizedEntries().Resources.set(PDFName.of("Shading"), cx.obj({ GDg: sh }));
          page.pushOperators(pushGraphicsState(), op("re", 0, 0, W * k, PH), PDFOperator.of("W"), PDFOperator.of("n"), PDFOperator.of("sh", [PDFName.of("GDg")]), popGraphicsState());
        } else if (o.t === "box") {
          if (o.r || o.edge) page.drawSvgPath(round(o.w * k, o.h * k, o.r * k), { x: o.x * k, y: PH - o.y * k, color: col(o.fill), opacity: o.op || 1, borderColor: o.edge ? col(o.edge) : undefined, borderWidth: o.edge ? k : 0, borderOpacity: o.eop || 1 });
          else page.drawRectangle({ x: o.x * k, y: PH - (o.y + o.h) * k, width: o.w * k, height: o.h * k, color: col(o.fill) });
        } else if (o.t === "text") {
          let x = o.x * k; const size = o.z * k; if (o.ls) page.pushOperators(setCharacterSpacing(o.ls * k));
          for (const r of kit.runs(o.s, o.w)) { try { page.drawText(r.t, { x, y: PH - o.y * k, size, font: F[r.f], color: col(o.c) }); } catch (e) { console.warn("daily report text skipped", e && e.message); } x += kit.em(r.f, r.t) * size + (o.ls ? o.ls * k * [...r.t].length : 0); }
          if (o.ls) page.pushOperators(setCharacterSpacing(0));
        } else if (o.t === "pic") {
          const im = await image(o.ref), x = o.x * k, y = PH - (o.y + o.h) * k, w = o.w * k, h = o.h * k;
          if (!im) { if (o.r) { const t = "Photo not found", q = kit.measure(t, 13, 400) * k; page.drawText(t, { x: x + (w - q) / 2, y: y + h / 2, size: 13 * k, font: F.j400, color: col(C.pale) }); } continue; }
          const f = (o.fit === "cover" ? Math.max : Math.min)(w / im.width, h / im.height), iw = im.width * f, ih = im.height * f, ix = o.fit === "right" ? x + w - iw : x + (w - iw) / 2;
          if (o.r) page.pushOperators(pushGraphicsState(), ...clip(x, y, w, h, o.r * k));
          page.drawImage(im, { x: ix, y: y + (h - ih) / 2, width: iw, height: ih, opacity: o.fit === "mark" ? 0.09 : 1 });
          if (o.r) page.pushOperators(popGraphicsState());
        }
      }
    }
    doc.setTitle(title || "Daily executive report"); doc.setProducer("GID Management System"); doc.setCreator("Green In Design");
    return await doc.save();
  }
  // width and height of a JPEG or PNG from its first bytes (nothing is decoded)
  function sizeOf(b) {
    if (!b || b.length < 24) return null;
    if (b[0] === 0x89 && b[1] === 0x50) return [(b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]];
    if (b[0] !== 0xff || b[1] !== 0xd8) return null;
    for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]]; if (m === 0xff || (m >= 0xd0 && m <= 0xd9)) { i += m === 0xff ? 1 : 2; continue; } i += 2 + ((b[i + 2] << 8) | b[i + 3]); }
    return null;
  }
  globalThis.GID_DAILY_SLIDES = { pen, tables, keyCards, moneyCards, qualityCards, nothingIn, C, date, s_, pct, build, svg, pdf, textKit, sizeOf, longDate, usd };
})();
