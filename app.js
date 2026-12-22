// Oberfläche. Mit server.mjs: Live-Belegung, Adressen, echte Straßenroute. Ohne Server fragt die Seite die Quellen direkt ab (iPhone-App); geht auch das nicht, läuft die Demo mit eingebautem Straßennetz.
{
const $ = i => document.getElementById(i), K = Ladekurs;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const nf = (x, d = 0) => x.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const dur = h => { const m = Math.round(h * 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
const clock = d => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const CARS = [ // Name, kWh nutzbar, kWh/100 km Autobahn, Spitzenleistung kW – Richtwerte
  ['Model 3 Standard', 60, 16.5, 170], ['Model 3 Maximale Reichweite', 75, 17, 250], ['Model 3 Performance', 75, 18.5, 250],
  ['Model Y Standard', 60, 18.5, 170], ['Model Y Maximale Reichweite', 75, 19, 250], ['Model Y Performance', 75, 20, 250],
  ['Model S', 95, 19.5, 250], ['Model X', 95, 22.5, 250], ['Eigene Werte']];
const FIELDS = ['car', 'kwh', 'use', 'soc', 'temp', 'tar', 'goal', 'reserve', 'arrive', 'max', 'kw', 'home', 'cur', 'off', 'only'];
const DEF = { car: '4', kwh: 75, use: 19, soc: 80, temp: '1.1', tar: 'm', goal: 'mix', reserve: 10, arrive: 10, max: 80, kw: 250, home: .3, cur: 'EUR', off: '6', only: '' };
let fx = { EUR: 1, CHF: .9247, CZK: 24.435, DKK: 7.4757, GBP: .83609, HUF: 366.55, NOK: 10.609, PLN: 4.4338, RON: 5.349, SEK: 11.2555, TRY: 55.0132 }; // EZB, 22.12.2026
let lag = 0, stand = '7.12.2026', sites = [], cities = [], graph, live = null, server = false, skip = new Set(), last = null, seq = 0;
let place = { from: { n: 'München', a: 48.137, o: 11.575, c: 'DE' }, to: { n: 'Hamburg', a: 53.55, o: 9.993, c: 'DE' } };

let direct = null, offline = false;
const call = async (name, q = '') => { if (direct) return direct[name](new URLSearchParams(q)); const r = await fetch('api/' + name + (q ? '?' + q : '')); if (!r.ok) throw Error(name); return r.json(); };

/* ---------- Formular ---------- */
$('car').innerHTML = CARS.map((c, i) => `<option value="${i}">${c[0]}</option>`).join('');
const local = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const put = s => { for (const f of FIELDS) if (s[f] !== undefined) $(f).value = s[f]; if (s.place) place = s.place; $('from').value = place.from.n; $('to').value = place.to.n; };
const state = () => ({ ...Object.fromEntries(FIELDS.map(f => [f, $(f).value])), place });
const save = () => { try { localStorage.setItem('ladekurs', JSON.stringify(state())); } catch {} };
put(DEF); try { put(JSON.parse(localStorage.getItem('ladekurs')) || {}); } catch {}
$('dep').value = local(new Date());
window.claude?.hot?.snapshot?.(() => ({ s: state(), dep: $('dep').value }));
window.claude?.hot?.ready?.(d => { if (d?.s) { put(d.s); $('dep').value = d.dep; range(); if (graph) calc(); } });
const num = f => { const e = $(f), v = parseFloat(e.value); return Number.isFinite(v) ? Math.max(+e.min || 0, Math.min(+e.max || 1e9, v)) : +DEF[f]; };
function range() {
  const use = num('use') * +$('temp').value, r = num('reserve'), s = num('soc');
  $('rg').textContent = nf(Math.max(0, num('kwh') * (s - r) / use)) + ' km';
  $('rgt').textContent = `mit ${nf(s)} % bis zur Reserve von ${nf(r)} %. Voll geladen bis leer: ${nf(num('kwh') / use * 100)} km.`;
}
$('car').onchange = () => { const c = CARS[$('car').value]; if (c[1]) { $('kwh').value = c[1]; $('use').value = c[2]; $('kw').value = c[3]; } range(); };
for (const f of ['kwh', 'use', 'kw']) $(f).addEventListener('input', () => { $('car').value = CARS.length - 1; });
$('form').addEventListener('input', () => { range(); save(); });
$('form').addEventListener('change', e => { save(); if (FIELDS.includes(e.target.id) || e.target.id === 'dep') calc(); });
$('form').onsubmit = async e => { e.preventDefault(); if (!(await resolver.from()) || !(await resolver.to())) return; skip.clear(); calc(true); if (innerWidth < 700) $('res').scrollIntoView({ behavior: 'smooth' }); };
$('swap').onclick = () => { place = { from: place.to, to: place.from }; $('from').value = place.from.n; $('to').value = place.to.n; skip.clear(); save(); calc(true); };

/* ---------- Ortssuche ---------- */
const norm = s => s.toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const norm2 = s => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const find = q => { const a = norm(q), b = norm2(q), hit = [], more = []; for (const c of cities) { const s = c.k; if (s[0].startsWith(a) || s[1].startsWith(b)) hit.push(c); else if (more.length < 7 && (s[1].includes(' ' + b) || s[1].includes('(' + b))) more.push(c); if (hit.length > 6) break; } return [...hit, ...more].slice(0, 7); };
const coord = q => { const m = q.match(/^\s*(-?\d{1,2}[.]\d+)\s*[,; ]\s*(-?\d{1,3}[.]\d+)\s*$/); return m && +m[1] > 30 && +m[1] < 73 && +m[2] > -28 && +m[2] < 50 ? { n: m[1] + ', ' + m[2], d: 'Koordinaten', c: '', a: +m[1], o: +m[2] } : null; };
const ask = async (q, full) => (await call('geocode', 'q=' + encodeURIComponent(q) + (full ? '&full' : ''))).list;
const resolver = {};
for (const id of ['from', 'to']) {
  const inp = $(id), ul = $(id + '-l'); let list = [], note = '', at = 0, tm, no = 0, dirty = false;
  const show = () => { ul.innerHTML = list.map((c, i) => `<li role="option" id="${id}-o${i}" aria-selected="${i === at}">${esc(c.n)} <small>${esc(c.d || c.c)}</small></li>`).join('') + (note ? `<li class="note" aria-disabled="true">${esc(note)}</li>` : ''); const open = list.length || note; ul.hidden = !open; inp.setAttribute('aria-expanded', !!open); if (list.length) inp.setAttribute('aria-activedescendant', id + '-o' + at); };
  const close = () => { no++; clearTimeout(tm); list = []; note = ''; show(); };
  const set = c => { place[id] = { n: c.n.replace(/ \([^)]*\)$/, ''), a: c.a, o: c.o, c: c.c }; inp.value = place[id].n; dirty = false; close(); skip.clear(); save(); };
  const pick = c => { if (c) { set(c); calc(true); } };
  const DEMO = 'Straße und Hausnummer gehen nur in der Version auf deinem Computer. Hier kannst du auch Koordinaten eingeben, etwa 48.1371, 11.5754.';
  // Freitext ohne Auswahl auflösen; true, wenn danach ein Ort feststeht
  resolver[id] = async () => {
    const q = inp.value.trim(); if (!dirty) return true; if (!q) { inp.value = place[id].n; dirty = false; return true; }
    const c = coord(q), exact = find(q).find(x => x.k.includes(norm(q)) || x.k.includes(norm2(q))); if (c || exact) { set(c || exact); return true; }
    if (server) { const me = ++no; list = []; note = 'Adresse wird gesucht …'; show(); try { const r = await ask(q, true); if (me !== no) return false; if (r.length) { set(r[0]); return true; } note = 'Diese Adresse wurde nicht gefunden. Schreib sie so: Straße Nummer, Ort.'; } catch { if (me !== no) return false; note = 'Die Adresssuche ist gerade nicht erreichbar. Versuch es gleich noch einmal oder gib Koordinaten ein.'; } show(); return false; }
    const near = find(q)[0]; if (near && !/\d/.test(q)) { set(near); return true; } note = DEMO; show(); return false;
  };
  inp.addEventListener('focus', () => inp.select());
  inp.addEventListener('input', () => { const q = inp.value.trim(), me = ++no; dirty = true; at = 0; note = ''; const c = coord(q); list = c ? [c] : q.length > 1 ? find(q) : []; if (!server && !list.length && q.length > 4) note = DEMO; show(); clearTimeout(tm);
    if (server && !c && q.length > 3) tm = setTimeout(async () => { try { const r = await ask(q); if (me === no) { list = (/\d/.test(q) ? [...r, ...list] : [...list.slice(0, 3), ...r]).slice(0, 8); if (!list.length) note = 'Kein Vorschlag. Enter sucht gründlicher.'; show(); } } catch { if (me === no && !list.length) { note = 'Keine Vorschläge verfügbar. Mit Enter suchst du die Adresse direkt.'; show(); } } }, 350); });
  inp.addEventListener('keydown', async e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!list.length) return; e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length; show(); } else if (e.key === 'Enter') { e.preventDefault(); if (list.length) pick(list[at]); else if (await resolver[id]()) calc(true); } else if (e.key === 'Escape') close(); });
  ul.addEventListener('pointerdown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pick(list[[...ul.children].indexOf(li)]); } });
  inp.addEventListener('blur', () => { if (!note) close(); if (!dirty) inp.value = place[id].n; });
}

