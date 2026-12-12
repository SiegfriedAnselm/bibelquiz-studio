// Texterkennung auf Notenseiten mit Hinweis-Phrasen abgleichen (reines ES-Modul für Node & Browser).
// Unterstützt deutsche Umlaute/ß, Satzzeichen, Silbentrennung („En-gel-stim-men“, „En - gel - stim - men“),
// Phrasen über Zeilenumbrüche (je Zeile ein eigenes Rechteck) sowie Padding und Duplikat-Deduplizierung.
import { normalizeRect } from './model.js';

const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));

/**
 * Text für den Vergleich auf deutschen Liedblättern normalisieren:
 * Kleinschreibung, ä/ö/ü → ae/oe/ue, ß → ss, Satzzeichen/Bindestriche entfernen.
 */
export function normalizeSheetWord(text) {
  let s = String(text || '').toLowerCase();
  // Führende Strophennummer direkt vor einem Wort abtrennen (z. B. „1.Allmachtswort“)
  s = s.replace(/^\d+\.(?=\p{L})/u, '');
  s = s
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}]/gu, '');
  return s;
}

/** Phrase in normalisierte Wörter zerlegen (Gedankenstriche und Leerzeichen trennen Wörter, Bindestriche im Wort bleiben verbunden). */
export function tokenizePhrase(phrase) {
  return String(phrase || '')
    .split(/[\s–—/]+/)
    .map(normalizeSheetWord)
    .filter(Boolean);
}

/** Toleranter Wortvergleich: exakte Gleichheit oder 1 Zeichen Unterschied ab 5 Zeichen (z. B. OCR-Lesefehler / alte Rechtschreibung). */
export function sameSheetWord(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}

/** Rechteck-Überschneidung prüfen (für Deduplizierung gegen vorhandene Markierungen). */
export function rectsOverlapSimilar(a, b) {
  if (!a || !b) return false;
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const iw = Math.max(0, x2 - x1);
  const ih = Math.max(0, y2 - y1);
  const inter = iw * ih;
  if (inter <= 0) return false;
  const areaA = a.w * a.h;
  const areaB = b.w * b.h;
  const union = areaA + areaB - inter;
  if (union > 0 && inter / union >= 0.6) return true;
  const minArea = Math.min(areaA, areaB);
  return minArea > 0 && inter / minArea >= 0.8 && Math.max(areaA, areaB) / minArea <= 2.2;
}

/** Entfernt Duplikate aus `candidates` (sowohl gegen `existingMarks` als auch untereinander). */
export function dedupeMarks(candidates, existingMarks = []) {
  const existing = (existingMarks || []).map(normalizeRect).filter(Boolean);
  const out = [];
  for (const raw of candidates || []) {
    const r = normalizeRect(raw);
    if (!r) continue;
    if (existing.some((e) => rectsOverlapSimilar(r, e))) continue;
    if (out.some((e) => rectsOverlapSimilar(r, e))) continue;
    out.push(r);
  }
  return out;
}

/** Boxen nach visuellen Zeilen gruppieren und in Leserichtung (oben→unten, links→rechts) sortieren. */
function groupIntoLines(boxes) {
  const valid = (boxes || [])
    .filter((b) => b && typeof b === 'object' && String(b.text || '').trim()
      && Number.isFinite(Number(b.x)) && Number.isFinite(Number(b.y))
      && Number.isFinite(Number(b.w)) && Number.isFinite(Number(b.h))
      && Number(b.w) > 0 && Number(b.h) > 0)
    .map((b) => ({
      text: String(b.text),
      x: clamp01(b.x),
      y: clamp01(b.y),
      w: Math.min(1 - clamp01(b.x), Number(b.w)),
      h: Math.min(1 - clamp01(b.y), Number(b.h)),
    }))
    .filter((b) => b.w > 0 && b.h > 0);

  valid.sort((a, b) => (a.y + a.h / 2) - (b.y + b.h / 2) || a.x - b.x);

  const lines = [];
  for (const b of valid) {
    const cy = b.y + b.h / 2;
    let best = null;
    let bestDist = Infinity;
    for (const line of lines) {
      const tol = Math.max(line.avgH, b.h) * 0.6;
      const dist = Math.abs(cy - line.avgCy);
      if (dist <= tol && dist < bestDist) {
        best = line;
        bestDist = dist;
      }
    }
    if (best) {
      best.boxes.push(b);
      const n = best.boxes.length;
      best.avgCy = (best.avgCy * (n - 1) + cy) / n;
      best.avgH = (best.avgH * (n - 1) + b.h) / n;
    } else {
      lines.push({ avgCy: cy, avgH: b.h, boxes: [b] });
    }
  }

  lines.sort((a, b) => a.avgCy - b.avgCy);
  for (const line of lines) line.boxes.sort((a, b) => a.x - b.x);
  return lines;
}

