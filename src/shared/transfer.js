// Export / Import / Duplizieren von Quizzen als .bibelquiz-Datei (ZIP mit quiz.json + media/).
// `api` ist window.studio (Desktop oder Browser) – beide bieten dieselben Funktionen.
import { normalizeQuiz, collectMedia, newId } from './model.js';
import { createZip, readZip } from './zip.js';

export const FILE_EXTENSION = 'bibelquiz';

/** Nur einfache Pfade unter media/ sind erlaubt (Schutz vor "../" in fremden Dateien). */
export function isSafeMediaPath(rel) {
  return typeof rel === 'string' && /^media\/[^/\\]+$/.test(rel) && !rel.includes('..');
}

/** Streng validierte Quiz-ID (nur Buchstaben, Ziffern, _ und -); sonst sichere neue ID. */
export function sanitizeQuizId(id) {
  const s = typeof id === 'string' ? id.trim() : '';
  return /^[\w-]+$/.test(s) ? s : newId('quiz');
}

/** Bereinigt ID und entfernt alle unsicheren Medienpfade direkt im Quiz-Objekt. */
export function sanitizeImportedQuiz(quiz) {
  const safePath = (p) => (isSafeMediaPath(p) ? p : null);
  quiz.id = sanitizeQuizId(quiz.id);
  if (quiz.settings?.sounds) {
    quiz.settings.sounds.start = safePath(quiz.settings.sounds.start);
    quiz.settings.sounds.stop = safePath(quiz.settings.sounds.stop);
  }
  for (const cat of quiz.categories || []) {
    for (const q of [...(cat.questions || []), ...(cat.kidsQuestions || [])]) {
      q.image = safePath(q.image);
      if (q.audio) q.audio.file = safePath(q.audio.file);
      if (q.song) q.song.file = safePath(q.song.file);
      q.sheet = safePath(q.sheet);
      if (Array.isArray(q.sheetPages)) {
        q.sheetPages = q.sheetPages.filter((p) => isSafeMediaPath(typeof p === 'string' ? p : p?.file));
      }
    }
  }
  return quiz;
}

/** Dateiname für den Medien-Ordner aus einem Original-Dateinamen. */
export function mediaFileName(original, taken = []) {
  const dot = original.lastIndexOf('.');
  const ext = dot > 0 ? original.slice(dot).toLowerCase().replace(/[^.a-z0-9]/g, '') : '';
  const base = (dot > 0 ? original.slice(0, dot) : original)
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'datei';
  let name = `${base}${ext}`;
  for (let i = 2; taken.includes(`media/${name}`); i++) name = `${base}-${i}${ext}`;
  return `media/${name}`;
}

export function exportFileName(title) {
  const clean = String(title || 'Bibelquiz').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Bibelquiz';
  return `${clean}.${FILE_EXTENSION}`;
}

/** Erzeugt die Bytes der Export-Datei. Liefert { fileName, bytes, missing }. */
export async function exportQuiz(api, quizId) {
  const quiz = await api.loadQuiz(quizId);
  const files = [{ name: 'quiz.json', data: new TextEncoder().encode(JSON.stringify(quiz, null, 2)) }];
  const missing = [];
  for (const rel of collectMedia(quiz)) {
    const data = await api.readMedia(quiz.id, rel);
    if (data) files.push({ name: rel, data: new Uint8Array(data) });
    else missing.push(rel);
  }
  return { fileName: exportFileName(quiz.title), bytes: createZip(files), missing, quiz };
}

/** Liest eine Export-Datei. Liefert { quiz, media: [{ path, bytes }] }. */
export async function parseQuizFile(bytes) {
  const files = await readZip(bytes);
  // quiz.json darf auch in einem Unterordner liegen (wenn jemand den Ordner gezippt hat)
  const jsonName = [...files.keys()].find((n) => n === 'quiz.json' || n.endsWith('/quiz.json'));
  if (!jsonName) throw new Error('In der Datei wurde kein Quiz gefunden (quiz.json fehlt).');
  const prefix = jsonName.slice(0, -'quiz.json'.length);
  let raw;
  try {
    raw = JSON.parse(new TextDecoder().decode(files.get(jsonName)));
  } catch {
    throw new Error('Die Quiz-Daten in der Datei sind beschädigt.');
  }
  const quiz = sanitizeImportedQuiz(normalizeQuiz(raw));
  const media = [];
  for (const rel of collectMedia(quiz)) {
    const data = files.get(prefix + rel);
    if (isSafeMediaPath(rel) && data) media.push({ path: rel, bytes: data });
  }
  return { quiz, media };
}

/**
 * Importiert ein gelesenes Quiz. mode:
 *   'replace' – vorhandenes Quiz mit gleicher ID überschreiben
 *   'copy'    – immer als neues Quiz anlegen
 */
export async function importParsed(api, { quiz, media }, mode = 'copy') {
  const q = structuredClone(quiz);
  if (mode === 'copy') q.id = newId('quiz');
  return api.importQuiz(q, media);
}

export async function duplicateQuiz(api, quizId) {
  const { bytes } = await exportQuiz(api, quizId);
  const parsed = await parseQuizFile(bytes);
  parsed.quiz.title = `${parsed.quiz.title} (Kopie)`;
  return importParsed(api, parsed, 'copy');
}
