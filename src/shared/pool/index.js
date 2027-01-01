// Fragenpool und „Quiz nach Thema“: erzeugt aus fertigen Fragen ein spielbereites Quiz zu einem oder mehreren Themen.
//
// Der Pool besteht aus
//  - seed.js        Fragen aus den Vorlagen (erzeugt von scripts/make-pool.mjs, nicht von Hand ändern)
//  - extra.js       zusätzliche, von Hand gepflegte Fragen
//  - kategorien.js  Fragen für die Themen-Kategorien (Wer sagte das?, Tiere der Bibel …) – je Kategorie ein Abschnitt
//  - claude.js      weitere Fragen aller Arten, von Claude geschrieben und gegen Luther 1912 geprüft
// Jeder Eintrag: { id, kind, level (1–5), tags: [Themen], kids?, q: Frage ohne id/points }
//
// Läuft im Desktop-Programm, im Browser und in Node (Tests) – keine Node- oder DOM-Funktionen.
import { createQuiz, createCategory, newId, normalizeQuiz, answerText, normAnswerCheck } from '../model.js';
import seed from './seed.js';
import extra from './extra.js';
import kategorien from './kategorien.js';
import claude from './claude.js';
import erweitert from './erweitert.js';
import umsortiert from './umsortiert.js';
import emojiNotes from './emoji-erklaerungen.js';

/** Umsortierungen (umsortiert.js) und Emoji-Erklärungen (emoji-erklaerungen.js) an die Pool-Einträge anbringen. */
function polish(e) {
  const change = umsortiert[e.id];
  const notes = emojiNotes[e.id];
  if (!change && !notes) return e;
  const out = { ...e, q: { ...e.q } };
  if (change) {
    for (const key of ['kind', 'kids', 'level']) if (key in change) out[key] = change[key];
    Object.assign(out.q, change.q || {});
    if (change.choice) {
      out.q.type = 'choice';
      out.q.choice = { options: change.choice, correct: 0 };
      delete out.q.estimate;
    }
  }
  if (notes) out.q.hintNotes = notes;
  return out;
}

