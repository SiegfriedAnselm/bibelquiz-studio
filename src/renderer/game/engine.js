// Spiel-Engine: hält den Spielstand und führt alle Aktionen aus.
// Nur das steuernde Fenster (Moderation bzw. Einzelbildschirm) besitzt eine Engine;
// das Beamer-Fenster bekommt nur den Zustand geschickt und zeichnet ihn.

import { newId, halfPoints, songFile, estimateValue, parseNumber } from '../../shared/model.js';

export { parseNumber };
import { SoundPlayer } from './sound.js';

export const TEAM_COLORS = ['#E8731A', '#0F8B8D', '#C2185B', '#6A9A1F', '#5E35B1', '#D4A017', '#1565C0', '#8D6E63'];
export const DEFAULT_TIMER_SECONDS = 30;

export function createGame(quiz, { teams, kids, startTeam = 0, jokers = true, intro = false }) {
  const list = teams.map((t, i) => ({ id: t.id || newId('team'), name: t.name, color: t.color || TEAM_COLORS[i % TEAM_COLORS.length] }));
  return {
    jokers: jokers ? pickJokers(quiz, list.length) : [],
    finale: null,
    intro: intro ? { step: 0 } : null,
    id: newId('game'),
    quizId: quiz.id,
    startedAt: new Date().toISOString(),
    kids: Boolean(kids),
    teams: list,
    turnTeamId: (list[startTeam] || list[0])?.id || null,
    played: {},
    log: [],
    current: null,
    timer: null,
    showScores: false,
    flash: null,
  };
}

/**
 * Jokerfelder: so viele wie Teams, zufällig verteilt – möglichst in verschiedenen Kategorien.
 * Nur normale Felder, bei denen das wählende Team antwortet (keine Kinderfragen, Blitzrunden oder „Alle Teams“).
 */
