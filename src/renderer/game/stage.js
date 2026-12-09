// Zeichnet die Beamer-Ansicht ("Bühne") aus Quiz + Spielstand.
// Wird im Beamer-Fenster, im Einzelbildschirm-Modus und als Vorschau in der Moderation benutzt.
// Die Bühne zeigt nie etwas, das das Publikum noch nicht sehen soll.

import { h, multiline } from '../dom.js';
import { boardLabel, halfPoints } from '../../shared/model.js';
import { findQuestion, teamScores, currentPoints, judgeState } from './engine.js';

/**
 * @param {object} opts
 *   quiz, game, mediaUrl(relPath)
 *   onCellClick(qid)  – Klick auf ein Feld (nur steuernde Ansichten)
 *   selected          – qid des per Tastatur markierten Feldes
 */
export function renderStage({ quiz, game, mediaUrl, onCellClick, selected }) {
  const stage = h('div', { class: 'stage' });
  const cur = game.current;
  const found = cur ? findQuestion(quiz, cur.qid) : null;

  if (!found) stage.append(renderBoard({ quiz, game, onCellClick, selected }));
  else stage.append(renderQuestion({ quiz, game, found, mediaUrl }));

  if (game.timer) stage.append(renderTimer(game.timer));
  if (game.showScores) stage.append(renderScores(game));
  // Grün/Rot aufleuchten – nur kurz nach der Bewertung (nicht erneut nach einem Neuladen)
  if (game.flash && Date.now() - game.flash.at < 1500) {
    stage.append(h('div', { class: `flash flash-${game.flash.kind}` },
      h('span', {}, game.flash.kind === 'good' ? '✔' : '✘')));
  }
  return stage;
}

/**
 * Fingerabdruck von allem, was das Publikum sieht. Ändert er sich nicht (z. B. bei einer
 * Punktebuchung ohne eingeblendeten Punktestand), wird die Bühne nicht neu gezeichnet –
 * so laufen Animationen nicht erneut ab.
 */
export function stageKey(game, selected = null) {
  // Das Ankreuzen einzelner Teams sieht das Publikum erst bei der Auflösung.
  const j = game.current?.judge;
  const current = j && !j.done ? { ...game.current, judge: { ...j, others: null } } : game.current;
  return JSON.stringify([
    current, game.timer, game.kids, game.played, game.teams, selected, game.turnTeamId, game.flash,
    game.showScores ? teamScores(game) : null,
  ]);
}

// ---------------------------------------------------------------- Brett

export function boardLayout(quiz, game) {
  const cats = quiz.categories;
  const rows = Math.max(0, ...cats.map((c) => c.questions.length));
  const kidsRows = game.kids ? Math.max(0, ...cats.map((c) => c.kidsQuestions.length)) : 0;
  // Raster als Liste von Zeilen mit qid oder null
  const grid = [];
  for (let r = 0; r < rows; r++) grid.push(cats.map((c) => c.questions[r]?.id || null));
  for (let r = 0; r < kidsRows; r++) grid.push(cats.map((c) => c.kidsQuestions[r]?.id || null));
  return { cats, rows, kidsRows, grid };
}

function renderBoard({ quiz, game, onCellClick, selected }) {
  const { cats, rows, kidsRows } = boardLayout(quiz, game);
  const cell = (cat, q, isKids) => {
    if (!q) return h('div', { class: 'cell empty' });
    const played = Boolean(game.played[q.id]);
    return h(
      onCellClick ? 'button' : 'div',
      {
        class: ['cell', isKids && 'kids', played && 'played', selected === q.id && 'selected'].filter(Boolean).join(' '),
        style: { '--cat': cat.color },
        onclick: onCellClick ? () => onCellClick(q.id) : null,
      },
      isKids ? h('span', { class: 'kids-badge' }, '🧒') : null,
      h('span', { class: 'cell-label' }, boardLabel(q)),
    );
  };
  const turn = turnTeam(game);
  return h(
    'div',
    { class: `board${turn ? ' with-turn' : ''}`, style: { '--cols': cats.length, '--rows': rows + kidsRows } },
    turn ? h('div', { class: 'turn-banner', style: { '--team': turn.color } }, h('strong', {}, turn.name), ' ist an der Reihe') : null,
    cats.map((cat) => h('div', { class: 'cat-head', style: { '--cat': cat.color, '--fit': headFit(cat.name, cats.length) } }, cat.name)),
    Array.from({ length: rows }, (_, r) => cats.map((cat) => cell(cat, cat.questions[r], false))),
    Array.from({ length: kidsRows }, (_, r) => cats.map((cat) => cell(cat, cat.kidsQuestions[r], true))),
  );
}