/* ---------- Eigene Preise (aus der Tesla-App übernommen) ---------- */
let own = {}; try { own = JSON.parse(localStorage.getItem('ladekurs-preise')) || {}; } catch {}
function applyOwn() { for (const s of sites) { const p = own[s.id]; Object.assign(s, p ? { m: [[0, p]], x: [[0, p]], u: 'kwh' } : s.base); } }
function setOwn(id, p) { if (p > 0) own[id] = p; else delete own[id]; try { localStorage.setItem('ladekurs-preise', JSON.stringify(own)); } catch {} applyOwn(); calc(); }

/* ---------- Karte ---------- */
const css = v => { const p = document.createElement('i'); p.style.color = `var(${v})`; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; };
const map = L.map('map', { preferCanvas: true, zoomControl: false, minZoom: 4, maxZoom: 17, maxBounds: [[30, -28], [73, 50]] }).setView([50.6, 10.4], 6);
map.attributionControl.setPrefix(''); L.control.zoom({ position: 'topright', zoomInTitle: 'Vergrößern', zoomOutTitle: 'Verkleinern' }).addTo(map);
const pane = map.createPane('sites'); pane.style.zIndex = 450; const canvas = L.canvas({ pane: 'sites', tolerance: 6 });
const Diamond = L.CircleMarker.extend({ _updatePath() { if (!this._renderer._drawing || this._empty()) return; const c = this._renderer._ctx, p = this._point, r = this._radius * 1.3; c.beginPath(); c.moveTo(p.x, p.y - r); c.lineTo(p.x + r, p.y); c.lineTo(p.x, p.y + r); c.lineTo(p.x - r, p.y); c.closePath(); this._renderer._fillStroke(c, this); } });
const groups = { fix: L.layerGroup().addTo(map), var: L.layerGroup().addTo(map) }, trip = L.layerGroup().addTo(map), counts = L.layerGroup().addTo(map);
const rad = () => { const z = map.getZoom(); return z < 6 ? 3.2 : z < 8 ? 5 : z < 10 ? 7 : 9; };
function markers() {
  const col = { fix: css('--fix'), var: css('--var'), ink: css('--ink') }, r = rad(); groups.fix.clearLayers(); groups.var.clearLayers();
  for (const s of sites) { const v = K.isVar(s), k = v ? 'var' : 'fix'; const m = new (v ? Diamond : L.CircleMarker)([s.a, s.o], { renderer: canvas, radius: r, weight: 1.2, color: col.ink, fillColor: col[k], fillOpacity: 1 }); m.bindPopup(() => popup(s), { maxWidth: 300 }); m.addTo(groups[k]); s.mk = m; }
}
map.on('zoomend', () => { const r = rad(); for (const s of sites) s.mk?.setRadius(r); });
map.on('moveend', labels);
function labels() { counts.clearLayers(); if (!live || map.getZoom() < 8) return; const b = map.getBounds(); let n = 0;
  for (const s of sites) { const l = live[s.id]; if (!l || !b.contains([s.a, s.o]) || !$(K.isVar(s) ? 'k-var' : 'k-fix').checked || n++ > 150) continue; L.marker([s.a, s.o], { interactive: false, icon: L.divIcon({ className: lag > .5 ? 'cnt old' : 'cnt', html: l.f + '/' + l.t, iconSize: [40, 20], iconAnchor: [-9, 10] }) }).addTo(counts); } }
