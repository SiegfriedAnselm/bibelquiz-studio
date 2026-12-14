import { h } from './dom.js';
import { showHome } from './views/home.js';

const root = document.getElementById('app');

// Im Browser gibt es kein Electron-preload: dann die Browser-Version der Schnittstelle laden.
if (!window.studio) {
  const { installWebPlatform } = await import('./platform/web.js');
  await installWebPlatform();
  // Offline-Fähigkeit: App-Dateien (inkl. Root-Weiterleitung index.html) werden zwischengespeichert.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    registerServiceWorker().catch((err) => console.warn('Service Worker:', err));
  }
}

async function registerServiceWorker() {
  const sw = navigator.serviceWorker;
  // Ordner dieser Seite (…/src/renderer/), auch falls die Adresse ohne Schrägstrich am Ende aufgerufen wurde
  const appDir = new URL('./', new URL(document.baseURI)).href;
  let reg;
  try {
    reg = await sw.register('../../sw.js', { scope: '../../' });
  } catch {
    // nur falls der Hauptordner nicht erreichbar ist – dann nichts abmelden
    reg = await sw.register('sw.js');
  }
  // Ältere Versionen haben zusätzlich src/renderer/sw.js registriert. Dessen engerer Bereich hätte für die
  // App-Seiten Vorrang vor dem Root-Worker und könnte veraltete Programmteile ausliefern → abmelden.
  // Nur wenn der Root-Worker registriert ist und nur engere Bereiche darunter (nie fremde Projekte auf derselben Domain).
  if (appDir.startsWith(reg.scope) && reg.scope !== appDir) {
    for (const other of await sw.getRegistrations()) {
      if (other.scope !== reg.scope && other.scope.startsWith(reg.scope) && appDir.startsWith(other.scope)) await other.unregister();
    }
  }
  // Kurz nach dem Start im Hintergrund nachsehen, ob es neue Programmteile gibt (auch Bibel und pdf.js, für offline).
  const current = await sw.ready;
  setTimeout(() => current.active?.postMessage('precache'), 5000);
}

// Ansichten erst laden, wenn sie gebraucht werden – die Übersicht startet so mit deutlich weniger Dateien.
const views = {}; // Ladevorgänge
const ready = {}; // fertig geladene Ansichten
const load = (name) => (views[name] ||= import(`./views/${name}.js`).then((m) => (ready[name] = m), (err) => {
  delete views[name]; // z. B. offline und noch nicht gespeichert: beim nächsten Versuch neu laden
  throw err;
}));

let routeSeq = 0; // schneller Wechsel: nur die zuletzt angeforderte Ansicht wird angezeigt

async function route() {
  const seq = ++routeSeq;
  const [view, id] = location.hash.replace(/^#/, '').split('/');
  const name = { beamer: 'beamer', edit: 'editor', setup: 'setup', play: 'play', solo: 'play' }[view];
  try {
    // Erst die Ansicht laden (kann offline/bei langsamem Netz dauern), dann prüfen, ob sie noch gewünscht ist
    const mod = name && (view === 'beamer' || id) ? await load(name) : null;
    if (seq !== routeSeq) return;
    if (view === 'beamer') return await mod.showBeamer(root);
    if (view !== 'play' && view !== 'solo') ready.play?.leavePlay();
    await ready.editor?.leaveEditor(); // speichert offene Änderungen
    if (seq !== routeSeq) return;
    if (view === 'edit' && id) await mod.showEditor(root, id);
    else if (view === 'setup' && id) await mod.showSetup(root, id);
    else if (view === 'play' && id) await mod.showPlay(root, id);
    else if (view === 'solo' && id) await mod.showPlay(root, id, { solo: true });
    else await showHome(root);
  } catch (err) {
    console.error(err);
    root.replaceChildren(
      h('main', { class: 'page' },
        h('h2', {}, 'Fehler'),
        h('pre', {}, String(err.message || err)),
        h('button', { onclick: () => (location.hash = '') }, '← Zur Übersicht'),
      ),
    );
  }
}

window.addEventListener('hashchange', route);
route();