function turnTeam(game) {
  return game.teams?.find((t) => t.id === game.turnTeamId) || null;
}

/** Wer antwortet gerade? Wird oben auf dem Frage-Bildschirm angezeigt. */
function renderTurnTag(quiz, game, found) {
  if (found.q.type === 'blitz') return null;
  const st = judgeState(quiz, game);
  const turn = turnTeam(game);
  if (!st || (!turn && st.mode === 'team')) return null;
  if (st.mode === 'all') return h('div', { class: 'turn-tag all' }, '👥 Alle Teams antworten!');
  if (st.stealOpen) {
    return h('div', { class: 'turn-tag steal' },
      `🔁 Die anderen Teams dürfen antworten – ${halfPoints(found.q.points)} Punkte`);
  }
  return h('div', { class: 'turn-tag', style: { '--team': turn.color } }, h('strong', {}, turn.name), ' ist dran');
}

/** Nach der Auflösung: welche Teams haben wie viele Punkte bekommen? */
function renderResults(game, qid) {
  const teams = Object.fromEntries(game.teams.map((t) => [t.id, t]));
  const got = game.log.filter((e) => e.qid === qid && e.auto && teams[e.teamId]);
  if (!got.length) return null;
  return h('div', { class: 'results' },
    got.map((e) => h('span', { class: 'result', style: { '--team': teams[e.teamId].color } },
      `${teams[e.teamId].name} +${e.delta}`)),
  );
}

// ---------------------------------------------------------------- Fragen

function renderQuestion({ quiz, game, found, mediaUrl }) {
  const { cat, q, isKids } = found;
  const cur = game.current;
  const wrap = h('div', { class: `q-screen phase-${cur.phase} type-${q.type}`, style: { '--cat': cat.color } });

  if (cur.phase === 'intro') {
    wrap.append(
      h('div', { class: 'intro' },
        h('div', { class: 'intro-cat' }, cat.name),
        h('div', { class: 'intro-points' }, boardLabel(q)),
        isKids ? h('div', { class: 'intro-kids' }, '🧒 Kinderfrage') : null,
        renderTurnTag(quiz, game, found),
      ),
    );
    return wrap;
  }

  wrap.append(
    h('header', { class: 'q-head' },
      h('span', { class: 'q-cat' }, cat.name),
      isKids ? h('span', { class: 'q-kids' }, '🧒 Kinderfrage') : null,
      h('span', { class: 'q-points' }, q.type === 'blitz' ? '⚡ ' + boardLabel(q) : boardLabel(q)),
    ),
  );
  if (cur.phase !== 'answer') {
    const tag = renderTurnTag(quiz, game, found);
    if (tag) wrap.append(h('div', { class: 'turn-row' }, tag));
  }

  const body = h('div', { class: 'q-body' });
  wrap.append(body);
  const showAnswer = cur.phase === 'answer';

  switch (q.type) {
    case 'emoji':
      body.append(
        q.prompt ? h('div', { class: 'q-prompt small' }, q.prompt) : null,
        h('div', { class: 'emoji-row' },
          q.hints.slice(0, showAnswer ? q.hints.length : cur.step).map((e, i) =>
            h('span', { class: `emoji${!showAnswer && i === cur.step - 1 ? ' new' : ''}` }, e),
          ),
        ),
      );
      break;

    case 'reveal': {
      const hints = q.hints.slice(0, showAnswer ? q.hints.length : cur.step);
      body.append(
        h('div', { class: `reveal${q.image ? ' with-image' : ''}` },
          q.image ? h('div', { class: 'reveal-image' }, h('img', { src: mediaUrl(q.image), alt: '' })) : null,
          h('div', { class: 'reveal-side' },
            q.prompt ? h('div', { class: 'q-prompt' + (q.image ? ' small' : '') }, q.prompt) : null,
            h('ul', { class: 'hint-list' },
              hints.map((t, i) => h('li', { class: !showAnswer && i === cur.step - 1 ? 'new' : '' }, t)),
            ),
          ),
        ),
      );
      break;
    }

    case 'audio': {
      const stages = q.audio?.stages || [];
      const playing = cur.audioPlayingUntil > Date.now() || Boolean(cur.audioFull);
      body.append(
        h('div', { class: 'q-prompt' }, q.prompt || 'Welches Lied ist das?'),
        h('div', { class: `audio-viz${playing ? ' playing' : ''}` },
          h('span', { class: 'note' }, '🎵'),
          h('div', { class: 'bars' }, Array.from({ length: 7 }, () => h('i'))),
        ),
        stages.length
          ? h('div', { class: 'stage-dots' },
              stages.map((s, i) =>
                h('span', { class: i <= cur.audioStage ? 'done' : '' }, `${s} s`),
              ),
            )
          : null,
      );
      break;
    }

    case 'blitz':
      body.append(renderBlitz(quiz, game, q));
      break;

    case 'estimate':
      body.append(h('div', { class: 'tag' }, 'Schätz mal!'), h('div', { class: 'q-prompt' }, q.prompt));
      break;

    default:
      if (q.image) body.append(h('div', { class: 'q-image' }, h('img', { src: mediaUrl(q.image), alt: '' })));
      body.append(h('div', { class: 'q-prompt' }, multiline(q.prompt)));
  }

  if (showAnswer && q.type !== 'blitz') {
    body.append(
      h('div', { class: 'answer' },
        h('div', { class: 'answer-text' }, multiline(q.answer)),
        q.reference ? h('div', { class: 'answer-ref' }, q.reference) : null,
        q.bonus?.points
          ? h('div', { class: 'answer-bonus' }, `+${q.bonus.points} Bonus: `, multiline(q.bonus.text))
          : null,
      ),
      renderResults(game, cur.qid),
    );
  }
  return wrap;
}

