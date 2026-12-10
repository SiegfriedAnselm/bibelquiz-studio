# Bibelquiz-Studio

Desktop-Programm (Mac & Windows) zum Erstellen, Bearbeiten und Spielen von Bibelquizzen über Beamer.

**Im Browser ausprobieren:** https://siegfriedanselm.github.io/bibelquiz-studio/
(Quizze werden im Browser gespeichert; nach dem ersten Besuch funktioniert die Seite auch offline.)

📖 **[Anleitung](ANLEITUNG.md)** · ✅ **[Testplan](TESTPLAN.md)**

## Entwickeln

```bash
npm install
npm start          # Programm starten
npm run check      # mitgelieferte Vorlagen prüfen
python3 -m http.server 8123   # Browser-Version lokal: http://127.0.0.1:8123/
```

Hinweis: Mit Node 18 ist Electron auf Version 38 festgelegt (neuere Installer brauchen Node ≥ 22).

## Spielen

1. In der Übersicht **▶ Spielen** wählen, Teams anlegen, Kindermodus und Bildschirm-Modus wählen.
2. **Beamer als zweiter Bildschirm:** Das Beamer-Fenster öffnet sich auf dem zweiten Bildschirm im Vollbild,
   der Laptop zeigt die Moderator-Ansicht mit Antworten, Hinweisen, Blitzrunden-Fragen und Punktevergabe.
3. **Nur ein Bildschirm / gespiegelt:** Nur die Quiz-Ansicht, gesteuert per Tastatur (**H** zeigt alle Tasten).
4. Der Spielstand wird laufend gespeichert und kann nach einem Absturz fortgesetzt werden.

Wichtige Tasten: Leertaste/→ weiter · ← zurück · Esc Brett · 1–9 Punkte an Team · Umschalt+1–9 abziehen ·
Alt+1–9 Bonus · Z rückgängig · S Punktestand · T Timer · P Ohrwurm wiederholen · Enter/N Blitzrunde richtig/weiter.

## Testen

```bash
npm test                                                                  # Format, ZIP, Import/Export
npx electron . --library=out/testlib --script=scripts/smoke-play.json     # Spielablauf mit Screenshots in out/
npx electron . --library=out/testlib --export-dir=out/export --script=scripts/smoke-editor.json   # Editor, Export/Import
npx electron . --library=out/testlib-phones --script=scripts/smoke-phones.json   # Handys (dazu Handys simulieren oder echte verbinden)
```

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/shared/model.js` | Datenmodell: Quiz → Kategorien → Fragen (+ Kinderfragen), Fragetypen |
| `src/main/` | Hauptprozess: Fenster, Quiz-Bibliothek, Medien-Auslieferung (`quiz://`), Handy-Server im WLAN (`phones.js`) |
| `src/phone/index.html` | Seite für die Handys der Teams (Buzzer / Antwort einloggen) |
| `src/renderer/` | Oberfläche: Übersicht, Editor, Spieleinrichtung, Moderation, Beamer-Ansicht |
| `src/renderer/platform/web.js` | Browser-Version der Schnittstelle (IndexedDB, Beamer-Fenster per BroadcastChannel) |
| `src/shared/zip.js`, `transfer.js` | `.bibelquiz`-Dateien schreiben/lesen, Import/Export, Duplizieren |
| `templates/` | Mitgelieferte Quizze: Beispielquiz, Weihnachtsquiz und Bibelquiz für Profis (erzeugt mit `scripts/make-weihnachtsquiz.mjs` bzw. `scripts/make-profiquiz.mjs`; bei Änderungen `templateVersion` erhöhen) (Inhalte und Medien selbst erstellt, siehe `scripts/make-example-media.py`) |

## Quiz-Format

Ein Quiz ist ein Ordner mit `quiz.json` und `media/` (Bilder, Audios, Töne).
Exportiert wird dieser Ordner als **eine** `.bibelquiz`-Datei (ZIP) – inklusive aller Medien.

Die Bibliothek liegt unter `<Benutzerdaten>/Bibliothek`
(Mac: `~/Library/Application Support/Bibelquiz-Studio/Bibliothek`).
