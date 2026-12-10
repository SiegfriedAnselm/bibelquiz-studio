// Spielen: Moderator-Ansicht (mit Beamer-Fenster) oder Einzelbildschirm.
import { h, multiline } from '../dom.js';
import { QUESTION_TYPES, boardLabel, halfPoints, songFile, songUrl, estimateValue, categoryDescription } from '../../shared/model.js';
import {
  GameEngine, teamScores, currentPoints, stepCount, findQuestion, judgeState, isJoker, jokerPoints, jokerPenalty, closestTeams, ranking,
  introSlides,
} from '../game/engine.js';
import { renderStage, stageKey, boardLayout, startCountdownTicker, swapStage } from '../game/stage.js';
import { handleKey, keyInfo, KEY_HELP } from '../game/keys.js';

let active = null; // aktuell laufende Ansicht (zum Aufräumen beim Verlassen)

export function leavePlay() {
  active?.dispose();
  active = null;
}

export async function showPlay(root, quizId, { solo = false } = {}) {
  leavePlay();
  const quiz = await window.studio.loadQuiz(quizId);
  const game = await window.studio.loadGame(quizId);
  if (!game) {
    location.hash = `setup/${quizId}`;
    return;
  }
  const mediaUrl = (rel) => window.studio.mediaUrl(quiz.id, rel);
  startCountdownTicker();
  // Wurde das Quiz seit dem letzten Spiel bearbeitet, kann die offene Frage fehlen.
  if (game.current && !findQuestion(quiz, game.current.qid)) game.current = null;

  let selected = firstOpenCell();
  let showHelp = false;
  let beamerOpen = false;

  const engine = new GameEngine(quiz, game, { onChange: () => update(), mediaUrl });

  // ---------- Brett-Navigation per Tastatur ----------
  function firstOpenCell() {
    const { grid } = boardLayout(quiz, game);
    for (const row of grid) for (const id of row) if (id && !game.played[id]) return id;
    return grid[0]?.find(Boolean) || null;
  }
  function moveSelection(dx, dy) {
    const { grid } = boardLayout(quiz, game);
    let r = grid.findIndex((row) => row.includes(selected));
    let c = r >= 0 ? grid[r].indexOf(selected) : 0;
    if (r < 0) r = 0;
    for (let tries = 0; tries < 50; tries++) {
      r = (r + dy + grid.length) % grid.length;
      c = (c + dx + grid[0].length) % grid[0].length;
      if (grid[r][c]) break;
    }
    selected = grid[r][c] || selected;
    update();
  }
  const hooks = {
    moveSelection,
    openSelection: () => selected && engine.openQuestion(selected),
    fullscreen: () => (solo ? window.studio.toggleFullscreen() : window.studio.toggleBeamerFullscreen()),
    help: () => { showHelp = !showHelp; update(); },
  };

  const onKey = (e) => {
    if (e.target.closest?.('input, select, textarea')) return;
    if (handleKey(engine, keyInfo(e), hooks)) e.preventDefault();
  };
  window.addEventListener('keydown', onKey);
  const offBeamerKey = window.studio.onBeamerKey((k) => handleKey(engine, k, hooks));
  const offBeamerClosed = window.studio.onBeamerClosed(() => { beamerOpen = false; update(); });

  active = {
    dispose() {
      window.removeEventListener('keydown', onKey);
      offBeamerKey();
      offBeamerClosed();
      engine.dispose();
      if (!solo) window.studio.closeBeamer();
    },
  };
  // Für Testabläufe erreichbar
  window.__engine = engine;

  const onCellClick = (qid) => {
    selected = qid;
    engine.openQuestion(qid);
  };

  // ---------- Zeichnen ----------
  function update() {
    if (!game.current && game.played[selected]) {
      // Markierung auf ein offenes Feld setzen
      selected = firstOpenCell();
    }
    window.studio.broadcast({ quizId: quiz.id, game });
    if (solo) renderSolo();
    else renderModerator();
  }

  // Die Bühne wird nur neu gezeichnet, wenn sich etwas Sichtbares ändert (siehe stageKey),
  // und bleibt sonst im DOM – so laufen Animationen nicht bei jeder Punktebuchung erneut ab.
  let shell = null;
  let lastStageKey = null;
  function updateStage(container) {
    const key = stageKey(game, selected);
    if (key === lastStageKey) return;
    lastStageKey = key;
    swapStage(container, renderStage({ quiz, game, mediaUrl, onCellClick, selected }));
  }

  function renderSolo() {
    if (!shell) {
      shell = { stage: h('div', { class: 'solo-stage' }), help: h('div') };
      root.replaceChildren(
        h('div', { class: 'solo' },
          shell.stage,
          shell.help,
          h('button', { class: 'solo-exit', title: 'Spiel verlassen', onclick: () => (location.hash = '') }, '✕'),
        ),
      );
    }
    updateStage(shell.stage);
    shell.help.replaceChildren(showHelp ? helpOverlay() : '');
  }

  function helpOverlay() {
    return h('div', { class: 'help-overlay', onclick: () => hooks.help() },
      h('div', { class: 'help-box' },
        h('h2', {}, 'Tastatur'),
        h('table', {}, KEY_HELP.map(([k, d]) => h('tr', {}, h('th', {}, k), h('td', {}, d)))),
        h('h3', {}, 'Teams'),
        h('p', {}, game.teams.map((t, i) => `${i + 1} = ${t.name}`).join(' · ')),
        h('p', { class: 'muted small' }, 'Klick oder H schließt die Hilfe.'),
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
    shell.bar.replaceChildren(
          h('button', { onclick: () => (location.hash = '') }, '← Beenden'),
          h('strong', { class: 'grow' }, quiz.title),
          h('label', { class: 'turn-pick', style: { '--team': engine.turnTeam?.color || '#888' } },
            'An der Reihe: ',
            h('select', { onchange: (e) => engine.setTurn(e.target.value) },
              game.teams.map((t) => h('option', { value: t.id, selected: t.id === game.turnTeamId }, t.name)),
            ),
          ),
          beamerOpen
            ? h('button', { onclick: () => window.studio.toggleBeamerFullscreen(), title: 'F' }, '⛶ Beamer Vollbild')
            : h('button', { class: 'primary', onclick: openBeamer }, '📽 Beamer-Fenster öffnen'),
          h('button', { class: game.showScores ? 'on' : '', onclick: () => engine.toggleScores(), title: 'S' }, '📊 Punktestand'),
          h('button', { class: game.intro ? 'on' : '', onclick: () => engine.toggleIntro(), title: 'K' }, '🎬 Intro'),
          h('button', { class: game.finale ? 'on' : '', onclick: () => engine.toggleFinale(), title: 'G' }, '🏆 Siegerehrung'),
          h('button', { class: game.timer ? 'on' : '', onclick: () => engine.toggleTimer(), title: 'T' }, '⏱ Timer'),
          h('label', { class: 'check' },
            h('input', { type: 'checkbox', checked: game.kids, onchange: (e) => engine.setKids(e.target.checked) }),
            ' 🧒 Kinder'),
          h('button', { onclick: () => hooks.help(), title: 'H' }, '? Hilfe'),
    );
    updateStage(shell.preview);
    shell.note.textContent = beamerOpen
      ? 'Vorschau – so sieht es auf dem Beamer aus.' +
        (window.studio.platform === 'web' ? ' Beamer-Fenster auf den Beamer ziehen und dort doppelklicken (Vollbild).' : '')
      : 'Beamer-Fenster ist geschlossen.';
    shell.panel.replaceChildren(...renderPanel().filter(Boolean));
    shell.panel.scrollTop = scroll;
    shell.teams.replaceChildren(...renderTeams());
    shell.help.replaceChildren(showHelp ? helpOverlay() : '');
  }

  async function openBeamer() {
    const res = await window.studio.openBeamer();
    if (res?.blocked) {
      alert('Das Beamer-Fenster wurde vom Browser blockiert. Bitte Pop-ups für diese Seite erlauben und erneut klicken.');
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
              h('summary', {}, `🃏 Noch ${jokersLeft.length} ${jokersLeft.length === 1 ? 'Jokerfeld' : 'Jokerfelder'} versteckt`),
              h('p', { class: 'muted small' }, 'Doppelte Punkte bei richtig, halbe Punkte Abzug bei falsch. Nur für dich:'),
              h('ul', { class: 'small' }, jokersLeft.map((id) => {
                const f = findQuestion(quiz, id);
                return h('li', {}, `${f.cat.name} – ${boardLabel(f.q)}`);
              })),
            )
          : null,
        h('p', { class: 'muted' }, 'Feld in der Vorschau anklicken oder mit den Pfeiltasten auswählen und Enter drücken.'),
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
        isJoker(game, q.id) ? h('span', { class: 'chip joker' }, '🃏 Joker') : null,
        h('span', { class: 'grow' }),
        h('strong', { class: 'pts' }, isJoker(game, q.id) ? `${jokerPoints(game, q)}` : boardLabel(q)),
      ),
      q.prompt ? h('p', { class: 'panel-prompt' }, multiline(q.prompt)) : null,
      q.type === 'blitz' ? renderBlitzPanel(q) : renderAnswerBox(q),
      q.type === 'estimate' ? renderGuessBox(q, cur) : null,
      q.type === 'blitz' ? null : renderJudgeBox(q),
      q.type === 'emoji' || q.type === 'reveal' ? renderHints(q, cur) : null,
      q.type === 'audio' ? renderAudioPanel(q, cur) : null,
      q.type === 'blitz' ? null : renderExtraBox(q, cur),
      q.type === 'blitz' ? null : renderSongBox(q, cur),
      q.notes ? h('div', { class: 'notes' }, '📝 ', multiline(q.notes)) : null,
      renderStepButtons(q, cur),
    ];
  }

  function renderAnswerBox(q) {
    return h('div', { class: 'answer-box' },
      h('div', { class: 'label' }, 'Antwort (nur für dich)'),
      h('div', { class: 'answer-main' }, multiline(q.answer || '—')),
      q.reference ? h('div', { class: 'muted' }, q.reference) : null,
      q.bonus?.points ? h('div', { class: 'bonus' }, `Bonus +${q.bonus.points}: `, multiline(q.bonus.text)) : null,
    );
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
          h('div', { class: 'judge-title' }, `👥 Welche Teams haben richtig? (je +${q.points})`),
          pickButtons(game.teams, q.points),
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
              ? `🃏 ${turn.name} spielt den Joker – richtig +${jokerPoints(game, q)}, falsch −${jokerPenalty(game, q)}`
              : `${turn.name} ist dran – ${q.points} Punkte`
            : 'Kein Team ausgewählt'),
        h('div', { class: 'row judge-buttons' },
          h('button', { class: 'good', onclick: () => engine.judge(true), title: 'J' }, '✔ Richtig'),
          h('button', { class: 'danger', onclick: () => engine.judge(false), title: 'N' }, '✘ Falsch'),
        ),
        q.othersCanAnswer ? h('p', { class: 'muted small' }, `Bei falsch dürfen die anderen Teams antworten (+${halfPoints(q.points)}).`) : null,
      ];
    } else if (st.stealOpen) {
      body = [
        h('div', { class: 'judge-title bad' },
          `✘ ${turn?.name || ''} falsch${jokerPenalty(game, q) ? ` (Joker: −${jokerPenalty(game, q)})` : ''} – andere Teams dürfen antworten`),
        pickButtons(game.teams.filter((t) => t.id !== game.turnTeamId), halfPoints(q.points)),
        h('p', { class: 'muted small' }, 'Wer hat richtig geantwortet? Dann unten „Fertig – Antwort zeigen“.'),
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
    return h('div', { class: 'judge-box' }, ...body.filter(Boolean));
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
        game.teams.map((t) =>
          h('label', { class: `guess-row${best.has(t.id) ? ' best' : ''}`, style: { '--team': t.color } },
            h('span', { class: 'team-dot', style: { background: t.color } }),
            h('span', { class: 'guess-team' }, t.name),
            h('input', {
              type: 'text', inputmode: 'decimal', placeholder: 'Tipp', value: Number.isFinite(g[t.id]) ? String(g[t.id]) : '',
              onchange: (e) => engine.setGuess(t.id, e.target.value.trim() === '' ? null : e.target.value),
              onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
            }),
            target != null && Number.isFinite(g[t.id])
              ? h('span', { class: 'muted small' }, best.has(t.id) ? '🎯 am nächsten' : `${fmt(Math.abs(g[t.id] - target))} daneben`)
              : null,
          ),
        ),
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
    const title = (s) => s.kind === 'title' ? `Titel: ${quiz.title}` : s.kind === 'cat' ? s.cat.name : s.kind === 'kids' ? '🧒 Kinderfragen' : '🃏 Jokerfelder';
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
    const stages = q.audio?.stages || [];
    if (!q.audio?.file) return h('div', { class: 'warn' }, '⚠ Für diese Frage ist keine Audiodatei hinterlegt.');
    return h('div', { class: 'audio-panel' },
      h('div', { class: 'stage-buttons' },
        stages.map((s, i) =>
          h('button', { class: i <= cur.audioStage ? 'on' : '', onclick: () => engine.playAudioStage(i) }, `▶ ${i + 1}: ${s} s`),
        ),
      ),
      h('div', { class: 'row' },
        h('button', { onclick: () => engine.replayAudio(), title: 'P' }, '↻ Wiederholen'),
        h('button', { onclick: () => engine.stopAudio() }, '■ Stopp'),
      ),
    );
  }

  /** Zusatzhilfe: Zeilen, die nur bei Bedarf eingeblendet werden (z. B. Liedanfang für Kinder). */
  function renderExtraBox(q, cur) {
    const lines = q.extraHints || [];
    if (!lines.length) return null;
    const shown = cur.extra || 0;
    return h('div', { class: 'extra-box' },
      h('div', { class: 'label' }, `💡 Zusatzhilfe – nur bei Bedarf (${shown}/${lines.length})`),
      h('ol', { class: 'hint-steps' }, lines.map((t, i) => h('li', { class: i < shown ? 'shown' : '' }, t))),
      h('div', { class: 'row' },
        h('button', { class: 'primary', disabled: shown >= lines.length, onclick: () => engine.showExtra(1), title: 'E' },
          shown ? '＋ Nächste Zeile einblenden' : '💡 Erste Zeile einblenden'),
        h('button', { disabled: !shown, onclick: () => engine.showExtra(-1), title: 'Umschalt+E' }, '− Ausblenden'),
      ),
    );
  }

  /** Lied zur Auflösung: ganze Audiodatei abspielen und/oder Link (z. B. YouTube) öffnen. */
  function renderSongBox(q, cur) {
    const file = songFile(q);
    const url = songUrl(q);
    if (!file && !url) return null;
    return h('div', { class: 'song-box' },
      h('div', { class: 'label' }, '♫ Lied zur Auflösung'),
      h('div', { class: 'row' },
        file
          ? cur.audioFull
            ? h('button', { class: 'full-song on', onclick: () => engine.stopAudio(), title: 'L' }, '■ Lied stoppen')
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
    const items = q.blitz?.items || [];
    return h('div', { class: 'blitz-panel' },
      h('div', { class: 'row' },
        h('label', {}, 'Team: ',
          h('select', { onchange: (e) => engine.blitzSetTeam(e.target.value || null) },
            h('option', { value: '' }, '– wählen –'),
            game.teams.map((t) => h('option', { value: t.id, selected: b.teamId === t.id }, t.name)),
          ),
        ),
        h('span', { class: 'muted' }, `${b.seconds} s · ${q.blitz?.pointsPerCorrect || 0} Punkte pro richtiger Antwort`),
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
            h('button', { onclick: () => engine.blitzAdjust(-1) }, '−1'),
            h('button', { onclick: () => engine.blitzAdjust(1) }, '+1'),
          )
        : null,
      items.length
        ? h('ol', { class: 'blitz-items' },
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
    if (cur.phase === 'answer') return 'Zurück zum Brett';
    if (judgeState(quiz, game)?.picking) return 'Fertig – Antwort zeigen';
    if (q.type === 'audio') {
      const stages = q.audio?.stages || [];
      if (q.audio?.file && cur.audioStage < stages.length - 1) {
        return `▶ Ausschnitt ${cur.audioStage + 2} abspielen (${stages[cur.audioStage + 1]} s)`;
      }
      return 'Antwort zeigen';
    }
    const n = stepCount(q);
    if (cur.step < n) return `Hinweis ${cur.step + 1} von ${n} zeigen`;
    return 'Antwort zeigen';
  }

  function renderStepButtons(q, cur) {
    return h('div', { class: 'step-buttons' },
      h('button', { onclick: () => engine.back(), disabled: q.type === 'blitz' || cur.phase === 'intro' }, '◀ Zurück'),
      h('button', { class: 'primary grow', onclick: () => engine.next() }, `${nextLabel(q, cur)}  ▶`),
      h('button', { onclick: () => engine.closeQuestion(), title: 'Esc' }, '⌂ Brett'),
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
        return h('div', { class: `team-card${isTurn ? ' turn' : ''}`, style: { '--team': t.color } },
          h('div', {
            class: 'team-top', title: isTurn ? 'Dieses Team ist an der Reihe' : 'Klicken: dieses Team ist an der Reihe',
            onclick: () => engine.setTurn(t.id),
          },
            h('span', { class: 'team-key' }, String(i + 1)),
            h('span', { class: 'team-name' }, isTurn ? '▶ ' : '', t.name),
            h('span', { class: 'team-score' }, String(scores[t.id])),
          ),
          game.current
            ? h('div', { class: 'team-actions' },
                h('button', { class: 'good', disabled: !pts, onclick: () => engine.awardCurrent(i, 1) }, `+${pts}`),
                h('button', { disabled: !pts, onclick: () => engine.awardCurrent(i, -1) }, `−${pts}`),
                bonus ? h('button', { onclick: () => engine.awardBonus(i) }, `+${bonus} Bonus`) : null,
                got ? h('span', { class: 'got' }, `${got > 0 ? '+' : ''}${got}`) : null,
              )
            : null,
        );
      }),
      h('button', { class: 'undo', onclick: () => engine.undo(), disabled: !game.log.length, title: 'Z' }, '↶'),
    ];
  }

  if (!solo) {
    const info = await window.studio.appInfo();
    // Im Browser darf ein Fenster nur nach einem Klick geöffnet werden.
    if (info.displays > 1 && info.platform === 'desktop') await openBeamer();
  }
  update();
}
