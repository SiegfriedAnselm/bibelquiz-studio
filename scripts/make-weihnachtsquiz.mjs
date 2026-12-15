// ACHTUNG – Stand Vorlage 11. Seit Vorlage 12 (11.12.2026) wird templates/weihnachtsquiz/quiz.json direkt gepflegt:
// Sie stammt aus dem Export „Weihnachtsfeier 2026“ (eigene Lieder, „Entweder-Oder“ statt „Lied ergänzen“).
// Dieses Skript NICHT mehr laufen lassen, sonst gehen diese Änderungen verloren.
//
// Erzeugte das Weihnachtsquiz: node scripts/make-weihnachtsquiz.mjs templates/weihnachtsquiz/quiz.json
// Danach npm test – der prüft auch, dass sich keine Frage wiederholt.
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2];
let n = 0;
const id = (p) => `${p}_${(++n).toString().padStart(3, '0')}`;

const std = (points, prompt, answer, reference = '', extra = {}) =>
  ({ id: id('q'), type: 'standard', points, prompt, answer, reference, othersCanAnswer: true, ...extra });
const est = (points, prompt, answer, reference = '', extra = {}) =>
  ({ id: id('q'), type: 'estimate', points, prompt, answer, reference, ...extra });
const reveal = (points, prompt, hints, answer, reference = '', extra = {}) =>
  ({ id: id('q'), type: 'reveal', points, prompt, hints, answer, reference, othersCanAnswer: true, ...extra });
const emoji = (points, hints, answer, reference = '', extra = {}) =>
  ({ id: id('q'), type: 'emoji', points, prompt: 'Welche Geschichte ist das?', hints, answer, reference, othersCanAnswer: true, ...extra });
const blitz = (label, items, pointsPerCorrect = 50) =>
  ({ id: id('q'), type: 'blitz', points: 0, label, blitz: { seconds: null, pointsPerCorrect, items: items.map(([q, a]) => ({ q, a })) } });


// ---------------------------------------------------------------- Kategorien
// Regel: Keine Person, Geschichte oder Liedzeile darf zweimal vorkommen – auch nicht in der Blitzrunde
// (geprüft in scripts/test.js). Ein Lied darf in zwei Kategorien vorkommen, aber nie mit denselben Zeilen.

// 1) Weihnachten – die biblische Weihnachtsgeschichte
const weihnachten = {
  id: 'cat_weihnachten', name: 'Weihnachten', color: '#7030A0',
  description: 'Alles rund um die Geburt Jesu – von der Volkszählung bis zu den Weisen aus dem Morgenland.',
  questions: [
    std(100, 'Welcher Kaiser befahl die Volkszählung, wegen der Josef und Maria nach Bethlehem zogen?', 'Augustus', 'Lukas 2,1',
      { bonus: { points: 50, question: 'Wer war damals Statthalter in Syrien?', answer: 'Quirinius (ältere Luther-Bibeln: Cyrenius), Lukas 2,2' } }),
    std(200, 'Woran sollten die Hirten das Kind erkennen? Was sagte der Engel?',
      '„Ihr werdet finden das Kind in Windeln gewickelt und in einer Krippe liegen.“', 'Lukas 2,12',
      { notes: 'Sinngemäß reicht: Windeln + Krippe.' }),
    std(300, 'In welches Gebäude gingen die Weisen laut Matthäus hinein, als sie das Kind fanden?',
      'In ein Haus („gingen in das Haus und fanden das Kindlein mit Maria, seiner Mutter“)', 'Matthäus 2,11',
      { notes: 'Fangfrage: Von einem Stall steht bei den Weisen nichts.' }),
    std(400, 'Herodes fragte die Schriftgelehrten, wo der Christus geboren werden soll. Aus welchem Propheten zitierten sie?',
      'Micha („Und du, Bethlehem … aus dir soll mir kommen, der in Israel Herr sei“)', 'Micha 5,1; Matthäus 2,4–6',
      { notes: 'In manchen Bibeln Micha 5,2 (andere Verszählung).' }),
    std(500, 'Welches Opfer brachten Maria und Josef bei der Darstellung Jesu im Tempel – und was verrät das über die Familie?',
      'Ein Paar Turteltauben oder zwei junge Tauben – das Opfer für Arme, die sich kein Schaf leisten konnten.',
      'Lukas 2,24; 3. Mose 12,8', { notes: 'Volle Punkte für das Opfer UND die Bedeutung (arm). Nur das Opfer: halbe Punkte nach Ermessen.' }),
  ],
  kidsQuestions: [
    std(100, 'Wie hießen der alte Mann und die alte Prophetin, die das Jesuskind im Tempel erkannten?', 'Simeon und Hanna', 'Lukas 2,25–38',
      { notes: 'Ein Name richtig: halbe Punkte nach Ermessen.' }),
    std(200, 'Jesus wird auch „Immanuel“ genannt. Was bedeutet dieser Name?', 'Gott mit uns', 'Matthäus 1,23; Jesaja 7,14'),
  ],
};

