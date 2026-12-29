// Speichert die App-Dateien, damit Ladekurs auch ohne Netz startet. Erst Netz, dann Speicher.
const NAME = 'ladekurs-19', FILES = ['./', 'app.js', 'planner.js', 'terrain.js', 'lang.js', 'qrcode.js', 'sources.js', 'leaflet/leaflet.js', 'leaflet/leaflet.css', 'data/chargers.json', 'data/versions.json', 'data/cities.json', 'data/roads.json', 'data/land.json', 'data/lakes.json', 'icon.png', 'app.webmanifest'];
const plain = u => { const x = new URL(u, location.href); x.search = ''; return x.href; };
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// Alte Versionen löschen, die gemerkten Preise behalten
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => /^ladekurs-\d+\w*$/.test(n) && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  // no-cache: immer beim Server nachfragen, ob es eine neuere Datei gibt
  const ask = e.request.mode === 'navigate' ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request, { cache: 'no-cache' });
  e.respondWith(ask.then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(NAME).then(c => c.put(plain(e.request.url), k))); } return r; }).catch(() => caches.open(NAME).then(c => c.match(plain(e.request.url))).then(r => r || Response.error())));
});
