# Auftrag für agy: Fragenpool erweitern

(Sigi startet agy im Terminal mit: „Lies AGY-FRAGENPOOL.md im Repo bibelquiz-studio und mach das.“)

Du arbeitest im Repo bibelquiz-studio (Electron-App + Browser-Version für ein Bibelquiz einer Gemeinde, alles auf Deutsch). Deine Aufgabe: den Fragenpool mit NEUEN, GEPRÜFTEN Fragen erweitern. Denk dir die Fragen selbst aus, prüfe jede Antwort und Bibelstelle im Internet (z. B. bibleserver.com, Lutherbibel 1912 auf zeno.org oder bibel-online.net) und trage sie direkt in die Dateien ein.

## 1. Vorbereitung
    cd /Users/sigi/Projekte/Bibelquizz/bibelquiz-studio
    git switch main && git pull --ff-only
    git switch -c agy/fragenpool   (gibt es den Branch schon: git switch agy/fragenpool && git pull)
Claude arbeitet parallel in einer eigenen Datei (src/shared/pool/claude.js) – die NICHT anfassen. Dopplungen mit Claudes Fragen klärt Claude beim Zusammenführen.
Lies zuerst genau: src/shared/pool/extra.js, src/shared/pool/kategorien.js, src/shared/pool/index.js (TOPICS und KINDS) und scripts/pruefe-pool.mjs. Halte dich exakt an die Helfer-Funktionen und das Muster der vorhandenen Zeilen.

## 2. Wohin welche Frage gehört
- src/shared/pool/extra.js – allgemeine Arten, Helfer:
  std(tags, level, frage, antwort, stelle) · est(tags, level, frage, antwortText, zahl, stelle) · who(tags, level, [Hinweise], antwort, stelle) · emoji(tags, level, [Emojis], antwort, stelle) · choice(tags, frage, [richtig, falsch, falsch, falsch], antwortSatz, stelle) · kids(…) um eine Zeile = Kinderfrage.
  Neue Zeilen VOR der letzten Zeile `];` in einem neuen Abschnitt `// ------ Fragen von agy (Datum)` anhängen.
- src/shared/pool/kategorien.js – Themen-Kategorien, jeweils am ENDE des passenden Abschnitts anhängen (Abschnitte sind mit `// ------ Name` markiert). Erster Parameter ist die Art:
  zitate (Wer sagte das? – Zitat im Wortlaut Luther 1912, Antwort = Person) · verse (Vers ergänzen – Anfang mit „…“, Antwort = Rest im Wortlaut Luther 1912) · namen (Neue Namen) · orte (reveal: Hinweise auf einen Ort) · frauenraten (reveal: eine Frau stellt sich vor) · paare („X und …?“) · gleichnisse (emoji, nur Gleichnisse Jesu) · wunderjesu · traeume · ersten (Wer/was war zuerst?) · tiere · essen (choice, 4 Möglichkeiten) · zahlen (est, Zahl muss in der Bibelstelle stehen) · buecher (blitz mit genau 5 Paaren [Frage, Antwort] zu Bibelbüchern).
  Helfer dort: std(art, tags, level, …), est(art, tags, level, …), reveal(art, tags, level, prompt, [Hinweise], antwort, stelle), emoji(art, tags, level, [Emojis], antwort, stelle), choice(art, tags, level, frage, [richtig, …], antwortSatz, stelle), blitz(art, tags, level, [[f, a], …]).
  Kinderfragen in kategorien.js: Füge oben bei den anderen Helfern einmal `const kids = (e) => ({ ...e, kids: true });` ein und schreibe kids(std('tiere', …)).
- NICHT anfassen: lied/liedQ/song/rec (Lieder und Ohrwurm brauchen Liedtexte bzw. Tondateien der Gemeinde), seed.js (wird aus Vorlagen erzeugt), index.js und alle anderen Dateien.

