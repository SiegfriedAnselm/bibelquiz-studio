// Service Worker der Browser-Version: macht die App nach dem ersten Besuch offline nutzbar.
// Strategie "erst Netz, dann Zwischenspeicher": Mit Internet gibt es immer die neueste Version,
// ohne Internet (z. B. im Gemeindesaal) die zuletzt geladene.
const CACHE = 'bibelquiz-studio-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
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
