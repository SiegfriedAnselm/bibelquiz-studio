# Testplan – was ein Mensch prüfen muss

Diese Punkte decken die automatischen Tests (`npm test`, `npm run smoke`) nicht ab:
echte Bildschirme, Lautsprecher und Geräte.
Bitte abhaken und Auffälliges notieren, am besten mit Foto oder Screenshot.

## A. Probelauf am eigenen Rechner (ca. 30 Min.)

1. [ ] **Starten:** `npm start` (oder die Browser-Seite). Beispielquiz **und Weihnachtsquiz** sind in der Liste (auch in einer schon vorhandenen Bibliothek), das Weihnachtsquiz nur **einmal** und mit 7 Kategorien + Blitzrunde. Ein gelöschtes Weihnachtsquiz kommt nach Neustart nicht wieder.
   Auch **Bibelquiz für Profis** ist da (7 Kategorien, Prüfliste „Alles vollständig“). Mit Handys: Bibelwissen startet als Buzzer, die anderen Kategorien mit „Antwort eintippen“.
   - [ ] Brett am Beamer: Kein Kategoriename wird mitten im Wort getrennt, alle Namen sind lesbar.
2. [ ] **Eigenes Quiz anlegen:** „+ Neues Quiz“, dann:
   - [ ] zwei Kategorien mit je 3 Fragen anlegen, Farben ändern, Reihenfolge verschieben
   - [ ] je eine Frage von jedem Typ: Frage, Emoji, Bild aufdecken, Ohrwurm, Blitzrunde, Schätzfrage, Entweder-Oder
   - [ ] **Entweder-Oder** im Editor: neue Frage anlegen: hat sie 4 leere Möglichkeiten und 300 Punkte? Richtige ankreuzen, eine mit ✕ entfernen und mit „+ Möglichkeit“ wieder dazu. Zeigt die Vorschau „Frage“ die Kacheln A–D, „Antwort“ die richtige grün und die anderen durchgestrichen?
   - [ ] ein **eigenes Foto** hochladen (großes Handyfoto, z. B. 5 MB)
   - [ ] eine **eigene MP3** beim Ohrwurm hochladen:
     - [ ] Startstelle setzen
     - [ ] Ausschnitte 2 / 4 / 8 s testen
     - [ ] prüfen, ob die Ausschnitte gleich lang klingen
     - [ ] bei einem Ausschnitt eine **eigene Startstelle** eintragen (ab Sekunde) und testen: Startet nur dieser dort, die anderen an der gemeinsamen? Beim Spielen genauso, auch mit **P**? Feld leeren: wieder wie vorher?
   - [ ] eine **MIDI-Datei** (.mid) beim Ohrwurm hochladen: Erscheint der Player, ist die Melodie gut zu erkennen (Begleitung leiser)? Startstelle, Ausschnitte und beim Spielen **♫ Ganzes Lied abspielen** wie bei der MP3. Eine umbenannte Textdatei `x.mid` wird mit einer Meldung abgelehnt.
   - [ ] Blitzrunde: 10 Fragen über „Frage | Antwort“ einfügen
   - [ ] zwei **Kinderfragen** anlegen
   - [ ] Programm schließen und neu öffnen. Ist alles noch da?
2a. [ ] **Vorschläge beim Eintippen:** neue Frage & Antwort anlegen, „Was sah Jakob im Tr“ tippen:
   - [ ] Unter dem Feld erscheinen Vorschläge aus verschiedenen Kategorien (z. B. Entweder-Oder, Träume und Visionen).
   - [ ] Den Entweder-Oder-Vorschlag anklicken: Frage und Antwort (richtige Möglichkeit) stehen da, Typ bleibt „Frage & Antwort“, Punkte bleiben.
   - [ ] Mit „⚖️ so übernehmen“ wird es stattdessen eine Entweder-Oder-Frage mit 300 Punkten.
   - [ ] Neue Entweder-Oder-Frage, „Wer war der erste König“ tippen, Vorschlag wählen: vier sinnvolle Möglichkeiten, Saul ist richtig angekreuzt, Hinweis in den Notizen.
   - [ ] Tippfehler („Goliat“, „Nebukadnezar“) finden trotzdem Fragen; Unsinn („Raumschiff“) zeigt nichts.
   - [ ] ↓ ↑ und Enter wählen aus, Esc schließt; Klick daneben schließt die Liste.
   - [ ] Auch im Antwortfeld und bei Kinderfragen erscheinen Vorschläge.
