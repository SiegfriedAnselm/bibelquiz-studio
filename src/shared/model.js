// Datenmodell des Bibelquiz-Studios.
//
// Ein Quiz liegt als Ordner vor:  <quiz-ordner>/quiz.json  +  <quiz-ordner>/media/*
// Medienpfade in quiz.json sind immer relativ zum Quiz-Ordner (z. B. "media/start.wav").
// Beim Export wird genau dieser Ordner als eine .bibelquiz-Datei (ZIP) verpackt.
//
// Diese Datei läuft sowohl im Hauptprozess (Node) als auch im Fenster (Browser),
// darum nutzt sie keine Node- oder DOM-Funktionen.
import { hasPassage } from './bible.js';

export const FORMAT = 'bibelquiz';
export const FORMAT_VERSION = 1;

/** Fragetypen. Jede Kategorie darf die Typen frei mischen. */
export const QUESTION_TYPES = {
  standard: { label: 'Frage & Antwort', icon: '❓' },
  emoji: { label: 'Emoji-Reihe', icon: '😊' },
  reveal: { label: 'Bild / Hinweise aufdecken', icon: '🖼️' },
  audio: { label: 'Ohrwurm (Audio)', icon: '🎵' },
  blitz: { label: 'Blitzrunde', icon: '⚡' },
  estimate: { label: 'Schätzfrage', icon: '🔢' },
  choice: { label: 'Entweder-Oder', icon: '⚖️' },
};

/**
 * Handy-Modus (nur wenn beim Spielstart „Handys“ eingeschaltet ist): wie antworten die Teams auf diese Frage?
 *  - auto    nach Fragetyp (siehe phoneModeFor)
 *  - buzzer  wer zuerst drückt, antwortet laut
 *  - input   jedes Team loggt seine Antwort auf dem Handy ein; das erste richtige Team gewinnt
 *  - inputAll  wie input, aber jedes Team mit richtiger Antwort bekommt die Punkte
 *  - off     ohne Handys wie gewohnt
 */
export const PHONE_MODES = {
  auto: 'Automatisch',
  buzzer: '🔔 Buzzer',
  input: '✍ Eintippen – erste richtige gewinnt',
  inputAll: '✍ Eintippen – jede richtige zählt',
  off: 'Ohne Handys',
};

/**
 * Handy-Modus einer Frage: Buzzer bei normalen Fragen, Eingabe bei Hinweis-, Lied- und Schätzfragen,
 * Entweder-Oder: jedes Team tippt (jede richtige zählt), aus bei Blitzrunde/Kinderfrage.
 */
export function phoneModeFor(q, isKids = false) {
  if (!q || q.type === 'blitz') return 'off';
  if (q.phoneMode && q.phoneMode !== 'auto' && PHONE_MODES[q.phoneMode]) return q.phoneMode;
  if (isKids) return 'off';
  if (q.type === 'choice') return 'inputAll'; // jedes Team tippt eine der vier Möglichkeiten an – oder antwortet schon vorher
  return q.type === 'standard' ? 'buzzer' : 'input';
}

export const DEFAULT_COLORS = ['#7030A0', '#00A651', '#E8731A', '#0070C0', '#E02020', '#0F8B8D', '#B8860B', '#1F1F1F'];

