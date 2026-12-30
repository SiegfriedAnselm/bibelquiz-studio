// Spielen: Moderator-Ansicht (mit Beamer-Fenster) oder Einzelbildschirm.
import { h, multiline, choose, dialogOpen, notify } from '../dom.js';
import { QUESTION_TYPES, boardLabel, halfPoints, songFile, songClip, audioClips, songUrl, formatTime, estimateValue, categoryDescription, choiceLetter, answerText, CHOICE_EARLY_BONUS, blitzRoundItems, usesBlitzStack } from '../../shared/model.js';
import {
  GameEngine, teamScores, currentPoints, stepCount, findQuestion, judgeState, isJoker, jokerPoints, jokerPenalty, basePoints, parentsHelp, choiceEarly, isEarlyChoiceAnswer, closestTeams, ranking, phoneAnswerPoints,
  introSlides, phoneState, phoneView, extraLines, partialPoints, stepsLeft, questionSource, REMOTE_ACTIONS, remoteEngine, hasBonus, phoneTouched, turnSecondsOf, phoneModeKey, turnFirstAllowed,
} from '../game/engine.js';
import { renderStage, stageKey, boardLayout, startCountdownTicker, swapStage } from '../game/stage.js';
import { handleKey, keyInfo, KEY_HELP } from '../game/keys.js';
import { loadBible } from '../../shared/bible.js';

let active = null; // aktuell laufende Ansicht (zum Aufräumen beim Verlassen)
/** ⏱ Grenzen des Reglers für die Timer-Länge (Sekunden). */
const TIMER_MIN = 5;
const TIMER_MAX = 180;

/** Entweder-Oder-Möglichkeiten fürs Moderator-Panel mit stabilen Buchstaben (Originalindex vor dem Filtern). */
export function choiceAnswerItems(choice) {
  return (choice?.options || [])
    .map((t, idx) => ({ t: String(t ?? ''), idx }))
    .filter(({ t }) => t.trim())
    .map(({ t, idx }) => ({ text: t, idx, letter: choiceLetter(idx), correct: idx === choice.correct }));
}

/** Nächstes noch ungespieltes Feld am Brett in Richtung (dx, dy) – überspringt bereits gespielte Felder. */
export function nextOpenCell(grid, played, selected, dx, dy) {
  const rows = grid.length;
  const cols = grid[0]?.length || 0;
  if (!rows || !cols) return null;
  const isOpen = (id) => Boolean(id && !played?.[id]);
  let r = grid.findIndex((row) => row.includes(selected));
  let c = r >= 0 ? grid[r].indexOf(selected) : 0;
  if (r < 0) r = 0;

  // 1) In derselben Zeile/Spalte nach dem nächsten ungespielten Feld suchen
  const steps = Math.max(rows, cols);
  let nr = r;
  let nc = c;
  for (let i = 0; i < steps; i++) {
    nr = (nr + dy + rows) % rows;
    nc = (nc + dx + cols) % cols;
    if (nr === r && nc === c) break;
    if (isOpen(grid[nr][nc])) return grid[nr][nc];
  }

  // 2) Kein anderes offenes Feld in dieser Zeile/Spalte → in Bewegungsrichtung weiter scannen
  if (dx !== 0) {
    for (let step = 1; step < cols; step++) {
      const col = (c + step * dx + cols) % cols;
      for (let off = 0; off < rows; off++) {
        const row = (r + off) % rows;
        if (isOpen(grid[row][col])) return grid[row][col];
      }
    }
  } else if (dy !== 0) {
    for (let step = 1; step < rows; step++) {
      const row = (r + step * dy + rows) % rows;
      for (let off = 0; off < cols; off++) {
        const col = (c + off) % cols;
        if (isOpen(grid[row][col])) return grid[row][col];
      }
    }
  }

  // 3) Nur noch das aktuelle oder ein einziges offenes Feld übrig (oder alle gespielt)
  if (isOpen(selected)) return selected;
  for (const row of grid) for (const id of row) if (isOpen(id)) return id;
  return null;
}

export function leavePlay() {
  active?.dispose();
  active = null;
}

/**
 * remote: Moderator-Tablet – { call(method, args), subscribe(fn) }. Dann kommt der Spielstand vom Laptop,
 * und jede Aktion wird dort ausgeführt (siehe remote.js).
 */
