// Vorschläge beim Eintippen: Während im Editor eine Frage getippt wird, sucht diese Datei passende Fragen im Fragenpool
// (alle Kategorien, unscharf: Tippfehler, Wortanfänge, andere Wortformen) und wandelt einen gewählten Vorschlag
// regelbasiert in den Fragetyp der aktuellen Frage um (z. B. Entweder-Oder → Frage & Antwort). Ohne Internet, ohne KI.
//
// Läuft im Desktop-Programm, im Browser und in Node (Tests) – keine Node- oder DOM-Funktionen.
import { POOL, KINDS } from './index.js';
import { createQuestion, CHOICE_POINTS, parseNumber, choiceCorrect } from '../model.js';

const clean = (s) => String(s ?? '').trim();
/** Allgemeine Fragen, bei denen erst die Antwort sagt, worum es geht. */
const GENERIC = /^(wer bin ich|welche geschichte|welches \S*lied|welcher ort|wer ist gemeint)/i;
const fold = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
/** Häufige Wörter, die für die Suche nichts bedeuten. */
const STOP = new Set(`der die das den dem des ein eine einer einem einen eines und oder aber auch als am an auf aus bei bis
  da dann dass denn du er es ihr ich im in ist sind war waren wird wurde wurden hat hatte haben mit nach nicht noch nur
  so sie sich um von vor wie wo zu zum zur was wer wen wem wessen welche welcher welches welchen welchem wieviel wieviele
  viele hier dort sein seine seiner seinem seinen ihre ihrem ihren ihn ihm man mir mich dir dich uns euch über unter
  durch für gegen ohne bibel frage antwort heisst hiess genannt gibt gab bin bist`.split(/\s+/).filter(Boolean).map((w) => fold(w)));

/** Suchwörter eines Texts (klein, ohne Akzente, ohne Füllwörter). */
export function searchWords(text) {
  return fold(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w && (w.length > 1 || /\d/.test(w)) && !STOP.has(w));
}