## 3. Regeln für jede Frage
- level 1–5 = 100–500 Punkte, also von leicht (1, kennt fast jeder) bis schwer (5, nur Bibelkenner). Schwierigkeit ehrlich einschätzen.
- Ruhig auch richtig gemeine, harte Fragen auf Stufe 4–5: unbekannte Details, Nebenfiguren, Namen, die man leicht verwechselt – aber immer eindeutig und mit Bibelstelle belegt.
- Entweder-Oder (choice) zählt in der App immer 300 Punkte; die RICHTIGE Möglichkeit steht IMMER an erster Stelle (die App mischt sie), alle Möglichkeiten verschieden und gleich plausibel.
- Schätzfragen, Art `schaetzen`: Zahlen, die man NICHT wissen kann – man rät. Zählungen (Wie oft steht „Liebe“ in der Lutherbibel 1912?), Geschichte der Bibel (Schreiber, Dauer, Übersetzungen, Handschriften, Gutenberg, Qumran), Orte heute, Bibelmaße in heutigen Maßen (Arche in Metern, Absaloms Haar in Kilogramm; 1 Elle ≈ 45 cm, 1 Lot ≈ 11,4 g, 1 Zentner ≈ 34 kg – die Bibel-Einheit nur in der Antwort nennen).
- Art `zahlen` (Zahlen der Bibel): Zahlen, die man wissen kann, aber nicht muss (Wie alt war Joas, als er König wurde?) – als Schätzfrage (est) oder Entweder-Oder (choice) mit knappen Fangantworten aus ähnlichen Stellen.
- Was fast jeder weiß (Methusalah 969, 40 Tage Regen, 12 Jünger, Psalm 119) nur als Kinderfrage (kids), nie für Erwachsene.
- Entweder-Oder: Die richtige Möglichkeit darf sich nicht verraten – keine einzige „krumme“ Zahl zwischen runden, keine Klammer nur bei der richtigen, nicht viel länger als die anderen. Prüfen mit `node scripts/pruefe-entweder-oder.mjs`.
- Essen und Trinken (Art `essen`): Entweder-Oder UND offene Fragen (std) gemischt.
- Wer bin ich (auch Kinder): Der erste Tipp lässt nachdenken oder führt in die Irre, erst der letzte ist eindeutig. Kinderfragen gelten für Kinder bis 14/15 – ruhig fordernd.
- Emoji-Fragen: Wenn möglich eine Erklärung je Emoji-Zeile in `src/shared/pool/emoji-erklaerungen.js` (gleiche Reihenfolge).
  Zahl als Zahl (z. B. 31102, 2.5). Steht sie in einer Bibelstelle, die Stelle angeben. Ist sie gezählt (Verse, Wörter, Kapitel), selbst in src/shared/bibel/luther1912.js nachzählen (z. B. mit einem kurzen node-Skript) und als Stelle z. B. „Lutherbibel 1912 (gezählt)“ angeben; in der Antwort sagen, was gezählt wurde. pruefe-pool meldet solche Fragen mit ✗ – das ist dann in Ordnung.
- reveal/who: 4–5 Hinweise, vom schwersten zum leichtesten; der Name selbst darf in keinem Hinweis vorkommen. emoji: 3–5 Emoji-Hinweise.
- Kinderfragen (kids): einfach, für 6–10 Jahre, bekannte Geschichten, level 1–2. Ziel: mindestens 2 Kinderfragen je Art.
- Jede Antwort eindeutig und kurz; die Bibelstelle so genau wie möglich im Format der Datei: „1. Mose 4,9“, „Johannes 3,16“, „Lukas 1,26–31“, „Matthäus 26,14–16; Markus 14,10“ (Buchnamen ausgeschrieben wie in den vorhandenen Zeilen, Gedankenstrich – bei Bereichen). Namen in Luther-Schreibweise (Elia, Elisa, Josua, Ruth …).
- Zitate und Vers-Antworten im Wortlaut der Lutherbibel 1912 („daß“, „Weib“, „HERR“). Die eingebaute Bibel liegt in src/shared/bibel/luther1912.js – dort nachsehen.
- **Luther UND Schlachter:** Die Gemeinde liest Luther 1912 und Schlachter 2000. Prüfe JEDE Frage in beiden Übersetzungen (Schlachter 2000 z. B. auf bibleserver.com, Kürzel SCH2000). Die Frage muss in beiden stimmen:
  - Antwort, Zahl und Stelle müssen in beiden passen. Steht in einer der beiden etwas anderes (andere Zahl, anderer Vers, anderes Tier/Ding), die Frage weglassen oder so stellen, dass sie in beiden stimmt.
  - Heißt ein Name oder Ort verschieden, beide Formen in die Antwort: „Mardochai (Schlachter: Mordechai)“, „Thamar (Schlachter: Tamar)“.
  - Gezählte Zahlen (wie oft ein Wort vorkommt, Verse …) unterscheiden sich je Übersetzung: in der Frage „in der Lutherbibel 1912“ sagen.
  - Zitate und „Vers ergänzen“: Wortlaut Luther 1912. Nimm nur Verse, die in Schlachter ähnlich klingen, damit man sie mit beiden Bibeln erkennt. Weicht der Schlachter-Wortlaut deutlich ab, ihn in notes angeben: { notes: 'Schlachter: „…“' }.