export const POOL = [...seed, ...extra, ...kategorien, ...claude, ...erweitert].map(polish);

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
  { id: 'weisheit', label: 'Psalmen & Weisheit', icon: '🪶' },
  { id: 'pfingsten', label: 'Pfingsten & Heiliger Geist', icon: '🌬️' },
  { id: 'exil', label: 'Exil & Rückkehr', icon: '🏛️' },
  { id: 'endzeit', label: 'Endzeit & Offenbarung', icon: '🌅' },
  { id: 'juenger', label: 'Jünger & Apostel', icon: '🎣' },
  { id: 'erntedank', label: 'Erntedank & Natur', icon: '🌾' },
  { id: 'gebet', label: 'Gebet & Vertrauen', icon: '🙏' },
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
    description: 'Rund ums Essen und Trinken in der Bibel – mal mit vier Möglichkeiten, mal ganz ohne Hilfe.' },
  zahlen: { names: ['Zahlen der Bibel'], color: '#C62828', answerMode: 'all', icon: '🧮',
    description: 'Man kann es wissen, muss es aber nicht: mal ankreuzen, mal schätzen – wer am nächsten dran liegt, gewinnt.' },
  buecher: { names: ['Blitzrunde'], color: '#6B6B6B', icon: '⚡',
    description: 'Ein Team, ein Countdown, schnelle Fragen quer durch die Bibel – jede richtige Antwort zählt.' },
  ohrwurm: { names: ['Ohrwurm: Lied und Vers'], color: '#00897B', icon: '🎵', onlyChosen: true,
    description: 'Ihr hört einen kurzen Ausschnitt – welches Lied ist das? Bonus: Auf welchem Bibelvers beruht es?' },
  // Erweiterte Themen-Kategorien
  mythen: { names: ['Wahr oder Mythos?'], color: '#B71C1C', icon: '🔍',
    description: 'Alle Teams stimmen ab: Steht das wirklich so in der Bibel – oder ist es ein verbreiteter Irrtum?' },
  sprichwoerter: { names: ['Sprichwörter aus der Bibel'], color: '#00838F', icon: '🗣️',
    description: 'Bekannte Redewendungen stammen aus der Bibel – mal mit vier Möglichkeiten, mal offen gefragt.' },
  berufe: { names: ['Berufe der Bibel'], color: '#5D4037', icon: '🛠️',
    description: 'Welchen Beruf hatte diese biblische Person? Mal als Auswahl für alle Teams, mal direkt gefragt.' },
  gegenstaende: { names: ['Gegenstände & Waffen'], color: '#455A64', icon: '⚔️',
    description: 'Mal stellt sich ein Gegenstand Hinweis für Hinweis selbst vor, mal wird direkt nach ihm gefragt.' },
  familie: { names: ['Familie & Verwandtschaft'], color: '#8E24AA', icon: '👨‍👩‍👧‍👦',
    description: 'Wer war mit wem verwandt? Von Geschwistern bis zu Großeltern – mal zum Ankreuzen, mal offen.' },
  listen: { names: ['Lügen, Listen & Verkleidungen'], color: '#6A1B9A', icon: '🎭',
    description: 'Wer täuschte wen oder verkleidete sich? Mal Hinweis für Hinweis zum Mitraten, mal direkt gefragt.' },
  pflanzen: { names: ['Pflanzen & Natur'], color: '#388E3C', icon: '🌿',
    description: 'Bäume, Sträucher, Früchte und Naturwunder – mal mit vier Möglichkeiten, mal ganz ohne Hilfe.' },
  gefaengnis: { names: ['Gefängnis & Befreiung'], color: '#546E7A', icon: '⛓️',
    description: 'Wer landete im Gefängnis oder in einer Grube? Mal Hinweis für Hinweis, mal als Wissensfrage.' },
  engel: { names: ['Engel & Himmelsboten'], color: '#1976D2', icon: '👼',
    description: 'Wem erschienen Engel und was geschah? Mal Hinweis für Hinweis zum Buzzern, mal direkt gefragt.' },
  feste: { names: ['Feste & Heiligtum'], color: '#E65100', icon: '⛺',
    description: 'Passah, Stiftshütte, Tempel und Bundeslade – mal mit vier Möglichkeiten, mal offen gefragt.' },
  zeitstrahl: { names: ['Was war zuerst?'], color: '#00695C', icon: '⏳',
    description: 'Alle Teams stimmen ab: Welches Ereignis oder welche Person war zeitlich früher in der Bibel?' },
  musik: { names: ['Musik & Instrumente'], color: '#D84315', icon: '🎺',
    description: 'Harfe, Posaune, Zimbeln und Lieder in der Bibel – mal zum Ankreuzen, mal direkt gefragt.' },
};
const FULL = 5; // Felder pro Kategorie: 100–500
const BLITZ_STACK = 120; // Fragen im gemeinsamen Blitz-Stapel eines Quizzes (rund 15 je Runde, auch für acht Runden)

/** Gut unterscheidbare Kategorie-Farben (weiße Schrift lesbar) – Ersatz, wenn die Farbe einer Art schon zu ähnlich vergeben ist. */
const DISTINCT_COLORS = ['#E02020', '#E8731A', '#B8860B', '#00A651', '#0F8B8D', '#0070C0', '#7030A0', '#C2185B', '#6D4C41',
  '#1F1F1F', '#6B6B6B', '#1A237E', '#5D7A00'];
