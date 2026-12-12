// Handy-Server: Die Teams öffnen auf ihren Handys eine kleine Seite im selben WLAN
// (per QR-Code) und können dort buzzern oder Antworten einloggen.
//
//   GET  /                 Handy-Seite
//   GET  /api/events       Server-Sent Events: aktueller Stand (phoneView) – ?team=<id> zählt das Handy beim Team mit
//   POST /api/buzz         { teamId }
//   POST /api/answer       { teamId, text }
//
// Moderator-Tablet (nur mit dem geheimen Schlüssel k aus dem Moderator-QR-Code):
//   GET  /mod?k=…           Moderatoransicht (dieselbe Oberfläche wie am Laptop)
//   GET  /mod/api/events?k= Server-Sent Events: Quiz (event: quiz) und Spielstand (event: state)
//   POST /mod/api/call?k=   { method, args } – Knopfdruck auf dem Tablet, ausgeführt am Laptop
//   GET  /mod/media/<quiz-id>/<pfad>?k=…   Bilder/Noten des Quiz
//   GET  /app/renderer/…, /app/shared/…    Programmdateien der Oberfläche (ohne Schlüssel, nichts Geheimes)
//
// Ohne Electron-Abhängigkeit, damit es sich auch in Node testen lässt.

import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PHONE_PAGE = path.resolve(__dirname, '..', 'phone', 'index.html');
export const SRC_DIR = path.resolve(__dirname, '..');
export const DEFAULT_PORT = 8770;

const STATIC_TYPES = {
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.aac': 'audio/aac', '.pdf': 'application/pdf',
};
const STATIC_DIRS = ['renderer', 'shared'];
export const MOD_COOKIE = 'bibelquiz_mod';

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

/** Zufälliger Schlüssel für das Moderator-Tablet. */
export const newModToken = () => crypto.randomBytes(12).toString('base64url');

const VIRTUAL_IFACE = /^(utun|tun|tap|wg|tailscale|docker|br-|veth|vmnet|vboxnet|virbr|vethernet|wsl|zerotier|zt|ham|awdl|llw)/i;
const VIRTUAL_KEYWORD = /\b(wsl|virtual|vmware|vbox|docker|tailscale|zerotier|vpn)\b/i;
const PREFERRED_LAN_IFACE = /^(en\d|enp|eno|ens|eth|wl|wlan|wi-?fi|ethernet|lan)/i;

/** IPv4-Adresse im lokalen Netz (WLAN/LAN), filtert virtuelle/VPN-Adapter und bevorzugt private Bereiche. */
export function lanAddress(interfaces = os.networkInterfaces()) {
  const candidates = [];
  for (const [name, list] of Object.entries(interfaces || {})) {
    for (const a of list || []) {
      if (!a || (a.family !== 'IPv4' && a.family !== 4) || a.internal) continue;
      if (typeof a.address !== 'string' || a.address.startsWith('169.254.')) continue;
      const virtual = VIRTUAL_IFACE.test(name) || VIRTUAL_KEYWORD.test(name);
      const preferred = !virtual && PREFERRED_LAN_IFACE.test(name);
      const privateRank = /^192\.168\./.test(a.address) ? 3
        : /^10\./.test(a.address) ? 2
        : /^172\.(1[6-9]|2\d|3[01])\./.test(a.address) ? 1
        : 0;
      candidates.push({ address: a.address, virtual, preferred, privateRank });
    }
  }
  if (!candidates.length) return null;
  // Priorität: echte LAN/WLAN-Adapter vor sonstigen physischen Adaptern, virtuelle/VPN-Adapter nur als letzter Fallback;
  // innerhalb jeder Gruppe private Bereiche (192.168.* > 10.* > 172.16–31.*) vor öffentlichen IPs.
  candidates.sort((a, b) =>
    Number(a.virtual) - Number(b.virtual)
    || Number(b.privateRank > 0) - Number(a.privateRank > 0)
    || Number(b.preferred) - Number(a.preferred)
    || b.privateRank - a.privateRank,
  );
  return candidates[0].address;
}

export class PhoneServer {
  /**
   * @param {object} opts
   *   onAction(msg) → Promise<{ ok, error }>   msg = { type: 'buzz'|'answer', teamId, text }
   *   onClients(counts)                         counts = { teamId: Anzahl Handys, '': ohne Team }
   *   modToken                                  Schlüssel für das Moderator-Tablet
   *   onModCall({ method, args }) → Promise<{ ok, error }>   Knopfdruck auf dem Tablet
   *   onModClients(n)                           Anzahl verbundener Moderator-Tablets
   *   mediaFile(quizId, relPath) → Pfad         Mediendatei eines Quiz (wirft bei ungültigem Pfad)
   */
  constructor({ onAction, onClients, page = PHONE_PAGE, modToken = newModToken(), onModCall, onModClients, mediaFile, srcDir = SRC_DIR } = {}) {
    this.onAction = onAction;
    this.onClients = onClients;
    this.page = page;
    this.modToken = modToken;
    this.onModCall = onModCall;
    this.onModClients = onModClients;
    this.mediaFile = mediaFile;
    this.srcDir = srcDir;
    this.modClients = new Set();
    this.modJson = { quiz: 'null', state: 'null' };
    this.server = null;
    this.startPromise = null;
    this.port = null;
    this.state = null;
    this.stateJson = 'null';
    this.clients = new Set();
    this.heartbeat = null;
  }

