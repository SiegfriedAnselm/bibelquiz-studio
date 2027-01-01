# Bibelquiz-Studio – Anleitung

Mit dem Bibelquiz-Studio erstellst du ein Quiz im Jeopardy-Stil, spielst es über den Beamer und zählst dabei die Punkte der Teams.

- **Programm (Mac/Windows):** `npm install`, danach `npm start`. Ein Installer folgt später.
- **Im Browser:** https://siegfriedanselm.github.io/bibelquiz-studio/ (am besten Chrome oder Edge).
  Die Quizze liegen dann nur in diesem Browser auf diesem Rechner, deshalb regelmäßig exportieren.
  Nach dem ersten Öffnen mit Internet funktioniert die Browser-Version auch **offline** – samt Bibeltext und
  PDF-Noten. Hängt das WLAN vor Ort, startet sie nach wenigen Sekunden aus dem Zwischenspeicher.

<details>
<summary><b>Windows: Das Programm startet nicht</b></summary>

**„Die Ausführung von Skripts ist auf diesem System deaktiviert“** (PowerShell): einmalig ausführen

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

und PowerShell neu öffnen. Alternativ die Eingabeaufforderung (cmd) benutzen.

**„Electron failed to install correctly“**: Electron hat sein Programm heruntergeladen, aber nicht fertig
entpackt (im Ordner `node_modules\electron\dist` fehlt die `electron.exe`). Dann im Projektordner in PowerShell
von Hand entpacken:

```powershell
$zip = Get-ChildItem "$env:LOCALAPPDATA\electron\Cache" -Recurse -Filter "electron-v*-win32-x64.zip" | Select-Object -First 1; $zip.FullName
Expand-Archive -Path $zip.FullName -DestinationPath node_modules\electron\dist -Force
Set-Content -Path node_modules\electron\path.txt -Value "electron.exe" -NoNewline
npm start
```

Das ist nach jedem Neuinstallieren von `node_modules` oder einer neuen Electron-Version wieder nötig.
Hilft es nicht: `node_modules` löschen (`Remove-Item -Recurse -Force node_modules`), `npm install` wiederholen
und es danach erneut versuchen.

</details>

---

## 1. Übersicht

Auf der Startseite stehen alle Quizze. Pro Quiz gibt es diese Knöpfe:

| Knopf | Was passiert |
|---|---|
| **Bearbeiten** | Öffnet den Editor. |
| **▶ Spielen** | Teams anlegen und das Spiel starten. |
| **Exportieren** | Speichert das Quiz als **eine** `.bibelquiz`-Datei, inklusive aller Bilder, Lieder und Töne. |
| **Duplizieren** | Legt eine Kopie an, z. B. als Ausgangspunkt fürs nächste Jahr. |
| **🗑** | Löscht das Quiz. Vorher wird angeboten, es zu exportieren. |

Oben gibt es **+ Neues Quiz** und **⇪ Quiz importieren …**. Beim Import einer Datei, deren Quiz du schon hast,
fragt das Programm: *Abbrechen*, *Als Kopie hinzufügen* oder *Vorhandenes ersetzen*.

### ✨ Quiz nach Thema

**✨ Quiz nach Thema** stellt in Sekunden ein fertiges Quiz zusammen – auf dem Laptop, im Browser und auf dem Tablet.
Ohne Internet kommen alle Fragen aus dem eingebauten Fragenpool; mit der **KI-Anbindung** schreibt Claude dazu, was im Pool zum Thema fehlt.
Aufgebaut wie das Quiz „Weihnachtsfeier 2026“: ein paar Kategorien zum Thema, der Rest Querbeet durch die Bibel.

1. **Thema** eingeben – egal welches: *Weihnachten*, *Mose, Wunder*, *David*, *Elia* … oder einen Vorschlag antippen.
   Ein bekanntes Thema (die Vorschläge) nimmt alle Fragen zu diesem Thema; jedes andere Wort wird in den Fragen,
   Antworten und Hinweisen gesucht. Unter den Feldern steht, wie viele passende Fragen es gibt.
2. **Kategorien zum Thema** (z. B. 2) und **Kategorien insgesamt** (z. B. 8) wählen, Kinderfragen an/aus, wer will einen Titel.
   *Kategorien zum Thema* auf 0 ergibt ein reines Querbeet-Quiz.
3. Optional **„Fehlende Fragen von der KI schreiben lassen (Internet)“** anhaken und einmal den KI-Schlüssel eintragen
   (bei console.anthropic.com anmelden → *API Keys* → Schlüssel erstellen, beginnt mit `sk-ant-`; Guthaben aufladen).
   Der Schlüssel bleibt nur auf diesem Rechner bzw. in diesem Browser. Ein Quiz kostet je nach Lücken nur wenige Cent.
   In der Konsole unter *Limits* ein kleines monatliches Ausgabenlimit setzen (z. B. 5 €): In der Browser-Version könnten
   andere Seiten unter derselben github.io-Adresse den gespeicherten Schlüssel lesen – mit Limit kann das nie teuer werden.
4. **Quiz erstellen** – das Quiz öffnet sich im Editor (mit KI dauert es etwa eine Minute). Bitte kurz durchsehen und anpassen, wie jedes andere Quiz.

So wird das Quiz gebaut:
- Welche Kategorien vorkommen, ist **bei jedem Quiz zufällig** – so wird jedes Quiz anders.
  Möglich sind *Bibelwissen*, *Welches Lied?*, *Wer bin ich?*, *Emojis*, *Entweder-Oder*, *Schätzen*, *Blitzrunde* und die
  Themen-Kategorien (*Wer sagte das?*, *Vers ergänzen*, *Neue Namen*, *Orte der Bibel*, *Frauen der Bibel*,
  *Wer gehört zusammen?*, *Gleichnisse in Emojis*, *Wunder Jesu*, *Träume und Visionen*, *Die Ersten*, *Tiere der Bibel*,
  *Essen und Trinken*, *Zahlen der Bibel*, *Wahr oder Mythos?*, *Sprichwörter aus der Bibel*, *Berufe der Bibel*,
  *Gegenstände & Waffen*, *Familie & Verwandtschaft*, *Lügen, Listen & Verkleidungen*, *Pflanzen & Natur*,
  *Gefängnis & Befreiung*, *Engel & Himmelsboten*, *Feste & Heiligtum*, *Was war zuerst?*, *Musik & Instrumente*).
- Als Themen gibt es auch *Psalmen & Weisheit*, *Pfingsten & Heiliger Geist*, *Exil & Rückkehr*, *Endzeit & Offenbarung*,
  *Jünger & Apostel*, *Erntedank & Natur* und *Gebet & Vertrauen*.
- Der Fragenpool enthält zu **jedem Kapitel der Bibel** mindestens eine Frage.
- Die **Kategorien zum Thema** stehen vorn und werden mit Fragen zum Thema gefüllt (eine Wissens-Kategorie heißt dann
  wie das Thema, z. B. „Weihnachten“). Die übrigen sind **Querbeet** durch die ganze Bibel, jede Art höchstens einmal.
- **Jede Kategorie ist immer voll:** fünf Felder mit 100–500 Punkten von leicht nach schwer (auch Entweder-Oder;
  Blitzrunde ⚡ 1–5) und – wenn Kinderfragen an sind – immer genau 2 Kinderfragen (100 und 200). Keine Antwort kommt doppelt vor.
  Alle Blitzrunden ziehen aus einem gemeinsamen **Blitz-Stapel mit 120 Fragen** (kreuz und quer, alle Runden gleich schwer).
  Jede Runde macht dort weiter, wo die vorige aufgehört hat; eine Frage, bei der die Zeit abläuft, wird übersprungen.
  Der Stand wird im Quiz gespeichert: Ein neues Spiel mit demselben Quiz macht dort weiter – außer mehr als die Hälfte
  ist schon verbraucht, dann beginnt es wieder bei Frage 1. Im Fragenpool bleiben alle Fragen für andere Quizze erhalten. Die Kategorien bekommen **deutlich verschiedene Farben**
  (nie zwei fast gleiche, z. B. zwei Orangetöne).
  Jedes Mal entsteht ein etwas anderes Quiz.