const hexRgb = (hex) => { const n = parseInt(String(hex).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** Farbabstand nach „redmean“ (grobe Annäherung an das menschliche Sehen). */
export function colorDistance(a, b) {
  const [r1, g1, b1] = hexRgb(a);
  const [r2, g2, b2] = hexRgb(b);
  const rm = (r1 + r2) / 2;
  const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}
const SIMILAR = 110; // darunter gelten zwei Farben als „gleich“ (z. B. zwei Orangetöne)
/** Farbe für eine neue Kategorie: die eigene, wenn sie sich von allen vergebenen deutlich unterscheidet – sonst die unähnlichste. */
export function pickColor(wanted, taken) {
  const nearest = (c) => Math.min(Infinity, ...taken.map((t) => colorDistance(c, t)));
  if (nearest(wanted) >= SIMILAR) return wanted;
  return [...DISTINCT_COLORS].sort((a, b) => nearest(b) - nearest(a))[0];
}

/**
 * Blitzrunden ziehen aus einem gemeinsamen Stapel: so viele weitere Pool-Runden anhängen, bis BLITZ_STACK Fragen
 * zusammen sind – kreuz und quer, ohne Rücksicht auf die Stufe (alle Blitzrunden sind gleich schwer).
 */
function growBlitz(slots, list, used, have = 0) {
  for (const slot of slots) if (slot.e) have += slot.e.q.blitz?.items?.length || 0;
  const target = slots.find((s) => s.e);
  if (!target) return slots;
  target.more = target.more || [];
  for (const e of list) {
    if (have >= BLITZ_STACK) break;
    if (!used.free(e)) continue;
    used.take(e);
    target.more.push(e);
    have += e.q.blitz?.items?.length || 0;
  }
  return slots;
}

/** Stapel mischen, ohne zwei gleiche Antworten direkt hintereinander (das meldet sonst die Prüfung). */
function mixBlitz(items, rnd) {
  const key = (it) => normAnswerCheck(it.a);
  const a = shuffle(items, rnd);
  // passt `it` an Stelle `pos`, wenn dort getauscht wird (Tauschpartner `other` zählt nicht als Nachbar)?
  const fits = (it, pos, other) => [pos - 1, pos + 1].every((n) => n === other || n < 0 || n >= a.length || key(a[n]) !== key(it));
  for (let i = 1; i < a.length; i++) {
    if (key(a[i]) !== key(a[i - 1])) continue;
    for (let k = 0; k < a.length; k++) {
      if (k === i || k === i - 1) continue;
      if (fits(a[k], i, k) && fits(a[i], k, i)) {
        [a[i], a[k]] = [a[k], a[i]];
        break;
      }
    }
  }
  return a;
}

const MIN = 3; // kleinere Kategorien lohnen sich nicht

/** Kategorie-Arten, die mit Fragen zum Thema gefüllt werden können (Reihenfolge wird je Quiz gemischt). */
const THEME_ORDER = ['wissen', 'lied', 'werbinich', 'emoji', 'choice', 'schaetzen', 'zitate', 'orte', 'frauenraten', 'gleichnisse',
  'wunderjesu', 'traeume', 'tiere', 'paare', 'namen', 'ersten', 'verse', 'essen', 'zahlen',
  'mythen', 'sprichwoerter', 'berufe', 'gegenstaende', 'familie', 'listen', 'pflanzen', 'gefaengnis', 'engel', 'feste', 'zeitstrahl', 'musik'];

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
  paulus: ['paulus', 'apostelgeschichte', 'urgemeinde', 'erstegemeinde'],
  frauen: ['frauen', 'frauenderbibel', 'frau'],
  bibelkunde: ['bibelkunde', 'zahlen', 'bibelbuecher', 'bibelbucher'],
  weisheit: ['weisheit', 'psalmen', 'psalm', 'sprueche', 'spruche', 'prediger', 'hiob', 'hohelied', 'psalmenundweisheit'],
  pfingsten: ['pfingsten', 'heiligergeist', 'geist', 'pfingstenundheiligergeist'],
  exil: ['exil', 'babylon', 'rueckkehr', 'ruckkehr', 'exilundrueckkehr', 'exilundruckkehr'],
  endzeit: ['endzeit', 'offenbarung', 'apokalypse', 'wiederkunft', 'endzeitundoffenbarung'],
  juenger: ['juenger', 'junger', 'apostel', 'juengerundapostel', 'jungerundapostel'],
  erntedank: ['erntedank', 'ernte', 'natur', 'erntedankundnatur'],
  gebet: ['gebet', 'gebete', 'beten', 'vertrauen', 'gebetundvertrauen'],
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
  const whole = norm(text);
  // ein Thema mit „&“ im Namen („Passion & Ostern“) nicht in zwei Teile zerlegen
  const parts = TOPICS.some((t) => norm(t.label) === whole) ? [String(text).trim()]
    : String(text ?? '').split(/[,;+/]|\s+und\s+|\s+&\s+/i).map((t) => t.trim()).filter(Boolean);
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
    const topic = TOPICS.find((t) => norm(t.id) === key || norm(t.label) === key || (SYNONYMS[t.id] || []).includes(key));
    return topic ? topic.label : p.charAt(0).toUpperCase() + p.slice(1);
  }).filter((l, i, all) => all.indexOf(l) === i).join(' · '); // „Passion und Ostern“ → nur einmal „Passion & Ostern“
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