export function pickJokers(quiz, count, random = Math.random) {
  const pool = [];
  for (const cat of quiz.categories) {
    if (cat.answerMode === 'all') continue;
    for (const q of cat.questions) if (q.type !== 'blitz' && q.points > 0) pool.push({ cat: cat.id, id: q.id });
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked = [];
  const usedCats = new Set();
  for (const p of pool) {
    if (picked.length >= count) break;
    if (!usedCats.has(p.cat)) { picked.push(p.id); usedCats.add(p.cat); }
  }
  for (const p of pool) {
    if (picked.length >= count) break;
    if (!picked.includes(p.id)) picked.push(p.id);
  }
  return picked;
}

/**
 * Folien des Kategorien-Intros: Titel → jede Kategorie mit einem Satz → Kinderfragen → Jokerfelder.
 * Danach geht es zum Brett.
 */
export function introSlides(quiz, game) {
  const slides = [{ kind: 'title' }];
  quiz.categories.forEach((cat, i) => slides.push({ kind: 'cat', cat, index: i }));
  if (game.kids && quiz.categories.some((c) => c.kidsQuestions.length)) slides.push({ kind: 'kids' });
  if (game.jokers?.length) slides.push({ kind: 'joker' });
  return slides;
}

export function isJoker(game, qid) {
  return Boolean(qid && game.jokers?.includes(qid));
}

/** Punkte für ein richtiges Ergebnis: beim Joker doppelt. */
export function jokerPoints(game, q) {
  return isJoker(game, q.id) ? q.points * 2 : q.points;
}

/** Abzug bei falscher Antwort auf einem Jokerfeld (halbe Punkte), sonst 0. */
export function jokerPenalty(game, q) {
  return isJoker(game, q.id) ? halfPoints(q.points) : 0;
}

/**
 * Rangliste: Teams absteigend nach Punkten, gleiche Punktzahl = gleicher Platz.
 * Liefert [{ team, score, rank }].
 */
export function ranking(game) {
  const scores = teamScores(game);
  const sorted = [...game.teams].sort((a, b) => scores[b.id] - scores[a.id]);
  return sorted.map((team) => ({
    team,
    score: scores[team.id],
    rank: 1 + sorted.filter((t) => scores[t.id] > scores[team.id]).length,
  }));
}

/** Schätzfrage: welche Teams liegen am nächsten an der Lösung? */
export function closestTeams(q, guesses) {
  const target = estimateValue(q);
  if (target == null || !guesses) return [];
  const entries = Object.entries(guesses).filter(([, v]) => Number.isFinite(v));
  if (!entries.length) return [];
  const best = Math.min(...entries.map(([, v]) => Math.abs(v - target)));
  return entries.filter(([, v]) => Math.abs(v - target) === best).map(([id]) => id);
}

export function findQuestion(quiz, qid) {
  for (const cat of quiz.categories) {
    let i = cat.questions.findIndex((q) => q.id === qid);
    if (i >= 0) return { cat, q: cat.questions[i], isKids: false, index: i };
    i = cat.kidsQuestions.findIndex((q) => q.id === qid);
    if (i >= 0) return { cat, q: cat.kidsQuestions[i], isKids: true, index: i };
  }
  return null;
}

export function teamScores(game) {
  const scores = Object.fromEntries(game.teams.map((t) => [t.id, 0]));
  for (const e of game.log) if (e.teamId in scores) scores[e.teamId] += e.delta;
  return scores;
}

/** Antwortet nur das wählende Team ('team') oder alle Teams ('all')? */
export function answerMode(found) {
  return found?.cat?.answerMode === 'all' ? 'all' : 'team';
}

/**
 * Bewertungsstand der offenen Frage (für Moderation und Bühne):
 *  - mode       'team' | 'all'
 *  - first      'correct' | 'wrong' | null   (Antwort des Teams, das dran ist)
 *  - stealOpen  andere Teams dürfen gerade antworten (halbe Punkte)
 *  - picking    Teams können gerade als richtig markiert werden (Klau-Runde oder „Alle Teams“)
 */
export function judgeState(quiz, game) {
  const cur = game.current;
  const found = cur ? findQuestion(quiz, cur.qid) : null;
  if (!found || found.q.type === 'blitz') return null;
  const mode = answerMode(found);
  const j = cur.judge || {};
  const stealOpen = mode === 'team' && Boolean(j.steal);
  return {
    mode,
    first: j.first || null,
    stealOpen,
    picking: !j.done && (stealOpen || (mode === 'all' && cur.phase !== 'intro')),
    others: j.others || [],
    done: Boolean(j.done),
  };
}

/** Wie viele Hinweise/Stufen hat die Frage (für "Weiter")? */
export function stepCount(q) {
  if (q.type === 'audio') return q.audio?.stages?.length || 0;
  if (q.type === 'emoji' || q.type === 'reveal') return q.hints.length;
  return 0;
}

/** Punkte, die gerade vergeben würden. */
export function currentPoints(quiz, game) {
  const cur = game.current;
  if (!cur) return 0;
  const found = findQuestion(quiz, cur.qid);
  if (!found) return 0;
  if (found.q.type === 'blitz') return (cur.blitz?.correct || 0) * (found.q.blitz?.pointsPerCorrect || 0);
  return jokerPoints(game, found.q);
}

export class GameEngine {
  constructor(quiz, game, { onChange, mediaUrl }) {
    this.quiz = quiz;
    this.game = game;
    this.onChange = onChange;
    this.sound = new SoundPlayer(mediaUrl);
    this.saveTimer = null;
    // Ältere Spielstände kennen noch kein „Team ist dran“
    if (!game.teams.some((t) => t.id === game.turnTeamId)) game.turnTeamId = game.teams[0]?.id || null;
    game.jokers ||= [];
    game.finale ||= null;
    game.intro ||= null;
    this.sound.onClipEnded = () => {
      if (this.game.current?.audioFull) {
        this.game.current.audioFull = false;
        this.changed();
      }
    };
    this.tick = setInterval(() => this.checkTimers(), 200);
  }

  dispose() {
    clearInterval(this.tick);
    this.sound.stop();
    this.flushSave();
  }

  // ---------- Grundlagen ----------

  changed() {
    this.onChange?.(this.game);
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushSave(), 300);
  }

  flushSave() {
    clearTimeout(this.saveTimer);
    window.studio.saveGame(this.quiz.id, this.game).catch((err) => console.error('Speichern fehlgeschlagen', err));
  }

  get currentQuestion() {
    return this.game.current ? findQuestion(this.quiz, this.game.current.qid) : null;
  }

  // ---------- Fragen ----------

  openQuestion(qid) {
    const found = findQuestion(this.quiz, qid);
    if (!found) return;
    this.sound.stop();
    this.game.current = { qid, phase: 'intro', step: 0, extra: 0, audioStage: -1, audioPlayingUntil: 0, audioFull: false, blitz: null, judge: null };
    this.game.flash = null;
    this.game.finale = null;
    this.game.intro = null;
    if (isJoker(this.game, qid)) this.sound.playJingle('joker');
    if (found.q.type === 'blitz') {
      this.game.current.blitz = { teamId: this.game.turnTeamId || null, correct: 0, index: 0, results: [], endsAt: 0, seconds: this.blitzSeconds(found.q) };
    }
    this.game.timer = null;
    this.changed();
  }

  blitzSeconds(q) {
    return Number(q.blitz?.seconds) || Number(this.quiz.settings.blitzSeconds) || DEFAULT_TIMER_SECONDS;
  }

  /** Weiter: Frage zeigen → Hinweise/Audio-Stufen → Antwort. */
  next() {
    const cur = this.game.current;
    const found = this.currentQuestion;
    if (!cur || !found) return;
    const { q } = found;

    if (q.type === 'blitz') return this.blitzNext();

    if (cur.phase === 'intro') {
      cur.phase = 'question';
      cur.step = 0;
    } else if (cur.phase === 'question') {
      if (judgeState(this.quiz, this.game)?.picking) return this.finishJudging();
      if (q.type === 'audio') {
        if (cur.audioStage < stepCount(q) - 1 && q.audio?.file) {
          this.playAudioStage(cur.audioStage + 1);
          return;
        }
        this.sound.stop();
        cur.phase = 'answer';
      } else if (cur.step < stepCount(q)) {
        cur.step += 1;
      } else {
        cur.phase = 'answer';
      }
    } else if (cur.phase === 'answer') {
      return this.closeQuestion();
    }
    this.changed();
  }

  back() {
    const cur = this.game.current;
    const found = this.currentQuestion;
    if (!cur || !found) return;
    if (found.q.type === 'blitz') return; // Blitzrunde läuft nicht rückwärts
    if (cur.phase === 'answer') cur.phase = 'question';
    else if (cur.phase === 'question' && cur.step > 0) cur.step -= 1;
    else if (cur.phase === 'question') cur.phase = 'intro';
    this.changed();
  }

  /** Zurück zum Brett. Feld gilt als gespielt, sobald die Antwort gezeigt wurde. */
  closeQuestion() {
    const cur = this.game.current;
    if (!cur) return;
    const found = this.currentQuestion;
    const done = cur.phase === 'answer' || (found?.q.type === 'blitz' && cur.phase !== 'intro' && cur.phase !== 'ready');
    if (done) {
      this.game.played[cur.qid] = true;
      this.advanceTurn();
    }
    this.sound.stop();
    this.game.current = null;
    this.game.timer = null;
    this.game.flash = null;
    this.changed();
  }

  // ---------- Wer ist dran? ----------

  get turnTeam() {
    return this.game.teams.find((t) => t.id === this.game.turnTeamId) || null;
  }

  setTurn(teamId) {
    if (!this.game.teams.some((t) => t.id === teamId)) return;
    this.game.turnTeamId = teamId;
    const b = this.game.current?.blitz;
    if (b && this.game.current.phase === 'intro') b.teamId = teamId;
    this.changed();
  }

  /** Nächstes Team ist dran (reihum). */
  advanceTurn() {
    const teams = this.game.teams;
    if (!teams.length) return;
    const i = teams.findIndex((t) => t.id === this.game.turnTeamId);
    this.game.turnTeamId = teams[(i + 1) % teams.length].id;
  }

  // ---------- Richtig / Falsch ----------

  flash(kind) {
    this.game.flash = { kind, at: Date.now() };
    this.sound.playJingle(kind);
  }

  /** Antwort des Teams, das dran ist, bewerten. Richtig → Punkte automatisch buchen. */
  judge(correct) {
    const cur = this.game.current;
    const found = this.currentQuestion;
    const st = judgeState(this.quiz, this.game);
    if (!cur || !found || !st || st.mode !== 'team' || st.first) return;
    const { q } = found;
    if (q.type === 'audio') this.stopAudioSilently();
    cur.judge = { first: correct ? 'correct' : 'wrong', steal: false, others: [], done: false };
    const team = this.turnTeam;
    if (correct) {
      const pts = jokerPoints(this.game, q);
      if (team && pts) this.award(team.id, pts, isJoker(this.game, q.id) ? 'Joker: doppelt' : 'richtig', true);
      cur.judge.done = true;
      cur.phase = 'answer';
      this.flash('good');
    } else {
      const minus = jokerPenalty(this.game, q);
      if (team && minus) this.award(team.id, -minus, 'Joker: Abzug', true);
      this.flash('bad');
      if (q.othersCanAnswer && this.game.teams.length > 1) {
        cur.judge.steal = true;
        if (cur.phase === 'intro') cur.phase = 'question';
      } else {
        cur.judge.done = true;
        cur.phase = 'answer';
      }
    }
    this.changed();
  }

  /** Klau-Runde bzw. „Alle Teams“: ein Team als richtig markieren oder die Markierung zurücknehmen. */
  toggleTeamCorrect(teamId) {
    const cur = this.game.current;
    const found = this.currentQuestion;
    const st = judgeState(this.quiz, this.game);
    if (!cur || !found || !st?.picking) return;
    if (st.stealOpen && teamId === this.game.turnTeamId) return;
    if (!this.game.teams.some((t) => t.id === teamId)) return;
    cur.judge ||= { first: null, steal: false, others: [], done: false };
    const others = cur.judge.others;
    const i = others.indexOf(teamId);
    if (i >= 0) {
      others.splice(i, 1);
      const k = this.game.log.findLastIndex((e) => e.qid === cur.qid && e.teamId === teamId && e.auto);
      if (k >= 0) this.game.log.splice(k, 1);
    } else {
      others.push(teamId);
      const pts = st.stealOpen ? halfPoints(found.q.points) : found.q.points;
      if (pts) this.award(teamId, pts, st.stealOpen ? 'halbe Punkte' : 'richtig', true);
    }
    this.changed();
  }

  /** Klau-Runde / „Alle Teams“ abschließen und die Antwort zeigen. */
  finishJudging() {
    const cur = this.game.current;
    const st = judgeState(this.quiz, this.game);
    if (!cur || !st?.picking) return;
    cur.judge ||= { first: null, steal: false, others: [], done: false };
    // Schätzfrage mit Tipps: hat niemand ein Team angekreuzt, bekommt der nächste Tipp die Punkte.
    const q = this.currentQuestion?.q;
    if (q?.type === 'estimate' && !cur.judge.others.length && cur.guesses) {
      const ids = closestTeams(q, cur.guesses).filter((id) => !(st.stealOpen && id === this.game.turnTeamId));
      for (const id of ids) this.toggleTeamCorrect(id);
      st.others = cur.judge.others;
    }
    cur.judge.steal = false;
    cur.judge.done = true;
    if (q?.type === 'audio') this.stopAudioSilently();
    cur.phase = 'answer';
    if (st.others.length) this.flash('good');
    else if (st.mode === 'all') this.flash('bad');
    this.changed();
  }

  /** Bewertung der offenen Frage zurücknehmen (inkl. automatisch gebuchter Punkte). */
  resetJudging() {
    const cur = this.game.current;
    if (!cur?.judge) return;
    this.game.log = this.game.log.filter((e) => !(e.qid === cur.qid && e.auto));
    cur.judge = null;
    this.game.flash = null;
    if (cur.phase === 'answer') cur.phase = 'question';
    this.changed();
  }

  // ---------- Schätzfrage: Tipps der Teams ----------

  /** Tipp eines Teams eintragen (null/leer = löschen). */
  setGuess(teamId, value) {
    const cur = this.game.current;
    if (!cur || this.currentQuestion?.q.type !== 'estimate') return;
    if (!this.game.teams.some((t) => t.id === teamId)) return;
    cur.guesses ||= {};
    const n = typeof value === 'number' ? value : parseNumber(value);
    if (Number.isFinite(n)) cur.guesses[teamId] = n;
    else delete cur.guesses[teamId];
    if (cur.phase === 'intro') cur.phase = 'question';
    this.changed();
  }

  /** Schätzfrage: die Teams mit dem nächsten Tipp als richtig markieren. */
  pickClosest() {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    const st = judgeState(this.quiz, this.game);
    if (!cur || q?.type !== 'estimate' || !st?.picking) return;
    for (const id of closestTeams(q, cur.guesses)) {
      if (st.stealOpen && id === this.game.turnTeamId) continue;
      if (!(cur.judge?.others || []).includes(id)) this.toggleTeamCorrect(id);
    }
  }

  // ---------- Kategorien-Intro ----------

  /** Intro starten bzw. beenden (nur am Brett). */
  toggleIntro(on) {
    const want = on ?? !this.game.intro;
    if (want && this.game.current) this.closeQuestion();
    this.game.intro = want ? { step: 0 } : null;
    if (want) {
      this.game.finale = null;
      this.game.showScores = false;
      this.sound.playJingle('reveal');
    }
    this.changed();
  }

  /** Nächste/vorige Intro-Folie; nach der letzten geht es zum Brett. */
  introStep(delta = 1) {
    const intro = this.game.intro;
    if (!intro) return;
    const total = introSlides(this.quiz, this.game).length;
    const step = intro.step + delta;
    if (step >= total) return this.toggleIntro(false);
    if (step < 0) return;
    intro.step = step;
    if (delta > 0) this.sound.playJingle('reveal');
    this.changed();
  }

  // ---------- Siegerehrung ----------

  /** Siegerehrung starten bzw. beenden (nur am Brett). */
  toggleFinale(on) {
    const want = on ?? !this.game.finale;
    if (want && this.game.current) this.closeQuestion();
    this.game.finale = want ? { step: 0 } : null;
    if (want) this.game.intro = null;
    this.game.showScores = false;
    if (want) this.sound.playJingle('drumroll');
    this.changed();
  }

  /** Siegerehrung: nächsten Platz aufdecken (von hinten nach vorn). */
  finaleStep(delta = 1) {
    const f = this.game.finale;
    if (!f) return;
    const total = this.game.teams.length;
    const step = Math.max(0, Math.min(total, f.step + delta));
    if (step === f.step) return;
    f.step = step;
    if (delta > 0) this.sound.playJingle(step === total ? 'fanfare' : 'reveal');
    this.changed();
  }

  setPlayed(qid, played) {
    if (played) this.game.played[qid] = true;
    else delete this.game.played[qid];
    this.changed();
  }

  // ---------- Punkte ----------

  award(teamId, delta, reason = '', auto = false) {
    if (!this.game.teams.some((t) => t.id === teamId) || !delta) return;
    const e = { id: newId('e'), teamId, delta, qid: this.game.current?.qid || null, reason, at: Date.now() };
    if (auto) e.auto = true;
    this.game.log.push(e);
    this.changed();
  }

  awardCurrent(teamIndex, sign = 1) {
    const team = this.game.teams[teamIndex];
    if (!team) return;
    const pts = currentPoints(this.quiz, this.game);
    if (pts) this.award(team.id, sign * pts, sign > 0 ? 'richtig' : 'abgezogen');
  }

  awardBonus(teamIndex) {
    const team = this.game.teams[teamIndex];
    const q = this.currentQuestion?.q;
    if (team && q?.bonus?.points) this.award(team.id, q.bonus.points, 'Bonus');
  }

  undo() {
    if (!this.game.log.length) return;
    const e = this.game.log.pop();
    const j = this.game.current?.judge;
    if (e.auto && j && e.qid === this.game.current.qid) j.others = j.others.filter((id) => id !== e.teamId);
    this.changed();
  }

  /** Punkte, die beim aktuell offenen Feld schon gebucht wurden (für die Anzeige). */
  awardsForCurrent() {
    const qid = this.game.current?.qid;
    return qid ? this.game.log.filter((e) => e.qid === qid) : [];
  }

  toggleScores(force) {
    this.game.showScores = force ?? !this.game.showScores;
    this.changed();
  }

  setKids(on) {
    this.game.kids = Boolean(on);
    this.changed();
  }

  // ---------- Timer ----------

  toggleTimer(seconds = DEFAULT_TIMER_SECONDS) {
    if (this.game.timer) this.game.timer = null;
    else this.game.timer = { endsAt: Date.now() + seconds * 1000, seconds, done: false };
    this.changed();
  }

  checkTimers() {
    const now = Date.now();
    const t = this.game.timer;
    if (t && !t.done && now >= t.endsAt) {
      t.done = true;
      this.sound.playEffect(this.quiz.settings.sounds.stop);
      this.changed();
    }
    const cur = this.game.current;
    if (cur?.phase === 'running' && cur.blitz && now >= cur.blitz.endsAt) this.blitzStop();
    if (cur && cur.audioPlayingUntil && now >= cur.audioPlayingUntil) {
      cur.audioPlayingUntil = 0;
      this.changed();
    }
  }

  // ---------- Audio (Ohrwurm) ----------

  playAudioStage(stage) {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    if (!cur || q?.type !== 'audio' || !q.audio?.file) return;
    const stages = q.audio.stages || [];
    const i = Math.max(0, Math.min(stage, stages.length - 1));
    const seconds = Number(stages[i]) || 3;
    if (cur.phase === 'intro') cur.phase = 'question';
    cur.audioFull = false;
    cur.audioStage = Math.max(cur.audioStage, i);
    cur.audioPlayingUntil = Date.now() + seconds * 1000;
    this.sound.playClip(q.audio.file, Number(q.audio.start) || 0, seconds);
    this.changed();
  }

  replayAudio() {
    const cur = this.game.current;
    if (cur) this.playAudioStage(Math.max(0, cur.audioStage));
  }

  /** Ganzes Lied von Anfang an (z. B. nach der Auflösung oder wenn keiner draufkommt) – bei jedem Fragetyp mit Lieddatei. */
  playFullSong() {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    const file = songFile(q);
    if (!cur || !file) return;
    if (cur.phase === 'intro') cur.phase = 'question';
    cur.audioPlayingUntil = 0;
    cur.audioFull = true;
    this.sound.playClip(file, 0, 0);
    this.changed();
  }

  // ---------- Zusatzhilfe ----------

  /** Nächste Zeile der Zusatzhilfe einblenden (delta = 1) bzw. die letzte wieder ausblenden (delta = -1). */
  showExtra(delta = 1) {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    const total = q?.extraHints?.length || 0;
    if (!cur || !total) return;
    const next = Math.max(0, Math.min(total, (cur.extra || 0) + delta));
    if (next === (cur.extra || 0)) return;
    cur.extra = next;
    if (cur.phase === 'intro') cur.phase = 'question';
    this.changed();
  }

  stopAudioSilently() {
    this.sound.stop();
    if (this.game.current) Object.assign(this.game.current, { audioPlayingUntil: 0, audioFull: false });
  }

  stopAudio() {
    this.stopAudioSilently();
    this.changed();
  }

  // ---------- Blitzrunde ----------
  // Phasen: intro → ready ("Bereit?") → running (Countdown) → result → answer (= Punkte buchen)

  blitzNext() {
    const cur = this.game.current;
    if (cur.phase === 'intro') cur.phase = 'ready';
    else if (cur.phase === 'ready') return this.blitzStart();
    else if (cur.phase === 'running') return this.blitzCorrect();
    else if (cur.phase === 'result') cur.phase = 'answer';
    else if (cur.phase === 'answer') return this.closeQuestion();
    this.changed();
  }

  blitzSetTeam(teamId) {
    const b = this.game.current?.blitz;
    if (!b) return;
    b.teamId = teamId;
    this.changed();
  }

  blitzStart() {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    if (!cur?.blitz || q?.type !== 'blitz') return;
    Object.assign(cur.blitz, { correct: 0, index: 0, results: [], endsAt: Date.now() + cur.blitz.seconds * 1000 });
    cur.phase = 'running';
    this.sound.playEffect(this.quiz.settings.sounds.start);
    this.changed();
  }

  blitzAnswer(correct) {
    const cur = this.game.current;
    if (cur?.phase !== 'running') return;
    const items = this.currentQuestion.q.blitz?.items || [];
    cur.blitz.results.push(correct);
    if (correct) cur.blitz.correct += 1;
    cur.blitz.index += 1;
    if (items.length && cur.blitz.index >= items.length) return this.blitzStop();
    this.changed();
  }

  blitzCorrect() {
    this.blitzAnswer(true);
  }

  blitzSkip() {
    this.blitzAnswer(false);
  }

  blitzStop() {
    const cur = this.game.current;
    if (cur?.phase !== 'running') return;
    cur.phase = 'result';
    cur.blitz.endsAt = Date.now();
    this.sound.playEffect(this.quiz.settings.sounds.stop);
    this.changed();
  }

  /** Blitzrunden-Ergebnis von Hand korrigieren (+1/-1). */
  blitzAdjust(delta) {
    const b = this.game.current?.blitz;
    if (!b) return;
    b.correct = Math.max(0, b.correct + delta);
    this.changed();
  }
}
