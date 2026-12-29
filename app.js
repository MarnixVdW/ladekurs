// Oberfläche. Mit server.mjs: Live-Belegung, Adressen, echte Straßenroute. Ohne Server fragt die Seite die Quellen direkt ab (iPhone-App); geht auch das nicht, läuft die Demo mit eingebautem Straßennetz.
{
const $ = i => document.getElementById(i), K = Ladekurs;
// Texte: Deutsch steht im Code, die anderen Sprachen in lang.js. tx`…{0}…` sucht die Übersetzung zum deutschen Satz.
const LOC = { de: 'de-DE', en: 'en-GB', fr: 'fr-FR', nl: 'nl-NL' };
let lang = 'de'; try { lang = localStorage.getItem('ladekurs-lang') || (localStorage.getItem('ladekurs') ? 'de' : (navigator.languages || [navigator.language]).map(l => l.slice(0, 2).toLowerCase()).find(l => LOC[l]) || 'en'); if (!LOC[lang]) lang = 'de'; localStorage.setItem('ladekurs-lang', lang); } catch {}
const word = k => (lang === 'de' ? null : globalThis.LANG?.[lang]?.get(k)) ?? k;
const tx = (p, ...v) => word(p.reduce((a, x, i) => a + '{' + (i - 1) + '}' + x)).replace(/\{(\d)\}/g, (_, i) => v[i]);
const one = n => lang === 'fr' ? n < 2 : n === 1;
// Feste Texte der Seite: Original merken, dann austauschen
const fixedText = []; { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode, k = n.data.trim(); if (k && !/^(SCRIPT|STYLE)$/.test(n.parentNode.tagName)) fixedText.push([v => { n.data = n.data.replace(n.data.trim(), () => v); }, k]); } for (const e of document.body.querySelectorAll('[aria-label],[placeholder]')) for (const a of ['aria-label', 'placeholder']) if (e.hasAttribute(a)) fixedText.push([v => e.setAttribute(a, v), e.getAttribute(a)]); }
const speak = () => { document.documentElement.lang = lang; for (const [set, k] of fixedText) set(/^\d+ km\/h$/.test(k) ? k.replace('km/h', word('km/h')) : word(k)); };
speak(); $('lang').value = lang;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const nf = (x, d = 0) => (Math.abs(x) < .5 / 10 ** d ? 0 : x).toLocaleString(LOC[lang], { minimumFractionDigits: d, maximumFractionDigits: d });
const dur = h => { const m = Math.round(h * 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + (lang === 'nl' ? ' u ' : ' h ') + String(m % 60).padStart(2, '0'); };
const clock = d => d.toLocaleTimeString(LOC[lang], { hour: '2-digit', minute: '2-digit' });
const pc = (x, d = 0) => nf(x, d) + (lang === 'de' || lang === 'fr' ? '\u00a0%' : '%');
const cash = (v, cur) => (Math.abs(v) < .005 ? 0 : v).toLocaleString(LOC[lang], { style: 'currency', currency: cur, minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dmy = d => [d.getDate(), d.getMonth() + 1].map(x => String(x).padStart(2, '0')).join('/') + '/' + d.getFullYear(), slashes = t => String(t).replace(/^(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c) => a.padStart(2, '0') + '/' + b.padStart(2, '0') + '/' + c);
const CARS = [ // Name, kWh nutzbar, kWh/100 km Autobahn, Spitzenleistung kW – Richtwerte
  ['Model 3 Standard', 60, 16.5, 170], ['Model 3 Maximale Reichweite', 75, 17, 250], ['Model 3 Performance', 75, 18.5, 250],
  ['Model Y Standard', 60, 18.5, 170], ['Model Y Maximale Reichweite', 75, 19, 250], ['Model Y Performance', 75, 20, 250],
  ['Model S', 95, 19.5, 250], ['Model X', 95, 22.5, 250], [tx`Eigene Werte`, 58]];
const OWN = String(CARS.length - 1), NEW = { n: '', kwh: 58, use: 18, kw: 110, min: '', brand: 'other' };   // Startwerte für ein neues Fahrzeug
// Fertige Fahrzeuge anderer Marken: nutzbarer Akku, Verbrauch, Spitze und Zeit von 10 auf 80 % laut Hersteller
const MORE = { ev2l: { n: 'Kia EV2', kwh: 61, use: 19.5, kw: 118, min: 30, brand: 'other' }, ev2s: { n: 'Kia EV2', kwh: 42.2, use: 19, kw: 118, min: 29, brand: 'other' } };
let garage = []; try { garage = (JSON.parse(localStorage.getItem('ladekurs-autos')) || []).filter(c => c.id && c.n && c.kwh > 0 && c.use > 0 && c.kw > 0).map(c => ({ min: '', brand: /tesla|model [3sxy]/i.test(c.n) ? 'tesla' : 'other', ...c })); } catch {}
// Tarif je Fahrzeug: Tesla zahlt den Mitgliederpreis, andere Marken ohne Abo den höheren
let rates = {}; try { rates = JSON.parse(localStorage.getItem('ladekurs-tarife')) || {}; } catch {}
const rateOf = (key, brand) => rates[key] || (brand === 'tesla' ? 'm' : 'x'), saveRates = () => { try { localStorage.setItem('ladekurs-tarife', JSON.stringify(rates)); } catch {} };
const FIELDS = ['car', 'kwh', 'use', 'soc', 'temp', 'tar', 'goal', 'reserve', 'arrive', 'max', 'kw', 'mins', 'brand', 'home', 'cur', 'off', 'only', 'round', 'stay', 'stayp', 'speed', 'warm', 'near', 'loc', 'gen'];
const DEF = { car: '4', kwh: 75, use: 19, soc: 80, temp: 'auto', speed: '', round: '', stay: 0, stayp: .3, tar: 'm', goal: 'mix', reserve: 10, arrive: 10, max: 80, kw: 250, mins: '', brand: 'tesla', home: .3, cur: 'EUR', off: '6', only: '', warm: '', near: '', loc: '', gen: '' };
let fx = { EUR: 1, CHF: .9247, CZK: 24.435, DKK: 7.4757, GBP: .83609, HUF: 366.55, NOK: 10.609, PLN: 4.4338, RON: 5.349, SEK: 11.2555, TRY: 55.0132 }; // EZB, 22.12.2026
let lag = 0, stand = '7.12.2026', sites = [], cities = [], graph, live = null, server = false, last = null, seq = 0;
let place = { from: { n: 'München', a: 48.137, o: 11.575, c: 'DE' }, to: { n: 'Hamburg', a: 53.55, o: 9.993, c: 'DE' } };

let direct = null, offline = false;
const call = async (name, q = '') => { if (direct) return direct[name](new URLSearchParams(q)); const r = await fetch('api/' + name + (q ? '?' + q : '')); if (!r.ok) throw Error(name); return r.json(); };

// Änderungen je Richtung; skip und pins zeigen immer auf die gerade angezeigte
const side = Object.fromEntries(['out', 'back'].map(d => [d, { skip: new Set(), pins: new Set(), charge: new Map(), variant: 'auto', touch: null, note: null, arrive: null }]));   // arrive: gewünschter Akku am Ziel, null = automatisch
// charge: Station -> Laden bis %
let dir = 'out', { skip, pins } = side.out, trips = {}, autoF = 1.1;
const aim = d => { dir = d; ({ skip, pins } = side[d]); };
const forget = () => { for (const x of Object.values(side)) { x.skip.clear(); x.pins.clear(); x.charge.clear(); x.variant = 'auto'; x.touch = null; x.note = null; x.arrive = null; } aim('out'); };
const round = () => $('round').value === '1';
const tempF = () => $('temp').value === 'auto' ? autoF : +$('temp').value;

/* ---------- Datum und Uhrzeit: TT/MM/JJJJ und 24 Stunden, egal wie Browser und Gerät eingestellt sind ---------- */
// Das versteckte Feld hält JJJJ-MM-TTThh:mm; setzt jemand seinen Wert, ziehen die sichtbaren Felder nach
for (const id of ['dep', 'rdep']) {
  const el = $(id), d = $(id + '-d'), c = $(id + '-c'), h = $(id + '-h'), m = $(id + '-m'), two = x => String(x).padStart(2, '0'), opts = a => a.map(x => `<option>${two(x)}</option>`).join(''); let v = '';
  h.innerHTML = opts([...Array(24).keys()]);
  const show = () => { const [y, mo, t] = v.slice(0, 10).split('-'), min = v.slice(14, 16); d.value = `${t}/${mo}/${y}`; c.value = v.slice(0, 10); d.removeAttribute('aria-invalid'); h.value = v.slice(11, 13); m.innerHTML = opts([...new Set([...Array(12).keys()].map(x => x * 5).concat(+min))].sort((a, b) => a - b)); m.value = min; };
  Object.defineProperty(el, 'value', { get: () => v, set: x => { if (/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(x)) { v = x.slice(0, 16); show(); } } });
  const put = (day, time) => { const x = day + 'T' + time; if (x === v) return show(); el.value = x; el.dispatchEvent(new Event('change', { bubbles: true })); };
  const read = () => { const q = d.value.trim().match(/^(\d{1,2})\D(\d{1,2})\D(\d{2}|\d{4})$/); if (!q) return null; const y = q[3].length < 4 ? 2000 + +q[3] : +q[3], t = new Date(y, q[2] - 1, +q[1]); return t.getDate() === +q[1] && t.getMonth() === q[2] - 1 && y > 2000 && y < 2100 ? `${y}-${two(q[2])}-${two(q[1])}` : null; };
  d.addEventListener('focus', () => d.select());
  // Schrägstriche beim Tippen selbst setzen, beim Löschen nicht
  d.addEventListener('input', e => { if (e.inputType?.startsWith('insert') && d.selectionStart === d.value.length) { const n = d.value.replace(/\D/g, ''); if (/^\d+$/.test(d.value.replace(/[/]/g, ''))) d.value = n.length < 2 ? n : n.length < 4 ? n.slice(0, 2) + '/' + n.slice(2) : n.slice(0, 2) + '/' + n.slice(2, 4) + '/' + n.slice(4, 8); } d.toggleAttribute('aria-invalid', false); });
  const take = () => { const x = read(); if (x) put(x, v.slice(11)); return !!x; };
  d.addEventListener('change', () => { if (!take()) d.setAttribute('aria-invalid', 'true'); });
  d.addEventListener('blur', () => { if (!read()) setTimeout(show, 900); });
  d.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (!take()) d.setAttribute('aria-invalid', 'true'); } });
  c.addEventListener('click', () => { try { c.showPicker(); } catch {} });
  c.addEventListener('change', () => { if (c.value) put(c.value, v.slice(11)); else show(); });
  for (const x of [h, m]) x.addEventListener('change', () => put(v.slice(0, 10), h.value + ':' + m.value));
}

/* ---------- Formular ---------- */
const mine = () => garage.find(c => c.id === $('car').value);
function carList(sel) {
  const opt = (v, n) => `<option value="${esc(v)}">${esc(n)}</option>`, std = `<optgroup label="Tesla">${CARS.slice(0, -1).map((c, i) => opt(i, word(c[0]))).join('')}</optgroup><optgroup label="${tx`Andere Marken`}">${Object.entries(MORE).map(([k, c]) => opt(k, `${c.n} (${nf(c.kwh, c.kwh % 1 ? 1 : 0)} kWh)`)).join('')}</optgroup>`;
  $('car').innerHTML = (garage.length ? `<optgroup label="${tx`Meine Fahrzeuge`}">${garage.map(c => opt(c.id, c.n)).join('')}</optgroup>` : '') + std + opt(OWN, tx`Eigene Werte`);
  if (sel !== undefined) $('car').value = sel; if (!$('car').value) $('car').value = OWN; $('car-e').hidden = !mine();
}
carList();
const local = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const put = s => { for (const f of FIELDS) if (s[f] !== undefined) $(f).value = s[f]; if (s.place) place = s.place; $('from').value = place.from.n; $('to').value = place.to.n; if (!$('car').value) $('car').value = OWN; const g = mine(); $('car-e').hidden = !g; if (g && s.brand === undefined && s.car) { $('brand').value = g.brand; $('mins').value = g.min; } };
// Ein Standort vom Gerät wird nie gespeichert, stattdessen der Start davor
let before = null;
const state = () => ({ ...Object.fromEntries(FIELDS.map(f => [f, $(f).value])), place: place.from.gps || place.to.gps ? before : place });
const save = () => { try { localStorage.setItem('ladekurs', JSON.stringify(state())); } catch {} };
// Währung für alle Beträge; Namen in der gewählten Sprache
const CURS = ['EUR', 'CHF', 'GBP', 'DKK', 'NOK', 'SEK', 'PLN', 'CZK', 'HUF', 'RON', 'TRY'];
{ let nm = c => c; try { const d = new Intl.DisplayNames([LOC[lang]], { type: 'currency' }); nm = c => `${c} (${d.of(c)})`; } catch {} $('cur').innerHTML = CURS.map(c => `<option value="${c}">${esc(nm(c))}`).join(''); }
put(DEF); try { const o = JSON.parse(localStorage.getItem('ladekurs')) || {}; if (o.kwh && o.round === undefined) o.temp = 'auto'; put(o); } catch {}
let depOwn = false; $('dep').value = local(new Date()); $('rdep').value = local(new Date(Date.now() + 1728e5));
const trip2 = () => { $('back').hidden = !round(); }; trip2();
window.claude?.hot?.snapshot?.(() => ({ s: state(), dep: $('dep').value, rdep: $('rdep').value }));
window.claude?.hot?.ready?.(d => { if (d?.s) { put(d.s); $('dep').value = d.dep; depOwn = true; if (d.rdep) $('rdep').value = d.rdep; trip2(); range(); if (graph) calc(); } });
const num = f => { const e = $(f), v = parseFloat(e.value); return Number.isFinite(v) ? Math.max(+e.min || 0, Math.min(+e.max || 1e9, v)) : +DEF[f]; };
// Fahrzeug-Abschnitt: zugeklappt stehen Modell und Werte in der Überschrift
const vehLine = () => { $('veh-m').textContent = $('veh').open ? '' : (t => `${t}${/kWh/.test(t) ? '' : `, ${+num('kwh').toFixed(1)} kWh`}, ${num('use').toLocaleString(LOC[lang])} kWh/100 km`.replace(/(\d)\.(\d+) kWh,/, (m, a, b) => (lang === 'en' ? m : `${a},${b} kWh,`)))($('car').selectedOptions[0]?.text || ''); };
try { $('veh').open = localStorage.getItem('ladekurs-fahrzeug') !== 'zu'; } catch {}
$('veh').addEventListener('toggle', () => { try { localStorage.setItem('ladekurs-fahrzeug', $('veh').open ? 'auf' : 'zu'); } catch {} vehLine(); });
$('form').addEventListener('invalid', e => { const d = e.target.closest('details'); if (d) d.open = true; }, true);
function range() { vehLine();
  const v = +$('speed').value, km = v => num('kwh') * (s - r) / (num('use') * tempF() * K.speedFactor(v)), use = num('use') * tempF() * K.speedFactor(v), r = num('reserve'), s = num('soc');
  $('rg').textContent = nf(Math.max(0, num('kwh') * (s - r) / use)) + ' km';
  $('rgt').textContent = tx`mit ${pc(s)} bis zur Reserve von ${pc(r)}. Voll geladen bis leer: ${nf(num('kwh') / use * 100)} km.` + (v ? ' ' + tx`Mit ${v - 20} km/h statt ${v} wären es ${nf(Math.max(0, km(v - 20)))} km.` : '');
}
const saveGarage = () => { try { localStorage.setItem('ladekurs-autos', JSON.stringify(garage)); } catch {} };
$('car').onchange = () => {
  const key = $('car').value, g = mine(), t = CARS[key], c = g || MORE[key] || (key === OWN ? NEW : { kwh: t[1], use: t[2], kw: t[3], min: '', brand: 'tesla' });
  $('kwh').value = c.kwh; $('use').value = c.use; $('kw').value = c.kw; $('mins').value = c.min || ''; $('brand').value = c.brand; $('tar').value = rateOf(key, c.brand); $('car-e').hidden = !g; range(); learned();
};
$('tar').addEventListener('change', () => { rates[$('car').value] = $('tar').value; saveRates(); });
// Fahrzeug anlegen, ändern, löschen
let editing = null;
function carForm(c) { editing = c?.id || null; const v = c || ($('car').value === OWN ? { n: '', kwh: num('kwh'), use: num('use'), kw: num('kw'), min: $('mins').value, brand: $('brand').value } : NEW); $('c-t').textContent = c ? tx`Fahrzeug bearbeiten` : tx`Neues Fahrzeug`; for (const k of ['n', 'kwh', 'use', 'kw', 'min', 'brand']) $('c-' + k).value = v[k]; $('c-tar').value = c ? rateOf(c.id, c.brand) : $('car').value === OWN ? $('tar').value : rateOf('', v.brand); $('c-del').hidden = !c; $('cars').showModal(); }
$('car-n').onclick = () => carForm(); $('car-e').onclick = () => carForm(mine()); $('c-no').onclick = () => $('cars').close();
$('c-brand').onchange = () => { $('c-tar').value = rateOf('', $('c-brand').value); };
const useCar = id => { carList(id); $('car').onchange(); save(); calc(); };
$('c-form').onsubmit = e => { e.preventDefault(); const c = { id: editing || 'c' + Date.now().toString(36), n: $('c-n').value.trim(), kwh: +$('c-kwh').value, use: +$('c-use').value, kw: +$('c-kw').value, min: +$('c-min').value || '', brand: $('c-brand').value }; rates[c.id] = $('c-tar').value; saveRates(); garage = editing ? garage.map(x => x.id === editing ? c : x) : [...garage, c]; saveGarage(); $('cars').close(); useCar(c.id); };
$('c-del').onclick = () => { garage = garage.filter(x => x.id !== editing); delete meas[editing]; delete rates[editing]; saveRates(); saveMeas(); saveGarage(); $('cars').close(); carList(OWN); save(); calc(); };

