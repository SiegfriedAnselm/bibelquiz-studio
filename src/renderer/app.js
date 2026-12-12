import { h } from './dom.js';
import { showHome } from './views/home.js';
import { showSetup } from './views/setup.js';
import { showPlay, leavePlay } from './views/play.js';
import { showBeamer } from './views/beamer.js';
import { showEditor, leaveEditor } from './views/editor.js';

const root = document.getElementById('app');

// Im Browser gibt es kein Electron-preload: dann die Browser-Version der Schnittstelle laden.
if (!window.studio) {
  const { installWebPlatform } = await import('./platform/web.js');
  await installWebPlatform();
  // Offline-Fähigkeit: App-Dateien (inkl. Root-Weiterleitung index.html) werden beim ersten Besuch zwischengespeichert.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('../../sw.js', { scope: '../../' })
      .catch(() => navigator.serviceWorker.register('sw.js'))
      .catch((err) => console.warn('Service Worker:', err));
  }
}

async function route() {
  const [view, id] = location.hash.replace(/^#/, '').split('/');
  if (view === 'beamer') return showBeamer(root);
  if (view !== 'play' && view !== 'solo') leavePlay();
  try {
    await leaveEditor(); // speichert offene Änderungen
    if (view === 'edit' && id) await showEditor(root, id);
    else if (view === 'setup' && id) await showSetup(root, id);
    else if (view === 'play' && id) await showPlay(root, id);
    else if (view === 'solo' && id) await showPlay(root, id, { solo: true });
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
