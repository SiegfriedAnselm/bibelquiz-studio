// Umsortierte Pool-Fragen (Sigi, 18.12.2026) – gilt auch für seed.js, das nicht von Hand geändert wird.
//
// Sigis Regeln für Zahlen-Fragen:
//  - „Schätzen“ (Erwachsene): wirklich nicht wissbar – man rät. Zählungen, Bibelgeschichte, Orte, Umrechnung in heutige Maße.
//  - „Zahlen der Bibel“: kann man wissen, muss man aber nicht – gemischt Schätzen und Entweder-Oder.
//  - Was viele wissen (Methusalah, 40 Tage Regen …): nur noch Kinderfragen, als Schätz- oder Entweder-Oder-Frage.
// Umrechnung: 1 Elle ≈ 45 cm, 1 Lot (Schekel) ≈ 11,4 g, 1 Zentner (Talent) ≈ 34 kg.
//
// Jeder Eintrag: Pool-id → Änderung { kind?, kids?, level?, q?: Felder der Frage, choice?: [richtige, falsche …] }.
// Mit `choice` wird aus der Schätzfrage eine Entweder-Oder-Frage (die richtige Möglichkeit steht zuerst).

const kidsEst = (kind) => ({ kind, kids: true });
const kidsChoice = (options, more = {}) => ({ kind: 'choice', kids: true, choice: options, ...more });
const zahlen = { kind: 'zahlen' };
/** In heutige Maße umgerechnet: neue Frage, Antwort und Zahl – bleibt bzw. wird eine echte Schätzfrage. */
const metric = (level, prompt, answer, value) => ({ kind: 'schaetzen', level, q: { prompt, answer, estimate: { value } } });

