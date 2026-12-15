// Automatisch erzeugt von scripts/make-pool.mjs aus den Vorlagen – nicht von Hand ändern.
// Neue Fragen gehören nach extra.js; Themen der Vorlagen-Fragen stehen in scripts/make-pool.mjs (TAGS).
export default [
 {
  "id": "beispielquiz/q_wi1",
  "kind": "wissen",
  "level": 1,
  "tags": [
   "bibelkunde"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wie viele Bücher hat das Alte Testament?",
   "answer": "39"
  }
 },
 {
  "id": "beispielquiz/q_wi2",
  "kind": "wissen",
  "level": 2,
  "tags": [
   "koenige"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wer war der erste König Israels?",
   "answer": "Saul",
   "reference": "1. Samuel 10"
  }
 },
 {
  "id": "beispielquiz/q_wi3",
  "kind": "wissen",
  "level": 3,
  "tags": [
   "propheten",
   "wunder"
  ],
  "q": {
   "type": "standard",
   "prompt": "Welcher Prophet wurde in einem feurigen Wagen in den Himmel aufgenommen?",
   "answer": "Elia",
   "reference": "2. Könige 2,11",
   "bonus": {
    "points": 50,
    "question": "Wer hat es gesehen?",
    "answer": "Elisa (2. Könige 2,12)"
   }
  }
 },
 {
  "id": "beispielquiz/q_wi_k1",
  "kind": "wissen",
  "level": 1,
  "kids": true,
  "tags": [
   "jesus"
  ],
  "q": {
   "type": "standard",
   "prompt": "Welcher kleine Mann kletterte auf einen Baum, um Jesus zu sehen?",
   "answer": "Zachäus",
   "reference": "Lukas 19,2–4"
  }
 },
 {
  "id": "beispielquiz/q_wi_k2",
  "kind": "wissen",
  "level": 2,
  "kids": true,
  "tags": [
   "mose",
   "wunder"
  ],
  "q": {
   "type": "standard",
   "prompt": "Welches Tier hat mit Bileam gesprochen?",
   "answer": "Ein Esel",
   "reference": "4. Mose 22,28"
  }
 },
 {
  "id": "beispielquiz/q_em1",
  "kind": "emoji",
  "level": 1,
  "tags": [
   "koenige"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "David und Goliath",
   "reference": "1. Samuel 17",
   "hints": [
    "🐑👦",
    "🧔‍♂️⚔️🛡️",
    "🪨",
    "🎯",
    "💥",
    "🎉"
   ]
  }
 },
 {
  "id": "beispielquiz/q_em2",
  "kind": "emoji",
  "level": 2,
  "tags": [
   "propheten"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Jona",
   "reference": "Jona 1–3",
   "hints": [
    "🧔",
    "⛵",
    "🌊🌪️",
    "🐋",
    "🙏",
    "🏙️"
   ]
  }
 },
 {
  "id": "beispielquiz/q_em3",
  "kind": "emoji",
  "level": 3,
  "tags": [
   "propheten",
   "wunder"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Daniel in der Löwengrube",
   "reference": "Daniel 6",
   "hints": [
    "👑📜",
    "🙏",
    "🦁🦁🦁",
    "😇",
    "🌅"
   ]
  }
 },
 {
  "id": "beispielquiz/q_em_k1",
  "kind": "emoji",
  "level": 1,
  "kids": true,
  "tags": [
   "schoepfung"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Die Schöpfung",
   "reference": "1. Mose 1–2",
   "hints": [
    "🌑",
    "💡",
    "🌊",
    "🌳",
    "☀️🌙",
    "🐟🐦",
    "🐘👫",
    "😴"
   ]
  }
 },
 {
  "id": "beispielquiz/q_de2",
  "kind": "wissen",
  "level": 3,
  "tags": [
   "jesus",
   "wunder"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wie viele Körbe mit Resten wurden nach der Speisung der 5000 eingesammelt?",
   "answer": "12 Körbe",
   "reference": "Markus 6,43"
  }
 },
 {
  "id": "beispielquiz/q_sc1",
  "kind": "schaetzen",
  "level": 2,
  "tags": [
   "bibelkunde"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie viele Psalmen gibt es?",
   "answer": "150"
  }
 },
 {
  "id": "beispielquiz/q_sc2",
  "kind": "schaetzen",
  "level": 3,
  "tags": [
   "schoepfung"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie alt wurde Methusalah?",
   "answer": "969 Jahre",
   "reference": "1. Mose 5,27"
  }
 },
 {
  "id": "beispielquiz/q_sc3",
  "kind": "schaetzen",
  "level": 4,
  "tags": [
   "bibelkunde"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie viele Bücher hat die Bibel insgesamt?",
   "answer": "66",
   "reference": "39 im Alten, 27 im Neuen Testament"
  }
 },
 {
  "id": "weihnachtsquiz/q_001",
  "kind": "wissen",
  "level": 1,
  "tags": [
   "weihnachten"
  ],
  "q": {
   "type": "standard",
   "prompt": "Welcher Kaiser befahl die Volkszählung, wegen der Josef und Maria nach Bethlehem zogen?",
   "answer": "Augustus",
   "reference": "Lukas 2,1",
   "bonus": {
    "points": 50,
    "question": "Wer war damals Statthalter in Syrien?",
    "answer": "Quirinius (ältere Luther-Bibeln: Cyrenius), Lukas 2,2"
   },
   "othersCanAnswer": true,
   "passage": "Lukas 2,1–3",
   "phoneMode": "inputAll"
  }
 },
 {
  "id": "weihnachtsquiz/q_002",
  "kind": "wissen",
  "level": 2,
  "tags": [
   "weihnachten"
  ],
  "q": {
   "type": "standard",
   "prompt": "Woran sollten die Hirten das Kind erkennen? Was sagte der Engel?",
   "answer": "„Ihr werdet finden das Kind in Windeln gewickelt und in einer Krippe liegen.“",
   "reference": "Lukas 2,12",
   "notes": "Sinngemäß reicht: Windeln + Krippe.",
   "othersCanAnswer": true,
   "passage": "Lukas 2,10–12",
   "phoneMode": "inputAll"
  }
 },
 {
  "id": "weihnachtsquiz/q_003",
  "kind": "wissen",
  "level": 3,
  "tags": [
   "weihnachten"
  ],
  "q": {
   "type": "standard",
   "prompt": "In welches Gebäude gingen die Weisen laut Matthäus hinein, als sie das Kind fanden?",
   "answer": "In ein Haus („gingen in das Haus und fanden das Kindlein mit Maria, seiner Mutter“)",
   "reference": "Matthäus 2,11",
   "notes": "Fangfrage: Von einem Stall steht bei den Weisen nichts.",
   "othersCanAnswer": true,
   "passage": "Matthäus 2,9–11"
  }
 },
 {
  "id": "weihnachtsquiz/q_004",
  "kind": "wissen",
  "level": 4,
  "tags": [
   "weihnachten",
   "propheten"
  ],
  "q": {
   "type": "standard",
   "prompt": "Herodes fragte die Schriftgelehrten, wo der Christus geboren werden soll. Aus welchem Propheten zitierten sie?",
   "answer": "Micha („Und du, Bethlehem … aus dir soll mir kommen, der in Israel Herr sei“)",
   "reference": "Micha 5,1",
   "notes": "In manchen Übersetzungen (z. B. Einheitsübersetzung, KJV) Micha 5,2 durch eine andere Verszählung.",
   "othersCanAnswer": true,
   "extraHints": [
    "Matthäus 2,4–6"
   ],
   "passage": "Micha 5,1; Matthäus 2,4–6",
   "phoneMode": "inputAll"
  }
 },
 {
  "id": "weihnachtsquiz/q_005",
  "kind": "wissen",
  "level": 5,
  "tags": [
   "weihnachten"
  ],
  "q": {
   "type": "standard",
   "prompt": "Welches Opfer brachten Maria und Josef bei der Darstellung Jesu im Tempel?",
   "answer": "Ein Paar Turteltauben oder zwei junge Tauben",
   "reference": "Lukas 2,24; 3. Mose 12,8",
   "bonus": {
    "points": 100,
    "question": "Was verrät das über die Familie?",
    "answer": "Das Opfer für Arme, die sich kein Schaf leisten konnten."
   },
   "othersCanAnswer": true,
   "passage": "Lukas 2,22–24; 3. Mose 12,8",
   "phoneMode": "inputAll"
  }
 },
 {
  "id": "weihnachtsquiz/q_007",
  "kind": "wissen",
  "level": 2,
  "kids": true,
  "tags": [
   "weihnachten"
  ],
  "q": {
   "type": "standard",
   "prompt": "Jesus wird auch „Immanuel“ genannt. Was bedeutet dieser Name?",
   "answer": "Gott mit uns",
   "reference": "Matthäus 1,23; Jesaja 7,14",
   "othersCanAnswer": true,
   "passage": "Matthäus 1,22–23"
  }
 },
 {
  "id": "weihnachtsquiz/q_006",
  "kind": "wissen",
  "level": 4,
  "kids": true,
  "tags": [
   "weihnachten"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wie hießen der alte Mann und die alte Prophetin, die das Jesuskind im Tempel erkannten?",
   "answer": "Simeon und Hanna",
   "reference": "Lukas 2,25–38",
   "notes": "Ein Name richtig: halbe Punkte nach Ermessen.",
   "othersCanAnswer": true,
   "passage": "Lukas 2,25–28; 2,36–38"
  }
 },
 {
  "id": "weihnachtsquiz/q_008",
  "kind": "lied",
  "level": 1,
  "tags": [
   "weihnachten",
   "lieder"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Welches Weihnachtslied? (Wörter aus dem Text)",
   "answer": "Festlich sind geschmückt die Straßen",
   "reference": "S. Reimer",
   "hints": [
    "hastig schnell",
    "Engelstimmen klingen",
    "stellt dir die Frag der Fragen",
    "kalt vorbei",
    "Jesus fehlt"
   ],
   "othersCanAnswer": true,
   "phoneMode": "inputAll"
  }
 },
 {
  "id": "weihnachtsquiz/q_010",
  "kind": "lied",
  "level": 2,
  "tags": [
   "weihnachten",
   "lieder"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Welches Weihnachtslied? (Wörter aus dem Text)",
   "answer": "Herbei, o ihr Gläubigen",
   "reference": "Evangeliumsklänge 543",
   "hints": [
    "Erdental,",
    "Engelchöre!",
    "frohlocket, ihr Seligen!",
    "triumphierend"
   ],
   "othersCanAnswer": true,
   "extraHints": [
    "O lasset uns anbeten den König, den Herrn!"
   ],
   "phoneMode": "inputAll"
  }
 },
 {
  "id": "weihnachtsquiz/q_009",
  "kind": "lied",
  "level": 3,
  "tags": [
   "weihnachten",
   "lieder"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Welches Weihnachtslied? (Wörter aus dem Text)",
   "answer": "Wir sind müde vom langen Weg",
   "reference": "V. Stein",
   "hints": [
    "einen andern Ort",
    "Ist ein Platz noch für uns frei?",
    "noch kein Raum in Sicht …",
    "das Reisen fällt so schwer"
   ],
   "othersCanAnswer": true,
   "extraHints": [
    "viele Stunden sind wir unterwegs"
   ],
   "phoneMode": "inputAll"
  }
 },
 {
  "id": "weihnachtsquiz/q_011",
  "kind": "lied",
  "level": 4,
  "tags": [
   "weihnachten",
   "lieder"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Welches Weihnachtslied? (Wörter aus dem Text)",
   "answer": "Leise schlummert Bethlehem",
   "reference": "W. Fomin / E. Engbrecht",
   "hints": [
    "hör der frohen Kunde zu",
    "Wache auf,",
    "Werde wach, verlorne Welt!"
   ],
   "othersCanAnswer": true,
   "extraHints": [
    "Euch ist heute geboren"
   ],
   "phoneMode": "inputAll"
  }
 },
 {
  "id": "weihnachtsquiz/q_012",
  "kind": "lied",
  "level": 5,
  "tags": [
   "weihnachten",
   "lieder"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Welches Weihnachtslied? (Wörter aus dem Text)",
   "answer": "Wer ist das Kind",
   "reference": "Jochen Rieger | William C. Dix",
   "hints": [
    "je ermisst!",
    "Niedrigkeit,",
    "will allen Rettung bringen.",
    "this is Christ the King,"
   ],
   "othersCanAnswer": true,
   "extraHints": [
    "Seht, das ist Gottes Sohn,",
    "What child is this"
   ],
   "phoneMode": "inputAll"
  }
 },
 {
  "id": "weihnachtsquiz/q_014",
  "kind": "lied",
  "level": 1,
  "kids": true,
  "tags": [
   "weihnachten",
   "lieder"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Welches Weihnachtslied? (Wörter aus dem Text)",
   "answer": "Stille Nacht, heilige Nacht",
   "reference": "Evangeliumsklänge 548",
   "hints": [
    "das traute hochheilige Paar",
    "bei dem himmlischen Kind",
    "Christ, der Retter, ist da!",
    "Alles schläft, einsam wacht …"
   ],
   "othersCanAnswer": true,
   "extraHints": [
    "Stille Nacht, heilige Nacht!"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_013",
  "kind": "lied",
  "level": 2,
  "kids": true,
  "tags": [
   "weihnachten",
   "lieder"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Welches Weihnachtslied? (Wörter aus dem Text)",
   "answer": "Ihr Kinderlein, kommet",
   "reference": "Evangeliumsklänge 546",
   "hints": [
    "auf Heu und auf Stroh",
    "die redlichen Hirten",
    "der Engelein Chor",
    "Zur Krippe her kommet in Bethlehems Stall …"
   ],
   "othersCanAnswer": true,
   "extraHints": [
    "Ihr Kinderlein, kommet, o kommet doch all!"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_e01",
  "kind": "choice",
  "level": 3,
  "tags": [
   "propheten"
  ],
  "q": {
   "type": "choice",
   "prompt": "Hesekiel soll lange auf der Seite liegen und dabei ein besonderes Brot essen:\n„Nimm du dir auch Weizen und … und tue sie in ein einziges Geschirr und bereite dir Brot daraus, solange du auf der Seite liegen musst; 390 Tage lang sollst du davon essen.“\nWelche Angabe zu Hesekiel 4 stimmt NICHT?",
   "answer": "Es ist umgekehrt: 390 Tage auf der linken Seite für das Haus Israel, danach 40 Tage auf der rechten Seite für das Haus Juda.",
   "reference": "Hesekiel 4,4–11",
   "bonus": {
    "points": 100,
    "question": "Welche Zutat steht in Hesekiel 4,9 NICHT im Brot: Gerste, Hirse, Roggen oder Spelt (Dinkel)?",
    "answer": "Roggen – im Vers stehen Weizen, Gerste, Bohnen, Linsen, Hirse und Spelt (Luther 1912: „Spelt“, Schlachter 2000: „Dinkel“)."
   },
   "notes": "Zitat nach Schlachter 2000; im Overlay steht Luther 1912 („zwanzig Lot“ statt 20 Schekel, „das sechste Teil vom Hin“, „Spelt“ statt „Dinkel“). Je Tag ein Jahr (V. 6). V. 12 (Schlachter): „in Form von Gerstenbrot“.",
   "choice": {
    "options": [
     "Die Mischung aus sechs Zutaten soll er essen, solange er auf der Seite liegt – 390 Tage lang.",
     "Seine tägliche Essensration ist abgewogen: 20 Schekel.",
     "Die 390 Tage gelten für die Schuld des Hauses Juda, die 40 Tage für das Haus Israel.",
     "Auch sein Trinkwasser ist abgemessen: ein Sechstel Hin am Tag."
    ],
    "correct": 2,
    "early": false
   },
   "passage": "Hesekiel 4,4–11",
   "marks": [
    "linke Seite",
    "Missetat des Hauses Israel tragen",
    "rechte Seite",
    "Missetat des Hauses Juda vierzig Tage lang"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_e02",
  "kind": "choice",
  "level": 3,
  "tags": [
   "schoepfung"
  ],
  "q": {
   "type": "choice",
   "prompt": "Nach der Sintflut lässt Noah Vögel aus der Arche fliegen, um zu sehen, ob das Wasser abgenommen hat. Wie lief das ab?",
   "answer": "Erst der Rabe (flog hin und her), dann dreimal eine Taube: zurück ohne Ruheplatz – zurück mit frischem Olivenblatt – kam nicht wieder.",
   "reference": "1. Mose 8,6–12",
   "notes": "Falle B: Gleiche Vögel, aber Reihenfolge vertauscht. Falle C: Der Rabe bringt den Zweig. Falle D: Der Rabe fehlt. Der Rabe „flog hin und her, bis das Wasser vertrocknet war“ (V. 7) – zurück in die Arche kam er nicht.",
   "choice": {
    "options": [
     "Erst ein Rabe, der hin und her fliegt und nicht zurückkommt; danach eine Taube, die mit einem Olivenblatt zurückkommt.",
     "Erst eine Taube, die mit einem Olivenblatt zurückkommt; danach ein Rabe, der nicht mehr zurückkehrt.",
     "Erst eine Taube, die zurückkommt, dann ein Rabe mit einem Olivenzweig im Schnabel; beim dritten Mal bleibt die Taube weg.",
     "Nur Tauben: Die erste kommt zurück, die zweite bringt ein Olivenblatt, die dritte bleibt weg."
    ],
    "correct": 0
   },
   "passage": "1. Mose 8,6–12",
   "marks": [
    "ließ einen Raben ausfliegen",
    "ein Ölblatt hatte sie abgebrochen",
    "die kam nicht wieder zu ihm"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_e03",
  "kind": "choice",
  "level": 3,
  "tags": [
   "weihnachten"
  ],
  "q": {
   "type": "choice",
   "prompt": "Die Weisen aus dem Morgenland und König Herodes: Was berichtet Matthäus 2?",
   "answer": "Herodes ließ alle Jungen in Bethlehem und Umgebung töten, die zwei Jahre und jünger waren (Mt 2,16).",
   "reference": "Matthäus 2,11–16",
   "notes": "Falle A: Die Weisen kommen zuerst nach Jerusalem zu Herodes (V. 1–2) und ziehen dann auf einem anderen Weg heim (V. 12). Falle B: Die Weisen verraten den Ort nicht – darum lässt Herodes alle Jungen töten. Falle C: Gott befiehlt ihnen im Traum, nicht zu Herodes zurückzukehren.",
   "choice": {
    "options": [
     "Der Stern führt die Weisen direkt nach Bethlehem; erst auf dem Heimweg kommen sie bei Herodes in Jerusalem vorbei.",
     "Herodes erfährt von den Weisen, wo das Kind ist, und schickt Soldaten genau zu dem Ort, wo das Kind war.",
     "Die Weisen kehren auf dem Rückweg zu Herodes zurück, um ihm den Ort des Kindes zu melden.",
     "Herodes lässt in Bethlehem und Umgebung alle Jungen töten, die zwei Jahre und jünger sind – nach der Zeit, die er von den Weisen erfragt hatte."
    ],
    "correct": 3,
    "early": false
   },
   "passage": "Matthäus 2,11–16",
   "marks": [
    "die da zweijährig und darunter waren"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_e04",
  "kind": "choice",
  "level": 3,
  "tags": [
   "mose"
  ],
  "q": {
   "type": "choice",
   "prompt": "Die Kundschafter bringen aus dem Tal Eschkol Früchte als Beweis mit, wie fruchtbar das Land ist. Welche?",
   "answer": "Eine Rebe mit einer Weintraube – so groß, dass zwei Männer sie an einer Stange trugen –, dazu Granatäpfel und Feigen.",
   "reference": "4. Mose 13,23",
   "notes": "„Milch und Honig“ (V. 27) ist nur die Beschreibung des Landes, keine mitgebrachte Frucht.",
   "choice": {
    "options": [
     "Eine Weintraube, Olivenzweige und Datteln",
     "Eine Weintraube, Granatäpfel und Feigen",
     "Eine Weintraube, Feigen und Mandeln",
     "Eine Weintraube, Granatäpfel und Honigwaben"
    ],
    "correct": 1
   },
   "passage": "4. Mose 13,23",
   "marks": [
    "Weintraube",
    "Granatäpfel und Feigen"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_e05",
  "kind": "choice",
  "level": 3,
  "tags": [
   "mose"
  ],
  "q": {
   "type": "choice",
   "prompt": "Was war nach Hebräer 9,4 in der Bundeslade selbst aufbewahrt?",
   "answer": "Der goldene Krug mit dem Manna, der Stab Aarons, der gesprosst hatte, und die Tafeln des Bundes.",
   "reference": "Hebräer 9,4",
   "notes": "Falle A: Der goldene Räucheraltar (Luther 1912: „Räuchfaß“) wird im selben Vers genannt – er gehört zum Allerheiligsten, steht aber nicht in der Lade.",
   "choice": {
    "options": [
     "Die Tafeln des Bundes, das goldene Räucherfass und der Stab Aarons, der gesprosst hatte",
     "Die Tafeln des Bundes, die eherne Schlange und der Krug mit dem Manna",
     "Der goldene Krug mit dem Manna, der Stab Aarons, der gesprosst hatte, und die Tafeln des Bundes",
     "Der goldene Krug mit dem Manna, das Schwert Goliaths und die Tafeln des Bundes"
    ],
    "correct": 2
   },
   "passage": "Hebräer 9,4",
   "marks": [
    "der goldene Krug mit dem Himmelsbrot",
    "die Rute Aarons, die gegrünt hatte",
    "die Tafeln des Testaments"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_e06",
  "kind": "choice",
  "level": 3,
  "kids": true,
  "tags": [
   "mose"
  ],
  "q": {
   "type": "choice",
   "prompt": "Gott schickte zehn Plagen über Ägypten. Welche war NICHT dabei?",
   "answer": "Schlangen – Frösche, Hagel und Heuschrecken gehören zu den zehn Plagen.",
   "reference": "2. Mose 7–11",
   "notes": "Falle: Aarons Stab wurde vor dem Pharao zur Schlange (2. Mose 7,10) – das war aber keine Plage. Frösche: 2. Mose 7,26–8,11 (Luther 1912: 7,27), Hagel: Kap. 9, Heuschrecken: Kap. 10.",
   "choice": {
    "options": [
     "Schlangen",
     "Frösche",
     "Hagel",
     "Heuschrecken"
    ],
    "correct": 0
   },
   "passage": "-"
  }
 },
 {
  "id": "weihnachtsquiz/q_e07",
  "kind": "choice",
  "level": 3,
  "kids": true,
  "tags": [
   "propheten"
  ],
  "q": {
   "type": "choice",
   "prompt": "Ein Prophet wird von Jungen als „Kahlkopf“ verspottet. Was passiert dann?",
   "answer": "Elisa flucht ihnen im Namen des HERRN – zwei Bären kommen aus dem Wald und zerreißen 42 von ihnen.",
   "reference": "2. Könige 2,23–24",
   "notes": "Falle C: Die Quelle mit Salz heilt Elisa direkt davor in Jericho (2. Kön 2,19–22).",
   "choice": {
    "options": [
     "Elia ruft Bären herbei, die die Baalspriester vom Berg Karmel vertreiben.",
     "Der Prophet lässt die Jungen von seinen Dienern in der Stadt einsperren, tut ihnen aber nichts.",
     "Der Prophet heilt eine Quelle mit Salz, damit die Jungen sehen, dass Gott mit ihm ist.",
     "Elisa flucht ihnen im Namen des HERRN, und zwei Bären kommen aus dem Wald."
    ],
    "correct": 3
   },
   "passage": "2. Könige 2,23–24",
   "marks": [
    "Kahlkopf, komm herauf!",
    "zwei Bären aus dem Walde"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_022",
  "kind": "wissen",
  "level": 1,
  "tags": [
   "mose"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wie hieß der Schwiegervater von Mose, dessen Schafe Mose hütete?",
   "answer": "Jitro (auch Reguël genannt; Schlachter: Jethro)",
   "reference": "2. Mose 3,1; 2,18",
   "othersCanAnswer": true,
   "passage": "2. Mose 2,16–18; 3,1",
   "marks": [
    "Reguel",
    "Jethros, seines Schwiegervaters"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_023",
  "kind": "wissen",
  "level": 2,
  "tags": [
   "propheten"
  ],
  "q": {
   "type": "standard",
   "prompt": "Welcher Prophet sollte auf Gottes Befehl eine Hure heiraten – als Bild für Israels Untreue?",
   "answer": "Hosea (seine Frau hieß Gomer)",
   "reference": "Hosea 1,2–3",
   "othersCanAnswer": true,
   "passage": "Hosea 1,2–3"
  }
 },
 {
  "id": "weihnachtsquiz/q_024",
  "kind": "wissen",
  "level": 3,
  "tags": [
   "richter"
  ],
  "q": {
   "type": "standard",
   "prompt": "Welcher Richter war Linkshänder und tötete den dicken Moabiterkönig Eglon mit einem Dolch?",
   "answer": "Ehud",
   "reference": "Richter 3,15–22",
   "othersCanAnswer": true,
   "passage": "Richter 3,15–22"
  }
 },
 {
  "id": "weihnachtsquiz/q_025",
  "kind": "wissen",
  "level": 4,
  "tags": [
   "bibelkunde"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wie hießen die drei Freunde, die Hiob in seinem Leid besuchten?",
   "answer": "Elifas, Bildad und Zofar",
   "reference": "Hiob 2,11",
   "notes": "Volle Punkte für alle drei, halbe für zwei. (Elihu kommt erst später dazu und zählt nicht.)",
   "othersCanAnswer": true,
   "passage": "Hiob 2,11",
   "marks": [
    "Eliphas von Theman, Bildad von Suah und Zophar von Naema"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_026",
  "kind": "wissen",
  "level": 5,
  "tags": [
   "koenige",
   "propheten",
   "wunder"
  ],
  "q": {
   "type": "standard",
   "prompt": "Welcher König von Juda bekam von Gott noch 15 Lebensjahre geschenkt – und welches Zeichen bekam er dafür?",
   "answer": "Hiskia; der Schatten an der Sonnenuhr (Treppe des Ahas) ging zehn Stufen zurück",
   "reference": "2. Könige 20,1–11; Jesaja 38",
   "notes": "Volle Punkte für König UND Zeichen. Nur Hiskia: halbe Punkte.",
   "othersCanAnswer": true,
   "passage": "2. Könige 20,8–11",
   "marks": [
    "Hiskia",
    "der Schatten ging hinter sich zurück zehn Stufen am Zeiger Ahas"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_027",
  "kind": "wissen",
  "level": 1,
  "kids": true,
  "tags": [
   "propheten"
  ],
  "q": {
   "type": "standard",
   "prompt": "Was ließ Gott über Jona wachsen, damit er Schatten hatte?",
   "answer": "Eine Staude (Rizinus)",
   "reference": "Jona 4,6",
   "othersCanAnswer": true,
   "passage": "Jona 4,6",
   "marks": [
    "Rizinus"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_028",
  "kind": "wissen",
  "level": 2,
  "kids": true,
  "tags": [
   "mose"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wie viele steinerne Tafeln bekam Mose mit den Geboten?",
   "answer": "Zwei",
   "reference": "2. Mose 31,18",
   "othersCanAnswer": true,
   "passage": "2. Mose 31,18",
   "marks": [
    "zwei Tafeln des Zeugnisses"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_029",
  "kind": "werbinich",
  "level": 1,
  "tags": [
   "mose",
   "richter"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Wer bin ich?",
   "answer": "Kaleb",
   "reference": "4. Mose 13–14; Josua 14,6–14",
   "hints": [
    "Ich gehörte zum Stamm Juda.",
    "Ich war einer der zwölf Kundschafter.",
    "Mit Josua sagte ich: Wir können das Land einnehmen!",
    "Mit 85 Jahren war ich noch so stark wie mit 40.",
    "Ich bat um das Bergland von Hebron."
   ],
   "othersCanAnswer": true,
   "passage": "4. Mose 14,6–9",
   "marks": [
    "Kaleb, der Sohn Jephunnes",
    "Das Land, das wir durchwandelt haben, es zu erkunden, ist sehr gut"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_030",
  "kind": "werbinich",
  "level": 2,
  "tags": [
   "paulus"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Wer bin ich?",
   "answer": "Timotheus",
   "reference": "Apostelgeschichte 16,1; 2. Timotheus 1,5; 1. Timotheus 1,2",
   "hints": [
    "Ich stamme aus Lystra.",
    "Meine Mutter war Jüdin, mein Vater Grieche.",
    "Meine Großmutter hieß Lois, meine Mutter Eunike.",
    "Paulus nannte mich sein rechtes Kind im Glauben.",
    "Zwei Briefe der Bibel tragen meinen Namen."
   ],
   "othersCanAnswer": true,
   "passage": "Apostelgeschichte 16,1–3; 2. Timotheus 1,5",
   "marks": [
    "Timotheus",
    "eines jüdischen Weibes Sohn",
    "eines griechischen Vaters",
    "deiner Großmutter Lois und deiner Mutter Eunike"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_031",
  "kind": "werbinich",
  "level": 3,
  "tags": [
   "propheten"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Wer bin ich?",
   "answer": "Nehemia",
   "reference": "Nehemia 1–6",
   "hints": [
    "Ich war Mundschenk eines persischen Königs.",
    "Ich war traurig, weil die Mauern Jerusalems zerstört waren.",
    "Der König ließ mich nach Jerusalem ziehen.",
    "Beim Bauen hielten wir mit einer Hand die Waffe.",
    "Die Mauer wurde in 52 Tagen fertig."
   ],
   "othersCanAnswer": true,
   "passage": "Nehemia 1,11; 2,1–5",
   "marks": [
    "ich war des Königs Schenke",
    "ich sah traurig vor ihm",
    "daß ich sie baue"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_032",
  "kind": "werbinich",
  "level": 4,
  "tags": [
   "koenige",
   "frauen"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Wer bin ich?",
   "answer": "Abigail",
   "reference": "1. Samuel 25",
   "hints": [
    "Ich war eine kluge und schöne Frau.",
    "Mein Mann war reich, aber hart und boshaft.",
    "Ich brachte David Brot, Wein, Schafe und Feigenkuchen.",
    "Ich hielt David davon ab, Blut zu vergießen.",
    "Mein Mann hieß Nabal; nach seinem Tod heiratete ich David."
   ],
   "othersCanAnswer": true,
   "passage": "1. Samuel 25,2–3; 25,18–19",
   "marks": [
    "sein Weib aber hieß Abigail",
    "hart und boshaft",
    "zweihundert Feigenkuchen"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_033",
  "kind": "werbinich",
  "level": 5,
  "tags": [
   "koenige"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Wer bin ich?",
   "answer": "König Josia",
   "reference": "2. Könige 22–23",
   "hints": [
    "Ich regierte 31 Jahre in Jerusalem.",
    "Ich wurde mit acht Jahren König.",
    "In meiner Zeit wurde im Tempel das Gesetzbuch gefunden.",
    "Die Prophetin Hulda wurde befragt.",
    "Ich ließ ein Passa feiern wie seit der Zeit der Richter nicht mehr."
   ],
   "othersCanAnswer": true,
   "passage": "2. Könige 22,1–2; 22,8",
   "marks": [
    "Josia war acht Jahre alt, da er König ward, und regierte einunddreißig Jahre",
    "Ich habe das Gesetzbuch gefunden"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_034",
  "kind": "werbinich",
  "level": 1,
  "kids": true,
  "tags": [
   "vaeter",
   "frauen"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Wer bin ich?",
   "answer": "Rebekka",
   "reference": "1. Mose 24–25",
   "hints": [
    "Ich holte Wasser am Brunnen.",
    "Ich gab einem fremden Knecht und seinen Kamelen zu trinken.",
    "Ich bekam goldenen Schmuck geschenkt.",
    "Ich heiratete Isaak.",
    "Ich bekam Zwillinge: Esau und Jakob."
   ],
   "othersCanAnswer": true,
   "passage": "1. Mose 24,15–20",
   "marks": [
    "Rebekka",
    "Die stieg hinab zum Brunnen",
    "Ich will deinen Kamelen auch schöpfen"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_035",
  "kind": "werbinich",
  "level": 2,
  "kids": true,
  "tags": [
   "koenige"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Wer bin ich?",
   "answer": "Samuel",
   "reference": "1. Samuel 1–3; 10; 16",
   "hints": [
    "Meine Mutter betete lange um mich.",
    "Ich wuchs beim Priester Eli auf.",
    "Nachts hörte ich, wie jemand meinen Namen rief.",
    "Ich sagte: „Rede, Herr, denn dein Knecht hört.“",
    "Später salbte ich Saul und David zu Königen."
   ],
   "othersCanAnswer": true,
   "passage": "1. Samuel 3,8–10",
   "marks": [
    "Samuel",
    "Rede, HERR, denn dein Knecht hört"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_036",
  "kind": "emoji",
  "level": 1,
  "tags": [
   "schoepfung"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Der Turmbau zu Babel",
   "reference": "1. Mose 11,1–9",
   "hints": [
    "🧱🧱🧱",
    "⬆️⬆️",
    "☁️",
    "👑🙋",
    "🗣️❓",
    "🌍"
   ],
   "othersCanAnswer": true,
   "passage": "1. Mose 11,4–9",
   "marks": [
    "einen Turm bauen, des Spitze bis an den Himmel reiche",
    "ihre Sprache daselbst verwirren",
    "Daher heißt ihr Name Babel"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_037",
  "kind": "emoji",
  "level": 2,
  "tags": [
   "jesus",
   "wunder"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Der reiche Fischzug des Petrus",
   "reference": "Lukas 5,1–11",
   "hints": [
    "🌙",
    "🎣",
    "0️⃣🐟",
    "🧔⛵",
    "🗣️➡️🌊",
    "🐟🐟🐟🐟",
    "🕸️💥"
   ],
   "othersCanAnswer": true,
   "passage": "Lukas 5,4–7",
   "marks": [
    "die ganze Nacht gearbeitet und nichts gefangen",
    "eine große Menge Fische, und ihr Netz zerriß"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_038",
  "kind": "emoji",
  "level": 3,
  "tags": [
   "jesus"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Das Gleichnis vom Sämann",
   "reference": "Matthäus 13,1–23",
   "hints": [
    "👨‍🌾",
    "🌱",
    "🛤️🐦",
    "🪨☀️",
    "🌵",
    "🌾💯"
   ],
   "othersCanAnswer": true,
   "passage": "Matthäus 13,3–8",
   "marks": [
    "es ging ein Säemann aus, zu säen"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_039",
  "kind": "emoji",
  "level": 4,
  "tags": [
   "paulus",
   "wunder"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Paulus und Silas im Gefängnis in Philippi (der Kerkermeister wird getauft)",
   "reference": "Apostelgeschichte 16,22–34",
   "hints": [
    "🧔🧔",
    "⛓️",
    "🌙🎶",
    "🌍💥",
    "🚪🔓",
    "🗡️😱",
    "💧"
   ],
   "othersCanAnswer": true,
   "passage": "Apostelgeschichte 16,25–31",
   "marks": [
    "Um Mitternacht aber beteten Paulus und Silas und lobten Gott",
    "ein großes Erdbeben",
    "Kerkermeister"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_040",
  "kind": "emoji",
  "level": 5,
  "tags": [
   "mose"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Die eherne (bronzene) Schlange in der Wüste",
   "reference": "4. Mose 21,4–9; Johannes 3,14",
   "hints": [
    "🏜️",
    "😤",
    "🐍🐍",
    "🤒",
    "🔨🐍",
    "🪵",
    "👀➡️❤️"
   ],
   "othersCanAnswer": true,
   "passage": "4. Mose 21,6–9"
  }
 },
 {
  "id": "weihnachtsquiz/q_041",
  "kind": "emoji",
  "level": 1,
  "kids": true,
  "tags": [
   "jesus"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Das verlorene Schaf",
   "reference": "Lukas 15,3–7",
   "hints": [
    "💯🐑",
    "1️⃣❓",
    "🔦⛰️",
    "🐑",
    "🤗",
    "🎉"
   ],
   "othersCanAnswer": true,
   "passage": "Lukas 15,4–6",
   "marks": [
    "hundert Schafe",
    "ich habe mein Schaf gefunden, das verloren war"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_042",
  "kind": "emoji",
  "level": 2,
  "kids": true,
  "tags": [
   "jesus"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Jesus segnet die Kinder",
   "reference": "Markus 10,13–16",
   "hints": [
    "👨‍👩‍👧‍👦",
    "🚶",
    "🙅",
    "😠",
    "🤗👶",
    "🙌"
   ],
   "othersCanAnswer": true,
   "passage": "Markus 10,13–16",
   "marks": [
    "Lasset die Kindlein zu mir kommen",
    "und segnete sie"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_043",
  "kind": "schaetzen",
  "level": 1,
  "tags": [
   "bibelkunde"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie viele Verse hat das längste Kapitel der Bibel, Psalm 119?",
   "answer": "176 Verse",
   "reference": "Psalm 119",
   "notes": "22 Abschnitte (einer pro hebräischem Buchstaben) zu je 8 Versen.",
   "estimate": {
    "value": null
   },
   "passage": "-"
  }
 },
 {
  "id": "weihnachtsquiz/q_044",
  "kind": "schaetzen",
  "level": 2,
  "tags": [
   "weihnachten",
   "bibelkunde"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie viele Generationen zählt Matthäus im Stammbaum Jesu von Abraham bis Christus?",
   "answer": "42 Generationen (3 × 14)",
   "reference": "Matthäus 1,17",
   "estimate": {
    "value": null
   },
   "passage": "Matthäus 1,17",
   "marks": [
    "vierzehn Glieder"
   ]
  }
 },
 {
  "id": "weihnachtsquiz/q_045",
  "kind": "schaetzen",
  "level": 3,
  "tags": [
   "bibelkunde"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie viele Jahre liegen ungefähr zwischen dem letzten Propheten des Alten Testaments (Maleachi) und der Geburt Jesu?",
   "answer": "Etwa 400 Jahre",
   "reference": "Maleachi ca. 430 v. Chr.",
   "notes": "Die „400 stillen Jahre“ – Maleachi wirkte um 450–430 v. Chr.",
   "estimate": {
    "value": null
   },
   "passage": "-"
  }
 },
 {
  "id": "weihnachtsquiz/q_046",
  "kind": "schaetzen",
  "level": 4,
  "tags": [
   "bibelkunde"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie viele Kapitel hat die ganze Bibel?",
   "answer": "1189 Kapitel",
   "reference": "929 im Alten, 260 im Neuen Testament",
   "estimate": {
    "value": null
   },
   "passage": "-"
  }
 },
 {
  "id": "weihnachtsquiz/q_047",
  "kind": "schaetzen",
  "level": 5,
  "tags": [
   "bibelkunde"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie viele Verse hat die ganze Bibel?",
   "answer": "Etwa 31.100 Verse",
   "notes": "Je nach Übersetzung/Verszählung leicht unterschiedlich (z. B. 31.102 in der King-James-Zählung). Wer am nächsten dran ist, gewinnt.",
   "estimate": {
    "value": null
   },
   "passage": "-"
  }
 },
 {
  "id": "weihnachtsquiz/q_048",
  "kind": "schaetzen",
  "level": 1,
  "kids": true,
  "tags": [
   "weihnachten"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie oft kommt das Wort „Weihnachten“ in der Bibel vor?",
   "answer": "Kein einziges Mal!",
   "notes": "Trickfrage: Die Geburt Jesu steht in der Bibel (Lukas 2, Matthäus 1–2), das Wort „Weihnachten“ aber nicht.",
   "estimate": {
    "value": 0
   },
   "passage": "-"
  }
 },
 {
  "id": "weihnachtsquiz/q_049",
  "kind": "schaetzen",
  "level": 2,
  "kids": true,
  "tags": [
   "weihnachten"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie viele Kilometer ist es ungefähr von Nazareth nach Bethlehem – den Weg, den Maria und Josef gingen?",
   "answer": "Etwa 150 km",
   "reference": "Lukas 2,4–5",
   "notes": "Luftlinie ca. 110 km; auf den damaligen Wegen etwa 150 km – mehrere Tage zu Fuß.",
   "estimate": {
    "value": null
   },
   "passage": "Lukas 2,4–5",
   "marks": [
    "aus der Stadt Nazareth",
    "Bethlehem"
   ]
  }
 },
 {
  "id": "profiquiz/pq_001",
  "kind": "wissen",
  "level": 1,
  "tags": [
   "mose",
   "richter"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wie hieß der Vater von Josua?",
   "answer": "Nun",
   "reference": "Josua 1,1; 4. Mose 13,16",
   "othersCanAnswer": true,
   "phoneMode": "buzzer"
  }
 },
 {
  "id": "profiquiz/pq_002",
  "kind": "wissen",
  "level": 2,
  "tags": [
   "propheten"
  ],
  "q": {
   "type": "standard",
   "prompt": "Welcher Prophet war Viehhirte aus Tekoa und züchtete Maulbeerfeigen?",
   "answer": "Amos",
   "reference": "Amos 1,1; 7,14",
   "othersCanAnswer": true,
   "phoneMode": "buzzer"
  }
 },
 {
  "id": "profiquiz/pq_003",
  "kind": "wissen",
  "level": 3,
  "tags": [
   "koenige"
  ],
  "q": {
   "type": "standard",
   "prompt": "Welcher König von Juda wurde aussätzig, weil er selbst im Tempel räuchern wollte?",
   "answer": "Usija (auch Asarja genannt)",
   "reference": "2. Chronik 26,16–21; 2. Könige 15,5",
   "othersCanAnswer": true,
   "phoneMode": "buzzer"
  }
 },
 {
  "id": "profiquiz/pq_004",
  "kind": "wissen",
  "level": 4,
  "tags": [
   "paulus"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wie hieß der Silberschmied, der in Ephesus einen Aufruhr gegen Paulus anzettelte?",
   "answer": "Demetrius",
   "reference": "Apostelgeschichte 19,24–29",
   "bonus": {
    "points": 50,
    "question": "Für welche Göttin machte er silberne Tempelchen?",
    "answer": "Artemis (Luther: Diana), Apostelgeschichte 19,24"
   },
   "othersCanAnswer": true,
   "phoneMode": "buzzer"
  }
 },
 {
  "id": "profiquiz/pq_005",
  "kind": "wissen",
  "level": 5,
  "tags": [
   "paulus",
   "wunder"
  ],
  "q": {
   "type": "standard",
   "prompt": "Paulus schlug auf Zypern einen Zauberer mit Blindheit. Wie hieß der Zauberer – und welcher Statthalter kam dadurch zum Glauben?",
   "answer": "Elymas (auch Bar-Jesus); der Statthalter Sergius Paulus",
   "reference": "Apostelgeschichte 13,6–12",
   "notes": "Volle Punkte für beide Namen, halbe für einen.",
   "othersCanAnswer": true,
   "phoneMode": "buzzer"
  }
 },
 {
  "id": "profiquiz/pq_006",
  "kind": "werbinich",
  "level": 1,
  "tags": [
   "paulus"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Wer bin ich?",
   "answer": "Apollos",
   "reference": "Apostelgeschichte 18,24–28; 1. Korinther 1,12",
   "hints": [
    "Ich stammte aus Alexandria.",
    "Ich war beredt und mächtig in der Schrift.",
    "Ich kannte nur die Taufe des Johannes.",
    "Priszilla und Aquila legten mir den Weg Gottes noch genauer aus.",
    "In Korinth sagten manche: „Ich gehöre zu Paulus“ – andere nannten meinen Namen."
   ],
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_007",
  "kind": "werbinich",
  "level": 2,
  "tags": [
   "propheten",
   "koenige"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Wer bin ich?",
   "answer": "Obadja, der Hofmeister Ahabs",
   "reference": "1. Könige 18,3–16",
   "hints": [
    "Ich war Hofmeister im Palast eines gottlosen Königs.",
    "Ich fürchtete den Herrn von Jugend auf.",
    "Ich versteckte hundert Propheten in zwei Höhlen, je fünfzig.",
    "Ich versorgte sie mit Brot und Wasser.",
    "Elia schickte mich zu Ahab: „Sag deinem Herrn: Elia ist da!“"
   ],
   "notes": "Nicht der Prophet Obadja – „Obadja“ allein zählt aber als richtig.",
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_008",
  "kind": "werbinich",
  "level": 3,
  "tags": [
   "koenige"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Wer bin ich?",
   "answer": "Barsillai",
   "reference": "2. Samuel 17,27–29; 19,32–41",
   "hints": [
    "Ich war ein sehr reicher Mann aus Gilead.",
    "Als der König vor seinem eigenen Sohn floh, versorgte ich ihn in Mahanajim.",
    "Ich war damals schon 80 Jahre alt.",
    "Der König wollte mich mit nach Jerusalem nehmen – ich wollte lieber in meiner Stadt sterben.",
    "An meiner Stelle zog Kimham mit König David."
   ],
   "notes": "Luther 1912 zählt die Verse in 2. Samuel 19 um einen Vers früher (19,31–40 statt 19,32–41).",
   "othersCanAnswer": true,
   "passage": "2. Samuel 17,27–29; 19,31–40",
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_009",
  "kind": "werbinich",
  "level": 4,
  "tags": [
   "propheten"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Wer bin ich?",
   "answer": "Ebed-Melech",
   "reference": "Jeremia 38,7–13; 39,15–18",
   "hints": [
    "Ich war Kämmerer im Haus von König Zedekia.",
    "Ich stammte aus Kusch (Äthiopien).",
    "Ich setzte mich beim König für einen Propheten ein.",
    "Mit 30 Männern und alten Lumpen zog ich ihn aus einer Zisterne.",
    "Der Prophet war Jeremia."
   ],
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_010",
  "kind": "werbinich",
  "level": 5,
  "tags": [
   "koenige",
   "frauen"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Wer bin ich?",
   "answer": "Rizpa, die Tochter Ajas",
   "reference": "2. Samuel 21,8–11; 3,7",
   "hints": [
    "Ich wachte vom Beginn der Gerstenernte, bis Regen vom Himmel fiel.",
    "Ich breitete einen Sack auf dem Felsen aus.",
    "Ich ließ am Tag keine Vögel und in der Nacht keine wilden Tiere an die Toten heran.",
    "Meine zwei Söhne wurden den Gibeonitern ausgeliefert.",
    "Ich war eine Nebenfrau von König Saul."
   ],
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_011",
  "kind": "lied",
  "level": 1,
  "tags": [
   "lieder"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Welches Lied? (Wörter aus dem Text)",
   "answer": "Du großer Gott",
   "reference": "Evangeliumsklänge 305",
   "hints": [
    "Allmachtswort",
    "gleich goldnen Schiffen",
    "den König dort in seiner Schöne",
    "Dann jauchzt mein Herz dir, großer Herrscher, zu …"
   ],
   "othersCanAnswer": true,
   "extraHints": [
    "Wenn ich auf alle jene Wesen achte, die du regierst und nährest fort und fort,"
   ],
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_012",
  "kind": "lied",
  "level": 2,
  "tags": [
   "lieder"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Welches Lied? (Wörter aus dem Text)",
   "answer": "Welch ein treuer Freund ist Jesus",
   "reference": "Evangeliumsklänge 289",
   "hints": [
    "Freudenstern",
    "der Müden Stärke",
    "Stehst du einsam und verlassen?",
    "Welch ein Vorrecht ist’s, zu bringen alles im Gebet zum Herrn!"
   ],
   "othersCanAnswer": true,
   "extraHints": [
    "… der da immer hilft so gern!"
   ],
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_013",
  "kind": "lied",
  "level": 3,
  "tags": [
   "lieder"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Welches Lied? (Wörter aus dem Text)",
   "answer": "Näher, mein Gott, zu dir",
   "reference": "Evangeliumsklänge 315",
   "hints": [
    "Ruheort",
    "wie Jakob dort",
    "übers Sternenmeer",
    "Wenn auch des Kreuzes Last liegt auf mir …"
   ],
   "othersCanAnswer": true,
   "extraHints": [
    "… soll doch trotz Kreuz und Pein dies meine Losung sein:"
   ],
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_014",
  "kind": "lied",
  "level": 4,
  "tags": [
   "lieder",
   "ostern"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Welches Lied? (Wörter aus dem Text)",
   "answer": "In dem Schatten seines Kreuzes",
   "reference": "Evangeliumsklänge 128",
   "hints": [
    "als Schüler zu den Füßen",
    "nichts von Furcht und Weh",
    "sein Eigentum",
    "wo durch Leiden Jesus bracht’ mir das Heil …"
   ],
   "othersCanAnswer": true,
   "extraHints": [
    "Dort am Kreuz auf Golgatha unsre Reinigung geschah."
   ],
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_015",
  "kind": "lied",
  "level": 5,
  "tags": [
   "lieder"
  ],
  "q": {
   "type": "reveal",
   "prompt": "Welches Lied? (Wörter aus dem Text)",
   "answer": "Es fließet ein Strom",
   "reference": "Evangeliumsklänge 186",
   "hints": [
    "ein zwiefaches Werk",
    "weißer denn Schnee",
    "von der Seite des Herrn",
    "Geh, wasch dich im blutroten Strom!"
   ],
   "othersCanAnswer": true,
   "extraHints": [
    "… ein herrlicher, blutroter Strom;"
   ],
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_016",
  "kind": "emoji",
  "level": 1,
  "tags": [
   "paulus"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Hananias und Saphira belügen die Apostel",
   "reference": "Apostelgeschichte 5,1–11",
   "hints": [
    "🏡💰",
    "🤝",
    "🤫💰",
    "🙊",
    "⚰️",
    "⏳3️⃣",
    "⚰️"
   ],
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_017",
  "kind": "emoji",
  "level": 2,
  "tags": [
   "propheten",
   "wunder"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Elisa lässt das Eisen der Axt schwimmen",
   "reference": "2. Könige 6,1–7",
   "hints": [
    "🧔🧔🏠⬆️",
    "🌳🪓",
    "🪓💦⬇️",
    "😱 „geliehen!“",
    "🪵➡️💦",
    "🪓⬆️"
   ],
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_018",
  "kind": "emoji",
  "level": 3,
  "tags": [
   "koenige"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Saul sucht die Eselinnen seines Vaters und wird von Samuel zum König gesalbt",
   "reference": "1. Samuel 9–10",
   "hints": [
    "👨‍🌾",
    "🫏🫏❓",
    "🔍🔍🔍",
    "👴🔮",
    "🍖🍽️",
    "🫒💧👑"
   ],
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_019",
  "kind": "emoji",
  "level": 4,
  "tags": [
   "vaeter",
   "frauen"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Rahel stiehlt die Hausgötter ihres Vaters Laban und versteckt sie im Kamelsattel",
   "reference": "1. Mose 31,19–35",
   "hints": [
    "🐫🐫🐫",
    "🏃‍♀️",
    "🗿🗿🤫",
    "👴🔎⛺",
    "🐪🪑",
    "🙅"
   ],
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_020",
  "kind": "emoji",
  "level": 5,
  "tags": [
   "richter"
  ],
  "q": {
   "type": "emoji",
   "prompt": "Welche Geschichte ist das?",
   "answer": "Jotams Fabel: Die Bäume suchen einen König – am Ende wird der Dornbusch König",
   "reference": "Richter 9,7–15",
   "hints": [
    "⛰️🧔🗣️",
    "🌳🌳🌳",
    "👑❓",
    "🫒🙅",
    "🍇🙅",
    "🌵👑",
    "🔥🌲"
   ],
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_021",
  "kind": "wissen",
  "level": 1,
  "tags": [
   "jesus",
   "wunder"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wie viele Jahre war der Kranke am Teich Betesda schon krank, als Jesus ihn heilte?",
   "answer": "38 Jahre",
   "reference": "Johannes 5,5",
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_022",
  "kind": "wissen",
  "level": 2,
  "tags": [
   "paulus"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wie viele Menschen waren auf dem Schiff, mit dem Paulus vor Malta Schiffbruch erlitt?",
   "answer": "276",
   "reference": "Apostelgeschichte 27,37",
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_023",
  "kind": "wissen",
  "level": 3,
  "tags": [
   "jesus",
   "wunder"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wie viele steinerne Wasserkrüge standen bei der Hochzeit zu Kana?",
   "answer": "6 Krüge",
   "reference": "Johannes 2,6",
   "bonus": {
    "points": 50,
    "question": "Wie viel fasste jeder Krug?",
    "answer": "Je zwei oder drei Maß (etwa 80–120 Liter), Johannes 2,6"
   },
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_024",
  "kind": "wissen",
  "level": 4,
  "tags": [
   "ostern"
  ],
  "q": {
   "type": "standard",
   "prompt": "Bei Jesu Gefangennahme floh ein junger Mann nackt davon. Was hatte er vorher an, das die Häscher zu fassen bekamen?",
   "answer": "Ein leinenes Tuch (Leinengewand) auf der bloßen Haut",
   "reference": "Markus 14,51–52",
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_025",
  "kind": "wissen",
  "level": 5,
  "tags": [
   "paulus"
  ],
  "q": {
   "type": "standard",
   "prompt": "Nach seiner Bekehrung ging Paulus nach drei Jahren nach Jerusalem, um Petrus kennenzulernen. Wie viele Tage blieb er bei ihm?",
   "answer": "15 Tage",
   "reference": "Galater 1,18",
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_026",
  "kind": "wissen",
  "level": 1,
  "tags": [
   "mose"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wir suchen … den Berg, von dem aus Mose das verheißene Land sah, bevor er starb.",
   "answer": "Nebo (der Gipfel des Pisga)",
   "reference": "5. Mose 34,1",
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_027",
  "kind": "wissen",
  "level": 2,
  "tags": [
   "paulus"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wir suchen … die Stadt, in der die Jünger zuerst „Christen“ genannt wurden.",
   "answer": "Antiochia",
   "reference": "Apostelgeschichte 11,26",
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_028",
  "kind": "wissen",
  "level": 3,
  "tags": [
   "vaeter"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wir suchen … den Ort, an dem Jakob die ganze Nacht mit Gott rang.",
   "answer": "Pnuël (Peniël) am Jabbok",
   "reference": "1. Mose 32,23–32",
   "notes": "„Am Jabbok“ allein: halbe Punkte nach Ermessen.",
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_029",
  "kind": "wissen",
  "level": 4,
  "tags": [
   "koenige"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wir suchen … das Tal, in dem David Goliat besiegte.",
   "answer": "Eichgrund (Terebinthental, Ela-Tal)",
   "reference": "1. Samuel 17,2.19",
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_030",
  "kind": "wissen",
  "level": 5,
  "tags": [
   "koenige"
  ],
  "q": {
   "type": "standard",
   "prompt": "Wir suchen … den zweiten Namen, den Gott dem kleinen Salomo durch den Propheten Nathan gab.",
   "answer": "Jedidja („Geliebter des Herrn“)",
   "reference": "2. Samuel 12,24–25",
   "othersCanAnswer": true,
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_031",
  "kind": "schaetzen",
  "level": 1,
  "tags": [
   "propheten",
   "bibelkunde"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie viele Kapitel hat das Buch Jesaja?",
   "answer": "66 Kapitel",
   "reference": "Jesaja 1–66",
   "notes": "Schöner Zufall: genauso viele wie die Bibel Bücher hat.",
   "estimate": {
    "value": 66
   },
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_032",
  "kind": "schaetzen",
  "level": 2,
  "tags": [
   "jesus"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie viele Kilometer ist der See Genezareth von Nord nach Süd ungefähr lang?",
   "answer": "Etwa 21 km",
   "notes": "Rund 21 km lang und bis zu 13 km breit.",
   "estimate": {
    "value": 21
   },
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_033",
  "kind": "schaetzen",
  "level": 3,
  "tags": [
   "bibelkunde"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie viele Meter liegt das Ufer des Toten Meeres heute ungefähr unter dem Meeresspiegel?",
   "answer": "Etwa 430 Meter",
   "notes": "Tiefster Ort an Land; der Wasserspiegel sinkt jedes Jahr um etwa einen Meter (zuletzt rund 430–440 m).",
   "estimate": {
    "value": 430
   },
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_034",
  "kind": "schaetzen",
  "level": 4,
  "tags": [
   "bibelkunde"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie hoch ist der Berg Hermon (in Metern)?",
   "answer": "2.814 Meter",
   "reference": "Psalm 133,3",
   "notes": "Höchster Berg an der Nordgrenze Israels; sein Schnee speist die Quellen des Jordan.",
   "estimate": {
    "value": 2814
   },
   "phoneMode": "input"
  }
 },
 {
  "id": "profiquiz/pq_035",
  "kind": "schaetzen",
  "level": 5,
  "tags": [
   "paulus"
  ],
  "q": {
   "type": "estimate",
   "prompt": "Wie viele Kilometer sind es Luftlinie von Jerusalem nach Rom – dorthin, wo Paulus am Ende als Gefangener hinkam?",
   "answer": "Etwa 2.300 km",
   "reference": "Apostelgeschichte 28,16",
   "notes": "Luftlinie rund 2.300 km; Paulus reiste per Schiff über Kreta und Malta, das war deutlich weiter.",
   "estimate": {
    "value": 2300
   },
   "phoneMode": "input"
  }
 }
];