2b. [ ] **Quiz nach Thema:** „✨ Quiz nach Thema“, Thema *Weihnachten*, 2 Kategorien zum Thema, 8 insgesamt, „Quiz erstellen“:
   - [ ] Der Editor öffnet sich, die Prüfliste zeigt „Alles vollständig“. Die ersten zwei Kategorien sind zu Weihnachten, der Rest Querbeet.
   - [ ] Jede Kategorie hat alle fünf Felder 100–500 (auch Entweder-Oder; Blitzrunde ⚡ 1–5) und genau 2 Kinderfragen (außer Blitzrunde).
   - [ ] Kinderfragen passen zur Kategorie: unter *Entweder-Oder* nur Entweder-Oder, unter *Wer bin ich?* nur Rate-Fragen (erster Tipp noch nicht eindeutig), unter *Emojis* nur Emojis.
   - [ ] *Schätzen* hat keine Wissensfragen (kein Methusalah, kein Psalm 119), *Essen und Trinken* und *Zahlen der Bibel* sind gemischt (nicht nur Entweder-Oder). Bei Entweder-Oder mit Zahlen ist die richtige nicht die einzige „krumme“ Zahl.
   - [ ] Die Blitzfelder ⚡ 1–5 haben keine eigenen Fragen; unter Einstellungen steht ein ⚡ Blitz-Stapel mit 120 gemischten Fragen. Keine zwei Kategorien haben fast dieselbe Farbe (z. B. zwei Orangetöne).
   - [ ] Thema *Passion & Ostern* (Vorschlag antippen): Die Themen-Kategorie heißt „Passion & Ostern“ (nicht doppelt).
   - [ ] Neue Themen (*Psalmen & Weisheit*, *Pfingsten & Heiliger Geist*, *Exil & Rückkehr*, *Endzeit & Offenbarung*, *Jünger & Apostel*, *Erntedank & Natur*, *Gebet & Vertrauen*) stehen zur Auswahl und ergeben je ein volles Quiz.
   - [ ] Neue Kategorien (z. B. *Wahr oder Mythos?*, *Was war zuerst?*, *Engel & Himmelsboten*) kommen in Querbeet-Quizzen vor. Bei *Lügen, Listen & Verkleidungen*, *Gefängnis & Befreiung* und *Engel & Himmelsboten* gilt am Handy schon die kurze Antwort („Delila“, „Hagar“) als richtig.
   - [ ] **Mit KI:** Haken „Fehlende Fragen von der KI schreiben lassen“, Schlüssel eintragen, Thema *Hirten*, 4 zum Thema, 8 insgesamt:
     Nach etwa einer Minute steht ein volles Quiz da, 4 Kategorien zum Thema; die Meldung nennt die Zahl der KI-Fragen,
     diese sind in den Notizen markiert. Stichprobe: Stimmen Antwort und Bibelstelle?
   - [ ] **KI ohne Internet** (WLAN aus) bzw. mit falschem Schlüssel: Es kommt eine verständliche Meldung, das Quiz ist trotzdem voll.
   - [ ] Stichprobe von 5 Fragen: Passen sie? Stimmen Antwort und Bibelstelle?
   - [ ] Freies Thema, z. B. *David* oder *Hirten*: Die Zahl der passenden Fragen erscheint; bei zu wenigen kommt ein Hinweis und der Rest ist Querbeet.
   - [ ] „Kategorien zum Thema“ auf 0: reines Querbeet-Quiz.
   - [ ] Noch einmal mit demselben Thema erstellen: Es entsteht ein anderes Quiz mit anderen Kategorien.
   - [ ] Auf dem Tablet bzw. im Browser: Felder und Vorschläge lassen sich gut antippen, nichts ist abgeschnitten.
   - [ ] Ein erstelltes Quiz einmal anspielen (Brett, Frage, Antwort, Entweder-Oder-Auflösung, Blitzrunde).
3. [ ] **Vorschau** im Editor: Sehen Brett, Frage und Antwort so aus wie gewünscht?
   Ist die Schrift groß genug und ist kein Text abgeschnitten?

## B. Spielen mit Beamer (das Wichtigste)

Am besten am echten Beamer in der Gemeinde, sonst mit einem zweiten Monitor oder Fernseher.

1. [ ] **Erweiterter Bildschirm** (Mac: Systemeinstellungen → Displays → „Erweitern“; Windows: Win+P → „Erweitern“):
   - [ ] Spiel starten mit „Beamer als zweiter Bildschirm“.
   - [ ] Erscheint das Quiz im Vollbild auf dem Beamer?
   - [ ] Zeigt der Laptop die Moderator-Ansicht?
2. [ ] **Gespiegelter Bildschirm:** „Nur ein Bildschirm“, dann mit **F** Vollbild und mit **H** die Hilfe aufrufen.
   - [ ] Frage öffnen und bis zur Antwort weiterklicken: Erscheint unten rechts die Leiste mit **✔ Richtig / ✘ Falsch**? Nach einem Klick darauf verschwindet sie, und **Weiter** führt zurück zum Brett.
   - [ ] **Gespieltes Feld freigeben:** In der Moderation auf ein graues (gespieltes) Feld klicken → Rückfrage „Feld wieder freigeben?“. **Abbrechen** ändert nichts, **Freigeben** macht das Feld wieder normal und es lässt sich öffnen. Die Punkte bleiben gleich. Auf dem Beamer lässt sich nichts anklicken.