/** Mehrwort-Boxen (z. B. aus Zeilen-OCR) anteilig in Einzel-Tokens mit geschätzter x-Position teilen. */
function splitBoxTokens(box, lineIdx) {
  const trimmed = box.text.trim();
  const matches = [...trimmed.matchAll(/\S+/g)];
  if (matches.length <= 1) {
    return [{ raw: trimmed, x: box.x, y: box.y, w: box.w, h: box.h, lineIdx }];
  }
  const len = trimmed.length || 1;
  return matches.map((m) => {
    const start = m.index;
    const end = start + m[0].length;
    return {
      raw: m[0],
      x: box.x + (start / len) * box.w,
      y: box.y,
      w: Math.max(0.002, ((end - start) / len) * box.w),
      h: box.h,
      lineIdx,
    };
  });
}

const PURE_CONNECTOR = /^[-\u00ad_]+$/;
const ENDS_HYPHEN = /[-\u00ad_]+$/;
const STARTS_HYPHEN = /^[-\u00ad_]+/;

/**
 * Roh-Tokens zu Wörtern zusammenführen (inkl. Silbentrennung wie „En- gel- stim- men“ oder „En - gel - stim - men“).
 * Jedes Wort behält die Liste der beteiligten Rechtecke (mit lineIdx).
 */
export function buildSheetWords(boxes) {
  const lines = groupIntoLines(boxes);
  const rawTokens = [];
  lines.forEach((line, lineIdx) => {
    for (const box of line.boxes) rawTokens.push(...splitBoxTokens(box, lineIdx));
  });

  const words = [];
  let joinNext = false;
  let pendingConnectorRects = [];

  for (const tok of rawTokens) {
    if (PURE_CONNECTOR.test(tok.raw)) {
      if (words.length) {
        joinNext = true;
        pendingConnectorRects.push({ x: tok.x, y: tok.y, w: tok.w, h: tok.h, lineIdx: tok.lineIdx });
      }
      continue;
    }

    const norm = normalizeSheetWord(tok.raw);
    if (!norm) {
      // Reines Satzzeichen (z. B. „–“, „:“) trennt Wörter und bricht Silbenverbindung ab
      joinNext = false;
      pendingConnectorRects = [];
      continue;
    }

    const rect = { x: tok.x, y: tok.y, w: tok.w, h: tok.h, lineIdx: tok.lineIdx };
    const shouldJoin = Boolean(words.length && (joinNext || STARTS_HYPHEN.test(tok.raw)));

    if (shouldJoin) {
      const prev = words[words.length - 1];
      prev.norm += norm;
      prev.rects.push(...pendingConnectorRects, rect);
    } else {
      words.push({ norm, rects: [rect] });
    }

    pendingConnectorRects = [];
    joinNext = ENDS_HYPHEN.test(tok.raw);
  }

  return words;
}

/**
 * Versucht ab `startIdx`, eine Phrase gegen `words` zu matchen.
 * Unterstützt auch Silben ohne erkannten Bindestrich (bis zu 6 aufeinanderfolgende Tokens je Zielwort).
 * Liefert End-Index (exklusiv) oder -1.
 */
