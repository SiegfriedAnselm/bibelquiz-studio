// Browser-Version von window.studio – dieselbe Schnittstelle wie preload.cjs im Desktop-Programm.
//   Speicher:  IndexedDB im Browser (Quizze, Medien als Blobs, Spielstände)
//   Beamer:    zweites Browserfenster, Abgleich über BroadcastChannel
import { normalizeQuiz, collectMedia } from '../../shared/model.js';
import { mediaFileName, isSafeMediaPath, sanitizeImportedQuiz } from '../../shared/transfer.js';

const VERSION = '0.3.0';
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
const idbDelete = (store, key) => run(store, 'readwrite', (s) => s.delete(key));
const idbKeys = (store, prefix) =>
  run(store, 'readonly', (s) => s.getAllKeys(IDBKeyRange.bound(prefix, prefix + '\uffff')));

// ---------------------------------------------------------------- Medien

const mediaUrls = new Map(); // "<quizId>/<pfad>" → blob:-URL

function dropUrl(key) {
  const url = mediaUrls.get(key);
  if (url) URL.revokeObjectURL(url);
  mediaUrls.delete(key);
}

const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', aac: 'audio/aac', pdf: 'application/pdf',
};
const mimeFor = (rel) => MIME[rel.split('.').pop().toLowerCase()] || 'application/octet-stream';

async function prepareMedia(quiz) {
  for (const rel of collectMedia(quiz)) {
    const key = `${quiz.id}/${rel}`;
    if (mediaUrls.has(key)) continue;
    const blob = await idbGet('media', key);
    if (blob) mediaUrls.set(key, URL.createObjectURL(blob));
  }
}

// ---------------------------------------------------------------- Vorlagen

// Mitgelieferte Vorlagen installieren bzw. aktualisieren – gleiche Regeln wie in src/main/library.js:
// neue Vorlagen kommen dazu, gelöschte nicht wieder; eine neue Version (templateVersion) ersetzt das
// Quiz nur, wenn es seit der Installation nicht bearbeitet wurde, sonst kommt sie zusätzlich dazu.
const TEMPLATES_KEY = 'bibelquiz-vorlagen';
const LEGACY_TEMPLATES = ['beispielquiz'];

function loadTemplateState(libraryEmpty) {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(TEMPLATES_KEY));
  } catch {}
  const state = {};
  const old = Array.isArray(raw) ? raw : raw ? null : libraryEmpty ? [] : LEGACY_TEMPLATES;
  if (old) for (const name of old) state[name] = { version: 1, id: null, stamp: null };
  return old ? state : raw;
}

async function removeStoredQuiz(id) {
  for (const key of await idbKeys('media', `${id}/`)) await idbDelete('media', key);
  await idbDelete('quizzes', id);
  await idbDelete('games', id);
}

