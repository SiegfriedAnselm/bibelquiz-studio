// Erzeugt den Grundstock des Fragenpools aus den Vorlagen: node scripts/make-pool.mjs
// Schreibt src/shared/pool/seed.js (nicht von Hand ändern). Eigene neue Fragen gehören nach src/shared/pool/extra.js.
//
// Nach jeder Änderung an einer Vorlage dieses Skript neu laufen lassen – npm test meldet, wenn seed.js veraltet ist.
// Fragen mit Bild/Audio/Noten und Blitzrunden kommen nicht in den Pool (Medien liegen nur in der Vorlage).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SEED_FILE = path.join(root, 'src', 'shared', 'pool', 'seed.js');

// Welche Vorlagen-Frage gehört zu welchen Themen (Schlüssel: Vorlage/Fragen-ID).
// Themen-IDs siehe TOPICS in src/shared/pool/index.js. Fragen ohne Eintrag landen nur unter „Querbeet“.
export const TAGS = {
  'beispielquiz/q_wi1': 'bibelkunde',
  'beispielquiz/q_wi2': 'koenige',
  'beispielquiz/q_wi3': 'propheten wunder',
  'beispielquiz/q_wi_k1': 'jesus',
  'beispielquiz/q_wi_k2': 'mose wunder',
  'beispielquiz/q_em1': 'koenige',
  'beispielquiz/q_em2': 'propheten',
  'beispielquiz/q_em3': 'propheten wunder',
  'beispielquiz/q_em_k1': 'schoepfung',
  'beispielquiz/q_de2': 'jesus wunder',
  'beispielquiz/q_sc1': 'bibelkunde',
  'beispielquiz/q_sc2': 'schoepfung',
  'beispielquiz/q_sc3': 'bibelkunde',

  'profiquiz/pq_001': 'mose richter',
  'profiquiz/pq_002': 'propheten',
  'profiquiz/pq_003': 'koenige',
  'profiquiz/pq_004': 'paulus',
  'profiquiz/pq_005': 'paulus wunder',
  'profiquiz/pq_006': 'paulus',
  'profiquiz/pq_007': 'propheten koenige',
  'profiquiz/pq_008': 'koenige',
  'profiquiz/pq_009': 'propheten',
  'profiquiz/pq_010': 'koenige frauen',
  'profiquiz/pq_011': 'lieder',
  'profiquiz/pq_012': 'lieder',
  'profiquiz/pq_013': 'lieder',
  'profiquiz/pq_014': 'lieder ostern',
  'profiquiz/pq_015': 'lieder',
  'profiquiz/pq_016': 'paulus',
  'profiquiz/pq_017': 'propheten wunder',
  'profiquiz/pq_018': 'koenige',
  'profiquiz/pq_019': 'vaeter frauen',
  'profiquiz/pq_020': 'richter',
  'profiquiz/pq_021': 'jesus wunder',
  'profiquiz/pq_022': 'paulus',
  'profiquiz/pq_023': 'jesus wunder',
  'profiquiz/pq_024': 'ostern',
  'profiquiz/pq_025': 'paulus',
  'profiquiz/pq_026': 'mose',
  'profiquiz/pq_027': 'paulus',
  'profiquiz/pq_028': 'vaeter',
  'profiquiz/pq_029': 'koenige',
  'profiquiz/pq_030': 'koenige',
  'profiquiz/pq_031': 'propheten bibelkunde',
  'profiquiz/pq_032': 'jesus',
  'profiquiz/pq_033': 'bibelkunde',
  'profiquiz/pq_034': 'bibelkunde',
  'profiquiz/pq_035': 'paulus',

  'weihnachtsquiz/q_001': 'weihnachten',
  'weihnachtsquiz/q_002': 'weihnachten',
  'weihnachtsquiz/q_003': 'weihnachten',
  'weihnachtsquiz/q_004': 'weihnachten propheten',
  'weihnachtsquiz/q_005': 'weihnachten',
  'weihnachtsquiz/q_006': 'weihnachten',
  'weihnachtsquiz/q_007': 'weihnachten',
  'weihnachtsquiz/q_008': 'weihnachten lieder',
  'weihnachtsquiz/q_009': 'weihnachten lieder',
  'weihnachtsquiz/q_010': 'weihnachten lieder',
  'weihnachtsquiz/q_011': 'weihnachten lieder',
  'weihnachtsquiz/q_012': 'weihnachten lieder',
  'weihnachtsquiz/q_013': 'weihnachten lieder',
  'weihnachtsquiz/q_014': 'weihnachten lieder',
  'weihnachtsquiz/q_e01': 'propheten',
  'weihnachtsquiz/q_e02': 'schoepfung',
  'weihnachtsquiz/q_e03': 'weihnachten',
  'weihnachtsquiz/q_e04': 'mose',
  'weihnachtsquiz/q_e05': 'mose',
  'weihnachtsquiz/q_e06': 'mose',
  'weihnachtsquiz/q_e07': 'propheten',
  'weihnachtsquiz/q_022': 'mose',
  'weihnachtsquiz/q_023': 'propheten',
  'weihnachtsquiz/q_024': 'richter',
  'weihnachtsquiz/q_025': 'bibelkunde',
  'weihnachtsquiz/q_026': 'koenige propheten wunder',
  'weihnachtsquiz/q_027': 'propheten',
  'weihnachtsquiz/q_028': 'mose',
  'weihnachtsquiz/q_029': 'mose richter',
  'weihnachtsquiz/q_030': 'paulus',
  'weihnachtsquiz/q_031': 'propheten',
  'weihnachtsquiz/q_032': 'koenige frauen',
  'weihnachtsquiz/q_033': 'koenige',
  'weihnachtsquiz/q_034': 'vaeter frauen',
  'weihnachtsquiz/q_035': 'koenige',
  'weihnachtsquiz/q_036': 'schoepfung',
  'weihnachtsquiz/q_037': 'jesus wunder',
  'weihnachtsquiz/q_038': 'jesus',
  'weihnachtsquiz/q_039': 'paulus wunder',
  'weihnachtsquiz/q_040': 'mose',
  'weihnachtsquiz/q_041': 'jesus',
  'weihnachtsquiz/q_042': 'jesus',
  'weihnachtsquiz/q_043': 'bibelkunde',
  'weihnachtsquiz/q_044': 'weihnachten bibelkunde',
  'weihnachtsquiz/q_045': 'bibelkunde',
  'weihnachtsquiz/q_046': 'bibelkunde',
  'weihnachtsquiz/q_047': 'bibelkunde',
  'weihnachtsquiz/q_048': 'weihnachten',
  'weihnachtsquiz/q_049': 'weihnachten',
};

