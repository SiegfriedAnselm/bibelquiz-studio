// Atomares Schreiben mit eindeutigen temporären Dateinamen und sicheres JSON-Lesen.
import fs from 'node:fs/promises';
import crypto from 'node:crypto';

let seq = 0;

/** Eindeutiges Suffix für temporäre Dateien/Ordner (verhindert Kollisionen bei parallelen Schreibvorgängen). */
export function uniqueSuffix() {
  seq = (seq + 1) % 1e9;
  return `${process.pid}-${Date.now().toString(36)}-${seq}-${crypto.randomBytes(4).toString('hex')}`;
}

/** Schreibt eine Datei zuerst in eine eindeutige .tmp-Datei und benennt sie dann atomar um. */
export async function writeFileAtomic(file, content, encoding = 'utf8') {
  const tmp = `${file}.${uniqueSuffix()}.tmp`;
  try {
    await fs.writeFile(tmp, content, encoding);
    await fs.rename(tmp, file);
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => {});
    throw err;
  }
}

/** Liest eine JSON-Datei sicher; liefert bei fehlender oder defekter Datei den Fallback. */
export async function readJsonSafe(file, fallback = {}) {
  try {
    const parsed = JSON.parse(await fs.readFile(file, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}
