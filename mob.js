/* v152 Site mobilization plan (asked by Jack): the site facilities arranged on the project's own layout. Loaded only when a plan is opened (app.js mobLib()).
   Geometry, the facility list, the automatic arrangement, the checks, the drawing, the A3 paper and the editor. No network, no database: app.js gives and saves the data.
   All sizes in metres. The screen and the paper use the same drawing (drawPlan). The starting sizes, distances and the 4 m truck road are a first guess: change them in FAC / ROAD_W. */
(function () {
"use strict";
let TR = (s) => s; // the language of the drawing that is being made now
const inLang = (lang, fn) => { const was = TR; TR = lang === "km" && window.I18N && I18N.km ? (s) => I18N.km(s) || s : (s) => s; try { return fn(); } finally { TR = was; } };
const FONT = "'GID Jakarta','Plus Jakarta Sans','GID Khmer',Arial,sans-serif";
let MCTX = null; const tw = (s, w) => { if (!MCTX) MCTX = document.createElement("canvas").getContext("2d"); MCTX.font = `${w || 600} 100px ${FONT}`; return MCTX.measureText(String(s)).width / 100; }; // width of a text at size 1

const G = {
  rad: d => d * Math.PI / 180,
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
  area: p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2),
  signed: p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2,
  length: p => p.reduce((s, a, i) => s + G.dist(a, p[(i + 1) % p.length]), 0),
  centre: p => [p.reduce((s, a) => s + a[0], 0) / p.length, p.reduce((s, a) => s + a[1], 0) / p.length],
  box: ps => { const x = ps.map(p => p[0]), y = ps.map(p => p[1]); return { x: Math.min(...x), y: Math.min(...y), X: Math.max(...x), Y: Math.max(...y) }; },
  edges: p => p.map((a, i) => [a, p[(i + 1) % p.length]]),
  inside(q, p) { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > q[1]) !== (p[j][1] > q[1]) && q[0] < (p[j][0] - p[i][0]) * (q[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; },
  cross(a, b, c, d) { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < -1e-9 && o(c, d, a) * o(c, d, b) < -1e-9; },
  meet(P, Q) { for (const [a, b] of G.edges(P)) for (const [c, d] of G.edges(Q)) if (G.cross(a, b, c, d)) return true; return false; },
  hit(P, Q) { return G.meet(P, Q) || G.inside(G.centre(P), Q) || P.some(a => G.inside(a, Q)) || G.inside(G.centre(Q), P) || Q.some(a => G.inside(a, P)); },
  nearSeg(q, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l)); return [a[0] + t * dx, a[1] + t * dy]; },
  nearPoly(q, p) { let best = null, bd = 1e9; for (const [a, b] of G.edges(p)) { const n = G.nearSeg(q, a, b), d = G.dist(q, n); if (d < bd) { bd = d; best = { p: n, d, a, b }; } } return best; },
  rect(it, grow = 0) { const c = Math.cos(G.rad(it.a)), s = Math.sin(G.rad(it.a)), w = it.w / 2 + grow, h = it.h / 2 + grow; return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [it.x + x * c - y * s, it.y + x * s + y * c]); }
};

const GROUPS = { office: ["Offices and people", "#2a63b8", "#dfeafb"], store: ["Stores and materials", "#a85a12", "#fbe9d5"], well: ["Workers' welfare", "#0d7c78", "#d8f1ef"], serv: ["Machines and services", "#6a4ab0", "#e9e2f8"], safe: ["Safety and access", "#2e8540", "#e0f2e2"] };
  /* near: how strongly the item wants the gate (g), the building (b), the fence (e), the truck road (r). away: smallest distance to other items. */
const FAC = {
  guard: { n: "Guard house", g: "safe", w: 2.4, h: 2.4, near: { g: 5, e: .5 }, q: () => 1 },
  sign: { n: "Project sign board", g: "safe", w: 4, h: .4, near: { g: 2, e: 20 }, q: () => 1, fence: .1 },
  wheel: { n: "Wheel wash", g: "safe", w: 6, h: 3, near: {}, q: () => 1, road: 1 },
  muster: { n: "Assembly point", g: "safe", w: 5, h: 5, near: { g: 1.4 }, q: () => 1 },
  fire: { n: "Fire point", g: "safe", w: 1.6, h: .8, near: { b: 1.2, r: .4 }, q: () => 2, spread: 14 },
  office: { n: "Site office", g: "office", w: 6.1, h: 2.4, near: { g: 1.4, e: 1 }, q: w => w > 60 ? 2 : 1 },
  meet: { n: "Meeting room", g: "office", w: 6.1, h: 2.4, near: { g: .8, e: 1 }, like: { office: 1.6 }, q: () => 1 },
  car: { n: "Car parking", g: "office", w: 7.5, h: 5, near: { g: 1.2, e: .4 }, q: () => 1 },
  moto: { n: "Motorbike parking", g: "office", w: 10, h: 2, near: { g: 1, e: 1 }, q: () => 1, size: w => [Math.max(4, Math.min(20, Math.ceil(w * .5) * .8)), 2] },
  store: { n: "Closed store", g: "store", w: 6.1, h: 2.4, near: { b: 1, r: .5, e: .4 }, q: w => w > 50 ? 2 : 1 },
  rebar: { n: "Steel bar yard", g: "store", w: 13, h: 5, near: { b: 2, r: .8 }, q: () => 1 },
  form: { n: "Formwork and scaffold", g: "store", w: 8, h: 4, near: { b: 1.8, r: .5 }, q: () => 1 },
  sand: { n: "Sand and gravel", g: "store", w: 6, h: 4, near: { r: 1.6, b: .8 }, q: () => 1 },
  unload: { n: "Unloading area", g: "store", w: 9, h: 3.5, near: { r: 4, b: 1.2 }, q: () => 1 },
  rest: { n: "Rest and eating area", g: "well", w: 8, h: 4, near: { e: .8, b: .3 }, away: { waste: 8, gen: 5 }, q: () => 1, size: w => [Math.max(4, Math.min(16, Math.ceil(w * .5 * 1.2 / 4))), 4] },
  toilet: { n: "Toilets", g: "well", w: 4.8, h: 1.6, near: { e: 2, b: .2 }, away: { rest: 6, office: 6, meet: 6 }, q: () => 1, size: w => [Math.max(2, Math.ceil(w / 15)) * 1.2, 1.6] },
  wash: { n: "Washing place", g: "well", w: 3, h: 1.2, near: { e: 1 }, like: { toilet: 1.6 }, q: () => 1 },
  aid: { n: "First aid", g: "well", w: 3, h: 2.4, near: { g: .4, e: 1 }, like: { office: 1.4 }, q: () => 1 },
  crane: { n: "Tower crane", g: "serv", w: 5, h: 5, near: { b: 6 }, q: () => 0, reach: 30 },
  gen: { n: "Power and generator", g: "serv", w: 3, h: 2, near: { e: 2 }, away: { office: 6, meet: 6, rest: 6 }, q: () => 1 },
  water: { n: "Water tank", g: "serv", w: 2, h: 2, near: { e: 1 }, like: { wash: 1.2 }, q: () => 1 },
  waste: { n: "Waste area", g: "serv", w: 5, h: 3, near: { r: 1, e: 1 }, away: { rest: 8, office: 8, meet: 8 }, q: () => 1 }
};
const ORDER = ["wheel", "crane", "guard", "sign", "unload", "rebar", "office", "meet", "aid", "form", "store", "car", "sand", "rest", "toilet", "wash", "water", "moto", "gen", "waste", "muster", "fire"];
const WAYS = [["Offices at the gate", "Visitors stop at the office. Materials sit further in."], ["Stores close to the building", "Shorter carrying for steel, formwork and tools."], ["Keep the middle open", "Everything against the fence, free ground in the centre."]];

function suggest(workers) { const o = {}; for (const k in FAC) { const f = FAC[k], s = f.size ? f.size(workers) : [f.w, f.h]; o[k] = { n: f.q(workers), w: +s[0].toFixed(1), h: s[1] }; } return o; }
const ROAD_W = 4;
function roadPolys(road) { const out = []; for (let i = 0; i + 1 < road.length; i++) { const [a, b] = [road[i], road[i + 1]], l = G.dist(a, b); if (l < .1) continue; const e = i + 2 < road.length ? ROAD_W / 2 : 0; const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l; out.push(G.rect({ x: (a[0] + b[0]) / 2 + ux * e / 2, y: (a[1] + b[1]) / 2 + uy * e / 2, w: l + e, h: ROAD_W, a: Math.atan2(uy, ux) * 180 / Math.PI })); } return out; }
/* No road drawn: a straight one from the gate towards the building */
function makeRoad(S) {
  const g = S.gates[0]; if (!g || S.edge.length < 3) return [];
  const e = G.nearPoly(g, S.edge), l = G.dist(e.a, e.b), c = G.centre(S.edge); let n = [-(e.b[1] - e.a[1]) / l, (e.b[0] - e.a[0]) / l];
  if (!G.inside([g[0] + n[0] * .5, g[1] + n[1] * .5], S.edge)) n = [-n[0], -n[1]];
  let d = 3; const max = 0.6 * Math.max(8, 2 * G.dist(g, c));
  while (d < max) { const p = G.rect({ x: g[0] + n[0] * (d / 2 + .3), y: g[1] + n[1] * (d / 2 + .3), w: d, h: ROAD_W, a: Math.atan2(n[1], n[0]) * 180 / Math.PI }); if (G.meet(p, S.edge) || [...S.blds, ...S.keeps].some(b => G.hit(p, b))) break; d += .5; }
  d = Math.max(3, d - 2); return [g, [+(g[0] + n[0] * d).toFixed(2), +(g[1] + n[1] * d).toFixed(2)]];
}