let counter = 0;
export function newId(prefix = 'id') {
  counter = (counter + 1) % 1e6;
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}${counter.toString(36)}`;
}

export function createQuiz(title = 'Neues Bibelquiz') {
  const now = new Date().toISOString();
  return {
    format: FORMAT,
    version: FORMAT_VERSION,
    id: newId('quiz'),
    title,
    createdAt: now,
    updatedAt: now,
    settings: {
      blitzSeconds: 30,
      sounds: { start: null, stop: null },
    },
    blitzStack: { items: [], next: 0 },
    categories: [],
  };
}

/**
 * Gemeinsamer Blitz-Stapel eines Quizzes: Blitzfelder ohne eigene Fragen ziehen fortlaufend daraus.
 *  items  [{ q, a }] in Spielreihenfolge
 *  next   hier beginnt die nächste Blitzrunde (bleibt im Quiz gespeichert, auch für das nächste Spiel)
 */
export function normalizeBlitzStack(raw) {
  const items = Array.isArray(raw?.items)
    ? raw.items.filter((it) => it && typeof it === 'object').map((it) => ({ q: String(it.q ?? ''), a: String(it.a ?? '') }))
    : [];
  const next = Math.floor(Number(raw?.next));
  return { items, next: Number.isFinite(next) && next >= 0 && next < items.length ? next : 0 };
}

/** Zieht diese Blitzrunde aus dem Stapel des Quizzes? (Nur wenn das Feld keine eigenen Fragen hat.) */
export function usesBlitzStack(quiz, q) {
  return q?.type === 'blitz' && !(q.blitz?.items?.length) && (quiz?.blitzStack?.items?.length || 0) > 0;
}

/** Hier beginnt ein neues Spiel im Stapel: wo das letzte aufgehört hat – außer mehr als die Hälfte ist schon verbraucht. */
export function blitzStackStart(quiz) {
  const n = quiz?.blitzStack?.items?.length || 0;
  const next = Number(quiz?.blitzStack?.next) || 0;
  return n && next > 0 && next <= n / 2 ? next : 0;
}

/** Fragen einer Blitzrunde in Spielreihenfolge: die eigenen des Feldes, sonst der Stapel ab `start` (am Ende geht es vorne weiter). */
export function blitzRoundItems(quiz, q, start = 0) {
  if (!usesBlitzStack(quiz, q)) return q?.blitz?.items || [];
  const items = quiz.blitzStack.items;
  const s = ((Math.floor(Number(start) || 0) % items.length) + items.length) % items.length;
  return [...items.slice(s), ...items.slice(0, s)];
}

/**
 * Wer antwortet in einer Kategorie?
 *  - team  nur das Team, das das Feld gewählt hat (Standard)
 *  - all   alle Teams gleichzeitig (z. B. auf Zettel); jedes richtige Team bekommt die Punkte
 */
export const ANSWER_MODES = {
  team: 'Nur das wählende Team',
  all: 'Alle Teams',
};

export function createCategory(name = 'Neue Kategorie', color = DEFAULT_COLORS[0]) {
  return { id: newId('cat'), name, color, description: '', answerMode: 'team', questions: [], kidsQuestions: [] };
}

/** Standard-Erklärung je Fragetyp – fürs Kategorien-Intro, wenn keine eigene Erklärung eingetragen ist. */
export const DEFAULT_DESCRIPTIONS = {
  standard: 'Frage lesen, Antwort finden – je schwerer, desto mehr Punkte.',
  emoji: 'Eine biblische Geschichte in Emojis – erkennt ihr sie?',
  reveal: 'Hinweis für Hinweis wird es leichter – wer kommt zuerst drauf?',
  audio: 'Ihr hört einen kurzen Ausschnitt – welches Lied ist das?',
  blitz: 'Ein Team, ein Countdown, viele schnelle Fragen – jede richtige Antwort zählt.',
  estimate: 'Keiner weiß es genau – wer am nächsten dran liegt, gewinnt.',
  choice: 'Vier Antworten, nur eine stimmt – und alle klingen richtig.',
};

/** Erklärung einer Kategorie in einem Satz: eigene Erklärung oder passend zum häufigsten Fragetyp. */
export function categoryDescription(cat) {
  const own = String(cat?.description || '').trim();
  if (own) return own;
  const count = {};
  for (const q of cat?.questions || []) count[q.type] = (count[q.type] || 0) + 1;
  const type = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
  return DEFAULT_DESCRIPTIONS[type] || '';
}

/**
 * Eine Frage. Nicht jedes Feld ist für jeden Typ relevant:
 *  - prompt     Fragetext (bei emoji/reveal optional, z. B. "Welche Geschichte?")
 *  - answer     Antworttext, reference  Bibelstelle
 *  - bonus      { points, question, answer } – Zusatzfrage, z. B. +50 für den Namen;
 *               der Beamer zeigt erst die Frage, die Antwort mit einem weiteren „Weiter“
 *  - image      Medienpfad eines Bildes (reveal, standard)
 *  - hints      Liste von Texten/Emojis, die nacheinander aufgedeckt werden (emoji, reveal)
 *  - hintNotes  Erklärung je Emoji-Schritt (gleiche Reihenfolge wie hints, leer = keine) – steht bei der Auflösung
 *               am Beamer unter dem Emoji, damit man nachvollziehen kann, warum es gewählt wurde (emoji)
 *  - audio      { file, start, stages: [Sekunden …], starts?: [Sekunden | null …] } (audio);
 *               starts = eigene Startstelle je Ausschnitt, leer/fehlend = gemeinsame Startstelle start
 *  - blitz      { seconds, pointsPerCorrect, items: [{ q, a }] } (blitz)
 *  - label      Optionaler Text für das Feld am Brett statt der Punktzahl (z. B. "Blitz")
 *  - notes      Notizen nur für die Moderation
 *  - othersCanAnswer  Bei falscher Antwort dürfen die anderen Teams antworten (halbe Punkte)
 *  - extraHints Zusatzhilfe: Zeilen, die die Moderation nur bei Bedarf einzeln einblendet
 *               (z. B. die Liedzeilen vor dem letzten Hinweis, wenn die Kinder nicht draufkommen)
 *  - estimate   { value } – Lösung der Schätzfrage als Zahl (für den Zahlenstrahl); leer = aus der Antwort lesen
 *  - choice     { options: [Text …], correct } – Entweder-Oder: vier (mindestens zwei) Möglichkeiten, correct = Nummer der richtigen (ab 0);
 *               answer ist dann die Erklärung zur Auflösung (leer = die richtige Möglichkeit)
 *  - sheet      Medienpfad der Noten zum Lied (PDF oder Bild) – wird mit exportiert
 *  - sheetPages Bilder der Notenseiten für die Anzeige am Beamer: [{ file, w, h, crop, marks }] – w/h = Bildgröße in Pixeln,
 *               crop = gezeigter Ausschnitt { x, y, w, h } (Anteile 0–1 der Seite, null = ganze Seite),
 *               marks = gelbe Markierungen [{ x, y, w, h }] (Anteile der ganzen Seite). PDFs werden beim Hochladen umgewandelt.
 *  - marks      Was im Bibeltext gelb markiert wird (Zeilen); leer = Hinweise bzw. richtige Entweder-Oder-Möglichkeit, „-“ = nichts
 *  - passage    Bibelstelle fürs Quellen-Overlay nach der Auflösung; leer = die Bibelstelle oben, „-“ = keine
 *  - song       { file, url, start, seconds } – Lied zur Auflösung: Audiodatei zum Abspielen und/oder Link (z. B. YouTube);
 *               start/seconds: ab dieser Stelle so lange spielen, danach ausblenden (seconds leer = bis zum Ende)
 */
export function createQuestion(type = 'standard', points = 100) {
  const q = {
    id: newId('q'),
    type,
    points,
    label: '',
    prompt: '',
    answer: '',
    reference: '',
    bonus: null,
    image: null,
    hints: [],
    hintNotes: [],
    audio: null,
    blitz: null,
    notes: '',
    othersCanAnswer: false,
    extraHints: [],
    song: null,
    sheet: null,
    sheetPages: [],
    passage: '',
    marks: [],
    phoneMode: 'auto',
  };
  if (type === 'audio') q.audio = { file: null, start: 0, stages: [2, 4, 10] };
  if (type === 'blitz') q.blitz = { seconds: null, pointsPerCorrect: 50, items: [] };
  if (type === 'estimate') q.estimate = { value: null };
  if (type === 'choice') {
    q.points = CHOICE_POINTS;
    q.choice = { options: ['', '', '', ''], correct: 0 };
  }
  return q;
}

/** Bringt eingelesene Daten (auch ältere/unvollständige) in die aktuelle Form. */
export function normalizeQuiz(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Keine gültige Quiz-Datei.');
  if (raw.format !== FORMAT) throw new Error('Das ist keine Bibelquiz-Datei.');
  if ((raw.version ?? 1) > FORMAT_VERSION) {
    throw new Error('Diese Quiz-Datei stammt aus einer neueren Programmversion. Bitte das Programm aktualisieren.');
  }
  const base = createQuiz(raw.title || 'Ohne Titel');
  const quiz = {
    ...base,
    ...raw,
    version: FORMAT_VERSION,
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
      sounds: { ...base.settings.sounds, ...(raw.settings?.sounds || {}) },
    },
  };
  quiz.blitzStack = normalizeBlitzStack(raw.blitzStack);
  quiz.categories = (raw.categories || []).map((c, i) => {
    const cat = { ...createCategory(c.name, c.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length]), ...c };
    if (!ANSWER_MODES[cat.answerMode]) cat.answerMode = 'team';
    cat.description = String(cat.description || '');
    cat.questions = (c.questions || []).map(normalizeQuestion);
    cat.kidsQuestions = (c.kidsQuestions || []).map(normalizeQuestion);
    return cat;
  });
  return quiz;
}

function normalizeQuestion(raw) {
  const type = QUESTION_TYPES[raw.type] ? raw.type : 'standard';
  const q = { ...createQuestion(type, Number(raw.points) || 0), ...raw, type };
  q.points = Number(q.points) || 0;
  q.hints = Array.isArray(q.hints) ? q.hints.map(String) : [];
  q.hintNotes = Array.isArray(q.hintNotes) ? q.hintNotes.map((t) => String(t ?? '').trim()) : [];
  q.othersCanAnswer = Boolean(q.othersCanAnswer);
  q.extraHints = Array.isArray(q.extraHints) ? q.extraHints.map(String) : [];
  q.song = q.song && typeof q.song === 'object' ? normalizeSong(q.song) : null;
  q.sheet = q.sheet ? String(q.sheet) : null;
  q.sheetPages = Array.isArray(q.sheetPages) ? q.sheetPages.map(normalizeSheetPage).filter(Boolean) : [];
  if (!q.sheetPages.length && q.sheet && !isPdf(q.sheet)) q.sheetPages = [{ file: q.sheet, w: null, h: null, crop: null, marks: [] }];
  q.passage = String(q.passage ?? '');
  q.marks = Array.isArray(q.marks) ? q.marks.map(String) : [];
  q.bonus = normalizeBonus(q.bonus);
  if (!PHONE_MODES[q.phoneMode]) q.phoneMode = 'auto';
  if (type === 'audio') q.audio = { file: null, start: 0, stages: [2, 4, 10], ...(raw.audio || {}) };
  if (type === 'blitz') q.blitz = { seconds: null, pointsPerCorrect: 50, items: [], ...(raw.blitz || {}) };
  if (type === 'estimate') {
    const v = raw.estimate?.value;
    q.estimate = { value: v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v) };
  }
  if (type === 'choice') q.choice = normalizeChoice(raw.choice);
  return q;
}

/** Entweder-Oder-Fragen sind etwa gleich schwer und zählen darum immer gleich viel. */
export const CHOICE_POINTS = 300;

/** Extrapunkte, wenn die Entweder-Oder-Antwort schon gegeben wird, bevor die Möglichkeiten zu sehen sind. */
export const CHOICE_EARLY_BONUS = 100;

/** Kinderfrage, bei der die Eltern mitraten dürfen: es gibt nur noch diesen Anteil der Punkte. */
export const PARENTS_FACTOR = 0.75;

/** Punkte, wenn die Eltern mitraten (75 %, auf 5 gerundet): 100 → 75, 200 → 150, 50 → 40. */
export function parentsPoints(points) {
  return Math.round((Number(points) || 0) * PARENTS_FACTOR / 5) * 5;
}

/** Entweder-Oder in die Form { options: [2–4 Texte], correct } bringen. */
export function normalizeChoice(raw) {
  const options = (Array.isArray(raw?.options) ? raw.options : []).slice(0, 4).map((t) => String(t ?? ''));
  while (options.length < 2) options.push('');
  const c = Number(raw?.correct);
  const choice = { options, correct: Number.isInteger(c) && c >= 0 && c < options.length ? c : 0 };
  if (raw?.early === false) choice.early = false; // ohne Frühantwort: Möglichkeiten gleich mit der Frage
  return choice;
}

/** Entweder-Oder: darf man schon vor den Möglichkeiten antworten (+Extrapunkte)? */
export function choiceEarlyAllowed(q) {
  return q?.type === 'choice' && q.choice?.early !== false;
}

/** Buchstabe einer Möglichkeit: 0 → „A“. */
export function choiceLetter(i) {
  return String.fromCharCode(65 + i);
}

/** Entweder-Oder: Text der richtigen Möglichkeit (oder ''). */
export function choiceCorrect(q) {
  if (q?.type !== 'choice' || !q.choice) return '';
  return String(q.choice.options?.[q.choice.correct] ?? '');
}

/** Antworttext zur Auflösung: eigene Antwort, bei Entweder-Oder sonst die richtige Möglichkeit. */
export function answerText(q) {
  const own = String(q?.answer || '').trim();
  return own || choiceCorrect(q);
}

/**
 * Bonusfrage in die Form { points, question, answer } bringen.
 * Ältere Dateien hatten nur { points, text } mit „Frage – Antwort“ in einem Feld.
 */
export function normalizeBonus(b) {
  if (!b || typeof b !== 'object') return null;
  let question = String(b.question ?? '');
  let answer = String(b.answer ?? '');
  if (!question && !answer && b.text) {
    const text = String(b.text);
    const i = text.indexOf(' – ');
    if (i > 0) {
      question = text.slice(0, i).trim();
      answer = text.slice(i + 3).trim();
    } else question = text.trim();
  }
  return { points: Number(b.points) || 0, question, answer };
}

/** Alle Medienpfade, die ein Quiz benutzt – für Export und Aufräumen. */
export function collectMedia(quiz) {
  const files = new Set();
  const add = (f) => f && files.add(f);
  add(quiz.settings?.sounds?.start);
  add(quiz.settings?.sounds?.stop);
  for (const cat of quiz.categories) {
    for (const q of [...cat.questions, ...cat.kidsQuestions]) {
      add(q.image);
      add(q.audio?.file);
      add(q.song?.file);
      add(q.sheet);
      for (const p of q.sheetPages || []) add(sheetFile(p));
    }
  }
  return [...files];
}

/** Punkte für ein Team, das nach einer falschen Antwort „klaut“ (halbe Punkte, auf 5 gerundet). */
export function halfPoints(points) {
  return Math.round((Number(points) || 0) / 10) * 5;
}

/** Zahl aus Text lesen: „31.100“ → 31100, „Etwa 31.100.“ → 31100, „1,5“ → 1.5, „ca. 400 Jahre“ → 400. */
export function parseNumber(text) {
  if (typeof text === 'number') return text;
  const m = String(text ?? '').replace(/\s/g, '').match(/-?\d[\d.,]*/);
  if (!m) return NaN;
  let t = m[0].replace(/[.,]+$/, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/,(?=\d{3}$)/, '').replace(',', '.');
  return Number(t);
}

/** Lösung einer Schätzfrage als Zahl (eigenes Feld, sonst aus dem Antworttext gelesen) oder null. */
export function estimateValue(q) {
  if (q?.type !== 'estimate') return null;
  const own = q.estimate?.value;
  if (own !== null && own !== undefined && own !== '' && Number.isFinite(Number(own))) return Number(own);
  const n = parseNumber(q.answer);
  return Number.isFinite(n) ? n : null;
}

function normalizeSong(raw) {
  const num = (v) => (v === null || v === undefined || v === '' || !(Number(v) >= 0) ? null : Number(v));
  return { file: raw.file || null, url: String(raw.url || ''), start: num(raw.start), seconds: num(raw.seconds) || null };
}

/** Was „Lied abspielen“ nach der Auflösung spielt: Datei, Startstelle, Dauer (0 = bis zum Ende). */
export function songClip(q) {
  const file = songFile(q);
  if (!file) return null;
  return { file, start: Number(q.song?.start) || 0, seconds: Number(q.song?.seconds) || 0 };
}

/** Sekunden als „1:05“ (bzw. „0:07,5“ mit Zehnteln). */
export function formatTime(sec) {
  const t = Math.max(0, Number(sec) || 0);
  const totalTenths = Math.round(t * 10);
  const m = Math.floor(totalTenths / 600);
  const remTenths = totalTenths - m * 600;
  const whole = Math.floor(remTenths / 10);
  const tenth = remTenths % 10;
  return `${m}:${String(whole).padStart(2, '0')}${tenth ? `,${tenth}` : ''}`;
}

/** Ohrwurm-Ausschnitte mit Startstelle und Länge; own = eigene Startstelle statt der gemeinsamen. */
export function audioClips(q) {
  const a = q?.audio || {};
  const starts = Array.isArray(a.starts) ? a.starts : [];
  return (a.stages || []).map((s, i) => {
    const v = starts[i];
    const own = (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)) && Number(v) >= 0;
    return { start: own ? Number(v) : Number(a.start) || 0, seconds: Number(s) || 3, own };
  });
}

/** Audiodatei für „Lied abspielen“ nach der Auflösung (eigene Datei, sonst die Ohrwurm-Datei). */
export function songFile(q) {
  return q?.song?.file || (q?.type === 'audio' ? q.audio?.file : null) || null;
}

/** Link zum Lied (z. B. YouTube) – nur http(s). */
export function songUrl(q) {
  const url = String(q?.song?.url || '').trim();
  return /^https?:\/\//i.test(url) ? url : null;
}

/** Bibelstelle fürs Quellen-Overlay (eigene Angabe, sonst die Bibelstelle der Frage; „-“ = keine). */
export function passageRef(q) {
  const own = String(q?.passage || '').trim();
  if (own === '-') return '';
  return own || String(q?.reference || '').trim();
}

// ---------------------------------------------------------------- Notenseiten: Ausschnitt und Markierungen

const frac = (v) => Math.min(1, Math.max(0, Number(v) || 0));
/** Rechteck in Anteilen (0–1) der Seite; null, wenn es zu klein ist. */
export function normalizeRect(r) {
  if (!r || typeof r !== 'object') return null;
  const x = frac(r.x), y = frac(r.y);
  const w = Math.min(frac(r.w), 1 - x), h = Math.min(frac(r.h), 1 - y);
  return w > 0.005 && h > 0.005 ? { x: round4(x), y: round4(y), w: round4(w), h: round4(h) } : null;
}
const round4 = (v) => Math.round(v * 10000) / 10000;

/** Notenseite aus alten (nur Dateipfad) oder neuen Daten. */
export function normalizeSheetPage(p) {
  if (!p) return null;
  if (typeof p === 'string') return { file: p, w: null, h: null, crop: null, marks: [] };
  if (!p.file) return null;
  const crop = normalizeRect(p.crop);
  const pdfPage = Number.isInteger(Number(p.pdfPage)) && Number(p.pdfPage) >= 1 ? Number(p.pdfPage) : null;
  return {
    file: String(p.file),
    w: Number(p.w) > 0 ? Number(p.w) : null,
    h: Number(p.h) > 0 ? Number(p.h) : null,
    ...(pdfPage ? { pdfPage } : {}),
    crop: crop && (crop.w < 0.999 || crop.h < 0.999) ? crop : null,
    marks: Array.isArray(p.marks) ? p.marks.map(normalizeRect).filter(Boolean) : [],
  };
}

/**
 * Parst einen Seitenbereich wie „1-3“, „2, 5-6“, „42“, „alle“ / „“ in sortierte, eindeutige
 * 1-basierte Seitenzahlen innerhalb 1..totalPages. Ungültige Angaben werden sauber abgewiesen/bereinigt.
 */
export function parsePageRange(input, totalPages) {
  const max = Math.floor(Number(totalPages) || 0);
  if (max < 1) return [];
  const raw = String(input ?? '').trim().toLowerCase();
  if (!raw || raw === 'alle' || raw === 'all' || raw === '*') {
    return Array.from({ length: max }, (_, i) => i + 1);
  }
  const normalized = raw.replace(/\s*[-–—]\s*/g, '-');
  const pages = new Set();
  for (const tok of normalized.split(/[,;\s]+/).filter(Boolean)) {
    if (/^\d+$/.test(tok)) {
      const n = Number(tok);
      if (n >= 1 && n <= max) pages.add(n);
      continue;
    }
    const m = /^(\d+)-(\d+)$/.exec(tok);
    if (m) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      if (a > b || b < 1 || a > max) continue;
      const from = Math.max(1, a);
      const to = Math.min(max, b);
      for (let p = from; p <= to; p++) pages.add(p);
    }
  }
  return [...pages].sort((a, b) => a - b);
}

/** Dateipfad einer Notenseite (auch für alte Daten, in denen sie nur ein Text ist). */
export function sheetFile(p) {
  return typeof p === 'string' ? p : p?.file || null;
}

/** Seitenverhältnis (Breite/Höhe) des gezeigten Ausschnitts – null, wenn die Bildgröße unbekannt ist. */
export function pageRatio(p) {
  if (!p || typeof p !== 'object' || !p.w || !p.h) return null;
  const c = p.crop || { w: 1, h: 1 };
  return (c.w * p.w) / (c.h * p.h);
}

/**
 * Notenseiten in Ansichten aufteilen: hochformatige Seiten zu zweit nebeneinander,
 * breite Ausschnitte (quer) einzeln – so werden sie am Beamer möglichst groß.
 * Liefert Listen von Seitennummern, z. B. [[0, 1], [2]].
 */
export function sheetGroups(pages, perView = 2) {
  const groups = [];
  let cur = [];
  for (let i = 0; i < (pages?.length || 0); i++) {
    const wide = (pageRatio(pages[i]) ?? 0.7) > 1.05;
    if (wide || cur.length >= perView || (cur.length && (pageRatio(pages[cur[0]]) ?? 0.7) > 1.05)) {
      if (cur.length) groups.push(cur);
      cur = [];
    }
    cur.push(i);
  }
  if (cur.length) groups.push(cur);
  return groups;
}

/**
 * Stücke der Antwort, die im Bibeltext markiert werden: Zitate in „…“, sonst die Teile
 * zwischen Komma/Semikolon/„und“ sowie sinnvolle Alternativbegriffe aus Klammern (...);
 * zu kurze Füllwörter (< 4 Buchstaben) fallen weg.
 */
export function answerPhrases(answer) {
  const text = String(answer || '');
  const dedupe = (list) => {
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const key = item.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    }
    return out;
  };
  const quotes = [...text.matchAll(/[„"»]([^“"«]+)[“"«]/g)].map((m) => m[1].replace(/…/g, ' ').trim()).filter(Boolean);
  if (quotes.length) return dedupe(quotes);

  const cleanPart = (s) =>
    s.replace(/…/g, ' ')
      .replace(/[.!?]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();
  const stripFillers = (s) => s.replace(/(?<=^|[\s,;])(?:auch|genannt|bzw\.?)(?=$|[\s,;])/gi, ' ');
  const hasWord = (s) => s.split(/\s+/).some((w) => w.replace(/[^\p{L}\p{N}]/gu, '').length >= 4);

  const main = text
    .replace(/\([^)]*\)/g, ' ')
    .split(/[;,–:]|\s(?:und|oder|bzw\.)\s/)
    .map(cleanPart)
    .filter(hasWord);

  const fromParens = [];
  for (const m of text.matchAll(/\(([^)]+)\)/g)) {
    const inner = m[1].trim();
    if (!inner || hasPassage(inner) || /^[\d\s×x.,:–-]+$/i.test(inner)) continue;

    if (inner.includes(':')) {
      let seenColon = false;
      for (const seg of inner.split(/[;,]/)) {
        const idx = seg.indexOf(':');
        if (idx >= 0) seenColon = true;
        if (!seenColon) continue;
        const part = idx >= 0 ? seg.slice(idx + 1) : seg;
        for (const piece of part.split(/\s(?:und|oder|bzw\.)\s/)) {
          const cleaned = cleanPart(stripFillers(piece));
          if (hasWord(cleaned)) fromParens.push(cleaned);
        }
      }
      continue;
    }

    for (const seg of inner.split(/[;,–]|\s(?:und|oder|bzw\.)\s/)) {
      const cleaned = cleanPart(stripFillers(seg));
      if (hasWord(cleaned)) fromParens.push(cleaned);
    }
  }

  return dedupe([...main, ...fromParens]);
}

/**
 * Was im Bibeltext gelb markiert wird: eigene Angabe; sonst bei „Wörter erscheinen“ die Hinweise,
 * bei Entweder-Oder die richtige Möglichkeit und sonst die Antwort. „-“ = nichts.
 * Mit includeBonus = true (Standard) wird die Antwort einer Zusatzfrage mit markiert.
 */
export function markPhrases(q, { includeBonus = true } = {}) {
  const own = (q?.marks || []).map((s) => String(s).trim()).filter(Boolean);
  if (own.length === 1 && own[0] === '-') return [];
  const base = own.length
    ? own
    : q?.type === 'choice'
      ? (q.choice?.options?.[q.choice.correct] ? [String(q.choice.options[q.choice.correct])] : [])
      : q?.type === 'reveal'
        ? (q.hints || []).map(String).filter((s) => s.trim())
        : answerPhrases(q?.answer);
  if (!includeBonus || !q?.bonus?.answer) return base;
  const seen = new Set(base.map((s) => s.toLowerCase()));
  const out = [...base];
  for (const p of answerPhrases(q.bonus.answer)) {
    const key = p.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

/** Ist die Noten-Datei ein PDF? */
export function isPdf(rel) {
  return /\.pdf$/i.test(String(rel || ''));
}

/** Text, der am Brett im Feld steht. */
export function boardLabel(q) {
  return q.label?.trim() || String(q.points ?? 0);
}

const normCheck = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Antwort-Schlüssel für die Prüfung „zwei gleiche Blitz-Antworten hintereinander“ (auch für das Mischen des Stapels). */
export const normAnswerCheck = (s) =>
  normCheck(s).replace(/^(der|die|das|ein|eine|einen|den|dem|des)\s+/, '');

/** Plausibilitäts- und Qualitätsprüfung; liefert eine Liste von Hinweisen für den Editor. */
export function validateQuiz(quiz) {
  const problems = [];
  if (!quiz.categories.length) problems.push('Das Quiz hat noch keine Kategorie.');

  const seenPrompts = new Map();
  const seenHints = new Map();
  const seenAnswers = new Map();

  function checkBlitzItems(items, where) {
    let prevAns = '';
    items.forEach((it, bi) => {
      const bq = normCheck(it?.q);
      if (bq) {
        if (seenPrompts.has(bq)) {
          problems.push(`${where}: Doppelte Blitzfrage „${String(it.q).trim()}“ (schon in ${seenPrompts.get(bq)}).`);
        } else {
          seenPrompts.set(bq, `${where}, Frage ${bi + 1}`);
        }
      }
      const ba = normAnswerCheck(it?.a);
      if (ba && ba === prevAns) {
        problems.push(`${where}: Zwei aufeinanderfolgende Blitzfragen haben dieselbe Antwort „${String(it.a).trim()}“ (Frage ${bi} & ${bi + 1}).`);
      }
      prevAns = ba;
    });
  }
  checkBlitzItems(quiz.blitzStack?.items || [], 'Blitz-Stapel');

  quiz.categories.forEach((cat) => {
    if (!cat.questions.length) problems.push(`„${cat.name}“ hat noch keine Fragen.`);
    if (cat.questions.length && cat.questions.every((q) => q.type === 'estimate') && cat.answerMode !== 'all') {
      problems.push(`„${cat.name}“: Schätz-Kategorie sollte auf „Alle Teams“ stehen.`);
    }

    const entries = [
      ...cat.questions.map((q, i) => ({ q, where: `„${cat.name}“, Feld ${i + 1}` })),
      ...(cat.kidsQuestions || []).map((q, i) => ({ q, where: `„${cat.name}“, Kinderfrage ${i + 1}` })),
    ];

    for (const { q, where } of entries) {
      if (!answerText(q) && q.type !== 'blitz') problems.push(`${where}: Antwort fehlt.`);
      if (q.type === 'choice') {
        const opts = Array.isArray(q.choice?.options) ? q.choice.options : [];
        const nonEmpty = opts.filter((t) => String(t || '').trim());
        if (nonEmpty.length < 2) problems.push(`${where}: Entweder-Oder braucht zwei Möglichkeiten.`);
        const normOpts = nonEmpty.map(normCheck).filter(Boolean);
        if (new Set(normOpts).size < normOpts.length) {
          problems.push(`${where}: Entweder-Oder hat doppelte Möglichkeiten.`);
        }
        const ci = q.choice?.correct;
        if (!Number.isInteger(ci) || ci < 0 || ci >= opts.length || (nonEmpty.length >= 2 && !String(opts[ci] || '').trim())) {
          problems.push(`${where}: Entweder-Oder hat eine ungültige richtige Möglichkeit.`);
        }
      }
      if (q.type === 'audio' && !q.audio?.file) problems.push(`${where}: Audiodatei fehlt.`);
      if (q.type === 'estimate' && estimateValue(q) == null) {
        problems.push(`${where}: Schätzfrage hat keine erkennbare Lösungszahl.`);
      }
      if (q.type === 'blitz') {
        const items = q.blitz?.items || [];
        if (!items.length && !quiz.blitzStack?.items?.length) problems.push(`${where}: Blitzrunde hat noch keine Fragen.`);
        checkBlitzItems(items, where);
      }
      if ((q.type === 'emoji' || q.type === 'reveal') && !q.hints.length && !q.image) {
        problems.push(`${where}: keine Hinweise/kein Bild.`);
      }

      if (q.type !== 'blitz') {
        if (q.type === 'standard' || q.type === 'estimate' || q.type === 'choice') {
          const p = normCheck(q.prompt);
          if (p) {
            if (seenPrompts.has(p)) problems.push(`${where}: Doppelte Frage (schon in ${seenPrompts.get(p)}).`);
            else seenPrompts.set(p, where);
          }
        } else if ((q.type === 'emoji' || q.type === 'reveal') && q.hints?.length) {
          const hk = `${q.type}:${q.hints.map(normCheck).filter(Boolean).join('|')}`;
          if (hk.length > q.type.length + 1) {
            if (seenHints.has(hk)) problems.push(`${where}: Doppelte Hinweise (schon in ${seenHints.get(hk)}).`);
            else seenHints.set(hk, where);
          }
        }
        const a = normAnswerCheck(answerText(q));
        if (a) {
          if (seenAnswers.has(a)) problems.push(`${where}: Doppelte Antwort „${answerText(q)}“ (schon in ${seenAnswers.get(a)}).`);
          else seenAnswers.set(a, where);
        }

        // Bibelstellen-Prüfung
        const ownPassage = String(q.passage || '').trim();
        if (ownPassage && ownPassage !== '-' && !hasPassage(ownPassage)) {
          problems.push(`${where}: Bibelstelle „${ownPassage}“ konnte nicht erkannt werden.`);
        }
        if (/;\s*$/.test(String(q.reference || ''))) {
          problems.push(`${where}: Bibelstelle endet mit einem überflüssigen Semikolon (;).`);
        }

        // Noten-Markierungen
        const hasTextHints = (q.type === 'reveal' && (q.hints || []).some((h) => String(h).trim())) || q.type === 'choice';
        if (hasTextHints && (q.sheetPages?.length || 0) > 0) {
          const totalMarks = q.sheetPages.reduce((n, p) => n + (p?.marks?.length || 0), 0);
          if (totalMarks === 0) {
            problems.push(`${where}: Notenseiten sind vorhanden, aber noch keine Markierungen gesetzt.`);
          }
        }
      }
    }
  });
  return problems;
}
