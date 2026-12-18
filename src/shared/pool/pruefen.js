// Inhaltliche Prüfungen für Pool-Fragen (Sigis Regeln, 18.12.2026). Läuft in Node (Tests, scripts/pruefe-entweder-oder.mjs).
//
// Entweder-Oder darf sich nicht durch die Form verraten („Metagaming“):
//  - Zahlen: die richtige ist nicht die einzige „krumme“ Zahl zwischen runden (40, 60, 70 … und 84)
//  - nur die richtige Möglichkeit hat eine Klammer
//  - die richtige Möglichkeit ist viel länger als alle anderen

const UNITS = { ein: 1, eins: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9 };
const TEENS = { zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19 };
const TENS = { zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };

/** Zahl unter 100 als Wort („vierundachtzig“) – oder null. */
function below100(w) {
  if (w === '') return 0;
  if (w in TEENS) return TEENS[w];
  if (w in TENS) return TENS[w];
  if (w in UNITS) return UNITS[w];
  const m = w.match(/^(ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun)und(zwanzig|dreißig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig)$/);
  return m ? UNITS[m[1]] + TENS[m[2]] : null;
}
function below1000(w) {
  const i = w.indexOf('hundert');
  if (i < 0) return below100(w);
  const head = w.slice(0, i);
  const h = head === '' ? 1 : UNITS[head];
  const rest = below100(w.slice(i + 7));
  return h && rest !== null ? h * 100 + rest : null;
}
/** Deutsches Zahlwort („hundertsiebenundachtzig“, „dreitausend“) als Zahl – oder null. */
export function wordNumber(word) {
  const w = String(word).toLowerCase();
  const i = w.indexOf('tausend');
  if (i < 0) return below1000(w);
  const head = w.slice(0, i);
  const t = head === '' ? 1 : below1000(head);
  const rest = below1000(w.slice(i + 7));
  return t && rest !== null ? t * 1000 + rest : null;
}

/** Erste Zahl in einer Möglichkeit (Ziffern oder Zahlwort) – oder null. */
export function optionNumber(text) {
  const s = String(text).replace(/\([^)]*\)/g, ' ');
  const d = s.match(/\d[\d.]*/);
  if (d) return Number(d[0].replace(/\./g, ''));
  for (const w of s.toLowerCase().split(/[^\p{L}]+/u)) {
    if (w.length < 3 || ['ein', 'eine', 'einen', 'einem', 'einer'].includes(w)) continue;
    const n = wordNumber(w);
    if (n !== null && n > 0) return n;
  }
  return null;
}

/** „Rund“ im Sinn von „sieht ausgedacht aus“: Vielfache von 10 (ab 20) bzw. 100/1000. */
const round = (n) => (n >= 20 && n % 10 === 0);

/** Verräterische Muster einer Entweder-Oder-Frage – leere Liste = in Ordnung. */
export function choiceTells(q) {
  const opts = (q.choice?.options || []).map((o) => String(o || '').trim()).filter(Boolean);
  const right = opts[q.choice?.correct ?? 0];
  if (!right || opts.length < 3) return [];
  const others = opts.filter((o) => o !== right);
  const tells = [];
  const nums = opts.map(optionNumber);
  if (nums.every((n) => n !== null)) {
    const r = nums[opts.indexOf(right)];
    const otherNums = nums.filter((_, i) => opts[i] !== right);
    if (!round(r) && r > 12 && otherNums.every(round)) tells.push(`nur die richtige Zahl ist „krumm“ (${r} zwischen ${otherNums.join(', ')})`);
    if (round(r) && r >= 20 && otherNums.every((n) => !round(n))) tells.push(`nur die richtige Zahl ist rund (${r})`);
  }
  if (/\(/.test(right) && others.every((o) => !/\(/.test(o))) tells.push('nur die richtige Möglichkeit hat eine Klammer');
  const longest = Math.max(...others.map((o) => o.length));
  if (right.length > 1.6 * longest && right.length - longest > 15) tells.push('die richtige Möglichkeit ist viel länger als die anderen');
  return tells;
}