function arrange(S, way) {
  const rnd = v => Math.round(v * 100) / 100, gate = S.gates[0] || G.centre(S.edge), roads = roadPolys(S.road);
  const placed = S.items.filter(i => i.pin).map(i => ({ ...i })), lost = [];
  const site = S.edge, sg = G.signed(site) > 0 ? 1 : -1, bb = G.box(site), bcs = S.blds;
  const lines = [], add = (p, off, out, from) => { const s = (G.signed(p) > 0 ? 1 : -1) * (out ? -1 : 1); for (const [a, b] of G.edges(p)) { const l = G.dist(a, b); if (l < 2) continue; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; lines.push({ a, u, l, n: [-u[1] * s, u[0] * s], off, from }); } };
  add(site, .5, false, "e"); bcs.forEach(b => add(b, 2, true, "b")); roads.forEach(r => add(r, .4, true, "r")); S.keeps.forEach(k => add(k, .4, true, "k"));
  const long = lines.filter(l => l.from === "e").sort((x, y) => y.l - x.l)[0], base = Math.atan2(long.u[1], long.u[0]) * 180 / Math.PI;
  const step = Math.max(1.5, Math.sqrt(G.area(site)) / 28);
  const ok = (it, f) => {
    const p = G.rect(it); if (!p.every(q => G.inside(q, site)) || G.meet(p, site)) return false;
    const r = Math.hypot(it.w, it.h) / 2, g1 = G.rect(it, 1.4), g2 = G.rect(it, .3);
    if (bcs.some(b => G.hit(g1, b)) || S.keeps.some(b => G.hit(g2, b))) return false;
    if (!f.road && roads.some(b => G.hit(g2, b))) return false;
    if (S.gates.some(g => G.dist(g, [it.x, it.y]) < 3.2 + (f.road ? -3 : 0) + Math.min(it.w, it.h) / 2 && !f.road)) return false;
    const g3 = G.rect(it, .8);
    return !placed.some(o => G.dist([o.x, o.y], [it.x, it.y]) < r + Math.hypot(o.w, o.h) / 2 + 1 && !(f.road || FAC[o.k].road) && G.hit(g3, G.rect(o)));
  };
  const toB = q => bcs.length ? Math.min(...bcs.map(b => G.inside(q, b) ? 0 : G.nearPoly(q, b).d)) : 0;
  const toR = q => roads.length ? Math.min(...roads.map(b => G.inside(q, b) ? 0 : G.nearPoly(q, b).d)) : 0;
  const score = (it, f, from) => {
    const q = [it.x, it.y], w = { g: 0, b: 0, e: 0, r: 0, ...f.near }; let s = 0;
    if (way === 1) { if (f.g === "store") { w.b = w.b * 2.5 + 1; w.r *= .5; } if (f.g === "office") { w.g *= .35; w.e += 1; w.b -= .5; } }
    if (way === 2 && !f.reach && !f.spread) { w.e = w.e * 2 + 3; w.b *= .4; w.r *= .3; }
    s += w.g * G.dist(q, gate) + w.b * toB(q) + w.r * toR(q) + w.e * Math.max(0, G.nearPoly(q, site).d - Math.min(it.w, it.h) / 2);
    if (f.reach) s += bcs.flat().reduce((t, c) => t + Math.max(0, G.dist(c, q) - f.reach) * 12, 0);
    if (from === "x") s += 4;
    for (const o of placed) {
      const d = G.dist(q, [o.x, o.y]), of = FAC[o.k];
      if (f.like && f.like[o.k]) s += f.like[o.k] * d;
      const m = Math.max(f.away && f.away[o.k] || 0, of.away && of.away[it.k] || 0) + (it.w + o.w) / 3; if ((f.away && f.away[o.k] || of.away && of.away[it.k]) && d < m) s += (m - d) * 12;
      if (o.k === it.k && f.spread && d < f.spread) s += (f.spread - d) * 6;
    }
    return s;
  };
  for (const k of ORDER) {
    const f = FAC[k], want = S.want[k]; let left = want.n - placed.filter(i => i.k === k).length;
    for (let c = 0; c < left; c++) {
      let best = null, bs = 1e9; const make = (x, y, a) => ({ id: "", k, x, y, a, w: want.w, h: want.h });
      const tryIt = (it, from) => { const s = score(it, f, from); if (s < bs && ok(it, f)) { bs = s; best = it; } };
      if (f.road) { if (S.road.length > 1) { const [a, b] = S.road, l = G.dist(a, b), t = Math.min(l / 2, 1.5 + want.w / 2 + c * (want.w + 1)); const it = make(a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l, Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI); if (want.w < l) best = it; } }
      else {
        for (const L of lines) { if (f.fence && L.from !== "e") continue; const an = Math.atan2(L.u[1], L.u[0]) * 180 / Math.PI;
          for (const turn of f.fence || want.w === want.h ? [0] : [0, 90]) { const al = turn ? want.h : want.w, dp = turn ? want.w : want.h, off = f.fence || L.off;
            for (let t = .5; t + al <= L.l + (L.from === "e" ? -.5 : al); t += .5) tryIt(make(L.a[0] + L.u[0] * (t + al / 2) + L.n[0] * (off + dp / 2), L.a[1] + L.u[1] * (t + al / 2) + L.n[1] * (off + dp / 2), an + turn), L.from); } }
        if (!f.fence) for (let x = bb.x; x < bb.X; x += step) for (let y = bb.y; y < bb.Y; y += step) for (const t of [0, 90]) tryIt(make(x, y, base + t), "x");
      }
      if (best) { best.x = rnd(best.x); best.y = rnd(best.y); best.a = rnd(((best.a % 180) + 180) % 180); best.id = k + "-" + Math.random().toString(36).slice(2, 8); placed.push(best); } else lost.push(k);
    }
  }
  return { items: placed, lost };
}

function check(S) {
  const out = [], roads = roadPolys(S.road), P = S.items.map(i => ({ i, f: FAC[i.k], p: G.rect(i, -.02) })), nm = i => i.name || FAC[i.k].n, bad = (t, ...ids) => out.push({ l: "bad", t, ids }), warn = (t, ...ids) => out.push({ l: "warn", t, ids });
  if (S.edge.length < 3) return out;
  P.forEach(({ i, f, p }, n) => {
    if (!p.every(q => G.inside(q, S.edge)) || G.meet(p, S.edge)) bad(`${nm(i)} is outside the site edge`, i.id);
    if (S.blds.some(b => G.hit(p, b))) bad(`${nm(i)} is on the new building`, i.id);
    if (S.keeps.some(b => G.hit(p, b))) bad(`${nm(i)} is on ground to keep clear`, i.id);
    if (!f.road && roads.some(b => G.hit(p, b))) bad(`${nm(i)} blocks the truck road`, i.id);
    P.slice(n + 1).forEach(o => { if (G.hit(p, o.p)) bad(`${nm(i)} and ${nm(o.i)} are on top of each other`, i.id, o.i.id);
      const m = Math.max(f.away && f.away[o.i.k] || 0, o.f.away && o.f.away[i.k] || 0); if (m) { const d = Math.min(...G.rect(i).map(q => G.nearPoly(q, G.rect(o.i)).d), ...G.rect(o.i).map(q => G.nearPoly(q, G.rect(i)).d)); if (d < m * .6) warn(`${nm(i)} is only ${d.toFixed(1)} m from ${nm(o.i)}`, i.id, o.i.id); } });
    if (f.reach && S.blds.length) { const pts = S.blds.flat(), r = i.reach || f.reach, miss = pts.filter(q => G.dist(q, [i.x, i.y]) > r).length; if (miss) warn(`${nm(i)} does not reach ${miss} corner${miss > 1 ? "s" : ""} of the building`, i.id); if (G.edges(S.edge).some(([a, b]) => G.dist([i.x, i.y], G.nearSeg([i.x, i.y], a, b)) < r)) warn(`${nm(i)}: the arm passes over the fence. Check the neighbours and the power lines`, i.id); }
    if (i.k === "guard" && S.gates.length && Math.min(...S.gates.map(g => G.dist(g, [i.x, i.y]))) > 12) warn("Guard house is far from the gate", i.id);
  });
  if (!S.gates.length) warn("No gate is marked");
  for (const k in S.want) { const have = S.items.filter(i => i.k === k).length, w = S.want[k].n; if (S.items.length && have < w) bad(`No space for ${w - have} × ${FAC[k].n}. Make it smaller or remove something`); }
  return out;
}
function figures(S) { const a = S.edge.length > 2 ? G.area(S.edge) : 0, b = S.blds.reduce((s, p) => s + G.area(p), 0), k = S.keeps.reduce((s, p) => s + G.area(p), 0), f = S.items.filter(i => !FAC[i.k].road).reduce((s, i) => s + i.w * i.h, 0), r = S.road.slice(1).reduce((s, p, i) => s + G.dist(S.road[i], p) * ROAD_W, 0); return { a, b, k, f, r, free: Math.max(0, a - b - k - f - r), fence: a ? Math.max(0, G.length(S.edge) - 5 * S.gates.length) : 0 }; }

/* ---------- drawing ---------- */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pts = p => p.map(a => a[0].toFixed(2) + "," + a[1].toFixed(2)).join(" ");
function numbers(S) { const o = {}; let n = 0; for (const k in FAC) if (S.items.some(i => i.k === k)) o[k] = ++n; return o; }

