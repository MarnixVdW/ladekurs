// Rechenkern: Straßennetz, Ladekurve, Preise und Ladeplanung. Läuft im Browser und in Node (für Tests).
(function (G) {
  const RAD = Math.PI / 180;
  const dist = (a, b) => 6371 * Math.hypot((b[1] - a[1]) * RAD * Math.cos((a[0] + b[0]) / 2 * RAD), (b[0] - a[0]) * RAD);

  /* ---------- Straßennetz (nur Demo; mit Server übernimmt OSRM) ---------- */
  const SPEED = [22, 100, 72, 54];      // km/h: Fähre, Autobahn, Fernstraße, Straße
  const STRETCH = 1.04;                // vereinfachte Linien sind etwas zu kurz
  function buildGraph(rows) {
    const ids = new Map(), adj = [], edges = [], grid = new Map();
    const node = k => { if (!ids.has(k)) { ids.set(k, adj.length); adj.push([]); } return ids.get(k); };
    rows.forEach((r, i) => {
      let x = r[2], y = r[3]; const p = [[y / 1000, x / 1000]];
      for (let j = 4; j < r.length; j += 2) { x += r[j]; y += r[j + 1]; p.push([y / 1000, x / 1000]); }
      const e = { p, km: r[1] * STRETCH, h: r[1] * STRETCH / SPEED[r[0]], c: r[0], a: node(r[2] + ',' + r[3]), b: node(x + ',' + y) };
      edges.push(e); adj[e.a].push(i); adj[e.b].push(i);
      if (e.c) p.forEach((q, j) => { const k = Math.floor(q[0] * 4) + ',' + Math.floor(q[1] * 4); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([i, j]); });
    });
    return { adj, edges, grid };
  }
  function snap(g, pt) {
    const best = new Map(), y = Math.floor(pt[0] * 4), x = Math.floor(pt[1] * 4);
    for (let r = 1; r < 7 && best.size < 4; r++)
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++)
        for (const [e, v] of g.grid.get((y + i) + ',' + (x + j)) || []) {
          const d = dist(pt, g.edges[e].p[v]);
          if (!best.has(e) || best.get(e).d > d) best.set(e, { e, v, d });
        }
    return [...best.values()].sort((a, b) => a.d - b.d).slice(0, 8);
  }
  const part = (e, i, j) => { let s = 0, t = 0; for (let k = 1; k < e.p.length; k++) { const d = dist(e.p[k - 1], e.p[k]); t += d; if (k > i && k <= j) s += d; } return t ? s / t : 0; };
  function route(g, from, to) {
    const A = snap(g, from), B = snap(g, to), n = g.adj.length;
    if (!A.length || !B.length) return null;
    const cost = new Float64Array(n).fill(1e9), prev = new Int32Array(n).fill(-1), heap = [];
    const push = (c, v) => { let i = heap.length; heap.push([c, v]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= c) break; heap[i] = heap[p]; i = p; } heap[i] = [c, v]; };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[i] = heap[c]; i = c; } heap[i] = l; } return top; };
    const entry = new Map(), exit = new Map();
    const acc = s => s.d * 1.35 / 40;
    for (const s of A) { const e = g.edges[s.e], L = e.p.length - 1;
      for (const [nd, f, i, j] of [[e.a, part(e, 0, s.v), s.v, 0], [e.b, part(e, s.v, L), s.v, L]]) { const c = acc(s) + f * e.h; if (c < cost[nd]) { cost[nd] = c; entry.set(nd, { s, i, j, f }); push(c, nd); } } }
    for (const s of B) { const e = g.edges[s.e], L = e.p.length - 1;
      for (const [nd, f, i, j] of [[e.a, part(e, 0, s.v), 0, s.v], [e.b, part(e, s.v, L), L, s.v]]) { const c = acc(s) + f * e.h; if (!exit.has(nd) || c < exit.get(nd).c) exit.set(nd, { c, s, i, j, f }); } }
    let best = 1e9, end = -1;
    while (heap.length) {
      const [c, v] = pop(); if (c > cost[v]) continue; if (c >= best) break;
      if (exit.has(v) && c + exit.get(v).c < best) { best = c + exit.get(v).c; end = v; }
      for (const i of g.adj[v]) { const e = g.edges[i], w = e.a === v ? e.b : e.a, d = c + e.h; if (d < cost[w]) { cost[w] = d; prev[w] = i; push(d, w); } }
    }
    if (end < 0) return null;
    const seq = []; let v = end;
    while (prev[v] >= 0) { const e = g.edges[prev[v]]; seq.unshift([e, e.b === v]); v = e.b === v ? e.a : e.b; }
    const out = { p: [from], km: [0], h: [0], e: [0] };
    const add = (q, km, h, en) => { const l = out.p.length - 1; out.p.push(q); out.km.push(out.km[l] + km); out.h.push(out.h[l] + h); out.e.push(out.e[l] + en); };
    const run = (pts, km, h, c) => { let t = 0; for (let k = 1; k < pts.length; k++) t += dist(pts[k - 1], pts[k]); for (let k = 1; k < pts.length; k++) { const f = t ? dist(pts[k - 1], pts[k]) / t : 0; add(pts[k], f * km, f * h, c ? f * km : 0); } };
    const cut = (e, i, j) => i <= j ? e.p.slice(i, j + 1) : e.p.slice(j, i + 1).reverse();
    const en = entry.get(v), ex = exit.get(end), e1 = g.edges[en.s.e], e2 = g.edges[ex.s.e];
    add(e1.p[en.s.v], en.s.d * 1.35, acc(en.s), en.s.d * 1.35);
    run(cut(e1, en.i, en.j), e1.km * en.f, e1.h * en.f, e1.c);
    for (const [e, fw] of seq) run(fw ? e.p : e.p.slice().reverse(), e.km, e.h, e.c);
    run(cut(e2, ex.i, ex.j), e2.km * ex.f, e2.h * ex.f, e2.c);
    add(to, ex.s.d * 1.35, acc(ex.s), ex.s.d * 1.35);
    return out;                         // p Punkte, km/h kumuliert, e = km mit Verbrauch (ohne Fähre)
  }

  /* ---------- Supercharger entlang der Route ---------- */
  function along(rt, sites, maxKm) {
    const box = [90, 180, -90, -180], pad = maxKm / 60, cells = new Map();
    rt.p.forEach((q, i) => { box[0] = Math.min(box[0], q[0]); box[1] = Math.min(box[1], q[1]); box[2] = Math.max(box[2], q[0]); box[3] = Math.max(box[3], q[1]);
      const a = rt.p[i - 1] || q, n = Math.ceil(dist(a, q) / 15) || 1;
      for (let s = 1; s <= n; s++) { const k = Math.floor((a[0] + (q[0] - a[0]) * s / n) * 4) + ',' + Math.floor((a[1] + (q[1] - a[1]) * s / n) * 4); (cells.get(k) || cells.set(k, new Set()).get(k)).add(i); } });
    const res = [];
    for (const s of sites) {
      if (s.a < box[0] - pad || s.a > box[2] + pad || s.o < box[1] - pad * 2 || s.o > box[3] + pad * 2) continue;
      const pt = [s.a, s.o], cy = Math.floor(s.a * 4), cx = Math.floor(s.o * 4), cs = Math.cos(s.a * RAD); let b = null;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const k of cells.get((cy + i) + ',' + (cx + j)) || []) {
        if (!k) continue; const a = rt.p[k - 1], q = rt.p[k];
        const ux = (q[1] - a[1]) * cs, uy = q[0] - a[0], vx = (pt[1] - a[1]) * cs, vy = pt[0] - a[0], L = ux * ux + uy * uy;
        const f = L ? Math.max(0, Math.min(1, (ux * vx + uy * vy) / L)) : 0, d = Math.hypot(vx - f * ux, vy - f * uy) * 111.2;
        if (!b || d < b.d) b = { d, k, f };
      }
      if (!b || b.d > maxKm) continue;
      const at = a => a[b.k - 1] + (a[b.k] - a[b.k - 1]) * b.f;
      res.push({ s, off: b.d * 1.3, km: at(rt.km), h: at(rt.h), e: at(rt.e) });
    }
    return res.sort((a, b) => a.km - b.km);
  }

  /* ---------- Laden: typische 400-V-Kurve, begrenzt durch Auto und Säule ---------- */
  const CURVE = [[0, .9], [.05, 1], [.2, .97], [.3, .74], [.4, .58], [.5, .46], [.6, .37], [.7, .28], [.8, .2], [.9, .11], [1, .04]];
  const share = s => { for (let i = 1; i < CURVE.length; i++) if (s <= CURVE[i][0]) { const [a, x] = CURVE[i - 1], [b, y] = CURVE[i]; return x + (y - x) * (s - a) / (b - a); } return .04; };
  const power = (soc, car, kw) => Math.min(share(soc / 100) * car.kw, kw * .97);
  const LOSS = 1.05;                    // abgerechnet wird, was aus der Säule kommt
  const TZ = { GB: -1, IE: -1, PT: -1, FI: 1, EE: 1, LT: 1, RO: 1, GR: 1, TR: 2 };
  function rateAt(s, tar, hour) {       // hour = Ortszeit 0–24
    const t = s[tar]; let r = t[0]; for (const x of t) if (x[0] <= hour) r = x; return r;
  }
  const localHour = (s, base, h, tz0) => ((base + h + (TZ[s.c] || 0) - tz0) % 24 + 24) % 24;
  const isVar = s => s.v ?? s.m.length > 1;

  function plan(rt, cand, car, o) {
    // o: start, reserve, arrive, max (alles %), tar 'm'|'x', base (Stunde), tz0, fx, vot (€/h), money (Gewicht), wait(site,h)
    const per = car.use * (o.temp || 1) / 100 / car.kwh * 100;     // Prozentpunkte je km
    const N = cand.length, last = rt.km.length - 1;
    const P = [{ off: 0, km: 0, h: 0, e: 0 }, ...cand, { off: 0, km: rt.km[last], h: rt.h[last], e: rt.e[last] }];
    const L = P.map(() => new Map()); L[0].set(o.start, { soc: o.start, c: 0, t: 0, m: 0 });
    // Ladezeit-Tabelle je Säulenleistung
    const tab = {}; const T = kw => tab[kw] || (tab[kw] = (() => { const a = [0], b = [[0, 0, 0]]; for (let i = 0; i < 100; i++) { const p = power(i + .5, car, kw), d = car.kwh / 100 / p; a.push(a[i] + d); const z = p <= 60 ? 0 : p <= 100 ? 1 : 2, n = b[i].slice(); n[z] += d * 60; b.push(n); } return { a, b }; })());
    const at = (a, s) => { const i = Math.min(99, Math.floor(s)); return a[i] + (a[i + 1] - a[i]) * (s - i); };
    let best = null, reach = 0;
    for (let i = 0; i <= N; i++) {
      const X = P[i], labs = [...L[i].values()].sort((a, b) => b.soc - a.soc); let lo = Infinity;
      for (const l of labs) {
        if (l.c >= lo) continue; lo = l.c;
        const opts = [];
        if (!i) opts.push({ d: l.soc, t: 0, m: 0 });
        else {
          const s = X.s, hr = localHour(s, o.base, l.t, o.tz0), r = rateAt(s, o.tar, hr), tb = T(s.k), fx = o.fx[s.cur] || 1, w = o.wait ? o.wait(s, l.t) : 0;
          if (w < 9) for (let d = Math.ceil((l.soc + 5) / 5) * 5; d <= o.max; d += 5) {
            const h = at(tb.a, d) - at(tb.a, l.soc), kwh = (d - l.soc) / 100 * car.kwh * LOSS;
            let m = 0; if (s.u === 'min') { for (let z = 0; z < 3; z++) m += (at(tb.b.map(q => q[z]), d) - at(tb.b.map(q => q[z]), l.soc)) * (r[1 + z] || r[1]); } else m = kwh * r[1];
            opts.push({ d, t: h + w + 5 / 60, w, ch: h, kwh, m: m / fx, orig: m, rate: r, hr });
          }
        }
        for (const q of opts) for (let j = i + 1; j <= N + 1; j++) {
          const Y = P[j], km = Y.km - X.km + X.off + Y.off, soc = q.d - (Y.e - X.e + X.off + Y.off) * per, end = j > N;
          if (q.d - (Y.e - X.e) * per < 0) break;
          if (soc < (end ? o.arrive : o.reserve)) continue;
          const dh = Y.h - X.h + (X.off + Y.off) / 45, t = l.t + q.t + dh, m = l.m + q.m, c = t * o.vot + m * o.money, k = Math.round(soc * 2);
          reach = Math.max(reach, Y.km);
          const old = L[j].get(k); if (old && old.c <= c) continue;
          const lab = { soc, c, t, m, from: l, i, q, km, dh };
          if (end) { if (!best || c < best.c) best = lab; } else L[j].set(k, lab);
        }
      }
    }
    if (!best) return { ok: false, reach };
    const legs = []; for (let l = best; l.from; l = l.from) legs.unshift(l);
    const stops = legs.slice(1).map((l, n) => ({ s: P[l.i].s, pos: P[l.i].km, off: P[l.i].off, arr: l.from.soc, dep: l.q.d, at: l.from.t, min: l.q.ch * 60, wait: l.q.w * 60, kwh: l.q.kwh, eur: l.q.m, orig: l.q.orig, rate: l.q.rate, hr: l.q.hr, legKm: legs[n].km, legH: legs[n].dh }));
    const tail = legs[legs.length - 1];
    return { ok: true, stops, soc: best.soc, h: best.t, eur: best.m, km: legs.reduce((a, l) => a + l.km, 0), drive: legs.reduce((a, l) => a + l.dh, 0), tail: { km: tail.km, h: tail.dh }, per };
  }
  G.Ladekurs = { dist, buildGraph, route, along, plan, power, rateAt, localHour, isVar, TZ, LOSS };
})(globalThis);