- Fehlen zum Thema Fragen, schreibt sie die **KI** (Fragen von der KI stehen in den Notizen mit „Von der KI geschrieben“ –
  bitte kurz prüfen). Ohne KI oder ohne Internet werden die Lücken mit Fragen derselben Art aus dem Pool gefüllt; reicht es
  zum Thema gar nicht, sagt das Programm Bescheid und macht mehr Querbeet-Kategorien.
- *Ohrwurm: Lied und Vers* kommt nie automatisch ins Quiz, weil die Tondateien fehlen; die Fragen dazu stehen im Pool.
- **Kinderfragen passen zur Kategorie:** Unter *Entweder-Oder* stehen nur Entweder-Oder-Kinderfragen, unter *Wer bin ich?*
  nur Rate-Fragen, unter *Emojis* nur Emoji-Fragen usw. *Essen und Trinken* mischt Entweder-Oder und offene Fragen,
  *Zahlen der Bibel* mischt Entweder-Oder und Schätzfragen – bei jedem Quiz zufällig.
- **Schätzen** heißt: Das kann man nicht wissen, nur raten (Zählungen, Geschichte der Bibel, Orte heute, Bibelmaße in Metern
  und Kilogramm; gerechnet mit 1 Elle ≈ 45 cm, 1 Lot ≈ 11,4 g, 1 Zentner ≈ 34 kg). *Zahlen der Bibel* darf man wissen,
  muss man aber nicht. Was fast jeder weiß (Methusalah, 40 Tage Regen …), kommt nur noch als Kinderfrage.

**Mehr Fragen:** Fehlen Fragen zu einem Thema oder einer Kategorie, einfach Claude im Projekt bitten
(„Schreib 20 Fragen zum Thema Hirten“). Die Fragen kommen in den Fragenpool und sind nach dem nächsten Update dabei.

Für Entwickler: Der Pool liegt in `src/shared/pool/`. `kategorien.js` hat je Kategorie einen Abschnitt – neue Fragen
einfach dort anhängen; sonstige Fragen kommen nach `extra.js`. `claude.js` enthält weitere Fragen aller Arten von Claude,
agy schreibt nach dem Auftrag in `AGY-FRAGENPOOL.md`. Schätzfragen sollen Zahlen sein, die man nicht wissen kann
(z. B. „Wie viele Verse hat das NT?“) – solche Zahlen sind in der eingebauten Lutherbibel nachgezählt. Die Fragen der Vorlagen holt `node scripts/make-pool.mjs`
nach `seed.js` (nach jeder Änderung an einer Vorlage neu laufen lassen – `npm test` meldet es sonst).
Umsortierte Fragen (andere Kategorie, Kinderfrage, Schätz- → Entweder-Oder-Frage) stehen in `umsortiert.js`, die Erklärungen
zu den Emojis in `emoji-erklaerungen.js`. `node scripts/pruefe-entweder-oder.mjs` findet Entweder-Oder-Fragen, die sich durch ihre
Form verraten (nur die richtige Zahl „krumm“, nur die richtige mit Klammer oder viel länger) – `npm test` prüft das auch.
`node scripts/pruefe-pool.mjs` prüft neue Fragen gegen die eingebaute Lutherbibel 1912: Ist die Bibelstelle vorhanden,
und steht ein Stichwort der Antwort (bzw. die Zahl beim Schätzen) im Text? Mit `-v` zeigt es zu jeder Frage den Bibeltext.

**Mitgelieferte Quizze:** *Beispielquiz* (zeigt alle Fragetypen) und *Weihnachtsquiz*: 7 Kategorien mit je 5 Fragen
und 2 Kinderfragen – zwei rund um Weihnachten bzw. Weihnachtslieder, der Rest quer durch die Bibel, darunter *Entweder-Oder*
mit besonders kniffligen Fallen (vier Antworten, oft fast gleich, nur eine stimmt; eine Frage mit Zusatzfrage für +100) – dazu 5 Blitzrunden
mit zusammen 200 leichten Fragen und 2 Kinder-Blitzrunden. Keine Person, Geschichte oder Liedzeile kommt doppelt vor,
jedes Lied nur einmal. Die Liedtexte sind mit den Noten der Gemeinde abgeglichen (z. B. „Stille Nacht“ in der Fassung aus dem Russischen).
*Bibelquiz für Profis*: schwere Fragen für den Handy-Modus, bei dem jedes Team jede Frage beantworten kann – 7 Kategorien mit je 5 Fragen,
ohne Kinderfragen und Blitzrunde. *Bibelwissen* läuft mit Buzzer, alle anderen Kategorien (Wer bin ich?, Welches Lied?, Emojis, Details,
Wir suchen, Schätzen) mit eingetippten Antworten. Jede Antwort hat eine Bibelstelle, die Liedtexte stammen aus den Evangeliumsklängen.
Ohne Handys lässt es sich genauso spielen.
Neue mitgelieferte Quizze erscheinen nach einem Update automatisch in der Liste; ein gelöschtes kommt nicht wieder.
Gibt es eine neue Fassung eines mitgelieferten Quiz, wird es ersetzt – aber nur, wenn du es nicht selbst bearbeitet hast.
Sonst bleibt deine Fassung, und die neue kommt zusätzlich dazu.
Tipp: Vor dem Bearbeiten **Duplizieren**, dann bleibt das Original erhalten.

**Lange Kategorienamen:** Am Brett wird nie mitten im Wort getrennt; bei langen Wörtern wird die Schrift kleiner.
Kurze Namen (ein Wort, höchstens ca. 11 Buchstaben) sind am besten lesbar.

**Austausch über Dropbox:** Auf Rechner A exportieren, die Datei in die Dropbox legen und auf Rechner B importieren.
Alle Medien stecken in der Datei.

## 2. Quiz bearbeiten

Oben in der Editor-Leiste gibt es **🖨️ Spickzettel drucken**: erzeugt einen schwarz-weiß-druckfreundlichen Moderations-Spickzettel mit allen Kategorien, Fragen, Kinderfragen, fett gedruckten Lösungen, markierten Entweder-Oder-Antworten, Bibelstellen, Bonusfragen, Notizen und Blitzrunden-Tabellen.

Links stehen die **Kategorien**: hinzufügen, umbenennen, Farbe wählen, verschieben, löschen.
Unter dem Namen steht die **Erklärung**: ein Satz, der die Kategorie im Kategorien-Intro vorstellt
(z. B. „Wörter aus einem Weihnachtslied erscheinen nach und nach – welches Lied ist gemeint?“).
Bleibt sie leer, nimmt das Programm einen passenden Standardsatz zum Fragetyp (grau im Feld zu sehen).
Kategorien und Fragen pro Kategorie sind frei wählbar.

Pro Kategorie stellst du ein, **wer antwortet**:

- **Nur das wählende Team** (Standard): Das Team, das dran ist, antwortet.
- **Alle Teams:** Alle antworten gleichzeitig (z. B. auf Zettel). Beim Spielen kreuzt du an, welche Teams richtig lagen. Jedes davon bekommt die vollen Punkte.

In der Mitte stehen die **Fragen** der gewählten Kategorie, mit zwei Reitern:

- **Fragen:** die normalen Felder auf dem Brett.
- **🧒 Kinderfragen:** eigene Zeile auf dem Brett, erscheint nur, wenn beim Spielstart „Kinder spielen mit“ an ist. Jedes Team darf sie wählen, ein Kind aus dem Team antwortet.
  Ist die Frage zu schwer, kannst du in der Moderation **👪 Eltern raten mit** anhaken: Dann dürfen die Eltern mithelfen, es gibt aber nur noch **75 % der Punkte**
  (100 → 75, 200 → 150, 300 → 225; auf 5 gerundet). Der Beamer zeigt das an. Der Haken gilt nur für diese Frage und lässt sich nicht mehr ändern, sobald Punkte gebucht sind.