export default {
  // ---------------------------------------------------------------- bekannt → Kinder (Entweder-Oder)
  'beispielquiz/q_sc1': kidsChoice(['150', '119', '100', '176'], { q: { answer: '150 Psalmen (Psalm 119 ist der längste, mit 176 Versen)' } }),
  'beispielquiz/q_sc2': kidsChoice(['969 Jahre', '962 Jahre', '950 Jahre', '930 Jahre'], { q: { answer: '969 Jahre – so alt wurde sonst keiner. (962: Jared, 950: Noah, 930: Adam)' } }),
  'beispielquiz/q_sc3': kidsChoice(['66', '72', '62', '39'], { q: { answer: '66 Bücher – 39 im Alten und 27 im Neuen Testament' } }),
  'extra/27': kidsChoice(['40 Tage', '50 Tage', '30 Tage', '12 Tage'], { q: { answer: '40 Tage – Pfingsten war dann 50 Tage nach Ostern' } }),
  'extra/43': kidsChoice(['600 Jahre', '500 Jahre', '950 Jahre', '120 Jahre'], { q: { answer: '600 Jahre (mit 500 bekam er seine Söhne, 950 wurde er alt)' } }),
  'extra/59': kidsChoice(['100 Jahre', '99 Jahre', '90 Jahre', '75 Jahre'], { q: { answer: '100 Jahre (Sara war 90; mit 75 zog Abraham aus Haran)' } }),
  'extra/62': kidsChoice(['90 Jahre', '100 Jahre', '127 Jahre', '65 Jahre'], { q: { answer: '90 Jahre (Abraham war 100; 127 Jahre wurde Sara alt)' } }),
  'extra/80': kidsChoice(['120 Jahre', '80 Jahre', '110 Jahre', '140 Jahre'], { q: { answer: '120 Jahre (mit 80 stand er vor dem Pharao)' } }),
  'extra/142': kidsChoice(['100', '99', '90', '50'], { q: { answer: '100 Schafe – 99 ließ er zurück, um das eine zu suchen' } }),
  'kat/zahlen/563': kidsChoice(['300 Ellen', '120 Ellen', '50 Ellen', '30 Ellen'], { q: { answer: '300 Ellen lang, 50 breit, 30 hoch' } }),
  'kat/zahlen/567': kidsChoice(['40 Jahre', '33 Jahre', '7 Jahre', '30 Jahre'], { q: { answer: '40 Jahre: 7 in Hebron, 33 in Jerusalem (König wurde er mit 30)' } }),
  'kat/zahlen/570': kidsChoice(['40 Tage', '7 Tage', '150 Tage', '12 Tage'], { q: { answer: '40 Tage und 40 Nächte (150 Tage stand das Wasser danach auf der Erde)' } }),
  'kat/zahlen/571': kidsChoice(['5000', '4000', '3000', '7000'], { q: { answer: 'Etwa 5000 Männer (bei einer anderen Speisung 4000)' } }),
  'kat/zahlen/574': kidsChoice(['30 Silberlinge', '20 Silberlinge', '40 Silberlinge', '12 Silberlinge'], { q: { answer: '30 Silberlinge (Joseph wurde einst für 20 verkauft)' } }),
  'kat/zahlen/575': kidsChoice(['14 Jahre', '7 Jahre', '20 Jahre', '12 Jahre'], { q: { answer: '2 × 7 = 14 Jahre (insgesamt blieb er 20 Jahre bei Laban)' } }),
  'kat/zahlen/582': kidsChoice(['40 Jahre', '430 Jahre', '400 Jahre', '12 Jahre'], { q: { answer: '40 Jahre (430 Jahre wohnten sie vorher in Ägypten)' } }),
  'kat/zahlen/579': kidsChoice(['Sechs Ellen und eine Handbreit', 'Fünf Ellen und eine Handbreit', 'Neun Ellen und eine Handbreit', 'Zwölf Ellen und eine Handbreit'],
    { q: { answer: 'Sechs Ellen und eine Handbreit (Schlachter: Spanne) – fast 3 Meter' } }),

  // ---------------------------------------------------------------- bekannt → Kinder (Schätzen)
  'extra/41': kidsEst('schaetzen'),
  'extra/42': kidsEst('schaetzen'),
  'extra/60': kidsEst('schaetzen'),
  'extra/81': kidsEst('schaetzen'),
  'extra/143': kidsEst('schaetzen'),
  'kat/zahlen/562': kidsEst('zahlen'),
  'kat/zahlen/572': kidsEst('zahlen'),
  'kat/zahlen/573': kidsEst('zahlen'),
  'kat/zahlen/577': kidsEst('zahlen'),
  'kat/zahlen/583': kidsEst('zahlen'),

  // ---------------------------------------------------------------- wissbar, aber nicht jeder weiß es → Zahlen der Bibel
  'weihnachtsquiz/q_043': zahlen,
  'weihnachtsquiz/q_044': zahlen,
  'weihnachtsquiz/q_045': zahlen,
  'profiquiz/pq_031': zahlen,
  ...Object.fromEntries([82, 99, 100, 117, 118, 127, 156, 170, 388, 435, 436, 480, 481, 482, 492, 493].map((n) => [`extra/${n}`, zahlen])),
  'extra/61': { kind: 'zahlen', q: { answer: '110 Jahre – so alt wie später auch Josua' } },
  'extra/483': { kind: 'zahlen', q: { answer: '430 Jahre – genauso lange, wie Israel in Ägypten wohnte' } },
  ...Object.fromEntries([12, 15, 17, 100, 102].map((n) => [`claude/${n}`, zahlen])),

  // ---------------------------------------------------------------- in heutige Maße umgerechnet → echte Schätzfragen
  'extra/26': metric(4, 'Wie viele Kilogramm Myrrhe und Aloe brachte Nikodemus zum Begräbnis Jesu mit?',
    'Etwa 33 kg – „bei hundert Pfunden“ (ein römisches Pfund wog rund 327 g)', 33),
  'extra/386': metric(3, 'Wie viele Meter lang war Salomos Tempel in Jerusalem?', 'Etwa 27 Meter – 60 Ellen (20 breit, 30 hoch)', 27),
  'kat/zahlen/584': metric(3, 'Wie viele Meter hoch war die Arche Noah?', 'Etwa 13,5 Meter – 30 Ellen (so hoch wie ein Haus mit vier Stockwerken)', 13.5),
  'kat/zahlen/591': metric(3, 'Wie viele Meter lang war der Vorhof der Stiftshütte?', 'Etwa 45 Meter – 100 Ellen (50 Ellen breit)', 45),
  'kat/zahlen/595': metric(5, 'Wie viele Kilometer lang ist jede Seite des Neuen Jerusalem in Offenbarung 21?',
    'Etwa 2.200 km – 12.000 Feldwegs (Stadien zu je rund 185 m); so weit wie von Hamburg bis Sizilien', 2220),
  'claude/13': metric(4, 'Wie viele Kilogramm wog der Panzer von Goliath?', 'Etwa 57 kg – 5.000 Lot Erz', 57),
  'claude/14': metric(4, 'Wie viele Kilogramm Haare schnitt man Absalom jedes Jahr ab?', 'Etwa 2,3 kg – 200 Lot nach dem königlichen Gewicht', 2.3),
  'claude/16': metric(3, 'Wie viele Meter hoch war das goldene Bild, das Nebukadnezar aufstellen ließ?', 'Etwa 27 Meter – 60 Ellen hoch und 6 Ellen breit', 27),
  'claude/22': metric(4, 'Wie viele Zentimeter lang war die Bundeslade?', 'Etwa 113 cm – zweieinhalb Ellen (anderthalb Ellen breit und hoch)', 113),
  'claude/101': metric(5, 'Wie viele Tonnen Gold bekam König Salomo in einem Jahr?', 'Etwa 23 Tonnen – 666 Zentner (Schlachter: Talente) zu je rund 34 kg', 23),
  // ---------------------------------------------------------------- Kinder-„Wer bin ich?“: erster Tipp zum Nachdenken, erst der letzte ist eindeutig
  'weihnachtsquiz/q_034': { q: { hints: ['Mein Bruder hieß Laban.', 'Ich zog mit einem Fremden in ein fernes Land, um einen Mann zu heiraten, den ich noch nie gesehen hatte.',
    'Ich gab einem Knecht und seinen Kamelen zu trinken.', 'Ich bekam Zwillinge, die sich schon in meinem Bauch stießen.', 'Mein Mann hieß Isaak.'] } },
  'weihnachtsquiz/q_035': { q: { hints: ['Als Kind schlief ich im Tempel des HERRN.', 'Jedes Jahr brachte mir meine Mutter ein kleines Oberkleid.',
    'Nachts rief jemand meinen Namen – dreimal lief ich zum alten Priester.', 'Ich sagte: „Rede, denn dein Knecht hört.“', 'Später salbte ich Saul und David zu Königen.'] } },
  'extra/460': { q: { hints: ['Gott hat mich gemacht.', 'Ich hatte nie eine Mutter.', 'Ich gab den Tieren ihre Namen.', 'Ich wohnte mit meiner Frau Eva im Garten Eden.'] } },
  'extra/461': { q: { hints: ['Ein Mann trug meinen Schild und ging vor mir her.', 'Mein Helm war aus Erz und mein Panzer schwerer als ein Kind.',
    'Vierzig Tage lang rief ich morgens und abends: „Wer traut sich gegen mich?“', 'Ein Hirtenjunge besiegte mich mit einer Schleuder und einem Stein.'] } },
  'kat/orte/198': { q: { hints: ['Früher wohnten hier die Jebusiter.', 'Ein König baute hier ein großes Haus für Gott.',
    'Jesus ritt hier auf einem Esel ein.', 'Vor den Toren dieser Stadt wurde Jesus gekreuzigt.'] } },
  'kat/orte/199': { q: { hints: ['In diesem Land gab es sieben Jahre lang besonders viel zu essen.', 'Hierher floh Josef mit Maria und dem kleinen Jesus.',
    'Der kleine Mose lag hier in einem Körbchen im Fluss.', 'Gott führte sein Volk mit zehn Plagen aus diesem Land heraus.'], reference: '1. Mose 41,47; Matthäus 2,13–14; 2. Mose 2,3; 2. Mose 12' } },
  'kat/frauenraten/240': { q: { hints: ['Meine Schwester hatte gern Gäste und kochte für sie.', 'Mein Bruder lag schon vier Tage im Grab, als Jesus kam.',
    'Ich salbte Jesus die Füße und trocknete sie mit meinen Haaren.', 'Ich saß zu Jesu Füßen, während Martha arbeitete.'], reference: 'Lukas 10,38–42; Johannes 11,17; 12,3' } },
  'kat/frauenraten/241': { q: { hints: ['Einmal versteckte ich etwas Gestohlenes und setzte mich darauf.', 'Ich hütete die Schafe meines Vaters.',
    'Ein Mann arbeitete sieben Jahre für mich – und bekam dann erst meine Schwester.', 'Mein Mann hieß Jakob, mein erster Sohn Joseph.'], reference: '1. Mose 29,9–30; 30,22–24; 31,34' } },
};