// 2) Welches Lied? – Wörter aus dem Text, das Lied erraten. Der letzte Hinweis ist der Beginn des
// Refrains oder eine Zeile der 1. Strophe – aber nie der Titel selbst (prüft scripts/test.js).
// Texte abgeglichen mit den Noten der Gemeinde (Dropbox „Lieder/Vorsortiert/Weihnachten“) und den
// Evangeliumsklängen (Dropbox „GG ERL_SoftProjektor/Evangeliumsklänge/PDF“).
// Jedes Lied kommt im ganzen Quiz nur einmal vor.
const welchesLied = {
  id: 'cat_welcheslied', name: 'Welches Lied?', color: '#00A651',
  description: 'Wörter aus einem Weihnachtslied erscheinen nach und nach – welches Lied ist gemeint?',
  questions: [
    reveal(100, 'Welches Weihnachtslied? (Wörter aus dem Text)',
      ['uns zu versühnen', 'Himmlische Heere', 'gnadenbringende Weihnachtszeit', 'Freue, freue dich, o Christenheit!'],
      'O du fröhliche', 'Evangeliumsklänge 544',
      { extraHints: ['O du fröhliche, o du selige, gnadenbringende Weihnachtszeit!', 'Welt ging verloren, Christ ward geboren:'] }),
    reveal(200, 'Welches Weihnachtslied? (Wörter aus dem Text)',
      ['das Reisen fällt so schwer', 'Ist ein Platz noch für uns frei?', 'einen andern Ort', 'Doch es ist noch kein Raum in Sicht …'],
      'Wir sind müde vom langen Weg', 'V. Stein',
      { extraHints: ['Wir sind müde vom langen Weg und das Reisen fällt so schwer.', 'Viele Stunden sind wir unterwegs und schon bald kommt der Herr.'] }),
    reveal(300, 'Welches Weihnachtslied? (Wörter aus dem Text)',
      ['Erdental', 'Engelchöre', 'Frohlocket, ihr Seligen', 'O lasset uns anbeten den König, den Herrn!'],
      'Herbei, o ihr Gläubigen', 'Evangeliumsklänge 543',
      { extraHints: ['Herbei, o ihr Gläubigen, fröhlich triumphierend,', 'o kommet, o kommet nach Bethlehem!', 'Sehet das Kindlein, uns zum Heil geboren!'] }),
    reveal(400, 'Welches Weihnachtslied? (Wörter aus dem Text)',
      ['Sündenmeer', 'Richte deinen Blick empor', 'hell erstrahlt das Himmelszelt', 'Euch ist heute geboren der Heiland, der Retter der Welt!'],
      'Leise schlummert Bethlehem', 'W. Fomin / E. Engbrecht',
      { extraHints: ['Leise schlummert Bethlehem, hell erstrahlt das Himmelszelt.', 'Von den Engeln aus der Fern tönt die Botschaft für die Welt:'] }),
    reveal(500, 'Welches Weihnachtslied? (Wörter aus dem Text)',
      ['Gnadenborn', 'der Schafe dunklem Stall', 'freuen wir uns noch viel mehr', 'Sei willkomm, geweihte Nacht, hast den Heiland uns gebracht!'],
      'Heil’ge Nacht, sei uns willkomm!', 'Evangeliumsklänge 549',
      { extraHints: ['Heil’ge Nacht, sei uns willkomm! Als ein Kindlein lieb und fromm', 'liegt der Retter von dem Fall in der Schafe dunklem Stall.'] }),
  ],
  kidsQuestions: [
    reveal(100, 'Welches Weihnachtslied? (Wörter aus dem Text)',
      ['auf Heu und auf Stroh', 'die redlichen Hirten', 'der Engelein Chor', 'Zur Krippe her kommet in Bethlehems Stall …'],
      'Ihr Kinderlein, kommet', 'Evangeliumsklänge 546',
      { extraHints: ['Ihr Kinderlein, kommet, o kommet doch all!'] }),
    reveal(200, 'Welches Weihnachtslied? (Wörter aus dem Text)',
      ['das traute hochheilige Paar', 'bei dem himmlischen Kind', 'Christ, der Retter, ist da!', 'Alles schläft, einsam wacht …'],
      'Stille Nacht, heilige Nacht', 'Evangeliumsklänge 548',
      { extraHints: ['Stille Nacht, heilige Nacht!'] }), // danach folgt der letzte Hinweis „Alles schläft, einsam wacht“
  ],
};

// 3) Lied ergänzen – wie geht es weiter?
const liedErgaenzen = {
  id: 'cat_ergaenzen', name: 'Lied ergänzen', color: '#E8731A',
  description: 'Wir lesen den Anfang einer Liedzeile – wie geht es weiter?',
  questions: [
    std(100, '„Du kleines Städtchen Bethlehem, wie still liegst du vor mir! …“',
      '„… Du schläfst, und nur der Sterne Heer zieht hin leis über dir.“', 'Du kleines Städtchen Bethlehem, Str. 1'),
    std(200, '„Freude, große Freude“, 2. Strophe:\n„Friede, tiefer Friede leuchtet aus der Nacht, …“',
      '„… Jesus hat den Frieden in die Welt gebracht.“', 'Freude, große Freude (M. Birkenfeld), Str. 2'),
    std(300, '„Wir stehen an der Krippe und fragen: Herr, warum, …“',
      '„… warum liegst du so arm in diesem Stall?“', 'Wir stehen an der Krippe (M. Birkenfeld), Str. 1'),
    std(400, '„Herr, du kamst in unsre Armut, machtest uns unendlich reich. …“',
      '„… Du, der Schöpfer aller Dinge, wurdest Menschen gleich.“', 'Herr, du kamst in unsre Armut (M. Birkenfeld), Str. 1',
      { bonus: { points: 50, question: 'Welcher Bibelvers steckt dahinter?', answer: '2. Korinther 8,9 („… obwohl er reich ist, wurde er doch arm um euretwillen …“)' } }),
    std(500, '„Lobt Gott, ihr Christen“, 4. Strophe:\n„Heut ist des Paradieses Tor uns wieder aufgetan, …“',
      '„… der Cherub steht nicht mehr davor: O kommt und betet an!“', 'Lobt Gott, ihr Christen, Evangeliumsklänge 547, Str. 4',
      { bonus: { points: 50, question: 'Auf welche Bibelstelle spielt der Cherub an?', answer: '1. Mose 3,24 (Cherubim vor dem Garten Eden)' } }),
  ],
  kidsQuestions: [
    std(100, '„Still ist die Nacht und alle Menschen schlafen, …“',
      '„… nur noch die Hirten wachen bei den Schafen.“', 'Still ist die Nacht (M. Birkenfeld), Str. 1'),
    std(200, '„Kommet, ihr Hirten, ihr Männer und Fraun, …“',
      '„… kommet, das liebliche Kindlein zu schaun.“', 'Kommet, ihr Hirten, Str. 1'),
  ],
};