const normAnswer = (s) => norm(s).replace(/^(einen|einem|einer|eines|eine|ein|der|die|das|den|dem|des)(?=.)/, '');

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

/** Kategorie-Arten, für die die KI fehlende Fragen schreiben kann (in dieser Reihenfolge bevorzugt, wenn zum Thema gar nichts da ist). */
export const AI_KINDS = ['wissen', 'werbinich', 'schaetzen', 'choice', 'zitate', 'orte', 'emoji', 'tiere', 'frauenraten', 'ersten',
  'namen', 'paare', 'wunderjesu', 'traeume', 'zahlen', 'essen', 'verse', 'gleichnisse',
  'mythen', 'sprichwoerter', 'berufe', 'gegenstaende', 'familie', 'listen', 'pflanzen', 'gefaengnis', 'engel', 'feste', 'zeitstrahl', 'musik'];

/** Fragetyp, den eine Kategorie-Art braucht (für Lücken, die die KI füllt). */
export function kindType(kind) {
  if (kind === 'werbinich' || kind === 'orte' || kind === 'frauenraten' || kind === 'lied') return 'reveal';
  if (kind === 'emoji' || kind === 'gleichnisse') return 'emoji';
  if (kind === 'choice' || kind === 'essen' || kind === 'mythen' || kind === 'zeitstrahl') return 'choice';
  if (kind === 'schaetzen' || kind === 'zahlen') return 'estimate';
  return 'standard';
}

/**
 * Felder einer Kategorie füllen. `levels` sind die gewünschten Schwierigkeiten (Feld 1 = 100 Punkte …).
 * Erst aus `sources` (der Reihe nach), dann – ohne KI – aus `fallbacks`.
 * Mit KI (`ai`) bleiben fehlende Felder als Lücke stehen; als Ersatz, falls die KI nicht antwortet, wird trotzdem
 * schon eine Frage aus `fallbacks` reserviert.
 * Liefert ein Feld je Stufe: { level, e } oder { level, gap: true, fallback } – nie weniger Felder als `levels`.
 */
function fillSlots(levels, sources, fallbacks, used, ai) {
  const slots = levels.map((level) => ({ level, e: null }));
  const fillFrom = (list, free) => {
    for (const slot of free) {
      let best = null;
      for (const e of list) {
        if (!used.free(e)) continue;
        if (!best || Math.abs(e.level - slot.level) < Math.abs(best.level - slot.level)) best = e;
      }
      if (best) {
        used.take(best);
        slot.e = best;
      }
    }
  };
  const open = () => slots.filter((s) => !s.e && !s.gap);
  for (const list of sources) fillFrom(list, open());
  if (ai) {
    for (const s of open()) s.gap = true;
    const reserve = slots.filter((s) => s.gap).map((s) => ({ level: s.level, e: null }));
    for (const list of fallbacks) fillFrom(list, reserve.filter((r) => !r.e));
    slots.filter((s) => s.gap).forEach((s, i) => { s.fallback = reserve[i].e; });
  } else {
    for (const list of fallbacks) fillFrom(list, open());
  }
  return slots;
}

const available = (list, used) => used.count(list);

/** Frage aus einem Pool-Eintrag bauen; Entweder-Oder-Möglichkeiten werden gemischt. Punkte wie das Feld (100–500). */
function toQuestion(e, points, rnd) {
  const q = { ...structuredClone(e.q), id: newId('q'), points, poolId: e.id };
  if (q.type === 'choice' && q.choice?.options?.length) {
    const right = q.choice.options[q.choice.correct ?? 0];
    q.choice.options = shuffle(q.choice.options, rnd);
    q.choice.correct = q.choice.options.indexOf(right);
  }
  if (q.type === 'blitz') {
    q.points = 0;
    q.label = `⚡ ${points / 100}`;
  }
  return q;
}

const LEVELS = [1, 2, 3, 4, 5];
const KID_LEVELS = [1, 2];
/** Kinderfragen, die in jede Kategorie passen (Schätzfragen nur in Schätz-Kategorien). */
const anyKids = (list) => list.filter((e) => !['blitz', 'audio', 'estimate'].includes(e.q.type));
/**
 * Fragetypen, die in eine Kategorie-Art passen – auch für die Kinderfragen: unter „Entweder-Oder“ steht nie ein
 * „Wer bin ich?“, unter „Emojis“ nie eine normale Frage. „Essen und Trinken“ und „Zahlen der Bibel“ mischen zwei Typen.
 */