/* ---------- Echter Verbrauch: freiwillig, ändert nie etwas von selbst ---------- */
let meas = {}; try { meas = JSON.parse(localStorage.getItem('ladekurs-verbrauch')) || {}; } catch {}
const saveMeas = () => { try { localStorage.setItem('ladekurs-verbrauch', JSON.stringify(meas)); } catch {} };
// u = Verbrauch umgerechnet auf 20 °C, 120 km/h, ebene Strecke
function measure(key, kwh, u, km) { if (!(u >= 8 && u <= 60)) return false; meas[key] = [...(meas[key] || []).filter(x => x.kwh === kwh), { u: +u.toFixed(2), km: Math.round(km), kwh }].slice(-8); saveMeas(); learned(); return true; }
const average = key => { const m = (meas[key] || []).filter(x => x.kwh === num('kwh')), km = m.reduce((a, x) => a + x.km, 0); return m.length ? { n: m.length, u: m.reduce((a, x) => a + x.u * x.km, 0) / km } : null; };
function learnText(key) {
  if (key !== $('car').value) return ''; const a = average(key); if (!a) return ''; const now = num('use'), diff = a.u / now - 1;
  const u = nf(a.u, 1), pct = pc(Math.abs(1 / (1 + diff) - 1) * 100);
  return `<p>${one(a.n) ? tx`Gemessen: <b>${u} kWh pro 100 km</b> aus ${a.n} Messung, umgerechnet auf 20 °C und 120 km/h.` : tx`Gemessen: <b>${u} kWh pro 100 km</b> aus ${a.n} Messungen, umgerechnet auf 20 °C und 120 km/h.`} ${Math.abs(diff) < .02 ? tx`Das passt zu deinem eingetragenen Wert.` : diff > 0 ? tx`Eingetragen sind ${nf(now, 1)}. Übernimmst du den gemessenen Wert, sinkt deine Reichweite um etwa ${pct}.` : tx`Eingetragen sind ${nf(now, 1)}. Übernimmst du den gemessenen Wert, steigt deine Reichweite um etwa ${pct}.`}</p>${Math.abs(diff) < .02 ? '' : `<button type="button" data-learn>${tx`Gemessenen Wert übernehmen`}</button>`}`;
}
function learned() { const t = learnText($('car').value); $('r-out').innerHTML = t + (t ? `<button type="button" data-forget>${tx`Messungen löschen`}</button>` : ''); }
function takeUse() { const a = average($('car').value); if (!a) return; $('use').value = a.u.toFixed(1); const g = mine(); if (g) { g.use = +$('use').value; saveGarage(); } save(); range(); learned(); calc(); }
$('r-go').onclick = () => {
  const a = +$('r-a').value, b = +$('r-b').value, km = +$('r-km').value, ok = $('r-b').value !== '' && a - b >= 5 && a <= 100 && km >= 20;
  if (ok && measure($('car').value, num('kwh'), (a - b) / 100 * num('kwh') / km * 100 / tempF() / K.speedFactor(+$('speed').value), km)) return;
  $('r-out').innerHTML = `<p class="warn">${ok ? tx`Diese Werte passen nicht zusammen. Prüf Akkustand und Kilometer.` : tx`Für ein brauchbares Ergebnis braucht es mindestens 20 km und 5 % Verbrauch.`}</p>`;
};
$('r-out').onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('learn' in b.dataset) takeUse(); else { delete meas[$('car').value]; saveMeas(); learned(); } };
for (const f of ['kwh', 'use', 'kw', 'mins', 'brand']) $(f).addEventListener('input', () => { $('car').value = OWN; $('car-e').hidden = true; });
$('form').addEventListener('input', () => { range(); save(); });
// Beim Wechsel der Währung die selbst eingetragenen Strompreise mit umrechnen
let curWas = $('cur').value; $('cur').addEventListener('change', () => { const c = $('cur').value, f = (fx[c] || 1) / (fx[curWas] || 1); for (const id of ['home', 'stayp']) if ($(id).value !== '') $(id).value = +(num(id) * f).toFixed(2); curWas = c; map.closePopup(); });
$('form').addEventListener('change', e => { if (e.target.id === 'gen' && sites.length) { map.closePopup(); markers(); labels(); } if (e.target.id === 'dep') depOwn = true; save(); if (e.target.id === 'arrive') side.out.arrive = side.back.arrive = null; if (FIELDS.includes(e.target.id) || /dep$/.test(e.target.id)) { if (e.target.id === 'round') { trip2(); aim('out'); if (round() && new Date($('rdep').value) <= new Date($('dep').value)) $('rdep').value = local(new Date(+new Date($('dep').value) + 1728e5)); } calc(e.target.id === 'round'); } });
$('form').onsubmit = async e => { e.preventDefault(); if (!(await resolver.from()) || !(await resolver.to())) return; calc(true); if (innerWidth < 700) $('res').scrollIntoView({ behavior: 'smooth' }); };
$('swap').onclick = () => { place = { from: place.to, to: place.from }; if (before) before = { from: before.to, to: before.from }; settle.from(); settle.to(); forget(); save(); calc(true); };

/* ---------- Ortssuche ---------- */
const norm = s => s.toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const norm2 = s => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const find = q => { const a = norm(q), b = norm2(q), hit = [], more = []; for (const c of cities) { const s = c.k; if (s[0].startsWith(a) || s[1].startsWith(b)) hit.push(c); else if (more.length < 7 && (s[1].includes(' ' + b) || s[1].includes('(' + b))) more.push(c); if (hit.length > 6) break; } return [...hit, ...more].slice(0, 7); };
const coord = q => { const m = q.match(/^\s*(-?\d{1,2}[.]\d+)\s*[,; ]\s*(-?\d{1,3}[.]\d+)\s*$/); return m && +m[1] > 30 && +m[1] < 73 && +m[2] > -28 && +m[2] < 50 ? { n: m[1] + ', ' + m[2], d: tx`Koordinaten`, c: '', a: +m[1], o: +m[2] } : null; };
const ask = async (q, full) => (await call('geocode', 'q=' + encodeURIComponent(q) + '&lang=' + lang + (full ? '&full' : ''))).list;
const resolver = {}, settle = {};
for (const id of ['from', 'to']) {
  const inp = $(id), ul = $(id + '-l'); let list = [], note = '', at = 0, tm, no = 0, dirty = false;
  const show = () => { ul.innerHTML = list.map((c, i) => `<li role="option" id="${id}-o${i}" aria-selected="${i === at}">${esc(c.n)} <small>${esc(c.d || c.c)}</small></li>`).join('') + (note ? `<li class="note" aria-disabled="true">${esc(note)}</li>` : ''); const open = list.length || note; ul.hidden = !open; inp.setAttribute('aria-expanded', !!open); if (list.length) inp.setAttribute('aria-activedescendant', id + '-o' + at); };
  const close = () => { no++; clearTimeout(tm); list = []; note = ''; show(); };
  const set = c => { place[id] = { gps: c.gps, n: c.n.replace(/ \([^)]*\)$/, ''), a: c.a, o: c.o, c: c.c }; if (!place.from.gps && !place.to.gps) before = null; else if (before && !c.gps) before = { ...before, [id]: place[id] }; inp.value = place[id].n; dirty = false; close(); forget(); save(); };
  settle[id] = () => { dirty = false; close(); inp.value = place[id].n; };
  const pick = c => { if (c) { set(c); calc(true); } };
  const DEMO = () => tx`Straße und Hausnummer gehen nur in der Online-Version. Hier kannst du auch Koordinaten eingeben, etwa 48.1371, 11.5754.`;
  // Freitext ohne Auswahl auflösen; true, wenn danach ein Ort feststeht
  resolver[id] = async () => {
    const q = inp.value.trim(); if (!dirty) return true; if (!q) { inp.value = place[id].n; dirty = false; return true; }
    const c = coord(q), exact = find(q).find(x => x.k.includes(norm(q)) || x.k.includes(norm2(q))); if (c || exact) { set(c || exact); return true; }
    if (server) { const me = ++no; list = []; note = tx`Adresse wird gesucht …`; show(); try { const r = await ask(q, true); if (me !== no) return false; if (r.length) { set(r[0]); return true; } note = tx`Diese Adresse wurde nicht gefunden. Schreib sie so: Straße Nummer, Ort.`; } catch { if (me !== no) return false; note = tx`Die Adresssuche ist gerade nicht erreichbar. Versuch es gleich noch einmal oder gib Koordinaten ein.`; } show(); return false; }
    const near = find(q)[0]; if (near && !/\d/.test(q)) { set(near); return true; } note = DEMO(); show(); return false;
  };
  inp.addEventListener('focus', () => inp.select());
  inp.addEventListener('input', () => { const q = inp.value.trim(), me = ++no; dirty = true; at = 0; note = ''; const c = coord(q); list = c ? [c] : q.length > 1 ? find(q) : []; if (!server && !list.length && q.length > 4) note = DEMO(); show(); clearTimeout(tm);
    if (server && !c && q.length > 3) tm = setTimeout(async () => { try { const r = await ask(q); if (me === no) { list = (/\d/.test(q) ? [...r, ...list] : [...list.slice(0, 3), ...r]).slice(0, 8); if (!list.length) note = tx`Kein Vorschlag. Enter sucht gründlicher.`; show(); } } catch { if (me === no && !list.length) { note = tx`Keine Vorschläge verfügbar. Mit Enter suchst du die Adresse direkt.`; show(); } } }, 350); });
  inp.addEventListener('keydown', async e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!list.length) return; e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length; show(); } else if (e.key === 'Enter') { e.preventDefault(); if (list.length) pick(list[at]); else if (await resolver[id]()) calc(true); } else if (e.key === 'Escape') close(); });
  ul.addEventListener('pointerdown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pick(list[[...ul.children].indexOf(li)]); } });
  inp.addEventListener('blur', () => { if (!note) close(); if (!dirty) inp.value = place[id].n; });
}

