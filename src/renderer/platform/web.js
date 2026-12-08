// Browser-Version von window.studio – dieselbe Schnittstelle wie preload.cjs im Desktop-Programm.
//   Speicher:  IndexedDB im Browser (Quizze, Medien als Blobs, Spielstände)
//   Beamer:    zweites Browserfenster, Abgleich über BroadcastChannel
import { normalizeQuiz, collectMedia } from '../../shared/model.js';

const VERSION = '0.2.0';
const DB_NAME = 'bibelquiz-studio';
const TEMPLATES = new URL('../../../templates/', import.meta.url);

// ---------------------------------------------------------------- IndexedDB

let dbPromise;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore('quizzes', { keyPath: 'id' });
      d.createObjectStore('media');
      d.createObjectStore('games');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Speichern abgebrochen (Speicher voll?)'));
  });
}
const idbGet = (store, key) => run(store, 'readonly', (s) => s.get(key));
const idbPut = (store, value, key) => run(store, 'readwrite', (s) => (key === undefined ? s.put(value) : s.put(value, key)));
const idbAll = (store) => run(store, 'readonly', (s) => s.getAll());

// ---------------------------------------------------------------- Medien

const mediaUrls = new Map(); // "<quizId>/<pfad>" → blob:-URL

async function prepareMedia(quiz) {
  for (const rel of collectMedia(quiz)) {
    const key = `${quiz.id}/${rel}`;
    if (mediaUrls.has(key)) continue;
    const blob = await idbGet('media', key);
    if (blob) mediaUrls.set(key, URL.createObjectURL(blob));
  }
}

// ---------------------------------------------------------------- Vorlagen

async function installTemplates() {
  const names = await fetch(new URL('index.json', TEMPLATES)).then((r) => r.json());
  for (const name of names) {
    const base = new URL(`${name}/`, TEMPLATES);
    const quiz = normalizeQuiz(await fetch(new URL('quiz.json', base)).then((r) => r.json()));
    for (const rel of collectMedia(quiz)) {
      const res = await fetch(new URL(rel, base));
      if (res.ok) await idbPut('media', await res.blob(), `${quiz.id}/${rel}`);
    }
    await idbPut('quizzes', quiz);
  }
}

// ---------------------------------------------------------------- Beamer-Fenster

const channel = new BroadcastChannel('bibelquiz-studio');
const listeners = { state: new Set(), key: new Set(), closed: new Set() };
let beamerWin = null;
let lastState = null;
let closedPoll = null;

channel.onmessage = ({ data }) => {
  if (data.type === 'ready' && lastState) channel.postMessage({ type: 'state', payload: lastState });
  if (data.type === 'state') listeners.state.forEach((fn) => fn(data.payload));
  if (data.type === 'key') listeners.key.forEach((fn) => fn(data.key));
  if (data.type === 'fullscreen' && isBeamer()) toggleFullscreen();
};

const isBeamer = () => location.hash === '#beamer';
const on = (set) => (fn) => {
  set.add(fn);
  return () => set.delete(fn);
};

async function openBeamer() {
  if (beamerWin && !beamerWin.closed) {
    beamerWin.focus();
    return { external: false };
  }
  let features = 'popup,width=1280,height=720';
  let external = false;
  // Chrome/Edge: Fenster direkt auf dem zweiten Bildschirm öffnen (fragt einmal um Erlaubnis)
  try {
    if ('getScreenDetails' in window && window.screen.isExtended) {
      const details = await window.getScreenDetails();
      const other = details.screens.find((s) => s !== details.currentScreen);
      if (other) {
        features = `popup,left=${other.availLeft},top=${other.availTop},width=${other.availWidth},height=${other.availHeight}`;
        external = true;
      }
    }
  } catch {
    /* Erlaubnis verweigert – normales Fenster */
  }
  const url = new URL(location.href);
  url.hash = 'beamer';
  beamerWin = window.open(url.href, 'bibelquiz-beamer', features);
  if (!beamerWin) return { blocked: true };
  clearInterval(closedPoll);
  closedPoll = setInterval(() => {
    if (beamerWin?.closed) {
      clearInterval(closedPoll);
      beamerWin = null;
      listeners.closed.forEach((fn) => fn());
    }
  }, 1000);
  return { external };
}

function toggleFullscreen() {
  if (document.fullscreenElement) return document.exitFullscreen();
  return document.documentElement.requestFullscreen().catch(() => {
    window.dispatchEvent(new CustomEvent('fullscreen-denied'));
  });
}

// ---------------------------------------------------------------- Schnittstelle

export async function installWebPlatform() {
  const existing = await idbAll('quizzes');
  if (existing.length === 0 && !isBeamer()) await installTemplates();
  navigator.storage?.persist?.().catch(() => {});

  window.studio = {
    platform: 'web',

    async listQuizzes() {
      const quizzes = (await idbAll('quizzes')).map(normalizeQuiz);
      return quizzes
        .map((q) => ({
          id: q.id,
          title: q.title,
          updatedAt: q.updatedAt,
          categoryCount: q.categories.length,
          questionCount: q.categories.reduce((n, c) => n + c.questions.length, 0),
          kidsCount: q.categories.reduce((n, c) => n + c.kidsQuestions.length, 0),
        }))
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    },
    async loadQuiz(id) {
      const raw = await idbGet('quizzes', id);
      if (!raw) throw new Error('Quiz nicht gefunden.');
      const quiz = normalizeQuiz(raw);
      await prepareMedia(quiz);
      return quiz;
    },
    async saveQuiz(quiz) {
      quiz.updatedAt = new Date().toISOString();
      await idbPut('quizzes', JSON.parse(JSON.stringify(quiz)));
      return quiz;
    },
    async appInfo() {
      return {
        version: VERSION,
        platform: 'web',
        libraryPath: 'im Browser gespeichert',
        displays: window.screen.isExtended ? 2 : 1,
      };
    },
    mediaUrl: (quizId, rel) => (rel ? mediaUrls.get(`${quizId}/${rel}`) || null : null),

    loadGame: (quizId) => idbGet('games', quizId).then((g) => g || null),
    saveGame: (quizId, game) => idbPut('games', JSON.parse(JSON.stringify(game)), quizId),
    deleteGame: (quizId) => run('games', 'readwrite', (s) => s.delete(quizId)),

    openBeamer,
    async closeBeamer() {
      beamerWin?.close();
      beamerWin = null;
    },
    async toggleBeamerFullscreen() {
      // Vollbild darf nur das Beamer-Fenster selbst auslösen (Doppelklick oder F dort)
      channel.postMessage({ type: 'fullscreen' });
    },
    broadcast(payload) {
      lastState = payload;
      channel.postMessage({ type: 'state', payload });
    },
    beamerReady() {
      return new Promise((resolve) => {
        const off = on(listeners.state)((payload) => {
          off();
          resolve(payload);
        });
        channel.postMessage({ type: 'ready' });
        setTimeout(() => {
          off();
          resolve(null);
        }, 800);
      });
    },
    sendKey: (key) => channel.postMessage({ type: 'key', key }),
    onGameState: on(listeners.state),
    onBeamerKey: on(listeners.key),
    onBeamerClosed: on(listeners.closed),
    toggleFullscreen,
  };
}