3. [ ] **Lesbarkeit von hinten im Raum:**
   - [ ] Kategorien, Punkte, Fragen, Antworten
   - [ ] Emojis
   - [ ] **Emoji-Erklärung:** Eine schwere Emoji-Frage (400/500) bis zur Antwort spielen – steht unter jedem Emoji kurz, wofür es steht? Ist es lesbar und passt alles auf den Beamer?
   - [ ] Punktestand (**S**)
   - [ ] Timer (**T**): Balken mit Restsekunden ganz unten, verdeckt keine Antwort (auch bei vier langen Möglichkeiten), letzte 5 Sekunden rot
4. [ ] **Ton über die Beamer- bzw. Saal-Lautsprecher:**
   - [ ] Start- und Stopp-Ton der Blitzrunde
   - [ ] Ohrwurm-Ausschnitte
   - [ ] Mit **P** einen Ausschnitt wiederholen
5. [ ] **Presenter (Klicker):** Schaltet er mit Weiter/Zurück durch Hinweise und Antworten?
   - [ ] Antwort zeigen, ohne Richtig/Falsch zu wählen, dann **Weiter**: Bleibt die Frage offen, leuchtet der Bewertungskasten orange? Nach **✘ Falsch** führt Weiter zum Brett – auch bei Fragen, bei denen die anderen Teams antworten dürfen, ohne dass eines Punkte bekommt.
6. [ ] **Punkte:**
   - [ ] Mit 1–9 Punkte vergeben, mit Umschalt+Zahl abziehen, mit Alt+Zahl Bonus geben, mit **Z** rückgängig machen.
   - [ ] Frage mit Bonusfrage (Beispielquiz, Bibelwissen 300; Weihnachtsquiz, Entweder-Oder 300): Ist die Zusatzfrage bei Frage und Antwort **nicht** zu sehen, auch nicht nach mehrmals **Weiter**? Erscheint sie erst mit dem Knopf „➕ Zusatzfrage“ (bzw. Taste **X**) groß unter der Antwort, die Lösung mit **Weiter** („Zusatzfrage auflösen“)? Blendet ein zweiter Klick sie wieder aus? Geht das auch vom Tablet aus?
   - [ ] Stimmt der Punktestand?
   - [ ] Funktioniert Alt+Zahl auf dem Mac mit deutscher Tastatur?
7. [ ] **Wer ist dran / Richtig–Falsch:**
   - [ ] Beim Start ein anderes Team als Team 1 beginnen lassen. Steht oben auf dem Beamer „… ist an der Reihe“?
   - [ ] **Richtig** klicken: Leuchtet der Beamer grün, ist der Ton zu hören, sind die Punkte gebucht? Ist danach das nächste Team dran?
   - [ ] **Falsch** bei einer Frage mit „andere Teams dürfen antworten“: rot, dann ein anderes Team anklicken. Bekommt es die halben Punkte?
   - [ ] Kategorie auf „Alle Teams“ stellen und zwei Teams als richtig markieren.
   - [ ] Ohrwurm: **♫ Ganzes Lied abspielen** und wieder stoppen.
   - [ ] Emoji-Frage durchklicken: Gleiten die schon sichtbaren Emojis sanft zur Seite, statt zu springen?
   - [ ] Weihnachtsquiz, Kinderfrage „Welches Lied?“: alle Hinweise zeigen, dann mit **E** die Zusatzhilfe einblenden und mit Umschalt+E wieder aus.
   - [ ] Bei einer Frage einen Live-Tipp eintippen und mit Enter zeigen: Erscheint er sofort auf dem Beamer? Mit Umschalt+Enter vormerken, mit ✎ ändern, leer = löschen.
     **💾 Auch im Quiz speichern** und danach im Editor nachsehen, ob die Zeilen dort stehen.
   - [ ] Einzelbildschirm: Unten links **💡 Tipps** aufklappen, Zeile einblenden und einen Live-Tipp zeigen.
   - [ ] Bei einer Frage im Editor unter „Lied zur Auflösung“ eine MP3 und einen YouTube-Link eintragen.
     Beim Spielen: Spielt **♫ Ganzes Lied abspielen** über die Lautsprecher? Öffnet **▶ YouTube-Video öffnen** den Browser?
   - [ ] Dort Startstelle (z. B. 30) und Dauer 10 eintragen, mit **▶ Testen** prüfen. Beim Spielen: Startet **♫ Lied abspielen (ab 0:30, 10 s)**
     an der Stelle, läuft 10 s und blendet dann aus? Spielt **Ganz von vorn** das ganze Lied?
   - [ ] **Autostart:** Frage mit Notenseiten und Lied (z. B. Dauer 15 s) auflösen, dann **🎼 Noten zeigen**: Startet das Lied sofort von selbst mit dem eingestellten Ausschnitt? Noten schließen und wieder öffnen: startet es nicht ein zweites Mal? Bei einer Bibelstelle ohne Noten startet nichts von selbst?
   - [ ] **Kategorien-Intro:** Neues Spiel starten (Haken „Kategorien vorstellen“ an). Kommen Titel, jede Kategorie mit ihrem Satz,
     Kinderfragen und Joker-Regeln nacheinander? Ist der Satz von hinten im Raum lesbar? Nach der letzten Folie zum Brett? **K** zeigt es erneut.
   - [ ] Im Editor bei einer Kategorie die **Erklärung** ändern – erscheint der neue Satz im Intro?
   - [ ] **Jokerfelder:** Beim Start „Jokerfelder verstecken“ angehakt lassen. Zeigt die Moderation am Brett „💎 Noch … Jokerfelder“
     und unter „Wo liegen sie?“ die Felder? Ein Jokerfeld öffnen: großer Joker-Auftritt mit Ton?
     Richtig → doppelte Punkte, Falsch → halbe Punkte Abzug (unter der Antwort rot „Team … −…“)? **↺ Bewertung zurücksetzen** nimmt beides zurück?
   - [ ] **Punktestand (S)** offen lassen und Punkte buchen: Zählen die Zahlen hoch, wachsen die Balken, rutschen die Teams auf ihren neuen Platz, trägt der Führende die 👑?
   - [ ] **Schätzfrage** (Weihnachtsquiz, Kategorie „Schätzen“): Tipps der Teams in der Moderation eintragen. Sieht der Beamer nur, *wer* getippt hat?
     „Fertig – Antwort zeigen“: Erscheint der Zahlenstrahl, fährt die Lösung ein, leuchtet der nächste Tipp und bekommt er automatisch die Punkte?