for (const k of ['fix', 'var']) $('k-' + k).onchange = e => { e.target.checked ? groups[k].addTo(map) : groups[k].remove(); labels(); };

const sym = { EUR: '€', CHF: 'CHF', GBP: '£' }, unit = s => (sym[s.cur] || s.cur) + (s.u === 'min' ? '/min' : '/kWh');
const price = (s, r) => (s.u === 'min' ? nf(r[1], 2) + '–' + nf(r[r.length - 1], 2) : nf(r[1], 2)) + ' ' + unit(s);
const title = s => s.n.replace(/, [A-Z][A-Za-z ]+?(?= - |$)/, '').replace(' - ', ', ') + ' (' + s.c + ')';
const links = s => `<a class="x" href="${esc('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Tesla Supercharger ' + s.n))}" target="_blank" rel="noopener">Live in Google Maps</a>` + `<a class="x" href="https://www.tesla.com/de_de/findus?bounds=${[s.a + .01, s.o + .015, s.a - .01, s.o - .015].map(x => x.toFixed(4)).join(',')}" target="_blank" rel="noopener">Preis bei Tesla</a>`;
const nowRate = s => { const d = new Date(); return K.rateAt(s, $('tar').value, K.localHour(s, d.getHours() + d.getMinutes() / 60, 0, tz0())); };
const hh = h => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round(h % 1 * 60)).padStart(2, '0');
function liveText(s) {
  const l = live?.[s.id]; if (!l) return server ? `<span class="m">${s.c === 'DE' ? 'Gerade keine Live-Meldung' : 'Für dieses Land gibt es keine offene Live-Quelle'}</span>` : '';
  if (lag > .5) return `<span class="m">Zuletzt gemeldet: ${l.f} von ${l.t} frei. Die Meldung ist ${dur(lag)} alt.</span>`;
  return `<span class="free">${l.f} von ${l.t} frei</span>${l.x ? `, ${l.x} außer Betrieb` : ''}`;
}
function popup(s) {
  const tar = $('tar').value, d = new Date(), h = K.localHour(s, d.getHours() + d.getMinutes() / 60, 0, tz0()), v = K.isVar(s), now = K.rateAt(s, tar, h), all = [...Array(24)].map((_, i) => K.rateAt(s, tar, i)[1]), hi = Math.max(...all);
  return `<div class="pop"><b>${esc(title(s))}</b><p>${s.s} Säulen, bis ${s.k} kW</p>${server ? `<p>${liveText(s)}</p>` : ''}<p class="tag"><span class="i ${v ? 'v' : ''}"></span>${v ? 'Variabler Tarif' : 'Fester Tarif'}</p><p>Jetzt <b>${price(s, now)}</b></p>
  <div class="bars ${v ? 'v' : ''}" role="img" aria-label="Preis je Stunde, ${nf(Math.min(...all), 2)} bis ${nf(hi, 2)}">${all.map((x, i) => `<i class="${i === Math.floor(h) ? 'now' : ''}" style="height:${x / hi * 100}%"></i>`).join('')}</div><div class="ax"><span>0 Uhr</span><span>12</span><span>24</span></div>
  ${v ? `<p>${s[tar].map(b => 'ab ' + hh(b[0]) + ' ' + nf(b[1], 2)).join(', ')} ${unit(s)}</p>` : ''}<p>${links(s)}</p></div>`;
}

