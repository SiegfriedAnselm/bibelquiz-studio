// Toleranter Abgleich eingetippter Antworten mit der Lösung.
// Ergebnis ist nur ein Vorschlag: Die Moderation kreuzt passende Antworten vorab an und kann alles ändern.

const FILLER = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines',
  'etwa', 'ca', 'circa', 'ungefahr', 'rund', 'auch', 'genannt']);

const NUMBER_WORDS = {
  null: 0, eins: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9,
  zehn: 10, elf: 11, zwolf: 12, dreizehn: 13, vierzehn: 14, funfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19,
  zwanzig: 20, dreissig: 30, vierzig: 40, funfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90,
  hundert: 100, einhundert: 100, zweihundert: 200, dreihundert: 300, vierhundert: 400, funfhundert: 500,
  sechshundert: 600, siebenhundert: 700, achthundert: 800, neunhundert: 900, tausend: 1000, eintausend: 1000,
};
const ONES = { ein: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9 };
const TENS = { zwanzig: 20, dreissig: 30, vierzig: 40, funfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };

function germanNumberWord(w) {
  if (Object.hasOwn(NUMBER_WORDS, w)) return NUMBER_WORDS[w];
  const m = /^(ein|zwei|zwo|drei|vier|funf|sechs|sieben|acht|neun)und(zwanzig|dreissig|vierzig|funfzig|sechzig|siebzig|achtzig|neunzig)$/.exec(w);
  if (m) return ONES[m[1]] + TENS[m[2]];
  return null;
}

const TITLES = new Set([
  'konig', 'konigin', 'kaiser', 'profet', 'profetin', 'apostel', 'priester', 'hohepriester',
  'richter', 'statthalter', 'hauptmann', 'engel', 'erzengel', 'junger', 'patriarch',
  'buch', 'brief', 'evangelium', 'psalm', 'berg', 'fluss', 'stadt', 'insel',
]);

