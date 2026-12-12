// Erzeugt das Profi-Quiz (schwere Fragen für den Handy-Modus): node scripts/make-profiquiz.mjs templates/profiquiz/quiz.json
// Danach npm test – der prüft auch, dass sich keine Antwort und kein Lied wiederholt.
//
// Gedacht für „📱 Handys als Buzzer“: Jedes Team kann jede Frage beantworten.
//  - Bibelwissen: Buzzer (wer zuerst drückt, antwortet laut)
//  - alle anderen Kategorien: Eingabe (jedes Team tippt seine Antwort ein, das erste richtige Team gewinnt;
//    bei Schätzfragen gewinnt der nächste Tipp)
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2];
let n = 0;
const id = (p) => `${p}_${(++n).toString().padStart(3, '0')}`;

const std = (points, prompt, answer, reference = '', extra = {}) =>
  ({ id: id('pq'), type: 'standard', points, prompt, answer, reference, othersCanAnswer: true, ...extra });
const est = (points, prompt, answer, value, reference = '', extra = {}) =>
  ({ id: id('pq'), type: 'estimate', points, prompt, answer, reference, estimate: { value }, phoneMode: 'input', ...extra });
const reveal = (points, prompt, hints, answer, reference = '', extra = {}) =>
  ({ id: id('pq'), type: 'reveal', points, prompt, hints, answer, reference, othersCanAnswer: true, phoneMode: 'input', ...extra });
const emoji = (points, hints, answer, reference = '', extra = {}) =>
  ({ id: id('pq'), type: 'emoji', points, prompt: 'Welche Geschichte ist das?', hints, answer, reference, othersCanAnswer: true, phoneMode: 'input', ...extra });
const buzz = (...args) => ({ ...std(...args), phoneMode: 'buzzer' });
const input = (...args) => ({ ...std(...args), phoneMode: 'input' });

// ---------------------------------------------------------------- Kategorien
// Regel: Keine Person, Geschichte oder Liedzeile kommt zweimal vor (geprüft in scripts/test.js).
// Schwer, aber machbar: Detailwissen und wenig bekannte Personen – aber jede Antwort ist eindeutig und hat eine Bibelstelle.

// 1) Bibelwissen – Buzzer: wer zuerst drückt, antwortet laut
const bibelwissen = {
  id: 'cat_bibelwissen', name: 'Bibelwissen', color: '#0070C0',
  description: 'Buzzer-Runde: Wer zuerst drückt, antwortet laut – bei falscher Antwort ist das nächste Team dran.',
  questions: [
    buzz(100, 'Wie hieß der Vater von Josua?', 'Nun', 'Josua 1,1; 4. Mose 13,16'),
    buzz(200, 'Welcher Prophet war Viehhirte aus Tekoa und züchtete Maulbeerfeigen?', 'Amos', 'Amos 1,1; 7,14'),
    buzz(300, 'Welcher König von Juda wurde aussätzig, weil er selbst im Tempel räuchern wollte?', 'Usija (auch Asarja genannt)',
      '2. Chronik 26,16–21; 2. Könige 15,5'),
    buzz(400, 'Wie hieß der Silberschmied, der in Ephesus einen Aufruhr gegen Paulus anzettelte?', 'Demetrius', 'Apostelgeschichte 19,24–29',
      { bonus: { points: 50, question: 'Für welche Göttin machte er silberne Tempelchen?', answer: 'Artemis (Luther: Diana), Apostelgeschichte 19,24' } }),
    buzz(500, 'Paulus schlug auf Zypern einen Zauberer mit Blindheit. Wie hieß der Zauberer – und welcher Statthalter kam dadurch zum Glauben?',
      'Elymas (auch Bar-Jesus); der Statthalter Sergius Paulus', 'Apostelgeschichte 13,6–12',
      { notes: 'Volle Punkte für beide Namen, halbe für einen.' }),
  ],
  kidsQuestions: [],
};

