// Fragen für die Themen-Kategorien (Entwurf „Neue Quiz-Kategorien“, freigegeben am 14.12.2026) – von Hand gepflegt.
//
// MEHR FRAGEN FÜR EINE KATEGORIE: einfach im passenden Abschnitt unten weitere Zeilen anhängen
// (gleiches Muster wie die Zeilen darüber). Danach npm test laufen lassen.
// Die Kategorie-Arten (Name, Farbe, Erklärung) stehen in KINDS in index.js.
//
// Aufbau einer Zeile:  helfer('art', 'themen', schwierigkeit 1–5, …)
//  - art     Kategorie aus KINDS (z. B. 'zitate', 'tiere')
//  - themen  Themen-IDs aus TOPICS, durch Leerzeichen getrennt (für „Quiz nach Thema“)
// Zitate und Versanfänge im Wortlaut der eingebauten Lutherbibel 1912 („daß“, „Weib“ …).

let n = 0;
const entry = (kind, tags, level, q) => ({ id: `kat/${kind}/${++n}`, kind, level, tags: tags.split(/\s+/), q });

const std = (kind, tags, level, prompt, answer, reference, more = {}) =>
  entry(kind, tags, level, { type: 'standard', prompt, answer, reference, othersCanAnswer: true, ...more });
const est = (kind, tags, level, prompt, answer, value, reference, more = {}) =>
  entry(kind, tags, level, { type: 'estimate', prompt, answer, reference, estimate: { value }, ...more });
const emoji = (kind, tags, level, hints, answer, reference) =>
  entry(kind, tags, level, { type: 'emoji', prompt: 'Welches Gleichnis ist das?', hints, answer, reference, othersCanAnswer: true });
const reveal = (kind, tags, level, prompt, hints, answer, reference) =>
  entry(kind, tags, level, { type: 'reveal', prompt, hints, answer, reference, othersCanAnswer: true });
/** Entweder-Oder: die erste Möglichkeit ist die richtige – beim Erzeugen werden die Möglichkeiten gemischt. */
const choice = (kind, tags, level, prompt, options, answer, reference) =>
  entry(kind, tags, level, { type: 'choice', prompt, answer, reference, choice: { options, correct: 0 } });
const blitz = (kind, tags, level, items) =>
  entry(kind, tags, level, { type: 'blitz', blitz: { seconds: null, pointsPerCorrect: 50, items: items.map(([q, a]) => ({ q, a })) } });
/** Ohrwurm: die Tondatei lädt man im Editor hoch (Lizenz der Gemeinde); bis dahin meldet die Prüfliste „Audiodatei fehlt“. */
const song = (kind, tags, level, answer, bonusAnswer, reference) =>
  entry(kind, tags, level, {
    type: 'audio', prompt: 'Welches Lied ist das?', answer, reference, othersCanAnswer: true,
    audio: { file: null, start: 0, stages: [2, 4, 10] },
    bonus: { points: 50, question: 'Auf welchem Bibelvers beruht das Lied?', answer: bonusAnswer },
    notes: 'Tondatei (kurzer Ausschnitt) im Editor hochladen.',
  });

