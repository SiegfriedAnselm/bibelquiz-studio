import { app, BrowserWindow, dialog, ipcMain, powerSaveBlocker, protocol, screen, shell } from 'electron';
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Library } from './library.js';
import { GameStore } from './games.js';
import QRCode from 'qrcode';
import { PhoneServer, newModToken } from './phones.js';
import { writeFileAtomic, readJsonSafe } from './atomic.js';
import { ocrImageFile } from './ocr.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..', '..');

// Kommandozeilen-Optionen (für Entwicklung/Tests):
//   --library=<ordner>     andere Bibliothek verwenden
//   --hash=<route>         mit dieser Ansicht starten, z. B. board/quiz_beispiel
//   --screenshot=<datei>   Hauptfenster nach dem Laden als PNG speichern und beenden
//   --script=<datei.json>  Testablauf ausführen (nur in der Entwicklung, siehe scripts/)
//   --export-dir=<ordner>  Export ohne Dialog in diesen Ordner (nur Tests)
const args = Object.fromEntries(
  process.argv
    .filter((a) => a.startsWith('--') && a.includes('='))
    .map((a) => a.slice(2).split(/=(.*)/s).slice(0, 2)),
);
const headless = Boolean(args.screenshot || args.script);

const MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.aac': 'audio/aac',
  '.pdf': 'application/pdf',
};

// Medien eines Quiz werden über quiz://media/<quiz-id>/<pfad> geladen.
protocol.registerSchemesAsPrivileged([
  { scheme: 'quiz', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

let library;
let games;
let mainWin = null;
let beamerWin = null;
let lastBroadcast = null;
let phones = null;
let awakeId = null;
let phonesPromise = null;
const phoneReplies = new Map();
let phoneSeq = 0;

const webPreferences = {
  preload: path.join(__dirname, 'preload.cjs'),
  contextIsolation: true,
  sandbox: true,
  plugins: true, // eingebauter PDF-Betrachter für Noten ohne Seitenbilder
  // Das Moderationsfenster liegt oft hinter dem Beamer-Fenster: ohne das würde Chromium seine Uhr bremsen,
  // der ⏱ Timer merkte den Ablauf zu spät und der Stoppton käme erst bei der nächsten Aktion (z. B. Auflösen).
  backgroundThrottling: false,
};
const INDEX = path.join(APP_ROOT, 'src', 'renderer', 'index.html');

// ---------------------------------------------------------------- Medien

async function serveMedia(request) {
  const url = new URL(request.url);
  const [, quizId, ...rest] = decodeURIComponent(url.pathname).split('/');
  const file = library.mediaPath(quizId, rest.join('/'));
  const stat = await fs.stat(file).catch(() => null);
  if (!stat) return new Response('Nicht gefunden', { status: 404 });
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const securityHeaders = {
    'X-Content-Type-Options': 'nosniff',
    ...(ext === '.svg' ? { 'Content-Security-Policy': 'sandbox' } : {}),
  };

  // Range-Anfragen unterstützen, damit Audio an beliebige Stellen springen kann.
  const range = request.headers.get('range');
  const m = range && /bytes=(\d*)-(\d*)/.exec(range);
  if (m) {
    const start = m[1] ? Number(m[1]) : 0;
    const end = m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
    return new Response(Readable.toWeb(createReadStream(file, { start, end })), {
      status: 206,
      headers: {
        ...securityHeaders,
        'Content-Type': type,
        'Content-Length': String(end - start + 1),
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
      },
    });
  }
  return new Response(Readable.toWeb(createReadStream(file)), {
    headers: { ...securityHeaders, 'Content-Type': type, 'Content-Length': String(stat.size), 'Accept-Ranges': 'bytes' },
  });
}

// ---------------------------------------------------------------- Fenster

/** Blockiert beliebige Electron-Popups; echte http(s)-Links werden im System-Browser geöffnet. */
function hardenWindow(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(String(url || ''))) {
      shell.openExternal(String(url)).catch(() => {});
    }
    return { action: 'deny' };
  });
}

