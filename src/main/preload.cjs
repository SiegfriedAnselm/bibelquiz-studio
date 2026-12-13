// Brücke zwischen Fenster und Hauptprogramm. Nur diese Funktionen sind im Fenster verfügbar.
const { contextBridge, ipcRenderer } = require('electron');

const listen = (channel) => (fn) => {
  const handler = (_e, payload) => fn(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld('studio', {
  platform: 'desktop',
  // Bibliothek
  listQuizzes: () => ipcRenderer.invoke('library:list'),
  loadQuiz: (id) => ipcRenderer.invoke('library:load', id),
  saveQuiz: (quiz) => ipcRenderer.invoke('library:save', quiz),
  deleteQuiz: (id) => ipcRenderer.invoke('library:delete', id),
  importQuiz: (quiz, files) => ipcRenderer.invoke('library:import', quiz, files),
  addMedia: (quizId, fileName, bytes) => ipcRenderer.invoke('media:add', quizId, fileName, bytes),
  readMedia: (quizId, relPath) => ipcRenderer.invoke('media:read', quizId, relPath),
  pruneMedia: (quizId) => ipcRenderer.invoke('media:prune', quizId),
  ocrImage: (quizId, relPath) => ipcRenderer.invoke('ocr:image', quizId, relPath),
  saveFile: (fileName, bytes) => ipcRenderer.invoke('file:save', fileName, bytes),
  appInfo: () => ipcRenderer.invoke('app:info'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  mediaUrl: (quizId, relPath) =>
    relPath ? `quiz://media/${encodeURIComponent(quizId)}/${relPath.split('/').map(encodeURIComponent).join('/')}` : null,

  // Spielstände
  loadGame: (quizId) => ipcRenderer.invoke('game:load', quizId),
  saveGame: (quizId, game) => ipcRenderer.invoke('game:save', quizId, game),
  deleteGame: (quizId) => ipcRenderer.invoke('game:delete', quizId),

  // Beamer
  openBeamer: () => ipcRenderer.invoke('beamer:open'),
  closeBeamer: () => ipcRenderer.invoke('beamer:close'),
  toggleBeamerFullscreen: () => ipcRenderer.invoke('beamer:fullscreen'),
  broadcast: (payload) => ipcRenderer.send('game:broadcast', payload),
  beamerReady: () => ipcRenderer.invoke('beamer:ready'),
  sendKey: (key) => ipcRenderer.send('beamer:key', key),
  onGameState: listen('game:state'),
  onBeamerKey: listen('beamer:key'),
  onBeamerClosed: listen('beamer:closed'),

  toggleFullscreen: () => ipcRenderer.invoke('window:fullscreen'),

  // Handys (Buzzer / Antworten einloggen)
  startPhones: () => ipcRenderer.invoke('phone:start'),
  setPhoneTeamLock: (locked) => ipcRenderer.invoke('phone:set-lock', locked),
  movePhoneClient: (clientId, teamId) => ipcRenderer.invoke('phone:move-client', clientId, teamId),
  phoneState: (view) => ipcRenderer.send('phone:state', view),
  onPhoneAction: (fn) => {
    const handler = async (_e, msg) => {
      let result;
      try {
        result = await fn(msg);
      } catch (err) {
        result = { ok: false, error: String(err?.message || err) };
      }
      ipcRenderer.send('phone:reply', msg.id, result);
    };
    ipcRenderer.on('phone:action', handler);
    return () => ipcRenderer.removeListener('phone:action', handler);
  },
  onPhoneClients: listen('phone:clients'),
  onPhoneTestBuzz: listen('phone:test-buzz'),

  // Druckbarer Moderations-Spickzettel
  printCheatSheet: (html, title) => ipcRenderer.invoke('cheatsheet:print', html, title),

  // Moderator-Tablet (Fernbedienung über das WLAN)
  startModerator: () => ipcRenderer.invoke('mod:start'),
  rotateModerator: () => ipcRenderer.invoke('mod:rotate'),
  modState: (kind, value) => ipcRenderer.send('mod:state', kind, value),
  onModCall: (fn) => {
    const handler = async (_e, msg) => {
      let result;
      try {
        result = await fn(msg);
      } catch (err) {
        result = { ok: false, error: String(err?.message || err) };
      }
      ipcRenderer.send('phone:reply', msg.id, result);
    };
    ipcRenderer.on('mod:call', handler);
    return () => ipcRenderer.removeListener('mod:call', handler);
  },
  onModClients: listen('mod:clients'),
});