Neue Fragen legst du über die Typ-Knöpfe an:

| Typ | Wofür | Ablauf im Spiel |
|---|---|---|
| **❓ Frage & Antwort** | Normale Frage mit Antwort | Frage → Antwort |
| **😊 Emoji-Reihe** | Geschichte in Emojis | Emojis erscheinen nacheinander → Antwort (mit „Erklärung je Emoji-Zeile“ steht bei der Auflösung unter jedem Emoji, wofür es steht) |
| **🖼️ Bild / Hinweise aufdecken** | Bild oder Hinweise, die nach und nach aufgedeckt werden | Schritt für Schritt → Antwort |
| **🎵 Ohrwurm (Audio)** | Lied erraten | Ausschnitt 1 (z. B. 2 s) → Ausschnitt 2 (4 s) → … → Antwort |
| **⚡ Blitzrunde** | Ein Team, viele schnelle Fragen | Team wählen → Countdown (z. B. 30 s) → je richtiger Antwort Punkte. Nach Ablauf zeigt der Beamer unter den Punkten die gelesenen Fragen mit Lösung (richtig grün, falsch rot) |
| **🔢 Schätzfrage** | Schätzfrage | Frage → Lösung |
| **⚖️ Entweder-Oder** | Vier Möglichkeiten, nur eine stimmt – immer 300 Punkte, wer es ohne Möglichkeiten weiß +100 | Frage → Möglichkeiten → richtige leuchtet grün, falsche werden durchgestrichen |

### 💡 Vorschläge aus dem Fragenpool

Während du eine **Frage** (oder eine **Antwort**) eintippst, schaut das Programm im Fragenpool nach, ob es die Frage schon gibt –
in allen Kategorien, auch mit Tippfehlern oder anderer Wortform („Goliat“ findet „Goliath“, „Hirte“ findet „Hirten“).
Unter dem Feld erscheinen dann bis zu sechs Vorschläge mit Antwort und Kategorie.

- **Anklicken** (oder mit **↓ ↑** auswählen und **Enter**) übernimmt die Frage samt Antwort, Bibelstelle, Bonusfrage und Notizen.
  Punkte und Platz der Frage bleiben.
- Steht die Frage im Pool als **anderer Typ**, wird sie passend **umgewandelt**, z. B.:
  - Entweder-Oder → Frage & Antwort: die richtige Möglichkeit wird zur Antwort (bei „Was stimmt NICHT?“ stehen die Möglichkeiten in der Frage).
  - Frage & Antwort → Entweder-Oder: drei falsche Möglichkeiten werden aus ähnlichen Antworten im Pool gewählt (bei Zahlen gestaffelt, z. B. 20 / 60 / 80 Tage) – **bitte prüfen**.
  - Wer bin ich? / Welches Lied? / Emojis → Frage & Antwort: alle Hinweise stehen in einer Frage.
  - Frage → Hinweise aufdecken: jeder Satz der Frage wird ein Hinweis.
  Was noch fehlt (z. B. Emojis oder eine Tondatei), steht in den **Notizen**.
- Wer den Typ aus dem Pool behalten will, klickt rechts daneben auf **„so übernehmen“** (z. B. „⚖️ so übernehmen“).
- **Esc** schließt die Vorschläge. „schon im Quiz“ zeigt, dass diese Pool-Frage in diesem Quiz bereits vorkommt.

Das alles läuft ohne Internet und ohne KI.

Bei jeder Frage kannst du eintragen:

- Punkte und optional einen eigenen **Text am Brett** (z. B. „Blitz“)
- Antwort und Bibelstelle
- Bild
- **Bonusfrage** (Zusatzfrage), z. B. +50 für die Bibelstelle – mit eigener Frage und Antwort. Die Zusatzfrage ist **nie von selbst** zu sehen:
  Erst nach der Auflösung erscheint in der Moderation der Knopf **„➕ Zusatzfrage“** (Taste **X**). Ein Klick zeigt sie groß unter der Antwort,
  danach löst **Weiter** („Zusatzfrage auflösen“) sie auf. Ohne Klick geht **Weiter** wie gewohnt zur Bibelstelle bzw. zurück zum Brett.
  Ein zweiter Klick („➕ Zusatzfrage ausblenden“) nimmt sie wieder weg.
  **Mit Handys:** Sobald die Zusatzfrage am Beamer steht, bekommt **jedes Team** am Handy ein Textfeld dafür, nicht nur das Team,
  das die Hauptfrage beantwortet hat. In der Moderation stehen die Antworten unter der Zusatzfrage, passende sind schon angekreuzt
  („erkannt“), Antippen schaltet um. Mit **Antwort am Beamer zeigen** bekommen alle angekreuzten Teams die Bonuspunkte und die Handys
  zeigen die Lösung. Hat die Zusatzfrage keine Lösung eingetragen, löst du mit **✔ Auflösen** auf. Verklickt? **↺ Zusatzfrage-Wertung zurücksetzen**.
- **Bei falsch dürfen die anderen Teams antworten:** Liegt das Team daneben, dürfen die anderen ran. Wer dann richtig antwortet, bekommt die halben Punkte.
- **Notizen für den Moderator**: Die sieht nur der Laptop, nicht der Beamer.
- **Zusatzhilfe – nur bei Bedarf:** Zeilen, die nicht mit „Weiter“ kommen. Du blendest sie beim Spielen nur ein, wenn keiner draufkommt –
  z. B. bei „Welches Lied?“ für die Kinder die Liedzeile vor dem letzten Hinweis („Ihr Kinderlein, kommet, o kommet doch all!“).
- **Lied zur Auflösung:** Bei jeder Frage (egal ob Liedtext, Melodie oder sonst etwas) kannst du eine Audiodatei hochladen
  und/oder einen Link eintragen (z. B. ein YouTube-Video). Beim Ohrwurm wird ohne eigene Datei die Ohrwurm-Datei genommen.
  Mit **Startstelle** und **Dauer** spielt das Lied nicht von vorn, sondern z. B. ab 1:23 für 10 Sekunden und wird danach
  sanft ausgeblendet (3 s). „Aktuelle Player-Position als Startstelle übernehmen“ und **▶ Testen** helfen beim Einstellen.
  Dauer leer = bis zum Ende.

Für den **Ohrwurm** lädst du eine MP3 hoch und legst die Startstelle fest. „Aktuelle Player-Position übernehmen“ hilft dabei.
Danach legst du die Länge der Ausschnitte fest und probierst sie mit den Test-Knöpfen aus.

**Schwerer machen – jeder Ausschnitt von einer anderen Stelle:** Hinter jedem Test-Knopf kannst du bei *ab Sekunde* eine eigene Startstelle eintragen
(oder mit **⤓ Position** die aktuelle Player-Position übernehmen), z. B. 1. mitten aus der Strophe, 2. Beginn des Refrains, 3. Liedanfang.
Bleibt das Feld leer, gilt die gemeinsame Startstelle. Längen mit Komma schreibst du mit Punkt: `1.5, 2, 3`.

**MIDI-Dateien** (`.mid`, `.midi`) gehen genauso: „Datei wählen …“ und das Lied-MIDI anklicken, z. B. direkt aus der Dropbox
(`GG ERL_YouTube/Lieder/Lieder überarbeitet/MIDI`). Die App rechnet die Noten beim Hochladen einmal in eine normale Tondatei (WAV) um,
ohne Internet. Die Melodie klingt laut, die Begleitung leise darunter, Stille am Anfang fällt weg. Startstelle, Ausschnitte,
„Ganzes Lied abspielen“ und Exportieren funktionieren wie bei einer MP3. Hat das Lied ein Vorspiel, setzt du die Startstelle dahinter.
Änderst du das MIDI später, lädst du es neu hoch. Viele auf einmal umrechnen: `node scripts/midi-zu-wav.mjs <Zielordner> <Dateien>`.