export function kindTypes(kind) {
  if (kind === 'essen' || kind === 'sprichwoerter' || kind === 'berufe' || kind === 'familie' || kind === 'pflanzen' || kind === 'feste' || kind === 'musik') {
    return ['choice', 'standard'];
  }
  if (kind === 'gegenstaende' || kind === 'listen' || kind === 'gefaengnis' || kind === 'engel') {
    return ['reveal', 'standard'];
  }
  if (kind === 'zahlen') return ['estimate', 'choice'];
  if (kind === 'querbeet') return ['standard', 'reveal', 'emoji'];
  return [kindType(kind)];
}
const ofTypes = (list, kind) => { const t = kindTypes(kind); return list.filter((e) => t.includes(e.q.type)); };
/** Arten, deren Kinderfragen auch in diese Kategorie passen (gleicher Typ und gleiche Sorte Frage). */
const KID_KINDS = { werbinich: ['frauenraten'], frauenraten: ['werbinich'], emoji: ['gleichnisse'], wissen: ['tiere', 'ersten', 'wunderjesu'] };

/**
 * Plant ein Quiz wie das „Weihnachtsfeier 2026“-Quiz: einige Kategorien zum Thema, der Rest Querbeet durch die Bibel.
 * Jede Kategorie bekommt immer alle fünf Felder (100–500) und – mit Kinderfragen – immer zwei Kinderfragen.
 * Mit `ai` werden Themen-Kategorien auch dann angelegt, wenn der Pool zum Thema zu wenig hat: die Lücken füllt später die KI.
 */