export async function showPlay(root, quizId, { solo = false, remote = null } = {}) {
  leavePlay();
  const quiz = await window.studio.loadQuiz(quizId);
  const game = await window.studio.loadGame(quizId);
  if (!game) {
    location.hash = `setup/${quizId}`;
    return;
  }
  const mediaUrl = (rel) => window.studio.mediaUrl(quiz.id, rel);
  startCountdownTicker();
  loadBible(); // schon vorab laden – dann steht die Bibelstelle sofort da (und ist offline im Zwischenspeicher)
  // Wurde das Quiz seit dem letzten Spiel bearbeitet, kann die offene Frage fehlen.
  if (game.current && !findQuestion(quiz, game.current.qid)) game.current = null;

  let selected = firstOpenCell();
  let showHelp = false;
  let beamerOpen = false;
  let phone = null; // Handy-Server: { url, qr, clients, devices, teamLock, testPing, error }
  let testPingTimer = null;
  let mod = null; // Moderator-Tablet (am Laptop): { url, qr, clients, error }
  let showModQr = false;
  // Live-Tipp: Eingabefelder bleiben über das Neuzeichnen hinweg erhalten (Text und Fokus)
  const tip = { qid: null, editing: -1, input: null, edit: null };
  const tipInput = () => h('input', { type: 'text', class: 'grow', placeholder: 'Live-Tipp eintippen …' });
  // Schätz-Eingaben: laufende Eingaben (Drafts) je Team über update() hinweg erhalten
  const guessDrafts = { qid: null, values: new Map() };
  // Blitz-Fragenliste: letzte aktive Frage merken, damit die Liste beim Weiterklicken im Sichtbereich bleibt
  let lastBlitz = { qid: null, index: -1 };
  let rendering = false;
  let disposed = false;
  let soloTips = false; // Einzelbildschirm: Moderator-Info aufgeklappt
  let timerMenu = false; // ⏱ Regler für die Timer-Länge aufgeklappt (nur am Brett)
  // ✎ Teilpunkte: offenes Eingabefeld an einer Teamkarte (Felder bleiben über das Neuzeichnen erhalten)
  let partial = null;

  const engine = remote ? remoteEngine(quiz, game, remote.call) : new GameEngine(quiz, game, { onChange: () => update(), mediaUrl });

  // ---------- Brett-Navigation per Tastatur ----------
  function firstOpenCell() {
    const { grid } = boardLayout(quiz, game);
    for (const row of grid) for (const id of row) if (id && !game.played[id]) return id;
    return null;
  }
  function moveSelection(dx, dy) {
    const { grid } = boardLayout(quiz, game);
    selected = nextOpenCell(grid, game.played, selected, dx, dy);
    update();
  }
  const hooks = {
    moveSelection,
    openSelection: () => selected && !game.played[selected] && engine.openQuestion(selected),
    fullscreen: () => (solo ? window.studio.toggleFullscreen() : window.studio.toggleBeamerFullscreen()),
    help: () => { showHelp = !showHelp; update(); },
    // Einzelbildschirm hat keine Leiste mit dem ⏱-Knopf – dort bleibt T wie bisher
    timerMenu: solo ? undefined : () => { timerMenu = !timerMenu; update(); },
    closeOverlay: () => {
      if (partial) { partial = null; update(); return true; }
      if (timerMenu) { timerMenu = false; update(); return true; }
      if (showHelp) { showHelp = false; update(); return true; }
      if (showModQr) { showModQr = false; update(); return true; }
      return false;
    },
  };

  const onKey = (e) => {
    if (e.repeat) return;
    if (e.target.closest?.('input, select, textarea')) return;
    if (handleKey(engine, keyInfo(e), hooks)) e.preventDefault();
  };
  window.addEventListener('keydown', onKey);
  const offBeamerKey = window.studio.onBeamerKey((k) => !dialogOpen() && handleKey(engine, k, hooks));
  const offBeamerClosed = window.studio.onBeamerClosed(() => { beamerOpen = false; update(); });
  // Handys: Buzzer und eingeloggte Antworten kommen hier an; die Antwort geht ans Handy zurück
  const offPhoneAction = window.studio.onPhoneAction((msg) => {
    if (msg.type === 'pick') {
      // 📱 Team wählt am Handy: Feld öffnen wie mit einem Klick am Brett
      const res = engine.phonePick(msg.teamId, msg.qid);
      if (res.ok) selected = msg.qid;
      return res;
    }
    if (msg.type === 'bonus') return engine.phoneBonusAnswer(msg.teamId, msg.text);
    return msg.type === 'buzz' ? engine.phoneBuzz(msg.teamId) : engine.phoneAnswer(msg.teamId, msg.text);
  });
  const offPhoneClients = window.studio.onPhoneClients((payload) => {
    if (phone) {
      if (payload && typeof payload === 'object' && 'counts' in payload) {
        phone.clients = payload.counts || {};
        phone.devices = Array.isArray(payload.devices) ? payload.devices : [];
        if (typeof payload.teamLock === 'boolean') phone.teamLock = payload.teamLock;
      } else {
        phone.clients = payload || {};
      }
    }
    update();
  });
  const offPhoneTestBuzz = window.studio.onPhoneTestBuzz?.((info) => {
    if (!phone || !info?.teamId) return;
    const at = info.at || Date.now();
    phone.testPing = { teamId: info.teamId, at };
    clearTimeout(testPingTimer);
    testPingTimer = setTimeout(() => {
      if (phone?.testPing?.at === at) {
        phone.testPing = null;
        update();
      }
    }, 1300);
    update();
  }) || (() => {});
  // Moderator-Tablet: Knopfdrücke vom Tablet werden hier ausgeführt
  const offModCall = window.studio.onModCall(async ({ method, args }) => {
    if (method === 'openExternal') {
      await window.studio.openExternal(String(args?.[0] || ''));
      return { ok: true };
    }
    if (method === 'setPhoneTeamLock') {
      const res = await window.studio.setPhoneTeamLock(Boolean(args?.[0]));
      if (phone && typeof res?.teamLock === 'boolean') phone.teamLock = res.teamLock;
      update();
      return res || { ok: true };
    }
    if (method === 'movePhoneClient') {
      const res = await window.studio.movePhoneClient(String(args?.[0] || ''), String(args?.[1] || ''));
      update();
      return res || { ok: true };
    }
    if (!REMOTE_ACTIONS.has(method)) return { ok: false, error: `Unbekannte Aktion: ${method}` };
    await engine[method](...(Array.isArray(args) ? args : []));
    return { ok: true };
  });
  const offModClients = window.studio.onModClients((n) => {
    if (mod) mod.clients = n;
    update();
  });

  async function startModerator() {
    try {
      const r = await window.studio.startModerator();
      mod = r?.unsupported
        ? { clients: 0, error: 'Das Moderator-Tablet geht nur mit der Desktop-App (nicht im Browser).' }
        : { url: r.url, qr: r.qr, clients: r.clients || 0, error: r.url ? null : 'Kein WLAN gefunden – Laptop mit einem WLAN verbinden.' };
      if (mod.url) localStorage.setItem('bibelquiz-tablet', '1');
    } catch (err) {
      mod = { clients: 0, error: `Der Server für das Tablet konnte nicht starten: ${err.message}` };
    }
    update();
  }

  async function rotateModerator() {
    try {
      const r = await window.studio.rotateModerator();
      if (r?.unsupported) return;
      mod = { url: r.url, qr: r.qr, clients: r.clients || 0, error: r.url ? null : 'Kein WLAN gefunden – Laptop mit einem WLAN verbinden.' };
      notify('Neuer Moderator-Schlüssel erzeugt – bisherige Tablets wurden getrennt.', 'ok');
    } catch (err) {
      notify(`Neuer Schlüssel fehlgeschlagen: ${err.message}`, 'error');
    }
    update();
  }

  async function startPhones() {
    try {
      const r = await window.studio.startPhones();
      phone = r?.unsupported
        ? { clients: {}, devices: [], teamLock: true, testPing: null, error: 'Handys gehen nur mit der Desktop-App (nicht im Browser).' }
        : {
            url: r.url,
            qr: r.qr,
            clients: r.clients || {},
            devices: Array.isArray(r.devices) ? r.devices : [],
            teamLock: r.teamLock ?? true,
            testPing: null,
            error: r.url ? null : 'Kein WLAN gefunden – Laptop mit einem WLAN verbinden und das Spiel neu öffnen.',
          };
    } catch (err) {
      phone = { clients: {}, devices: [], teamLock: true, testPing: null, error: `Der Handy-Server konnte nicht starten: ${err.message}` };
    }
    update();
  }
  /** Was die Bühne über die Handys wissen muss (QR-Code, verbundene Teams, Test-Ping). */
  const stagePhone = () => (game.phones && phone
    ? { url: phone.url || null, qr: phone.qr || null, clients: phone.clients, testPing: phone.testPing || null, error: phone.error }
    : null);
  /** Was das Moderator-Tablet zusätzlich über die Handys braucht (Geräteliste, Team-Sperre). */
  const modPhone = () => (stagePhone()
    ? { ...stagePhone(), devices: phone.devices || [], teamLock: phone.teamLock ?? true }
    : null);
  const isPinged = (teamId) => Boolean(game.phones && phone?.testPing?.teamId === teamId && Date.now() - phone.testPing.at < 2000);

  active = {
    dispose() {
      disposed = true;
      clearTimeout(testPingTimer);
      window.removeEventListener('keydown', onKey);
      offBeamerKey();
      offBeamerClosed();
      offPhoneAction();
      offPhoneClients();
      offPhoneTestBuzz();
      offModCall();
      offModClients();
      window.studio.phoneState(null);
      window.studio.modState('state', null);
      if (!remote) window.studio.broadcast(null);
      engine.dispose();
      if (!solo) window.studio.closeBeamer();
    },
  };
  // Für Testabläufe erreichbar
  window.__engine = engine;

  const onCellClick = (qid) => {
    if (game.played[qid]) return;
    selected = qid;
    engine.openQuestion(qid);
  };
  // Gespieltes Feld bewusst wieder freigeben (z. B. versehentlich geöffnet). Punkte bleiben, wie sie sind.
  let reopenAsking = false;
  const thisView = active;
  const onPlayedClick = async (qid) => {
    if (!game.played[qid] || game.current || reopenAsking) return;
    const found = findQuestion(quiz, qid);
    reopenAsking = true;
    const ok = await choose(
      'Feld wieder freigeben?',
      `„${found ? `${found.cat.name} – ${boardLabel(found.q)}` : 'Dieses Feld'}“ ist schon gespielt. Danach lässt es sich noch einmal öffnen.\n`
        + 'Bereits vergebene Punkte bleiben stehen – bei Bedarf mit ↶ (Taste Z) zurücknehmen.',
      [{ label: 'Abbrechen', value: false }, { label: 'Freigeben', value: true, primary: true, enter: true }],
    ).finally(() => { reopenAsking = false; });
    if (!ok || active !== thisView || !game.played[qid] || game.current) return; // Ansicht inzwischen verlassen?
    selected = qid;
    engine.setPlayed(qid, false); // am Tablet: geht an den Laptop, der neue Spielstand kommt von dort zurück
  };

  // ---------- Zeichnen ----------
  function update() {
    if (disposed) return; // z. B. Handy-Server startet erst fertig, wenn das Spiel schon verlassen ist
    if (!game.current && (!selected || game.played[selected])) {
      // Markierung auf ein offenes Feld setzen
      selected = firstOpenCell();
    }
    if (!game.current || game.current.qid !== guessDrafts.qid) {
      guessDrafts.qid = game.current?.qid || null;
      guessDrafts.values.clear();
    }
    if (!remote) {
      window.studio.broadcast({ quizId: quiz.id, quizVersion: quiz.updatedAt || '', game, phone: stagePhone() });
      if (phone) window.studio.phoneState(phoneView(quiz, game, { includeTeamAnswers: true }));
      // Moderator-Tablet: erst das Quiz, dann der Spielstand (der Server schickt nur Änderungen weiter)
      window.studio.modState('quiz', quiz);
      window.studio.modState('state', { quizId: quiz.id, game, phone: modPhone(), beamerOpen, solo, selected });
    }
    // Beim Neuzeichnen wandern Tipp- und Schätz-Felder mit; Fokus und Cursor bleiben, wo sie waren.
    const focused = [tip.input, tip.edit, ...(partial?.inputs || [])].find((el) => el && el === document.activeElement);
    const sel = focused ? [focused.selectionStart, focused.selectionEnd] : null;
    const activeGuessEl = document.activeElement?.dataset?.guessTeam ? document.activeElement : null;
    const activeGuessTeam = activeGuessEl?.dataset?.guessTeam || null;
    const guessSel = activeGuessEl ? [activeGuessEl.selectionStart, activeGuessEl.selectionEnd] : null;
    if (activeGuessTeam && game.current?.qid) {
      guessDrafts.qid = game.current.qid;
      guessDrafts.values.set(activeGuessTeam, activeGuessEl.value);
    }
    rendering = true;
    try {
      if (solo) renderSolo();
      else renderModerator();
    } finally {
      rendering = false;
    }
    if (focused?.isConnected && document.activeElement !== focused) {
      focused.focus();
      focused.setSelectionRange(...sel);
    } else if (activeGuessTeam) {
      const nextGuess = [...root.querySelectorAll('input[data-guess-team]')].find((el) => el.dataset.guessTeam === activeGuessTeam);
      if (nextGuess?.isConnected && document.activeElement !== nextGuess) {
        nextGuess.focus();
        if (guessSel && guessSel[0] != null) nextGuess.setSelectionRange(guessSel[0], guessSel[1]);
      }
    }
  }

  // Die Bühne wird nur neu gezeichnet, wenn sich etwas Sichtbares ändert (siehe stageKey),
  // und bleibt sonst im DOM – so laufen Animationen nicht bei jeder Punktebuchung erneut ab.
  let shell = null;
  let lastStageKey = null;
  function updateStage(container) {
    const key = stageKey(game, selected, stagePhone());
    if (key === lastStageKey) return;
    lastStageKey = key;
    swapStage(container, renderStage({ quiz, game, mediaUrl, onCellClick, onPlayedClick, selected, phone: stagePhone() }));
  }

  function renderSolo() {
    if (!shell) {
      shell = { stage: h('div', { class: 'solo-stage' }), judge: h('div'), tips: h('div'), help: h('div') };
      root.replaceChildren(
        h('div', { class: 'solo' },
          shell.stage,
          shell.judge,
          shell.tips,
          shell.help,
          h('button', { class: 'solo-exit', title: 'Spiel verlassen', onclick: () => (location.hash = '') }, '✕'),
        ),
      );
    }
    updateStage(shell.stage);
    shell.judge.replaceChildren(renderSoloJudge() || '');
    shell.tips.replaceChildren(renderSoloTips() || '');
    shell.help.replaceChildren(showHelp ? helpOverlay() : '');
  }

  /**
   * Einzelbildschirm: Ohne Moderator-Ansicht braucht es trotzdem Richtig/Falsch per Maus –
   * sonst kommt „Weiter“ nach der Antwort nicht zurück zum Brett. Die Leiste erscheint nur, solange bewertet werden muss.
   */
  function renderSoloJudge() {
    const cur = game.current;
    const found = engine.currentQuestion;
    if (!cur || !found || cur.phase === 'intro') return null;
    // „Falsch“ erst nach der Auflösung: Leiste bleibt, damit ein anderes Team noch halbe Punkte bekommen kann
    const lateSteal = cur.phase === 'answer' && judgeState(quiz, game)?.stealOpen && !engine.awardsForCurrent().length;
    if (!engine.needsJudging() && !lateSteal) return null;
    const { q } = found;
    const toBoard = h('button', {
      class: 'small-btn', title: 'Esc',
      onclick: async () => {
        const ok = await choose('Zurück zum Brett?', 'Ohne Punkte zurück zum Brett?', [
          { label: 'Abbrechen', value: false },
          { label: 'Ohne Wertung zum Brett', value: true, primary: true },
        ]);
        if (ok) engine.closeQuestion();
      },
    }, '↩ Ohne Wertung zum Brett');
    let box;
    if (cur.phone) {
      const ps = phoneState(quiz, game);
      box = h('div', { class: 'judge-box' },
        ps?.active
          ? h('div', { class: 'row judge-buttons' },
              h('button', { class: 'good', onclick: () => engine.phoneJudge(true), title: 'J' }, '✔ Richtig'),
              h('button', { class: 'danger', onclick: () => engine.phoneJudge(false), title: 'N' }, '✘ Falsch'))
          : h('button', { class: 'primary', onclick: () => engine.phoneFinish() }, '✔ Handy-Antworten auflösen'),
      );
    } else {
      box = renderJudgeBox(q);
    }
    if (!box) return null;
    const answer = cur.phase === 'answer';
    return h('div', { class: `solo-judge${answer ? ' show' : ''}`, 'data-nudge': cur.nudge || '' },
      found.isKids ? renderParentsBox(q) : null,
      box,
      h('div', { class: 'row' },
        h('span', { class: 'muted small grow' }, 'Tasten: J richtig · N falsch · 1–9 Team'),
        toBoard,
      ),
    );
  }

  /**
   * Einzelbildschirm: Knopf „💡 Tipps“ unten links (zeigt, ob es Zusatzhilfe gibt). Aufgeklappt sieht die Moderation
   * alle Zeilen und Notizen, blendet einzeln ein und schreibt Live-Tipps – das Publikum sieht dabei denselben Bildschirm.
   */
  function renderSoloTips() {
    const cur = game.current;
    const found = engine.currentQuestion;
    if (!cur || !found || found.q.type === 'blitz') return null;
    const { q } = found;
    const total = extraLines(q, game).length;
    const shown = Math.min(cur.extra || 0, total);
    const toggle = h('button', {
      class: `solo-tips-toggle${total > shown ? ' pending' : ''}`,
      title: 'Zusatzhilfe und Live-Tipps (nur für die Moderation)',
      onclick: () => { soloTips = !soloTips; update(); if (soloTips) tip.input?.focus(); },
    }, soloTips ? '✕ Tipps schließen' : `💡 Tipps ${shown}/${total}${q.notes ? ' · 📝' : ''}`);
    return h('div', { class: `solo-tips${soloTips ? ' open' : ''}` },
      soloTips
        ? h('div', { class: 'solo-tips-panel' },
            h('p', { class: 'muted small' }, '⚠ Das Publikum sieht diesen Kasten mit.'),
            renderExtraBox(q, cur),
            q.notes ? h('div', { class: 'notes' }, '📝 ', multiline(q.notes)) : null,
          )
        : null,
      toggle,
    );
  }

  function helpOverlay() {
    return h('div', { class: 'help-overlay', onclick: () => hooks.help() },
      h('div', { class: 'help-box' },
        h('h2', {}, 'Tastatur'),
        h('table', {}, KEY_HELP.map(([k, d]) => h('tr', {}, h('th', {}, k), h('td', {}, d)))),
        h('h3', {}, 'Teams'),
        h('p', {}, game.teams.map((t, i) => `${i + 1} = ${t.name}`).join(' · ')),
        h('p', { class: 'muted small' }, 'Klick, Esc oder H schließt die Hilfe.'),
      ),
    );
  }

  function renderModerator() {
    if (!shell) {
      shell = {
        bar: h('header', { class: 'play-bar' }),
        preview: h('div', { class: 'preview' }),
        note: h('p', { class: 'muted small' }),
        panel: h('aside', { class: 'panel' }),
        teams: h('footer', { class: 'teams-bar' }),
        help: h('div'),
      };
      root.replaceChildren(
        h('div', { class: 'play' },
          shell.bar,
          h('div', { class: 'play-main' }, h('div', { class: 'preview-col' }, shell.preview, shell.note), shell.panel),
          shell.teams,
          shell.help,
        ),
      );
    }
    const scroll = shell.panel.scrollTop;
    const prevBlitzList = shell.panel.querySelector('.blitz-items');
    const prevBlitzScroll = prevBlitzList ? prevBlitzList.scrollTop : 0;
    const prevBlitzQid = prevBlitzList?.dataset?.qid || null;
    shell.bar.replaceChildren(
          remote ? h('span', { class: 'remote-badge', title: 'Fernbedienung – das Spiel läuft am Laptop' }, '📲 Tablet') : h('button', { onclick: () => (location.hash = '') }, '← Beenden'),
          h('strong', { class: 'grow' }, quiz.title),
          h('label', { class: 'turn-pick', style: { '--team': engine.turnTeam?.color || '#888' } },
            'An der Reihe: ',
            h('select', { onchange: (e) => engine.setTurn(e.target.value) },
              game.teams.map((t) => h('option', { value: t.id, selected: t.id === game.turnTeamId }, t.name)),
            ),
          ),
          remote ? ''
            : beamerOpen
              ? h('button', { onclick: () => window.studio.toggleBeamerFullscreen(), title: 'F' }, '⛶ Beamer Vollbild')
              : h('button', { class: 'primary', onclick: openBeamer }, '📽 Beamer-Fenster öffnen'),
          h('button', { class: game.showScores ? 'on' : '', onclick: () => engine.toggleScores(), title: 'S' }, '📊 Punktestand'),
          h('button', { class: game.pause ? 'on' : '', onclick: () => engine.togglePause(), title: 'W – Pausen- / Einlass-Screen am Beamer' }, '☕ Pause'),
          h('button', { class: game.intro ? 'on' : '', onclick: () => engine.toggleIntro(), title: 'K' }, '🎬 Intro'),
          h('button', { class: game.finale ? 'on' : '', onclick: () => engine.toggleFinale(), title: 'G' }, '🏆 Siegerehrung'),
          renderTimerButton(),
          renderPhoneButton() || '',
          renderModButton() || '',
          h('label', { class: 'check' },
            h('input', { type: 'checkbox', checked: game.kids, onchange: (e) => engine.setKids(e.target.checked) }),
            ' 🧒 Kinder'),
          remote ? '' : h('button', { onclick: () => hooks.help(), title: 'H' }, '? Hilfe'),
    );
    updateStage(shell.preview);
    shell.note.textContent = remote
      ? 'Vorschau – so sieht es auf dem Beamer aus. Alles, was du hier antippst, passiert am Laptop.'
      : beamerOpen
        ? 'Vorschau – so sieht es auf dem Beamer aus.' +
          (window.studio.platform === 'web' ? ' Beamer-Fenster auf den Beamer ziehen und dort doppelklicken (Vollbild).' : '')
        : 'Beamer-Fenster ist geschlossen.';
    shell.panel.replaceChildren(...renderPanel().filter(Boolean));
    shell.panel.scrollTop = scroll;
    const nextBlitzList = shell.panel.querySelector('.blitz-items');
    if (nextBlitzList) {
      const qid = nextBlitzList.dataset?.qid || null;
      if (prevBlitzQid && qid === prevBlitzQid) nextBlitzList.scrollTop = prevBlitzScroll;
      const curIndex = game.current?.phase === 'running' ? game.current.blitz?.index : -1;
      if (curIndex >= 0 && (lastBlitz.qid !== qid || lastBlitz.index !== curIndex)) {
        const curItem = nextBlitzList.querySelector('li.current');
        if (curItem) {
          const listRect = nextBlitzList.getBoundingClientRect();
          const itemRect = curItem.getBoundingClientRect();
          if (listRect.height > 0) {
            if (itemRect.top < listRect.top) nextBlitzList.scrollTop += itemRect.top - listRect.top;
            else if (itemRect.bottom > listRect.bottom) nextBlitzList.scrollTop += itemRect.bottom - listRect.bottom;
          } else if (typeof curItem.scrollIntoView === 'function') {
            curItem.scrollIntoView({ block: 'nearest' });
          }
        }
      }
      lastBlitz = { qid, index: curIndex };
    } else {
      lastBlitz = { qid: null, index: -1 };
    }
    shell.teams.replaceChildren(...renderTeams());
    shell.help.replaceChildren(showHelp ? helpOverlay() : showModQr ? modOverlay() : '');
  }

  // ---------- ⏱ Timer ----------
  /**
   * In einer Frage startet/stoppt der Knopf den Timer. Am Brett öffnet er einen Regler für die Länge
   * (sekundengenau, gilt für alle Fragen außer der Blitzrunde).
   */
  function renderTimerButton() {
    const secs = turnSecondsOf(game.turnSeconds);
    if (game.current) {
      if (timerMenu) timerMenu = false;
      return h('button', { class: game.timer ? 'on' : '', onclick: () => engine.toggleTimer(), title: 'T – Länge am Brett einstellen' }, `⏱ Timer ${secs} s`);
    }
    const label = h('strong', {}, `${secs} s`);
    const menu = timerMenu
      ? h('div', { class: 'timer-menu' },
          h('div', { class: 'row' }, h('span', { class: 'grow' }, '⏱ Timer-Länge: ', label),
            h('button', { class: 'small-btn', onclick: () => { timerMenu = false; update(); } }, '✕')),
          h('input', {
            type: 'range', min: TIMER_MIN, max: TIMER_MAX, step: 1, value: Math.min(TIMER_MAX, secs), 'aria-label': 'Timer-Länge in Sekunden',
            oninput: (e) => { label.textContent = `${e.target.value} s`; },
            onchange: (e) => engine.setTurnSeconds(Number(e.target.value)),
          }),
          h('div', { class: 'row muted small' }, h('span', { class: 'grow' }, `${TIMER_MIN} s`), h('span', {}, `${TIMER_MAX} s`)),
          h('p', { class: 'muted small' }, 'Gilt für alle Fragen außer der Blitzrunde. Ändern geht nur hier am Brett, nicht während einer Frage.'),
        )
      : null;
    return h('span', { class: 'timer-wrap' },
      h('button', { class: timerMenu ? 'on' : '', onclick: () => { timerMenu = !timerMenu; update(); }, title: 'T – Timer-Länge einstellen' }, `⏱ Timer ${secs} s`),
      menu);
  }

  // ---------- Moderator-Tablet (nur am Laptop) ----------
  function renderModButton() {
    if (remote || window.studio.platform !== 'desktop') return null;
    const n = mod?.clients || 0;
    return h('button', {
      class: n ? 'on' : '', title: 'Moderatoransicht auf dem Tablet (QR-Code nur hier am Laptop)',
      onclick: async () => { showModQr = true; update(); await startModerator(); },
    }, n ? `📲 Tablet ✔${n > 1 ? ` (${n})` : ''}` : '📲 Tablet');
  }

  function modOverlay() {
    const close = () => { showModQr = false; update(); };
    return h('div', { class: 'help-overlay', onclick: (e) => { if (e.target === e.currentTarget) close(); } },
      h('div', { class: 'help-box mod-qr-box' },
        h('h2', {}, '📲 Moderatoransicht auf dem Tablet'),
        mod?.qr
          ? [
              h('img', { class: 'mod-qr', alt: 'Moderator-QR-Code', src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(mod.qr)}` }),
              h('p', { class: 'small mod-url' }, mod.url),
            ]
          : h('p', { class: mod?.error ? 'warn' : 'muted' }, mod?.error || 'Server startet …'),
        h('p', {}, 'Mit dem Tablet scannen. Dort siehst du alles wie hier: Lösungen, Tipps, Richtig/Falsch, Punkte.'),
        h('p', { class: 'muted small' },
          '⚠ Dieser QR-Code ist nur für dich – nicht auf dem Beamer zeigen. Tablet und Laptop müssen im selben WLAN sein. ',
          'Ton und Beamer laufen weiter über den Laptop.'),
        h('p', {}, mod?.clients ? h('strong', { class: 'good' }, `✔ ${mod.clients === 1 ? 'Ein Tablet ist' : `${mod.clients} Tablets sind`} verbunden.`) : h('span', { class: 'muted' }, 'Noch kein Tablet verbunden.')),
        h('div', { class: 'modal-buttons' },
          mod?.url
            ? h('button', {
                onclick: async () => {
                  const ok = await choose(
                    'Neuen Schlüssel erzeugen?',
                    'Der bisherige Moderator-QR-Code wird sofort ungültig und verbundene Tablets werden getrennt.',
                    [
                      { label: 'Abbrechen', value: false },
                      { label: '🔄 Neuer Schlüssel', value: true, danger: true },
                    ],
                  );
                  if (ok) await rotateModerator();
                },
              }, '🔄 Neuer Schlüssel')
            : null,
          h('button', { class: 'primary', onclick: close }, 'Schließen'),
        ),
      ),
    );
  }

  async function openBeamer() {
    const res = await window.studio.openBeamer();
    if (res?.blocked) {
      notify('Das Beamer-Fenster wurde vom Browser blockiert. Bitte Pop-ups für diese Seite erlauben und erneut klicken.', 'error');
      return;
    }
    beamerOpen = true;
    update();
  }

  // ---------- Moderations-Panel ----------
  function renderPanel() {
    const found = engine.currentQuestion;
    if (!found && game.intro) return renderIntroPanel();
    if (!found && game.finale) return renderFinalePanel();
    if (!found) {
      const total = boardLayout(quiz, game).grid.flat().filter(Boolean);
      const done = total.filter((id) => game.played[id]).length;
      const jokersLeft = (game.jokers || []).filter((id) => !game.played[id] && findQuestion(quiz, id));
      return [
        h('h2', {}, 'Spielbrett'),
        game.pause
          ? h('div', { class: 'pause-banner' },
              h('span', {}, '☕ Pausen-Screen ist am Beamer aktiv.'),
              h('button', { class: 'primary', onclick: () => engine.togglePause(false) }, '▶ Pause beenden (W)'))
          : null,
        done === total.length && total.length
          ? h('div', { class: 'finale-call' },
              h('p', {}, '🎉 Alle Felder sind gespielt!'),
              h('button', { class: 'primary big', onclick: () => engine.toggleFinale(true) }, '🏆 Siegerehrung starten'))
          : null,
        engine.turnTeam
          ? h('p', { class: 'turn-line', style: { '--team': engine.turnTeam.color } },
              h('strong', {}, engine.turnTeam.name), ' ist an der Reihe und wählt ein Feld.')
          : null,
        h('p', {}, `${done} von ${total.length} Feldern gespielt.`),
        jokersLeft.length
          ? h('details', { class: 'joker-info' },
              h('summary', {}, `💎 Noch ${jokersLeft.length} ${jokersLeft.length === 1 ? 'Jokerfeld' : 'Jokerfelder'} versteckt`),
              h('p', { class: 'muted small' }, 'Doppelte Punkte bei richtig, halbe Punkte Abzug bei falsch. Nur für dich:'),
              h('ul', { class: 'small' }, jokersLeft.map((id) => {
                const f = findQuestion(quiz, id);
                return h('li', {}, `${f.cat.name} – ${boardLabel(f.q)}`);
              })),
            )
          : null,
        h('p', { class: 'muted' }, 'Feld in der Vorschau anklicken oder mit den Pfeiltasten auswählen und Enter drücken.'),
        renderPhoneInfo(),
        game.log.length ? renderLog() : null,
      ];
    }
    const { cat, q, isKids } = found;
    const cur = game.current;
    return [
      h('div', { class: 'panel-head', style: { '--cat': cat.color } },
        h('span', { class: 'chip' }, cat.name),
        isKids ? h('span', { class: 'chip kids' }, '🧒 Kinderfrage') : null,
        h('span', { class: 'chip' }, `${QUESTION_TYPES[q.type].icon} ${QUESTION_TYPES[q.type].label}`),
        isJoker(game, q.id) ? h('span', { class: 'chip joker' }, '💎 Joker') : null,
        h('span', { class: 'grow' }),
        h('strong', { class: 'pts' }, isJoker(game, q.id) || parentsHelp(game, q) ? `${jokerPoints(game, q)}` : boardLabel(q)),
      ),
      isKids ? renderParentsBox(q) : null,
      q.prompt ? h('p', { class: 'panel-prompt' }, multiline(q.prompt)) : null,
      q.type === 'blitz' ? renderBlitzPanel(q) : renderAnswerBox(q),
      q.type === 'estimate' ? renderGuessBox(q, cur) : null,
      q.type === 'blitz' ? null : renderJudgeBox(q),
      renderPhoneBox(q, cur),
      q.type === 'emoji' || q.type === 'reveal' ? renderHints(q, cur) : null,
      q.type === 'audio' ? renderAudioPanel(q, cur) : null,
      q.type === 'blitz' ? null : renderExtraBox(q, cur),
      q.type === 'blitz' ? null : renderSongBox(q, cur),
      q.notes ? h('div', { class: 'notes' }, '📝 ', multiline(q.notes)) : null,
      renderStepButtons(q, cur),
    ];
  }

  function renderBonusControls(q, cur) {
    if (!cur || !hasBonus(q)) return null;
    if (cur.phase !== 'answer') {
      return h('div', { class: 'row bonus-actions' },
        h('button', { class: 'small-btn', disabled: true, title: 'Erst nach Auflösung der Hauptfrage verfügbar' },
          '📺 Zusatzfrage am Beamer zeigen (erst nach Auflösung)'));
    }
    if (!cur.bonusAsked) {
      return h('div', { class: 'row bonus-actions' },
        h('button', { class: 'primary small-btn', onclick: () => engine.toggleBonus(true), title: 'X – Zusatzfrage am Beamer zeigen' },
          '📺 Auf Beamer zeigen (X)'));
    }
    if (q.bonus.answer && !cur.bonusShown) {
      return h('div', { class: 'row bonus-actions' },
        h('button', { class: 'primary small-btn', onclick: () => engine.next(), title: 'Antwort der Zusatzfrage am Beamer zeigen' },
          '✔ Antwort am Beamer zeigen'),
        h('button', { class: 'small-btn', onclick: () => engine.toggleBonus(false), title: 'X – Zusatzfrage ausblenden' },
          'Ausblenden'));
    }
    return h('div', { class: 'row bonus-actions' },
      h('span', { class: 'bonus-status' }, '✔ Am Beamer sichtbar'),
      h('button', { class: 'small-btn', onclick: () => engine.toggleBonus(false), title: 'X – Zusatzfrage ausblenden' },
        'Ausblenden'));
  }

  /** 📱 Antworten der Teams auf die Zusatzfrage: erkannte sind angekreuzt, beim Auflösen gibt es die Bonuspunkte. */
  function renderBonusPhones(q, cur) {
    const b = cur?.bonusPhone;
    if (!b || !cur.bonusAsked || !game.phones) return null;
    const ids = Object.keys(b.answers).sort((x, y) => b.answers[x].at - b.answers[y].at);
    const missing = game.teams.filter((t) => !b.answers[t.id]);
    return h('div', { class: 'bonus-phones' },
      h('div', { class: 'label' }, '📱 Antworten auf die Zusatzfrage'),
      ids.length
        ? h('div', { class: 'phone-answers-mod' }, ids.map((id) => {
            const t = game.teams.find((x) => x.id === id);
            const a = b.answers[id];
            if (!t) return null;
            const on = b.marked.includes(id);
            const win = (b.winners || []).includes(id);
            return h('button', {
              class: `pick phone-answer${on ? ' on-good' : ''}${win ? ' win' : ''}`, style: { '--team': t.color },
              disabled: b.done, onclick: () => engine.bonusMark(id), title: 'Richtig/falsch umschalten',
            },
              h('span', { class: 'pick-mark' }, win ? '🏆' : on ? '✔' : '○'),
              h('strong', {}, t.name),
              h('span', { class: 'pa-a' }, a.text),
              a.auto ? h('span', { class: 'muted small' }, 'erkannt') : null,
              on || win ? h('span', { class: 'small' }, `+${q.bonus.points}`) : null);
          }))
        : h('p', { class: 'muted small' }, b.done ? 'Keine Antworten eingeloggt.' : '⏳ Noch keine Antworten …'),
      missing.length && !b.done ? h('p', { class: 'muted small' }, `Noch nicht eingeloggt: ${missing.map((t) => t.name).join(', ')}`) : null,
      !b.done
        ? h('p', { class: 'muted small' }, q.bonus.answer
            ? 'Antippen schaltet richtig/falsch um. Mit „Antwort am Beamer zeigen“ bekommen die angekreuzten Teams die Bonuspunkte.'
            : 'Antippen schaltet richtig/falsch um, dann auflösen.')
        : null,
      !b.done && (!q.bonus.answer || cur.bonusShown) && ids.length
        ? h('button', { class: 'primary small-btn', onclick: () => engine.bonusFinish() }, `✔ Auflösen – +${q.bonus.points} für die angekreuzten`)
        : null,
      b.done ? h('button', { class: 'small-btn', onclick: () => engine.bonusReset() }, '↺ Zusatzfrage-Wertung zurücksetzen') : null,
    );
  }

  function renderAnswerBox(q) {
    const cur = game.current;
    return h('div', { class: 'answer-box' },
      h('div', { class: 'label' }, 'Antwort (nur für dich)'),
      q.type === 'choice'
        ? h('ul', { class: 'choice-list' },
            choiceAnswerItems(q.choice).map((item) =>
              h('li', { class: item.correct ? 'right' : 'muted' },
                `${item.correct ? '✔' : '✘'} ${item.letter}: ${item.text}`)))
        : null,
      h('div', { class: 'answer-main' }, multiline(answerText(q) || '—')),
      q.reference ? h('div', { class: 'muted' }, q.reference) : null,
      q.bonus?.points
        ? h('div', { class: 'bonus' }, `Bonusfrage +${q.bonus.points}: `, multiline(q.bonus.question),
            q.bonus.answer ? h('div', {}, '→ ', multiline(q.bonus.answer)) : null,
            renderBonusControls(q, cur),
            renderBonusPhones(q, cur))
        : null,
    );
  }

  /** Kinderfrage: Eltern dürfen mitraten – dafür nur 75 % der Punkte. */
  function renderParentsBox(q) {
    const on = parentsHelp(game, q);
    const locked = engine.awardsForCurrent().length > 0;
    return h('label', { class: 'parents-toggle', title: locked ? 'Es sind schon Punkte gebucht.' : '' },
      h('input', { type: 'checkbox', checked: on, disabled: locked, onchange: (e) => engine.setParents(e.target.checked) }),
      ` 👪 Eltern raten mit – nur ${basePoints({ current: { parents: true, qid: q.id } }, q)} statt ${q.points} Punkte (75 %)`);
  }

  // ---------- Richtig / Falsch ----------
  function renderJudgeBox(q) {
    const st = judgeState(quiz, game);
    if (!st) return null;
    const cur = game.current;
    const turn = engine.turnTeam;
    const teamName = (id) => game.teams.find((t) => t.id === id)?.name || '?';
    const pickButtons = (teams, pts) =>
      h('div', { class: 'pick-teams' },
        teams.map((t) => {
          const on = st.others.includes(t.id);
          const key = game.teams.indexOf(t) + 1;
          return h('button', {
            class: `pick${on ? ' on-good' : ''}`, style: { '--team': t.color },
            onclick: () => engine.toggleTeamCorrect(t.id), title: `Taste ${key}`,
          }, h('span', { class: 'pick-mark' }, on ? '✔' : '○'), ` ${t.name}`, h('span', { class: 'muted small' }, ` +${pts}`));
        }),
      );
    const reset = h('button', { class: 'small-btn', onclick: () => engine.resetJudging() }, '↺ Bewertung zurücksetzen');

    let body;
    if (st.mode === 'all') {
      if (cur.phase === 'intro') {
        body = [h('p', { class: 'muted' }, '👥 Alle Teams antworten. Zuerst die Frage zeigen.')];
      } else if (st.picking) {
        body = [
          h('div', { class: 'judge-title' }, `👥 Welche Teams haben richtig? (je +${basePoints(game, q)})`),
          pickButtons(game.teams, basePoints(game, q)),
          h('p', { class: 'muted small' }, 'Dann unten „Fertig – Antwort zeigen“.'),
        ];
      } else {
        body = [
          h('div', { class: 'judge-title' }, st.others.length ? `✔ Richtig: ${st.others.map(teamName).join(', ')}` : '✘ Kein Team hatte recht.'),
          cur.judge ? reset : null,
        ];
      }
    } else if (!st.first) {
      body = [
        h('div', { class: 'judge-title' },
          turn ? h('span', { class: 'team-dot', style: { background: turn.color } }) : null,
          turn
            ? isJoker(game, q.id)
              ? `💎 ${turn.name} spielt den Joker – richtig +${jokerPoints(game, q)}, falsch −${jokerPenalty(game, q)}`
              : `${turn.name} ist dran – ${jokerPoints(game, q)} Punkte${choiceEarly(q, cur) ? ` (jetzt schon richtig: +${CHOICE_EARLY_BONUS} extra)` : ''}`
            : 'Kein Team ausgewählt'),
        h('div', { class: 'row judge-buttons' },
          h('button', { class: 'good', onclick: () => engine.judge(true), title: 'J' }, '✔ Richtig'),
          h('button', { class: 'danger', onclick: () => engine.judge(false), title: 'N' }, '✘ Falsch'),
        ),
        q.othersCanAnswer ? h('p', { class: 'muted small' }, `Bei falsch dürfen die anderen Teams antworten (+${halfPoints(basePoints(game, q))}).`) : null,
      ];
    } else if (st.stealOpen) {
      body = [
        h('div', { class: 'judge-title bad' },
          `✘ ${turn?.name || ''} falsch${jokerPenalty(game, q) ? ` (Joker: −${jokerPenalty(game, q)})` : ''} – andere Teams dürfen antworten`),
        pickButtons(game.teams.filter((t) => t.id !== game.turnTeamId), halfPoints(basePoints(game, q))),
        h('p', { class: 'muted small' }, cur.phase === 'answer'
          ? 'Hatte ein anderes Team recht? Dann antippen. Wusste es keiner: einfach „Weiter“ – ohne Punkte zurück zum Brett.'
          : 'Wer hat richtig geantwortet? Dann unten „Fertig – Antwort zeigen“.'),
        reset,
      ];
    } else {
      const stolen = st.others.length ? ` · halbe Punkte: ${st.others.map(teamName).join(', ')}` : '';
      body = [
        h('div', { class: `judge-title ${st.first === 'correct' ? 'good' : 'bad'}` },
          st.first === 'correct'
            ? `✔ Richtig – ${turn?.name || ''} +${jokerPoints(game, q)}`
            : `✘ Falsch${jokerPenalty(game, q) ? ` (Joker: −${jokerPenalty(game, q)})` : ''}${stolen}`),
        reset,
      ];
    }
    const open = cur.phase === 'answer' && engine.needsJudging();
    return h('div', { class: `judge-box${open ? ' needs-judging' : ''}`, 'data-nudge': open ? cur.nudge || '' : '' },
      open ? h('div', { class: 'judge-warn' }, '⚠ Erst bewerten – „Weiter“ geht sonst nicht zurück zum Brett.') : null,
      ...body.filter(Boolean));
  }

  // ---------- Handys ----------
  const connected = () => game.teams.reduce((n, t) => n + (phone?.clients?.[t.id] || 0), 0);

  function renderPhoneButton() {
    if (game.phones) {
      return h('button', { class: game.showJoin ? 'on' : '', onclick: () => engine.toggleJoin(), title: 'Q – QR-Code auf dem Beamer' },
        `📱 Handys (${connected()})`);
    }
    if (window.studio.platform !== 'desktop') return null;
    return h('button', {
      title: 'Teams spielen mit dem Handy mit (Buzzer / Antworten eintippen)',
      onclick: async () => { engine.setPhones(true); await startPhones(); engine.toggleJoin(true); },
    }, '📱 Handys an');
  }

  function renderPhoneInfo() {
    if (!game.phones) return null;
    const c = phone?.clients || {};
    const devices = Array.isArray(phone?.devices) ? phone.devices : [];
    const locked = phone?.teamLock !== false;
    const teamById = (id) => game.teams.find((t) => t.id === id) || null;
    return h('div', { class: 'phone-info' },
      h('h3', {}, '📱 Handys'),
      phone?.url ? h('p', {}, 'Adresse: ', h('strong', {}, phone.url)) : h('p', { class: 'warn' }, phone?.error || 'Handy-Server startet …'),
      h('ul', { class: 'small phone-teams' },
        game.teams.map((t) => h('li', { class: isPinged(t.id) ? 'ping' : '', style: { '--team': t.color } },
          h('span', { class: 'team-dot', style: { background: t.color } }),
          ` ${t.name}: `, c[t.id] ? h('strong', {}, `${c[t.id]} Handy${c[t.id] > 1 ? 's' : ''}`) : h('span', { class: 'muted' }, 'noch keins'),
          isPinged(t.id) ? h('span', { class: 'ping-tag' }, ' 🔔 Test!') : null)),
      ),
      h('div', { class: 'row' },
        h('button', { class: game.showJoin ? 'on' : 'primary', onclick: () => engine.toggleJoin() },
          game.showJoin ? 'QR-Code ausblenden (Q)' : '📱 QR-Code auf dem Beamer zeigen (Q)'),
        h('button', {
          class: locked ? 'on' : '',
          title: 'Verhindert versehentliches oder eigenmächtiges Wechseln des Teams am Handy',
          onclick: async () => {
            const res = await window.studio.setPhoneTeamLock?.(!locked);
            if (phone && typeof res?.teamLock === 'boolean') phone.teamLock = res.teamLock;
            update();
          },
        }, locked ? '🔒 Team-Wechsel gesperrt' : '🔓 Team-Wechsel frei'),
        h('button', {
          class: game.phonePick ? 'on' : '',
          title: 'Das Team, das an der Reihe ist, sucht Kategorie und Punkte selbst am Handy aus',
          onclick: () => engine.setPhonePick(!game.phonePick),
        }, game.phonePick ? '🎯 Team wählt am Handy: an' : '🎯 Team wählt am Handy: aus'),
        h('button', {
          class: game.turnFirst ? 'on' : '',
          title: 'Grundeinstellung: Das Team, das gewählt hat, antwortet zuerst am Handy; der ⏱ Timer läuft von selbst. Pro Frage lässt sich die Antwortart trotzdem umstellen (gilt ab der nächsten Frage).',
          onclick: () => engine.setTurnFirst(!game.turnFirst),
        }, game.turnFirst ? '⏳ Wählendes Team zuerst: an' : '⏳ Wählendes Team zuerst: aus'),
        h('button', {
          onclick: async () => {
            const ok = await choose('Handys ausschalten?', 'Handys für die nächsten Fragen ausschalten?', [
              { label: 'Abbrechen', value: false },
              { label: 'Handys aus', value: true, danger: true },
            ]);
            if (ok) engine.setPhones(false);
          },
        }, 'Handys aus'),
      ),
      devices.length
        ? h('div', { class: 'phone-devices' },
            h('div', { class: 'label' }, `Verbundene Handys (${devices.length})`),
            h('ul', { class: 'phone-device-list' },
              devices.map((d) => {
                const t = teamById(d.teamId);
                return h('li', { class: d.online ? '' : 'offline' },
                  h('span', { class: 'dev-badge' }, `#${d.num}`),
                  h('span', { class: 'team-dot', style: { background: t?.color || '#666' } }),
                  h('span', { class: 'dev-team grow' }, t ? t.name : 'Noch kein Team', d.online ? '' : ' (getrennt)'),
                  h('select', {
                    'aria-label': `Gerät #${d.num} verschieben`,
                    onchange: async (e) => {
                      const res = await window.studio.movePhoneClient?.(d.id, e.target.value);
                      if (res && !res.ok) notify(res.error || 'Verschieben fehlgeschlagen.', 'error');
                    },
                  },
                    h('option', { value: '', selected: !d.teamId }, '↺ Neu wählen lassen'),
                    game.teams.map((tm) => h('option', { value: tm.id, selected: tm.id === d.teamId }, tm.name)),
                  ),
                );
              }),
            ),
          )
        : null,
      h('p', { class: 'muted small' },
        'Laptop und Handys müssen im selben WLAN sein. Fragt der Mac beim ersten Mal nach eingehenden Verbindungen, auf „Erlauben“ klicken.'),
    );
  }

  /** Buzzer-Reihenfolge bzw. eingeloggte Antworten der offenen Frage. */
  function renderPhoneBox(q, cur) {
    if (!game.phones || q.type === 'blitz') return null;
    const ps = phoneState(quiz, game);
    const p = cur.phone;
    const locked = phoneTouched(p);
    const modeNow = phoneModeKey(p);
    const modes = [['turnFirst', '⏳ Wählendes Team zuerst'], ['buzzer', '🔔 Buzzer'], ['input', '✍ Erste richtige'], ['inputAll', '✍ Jede richtige'], ['off', 'Ohne Handys']]
      .filter(([m]) => m !== 'turnFirst' || (turnFirstAllowed(engine.currentQuestion) && engine.turnTeam));
    const switcher = h('div', { class: 'phone-modes' },
      modes.map(([m, label]) =>
        h('button', { class: modeNow === m ? 'on' : '', disabled: locked && modeNow !== m, onclick: () => engine.setPhoneMode(m) }, label)),
    );
    if (!ps) {
      return h('div', { class: 'judge-box phone-box' }, h('div', { class: 'label' }, '📱 Handys'), switcher,
        h('p', { class: 'muted small' }, 'Bei dieser Frage antworten die Teams ohne Handy.'));
    }
    const team = (id) => game.teams.find((t) => t.id === id);
    const unit = q.type === 'audio' ? 'Ausschnitt' : 'Hinweis';
    const result = ps.done
      ? h('div', { class: `judge-title ${ps.winners.length ? 'good' : 'bad'}` },
          ps.winners.length ? `✔ Punkte für ${ps.winners.map((id) => team(id)?.name).join(', ')}` : '✘ Kein Team hatte recht.')
      : null;
    let body;
    if (ps.first) {
      // ⏳ Wählendes Team zuerst: nur dessen Antwort, Richtig/Falsch durch die Moderation
      const t = team(ps.first);
      const a = ps.firstAnswer;
      const on = a && (ps.marked.includes(ps.first) || a.second?.auto);
      body = [
        h('p', { class: 'muted small' }, ps.rule),
        a
          ? h('div', { class: 'phone-answers-mod' },
              h('div', { class: `pick phone-answer${on ? ' on-good' : ''}`, style: { '--team': t?.color } },
                h('span', { class: 'pick-mark' }, on ? '✔' : '○'),
                h('strong', {}, t?.name || ''),
                h('span', { class: 'pa-a' }, a.text),
                a.second ? h('span', { class: 'small' }, `2. Versuch: ${a.second.text} ${a.second.auto ? '✔' : '✘'}`) : null,
                h('span', { class: 'muted small' }, a.auto || a.second?.auto ? 'erkannt' : 'nicht erkannt – bitte prüfen')))
          : h('p', { class: 'muted' }, cur.phase === 'intro'
            ? `⏳ ${t?.name || 'Das Team'} antwortet zuerst am Handy, sobald die Frage gezeigt wird.`
            : ps.closed ? `⏱ Zeit um – ${t?.name || 'das Team'} hat nichts abgegeben.` : `⏳ Warte auf die Antwort von ${t?.name || 'dem Team'} …`),
        cur.phase === 'question'
          ? h('div', { class: 'row judge-buttons' },
              a ? h('button', { class: 'good', onclick: () => engine.firstJudge(true), title: 'J' }, `✔ Richtig – auflösen`) : null,
              h('button', { class: 'danger', onclick: () => engine.firstJudge(false), title: 'N' }, '✘ Falsch – alle anderen dürfen'))
          : null,
      ];
    } else if (ps.mode === 'buzzer') {
      const buzzes = p.buzzes;
      const base = buzzes[0]?.at; // Abstände ab dem ersten Buzzer
      body = [
        h('p', { class: 'muted small' }, ps.rule),
        buzzes.length
          ? h('ol', { class: 'phone-list' }, buzzes.map((b) => {
              const t = team(b.teamId);
              if (!t) return null;
              const cls = [ps.wrong.includes(b.teamId) && 'wrong', ps.active === b.teamId && 'active', ps.winners.includes(b.teamId) && 'win'].filter(Boolean).join(' ');
              return h('li', { class: cls, style: { '--team': t.color } },
                h('span', { class: 'team-dot', style: { background: t.color } }), ` ${t.name}`,
                h('span', { class: 'muted small' }, b.at === base ? '  zuerst' : `  +${((b.at - base) / 1000).toFixed(2)} s`),
                ps.active === b.teamId ? h('strong', {}, '  ← antwortet') : null);
            }))
          : h('p', { class: 'muted' }, cur.phase === 'intro' ? 'Die Buzzer werden frei, sobald die Frage gezeigt wird.' : '⏳ Warte auf den ersten Buzzer …'),
        ps.active
          ? h('div', { class: 'row judge-buttons' },
              h('button', { class: 'good', onclick: () => engine.phoneJudge(true), title: 'J' }, `✔ Richtig +${jokerPoints(game, q) + (choiceEarly(q, cur) ? CHOICE_EARLY_BONUS : 0)}`),
              h('button', { class: 'danger', onclick: () => engine.phoneJudge(false), title: 'N' },
                `✘ Falsch${jokerPenalty(game, q) ? ` −${jokerPenalty(game, q)}` : ''}`))
          : null,
        result,
      ];
    } else {
      const missing = game.teams.filter((t) => !p.answers[t.id] && t.id !== ps.firstWrong);
      body = [
        h('p', { class: 'muted small' }, ps.rule),
        ps.firstWrong
          ? h('p', { class: 'muted small' }, `✘ ${team(ps.firstWrong)?.name || 'Das wählende Team'} lag falsch – jetzt die anderen. `,
              !ps.done && cur.phase === 'question' ? h('button', { class: 'small-btn', onclick: () => engine.firstUndo() }, '↺ Doch nicht falsch') : null)
          : null,
        ps.order.length
          ? h('div', { class: 'phone-answers-mod' }, ps.order.filter((id) => id !== ps.firstWrong).map((id, i) => {
              const t = team(id);
              const a = p.answers[id];
              if (!t || !a) return null;
              const on = ps.marked.includes(id);
              const win = ps.winners.includes(id);
              return h('button', {
                class: `pick phone-answer${on ? ' on-good' : ''}${win ? ' win' : ''}`, style: { '--team': t.color },
                disabled: ps.done, onclick: () => engine.phoneMark(id), title: `Richtig/falsch umschalten – Taste ${game.teams.indexOf(t) + 1}`,
              },
                h('span', { class: 'pick-mark' }, win ? '🏆' : on ? '✔' : '○'),
                h('span', { class: 'muted' }, `${i + 1}.`),
                h('strong', {}, t.name),
                h('span', { class: 'pa-a' }, a.text),
                a.second ? h('span', { class: 'small' }, `2. Versuch: ${a.second.text} ${a.second.auto ? '✔' : '✘'}`) : null,
                h('span', { class: 'muted small' }, `${q.type === 'choice' ? (isEarlyChoiceAnswer(q, a) ? `ohne Möglichkeiten +${CHOICE_EARLY_BONUS}` : 'mit Möglichkeiten') : a.after ? `nach ${unit} ${a.after}` : 'sofort'}${a.auto ? ' · erkannt' : ''}`),
                on || win || a.second?.auto ? h('span', { class: 'small' }, `+${phoneAnswerPoints(quiz, game, id)}`) : null);
            }))
          : h('p', { class: 'muted' }, cur.phase === 'intro' ? 'Einloggen geht, sobald die Frage gezeigt wird.' : '⏳ Noch keine Antworten …'),
        missing.length && !ps.done ? h('p', { class: 'muted small' }, `Noch nicht eingeloggt: ${missing.map((t) => t.name).join(', ')}`) : null,
        !ps.done && ps.order.length
          ? h('button', { class: 'primary', onclick: () => engine.phoneFinish() },
              q.type === 'estimate' && !ps.marked.length ? '🎯 Auflösen – nächster Tipp gewinnt' : '✔ Auflösen – Punkte vergeben')
          : null,
        !ps.done && ps.order.length ? h('p', { class: 'muted small' }, 'Passende Antworten sind schon angekreuzt („erkannt“) – bitte prüfen. Antippen (oder Taste 1–9) schaltet richtig/falsch um, dann auflösen.') : null,
        result,
      ];
    }
    return h('div', { class: 'judge-box phone-box' },
      h('div', { class: 'label' }, ps.first ? '⏳ Wählendes Team zuerst' : ps.mode === 'buzzer' ? '🔔 Handy-Buzzer' : '✍ Antworten von den Handys'),
      switcher,
      ...body.filter(Boolean),
      ps.done ? h('button', { class: 'small-btn', onclick: () => engine.phoneReset() }, '↺ Bewertung zurücksetzen') : null,
    );
  }

  /** Schätzfrage: Tipps der Teams eintragen; nach der Auflösung zeigt der Beamer den Zahlenstrahl. */
  function renderGuessBox(q, cur) {
    const target = estimateValue(q);
    const g = cur.guesses || {};
    const best = new Set(closestTeams(q, g));
    const st = judgeState(quiz, game);
    const fmt = (v) => v.toLocaleString('de-DE');
    return h('div', { class: 'guess-box' },
      h('div', { class: 'label' }, `🔢 Tipps der Teams${target == null ? '' : ` · Lösung: ${fmt(target)}`}`),
      target == null ? h('div', { class: 'warn' }, '⚠ Keine Lösung als Zahl – im Editor „Lösung als Zahl“ eintragen, sonst gibt es keinen Zahlenstrahl.') : null,
      h('div', { class: 'guess-grid' },
        game.teams.map((t) => {
          const val = guessDrafts.values.has(t.id) ? guessDrafts.values.get(t.id) : Number.isFinite(g[t.id]) ? String(g[t.id]) : '';
          const commit = (el) => {
            if (rendering) return;
            const raw = el.value.trim();
            guessDrafts.values.delete(t.id);
            engine.setGuess(t.id, raw === '' ? null : raw);
          };
          return h('label', { class: `guess-row${best.has(t.id) ? ' best' : ''}`, style: { '--team': t.color } },
            h('span', { class: 'team-dot', style: { background: t.color } }),
            h('span', { class: 'guess-team' }, t.name),
            h('input', {
              type: 'text', inputmode: 'decimal', placeholder: 'Tipp', value: val, 'data-guess-team': t.id,
              oninput: (e) => {
                guessDrafts.qid = cur.qid;
                guessDrafts.values.set(t.id, e.target.value);
              },
              onchange: (e) => commit(e.target),
              onblur: (e) => { if (!rendering && guessDrafts.values.has(t.id)) commit(e.target); },
              onkeydown: (e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commit(e.target);
                  e.target.blur();
                }
              },
            }),
            target != null && Number.isFinite(g[t.id])
              ? h('span', { class: 'muted small' }, best.has(t.id) ? '🎯 am nächsten' : `${fmt(Math.abs(g[t.id] - target))} daneben`)
              : null,
          );
        }),
      ),
      st?.picking && best.size
        ? h('button', { class: 'primary', onclick: () => engine.pickClosest() }, '🎯 Nächsten Tipp als richtig markieren')
        : null,
      h('p', { class: 'muted small' },
        'Die Zahlen sieht das Publikum erst bei der Auflösung. Kreuzt du kein Team an, bekommt der nächste Tipp automatisch die Punkte.'),
    );
  }

  function renderIntroPanel() {
    const slides = introSlides(quiz, game);
    const step = Math.min(game.intro.step, slides.length - 1);
    const title = (s) => s.kind === 'title' ? `Titel: ${quiz.title}` : s.kind === 'cat' ? s.cat.name : s.kind === 'kids' ? '🧒 Kinderfragen' : '💎 Jokerfelder';
    const next = slides[step + 1];
    return [
      h('h2', {}, '🎬 Kategorien-Intro'),
      h('p', { class: 'muted' }, 'Stell die Kategorien vor – der Satz steht groß auf dem Beamer. Leertaste/Klicker = weiter.'),
      h('ol', { class: 'intro-list' },
        slides.map((s, i) => h('li', {
          class: i === step ? 'current' : i < step ? 'done' : '',
          style: s.kind === 'cat' ? { '--cat': s.cat.color } : null,
        }, title(s), s.kind === 'cat' ? h('span', { class: 'muted small' }, categoryDescription(s.cat)) : null)),
      ),
      h('div', { class: 'step-buttons' },
        h('button', { onclick: () => engine.introStep(-1), disabled: step === 0 }, '◀ Zurück'),
        h('button', { class: 'primary grow', onclick: () => engine.introStep(1) },
          next ? `Weiter: ${title(next)}  ▶` : 'Los geht\'s – zum Brett  ▶'),
        h('button', { onclick: () => engine.toggleIntro(false), title: 'Esc' }, '⌂ Brett'),
      ),
    ];
  }

  function renderFinalePanel() {
    const list = ranking(game);
    const n = list.length;
    const step = game.finale.step;
    return [
      h('h2', {}, '🏆 Siegerehrung'),
      h('p', { class: 'muted' }, step >= n ? 'Alle Plätze sind aufgedeckt.' : `Aufgedeckt: ${step} von ${n}. Die Plätze kommen von hinten nach vorn.`),
      h('ol', { class: 'finale-list' },
        list.map((e, i) => h('li', { class: i >= n - step ? 'shown' : '' },
          h('span', { class: 'team-dot', style: { background: e.team.color } }), ` ${e.rank}. ${e.team.name} – ${e.score}`)),
      ),
      h('div', { class: 'step-buttons' },
        h('button', { onclick: () => engine.finaleStep(-1), disabled: step === 0 }, '◀ Zurück'),
        h('button', { class: 'primary grow', onclick: () => engine.finaleStep(1), disabled: step >= n },
          step >= n ? 'Fertig 🎉' : step === n - 1 ? '🥁 Sieger aufdecken  ▶' : `Platz ${list[n - 1 - step].rank} aufdecken  ▶`),
        h('button', { onclick: () => engine.toggleFinale(false), title: 'Esc' }, '⌂ Brett'),
      ),
    ];
  }

  function renderHints(q, cur) {
    const shown = cur.phase === 'answer' ? q.hints.length : cur.phase === 'intro' ? 0 : cur.step;
    return h('ol', { class: 'hint-steps' },
      q.hints.map((t, i) => h('li', { class: i < shown ? 'shown' : '' }, t)),
    );
  }

  function renderAudioPanel(q, cur) {
    const clips = audioClips(q);
    if (!q.audio?.file) return h('div', { class: 'warn' }, '⚠ Für diese Frage ist keine Audiodatei hinterlegt.');
    return h('div', { class: 'audio-panel' },
      h('div', { class: 'stage-buttons' },
        clips.map((c, i) =>
          h('button', { class: i <= cur.audioStage ? 'on' : '', onclick: () => engine.playAudioStage(i) },
            `▶ ${i + 1}: ${c.own ? `ab ${formatTime(c.start)}, ` : ''}${String(c.seconds).replace('.', ',')} s`),
        ),
      ),
      h('div', { class: 'row' },
        h('button', { onclick: () => engine.replayAudio(), title: 'P' }, '↻ Wiederholen'),
        h('button', { onclick: () => engine.stopAudio() }, '■ Stopp'),
      ),
    );
  }

  /** Zusatzhilfe: Zeilen, die nur bei Bedarf eingeblendet werden (z. B. Liedanfang für Kinder). */
  /**
   * Zusatzhilfe für die Moderation: alle Zeilen immer sichtbar, einzeln einblenden,
   * live ändern und neue Tipps dazuschreiben (gehen gleich auf den Beamer).
   */
  function renderExtraBox(q, cur) {
    const lines = extraLines(q, game);
    const shown = Math.min(cur.extra || 0, lines.length);
    if (tip.qid !== q.id) Object.assign(tip, { qid: q.id, editing: -1, input: tipInput(), edit: null });
    const startEdit = (i) => {
      tip.editing = i;
      tip.edit = h('input', {
        type: 'text', value: lines[i], class: 'grow',
        onkeydown: (e) => {
          if (e.key === 'Enter') finishEdit(true);
          if (e.key === 'Escape') { e.stopPropagation(); finishEdit(false); }
        },
      });
      update();
      tip.edit.focus();
      tip.edit.select();
    };
    const finishEdit = (save) => {
      const i = tip.editing;
      const text = tip.edit?.value;
      tip.editing = -1;
      tip.edit = null;
      if (save) engine.editExtraHint(i, text);
      else update();
    };
    const add = (show) => {
      const text = tip.input.value.trim();
      if (!text) return tip.input.focus();
      tip.input.value = '';
      engine.addExtraHint(text, { show });
    };
    tip.input.onkeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); add(!e.shiftKey); }
    };
    return h('div', { class: 'extra-box' },
      h('div', { class: 'label' }, `💡 Zusatzhilfe – nur bei Bedarf (${shown}/${lines.length})`),
      lines.length
        ? h('ol', { class: 'hint-steps extra-lines-edit' },
            lines.map((t, i) =>
              h('li', { class: i < shown ? 'shown' : '' },
                tip.editing === i
                  ? h('span', { class: 'row' }, tip.edit,
                      h('button', { class: 'small-btn', onclick: () => finishEdit(true) }, '✔'),
                      h('button', { class: 'small-btn', onclick: () => finishEdit(false) }, '✕'))
                  : h('span', { class: 'row' },
                      h('span', { class: 'grow' }, t),
                      h('button', { class: 'icon edit-line', title: 'Ändern (leer = löschen)', onclick: () => startEdit(i) }, '✎')),
              ),
            ),
          )
        : h('p', { class: 'muted small' }, 'Keine vorbereitet – du kannst unten live einen Tipp dazuschreiben.'),
      lines.length
        ? h('div', { class: 'row' },
            h('button', { class: 'primary', disabled: shown >= lines.length, onclick: () => engine.showExtra(1), title: 'E' },
              shown ? '＋ Nächste Zeile einblenden' : '💡 Erste Zeile einblenden'),
            h('button', { disabled: !shown, onclick: () => engine.showExtra(-1), title: 'Umschalt+E' }, '− Ausblenden'),
          )
        : null,
      h('div', { class: 'row live-tip' },
        tip.input,
        h('button', { class: 'primary', onclick: () => add(true), title: 'Enter' }, '✚ Zeigen'),
        h('button', { onclick: () => add(false), title: 'Umschalt+Enter: erst vormerken' }, 'Vormerken'),
      ),
      engine.extraChanged(q)
        ? h('div', { class: 'row' },
            h('span', { class: 'muted small grow' }, 'Live geändert – gilt für dieses Spiel.'),
            h('button', { class: 'small-btn', onclick: () => engine.saveExtraToQuiz().catch((err) => notify(`Speichern fehlgeschlagen: ${err.message}`, 'error')) },
              '💾 Auch im Quiz speichern'),
          )
        : null,
    );
  }

  /** Lied zur Auflösung: ganze Audiodatei abspielen und/oder Link (z. B. YouTube) öffnen. */
  function renderSongBox(q, cur) {
    const file = songFile(q);
    const clip = songClip(q);
    const url = songUrl(q);
    if (!file && !url) return null;
    return h('div', { class: 'song-box' },
      h('div', { class: 'label' }, '♫ Lied zur Auflösung'),
      h('div', { class: 'row' },
        file
          ? cur.audioFull
            ? h('button', { class: 'full-song on', onclick: () => engine.stopAudio(), title: 'L' }, '■ Lied stoppen')
            : clip.start || clip.seconds
              ? [
                  h('button', { class: 'full-song', onclick: () => engine.playFullSong(), title: 'L' },
                    `♫ Lied abspielen (ab ${formatTime(clip.start)}${clip.seconds ? `, ${clip.seconds} s` : ''})`),
                  h('button', { onclick: () => engine.playFullSong(true) }, 'Ganz von vorn'),
                ]
              : h('button', { class: 'full-song', onclick: () => engine.playFullSong(), title: 'L' }, '♫ Ganzes Lied abspielen')
          : null,
        url
          ? h('button', { onclick: () => { engine.stopAudio(); window.studio.openExternal(url); }, title: url },
              /youtu\.?be/i.test(url) ? '▶ YouTube-Video öffnen' : '🔗 Link öffnen')
          : null,
      ),
    );
  }

  function renderBlitzPanel(q) {
    const cur = game.current;
    const b = cur.blitz;
    const items = blitzRoundItems(quiz, q, b.start);
    const stack = usesBlitzStack(quiz, q);
    return h('div', { class: 'blitz-panel' },
      h('div', { class: 'row' },
        h('label', {}, 'Team: ',
          h('select', { disabled: cur.phase === 'answer', onchange: (e) => engine.blitzSetTeam(e.target.value || null) },
            h('option', { value: '' }, '– wählen –'),
            game.teams.map((t) => h('option', { value: t.id, selected: b.teamId === t.id }, t.name)),
          ),
        ),
        h('span', { class: 'muted' }, `${b.seconds} s · ${q.blitz?.pointsPerCorrect || 0} Punkte pro richtiger Antwort`),
        stack ? h('span', { class: 'muted small' }, `Blitz-Stapel: ab Frage ${(b.start || 0) + 1} von ${items.length}`) : null,
      ),
      cur.phase === 'running'
        ? h('div', { class: 'row big-buttons' },
            h('button', { class: 'good', onclick: () => engine.blitzCorrect() }, '✔ Richtig (Enter)'),
            h('button', { onclick: () => engine.blitzSkip() }, '✗ Weiter (N)'),
            h('button', { class: 'danger', onclick: () => engine.blitzStop() }, '■ Stopp'),
          )
        : null,
      cur.phase === 'result' || cur.phase === 'answer'
        ? h('div', { class: 'row' },
            h('strong', {}, `${b.correct} richtig = ${currentPoints(quiz, game)} Punkte`),
            cur.phase === 'result' ? h('button', { onclick: () => engine.blitzAdjust(-1) }, '−1') : null,
            cur.phase === 'result' ? h('button', { onclick: () => engine.blitzAdjust(1) }, '+1') : null,
            cur.phase === 'answer' && engine.awardsForCurrent().length ? h('span', { class: 'muted small' }, '✔ Gebucht') : null,
          )
        : null,
      items.length
        ? h('ol', { class: 'blitz-items', 'data-qid': q.id },
            items.map((it, i) =>
              h('li', {
                class: [
                  cur.phase === 'running' && i === b.index ? 'current' : '',
                  b.results[i] === true ? 'ok' : b.results[i] === false ? 'skip' : '',
                ].join(' '),
              }, h('span', {}, it.q), h('span', { class: 'muted' }, ` → ${it.a}`)),
            ),
          )
        : h('div', { class: 'warn' }, '⚠ Für diese Blitzrunde sind keine Fragen hinterlegt – du stellst sie frei.'),
    );
  }

  function nextLabel(q, cur) {
    if (q.type === 'blitz') {
      return { intro: '„Bereit?“ zeigen', ready: '▶ Countdown starten', running: '✔ Richtig', result: 'Ergebnis übernehmen', answer: 'Zurück zum Brett' }[cur.phase];
    }
    if (cur.phase === 'intro') return 'Frage zeigen';
    if (cur.phase === 'answer') {
      if (hasBonus(q) && cur.bonusAsked && q.bonus.answer && !cur.bonusShown) return 'Zusatzfrage auflösen';
      const src = questionSource(q);
      if (src.any && !cur.sourceSeen) return src.sheet ? '🎼 Noten zeigen' : '📖 Bibelstelle zeigen';
      if (cur.source && (cur.sourcePage || 0) < src.groups - 1) return '🎼 Nächste Notenseiten';
      return engine.needsJudging() ? 'Erst Richtig / Falsch wählen' : 'Zurück zum Brett';
    }
    if (judgeState(quiz, game)?.picking && !stepsLeft(q, cur)) return 'Fertig – Antwort zeigen';
    const reveal = cur.phone?.mode === 'input' && !cur.phone.done ? 'Auflösen – Punkte vergeben' : 'Antwort zeigen';
    if (q.type === 'audio') {
      const stages = q.audio?.stages || [];
      if (q.audio?.file && cur.audioStage < stages.length - 1) {
        return `▶ Ausschnitt ${cur.audioStage + 2} abspielen (${String(stages[cur.audioStage + 1]).replace('.', ',')} s)`;
      }
      return reveal;
    }
    const n = stepCount(q);
    if (q.type === 'choice' && cur.step < n) return 'Möglichkeiten zeigen';
    if (cur.step < n) return `Hinweis ${cur.step + 1} von ${n} zeigen`;
    return reveal;
  }

  function renderStepButtons(q, cur) {
    const src = questionSource(q);
    const showBibleContext = cur.phase === 'answer' && cur.source && src.passage;
    const before = cur.sourceBefore || 0;
    const after = cur.sourceAfter || 0;
    return h('div', { class: 'step-wrap' },
      showBibleContext
        ? h('div', { class: 'row source-context-bar' },
            h('span', { class: 'muted small' }, '📖 Kontext:'),
            h('button', { class: 'small-btn', disabled: before >= 5, onclick: () => engine.expandSource(1, 0) },
              before ? `▲ Vers davor (+${before})` : '▲ Vers davor'),
            h('button', { class: 'small-btn', disabled: after >= 5, onclick: () => engine.expandSource(0, 1) },
              after ? `▼ Vers danach (+${after})` : '▼ Vers danach'),
            before > 0 || after > 0
              ? h('button', { class: 'small-btn', onclick: () => engine.expandSource(0, 0) }, '↺ Standard')
              : null,
          )
        : null,
      h('div', { class: 'step-buttons' },
        h('button', { onclick: () => engine.back(), disabled: q.type === 'blitz' || cur.phase === 'intro' }, '◀ Zurück'),
        h('button', { class: 'primary grow', onclick: () => engine.next() }, `${nextLabel(q, cur)}  ▶`),
        cur.phase === 'answer' && hasBonus(q)
          ? h('button', { class: cur.bonusAsked ? 'on' : '', onclick: () => engine.toggleBonus(), title: 'X – Zusatzfrage am Beamer zeigen/ausblenden' },
              cur.bonusAsked ? '➕ Zusatzfrage ausblenden' : `➕ Zusatzfrage (+${q.bonus.points})`)
          : null,
        cur.phase === 'answer' && src.any && cur.sourceSeen
          ? h('button', { class: cur.source ? 'on' : '', onclick: () => engine.toggleSource(), title: 'B' },
              src.sheet ? '🎼 Noten' : '📖 Bibelstelle')
          : null,
        h('button', { onclick: () => engine.closeQuestion(), title: 'Esc' }, '⌂ Brett'),
      ),
    );
  }

  function renderLog() {
    const teams = Object.fromEntries(game.teams.map((t) => [t.id, t]));
    return h('div', { class: 'log' },
      h('h3', {}, 'Letzte Buchungen'),
      h('ul', {},
        game.log.slice(-8).reverse().map((e) =>
          h('li', {}, h('span', { style: { color: teams[e.teamId]?.color } }, teams[e.teamId]?.name || '?'),
            ` ${e.delta > 0 ? '+' : ''}${e.delta}`, e.reason ? h('span', { class: 'muted' }, ` · ${e.reason}`) : null),
        ),
      ),
      h('button', { onclick: () => engine.undo() }, '↶ Letzte rückgängig (Z)'),
    );
  }

  // ---------- ✎ Teilpunkte / Punkte von Hand ----------
  function togglePartial(teamId) {
    if (partial?.teamId === teamId) partial = null;
    else {
      const field = (placeholder, label) => h('input', { type: 'text', inputmode: 'numeric', class: 'partial-num', placeholder, 'aria-label': label });
      partial = { teamId, right: field('5', 'richtig'), total: field('7', 'von insgesamt'), points: field('0', 'Punkte'), fromFraction: false };
      partial.inputs = [partial.right, partial.total, partial.points];
    }
    update();
    partial?.inputs.find((el) => el.isConnected)?.focus();
  }

  /** Eingabe „richtig von insgesamt“ (nur bei offener Frage) und freies Punktefeld, beides bucht Punkte. */
  function renderPartial(t, pts) {
    const p = partial;
    const num = (el) => Number(String(el.value).trim().replace(',', '.').replace('−', '-'));
    const recalc = () => {
      if (!pts || p.right.value.trim() === '' || p.total.value.trim() === '') return;
      p.points.value = String(partialPoints(pts, num(p.right), num(p.total)));
      p.fromFraction = true;
    };
    const book = () => {
      const n = Math.round(num(p.points));
      if (!Number.isFinite(n) || !n) return p.points.focus();
      const reason = p.fromFraction && pts ? `Teilpunkte ${p.right.value.trim()}/${p.total.value.trim()}` : 'von Hand';
      partial = null;
      engine.awardManual(t.id, n, reason);
      update();
    };
    const onKey = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); book(); }
      if (e.key === 'Escape') { e.stopPropagation(); partial = null; update(); }
    };
    p.right.oninput = recalc;
    p.total.oninput = recalc;
    p.points.oninput = () => { p.fromFraction = false; };
    for (const el of p.inputs) el.onkeydown = onKey;
    const quick = (a, b, label) => h('button', { class: 'small-btn', onclick: () => { p.right.value = String(a); p.total.value = String(b); recalc(); update(); } }, label);
    return h('div', { class: 'partial-box' },
      pts
        ? [
            h('div', { class: 'row' }, p.right, h('span', {}, 'von'), p.total, h('span', { class: 'muted small' }, `richtig · aus ${pts}`)),
            h('div', { class: 'row' }, quick(1, 4, '¼'), quick(1, 3, '⅓'), quick(1, 2, '½'), quick(2, 3, '⅔'), quick(3, 4, '¾')),
          ]
        : null,
      h('div', { class: 'row' }, h('span', {}, 'Punkte'), p.points,
        h('button', { class: 'good', onclick: book }, 'Buchen'),
        h('button', { class: 'small-btn', title: 'Schließen (Esc)', onclick: () => { partial = null; update(); } }, '✕')),
      h('p', { class: 'muted small' }, pts ? 'Auf 10 gerundet, die Zahl lässt sich ändern. Mit Minus abziehen, z. B. -50.' : 'Korrektur am Punktestand. Mit Minus abziehen, z. B. -50.'),
    );
  }

  // ---------- Teams & Punkte ----------
  function renderTeams() {
    const scores = teamScores(game);
    const pts = currentPoints(quiz, game);
    const bonus = engine.currentQuestion?.q.bonus?.points || 0;
    const awarded = engine.awardsForCurrent();
    return [
      ...game.teams.map((t, i) => {
        const got = awarded.filter((e) => e.teamId === t.id).reduce((n, e) => n + e.delta, 0);
        const isTurn = t.id === game.turnTeamId;
        const ping = isPinged(t.id);
        return h('div', { class: `team-card${isTurn ? ' turn' : ''}${ping ? ' ping' : ''}`, style: { '--team': t.color } },
          h('div', {
            class: 'team-top', title: isTurn ? 'Dieses Team ist an der Reihe' : 'Klicken: dieses Team ist an der Reihe',
            onclick: () => engine.setTurn(t.id),
          },
            h('span', { class: 'team-key' }, String(i + 1)),
            h('span', { class: 'team-name' }, isTurn ? '▶ ' : '', t.name,
              game.phones && phone?.clients?.[t.id] ? h('span', { class: 'phone-count', title: 'verbundene Handys' }, ` 📱${phone.clients[t.id] > 1 ? phone.clients[t.id] : ''}`) : null),
            h('span', { class: 'team-score' }, String(scores[t.id])),
          ),
          game.current
            ? h('div', { class: 'team-actions' },
                h('button', { class: 'good', disabled: !pts, onclick: () => engine.awardCurrent(i, 1) }, `+${pts}`),
                h('button', { disabled: !pts, onclick: () => engine.awardCurrent(i, -1) }, `−${pts}`),
                bonus ? h('button', { onclick: () => engine.awardBonus(i) }, `+${bonus} Bonus`) : null,
                h('button', { class: partial?.teamId === t.id ? 'on' : '', title: 'Teilpunkte oder beliebige Punkte von Hand buchen', onclick: () => togglePartial(t.id) }, '✎'),
                got ? h('span', { class: 'got' }, `${got > 0 ? '+' : ''}${got}`) : null,
              )
            : h('div', { class: 'team-actions' },
                h('button', { class: partial?.teamId === t.id ? 'on' : '', title: 'Punkte von Hand anpassen', onclick: () => togglePartial(t.id) }, '✎ Punkte')),
          partial?.teamId === t.id ? renderPartial(t, pts) : null,
        );
      }),
      h('button', { class: 'undo', onclick: () => engine.undo(), disabled: !game.log.length, title: 'Z' }, '↶'),
    ];
  }

  if (remote) {
    // Tablet: neuer Stand vom Laptop → Quiz und Spielstand an Ort und Stelle ersetzen (engine hält dieselben Objekte)
    remote.subscribe((next) => {
      replaceContents(quiz, next.quiz);
      replaceContents(game, next.game);
      phone = next.phone || null;
      beamerOpen = Boolean(next.beamerOpen);
      if (next.selected) selected = next.selected; // gleiche Brett-Markierung wie am Laptop
      update();
    });
    update();
    return;
  }
  if (game.phones) startPhones();
  // Wurde schon einmal ein Tablet gekoppelt, läuft der Server gleich mit – das Tablet verbindet sich dann von selbst.
  if (window.studio.platform === 'desktop' && localStorage.getItem('bibelquiz-tablet')) startModerator();
  if (!solo) {
    const info = await window.studio.appInfo();
    // Im Browser darf ein Fenster nur nach einem Klick geöffnet werden.
    if (info.displays > 1 && info.platform === 'desktop') await openBeamer();
  }
  update();
}

/** Inhalt eines Objekts komplett durch einen neuen Stand ersetzen (das Objekt selbst bleibt dasselbe). */
function replaceContents(target, source) {
  for (const k of Object.keys(target)) delete target[k];
  Object.assign(target, source);
}