8. [ ] **Blitzrunde komplett:** Team wählen, Countdown, Enter (richtig) / N (weiter). Kommen nach Ablauf die Punkte richtig an?
   - [ ] Nach Ablauf (oder Stopp) stehen auf dem Beamer unter den Punkten die gelesenen Fragen mit Lösung, richtige grün, falsche rot – vorher nicht.
   - [ ] Erzeugtes Quiz: Runde 1 bis Frage 6 spielen, Zeit ablaufen lassen. Die nächste Blitzrunde beginnt bei Frage 8 (Frage 7 war angefangen und wird übersprungen).
   - [ ] Spiel beenden, neues Spiel mit demselben Quiz: Die Blitzrunde macht beim gespeicherten Stand weiter. Steht der Stand über der Hälfte (z. B. Frage 65 von 120), beginnt sie bei Frage 1.
9. [ ] **Kindermodus:** Erscheint die Kinderzeile am Brett? Kann jedes Team sie wählen?
   Kinderfrage (100) öffnen, **👪 Eltern raten mit** anhaken: Zeigt der Beamer „Eltern raten mit“ und 75 Punkte? ✔ Richtig bucht 75? Danach lässt sich der Haken nicht mehr ändern.
9b. [ ] **Beamer-Bild:** Fenster auf ein Nicht-16:9-Format ziehen (z. B. hoch und schmal): Bleibt das Bild 16:9 mit schwarzen Rändern? Weihnachtsquiz, Entweder-Oder 300 (Matthäus 2) bei Frage und Auflösung: Passen alle vier Kacheln, die Antwort und das Team-Ergebnis aufs Bild, ohne sich zu überlappen?
9c. [ ] **Entweder-Oder ohne Frühantwort** (Weihnachtsquiz, Entweder-Oder 100 und 300): Stehen die Möglichkeiten gleich mit der Frage da, ohne Hinweis auf +100? Im Editor ist der Haken „Erst ohne Möglichkeiten fragen“ weg?
9a. [ ] **Entweder-Oder ohne Handys:** Nach „Frage zeigen“ nur die Frage (Hinweis +100), ✔ Richtig bucht 400. Bei einer zweiten Frage erst „Möglichkeiten zeigen“, dann ✔ Richtig: 300.
10. [ ] **Absturz-Test:** Mitten im Spiel das Programm schließen, neu starten, „Fortsetzen“. Ist der Spielstand noch da?
10a. [ ] **Noten / Bibelstelle:** Eine Bibelfrage auflösen, richtig/falsch wählen, Weiter: Erscheint der Bibeltext (mit Hinweis „Übersetzung: Lutherbibel 1912“) als Overlay? Klappt **▲ Vers davor** / **▼ Vers danach** / **↺ Standard**? Weiter → zurück zum Brett. Taste **B** blendet ein/aus, ← schließt.
    Eine Liedfrage (Welches Lied?) auflösen: Erscheinen die Noten? Bei „Festlich sind geschmückt“ (3 Seiten): erst Seite 1–2, Weiter → Seite 3. Quiz exportieren und wieder importieren: Sind die Noten-PDFs dabei?
