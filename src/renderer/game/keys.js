// Tastatursteuerung – gleich in Moderation, Einzelbildschirm und Beamer-Fenster.
// Präsentations-Fernbedienungen ("Clicker") senden meist PageDown/PageUp – die funktionieren auch.

import { judgeState } from './engine.js';

export const KEY_HELP = [
  ['Leertaste / → / Bild↓', 'Weiter (Frage, Hinweis, Ausschnitt, Antwort, Antwort der Zusatzfrage, Noten/Bibelstelle, zurück zum Brett – erst nach Richtig/Falsch)'],
  ['← / Bild↑', 'Einen Schritt zurück'],
  ['Esc', 'Zurück zum Brett'],
  ['Pfeiltasten + Enter', 'Am Brett: Feld auswählen und öffnen'],
  ['J / R', 'Antwort richtig (Punkte gehen automatisch an das Team, das dran ist bzw. gebuzzert hat)'],
  ['N', 'Antwort falsch (bzw. Blitzrunde: weiter; Buzzer: nächstes Team ist dran)'],
  ['1 – 9', 'Punkte an Team 1–9 – bei „Alle Teams“ / Klau-Runde / Handy-Antworten: Team 1–9 richtig'],
  ['Umschalt + 1 – 9', 'Punkte bei Team 1–9 abziehen'],
  ['Alt + 1 – 9', 'Bonuspunkte an Team 1–9'],
  ['Z', 'Letzte Punktebuchung rückgängig'],
  ['S', 'Punktestand ein/aus'],
  ['K', 'Kategorien-Intro ein/aus (dort: Leertaste = nächste Kategorie)'],
  ['G', 'Siegerehrung ein/aus (dort: Leertaste = nächster Platz)'],
  ['T', 'Timer starten/stoppen (am Brett: Länge einstellen)'],
  ['P', 'Ohrwurm: Ausschnitt wiederholen'],
  ['L', 'Lied zur Auflösung abspielen (ab Startstelle) / stoppen'],
  ['B', 'Nach der Auflösung: Noten bzw. Bibelstelle ein/aus'],
  ['X', 'Nach der Auflösung: Zusatzfrage am Beamer zeigen/ausblenden'],
  ['E / Umschalt + E', 'Zusatzhilfe: nächste Zeile einblenden / wieder ausblenden'],
  ['Enter / N', 'Blitzrunde: richtig / weiter'],
  ['Q', 'Handys: QR-Code zum Mitspielen auf dem Beamer ein/aus'],
  ['W', 'Pausen- / Einlass-Screen am Beamer ein/aus'],
  ['F', 'Vollbild'],
  ['H', 'Diese Hilfe'],
];

/** Wandelt ein KeyboardEvent in ein schlichtes Objekt (auch für die Übertragung vom Beamer). */
export function keyInfo(e) {
  return { code: e.code, key: e.key, shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey, meta: e.metaKey, repeat: Boolean(e.repeat) };
}

/**
 * Führt eine Taste aus. Liefert true, wenn sie verarbeitet wurde.
 * hooks: { moveSelection(dx, dy), openSelection(), fullscreen(), help(), closeOverlay() }
 */
