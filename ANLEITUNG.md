# Bibelquiz-Studio – Anleitung

Mit dem Bibelquiz-Studio erstellst du ein Quiz im Jeopardy-Stil, spielst es über den Beamer und zählst dabei die Punkte der Teams.

- **Programm (Mac/Windows):** `npm install`, danach `npm start`. Ein Installer folgt später.
- **Im Browser:** https://siegfriedanselm.github.io/bibelquiz-studio/ (am besten Chrome oder Edge).
  Die Quizze liegen dann nur in diesem Browser auf diesem Rechner, deshalb regelmäßig exportieren.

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

**Austausch über Dropbox:** Auf Rechner A exportieren, die Datei in die Dropbox legen und auf Rechner B importieren.
Alle Medien stecken in der Datei.

## 2. Quiz bearbeiten

Links stehen die **Kategorien**: hinzufügen, umbenennen, Farbe wählen, verschieben, löschen.
Kategorien und Fragen pro Kategorie sind frei wählbar.

In der Mitte stehen die **Fragen** der gewählten Kategorie, mit zwei Reitern:

- **Fragen:** die normalen Felder auf dem Brett.
- **🧒 Kinderfragen:** eigene Zeile auf dem Brett, erscheint nur, wenn beim Spielstart „Kinder spielen mit“ an ist. Jedes Team darf sie wählen, ein Kind aus dem Team antwortet.

Neue Fragen legst du über die Typ-Knöpfe an:

| Typ | Wofür | Ablauf im Spiel |
|---|---|---|
| **❓ Frage & Antwort** | Normale Frage mit Antwort | Frage → Antwort |
| **😊 Emoji-Reihe** | Geschichte in Emojis | Emojis erscheinen nacheinander → Antwort |
| **🖼️ Bild / Hinweise aufdecken** | Bild oder Hinweise, die nach und nach aufgedeckt werden | Schritt für Schritt → Antwort |
| **🎵 Ohrwurm (Audio)** | Lied erraten | Ausschnitt 1 (z. B. 2 s) → Ausschnitt 2 (4 s) → … → Antwort |
| **⚡ Blitzrunde** | Ein Team, viele schnelle Fragen | Team wählen → Countdown (z. B. 30 s) → je richtiger Antwort Punkte |
| **🔢 Schätzfrage** | Schätzfrage | Frage → Lösung |

Bei jeder Frage kannst du eintragen:

- Punkte und optional einen eigenen **Text am Brett** (z. B. „Blitz“)
- Antwort und Bibelstelle
- Bild
- **Bonus**, z. B. +50 für die Bibelstelle
- **Notizen für den Moderator**: Die sieht nur der Laptop, nicht der Beamer.

Für den **Ohrwurm** lädst du eine MP3 hoch und legst die Startstelle fest. „Aktuelle Player-Position übernehmen“ hilft dabei.
Danach legst du die Länge der Ausschnitte fest und probierst sie mit den Test-Knöpfen aus.

Für die **Blitzrunde** gibst du Fragen einzeln ein oder fügst viele auf einmal ein, eine pro Zeile im Format `Frage | Antwort`.

Rechts siehst du eine **Vorschau** (Brett / Frage / Antwort) und unter **Prüfung** eine Liste offener Punkte, z. B. „Audiodatei fehlt“.
Unter **Einstellungen** stehen die Standardzeit der Blitzrunde und der Start- und Stopp-Ton.

Alles wird automatisch gespeichert.

## 3. Spielen

1. **▶ Spielen** klicken.
2. Teams anlegen (2–9) mit Namen und Farbe.
3. Optional **Kinder spielen mit** einschalten.
4. Den Modus wählen:
   - **Beamer als zweiter Bildschirm** (empfohlen):
     - Der Beamer zeigt das Quiz im Vollbild.
     - Der Laptop zeigt die Moderator-Ansicht mit Antworten, Notizen, Blitzrunden-Fragen und Punkteknöpfen.
     - Im Browser öffnet sich der Beamer als eigenes Fenster. Dieses Fenster auf den Beamer ziehen und dort doppelklicken oder **F** drücken für Vollbild.
   - **Nur ein Bildschirm / gespiegelt:** Nur die Quiz-Ansicht. Die Steuerung läuft komplett über die Tastatur.
5. Der Spielstand wird laufend gespeichert. Nach einem Absturz oder Neustart bietet das Programm **Fortsetzen** an.

### Tasten

| Taste | Wirkung |
|---|---|
| Leertaste / → / Bild↓ | Weiter (nächster Hinweis, nächster Ausschnitt, Antwort, zurück zum Brett) |
| ← / Bild↑ | Einen Schritt zurück |
| Esc | Zurück zum Brett |
| Pfeiltasten + Enter | Am Brett ein Feld auswählen und öffnen |
| 1 – 9 | Punkte der Frage an Team 1–9 |
| Umschalt + 1 – 9 | Punkte bei Team 1–9 abziehen |
| Alt + 1 – 9 | Bonuspunkte an Team 1–9 |
| Z | Letzte Punktebuchung rückgängig machen |
| S | Punktestand ein/aus |
| T | Timer starten/stoppen |
| P | Ohrwurm: Ausschnitt wiederholen |
| Enter / N | Blitzrunde: richtig / weiter |
| F | Vollbild |
| H | Hilfe |

Ein Presenter (Klicker) funktioniert, wenn er Bild↑/Bild↓ oder die Pfeiltasten sendet. Das tun die meisten.