function renderBlitz(quiz, game, q) {
  const cur = game.current;
  const b = cur.blitz;
  const team = game.teams.find((t) => t.id === b.teamId);
  const teamTag = team ? h('div', { class: 'blitz-team', style: { '--team': team.color } }, team.name) : null;

  if (cur.phase === 'ready') {
    return h('div', { class: 'blitz' }, teamTag, h('div', { class: 'blitz-big' }, 'Bereit?'),
      h('div', { class: 'blitz-sub' }, `${b.seconds} Sekunden`));
  }
  if (cur.phase === 'running') {
    return h('div', { class: 'blitz running' }, teamTag,
      h('div', { class: 'countdown blitz-count', 'data-ends-at': b.endsAt }, String(b.seconds)),
      h('div', { class: 'blitz-sub' }, `✔ ${b.correct} richtig`),
    );
  }
  const pts = currentPoints(quiz, game);
  return h('div', { class: 'blitz done' }, teamTag,
    h('div', { class: 'blitz-big stop' }, 'STOP'),
    h('div', { class: 'blitz-sub' }, `${b.correct} richtig × ${q.blitz?.pointsPerCorrect || 0} = ${pts} Punkte`),
  );
}

// ---------------------------------------------------------------- Timer & Punkte

function renderTimer(timer) {
  return h('div', { class: `timer-badge${timer.done ? ' done' : ''}` },
    h('span', { class: 'countdown', 'data-ends-at': timer.endsAt }, timer.done ? '0' : String(timer.seconds)),
  );
}

function renderScores(game) {
  const scores = teamScores(game);
  const sorted = [...game.teams].sort((a, b) => scores[b.id] - scores[a.id]);
  const max = Math.max(1, ...Object.values(scores).map((v) => Math.abs(v)));
  return h('div', { class: 'scores-overlay' },
    h('h2', {}, 'Punktestand'),
    h('div', { class: 'scores-list' },
      sorted.map((t, i) =>
        h('div', { class: 'score-row', style: { '--team': t.color, '--w': `${Math.max(4, (Math.max(0, scores[t.id]) / max) * 100)}%` } },
          h('span', { class: 'score-rank' }, `${i + 1}.`),
          h('span', { class: 'score-name' }, t.name),
          h('span', { class: 'score-bar' }, h('i')),
          h('span', { class: 'score-value' }, String(scores[t.id])),
        ),
      ),
    ),
  );
}

// ---------------------------------------------------------------- Countdown-Anzeige
// Ein gemeinsamer Takt aktualisiert alle Elemente mit data-ends-at, ohne die Bühne neu zu zeichnen.
let ticking = false;
export function startCountdownTicker() {
  if (ticking) return;
  ticking = true;
  setInterval(() => {
    const now = Date.now();
    for (const el of document.querySelectorAll('[data-ends-at]')) {
      const left = Math.max(0, Math.ceil((Number(el.dataset.endsAt) - now) / 1000));
      const text = String(left);
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle('low', left <= 5);
    }
  }, 100);
}

/** Schriftgröße (in cqw), bei der das längste Wort eines Kategorienamens noch in seine Spalte passt. */
export function headFit(name, cols) {
  const longest = Math.max(1, ...String(name || '').split(/[\s-]+/).map((w) => [...w].length));
  const columnWidth = 100 / Math.max(1, cols) - 1.4; // Spaltenbreite abzüglich Abstand und Innenrand
  // fette Schrift: gemessen höchstens ~0,59 Schriftgröße pro Buchstabe, 0,63 lässt etwas Luft
  return `${(columnWidth / (0.63 * longest)).toFixed(2)}cqw`;
}
