// Automatische Tests ohne Oberfläche: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createZip, readZip, crc32 } from '../src/shared/zip.js';
import { normalizeQuiz, createQuiz, createCategory, createQuestion, collectMedia, validateQuiz, songFile, songUrl, songClip, formatTime } from '../src/shared/model.js';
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
  assert.deepEqual(answerPhrases('Eine Staude (Rizinus)'), ['Eine Staude']);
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

await test('„Jede richtige zählt“: mehr Hinweise, weniger Punkte', () => {
  const { hintPoints, phoneAnswerPoints } = engineMod;
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((a) => hintPoints(400, a, 5)), [400, 400, 300, 200, 100, 100]);
  assert.equal(hintPoints(400, 3, 1), 400);
  const { quiz, engine, game, rot, blau, gruen, scores, done } = phoneEngine([
    { id: 'q1', type: 'reveal', points: 400, answer: 'Jona', hints: ['a', 'b', 'c', 'd'], phoneMode: 'inputAll' },
    { id: 'q2', type: 'reveal', points: 400, answer: 'Jona', hints: ['a', 'b', 'c', 'd'] },
  ]);
  engine.openQuestion('q1');
  assert.match(phoneState(quiz, game).rule, /Viertel/);
  engine.next(); engine.next(); // Hinweis 1
  engine.phoneAnswer(rot, 'Jona');
  engine.next(); // Hinweis 2
  engine.phoneAnswer(blau, 'Jona');
  engine.next(); // Hinweis 3
  engine.phoneAnswer(gruen, 'Jona');
  assert.equal(phoneAnswerPoints(quiz, game, blau), 300);
  engine.phoneFinish();
  assert.deepEqual([scores()[rot], scores()[blau], scores()[gruen]], [400, 300, 200]);
  engine.closeQuestion();
  // erste richtige gewinnt: keine Staffelung
  engine.openQuestion('q2');
  engine.next(); engine.next(); engine.next();
  engine.phoneAnswer(blau, 'Jona');
  engine.phoneFinish();
  assert.equal(scores()[blau], 700);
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
  assert.deepEqual(marked('1. Mose 16,13', m.markPhrases(choice)).texts, ['Du Gott siehst mich.']);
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
    // mit Schlüssel: Seite, Programmdateien, Medien
    const page = await fetch(base + '/mod' + k);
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
      addEventListener() {},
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

await test('Phase 2A.7 – Wiederöffnen bereits gespielter Felder überspringt kein Team', () => {
  const { engine, game, rot, blau, gruen, done } = engineFor();
  assert.equal(game.turnTeamId, blau);
  // 1. Mal q1 spielen → Wechsel zu Grün
  engine.openQuestion('q1'); engine.next(); engine.judge(true); engine.closeQuestion();
  assert.equal(game.played.q1, true);
  assert.equal(game.turnTeamId, gruen);
  // q1 erneut öffnen und wieder schließen → Grün bleibt dran (kein Team übersprungen!)
  engine.openQuestion('q1'); engine.next(); engine.next();
  assert.equal(game.current.phase, 'answer');
  engine.closeQuestion();
  assert.equal(game.turnTeamId, gruen);
  // Noch ungespieltes q2 spielen → regulärer Wechsel zu Rot
  engine.openQuestion('q2'); engine.next(); engine.judge(true); engine.closeQuestion();
  assert.equal(game.turnTeamId, rot);
  done();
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

console.log(`\n${passed} Tests bestanden${process.exitCode ? ' – es gab Fehler' : ''}.`);