Für die **Blitzrunde** gibst du Fragen einzeln ein oder fügst viele auf einmal ein, eine pro Zeile im Format `Frage | Antwort`.
Ein Blitzfeld ohne eigene Fragen zieht aus dem **⚡ Blitz-Stapel** des Quizzes (unter **Einstellungen**, aufklappbar). Dort siehst
und bearbeitest du die Stapel-Fragen, siehst, wo das nächste Spiel beginnt, und kannst mit **Wieder bei Frage 1 beginnen** zurückstellen.
Ältere Quizze, deren Blitzfelder eigene Fragen haben, laufen wie bisher. Auf dem Spickzettel steht der Stapel einmal am Ende.

Rechts siehst du eine **Vorschau** (Brett / Frage / Antwort) und unter **Prüfung** eine Liste offener Punkte (z. B. fehlende Antworten/Audios, doppelte Fragen/Antworten, aufeinanderfolgende gleiche Blitz-Antworten, fehlendes „Alle Teams“ bei Schätz-Kategorien, doppelte Entweder-Oder-Optionen, nicht erkannte Bibelstellen oder unmarkierte Notenseiten).
Unter **Einstellungen** stehen die Standardzeit der Blitzrunde und der Start- und Stopp-Ton.

Alles wird automatisch gespeichert.

## 3. Spielen

1. **▶ Spielen** klicken.
2. Teams anlegen (2–9) mit Namen und Farbe.
3. Unter **Wer beginnt?** das Startteam wählen (oder 🎲 Zufällig). Danach ist reihum das nächste Team dran.
   Oben auf dem Beamer steht immer „*Team …* ist an der Reihe“. In der Moderator-Ansicht lässt sich das jederzeit ändern
   (Auswahl oben oder Klick auf die Team-Karte unten).
4. Optional **Kinder spielen mit** einschalten.
   **💎 Jokerfelder** und das **🎬 Kategorien-Intro** sind standardmäßig an (siehe unten).
5. Den Modus wählen:
   - **Beamer als zweiter Bildschirm** (empfohlen):
     - Der Beamer zeigt das Quiz im Vollbild.
     - Der Laptop zeigt die Moderator-Ansicht mit Antworten, Notizen, Blitzrunden-Fragen und Punkteknöpfen.
     - Im Browser öffnet sich der Beamer als eigenes Fenster. Dieses Fenster auf den Beamer ziehen und dort doppelklicken oder **F** drücken für Vollbild.
   - **Nur ein Bildschirm / gespiegelt:** Nur die Quiz-Ansicht. Die Steuerung läuft über die Tastatur. Solange eine Frage
     bewertet werden muss, blendet sich unten rechts eine kleine Leiste mit **✔ Richtig / ✘ Falsch** (bzw. Teams ankreuzen)
     ein – so geht das Bewerten auch mit der Maus. Bis zur Antwort ist sie blass, mit der Antwort deutlich sichtbar.
6. Der Spielstand wird laufend gespeichert. Nach einem Absturz oder Neustart bietet das Programm **Fortsetzen** an.
7. Gespielte Felder sind am Brett gesperrt. Wurde ein Feld aus Versehen geöffnet, in der Moderation (Laptop oder Tablet)
   auf das graue Feld klicken und **Freigeben** bestätigen – danach lässt es sich noch einmal spielen.
   Schon vergebene Punkte bleiben dabei stehen; falls nötig mit **↶** (Taste **Z**) zurücknehmen.

### Richtig oder falsch?

In der Moderator-Ansicht steht unter der Antwort, welches Team dran ist, dazu **✔ Richtig** und **✘ Falsch**:

- **Richtig:** Der Beamer leuchtet grün auf, die Punkte gehen automatisch an das Team und die Antwort erscheint. Danach geht es mit „Zurück zum Brett“ weiter.
- **Falsch:** Der Beamer leuchtet rot auf.
  - Ist bei der Frage „andere Teams dürfen antworten“ angehakt, steht auf dem Beamer „Die anderen Teams dürfen antworten“.
    Du klickst die Teams an, die richtig lagen (halbe Punkte), dann **Fertig – Antwort zeigen**.
  - Sonst erscheint direkt die Antwort.
- In Kategorien mit **Alle Teams** klickst du alle Teams an, die richtig lagen, dann **Fertig – Antwort zeigen**.
- Verklickt? **↺ Bewertung zurücksetzen** nimmt die Bewertung samt Punkten zurück.
- **✎ Teilpunkte:** Bei Fragen mit mehreren Antworten (z. B. 5 von 7 richtig) an der Teamkarte unten auf **✎** klicken.
  „5 von 7“ eintragen (oder ¼, ⅓, ½, ⅔, ¾ antippen), das Programm rechnet die Punkte aus (auf 10 gerundet, z. B. 500 → 360),
  die Zahl lässt sich noch ändern. **Buchen** (oder Enter) schreibt sie dem Team gut. Das zählt als bewertet.
  Am Brett heißt der Knopf **✎ Punkte**: Dort trägst du einfach eine Zahl ein, z. B. als Korrektur (mit Minus wird abgezogen).
  Geht auch am Tablet. Verbucht? **↶** (Taste **Z**) nimmt es zurück.
- **Erst bewerten, dann zum Brett:** Solange eine Frage nicht bewertet ist (Richtig/Falsch, Teams angekreuzt, Handys aufgelöst
  oder Punkte von Hand vergeben), führt **Weiter** nicht zurück zum Brett. Stattdessen leuchtet der Bewertungskasten orange
  und der Knopf heißt „Erst Richtig / Falsch wählen“. Wusste es keiner, klickst du **✘ Falsch** und dann **Weiter**
  – auch wenn danach noch die anderen Teams für halbe Punkte zur Auswahl stehen, musst du keins davon antippen. Wer bewusst ohne Wertung
  raus will, nimmt **⌂ Brett** bzw. **Esc** (im Einzelbildschirm: **↩ Ohne Wertung zum Brett** in der Leiste).

### 🎬 Kategorien-Intro

Zu Beginn stellt der Beamer das Quiz vor, wie die Intro-Folien der PowerPoint-Vorlage:

1. Titel mit allen Kategorien und den Teams („Heute spielen: …“)
2. jede Kategorie einzeln in ihrer Farbe, mit ihrer **Erklärung** und den Punktestufen; bei „Alle Teams“ steht das dabei
3. falls Kinder mitspielen: wie die Kinderfragen funktionieren
4. falls Joker versteckt sind: wie viele und die Joker-Regeln

Mit Leertaste/Klicker geht es weiter, nach der letzten Folie zum Brett. Esc springt direkt zum Brett.
Mit **🎬 Intro** (oder Taste **K**) lässt es sich jederzeit wieder zeigen.

### 💎 Jokerfelder

Beim Spielstart werden so viele Jokerfelder versteckt, wie es Teams gibt – zufällig verteilt, möglichst in verschiedenen Kategorien.
So hat jedes Team die Chance, eins zu erwischen. Am Brett sieht man sie nicht; erst beim Öffnen gibt es einen großen Joker-Auftritt.

- **Richtig:** doppelte Punkte.
- **Falsch:** halbe Punkte werden abgezogen (sonst gibt es nie Abzug). Dürfen danach die anderen Teams antworten, bekommen sie wie üblich die halben normalen Punkte.
- Jokerfelder gibt es nicht bei Kinderfragen, Blitzrunden und in „Alle Teams“-Kategorien.
- Die Moderation sieht am Brett, wie viele Joker noch versteckt sind, und unter „Wo liegen sie?“ die genauen Felder.
- Wer keine Joker möchte, nimmt beim Spielstart den Haken bei **Jokerfelder verstecken** raus.

### 📱 Handys als Buzzer

