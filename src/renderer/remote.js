// Moderator-Tablet: dieselbe Moderatoransicht wie am Laptop, über das WLAN (Seite /mod?k=… vom Handy-Server).
// Das Spiel selbst läuft am Laptop weiter – Ton, Beamer und Speichern bleiben dort. Das Tablet bekommt Quiz und
// Spielstand per Server-Sent Events und schickt jeden Knopfdruck als Aktion an den Laptop.
import { h } from './dom.js';
import { showPlay, leavePlay } from './views/play.js';

const key = new URLSearchParams(location.search).get('k') || '';
const q = `k=${encodeURIComponent(key)}`;
const root = document.getElementById('app');
const banner = document.getElementById('remote-offline');

let quiz = null;
let state = null;
let shownQuizId = null;
let listener = null;
let bannerTimer = null;

function showBanner(text, ms = 0) {
  banner.textContent = text;
  banner.classList.toggle('show', Boolean(text));
  clearTimeout(bannerTimer);
  if (text && ms) bannerTimer = setTimeout(() => showBanner(''), ms);
}

/** Aktion am Laptop ausführen. Fehler erscheinen kurz unten im Band. */
async function call(method, args = []) {
  try {
    const res = await fetch(`/mod/api/call?${q}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method, args }),
    });
    const result = await res.json();
    if (!result.ok) showBanner(result.error || 'Hat nicht geklappt.', 4000);
    return result;
  } catch {
    showBanner('Keine Verbindung zum Laptop.', 4000);
    return { ok: false };
  }
}

const noop = () => {};
const off = () => noop;
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
window.studio = {
  platform: 'remote',
  loadQuiz: async () => clone(quiz),
  loadGame: async () => clone(state?.game),
  saveGame: async () => {},
  saveQuiz: async () => {},
  mediaUrl: (quizId, rel) =>
    rel ? `/mod/media/${encodeURIComponent(quizId)}/${rel.split('/').map(encodeURIComponent).join('/')}?${q}` : null,
  openExternal: (url) => call('openExternal', [url]),
  appInfo: async () => ({ platform: 'remote', displays: 1 }),
  openBeamer: async () => ({}),
  closeBeamer: async () => {},
  toggleBeamerFullscreen: noop,
  toggleFullscreen: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(noop),
  broadcast: noop,
  onBeamerKey: off,
  onBeamerClosed: off,
  startPhones: async () => ({ unsupported: true }),
  phoneState: noop,
  onPhoneAction: off,
  onPhoneClients: off,
  startModerator: async () => ({ unsupported: true }),
  modState: noop,
  onModCall: off,
  onModClients: off,
};

const remote = {
  call,
  subscribe(fn) {
    listener = fn;
  },
};

function waiting(text) {
  leavePlay();
  listener = null;
  shownQuizId = null;
  root.replaceChildren(
    h('main', { class: 'page narrow remote-wait' },
      h('h1', {}, '📲 Bibelquiz – Moderation'),
      h('p', {}, text),
      h('p', { class: 'muted small' }, 'Diese Seite bleibt offen und verbindet sich von selbst, sobald am Laptop ein Spiel läuft.'),
    ),
  );
}

let loading = false;
async function apply() {
  if (loading) return; // nach dem Laden wird der neueste Stand nachgereicht
  if (!state || !quiz || quiz.id !== state.quizId) return waiting('Am Laptop ist gerade kein Spiel offen.');
  if (shownQuizId === state.quizId && listener) {
    return listener({ quiz: clone(quiz), game: clone(state.game), phone: state.phone, beamerOpen: state.beamerOpen, selected: state.selected });
  }
  shownQuizId = state.quizId;
  listener = null;
  loading = true;
  try {
    await showPlay(root, state.quizId, { remote });
  } catch (err) {
    console.error(err);
    root.replaceChildren(h('main', { class: 'page' }, h('h2', {}, 'Fehler'), h('pre', {}, String(err.message || err))));
    return;
  } finally {
    loading = false;
  }
  apply();
}

const source = new EventSource(`/mod/api/events?${q}`);
source.addEventListener('quiz', (e) => {
  quiz = JSON.parse(e.data);
});
source.addEventListener('state', (e) => {
  showBanner('');
  state = JSON.parse(e.data);
  apply();
});
source.addEventListener('error', () => showBanner('Keine Verbindung zum Laptop – versuche es erneut …'));
