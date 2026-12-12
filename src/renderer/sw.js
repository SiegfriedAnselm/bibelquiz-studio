// Service Worker der Browser-Version: macht die App nach dem ersten Besuch offline nutzbar.
// Strategie "erst Netz (mit Timeout), dann Zwischenspeicher": Mit Internet gibt es immer die neueste Version,
// bei hängendem WLAN, Offline-Betrieb oder Captive-Portal die zuletzt geladene App.
const CACHE = 'bibelquiz-studio-v3';
const FETCH_TIMEOUT_MS = 4000;

function fetchWithTimeout(request, ms = FETCH_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(request, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

async function isValidAppResponse(req, res) {
  if (!res || !res.ok) return false;
  // Captive-Portal-Redirect auf eine fremde Origin niemals cachen oder als App ausliefern
  if (res.redirected && res.url) {
    try {
      if (new URL(res.url).origin !== self.location.origin) return false;
    } catch {
      return false;
    }
  }
  const url = new URL(req.url);
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  const isHtml = ct.includes('text/html') || ct.includes('application/xhtml');

  if (req.mode === 'navigate') {
    // Navigationen müssen Same-Origin-Antworten (type === 'basic') mit App-HTML sein
    if (res.type && res.type !== 'basic') return false;
    if (ct && !isHtml) return false;
    try {
      const text = await res.clone().text();
      if (!/Bibelquiz/i.test(text)) return false;
    } catch {
      return false;
    }
    return true;
  }

  // Nicht-Navigation: niemals fremde CORS-/opaque-Antwort oder HTML statt JS/CSS/JSON/Bild/Audio cachen
  if (res.type && res.type !== 'basic' && res.type !== 'default') return false;
  if (isHtml && !/\.html?$/i.test(url.pathname)) return false;
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // Falls unter Root-Scope registriert, auch die Root-Weiterleitung (index.html) offline vorhalten
      const scope = self.registration?.scope;
      if (scope) {
        try {
          const req = new Request(scope, { cache: 'no-cache', credentials: 'same-origin' });
          const res = await fetchWithTimeout(req);
          if (await isValidAppResponse({ url: scope, mode: 'navigate' }, res)) {
            const c = await caches.open(CACHE);
            await c.put(req, res);
          }
        } catch {}
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    // cache: 'no-cache' – immer beim Server nachfragen, sonst liefert der Browser-Cache teils alte Dateien
    // (dann passen Programmteile nicht zusammen und Geräte zeigen Unterschiedliches)
    const netReq = req.mode === 'navigate'
      ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      : new Request(req, { cache: 'no-cache' });
    try {
      const res = await fetchWithTimeout(netReq);
      if (res.ok) {
        if (await isValidAppResponse(req, res)) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        }
        // 200 OK, aber unpassend (z. B. Captive-Portal): nicht cachen, stattdessen Offline-Cache nutzen
        const cached = await caches.match(req, { ignoreSearch: true });
        return cached || Response.error();
      }
      // 5xx: lieber Offline-Cache als Serverfehler; 4xx (z. B. 404) direkt weiterreichen ohne zu cachen
      if (res.status >= 500) {
        const cached = await caches.match(req, { ignoreSearch: true });
        if (cached) return cached;
      }
      return res;
    } catch {
      const hit = await caches.match(req, { ignoreSearch: true });
      return hit || Response.error();
    }
  })());
});
