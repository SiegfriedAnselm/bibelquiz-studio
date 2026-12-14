// Fragenpool und „Quiz nach Thema“: erzeugt aus fertigen Fragen ein spielbereites Quiz zu einem oder mehreren Themen.
//
// Der Pool besteht aus
//  - seed.js   Fragen aus den Vorlagen (erzeugt von scripts/make-pool.mjs, nicht von Hand ändern)
//  - extra.js  zusätzliche, von Hand gepflegte Fragen
// Jeder Eintrag: { id, kind, level (1–5), tags: [Themen], kids?, q: Frage ohne id/points }
//
// Läuft im Desktop-Programm, im Browser und in Node (Tests) – keine Node- oder DOM-Funktionen.
import { createQuiz, createCategory, newId, normalizeQuiz, answerText, CHOICE_POINTS, DEFAULT_COLORS } from '../model.js';
import seed from './seed.js';
import extra from './extra.js';

export const POOL = [...seed, ...extra];

/** Themen zur Auswahl. „alle“ nimmt den ganzen Pool. */
export const TOPICS = [
  { id: 'weihnachten', label: 'Weihnachten', icon: '🎄' },
  { id: 'ostern', label: 'Passion & Ostern', icon: '✝️' },
  { id: 'schoepfung', label: 'Schöpfung & Noah', icon: '🌍' },
  { id: 'vaeter', label: 'Abraham bis Josef', icon: '⛺' },
  { id: 'mose', label: 'Mose & Wüstenzeit', icon: '🔥' },
  { id: 'richter', label: 'Josua, Richter & Rut', icon: '🎺' },
  { id: 'koenige', label: 'Könige Israels', icon: '👑' },
  { id: 'propheten', label: 'Propheten', icon: '📜' },
  { id: 'jesus', label: 'Jesus & Gleichnisse', icon: '🕊️' },
  { id: 'wunder', label: 'Wunder', icon: '✨' },
  { id: 'paulus', label: 'Paulus & erste Gemeinde', icon: '✉️' },
  { id: 'frauen', label: 'Frauen der Bibel', icon: '👩' },
  { id: 'bibelkunde', label: 'Bibelkunde & Zahlen', icon: '📖' },
  { id: 'lieder', label: 'Lieder', icon: '🎵' },
  { id: 'alle', label: 'Querbeet (alle Themen)', icon: '🎲' },
];

/** Arten von Kategorien – in dieser Reihenfolge erscheinen sie am Brett. */
export const KINDS = {
  wissen: { names: ['Bibelwissen', 'Gewusst?', 'Noch mehr Wissen'], color: '#0070C0' },
  werbinich: { names: ['Wer bin ich?'], color: '#B8860B',
    description: 'Eine Person aus der Bibel erzählt von sich – mit jedem Hinweis wird es leichter.' },
  emoji: { names: ['Emojis'], color: '#1F1F1F' },
  choice: { names: ['Entweder-Oder'], color: '#E8731A' },
  lied: { names: ['Welches Lied?'], color: '#00A651',
    description: 'Wörter aus einem Lied erscheinen nach und nach – welches Lied ist gemeint?' },
  schaetzen: { names: ['Schätzen'], color: '#E02020', answerMode: 'all',
    description: 'Keiner weiß es genau – alle Teams schätzen, und wer am nächsten dran liegt, holt die Punkte.' },
};
const KIND_ORDER = Object.keys(KINDS);

const FULL = 5; // Felder pro Kategorie: 100–500
const MIN = 3; // kleinere Kategorien lohnen sich nicht

/** Passt ein Pool-Eintrag zu den gewählten Themen? */
function matches(entry, topics) {
  return topics.includes('alle') || entry.tags.some((t) => topics.includes(t));
}

/** Anzahl der (Erwachsenen-)Fragen je Thema – für die Auswahl im Dialog. */
export function topicCounts(pool = POOL) {
  return TOPICS.map((t) => ({ ...t, count: pool.filter((e) => !e.kids && matches(e, [t.id])).length }));
}

/** Kleiner Zufallsgenerator mit Startwert – damit Tests immer dasselbe Quiz bekommen. */
function random(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rnd) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, '').replace(/^(der|die|das|ein|eine|einen|den|dem|des)(?=.)/, '');

/** Merkt sich Antworten, Fragen und Hinweise, damit im Quiz nichts doppelt vorkommt (wie validateQuiz prüft). */
function makeUsed() {
  const seen = new Set();
  const keys = (e) => {
    const q = e.q;
    const k = [`a:${norm(answerText({ ...q, choice: q.choice }))}`];
    if (q.prompt && (q.type === 'standard' || q.type === 'estimate' || q.type === 'choice')) k.push(`p:${norm(q.prompt)}`);
    if (q.hints?.length) k.push(`h:${q.type}:${q.hints.map((h) => String(h).toLowerCase().replace(/\s+/g, ' ').trim()).join('|')}`);
    return k;
  };
  return {
    free: (e) => keys(e).every((k) => !seen.has(k)),
    take: (e) => keys(e).forEach((k) => seen.add(k)),
  };
}

