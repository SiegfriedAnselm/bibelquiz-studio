# Bibelquiz-Studio – Hinweise für Claude

## Arbeitsweise

- **Nach jeder abgeschlossenen Änderung sofort committen und pushen** (direkt auf `main`, ohne vorher nachzufragen).
  Vorher `npm test` laufen lassen; nur committen, wenn die Tests grün sind.
- Commit-Nachrichten auf Deutsch, kurz und beschreibend.

## Projekt

- Electron-App plus Browser-Version (GitHub Pages). Oberfläche und Texte auf Deutsch.
- Tests: `npm test` (Logik ohne Oberfläche). Browser-Vorschau: `.claude/launch.json` → Konfiguration `web` (Port 8123).
- Bei neuen Funktionen `ANLEITUNG.md` und `TESTPLAN.md` mitpflegen.