10b. [ ] **Noten zuschneiden und markieren:** Im Editor bei einer Liedfrage eine mehrseitige Noten-PDF wählen → erscheint der Seiten-Auswahldialog (Bereich z. B. `1-2`, Option „Original-PDF danach entfernen“)? Werden exakt die gewählten Seitenbilder erzeugt? Seite anklicken, Ausschnitt ziehen,
    dann **✨ Hinweise automatisch markieren** testen (werden die Hinweiswörter inkl. Silbentrennung gelb markiert?) oder von Hand markieren, Übernehmen. Vorschau-Reiter *Noten*: nur der Ausschnitt, groß, mit gelben Stellen? Im Spiel nach der Auflösung genauso auf dem Beamer?
    Normale Frage mit Bibelstelle (Weihnachtsquiz, Weihnachten 100): Ist „Augustus“ gelb markiert, ohne dass etwas eingetragen ist?
    Frage mit Zahl (Antwort „127“, Bibelstelle „Ester 1,1“): Ist „hundert und siebenundzwanzig“ markiert?
    Lange Stelle oder mehrere Abschnitte (z. B. „Hesekiel 40,1–12; Offenbarung 21,10–21“, Antwort „Jaspis“): Ist unten nichts abgeschnitten,
    erscheinen beide Überschriften und bei zu viel Text nur die Verse mit Markierung?
    Entweder-Oder mit Bibelstelle: Ist die richtige Möglichkeit im Bibeltext gelb markiert? Eigener Eintrag unter *Im Bibeltext gelb markieren* wird gefunden (Anzeige „gefunden: x von y“)?
10b1. [ ] **Hinweise ohne Handys:** Kategorie „Alle Teams“ (z. B. Wer bin ich? als Kinderfrage) mit **Ohne Handys** spielen: Steht unten erst „Hinweis 1 von 5 zeigen“ und lassen sich alle Hinweise aufdecken, bevor „Fertig – Antwort zeigen“ kommt?
10b2. [ ] **✎ Teilpunkte:** Frage (500) öffnen, bei einem Team **✎** klicken, „5“ von „7“ eintippen → steht bei Punkte 360? Zahl auf 350 ändern, **Buchen** → Team hat +350, unter „Letzte Buchungen“ steht „von Hand“? Mit ½ → 250 und „Teilpunkte 1/2“? Führt **Weiter** danach zurück zum Brett (zählt als bewertet)? Am Brett **✎ Punkte** → -50 buchen zieht ab? **Esc** schließt das Feld, **Z** nimmt die Buchung zurück.
10c. [ ] **Pausen-Screen (W / ☕ Pause):** Vor der ersten Frage Taste **W** drücken → „Gleich geht’s weiter …“ (bei aktiven Handys mit QR-Code)? **Esc** schließt? Nach gespielter Frage mit Punkten erneut **W** → „☕ Pause – Gleich geht’s weiter“ mit kompaktem Punktestand? Öffnen einer Frage schließt die Pause automatisch?
10d. [ ] **Spickzettel drucken:** Im Editor **🖨️ Spickzettel drucken** klicken → öffnet den Druckdialog mit sauber formatierten Kategorien, fett gedruckten Lösungen, markierten Entweder-Oder-Antworten und Blitzrunden-Tabellen?
11. [ ] **Siegerehrung (G oder 🏆 Siegerehrung):** Mit Leertaste/Klicker Platz für Platz von hinten aufdecken.
    Kommt beim Sieger erst der Trommelwirbel, dann Fanfare, Krone und Konfetti? Bei mehr als 3 Teams: stehen Platz 4+ unter dem Treppchen? Esc zurück zum Brett.
12. [ ] **Beamer-Kabel** während des Spiels ab- und wieder anstecken. Was passiert?
    Lässt sich das Beamer-Fenster über den Knopf wieder öffnen?

## B2. Handys als Buzzer (Desktop-App, mit 2–3 echten Handys)