/** Solange ein Spiel läuft, soll der Bildschirm (und damit Beamer und Handy-Server) nicht einschlafen. */
function keepAwake(on) {
  if (on && awakeId === null) awakeId = powerSaveBlocker.start('prevent-display-sleep');
  else if (!on && awakeId !== null) {
    powerSaveBlocker.stop(awakeId);
    awakeId = null;
  }
}

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1400,
    height: 860,
    minWidth: 1000,
    minHeight: 640,
    title: 'Bibelquiz-Studio',
    backgroundColor: '#14121c',
    show: !headless,
    webPreferences,
  });
  hardenWindow(mainWin);
  mainWin.loadFile(INDEX, { hash: args.hash || '' });
  mainWin.on('closed', () => {
    mainWin = null;
    keepAwake(false);
    if (beamerWin && !beamerWin.isDestroyed()) beamerWin.close();
  });

  if (args.screenshot) {
    mainWin.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        await capture(mainWin, args.screenshot);
        app.quit();
      }, 1500);
    });
  }
  if (args.script && !app.isPackaged) {
    mainWin.webContents.once('did-finish-load', () => runScript(args.script).finally(() => app.quit()));
  }
  return mainWin;
}

/** Zweiter Bildschirm (Beamer), falls vorhanden – sonst null. */
function externalDisplay() {
  const displays = screen.getAllDisplays();
  if (displays.length < 2) return null;
  const mainDisplay = mainWin ? screen.getDisplayMatching(mainWin.getBounds()) : screen.getPrimaryDisplay();
  return displays.find((d) => d.id !== mainDisplay.id) || null;
}

function openBeamer() {
  if (beamerWin && !beamerWin.isDestroyed()) {
    beamerWin.show();
    return { external: Boolean(externalDisplay()) };
  }
  const ext = externalDisplay();
  const b = ext ? ext.bounds : null;
  beamerWin = new BrowserWindow({
    x: b ? b.x : undefined,
    y: b ? b.y : undefined,
    width: b ? b.width : 1280,
    height: b ? b.height : 720,
    title: 'Bibelquiz – Beamer',
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    show: false,
    webPreferences,
  });
  hardenWindow(beamerWin);
  beamerWin.loadFile(INDEX, { hash: 'beamer' });
  beamerWin.once('ready-to-show', () => {
    if (!headless) beamerWin.show();
    if (ext) beamerWin.setFullScreen(true);
    mainWin?.focus();
  });
  beamerWin.on('closed', () => {
    beamerWin = null;
    mainWin?.webContents.send('beamer:closed');
  });
  return { external: Boolean(ext) };
}

async function capture(win, file) {
  const img = await win.webContents.capturePage();
  await fs.mkdir(path.dirname(path.resolve(file)), { recursive: true });
  await fs.writeFile(path.resolve(file), img.toPNG());
}

// ---------------------------------------------------------------- Handys

/** Nachricht an die Moderation im Hauptfenster schicken und auf ihre Antwort warten. */
function askMain(channel, msg, ms = 4000) {
  return new Promise((resolve) => {
    if (!mainWin || mainWin.isDestroyed()) return resolve({ ok: false, error: 'Das Quiz ist gerade nicht offen.' });
    const id = ++phoneSeq;
    const timer = setTimeout(() => {
      phoneReplies.delete(id);
      resolve({ ok: false, error: 'Das Quiz antwortet gerade nicht.' });
    }, ms);
    phoneReplies.set(id, (result) => {
      clearTimeout(timer);
      phoneReplies.delete(id);
      resolve(result);
    });
    mainWin.webContents.send(channel, { id, ...msg });
  });
}

/** Schlüssel für das Moderator-Tablet – bleibt gespeichert, damit das Tablet nach einem Neustart nicht neu scannen muss. */
const modTokenFile = () => path.join(app.getPath('userData'), 'moderator-schluessel.txt');

async function saveModToken(token) {
  await writeFileAtomic(modTokenFile(), token).catch(() => {});
}

async function modToken() {
  const saved = (await fs.readFile(modTokenFile(), 'utf8').catch(() => '')).trim();
  if (saved.length >= 16) return saved;
  const token = newModToken();
  await saveModToken(token);
  return token;
}

async function modInfo(server) {
  const url = server.modUrl;
  const qr = url ? await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }) : null;
  return { url, qr, clients: server.modCount() };
}

/**
 * Handy-Server: Aktionen der Handys gehen an die Moderation, die Antwort geht zurück ans Handy.
 * Derselbe Server bedient auch das Moderator-Tablet.
 */
