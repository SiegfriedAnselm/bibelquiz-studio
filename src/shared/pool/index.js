// Fragenpool und „Quiz nach Thema“: erzeugt aus fertigen Fragen ein spielbereites Quiz zu einem oder mehreren Themen.
//
// Der Pool besteht aus
//  - seed.js        Fragen aus den Vorlagen (erzeugt von scripts/make-pool.mjs, nicht von Hand ändern)
//  - extra.js       zusätzliche, von Hand gepflegte Fragen
//  - kategorien.js  Fragen für die Themen-Kategorien (Wer sagte das?, Tiere der Bibel …) – je Kategorie ein Abschnitt
// Jeder Eintrag: { id, kind, level (1–5), tags: [Themen], kids?, q: Frage ohne id/points }
//
// Läuft im Desktop-Programm, im Browser und in Node (Tests) – keine Node- oder DOM-Funktionen.
import { createQuiz, createCategory, newId, normalizeQuiz, answerText, CHOICE_POINTS, DEFAULT_COLORS } from '../model.js';
import seed from './seed.js';
import extra from './extra.js';
import kategorien from './kategorien.js';

export const POOL = [...seed, ...extra, ...kategorien];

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

/**
 * Arten von Kategorien (Name am Brett, Farbe, Erklärung).
 * onlyChosen: kommt nie automatisch ins Quiz (Ohrwurm braucht eigene Tondateien).
 */
export const KINDS = {
  wissen: { names: ['Bibelwissen', 'Gewusst?', 'Noch mehr Wissen'], color: '#0070C0', icon: '❓' },
  werbinich: { names: ['Wer bin ich?'], color: '#B8860B', icon: '🕵️',
    description: 'Eine Person aus der Bibel erzählt von sich – mit jedem Hinweis wird es leichter.' },
  emoji: { names: ['Emojis'], color: '#1F1F1F', icon: '😊' },
  choice: { names: ['Entweder-Oder'], color: '#E8731A', icon: '⚖️' },
  lied: { names: ['Welches Lied?'], color: '#00A651', icon: '🎶',
    description: 'Wörter aus einem Lied erscheinen nach und nach – welches Lied ist gemeint?' },
  schaetzen: { names: ['Schätzen'], color: '#E02020', answerMode: 'all', icon: '🔢',
    description: 'Keiner weiß es genau – alle Teams schätzen, und wer am nächsten dran liegt, holt die Punkte.' },
  // Themen-Kategorien (Entwurf „Neue Quiz-Kategorien“, 14.12.2026)
  zitate: { names: ['Wer sagte das?'], color: '#7030A0', icon: '💬',
    description: 'Ein berühmter Satz aus der Bibel – wer hat ihn gesagt?' },
  verse: { names: ['Vers ergänzen'], color: '#0F8B8D', icon: '📖',
    description: 'Der Anfang steht da – wer kann den Vers zu Ende sprechen?' },
  namen: { names: ['Neue Namen'], color: '#5B4BB7', icon: '🏷️',
    description: 'Gott oder Menschen gaben ihnen einen neuen Namen – wie hießen sie danach (oder vorher)?' },
  orte: { names: ['Orte der Bibel'], color: '#2E7D32', icon: '🗺️',
    description: 'Hinweis für Hinweis wird es leichter – welcher Ort ist gesucht?' },
  frauenraten: { names: ['Frauen der Bibel'], color: '#C2185B', icon: '👩',
    description: 'Wer bin ich? Eine Frau aus der Bibel stellt sich mit Hinweisen vor.' },
  paare: { names: ['Wer gehört zusammen?'], color: '#D81B60', icon: '💞',
    description: 'Ein Name ist gegeben – wer ist der Partner oder die Partnerin?' },
  gleichnisse: { names: ['Gleichnisse in Emojis'], color: '#37474F', icon: '🌾',
    description: 'Ein Gleichnis Jesu in Emojis – welches ist es?' },
  wunderjesu: { names: ['Wunder Jesu'], color: '#1565C0', icon: '✨',
    description: 'Was geschah genau, als Jesus Wunder tat?' },
  traeume: { names: ['Träume und Visionen'], color: '#4527A0', icon: '💭',
    description: 'Wer träumte was – und was bedeutete es?' },
  ersten: { names: ['Die Ersten'], color: '#EF6C00', icon: '🥇',
    description: 'Wer oder was war zuerst?' },
  tiere: { names: ['Tiere der Bibel'], color: '#6D4C41', icon: '🐑',
    description: 'Welches Tier spielte in dieser Geschichte mit?' },
  essen: { names: ['Essen und Trinken'], color: '#AD1457', icon: '🍞',
    description: 'Vier Antworten, nur eine stimmt – rund ums Essen und Trinken in der Bibel.' },
  zahlen: { names: ['Zahlen der Bibel'], color: '#C62828', answerMode: 'all', icon: '🧮',
    description: 'Keiner weiß es genau – wer am nächsten dran liegt, gewinnt.' },
  buecher: { names: ['Blitzrunde'], color: '#6B6B6B', icon: '⚡',
    description: 'Ein Team, ein Countdown, fünf schnelle Fragen zu den Büchern der Bibel – jede richtige Antwort zählt.' },
  ohrwurm: { names: ['Ohrwurm: Lied und Vers'], color: '#00897B', icon: '🎵', onlyChosen: true,
    description: 'Ihr hört einen kurzen Ausschnitt – welches Lied ist das? Bonus: Auf welchem Bibelvers beruht es?' },
};
const FULL = 5; // Felder pro Kategorie: 100–500
const MIN = 3; // kleinere Kategorien lohnen sich nicht