/* Demokarte: Kacheln aus freien Geodaten zeichnen */
let geo = {}; const cityCell = {};
const Tiles = L.GridLayer.extend({ createTile(co) {
  const z = co.z, t = document.createElement('canvas'), R = Math.min(2, devicePixelRatio || 1); t.width = t.height = 256 * R; const c = t.getContext('2d'); c.scale(R, R);
  const S = 256 * 2 ** z, X = o => (o + 180) / 360 * S - co.x * 256, Y = a => (.5 - Math.log(Math.tan(Math.PI / 4 + a * Math.PI / 360)) / 2 / Math.PI) * S - co.y * 256;
  const inv = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / S))) * 180 / Math.PI, w = co.x * 256 / S * 360 - 180, e = (co.x + 1) * 256 / S * 360 - 180, n = inv(co.y * 256), s = inv((co.y + 1) * 256);
  const vis = b => b[0] < e && b[2] > w && b[1] < n && b[3] > s, C = geo.col;
  const poly = (list, fill, stroke) => { c.beginPath(); for (const g of list) if (vis(g.b)) { g.p.forEach((q, i) => i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1]))); c.closePath(); } c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); } };
  poly(geo.land, C.land, C.road); poly(geo.lakes, C.sea);
  c.lineJoin = 'round';
  for (const k of z < 7 ? [1] : z < 9 ? [2, 1] : [3, 2, 1]) { c.beginPath(); for (const r of graph.edges) if (r.c === k && vis(r.b4)) r.p.forEach((q, i) => i ? c.lineTo(X(q[1]), Y(q[0])) : c.moveTo(X(q[1]), Y(q[0]))); c.strokeStyle = C.road; c.lineWidth = k === 1 ? (z < 6 ? .8 : z < 8 ? 1.5 : 3) : k === 2 ? 1.3 : .8; c.stroke(); }
  const cell = cityCell[z] || (cityCell[z] = (() => { const m = new Map(), o = []; for (const p of cities) { const x = (p.o + 180) / 360 * S, y = (.5 - Math.log(Math.tan(Math.PI / 4 + p.a * Math.PI / 360)) / 2 / Math.PI) * S, i = Math.floor(x / 105), j = Math.floor(y / 52); let ok = m.has(i + ',' + j) ? 0 : 1; for (let a = -1; a < 2 && ok; a++) for (let b = -1; b < 2 && ok; b++) { const q = m.get((i + a) + ',' + (j + b)); if (q && Math.abs(q[0] - x) < 100 && Math.abs(q[1] - y) < 36) ok = 0; } if (ok) { m.set(i + ',' + j, [x, y]); o.push([x, y, p.n.replace(/ \(.*/, '')]); } } return o; })());
  c.font = '600 13px Figtree,system-ui,sans-serif'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = C.land; c.fillStyle = C.ink;
  for (const [x, y, name] of cell) { const a = x - co.x * 256, b = y - co.y * 256; if (a > -90 && a < 346 && b > -20 && b < 276) { c.strokeText(name, a, b - 6); c.fillText(name, a, b - 6); } }
  return t;
} });
let base;
function paint() { if (server && !base) base = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19 }).addTo(map);
  if (!server) { geo.col = { land: css('--land'), sea: css('--sea'), road: css('--road'), ink: css('--mut') }; base ? base.redraw() : base = new Tiles({ attribution: 'Natural Earth, GeoNames', bounds: [[30, -28], [73, 50]] }).addTo(map); } markers(); }
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => sites.length && paint());
new MutationObserver(() => sites.length && paint()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

/* ---------- Berechnen ---------- */
const tz0 = () => { const o = -new Date($('dep').value || Date.now()).getTimezoneOffset() / 60, m = new Date($('dep').value || Date.now()), de = +new Intl.DateTimeFormat('en', { timeZone: 'Europe/Berlin', hour: 'numeric', hourCycle: 'h23' }).format(m) - m.getHours(); return -((de + 36) % 24 - 12) || 0; };
let rtCache = {};
async function getRoute() {
  const f = place.from, t = place.to, k = [f.a, f.o, t.a, t.o].join(); if (rtCache.k === k) return rtCache;
  let r = null, rough = !server;
  if (server) try { r = await call('route', `from=${f.a},${f.o}&to=${t.a},${t.o}`); } catch {}
  if (!r) { rough = true; r = K.route(graph, [f.a, f.o], [t.a, t.o]); }
  return r ? rtCache = { ...r, k, rough } : null;
}
async function calc(fit) {
  if (!graph) return; const me = ++seq, res = $('res');
  const rt = await getRoute(); if (me !== seq) return; trip.clearLayers();
  if (!rt) { last = null; res.innerHTML = '<h2>Keine Straßenverbindung gefunden</h2><p>Wähle einen anderen Start oder ein anderes Ziel.</p>'; return; }
  const dep = new Date($('dep').value || Date.now()), car = { kwh: num('kwh'), use: num('use'), kw: num('kw') }, goal = $('goal').value;
  const max = Math.round(num('max') / 5) * 5, o = { start: num('soc'), reserve: num('reserve'), arrive: num('arrive'), max, temp: +$('temp').value, tar: $('tar').value, base: dep.getHours() + dep.getMinutes() / 60, tz0: tz0(), fx,
    vot: { fast: 100, mix: 15, cheap: 2 }[goal], money: goal === 'fast' ? .05 : 1,
    wait: (s, h) => { const l = live?.[s.id]; if (!l || lag > .5) return 0; if (l.t && l.x >= l.t) return 9; return !l.f && (dep - Date.now()) / 36e5 + h < .75 ? .25 : 0; } };
  const pool = sites.filter(s => !skip.has(s.id) && ($('only').value !== 'fix' || !K.isVar(s)));
  let off = +$('off').value, p, wide = false;
  for (const d of [off, 15, 25]) { if (d < off) continue; p = K.plan(rt, K.along(rt, pool, d), car, o); if (p.ok) { wide = d > off; break; } }
  L.polyline(rt.p, { color: '#fff', weight: 9, opacity: .9, interactive: false }).addTo(trip); L.polyline(rt.p, { color: '#e6261f', weight: 5.5, interactive: false }).addTo(trip);
  for (const q of [rt.p[0], rt.p[rt.p.length - 1]]) L.marker(q, { interactive: false, icon: L.divIcon({ className: 'end', iconSize: [20, 20] }) }).addTo(trip);
  if (p.ok) p.stops.forEach((s, i) => L.marker([s.s.a, s.s.o], { zIndexOffset: 1000, title: title(s.s), icon: L.divIcon({ className: 'num', html: i + 1, iconSize: [30, 30] }) }).bindPopup(() => popup(s.s), { maxWidth: 300 }).addTo(trip));
  if (fit) map.fitBounds(L.latLngBounds(rt.p), { padding: [34, 34], paddingBottomRight: [34, 70] });
  last = { rt, p, dep, car, o, wide, max }; stage = 0; render();
}
function render() {
  if (!last) return; const { rt, p, dep, car, o, wide } = last, res = $('res'), cu = $('cur').value, m = e => nf(e * fx[cu], 2) + ' ' + sym[cu], when = h => new Date(+dep + h * 36e5);
  const skipBtn = skip.size ? `<button type="button" class="x" data-all>${skip.size} ausgelassene Säule${skip.size > 1 ? 'n' : ''} wieder zulassen</button>` : '';
  if (!p.ok) { res.innerHTML = `<h2>Mit diesen Werten nicht erreichbar</h2><p>Nach etwa ${nf(p.reach)} von ${nf(rt.km[rt.km.length - 1])} km liegt kein passender Supercharger mehr in Reichweite.</p><p class="warn">Starte mit mehr Akku, senke die Reserve oder lass das Auto höher als ${o.max} % laden.</p>${skipBtn}`; return; }
  const ch = p.stops.reduce((a, s) => a + s.min + s.wait, 0), homeE = Math.max(0, o.start - p.soc) / 100 * car.kwh / .9 * num('home') / fx[cu], tot = p.eur + homeE;
  const day = d => d.toDateString() === dep.toDateString() ? '' : d.toLocaleDateString('de-DE', { weekday: 'short' }) + ' ';
  const drive = (km, h) => `<li class="d">${nf(km)} km, ${dur(h)} Fahrt</li>`;
  const li = p.stops.map((s, i) => { const v = K.isVar(s.s), t = s.s[o.tar], lo = t.reduce((a, b) => b[1] < a[1] ? b : a), foreign = s.s.cur !== cu;
    return drive(s.legKm, s.legH) + `<li><span class="n">${i + 1}</span><div class="st"><div><h3>${esc(title(s.s))}</h3><span class="m">an ${day(when(s.at))}${clock(when(s.at))}, ${nf(s.min)} min laden</span></div><b>${m(s.eur)}</b>
    <div class="soc"><i style="left:0;width:${s.arr}%"></i><i style="left:${s.arr}%;width:${s.dep - s.arr}%"></i><span><span>${nf(s.arr)} % → ${nf(s.dep)} %</span><span>${nf(s.kwh, 1)} kWh</span></span></div>
    <p><span class="tag"><span class="i ${v ? 'v' : ''}"></span>${price(s.s, s.rate)} ${own[s.s.id] ? 'von dir eingetragen' : v ? 'bei Ankunft um ' + clock(when(s.at)) : 'fester Tarif'}</span>${foreign ? ` <span class="m">(${nf(s.orig, 2)} ${s.s.cur})</span>` : ''}${own[s.s.id] ? '' : `<br><span class="m">${o.tar === 'm' ? 'Andere Marke ohne Abo' : 'Tesla oder mit Abo'}: ${price(s.s, K.rateAt(s.s, o.tar === 'm' ? 'x' : 'm', s.hr))}</span>`}${v && nowRate(s.s)[1] !== s.rate[1] ? `<br><span class="m">Jetzt gerade: ${price(s.s, nowRate(s.s))}</span>` : ''}${v && s.rate[1] > lo[1] ? `<br><span class="m">ab ${hh(lo[0])} Uhr nur ${nf(lo[1], 2)}</span>` : ''}</p>
    ${server ? `<p>${liveText(s.s)}</p>` : ''}<p class="m">${s.s.s} Säulen, bis ${s.s.k} kW, rund ${nf(s.off, 1)} km neben der Route</p>
    <p><button type="button" class="x" data-show="${esc(s.s.id)}">Auf Karte zeigen</button><button type="button" class="x" data-skip="${esc(s.s.id)}">Auslassen</button>${links(s.s)}<button type="button" class="x" data-edit="${esc(s.s.id)}">Preis ändern</button></p>
    <form class="own" data-own="${esc(s.s.id)}" hidden><label>Preis aus der Tesla-App (${esc(s.s.cur)} pro kWh)<input type="number" step="0.01" min="0" inputmode="decimal" value="${own[s.s.id] || ''}"></label><button>Speichern</button><p class="m">Gilt für diesen Standort, bis du das Feld leer speicherst.</p></form></div></li>`; }).join('');
  const f = p.stops.filter(s => !K.isVar(s.s)).length;
  res.innerHTML = `<p class="m">${esc(place.from.n)} nach ${esc(place.to.n)} </p><p class="big">${m(p.eur)}</p>
  <p>an den Superchargern</p><p class="m">Mit dem Strom von zu Hause (${m(homeE)}) zusammen ${m(tot)}</p>
  <div class="facts"><div><b>${dur(p.h)}</b><span class="m">gesamt</span></div><div><b>${nf(p.km)} km</b><span class="m">Strecke</span></div><div><b>${p.stops.length ? dur(ch / 60) : 'keine'}</b><span class="m">Ladezeit</span></div></div>
  ${wide ? '<p class="warn">Nah an der Route reicht es nicht. Der Plan enthält einen größeren Umweg.</p>' : ''}
  <svg id="chart" role="img" aria-label="Akkustand über die Strecke"></svg>
  <div id="phone"></div>${skipBtn}
  <ol class="trip"><li><span class="n"></span><div class="st"><h3>${esc(place.from.n)}</h3><b>${nf(o.start)} %</b><span class="m">ab ${clock(dep)}</span></div></li>${li}${drive(p.tail.km, p.tail.h)}<li><span class="n"></span><div class="st"><h3>${esc(place.to.n)}</h3><b>${nf(p.soc)} %</b><span class="m">an ${day(when(p.h))}${clock(when(p.h))}</span></div></li></ol>
  <div class="src m"><p>${p.stops.length ? `${f} Stopp${f === 1 ? '' : 's'} mit festem, ${p.stops.length - f} mit variablem Tarif. ` : ''}Preise vom ${stand}, gerechnet mit dem Tarif bei Ankunft und 5 % Ladeverlust. Maut, Blockiergebühren und Höhenmeter sind nicht enthalten.${rt.rough ? ' Strecke und Fahrzeit sind geschätzt.' : ''}</p>
  <p>Preise: <a href="https://github.com/Niek/tesla-superchargers" target="_blank" rel="noopener">tesla-superchargers</a>. ${server ? 'Belegung: <a href="https://github.com/binary-butterfly/ocpdb" target="_blank" rel="noopener">OCPDB, MobiData BW</a>. Route: OSRM. ' : ''}Kein Angebot von Tesla.</p></div>`;
  chart(); phone();
}
/* ---------- Aufs Handy ---------- */
// Google Maps nimmt im Handybrowser höchstens 3 Zwischenziele: längere Reisen werden in Etappen geteilt.
// Ohne Startpunkt beginnt die Navigation dort, wo das Handy gerade ist.
let stage = 0, trip4 = null;
const live4 = s => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Tesla Supercharger ' + s.n);
function stages() {
  const pts = [...last.p.stops.map(s => ({ n: title(s.s), a: s.s.a, o: s.s.o })), place.to], out = [];
  for (let i = 0; i < pts.length; i += 4) { const g = pts.slice(i, i + 4), z = g[g.length - 1], w = g.slice(0, -1);
    out.push({ to: z.n, url: `https://www.google.com/maps/dir/?api=1&travelmode=driving&dir_action=navigate&destination=${z.a},${z.o}` + (w.length ? '&waypoints=' + encodeURIComponent(w.map(q => q.a + ',' + q.o).join('|')) : '') }); }
  return out;
}
function tripText(st) {
  const { p, dep } = last, when = h => { const d = new Date(+dep + h * 36e5); return (d.toDateString() === dep.toDateString() ? '' : d.toLocaleDateString('de-DE', { weekday: 'short' }) + ' ') + clock(d); };
  return [`${place.from.n} nach ${place.to.n}`, `Abfahrt ${dep.toLocaleDateString('de-DE')}, ${clock(dep)}, Ankunft etwa ${when(p.h)}`, '',
    ...st.flatMap((e, i) => [st.length > 1 ? `Etappe ${i + 1} bis ${e.to}:` : 'Route starten:', e.url, '']),
    ...p.stops.flatMap((s, i) => [`${i + 1}. ${title(s.s)}`, `Ankunft etwa ${when(s.at)}, laden bis ${nf(s.dep)} % (${nf(s.min)} min)`, `Freie Säulen: ${live4(s.s)}`, `Nur hierhin: https://www.google.com/maps/dir/?api=1&travelmode=driving&dir_action=navigate&destination=${s.s.a},${s.s.o}`, '']),
    `Ziel mit etwa ${nf(p.soc)} % Akku.`].join('\n');
}
function qrSvg(text) { const q = qrcode(0, 'L'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`; return `<svg viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="QR-Code mit der Route für Google Maps" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="#000" d="${d}"/></svg>`; }
function phone() {
  const box = $('phone'); if (!box || !last?.p.ok) return; const st = stages(); stage = Math.min(stage, st.length - 1); trip4 = tripText(st);
  box.innerHTML = `<h2>Route aufs Handy</h2>${st.length > 1 ? `<div class="legs" role="group" aria-label="Etappe">${st.map((e, i) => `<button type="button" data-leg="${i}" aria-pressed="${i === stage}">Etappe ${i + 1}</button>`).join('')}</div>` : ''}
  <div class="ph"><div class="qr">${qrSvg(st[stage].url)}</div><div><p class="wide">Scanne den Code mit der Handykamera. Google Maps öffnet die Route ${st.length > 1 ? 'bis ' + esc(st[stage].to) : 'mit allen Ladestopps'}.</p><a class="btn" href="${esc(st[stage].url)}" target="_blank" rel="noopener">In Google Maps öffnen</a></div></div>
  <div class="act"><button type="button" data-send>Reiseplan senden</button><button type="button" data-copy>Kopieren</button></div>
  <p class="m" id="sent" role="status">Der Reiseplan enthält für jeden Stopp einen Link zu den freien Säulen. Unterwegs schaut am besten der Beifahrer nach, sonst du beim Laden.</p>`;
  if (!navigator.share) box.querySelector('[data-send]').remove();
}
async function copyTrip() { let ok = false; try { await navigator.clipboard.writeText(trip4); ok = true; } catch { const t = document.createElement('textarea'); t.value = trip4; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch {} t.remove(); } $('sent').textContent = ok ? 'Kopiert. Füge den Text in WhatsApp, Nachrichten oder Notizen ein und schick ihn dir selbst.' : 'Kopieren hat nicht geklappt. Nutze den QR-Code.'; }
function chart() {
  const s = $('chart'); if (!s || !last?.p.ok) return; const { p, o } = last, W = s.clientWidth, H = 120, x = k => 34 + k / p.km * (W - 40), y = v => 8 + (100 - v) / 100 * 88; let d = `M${x(0)},${y(o.start)}`, k = 0;
  const dots = p.stops.map(q => { k += q.legKm; d += `L${x(k)},${y(q.arr)}L${x(k)},${y(q.dep)}`; return `<line x1="${x(k)}" x2="${x(k)}" y1="${y(q.arr)}" y2="${y(q.dep)}" stroke="#00a05a" stroke-width="6"/>`; }).join(''); d += `L${x(p.km)},${y(p.soc)}`;
  s.innerHTML = [0, 50, 100].map(v => `<line x1="34" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="28" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('') + `<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/>${dots}<text x="34" y="116">Akku in %</text><text x="${W - 6}" y="116" text-anchor="end">${nf(p.km)} km</text>`;
}
new ResizeObserver(chart).observe($('res')); new ResizeObserver(() => map.invalidateSize()).observe($('map'));
$('res').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.closest('.own')) return; if (b.dataset.edit) { const f = b.closest('.st').querySelector('.own'); f.hidden = !f.hidden; if (!f.hidden) f.querySelector('input').focus(); } else if (b.dataset.leg) { stage = +b.dataset.leg; phone(); } else if ('copy' in b.dataset) copyTrip(); else if ('send' in b.dataset) navigator.share({ title: 'Reiseplan', text: trip4 }).catch(e => { if (e.name !== 'AbortError') copyTrip(); }); else if (b.dataset.skip) { skip.add(b.dataset.skip); calc(); } else if ('all' in b.dataset) { skip.clear(); calc(); } else { const s = sites.find(s => s.id === b.dataset.show); map.setView([s.a, s.o], Math.max(10, map.getZoom())); L.popup({ maxWidth: 300 }).setLatLng([s.a, s.o]).setContent(popup(s)).openOn(map); if (innerWidth < 1180) $('map').scrollIntoView({ behavior: 'smooth' }); } };

