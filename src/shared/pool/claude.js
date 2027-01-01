// Weitere Fragen für den Fragenpool, von Claude geschrieben und gegen die eingebaute Lutherbibel 1912 geprüft (15.12.2026).
// Aufbau wie in kategorien.js: helfer('art', 'themen', schwierigkeit 1–5, …). Arten siehe KINDS in index.js.
// Schätzfragen nach Sigis Regel: nur Zahlen, die man nicht wissen kann, höchstens ungefähr schätzen.
// „Lutherbibel 1912 (gezählt)“ = selbst in src/shared/bibel/luther1912.js nachgezählt.

let n = 0;
const entry = (kind, tags, level, q) => ({ id: `claude/${++n}`, kind, level, tags: tags.split(/\s+/), q });

const std = (kind, tags, level, prompt, answer, reference, more = {}) =>
  entry(kind, tags, level, { type: 'standard', prompt, answer, reference, othersCanAnswer: true, ...more });
const est = (kind, tags, level, prompt, answer, value, reference, more = {}) =>
  entry(kind, tags, level, { type: 'estimate', prompt, answer, reference, estimate: { value }, ...more });
const emoji = (kind, tags, level, prompt, hints, answer, reference) =>
  entry(kind, tags, level, { type: 'emoji', prompt, hints, answer, reference, othersCanAnswer: true });
const reveal = (kind, tags, level, prompt, hints, answer, reference) =>
  entry(kind, tags, level, { type: 'reveal', prompt, hints, answer, reference, othersCanAnswer: true });
/** Entweder-Oder: die erste Möglichkeit ist die richtige – beim Erzeugen werden die Möglichkeiten gemischt. */
const choice = (kind, tags, level, prompt, options, answer, reference) =>
  entry(kind, tags, level, { type: 'choice', prompt, answer, reference, choice: { options, correct: 0 } });
const blitz = (tags, level, items) =>
  entry('buecher', tags, level, { type: 'blitz', blitz: { seconds: null, pointsPerCorrect: 50, items: items.map(([q, a]) => ({ q, a })) } });
const kids = (e) => ({ ...e, kids: true });

const GEZAEHLT = 'Lutherbibel 1912 (gezählt)';
const GESCHICHTE = 'Welche Geschichte ist das?';
const GLEICHNIS = 'Welches Gleichnis ist das?';
const ORT = 'Welcher Ort ist gesucht?';
const WER = 'Wer bin ich?';
const BIBELGESCHICHTE = 'Geschichte der Bibel';
const UEBERSETZT = 'Bibelgesellschaften: Übersetzungsstatistik, Stand 1. Januar 2026';
const LUTHER = 'Deutsche Bibelgesellschaft: Luther als Bibelübersetzer';
const GUTENBERG = 'Geschichte des Buchdrucks (Gutenberg-Bibel)';
const QUMRAN = 'Funde von Qumran';
const ORTE_HEUTE = 'Geografie Israels heute';

