// Handy-Server: Die Teams öffnen auf ihren Handys eine kleine Seite im selben WLAN
// (per QR-Code) und können dort buzzern oder Antworten einloggen.
//
//   GET  /                 Handy-Seite
//   GET  /api/events       Server-Sent Events: aktueller Stand (phoneView) – ?team=<id> zählt das Handy beim Team mit
//   POST /api/buzz         { teamId }
//   POST /api/answer       { teamId, text }
//
// Ohne Electron-Abhängigkeit, damit es sich auch in Node testen lässt.

import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PHONE_PAGE = path.resolve(__dirname, '..', 'phone', 'index.html');
export const DEFAULT_PORT = 8770;

/** IPv4-Adresse im lokalen Netz (WLAN/LAN), bevorzugt private Bereiche. */
export function lanAddress(interfaces = os.networkInterfaces()) {
  const all = Object.values(interfaces).flat().filter((a) => a && (a.family === 'IPv4' || a.family === 4) && !a.internal);
  const usable = all.filter((a) => !a.address.startsWith('169.254.'));
  const isPrivate = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
  return (usable.find((a) => isPrivate(a.address)) || usable[0])?.address || null;
}

export class PhoneServer {
  /**
   * @param {object} opts
   *   onAction(msg) → Promise<{ ok, error }>   msg = { type: 'buzz'|'answer', teamId, text }
   *   onClients(counts)                         counts = { teamId: Anzahl Handys, '': ohne Team }
   */
  constructor({ onAction, onClients, page = PHONE_PAGE } = {}) {
    this.onAction = onAction;
    this.onClients = onClients;
    this.page = page;
    this.server = null;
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

  /** Startet den Server (falls noch nicht gestartet). Probiert ein paar Ports, falls einer belegt ist. */
  async start(port = DEFAULT_PORT, host = '0.0.0.0') {
    if (this.server) return { port: this.port, url: this.url };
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
        this.heartbeat = setInterval(() => this.send(':\n\n'), 15000);
        return { port: this.port, url: this.url };
      }
      if (port === 0) break;
    }
    throw new Error('Kein freier Port für die Handys gefunden.');
  }

  async stop() {
    clearInterval(this.heartbeat);
    for (const c of this.clients) c.res.end();
    this.clients.clear();
    if (this.server) await new Promise((r) => this.server.close(r));
    this.server = null;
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

  send(chunk) {
    for (const c of this.clients) c.res.write(chunk);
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
}

/** JSON-Körper lesen (höchstens 4 KB). */
function readJson(req) {
  return new Promise((resolve) => {
    let data = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 4096) {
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