// 4) Bibelwissen – quer durch die Bibel
const bibelwissen = {
  id: 'cat_bibelwissen', name: 'Bibelwissen', color: '#0070C0',
  description: 'Quer durch die ganze Bibel – Personen und Geschichten, die nicht jeder sofort weiß.',
  questions: [
    std(100, 'Wie hieß der Schwiegervater von Mose, dessen Schafe Mose hütete?', 'Jitro (auch Reguël genannt; Schlachter: Jethro)', '2. Mose 3,1; 2,18'),
    std(200, 'Welcher Prophet sollte auf Gottes Befehl eine Hure heiraten – als Bild für Israels Untreue?', 'Hosea (seine Frau hieß Gomer)', 'Hosea 1,2–3'),
    std(300, 'Welcher Richter war Linkshänder und tötete den dicken Moabiterkönig Eglon mit einem Dolch?', 'Ehud', 'Richter 3,15–22'),
    std(400, 'Wie hießen die drei Freunde, die Hiob in seinem Leid besuchten?', 'Elifas, Bildad und Zofar', 'Hiob 2,11',
      { notes: 'Volle Punkte für alle drei, halbe für zwei. (Elihu kommt erst später dazu und zählt nicht.)' }),
    std(500, 'Welcher König von Juda bekam von Gott noch 15 Lebensjahre geschenkt – und welches Zeichen bekam er dafür?',
      'Hiskia; der Schatten an der Sonnenuhr (Treppe des Ahas) ging zehn Stufen zurück', '2. Könige 20,1–11; Jesaja 38',
      { notes: 'Volle Punkte für König UND Zeichen. Nur Hiskia: halbe Punkte.' }),
  ],
  kidsQuestions: [
    std(100, 'Was ließ Gott über Jona wachsen, damit er Schatten hatte?', 'Eine Staude (Rizinus)', 'Jona 4,6'),
    std(200, 'Wie viele steinerne Tafeln bekam Mose mit den Geboten?', 'Zwei', '2. Mose 31,18'),
  ],
};

// 5) Wer bin ich? – Hinweise werden nacheinander aufgedeckt
const werbinich = {
  id: 'cat_werbinich', name: 'Wer bin ich?', color: '#B8860B',
  description: 'Eine Person aus der Bibel erzählt von sich – mit jedem Hinweis wird es leichter.',
  questions: [
    reveal(100, 'Wer bin ich?', [
      'Ich gehörte zum Stamm Juda.',
      'Ich war einer der zwölf Kundschafter.',
      'Mit Josua sagte ich: Wir können das Land einnehmen!',
      'Mit 85 Jahren war ich noch so stark wie mit 40.',
      'Ich bat um das Bergland von Hebron.',
    ], 'Kaleb', '4. Mose 13–14; Josua 14,6–14'),
    reveal(200, 'Wer bin ich?', [
      'Ich stamme aus Lystra.',
      'Meine Mutter war Jüdin, mein Vater Grieche.',
      'Meine Großmutter hieß Lois, meine Mutter Eunike.',
      'Paulus nannte mich sein rechtes Kind im Glauben.',
      'Zwei Briefe der Bibel tragen meinen Namen.',
    ], 'Timotheus', 'Apostelgeschichte 16,1; 2. Timotheus 1,5; 1. Timotheus 1,2'),
    reveal(300, 'Wer bin ich?', [
      'Ich war Mundschenk eines persischen Königs.',
      'Ich war traurig, weil die Mauern Jerusalems zerstört waren.',
      'Der König ließ mich nach Jerusalem ziehen.',
      'Beim Bauen hielten wir mit einer Hand die Waffe.',
      'Die Mauer wurde in 52 Tagen fertig.',
    ], 'Nehemia', 'Nehemia 1–6'),
    reveal(400, 'Wer bin ich?', [
      'Ich war eine kluge und schöne Frau.',
      'Mein Mann war reich, aber hart und boshaft.',
      'Ich brachte David Brot, Wein, Schafe und Feigenkuchen.',
      'Ich hielt David davon ab, Blut zu vergießen.',
      'Mein Mann hieß Nabal; nach seinem Tod heiratete ich David.',
    ], 'Abigail', '1. Samuel 25'),
    reveal(500, 'Wer bin ich?', [
      'Ich regierte 31 Jahre in Jerusalem.',
      'Ich wurde mit acht Jahren König.',
      'In meiner Zeit wurde im Tempel das Gesetzbuch gefunden.',
      'Die Prophetin Hulda wurde befragt.',
      'Ich ließ ein Passa feiern wie seit der Zeit der Richter nicht mehr.',
    ], 'König Josia', '2. Könige 22–23'),
  ],
  kidsQuestions: [
    reveal(100, 'Wer bin ich?', [
      'Ich holte Wasser am Brunnen.',
      'Ich gab einem fremden Knecht und seinen Kamelen zu trinken.',
      'Ich bekam goldenen Schmuck geschenkt.',
      'Ich heiratete Isaak.',
      'Ich bekam Zwillinge: Esau und Jakob.',
    ], 'Rebekka', '1. Mose 24–25'),
    reveal(200, 'Wer bin ich?', [
      'Meine Mutter betete lange um mich.',
      'Ich wuchs beim Priester Eli auf.',
      'Nachts hörte ich, wie jemand meinen Namen rief.',
      'Ich sagte: „Rede, Herr, denn dein Knecht hört.“',
      'Später salbte ich Saul und David zu Königen.',
    ], 'Samuel', '1. Samuel 1–3; 10; 16'),
  ],
};