export default [
  // ---------------------------------------------------------------- Schätzen: Zahlen, die keiner weiß
  est('zahlen', 'bibelkunde', 4, 'Wie viele Verse hat das Neue Testament?', '7.956 Verse (in der Lutherbibel 1912 gezählt)', 7956, GEZAEHLT),
  est('zahlen', 'bibelkunde', 4, 'Wie viele Kapitel hat das Alte Testament?', '929 Kapitel', 929, GEZAEHLT),
  est('zahlen', 'bibelkunde', 5, 'Wie viele Verse hat das Buch der Psalmen zusammen?', '2.461 Verse (in der Lutherbibel 1912 gezählt)', 2461, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie viele Wörter hat die ganze Lutherbibel 1912 ungefähr?', 'Rund 700.000 Wörter (gezählt: 699.574)', 699574, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie oft steht „Fürchte dich nicht“ in der Bibel?', '58-mal (dazu 32-mal „Fürchtet euch nicht“)', 58, GEZAEHLT),
  est('schaetzen', 'bibelkunde jesus', 5, 'Wie oft kommt der Name „Jesus“ in der Bibel vor?', '657-mal (nur die Form „Jesus“, ohne „Jesu“ und „Jesum“)', 657, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 4, 'Wie oft steht „Halleluja“ in der Bibel?', '26-mal (22-mal in den Psalmen, 4-mal in der Offenbarung)', 26, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie oft kommt das Wort „Esel“ in der Bibel vor?', '86-mal (nur genau „Esel“, ohne Eselin, Eseln, Esels)', 86, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie oft kommt das Wort „Liebe“ in der Bibel vor?', '183-mal (nur genau großgeschrieben „Liebe“)', 183, GEZAEHLT),
  est('zahlen', 'mose bibelkunde', 4, 'Wie viele wehrfähige Männer zählte Mose bei der ersten Volkszählung in der Wüste?', '603.550 Männer', 603550, '4. Mose 1,45–46'),
  est('zahlen', 'koenige frauen', 4, 'Über wie viele Länder herrschte König Ahasveros (im Buch Esther)?', '127 Länder', 127, 'Esther 1,1'),
  est('schaetzen', 'koenige', 5, 'Wie viele Tage lang zeigte König Ahasveros den Fürsten seinen Reichtum?', '180 Tage', 180, 'Esther 1,3–4'),
  est('zahlen', 'koenige', 5, 'Wie viel Lot wog der Panzer von Goliath?', '5.000 Lot Erz', 5000, '1. Samuel 17,5'),
  est('zahlen', 'koenige', 5, 'Wie viel Lot wog Absaloms Haar, wenn man es einmal im Jahr abschor?', '200 Lot', 200, '2. Samuel 14,26'),
  est('schaetzen', 'koenige', 5, 'Wie viele Schafe opferte Salomo bei der Einweihung des Tempels?', '120.000 Schafe (dazu 22.000 Ochsen)', 120000, '1. Könige 8,63'),
  est('zahlen', 'propheten', 3, 'Wie viele Ellen hoch war das goldene Bild von Nebukadnezar?', '60 Ellen (und 6 Ellen breit)', 60, 'Daniel 3,1'),
  est('schaetzen', 'bibelkunde', 4, 'Wie viele Schafe hatte Hiob, nachdem Gott ihn wieder gesegnet hatte?', '14.000 Schafe', 14000, 'Hiob 42,12'),
  est('zahlen', 'richter', 5, 'Wie viele Ephraimiter wurden an den Furten des Jordan getötet, weil sie „Schiboleth“ nicht richtig sagen konnten?', '42.000', 42000, 'Richter 12,5–6'),
  est('zahlen', 'richter', 4, 'Wie viele Söhne hatte Gideon (ohne den Sohn seiner Nebenfrau in Sichem)?', '70 Söhne (dazu Abimelech von seiner Nebenfrau)', 70, 'Richter 8,30–31'),
  est('zahlen', 'vaeter', 4, 'Wie alt wurde Jakob?', '147 Jahre', 147, '1. Mose 47,28'),
  est('zahlen', 'koenige', 4, 'Wie alt war Josia, als er König wurde?', '8 Jahre', 8, '2. Könige 22,1'),
  est('zahlen', 'mose', 5, 'Wie viele Ellen lang war die Bundeslade?', 'Zweieinhalb Ellen (2,5)', 2.5, '2. Mose 25,10'),

  // ---------------------------------------------------------------- Bibelwissen: harte Brocken
  std('wissen', 'propheten', 4, 'Wie hieß der Diener von Elisa, der heimlich Geschenke von Naeman nahm und dafür aussätzig wurde?', 'Gehasi', '2. Könige 5,20–27'),
  std('wissen', 'richter koenige', 4, 'Wie hieß der Großvater von König David?', 'Obed (der Sohn von Boas und Ruth)', 'Ruth 4,21–22'),
  std('wissen', 'paulus frauen', 5, 'Wie hießen die Großmutter und die Mutter von Timotheus?', 'Lois und Eunike', '2. Timotheus 1,5', { notes: 'Volle Punkte für beide Namen, halbe für einen.' }),
  std('wissen', 'richter', 4, 'Welcher König war so fett, dass das Fett Ehuds Schwert samt Heft umschloss?', 'Eglon, der König der Moabiter', 'Richter 3,17–22'),
  std('wissen', 'richter', 5, 'Welchem Herrscher hieb man die Daumen an Händen und Füßen ab – so wie er es vorher selbst 70 Königen angetan hatte?', 'Adoni-Besek', 'Richter 1,6–7'),
  std('wissen', 'koenige', 5, 'Wie hießen die beiden bösen Söhne des Priesters Eli, die am selben Tag starben?', 'Hophni und Pinehas', '1. Samuel 2,34; 4,11'),
  std('wissen', 'mose', 5, 'Wie hießen die Söhne Aarons, die fremdes Feuer vor den HERRN brachten und verbrannten?', 'Nadab und Abihu', '3. Mose 10,1–2'),
  std('wissen', 'paulus', 4, 'Wie hieß der Zauberer in Samarien, der die Gabe des Heiligen Geistes mit Geld kaufen wollte?', 'Simon (der Zauberer)', 'Apostelgeschichte 8,9.18–20'),
  std('wissen', 'propheten', 5, 'Welcher Prophet musste 390 Tage auf der linken und 40 Tage auf der rechten Seite liegen?', 'Hesekiel', 'Hesekiel 4,4–6'),
  std('wissen', 'propheten', 5, 'Welcher Prophet ging drei Jahre nackt und barfuß als Zeichen gegen Ägypten und Mohrenland?', 'Jesaja', 'Jesaja 20,2–3'),
  std('wissen', 'propheten', 5, 'Welcher König zerschnitt die Schriftrolle Jeremias Stück für Stück und warf sie ins Kohlenfeuer?', 'Jojakim', 'Jeremia 36,22–23.28'),
  std('wissen', 'koenige propheten', 5, 'Welcher letzte König von Juda musste zusehen, wie seine Söhne getötet wurden, und wurde dann geblendet?', 'Zedekia', '2. Könige 25,7; Jeremia 52,10–11'),
  std('wissen', 'koenige', 4, 'Wie hieß der Mann, dessen Weinberg sich Isebel mit falschen Zeugen für Ahab holte?', 'Naboth', '1. Könige 21,1–16'),
  std('wissen', 'koenige frauen', 4, 'Was fand man von Isebel noch, nachdem die Hunde sie gefressen hatten?', 'Nur den Schädel, die Füße und die flachen Hände', '2. Könige 9,35–36'),

  // ---------------------------------------------------------------- Wer bin ich?
  reveal('werbinich', 'mose', 4, WER, [
    'Ich war Priester in Midian.',
    'Ich hatte sieben Töchter.',
    'Eine meiner Töchter heiratete einen Flüchtling aus Ägypten.',
    'Ich riet meinem Schwiegersohn, Richter einzusetzen, damit er nicht alles allein tragen muss.',
    'Mein Schwiegersohn führte Israel aus Ägypten.',
  ], 'Jethro (auch Reguel genannt), der Schwiegervater des Mose', '2. Mose 2,16–21; 3,1; 18,13–24'),
  reveal('werbinich', 'koenige', 4, WER, [
    'Als ich fünf Jahre alt war, floh meine Amme mit mir, und ich fiel.',
    'Seitdem war ich an beiden Füßen lahm.',
    'Mein Großvater war der erste König Israels.',
    'Mein Vater war Davids bester Freund.',
    'David ließ mich alle Tage an seinem Tisch essen.',
  ], 'Mephiboseth, der Sohn Jonathans', '2. Samuel 4,4; 9,6–13'),
  reveal('werbinich', 'propheten', 5, WER, [
    'Ich war Schreiber.',
    'Ich schrieb alle Worte eines Propheten aus seinem Mund auf eine Buchrolle.',
    'Ich las die Rolle im Tempel vor dem ganzen Volk vor.',
    'Der König verbrannte sie – also schrieb ich alles noch einmal.',
    'Der Prophet, für den ich schrieb, war Jeremia.',
  ], 'Baruch', 'Jeremia 36,4–32'),

  // ---------------------------------------------------------------- Emojis
  emoji('emoji', 'mose', 3, GESCHICHTE, ['🧙‍♂️🫏', '👼🗡️', '🫏🛑', '🫏💬'], 'Bileam und seine Eselin', '4. Mose 22,21–31'),
  emoji('emoji', 'propheten', 4, GESCHICHTE, ['👑🍷🎉', '✋🧱', '😱', '📖❓', '💀🌙'], 'Belsazars Gastmahl und die Schrift an der Wand', 'Daniel 5,1–30'),

  // ---------------------------------------------------------------- Entweder-Oder
  choice('choice', 'paulus', 3, 'Was war Lukas von Beruf?', ['Arzt', 'Zöllner', 'Fischer', 'Teppichmacher'], 'Arzt.', 'Kolosser 4,14'),
  choice('choice', 'paulus', 3, 'Was war Paulus von Beruf?', ['Teppichmacher', 'Zimmermann', 'Gerber', 'Fischer'], 'Teppichmacher (Schlachter: Zeltmacher).', 'Apostelgeschichte 18,3'),
  choice('choice', 'koenige', 3, 'Wie starb König Saul?', ['Er fiel in sein eigenes Schwert', 'Er wurde im Schlaf ermordet', 'Er wurde gesteinigt', 'Er ertrank im Jordan'], 'Er nahm sein Schwert und fiel hinein.', '1. Samuel 31,4'),
  choice('choice', 'koenige frauen', 3, 'Wie half Michal David, vor Saul zu fliehen?', ['Sie ließ ihn durchs Fenster hinab', 'Sie versteckte ihn in einem Weinfass', 'Sie gab ihm ein Pferd des Königs', 'Sie verkleidete ihn als Magd'], 'Sie ließ ihn durchs Fenster hinab.', '1. Samuel 19,12'),
  choice('choice', 'koenige', 3, 'Wie starb der Priester Eli?', ['Er fiel rückwärts vom Stuhl und brach sich das Genick', 'Ein Löwe tötete ihn', 'Er starb an der Pest', 'Er fiel im Krieg gegen die Philister'], 'Er fiel rückwärts vom Stuhl und brach den Hals.', '1. Samuel 4,18'),
  choice('choice', 'richter', 3, 'Womit erschlug Samgar 600 Philister?', ['mit einem Ochsenstecken', 'mit einem Eselskinnbacken', 'mit einer Schleuder', 'mit einem Zeltpflock'], 'Mit einem Ochsenstecken (Schlachter: mit einem Rinderstachel).', 'Richter 3,31'),
  choice('choice', 'koenige', 3, 'Was geschah mit Usa, als er die Bundeslade festhielt?', ['Gott schlug ihn, und er starb', 'Er wurde aussätzig', 'Er wurde blind', 'Ihm geschah nichts'], 'Gott schlug ihn, und er starb bei der Lade.', '2. Samuel 6,6–7'),

  // ---------------------------------------------------------------- Die Ersten
  std('ersten', 'schoepfung', 4, 'Wer war der erste „gewaltige Jäger vor dem HERRN“?', 'Nimrod', '1. Mose 10,8–9'),
  std('ersten', 'schoepfung', 5, 'Von wem stammen alle Geiger und Pfeifer ab?', 'Jubal', '1. Mose 4,21'),
  std('ersten', 'schoepfung', 5, 'Wer war der erste Meister in allerlei Erz- und Eisenwerk?', 'Thubalkain', '1. Mose 4,22'),
  std('ersten', 'schoepfung', 3, 'Wer pflanzte als Erster einen Weinberg – und wurde davon betrunken?', 'Noah (nach der Sintflut)', '1. Mose 9,20–21'),
  std('ersten', 'schoepfung', 5, 'Wer baute die erste Stadt – und wie hieß sie?', 'Kain; die Stadt hieß Henoch (nach seinem Sohn)', '1. Mose 4,17', { notes: 'Volle Punkte für beides, halbe für Kain allein.' }),
  kids(std('ersten', 'schoepfung', 1, 'Was schuf Gott ganz am Anfang?', 'Himmel und Erde', '1. Mose 1,1')),

  // ---------------------------------------------------------------- Orte der Bibel
  reveal('orte', 'richter koenige', 5, ORT, [
    'Meine Bewohner kamen mit alten Schuhen und schimmligem Brot, um Josua zu täuschen.',
    'Josua schloss trotzdem einen Bund mit uns.',
    'Über mir stand die Sonne still.',
    'Salomo opferte hier tausend Brandopfer.',
    'Hier erschien Gott Salomo im Traum.',
  ], 'Gibeon', 'Josua 9,3–15; 10,12; 1. Könige 3,4–5'),
  reveal('orte', 'propheten', 4, ORT, [
    'Ich war ein fernes Handelsziel über dem Meer – von mir kamen Silber, Eisen, Zinn und Blei.',
    'Berühmte große Handelsschiffe trugen meinen Namen.',
    'Ein Prophet zahlte Fährgeld in Japho, um zu mir zu fliehen.',
    'Er kam nie bei mir an – ein großer Fisch hatte andere Pläne.',
  ], 'Tharsis', 'Jona 1,3; Hesekiel 27,12.25'),
  reveal('orte', 'paulus', 4, ORT, [
    'Zauberer verbrannten hier ihre Bücher.',
    'Ein Silberschmied (bei Luther: Goldschmied) namens Demetrius stiftete einen Aufruhr an.',
    'Hier rief man zwei Stunden lang: „Groß ist die Diana!“',
    'Paulus schrieb dieser Gemeinde einen Brief über die geistliche Waffenrüstung.',
  ], 'Ephesus', 'Apostelgeschichte 19,19–34; Epheser 6,11'),

  // ---------------------------------------------------------------- Frauen der Bibel
  reveal('frauenraten', 'richter frauen', 4, WER, [
    'Ich war eine Moabiterin.',
    'Mein Mann starb früh, ebenso sein Bruder und sein Vater.',
    'Meine Schwiegermutter wollte zurück nach Bethlehem.',
    'Ich küsste sie zum Abschied und kehrte um zu meinem Volk.',
    'Meine Schwägerin blieb bei ihr – sie wurde die Urgroßmutter Davids.',
  ], 'Orpa', 'Ruth 1,4–14'),
  reveal('frauenraten', 'paulus frauen', 4, WER, [
    'Ich war eine Magd.',
    'Ich diente im Haus der Maria, der Mutter des Johannes Markus.',
    'In der Nacht klopfte jemand ans Tor.',
    'Vor Freude vergaß ich, aufzumachen.',
    'Die anderen sagten zu mir: „Du bist unsinnig!“',
  ], 'Rhode', 'Apostelgeschichte 12,12–15'),
  reveal('frauenraten', 'paulus frauen', 5, WER, [
    'Ich diente der Gemeinde in Kenchreä.',
    'Ich habe vielen beigestanden, auch Paulus selbst.',
    'Paulus empfahl mich der Gemeinde in Rom.',
    'Mein Name steht ganz am Anfang des letzten Kapitels im Römerbrief.',
  ], 'Phöbe', 'Römer 16,1–2'),

  // ---------------------------------------------------------------- Wer gehört zusammen?
  std('paare', 'koenige frauen', 4, 'Nabal und …?', 'Abigail', '1. Samuel 25,3'),
  std('paare', 'richter frauen', 5, 'Lapidoth und …?', 'Debora', 'Richter 4,4'),
  std('paare', 'paulus frauen', 5, 'Felix und …? (seine jüdische Frau)', 'Drusilla', 'Apostelgeschichte 24,24'),
  std('paare', 'paulus frauen', 5, 'Agrippa und …? (die mit ihm Paulus anhörte)', 'Bernice (Berenike)', 'Apostelgeschichte 25,13.23'),
  std('paare', 'mose frauen', 5, 'Amram und …? (die Eltern von Mose)', 'Jochebed', '2. Mose 6,20'),
  kids(std('paare', 'weihnachten', 1, 'Maria und …? (ihr Verlobter)', 'Joseph', 'Matthäus 1,18')),

  // ---------------------------------------------------------------- Wunder Jesu
  std('wunderjesu', 'wunder jesus', 4, 'Wie viele Körbe blieben bei der Speisung der Viertausend übrig?', 'Sieben Körbe', 'Markus 8,8–9'),

  // ---------------------------------------------------------------- Tiere der Bibel
  std('tiere', 'paulus koenige', 4, 'Von welchen Tieren wurde Herodes gefressen, weil er Gott nicht die Ehre gab?', 'Von Würmern', 'Apostelgeschichte 12,21–23'),
  std('tiere', 'mose', 5, 'Welche Tiere kamen bei der dritten Plage über Ägypten, als Aaron in den Staub schlug?', 'Stechmücken (Mücken)', '2. Mose 8,12–13'),
  std('tiere', 'mose', 3, 'Welche Tiere schickte Gott als Strafe unter das murrende Volk in der Wüste, die das Volk bissen?', 'Feurige Schlangen (Schlachter: Seraph-Schlangen)', '4. Mose 21,6'),
  std('tiere', 'koenige propheten', 5, 'Welches Tier tötete den ungehorsamen Propheten aus Juda – und blieb dann neben dem Esel stehen?', 'Ein Löwe', '1. Könige 13,24'),
  std('tiere', 'koenige', 4, 'Welche Tiere leckten das Blut von König Ahab auf?', 'Hunde', '1. Könige 22,38'),

  kids(std('tiere', 'schoepfung', 2, 'Was sollte Adam mit allen Tieren machen, die Gott zu ihm brachte?', 'Ihnen Namen geben', '1. Mose 2,19–20')),

  // ---------------------------------------------------------------- Essen und Trinken
  choice('essen', 'propheten', 5, 'Was brachte „den Tod in den Topf“ der Prophetenjünger?',
    ['Koloquinten', 'verdorbenes Fleisch', 'giftige Pilze', 'bittere Kräuter'], 'Koloquinten von wilden Ranken (Schlachter: wilde Gurken).', '2. Könige 4,38–41'),
  choice('essen', 'propheten', 5, 'Was sollte Hesekiel als Zeichen essen – gebacken auf Mist?',
    ['Gerstenkuchen', 'Rosinenkuchen', 'Honigkuchen', 'Feigenkuchen'], 'Gerstenkuchen – auf Kuhmist gebacken (Gott erlaubte ihm Kuhmist statt Menschenmist).', 'Hesekiel 4,12–15'),
  choice('essen', 'bibelkunde', 5, 'Was musste Johannes in seiner Offenbarung aufessen?',
    ['ein Büchlein', 'einen glühenden Stein', 'eine Handvoll Manna', 'einen Honigkuchen'], 'Ein Büchlein – süß wie Honig im Mund, bitter im Bauch.', 'Offenbarung 10,9–10'),

  // ---------------------------------------------------------------- Wer sagte das?
  std('zitate', 'koenige', 3, '„Du bist der Mann!“', 'Nathan (zu David)', '2. Samuel 12,7'),
  std('zitate', 'ostern', 4, '„Sein Blut komme über uns und unsere Kinder.“', 'Das ganze Volk (vor Pilatus)', 'Matthäus 27,25'),
  std('zitate', 'ostern', 3, '„HERR, gedenke an mich, wenn du in dein Reich kommst!“', 'Der Übeltäter (Schächer) am Kreuz', 'Lukas 23,39–42'),
  std('zitate', 'jesus', 3, '„Was kann von Nazareth Gutes kommen?“', 'Nathanael', 'Johannes 1,46'),
  std('zitate', 'ostern', 3, '„Wahrlich, dieser Mensch ist Gottes Sohn gewesen!“', 'Der Hauptmann (unter dem Kreuz)', 'Markus 15,39'),
  std('zitate', 'jesus frauen', 3, '„Gib mir her auf einer Schüssel das Haupt Johannes des Täufers!“', 'Die Tochter der Herodias', 'Matthäus 14,6–8'),
  std('zitate', 'mose', 4, '„Der HERR wird für euch streiten, und ihr werdet still sein.“', 'Mose (am Schilfmeer)', '2. Mose 14,13–14'),
  std('zitate', 'koenige', 5, '„Gehorsam ist besser denn Opfer.“', 'Samuel (zu Saul)', '1. Samuel 15,22'),
  std('zitate', 'koenige propheten', 5, '„Bist du, der Israel verwirrt?“', 'Ahab (zu Elia)', '1. Könige 18,17'),
  std('zitate', 'koenige propheten', 4, '„Wie lange hinkt ihr auf beide Seiten?“', 'Elia (auf dem Karmel)', '1. Könige 18,21'),
  kids(std('zitate', 'weihnachten', 1, '„Fürchte dich nicht, Maria!“', 'Der Engel Gabriel', 'Lukas 1,26–30')),

  // ---------------------------------------------------------------- Vers ergänzen
  std('verse', 'bibelkunde', 4, '„Gott ist die Liebe; und wer in der Liebe bleibt, …“', '„der bleibt in Gott und Gott in ihm.“', '1. Johannes 4,16'),
  std('verse', 'bibelkunde jesus', 3, '„Selig sind, die reines Herzens sind; …“', '„denn sie werden Gott schauen.“', 'Matthäus 5,8'),

  // ---------------------------------------------------------------- Neue Namen
  std('namen', 'paulus', 5, 'Welchen Beinamen hatte Joseph Barsabas, der mit Matthias zur Wahl stand?', 'Just (Justus)', 'Apostelgeschichte 1,23'),

  // ---------------------------------------------------------------- Blitzrunden: Bibelbücher
  blitz('bibelkunde', 5, [
    ['Was kommt vor Jona?', 'Obadja'], ['Was kommt nach Zephanja?', 'Haggai'], ['Was kommt nach Kolosser?', '1. Thessalonicher'],
    ['Was kommt vor Hebräer?', 'Philemon'], ['Was kommt nach den Klageliedern?', 'Hesekiel'],
  ]),
  // ---------------------------------------------------------------- Runde 2 (15.12.2026)
  // Schätzen: unbekannte Zahlen
  est('schaetzen', 'bibelkunde', 5, 'Wie oft kommt das Wort „Teufel“ in der Bibel vor?', '90-mal (nur genau „Teufel“)', 90, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie oft kommt das Wort „Himmel“ in der Bibel vor?', '606-mal (nur genau „Himmel“)', 606, GEZAEHLT),
  est('zahlen', 'schoepfung', 4, 'Wie viele Jahre lebte Henoch, bevor Gott ihn wegnahm?', '365 Jahre', 365, '1. Mose 5,23–24'),
  est('zahlen', 'vaeter', 4, 'Wie alt wurde Isaak?', '180 Jahre', 180, '1. Mose 35,28'),
  est('zahlen', 'vaeter frauen', 4, 'Wie alt wurde Sara?', '127 Jahre', 127, '1. Mose 23,1'),
  est('zahlen', 'mose', 5, 'Wie alt war Aaron, als er auf dem Berg Hor starb?', '123 Jahre', 123, '4. Mose 33,39'),
  est('zahlen', 'richter', 4, 'Wie alt wurde Josua?', '110 Jahre', 110, 'Josua 24,29'),
  est('zahlen', 'vaeter', 5, 'Mit wie vielen bewaffneten Knechten jagte Abram den Königen nach, die Lot gefangen hatten?', '318 Knechte', 318, '1. Mose 14,14'),
  est('schaetzen', 'koenige', 5, 'Wie viele Wagenpferde hatte König Salomo laut 1. Könige 5?', '40.000 Wagenpferde (und 12.000 Reiter)', 40000, '1. Könige 5,6', { notes: 'In der Parallelstelle 2. Chronik 9,25 werden 4.000 genannt.' }),
  est('zahlen', 'koenige', 5, 'Wie viele Zentner Gold bekam Salomo in einem Jahr?', '666 Zentner (Schlachter: 666 Talente)', 666, '1. Könige 10,14'),
  est('schaetzen', 'koenige propheten', 5, 'Wie viele Assyrer erschlug der Engel des HERRN in einer Nacht vor Jerusalem?', '185.000 Mann', 185000, '2. Könige 19,35'),
  est('zahlen', 'koenige', 4, 'Wie viele Finger und Zehen zusammen hatte der lange Mann aus Gath?', '24 (je sechs an Händen und Füßen)', 24, '2. Samuel 21,20'),
  est('zahlen', 'koenige', 5, 'Wie viele Feinde erschlug Davids Held Jasobeam (in neueren Übersetzungen Jischbaal oder Joscheb-Baschebet) laut 2. Samuel 23 auf einmal mit seinem Spieß?', '800', 800, '2. Samuel 23,8', { notes: 'In der Parallelstelle 1. Chronik 11,11 werden 300 genannt.' }),
  est('zahlen', 'richter', 5, 'Auf wie vielen Eselsfüllen ritten die Söhne und Enkel des Richters Abdon?', 'Auf 70 Eselsfüllen (40 Söhne und 30 Enkel)', 70, 'Richter 12,13–14'),

  // Bibelwissen
  std('wissen', 'koenige', 5, 'In wessen Haus blieb die Bundeslade drei Monate – und das ganze Haus wurde gesegnet?', 'Obed-Edom, der Gathiter', '2. Samuel 6,10–11'),
  std('wissen', 'koenige', 5, 'Wer erschlug Lahemi, den Bruder Goliaths?', 'Elhanan, der Sohn Jairs (Schlachter: Elchanan, der Sohn Jairs)', '1. Chronik 20,5'),
  std('wissen', 'koenige', 5, 'Welchem König von Juda trat nach zwei Jahren Krankheit das Eingeweide heraus, so dass er starb?', 'Joram', '2. Chronik 21,5.18–19'),
  std('wissen', 'koenige', 5, 'Welcher Hohepriester fand unter König Josia das Gesetzbuch im Tempel?', 'Hilkia (Schlachter: Hilkija)', '2. Könige 22,8'),
  std('wissen', 'bibelkunde', 5, 'Welcher der Freunde Hiobs redete als Erster?', 'Eliphas von Theman', 'Hiob 4,1'),
  std('wissen', 'bibelkunde', 5, 'Wie hieß der junge Mann, der nach den drei Freunden zornig auf Hiob wurde und lange redete?', 'Elihu', 'Hiob 32,2–6'),
  std('wissen', 'paulus', 5, 'Wie heißt die Insel Malta in der Lutherbibel 1912?', 'Melite', 'Apostelgeschichte 28,1'),
  std('wissen', 'richter', 4, 'Was trug Simson um Mitternacht auf seinen Schultern auf einen Berg?', 'Die Türen des Stadttors von Gaza – samt Pfosten und Riegeln', 'Richter 16,1–3'),
  std('wissen', 'richter frauen', 4, 'Wie starb Abimelech, der Sohn Gideons, vor dem Turm von Thebez?', 'Eine Frau warf ihm einen Mühlstein auf den Kopf; danach ließ er sich von seinem Waffenträger mit dem Schwert erstechen', 'Richter 9,50–54'),
  std('wissen', 'koenige', 4, 'Wie wurde Ahab tödlich verwundet, obwohl er sich verkleidet hatte?', 'Ein Mann schoss aufs Geratewohl einen Pfeil zwischen Panzer und Wehrgehänge', '1. Könige 22,30–35'),

  // Wer sagte das?
  std('zitate', 'jesus wunder', 3, '„Was ist das für ein Mann, daß ihm Wind und Meer gehorsam ist?“', 'Die Menschen im Schiff (die Jünger)', 'Matthäus 8,23–27'),
  std('zitate', 'jesus frauen', 3, '„Gib mir zu trinken!“ (am Brunnen)', 'Jesus (zur Frau aus Samarien)', 'Johannes 4,7'),
  std('zitate', 'weihnachten frauen', 3, '„Meine Seele erhebt den HERRN …“', 'Maria (bei Elisabeth)', 'Lukas 1,46'),
  std('zitate', 'bibelkunde', 4, '„Aber ich weiß, daß mein Erlöser lebt …“', 'Hiob (mitten in seinem Leiden)', 'Hiob 19,25'),
  std('zitate', 'vaeter', 5, '„Sollte dem HERRN etwas unmöglich sein?“', 'Der HERR (zu Abraham, weil Sara lachte)', '1. Mose 18,13–14'),
  std('zitate', 'ostern', 3, '„… doch nicht mein, sondern dein Wille geschehe!“', 'Jesus (am Ölberg, in Gethsemane)', 'Lukas 22,39–42'),
  std('zitate', 'ostern', 4, '„Ich habe übel getan, daß ich unschuldig Blut verraten habe.“', 'Judas Ischariot', 'Matthäus 27,3–4'),

  // Wer gehört zusammen?
  std('paare', 'koenige frauen', 3, 'Mardochai und …? (seine Pflegetochter)', 'Esther (Hadassa)', 'Esther 2,7'),
  std('paare', 'mose', 3, 'Josua und …? (die zwei treuen Kundschafter)', 'Kaleb', '4. Mose 14,6'),
  std('paare', 'vaeter', 3, 'Manasse und …? (die Söhne Josephs)', 'Ephraim', '1. Mose 41,51–52'),
  std('paare', 'vaeter', 5, 'Perez und …? (die Zwillinge der Thamar)', 'Serah (Schlachter: Serach)', '1. Mose 38,27–30'),
  std('paare', 'mose paulus', 5, 'Jannes und …? (die Zauberer, die Mose widerstanden)', 'Jambres', '2. Timotheus 3,8'),
  std('paare', 'mose', 5, 'Eldad und …? (die im Lager weissagten)', 'Medad', '4. Mose 11,26'),
  std('paare', 'paulus frauen', 5, 'Evodia und …? (die Paulus ermahnte, eines Sinnes zu sein)', 'Syntyche', 'Philipper 4,2'),

  // Die Ersten
  std('ersten', 'koenige', 4, 'Wer war der erste König von Juda nach der Teilung des Reiches?', 'Rehabeam', '1. Könige 12,17'),
  std('ersten', 'paulus', 4, 'In welcher Stadt in Mazedonien predigte Paulus als Erstes in Europa?', 'Philippi', 'Apostelgeschichte 16,11–14'),
  std('ersten', 'paulus', 5, 'Welches ist laut Paulus das erste Gebot, das eine Verheißung hat?', '„Ehre Vater und Mutter“', 'Epheser 6,2'),

  // Tiere der Bibel
  std('tiere', 'koenige', 5, 'Welche goldenen Tiere schickten die Philister mit der Bundeslade zurück?', 'Fünf goldene Mäuse (dazu fünf goldene Beulen)', '1. Samuel 6,4'),
  std('tiere', 'propheten', 4, 'Welches Tier ließ den Rizinus von Jona verdorren?', 'Ein Wurm', 'Jona 4,7'),
  std('tiere', 'koenige', 4, 'Auf welchem Tier ritt Absalom, als er mit dem Kopf in der Eiche hängen blieb?', 'Auf einem Maultier', '2. Samuel 18,9'),
  kids(std('tiere', 'mose', 2, 'Welches Tier schlachtete jede Familie beim ersten Passa?', 'Ein Lamm (ein Männlein ohne Fehler)', '2. Mose 12,3–5')),
  // ================================================================ 18.12.2026 (Sigis Regeln, siehe umsortiert.js)
  // ---------------------------------------------------------------- Schätzen: Bibelgeschichte – kann man nicht wissen, nur raten
  est('schaetzen', 'bibelkunde', 2, 'Über wie viele Jahre hinweg wurde die Bibel ungefähr geschrieben – vom ältesten bis zum jüngsten Buch?',
    'Etwa 1.500 Jahre (ungefähr 1400 v. Chr. bis 100 n. Chr.)', 1500, BIBELGESCHICHTE),
  est('schaetzen', 'bibelkunde', 2, 'Wie viele verschiedene Schreiber haben ungefähr an der Bibel mitgeschrieben?', 'Etwa 40 Schreiber – Könige, Hirten, Fischer, ein Arzt, ein Zöllner …', 40, BIBELGESCHICHTE),
  est('schaetzen', 'bibelkunde', 3, 'In wie viele Sprachen ist die ganze Bibel übersetzt (Stand Anfang 2026)?', '795 Sprachen', 795, UEBERSETZT),
  est('schaetzen', 'bibelkunde', 4, 'In wie vielen Sprachen gibt es wenigstens Teile der Bibel (Stand Anfang 2026)?', '4.121 Sprachen', 4121, UEBERSETZT),
  est('schaetzen', 'bibelkunde', 4, 'Wie viele Sprachen der Welt haben noch kein einziges Stück der Bibel (Stand Anfang 2026)?', '3.272 Sprachen', 3272, UEBERSETZT),
  est('schaetzen', 'bibelkunde', 3, 'Wie viele lebende Sprachen gibt es auf der Welt (Zählung der Bibelübersetzer, 2025)?', '7.396 Sprachen', 7396, 'Wycliffe Global Alliance, Statistik 2025'),
  est('schaetzen', 'bibelkunde', 2, 'Wie viele Wochen brauchte Martin Luther auf der Wartburg, um das Neue Testament zu übersetzen?', 'Elf Wochen (Winter 1521/22)', 11, LUTHER),
  est('schaetzen', 'bibelkunde', 4, 'Wie viele Exemplare wurden von Luthers erstem Neuen Testament (dem „Septembertestament“ 1522) gedruckt?', '3.000 bis 5.000 – nach drei Monaten ausverkauft', 4000, LUTHER),
  est('schaetzen', 'bibelkunde', 3, 'In welchem Jahr erschien Luthers erste vollständige Bibel?', '1534', 1534, LUTHER),
  est('schaetzen', 'bibelkunde', 5, 'Wie viele deutsche Übersetzungen der Bibel oder von Teilen der Bibel gab es schon vor Luther?', 'Etwa 72', 72, 'evangelisch.de: „Luther war nicht der Erste“'),
  est('schaetzen', 'bibelkunde', 3, 'Wie viele Exemplare der Gutenberg-Bibel (gedruckt um 1454) gibt es heute noch?', '49 (nicht alle vollständig)', 49, GUTENBERG),
  est('schaetzen', 'bibelkunde', 4, 'Wie viele Zeilen hat eine Spalte der Gutenberg-Bibel?', '42 Zeilen – darum heißt sie auch „B42“', 42, GUTENBERG),
  est('schaetzen', 'bibelkunde', 4, 'Wie viele Seiten hat die Gutenberg-Bibel?', '1.282 Seiten in zwei Bänden', 1282, GUTENBERG),
  est('schaetzen', 'bibelkunde', 5, 'Wie viele Exemplare der Bibel druckte Gutenberg ungefähr?', 'Etwa 180 (rund 150 auf Papier, 30 auf Pergament)', 180, GUTENBERG),
  est('schaetzen', 'bibelkunde', 2, 'In welchem Jahr fand ein Hirtenjunge die ersten Schriftrollen von Qumran am Toten Meer?', '1947', 1947, QUMRAN),
  est('schaetzen', 'bibelkunde', 3, 'In wie vielen Höhlen bei Qumran fand man Schriftrollen?', 'In elf Höhlen', 11, QUMRAN),
  est('schaetzen', 'bibelkunde propheten', 4, 'Wie viele Meter lang ist die große Jesaja-Rolle aus Qumran?', 'Etwa 7,3 Meter', 7.3, QUMRAN),
  est('schaetzen', 'bibelkunde', 5, 'Wie viele griechische Handschriften des Neuen Testaments (ganz oder in Stücken) kennt man heute ungefähr?', 'Etwa 5.800', 5800, 'Bibelwissenschaft (Liste der Handschriften, Münster)'),
  est('schaetzen', 'bibelkunde', 5, 'In welchem Jahr bekam das Neue Testament die Verszählung, die wir heute noch benutzen?', '1551 (vom Buchdrucker Robert Estienne)', 1551, BIBELGESCHICHTE),
  est('schaetzen', 'bibelkunde', 5, 'Um welches Jahr wurde die Bibel in die Kapitel eingeteilt, die wir heute haben?', 'Um 1205 (Stephan Langton in Paris)', 1205, BIBELGESCHICHTE),
  est('schaetzen', 'bibelkunde', 5, 'In welchem Jahr fand Konstantin von Tischendorf im Katharinenkloster am Sinai die ersten Blätter des Codex Sinaiticus?', '1844', 1844, BIBELGESCHICHTE),
  est('schaetzen', 'bibelkunde', 3, 'Wie viele Milliarden Bibeln wurden schätzungsweise schon gedruckt?', 'Über 5 Milliarden – das meistgedruckte Buch der Welt', 5, 'Guinness-Buch der Rekorde (Schätzung)'),

  // ---------------------------------------------------------------- Schätzen: Orte heute
  est('schaetzen', 'jesus', 3, 'Wie viele Höhenmeter geht es auf dem Weg von Jerusalem hinab nach Jericho ungefähr bergab?',
    'Rund 1.000 Meter – Jerusalem liegt etwa 750 m über, Jericho etwa 250 m unter dem Meeresspiegel', 1000, ORTE_HEUTE),
  est('schaetzen', 'mose', 4, 'Wie hoch ist der Berg, auf dem Mose nach der Überlieferung die Gebote empfing (Dschebel Musa), in Metern?', 'Etwa 2.285 Meter', 2285, ORTE_HEUTE),
  est('schaetzen', 'weihnachten', 2, 'Wie viele Kilometer sind es von Jerusalem nach Bethlehem?', 'Etwa 9 km', 9, ORTE_HEUTE),
  est('schaetzen', 'bibelkunde', 3, 'Wie viel Prozent Salz hat das Wasser im Toten Meer ungefähr?', 'Etwa ein Drittel – rund 34 % (im Meer sind es etwa 3,5 %)', 34, ORTE_HEUTE),
  est('schaetzen', 'jesus', 3, 'Wie viele Kilometer lang ist der Jordan mit allen seinen Windungen?', 'Etwa 250 km (Luftlinie nur rund 200 km)', 250, ORTE_HEUTE),
  est('schaetzen', 'paulus', 4, 'Wie viele Kilometer sind es Luftlinie von Jerusalem nach Damaskus – dem Weg, auf dem Paulus Jesus begegnete?', 'Etwa 220 km', 220, ORTE_HEUTE),

  // ---------------------------------------------------------------- Schätzen: Bibel in heutigen Maßen (1 Elle ≈ 45 cm, 1 Lot ≈ 11,4 g, 1 Zentner ≈ 34 kg)
  est('schaetzen', 'schoepfung', 2, 'Wie viele Meter lang war die Arche Noah?', 'Etwa 135 Meter – 300 Ellen (länger als ein Fußballfeld)', 135, '1. Mose 6,15'),
  est('schaetzen', 'schoepfung', 3, 'Wie viele Meter breit war die Arche Noah?', 'Etwa 22,5 Meter – 50 Ellen', 22.5, '1. Mose 6,15'),
  est('schaetzen', 'mose', 4, 'Wie viele Meter lang war das eiserne Bett des Riesen Og, König von Basan?', 'Etwa 4 Meter – neun Ellen lang und vier Ellen breit', 4, '5. Mose 3,11'),
  est('schaetzen', 'koenige', 4, 'Wie viele Kilogramm wog allein die eiserne Spitze von Goliaths Spieß?', 'Etwa 7 kg – 600 Lot Eisen', 6.8, '1. Samuel 17,7'),
  est('schaetzen', 'ostern', 4, 'Wie viele Gramm Silber waren die 30 Silberlinge des Judas – wenn ein Silberling ein Schekel war?', 'Etwa 340 Gramm (30 × 11,4 g)', 340, 'Matthäus 26,15'),
  est('schaetzen', 'jesus wunder', 3, 'Wie viele Liter Wein machte Jesus bei der Hochzeit zu Kana ungefähr?',
    'Etwa 500 bis 700 Liter – sechs steinerne Krüge zu je „zwei oder drei Maß“ (ein Maß rund 39 Liter)', 600, 'Johannes 2,6–9'),
  est('schaetzen', 'koenige', 5, 'Wie viele Liter fasste das „eherne Meer“, das große Wasserbecken vor Salomos Tempel?', 'Etwa 44.000 Liter – 2.000 Bath zu je rund 22 Litern', 44000, '1. Könige 7,23–26'),
  est('schaetzen', 'mose', 4, 'Wie viele Kilogramm Gold brauchte man für den goldenen Leuchter der Stiftshütte samt Zubehör?', 'Etwa 34 kg – einen Zentner feinen Goldes', 34, '2. Mose 25,31–39'),
  est('schaetzen', 'propheten', 5, 'Wie viele Gramm Brot durfte Hesekiel am Tag essen, als er auf der Seite lag?', 'Etwa 230 Gramm – zwanzig Lot', 228, 'Hesekiel 4,9–10'),
  est('schaetzen', 'koenige', 5, 'Wie viele Kilogramm wog die Krone, die David dem König der Ammoniter abnahm?', 'Etwa 34 kg – einen Zentner Gold, dazu Edelsteine', 34, '2. Samuel 12,30'),
  est('schaetzen', 'koenige frauen', 3, 'Wie viele Meter hoch war der Galgen (Luther: Baum), den Haman für Mardochai aufstellen ließ?', 'Etwa 22,5 Meter – fünfzig Ellen', 22.5, 'Esther 5,14'),
  est('schaetzen', 'vaeter', 4, 'Wie viele Kilogramm Silber zahlte Abraham für das Feld mit der Höhle Machpela?', 'Etwa 4,6 kg – vierhundert Lot (Schlachter: Schekel) Silber', 4.6, '1. Mose 23,15–16'),
  est('schaetzen', 'paulus', 4, 'Wie viele Kilometer sind es von Jerusalem nach Emmaus, wenn man Lukas umrechnet?', 'Etwa 11 km – sechzig Feldwegs (Schlachter: Stadien)', 11, 'Lukas 24,13'),

  // ---------------------------------------------------------------- Kinder-„Wer bin ich?“: erst der letzte Tipp ist eindeutig
  kids(reveal('frauenraten', 'mose frauen', 2, WER, ['Ich wohnte in einem Palast.', 'Als ich am Fluss baden wollte, fand ich etwas im Schilf.',
    'Ich bezahlte eine Frau, damit sie ein Baby für mich stillte.', 'Ich gab dem Kind den Namen Mose.'], 'Die Tochter des Pharao', '2. Mose 2,5–10')),
  kids(reveal('frauenraten', 'vaeter frauen', 2, WER, ['Mein Mann war der Neffe eines berühmten Mannes.', 'Zwei Engel führten uns eilig aus unserer Stadt.',
    'Wir sollten uns auf keinen Fall umdrehen.', 'Ich sah zurück und wurde zur Salzsäule.'], 'Lots Frau', '1. Mose 19,15–26')),
  kids(reveal('werbinich', 'jesus', 2, WER, ['Ich war reich, aber viele mochten mich nicht.', 'Ich war zu klein, um über die Leute zu sehen.',
    'Ich kletterte auf einen Baum.', 'Jesus kam in mein Haus, und ich gab den Armen die Hälfte meiner Güter.'], 'Zachäus', 'Lukas 19,1–10')),
  kids(reveal('werbinich', 'richter', 2, WER, ['Schon vor meiner Geburt sagte ein Engel: Auf meinen Kopf soll nie ein Schermesser kommen.', 'Ich zerriss einen jungen Löwen mit bloßen Händen.',
    'Ich band Fackeln an die Schwänze von 300 Tieren und schickte sie in die Felder der Philister.', 'Delila verriet das Geheimnis meiner Kraft: meine langen Haare.'], 'Simson', 'Richter 13,5; 14,6; 15,4–5; 16,17–19')),
  // Gleichnisse in Emojis und Lieder für Kinder
  kids(emoji('gleichnisse', 'jesus', 2, GLEICHNIS, ['💰🧔', '🐫', '🪡', '☁️🚪'], 'Vom Kamel und dem Nadelöhr', 'Matthäus 19,23–24')),
  kids(emoji('gleichnisse', 'jesus', 1, GLEICHNIS, ['🧑‍🦯', '🧑‍🦯🤝🧑‍🦯', '🕳️'], 'Ein Blinder führt einen Blinden (beide fallen in die Grube)', 'Lukas 6,39')),
  kids(emoji('gleichnisse', 'jesus', 2, GLEICHNIS, ['🐦', '🌾❌', '🌸', '👑✨', '😟❌'], 'Von den Vögeln unter dem Himmel und den Lilien auf dem Feld', 'Matthäus 6,25–30')),
  kids(entry('lied', 'lieder', 1, { type: 'reveal', prompt: 'Welches Lied? (Wörter aus dem Text)', answer: 'Weißt du, wieviel Sternlein stehen', reference: 'Wilhelm Hey (1837)',
    hints: ['dass ihm auch nicht eines fehlet', 'weithin über alle Welt', 'an dem blauen Himmelszelt', 'Weißt du, wieviel Wolken gehen …'], othersCanAnswer: true })),
  kids(entry('lied', 'lieder weihnachten', 1, { type: 'reveal', prompt: 'Welches Weihnachtslied? (Wörter aus dem Text)', answer: 'Alle Jahre wieder', reference: 'Wilhelm Hey (1837)',
    hints: ['wo wir Menschen sind', 'auf die Erde nieder', 'kommt das Christuskind', 'Alle Jahre …'], othersCanAnswer: true })),
  kids(entry('lied', 'lieder weihnachten', 2, { type: 'reveal', prompt: 'Welches Weihnachtslied? (Wörter aus dem Text)', answer: 'O du fröhliche', reference: 'Johannes Daniel Falk (1816)',
    hints: ['Welt ging verloren', 'Christ ist geboren', 'gnadenbringende Weihnachtszeit', 'Freue, freue dich, o Christenheit!'], othersCanAnswer: true })),
  kids(entry('lied', 'lieder weihnachten', 2, { type: 'reveal', prompt: 'Welches Weihnachtslied? (Wörter aus dem Text)', answer: 'Kommet, ihr Hirten', reference: 'Carl Riedel (1870)',
    hints: ['ihr Männer und Fraun', 'was uns verheißen der himmlische Schall', 'Christus, der Herr, ist heute geboren', 'Kommet, das liebliche Kindlein zu schaun …'], othersCanAnswer: true })),

  // ---------------------------------------------------------------- Zahlen der Bibel: Entweder-Oder (Fangantworten aus ähnlichen Stellen)
  choice('zahlen', 'koenige', 4, 'Wie alt war Joas, als er König von Juda wurde?', ['7 Jahre', '8 Jahre', '12 Jahre', '16 Jahre'],
    'Sieben Jahre. (Josia war 8, Manasse 12 und Asarja 16.)', '2. Könige 12,1'),
  choice('zahlen', 'vaeter', 3, 'Wie alt war Isaak, als er Rebekka heiratete?', ['40 Jahre', '60 Jahre', '30 Jahre', '50 Jahre'],
    'Vierzig Jahre. (Mit 60 bekam er die Zwillinge Esau und Jakob.)', '1. Mose 25,20.26'),
  choice('zahlen', 'vaeter', 3, 'Wie alt war Joseph, als er vor dem Pharao stand?', ['30 Jahre', '17 Jahre', '37 Jahre', '40 Jahre'],
    'Dreißig Jahre. (Mit 17 hütete er noch die Herde, als er verkauft wurde.)', '1. Mose 37,2; 41,46'),
  choice('zahlen', 'richter', 5, 'Wie viele Israeliten fielen beim ersten, gescheiterten Angriff auf die Stadt Ai?', ['36', '32', '63', '46'],
    'Etwa 36 Mann – weil Achan etwas vom Verbannten genommen hatte.', 'Josua 7,1–5'),
  choice('zahlen', 'bibelkunde', 3, 'Wie viele wurden in Offenbarung 7 aus allen Stämmen Israels versiegelt?', ['144.000', '12.000', '120.000', '14.400'],
    '144.000 – je 12.000 aus jedem der zwölf Stämme.', 'Offenbarung 7,4–8'),
  choice('zahlen', 'mose', 4, 'Wie viele Älteste sollte Mose sammeln, damit sie mit ihm die Last des Volkes tragen?', ['70', '72', '12', '40'],
    'Siebzig Männer von den Ältesten Israels.', '4. Mose 11,16'),
  choice('zahlen', 'koenige', 3, 'Wie alt war David, als er König wurde?', ['30 Jahre', '40 Jahre', '17 Jahre', '33 Jahre'],
    'Dreißig Jahre – und er regierte vierzig Jahre (33 davon in Jerusalem).', '2. Samuel 5,4–5'),
  choice('zahlen', 'bibelkunde', 2, 'Wie viele Tore hat das Neue Jerusalem?', ['12', '10', '7', '24'],
    'Zwölf Tore, auf denen die Namen der zwölf Stämme stehen.', 'Offenbarung 21,12'),

  // ---------------------------------------------------------------- Essen und Trinken: offene Fragen (ohne Möglichkeiten)
  std('essen', 'mose', 1, 'Wie hieß das Brot, das Gott den Israeliten in der Wüste jeden Morgen schenkte?', 'Man (Schlachter: Manna)', '2. Mose 16,31'),
  std('essen', 'mose', 3, 'Was durfte in Israel an den sieben Tagen des Passafestes nicht gegessen werden?', 'Gesäuertes Brot (Brot mit Sauerteig)', '2. Mose 12,15'),
  std('essen', 'schoepfung', 3, 'Welche Frucht aßen Adam und Eva laut der Bibel vom verbotenen Baum?', 'Das sagt die Bibel nicht – nur „die Frucht“. Von einem Apfel steht da nichts.', '1. Mose 3,6',
    { notes: 'Fangfrage: „Apfel“ ist falsch.' }),
  std('essen', 'schoepfung', 2, 'Was trank Noah nach der Sintflut, sodass er aufgedeckt in seiner Hütte lag?', 'Wein (von seinem Weinberg)', '1. Mose 9,20–21'),
  std('essen', 'mose richter', 4, 'Was durfte ein Nasiräer – wie Simson – weder essen noch trinken?', 'Nichts vom Weinstock: keinen Wein, kein starkes Getränk, keinen Essig, keine Weinbeeren', '4. Mose 6,3'),
  std('essen', 'mose', 2, 'Warum konnten die Israeliten das Wasser in Mara nicht trinken?', 'Es war sehr bitter', '2. Mose 15,23'),
  std('essen', 'propheten frauen', 3, 'Was füllte die arme Witwe auf Elisas Wort in alle Gefäße, die sie sich geliehen hatte?', 'Öl – es floss, bis kein Gefäß mehr da war', '2. Könige 4,1–7'),
  std('essen', 'ostern', 4, 'Was gaben die Soldaten Jesus nach Matthäus auf Golgatha zu trinken, bevor sie ihn kreuzigten?', 'Essig mit Galle vermischt – er schmeckte es und wollte nicht trinken', 'Matthäus 27,33–34'),
  std('essen', 'jesus', 4, 'Vor welchem „Sauerteig“ sollten sich die Jünger hüten?', 'Vor dem Sauerteig der Pharisäer und Sadduzäer – gemeint war ihre Lehre', 'Matthäus 16,6–12'),
  std('essen', 'vaeter', 3, 'Was ließ Joseph seinen Brüdern heimlich oben in die Getreidesäcke legen?', 'Ihr Geld', '1. Mose 42,25–27'),
  std('essen', 'propheten', 5, 'Welche Familie trank laut Jeremia nie Wein, weil ihr Stammvater Jonadab es verboten hatte?', 'Die Rechabiter', 'Jeremia 35,1–6'),
  std('essen', 'mose', 4, 'Wie viele Schaubrote (Kuchen) lagen auf dem Tisch im Heiligtum?', 'Zwölf – in zwei Reihen zu je sechs', '3. Mose 24,5–6'),
  std('essen', 'paulus', 4, 'Was soll man laut Römer 12 tun, wenn der Feind hungert oder Durst hat?', 'Ihm zu essen und zu trinken geben – „so wirst du feurige Kohlen auf sein Haupt sammeln“', 'Römer 12,20'),
  std('essen', 'mose', 5, 'Durften die Israeliten nach dem Gesetz Heuschrecken essen?', 'Ja – bestimmte Heuschrecken waren ausdrücklich erlaubt', '3. Mose 11,21–22', { notes: 'Fangfrage: Viele denken, Insekten waren alle verboten.' }),
  std('essen', 'mose', 4, 'Womit sollte jedes Speisopfer gewürzt sein?', 'Mit Salz – dem „Salz des Bundes“', '3. Mose 2,13'),
  std('essen', 'jesus', 1, '„Der Mensch lebt nicht vom … allein“ – wovon?', 'Vom Brot', 'Matthäus 4,4'),
  std('essen', 'jesus', 2, 'Wie lange fastete Jesus in der Wüste, bevor der Versucher kam?', 'Vierzig Tage und vierzig Nächte', 'Matthäus 4,1–2'),
  std('essen', 'richter', 3, 'Wie lautete Simsons Rätsel über den Honig im Löwen?', '„Speise ging von dem Fresser und Süßigkeit von dem Starken.“', 'Richter 14,14'),
  std('essen', 'vaeter', 4, 'Wie viel mehr zu essen bekam Benjamin als seine Brüder an Josephs Tisch?', 'Fünfmal so viel', '1. Mose 43,34'),
  std('essen', 'propheten', 2, 'Wie viele Tage lang wollten Daniel und seine Freunde zur Probe nur Gemüse essen und Wasser trinken?', 'Zehn Tage', 'Daniel 1,12'),
];