/** Text vereinfachen: klein, ohne Akzente/Umlaute/Satzzeichen, ohne Füllwörter, Zahlwörter als Ziffern. */
export function simplify(text) {
  const words = String(text ?? '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ae(?!l\b)/g, 'a').replace(/oe(?!l\b)/g, 'o').replace(/ue(?!l\b)/g, 'u')
    .replace(/(\d)[.,'’](?=\d{3}\b)/g, '$1')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w && !FILLER.has(w))
    .map((w) => {
      const n = germanNumberWord(w);
      if (n !== null) return String(n);
      // Schreibweisen aus anderen Übersetzungen: Eliphas/Elifas, Jethro/Jetro, Caleb/Kaleb, Nehemiah/Nehemia
      return w.replace(/ph/g, 'f').replace(/th/g, 't').replace(/ck/g, 'k').replace(/c(?=[aouklr])/g, 'k').replace(/y/g, 'i').replace(/h$/g, '');
    })
    .filter(Boolean);
  return words.join(' ');
}

/** Verwechselbare biblische Namen/Orte, die sich trotz kleinem Buchstabenabstand nie gegenseitig treffen dürfen. */
const CONFUSABLE = new Set(
  [
    ['Michael', 'Michal'], ['Micha', 'Michal'], ['Micha', 'Michael'],
    ['Simon', 'Simeon'], ['Gibeon', 'Gideon'],
    ['Elia', 'Elisa'], ['Josua', 'Josia'], ['Saul', 'Paul'], ['Saulus', 'Paulus'],
    ['Barnabas', 'Barabbas'], ['Hebron', 'Hermon'], ['Salomo', 'Salome'],
    ['Matthäus', 'Matthias'], ['Herodes', 'Herodias'], ['Elimelech', 'Abimelech'],
    ['Juda', 'Judas'], ['Hagar', 'Haggai'], ['Maria', 'Martha'], ['Maria', 'Mirjam'], ['Ahas', 'Ahab'],
  ].map(([a, b]) => {
    const sa = simplify(a).replace(/ /g, '');
    const sb = simplify(b).replace(/ /g, '');
    return sa < sb ? `${sa}|${sb}` : `${sb}|${sa}`;
  }),
);

function isConfusable(a, b) {
  if (!a || !b || a === b) return false;
  return CONFUSABLE.has(a < b ? `${a}|${b}` : `${b}|${a}`);
}

/** Bearbeitungsabstand (Einfügen, Löschen, Ersetzen, Vertauschen zweier Nachbarn). */
export function editDistance(a, b) {
  const m = a.length;
  const n = b.length;
  let prev2 = null;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const row = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      row.push(v);
    }
    prev2 = prev;
    prev = row;
  }
  return prev[n];
}

/** Wie viele Tippfehler bei einer Lösung dieser Länge (ohne Leerzeichen) noch durchgehen. */
// Kurze Namen bekommen keinen Spielraum: Saul/Paul, Elia/Elisa, Josia/Josua sind verschiedene Personen.
function tolerance(len) {
  if (len <= 5) return 0;
  if (len <= 8) return 1;
  if (len <= 12) return 2;
  return 3;
}

const digits = (s) => s.match(/\d+/g) || [];
const letters = (s) => s.replace(/\d+/g, ' ').replace(/\s+/g, '');

/** Passt die (vereinfachte) Eingabe zu einer (vereinfachten) Lösungsvariante? */
function close(guess, cand) {
  if (!guess || !cand) return false;
  if (guess === cand) return true;
  // Zahlen müssen genau stimmen, nur der Text drumherum darf abweichen („38“ ↔ „38 Jahre“, „276 Menschen“ ↔ „276“)
  const dc = digits(cand);
  if (dc.length) {
    if (digits(guess).join(' ') !== dc.join(' ')) return false;
    const lg = letters(guess);
    const lc = letters(cand);
    if (!lg) return true;
    if (!lc) return guess.split(' ').length <= dc.length + 2;
    return editDistance(lg, lc) <= tolerance(lc.length);
  }
  if (digits(guess).length) return false;
  const g = guess.replace(/ /g, '');
  const c = cand.replace(/ /g, '');
  if (isConfusable(g, c)) return false;
  const gw = guess.split(' ');
  const cw = cand.split(' ');
  if (gw.length > 1 && gw.length === cw.length) {
    // Wort für Wort: „verlorene Sohn“ ist nicht „verlorene Schaf“, auch wenn nur wenige Buchstaben anders sind
    const d = gw.map((w, i) => (sameKey(w, cw[i]) || (PREP.has(w) && PREP.has(cw[i])) ? 0 : editDistance(w, cw[i])));
    if (d.every((x, i) => x <= Math.floor(Math.max(gw[i].length, cw[i].length) / 2)) && d.reduce((a, b) => a + b, 0) <= tolerance(c.length)) return true;
  } else if (editDistance(g, c) <= tolerance(c.length)) return true;
  // Lösung steckt als ganze Wörter in der Eingabe („Ich glaube Amos“)
  if (c.length >= 4 && ` ${guess} `.includes(` ${cand} `)) return true;
  // Titel + Name: Eingabe trifft das Hauptwort („Josia“ für „König Josia“)
  const words = cand.split(' ');
  if (words.length === 2 && TITLES.has(words[0]) && !guess.includes(' ') && g.length >= 4) {
    const main = words[1];
    if (!isConfusable(g, main) && main.length >= 4 && editDistance(g, main) <= tolerance(main.length)) return true;
  }
  return false;
}

/** Listen wie „Elifas, Bildad und Zofar“: jedes Teil muss vorkommen, Reihenfolge egal. */
function listMatch(guessRaw, items) {
  const guessItems = String(guessRaw).split(/,|;|\/|\bund\b|&|\+/i).map(simplify).filter(Boolean);
  if (guessItems.length < items.length) return false;
  const left = [...guessItems];
  for (const item of items) {
    const i = left.findIndex((g) => close(g, item));
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return true;
}

/** Hauptteil vor „;“, Gedankenstrich oder „:“ außerhalb von Klammern (dahinter steht meist eine Erklärung). */
function splitHead(raw) {
  let depth = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '(') depth++;
    else if (ch === ')' && depth > 0) depth--;
    else if (depth === 0) {
      if (ch === ';' || ch === ':') return raw.slice(0, i).trim();
      if (/\s/.test(ch) && /^[–—-]\s/.test(raw.slice(i + 1))) return raw.slice(0, i).trim();
    }
  }
  return raw.trim();
}