// 2) Wer bin ich? – wenig bekannte Personen, Hinweis für Hinweis
const werbinich = {
  id: 'cat_werbinich', name: 'Wer bin ich?', color: '#B8860B',
  description: 'Eine wenig bekannte Person erzählt von sich – jedes Team tippt seinen Tipp ins Handy, wer zuerst richtig liegt, gewinnt.',
  questions: [
    reveal(100, 'Wer bin ich?', [
      'Ich stammte aus Alexandria.',
      'Ich war beredt und mächtig in der Schrift.',
      'Ich kannte nur die Taufe des Johannes.',
      'Priszilla und Aquila legten mir den Weg Gottes noch genauer aus.',
      'In Korinth sagten manche: „Ich gehöre zu Paulus“ – andere nannten meinen Namen.',
    ], 'Apollos', 'Apostelgeschichte 18,24–28; 1. Korinther 1,12'),
    reveal(200, 'Wer bin ich?', [
      'Ich war Hofmeister im Palast eines gottlosen Königs.',
      'Ich fürchtete den Herrn von Jugend auf.',
      'Ich versteckte hundert Propheten in zwei Höhlen, je fünfzig.',
      'Ich versorgte sie mit Brot und Wasser.',
      'Elia schickte mich zu Ahab: „Sag deinem Herrn: Elia ist da!“',
    ], 'Obadja, der Hofmeister Ahabs', '1. Könige 18,3–16',
      { notes: 'Nicht der Prophet Obadja – „Obadja“ allein zählt aber als richtig.' }),
    reveal(300, 'Wer bin ich?', [
      'Ich war ein sehr reicher Mann aus Gilead.',
      'Als der König vor seinem eigenen Sohn floh, versorgte ich ihn in Mahanajim.',
      'Ich war damals schon 80 Jahre alt.',
      'Der König wollte mich mit nach Jerusalem nehmen – ich wollte lieber in meiner Stadt sterben.',
      'An meiner Stelle zog Kimham mit König David.',
    ], 'Barsillai', '2. Samuel 17,27–29; 19,32–41',
      { passage: '2. Samuel 17,27–29; 19,31–40', notes: 'Luther 1912 zählt die Verse in 2. Samuel 19 um einen Vers früher (19,31–40 statt 19,32–41).' }),
    reveal(400, 'Wer bin ich?', [
      'Ich war Kämmerer im Haus von König Zedekia.',
      'Ich stammte aus Kusch (Äthiopien).',
      'Ich setzte mich beim König für einen Propheten ein.',
      'Mit 30 Männern und alten Lumpen zog ich ihn aus einer Zisterne.',
      'Der Prophet war Jeremia.',
    ], 'Ebed-Melech', 'Jeremia 38,7–13; 39,15–18'),
    reveal(500, 'Wer bin ich?', [
      'Ich wachte vom Beginn der Gerstenernte, bis Regen vom Himmel fiel.',
      'Ich breitete einen Sack auf dem Felsen aus.',
      'Ich ließ am Tag keine Vögel und in der Nacht keine wilden Tiere an die Toten heran.',
      'Meine zwei Söhne wurden den Gibeonitern ausgeliefert.',
      'Ich war eine Nebenfrau von König Saul.',
    ], 'Rizpa, die Tochter Ajas', '2. Samuel 21,8–11; 3,7'),
  ],
  kidsQuestions: [],
};

// 3) Welches Lied? – Wörter aus dem Text, das Lied erraten. Der letzte Hinweis ist der Beginn des
// Refrains oder eine Zeile der 1. Strophe – aber nie der Titel selbst (prüft scripts/test.js).
// Texte aus den Noten der Evangeliumsklänge (Dropbox „GG ERL_SoftProjektor/Evangeliumsklänge/PDF“).
// Nicht verwendet, weil schon in der 2025-Vorlage: Der Weg des Herrn, Herr bleib bei mir, Sel'ge Gewissheit u. a.
const welchesLied = {
  id: 'cat_welcheslied', name: 'Welches Lied?', color: '#00A651',
  description: 'Wörter aus einem Lied der Evangeliumsklänge erscheinen nach und nach – tippt den Liedtitel ein!',
  questions: [
    reveal(100, 'Welches Lied? (Wörter aus dem Text)',
      ['Allmachtswort', 'gleich goldnen Schiffen', 'den König dort in seiner Schöne', 'Dann jauchzt mein Herz dir, großer Herrscher, zu …'],
      'Du großer Gott', 'Evangeliumsklänge 305',
      { extraHints: ['Wenn ich auf alle jene Wesen achte, die du regierst und nährest fort und fort,'] }),
    reveal(200, 'Welches Lied? (Wörter aus dem Text)',
      ['Freudenstern', 'der Müden Stärke', 'Stehst du einsam und verlassen?', 'Welch ein Vorrecht ist’s, zu bringen alles im Gebet zum Herrn!'],
      'Welch ein treuer Freund ist Jesus', 'Evangeliumsklänge 289',
      { extraHints: ['… der da immer hilft so gern!'] }),
    reveal(300, 'Welches Lied? (Wörter aus dem Text)',
      ['Ruheort', 'wie Jakob dort', 'übers Sternenmeer', 'Wenn auch des Kreuzes Last liegt auf mir …'],
      'Näher, mein Gott, zu dir', 'Evangeliumsklänge 315',
      { extraHints: ['… soll doch trotz Kreuz und Pein dies meine Losung sein:'] }),
    reveal(400, 'Welches Lied? (Wörter aus dem Text)',
      ['als Schüler zu den Füßen', 'nichts von Furcht und Weh', 'sein Eigentum', 'wo durch Leiden Jesus bracht’ mir das Heil …'],
      'In dem Schatten seines Kreuzes', 'Evangeliumsklänge 128',
      { extraHints: ['Dort am Kreuz auf Golgatha unsre Reinigung geschah.'] }),
    reveal(500, 'Welches Lied? (Wörter aus dem Text)',
      ['ein zwiefaches Werk', 'weißer denn Schnee', 'von der Seite des Herrn', 'Geh, wasch dich im blutroten Strom!'],
      'Es fließet ein Strom', 'Evangeliumsklänge 186',
      { extraHints: ['… ein herrlicher, blutroter Strom;'] }),
  ],
  kidsQuestions: [],
};

