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
  // Andere Marken: weniger Spitze, dafür länger gehalten (typischer 400-Volt-Verlauf)
  const OTHER = [[0, .75], [.08, .95], [.15, 1], [.35, .92], [.5, .75], [.6, .6], [.7, .46], [.8, .32], [.9, .17], [1, .05]];
  const share = (s, C) => { for (let i = 1; i < C.length; i++) if (s <= C[i][0]) { const [a, x] = C[i - 1], [b, y] = C[i]; return x + (y - x) * (s - a) / (b - a); } return .04; };
  // Kennt man die Zeit von 10 auf 80 %, wird der Verlauf flacher oder steiler (Exponent g), bis genau diese Zeit herauskommt.
  // Reicht die Höchstleistung dafür nicht oder ist sie viel zu hoch, wird sie angepasst.
  const fits = new Map();
  function fit(car) {
    const id = [car.kwh, car.kw, car.min || 0, car.other ? 1 : 0].join(); let f = fits.get(id); if (f) return f;
    const C = car.other ? OTHER : CURVE; f = { C, g: 1, kw: car.kw };
    if (car.min > 0) {
      const mins = g => { let t = 0; for (let s = 10.25; s < 80; s += .5) t += car.kwh * .005 / (car.kw * share(s / 100, C) ** g) * 60; return t; };
      let lo = .25, hi = 3; if (mins(.25) >= car.min) hi = .25; else if (mins(3) <= car.min) lo = 3;
      for (let i = 0; i < 40 && hi > lo; i++) { const m = (lo + hi) / 2; if (mins(m) > car.min) hi = m; else lo = m; }
      f.g = (lo + hi) / 2; f.kw = car.kw * mins(f.g) / car.min;
    }
    if (fits.size > 200) fits.clear(); fits.set(id, f); return f;
  }
  const power = (soc, car, kw) => { const f = fit(car); return Math.min(Math.max(.03, share(soc / 100, f.C) ** f.g) * f.kw, kw * .97); };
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
    // höchster Verbrauchsstand zwischen zwei Stationen: über einen Pass muss der Akku auch oben reichen
    const top = []; { let k = 0; P.forEach((Y, j) => { let m = -Infinity; while (k <= last && rt.km[k] <= Y.km) m = Math.max(m, rt.e[k++]); top[j] = Math.max(m, Y.e); }); }
    const L = P.map(() => new Map()); L[0].set(o.start, { soc: o.start, c: 0, t: 0, m: 0 });
    // Ladezeit-Tabelle je Säulenleistung
    const tab = {}; const T = kw => tab[kw] || (tab[kw] = (() => { const a = [0], b = [[0, 0, 0]]; for (let i = 0; i < 100; i++) { const p = power(i + .5, car, kw), d = car.kwh / 100 / p; a.push(a[i] + d); const z = p <= 60 ? 0 : p <= 100 ? 1 : 2, n = b[i].slice(); n[z] += d * 60; b.push(n); } return { a, b }; })());
    const at = (a, s) => { const i = Math.min(99, Math.floor(s)); return a[i] + (a[i + 1] - a[i]) * (s - i); };
    // Für unter 8 Minuten Laden lohnt sich das Anhalten kaum: solche Stopps bekommen einen kleinen Malus
    let best = null, reach = 0;
    for (let i = 0; i <= N; i++) {
      const X = P[i], labs = [...L[i].values()].sort((a, b) => b.soc - a.soc); let lo = Infinity;   // P[i].pin: hier muss angehalten werden
      for (const l of labs) {
        if (l.c >= lo) continue; lo = l.c;
        const opts = [];
        if (!i) opts.push({ d: l.soc, t: 0, m: 0 });
        else {
          const s = X.s, hr = localHour(s, o.base, l.t, o.tz0), r = rateAt(s, o.tar, hr), tb = T(s.k), fx = o.fx[s.cur] || 1, w0 = o.wait ? o.wait(s, l.t) : 0, w = X.pin ? Math.min(w0, .25) : w0;
          const fix = o.fix?.get(s.id), first = fix || Math.ceil((l.soc + 5) / 5) * 5;   // fix: Ladeziel, das von Hand eingestellt ist
          if (w < 9 && first > l.soc + .5) for (let d = first; d <= (fix || o.max); d += 5) {
            const h = at(tb.a, d) - at(tb.a, l.soc), kwh = (d - l.soc) / 100 * car.kwh * LOSS;
            let m = 0; if (s.u === 'min') { for (let z = 0; z < 3; z++) m += (at(tb.b.map(q => q[z]), d) - at(tb.b.map(q => q[z]), l.soc)) * (r[1 + z] || r[1]); } else m = kwh * r[1];
            opts.push({ d, t: h + w + 5 / 60, w, ch: h, kwh, m: m / fx, orig: m, rate: r, hr });
          }
          if (X.pin && !opts.length) opts.push({ d: l.soc, t: 5 / 60, w: 0, ch: 0, kwh: 0, m: 0, orig: 0, rate: r, hr });
        }
        for (const q of opts) for (let j = i + 1, pk = X.e; j <= N + 1; j++) {
          if (j > i + 1 && P[j - 1].pin) break;
          const Y = P[j], km = Y.km - X.km + X.off + Y.off, soc = q.d - (Y.e - X.e + X.off + Y.off) * per, end = j > N;
          pk = Math.max(pk, top[j]); if (q.d - (pk - X.e + X.off) * per < o.reserve * .4) break;
          if (soc < (end ? o.arrive : o.reserve)) continue;
          const dh = Y.h - X.h + (X.off + Y.off) / 45, t = l.t + q.t + dh, m = l.m + q.m, pen = (l.pen || 0) + (i && o.penalty && isVar(X.s) ? o.penalty : 0) + (i && !X.pin ? Math.max(0, .13 - q.ch) * Math.max(o.vot, 15) * 2 : 0), c = t * o.vot + m * o.money + pen, k = Math.round(soc * 2);
          reach = Math.max(reach, Y.km);
          const old = L[j].get(k); if (old && old.c <= c) continue;
          const lab = { soc, c, t, m, pen, from: l, i, q, km, dh };
          if (end) { if (!best || c < best.c) best = lab; } else L[j].set(k, lab);
        }
      }
    }
    if (!best) return { ok: false, reach };
    const legs = []; for (let l = best; l.from; l = l.from) legs.unshift(l);
    const stops = legs.slice(1).map((l, n) => ({ pin: !!P[l.i].pin, s: P[l.i].s, pos: P[l.i].km, off: P[l.i].off, arr: l.from.soc, dep: l.q.d, at: l.from.t, min: l.q.ch * 60, wait: l.q.w * 60, kwh: l.q.kwh, eur: l.q.m, orig: l.q.orig, rate: l.q.rate, hr: l.q.hr, legKm: legs[n].km, legH: legs[n].dh }));
    const tail = legs[legs.length - 1];
    return { ok: true, stops, soc: best.soc, h: best.t, eur: best.m, km: legs.reduce((a, l) => a + l.km, 0), drive: legs.reduce((a, l) => a + l.dh, 0), tail: { km: tail.km, h: tail.dh }, per };
  }
  // Akku vorwärmen vor Stopp i: wann einschalten? lead = Minuten oder 'auto' (nach Temperatur), limit = darunter heizt das Auto nicht mehr (%)
  // Ergebnis: h = Stunden nach der Abfahrt, km = dann noch bis zur Station, lead = nötige, got = mögliche Minuten
  // HEAT = Heizleistung in kW (ein EV6-Fahrer hat 4,5 abgelesen); was das Heizen kostet, bringt den Akku früher an die Grenze
  const HEAT = 4.5;
  const leadFor = T => T >= 20 ? 0 : T >= 10 ? 15 : T >= 0 ? 25 : 40;
  function warmup(rt, p, i, start, lead, limit, T, kwh) {
    const B = p.stops[i], A = i ? p.stops[i - 1] : { pos: 0, off: 0, dep: start }, n = rt.km.length - 1; if (B.min < 1) return null;
    const val = (a, km) => { let j = rt.km.findIndex(k => k >= km); if (j < 0) return a[n]; if (!j) return a[0]; const d = rt.km[j] - rt.km[j - 1]; return a[j - 1] + (a[j] - a[j - 1]) * (d > 0 ? (km - rt.km[j - 1]) / d : 1); };
    if (lead === 'auto') { const j = rt.km.findIndex(k => k >= B.pos); lead = leadFor(rt.tp?.[j < 1 ? n : j] ?? T); } if (!(lead > 0)) return null;
    if (A.dep <= limit) return { no: true, soc: A.dep, lead };
    // Verlauf der Etappe: Stunden, Kilometer, Akku
    const eats = lead / 60 * HEAT / kwh * 100, h0 = val(rt.h, A.pos), e0 = val(rt.e, A.pos), a = A.off / 45, L = [[0, 0, A.dep]], put = km => L.push([a + val(rt.h, km) - h0, A.off + km - A.pos, A.dep - (val(rt.e, km) - e0 + A.off) * p.per]);
    put(A.pos); for (let j = 0; j <= n; j++) if (rt.km[j] > A.pos && rt.km[j] < B.pos) put(rt.km[j]); put(B.pos); L.push([B.legH, B.legKm, B.arr]);
    const cross = (c, v) => { for (let j = 1; j < L.length; j++) { const x = L[j - 1], y = L[j]; if (c > 1 ? y[2] <= v : y[0] >= v) { const f = y[c] === x[c] ? 1 : Math.max(0, Math.min(1, (v - x[c]) / (y[c] - x[c]))); return x.map((q, z) => q + (y[z] - q) * f); } } return L[L.length - 1]; };
    const end = limit > 0 ? Math.min(B.legH, cross(2, limit + eats)[0]) : B.legH, h = Math.max(0, end - lead / 60), at = cross(0, h), got = (end - h) * 60;
    // Unter 5 Minuten lohnt es sich nicht: Akku zu leer, oder die Etappe ist so kurz, dass er vom letzten Laden noch warm ist
    if (got < 5) return B.legH - end > 1 / 60 ? { no: true, soc: A.dep, lead } : null;
    return { h, km: Math.max(0, B.legKm - at[1]), soc: at[2], lead, eats, got, cut: B.legH - end > 1 / 60 };
  }
  // Spur einer Etappe für die Fahransicht: [Breite, Länge, gefahrene km, Stunden]. i = Stopp, p.stops.length = letzte Etappe; from, to = Koordinaten der Enden
  function trace(rt, p, i, from, to) {
    const A = i ? p.stops[i - 1] : { pos: 0, off: 0 }, B = p.stops[i], n = rt.km.length - 1, end = B ? B.pos : rt.km[n], km = B ? B.legKm : p.tail.km, h = B ? B.legH : p.tail.h;
    let j = rt.km.findIndex(k => k >= A.pos), h0 = 0; if (j > 0) { const d = rt.km[j] - rt.km[j - 1]; h0 = rt.h[j - 1] + (rt.h[j] - rt.h[j - 1]) * (d > 0 ? (A.pos - rt.km[j - 1]) / d : 1); }
    const step = Math.max(.2, (end - A.pos) / 160), out = [[...from, 0, 0]]; let next = A.pos;
    for (let k = Math.max(0, j); k <= n && rt.km[k] <= end; k++) if (rt.km[k] >= next) { out.push([+rt.p[k][0].toFixed(4), +rt.p[k][1].toFixed(4), +(A.off + rt.km[k] - A.pos).toFixed(2), +(A.off / 45 + rt.h[k] - h0).toFixed(4)]); next = rt.km[k] + step; }
    out.push([...to, km, h]); return out;
  }
  // Wo auf der Spur? Restkilometer und Abstand zur Route in km. Abseits der Route (oder ohne Spur) nur geschätzt: Luftlinie plus ein Viertel
  function locate(tr, pt, to) {
    const direct = dist(pt, to) * 1.25; if (!tr?.length || !tr[0][0] && !tr[0][1]) return { left: direct, off: null, rough: true };
    const cs = Math.cos(pt[0] * RAD), total = tr[tr.length - 1][2]; let b = null;
    for (let i = 1; i < tr.length; i++) { const a = tr[i - 1], q = tr[i], ux = (q[1] - a[1]) * cs, uy = q[0] - a[0], vx = (pt[1] - a[1]) * cs, vy = pt[0] - a[0], L = ux * ux + uy * uy, f = L ? Math.max(0, Math.min(1, (ux * vx + uy * vy) / L)) : 0, d = Math.hypot(vx - f * ux, vy - f * uy) * 111.2; if (!b || d < b.d) b = { d, km: a[2] + (q[2] - a[2]) * f }; }
    if (b.d > 3) return { left: direct, off: b.d, rough: true }; const left = Math.max(0, total - b.km); return { left: dist(pt, to) < 3 ? Math.min(left, direct) : left, off: b.d };
  }
  // Stunden seit der Abfahrt, wenn noch left km fehlen (laut Plan); vor dem Start negativ
  function hoursAt(tr, left, km, h) {
    const done = km - left; if (done < 0) return done / 90; if (!(tr?.length > 1)) return km > 0 ? h * done / km : h;
    const j = tr.findIndex(q => q[2] >= done); if (j < 0) return h; if (!j) return tr[0][3]; const a = tr[j - 1], q = tr[j]; return a[3] + (q[3] - a[3]) * (q[2] > a[2] ? (done - a[2]) / (q[2] - a[2]) : 1);
  }
  // Kosten einer einzelnen Ladung, für die Vorschau am Regler
  function charge(s, car, a, d, r) {
    let h = 0, m = 0; for (let x = a; x < d; x += .5) { const n = Math.min(.5, d - x), p = power(x + n / 2, car, s.k), t = car.kwh * n / 100 / p; h += t; if (s.u === 'min') m += t * 60 * (r[p <= 60 ? 1 : p <= 100 ? 2 : 3] || r[1]); }
    const kwh = Math.max(0, d - a) / 100 * car.kwh * LOSS; return { h, kwh, orig: s.u === 'min' ? m : kwh * r[1] };
  }
  /* ---------- Teilstrecken verbinden; marks = Kilometerstand an jedem Zwischenziel ---------- */
  function join(legs) {
    const out = { p: [], km: [], h: [], e: [], marks: [], ele: legs.every(l => l.ele) ? [] : null }; let km = 0, h = 0, e = 0;
    legs.forEach((l, n) => { l.p.forEach((q, i) => { if (n && !i) return; out.p.push(q); out.km.push(km + l.km[i]); out.h.push(h + l.h[i]); out.e.push(e + l.e[i]); }); out.ele?.push(...l.ele.map(x => ({ ...x, km: x.km + km }))); const z = l.p.length - 1; km += l.km[z]; h += l.h[z]; e += l.e[z]; if (n < legs.length - 1) out.marks.push({ km, h, e, i: out.p.length - 1 }); });
    return out;
  }

  /* ---------- Berge und Wetter ---------- */
  // Punkte, an denen die Höhe abgefragt wird
  function samples(l) {
    const len = l.km[l.km.length - 1], step = Math.min(6, Math.max(.8, len / 160)), out = []; let next = 0;
    l.km.forEach((k, i) => { while (k >= next || i === l.km.length - 1 && !out.done) { const a = i ? l.km[i - 1] : 0, f = k > a ? Math.min(1, (Math.min(next, k) - a) / (k - a)) : 0, p = l.p[i], q = l.p[i - 1] || p; out.push({ km: Math.min(next, k), a: q[0] + (p[0] - q[0]) * f, o: q[1] + (p[1] - q[1]) * f, h: (i ? l.h[i - 1] : 0) + (l.h[i] - (i ? l.h[i - 1] : 0)) * f }); if (next >= k) out.done = i === l.km.length - 1; next += step; if (out.done) break; } });
    return [...out];
  }
  // Aus Geländehöhe wird Straßenhöhe: Tunnel gerade verbinden, Rauschen glätten, Fähren erkennen
  function road(s, m) {
    const n = s.length, z = m.slice(), env = m.slice(), G = 70;      // 7 % = 70 m je km
    for (let i = 1; i < n; i++) env[i] = Math.min(env[i], env[i - 1] + G * (s[i].km - s[i - 1].km));
    for (let i = n - 2; i >= 0; i--) env[i] = Math.min(env[i], env[i + 1] + G * (s[i + 1].km - s[i].km));
    for (let i = 0; i < n; i++) if (m[i] - env[i] > 3) {
      let j = i, top = 0; while (j < n && m[j] - env[j] > 3) top = Math.max(top, m[j] - env[j++]);
      const a = Math.max(0, i - 1), b = Math.min(n - 1, j), len = s[b].km - s[a].km, straight = len < 1.25 * dist([s[a].a, s[a].o], [s[b].a, s[b].o]) + .5;
      for (let k = a + 1; k < b; k++) z[k] = top > 40 && straight ? m[a] + (m[b] - m[a]) * (s[k].km - s[a].km) / len : env[k];
      i = j;
    }
    for (let r = 0; r < 2; r++) { const c = z.slice(); for (let i = 1; i < n - 1; i++) z[i] = (c[i - 1] + 2 * c[i] + c[i + 1]) / 4; }
    const out = s.map((x, i) => ({ km: x.km, z: z[i], sea: false }));
    for (let i = 0; i < n; i++) if (m[i] <= 1) { let j = i; while (j + 1 < n && m[j + 1] <= 1) j++; const d = s[j].km - s[i].km; if (d >= 4 && d / (s[j].h - s[i].h || 1) < 45) for (let k = i; k <= j; k++) out[k].sea = true; i = j; }
    return out;
  }
  const TEMP = [[-15, 1.38], [-10, 1.3], [-5, 1.24], [0, 1.17], [5, 1.12], [10, 1.07], [15, 1.02], [20, 1], [28, 1.02], [38, 1.08]];
  const tempFactor = t => { if (t <= -15) return 1.38; for (let i = 1; i < TEMP.length; i++) if (t <= TEMP[i][0]) { const [a, x] = TEMP[i - 1], [b, y] = TEMP[i]; return x + (y - x) * (t - a) / (b - a); } return 1.08; };
  const MASS = 2150, UP = .9, DOWN = .7;                              // kg, Wirkungsgrad bergauf, Rückgewinnung bergab
  // Verbrauch je Punkt in "normalen" Kilometern; wx = { t0, at: [{km,T,U,V}] } oder null, dann gilt manual
  // Tempo: der eingetragene Verbrauch gilt bei 120 km/h; Luftwiderstand wächst quadratisch
  const speedFactor = v => v ? .4 + .6 * (v / 120) ** 2 : 1, average = v => v <= 130 ? .93 * v : 121 + (v - 130) * .6;
  // übliche Höchstgeschwindigkeit auf Autobahnen, ohne Schilder und Ausnahmen
  const LIMIT = { FR: 130, LU: 130, BE: 120, NL: 100, AT: 130, CH: 120, LI: 120, IT: 130, ES: 120, PT: 120, DK: 130, SE: 120, NO: 110, FI: 120, PL: 140, CZ: 130, SK: 130, HU: 130, SI: 130, HR: 130, GB: 112, IE: 120, RO: 130, BG: 140, GR: 130, RS: 130, TR: 130, EE: 110, LV: 110, LT: 130 };
  // drive = { v, land: [{ km, c }] } oder null (Tempo wie in der Route)
  function energize(raw, ms, use, wx, manual, drive) {
    const H = [0], tp = wx ? [] : null; let lk = 0;
    const E = [0], n = raw.p.length, ele = raw.ele, st = { lo: 99, hi: -99, up: 0, head: 0, f: 0, base: 0 }; let w = 0, g = 0, z0 = ele?.[0].z;
    for (let i = 1; i < n; i++) {
      const km = raw.km[i], d = km - raw.km[i - 1], b = raw.e[i] - raw.e[i - 1]; let hr = raw.h[i] - raw.h[i - 1], vc = 0, f = manual, z = z0, sea = b <= 0 && d > 0;
      if (ele) { while (g < ele.length - 2 && ele[g + 1].km < km) g++; const A = ele[g], B = ele[g + 1] || A; z = A.z + (B.z - A.z) * (B.km > A.km ? Math.max(0, Math.min(1, (km - A.km) / (B.km - A.km))) : 0); sea ||= A.sea && B.sea; }
      if (drive && !sea && hr && d / hr >= 88) { while (lk < drive.land.length - 1 && drive.land[lk + 1].km <= km) lk++; vc = Math.min(drive.v, LIMIT[drive.land[lk]?.c] || 999); hr = d / average(vc); st.fast = (st.fast || 0) + d; if (vc < drive.v) st.cap = Math.min(st.cap || 999, vc); }
      H.push(H[i - 1] + hr);
      if (wx) {
        while (w < wx.at.length - 2 && wx.at[w + 1].km < km) w++; const A = wx.at[w], B = wx.at[w + 1] || A, x = B.km > A.km ? Math.max(0, Math.min(1, (km - A.km) / (B.km - A.km))) : 0;
        const t = (ms + H[i] * 1.2 * 36e5 - wx.t0) / 36e5, j = Math.max(0, Math.min(A.T.length - 1, Math.floor(t))), k = Math.min(A.T.length - 1, j + 1), y = Math.max(0, Math.min(1, t - j));
        const v = q => { const a = A[q][j] + (A[q][k] - A[q][j]) * y, c = B[q][j] + (B[q][k] - B[q][j]) * y; return a + (c - a) * x; };
        const T = v('T'), dy = raw.p[i][0] - raw.p[i - 1][0], dx = (raw.p[i][1] - raw.p[i - 1][1]) * Math.cos(raw.p[i][0] * RAD), l = Math.hypot(dx, dy) || 1, head = -(v('U') * dx + v('V') * dy) / l * .7, sp = vc || Math.max(50, Math.min(130, hr ? d / hr : 90));
        const air = vc ? .6 * (vc / 120) ** 2 / speedFactor(vc) : Math.min(.62, .6 * (sp / 115) ** 2); f = tempFactor(T) * (1 + air * ((Math.max(0, sp + head) / sp) ** 2 - 1));
        tp[i] = T; st.lo = Math.min(st.lo, T); st.hi = Math.max(st.hi, T); st.head += head * d;
      }
      let c = sea ? 0 : (b || d) * f * speedFactor(vc); if (!sea) { st.f += f * d; st.base += d; }
      if (ele && !sea) { const dz = z - z0, k = MASS * 9.81 / 3.6e6 / (use / 100); if (dz > 0) st.up += dz; c += dz > 0 ? dz * k / UP : dz * k * DOWN; } z0 = z;
      E.push(E[i - 1] + c);
    }
    const len = raw.km[n - 1] || 1; st.f = st.base ? st.f / st.base : manual; st.head /= len; st.use = E[n - 1] * use / len;
    return { ...raw, e: E, h: H, marks: raw.marks.map(m => ({ ...m, e: E[m.i], h: H[m.i] })), st, tp, wx: !!wx };
  }
  // Grobe Kette von Superchargern abseits der direkten Strecke, z. B. nur mit festem Tarif
  function chain(from, to, pool, car, o, stretch) {
    const per = car.use * (o.temp || 1) / car.kwh, D = dist(from, to), N = pool.filter(s => dist(from, [s.a, s.o]) + dist([s.a, s.o], to) < D * 1.6 + 60), n = N.length;
    const pt = N.map(s => [s.a, s.o]), cost = new Float64Array(n + 1).fill(1e9), prev = new Int32Array(n + 1).fill(-1), done = new Uint8Array(n + 1);
    const first = (o.start - o.reserve) / per, mid = (o.max - o.reserve) / per, fin = (o.max - o.arrive) / per;
    for (let i = 0; i < n; i++) { const d = dist(from, pt[i]) * stretch; if (d <= first) cost[i] = d + 45; }
    for (;;) {
      let u = -1; for (let i = 0; i <= n; i++) if (!done[i] && cost[i] < 1e9 && (u < 0 || cost[i] < cost[u])) u = i;
      if (u < 0) return null; if (u === n) break; done[u] = 1;
      for (let v = 0; v < n; v++) if (!done[v]) { const d = dist(pt[u], pt[v]) * stretch; if (d <= mid && cost[u] + d + 45 < cost[v]) { cost[v] = cost[u] + d + 45; prev[v] = u; } }
      const d = dist(pt[u], to) * stretch; if (d <= fin && cost[u] + d < cost[n]) { cost[n] = cost[u] + d; prev[n] = u; }
    }
    const out = []; for (let v = prev[n]; v >= 0; v = prev[v]) out.unshift(N[v]); return out;
  }

  /* ---------- Reichweite ab einem Punkt über echte Straßen (ohne Fähren) ---------- */
  const SECT = 96;
  function reach(g, from, max) {
    const n = g.adj.length, d = new Float64Array(n).fill(1e9), heap = [], cs = Math.cos(from[0] * RAD), bins = Array.from({ length: SECT }, () => []);
    const push = (c, v) => { let i = heap.length; heap.push([c, v]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= c) break; heap[i] = heap[p]; i = p; } heap[i] = [c, v]; };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[i] = heap[c]; i = c; } heap[i] = l; } return top; };
    const polar = q => { const x = (q[1] - from[1]) * cs, y = q[0] - from[0]; return [Math.hypot(x, y), ((Math.atan2(x, y) / 2 / Math.PI + 1) % 1) * SECT]; };
    const put = (q, km) => { const [r, b] = polar(q); bins[Math.floor(b) % SECT].push([km, r]); };
    for (const s of snap(g, from)) { const e = g.edges[s.e], L = e.p.length - 1, a = s.d * 1.35;
      for (let i = 0; i <= L; i++) { const k = a + part(e, Math.min(i, s.v), Math.max(i, s.v)) * e.km; if (k <= max) put(e.p[i], k); }
      for (const [nd, f] of [[e.a, part(e, 0, s.v)], [e.b, part(e, s.v, L)]]) { const c = a + f * e.km; if (c < d[nd]) { d[nd] = c; push(c, nd); } } }
    while (heap.length) { const [c, v] = pop(); if (c > d[v] || c > max) continue;
      for (const i of g.adj[v]) { const e = g.edges[i]; if (!e.c) continue; const w = e.a === v ? e.b : e.a, k = c + e.km; if (k < d[w]) { d[w] = k; push(k, w); } } }
    for (const e of g.edges) { if (!e.c) continue; const A = d[e.a], B = d[e.b]; if (A > max && B > max) continue;
      let t = 0; const cum = e.p.map((q, i) => i ? t += dist(e.p[i - 1], q) : 0); for (let i = 0; i < e.p.length; i++) { const f = t ? cum[i] / t : 0, k = Math.min(A + f * e.km, B + (1 - f) * e.km); if (k <= max) put(e.p[i], k); } }
    for (const b of bins) { b.sort((x, y) => x[0] - y[0]); let m = 0; for (const x of b) x[1] = m = Math.max(m, x[1]); b.unshift([0, 0]); }
    const radii = km => { const r = bins.map(b => { let lo = 0, hi = b.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (b[m][0] <= km) lo = m; else hi = m - 1; } const x = b[lo], y = b[lo + 1]; return y ? x[1] + (y[1] - x[1]) * (km - x[0]) / (y[0] - x[0] || 1) : x[1]; });
      const f = r.map((v, i) => Math.max(v, .22 * (r[(i + 1) % SECT] + r[(i + 2) % SECT] + r[(i + SECT - 1) % SECT] + r[(i + SECT - 2) % SECT]))); return f.map((v, i) => .6 * v + .2 * (f[(i + 1) % SECT] + f[(i + SECT - 1) % SECT])); };
    return {
      shape: km => radii(km).map((r, i) => { const w = (i + .5) / SECT * 2 * Math.PI; return [from[0] + r * Math.cos(w), from[1] + r * Math.sin(w) / cs]; }),
      inside: (km, list) => { const r = radii(km); return list.filter(s => { const [x, b] = polar([s.a, s.o]); return x > .003 && x <= r[Math.floor(b) % SECT]; }).length; },
    };
  }
  G.Ladekurs = { trace, locate, hoursAt, warmup, charge, speedFactor, LIMIT, samples, road, energize, tempFactor, join, chain, reach, dist, buildGraph, route, along, plan, power, rateAt, localHour, isVar, TZ, LOSS };
})(globalThis);