Mit der **Desktop-App** können die Teams mit dem Handy mitspielen. Dann darf **jedes Team jede Frage beantworten**.
Das Team, das dran ist, wählt weiterhin das Feld aus. Die Browser-Version kann das nicht, weil sie keinen eigenen Server im WLAN starten kann.

**Einschalten:** Beim Spielstart den Haken bei **📱 Handys als Buzzer** setzen. Im laufenden Spiel geht es auch mit **📱 Handys an** in der oberen Leiste.

**Ausschalten im laufenden Spiel:** Frage schließen, damit wieder das Brett zu sehen ist, dann im Kasten **📱 Handys** auf **Handys aus** klicken und bestätigen.
Ab der nächsten Frage läuft alles wieder ohne Handys. Punktestand und bereits gespielte Fragen bleiben erhalten.
Mit **📱 Handys an** kannst du sie später wieder einschalten (die Teams müssen sich dann eventuell neu verbinden).
Nur für eine einzelne Frage schaltest du in der Moderation auf **Ohne Handys** um (siehe unten).

**Verbinden:** Laptop und Handys müssen im **selben WLAN** sein. Der QR-Code steht auf der Titelfolie des Intros.
Am Brett zeigst du ihn mit **📱 QR-Code auf dem Beamer zeigen** oder mit Taste **Q** groß an. Die Teams scannen ihn und tippen ihr Team an.
Daneben steht die Adresse zum Eintippen (z. B. `192.168.178.20:8770`). Am Brett und in der Teamleiste siehst du, wie viele Handys pro Team verbunden sind.
Fragt der Mac beim ersten Mal, ob das Programm eingehende Verbindungen annehmen darf, klickst du auf **Erlauben**.

- **🔔 Test-Buzzer in der Lobby:** Solange noch keine Frage läuft, sehen die Handys unter „Gleich kommt die nächste Frage“ den Knopf **🔔 Test-Buzzer**. Beim Antippen vibriert das Handy kurz („✔ Verbindung klappt!“) und der Team-Chip pulst am Beamer (QR-Overlay, Pausen-Screen und Brett) sowie in der Moderation kurz auf – ganz ohne Punkte oder Log-Eintrag.
- **🔒 Team-Wechsel-Sperre & Verschieben:** Jedes Handy bekommt pro Spiel eine kurze Nummer (`Gerät #1`, `#2`, …) im Header und wird nach der ersten Teamwahl fest an dieses Team gebunden (**🔒 Team-Wechsel gesperrt** ist standardmäßig an). Verklickt sich jemand, verschiebst du das Gerät am Laptop oder Moderator-Tablet unter **Verbundene Handys** per Auswahlfeld direkt ins richtige Team (oder wählst *↺ Neu wählen lassen*); das Handy springt ohne Neuladen um.
- **Team-Sync:** Spielen mehrere Handys im selben Team mit, sehen alle Teammitglieder sofort die eingeloggte Antwort ihres eigenen Teams (auch nach Neuladen) – fremde Antworten werden niemals an andere Teams übertragen.

Es gibt zwei Arten, wie die Teams antworten:

- **🔔 Buzzer** (Standard bei normalen Fragen): Sobald die Frage gezeigt wird, drücken die Teams auf den großen Knopf.
  Wer zuerst drückt, antwortet laut. Du bewertest mit **✔ Richtig** / **✘ Falsch** (oder J / N).
  Bei falsch ist automatisch das nächste Team in der Buzzer-Reihenfolge dran. Die Moderation sieht die Reihenfolge mit den Abständen in Sekunden.
  Beim ersten Buzzer ertönt ein Signal und ein laufendes Lied stoppt.
  Läuft der **⏱ Timer**, bleibt er stehen, solange ein gebuzzertes Team antwortet. Nach **✘ Falsch** läuft die Restzeit weiter, wenn kein anderes Team in der Reihe wartet.
- **✍ Antwort eintippen** (Standard bei Emoji-, Hinweis-, Ohrwurm- und Schätzfragen): Jedes Team tippt seine Antwort ein und **loggt sie ein**, wann es will.
  Ändern geht danach nicht mehr. Früh einloggen lohnt sich also, ist aber riskant.
  Du siehst alle Antworten in der Reihenfolge der Abgabe, mit „nach Hinweis 2“ usw. Tippe die richtigen an (oder Taste 1–9) und klicke dann **Auflösen – Punkte vergeben**.
  Antworten, die zur Lösung passen, sind **schon angekreuzt** und mit „erkannt“ markiert. Kleine Tippfehler, Groß-/Kleinschreibung, Umlaute (ö/oe)
  und Schreibweisen wie Eliphas/Elifas stören dabei nicht. Kurze Namen müssen genau stimmen (Saul ist nicht Paul).
  Bei **Emoji-Fragen** (z. B. Gleichnisse in Emojis) reicht es, wenn die Hälfte der Hauptwörter stimmt und sonst nur Wörter gleicher Bedeutung
  dastehen: „Ihr seid das Salz der Welt“ passt zu „Vom Salz der Erde“, aber „Daniel im Feuerofen“ nicht zu „Daniel in der Löwengrube“,
  „Das verlorene Schaf“ nicht zu „Der verlorene Sohn“ und „Babel“ allein nicht zu „Der Turmbau zu Babel“.
  Das ist nur ein Vorschlag: **Du entscheidest**. Antippen schaltet richtig/falsch um, erst beim Auflösen gibt es Punkte.
  - **✍ Eintippen – erste richtige gewinnt** (Standard): Das **erste** Team mit richtiger Antwort bekommt die Punkte.
  - **✍ Eintippen – jede richtige zählt**: **Jedes** Team mit richtiger Antwort bekommt die Punkte. So läuft es auch immer in einer „Alle Teams“-Kategorie.
    Hat die Frage mehrere Hinweise (Emoji, Hinweise, Audio-Ausschnitte), gibt es **gestaffelte Punkte – je früher, desto mehr**: Wer schon nach dem 1. Hinweis richtig einloggt, bekommt **150 %**,
    nach dem letzten Hinweis gibt es die normalen **100 %**, dazwischen gleichmäßig weniger (bei 3 Hinweisen und 400 Punkten also 600 / 500 / 400; auf 10 gerundet).
    Es zählt nur, nach welchem Hinweis eingeloggt wurde, nicht die Sekunde: Wer beim selben Hinweis richtig liegt, bekommt gleich viel. Die Staffel gibt es nur bei „jede richtige zählt“, nicht bei Buzzer, „erste richtige“ oder „Wählendes Team zuerst“. Die Moderation zeigt bei jeder angekreuzten Antwort, wie viel sie bringt.
  - Schätzfrage: Der **nächste Tipp** gewinnt. Die Tipps landen automatisch im Zahlenstrahl.

  Nach der Auflösung zeigt der Beamer alle Antworten mit ✔/✘ und dem Sieger 🏆.

Welche Art eine Frage hat, stellst du im Editor unter **📱 Wenn Handys mitspielen** ein. Im Spiel kannst du sie in der Moderation umschalten (🔔 Buzzer / ✍ Erste richtige / ✍ Jede richtige / Ohne Handys), solange noch niemand gebuzzert oder eingeloggt hat.
Mit **Ohne Handys** läuft die Frage wie gewohnt. Kinderfragen und Blitzrunden laufen standardmäßig ohne Handys, Entweder-Oder mit „jede richtige zählt“.
Auf einem Jokerfeld bekommt der Gewinner doppelte Punkte. Beim Buzzer kostet eine falsche Antwort die halben Punkte.