// 4) Emojis – Geschichten, die nicht jeder sofort kennt
const emojis = {
  id: 'cat_emoji', name: 'Emojis', color: '#1F1F1F',
  description: 'Eine biblische Geschichte in Emojis – aber keine, die man jeden Sonntag hört. Tippt ein, welche es ist!',
  questions: [
    emoji(100, ['🏡💰', '🤝', '🤫💰', '🙊', '⚰️', '⏳3️⃣', '⚰️'], 'Hananias und Saphira belügen die Apostel', 'Apostelgeschichte 5,1–11'),
    emoji(200, ['🧔🧔🏠⬆️', '🌳🪓', '🪓💦⬇️', '😱 „geliehen!“', '🪵➡️💦', '🪓⬆️'],
      'Elisa lässt das Eisen der Axt schwimmen', '2. Könige 6,1–7'),
    emoji(300, ['👨‍🌾', '🫏🫏❓', '🔍🔍🔍', '👴🔮', '🍖🍽️', '🫒💧👑'],
      'Saul sucht die Eselinnen seines Vaters und wird von Samuel zum König gesalbt', '1. Samuel 9–10'),
    emoji(400, ['🐫🐫🐫', '🏃‍♀️', '🗿🗿🤫', '👴🔎⛺', '🐪🪑', '🙅'],
      'Rahel stiehlt die Hausgötter ihres Vaters Laban und versteckt sie im Kamelsattel', '1. Mose 31,19–35'),
    emoji(500, ['⛰️🧔🗣️', '🌳🌳🌳', '👑❓', '🫒🙅', '🍇🙅', '🌵👑', '🔥🌲'],
      'Jotams Fabel: Die Bäume suchen einen König – am Ende wird der Dornbusch König', 'Richter 9,7–15'),
  ],
  kidsQuestions: [],
};

// 5) Details – Auge fürs Detail: genaue Zahlen und Kleinigkeiten
const details = {
  id: 'cat_details', name: 'Details', color: '#E8731A',
  description: 'Auge fürs Detail: Zahlen und Kleinigkeiten, die beim Lesen leicht untergehen – jedes Team tippt seine Antwort ein.',
  questions: [
    input(100, 'Wie viele Jahre war der Kranke am Teich Betesda schon krank, als Jesus ihn heilte?', '38 Jahre', 'Johannes 5,5'),
    input(200, 'Wie viele Menschen waren auf dem Schiff, mit dem Paulus vor Malta Schiffbruch erlitt?', '276', 'Apostelgeschichte 27,37'),
    input(300, 'Wie viele steinerne Wasserkrüge standen bei der Hochzeit zu Kana?', '6 Krüge', 'Johannes 2,6',
      { bonus: { points: 50, question: 'Wie viel fasste jeder Krug?', answer: 'Je zwei oder drei Maß (etwa 80–120 Liter), Johannes 2,6' } }),
    input(400, 'Bei Jesu Gefangennahme floh ein junger Mann nackt davon. Was hatte er vorher an, das die Häscher zu fassen bekamen?',
      'Ein leinenes Tuch (Leinengewand) auf der bloßen Haut', 'Markus 14,51–52'),
    input(500, 'Nach seiner Bekehrung ging Paulus nach drei Jahren nach Jerusalem, um Petrus kennenzulernen. Wie viele Tage blieb er bei ihm?',
      '15 Tage', 'Galater 1,18'),
  ],
  kidsQuestions: [],
};