function planQuiz({ theme = '', themed = 2, total = 8, kids = true, seed = Date.now(), title = '', pool = POOL, ai = false } = {}) {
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
  const mixed = (list) => list.filter((e) => e.q.type !== 'choice' && e.q.type !== 'blitz' && e.q.type !== 'estimate');

  const quiz = createQuiz(String(title || '').trim() || (label ? `Bibelquiz: ${label}` : 'Bibelquiz Querbeet'));
  const nameCount = {};
  const usedColors = [];
  const made = [];
  /** So viele Fragen liegen schon im Blitz-Stapel (aus früher angelegten Blitz-Kategorien). */
  const blitzHave = () => made.filter((m) => m.kind === 'buecher').flatMap((m) => m.slots)
    .flatMap((sl) => [sl.e, ...(sl.more || [])]).reduce((n, e) => n + (e?.q.blitz?.items?.length || 0), 0);

  function addCategory(kind, slots, { onTheme = false } = {}) {
    const def = KINDS[kind] || { names: ['Querbeet'], color: '#0F8B8D' };
    const named = onTheme && (kind === 'wissen' || kind === 'querbeet'); // heißt wie das Thema
    const i = named ? 0 : (nameCount[kind] = (nameCount[kind] || 0) + 1);
    let name = def.names[i - 1] || `${def.names[0]} ${i}`;
    if (named) {
      name = label;
    }
    // kein Name doppelt – auch nicht, wenn das Thema wie eine Kategorie heißt („Frauen der Bibel“)
    const base = name;
    for (let k = 2; quiz.categories.some((c) => c.name === name); k++) name = `${base} ${k}`;
    const color = pickColor(def.color, usedColors);
    usedColors.push(color);
    const cat = createCategory(name, color);
    cat.description = named
      ? `Alles rund um das Thema „${label}“.`
      : kind === 'wissen' ? 'Quer durch die ganze Bibel – Personen und Geschichten, die nicht jeder sofort weiß.'
        : [def.description, onTheme && `Diesmal alles zum Thema „${label}“.`].filter(Boolean).join(' ');
    if (def.answerMode) cat.answerMode = def.answerMode;
    quiz.categories.push(cat);
    if (kind === 'buecher') growBlitz(slots, ofKind(grown, 'buecher'), used, blitzHave());
    const m = { cat, kind, onTheme, slots, kidSlots: [] };
    made.push(m);
    return m;
  }
  const takenKinds = (onTheme) => new Set(made.filter((m) => m.onTheme === onTheme).map((m) => m.kind));

  // 1) Kategorien zum Thema – Reihenfolge der Arten bei jedem Quiz zufällig, so wird jedes Quiz anders.
  //    Zuerst Arten, die zum Thema schon alle fünf Felder haben, dann solche mit mindestens drei (Rest wird ergänzt).
  const themeOrder = shuffle(THEME_ORDER, rnd);
  const themeKind = (kind) => addCategory(kind, fillSlots(LEVELS, [ofKind(themeGrown, kind)], [ofKind(grown, kind)], used, ai), { onTheme: true });
  for (const need of [FULL, MIN]) {
    for (const kind of themeOrder) {
      if (made.length >= themed) break;
      if (takenKinds(true).has(kind)) continue;
      if (available(ofKind(themeGrown, kind), used) >= need && available(ofKind(grown, kind), used) >= FULL) themeKind(kind);
    }
  }
  // gemischte Themen-Kategorie aus den restlichen Fragen zum Thema
  const themeMixed = () => addCategory('querbeet', fillSlots(LEVELS, [mixed(themeGrown)], [ofKind(grown, 'wissen'), mixed(grown)], used, ai), { onTheme: true });
  while (made.length < themed && available(mixed(themeGrown), used) >= MIN && (ai || available(mixed(grown), used) >= FULL)) themeMixed();
  // mit KI: auch Arten mit wenigen oder ganz ohne Fragen zum Thema – die KI schreibt den Rest dazu
  if (ai) {
    const order = [...AI_KINDS].sort((a, b) => available(ofKind(themeGrown, b), used) - available(ofKind(themeGrown, a), used));
    for (const kind of order) {
      if (made.length >= themed) break;
      // nur Arten, die notfalls (KI nicht erreichbar) noch fünf Fragen aus dem Pool haben
      if (!takenKinds(true).has(kind) && available(ofKind(grown, kind), used) >= FULL) themeKind(kind);
    }
    while (made.length < themed && available(mixed(grown), used) >= FULL) themeMixed();
  }
  const themedMade = made.length;

  // 2) Rest Querbeet durch die ganze Bibel: jede Art höchstens einmal, solange es geht – immer mit fünf Fragen aus dem Pool
  const restOrder = shuffle(Object.keys(KINDS).filter((k) => !KINDS[k].onlyChosen), rnd);
  for (let round = 0; round < 4 && quiz.categories.length < total; round++) {
    for (const kind of restOrder) {
      if (quiz.categories.length >= total) break;
      // die Themen-Wissenskategorie zählt nicht – wie im Weihnachtsquiz gibt es zusätzlich „Bibelwissen“ quer durch die Bibel
      const taken = made.filter((m) => m.kind === kind && !(kind === 'wissen' && m.onTheme)).length;
      if (taken > round || (round === 0 && kind !== 'wissen' && taken)) continue;
      const list = ofKind(grown, kind);
      if (available(list, used) < FULL) continue;
      addCategory(kind, fillSlots(LEVELS, [list], [], used, false));
    }
  }
  // immer noch zu wenige Kategorien (viele Fragen schon vergeben): weitere volle Kategorien der Arten mit den meisten Fragen
  while (quiz.categories.length < total) {
    const kind = restOrder.filter((k) => available(ofKind(grown, k), used) >= FULL)
      .sort((a, b) => available(ofKind(grown, b), used) - available(ofKind(grown, a), used))[0];
    if (!kind) break;
    addCategory(kind, fillSlots(LEVELS, [ofKind(grown, kind)], [], used, false));
  }
  if (!quiz.categories.length) throw new Error('Es gibt noch zu wenige Fragen für dieses Quiz.');

  // 3) Kinderfragen: immer zwei je Kategorie – zur Art passend, bei Themen-Kategorien bevorzugt zum Thema
  if (kids) {
    for (const m of made) {
      if (m.kind === 'buecher') continue;
      const same = (list) => (m.kind === 'querbeet' ? anyKids(list) : ofTypes(ofKind(list, m.kind), m.kind));
      const near = (list) => ofTypes(list.filter((e) => (KID_KINDS[m.kind] || []).includes(e.kind)), m.kind);
      // zur Not eine Kinderfrage desselben Typs aus einer anderen Art – aber nie ein Lied oder Ort als Person
      const fit = (list) => (['lied', 'orte', 'gleichnisse'].includes(m.kind) ? [] : ofTypes(list, m.kind));
      // nur wo normale Fragen hingehören, darf ganz zum Schluss jede Kinderfrage einspringen
      const last = kindTypes(m.kind).includes('standard') ? [anyKids(children)] : [];
      const sources = m.onTheme ? [same(themeChildren), near(themeChildren)] : [same(children)];
      const fallbacks = m.onTheme ? [same(children), near(children), fit(children), ...last] : [near(children), fit(children), ...last];
      // KI nur für Themen-Kategorien – Querbeet-Kategorien bekommen ihre Kinderfragen immer aus dem Pool
      m.kidSlots = fillSlots(KID_LEVELS, sources, fallbacks, used, ai && m.onTheme);
    }
  }

  return { quiz, made, label, themedMade, themeQuestions: themeGrown.length, rnd, used };
}