- tags: eine oder mehrere Themen-IDs aus TOPICS (weihnachten ostern schoepfung vaeter mose richter koenige propheten jesus wunder paulus frauen bibelkunde), nie „alle“ und nie „lieder“.
- KEINE Dopplung: Prüfe vor jeder Frage mit grep in src/shared/pool/, ob es dieselbe Frage oder dieselbe Antwort in derselben Art schon gibt. Nichts erfinden – lieber eine Frage weglassen als eine unsichere aufnehmen. Keine Fragen über strittige Auslegungen.
- Im Internet prüfen: Bibelstelle aufrufen und lesen, ob Antwort und Zahl wirklich dort stehen.

## 4. Menge und Schwerpunkt – KEINE Obergrenze
Es gibt keine Höchstzahl. Arbeite so lange weiter, wie dir neue, gute und geprüfte Fragen einfallen – such und such weiter, die ganze Bibel durch (AT und NT, alle Bücher). Erst aufhören, wenn dir in keiner Art mehr eine neue Frage einfällt, die nicht schon im Pool ist, oder wenn ich dich stoppe.
Reihenfolge: zuerst die Arten mit wenigen Fragen, besonders auf den Stufen 4 und 5:
gleichnisse, traeume, namen, wunderjesu, essen, orte, frauenraten, werbinich (who), emoji, buecher (Blitzrunden auf allen Stufen), choice (extra.js), dazu Kinderfragen für alle Arten (zitate, tiere, orte, paare, wunderjesu, essen, zahlen, ersten …). Danach alle anderen Arten weiter auffüllen (wissen, schaetzen, zitate, verse, paare, ersten, tiere, zahlen …).
Verteile über alle Themen, besonders auch richter, koenige, propheten, paulus.

## 5. In Runden arbeiten: prüfen, committen, pushen
Arbeite in Runden von etwa 30–50 Fragen. Nach JEDER Runde:
    node scripts/pruefe-pool.mjs          # Kategorie-Fragen gegen Luther 1912
    node scripts/pruefe-pool.mjs extra    # extra.js
    node scripts/doppelte-fragen.mjs kat  # inhaltlich doppelte Fragen (auch anders formuliert, auch über Arten hinweg)
    npm test
Prüfe nur deine eigenen neuen Fragen (gegen Luther 1912, Schlachter 2000 und auf Dubletten). Fragen, die schon auf main sind, sind geprüft – nicht erneut prüfen und nicht ändern.
Bei doppelte-fragen.mjs jedes Paar mit einer deiner neuen Fragen ansehen: Ist es inhaltlich dieselbe Frage (gleiche Geschichte, gleiche Antwort), deine Frage wieder löschen. Gleiche Antwort auf eine ganz andere Frage ist in Ordnung.
Jede ✗-Meldung zu deinen neuen Fragen ansehen: entweder Stelle/Antwort korrigieren oder (wenn nur das Stichwort anders geschrieben ist) bewusst so lassen. npm test muss grün sein – sonst erst reparieren. Dann sofort sichern:
    git add src/shared/pool/extra.js src/shared/pool/kategorien.js
    git commit -m "Fragenpool: Runde N von agy (Anzahl je Art)"
    git push -u origin agy/fragenpool
Danach direkt mit der nächsten Runde weitermachen, ohne nachzufragen.
Keinen Pull Request mergen und nie auf main pushen.

## 6. Am Ende
Schreib eine kurze Liste: wie viele Fragen je Art und Stufe insgesamt, welche ✗-Meldungen du bewusst stehen gelassen hast und wo du unsicher warst.
