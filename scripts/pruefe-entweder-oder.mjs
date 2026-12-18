// Listet Entweder-Oder-Fragen im Pool, die sich durch ihre Form verraten (siehe src/shared/pool/pruefen.js).
// Aufruf: node scripts/pruefe-entweder-oder.mjs
import { POOL } from '../src/shared/pool/index.js';
import { choiceTells } from '../src/shared/pool/pruefen.js';

let n = 0;
for (const e of POOL) {
  if (e.q.type !== 'choice') continue;
  const tells = choiceTells(e.q);
  if (!tells.length) continue;
  n++;
  console.log(`${e.id}${e.kids ? ' (Kinder)' : ''}: ${e.q.prompt}`);
  console.log(`   ${e.q.choice.options.join(' | ')}`);
  for (const t of tells) console.log(`   ✘ ${t}`);
}
console.log(n ? `\n${n} Fragen verraten sich.` : 'Keine Entweder-Oder-Frage verrät sich.');