function matchAt(words, startIdx, phraseWords) {
  let wi = startIdx;
  for (let pi = 0; pi < phraseWords.length; pi++) {
    if (wi >= words.length) return -1;
    const target = phraseWords[pi];

    // 1. Direkter 1:1-Wortvergleich
    if (sameSheetWord(words[wi].norm, target)) {
      wi += 1;
      continue;
    }

    // 2. Silben ohne Bindestrich zusammenziehen (z. B. OCR hat „-“ übersehen: ["En", "gel", "stim", "men"])
    let combined = words[wi].norm;
    let matchedSpan = 0;
    const maxSpan = Math.min(6, words.length - wi);
    for (let span = 2; span <= maxSpan && combined.length < target.length + 2; span++) {
      combined += words[wi + span - 1].norm;
      if (sameSheetWord(combined, target)) {
        matchedSpan = span;
        break;
      }
    }
    if (matchedSpan) {
      wi += matchedSpan;
      continue;
    }

    return -1;
  }
  return wi;
}

/** Rechtecke nach Zeile (`lineIdx`) zu je einem gepolsterten, geclampten Rechteck zusammenfassen. */
function mergeRectsByLine(rects, padX, padY) {
  const byLine = new Map();
  for (const r of rects) {
    const arr = byLine.get(r.lineIdx) || [];
    arr.push(r);
    byLine.set(r.lineIdx, arr);
  }
  const out = [];
  for (const lineIdx of [...byLine.keys()].sort((a, b) => a - b)) {
    const group = byLine.get(lineIdx);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const r of group) {
      if (r.x < minX) minX = r.x;
      if (r.y < minY) minY = r.y;
      if (r.x + r.w > maxX) maxX = r.x + r.w;
      if (r.y + r.h > maxY) maxY = r.y + r.h;
    }
    const x = clamp01(minX - padX);
    const y = clamp01(minY - padY);
    const x2 = clamp01(maxX + padX);
    const y2 = clamp01(maxY + padY);
    const norm = normalizeRect({ x, y, w: x2 - x, h: y2 - y });
    if (norm) out.push(norm);
  }
  return out;
}

/**
 * Sucht alle Hinweis-Phrasen in den erkannten Textboxen einer Notenseite.
 * @param {Array<{text:string,x:number,y:number,w:number,h:number}>} boxes Normalisierte Textboxen (0..1, Ursprung oben links)
 * @param {string[]} phrases Gesuchte Hinweise / Phrasen
 * @param {{ existingMarks?: Array<{x:number,y:number,w:number,h:number}>, padX?: number, padY?: number } | Array} [options]
 * @returns {{ marks: Array<{x:number,y:number,w:number,h:number}>, matchedCount: number, totalCount: number }}
 */
export function matchSheetPhrases(boxes, phrases, options = {}) {
  const opts = Array.isArray(options) ? { existingMarks: options } : (options || {});
  const padX = opts.padX ?? 0.004;
  const padY = opts.padY ?? 0.003;
  const existingMarks = opts.existingMarks || [];

  const tokenized = (phrases || []).map(tokenizePhrase).filter((w) => w.length > 0);
  const totalCount = tokenized.length;
  if (!totalCount) return { marks: [], matchedCount: 0, totalCount: 0 };

  const words = buildSheetWords(boxes);
  if (!words.length) return { marks: [], matchedCount: 0, totalCount };

  let matchedCount = 0;
  const rawMarks = [];

  for (const phraseWords of tokenized) {
    let found = null;
    for (let i = 0; i < words.length; i++) {
      const end = matchAt(words, i, phraseWords);
      if (end > i) {
        found = { start: i, end };
        break;
      }
    }
    if (!found) continue;
    matchedCount += 1;
    const rects = [];
    for (let i = found.start; i < found.end; i++) rects.push(...words[i].rects);
    rawMarks.push(...mergeRectsByLine(rects, padX, padY));
  }

  const marks = dedupeMarks(rawMarks, existingMarks);
  return { marks, matchedCount, totalCount };
}