// 6) Emojis – Geschichten quer durch die Bibel
const emojis = {
  id: 'cat_emoji', name: 'Emojis', color: '#1F1F1F',
  description: 'Eine biblische Geschichte in Emojis – erkennt ihr sie?',
  questions: [
    emoji(100, ['🧱🧱🧱', '⬆️⬆️', '☁️', '👑🙋', '🗣️❓', '🌍'], 'Der Turmbau zu Babel', '1. Mose 11,1–9'),
    emoji(200, ['🌙', '🎣', '0️⃣🐟', '🧔⛵', '🗣️➡️🌊', '🐟🐟🐟🐟', '🕸️💥'],
      'Der reiche Fischzug des Petrus', 'Lukas 5,1–11'),
    emoji(300, ['👨‍🌾', '🌱', '🛤️🐦', '🪨☀️', '🌵', '🌾💯'], 'Das Gleichnis vom Sämann', 'Matthäus 13,1–23'),
    emoji(400, ['🧔🧔', '⛓️', '🌙🎶', '🌍💥', '🚪🔓', '🗡️😱', '💧'],
      'Paulus und Silas im Gefängnis in Philippi (der Kerkermeister wird getauft)', 'Apostelgeschichte 16,22–34'),
    emoji(500, ['🏜️', '😤', '🐍🐍', '🤒', '🔨🐍', '🪵', '👀➡️❤️'],
      'Die eherne (bronzene) Schlange in der Wüste', '4. Mose 21,4–9; Johannes 3,14'),
  ],
  kidsQuestions: [
    emoji(100, ['💯🐑', '1️⃣❓', '🔦⛰️', '🐑', '🤗', '🎉'], 'Das verlorene Schaf', 'Lukas 15,3–7'),
    emoji(200, ['👨‍👩‍👧‍👦', '🚶', '🙅', '😠', '🤗👶', '🙌'], 'Jesus segnet die Kinder', 'Markus 10,13–16'),
  ],
};

// 7) Schätzen – alle Teams schreiben eine Zahl auf, wer am nächsten dran ist, gewinnt.
// Wie in der eigenen Vorlage (Bibelquiz 2025): Zahlen, die man nicht auswendig weiß, sondern wirklich schätzen muss.
const schaetzen = {
  id: 'cat_schaetzen', name: 'Schätzen', color: '#E02020', answerMode: 'all',
  description: 'Keiner weiß es genau – alle Teams schätzen, und wer am nächsten dran liegt, holt die Punkte.',
  questions: [
    est(100, 'Wie viele Verse hat das längste Kapitel der Bibel, Psalm 119?', '176 Verse', 'Psalm 119',
      { notes: '22 Abschnitte (einer pro hebräischem Buchstaben) zu je 8 Versen.' }),
    est(200, 'Wie viele Generationen zählt Matthäus im Stammbaum Jesu von Abraham bis Christus?', '42 Generationen (3 × 14)', 'Matthäus 1,17'),
    est(300, 'Wie viele Jahre liegen ungefähr zwischen dem letzten Propheten des Alten Testaments (Maleachi) und der Geburt Jesu?', 'Etwa 400 Jahre',
      'Maleachi ca. 430 v. Chr.', { notes: 'Die „400 stillen Jahre“ – Maleachi wirkte um 450–430 v. Chr.' }),
    est(400, 'Wie viele Kapitel hat die ganze Bibel?', '1189 Kapitel', '929 im Alten, 260 im Neuen Testament'),
    est(500, 'Wie viele Verse hat die ganze Bibel?', 'Etwa 31.100 Verse', '',
      { notes: 'Je nach Übersetzung/Verszählung leicht unterschiedlich (z. B. 31.102 in der King-James-Zählung). Wer am nächsten dran ist, gewinnt.' }),
  ],
  kidsQuestions: [
    est(100, 'Wie oft kommt das Wort „Weihnachten“ in der Bibel vor?', 'Kein einziges Mal!', '',
      { estimate: { value: 0 }, notes: 'Trickfrage: Die Geburt Jesu steht in der Bibel (Lukas 2, Matthäus 1–2), das Wort „Weihnachten“ aber nicht.' }),
    est(200, 'Wie viele Kilometer ist es ungefähr von Nazareth nach Bethlehem – den Weg, den Maria und Josef gingen?', 'Etwa 150 km',
      'Lukas 2,4–5', { notes: 'Luftlinie ca. 110 km; auf den damaligen Wegen etwa 150 km – mehrere Tage zu Fuß.' }),
  ],
};

// ---------------------------------------------------------------- Blitzrunde

