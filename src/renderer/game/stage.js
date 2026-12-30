// Zeichnet die Beamer-Ansicht ("Bühne") aus Quiz + Spielstand.
// Wird im Beamer-Fenster, im Einzelbildschirm-Modus und als Vorschau in der Moderation benutzt.
// Die Bühne zeigt nie etwas, das das Publikum noch nicht sehen soll.

import { h, multiline } from '../dom.js';
import { boardLabel, halfPoints, estimateValue, categoryDescription, choiceLetter, answerText, CHOICE_EARLY_BONUS, passageRef, isPdf, sheetGroups, pageRatio, markPhrases, blitzRoundItems } from '../../shared/model.js';
import { loadBible, passageText, hasPassage, markPassage, condensePassage, STAGE_VERSES } from '../../shared/bible.js';
import {
  SHEET_PAGES_PER_VIEW, findQuestion, teamScores, currentPoints, judgeState, isJoker, jokerPoints, jokerPenalty, basePoints, parentsHelp, choiceOptionsShown, isEarlyChoiceAnswer, ranking, closestTeams, introSlides, extraLines,
  phoneState, hasBonus,
} from './engine.js';

/**
 * @param {object} opts
 *   quiz, game, mediaUrl(relPath)
 *   onCellClick(qid)  – Klick auf ein Feld (nur steuernde Ansichten)
 *   onPlayedClick(qid) – Klick auf ein schon gespieltes Feld (Moderation: wieder freigeben)
 *   selected          – qid des per Tastatur markierten Feldes
 *   phone             – { url, qr, clients } wenn Handys mitspielen (für den QR-Code)
 */
export function renderStage({ quiz, game, mediaUrl, onCellClick, onPlayedClick, selected, phone }) {
  const outer = h('div', { class: 'stage' });
  const stage = h('div', { class: 'stage-frame' }); // immer 16:9 – schwarze Ränder, wenn der Bildschirm anders ist
  outer.append(stage);
  const cur = game.current;
  const found = cur ? findQuestion(quiz, cur.qid) : null;

  if (game.pause && !found) stage.append(renderPause(quiz, game, phone));
  else if (game.intro && !found) stage.append(renderIntro(quiz, game, phone));
  else if (game.finale && !found) stage.append(renderFinale(game));
  else if (!found) stage.append(renderBoard({ quiz, game, onCellClick, onPlayedClick, selected, phone }));
  else stage.append(renderQuestion({ quiz, game, found, mediaUrl }));

  if (game.showJoin && game.phones && !found && !game.pause) stage.append(renderJoin(game, phone));
  if (game.timer) {
    stage.classList.add('has-timer');
    stage.append(renderTimer(game.timer));
  }
  if (game.showScores && !game.finale && !game.intro && !game.pause) stage.append(renderScores(game));
  // Grün/Rot aufleuchten – nur kurz nach der Bewertung (nicht erneut nach einem Neuladen)
  if (game.flash && Date.now() - game.flash.at < 1500) {
    stage.append(h('div', { class: `flash flash-${game.flash.kind}` },
      h('span', {}, game.flash.kind === 'good' ? '✔' : '✘')));
  }
  return outer;
}

/** Hat eine Emoji-Frage Erklärungen zu ihren Emojis? */
const hasEmojiNotes = (q) => (q.hintNotes || []).some(Boolean);

/**
 * Schrift im Frage-Bereich so weit verkleinern, dass alles auf die Bühne passt (--fs, 1 … 0,4).
 * Lange Entweder-Oder-Möglichkeiten oder Antworten laufen so nicht mehr über den Rand.
 */
export function fitStage(root) {
  for (const el of root.querySelectorAll('.src-passage')) fitPassage(el);
  for (const body of root.querySelectorAll('.q-body')) {
    let fs = 1;
    body.style.setProperty('--fs', '1');
    // Höhe aus offsetTop/offsetHeight – unabhängig von laufenden Einblend-Animationen (transform)
    const over = () => {
      const kids = [...body.children].filter((k) => k.offsetParent);
      if (!kids.length) return false;
      const cs = getComputedStyle(body);
      const room = body.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const top = Math.min(...kids.map((k) => k.offsetTop));
      const bottom = Math.max(...kids.map((k) => k.offsetTop + k.offsetHeight));
      return bottom - top > room + 1;
    };
    while (over() && fs > 0.4) {
      fs = Math.round((fs - 0.04) * 100) / 100;
      body.style.setProperty('--fs', String(fs));
    }
  }
}

/**
 * Fingerabdruck von allem, was das Publikum sieht. Ändert er sich nicht (z. B. bei einer
 * Punktebuchung ohne eingeblendeten Punktestand), wird die Bühne nicht neu gezeichnet –
 * so laufen Animationen nicht erneut ab.
 */
export function stageKey(game, selected = null, phone = null) {
  // Das Ankreuzen einzelner Teams sieht das Publikum erst bei der Auflösung.
  const j = game.current?.judge;
  let current = j && !j.done ? { ...game.current, judge: { ...j, others: null } } : game.current;
  const p = current?.phone;
  if (p && !p.done) current = { ...current, phone: { ...p, marked: null } };
  const awards = game.current?.phase === 'answer'
    ? game.log.filter((e) => e.qid === game.current.qid && e.auto).map((e) => [e.teamId, e.delta])
    : null;
  return JSON.stringify([
    current, game.timer, game.kids, game.played, game.teams, selected, game.turnTeamId, game.flash,
    game.showScores ? teamScores(game) : null, game.finale, game.finale ? teamScores(game) : null, game.intro,
    Boolean(game.pause), game.pause ? teamScores(game) : null,
    game.phones, game.phones && game.phonePick, game.showJoin,
    // Verbundene Handys stehen nur auf Brett, Pause, Intro und QR-Code: Bei offener Frage soll ein gesperrtes Handy nichts neu zeichnen
    game.phones && !game.current ? phone : null,
    game.current ? game.extraHints?.[game.current.qid] : null,
    awards,
  ]);
}

/**
 * Tauscht die Bühne in `container` gegen `next` aus. Elemente mit gleichem data-flip-Schlüssel
 * (Emojis, Hinweise, Zusatzzeilen) gleiten dabei von ihrer alten an die neue Stelle und Größe,
 * statt zu springen – neu hinzugekommene blenden mit ihrer eigenen Animation ein.
 */