async function installTemplates(libraryEmpty) {
  const state = loadTemplateState(libraryEmpty);
  // no-cache: beim Server nachfragen, ob es Neues gibt – sonst erscheinen neue Vorlagen erst später
  const names = await fetch(new URL('index.json', TEMPLATES), { cache: 'no-cache' }).then((r) => r.json());
  for (const name of names) {
    const base = new URL(`${name}/`, TEMPLATES);
    const quiz = normalizeQuiz(await fetch(new URL('quiz.json', base), { cache: 'no-cache' }).then((r) => r.json()));
    const version = Number(quiz.templateVersion) || 1;
    const entry = state[name];
    if (entry && version <= entry.version) continue;
    if (entry) {
      const oldId = entry.id || quiz.id;
      const existing = await idbGet('quizzes', oldId);
      if (!existing) {
        state[name] = { ...entry, version }; // gelöscht – bleibt gelöscht
        continue;
      }
      const unedited = entry.stamp ? existing.updatedAt === entry.stamp : existing.updatedAt === existing.createdAt;
      if (unedited) await removeStoredQuiz(oldId);
    }
    if (await idbGet('quizzes', quiz.id)) quiz.id = `${quiz.id}-${Date.now().toString(36)}`; // nie Vorhandenes überschreiben
    for (const rel of collectMedia(quiz)) {
      const res = await fetch(new URL(rel, base));
      if (res.ok) await idbPut('media', new Blob([await res.arrayBuffer()], { type: mimeFor(rel) }), `${quiz.id}/${rel}`);
    }
    await idbPut('quizzes', quiz);
    state[name] = { version, id: quiz.id, stamp: quiz.updatedAt };
  }
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(state));
  } catch {}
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
  if (!isBeamer()) await installTemplates(existing.length === 0).catch((err) => console.error('Vorlagen:', err));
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
    openExternal(url) {
      if (/^https?:\/\//i.test(String(url))) window.open(String(url), '_blank', 'noopener');
    },
    async appInfo() {
      return {
        version: VERSION,
        platform: 'web',
        libraryPath: 'im Browser gespeichert',
        displays: window.screen.isExtended ? 2 : 1,
      };
    },
    async deleteQuiz(id) {
      for (const key of await idbKeys('media', `${id}/`)) {
        await idbDelete('media', key);
        dropUrl(key);
      }
      await idbDelete('quizzes', id);
      await idbDelete('games', id);
    },
    async importQuiz(quiz, files) {
      const q = sanitizeImportedQuiz(normalizeQuiz(quiz));
      for (const key of await idbKeys('media', `${q.id}/`)) {
        await idbDelete('media', key);
        dropUrl(key);
      }
      for (const f of files) {
        if (isSafeMediaPath(f.path)) await idbPut('media', new Blob([f.bytes], { type: mimeFor(f.path) }), `${q.id}/${f.path}`);
      }
      q.updatedAt = new Date().toISOString();
      await idbPut('quizzes', q);
      return q.id;
    },
    async addMedia(quizId, fileName, bytes) {
      const taken = (await idbKeys('media', `${quizId}/`)).map((k) => k.slice(quizId.length + 1));
      const rel = mediaFileName(fileName, taken);
      const blob = new Blob([bytes], { type: mimeFor(rel) });
      await idbPut('media', blob, `${quizId}/${rel}`);
      mediaUrls.set(`${quizId}/${rel}`, URL.createObjectURL(blob));
      return rel;
    },
    async readMedia(quizId, rel) {
      const blob = await idbGet('media', `${quizId}/${rel}`);
      return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
    },
    async pruneMedia(quizId) {
      const quiz = normalizeQuiz(await idbGet('quizzes', quizId));
      const used = new Set(collectMedia(quiz).map((rel) => `${quizId}/${rel}`));
      for (const key of await idbKeys('media', `${quizId}/`)) {
        if (!used.has(key)) {
          await idbDelete('media', key);
          dropUrl(key);
        }
      }
    },
    async saveFile(fileName, bytes) {
      // Im Browser: als Download speichern (landet im Download-Ordner)
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return fileName;
    },
    mediaUrl: (quizId, rel) => (rel ? mediaUrls.get(`${quizId}/${rel}`) || null : null),
    ocrImage: async () => [],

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

    // Handys als Buzzer gehen nur mit der Desktop-App (sie braucht einen eigenen Server im WLAN).
    startPhones: async () => ({ unsupported: true }),
    setPhoneTeamLock: async () => ({ unsupported: true }),
    movePhoneClient: async () => ({ unsupported: true }),
    phoneState: () => {},
    onPhoneAction: () => () => {},
    onPhoneClients: () => () => {},
    onPhoneTestBuzz: () => () => {},
    startModerator: async () => ({ unsupported: true }),
    rotateModerator: async () => ({ unsupported: true }),
    modState: () => {},
    onModCall: () => () => {},
    onModClients: () => () => {},

    // Moderations-Spickzettel im Browser über verstecktes iframe drucken (Fallback: HTML-Download)
    async printCheatSheet(html, title) {
      try {
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.setAttribute('aria-hidden', 'true');
        document.body.append(iframe);
        await new Promise((resolve) => {
          iframe.onload = resolve;
          iframe.srcdoc = String(html || '');
        });
        const win = iframe.contentWindow;
        if (!win?.print) throw new Error('Drucken nicht verfügbar');
        const cleanup = () => {
          if (iframe.isConnected) iframe.remove();
        };
        win.addEventListener?.('afterprint', cleanup, { once: true });
        setTimeout(cleanup, 60000);
        win.focus();
        win.print();
        return { ok: true };
      } catch {
        const slug = String(title || 'bibelquiz').toLowerCase().replace(/[^a-z0-9äöüß]+/gi, '-').replace(/^-|-$/g, '') || 'bibelquiz';
        const url = URL.createObjectURL(new Blob([String(html || '')], { type: 'text/html; charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug}-spickzettel.html`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        return { ok: true, downloaded: true };
      }
    },
  };
}
