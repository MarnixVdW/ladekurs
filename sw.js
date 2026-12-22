// Speichert die App-Dateien, damit Ladekurs auch ohne Netz startet. Erst Netz, dann Speicher.
const NAME = 'ladekurs-3', FILES = ['./', 'app.js', 'planner.js', 'qrcode.js', 'sources.js', 'leaflet/leaflet.js', 'leaflet/leaflet.css', 'data/chargers.json', 'data/cities.json', 'data/roads.json', 'data/land.json', 'data/lakes.json', 'icon.png', 'app.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(NAME).then(c => c.put(e.request, k))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