// 6) Wir suchen … – genau eine Antwort, eintippen
const wirSuchen = {
  id: 'cat_wirsuchen', name: 'Wir suchen', color: '#7030A0',
  description: 'Wir suchen einen Ort, einen Namen oder eine Sache – genau eine Antwort ist richtig. Wer tippt sie zuerst ein?',
  questions: [
    input(100, 'Wir suchen … den Berg, von dem aus Mose das verheißene Land sah, bevor er starb.', 'Nebo (der Gipfel des Pisga)', '5. Mose 34,1'),
    input(200, 'Wir suchen … die Stadt, in der die Jünger zuerst „Christen“ genannt wurden.', 'Antiochia', 'Apostelgeschichte 11,26'),
    input(300, 'Wir suchen … den Ort, an dem Jakob die ganze Nacht mit Gott rang.', 'Pnuël (Peniël) am Jabbok', '1. Mose 32,23–32',
      { notes: '„Am Jabbok“ allein: halbe Punkte nach Ermessen.' }),
    input(400, 'Wir suchen … das Tal, in dem David Goliat besiegte.', 'Eichgrund (Terebinthental, Ela-Tal)', '1. Samuel 17,2.19'),
    input(500, 'Wir suchen … den zweiten Namen, den Gott dem kleinen Salomo durch den Propheten Nathan gab.', 'Jedidja („Geliebter des Herrn“)', '2. Samuel 12,24–25'),
  ],
  kidsQuestions: [],
};

// 7) Schätzen – alle Teams tippen eine Zahl, der nächste Tipp gewinnt.
// Echte Schätzfragen wie in der eigenen Vorlage (Bibelquiz 2025): Zahlen, die keiner auswendig weiß.
const schaetzen = {
  id: 'cat_schaetzen', name: 'Schätzen', color: '#E02020', answerMode: 'all',
  description: 'Keiner weiß es genau – alle Teams tippen eine Zahl ins Handy, und wer am nächsten dran liegt, holt die Punkte.',
  questions: [
    est(100, 'Wie viele Kapitel hat das Buch Jesaja?', '66 Kapitel', 66, 'Jesaja 1–66',
      { notes: 'Schöner Zufall: genauso viele wie die Bibel Bücher hat.' }),
    est(200, 'Wie viele Kilometer ist der See Genezareth von Nord nach Süd ungefähr lang?', 'Etwa 21 km', 21, '',
      { notes: 'Rund 21 km lang und bis zu 13 km breit.' }),
    est(300, 'Wie viele Meter liegt das Ufer des Toten Meeres heute ungefähr unter dem Meeresspiegel?', 'Etwa 430 Meter', 430, '',
      { notes: 'Tiefster Ort an Land; der Wasserspiegel sinkt jedes Jahr um etwa einen Meter (zuletzt rund 430–440 m).' }),
    est(400, 'Wie hoch ist der Berg Hermon (in Metern)?', '2.814 Meter', 2814, 'Psalm 133,3',
      { notes: 'Höchster Berg an der Nordgrenze Israels; sein Schnee speist die Quellen des Jordan.' }),
    est(500, 'Wie viele Kilometer sind es Luftlinie von Jerusalem nach Rom – dorthin, wo Paulus am Ende als Gefangener hinkam?', 'Etwa 2.300 km', 2300,
      'Apostelgeschichte 28,16', { notes: 'Luftlinie rund 2.300 km; Paulus reiste per Schiff über Kreta und Malta, das war deutlich weiter.' }),
  ],
  kidsQuestions: [],
};

const quiz = {
  format: 'bibelquiz',
  version: 1,
  id: 'quiz_profi',
  title: 'Bibelquiz für Profis',
  // Bei jeder inhaltlichen Änderung erhöhen: Dann wird das Quiz bei allen aktualisiert,
  // die es noch nicht selbst bearbeitet haben.
  templateVersion: 2,
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
  settings: { blitzSeconds: 45, sounds: { start: 'media/start.wav', stop: 'media/stop.wav' } },
  categories: [bibelwissen, werbinich, welchesLied, emojis, details, wirSuchen, schaetzen],
};

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(quiz, null, 2) + '\n');
console.log('geschrieben:', out, '–', quiz.categories.map((c) => `${c.name}: ${c.questions.length}`).join(', '));
