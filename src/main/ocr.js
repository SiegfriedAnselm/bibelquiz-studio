// Optionales macOS Vision OCR für gescannte Notenseiten (Electron auf macOS).
// Auf Nicht-macOS oder bei Fehlern / Timeout wird sicher [] geliefert.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SWIFT_SCRIPT = path.join(__dirname, 'ocr.swift');

const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));

/** Vision-Koordinaten (Ursprung unten links) → normalisierte Koordinaten (Ursprung oben links). */
export function visionRectToTopLeft(box) {
  if (!box || typeof box !== 'object') return null;
  const x = clamp01(box.x);
  const w = Math.min(1 - x, Math.max(0, Number(box.w) || 0));
  const h = Math.min(1, Math.max(0, Number(box.h) || 0));
  const y = clamp01(1 - (Number(box.y) || 0) - h);
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

/**
 * Erkennt Textboxen in einer Bilddatei via macOS Apple Vision (swift).
 * Liefert Array<{ text, x, y, w, h }> in normalisierten Koordinaten (0..1, Ursprung oben links).
 */
export async function ocrImageFile(filePath, { timeoutMs = 15000, platform = process.platform } = {}) {
  if (platform !== 'darwin' || !filePath) return [];
  const stat = await fs.stat(filePath).catch(() => null);
  if (!stat?.isFile()) return [];

  return new Promise((resolve) => {
    execFile(
      'swift',
      [SWIFT_SCRIPT, filePath],
      { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (err || !stdout) return resolve([]);
        try {
          const parsed = JSON.parse(stdout.trim());
          if (!Array.isArray(parsed)) return resolve([]);
          const boxes = parsed
            .filter((b) => b && typeof b.text === 'string' && b.text.trim()
              && Number.isFinite(Number(b.x)) && Number.isFinite(Number(b.y))
              && Number.isFinite(Number(b.w)) && Number.isFinite(Number(b.h)))
            .map((b) => ({
              text: b.text.trim(),
              x: clamp01(b.x),
              y: clamp01(b.y),
              w: Math.min(1 - clamp01(b.x), Math.max(0, Number(b.w))),
              h: Math.min(1 - clamp01(b.y), Math.max(0, Number(b.h))),
            }))
            .filter((b) => b.w > 0 && b.h > 0);
          resolve(boxes);
        } catch {
          resolve([]);
        }
      },
    );
  });
}