  get url() {
    const ip = lanAddress();
    return this.port && ip ? `http://${ip}:${this.port}/` : null;
  }

  /** Adresse für das Moderator-Tablet (mit Schlüssel). */
  get modUrl() {
    const url = this.url;
    return url ? `${url}mod?k=${encodeURIComponent(this.modToken)}` : null;
  }

  /** Startet den Server (falls noch nicht gestartet). Probiert ein paar Ports, falls einer belegt ist. */
  async start(port = DEFAULT_PORT, host = '0.0.0.0') {
    if (this.server) return { port: this.port, url: this.url };
    if (!this.startPromise) {
      this.startPromise = (async () => {
        for (let p = port; p < port + 20; p++) {
          const server = http.createServer((req, res) => this.handle(req, res).catch((err) => {
            console.error('Handy-Server', err);
            if (!res.headersSent) res.writeHead(500);
            res.end();
          }));
          const ok = await new Promise((resolve) => {
            server.once('error', () => resolve(false));
            server.listen(p, host, () => resolve(true));
          });
          if (ok) {
            this.server = server;
            this.port = server.address().port;
            this.heartbeat = setInterval(() => {
              this.send(':\n\n');
              for (const c of this.modClients) c.res.write(':\n\n');
            }, 15000);
            return { port: this.port, url: this.url };
          }
          if (port === 0) break;
        }
        throw new Error('Kein freier Port für die Handys gefunden.');
      })().finally(() => {
        this.startPromise = null;
      });
    }
    return this.startPromise;
  }

  async stop() {
    clearInterval(this.heartbeat);
    for (const c of [...this.clients, ...this.modClients]) c.res.end();
    this.clients.clear();
    this.modClients.clear();
    if (this.server) await new Promise((r) => this.server.close(r));
    this.server = null;
    this.startPromise = null;
    this.port = null;
  }

  /** Neuer Stand für alle Handys (nur wenn er sich geändert hat). */
  setState(view) {
    const json = JSON.stringify(view ?? null);
    if (json === this.stateJson) return;
    this.state = view;
    this.stateJson = json;
    this.send(`event: state\ndata: ${json}\n\n`);
  }

  /** Neuer Stand für das Moderator-Tablet: kind = 'quiz' (das Quiz) oder 'state' (Spielstand usw.). */
  setMod(kind, value) {
    const json = JSON.stringify(value ?? null);
    if (json === this.modJson[kind]) return;
    this.modJson[kind] = json;
    for (const c of this.modClients) c.res.write(`event: ${kind}\ndata: ${json}\n\n`);
  }

  send(chunk) {
    for (const c of this.clients) c.res.write(chunk);
  }

  modCount() {
    return this.modClients.size;
  }

  /** Neuen Moderator-Schlüssel setzen und alle bisherigen Moderator-Tablets sofort trennen. */
  rotateModToken(nextToken = newModToken()) {
    this.modToken = nextToken;
    for (const c of [...this.modClients]) c.res.end();
    this.modClients.clear();
    this.onModClients?.(0);
    return this.modToken;
  }