/** Varianten der Lösung, die als richtig durchgehen. */
function variants(answer) {
  const raw = String(answer ?? '').replace(/[„“”"«»‚‘]/g, '').replace(/…|\.\.\./g, ' ');
  const out = new Set();
  const lists = [];
  const headRaw = splitHead(raw);
  const parens = [...headRaw.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  const main = raw.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  out.add(simplify(main));
  const head = headRaw.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  out.add(simplify(head));
  // Hauptwort vor einer Klammer, wenn danach nichts mehr oder nur eine Orts-/Zusatzangabe folgt („Pnuël (Peniël) am Jabbok“ → „Pnuël“)
  const firstParen = /\([^)]*\)/.exec(headRaw);
  if (firstParen && firstParen.index > 0) {
    const before = headRaw.slice(0, firstParen.index).trim();
    const after = headRaw.slice(firstParen.index + firstParen[0].length).trim();
    if (before && (!after || /^(?:am|im|in|bei|auf|an|vor|zu|aus|mit|unter|über|uber|durch|von|neben|hinter|,)\b/i.test(after))) {
      out.add(simplify(before));
    }
  }
  if (/\bund\b/i.test(head) && head.includes(',')) {
    lists.push(head.split(/,|\bund\b/i).map(simplify).filter(Boolean));
  } else if (/\bund\b/i.test(head)) {
    const items = head.split(/\bund\b/i).map(simplify).filter(Boolean);
    if (items.length > 1 && items.every((it) => it.split(' ').length <= 2)) lists.push(items);
  } else {
    // Beifügung: „Obadja, der Hofmeister Ahabs“ → „Obadja“
    out.add(simplify(head.split(',')[0]));
  }
  for (const alt of head.split(/\boder\b/i)) out.add(simplify(alt));
  // Klammern mit kurzen Zweitnamen im Hauptteil: „Jitro (auch Reguël genannt)“, „Pnuël (Peniël)“, „Elymas (auch Bar-Jesus)“
  for (const p of parens) {
    for (const part of p.split(/,|;|\/|\boder\b/i)) {
      // Andere Übersetzung: „Mardochai (Schlachter: Mordechai)“ → „Mordechai“
      const s = simplify(part.replace(/^\s*(?:Schlachter|Luther)(?:\s*\d{4})?\s*:/i, ''));
      // „(Gleichnis)“ ist nur eine Erklärung, keine eigene Lösung
      if (s && s.split(' ').length <= 3 && !EXPLAIN.has(s)) out.add(s);
    }
  }
  out.delete('');
  // Rohtexte für den Stichwort-Abgleich: Hauptteil und Zweitnamen in Klammern („Schlachter: Die verlorene Drachme“)
  const heads = [head, ...parens.filter((p) => /^\s*(?:Schlachter|Luther)(?:\s*\d{4})?\s*:/i.test(p)).map((p) => p.replace(/^[^:]*:/, ''))];
  return { cands: [...out], lists, heads };
}

// Wörter ohne eigene Aussage für den Stichwort-Abgleich (vereinfacht wie von simplify)
const MINOR = new Set(`
  ich du er sie es wir ihr mich dich sich uns euch mir dir ihm ihn ihnen ihre mein meine sein seine unser
  und oder aber als wie wenn dass auch nur nicht kein keine
  mit von vom zum zur auf aus bei nach vor fur uber unter durch gegen ohne um an am im in ins bis zu
  ist sind war waren wurde wurden werden wird hat hatte haben bin bist seid sei
  gleichnis geschichte gott herr herrn jesus christus
`.trim().split(/\s+/));

// „Die Witwe zu/von Zarpath“: Verhältniswörter dürfen sich unterscheiden
const PREP = new Set(['zu', 'von', 'vom', 'zum', 'zur', 'in', 'im', 'an', 'am', 'bei', 'aus', 'auf', 'nach', 'uber', 'unter', 'vor']);

// Klammerzusätze, die nur erklären und keine eigene Lösung sind („Der verlorene Sohn (Gleichnis)“)
const EXPLAIN = new Set(['gleichnis', 'geschichte', 'wunder', 'bild', 'zitat']);

// Wörter, die in Titeln dasselbe meinen („Salz der Welt“ ↔ „Salz der Erde“), vereinfacht wie von simplify
const SAME_MEANING = [
  ['welt', 'erde'], ['himmelreich', 'reich', 'himmel'], ['schaf', 'lamm'], ['sohn', 'kind'], ['knecht', 'diener'],
  ['groschen', 'drachme', 'munze', 'silberling'], ['zentner', 'talent', 'pfund'], ['samann', 'saemann', 'bauer'],
  ['weinberg', 'weingarten'], ['jungfrau', 'brautjungfer'], ['fels', 'stein'], ['feigenbaum', 'baum'],
];
const sameMeaning = (a, b) => SAME_MEANING.some((g) => g.some((x) => sameKey(a, x)) && g.some((x) => sameKey(b, x)));

/** Gleiches Wort bis auf Tippfehler oder Endung („Salzes“/„Salz“, „Felsen“/„Fels“)? */
function sameKey(a, b) {
  if (a === b) return true;
  if (/\d/.test(a) || /\d/.test(b) || isConfusable(a, b)) return false;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  if (s.length >= 4 && l.startsWith(s) && /^(?:e|n|s|en|er|es|em|ern|ens)$/.test(l.slice(s.length))) return true;
  return editDistance(a, b) <= tolerance(Math.max(a.length, b.length));
}

/**
 * Stichwort-Abgleich für längere Lösungen wie Gleichnis- oder Geschichtentitel: Es reicht, wenn die Hälfte
 * der Hauptwörter (groß geschrieben) getroffen ist – „Ihr seid das Salz der Welt“ passt zu „Vom Salz der Erde“,
 * „Das verlorene Schaf“ aber nicht zu „Der verlorene Sohn“. Namenslisten („Kain und Abel“) bleiben streng.
 */
function keywordMatch(raw, guess) {
  const text = raw.replace(/\([^)]*\)/g, ' ');
  if (simplify(text).split(' ').length < 3) return false;
  const keys = [...new Set(
    (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [])
      .filter((w) => /^\p{Lu}/u.test(w))
      .map((w) => simplify(w).replace(/ /g, ''))
      .filter((w) => w && !MINOR.has(w)),
  )];
  if (keys.length < 2) return false;
  const words = guess.split(' ').filter((w) => !MINOR.has(w));
  const hits = keys.filter((k) => words.some((w) => sameKey(w, k))).length;
  const missed = keys.filter((k) => !words.some((w) => sameKey(w, k)));
  const extra = words.filter((w) => !keys.some((k) => sameKey(w, k)));
  // Mindestens die Hälfte der Hauptwörter getroffen und mehr als ein einzelnes Wort („Babel“ allein ist nicht
  // „Der Turmbau zu Babel“). Fremde Wörter nur, wenn sie ein fehlendes Hauptwort gleicher Bedeutung ersetzen –
  // „Salz der Welt“ passt zu „Salz der Erde“, „Daniel im Feuerofen“ aber nicht zu „Daniel in der Löwengrube“.
  return words.length >= 2 && hits >= Math.ceil(keys.length / 2)
    && extra.every((w) => missed.some((k) => sameMeaning(w, k)));
}

/**
 * Passt eine eingetippte Antwort zur Lösung (mit Tippfehlern, Umlauten, Groß-/Kleinschreibung)?
 * keywords: zusätzlich Stichwort-Abgleich für Titel (Emoji-Geschichten, Gleichnisse).
 */
export function answerMatches(answer, guess, { keywords = false } = {}) {
  const g = simplify(guess);
  if (!g) return false;
  const { cands, lists, heads } = variants(answer);
  if (cands.some((c) => close(g, c)) || lists.some((items) => listMatch(guess, items))) return true;
  // Stichworte nur bei Titeln/Wendungen, nicht bei Zahlen oder Aufzählungen
  if (!keywords || lists.length || digits(heads.join(' ')).length) return false;
  return heads.some((h) => keywordMatch(h, g));
}
