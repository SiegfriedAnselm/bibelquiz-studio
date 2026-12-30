// Automatische Tests ohne Oberfläche: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createZip, readZip, crc32 } from '../src/shared/zip.js';
import { normalizeQuiz, createQuiz, createCategory, createQuestion, collectMedia, validateQuiz, songFile, songUrl, songClip, audioClips, formatTime } from '../src/shared/model.js';
import { answerMatches } from '../src/shared/answers.js';
import { exportQuiz, parseQuizFile, importParsed, duplicateQuiz, mediaFileName, isSafeMediaPath } from '../src/shared/transfer.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`✔ ${name}`);
  } catch (err) {
    console.error(`✘ ${name}\n  ${err.stack}`);
    process.exitCode = 1;
  }
}

/** Einfache Speicher-Attrappe mit derselben Schnittstelle wie window.studio. */
function memoryApi() {
  const quizzes = new Map();
  const media = new Map();
  return {
    quizzes,
    media,
    async loadQuiz(id) {
      if (!quizzes.has(id)) throw new Error('nicht gefunden');
      return normalizeQuiz(structuredClone(quizzes.get(id)));
    },
    async readMedia(id, rel) {
      return media.get(`${id}/${rel}`) || null;
    },
    async importQuiz(quiz, files) {
      quizzes.set(quiz.id, structuredClone(quiz));
      for (const f of files) media.set(`${quiz.id}/${f.path}`, f.bytes);
      return quiz.id;
    },
  };
}

await test('CRC32 bekannter Wert', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

await test('ZIP schreiben und lesen (inkl. Umlaute)', async () => {
  const files = [
    { name: 'quiz.json', data: new TextEncoder().encode('{"a":"Schätzen"}') },
    { name: 'media/bild.png', data: new Uint8Array([1, 2, 3, 250]) },
  ];
  const out = await readZip(createZip(files));
  assert.equal(new TextDecoder().decode(out.get('quiz.json')), '{"a":"Schätzen"}');
  assert.deepEqual([...out.get('media/bild.png')], [1, 2, 3, 250]);
});

await test('Mit macOS "zip" gepackte Datei (komprimiert) wird gelesen', async () => {
  const zipPath = process.env.TEST_DEFLATE_ZIP;
  if (!zipPath) return console.log('  (übersprungen – TEST_DEFLATE_ZIP nicht gesetzt)');
  try {
    new DecompressionStream('deflate-raw');
  } catch {
    return console.log('  (übersprungen – diese Node-Version kann kein deflate-raw; im Browser/Electron getestet)');
  }
  const out = await readZip(fs.readFileSync(zipPath));
  assert.ok(out.get('quiz.json').length > 100);
});

await test('Alle Vorlagen sind gültig und vollständig', () => {
  const names = JSON.parse(fs.readFileSync(path.join(root, 'templates', 'index.json'), 'utf8'));
  assert.ok(names.includes('beispielquiz') && names.includes('weihnachtsquiz'));
  for (const name of names) {
    const dir = path.join(root, 'templates', name);
    const quiz = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(dir, 'quiz.json'), 'utf8')));
    for (const rel of collectMedia(quiz)) assert.ok(fs.existsSync(path.join(dir, rel)), `${name} – fehlt: ${rel}`);
    assert.deepEqual(validateQuiz(quiz), [], name);
    const ids = [...quiz.categories.flatMap((c) => [...c.questions, ...c.kidsQuestions]).map((q) => q.id)];
    assert.equal(new Set(ids).size, ids.length, `${name}: doppelte Fragen-IDs`);
  }
});

await test('Weihnachtsquiz: 200 Blitzfragen, je 2 Kinderfragen pro Kategorie', () => {
  const quiz = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(root, 'templates', 'weihnachtsquiz', 'quiz.json'), 'utf8')));
  const blitz = quiz.categories.find((c) => c.name === 'Blitzrunde');
  assert.equal(blitz.questions.reduce((n, q) => n + q.blitz.items.length, 0), 200);
  for (const c of quiz.categories) assert.equal(c.kidsQuestions.length, 2, c.name);
});

await test('Weihnachtsquiz: Entweder-Oder mit 4 Möglichkeiten, immer 300 Punkte', () => {
  const quiz = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(root, 'templates', 'weihnachtsquiz', 'quiz.json'), 'utf8')));
  const cat = quiz.categories.find((c) => c.id === 'cat_entweder');
  const songs = quiz.categories.find((c) => c.id === 'cat_welcheslied');
  const titles = [...songs.questions, ...songs.kidsQuestions].map((q) => q.answer.toLowerCase());
  for (const q of [...cat.questions, ...cat.kidsQuestions]) {
    assert.equal(q.type, 'choice', q.id);
    assert.equal(q.points, 300, q.id);
    assert.equal(q.othersCanAnswer, false, q.id);
    assert.equal(q.choice.options.filter((t) => t.trim()).length, 4, q.id);
    assert.equal(new Set(q.choice.options).size, 4, `${q.id}: Möglichkeit doppelt`);
    const song = q.prompt.match(/Lied „([^“]+)“/)?.[1].toLowerCase();
    if (song) assert.ok(!titles.some((t) => t.startsWith(song.split(',')[0])), `Lied schon in „Welches Lied?“: ${song}`);
  }
  const letters = [...cat.questions, ...cat.kidsQuestions].map((q) => q.choice.correct);
  assert.ok(new Set(letters).size >= 3, 'Lösungen gut durchgemischt (nicht immer derselbe Buchstabe)');
});

await test('Weihnachtsquiz: keine Frage und keine Antwort kommt doppelt vor', () => {
  const quiz = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(root, 'templates', 'weihnachtsquiz', 'quiz.json'), 'utf8')));
  const norm = (a) => a.toLowerCase().replace(/[„“"()!.?]/g, '')
    .replace(/^(der|die|das|ein|eine|einen|den|am|in|nach|vom|von|seine|mit|aus|könig)\s+/, '').split(/[;,(–]/)[0].trim();
  const prompts = new Set();
  const answers = new Map(); // Antwort → Fundort (nur Antworten außerhalb der Blitzrunde müssen einmalig sein)
  const blitzAnswers = new Set();
  for (const c of quiz.categories) {
    for (const q of [...c.questions, ...c.kidsQuestions]) {
      if (q.type === 'blitz') {
        for (const it of q.blitz.items) {
          assert.ok(!prompts.has(it.q), `doppelte Frage: ${it.q}`);
          prompts.add(it.q);
          blitzAnswers.add(norm(it.a));
        }
        continue;
      }
      const where = `${c.name} ${q.points}`;
      const a = norm(q.answer);
      if (!/^\d/.test(a)) {
        assert.ok(!answers.has(a), `„${q.answer}“ kommt doppelt vor: ${answers.get(a)} und ${where}`);
        answers.set(a, where);
      }
    }
  }
  for (const [a, where] of answers) assert.ok(!blitzAnswers.has(a), `„${a}“ (${where}) ist auch eine Blitz-Antwort`);

  // Jedes Lied nur einmal („Welches Lied?“ hat den Titel als Antwort).
  const cat = (id) => quiz.categories.find((c) => c.id === id);
  const songs = [...cat('cat_welcheslied').questions, ...cat('cat_welcheslied').kidsQuestions]
    .map((q) => q.answer.toLowerCase().replace(/[’']/g, '').split(/[,]/)[0].trim());
  assert.equal(new Set(songs).size, songs.length, `Lied doppelt: ${songs.join(' | ')}`);

  // Bei „Welches Lied?“ darf kein Hinweis den Titel verraten (z. B. Liedanfang = Titel).
  const words = (t) => t.toLowerCase().replace(/[^a-zäöüß ]/g, ' ').split(/\s+/).filter(Boolean);
  for (const q of [...cat('cat_welcheslied').questions, ...cat('cat_welcheslied').kidsQuestions]) {
    const title = words(q.answer).slice(0, 3).join(' ');
    for (const hint of q.hints) assert.ok(!words(hint).join(' ').includes(title), `Hinweis verrät den Titel: „${hint}“ (${q.answer})`);
  }
});

await test('Profi-Quiz: Handy-Modus gesetzt, nichts doppelt, Lieder verraten den Titel nicht', async () => {
  const m = await import('../src/shared/model.js');
  const quiz = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(root, 'templates', 'profiquiz', 'quiz.json'), 'utf8')));
  const norm = (a) => a.toLowerCase().replace(/[„“"()!.?]/g, '').split(/[;,(–]/)[0].trim();
  const answers = new Map();
  for (const c of quiz.categories) {
    assert.ok(c.description.trim(), `${c.name}: Erklärung fehlt`);
    assert.ok(c.name.length <= 13, `${c.name}: Name zu lang`);
    assert.equal(c.questions.length, 5, c.name);
    for (const q of c.questions) {
      const where = `${c.name} ${q.points}`;
      assert.ok(q.reference.trim() || q.type === 'estimate', `${where}: Bibelstelle fehlt`);
      assert.equal(m.phoneModeFor(q), c.id === 'cat_bibelwissen' ? 'buzzer' : 'input', where);
      if (q.type === 'estimate') assert.ok(Number.isFinite(m.estimateValue(q)), `${where}: Schätzwert fehlt`);
      const a = norm(q.answer);
      if (/^\d/.test(a)) continue;
      assert.ok(!answers.has(a), `„${q.answer}“ kommt doppelt vor: ${answers.get(a)} und ${where}`);
      answers.set(a, where);
    }
  }
  const words = (t) => t.toLowerCase().replace(/[^a-zäöüß ]/g, ' ').split(/\s+/).filter(Boolean);
  const songs = quiz.categories.find((c) => c.id === 'cat_welcheslied').questions;
  assert.equal(new Set(songs.map((q) => q.answer)).size, songs.length);
  for (const q of songs) {
    const title = words(q.answer).slice(0, 3).join(' ');
    for (const hint of q.hints) assert.ok(!words(hint).join(' ').includes(title), `Hinweis verrät den Titel: „${hint}“ (${q.answer})`);
  }
});

await test('Neue Vorlagen kommen in bestehende Bibliotheken, gelöschte nicht zurück', async () => {
  const { Library } = await import('../src/main/library.js');
  fs.mkdirSync(path.join(root, 'out'), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(root, 'out', 'lib-'));
  try {
    const dirs = ['beispielquiz', 'weihnachtsquiz'].map((n) => path.join(root, 'templates', n));
    // alte Bibliothek ohne .vorlagen.json, die nur das Beispielquiz hat
    const lib = new Library(tmp);
    await lib.init([dirs[0]]);
    fs.rmSync(path.join(tmp, '.vorlagen.json'));
    await lib.init(dirs);
    let titles = (await lib.list()).map((q) => q.title).sort();
    assert.deepEqual(titles, ['Beispielquiz', 'Weihnachtsquiz']);
    // gelöschtes Beispielquiz bleibt gelöscht
    fs.rmSync(path.join(tmp, 'quiz_beispiel'), { recursive: true });
    await new Library(tmp).init(dirs);
    titles = (await lib.list()).map((q) => q.title);
    assert.deepEqual(titles, ['Weihnachtsquiz']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

await test('Neue Vorlagen-Version ersetzt unbearbeitete Quizze, bearbeitete bleiben erhalten', async () => {
  const { Library } = await import('../src/main/library.js');
  fs.mkdirSync(path.join(root, 'out'), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(root, 'out', 'lib-'));
  const tplDir = path.join(tmp, 'vorlagen', 'testvorlage');
  const writeTpl = (version, title) => {
    fs.mkdirSync(tplDir, { recursive: true });
    fs.writeFileSync(path.join(tplDir, 'quiz.json'), JSON.stringify({ ...createQuiz(title), id: 'quiz_test', templateVersion: version }));
  };
  try {
    const libRoot = path.join(tmp, 'bib');
    writeTpl(1, 'Version 1');
    await new Library(libRoot).init([tplDir]);
    writeTpl(2, 'Version 2');
    const lib = new Library(libRoot);
    await lib.init([tplDir]);
    assert.deepEqual((await lib.list()).map((q) => q.title), ['Version 2']);

    // selbst bearbeitet → bleibt, Version 3 kommt zusätzlich
    const q = await lib.load('quiz_test');
    q.title = 'Meine Fassung';
    await new Promise((r) => setTimeout(r, 5));
    await lib.save(q);
    writeTpl(3, 'Version 3');
    await lib.init([tplDir]);
    assert.deepEqual((await lib.list()).map((x) => x.title).sort(), ['Meine Fassung', 'Version 3']);
    await lib.init([tplDir]); // nichts Neues → nichts passiert
    assert.equal((await lib.list()).length, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

await test('Export → Import ergibt dasselbe Quiz mit allen Medien', async () => {
  const api = memoryApi();
  const dir = path.join(root, 'templates', 'beispielquiz');
  const quiz = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(dir, 'quiz.json'), 'utf8')));
  await api.importQuiz(quiz, collectMedia(quiz).map((rel) => ({ path: rel, bytes: fs.readFileSync(path.join(dir, rel)) })));

  const { bytes, fileName, missing } = await exportQuiz(api, quiz.id);
  assert.equal(fileName, 'Beispielquiz.bibelquiz');
  assert.deepEqual(missing, []);

  const target = memoryApi();
  const parsed = await parseQuizFile(bytes);
  const id = await importParsed(target, parsed, 'replace');
  assert.equal(id, quiz.id);
  assert.deepEqual(await target.loadQuiz(id), await api.loadQuiz(quiz.id));
  for (const rel of collectMedia(quiz)) {
    assert.deepEqual([...(await target.readMedia(id, rel))], [...fs.readFileSync(path.join(dir, rel))], rel);
  }
});

await test('Import als Kopie bekommt neue ID, Duplizieren hängt "(Kopie)" an', async () => {
  const api = memoryApi();
  const quiz = createQuiz('Test');
  await api.importQuiz(quiz, []);
  const parsed = await parseQuizFile((await exportQuiz(api, quiz.id)).bytes);
  const copyId = await importParsed(api, parsed, 'copy');
  assert.notEqual(copyId, quiz.id);
  const dupId = await duplicateQuiz(api, quiz.id);
  assert.equal((await api.loadQuiz(dupId)).title, 'Test (Kopie)');
  assert.equal(api.quizzes.size, 3);
});

await test('Fremde Pfade in Quiz-Dateien werden ignoriert', async () => {
  const quiz = createQuiz('Böse');
  const cat = createCategory('K');
  const q = createQuestion('standard', 100);
  q.image = '../../etc/passwd';
  cat.questions.push(q);
  quiz.categories.push(cat);
  const zip = createZip([
    { name: 'quiz.json', data: new TextEncoder().encode(JSON.stringify(quiz)) },
    { name: '../../etc/passwd', data: new Uint8Array([1]) },
  ]);
  const parsed = await parseQuizFile(zip);
  assert.equal(parsed.media.length, 0);
  assert.equal(isSafeMediaPath('media/a.png'), true);
  assert.equal(isSafeMediaPath('media/../a.png'), false);
});

await test('Keine Quiz-Datei → verständliche Fehlermeldung', async () => {
  await assert.rejects(parseQuizFile(new Uint8Array([1, 2, 3])), /keine gültige Quiz-Datei/);
  await assert.rejects(parseQuizFile(createZip([{ name: 'x.txt', data: new Uint8Array(1) }])), /kein Quiz gefunden/);
});

await test('Mediennamen werden bereinigt und eindeutig', () => {
  assert.equal(mediaFileName('Großer Gott (Chor).MP3'), 'media/grosser-gott-chor.mp3');
  assert.equal(mediaFileName('bild.png', ['media/bild.png']), 'media/bild-2.png');
});

await test('Typwechsel-Normalisierung: Audio/Blitz bekommen Standardwerte', () => {
  const q = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'A', questions: [{ type: 'audio' }, { type: 'blitz' }] }] });
  assert.deepEqual(q.categories[0].questions[0].audio.stages, [2, 4, 10]);
  assert.deepEqual(q.categories[0].questions[1].blitz.items, []);
});

// ---------- Spiel-Engine (ohne Fenster: Audio und Speichern werden ersetzt) ----------
globalThis.Audio ||= class { addEventListener() {} pause() {} play() { return Promise.resolve(); } };
globalThis.window ||= { studio: { saveGame: async () => {} } };
const { GameEngine, createGame, teamScores, pickJokers, ranking, closestTeams, parseNumber, introSlides, SONG_FADE, extraLines } = await import('../src/renderer/game/engine.js');
const { stageKey } = await import('../src/renderer/game/stage.js');
const { estimateValue, categoryDescription, answerPhrases, markPhrases } = await import('../src/shared/model.js');
const { stepCount, choiceOptionsShown, choiceEarly } = await import('../src/renderer/game/engine.js');

function engineFor(answerMode = 'team', othersCanAnswer = false, jokers = []) {
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [{ name: 'A', answerMode, questions: [{ id: 'q1', points: 100, answer: 'x', othersCanAnswer }, { id: 'q2', points: 200, answer: 'y' }] }],
  });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }, { name: 'Grün' }], startTeam: 1, jokers: false });
  game.jokers = jokers;
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};
  const [rot, blau, gruen] = game.teams.map((t) => t.id);
  return { engine, game, rot, blau, gruen, done: () => engine.dispose() };
}

await test('Startteam und reihum weiter', () => {
  const { engine, game, blau, gruen, rot, done } = engineFor();
  assert.equal(game.turnTeamId, blau);
  engine.openQuestion('q1'); engine.next(); engine.judge(true); engine.closeQuestion();
  assert.equal(game.turnTeamId, gruen);
  engine.openQuestion('q2'); engine.closeQuestion(); // nicht gespielt → bleibt dran
  assert.equal(game.turnTeamId, gruen);
  engine.openQuestion('q2'); engine.next(); engine.judge(false); engine.closeQuestion();
  assert.equal(game.turnTeamId, rot);
  done();
});

await test('Richtig bucht Punkte automatisch und zeigt die Antwort', () => {
  const { engine, game, blau, done } = engineFor();
  engine.openQuestion('q1'); engine.next(); engine.judge(true);
  assert.equal(teamScores(game)[blau], 100);
  assert.equal(game.current.phase, 'answer');
  assert.equal(game.flash.kind, 'good');
  engine.judge(true); // doppelt drücken bucht nicht doppelt
  assert.equal(teamScores(game)[blau], 100);
  engine.resetJudging();
  assert.equal(teamScores(game)[blau], 0);
  done();
});

await test('Falsch mit Klau-Runde: andere Teams bekommen halbe Punkte', () => {
  const { engine, game, rot, blau, gruen, done } = engineFor('team', true);
  engine.openQuestion('q1'); engine.next(); engine.judge(false);
  assert.equal(game.flash.kind, 'bad');
  assert.equal(game.current.phase, 'question');
  engine.toggleTeamCorrect(blau); // Team, das dran war, darf nicht klauen
  engine.toggleTeamCorrect(rot);
  engine.toggleTeamCorrect(gruen);
  engine.toggleTeamCorrect(gruen); // wieder abgewählt
  engine.next(); // = Fertig
  assert.equal(game.current.phase, 'answer');
  assert.deepEqual(teamScores(game), { [rot]: 50, [blau]: 0, [gruen]: 0 });
  done();
});

await test('Falsch erst nach der Auflösung: ohne Punkte zurück zum Brett, andere Teams können aber halbe Punkte bekommen', () => {
  for (const steal of [false, true]) {
    const { engine, game, rot, blau, gruen, done } = engineFor('team', true);
    engine.openQuestion('q1'); engine.next(); engine.next();
    assert.equal(game.current.phase, 'answer');
    engine.next();
    assert.equal(game.current.qid, 'q1'); // noch gar nicht bewertet
    engine.judge(false);
    if (steal) engine.toggleTeamCorrect(rot);
    engine.next();
    assert.equal(game.current, null);
    assert.equal(game.played.q1, true);
    assert.equal(game.turnTeamId, gruen);
    assert.deepEqual(teamScores(game), { [rot]: steal ? 50 : 0, [blau]: 0, [gruen]: 0 });
    done();
  }
});

await test('Falsch ohne Klau-Runde zeigt direkt die Antwort', () => {
  const { engine, game, done } = engineFor('team', false);
  engine.openQuestion('q1'); engine.next(); engine.judge(false);
  assert.equal(game.current.phase, 'answer');
  done();
});

await test('Kategorie „Alle Teams“: jedes richtige Team bekommt volle Punkte', () => {
  const { engine, game, rot, blau, gruen, done } = engineFor('all');
  engine.openQuestion('q1'); engine.next();
  engine.judge(true); // gilt hier nicht
  engine.toggleTeamCorrect(rot); engine.toggleTeamCorrect(gruen);
  engine.finishJudging();
  assert.deepEqual(teamScores(game), { [rot]: 100, [blau]: 0, [gruen]: 100 });
  assert.equal(game.current.phase, 'answer');
  done();
});

await test('Bonusfrage: nur per Knopf nach der Antwort einblenden, dann auflösen, zum Brett erst nach Bewertung', () => {
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [{ name: 'A', questions: [
      { id: 'q1', points: 100, answer: 'Elia', bonus: { points: 50, text: 'Wer hat es gesehen? – Elisa (2. Könige 2,12)' } },
      { id: 'q2', points: 100, answer: 'x', bonus: { points: 50, question: 'Nur Frage' } },
    ] }],
  });
  const [q1, q2] = quiz.categories[0].questions;
  // ältere Dateien: „Frage – Antwort“ in einem Feld wird getrennt
  assert.deepEqual(q1.bonus, { points: 50, question: 'Wer hat es gesehen?', answer: 'Elisa (2. Könige 2,12)' });
  assert.deepEqual(q2.bonus, { points: 50, question: 'Nur Frage', answer: '' });

  const game = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.flushSave = () => {};
  engine.openQuestion('q1');
  engine.next();
  engine.toggleBonus();
  assert.equal(game.current.bonusAsked, false); // vor der Auflösung keine Zusatzfrage
  engine.next();
  assert.equal(game.current.phase, 'answer');
  assert.equal(game.current.bonusAsked, false); // Zusatzfrage noch nicht zu sehen
  engine.toggleBonus(); // erst der Knopf zeigt die Zusatzfrage …
  assert.equal(game.current.bonusAsked, true);
  assert.equal(game.current.bonusShown, false);
  engine.next();
  assert.equal(game.current.bonusShown, true); // … und dann ihre Antwort
  engine.back();
  assert.equal(game.current.bonusShown, false);
  assert.equal(game.current.bonusAsked, true);
  assert.equal(game.current.phase, 'answer');
  engine.next();
  assert.equal(game.current.qid, 'q1'); // ohne Richtig/Falsch nicht zurück zum Brett
  assert.equal(engine.needsJudging(), true);
  engine.judge(false);
  engine.next();
  assert.equal(game.current, null); // zurück am Brett
  assert.equal(game.played.q1, true);
  engine.openQuestion('q2');
  engine.next(); engine.next();
  assert.equal(game.current.phase, 'answer');
  engine.awardCurrent(0, 1); // von Hand gebuchte Punkte zählen als bewertet
  engine.next();
  assert.equal(game.current, null); // „Weiter“ blendet die Zusatzfrage nie von selbst ein
  assert.equal(game.played.q2, true);
  engine.dispose();
});

await test('Teilpunkte: von Hand buchen, „5 von 7“ wird auf 10 gerundet, zählt als bewertet', async () => {
  const { createGame, GameEngine, partialPoints, REMOTE_ACTIONS, teamScores } = await import('../src/renderer/game/engine.js');
  assert.equal(partialPoints(500, 5, 7), 360);
  assert.equal(partialPoints(400, 1, 2), 200);
  assert.equal(partialPoints(300, 1, 3), 100);
  assert.equal(partialPoints(300, 9, 3), 300); // mehr als alle zählt wie alle
  assert.equal(partialPoints(300, 1, 0), 0);
  assert.ok(REMOTE_ACTIONS.has('awardManual'), 'auch vom Tablet aus');
  const quiz = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'A', questions: [{ id: 'q1', points: 500, answer: 'x' }] }] });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};
  engine.openQuestion('q1'); engine.next();
  assert.equal(engine.needsJudging(), true);
  engine.awardManual(game.teams[1].id, 357.4, 'Teilpunkte 5/7');
  engine.awardManual(game.teams[0].id, 0);
  engine.awardManual(game.teams[0].id, 'abc');
  assert.equal(game.log.length, 1);
  assert.equal(game.log[0].delta, 357);
  assert.equal(game.log[0].reason, 'Teilpunkte 5/7');
  assert.equal(engine.needsJudging(), false);
  engine.closeQuestion();
  engine.awardManual(game.teams[1].id, -50); // Korrektur am Brett
  assert.equal(teamScores(game)[game.teams[1].id], 307);
  engine.undo();
  assert.equal(teamScores(game)[game.teams[1].id], 357);
  engine.dispose();
});

await test('Entweder-Oder ohne Frühantwort: Möglichkeiten gleich mit der Frage, keine Extrapunkte', () => {
  const quiz = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'A', questions: [
    { id: 'q1', type: 'choice', points: 300, answer: '', choice: { options: ['a', 'b', 'c', 'd'], correct: 1, early: false } },
    { id: 'q2', type: 'choice', points: 300, answer: '', choice: { options: ['a', 'b', 'c', 'd'], correct: 1 } },
  ] }] });
  const [q1, q2] = quiz.categories[0].questions;
  assert.equal(q1.choice.early, false);
  assert.equal('early' in q2.choice, false); // Standard bleibt schlank
  assert.equal(stepCount(q1), 0);
  assert.equal(stepCount(q2), 1);
  const cur = { phase: 'question', step: 0 };
  assert.equal(choiceOptionsShown(q1, cur), true);
  assert.equal(choiceEarly(q1, cur), false);
  assert.equal(choiceOptionsShown(q2, cur), false);
  assert.equal(choiceEarly(q2, cur), true);
});

await test('Bibeltext: ohne eigene Markierung wird die Antwort markiert', () => {
  assert.deepEqual(answerPhrases('Augustus'), ['Augustus']);
  assert.deepEqual(answerPhrases('Simeon und Hanna'), ['Simeon', 'Hanna']);
  assert.deepEqual(answerPhrases('In ein Haus („gingen in das Haus und fanden das Kindlein“)'), ['gingen in das Haus und fanden das Kindlein']);
  assert.deepEqual(answerPhrases('Eine Staude (Rizinus)'), ['Eine Staude', 'Rizinus']);
  assert.deepEqual(markPhrases({ type: 'standard', answer: 'Augustus', marks: [] }), ['Augustus']);
  assert.deepEqual(markPhrases({ type: 'standard', answer: 'Augustus', marks: ['-'] }), []);
});

await test('Zusatzhilfe und Lied zur Auflösung', () => {
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [{ name: 'A', questions: [
      { id: 'q1', type: 'reveal', points: 100, answer: 'x', hints: ['a', 'b'], extraHints: ['Zeile 1', 'Zeile 2'], song: { file: 'media/lied.mp3', url: 'https://youtu.be/abc' } },
      { id: 'q2', type: 'audio', points: 100, answer: 'y', audio: { file: 'media/ohrwurm.mp3' } },
      { id: 'q3', points: 100, answer: 'z', song: { url: 'javascript:alert(1)' } },
    ] }],
  });
  const [q1, q2, q3] = quiz.categories[0].questions;
  assert.deepEqual(collectMedia(quiz).sort(), ['media/lied.mp3', 'media/ohrwurm.mp3']);
  assert.equal(songFile(q1), 'media/lied.mp3');
  assert.equal(songFile(q2), 'media/ohrwurm.mp3');
  assert.equal(songUrl(q1), 'https://youtu.be/abc');
  assert.equal(songUrl(q3), null);
  assert.deepEqual(createQuestion('emoji').extraHints, []);

  const game = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.flushSave = () => {};
  const played = [];
  engine.sound.playClip = (file, start, secs) => played.push([file, start, secs]);
  engine.openQuestion('q1');
  engine.showExtra(1);
  assert.equal(game.current.phase, 'question');
  assert.equal(game.current.extra, 1);
  engine.showExtra(1); engine.showExtra(1);
  assert.equal(game.current.extra, 2); // nicht mehr als vorhanden
  engine.next();
  assert.equal(game.current.step, 1); // „Weiter“ deckt weiter nur die normalen Hinweise auf
  engine.showExtra(-1);
  assert.equal(game.current.extra, 1);
  engine.playFullSong();
  assert.deepEqual(played.at(-1), ['media/lied.mp3', 0, 0]);
  assert.equal(game.current.audioFull, true);
  engine.openQuestion('q3');
  engine.playFullSong(); // keine Datei → nichts
  assert.equal(played.length, 1);
  engine.dispose();
});

await test('Lied zur Auflösung ab Startstelle mit Dauer und Ausblenden', () => {
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [{ name: 'A', questions: [
      { id: 'q1', points: 100, answer: 'x', song: { file: 'media/lied.mp3', start: '83.5', seconds: 10 } },
      { id: 'q2', type: 'audio', points: 100, answer: 'y', audio: { file: 'media/ohr.mp3', start: 5 }, song: { start: 40, seconds: '' } },
      { id: 'q3', points: 100, answer: 'z', song: { file: 'media/b.mp3', start: -3, seconds: 'abc' } },
    ] }],
  });
  const [q1, q2, q3] = quiz.categories[0].questions;
  assert.deepEqual(q1.song, { file: 'media/lied.mp3', url: '', start: 83.5, seconds: 10 });
  assert.deepEqual(songClip(q1), { file: 'media/lied.mp3', start: 83.5, seconds: 10 });
  assert.deepEqual(songClip(q2), { file: 'media/ohr.mp3', start: 40, seconds: 0 }); // Ohrwurm-Datei, eigene Startstelle
  assert.deepEqual(songClip(q3), { file: 'media/b.mp3', start: 0, seconds: 0 }); // Unsinn → von vorn, bis zum Ende
  assert.equal(formatTime(83.5), '1:23,5');
  assert.equal(formatTime(7), '0:07');

  const game = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.flushSave = () => {};
  const played = [];
  engine.sound.playClip = (...args) => played.push(args);
  engine.openQuestion('q1');
  engine.playFullSong();
  assert.deepEqual(played.at(-1), ['media/lied.mp3', 83.5, 10, SONG_FADE]);
  engine.playFullSong(true); // „Ganz von vorn“
  assert.deepEqual(played.at(-1), ['media/lied.mp3', 0, 0]);
  engine.openQuestion('q2');
  engine.playFullSong();
  assert.deepEqual(played.at(-1), ['media/ohr.mp3', 40, 0, 0]); // ohne Dauer kein Ausblenden
  engine.dispose();
});

await test('Noten zeigen startet das Lied zur Auflösung von selbst (eingestellter Ausschnitt, nur einmal)', () => {
  const quiz = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'Lieder', questions: [
    { id: 's1', points: 100, answer: 'Lied', sheet: 'media/lied.pdf', sheetPages: ['media/lied-1.jpg'], song: { file: 'media/lied.mp3', start: 12, seconds: 15 } },
    { id: 's2', points: 100, answer: 'Lied', sheet: 'media/lied.pdf', sheetPages: ['media/lied-1.jpg'] },
    { id: 's3', points: 100, answer: 'Lied', reference: 'Psalm 23,1', song: { file: 'media/p.mp3', seconds: 10 } },
  ] }] });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.flushSave = () => {};
  engine.sound.playJingle = () => {};
  const played = [];
  engine.sound.playClip = (...args) => played.push(args);
  engine.openQuestion('s1');
  engine.next(); engine.next(); engine.judge(true);
  assert.equal(game.current.phase, 'answer');
  assert.equal(played.length, 0);
  engine.next(); // 🎼 Noten zeigen
  assert.equal(game.current.source, true);
  assert.deepEqual(played.at(-1), ['media/lied.mp3', 12, 15, SONG_FADE]);
  assert.equal(game.current.audioFull, true);
  engine.toggleSource(false); engine.stopAudio(); engine.toggleSource(true); // nochmal öffnen: kein zweites Mal
  assert.equal(played.length, 1);
  // Per Knopf 🎼 Noten (ohne Weiter) startet es auch
  engine.closeQuestion();
  game.current = null;
  engine.openQuestion('s2'); engine.next(); engine.next(); engine.judge(true);
  engine.toggleSource(true);
  assert.equal(played.length, 1); // ohne Audiodatei nichts
  engine.closeQuestion();
  engine.openQuestion('s3'); engine.next(); engine.next(); engine.judge(true);
  engine.next(); // 📖 Bibelstelle – keine Noten, also kein Autostart
  assert.equal(game.current.source, true);
  assert.equal(played.length, 1);
  engine.dispose();
});

await test('Ohne Handys, alle Teams: erst alle Hinweise aufdecken, dann „Fertig – Antwort zeigen“', () => {
  const quiz = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'Wer bin ich?', answerMode: 'all', questions: [
    { id: 'w1', type: 'reveal', points: 100, answer: 'Samuel', hints: ['a', 'b', 'c'] },
  ] }] });
  assert.equal(quiz.categories[0].answerMode, 'all');
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.flushSave = () => {};
  engine.sound.playJingle = () => {};
  engine.openQuestion('w1');
  engine.next(); // Frage
  for (let i = 1; i <= 3; i++) {
    engine.next();
    assert.equal(game.current.phase, 'question', `Hinweis ${i} statt Auflösung`);
    assert.equal(game.current.step, i);
  }
  engine.toggleTeamCorrect(game.teams[1].id);
  engine.next(); // jetzt: Fertig – Antwort zeigen
  assert.equal(game.current.phase, 'answer');
  assert.equal(teamScores(game)[game.teams[1].id], 100);
  engine.dispose();
});

await test('Live-Tipps: dazuschreiben, ändern, löschen und ins Quiz speichern', async () => {
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [{ name: 'A', questions: [
      { id: 'q1', type: 'reveal', points: 100, answer: 'x', hints: ['a'], extraHints: ['Zeile 1', 'Zeile 2'] },
      { id: 'q2', points: 100, answer: 'y' },
      { id: 'q3', type: 'blitz', points: 100 },
    ] }],
  });
  const q1 = quiz.categories[0].questions[0];
  const game = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.flushSave = () => {};
  engine.openQuestion('q1');
  const keyBefore = stageKey(game);
  engine.showExtra(1);
  engine.addExtraHint('  Live  ');           // sofort zeigen: hinter der schon gezeigten Zeile
  assert.deepEqual(extraLines(q1, game), ['Zeile 1', 'Live', 'Zeile 2']);
  assert.equal(game.current.extra, 2);
  assert.deepEqual(q1.extraHints, ['Zeile 1', 'Zeile 2']); // Quiz bleibt unverändert
  engine.addExtraHint('Später', { show: false }); // vormerken: hinten, nicht gezeigt
  assert.deepEqual(extraLines(q1, game), ['Zeile 1', 'Live', 'Zeile 2', 'Später']);
  assert.equal(game.current.extra, 2);
  engine.addExtraHint('   ');
  assert.equal(extraLines(q1, game).length, 4);
  engine.editExtraHint(1, 'Live geändert');
  assert.equal(extraLines(q1, game)[1], 'Live geändert');
  const key = stageKey(game);
  engine.editExtraHint(1, 'Live geändert!');
  assert.notEqual(stageKey(game), key); // Beamer zeichnet geänderten Text neu
  assert.notEqual(stageKey(game), keyBefore);
  engine.editExtraHint(0, '');                // gezeigte Zeile löschen → Zähler rückt nach
  assert.deepEqual(extraLines(q1, game), ['Live geändert!', 'Zeile 2', 'Später']);
  assert.equal(game.current.extra, 1);
  assert.equal(engine.extraChanged(), true);

  const saved = [];
  globalThis.window = { ...(globalThis.window || {}), studio: { ...(globalThis.window?.studio || {}), saveQuiz: async (qz) => saved.push(qz) } };
  await engine.saveExtraToQuiz();
  assert.deepEqual(q1.extraHints, ['Live geändert!', 'Zeile 2', 'Später']);
  assert.equal(saved.length, 1);

  // Frage ohne vorbereitete Zusatzhilfe: Live-Tipp geht trotzdem; Blitzrunde nicht
  engine.openQuestion('q2');
  engine.addExtraHint('Tipp');
  assert.deepEqual(extraLines(quiz.categories[0].questions[1], game), ['Tipp']);
  assert.equal(game.current.extra, 1);
  engine.openQuestion('q3');
  engine.addExtraHint('nein');
  assert.deepEqual(extraLines(quiz.categories[0].questions[2], game), []);
  engine.dispose();
});

await test('Jokerfelder: so viele wie Teams, nur passende Felder, möglichst verteilt', () => {
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [
      { name: 'A', questions: [{ id: 'a1', points: 100 }, { id: 'a2', points: 200 }], kidsQuestions: [{ id: 'k1', points: 50 }] },
      { name: 'B', questions: [{ id: 'b1', points: 100 }, { id: 'b2', type: 'blitz', points: 300 }] },
      { name: 'C', answerMode: 'all', questions: [{ id: 'c1', points: 100 }] },
      { name: 'D', questions: [{ id: 'd1', points: 100 }] },
    ],
  });
  for (let i = 0; i < 30; i++) {
    const three = pickJokers(quiz, 3);
    assert.equal(three.length, 3);
    assert.equal(new Set(three).size, 3);
    for (const id of three) assert.ok(['a1', 'a2', 'b1', 'd1'].includes(id), id);
    // drei Teams, drei Kategorien mit passenden Feldern → je Kategorie ein Joker
    assert.equal(new Set(three.map((id) => id[0])).size, 3);
  }
  assert.equal(pickJokers(quiz, 9).length, 4); // mehr gibt es nicht
  const game = createGame(quiz, { teams: [{ name: 'X' }, { name: 'Y' }] });
  assert.equal(game.jokers.length, 2);
  assert.deepEqual(createGame(quiz, { teams: [{ name: 'X' }, { name: 'Y' }], jokers: false }).jokers, []);
});

await test('Joker: richtig doppelt, falsch halbe Punkte Abzug, Zurücksetzen nimmt beides zurück', () => {
  const { engine, game, rot, blau, gruen, done } = engineFor('team', true, ['q2']);
  engine.openQuestion('q2'); engine.next(); engine.judge(true);
  assert.equal(teamScores(game)[blau], 400);
  engine.resetJudging();
  assert.equal(teamScores(game)[blau], 0);
  engine.judge(false);
  assert.equal(teamScores(game)[blau], -100);
  engine.closeQuestion();
  // normales Feld: kein Abzug; Klau-Runde bleibt bei halben normalen Punkten
  engine.openQuestion('q1'); engine.next(); engine.judge(false); // Grün ist dran
  engine.toggleTeamCorrect(rot); engine.finishJudging();
  assert.deepEqual(teamScores(game), { [rot]: 50, [blau]: -100, [gruen]: 0 });
  done();
});

await test('Joker mit Klau-Runde: Abzug für das Team, halbe Punkte für die Klauer', () => {
  const { engine, game, rot, blau, done } = engineFor('team', true, ['q1']);
  engine.openQuestion('q1'); engine.next(); engine.judge(false);
  engine.toggleTeamCorrect(rot); engine.next();
  assert.equal(teamScores(game)[blau], -50);
  assert.equal(teamScores(game)[rot], 50);
  done();
});

await test('Zahlen aus Antworten lesen und Schätz-Lösung', () => {
  assert.equal(parseNumber('Etwa 31.100 Verse'), 31100);
  assert.equal(parseNumber('42 Generationen (3 × 14)'), 42);
  assert.equal(parseNumber('1,5 km'), 1.5);
  assert.ok(Number.isNaN(parseNumber('Kein einziges Mal!')));
  assert.equal(estimateValue({ type: 'estimate', answer: '969 Jahre' }), 969);
  assert.equal(estimateValue({ type: 'estimate', answer: 'Kein einziges Mal!', estimate: { value: 0 } }), 0);
  assert.equal(estimateValue({ type: 'estimate', answer: 'nix' }), null);
  assert.equal(estimateValue({ type: 'standard', answer: '12' }), null);
  const q = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'A', questions: [{ type: 'estimate', answer: '5', estimate: { value: 'x' } }] }] }).categories[0].questions[0];
  assert.deepEqual(q.estimate, { value: null });
  assert.deepEqual(closestTeams({ type: 'estimate', answer: '100' }, { a: 90, b: 110, c: 150 }).sort(), ['a', 'b']);
});

await test('Schätzfrage: Tipps eintragen, nächster Tipp bekommt automatisch die Punkte', () => {
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [{ name: 'S', answerMode: 'all', questions: [{ id: 'e1', type: 'estimate', points: 200, answer: '1189 Kapitel' }] }],
  });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }, { name: 'Grün' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};
  const [rot, blau, gruen] = game.teams.map((t) => t.id);
  engine.openQuestion('e1');
  engine.setGuess(rot, '1.000');
  engine.setGuess(blau, '1250');
  engine.setGuess(gruen, 'weiß nicht'); // keine Zahl → kein Tipp
  assert.equal(game.current.phase, 'question');
  assert.deepEqual(game.current.guesses, { [rot]: 1000, [blau]: 1250 });
  engine.next(); // Fertig – Antwort zeigen
  assert.equal(game.current.phase, 'answer');
  assert.deepEqual(teamScores(game), { [rot]: 0, [blau]: 200, [gruen]: 0 });
  engine.resetJudging();
  engine.pickClosest();
  engine.toggleTeamCorrect(rot); // Moderation darf zusätzlich ankreuzen
  engine.finishJudging();
  assert.deepEqual(teamScores(game), { [rot]: 200, [blau]: 200, [gruen]: 0 });
  engine.dispose();
});

await test('Rangliste und Siegerehrung', () => {
  const { engine, game, rot, blau, gruen, done } = engineFor();
  engine.award(rot, 300); engine.award(blau, 300); engine.award(gruen, 100);
  assert.deepEqual(ranking(game).map((e) => e.rank), [1, 1, 3]);
  engine.openQuestion('q1');
  engine.toggleFinale(true);
  assert.equal(game.current, null); // Siegerehrung nur am Brett
  assert.deepEqual(game.finale, { step: 0 });
  engine.finaleStep(-1);
  assert.equal(game.finale.step, 0);
  for (let i = 0; i < 5; i++) engine.finaleStep(1);
  assert.equal(game.finale.step, 3);
  engine.toggleFinale();
  assert.equal(game.finale, null);
  done();
});

await test('Kategorien-Intro: Folien, Erklärungen und Blättern', () => {
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [
      { name: 'A', description: '  Eigener Satz.  ', questions: [{ id: 'a1', points: 100 }], kidsQuestions: [{ id: 'k1', points: 50 }] },
      { name: 'B', questions: [{ id: 'b1', type: 'emoji', points: 100 }, { id: 'b2', type: 'emoji', points: 200 }, { id: 'b3', points: 300 }] },
    ],
  });
  assert.equal(categoryDescription(quiz.categories[0]), 'Eigener Satz.');
  assert.match(categoryDescription(quiz.categories[1]), /Emojis/);
  assert.equal(normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'X' }] }).categories[0].description, '');

  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }], kids: true, intro: true });
  assert.deepEqual(introSlides(quiz, game).map((s) => s.kind), ['title', 'cat', 'cat', 'kids', 'joker']);
  game.kids = false; game.jokers = [];
  assert.deepEqual(introSlides(quiz, game).map((s) => s.kind), ['title', 'cat', 'cat']);
  assert.equal(createGame(quiz, { teams: [{ name: 'Rot' }] }).intro, null);

  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};
  assert.deepEqual(game.intro, { step: 0 });
  engine.introStep(-1);
  assert.equal(game.intro.step, 0);
  engine.introStep(1); engine.introStep(1);
  assert.equal(game.intro.step, 2);
  engine.introStep(1); // nach der letzten Folie → Brett
  assert.equal(game.intro, null);
  engine.toggleIntro(true);
  engine.openQuestion('a1'); // Feld öffnen beendet das Intro
  assert.equal(game.intro, null);
  engine.dispose();
});

// ---------------------------------------------------------------- Handys

const engineMod = await import('../src/renderer/game/engine.js');
const { phoneState, phoneView, questionSource } = engineMod;
const { phoneModeFor, parentsPoints, choiceCorrect } = await import('../src/shared/model.js');

function phoneEngine(questions, answerMode = 'team', jokers = []) {
  const quiz = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'A', answerMode, questions, kidsQuestions: [{ id: 'k1', points: 50, answer: 'k' }] }] });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }, { name: 'Grün' }], jokers: false, phones: true });
  game.jokers = jokers;
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};
  const [rot, blau, gruen] = game.teams.map((t) => t.id);
  return { quiz, engine, game, rot, blau, gruen, scores: () => teamScores(game), done: () => engine.dispose() };
}

await test('Handy-Modus nach Fragetyp', () => {
  assert.equal(phoneModeFor({ type: 'standard' }), 'buzzer');
  assert.equal(phoneModeFor({ type: 'reveal' }), 'input');
  assert.equal(phoneModeFor({ type: 'estimate' }), 'input');
  assert.equal(phoneModeFor({ type: 'blitz', phoneMode: 'buzzer' }), 'off');
  assert.equal(phoneModeFor({ type: 'standard' }, true), 'off');
  assert.equal(phoneModeFor({ type: 'standard', phoneMode: 'input' }), 'input');
  assert.equal(normalizeQuiz({ format: 'bibelquiz', categories: [{ questions: [{ phoneMode: 'quatsch' }] }] }).categories[0].questions[0].phoneMode, 'auto');
});

await test('Buzzer: erster drückt, falsch → nächster, richtig → Punkte', () => {
  const { quiz, engine, game, rot, blau, gruen, scores, done } = phoneEngine([{ id: 'q1', points: 100, answer: 'x' }]);
  engine.openQuestion('q1');
  assert.equal(game.current.phone.mode, 'buzzer');
  assert.equal(engine.phoneBuzz(gruen).ok, false); // Frage noch nicht gezeigt
  engine.next();
  engine.phoneBuzz(gruen); engine.phoneBuzz(rot); engine.phoneBuzz(gruen);
  assert.deepEqual(phoneState(quiz, game).queue, [gruen, rot]);
  assert.equal(phoneState(quiz, game).active, gruen);
  engine.judge(false); // J/N gehen an das Team am Buzzer
  assert.equal(phoneState(quiz, game).active, rot);
  assert.equal(engine.phoneBuzz(gruen).ok, true); // nochmal drücken ändert nichts
  assert.deepEqual(phoneState(quiz, game).queue, [rot]);
  engine.judge(true);
  assert.equal(scores()[rot], 100);
  assert.equal(scores()[gruen], 0);
  assert.equal(game.current.phase, 'answer');
  assert.equal(engine.phoneBuzz(blau).ok, false);
  engine.phoneReset();
  assert.equal(scores()[rot], 0);
  assert.equal(phoneState(quiz, game).active, gruen);
  done();
});

await test('Buzzer auf Jokerfeld: richtig doppelt, falsch halber Abzug', () => {
  const { engine, rot, blau, scores, done } = phoneEngine([{ id: 'q1', points: 200, answer: 'x' }], 'team', ['q1']);
  engine.openQuestion('q1'); engine.next();
  engine.phoneBuzz(rot); engine.phoneBuzz(blau);
  engine.phoneJudge(false); engine.phoneJudge(true);
  assert.equal(scores()[rot], -100);
  assert.equal(scores()[blau], 400);
  done();
});

await test('Timer: Handys sehen den Balken, nach Ablauf ist die Frage zu', () => {
  const { quiz, engine, game, rot, blau, gruen, done } = phoneEngine([
    { id: 'q1', type: 'reveal', points: 300, answer: 'Mose', hints: ['a', 'b'] },
    { id: 'q2', points: 100, answer: 'x' },
  ]);
  engine.sound.playEffect = () => {};
  engine.openQuestion('q1'); engine.next();
  assert.equal(phoneView(quiz, game).question.timer, null); // ohne Timer alles wie bisher
  engine.toggleTimer(30);
  const t = phoneView(quiz, game).question.timer;
  assert.equal(t.seconds, 30);
  assert.equal(t.endsAt, game.timer.endsAt); // Endzeitpunkt geht mit
  assert.equal(engine.phoneAnswer(rot, 'Mose').ok, true); // vor Ablauf: zählt
  game.timer.endsAt = Date.now() - 1; // Zeit um, noch bevor der Takt es merkt
  assert.equal(engine.phoneAnswer(blau, 'Mose').ok, false); // späte Eingabe wird abgewiesen
  assert.equal(phoneView(quiz, game).question.timer, null); // kein Balken mehr, auch vor dem Takt
  engine.checkTimers();
  assert.equal(game.timer.done, true);
  const v = phoneView(quiz, game).question;
  assert.equal(v.open, false);
  assert.equal(v.closed, true);
  assert.equal(v.timer, null); // Balken weg
  assert.equal(engine.phoneAnswer(gruen, 'Mose').ok, false);
  assert.deepEqual(Object.keys(game.current.phone.answers), [rot]);
  engine.toggleTimer(); // Timer ausschalten: Frage bleibt zu
  assert.equal(engine.phoneAnswer(gruen, 'Mose').ok, false);
  engine.toggleTimer(30); // neu starten: wieder offen
  assert.equal(engine.phoneAnswer(gruen, 'Mose').ok, true);
  // nächste Frage (Buzzer): alles wieder offen, kein Balken
  engine.closeQuestion();
  engine.openQuestion('q2'); engine.next();
  assert.equal(game.timer, null);
  assert.equal(phoneView(quiz, game).question.open, true);
  engine.toggleTimer(30);
  assert.equal(engine.phoneBuzz(rot).ok, true); // vor Ablauf: zählt
  assert.equal(phoneState(quiz, game).active, rot); // der Timer steht, solange Rot antwortet (eigener Test unten)
  engine.phoneJudge(false); // falsch: die Restzeit läuft weiter
  game.timer.endsAt = Date.now() - 1;
  engine.checkTimers();
  assert.equal(engine.phoneBuzz(blau).ok, false);
  engine.closeQuestion();
  // Timer läuft schon im Intro ab: die Frage bleibt offen
  engine.openQuestion('q1'); engine.toggleTimer(30);
  game.timer.endsAt = Date.now() - 1;
  engine.checkTimers();
  engine.next();
  assert.equal(phoneView(quiz, game).question.open, true);
  assert.equal(engine.phoneAnswer(rot, 'Mose').ok, true);
  engine.toggleTimer(30); // abgelaufener Intro-Timer: T startet sofort neue Zeit
  assert.equal(game.timer?.done, false);
  done();
  // abgelaufener Timer aus einem gespeicherten Spiel schließt nichts
  const again = new GameEngine(quiz, { ...game, timer: { endsAt: Date.now() - 60000, seconds: 30, done: false } }, {});
  assert.equal(again.game.timer, null);
  again.dispose();
});

await test('Timer: steht beim Buzzern, läuft nach „Falsch“ mit der Restzeit weiter', () => {
  const { quiz, engine, game, rot, blau, gruen, done } = phoneEngine([{ id: 'q1', points: 100, answer: 'x' }]);
  engine.sound.playEffect = () => {};
  engine.openQuestion('q1'); engine.next();
  engine.toggleTimer(30);
  game.timer.endsAt = Date.now() + 9000;
  engine.phoneBuzz(rot);
  assert.equal(game.timer.paused, true);
  assert.ok(game.timer.left > 8000 && game.timer.left <= 9000);
  const v = phoneView(quiz, game).question;
  assert.ok(v.timer.paused && v.timer.left === game.timer.left && !v.closed);
  engine.checkTimers(); // läuft nicht ab
  assert.equal(game.timer.done, false);
  engine.phoneBuzz(blau); // reiht sich ein, Timer steht weiter
  const { left } = game.timer;
  engine.phoneJudge(false); // Rot falsch → Blau ist dran
  assert.equal(game.timer.left, left);
  // Neustart der App: angehaltener Timer bleibt erhalten
  const again = new GameEngine(quiz, structuredClone(game), {});
  assert.equal(again.game.timer.left, left);
  again.dispose();
  const gone = new GameEngine(quiz, { ...structuredClone(game), current: null }, {}); // Frage inzwischen weg
  assert.equal(gone.game.timer, null);
  gone.dispose();
  engine.phoneJudge(false); // Blau falsch, niemand wartet → Restzeit läuft
  assert.ok(!game.timer.paused && Math.abs(game.timer.endsAt - Date.now() - left) < 200);
  assert.equal(engine.phoneBuzz(gruen).ok, true);
  assert.equal(game.timer.paused, true);
  engine.phoneJudge(false); // alle falsch → Timer still weg
  assert.equal(game.timer, null);
  engine.phoneReset();
  engine.toggleTimer(30); // von Hand gestartet, während jemand antwortet: steht gleich
  assert.equal(game.timer.paused, true);
  engine.phoneJudge(true);
  assert.equal(game.timer, null);
  done();
});

await test('Bühne: Handy-Verbindungen zeichnen eine offene Frage nicht neu', () => {
  const { engine, game, done } = phoneEngine([{ id: 'q1', points: 100, answer: 'x' }]);
  const a = { clients: { t: 1 } }; const b = { clients: { t: 0 } };
  assert.notEqual(stageKey(game, null, a), stageKey(game, null, b)); // am Brett sichtbar
  engine.openQuestion('q1');
  assert.equal(stageKey(game, null, a), stageKey(game, null, b));
  done();
});

await test('Eingabe: erstes richtiges Team gewinnt, einloggen ist endgültig', () => {
  const { quiz, engine, game, rot, blau, gruen, scores, done } = phoneEngine([{ id: 'q1', type: 'reveal', points: 300, answer: 'Mose', hints: ['a', 'b'] }]);
  engine.openQuestion('q1'); engine.next(); engine.next(); // Hinweis 1
  assert.equal(engine.phoneAnswer(gruen, '  Mose ').ok, true);
  assert.equal(engine.phoneAnswer(gruen, 'Aaron').ok, false);
  assert.equal(engine.phoneAnswer(rot, '').ok, false);
  engine.next(); // Hinweis 2
  engine.phoneAnswer(rot, 'Aaron');
  engine.phoneAnswer(blau, 'mose');
  assert.equal(game.current.phone.answers[gruen].text, 'Mose');
  assert.equal(game.current.phone.answers[gruen].after, 1);
  assert.equal(game.current.phone.answers[blau].after, 2);
  assert.deepEqual(phoneState(quiz, game).order, [gruen, rot, blau]);
  // passende Antworten sind vorab angekreuzt, die Moderation kann umschalten
  assert.deepEqual(game.current.phone.marked, [gruen, blau]);
  assert.equal(game.current.phone.answers[rot].auto, false);
  engine.phoneMark(blau); engine.phoneMark(blau);
  engine.next(); // alle Hinweise gezeigt → Auflösen
  assert.equal(game.current.phase, 'answer');
  assert.deepEqual(game.current.phone.winners, [gruen]);
  assert.deepEqual([scores()[rot], scores()[blau], scores()[gruen]], [0, 0, 300]);
  // Handys sehen keine fremden Antworten
  const view = phoneView(quiz, game);
  assert.equal(JSON.stringify(view).includes('Aaron'), false);
  assert.equal(view.question.answer, 'Mose');
  done();
});

await test('Eingabe bei „Alle Teams“: jedes markierte Team bekommt Punkte', () => {
  const { engine, rot, blau, gruen, scores, done } = phoneEngine([{ id: 'q1', type: 'emoji', points: 100, answer: 'Jona', hints: ['🐟'] }], 'all');
  engine.openQuestion('q1'); engine.next();
  for (const id of [rot, blau, gruen]) engine.phoneAnswer(id, 'x');
  engine.phoneMark(rot); engine.phoneMark(gruen);
  engine.phoneFinish();
  assert.deepEqual([scores()[rot], scores()[blau], scores()[gruen]], [100, 0, 100]);
  done();
});

await test('Eingabe „jede richtige zählt“: alle markierten Teams bekommen Punkte', () => {
  const { quiz, engine, game, rot, blau, gruen, scores, done } = phoneEngine([
    { id: 'q1', type: 'reveal', points: 200, answer: 'Jona', hints: ['a'], phoneMode: 'inputAll' },
    { id: 'q2', type: 'reveal', points: 100, answer: 'Jona', hints: ['a'] },
  ]);
  engine.openQuestion('q1');
  assert.equal(game.current.phone.mode, 'input');
  assert.equal(phoneState(quiz, game).all, true);
  assert.match(phoneState(quiz, game).rule, /Jedes Team/);
  engine.next();
  for (const id of [rot, blau, gruen]) engine.phoneAnswer(id, 'x');
  engine.phoneMark(rot); engine.phoneMark(gruen);
  engine.phoneFinish();
  assert.deepEqual([scores()[rot], scores()[blau], scores()[gruen]], [200, 0, 200]);
  engine.closeQuestion();
  // im Spiel umschalten
  engine.openQuestion('q2');
  assert.equal(phoneState(quiz, game).all, false);
  engine.setPhoneMode('inputAll');
  assert.equal(phoneState(quiz, game).all, true);
  engine.next();
  engine.phoneAnswer(blau, 'y'); engine.phoneAnswer(rot, 'y');
  engine.phoneMark(blau); engine.phoneMark(rot);
  engine.phoneFinish();
  assert.deepEqual([scores()[rot], scores()[blau]], [300, 100]);
  assert.equal(phoneModeFor({ type: 'standard', phoneMode: 'inputAll' }), 'inputAll');
  assert.equal(normalizeQuiz({ format: 'bibelquiz', categories: [{ questions: [{ phoneMode: 'inputAll' }] }] }).categories[0].questions[0].phoneMode, 'inputAll');
  done();
});

await test('„Jede richtige zählt“: je früher, desto mehr Punkte (150 % → 100 %)', () => {
  const { hintPoints, phoneAnswerPoints } = engineMod;
  assert.deepEqual([0, 1, 2, 3, 4].map((a) => hintPoints(400, a, 3)), [600, 600, 500, 400, 400]); // Sigis Beispiel: 150/125/100 %
  assert.deepEqual([1, 2, 3, 4, 5].map((a) => hintPoints(200, a, 5)), [300, 280, 250, 230, 200]);
  assert.equal(hintPoints(400, 3, 1), 400);
  const { quiz, engine, game, rot, blau, gruen, scores, done } = phoneEngine([
    { id: 'q1', type: 'reveal', points: 400, answer: 'Jona', hints: ['a', 'b', 'c', 'd'], phoneMode: 'inputAll' },
    { id: 'q2', type: 'reveal', points: 400, answer: 'Jona', hints: ['a', 'b', 'c', 'd'] },
  ]);
  engine.openQuestion('q1');
  assert.match(phoneState(quiz, game).rule, /150 %/);
  engine.next(); engine.next(); // Hinweis 1
  engine.phoneAnswer(rot, 'Jona');
  engine.next(); // Hinweis 2
  engine.phoneAnswer(blau, 'Jona');
  engine.next(); // Hinweis 3
  engine.phoneAnswer(gruen, 'Jona');
  assert.equal(phoneAnswerPoints(quiz, game, blau), 530);
  engine.phoneFinish();
  assert.deepEqual([scores()[rot], scores()[blau], scores()[gruen]], [600, 530, 470]);
  assert.match(game.log.find((e) => e.teamId === rot).note || game.log.find((e) => e.teamId === rot).reason || JSON.stringify(game.log), /Hinweis 1/);
  engine.closeQuestion();
  // erste richtige gewinnt: keine Staffelung
  engine.openQuestion('q2');
  engine.next(); engine.next(); engine.next();
  engine.phoneAnswer(blau, 'Jona');
  engine.phoneFinish();
  assert.equal(scores()[blau], 930);
  done();
});

await test('Antwortabgleich: Tippfehler und Schreibweisen ja, andere Namen nein', () => {
  const ok = [
    ['Melchisedek', 'melchisedeck'], ['Ebed-Melech', 'Ebed Melek'], ['Obadja, der Hofmeister Ahabs', 'Obadia'],
    ['Elifas, Bildad und Zofar', 'Zophar, Eliphas und Bildad'], ['Jitro (auch Reguël genannt)', 'Reguel'], ['König Josia', 'Josia'],
    ['38 Jahre', '38'], ['Du großer Gott', 'du grosser gott'], ['Der Turmbau zu Babel', 'Turmbau zu Babel'],
    ['Hiskia; der Schatten an der Sonnenuhr ging zehn Stufen zurück', 'Hiskia'], ['Amos', 'Ich glaube Amos'], ['Kaleb', 'Caleb'],
    ['„… warum liegst du so arm in diesem Stall?“', 'warum liegst du so arm in diesem Stall'],
  ];
  const no = [
    ['Mose', 'Aaron'], ['Saul', 'Paul'], ['Elia', 'Elisa'], ['König Josia', 'Josua'], ['Elifas, Bildad und Zofar', 'Bildad'],
    ['276', '267'], ['38 Jahre', '39 Jahre'], ['Welch ein treuer Freund ist Jesus', 'Jesus'], ['Der Turmbau zu Babel', 'Babel'], ['Mose', ''],
  ];
  for (const [a, g] of ok) assert.equal(answerMatches(a, g), true, `${a} | ${g}`);
  for (const [a, g] of no) assert.equal(answerMatches(a, g), false, `${a} | ${g}`);
});

await test('Antwortabgleich: Stichworte bei Emoji-Titeln, Wort für Wort bei Wendungen', () => {
  const kw = { keywords: true };
  // Sigis Fall: Gleichnis in Emojis
  assert.equal(answerMatches('Vom Salz der Erde', 'ihr seid das Salz der Welt', kw), true);
  assert.equal(answerMatches('Vom Salz der Erde', 'Salz der Erde', kw), true);
  assert.equal(answerMatches('Vom Splitter und Balken im Auge', 'Splitter im Auge', kw), true);
  assert.equal(answerMatches('Der verlorene Groschen (Schlachter: Die verlorene Drachme)', 'verlorene Drachme', kw), true);
  assert.equal(answerMatches('Vom Salz der Erde', 'Ihr seid das Licht der Welt', kw), false);
  assert.equal(answerMatches('Der Turmbau zu Babel', 'Babel', kw), false);
  assert.equal(answerMatches('Der reiche Fischzug des Petrus', 'Petrus verleugnet Jesus dreimal', kw), false);
  assert.equal(answerMatches('Kain und Abel', 'Abel', kw), false);
  assert.equal(answerMatches('Daniel in der Löwengrube', 'Daniel im Feuerofen', kw), false);
  assert.equal(answerMatches('Daniel in der Löwengrube', 'Daniel in der Löwengrube', kw), true);
  // Zweitname in Klammern bleibt gültig, auch wenn er „Jesus“ heißt
  assert.equal(answerMatches('Immanuel (Jesus)', 'Jesus'), true);
  // ohne Stichwort-Abgleich (andere Fragearten) bleibt es streng
  assert.equal(answerMatches('Vom Salz der Erde', 'ihr seid das Salz der Welt'), false);
  // verschiedene Gleichnisse mit ähnlichem Namen, „(Gleichnis)“ ist keine eigene Lösung
  assert.equal(answerMatches('Der verlorene Sohn (Gleichnis)', 'Das verlorene Schaf', kw), false);
  assert.equal(answerMatches('Der verlorene Sohn (Gleichnis)', 'Das Gleichnis vom Sämann', kw), false);
  assert.equal(answerMatches('Die Witwe von Zarpath', 'Witwe zu Zarpath'), true);
  assert.equal(answerMatches('Auf dem Karmel', 'Seine Kamele'), false);
});

await test('Schätzfrage per Handy: Zahl nötig, nächster Tipp gewinnt', () => {
  const { engine, game, rot, blau, gruen, scores, done } = phoneEngine([{ id: 'q1', type: 'estimate', points: 200, answer: '969 Jahre', estimate: { value: 969 } }]);
  engine.openQuestion('q1'); engine.next();
  assert.equal(engine.phoneAnswer(rot, 'sehr alt').ok, false);
  engine.phoneAnswer(rot, '900'); engine.phoneAnswer(blau, 'ca. 1.000'); engine.phoneAnswer(gruen, '500');
  assert.equal(game.current.guesses[blau], 1000);
  engine.next();
  assert.deepEqual(game.current.phone.winners, [blau]);
  assert.equal(scores()[blau], 200);
  done();
});

await test('Entweder-Oder: Möglichkeiten, Lösung, Prüfung', async () => {
  const m = await import('../src/shared/model.js');
  const q = createQuestion('choice');
  assert.deepEqual(q.choice, { options: ['', '', '', ''], correct: 0 });
  assert.equal(q.points, 300);
  const read = (raw) => normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'E', questions: [raw] }] });
  const one = (raw) => read(raw).categories[0].questions[0];
  assert.deepEqual(one({ type: 'choice', choice: { options: ['a'], correct: 5 } }).choice, { options: ['a', ''], correct: 0 });
  assert.equal(one({ type: 'choice', choice: { options: ['a', 'b', 'c', 'd', 'e'], correct: 3 } }).choice.options.length, 4);
  const ok = one({ type: 'choice', choice: { options: ['Am Anfang', 'Im Anfang'], correct: 1 } });
  assert.equal(m.choiceCorrect(ok), 'Im Anfang');
  assert.equal(m.answerText(ok), 'Im Anfang'); // ohne Erklärung = richtige Möglichkeit
  assert.equal(m.answerText({ ...ok, answer: 'Johannes 1,1' }), 'Johannes 1,1');
  assert.equal(m.choiceLetter(1), 'B');
  assert.deepEqual(validateQuiz(read({ type: 'choice', choice: { options: ['Am Anfang', 'Im Anfang'], correct: 1 } })), []);
  assert.match(validateQuiz(read({ type: 'choice', choice: { options: ['nur eine', ''] } })).join(), /zwei Möglichkeiten/);
  assert.equal(phoneModeFor({ type: 'choice' }), 'inputAll');
  assert.equal(phoneModeFor({ type: 'choice', phoneMode: 'inputAll' }), 'inputAll');
});

await test('Bibelstellen lesen und Text aus der Lutherbibel 1912 holen', async () => {
  const b = await import('../src/shared/bible.js');
  const m = await import('../src/shared/model.js');
  assert.deepEqual(b.parseReference('Lukas 2,25–28; 2,36–38'), [
    { book: 'Lukas', chapter: 2, from: 25, to: 28 }, { book: 'Lukas', chapter: 2, from: 36, to: 38 }]);
  assert.deepEqual(b.parseReference('2. Mose 3,1; 2,18').map((p) => [p.book, p.chapter, p.from]), [['2. Mose', 3, 1], ['2. Mose', 2, 18]]);
  assert.deepEqual(b.parseReference('Maleachi ca. 430 v. Chr.'), []);
  assert.equal(b.hasPassage('Psalm 23'), true);
  assert.equal(b.hasPassage('S. Reimer'), false);
  assert.equal(b.hasPassage('Text: Paul Gerhardt'), false);
  const bible = await b.loadBible();
  assert.equal(bible.books.length, 66);
  // Luther-Zählung (die Vorlage zählt wie die King-James-Bibel)
  assert.match(b.passageText(bible, 'Micha 5,1')[0].verses[0].text, /^Und du Bethlehem Ephrata/);
  assert.match(b.passageText(bible, 'Maleachi 3,23')[0].verses[0].text, /Elia/);
  assert.match(b.passageText(bible, 'Jesaja 9,5')[0].verses[0].text, /^Denn uns ist ein Kind geboren/);
  assert.match(b.passageText(bible, 'Joh 1,1')[0].verses[0].text, /^Im Anfang war das Wort/);
  const long = b.passageText(bible, 'Psalm 119');
  assert.equal(long[0].verses.length, b.MAX_VERSES);
  assert.equal(long[0].cut, true);
  assert.equal(long[0].title, 'Psalm 119,1–12');
  assert.equal(m.passageRef({ reference: 'Jona 4,6', passage: '' }), 'Jona 4,6');
  assert.equal(m.passageRef({ reference: 'Jona 4,6', passage: '-' }), '');
  assert.equal(m.passageRef({ reference: 'Jona 4,6', passage: 'Jona 4,5–8' }), 'Jona 4,5–8');
});

await test('Quellen-Overlay: nach der Antwort erst Noten/Bibelstelle, dann zurück; Noten werden exportiert', () => {
  const quiz = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'A', questions: [
    { id: 'b1', points: 100, answer: 'x', reference: 'Jona 4,6' },
    { id: 's1', points: 100, answer: 'Lied', reference: 'S. Reimer', sheet: 'media/lied.pdf', sheetPages: ['media/lied-1.jpg'] },
    { id: 'n1', points: 100, answer: 'y', reference: 'ca. 400 Jahre' },
  ] }] });
  assert.deepEqual(collectMedia(quiz).sort(), ['media/lied-1.jpg', 'media/lied.pdf']);
  assert.deepEqual(questionSource(quiz.categories[0].questions[1]), { sheet: true, passage: false, any: true, groups: 1 });
  assert.equal(questionSource(quiz.categories[0].questions[2]).any, false);
  const game = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};
  engine.openQuestion('b1'); engine.next(); engine.next();
  assert.equal(game.current.phase, 'answer');
  engine.judge(true);
  engine.next();
  assert.equal(game.current.source, true); // Bibelstelle
  engine.back();
  assert.equal(game.current.source, false);
  engine.next();
  assert.equal(game.current.source, true);
  engine.toggleSource();
  assert.equal(game.current.source, false);
  engine.next();
  assert.equal(game.current, null); // zurück zum Brett
  quiz.categories[0].questions[1].sheetPages = ['a.jpg', 'b.jpg', 'c.jpg']; // 3 Seiten → 2 Ansichten
  assert.equal(questionSource(quiz.categories[0].questions[1]).groups, 2);
  engine.openQuestion('s1'); engine.next(); engine.next(); engine.judge(true);
  engine.next(); assert.equal(game.current.sourcePage, 0);
  engine.next(); assert.equal(game.current.sourcePage, 1);
  engine.back(); assert.equal(game.current.sourcePage, 0);
  engine.next(); engine.next();
  assert.equal(game.current, null);
  engine.openQuestion('n1'); engine.next(); engine.next(); engine.judge(true); engine.next();
  assert.equal(game.current, null); // ohne Quelle direkt zurück
  engine.dispose();
});

await test('Notenseiten: Ausschnitt, Markierungen, Ansichten; alte Daten bleiben lesbar', async () => {
  const m = await import('../src/shared/model.js');
  const quiz = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'A', questions: [
    { id: 'a', points: 100, answer: 'x', sheet: 'media/bild.jpg' },
    { id: 'b', points: 100, answer: 'x', sheet: 'media/l.pdf', sheetPages: ['media/alt.jpg', { file: 'media/neu.jpg', w: 2000, h: 3000, crop: { x: 0.1, y: 0.2, w: 0.8, h: 0.2 }, marks: [{ x: 0.3, y: 0.25, w: 0.2, h: 0.03 }, { x: 0.5, y: 0.5, w: 0, h: 0 }] }] },
  ] }] });
  const [a, b] = quiz.categories[0].questions;
  assert.deepEqual(a.sheetPages, [{ file: 'media/bild.jpg', w: null, h: null, crop: null, marks: [] }]); // Bild ohne Seiten → eine Seite
  assert.equal(b.sheetPages[0].file, 'media/alt.jpg');
  assert.equal(b.sheetPages[1].marks.length, 1); // zu kleine Markierung fällt weg
  assert.deepEqual(collectMedia(quiz).sort(), ['media/alt.jpg', 'media/bild.jpg', 'media/l.pdf', 'media/neu.jpg']);
  assert.ok(Math.abs(m.pageRatio(b.sheetPages[1]) - (0.8 * 2000) / (0.2 * 3000)) < 1e-9); // breiter Ausschnitt
  assert.equal(m.pageRatio(b.sheetPages[0]), null);
  assert.deepEqual(m.normalizeRect({ x: 0.9, y: 0, w: 0.5, h: 1 }), { x: 0.9, y: 0, w: 0.1, h: 1 }); // bleibt auf der Seite
  // hochformatige Seiten zu zweit, breite Ausschnitte einzeln
  const hoch = { file: 'h', w: 1000, h: 1400, crop: null, marks: [] };
  const quer = { file: 'q', w: 1000, h: 1400, crop: { x: 0, y: 0, w: 1, h: 0.3 }, marks: [] };
  assert.deepEqual(m.sheetGroups([hoch, hoch, hoch]), [[0, 1], [2]]);
  assert.deepEqual(m.sheetGroups([quer, hoch, hoch, quer]), [[0], [1, 2], [3]]);
  assert.deepEqual(m.sheetGroups([hoch, quer, hoch]), [[0], [1], [2]]);
  b.sheetPages = [quer, quer];
  assert.equal(questionSource(b).groups, 2);
});

await test('Bibeltext markieren: Hinweise bzw. richtige Entweder-Oder-Möglichkeit', async () => {
  const m = await import('../src/shared/model.js');
  const bib = await import('../src/shared/bible.js');
  const bible = await bib.loadBible();
  const choice = { type: 'choice', marks: [], hints: [], choice: { options: ['„Du Gott hörst mich.“', '„Du Gott siehst mich.“'], correct: 1 } };
  assert.deepEqual(m.markPhrases(choice), ['„Du Gott siehst mich.“']);
  assert.deepEqual(m.markPhrases({ type: 'reveal', marks: [], hints: ['a', ' '] }), ['a']);
  assert.deepEqual(m.markPhrases({ type: 'reveal', marks: ['-'], hints: ['a'] }), []);
  assert.deepEqual(m.markPhrases({ type: 'standard', marks: ['Mantel'], hints: [] }), ['Mantel']);
  const marked = (ref, phrases) => {
    const r = bib.markPassage(bib.passageText(bible, ref), phrases);
    return { found: r.found, texts: r.parts.flatMap((p) => p.verses.flatMap((v) => v.segments.filter((s) => s.mark).map((s) => s.text))), r };
  };
  assert.deepEqual(marked('1. Mose 16,13', m.markPhrases(choice)).texts, ['Du Gott siehst mich']); // Satzzeichen am Ende bleiben unmarkiert
  const j = marked('Josua 7,21', ['babylonischen Mantel', 'zweihundert Silberlinge', 'Goldstange']);
  assert.deepEqual(j.texts, ['babylonischen Mantel', 'zweihundert Silberlinge']);
  assert.equal(j.found, 2);
  // Text bleibt vollständig erhalten
  const v = j.r.parts[0].verses[0];
  assert.equal(v.segments.map((s) => s.text).join(''), v.text);
  // altertümliche Schreibweise (ein Buchstabe Unterschied) wird erkannt, ganz anderes nicht
  assert.equal(marked('Lukas 2,7', ['Krippe']).found, 1);
  assert.equal(marked('Lukas 2,7', ['Kamel']).found, 0);
  // Wendung über eine Versgrenze
  assert.equal(marked('Lukas 2,10–11', ['großer Freude, die allem Volk widerfahren wird; denn euch ist heute']).found, 1);
});

await test('Bibeltext kürzen: nur markierte Verse, sonst die ersten Verse', async () => {
  const bib = await import('../src/shared/bible.js');
  const bible = await bib.loadBible();
  // mehrere Abschnitte: der zweite wird nicht mehr weggelassen
  const parts = bib.passageText(bible, 'Hesekiel 40,1–12; Offenbarung 21,10–21', bib.STAGE_VERSES);
  assert.equal(parts.length, 2);
  const marked = bib.markPassage(parts, ['Jaspis']).parts;
  const short = bib.condensePassage(marked);
  assert.equal(short[0].verses.length, 0); // ohne Markierung nur die Überschrift
  assert.equal(short[0].title, 'Hesekiel 40,1–12');
  assert.deepEqual(short[1].verses.map((v) => v.n), [11]);
  assert.equal(short[1].verses[0].gap, true);
  assert.equal(short[1].cut, true);
  // nichts markiert: die ersten 12 Verse, Überschrift passt dazu
  const plain = bib.condensePassage(bib.markPassage(bib.passageText(bible, '1. Mose 1', bib.STAGE_VERSES), []).parts);
  assert.equal(plain[0].verses.length, bib.MAX_VERSES);
  assert.equal(plain[0].title, '1. Mose 1,1–12');
  assert.equal(plain[0].cut, true);
});

await test('Bibeltext markieren: Zahlwörter, alte Schreibweisen, Endungen, einzelne Schlüsselwörter', async () => {
  const bib = await import('../src/shared/bible.js');
  const bible = await bib.loadBible();
  const marked = (ref, phrases) => {
    const r = bib.markPassage(bib.passageText(bible, ref), phrases);
    return { found: r.found, texts: r.parts.flatMap((p) => p.verses.flatMap((v) => v.segments.filter((s) => s.mark).map((s) => s.text))) };
  };
  assert.equal(bib.numberWord('hundertundsiebenundzwanzig'), 127);
  assert.equal(bib.numberWord('hundertvierundvierzigtausend'), 144000);
  assert.equal(bib.numberWord('ein'), null);
  assert.equal(bib.numberWord('zwolf'), 12);
  // Ziffern ↔ Zahlwörter (auch über mehrere Wörter)
  assert.deepEqual(marked('Ester 1,1', ['127']).texts, ['hundert und siebenundzwanzig']);
  assert.deepEqual(marked('1. Mose 5,27', ['969 Jahre']).texts, ['neunhundert und neunundsechzig Jahre']);
  assert.deepEqual(marked('Offenbarung 7,4', ['144.000']).texts, ['hundertvierundvierzigtausend']);
  assert.deepEqual(marked('Richter 7,7', ['Mit 300 Männern']).texts, ['dreihundert Mann']);
  assert.deepEqual(marked('Johannes 6,13', ['12 Körbe']).texts, ['zwölf Körbe']);
  assert.equal(marked('Ester 1,1', ['128']).found, 0);
  // alte Schreibweise (Japheth) und Bindestrich-Namen
  assert.deepEqual(marked('1. Mose 6,10', ['Jafet']).texts, ['Japheth']);
  assert.deepEqual(marked('Rut 1,1', ['Bethlehem']).texts, ['Bethlehem-Juda']);
  // keine Wendung im Text: einzelne Hauptwörter, nicht „ging“ oder ähnliche Allerweltswörter
  assert.deepEqual(marked('Johannes 2,1–11', ['Wasser in Wein']).texts.sort(), ['Wasser', 'Wein']);
  assert.deepEqual(marked('Rut 1,1–2', ['Ich ging mit meiner Schwiegermutter nach Bethlehem.']).texts, ['Bethlehem-Juda']);
  // Name nicht mit einem ähnlichen klein geschriebenen Wort verwechseln, alte Form am Satzanfang aber finden
  assert.deepEqual(marked('1. Mose 7,1', ['Noah']).texts, ['Noah']);
  assert.equal(marked('1. Mose 16,13', ['Siehst mich']).found, 1);
});

await test('Entweder-Oder per Handy: nur Möglichkeiten antippen, richtige wird erkannt', () => {
  const { quiz, engine, game, rot, blau, gruen, scores, done } = phoneEngine([
    { id: 'q1', type: 'choice', points: 300, phoneMode: 'inputAll', answer: 'Johannes 1,1', choice: { options: ['Am Anfang', 'Im  Anfang'], correct: 1 } },
  ]);
  engine.openQuestion('q1');
  assert.equal(phoneView(quiz, game).question.options, null); // im Intro noch nichts verraten
  engine.next();
  assert.equal(phoneView(quiz, game).question.options, null); // erst die Frage allein
  engine.next();
  const view = phoneView(quiz, game).question;
  assert.equal(view.kind, 'choice');
  assert.deepEqual(view.options, ['Am Anfang', 'Im  Anfang']);
  assert.equal(engine.phoneAnswer(rot, 'Vielleicht').ok, false);
  assert.equal(engine.phoneAnswer(rot, 'Am Anfang').ok, true);
  assert.equal(engine.phoneAnswer(blau, 'Im  Anfang').ok, true);
  assert.equal(engine.phoneAnswer(gruen, 'Im Anfang').ok, true);
  assert.deepEqual(game.current.phone.marked.sort(), [blau, gruen].sort());
  engine.phoneFinish();
  assert.deepEqual([scores()[rot], scores()[blau], scores()[gruen]], [0, 300, 300]);
  assert.equal(phoneView(quiz, game).question.answer, 'Johannes 1,1');
  done();
});

await test('Entweder-Oder: Antwort vor den Möglichkeiten gibt 100 Extrapunkte', () => {
  const { quiz, engine, game, rot, blau, gruen, scores, done } = phoneEngine([
    { id: 'q1', type: 'choice', points: 300, choice: { options: ['Abraham', 'Isaak', 'Jakob', 'Josef'], correct: 2 } },
  ]);
  engine.openQuestion('q1');
  assert.equal(game.current.phone.all, true); // automatisch: jede richtige zählt
  engine.next();
  const v = phoneView(quiz, game).question;
  assert.equal(v.options, null);
  assert.equal(v.early, 100);
  assert.match(v.rule, /100 Extrapunkte/);
  assert.equal(engine.phoneAnswer(rot, 'jakob').ok, true); // freie Antwort, erkannt
  assert.equal(engine.phoneAnswer(gruen, 'Mose').ok, true); // freie Antwort, falsch
  assert.ok(game.current.phone.marked.includes(rot));
  assert.ok(!game.current.phone.marked.includes(gruen));
  engine.next(); // Möglichkeiten zeigen
  assert.equal(phoneView(quiz, game).question.early, 0);
  assert.equal(phoneView(quiz, game).question.options.length, 4);
  assert.equal(engine.phoneAnswer(blau, 'Irgendwas').ok, false);
  assert.equal(engine.phoneAnswer(blau, 'Jakob').ok, true);
  engine.next(); // auflösen
  assert.deepEqual([scores()[rot], scores()[blau], scores()[gruen]], [400, 300, 0]);
  assert.deepEqual(phoneView(quiz, game).question.gained, { [rot]: 400, [blau]: 300 });
  done();
});

await test('Entweder-Oder: zweiter Versuch nach früher Antwort zählt nur bei falscher erster Antwort (75 %)', () => {
  const { quiz, engine, game, rot, blau, gruen, scores, done } = phoneEngine([
    { id: 'q1', type: 'choice', points: 300, choice: { options: ['Abraham', 'Isaak', 'Jakob', 'Josef'], correct: 2 } },
  ]);
  engine.openQuestion('q1');
  engine.next();
  assert.equal(engine.phoneAnswer(rot, 'Jakob').ok, true); // früh richtig
  assert.equal(engine.phoneAnswer(blau, 'Mose').ok, true); // früh falsch
  assert.equal(engine.phoneAnswer(gruen, 'Esau').ok, true); // früh falsch
  assert.equal(engine.phoneAnswer(blau, 'Jakob').ok, false); // vor den Möglichkeiten kein zweiter Versuch
  engine.next(); // Möglichkeiten zeigen
  assert.equal(phoneView(quiz, game).question.secondPoints, 225);
  assert.equal(phoneView(quiz, game).question.answered[blau].second, false);
  assert.equal(engine.phoneAnswer(blau, 'Quatsch').ok, false); // nur Möglichkeiten
  assert.equal(engine.phoneAnswer(rot, 'Isaak').ok, true); // erste war richtig → bleibt 400
  assert.equal(engine.phoneAnswer(blau, 'Jakob').ok, true); // zweiter Versuch richtig → 225
  assert.equal(engine.phoneAnswer(gruen, 'Josef').ok, true); // zweiter Versuch falsch
  assert.equal(engine.phoneAnswer(blau, 'Josef').ok, false); // nur ein zweiter Versuch
  assert.equal(phoneView(quiz, game).question.answered[blau].second, true);
  engine.next(); // auflösen
  assert.deepEqual([scores()[rot], scores()[blau], scores()[gruen]], [400, 225, 0]);
  assert.deepEqual(game.current.phone.winners.sort(), [rot, blau].sort());
  done();
});

await test('Entweder-Oder ohne Handys: Richtig vor den Möglichkeiten → +100', () => {
  const { quiz, engine, game, rot, scores, done } = phoneEngine([
    { id: 'q1', type: 'choice', points: 300, choice: { options: ['a', 'b'], correct: 0 } },
    { id: 'q2', type: 'choice', points: 300, choice: { options: ['a', 'b'], correct: 0 } },
  ]);
  engine.setPhones(false);
  game.turnTeamId = rot;
  engine.openQuestion('q1');
  engine.next();
  engine.judge(true);
  assert.equal(scores()[rot], 400);
  engine.closeQuestion();
  game.turnTeamId = rot;
  engine.openQuestion('q2');
  engine.next(); engine.next(); // Möglichkeiten gezeigt
  assert.equal(game.current.phase, 'question');
  engine.judge(true);
  assert.equal(scores()[rot], 700);
  done();
});

await test('Kinderfrage: Eltern raten mit → 75 % der Punkte', () => {
  const { engine, game, rot, scores, done } = phoneEngine([{ id: 'q1', points: 100, answer: 'x' }]);
  assert.equal(parentsPoints(100), 75);
  assert.equal(parentsPoints(200), 150);
  assert.equal(parentsPoints(50), 40);
  engine.openQuestion('q1');
  engine.setParents(true); // nur bei Kinderfragen
  assert.ok(!game.current.parents);
  engine.closeQuestion();
  game.turnTeamId = rot;
  engine.openQuestion('k1'); // 50 Punkte
  engine.setParents(true);
  assert.equal(game.current.parents, true);
  engine.next();
  engine.judge(true);
  assert.equal(scores()[rot], 40);
  engine.setParents(false); // Punkte schon gebucht → bleibt
  assert.equal(game.current.parents, true);
  engine.closeQuestion();
  engine.setPlayed('k1', false);
  engine.openQuestion('k1');
  assert.ok(!game.current.parents); // gilt nur für diese Frage
  done();
});

await test('Antwortart umschalten und Kinderfrage ohne Handys', () => {
  const { engine, game, rot, done } = phoneEngine([{ id: 'q1', points: 100, answer: 'x' }]);
  engine.openQuestion('k1');
  assert.equal(game.current.phone, undefined);
  engine.openQuestion('q1');
  engine.setPhoneMode('input');
  assert.equal(game.current.phone.mode, 'input');
  engine.next(); engine.phoneAnswer(rot, 'x');
  engine.setPhoneMode('buzzer'); // schon eingeloggt → bleibt
  assert.equal(game.current.phone.mode, 'input');
  engine.setPhones(false);
  engine.closeQuestion(); engine.openQuestion('q1');
  assert.equal(game.current.phone, undefined);
  done();
});

await test('Weihnachtsquiz mit Handys: jede Frage spielbar, Kinderfragen und Blitzrunde ohne Handys', () => {
  const quiz = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(root, 'templates', 'weihnachtsquiz', 'quiz.json'), 'utf8')));
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }, { name: 'Grün' }], jokers: false, phones: true });
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};
  const [rot, blau] = game.teams.map((t) => t.id);
  const modes = {};
  for (const cat of quiz.categories) {
    for (const q of cat.kidsQuestions) {
      engine.openQuestion(q.id);
      assert.equal(game.current.phone, undefined, `Kinderfrage ${q.id}`);
      engine.closeQuestion();
    }
    for (const q of cat.questions) {
      engine.openQuestion(q.id);
      const mode = game.current.phone?.mode || 'off';
      modes[cat.name] = mode;
      if (mode === 'buzzer') {
        engine.next();
        assert.equal(engine.phoneBuzz(rot).ok, true, q.id);
        engine.judge(true);
      } else if (mode === 'input') {
        engine.next();
        if (q.type === 'choice' && q.choice.early !== false) engine.next(); // Möglichkeiten zeigen
        const guess = q.type === 'estimate' ? String(estimateValue(q)) : q.type === 'choice' ? choiceCorrect(q) : q.answer;
        assert.equal(engine.phoneAnswer(blau, guess).ok, true, q.id);
        if (q.type !== 'estimate') assert.ok(game.current.phone.marked.includes(blau), `Lösung nicht erkannt: ${q.id}`);
        else engine.phoneMark(blau);
        engine.phoneFinish();
      }
      if (mode !== 'off') assert.equal(game.current.phase, 'answer', q.id);
      engine.closeQuestion();
    }
  }
  assert.deepEqual(modes, {
    'Weihnachten': 'input', 'Welches Lied?': 'input', 'Entweder-Oder': 'input', 'Bibelwissen': 'buzzer',
    'Wer bin ich?': 'input', 'Emojis': 'input', 'Schätzen': 'input', 'Blitzrunde': 'off',
  });
  const s = teamScores(game);
  assert.ok(s[rot] > 0 && s[blau] > 0);
  engine.dispose();
});

await test('Team wählt am Handy: nur das Team, das dran ist, nur offene Felder, öffnet die Frage', () => {
  const { quiz, engine, game, rot, blau, done } = phoneEngine([{ id: 'q1', points: 100, answer: 'x' }, { id: 'q2', points: 200, answer: 'y', label: 'Zwei' }]);
  assert.equal(phoneView(quiz, game).pick, null); // Einstellung aus
  assert.equal(engine.phonePick(rot, 'q1').ok, false);
  engine.setPhonePick(true);
  const pick = phoneView(quiz, game).pick;
  assert.equal(pick.teamId, rot);
  assert.deepEqual(pick.cats.map((c) => c.fields.map((f) => [f.id, f.label, f.kids])), [[['q1', '100', false], ['q2', 'Zwei', false]]]);
  game.kids = true;
  assert.deepEqual(phoneView(quiz, game).pick.cats[0].fields.map((f) => f.id), ['q1', 'q2', 'k1']);
  game.kids = false;
  assert.match(engine.phonePick(blau, 'q1').error, /anderes Team/);
  assert.equal(engine.phonePick(rot, 'k1').ok, false); // Kinderfragen nicht im Spiel
  assert.equal(engine.phonePick(rot, 'gibtsnicht').ok, false);
  assert.equal(game.current, null);
  assert.deepEqual(engine.phonePick(rot, 'q1'), { ok: true });
  assert.equal(game.current.qid, 'q1');
  assert.equal(game.current.phase, 'intro'); // ab hier weiter wie bisher am Moderationsplatz
  assert.equal(phoneView(quiz, game).pick, null);
  assert.equal(engine.phonePick(rot, 'q2').ok, false); // Frage offen → nichts aussuchen
  engine.next(); engine.next(); engine.next();
  engine.closeQuestion();
  game.played.q1 = true;
  const after = phoneView(quiz, game).pick;
  assert.equal(after.teamId, game.turnTeamId);
  assert.deepEqual(after.cats[0].fields.map((f) => f.id), ['q2']);
  assert.equal(engine.phonePick(after.teamId, 'q1').ok, false); // schon gespielt
  engine.setPhones(false);
  assert.equal(phoneView(quiz, game).pick, null);
  done();
});

await test('Team wählt am Handy: Einstellung beim Spielstart, Joker bleiben geheim, Kategorien ohne freie Felder fehlen', () => {
  const quiz = normalizeQuiz({ format: 'bibelquiz', categories: [
    { name: 'A', questions: [{ id: 'a1', points: 100, answer: 'x' }] },
    { name: 'B', questions: [{ id: 'b1', points: 100, answer: 'x' }] },
  ] });
  assert.equal(createGame(quiz, { teams: [{ name: 'Rot' }], phonePick: true }).phonePick, false); // ohne Handys aus
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }], phones: true, phonePick: true, jokers: true });
  assert.equal(game.phonePick, true);
  game.played.a1 = true;
  const pick = phoneView(quiz, game).pick;
  assert.deepEqual(pick.cats.map((c) => c.name), ['B']);
  assert.ok(!JSON.stringify(pick).includes('joker'));
  game.pause = true;
  assert.equal(phoneView(quiz, game).pick, null);
});

await test('Wählendes Team zuerst: Team tippt allein am Handy, Abgabe stoppt den Timer still, falsch → alle anderen', () => {
  const { quiz, engine, game, rot, blau, gruen, scores, done } = phoneEngine([
    { id: 'q1', points: 100, answer: 'Mose' },
    { id: 'q2', type: 'choice', points: 200, prompt: 'Wie viele?', choice: { options: ['40', '60', '84', '70'], correct: 2 } },
    { id: 'q3', type: 'estimate', points: 300, answer: '40', estimate: { value: 40 } },
  ]);
  const { turnSecondsOf, DEFAULT_TURN_SECONDS } = engineMod;
  let stops = 0;
  engine.sound.playEffect = () => { stops += 1; };
  assert.equal(game.turnFirst, false);
  assert.equal(DEFAULT_TURN_SECONDS, 45);
  engine.setTurnFirst(true);
  // Rot ist dran: nur Rot darf eintippen, die anderen warten
  engine.openQuestion('q1');
  let ps = phoneState(quiz, game);
  assert.equal(ps.mode, 'input');
  assert.equal(ps.first, rot);
  assert.equal(engineMod.phoneModeKey(game.current.phone), 'turnFirst');
  assert.equal(game.timer, null); // im Intro läuft noch nichts
  engine.next(); // Frage zeigen
  assert.equal(game.timer.seconds, 45);
  assert.match(engine.phoneAnswer(blau, 'Mose').error, /Rot antwortet zuerst/);
  assert.equal(phoneView(quiz, game).question.first, rot);
  // Rot gibt ab → Timer hört still auf (kein Ton)
  assert.equal(engine.phoneAnswer(rot, 'Aaron').ok, true);
  assert.equal(game.timer, null);
  assert.equal(stops, 0);
  assert.equal(phoneState(quiz, game).firstAnswer.text, 'Aaron');
  // Falsch → alle anderen dürfen, Timer neu, Rot nicht mehr
  engine.judge(false);
  ps = phoneState(quiz, game);
  assert.equal(ps.first, null);
  assert.equal(ps.firstWrong, rot);
  assert.equal(game.timer.seconds, 45);
  assert.equal(phoneView(quiz, game).question.firstWrong, rot);
  assert.match(engine.phoneAnswer(rot, 'Mose').error, /schon/);
  assert.equal(engine.phoneAnswer(gruen, 'Mose').ok, true);
  assert.ok(game.timer); // Blau fehlt noch, die Zeit läuft
  engine.next(); // auflösen: erste richtige gewinnt
  assert.equal(game.timer, null); // Sigis Fehler: Timer lief nach dem Auflösen weiter
  assert.equal(scores()[gruen], 100);
  assert.equal(scores()[blau] || 0, 0);
  assert.equal(scores()[rot] || 0, 0);
  engine.next(); engine.closeQuestion();
  assert.equal(game.turnTeamId, blau);

  // Entweder-Oder: Möglichkeiten erst nur fürs wählende Team; richtig → gleich auflösen
  engine.openQuestion('q2');
  assert.equal(phoneState(quiz, game).first, blau);
  engine.next(); engine.next(); // Frage, dann Möglichkeiten
  assert.ok(phoneView(quiz, game).question.options);
  assert.equal(engine.phoneAnswer(blau, '84').ok, true);
  assert.equal(game.current.phone.marked.includes(blau), true); // erkannt
  engine.next(); // „Weiter“ = bewerten wie angekreuzt
  assert.equal(game.current.phase, 'answer');
  assert.equal(scores()[blau], 200);
  engine.next(); engine.closeQuestion();

  // Schätzfrage: kein „zuerst“, alle tippen; Timer läuft trotzdem und schließt die Frage – mit Stoppton
  engine.openQuestion('q3');
  assert.equal(game.current.phone.first, undefined);
  engine.next();
  assert.equal(game.timer.seconds, 45);
  game.timer.endsAt = Date.now() - 1;
  engine.checkTimers();
  assert.equal(phoneState(quiz, game).closed, true);
  assert.equal(stops, 1);
  engine.next(); engine.closeQuestion();
  done();

  assert.equal(turnSecondsOf('60'), 60);
  assert.equal(turnSecondsOf('abc'), 45);
  assert.equal(turnSecondsOf(0), 5);
  assert.equal(turnSecondsOf(605), 600);
});

await test('Wählendes Team zuerst: Zeit um ohne Antwort, später Ablauf ohne Ton, Antwortmodus pro Frage', () => {
  const { quiz, engine, game, rot, blau, gruen, scores, done } = phoneEngine([
    { id: 'q1', points: 100, answer: 'x' },
    { id: 'q2', type: 'choice', points: 200, prompt: 'Wie viele?', choice: { options: ['40', '60', '84', '70'], correct: 2 } },
  ]);
  let stops = 0;
  engine.sound.playEffect = () => { stops += 1; };
  // Grundeinstellung aus – die Moderation wählt bei dieser Frage „zuerst“
  engine.openQuestion('q1');
  assert.equal(game.current.phone.mode, 'buzzer');
  engine.setPhoneMode('turnFirst');
  assert.equal(phoneState(quiz, game).first, rot);
  engine.next();
  assert.ok(game.timer); // Auto-Timer auch ohne Grundeinstellung
  game.timer.endsAt = Date.now() - 1;
  engine.checkTimers();
  assert.equal(stops, 1);
  assert.equal(phoneState(quiz, game).closed, true);
  assert.equal(engine.phoneAnswer(rot, 'x').ok, false);
  engine.firstJudge(false); // nichts abgegeben → für alle frei, Timer neu
  assert.equal(phoneState(quiz, game).closed, false);
  assert.equal(game.timer.done, false);
  // Prüfung kommt zu spät (Fenster im Hintergrund): kein Stoppton mehr
  game.timer.endsAt = Date.now() - 5000;
  engine.checkTimers();
  assert.equal(stops, 1);
  engine.closeQuestion();
  // Entweder-Oder (sonst „jede richtige“): nach falsch zählt jede richtige Antwort der anderen
  game.current = null;
  engine.setTurnFirst(true);
  engine.openQuestion('q2');
  assert.equal(phoneState(quiz, game).first, rot); // q1 war nicht aufgelöst → Rot ist noch dran
  engine.next(); engine.next();
  engine.phoneAnswer(rot, '40');
  engine.next(); // nicht erkannt → Weiter wertet nicht
  assert.equal(phoneState(quiz, game).first, rot);
  engine.judge(false); // N → falsch, alle anderen
  assert.equal(phoneState(quiz, game).firstWrong, rot);
  assert.ok(game.timer); // Timer für die anderen läuft
  engine.phoneAnswer(blau, '84');
  assert.ok(game.timer); // Grün fehlt noch
  engine.phoneAnswer(gruen, '84');
  assert.equal(game.timer, null); // alle, die durften, haben eingeloggt → Timer still weg
  engine.next();
  assert.deepEqual([scores()[blau], scores()[gruen], scores()[rot] || 0], [200, 200, 0]);
  engine.toggleTimer(); // auch ein von Hand gestarteter Timer verschwindet, sobald die Lösung zu sehen ist
  assert.equal(game.timer, null);
  // Umstellen nur, bis jemand eingeloggt hat
  engine.closeQuestion();
  done();
});

await test('Wählendes Team zuerst: nicht erkannt → Moderation entscheidet, Joker-Abzug, „Doch nicht falsch“, Entweder-Oder-Timer', () => {
  const { quiz, engine, game, rot, blau, scores, done } = phoneEngine([
    { id: 'q1', points: 200, answer: 'Moses' },
    { id: 'q2', type: 'choice', points: 200, prompt: 'Wie viele?', choice: { options: ['40', '60', '84', '70'], correct: 2 } },
  ], 'team', ['q1']);
  engine.setTurnFirst(true);
  engine.openQuestion('q1');
  engine.next();
  engine.phoneAnswer(rot, 'Mosche');
  engine.next(); // nicht erkannt: Weiter wertet nicht
  assert.equal(phoneState(quiz, game).first, rot);
  engine.judge(false); // N: falsch → Joker-Abzug
  assert.equal(scores()[rot], -100); // halbe Punkte
  engine.firstUndo(); // doch nicht falsch
  assert.equal(phoneState(quiz, game).first, rot);
  assert.equal(scores()[rot] || 0, 0);
  engine.judge(true);
  assert.equal(scores()[rot], 400); // Joker doppelt
  engine.next(); engine.closeQuestion();
  // Entweder-Oder: Timer erst mit den Möglichkeiten; Antwort vorher lässt den 2. Versuch mit Zeit zu
  engine.openQuestion('q2');
  engine.next();
  assert.equal(game.timer, null);
  engine.phoneAnswer(blau, 'sechzig');
  engine.next(); // Möglichkeiten
  assert.ok(game.timer);
  engine.phoneAnswer(blau, '84');
  assert.equal(game.timer, null);
  done();
});

await test('Ohrwurm: eigene Startstelle je Ausschnitt, ohne sie gilt die gemeinsame', () => {
  const clips = (audio) => audioClips({ audio }).map((c) => [c.start, c.seconds, c.own]);
  assert.deepEqual(clips({ start: 5, stages: [2, 4] }), [[5, 2, false], [5, 4, false]]);
  assert.deepEqual(clips({ start: 5, stages: [1.5, 2, 3], starts: [12.3, null, 0] }), [[12.3, 1.5, true], [5, 2, false], [0, 3, true]]);
  assert.deepEqual(clips({ start: null, stages: [2, 2, 2], starts: ['', -1, 'x'] }), [[0, 2, false], [0, 2, false], [0, 2, false]]);
  assert.deepEqual(clips({ start: 4, stages: [2, 2, 2], starts: [' ', false, []] }), [[4, 2, false], [4, 2, false], [4, 2, false]]);
  assert.deepEqual(clips({ stages: [2], starts: [1, 9] }), [[1, 2, true]]);
  // bleibt beim Laden und Speichern erhalten
  const saved = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'A', questions: [{ type: 'audio', audio: { file: 'media/x.wav', start: 0, stages: [1.5, 2], starts: [7, 0] } }] }] });
  assert.deepEqual(JSON.parse(JSON.stringify(saved)).categories[0].questions[0].audio.starts, [7, 0]);
  const { engine, game, rot, blau, scores, done } = phoneEngine([
    { id: 'q1', type: 'audio', points: 200, answer: 'Lied', phoneMode: 'inputAll', audio: { file: 'media/x.wav', start: 1, stages: [1.5, 2, 3], starts: [26, 20, 0] } },
    { id: 'q2', type: 'audio', points: 200, answer: 'Lied', audio: { file: 'media/x.wav', start: 7, stages: [2, 4] } },
  ]);
  const played = [];
  engine.sound.playClip = (...x) => played.push(x);
  engine.openQuestion('q1');
  engine.next();
  engine.next();
  engine.phoneAnswer(rot, 'Lied'); // nach Hinweis 1
  engine.replayAudio();
  engine.next();
  engine.next();
  engine.phoneAnswer(blau, 'Lied'); // nach Hinweis 3
  assert.deepEqual(played, [['media/x.wav', 26, 1.5], ['media/x.wav', 26, 1.5], ['media/x.wav', 20, 2], ['media/x.wav', 0, 3]]);
  assert.deepEqual([game.current.phone.answers[rot].after, game.current.phone.answers[blau].after], [1, 3]);
  engine.next(); // auflösen
  engine.next();
  assert.deepEqual([scores()[rot], scores()[blau]], [300, 200]); // Staffelung greift
  engine.closeQuestion();
  played.length = 0;
  engine.openQuestion('q2');
  engine.next(); engine.next(); engine.next();
  assert.deepEqual(played, [['media/x.wav', 7, 2], ['media/x.wav', 7, 4]]); // alte Quizze wie bisher
  done();
});

await test('Timer: erst nach dem letzten Hinweis, Länge nur am Brett, T nimmt die eingestellte Länge', () => {
  const { quiz, engine, game, rot, done } = phoneEngine([
    { id: 'q1', type: 'emoji', points: 200, answer: 'Salz der Erde', hints: ['🧂', '🌍'] },
    { id: 'q2', type: 'reveal', points: 400, answer: 'Jona', hints: ['a', 'b', 'c'] },
    { id: 'q3', type: 'audio', points: 300, answer: 'Lied', audio: { file: 'media/x.mp3', stages: [2, 4] } },
    { id: 'q4', points: 100, answer: 'x' },
  ]);
  engine.sound.playClip = () => {};
  engine.setTurnFirst(true);
  engine.setTurnSeconds(30);
  assert.equal(game.turnSeconds, 30);
  engine.openQuestion('q1');
  engine.setTurnSeconds(60); // während einer Frage: bleibt
  assert.equal(game.turnSeconds, 30);
  engine.next();
  assert.equal(game.timer, null); // noch kein Emoji zu sehen
  engine.next();
  assert.equal(game.timer, null);
  engine.next(); // letztes Emoji
  assert.equal(game.timer.seconds, 30);
  engine.closeQuestion();
  engine.openQuestion('q2');
  engine.next(); engine.next(); engine.next();
  assert.equal(game.timer, null);
  engine.next(); // letzter Hinweis
  assert.ok(game.timer);
  engine.closeQuestion();
  // Ohrwurm: erst, wenn der letzte Ausschnitt gespielt ist
  engine.openQuestion('q3');
  engine.next();
  engine.next(); // Ausschnitt 1
  engine.next(); // Ausschnitt 2 (letzter)
  assert.equal(game.timer, null);
  game.current.audioPlayingUntil = Date.now() - 1;
  engine.checkTimers();
  assert.equal(game.timer?.seconds, 30);
  engine.closeQuestion();
  // T startet mit der eingestellten Länge
  engine.setTurnFirst(false);
  engine.openQuestion('q4');
  engine.next();
  engine.toggleTimer();
  assert.equal(game.timer.seconds, 30);
  engine.toggleTimer();
  assert.equal(game.timer, null);
  done();
  // Kinderfragen: von selbst kein „zuerst“ und kein Timer
  game.current = null;
  const kid = new GameEngine(quiz, game, {});
  kid.flushSave = () => {}; kid.sound.playJingle = () => {};
  game.turnFirst = true;
  quiz.categories[0].kidsQuestions[0].phoneMode = 'buzzer';
  kid.openQuestion('k1');
  assert.equal(game.current.phone.first, undefined);
  kid.next();
  assert.equal(game.timer, null);
  kid.dispose();
  const q = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'A', questions: [{ id: 'a1', points: 100, answer: 'x' }] }] });
  assert.equal(createGame(q, { teams: [{ name: 'Rot' }], turnFirst: true }).turnFirst, false); // ohne Handys aus
  const g = createGame(q, { teams: [{ name: 'Rot' }], phones: true, turnFirst: true, turnSeconds: 60 });
  assert.equal(g.turnFirst, true);
  assert.equal(g.turnSeconds, 60);
  for (const a of ['setTurnFirst', 'setTurnSeconds', 'firstJudge', 'setPhoneMode']) assert.ok(engineMod.REMOTE_ACTIONS.has(a), a);
});

await test('Handy-Server: Feld aussuchen (/api/pick) geht an das Quiz', async () => {
  const { PhoneServer } = await import('../src/main/phones.js');
  const actions = [];
  const server = new PhoneServer({ onAction: async (msg) => (actions.push(msg), { ok: true }) });
  const { port } = await server.start(0, '127.0.0.1');
  try {
    const res = await (await fetch(`http://127.0.0.1:${port}/api/pick`, { method: 'POST', body: JSON.stringify({ teamId: 't1', qid: 'q7' }) })).json();
    assert.deepEqual(res, { ok: true });
    assert.deepEqual(actions, [{ type: 'pick', teamId: 't1', qid: 'q7' }]);
    const bad = await (await fetch(`http://127.0.0.1:${port}/api/pick`, { method: 'POST', body: 'kaputt' })).json();
    assert.equal(bad.ok, false);
    const page = await (await fetch(`http://127.0.0.1:${port}/`)).text();
    assert.match(page, /Sucht eine Kategorie aus/);
  } finally {
    await server.stop();
  }
});

await test('Zusatzfrage am Handy: alle Teams antworten, erkannte bekommen beim Auflösen die Bonuspunkte', async () => {
  const { createGame, GameEngine, phoneView, REMOTE_ACTIONS, teamScores } = await import('../src/renderer/game/engine.js');
  const { PhoneServer } = await import('../src/main/phones.js');
  const quiz = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'A', questions: [
    { id: 'q1', points: 200, answer: 'Mose', bonus: { points: 50, question: 'Wer war sein Bruder?', answer: 'Aaron' } },
  ] }] });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }, { name: 'Grün' }], jokers: false, phones: true });
  const [r, b, g] = game.teams.map((t) => t.id);
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};
  engine.openQuestion('q1');
  assert.equal(engine.phoneBonusAnswer(r, 'Aaron').ok, false); // noch keine Zusatzfrage
  engine.next(); engine.phoneBuzz(r); engine.phoneJudge(true); // Buzzer-Frage: Rot richtig
  if (game.current.phase !== 'answer') engine.next();
  assert.equal(game.current.phase, 'answer');
  assert.equal(phoneView(quiz, game).bonus, null);
  engine.toggleBonus(true);
  let v = phoneView(quiz, game);
  assert.equal(v.bonus.question, 'Wer war sein Bruder?');
  assert.equal(v.bonus.open, true);
  assert.equal(v.bonus.answer, ''); // Lösung noch nicht
  assert.equal(engine.phoneBonusAnswer(b, 'aaron').ok, true); // auch ein nicht wählendes Team
  assert.equal(engine.phoneBonusAnswer(b, 'Mirjam').ok, false); // nur einmal
  assert.equal(engine.phoneBonusAnswer(g, 'Mirjam').ok, true);
  assert.equal(engine.phoneBonusAnswer(r, 'Aron').ok, true);
  v = phoneView(quiz, game, { includeTeamAnswers: true });
  assert.deepEqual(Object.keys(v.bonus.answered).sort(), [r, b, g].sort());
  assert.equal(v.bonus.teamAnswers[g].text, 'Mirjam');
  assert.equal('teamAnswers' in phoneView(quiz, game).bonus, false);
  assert.deepEqual(game.current.bonusPhone.marked, [b]); // „aaron“ erkannt, „Aron“ (noch) nicht
  engine.bonusMark(g); // Moderation verklickt sich …
  engine.bonusMark(g); // … und nimmt es zurück
  engine.bonusMark(r); // „Aron“ gilt
  const before = teamScores(game);
  engine.next(); // Antwort der Zusatzfrage zeigen → Bonuspunkte
  v = phoneView(quiz, game);
  assert.equal(v.bonus.answer, 'Aaron');
  assert.equal(v.bonus.open, false);
  assert.deepEqual(v.bonus.winners.sort(), [r, b].sort());
  const after = teamScores(game);
  assert.equal(after[r] - before[r], 50);
  assert.equal(after[b] - before[b], 50);
  assert.equal(after[g], before[g]);
  assert.equal(engine.phoneBonusAnswer(g, 'Aaron').ok, false); // zu
  engine.bonusFinish(); // kein zweites Mal Punkte
  assert.equal(teamScores(game)[r], after[r]);
  engine.bonusReset();
  assert.equal(teamScores(game)[b], before[b]);
  for (const a of ['bonusMark', 'bonusFinish', 'bonusReset']) assert.ok(REMOTE_ACTIONS.has(a), a);
  // Ohne Handys gibt es keine Eingabe
  const game2 = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false });
  const e2 = new GameEngine(quiz, game2, {});
  e2.flushSave = () => {};
  e2.openQuestion('q1'); e2.next(); e2.judge(true); e2.toggleBonus(true);
  assert.equal(game2.current.bonusPhone, undefined);
  e2.dispose();
  engine.dispose();
  // Handy-Server: Antwort mit bonus:true geht als 'bonus' an das Quiz, jedes Handy sieht nur die eigene Antwort
  const actions = [];
  const server = new PhoneServer({ onAction: async (msg) => (actions.push(msg), { ok: true }) });
  const { port } = await server.start(0, '127.0.0.1');
  try {
    server.setState({ gameId: 'g', teams: [], question: null, bonus: { id: 'q1:bonus', teamAnswers: { t1: { text: 'Aaron' } } } });
    assert.equal(JSON.parse(server.stateJsonFor('t1')).myBonus.text, 'Aaron');
    assert.equal(JSON.parse(server.stateJsonFor('t2')).myBonus, null);
    assert.equal('teamAnswers' in JSON.parse(server.stateJsonFor('t2')).bonus, false);
    await fetch(`http://127.0.0.1:${port}/api/answer`, { method: 'POST', body: JSON.stringify({ teamId: 't1', text: 'Aaron', bonus: true }) });
    assert.equal(actions.at(-1)?.type, 'bonus');
  } finally {
    await server.stop();
  }
});

await test('Handy-Server: Seite, Stand per SSE, Buzzer und Antwort', async () => {
  const { PhoneServer, lanAddress } = await import('../src/main/phones.js');
  assert.equal(lanAddress({ lo: [{ family: 'IPv4', address: '127.0.0.1', internal: true }], en0: [{ family: 'IPv4', address: '192.168.178.20', internal: false }] }), '192.168.178.20');
  const actions = [];
  let counts = null;
  const server = new PhoneServer({
    onAction: async (msg) => (actions.push(msg), { ok: msg.type === 'buzz' }),
    onClients: (c) => (counts = c),
  });
  const { port } = await server.start(0, '127.0.0.1');
  const base = `http://127.0.0.1:${port}`;
  try {
    const page = await fetch(base + '/');
    assert.equal(page.status, 200);
    assert.match(await page.text(), /BUZZ!/);
    server.setState({ gameId: 'g1', teams: [] });
    const ctrl = new AbortController();
    const sse = await fetch(base + '/api/events?team=t1', { signal: ctrl.signal });
    const reader = sse.body.getReader();
    const first = new TextDecoder().decode((await reader.read()).value);
    assert.match(first, /"gameId":"g1"/);
    assert.deepEqual(counts, { t1: 1 });
    server.setState({ gameId: 'g2', teams: [] });
    const second = new TextDecoder().decode((await reader.read()).value);
    assert.match(second, /"gameId":"g2"/);
    const buzz = await (await fetch(base + '/api/buzz', { method: 'POST', body: JSON.stringify({ teamId: 't1' }) })).json();
    assert.deepEqual(buzz, { ok: true });
    await fetch(base + '/api/answer', { method: 'POST', body: JSON.stringify({ teamId: 't1', text: 'Mose' }) });
    assert.deepEqual(actions, [{ type: 'buzz', teamId: 't1', text: '' }, { type: 'answer', teamId: 't1', text: 'Mose' }]);
    const bad = await (await fetch(base + '/api/answer', { method: 'POST', body: 'kein json' })).json();
    assert.equal(bad.ok, false);
    ctrl.abort();
  } finally {
    await server.stop();
  }
});

await test('Moderator-Tablet: Schlüssel, Spielstand, Aktionen, Medien und Programmdateien', async () => {
  const { PhoneServer } = await import('../src/main/phones.js');
  const calls = [];
  let modClients = null;
  const server = new PhoneServer({
    modToken: 'geheim-1234567890',
    onModCall: async (msg) => (calls.push(msg), { ok: msg.method === 'next' }),
    onModClients: (n) => (modClients = n),
    mediaFile: (quizId, rel) => {
      if (rel.includes('..')) throw new Error('Ungültiger Medienpfad');
      return path.join(root, 'templates', 'beispielquiz', rel);
    },
  });
  const { port } = await server.start(0, '127.0.0.1');
  const base = `http://127.0.0.1:${port}`;
  const k = '?k=geheim-1234567890';
  try {
    assert.match(server.modUrl || `http://x:${port}/mod${k}`, /\/mod\?k=geheim-1234567890$/);
    // ohne oder mit falschem Schlüssel: gesperrt
    assert.equal((await fetch(base + '/mod')).status, 403);
    assert.equal((await fetch(base + '/mod?k=falsch')).status, 403);
    assert.equal((await fetch(base + '/mod/api/events?k=geheim-123456789X')).status, 403);
    assert.equal((await fetch(base + '/mod/api/call', { method: 'POST', body: '{"method":"next"}' })).status, 403);
    // mit Schlüssel: 302 + HttpOnly-Cookie → Seite, Programmdateien, Medien
    const redir = await fetch(base + '/mod' + k, { redirect: 'manual' });
    assert.equal(redir.status, 302);
    assert.equal(redir.headers.get('location'), '/mod');
    const cookie = (redir.headers.get('set-cookie') || '').split(';')[0];
    assert.match(cookie, /^bibelquiz_mod=/);
    const page = await fetch(base + '/mod', { headers: { Cookie: cookie } });
    assert.equal(page.status, 200);
    assert.match(await page.text(), /remote\.js/);
    const js = await fetch(base + '/app/renderer/remote.js');
    assert.equal(js.status, 200);
    assert.match(js.headers.get('content-type'), /javascript/);
    assert.equal((await fetch(base + '/app/shared/model.js')).status, 200);
    assert.equal((await fetch(base + '/app/main/main.js')).status, 404); // Hauptprogramm wird nicht ausgeliefert
    assert.equal((await fetch(base + '/app/renderer/%2e%2e/main/main.js')).status, 404);
    assert.equal((await fetch(base + '/mod/media/quiz_x/media/arche.svg' + k)).status, 200);
    assert.equal((await fetch(base + '/mod/media/quiz_x/media/arche.svg')).status, 403);
    assert.equal((await fetch(base + '/mod/media/quiz_x/..%2fquiz.json' + k)).status, 404);
    // Spielstand per SSE: erst Quiz, dann Stand; danach nur Änderungen
    server.setMod('quiz', { id: 'q1', title: 'Test' });
    server.setMod('state', { quizId: 'q1', game: { n: 1 } });
    const ctrl = new AbortController();
    const sse = await fetch(base + '/mod/api/events' + k, { signal: ctrl.signal });
    const reader = sse.body.getReader();
    let text = '';
    while (!/"n":1/.test(text)) text += new TextDecoder().decode((await reader.read()).value);
    assert.ok(text.indexOf('event: quiz') < text.indexOf('event: state'));
    assert.equal(modClients, 1);
    server.setMod('state', { quizId: 'q1', game: { n: 2 } });
    text = new TextDecoder().decode((await reader.read()).value);
    assert.match(text, /event: state\ndata: .*"n":2/);
    // Aktionen gehen an den Laptop
    const res = await (await fetch(base + '/mod/api/call' + k, { method: 'POST', body: JSON.stringify({ method: 'next', args: [] }) })).json();
    assert.deepEqual(res, { ok: true });
    await fetch(base + '/mod/api/call' + k, { method: 'POST', body: JSON.stringify({ method: 'addExtraHint', args: ['Tipp', { show: true }] }) });
    assert.deepEqual(calls, [{ method: 'next', args: [] }, { method: 'addExtraHint', args: ['Tipp', { show: true }] }]);
    const bad = await (await fetch(base + '/mod/api/call' + k, { method: 'POST', body: 'kein json' })).json();
    assert.equal(bad.ok, false);
    // Handy-Seite bleibt unverändert erreichbar
    assert.equal((await fetch(base + '/')).status, 200);
    ctrl.abort();
  } finally {
    await server.stop();
  }
});

await test('Moderator-Tablet: Fernbedienungs-Engine liest selbst und schickt Aktionen weiter', async () => {
  const { remoteEngine, REMOTE_ACTIONS } = engineMod;
  const quiz = normalizeQuiz({ format: 'bibelquiz', categories: [{ name: 'A', questions: [{ id: 'q1', points: 100, answer: 'x', extraHints: ['a'] }] }] });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }], jokers: false });
  const sent = [];
  const engine = remoteEngine(quiz, game, (method, args) => (sent.push([method, args]), Promise.resolve({ ok: true })));
  assert.equal(engine.currentQuestion, null);
  assert.equal(engine.turnTeam.name, 'Rot');
  engine.openQuestion('q1');
  engine.addExtraHint('Neu', { show: true });
  assert.deepEqual(sent, [['openQuestion', ['q1']], ['addExtraHint', ['Neu', { show: true }]]]);
  assert.equal(game.current, null); // das Tablet ändert den Stand nicht selbst
  game.current = { qid: 'q1', phase: 'question', step: 0, extra: 0 };
  assert.equal(engine.currentQuestion.q.id, 'q1');
  assert.equal(engine.needsJudging(), true);
  assert.deepEqual(engine.awardsForCurrent(), []);
  assert.equal(engine.extraChanged(), false);
  assert.equal(engine.phoneBuzz, undefined); // Handy-Aktionen darf das Tablet nicht auslösen
  assert.equal(engine.flushSave, undefined);
  assert.ok(!REMOTE_ACTIONS.has('phoneAnswer'));
  for (const m of REMOTE_ACTIONS) assert.equal(typeof GameEngine.prototype[m], 'function', m);
  engine.dispose();
});

// ---------- Phase-1-Regressionstests (8 kritische Live-Abend-Bugs) ----------

await test('Bug 1 – Blitzrunde: „Ergebnis übernehmen“ bucht Punkte einmalig (inkl. Fallback und 0 Punkte)', () => {
  const { currentPoints } = engineMod;
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [{
      name: 'Blitz',
      questions: [
        { id: 'bl1', type: 'blitz', points: 0, blitz: { seconds: 30, pointsPerCorrect: 50, items: [{ q: 'A', a: '1' }, { q: 'B', a: '2' }, { q: 'C', a: '3' }] } },
        { id: 'bl2', type: 'blitz', points: 0, blitz: { seconds: 30, pointsPerCorrect: 50, items: [{ q: 'A', a: '1' }] } },
        { id: 'bl3', type: 'blitz', points: 0, blitz: { seconds: 30, pointsPerCorrect: 50, items: [{ q: 'A', a: '1' }] } },
      ],
    }],
  });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.sound.playEffect = () => {};
  engine.flushSave = () => {};
  const [rot, blau] = game.teams.map((t) => t.id);

  // 1) Ausgewähltes Blitz-Team (Blau) bekommt beim Übergang result → answer exakt einmal 100 Punkte
  engine.openQuestion('bl1');
  engine.blitzSetTeam(blau);
  engine.next(); // intro → ready
  engine.next(); // ready → running
  engine.blitzCorrect();
  engine.blitzSkip();
  engine.blitzCorrect();
  assert.equal(game.current.phase, 'result');
  assert.equal(currentPoints(quiz, game), 100);
  engine.next(); // result → answer (= Ergebnis übernehmen)
  assert.equal(game.current.phase, 'answer');
  assert.equal(teamScores(game)[blau], 100);
  assert.equal(teamScores(game)[rot], 0);
  assert.equal(game.log.length, 1);
  // Nächstes Weiter schließt die Frage ohne Doppelbuchung
  engine.next();
  assert.equal(game.current, null);
  assert.equal(game.played.bl1, true);
  assert.equal(teamScores(game)[blau], 100);

  // 2) Fallback auf aktives Team (jetzt Blau nach advanceTurn), wenn blitz.teamId leer ist
  engine.openQuestion('bl2');
  engine.blitzSetTeam(null);
  engine.next();
  engine.next();
  engine.blitzCorrect(); // 1 von 1 → result
  engine.next(); // result → answer
  assert.equal(teamScores(game)[blau], 150);
  // Manuelle Doppelbuchung verhindern: falls phase künstlich nochmal result wäre, darf nicht doppelt gebucht werden
  game.current.phase = 'result';
  engine.next();
  assert.equal(teamScores(game)[blau], 150);
  engine.next();

  // 3) 0 richtige Antworten: sauber abschließen ohne Crash und ohne 0-Punkte-Buchung
  const logBefore = game.log.length;
  engine.openQuestion('bl3');
  engine.next();
  engine.next();
  engine.blitzStop();
  assert.equal(currentPoints(quiz, game), 0);
  engine.next(); // result → answer
  assert.equal(game.current.phase, 'answer');
  assert.equal(game.log.length, logBefore);
  engine.next(); // answer → Brett
  assert.equal(game.current, null);
  assert.equal(game.played.bl3, true);
  engine.dispose();
});

await test('Bug 2 – Handy-/Tablet-Server: paralleler Start serialisiert Port & phonesPromise in main.js', async () => {
  const { PhoneServer } = await import('../src/main/phones.js');
  const server = new PhoneServer();
  try {
    const [a, b] = await Promise.all([
      server.start(0, '127.0.0.1'),
      server.start(0, '127.0.0.1'),
    ]);
    assert.equal(a.port, b.port);
    assert.ok(a.port > 0);
    const httpServer = server.server;
    const c = await server.start(0, '127.0.0.1');
    assert.equal(c.port, a.port);
    assert.equal(server.server, httpServer);
  } finally {
    await server.stop();
  }
  // Nach fehlgeschlagenem Start muss ein erneuter Start wieder möglich sein
  const retryServer = new PhoneServer();
  await assert.rejects(() => retryServer.start(0, '256.256.256.256'));
  assert.equal(retryServer.startPromise, null);
  try {
    const ok = await retryServer.start(0, '127.0.0.1');
    assert.ok(ok.port > 0);
  } finally {
    await retryServer.stop();
  }
  // main.js nutzt phonesPromise und setzt es im Fehlerfall zurück
  const mainSrc = fs.readFileSync(path.join(root, 'src', 'main', 'main.js'), 'utf8');
  assert.match(mainSrc, /let phonesPromise = null;/);
  assert.match(mainSrc, /if \(!phonesPromise\)/);
  assert.match(mainSrc, /phonesPromise = null;/);
  assert.ok(!/phones \|\|= new PhoneServer/.test(mainSrc));
});

await test('Bug 3 – Handy-Buzzer: Button-Referenz wird vor await gesichert und bei Fehler wieder aktiviert', async () => {
  const html = fs.readFileSync(path.join(root, 'src', 'phone', 'index.html'), 'utf8');
  const m = html.match(/async function buzz\(e\)\s*\{[\s\S]*?\n\}/);
  assert.ok(m, 'buzz(e) in src/phone/index.html nicht gefunden');
  const fnSrc = m[0];
  assert.match(fnSrc, /const btn = e\.currentTarget;/);
  assert.ok(!/e\.currentTarget\.disabled\s*=\s*false/.test(fnSrc), 'darf nach await nicht e.currentTarget nutzen');

  // Ausführen mit realistischer Event-Attrappe, bei der e.currentTarget nach await null wird
  const runBuzz = new Function('post', 'teamId', 'navigator', 'document', `${fnSrc}; return buzz;`);
  const errEl = { textContent: '' };
  const doc = { getElementById: (id) => (id === 'err' ? errEl : null) };
  const nav = { vibrate: () => {} };

  // Fall A: Server liefert { ok: false, error }
  const btnA = { disabled: false };
  const eventA = { currentTarget: btnA };
  const buzzA = runBuzz(async () => {
    eventA.currentTarget = null; // Browser setzt currentTarget nach Event-Dispatch auf null
    return { ok: false, error: 'Gerade ist kein Buzzer frei.' };
  }, 't1', nav, doc);
  await buzzA(eventA);
  assert.equal(btnA.disabled, false);
  assert.equal(errEl.textContent, 'Gerade ist kein Buzzer frei.');

  // Fall B: Netzwerkfehler / geworfene Exception
  const btnB = { disabled: false };
  const eventB = { currentTarget: btnB };
  const buzzB = runBuzz(async () => {
    eventB.currentTarget = null;
    throw new Error('NetworkError');
  }, 't1', nav, doc);
  await buzzB(eventB);
  assert.equal(btnB.disabled, false);
  assert.equal(errEl.textContent, 'Keine Verbindung zum Quiz.');
});

await test('Bug 4 – Entweder-Oder mit early: false: keine +100 Extrapunkte, kein 2. Versuch, richtiges Label', () => {
  const { phoneAnswerPoints, phoneView, isEarlyChoiceAnswer, phoneRule, findQuestion } = engineMod;
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [{
      name: 'Entweder',
      questions: [
        { id: 'c_noearly', type: 'choice', points: 300, prompt: 'Welches Tier?', choice: { options: ['Fisch', 'Vogel', 'Hund', 'Katze'], correct: 0, early: false } },
        { id: 'c_early', type: 'choice', points: 300, prompt: 'Welcher Prophet?', choice: { options: ['Jona', 'Elia', 'Mose', 'David'], correct: 0 } },
      ],
    }],
  });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }], jokers: false, phones: true });
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};
  const [rot, blau] = game.teams.map((t) => t.id);

  // 1) early: false – Möglichkeiten sind sofort sichtbar (step === 0, after === 0)
  engine.openQuestion('c_noearly');
  engine.next(); // intro → question
  const qNoEarly = findQuestion(quiz, 'c_noearly').q;
  assert.ok(!phoneRule(findQuestion(quiz, 'c_noearly'), 'input', game.current.phone).includes('Extrapunkte'));

  // Rot wählt richtig → 300 Punkte (NICHT 400!), early === false
  assert.equal(engine.phoneAnswer(rot, 'Fisch').ok, true);
  assert.equal(game.current.phone.answers[rot].after, 0);
  assert.equal(game.current.phone.answers[rot].early, false);
  assert.equal(isEarlyChoiceAnswer(qNoEarly, game.current.phone.answers[rot]), false);
  assert.equal(phoneAnswerPoints(quiz, game, rot), 300);

  // Blau wählt falsch → KEIN zweiter Versuch erlaubt!
  assert.equal(engine.phoneAnswer(blau, 'Vogel').ok, true);
  assert.equal(game.current.phone.answers[blau].early, false);
  const view = phoneView(quiz, game);
  assert.equal(view.question.answered[blau].early, false);
  assert.equal(engine.phoneAnswer(blau, 'Fisch').ok, false);
  assert.equal(game.current.phone.answers[blau].second, undefined);

  engine.phoneFinish();
  assert.equal(teamScores(game)[rot], 300);
  assert.equal(teamScores(game)[blau], 0);
  assert.ok(!game.log.at(-1).reason.includes('ohne Möglichkeiten'));

  // Abwärtskompatibilität für alte Spielstände ohne early-Feld
  assert.equal(isEarlyChoiceAnswer(qNoEarly, { after: 0 }), false);
  assert.equal(isEarlyChoiceAnswer(findQuestion(quiz, 'c_early').q, { after: 0 }), true);

  // 2) early: true (Standard) bleibt voll funktionsfähig (+100 und 2. Versuch)
  engine.closeQuestion();
  engine.openQuestion('c_early');
  engine.next(); // question (ohne Möglichkeiten)
  assert.equal(engine.phoneAnswer(rot, 'Jona').ok, true);
  assert.equal(game.current.phone.answers[rot].early, true);
  assert.equal(engine.phoneAnswer(blau, 'Elia').ok, true);
  engine.next(); // Möglichkeiten zeigen
  assert.equal(phoneView(quiz, game).question.answered[blau].early, true);
  assert.equal(engine.phoneAnswer(blau, 'Jona').ok, true); // 2. Versuch klappt
  assert.equal(phoneAnswerPoints(quiz, game, rot), 400);
  assert.equal(phoneAnswerPoints(quiz, game, blau), 225);
  engine.phoneFinish();
  assert.equal(teamScores(game)[rot], 700);
  assert.equal(teamScores(game)[blau], 225);
  engine.dispose();
});

await test('Bug 5 – Tastatur: QWERTZ Z / Ctrl+Z, repeat-Schutz und Escape-Overlay-Priorität', async () => {
  const { handleKey, keyInfo } = await import('../src/renderer/game/keys.js');
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [{ name: 'A', questions: [{ id: 'q1', points: 100, answer: 'x' }] }],
  });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false, phones: true });
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};

  const info = keyInfo({ code: 'KeyY', key: 'z', shiftKey: false, altKey: false, ctrlKey: true, metaKey: false, repeat: true });
  assert.deepEqual(info, { code: 'KeyY', key: 'z', shift: false, alt: false, ctrl: true, meta: false, repeat: true });

  // QWERTZ: Taste Z liefert code: 'KeyY', key: 'z' → Undo; Taste Y liefert code: 'KeyZ', key: 'y' → KEIN Undo
  engine.award(game.teams[0].id, 100, 'test');
  engine.award(game.teams[0].id, 100, 'test');
  engine.award(game.teams[0].id, 100, 'test');
  assert.equal(game.log.length, 3);
  assert.equal(handleKey(engine, { code: 'KeyZ', key: 'y' }), false); // Y auf QWERTZ darf nicht rückgängig machen
  assert.equal(game.log.length, 3);
  assert.equal(handleKey(engine, { code: 'KeyY', key: 'z' }), true); // Z auf QWERTZ
  assert.equal(game.log.length, 2);
  assert.equal(handleKey(engine, { code: 'KeyY', key: 'z', ctrl: true }), true); // Ctrl+Z auf Windows/QWERTZ
  assert.equal(game.log.length, 1);
  assert.equal(handleKey(engine, { code: 'KeyY', key: 'z', meta: true }), true); // Cmd+Z auf macOS/QWERTZ
  assert.equal(game.log.length, 0);

  // repeat-Schutz: gedrückt gehaltene Tasten werden ignoriert
  engine.openQuestion('q1');
  assert.equal(game.current.phase, 'intro');
  assert.equal(handleKey(engine, { code: 'Space', key: ' ', repeat: true }), false);
  assert.equal(game.current.phase, 'intro');
  assert.equal(handleKey(engine, { code: 'Space', key: ' ', repeat: false }), true);
  assert.equal(game.current.phase, 'question');

  // Escape schließt zuerst Overlays (Hilfe, QR-Beitritt, Punktestand), bevor closeQuestion() ausgelöst wird
  let helpOpen = true;
  const hooks = { closeOverlay: () => (helpOpen ? ((helpOpen = false), true) : false) };
  game.showJoin = true;
  game.showScores = true;
  assert.equal(handleKey(engine, { code: 'Escape', key: 'Escape' }, hooks), true);
  assert.equal(helpOpen, false);
  assert.ok(game.current, 'Frage bleibt offen nach Schließen der Hilfe');
  assert.equal(handleKey(engine, { code: 'Escape', key: 'Escape' }, hooks), true);
  assert.equal(game.showJoin, false);
  assert.ok(game.current, 'Frage bleibt offen nach Schließen des QR-Overlays');
  assert.equal(handleKey(engine, { code: 'Escape', key: 'Escape' }, hooks), true);
  assert.equal(game.showScores, false);
  assert.ok(game.current, 'Frage bleibt offen nach Schließen des Punktestands');
  assert.equal(handleKey(engine, { code: 'Escape', key: 'Escape' }, hooks), true);
  assert.equal(game.current, null, 'erst ohne offene Overlays schließt Escape die Frage');
  engine.dispose();
});

await test('Bug 6 – Moderator-Tablet (remote.js): quiz-SSE löst apply aus, keine Endlosschleife', async () => {
  const { createRemoteController } = await import('../src/renderer/remote.js');

  // 1) state kommt vor quiz; danach quiz-Update im laufenden Spiel; während loading ankommendes state wird genau einmal nachgereicht
  const mounts = [];
  const updates = [];
  const waits = [];
  let releaseMount = null;
  const ctrl = createRemoteController({
    mount: async (qid, remoteSub) => {
      mounts.push(qid);
      await new Promise((r) => { releaseMount = r; });
      remoteSub.subscribe((payload) => updates.push(payload));
    },
    waiting: (msg) => waits.push(msg),
    onError: (err) => { throw err; },
  });

  await ctrl.setState({ quizId: 'q1', game: { step: 1 }, phone: null, beamerOpen: false, selected: 'a1' });
  assert.equal(waits.length, 1);
  assert.equal(mounts.length, 0);

  // quiz-Event kommt an → mount startet
  const mountPromise = ctrl.setQuiz({ id: 'q1', title: 'V1' });
  assert.equal(mounts.length, 1);
  // Während mount läuft kommt ein neuer Spielstand rein (pending = true)
  await ctrl.setState({ quizId: 'q1', game: { step: 2 }, phone: { url: 'http://x' }, beamerOpen: true, selected: 'a2' });
  assert.equal(mounts.length, 1);
  releaseMount();
  await mountPromise;
  assert.equal(mounts.length, 1);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].game.step, 2);
  assert.equal(updates[0].selected, 'a2');

  // Weiteres quiz-Event während gemountet → erreicht listener sofort
  await ctrl.setQuiz({ id: 'q1', title: 'V2' });
  assert.equal(updates.length, 2);
  assert.equal(updates[1].quiz.title, 'V2');

  // 2) showPlay beendet früh ohne subscribe() → KEINE Endlosschleife!
  let emptyMounts = 0;
  const ctrlEmpty = createRemoteController({
    mount: async () => { emptyMounts++; },
    waiting: () => {},
    onError: () => {},
  });
  await ctrlEmpty.setQuiz({ id: 'q2', title: 'Test' });
  await ctrlEmpty.setState({ quizId: 'q2', game: { id: 'g1' } });
  assert.equal(emptyMounts, 1);

  // 3) mount wirft Fehler → onError einmalig, KEINE Endlosschleife!
  let errorCount = 0;
  let throwMounts = 0;
  const ctrlErr = createRemoteController({
    mount: async () => { throwMounts++; throw new Error('kaputt'); },
    waiting: () => {},
    onError: () => { errorCount++; },
  });
  await ctrlErr.setQuiz({ id: 'q3', title: 'Test' });
  await ctrlErr.setState({ quizId: 'q3', game: { id: 'g1' } });
  assert.equal(throwMounts, 1);
  assert.equal(errorCount, 1);
});

await test('Bug 7 – Audio (SoundPlayer.playClip): Async-Seek bricht nicht sofort ab und hängt nicht bei gleicher Position', async () => {
  const { SoundPlayer } = await import('../src/renderer/game/sound.js');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function mockAudio() {
    let time = 0;
    const listeners = new Map();
    const audio = {
      src: '',
      dataset: {},
      readyState: 4,
      volume: 1,
      paused: true,
      seeking: false,
      ended: false,
      playCalls: 0,
      pauseCalls: 0,
      pendingSeek: null,
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev).add(fn);
      },
      removeEventListener(ev, fn) {
        listeners.get(ev)?.delete(fn);
      },
      emit(ev) {
        for (const fn of [...(listeners.get(ev) || [])]) {
          listeners.get(ev).delete(fn);
          fn();
        }
      },
      get currentTime() { return time; },
      set currentTime(target) {
        if (target === time && !audio.ended) return; // schon exakt an dieser Position → kein seeked-Event
        audio.seeking = true;
        audio.pendingSeek = target;
      },
      completeSeek() {
        time = audio.pendingSeek;
        audio.seeking = false;
        audio.ended = false;
        audio.emit('seeked');
      },
      advance(t) { time = t; },
      play() {
        audio.paused = false;
        audio.playCalls++;
        return Promise.resolve();
      },
      pause() {
        audio.paused = true;
        audio.pauseCalls++;
      },
    };
    return audio;
  }

  // Fall A: Wiederholen nach vorherigem Ausschnitt-Ende (currentTime = 14 >= stopAt = 10.2)
  const clipA = mockAudio();
  clipA.advance(14);
  const playerA = new SoundPlayer((p) => p, clipA);
  let endedCount = 0;
  playerA.onClipEnded = () => { endedCount++; };
  playerA.playClip('song.mp3', 10, 0.2);
  await sleep(90); // Intervall wäre ohne Fix schon mehrfach gelaufen und hätte sofort pausiert
  assert.equal(clipA.paused, false, 'darf während laufendem Async-Seek nicht sofort pausieren');
  assert.equal(endedCount, 0);
  clipA.completeSeek();
  await sleep(60);
  assert.equal(clipA.paused, false, 'läuft nach seeked weiter');
  clipA.advance(10.25);
  await sleep(70);
  assert.equal(clipA.paused, true, 'pausiert sauber nach Ablauf der Ausschnittdauer');
  assert.equal(endedCount, 1);
  playerA.stop();

  // Fall B: Abspielen ab früherer Position nach Liedende (ended === true, currentTime = 180)
  const clipB = mockAudio();
  clipB.advance(180);
  clipB.ended = true;
  const playerB = new SoundPlayer((p) => p, clipB);
  playerB.playClip('song.mp3', 5, 0.2);
  await sleep(90);
  assert.equal(clipB.paused, false, 'darf nach Liedende während Seek nicht sofort abbrechen');
  clipB.completeSeek();
  clipB.advance(5.25);
  await sleep(70);
  assert.equal(clipB.paused, true);
  playerB.stop();

  // Fall C: currentTime ist bereits exakt start (0) → kein seeked-Event, darf trotzdem nicht hängen
  const clipC = mockAudio();
  const playerC = new SoundPlayer((p) => p, clipC);
  playerC.playClip('song.mp3', 0, 0.2);
  clipC.advance(0.25);
  await sleep(80);
  assert.equal(clipC.paused, true, 'muss auch ohne seeked-Event am Ausschnittende stoppen');
  playerC.stop();
});

await test('Bug 8 – Editor Typwechsel: behält Noten (sheet/sheetPages), Bibelstelle (passage) und Markierungen (marks)', async () => {
  const { convertQuestionType } = await import('../src/renderer/views/editor.js');
  const q = createQuestion('standard', 200);
  q.prompt = 'Welches Lied?';
  q.answer = 'Stille Nacht';
  q.reference = 'Lk 2,1-20';
  q.sheet = 'media/noten.pdf';
  q.sheetPages = [{ file: 'media/noten-1.png', w: 1200, h: 1600, crop: { x: 0.1, y: 0.2, w: 0.8, h: 0.5 }, marks: [{ x: 0.2, y: 0.3, w: 0.4, h: 0.1 }] }];
  q.passage = 'Lk 2,8-14';
  q.marks = ['Fürchtet euch nicht'];

  const asAudio = convertQuestionType(q, 'audio');
  assert.equal(asAudio.type, 'audio');
  assert.equal(asAudio.sheet, 'media/noten.pdf');
  assert.deepEqual(asAudio.sheetPages, q.sheetPages);
  assert.equal(asAudio.passage, 'Lk 2,8-14');
  assert.deepEqual(asAudio.marks, ['Fürchtet euch nicht']);

  const asChoice = convertQuestionType(asAudio, 'choice');
  assert.equal(asChoice.type, 'choice');
  assert.equal(asChoice.points, 300);
  assert.equal(asChoice.sheet, 'media/noten.pdf');
  assert.deepEqual(asChoice.sheetPages, q.sheetPages);
  assert.equal(asChoice.passage, 'Lk 2,8-14');
  assert.deepEqual(asChoice.marks, ['Fürchtet euch nicht']);

  // Teilweise/ältere Frage ohne sheet/sheetPages/passage/marks schreibt kein undefined
  const partial = { id: 'q_old', type: 'standard', points: 100, prompt: 'Alt', answer: 'Ja' };
  const converted = convertQuestionType(partial, 'reveal');
  assert.equal(converted.sheet, null);
  assert.deepEqual(converted.sheetPages, []);
  assert.equal(converted.passage, '');
  assert.deepEqual(converted.marks, []);
});

// ---------- Phase-2A-Regressionstests (12 Punkte) ----------

/** Minimaler DOM-Stub für Stage-/Beamer-Tests in Node (ohne Browser). */
function withFakeDom(fn) {
  const prevDoc = globalThis.document;
  function makeEl(tag) {
    const el = {
      tagName: String(tag).toUpperCase(),
      attrs: {},
      dataset: {},
      style: {
        _props: {},
        setProperty(k, v) { this._props[k] = String(v); },
        getPropertyValue(k) { return this._props[k] || ''; },
      },
      children: [],
      _text: '',
      isConnected: true,
      classList: {
        add(...cs) {
          const set = new Set((el.attrs.class || '').split(/\s+/).filter(Boolean));
          cs.forEach((c) => set.add(c));
          el.attrs.class = [...set].join(' ');
        },
        contains(c) { return (el.attrs.class || '').split(/\s+/).includes(c); },
      },
      setAttribute(k, v) {
        el.attrs[k] = String(v);
        if (k.startsWith('data-')) {
          const dk = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          el.dataset[dk] = String(v);
        }
      },
      getAttribute(k) { return el.attrs[k] ?? null; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; },
      _listeners: {},
      addEventListener(type, fn) { (el._listeners[type] ||= []).push(fn); },
      append(...nodes) {
        for (const n of nodes) {
          if (typeof n === 'string' || typeof n === 'number') el.children.push({ text: String(n) });
          else if (n) el.children.push(n);
        }
      },
      replaceChildren(...nodes) {
        el.children = [];
        el.append(...nodes);
      },
      get textContent() {
        if (el._text) return el._text;
        return el.children.map((c) => (c.text !== undefined ? c.text : c.textContent)).join('');
      },
      set textContent(v) {
        el._text = String(v);
        el.children = [];
      },
      querySelectorAll(sel) {
        const res = [];
        const match = (node) => {
          if (!node || node.text !== undefined) return false;
          if (sel.startsWith('.')) return node.classList.contains(sel.slice(1));
          if (sel.startsWith('[') && sel.endsWith(']')) return Object.hasOwn(node.attrs, sel.slice(1, -1));
          return node.tagName.toLowerCase() === sel.toLowerCase();
        };
        const walk = (node) => {
          for (const c of node.children || []) {
            if (match(c)) res.push(c);
            walk(c);
          }
        };
        walk(el);
        return res;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
    };
    return el;
  }
  globalThis.document = {
    createElement: makeEl,
    createElementNS: (_ns, tag) => makeEl(tag),
    querySelectorAll: () => [],
  };
  return Promise.resolve().then(() => fn(makeEl)).finally(() => {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  });
}

await test('Phase 2A.1 – Blitz-Countdown rendert aktuelle Restzeit (kein Flackern auf 30) & Liste behält Scroll', async () => {
  const { renderStage } = await import('../src/renderer/game/stage.js');
  await withFakeDom(() => {
    const quiz = normalizeQuiz({
      format: 'bibelquiz',
      categories: [{ name: 'Blitz', questions: [{ id: 'bl1', type: 'blitz', points: 0, blitz: { seconds: 30, pointsPerCorrect: 50, items: [{ q: 'A', a: '1' }] } }] }],
    });
    const game = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false });
    const endsAt = Date.now() + 12300;
    game.current = { qid: 'bl1', phase: 'running', blitz: { teamId: game.teams[0].id, correct: 3, index: 3, results: [], seconds: 30, endsAt } };
    const stage = renderStage({ quiz, game, mediaUrl: (p) => p });
    const countEl = stage.querySelector('.blitz-count');
    assert.ok(countEl);
    const displayed = Number(countEl.textContent);
    assert.ok(displayed >= 12 && displayed <= 13, `erwartet ~13 s statt 30, bekam ${displayed}`);
    assert.equal(countEl.classList.contains('low'), false);

    // Unter 5 Sekunden: low-Klasse sofort gesetzt
    game.current.blitz.endsAt = Date.now() + 3400;
    const stageLow = renderStage({ quiz, game, mediaUrl: (p) => p });
    const lowEl = stageLow.querySelector('.blitz-count');
    assert.ok(Number(lowEl.textContent) <= 4);
    assert.equal(lowEl.classList.contains('low'), true);
  });
  // Blitz-Listen-Scroll wird in play.js über update() erhalten
  const playSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'views', 'play.js'), 'utf8');
  assert.match(playSrc, /prevBlitzScroll/);
  assert.match(playSrc, /nextBlitzList\.scrollTop/);
});

await test('Phase 2A.2 – Schätz-Eingaben: Drafts & Fokus bleiben über update() erhalten', () => {
  const playSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'views', 'play.js'), 'utf8');
  assert.match(playSrc, /guessDrafts/);
  assert.match(playSrc, /data-guess-team/);
  assert.match(playSrc, /selectionStart/);
  assert.match(playSrc, /setSelectionRange/);
});

await test('Phase 2A.3 – undo() räumt cur.judge / cur.phone auf und aktualisiert stageKey()', () => {
  // Fall A: normale team-Bewertung
  const { engine, game, blau, done } = engineFor();
  engine.openQuestion('q1');
  engine.next();
  engine.judge(true);
  assert.equal(game.current.judge.done, true);
  assert.equal(teamScores(game)[blau], 100);
  const keyWithAward = stageKey(game);
  engine.undo();
  assert.equal(teamScores(game)[blau], 0);
  assert.equal(game.current.judge, null);
  assert.equal(engine.needsJudging(), true);
  assert.notEqual(stageKey(game), keyWithAward, 'stageKey muss sich nach undo() ändern, damit die +100-Pille verschwindet');
  done();

  // Fall B: Alle-Teams-Modus mit zwei Teams → 1. undo entfernt 2. Team, 2. undo setzt done zurück
  const all = engineFor('all');
  all.engine.openQuestion('q1');
  all.engine.next();
  all.engine.toggleTeamCorrect(all.rot);
  all.engine.toggleTeamCorrect(all.gruen);
  all.engine.finishJudging();
  const keyTwo = stageKey(all.game);
  all.engine.undo();
  assert.deepEqual(all.game.current.judge.others, [all.rot]);
  assert.notEqual(stageKey(all.game), keyTwo);
  all.engine.undo();
  assert.deepEqual(all.game.current.judge.others, []);
  assert.equal(all.game.current.judge.done, false);
  all.done();

  // Fall C: Handy-Buzzer + Handy-Eingabe
  const ph = phoneEngine([
    { id: 'q1', points: 200, answer: 'x' },
    { id: 'q2', type: 'reveal', points: 200, answer: 'Mose', hints: ['a'], phoneMode: 'inputAll' },
  ]);
  ph.engine.openQuestion('q1');
  ph.engine.next();
  ph.engine.phoneBuzz(ph.rot);
  ph.engine.phoneJudge(true);
  assert.equal(ph.game.current.phone.done, true);
  assert.deepEqual(ph.game.current.phone.winners, [ph.rot]);
  const keyBuzz = stageKey(ph.game);
  ph.engine.undo();
  assert.equal(ph.game.current.phone.done, false);
  assert.deepEqual(ph.game.current.phone.winners, []);
  assert.notEqual(stageKey(ph.game), keyBuzz);

  ph.engine.closeQuestion();
  ph.engine.openQuestion('q2');
  ph.engine.next();
  ph.engine.phoneAnswer(ph.rot, 'Mose');
  ph.engine.phoneAnswer(ph.blau, 'Mose');
  ph.engine.phoneFinish();
  assert.deepEqual(ph.game.current.phone.winners, [ph.rot, ph.blau]);
  ph.engine.undo();
  assert.deepEqual(ph.game.current.phone.winners, [ph.rot]);
  assert.equal(ph.game.current.phone.done, true);
  ph.engine.undo();
  assert.deepEqual(ph.game.current.phone.winners, []);
  assert.equal(ph.game.current.phone.done, false);
  ph.done();
});

await test('Phase 2A.4 – Beamer: Reset bei payload=null und Neuladen bei geändertem quizVersion', async () => {
  const { createBeamerRenderer } = await import('../src/renderer/views/beamer.js');
  await withFakeDom(async (makeEl) => {
    const root = makeEl('div');
    let title = 'Version 1';
    let loads = 0;
    const studio = {
      async loadQuiz(id) {
        loads++;
        return normalizeQuiz({ format: 'bibelquiz', id, title, categories: [{ name: 'A', questions: [{ id: 'q1', points: 100, answer: 'x' }] }] });
      },
      mediaUrl: (_id, rel) => rel,
    };
    const render = createBeamerRenderer(root, studio);
    const quiz = await studio.loadQuiz('qz1');
    loads = 0;
    const game = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false, intro: true });

    await render({ quizId: 'qz1', quizVersion: '2026-01-01T00:00:00Z', game, phone: null });
    assert.equal(loads, 1);
    assert.match(root.textContent, /Version 1/);

    // Identischer Stand → kein unnötiges Neuladen
    await render({ quizId: 'qz1', quizVersion: '2026-01-01T00:00:00Z', game, phone: null });
    assert.equal(loads, 1);

    // Zwei gleiche Stände, während das Quiz noch lädt (Beamer geht bei offener Frage auf): Das Bild muss trotzdem kommen
    const root2 = makeEl('div');
    const render2 = createBeamerRenderer(root2, studio);
    const same = { quizId: 'qz1', quizVersion: 'v', game, phone: null };
    await Promise.all([render2(same), render2(same)]);
    assert.match(root2.textContent, /Version 1/);
    loads = 1;

    // Spielende (payload = null) setzt lastKey und quiz zurück
    await render(null);
    assert.equal(root.textContent, 'Bibelquiz');

    // Derselbe Stand erneut → muss wieder neu laden & rendern (nicht bei „Bibelquiz“ hängen bleiben)
    await render({ quizId: 'qz1', quizVersion: '2026-01-01T00:00:00Z', game, phone: null });
    assert.equal(loads, 2);
    assert.match(root.textContent, /Version 1/);

    // Editor-Änderung bei gleicher quizId, aber neuem updatedAt/quizVersion → Quiz neu laden
    title = 'Version 2 (bearbeitet)';
    await render({ quizId: 'qz1', quizVersion: '2026-01-01T00:05:00Z', game, phone: null });
    assert.equal(loads, 3);
    assert.match(root.textContent, /Version 2 \(bearbeitet\)/);
  });
});

await test('Phase 2A.5 – Entweder-Oder: stabile Buchstaben & Korrektheit im Moderator-Panel', async () => {
  const { choiceAnswerItems } = await import('../src/renderer/views/play.js');
  // Leere Option dazwischen und doppelter Text dürfen Index/Buchstabe/Korrektheit nicht verfälschen
  const items = choiceAnswerItems({ options: ['Alpha', '', 'Gamma', 'Alpha'], correct: 3 });
  assert.deepEqual(items, [
    { text: 'Alpha', idx: 0, letter: 'A', correct: false },
    { text: 'Gamma', idx: 2, letter: 'C', correct: false },
    { text: 'Alpha', idx: 3, letter: 'D', correct: true },
  ]);
});

await test('Phase 2A.6 – Keine blockierenden confirm()/alert()-Aufrufe in play.js und setup.js', () => {
  for (const rel of ['src/renderer/views/play.js', 'src/renderer/views/setup.js']) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(!/\b(?:confirm|alert)\s*\(/.test(src), `${rel} enthält noch confirm() oder alert()`);
    assert.match(src, /\bchoose\(/, `${rel} nutzt choose()`);
  }
});

await test('Phase 2A.7 – Gespielte Felder bleiben gesperrt (und nach setPlayed(id, false) wieder spielbar)', () => {
  const { engine, game, rot, blau, gruen, done } = engineFor();
  assert.equal(game.turnTeamId, blau);
  // 1. Mal q1 spielen → Wechsel zu Grün
  engine.openQuestion('q1'); engine.next(); engine.judge(true); engine.closeQuestion();
  assert.equal(game.played.q1, true);
  assert.equal(game.turnTeamId, gruen);
  // Gespieltes Feld q1 lässt sich nicht mehr öffnen und verändert weder current noch turnTeamId
  engine.openQuestion('q1');
  assert.equal(game.current, null);
  assert.equal(game.turnTeamId, gruen);
  // Erst nach explizitem Freigeben per setPlayed(qid, false) wieder spielbar
  engine.setPlayed('q1', false);
  engine.openQuestion('q1');
  assert.equal(game.current.qid, 'q1');
  engine.closeQuestion(); // im Intro geschlossen → nicht wieder als gespielt markiert, Grün bleibt dran
  assert.equal(game.turnTeamId, gruen);
  // Noch ungespieltes q2 spielen → regulärer Wechsel zu Rot
  engine.openQuestion('q2'); engine.next(); engine.judge(true); engine.closeQuestion();
  assert.equal(game.turnTeamId, rot);
  done();
});

await test('Timer am Beamer: Balken in eigenem Streifen, läuft nach dem Neuzeichnen richtig weiter', async () => {
  const { renderStage } = await import('../src/renderer/game/stage.js');
  await withFakeDom(() => {
    const { engine, game, done } = engineFor();
    const draw = () => renderStage({ quiz: engine.quiz, game, mediaUrl: (p) => p });
    assert.equal(draw().querySelector('.timer-strip'), null);
    assert.equal(draw().querySelector('.has-timer'), null); // ohne Timer kein Platz verschenkt
    game.timer = { endsAt: Date.now() + 10000, seconds: 40, done: false };
    const stage = draw();
    assert.ok(stage.querySelector('.has-timer'), 'Frage und Brett machen Platz');
    assert.equal(stage.querySelector('.timer-strip').querySelector('.countdown').textContent, '10');
    const gone = parseInt(stage.querySelector('.timer-track').children[0].style.getPropertyValue('--gone'), 10);
    assert.ok(gone <= -30000 && gone > -30500, `30 von 40 s sind schon weg (${gone})`);
    game.timer.done = true;
    assert.equal(draw().querySelector('.timer-strip').classList.contains('done'), true);
    assert.equal(draw().querySelector('.countdown').textContent, '0');
    game.timer = null;
    done();
  });
});

await test('Phase 2A.8 – Finale: countUp()-Delay und gleich hohe Podeste bei Gleichstand', async () => {
  const { renderStage, countUp } = await import('../src/renderer/game/stage.js');
  // 1) Gleichstand auf Platz 1 → beide 1. Plätze bekommen Klasse 'first' und data-count-delay bei Sieger-Enthüllung
  await withFakeDom(() => {
    const { engine, game, rot, blau, gruen, done } = engineFor();
    engine.award(rot, 300);
    engine.award(blau, 300);
    engine.award(gruen, 100);
    engine.toggleFinale(true);
    engine.finaleStep(1); // 3. Platz
    engine.finaleStep(1); // geteilter 1. Platz (Slot links)
    engine.finaleStep(1); // geteilter 1. Platz (Slot Mitte, isNew!)
    const stage = renderStage({ quiz: engine.quiz, game, mediaUrl: (p) => p });
    const slots = stage.querySelectorAll('.podium-slot');
    assert.equal(slots.length, 3);
    assert.equal(slots[0].classList.contains('first'), true, 'zweiter 1. Platz steht genauso hoch wie erster (first)');
    assert.equal(slots[1].classList.contains('first'), true, 'erster 1. Platz hat Klasse first');
    assert.equal(slots[2].classList.contains('third'), true, 'dritter Platz hat Klasse third');
    const newWinnerScore = slots[1].querySelector('.podium-score');
    assert.equal(newWinnerScore.dataset.countDelay, '1600');
    done();
  });

  // 2) countUp() wartet data-count-delay ab, bevor hochgezählt wird
  const prevRaf = globalThis.requestAnimationFrame;
  let rafCalls = 0;
  globalThis.requestAnimationFrame = (cb) => {
    rafCalls++;
    return setTimeout(() => cb(performance.now() + 1000), 5);
  };
  try {
    const el = { dataset: { count: '300', countDelay: '50' }, textContent: '300', isConnected: true };
    countUp(el, 0);
    assert.equal(el.textContent, '0');
    assert.equal(rafCalls, 0, 'darf vor Ablauf von data-count-delay noch nicht hochzählen');
    await new Promise((r) => setTimeout(r, 90));
    assert.ok(rafCalls >= 1);
    assert.equal(el.textContent, '300');
  } finally {
    if (prevRaf === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = prevRaf;
  }
});

await test('Phase 2A.9 – Zahlenstrahl: Kollisionsschutz (150 vs 151) & Ausreißer-Schutz', async () => {
  const { numberLineLayout } = await import('../src/renderer/game/stage.js');
  const t = (id, value) => ({ team: { id, name: id, color: '#f00' }, value });

  // Fall A: Tipp 151 direkt neben Lösung 150 überlappt nicht mit der gelben Lösungspille oben
  const near = numberLineLayout(150, [t('a', 100), t('b', 151), t('c', 200)]);
  assert.equal(near.compressed, false);
  const tip151 = near.items.find((it) => it.value === 151);
  assert.ok(tip151.side === 'below' || tip151.tier > 0 || Math.abs(tip151.labelPct - near.targetPct) >= 12);

  // Fall B: Viele nahe Tipps um die Lösung → keine Überlappungen auf derselben Seite/Ebene
  const crowded = numberLineLayout(150, [t('a', 148), t('b', 149), t('c', 150), t('d', 151), t('e', 152)]);
  for (const side of ['above', 'below']) {
    for (const tier of [0, 1]) {
      const grp = crowded.items.filter((it) => it.side === side && it.tier === tier).sort((a, b) => a.labelPct - b.labelPct);
      for (let i = 1; i < grp.length; i++) {
        assert.ok(grp[i].labelPct - grp[i - 1].labelPct >= 12.5, `Überlappung ${side}/tier${tier}`);
      }
      if (side === 'above' && tier === 0) {
        for (const it of grp) assert.ok(Math.abs(it.labelPct - crowded.targetPct) >= 12, 'Überlappung mit Lösungspille');
      }
    }
  }

  // Fall C: Extremer Ausreißer (1.000.000) quetscht normale Tipps (120..180) nicht zusammen
  const outlier = numberLineLayout(150, [t('a', 120), t('b', 160), t('c', 180), t('d', 1000000)]);
  assert.equal(outlier.compressed, true);
  const p120 = outlier.items.find((it) => it.value === 120).axisPct;
  const p160 = outlier.items.find((it) => it.value === 160).axisPct;
  const p180 = outlier.items.find((it) => it.value === 180).axisPct;
  const pMil = outlier.items.find((it) => it.value === 1000000).axisPct;
  assert.ok(p120 < outlier.targetPct && outlier.targetPct < p160 && p160 < p180 && p180 < pMil, 'streng monoton');
  assert.ok(p180 - p120 >= 25, `Kernbereich zu gequetscht: ${(p180 - p120).toFixed(1)} %`);
});

await test('Phase 2A.10 – Antwortabgleich: Füllwort „auch“, Zahlwörter, Pnuël, 276 Menschen, keine Falsch-Positive', () => {
  // True positives
  assert.equal(answerMatches('Elymas (auch Bar-Jesus); der Statthalter Sergius Paulus', 'Bar-Jesus'), true);
  assert.equal(answerMatches('Elymas (auch Bar-Jesus); der Statthalter Sergius Paulus', 'Elymas'), true);
  assert.equal(answerMatches('Zwei', '2'), true);
  // Schlachter-Namensform in Klammern zählt auch
  assert.equal(answerMatches('Mardochai (Schlachter: Mordechai)', 'Mordechai'), true);
  assert.equal(answerMatches('Mardochai (Schlachter: Mordechai)', 'Mardochai'), true);
  assert.equal(answerMatches('Füchse (Schlachter: Schakale)', 'Schakale'), true);
  assert.equal(answerMatches('Mardochai (Schlachter: Mordechai)', 'Schlachter'), false);
  assert.equal(answerMatches('2', 'Zwei'), true);
  assert.equal(answerMatches('Zwölf Stämme', '12'), true);
  assert.equal(answerMatches('Vierzig Tage', '40 Tage'), true);
  assert.equal(answerMatches('Hundert', '100'), true);
  assert.equal(answerMatches('Pnuël (Peniël) am Jabbok', 'Pnuël'), true);
  assert.equal(answerMatches('Pnuël (Peniël) am Jabbok', 'Pnuel'), true);
  assert.equal(answerMatches('Pnuël (Peniël) am Jabbok', 'Peniël'), true);
  assert.equal(answerMatches('276', '276 Menschen'), true);
  assert.equal(answerMatches('Jedidja („Geliebter des Herrn“)', 'Jedidja'), true);
  assert.equal(answerMatches('Hiskia; der Schatten an der Sonnenuhr (Treppe des Ahas) ging zehn Stufen zurück', 'Hiskia'), true);

  // False positives sauber ausgeschlossen
  assert.equal(answerMatches('Hiskia; der Schatten an der Sonnenuhr (Treppe des Ahas) ging zehn Stufen zurück', 'Ahas'), false);
  assert.equal(answerMatches('Jedidja („Geliebter des Herrn“)', 'Herrn'), false);
  assert.equal(answerMatches('Michael', 'Michal'), false);
  assert.equal(answerMatches('Michal', 'Michael'), false);
  assert.equal(answerMatches('Simon', 'Simeon'), false);
  assert.equal(answerMatches('Simeon', 'Simon'), false);
  assert.equal(answerMatches('Gibeon', 'Gideon'), false);
  assert.equal(answerMatches('Gideon', 'Gibeon'), false);
  assert.equal(answerMatches('276', '267 Menschen'), false);
  assert.equal(answerMatches('Die eherne (bronzene) Schlange in der Wüste', 'eherne'), false);
});

await test('Phase 2A.11 – Lutherbibel 1912 bereinigt & Bibelstellen-Parser erweitert', async () => {
  const b = await import('../src/shared/bible.js');
  const bible = await b.loadBible();

  // 1) Lutherbibel 1912: keine SoftProjector-Artefakte und keine null-Verse
  assert.equal(bible.books.length, 66);
  let badCount = 0;
  for (const [, chapters] of bible.books) {
    for (const ch of chapters) {
      for (let i = 0; i < ch.length; i++) {
        const v = ch[i];
        if (typeof v !== 'string' || /\{~?\}|\(-\)/.test(v)) badCount++;
      }
    }
  }
  assert.equal(badCount, 0, 'luther1912.js darf keine {~}, (-), {} oder null-Verse enthalten');
  // Die ehemals 2 null-Verse sind jetzt Strings
  const k1 = bible.books[b.findBook(bible, '1. Könige')][1][21][42];
  const hiob = bible.books[b.findBook(bible, 'Hiob')][1][40][0];
  assert.equal(typeof k1, 'string');
  assert.equal(typeof hiob, 'string');
  // make-bibel.mjs nutzt Array.from gegen Sparse-Array-Lücken
  const makeSrc = fs.readFileSync(path.join(root, 'scripts', 'make-bibel.mjs'), 'utf8');
  assert.match(makeSrc, /Array\.from\(/);

  // 2) Punkt-Trennung mehrerer Verse
  assert.deepEqual(b.parseReference('1. Samuel 17,2.19'), [
    { book: '1. Samuel', chapter: 17, from: 2, to: 2 },
    { book: '1. Samuel', chapter: 17, from: 19, to: 19 },
  ]);
  assert.deepEqual(b.parseReference('1. Samuel 17,2.19-21'), [
    { book: '1. Samuel', chapter: 17, from: 2, to: 2 },
    { book: '1. Samuel', chapter: 17, from: 19, to: 21 },
  ]);
  const sam = b.passageText(bible, '1. Samuel 17,2.19');
  assert.equal(sam.length, 2);
  assert.equal(sam[0].verses[0].n, 2);
  assert.equal(sam[1].verses[0].n, 19);

  // 3) f. und ff.
  assert.deepEqual(b.parseReference('Lukas 2,1f.'), [{ book: 'Lukas', chapter: 2, from: 1, to: 2 }]);
  assert.equal(b.passageText(bible, 'Lukas 2,1f.')[0].verses.length, 2);
  assert.deepEqual(b.parseReference('Lukas 2,1ff.'), [{ book: 'Lukas', chapter: 2, from: 1, to: null }]);
  const lkFf = b.passageText(bible, 'Lukas 2,1ff.');
  assert.equal(lkFf[0].verses.length, b.MAX_VERSES);
  assert.equal(lkFf[0].cut, true);

  // 4) Kapitelübergreifende Stellen
  assert.deepEqual(b.parseReference('2. Mose 7,26–8,11'), [
    { book: '2. Mose', chapter: 7, from: 26, to: null },
    { book: '2. Mose', chapter: 8, from: 1, to: 11 },
  ]);
  const exCross = b.passageText(bible, '2. Mose 7,26–8,11', 20);
  assert.equal(exCross.length, 2);
  assert.equal(exCross[0].verses[0].n, 26);
  assert.equal(exCross[1].verses[0].n, 1);
  assert.equal(exCross[1].verses.at(-1).n, 11);

  // 5) Deutsche Abkürzungen
  const abbrs = [
    '1. Kön 18,21', '2. Kön 2,11', 'Spr. 3,5', '1. Sam 17,4', '2. Sam 12,24',
    '1. Mos 1,1', '5. Mos 6,4', '1. Kor 13,1', '2. Kor 5,17', '1. Chr 16,8', '2. Chr 7,14',
    '1. Thess 5,16', '2. Thess 3,3', '1. Tim 4,12', '2. Tim 3,16', '1. Petr 5,7', '2. Petr 1,19',
    '1. Joh 4,8', '2. Joh 1,6', '3. Joh 1,4', 'Jes. 53,5', 'Jer. 29,11', 'Klgl. 3,22',
    'Dan. 6,17', 'Hos. 6,6', 'Ri. 6,12', 'Jos. 1,9', 'Neh. 8,10', 'Pred. 3,1', 'Hhld. 2,1',
    'Gal. 5,22', 'Eph. 2,8', 'Phil. 4,4', 'Kol. 3,12', 'Tit. 3,5', 'Phlm. 1,4', 'Jud. 1,24',
  ];
  for (const ref of abbrs) {
    assert.equal(b.hasPassage(ref), true, `Abkürzung nicht erkannt: ${ref}`);
    assert.ok(b.passageText(bible, ref).length > 0, `Kein Text für: ${ref}`);
  }
});

await test('Phase 2A.12 – formatTime(59.96), parseNumber("Etwa 31.100.") & out/-Verzeichnis', () => {
  assert.equal(formatTime(59.96), '1:00');
  assert.equal(formatTime(119.99), '2:00');
  assert.equal(formatTime(59.94), '0:59,9');
  assert.equal(formatTime(0), '0:00');
  assert.equal(parseNumber('Etwa 31.100.'), 31100);
  assert.equal(parseNumber('ca. 1.000,'), 1000);
  assert.equal(parseNumber('1,5.'), 1.5);
  assert.equal(parseNumber('42.'), 42);
});

// ---------- Phase-2B-Regressionstests (9 Punkte) ----------

await test('Phase 2B.1 – lanAddress() filtert VPN/Docker/WSL/VM-Adapter und bevorzugt echte LAN/WLAN-IPs', async () => {
  const { lanAddress } = await import('../src/main/phones.js');
  const v4 = (address, internal = false) => ({ address, family: 'IPv4', internal });
  const v6 = (address) => ({ address, family: 'IPv6', internal: false });

  // Typisches Entwickler-Setup mit VPN, Docker, WSL, VMware, AirDrop (awdl) + echtem WLAN (en0)
  assert.equal(lanAddress({
    lo0: [v4('127.0.0.1', true)],
    utun0: [v4('10.8.0.2')],
    tailscale0: [v4('100.64.12.34')],
    docker0: [v4('172.17.0.1')],
    'br-a1b2c3': [v4('172.18.0.1')],
    veth1234: [v4('172.19.0.2')],
    'vEthernet (WSL)': [v4('172.28.16.1')],
    vmnet8: [v4('192.168.56.1')],
    vboxnet0: [v4('192.168.99.1')],
    awdl0: [v4('169.254.1.2')],
    llw0: [v4('192.168.123.1')],
    en0: [v6('fe80::1'), v4('192.168.178.42')],
  }), '192.168.178.42');

  // Echtes LAN mit 10.x gewinnt gegen VPN mit 192.168.x
  assert.equal(lanAddress({
    utun3: [v4('192.168.200.5')],
    wg0: [v4('192.168.201.5')],
    en0: [v4('10.0.1.25')],
  }), '10.0.1.25');

  // Windows-Adapter: Wi-Fi gewinnt gegen vEthernet (WSL) und ZeroTier
  assert.equal(lanAddress({
    'vEthernet (Default Switch)': [v4('172.20.10.1')],
    'ZeroTier One [abc]': [v4('10.147.17.9')],
    'Wi-Fi': [v4('192.168.1.77')],
  }), '192.168.1.77');

  // Link-Local (169.254.*) wird ignoriert
  assert.equal(lanAddress({
    en0: [v4('169.254.55.66')],
    wlan0: [v4('172.16.4.10')],
  }), '172.16.4.10');

  // Allerletzter Fallback: nur VPN vorhanden → trotzdem nicht null
  assert.equal(lanAddress({
    lo0: [v4('127.0.0.1', true)],
    utun0: [v4('10.8.0.9')],
  }), '10.8.0.9');

  // Gar keine externe IPv4 → null
  assert.equal(lanAddress({ lo0: [v4('127.0.0.1', true)], en0: [v6('fe80::1')] }), null);
});

await test('Phase 2B.2 – Handy-Seite: Live-Zähler-Key, color-mix-Fallbacks, visibilitychange & WakeLock', () => {
  const html = fs.readFileSync(path.join(root, 'src', 'phone', 'index.html'), 'utf8');

  // 1) Live-Zähler: screen()-Key enthält Anzahl abgegebener Teams und Gesamtanzahl Teams
  assert.match(html, /screen\(`answered:\$\{q\.id\}:[^`]*\$\{doneCount\}:\$\{totalTeams\}`/);
  assert.match(html, /\$\{doneCount\} von \$\{totalTeams\} Teams haben eingeloggt\./);

  // 2) Jede color-mix(...)-Deklaration im CSS hat direkt davor einen soliden Fallback derselben Eigenschaft
  const styleBlock = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const rules = styleBlock.match(/[^{}]+\{[^}]*\}/g) || [];
  let mixCount = 0;
  for (const rule of rules) {
    const body = rule.slice(rule.indexOf('{') + 1, rule.lastIndexOf('}'));
    const decls = body.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
      const i = d.indexOf(':');
      return { prop: d.slice(0, i).trim(), val: d.slice(i + 1).trim() };
    });
    for (let i = 0; i < decls.length; i++) {
      if (!decls[i].val.includes('color-mix(')) continue;
      mixCount++;
      const prev = decls[i - 1];
      assert.ok(
        prev && prev.prop === decls[i].prop && !prev.val.includes('color-mix('),
        `Fehlender Fallback vor ${decls[i].prop}: ${decls[i].val}`,
      );
    }
  }
  assert.ok(mixCount >= 4, `erwartet mindestens 4 color-mix-Stellen, fand ${mixCount}`);

  // 3) visibilitychange-Reconnect und WakeLock mit try/catch
  assert.match(html, /addEventListener\('visibilitychange'/);
  assert.match(html, /document\.visibilityState\s*===\s*'visible'/);
  assert.match(html, /navigator\.wakeLock\?\.request/);
  assert.match(html, /wakeLock\.request\('screen'\)/);
  assert.match(html, /source\?\.close\(\)/);
});

await test('Phase 2B.3 – Service Worker: Timeout, Captive-Portal-Schutz, Root-Scope & PWA-PNG-Icons', async () => {
  const vm = await import('node:vm');
  const swSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'sw.js'), 'utf8');

  // Hilfsfunktion zum Ausführen von sw.js in einer isolierten Testumgebung
  function runSw({ fetchImpl, cachedMap = new Map() }) {
    const listeners = {};
    const puts = [];
    const cacheObj = {
      async put(req, res) {
        const key = typeof req === 'string' ? req : req.url;
        puts.push(key);
        cachedMap.set(key, res);
      },
    };
    const sandbox = {
      URL,
      Request,
      Response,
      Headers,
      AbortController,
      setTimeout,
      clearTimeout,
      fetch: fetchImpl,
      caches: {
        async open() { return cacheObj; },
        async keys() { return ['bibelquiz-studio-v2', 'bibelquiz-studio-v3']; },
        async delete() { return true; },
        async match(req) {
          const key = typeof req === 'string' ? req : req.url;
          return cachedMap.get(key) || null;
        },
      },
      self: {
        location: new URL('https://quiz.example/sw.js'),
        registration: { scope: 'https://quiz.example/' },
        skipWaiting: async () => {},
        clients: { claim: async () => {} },
        addEventListener(type, fn) { listeners[type] = fn; },
      },
    };
    vm.runInNewContext(swSrc, sandbox);
    return {
      puts,
      cachedMap,
      async triggerFetch(req) {
        let promise;
        listeners.fetch({ request: req, respondWith(p) { promise = p; } });
        return promise;
      },
    };
  }

  const fakeRes = ({ ok = true, status = 200, type = 'basic', redirected = false, url = 'https://quiz.example/src/renderer/app.js', ct = 'text/javascript', body = 'console.log(1);' } = {}) => ({
    ok,
    status,
    type,
    redirected,
    url,
    headers: new Headers({ 'content-type': ct }),
    clone() { return fakeRes({ ok, status, type, redirected, url, ct, body }); },
    async text() { return body; },
  });

  // Fall A: Reguläre App-Antwort (JS) wird gecacht und ausgeliefert
  const swOk = runSw({ fetchImpl: async () => fakeRes() });
  const rOk = await swOk.triggerFetch(new Request('https://quiz.example/src/renderer/app.js'));
  assert.equal(await rOk.text(), 'console.log(1);');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(swOk.puts.length, 1);

  // Fall B: Captive-Portal liefert 200 OK text/html statt app.js → NICHT cachen, stattdessen Cache-Fallback
  const cachedJs = fakeRes({ body: '// cached app.js' });
  const swHtmlForJs = runSw({
    fetchImpl: async () => fakeRes({ ct: 'text/html; charset=utf-8', body: '<html>Gäste-WLAN Login</html>' }),
    cachedMap: new Map([['https://quiz.example/src/renderer/app.js', cachedJs]]),
  });
  const rJs = await swHtmlForJs.triggerFetch(new Request('https://quiz.example/src/renderer/app.js'));
  assert.equal(await rJs.text(), '// cached app.js');
  assert.equal(swHtmlForJs.puts.length, 0, 'Captive-Portal-HTML darf nicht statt JS gecacht werden');

  // Fall C: Captive-Portal-Redirect auf fremde Origin → NICHT cachen, Cache-Fallback
  const cachedPage = fakeRes({ ct: 'text/html', body: '<title>Bibelquiz-Studio</title>', url: 'https://quiz.example/src/renderer/' });
  const swRedirect = runSw({
    fetchImpl: async () => fakeRes({ redirected: true, url: 'http://portal.wifi.local/login', ct: 'text/html', body: '<title>Bibelquiz-Studio</title>' }),
    cachedMap: new Map([['https://quiz.example/src/renderer/', cachedPage]]),
  });
  const rRedir = await swRedirect.triggerFetch({ method: 'GET', url: 'https://quiz.example/src/renderer/', mode: 'navigate' });
  assert.equal(await rRedir.text(), '<title>Bibelquiz-Studio</title>');
  assert.equal(swRedirect.puts.length, 0, 'Fremd-Redirect darf nicht gecacht werden');

  // Fall D: Navigation mit fremdem HTML (kein Bibelquiz) oder type !== 'basic' → NICHT cachen, Cache-Fallback
  const swForeignNav = runSw({
    fetchImpl: async () => fakeRes({ type: 'basic', ct: 'text/html', url: 'https://quiz.example/src/renderer/', body: '<html>Willkommen im WLAN</html>' }),
    cachedMap: new Map([['https://quiz.example/src/renderer/', cachedPage]]),
  });
  const rNav = await swForeignNav.triggerFetch({ method: 'GET', url: 'https://quiz.example/src/renderer/', mode: 'navigate' });
  assert.equal(await rNav.text(), '<title>Bibelquiz-Studio</title>');
  assert.equal(swForeignNav.puts.length, 0);

  const swCorsNav = runSw({
    fetchImpl: async () => fakeRes({ type: 'cors', ct: 'text/html', url: 'https://quiz.example/src/renderer/', body: '<title>Bibelquiz-Studio</title>' }),
    cachedMap: new Map([['https://quiz.example/src/renderer/', cachedPage]]),
  });
  await swCorsNav.triggerFetch({ method: 'GET', url: 'https://quiz.example/src/renderer/', mode: 'navigate' });
  assert.equal(swCorsNav.puts.length, 0);

  // Fall E: Fetch-Timeout (AbortController) fällt auf Cache zurück
  let sawSignal = false;
  const swTimeout = runSw({
    fetchImpl: (_req, opts) => {
      sawSignal = Boolean(opts?.signal);
      return Promise.reject(new DOMException('Aborted', 'AbortError'));
    },
    cachedMap: new Map([['https://quiz.example/src/renderer/app.js', cachedJs]]),
  });
  const rTimeout = await swTimeout.triggerFetch(new Request('https://quiz.example/src/renderer/app.js'));
  assert.equal(sawSignal, true, 'fetch muss ein AbortController-Signal erhalten');
  assert.equal(await rTimeout.text(), '// cached app.js');

  // Root-SW deckt Root-index.html ab; app.js registriert ihn mit Fallback
  const rootSw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(rootSw, /importScripts\(['"]src\/renderer\/sw\.js['"]\)/);
  const appSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'app.js'), 'utf8');
  assert.match(appSrc, /register\(['"]\.\.\/\.\.\/sw\.js['"]/);

  // PWA-PNG-Icons existieren mit echten PNG-Headern und passenden Abmessungen + Links in Manifest & HTML
  const expectedIcons = [
    ['icon-192.png', 192, 192],
    ['icon-512.png', 512, 512],
    ['apple-touch-icon.png', 180, 180],
  ];
  for (const [name, w, h] of expectedIcons) {
    const buf = fs.readFileSync(path.join(root, 'src', 'renderer', name));
    assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${name} ist kein gültiges PNG`);
    assert.equal(buf.readUInt32BE(16), w, `${name} Breite`);
    assert.equal(buf.readUInt32BE(20), h, `${name} Höhe`);
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src', 'renderer', 'manifest.webmanifest'), 'utf8'));
  assert.ok(manifest.icons.some((i) => i.src === 'icon-192.png' && i.sizes === '192x192'));
  assert.ok(manifest.icons.some((i) => i.src === 'icon-512.png' && i.sizes === '512x512'));
  const rendererHtml = fs.readFileSync(path.join(root, 'src', 'renderer', 'index.html'), 'utf8');
  assert.match(rendererHtml, /apple-touch-icon\.png/);
  assert.match(rendererHtml, /icon-192\.png/);
  const rootHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(rootHtml, /src\/renderer\/apple-touch-icon\.png/);
  assert.match(rootHtml, /src\/renderer\/icon-192\.png/);
});

await test('Phase 2B.4 – Tablet-Hochformat: .teams-bar überlappt nicht .step-buttons', () => {
  const css = fs.readFileSync(path.join(root, 'src', 'renderer', 'styles.css'), 'utf8');
  const mediaMatch = css.match(/@media\s*\(max-width:\s*1100px\),\s*\(orientation:\s*portrait\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(mediaMatch, 'Tablet-Hochformat Media-Query fehlt');
  const block = mediaMatch[1];
  assert.match(block, /\.remote-body\s+\.step-buttons\s*\{[^}]*position:\s*static/);
  assert.match(block, /\.remote-body\s+\.teams-bar\s*\{[^}]*position:\s*sticky/);
  assert.match(block, /\.remote-body\s+\.panel\s*\{[^}]*padding-bottom:/);
});

await test('Phase 2B.5 – Noten-Editor: Multi-Touch/pointercancel, .se-del ohne multiply & Backspace nach Button-Fokus', async () => {
  const { editSheetPage, sheetDelClasses } = await import('../src/renderer/views/sheet-edit.js');

  // 1) Rand-Positionierung des ✕-Löschkreuzes
  assert.equal(sheetDelClasses({ x: 0.4, y: 0.4, w: 0.2, h: 0.1 }), 'se-del');
  assert.equal(sheetDelClasses({ x: 0.4, y: 0.01, w: 0.2, h: 0.1 }), 'se-del in-top');
  assert.equal(sheetDelClasses({ x: 0.85, y: 0.4, w: 0.14, h: 0.1 }), 'se-del in-right');
  assert.equal(sheetDelClasses({ x: 0.88, y: 0.01, w: 0.11, h: 0.1 }), 'se-del in-top in-right');
  // Im gezoomten Ausschnitt relativ zum Ausschnitt-Rand
  assert.equal(sheetDelClasses({ x: 0.45, y: 0.21, w: 0.04, h: 0.05 }, { x: 0.2, y: 0.2, w: 0.3, h: 0.4 }), 'se-del in-top in-right');

  // 2) CSS: .se-mark nutzt ::before für mix-blend-mode: multiply (damit .se-del nicht abgedunkelt wird)
  const css = fs.readFileSync(path.join(root, 'src', 'renderer', 'styles.css'), 'utf8');
  const seMarkRule = css.match(/\.se-mark\s*\{([^}]*)\}/);
  assert.ok(seMarkRule && !/mix-blend-mode:\s*multiply/.test(seMarkRule[1]), '.se-mark selbst darf kein multiply haben');
  assert.match(css, /\.se-mark::before\s*\{[^}]*mix-blend-mode:\s*multiply/);
  assert.match(css, /\.se-del\.in-top/);
  assert.match(css, /\.se-del\.in-right/);

  // 3) Interaktiver Test von pointercancel, Multi-Touch und Backspace nach Toolbar-Button-Fokus
  const prevWin = globalThis.window;
  const prevRaf = globalThis.requestAnimationFrame;
  await withFakeDom(async (makeEl) => {
    const winListeners = {};
    globalThis.window = {
      addEventListener(type, fn) { (winListeners[type] ||= []).push(fn); },
      removeEventListener(type, fn) { winListeners[type] = (winListeners[type] || []).filter((f) => f !== fn); },
    };
    globalThis.requestAnimationFrame = (cb) => { cb(); return 1; };
    const body = makeEl('body');
    globalThis.document.body = body;

    // Erweitere Elemente um Event-Dispatch, remove, clientWidth/Height, getBoundingClientRect
    const origCreate = globalThis.document.createElement;
    globalThis.document.createElement = (tag) => {
      const el = origCreate(tag);
      const ev = {};
      el._ev = ev;
      el.clientWidth = 1000;
      el.clientHeight = 1000;
      el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000 });
      el.setPointerCapture = () => {};
      el.hasPointerCapture = () => false;
      el.releasePointerCapture = () => {};
      el.remove = () => { body.children = body.children.filter((c) => c !== el); };
      el.closest = (sel) => (sel.split(',').some((s) => s.trim().toUpperCase() === el.tagName) ? el : null);
      el.addEventListener = (type, fn) => { (ev[type] ||= []).push(fn); };
      el.dispatch = (type, event) => { for (const fn of ev[type] || []) fn(event); };
      const origToggle = el.classList.toggle;
      el.classList.toggle = origToggle || ((c, on) => {
        const set = new Set((el.attrs.class || '').split(/\s+/).filter(Boolean));
        if (on) set.add(c); else set.delete(c);
        el.attrs.class = [...set].join(' ');
      });
      return el;
    };

    const page = { file: 'media/noten.png', w: 1000, h: 1000, crop: { x: 0, y: 0, w: 0.9, h: 0.9 }, marks: [] };
    const donePromise = editSheetPage(page, { mediaUrl: (f) => f });
    const stage = body.querySelector('.se-stage');
    assert.ok(stage);

    // a) pointercancel bricht laufende Markierung sauber ab
    stage.dispatch('pointerdown', { button: 0, pointerId: 1, clientX: 100, clientY: 100, preventDefault() {} });
    stage.dispatch('pointermove', { pointerId: 1, clientX: 400, clientY: 200 });
    assert.equal(stage.querySelectorAll('.drawing').length, 1);
    stage.dispatch('pointercancel', { pointerId: 1 });
    assert.equal(stage.querySelectorAll('.drawing').length, 0, 'pointercancel muss Vorschau-Rechteck entfernen');
    assert.equal(stage.querySelectorAll('.se-mark').length, 0, 'pointercancel darf keine Markierung anlegen');

    // b) Multi-Touch: zweiter Finger (pointerId 2) wird ignoriert, erster Finger (pointerId 1) legt Markierung an
    stage.dispatch('pointerdown', { button: 0, pointerId: 1, clientX: 100, clientY: 100, preventDefault() {} });
    stage.dispatch('pointermove', { pointerId: 1, clientX: 250, clientY: 180 });
    stage.dispatch('pointerdown', { button: 0, pointerId: 2, clientX: 800, clientY: 800, preventDefault() {} });
    stage.dispatch('pointermove', { pointerId: 2, clientX: 900, clientY: 900 });
    stage.dispatch('pointerup', { pointerId: 2, clientX: 900, clientY: 900 });
    assert.equal(stage.querySelectorAll('.drawing').length, 1, 'Finger 2 darf laufendes Aufziehen nicht beenden');
    assert.equal(stage.querySelectorAll('.se-mark').length, 1, 'nur das laufende drawing-Element, kein fertiger Mark');
    stage.dispatch('pointerup', { pointerId: 1, clientX: 350, clientY: 200 });
    assert.equal(stage.querySelectorAll('.se-mark').length, 1);
    assert.equal(stage.querySelectorAll('.drawing').length, 0);

    // c) Backspace bei Fokus auf <input> löscht NICHT, bei Fokus auf <button> löscht letzte Markierung!
    const inputTarget = globalThis.document.createElement('input');
    let prevented = false;
    for (const fn of winListeners.keydown || []) fn({ key: 'Backspace', target: inputTarget, preventDefault() { prevented = true; }, stopPropagation() {} });
    assert.equal(stage.querySelectorAll('.se-mark').length, 1, 'Backspace im Input darf Markierung nicht löschen');

    const btnTarget = globalThis.document.createElement('button');
    for (const fn of winListeners.keydown || []) fn({ key: 'Backspace', target: btnTarget, preventDefault() { prevented = true; }, stopPropagation() {} });
    assert.equal(prevented, true);
    assert.equal(stage.querySelectorAll('.se-mark').length, 0, 'Backspace nach Klick auf Toolbar-Button muss letzte Markierung löschen');

    // Dialog über Übernehmen schließen
    const okBtn = body.querySelectorAll('button').find((b) => b.textContent === 'Übernehmen');
    okBtn.dispatch('click', {});
    assert.equal(await donePromise, true);
    assert.deepEqual(page.marks, []);
  }).finally(() => {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevRaf === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = prevRaf;
  });
});

await test('Phase 2B.6 – Moderator HttpOnly-Cookie, 302-Redirect, Token-Rotation & SVG-CSP', async () => {
  const { PhoneServer } = await import('../src/main/phones.js');
  let modClients = 0;
  const server = new PhoneServer({
    modToken: 'initial-secret-token-1234',
    onModCall: async (msg) => ({ ok: true, echo: msg.method }),
    onModClients: (n) => (modClients = n),
    mediaFile: (_quizId, rel) => path.join(root, 'templates', 'beispielquiz', rel),
  });
  const { port } = await server.start(0, '127.0.0.1');
  const base = `http://127.0.0.1:${port}`;
  try {
    // 1) /mod?k=<valid> setzt HttpOnly; SameSite=Strict; Path=/mod Cookie und leitet per 302 auf /mod weiter
    const r1 = await fetch(`${base}/mod?k=initial-secret-token-1234`, { redirect: 'manual' });
    assert.equal(r1.status, 302);
    assert.equal(r1.headers.get('location'), '/mod');
    const setCookie = r1.headers.get('set-cookie') || '';
    assert.match(setCookie, /bibelquiz_mod=initial-secret-token-1234/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Strict/i);
    assert.match(setCookie, /Path=\/mod/);
    const oldCookie = setCookie.split(';')[0];

    // 2) Mit Cookie funktionieren /mod, /mod/api/call, /mod/media (mit SVG-CSP) und /mod/api/events OHNE ?k=
    const page = await fetch(`${base}/mod`, { headers: { Cookie: oldCookie } });
    assert.equal(page.status, 200);
    assert.match(await page.text(), /remote\.js/);

    const callRes = await fetch(`${base}/mod/api/call`, {
      method: 'POST',
      headers: { Cookie: oldCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'next', args: [] }),
    });
    assert.equal(callRes.status, 200);
    assert.deepEqual(await callRes.json(), { ok: true, echo: 'next' });

    const svgRes = await fetch(`${base}/mod/media/quiz_x/media/arche.svg`, { headers: { Cookie: oldCookie } });
    assert.equal(svgRes.status, 200);
    assert.equal(svgRes.headers.get('content-security-policy'), 'sandbox');
    assert.equal(svgRes.headers.get('x-content-type-options'), 'nosniff');

    const ctrl = new AbortController();
    const sse = await fetch(`${base}/mod/api/events`, { headers: { Cookie: oldCookie }, signal: ctrl.signal });
    assert.equal(sse.status, 200);
    const reader = sse.body.getReader();
    await reader.read();
    assert.equal(modClients, 1);

    // 3) Token-Rotation: bestehende SSE-Clients werden getrennt, altes Cookie & alter ?k= sofort ungültig
    const rotated = server.rotateModToken('rotated-secret-token-5678');
    assert.equal(rotated, 'rotated-secret-token-5678');
    assert.equal(server.modCount(), 0);
    assert.equal(modClients, 0);
    // SSE-Stream schließt nach Rotation
    const endChunk = await reader.read();
    assert.equal(endChunk.done, true, 'alter SSE-Stream muss durch rotateModToken geschlossen werden');

    assert.equal((await fetch(`${base}/mod`, { headers: { Cookie: oldCookie } })).status, 403);
    assert.equal((await fetch(`${base}/mod?k=initial-secret-token-1234`, { redirect: 'manual' })).status, 403);
    assert.equal((await fetch(`${base}/mod/api/call`, {
      method: 'POST',
      headers: { Cookie: oldCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'next', args: [] }),
    })).status, 403);

    // Neuer Schlüssel funktioniert sofort
    const r2 = await fetch(`${base}/mod?k=rotated-secret-token-5678`, { redirect: 'manual' });
    assert.equal(r2.status, 302);
    const newCookie = (r2.headers.get('set-cookie') || '').split(';')[0];
    assert.equal((await fetch(`${base}/mod`, { headers: { Cookie: newCookie } })).status, 200);

    // Verkabelung in play.js, preload.cjs, remote.js
    const playSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'views', 'play.js'), 'utf8');
    assert.match(playSrc, /Neuer Schlüssel/);
    assert.match(playSrc, /rotateModerator/);
    const preloadSrc = fs.readFileSync(path.join(root, 'src', 'main', 'preload.cjs'), 'utf8');
    assert.match(preloadSrc, /mod:rotate/);
    const remoteSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'remote.js'), 'utf8');
    assert.match(remoteSrc, /const qs = key \? `\?k=\$\{encodeURIComponent\(key\)\}` : ''/);
  } finally {
    await server.stop();
  }
});

await test('Phase 2B.7 – Sicheres & atomares importQuiz, eindeutige .tmp-Dateien & defekte einstellungen.json', async () => {
  const { Library } = await import('../src/main/library.js');
  const { GameStore } = await import('../src/main/games.js');
  const { readJsonSafe, writeFileAtomic } = await import('../src/main/atomic.js');
  const { sanitizeImportedQuiz } = await import('../src/shared/transfer.js');

  fs.mkdirSync(path.join(root, 'out'), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(root, 'out', 'p2b7-'));
  try {
    // 1) parseQuizFile und sanitizeImportedQuiz entfernen unsichere Medienpfade im JSON und sanitisieren quiz.id
    const malicious = createQuiz('Böse Datei');
    malicious.id = '../../etc/evil';
    malicious.settings.sounds.start = '../outside.mp3';
    malicious.settings.sounds.stop = 'media/ok.mp3';
    const cat = createCategory('Test');
    const q = createQuestion('reveal', 100);
    q.image = '../../geheim.png';
    q.song = { file: '/etc/passwd', url: '', start: null, seconds: null };
    q.sheet = '..\\win.pdf';
    q.sheetPages = [
      { file: 'media/safe.png', w: 100, h: 100, crop: null, marks: [] },
      { file: '../unsafe.png', w: 100, h: 100, crop: null, marks: [] },
    ];
    cat.questions.push(q);
    malicious.categories.push(cat);
    const bytes = createZip([
      { name: 'quiz.json', data: new TextEncoder().encode(JSON.stringify(malicious)) },
      { name: 'media/safe.png', data: new Uint8Array([1, 2, 3]) },
      { name: 'media/ok.mp3', data: new Uint8Array([4, 5, 6]) },
    ]);
    const parsed = await parseQuizFile(bytes);
    assert.match(parsed.quiz.id, /^[\w-]+$/);
    assert.notEqual(parsed.quiz.id, '../../etc/evil');
    assert.equal(parsed.quiz.settings.sounds.start, null);
    assert.equal(parsed.quiz.settings.sounds.stop, 'media/ok.mp3');
    const pq = parsed.quiz.categories[0].questions[0];
    assert.equal(pq.image, null);
    assert.equal(pq.song.file, null);
    assert.equal(pq.sheet, null);
    assert.deepEqual(pq.sheetPages.map((p) => p.file), ['media/safe.png']);

    // 2) Atomares importQuiz: bei Fehler mitten im Import bleibt das bestehende Quiz vollständig erhalten
    const lib = new Library(path.join(tmp, 'lib'));
    const orig = createQuiz('Original-Quiz');
    orig.id = 'quiz_atomic_test';
    const origCat = createCategory('K');
    const origQ = createQuestion('standard', 100);
    origQ.image = 'media/alt.png';
    origCat.questions.push(origQ);
    orig.categories.push(origCat);
    await lib.importQuiz(orig, [{ path: 'media/alt.png', bytes: new Uint8Array([9, 8, 7]) }]);

    const brokenUpdate = createQuiz('Kaputtes Update');
    brokenUpdate.id = 'quiz_atomic_test';
    await assert.rejects(
      () => lib.importQuiz(brokenUpdate, [
        { path: 'media/ok.png', bytes: new Uint8Array([1, 2]) },
        { path: 'media/crash.png', bytes: null }, // Buffer.from(null) wirft TypeError mitten im Import
      ]),
    );
    const afterFail = await lib.load('quiz_atomic_test');
    assert.equal(afterFail.title, 'Original-Quiz', 'Original-Quiz muss nach fehlgeschlagenem Import erhalten bleiben');
    assert.deepEqual([...(await lib.readMedia('quiz_atomic_test', 'media/alt.png'))], [9, 8, 7]);
    assert.equal((await lib.list()).length, 1, 'keine Staging- oder Backup-Ordner in list()');

    // Auch direkter importQuiz-Aufruf sanitisiert unsichere IDs/Pfade
    const directBad = sanitizeImportedQuiz(normalizeQuiz(malicious));
    assert.match(directBad.id, /^[\w-]+$/);

    // 3) Parallele save()-Aufrufe in Library und GameStore kollidieren nicht durch feste .tmp-Namen
    const saves = Array.from({ length: 15 }, (_, i) => lib.save({ ...afterFail, title: `Save ${i}` }));
    await Promise.all(saves);
    const loaded = await lib.load('quiz_atomic_test');
    assert.match(loaded.title, /^Save \d+$/);
    const leftoverLibTmp = fs.readdirSync(path.join(tmp, 'lib', 'quiz_atomic_test')).filter((f) => f.endsWith('.tmp'));
    assert.deepEqual(leftoverLibTmp, []);

    const gs = new GameStore(path.join(tmp, 'games'));
    await Promise.all(Array.from({ length: 15 }, (_, i) => gs.save('quiz_atomic_test', { step: i })));
    const loadedGame = await gs.load('quiz_atomic_test');
    assert.equal(typeof loadedGame.step, 'number');
    const leftoverGameTmp = fs.readdirSync(path.join(tmp, 'games')).filter((f) => f.endsWith('.tmp'));
    assert.deepEqual(leftoverGameTmp, []);

    // 4) Defekte einstellungen.json fällt sauber auf {} zurück und lässt sich atomar überschreiben
    const settingsFile = path.join(tmp, 'einstellungen.json');
    fs.writeFileSync(settingsFile, '{kaputt-json', 'utf8');
    assert.deepEqual(await readJsonSafe(settingsFile, {}), {});
    await writeFileAtomic(settingsFile, JSON.stringify({ exportDir: '/tmp/test' }));
    assert.deepEqual(await readJsonSafe(settingsFile, {}), { exportDir: '/tmp/test' });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

await test('Phase 2B.8 – Electron-Härtung: quiz:// SVG-CSP, nosniff, setWindowOpenHandler & einstellungen.json', () => {
  const mainSrc = fs.readFileSync(path.join(root, 'src', 'main', 'main.js'), 'utf8');
  // SVG-CSP und X-Content-Type-Options: nosniff in serveMedia
  assert.match(mainSrc, /'X-Content-Type-Options':\s*'nosniff'/);
  assert.match(mainSrc, /ext\s*===\s*'\.svg'[^}]*'Content-Security-Policy':\s*'sandbox'/);
  // setWindowOpenHandler auf allen BrowserWindow-Instanzen (mainWin & beamerWin)
  assert.match(mainSrc, /setWindowOpenHandler/);
  assert.match(mainSrc, /return\s*\{\s*action:\s*'deny'\s*\}/);
  assert.match(mainSrc, /hardenWindow\(mainWin\)/);
  assert.match(mainSrc, /hardenWindow\(beamerWin\)/);
  // einstellungen.json sicher gelesen und atomar geschrieben
  assert.match(mainSrc, /readJsonSafe\(settingsFile/);
  assert.match(mainSrc, /writeFileAtomic\(settingsFile/);
});

await test('Phase 2B.9 – ZIP-Prüfung: CRC32, uncompSize, Bounds, Local Header & Größenlimit', async () => {
  const payload = new TextEncoder().encode('Hallo Bibelquiz-Studio!');
  const validZip = createZip([{ name: 'quiz.json', data: payload }]);

  // Basis: gültiges ZIP wird gelesen
  const ok = await readZip(validZip);
  assert.equal(new TextDecoder().decode(ok.get('quiz.json')), 'Hallo Bibelquiz-Studio!');

  // Hilfsfunktion: Position des ersten Central-Directory-Eintrags finden
  const findCd = (buf) => {
    const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    for (let i = 0; i <= buf.length - 4; i++) if (v.getUint32(i, true) === 0x02014b50) return i;
    throw new Error('CD nicht gefunden');
  };

  // 1) Manipulierte CRC32-Prüfsumme → wird verworfen
  const badCrc = validZip.slice();
  const cdPos = findCd(badCrc);
  const crcView = new DataView(badCrc.buffer);
  crcView.setUint32(cdPos + 16, crcView.getUint32(cdPos + 16, true) ^ 0xffffffff, true);
  await assert.rejects(() => readZip(badCrc), /Prüfsumme/);

  // 2) Manipulierte Daten bei gleicher Größe → CRC32 schlägt an
  const badData = validZip.slice();
  badData[30 + 'quiz.json'.length] ^= 0x01;
  await assert.rejects(() => readZip(badData), /Prüfsumme/);

  // 3) Falsche uncompSize im Central Directory → wird verworfen
  const badSize = validZip.slice();
  new DataView(badSize.buffer).setUint32(cdPos + 24, payload.length + 5, true);
  await assert.rejects(() => readZip(badSize), /Größe stimmt nicht/);

  // 4) Manipulierte Local-File-Header-Signatur → wird verworfen
  const badLocalSig = validZip.slice();
  badLocalSig[0] = 0x00;
  await assert.rejects(() => readZip(badLocalSig), /beschädigt/);

  // 5) Out-of-bounds localOffset im Central Directory → wird verworfen
  const badLocalOff = validZip.slice();
  new DataView(badLocalOff.buffer).setUint32(cdPos + 42, badLocalOff.length + 100, true);
  await assert.rejects(() => readZip(badLocalOff), /beschädigt/);

  // 6) Out-of-bounds Central-Directory-Name-Länge → wird verworfen
  const badCdName = validZip.slice();
  new DataView(badCdName.buffer).setUint16(cdPos + 28, 60000, true);
  await assert.rejects(() => readZip(badCdName), /beschädigt/);

  // 7) Größenlimit (ZIP-Bomben-Schutz) → wird verworfen
  await assert.rejects(() => readZip(validZip, { maxEntrySize: 10 }), /zu groß/);
  await assert.rejects(() => readZip(validZip, { maxTotalSize: 10 }), /zu groß/);
});

await test('Phase 3A.1 – matchSheetPhrases: Treffer, Silbentrennung, Umlaute, Mehrzeiler & Deduplizierung', async () => {
  const { matchSheetPhrases, dedupeMarks } = await import('../src/shared/sheet-match.js');

  // 1) Exakter Treffer + Umlaute/ß/Satzzeichen
  const boxes1 = [
    { text: 'Großer', x: 0.1, y: 0.2, w: 0.12, h: 0.03 },
    { text: 'Herrscher,', x: 0.24, y: 0.2, w: 0.15, h: 0.03 },
    { text: 'allmächtig!', x: 0.41, y: 0.2, w: 0.14, h: 0.03 },
  ];
  const r1 = matchSheetPhrases(boxes1, ['Grosser Herrscher', 'allmaechtig']);
  assert.equal(r1.totalCount, 2);
  assert.equal(r1.matchedCount, 2);
  assert.equal(r1.marks.length, 2);
  assert.ok(r1.marks[0].x <= 0.1 && r1.marks[0].x + r1.marks[0].w >= 0.39);
  assert.ok(r1.marks[1].x <= 0.41 && r1.marks[1].x + r1.marks[1].w >= 0.55);

  // 2) Silbentrennung Variante A: ["En-", "gel-", "stim-", "men"]
  const sylA = [
    { text: 'Hört', x: 0.05, y: 0.3, w: 0.08, h: 0.03 },
    { text: 'En-', x: 0.16, y: 0.3, w: 0.06, h: 0.03 },
    { text: 'gel-', x: 0.26, y: 0.3, w: 0.06, h: 0.03 },
    { text: 'stim-', x: 0.36, y: 0.3, w: 0.08, h: 0.03 },
    { text: 'men', x: 0.48, y: 0.3, w: 0.07, h: 0.03 },
    { text: 'klingen', x: 0.60, y: 0.3, w: 0.11, h: 0.03 },
  ];
  const rA = matchSheetPhrases(sylA, ['Engelstimmen']);
  assert.equal(rA.matchedCount, 1);
  assert.equal(rA.marks.length, 1);
  assert.ok(rA.marks[0].x <= 0.16 && rA.marks[0].x + rA.marks[0].w >= 0.55, 'alle 4 Silben-Boxen umfasst');

  // 3) Silbentrennung Variante B: ["En", "-", "gel", "-", "stim", "-", "men"]
  const sylB = [
    { text: 'En', x: 0.10, y: 0.4, w: 0.05, h: 0.03 },
    { text: '-', x: 0.16, y: 0.4, w: 0.02, h: 0.03 },
    { text: 'gel', x: 0.19, y: 0.4, w: 0.06, h: 0.03 },
    { text: '-', x: 0.26, y: 0.4, w: 0.02, h: 0.03 },
    { text: 'stim', x: 0.29, y: 0.4, w: 0.07, h: 0.03 },
    { text: '-', x: 0.37, y: 0.4, w: 0.02, h: 0.03 },
    { text: 'men', x: 0.40, y: 0.4, w: 0.07, h: 0.03 },
  ];
  const rB = matchSheetPhrases(sylB, ['Engelstimmen']);
  assert.equal(rB.matchedCount, 1);
  assert.equal(rB.marks.length, 1);
  assert.ok(rB.marks[0].x <= 0.10 && rB.marks[0].x + rB.marks[0].w >= 0.47, 'alle Silben + Bindestriche umfasst');

  // 4) Mehrzeiler über zwei Notenzeilen → 2 getrennte Rechtecke (kein Riesenrechteck)
  const twoLines = [
    { text: 'Dann', x: 0.55, y: 0.20, w: 0.10, h: 0.03 },
    { text: 'jauchzt', x: 0.67, y: 0.20, w: 0.14, h: 0.03 },
    { text: 'mein', x: 0.83, y: 0.20, w: 0.10, h: 0.03 },
    { text: 'Herz', x: 0.08, y: 0.45, w: 0.10, h: 0.03 },
    { text: 'dir', x: 0.20, y: 0.45, w: 0.07, h: 0.03 },
    { text: 'zu', x: 0.29, y: 0.45, w: 0.06, h: 0.03 },
  ];
  const rMulti = matchSheetPhrases(twoLines, ['Dann jauchzt mein Herz dir zu']);
  assert.equal(rMulti.matchedCount, 1);
  assert.equal(rMulti.marks.length, 2, 'je Zeile ein eigenes Rechteck');
  assert.ok(rMulti.marks[0].h < 0.06 && rMulti.marks[1].h < 0.06, 'keine riesige Box über beide Zeilen');
  assert.ok(rMulti.marks[0].y < 0.25 && rMulti.marks[1].y > 0.40);

  // 5) Padding auf [0..1] geclampt + Deduplizierung gegen bestehende marks
  const edge = [{ text: 'Allmachtswort', x: 0.001, y: 0.001, w: 0.2, h: 0.03 }];
  const rEdge = matchSheetPhrases(edge, ['Allmachtswort']);
  assert.equal(rEdge.marks.length, 1);
  assert.ok(rEdge.marks[0].x >= 0 && rEdge.marks[0].y >= 0 && rEdge.marks[0].x + rEdge.marks[0].w <= 1);
  const rDup = matchSheetPhrases(edge, ['Allmachtswort'], { existingMarks: rEdge.marks });
  assert.equal(rDup.matchedCount, 1);
  assert.equal(rDup.marks.length, 0, 'bereits vorhandene Markierung wird nicht dupliziert');
  assert.equal(dedupeMarks(rEdge.marks, rEdge.marks).length, 0);
});

await test('Phase 3A.2 – parsePageRange & pdfPage in normalizeSheetPage', async () => {
  const { parsePageRange, normalizeSheetPage } = await import('../src/shared/model.js');
  assert.deepEqual(parsePageRange('1-3', 10), [1, 2, 3]);
  assert.deepEqual(parsePageRange('2, 5-6', 10), [2, 5, 6]);
  assert.deepEqual(parsePageRange('5-6, 2, 5', 10), [2, 5, 6]);
  assert.deepEqual(parsePageRange('42', 50), [42]);
  assert.deepEqual(parsePageRange('2–4', 10), [2, 3, 4]);
  assert.deepEqual(parsePageRange('alle', 4), [1, 2, 3, 4]);
  assert.deepEqual(parsePageRange('', 3), [1, 2, 3]);
  assert.deepEqual(parsePageRange('1-99', 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(parsePageRange('abc', 10), []);
  assert.deepEqual(parsePageRange('0, -3, 99, 5-2', 10), []);
  assert.deepEqual(parsePageRange('1, xyz, 3', 5), [1, 3]);
  assert.deepEqual(parsePageRange('1-3', 0), []);

  const pWith = normalizeSheetPage({ file: 'media/a.jpg', w: 1000, h: 1400, pdfPage: 42, marks: [] });
  assert.equal(pWith.pdfPage, 42);
  const pWithout = normalizeSheetPage({ file: 'media/a.jpg', w: 1000, h: 1400, marks: [] });
  assert.equal('pdfPage' in pWithout, false);
});

await test('Phase 3A.3 – Erweiterter validateQuiz-Checker & 0 Probleme in allen 3 Vorlagen', () => {
  // 1) Doppelte Fragen & Antworten + Blitz-Duplikate + aufeinanderfolgende Blitz-Antworten
  const qDup = normalizeQuiz({
    format: 'bibelquiz',
    categories: [
      {
        name: 'Wissen',
        questions: [
          { type: 'standard', prompt: 'Wer baute die Arche?', answer: 'Noah' },
          { type: 'standard', prompt: 'Wer baute die Arche?', answer: 'Der Noah' },
        ],
      },
      {
        name: 'Blitz',
        questions: [
          {
            type: 'blitz',
            blitz: {
              items: [
                { q: 'Wer war erster König?', a: 'Saul' },
                { q: 'Wer war erster König?', a: 'Salomo' },
                { q: 'Wer baute den Tempel?', a: 'Salomo' },
              ],
            },
          },
        ],
      },
    ],
  });
  const dupProblems = validateQuiz(qDup).join('\n');
  assert.match(dupProblems, /Doppelte Frage/);
  assert.match(dupProblems, /Doppelte Antwort/);
  assert.match(dupProblems, /Doppelte Blitzfrage/);
  assert.match(dupProblems, /aufeinanderfolgende Blitzfragen/);

  // 2) Schätzen: answerMode !== 'all' & fehlende Lösungszahl
  const qEst = normalizeQuiz({
    format: 'bibelquiz',
    categories: [
      {
        name: 'Schätzen',
        answerMode: 'team',
        questions: [{ type: 'estimate', prompt: 'Wie viele?', answer: 'Sehr viele' }],
      },
    ],
  });
  const estProblems = validateQuiz(qEst).join('\n');
  assert.match(estProblems, /Alle Teams/);
  assert.match(estProblems, /Lösungszahl/);

  // 3) Entweder-Oder: doppelte Optionen & ungültiger correct-Index
  const qChoice = createQuiz('Test');
  const cChoice = createCategory('EO');
  const itemChoice = createQuestion('choice', 300);
  itemChoice.prompt = 'Welche?';
  itemChoice.choice = { options: ['Antwort A', 'Antwort A', 'Antwort B', ''], correct: 3 };
  cChoice.questions.push(itemChoice);
  qChoice.categories.push(cChoice);
  const choiceProblems = validateQuiz(qChoice).join('\n');
  assert.match(choiceProblems, /doppelte Möglichkeiten/);
  assert.match(choiceProblems, /ungültige richtige Möglichkeit/);

  // 4) Bibelstellen: ungültige passage & trailing Semikolon in reference (aber kein Fehlalarm bei freier Quellenangabe)
  const qBible = normalizeQuiz({
    format: 'bibelquiz',
    categories: [
      {
        name: 'Bibel',
        questions: [
          { type: 'standard', prompt: 'Frage 1', answer: 'A1', reference: 'Micha 5,1;', passage: 'UnbekanntesBuch 9,9' },
          { type: 'standard', prompt: 'Frage 2', answer: 'A2', reference: '39 im Alten, 27 im Neuen Testament' },
        ],
      },
    ],
  });
  const bibleProblems = validateQuiz(qBible);
  assert.ok(bibleProblems.some((p) => /Semikolon/.test(p)));
  assert.ok(bibleProblems.some((p) => /UnbekanntesBuch/.test(p)));
  assert.ok(!bibleProblems.some((p) => /Feld 2/.test(p)), 'kein Fehlalarm bei freier Quellenangabe');

  // 5) Noten-Markierungen: reveal mit hints + sheetPages aber 0 marks
  const qSheet = normalizeQuiz({
    format: 'bibelquiz',
    categories: [
      {
        name: 'Lieder',
        questions: [
          {
            type: 'reveal',
            prompt: 'Welches Lied?',
            hints: ['Engelstimmen'],
            answer: 'Testlied',
            sheetPages: [{ file: 'media/p1.jpg', w: 1000, h: 1400, marks: [] }],
          },
        ],
      },
    ],
  });
  assert.ok(validateQuiz(qSheet).some((p) => /keine Markierungen/.test(p)));

  // 6) Alle 3 eingebauten Vorlagen melden 0 Probleme
  for (const name of ['beispielquiz', 'profiquiz', 'weihnachtsquiz']) {
    const tpl = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(root, 'templates', name, 'quiz.json'), 'utf8')));
    assert.deepEqual(validateQuiz(tpl), [], `${name} muss 0 Probleme haben`);
  }
});

await test('Phase 3A.4 – Vorlagen-Korrekturen: Weihnachtsquiz v17, Beispielquiz & Profi-Quiz (pq_029 & pq_008)', async () => {
  const { passageText, loadBible } = await import('../src/shared/bible.js');
  const { passageRef } = await import('../src/shared/model.js');
  const bible = await loadBible();

  // Weihnachtsquiz v17
  const wq = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(root, 'templates', 'weihnachtsquiz', 'quiz.json'), 'utf8')));
  assert.equal(wq.templateVersion, 17);
  const findW = (id) => wq.categories.flatMap((c) => [...c.questions, ...c.kidsQuestions]).find((q) => q.id === id);
  const e03 = findW('q_e03');
  assert.match(e03.notes, /Falle C:/);
  assert.doesNotMatch(e03.notes, /Falle D:/);
  assert.doesNotMatch(e03.choice.options[1], /Haus/i, 'q_e03 Option B spoilert q_003 nicht');
  const q004 = findW('q_004');
  assert.equal(q004.reference, 'Micha 5,1');
  assert.doesNotMatch(q004.notes, /alte Luther/i);
  const e01 = findW('q_e01');
  assert.match(e01.bonus.answer, /Spelt/);
  assert.match(e01.bonus.answer, /Dinkel/);
  assert.match(e01.notes, /Spelt/);
  assert.match(e01.notes, /Dinkel/);
  const blitzItems = wq.categories.find((c) => c.id === 'cat_blitz').questions.flatMap((q) => q.blitz.items);
  assert.equal(blitzItems.length, 200);
  assert.equal(blitzItems.filter((it) => /zöllner/i.test(it.q + ' ' + it.a) && /matthäus/i.test(it.q + ' ' + it.a)).length, 1);
  assert.equal(blitzItems.filter((it) => /lazarus/i.test(it.q + ' ' + it.a) && /(vier|4)\s*tage/i.test(it.q + ' ' + it.a)).length, 1);

  // Beispielquiz
  const bq = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(root, 'templates', 'beispielquiz', 'quiz.json'), 'utf8')));
  assert.equal(bq.categories.find((c) => c.id === 'cat_schaetzen').answerMode, 'all');
  const noahCount = bq.categories.flatMap((c) => [...c.questions, ...c.kidsQuestions])
    .flatMap((q) => (q.type === 'blitz' ? q.blitz.items.map((it) => `${it.q} ${it.a}`) : [`${q.prompt} ${q.answer}`]))
    .filter((t) => /noah|arche/i.test(t)).length;
  assert.equal(noahCount, 1, 'Noah/Arche nur noch 1× im Beispielquiz');

  // Profi-Quiz: pq_029 & pq_008 mit Luther 1912
  const pq = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(root, 'templates', 'profiquiz', 'quiz.json'), 'utf8')));
  const findP = (id) => pq.categories.flatMap((c) => c.questions).find((q) => q.id === id);
  const pq029 = findP('pq_029');
  const parts029 = passageText(bible, passageRef(pq029));
  assert.equal(parts029.length, 2);
  assert.equal(parts029[0].verses[0].n, 2);
  assert.equal(parts029[1].verses[0].n, 19);
  assert.match(parts029[0].verses[0].text, /Eichgrunde/);

  const pq008 = findP('pq_008');
  assert.equal(passageRef(pq008), '2. Samuel 17,27–29; 19,31–40');
  const parts008 = passageText(bible, passageRef(pq008));
  assert.equal(parts008.length, 2);
  assert.equal(parts008[1].verses[0].n, 31);
  assert.match(parts008[1].verses[0].text, /Barsillai/);
});

await test('Phase 3A.5 – Noten-Editor Auto-Markieren, PDF-Seiten-Picker & OCR-Fallback', async () => {
  const sheetEditSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'views', 'sheet-edit.js'), 'utf8');
  assert.match(sheetEditSrc, /Hinweise automatisch markieren/);
  assert.match(sheetEditSrc, /autoMark/);
  assert.match(sheetEditSrc, /Suche …/);

  const editorSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'views', 'editor.js'), 'utf8');
  assert.match(editorSrc, /export function pickPdfPages/);
  assert.match(editorSrc, /Original-PDF danach entfernen/);
  assert.match(editorSrc, /pdfPageCount/);
  assert.match(editorSrc, /pdfTextBoxes/);
  assert.match(editorSrc, /ocrImage/);
  assert.match(editorSrc, /matchSheetPhrases/);

  const pdfPagesSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'pdfpages.js'), 'utf8');
  assert.match(pdfPagesSrc, /export async function pdfPageCount/);
  assert.match(pdfPagesSrc, /export async function pdfTextBoxes/);

  const preloadSrc = fs.readFileSync(path.join(root, 'src', 'main', 'preload.cjs'), 'utf8');
  assert.match(preloadSrc, /ocr:image/);
  const webSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'platform', 'web.js'), 'utf8');
  assert.match(webSrc, /ocrImage/);

  // OCR-Modul: sicherer Fallback auf Nicht-macOS oder fehlender Datei + korrekte Vision-Koordinatenumrechnung
  const { ocrImageFile, visionRectToTopLeft } = await import('../src/main/ocr.js');
  assert.deepEqual(await ocrImageFile('/nicht/vorhanden.jpg', { platform: 'linux' }), []);
  assert.deepEqual(await ocrImageFile('/nicht/vorhanden.jpg', { platform: 'darwin' }), []);
  const topLeft = visionRectToTopLeft({ x: 0.1, y: 0.2, w: 0.3, h: 0.05 });
  assert.equal(Math.round(topLeft.y * 1000) / 1000, 0.75);
});

// ---------- Phase-4-Regressionstests (5 Live-Abend-Extras) ----------

async function readSseUntil(reader, predicate) {
  let buf = '';
  const dec = new TextDecoder();
  for (let i = 0; i < 20; i++) {
    if (predicate(buf)) return buf;
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    if (predicate(buf)) return buf;
  }
  return buf;
}

await test('Phase 4.1 – Team-Wechsel-Sperre, Geräte-Nummern & manuelles Verschieben (moveClient)', async () => {
  const { PhoneServer } = await import('../src/main/phones.js');
  const actions = [];
  let lastCounts = null;
  let lastMeta = null;
  const server = new PhoneServer({
    onAction: async (msg) => (actions.push(msg), { ok: true }),
    onClients: (c, meta) => { lastCounts = c; lastMeta = meta; },
  });
  assert.equal(server.teamLock, true, 'Team-Wechsel-Sperre ist standardmäßig AN');
  const { port } = await server.start(0, '127.0.0.1');
  const base = `http://127.0.0.1:${port}`;
  const ctrl1 = new AbortController();
  const ctrl2 = new AbortController();
  try {
    server.setState({
      gameId: 'g-lock',
      title: 'Test',
      teams: [{ id: 'tA', name: 'Rot', color: '#f00', score: 0 }, { id: 'tB', name: 'Blau', color: '#00f', score: 0 }],
      question: null,
    });

    // Gerät #1 wählt Team A → wird fest gebunden
    const sse1 = await fetch(`${base}/api/events?client=dev-1&team=tA`, { signal: ctrl1.signal });
    const r1 = sse1.body.getReader();
    const init1 = await readSseUntil(r1, (s) => s.includes('event: state'));
    assert.match(init1, /event: assign\ndata: \{"teamId":"tA","num":1,"locked":true\}/);
    assert.deepEqual(server.counts(), { tA: 1 });
    assert.deepEqual(lastCounts, { tA: 1 });
    assert.equal(lastMeta.devices.length, 1);
    assert.deepEqual(lastMeta.devices[0], { id: 'dev-1', num: 1, teamId: 'tA', online: true });

    // Manipulierter POST-Wechselversuch (dev-1 gibt tB an) wird serverseitig blockiert
    const hijackBuzz = await (await fetch(`${base}/api/buzz`, {
      method: 'POST',
      body: JSON.stringify({ clientId: 'dev-1', teamId: 'tB' }),
    })).json();
    assert.equal(hijackBuzz.ok, false);
    assert.match(hijackBuzz.error, /gesperrt/i);
    assert.equal(actions.length, 0);

    const hijackAns = await (await fetch(`${base}/api/answer`, {
      method: 'POST',
      body: JSON.stringify({ clientId: 'dev-1', teamId: 'tB', text: 'Schummel' }),
    })).json();
    assert.equal(hijackAns.ok, false);
    assert.equal(actions.length, 0);

    // Manipulierter Reload / SSE-Connect auf fremdes Team tB → Server zwingt Gerät #1 zurück in tA
    const sse1Retry = await fetch(`${base}/api/events?client=dev-1&team=tB`, { signal: ctrl2.signal });
    const r1Retry = sse1Retry.body.getReader();
    const retryChunk = await readSseUntil(r1Retry, (s) => s.includes('event: state'));
    assert.match(retryChunk, /event: assign\ndata: \{"teamId":"tA","num":1,"locked":true\}/);
    assert.deepEqual(server.counts(), { tA: 1 });
    ctrl2.abort();

    // Legitimer Buzz für eigenes Team klappt
    const okBuzz = await (await fetch(`${base}/api/buzz`, {
      method: 'POST',
      body: JSON.stringify({ clientId: 'dev-1', teamId: 'tA' }),
    })).json();
    assert.equal(okBuzz.ok, true);
    assert.deepEqual(actions, [{ type: 'buzz', teamId: 'tA', text: '' }]);

    // Moderator verschiebt Gerät #1 gezielt in Team B → sofortiges assign-Event + counts/clientList aktualisiert
    const moved = server.moveClient('dev-1', 'tB');
    assert.deepEqual(moved, { ok: true, teamId: 'tB', num: 1 });
    const movedChunk = await readSseUntil(r1, (s) => s.includes('"teamId":"tB"'));
    assert.match(movedChunk, /event: assign\ndata: \{"teamId":"tB","num":1,"locked":true\}/);
    assert.deepEqual(server.counts(), { tB: 1 });
    assert.deepEqual(server.clientList()[0], { id: 'dev-1', num: 1, teamId: 'tB', online: true });

    // Freigeben („Neu wählen lassen“)
    const freed = server.moveClient('dev-1', '');
    assert.equal(freed.ok, true);
    const freedChunk = await readSseUntil(r1, (s) => s.includes('"teamId":""'));
    assert.match(freedChunk, /event: assign\ndata: \{"teamId":"","num":1,"locked":true\}/);

    // Sperre aus → assign-Event meldet locked: false
    server.setTeamLock(false);
    const unlockedChunk = await readSseUntil(r1, (s) => s.includes('"locked":false'));
    assert.match(unlockedChunk, /"locked":false/);

    ctrl1.abort();
  } finally {
    await server.stop();
  }

  // Verkabelung für Laptop & Moderator-Tablet prüfen
  const phoneHtml = fs.readFileSync(path.join(root, 'src', 'phone', 'index.html'), 'utf8');
  assert.match(phoneHtml, /bibelquiz-client-id/);
  assert.match(phoneHtml, /addEventListener\('assign'/);
  assert.match(phoneHtml, /Gerät #\$\{deviceNum\}/);
  const playSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'views', 'play.js'), 'utf8');
  assert.match(playSrc, /Verbundene Handys/);
  assert.match(playSrc, /setPhoneTeamLock/);
  assert.match(playSrc, /movePhoneClient/);
  const remoteSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'remote.js'), 'utf8');
  assert.match(remoteSrc, /setPhoneTeamLock/);
  assert.match(remoteSrc, /movePhoneClient/);
});

await test('Phase 4.2 – Team-Sync ohne Datenleck: Zweitgerät im Team sieht myAnswer, fremdes Team nicht', async () => {
  const { PhoneServer } = await import('../src/main/phones.js');
  const { engine, quiz, game, rot, blau, done } = phoneEngine([
    { id: 'q1', type: 'choice', points: 300, prompt: 'Prophet?', choice: { options: ['Jona', 'Elia', 'Mose', 'David'], correct: 0 } },
  ]);
  const server = new PhoneServer();
  const { port } = await server.start(0, '127.0.0.1');
  const base = `http://127.0.0.1:${port}`;
  const ctrlA1 = new AbortController();
  const ctrlA2 = new AbortController();
  const ctrlB = new AbortController();
  try {
    engine.openQuestion('q1');
    engine.next();
    server.setState(phoneView(quiz, game, { includeTeamAnswers: true }));

    // Drei Handys: zwei in Team Rot (A1, A2), eins in Team Blau (B)
    const sseA1 = await fetch(`${base}/api/events?client=a1&team=${rot}`, { signal: ctrlA1.signal });
    const sseA2 = await fetch(`${base}/api/events?client=a2&team=${rot}`, { signal: ctrlA2.signal });
    const sseB = await fetch(`${base}/api/events?client=b1&team=${blau}`, { signal: ctrlB.signal });
    const rA1 = sseA1.body.getReader();
    const rA2 = sseA2.body.getReader();
    const rB = sseB.body.getReader();
    await readSseUntil(rA1, (s) => s.includes('event: state'));
    await readSseUntil(rA2, (s) => s.includes('event: state'));
    await readSseUntil(rB, (s) => s.includes('event: state'));

    // Team Rot (A1) loggt geheime Antwort ein
    assert.equal(engine.phoneAnswer(rot, 'GeheimeAntwortRot').ok, true);
    // Standard-phoneView() ohne Option verrät keine Team-Antworten
    assert.equal(JSON.stringify(phoneView(quiz, game)).includes('GeheimeAntwortRot'), false);
    // Server-Sync mit includeTeamAnswers
    server.setState(phoneView(quiz, game, { includeTeamAnswers: true }));

    // A2 (selbes Team Rot) bekommt myAnswer per SSE; teamAnswers darf NICHT im Stream stehen
    const chunkA2 = await readSseUntil(rA2, (s) => s.includes('event: state'));
    assert.match(chunkA2, /"myAnswer":\{"text":"GeheimeAntwortRot","second":null\}/);
    assert.equal(chunkA2.includes('teamAnswers'), false);

    // B (fremdes Team Blau) bekommt myAnswer: null und niemals die Antwort von Rot!
    const chunkB = await readSseUntil(rB, (s) => s.includes('event: state'));
    assert.match(chunkB, /"myAnswer":null/);
    assert.equal(chunkB.includes('GeheimeAntwortRot'), false, 'Fremdes Team darf Antwort von Team A nicht im SSE-Stream erhalten!');
    assert.equal(chunkB.includes('teamAnswers'), false);

    // 2. Versuch bei Entweder-Oder wird ebenfalls im eigenen Team synchronisiert, aber nicht geleakt
    engine.next(); // Möglichkeiten einblenden
    assert.equal(engine.phoneAnswer(rot, 'Jona').ok, true);
    server.setState(phoneView(quiz, game, { includeTeamAnswers: true }));
    const chunkA2b = await readSseUntil(rA2, (s) => s.includes('"second":"Jona"'));
    assert.match(chunkA2b, /"myAnswer":\{"text":"GeheimeAntwortRot","second":"Jona"\}/);
    const chunkBb = await readSseUntil(rB, (s) => s.includes('event: state'));
    assert.equal(chunkBb.includes('GeheimeAntwortRot'), false);
    assert.match(chunkBb, /"myAnswer":null/);

    ctrlA1.abort();
    ctrlA2.abort();
    ctrlB.abort();
  } finally {
    await server.stop();
    done();
  }
});

await test('Phase 4.3 – Lobby-Test-Buzzer: keine Spielwirkung, triggert Ping-Callback & Bühne pulst', async () => {
  const { PhoneServer } = await import('../src/main/phones.js');
  const { renderStage } = await import('../src/renderer/game/stage.js');
  const { engine, quiz, game, rot, blau, done } = phoneEngine([
    { id: 'q1', points: 100, answer: 'Noah' },
  ]);
  const actions = [];
  const pings = [];
  const server = new PhoneServer({
    onAction: async (msg) => (actions.push(msg), { ok: true }),
    onTestBuzz: (info) => pings.push(info),
  });
  const { port } = await server.start(0, '127.0.0.1');
  const base = `http://127.0.0.1:${port}`;
  try {
    // Keine Frage offen (Lobby / Brett)
    assert.equal(game.current, null);
    server.setState(phoneView(quiz, game, { includeTeamAnswers: true }));

    const res = await (await fetch(`${base}/api/test-buzz`, {
      method: 'POST',
      body: JSON.stringify({ clientId: 'lobby-1', teamId: rot }),
    })).json();
    assert.deepEqual(res, { ok: true });
    assert.equal(pings.length, 1);
    assert.equal(pings[0].teamId, rot);
    assert.equal(pings[0].clientId, 'lobby-1');
    // Keinerlei Spielwirkung: keine onAction, keine Punkte, kein Log
    assert.equal(actions.length, 0);
    assert.deepEqual(game.log, []);
    assert.equal(teamScores(game)[rot], 0);

    // Fremdes Team bei aktivem Lock auch für Test-Buzzer gesperrt
    const wrongTeam = await (await fetch(`${base}/api/test-buzz`, {
      method: 'POST',
      body: JSON.stringify({ clientId: 'lobby-1', teamId: blau }),
    })).json();
    assert.equal(wrongTeam.ok, false);
    assert.equal(pings.length, 1);

    // Am Beamer (QR-Overlay & Pausen-Screen) bekommt der Team-Chip die Klasse 'ping'
    await withFakeDom(() => {
      const phone = { url: 'http://192.168.1.5:8770/', qr: '<svg></svg>', clients: { [rot]: 1 }, testPing: { teamId: rot, at: Date.now() } };
      engine.toggleJoin(true);
      const joinStage = renderStage({ quiz, game, mediaUrl: (p) => p, phone });
      const pingedJoin = joinStage.querySelectorAll('.join-team').filter((el) => el.classList.contains('ping'));
      assert.equal(pingedJoin.length, 1);
      assert.match(pingedJoin[0].textContent, /Rot/);

      engine.togglePause(true);
      const pauseStage = renderStage({ quiz, game, mediaUrl: (p) => p, phone });
      const pingedPause = pauseStage.querySelectorAll('.join-team').filter((el) => el.classList.contains('ping'));
      assert.equal(pingedPause.length, 1);
      assert.match(pingedPause[0].textContent, /Rot/);
    });
  } finally {
    await server.stop();
    done();
  }
});

await test('Phase 4.4 – Pausen-Screen: togglePause, Taste W & Escape, openQuestion, stageKey & renderStage', async () => {
  const { handleKey } = await import('../src/renderer/game/keys.js');
  const { renderStage } = await import('../src/renderer/game/stage.js');
  const { REMOTE_ACTIONS } = engineMod;
  const { engine, game, rot, blau, done } = engineFor();
  const quiz = engine.quiz;

  assert.equal(game.pause, false);
  assert.ok(REMOTE_ACTIONS.has('togglePause'), 'togglePause muss in REMOTE_ACTIONS sein');

  const keyNormal = stageKey(game);
  // Taste W am Brett schaltet Pause an
  assert.equal(handleKey(engine, { code: 'KeyW', key: 'w', repeat: false }), true);
  assert.equal(game.pause, true);
  const keyPause = stageKey(game);
  assert.notEqual(keyPause, keyNormal, 'stageKey muss auf game.pause reagieren');

  // Beamer vor erster Frage: „Gleich geht’s weiter …“ ohne Punktestand (da alle 0 Punkte)
  await withFakeDom(() => {
    const stage1 = renderStage({ quiz, game, mediaUrl: (p) => p });
    const pauseEl = stage1.querySelector('.pause-screen');
    assert.ok(pauseEl, 'renderStage muss .pause-screen rendern');
    assert.match(pauseEl.textContent, /Gleich geht’s weiter/);
    assert.doesNotMatch(pauseEl.textContent, /☕ Pause/);
    assert.equal(pauseEl.querySelector('.pause-scores'), null);
  });

  // Escape beendet Pause
  assert.equal(handleKey(engine, { code: 'Escape', key: 'Escape', repeat: false }), true);
  assert.equal(game.pause, false);

  // Automatisches Schließen bei openQuestion()
  engine.togglePause(true);
  assert.equal(game.pause, true);
  engine.openQuestion('q1');
  assert.equal(game.pause, false);
  engine.next();
  engine.judge(true);
  engine.closeQuestion();

  // Nach gespieltem Feld & Punkten > 0 + Handys: „☕ Pause“, Punktestand und QR-Code
  game.phones = true;
  engine.togglePause(true);
  assert.equal(game.pause, true);
  const keyWithScores = stageKey(game);
  engine.award(blau, 50);
  assert.notEqual(stageKey(game), keyWithScores, 'stageKey während Pause reagiert auf Punktestand');

  await withFakeDom(() => {
    const phone = { url: 'http://192.168.1.9:8770/', qr: '<svg></svg>', clients: { [rot]: 2 } };
    const stage2 = renderStage({ quiz, game, mediaUrl: (p) => p, phone });
    const pauseEl = stage2.querySelector('.pause-screen');
    assert.ok(pauseEl);
    assert.match(pauseEl.textContent, /☕ Pause/);
    assert.ok(pauseEl.querySelector('.pause-scores'), 'kompakter Punktestand sichtbar bei Punkten > 0');
    assert.ok(pauseEl.querySelector('.pause-qr'), 'QR-Code sichtbar bei aktiven Handys');
    assert.match(pauseEl.textContent, /192\.168\.1\.9:8770/);
  });

  done();
});

await test('Phase 4.5 – Bibel-Overlay Vers-Kontext: passageText before/after, expandSource & stageKey', async () => {
  const b = await import('../src/shared/bible.js');
  const { REMOTE_ACTIONS } = engineMod;
  const bible = await b.loadBible();

  // 1) Micha 5,1 mit before: 1, after: 1 → bleibt bei Vers 1 vorn, hängt Vers 2 als Kontext an
  const m1 = b.passageText(bible, 'Micha 5,1', 12, { before: 1, after: 1 });
  assert.equal(m1.length, 1);
  assert.equal(m1[0].title, 'Micha 5,1–2');
  assert.deepEqual(m1[0].verses.map((v) => v.n), [1, 2]);
  assert.equal(Boolean(m1[0].verses[0].context), false);
  assert.equal(m1[0].verses[1].context, true);

  // 2) Micha 5,2 mit before: 1, after: 1 → Verse 1, 2, 3 (1 und 3 sind context)
  const m2 = b.passageText(bible, 'Micha 5,2', 12, { before: 1, after: 1 });
  assert.equal(m2[0].title, 'Micha 5,1–3');
  assert.deepEqual(m2[0].verses.map((v) => v.n), [1, 2, 3]);
  assert.equal(m2[0].verses[0].context, true);
  assert.equal(Boolean(m2[0].verses[1].context), false);
  assert.equal(m2[0].verses[2].context, true);

  // 3) Effektives max wächst um before + after (nichts wird abgeschnitten)
  const lk = b.passageText(bible, 'Lukas 2,4–6', 3, { before: 1, after: 2 });
  assert.deepEqual(lk[0].verses.map((v) => v.n), [3, 4, 5, 6, 7, 8]);
  assert.equal(lk[0].cut, false);

  // 4) engine.expandSource() + Clamping 0..5 + stageKey + REMOTE_ACTIONS + Reset bei openQuestion
  assert.ok(REMOTE_ACTIONS.has('expandSource'));
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [{ name: 'Bibel', questions: [{ id: 'qb1', points: 100, prompt: 'Ort?', answer: 'Bethlehem', reference: 'Micha 5,1' }] }],
  });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};
  engine.openQuestion('qb1');
  assert.equal(game.current.sourceBefore, 0);
  assert.equal(game.current.sourceAfter, 0);
  engine.next();
  engine.judge(true);
  engine.toggleSource(true);
  const k0 = stageKey(game);
  engine.expandSource(1, 0);
  assert.equal(game.current.sourceBefore, 1);
  assert.equal(game.current.sourceAfter, 0);
  const k1 = stageKey(game);
  assert.notEqual(k1, k0, 'stageKey muss auf sourceBefore reagieren');
  engine.expandSource(0, 10); // wird auf 5 gekappt
  assert.equal(game.current.sourceAfter, 5);
  assert.notEqual(stageKey(game), k1, 'stageKey muss auf sourceAfter reagieren');
  engine.expandSource(0, 0); // Standard zurücksetzen
  assert.equal(game.current.sourceBefore, 0);
  assert.equal(game.current.sourceAfter, 0);
  // Neu öffnen setzt ebenfalls zurück
  engine.expandSource(2, 3);
  engine.openQuestion('qb1');
  assert.equal(game.current.sourceBefore, 0);
  assert.equal(game.current.sourceAfter, 0);
  engine.dispose();

  // UI-Knöpfe & Übersetzungshinweis vorhanden
  const playSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'views', 'play.js'), 'utf8');
  assert.match(playSrc, /▲ Vers davor/);
  assert.match(playSrc, /▼ Vers danach/);
  assert.match(playSrc, /↺ Standard/);
  const stageSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'game', 'stage.js'), 'utf8');
  assert.match(stageSrc, /Übersetzung:/);
});

await test('Phase 4.6 – Moderations-Spickzettel: Inhalt, Entweder-Oder, Blitzrunden, XSS-Escaping & @media print', async () => {
  const { renderCheatSheetHtml } = await import('../src/shared/cheatsheet.js');
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    title: 'Gemeinde-Quiz <script>alert(1)</script>',
    categories: [
      {
        name: 'Bibelwissen & Mehr',
        description: 'Spannende Fragen',
        questions: [
          {
            type: 'standard',
            points: 200,
            prompt: 'Wer baute die Arche? <img src=x onerror=alert(2)>',
            answer: 'Noah',
            reference: '1. Mose 6,14',
            bonus: { points: 100, question: 'Wie hießen seine Söhne?', answer: 'Sem, Ham & Jafet' },
            notes: 'Achtung: <script>evil()</script>',
          },
          {
            type: 'choice',
            points: 300,
            prompt: 'Wo wurde Jesus geboren?',
            choice: { options: ['Nazareth', 'Bethlehem', 'Jericho', 'Kapernaum'], correct: 1 },
            reference: 'Micha 5,1',
          },
        ],
        kidsQuestions: [
          { type: 'standard', points: 100, prompt: 'Welches Tier schluckte Jona?', answer: 'Großer Fisch' },
        ],
      },
      {
        name: 'Blitzrunde',
        questions: [
          {
            type: 'blitz',
            points: 0,
            blitz: {
              seconds: 45,
              pointsPerCorrect: 50,
              items: [
                { q: 'Erstes Buch der Bibel?', a: '1. Mose' },
                { q: 'Letztes Buch?', a: 'Offenbarung' },
              ],
            },
          },
        ],
      },
    ],
  });

  const html = renderCheatSheetHtml(quiz, { date: new Date('2026-12-13T12:00:00Z') });
  assert.match(html, /^<!DOCTYPE html>/);
  assert.match(html, /@media print/);
  assert.match(html, /Bibelwissen &amp; Mehr/);
  assert.match(html, /<strong>Noah<\/strong>/);
  assert.match(html, /1\. Mose 6,14/);
  assert.match(html, /Sem, Ham &amp; Jafet/);
  assert.match(html, /✔ B: Bethlehem/);
  assert.match(html, /Kinderfragen/);
  assert.match(html, /Großer Fisch/);
  assert.match(html, /Blitzrunde/);
  assert.match(html, /Erstes Buch der Bibel\?/);
  assert.match(html, /<strong>Offenbarung<\/strong>/);

  // Strenger XSS-Schutz: keine rohen <script>- oder <img>-Tags aus Benutzereingaben
  assert.equal(html.includes('<script>'), false, 'rohes <script> darf niemals im Spickzettel erscheinen');
  assert.equal(html.includes('<img '), false, 'rohes <img> darf niemals im Spickzettel erscheinen');
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&lt;script&gt;evil\(\)&lt;\/script&gt;/);

  // Electron- & Browser-Verkabelung ohne Aufweichung von setWindowOpenHandler
  const mainSrc = fs.readFileSync(path.join(root, 'src', 'main', 'main.js'), 'utf8');
  assert.match(mainSrc, /ipcMain\.handle\('cheatsheet:print'/);
  assert.match(mainSrc, /javascript:\s*false/);
  assert.match(mainSrc, /hardenWindow\(printWin\)/);
  const preloadSrc = fs.readFileSync(path.join(root, 'src', 'main', 'preload.cjs'), 'utf8');
  assert.match(preloadSrc, /printCheatSheet/);
  const editorSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'views', 'editor.js'), 'utf8');
  assert.match(editorSrc, /Spickzettel drucken/);
  const webSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'platform', 'web.js'), 'utf8');
  assert.match(webSrc, /printCheatSheet/);
});

await test('Hotfix 1 – Bonusfrage: schließt Quellen-Overlay, hasBonus für q_001 & Direkt-Buttons in renderAnswerBox', async () => {
  const { hasBonus, REMOTE_ACTIONS } = engineMod;
  const { renderStage } = await import('../src/renderer/game/stage.js');

  assert.ok(REMOTE_ACTIONS.has('toggleBonus'));
  assert.ok(REMOTE_ACTIONS.has('revealBonus'));

  // q_001 (Weihnachten 100) & alle Bonusfragen der Vorlagen werden sauber erkannt
  const wq = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(root, 'templates', 'weihnachtsquiz', 'quiz.json'), 'utf8')));
  const allWq = wq.categories.flatMap((c) => [...c.questions, ...c.kidsQuestions]);
  const q001 = allWq.find((q) => q.id === 'q_001');
  assert.ok(q001, 'q_001 im Weihnachtsquiz vorhanden');
  assert.equal(hasBonus(q001), true, 'hasBonus erkennt q_001');
  const bonusQuestions = allWq.filter((q) => q.bonus?.question);
  assert.ok(bonusQuestions.length >= 3);
  for (const bq of bonusQuestions) assert.equal(hasBonus(bq), true, `hasBonus erkennt ${bq.id}`);
  assert.equal(hasBonus({ type: 'standard', bonus: { points: 50, question: '   ' } }), false);
  assert.equal(hasBonus({ type: 'blitz', bonus: { points: 50, question: 'Frage?' } }), false);

  // q_001 hat sowohl Bonusfrage als auch Bibelstelle (Lukas 2,1–3)
  const game = createGame(wq, { teams: [{ name: 'Rot' }, { name: 'Blau' }], jokers: false });
  const engine = new GameEngine(wq, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};

  engine.openQuestion('q_001');
  engine.next(); // question
  engine.judge(true); // answer
  assert.equal(game.current.phase, 'answer');

  // Bibel-Overlay öffnen
  engine.toggleSource(true);
  assert.equal(game.current.source, true);

  // Zusatzfrage auf Beamer geben → schließt automatisch das offene Quellen-Overlay
  engine.toggleBonus(true);
  assert.equal(game.current.bonusAsked, true);
  assert.equal(game.current.bonusShown, false);
  assert.equal(game.current.source, false, 'toggleBonus(true) muss cur.source auf false setzen');

  await withFakeDom(() => {
    const stage = renderStage({ quiz: wq, game, mediaUrl: (p) => p });
    const bonusEl = stage.querySelector('.answer-bonus');
    assert.ok(bonusEl, 'stage.js rendert .answer-bonus');
    assert.match(bonusEl.textContent, /Statthalter in Syrien/);
    assert.equal(bonusEl.querySelector('.bonus-a'), null, 'Bonus-Antwort noch verborgen');
    assert.equal(stage.querySelector('.source-overlay'), null, 'Kein .source-overlay über der Zusatzfrage');
  });

  // Auch wenn das Quellen-Overlay danach wieder geöffnet wird: next() / revealBonus() löst Antwort auf und schließt Overlay
  engine.toggleSource(true);
  assert.equal(game.current.source, true);
  engine.next();
  assert.equal(game.current.bonusShown, true);
  assert.equal(game.current.source, false);

  await withFakeDom(() => {
    const stage = renderStage({ quiz: wq, game, mediaUrl: (p) => p });
    const bonusAns = stage.querySelector('.answer-bonus')?.querySelector('.bonus-a');
    assert.ok(bonusAns, 'Bonus-Antwort am Beamer sichtbar');
    assert.match(bonusAns.textContent, /Quirinius/);
    assert.equal(stage.querySelector('.source-overlay'), null);
  });

  // Direktauflösung per revealBonus()
  engine.toggleBonus(false);
  assert.equal(game.current.bonusAsked, false);
  engine.toggleSource(true);
  engine.revealBonus();
  assert.equal(game.current.bonusAsked, true);
  assert.equal(game.current.bonusShown, true);
  assert.equal(game.current.source, false);

  engine.dispose();

  // Direkt-Buttons in renderAnswerBox (play.js) vorhanden
  const playSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'views', 'play.js'), 'utf8');
  assert.match(playSrc, /📺 Zusatzfrage am Beamer zeigen \(erst nach Auflösung\)/);
  assert.match(playSrc, /📺 Auf Beamer zeigen \(X\)/);
  assert.match(playSrc, /✔ Antwort am Beamer zeigen/);
  assert.match(playSrc, /✔ Am Beamer sichtbar/);
  assert.match(playSrc, /renderBonusControls\(q, cur\)/);
});

await test('Hotfix 2 – Abgeschlossene Felder komplett sperren: Engine, renderBoard, CSS & moveSelection', async () => {
  const { renderStage, boardLayout } = await import('../src/renderer/game/stage.js');
  const { nextOpenCell } = await import('../src/renderer/views/play.js');

  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [
      { name: 'Kat A', questions: [{ id: 'a1', points: 100, answer: '1' }, { id: 'a2', points: 200, answer: '2' }] },
      { name: 'Kat B', questions: [{ id: 'b1', points: 100, answer: '3' }, { id: 'b2', points: 200, answer: '4' }] },
      { name: 'Kat C', questions: [{ id: 'c1', points: 100, answer: '5' }, { id: 'c2', points: 200, answer: '6' }] },
    ],
  });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};

  // b1 und a2 als gespielt abschließen
  engine.openQuestion('b1'); engine.next(); engine.judge(true); engine.closeQuestion();
  engine.openQuestion('a2'); engine.next(); engine.judge(true); engine.closeQuestion();
  assert.equal(game.played.b1, true);
  assert.equal(game.played.a2, true);

  // 1) Engine sperrt bereits gespielte Felder
  engine.openQuestion('b1');
  assert.equal(game.current, null, 'openQuestion darf gespieltes Feld nicht mehr öffnen');

  // 2) renderBoard: gespielte Zellen sind disabled, ohne Click-Handler und ohne selected-Rahmen
  await withFakeDom(() => {
    const clicked = [];
    const stage = renderStage({ quiz, game, mediaUrl: (p) => p, onCellClick: (id) => clicked.push(id), selected: 'b1' });
    const buttons = stage.querySelectorAll('button');
    assert.equal(buttons.length, 6);
    const playedBtns = buttons.filter((b) => b.classList.contains('played'));
    const openBtns = buttons.filter((b) => !b.classList.contains('played'));
    assert.equal(playedBtns.length, 2);
    assert.equal(openBtns.length, 4);
    for (const btn of playedBtns) {
      assert.equal(btn.disabled, true, 'gespielte Zelle muss disabled sein');
      assert.equal(btn.classList.contains('selected'), false, 'gespielte Zelle darf keinen selected-Rahmen bekommen');
      assert.equal(btn._listeners.click, undefined, 'gespielte Zelle darf keinen onclick-Handler haben');
    }
    for (const btn of openBtns) {
      assert.ok(!btn.disabled, 'offene Zelle darf nicht disabled sein');
      assert.equal(btn._listeners.click?.length, 1, 'offene Zelle hat Click-Handler');
    }
    openBtns[0]._listeners.click[0]();
    assert.deepEqual(clicked, ['a1']);
  });

  // 3) moveSelection / nextOpenCell überspringt bereits gespielte Felder
  const { grid } = boardLayout(quiz, game);
  assert.equal(nextOpenCell(grid, game.played, 'a1', 1, 0), 'c1', 'rechts überspringt gespieltes b1');
  assert.equal(nextOpenCell(grid, game.played, 'a1', 0, 1), 'b2', 'unten überspringt gespieltes a2 und springt zum nächsten offenen Feld');
  assert.equal(nextOpenCell(grid, game.played, 'c1', -1, 0), 'a1', 'links überspringt gespieltes b1');
  assert.equal(nextOpenCell(grid, { a1: true, a2: true, b1: true, b2: true, c1: true, c2: true }, 'a1', 1, 0), null, 'wenn alle gespielt sind → null');

  // 4) stage.css & play.js Absicherung
  const stageCss = fs.readFileSync(path.join(root, 'src', 'renderer', 'stage.css'), 'utf8');
  assert.match(stageCss, /\.cell\.played\s*\{[^}]*cursor:\s*default/);
  assert.match(stageCss, /\.cell\.played\s*\{[^}]*pointer-events:\s*none/);
  const playSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'views', 'play.js'), 'utf8');
  assert.match(playSrc, /openSelection:\s*\(\)\s*=>\s*selected\s*&&\s*!game\.played\[selected\]\s*&&\s*engine\.openQuestion\(selected\)/);

  engine.dispose();
});

await test('Hotfix 3 – Bibeltext-Markierung für Zusatzfragen & Klammer-Alternativen (z. B. Cyrenius)', async () => {
  const bib = await import('../src/shared/bible.js');
  const { renderStage } = await import('../src/renderer/game/stage.js');
  const bible = await bib.loadBible();

  // 1) answerPhrases: Doppelpunkt-Klammern, Zitate in Klammern, Alternativnamen, Bibelstellen ignorieren, Deduplizierung
  const q001Bonus = answerPhrases('Quirinius (ältere Luther-Bibeln: Cyrenius), Lukas 2,2');
  assert.ok(q001Bonus.includes('Quirinius'));
  assert.ok(q001Bonus.includes('Cyrenius'), 'Cyrenius muss aus Doppelpunkt-Klammer extrahiert werden');
  assert.deepEqual(
    answerPhrases('Roggen – im Vers stehen Weizen, Gerste, Bohnen, Linsen, Hirse und Spelt (Luther 1912: „Spelt“, Schlachter 2000: „Dinkel“).'),
    ['Spelt', 'Dinkel'],
  );
  assert.deepEqual(answerPhrases('Jitro (auch Reguël genannt)'), ['Jitro', 'Reguël']);
  assert.deepEqual(answerPhrases('Pnuël (Peniël) am Jabbok'), ['Pnuël am Jabbok', 'Peniël']);
  assert.ok(answerPhrases('Artemis (Luther: Diana), Apostelgeschichte 19,24').includes('Diana'));
  assert.deepEqual(answerPhrases('Elisa (2. Könige 2,12)'), ['Elisa']);
  assert.deepEqual(answerPhrases('Cyrenius (bzw. Cyrenius, zu alt)'), ['Cyrenius']);

  // 2) Weihnachten 100 (q_001, Lukas 2,1–3): Augustus & Cyrenius markiert; ohne Bonus kein Spoiler
  const wq = normalizeQuiz(JSON.parse(fs.readFileSync(path.join(root, 'templates', 'weihnachtsquiz', 'quiz.json'), 'utf8')));
  const q001 = wq.categories.flatMap((c) => c.questions).find((q) => q.id === 'q_001');
  assert.ok(q001);

  const marked = (phrases) => {
    const r = bib.markPassage(bib.passageText(bible, 'Lukas 2,1–3'), phrases);
    return r.parts.flatMap((p) => p.verses.flatMap((v) => v.segments.filter((s) => s.mark).map((s) => s.text)));
  };

  const withBonus = marked(markPhrases(q001));
  assert.deepEqual(withBonus, ['Augustus', 'Cyrenius'], 'Lukas 2,1–3 muss Augustus und Cyrenius markieren');

  const withoutBonus = marked(markPhrases(q001, { includeBonus: false }));
  assert.deepEqual(withoutBonus, ['Augustus'], 'ohne Bonus darf nur Augustus markiert werden (kein Spoiler)');

  assert.deepEqual(markPhrases({ ...q001, marks: ['-'] }), [], 'explizites "-" bleibt leer trotz Bonusfrage');

  // 3) renderSource in stage.js: includeBonus = !cur.bonusAsked || Boolean(cur.bonusShown)
  const game = createGame(wq, { teams: [{ name: 'Rot' }], jokers: false });
  const engine = new GameEngine(wq, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};
  engine.openQuestion('q_001');
  engine.next();
  engine.judge(true);

  await withFakeDom(() => {
    // Zusatzfrage aktiv gestellt, Antwort noch verborgen → kein Spoiler im Bibeltext-Overlay
    game.current.bonusAsked = true;
    game.current.bonusShown = false;
    game.current.source = true;
    const stageHidden = renderStage({ quiz: wq, game, mediaUrl: (p) => p });
    const marksHidden = JSON.parse(stageHidden.querySelector('.src-passage').dataset.marks);
    assert.ok(marksHidden.includes('Augustus'));
    assert.equal(marksHidden.includes('Cyrenius'), false, 'kein Cyrenius-Spoiler solange Bonusfrage unaufgelöst');

    // Zusatzfrage aufgelöst → beide Suchbegriffe im Overlay
    game.current.bonusShown = true;
    const stageShown = renderStage({ quiz: wq, game, mediaUrl: (p) => p });
    const marksShown = JSON.parse(stageShown.querySelector('.src-passage').dataset.marks);
    assert.ok(marksShown.includes('Augustus'));
    assert.ok(marksShown.includes('Cyrenius'), 'nach Auflösung der Bonusfrage wird Cyrenius mit markiert');

    // Bonusfrage nicht gestellt → beide Suchbegriffe im Overlay
    game.current.bonusAsked = false;
    game.current.bonusShown = false;
    const stageDefault = renderStage({ quiz: wq, game, mediaUrl: (p) => p });
    const marksDefault = JSON.parse(stageDefault.querySelector('.src-passage').dataset.marks);
    assert.ok(marksDefault.includes('Augustus'));
    assert.ok(marksDefault.includes('Cyrenius'));
  });

  engine.dispose();
});

await test('Optimierung 1–3 – Service Worker: vollständige Vorab-Liste, schneller Start bei hängendem Netz, nur ein Worker', async () => {
  const vm = await import('node:vm');
  const swSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'sw.js'), 'utf8');

  // 1) Vorab-Liste: jede Programmdatei der Browser-Version steht drin, und jeder Eintrag existiert
  const listMatch = swSrc.match(/const PRECACHE = \[([\s\S]*?)\];/);
  assert.ok(listMatch, 'PRECACHE-Liste fehlt');
  const listed = [...listMatch[1].matchAll(/'([^']*)'/g)].map((m) => m[1]);
  for (const rel of listed) assert.ok(fs.existsSync(path.join(root, rel)), `PRECACHE-Eintrag fehlt auf der Platte: ${rel}`);
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(path.join(dir, d.name)) : [path.relative(root, path.join(dir, d.name)).split(path.sep).join('/')]);
  const notNeeded = new Set(['src/renderer/sw.js', 'src/renderer/remote.html', 'src/renderer/remote.js']); // Tablet läuft über den Laptop-Server
  const files = [...walk(path.join(root, 'src', 'renderer')), ...walk(path.join(root, 'src', 'shared'))]
    .filter((f) => !notNeeded.has(f) && !/vendor\/pdfjs\/(LICENSE|README\.txt)$/.test(f) && !/\.DS_Store$/.test(f));
  for (const f of files) assert.ok(listed.includes(f), `Programmdatei fehlt in PRECACHE (sw.js): ${f}`);
  assert.ok(listed.includes('src/shared/bibel/luther1912.js'), 'Bibel muss offline verfügbar sein');

  // Testumgebung für sw.js (wie in Phase 2B.3, plus install/message und Zeitsteuerung)
  function runSw({ fetchImpl, cachedMap = new Map(), location = 'https://quiz.example/sw.js' }) {
    const listeners = {};
    const puts = [];
    const cacheObj = {
      async put(req, res) { const key = typeof req === 'string' ? req : req.url; puts.push(key); cachedMap.set(key, res); },
      async match(req) { return cachedMap.get(typeof req === 'string' ? req : req.url) || undefined; },
    };
    const sandbox = {
      URL, Request, Response, Headers, AbortController, setTimeout, clearTimeout, fetch: fetchImpl,
      caches: {
        async open() { return cacheObj; },
        async keys() { return []; },
        async delete() { return true; },
        async match(req) { return cachedMap.get(typeof req === 'string' ? req : req.url) || null; },
      },
      self: {
        location: new URL(location),
        registration: { scope: new URL('./', location).href },
        skipWaiting: async () => {},
        clients: { claim: async () => {} },
        addEventListener(type, fn) { listeners[type] = fn; },
      },
    };
    vm.runInNewContext(swSrc, sandbox);
    const waits = [];
    return {
      puts, cachedMap, waits,
      triggerFetch(req) {
        let promise;
        listeners.fetch({ request: req, respondWith(p) { promise = p; }, waitUntil(p) { waits.push(p); } });
        return promise;
      },
      async install() { let p; listeners.install({ waitUntil(x) { p = x; } }); return p; },
      async message(data) { let p; listeners.message({ data, waitUntil(x) { p = x; } }); await p; },
    };
  }
  const res = ({ url, ct = 'text/javascript', body = '//', etag = null }) => {
    const headers = new Headers({ 'content-type': ct });
    if (etag) headers.set('etag', etag);
    const r = { ok: true, status: 200, type: 'basic', redirected: false, url, headers, async text() { return body; } };
    r.clone = () => res({ url, ct, body, etag });
    return r;
  };

  // 2) Hängendes Netz: erste Datei wartet auf den Timeout, alle weiteren kommen sofort aus dem Zwischenspeicher
  const appJs = 'https://quiz.example/src/renderer/app.js';
  const domJs = 'https://quiz.example/src/renderer/dom.js';
  const swHang = runSw({
    fetchImpl: () => Promise.reject(new DOMException('Aborted', 'AbortError')),
    cachedMap: new Map([[appJs, res({ url: appJs, body: '// app' })], [domJs, res({ url: domJs, body: '// dom' })]]),
  });
  assert.equal(await (await swHang.triggerFetch(new Request(appJs))).text(), '// app');
  assert.equal(swHang.waits.length, 0, 'erste Anfrage fragt das Netz direkt');
  // Derselbe Worker merkt sich "Netz hängt": die nächste Datei kommt sofort aus dem Zwischenspeicher
  const started = Date.now();
  assert.equal(await (await swHang.triggerFetch(new Request(domJs))).text(), '// dom');
  assert.ok(Date.now() - started < 500, 'darf bei hängendem Netz nicht auf den Timeout warten');
  assert.equal(swHang.waits.length, 1, 'im Hintergrund wird trotzdem beim Server nachgefragt');
  await Promise.allSettled(swHang.waits);

  // 3) Installieren: alle kleinen Dateien landen im Zwischenspeicher (höchstens 4 Downloads gleichzeitig);
  //    Bibel und pdf.js kommen erst mit der Nachricht 'precache' nach dem Start; Unverändertes wird nicht neu geschrieben
  const large = ['src/shared/bibel/luther1912.js', 'src/renderer/vendor/pdfjs/pdf.min.mjs', 'src/renderer/vendor/pdfjs/pdf.worker.min.mjs'];
  let running = 0;
  let maxRunning = 0;
  const okFetch = async (req) => {
    running++; maxRunning = Math.max(maxRunning, running);
    await new Promise((r) => setTimeout(r, 2));
    running--;
    const url = req.url;
    const isPage = url.endsWith('/') || url.endsWith('.html');
    return res({ url, ct: isPage ? 'text/html' : 'text/javascript', body: isPage ? '<title>Bibelquiz-Studio</title>' : '//', etag: '"v1"' });
  };
  const swInstall = runSw({ fetchImpl: okFetch });
  await swInstall.install();
  const abs = (rel) => new URL(rel, 'https://quiz.example/').href;
  for (const rel of listed) assert.equal(swInstall.cachedMap.has(abs(rel)), !large.includes(rel), `install: ${rel}`);
  assert.ok(swInstall.cachedMap.has('https://quiz.example/'), 'Startadresse wird vorab gespeichert');
  assert.ok(maxRunning <= 4, `zu viele gleichzeitige Downloads: ${maxRunning}`);
  await swInstall.message('precache');
  for (const rel of large) assert.ok(swInstall.cachedMap.has(abs(rel)), `nach dem Start nachgeladen: ${rel}`);
  const before = swInstall.puts.length;
  await swInstall.message('precache');
  assert.equal(swInstall.puts.length, before, 'unveränderte Dateien (Bibel 4 MB) nicht erneut schreiben');

  // Installation bei hängendem Netz schlägt fehl → die alte Version samt Zwischenspeicher bleibt aktiv
  let attempts = 0;
  const swFail = runSw({ fetchImpl: async (req) => {
    attempts++;
    if (req.url.endsWith('app.js')) throw new DOMException('Aborted', 'AbortError');
    return okFetch(req);
  } });
  await assert.rejects(swFail.install(), /unvollständig/);
  assert.ok(attempts < listed.length, 'nach dem ersten Netzfehler keine weiteren Downloads starten');

  // Captive-Portal (200 mit fremdem HTML): gilt als "Netz hängt", nächste Datei kommt sofort aus dem Speicher
  const swPortal = runSw({
    fetchImpl: async () => res({ url: appJs, ct: 'text/html', body: '<html>WLAN-Anmeldung</html>' }),
    cachedMap: new Map([[appJs, res({ url: appJs, body: '// app' })], [domJs, res({ url: domJs, body: '// dom' })]]),
  });
  assert.equal(await (await swPortal.triggerFetch(new Request(appJs))).text(), '// app');
  await swPortal.triggerFetch(new Request(domJs));
  assert.equal(swPortal.waits.length, 1, 'zweite Datei: aus dem Speicher, eine Hintergrund-Nachfrage');
  await swPortal.triggerFetch(new Request(domJs));
  assert.equal(swPortal.waits.length, 1, 'nur eine Hintergrund-Nachfrage zur Zeit');
  await Promise.allSettled(swPortal.waits);

  // Auch wenn nur src/renderer/sw.js registriert ist, zeigt die Liste auf den Hauptordner
  const swInner = runSw({ location: 'https://quiz.example/src/renderer/sw.js', fetchImpl: okFetch });
  await swInner.install();
  assert.ok(swInner.cachedMap.has('https://quiz.example/src/shared/model.js'));

  // 4) app.js: alte Registrierung unter src/renderer/ wird abgemeldet; Ansichten werden erst bei Bedarf geladen
  const appSrc = fs.readFileSync(path.join(root, 'src', 'renderer', 'app.js'), 'utf8');
  assert.match(appSrc, /getRegistrations\(\)/);
  assert.match(appSrc, /\.unregister\(\)/);
  assert.match(appSrc, /other\.scope\.startsWith\(reg\.scope\)/, 'nur engere Bereiche unterhalb des Root-Workers abmelden');
  assert.match(appSrc, /postMessage\('precache'\)/);
  assert.match(appSrc, /seq !== routeSeq/, 'schneller Wechsel: veraltete Ansicht nicht mehr anzeigen');
  for (const v of ['editor', 'play', 'setup', 'beamer']) {
    assert.ok(!new RegExp(`^import .*views/${v}\\.js`, 'm').test(appSrc), `${v}.js soll erst bei Bedarf geladen werden`);
  }
});

await test('Optimierung 4 – Gespielte Felder lassen sich in der Moderation bewusst wieder freigeben', async () => {
  const { renderStage } = await import('../src/renderer/game/stage.js');
  const { createGame, GameEngine, REMOTE_ACTIONS } = await import('../src/renderer/game/engine.js');
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    categories: [{ name: 'Kat A', questions: [{ id: 'a1', points: 100, answer: '1' }, { id: 'a2', points: 200, answer: '2' }] }],
  });
  const game = createGame(quiz, { teams: [{ name: 'Rot' }, { name: 'Blau' }], jokers: false });
  const engine = new GameEngine(quiz, game, {});
  engine.sound.playJingle = () => {};
  engine.flushSave = () => {};
  engine.openQuestion('a1'); engine.next(); engine.judge(true); engine.closeQuestion();
  assert.equal(game.played.a1, true);

  await withFakeDom(() => {
    const opened = [];
    const reopened = [];
    const stage = renderStage({ quiz, game, mediaUrl: (p) => p, onCellClick: (id) => opened.push(id), onPlayedClick: (id) => reopened.push(id) });
    const played = stage.querySelectorAll('button').find((b) => b.classList.contains('played'));
    assert.ok(played.classList.contains('reopenable'));
    assert.ok(!played.disabled, 'mit onPlayedClick ist das gespielte Feld anklickbar');
    played._listeners.click[0]();
    assert.deepEqual(reopened, ['a1']);
    assert.deepEqual(opened, [], 'gespieltes Feld öffnet die Frage nicht direkt');
    // Beamer (ohne Klick-Handler) bleibt unverändert
    const beamer = renderStage({ quiz, game, mediaUrl: (p) => p });
    assert.equal(beamer.querySelectorAll('button').length, 0);
  });

  const scoreBefore = JSON.stringify(game.log);
  engine.setPlayed('a1', false);
  assert.ok(!game.played.a1);
  assert.equal(JSON.stringify(game.log), scoreBefore, 'Punkte bleiben beim Freigeben erhalten');
  engine.openQuestion('a1');
  assert.equal(game.current?.qid, 'a1');
  assert.ok(REMOTE_ACTIONS.has('setPlayed'), 'Tablet darf Felder freigeben');
  const css = fs.readFileSync(path.join(root, 'src', 'renderer', 'stage.css'), 'utf8');
  assert.match(css, /\.cell\.played\.reopenable\s*\{[^}]*pointer-events:\s*auto/);
  engine.dispose();
});

await test('Optimierung 5 – Beispiel-Melodie als MP3 (kleinere Vorlage)', () => {
  const quizJson = JSON.parse(fs.readFileSync(path.join(root, 'templates', 'beispielquiz', 'quiz.json'), 'utf8'));
  const media = collectMedia(normalizeQuiz(quizJson));
  assert.ok(media.includes('media/beispiel-melodie.mp3'));
  for (const rel of media) assert.ok(fs.existsSync(path.join(root, 'templates', 'beispielquiz', rel)), `fehlt: ${rel}`);
  const size = fs.statSync(path.join(root, 'templates', 'beispielquiz', 'media', 'beispiel-melodie.mp3')).size;
  assert.ok(size < 150_000, `MP3 zu groß: ${size}`);
  assert.ok(!fs.existsSync(path.join(root, 'templates', 'beispielquiz', 'media', 'beispiel-melodie.wav')));
});

// ---------------------------------------------------------------- Fragenpool & Quiz nach Thema

await test('Fragenpool: seed.js ist aktuell (sonst node scripts/make-pool.mjs)', async () => {
  const { seedSource, SEED_FILE } = await import('./make-pool.mjs');
  assert.equal(fs.readFileSync(SEED_FILE, 'utf8'), seedSource(), 'seed.js passt nicht mehr zu den Vorlagen – node scripts/make-pool.mjs laufen lassen');
});

await test('Fragenpool: gültige Einträge, keine doppelte Frage oder Antwort innerhalb einer Kategorie', async () => {
  const { POOL, TOPICS, KINDS } = await import('../src/shared/pool/index.js');
  const topicIds = new Set(TOPICS.map((t) => t.id));
  const ids = new Set();
  for (const e of POOL) {
    assert.ok(!ids.has(e.id), `doppelte ID ${e.id}`);
    ids.add(e.id);
    assert.ok(KINDS[e.kind], `${e.id}: unbekannte Art ${e.kind}`);
    assert.ok(e.level >= 1 && e.level <= 5, `${e.id}: Schwierigkeit ${e.level}`);
    assert.ok(e.tags.length && e.tags.every((t) => topicIds.has(t) && t !== 'alle'), `${e.id}: Themen ${e.tags}`);
    assert.ok(!e.q.id && !e.q.points, `${e.id}: id/points gehören nicht in den Pool`);
    assert.equal(collectMedia({ settings: {}, categories: [{ questions: [e.q], kidsQuestions: [] }] }).length, 0, `${e.id}: Medien im Pool`);
  }
  // jede Kategorie-Art für sich muss ein gültiges Quiz ergeben (Ohrwurm: nur die fehlenden Tondateien)
  for (const kind of Object.keys(KINDS)) {
    const quiz = createQuiz('Pool');
    quiz.categories = [{ name: kind, answerMode: 'all',
      questions: POOL.filter((e) => e.kind === kind).map((e, i) => ({ ...e.q, id: `p${i}`, points: 100 })) }];
    const problems = validateQuiz(normalizeQuiz(quiz)).filter((p) => !p.endsWith('Audiodatei fehlt.'));
    assert.deepEqual(problems, [], kind);
    assert.ok(quiz.categories[0].questions.length >= 5, `${kind}: weniger als 5 Fragen`);
  }
});

await test('Quiz nach Thema: Thema frei eingeben, Themen- und Querbeet-Kategorien', async () => {
  const { generateQuiz, parseTheme, themeCount, TOPICS } = await import('../src/shared/pool/index.js');
  for (const t of TOPICS) assert.ok(themeCount(t.label) >= 10, `Thema ${t.label} hat nur ${themeCount(t.label)} Fragen`);
  assert.equal(parseTheme('weihnacht').label, 'Weihnachten');
  assert.equal(parseTheme('Passion & Ostern').label, 'Passion & Ostern', 'kein doppelter Titel „Passion & Ostern · Passion & Ostern“');
  assert.equal(parseTheme('Passion und Ostern').label, 'Passion & Ostern');
  assert.ok(themeCount('David') >= 10, 'Freitext sucht im Fragentext');
  assert.equal(themeCount('Hirte') > 0, true, 'Wortanfang: Hirte findet Hirten');
  assert.equal(themeCount('   '), 0);

  const themes = [...TOPICS.map((t) => t.label), 'David', 'Elia', 'Petrus', 'Mose, Wunder', 'Hirten', 'gibtsnicht'];
  for (const theme of themes) {
    for (const seed of [1, 2, 3, 42]) {
      const { quiz, stats } = generateQuiz({ theme, themed: 2, total: 8, seed });
      assert.deepEqual(validateQuiz(quiz), [], `${theme}/${seed}`);
      assert.equal(stats.categories, 8, `${theme}: ${stats.categories} Kategorien`);
      assert.ok(stats.themed <= 2);
      assert.equal(new Set(quiz.categories.map((c) => c.name)).size, 8, `${theme}: doppelte Kategorienamen`);
      for (const cat of quiz.categories) {
        const pts = cat.questions.map((q) => q.points);
        const blitz = cat.questions.every((q) => q.type === 'blitz');
        if (blitz) assert.ok(pts.every((p) => p === 0));
        else assert.deepEqual(pts, [100, 200, 300, 400, 500], `${theme}: ${cat.name} ${pts}`); // auch Entweder-Oder gestaffelt
        assert.equal(cat.questions.length, 5, `${theme}/${seed}: ${cat.name} hat nur ${cat.questions.length} Fragen`);
        assert.equal(cat.kidsQuestions.length, blitz ? 0 : 2, `${theme}/${seed}: ${cat.name} hat ${cat.kidsQuestions.length} Kinderfragen`);
        assert.deepEqual(cat.kidsQuestions.map((q) => q.points), blitz ? [] : [100, 200]);
        assert.ok(cat.questions.every((q) => q.type !== 'audio'), 'Ohrwurm nie automatisch');
      }
    }
  }
});

await test('Quiz nach Thema: ein Blitz-Stapel mit 120 Fragen für alle Blitzfelder, Kategorie-Farben deutlich verschieden', async () => {
  const { generateQuiz, colorDistance, POOL } = await import('../src/shared/pool/index.js');
  const { validateQuiz, usesBlitzStack } = await import('../src/shared/model.js');
  const levelOf = new Map(POOL.filter((e) => e.q.type === 'blitz').flatMap((e) => e.q.blitz.items.map((it) => [it.q, e.level])));
  let blitzCount = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { quiz } = generateQuiz({ theme: seed % 2 ? 'Weihnachten' : '', themed: seed % 2 ? 2 : 0, total: 8, seed });
    const fields = quiz.categories.flatMap((c) => c.questions).filter((x) => x.type === 'blitz');
    if (fields.length) {
      blitzCount += fields.length;
      for (const q of fields) {
        assert.equal(q.blitz.items.length, 0, `Blitzfeld ${q.label} hat keine eigenen Fragen (Startwert ${seed})`);
        assert.ok(usesBlitzStack(quiz, q));
      }
      assert.equal(quiz.blitzStack.items.length, 120, `Stapel mit 120 Fragen (Startwert ${seed})`);
      assert.equal(quiz.blitzStack.next, 0);
      assert.equal(new Set(quiz.blitzStack.items.map((it) => it.q)).size, 120, 'keine Blitzfrage doppelt');
      assert.deepEqual(validateQuiz(quiz).filter((p) => /Blitz/.test(p)), [], `Prüfung ohne Blitz-Hinweise (Startwert ${seed})`);
      // kreuz und quer: im ersten Viertel stehen schon Fragen verschiedener Stufen
      const levels = new Set(quiz.blitzStack.items.slice(0, 30).map((it) => levelOf.get(it.q)));
      assert.ok(levels.size >= 2, `gemischte Stufen am Anfang (Startwert ${seed})`);
    } else {
      assert.equal(quiz.blitzStack.items.length, 0);
    }
    const colors = quiz.categories.map((c) => c.color);
    for (let i = 0; i < colors.length; i++) {
      for (let j = i + 1; j < colors.length; j++) {
        assert.ok(colorDistance(colors[i], colors[j]) >= 100, `zu ähnliche Farben ${colors[i]} / ${colors[j]} (Startwert ${seed})`);
      }
    }
  }
  assert.ok(blitzCount > 0, 'mindestens eine Blitzrunde erzeugt');
  assert.ok(colorDistance('#E8731A', '#EF6C00') < 100, 'zwei Orangetöne gelten als ähnlich');
});

await test('Blitz-Stapel: Runden machen fortlaufend weiter, angefangene Frage wird übersprungen, Stand bleibt im Quiz', async () => {
  const { blitzStackStart, blitzRoundItems, validateQuiz } = await import('../src/shared/model.js');
  const items = Array.from({ length: 20 }, (_, i) => ({ q: `Frage ${i + 1}`, a: `Antwort ${i + 1}` }));
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    blitzStack: { items },
    categories: [{
      name: 'Blitzrunde',
      questions: [1, 2, 3].map((n) => ({ id: `bl${n}`, type: 'blitz', points: 0, blitz: { seconds: 30, pointsPerCorrect: 50, items: [] } }))
        .concat([{ id: 'eigen', type: 'blitz', points: 0, blitz: { seconds: 30, pointsPerCorrect: 50, items: [{ q: 'Eigene', a: 'Ja' }] } }]),
    }],
  });
  assert.deepEqual(validateQuiz(quiz).filter((p) => /Blitz/.test(p)), [], 'leere Blitzfelder sind mit Stapel in Ordnung');
  const saved = [];
  const before = globalThis.window;
  globalThis.window = { ...(before || {}), studio: { ...(before?.studio || {}), saveQuiz: async (qz) => { saved.push(qz.blitzStack.next); return {}; } } };
  try {
    const game = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false });
    assert.equal(game.blitzPos, 0);
    const engine = new GameEngine(quiz, game, {});
    engine.sound.playJingle = () => {};
    engine.sound.playEffect = () => {};
    engine.flushSave = () => {};

    // Runde 1: drei Fragen bewertet, bei der vierten läuft die Zeit ab → sie wird übersprungen
    engine.openQuestion('bl1');
    engine.next(); engine.next(); // Bereit? → Countdown
    engine.blitzCorrect(); engine.blitzSkip(); engine.blitzCorrect();
    game.current.blitz.endsAt = Date.now() - 1;
    engine.checkTimers();
    assert.equal(game.current.phase, 'result');
    assert.equal(game.blitzPos, 4, 'Frage 4 (angefangen) ist verbraucht');
    assert.equal(quiz.blitzStack.next, 4);
    assert.deepEqual(saved, [4], 'Stand ins Quiz gespeichert');
    engine.next(); engine.next(); // Punkte buchen, zurück zum Brett

    // Runde 2 beginnt bei Frage 5
    engine.openQuestion('bl2');
    assert.equal(blitzRoundItems(quiz, quiz.categories[0].questions[1], game.current.blitz.start)[0].q, 'Frage 5');
    engine.next(); engine.next();
    engine.blitzCorrect();
    engine.blitzStop(); // Stopp mitten in Frage 6
    assert.equal(game.blitzPos, 6);
    engine.next(); engine.next();

    // Mitten im Countdown zurück zum Brett: gelesene Fragen sind trotzdem verbraucht
    engine.openQuestion('bl3');
    engine.next(); engine.next();
    engine.blitzCorrect(); engine.blitzSkip();
    engine.closeQuestion();
    assert.equal(game.blitzPos, 9);

    // Felder mit eigenen Fragen bleiben wie bisher und verbrauchen nichts vom Stapel
    engine.openQuestion('eigen');
    engine.next(); engine.next();
    engine.blitzCorrect();
    assert.equal(game.current.phase, 'result', 'alle eigenen Fragen gespielt');
    assert.equal(game.blitzPos, 9);
    engine.dispose();

    // Am Ende des Stapels geht es vorne weiter
    assert.deepEqual(blitzRoundItems(quiz, quiz.categories[0].questions[0], 18).slice(0, 3).map((it) => it.q), ['Frage 19', 'Frage 20', 'Frage 1']);

    // Neues Spiel: weiter bei Frage 10 – außer mehr als die Hälfte ist verbraucht
    assert.equal(createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false }).blitzPos, 9);
    quiz.blitzStack.next = 10;
    assert.equal(blitzStackStart(quiz), 10, 'genau die Hälfte: weiter');
    quiz.blitzStack.next = 11;
    assert.equal(blitzStackStart(quiz), 0, 'mehr als die Hälfte: wieder ab Frage 1');
    // Stand übersteht Speichern und Laden
    assert.equal(normalizeQuiz(JSON.parse(JSON.stringify(quiz))).blitzStack.next, 11);
    // ältere Spielstände ohne blitzPos bekommen den Startpunkt
    quiz.blitzStack.next = 3;
    const old = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false });
    delete old.blitzPos;
    const e2 = new GameEngine(quiz, old, {});
    assert.equal(old.blitzPos, 3);
    e2.dispose();
  } finally {
    globalThis.window = before;
  }
});

await test('Blitzrunde: nach Ablauf der Zeit zeigt der Beamer die gelesenen Fragen mit Lösung (grün/rot)', async () => {
  const { renderStage } = await import('../src/renderer/game/stage.js');
  const { renderCheatSheetHtml } = await import('../src/shared/cheatsheet.js');
  await withFakeDom(() => {
    const items = Array.from({ length: 10 }, (_, i) => ({ q: `Frage ${i + 1}`, a: `Antwort ${i + 1}` }));
    const quiz = normalizeQuiz({
      format: 'bibelquiz',
      blitzStack: { items },
      categories: [{ name: 'Blitz', questions: [{ id: 'bl1', type: 'blitz', points: 0, blitz: { seconds: 30, pointsPerCorrect: 50, items: [] } }] }],
    });
    const game = createGame(quiz, { teams: [{ name: 'Rot' }], jokers: false });
    const blitz = { teamId: game.teams[0].id, correct: 2, index: 3, results: [true, false, true], seconds: 30, endsAt: Date.now() + 9000, start: 4 };
    game.current = { qid: 'bl1', phase: 'running', blitz };
    assert.equal(renderStage({ quiz, game, mediaUrl: (p) => p }).querySelector('.blitz-recap'), null, 'während der Runde keine Übersicht');
    game.current.phase = 'result';
    const stage = renderStage({ quiz, game, mediaUrl: (p) => p });
    const lis = [...stage.querySelector('.blitz-recap').querySelectorAll('li')];
    assert.equal(lis.length, 3, 'nur bewertete Fragen');
    assert.match(lis[0].textContent, /Frage 5.*Antwort 5/);
    assert.deepEqual(lis.map((li) => li.classList.contains('ok') ? 'ok' : li.classList.contains('wrong') ? 'wrong' : '?'), ['ok', 'wrong', 'ok']);
    game.current.phase = 'answer';
    assert.equal(renderStage({ quiz, game, mediaUrl: (p) => p }).querySelector('.blitz-recap').querySelectorAll('li').length, 3, 'bleibt nach dem Buchen stehen');
  });
  // Spickzettel: Stapel einmal am Ende statt pro Feld
  const quiz = normalizeQuiz({
    format: 'bibelquiz',
    blitzStack: { items: [{ q: 'Wer baute die Arche?', a: 'Noah' }], next: 0 },
    categories: [{ name: 'Blitz', questions: [{ id: 'bl1', type: 'blitz', points: 0, blitz: { items: [] } }, { id: 'bl2', type: 'blitz', points: 0, blitz: { items: [] } }] }],
  });
  const html = renderCheatSheetHtml(quiz);
  assert.equal(html.split('Wer baute die Arche?').length - 1, 1);
  assert.match(html, /Blitz-Stapel/);
});

await test('Quiz nach Thema: wie Weihnachtsfeier 2026 – 2 Kategorien Weihnachten, Rest Querbeet', async () => {
  const { generateQuiz, POOL } = await import('../src/shared/pool/index.js');
  const { quiz, stats } = generateQuiz({ theme: 'Weihnachten', themed: 2, total: 8, seed: 7 });
  assert.equal(quiz.title, 'Bibelquiz: Weihnachten');
  assert.equal(stats.themed, 2);
  const byId = new Map(POOL.map((e) => [e.id, e]));
  const themeShare = (cat) => cat.questions.filter((q) => byId.get(q.poolId).tags.includes('weihnachten')).length;
  assert.ok(themeShare(quiz.categories[0]) >= 3 && themeShare(quiz.categories[1]) >= 3, 'die ersten zwei Kategorien sind zum Thema');
  assert.equal(quiz.categories.slice(2).some((c) => themeShare(c) === 5), false, 'der Rest ist Querbeet');

  // Kategorien zufällig: verschiedene Startwerte ergeben verschiedene Kategorien
  const names = new Set([1, 2, 3, 4, 5, 6].map((sd) => generateQuiz({ theme: 'Weihnachten', themed: 2, total: 8, seed: sd })
    .quiz.categories.map((c) => c.name).sort().join('|')));
  assert.ok(names.size >= 4, `nur ${names.size} verschiedene Kategorie-Zusammenstellungen`);
  const est = quiz.categories.find((c) => c.questions.every((q) => q.type === 'estimate'));
  if (est) assert.equal(est.answerMode, 'all');
  for (const cat of quiz.categories) {
    for (const q of cat.questions.filter((x) => x.type === 'choice')) {
      const e = byId.get(q.poolId);
      assert.equal(q.choice.options[q.choice.correct], e.q.choice.options[e.q.choice.correct], 'richtige Möglichkeit nach dem Mischen');
    }
  }

  const strip = (qz) => qz.categories.map((c) => [c.name, c.questions.map((q) => q.poolId)]);
  assert.deepEqual(strip(generateQuiz({ theme: 'Mose', seed: 5 }).quiz), strip(generateQuiz({ theme: 'Mose', seed: 5 }).quiz), 'gleicher Startwert → gleiches Quiz');

  const many = generateQuiz({ theme: 'Paulus', themed: 4, total: 6, seed: 3, kids: false, title: 'Gemeindeabend' });
  assert.equal(many.quiz.title, 'Gemeindeabend');
  assert.equal(many.stats.categories, 6);
  assert.equal(many.stats.themed, 4);
  assert.equal(many.stats.kids, 0);

  const none = generateQuiz({ theme: 'gibtsnicht', themed: 2, total: 5, seed: 1 });
  assert.equal(none.stats.themed, 0, 'unbekanntes Thema → alles Querbeet');
  assert.equal(none.stats.categories, 5);
  assert.equal(generateQuiz({ themed: 0, total: 4, seed: 1 }).stats.categories, 4, 'ganz ohne Thema');

  assert.throws(() => generateQuiz({ theme: '', themed: 2 }), /Thema eingeben/);
  assert.throws(() => generateQuiz({ theme: 'Mose', pool: [] }), /zu wenige Fragen/);
});

await test('Quiz nach Thema: jede Kategorie immer voll, auch bei 12 Kategorien und vielen Themen-Kategorien', async () => {
  const { generateQuiz, TOPICS } = await import('../src/shared/pool/index.js');
  for (const theme of [...TOPICS.map((t) => t.label), 'Hirten', 'Elia']) {
    for (const [themed, total] of [[4, 12], [8, 8], [6, 12]]) {
      for (const seed of [1, 2, 3]) {
        const { quiz } = generateQuiz({ theme, themed, total, seed });
        assert.deepEqual(validateQuiz(quiz), [], `${theme}/${themed}/${total}/${seed}`);
        assert.equal(quiz.categories.length, total);
        for (const cat of quiz.categories) {
          const blitz = cat.questions[0].type === 'blitz';
          assert.equal(cat.questions.length, 5, `${theme}: ${cat.name}`);
          assert.equal(cat.kidsQuestions.length, blitz ? 0 : 2, `${theme}: ${cat.name} Kinderfragen`);
        }
      }
    }
  }
});

await test('Quiz nach Thema: Kinderfragen passen zum Typ der Kategorie (kein „Wer bin ich?“ unter Entweder-Oder)', async () => {
  const { generateQuiz, KINDS, kindTypes } = await import('../src/shared/pool/index.js');
  const kindOf = new Map(Object.entries(KINDS).flatMap(([k, d]) => d.names.map((n) => [n, k])));
  for (let seed = 1; seed <= 60; seed++) {
    const { quiz } = generateQuiz({ theme: seed % 2 ? '' : 'Weihnachten', themed: seed % 2 ? 0 : 3, total: 12, seed });
    for (const cat of quiz.categories) {
      const kind = kindOf.get(cat.name.replace(/ \d+$/, ''));
      if (!kind || kind === 'wissen') continue; // Themen- und Wissenskategorien nehmen jede normale Kinderfrage
      for (const q of cat.kidsQuestions) assert.ok(kindTypes(kind).includes(q.type), `${seed}: ${cat.name} hat Kinderfrage vom Typ ${q.type}`);
    }
  }
});

await test('Fragenpool: Sigis Regeln – Entweder-Oder verrät sich nicht, Schätzen ohne Wissensfragen, Essen gemischt', async () => {
  const { POOL } = await import('../src/shared/pool/index.js');
  const { choiceTells, optionNumber } = await import('../src/shared/pool/pruefen.js');
  assert.equal(optionNumber('Vierundachtzig Jahre'), 84);
  assert.equal(optionNumber('Hundertsiebenundachtzig Jahre'), 187);
  assert.deepEqual(choiceTells({ choice: { options: ['Vierundachtzig Jahre', 'Vierzig Jahre', 'Sechzig Jahre', 'Siebzig Jahre'], correct: 0 } }).length, 1);
  assert.deepEqual(choiceTells({ choice: { options: ['Zwölf (einen aus jedem Stamm)', 'Zwei', 'Sieben', 'Vierundzwanzig'], correct: 0 } }).length, 1);
  for (const e of POOL.filter((x) => x.q.type === 'choice')) assert.deepEqual(choiceTells(e.q), [], e.id);
  const byId = new Map(POOL.map((e) => [e.id, e]));
  // bekannte Zahlen sind nur noch Kinderfragen
  for (const id of ['beispielquiz/q_sc2', 'kat/zahlen/562', 'extra/41', 'kat/zahlen/570']) assert.ok(byId.get(id).kids, id);
  assert.equal(byId.get('beispielquiz/q_sc2').q.type, 'choice');
  assert.equal(byId.get('weihnachtsquiz/q_043').kind, 'zahlen');
  assert.equal(byId.get('claude/14').q.estimate.value, 2.3);
  const essen = POOL.filter((e) => e.kind === 'essen' && !e.kids);
  assert.ok(essen.some((e) => e.q.type === 'standard') && essen.some((e) => e.q.type === 'choice'));
  const zahlen = POOL.filter((e) => e.kind === 'zahlen' && !e.kids);
  assert.ok(zahlen.some((e) => e.q.type === 'choice') && zahlen.some((e) => e.q.type === 'estimate'));
  // Emoji-Erklärungen: eine je Emoji-Zeile
  const explained = POOL.filter((e) => e.q.hintNotes?.length);
  assert.ok(explained.length >= 60);
  for (const e of explained) assert.equal(e.q.hintNotes.length, e.q.hints.length, e.id);
  // Kinder-„Wer bin ich?“: der erste Tipp verrät es nicht mehr
  assert.equal(byId.get('extra/460').q.hints[0], 'Gott hat mich gemacht.');
});

await test('Emoji-Erklärungen (hintNotes) bleiben beim Laden erhalten', () => {
  const quiz = createQuiz('T');
  const cat = createCategory('Emojis', '#000');
  const q = createQuestion('emoji', 100);
  q.hints = ['🐑', '🪨'];
  q.hintNotes = ['der Hirtenjunge', ' ein Stein '];
  cat.questions.push(q);
  quiz.categories.push(cat);
  const back = normalizeQuiz(JSON.parse(JSON.stringify(quiz)));
  assert.deepEqual(back.categories[0].questions[0].hintNotes, ['der Hirtenjunge', 'ein Stein']);
  assert.deepEqual(normalizeQuiz({ ...JSON.parse(JSON.stringify(quiz)), categories: [{ name: 'X', questions: [{ type: 'emoji', hints: ['🐑'] }] }] })
    .categories[0].questions[0].hintNotes, []);
});

await test('Quiz nach Thema mit KI: Lücken füllt die KI, sonst der Pool – das Quiz ist immer voll', async () => {
  const { generateQuizAi, toPoolEntry, POOL } = await import('../src/shared/pool/index.js');
  const byId = new Map(POOL.map((e) => [e.id, e]));
  let asked = null;
  let n = 0;
  const ask = async (gaps, context) => {
    asked = { gaps, context };
    const out = {};
    for (const g of gaps) {
      n++;
      const q = { id: g.id, prompt: `Frage ${n} zum Thema?`, answer: `Antwort ${n}`, reference: 'Lukas 2,8', hints: [], options: [], value: '' };
      if (g.type === 'reveal' || g.type === 'emoji') q.hints = [`a${n}`, `b${n}`, `c${n}`, `d${n}`];
      if (g.type === 'choice') q.options = [`Antwort ${n}`, `B${n}`, `C${n}`, `D${n}`];
      if (g.type === 'estimate') q.value = String(n * 10);
      out[g.id] = q;
    }
    return out;
  };
  const { quiz, stats } = await generateQuizAi({ theme: 'Hirten', themed: 4, total: 8, seed: 3 }, ask);
  assert.deepEqual(validateQuiz(quiz), []);
  assert.equal(stats.themed, 4, 'mit KI gibt es so viele Themen-Kategorien wie gewünscht');
  assert.ok(stats.ai > 0 && stats.ai === stats.gaps, `${stats.ai} von ${stats.gaps} Lücken von der KI`);
  assert.equal(asked.context.theme, 'Hirten');
  assert.ok(asked.gaps.every((g) => g.id && g.type && g.level >= 1 && g.level <= 5 && g.category));
  assert.ok(asked.context.avoid.length > 0, 'die KI erfährt, welche Antworten es schon gibt');
  for (const cat of quiz.categories) {
    assert.equal(cat.questions.length, 5);
    assert.equal(cat.kidsQuestions.length, cat.questions[0].type === 'blitz' ? 0 : 2);
  }
  const fromAi = quiz.categories.flatMap((c) => [...c.questions, ...c.kidsQuestions]).filter((q) => q.poolId.startsWith('ki/'));
  assert.equal(fromAi.length, stats.ai);
  assert.ok(fromAi.every((q) => /KI/.test(q.notes)), 'KI-Fragen sind in den Notizen markiert');

  // KI nicht erreichbar → trotzdem volles Quiz aus dem Pool
  const off = await generateQuizAi({ theme: 'Hirten', themed: 4, total: 8, seed: 3 }, async () => { throw new Error('Keine Verbindung'); });
  assert.equal(off.stats.aiError, 'Keine Verbindung');
  assert.equal(off.stats.ai, 0);
  assert.deepEqual(validateQuiz(off.quiz), []);
  for (const cat of off.quiz.categories) assert.equal(cat.questions.length, 5);
  assert.ok(off.quiz.categories.flatMap((c) => c.questions).every((q) => byId.has(q.poolId)));

  // unbrauchbare KI-Antworten werden verworfen (und aus dem Pool ersetzt)
  const gap = (type) => ({ id: 'l1', kind: 'wissen', type, level: 2 });
  assert.equal(toPoolEntry({ prompt: 'Frage?', answer: '', reference: 'Joh 1,1' }, gap('standard')), null, 'ohne Antwort');
  assert.equal(toPoolEntry({ prompt: 'Frage?', answer: 'A', reference: '' }, gap('standard')), null, 'ohne Bibelstelle');
  assert.equal(toPoolEntry({ prompt: 'Frage?', answer: 'A', reference: 'x', options: ['B', 'A', 'C', 'D'] }, gap('choice')), null, 'richtige Möglichkeit nicht vorn');
  assert.equal(toPoolEntry({ prompt: 'Frage?', answer: 'A', reference: 'x', options: ['A', 'A', 'C', 'D'] }, gap('choice')), null, 'doppelte Möglichkeit');
  assert.equal(toPoolEntry({ prompt: 'Wie viele?', answer: 'viele', reference: 'x', value: 'viele' }, gap('estimate')), null, 'Schätzfrage ohne Zahl');
  assert.equal(toPoolEntry({ prompt: 'Wer bin ich?', answer: 'A', reference: 'x', hints: ['a'] }, gap('reveal')), null, 'zu wenige Hinweise');
  assert.equal(toPoolEntry({ prompt: 'Wie viele?', answer: '1.000 Mann', reference: 'x', value: '1.000' }, gap('estimate')).q.estimate.value, 1000);
  assert.equal(toPoolEntry({ prompt: 'Wie viele?', answer: '2,5 Ellen', reference: 'x', value: '2.5' }, gap('estimate')).q.estimate.value, 2.5);
  assert.equal(toPoolEntry({ prompt: 'Wie viele?', answer: '2,5 Ellen', reference: 'x', value: '2,5' }, gap('estimate')).q.estimate.value, 2.5);
  assert.equal(toPoolEntry({ prompt: 'Wie viele?', answer: '31.100', reference: 'x', value: '31.100' }, gap('estimate')).q.estimate.value, 31100);
  assert.equal(toPoolEntry({ prompt: 'Wie viele?', answer: '5', reference: 'x', value: ' ' }, gap('estimate')), null, 'leerer Schätzwert ist nicht 0');

  // reines Querbeet mit KI: die KI wird gar nicht gefragt
  let called = false;
  const plain = await generateQuizAi({ themed: 0, total: 8, seed: 2 }, async () => { called = true; return {}; });
  assert.equal(called, false, 'Querbeet-Kategorien und ihre Kinderfragen kommen nur aus dem Pool');
  assert.equal(plain.stats.gaps, 0);

  // von leicht nach schwer, auch mit KI-Fragen dazwischen
  const { quiz: ordered } = await generateQuizAi({ theme: 'Hirten', themed: 4, total: 8, seed: 5 }, ask);
  const levelOf = (q) => (q.poolId.startsWith('ki/') ? null : byId.get(q.poolId).level);
  for (const cat of ordered.categories) {
    const lv = cat.questions.map(levelOf).filter((l) => l != null);
    assert.deepEqual(lv, [...lv].sort((a, b) => a - b), `${cat.name}: Schwierigkeit ${lv}`);
  }

  // KI aus, viele Themen-Kategorien, 12 Kategorien: trotzdem alles voll
  for (const theme of ['Träume', 'Hirten', 'gibtsnicht', 'Weihnachten']) {
    for (const [themed, total] of [[8, 8], [6, 12], [12, 12]]) {
      const r = await generateQuizAi({ theme, themed, total, seed: 4 }, async () => { throw new Error('offline'); });
      assert.deepEqual(validateQuiz(r.quiz), [], `${theme}/${themed}/${total}`);
      assert.equal(r.quiz.categories.length, total, `${theme}/${themed}/${total}: ${r.quiz.categories.length} Kategorien`);
      for (const cat of r.quiz.categories) {
        assert.equal(cat.questions.length, 5, `${theme}: ${cat.name}`);
        assert.equal(cat.kidsQuestions.length, cat.questions[0].type === 'blitz' ? 0 : 2, `${theme}: ${cat.name} Kinder`);
      }
    }
  }
  const big = await generateQuizAi({ theme: 'Hirten', themed: 4, total: 8, seed: 3 },
    async (gaps) => Object.fromEntries(gaps.map((g) => [g.id, { id: g.id, prompt: 'Kaputt', answer: '', reference: '' }])));
  assert.equal(big.stats.ai, 0);
  assert.deepEqual(validateQuiz(big.quiz), []);
});

await test('KI-Anbindung: Anfrage an Claude und verständliche Fehlermeldungen', async () => {
  const { askClaude, buildRequest, loadKey, saveKey, KI_MODEL } = await import('../src/shared/pool/ki.js');
  const gaps = [{ id: 'l1', kind: 'wissen', type: 'standard', level: 2, kids: false, category: 'Hirten', description: '' },
    { id: 'l2', kind: 'zahlen', type: 'estimate', level: 1, kids: true, category: 'Zahlen der Bibel', description: '' }];
  const text = buildRequest(gaps, { theme: 'Hirten', avoid: ['Bethlehem'] });
  assert.match(text, /Thema des Quiz: Hirten/);
  assert.match(text, /id "l2".*\n.*KINDERFRAGE/);
  assert.match(text, /Bethlehem/);

  let sent = null;
  const ok = (body) => async (url, init) => {
    sent = { url, init, body: JSON.parse(init.body) };
    return { ok: true, status: 200, json: async () => body };
  };
  const answer = { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ questions: [{ id: 'l1', prompt: 'P', answer: 'A', reference: 'R', hints: [], options: [], value: '' }] }) }] };
  const out = await askClaude(gaps, { theme: 'Hirten' }, { apiKey: 'sk-test', fetchImpl: ok(answer) });
  assert.equal(out.l1.answer, 'A');
  assert.equal(sent.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(sent.init.headers['x-api-key'], 'sk-test');
  assert.equal(sent.init.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(sent.body.model, KI_MODEL);
  assert.equal(sent.body.output_config.format.type, 'json_schema');

  const fail = (status, message = '') => async () => ({ ok: false, status, json: async () => ({ error: { message } }) });
  await assert.rejects(askClaude(gaps, {}, { apiKey: '' }), /Kein KI-Schlüssel/);
  await assert.rejects(askClaude(gaps, {}, { apiKey: 'x', fetchImpl: fail(401) }), /Schlüssel stimmt nicht/);
  await assert.rejects(askClaude(gaps, {}, { apiKey: 'x', fetchImpl: fail(429) }), /ausgelastet/);
  await assert.rejects(askClaude(gaps, {}, { apiKey: 'x', fetchImpl: fail(400, 'Your credit balance is too low') }), /Guthaben/);
  await assert.rejects(askClaude(gaps, {}, { apiKey: 'x', fetchImpl: async () => { throw new TypeError('Failed to fetch'); } }), /Internet/);
  await assert.rejects(askClaude(gaps, {}, { apiKey: 'x', fetchImpl: ok({ stop_reason: 'refusal', content: [] }) }), /nicht schreiben/);
  await assert.rejects(askClaude(gaps, {}, { apiKey: 'x', fetchImpl: ok({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'kein json' }] }) }), /nicht lesbar/);
  await assert.rejects(askClaude(gaps, {}, { apiKey: 'x', fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('<html>'); } }) }), /nicht lesbar/);
  const hang = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
  await assert.rejects(askClaude(gaps, {}, { apiKey: 'x', fetchImpl: hang, timeoutMs: 20 }), /zu lange/);

  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  assert.equal(loadKey(storage), '');
  saveKey('sk-abc', storage);
  assert.equal(loadKey(storage), 'sk-abc');
  saveKey('', storage);
  assert.equal(loadKey(storage), '');
});

// ---------------------------------------------------------------- Vorschläge beim Eintippen

await test('Vorschläge: unscharfe Suche über alle Kategorien (Tippfehler, Wortanfang, keine Doppelten)', async () => {
  const { suggestQuestions } = await import('../src/shared/pool/suggest.js');
  const { POOL } = await import('../src/shared/pool/index.js');
  assert.deepEqual(suggestQuestions('Wer'), [], 'unter 4 Zeichen keine Vorschläge');
  const first = (text, opts) => suggestQuestions(text, opts)[0]?.entry;
  assert.equal(first('Wer war der erste König Isr')?.q.answer, 'Saul');
  assert.match(first('Wie viele Psalmen gibt es', { kids: true })?.q.answer || first('Wie viele Psalmen gibt es')?.q.answer, /^150/);
  // Tippfehler und andere Wortform
  assert.ok(suggestQuestions('Welches Tier verschluckte Jonas').some((s) => /Fisch/.test(s.entry.q.answer)));
  assert.ok(suggestQuestions('Womit besiegte David den Riesen Goliat').some((s) => /Schleuder/.test(s.entry.q.answer)));
  // kategorieübergreifend: Treffer aus mehreren Arten
  const kinds = new Set(suggestQuestions('Was sah Jakob im Traum').map((s) => s.entry.kind));
  assert.ok(kinds.size >= 2, `nur ${[...kinds]}`);
  // nichts Unsinniges
  assert.deepEqual(suggestQuestions('Quantenphysik Raumschiff'), []);
  // gleiche Frage in zwei Kategorien → nur einmal
  const list = suggestQuestions('Wer war der erste König Israels');
  assert.equal(list.filter((s) => s.entry.q.prompt === 'Wer war der erste König Israels?').length, 1);
  // ausgeschlossen (die Frage selbst) und keine Blitzrunden; Tonfragen nur für Ohrwurm-Fragen
  const id = first('Wie viele Psalmen gibt es').id;
  assert.ok(!suggestQuestions('Wie viele Psalmen gibt es', { exclude: [id] }).some((s) => s.entry.id === id));
  assert.ok(!suggestQuestions('Was kommt nach Matthäus').some((s) => s.entry.q.type === 'blitz'));
  assert.ok(!suggestQuestions('Vom Aufgang der Sonne').some((s) => s.entry.q.type === 'audio'));
  // schnell genug für jeden Tastendruck
  const t0 = performance.now();
  for (const text of ['Wer baute die Arche', 'Nebukadnezar Traum', 'Wie hieß die Frau von Abraham']) suggestQuestions(text);
  assert.ok(performance.now() - t0 < 300, 'Suche zu langsam');
  assert.ok(POOL.length > 1000);
});

await test('Vorschläge: Pool-Frage in den Typ der aktuellen Frage umwandeln', async () => {
  const { adaptQuestion, distractors } = await import('../src/shared/pool/suggest.js');
  const { POOL } = await import('../src/shared/pool/index.js');
  const { CHOICE_POINTS } = await import('../src/shared/model.js');
  const find = (fn) => POOL.find(fn);
  const saul = find((e) => e.q.type === 'standard' && e.q.answer === 'Saul');
  // gleicher Typ: unverändert, id und Punkte der Editor-Frage bleiben
  const same = adaptQuestion(saul, 'standard', { points: 300, id: 'q_x' });
  assert.equal(same.changed, false);
  assert.equal(same.q.id, 'q_x');
  assert.equal(same.q.points, 300);
  assert.equal(same.q.prompt, saul.q.prompt);
  assert.equal(same.q.poolId, saul.id);
  assert.notEqual(same.q.prompt, undefined);
  // Entweder-Oder → Frage & Antwort: richtige Möglichkeit wird zur Antwort
  const plagen = find((e) => e.q.type === 'choice' && /NICHT dabei/.test(e.q.prompt));
  const std = adaptQuestion(plagen, 'standard', { points: 200 });
  assert.equal(std.changed, true);
  assert.equal(std.q.type, 'standard');
  const right = plagen.q.choice.options[plagen.q.choice.correct];
  assert.match(std.q.prompt, /A\) /, '„… NICHT?“ braucht die Möglichkeiten im Text');
  const letter = std.q.answer.slice(0, 1);
  assert.equal(std.q.answer, `${letter}) ${right}`);
  assert.ok(std.q.prompt.includes(`${letter}) ${right}`), 'Buchstabe in der Antwort passt zur Frage');
  const letters = POOL.filter((e) => e.q.type === 'choice' && /NICHT/.test(e.q.prompt)).map((e) => adaptQuestion(e, 'standard').q.answer.slice(0, 1));
  assert.ok(new Set(letters).size >= 2, 'richtige Möglichkeit nicht immer A)');
  const traum = find((e) => e.q.type === 'choice' && /Jakob im Traum/.test(e.q.prompt));
  assert.equal(adaptQuestion(traum, 'standard').q.prompt, traum.q.prompt);
  // Frage & Antwort → Entweder-Oder: vier Möglichkeiten, die richtige dabei, keine doppelt
  const ch = adaptQuestion(saul, 'choice', { points: 100 });
  assert.equal(ch.q.type, 'choice');
  assert.equal(ch.q.points, CHOICE_POINTS);
  assert.equal(ch.q.choice.options.length, 4);
  assert.equal(ch.q.choice.options[ch.q.choice.correct], 'Saul');
  assert.equal(new Set(ch.q.choice.options).size, 4);
  assert.deepEqual(adaptQuestion(saul, 'choice').q.choice, ch.q.choice, 'gleiche Frage → gleiche Möglichkeiten');
  // Entweder-Oder bleibt Entweder-Oder: richtige Möglichkeit nicht immer vorne
  const choices = POOL.filter((e) => e.q.type === 'choice' && e.q.choice.options.length === 4).slice(0, 40);
  const places = choices.map((e) => {
    const c = adaptQuestion(e, 'choice').q.choice;
    assert.equal(c.options[c.correct], e.q.choice.options[e.q.choice.correct]);
    return c.correct;
  });
  assert.ok(new Set(places).size >= 3, `richtige Möglichkeit immer an Platz ${[...new Set(places)]}`);
  // mehrzeilige Antwort → erste Zeile als Möglichkeit, Rest als Erklärung
  const two = adaptQuestion({ id: 'x/1', kind: 'wissen', tags: [], q: { type: 'standard', prompt: 'Wer?', answer: 'Mose\nweil er es war' } }, 'choice').q;
  assert.ok(two.choice.options.includes('Mose'));
  assert.equal(two.answer, 'weil er es war');
  assert.equal(two.choice.options.length, 4);
  // Sätze nicht an „1.“ oder „z. B.“ zerreißen
  const split = adaptQuestion({ id: 'x/2', kind: 'wissen', tags: [], q: { type: 'standard', prompt: 'Er war z. B. Hirte. Wer war der 1. König Israels?', answer: 'Saul' } }, 'reveal').q;
  assert.deepEqual(split.hints, ['Er war z. B. Hirte.']);
  assert.equal(split.prompt, 'Wer war der 1. König Israels?');
  // Zahlen nur genau, Füllwörter mit Umlaut zählen nicht
  const { searchWords } = await import('../src/shared/pool/suggest.js');
  assert.deepEqual(searchWords('Über Mose für alle'), ['mose', 'alle']);
  const { suggestQuestions } = await import('../src/shared/pool/suggest.js');
  const nums = { id: 'n/1', kind: 'wissen', tags: [], q: { type: 'standard', prompt: '10000 Soldaten', answer: 'x' } };
  assert.deepEqual(suggestQuestions('1000 Kamele', { pool: [nums] }), []);
  // Zahlen: Möglichkeiten drumherum mit derselben Einheit
  const dis = (answer) => distractors({ q: { type: 'standard', answer }, tags: [] });
  assert.deepEqual(dis('40 Tage'), ['20 Tage', '60 Tage', '80 Tage']);
  assert.deepEqual(dis('1. Mose'), ['2. Mose', '3. Mose', '4. Mose']);
  assert.equal(dis('1 Tag').length, 3);
  assert.equal(dis('0').length, 3);
  assert.equal(dis('-3 Grad').length, 3);
  // Hinweise (Wer bin ich?) → eine Frage mit allen Hinweisen
  const who = find((e) => e.q.type === 'reveal' && /^Wer bin ich/.test(e.q.prompt) && e.q.hints.length >= 3);
  const wq = adaptQuestion(who, 'standard');
  assert.ok(who.q.hints.every((hnt) => wq.q.prompt.includes(hnt)));
  assert.equal(wq.q.answer, who.q.answer);
  // Hinweise ↔ Emojis: nichts geht verloren
  assert.ok(adaptQuestion(who, 'emoji').q.notes.includes(who.q.hints[0]));
  assert.deepEqual(adaptQuestion(find((e) => e.q.type === 'emoji'), 'reveal').q.hints, find((e) => e.q.type === 'emoji').q.hints);
  // Liedwörter → „Aus welchem Lied stammen diese Worte?“
  const lied = find((e) => e.kind === 'lied');
  assert.match(adaptQuestion(lied, 'standard').q.prompt, /^Aus welchem Lied/);
  // Emoji → Frage mit den Emojis
  const emo = find((e) => e.q.type === 'emoji');
  assert.ok(adaptQuestion(emo, 'standard').q.prompt.includes(emo.q.hints[0]));
  // Frage → Hinweise aufdecken: Sätze werden Hinweise
  const multi = find((e) => e.q.type === 'standard' && /\.\s+\S.*\?$/.test(e.q.prompt));
  const rv = adaptQuestion(multi, 'reveal');
  assert.equal(rv.q.type, 'reveal');
  assert.ok(rv.q.hints.length >= 1);
  // Schätzfrage aus Frage mit Zahl
  const est = adaptQuestion(find((e) => e.q.type === 'estimate'), 'standard');
  assert.equal(est.q.type, 'standard');
  assert.equal(adaptQuestion(saul, 'estimate').q.notes.includes('keine Zahl'), true);
  // Ohrwurm: Hinweis auf die Tondatei
  assert.match(adaptQuestion(lied, 'audio').q.notes, /Tondatei/);
  // jede Umwandlung ergibt eine gültige Frage
  const { normalizeQuiz, createQuiz, createCategory, validateQuiz } = await import('../src/shared/model.js');
  for (const type of ['standard', 'emoji', 'reveal', 'estimate', 'choice', 'audio', 'blitz']) {
    for (const e of [saul, plagen, who, emo, lied]) {
      const quiz = createQuiz('T');
      const c = createCategory('K');
      c.questions.push(adaptQuestion(e, type).q);
      quiz.categories.push(c);
      const n = normalizeQuiz(quiz);
      assert.equal(n.categories[0].questions[0].type, type);
      validateQuiz(n); // darf nicht abstürzen
    }
  }
});

// ---------- MIDI als Ohrwurm ----------
{
  const { parseMidi, markMelody, midiToWav, isMidi, isMidiName, SAMPLE_RATE } = await import('../src/shared/midi.js');
  const chunk = (id, data) => [...Buffer.from(id), ...[24, 16, 8, 0].map((s) => (data.length >>> s) & 255), ...data];
  const track = (name, events) => chunk('MTrk', [0, 0xff, 3, name.length, ...Buffer.from(name), ...events, 0, 0xff, 0x2f, 0]);
  const midi = (...tracks) => new Uint8Array([...chunk('MThd', [0, 1, 0, tracks.length, 0, 96]), ...tracks.flat()]);
  // 96 Ticks je Viertel; Tempo erst 120, nach einem Viertel 60. Sopran + Alt in einer Spur, Bass daneben.
  const tempo = chunk('MTrk', [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, 96, 0xff, 0x51, 3, 0x0f, 0x42, 0x40, 0, 0xff, 0x2f, 0]);
  const sop = track(':sop', [
    0, 0x90, 60, 90, 0, 67, 90, // Alt c', Sopran g' (laufender Status)
    48, 60, 0, 0, 62, 90, // Alt wechselt, während der Sopran weiterklingt
    48, 62, 0, 0, 67, 0, 0, 72, 90, 96, 0x80, 72, 0,
  ]);
  const bass = track('Bass', [0, 0x91, 48, 90, 0x81, 0x40, 0x81, 48, 0]);
  const song = midi(tempo, sop, bass);

  await test('MIDI: Noten, Tempowechsel und laufender Status werden richtig gelesen', () => {
    const { notes, seconds } = parseMidi(song);
    assert.deepEqual(notes.map((n) => [n.pitch, n.start, n.end]), [[67, 0, 0.5], [60, 0, 0.25], [48, 0, 1.5], [62, 0.25, 0.5], [72, 0.5, 1.5]]);
    assert.equal(seconds, 1.5);
  });

  await test('MIDI: Melodie ist die Oberstimme, nicht Alt oder Bass; in langen Pausen die oberste andere Stimme', () => {
    const { notes, tracks } = parseMidi(song);
    assert.deepEqual(markMelody(notes, tracks).filter((n) => n.melody).map((n) => n.pitch), [67, 72]);
    const n = (start, pitch, track) => ({ start, end: start + 1, pitch, velocity: 0.7, track, channel: track });
    // Männer beginnen, dann Frauen; das Klavier liegt höher als der Sopran
    const list = [n(0, 50, 2), n(1, 52, 2), n(5, 80, 3), n(5, 65, 1), n(6, 67, 1)];
    assert.deepEqual(markMelody(list, ['', ':sop', '', '']).filter((x) => x.melody).map((x) => x.pitch), [50, 52, 65, 67]);
  });

  await test('MIDI → WAV: gültige Tondatei, Vorlauf-Stille weg, kaputte Dateien werden abgelehnt', () => {
    const wav = midiToWav(song);
    const view = new DataView(wav.buffer);
    assert.equal(Buffer.from(wav.subarray(0, 4)).toString(), 'RIFF');
    assert.equal(view.getUint32(24, true), SAMPLE_RATE);
    assert.equal(view.getUint32(40, true), wav.length - 44);
    const seconds = (wav.length - 44) / 2 / SAMPLE_RATE;
    assert.ok(seconds > 1.5 && seconds < 2.2, `Dauer ${seconds}`);
    let peak = 0;
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(view.getInt16(i, true)));
    assert.ok(peak > 15000 && peak <= 30000, `Pegel ${peak}`);
    const late = track(':sop', [0x86, 0x00, 0x90, 67, 90, 96, 67, 0]); // 768 Ticks Pause vorweg
    assert.ok((midiToWav(midi(late)).length - 44) / 2 / SAMPLE_RATE < 1.2);
    assert.ok(isMidi(song) && !isMidi(wav) && !isMidi(new Uint8Array(3)));
    assert.ok(isMidiName('Lied.MID') && isMidiName('a.midi') && !isMidiName('lied.mp3'));
    assert.throws(() => midiToWav(new Uint8Array([1, 2, 3])), /keine MIDI/);
    assert.throws(() => midiToWav(midi(tempo)), /keine Noten/);
    const noDivision = song.slice(); noDivision[12] = noDivision[13] = 0;
    assert.throws(() => midiToWav(noDivision), /beschädigt/);
    assert.throws(() => midiToWav(song.slice(0, 9)), /beschädigt/);
    // mitten im Ereignis endende Spur: nicht in die nächste Spur hineinlesen
    const cutTrack = chunk('MTrk', [0, 0x90, 60, 90, 96, 60, 0, 0, 0x90, 64]);
    assert.deepEqual(parseMidi(midi(cutTrack, bass)).notes.map((n) => n.pitch).sort(), [48, 60]);
    for (let cut = 14; cut < song.length; cut += 3) { try { midiToWav(song.slice(0, cut)); } catch (e) { assert.match(e.message, /MIDI/); } }
  });
}

console.log(`\n${passed} Tests bestanden${process.exitCode ? ' – es gab Fehler' : ''}.`);