  /** Konstantzeit-Vergleich mit dem aktuellen Moderator-Schlüssel. */
  tokenMatches(candidate) {
    const a = Buffer.from(String(candidate || ''));
    const b = Buffer.from(String(this.modToken || ''));
    return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  /** Hat die Anfrage den richtigen Moderator-Schlüssel (per HttpOnly-Cookie oder Query ?k=…)? */
  modAllowed(url, req) {
    const cookieToken = parseCookies(req?.headers?.cookie)[MOD_COOKIE];
    if (cookieToken && this.tokenMatches(cookieToken)) return true;
    const queryToken = url?.searchParams?.get('k');
    return Boolean(queryToken && this.tokenMatches(queryToken));
  }

  counts() {
    const counts = {};
    for (const c of this.clients) counts[c.teamId] = (counts[c.teamId] || 0) + 1;
    return counts;
  }

  async handle(req, res) {
    const url = new URL(req.url, 'http://x');
    const headers = { 'Cache-Control': 'no-store' };

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      const html = await fs.readFile(this.page);
      res.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    if (req.method === 'GET' && url.pathname === '/api/events') {
      res.writeHead(200, { ...headers, 'Content-Type': 'text/event-stream', Connection: 'keep-alive' });
      res.write(`retry: 1500\nevent: state\ndata: ${this.stateJson}\n\n`);
      const client = { res, teamId: String(url.searchParams.get('team') || '').slice(0, 80) };
      this.clients.add(client);
      this.onClients?.(this.counts());
      req.on('close', () => {
        this.clients.delete(client);
        this.onClients?.(this.counts());
      });
      return;
    }

    if (url.pathname === '/mod' || url.pathname.startsWith('/mod/')) return this.handleMod(req, res, url, headers);
    if (req.method === 'GET' && url.pathname.startsWith('/app/')) return this.serveStatic(res, url.pathname.slice(5));

    if (req.method === 'POST' && (url.pathname === '/api/buzz' || url.pathname === '/api/answer')) {
      const body = await readJson(req);
      const result = body
        ? await this.onAction?.({
            type: url.pathname === '/api/buzz' ? 'buzz' : 'answer',
            teamId: String(body.teamId || ''),
            text: String(body.text ?? '').slice(0, 500),
          })
        : { ok: false, error: 'Ungültige Anfrage.' };
      res.writeHead(200, { ...headers, 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(result || { ok: false, error: 'Das Quiz antwortet gerade nicht.' }));
    }

    res.writeHead(404, headers);
    res.end('Nicht gefunden');
  }

  async handleMod(req, res, url, headers) {
    // Aufruf per QR-Code (/mod?k=<gültig>): HttpOnly-Cookie setzen und per 302 auf /mod weiterleiten,
    // damit der geheime Schlüssel nicht dauerhaft in URL, Verlauf oder Referrer steht.
    if (req.method === 'GET' && url.pathname === '/mod' && url.searchParams.has('k')) {
      const k = url.searchParams.get('k');
      if (this.tokenMatches(k)) {
        res.writeHead(302, {
          ...headers,
          Location: '/mod',
          'Referrer-Policy': 'no-referrer',
          'Set-Cookie': `${MOD_COOKIE}=${encodeURIComponent(this.modToken)}; HttpOnly; SameSite=Strict; Path=/mod`,
        });
        return res.end();
      }
    }
    if (!this.modAllowed(url, req)) {
      res.writeHead(403, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<body style="font-family:sans-serif;background:#14121c;color:#f4f1fa;padding:2rem;text-align:center">' +
        '<h1>🔒 Nur für die Moderation</h1><p>Bitte den <b>Moderator-QR-Code</b> am Laptop scannen (Knopf „📲 Tablet“).</p>');
    }
    if (req.method === 'GET' && url.pathname === '/mod') return this.serveStatic(res, 'renderer/remote.html');

    if (req.method === 'GET' && url.pathname === '/mod/api/events') {
      res.writeHead(200, { ...headers, 'Content-Type': 'text/event-stream', Connection: 'keep-alive' });
      res.write(`retry: 1500\nevent: quiz\ndata: ${this.modJson.quiz}\n\nevent: state\ndata: ${this.modJson.state}\n\n`);
      const client = { res };
      this.modClients.add(client);
      this.onModClients?.(this.modCount());
      req.on('close', () => {
        this.modClients.delete(client);
        this.onModClients?.(this.modCount());
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/mod/api/call') {
      const body = await readJson(req, 64 * 1024);
      const result = body && typeof body.method === 'string' && Array.isArray(body.args ?? [])
        ? await this.onModCall?.({ method: body.method, args: body.args ?? [] })
        : { ok: false, error: 'Ungültige Anfrage.' };
      res.writeHead(200, { ...headers, 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(result || { ok: false, error: 'Das Quiz antwortet gerade nicht.' }));
    }

    if (req.method === 'GET' && url.pathname.startsWith('/mod/media/') && this.mediaFile) {
      const [quizId, ...rest] = url.pathname.slice('/mod/media/'.length).split('/').map(decodeURIComponent);
      let file;
      try {
        file = this.mediaFile(quizId, rest.join('/'));
      } catch {
        file = null;
      }
      return this.sendFile(res, file, { sandboxSvg: true });
    }

    res.writeHead(404, headers);
    res.end('Nicht gefunden');
  }

  /** Programmdatei aus src/renderer bzw. src/shared. */
  serveStatic(res, rel) {
    const [dir] = rel.split('/');
    const base = path.join(this.srcDir, dir);
    const file = path.resolve(this.srcDir, decodeURIComponent(rel));
    const ok = STATIC_DIRS.includes(dir) && file.startsWith(base + path.sep);
    return this.sendFile(res, ok ? file : null);
  }

  async sendFile(res, file, { sandboxSvg = false } = {}) {
    const data = file ? await fs.readFile(file).catch(() => null) : null;
    if (!data) {
      res.writeHead(404, { 'Cache-Control': 'no-store' });
      return res.end('Nicht gefunden');
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Cache-Control': 'no-cache',
      'Content-Type': STATIC_TYPES[ext] || 'application/octet-stream',
      'Content-Length': String(data.length),
      'X-Content-Type-Options': 'nosniff',
      ...(sandboxSvg && ext === '.svg' ? { 'Content-Security-Policy': 'sandbox' } : {}),
    });
    res.end(data);
  }
}

/** JSON-Körper lesen (standardmäßig höchstens 4 KB). */
function readJson(req, limit = 4096) {
  return new Promise((resolve) => {
    let data = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > limit) {
        req.destroy();
        resolve(null);
      }
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(data));
      } catch {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}
