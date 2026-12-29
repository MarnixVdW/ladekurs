// Abruf aller Quellen. Läuft im Server (Node) und direkt im Browser, etwa als App auf dem iPhone.
const env = globalThis.process?.env || {};
const SRC = {
  ocpdb: env.OCPDB_URL || 'https://api.mobidata-bw.de/ocpdb/api/public/ocpi/3.0/locations?source_uid=datex2_tesla&limit=1000',
  prices: env.PRICES_URL || 'https://raw.githubusercontent.com/Niek/tesla-superchargers/main/superchargers-with-pricing.json',
  osrm: env.OSRM_URL || 'https://router.project-osrm.org',
  photon: env.PHOTON_URL || 'https://photon.komoot.io',
  nominatim: env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org',
  swiss: env.SWISS_URL || 'https://api3.geo.admin.ch',
  meteo: env.METEO_URL || 'https://api.open-meteo.com',
  versions: env.VERSIONS_URL || 'https://supercharge.info/service/supercharge/allSites',
  overpass: env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter',
  rates: env.RATES_URL || 'https://api.frankfurter.dev/v1/latest',
};
const get = async (u, ms = 25000) => { const r = await fetch(u, { headers: globalThis.process ? { 'User-Agent': 'Ladekurs/0.2 (privater Prototyp)' } : {}, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw Object.assign(Error(r.status + ' ' + new URL(u).host), { limit: r.status === 429 ? (await r.text().catch(() => '')).match(/minutely|hourly|daily|concurrent/i)?.[0].toLowerCase() || 'unknown' : '' }); return r.json(); };

// Zwischenspeicher: schont die Quellen; bei Ausfall gilt der letzte Stand bis zu `keep`
const store = new Map();
export function tidy() { if (store.size > 3000) for (const k of [...store.keys()].slice(0, 1000)) if (/^[rg]/.test(k) && k !== 'rates') store.delete(k); }
function cached(key, ttl, keep, fn) {
  const c = store.get(key) || {}; store.set(key, c); const age = Date.now() - (c.at || 0);
  if (c.val && age < ttl) return c.val;
  c.run ||= fn().then(v => { c.val = v; c.at = Date.now(); return v; }).finally(() => { c.run = null; });
  return c.run.catch(e => { if (c.val && age < keep) return c.val; throw e; });
}
const MIN = 6e4, HOUR = 36e5;

async function loadLive() {
  const sites = {}; let next = SRC.ocpdb, newest = '';
  for (let n = 0; next && n < 10; n++) {
    const d = await get(next);
    for (const l of d.items) {
      let f = 0, t = 0, x = 0, known = 0, ts = '';
      for (const p of l.charging_pool || []) for (const e of p.evses || []) {
        if (e.status === 'REMOVED' || e.status === 'PLANNED') continue; t++;
        if (!['UNKNOWN', 'STATIC'].includes(e.status)) known++;
        if (e.status === 'AVAILABLE') f++; if (e.status === 'OUTOFORDER' || e.status === 'INOPERATIVE') x++;
        if ((e.status_last_updated || '') > ts) ts = e.status_last_updated;
      }
      if (known) sites[l.original_id] = { f, t, x, ts };
      if (ts > newest) newest = ts;
    }
    next = d.items.length && d.next_path ? new URL(d.next_path, SRC.ocpdb).href : null;
  }
  return { at: new Date().toISOString(), newest, sites };
}
// Belgien: im Server direkt bei Tesla, im Browser aus dem Zweig „live“ des eigenen GitHub-Repositorys (siehe github-belgien.yml)
async function loadBE() {
  if (globalThis.process?.versions?.node) return (await import('./belgien.mjs')).loadBelgium();
  const h = location.hostname, m = h.match(/^([a-z0-9-]+)\.github\.io$/i); if (!m) throw Error('keine GitHub-Seite');
  const repo = location.pathname.split('/')[1] || h, r = await fetch(`https://raw.githubusercontent.com/${m[1]}/${repo}/live/belgien.json`, { signal: AbortSignal.timeout(15000) });
  if (r.status === 404) return { missing: true, sites: [] }; if (!r.ok) throw Error(r.status); return r.json();
}
const hour = s => +s.slice(0, 2) + +s.slice(3, 5) / 60;
function bands(p) { const m = []; for (const t of p.tou || []) { const b = [+hour(t.start).toFixed(2), ...t.rates]; if (!m.length || m.at(-1).slice(1).join() !== b.slice(1).join()) m.push(b); } return m.length > 1 ? m : [[0, ...(m[0]?.slice(1) || p.rates)]]; }
async function loadPrices() {
  const d = Object.values(await get(SRC.prices, 60000)); if (d.length < 500) throw Error('Preisliste unvollständig');
  let day = ''; const sites = d.filter(s => s.prices?.member && s.prices?.user).map(s => { if (s.updatedAt > day) day = s.updatedAt; return { id: s.locationGUID, t: s.trtId, n: s.name, c: s.countryCode, a: s.location.latitude, o: s.location.longitude, k: s.power, s: s.stalls, cur: s.prices.member.currency, u: s.prices.member.metric, m: bands(s.prices.member), x: bands(s.prices.user) }; });
  return { stand: new Date(day).toLocaleDateString('de-DE'), sites };
}
// Standortdaten aus supercharge.info (Gemeinschaftsprojekt, großer Datensatz), nur die Region:
// s = offen: [Breite, Länge, V2, V3, V4, Säulen, Adresse, 1 = vorübergehend geschlossen], n = kommend: [Breite, Länge, Name, 1 Bau / 2 genehmigt / 3 geplant, Säulen, V2, V3, V4, Adresse, Tage im Status, 1 = für alle Marken]
async function loadVersions() {
  const d = await get(SRC.versions, 60000); if (!Array.isArray(d) || d.length < 3000) throw Error('Standortliste unvollständig');
  const near = d.filter(x => x.gps?.latitude > 27 && x.gps.latitude < 73 && x.gps.longitude > -28 && x.gps.longitude < 50), n3 = x => [x.stalls?.v2 || 0, x.stalls?.v3 || 0, x.stalls?.v4 || 0], txt = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const adr = x => { const a = x.address || {}; return [txt(a.street, 90), txt([a.zip, a.city].filter(Boolean).join(' '), 70)].filter(Boolean).join(', '); }, NEW = { CONSTRUCTION: 1, PERMIT: 2, PLAN: 3 };
  const s = near.filter(x => ['OPEN', 'EXPANDING', 'CLOSED_TEMP'].includes(x.status)).map(x => [x.gps.latitude, x.gps.longitude, ...n3(x), x.stallCount || 0, adr(x), x.status === 'CLOSED_TEMP' ? 1 : 0]);
  if (s.filter(x => x[2] + x[3] + x[4]).length < 800) throw Error('Standortliste unvollständig');
  return { stand: new Date().toISOString().slice(0, 10), s, n: near.filter(x => NEW[x.status]).map(x => [x.gps.latitude, x.gps.longitude, txt(x.name, 90), NEW[x.status], x.stallCount || 0, ...n3(x), adr(x), x.statusDays || 0, x.otherEVs ? 1 : 0]) };
}
async function loadRoute(a, b) {
  const d = await get(`${SRC.osrm}/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson&annotations=distance,duration`);
  const r = d.routes?.[0]; if (!r) throw Error('keine Route');
  const c = r.geometry.coordinates, D = r.legs.flatMap(l => l.annotation.distance), T = r.legs.flatMap(l => l.annotation.duration), out = { p: [], km: [], h: [], e: [] };
  let km = 0, h = 0, lastKm = -1; const fd = r.distance / 1000 / (D.reduce((x, y) => x + y, 0) || 1), ft = r.duration / 3600 / (T.reduce((x, y) => x + y, 0) || 1);
  c.forEach((q, i) => { if (i) { km += (D[i - 1] || 0) * fd; h += (T[i - 1] || 0) * ft; } if (km - lastKm > .15 || i === c.length - 1) { out.p.push([q[1], q[0]]); out.km.push(+km.toFixed(3)); out.h.push(+h.toFixed(5)); lastKm = km; } });
  out.e = out.km; return out;
}
// Adressen: Photon (Vorschläge beim Tippen), sonst swisstopo (Schweiz); Nominatim nur auf Enter, weil dort keine Vorschläge erlaubt sind
const uniq = a => a.filter((x, i) => x && a.indexOf(x) === i).join(', ');
const photon = async (s, l = 'de') => (await get(`${SRC.photon}/api/?lang=${['de', 'en', 'fr'].includes(l) ? l : 'default'}&limit=7&q=${encodeURIComponent(s)}`, 7000)).features.map(f => { const p = f.properties, st = p.street ? p.street + (p.housenumber ? ' ' + p.housenumber : '') : p.name || ''; return { n: uniq([p.name !== p.street ? p.name : '', st, p.city || p.town || p.village]), d: uniq([p.postcode, p.state, p.countrycode]), c: p.countrycode, nr: !!p.housenumber, a: f.geometry.coordinates[1], o: f.geometry.coordinates[0] }; });
const plain = s => s.toLowerCase().replace(/<[^>]+>/g, ' ').replace(/ß/g, 'ss').replace(/str\.|straße/g, 'strasse').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); // Schweizer Treffer nur, wenn alle Wörter passen
const swiss = async s => (await get(`${SRC.swiss}/rest/services/api/SearchServer?type=locations&origins=address&sr=4326&limit=5&searchText=${encodeURIComponent(s)}`, 7000)).results.filter(r => { const t = plain(r.attrs.label).split(' '); return plain(s).split(' ').every(w => ['schweiz', 'ch'].includes(w) || t.some(x => /^\d/.test(w) ? x === w : x.startsWith(w))); }).map(r => ({ n: r.attrs.label.replace(/ <b>/, ', ').replace(/<[^>]+>/g, ''), d: 'CH', c: 'CH', nr: true, a: r.attrs.lat, o: r.attrs.lon }));
const nominatim = async (s, l = 'de') => (await get(`${SRC.nominatim}/search?format=jsonv2&addressdetails=1&accept-language=${l}&limit=5&q=${encodeURIComponent(s)}`, 9000)).map(r => { const p = r.address || {}, city = p.city || p.town || p.village || p.municipality; return { n: uniq([p.road ? p.road + (p.house_number ? ' ' + p.house_number : '') : r.name, city]), d: uniq([p.postcode, p.state, (p.country_code || '').toUpperCase()]), c: (p.country_code || '').toUpperCase(), nr: !!p.house_number, a: +r.lat, o: +r.lon }; });
async function geocode(s, full, l) {
  let list = [], failed = 0; const wantsNr = /\d/.test(s);
  for (const f of full ? [photon, swiss, nominatim] : [photon, swiss]) {
    try { const r = await f(s, l); list = wantsNr ? [...list, ...r].sort((a, b) => b.nr - a.nr) : [...list, ...r]; } catch (e) { failed++; console.error('Adresssuche', f.name, e.message); }
    if (wantsNr ? list.some(x => x.nr) : list.length) break;
  }
  if (!list.length && failed) throw Error('Adresssuche nicht erreichbar');
  return { list: list.slice(0, 7) };
}
// Höhe (Copernicus GLO-90) und Wetter von Open-Meteo; pts = "lat,lon;lat,lon"
const many = s => { const p = (s || '').split(';').map(x => x.split(',').map(Number)); if (!p.length || p.length > 100 || p.some(x => x.length !== 2 || !x.every(Number.isFinite))) throw Object.assign(Error('Koordinaten fehlen'), { code: 400 }); return `latitude=${p.map(x => x[0])}&longitude=${p.map(x => x[1])}`; };
async function loadWeather(pts, from, to) {
  if (![from, to].every(x => /^\d{4}-\d\d-\d\dT\d\d:00$/.test(x || ''))) throw Object.assign(Error('Zeit fehlt'), { code: 400 });
  const d = await get(`${SRC.meteo}/v1/forecast?${many(pts)}&hourly=temperature_2m,wind_speed_10m,wind_direction_10m&start_hour=${from}&end_hour=${to}&timezone=UTC`, 12000);
  return [d].flat().map(x => { const h = x.hourly, r = Math.PI / 180; return { T: h.temperature_2m, U: h.wind_speed_10m.map((w, i) => -w * Math.sin(h.wind_direction_10m[i] * r)), V: h.wind_speed_10m.map((w, i) => -w * Math.cos(h.wind_direction_10m[i] * r)) }; });
}
// Andere Schnelllader (CCS) rund um Stationen, aus OpenStreetMap. Eine Anfrage für alle Punkte, keine automatische Wiederholung:
// der Dienst ist ein Gemeinschaftsprojekt und sperrt Apps, die nach einer Absage sofort wieder fragen.
const kw = t => { const v = String(t || '').split(';').map(x => { const n = parseFloat(x.replace(',', '.')); return !(n > 0) ? 0 : /mw/i.test(x) ? n * 1000 : /kw/i.test(x) || n < 1000 ? n : n / 1000; }); return Math.round(Math.max(0, ...v)); };
const count = t => String(t || '').split(';').reduce((a, x) => a + (parseInt(x) || 0), 0);
const apart = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180)) * 111.2;
async function loadNear(P) {
  const d = await get(`${SRC.overpass}?data=${encodeURIComponent(`[out:json][timeout:20];(${P.map(p => `nwr(around:8000,${p[0]},${p[1]})["amenity"="charging_station"]["socket:type2_combo"];`).join('')});out center tags 600;`)}`, 25000);
  if (!Array.isArray(d.elements) || d.remark && !d.elements.length) throw Error('OpenStreetMap antwortet unvollständig');
  const all = d.elements.map(e => { const t = e.tags || {}, c = e.center || e, name = t.brand || t.operator || t.network || t.name; return { t, a: c.lat, o: c.lon, n: name, s: t['addr:street'] ? [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ') + (t['addr:city'] ? ', ' + t['addr:city'] : '') : '', kw: kw(t['socket:type2_combo:output']) || kw(t['charging_station:output']) || kw(t.maxpower), c: count(t['socket:type2_combo']) }; })
    .filter(x => Number.isFinite(x.a) && Number.isFinite(x.o) && x.n && t2(x.t) && !(x.kw && x.kw < 50));
  return P.map(p => {
    const out = [];
    for (const { t, ...x } of all.map(x => ({ ...x, d: +apart(p, [x.a, x.o]).toFixed(2) })).filter(x => x.d <= 8).sort((a, b) => a.d - b.d)) { const y = out.find(y => y.n === x.n && apart([y.a, y.o], [x.a, x.o]) < .25); if (y) { y.kw = Math.max(y.kw, x.kw); y.c += x.c; y.s ||= x.s; } else out.push(x); }
    // Nah und schnell zuerst; unbekannte oder kleine Leistung zählt wie ein Umweg
    const w = x => x.d + (!x.kw ? 1.5 : x.kw < 100 ? 1 : 0); return out.sort((a, b) => w(a) - w(b)).slice(0, 12);
  });
}
const t2 = t => !/tesla/i.test([t.brand, t.operator, t.network, t.name].join(' ')) && !/^(private|no|permit)$/.test(t.access || '') && !/^(private|no)$/.test(t.motorcar || '') && t['socket:type2_combo'] !== 'no';
const point = s => { const p = (s || '').split(',').map(Number); if (p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0]) > 90 || Math.abs(p[1]) > 180) throw Object.assign(Error('Koordinaten fehlen'), { code: 400 }); return p; };
export const API = {
  status: () => ({ app: 'ladekurs' }),
  live: () => cached('live', 90e3, 15 * MIN, loadLive),
  belgium: () => cached('belgium', 3 * MIN, HOUR, loadBE),
  chargers: () => cached('prices', 6 * HOUR, 72 * HOUR, loadPrices),
  versions: () => cached('versions', 72 * HOUR, 9000 * HOUR, loadVersions),
  rates: () => cached('rates', 12 * HOUR, 240 * HOUR, async () => ({ EUR: 1, ...(await get(SRC.rates)).rates })),
  route: q => { const a = point(q.get('from')), b = point(q.get('to')); return cached('r' + a + b, 24 * HOUR, 48 * HOUR, () => loadRoute(a, b)); },
  elevation: q => { const p = q.get('pts'); return cached('ge' + p, 720 * HOUR, 9000 * HOUR, async () => (await get(`${SRC.meteo}/v1/elevation?${many(p)}`, 12000)).elevation.map(x => Number.isFinite(x) ? x : 0)); },
  weather: q => { const p = q.get('pts'), a = q.get('from'), b = q.get('to'); return cached('gw' + p + a + b, HOUR, 6 * HOUR, () => loadWeather(p, a, b)); },
  near: q => { const s = q.get('pts') || '', P = s.split(';').map(point); if (P.length > 25) throw Object.assign(Error('zu viele Punkte'), { code: 400 }); return cached('gn' + s, 24 * HOUR, 72 * HOUR, () => loadNear(P)); },
  geocode: q => { const s = (q.get('q') || '').trim().slice(0, 140), full = q.has('full'), l = /^(de|en|fr|nl)$/.test(q.get('lang')) ? q.get('lang') : 'de'; return s.length < 3 ? { list: [] } : cached('g' + l + full + s.toLowerCase(), 24 * HOUR, 48 * HOUR, () => geocode(s, full, l)); },
  health: async () => Object.fromEntries(await Promise.all(Object.entries(CHECKS).map(async ([k, f]) => [k, await f().then(() => 'ok', e => e.message)]))),
};
export const CHECKS = { Belegung: () => API.live(), 'Belegung Belgien': async () => { const d = await API.belgium(); if (!d.sites.length) throw Error('Quelle nennt keine freien Säulen'); }, Preise: () => API.chargers(), Route: () => API.route(new URLSearchParams('from=48.137,11.575&to=48.37,10.9')), Adressen: () => photon('Marienplatz 8 München'), Wechselkurse: () => API.rates(), 'Höhe und Wetter': () => API.elevation(new URLSearchParams('pts=48.14,11.58')) };