**🎯 Team wählt am Handy:** Beim Spielstart unter **📱 Handys als Buzzer** zusätzlich **🎯 Das Team, das dran ist, wählt Kategorie und Punkte selbst am Handy** anhaken (im Spiel im Kasten **📱 Handys** mit **🎯 Team wählt am Handy: an/aus**).
Dann bekommt das Team, das an der Reihe ist, am Brett auf seinen Handys alle Kategorien, in denen noch Fragen frei sind. Nach dem Antippen einer Kategorie erscheinen deren freie Punktwerte; erstes Antippen markiert, zweites nimmt die Frage.
Die Frage öffnet sich dann am Laptop genau so, als hättest du aufs Feld geklickt – ab da geht alles weiter wie gewohnt (Frage zeigen, Buzzer oder Eintippen, Timer usw.). Die anderen Teams sehen „… sucht die nächste Frage aus“, am Beamer steht „… wählt am Handy 📱“.
Du kannst trotzdem jederzeit selbst ein Feld anklicken. Kinderfragen erscheinen nur, wenn sie im Spiel sind; Jokerfelder bleiben geheim.

**⏳ Wählendes Team antwortet zuerst:** Beim Spielstart unter **📱 Handys als Buzzer** **⏳ Das wählende Team antwortet zuerst** anhaken (Grundeinstellung; im Spiel im Kasten **📱 Handys** mit **⏳ Wählendes Team zuerst: an/aus**, gilt ab der nächsten Frage).
**Pro Frage entscheidest du trotzdem selbst:** Im Kasten der offenen Frage gibt es die Knöpfe **⏳ Wählendes Team zuerst / 🔔 Buzzer / ✍ Erste richtige / ✍ Jede richtige / Ohne Handys**. Die Grundeinstellung ist vorgewählt; umstellen geht, bis jemand gebuzzert oder eingeloggt hat. „Zuerst“ gibt es bei allen Fragen außer Schätzfragen und Blitzrunden (bei Kinderfragen nur, wenn du es selbst wählst).
So läuft „zuerst“: Nur das Team, das gewählt hat, antwortet **am Handy** – es tippt seine Antwort ein, bei Entweder-Oder tippt es eine Möglichkeit an. **Die Möglichkeiten stehen dann zuerst nur auf seinem Handy**, nicht am Beamer und nicht bei den anderen. Die anderen Teams sehen „… antwortet zuerst“.
Sobald die Frage ganz zu sehen ist, läuft der **⏱ Timer** von selbst (Balken auf den Handys und unten am Beamer). Hat das Team abgegeben, **hört der Timer still auf** – kein Ton. Das gilt auch, wenn alle Teams, die antworten dürfen, eingeloggt haben, und sobald du auflöst (Lösung zu sehen). In der Moderation siehst du seine Antwort („erkannt“ oder „bitte prüfen“).
**✔ Richtig – auflösen** (J oder Weiter, wenn die Antwort erkannt wurde): Punkte für das Team, am Beamer kommt die Lösung. **✘ Falsch – alle anderen dürfen** (N): Am Beamer erscheinen die Möglichkeiten, alle anderen Handys werden frei, der Timer startet neu. Die Antwort des ersten Teams bleibt geheim – die anderen haben genau dieselben Möglichkeiten. Danach gilt wieder, was die Frage sonst hat (Entweder-Oder: jede richtige zählt, sonst die erste richtige). Aus Versehen Falsch gedrückt? **↺ Doch nicht falsch** macht das wählende Team wieder allein dran. Eine **nicht erkannte** Antwort (z. B. Tippfehler) wertet „Weiter“ nicht von selbst – dann bitte Richtig oder Falsch drücken.
Ist die Zeit des Teams um, ohne dass es etwas abgegeben hat, kommt der Stoppton; mit **✘ Falsch** gibst du die Frage dann für die anderen frei.
**Wann startet der Timer von selbst?** Bei normalen Fragen, sobald du die Frage zeigst; bei Entweder-Oder, sobald die Möglichkeiten zu sehen sind (am Handy des wählenden Teams). Bei Emojis und Hinweisfragen („Wer bin ich?“) erst mit dem **letzten** Hinweis, beim Ohrwurm/Lied erraten erst, wenn der **letzte Ausschnitt** zu Ende gespielt ist. Von selbst läuft er nur mit der Grundeinstellung „zuerst“ oder wenn die Frage auf „zuerst“ steht; Kinderfragen (ohne „zuerst“), Blitzrunden und Fragen ohne Handys laufen ohne automatischen Timer. Mit **T** kannst du ihn jederzeit selbst starten und stoppen.

**⏱ Timer-Länge:** Am Brett (keine Frage offen) öffnet der Knopf **⏱ Timer … s** oben (oder Taste **T**) einen **Schieberegler**: sekundengenau von 5 bis 180 Sekunden, Standard 45. Die Länge gilt für alle Fragen außer der Blitzrunde (die hat ihre feste Zeit aus den Quiz-Einstellungen). Während einer Frage lässt sie sich nicht ändern – dort startet/stoppt der Knopf den Timer. Geht auch am Tablet.
Der Stoppton kommt genau beim Ablauf – auch wenn das Moderationsfenster hinter dem Beamer-Fenster liegt. Beim Auflösen kommt nur noch der Richtig/Falsch-Ton.

**⏱ Timer mit Handys:** Startest du während einer Frage den **⏱ Timer** (Taste **T**), sehen die Handys oben einen schmalen Balken, der in der eingestellten Zeit leer läuft (gleichzeitig mit dem Balken am Beamer, in den letzten 5 Sekunden rot).
Am Beamer läuft der Balken ganz unten in einem eigenen Streifen, rechts daneben stehen die Restsekunden. Frage und Antworten rücken dafür etwas nach oben, es wird nichts verdeckt.
Ist die Zeit um, ist die Frage zu: Buzzer und Eingabefelder sind gesperrt, die Handys zeigen „⏱ Zeit abgelaufen“. Was vorher gebuzzert oder eingeloggt wurde, zählt; wer nichts abgeschickt hat, geht leer aus.
Auch späte Eingaben, die noch unterwegs waren, werden abgewiesen. Den Timer auszuschalten öffnet die Frage nicht wieder; ein neuer Start gibt neue Zeit. Bei der nächsten Frage ist alles wieder offen. Ohne Timer läuft alles wie bisher.

### 📲 Moderatoransicht auf dem Tablet

Mit der **Desktop-App** kannst du die komplette Moderatoransicht auf ein **Tablet** (oder Handy) holen und damit durch die Reihen gehen:
Lösungen, Notizen, Zusatzhilfe und Live-Tipps, Richtig/Falsch, Handy-Antworten, Punkte, Timer, Intro und Siegerehrung – alles wie am Laptop.

**Verbinden:** Im Spiel oben auf **📲 Tablet** klicken. Es erscheint ein eigener **Moderator-QR-Code** – nur am Laptop, nie auf dem Beamer.
Mit dem Tablet scannen (Tablet und Laptop im **selben WLAN**). Ist das Tablet verbunden, steht oben **📲 Tablet ✔**.

- Das Spiel läuft weiter **am Laptop**: Ton, Beamer und Speichern bleiben dort. Jeder Knopf auf dem Tablet wird am Laptop ausgeführt, beide zeigen immer denselben Stand.
- Du kannst Laptop und Tablet gleichzeitig benutzen, auch mehrere Tablets.
- Die Adresse enthält einen **geheimen Schlüssel**. Ohne ihn (z. B. über den normalen Handy-QR-Code) sieht niemand die Lösungen.
  Der Schlüssel bleibt gleich – nach einem Neustart des Laptops verbindet sich das Tablet von selbst wieder, sobald ein Spiel läuft. Seite am Tablet einfach offen lassen (oder als Lesezeichen speichern).
- Im **Einzelbildschirm** gibt es den Knopf nicht (das Publikum sähe den QR-Code). Wurde das Tablet aber schon einmal gekoppelt, funktioniert es dort auch.
- Läuft am Laptop gerade kein Spiel, zeigt das Tablet „Am Laptop ist gerade kein Spiel offen“ und wartet.

### 🔢 Schätzfragen mit Zahlenstrahl

Bei einer Schätzfrage stehen in der Moderation Eingabefelder für die **Tipps der Teams**. Der Beamer zeigt vorher nur, *wer* schon getippt hat.
Nach der Auflösung erscheint ein **Zahlenstrahl** mit allen Tipps; die Lösung fährt ein und der nächste Tipp leuchtet auf.

