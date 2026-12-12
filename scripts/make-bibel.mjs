// Wandelt eine SoftProjector-Bibel (.spb, Tabulator-Text) in ein JS-Modul für das Quellen-Overlay um.
// node scripts/make-bibel.mjs "<pfad>/German Luther 1912.spb" src/shared/bibel/luther1912.js "Lutherbibel 1912"
// Nur gemeinfreie Übersetzungen verwenden (Luther 1912, Elberfelder 1905) – das Repository ist öffentlich.
import fs from 'node:fs';

const [src, out, name] = process.argv.slice(2);
// Die Datei zählt Verse wie die englische King-James-Bibel. Wo Luther anders zählt, steht die
// Luther-Stelle vorn im Text („4:14 Aber nun …“) – manchmal bei jedem Vers, manchmal nur beim ersten.
// Daraus wird hier die Luther-Zählung: markierte Verse an ihre Stelle, die übrigen Verse eines Kapitels rücken nach.
const books = [];
const raw = []; // [buch, kapitel, vers, text, lutherKapitel|null, lutherVers|null]
for (const line of fs.readFileSync(src, 'utf8').split(/\r?\n/)) {
  const f = line.split('\t');
  if (/^B\d{3}C\d{3}V\d{3}$/.test(f[0]) && f.length >= 5) {
    const [b, c, v] = f.slice(1, 4).map(Number);
    let text = f.slice(4).join(' ').replace(/\{~?\}|\(-\)/g, ' ').replace(/\s+/g, ' ').trim();
    const m = /^(\d+):(\d+) (.*)$/.exec(text);
    if (m) text = m[3];
    raw.push([b, c, v, text, m ? Number(m[1]) : null, m ? Number(m[2]) : null]);
  } else if (/^\d+$/.test(f[0]) && f.length === 3) {
    books[Number(f[0]) - 1] = { name: f[1], chapters: [] };
  }
}
const k = new Map(); // "b:c" → markierte Verse dieses Kapitels, die zu einem früheren Luther-Kapitel gehören
const j = new Map(); // "b:c" → Verse am Ende des Vorkapitels, die laut Markierung schon zu c gehören
for (const [b, c, , , lc] of raw) {
  if (lc !== null && lc < c) k.set(`${b}:${c}`, (k.get(`${b}:${c}`) || 0) + 1);
  if (lc !== null && lc > c) j.set(`${b}:${lc}`, (j.get(`${b}:${lc}`) || 0) + 1);
}
const put = (b, c, v, text, explicit) => {
  const ch = (books[b - 1].chapters[c - 1] ||= []);
  if (v < 1) return;
  if (explicit || ch[v - 1] === undefined) ch[v - 1] = text;
};
for (const [b, c, v, text, lc, lv] of raw) {
  if (lc !== null) put(b, lc, lv, text, true);
  else put(b, c, v - (k.get(`${b}:${c}`) || 0) + (j.get(`${b}:${c}`) || 0), text, false);
}
if (books.length !== 66) throw new Error(`${books.length} Bücher statt 66`);
const data = { name, books: books.map((b) => [b.name, b.chapters.map((c) => Array.from(c, (v) => v || ''))]) };
fs.writeFileSync(out, `// Erzeugt mit scripts/make-bibel.mjs – nicht von Hand ändern. Gemeinfrei.\nexport default ${JSON.stringify(data)};\n`);
console.log(out, (fs.statSync(out).size / 1e6).toFixed(1), 'MB');