1. [ ] Beim Spielstart **📱 Handys als Buzzer** anhaken. Fragt der Mac nach eingehenden Verbindungen, auf **Erlauben** klicken.
2. [ ] Handys ins selbe WLAN bringen, den QR-Code (Taste **Q** am Brett) scannen, Team antippen. Zeigt die Moderation die verbundenen Handys pro Team sowie die Liste **Verbundene Handys** (`#1`, `#2`, …)?
2a. [ ] **Lobby-Test-Buzzer:** Am Brett auf dem Handy **🔔 Test-Buzzer** tippen → Vibrieren + „✔ Verbindung klappt!“, Team-Chip pulst am Beamer (QR-Overlay / Pausen-Screen / Brett) und in der Moderation kurz auf, ohne Punkte/Log zu verändern?
2b. [ ] **Team-Wechsel-Sperre & Verschieben:** Bei aktiver Sperre (Standard) ist „Team wechseln“ am Handy ausgeblendet und `Gerät #…` sichtbar? Verschieben eines Geräts in der Moderation (am Laptop oder Tablet) springt das Handy sofort ohne Reload ins neue Team?
2c. [ ] **Team-Sync:** Zwei Handys im selben Team; Handy A loggt eine Antwort ein → sieht Handy B sofort „Eingeloggt! Eure Antwort: …“ (auch nach Reload), während ein Handy in Team C nichts davon sieht?
3. [ ] **Buzzer-Frage** (normale Frage): Mehrere Handys drücken fast gleichzeitig. Stimmen Reihenfolge, Signal und „Ihr seid dran!“ auf dem richtigen Handy?
   Bei ✘ Falsch ist das nächste Team dran, bei ✔ Richtig gibt es Punkte.
4. [ ] **Eingabe-Frage** (Emoji/Hinweise): Teams loggen nach verschiedenen Hinweisen ein. Stimmt „nach Hinweis …“? Bekommt das **erste** richtige Team die Punkte? Dann in der Moderation auf **✍ Jede richtige** umschalten (vor dem ersten Einloggen): Bekommen jetzt alle richtigen Teams die Punkte – gestaffelt nach Hinweisen (400-Punkte-Frage: nach Hinweis 1 → 400, nach Hinweis 2 → 300, nach Hinweis 3 → 200)? Steht bei jeder angekreuzten Antwort die richtige Punktzahl?
   Mit Tippfehlern einloggen (z. B. „Melchisedeck“ statt „Melchisedek“): Ist die Antwort schon angekreuzt und mit „erkannt“ markiert? Eine falsche Antwort (z. B. „Paul“ statt „Saul“) darf nicht angekreuzt sein. Antippen schaltet um. Steht in der Lösung eine Schlachter-Form in Klammern (z. B. „Mardochai (Schlachter: Mordechai)“), wird auch „Mordechai“ erkannt.
   Emoji-Frage „Vom Salz der Erde“: „Ihr seid das Salz der Welt“ eintippen → schon angekreuzt? „Das Licht der Welt“ → nicht angekreuzt?
5. [ ] **Schätzfrage**: Tipps per Handy, Zahlenstrahl, der nächste Tipp gewinnt.
5a. [ ] **Entweder-Oder per Handy** (läuft automatisch mit „jede richtige zählt“): Nach „Frage zeigen“ sehen Beamer und Handy nur die Frage mit dem Hinweis auf **+100 Extrapunkte**; das Handy hat ein Eingabefeld.
   Ein Team tippt die richtige Antwort frei ein (Groß-/Kleinschreibung egal): Ist sie angekreuzt und steht „ohne Möglichkeiten +100“ dabei?
   „Möglichkeiten zeigen“: Zeigen Beamer und Handy die vier Möglichkeiten als Knöpfe? Erstes Antippen markiert, zweites loggt ein. Beim Auflösen: 400 für das frühe Team, 300 für die anderen richtigen? Zeigt das Handy „Richtig! +400“?
   **Zweiter Versuch:** Ein Team loggt vorher eine falsche Antwort ein. Nach „Möglichkeiten zeigen“ erscheint auf seinem Handy „Zweiter Versuch – … 225 Punkte (75 %)“ mit den Knöpfen. Richtige antippen → beim Auflösen 225? Ein Team mit richtiger früher Antwort, das im zweiten Versuch falsch tippt, behält 400?