- Kreuzt du kein Team an, bekommt beim „Fertig – Antwort zeigen“ automatisch das Team mit dem nächsten Tipp die Punkte (bei Gleichstand alle).
  Mit **🎯 Nächsten Tipp als richtig markieren** geht das auch vorher, und du kannst weitere Teams dazu ankreuzen.
- Die Lösung als Zahl liest das Programm aus der Antwort („Etwa 31.100 Verse“ → 31100). Klappt das nicht
  (z. B. „Kein einziges Mal!“), trägst du sie im Editor unter **Lösung als Zahl** ein.

### 🖥️ Beamer-Bild

Das Beamer-Bild ist immer **16:9**; hat der Bildschirm ein anderes Format, gibt es schwarze Ränder. Ist eine Frage zu lang
(z. B. lange Entweder-Oder-Möglichkeiten), wird die Schrift automatisch so weit verkleinert, dass alles aufs Bild passt.

### ⚖️ Entweder-Oder

Im Editor trägst du **vier Möglichkeiten** ein und kreuzt die richtige an – entweder vier ganz verschiedene Antworten oder
vier fast gleiche (ein Wort oder eine Zahl vertauscht). Mit ✕ gehen auch weniger (mindestens zwei).
Entweder-Oder-Fragen sind etwa gleich schwer und zählen darum **immer 300 Punkte** (neue Fragen bekommen das automatisch).
Das Feld **Erklärung zur Auflösung** ist optional: Es steht nach der Auflösung unter den Möglichkeiten (z. B. warum die andere falsch ist);
leer bleibt dort einfach die richtige Möglichkeit stehen. Die Falle erklärst du am besten in den **Notizen**, dann hast du sie in der Moderation parat.

- Am Beamer erscheint zuerst **nur die Frage** mit dem Hinweis „Wer es ohne Möglichkeiten weiß: +100 Extrapunkte!“.
  Kann man eine Frage ohne die Möglichkeiten gar nicht beantworten (z. B. „Welche Aussage stimmt?“), nimmst du im Editor den Haken
  **Erst ohne Möglichkeiten fragen** weg – dann stehen die Möglichkeiten gleich mit der Frage da, und es gibt keine Extrapunkte.
  Mit **Weiter** („Möglichkeiten zeigen“) kommen die vier Möglichkeiten als große Kacheln **A**–**D**. Bei der Auflösung leuchtet die richtige grün, die anderen werden durchgestrichen.
- **Extrapunkte:** Wer die Antwort schon gibt, **bevor** die Möglichkeiten zu sehen sind, bekommt **100 Extrapunkte** (also 400 statt 300).
  Ohne Handys: Sagt das Team, das dran ist, die Antwort vorher und du klickst ✔ Richtig, werden die 400 gebucht.
- **Mit Handys** tippt standardmäßig jedes Team mit („✍ Eintippen – jede richtige zählt“): Solange nur die Frage zu sehen ist, kann jedes Team seine Antwort frei
  eintippen und einloggen (+100, passende Antworten sind schon angekreuzt). Wer abwartet, tippt nach „Möglichkeiten zeigen“ eine der vier an (zweimal antippen = einloggen).
  In der Moderation steht bei jeder Antwort „ohne Möglichkeiten +100“ bzw. „mit Möglichkeiten“.
  **Zweiter Versuch:** Wer schon vor den Möglichkeiten eingeloggt hat, darf danach zusätzlich eine der vier Möglichkeiten antippen – ob die erste Antwort
  stimmte, erfährt das Team dabei nicht. Beim Auflösen gilt: Ist die erste Antwort angekreuzt (richtig), gibt es 400. Sonst bringt eine richtige
  Möglichkeit im zweiten Versuch noch **75 %** (225 Punkte). Die Moderation zeigt den zweiten Versuch mit ✔/✘, der Beamer z. B. „Mose → Jakob · 2. Versuch (75 %)“.
- Weil man sonst nur noch die übrigen Möglichkeiten durchprobieren müsste, dürfen die anderen Teams bei falsch **nicht** klauen (sonst wäre es geschenkt).
- Gute Entweder-Oder-Fragen sind gemein: Beide Antworten klingen richtig, z. B. eine Liedzeile mit einem einzigen anderen Wort oder vertauschte Zahlen.

### 📖 Noten und Bibelstelle nach der Auflösung

Nach der Auflösung (erst richtig/falsch, dann ggf. die Antwort der Zusatzfrage) zeigt ein weiteres **Weiter** die Quelle als Overlay über der Antwort:

- **Lieder:** die **Noten**. Im Editor unter *📖 Nach der Auflösung zeigen → Noten zum Lied* eine PDF (oder ein Bild) wählen.
  Eine **PDF wird automatisch in Seitenbilder umgewandelt** (Knopf *Seiten aus PDF erzeugen* für ältere Quizze). Hat das PDF mehr als eine Seite, fragt ein Auswahldialog nach dem gewünschten **Seitenbereich** (z. B. `1-4` oder `42-43` oder `alle`) und bietet an, das **Original-PDF danach zu entfernen** (spart Speicherplatz, bei mehr als 6 Seiten vorangekreuzt). Die Dateien stecken im Quiz und werden **mit exportiert**.
  - **Ausschnitt wählen:** Auf das Vorschaubild einer Seite klicken (oder ✂️). Im Modus *✂️ Ausschnitt* einen Rahmen um die Notenzeilen ziehen, die gezeigt werden sollen –
    am Beamer erscheint dann nur dieser Ausschnitt, so groß wie möglich. *Ganze Seite* hebt den Ausschnitt wieder auf.
  - **Gelb markieren:** Nach dem Ausschnitt springt der Dialog in den Modus *🖍️ Markieren* (vergrößert auf den Ausschnitt). Rechtecke über die Wörter ziehen,
    die als Hinweis gegeben wurden (bei *Welches Lied?*) bzw. die die Lösung sind (bei *Entweder-Oder*) – oben im Dialog steht zur Erinnerung, was das war.
    Mit **✨ Hinweise automatisch markieren** sucht das Programm die Hinweise auf der Seite (aus digitalem PDF-Text oder in der macOS-Desktop-App per Apple Vision OCR – inkl. Silbentrennung wie `En-gel-stim-men` und Zeilenumbrüchen) und setzt die Markierungen vor.
    ✕ an einer Markierung löscht sie. Am Beamer werden die Stellen nacheinander wie mit einem Textmarker gelb angestrichen.
  - Hochformatige Seiten erscheinen zu zweit nebeneinander, breite Ausschnitte einzeln; weitere Seiten blättert **Weiter** um. Mit ◀ ordnest du Seiten um, ✕ entfernt eine Seite (z. B. eine leere).
- **Bibelstellen:** der **Bibeltext** aus der mitgelieferten *Lutherbibel 1912* (gemeinfrei, aus SoftProjector, mit Luther-Verszählung; die Übersetzung steht unten im Overlay).
  Standard ist die Bibelstelle der Frage. Unter *Bibelstelle zum Einblenden* kannst du eine andere angeben (z. B. „Lukas 2,8–14“, mehrere mit „;“)
  oder mit „-“ nichts zeigen. Gezeigt werden bis zu 40 Verse, auch bei mehreren Abschnitten. Passt der Text nicht auf den Beamer, wird die Schrift
  etwas kleiner; reicht das nicht, zeigt das Overlay nur die Verse mit Markierung (Lücken als „…“, ohne Markierung die ersten 12 Verse) und
  zuletzt nur die Stellenangaben – abgeschnitten wird nichts mehr. Angaben wie „S. Reimer“ oder „ca. 400 Jahre“ sind keine Bibelstelle und werden übersprungen.
  Solange das Bibel-Overlay offen ist, blenden **▲ Vers davor** und **▼ Vers danach** in der Moderation (und am Tablet) bis zu je 5 zusätzliche Kontext-Verse ein (**↺ Standard** setzt zurück).