/** Kategorie-Arten, die mit Fragen zum Thema gefüllt werden können (Reihenfolge wird je Quiz gemischt). */
const THEME_ORDER = ['wissen', 'lied', 'werbinich', 'emoji', 'choice', 'schaetzen', 'zitate', 'orte', 'frauenraten', 'gleichnisse',
  'wunderjesu', 'traeume', 'tiere', 'paare', 'namen', 'ersten', 'verse', 'essen', 'zahlen'];

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, '');
const words = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss')
  .split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Stichwörter, die ein ganzes Thema meinen (sonst wird im Fragentext gesucht). */
const SYNONYMS = {
  weihnachten: ['weihnachten', 'weihnacht', 'advent', 'christfest', 'geburtjesu'],
  ostern: ['ostern', 'passion', 'karfreitag', 'auferstehung', 'kreuzigung'],
  schoepfung: ['schoepfung', 'schopfung', 'urgeschichte', 'sintflut'],
  vaeter: ['erzvaeter', 'erzvater', 'patriarchen', 'abrahambisjosef'],
  mose: ['mose', 'exodus', 'auszug', 'wuestenzeit', 'wustenzeit'],
  richter: ['richter', 'richterzeit'],
  koenige: ['koenige', 'konige', 'koenigisraels', 'konigeisraels'],
  propheten: ['propheten', 'prophet'],
  jesus: ['jesus', 'gleichnisse', 'gleichnis', 'evangelien'],
  wunder: ['wunder'],
  paulus: ['paulus', 'apostelgeschichte', 'urgemeinde', 'erstegemeinde', 'pfingsten'],
  frauen: ['frauen', 'frauenderbibel', 'frau'],
  bibelkunde: ['bibelkunde', 'zahlen', 'bibelbuecher', 'bibelbucher'],
  lieder: ['lieder', 'lied', 'musik'],
  alle: ['alle', 'querbeet', 'gemischt', 'allesmögliche'],
};

// Wörter je Frage nur einmal berechnen – der Dialog sucht bei jedem Tastendruck im ganzen Pool.
const haystacks = new WeakMap();

