// Prüft Fragen im Fragenpool gegen die eingebaute Lutherbibel 1912:
//  - Ist die Bibelstelle lesbar und in der Bibel vorhanden?
//  - Kommt mindestens ein Stichwort der Antwort (beim Schätzen: die Zahl) im Text der Stelle vor?
// Nicht geprüft: Blitzrunden (keine gemeinsame Stelle) und Lieder ohne Bibelstelle (Quelle ist Liederbuch bzw. Aufnahme);
// beim Ohrwurm mit Bonusvers wird die Bonus-Antwort geprüft.
// Aufruf:  node scripts/pruefe-pool.mjs            (nur Kategorie-Fragen aus kategorien.js)
//          node scripts/pruefe-pool.mjs extra      (nur extra.js)   ·   … alle   (ganzer Pool)
//          node scripts/pruefe-pool.mjs kat -v     (zusätzlich den Bibeltext jeder Frage ausgeben)
// Das Ergebnis ist ein Hinweis für die Pflege, kein Test: Umschreibungen („Vier Tage“) findet es nicht immer.
import { POOL } from '../src/shared/pool/index.js';
import { passageText, hasPassage } from '../src/shared/bible.js';
import bible from '../src/shared/bibel/luther1912.js';

const which = process.argv.slice(2).find((a) => !a.startsWith('-')) || 'kat';
const verbose = process.argv.includes('-v');
const entries = POOL.filter((e) => which === 'alle' || e.id.startsWith(`${which}/`));

const norm = (w) => w.toLowerCase().replace(/ß/g, 'ss').replace(/[äöü]/g, (c) => ({ ä: 'a', ö: 'o', ü: 'u' })[c]).replace(/th/g, 't').replace(/[^\p{L}\p{N}]/gu, '');
const STOP = new Set(['der', 'die', 'das', 'und', 'ein', 'eine', 'einen', 'einem', 'einer', 'den', 'dem', 'des', 'mit', 'von', 'auf', 'für', 'fur', 'nach', 'sein', 'seine', 'seinen', 'ihre', 'ihren', 'also', 'etwa', 'jahre', 'tage', 'nicht', 'sich', 'wie', 'zum', 'zur', 'aus', 'bis', 'ihn', 'ihm', 'oder', 'als', 'auch']);
const words = (s) => String(s).split(/[\s,;.:!?„“”"()–—/-]+/).map(norm).filter((w) => w.length >= 3 && !STOP.has(w));
/** Gleich bis auf alte Schreibweise: gleicher Anfang (mind. 4 Zeichen bzw. ganzes kurzes Wort). */
const like = (a, b) => {
  if (a === b) return true;
  const n = Math.min(a.length, b.length, 6);
  return n >= 4 && a.slice(0, n) === b.slice(0, n);
};

/** Text der Stelle, mit drei Versen Umfeld davor und danach (Namen stehen oft einen Vers früher). */
function text(ref) {
  return passageText(bible, ref, 60, { before: 3, after: 3 }).flatMap((p) => p.verses.map((v) => v.text)).join(' ');
}

/** Zahl als Wort wie in Luther 1912 („hundertfünfundsiebzig“) – ohne „und“/Leerzeichen verglichen. */
const ONES = ['', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf',
  'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
function numberWord(n) {
  if (n >= 1000) return `${n >= 2000 ? numberWord(Math.floor(n / 1000)) : ''}tausend${numberWord(n % 1000)}`;
  if (n >= 100) return `${ONES[Math.floor(n / 100)]}hundert${numberWord(n % 100)}`;
  if (n >= 20) return `${n % 10 ? `${ONES[n % 10]}` : ''}${TENS[Math.floor(n / 10)]}`;
  return ONES[n];
}
/** Alles zusammengeschrieben, Umlaute wie in norm() – für die Suche über Wortgrenzen (Bath-Seba). */
const squash = (s) => norm(String(s).replace(/\s+/g, ''));
/** Für Zahlwörter zusätzlich ohne „und“ („hundert und dreiundfünfzig“ ↔ „hundertdreiundfünfzig“). */
const squashNum = (s) => squash(s).replace(/und/g, '');

function found(answer, t) {
  const tw = words(t);
  const aw = words(answer);
  if (!aw.length) return true; // nur Zahlen o. Ä.
  return aw.some((w) => tw.some((x) => like(w, x)) || (w.length >= 4 && squash(t).includes(squash(w)))) || (String(answer).match(/\d+/g) || []).some((d) => t.includes(d));
}

let bad = 0;
for (const e of entries) {
  const q = e.q;
  const ref = q.reference || '';
  const problems = [];
  if (q.type === 'blitz') continue; // Blitzrunden haben keine gemeinsame Bibelstelle
  if ((q.type === 'audio' || e.kind === 'lied') && !hasPassage(ref)) continue; // Lieder: Quelle ist das Liederbuch bzw. die Aufnahme
  if (!hasPassage(ref)) problems.push(`Stelle nicht lesbar: „${ref}“`);
  const t = text(ref);
  if (hasPassage(ref) && !t) problems.push(`Stelle nicht in der Bibel gefunden: „${ref}“`);
  if (t) {
    {
      const answer = q.type === 'choice' ? q.choice.options[q.choice.correct] : q.type === 'audio' ? (q.bonus?.answer || '') : q.answer;
      const num = q.type === 'estimate' ? Number(q.estimate.value) : NaN;
      if (num > 0) {
        const asWords = Number.isInteger(num) ? [numberWord(num), numberWord(num).replace(/^ein(hundert|tausend)/, '$1')] : []; // 2,5 → nur als Ziffer gesucht
        if (!t.includes(String(num)) && !asWords.some((w) => squashNum(t).includes(squashNum(w)))) problems.push(`Zahl ${num} nicht im Text`);
      } else if (!found(answer, t) && (q.type === 'audio' || !found(q.answer, t))) problems.push(`Antwort-Stichwort nicht im Text: „${q.answer}“`);
    }
  }
  if (problems.length || verbose) {
    if (problems.length) bad++;
    console.log(`${problems.length ? '✗' : '✓'} ${e.id}  ${q.prompt || ''}`);
    for (const p of problems) console.log(`    ${p}`);
    if (verbose || problems.length) console.log(`    ${ref}: ${t.slice(0, 400)}${t.length > 400 ? ' …' : ''}`);
  }
}
console.log(`\n${entries.length} Fragen geprüft, ${bad} mit Hinweisen.`);
