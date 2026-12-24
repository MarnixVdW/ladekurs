// Freie Säulen aus der Schnittstelle, die Tesla im belgischen Datenportal veröffentlicht:
// https://transportdata.be/dataset/tesla-api   (kostenlos, Nutzungsbedingung dort: „Contract“)
// Der Schlüssel steht dort öffentlich. Ändert Tesla ihn, hier ersetzen oder TESLA_BE_TOKEN setzen.
// Läuft nur in Node: im Server oder als GitHub Action (node belgien.mjs > belgien.json).
const URL_BE = process.env.TESLA_BE_URL || 'https://charging-roaming-data.tesla.com/ocpi/cpo/2.2.1/locations';
const TOKEN = process.env.TESLA_BE_TOKEN || 'ODhiZmM0ZjQtOGFmMS00YzY0LTg4MmItMWQyOTQ2YjE2OTcz';

export function summarize(list) {
  const out = [];
  for (const l of list) {
    let f = 0, t = 0, x = 0, known = 0, ts = '';
    for (const e of l.evses || []) {
      if (e.status === 'REMOVED' || e.status === 'PLANNED') continue; t++;
      if (e.status && e.status !== 'UNKNOWN') known++;
      if (e.status === 'AVAILABLE') f++; if (e.status === 'OUTOFORDER' || e.status === 'INOPERATIVE') x++;
      if ((e.last_updated || '') > ts) ts = e.last_updated;
    }
    const a = +l.coordinates?.latitude, o = +l.coordinates?.longitude;
    if (t && Number.isFinite(a) && Number.isFinite(o)) out.push({ id: String(l.id), a, o, f, t, x, known, ts });
  }
  return out;
}
export async function loadBelgium() {
  const all = new Map(); let next = URL_BE;
  for (let n = 0; next && n < 30; n++) {
    const r = await fetch(next, { headers: { Authorization: 'Token ' + TOKEN, 'User-Agent': 'Ladekurs/0.6 (privater Prototyp)' }, signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw Error(`${r.status} ${new URL(next).host}`);
    const d = await r.json(); if (!Array.isArray(d.data)) throw Error('unerwartete Antwort: ' + (d.status_message || d.status_code || 'ohne Daten'));
    const before = all.size; for (const l of d.data) all.set(l.id, l); if (all.size === before) break;
    const m = (r.headers.get('link') || '').match(/<([^>]+)>\s*;\s*rel="?next"?/i), u = m && new URL(m[1], next);
    next = u && u.host === new URL(URL_BE).host ? u.href : null;   // Schlüssel nie an fremde Adressen schicken
  }
  const sum = summarize([...all.values()]), sites = sum.filter(s => s.known).map(({ known, ...s }) => s);
  return { at: new Date().toISOString(), total: sum.length, newest: sites.reduce((m, s) => s.ts > m ? s.ts : m, ''), sites };
}
if (/belgien\.mjs$/.test(process.argv[1] || '')) {
  const d = await loadBelgium(); console.log(JSON.stringify(d));
  console.error(d.sites.length ? `OK: ${d.sites.length} von ${d.total} Standorten melden freie Säulen, zusammen ${d.sites.reduce((a, s) => a + s.f, 0)} von ${d.sites.reduce((a, s) => a + s.t, 0)} frei.` : `Die Schnittstelle antwortet mit ${d.total} Standorten, nennt aber keine freien Säulen.`);
}
