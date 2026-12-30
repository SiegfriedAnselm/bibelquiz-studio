// Rechnet MIDI-Dateien in WAV um – derselbe Klang wie beim Hochladen im Editor.
// Aufruf: node scripts/midi-zu-wav.mjs <Zielordner> <datei.mid> [weitere.mid …]
import fs from 'node:fs';
import path from 'node:path';
import { midiToWav } from '../src/shared/midi.js';

const [outDir, ...files] = process.argv.slice(2);
if (!outDir || !files.length) {
  console.error('Aufruf: node scripts/midi-zu-wav.mjs <Zielordner> <datei.mid> …');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });
let failed = 0;
for (const file of files) {
  try {
    const wav = midiToWav(fs.readFileSync(file));
    const target = path.join(outDir, `${path.basename(file).replace(/\.[^.]*$/, '')}.wav`);
    fs.writeFileSync(target, wav);
    console.log(`${target} (${Math.round((wav.length - 44) / 44100)} s)`);
  } catch (err) {
    failed++;
    console.error(`${file}: ${err.message}`);
  }
}
process.exitCode = failed ? 1 : 0;