/* ---------- Aktueller Standort: nur auf Knopfdruck, jedes Mal mit Rückfrage ---------- */
const askBox = $('ask'), say = t => { $('gps-m').textContent = t; $('gps-m').hidden = !t; };
$('gps').onclick = () => { say(''); askBox.showModal(); };
$('ask-no').onclick = () => askBox.close();
$('ask-yes').onclick = () => {
  askBox.close(); if (!navigator.geolocation || !isSecureContext) return say(tx`Der Standort geht nur über eine sichere Adresse (https), zum Beispiel auf deiner GitHub-Seite.`);
  say(tx`Standort wird ermittelt …`);
  navigator.geolocation.getCurrentPosition(p => {
    const { latitude: a, longitude: o, accuracy: r } = p.coords; if (!(a > 30 && a < 73 && o > -28 && o < 50)) return say(tx`Dein Standort liegt außerhalb der Karte von Ladekurs.`);
    secret.add([+a.toFixed(5), +o.toFixed(5)].join()); if (!place.from.gps && !place.to.gps) before = { ...place }; forget(); place = { ...place, from: { n: tx`Mein Standort (${clock(new Date())})`, a: +a.toFixed(5), o: +o.toFixed(5), c: '', gps: clock(new Date()) } }; settle.from(); save(); say(r > 500 ? tx`Nur auf etwa ${nf(r / 1000, 1)} km genau. Gib bei Bedarf deine Adresse ein.` : ''); calc(true);
  }, e => say(e.code === 1 ? tx`Dein Browser hat den Standort nicht freigegeben. Gib den Start ein oder erlaube den Zugriff in den Einstellungen.` : tx`Der Standort konnte nicht ermittelt werden. Versuch es noch einmal oder gib den Start ein.`), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
};

/* ---------- Eigene Preise (aus der Tesla-App übernommen) ---------- */
let own = {}; try { own = JSON.parse(localStorage.getItem('ladekurs-preise')) || {}; } catch {}
function applyOwn() { for (const s of sites) { const p = own[s.id]; Object.assign(s, p ? { m: [[0, p]], x: [[0, p]], u: 'kwh' } : s.base); } }
function setOwn(id, p) { if (p > 0) own[id] = p; else delete own[id]; try { localStorage.setItem('ladekurs-preise', JSON.stringify(own)); } catch {} applyOwn(); calc(); }

/* ---------- Karte ---------- */
const css = v => { const p = document.createElement('i'); p.style.color = `var(${v})`; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; };
const map = L.map('map', { preferCanvas: true, zoomControl: false, minZoom: 4, maxZoom: 17, maxBounds: [[30, -28], [73, 50]] }).setView([50.6, 10.4], 6);
for (const [k, a, b] of [['autoPanPaddingTopLeft', 4, 10], ['autoPanPaddingBottomRight', 4, 58]]) Object.defineProperty(L.Popup.prototype.options, k, { get: () => [$('map').clientWidth < 390 ? a : b, $('map').clientWidth < 390 ? 6 : 14], set() {}, enumerable: true, configurable: true }); const popW = () => Math.min(300, $('map').clientWidth - ($('map').clientWidth < 390 ? 26 : 96)), popH = () => Math.max(170, $('map').clientHeight - (innerWidth < 700 || $('map').clientHeight < 460 ? 40 : 60));
map.on('popupopen', e => e.popup.getElement()?.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', tx`Schließen`));
for (const k of ['maxWidth', 'maxHeight']) Object.defineProperty(L.Popup.prototype.options, k, { get: k === 'maxWidth' ? popW : popH, set() {}, enumerable: true, configurable: true });
map.on('popupopen popupclose', e => document.querySelector('.map').classList.toggle('popen', e.type === 'popupopen'));
// Handy: Passt ein Popup nicht ganz auf die Karte, wächst sie, solange es offen ist
{
  const box = document.querySelector('.map'); let mine = '', was = '';
  map.on('popupopen', e => { if (innerWidth >= 700) return; const c = e.popup.getElement()?.querySelector('.leaflet-popup-content'), miss = c ? c.scrollHeight - c.clientHeight : 0; if (miss < 2) return;
    if (!mine) was = box.style.getPropertyValue('--mh'); mine = Math.min(Math.round(box.offsetHeight + miss + 4), innerHeight - 60) + 'px'; box.style.setProperty('--mh', mine); map.invalidateSize({ pan: false }); e.popup.update(); });
  map.on('popupclose', () => setTimeout(() => { if (!mine || document.querySelector('.leaflet-popup:not([style*="opacity: 0"])') && map._popup?.isOpen()) return; if (box.style.getPropertyValue('--mh') === mine) was ? box.style.setProperty('--mh', was) : box.style.removeProperty('--mh'); mine = ''; map.invalidateSize({ pan: false }); }, 60));
}
map.attributionControl.setPrefix(''); L.control.zoom({ position: 'topright', zoomInTitle: tx`Vergrößern`, zoomOutTitle: tx`Verkleinern` }).addTo(map);
const pane = map.createPane('sites'); pane.style.zIndex = 450; const canvas = L.canvas({ pane: 'sites', tolerance: 6 });
/* Marke: Kreis = fester, Raute = variabler Tarif; der Ring zeigt die Säulen-Version, bei gemischten Standorten geteilt */
const GEN = { 2: '#8f1414', 3: '#ffffff', 4: '#00d68a' }, LINE = '#0b0d10', SHUT = '#8a929c', SOON = '#8b2be2', gens = s => s.g ? [2, 3, 4].filter((_, i) => s.g[i]) : [];
// Filter „Säulen-Version“: gemischte Standorte zählen, wenn eine passende Säule dabei ist. usable = darf automatisch eingeplant werden
const genOk = s => { const v = $('gen').value; return !v || gens(s).some(g => v.includes(g)); }, usable = s => !s.shut && genOk(s);
const genText = s => { const g = gens(s); return !g.length ? tx`Version unbekannt` : g.length === 1 ? 'V' + g[0] : g.map(v => `${nf(s.g[v - 2])} × V${v}`).join(', '); };
const ringBg = g => `conic-gradient(${g.map((v, i) => `${GEN[v]} ${i / g.length * 360}deg ${(i + 1) / g.length * 360}deg`).join(',')})`;
const ringIcon = g => `<span class="rg" style="background:${ringBg(g)}"></span>`, genLine = s => `${gens(s).length ? ringIcon(gens(s)) : ''}<b>${genText(s)}</b>`;
const adr = s => s.adr ? `<p class="ad">${esc(s.adr)}</p>` : '', shutBox = s => s.shut ? `<p class="warn">${tx`Vorübergehend geschlossen.`} ${tx`Ladekurs plant diese Station nicht von selbst ein.`}</p>` : '';
const ringW = r => r < 4 ? 1.5 : r < 6 ? 2.2 : r < 8 ? 3 : 3.6;
const Pin = L.CircleMarker.extend({ _updatePath() {
  if (!this._renderer._drawing || this._empty()) return; const c = this._renderer._ctx, p = this._point, o = this.options, r = this._radius, w = ringW(r), g = o.gens;
  const path = q => { c.beginPath(); if (o.diamond) { q *= 1.3; c.moveTo(p.x, p.y - q); c.lineTo(p.x + q, p.y); c.lineTo(p.x, p.y + q); c.lineTo(p.x - q, p.y); c.closePath(); } else c.arc(p.x, p.y, q, 0, 2 * Math.PI); };
  const fill = (q, col) => { path(q); c.fillStyle = col; c.fill(); };
  c.globalAlpha = 1; if (!g.length && !o.soon) { fill(r + 1.2, LINE); fill(r, o.fillColor); return; }
  if (!o.soon) fill(r + w + .9, LINE);
  if (o.soon) {
    const q = r + 1; c.lineCap = 'butt'; if (o.soon === 1) { fill(q + 1.6, '#fff'); fill(q + .4, SOON); return; }
    fill(q + 1.4, '#fff'); c.setLineDash([q * Math.PI / 5, q * Math.PI / 5]); path(q); c.lineWidth = r > 4 ? 2.6 : 2.2; c.strokeStyle = SOON; c.stroke(); c.setLineDash([]); return;
  }
  g.forEach((v, i) => { if (g.length > 1) { const a = k => k / g.length * 2 * Math.PI - Math.PI / 2; c.save(); c.beginPath(); c.moveTo(p.x, p.y); c.arc(p.x, p.y, 40, a(i), a(i + 1)); c.closePath(); c.clip(); } fill(r + w, GEN[v]); if (g.length > 1) c.restore(); });
  if (r > 4) fill(r + .7, LINE); fill(r, o.fillColor);
} });
const groups = { fix: L.layerGroup().addTo(map), var: L.layerGroup().addTo(map) }, trip = L.layerGroup().addTo(map), counts = L.layerGroup().addTo(map);
const rad = () => { const z = map.getZoom(); return z < 6 ? 2.9 : z < 8 ? 4.4 : z < 10 ? 6.2 : 8; };
function markers() {
  const col = { fix: css('--fix'), var: css('--var') }, r = rad(); groups.fix.clearLayers(); groups.var.clearLayers();
  const cnt = { fix: 0, var: 0 }; for (const s of sites) { s.mk = null; if (!genOk(s)) continue; const v = K.isVar(s), k = v ? 'var' : 'fix'; cnt[k]++; const m = new Pin([s.a, s.o], { renderer: canvas, radius: r, weight: 8, fillColor: s.shut ? SHUT : col[k], diamond: v, gens: gens(s) }); m.bindPopup(() => popup(s)); m.addTo(groups[k]); s.mk = m; }
  $('n-var').textContent = nf(cnt.var); $('n-fix').textContent = nf(cnt.fix); drawSoon();
}
map.on('zoomend', () => { const r = rad(); for (const s of sites) s.mk?.setRadius(r); soonL.eachLayer(m => m.setRadius(soonR(r))); });
map.on('moveend', labels);
function labels() { counts.clearLayers(); if (!live || map.getZoom() < 8) return; const b = map.getBounds(); let n = 0;
  for (const s of sites) { const l = live[s.id]; if (!l || !genOk(s) || !b.contains([s.a, s.o]) || !$(K.isVar(s) ? 'k-var' : 'k-fix').checked || n++ > 150) continue; L.marker([s.a, s.o], { interactive: false, icon: L.divIcon({ className: l.lag > .5 ? 'cnt old' : 'cnt', html: l.f + '/' + l.t, iconSize: [40, 20], iconAnchor: [-9, 10] }) }).addTo(counts); } }
for (const k of ['fix', 'var']) $('k-' + k).onchange = e => { e.target.checked ? groups[k].addTo(map) : groups[k].remove(); labels(); };

// Kommende Standorte: eigene Ebene, in der Legende einschaltbar
const soonR = r => Math.max(4, r * .95), soonIcon = k => `<svg class="si" viewBox="0 0 20 20" aria-hidden="true">${k === 1 ? `<circle cx="10" cy="10" r="8" fill="${SOON}"/>` : `<circle cx="10" cy="10" r="7.6" fill="#fff" stroke="${SOON}" stroke-width="3.4" pathLength="10" stroke-dasharray="1 1"/>`}</svg>`;
let soon = []; const soonL = L.layerGroup(), soonName = k => k === 1 ? tx`Im Bau` : k === 2 ? tx`Genehmigt` : tx`Geplant`;
const since2 = d => d < 60 ? tx`seit etwa ${nf(Math.max(1, d))} Tagen` : tx`seit etwa ${nf(Math.round(d / 30))} Monaten`;
function drawSoon() { soonL.clearLayers(); const r = soonR(rad()); for (const x of [...soon].sort((a, b) => b[3] - a[3])) new Pin([x[0], x[1]], { renderer: canvas, radius: r, weight: 8, soon: x[3], gens: [] }).bindPopup(() => soonPop(x)).addTo(soonL); $('k-new').checked && soon.length ? soonL.addTo(map) : soonL.remove(); }
const soonPop = x => { const g = [2, 3, 4].filter((_, i) => x[5 + i]); return `<div class="pop"><b>${esc(x[2])}</b><p class="tag">${soonIcon(x[3])}<b>${soonName(x[3])}</b> ${since2(x[9])}</p>${x[4] ? `<p>${tx`${x[4]} Säulen vorgesehen`}${g.length ? ', ' + g.map(v => 'V' + v).join(' + ') : ''}</p>` : ''}${x[8] ? `<p>${esc(x[8])}</p>` : ''}<p>${x[10] ? tx`Voraussichtlich für alle Marken.` : ''} ${tx`Hier kannst du noch nicht laden.`}</p></div>`; };
$('k-new').onchange = () => { try { localStorage.setItem('ladekurs-neu', $('k-new').checked ? '1' : ''); } catch {} drawSoon(); };
try { $('k-new').checked = !!localStorage.getItem('ladekurs-neu'); } catch {}
// Legende: Knopf auf der Karte, bleibt so wie zuletzt eingestellt
const Leg = L.Control.extend({ options: { position: 'topright' }, onAdd() { const b = L.DomUtil.create('button', 'lgb'); b.id = 'lg-b'; b.type = 'button'; b.setAttribute('aria-controls', 'lg'); b.innerHTML = `<i>${[2, 3, 4].map(v => ringIcon([v])).join('')}</i><span id="lg-n">${tx`Legende`}</span>`; L.DomEvent.disableClickPropagation(b); b.onclick = () => legend($('lg').hidden, true); return b; } });
map.addControl(new Leg());
function legend(on, keep) { $('lg').hidden = !on; $('lg-b').setAttribute('aria-expanded', !!on); if (keep) try { localStorage.setItem('ladekurs-legende', on ? '1' : ''); } catch {} }
$('lg-x').onclick = () => { legend(false, true); $('lg-b').focus(); };
{ let on = ''; try { on = localStorage.getItem('ladekurs-legende'); } catch {} legend(!!on); }
// Auswahl der Versionen: gilt für Karte und Planung, mindestens eine bleibt an. Der Knopf zeigt, wenn etwas ausgeblendet ist
function genBtn() { const v = $('gen').value; $('lg-n').textContent = v ? [...v].map(x => 'V' + x).join(', ') : tx`Legende`; $('lg-b').classList.toggle('flt', !!v); }
$('lg-l').addEventListener('change', e => {
  if (!e.target.dataset.gen) return; const b = [...$('lg-l').querySelectorAll('[data-gen]')], on = b.filter(x => x.checked).map(x => x.dataset.gen).join('');
  if (!on) { e.target.checked = true; return; } $('gen').value = on === '234' ? '' : on; genBtn(); $('gen').dispatchEvent(new Event('change', { bubbles: true }));
});
function drawLegend() {
  const n = [0, 0, 0, 0, 0]; let z = 0; for (const s of sites) { if (s.shut) z++; const g = gens(s); n[!g.length ? 4 : g.length > 1 ? 3 : g[0] - 2]++; }
  const row = (icon, name, more, k, box = '') => { const t = box ? 'label' : 'div'; return `<li><${t}>${box}${icon}<span><b>${name}</b> <i>${nf(k)}</i><small>${more}</small></span></${t}></li>`; }, on = $('gen').value || '234', pick = v => `<input type="checkbox" data-gen="${v}" ${on.includes(v) ? 'checked' : ''}>`;
  $('lg-l').innerHTML = row(ringIcon([2]), 'V2', tx`bis ${150} kW`, n[0], pick(2)) + row(ringIcon([3]), 'V3', tx`bis ${250} kW`, n[1], pick(3)) + row(ringIcon([4]), 'V4', tx`250 bis 500 kW`, n[2], pick(4)) + row(ringIcon([3, 4]), tx`Gemischt`, tx`mehrere Farben`, n[3]) + (n[4] ? row('<span class="rg no"></span>', tx`Unbekannt`, tx`ohne Ring`, n[4]) : '') + (z ? row('<span class="rg zu"></span>', tx`Geschlossen`, tx`grau`, z) : '');
  genBtn();
  $('k-new').disabled = !soon.length; $('new-m').innerHTML = soon.length ? `<span>${soonIcon(1)}${tx`${nf(soon.filter(x => x[3] === 1).length)} im Bau`}</span><span>${soonIcon(2)}${tx`${nf(soon.filter(x => x[3] > 1).length)} geplant`}</span>` : server ? tx`Wird geladen …` : offline ? tx`Dafür brauchst du eine Internetverbindung.` : tx`In der Demo nicht verfügbar, nur in der Online-Version.`;
}

const sym = { EUR: '€', CHF: 'CHF', GBP: '£' }, unit = s => (sym[s.cur] || s.cur) + (s.u === 'min' ? '/min' : '/kWh');
const price = (s, r) => s.u === 'min' ? cash(r[1], s.cur) + '–' + cash(r[r.length - 1], s.cur) + '/min' : cash(r[1], s.cur) + '/kWh';
const title = s => s.n.replace(/, [A-Z][A-Za-z ]+?(?= - |$)/, '').replace(' - ', ', ') + ' (' + s.c + ')';
const links = s => `<a class="x" href="${esc('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Tesla Supercharger ' + s.n))}" target="_blank" rel="noopener">${tx`Live in Google Maps`}</a>` + `<a class="x" href="https://www.tesla.com/${{ de: 'de_de', en: 'en_gb', fr: 'fr_fr', nl: 'nl_nl' }[lang]}/findus?bounds=${[s.a + .01, s.o + .015, s.a - .01, s.o - .015].map(x => x.toFixed(4)).join(',')}" target="_blank" rel="noopener">${tx`Preis bei Tesla`}</a>`;
const nowRate = s => { const d = new Date(); return K.rateAt(s, $('tar').value, K.localHour(s, d.getHours() + d.getMinutes() / 60, 0, tz0())); };
const hh = h => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.round(h % 1 * 60)).padStart(2, '0');
function liveText(s) {
  const l = live?.[s.id]; if (!l) return server ? `<span class="m">${s.c === 'DE' || s.c === 'BE' ? tx`Gerade keine Live-Meldung` : tx`Für dieses Land gibt es keine offene Live-Quelle`}</span>` : '';
  if (l.lag > .5) return `<span class="m">${tx`Zuletzt gemeldet: ${l.f} von ${l.t} frei. Die Meldung ist ${dur(l.lag)} alt.`}</span>`;
  return `<span class="free${l.f ? '' : ' none'}">${tx`${l.f} von ${l.t} frei`}</span>${l.x ? ', ' + tx`${l.x} außer Betrieb` : ''}`;
}
// Marke wie auf der Karte: Form und Füllung = Tarif, Ring = Version
function markIcon(s) {
  const g = gens(s), v = K.isVar(s), d = v ? 'M15 3L27 15L15 27L3 15Z' : 'M15 4A11 11 0 0 1 15 26A11 11 0 0 1 15 4Z', seg = 100 / (g.length || 1);
  return `<svg class="mk" viewBox="0 0 30 30" aria-hidden="true"><path d="${d}" fill="${s.shut ? SHUT : v ? 'var(--var)' : 'var(--fix)'}" stroke="${LINE}" stroke-width="6" stroke-linejoin="${v ? 'miter' : 'round'}"/>${g.map((x, i) => `<path d="${d}" fill="none" pathLength="100" stroke="${GEN[x]}" stroke-width="4"${g.length > 1 ? ` stroke-dasharray="${seg} ${100 - seg}" stroke-dashoffset="${-i * seg}"` : ''}/>`).join('')}</svg>`;
}
// Eine Zeile: frei, gesamt und Leistung
function freeLine(s) {
  const l = live?.[s.id], kw = tx`bis ${s.k} kW`; if (!l) return `${tx`${s.s} Säulen, bis ${s.k} kW`}${server ? `<span class="m">, ${tx`nicht live`}</span>` : ''}`;
  if (l.lag > .5) return `<span class="m">${tx`${l.f} von ${l.t} frei vor ${dur(l.lag)}`}</span>, ${kw}`;
  return `<span class="free${l.f ? '' : ' none'}">${tx`${l.f} von ${l.t} frei`}</span>${l.x ? ', ' + tx`${l.x} außer Betrieb` : ''}, ${kw}`;
}
// Preisdiagramm: unter jedem Block sein Preis, darunter die Uhrzeiten, zu denen er wechselt. Beschriftungen rücken auseinander statt sich zu überdecken
const BARW = 270;
function spread(L, gap) { let x = 0; for (const q of L) { q.x = Math.max(x, Math.min(BARW - q.w, q.c - q.w / 2)); x = q.x + q.w + gap; } x = BARW; for (const q of [...L].reverse()) { q.x = Math.max(0, Math.min(q.x, x - q.w)); x = q.x - gap; } return L; }
function priceBars(s, tar, h) {
  const B = s[tar], v = K.isVar(s), hi = Math.max(...B.map(b => b[1])), end = i => i + 1 < B.length ? B[i + 1][0] : 24, on = B.findIndex((b, i) => h >= b[0] && h < end(i)), X = t => t / 24 * BARW, at = q => `style="left:${q.x.toFixed(1)}px;width:${q.w}px"`;
  const lab = B.map((b, i) => { const t = nf(b[1], 2); return { t, w: t.length * 8 + 2, c: (X(b[0]) + X(end(i))) / 2, on: i === on }; });
  // Wird es eng, entfällt der letzte Preis, wenn er derselbe ist wie der erste (die Nacht geht über Mitternacht weiter)
  let P = spread(lab, 3); if (P.length > 2 && B[0][1] === B[B.length - 1][1] && P.some(q => Math.abs(q.x - Math.max(0, Math.min(BARW - q.w, q.c - q.w / 2))) > 2)) { P = spread(lab.slice(0, -1), 3); if (on === B.length - 1) P[0].on = true; }
  const T = spread([...B.map(b => b[0]), 24].filter((t, i, a) => t !== 24 || a[i - 1] < 22).map(t => ({ t: t % 1 ? hh(t) : String(t), w: t % 1 ? 34 : t < 10 ? 9 : 17, c: X(t) })), 2);
  return `<div class="pv" role="img" aria-label="${tx`Preise`}: ${B.map(b => tx`ab ${hh(b[0])}` + ' ' + nf(b[1], 2)).join(', ')} ${unit(s)}"><div class="bars ${v ? 'v' : ''}">${[...Array(24)].map((_, i) => `<i class="${i === Math.floor(h) ? 'now' : ''}${B.some(b => b[0] === i && i) ? ' st' : ''}" style="height:${K.rateAt(s, tar, i)[1] / hi * 100}%"></i>`).join('')}</div><div class="pr">${P.map(q => `<b class="${q.on ? 'on' : ''}" ${at(q)}>${q.t}</b>`).join('')}</div><div class="tm">${T.map(q => `<span ${at(q)}>${q.t}</span>`).join('')}</div></div>`;
}
const inMine = (s, r) => { const c = $('cur').value; if (s.cur === c || !fx[s.cur] || !fx[c]) return ''; const t = v => cash(v / fx[s.cur] * fx[c], c); return `<span class="mine">≈ ${s.u === 'min' ? t(r[1]) + '–' + t(r[r.length - 1]) : t(r[1])}</span>`; };
function popup(s) {
  const tar = $('tar').value, d = new Date(), h = K.localHour(s, d.getHours() + d.getMinutes() / 60, 0, tz0()), v = K.isVar(s), now = K.rateAt(s, tar, h);
  return `<div class="pop"><b>${esc(title(s))}</b>${adr(s)}${shutBox(s)}<p class="tag">${markIcon(s)}<span><b>${genText(s)}</b>, ${v ? tx`variabler Tarif` : tx`fester Tarif`}</span></p><p>${freeLine(s)}</p><p class="now1">${tx`Jetzt <b>${price(s, now)}</b>`} ${inMine(s, now)}</p>
  <div class="pb"><button type="button" data-wave="${esc(s.id)}">${tx`Reichweite`}</button>${pins.has(s.id) || last?.p.ok && last.p.stops.some(q => q.s === s) ? `<button type="button" data-skip="${esc(s.id)}">${tx`Aus Route löschen`}</button>` : `<button type="button" data-pin="${esc(s.id)}">${tx`Zur Route hinzufügen`}</button>`}</div>
  ${priceBars(s, tar, h)}
  <p>${links(s)}</p></div>`;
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
const tz0 = (ms = Date.now()) => { const m = new Date(ms), de = +new Intl.DateTimeFormat('en', { timeZone: 'Europe/Berlin', hour: 'numeric', hourCycle: 'h23' }).format(m) - m.getHours(); return -((de + 36) % 24 - 12) || 0; };
const legs = new Map();
// Der Wetterdienst erlaubt 600 Punkte pro Minute. Höhen ändern sich nicht, also am Gerät merken; nach einem Ausfall eine Minute Pause
let meteoOff = { ele: 0, wx: 0 }, meteoTry = 0, meteoWhy = '';
// Gemerkte Höhen: höchstens 20 Teilstrecken, jede fliegt 14 Tage nach der letzten Nutzung raus. Strecken ab einem Gerätestandort bleiben nur im Arbeitsspeicher.
const ELE = 'ladekurs-hoehen', secret = new Set(); let eleOld = {};
function tidyEle() { const old = Date.now() - 14 * 864e5, all = Object.entries(eleOld).filter(([, v]) => v?.t > old && Array.isArray(v.z)).sort((a, b) => b[1].t - a[1].t).slice(0, 20); eleOld = Object.fromEntries(all); }
function saveEle() { tidyEle(); try { const c = Object.entries(eleOld).filter(([k]) => ![...secret].some(g => k.includes(g))); if (c.length) localStorage.setItem(ELE, JSON.stringify(Object.fromEntries(c))); else localStorage.removeItem(ELE); } catch {} }
try { localStorage.removeItem('ladekurs-hoehe'); eleOld = JSON.parse(localStorage.getItem(ELE)) || {}; saveEle(); } catch {}
function keepEle(k, z) { eleOld[k] = { z, t: Date.now() }; saveEle(); }
function meteoFail(what, e) { meteoWhy = e?.limit || ''; if (Date.now() < meteoOff[what]) return; meteoOff[what] = Date.now() + 6e4; if (meteoTry++ < 2) setTimeout(() => { if (Date.now() > meteoOff[what]) reMeteo(); }, 62e3); }
function reMeteo() { meteoOff = { ele: 0, wx: 0 }; raws.clear(); return calc(); }
// Erst Geländekacheln (ohne Limit), nur zur Not der Wetterdienst
let eleFrom = '';
async function heights(q) {
  try { const t = await Terrain.heights(q); eleFrom = t.name; return t.z; } catch {}
  const z = []; for (let i = 0; i < q.length; i += 100) z.push(...await call('elevation', 'pts=' + q.slice(i, i + 100).map(x => x.a.toFixed(4) + ',' + x.o.toFixed(4)).join(';'))); eleFrom = 'Open-Meteo'; return z;
}
async function leg(a, b) {
  const k = [...a, ...b].join(); if (legs.has(k)) return legs.get(k);
  let r = null, rough = !server;
  if (server) try { r = await call('route', `from=${a}&to=${b}`); } catch {}
  if (!r) { rough = true; r = K.route(graph, a, b); }
  if (!r) return null; if (legs.size > 80) legs.clear(); r = { ...r, rough };
  if (server && !rough) {
    let z = eleOld[k]?.z; if (z && Date.now() - eleOld[k].t > 36e5) { eleOld[k].t = Date.now(); saveEle(); }
    if (!z && Date.now() > meteoOff.ele) try { z = await heights(K.samples(r)); keepEle(k, z.map(Math.round)); } catch (e) { z = null; meteoFail('ele', e); }
    const q = z && K.samples(r); if (z && q.length === z.length) r.ele = K.road(q, z); else r.noEle = true;
  }
  if (rough === !server && !r.noEle) legs.set(k, r); return r;
}
// Route über Zwischenstationen; list = Supercharger in Fahrtrichtung
const raws = new Map();
async function through(list, A, B) {
  const pts = [[A.a, A.o], ...list.map(s => [s.a, s.o]), [B.a, B.o]], key = pts.join(';') + server, out = []; if (raws.has(key)) return raws.get(key);
  for (let i = 1; i < pts.length; i++) { const l = await leg(pts[i - 1], pts[i]); if (!l) return null; out.push(l); }
  const r = { ...K.join(out), rough: out.some(l => l.rough), via: list }; if (raws.size > 40) raws.clear(); if (!out.some(l => l.noEle)) raws.set(key, r); return r;
}
// Wettervorhersage entlang der Route, für alle Abfahrten eines Tages um ms
const iso = ms => new Date(ms).toISOString().slice(0, 13) + ':00';
async function weather(r, ms) {
  if (!server || $('temp').value !== 'auto') return null; const H = 36e5, need = [Math.max(ms - 12 * H, Date.now() - H), ms + (26 + r.h[r.h.length - 1] * 1.8) * H];
  if (r.wx && r.wx.t0 <= need[0] + H && r.wx.end >= Math.min(need[1], Date.now() + 14.5 * 24 * H) - H) return r.wx.end > ms + r.h[r.h.length - 1] * 1.3 * H ? r.wx : null;
  const end = Math.min(need[1], Date.now() + 14.5 * 24 * H); if (end < ms + r.h[r.h.length - 1] * 1.3 * H) { r.why = 'far'; return null; } r.why = 'fail'; if (Date.now() < meteoOff.wx) return null;
  const len = r.km[r.km.length - 1], n = Math.max(2, Math.min(24, Math.ceil(len / 45))), at = []; let i = 0;
  for (let k = 0; k < n; k++) { const t = len * k / (n - 1); while (i < r.km.length - 1 && r.km[i] < t) i++; at.push({ km: r.km[i], a: r.p[i][0], o: r.p[i][1] }); }
  try { const w = await call('weather', `pts=${at.map(x => x.a.toFixed(2) + ',' + x.o.toFixed(2)).join(';')}&from=${iso(need[0])}&to=${iso(end)}`); if (w.some(x => x.T.some(v => v == null))) return null; r.wx = { t0: Math.floor(need[0] / H) * H, end, at: at.map((x, k) => ({ ...x, ...w[k] })) }; r.why = ''; meteoTry = 0; return r.wx; } catch (e) { meteoFail('wx', e); return null; }
}
const byRoute = (rt, list) => list.map(s => { let b = 1e9, k = 0; rt.p.forEach((q, i) => { const d = K.dist(q, [s.a, s.o]); if (d < b) { b = d; k = i; } }); return [k, s]; }).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const site = id => sites.find(s => s.id === id);
// Vorgaben für den Planer aus dem Formular
function rules(ms, start, arrive, x = {}) {
  const m = new Date(ms), goal = $('goal').value;
  return { start, reserve: num('reserve'), arrive, max: Math.round(num('max') / 5) * 5, tar: $('tar').value, base: m.getHours() + m.getMinutes() / 60, tz0: tz0(ms), fx, vot: { fast: 100, mix: 15, cheap: 2 }[goal], money: goal === 'fast' ? .05 : 1,
    wait: (s, h) => { const l = live?.[s.id]; if (!l || l.lag > .5) return 0; if (l.t && l.x >= l.t) return 9; return !l.f && (ms - Date.now()) / 36e5 + h < .75 ? .25 : 0; }, ...x };
}
// Eine Richtung planen. T = { from, to, ms, start, arrive }
async function compute(d, T, me) {
  const S = side[d], charge = T.bare ? new Map() : S.charge, stop = () => me !== seq, plain = await through([], T.from, T.to); if (stop()) return;
  const must = plain ? byRoute(plain, [...S.pins].map(site).filter(Boolean)) : [], raw = must.length ? await through(must, T.from, T.to) : plain; if (stop()) return;
  if (!raw) return { fail: must.length ? () => tx`Eine hinzugefügte Station ist auf der Straße nicht erreichbar.` : () => tx`Wähle einen anderen Start oder ein anderes Ziel.` };
  const car = { kwh: num('kwh'), use: num('use'), kw: num('kw'), min: +$('mins').value || 0, other: $('brand').value !== 'tesla' }, max = Math.round(num('max') / 5) * 5, manual = $('temp').value === 'auto' ? 1.1 : +$('temp').value;
  const at = (ms, x) => rules(ms, T.start, T.arrive, { ...(T.hi ? { max: 100 } : {}), ...x });
  const all = sites.filter(s => !S.skip.has(s.id) && usable(s)), fixed = all.filter(s => !K.isVar(s)), onlyFix = $('only').value === 'fix', off = +$('off').value;
  const speed = +$('speed').value, set = [...charge.keys()].map(site).filter(s => !S.pins.has(s.id) && usable(s));
  // bare = ohne eingestellte Lademengen, zum Vergleich mit der Automatik
  const solve = (r, wx, pool, km, x, ms, bare) => { const rt = K.energize(r, ms, car.use, wx, manual, speed ? { v: speed, land: lands(r) } : null), hand = bare ? [] : set; return { rt, p: K.plan(rt, [...K.along(rt, pool.filter(s => !S.pins.has(s.id) && !hand.includes(s)), km), ...K.along(rt, hand, 25).map(c => ({ ...c, pin: true })), ...rt.via.map((s, i) => S.pins.has(s.id) ? { s, off: 0, pin: true, ...rt.marks[i] } : null).filter(Boolean)].sort((a, b) => a.km - b.km), car, at(ms, { ...(bare ? { arrive: T.auto, max } : {}), ...x, fix: bare ? null : charge })) }; };
  const widen = async (r, pool, x, only) => { const wx = await weather(r, T.ms); let v; for (const km of only ? [off] : [off, 15, 25]) { if (km < off) continue; v = { ...solve(r, wx, pool, km, x, T.ms), wide: km > off, again: ms => solve(r, wx, pool, km, x, ms).p, auto: () => solve(r, wx, pool, km, x, T.ms, true).p, goal: v => solve(r, wx, pool, km, { ...x, arrive: v, max: 100 }, T.ms).p.ok }; if (v.p.ok) break; } return v; };
  const vars = v => v.p.stops.filter(q => K.isVar(q.s)).length;
  let list = [];
  if (!onlyFix) list = [{ key: 'auto', ...await widen(raw, all) }];
  else {
    const one = await widen(raw, fixed, {}, true);
    if (one.p.ok) list = [{ key: 'auto', ...one }];
    else {
      // Mit festen Tarifen allein geht es nahe der Strecke nicht: so wenige variable Stopps wie möglich, dazu Ausweichrouten
      const few = await widen(raw, all, { penalty: 1000 }); if (few.p.ok) list.push({ key: vars(few) ? 'few' : 'detour', ...few });
      const det = await widen(raw, fixed); if (det.p.ok && list[0]?.key !== 'detour') list.push({ key: 'detour', ...det });
      if (!det.p.ok && !S.pins.size) for (const f of [1.3, 1.5]) {
        const ch = K.chain([T.from.a, T.from.o], [T.to.a, T.to.o], fixed, car, at(T.ms, { temp: few.rt.st.use / car.use }), f); if (!ch?.length) continue;
        const r = await through(ch, T.from, T.to); if (stop()) return; if (!r) continue; let v = await widen(r, fixed); if (!v.p.ok) continue;
        const used = v.p.stops.map(q => q.s); if (used.length < ch.length) { const r2 = await through(used, T.from, T.to); if (stop()) return; const v2 = r2 && await widen(r2, fixed); if (v2?.p.ok && v2.p.h < v.p.h) v = v2; }
        list.push({ key: 'other', ...v }); break;
      }
      if (!list.length) list = [{ key: 'auto', ...few }];
    }
  }
  if (stop()) return; const act = list.find(v => v.key === S.variant) || list[0], t = T.bare ? null : S.touch, mine = !T.bare && S.arrive != null && S.arrive === T.arrive;
  // Mehr Akku am Ziel: erst mit der üblichen Ladegrenze, dann bis 100 %, sonst das höchste Mögliche
  if (!act.p.ok && mine && !T.hi) return compute(d, { ...T, hi: true }, me);
  if (!T.bare) S.touch = null;
  if (!act.p.ok && mine && !t) {
    const want = S.arrive; let lo = Math.min(T.auto, want), hi = want;
    if (!act.goal(lo)) { S.arrive = null; S.note = () => tx`Mit ${pc(want)} am Ziel geht die Route nicht auf. Dort gilt wieder die Automatik.`; return compute(d, { ...T, arrive: T.auto, hi: false }, me); }
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (act.goal(m)) lo = m; else hi = m; }
    S.arrive = lo; { const hand = charge.size; S.note = () => (hand ? tx`${pc(want)} am Ziel sind nicht möglich, weil der letzte Supercharger davor zu weit weg ist oder deine Lademengen nicht reichen.` : tx`${pc(want)} am Ziel sind nicht möglich, weil der letzte Supercharger davor zu weit weg ist.`) + ' ' + tx`Eingestellt sind jetzt ${pc(lo)}, das ist das Maximum.`; }; return compute(d, { ...T, arrive: lo }, me);
  }
  // Reicht die eingestellte Menge nicht, das kleinste mögliche Ladeziel suchen
  if (!act.p.ok && t) {
    const want = S.charge.get(t); let lo = want, hi = 100; S.charge.set(t, hi);
    if (act.again(T.ms).ok) { while (hi - lo > 1) { const m = (lo + hi) >> 1; S.charge.set(t, m); if (act.again(T.ms).ok) hi = m; else lo = m; } S.charge.set(t, hi); S.note = () => tx`${pc(want)} in ${title(site(t))} reichen nicht für die Weiterfahrt. Eingestellt sind jetzt ${pc(hi)}, das ist das Minimum.`; }
    else { S.charge.delete(t); S.note = () => tx`Mit ${pc(want)} in ${title(site(t))} geht die Route nicht auf. Dort gilt wieder die Automatik.`; }
    return compute(d, T, me);
  }
  return { ...T, d, list, key: act.key, dep: new Date(T.ms), car, o: at(T.ms), max, onlyFix, rt: act.rt, p: act.p, wide: act.wide, again: act.again, base: !T.bare && (charge.size || S.arrive != null) && act.p.ok ? act.auto() : null };
}
// Land je Streckenabschnitt für das übliche Tempolimit: nächster Supercharger
function lands(r) { if (r.land) return r.land; const out = []; let next = 0; r.km.forEach((k, i) => { if (k < next) return; next = k + 20; let b = 1e9, c = ''; for (const s of sites) { const d = (s.a - r.p[i][0]) ** 2 + ((s.o - r.p[i][1]) * .65) ** 2; if (d < b) { b = d; c = s.c; } } out.push({ km: k, c }); }); return r.land = out; }
async function calc(fit) {
  try { await work(fit); } catch (e) { console.error(e); $('res').classList.remove('busy'); last = null; best = null; trip.clearLayers(); $('res').innerHTML = `<h2>${tx`Das hat nicht geklappt`}</h2><p>${tx`Die Route konnte nicht berechnet werden. Ändere eine Angabe oder lade die Seite neu.`}</p>`; }
}
async function work(fit) {
  if (!graph) return; const me = ++seq, res = $('res'), slow = setTimeout(() => res.classList.add('busy'), 250);
  const ms = +new Date($('dep').value || Date.now()), arr = num('arrive'), stay = num('stay');
  // bare: alles automatisch, zum Vergleich
  const run = async bare => {
    let A, B; const own = d => bare ? null : side[d].arrive, a0 = own('out') ?? arr;
    for (const a of round() && !stay ? [...new Set([a0, 20, 30, 40, 50, 60, 70])].filter(x => x >= a0) : [a0]) {
      const x = await compute('out', { from: place.from, to: place.to, ms, start: num('soc'), arrive: a, auto: own('out') == null ? a : arr, bare }, me); if (me !== seq) return;
      if (A && !x.p?.ok) break; A = x; if (!round() || !A.p?.ok) break;
      const land = ms + A.p.h * 36e5, want = +new Date($('rdep').value || land), y = await compute('back', { from: place.to, to: place.from, ms: Math.max(want, land), start: Math.max(stay, A.p.soc), arrive: own('back') ?? arr, auto: arr, bare }, me); if (me !== seq) return;
      B = y; B.late = land > want + 6e4; B.min = land; if (!B.p || B.p.ok) break;
    }
    return { A, B };
  };
  const real = await run(false); if (!real) return clearTimeout(slow); const { A, B } = real; let auto = null;
  if (round() && A?.p?.ok && B?.p?.ok && ['out', 'back'].some(d => side[d].charge.size || side[d].arrive != null)) { const z = await run(true); if (!z) return clearTimeout(slow); if (z.A?.p?.ok && z.B?.p?.ok) auto = z.A.p.eur + z.B.p.eur; }
  clearTimeout(slow); res.classList.remove('busy'); trips = { out: A, back: B, auto }; if (dir === 'back' && !B) aim('out');
  if (A.rt?.wx) { autoF = A.rt.st.f; range(); }
  show(fit);
}
function show(fit) {
  const t = trips[dir]; trip.clearLayers(); stage = 0;
  if (!t || t.fail) { last = null; $('res').innerHTML = `${tabs()}<h2>${tx`Keine Straßenverbindung gefunden`}</h2><p>${t?.fail?.() || ''}</p>${changes()}`; return; }
  last = t; draw(fit); render(); follow();
}
// Hin- und Rückfahrt: Summe und Umschalter
function tabs() {
  const { out: A, back: B } = trips; if (!round() || !A?.p?.ok || !B?.p) return ''; const cu = $('cur').value, m = e => cash(e * fx[cu], cu);
  const kwh = num('kwh'), stay = num('stay'), at = stay > A.p.soc ? (stay - A.p.soc) / 100 * kwh / .9 * num('stayp') / fx[cu] : 0, home = B.p.ok ? Math.max(0, A.start - B.p.soc) / 100 * kwh / .9 * num('home') / fx[cu] : 0, sum = A.p.eur + (B.p.ok ? B.p.eur : 0) + at + home;
  const btn = (d, t, x) => `<button type="button" data-dir="${d}" aria-pressed="${dir === d}"><b>${t}</b><span>${x.p.ok ? `${m(x.p.eur)}, ${dur(x.p.h)}` : tx`nicht erreichbar`}</span></button>`;
  return `<div class="rt"><p class="m">${tx`${esc(place.from.n)} und ${esc(place.to.n)}, hin und zurück`}</p>${B.p.ok ? `<p class="big">${m(sum)}</p><p class="m">${tx`${m(A.p.eur + B.p.eur)} Supercharger`}${at ? ', ' + tx`${m(at)} Laden am Ziel` : ''}${home ? ', ' + tx`${m(home)} Strom von zu Hause` : ''}</p>` : ''}
  ${B.p.ok && side.out.arrive == null && A.arrive > num('arrive') ? `<p class="m">${tx`Die Hinfahrt kommt mit ${pc(A.p.soc)} an, damit du auf der Rückfahrt den ersten Supercharger erreichst.`}</p>` : ''}${B.late ? `<p class="warn">${tx`Deine Rückfahrt lag vor der Ankunft. Gerechnet ist sie ab ${clock(B.dep)}.`}</p>` : ''}
  <div class="two">${btn('out', tx`Hinfahrt`, A)}${btn('back', tx`Rückfahrt`, B)}</div></div>`;
}
// Beste Abfahrtszeit: jede Stunde eines Tages durchrechnen
let best = null;
async function findBest() {
  const L = last, box = $('best'), H = 36e5, floor = Math.max(Date.now() - 3e5, L.d === 'back' ? L.min : 0), lo = Math.max(-12, Math.ceil((floor - L.ms) / H)), rows = [];
  for (let k = lo; k <= lo + 24; k++) { box.innerHTML = `<p class="m">${tx`Rechne Abfahrt ${rows.length + 1} von 25 …`}</p>`; await new Promise(r => setTimeout(r)); if (last !== L) return; const ms = L.ms + k * H, p = k ? L.again(ms) : L.p; rows.push({ ms, ok: p.ok, eur: p.eur, h: p.h, n: p.stops?.length }); }
  const ok = rows.filter(r => r.ok); if (!ok.length) { box.innerHTML = `<p class="m">${tx`In den nächsten 24 Stunden geht die Route mit diesen Werten nicht auf.`}</p>`; return; }
  const min = ok.reduce((a, b) => b.eur < a.eur - .005 ? b : a); best = { L, rows, min, pick: min, now: rows.find(r => r.ms === L.ms) || { ms: L.ms, eur: L.p.eur, h: L.p.h, past: true } }; drawBest();
}
function drawBest() {
  const { rows, min, pick, now } = best, cu = $('cur').value, m = e => cash(e * fx[cu], cu), hi = Math.max(...rows.map(r => r.eur || 0)), t = ms => new Date(ms).toLocaleDateString(LOC[lang], { weekday: 'short' }) + ' ' + clock(new Date(ms)), diff = now.eur - pick.eur;
  $('best').innerHTML = `<p>${pick === min ? `<b>${tx`Am günstigsten: ${t(min.ms)}`}</b>` : `<b>${tx`Abfahrt ${t(pick.ms)}`}</b>`}<br>${tx`${m(pick.eur)} an den Superchargern, ${dur(pick.h)} unterwegs.`} ${pick === now ? tx`Das ist deine jetzige Abfahrt.` : Math.abs(diff) < .5 ? tx`Preislich fast gleich wie deine jetzige Abfahrt.` : diff > 0 ? tx`Das sind ${m(diff)} weniger als um ${clock(new Date(now.ms))}.` : tx`Das sind ${m(-diff)} mehr als um ${clock(new Date(now.ms))}.`}</p>
  <div class="hrs" role="group" aria-label="${tx`Kosten je Abfahrtsstunde`}">${rows.map((r, i) => `<button type="button" data-hr="${i}" ${r.ok ? '' : 'disabled'} class="${r === min ? 'min' : r === now ? 'now' : ''}" aria-pressed="${r === pick}" aria-label="${t(r.ms)}, ${r.ok ? m(r.eur) : tx`nicht erreichbar`}"><i style="height:${r.ok ? Math.max(6, r.eur / (hi || 1) * 100) : 0}%"></i></button>`).join('')}</div>
  <div class="ax"><span>${t(rows[0].ms)}</span><span>${t(rows[12].ms)}</span><span>${t(rows[24].ms)}</span></div><p class="m">${now.past ? tx`Grün ist die günstigste Abfahrt. Tippe auf einen Balken zum Vergleichen. Stau ist nicht eingerechnet.` : tx`Grün ist die günstigste, schwarz deine jetzige Abfahrt. Tippe auf einen Balken zum Vergleichen. Stau ist nicht eingerechnet.`}</p>${pick === now ? '' : `<button type="button" class="go" data-take>${tx`Abfahrt ${t(pick.ms)} übernehmen`}</button>`}`;
}
function draw(fit) {
  const { rt, p, list } = last; trip.clearLayers();
  for (const v of list) if (v.rt !== rt) L.polyline(v.rt.p, { color: '#7b8490', weight: 5, opacity: .75 }).on('click', () => choose(v.key)).bindTooltip(tx`Andere Variante`, { sticky: true }).addTo(trip);
  L.polyline(rt.p, { color: '#fff', weight: 9, opacity: .9, interactive: false }).addTo(trip); L.polyline(rt.p, { color: '#e6261f', weight: 5.5, interactive: false }).addTo(trip);
  for (const [q, w] of [[rt.p[0], 'from'], [rt.p[rt.p.length - 1], 'to']]) L.marker(q, { zIndexOffset: 900, title: last[w].n, icon: L.divIcon({ className: 'endp', html: '<i class="end"></i>', iconSize: [36, 36] }) }).bindPopup(() => `<div class="pop"><b>${esc(last[w].n)}</b><p>${w === 'from' ? tx`Start` : tx`Ziel`}${last.p.ok ? `: ${tx`${pc(w === 'from' ? last.o.start : last.p.soc)} Akku`}` : ''}</p><div class="pb"><button type="button" data-range="${w}">${tx`Reichweite`}</button></div></div>`).addTo(trip);
  if (p.ok) p.stops.forEach((s, i) => L.marker([s.s.a, s.s.o], { zIndexOffset: 1000, title: title(s.s), icon: L.divIcon({ className: 'num', html: i + 1, iconSize: [30, 30] }) }).bindPopup(() => popup(s.s)).addTo(trip));
  if (fit) { views.top = views.side = null; fitTrip(); }
}
function choose(key) { const v = last.list.find(v => v.key === key); if (!v) return; side[dir].variant = key; if (side[dir].charge.size || side[dir].arrive != null || round() && dir === 'out') return calc(true); Object.assign(last, { key, rt: v.rt, p: v.p, wide: v.wide, again: v.again }); show(true); }
// Leiste: Varianten bei „nur fester Tarif“
function variants() {
  const { list, onlyFix, key } = last, cu = $('cur').value; if (!onlyFix || !last.p.ok || list.length === 1 && key === 'auto') return '';
  const n = v => v.p.stops.filter(q => K.isVar(q.s)).length, few = list.find(v => v.key === 'few'), name = v => v.key === 'few' ? one(n(v)) ? tx`${n(v)} variabler Stopp` : tx`${n(v)} variable Stopps` : v.key === 'detour' ? tx`Nur fest, mit Umweg` : tx`Nur fest, andere Route`;
  const alt = list.length > 1 ? tx`Hier kannst du jederzeit wechseln:` : few ? tx`Eine Route nur mit festen Tarifen gibt es mit diesen Werten nicht.` : '';
  return `<div class="vars"><p>${few ? tx`Auf der direkten Strecke reichen feste Tarife nicht.` + (key !== 'few' ? '' : ' ' + (one(n(few)) ? tx`Dieser Plan nutzt deshalb ${n(few)} Station mit variablem Tarif.` : tx`Dieser Plan nutzt deshalb ${n(few)} Stationen mit variablem Tarif.`)) : tx`Feste Tarife reichen nur mit einem größeren Umweg.`} ${alt}</p>${list.length > 1 ? `<div>${list.map(v => `<button type="button" data-var="${v.key}" aria-pressed="${v.key === key}"><b>${name(v)}</b><span>${cash(v.p.eur * fx[cu], cu)}, ${dur(v.p.h)}, ${nf(v.p.km)} km</span></button>`).join('')}</div>` : ''}</div>`;
}
// Eigene Änderungen an der Route
function changes() {
  const chip = (id, act, t) => `<button type="button" data-${act}="${esc(id)}">${esc(t)}</button>`, s = [...pins].map(site).filter(Boolean), d = [...skip].map(site).filter(Boolean);
  return `<div class="chg"><h2>${tx`Stationen`}</h2>${s.length ? `<p class="m">${tx`Von dir hinzugefügt, antippen zum Entfernen`}</p><div>${s.map(x => chip(x.id, 'unpin', '✕ ' + title(x))).join('')}</div>` : ''}${d.length ? `<p class="m">${tx`Gelöscht, antippen zum Zurückholen`}</p><div>${d.map(x => chip(x.id, 'unskip', '↩ ' + title(x))).join('')}</div>` : ''}
  <label for="add">${tx`Station hinzufügen`}</label><input id="add" type="search" placeholder="${tx`Ort des Superchargers`}" autocomplete="off"><div id="add-l"></div></div>`;
}
function addList() {
  const q = $('add').value.trim(), a = norm(q), b = norm2(q); if (q.length < 2) { $('add-l').innerHTML = ''; return; }
  const near = x => last ? Math.min(...last.rt.p.filter((_, i) => i % 10 === 0).map(p => K.dist(p, [x.a, x.o]))) : 0;
  const hit = sites.filter(x => !pins.has(x.id) && (norm(x.n).includes(a) || norm2(x.n).includes(b))).slice(0, 40).map(x => [near(x), x]).sort((x, y) => x[0] - y[0]).slice(0, 6);
  $('add-l').innerHTML = hit.map(([d, x]) => row(x, 'data-pin="' + esc(x.id) + '"', d < 1 ? tx`an der Route` : tx`rund ${nf(d)} km von der Route`)).join('') || `<p class="m">${tx`Kein Supercharger mit diesem Namen in der Liste.`}</p>`;
}
const row = (x, attr, note, r = nowRate(x)) => `<button type="button" class="alt" ${attr}><span class="i ${K.isVar(x) ? 'v' : ''}"></span><span><b>${esc(title(x))}</b><small>${note}, ${genText(x)}${x.shut ? ', ' + tx`vorübergehend geschlossen` : ''}</small></span><span>${price(x, r)}</span></button>`;
// Andere Stationen in der Nähe eines Stopps
function others(id) {
  const { rt, p, o } = last, q = p.stops.find(q => q.s.id === id), used = new Set(p.stops.map(q => q.s.id)); if (!q) return '';
  const c = K.along(rt, sites.filter(x => !used.has(x.id) && !skip.has(x.id) && usable(x)), 15).map(x => ({ ...x, d: x.km - q.pos })).filter(x => Math.abs(x.d) < 120).sort((a, b) => Math.abs(a.d) + a.off * 4 - Math.abs(b.d) - b.off * 4).slice(0, 6).sort((a, b) => a.d - b.d);
  return c.map(x => row(x.s, `data-swap="${esc(id)}|${esc(x.s.id)}"`, `${ahead(x.d)}, ${tx`${nf(x.off, 1)} km neben der Route`}`, K.rateAt(x.s, o.tar, q.hr))).join('') || `<p class="m">${tx`In der Nähe liegt keine andere Station.`}</p>`;
}
const money = e => cash(e * fx[$('cur').value], $('cur').value);
const same = d => Math.abs(d) < .05, versus = d => same(d) ? `<b>${tx`gleich viel`}</b>` : d > 0 ? `<b class="plus">${tx`${money(d)} mehr`}</b>` : `<b class="less">${tx`${money(-d)} weniger`}</b>`;
const vsAuto = d => same(d) ? tx`${versus(d)} wie automatisch` : tx`${versus(d)} als automatisch`;
const longer = m => Math.abs(m) < 1 ? tx`gleich schnell` : m > 0 ? tx`${dur(m / 60)} länger` : tx`${dur(-m / 60)} schneller`;
const ahead = d => Math.abs(d) < 1 ? tx`gleiche Stelle` : d < 0 ? tx`${nf(-d)} km früher` : tx`${nf(d)} km später`;
// Vergleich der eigenen Lademengen mit der Automatik
function compare() {
  const { base: b, p } = last, note = side[dir].note?.(); if (!b?.ok) return note ? `<p class="warn">${esc(note)}</p>` : '';
  const dt = Math.round((p.h - b.h) * 60);
  return `${note ? `<p class="warn">${esc(note)}</p>` : ''}<div class="vs"><p>${tx`Mit deinen Einstellungen zahlst du`}</p><p class="v">${versus(p.eur - b.eur)}</p><p>${same(p.eur - b.eur) ? tx`wie mit der Automatik: ${money(p.eur)} statt ${money(b.eur)}.` : tx`als mit der Automatik: ${money(p.eur)} statt ${money(b.eur)}.`} ${tx`Fahrt ${longer(dt)}, Akku am Ziel ${pc(p.soc)} statt ${pc(b.soc)}.`}</p>${trips.auto == null ? '' : `<p>${tx`Hin- und Rückfahrt zusammen: ${versus(trips.out.p.eur + trips.back.p.eur - trips.auto)}.`}</p>`}<button type="button" data-reset="">${tx`Alles automatisch`}</button></div>`;
}
// Akku am Ziel: v = gewünschte Prozent, null = automatisch
const goalNow = () => side[dir].arrive ?? Math.round(last.p.soc);
function setGoal(v) { const S = side[dir]; S.arrive = v == null ? null : Math.max(5, v); S.note = null; return calc(); }
const beyond = v => Math.max(0, (v - num('reserve')) / perKm());
function goalDelta() { const b = last.base; if (side[dir].arrive == null || !b?.ok) return ''; const m = Math.round((last.p.h - b.h) * 60), e = last.p.eur - b.eur; return `${vsAuto(e)}, ${longer(m)}.`; }
function goalText(v) { return `${tx`Damit kommst du ab dem Ziel noch etwa ${nf(beyond(v))} km weit, bis zur Reserve.`} ${v !== goalNow() ? tx`Loslassen, dann wird neu gerechnet.` : goalDelta() || tx`Automatisch berechnet.`}`; }
// Text unter dem Regler; d = Ladeziel, das gerade gezeigt wird
function dose(q, d) {
  const hand = side[dir].charge.has(q.s.id), ref = hand ? last.base?.stops?.find(x => x.s === q.s) : q, c = K.charge(q.s, last.car, q.arr, d, q.rate), eur = c.orig / (fx[q.s.cur] || 1);
  if (!hand && d === q.dep) return tx`Automatisch berechnet. Zieh den Regler, um mehr oder weniger zu laden.`;
  return `${money(eur)}, ${nf(c.h * 60)} min. ${ref ? tx`Hier ${vsAuto(eur - ref.eur)} (${pc(ref.dep)}).` : tx`Die Automatik würde hier nicht laden.`}`;
}
// Sagt, warum Wetter oder Höhe im Diagramm fehlen
function missing(rt) {
  const w = !rt.wx && $('temp').value === 'auto', e = !rt.ele; if (!w && !e) return '';
  if (!server) return `<p class="warn">${offline ? tx`Du bist offline. Wetter und Höhenmeter fehlen deshalb im Plan.` : tx`Das ist die Demo. Wetter und Höhenmeter gibt es nur in der Online-Version.`}</p>`;
  if (w && !e && rt.why === 'far') return `<p class="m">${tx`So weit im Voraus gibt es noch keine Wettervorhersage.`}</p>`;
  const what = w && e ? tx`Wetter und Höhenmeter fehlen gerade.` : w ? tx`Das Wetter fehlt gerade.` : tx`Die Höhenmeter fehlen gerade.`;
  const why = rt.rough ? tx`Der Routendienst antwortet nicht.` : { minutely: tx`Das Limit des Wetterdienstes für diese Minute ist erreicht.`, hourly: tx`Das Limit des Wetterdienstes für diese Stunde ist erreicht.`, daily: tx`Das Tageslimit des Wetterdienstes ist erreicht.`, concurrent: tx`Der Wetterdienst bekommt zu viele Anfragen auf einmal.`, unknown: tx`Das Limit des Wetterdienstes ist erreicht.` }[meteoWhy] || (w ? tx`Der Wetterdienst antwortet nicht.` : tx`Keine der drei Höhenquellen antwortet.`);
  return `<div class="warn"><p>${what} ${why} ${w ? tx`Der Plan rechnet wie bei 5 bis 10 °C. Bei Frost wähle oben beim Wetter „Frost“.` : ''} ${e ? tx`Bergige Strecken können mehr Strom brauchen.` : ''}</p><button type="button" data-meteo>${tx`Noch einmal laden`}</button></div>`;
}
const ln = (u, n) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`;
function render() {
  if (!last) return; const { rt, p, dep, car, o, wide, from, to } = last, res = $('res'), cu = $('cur').value, m = e => cash(e * fx[cu], cu), when = h => new Date(+dep + h * 36e5);
  if (!p.ok) { res.innerHTML = `${tabs()}<h2>${tx`Mit diesen Werten nicht erreichbar`}</h2><p>${tx`Nach etwa ${nf(p.reach)} von ${nf(rt.km[rt.km.length - 1])} km liegt kein passender Supercharger mehr in Reichweite.`}${$('gen').value ? ' ' + tx`In der Legende sind nicht alle Säulen ausgewählt, das lässt weniger Stationen übrig.` : ''}</p><p class="warn">${pins.size || skip.size ? tx`Nimm unten eine deiner Änderungen zurück, starte mit mehr Akku, senke die Reserve oder lass das Auto höher als ${pc(o.max)} laden.` : tx`Starte mit mehr Akku, senke die Reserve oder lass das Auto höher als ${pc(o.max)} laden.`}</p>${changes()}`; return; }
  const ch = p.stops.reduce((a, s) => a + s.min + s.wait, 0), homeE = Math.max(0, o.start - p.soc) / 100 * car.kwh / .9 * num('home') / fx[cu], tot = p.eur + homeE;
  const day = d => d.toDateString() === dep.toDateString() ? '' : d.toLocaleDateString(LOC[lang], { weekday: 'short' }) + ' ';
  const drive = (km, h) => `<li class="d">${tx`${nf(km)} km, ${dur(h)} Fahrt`}</li>`;
  const W = warmList(rt, p, o.start, car);
  const li = p.stops.map((s, i) => { const v = K.isVar(s.s), t = s.s[o.tar], lo = t.reduce((a, b) => b[1] < a[1] ? b : a), foreign = s.s.cur !== cu;
    return drive(s.legKm, s.legH) + `<li><span class="n">${i + 1}</span><div class="st"><div><h3>${esc(title(s.s))}</h3><span class="m">${tx`an ${day(when(s.at)) + clock(when(s.at))}`}, ${s.min < 1 ? tx`Akku ist voll genug, kein Laden nötig` : tx`${nf(s.min)} min laden`}${pins.has(s.s.id) ? ', ' + tx`von dir hinzugefügt` : ''}</span></div><b>${m(s.eur)}</b>
    <div class="soc"><i style="left:0;width:${s.arr}%"></i><i style="left:${s.arr}%;width:${s.dep - s.arr}%"></i><span><span>${pc(s.arr)} → ${pc(s.dep)}</span><span>${nf(s.kwh, 1)} kWh</span></span></div>
    ${W[i] ? warmLine(W[i], when(s.at - s.legH)) : ''}
    <div class="dose"><label for="dose${i}">${tx`Laden bis`} <output>${pc(s.dep)}</output></label><input type="range" id="dose${i}" data-dose="${esc(s.s.id)}" min="${Math.min(99, Math.ceil(s.arr) + 1)}" max="100" value="${Math.round(s.dep)}"><p class="m">${dose(s, s.dep)}</p>${side[dir].charge.has(s.s.id) ? `<button type="button" data-reset="${esc(s.s.id)}">${tx`Wieder automatisch`}</button>` : ''}</div>
    <p><span class="tag"><span class="i ${v ? 'v' : ''}"></span>${price(s.s, s.rate)} ${own[s.s.id] ? tx`von dir eingetragen` : v ? tx`bei Ankunft um ${clock(when(s.at))}` : tx`fester Tarif`}</span>${foreign ? ` <span class="m">(${cash(s.orig, s.s.cur)})</span>` : ''}${own[s.s.id] ? '' : `<br><span class="m">${o.tar === 'm' ? tx`Andere Marke ohne Abo` : tx`Tesla oder mit Abo`}: ${price(s.s, K.rateAt(s.s, o.tar === 'm' ? 'x' : 'm', s.hr))}</span>`}${v && nowRate(s.s)[1] !== s.rate[1] ? `<br><span class="m">${tx`Jetzt gerade: ${price(s.s, nowRate(s.s))}`}</span>` : ''}${v && s.rate[1] > lo[1] ? `<br><span class="m">${tx`ab ${hh(lo[0])} Uhr nur ${cash(lo[1], s.s.cur)}`}</span>` : ''}</p>
    ${server ? `<p>${liveText(s.s)}</p>` : ''}<p class="m">${tx`${s.s.s} Säulen, bis ${s.s.k} kW`}, ${genLine(s.s)}, ${tx`${nf(s.off, 1)} km neben der Route`}</p>${adr(s.s)}${shutBox(s.s)}${$('near').value ? `<div class="nr" data-nr="${esc(s.s.id)}">${nearHtml(s.s)}</div>` : ''}
    <div class="pb"><button type="button" data-alt="${esc(s.s.id)}" aria-expanded="false">${tx`Andere Station`}</button><button type="button" data-skip="${esc(s.s.id)}">${tx`Löschen`}</button><button type="button" data-wave="${esc(s.s.id)}">${tx`Reichweite`}</button></div><div class="alts" hidden></div>
    <p><button type="button" class="x" data-show="${esc(s.s.id)}">${tx`Auf Karte zeigen`}</button>${links(s.s)}<button type="button" class="x" data-edit="${esc(s.s.id)}">${tx`Preis ändern`}</button></p>
    <form class="own" data-own="${esc(s.s.id)}" hidden><label>${tx`Preis aus der Tesla-App (${esc(s.s.cur)} pro kWh)`}<input type="number" step="0.01" min="0" inputmode="decimal" value="${own[s.s.id] || ''}"></label><button>${tx`Speichern`}</button><p class="m">${tx`Gilt für diesen Standort, bis du das Feld leer speicherst.`}</p></form></div></li>`; }).join('');
  const f = p.stops.filter(s => !K.isVar(s.s)).length;
  const st = rt.st, more = st.use / car.use - 1;
  res.innerHTML = `${round() ? tabs() + `<h2>${last.d === 'out' ? tx`Hinfahrt` : tx`Rückfahrt`}: ${m(p.eur)}</h2><p class="m">${tx`an den Superchargern`}</p>` : `<p class="m">${tx`${esc(from.n)} nach ${esc(to.n)}`}</p><p class="big">${m(p.eur)}</p>
  <p>${tx`an den Superchargern`}</p><p class="m">${tx`Mit dem Strom von zu Hause (${m(homeE)}) zusammen ${m(tot)}`}</p>`}
  <div class="facts"><div><b>${dur(p.h)}</b><span class="m">${tx`gesamt`}</span></div><div><b>${nf(p.km)} km</b><span class="m">${tx`Strecke`}</span></div><div><b>${p.stops.length ? dur(ch / 60) : tx`keine`}</b><span class="m">${tx`Ladezeit`}</span></div></div>
  <div class="dv"><button type="button" class="go" data-drive>${tx`Fahransicht starten`}</button>${D ? `<button type="button" data-resume>${tx`Laufende Fahrt fortsetzen`}</button>` : ''}</div>
  <p class="cond">${rt.wx ? `${tx`${nf(st.lo)} bis ${nf(st.hi)} °C`}, ${Math.abs(st.head) < 2 ? tx`kaum Wind` : st.head > 0 ? tx`im Schnitt ${nf(st.head)} km/h Gegenwind` : tx`im Schnitt ${nf(-st.head)} km/h Rückenwind`}` : $('temp').value !== 'auto' ? tx`Wetter nach deiner Auswahl` : tx`Ohne Wetter gerechnet, wie an einem kühlen Tag`}${rt.ele ? ', ' + tx`${nf(st.up)} m bergauf` : ''}. ${tx`<b>${nf(st.use, 1)} kWh pro 100 km</b> statt ${nf(car.use, 1)}.`}</p>${missing(rt)}${car.other && p.stops.some(x => x.min >= 1) && (rt.wx ? st.lo < 5 : +$('temp').value >= 1.2) ? `<p class="m">${tx`Bei Kälte lädt dein Auto oft langsamer als hier gerechnet. Wärm den Akku vor dem Stopp vor, wenn dein Auto das kann.`}${$('warm').value ? '' : ' ' + tx`Den Hinweis dazu schaltest du oben unter „Akku vorwärmen“ ein.`}</p>` : ''}
  ${(e => e >= .5 ? `<p class="m">${tx`Das Vorwärmen braucht je Stopp selbst bis zu ${pc(Math.ceil(e))} Akku. Das ist im Plan nicht enthalten, stell dafür etwas mehr Reserve ein.`}</p>` : '')(Math.max(0, ...W.map(w => w?.eats || 0)))}${rt.st.cap ? `<p class="m">${tx`Wo ein niedrigeres Tempolimit üblich ist, rechnet der Plan mit höchstens ${nf(rt.st.cap)} km/h.`}</p>` : ''}${compare()}${variants()}${wide && last.key === 'auto' ? `<p class="warn">${tx`Nah an der Route reicht es nicht. Der Plan enthält einen größeren Umweg.`}</p>` : ''}
  <svg id="chart" role="img" aria-label="${tx`Akkustand über die Strecke`}"></svg>
  <div class="pb rw"><button type="button" data-range="from">${tx`Reichweite ab Start`}</button><button type="button" data-range="to">${tx`Reichweite ab Ziel`}</button></div>
  <div class="bst"><h2>${tx`Beste Abfahrtszeit`}</h2><div id="best"><button type="button" data-best>${tx`Günstigste Abfahrt suchen`}</button></div></div>
  <div id="phone"></div>${changes()}
  <ol class="trip"><li><span class="n"></span><div class="st"><h3>${esc(from.n)}</h3><b>${pc(o.start)}</b><span class="m">${tx`Abfahrt ${clock(dep)}`}</span><div class="pb"><button type="button" data-range="from">${tx`Reichweite`}</button></div></div></li>${li}${drive(p.tail.km, p.tail.h)}<li><span class="n"></span><div class="st"><h3>${esc(to.n)}</h3><b>${pc(p.soc)}</b><span class="m">${tx`an ${day(when(p.h)) + clock(when(p.h))}`}</span>
    <div class="dose"><label for="goal-s">${tx`Akku am Ziel mindestens`} <output>${pc(goalNow())}</output></label><input type="range" id="goal-s" data-goal min="5" max="100" value="${goalNow()}"><p class="m">${goalText(goalNow())}</p></div>
    <div class="pb"><button type="button" data-range="to">${tx`Reichweite`}</button>${side[dir].arrive == null ? '' : `<button type="button" data-goalauto>${tx`Wieder automatisch`}</button>`}</div></div></li></ol>
  <div class="src m"><p>${p.stops.length ? tx`Stopps mit festem Tarif: ${f}, mit variablem: ${p.stops.length - f}.` : ''} ${tx`Preise vom ${slashes(stand)}, gerechnet mit dem Tarif bei Ankunft und 5 % Ladeverlust. Maut und Blockiergebühren sind nicht enthalten.`}${rt.rough ? ' ' + tx`Strecke und Fahrzeit sind geschätzt.` : ''}</p>
  <p>${tx`Preise`}: ${ln('https://github.com/Niek/tesla-superchargers', 'tesla-superchargers')}. ${tx`Säulen-Versionen`}: ${ln('https://supercharge.info/', 'supercharge.info')}${genDay ? ` (${genDay.split('-').reverse().join('/')})` : ''}. ${server ? `${tx`Belegung`}: ${ln('https://github.com/binary-butterfly/ocpdb', 'OCPDB, MobiData BW')}, ${ln('https://transportdata.be/dataset/tesla-api', tx`Tesla Belgien`)}. ${tx`Route`}: OSRM. ${tx`Wetter`}: ${ln('https://open-meteo.com/', 'Open-Meteo')}. ${tx`Höhe`}: ${ln('https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'Terrain Tiles (Mapzen, AWS)')}, ${tx`Ersatz: OpenZenith und Open-Meteo (Copernicus).`} ${eleFrom ? tx`Zuletzt geladen von ${eleFrom}.` : ''} ${$('near').value ? `${tx`Andere Schnelllader`}: ${ln('https://www.openstreetmap.org/copyright', '© OpenStreetMap')}. ` : ''}` : ''}${tx`Kein Angebot von Tesla.`}</p></div>`;
  chart(); phone(); if (best && best.L === last && best.L.p === p) drawBest(); else best = null;
}
/* ---------- Aufs Handy ---------- */
// Google Maps nimmt im Handybrowser höchstens 3 Zwischenziele: längere Reisen werden in Etappen geteilt.
// Jede Etappe beginnt am eingegebenen Start oder am letzten Stopp davor. Nur bei „Mein Standort“ fehlt der Start im Link, dann nimmt Google Maps den aktuellen.
let stage = 0, trip4 = null;
const live4 = s => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Tesla Supercharger ' + s.n);
function stages() {
  const pts = [...last.p.stops.map(s => ({ n: title(s.s), a: s.s.a, o: s.s.o })), last.to], out = [];
  for (let i = 0; i < pts.length; i += 4) { const g = pts.slice(i, i + 4), z = g[g.length - 1], w = g.slice(0, -1), from = i ? pts[i - 1] : last.from;
    out.push({ to: z.n, url: `https://www.google.com/maps/dir/?api=1&travelmode=driving&dir_action=navigate${from.gps ? '' : `&origin=${from.a},${from.o}`}&destination=${z.a},${z.o}` + (w.length ? '&waypoints=' + encodeURIComponent(w.map(q => q.a + ',' + q.o).join('|')) : '') }); }
  return out;
}
function tripText(st) {
  const { p, dep } = last, W = warmList(last.rt, p, last.o.start, last.car), when = h => { const d = new Date(+dep + h * 36e5); return (d.toDateString() === dep.toDateString() ? '' : d.toLocaleDateString(LOC[lang], { weekday: 'short' }) + ' ') + clock(d); };
  return [tx`${last.from.n} nach ${last.to.n}`, tx`Abfahrt ${dmy(dep)}, ${clock(dep)}, Ankunft etwa ${when(p.h)}`, '',
    ...st.flatMap((e, i) => [st.length > 1 ? tx`Etappe ${i + 1} bis ${e.to}:` : tx`Route starten:`, e.url, '']),
    ...p.stops.flatMap((s, i) => [`${i + 1}. ${title(s.s)}`, ...(s.s.adr ? [s.s.adr] : []), ...(s.s.shut ? [tx`Vorübergehend geschlossen.`] : []), ...(W[i] && !W[i].no ? [tx`Akku vorwärmen ab ${when(s.at - s.legH + W[i].h)}, noch ${kmLeft(W[i])} km bis zur Station`] : []), tx`Ankunft etwa ${when(s.at)}, laden bis ${pc(s.dep)} (${nf(s.min)} min)`, tx`Freie Säulen: ${live4(s.s)}`, tx`Nur hierhin:` + ` https://www.google.com/maps/dir/?api=1&travelmode=driving&dir_action=navigate&destination=${s.s.a},${s.s.o}`, '']),
    tx`Ziel mit etwa ${pc(p.soc)} Akku.`].join('\n');
}
function qrSvg(text) { const q = qrcode(0, 'L'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`; return `<svg viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="${tx`QR-Code mit der Route für Google Maps`}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="#000" d="${d}"/></svg>`; }
function phone() {
  const box = $('phone'); if (!box || !last?.p.ok) return; const st = stages(); stage = Math.min(stage, st.length - 1); trip4 = tripText(st);
  box.innerHTML = `<h2>${round() ? last.d === 'out' ? tx`Hinfahrt aufs Handy` : tx`Rückfahrt aufs Handy` : tx`Route aufs Handy`}</h2>${st.length > 1 ? `<div class="legs" role="group" aria-label="${tx`Etappen`}">${st.map((e, i) => `<button type="button" data-leg="${i}" aria-pressed="${i === stage}">${tx`Etappe ${i + 1}`}</button>`).join('')}</div>` : ''}
  <div class="ph"><div class="qr">${qrSvg(st[stage].url)}</div><div><p class="wide">${tx`Scanne den Code mit der Handykamera.`} ${st.length > 1 ? tx`Google Maps öffnet die Route bis ${esc(st[stage].to)}.` : tx`Google Maps öffnet die Route mit allen Ladestopps.`}</p><a class="btn" href="${esc(st[stage].url)}" target="_blank" rel="noopener">${tx`In Google Maps öffnen`}</a><p class="m" style="margin-top:8px">${stage || !last.from.gps ? tx`Start: ${esc(stage ? st[stage - 1].to : last.from.n)}. Bist du noch nicht dort, zeigt Google Maps erst eine Vorschau.` : tx`Start: dein aktueller Standort.`}</p></div></div>
  <div class="act"><button type="button" data-send>${tx`Reiseplan senden`}</button><button type="button" data-copy>${tx`Kopieren`}</button></div>
  <p class="m" id="sent" role="status">${tx`Der Reiseplan enthält für jeden Stopp einen Link zu den freien Säulen. Unterwegs schaut am besten der Beifahrer nach, sonst du beim Laden.`}</p>`;
  if (!navigator.share) box.querySelector('[data-send]').remove();
}
/* ---------- Akku vorwärmen und andere Schnelllader (beides wählbar) ---------- */
// Unter 20 % heizen viele Autos den Akku nicht mehr. Tesla regelt das selbst.
const LOW = 20, warmList = (rt, p, start, car) => { const v = $('warm').value; return p.stops.map((_, i) => v ? K.warmup(rt, p, i, start, v === 'auto' ? v : +v, car.other ? LOW : 0, { 1: 15, 1.1: 5, 1.25: -3 }[$('temp').value] ?? 7, car.kwh) : null); };
const kmLeft = w => nf(Math.max(1, w.km)), needMin = w => tx`${nf(w.lead)} min`;
const warmWhy = w => w.got < w.lead - 1 ? tx`Für ${needMin(w)} reicht die Etappe nicht, möglich sind etwa ${nf(Math.max(1, w.got))} min.` : w.cut ? tx`Früher als sonst, damit der Akku warm ist, bevor du unter ${pc(LOW)} fällst.` : '';
const warmNo = w => tx`Du fährst mit ${pc(w.soc)} los. Bei etwa ${pc(LOW)} oder weniger schalten viele Autos das Vorwärmen nicht ein.`;
const warmLine = (w, leave) => `<p class="wl ${w.no ? 'no' : ''}">${w.no ? `<b>${tx`Vorwärmen geht hier nicht`}</b> ${warmNo(w)}` : `<b>${w.h < .02 ? tx`Akku vorwärmen: gleich beim Losfahren` : tx`Akku vorwärmen: ab ${clock(new Date(+leave + w.h * 36e5))}, noch ${kmLeft(w)} km bis zur Station`}</b> ${warmWhy(w)}`}</p>`;
// Schnelllader anderer Anbieter; geladen wird nur in der Fahransicht oder auf Knopfdruck, je Station einmal
const nearBy = new Map(); let nearRun = null, nearFail = 0;
const nearOf = s => { const l = nearBy.get(s.id), r = +$('near').value; return l && l.filter(x => x.d <= r).slice(0, 3); };
async function loadNear(list) {
  list = list.filter(s => s && !nearBy.has(s.id)).slice(0, 25); if (!server || !list.length || nearRun || Date.now() - nearFail < 6e4) return;
  nearRun = new Set(list.map(s => s.id)); paintNear();
  try { const r = await call('near', 'pts=' + encodeURIComponent(list.map(s => s.a.toFixed(4) + ',' + s.o.toFixed(4)).join(';'))); list.forEach((s, i) => nearBy.set(s.id, r[i])); nearFail = 0; if (D) keepNear(); }
  catch (e) { console.error('Andere Schnelllader', e); nearFail = Date.now(); setTimeout(paintNear, 61e3); }
  nearRun = null; paintNear();
}
const chLink = x => `https://www.google.com/maps/search/?api=1&query=${x.a},${x.o}`;
const nearRow = x => `<li><b>${esc(x.n)}</b>${x.s ? `<span>${esc(x.s)}</span>` : ''}<span>${[x.kw ? tx`bis ${nf(x.kw)} kW` : tx`Leistung unbekannt`, tx`${nf(x.d, 1)} km vom Supercharger`].join(', ')}</span><a class="x" href="${chLink(x)}" target="_blank" rel="noopener">${tx`Auf Karte zeigen`}</a></li>`;
function nearHtml(s, big) {
  const l = nearOf(s), h = `<h4>${tx`Andere Schnelllader in der Nähe`}</h4>`;
  if (l) return h + (l.length ? `${big && $('brand').value !== 'tesla' ? `<p>${tx`Kennt dein Auto-Navi den Supercharger nicht, gib dort einen davon als Ziel ein. Dann kann das Auto den Akku selbst vorwärmen.`}</p>` : ''}<ol>${l.map(nearRow).join('')}</ol>` : `<p class="m">${tx`Im Umkreis von ${$('near').value} km ist in OpenStreetMap keiner eingetragen.`}</p>`);
  if (!server) return h + `<p class="m">${offline ? tx`Dafür brauchst du eine Internetverbindung.` : tx`In der Demo nicht verfügbar, nur in der Online-Version.`}</p>`;
  if (nearRun?.has(s.id)) return h + `<p class="m">${tx`Wird gesucht …`}</p>`;
  if (Date.now() - nearFail < 6e4) return h + `<p class="m">${tx`Die Suche antwortet gerade nicht. In einer Minute kannst du es noch einmal versuchen.`}</p>`;
  return `<button type="button" data-near>${tx`Andere Schnelllader suchen`}</button>`;
}
function paintNear() { document.querySelectorAll('[data-nr]').forEach(e => { const s = site(e.dataset.nr); if (s) e.innerHTML = nearHtml(s, e.dataset.big); }); }
const nearDrive = () => { if (D && $('near').value) loadNear(D.stops.slice(D.i).map(q => site(q.id))); };

/* ---------- Fahransicht ---------- */
// Arbeitet mit einer Kopie des Plans und überlebt so einen Neustart der App. Ein Standort vom Gerät wird dabei nicht gespeichert.
let D = null, planB = null, wake = null; const dlg = $('drv');
try { D = JSON.parse(localStorage.getItem('ladekurs-fahrt')); if (typeof D?.soc === 'string') D.soc = null; if (!D?.stops || Date.now() - D.at > 24 * 36e5) { D = null; localStorage.removeItem('ladekurs-fahrt'); } } catch {}
const keepDrive = () => { try { if (!D || D.to.gps) return localStorage.removeItem('ladekurs-fahrt'); D.at = Date.now(); const gps = D.from.gps, bare = x => gps && x?.tr ? { ...x, tr: x.tr.map(q => [0, 0, q[2], q[3]]) } : x;
  localStorage.setItem('ladekurs-fahrt', JSON.stringify({ ...D, pos: D.pos?.gps ? null : D.pos, stops: D.stops.map((q, i) => i ? q : bare(q)), tail: D.stops.length ? D.tail : bare(D.tail), from: gps ? { n: D.from.n, gps: true } : D.from })); } catch {} };
const pack = q => ({ id: q.s.id, arr: q.arr, dep: q.dep, min: q.min, km: q.legKm, h: q.legH, eur: q.eur, rate: q.rate });
const xy = s => [s.a, s.o];
const packAll = (rt, p, start, car, from, to) => { const w = warmList(rt, p, start, car), at = i => i < 0 ? xy(from) : i < p.stops.length ? xy(p.stops[i].s) : xy(to); return { stops: p.stops.map((q, i) => ({ ...pack(q), warm: w[i], near: nearBy.get(q.s.id), tr: K.trace(rt, p, i, at(i - 1), at(i)) })), tail: { km: p.tail.km, h: p.tail.h, tr: K.trace(rt, p, p.stops.length, at(p.stops.length - 1), xy(to)) } }; };
const keepNear = () => { for (const q of D.stops) q.near = nearBy.get(q.id); keepDrive(); };
if (D) for (const q of D.stops) if (q.near) nearBy.set(q.id, q.near);
function startDrive() { noLoc(); const { rt, p, from, to, dep, o, car } = last; D = { i: 0, here: false, leave: Math.max(Date.now(), +dep), start: o.start, from, to, car, key: $('car').value, ...packAll(rt, p, o.start, car, from, to), end: p.soc, arrive: o.arrive, max: o.max }; planB = null; openDrive(); render(); }
function openDrive() { D.open = true; keepDrive(); if (!dlg.open) dlg.showModal(); drawDrive(); awake(); nearDrive(); watch(); }
async function awake() { try { if (D?.open && !wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch {} }
function closeDrive(end) { noLoc(); if (D?.pos?.gps) D.pos = null; if (end) { D = null; planB = null; } else if (D) D.open = false; keepDrive(); wake?.release().catch(() => {}); if (dlg.open) dlg.close(); if (last) render(); }
dlg.addEventListener('cancel', e => { e.preventDefault(); closeDrive(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) return unwatch(); if (D?.open) { awake(); drawDrive(); watch(); if (server) pull(); } else if (graph && !depOwn && Date.now() - new Date($('dep').value) > 9e5) { $('dep').value = local(new Date()); calc(); } });
const nav4 = p => `https://www.google.com/maps/dir/?api=1&travelmode=driving&dir_action=navigate&destination=${p.a},${p.o}`;
/* Wo bin ich? Restkilometer vom Standort oder von Hand; daraus folgt eine gedachte Abfahrtszeit, mit der alle Uhrzeiten stimmen.
   Der Standort wird nur hier im Gerät mit der Route verglichen, nie gespeichert und nie verschickt. Die Erlaubnis gilt für eine Fahrt. */
const GPS = { on: false, no: false, id: null, msg: '', busy: false, at: 0 };
const legNow = () => { const S = D.stops[D.i]; return S || D.tail; }, goalOf = () => { const S = D.stops[D.i]; return S ? site(S.id) : D.to; };
const leaveAt = () => D.pos ? D.pos.t - K.hoursAt(legNow().tr, D.pos.left, legNow().km, legNow().h) * 36e5 : D.leave;
function unwatch() { if (GPS.id !== null) navigator.geolocation.clearWatch(GPS.id); GPS.id = null; }
function noLoc() { unwatch(); Object.assign(GPS, { on: false, no: false, msg: '', busy: false, at: 0 }); }
function watch() { if (!GPS.on || GPS.id !== null || !D?.open || D.here || document.hidden) return; GPS.id = navigator.geolocation.watchPosition(fix, noFix, { enableHighAccuracy: true, timeout: 30000, maximumAge: 5000 }); }
function fix(q) {
  if (!D?.open || D.here || document.hidden) return; const now = Date.now(), c = q.coords, to = goalOf(); GPS.busy = false; if (!to || to.a == null) return;
  if (c.accuracy > 2000) { GPS.msg = tx`Der Standort ist gerade zu ungenau.`; return tick(); }
  GPS.at = now; const l = K.locate(legNow().tr, [c.latitude, c.longitude], [to.a, to.o]); D.pos = { left: l.left, t: now, gps: true, rough: !!l.rough };
  GPS.msg = l.off > 3 ? tx`Du bist etwa ${nf(l.off)} km neben der geplanten Route. Die Kilometer sind geschätzt.` : l.rough ? tx`Die Kilometer sind geschätzt.` : ''; tick();
}
function noFix(e) { GPS.busy = false; if (e.code !== 1 && Date.now() - GPS.at < 9e4) return tick(); GPS.msg = e.code === 1 ? tx`Der Standort ist nicht freigegeben. Erlaube ihn in den Einstellungen deines Browsers oder trag die Kilometer selbst ein.` : tx`Gerade kommt kein Standort. Die Uhrzeiten laufen nach dem letzten Stand weiter.`; if (e.code === 1) { unwatch(); GPS.on = false; GPS.no = true; } tick(); }
function askLoc(d) {
  if (d === 'off' || d === 'no') { unwatch(); GPS.on = GPS.busy = false; GPS.no = true; GPS.msg = ''; if (D.pos?.gps) D.pos = null; return tick(); }
  if (!navigator.geolocation || !isSecureContext) { GPS.msg = tx`Der Standort geht nur über eine sichere Adresse (https), zum Beispiel auf deiner GitHub-Seite.`; return tick(); }
  GPS.msg = ''; GPS.busy = true; if (d === 'on') { GPS.on = true; GPS.no = false; watch(); } else navigator.geolocation.getCurrentPosition(fix, noFix, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }); tick();
}
function locBox() {
  const v = $('loc').value; if (!v || D.here) return ''; const m = GPS.busy ? tx`Standort wird ermittelt …` : GPS.msg, note = m ? `<p class="m" role="status">${m}</p>` : '';
  if (v === 'tap') return `<button type="button" data-loc="one">${tx`Wo bin ich?`}</button>${note}`;
  if (GPS.on) return `<p><b>${tx`Standort aktiv`}</b> <span class="m">${tx`solange diese Seite sichtbar ist`}</span></p>${note}<button type="button" data-loc="off">${tx`Standort ausschalten`}</button>`;
  if (GPS.no) return `${note}<button type="button" data-loc="on">${tx`Standort einschalten`}</button>`;
  return `<div class="lq"><p><b>${tx`Standort für diese Fahrt verwenden?`}</b></p><p>${tx`Er bleibt auf deinem Gerät und wird nicht gespeichert. Nach der Fahrt ist er wieder aus.`}</p><div><button type="button" class="go" data-loc="on">${tx`Ja, für diese Fahrt`}</button><button type="button" data-loc="no">${tx`Nein`}</button></div></div>${note}`;
}
const kmForm = () => D.here ? '' : `<form class="kf" data-left><label>${D.stops[D.i] ? tx`Noch bis zur Station (km)` : tx`Noch bis zum Ziel (km)`}<input id="left" type="number" min="0" max="2000" step="any" inputmode="decimal" required></label><button>${tx`Übernehmen`}</button></form><p class="m">${tx`Zum Beispiel aus Google Maps. Danach stimmen die Uhrzeiten wieder.`}</p>`;
const kmCell = (km) => D.pos ? `<b>${D.pos.rough ? '~' : ''}${nf(D.pos.left, D.pos.left < 10 ? 1 : 0)} km</b><span>${tx`noch, Stand ${clock(new Date(D.pos.t))}`}</span>` : `<b>${nf(km)} km</b><span>${tx`ab Abfahrt`}</span>`;
const goDn = () => { const S = D.stops[D.i], q = legNow(); return `<div><b>${clock(new Date(leaveAt() + q.h * 36e5))}</b><span>${tx`Ankunft etwa`}</span></div><div><b>${pc(S ? S.arr : D.end)}</b><span>${S ? tx`Akku dann` : tx`Akku am Ziel`}</span></div><div>${kmCell(q.km)}</div>`; };
// Nur die laufenden Teile auffrischen, damit eine angefangene Eingabe stehen bleibt
function tick() { if (!D?.open) return; warmTick(); if (!D.here && $('dn')) { const a = goDn(), b = locBox(); if ($('dn').innerHTML !== a) $('dn').innerHTML = a; if ($('lb') && $('lb').dataset.h !== b) { $('lb').innerHTML = b; $('lb').dataset.h = b; } } }

// Große Anzeige zum Vorwärmen: vorher blau mit Uhrzeit, dann gelb „Jetzt“, nach dem Einschalten grün
const DEAD = 3e4;
function warmBox() {
  const S = D?.stops[D.i], w = S?.warm; if (!w || D.here || !$('warm').value) return '';
  if (w.no) return `<div class="wb no"><p>${tx`Vorwärmen geht auf dieser Etappe nicht`}</p><small>${warmNo(w)} ${tx`Laden kannst du trotzdem, es dauert nur länger.`}</small></div>`;
  const at = leaveAt() + w.h * 36e5, left = at - Date.now(), min = Math.round(left / 6e4), ok = `<button type="button" data-warm>${tx`Ist eingeschaltet`}</button>`, why = warmWhy(w);
  if (D.warm) { const end = D.warm + w.lead * 6e4, done = Date.now() >= end; return `<div class="wb on"><p>${done ? tx`Akku müsste jetzt warm sein` : tx`Vorwärmen läuft`}</p><small>${done ? tx`Eingeschaltet um ${clock(new Date(D.warm))}.` : tx`Eingeschaltet um ${clock(new Date(D.warm))}, warm etwa um ${clock(new Date(end))}.`}${w.lead > 30 && !done ? ' ' + tx`Manche Autos schalten nach 30 min von selbst ab. Schau dann kurz nach.` : ''}</small><button type="button" data-warm="off">${tx`Doch nicht eingeschaltet`}</button></div>`; }
  if (left <= DEAD) return `<div class="wb now" role="alert"><p>${tx`Jetzt Akku vorwärmen`}</p><small>${why || tx`Schalte es im Auto ein. Es dauert etwa ${needMin(w)}.`}</small>${ok}</div>`;
  return `<div class="wb"><span>${tx`Akku vorwärmen um`}</span><p>${clock(new Date(at))}</p><span><b>${tx`${kmLeft(w)} km vor der Station`}</b></span><small>${min < 60 ? one(min) ? tx`In ${min} Minute.` : tx`In ${min} Minuten.` : tx`In ${dur(left / 36e5)}.`} ${why || (D.pos ? '' : tx`Bei Stau zählt die Kilometerangabe.`)}</small>${ok}</div>`;
}
let warmWas = ''; const warmTick = () => { const b = $('wb'); if (!b) return; const h = warmBox(); if (h !== warmWas) { b.innerHTML = warmWas = h; } };
setInterval(() => { if (D?.open && !document.hidden) tick(); }, 1e4);
function drawDrive() {
  if (!D || !dlg.open) return; const n = D.stops.length, S = D.stops[D.i], s = S && site(S.id), t = ms => clock(new Date(ms)), head = x => `<header><span>${x}</span><button type="button" data-x aria-label="${tx`Fahransicht schließen`}">✕</button></header>`, body = $('drv-b'), typed = $('left')?.value, where = () => D.here ? '' : `<div class="lw">${kmForm()}</div>`;
  const lb = D.here ? '' : `<div id="lb">${locBox()}</div>`;
  if (typed) queueMicrotask(() => { if ($('left') && !$('left').value) $('left').value = typed; });
  const back = D.i || D.here ? `<button type="button" data-back>${tx`Zurück`}</button>` : '';
  if (S && !s) { D = null; return closeDrive(true); }
  if (!S) { body.innerHTML = head(tx`Letzte Etappe`) + `<h2>${esc(D.to.n)}</h2><div class="dn" id="dn">${goDn()}</div>${lb}
    ${D.to.a == null ? '' : `<a class="go" href="${nav4(D.to)}" target="_blank" rel="noopener">${tx`Zum Ziel navigieren`}</a>`}<div class="db">${back}<button type="button" data-end>${tx`Fahrt beenden`}</button></div>${where()}${socForm(n ? D.stops[n - 1].dep : D.start, D.end, D.tail.km)}`; return; }
  const l = live?.[s.id], fresh = l && l.lag <= .5, full = fresh && !l.f, key = D.i + s.id;
  const free = fresh ? `<p class="fr ${full ? 'no' : ''}">${tx`<b>${l.f}</b> von ${l.t} Säulen frei`}</p><p class="m">${l.x ? tx`${l.x} außer Betrieb` + '. ' : ''}${tx`Stand vor ${Math.max(1, Math.round(l.lag * 60))} min`}</p>` : `<p class="fr un">${l ? tx`Zuletzt ${l.f} von ${l.t} frei, vor ${dur(l.lag)}` : tx`Keine Live-Meldung für diese Station`}</p>`;
  body.innerHTML = head(tx`Stopp ${D.i + 1} von ${n}`) + `<h2>${esc(title(s))}</h2><p class="gl">${genLine(s)}</p>${adr(s)}${shutBox(s)}<div id="wb">${warmWas = warmBox()}</div>${free}
  <div class="dn" ${D.here ? '' : 'id="dn"'}>${D.here ? `<div><b>${pc(S.dep)}</b><span>${tx`laden bis`}</span></div><div><b>${nf(S.min)} min</b><span>${tx`Ladezeit etwa`}</span></div><div><b>${money(S.eur)}</b><span>${tx`Kosten etwa`}</span></div>` : goDn()}</div>${lb}
  ${D.here ? `<button type="button" class="go" data-next>${tx`Geladen, weiterfahren`}</button>` : `<a class="go" href="${nav4(s)}" target="_blank" rel="noopener">${tx`Navigation starten`}</a><p class="m">${tx`Dort laden bis ${pc(S.dep)}, etwa ${nf(S.min)} min und ${money(S.eur)}. Abfahrt gerechnet um ${t(D.leave)}.`}</p>`}
  <div class="db">${D.here ? '' : `<button type="button" data-here>${tx`Angekommen`}</button>`}<button type="button" data-b>${tx`Plan B zeigen`}</button>${back}<a class="btn2" href="${esc(live4(s))}" target="_blank" rel="noopener">${tx`Live in Google Maps`}</a></div>${where()}
  <div id="pb">${planB?.key === key ? planB.html() : ''}</div>${$('near').value ? `<div class="nr nrb" data-nr="${esc(s.id)}" data-big="1">${nearHtml(s, true)}</div>` : ''}${D.here ? socForm(D.i ? D.stops[D.i - 1].dep : D.start, S.arr, S.km) : ''}<p class="m">${tx`Bitte nur im Stand oder vom Beifahrer bedienen lassen.`}</p>`;
  if (full && planB?.key !== key) findB(true);
}
// Freiwillig: Akkustand bei Ankunft
function socForm(a, b, km) { return D.soc?.length ? `<div class="sf"><p>${D.soc[0] ? tx`Gespeichert: ${pc(D.soc[1])} verbraucht, geplant waren ${pc(D.soc[2])}.` : tx`Akkustand übernommen. Für eine Messung war die Etappe zu kurz oder der Wert zu weit vom Plan entfernt.`}</p>${learnText(D.key)}</div>` : `<details class="sf"><summary>${tx`Akkustand eintragen (freiwillig)`}</summary><form data-a="${a}" data-b="${b}" data-km="${km}"><label>${tx`Akku bei Ankunft (%)`}<input type="number" min="0" max="100" inputmode="numeric" required></label><button>${tx`Speichern`}</button></form><p class="m">${tx`So lernt Ladekurs den echten Verbrauch deines Autos. Geplant waren ${pc(b)}.`}</p></details>`; }
$('drv-b').addEventListener('submit', e => {
  e.preventDefault(); if ('left' in e.target.dataset) { const x = $('left'); D.pos = { left: +x.value, t: Date.now() }; x.value = ''; x.blur(); GPS.msg = ''; keepDrive(); return tick(); }
  const f = e.target.dataset, v = +e.target.querySelector('input').value, plan = f.a - f.b, real = f.a - v, S = D.stops[D.i];
  const ok = plan >= 5 && real >= 5 && measure(D.key, D.car.kwh, D.car.use * real / plan, +f.km); D.soc = [ok, real, plan];
  if (S) { const s = site(S.id), dep = Math.max(S.dep, v), c = K.charge(s, D.car, v, dep, S.rate); Object.assign(S, { arr: v, dep, min: c.h * 60, eur: c.orig / (fx[s.cur] || 1) }); } else D.end = v;
  keepDrive(); drawDrive();
});
// Plan B: andere Station statt der nächsten, Rest der Fahrt neu gerechnet und mit dem jetzigen Plan verglichen
async function findB(auto) {
  const S = D.stops[D.i], s = site(S.id), key = D.i + s.id, me = planB = { key, html: () => `<p class="m">${tx`Plan B wird gerechnet …`}</p>` }, put = html => { if (planB === me) { me.html = html; drawDrive(); } }; drawDrive();
  const A = D.i ? site(D.stops[D.i - 1].id) : D.from, soc = D.i ? D.stops[D.i - 1].dep : D.start; if (A.a == null) return put(() => `<p class="warn">${tx`Für den ersten Stopp geht Plan B nach einem Neustart nicht, weil dein Standort nicht gespeichert wird. Öffne „Live in Google Maps“ oder plane neu.`}</p>`);
  const none = () => `<p class="warn">${tx`Mit deinem Akkustand ist keine andere Station erreichbar. Fahr zur geplanten Station und warte dort, oder senke in den Einstellungen die Reserve.`}</p>`;
  try {
    const r = await through([], A, D.to); if (!r) return put(none); const wx = await weather(r, D.leave), speed = +$('speed').value, rt = K.energize(r, D.leave, D.car.use, wx, $('temp').value === 'auto' ? 1.1 : +$('temp').value, speed ? { v: speed, land: lands(r) } : null);
    const o = rules(D.leave, soc, D.arrive ?? num('arrive'), D.max ? { max: D.max } : {}), all = K.along(rt, sites.filter(x => x !== s && usable(x)), 15), cur = K.along(rt, [s], 30)[0]; if (!cur) return put(none);
    const via = x => K.plan(rt, [{ ...x, pin: true }, ...all.filter(y => y.km > x.km)], D.car, o), base = via(cur), blocked = x => { const l = live?.[x.id]; return l && l.lag <= .5 && !l.f; };
    // Was nach Uhr oder Standort schon hinter dem Auto liegt, fällt weg
    const gone = D.here ? cur.km : cur.km * Math.max(0, Math.min(1, D.pos ? 1 - D.pos.left / S.km : (Date.now() - D.leave) / 36e5 / S.h)), rest = D.stops.slice(D.i), ref = base.ok ? base : { eur: rest.reduce((a, q) => a + q.eur, 0), h: rest.reduce((a, q) => a + q.h + q.min / 60 + 1 / 12, 0) + D.tail.h };
    const list = all.filter(x => x.km >= gone - .5 && Math.abs(x.km - cur.km) < 120 && !blocked(x.s)).sort((a, b) => Math.abs(a.km - cur.km) + a.off * 4 - Math.abs(b.km - cur.km) - b.off * 4).slice(0, 14).map(x => ({ x, p: via(x) })).filter(q => q.p.ok).map(q => ({ ...q, de: q.p.eur - ref.eur, dh: q.p.h - ref.h, d: q.x.km - cur.km })).sort((a, b) => a.de + a.dh * 15 - b.de - b.dh * 15).slice(0, 3);
    if (planB !== me) return; me.list = list; me.rt = rt; me.start = soc; if (!list.length) return put(none);
    put(() => `<div class="pl"><h3>${auto ? tx`Plan B: Dort ist alles belegt` : 'Plan B'}</h3>${list.map((q, i) => { const m = Math.round(q.dh * 60), l = live?.[q.x.s.id], f = l && l.lag <= .5; return `<button type="button" data-takeb="${i}"><b>${esc(title(q.x.s))}</b><span>${ahead(q.d)}${f ? ', ' + tx`${l.f} von ${l.t} frei` : ''}</span><span>${same(q.de) ? tx`kostet gleich viel` : versus(q.de)}, ${longer(m)}</span></button>`; }).join('')}<p class="m">${tx`Verglichen ist der ganze Rest der Fahrt. Tippe auf eine Station, um sie zu übernehmen.`}</p></div>`);
  } catch (e) { console.error(e); put(() => `<p class="warn">${tx`Plan B konnte nicht gerechnet werden. Prüf die Verbindung und versuch es noch einmal.`}</p>`); }
}
$('drv-b').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !D) return; const d = b.dataset;
  if ('x' in d) return closeDrive(); if ('end' in d) return closeDrive(true);
  if ('learn' in d) { takeUse(); drawDrive(); return; }
  if ('b' in d) return findB(false); if ('near' in d) return nearDrive();
  if ('loc' in d) return askLoc(d.loc);
  if ('warm' in d) { D.warm = d.warm ? 0 : Date.now(); keepDrive(); warmTick(); return; }
  if ('here' in d) { D.here = true; D.soc = null; }
  else if ('next' in d) { D.i++; D.here = false; D.leave = Date.now(); D.soc = null; planB = null; }
  else if ('back' in d) { if (D.here) D.here = false; else { D.i--; D.here = true; } D.soc = null; planB = null; }
  else if ('takeb' in d) { const p = planB.list[+d.takeb].p; const N = packAll(planB.rt, p, planB.start, D.car, D.i ? site(D.stops[D.i - 1].id) : D.from, D.to); D.stops = [...D.stops.slice(0, D.i), ...N.stops]; D.tail = N.tail; D.end = p.soc; if (D.here) { D.here = false; } planB = null; }
  else return; if ($('left')) $('left').value = ''; D.warm = 0; D.pos = null; GPS.msg = ''; GPS.at = 0; GPS.busy = false; unwatch(); keepDrive(); watch(); drawDrive(); dlg.scrollTop = 0; nearDrive(); if (server && !('takeb' in d)) pull();
});
async function copyTrip() { let ok = false; try { await navigator.clipboard.writeText(trip4); ok = true; } catch { const t = document.createElement('textarea'); t.value = trip4; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch {} t.remove(); } $('sent').textContent = ok ? tx`Kopiert. Füge den Text in WhatsApp, Nachrichten oder Notizen ein und schick ihn dir selbst.` : tx`Kopieren hat nicht geklappt. Nutze den QR-Code.`; }
function chart() {
  const s = $('chart'); if (!s || !last?.p.ok) return; const { p, o, rt } = last, len = rt.km[rt.km.length - 1], W = s.clientWidth, x = k => 34 + k / len * (W - 40), y = v => 8 + (100 - v) / 100 * 88; let d = '', k = 0, soc = o.start, e0 = 0;
  const drive = (to, offs, end) => { d += `${d ? 'L' : 'M'}${x(k)},${y(soc)}`; let i = rt.km.findIndex(q => q > k), next = k + len / 160; for (; i >= 0 && i < rt.km.length && rt.km[i] < to; i++) if (rt.km[i] >= next) { d += `L${x(rt.km[i])},${y(Math.max(0, soc - (rt.e[i] - e0) * p.per))}`; next = rt.km[i] + len / 160; } d += `L${x(to)},${y(end)}`; k = to; let j = rt.km.findIndex(q => q >= to - 1e-6); e0 = rt.e[j < 0 ? rt.e.length - 1 : j]; };
  const dots = p.stops.map(q => { drive(q.pos, q.off, q.arr); soc = q.dep; return `<line x1="${x(q.pos)}" x2="${x(q.pos)}" y1="${y(q.arr)}" y2="${y(q.dep)}" stroke="#00a05a" stroke-width="6"/>`; }).join(''); drive(len, 0, p.soc);
  let hill = ''; if (rt.ele) { const top = Math.max(600, ...rt.ele.map(q => q.z)); hill = `<path d="M${x(0)},96${rt.ele.map(q => `L${x(q.km)},${96 - Math.max(0, q.z) / top * 80}`).join('')}L${x(len)},96Z" fill="var(--line)" opacity=".75"/>`; }
  s.innerHTML = hill + [0, 50, 100].map(v => `<line x1="34" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="28" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('') + `<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/>${dots}<text x="34" y="116">${rt.ele ? tx`Akku in %, grau: Höhe bis ${nf(Math.max(...rt.ele.map(q => q.z)))} m` : tx`Akku in %`}</text><text x="${W - 6}" y="116" text-anchor="end">${nf(len)} km</text>`;
}
/* ---------- Querformat und Tablet: Karte in den freien Platz unter dem Formular ---------- */
// Ist das Formular vorbeigescrollt, zieht die Karte links ein und bleibt dort stehen; oben hält ein Platzhalter ihren Platz frei. Jeder Ort merkt sich seinen Ausschnitt
const views = { top: null, side: null }; let docked = false, hold = null;
function fitTrip() { const l = last?.list; if (l?.length) map.fitBounds(L.latLngBounds(l.flatMap(v => v.rt.p)), docked ? { padding: [20, 20], paddingBottomRight: [20, 60], animate: false } : { padding: [34, 34], paddingBottomRight: [34, 70] }); }
function dock(on) {
  if (on === docked) return; const box = document.querySelector('.map'), from = on ? 'top' : 'side', to = on ? 'side' : 'top'; map.closePopup(); views[from] = { c: map.getCenter(), z: map.getZoom() };
  if (on) { hold = document.createElement('div'); hold.className = 'hold'; hold.style.height = box.offsetHeight + 'px'; box.replaceWith(hold); $('dock').append(box); } else { hold.replaceWith(box); hold = null; }
  docked = on; box.classList.toggle('docked', on); map.invalidateSize({ pan: false, animate: false }); const v = views[to]; if (v) map.setView(v.c, v.z, { animate: false }); else fitTrip();
}
function dockCheck() { const w = innerWidth, s = $('side').getBoundingClientRect(), y = s.top; dock(w >= 700 && w < 1180 && s.height > 240 && (docked ? y < innerHeight : y < innerHeight - 60)); }
// Griff zwischen Karte und Stationen: Breite als Anteil des Bildschirms merken; die Liste bleibt beim Ziehen an ihrer Stelle
{
  const app = document.querySelector('.app'), g = $('wid'), lim = w => Math.round(Math.max(338, Math.min(innerWidth - 300, w))); let now = 338, from = null, tap = 0;
  const mark = () => g.setAttribute('aria-valuenow', Math.round(now / innerWidth * 100)), read = () => { let f = 0; try { f = +localStorage.getItem('ladekurs-breite'); } catch {} return f > 0 && f < 1 ? f : 0; };
  const set = (w, keep) => {
    const R = $('res').getBoundingClientRect(), hit = docked ? from?.el || [60, 90, 130, 180].map(y => document.elementFromPoint(R.left + R.width * .4, y)).find(e => e && e !== $('res') && $('res').contains(e) && e.offsetHeight < 160) : null, el = hit?.isConnected ? hit : null, y = el?.getBoundingClientRect().top; now = lim(w); app.style.setProperty('--sw', now + 'px'); mark();
    if (el) { const d = el.getBoundingClientRect().top - y; if (Math.abs(d) > .5) scrollBy({ top: d, behavior: 'instant' }); } if (keep) try { localStorage.setItem('ladekurs-breite', (now / innerWidth).toFixed(3)); } catch {}
  };
  const fresh = () => { const f = read(); if (f && innerWidth >= 700 && innerWidth < 1180) set(f * innerWidth); else { now = 338; app.style.removeProperty('--sw'); mark(); } };
  g.setAttribute('aria-valuemin', 0); g.setAttribute('aria-valuemax', 100);
  g.addEventListener('pointerdown', e => { if (e.button) return; g.setPointerCapture(e.pointerId); from = { x: e.clientX, w: now, moved: false }; g.classList.add('on'); });
  g.addEventListener('pointermove', e => { if (!from) return; const d = e.clientX - from.x; if (Math.abs(d) > 4) from.moved = true; if (from.moved) { set(from.w + d); } });
  const end = () => { if (!from) return; g.classList.remove('on'); if (from.moved) { set(now, true); if (docked && wv.s) waveSet(true); } else if (Date.now() - tap < 400) { set(now > 345 ? 338 : innerWidth / 2, true); tap = 0; } else tap = Date.now(); from = null; };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  g.addEventListener('keydown', e => { const d = { ArrowLeft: -30, ArrowRight: 30 }[e.key]; if (d) { e.preventDefault(); set(now + d, true); } });
  let wide = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; fresh(); } }); fresh();
}
/* ---------- Hochformat: Menüleiste unten ---------- */
const tripBtn = () => $('res').querySelector('[data-resume]') || $('res').querySelector('[data-drive]');
const spot = { map: () => document.querySelector('.map'), plan: () => $('form'), stops: () => $('res').querySelector('.chg') || $('res') };
$('nav').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.nav; if (k === 'drive') { const t = tripBtn(); if (t) t.click(); return; } document.activeElement?.blur?.(); scrollTo({ top: k === 'map' ? 0 : spot[k]().getBoundingClientRect().top + scrollY - 6, behavior: still.matches ? 'auto' : 'smooth' }); });
function navMark() { if (innerWidth >= 700) return; const was = $('nav').querySelector('[aria-current]')?.dataset.nav, y = innerHeight * .4, keep = k => y + (was === k ? 24 : 0), end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4, on = end || spot.stops().getBoundingClientRect().top < keep('stops') ? 'stops' : scrollY > (was === 'plan' ? 36 : 60) && spot.plan().getBoundingClientRect().top < keep('plan') ? 'plan' : 'map'; $('nav').style.setProperty('--i', { map: 0, plan: 1, stops: 3 }[on]); for (const b of $('nav').querySelectorAll('button')) { if (b.dataset.nav === 'drive') b.disabled = !tripBtn(); else if (b.dataset.nav === on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); } }
// Liquid Glass: beim Runterscrollen wird die Leiste kleiner, beim Hochscrollen wieder groß
let lastY = 0; function navSize() { const y = Math.max(0, scrollY), d = y - lastY; if (y < 60) $('nav').classList.remove('mini'); else if (Math.abs(d) < 14) return; else $('nav').classList.toggle('mini', d > 0); lastY = y; }
{ let q = 0; const run = () => { q = 0; dockCheck(); navMark(); navSize(); }, go = () => { q ||= requestAnimationFrame(run); }; addEventListener('scroll', go, { passive: true }); addEventListener('resize', go); new ResizeObserver(go).observe($('res')); new ResizeObserver(go).observe($('form')); new MutationObserver(go).observe($('res'), { childList: true }); }
/* ---------- Kartengröße am Handy: Griff unter der Karte ziehen ---------- */
{
  const box = document.querySelector('.map'), g = $('grip'), top = () => Math.max(260, innerHeight - 84), set = (h, keep) => { h = Math.round(Math.max(180, Math.min(top(), h))); box.style.setProperty('--mh', h + 'px'); g.setAttribute('aria-valuenow', Math.round(h / innerHeight * 100)); if (keep) try { localStorage.setItem('ladekurs-karte', (h / innerHeight).toFixed(3)); } catch {} };
  const size = () => $('map').offsetHeight + g.offsetHeight, load = () => { let f = 0; try { f = +localStorage.getItem('ladekurs-karte'); } catch {} if (f > 0 && f < 1) set(f * innerHeight); };
  let from = null, wide = innerWidth, tap = 0; g.setAttribute('aria-valuemin', 0); g.setAttribute('aria-valuemax', 100); g.setAttribute('aria-valuenow', Math.round(size() / innerHeight * 100)); load();
  g.addEventListener('pointerdown', e => { if (e.button) return; g.setPointerCapture(e.pointerId); from = { y: e.clientY, h: size(), moved: false }; g.classList.add('on'); });
  g.addEventListener('pointermove', e => { if (!from) return; const d = e.clientY - from.y; if (Math.abs(d) > 4) from.moved = true; if (from.moved) set(from.h + d); });
  const end = () => { if (!from) return; g.classList.remove('on'); if (from.moved) set(size(), true); else if (Date.now() - tap < 400) { set(size() > innerHeight * .6 ? innerHeight * .4 : top(), true); tap = 0; } else tap = Date.now(); from = null; };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  g.addEventListener('keydown', e => { const d = { ArrowDown: 40, ArrowUp: -40 }[e.key]; if (d) { e.preventDefault(); set(size() + d, true); } });
  addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; load(); } });
}
new ResizeObserver(chart).observe($('res')); new ResizeObserver(() => map.invalidateSize()).observe($('map'));
function act(b) {
  const d = b.dataset, near = () => { if (innerWidth < 1180 && !docked) $('map').scrollIntoView({ behavior: 'smooth' }); };
  if ('edit' in d) { const f = b.closest('.st').querySelector('.own'); f.hidden = !f.hidden; if (!f.hidden) f.querySelector('input').focus(); }
  else if ('meteo' in d) { b.disabled = true; b.textContent = tx`Wird geladen …`; legs.clear(); reMeteo(); }
  else if ('range' in d) { map.closePopup(); wave(endOf(d.range)); near(); }
  else if ('goalauto' in d) setGoal(null);
  else if ('drive' in d) startDrive();
  else if ('resume' in d) openDrive();
  else if ('near' in d) loadNear(last.p.stops.map(q => q.s));
  else if ('leg' in d) { stage = +d.leg; phone(); }
  else if ('copy' in d) copyTrip();
  else if ('send' in d) navigator.share({ title: tx`Reiseplan`, text: trip4 }).catch(e => { if (e.name !== 'AbortError') copyTrip(); });
  else if ('reset' in d) { const S = side[dir]; S.note = null; if (d.reset) S.charge.delete(d.reset); else { S.charge.clear(); S.arrive = null; } calc(); }
  else if ('var' in d) choose(d.var);
  else if ('dir' in d) { aim(d.dir); show(true); }
  else if ('best' in d) findBest();
  else if ('hr' in d) { best.pick = best.rows[+d.hr]; drawBest(); }
  else if ('take' in d) { depOwn = true; $(last.d === 'back' ? 'rdep' : 'dep').value = local(new Date(best.pick.ms)); best = null; calc(); }
  else if ('alt' in d) { const x = b.closest('.st').querySelector('.alts'); x.hidden = !x.hidden; b.setAttribute('aria-expanded', !x.hidden); if (!x.hidden) x.innerHTML = others(d.alt); }
  else if ('swap' in d) { const [a, z] = d.swap.split('|'); pins.delete(a); side[dir].charge.delete(a); skip.add(a); skip.delete(z); pins.add(z); calc(); }
  else if ('pin' in d) { skip.delete(d.pin); pins.add(d.pin); map.closePopup(); calc(true); }
  else if ('unpin' in d) { pins.delete(d.unpin); side[dir].charge.delete(d.unpin); calc(); }
  else if ('skip' in d) { pins.delete(d.skip); side[dir].charge.delete(d.skip); skip.add(d.skip); map.closePopup(); calc(); }
  else if ('unskip' in d) { skip.delete(d.unskip); calc(); }
  else if ('wave' in d) { map.closePopup(); wave(site(d.wave)); near(); }
  else if ('show' in d) { const s = site(d.show); map.setView([s.a, s.o], Math.max(10, map.getZoom())); L.popup().setLatLng([s.a, s.o]).setContent(popup(s)).openOn(map); near(); }
}
$('res').onclick = e => { const b = e.target.closest('button'); if (b && !b.closest('.own')) act(b); };
$('res').addEventListener('input', e => {
  if (e.target.id === 'add') return addList(); if ('goal' in e.target.dataset) { const v = +e.target.value, box = e.target.closest('.dose'); box.querySelector('output').textContent = pc(v); box.querySelector('p').innerHTML = goalText(v); return; } const id = e.target.dataset.dose; if (!id) return;
  const q = last.p.stops.find(q => q.s.id === id), d = +e.target.value, box = e.target.closest('.dose'); box.querySelector('output').textContent = pc(d); box.querySelector('p').innerHTML = dose(q, d);
});
$('res').addEventListener('change', async e => { if ('goal' in e.target.dataset) { await setGoal(+e.target.value); $('goal-s')?.focus({ preventScroll: true }); return; } const id = e.target.dataset.dose; if (!id) return; const S = side[dir]; S.charge.set(id, +e.target.value); S.touch = id; S.note = null; await calc(); document.querySelector(`[data-dose="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); });
$('map').addEventListener('click', e => { const b = e.target.closest?.('.pb button'); if (b) { e.stopPropagation(); act(b); } }, true);

/* ---------- Reichweitenwelle ---------- */
map.createPane('wave').style.zIndex = 420; map.getPane('wave').style.pointerEvents = 'none';
const wv = { s: null, r: null, cur: 0, to: 0, t0: 0, raf: 0, own: false }, svg = L.svg({ pane: 'wave', padding: .5 }), still = matchMedia('(prefers-reduced-motion:reduce)');
const ring = (o) => L.polygon([], { renderer: svg, pane: 'wave', interactive: false, color: '#00a05a', ...o });
const wEmpty = ring({ weight: 2, dashArray: '5 7', opacity: .8, fill: false }), wFill = ring({ weight: 3, fillOpacity: .2 }), wPulse = [0, 1].map(() => ring({ weight: 4, fill: false })), wAll = L.layerGroup([wEmpty, wFill, ...wPulse]);
const perKm = () => num('use') * tempF() * K.speedFactor(+$('speed').value) / num('kwh');          // Prozentpunkte je km
const stopOf = () => last?.p?.ok && (wv.s.end ? { arr: 0, dep: wv.s.end === 'from' ? last.o.start : goalNow() } : last.p.stops.find(q => q.s === wv.s));
const endOf = w => ({ end: w, n: last[w].n, a: last[w].a, o: last[w].o });   // Start oder Ziel wie eine Station behandeln
function wave(s) {
  wv.s = s; wv.own = false; wv.r = K.reach(graph, [s.a, s.o], 100 / perKm()); wv.max = 100 / perKm(); wv.cur = 0; wv.t0 = performance.now();
  const q = stopOf(); $('w-soc').value = Math.round(q ? q.dep : num('max')); $('w').hidden = false; map.invalidateSize(); wAll.addTo(map); waveSet(true); cancelAnimationFrame(wv.raf); waveStep(performance.now());
}
function waveFit(km) { map.fitBounds(L.latLngBounds(wv.r.shape(km)), { padding: [16, 16], paddingTopLeft: innerWidth < 700 || docked ? [12, 12] : $('map').clientHeight < 460 ? [354, 16] : [16, 110], paddingBottomRight: docked ? [12, $('w').offsetHeight + 36] : [16, 16] }); }
function waveSet(fit) {
  const s = wv.s; if (!s) return; const soc = +$('w-soc').value, q = stopOf(), res = num('reserve'), full = soc / perKm(), low = soc <= res; wv.to = (low ? soc : soc - res) / perKm();
  for (const l of [wFill, ...wPulse]) l.setStyle({ color: low ? '#e6261f' : '#00a05a' }); $('w-n').classList.toggle('low', low);
  const n = wv.r.inside(wv.to, sites.filter(usable)), near = one(n) ? tx`${n} Supercharger in Reichweite.` : tx`Supercharger in Reichweite: ${nf(n)}.`;
  $('w-t').textContent = s.end ? s.n : title(s); $('w-n').textContent = nf(wv.to) + ' km'; $('w-k').textContent = tx`${nf(wv.to)} km mit ${pc(soc)}`; $('w-k').classList.toggle('low', low); $('w-d').textContent = low ? tx`mit ${pc(soc)}, dann ist der Akku ganz leer. Deine Reserve von ${pc(res)} ist hier schon erreicht.` + ' ' + near : tx`mit ${pc(soc)} bis ${pc(res)} Reserve. Gestrichelt: bis der Akku leer ist (${nf(full)} km).` + ' ' + near;
  const set = !q ? [] : s.end === 'from' ? [[tx`Geplant`, q.dep], [tx`Voll`, 100]] : s.end ? [[tx`Ankunft`, q.dep], [tx`Halb voll`, 50], [tx`Fast voll`, 80]] : [[tx`Ankunft`, q.arr], [tx`Geladen`, q.dep]];
  $('w-b').innerHTML = set.filter((x, i) => !i || !s.end || x[1] !== Math.round(set[0][1])).map(([t, v]) => `<button type="button" data-soc="${Math.round(v)}" aria-pressed="${Math.round(v) === soc}">${t} ${pc(v)}</button>`).join('');
  $('w-p').innerHTML = !q || !s.end ? '' : s.end === 'from' ? (soc !== Math.round(q.dep) && (dir === 'out' || soc > q.dep) ? `<button type="button" data-wstart>${tx`Mit ${pc(soc)} losfahren`}</button>` : '')
    : soc !== goalNow() ? `<p>${tx`Loslassen, dann wird die Route neu gerechnet.`}</p>` : side[dir].arrive == null ? `<p>${tx`Zieh den Regler, wenn du mit mehr Akku ankommen willst. Die Ladestopps davor werden dann angepasst.`}</p>` : `${side[dir].note ? `<p>${esc(side[dir].note())}</p>` : ''}<p>${tx`Mit ${pc(soc)} ankommen: ${goalDelta()}`}</p><button type="button" data-goalauto>${tx`Wieder automatisch`}</button>`;
  wEmpty.setLatLngs(wv.r.shape(full)); if (fit) waveFit(s.end === 'to' ? Math.max(full, wv.max * .5) : full);
}
function waveStep(now) {
  if (!wv.s) return; const quiet = still.matches, before = wv.cur;
  wv.cur = quiet ? wv.to : wv.cur + (wv.to - wv.cur) * .07; if (Math.abs(wv.to - wv.cur) < .3) wv.cur = wv.to;
  if (wv.cur !== before || !wFill.getLatLngs()[0]?.length) wFill.setLatLngs(wv.r.shape(wv.cur));
  if (!quiet) wPulse.forEach((l, i) => { const f = ((now - wv.t0) / 3400 + i / 2) % 1; l.setLatLngs(wv.r.shape(wv.cur * f)); l.setStyle({ opacity: .85 * (1 - f) }); });
  if (quiet && wv.cur === wv.to) { wv.raf = 0; return; } wv.raf = requestAnimationFrame(waveStep);
}
function waveEnd() { wv.s = null; cancelAnimationFrame(wv.raf); wv.raf = 0; wAll.remove(); wFill.setLatLngs([]); $('w').hidden = true; }
const kick = () => { if (!wv.raf && wv.s) wv.raf = requestAnimationFrame(waveStep); };
// Nach einer Neuberechnung: Ladestand des Stopps und Verbrauch übernehmen
function follow() { if (!wv.s) return; if (wv.s.end) { const e = endOf(wv.s.end); wv.s.n = e.n; if (e.a !== wv.s.a || e.o !== wv.s.o) return wave(e); wv.own = false; } const m = 100 / perKm(); if (Math.abs(m - wv.max) > .01) { wv.max = m; wv.r = K.reach(graph, [wv.s.a, wv.s.o], m); } const q = stopOf(); if (q && !wv.own) $('w-soc').value = Math.round(q.dep); waveSet(); kick(); }
$('w-soc').addEventListener('input', () => { wv.own = true; waveSet(); kick(); });
const applyGoal = () => { if (wv.s?.end === 'to' && last?.p?.ok && +$('w-soc').value !== goalNow()) setGoal(+$('w-soc').value).then(() => { if (wv.s?.end) { const km = +$('w-soc').value / perKm(); if (!map.getBounds().contains(L.latLngBounds(wv.r.shape(km)))) waveFit(km); } }); };
$('w-soc').addEventListener('change', applyGoal);
$('w-p').onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('goalauto' in b.dataset) return setGoal(null); $(dir === 'out' ? 'soc' : 'stay').value = $('w-soc').value; range(); save(); calc(); };
$('w-b').onclick = e => { const b = e.target.closest('button'); if (b) { $('w-soc').value = b.dataset.soc; wv.own = true; waveSet(); kick(); applyGoal(); } };
$('w-x').onclick = waveEnd;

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
let stale = false;
function fresh() { const r = $('res'), a = document.activeElement; if (r.contains(a) && a.tagName === 'INPUT' || r.querySelector('.alts:not([hidden]),.own:not([hidden])')) { stale = true; return; } stale = false; render(); }
$('res').addEventListener('focusout', () => setTimeout(() => { if (stale) fresh(); }, 400));
const since = t => Math.max(0, (Date.now() - new Date(t)) / 36e5);
let feed = null;
// Statuszeile; feed = letzter Abruf
function status() {
  const e = $('state'); if (!server) { e.textContent = offline ? tx`Offline: Planung mit eingebautem Straßennetz, ohne Belegung und Adresssuche.` : tx`Demo: ohne Live-Belegung und ohne Straßensuche. Beides gibt es in der Online-Version.`; return; }
  if (!feed) return; const { de, be, late, l0, n, good } = feed, out = [];
  if (de) { const k = nf(Object.keys(de.sites).length); out.push(late ? tx`Deutschland hängt ${dur(lag)} hinterher (${k} Standorte). Für den aktuellen Stand „Live in Google Maps“ antippen.` : tx`Live: Deutschland, ${k} Standorte, Stand ${clock(new Date(de.newest || de.at))}.`); } else out.push(tx`Belegung für Deutschland gerade nicht erreichbar.`);
  if (be) out.push(be.missing ? tx`Belgien ist auf GitHub noch nicht eingerichtet.` : !n ? tx`Belgien: Die Quelle nennt keine freien Säulen.` : l0 > .5 ? tx`Belgien hängt ${dur(l0)} hinterher.` : tx`Belgien, ${n} Standorte, Stand ${clock(new Date(be.at))}.`); else out.push(tx`Belegung für Belgien gerade nicht erreichbar.`);
  e.className = !good ? 'state' : late ? 'state late' : 'state on'; e.textContent = out.join(' ');
}
async function pull(first) {
  const [x, y] = await Promise.allSettled([call('live'), call('belgium')]), de = x.value, be = y.value, all = {}; let late = false, n = 0, l0 = 0;
  if (de) { lag = since(de.newest || de.at); late = lag > .5; for (const [id, l] of Object.entries(de.sites)) all[id] = { ...l, lag }; }
  // Tesla Belgien: Zuordnung über Kennung, sonst über die Lage. Meldet stundenlang niemand etwas Neues, gilt die Quelle als alt.
  if (be) { const age = since(be.at || Date.now()), quiet = be.newest ? since(be.newest) : 0; l0 = quiet > 6 ? quiet : age;
    for (const x of be.sites || []) { let s = site(x.id); if (!s) { let b = .4; for (const y of sites) { if (Math.abs(y.a - x.a) > .01) continue; const d = K.dist([y.a, y.o], [x.a, x.o]); if (d < b) { b = d; s = y; } } } if (s && !all[s.id]) { all[s.id] = { f: x.f, t: x.t, x: x.x, ts: x.ts, lag: l0 }; if (s.c === 'BE') n++; } } }
  const good = !!de || n > 0; live = good ? all : null; feed = { de, be, late, l0, n, good }; status(); labels();
  if (!first) { fresh(); if (!dlg.contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') drawDrive(); }
}
// Sprache wechseln, ohne die Planung zu verlieren
$('lang').onchange = () => {
  lang = $('lang').value; try { localStorage.setItem('ladekurs-lang', lang); } catch {} speak(); for (const k of ['in', 'out']) { const e = document.querySelector('.leaflet-control-zoom-' + k), v = k === 'in' ? tx`Vergrößern` : tx`Verkleinern`; e.title = v; e.setAttribute('aria-label', v); }
  for (const w of ['from', 'to']) { const p = place[w]; if (p.gps) p.n = tx`Mein Standort (${p.gps})`; settle[w](); } say(''); map.closePopup(); carList($('car').value); range(); learned(); status(); if (last) { draw(); render(); follow(); } else if (graph) show(); drawDrive();
};
// Säulen-Versionen: mitgelieferte Liste, Adressen und kommende Standorte nur online; höchstens alle 3 Tage frisch (großer Datensatz, deshalb erst nach dem Start)
let genDay = '';
function pairUp(list) {
  const cell = new Map(); for (const x of list) { const k = Math.floor(x[0] * 20) + ',' + Math.floor(x[1] * 20); (cell.get(k) || cell.set(k, []).get(k)).push(x); }
  // Alle Paare unter 1 km, die besten zuerst; jeder Eintrag gilt nur für eine Station (manche Standorte liegen direkt nebeneinander)
  const pairs = [], done = new Set();
  for (const s of sites) { const y = Math.floor(s.a * 20), z = Math.floor(s.o * 20); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const x of cell.get((y + i) + ',' + (z + j)) || []) { const d = Math.hypot(s.a - x[0], (s.o - x[1]) * Math.cos(s.a * Math.PI / 180)) * 111.2; if (d < 1) pairs.push([d + (x[5] === s.s ? 0 : .15), s, x]); } }
  for (const [, s, x] of pairs.sort((a, b) => a[0] - b[0])) if (!done.has(s) && !done.has(x)) { done.add(s).add(x); if (x[2] + x[3] + x[4] > 0) s.g = x.slice(2, 5); s.adr = x[6] || ''; s.shut = !!x[7]; }
}
async function versions() {
  try { const d = await get('data/versions.json'); for (const s of sites) { s.g = d.v[s.id] || null; s.shut = !!d.zu?.includes(s.id); } genDay = d.stand; } catch (e) { console.error('Versionen', e); }
  if (server) try {
    const use = d => { pairUp(d.s); soon = d.n || []; genDay = d.stand; };
    let box = null, old = null; try { box = await caches.open('ladekurs-preise'); old = await (await box.match('/standorte'))?.json(); box.delete('/versionen'); } catch {} if (old) use(old);
    if (!old || Date.now() - old.got > 3 * 864e5) setTimeout(async () => { try {
      const d = await call('versions'); use(d); markers(); drawLegend(); await box?.put('/standorte', new Response(JSON.stringify({ ...d, got: Date.now() }))).catch(() => {});
      // Eine geplante Station ist inzwischen geschlossen: neu rechnen, sonst nur die Anzeige auffrischen
      if (last?.p?.stops?.some(q => q.s.shut && !pins.has(q.s.id))) await calc(); else if (last && !$('res').contains(document.activeElement)) render(); drawDrive();
    } catch (e) { console.error('Standorte', e); $('new-m').textContent = tx`Gerade nicht erreichbar.`; } }, old ? 12000 : 2500);
  } catch {}
  drawLegend();
}
(async () => {
  try {
    try { server = (await get('api/status')).app === 'ladekurs'; } catch {}
    if (!server) try { const m = await import('./sources.js?v=19'); offline = true; await Promise.any([m.API.rates(), m.API.live()]); direct = m.API; server = true; offline = false; } catch {}
    const box = p => { const b = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of p) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };
    const [c, t, r, land, lakes] = await Promise.all([prices(), get('data/cities.json'), get('data/roads.json'), server ? [] : get('data/land.json'), server ? [] : get('data/lakes.json')]);
    sites = c; cities = t.map(x => ({ n: x[0], c: x[1], a: x[2], o: x[3], k: [norm(x[0]), norm2(x[0])] }));
    graph = K.buildGraph(r); for (const e of graph.edges) e.b4 = box(e.p.map(q => [q[1], q[0]]));
    geo.land = land.map(p => ({ p, b: box(p) })); geo.lakes = lakes.map(p => ({ p, b: box(p) }));
    for (const s of sites) { s.v = s.m.length > 1; s.base = { m: s.m, x: s.x, u: s.u }; } applyOwn(); await versions();
    if (server) { call('rates').then(x => { fx = { ...fx, ...x }; calc(); }).catch(() => {}); await pull(true); setInterval(() => document.hidden || pull(), direct ? 3e5 : 12e4); }
    else status();
    paint(); range(); await calc(true); labels(); learned(); if (D?.open) openDrive();
  } catch (e) { console.error(e); $('state').textContent = tx`Daten konnten nicht geladen werden. Lade die Seite neu.`; $('load')?.remove(); }
})();
addEventListener('online', () => { if (offline) location.reload(); });
if ('serviceWorker' in navigator && !/claude/.test(location.hostname)) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}
