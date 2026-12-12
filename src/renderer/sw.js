// Service Worker der Browser-Version: macht die App nach dem ersten Besuch offline nutzbar.
// Strategie "erst Netz, dann Zwischenspeicher": Mit Internet gibt es immer die neueste Version,
// ohne Internet (z. B. im Gemeindesaal) die zuletzt geladene.
const CACHE = 'bibelquiz-studio-v2';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    // cache: 'no-cache' – immer beim Server nachfragen, sonst liefert der Browser-Cache teils alte Dateien
    // (dann passen Programmteile nicht zusammen und Geräte zeigen Unterschiedliches)
    fetch(req.mode === 'navigate' ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(req, { cache: 'no-cache' }))
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || Response.error())),
  );
});
