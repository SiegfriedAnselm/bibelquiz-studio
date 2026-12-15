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

export default [
  // ---------------------------------------------------------------- Schätzen: Zahlen, die keiner weiß
  est('zahlen', 'bibelkunde', 4, 'Wie viele Verse hat das Neue Testament?', '7.956 Verse (in der Lutherbibel 1912 gezählt)', 7956, GEZAEHLT),
  est('zahlen', 'bibelkunde', 4, 'Wie viele Kapitel hat das Alte Testament?', '929 Kapitel', 929, GEZAEHLT),
  est('zahlen', 'bibelkunde', 5, 'Wie viele Verse hat das Buch der Psalmen zusammen?', '2.461 Verse (in der Lutherbibel 1912 gezählt)', 2461, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie viele Wörter hat die ganze Lutherbibel 1912 ungefähr?', 'Rund 700.000 Wörter (gezählt: 699.574)', 699574, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie oft steht „Fürchte dich nicht“ in der Bibel?', '58-mal (dazu 32-mal „Fürchtet euch nicht“)', 58, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie oft kommt der Name „David“ in der Bibel vor?', '804-mal (nur die Form „David“, ohne „Davids“)', 804, GEZAEHLT),
  est('schaetzen', 'bibelkunde jesus', 5, 'Wie oft kommt der Name „Jesus“ in der Bibel vor?', '657-mal (nur die Form „Jesus“, ohne „Jesu“)', 657, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 4, 'Wie oft steht „Halleluja“ in der Bibel?', '25-mal', 25, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie oft kommt das Wort „Esel“ in der Bibel vor?', '86-mal (nur genau „Esel“, ohne Eselin)', 86, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie oft kommt das Wort „Liebe“ in der Bibel vor?', '183-mal (nur genau „Liebe“)', 183, GEZAEHLT),
  est('zahlen', 'mose bibelkunde', 4, 'Wie viele wehrfähige Männer zählte Mose bei der ersten Volkszählung in der Wüste?', '603.550 Männer', 603550, '4. Mose 1,45–46'),
  est('zahlen', 'koenige bibelkunde', 4, 'Wie viele Sprüche hat Salomo gedichtet?', '3.000 Sprüche', 3000, '1. Könige 5,12'),
  est('schaetzen', 'koenige', 5, 'Wie viele Lieder hat Salomo gedichtet?', '1.005 Lieder', 1005, '1. Könige 5,12'),
  est('zahlen', 'koenige frauen', 4, 'Über wie viele Länder herrschte König Ahasveros (im Buch Esther)?', '127 Länder', 127, 'Esther 1,1'),
  est('schaetzen', 'koenige', 5, 'Wie viele Tage lang zeigte König Ahasveros den Fürsten seinen Reichtum?', '180 Tage', 180, 'Esther 1,3–4'),
  est('zahlen', 'koenige', 5, 'Wie viel Lot wog der Panzer von Goliath?', '5.000 Lot Erz', 5000, '1. Samuel 17,5'),
  est('zahlen', 'koenige', 5, 'Wie viel Lot wog Absaloms Haar, wenn man es einmal im Jahr abschor?', '200 Lot', 200, '2. Samuel 14,26'),
  est('schaetzen', 'koenige', 5, 'Wie viele Schafe opferte Salomo bei der Einweihung des Tempels?', '120.000 Schafe (dazu 22.000 Ochsen)', 120000, '1. Könige 8,63'),
  est('zahlen', 'propheten', 3, 'Wie viele Ellen hoch war das goldene Bild von Nebukadnezar?', '60 Ellen (und 6 Ellen breit)', 60, 'Daniel 3,1'),
  est('zahlen', 'koenige', 4, 'Wie viele Jahre baute Salomo an seinem eigenen Palast?', '13 Jahre', 13, '1. Könige 7,1'),
  est('schaetzen', 'bibelkunde', 4, 'Wie viele Schafe hatte Hiob, nachdem Gott ihn wieder gesegnet hatte?', '14.000 Schafe', 14000, 'Hiob 42,12'),
  est('zahlen', 'richter', 5, 'Wie viele Ephraimiter wurden an den Furten des Jordan getötet, weil sie „Schiboleth“ nicht richtig sagen konnten?', '42.000', 42000, 'Richter 12,5–6'),
  est('zahlen', 'richter', 4, 'Wie viele Söhne hatte Gideon?', '70 Söhne', 70, 'Richter 8,30'),
  est('zahlen', 'vaeter', 4, 'Wie alt wurde Jakob?', '147 Jahre', 147, '1. Mose 47,28'),
  est('zahlen', 'koenige', 4, 'Wie alt war Josia, als er König wurde?', '8 Jahre', 8, '2. Könige 22,1'),
  est('zahlen', 'mose', 5, 'Wie viele Ellen lang war die Bundeslade?', 'Zweieinhalb Ellen (2,5)', 2.5, '2. Mose 25,10'),

  // ---------------------------------------------------------------- Bibelwissen: harte Brocken
  std('wissen', 'koenige frauen bibelkunde', 5, 'In welchem Buch der Bibel kommen die Wörter „Gott“ und „HERR“ kein einziges Mal vor?', 'Esther', 'Buch Esther (Lutherbibel 1912 durchsucht)'),
  std('wissen', 'propheten', 4, 'Wie hieß der Diener von Elisa, der heimlich Geschenke von Naeman nahm und dafür aussätzig wurde?', 'Gehasi', '2. Könige 5,20–27'),
  std('wissen', 'richter koenige', 4, 'Wie hieß der Großvater von König David?', 'Obed (der Sohn von Boas und Ruth)', 'Ruth 4,17'),
  std('wissen', 'paulus frauen', 5, 'Wie hießen die Großmutter und die Mutter von Timotheus?', 'Lois und Eunike', '2. Timotheus 1,5', { notes: 'Volle Punkte für beide Namen, halbe für einen.' }),
  std('wissen', 'richter', 4, 'Welcher König war so fett, dass das Fett Ehuds Schwert samt Heft umschloss?', 'Eglon, der König der Moabiter', 'Richter 3,17–22'),
  std('wissen', 'richter', 5, 'Welchem König hieb man die Daumen an Händen und Füßen ab – so wie er es vorher selbst 70 Königen angetan hatte?', 'Adoni-Besek', 'Richter 1,6–7'),
  std('wissen', 'koenige', 5, 'Wie hießen die beiden bösen Söhne des Priesters Eli, die am selben Tag starben?', 'Hophni und Pinehas', '1. Samuel 2,34; 4,11'),
  std('wissen', 'mose', 5, 'Wie hießen die Söhne Aarons, die fremdes Feuer vor den HERRN brachten und verbrannten?', 'Nadab und Abihu', '3. Mose 10,1–2'),
  std('wissen', 'mose', 4, 'Wer wurde samt seiner Rotte von der Erde verschlungen, weil er sich gegen Mose und Aaron auflehnte?', 'Korah (mit Dathan und Abiram)', '4. Mose 16,1.31–33'),
  std('wissen', 'paulus', 4, 'Wie hieß der Zauberer in Samarien, der die Gabe des Heiligen Geistes mit Geld kaufen wollte?', 'Simon (der Zauberer)', 'Apostelgeschichte 8,9.18–20'),
  std('wissen', 'propheten', 5, 'Welcher Prophet musste 390 Tage auf der linken und 40 Tage auf der rechten Seite liegen?', 'Hesekiel', 'Hesekiel 4,4–6'),
  std('wissen', 'propheten', 5, 'Welcher Prophet ging drei Jahre nackt und barfuß als Zeichen gegen Ägypten und Mohrenland?', 'Jesaja', 'Jesaja 20,2–3'),
  std('wissen', 'propheten', 5, 'Welcher König zerschnitt die Schriftrolle Jeremias Stück für Stück und warf sie ins Kohlenfeuer?', 'Jojakim', 'Jeremia 36,22–23.28'),
  std('wissen', 'koenige propheten', 5, 'Welcher letzte König von Juda musste zusehen, wie seine Söhne getötet wurden, und wurde dann geblendet?', 'Zedekia', '2. Könige 25,7'),
  std('wissen', 'koenige', 4, 'Wie hieß der Mann, dessen Weinberg sich Isebel mit falschen Zeugen für Ahab holte?', 'Naboth', '1. Könige 21,1–16'),
  std('wissen', 'koenige frauen', 4, 'Was fand man von Isebel noch, nachdem die Hunde sie gefressen hatten?', 'Nur den Schädel, die Füße und die flachen Hände', '2. Könige 9,35–36'),

  // ---------------------------------------------------------------- Wer bin ich?
  reveal('werbinich', 'mose', 4, WER, [
    'Ich war Priester in Midian.',
    'Ich hatte sieben Töchter.',
    'Eine meiner Töchter heiratete einen Flüchtling aus Ägypten.',
    'Ich riet meinem Schwiegersohn, Richter einzusetzen, damit er nicht alles allein tragen muss.',
    'Mein Schwiegersohn führte Israel aus Ägypten.',
  ], 'Jethro, der Schwiegervater des Mose', '2. Mose 2,16–21; 3,1; 18,13–24'),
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
  emoji('emoji', 'paulus', 5, GESCHICHTE, ['🧑🪟', '🗣️⏳', '😴💤', '⬇️💥', '🙏❤️'], 'Eutychus fällt aus dem Fenster', 'Apostelgeschichte 20,7–12'),
  emoji('emoji', 'propheten', 4, GESCHICHTE, ['👑🍷🎉', '✋🧱', '😱', '📖❓', '💀🌙'], 'Belsazars Gastmahl und die Schrift an der Wand', 'Daniel 5,1–30'),
  emoji('emoji', 'paulus', 4, GESCHICHTE, ['⛓️😴', '🌙👼', '⛓️💥', '🚪✊', '👧😃🏃‍♀️'], 'Petrus wird aus dem Gefängnis befreit', 'Apostelgeschichte 12,6–16'),

  // ---------------------------------------------------------------- Entweder-Oder
  choice('choice', 'paulus', 3, 'Was war Lukas von Beruf?', ['Arzt', 'Zöllner', 'Fischer', 'Teppichmacher'], 'Arzt.', 'Kolosser 4,14'),
  choice('choice', 'paulus', 3, 'Was war Paulus von Beruf?', ['Teppichmacher', 'Zimmermann', 'Gerber', 'Fischer'], 'Teppichmacher (Zeltmacher).', 'Apostelgeschichte 18,3'),
  choice('choice', 'propheten wunder', 3, 'Wie oft musste Naeman im Jordan untertauchen?', ['siebenmal', 'dreimal', 'zwölfmal', 'einmal'], 'Siebenmal.', '2. Könige 5,14'),
  choice('choice', 'koenige', 3, 'Wie starb König Saul?', ['Er fiel in sein eigenes Schwert', 'Ein Pfeil traf ihn ins Herz', 'Er wurde gesteinigt', 'Er ertrank im Jordan'], 'Er nahm sein Schwert und fiel hinein.', '1. Samuel 31,4'),
  choice('choice', 'koenige frauen', 3, 'Wie half Michal David, vor Saul zu fliehen?', ['Sie ließ ihn durchs Fenster hinab', 'Sie versteckte ihn in einem Weinfass', 'Sie gab ihm ein Pferd des Königs', 'Sie verkleidete ihn als Magd'], 'Sie ließ ihn durchs Fenster hinab.', '1. Samuel 19,12'),
  choice('choice', 'koenige', 3, 'Wie starb der Priester Eli?', ['Er fiel rückwärts vom Stuhl und brach sich das Genick', 'Ein Löwe tötete ihn', 'Er starb an der Pest', 'Er fiel im Krieg gegen die Philister'], 'Er fiel rückwärts vom Stuhl und brach den Hals.', '1. Samuel 4,18'),
  choice('choice', 'richter', 3, 'Womit erschlug Samgar 600 Philister?', ['mit einem Ochsenstecken', 'mit einem Eselskinnbacken', 'mit einer Schleuder', 'mit einem Zeltpflock'], 'Mit einem Ochsenstecken.', 'Richter 3,31'),
  choice('choice', 'koenige', 3, 'Was geschah mit Usa, als er die Bundeslade festhielt?', ['Gott schlug ihn, und er starb', 'Er wurde aussätzig', 'Er wurde blind', 'Ihm geschah nichts'], 'Gott schlug ihn, und er starb bei der Lade.', '2. Samuel 6,6–7'),

  // ---------------------------------------------------------------- Die Ersten
  std('ersten', 'schoepfung', 4, 'Wer war der erste „gewaltige Jäger vor dem HERRN“?', 'Nimrod', '1. Mose 10,8–9'),
  std('ersten', 'schoepfung', 5, 'Von wem stammen alle Geiger und Pfeifer ab?', 'Jubal', '1. Mose 4,21'),
  std('ersten', 'schoepfung', 5, 'Wer war der erste Meister in allerlei Erz- und Eisenwerk?', 'Thubalkain', '1. Mose 4,22'),
  std('ersten', 'schoepfung', 3, 'Wer pflanzte als Erster einen Weinberg – und wurde davon betrunken?', 'Noah (nach der Sintflut)', '1. Mose 9,20–21'),
  std('ersten', 'schoepfung', 5, 'Wer baute die erste Stadt – und wie hieß sie?', 'Kain; die Stadt hieß Henoch (nach seinem Sohn)', '1. Mose 4,17', { notes: 'Volle Punkte für beides, halbe für Kain allein.' }),
  kids(std('ersten', 'schoepfung', 1, 'Was schuf Gott ganz am Anfang?', 'Himmel und Erde', '1. Mose 1,1')),
  kids(std('ersten', 'schoepfung', 2, 'Wer war die erste Frau?', 'Eva', '1. Mose 3,20')),

  // ---------------------------------------------------------------- Orte der Bibel
  reveal('orte', 'richter koenige', 5, ORT, [
    'Meine Bewohner kamen mit alten Schuhen und schimmligem Brot, um Josua zu täuschen.',
    'Josua schloss trotzdem einen Bund mit uns.',
    'Über mir stand die Sonne still.',
    'Salomo opferte hier tausend Brandopfer.',
    'Hier erschien Gott Salomo im Traum.',
  ], 'Gibeon', 'Josua 9,3–15; 10,12; 1. Könige 3,4–5'),
  reveal('orte', 'propheten', 4, ORT, [
    'Ich lag weit im Westen, am anderen Ende des Meeres.',
    'Salomos Schiffe fuhren zu mir.',
    'Ein Prophet kaufte sich eine Schiffsfahrkarte zu mir.',
    'Er kam nie bei mir an – ein großer Fisch hatte andere Pläne.',
  ], 'Tharsis', 'Jona 1,3; 1. Könige 10,22'),
  reveal('orte', 'paulus', 4, ORT, [
    'Hier rief man zwei Stunden lang: „Groß ist die Diana!“',
    'Ein Goldschmied namens Demetrius stiftete einen Aufruhr an.',
    'Zauberer verbrannten hier ihre Bücher.',
    'Paulus schrieb dieser Gemeinde einen Brief über die geistliche Waffenrüstung.',
  ], 'Ephesus', 'Apostelgeschichte 19,19–34; Epheser 6,11'),
  kids(std('orte', 'jesus', 1, 'In welchem Fluss wurde Jesus getauft?', 'Im Jordan', 'Matthäus 3,13')),
  kids(std('orte', 'ostern', 1, 'In welche Stadt ritt Jesus auf einem Esel ein?', 'Jerusalem', 'Matthäus 21,1–10')),

  // ---------------------------------------------------------------- Frauen der Bibel
  reveal('frauenraten', 'koenige frauen', 5, WER, [
    'Ich war eine Nebenfrau von König Saul.',
    'Meine beiden Söhne wurden mit anderen auf einem Berg aufgehängt.',
    'Ich breitete einen Sack auf einem Felsen aus.',
    'Von der Ernte bis zum Regen ließ ich weder Vögel noch Tiere an die Toten.',
    'König David hörte davon und ließ die Gebeine begraben.',
  ], 'Rizpa', '2. Samuel 21,8–14'),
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
  std('paare', 'richter frauen', 5, 'Lappidoth und …?', 'Debora', 'Richter 4,4'),
  std('paare', 'paulus frauen', 5, 'Felix und …? (seine jüdische Frau)', 'Drusilla', 'Apostelgeschichte 24,24'),
  std('paare', 'paulus frauen', 5, 'Agrippa und …? (die mit ihm Paulus anhörte)', 'Bernice', 'Apostelgeschichte 25,13.23'),
  std('paare', 'mose frauen', 5, 'Amram und …? (die Eltern von Mose)', 'Jochebed', '2. Mose 6,20'),
  kids(std('paare', 'weihnachten', 1, 'Maria und …? (ihr Verlobter)', 'Joseph', 'Matthäus 1,18')),

  // ---------------------------------------------------------------- Wunder Jesu
  std('wunderjesu', 'wunder jesus', 4, 'Wie viele Körbe blieben bei der Speisung der Viertausend übrig?', 'Sieben Körbe', 'Markus 8,8–9'),
  std('wunderjesu', 'wunder jesus', 4, 'Was rief Jesus der toten Tochter des Jairus zu?', '„Talitha kumi!“ (Mägdlein, stehe auf!)', 'Markus 5,41'),
  std('wunderjesu', 'wunder jesus', 5, 'Welches Wort sprach Jesus, als er den Taubstummen heilte?', '„Hephatha!“ (Tu dich auf!)', 'Markus 7,34'),
  kids(std('wunderjesu', 'wunder jesus', 1, 'Worauf ging Jesus in der Nacht zu seinen Jüngern?', 'Auf dem Wasser (auf dem See)', 'Matthäus 14,25')),
  kids(std('wunderjesu', 'wunder jesus', 1, 'Wie viele Männer machte Jesus mit fünf Broten und zwei Fischen satt?', 'Etwa 5000 Männer (dazu Frauen und Kinder)', 'Matthäus 14,17–21')),

  // ---------------------------------------------------------------- Tiere der Bibel
  std('tiere', 'paulus koenige', 4, 'Von welchen Tieren wurde Herodes gefressen, weil er Gott nicht die Ehre gab?', 'Von Würmern', 'Apostelgeschichte 12,21–23'),
  std('tiere', 'mose', 5, 'Welche Tiere kamen bei der dritten Plage über Ägypten, als Aaron in den Staub schlug?', 'Stechmücken', '2. Mose 8,12–13'),
  std('tiere', 'mose', 3, 'Welche Tiere schickte Gott unter das murrende Volk in der Wüste?', 'Feurige Schlangen', '4. Mose 21,6'),
  std('tiere', 'koenige propheten', 5, 'Welches Tier tötete den ungehorsamen Propheten aus Juda – und blieb dann neben dem Esel stehen?', 'Ein Löwe', '1. Könige 13,24'),
  std('tiere', 'koenige', 4, 'Welche Tiere leckten das Blut von König Ahab auf?', 'Hunde', '1. Könige 22,38'),

  kids(std('tiere', 'jesus', 1, 'Welches Tier suchte der Hirte im Gleichnis, bis er es fand?', 'Ein verlorenes Schaf', 'Lukas 15,4–6')),
  kids(std('tiere', 'schoepfung', 2, 'Was sollte Adam mit allen Tieren machen, die Gott zu ihm brachte?', 'Ihnen Namen geben', '1. Mose 2,19–20')),

  // ---------------------------------------------------------------- Essen und Trinken
  choice('essen', 'propheten', 5, 'Was brachte „den Tod in den Topf“ der Prophetenjünger?',
    ['Koloquinten (wilde Ranken)', 'verdorbenes Fleisch', 'giftige Pilze', 'bittere Kräuter'], 'Koloquinten von wilden Ranken.', '2. Könige 4,38–41'),
  choice('essen', 'propheten', 5, 'Was sollte Hesekiel als Zeichen essen – gebacken auf Mist?',
    ['Gerstenkuchen', 'Weizenbrot mit Honig', 'ungesäuerte Fladen aus Hirse', 'Feigenkuchen'], 'Gerstenkuchen – auf Kuhmist gebacken (Gott erlaubte ihm Kuhmist statt Menschenmist).', 'Hesekiel 4,12–15'),
  choice('essen', 'bibelkunde', 5, 'Was musste Johannes in seiner Offenbarung aufessen?',
    ['ein Büchlein', 'einen glühenden Stein', 'eine Handvoll Manna', 'einen Honigkuchen'], 'Ein Büchlein – süß wie Honig im Mund, bitter im Bauch.', 'Offenbarung 10,9–10'),
  kids(choice('essen', 'jesus wunder', 1, 'Was wurde bei der Hochzeit zu Kana aus dem Wasser?',
    ['Wein', 'Milch', 'Saft', 'Öl'], 'Wein.', 'Johannes 2,9')),
  kids(choice('essen', 'mose', 1, 'Wie hieß das Brot vom Himmel in der Wüste?',
    ['Manna', 'Matze', 'Mehlbrei', 'Honigkuchen'], 'Manna (bei Luther 1912: „Man“).', '2. Mose 16,31')),

  // ---------------------------------------------------------------- Wer sagte das?
  std('zitate', 'koenige', 3, '„Du bist der Mann!“', 'Nathan (zu David)', '2. Samuel 12,7'),
  std('zitate', 'ostern', 4, '„Sein Blut komme über uns und über unsre Kinder!“', 'Das ganze Volk (vor Pilatus)', 'Matthäus 27,25'),
  std('zitate', 'ostern', 3, '„HERR, gedenke an mich, wenn du in dein Reich kommst!“', 'Der Übeltäter (Schächer) am Kreuz', 'Lukas 23,39–42'),
  std('zitate', 'jesus', 3, '„Was kann von Nazareth Gutes kommen?“', 'Nathanael', 'Johannes 1,46'),
  std('zitate', 'ostern', 3, '„Wahrlich, dieser ist Gottes Sohn gewesen!“', 'Der Hauptmann (unter dem Kreuz)', 'Matthäus 27,54'),
  std('zitate', 'jesus frauen', 3, '„Gib mir her auf einer Schüssel das Haupt Johannes des Täufers!“', 'Die Tochter der Herodias', 'Matthäus 14,6–8'),
  std('zitate', 'mose', 4, '„Der HERR wird für euch streiten, und ihr werdet stille sein.“', 'Mose (am Schilfmeer)', '2. Mose 14,13–14'),
  std('zitate', 'koenige', 5, '„Gehorsam ist besser denn Opfer.“', 'Samuel (zu Saul)', '1. Samuel 15,22'),
  std('zitate', 'koenige propheten', 5, '„Bist du, der Israel verwirrt?“', 'Ahab (zu Elia)', '1. Könige 18,17'),
  std('zitate', 'koenige propheten', 4, '„Wie lange hinkt ihr auf beide Seiten?“', 'Elia (auf dem Karmel)', '1. Könige 18,21'),
  kids(std('zitate', 'weihnachten', 1, '„Fürchte dich nicht, Maria!“', 'Der Engel Gabriel', 'Lukas 1,26–30')),
  kids(std('zitate', 'jesus', 1, '„Lasset die Kindlein zu mir kommen und wehret ihnen nicht.“', 'Jesus (zu den Jüngern)', 'Markus 10,14')),

  // ---------------------------------------------------------------- Vers ergänzen
  std('verse', 'bibelkunde', 3, '„Befiehl dem HERRN deine Wege …“', '„und hoffe auf ihn; er wird’s wohl machen.“', 'Psalm 37,5'),
  std('verse', 'bibelkunde paulus', 4, '„Seid fröhlich in Hoffnung, …“', '„geduldig in Trübsal, haltet an am Gebet.“', 'Römer 12,12'),
  std('verse', 'bibelkunde', 3, '„Lobe den HERRN, meine Seele, und …“', '„vergiß nicht, was er dir Gutes getan hat!“', 'Psalm 103,2'),
  std('verse', 'bibelkunde', 4, '„Gott ist die Liebe; und wer in der Liebe bleibt, …“', '„der bleibt in Gott und Gott in ihm.“', '1. Johannes 4,16'),
  std('verse', 'bibelkunde jesus', 3, '„Selig sind, die reines Herzens sind; …“', '„denn sie werden Gott schauen.“', 'Matthäus 5,8'),

  // ---------------------------------------------------------------- Neue Namen
  std('namen', 'paulus', 5, 'Welchen Beinamen hatte Joseph Barsabas, der mit Matthias zur Wahl stand?', 'Just (Justus)', 'Apostelgeschichte 1,23'),

  // ---------------------------------------------------------------- Blitzrunden: Bibelbücher
  blitz('bibelkunde', 1, [
    ['Wie heißt das erste Buch der Bibel?', '1. Mose'], ['Wie heißt das letzte Buch der Bibel?', 'Offenbarung'],
    ['Wie heißt das erste Buch des NT?', 'Matthäus'], ['In welchem Evangelium sind die Hirten auf dem Feld?', 'Lukas'],
    ['In welchem Buch stehen die meisten Lieder Davids?', 'Psalmen'],
  ]),
  blitz('bibelkunde', 2, [
    ['Wer ist die Hauptperson im Buch Ruth – Ruth oder Esther?', 'Ruth'], ['Welches Evangelium hat die wenigsten Kapitel?', 'Markus'],
    ['Wie heißt das Buch mit den Sprüchen Salomos?', 'Sprüche'], ['In welchem Buch steht die Arche Noah?', '1. Mose'],
    ['In welchem Buch steht die Geburt von Mose?', '2. Mose'],
  ]),
  blitz('bibelkunde', 3, [
    ['In welchem Buch steht die Geschichte von Ehud und Eglon?', 'Richter'], ['In welchem Buch fällt Eutychus aus dem Fenster?', 'Apostelgeschichte'],
    ['In welchem Buch steht der Psalm „Der HERR ist mein Hirte“?', 'Psalmen'], ['In welchem Buch steht „Alles hat seine Zeit“?', 'Prediger'],
    ['In welchem Buch wird Jerusalems Mauer neu gebaut?', 'Nehemia'],
  ]),
  blitz('bibelkunde', 4, [
    ['In welchem Buch stehen die drei Männer im Feuerofen?', 'Daniel'], ['In welchem Buch wird Saulus bekehrt?', 'Apostelgeschichte'],
    ['In welchem Buch kämpft Simson?', 'Richter'], ['In welchem Buch steht die Hexe (Wahrsagerin) von Endor?', '1. Samuel'],
    ['In welchem Buch wird Naeman gesund?', '2. Könige'],
  ]),
  blitz('bibelkunde', 5, [
    ['Was kommt vor Jona?', 'Obadja'], ['Was kommt nach Zephanja?', 'Haggai'], ['Was kommt nach Kolosser?', '1. Thessalonicher'],
    ['Was kommt vor Hebräer?', 'Philemon'], ['Was kommt nach den Klageliedern?', 'Hesekiel'],
  ]),
  blitz('bibelkunde', 5, [
    ['Welches Buch hat die meisten Kapitel?', 'Psalmen'], ['Welches Buch im NT hat nur 13 Verse?', '2. Johannes'],
    ['In welchem Buch steht das Wort „Schiboleth“?', 'Richter'], ['Was steht zwischen Haggai und Maleachi?', 'Sacharja'],
    ['In welchem Buch steht der Brief an die Gemeinde in Laodizea?', 'Offenbarung'],
  ]),
  // ---------------------------------------------------------------- Runde 2 (15.12.2026)
  // Schätzen: unbekannte Zahlen
  est('schaetzen', 'bibelkunde', 4, 'Wie viele Verse hat das Alte Testament?', '23.141 Verse (in der Lutherbibel 1912 gezählt)', 23141, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie oft kommt das Wort „Engel“ in der Bibel vor?', '266-mal (nur genau „Engel“)', 266, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie oft kommt das Wort „Gnade“ in der Bibel vor?', '253-mal', 253, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie oft kommt das Wort „Teufel“ in der Bibel vor?', '90-mal (nur genau „Teufel“)', 90, GEZAEHLT),
  est('schaetzen', 'bibelkunde', 5, 'Wie oft kommt das Wort „Himmel“ in der Bibel vor?', '606-mal (nur genau „Himmel“)', 606, GEZAEHLT),
  est('zahlen', 'schoepfung', 4, 'Wie alt wurde Adam?', '930 Jahre', 930, '1. Mose 5,5'),
  est('zahlen', 'schoepfung', 4, 'Wie viele Jahre lebte Henoch, bevor Gott ihn wegnahm?', '365 Jahre', 365, '1. Mose 5,23–24'),
  est('zahlen', 'vaeter', 4, 'Wie alt wurde Isaak?', '180 Jahre', 180, '1. Mose 35,28'),
  est('zahlen', 'vaeter frauen', 4, 'Wie alt wurde Sara?', '127 Jahre', 127, '1. Mose 23,1'),
  est('zahlen', 'mose', 5, 'Wie alt war Aaron, als er auf dem Berg Hor starb?', '123 Jahre', 123, '4. Mose 33,39'),
  est('zahlen', 'richter', 4, 'Wie alt wurde Josua?', '110 Jahre', 110, 'Josua 24,29'),
  est('schaetzen', 'propheten', 5, 'Wie viele Menschen kehrten mit Serubabel aus Babel zurück (die ganze Gemeinde, ohne Knechte)?', '42.360', 42360, 'Esra 2,64'),
  est('zahlen', 'vaeter', 5, 'Mit wie vielen bewaffneten Knechten jagte Abram den Königen nach, die Lot gefangen hatten?', '318 Knechte', 318, '1. Mose 14,14'),
  est('schaetzen', 'koenige', 5, 'Wie viele Wagenpferde hatte König Salomo?', '40.000 Wagenpferde (und 12.000 Reiter)', 40000, '1. Könige 5,6'),
  est('zahlen', 'koenige', 5, 'Wie viele Zentner Gold bekam Salomo in einem Jahr?', '666 Zentner', 666, '1. Könige 10,14'),
  est('schaetzen', 'koenige propheten', 5, 'Wie viele Assyrer erschlug der Engel des HERRN in einer Nacht vor Jerusalem?', '185.000 Mann', 185000, '2. Könige 19,35'),
  est('zahlen', 'koenige', 4, 'Wie viele Finger und Zehen zusammen hatte der lange Mann aus Gath?', '24 (je sechs an Händen und Füßen)', 24, '2. Samuel 21,20'),
  est('zahlen', 'koenige', 5, 'Wie viele Feinde erschlug Davids Held Jasobeam auf einmal mit seinem Spieß?', '800', 800, '2. Samuel 23,8'),
  est('zahlen', 'richter', 5, 'Auf wie vielen Eselsfüllen ritten die Söhne und Enkel des Richters Abdon?', 'Auf 70 Eselsfüllen (40 Söhne und 30 Enkel)', 70, 'Richter 12,13–14'),

  // Bibelwissen
  std('wissen', 'koenige', 5, 'In wessen Haus blieb die Bundeslade drei Monate – und das ganze Haus wurde gesegnet?', 'Obed-Edom, der Gathiter', '2. Samuel 6,10–11'),
  std('wissen', 'koenige', 5, 'Wer erschlug Lahemi, den Bruder Goliaths?', 'Elhanan, der Sohn Jairs', '1. Chronik 20,5'),
  std('wissen', 'koenige', 5, 'Welchem König von Juda trat nach zwei Jahren Krankheit das Eingeweide heraus, so dass er starb?', 'Joram', '2. Chronik 21,5.18–19'),
  std('wissen', 'koenige', 5, 'Welcher Hohepriester fand unter König Josia das Gesetzbuch im Tempel?', 'Hilkia', '2. Könige 22,8'),
  std('wissen', 'bibelkunde', 5, 'Welcher der Freunde Hiobs redete als Erster?', 'Eliphas von Theman', 'Hiob 4,1'),
  std('wissen', 'bibelkunde', 5, 'Wie hieß der junge Mann, der nach den drei Freunden zornig auf Hiob wurde und lange redete?', 'Elihu', 'Hiob 32,2–6'),
  std('wissen', 'paulus', 5, 'Wie heißt die Insel Malta in der Lutherbibel 1912?', 'Melite', 'Apostelgeschichte 28,1'),
  std('wissen', 'richter', 4, 'Was trug Simson um Mitternacht auf seinen Schultern auf einen Berg?', 'Die Türen des Stadttors von Gaza – samt Pfosten und Riegeln', 'Richter 16,1–3'),
  std('wissen', 'richter frauen', 4, 'Wie starb Abimelech, der Sohn Gideons, vor der Burg von Thebez?', 'Eine Frau warf ihm einen Mühlstein auf den Kopf', 'Richter 9,50–54'),
  std('wissen', 'koenige', 4, 'Wie wurde Ahab tödlich verwundet, obwohl er sich verkleidet hatte?', 'Ein Mann schoss aufs Geratewohl einen Pfeil zwischen Panzer und Wehrgehänge', '1. Könige 22,30–35'),

  // Wer sagte das?
  std('zitate', 'jesus wunder', 3, '„Was ist das für ein Mann, daß ihm Wind und Meer gehorsam ist?“', 'Die Menschen im Schiff (die Jünger)', 'Matthäus 8,23–27'),
  std('zitate', 'jesus frauen', 3, '„Gib mir zu trinken!“ (am Brunnen)', 'Jesus (zur Frau aus Samarien)', 'Johannes 4,7'),
  std('zitate', 'weihnachten frauen', 3, '„Meine Seele erhebt den HERRN …“', 'Maria (bei Elisabeth)', 'Lukas 1,46'),
  std('zitate', 'bibelkunde', 4, '„Ich weiß, daß mein Erlöser lebt.“', 'Hiob (mitten in seinem Leiden)', 'Hiob 19,25'),
  std('zitate', 'vaeter', 5, '„Sollte dem HERRN etwas unmöglich sein?“', 'Der HERR (zu Abraham, weil Sara lachte)', '1. Mose 18,13–14'),
  std('zitate', 'ostern', 3, '„Nicht mein, sondern dein Wille geschehe!“', 'Jesus (am Ölberg, in Gethsemane)', 'Lukas 22,39–42'),
  std('zitate', 'ostern', 4, '„Ich habe übel getan, daß ich unschuldig Blut verraten habe.“', 'Judas Ischariot', 'Matthäus 27,3–4'),

  // Wer gehört zusammen?
  std('paare', 'koenige frauen', 3, 'Mardochai und …? (seine Pflegetochter)', 'Esther (Hadassa)', 'Esther 2,7'),
  std('paare', 'mose', 3, 'Josua und …? (die zwei treuen Kundschafter)', 'Kaleb', '4. Mose 14,6'),
  std('paare', 'vaeter', 3, 'Manasse und …? (die Söhne Josephs)', 'Ephraim', '1. Mose 41,51–52'),
  std('paare', 'vaeter', 5, 'Perez und …? (die Zwillinge der Thamar)', 'Serah', '1. Mose 38,27–30'),
  std('paare', 'mose paulus', 5, 'Jannes und …? (die Zauberer, die Mose widerstanden)', 'Jambres', '2. Timotheus 3,8'),
  std('paare', 'mose', 5, 'Eldad und …? (die im Lager weissagten)', 'Medad', '4. Mose 11,26'),
  std('paare', 'paulus frauen', 5, 'Evodia und …? (die Paulus ermahnte, eines Sinnes zu sein)', 'Syntyche', 'Philipper 4,2'),

  // Die Ersten
  std('ersten', 'koenige', 4, 'Wer war der erste König von Juda nach der Teilung des Reiches?', 'Rehabeam', '1. Könige 12,17'),
  std('ersten', 'paulus', 4, 'In welcher Stadt in Mazedonien predigte Paulus als Erstes in Europa?', 'Philippi', 'Apostelgeschichte 16,11–14'),
  std('ersten', 'mose', 2, 'Was war die erste Plage in Ägypten?', 'Das Wasser wurde zu Blut', '2. Mose 7,20'),
  std('ersten', 'schoepfung', 3, 'Welchen Vogel ließ Noah zuerst aus der Arche fliegen?', 'Einen Raben', '1. Mose 8,6–7'),
  std('ersten', 'paulus', 5, 'Welches ist laut Paulus das erste Gebot, das eine Verheißung hat?', '„Ehre Vater und Mutter“', 'Epheser 6,2'),

  // Tiere der Bibel
  std('tiere', 'koenige', 5, 'Welche goldenen Tiere schickten die Philister mit der Bundeslade zurück?', 'Fünf goldene Mäuse (dazu fünf goldene Beulen)', '1. Samuel 6,4'),
  std('tiere', 'propheten', 4, 'Welches Tier ließ den Rizinus von Jona verdorren?', 'Ein Wurm', 'Jona 4,7'),
  std('tiere', 'koenige', 4, 'Auf welchem Tier ritt Absalom, als er mit dem Kopf in der Eiche hängen blieb?', 'Auf einem Maultier', '2. Samuel 18,9'),
  kids(std('tiere', 'mose', 2, 'Welches Tier schlachtete jede Familie beim ersten Passa?', 'Ein Lamm (ein Männlein ohne Fehler)', '2. Mose 12,3–5')),
];