/** Durchsuchbarer Text eines Pool-Eintrags (als Wortliste). */
function haystack(e) {
  const q = e.q;
  let hay = haystacks.get(q);
  if (!hay) {
    const blitz = (q.blitz?.items || []).flatMap((i) => [i.q, i.a]);
    hay = words([q.prompt, q.answer, q.reference, q.notes, q.bonus?.question, q.bonus?.answer, ...(q.hints || []),
      ...(q.extraHints || []), ...(q.choice?.options || []), ...blitz].join(' '));
    haystacks.set(q, hay);
  }
  return hay;
}

/**
 * Thema aus freiem Text: „Weihnachten“, „Mose, Wunder“, „David“, „Hirten“ …
 * Ein bekanntes Thema (TOPICS) nimmt alle Fragen mit diesem Thema, sonst wird im Fragentext gesucht.
 * Liefert { label, match(entry) }.
 */
export function parseTheme(text) {
  const parts = String(text ?? '').split(/[,;+/]|\s+und\s+|\s+&\s+/i).map((t) => t.trim()).filter(Boolean);
  const tests = parts.map((part) => {
    const key = norm(part);
    const topic = TOPICS.find((t) => norm(t.id) === key || norm(t.label) === key || (SYNONYMS[t.id] || []).includes(key));
    if (topic) {
      return topic.id === 'alle' ? () => true : (e) => e.tags.includes(topic.id);
    }
    const terms = words(part).filter((w) => w.length >= 3);
    if (!terms.length) return () => false;
    // jedes Wort muss vorkommen, als Wortanfang (z. B. „Hirte“ findet auch „Hirten“)
    return (e) => {
      const hay = haystack(e);
      return terms.every((t) => hay.some((w) => w.startsWith(t)));
    };
  });
  const label = parts.map((p) => {
    const key = norm(p);
    const topic = TOPICS.find((t) => norm(t.id) === key || (SYNONYMS[t.id] || []).includes(key));
    return topic ? topic.label : p.charAt(0).toUpperCase() + p.slice(1);
  }).join(' · ');
  return { label, match: (e) => tests.some((t) => t(e)) };
}

/** Anzahl der (Erwachsenen-)Fragen zu einem Thema – zeigt der Dialog beim Tippen an. */
export function themeCount(text, pool = POOL) {
  if (!String(text ?? '').trim()) return 0;
  const { match } = parseTheme(text);
  return pool.filter((e) => !e.kids && match(e)).length;
}