const BLITZ = [
  ['Erstes Buch der Bibel?', '1. Mose (Genesis)'],
  ['Letztes Buch der Bibel?', 'Offenbarung'],
  ['Wer baute die Arche?', 'Noah'],
  ['Wie viele Jünger berief Jesus?', '12'],
  ['Wo wurde Jesus geboren?', 'Bethlehem'],
  ['Wie hieß die Mutter von Jesus?', 'Maria'],
  ['In welchem Fluss wurde Jesus getauft?', 'Jordan'],
  ['Wer taufte Jesus?', 'Johannes der Täufer'],
  ['Wie viele Gebote gab Gott am Sinai?', '10'],
  ['Wer verriet Jesus?', 'Judas Iskariot'],
  ['Wie hieß der erste Mensch?', 'Adam'],
  ['Wie hieß die erste Frau?', 'Eva'],
  ['Wessen Kraft lag in seinen Haaren?', 'Simson'],
  ['Wer besiegte Goliath?', 'David'],
  ['Wer wurde in die Löwengrube geworfen?', 'Daniel'],
  ['Wer wurde von einem großen Fisch verschluckt?', 'Jona'],
  ['Wie viele Tage war Jona im Fisch?', '3 Tage und 3 Nächte'],
  ['Wer führte Israel aus Ägypten?', 'Mose'],
  ['Wie hieß der Bruder von Mose?', 'Aaron'],
  ['Wie hieß die Schwester von Mose?', 'Mirjam'],
  ['Wer war der erste König Israels?', 'Saul'],
  ['Welcher König bat Gott um Weisheit?', 'Salomo'],
  ['Wer baute den ersten Tempel in Jerusalem?', 'Salomo'],
  ['Wer wurde von seinen Brüdern verkauft?', 'Josef'],
  ['Wie hieß Josefs Vater?', 'Jakob'],
  ['Wie hieß Abrahams Frau?', 'Sara'],
  ['Wie hieß Abrahams Sohn der Verheißung?', 'Isaak'],
  ['Wie hieß Jakobs Zwillingsbruder?', 'Esau'],
  ['Wofür verkaufte Esau sein Erstgeburtsrecht?', 'Ein Linsengericht'],
  ['Wer tötete Abel?', 'Kain'],
  ['Was schuf Gott am ersten Tag?', 'Das Licht'],
  ['An welchem Tag ruhte Gott?', 'Am siebten Tag'],
  ['Wie viele Tage regnete es bei der Sintflut?', '40 Tage und 40 Nächte'],
  ['Was setzte Gott als Zeichen des Bundes in die Wolken?', 'Den Regenbogen'],
  ['Welcher Vogel brachte Noah ein Ölblatt?', 'Eine Taube'],
  ['Welcher Prophet betete auf dem Karmel um Feuer vom Himmel?', 'Elia'],
  ['Wer fuhr in einem feurigen Wagen zum Himmel?', 'Elia'],
  ['Wer war Elias Nachfolger?', 'Elisa'],
  ['Welches Tier redete mit Bileam?', 'Seine Eselin'],
  ['Welche Mauern fielen nach dem Posaunenblasen?', 'Die Mauern von Jericho'],
  ['Wer war der Nachfolger von Mose?', 'Josua'],
  ['Wie oft zog Israel am siebten Tag um Jericho?', '7-mal'],
  ['Wer versteckte die Kundschafter in Jericho?', 'Rahab'],
  ['Wer sagte: „Wo du hingehst, da will ich auch hingehen“?', 'Rut'],
  ['Wen heiratete Rut?', 'Boas'],
  ['Welche Königin setzte sich beim König für ihr Volk ein?', 'Ester'],
  ['Wie hieß Esters Vetter und Pflegevater?', 'Mordechai'],
  ['Wie viele Psalmen gibt es?', '150'],
  ['Welcher Psalm beginnt mit „Der Herr ist mein Hirte“?', 'Psalm 23'],
  ['Welcher König schrieb viele Psalmen?', 'David'],
  ['Wie viele Bücher hat das Neue Testament?', '27'],
  ['Wie viele Bücher hat das Alte Testament?', '39'],
  ['Erstes Buch des Neuen Testaments?', 'Matthäus'],
  ['Wer schrieb die Apostelgeschichte?', 'Lukas'],
  ['Welcher Jünger verleugnete Jesus dreimal?', 'Petrus'],
  ['Welches Tier krähte, als Petrus Jesus verleugnete?', 'Ein Hahn'],
  ['Welcher Jünger wollte erst glauben, wenn er die Nägelmale sieht?', 'Thomas'],
  ['Welcher Zöllner stieg auf einen Baum, um Jesus zu sehen?', 'Zachäus'],
  ['Auf was für einen Baum stieg Zachäus?', 'Maulbeerfeigenbaum'],
  ['Was war Jesu erstes Zeichen in Kana?', 'Wasser zu Wein'],
  ['Wie viele Brote hatten die Jünger bei der Speisung der 5000?', '5'],
  ['Wie viele Fische?', '2'],
  ['Wen weckte Jesus nach vier Tagen im Grab auf?', 'Lazarus'],
  ['Wie hießen die Schwestern von Lazarus?', 'Maria und Marta'],
  ['Auf welchem Tier ritt Jesus in Jerusalem ein?', 'Auf einem Esel (Eselsfüllen)'],
  ['An welchem Tag ist Jesus auferstanden?', 'Am dritten Tag'],
  ['Wer war der römische Statthalter bei Jesu Verurteilung?', 'Pontius Pilatus'],
  ['Welcher Gefangene wurde statt Jesus freigelassen?', 'Barabbas'],
  ['Wer musste Jesu Kreuz tragen?', 'Simon von Kyrene'],
  ['Wo wurde Jesus gekreuzigt?', 'Golgatha'],
  ['In welchem Garten betete Jesus vor seiner Gefangennahme?', 'Gethsemane'],
  ['Für wie viele Silberlinge verriet Judas Jesus?', '30'],
  ['Welches Fest feierten die Jünger, als der Heilige Geist kam?', 'Pfingsten'],
  ['Wie viele Tage zeigte sich Jesus nach der Auferstehung?', '40'],
  ['Wie viele Tage fastete Jesus in der Wüste?', '40'],
  ['Wer wurde auf dem Weg nach Damaskus bekehrt?', 'Saulus (Paulus)'],
  ['Wer war der erste christliche Märtyrer?', 'Stephanus'],
  ['Woher kam der Kämmerer, den Philippus taufte?', 'Aus Äthiopien'],
  ['Wie hieß die Purpurhändlerin in Philippi?', 'Lydia'],
  ['Wer begleitete Paulus auf der ersten Missionsreise?', 'Barnabas'],
  ['Welcher Sohn verprasste sein Erbe in der Fremde?', 'Der verlorene Sohn'],
  ['Wer half dem Mann, der unter die Räuber fiel?', 'Der barmherzige Samariter'],
  ['Wie viele Jungfrauen gibt es im Gleichnis?', '10'],
  ['Wie viele davon waren klug?', '5'],
  ['Welches Gebet lehrte Jesus seine Jünger?', 'Das Vaterunser'],
  ['Wer ging Jesus auf dem Wasser entgegen?', 'Petrus'],
  ['Was war Petrus von Beruf?', 'Fischer'],
  ['Was war Matthäus von Beruf?', 'Zöllner'],
  ['Was war Lukas von Beruf?', 'Arzt'],
  ['Welches Handwerk hatte Paulus?', 'Zeltmacher'],
  ['Was war Josef, der Mann Marias, von Beruf?', 'Zimmermann'],
  ['Wer wurde zur Salzsäule?', 'Lots Frau'],
  ['Welche zwei Städte vernichtete Gott mit Feuer und Schwefel?', 'Sodom und Gomorra'],
  ['Durch welches Meer zog Israel trockenen Fußes?', 'Das Schilfmeer (Rote Meer)'],
  ['Was aß Israel in der Wüste?', 'Manna (und Wachteln)'],
  ['Wie viele Jahre war Israel in der Wüste?', '40'],
  ['Auf welchem Berg bekam Mose die Gebote?', 'Sinai'],
  ['Welches Tier machte Aaron aus Gold?', 'Ein Kalb'],
  ['Aus welchem Busch redete Gott mit Mose?', 'Aus dem brennenden Dornbusch'],
  ['Wie viele Plagen kamen über Ägypten?', '10'],
  ['Was war die letzte Plage?', 'Der Tod der Erstgeburt'],
  ['Welches Fest erinnert an den Auszug aus Ägypten?', 'Passa'],
  ['Wie viele Stämme hatte Israel?', '12'],
  ['Wie hieß Jakobs jüngster Sohn?', 'Benjamin'],
  ['Welche Frau liebte Jakob am meisten?', 'Rahel'],
  ['Welchen neuen Namen bekam Jakob?', 'Israel'],
  ['Was sah Jakob im Traum in Bethel?', 'Eine Himmelsleiter'],
  ['Wie hieß Abraham vorher?', 'Abram'],
  ['Wen sollte Abraham auf dem Berg opfern?', 'Isaak'],
  ['Was opferte Abraham stattdessen?', 'Einen Widder'],
  ['Wer deutete die Träume des Pharao?', 'Josef'],
  ['Wie viele fette Kühe sah der Pharao im Traum?', '7'],
  ['Wie hieß Davids Vater?', 'Isai'],
  ['Was war David, bevor er König wurde?', 'Hirte'],
  ['Wer war Davids bester Freund?', 'Jonatan'],
  ['Wer verriet Simson an die Philister?', 'Delila'],
  ['Womit besiegte David Goliath?', 'Mit Schleuder und Stein'],
  ['Wie viele glatte Steine nahm David aus dem Bach?', '5'],
  ['Welcher König ließ drei Männer in den Feuerofen werfen?', 'Nebukadnezar'],
  ['Wie viele Männer sah der König im Feuerofen umhergehen?', '4'],
  ['Bei welchem König erschien die Schrift an der Wand?', 'Belsazar'],
  ['In welche Stadt sollte Jona gehen?', 'Ninive'],
  ['Wohin wollte Jona fliehen?', 'Nach Tarsis'],
  ['Was aß Johannes der Täufer?', 'Heuschrecken und wilden Honig'],
  ['Welcher Engel erschien Maria?', 'Gabriel'],
  ['Welcher König wollte das Jesuskind töten?', 'Herodes'],
  ['In welches Land floh Josef mit Maria und Jesus?', 'Ägypten'],
  ['In welcher Stadt wuchs Jesus auf?', 'Nazareth'],
  ['Wie alt war Jesus, als er im Tempel zurückblieb?', '12'],
  ['Wer kam nachts zu Jesus und hörte: „Du musst von neuem geboren werden“?', 'Nikodemus'],
  ['Aus welchem Volk war die Frau am Jakobsbrunnen?', 'Samariterin'],
  ['Wie viele Männer trugen den Gelähmten zu Jesus?', '4'],
  ['Wie hieß der blinde Bettler bei Jericho?', 'Bartimäus'],
  ['Wie viele Aussätzige heilte Jesus, von denen nur einer dankte?', '10'],
  ['Wie viele Körbe blieben bei der Speisung der 5000 übrig?', '12'],
  ['Wie heißt die große Predigt Jesu in Matthäus 5–7?', 'Bergpredigt'],
  ['„Ihr seid das … der Erde.“', 'Salz'],
  ['„Ihr seid das … der Welt.“', 'Licht'],
  ['Der kluge Mann baute sein Haus auf Fels – der törichte auf …?', 'Sand'],
  ['Wer wurde anstelle von Judas Apostel?', 'Matthias'],
  ['In welchem Kapitel steht das „Hohelied der Liebe“?', '1. Korinther 13'],
  ['Was ist die erste Frucht des Geistes in Galater 5?', 'Liebe'],
  ['Welche Stadt nennt man die Stadt Davids (im AT)?', 'Jerusalem (Zion)'],
  ['Was bedeutet „Golgatha“?', 'Schädelstätte'],
  ['Wie hieß der Vater von Jakobus und Johannes?', 'Zebedäus'],
  ['Wie hieß der Bruder von Petrus?', 'Andreas'],
  ['Wie hieß Petrus ursprünglich?', 'Simon'],
  ['Wen weckte Petrus in Joppe von den Toten auf?', 'Tabita'],
  ['Wer fiel während der Predigt des Paulus aus dem Fenster?', 'Eutychus'],
  ['Auf welcher Insel erlitt Paulus Schiffbruch?', 'Malta'],
  ['Was biss Paulus auf Malta in die Hand?', 'Eine Schlange (Otter)'],
  ['Wer schrieb die Offenbarung?', 'Johannes'],
  ['Auf welcher Insel bekam Johannes die Offenbarung?', 'Patmos'],
  ['„Ich bin das A und das O, das Alpha und das …“', 'Omega'],
  ['An wie viele Gemeinden gehen die Sendschreiben der Offenbarung?', '7'],
  ['In welchem Garten lebten Adam und Eva?', 'Eden'],
  ['Welches Tier verführte Eva?', 'Die Schlange'],
  ['Wie viele Menschen waren in der Arche?', '8'],
  ['Wer wurde 969 Jahre alt?', 'Methusalah (Metuschelach)'],
  ['Welcher Prophet sah ein Feld voller Totengebeine?', 'Hesekiel'],
  ['Welcher König warf seinen Speer nach David?', 'Saul'],
  ['Wer war Salomos Vater?', 'David'],
  ['Welche Königin besuchte Salomo?', 'Die Königin von Saba'],
  ['Unter welchem König kam Daniel in die Löwengrube?', 'Darius'],
  ['Wer wurde von Raben mit Brot und Fleisch versorgt?', 'Elia'],
  ['Welcher syrische Feldhauptmann wurde im Jordan vom Aussatz rein?', 'Naaman'],
  ['Wie oft tauchte Naaman im Jordan unter?', '7-mal'],
  ['Mit wie vielen Männern besiegte Gideon die Midianiter?', '300'],
  ['Was legte Gideon als Zeichen auf die Tenne?', 'Ein Fell (Wolle)'],
  ['Welche Prophetin richtete Israel unter einer Palme?', 'Debora'],
  ['Was fand Simson im Kadaver des Löwen?', 'Einen Bienenschwarm mit Honig'],
  ['Wer schlief im Boot, als der Sturm kam?', 'Jesus'],
  ['Wie viele Tage lag Lazarus im Grab?', '4'],
  ['Welche zwei erschienen bei der Verklärung mit Jesus?', 'Mose und Elia'],
  ['Wer sah den Auferstandenen laut Johannes als Erste am Grab?', 'Maria Magdalena'],
  ['Wie viele Jünger gingen nach Emmaus?', '2'],
  ['Woran erkannten die Emmausjünger Jesus?', 'Am Brotbrechen'],
  ['„Ich bin der gute …“', 'Hirte'],
  ['„Ich bin der Weg und die Wahrheit und das …“', 'Leben'],
  ['„Ich bin das Brot des …“', 'Lebens'],
  ['„Ich bin der Weinstock, ihr seid die …“', 'Reben'],
  ['„Also hat Gott die Welt geliebt …“ – welche Bibelstelle?', 'Johannes 3,16'],
  ['Wie viele Bücher hat die Bibel insgesamt?', '66'],
  ['Welcher Jünger war Zöllner, bevor Jesus ihn berief?', 'Matthäus (Levi)'],
  ['Wer wurde vom Engel aus dem Gefängnis befreit, während die Gemeinde betete?', 'Petrus'],
  ['Wer schnitt dem Knecht des Hohenpriesters ein Ohr ab?', 'Petrus'],
  ['Wie hieß der Knecht, dem das Ohr abgeschlagen wurde?', 'Malchus'],
  ['Wer war Hoherpriester beim Prozess gegen Jesus?', 'Kaiphas'],
  ['Wer begrub Jesus in seinem eigenen Grab?', 'Josef von Arimathäa'],
  ['Welche Farbe hatte das Pferd des ersten Reiters in Offenbarung 6?', 'Weiß'],
  ['Wie viele Söhne hatte Noah?', '3 (Sem, Ham und Jafet)'],
  ['Wie heißt das zweite Buch der Bibel?', '2. Mose (Exodus)'],
  ['Welches Buch steht zwischen dem Johannesevangelium und dem Römerbrief?', 'Apostelgeschichte'],
  ['Wie viele Evangelien gibt es?', '4'],
  ['Wie hieß der Vater von Johannes dem Täufer?', 'Zacharias'],
  ['Wie hieß die Mutter von Johannes dem Täufer?', 'Elisabeth'],
  ['In welchem Dorf wohnten Maria, Marta und Lazarus?', 'Betanien'],
  ['Welcher Apostel schrieb die meisten Briefe im Neuen Testament?', 'Paulus'],
  ['In welcher Sprache ist das Alte Testament größtenteils geschrieben?', 'Hebräisch'],
  ['Wer war der älteste Sohn Jakobs?', 'Ruben'],
];