/** Kleine Editierdistanz mit Abbruch, sobald sie größer als max wird. */
function within(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

/**
 * Wie gut passt ein getipptes Wort zu einem Wort aus dem Pool (0–1)?
 * last = das Wort wird gerade noch getippt (Wortanfang reicht).
 */
function wordScore(typed, word, last) {
  if (typed === word) return 1;
  if (/\d/.test(typed) || /\d/.test(word)) return 0; // Zahlen nur genau („1000“ ist nicht „10000“)
  const short = Math.min(typed.length, word.length);
  // Wortformen: „Hirte“ ↔ „Hirten“, „Josefs“ ↔ „Josef“
  if (short >= 4 && (word.startsWith(typed) || typed.startsWith(word)) && Math.abs(typed.length - word.length) <= 3) return 0.9;
  if (last && typed.length >= 3 && word.startsWith(typed)) return 0.8;
  // Tippfehler und Schreibweisen: „Goliat“, „Nebukadnezar“ ↔ „Nebukadnezzar“
  if (short >= 4 && within(typed, word, short >= 8 ? 2 : 1)) return 0.75;
  return 0;
}

/** Suchindex: einmal je Pool aufbauen (Wörter je Eintrag und wie selten ein Wort ist). */
const indexes = new WeakMap();
function indexOf(pool) {
  let idx = indexes.get(pool);
  if (idx) return idx;
  const entries = [];
  const df = new Map(); // in wie vielen Einträgen kommt das Wort vor?
  for (const e of pool) {
    const q = e.q;
    if (q.type === 'blitz') continue; // fünf Einzelfragen – passt in kein Fragefeld
    const text = [q.prompt, q.answer, ...(q.hints || []), ...(q.choice?.options || [])].join(' ');
    const set = new Set(searchWords(text));
    if (!set.size) continue;
    for (const w of set) df.set(w, (df.get(w) || 0) + 1);
    // Kernwörter: die Frage selbst – bei allgemeinen Fragen („Wer bin ich?“, „Welches Lied?“) die Antwort
    let main = searchWords(q.prompt);
    if (main.length <= 2 || GENERIC.test(clean(q.prompt))) main = [...main, ...searchWords(q.answer)];
    entries.push({ e, words: set, main: [...new Set(main)] });
  }
  const vocab = [...df.keys()];
  const idf = (w) => Math.log(1 + entries.length / (df.get(w) || 1));
  idx = { entries, vocab, idf };
  indexes.set(pool, idx);
  return idx;
}

/**
 * Fragen aus dem Pool, die zum getippten Text passen – über alle Kategorien.
 *  text      was gerade im Feld steht (Frage oder Antwort)
 *  type      Fragetyp der Frage im Editor (gleicher Typ wird leicht bevorzugt)
 *  kids      Kinderfrage? (Kinderfragen werden leicht bevorzugt)
 *  exclude   Pool-ids, die nicht vorgeschlagen werden (z. B. die Frage selbst)
 *  limit     höchstens so viele Vorschläge
 * Liefert [{ entry, score, kindLabel, sameType }] – bestes zuerst. Leere Liste bei weniger als 4 Zeichen.
 */
export function suggestQuestions(text, { type = 'standard', kids = false, exclude = [], limit = 6, pool = POOL, min = 0.5 } = {}) {
  const raw = String(text ?? '');
  if (raw.replace(/\s/g, '').length < 4) return [];
  const typed = searchWords(raw);
  if (!typed.length) return [];
  const lastOpen = /[\p{L}\p{N}]$/u.test(raw); // letztes Wort wird noch getippt
  const { entries, vocab, idf } = indexOf(pool);

  // je getipptem Wort: passende Pool-Wörter mit Güte
  const weights = [];
  const matches = typed.map((t, i) => {
    const last = lastOpen && i === typed.length - 1;
    const m = new Map();
    let rarest = 0;
    for (const w of vocab) {
      const s = wordScore(t, w, last);
      if (s) {
        m.set(w, s);
        rarest = Math.max(rarest, idf(w));
      }
    }
    // unbekannte Wörter zählen wie seltene – sonst passt „Wer tötete den Riesen Krxyz“ zu allem mit „Riesen“
    weights.push(rarest || Math.log(1 + entries.length));
    return m;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  const skip = new Set(exclude);
  const found = [];
  for (const { e, words, main } of entries) {
    if (skip.has(e.id)) continue;
    if (e.q.type === 'audio' && type !== 'audio') continue; // braucht eine Tondatei
    let hit = 0;
    let n = 0;
    matches.forEach((m, i) => {
      let best = 0;
      for (const w of words) {
        const s = m.get(w);
        if (s > best) best = s;
        if (best === 1) break;
      }
      if (best) n++;
      hit += best * weights[i];
    });
    if (!n) continue;
    // Wie viel von der Pool-Frage ist mit dem Getippten schon gesagt? (trennt „Wie viele Psalmen gibt es?“ von langen Fragen)
    const covered = main.filter((w) => matches.some((m) => m.has(w))).length / (main.length || 1);
    let score = (hit / total) * 0.8 + covered * 0.2;
    if (e.q.type === type) score += 0.03;
    if (!!e.kids === !!kids) score += 0.02;
    if (score >= min && (typed.length < 3 || n >= 2)) found.push({ entry: e, score });
  }
  found.sort((a, b) => b.score - a.score || (a.entry.q.prompt || '').length - (b.entry.q.prompt || '').length);
  // dieselbe Frage steht manchmal in zwei Kategorien – nur einmal vorschlagen
  const once = new Set();
  return found.filter(({ entry: { q } }) => {
    const key = fold(`${q.prompt}|${rightAnswer(q)}|${(q.hints || []).join('|')}`);
    if (once.has(key)) return false;
    once.add(key);
    return true;
  }).slice(0, limit).map(({ entry, score }) => ({
    entry,
    score: Math.min(1, score),
    kindLabel: KINDS[entry.kind]?.names?.[0] || entry.kind,
    sameType: entry.q.type === type,
  }));
}

// ---------------------------------------------------------------- Umwandeln in einen anderen Fragetyp

const sentenceEnd = (s) => (/[?!.…:“")]$/.test(s) ? s : `${s}?`);
const firstLine = (s) => clean(String(s ?? '').split('\n').find((l) => l.trim()) ?? '');
/** Antwort-/Kinderfrage-Wörter, die in einer Ein-Wort-Antwort als Person/Ort gelten (für falsche Möglichkeiten). */
const isName = (s) => /^\p{Lu}[\p{L}-]+(\s\p{Lu}[\p{L}-]+)?$/u.test(clean(s));

/** Falsche Möglichkeiten für Entweder-Oder: Antworten ähnlicher Pool-Fragen (gleiche Art Antwort, gemeinsames Thema). */
export function distractors(entry, count = 3, pool = POOL) {
  const q = entry.q;
  const right = firstLine(q.type === 'choice' ? q.choice?.options?.[q.choice?.correct ?? 0] : q.answer);
  const NUM = /-?\d+(?:[.,]\d+)*/; // „1. Mose“ → nur „1“, „2.461“ ganz
  const num = parseNumber(right.match(NUM)?.[0] ?? '');
  if (new RegExp(`^\\D{0,12}${NUM.source}\\D{0,15}$`).test(right) && Number.isFinite(num)) {
    // Zahl: gestaffelt drumherum, Einheit bleibt („40 Tage“ → „20 Tage“, „60 Tage“ …); kleine Zahlen: Nachbarn
    const unit = right.replace(NUM, '#');
    const values = [0.5, 1.5, 2, 0.75, 3].map((f) => Math.round(num * f)).concat([1, 2, 3, -1, 4, 5].map((d) => num + d));
    const out = [];
    for (const v of values) {
      if (v === num || (num >= 0 && v < (num >= 1 ? 1 : 0))) continue;
      const t = unit.replace('#', String(v));
      if (!out.includes(t) && t !== right) out.push(t);
      if (out.length >= count) break;
    }
    return out;
  }
  const name = isName(right);
  const len = right.split(/\s+/).length;
  const tags = new Set(entry.tags || []);
  const seen = new Set([fold(right)]);
  const candidates = [];
  for (const e of pool) {
    if (e === entry || e.q.type === 'blitz' || e.q.type === 'audio') continue;
    const a = clean(e.q.type === 'choice' ? e.q.choice?.options?.[e.q.choice.correct ?? 0] : String(e.q.answer || '').split('\n')[0]);
    if (!a || a.length > 60 || seen.has(fold(a)) || /\d/.test(a)) continue;
    if (name !== isName(a)) continue;
    const l = a.split(/\s+/).length;
    if (Math.abs(l - len) > Math.max(1, len / 2)) continue;
    const shared = (e.tags || []).filter((t) => tags.has(t)).length;
    const score = shared * 2 + (e.kind === entry.kind ? 1 : 0) - Math.abs(l - len) * 0.5 - Math.abs(a.length - right.length) / 40;
    candidates.push({ a, score, id: e.id });
  }
  // gleiche Eingabe → gleiche Möglichkeiten (sortiert nach Güte, bei Gleichstand nach id)
  candidates.sort((x, y) => y.score - x.score || (x.id < y.id ? -1 : 1));
  const out = [];
  for (const c of candidates) {
    if (seen.has(fold(c.a))) continue;
    seen.add(fold(c.a));
    out.push(c.a);
    if (out.length >= count) break;
  }
  return out;
}

/** Richtige Möglichkeit nicht immer vorne – ihr Platz hängt fest an der Frage (gleiche Frage → gleiche Reihenfolge). */
function placeRight(entry, right, wrong) {
  const at = [...String(entry.id)].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % (wrong.length + 1);
  const options = [...wrong];
  options.splice(at, 0, right);
  return { options, correct: at };
}

/** Text der richtigen Antwort einer Pool-Frage (bei Entweder-Oder die richtige Möglichkeit). */
function rightAnswer(q) {
  if (q.type === 'choice') return clean(choiceCorrect(q) ?? q.choice?.options?.[q.choice?.correct ?? 0]);
  return clean(q.answer);
}

/**
 * Wandelt eine Pool-Frage in eine Editor-Frage vom Typ `type` um.
 * Gleicher Typ: wird übernommen, wie sie ist. Anderer Typ: Frage, Antwort, Hinweise und Möglichkeiten werden
 * nach festen Regeln umgestellt; was nicht passt, steht in den Notizen. Liefert { q, changed, note }.
 *  points  Punkte der Frage im Editor (bleiben erhalten; Entweder-Oder zählt immer CHOICE_POINTS)
 *  id      id der Frage im Editor (bleibt erhalten)
 */
export function adaptQuestion(entry, type, { points = 100, id, pool = POOL } = {}) {
  const src = structuredClone(entry.q);
  const base = { poolId: entry.id };
  if (src.type === type) {
    const q = { ...createQuestion(type, points), ...src, ...base, points: type === 'choice' ? CHOICE_POINTS : points };
    if (id) q.id = id;
    if (type === 'choice' && q.choice?.options?.length) {
      // im Pool steht die richtige Möglichkeit meist vorne – hier wie beim Quiz nach Thema umstellen
      const right = q.choice.options[q.choice.correct ?? 0];
      q.choice = { ...q.choice, ...placeRight(entry, right, q.choice.options.filter((o, i) => i !== (q.choice.correct ?? 0))) };
    }
    return { q, changed: false, note: '' };
  }
  const q = createQuestion(type, points);
  if (id) q.id = id;
  Object.assign(q, base);
  for (const k of ['reference', 'bonus', 'passage', 'marks', 'extraHints']) if (src[k] != null) q[k] = structuredClone(src[k]);
  const notes = [];
  if (src.notes) notes.push(src.notes);
  const prompt = clean(src.prompt);
  const hints = (src.hints || []).map(clean).filter(Boolean);
  const answer = rightAnswer(src);
  const genericPrompt = GENERIC.test(prompt);
  let note = '';

  if (type === 'standard' || type === 'estimate') {
    if (src.type === 'choice') {
      const opts = src.choice.options.map(clean);
      // „Welche … stimmt NICHT?“ geht nur mit den Möglichkeiten
      const needsOptions = /\bnicht\b|welche (angabe|aussage)|stimmt/i.test(prompt);
      // Reihenfolge mischen, sonst wäre im Pool fast immer A) richtig
      const mixed = placeRight(entry, answer, opts.filter((o, i) => i !== (src.choice.correct ?? 0))).options;
      q.prompt = needsOptions ? `${prompt}\n${mixed.map((o, i) => `${String.fromCharCode(65 + i)}) ${o}`).join('\n')}` : prompt;
      if (needsOptions) q.answer = `${String.fromCharCode(65 + mixed.indexOf(answer))}) ${answer}`;
      if (!needsOptions) q.answer = answer;
      if (clean(src.answer) && clean(src.answer) !== answer) notes.push(`Erklärung: ${clean(src.answer)}`);
      note = needsOptions ? 'Entweder-Oder → Frage mit den Möglichkeiten im Text' : 'Entweder-Oder → offene Frage';
    } else if (src.type === 'reveal' || src.type === 'emoji') {
      const joiner = src.type === 'emoji' ? '  ' : '\n';
      const question = genericPrompt || !prompt ? (src.type === 'emoji' ? 'Welche Geschichte zeigen diese Emojis?' : 'Wer oder was ist gemeint?') : prompt;
      q.prompt = src.type === 'emoji' ? `${question}\n${hints.join(joiner)}` : `${sentenceEnd(question)}\n${hints.join(joiner)}`;
      if (/^welches \S*lied/i.test(prompt)) q.prompt = `Aus welchem Lied stammen diese Worte?\n${hints.join(' · ')}`;
      q.answer = answer;
      note = src.type === 'emoji' ? 'Emoji-Reihe → Frage mit allen Emojis' : 'Hinweise → eine Frage mit allen Hinweisen';
    } else {
      q.prompt = prompt;
      q.answer = answer;
      note = 'übernommen';
    }
    if (type === 'estimate') {
      q.estimate = { value: null }; // wird aus der Antwort gelesen
      if (!Number.isFinite(parseNumber(q.answer))) notes.push('Antwort ist keine Zahl – für eine Schätzfrage eine Zahl eintragen.');
    }
  } else if (type === 'choice') {
    q.points = CHOICE_POINTS;
    q.othersCanAnswer = false;
    const wrong = distractors(entry, 3, pool);
    // mehrzeilige Antwort: erste Zeile ist die Möglichkeit, der Rest die Erklärung
    const right = src.type === 'choice' ? answer : firstLine(answer);
    q.choice = placeRight(entry, right, [...wrong, '', '', ''].slice(0, 3)); // immer vier Felder, fehlende leer
    if (src.type === 'reveal' || src.type === 'emoji') {
      q.prompt = `${sentenceEnd(genericPrompt || !prompt ? (src.type === 'emoji' ? 'Welche Geschichte zeigen diese Emojis?' : 'Wer oder was ist gemeint?') : prompt)}\n${hints.join(src.type === 'emoji' ? '  ' : '\n')}`;
    } else {
      q.prompt = prompt;
    }
    q.answer = src.type === 'choice' ? (clean(src.answer) !== answer ? clean(src.answer) : '') : clean(answer.slice(answer.indexOf(right) + right.length));
    notes.push(wrong.length >= 3 ? 'Falsche Möglichkeiten automatisch aus dem Fragenpool gewählt – bitte prüfen.'
      : 'Bitte noch falsche Möglichkeiten eintragen.');
    note = 'falsche Möglichkeiten ergänzt';
  } else if (type === 'reveal' || type === 'emoji') {
    q.answer = answer;
    if (src.type === 'reveal' || src.type === 'emoji') {
      q.prompt = prompt;
      if (type === 'reveal') {
        q.hints = hints; // Emojis lassen sich genauso Schritt für Schritt aufdecken
      } else {
        // Hinweise → Emojis: die Hinweise bleiben als Vorlage in den Notizen
        notes.push(`Emojis eintragen (eine Zeile pro Schritt). Hinweise aus dem Fragenpool: ${hints.join(' · ')}`);
      }
    } else if (type === 'reveal') {
      // Frage in Sätze teilen: jeder Satz ein Hinweis
      const lines = prompt.split(/(?<=[^\s\d.]{2}[.!;:])\s+(?=[\p{Lu}„“"])|\n+/u).map(clean).filter(Boolean);
      q.hints = lines.length > 1 ? lines.slice(0, -1) : [];
      q.prompt = lines.length > 1 ? lines[lines.length - 1] : prompt;
      if (!q.hints.length) notes.push('Hinweise eintragen (eine Zeile pro Hinweis).');
      if (src.type === 'choice') notes.push(`Möglichkeiten im Fragenpool: ${src.choice.options.join(' · ')}`);
    } else {
      q.prompt = prompt;
      notes.push('Emojis eintragen (eine Zeile pro Schritt).');
      if (src.type === 'choice') notes.push(`Möglichkeiten im Fragenpool: ${src.choice.options.join(' · ')}`);
    }
    note = 'Hinweise bitte prüfen';
  } else if (type === 'audio') {
    q.prompt = 'Welches Lied ist das?';
    q.answer = answer;
    q.othersCanAnswer = true;
    notes.push('Tondatei (kurzer Ausschnitt) hochladen.');
    if (prompt && !/^welches lied ist das/i.test(prompt)) notes.push(`Frage im Fragenpool: ${prompt}`);
    if (hints.length) notes.push(`Hinweise im Fragenpool: ${hints.join(' · ')}`);
    note = 'Tondatei fehlt noch';
  } else {
    // Blitzrunde: Frage als erste Einzelfrage
    // wie als Frage & Antwort (mit Hinweisen bzw. Möglichkeiten), aber in einer Zeile
    const one = adaptQuestion(entry, 'standard', { pool }).q;
    q.blitz = { seconds: null, pointsPerCorrect: 50, items: [{ q: one.prompt.replace(/\n+/g, ' · '), a: one.answer.replace(/\n+/g, ' ') }] };
    note = 'als erste Blitzfrage';
  }
  q.notes = notes.join('\n');
  return { q, changed: true, note };
}

/** Kurzer Text für die Vorschlagsliste: die Frage, bei allgemeinen Fragen mit den ersten Hinweisen, sonst die Emojis. */
export function suggestionTitle(q) {
  const title = firstLine(q.prompt);
  const hints = (q.hints || []).map(clean).filter(Boolean);
  if (!title) return hints.join(' ');
  return GENERIC.test(title) && hints.length ? `${title} ${hints.slice(0, 3).join(' · ')}${hints.length > 3 ? ' …' : ''}` : title;
}