/** Anzahl der (Erwachsenen-)Fragen je Thema – für die Vorschläge im Dialog. */
export function topicCounts(pool = POOL) {
  return TOPICS.map((t) => ({ ...t, count: themeCount(t.id, pool) }));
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

const normAnswer = (s) => norm(s).replace(/^(der|die|das|ein|eine|einen|den|dem|des)(?=.)/, '');

/** Merkt sich Antworten, Fragen und Hinweise, damit im Quiz nichts doppelt vorkommt (wie validateQuiz prüft). */
function makeUsed() {
  const seen = new Set();
  const keys = (e) => {
    const q = e.q;
    if (q.type === 'blitz') return (q.blitz?.items || []).map((i) => `p:${norm(i.q)}`);
    const k = [`a:${normAnswer(answerText(q))}`];
    if (q.prompt && (q.type === 'standard' || q.type === 'estimate' || q.type === 'choice')) k.push(`p:${norm(q.prompt)}`);
    if (q.hints?.length) k.push(`h:${q.type}:${q.hints.map((h) => String(h).toLowerCase().replace(/\s+/g, ' ').trim()).join('|')}`);
    return k;
  };
  return {
    free: (e) => keys(e).every((k) => !seen.has(k)),
    take: (e) => keys(e).forEach((k) => seen.add(k)),
    /** Wie viele Fragen aus `list` passen noch zusammen ins Quiz (gleiche Antworten zählen nur einmal)? */
    count: (list) => {
      const trial = new Set(seen);
      let n = 0;
      for (const e of list) {
        const k = keys(e);
        if (k.some((x) => trial.has(x))) continue;
        k.forEach((x) => trial.add(x));
        n++;
      }
      return n;
    },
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

const available = (list, used) => used.count(list);

/** Frage aus einem Pool-Eintrag bauen; Entweder-Oder-Möglichkeiten werden gemischt. */
function toQuestion(e, points, rnd) {
  const q = { ...structuredClone(e.q), id: newId('q'), points, poolId: e.id };
  if (q.type === 'choice' && q.choice?.options?.length) {
    const right = q.choice.options[q.choice.correct ?? 0];
    q.choice.options = shuffle(q.choice.options, rnd);
    q.choice.correct = q.choice.options.indexOf(right);
    q.points = CHOICE_POINTS;
  }
  if (q.type === 'blitz') {
    q.points = 0;
    q.label = `⚡ ${points / 100}`;
  }
  return q;
}

/**
 * Erzeugt ein Quiz wie das „Weihnachtsfeier 2026“-Quiz: einige Kategorien zum Thema, der Rest Querbeet durch die Bibel.
 *  theme   Thema als freier Text, z. B. „Weihnachten“, „Mose, Wunder“ oder „David“
 *  themed  so viele Kategorien werden mit Fragen zum Thema gefüllt (Standard 2)
 *  total   so viele Kategorien hat das Quiz insgesamt (Standard 8)
 *  kids    Kinderfragen mitnehmen (bis zu 2 je Kategorie)
 *  seed    Startwert für den Zufall (gleiches seed → gleiches Quiz)
 * Liefert { quiz, stats: { categories, themed, questions, kids, themeQuestions } }.
 * Gibt es zum Thema zu wenig Fragen, werden weniger Themen-Kategorien gefüllt (stats.themed) und mehr Querbeet.
 */
export function generateQuiz({ theme = '', themed = 2, total = 8, kids = true, seed = Date.now(), title = '', pool = POOL } = {}) {
  total = Math.max(1, Math.min(12, Math.round(Number(total) || 8)));
  themed = Math.max(0, Math.min(total, Math.round(Number(themed) || 0)));
  const hasTheme = String(theme).trim() !== '';
  if (themed > 0 && !hasTheme) throw new Error('Bitte ein Thema eingeben.');
  const { label, match } = hasTheme ? parseTheme(theme) : { label: '', match: () => false };

  const rnd = random(seed);
  const used = makeUsed();
  const auto = shuffle(pool.filter((e) => !KINDS[e.kind]?.onlyChosen), rnd);
  const grown = auto.filter((e) => !e.kids);
  const children = auto.filter((e) => e.kids);
  const ofKind = (list, kind) => list.filter((e) => e.kind === kind);
  const themeGrown = grown.filter(match);
  const themeChildren = children.filter(match);

  const quiz = createQuiz(String(title || '').trim() || (label ? `Bibelquiz: ${label}` : 'Bibelquiz Querbeet'));
  const nameCount = {};
  const usedColors = new Set();

  function addCategory(kind, picks, { onTheme = false } = {}) {
    const def = KINDS[kind] || { names: ['Querbeet'], color: '#0F8B8D' };
    const named = onTheme && (kind === 'wissen' || kind === 'querbeet'); // heißt wie das Thema
    const i = named ? 0 : (nameCount[kind] = (nameCount[kind] || 0) + 1);
    let name = def.names[i - 1] || `${def.names[0]} ${i}`;
    if (named) {
      name = label;
      for (let k = 2; quiz.categories.some((c) => c.name === name); k++) name = `${label} ${k}`;
    }
    const color = !usedColors.has(def.color) ? def.color : DEFAULT_COLORS.find((c) => !usedColors.has(c)) || def.color;
    usedColors.add(color);
    const cat = createCategory(name, color);
    cat.description = onTheme && (kind === 'wissen' || kind === 'querbeet')
      ? `Alles rund um das Thema „${label}“.`
      : kind === 'wissen' ? 'Quer durch die ganze Bibel – Personen und Geschichten, die nicht jeder sofort weiß.'
        : [def.description, onTheme && `Diesmal alles zum Thema „${label}“.`].filter(Boolean).join(' ');
    if (def.answerMode) cat.answerMode = def.answerMode;
    cat.questions = picks.map((e, n) => toQuestion(e, (n + 1) * 100, rnd));
    quiz.categories.push(cat);
    return { cat, kind, onTheme };
  }
  const made = [];

  // 1) Kategorien zum Thema: je Art eine, erst die klassischen, dann die Themen-Kategorien
  // Reihenfolge der Kategorie-Arten bei jedem Quiz zufällig – so wird jedes Quiz anders
  for (const kind of shuffle(THEME_ORDER, rnd)) {
    if (made.length >= themed) break;
    if (available(ofKind(themeGrown, kind), used) >= (kind === 'wissen' ? FULL - 1 : MIN)) {
      made.push(addCategory(kind, pickLadder(ofKind(themeGrown, kind), used), { onTheme: true }));
    }
  }
  // noch nicht genug: zweite Wissens-Kategorie bzw. gemischte Themen-Kategorie aus den restlichen Fragen
  while (made.length < themed && available(themeGrown.filter((e) => e.q.type !== 'choice' && e.q.type !== 'blitz'), used) >= MIN) {
    made.push(addCategory('querbeet', pickLadder(themeGrown.filter((e) => e.q.type !== 'choice' && e.q.type !== 'blitz'), used), { onTheme: true }));
  }
  const themedMade = made.length;

  // 2) Rest Querbeet durch die ganze Bibel: jede Art höchstens einmal, solange es geht
  const restOrder = shuffle(Object.keys(KINDS).filter((k) => !KINDS[k].onlyChosen), rnd);
  for (let round = 0; round < 3 && quiz.categories.length < total; round++) {
    for (const kind of restOrder) {
      if (quiz.categories.length >= total) break;
      // die Themen-Wissenskategorie zählt nicht – wie im Weihnachtsquiz gibt es zusätzlich „Bibelwissen“ quer durch die Bibel
      const taken = made.filter((m) => m.kind === kind && !(kind === 'wissen' && m.onTheme)).length;
      if (taken > round || (round === 0 && kind !== 'wissen' && taken)) continue;
      const list = ofKind(grown, kind);
      if (available(list, used) < (round === 0 ? FULL - 1 : MIN)) continue;
      made.push(addCategory(kind, pickLadder(list, used)));
    }
  }
  if (!quiz.categories.length) throw new Error('Es gibt noch zu wenige Fragen für dieses Quiz.');

  // 3) Kinderfragen: zur Art passend, bei Themen-Kategorien bevorzugt zum Thema
  if (kids) {
    for (const m of made) {
      if (m.kind === 'buecher') continue;
      const same = (list) => (m.kind === 'querbeet' ? list : ofKind(list, m.kind));
      let picks = m.onTheme ? pickLadder(same(themeChildren), used, 2) : [];
      if (picks.length < 2) picks = [...picks, ...pickLadder(same(children), used, 2 - picks.length)];
      m.cat.kidsQuestions = picks.map((e, n) => toQuestion(e, (n + 1) * 100, rnd));
    }
  }

  const result = normalizeQuiz(quiz);
  const count = (key) => result.categories.reduce((n, c) => n + c[key].length, 0);
  return {
    quiz: result,
    stats: {
      categories: result.categories.length,
      themed: themedMade,
      questions: count('questions'),
      kids: count('kidsQuestions'),
      themeQuestions: themeGrown.length,
    },
  };
}
