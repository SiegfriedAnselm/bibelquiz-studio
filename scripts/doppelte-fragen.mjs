// Sucht im Fragenpool nach Fragen, die sich zu ähnlich sind – auch wenn sie anders formuliert sind.
// npm test findet nur wörtlich gleiche Antworten innerhalb einer Art; dieses Skript findet zusätzlich:
//  - gleiche Antwort (ohne Klammerzusatz) zur selben Stelle oder bei ähnlicher Frage, auch über Arten hinweg
//  - gleiche Bibelstelle und ähnliche Antwort
//  - sehr ähnliche Frage oder Hinweise
// Aufruf:  node scripts/doppelte-fragen.mjs           (alle Paare)
//          node scripts/doppelte-fragen.mjs claude    (nur Paare, an denen eine Frage aus claude.js beteiligt ist; ebenso kat, extra …)
// Das Ergebnis ist ein Hinweis: jedes Paar ansehen und entscheiden, ob es wirklich dieselbe Frage ist.
import { POOL } from '../src/shared/pool/index.js';
import { hasPassage } from '../src/shared/bible.js';

const only = process.argv[2];
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
const core = (s) => norm(String(s ?? '').replace(/\([^)]*\)/g, '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const STOP = new Set(['der', 'die', 'das', 'und', 'ein', 'eine', 'einen', 'einem', 'einer', 'den', 'dem', 'des', 'mit', 'von', 'auf', 'fur', 'nach',
  'sein', 'seine', 'seinen', 'ihre', 'ihren', 'nicht', 'sich', 'wie', 'zum', 'zur', 'aus', 'bis', 'ihn', 'ihm', 'oder', 'als', 'auch', 'welche', 'welcher',
  'welches', 'welchen', 'wer', 'was', 'wie', 'viele', 'hiess', 'hat', 'war', 'wurde', 'er', 'sie', 'es', 'in', 'im', 'an', 'am', 'zu', 'bei', 'so', 'da',
  'dass', 'ich', 'mal', 'genau', 'dazu', 'oft', 'kommt', 'wort', 'bibel', 'steht', 'jahre', 'mir', 'mich', 'du', 'dir', 'dich', 'bin', 'ist', 'wo', 'wann', 'warum', 'hatte', 'jesus', 'gott', 'herr', 'herrn']);
const words = (s) => new Set(core(s).split(' ').filter((w) => w.length >= 3 && !STOP.has(w)));
const overlap = (a, b) => {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n / Math.min(a.size, b.size);
};
/** Erstes Buch + Kapitel der Stelle („1. Samuel 25,18“ → „1 samuel 25“). */
const refKey = (ref) => { const m = norm(ref).match(/^([1-5]\.?\s*)?([\p{L}]+)\s*(\d+)/u); return m ? `${m[1] ? m[1][0] : ''}${m[2]} ${m[3]}` : ''; };

const items = POOL.filter((e) => e.q.type !== 'blitz').map((e) => {
  const q = e.q;
  const answer = q.type === 'choice' ? q.choice.options[q.choice.correct] : q.answer;
  return { e, answer: core(answer), aw: words(answer), pw: words([q.prompt === 'Wer bin ich?' || /^Welche[sr]? (Ort|Geschichte|Gleichnis|Lied)/.test(q.prompt || '') ? '' : q.prompt, ...(q.hints || [])].join(' ')), ref: hasPassage(q.reference) ? refKey(q.reference) : '' };
});

let count = 0;
for (let i = 0; i < items.length; i++) {
  for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j];
    if (only && !a.e.id.startsWith(`${only}/`) && !b.e.id.startsWith(`${only}/`)) continue;
    if (a.e.kind === 'lied' || a.e.kind === 'ohrwurm' || b.e.kind === 'lied' || b.e.kind === 'ohrwurm') continue;
    const why = [];
    const sameAnswer = a.answer && a.answer === b.answer;
    const similarAnswer = overlap(a.aw, b.aw) >= 0.8 && Math.min(a.aw.size, b.aw.size) >= 1;
    const sameRef = a.ref && a.ref === b.ref;
    const similarPrompt = overlap(a.pw, b.pw) >= 0.6 && Math.min(a.pw.size, b.pw.size) >= 3;
    if (sameAnswer && (sameRef || similarPrompt)) why.push('gleiche Antwort');
    else if (sameRef && similarAnswer) why.push('gleiche Stelle, ähnliche Antwort');
    else if (similarPrompt && (similarAnswer || sameRef)) why.push('ähnliche Frage');
    if (!why.length) continue;
    count++;
    const show = (x) => `${x.e.id} [${x.e.kind}] ${x.e.q.prompt || ''} → ${x.e.q.answer || x.e.q.choice?.options?.[0] || ''} (${x.e.q.reference || ''})`;
    console.log(`? ${why.join(', ')}\n    ${show(a)}\n    ${show(b)}`);
  }
}
console.log(count ? `${count} verdächtige Paare – bitte ansehen.` : 'Keine verdächtigen Paare gefunden.');
