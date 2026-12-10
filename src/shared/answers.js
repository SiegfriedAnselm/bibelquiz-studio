// Toleranter Abgleich eingetippter Antworten mit der Lösung.
// Ergebnis ist nur ein Vorschlag: Die Moderation kreuzt passende Antworten vorab an und kann alles ändern.

const FILLER = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines',
  'etwa', 'ca', 'circa', 'ungefahr', 'rund', 'auch', 'genannt']);

/** Text vereinfachen: klein, ohne Akzente/Umlaute/Satzzeichen, ohne Füllwörter. */
export function simplify(text) {
  const words = String(text ?? '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
    // Schreibweisen aus anderen Übersetzungen: Eliphas/Elifas, Jethro/Jetro, Caleb/Kaleb, Nehemiah/Nehemia
    .replace(/ph/g, 'f').replace(/th/g, 't').replace(/ck/g, 'k').replace(/c(?=[aouklr])/g, 'k').replace(/y/g, 'i').replace(/h\b/g, '')
    .replace(/(\d)[.,'’](?=\d{3}\b)/g, '$1')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w && !FILLER.has(w));
  return words.join(' ');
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
  // Zahlen müssen genau stimmen, nur der Text drumherum darf abweichen („38“ passt zu „38 Jahre“)
  const dc = digits(cand);
  if (dc.length) {
    if (digits(guess).join(' ') !== dc.join(' ')) return false;
    const lg = letters(guess);
    return !lg || editDistance(lg, letters(cand)) <= tolerance(letters(cand).length);
  }
  if (digits(guess).length) return false;
  const g = guess.replace(/ /g, '');
  const c = cand.replace(/ /g, '');
  if (editDistance(g, c) <= tolerance(c.length)) return true;
  // Lösung steckt als ganze Wörter in der Eingabe („Ich glaube Amos“)
  if (c.length >= 4 && ` ${guess} `.includes(` ${cand} `)) return true;
  // Kurze Lösung aus zwei Wörtern, Eingabe trifft das Hauptwort („Josia“ für „König Josia“)
  const words = cand.split(' ');
  if (words.length === 2 && !guess.includes(' ') && g.length >= 4) {
    const main = words[1];
    if (main.length >= 4 && editDistance(g, main) <= tolerance(main.length)) return true;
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

/** Varianten der Lösung, die als richtig durchgehen. */
function variants(answer) {
  const raw = String(answer ?? '').replace(/[„“”"«»‚‘]/g, '').replace(/…|\.\.\./g, ' ');
  const out = new Set();
  const lists = [];
  const parens = [...raw.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]);
  const main = raw.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  out.add(simplify(main));
  // Hauptteil vor „;“ oder Gedankenstrich (dahinter steht meist eine Erklärung)
  const head = main.split(/;|\s[–—-]\s|:/)[0];
  out.add(simplify(head));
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
  // Klammern mit kurzen Zweitnamen: „Jitro (auch Reguël genannt)“, „Pnuël (Peniël)“
  for (const p of parens) {
    for (const part of p.split(/,|;|\/|\boder\b/i)) {
      const s = simplify(part);
      if (s && s.split(' ').length <= 3) out.add(s);
    }
  }
  out.delete('');
  return { cands: [...out], lists };
}

/** Passt eine eingetippte Antwort zur Lösung (mit Tippfehlern, Umlauten, Groß-/Kleinschreibung)? */
export function answerMatches(answer, guess) {
  const g = simplify(guess);
  if (!g) return false;
  const { cands, lists } = variants(answer);
  return cands.some((c) => close(g, c)) || lists.some((items) => listMatch(guess, items));
}
