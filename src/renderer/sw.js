// Service Worker der Browser-Version: macht die App offline nutzbar.
// Strategie "erst Netz (mit Timeout), dann Zwischenspeicher": Mit Internet gibt es immer die neueste Version,
// bei hängendem WLAN, Offline-Betrieb oder Captive-Portal die zuletzt geladene App.
// Hängt das Netz einmal (Timeout/Fehler), wird eine Weile direkt aus dem Zwischenspeicher geliefert und
// im Hintergrund nachgefragt – sonst wartet beim Start jede Datei einzeln bis zum Timeout.
// Beim Installieren und bei jedem Start werden alle Programmteile (auch Bibel und pdf.js) vorab gespeichert,
// damit offline auch das funktioniert, was vorher noch nie geöffnet wurde.
const CACHE = 'bibelquiz-studio-v4';
const FETCH_TIMEOUT_MS = 4000;
const PRECACHE_TIMEOUT_MS = 60000;
const OFFLINE_GRACE_MS = 30000;

// Alle Programmdateien relativ zum Hauptordner (dort liegt index.html). scripts/test.js prüft, dass die Liste vollständig ist.
const PRECACHE = [
  'index.html',
  'src/renderer/',
  'src/renderer/index.html',
  'src/renderer/app.js',
  'src/renderer/dom.js',
  'src/renderer/pdfpages.js',
  'src/renderer/styles.css',
  'src/renderer/stage.css',
  'src/renderer/manifest.webmanifest',
  'src/renderer/icon.svg',
  'src/renderer/icon-192.png',
  'src/renderer/icon-512.png',
  'src/renderer/apple-touch-icon.png',
  'src/renderer/platform/web.js',
  'src/renderer/views/beamer.js',
  'src/renderer/views/editor.js',
  'src/renderer/views/home.js',
  'src/renderer/views/play.js',
  'src/renderer/views/setup.js',
  'src/renderer/views/sheet-edit.js',
  'src/renderer/game/engine.js',
  'src/renderer/game/keys.js',
  'src/renderer/game/sound.js',
  'src/renderer/game/stage.js',
  'src/renderer/vendor/pdfjs/pdf.min.mjs',
  'src/renderer/vendor/pdfjs/pdf.worker.min.mjs',
  'src/shared/answers.js',
  'src/shared/bible.js',
  'src/shared/cheatsheet.js',
  'src/shared/model.js',
  'src/shared/pool/extra.js',
  'src/shared/pool/index.js',
  'src/shared/pool/seed.js',
  'src/shared/sheet-match.js',
  'src/shared/sounds.js',
  'src/shared/transfer.js',
  'src/shared/zip.js',
  'src/shared/bibel/luther1912.js',
];

// Hauptordner der App: Der Root-Worker (sw.js) liegt dort; falls nur src/renderer/sw.js registriert werden konnte, zwei Ebenen höher.
const ROOT = new URL(/\/src\/renderer\/sw\.js$/.test(self.location.pathname || '') ? '../../' : './', self.location.href);

let offlineUntil = 0; // bis wann das Netz als "hängt" gilt (nur im Speicher; ein neu gestarteter Worker fragt wieder zuerst das Netz)
let precaching = null;

function fetchWithTimeout(request, ms = FETCH_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(request, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

// Gleiche Datei auf dem Server wie im Zwischenspeicher? (ETag bzw. Last-Modified) – dann nicht neu schreiben (Bibel: 4 MB).
function sameVersion(a, b) {
  if (!a || !b) return false;
  const etag = a.headers.get('etag');
  if (etag) return etag === b.headers.get('etag');
  const lm = a.headers.get('last-modified');
  return Boolean(lm) && lm === b.headers.get('last-modified');
}

/** Lädt alle Programmdateien in den Zwischenspeicher (nur was sich geändert hat). Fehler einzelner Dateien sind egal. */
function precacheAll() {
  precaching ||= (async () => {
    const c = await caches.open(CACHE);
    await Promise.allSettled(PRECACHE.map(async (rel) => {
      const url = new URL(rel, ROOT).href;
      const isPage = rel === '' || rel.endsWith('/') || /\.html$/.test(rel);
      const req = new Request(url, { cache: 'no-cache', credentials: 'same-origin' });
      const res = await fetchWithTimeout(req, PRECACHE_TIMEOUT_MS);
      if (!(await isValidAppResponse({ url, mode: isPage ? 'navigate' : 'no-cors' }, res))) return;
      if (sameVersion(res, await c.match(url))) return;
      await c.put(url, res);
    }));
  })().finally(() => { precaching = null; });
  return precaching;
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
      await precacheAll().catch(() => {});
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

// Die App meldet sich nach jedem Start: dann im Hintergrund prüfen, ob es neue Programmteile gibt.
self.addEventListener('message', (event) => {
  if (event.data === 'precache') event.waitUntil(precacheAll().catch(() => {}));
});

/** Hintergrund-Abgleich: holt die Datei vom Server und speichert sie, wenn sie passt. */
async function refreshInBackground(req, netReq) {
  const res = await fetchWithTimeout(netReq);
  offlineUntil = 0;
  if (res.ok && (await isValidAppResponse(req, res))) await (await caches.open(CACHE)).put(req, res);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    // cache: 'no-cache' – immer beim Server nachfragen, sonst liefert der Browser-Cache teils alte Dateien
    // (dann passen Programmteile nicht zusammen und Geräte zeigen Unterschiedliches)
    const netReq = req.mode === 'navigate'
      ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      : new Request(req, { cache: 'no-cache' });
    // Netz hing eben noch: sofort aus dem Zwischenspeicher, im Hintergrund nachfragen (aktualisiert den Speicher).
    if (Date.now() < offlineUntil) {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) {
        event.waitUntil(refreshInBackground(req, netReq).catch(() => {}));
        return cached;
      }
    }
    try {
      const res = await fetchWithTimeout(netReq);
      offlineUntil = 0;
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
      offlineUntil = Date.now() + OFFLINE_GRACE_MS;
      const hit = await caches.match(req, { ignoreSearch: true });
      return hit || Response.error();
    }
  })());
});