const KIDS_BLITZ_A = [
  ['Wie hieß der Mann von Maria?', 'Josef'],
  ['Was hüteten die Hirten auf dem Feld?', 'Schafe (ihre Herde)'],
  ['Was schuf Gott am vierten Tag?', 'Sonne, Mond und Sterne'],
  ['Welchen Vogel ließ Noah als Ersten aus der Arche fliegen?', 'Einen Raben'],
  ['Worin wurde der kleine Mose auf dem Nil versteckt?', 'In einem Kästchen (Körbchen) aus Rohr'],
  ['Wer fand den kleinen Mose im Schilf?', 'Die Tochter des Pharao'],
  ['Was wurde aus Aarons Stab vor dem Pharao?', 'Eine Schlange'],
  ['Welcher Fluss wurde bei der ersten Plage zu Blut?', 'Der Nil'],
  ['Welche Tiere kamen bei der zweiten Plage?', 'Frösche'],
  ['Was fiel bei der siebten Plage vom Himmel?', 'Hagel'],
  ['Wie viele Brüder hatte Josef?', '11'],
  ['Was schenkte Jakob seinem Sohn Josef?', 'Einen bunten Rock'],
  ['Wie hieß der dritte Sohn von Adam und Eva?', 'Set'],
  ['Welcher besondere Baum stand mitten im Garten Eden?', 'Der Baum des Lebens (und der Baum der Erkenntnis)'],
  ['Welches Instrument spielte David für König Saul?', 'Harfe (Laute)'],
  ['Wie lautet das erste Gebot?', '„Du sollst keine anderen Götter haben neben mir.“'],
  ['Welches Gebot spricht von Vater und Mutter?', '„Du sollst deinen Vater und deine Mutter ehren.“'],
  ['Wer sagte zu Gott: „Hier bin ich, sende mich!“?', 'Jesaja'],
  ['Woraus war das Kleid von Johannes dem Täufer?', 'Aus Kamelhaar'],
  ['Was steht in Offenbarung 21: Was wird es im Himmel nicht mehr geben?', 'Tod, Leid, Geschrei und Schmerz (Tränen)'],
];