$('res').addEventListener('submit', e => { e.preventDefault(); setOwn(e.target.dataset.own, parseFloat(e.target.querySelector('input').value)); });

/* ---------- Start ---------- */
const get = async u => { const r = await fetch(u); if (!r.ok) throw Error(u); return r.json(); };
// Mit Server frisch, am Handy höchstens einmal am Tag (die Liste ist groß), sonst die mitgelieferte
async function prices() {
  const own = () => get('data/chargers.json'); if (!server) return own();
  try {
    if (!direct) { const d = await call('chargers'); stand = d.stand; return d.sites; }
    const box = await caches.open('ladekurs-preise'), old = await (await box.match('/preise'))?.json();
    if (old && Date.now() - old.got < 864e5) { stand = old.stand; return old.sites; }
    setTimeout(async () => { try { await box.put('/preise', new Response(JSON.stringify({ ...await call('chargers'), got: Date.now() }))); } catch {} }, 8000);
    if (old) { stand = old.stand; return old.sites; }
  } catch {}
  return own();
}
async function pull(first) { try { const r = await call('live'); live = r.sites; const n = Object.keys(live).length; lag = Math.max(0, (Date.now() - new Date(r.newest || r.at)) / 36e5); const old = lag > .5;
  $('state').className = old ? 'state late' : 'state on'; $('state').textContent = old ? `Belegung hängt ${dur(lag)} hinterher (${nf(n)} Standorte in Deutschland). Für den aktuellen Stand „Live in Google Maps“ antippen.` : `Live: Belegung an ${nf(n)} Standorten in Deutschland, Stand ${clock(new Date(r.newest || r.at))}`; labels(); if (!first) render(); } catch { live = null; $('state').className = 'state'; $('state').textContent = 'Live-Belegung gerade nicht erreichbar. Planung und Preise funktionieren.'; } }