export function swapStage(container, next) {
  const before = new Map();
  for (const el of container.querySelectorAll('[data-flip]')) before.set(el.dataset.flip, el.getBoundingClientRect());
  // Zahlen (data-count) zählen vom alten zum neuen Wert, Balken (data-bar) wachsen von der alten Breite.
  const counts = new Map();
  for (const el of container.querySelectorAll('[data-count]')) counts.set(el.dataset.countKey, Number(el.dataset.count));
  const bars = new Map();
  for (const el of container.querySelectorAll('[data-bar]')) bars.set(el.dataset.bar, el.style.getPropertyValue('--w'));
  container.replaceChildren(next);
  fitStage(next);
  // Bilder sind beim ersten Zeigen oft noch nicht geladen (Höhe 0): danach noch einmal einpassen
  for (const img of next.querySelectorAll('img')) {
    if (!img.complete) img.addEventListener('load', () => { if (next.isConnected) fitStage(next); }, { once: true });
  }
  if (typeof ResizeObserver === 'function' && !container.fitObserver) {
    // Fenstergröße ändert sich (Beamer-Vollbild, Vorschau): neu einpassen
    container.fitObserver = new ResizeObserver(() => fitStage(container));
    container.fitObserver.observe(container);
  }
  for (const el of next.querySelectorAll('[data-count]')) countUp(el, counts.get(el.dataset.countKey) ?? 0);
  for (const el of next.querySelectorAll('[data-bar]')) {
    const from = bars.get(el.dataset.bar) || '0%';
    const to = el.style.getPropertyValue('--w');
    if (from !== to && typeof el.animate === 'function') {
      el.animate([{ width: from }, { width: to }], { duration: 900, easing: 'cubic-bezier(0.22, 0.8, 0.24, 1)' });
    }
  }
  if (!before.size || typeof next.animate !== 'function') return;
  for (const el of next.querySelectorAll('[data-flip]')) {
    const a = before.get(el.dataset.flip);
    if (!a || !a.width) continue;
    el.classList.add('kept'); // war schon zu sehen: Einblend-Animation nicht wiederholen
    const b = el.getBoundingClientRect();
    if (!b.width || !b.height) continue;
    const dx = a.left - b.left;
    const dy = a.top - b.top;
    const sx = a.width / b.width;
    const sy = a.height / b.height;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) continue;
    // Emojis und Bilder wachsen/schrumpfen mit; Text wird nur verschoben (Verzerren sähe unschön aus).
    const scalable = el.matches('.emoji, .reveal-image, .q-image');
    const scale = scalable ? ` scale(${sx}, ${sy})` : '';
    el.animate(
      [
        { transformOrigin: 'top left', transform: `translate(${dx}px, ${dy}px)${scale}` },
        { transformOrigin: 'top left', transform: 'none' },
      ],
      { duration: 650, easing: 'cubic-bezier(0.22, 0.8, 0.24, 1)' },
    );
  }
}

