// Moderator-Tablet: dieselbe Moderatoransicht wie am Laptop, über das WLAN (Seite /mod?k=… vom Handy-Server).
// Das Spiel selbst läuft am Laptop weiter – Ton, Beamer und Speichern bleiben dort. Das Tablet bekommt Quiz und
// Spielstand per Server-Sent Events und schickt jeden Knopfdruck als Aktion an den Laptop.
import { h } from './dom.js';
import { showPlay, leavePlay } from './views/play.js';

const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

/**
 * Steuert das Einbinden und Aktualisieren der Moderatoransicht auf dem Tablet.
 * Verhindert Endlosschleifen beim Laden und zieht neue SSE-Events (quiz/state) zuverlässig nach.
 */
export function createRemoteController({ mount, waiting, onError }) {
  let quiz = null;
  let state = null;
  let shownQuizId = null;
  let listener = null;
  let loading = false;
  let pending = false;

  const remoteSub = {
    subscribe(fn) {
      listener = fn;
    },
  };

  async function apply() {
    if (loading) {
      pending = true;
      return;
    }
    if (!state?.game || !quiz || quiz.id !== state.quizId) {
      pending = false;
      listener = null;
      shownQuizId = null;
      waiting('Am Laptop ist gerade kein Spiel offen.');
      return;
    }
    if (shownQuizId === state.quizId && listener) {
      listener({ quiz: clone(quiz), game: clone(state.game), phone: state.phone, beamerOpen: state.beamerOpen, selected: state.selected });
      return;
    }
    const targetQuizId = state.quizId;
    shownQuizId = targetQuizId;
    listener = null;
    loading = true;
    pending = false;
    let failed = false;
    try {
      await mount(targetQuizId, remoteSub);
    } catch (err) {
      failed = true;
      shownQuizId = null;
      onError?.(err);
    } finally {
      loading = false;
    }
    const hadPending = pending;
    pending = false;
    if (failed) {
      if (hadPending && state?.quizId !== targetQuizId) return apply();
      return;
    }
    if (!listener) {
      // showPlay hat nichts gemountet – nicht endlos neu laden; nur bei neuem Event nachziehen
      shownQuizId = null;
      if (hadPending) return apply();
      return;
    }
    // Anfangsstand (phone, beamerOpen, selected) bzw. während des Ladens eingegangene Änderungen nachreichen
    if (hadPending || (state?.game && quiz && quiz.id === state.quizId && shownQuizId === state.quizId)) {
      return apply();
    }
  }

  return {
    get quiz() { return quiz; },
    get state() { return state; },
    setQuiz(next) {
      quiz = next;
      return apply();
    },
    setState(next) {
      state = next;
      return apply();
    },
    apply,
  };
}

if (typeof document !== 'undefined' && typeof EventSource !== 'undefined') {
  const key = new URLSearchParams(location.search).get('k') || '';
  // Normalerweise authentifiziert der Browser über das HttpOnly-Cookie; ?k=… bleibt abwärtskompatibel.
  const qs = key ? `?k=${encodeURIComponent(key)}` : '';
  const root = document.getElementById('app');
  const banner = document.getElementById('remote-offline');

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
      const res = await fetch(`/mod/api/call${qs}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method, args }),
      });
      if (res.status === 403) {
        showBanner('Sitzung abgelaufen – bitte neuen Moderator-QR-Code am Laptop scannen.');
        return { ok: false, error: 'Nicht autorisiert.' };
      }
      const result = await res.json();
      if (!result.ok) showBanner(result.error || 'Hat nicht geklappt.', 4000);
      return result;
    } catch {
      showBanner('Keine Verbindung zum Laptop.', 4000);
      return { ok: false };
    }
  }

  function waiting(text) {
    leavePlay();
    root.replaceChildren(
      h('main', { class: 'page narrow remote-wait' },
        h('h1', {}, '📲 Bibelquiz – Moderation'),
        h('p', {}, text),
        h('p', { class: 'muted small' }, 'Diese Seite bleibt offen und verbindet sich von selbst, sobald am Laptop ein Spiel läuft.'),
      ),
    );
  }

  const controller = createRemoteController({
    mount: (quizId, remoteSub) => showPlay(root, quizId, { remote: { call, subscribe: remoteSub.subscribe } }),
    waiting,
    onError: (err) => {
      console.error(err);
      root.replaceChildren(h('main', { class: 'page' }, h('h2', {}, 'Fehler'), h('pre', {}, String(err.message || err))));
    },
  });

  const noop = () => {};
  const off = () => noop;
  window.studio = {
    platform: 'remote',
    loadQuiz: async () => clone(controller.quiz),
    loadGame: async () => clone(controller.state?.game),
    saveGame: async () => {},
    saveQuiz: async () => {},
    mediaUrl: (quizId, rel) =>
      rel ? `/mod/media/${encodeURIComponent(quizId)}/${rel.split('/').map(encodeURIComponent).join('/')}${qs}` : null,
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
    setPhoneTeamLock: (locked) => call('setPhoneTeamLock', [locked]),
    movePhoneClient: (clientId, teamId) => call('movePhoneClient', [clientId, teamId]),
    phoneState: noop,
    onPhoneAction: off,
    onPhoneClients: off,
    onPhoneTestBuzz: off,
    printCheatSheet: async () => ({ unsupported: true }),
    startModerator: async () => ({ unsupported: true }),
    rotateModerator: async () => ({ unsupported: true }),
    modState: noop,
    onModCall: off,
    onModClients: off,
  };

  const source = new EventSource(`/mod/api/events${qs}`);
  source.addEventListener('quiz', (e) => {
    controller.setQuiz(JSON.parse(e.data));
  });
  source.addEventListener('state', (e) => {
    showBanner('');
    controller.setState(JSON.parse(e.data));
  });
  source.addEventListener('error', () => showBanner('Keine Verbindung zum Laptop – versuche es erneut …'));
}