- **Markierungen im Bibeltext:** Bei *Wörter erscheinen* (z. B. *Welches Lied?*) werden die **Hinweise**, bei *Entweder-Oder* die **richtige Möglichkeit**
  und bei allen anderen Fragen die **Antwort** (bzw. ein Zitat in „…“ daraus) automatisch im Bibeltext gesucht und gelb markiert (auch bei alter Schreibweise wie „siehest“ oder „Japheth“, anderer Endung wie „Männern“/„Mann“
  und Zahlen: „127“ findet „hundert und siebenundzwanzig“). Findet sich die ganze Wendung nicht, werden ihre Namen, Hauptwörter und Zahlen einzeln markiert.
  Das passiert beim Aufdecken in Sekundenbruchteilen, im Fragenpool muss dafür nichts hinterlegt sein. Steht es in der Lutherbibel anders da, trägst du unter
  *Im Bibeltext gelb markieren* selbst ein, was markiert werden soll (ein Wort oder eine Wendung je Zeile; „-“ = nichts). Der Editor zeigt, wie viel gefunden wurde.
- Mit **B** blendest du das Overlay jederzeit ein und aus (auch in der Moderation: Knopf *🎼 Noten* / *📖 Bibelstelle*). **Zurück** schließt es wieder.
- In der Editor-Vorschau gibt es dafür den Reiter **Noten** bzw. **Bibelstelle**.

Im Weihnachtsquiz hat jede Bibelfrage eine passende Stelle und jede Liedfrage die Noten aus dem Lieder-Ordner bzw. den Evangeliumsklängen
(die Noten nur in der eigenen Datei, nicht in der öffentlichen Vorlage).

### 📊 Punktestand, ☕ Pause und 🏆 Siegerehrung

Mit **☕ Pause** (oder Taste **W** am Brett) zeigst du einen Vollbild-Wartebildschirm für Einlass und Pausen: mit Quiz-Titel, freundlicher Überschrift („Gleich geht’s weiter …“ bzw. „☕ Pause – Gleich geht’s weiter“), kompaktem Punktestand (sobald Punkte vorhanden sind) sowie bei aktiven Handys dem QR-Code samt Team-Chips. **W**, **Esc** oder das Öffnen einer Frage beendet die Pause.

Der **Punktestand** (Taste **S**) zählt die Punkte sichtbar hoch, die Teams rutschen auf ihren neuen Platz, und der Führende trägt eine 👑.

Zum Schluss startest du mit **🏆 Siegerehrung** (oder Taste **G**) die Siegerehrung. Sind alle Felder gespielt, steht dafür auch ein Knopf in der Moderation.
Mit Leertaste/Klicker deckst du die Plätze **von hinten nach vorn** auf: Platz 4 und höher erscheinen unter dem Treppchen,
dann Platz 3 und 2 auf dem Treppchen. Beim Sieger kommt ein Trommelwirbel, dann Fanfare, Krone und Konfetti.
Bei Gleichstand teilen sich Teams den Platz. Esc führt zurück zum Brett.

Ist bei einer Frage ein **Lied zur Auflösung** hinterlegt (beim Ohrwurm immer), gibt es **♫ Ganzes Lied abspielen**:
Das spielt das Lied von Anfang an, z. B. nach der Auflösung. Ist eine Startstelle oder Dauer eingetragen, heißt der Knopf
**♫ Lied abspielen (ab 1:23, 10 s)** und spielt nur diesen Ausschnitt mit Ausblenden; **Ganz von vorn** spielt trotzdem das ganze Lied. Ist ein Link eingetragen, öffnet **▶ YouTube-Video öffnen** ihn im Browser.
**Autostart mit den Noten:** Hat die Frage Notenseiten, startet das Lied von selbst, sobald du nach der Auflösung **🎼 Noten zeigen**
(Weiter oder Knopf 🎼 Noten) – mit der eingestellten Startstelle und Dauer (z. B. 15 s). Das passiert pro Frage einmal;
noch einmal abspielen geht wie gewohnt mit **♫ Lied abspielen** bzw. Taste **L**, stoppen mit **■ Lied stoppen**.

Hat eine Frage eine **💡 Zusatzhilfe**, blendest du mit **Erste Zeile einblenden** (oder Taste **E**) Zeile für Zeile ein,
mit **− Ausblenden** (Umschalt + E) wieder aus. Sie erscheint gestrichelt unter den Hinweisen.
Die Zeilen siehst du in der Moderator-Ansicht immer vorab (noch nicht gezeigte grau).

**Live-Tipps:** Kommt wirklich keiner drauf, tippst du unter der Zusatzhilfe einen eigenen Tipp ein (geht bei jeder Frage außer der Blitzrunde,
auch ohne vorbereitete Zusatzhilfe). **Enter** bzw. **✚ Zeigen** bringt ihn sofort auf den Beamer, **Umschalt + Enter** bzw. **Vormerken**
hängt ihn hinten an, ohne ihn zu zeigen. Mit **✎** änderst du eine Zeile (leer lassen = löschen). Live-Änderungen gelten erst einmal
nur für dieses Spiel; **💾 Auch im Quiz speichern** übernimmt sie dauerhaft.

Im **Einzelbildschirm** gibt es unten links den Knopf **💡 Tipps 1/3** (zeigt gezeigte/vorhandene Zeilen, 📝 = es gibt Notizen).
Er klappt einen Kasten mit Zusatzhilfe, Live-Tipp-Feld und Notizen auf – Achtung, den sieht das Publikum mit.

Emojis und Hinweise gleiten beim Weiterschalten sanft an ihren neuen Platz; nur das neue Teil blendet ein.

### Tasten

| Taste | Wirkung |
|---|---|
| Leertaste / → / Bild↓ | Weiter (nächster Hinweis, nächster Ausschnitt, Antwort, Antwort der Zusatzfrage, zurück zum Brett – erst nach der Bewertung) |
| ← / Bild↑ | Einen Schritt zurück |
| Esc | Zurück zum Brett |
| Pfeiltasten + Enter | Am Brett ein Feld auswählen und öffnen |
| J oder R | Antwort richtig (bei Handys: das Team am Buzzer) |
| N | Antwort falsch (bei Handys: das nächste gebuzzerte Team ist dran) |
| 1 – 9 | Punkte der Frage an Team 1–9. Bei „Alle Teams“ oder wenn die anderen Teams antworten dürfen: Team 1–9 als richtig markieren (auch bei eingetippten Handy-Antworten) |
| Umschalt + 1 – 9 | Punkte bei Team 1–9 abziehen |
| Alt + 1 – 9 | Bonuspunkte an Team 1–9 |
| X | Nach der Auflösung: Zusatzfrage am Beamer zeigen/ausblenden |
| Z | Letzte Punktebuchung rückgängig machen |
| S | Punktestand ein/aus |
| K | Kategorien-Intro ein/aus (dort: Leertaste/→ = weiter, ← = zurück, Esc = Brett) |
| G | Siegerehrung ein/aus (dort: Leertaste/→ = nächster Platz, ← = zurück, Esc = Brett) |
| T | Timer starten/stoppen (am Brett: Timer-Länge einstellen) |
| P | Ohrwurm: Ausschnitt wiederholen |
| L | Lied zur Auflösung abspielen (ab der Startstelle) / stoppen |
| E / Umschalt + E | Zusatzhilfe: nächste Zeile einblenden / wieder ausblenden |
| Enter / N | Blitzrunde: richtig / weiter |
| Q | Am Brett: QR-Code zum Mitspielen mit dem Handy ein/aus |
| W | Am Brett: Pausen- / Einlass-Screen am Beamer ein/aus |
| F | Vollbild |
| H | Hilfe |

Ein Presenter (Klicker) funktioniert, wenn er Bild↑/Bild↓ oder die Pfeiltasten sendet. Das tun die meisten.