const KIDS_BLITZ_B = [
  ['Welches winzige Korn wird im Gleichnis zu einem großen Baum?', 'Ein Senfkorn'],
  ['Welche Frau berührte heimlich das Gewand Jesu und wurde gesund?', 'Die Frau mit dem Blutfluss'],
  ['Wessen Tochter weckte Jesus mit „Talita kum“ auf?', 'Die Tochter des Jaïrus'],
  ['Was sollte Petrus fangen, um Geld für die Steuer zu finden?', 'Einen Fisch'],
  ['Was fand Petrus im Maul des Fisches?', 'Eine Münze (Silberstück)'],
  ['Womit machte Jesus einen Brei für die Augen des Blindgeborenen?', 'Mit Speichel und Erde'],
  ['Was riefen die Leute beim Einzug in Jerusalem?', '„Hosianna!“'],
  ['Wer schlief im Garten Gethsemane ein, statt zu beten?', 'Die Jünger (Petrus, Jakobus, Johannes)'],
  ['Wie viele Männer wurden mit Jesus gekreuzigt?', '2'],
  ['Was zerriss im Tempel, als Jesus starb?', 'Der Vorhang'],
  ['Wer wälzte am Ostermorgen den Stein vom Grab?', 'Ein Engel'],
  ['Wie viele Engel sah Maria Magdalena im Grab sitzen?', '2'],
  ['An welchem Fest feiern wir die Auferstehung Jesu?', 'Ostern'],
  ['Von welchem Berg aus fuhr Jesus in den Himmel auf?', 'Vom Ölberg'],
  ['Was erschien an Pfingsten auf den Köpfen der Jünger?', 'Zungen wie von Feuer'],
  ['Was gab Petrus dem Gelähmten an der Tempeltür statt Geld?', 'Heilung im Namen Jesu („Steh auf und geh umher!“)'],
  ['Wie floh Paulus aus Damaskus?', 'In einem Korb über die Stadtmauer'],
  ['Was bedeutet das Wort „Evangelium“?', 'Gute Nachricht (Frohe Botschaft)'],
  ['Wie heißt der zweite Teil der Bibel?', 'Das Neue Testament'],
  ['Wer hat die Welt erschaffen?', 'Gott'],
];

