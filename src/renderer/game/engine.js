// Spiel-Engine: hält den Spielstand und führt alle Aktionen aus.
// Nur das steuernde Fenster (Moderation bzw. Einzelbildschirm) besitzt eine Engine;
// das Beamer-Fenster bekommt nur den Zustand geschickt und zeichnet ihn.

import { newId } from '../../shared/model.js';
import { SoundPlayer } from './sound.js';

export const TEAM_COLORS = ['#E8731A', '#0F8B8D', '#C2185B', '#6A9A1F', '#5E35B1', '#D4A017', '#1565C0', '#8D6E63'];
export const DEFAULT_TIMER_SECONDS = 30;

export function createGame(quiz, { teams, kids }) {
  return {
    id: newId('game'),
    quizId: quiz.id,
    startedAt: new Date().toISOString(),
    kids: Boolean(kids),
    teams: teams.map((t, i) => ({ id: t.id || newId('team'), name: t.name, color: t.color || TEAM_COLORS[i % TEAM_COLORS.length] })),
    played: {},
    log: [],
    current: null,
    timer: null,
    showScores: false,
  };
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
  return found.q.points;
}

export class GameEngine {
  constructor(quiz, game, { onChange, mediaUrl }) {
    this.quiz = quiz;
    this.game = game;
    this.onChange = onChange;
    this.sound = new SoundPlayer(mediaUrl);
    this.saveTimer = null;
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
    this.game.current = { qid, phase: 'intro', step: 0, audioStage: -1, audioPlayingUntil: 0, blitz: null };
    if (found.q.type === 'blitz') {
      this.game.current.blitz = { teamId: null, correct: 0, index: 0, results: [], endsAt: 0, seconds: this.blitzSeconds(found.q) };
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
    if (done) this.game.played[cur.qid] = true;
    this.sound.stop();
    this.game.current = null;
    this.game.timer = null;
    this.changed();
  }

  setPlayed(qid, played) {
    if (played) this.game.played[qid] = true;
    else delete this.game.played[qid];
    this.changed();
  }

  // ---------- Punkte ----------

  award(teamId, delta, reason = '') {
    if (!this.game.teams.some((t) => t.id === teamId) || !delta) return;
    this.game.log.push({ id: newId('e'), teamId, delta, qid: this.game.current?.qid || null, reason, at: Date.now() });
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
    this.game.log.pop();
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
    cur.phase = 'question';
    cur.audioStage = Math.max(cur.audioStage, i);
    cur.audioPlayingUntil = Date.now() + seconds * 1000;
    this.sound.playClip(q.audio.file, Number(q.audio.start) || 0, seconds);
    this.changed();
  }

  replayAudio() {
    const cur = this.game.current;
    if (cur) this.playAudioStage(Math.max(0, cur.audioStage));
  }

  /** Ganzes Lied ab Startpunkt (z. B. nach der Auflösung). */
  playFullSong() {
    const q = this.currentQuestion?.q;
    if (q?.type === 'audio' && q.audio?.file) this.sound.playClip(q.audio.file, Number(q.audio.start) || 0, 0);
  }

  stopAudio() {
    this.sound.stop();
    if (this.game.current) this.game.current.audioPlayingUntil = 0;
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