export function handleKey(engine, k, hooks = {}) {
  if (k.repeat) return false;
  // Auf deutscher QWERTZ-Tastatur liegt „Z“ auf code === 'KeyY'; deshalb nach key prüfen.
  const isUndoKey = k.key ? k.key.toLowerCase() === 'z' : k.code === 'KeyZ';
  if ((k.meta || k.ctrl) && !k.alt && !k.shift && isUndoKey) return engine.undo(), true;
  if (k.ctrl || k.meta) return false;

  if (k.code === 'Escape') {
    if (hooks.closeOverlay?.()) return true;
    if (engine.game.pause) return engine.togglePause(false), true;
    if (engine.game.showJoin) return engine.toggleJoin(false), true;
    if (engine.game.showScores) return engine.toggleScores(false), true;
  }

  const cur = engine.game.current;
  const onBoard = !cur;

  // Kategorien-Intro: Weiter/Zurück blättern, Esc beendet es
  if (engine.game.intro && onBoard) {
    if (['Space', 'PageDown', 'ArrowRight', 'Enter', 'NumpadEnter'].includes(k.code)) return engine.introStep(1), true;
    if (['PageUp', 'ArrowLeft'].includes(k.code)) return engine.introStep(-1), true;
    if (['Escape', 'KeyK'].includes(k.code)) return engine.toggleIntro(false), true;
  }
  // Siegerehrung: Weiter/Zurück decken Plätze auf, Esc beendet sie
  if (engine.game.finale && onBoard) {
    if (['Space', 'PageDown', 'ArrowRight', 'Enter', 'NumpadEnter'].includes(k.code)) return engine.finaleStep(1), true;
    if (['PageUp', 'ArrowLeft'].includes(k.code)) return engine.finaleStep(-1), true;
    if (['Escape', 'KeyG'].includes(k.code)) return engine.toggleFinale(false), true;
  }
  const blitzRunning = cur?.phase === 'running';
  const digit = /^Digit([1-9])$/.exec(k.code) || /^Numpad([1-9])$/.exec(k.code);

  if (digit) {
    const i = Number(digit[1]) - 1;
    const team = engine.game.teams[i];
    if (!k.alt && !k.shift && team && cur?.phone?.mode === 'input' && !cur.phone.done) engine.phoneMark(team.id);
    else if (!k.alt && !k.shift && team && judgeState(engine.quiz, engine.game)?.picking) engine.toggleTeamCorrect(team.id);
    else if (k.alt) engine.awardBonus(i);
    else engine.awardCurrent(i, k.shift ? -1 : 1);
    return true;
  }

  switch (k.code) {
    case 'Space':
    case 'PageDown':
    case 'ArrowRight':
      if (onBoard) {
        if (k.code === 'ArrowRight') hooks.moveSelection?.(1, 0);
        else hooks.openSelection?.();
      } else engine.next();
      return true;
    case 'ArrowLeft':
    case 'PageUp':
      if (onBoard) hooks.moveSelection?.(-1, 0);
      else engine.back();
      return true;
    case 'ArrowUp':
      if (onBoard) hooks.moveSelection?.(0, -1);
      return true;
    case 'ArrowDown':
      if (onBoard) hooks.moveSelection?.(0, 1);
      else if (blitzRunning) engine.blitzSkip();
      return true;
    case 'Enter':
    case 'NumpadEnter':
      if (onBoard) hooks.openSelection?.();
      else if (blitzRunning) engine.blitzCorrect();
      else engine.next();
      return true;
    case 'KeyN':
      if (blitzRunning) engine.blitzSkip();
      else if (!onBoard) engine.judge(false);
      return true;
    case 'KeyJ':
    case 'KeyR':
      if (blitzRunning) engine.blitzCorrect();
      else if (!onBoard) engine.judge(true);
      return true;
    case 'KeyE':
      if (!onBoard) engine.showExtra(k.shift ? -1 : 1);
      return true;
    case 'KeyL':
      if (cur?.audioFull) engine.stopAudio();
      else engine.playFullSong();
      return true;
    case 'Escape':
    case 'Backspace':
      if (blitzRunning) engine.blitzStop();
      else if (!onBoard) engine.closeQuestion();
      return true;
    case 'KeyB':
      if (!onBoard) engine.toggleSource();
      return true;
    case 'KeyX':
      if (!onBoard) engine.toggleBonus();
      return true;
    case 'KeyS':
      engine.toggleScores();
      return true;
    case 'KeyK':
      engine.toggleIntro();
      return true;
    case 'KeyG':
      engine.toggleFinale();
      return true;
    case 'KeyT':
      if (onBoard && hooks.timerMenu) hooks.timerMenu(); // am Brett: Regler für die Timer-Länge
      else engine.toggleTimer();
      return true;
    case 'KeyP':
      engine.replayAudio();
      return true;
    case 'KeyQ':
      if (onBoard) engine.toggleJoin();
      return true;
    case 'KeyW':
      if (onBoard) engine.togglePause();
      return true;
    case 'KeyF':
      hooks.fullscreen?.();
      return true;
    case 'KeyH':
      hooks.help?.();
      return true;
  }
  if (!k.alt && isUndoKey) return engine.undo(), true;
  return false;
}