function glyph(i, u) {
  const f = FAC[i.k], [, c, l] = GROUPS[f.g], w = i.w, h = i.h, x = -w / 2, y = -h / 2, th = `stroke="${c}" stroke-width="${.7 * u}" fill="none"`;
  const box = (fill = l, dash = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${c}" stroke-width="${1.5 * u}" ${dash && `stroke-dasharray="${5 * u} ${3 * u}"`}/>`;
  const v = (n, y1 = y, y2 = y + h) => Array.from({ length: Math.max(0, n - 1) }, (_, j) => `M${x + w * (j + 1) / n} ${y1}V${y2}`).join("");
  switch (i.k) {
    case "office": case "meet": case "store": case "aid": case "guard": { const d = Math.min(1, w * .3, h * .45); return box() + `<path d="${v(Math.round(w / .6), y, y + h * .12)}${v(Math.round(w / .6), y + h * .88, y + h)}M${x + w * .72} ${y + h}v${-d}a${d} ${d} 0 0 1 ${d} ${d}" ${th} opacity=".7"/>` + (i.k === "aid" ? `<path d="M${x + .3} ${y + .65}h.8M${x + .7} ${y + .25}v.8" stroke="#c0362c" stroke-width=".22"/>` : ""); }
    case "rebar": return box("#fff6ea", 1) + `<path d="${Array.from({ length: 9 }, (_, j) => `M${x + .5} ${y + h * (j + 1) / 10}h${w - 1}`).join("")}" ${th}/><path d="M${x + w * .2} ${y + .2}v${h - .4}M${x + w * .8} ${y + .2}v${h - .4}" stroke="${c}" stroke-width=".18"/>`;
    case "form": return box("#fff6ea", 1) + [0, 1, 2].map(j => `<rect x="${x + w * (.06 + j * .31)}" y="${y + h * .14}" width="${w * .26}" height="${h * .72}" fill="${l}" ${th.replace('fill="none"', "")}/>`).join("");
    case "sand": return box("#fff6ea") + `<path d="M0 ${y}V${y + h}" ${th}/>` + [-1, 1].map(s => `<ellipse cx="${s * w / 4}" cy="0" rx="${w * .19}" ry="${h * .36}" fill="${s < 0 ? "#f0d59a" : "#cfc8bd"}" ${th.replace('fill="none"', "")}/>`).join("");
    case "unload": return box("#fff", 1) + `<path d="${Array.from({ length: Math.floor((w + h) / 1.4) }, (_, j) => { const t = (j + 1) * 1.4; return `M${x + Math.min(t, w)} ${y + Math.max(0, t - w)}L${x + Math.max(0, t - h)} ${y + Math.min(t, h)}`; }).join("")}" ${th} opacity=".45"/>`;
    case "toilet": { const n = Math.max(1, Math.round(w / 1.2)); return box() + `<path d="${v(n)}" ${th}/>` + Array.from({ length: n }, (_, j) => `<ellipse cx="${x + w * (j + .5) / n}" cy="${y + h * .32}" rx=".22" ry=".3" fill="#fff" ${th.replace('fill="none"', "")}/>`).join(""); }
    case "wash": { const n = Math.max(2, Math.round(w / .8)); return box() + Array.from({ length: n }, (_, j) => `<circle cx="${x + w * (j + .5) / n}" cy="0" r=".24" fill="#fff" ${th.replace('fill="none"', "")}/>`).join(""); }
    case "rest": { const n = Math.max(2, Math.round(w / 2)); return box() + Array.from({ length: n }, (_, j) => `<rect x="${x + w * (j + .5) / n - .35}" y="${y + h * .18}" width=".7" height="${h * .64}" fill="#fff" ${th.replace('fill="none"', "")}/>`).join(""); }
    case "moto": return box("#fff") + `<path d="${v(Math.round(w / .8))}" ${th}/>`;
    case "car": return box("#fff") + `<path d="${v(Math.max(1, Math.round(w / 2.5)))}" ${th}/>`;
    case "water": return box("#fff", 1) + `<circle r="${Math.min(w, h) * .4}" fill="${l}" ${th.replace('fill="none"', "")}/>`;
    case "gen": return box() + `<path d="M.2 -.8L-.4 .15H.05L-.2 .8L.45 -.15H0Z" fill="${c}"/>`;
    case "waste": return box("#fff", 1) + `<path d="${v(3)}" ${th}/>` + [.17, .5, .83].map(t => `<rect x="${x + w * (t - .1)}" y="${y + h * .25}" width="${w * .2}" height="${h * .5}" fill="${l}" ${th.replace('fill="none"', "")}/>`).join("");
    case "wheel": return box("#dff1fb") + `<path d="${Array.from({ length: 3 }, (_, j) => `M${x + .4} ${y + h * (j + 1) / 4}q.4 -.4 .8 0t.8 0${"t.8 0".repeat(Math.max(0, Math.floor((w - 2.4) / .8)))}`).join("")}" stroke="#2a78d6" stroke-width="${u}" fill="none"/>`;
    case "muster": return box(l, 1) + [0, 90, 180, 270].map(a => `<path transform="rotate(${a})" d="M${-w * .42} ${-h * .42}l${w * .16} ${h * .05}l${-w * .11} ${h * .11}Z" fill="${c}"/>`).join("");
    case "crane": return box("#fff") + `<path d="M${x} ${y}L${-x} ${-y}M${-x} ${y}L${x} ${-y}" ${th}/><circle r=".7" fill="${c}"/>`;
    case "fire": return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#e23b30" stroke="#8d1912" stroke-width="${u}"/>`;
    case "sign": return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  }
  return box();
}

/* o: names, sel (id), bad (set of ids), hit (invisible touch area), mark (marks visible strongly), dims */
function drawPlan(S, u, o = {}) {
  const no = numbers(S), fs = (o.fs || 11) * u; let s = "";
  const text = (x, y, t, size, col, extra = "") => `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-size="${size}" fill="${col}" text-anchor="middle" dominant-baseline="central" font-weight="600" paint-order="stroke" stroke="#fff" stroke-width="${size * .28}" stroke-linejoin="round" ${extra}>${esc(t)}</text>`;
  s += S.keeps.map(p => `<polygon points="${pts(p)}" fill="url(#hk${o.id || ""})" stroke="#c0362c" stroke-width="${1.2 * u}" stroke-dasharray="${6 * u} ${4 * u}"/>`).join("");
  const rp = roadPolys(S.road); if (rp.length) s += `<g fill="#e4e4de">${rp.map(p => `<polygon points="${pts(p)}"/>`).join("")}</g><polyline points="${pts(S.road)}" fill="none" stroke="#8a8a80" stroke-width="${1.2 * u}" stroke-dasharray="${10 * u} ${6 * u}"/>`;
  s += S.blds.map(p => { const c = G.centre(p); return `<polygon points="${pts(p)}" fill="rgba(31,77,43,.13)" stroke="#1f4d2b" stroke-width="${2.2 * u}"/>${o.names !== false ? text(c[0], c[1], TR("New building"), fs * 1.15, "#1f4d2b") : ""}`; }).join("");
  if (S.edge.length > 2) {
    s += `<polygon points="${pts(S.edge)}" fill="none" stroke="#2e8540" stroke-width="${4 * u}" stroke-linejoin="round"/><polygon points="${pts(S.edge)}" fill="none" stroke="#fff" stroke-width="${1.2 * u}" stroke-dasharray="${2 * u} ${8 * u}"/>`;
    if (o.dims) { const sg = G.signed(S.edge) > 0 ? 1 : -1; s += G.edges(S.edge).map(([a, b]) => { const l = G.dist(a, b); if (l < 30 * u) return ""; let an = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; const n = [(b[1] - a[1]) / l * sg, -(b[0] - a[0]) / l * sg], x = (a[0] + b[0]) / 2 + n[0] * fs * 1.1, y = (a[1] + b[1]) / 2 + n[1] * fs * 1.1; if (an > 90 || an < -89) an += 180; return text(x, y, l.toFixed(2) + " m", fs * .92, "#1f4d2b", `transform="rotate(${an.toFixed(1)} ${x.toFixed(2)} ${y.toFixed(2)})"`); }).join(""); }
  }
  s += S.gates.map(g => { const e = S.edge.length > 2 && G.nearPoly(g, S.edge); if (!e) return `<circle cx="${g[0]}" cy="${g[1]}" r="${8 * u}" fill="#f08c00"/>`; const an = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) * 180 / Math.PI; const c = G.centre(S.edge), out = [g[0] - c[0], g[1] - c[1]], ol = Math.hypot(...out) || 1; return `<g transform="translate(${g[0]} ${g[1]}) rotate(${an})"><rect x="-2.5" y="${-3 * u}" width="5" height="${6 * u}" fill="#fff" stroke="#f08c00" stroke-width="${1.6 * u}"/><path d="M-2.5 0a2.5 2.5 0 0 1 2.5 2.5M2.5 0a2.5 2.5 0 0 0 -2.5 2.5" stroke="#f08c00" stroke-width="${1.2 * u}" fill="none"/></g>${o.names !== false ? text(g[0] + out[0] / ol * fs * 1.9, g[1] + out[1] / ol * fs * 1.9, TR("Gate"), fs, "#a65f00") : ""}`; }).join("");
  const list = [...S.items].sort((a, b) => (FAC[b.k].road || 0) - (FAC[a.k].road || 0));
  s += list.filter(i => FAC[i.k].reach).map(i => `<circle cx="${i.x}" cy="${i.y}" r="${i.reach || FAC[i.k].reach}" fill="rgba(106,74,176,.05)" stroke="#6a4ab0" stroke-width="${1.2 * u}" stroke-dasharray="${8 * u} ${5 * u}" pointer-events="none"/>`).join("");
  s += list.map((i, n) => {
    const bad = o.bad && o.bad.has(i.id), sel = o.sel === i.id, big = Math.max(i.w, i.h), small = Math.min(i.w, i.h), c = GROUPS[FAC[i.k].g][1], r = fs * .78; let ta = i.w >= i.h ? i.a : i.a + 90; ta = ((ta + 90) % 180 + 180) % 180 - 90; if (ta === -90) ta = 90;
    const nm = i.name || TR(FAC[i.k].n), nw = tw(nm, 600) * fs * .95 + fs * .3, fits = o.names !== false && nw + r * 2.6 < big * 1.02 && small > fs * 1.4;
    const lab = fits ? `<g transform="rotate(${ta})"><rect x="${-(nw + r * 2.4) / 2}" y="${-r}" width="${nw + r * 2.4}" height="${2 * r}" rx="${r}" fill="#fff" opacity=".94"/><circle cx="${-(nw) / 2 - r * .2}" r="${r}" fill="${c}"/><text transform="translate(${-(nw) / 2 - r * .2} 0) rotate(${-ta})" font-size="${fs * .86}" fill="#fff" font-weight="800" text-anchor="middle" dominant-baseline="central">${no[i.k]}</text><text x="${r * 1.0}" font-size="${fs * .95}" fill="#14241a" font-weight="600" text-anchor="middle" dominant-baseline="central">${esc(nm)}</text></g>`
      : `<circle r="${r}" fill="${c}" stroke="#fff" stroke-width="${u}"/><text font-size="${fs * .86}" fill="#fff" font-weight="800" text-anchor="middle" dominant-baseline="central">${no[i.k]}</text>`;
    const pad = Math.max(0, 22 * u - small / 2);
    return `<g class="it" data-id="${esc(i.id)}" transform="translate(${i.x} ${i.y})" ${o.anim ? `style="--n:${n}"` : ""}><title>${esc(nm)}</title><g transform="rotate(${i.a})">${o.hit ? `<rect x="${-i.w / 2 - pad}" y="${-i.h / 2 - pad}" width="${i.w + 2 * pad}" height="${i.h + 2 * pad}" fill="transparent"/>` : ""}${glyph(i, u)}${bad ? `<rect x="${-i.w / 2}" y="${-i.h / 2}" width="${i.w}" height="${i.h}" fill="rgba(192,54,44,.22)" stroke="#c0362c" stroke-width="${3 * u}"/>` : ""}${sel ? `<rect x="${-i.w / 2 - 4 * u}" y="${-i.h / 2 - 4 * u}" width="${i.w + 8 * u}" height="${i.h + 8 * u}" fill="none" stroke="#14241a" stroke-width="${2 * u}" stroke-dasharray="${6 * u} ${3 * u}"/>` : ""}</g>${lab}${o.setup && o.setup[i.id] && o.setup[i.id].on ? `<g transform="translate(${r * 1.25} ${-r * 1.25})"><circle r="${r * .8}" fill="#1f8a3b" stroke="#fff" stroke-width="${1.4 * u}"/><path d="M${-r * .36} 0l${r * .26} ${r * .3}L${r * .4} ${-r * .28}" fill="none" stroke="#fff" stroke-width="${r * .2}" stroke-linecap="round" stroke-linejoin="round"/></g>` : ""}</g>`;
  }).join("");
  return s;
}
const hatch = (u, id = "") => `<defs><pattern id="hk${id}" width="${9 * u}" height="${9 * u}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${9 * u}" height="${9 * u}" fill="rgba(192,54,44,.05)"/><path d="M0 0V${9 * u}" stroke="#c0362c" stroke-opacity=".35" stroke-width="${1.4 * u}"/></pattern></defs>`;
const baseSvg = (B, op = 1) => !B || !B.src ? "" : `<image href="${esc(B.src)}" x="0" y="0" width="${B.w}" height="${B.h}" preserveAspectRatio="none" opacity="${op}"/>`;


