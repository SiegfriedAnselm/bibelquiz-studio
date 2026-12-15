# Auftrag für agy: Claudes Fragen prüfen

(Sigi startet agy im Terminal mit: „Lies AGY-PRUEFUNG.md im Repo bibelquiz-studio und mach das.“)

Claude hat neue Fragen für den Fragenpool geschrieben, in src/shared/pool/claude.js. Deine Aufgabe: jede NEUE Frage kritisch prüfen, wie ein strenger Lektor. Schreib selbst KEINE neuen Fragen.

Nur die neuen Fragen prüfen – das sind die, die noch nicht auf main sind. Was schon auf main ist, wurde bereits geprüft und bleibt unangetastet.

## 1. Vorbereitung
Arbeite NUR im Ordner /Users/sigi/Projekte/Bibelquizz/bibelquiz-pruefung (eigener Arbeitsordner für den Branch claude/project-thread-oekusl). Im Ordner bibelquiz-studio läuft parallel ein anderer agy – dort nichts anfassen, keinen Branch wechseln.
Falls der Ordner noch nicht existiert:
    cd /Users/sigi/Projekte/Bibelquizz/bibelquiz-studio
    git fetch origin
    git worktree add ../bibelquiz-pruefung claude/project-thread-oekusl
    ln -s ../bibelquiz-studio/node_modules ../bibelquiz-pruefung/node_modules
Dann:
    cd /Users/sigi/Projekte/Bibelquizz/bibelquiz-pruefung
    git pull --no-rebase origin claude/project-thread-oekusl
Zeig dir die neuen Fragen an:
    git fetch origin
    git diff origin/main -- src/shared/pool/claude.js
Nur die Zeilen mit + sind neu. Gibt es keine, bist du fertig. Lies außerdem src/shared/pool/index.js (KINDS, TOPICS) und die Regeln in AGY-FRAGENPOOL.md (Abschnitt 3).

## 2. Für jede neue Frage prüfen
- Stimmt die Antwort? Bibelstelle im Internet aufrufen (z. B. bibleserver.com, Lutherbibel 1912 auf bibel-online.net) und lesen. Steht dort wirklich, was die Antwort sagt?
- Stimmt die Bibelstelle (Buch, Kapitel, Vers)? In der eingebauten Bibel src/shared/bibel/luther1912.js nachsehen – deren Verszählung gilt.
- Zitate und Vers-Antworten: Wortlaut wie in Luther 1912?
- Stimmt die Frage auch in Schlachter 2000 (bibleserver.com, SCH2000)? Gleiche Antwort, Zahl und Stelle? Andere Namensform → beide in die Antwort („Mardochai (Schlachter: Mordechai)“). Stimmt sie in Schlachter nicht, korrigieren oder löschen.
- Schätzfragen mit „Lutherbibel 1912 (gezählt)“: selbst mit einem kurzen node-Skript in luther1912.js nachzählen (z. B. Verse, Kapitel, wie oft ein Wort genau so vorkommt). Stimmt die Zahl?
- Ist die Frage eindeutig (nur eine richtige Antwort)? Passt die Schwierigkeit (level 1–5)? Sind bei Entweder-Oder die falschen Möglichkeiten wirklich falsch?
- Ist sie inhaltlich doppelt zu einer anderen Frage im Pool? Dafür:
      node scripts/doppelte-fragen.mjs claude
  Nur Paare ansehen, in denen eine neue Frage vorkommt. Gleiche Antwort auf eine andere Frage ist in Ordnung, dieselbe Frage anders formuliert nicht.

## 3. Fehler beheben
Ist etwas falsch, korrigiere es direkt in claude.js (Antwort, Stelle, Schwierigkeit). Ist eine Frage nicht zu retten oder doppelt, lösche sie. Danach:
    node scripts/pruefe-pool.mjs claude
    node scripts/doppelte-fragen.mjs claude
    npm test
npm test muss grün sein.

## 4. Abgeben
    git add src/shared/pool/claude.js
    git commit -m "agy-Prüfung: Korrekturen an claude.js"
    git pull --no-rebase origin claude/project-thread-oekusl
    git push origin claude/project-thread-oekusl
Nicht auf main pushen, nichts mergen. Schreib am Ende eine Liste: welche Fragen du geändert oder gelöscht hast und warum, und welche dir unsicher vorkommen.
