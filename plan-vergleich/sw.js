// Hält die App für den Betrieb ohne Internet bereit
const V = "plan-vergleich-fe26aeab5c", D = ["app.js", "index.html", "lizenzen.txt", "manifest.webmanifest", "symbol-180.png", "symbol-192.png", "symbol-512.png", "vendor/daten.js", "vendor/jspdf.js", "vendor/pdf.js", "vendor/pdf.worker.js"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(['./', ...D].map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((kk) => Promise.all(kk.filter((k) => k.startsWith('plan-vergleich-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => { const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return; e.respondWith(caches.open(V).then(async (c) => (await c.match(r, { ignoreSearch: true })) ?? fetch(r))); });