/* What comes from the database is cleaned before it is drawn: numbers are numbers, unknown facilities are left out */
const num = (v, d, lo = -1e5, hi = 1e5) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const pt = (p) => Array.isArray(p) && p.length > 1 ? [num(p[0], 0), num(p[1], 0)] : null, poly = (p) => (Array.isArray(p) ? p : []).map(pt).filter(Boolean), arr = (x) => (Array.isArray(x) ? x : []);
function norm(P, info) {
  P = P || {}; const workers = Math.round(num(P.workers, 40, 1, 2000)), sug = suggest(workers), want = {};
  for (const k in FAC) { const w = (P.want || {})[k]; want[k] = w ? { n: Math.round(num(w.n, 0, 0, 20)), w: num(w.w, sug[k].w, .3, 100), h: num(w.h, sug[k].h, .3, 100) } : P.want ? { ...sug[k], n: 0 } : sug[k]; }
  const seen = new Set(), items = arr(P.items).filter((i) => i && Object.keys(FAC).includes(i.k)).slice(0, 200).map((i) => { let id = String(i.id || "").replace(/[^\w-]/g, "").slice(0, 40) || newId(i.k); while (seen.has(id)) id = newId(i.k); seen.add(id);
    const o = { id, k: i.k, x: num(i.x, 0), y: num(i.y, 0), w: num(i.w, FAC[i.k].w, .3, 100), h: num(i.h, FAC[i.k].h, .3, 100), a: num(i.a, 0) }; if (i.name) o.name = String(i.name).slice(0, 40); if (i.pin) o.pin = 1; if (i.reach) o.reach = num(i.reach, 30, 5, 120); return o; });
  const s = (v, n) => String(v == null ? "" : v).slice(0, n), I = info || {};
  return { edge: poly(P.edge), blds: arr(P.blds).map(poly).filter((p) => p.length > 2), keeps: arr(P.keeps).map(poly).filter((p) => p.length > 2), road: poly(P.road), gates: poly(P.gates), items, workers, want, way: Math.round(num(P.way, 0, 0, 2)), scaled: !!P.scaled,
    info: { bid: I.bid ? 1 : 0, project: s(I.project, 60), place: s(I.place, 60), no: s(I.no, 40), rev: s(I.rev, 6), by: s(I.by, 40), date: s(I.date, 20), checked: s(I.checked, 40), checked_on: s(I.checked_on, 20), north: num(I.north, 0, -180, 180) } };
}
const planOf = (S) => { const { info, ...p } = S; return JSON.parse(JSON.stringify(p)); };
const newId = (k) => k + "-" + Math.random().toString(36).slice(2, 8);