/** Art der Kategorie (siehe KINDS in src/shared/pool/index.js) aus Fragetyp und Kategoriename der Vorlage. */
function kindOf(q, catName) {
  if (q.type === 'estimate') return 'schaetzen';
  if (q.type === 'choice') return 'choice';
  if (q.type === 'emoji') return 'emoji';
  if (q.type === 'reveal') return /lied/i.test(catName) || /lied/i.test(q.prompt || '') ? 'lied' : 'werbinich';
  return 'wissen';
}

const KEEP = ['type', 'prompt', 'answer', 'reference', 'bonus', 'hints', 'notes', 'othersCanAnswer', 'extraHints',
  'estimate', 'choice', 'passage', 'marks', 'phoneMode'];

const hasMedia = (q) => q.image || q.audio?.file || q.song?.file || q.sheet || (q.sheetPages || []).length;

/** Liest alle Vorlagen und liefert die Pool-Einträge (ohne Medien- und Blitzfragen). */
export function buildSeed() {
  const names = JSON.parse(fs.readFileSync(path.join(root, 'templates', 'index.json'), 'utf8'));
  const entries = [];
  for (const name of names) {
    const quiz = JSON.parse(fs.readFileSync(path.join(root, 'templates', name, 'quiz.json'), 'utf8'));
    for (const cat of quiz.categories) {
      const lists = [[cat.questions || [], false], [cat.kidsQuestions || [], true]];
      for (const [list, kids] of lists) {
        for (const q of list) {
          if (q.type === 'blitz' || q.type === 'audio' || hasMedia(q)) continue;
          const key = `${name}/${q.id}`;
          const question = {};
          for (const k of KEEP) {
            const v = q[k];
            if (v == null || v === '' || v === false || (Array.isArray(v) && !v.length)) continue;
            if (k === 'phoneMode' && v === 'auto') continue;
            question[k] = v;
          }
          const level = q.type === 'choice' ? 3 : Math.min(5, Math.max(1, Math.round((Number(q.points) || 100) / 100)));
          entries.push({
            id: key,
            kind: kindOf(q, cat.name),
            level,
            ...(kids ? { kids: true } : {}),
            tags: (TAGS[key] || '').split(/\s+/).filter(Boolean),
            q: question,
          });
        }
      }
    }
  }
  return entries;
}

export function seedSource(entries = buildSeed()) {
  return '// Automatisch erzeugt von scripts/make-pool.mjs aus den Vorlagen – nicht von Hand ändern.\n' +
    '// Neue Fragen gehören nach extra.js; Themen der Vorlagen-Fragen stehen in scripts/make-pool.mjs (TAGS).\n' +
    `export default ${JSON.stringify(entries, null, 1)};\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const entries = buildSeed();
  fs.mkdirSync(path.dirname(SEED_FILE), { recursive: true });
  fs.writeFileSync(SEED_FILE, seedSource(entries));
  const untagged = entries.filter((e) => !e.tags.length).map((e) => e.id);
  console.log(`✔ ${entries.length} Fragen nach ${path.relative(root, SEED_FILE)} geschrieben.`);
  if (untagged.length) console.log(`  Ohne Thema (nur Querbeet): ${untagged.join(', ')}`);
}