/** Aus dem Plan das fertige Quiz bauen. `extra` ordnet Lücken (Feld-Objekte) eine KI-Frage (Pool-Eintrag) zu. */
function buildQuiz(plan, extra = new Map()) {
  const { quiz, made, rnd } = plan;
  let aiCount = 0;
  const build = (slots) => slots.map((s) => {
    if (s.e) return s.e;
    if (extra.has(s)) {
      aiCount++;
      return extra.get(s);
    }
    return s.fallback || null;
  });
  const stack = [];
  for (const m of made) {
    // von leicht nach schwer: 100 Punkte = leichteste Frage (auch wenn Ersatz- oder KI-Fragen dazwischen liegen)
    const ladder = (slots) => build(slots).filter(Boolean).sort((a, b) => a.level - b.level);
    m.cat.questions = ladder(m.slots).map((e, n) => {
      const q = toQuestion(e, (n + 1) * 100, rnd);
      if (q.type === 'blitz') {
        const more = m.slots.find((s) => s.e === e)?.more || [];
        stack.push(...q.blitz.items, ...more.flatMap((x) => structuredClone(x.q.blitz.items)));
        q.blitz.items = []; // alle Blitzfelder ziehen fortlaufend aus dem gemeinsamen Stapel
      }
      return q;
    });
    m.cat.kidsQuestions = ladder(m.kidSlots).map((e, n) => toQuestion(e, (n + 1) * 100, rnd));
  }
  if (stack.length) quiz.blitzStack = { items: mixBlitz(stack, rnd).slice(0, BLITZ_STACK), next: 0 };
  const result = normalizeQuiz(quiz);
  const count = (key) => result.categories.reduce((n, c) => n + c[key].length, 0);
  return {
    quiz: result,
    stats: {
      categories: result.categories.length,
      themed: plan.themedMade,
      questions: count('questions'),
      kids: count('kidsQuestions'),
      themeQuestions: plan.themeQuestions,
      ai: aiCount,
    },
  };
}

/**
 * Erzeugt ein Quiz nur aus dem Fragenpool (ohne Internet).
 *  theme   Thema als freier Text, z. B. „Weihnachten“, „Mose, Wunder“ oder „David“
 *  themed  so viele Kategorien werden mit Fragen zum Thema gefüllt (Standard 2)
 *  total   so viele Kategorien hat das Quiz insgesamt (Standard 8)
 *  kids    Kinderfragen mitnehmen (immer 2 je Kategorie, außer Blitzrunde)
 *  seed    Startwert für den Zufall (gleiches seed → gleiches Quiz)
 * Jede Kategorie hat immer alle fünf Felder (100–500). Fehlen zum Thema Fragen, wird mit Fragen derselben Art ergänzt;
 * reicht es gar nicht, gibt es weniger Themen-Kategorien (stats.themed) und mehr Querbeet.
 * Liefert { quiz, stats: { categories, themed, questions, kids, themeQuestions } }.
 */
export function generateQuiz(options = {}) {
  return buildQuiz(planQuiz({ ...options, ai: false }));
}

/**
 * Wie generateQuiz, aber was der Pool zum Thema nicht hergibt, schreibt die KI (Internet nötig).
 * `ask(requests, context)` bekommt die Lücken [{ id, kind, type, level, kids, category, description }]
 * und liefert ein Objekt { id: Frage } (Format wie in ki.js beschrieben). Antwortet die KI nicht oder
 * passt eine Frage nicht, wird die Lücke mit einer Frage aus dem Pool gefüllt – das Quiz ist immer voll.
 * stats.ai = Zahl der KI-Fragen, stats.aiError = Fehlermeldung, falls die KI nicht erreichbar war.
 */