/* A3 paper, 420 x 297 mm, at a real drawing scale. trip = {to, name, out_on, res, signer, position, back_on}: what was typed from the signed paper, in blue */
const SCALES = [50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 2500];
const RES = [["A", "Approved"], ["B", "Approved with comments"], ["C", "Correct and send again"]];
function sheet(S, B, o = {}) { return inLang(o.lang, () => {
  const W = 286, H = 273, bx = S.edge.length > 2 ? G.box(S.edge) : { x: 0, y: 0, X: B.w, Y: B.h }, sc = SCALES.find(n => (bx.X - bx.x) * 1000 / n < W - 26 && (bx.Y - bx.y) * 1000 / n < H - 40) || 5000, k = 1000 / sc, cx = (bx.x + bx.X) / 2, cy = (bx.y + bx.Y) / 2, u = .28 / k;
  const no = numbers(S), f = figures(S), L = 300, tr = o.trip || {}, BLUE = "#1a4fb4";
  // mx = the longest it may be: a longer text gets smaller letters, then it is cut
  const t = (x, y, s, z = 3, w = 400, c = "#14241a", a = "start", mx = 0) => { s = String(s ?? ""); if (mx) { let l = tw(s, w) * z; if (l > mx) { z = Math.max(z * .62, z * mx / l); while (s.length > 2 && tw(s, w) * z > mx) s = s.slice(0, s.endsWith("…") ? -2 : -1) + "…"; } } return `<text x="${x}" y="${y}" font-size="${z.toFixed(2)}" font-weight="${w}" fill="${c}" text-anchor="${a}">${esc(s)}</text>`; }, m2 = v => Math.round(v).toLocaleString("en-US") + " m²";
  const row = Math.min(5.7, 119 / Math.max(1, Object.keys(no).length)); let y = 62; const rows = Object.keys(no).map(key => { const its = S.items.filter(i => i.k === key), sizes = [...new Set(its.map(i => `${i.w} × ${i.h}`))], c = GROUPS[FAC[key].g][1]; const r = `<circle cx="${L + 5.4}" cy="${y - 1.1}" r="2.3" fill="${c}"/>${t(L + 5.4, y - .1, no[key], 2.7, 800, "#fff", "middle")}${t(L + 10, y, its.length === 1 && its[0].name || TR(FAC[key].n), 3, 400, "#14241a", "start", 56)}${t(L + 72, y, its.length, 3, 600, "#14241a", "end")}${t(L + 106, y, sizes.length === 1 ? sizes[0] : TR("various"), 3, 400, "#14241a", "end")}<path d="M${L + 3} ${y + 2}H${L + 107}" stroke="#dfe7e0" stroke-width=".2"/>`; y += row; return r; }).join("");
  y += 2; const fig = [["Site area", m2(f.a)], ["New building", m2(f.b)], ["Facilities and truck road", m2(f.f + f.r)], ["Free ground", m2(f.free)], ["Fence to build", Math.round(f.fence) + " m"]].map(([a, b], i) => t(L + 3, y + i * 4.6 + 2, TR(a), 2.8, 400, "#4a5a50") + t(L + 107, y + i * 4.6 + 2, b, 2.8, 600, "#14241a", "end")).join("");
  const bar = sc <= 150 ? 5 : sc <= 300 ? 10 : sc <= 600 ? 20 : 50, bl = bar * k, sy = 233;
  const tick = S.info.bid ? t(L + 3, 221.6, TR("The final plan is made when the project is awarded."), 2.8, 400, "#14241a", "start", 104) : RES.map(([c, n], i) => { const x = L + 3 + [0, 23, 66][i], on = tr.res === c; return `<rect x="${x}" y="218.6" width="3.6" height="3.6" fill="#fff" stroke="#14241a" stroke-width=".3"/>${on ? `<path d="M${x + .6} 220.5l1 1.1 1.7 -2.3" fill="none" stroke="${BLUE}" stroke-width=".7"/>` : ""}${t(x + 4.8, 221.6, TR(n), 2.8, 600, on ? BLUE : "#14241a", "start", [17.5, 37, 32][i])}`; }).join("");
  const sign = [["Prepared by", S.info.by, S.info.date], ["Checked by (PM)", S.info.checked, S.info.checked_on], ["Client", tr.signer ? tr.signer + (tr.position ? ", " + tr.position : "") : "", tr.back_on || ""]].slice(0, S.info.bid ? 2 : 3);
  return { scale: sc, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 297" font-family="${FONT}">${o.fonts ? `<style>${o.fonts}</style>` : ""}<rect width="420" height="297" fill="#fff"/><defs><clipPath id="mbcp"><rect x="10" y="10" width="${W + 1}" height="${H}"/></clipPath></defs>${hatch(u, "s")}
<g clip-path="url(#mbcp)"><g transform="translate(${10 + W / 2} ${10 + (H - 14) / 2}) scale(${k}) translate(${-cx} ${-cy})">${baseSvg(B, .5)}${drawPlan(S, u, { id: "s", dims: 1, fs: 10 })}</g>
<rect x="10" y="268" width="${W + 1}" height="15" fill="#fff"/></g>
<g transform="translate(16 275)"><rect width="${bl}" height="1.6" fill="#14241a"/><rect x="${bl}" width="${bl}" height="1.6" fill="#fff" stroke="#14241a" stroke-width=".25"/>${t(0, -1.5, "0", 2.8)}${t(bl, -1.5, bar + " m", 2.8, 400, "#14241a", "middle")}${t(bl * 2, -1.5, bar * 2 + " m", 2.8, 400, "#14241a", "middle")}</g>
${[["#2e8540", "Fence"], ["#8a8a80", "Truck road"], ["#1f4d2b", "New building"], ["#c0362c", "Keep clear"]].map(([c, n], i) => `<rect x="${128 + i * 34}" y="272.6" width="7" height="3.4" fill="${i === 2 ? "rgba(31,77,43,.13)" : i === 0 ? c : i === 3 ? "rgba(192,54,44,.12)" : "#e4e4de"}" stroke="${c}" stroke-width=".4" ${i === 3 ? 'stroke-dasharray="1.4 .8"' : ""}/>${t(137 + i * 34, 275.4, TR(n), 2.9, 400, "#14241a", "start", 24)}`).join("")}
<g transform="translate(284 24) rotate(${+S.info.north || 0})"><circle r="8" fill="#fff" stroke="#14241a" stroke-width=".4"/><path d="M0 -6.5L2.6 4L0 2.2L-2.6 4Z" fill="#14241a"/></g>${t(284, 37, "N", 4, 800, "#14241a", "middle")}
<rect x="10" y="10" width="400" height="273" fill="none" stroke="#14241a" stroke-width=".6"/><path d="M297 10V283M297 53H410M297 211.6H410M297 226H410M297 ${sy + 24}H410" stroke="#14241a" stroke-width=".35"/>
${o.logo ? `<image href="${esc(o.logo)}" x="${L + 3}" y="13" width="46" height="13" preserveAspectRatio="xMinYMid meet"/>` : t(L + 3, 22, "Green In Design", 6, 800)}
${t(L + 3, 35, TR("Site mobilization plan"), 6, 800, "#1f4d2b", "start", 104)}${t(L + 3, 41.5, S.info.project, 3.8, 600, "#14241a", "start", 104)}${t(L + 3, 47.5, S.info.place, 3.1, 400, "#4a5a50", "start", 104)}
${t(L + 3, 57.4, TR("Site facilities"), 2.7, 600, "#4a5a50")}${t(L + 72, 57.4, TR("Qty"), 2.7, 600, "#4a5a50", "end")}${t(L + 106, 57.4, TR("Size (m)"), 2.7, 600, "#4a5a50", "end")}${`<g transform="translate(0 1.6)">${rows}${fig}</g>`}
${t(L + 3, 215.8, TR(S.info.bid ? "Plan for the tender" : "Client's answer: tick one, and write comments on the drawing"), 2.7, 600, "#4a5a50", "start", 104)}${tick}
${sign.map(([n, a, d], i) => `${t(L + 3 + i * 36, sy - 2.6, TR(n), 2.8, 600, "#4a5a50", "start", 32)}<path d="M${L + 3 + i * 36} ${sy + 13}h32" stroke="#14241a" stroke-width=".25"/>${t(L + 3 + i * 36, sy + 17, a, 2.8, 400, i === 2 ? BLUE : "#14241a", "start", 32)}${t(L + 3 + i * 36, sy + 21.6, TR("Date:") + (d ? " " + d : ""), 2.6, 400, i === 2 && d ? BLUE : "#4a5a50", "start", 32)}`).join("")}
${[["Plan no.", S.info.no], ["Revision", S.info.rev], ["Date", S.info.date], ["Scale", `1:${sc}, A3`]].map(([a, b], i) => t(L + 3 + (i % 2) * 58, sy + 30.4 + (i >> 1) * 11, TR(a), 2.6, 400, "#4a5a50") + t(L + 3 + (i % 2) * 58, sy + 35 + (i >> 1) * 11, b, 3.5, 600, "#14241a", "start", 48)).join("")}
${t(10, 288.5, "Green In Design Management System", 2.9, 600, "#1f4d2b")}${t(410, 288.5, TR("All sizes in metres. Check on site before setting out."), 2.9, 400, "#4a5a50", "end")}</svg>` };
}); }

/* files: any address → data: address, so the drawing and the PDF hold the picture themselves */
const readBlob = (b) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => no(new Error("The file cannot be read.")); f.readAsDataURL(b); });
const dataUrl = async (u) => { if (/^data:/.test(u)) return u; const r = await fetch(u); if (!r.ok) throw new Error("The layout could not be opened. Check the internet and try again."); return readBlob(await r.blob()); };
let FONTS = null, LOGO = "";
const logo = async () => LOGO || (LOGO = await dataUrl("img/logo-landscape.png").catch(() => ""));
const fonts = () => FONTS || (FONTS = Promise.all([400, 600, 800].map(async (w) => `@font-face{font-family:'GID Jakarta';font-weight:${w};src:url(${await dataUrl(`fonts/plus-jakarta-sans-${w}.woff`)})}`)
  .concat([(async () => `@font-face{font-family:'GID Khmer';font-weight:400;src:url(${await dataUrl("fonts/krasar-400.woff2")});unicode-range:U+1780-17FF,U+19E0-19FF,U+200B-200D,U+25CC}`)()])).then((l) => l.join("")).catch((e) => { FONTS = null; throw e; }));
/* The A3 page as a sharp picture (254 dots per inch), then in a PDF by app.js */
async function pageJpeg(S, B, o) {
  const im = new Image(), url = URL.createObjectURL(new Blob([sheet(S, B, { ...o, logo: await logo(), fonts: await fonts() }).svg.replace("<svg ", '<svg width="4200" height="2970" ')], { type: "image/svg+xml" }));
  try { im.src = url; await im.decode(); await new Promise((r) => setTimeout(r, 300)); // fonts and the picture inside the drawing need a moment
    const c = document.createElement("canvas"); c.width = 4200; c.height = 2970; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 4200, 2970); x.drawImage(im, 0, 0, 4200, 2970); return c.toDataURL("image/jpeg", .9);
  } finally { URL.revokeObjectURL(url); }
}
/* The plan to look at (not to change): fills the box, a tap on a facility calls o.tap(id) */
function view(box, S, B, o = {}) {
  const b = S.edge.length > 2 ? G.box(S.edge) : { x: 0, y: 0, X: B.w, Y: B.h }, bw = b.X - b.x, bh = b.Y - b.y;
  const draw = () => { const px = box.clientWidth; if (!px) return; const m = Math.max(bw * 38 / Math.max(80, px - 76), Math.max(bw, bh) * .03), w = bw + 2 * m, h = bh + 2 * m, u = w / px; box.innerHTML = inLang(o.lang, () => `<svg class="mob-v" viewBox="${b.x - m} ${b.y - m} ${w} ${h}" font-family="${FONT}" role="img" aria-label="${esc(TR("Site mobilization plan"))}">${hatch(u, "v")}<rect x="${b.x - m}" y="${b.y - m}" width="${w}" height="${h}" fill="#fff"/>${baseSvg(B, .5)}${drawPlan(S, u, { id: "v", fs: px < 520 ? 8.5 : 12, setup: o.setup, hit: !!o.tap })}</svg>`); };
  box.classList.add("notr"); let last = 0; if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { if (box.clientWidth !== last) { last = box.clientWidth; draw(); } }).observe(box); else draw();
  if (o.tap) box.addEventListener("click", (e) => { const it = e.target.closest(".it"); if (it) o.tap(it.dataset.id); });
}

/* ---------- the editor: 5 steps, works with a finger, a mouse and the keyboard ----------
   o: plan, base {src, w, h, name, paper}, info, step, docs [{id, label}], openDoc(id) → File, pdfjs() → pdf.js, actions [{label, cls, run(say)}], pdf(S, B, lang), save({plan, base, info}) → Promise, lang */
const STEPS = ["Layout", "Mark the site", "Facilities", "Arrange", "A3 plan"];
function editor(root, o) {
  const $ = (id) => root.querySelector("#mob-" + id), clone = (x) => JSON.parse(JSON.stringify(x)), r2 = (v) => Math.round(v * 100) / 100;
  let S = norm(o.plan, o.info), B = o.base || null, step = 0, sel = null, tool = null, tmp = [], undo = [], redo = [], op = .75, names = true, drop = false, paperSc = 0, stale = false, lang = o.lang === "km" ? "km" : "en", logoSrc = "", dead = false, busy = false, openNo = 0;
  const v = { x: 0, y: 0, s: 10 }, UI = () => (window.I18N && I18N.lang === "km" ? "km" : "en");
  root.classList.add("mob");
  root.innerHTML = `<div class="mob-steps" id="mob-steps"></div><div class="mob-main"><section class="mob-panel" id="mob-panel"></section><section class="mob-stage" id="mob-stage"><svg id="mob-cv" class="mob-cv notr" tabindex="0" role="application" aria-label="Site layout" font-family="${FONT}"><g id="mob-cam"><g id="mob-base"></g><g id="mob-top"></g></g></svg>
<div class="mob-hint" id="mob-hint" hidden></div><div class="mob-ur"><button type="button" class="btn small" id="mob-undo" data-ma="undo">Undo</button><button type="button" class="btn small" id="mob-redo" data-ma="redo">Redo</button><span class="mob-saved" id="mob-saved" role="status"></span></div>
<div class="mob-zoom"><button type="button" class="btn" data-ma="zi" aria-label="Zoom in">+</button><button type="button" class="btn" data-ma="zo" aria-label="Zoom out">−</button><button type="button" class="btn" data-ma="zf">All</button></div>
<div class="mob-paper notr" id="mob-paper" hidden></div><div class="mob-none" id="mob-none">Open a layout to start.</div></section></div><dialog class="mob-dlg" id="mob-dlg"></dialog>`;

  // ----- saving: a moment after every change, one save at a time, always the newest -----
  let timer = 0, dirty = false, saving = null, failed = "";
  const state = (t, bad) => { const el = $("saved"); if (el) { el.textContent = t; el.classList.toggle("bad", !!bad); } };
  const ready = () => !!(B && S.scaled);
  const touch = () => { dirty = true; if (!ready()) return; state("Not saved yet"); clearTimeout(timer); timer = setTimeout(() => flush().catch(() => {}), o.wait || 1500); };
  async function flush() {
    clearTimeout(timer); if (saving) { await saving.catch(() => {}); } if (!dirty || !ready()) return;
    dirty = false; state("Saving…");
    saving = (async () => { try { await o.save({ plan: planOf(S), base: { ...B }, info: { place: S.info.place, north: S.info.north } }); failed = ""; if (!dirty) state("Saved"); }
      catch (e) { dirty = true; failed = (e && e.message) || String(e); state("Not saved", true); throw e; } finally { saving = null; } })();
    return saving;
  }
  const push = () => { undo.push(JSON.stringify(S)); if (undo.length > 60) undo.shift(); redo = []; };
  const change = (fn) => { push(); fn(); touch(); paint(); };

  // ----- the drawing on the screen -----
  const size = () => { const r = $("cv").getBoundingClientRect(); return [r.width || 600, r.height || 400]; };
  function fit() { if (!B) return; const [w, h] = size(), b = step > 1 && S.edge.length > 2 ? G.box(S.edge) : { x: 0, y: 0, X: B.w, Y: B.h }, pad = w < 520 ? 16 : 34, top = tool ? (w < 520 ? 100 : 56) : 44; v.s = Math.max(.02, Math.min((w - pad * 2) / (b.X - b.x), (h - pad * 2 - 50 - top) / (b.Y - b.y))); v.x = w / 2 - (b.x + b.X) / 2 * v.s; v.y = (h + top) / 2 - 20 - (b.y + b.Y) / 2 * v.s; draw(); }
  const zoom = (f, cx, cy) => { const [w, h] = size(); cx ??= w / 2; cy ??= h / 2; const n = Math.max(.02, Math.min(400, v.s * f)); v.x = cx - (cx - v.x) * n / v.s; v.y = cy - (cy - v.y) * n / v.s; v.s = n; draw(); };
  const world = (e) => { const r = $("cv").getBoundingClientRect(); return [(e.clientX - r.left - v.x) / v.s, (e.clientY - r.top - v.y) / v.s]; };
  let shown = null;
  function draw() {
    $("none").hidden = !!B; if (!B) return;
    const u = 1 / v.s; $("cam").setAttribute("transform", `translate(${v.x} ${v.y}) scale(${v.s})`);
    if (shown !== B.src) { $("base").innerHTML = `<rect fill="#fff"/>` + baseSvg(B); shown = B.src; }
    [...$("base").children].forEach((el, i) => { el.setAttribute("width", B.w); el.setAttribute("height", B.h); if (i) el.setAttribute("opacity", step < 2 ? 1 : op); });
    const bad = new Set(step === 3 ? check(S).filter((c) => c.l === "bad").flatMap((c) => c.ids) : []), show = step === 0 ? { ...S, items: [], keeps: [], road: [] } : step === 1 ? { ...S, items: [] } : S;
    let h = hatch(u, "e") + inLang(UI(), () => drawPlan(show, u, { id: "e", sel, bad, hit: 1, dims: step < 3, names, anim: drop, fs: size()[0] < 520 ? 8.5 : 12 }));
    const dot = (p, id, c = "#1f4d2b") => `<g class="h" data-h="${id}"><circle cx="${p[0]}" cy="${p[1]}" r="${20 * u}" fill="transparent"/><circle cx="${p[0]}" cy="${p[1]}" r="${6 * u}" fill="#fff" stroke="${c}" stroke-width="${3 * u}"/></g>`;
    if (step === 1 && !tool) h += S.edge.map((p, i) => dot(p, "edge:0:" + i)).join("") + S.blds.map((b, j) => b.map((p, i) => dot(p, `blds:${j}:${i}`)).join("")).join("") + S.keeps.map((b, j) => b.map((p, i) => dot(p, `keeps:${j}:${i}`, "#c0362c")).join("")).join("") + S.road.map((p, i) => dot(p, "road:0:" + i, "#6b6b60")).join("") + S.gates.map((p, i) => dot(p, "gates:0:" + i, "#f08c00")).join("");
    if (tool) h += `<polyline points="${pts(tmp)}" fill="none" stroke="#d43d00" stroke-width="${3 * u}"/>` + tmp.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${(i ? 5 : 8) * u}" fill="${i ? "#d43d00" : "#fff"}" stroke="#d43d00" stroke-width="${3 * u}"/>`).join("");
    $("top").innerHTML = h; $("top").setAttribute("class", drop ? "drop" : ""); $("cv").classList.toggle("draw", !!tool);
  }

  // ----- marking on the drawing -----
  const TOOL = { meas: ["Tap both ends of a length you know, for example one wall", 2], edge: ["Tap each corner of the site, one after the other", 3], blds: ["Tap each corner of the new building", 3], keeps: ["Tap around the ground that must stay free", 3], road: ["Tap where trucks drive: start at the gate, then each turn", 2], gates: ["Tap the place of the gate on the site edge", 1] };
  function start(t) { tool = t; tmp = []; sel = null; hint(); fit(); $("cv").focus({ preventScroll: true }); }
  function hint() {
    root.classList.toggle("tooling", !!tool); const h = $("hint"); h.hidden = !tool; if (!tool) return;
    if (tool === "meas" && tmp.length === 2) { h.innerHTML = `<span>How long is this line?</span><input id="mob-mlen" type="number" inputmode="decimal" min="0.1" step="any" aria-label="Length in metres"><span>m</span><button type="button" class="btn small" data-ma="mok">Set size</button><button type="button" class="btn small q" data-ma="tx">Cancel</button>`; $("mlen").focus(); return; }
    const can = tmp.length >= TOOL[tool][1] && tool !== "gates";
    h.innerHTML = `<span>${TOOL[tool][0]}</span>${tmp.length ? `<b>${tmp.length}</b>` : ""}${can ? '<button type="button" class="btn small" data-ma="tok">Done</button>' : ""}${tmp.length ? '<button type="button" class="btn small q" data-ma="tb">Back one</button>' : ""}<button type="button" class="btn small q" data-ma="tx">Cancel</button>`;
  }
  function tap(p) {
    p = p.map(r2);
    if (tool === "gates") { if (S.edge.length > 2) p = G.nearPoly(p, S.edge).p.map(r2); tool = null; hint(); change(() => { S.gates.push(p); stale = S.items.length > 0; }); return fit(); }
    if (tool === "meas" && tmp.length === 2) return;
    if (tmp.length > 2 && tool !== "road" && G.dist(p, tmp[0]) * v.s < 16) return done();
    if (tool === "road" && !tmp.length && S.gates.length) { const g = S.gates.find((q) => G.dist(q, p) < 4); if (g) p = [...g]; }
    const l = tmp[tmp.length - 1]; if (l && G.dist(p, l) * v.s < 3) return; // the same place twice
    if (l && tool !== "meas") { const a = Math.abs(Math.atan2(p[1] - l[1], p[0] - l[0]) * 180 / Math.PI) % 90; if (Math.min(a, 90 - a) < 3) Math.abs(p[0] - l[0]) > Math.abs(p[1] - l[1]) ? p[1] = l[1] : p[0] = l[0]; }
    tmp.push(p); hint(); draw();
  }
  function done() { const t = tool, q = tmp; if (!t || q.length < TOOL[t][1]) return; tool = null; tmp = []; change(() => { if (t === "edge") S.edge = q; else if (t === "road") S.road = q; else S[t].push(q); stale = S.items.length > 0; }); hint(); fit(); }
  // the real size changes everything that was drawn before; the facilities keep their own size, so they are arranged again
  function setScale(m) {
    const l = tmp.length > 1 ? G.dist(tmp[0], tmp[1]) : 0; if (!(m > 0) || !l) return; const f = m / l; if (!(B.w * f < 20000 && B.w * f > .5)) return say(`<h2>This size cannot be right</h2><p>Measure the line again and type its length in metres.</p><button type="button" class="btn" data-ma="close">Close</button>`);
    const sc = (p) => p.map((c) => r2(c * f)); tool = null; tmp = []; undo = []; redo = []; B = { ...B, w: r2(B.w * f), h: r2(B.h * f) };
    S.edge = S.edge.map(sc); S.blds = S.blds.map((b) => b.map(sc)); S.keeps = S.keeps.map((b) => b.map(sc)); S.road = S.road.map(sc); S.gates = S.gates.map(sc); S.items = []; S.scaled = true; hint(); touch(); paint(); fit();
  }

  // ----- finger and mouse -----
  const P = new Map(); let act = null; const cv = $("cv");
  cv.addEventListener("pointerdown", (e) => {
    if (!B) return; P.set(e.pointerId, [e.clientX, e.clientY]); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* pointer already gone */ }
    if (P.size === 2) { if (act && (act.it || act.h) && act.moved) { S = JSON.parse(undo.pop()); draw(); } const [a, b] = [...P.values()]; act = { pinch: Math.max(1, G.dist(a, b)) }; return; }
    if (P.size > 2) return;
    const h = e.target.closest(".h"), it = !tool && step === 3 && e.target.closest(".it"); act = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y, p: world(e), h: h && h.dataset.h, it: it && it.dataset.id };
    if (act.it) { const q = S.items.find((i) => i.id === act.it); if (q) act.o = [q.x, q.y]; else act.it = null; }
  });
  cv.addEventListener("pointermove", (e) => {
    if (!P.has(e.pointerId) || !act) return; P.set(e.pointerId, [e.clientX, e.clientY]);
    if (act.pinch) { if (P.size < 2) return; const [a, b] = [...P.values()], d = Math.max(1, G.dist(a, b)), r = cv.getBoundingClientRect(); zoom(d / act.pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); act.pinch = d; return; }
    if (!act.moved && Math.hypot(e.clientX - act.x, e.clientY - act.y) < 6) return;
    if (!act.moved) { act.moved = true; if (act.it || act.h) push(); } const p = world(e);
    if (act.it) { const q = S.items.find((i) => i.id === act.it); sel = act.it; q.x = Math.round((act.o[0] + p[0] - act.p[0]) * 10) / 10; q.y = Math.round((act.o[1] + p[1] - act.p[1]) * 10) / 10; q.pin = 1; }
    else if (act.h) { const [k, j, i] = act.h.split(":"), q = k === "gates" && S.edge.length > 2 ? G.nearPoly(p, S.edge).p : p; (k === "blds" || k === "keeps" ? S[k][j] : S[k])[i] = q.map(r2); }
    else { v.x = act.vx + e.clientX - act.x; v.y = act.vy + e.clientY - act.y; }
    drop = false; draw();
  });
  const up = (e) => { P.delete(e.pointerId); if (!act) return; const a = act; if (a.pinch) { if (!P.size) { act = null; paint(); } return; } act = null; if (a.moved && (a.h || a.it)) { if (a.h) stale = S.items.length > 0; touch(); return paint(); } if (e.type === "pointercancel" || a.moved) return; if (tool) return tap(a.p); if (step === 3) { sel = a.it || null; paint(); if (sel) $("panel").scrollTop = 0; } };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("wheel", (e) => { if (!B) return; e.preventDefault(); const r = cv.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  root.addEventListener("keydown", (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { if (e.key === "Enter" && e.target.id === "mob-mlen") { e.preventDefault(); setScale(+e.target.value); } return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); return e.shiftKey ? DO.redo() : DO.undo(); }
    if (e.key === "Escape" && (tool || sel)) { e.stopPropagation(); e.preventDefault(); return tool ? DO.tx() : DO.off(); }
    if (step !== 3 || !sel || (e.target.closest && e.target.closest("button"))) return; const d = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key], m = e.shiftKey ? 10 : 1;
    if (d) { e.preventDefault(); change(() => { const q = S.items.find((i) => i.id === sel); q.x = r2(q.x + d[0] * m); q.y = r2(q.y + d[1] * m); q.pin = 1; }); } else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); DO.del(); } else if (e.key.toLowerCase() === "r") DO.turn();
  });

  // ----- opening a layout: PDF or picture → one picture, at most 2600 dots wide -----
  const CLOSE = `<button type="button" class="btn" data-ma="close">Close</button>`;
  function useImage(cvs, h1, name, paper) {
    const f = Math.min(1, 2600 / Math.max(cvs.width, cvs.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(cvs.width * f)); c.height = Math.max(1, Math.round(cvs.height * f)); const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(cvs, 0, 0, c.width, c.height);
    B = { src: c.toDataURL("image/jpeg", .85), w: 60, h: r2(60 * h1), name: String(name || "").slice(0, 80), paper: paper || 0 };
    const keep = S; S = norm({ workers: keep.workers, want: keep.want }, keep.info); S.info = keep.info; undo = []; redo = []; sel = null; tool = null; tmp = []; stale = false; step = 0; dirty = true; state(""); hint(); paint(); fit();
  }
  async function openFile(f) {
    const my = ++openNo, gone = () => dead || my !== openNo;
    try {
      if (f.size > 80e6) return say(`<h2>This file is too big</h2><p>Save only the page with the site layout as PDF, and open that.</p>${CLOSE}`);
      if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name || "")) {
        say(`<p>Opening the file…</p>`); const lib = await o.pdfjs(), d = await lib.getDocument({ data: await f.arrayBuffer(), isEvalSupported: false }).promise; if (gone()) return;
        const shot = async (n, px) => { const p = await d.getPage(n), v0 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: px / Math.max(v0.width, v0.height) }), c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: x, viewport: vp }).promise; return [c, v0]; };
        const use = async (n) => { try { openNo = my; say(`<p>Opening the page…</p>`); const [c, v0] = await shot(n, 2600); if (gone()) return; shut(); useImage(c, v0.height / v0.width, f.name, v0.width / 72 * 25.4); } catch (e) { cannot(); } };
        if (d.numPages === 1) return await use(1);
        say(`<h2>Choose the page with the site layout</h2><div class="mob-pg notr" id="mob-pg"></div>${CLOSE}`);
        for (let n = 1; n <= Math.min(d.numPages, 40); n++) { const [c] = await shot(n, 260); if (gone() || !$("pg")) return; const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.append(c, String(n)); b.onclick = () => use(n); $("pg").append(b); }
      } else if (/^image\//.test(f.type)) {
        const im = new Image(), url = URL.createObjectURL(f); try { im.src = url; await im.decode(); if (gone()) return; const s = Math.min(1, 2600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"); c.width = im.naturalWidth * s; c.height = im.naturalHeight * s; c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); shut(); useImage(c, c.height / c.width, f.name); } finally { URL.revokeObjectURL(url); }
      } else say(`<h2>This file cannot be opened</h2><p>Use a PDF or a picture (JPG, PNG). For an AutoCAD drawing, save it as PDF first.</p>${CLOSE}`);
    } catch (e) { if (!gone()) cannot(e); }
  }
  const cannot = (e) => say(`<h2>This file cannot be opened</h2><p>${e && e.gid ? esc(e.message) : "It may be locked or damaged. Try saving it again as PDF, or take a screenshot of the layout and open that."}</p>${CLOSE}`);
  const say = (h) => { if (dead) return; $("dlg").innerHTML = h; if (!$("dlg").open) $("dlg").showModal(); }, shut = () => { if ($("dlg") && $("dlg").open) $("dlg").close(); };
  $("dlg").addEventListener("close", () => { openNo++; }); $("dlg").addEventListener("keydown", (e) => { if (e.key === "Escape") e.stopPropagation(); });
  // a second layout on top of a drawn plan clears the marks: ask first
  const newLayout = (go) => { if (!S.edge.length && !S.items.length) return go(); say(`<h2>Open another layout?</h2><p>The marks and the facilities on the plan are cleared, because the new drawing is different.</p><div class="mob-row"><button type="button" class="btn" data-ma="close">Keep this plan</button><button type="button" class="btn danger" id="mob-yes">Open another layout</button></div>`); $("yes").onclick = () => { shut(); go(); }; };
  $("stage").addEventListener("dragover", (e) => e.preventDefault()); $("stage").addEventListener("drop", (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) newLayout(() => openFile(f)); });

  // ----- the left side (phone: below the drawing) -----
  const next = (t, n, why = "") => `<div class="mob-row mob-next"><button type="button" class="btn primary" data-mgo="${n}" ${why ? "disabled" : ""}>${t}</button></div>${why ? `<p class="muted">${why}</p>` : ""}`;
  const field = (id, l, val, extra = "") => `<label class="mob-f"><span>${l}</span><input id="mob-${id}" value="${esc(val)}" ${extra}></label>`, numF = 'type="number" step="0.1" min="0.3" inputmode="decimal"';
  const M2 = (x) => Math.round(x).toLocaleString("en-US") + " m²", kind = (i) => (i.name ? `<span class="notr">${esc(i.name)}</span>` : `<span>${FAC[i.k].n}</span>`);
  const PANEL = [
    () => `<h2>Open the site layout</h2><p>Use the drawing you already have: a PDF, or a photo or screenshot of it.</p>
<label class="btn primary mob-file"><span>Open a layout (PDF or picture)</span><input type="file" id="mob-fi" accept="application/pdf,image/*"></label>
${o.docs && o.docs.length ? `<label class="mob-f"><span>Or use a drawing from this project's documents</span><select id="mob-doc"><option value="">Choose</option>${o.docs.map((d) => `<option value="${esc(d.id)}">${esc(d.label)}</option>`).join("")}</select></label>` : ""}
${B ? `<h3>Real size</h3>${S.scaled ? `<div class="mob-good"><span>Real size is set.</span> <span class="notr">${B.w.toFixed(1)} × ${B.h.toFixed(1)} m</span></div>` : `<p>GID must know how big the drawing is, so that a 6 m office is drawn as 6 m.</p>`}
<div class="mob-row"><button type="button" data-ma="meas" class="btn ${S.scaled ? "" : "primary"}">Measure a length you know</button></div>${S.items.length ? `<p class="muted">If you set the size again, the facilities are arranged again.</p>` : ""}
${B.paper ? `<div class="mob-row mob-end"><label class="mob-f"><span>Or type the scale of the PDF, 1:</span><input id="mob-ps" type="number" inputmode="numeric" min="1" placeholder="100"></label><button type="button" class="btn" data-ma="pscale">Use</button></div>` : ""}
${next("Next: mark the site", 1, S.scaled ? "" : "Set the real size first.")}` : ""}`,
    () => { const m = (k, n, d, has) => `<div class="mob-mk"><div><b>${n}</b><small>${d}</small></div><button type="button" class="btn small" data-mt="${k}">${has && (k === "edge" || k === "road") ? "Draw again" : has ? "Add" : "Draw"}</button>${has ? `<button type="button" class="btn small danger" data-mx="${k}">Remove</button>` : "<span></span>"}</div>`, a = figures(S), sp = (x) => `<span class="notr">${x}</span>`;
      return `<h2>Mark the site on the drawing</h2><p>Tap the corners on the drawing. Afterwards you can drag any corner to correct it.</p>
${m("edge", "Site edge (fence)", S.edge.length ? sp(M2(a.a)) + " · <span>Fence to build</span> " + sp(Math.round(a.fence) + " m") : "Needed", S.edge.length)}${m("blds", "New building", S.blds.length ? sp(M2(a.b)) : "The part GID builds", S.blds.length)}${m("gates", "Gate", S.gates.length ? sp(S.gates.length) : "Where trucks come in", S.gates.length)}${m("road", "Truck road", S.road.length > 1 ? `4 m wide` : "GID draws one if you skip it", S.road.length)}${m("keeps", "Keep clear", S.keeps.length ? sp(S.keeps.length + " · " + M2(a.k)) : "Buildings that stay, customer way, trees", S.keeps.length)}
${next("Next: choose facilities", 2, S.edge.length > 2 ? "" : "Draw the site edge first.")}`; },
    () => { let g = ""; return `<h2>What does the site need?</h2><p>Type the number of workers and GID fills in a first list. Change any number or size. The PM checks these sizes.</p><label class="mob-f"><span>Workers on site at the busiest time</span><input id="mob-wk" type="number" inputmode="numeric" min="1" max="2000" value="${S.workers}"></label>
${Object.keys(FAC).sort((a, b) => Object.keys(GROUPS).indexOf(FAC[a].g) - Object.keys(GROUPS).indexOf(FAC[b].g)).map((k) => { const f = FAC[k], w = S.want[k], hd = f.g !== g ? `<h3>${GROUPS[f.g][0]}</h3>` : ""; g = f.g; return `${hd}<div class="mob-fc ${w.n ? "" : "o"}"><b>${f.n}</b><div class="s"><button type="button" class="btn" data-mq="${k}:-1" aria-label="Fewer">−</button><span class="notr">${w.n}</span><button type="button" class="btn" data-mq="${k}:1" aria-label="More">+</button></div>${w.n ? `<div class="z"><input data-mw="${k}:w" id="mob-w-${k}" ${numF} value="${w.w}" aria-label="Length (m)"><span class="notr">×</span><input data-mw="${k}:h" id="mob-h-${k}" ${numF} value="${w.h}" aria-label="Width (m)"><span class="notr">m</span></div>` : ""}</div>`; }).join("")}
<div class="mob-row mob-next"><button type="button" class="btn primary" data-ma="goarr">Arrange them for me</button></div>`; },
    () => {
      const c = check(S), q = S.items.find((i) => i.id === sel), no = numbers(S), f = figures(S), sp = (x) => `<span class="notr">${x}</span>`;
      const s = q ? `<div class="mob-sel"><h2>${kind(q)}</h2><label class="mob-f"><span>Name on the plan (optional)</span><input id="mob-in" value="${esc(q.name || "")}" maxlength="40" placeholder="${FAC[q.k].n}"></label><div class="mob-g2">${field("iw", "Length (m)", q.w, numF)}${field("ih", "Width (m)", q.h, numF)}</div>${FAC[q.k].reach ? field("ir", "Arm reach (m)", q.reach || FAC[q.k].reach, 'type="number" min="5" max="120" inputmode="decimal"') : ""}<div class="mob-row"><button type="button" class="btn small" data-ma="turn">Turn 90°</button><button type="button" class="btn small notr" data-ma="tl" aria-label="Turn a little left">↺ 5°</button><button type="button" class="btn small notr" data-ma="tr" aria-label="Turn a little right">↻ 5°</button><button type="button" class="btn small" data-ma="line">Line up with the fence</button></div><label class="mob-chk"><input type="checkbox" id="mob-pin" ${q.pin ? "checked" : ""}><span>Keep it here when arranging again</span></label><div class="mob-row"><button type="button" class="btn small" data-ma="dup">Copy</button><button type="button" class="btn small danger" data-ma="del">Remove</button><button type="button" class="btn small primary" data-ma="off">Done</button></div></div>` : "";
      return `${s}<h2>Arrange the site</h2>${q ? "" : `<p>Drag anything on the drawing. Tap it to turn it or change its size.</p>`}${stale ? `<div class="mob-ck"><button type="button" class="warn" data-ma="again">The site marks or the list changed. Tap here to arrange again.</button></div>` : ""}
<h3>Let GID arrange it</h3>${WAYS.map((w, i) => `<button type="button" class="mob-way ${S.way === i && S.items.length ? "on" : ""}" data-mway="${i}"><b>${w[0]}</b><small>${w[1]}</small></button>`).join("")}<p class="muted">Items you moved by hand stay where you put them.</p>${S.items.some((i) => i.pin) ? `<div class="mob-row"><button type="button" class="btn small" data-ma="unpin">Arrange everything again, also the moved ones</button></div>` : ""}
<h3>Check</h3>${S.items.length ? c.length ? `<div class="mob-ck">${c.slice(0, 14).map((x) => `<button type="button" class="${x.l}" ${x.ids[0] ? `data-ms="${esc(x.ids[0])}"` : "disabled"}>${esc(x.t)}</button>`).join("")}</div>` : `<div class="mob-good">No problem found. Everything fits and the truck road is free.</div>` : `<p>Nothing is on the plan yet. Choose one of the three ways above.</p>`}
<dl class="mob-fig"><dt>Site area</dt><dd class="notr">${M2(f.a)}</dd><dt>Facilities and truck road</dt><dd class="notr">${M2(f.f + f.r)}</dd><dt>Free ground</dt><dd class="notr">${M2(f.free)}</dd></dl>
<h3>On the plan</h3>${S.items.slice().sort((a, b) => no[a.k] - no[b.k]).map((i) => `<button type="button" class="mob-li" data-ms="${esc(i.id)}"><i class="notr" style="background:${GROUPS[FAC[i.k].g][1]}">${no[i.k]}</i>${kind(i)}<small>${sp(i.w + " × " + i.h + " m")}${i.pin ? " <span>fixed</span>" : ""}</small></button>`).join("")}
<label class="mob-f"><span>Add one more</span><select id="mob-add"><option value="">Choose</option>${Object.keys(FAC).map((k) => `<option value="${k}">${FAC[k].n}</option>`).join("")}</select></label>
<h3>Show</h3><label class="mob-f"><span>Original drawing</span><input id="mob-op" type="range" min="0" max="1" step="0.05" value="${op}"></label><label class="mob-chk"><input type="checkbox" id="mob-nm" ${names ? "checked" : ""}><span>Names on the drawing</span></label>
${next("Next: A3 plan", 4, S.items.length ? "" : "Arrange the facilities first.")}`; },
    () => { const bad = check(S).filter((c) => c.l === "bad").length; return `<h2>Check the A3 plan</h2><p>This is the real paper. Read it before you send it.</p><p><span>Drawing scale on A3:</span> <b class="notr">1:${paperSc}</b></p>${bad ? `<div class="mob-ck"><button type="button" class="bad" data-mgo="3">There are still problems on the plan. Tap to see them.</button></div>` : ""}
<div class="mob-row"><button type="button" class="btn small ${lang === "en" ? "primary" : ""} notr" data-ml="en">English</button><button type="button" class="btn small ${lang === "km" ? "primary" : ""} notr" data-ml="km">ខ្មែរ</button><button type="button" class="btn small" data-ma="big">Bigger</button></div>
${field("place", "Place", S.info.place, 'maxlength="60"')}<label class="mob-f"><span>Turn the north arrow</span><input id="mob-nor" type="range" min="-180" max="180" step="5" value="${S.info.north}"></label>
<div class="mob-row"><button type="button" class="btn" data-ma="pdf">Print or save the A3 paper</button></div>
<div class="mob-row mob-next">${(o.actions || []).map((a, i) => `<button type="button" class="btn ${a.cls || ""}" data-mrun="${i}">${esc(a.label)}</button>`).join("")}</div>`; }
  ];
  const paper = () => { const s = sheet(S, B, { lang, logo: logoSrc }); paperSc = s.scale; $("paper").innerHTML = s.svg; };
  let pStep = -1;
  function paint() {
    if (dead) return; if (sel && !S.items.some((i) => i.id === sel)) sel = null;
    $("steps").innerHTML = STEPS.map((s, i) => `<button type="button" data-mgo="${i}" class="${i === step ? "on" : ""}" ${i === step ? 'aria-current="step"' : ""}><i class="notr">${i + 1}</i><span>${s}</span></button>`).join("");
    $("undo").disabled = !undo.length; $("redo").disabled = !redo.length; root.querySelector(".mob-ur").hidden = !B || step === 4; root.querySelector(".mob-zoom").hidden = !B || step === 4; $("paper").hidden = step !== 4; if (step === 4) paper();
    const p = $("panel"), y = pStep === step ? p.scrollTop : 0, f = document.activeElement && p.contains(document.activeElement) && document.activeElement.id; p.innerHTML = PANEL[step](); p.scrollTop = y; pStep = step; if (f) { const n = p.querySelector("#" + CSS.escape(f)); if (n) n.focus({ preventScroll: true }); }
    draw();
  }
  function go(n) { if (n > 0 && !ready()) n = 0; else if (n > 1 && S.edge.length < 3) n = 1; if (n === 4 && !S.items.length) n = 3; const was = step; step = n; sel = null; tool = null; tmp = []; hint(); drop = false; paint(); if (n < 4) fit(); const on = $("steps").querySelector(".on"); if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest", inline: "center" }); if (was !== n && dirty) flush().catch(() => {}); }
  function run(way, all) { push(); if (all) S.items.forEach((i) => delete i.pin); const left = {}; S.items.forEach((i) => { if (i.pin) left[i.k] = (left[i.k] || 0) + 1; }); for (const k in left) S.want[k].n = Math.max(S.want[k].n, left[k]); if (S.road.length < 2) S.road = makeRoad(S); S.way = way; S.items = arrange(S, way).items; stale = false; sel = null; step = 3; drop = true; touch(); paint(); fit(); setTimeout(() => { drop = false; }, 2200); }
  const one = (fn) => sel && change(() => { const q = S.items.find((i) => i.id === sel); fn(q); q.pin = 1; }), count = (k) => { S.want[k].n = S.items.filter((i) => i.k === k).length; };
  const DO = {
    undo: () => { if (undo.length && !tool) { redo.push(JSON.stringify(S)); S = JSON.parse(undo.pop()); drop = false; touch(); paint(); } }, redo: () => { if (redo.length && !tool) { undo.push(JSON.stringify(S)); S = JSON.parse(redo.pop()); drop = false; touch(); paint(); } },
    zi: () => zoom(1.35), zo: () => zoom(1 / 1.35), zf: fit, meas: () => start("meas"), mok: () => { const m = +$("mlen").value; if (m > 0) setScale(m); else $("mlen").focus(); }, tok: () => (tool === "meas" ? 0 : done()), tb: () => { tmp.pop(); hint(); draw(); }, tx: () => { tool = null; tmp = []; hint(); paint(); fit(); },
    pscale: () => { const n = +$("ps").value; if (!(n > 0)) return $("ps").focus(); tmp = [[0, 0], [B.w, 0]]; setScale(B.paper / 1000 * n); }, goarr: () => run(S.way), again: () => run(S.way), unpin: () => run(S.way, true),
    turn: () => one((q) => { q.a = (q.a + 90) % 360; }), tl: () => one((q) => { q.a = (q.a + 355) % 360; }), tr: () => one((q) => { q.a = (q.a + 5) % 360; }), line: () => one((q) => { const e = G.nearPoly([q.x, q.y], S.edge); q.a = r2((Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) * 180 / Math.PI + 360) % 180); }),
    dup: () => sel && change(() => { const q = clone(S.items.find((i) => i.id === sel)); q.id = newId(q.k); q.x = r2(q.x + 2); q.y = r2(q.y + 2); q.pin = 1; S.items.push(q); count(q.k); sel = q.id; }), del: () => sel && change(() => { const k = S.items.find((i) => i.id === sel).k; S.items = S.items.filter((i) => i.id !== sel); count(k); sel = null; }), off: () => { sel = null; paint(); }, close: shut,
    big: () => $("paper").classList.toggle("big"), pdf: (b) => hold(b, () => o.pdf(S, B, lang))
  };
  async function hold(b, fn) { if (busy) return; busy = true; if (b) b.disabled = true; try { await fn(); } catch (e) { if (o.fail) o.fail(e); } finally { busy = false; if (b && b.isConnected) b.disabled = false; } }
  const click = (e) => {
    const b = e.target.closest("button"); if (!b || b.closest("#mob-pg")) { if (e.target.closest("#mob-paper")) DO.big(); return; } const d = b.dataset;
    if (d.ma) return DO[d.ma](b); if (d.mgo) return go(+d.mgo); if (d.mt) return start(d.mt); if (d.mway) return run(+d.mway); if (d.ml) { lang = d.ml; if (o.onLang) o.onLang(lang); return paint(); }
    if (d.mrun) { const a = o.actions[+d.mrun]; return hold(b, async () => { dirty = true; await flush(); await a.run(planOf(S), lang); }); }
    if (d.mx) return change(() => { d.mx === "edge" || d.mx === "road" ? S[d.mx] = [] : S[d.mx].pop(); stale = S.items.length > 0; });
    if (d.mq) { const [k, n] = d.mq.split(":"); return change(() => { S.want[k].n = Math.max(0, Math.min(20, S.want[k].n + +n)); stale = S.items.length > 0; }); }
    if (d.ms) { sel = d.ms; paint(); $("panel").scrollTop = 0; }
  };
  root.addEventListener("click", click);
  root.addEventListener("change", (e) => {
    const t = e.target, n = parseFloat(t.value), id = t.id.replace(/^mob-/, "");
    if (id === "fi") { const f = t.files[0]; t.value = ""; if (f) newLayout(() => openFile(f)); return; }
    if (id === "doc" && t.value) { const v0 = t.value; t.value = ""; return newLayout(async () => { say(`<p>Opening the file…</p>`); const my = ++openNo; try { const f = await o.openDoc(v0); if (my === openNo) await openFile(f); } catch (x) { cannot(x); } }); }
    if (id === "wk") return n > 0 ? change(() => { S.workers = Math.min(2000, Math.round(n)); S.want = suggest(S.workers); stale = S.items.length > 0; }) : paint();
    if (t.dataset.mw) { const [k, a] = t.dataset.mw.split(":"); return n > 0 ? change(() => { S.want[k][a] = Math.min(100, Math.max(.3, n)); stale = S.items.length > 0; }) : paint(); }
    if (id === "add" && t.value) { const k = t.value; return change(() => { const [w, h] = size(), it = { id: newId(k), k, x: r2((w / 2 - v.x) / v.s), y: r2((h / 2 - v.y) / v.s), a: 0, w: S.want[k].w, h: S.want[k].h, pin: 1 }; S.items.push(it); count(k); sel = it.id; }); }
    if (id === "pin") return change(() => { const q = S.items.find((i) => i.id === sel); t.checked ? q.pin = 1 : delete q.pin; }); if (id === "nm") { names = t.checked; return draw(); }
    if (id === "in") return one((q) => { const s = t.value.trim(); if (s) q.name = s; else delete q.name; }); if (id === "iw" || id === "ih") return n > 0 ? one((q) => { q[id === "iw" ? "w" : "h"] = Math.min(100, Math.max(.3, n)); }) : paint(); if (id === "ir") return n > 0 ? one((q) => { q.reach = Math.min(120, Math.max(5, n)); }) : paint();
  });
  root.addEventListener("input", (e) => { const t = e.target; if (t.id === "mob-op") { op = +t.value; draw(); } if (t.id === "mob-nor") { S.info.north = +t.value; paper(); touch(); } if (t.id === "mob-place") { S.info.place = t.value; paper(); touch(); } });
  let ro = null; if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(() => { if (step < 4) fit(); }); ro.observe($("stage")); }
  logo().then((u) => { logoSrc = u; if (!dead && step === 4) paper(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!dead) draw(); });
  go(o.step == null ? (S.items.length ? 3 : 0) : o.step);
  return { flush, get dirty() { return dirty || !!saving; }, get S() { return S; }, get B() { return B; }, get failed() { return failed; }, go, lock: (t) => { say(t); }, stop() { dead = true; clearTimeout(timer); if (ro) ro.disconnect(); }, data: () => ({ plan: planOf(S), base: B && { ...B }, info: { place: S.info.place, north: S.info.north } }) };
}

window.GID_MOB = { G, GROUPS, FAC, ORDER, WAYS, RES, suggest, arrange, makeRoad, check, figures, numbers, norm, planOf, drawPlan, sheet, pageJpeg, view, editor, dataUrl, logo };
})();