export default [
  // ---------------------------------------------------------------- Wer sagte das?
  std('zitate', 'schoepfung', 1, '„Soll ich meines Bruders Hüter sein?“', 'Kain', '1. Mose 4,9'),
  std('zitate', 'richter frauen', 2, '„Wo du hin gehst, da will ich auch hin gehen.“', 'Ruth', 'Ruth 1,16'),
  std('zitate', 'koenige', 3, '„Rede, denn dein Knecht hört.“', 'Samuel', '1. Samuel 3,10'),
  std('zitate', 'ostern', 4, '„Was ist Wahrheit?“', 'Pilatus', 'Johannes 18,38'),
  std('zitate', 'paulus', 5, '„Es fehlt nicht viel, du überredest mich, daß ich ein Christ würde.“', 'König Agrippa', 'Apostelgeschichte 26,28'),
  std('zitate', 'propheten', 2, '„Hier bin ich; sende mich!“', 'Jesaja', 'Jesaja 6,8'),
  std('zitate', 'jesus wunder', 4, '„Herr, ich bin nicht wert, daß du unter mein Dach gehest.“', 'Der Hauptmann von Kapernaum', 'Matthäus 8,5–8'),
  std('zitate', 'ostern', 3, '„Mein HERR und mein Gott!“', 'Thomas', 'Johannes 20,28'),

  // ---------------------------------------------------------------- Vers ergänzen
  std('verse', 'bibelkunde', 1, '„Der HERR ist mein Hirte; …“', '„mir wird nichts mangeln.“', 'Psalm 23,1'),
  std('verse', 'bibelkunde jesus', 2, '„Also hat Gott die Welt geliebt, daß er …“', '„seinen eingeborenen Sohn gab“', 'Johannes 3,16'),
  std('verse', 'bibelkunde', 3, '„Dein Wort ist meines Fußes Leuchte und …“', '„ein Licht auf meinem Wege.“', 'Psalm 119,105'),
  std('verse', 'bibelkunde paulus', 4, '„Nun aber bleibt Glaube, Hoffnung, Liebe, diese drei; aber …“', '„die Liebe ist die größte unter ihnen.“', '1. Korinther 13,13'),
  std('verse', 'bibelkunde paulus', 5, '„Seid niemand nichts schuldig, als …“', '„daß ihr euch untereinander liebt“', 'Römer 13,8'),
  std('verse', 'bibelkunde propheten', 3, '„Fürchte dich nicht, denn ich habe dich erlöst; …“', '„ich habe dich bei deinem Namen gerufen; du bist mein.“', 'Jesaja 43,1'),
  std('verse', 'bibelkunde jesus', 2, '„Kommet her zu mir alle, die ihr mühselig und beladen seid; …“', '„ich will euch erquicken.“', 'Matthäus 11,28'),
  std('verse', 'bibelkunde jesus', 4, '„Ich bin der Weg und …“', '„die Wahrheit und das Leben; niemand kommt zum Vater denn durch mich.“', 'Johannes 14,6'),

  // ---------------------------------------------------------------- Neue Namen
  std('namen', 'paulus', 1, 'Wie hieß der Apostel Paulus vorher?', 'Saulus', 'Apostelgeschichte 13,9'),
  std('namen', 'vaeter', 2, 'Welchen neuen Namen bekam Abram?', 'Abraham', '1. Mose 17,5'),
  std('namen', 'vaeter', 3, 'Welchen Namen bekam Jakob nach dem Kampf am Jabbok?', 'Israel', '1. Mose 32,29'),
  std('namen', 'jesus', 4, 'Welchen Namen gab Jesus Simon, dem Sohn des Jona?', 'Kephas (Fels), also Petrus', 'Johannes 1,42'),
  std('namen', 'propheten', 5, 'Welchen babylonischen Namen bekam Daniel?', 'Beltsazar', 'Daniel 1,7'),
  std('namen', 'vaeter frauen', 2, 'Welchen neuen Namen bekam Sarai?', 'Sara', '1. Mose 17,15'),
  std('namen', 'mose richter', 4, 'Welchen Namen gab Mose seinem Diener Hosea, dem Sohn Nuns?', 'Josua', '4. Mose 13,16'),
  std('namen', 'richter frauen', 5, 'Welchen Namen wollte Noomi nach ihrer Rückkehr nach Bethlehem tragen?', 'Mara („die Bittere“)', 'Ruth 1,20'),

  // ---------------------------------------------------------------- Orte der Bibel
  reveal('orte', 'weihnachten', 1, 'Welcher Ort ist gesucht?',
    ['Stadt Davids', 'Joseph und Maria reisen dorthin', 'eine Krippe'], 'Bethlehem', 'Lukas 2,4–7'),
  reveal('orte', 'richter', 2, 'Welcher Ort ist gesucht?',
    ['Sieben Tage um die Stadt', 'Posaunen', 'die Mauern fallen'], 'Jericho', 'Josua 6,20'),
  reveal('orte', 'ostern', 3, 'Welcher Ort ist gesucht?',
    ['Zwei Jünger unterwegs', 'sechzig Feldwegs von Jerusalem', 'beim Brotbrechen erkannt'], 'Emmaus', 'Lukas 24,13–31'),
  reveal('orte', 'propheten', 4, 'Welcher Ort ist gesucht?',
    ['Ein Berg', '450 Propheten Baals', 'Feuer vom Himmel'], 'Karmel', '1. Könige 18,19–38'),
  reveal('orte', 'paulus bibelkunde', 5, 'Welcher Ort ist gesucht?',
    ['Eine Insel', 'Johannes in der Verbannung', 'hier schrieb er die Offenbarung'], 'Patmos', 'Offenbarung 1,9'),
  reveal('orte', 'schoepfung', 1, 'Welcher Ort ist gesucht?',
    ['Vier Flüsse entspringen hier', 'Adam und Eva wohnten hier', 'Cherubim bewachen den Weg zum Baum des Lebens'], 'Eden (der Garten Eden)', '1. Mose 2,8–14; 3,24'),
  reveal('orte', 'schoepfung', 2, 'Welcher Ort ist gesucht?',
    ['Eine Stadt mit einem Turm bis an den Himmel', 'Gott verwirrte die Sprache', 'die Menschen wurden zerstreut'], 'Babel', '1. Mose 11,4–9'),
  reveal('orte', 'jesus wunder', 4, 'Welcher Ort ist gesucht?',
    ['Ein Teich mit fünf Hallen', 'ein Kranker wartete 38 Jahre', '„Stehe auf, nimm dein Bett und gehe hin!“'], 'Bethesda', 'Johannes 5,2–9'),

  // ---------------------------------------------------------------- Frauen der Bibel
  reveal('frauenraten', 'weihnachten frauen', 1, 'Wer bin ich?',
    ['Ich lebte in Nazareth', 'der Engel Gabriel besuchte mich', 'mein Sohn wurde in Bethlehem geboren'], 'Maria', 'Lukas 1,26–27'),
  reveal('frauenraten', 'richter frauen', 2, 'Wer bin ich?',
    ['Ich wohnte in der Mauer von Jericho', 'ich versteckte zwei Kundschafter', 'ein rotes Seil rettete meine Familie'], 'Rahab', 'Josua 2,1.15.18'),
  reveal('frauenraten', 'richter frauen', 3, 'Wer bin ich?',
    ['Ich war Prophetin', 'ich saß unter einer Palme und sprach Recht', 'Barak zog nur mit mir in den Kampf'], 'Debora', 'Richter 4,4–8'),
  reveal('frauenraten', 'paulus frauen', 4, 'Wer bin ich?',
    ['Ich handelte mit Purpur', 'ich kam aus Thyatira', 'in Philippi ließ ich mich taufen'], 'Lydia', 'Apostelgeschichte 16,14–15'),
  reveal('frauenraten', 'koenige frauen', 5, 'Wer bin ich?',
    ['Mein Mann Nabal war hart und boshaft', 'ich brachte David Brot und Wein auf Eseln', 'später wurde ich Davids Frau'], 'Abigail', '1. Samuel 25,3.18.42'),
  reveal('frauenraten', 'vaeter frauen', 2, 'Wer bin ich?',
    ['Ich war eine ägyptische Magd', 'ich bekam einen Sohn von Abraham', 'in der Wüste zeigte mir Gott einen Wasserbrunnen'], 'Hagar', '1. Mose 16,1–15; 21,19'),
  reveal('frauenraten', 'koenige frauen', 3, 'Wer bin ich?',
    ['Mein erster Mann hieß Uria', 'König David sah mich vom Dach seines Hauses', 'mein Sohn Salomo wurde König'], 'Bathseba', '2. Samuel 11,2–3; 1. Könige 1,30'),
  reveal('frauenraten', 'propheten koenige frauen', 4, 'Wer bin ich?',
    ['Ich war die Tochter des Königs der Sidonier', 'mein Mann war König Ahab', 'Elia floh vor mir in die Wüste'], 'Isebel', '1. Könige 16,31; 19,1–3'),

  // ---------------------------------------------------------------- Wer gehört zusammen?
  std('paare', 'vaeter frauen', 1, 'Isaak und …?', 'Rebekka', '1. Mose 24,67'),
  std('paare', 'richter frauen', 2, 'Boas und …?', 'Ruth', 'Ruth 4,13'),
  std('paare', 'koenige frauen', 3, 'Elkana und …? (die Mutter Samuels)', 'Hanna', '1. Samuel 1,2'),
  std('paare', 'paulus', 4, 'Ananias und …?', 'Saphira', 'Apostelgeschichte 5,1'),
  std('paare', 'paulus frauen', 5, 'Aquila und …?', 'Priscilla', 'Apostelgeschichte 18,2'),
  std('paare', 'schoepfung', 1, 'Kain und …? (sein Bruder)', 'Abel', '1. Mose 4,2'),
  std('paare', 'vaeter frauen', 2, 'Jakob und …? (die Frau, die er am meisten liebte)', 'Rahel', '1. Mose 29,18'),
  std('paare', 'jesus frauen', 3, 'Maria und …? (ihre Schwester in Bethanien)', 'Martha', 'Lukas 10,38–39'),
  std('paare', 'vaeter frauen', 5, 'Joseph und …? (seine ägyptische Frau)', 'Asnath', '1. Mose 41,45'),

  // ---------------------------------------------------------------- Gleichnisse in Emojis
  emoji('gleichnisse', 'jesus', 1, ['🐑×99', '🐑❓', '🔍🏜️', '🤗🎉'], 'Das verlorene Schaf (Gleichnis)', 'Lukas 15,4–7'),
  emoji('gleichnisse', 'jesus', 2, ['🧑‍🌾🌱', '🛤️🐦', '🪨☀️', '🌵', '🌾×100'], 'Vom Säemann', 'Matthäus 13,3–8'),
  emoji('gleichnisse', 'jesus', 3, ['👦💰', '🍾🎉', '🐷', '🏃‍♂️🏠', '🤗💍'], 'Der verlorene Sohn (Gleichnis)', 'Lukas 15,11–24'),
  emoji('gleichnisse', 'jesus', 4, ['🧔🧠🏠🪨', '🧔🏠🏖️', '🌧️🌊💨', '🏚️'], 'Vom Hausbau (Fels und Sand)', 'Matthäus 7,24–27'),
  emoji('gleichnisse', 'jesus', 5, ['👰×10', '🪔🪔', '😴', '🛢️❌', '🚪🔒'], 'Die zehn Jungfrauen', 'Matthäus 25,1–13'),
  emoji('gleichnisse', 'jesus', 2, ['🚶‍♂️🛣️', '🥷💥', '🧑‍⚖️🚶', '🫏🩹', '🏨💰'], 'Der barmherzige Samariter', 'Lukas 10,30–35'),
  emoji('gleichnisse', 'jesus', 3, ['🤏🌱', '🌳', '🐦🐦🏠'], 'Das Senfkorn', 'Matthäus 13,31–32'),
  emoji('gleichnisse', 'jesus frauen', 4, ['👩🪙🪙🪙🪙🪙🪙🪙🪙🪙🪙', '🪙❓', '🧹🕯️', '🎉👭'], 'Der verlorene Groschen', 'Lukas 15,8–10'),

  // ---------------------------------------------------------------- Wunder Jesu
  std('wunderjesu', 'wunder jesus', 1, 'Was verwandelte Jesus auf der Hochzeit zu Kana?', 'Wasser in Wein', 'Johannes 2,9'),
  std('wunderjesu', 'wunder jesus', 2, 'Wie viele Brote und Fische hatten die Jünger bei der Speisung der Fünftausend?', 'Fünf Brote und zwei Fische', 'Matthäus 14,17'),
  std('wunderjesu', 'wunder jesus', 3, 'Wie hieß der blinde Bettler bei Jericho?', 'Bartimäus', 'Markus 10,46'),
  std('wunderjesu', 'wunder jesus', 4, 'Wie viele Tage lag Lazarus schon im Grab, als Jesus kam?', 'Vier Tage', 'Johannes 11,17'),
  std('wunderjesu', 'wunder jesus', 5, '„Talitha kumi!“ – wessen Tochter weckte Jesus damit auf?', 'Die Tochter des Jairus', 'Markus 5,22.41'),
  std('wunderjesu', 'wunder jesus', 2, 'Was sagte Jesus zu dem Kranken am Teich Bethesda?', '„Stehe auf, nimm dein Bett und gehe hin!“', 'Johannes 5,8'),
  std('wunderjesu', 'wunder jesus', 4, 'Womit heilte Jesus den Blindgeborenen – und wo sollte er sich waschen?',
    'Mit einem Brei aus Speichel und Erde; er sollte sich im Teich Siloah waschen', 'Johannes 9,6–7'),
  std('wunderjesu', 'wunder ostern', 3, 'Was heilte Jesus bei seiner Gefangennahme am Knecht des Hohenpriesters?', 'Sein Ohr', 'Lukas 22,50–51'),

  // ---------------------------------------------------------------- Träume und Visionen
  std('traeume', 'vaeter', 1, 'Wer sah im Traum eine Leiter bis in den Himmel?', 'Jakob', '1. Mose 28,12'),
  std('traeume', 'vaeter', 2, 'Welche Tiere stiegen in Pharaos Traum aus dem Wasser?', 'Sieben fette und sieben magere Kühe', '1. Mose 41,2–4'),
  std('traeume', 'propheten', 3, 'Wer deutete Nebukadnezars Traum vom großen Bild?', 'Daniel', 'Daniel 2,31–45'),
  std('traeume', 'ostern frauen', 4, 'Wer ließ Pilatus wegen eines Traumes warnen?', 'Die Frau des Pilatus', 'Matthäus 27,19'),
  std('traeume', 'paulus', 5, 'Aus welchem Land kam der Mann, der Paulus nachts im Gesicht rief?', 'Mazedonien', 'Apostelgeschichte 16,9'),
  std('traeume', 'weihnachten', 2, 'Wer bekam im Traum den Befehl, mit dem Kind nach Ägypten zu fliehen?', 'Joseph', 'Matthäus 2,13'),
  std('traeume', 'koenige', 3, 'Welcher König bat Gott im Traum um ein gehorsames Herz?', 'Salomo', '1. Könige 3,5–9'),
  std('traeume', 'propheten', 5, 'Welche Tiere sah Daniel in seiner Vision aus dem Meer steigen?',
    'Vier große Tiere: einen Löwen, einen Bären, einen Parder und ein schreckliches Tier', 'Daniel 7,3–7'),

  // ---------------------------------------------------------------- Die Ersten
  std('ersten', 'schoepfung', 1, 'Wer baute nach der Sintflut als Erstes einen Altar?', 'Noah', '1. Mose 8,20'),
  std('ersten', 'koenige', 2, 'Wer war der erste König Israels?', 'Saul', '1. Samuel 10,21–24'),
  std('ersten', 'mose', 3, 'Wer wurde als erster Hohepriester eingesetzt?', 'Aaron', '2. Mose 28,1'),
  std('ersten', 'paulus', 4, 'Wer starb als erster Märtyrer der Gemeinde?', 'Stephanus', 'Apostelgeschichte 7,59'),
  std('ersten', 'paulus', 5, 'In welcher Stadt wurden die Jünger zuerst „Christen“ genannt?', 'Antiochien', 'Apostelgeschichte 11,26'),
  std('ersten', 'schoepfung', 1, 'Wer war der erste Mensch?', 'Adam', '1. Mose 2,7.19–20'),
  std('ersten', 'paulus', 5, 'Welcher der zwölf Apostel wurde als Erster getötet?', 'Jakobus, der Bruder des Johannes', 'Apostelgeschichte 12,1–2'),
  std('ersten', 'wunder jesus', 3, 'Welches war das erste Zeichen (Wunder), das Jesus tat?', 'Die Verwandlung von Wasser in Wein in Kana', 'Johannes 2,11'),

  // ---------------------------------------------------------------- Tiere der Bibel
  std('tiere', 'schoepfung', 1, 'Welcher Vogel brachte Noah ein Ölblatt?', 'Die Taube', '1. Mose 8,10–11'),
  std('tiere', 'mose', 2, 'Welches Tier sprach mit Bileam?', 'Seine Eselin', '4. Mose 22,28'),
  std('tiere', 'propheten', 3, 'Welche Vögel brachten Elia Brot und Fleisch?', 'Raben', '1. Könige 17,6'),
  std('tiere', 'wunder jesus', 4, 'In welche Tiere fuhren die unsauberen Geister in der Gegend der Gadarener?', 'In die Säue (etwa 2000)', 'Markus 5,13'),
  std('tiere', 'richter', 5, 'Welche 300 Tiere fing Simson und band Fackeln an ihre Schwänze?', 'Füchse', 'Richter 15,4'),
  std('tiere', 'propheten', 1, 'Welches Tier verschluckte Jona?', 'Ein großer Fisch', 'Jona 2,1'),
  std('tiere', 'paulus wunder', 3, 'Welches Tier biss Paulus auf Malta in die Hand?', 'Eine Otter (Schlange)', 'Apostelgeschichte 28,3'),
  std('tiere', 'ostern', 2, 'Welches Tier krähte, nachdem Petrus Jesus verleugnet hatte?', 'Der Hahn', 'Matthäus 26,74–75'),

  // ---------------------------------------------------------------- Essen und Trinken
  choice('essen', 'vaeter', 1, 'Wofür verkaufte Esau sein Erstgeburtsrecht?',
    ['Linsengericht', 'Lammbraten', 'Gerstenbrot', 'Krug Wein'], 'Für ein Linsengericht (mit Brot).', '1. Mose 25,34'),
  choice('essen', 'jesus', 1, 'Was aß Johannes der Täufer?',
    ['Heuschrecken und wilden Honig', 'Feigen und Datteln', 'Manna und Wachteln', 'Brot und Fisch'], 'Heuschrecken und wilden Honig.', 'Markus 1,6'),
  choice('essen', 'mose', 2, 'Wonach schmeckte das Manna?',
    ['Semmel mit Honig', 'Öl und Salz', 'süße Milch', 'Feigenkuchen'], 'Wie Semmel mit Honig.', '2. Mose 16,31'),
  choice('essen', 'propheten', 2, 'Was wollten Daniel und seine Freunde statt der Königsspeise?',
    ['Gemüse und Wasser', 'Brot und Wein', 'Fisch und Brot', 'Milch und Honig'], 'Gemüse zu essen und Wasser zu trinken.', 'Daniel 1,12'),
  choice('essen', 'jesus ostern', 3, 'An welchem Baum suchte Jesus Früchte und fand nur Blätter?',
    ['Feigenbaum', 'Ölbaum', 'Maulbeerbaum', 'Granatapfelbaum'], 'An einem Feigenbaum.', 'Markus 11,13'),
  choice('essen', 'mose', 2, 'Was aßen die Israeliten beim ersten Passa zum Lamm?',
    ['Ungesäuertes Brot und bittere Kräuter', 'Honigkuchen und Datteln', 'Linsen und Gerste', 'Fisch und Feigen'],
    'Ungesäuertes Brot mit bitteren Kräutern.', '2. Mose 12,8'),
  choice('essen', 'vaeter', 3, 'Was ließ Abraham den drei Männern bei den Eichen Mamre auftischen?',
    ['Kuchen, ein zartes Kalb, Butter und Milch', 'Wein, Oliven und Brot', 'Fisch und Gerstenbrot', 'Linsen und Gurken'],
    'Kuchen aus feinem Mehl, ein zartes, gutes Kalb, Butter und Milch.', '1. Mose 18,6–8'),
  choice('essen', 'ostern', 3, 'Was aß der Auferstandene vor den Jüngern, um zu zeigen, dass er kein Geist ist?',
    ['Ein Stück gebratenen Fisch', 'Ein Stück Brot mit Salz', 'Eine Feige', 'Lammfleisch'],
    'Ein Stück von gebratenem Fisch (und Honigseim).', 'Lukas 24,41–43'),

  // ---------------------------------------------------------------- Zahlen der Bibel
  est('zahlen', 'schoepfung bibelkunde', 1, 'Wie alt wurde Methusalah? (Zahlen der Bibel)', '969 Jahre', 969, '1. Mose 5,27'),
  est('zahlen', 'schoepfung bibelkunde', 2, 'Wie viele Ellen war die Arche lang? (Zahlen der Bibel)', '300 Ellen', 300, '1. Mose 6,15'),
  est('zahlen', 'vaeter bibelkunde', 3, 'Wie alt wurde Abraham?', '175 Jahre', 175, '1. Mose 25,7'),
  est('zahlen', 'mose bibelkunde', 4, 'Wie viele Jahre wohnten die Israeliten in Ägypten?', '430 Jahre', 430, '2. Mose 12,40'),
  est('zahlen', 'ostern bibelkunde', 5, 'Wie viele große Fische waren nach Ostern im Netz am See?', '153', 153, 'Johannes 21,11'),
  est('zahlen', 'koenige bibelkunde', 2, 'Wie viele Jahre regierte David als König?', '40 Jahre (7 in Hebron, 33 in Jerusalem)', 40, '1. Könige 2,11'),
  est('zahlen', 'paulus bibelkunde', 3, 'Wie viele Menschen ließen sich an Pfingsten taufen?', 'Etwa 3000', 3000, 'Apostelgeschichte 2,41'),
  est('zahlen', 'vaeter bibelkunde', 4, 'Wie alt war Abram, als er aus Haran wegzog?', '75 Jahre', 75, '1. Mose 12,4'),

  // ---------------------------------------------------------------- Bibelbücher (Blitzrunden)
  blitz('buecher', 'bibelkunde', 1, [
    ['Was kommt nach Josua?', 'Richter'], ['Was kommt nach Matthäus?', 'Markus'], ['Was kommt nach Ruth?', '1. Samuel'],
    ['Was kommt nach der Apostelgeschichte?', 'Römer'], ['Was kommt nach Hosea?', 'Joel'],
  ]),
  blitz('buecher', 'bibelkunde', 2, [
    ['Hebräer – AT oder NT?', 'NT'], ['Habakuk – AT oder NT?', 'AT'], ['Philemon – AT oder NT?', 'NT'],
    ['Nahum – AT oder NT?', 'AT'], ['Judas – AT oder NT?', 'NT'],
  ]),
  blitz('buecher', 'bibelkunde', 3, [
    ['Wie viele Bücher hat die ganze Bibel?', '66'], ['Wie viele Bücher hat das AT?', '39'], ['Wie viele Bücher hat das NT?', '27'],
    ['Wie viele Evangelien gibt es?', '4'], ['Wie viele Psalmen hat der Psalter?', '150'],
  ]),
  blitz('buecher', 'bibelkunde', 4, [
    ['Welches Buch beginnt: „Am Anfang schuf Gott Himmel und Erde“?', '1. Mose'],
    ['Welches Buch beginnt: „Im Anfang war das Wort“?', 'Johannes'],
    ['Welches Buch beginnt: „Wohl dem, der nicht wandelt im Rat der Gottlosen“?', 'Psalmen'],
    ['Welches Buch beginnt: „Dies ist das Buch von der Geburt Jesu Christi“?', 'Matthäus'],
    ['Welches Buch beginnt: „Dies ist die Offenbarung Jesu Christi“?', 'Offenbarung'],
  ]),
  blitz('buecher', 'bibelkunde', 5, [
    ['In welchem Buch stehen die Zehn Gebote zuerst?', '2. Mose'], ['In welchem Buch steht das Hohelied der Liebe?', '1. Korinther'],
    ['In welchem Buch steht Daniel in der Löwengrube?', 'Daniel'], ['In welchem Buch steht Jona im Bauch des Fisches?', 'Jona'],
    ['In welchem Buch steht die Bergpredigt?', 'Matthäus'],
  ]),

  // ---------------------------------------------------------------- Ohrwurm: Lied und Vers (Tondateien selbst hochladen)
  song('ohrwurm', 'lieder', 1, '„Vom Aufgang der Sonne“ (Kanon, Paul Ernst Ruppel)',
    '„… bis zu ihrem Niedergang sei gelobet der Name des HERRN!“ (Psalm 113,3)', 'Psalm 113,3'),
  song('ohrwurm', 'lieder', 2, '„Befiehl du deine Wege“ (Paul Gerhardt)',
    '„Befiehl dem HERRN deine Wege und hoffe auf ihn; er wird’s wohl machen.“ (Psalm 37,5)', 'Psalm 37,5'),
  song('ohrwurm', 'lieder', 3, '„Lobe den Herren, den mächtigen König der Ehren“ (Joachim Neander)',
    '„Lobe den HERRN, meine Seele, und vergiß nicht, was er dir Gutes getan hat.“ (Psalm 103,1–2)', 'Psalm 103,1–2'),
  song('ohrwurm', 'lieder', 4, '„Ein feste Burg ist unser Gott“ (Martin Luther)',
    'Psalm 46: „Gott ist unsre Zuversicht und Stärke … Darum fürchten wir uns nicht“', 'Psalm 46,1–2'),
  song('ohrwurm', 'lieder weihnachten', 5, '„Allein Gott in der Höh sei Ehr“ (Nikolaus Decius)',
    'Der Lobgesang der Engel: „Ehre sei Gott in der Höhe und Friede auf Erden …“ (Lukas 2,14)', 'Lukas 2,14'),
];