5b. [ ] **⏱ Timer mit Handys:** Bei einer Eingabe-Frage den **⏱ Timer** starten: Erscheint auf allen Handys oben ein schmaler Balken, der gleichzeitig mit dem Balken am Beamer leer läuft (letzte 5 Sekunden rot)? Ein Team loggt vorher ein, ein anderes tippt nur und schickt nicht ab. Nach Ablauf: Zeigt das Handy ohne Antwort „⏱ Zeit abgelaufen“ (das eingeloggte Team weiter „Eingeloggt!“), verschwindet der Balken, und zählt nur die vorher eingeloggte Antwort? Handy während des Timers kurz sperren und entsperren: Passt der Balken wieder zum Beamer? Timer schon im Intro starten und ablaufen lassen: Die Frage bleibt offen, ein Druck auf T startet neue Zeit. Dasselbe mit einer Buzzer-Frage: Nach Ablauf geht kein Buzzer mehr, wer vorher gedrückt hat, bleibt dran. Buzzert ein Team rechtzeitig, bleiben die Balken am Beamer und auf den Handys stehen; nach **✘ Falsch** läuft die Restzeit weiter und die anderen können noch buzzern. Nächste Frage: alles offen, kein Balken, bis der Timer erneut gestartet wird.
5c. [ ] **🎯 Team wählt am Handy:** Beim Spielstart zusätzlich **🎯 … wählt Kategorie und Punkte selbst am Handy** anhaken. Am Brett: Sieht nur das Team, das dran ist, „Ihr seid dran! Sucht eine Kategorie aus“ mit allen Kategorien mit freien Fragen (Anzahl stimmt)? Die anderen Handys zeigen „… sucht die nächste Frage aus“, der Beamer „… wählt am Handy 📱“? Kategorie antippen → freie Punktwerte, „← Andere Kategorie“ geht zurück. Punktwert zweimal antippen → öffnet sich die Frage am Laptop im Intro, und danach läuft alles wie gewohnt? Nach dem Schließen ist das nächste Team dran, das gespielte Feld fehlt auf dem Handy, eine Kategorie ohne freie Fragen verschwindet. Im Kasten **📱 Handys** ausschalten → wieder „Gleich kommt die nächste Frage“ mit Test-Buzzer.
5d. [ ] **⏳ Wählendes Team zuerst:** Beim Spielstart **⏳ Das wählende Team antwortet zuerst** anhaken. Rot ist dran und öffnet eine normale Frage: Ist im Kasten der Frage **⏳ Wählendes Team zuerst** vorgewählt, am Beamer „⏳ Rot antwortet zuerst am Handy“? Nach **Frage zeigen**: Startet der ⏱ Timer sofort? Rot sieht das Eingabefeld („Ihr habt gewählt – ihr antwortet zuerst!“), die anderen „Rot antwortet zuerst“. Rot loggt ein → Timer verschwindet **ohne Ton**, die Moderation zeigt Rots Antwort. **✘ Falsch** → alle anderen Handys bekommen das Eingabefeld, der Timer startet neu, Rot sieht „Leider falsch“; die erste richtige Antwort der anderen gewinnt. Entweder-Oder mit „zuerst“: Möglichkeiten nur auf Rots Handy, am Beamer „📱 Die Möglichkeiten stehen gerade nur auf dem Handy …“; nach Falsch erscheinen sie am Beamer und bei allen, Rots Wahl ist nirgends zu sehen; richtig → am Beamer gleich die Lösung. Zeit ablaufen lassen, ohne dass Rot abgibt: Stoppton sofort, dann **✘ Falsch** gibt frei. Grundeinstellung aus, bei einer Frage selbst auf **⏳ zuerst** stellen: Timer läuft trotzdem von selbst. Emoji-/„Wer bin ich“-Frage: Timer erst mit dem letzten Hinweis; Ohrwurm: erst nach dem letzten Ausschnitt.
5e. [ ] **⏱ Timer-Länge und Ton:** Am Brett auf **⏱ Timer 45 s** klicken (oder **T**): Regler erscheint, auf 30 s schieben → nächste Frage läuft 30 s, auch **T** startet 30 s. Während einer Frage öffnet der Knopf keinen Regler. Desktop-App: Beamer-Fenster über das Moderationsfenster legen, Timer ablaufen lassen → Stoppton genau beim Ablauf, beim anschließenden Auflösen nur der Richtig/Falsch-Ton.
5f. [ ] **„Jede richtige zählt“ mit Hinweisen:** Emoji-Frage mit 3 Emojis auf **✍ Jede richtige**: nach Emoji 1 richtig → 150 %, nach Emoji 2 → 125 %, nach Emoji 3 → 100 %; zwei Teams beim selben Emoji bekommen gleich viel.
6. [ ] Handy sperren und wieder entsperren: Verbindet es sich von selbst neu und weiß es noch das Team?
6a. [ ] **Handy sperren bei offener Frage:** Der Beamer flackert nicht und spielt keine Einblendung noch einmal ab.
6b. [ ] **Bildschirm bleibt an:** Im Spiel länger als die eingestellte Ruhezeit nichts anfassen: Mac und Beamer bleiben hell. Nach dem Verlassen des Spiels darf der Bildschirm wieder ausgehen.
6c. [ ] **Enter in der Rückfrage:** Gespieltes Feld anklicken, Enter drücken: Das Feld wird frei, dahinter öffnet sich keine Frage.
7. [ ] Im Editor bei einer Frage **📱 Wenn Handys mitspielen** umstellen und im Spiel prüfen. Umschalten in der Moderation vor dem ersten Buzzer klappt auch.
8. [ ] **Weihnachtsquiz mit Handys**: Bibelwissen läuft als Buzzer; Weihnachten (meist), Welches Lied?, Wer bin ich?, Emojis und Schätzen mit „Antwort eintippen“; Entweder-Oder mit „jede richtige zählt“ (+100 ohne Möglichkeiten); Kinderfragen und Blitzrunde ohne Handys.
8b. [ ] **Zusatzfrage am Handy:** Frage mit Zusatzfrage spielen und auflösen, dann **➕ Zusatzfrage** (X). Bekommen **alle** Handys ein Textfeld mit der Zusatzfrage? Zwei Teams tippen eine Antwort (eine richtig, eine falsch): Steht die richtige in der Moderation schon als „erkannt“ angekreuzt? **Antwort am Beamer zeigen** → nur das richtige Team bekommt +Bonus, alle Handys zeigen die Lösung („Richtig!“ bzw. „Diesmal nicht“)? **↺ Zusatzfrage-Wertung zurücksetzen** zieht die Punkte wieder ab?
9. [ ] Im Gemeinde-WLAN testen: Manche Gäste-WLANs trennen die Geräte voneinander. Dann einen eigenen Router oder den Handy-Hotspot des Laptops benutzen.

