// Prüft die mitgelieferten Vorlagen: Format, Medien vorhanden, Plausibilität.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeQuiz, collectMedia, validateQuiz } from '../src/shared/model.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates');
let failed = false;
for (const dir of fs.readdirSync(root).filter((d) => fs.statSync(path.join(root, d)).isDirectory())) {
  const quiz = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(root, dir, 'quiz.json'), 'utf8')));
  const missing = collectMedia(quiz).filter((f) => !fs.existsSync(path.join(root, dir, f)));
  const counts = quiz.categories.map((c) => `${c.name}: ${c.questions.length}`).join(', ');
  console.log(`✔ ${dir}: ${quiz.title} – ${counts}`);
  if (missing.length) {
    failed = true;
    console.log(`  ✘ fehlende Medien: ${missing.join(', ')}`);
  }
  const problems = validateQuiz(quiz);
  if (problems.length) {
    failed = true;
    for (const p of problems) console.log(`  ✘ ${p}`);
  }
}
process.exit(failed ? 1 : 0);