/** Bis zu `size` Fragen mit möglichst passender Schwierigkeit 1, 2, 3 … aus `list` nehmen. */
function pickLadder(list, used, size = FULL) {
  const picks = [];
  for (let level = 1; level <= size; level++) {
    let best = null;
    for (const e of list) {
      if (picks.includes(e) || !used.free(e)) continue;
      if (!best || Math.abs(e.level - level) < Math.abs(best.level - level)) best = e;
    }
    if (!best) break;
    picks.push(best);
    used.take(best);
  }
  return picks.sort((a, b) => a.level - b.level);
}

const available = (list, used) => list.filter((e) => used.free(e)).length;

/** Frage aus einem Pool-Eintrag bauen; Entweder-Oder-Möglichkeiten werden gemischt. */
function toQuestion(e, points, rnd) {
  const q = { ...structuredClone(e.q), id: newId('q'), points, poolId: e.id };
  if (q.type === 'choice' && q.choice?.options?.length) {
    const right = q.choice.options[q.choice.correct ?? 0];
    q.choice.options = shuffle(q.choice.options, rnd);
    q.choice.correct = q.choice.options.indexOf(right);
    q.points = CHOICE_POINTS;
  }
  return q;
}

/**
 * Erzeugt ein Quiz zu den gewählten Themen.
 *  topics         Themen-IDs (siehe TOPICS), mindestens eins
 *  maxCategories  höchstens so viele Kategorien (Standard 6)
 *  kids           Kinderfragen mitnehmen (bis zu 2 je Kategorie)
 *  seed           Startwert für den Zufall (gleiches seed → gleiches Quiz)
 * Liefert { quiz, stats: { categories, questions, kids } }. Wirft einen Fehler, wenn das Thema zu wenig Fragen hat.
 */
export function generateTopicQuiz({ topics = [], maxCategories = 6, kids = true, seed = Date.now(), title = '', pool = POOL } = {}) {
  topics = [...new Set(topics)].filter((t) => TOPICS.some((x) => x.id === t));
  if (!topics.length) throw new Error('Bitte mindestens ein Thema wählen.');
  const rnd = random(seed);
  const used = makeUsed();
  const found = shuffle(pool.filter((e) => matches(e, topics)), rnd);
  const grown = found.filter((e) => !e.kids);
  const children = found.filter((e) => e.kids);
  const byKind = Object.fromEntries(KIND_ORDER.map((k) => [k, grown.filter((e) => e.kind === k)]));

  const labels = topics.map((t) => TOPICS.find((x) => x.id === t).label);
  const topicText = labels.join(' · ');
  const quiz = createQuiz(String(title || '').trim() || `Bibelquiz: ${topicText}`);
  const nameCount = {};
  const usedColors = new Set();

  function addCategory(kind, picks) {
    const def = KINDS[kind] || { names: ['Querbeet'], color: '#0F8B8D' };
    const i = nameCount[kind] = (nameCount[kind] || 0) + 1;
    const name = def.names[i - 1] || `${def.names[0]} ${i}`;
    const color = !usedColors.has(def.color) ? def.color : DEFAULT_COLORS.find((c) => !usedColors.has(c)) || def.color;
    usedColors.add(color);
    const cat = createCategory(name, color);
    cat.description = kind === 'wissen' || kind === 'querbeet'
      ? `Fragen rund um das Thema „${topicText}“.`
      : def.description || '';
    if (def.answerMode) cat.answerMode = def.answerMode;
    cat.questions = picks.map((e, n) => toQuestion(e, (n + 1) * 100, rnd));
    cat.kind = kind;
    quiz.categories.push(cat);
  }

  const room = () => quiz.categories.length < maxCategories;
  // 1) Abwechslung zuerst: je Art eine Kategorie (ab 4 Fragen, Entweder-Oder ab 3)
  for (const kind of KIND_ORDER) {
    if (room() && available(byKind[kind], used) >= (kind === 'choice' ? MIN : MIN + 1)) addCategory(kind, pickLadder(byKind[kind], used));
  }
  // 2) weitere volle Kategorien (höchstens zwei je Art), bis das Brett voll ist
  let added = true;
  while (added && room()) {
    added = false;
    for (const kind of KIND_ORDER) {
      if (!room() || (nameCount[kind] || 0) >= 2 || available(byKind[kind], used) < FULL) continue;
      addCategory(kind, pickLadder(byKind[kind], used));
      added = true;
    }
  }
  // 3) Reste gemischt als „Querbeet“ (Entweder-Oder zählt immer gleich viel und passt nicht in die Leiter)
  const rest = grown.filter((e) => e.kind !== 'choice');
  while (room() && available(rest, used) >= MIN) addCategory('querbeet', pickLadder(rest, used));
  if (!quiz.categories.length) {
    throw new Error(`Zum Thema „${topicText}“ gibt es noch zu wenige Fragen.`);
  }

  // 4) Kinderfragen: passend zur Art der Kategorie, bei Querbeet beliebig
  if (kids) {
    for (const cat of quiz.categories) {
      const list = children.filter((e) => cat.kind === 'querbeet' || e.kind === cat.kind);
      cat.kidsQuestions = pickLadder(list, used, 2).map((e, n) => toQuestion(e, (n + 1) * 100, rnd));
    }
  }
  for (const cat of quiz.categories) delete cat.kind;

  const result = normalizeQuiz(quiz);
  const count = (key) => result.categories.reduce((n, c) => n + c[key].length, 0);
  return { quiz: result, stats: { categories: result.categories.length, questions: count('questions'), kids: count('kidsQuestions') } };
}