(async () => {
  try {
    try { server = (await get('api/status')).app === 'ladekurs'; } catch {}
    if (!server) try { const m = await import('./sources.js'); offline = true; await m.API.rates(); direct = m.API; server = true; offline = false; } catch {}
    const box = p => { const b = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of p) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };
    const [c, t, r, land, lakes] = await Promise.all([prices(), get('data/cities.json'), get('data/roads.json'), server ? [] : get('data/land.json'), server ? [] : get('data/lakes.json')]);
    sites = c; cities = t.map(x => ({ n: x[0], c: x[1], a: x[2], o: x[3], k: [norm(x[0]), norm2(x[0])] }));
    graph = K.buildGraph(r); for (const e of graph.edges) e.b4 = box(e.p.map(q => [q[1], q[0]]));
    geo.land = land.map(p => ({ p, b: box(p) })); geo.lakes = lakes.map(p => ({ p, b: box(p) }));
    for (const s of sites) { s.v = s.m.length > 1; s.base = { m: s.m, x: s.x, u: s.u }; } applyOwn();
    const v = sites.filter(K.isVar).length; $('n-var').textContent = nf(v); $('n-fix').textContent = nf(sites.length - v);
    if (server) { call('rates').then(x => { fx = { ...fx, ...x }; calc(); }).catch(() => {}); await pull(true); setInterval(() => document.hidden || pull(), direct ? 3e5 : 12e4); }
    else $('state').textContent = offline ? 'Offline: Planung mit eingebautem Straßennetz, ohne Belegung und Adresssuche.' : 'Demo: ohne Live-Belegung und ohne Straßensuche. Beides gibt es in der Version auf deinem Computer.';
    paint(); range(); await calc(true); labels();
  } catch (e) { console.error(e); $('state').textContent = 'Daten konnten nicht geladen werden. Lade die Seite neu.'; $('load')?.remove(); }
})();
if ('serviceWorker' in navigator && !/claude/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
}
