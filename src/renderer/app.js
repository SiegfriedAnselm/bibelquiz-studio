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
  const appRoot = new URL('../../', location.href).href;
  let reg;
  try {
    reg = await sw.register('../../sw.js', { scope: '../../' });
  } catch {
    reg = await sw.register('sw.js'); // nur falls der Hauptordner nicht erreichbar ist
  }
  // Ältere Versionen haben zusätzlich src/renderer/sw.js registriert. Dessen engerer Bereich hätte für die
  // App-Seiten Vorrang vor dem Root-Worker und könnte veraltete Programmteile ausliefern → abmelden.
  for (const other of await sw.getRegistrations()) {
    if (other.scope !== reg.scope && other.scope.startsWith(appRoot)) await other.unregister();
  }
  // Im Hintergrund nachsehen, ob es neue Programmteile gibt (auch Bibel und pdf.js, für den Offline-Betrieb).
  reg.active?.postMessage('precache');
}

// Ansichten erst laden, wenn sie gebraucht werden – die Übersicht startet so mit deutlich weniger Dateien.
const views = {};
const load = (name) => (views[name] ||= import(`./views/${name}.js`).catch((err) => {
  delete views[name]; // z. B. offline und noch nicht gespeichert: beim nächsten Versuch neu laden
  throw err;
}));
const loaded = (name) => views[name]?.catch(() => null); // nur schon geladene Ansichten (zum Verlassen)

async function route() {
  const [view, id] = location.hash.replace(/^#/, '').split('/');
  try {
    if (view === 'beamer') return (await load('beamer')).showBeamer(root);
    if (view !== 'play' && view !== 'solo') (await loaded('play'))?.leavePlay();
    await (await loaded('editor'))?.leaveEditor(); // speichert offene Änderungen
    if (view === 'edit' && id) await (await load('editor')).showEditor(root, id);
    else if (view === 'setup' && id) await (await load('setup')).showSetup(root, id);
    else if (view === 'play' && id) await (await load('play')).showPlay(root, id);
    else if (view === 'solo' && id) await (await load('play')).showPlay(root, id, { solo: true });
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
