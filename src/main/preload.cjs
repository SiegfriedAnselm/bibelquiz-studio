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
  appInfo: () => ipcRenderer.invoke('app:info'),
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
});