// Duplikate prüfen
const seen = new Set();
for (const [q] of BLITZ) {
  if (seen.has(q)) throw new Error('Doppelt: ' + q);
  seen.add(q);
}
if (BLITZ.length !== 200) throw new Error(`Blitz hat ${BLITZ.length} statt 200 Fragen`);

const blitzCat = {
  id: 'cat_blitz', name: 'Blitzrunde', color: '#6B6B6B',
  description: 'Ein Team, ein Countdown, viele schnelle Fragen – jede richtige Antwort zählt.',
  questions: [0, 1, 2, 3, 4].map((i) => blitz(`⚡ ${i + 1}`, BLITZ.slice(i * 40, i * 40 + 40))),
  kidsQuestions: [blitz('⚡ K1', KIDS_BLITZ_A), blitz('⚡ K2', KIDS_BLITZ_B)],
};

const quiz = {
  format: 'bibelquiz',
  version: 1,
  id: 'quiz_weihnachten',
  title: 'Weihnachtsquiz',
  // Bei jeder inhaltlichen Änderung erhöhen: Dann wird das Quiz bei allen aktualisiert,
  // die es noch nicht selbst bearbeitet haben.
  templateVersion: 11,
  createdAt: '2026-12-09T00:00:00.000Z',
  updatedAt: '2026-12-09T00:00:00.000Z',
  settings: { blitzSeconds: 45, sounds: { start: 'media/start.wav', stop: 'media/stop.wav' } },
  categories: [weihnachten, welchesLied, liedErgaenzen, bibelwissen, werbinich, emojis, schaetzen, blitzCat],
};

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(quiz, null, 2) + '\n');
console.log('geschrieben:', out, '– Blitz:', BLITZ.length, '+', KIDS_BLITZ_A.length + KIDS_BLITZ_B.length, 'Kinder');