## B3. Moderatoransicht auf dem Tablet (Desktop-App, Tablet im selben WLAN)

1. [ ] Im Spiel oben **📲 Tablet** klicken: Erscheint der QR-Code nur am Laptop (nicht auf dem Beamer)? Mit dem Tablet scannen – steht danach „✔ Ein Tablet ist verbunden“ und oben **📲 Tablet ✔**?
2. [ ] Auf dem Tablet ein Feld antippen: Öffnet sich die Frage am Laptop und auf dem Beamer? Steht die Lösung („nur für dich“) auf dem Tablet?
3. [ ] Auf dem Tablet **✔ Richtig / ✘ Falsch**, **+Punkte**, **↶ Rückgängig**: Stimmt der Punktestand überall?
4. [ ] Zusatzhilfe einblenden und einen **Live-Tipp** auf dem Tablet schreiben: Erscheint er auf dem Beamer? Liedfrage: Spielt der Ton am Laptop (nicht am Tablet)?
5. [ ] Am Laptop etwas klicken: Zieht das Tablet sofort nach? Am Brett mit den Pfeiltasten ein Feld markieren: Ist auf dem Tablet dasselbe Feld markiert?
6. [ ] Tablet hochkant und quer: Ist alles gut antippbar? Unten die Teamleiste?
7. [ ] Den **normalen Handy-QR-Code** scannen und in der Adresse `/mod` eintippen: Kommt „🔒 Nur für die Moderation“?
8. [ ] App am Laptop beenden und neu starten, Spiel fortsetzen: Verbindet sich das Tablet von selbst wieder (ohne neu zu scannen)?

## C. Austausch über Dropbox

1. [ ] Auf Rechner A ein Quiz mit Fotos und MP3 **exportieren** und die Datei in die Dropbox legen.
2. [ ] Auf Rechner B (am besten **Windows**) **importieren**. Sind alle Bilder und Lieder da und spielbar?
3. [ ] Dieselbe Datei noch einmal importieren und „Als Kopie hinzufügen“ bzw. „Vorhandenes ersetzen“ ausprobieren.
4. [ ] Die mitgelieferte Datei **Bibelquiz 2025.bibelquiz** importieren.
   Vorher ergänzen: Ohrwurm-Lieder hochladen und Blitzrunden-Fragen eintragen. Die Prüfliste im Editor zeigt, was fehlt.

## D. Browser-Version (GitHub Pages)

1. [ ] https://siegfriedanselm.github.io/bibelquiz-studio/ in **Chrome oder Edge** öffnen.
2. [ ] „Beamer als zweiter Bildschirm“:
   - [ ] Erlaubt der Browser das Pop-up? Bei einer Blockier-Meldung oben rechts erlauben.
   - [ ] Lässt sich das Fenster auf den Beamer ziehen und per Doppelklick ins Vollbild schalten?
3. [ ] In **Safari** und **Firefox** einmal kurz öffnen, um zu sehen, ob grundsätzlich alles geht.
4. [ ] Export lädt eine Datei in „Downloads“ herunter. Lässt sie sich im Desktop-Programm importieren?
5. [ ] **Offline:** Seite einmal mit Internet öffnen, kurz warten, dann WLAN aus und neu laden. Startet die App? Lassen sich ein Quiz im Editor öffnen, ein Spiel starten und nach einer Auflösung die Bibelstelle anzeigen?
6. [ ] **Hängendes WLAN** (z. B. Gäste-WLAN ohne Anmeldung): Startet die App nach ca. 4–5 Sekunden aus dem Zwischenspeicher statt minutenlang zu laden?
7. [ ] **Älterer Browser, der die App schon kannte:** In Chrome unter `chrome://serviceworker-internals` (bzw. Entwicklertools → Application → Service Workers) nach einem Neuladen nur **ein** Eintrag für die Seite?

## Rückmeldung

Für jeden Fehler bitte notieren:

- Was hast du gemacht?
- Was ist passiert, was hast du erwartet?
- Mac oder Windows, Programm oder Browser?