/** Zahl in `el` von `from` auf data-count hochzählen (ohne die Bühne neu zu zeichnen). */
export function countUp(el, from) {
  const to = Number(el.dataset.count);
  if (from === to || typeof requestAnimationFrame !== 'function') return;
  const delay = Math.max(0, Number(el.dataset.countDelay) || 0);
  const ms = 900;
  el.textContent = String(from);
  const run = () => {
    if (!el.isConnected) return;
    const start = performance.now();
    const step = (now) => {
      if (!el.isConnected) return;
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = String(Math.round(from + (to - from) * eased));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  if (delay > 0) setTimeout(run, delay);
  else run();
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

function renderBoard({ quiz, game, onCellClick, onPlayedClick, selected, phone }) {
  const { cats, rows, kidsRows } = boardLayout(quiz, game);
  const cell = (cat, q, isKids) => {
    if (!q) return h('div', { class: 'cell empty' });
    const played = Boolean(game.played[q.id]);
    // Gespielte Felder sind gesperrt; mit onPlayedClick lassen sie sich bewusst wieder freigeben (mit Rückfrage).
    const reopen = Boolean(onCellClick && played && onPlayedClick);
    return h(
      onCellClick ? 'button' : 'div',
      {
        class: ['cell', isKids && 'kids', played && 'played', reopen && 'reopenable', !played && selected === q.id && 'selected'].filter(Boolean).join(' '),
        style: { '--cat': cat.color },
        title: reopen ? 'Schon gespielt – klicken, um das Feld wieder freizugeben' : null,
        disabled: onCellClick && played && !reopen ? true : null,
        onclick: onCellClick && !played ? () => onCellClick(q.id) : reopen ? () => onPlayedClick(q.id) : null,
      },
      isKids ? h('span', { class: 'kids-badge' }, '🧒') : null,
      h('span', { class: 'cell-label' }, boardLabel(q)),
    );
  };
  const turn = turnTeam(game);
  const pinged = game.phones && phone?.testPing ? game.teams.find((t) => isTestPing(phone, t.id)) : null;
  return h(
    'div',
    { class: `board${turn ? ' with-turn' : ''}`, style: { '--cols': cats.length, '--rows': rows + kidsRows } },
    turn ? h('div', { class: `turn-banner${pinged?.id === turn.id ? ' ping' : ''}`, style: { '--team': turn.color } }, h('strong', {}, turn.name), game.phones && game.phonePick ? ' wählt am Handy 📱' : ' ist an der Reihe') : null,
    cats.map((cat) => h('div', { class: 'cat-head', style: { '--cat': cat.color, '--fit': headFit(cat.name, cats.length) } }, cat.name)),
    Array.from({ length: rows }, (_, r) => cats.map((cat) => cell(cat, cat.questions[r], false))),
    Array.from({ length: kidsRows }, (_, r) => cats.map((cat) => cell(cat, cat.kidsQuestions[r], true))),
    pinged ? h('div', { class: 'board-ping ping', style: { '--team': pinged.color } }, `🔔 ${pinged.name} · Test-Buzzer ✔`) : null,
  );
}

function turnTeam(game) {
  return game.teams?.find((t) => t.id === game.turnTeamId) || null;
}

/** Wer antwortet gerade? Wird oben auf dem Frage-Bildschirm angezeigt. */
function renderTurnTag(quiz, game, found, intro = false) {
  if (found.q.type === 'blitz') return null;
  const ps = phoneState(quiz, game);
  if (ps) return renderPhoneTag(game, ps, intro);
  const st = judgeState(quiz, game);
  const turn = turnTeam(game);
  if (!st || (!turn && st.mode === 'team')) return null;
  if (st.mode === 'all') return h('div', { class: 'turn-tag all' }, '👥 Alle Teams antworten!');
  if (st.stealOpen) {
    return h('div', { class: 'turn-tag steal' },
      `🔁 Die anderen Teams dürfen antworten – ${halfPoints(basePoints(game, found.q))} Punkte`);
  }
  if (isJoker(game, found.q.id) && !intro) {
    return h('div', { class: 'turn-tag joker', style: { '--team': turn.color } }, '💎 ', h('strong', {}, turn.name),
      ` spielt den Joker – richtig +${jokerPoints(game, found.q)}, falsch −${jokerPenalty(game, found.q)}`);
  }
  return h('div', { class: 'turn-tag', style: { '--team': turn.color } }, h('strong', {}, turn.name), ' ist dran');
}

/** Nach der Auflösung: welche Teams haben wie viele Punkte bekommen? */
function renderResults(game, qid) {
  const teams = Object.fromEntries(game.teams.map((t) => [t.id, t]));
  const got = game.log.filter((e) => e.qid === qid && e.auto && teams[e.teamId]);
  if (!got.length) return null;
  return h('div', { class: 'results' },
    got.map((e) => h('span', { class: `result${e.delta < 0 ? ' minus' : ''}`, style: { '--team': teams[e.teamId].color } },
      `${teams[e.teamId].name} ${e.delta > 0 ? '+' : '−'}${Math.abs(e.delta)}`)),
  );
}

// ---------------------------------------------------------------- Handys

function teamById(game, id) {
  return game.teams.find((t) => t.id === id) || null;
}

/** Oben auf dem Frage-Bildschirm: Buzzer frei / wer ist dran / Antwort aufs Handy. */
function renderPhoneTag(game, ps, intro) {
  const first = teamById(game, ps.first);
  if (first) {
    return h('div', { class: 'turn-tag', style: { '--team': first.color } }, '⏳ ', h('strong', {}, first.name), ' antwortet zuerst am Handy');
  }
  if (ps.firstWrong && !intro && !ps.done) {
    return h('div', { class: 'turn-tag phone' }, '📱 Jetzt dürfen alle anderen Teams eintippen!');
  }
  if (ps.mode === 'buzzer') {
    const active = teamById(game, ps.active);
    if (active && !intro) {
      return h('div', { class: 'turn-tag buzzed', style: { '--team': active.color } }, '🔔 ', h('strong', {}, active.name), ' antwortet!');
    }
    return h('div', { class: 'turn-tag phone' }, '📱 Buzzer! Wer es weiß, drückt zuerst');
  }
  const who = ps.kind === 'number' ? 'der nächste Tipp gewinnt' : ps.all ? 'jede richtige Antwort zählt' : 'das erste richtige Team gewinnt';
  return h('div', { class: 'turn-tag phone' }, `📱 Antwort aufs Handy – ${who}`);
}

/** Während der Frage: Buzzer-Reihenfolge bzw. wer schon eingeloggt hat (ohne die Antworten zu verraten). */
function renderPhoneProgress(game, q, cur, ps) {
  if (ps.mode === 'buzzer') {
    const list = cur.phone.buzzes.map((b) => b.teamId);
    if (!list.length) return null;
    return h('div', { class: 'guess-chips phone-chips' },
      list.map((id, i) => {
        const t = teamById(game, id);
        if (!t) return null;
        const wrong = ps.wrong.includes(id);
        return h('span', {
          class: `guess-chip${wrong ? ' wrong' : ''}${id === ps.active ? ' active' : ''}`,
          style: { '--team': t.color }, 'data-flip': `${cur.qid}:b:${id}`,
        }, `${i + 1}. ${t.name}`);
      }),
    );
  }
  if (q.type === 'estimate') return null; // zeigt renderGuessCount
  if (!ps.order.length) return null;
  return h('div', { class: 'guess-chips phone-chips' },
    h('span', { class: 'guess-label' }, `🔒 ${ps.order.length} von ${game.teams.length} eingeloggt`),
    ps.order.map((id, i) => {
      const t = teamById(game, id);
      return t ? h('span', { class: 'guess-chip', style: { '--team': t.color }, 'data-flip': `${cur.qid}:a:${id}` }, `${i + 1}. ${t.name}`) : null;
    }),
  );
}

/** Nach der Auflösung: alle eingeloggten Antworten in der Reihenfolge der Abgabe. */
function renderPhoneAnswers(game, q, cur, ps) {
  if (ps.mode !== 'input' || q.type === 'estimate' || !ps.order.length) return null;
  const unit = q.type === 'audio' ? 'Ausschnitt' : 'Hinweis';
  return h('div', { class: 'phone-answers', 'data-flip': `${cur.qid}:answers` },
    ps.order.map((id, i) => {
      const t = teamById(game, id);
      const a = cur.phone.answers[id];
      if (!t || !a) return null;
      const win = ps.winners.includes(id);
      const right = ps.marked.includes(id);
      return h('div', { class: `pa-row${win ? ' win' : right ? ' right' : ''}`, style: { '--team': t.color, '--d': `${0.3 + i * 0.12}s` } },
        h('span', { class: 'pa-team' }, t.name),
        h('span', { class: 'pa-text' }, a.text, a.second ? ` → ${a.second.text}` : ''),
        h('span', { class: 'pa-when' }, q.type === 'choice'
          ? !isEarlyChoiceAnswer(q, a) ? 'mit Möglichkeiten' : a.second ? (right ? 'ohne Möglichkeiten' : '2. Versuch (75 %)') : 'ohne Möglichkeiten'
          : a.after ? `nach ${unit} ${a.after}` : 'sofort'),
        h('span', { class: 'pa-mark' }, win ? '🏆' : right ? '✔' : '✘'),
      );
    }),
  );
}

function isTestPing(phone, teamId) {
  return Boolean(phone?.testPing && phone.testPing.teamId === teamId && Date.now() - phone.testPing.at < 2000);
}

/** QR-Code zum Mitspielen (am Brett mit Taste Q). */
function renderJoin(game, phone) {
  const clients = phone?.clients || {};
  return h('div', { class: 'join-overlay', 'data-flip': 'join' },
    h('h2', {}, '📱 Mit dem Handy mitspielen'),
    phone?.qr
      ? h('div', { class: 'join-body' },
          qrImage(phone.qr, 'join-qr'),
          h('div', { class: 'join-side' },
            h('p', { class: 'join-step' }, '1. Ins WLAN dieses Laptops gehen'),
            h('p', { class: 'join-step' }, '2. QR-Code scannen oder eintippen:'),
            h('p', { class: 'join-url' }, phone.url.replace(/^http:\/\//, '').replace(/\/$/, '')),
            h('p', { class: 'join-step' }, '3. Euer Team antippen'),
            h('div', { class: 'join-teams' },
              game.teams.map((t) => h('span', {
                class: `join-team${clients[t.id] ? ' on' : ''}${isTestPing(phone, t.id) ? ' ping' : ''}`,
                style: { '--team': t.color },
              }, t.name, clients[t.id] ? ` · 📱${clients[t.id] > 1 ? ` ${clients[t.id]}` : ''}` : '')),
            ),
          ),
        )
      : h('p', { class: 'join-step' }, phone?.error || 'Kein WLAN gefunden – Laptop mit einem WLAN verbinden.'),
  );
}

/** Vollbild-Pausen- / Einlass-Screen am Beamer (Taste W). */
function renderPause(quiz, game, phone) {
  const hasPlayed = Object.values(game.played || {}).some(Boolean);
  const list = ranking(game);
  const hasScores = list.some((e) => e.score > 0);
  const clients = phone?.clients || {};
  return h('div', { class: 'pause-screen', 'data-flip': 'pause' },
    h('div', { class: 'pause-kicker' }, hasPlayed ? '☕ Pause – Gleich geht’s weiter' : 'Gleich geht’s weiter …'),
    h('h1', { class: 'pause-title' }, quiz?.title || 'Bibelquiz'),
    hasScores
      ? h('div', { class: 'pause-scores' },
          list.map(({ team: t, score, rank }) =>
            h('div', { class: `pause-score${isTestPing(phone, t.id) ? ' ping' : ''}`, style: { '--team': t.color } },
              h('span', { class: 'pause-rank' }, `${rank}.`),
              h('span', { class: 'pause-team' }, t.name),
              h('strong', { class: 'pause-pts' }, String(score)),
            ),
          ),
        )
      : null,
    game.phones
      ? phone?.qr
        ? h('div', { class: 'pause-join' },
            qrImage(phone.qr, 'pause-qr'),
            h('div', { class: 'pause-join-side' },
              h('div', { class: 'pause-join-head' }, '📱 Mit dem Handy mitspielen'),
              h('div', { class: 'pause-join-url' }, phone.url.replace(/^http:\/\//, '').replace(/\/$/, '')),
              h('div', { class: 'join-teams' },
                game.teams.map((t) => h('span', {
                  class: `join-team${clients[t.id] ? ' on' : ''}${isTestPing(phone, t.id) ? ' ping' : ''}`,
                  style: { '--team': t.color },
                }, t.name, clients[t.id] ? ` · 📱${clients[t.id] > 1 ? ` ${clients[t.id]}` : ''}` : '')),
              ),
            ),
          )
        : h('p', { class: 'pause-note' }, phone?.error || 'Handy-Server startet …')
      : null,
  );
}

function qrImage(svg, cls) {
  return h('img', { class: cls, alt: 'QR-Code', src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` });
}

// ---------------------------------------------------------------- Fragen

function renderQuestion({ quiz, game, found, mediaUrl }) {
  const { cat, q, isKids } = found;
  const cur = game.current;
  const wrap = h('div', { class: `q-screen phase-${cur.phase} type-${q.type}`, style: { '--cat': cat.color } });

  const joker = isJoker(game, q.id);
  if (joker) wrap.classList.add('joker');
  if (cur.phase === 'intro') {
    wrap.append(
      h('div', { class: `intro${joker ? ' joker' : ''}` },
        joker ? h('div', { class: 'joker-burst' }, Array.from({ length: 12 }, (_, i) => h('i', { style: { '--i': i } }))) : null,
        joker ? h('div', { class: 'joker-title' }, '💎 JOKER!') : null,
        h('div', { class: 'intro-cat' }, cat.name),
        h('div', { class: 'intro-points' }, joker ? `${q.points} × 2` : boardLabel(q)),
        joker ? h('div', { class: 'joker-rule' }, `Richtig: +${jokerPoints(game, q)} · Falsch: −${jokerPenalty(game, q)}`) : null,
        isKids ? h('div', { class: 'intro-kids' }, '🧒 Kinderfrage') : null,
        parentsHelp(game, q) ? h('div', { class: 'intro-kids parents' }, `👪 Eltern raten mit – ${basePoints(game, q)} statt ${q.points} Punkte`) : null,
        renderTurnTag(quiz, game, found, true),
      ),
    );
    return wrap;
  }

  wrap.append(
    h('header', { class: 'q-head' },
      h('span', { class: 'q-cat' }, cat.name),
      isKids ? h('span', { class: 'q-kids' }, parentsHelp(game, q) ? '🧒 Kinderfrage · 👪 Eltern raten mit' : '🧒 Kinderfrage') : null,
      h('span', { class: 'q-points' },
        q.type === 'blitz' ? '⚡ ' + boardLabel(q) : joker ? `💎 ${jokerPoints(game, q)}` : parentsHelp(game, q) ? String(basePoints(game, q)) : boardLabel(q)),
    ),
  );
  if (cur.phase !== 'answer') {
    const tag = renderTurnTag(quiz, game, found);
    if (tag) wrap.append(h('div', { class: 'turn-row' }, tag));
  }

  const body = h('div', { class: 'q-body' });
  const add = (...els) => body.append(...els.filter(Boolean)); // null würde sonst als Text „null“ erscheinen
  wrap.append(body);
  const showAnswer = cur.phase === 'answer';
  if (showAnswer && hasBonus(q) && cur.bonusAsked) wrap.classList.add('bonus-step'); // Platz für die Zusatzfrage

  switch (q.type) {
    case 'emoji':
      add(
        q.prompt ? h('div', { class: 'q-prompt small' }, q.prompt) : null,
        h('div', { class: `emoji-row${showAnswer && hasEmojiNotes(q) ? ' explained' : ''}` },
          q.hints.slice(0, showAnswer ? q.hints.length : cur.step).map((e, i) => {
            const emoji = h('span', { class: `emoji${!showAnswer && i === cur.step - 1 ? ' new' : ''}`, 'data-flip': `${q.id}:h${i}` }, e);
            // bei der Auflösung: unter jedem Emoji, wofür es steht
            if (!showAnswer || !hasEmojiNotes(q)) return emoji;
            return h('span', { class: 'emoji-item' }, emoji, q.hintNotes[i] ? h('span', { class: 'emoji-note new-line' }, q.hintNotes[i]) : null);
          }),
        ),
      );
      break;

    case 'reveal': {
      const hints = q.hints.slice(0, showAnswer ? q.hints.length : cur.step);
      add(
        h('div', { class: `reveal${q.image ? ' with-image' : ''}` },
          q.image ? h('div', { class: 'reveal-image' }, h('img', { src: mediaUrl(q.image), alt: '' })) : null,
          h('div', { class: 'reveal-side' },
            q.prompt ? h('div', { class: 'q-prompt' + (q.image ? ' small' : '') }, q.prompt) : null,
            h('ul', { class: 'hint-list' },
              hints.map((t, i) => h('li', { class: !showAnswer && i === cur.step - 1 ? 'new' : '', 'data-flip': `${q.id}:h${i}` }, t)),
            ),
          ),
        ),
      );
      break;
    }

    case 'audio': {
      const stages = q.audio?.stages || [];
      const playing = cur.audioPlayingUntil > Date.now() || Boolean(cur.audioFull);
      add(
        h('div', { class: 'q-prompt' }, q.prompt || 'Welches Lied ist das?'),
        h('div', { class: `audio-viz${playing ? ' playing' : ''}` },
          h('span', { class: 'note' }, '🎵'),
          h('div', { class: 'bars' }, Array.from({ length: 7 }, () => h('i'))),
        ),
        stages.length
          ? h('div', { class: 'stage-dots' },
              stages.map((s, i) =>
                h('span', { class: i <= cur.audioStage ? 'done' : '' }, `${String(s).replace('.', ',')} s`),
              ),
            )
          : null,
      );
      break;
    }

    case 'blitz':
      add(renderBlitz(quiz, game, q));
      break;

    case 'estimate':
      add(
        h('div', { class: 'tag' }, 'Schätz mal!'),
        q.image ? h('div', { class: 'q-image' }, h('img', { src: mediaUrl(q.image), alt: '' })) : null,
        h('div', { class: 'q-prompt' }, multiline(q.prompt)),
        showAnswer ? null : renderGuessCount(game, cur),
      );
      break;

    case 'choice':
      add(
        h('div', { class: 'tag' }, 'Entweder – oder?'),
        h('div', { class: 'q-prompt' }, multiline(q.prompt)),
        // ⏳ Wählendes Team zuerst: Die Möglichkeiten stehen erst nur auf dessen Handy – am Beamer erst, wenn es falsch lag
        choiceOptionsShown(q, cur) && (showAnswer || !phoneState(quiz, game)?.first)
          ? renderChoices(q, showAnswer)
          : choiceOptionsShown(q, cur)
            ? h('div', { class: 'choice-early' }, '📱 Die Möglichkeiten stehen gerade nur auf dem Handy des wählenden Teams.')
            : h('div', { class: 'choice-early' }, `Wer es ohne Möglichkeiten weiß: +${CHOICE_EARLY_BONUS} Extrapunkte!`),
      );
      break;

    default:
      if (q.image) add(h('div', { class: 'q-image' }, h('img', { src: mediaUrl(q.image), alt: '' })));
      add(h('div', { class: 'q-prompt' }, multiline(q.prompt)));
  }

  const ps = phoneState(quiz, game);
  if (ps && !showAnswer) add(renderPhoneProgress(game, q, cur, ps));

  const extra = extraLines(q, game).slice(0, cur.extra || 0);
  if (extra.length) {
    add(
      h('div', { class: 'extra-lines' },
        extra.map((t, i) => h('div', { class: 'extra-line new-line', 'data-flip': `${q.id}:x${i}` }, t)),
      ),
    );
  }
  if (cur.audioFull && q.type !== 'audio') {
    wrap.append(h('div', { class: 'song-badge' }, h('span', {}, '♫'), h('div', { class: 'bars' }, Array.from({ length: 5 }, () => h('i')))));
  }

  // Feste Teile gleiten beim Weiterschalten mit (siehe swapStage)
  for (const sel of ['.q-prompt', '.audio-viz', '.stage-dots', '.reveal-image', '.q-image', '.tag']) {
    const el = body.querySelector(sel);
    if (el && !el.dataset.flip) el.dataset.flip = `${q.id}:${sel}`;
  }

  if (showAnswer && q.type !== 'blitz') {
    add(
      h('div', { class: 'answer', 'data-flip': `${q.id}:answer` },
        h('div', { class: 'answer-text' }, multiline(answerText(q))),
        q.reference ? h('div', { class: 'answer-ref' }, q.reference) : null,
      ),
      // Zusatzfrage erst nach der Auflösung der Hauptfrage (eigener Schritt), ihre Antwort danach
      hasBonus(q) && cur.bonusAsked
        ? h('div', { class: `answer-bonus${cur.bonusShown ? '' : ' asking'}`, 'data-flip': `${q.id}:bonus` },
            h('div', { class: 'bonus-q' }, `➕ Zusatzfrage (+${q.bonus.points}): `, multiline(q.bonus.question)),
            cur.bonusShown && q.bonus.answer ? h('div', { class: 'bonus-a new-line' }, multiline(q.bonus.answer)) : null,
          )
        : null,
      q.type === 'estimate' ? renderNumberLine(game, q, cur) : null,
      ps ? renderPhoneAnswers(game, q, cur, ps) : null,
      renderResults(game, cur.qid),
    );
    if (cur.source) wrap.append(renderSource(q, mediaUrl, cur.sourcePage || 0, cur.sourceBefore || 0, cur.sourceAfter || 0, !cur.bonusAsked || Boolean(cur.bonusShown)));
  }
  return wrap;
}

// ---------------------------------------------------------------- Quellen-Overlay (Noten / Bibelstelle)

let bible = null; // geladene Bibel (einmal je Fenster)

/** Nach der Auflösung: Noten des Liedes und/oder der Bibeltext als Overlay über der Antwort. */
function renderSource(q, mediaUrl, group = 0, before = 0, after = 0, includeBonus = true) {
  const ref = hasPassage(passageRef(q)) ? passageRef(q) : '';
  const all = q.sheetPages || [];
  const groups = sheetGroups(all, SHEET_PAGES_PER_VIEW);
  const idx = groups[Math.min(group, Math.max(0, groups.length - 1))] || [];
  const sheet = idx.length
    ? h('div', { class: `src-sheet pages-${idx.length}`, style: { '--n': idx.length } },
        idx.map((i, k) => renderSheetPage(all[i], mediaUrl, i, 0.15 + k * 0.12)),
        groups.length > 1 ? h('div', { class: 'src-pageno' }, `Seite ${idx[0] + 1}${idx.length > 1 ? `–${idx[idx.length - 1] + 1}` : ''} von ${all.length}`) : null)
    : q.sheet && isPdf(q.sheet)
      ? h('div', { class: 'src-sheet pdf' }, h('iframe', { src: `${mediaUrl(q.sheet)}#toolbar=0&navpanes=0&view=FitV`, title: 'Noten' }))
      : null;
  const phrases = markPhrases(q, { includeBonus });
  const passage = ref
    ? h('div', {
        class: 'src-passage',
        'data-passage': ref,
        'data-marks': JSON.stringify(phrases),
        'data-before': String(before),
        'data-after': String(after),
      })
    : null;
  if (passage) {
    if (bible) fillPassage(passage, ref, phrases, { before, after });
    else {
      passage.append(h('p', { class: 'src-loading' }, 'Bibelstelle wird geladen …'));
      loadBible().then((b) => {
        bible = b;
        // Die Bühne kann inzwischen neu gezeichnet sein – alle offenen Platzhalter füllen
        for (const el of globalThis.document?.querySelectorAll?.('.src-passage[data-passage]') || []) {
          fillPassage(el, el.dataset.passage, JSON.parse(el.dataset.marks || '[]'), {
            before: Number(el.dataset.before) || 0,
            after: Number(el.dataset.after) || 0,
          });
        }
      });
    }
  }
  return h('div', { class: `source-overlay${sheet && passage ? ' both' : ''}`, 'data-flip': `${q.id}:source` }, passage, sheet);
}

/**
 * Eine Notenseite – zugeschnitten auf den gewählten Ausschnitt, mit gelben Markierungen.
 * Die Seite liegt vergrößert in einem Rahmen mit dem Seitenverhältnis des Ausschnitts.
 */
export function renderSheetPage(p, mediaUrl, i = 0, delay = 0) {
  const file = typeof p === 'string' ? p : p.file;
  const ratio = pageRatio(p);
  const marks = p.marks || [];
  if (!ratio) {
    // Bildgröße unbekannt (alte Daten): ganze Seite wie bisher
    return h('div', { class: 'src-page plain', style: { '--d': `${delay}s` } },
      h('img', { src: mediaUrl(file), alt: `Notenseite ${i + 1}` }));
  }
  const c = p.crop || { x: 0, y: 0, w: 1, h: 1 };
  const pct = (v) => `${(v * 100).toFixed(3)}%`;
  return h('div', { class: 'src-page', style: { '--r': ratio, '--d': `${delay}s` } },
    h('div', {
      class: 'src-page-inner',
      style: { width: pct(1 / c.w), height: pct(1 / c.h), left: pct(-c.x / c.w), top: pct(-c.y / c.h) },
    },
      h('img', { src: mediaUrl(file), alt: `Notenseite ${i + 1}` }),
      marks.map((m, k) => h('div', {
        class: 'src-mark',
        style: { left: pct(m.x), top: pct(m.y), width: pct(m.w), height: pct(m.h), '--md': `${delay + 0.7 + k * 0.35}s` },
      })),
    ),
  );
}

function fillPassage(el, ref, phrases = [], { before = 0, after = 0 } = {}) {
  const parts = passageText(bible, ref, STAGE_VERSES, { before, after });
  if (!parts.length) {
    el.remove();
    return;
  }
  const marked = markPassage(parts, phrases).parts;
  el.passageView = { marked, condensed: condensePassage(marked), mode: null };
  showPassage(el, 'full');
  if (el.isConnected) fitPassage(el);
}

/**
 * Bibeltext zeichnen. mode: 'full' (ganzer Text), 'marked' (nur Verse mit Markierung, Lücken als „…“;
 * ohne Markierung die ersten Verse)
 * oder 'refs' (nur die Stellenangaben – wenn selbst die Kurzfassung nicht auf die Bühne passt).
 */
function showPassage(el, mode) {
  const view = el.passageView;
  view.mode = mode;
  const parts = mode === 'full' ? view.marked : mode === 'marked' ? view.condensed : view.marked.map((p) => ({ ...p, verses: [], cut: false }));
  const chars = parts.reduce((n, p) => n + p.verses.reduce((m, v) => m + v.text.length, 0), 0);
  el.classList.remove('short', 'mid', 'long', 'refs');
  el.classList.add(mode === 'refs' ? 'refs' : chars > 1100 ? 'long' : chars > 550 ? 'mid' : 'short');
  let k = 0;
  el.replaceChildren(
    ...parts.map((p) => h('section', {},
      h('h3', {}, p.title),
      p.verses.length ? h('p', {}, p.verses.map((v) => {
        const inner = [
          v.gap ? '… ' : null,
          h('sup', {}, String(v.n)),
          v.segments.map((s) => (s.mark ? h('mark', { class: 'src-hl', style: { '--md': `${0.8 + k++ * 0.35}s` } }, s.text) : s.text)),
          ' ',
        ];
        return v.context ? h('span', { class: 'src-ctx' }, inner) : inner;
      }), p.cut ? '…' : '') : null,
    )),
    ...(mode === 'refs' ? [h('p', { class: 'src-note' }, 'Der Text ist zu lang für die Bühne – bitte in der Bibel nachlesen.')] : []),
    h('div', { class: 'src-version' }, `Übersetzung: ${bible.name}`),
  );
}

/**
 * Bibeltext auf die Bühne einpassen: erst die Schrift etwas verkleinern (bis 80 %, sonst ist sie am Beamer nicht mehr lesbar), dann nur die markierten Verse,
 * zuletzt nur die Stellenangaben zeigen – so wird unten nichts mehr abgeschnitten.
 */
export function fitPassage(el) {
  const view = el.passageView;
  if (!view || !el.clientHeight) return;
  const over = () => el.scrollHeight > el.clientHeight + 1;
  const modes = ['full', 'marked', 'refs'];
  for (const mode of modes) {
    if (view.mode !== mode) showPassage(el, mode);
    let fs = 1;
    el.style.setProperty('--fs', '1');
    while (over() && fs > 0.8) {
      fs = Math.round((fs - 0.05) * 100) / 100;
      el.style.setProperty('--fs', String(fs));
    }
    if (!over()) return;
  }
}

// ---------------------------------------------------------------- Entweder-Oder

/** Die Möglichkeiten als große Kacheln; nach der Auflösung leuchtet die richtige, die falsche wird durchgestrichen. */
function renderChoices(q, showAnswer) {
  const opts = q.choice.options.map((text, i) => ({ text, i })).filter((o) => o.text.trim());
  const parts = [];
  opts.forEach((o, n) => {
    if (n) parts.push(h('span', { class: 'choice-or' }, 'oder'));
    const state = !showAnswer ? '' : o.i === q.choice.correct ? ' right' : ' wrong';
    parts.push(
      h('div', { class: `choice${state}`, style: { '--d': `${0.15 + n * 0.25}s` }, 'data-flip': `${q.id}:c${o.i}` },
        h('span', { class: 'choice-letter' }, showAnswer ? (state === ' right' ? '✔' : '✘') : choiceLetter(n)),
        h('span', { class: 'choice-text' }, multiline(o.text)),
      ),
    );
  });
  return h('div', { class: `choices n${opts.length}` }, parts);
}

// ---------------------------------------------------------------- Schätzfrage

/** Vor der Auflösung: welche Teams haben schon getippt (ohne die Zahlen zu verraten)? */
function renderGuessCount(game, cur) {
  const g = cur.guesses || {};
  const teams = game.teams.filter((t) => Number.isFinite(g[t.id]));
  if (!teams.length) return null;
  return h('div', { class: 'guess-chips' },
    h('span', { class: 'guess-label' }, `✍ ${teams.length} von ${game.teams.length} Tipps abgegeben`),
    teams.map((t) => h('span', { class: 'guess-chip', style: { '--team': t.color }, 'data-flip': `${cur.qid}:g:${t.id}` }, t.name)),
  );
}

/** Hilfsfunktion: Schilder auf einer Seite kollisionsfrei verteilen (inkl. Abstand zu festen Hindernissen wie der Lösungspille). */
function spreadLabels(group, obstacles, minGap, obsGap, minX, maxX) {
  // Anfangs nahe Hindernisse auf die freiere Seite schieben
  for (const it of group) {
    for (const obs of obstacles) {
      if (Math.abs(it.labelPct - obs) < obsGap) {
        const goLeft = it.axisPct < obs ? obs - obsGap >= minX : obs + obsGap > maxX;
        it.labelPct = goLeft ? Math.max(minX, obs - obsGap) : Math.min(maxX, obs + obsGap);
      }
    }
  }
  for (let pass = 0; pass < 24; pass++) {
    let moved = false;
    group.sort((a, b) => a.labelPct - b.labelPct);
    for (let i = 0; i < group.length - 1; i++) {
      const a = group[i];
      const b = group[i + 1];
      const gap = b.labelPct - a.labelPct;
      if (gap < minGap) {
        const shift = (minGap - gap) / 2;
        a.labelPct = Math.max(minX, a.labelPct - shift);
        b.labelPct = Math.min(maxX, b.labelPct + shift);
        moved = true;
      }
    }
    for (const it of group) {
      for (const obs of obstacles) {
        const diff = it.labelPct - obs;
        if (Math.abs(diff) < obsGap) {
          const goLeft = diff < 0 || (diff === 0 && it.axisPct < obs);
          const target = goLeft ? obs - obsGap : obs + obsGap;
          if (target >= minX && target <= maxX) it.labelPct = target;
          else it.labelPct = goLeft ? Math.min(maxX, obs + obsGap) : Math.max(minX, obs - obsGap);
          moved = true;
        }
      }
      it.labelPct = Math.max(minX, Math.min(maxX, it.labelPct));
    }
    if (!moved) break;
  }
}

/**
 * Berechnet Achsen- und Schild-Positionen (0–100 %) für den Zahlenstrahl.
 * Schützt gegen extreme Ausreißer (gedämpfte Skala) und verhindert Überlappungen
 * zwischen Team-Schildern und der gelben Lösungslinie.
 */
export function numberLineLayout(target, tips) {
  const sorted = [...tips].sort((a, b) => a.value - b.value);
  const unique = [...new Set([target, ...sorted.map((t) => t.value)])].sort((a, b) => a - b);
  const MARGIN = 7;
  const WIDTH = 100 - MARGIN * 2;
  let compressed = false;

  let mapValue;
  if (unique.length === 1) {
    mapValue = () => 50;
  } else {
    const gaps = [];
    for (let i = 0; i < unique.length - 1; i++) gaps.push(unique[i + 1] - unique[i]);
    const sortedGaps = [...gaps].sort((a, b) => a - b);
    const refGap = sortedGaps[Math.floor((sortedGaps.length - 1) / 2)];
    const maxGap = sortedGaps[sortedGaps.length - 1];
    if (unique.length >= 3 && refGap > 0 && maxGap > refGap * 8) {
      compressed = true;
      const visGaps = gaps.map((g) => (g <= refGap * 2 ? g : refGap * (2 + 0.2 * Math.log1p((g - refGap * 2) / refGap))));
      const totalVis = visGaps.reduce((s, g) => s + g, 0);
      const coords = new Map();
      let acc = 0;
      unique.forEach((v, i) => {
        coords.set(v, MARGIN + (acc / totalVis) * WIDTH);
        if (i < visGaps.length) acc += visGaps[i];
      });
      mapValue = (v) => coords.get(v);
    } else {
      const lo = unique[0];
      const hi = unique[unique.length - 1];
      mapValue = (v) => MARGIN + ((v - lo) / (hi - lo)) * WIDTH;
    }
  }

  const targetPct = mapValue(target);
  const MIN_GAP = 14;
  const TARGET_GUARD = 13;

  // Seiten zuweisen: nahe der Lösung bevorzugt unter die Achse (weg von der gelben Pille oben)
  const placed = { above: [{ pct: targetPct, fixed: true }], below: [] };
  const items = sorted.map((t) => {
    const axisPct = mapValue(t.value);
    const distAbove = placed.above.length ? Math.min(...placed.above.map((p) => Math.abs(axisPct - p.pct))) : Infinity;
    const distBelow = placed.below.length ? Math.min(...placed.below.map((p) => Math.abs(axisPct - p.pct))) : Infinity;
    let side;
    if (Math.abs(axisPct - targetPct) < TARGET_GUARD && distBelow >= MIN_GAP) {
      side = 'below';
    } else if (distAbove === distBelow) {
      side = placed.below.length < placed.above.length - 1 ? 'below' : 'above';
    } else {
      side = distBelow > distAbove ? 'below' : 'above';
    }
    const item = { ...t, axisPct, labelPct: axisPct, side, tier: 0 };
    placed[side].push({ pct: axisPct, item });
    return item;
  });

  // Kollisionsfreie horizontale Positionen je Seite; bei Platzmangel auf Ebene 1 staffeln
  for (const side of ['above', 'below']) {
    const sideItems = items.filter((it) => it.side === side);
    if (!sideItems.length) continue;
    const obstacles = side === 'above' ? [targetPct] : [];
    const maxPerTier = Math.floor(88 / MIN_GAP);
    if (sideItems.length + obstacles.length > maxPerTier) {
      sideItems.forEach((it, idx) => { it.tier = idx % 2; });
    }
    for (const tier of [0, 1]) {
      const group = sideItems.filter((it) => it.tier === tier);
      if (!group.length) continue;
      const tierObstacles = side === 'above' && tier === 0 ? obstacles : [];
      spreadLabels(group, tierObstacles, MIN_GAP, TARGET_GUARD, 5, 95);
    }
    // Restkollision auf Ebene 0 (z. B. ganz am Rand nahe Lösung): auf Ebene 1 ausweichen
    const t0 = sideItems.filter((it) => it.tier === 0).sort((a, b) => a.labelPct - b.labelPct);
    let escalated = false;
    for (let i = 0; i < t0.length; i++) {
      const hitsObs = side === 'above' && Math.abs(t0[i].labelPct - targetPct) < TARGET_GUARD - 0.5;
      const hitsPrev = i > 0 && t0[i].labelPct - t0[i - 1].labelPct < MIN_GAP - 0.5;
      if (hitsObs || hitsPrev) {
        t0[i].tier = 1;
        t0[i].labelPct = t0[i].axisPct;
        escalated = true;
      }
    }
    if (escalated) {
      for (const tier of [0, 1]) {
        const group = sideItems.filter((it) => it.tier === tier);
        if (!group.length) continue;
        spreadLabels(group, side === 'above' && tier === 0 ? obstacles : [], MIN_GAP, TARGET_GUARD, 5, 95);
      }
    }
  }

  return { targetPct, items, compressed };
}

function svgEl(tag, attrs = {}) {
  const ns = 'http://www.w3.org/2000/svg';
  const el = typeof document.createElementNS === 'function' ? document.createElementNS(ns, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** Nach der Auflösung: Zahlenstrahl mit allen Tipps; die Lösung fährt ein, der nächste Tipp leuchtet. */
function renderNumberLine(game, q, cur) {
  const target = estimateValue(q);
  const g = cur.guesses || {};
  const tips = game.teams.filter((t) => Number.isFinite(g[t.id])).map((t) => ({ team: t, value: g[t.id] }));
  if (target == null || !tips.length) return null;
  const { targetPct, items, compressed } = numberLineLayout(target, tips);
  const fmt = (v) => v.toLocaleString('de-DE');
  const best = new Set(closestTeams(q, g));
  const hasTier1 = items.some((it) => it.tier > 0);
  const links = svgEl('svg', { class: 'numline-links', viewBox: '0 0 100 100', preserveAspectRatio: 'none' });
  items.forEach((it) => {
    const endY = it.side === 'above' ? (it.tier ? 4 : 32) : (it.tier ? 96 : 68);
    links.append(svgEl('line', { x1: it.axisPct.toFixed(2), y1: 50, x2: it.labelPct.toFixed(2), y2: endY, stroke: it.team.color }));
  });
  return h('div', { class: `numline${compressed ? ' compressed' : ''}${hasTier1 ? ' multi-tier' : ''}`, 'data-flip': `${cur.qid}:numline` },
    h('div', { class: 'numline-axis' },
      links,
      items.map((t) => h('span', { class: 'numline-dot', style: { left: `${t.axisPct}%`, '--team': t.team.color } })),
      items.map((t, i) =>
        h('div', {
          class: `numline-tip ${t.side}${t.tier ? ` tier-${t.tier}` : ''}${best.has(t.team.id) ? ' best' : ''}`,
          style: { left: `${t.labelPct}%`, '--team': t.team.color, '--d': `${i * 0.12}s` },
        },
          h('span', { class: 'tip-name' }, t.team.name),
          h('span', { class: 'tip-value' }, fmt(t.value)),
          best.has(t.team.id) ? h('span', { class: 'tip-diff' }, `${t.value === target ? '🎯 genau!' : `${fmt(Math.abs(t.value - target))} daneben`}`) : null,
        ),
      ),
      h('div', { class: 'numline-target', style: { left: `${targetPct}%` } }, h('span', {}, fmt(target))),
    ),
  );
}

// ---------------------------------------------------------------- Kategorien-Intro

/** Vor dem Spiel: Titel, dann jede Kategorie mit einem erklärenden Satz (wie die Intro-Folien der PowerPoint-Vorlage). */
function renderIntro(quiz, game, phone) {
  const slides = introSlides(quiz, game);
  const step = Math.min(game.intro.step, slides.length - 1);
  const slide = slides[step];
  const cats = quiz.categories;
  const key = `intro:${step}`;

  if (slide.kind === 'title') {
    return h('div', { class: 'cat-intro title', 'data-flip': key },
      h('div', { class: 'ci-kicker' }, 'Bibelquiz'),
      h('h1', { class: 'ci-title' }, quiz.title),
      h('div', { class: 'ci-cats' },
        cats.map((c, i) => h('span', { class: 'ci-cat-chip', style: { '--cat': c.color, '--d': `${0.5 + i * 0.12}s` } }, c.name)),
      ),
      game.teams.length
        ? h('div', { class: 'ci-teams' },
            h('span', { class: 'ci-teams-label' }, 'Heute spielen:'),
            game.teams.map((t, i) => h('span', { class: `ci-team${isTestPing(phone, t.id) ? ' ping' : ''}`, style: { '--team': t.color, '--d': `${0.9 + cats.length * 0.12 + i * 0.1}s` } }, t.name)),
          )
        : null,
      game.phones && phone?.qr
        ? h('div', { class: 'ci-join' }, qrImage(phone.qr, 'ci-qr'), h('span', {}, '📱 Mitspielen:', h('br'), phone.url.replace(/^http:\/\//, '').replace(/\/$/, '')))
        : null,
    );
  }

  if (slide.kind === 'cat') {
    const c = slide.cat;
    const labels = c.questions.map(boardLabel);
    return h('div', { class: 'cat-intro cat', style: { '--cat': c.color }, 'data-flip': key },
      h('div', { class: 'ci-shine' }),
      h('div', { class: 'ci-count' }, `Kategorie ${slide.index + 1} von ${cats.length}`),
      h('h1', { class: 'ci-name', style: { '--fit': introFit(c.name) } }, c.name),
      categoryDescription(c) ? h('p', { class: 'ci-desc' }, categoryDescription(c)) : null,
      c.answerMode === 'all' ? h('div', { class: 'ci-badge' }, '👥 Hier antworten alle Teams gleichzeitig') : null,
      labels.length
        ? h('div', { class: 'ci-points' }, labels.map((l, i) => h('span', { style: { '--d': `${1 + i * 0.1}s` } }, l)))
        : null,
    );
  }

  if (slide.kind === 'kids') {
    return h('div', { class: 'cat-intro extra kids', 'data-flip': key },
      h('div', { class: 'ci-icon' }, '🧒'),
      h('h1', { class: 'ci-name' }, 'Kinderfragen'),
      h('p', { class: 'ci-desc' }, 'Unten am Brett gibt es eine eigene Reihe: Jedes Team darf sie wählen – antworten darf aber nur ein Kind aus dem Team.'),
    );
  }

  const n = game.jokers.length;
  return h('div', { class: 'cat-intro extra joker', 'data-flip': key },
    h('div', { class: 'joker-burst' }, Array.from({ length: 12 }, (_, i) => h('i', { style: { '--i': i } }))),
    h('div', { class: 'ci-icon' }, '💎'),
    h('h1', { class: 'ci-name' }, n === 1 ? 'Ein Jokerfeld' : `${n} Jokerfelder`),
    h('p', { class: 'ci-desc' }, `Irgendwo am Brett ${n === 1 ? 'ist ein Joker' : `sind ${n} Joker`} versteckt – man sieht sie erst beim Aufdecken.`),
    h('div', { class: 'ci-rules' },
      h('span', { class: 'good' }, '✔ Richtig: doppelte Punkte'),
      h('span', { class: 'bad' }, '✘ Falsch: halbe Punkte Abzug'),
    ),
  );
}

/** Schriftgröße, bei der das längste Wort des Kategorienamens in die Bühnenbreite passt. */
function introFit(name) {
  const longest = Math.max(1, ...String(name || '').split(/[\s-]+/).map((w) => [...w].length));
  return `${(88 / (0.62 * longest)).toFixed(2)}cqw`;
}

// ---------------------------------------------------------------- Siegerehrung

/**
 * Plätze werden von hinten nach vorn aufgedeckt (finale.step = Anzahl aufgedeckter Teams).
 * Die ersten drei stehen auf dem Treppchen, alle weiteren darunter.
 */
function renderFinale(game) {
  const list = ranking(game);
  const n = list.length;
  const step = game.finale.step;
  const shown = (i) => i >= n - step; // i = Index in der Rangliste (0 = Erster)
  const winnerShown = step >= n;
  const winners = list.filter((e) => e.rank === 1);

  const slot = (i, cls) => {
    const e = list[i];
    if (!e) return h('div', { class: `podium-slot ${cls} empty` });
    const open = shown(i);
    const isNew = open && i === n - step;
    const tierCls = open ? (e.rank === 1 ? 'first' : e.rank === 2 ? 'second' : 'third') : cls;
    return h('div', {
      class: `podium-slot ${tierCls}${open ? ' open' : ''}${isNew ? ' new' : ''}${e.rank === 1 && open ? ' winner' : ''}`,
      style: { '--team': e.team.color }, 'data-flip': `pod:${e.team.id}:${open}`,
    },
      h('div', { class: 'podium-team' },
        open ? [
          e.rank === 1 ? h('div', { class: 'podium-crown' }, '👑') : null,
          h('div', { class: 'podium-name' }, e.team.name),
          h('div', {
            class: 'podium-score',
            'data-count': e.score,
            'data-count-key': `fin:${e.team.id}`,
            'data-count-delay': e.rank === 1 && isNew ? '1600' : null,
          }, String(e.score)),
        ] : h('div', { class: 'podium-q' }, '?'),
      ),
      h('div', { class: 'podium-block' }, h('span', {}, open ? `${e.rank}.` : '')),
    );
  };

  const rest = list.slice(3).map((e, k) => ({ e, i: k + 3 }));
  const title = winnerShown
      ? (winners.length > 1 ? '🎉 Gleichstand an der Spitze! 🎉' : `🎉 ${winners[0].team.name} gewinnt! 🎉`)
      : step === n - 1 ? '🥁 Und der Sieger ist …' : '🏆 Siegerehrung';
  return h('div', { class: `finale${winnerShown ? ' done' : ''}`, 'data-flip': 'finale' },
    h('h1', { class: 'finale-title', 'data-flip': `fin-title:${title}` }, title),
    h('div', { class: 'podium' }, slot(1, 'second'), slot(0, 'first'), slot(2, 'third')),
    rest.length
      ? h('div', { class: 'finale-rest' },
          rest.map(({ e, i }) =>
            h('div', { class: `rest-row${shown(i) ? ' open' : ''}`, style: { '--team': e.team.color }, 'data-flip': `rest:${e.team.id}:${shown(i)}` },
              shown(i) ? [h('span', { class: 'rest-rank' }, `${e.rank}.`), h('span', { class: 'rest-name' }, e.team.name), h('span', { class: 'rest-score' }, String(e.score))]
                : h('span', { class: 'rest-rank' }, '?'),
            ),
          ),
        )
      : null,
    winnerShown ? renderConfetti(game.teams.map((t) => t.color)) : null,
  );
}

function renderConfetti(colors) {
  const palette = [...colors, '#f2c14e', '#ffffff', '#2ecc71'];
  // Feste Pseudo-Zufallszahlen: Beamer und Vorschau zeigen dasselbe Bild
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  return h('div', { class: 'confetti' },
    Array.from({ length: 90 }, () =>
      h('i', {
        style: {
          left: `${rnd() * 100}%`,
          background: palette[Math.floor(rnd() * palette.length)],
          '--delay': `${1.6 + rnd() * 2.5}s`,
          '--dur': `${2.8 + rnd() * 2.5}s`,
          '--drift': `${(rnd() - 0.5) * 30}cqw`,
          '--spin': `${360 + rnd() * 720}deg`,
          width: `${0.6 + rnd() * 0.8}cqw`,
          height: `${1.2 + rnd() * 1.4}cqh`,
        },
      }),
    ),
  );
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
    const left = b.endsAt ? Math.max(0, Math.ceil((b.endsAt - Date.now()) / 1000)) : b.seconds;
    return h('div', { class: 'blitz running' }, teamTag,
      h('div', { class: `countdown blitz-count${left <= 5 ? ' low' : ''}`, 'data-ends-at': b.endsAt }, String(left)),
      h('div', { class: 'blitz-sub' }, `✔ ${b.correct} richtig`),
    );
  }
  const pts = currentPoints(quiz, game);
  const recap = blitzRecap(quiz, q, b);
  return h('div', { class: `blitz done${recap ? ' with-recap' : ''}` }, teamTag,
    h('div', { class: 'blitz-big stop' }, 'STOP'),
    h('div', { class: 'blitz-sub' }, `${b.correct} richtig × ${q.blitz?.pointsPerCorrect || 0} = ${pts} Punkte`),
    recap,
  );
}

/** Nach Ablauf der Zeit: die gelesenen Fragen mit Lösung – richtige grün, falsche rot. */
function blitzRecap(quiz, q, b) {
  const items = blitzRoundItems(quiz, q, b.start);
  const read = (b.results || []).map((ok, i) => ({ ok, it: items[i] })).filter((x) => x.it);
  if (!read.length) return null;
  const cols = read.length > 16 ? 3 : read.length > 6 ? 2 : 1;
  return h('ol', { class: `blitz-recap cols-${cols}${read.length > 24 ? ' many' : ''}` },
    read.map(({ ok, it }) => h('li', { class: ok ? 'ok' : 'wrong' },
      h('span', { class: 'mark' }, ok ? '✔' : '✗'),
      h('span', { class: 'bq' }, it.q),
      h('span', { class: 'ba' }, it.a),
    )),
  );
}

// ---------------------------------------------------------------- Timer & Punkte

/**
 * ⏱ Timer als Balken am unteren Rand, der leer läuft (wie auf den Handys), rechts daneben die Restsekunden.
 * Er hat einen eigenen Streifen (.has-timer in stage.css): Frage und Brett rücken darüber, nichts wird verdeckt.
 */
function renderTimer(timer) {
  const total = Math.max(1, timer.seconds * 1000);
  const ms = timer.done ? 0 : timer.paused ? Math.min(total, timer.left) : (timer.endsAt ? Math.min(total, Math.max(0, timer.endsAt - Date.now())) : total);
  const left = Math.ceil(ms / 1000);
  return h('div', { class: `timer-strip${timer.done ? ' done' : ''}${timer.paused ? ' paused' : ''}` },
    // Negative Verzögerung: nach jedem Neuzeichnen läuft der Balken an der richtigen Stelle weiter
    h('div', { class: 'timer-track' }, h('i', { style: { '--total': `${total}ms`, '--gone': `${ms - total}ms` } })),
    h('span', { class: `countdown${left <= 5 ? ' low' : ''}`, 'data-ends-at': timer.paused ? null : timer.endsAt }, String(left)),
  );
}

function renderScores(game) {
  const list = ranking(game);
  const max = Math.max(1, ...list.map((e) => Math.abs(e.score)));
  const lead = list[0]?.score > 0 ? list[0].score : null;
  return h('div', { class: 'scores-overlay', 'data-flip': 'scores' },
    h('h2', {}, 'Punktestand'),
    h('div', { class: 'scores-list' },
      list.map(({ team: t, score, rank }) =>
        h('div', { class: `score-row${score === lead ? ' lead' : ''}`, style: { '--team': t.color }, 'data-flip': `score:${t.id}` },
          h('span', { class: 'score-rank' }, `${rank}.`),
          h('span', { class: 'score-name' }, score === lead ? h('span', { class: 'crown' }, '👑 ') : null, t.name),
          h('span', { class: 'score-bar' }, h('i', { 'data-bar': `bar:${t.id}`, style: { '--w': `${Math.max(4, (Math.max(0, score) / max) * 100)}%` } })),
          h('span', { class: 'score-value', 'data-count': score, 'data-count-key': `score:${t.id}` }, String(score)),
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