async function phoneServer() {
  if (phones) return phones;
  if (!phonesPromise) {
    phonesPromise = modToken()
      .then((token) => {
        phones = new PhoneServer({
          onAction: (msg) => askMain('phone:action', msg),
          onClients: (counts, meta) => mainWin?.webContents.send('phone:clients', {
            counts,
            devices: meta?.devices || [],
            teamLock: meta?.teamLock ?? true,
          }),
          onTestBuzz: (info) => mainWin?.webContents.send('phone:test-buzz', info),
          modToken: token,
          onModCall: (msg) => askMain('mod:call', msg, 15000),
          onModClients: (n) => mainWin?.webContents.send('mod:clients', n),
          mediaFile: (quizId, rel) => library.mediaPath(quizId, rel),
        });
        return phones;
      })
      .catch((err) => {
        phonesPromise = null;
        throw err;
      });
  }
  return phonesPromise;
}

// ---------------------------------------------------------------- IPC

function registerIpc() {
  ipcMain.handle('library:list', () => library.list());
  ipcMain.handle('library:load', (_e, id) => library.load(id));
  ipcMain.handle('library:save', (_e, quiz) => library.save(quiz));
  ipcMain.handle('library:delete', async (_e, id) => {
    await library.remove(id);
    await games.remove(id);
  });
  ipcMain.handle('library:import', (_e, quiz, files) => library.importQuiz(quiz, files));
  ipcMain.handle('media:add', (_e, id, name, bytes) => library.addMedia(id, name, bytes));
  ipcMain.handle('media:read', async (_e, id, rel) => {
    const buf = await library.readMedia(id, rel);
    return buf ? new Uint8Array(buf) : null;
  });
  ipcMain.handle('media:prune', (_e, id) => library.pruneMedia(id));
  ipcMain.handle('ocr:image', async (_e, quizId, relPath) => {
    try {
      const file = library.mediaPath(quizId, relPath);
      return await ocrImageFile(file);
    } catch {
      return [];
    }
  });

  // Datei speichern (Export): Dialog merkt sich den zuletzt benutzten Ordner (z. B. Dropbox)
  ipcMain.handle('file:save', async (e, fileName, bytes) => {
    const settingsFile = path.join(app.getPath('userData'), 'einstellungen.json');
    const settings = await readJsonSafe(settingsFile, {});
    if (args['export-dir'] && !app.isPackaged) {
      // Testabläufe: ohne Dialog direkt in einen Ordner schreiben
      const target = path.resolve(args['export-dir'], fileName);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, Buffer.from(bytes));
      return target;
    }
    const win = BrowserWindow.fromWebContents(e.sender);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: 'Quiz exportieren',
      defaultPath: path.join(settings.exportDir || app.getPath('documents'), fileName),
      filters: [{ name: 'Bibelquiz', extensions: ['bibelquiz'] }],
    });
    if (canceled || !filePath) return null;
    await fs.writeFile(filePath, Buffer.from(bytes));
    settings.exportDir = path.dirname(filePath);
    await writeFileAtomic(settingsFile, JSON.stringify(settings, null, 2));
    return filePath;
  });
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    platform: 'desktop',
    libraryPath: library.root,
    displays: screen.getAllDisplays().length,
  }));

  // Links (z. B. YouTube-Video zum Lied) im normalen Browser öffnen – nur http(s)
  ipcMain.handle('app:open-external', (_e, url) => {
    if (/^https?:\/\//i.test(String(url))) return shell.openExternal(String(url));
  });
  ipcMain.handle('game:load', (_e, quizId) => games.load(quizId));
  ipcMain.handle('game:save', (_e, quizId, game) => games.save(quizId, game));
  ipcMain.handle('game:delete', (_e, quizId) => games.remove(quizId));

  ipcMain.handle('beamer:open', () => openBeamer());
  ipcMain.handle('beamer:close', () => {
    if (beamerWin && !beamerWin.isDestroyed()) beamerWin.close();
  });
  ipcMain.handle('beamer:fullscreen', () => {
    if (beamerWin && !beamerWin.isDestroyed()) beamerWin.setFullScreen(!beamerWin.isFullScreen());
  });
  // Moderation → Beamer: aktueller Spielstand
  ipcMain.on('game:broadcast', (_e, payload) => {
    lastBroadcast = payload;
    keepAwake(Boolean(payload)); // null = Spiel verlassen
    if (beamerWin && !beamerWin.isDestroyed()) beamerWin.webContents.send('game:state', payload);
  });
  ipcMain.handle('beamer:ready', () => lastBroadcast);
  // Tasten im Beamer-Fenster werden an die Moderation weitergereicht
  ipcMain.on('beamer:key', (_e, key) => mainWin?.webContents.send('beamer:key', key));

  ipcMain.handle('phone:start', async () => {
    const server = await phoneServer();
    const { url } = await server.start();
    const qr = url ? await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }) : null;
    return { url, qr, clients: server.counts(), devices: server.clientList(), teamLock: server.teamLock };
  });
  ipcMain.handle('phone:set-lock', async (_e, locked) => {
    const server = await phoneServer();
    server.setTeamLock(locked);
    return { ok: true, teamLock: server.teamLock };
  });
  ipcMain.handle('phone:move-client', async (_e, clientId, teamId) => {
    const server = await phoneServer();
    return server.moveClient(clientId, teamId);
  });
  ipcMain.on('phone:state', (_e, view) => phones?.setState(view));
  ipcMain.on('phone:reply', (_e, id, result) => phoneReplies.get(id)?.(result));

  // Moderations-Spickzettel drucken (eigenes, gehärtetes Hilfsfenster – Popups im Hauptfenster bleiben gesperrt)
  ipcMain.handle('cheatsheet:print', async (_e, html, title) => {
    const printWin = new BrowserWindow({
      width: 900,
      height: 760,
      title: `${String(title || 'Bibelquiz')} – Spickzettel`,
      show: false,
      webPreferences: {
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        javascript: false,
      },
    });
    hardenWindow(printWin);
    try {
      await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(String(html || ''))}`);
      if (headless) return { ok: true };
      const printed = await new Promise((resolve) => {
        printWin.webContents.print({ silent: false, printBackground: true }, (ok, reason) => {
          resolve({ ok: Boolean(ok), reason: reason || null });
        });
      });
      return printed;
    } finally {
      if (!printWin.isDestroyed()) printWin.close();
    }
  });

  // Moderator-Tablet
  ipcMain.handle('mod:start', async () => {
    const server = await phoneServer();
    await server.start();
    return modInfo(server);
  });
  ipcMain.handle('mod:rotate', async () => {
    const server = await phoneServer();
    await server.start();
    const token = server.rotateModToken();
    await saveModToken(token);
    return modInfo(server);
  });
  ipcMain.on('mod:state', (_e, kind, value) => phones?.setMod(kind, value));

  ipcMain.handle('window:fullscreen', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (win) win.setFullScreen(!win.isFullScreen());
  });
}

// ---------------------------------------------------------------- Testablauf (nur Entwicklung)
// JSON-Liste von Schritten: { "js": "...", "wait": 500, "shot": "out/x.png", "target": "main"|"beamer" }
// "js" läuft immer im Hauptfenster, "target" bestimmt, welches Fenster fotografiert wird.

async function runScript(file) {
  const steps = JSON.parse(await fs.readFile(path.resolve(file), 'utf8'));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await sleep(800);
  for (const step of steps) {
    try {
      if (step.js) {
        const result = await mainWin.webContents.executeJavaScript(step.js);
        if (step.log) console.log(`[script] ${step.log}:`, JSON.stringify(result));
      }
      await sleep(step.wait ?? 400);
      if (step.shot) await capture(step.target === 'beamer' ? beamerWin : mainWin, step.shot);
    } catch (err) {
      console.error('[script] Schritt fehlgeschlagen:', JSON.stringify(step).slice(0, 120), err.message);
    }
  }
}

// ---------------------------------------------------------------- Start

app.whenReady().then(async () => {
  const libRoot = args.library ? path.resolve(args.library) : path.join(app.getPath('userData'), 'Bibliothek');
  library = new Library(libRoot);
  games = new GameStore(path.join(path.dirname(libRoot), args.library ? path.basename(libRoot) + '-spielstaende' : 'Spielstaende'));
  const templateNames = JSON.parse(await fs.readFile(path.join(APP_ROOT, 'templates', 'index.json'), 'utf8'));
  await library.init(templateNames.map((name) => path.join(APP_ROOT, 'templates', name)));

  protocol.handle('quiz', (request) =>
    serveMedia(request).catch((err) => new Response(String(err.message), { status: 400 })),
  );
  registerIpc();
  createMainWindow();

  app.on('activate', () => {
    if (!mainWin) createMainWindow();
  });
});

app.on('before-quit', () => {
  phones?.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' || headless) app.quit();
});