export async function generateQuizAi(options = {}, ask) {
  const plan = planQuiz({ ...options, ai: true });
  const gaps = [];
  for (const m of plan.made) {
    const add = (s, kidsQ) => {
      if (!s.gap) return;
      const kind = kidsQ && m.kind === 'querbeet' ? 'wissen' : m.kind;
      gaps.push({ slot: s, id: `l${gaps.length + 1}`, kind, type: kindType(kind),
        level: s.level, kids: kidsQ, category: m.cat.name, description: m.cat.description });
    };
    m.slots.forEach((s) => add(s, false));
    m.kidSlots.forEach((s) => add(s, true));
  }
  const extra = new Map();
  let aiError = '';
  if (gaps.length) {
    try {
      // auch die reservierten Ersatzfragen nennen, sonst würden passende KI-Fragen als „doppelt“ verworfen
      const avoid = plan.made.flatMap((m) => [...m.slots, ...m.kidSlots]).map((s) => s.e || s.fallback).filter(Boolean)
        .map((e) => answerText(e.q)).filter(Boolean);
      const answers = await ask(gaps.map(({ slot, ...g }) => g), { theme: plan.label, avoid });
      for (const g of gaps) {
        const e = toPoolEntry(answers?.[g.id], g, plan.label);
        if (e && plan.used.free(e)) {
          plan.used.take(e);
          extra.set(g.slot, e);
        }
      }
    } catch (err) {
      aiError = err?.message || String(err);
    }
  }
  // KI gar nicht erreichbar: lieber das normale Quiz aus dem Pool (Themen-Kategorien nur, wo es Fragen zum Thema gibt)
  if (aiError) {
    const out = generateQuiz(options);
    out.stats.gaps = gaps.length;
    out.stats.aiError = aiError;
    return out;
  }
  const out = buildQuiz(plan, extra);
  out.stats.gaps = gaps.length;
  if (aiError) out.stats.aiError = aiError;
  return out;
}

const text = (v) => String(v ?? '').trim();

/** Prüft eine KI-Frage und macht einen Pool-Eintrag daraus (oder null, wenn sie nicht passt). */
export function toPoolEntry(raw, gap, theme = '') {
  if (!raw || typeof raw !== 'object') return null;
  const answer = text(raw.answer);
  const reference = text(raw.reference);
  const prompt = text(raw.prompt);
  const hints = (Array.isArray(raw.hints) ? raw.hints : []).map(text).filter(Boolean);
  if (!answer || !reference) return null;
  const note = 'Von der KI geschrieben – bitte vor dem Spielen kurz prüfen.';
  let q;
  switch (gap.type) {
    case 'reveal':
      if (hints.length < 3) return null;
      q = { type: 'reveal', prompt: prompt || 'Wer bin ich?', hints: hints.slice(0, 6), answer, reference, othersCanAnswer: true };
      break;
    case 'emoji':
      if (hints.length < 2) return null;
      q = { type: 'emoji', prompt: prompt || 'Welche Geschichte ist das?', hints: hints.slice(0, 6), answer, reference, othersCanAnswer: true };
      break;
    case 'choice': {
      const options = (Array.isArray(raw.options) ? raw.options : []).map(text).filter(Boolean).slice(0, 4);
      if (!prompt || options.length < 2 || new Set(options.map(norm)).size < options.length) return null;
      if (norm(options[0]) !== norm(answer)) return null;
      q = { type: 'choice', prompt, answer, reference, choice: { options, correct: 0 } };
      break;
    }
    case 'estimate': {
      // „31.100“ = einunddreißigtausendeinhundert, „2,5“ und „2.5“ = zweieinhalb
      const digits = String(raw.value ?? '').trim().replace(/[\s’']/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
      const value = digits === '' ? NaN : Number(digits);
      if (!prompt || !Number.isFinite(value)) return null;
      q = { type: 'estimate', prompt, answer, reference, estimate: { value } };
      break;
    }
    default:
      if (!prompt) return null;
      q = { type: 'standard', prompt, answer, reference, othersCanAnswer: true };
  }
  q.notes = note;
  return { id: `ki/${gap.id}`, kind: gap.kind, level: gap.level, tags: [], kids: Boolean(gap.kids), theme, q };
}
