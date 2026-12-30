// Spiel-Engine: hält den Spielstand und führt alle Aktionen aus.
// Nur das steuernde Fenster (Moderation bzw. Einzelbildschirm) besitzt eine Engine;
// das Beamer-Fenster bekommt nur den Zustand geschickt und zeichnet ihn.

import { boardLabel, choiceEarlyAllowed, newId, halfPoints, songClip, audioClips, estimateValue, parseNumber, phoneModeFor, choiceCorrect, answerText, passageRef, sheetGroups, CHOICE_EARLY_BONUS, parentsPoints, blitzStackStart, blitzRoundItems, usesBlitzStack } from '../../shared/model.js';
import { hasPassage } from '../../shared/bible.js';

export { parseNumber };
import { SoundPlayer } from './sound.js';
import { answerMatches } from '../../shared/answers.js';

/** Zusatzhilfe einer Frage in diesem Spiel: live ergänzte/geänderte Zeilen, sonst die aus dem Quiz. */
export function extraLines(q, game) {
  if (!q || q.type === 'blitz') return [];
  return game?.extraHints?.[q.id] || q.extraHints || [];
}

/** Sekunden, über die das Lied zur Auflösung nach seinem Ausschnitt ausgeblendet wird. */
export const SONG_FADE = 3;

export const TEAM_COLORS = ['#E8731A', '#0F8B8D', '#C2185B', '#6A9A1F', '#5E35B1', '#D4A017', '#1565C0', '#8D6E63'];
export const DEFAULT_TIMER_SECONDS = 30;
/** Kommt die Prüfung des Timers so viel zu spät, bleibt der Stoppton aus (sonst käme er erst zur Auflösung). */
const LATE_SOUND_MS = 2000;
/** ⏱ Timer-Länge im Spiel (gilt für alle Fragen außer der Blitzrunde, am Brett per Regler einstellbar). */
export const DEFAULT_TURN_SECONDS = 45;

/** Gültige Sekundenzahl für den ⏱ Timer: 5–600 (darüber/darunter die Grenze), ohne Zahl 45. */
export function turnSecondsOf(value) {
  const n = Math.round(Number(value));
  if (value === null || value === undefined || value === '' || !Number.isFinite(n)) return DEFAULT_TURN_SECONDS;
  return Math.min(600, Math.max(5, n));
}

export function createGame(quiz, { teams, kids, startTeam = 0, jokers = true, intro = false, phones = false, phonePick = false, turnFirst = false, turnSeconds = DEFAULT_TURN_SECONDS }) {
  const list = teams.map((t, i) => ({ id: t.id || newId('team'), name: t.name, color: t.color || TEAM_COLORS[i % TEAM_COLORS.length] }));
  return {
    jokers: jokers ? pickJokers(quiz, list.length) : [],
    phones: Boolean(phones),
    phonePick: Boolean(phones && phonePick),
    turnFirst: Boolean(phones && turnFirst),
    turnSeconds: turnSecondsOf(turnSeconds),
    showJoin: false,
    pause: false,
    finale: null,
    intro: intro ? { step: 0 } : null,
    id: newId('game'),
    quizId: quiz.id,
    startedAt: new Date().toISOString(),
    kids: Boolean(kids),
    teams: list,
    turnTeamId: (list[startTeam] || list[0])?.id || null,
    played: {},
    blitzPos: blitzStackStart(quiz), // nächste Frage im Blitz-Stapel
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
  return isJoker(game, q.id) ? q.points * 2 : basePoints(game, q);
}

/** Raten die Eltern bei der offenen Kinderfrage mit? */
export function parentsHelp(game, q) {
  return Boolean(q && game.current?.parents && game.current.qid === q.id);
}

/** Punkte einer Frage in diesem Spiel: Kinderfrage mit Eltern → 75 %. */
export function basePoints(game, q) {
  return parentsHelp(game, q) ? parentsPoints(q.points) : q.points;
}

/**
 * Teilpunkte: „richtig von insgesamt“ → Anteil der Punkte, auf 10 gerundet (500 · 5/7 → 360).
 * Ungültige Eingaben ergeben 0.
 */
export function partialPoints(points, right, total) {
  const p = Number(points), r = Number(right), t = Number(total);
  if (!Number.isFinite(p) || !Number.isFinite(r) || !Number.isFinite(t) || t <= 0 || r < 0) return 0;
  return Math.round((p * Math.min(r, t)) / t / 10) * 10;
}

/** Hat die Frage eine Zusatzfrage? (erscheint erst, wenn die Moderation sie nach der Auflösung zeigt) */
export function hasBonus(q) {
  return Boolean(q?.bonus?.points && String(q.bonus.question || '').trim() && q.type !== 'blitz');
}

/** Entweder-Oder: sind die Möglichkeiten schon zu sehen? (vorher gibt es Extrapunkte) */
export function choiceOptionsShown(q, cur) {
  return q?.type === 'choice' && Boolean(cur) && (cur.phase === 'answer' || (cur.phase === 'question' && (cur.step >= 1 || !choiceEarlyAllowed(q))));
}

/** Entweder-Oder: Extrapunkte gibt es noch, solange die Möglichkeiten nicht zu sehen sind. */
export function choiceEarly(q, cur) {
  return q?.type === 'choice' && Boolean(cur) && cur.phase !== 'answer' && !choiceOptionsShown(q, cur);
}

/** Wurde diese Entweder-Oder-Antwort wirklich vor den Möglichkeiten abgegeben? */
export function isEarlyChoiceAnswer(q, a) {
  if (q?.type !== 'choice' || !a) return false;
  if (typeof a.early === 'boolean') return a.early;
  return !a.after && choiceEarlyAllowed(q);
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
  if (!found || found.q.type === 'blitz' || cur.phone) return null;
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

/** Was das Quellen-Overlay nach der Auflösung zeigen kann: Noten und/oder Bibelstelle. */
export function questionSource(q) {
  if (!q || q.type === 'blitz') return { sheet: false, passage: false, any: false };
  const sheet = Boolean(q.sheet || q.sheetPages?.length);
  const passage = hasPassage(passageRef(q));
  // Notenseiten erscheinen zu zweit nebeneinander (breite Ausschnitte einzeln); weitere blättert „Weiter“ um
  const groups = Math.max(1, sheetGroups(q.sheetPages, SHEET_PAGES_PER_VIEW).length);
  return { sheet, passage, any: sheet || passage, groups };
}

/** So viele Notenseiten zeigt das Overlay gleichzeitig. */
export const SHEET_PAGES_PER_VIEW = 2;

/** Wie viele Hinweise/Stufen hat die Frage (für "Weiter")? */
export function stepCount(q) {
  if (q.type === 'choice') return choiceEarlyAllowed(q) ? 1 : 0; // erst die Frage allein, dann die Möglichkeiten
  if (q.type === 'audio') return q.audio?.stages?.length || 0;
  if (q.type === 'emoji' || q.type === 'reveal') return q.hints.length;
  return 0;
}

/**
 * Sind alle Hinweise zu sehen (für den automatischen ⏱ Timer)? Emojis/„Wer bin ich“: letzter Hinweis aufgedeckt;
 * Ohrwurm: letzter Ausschnitt gespielt und zu Ende. Andere Fragen: sobald die Frage gezeigt wird.
 */
/** Gibt es in der Frage noch Hinweise, Ausschnitte oder Möglichkeiten, die „Weiter“ als Nächstes zeigt? */
export function stepsLeft(q, cur) {
  if (!q || !cur || cur.phase !== 'question') return false;
  if (q.type === 'audio') return Boolean(q.audio?.file) && cur.audioStage < stepCount(q) - 1;
  return (cur.step || 0) < stepCount(q);
}

export function allHintsShown(q, cur) {
  if (!cur || cur.phase !== 'question') return false;
  if (q.type === 'emoji' || q.type === 'reveal') return (cur.step || 0) >= stepCount(q);
  if (q.type === 'audio' && q.audio?.file && stepCount(q)) return cur.audioStage >= stepCount(q) - 1 && !cur.audioPlayingUntil;
  if (q.type === 'choice') return choiceOptionsShown(q, cur); // Entweder-Oder: mit den Möglichkeiten
  return true;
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

// ---------------------------------------------------------------- Handys

/**
 * Leerer Handy-Zustand einer Frage.
 * mode 'turnFirst' (⏳ Wählendes Team zuerst): Eingabe, bei der erst nur das Team `first` am Handy antwortet.
 * Liegt es falsch (firstOut), dürfen alle anderen eintippen – mit `all`: jede richtige zählt, sonst die erste richtige.
 */
function newPhoneState(mode, first = null, all = false) {
  const p = { mode: mode === 'buzzer' ? 'buzzer' : 'input', all: mode === 'inputAll', buzzes: [], answers: {}, marked: [], wrong: [], done: false, winners: [], closed: false };
  if (mode === 'turnFirst' && first) {
    p.first = first;
    p.firstOut = false;
    p.all = Boolean(all);
  }
  return p;
}

/** ⏳ Wählendes Team zuerst lässt sich bei dieser Frage auswählen (nicht bei Schätzfragen und Blitzrunden). */
export function turnFirstAllowed(found) {
  return Boolean(found && found.q.type !== 'blitz' && found.q.type !== 'estimate');
}

/**
 * ⏳ Wählendes Team zuerst als Grundeinstellung: Gilt das für diese Frage von selbst? Nicht bei Schätzfragen,
 * Kategorien „Alle Teams“, Kinderfragen und Blitzrunden – dort kann die Moderation es aber pro Frage wählen.
 */
export function turnFirstApplies(found, mode) {
  if (!turnFirstAllowed(found) || found.isKids) return false;
  if (answerMode(found) === 'all') return false;
  return mode === 'buzzer' || mode === 'input' || mode === 'inputAll';
}

/** Wählendes Team zuerst: Zählt, wenn es falsch lag, danach jede richtige Antwort der anderen? */
function turnFirstAll(found) {
  return answerMode(found) === 'all' || phoneModeFor(found.q, found.isKids) === 'inputAll';
}

/** Wartet das wählende Team noch auf seine Antwort bzw. Bewertung (die anderen dürfen noch nicht)? */
function firstPending(p) {
  return Boolean(p?.first && !p.firstOut && !p.done);
}

/**
 * Hat das wählende Team endgültig abgegeben? Eine Entweder-Oder-Antwort vor den Möglichkeiten zählt erst dann
 * als endgültig, wenn es keinen zweiten Versuch mehr gibt (Möglichkeiten noch nicht zu sehen oder schon angetippt).
 */
function firstGaveFinal(q, cur, p) {
  const a = p.answers[p.first];
  if (!a) return false;
  if (q.type === 'choice' && isEarlyChoiceAnswer(q, a) && !a.second && choiceOptionsShown(q, cur)) return false;
  return true;
}

/** Hat bei dieser Frage schon jemand gebuzzert oder eingeloggt? */
export function phoneTouched(p) {
  return Boolean(p && (p.buzzes.length || Object.keys(p.answers).length || p.done || p.wrong.length || p.firstOut));
}

/** Antwortart der Frage für die Knöpfe: 'buzzer' | 'input' | 'inputAll' | 'turnFirst' | 'off'. */
export function phoneModeKey(p) {
  if (!p) return 'off';
  if (p.first) return 'turnFirst';
  return p.all ? 'inputAll' : p.mode;
}

/** Fortschritt der Frage (wie viele Hinweise/Ausschnitte schon zu sehen sind) – zeigt, wie früh ein Team abgegeben hat. */
export function questionProgress(q, cur) {
  if (!cur || cur.phase === 'intro') return 0;
  if (q?.type === 'audio') return Math.max(0, cur.audioStage + 1);
  return cur.step || 0;
}

/**
 * Handy-Lage der offenen Frage (für Moderation, Bühne und Handys):
 *  - mode      'buzzer' | 'input'
 *  - all       Eingabe: jedes richtige Team bekommt die Punkte (nicht nur das erste)
 *  - open      es darf gerade gebuzzert bzw. eingeloggt werden
 *  - active    Buzzer: Team, das gerade antworten darf
 *  - queue     Buzzer: Reihenfolge der Teams, die gedrückt haben (ohne die, die falsch lagen)
 *  - order     Eingabe: Teams in der Reihenfolge ihrer Abgabe
 *  - closed    der ⏱ Timer ist abgelaufen: für diese Frage kein Buzzer und kein Einloggen mehr
 *  - first     ⏳ Wählendes Team zuerst: Team, das gerade allein antworten darf (sonst null)
 *  - firstAnswer  dessen Antwort, sobald es eingeloggt hat (nur für die Moderation)
 *  - firstWrong   Team, das zuerst antworten durfte und falsch lag – jetzt dürfen die anderen
 *  - turnFirst die Frage läuft mit „Wählendes Team zuerst“
 */
export function phoneState(quiz, game) {
  const cur = game.current;
  const p = cur?.phone;
  if (!p) return null;
  const found = findQuestion(quiz, cur.qid);
  const closed = timeUp(game);
  const open = !p.done && cur.phase === 'question' && !closed;
  const queue = p.buzzes.map((b) => b.teamId).filter((id) => !p.wrong.includes(id));
  const order = Object.entries(p.answers).sort((a, b) => a[1].at - b[1].at).map(([id]) => id);
  return {
    mode: p.mode,
    all: allCorrectCount(found, p),
    open,
    active: p.mode === 'buzzer' && !p.done ? queue[0] || null : null,
    queue,
    wrong: p.wrong,
    order,
    marked: p.marked,
    done: p.done,
    winners: p.winners,
    closed,
    first: firstPending(p) ? p.first : null,
    firstAnswer: firstPending(p) ? p.answers[p.first] || null : null,
    firstWrong: p.first && p.firstOut ? p.first : null,
    turnFirst: Boolean(p.first),
    kind: found?.q.type === 'estimate' ? 'number' : found?.q.type === 'choice' ? 'choice' : 'text',
    rule: phoneRule(found, p.mode, p),
  };
}

/**
 * Ist für die offene Frage die Zeit abgelaufen (⏱ Timer)? Gilt auch, wenn der Timer danach ausgeschaltet wird.
 * Läuft der Timer schon im Intro ab, bleibt die Frage offen – zu ist sie nur, wenn die Zeit endet, während die Frage zu sehen ist.
 */
export function timeUp(game, now = Date.now()) {
  const cur = game.current;
  const p = cur?.phone;
  if (!p) return false;
  if (cur.phase !== 'question') return false;
  if (p.closed) return true;
  const t = game.timer;
  return Boolean(t && !t.done && !t.paused && now >= t.endsAt);
}

/**
 * ⏱ Beim Buzzern steht der Timer, solange ein Team antwortet. Liegt es falsch und wartet kein weiteres, läuft die Restzeit weiter.
 * Angehalten: { paused: true, left: Restzeit in ms, endsAt: null }.
 */
function syncTimerPause(quiz, game, now = Date.now()) {
  const t = game.timer;
  const p = game.current?.phone;
  if (!t || t.done) return;
  const st = p?.mode === 'buzzer' && !p.done && game.current.phase === 'question' ? phoneState(quiz, game) : null;
  if (st?.active) {
    if (!t.paused && now < t.endsAt) game.timer = { ...t, paused: true, left: t.endsAt - now, endsAt: null };
  } else if (st && game.teams.every((team) => p.wrong.includes(team.id))) {
    game.timer = null; // alle lagen falsch: niemand kann mehr buzzern
  } else if (t.paused) {
    const { paused, left, ...rest } = t;
    game.timer = { ...rest, endsAt: now + left };
  }
}

/** Wer bekommt die Punkte? (Text für Moderation, Beamer und Handys) */
export function phoneRule(found, mode, p = null) {
  if (!found) return '';
  if (p?.first && !p.firstOut) return 'Das Team, das gewählt hat, antwortet zuerst am Handy. Liegt es falsch, dürfen alle anderen eintippen.';
  if (mode === 'buzzer') return 'Wer zuerst buzzert, antwortet. Falsch → das nächste Team ist dran.';
  if (found.q.type === 'estimate') return 'Der Tipp, der am nächsten dran ist, gewinnt.';
  if (found.q.type === 'choice') {
    const who = allCorrectCount(found, p) ? 'Jedes Team mit richtiger Antwort bekommt die Punkte' : 'Das erste Team mit richtiger Antwort bekommt die Punkte';
    return choiceEarlyAllowed(found.q)
      ? `${who} – wer schon vor den Möglichkeiten antwortet, bekommt ${CHOICE_EARLY_BONUS} Extrapunkte.`
      : `${who}.`;
  }
  if (allCorrectCount(found, p)) {
    return stepCount(found.q) > 1
      ? `Jedes Team mit richtiger Antwort bekommt Punkte – je früher, desto mehr: nach dem 1. Hinweis ${Math.round(HINT_BONUS * 100) + 100} %, nach dem letzten 100 %.`
      : 'Jedes Team mit richtiger Antwort bekommt die Punkte.';
  }
  return 'Das erste Team mit richtiger Antwort bekommt die Punkte – früh einloggen lohnt sich, ändern geht nicht.';
}

/** Aufschlag für eine richtige Antwort schon nach dem 1. Hinweis (0.5 = 150 % der Punkte). */
export const HINT_BONUS = 0.5;

/**
 * Gestaffelte Punkte, wenn jede richtige Antwort zählt: nach dem 1. Hinweis 150 %, gleichmäßig weniger bis
 * 100 % nach dem letzten Hinweis (bei 3 Hinweisen 150 → 125 → 100 %). Es zählt nur der Hinweis, nicht die Uhrzeit.
 * Gerundet auf 10 Punkte.
 */
export function hintPoints(points, after, steps) {
  if (steps < 2) return points;
  const seen = Math.min(Math.max(after, 1), steps);
  const factor = 1 + (HINT_BONUS * (steps - seen)) / (steps - 1);
  return Math.round((points * factor) / 10) * 10;
}

/** Eingabe: Punkte, die ein Team für seine (richtige) Antwort bekommt. */
export function phoneAnswerPoints(quiz, game, teamId) {
  const cur = game.current;
  const p = cur?.phone;
  const found = cur && findQuestion(quiz, cur.qid);
  if (!p || !found) return 0;
  const pts = jokerPoints(game, found.q);
  if (found.q.type === 'choice') {
    const a = p.answers[teamId];
    if (!a) return pts;
    if (p.marked.includes(teamId)) return pts + (isEarlyChoiceAnswer(found.q, a) ? CHOICE_EARLY_BONUS : 0);
    return a.second ? parentsPoints(pts) : pts; // zweiter Versuch: nur 75 %
  }
  // Staffel nach Hinweisen nur bei „jede richtige zählt“ – nicht bei ⏳ „Wählendes Team zuerst“
  if (p.mode !== 'input' || p.first || found.q.type === 'estimate' || !allCorrectCount(found, p)) return pts;
  return hintPoints(pts, p.answers[teamId]?.after || 0, stepCount(found.q));
}

/** Eingabe: zählt jede richtige Antwort (Antwortart „jede richtige zählt“ oder Kategorie „Alle Teams“)? */
function allCorrectCount(found, p) {
  return Boolean(p?.all) || answerMode(found) === 'all';
}

/** Bei einer Frage gebuchte Punkte je Team. */
function gainedPoints(game, qid) {
  const out = {};
  for (const e of game.log) if (e.qid === qid) out[e.teamId] = (out[e.teamId] || 0) + e.delta;
  return out;
}

/**
 * 📱 Team wählt am Handy: Darf das Team, das dran ist, gerade eine Frage am Handy aussuchen?
 * Nur mit Handys und eingeschalteter Einstellung, am Brett (keine offene Frage, kein Intro, kein Finale, keine Pause).
 */
export function phonePickOpen(game) {
  return Boolean(game.phones && game.phonePick && !game.current && !game.intro && !game.finale && !game.pause
    && game.teams.some((t) => t.id === game.turnTeamId));
}

/**
 * Offene Felder fürs Handy, nach Kategorie: nur Kategorien mit mindestens einem offenen Feld.
 * Kinderfragen nur, wenn sie im Spiel sind. Joker bleiben geheim.
 */
export function pickableCategories(quiz, game) {
  const out = [];
  for (const cat of quiz.categories) {
    const list = [...cat.questions.map((q) => [q, false]), ...(game.kids ? cat.kidsQuestions.map((q) => [q, true]) : [])];
    const fields = list.filter(([q]) => !game.played[q.id]).map(([q, kids]) => ({ id: q.id, label: boardLabel(q), kids }));
    if (fields.length) out.push({ id: cat.id, name: cat.name, color: cat.color, fields });
  }
  return out;
}

/**
 * 📱 Zusatzfrage am Handy: zu sehen, sobald sie am Beamer steht. Jedes Team darf einmal antworten,
 * bis die Antwort aufgelöst wird. Ohne Lösung bzw. fremde Antworten.
 */
function phoneBonusView(quiz, game, includeTeamAnswers) {
  const cur = game.current;
  const b = cur?.bonusPhone;
  if (!game.phones || !b || !cur.bonusAsked || cur.phase !== 'answer') return null;
  const found = findQuestion(quiz, cur.qid);
  if (!found || !hasBonus(found.q)) return null;
  const done = Boolean(b.done || cur.bonusShown);
  const view = {
    id: `${cur.qid}:bonus`,
    cat: found.cat.name,
    color: found.cat.color,
    points: found.q.bonus.points,
    question: String(found.q.bonus.question || ''),
    open: !done,
    answered: Object.fromEntries(Object.keys(b.answers).map((id) => [id, true])),
    done: Boolean(b.done),
    winners: b.done ? b.winners || [] : [],
    answer: cur.bonusShown ? String(found.q.bonus.answer || '') : '',
  };
  if (includeTeamAnswers) view.teamAnswers = Object.fromEntries(Object.entries(b.answers).map(([id, a]) => [id, { text: a.text }]));
  return view;
}

/** Was die Handys sehen dürfen: keine Antworten anderer Teams, keine Lösung vor der Auflösung. */
export function phoneView(quiz, game, { includeTeamAnswers = false } = {}) {
  const scores = teamScores(game);
  const view = {
    gameId: game.id,
    title: quiz.title,
    teams: game.teams.map((t) => ({ id: t.id, name: t.name, color: t.color, score: scores[t.id] })),
    question: null,
    // 📱 Team wählt am Handy: welches Team gerade aussucht und welche Felder noch offen sind
    pick: phonePickOpen(game) ? { teamId: game.turnTeamId, cats: pickableCategories(quiz, game) } : null,
  };
  const cur = game.current;
  view.bonus = phoneBonusView(quiz, game, includeTeamAnswers);
  const st = phoneState(quiz, game);
  if (!cur || !st) return view;
  const { cat, q } = findQuestion(quiz, cur.qid);
  const answered = Object.fromEntries(
    Object.entries(cur.phone.answers).map(([id, a]) => [id, { at: a.at, after: a.after, early: isEarlyChoiceAnswer(q, a), second: Boolean(a.second) }]),
  );
  view.question = {
    id: cur.qid,
    secondPoints: q.type === 'choice' ? parentsPoints(jokerPoints(game, q)) : 0,
    cat: cat.name,
    color: cat.color,
    points: jokerPoints(game, q),
    joker: isJoker(game, q.id),
    phase: cur.phase,
    prompt: cur.phase === 'intro' ? '' : q.type === 'emoji' || q.type === 'reveal' ? '' : String(q.prompt || ''),
    mode: st.mode,
    kind: st.kind,
    options: choiceOptionsShown(q, cur) ? q.choice.options.filter((t) => t.trim()) : null,
    early: choiceEarly(q, cur) ? CHOICE_EARLY_BONUS : 0,
    parents: parentsHelp(game, q),
    open: st.open,
    rule: st.rule,
    active: st.active,
    queue: st.queue,
    wrong: st.wrong,
    answered,
    first: st.first,
    firstWrong: st.firstWrong,
    turnFirst: st.turnFirst,
    done: st.done,
    winners: st.winners,
    answer: cur.phase === 'answer' ? answerText(q) : '',
    closed: st.closed,
    // ⏱ Timer für den Balken auf den Handys (Endzeitpunkt in der Uhrzeit des Laptops)
    timer: !st.closed && game.timer && !game.timer.done ? { endsAt: game.timer.endsAt, seconds: game.timer.seconds, ...(game.timer.paused ? { paused: true, left: game.timer.left } : {}) } : null,
    gained: st.done ? gainedPoints(game, cur.qid) : {},
  };
  if (includeTeamAnswers) {
    view.teamAnswers = Object.fromEntries(
      Object.entries(cur.phone.answers).map(([id, a]) => [id, { text: a.text, second: a.second?.text || null }]),
    );
  }
  return view;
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
    game.phones = Boolean(game.phones);
    game.phonePick = Boolean(game.phonePick);
    game.turnFirst = Boolean(game.turnFirst);
    game.turnSeconds = turnSecondsOf(game.turnSeconds);
    game.showJoin = Boolean(game.showJoin);
    game.pause = Boolean(game.pause);
    if (!Number.isInteger(game.blitzPos)) game.blitzPos = blitzStackStart(quiz);
    // Ein Timer aus einer früheren Sitzung (z. B. nach Absturz) ist längst abgelaufen – er soll keine Frage schließen
    // (angehalten gilt er weiter, wenn noch ein Team am Buzzer antwortet)
    if (game.timer && (game.timer.paused ? !phoneState(quiz, game)?.active : !(Date.now() < game.timer.endsAt))) game.timer = null;
    // ⏳ Lief bei der offenen Frage die Zeit des wählenden Teams, startet sie nach dem Neustart neu
    if (!game.timer && game.current?.phone?.first && firstPending(game.current.phone)) game.current.autoTimed = false;
    this.sound.onClipEnded = () => {
      if (this.game.current?.audioFull) {
        this.game.current.audioFull = false;
        this.changed();
      }
    };
    this.tick = setInterval(() => this.checkTimers(), 200);
    if (game.current?.phone?.first && game.current.autoTimed === false) this.autoTimer();
  }

  dispose() {
    clearInterval(this.tick);
    this.sound.stop();
    this.flushSave();
  }

  // ---------- Grundlagen ----------

  changed() {
    // Frage aufgelöst (Lösung zu sehen): der ⏱ Timer hat nichts mehr zu tun – still weg, kein Stoppton
    if (this.game.timer && this.game.current?.phase === 'answer') this.game.timer = null;
    syncTimerPause(this.quiz, this.game);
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
    if (!found || this.game.played[qid]) return;
    this.sound.stop();
    this.game.current = { qid, phase: 'intro', step: 0, extra: 0, bonusAsked: false, bonusShown: false, source: false, sourceBefore: 0, sourceAfter: 0, audioStage: -1, audioPlayingUntil: 0, audioFull: false, blitz: null, judge: null };
    this.game.flash = null;
    this.game.finale = null;
    this.game.intro = null;
    this.game.showJoin = false;
    this.game.pause = false;
    const mode = this.game.phones ? phoneModeFor(found.q, found.isKids) : 'off';
    if (mode !== 'off') {
      // ⏳ Wählendes Team zuerst (Grundeinstellung): Das Team tippt allein am Handy, die anderen erst, wenn es falsch lag
      const first = this.game.turnFirst && turnFirstApplies(found, mode) ? this.game.turnTeamId : null;
      this.game.current.phone = first ? newPhoneState('turnFirst', first, turnFirstAll(found)) : newPhoneState(mode);
    }
    if (isJoker(this.game, qid)) this.sound.playJingle('joker');
    if (found.q.type === 'blitz') {
      this.game.current.blitz = { teamId: this.game.turnTeamId || null, correct: 0, index: 0, results: [], endsAt: 0, seconds: this.blitzSeconds(found.q), start: this.game.blitzPos || 0 };
    }
    this.game.timer = null;
    this.changed();
  }

  /**
   * ⏳ Automatischer ⏱ Timer (Grundeinstellung „Wählendes Team zuerst“ oder diese Frage im Modus „zuerst“):
   * Er startet, sobald die Frage ganz zu sehen ist – bei Emojis/„Wer bin ich“ erst mit dem letzten Hinweis,
   * beim Ohrwurm erst, wenn der letzte Ausschnitt gespielt ist. Pro Frage nur einmal (T schaltet ihn danach von Hand).
   */
  autoTimer() {
    const cur = this.game.current;
    const p = cur?.phone;
    const found = this.currentQuestion;
    if (!this.game.phones || !p || !found || cur.phase !== 'question' || cur.autoTimed) return;
    if (!this.game.turnFirst && !p.first) return;
    if (found.isKids && !p.first) return; // Kinderfragen ohne Timer, außer die Moderation hat „zuerst“ gewählt
    if (p.done || p.closed || this.game.timer) return;
    if (p.first && (!firstPending(p) || firstGaveFinal(found.q, cur, p))) return;
    if (!allHintsShown(found.q, cur)) return;
    cur.autoTimed = true;
    this.startTimer();
  }

  /** Neuer ⏱ Timer mit der eingestellten Länge. */
  startTimer(seconds = this.game.turnSeconds) {
    this.game.timer = { endsAt: Date.now() + seconds * 1000, seconds, done: false, auto: true };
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
      this.autoTimer();
    } else if (cur.phase === 'question') {
      // Erst alle Hinweise/Ausschnitte/Möglichkeiten zeigen, dann „Fertig – Antwort zeigen“ (auch ohne Handys)
      if (judgeState(this.quiz, this.game)?.picking && !stepsLeft(q, cur)) return this.finishJudging();
      if (q.type === 'audio') {
        if (cur.audioStage < stepCount(q) - 1 && q.audio?.file) {
          this.playAudioStage(cur.audioStage + 1);
          return;
        }
        this.sound.stop();
        if (firstPending(cur.phone)) return this.firstNext();
        if (cur.phone && !cur.phone.done) return this.phoneFinish();
        cur.phase = 'answer';
      } else if (cur.step < stepCount(q)) {
        cur.step += 1;
        this.autoTimer(); // erst mit dem letzten Hinweis
      } else {
        if (firstPending(cur.phone)) return this.firstNext();
        if (cur.phone && !cur.phone.done) return this.phoneFinish();
        cur.phase = 'answer';
      }
    } else if (cur.phase === 'answer') {
      // Zusatzfrage nur, wenn die Moderation sie per Knopf gezeigt hat – dann löst „Weiter“ sie auf
      if (hasBonus(q) && cur.bonusAsked && q.bonus.answer && !cur.bonusShown) {
        cur.bonusShown = true;
        cur.source = false;
        this.bonusFinish({ silent: true });
      } else if (!cur.sourceSeen && questionSource(q).any) { // dann Noten/Bibelstelle
        cur.source = cur.sourceSeen = true;
        cur.sourcePage = 0;
        this.autoSong();
      } else if (cur.source && (cur.sourcePage || 0) < questionSource(q).groups - 1) cur.sourcePage = (cur.sourcePage || 0) + 1;
      else if (this.needsJudging()) cur.nudge = Date.now(); // erst Richtig/Falsch – nicht ohne Punkte zurück zum Brett
      else return this.closeQuestion();
    }
    this.changed();
  }

  back() {
    const cur = this.game.current;
    const found = this.currentQuestion;
    if (!cur || !found) return;
    if (found.q.type === 'blitz') return; // Blitzrunde läuft nicht rückwärts
    if (cur.phase === 'answer' && cur.source && cur.sourcePage > 0) cur.sourcePage -= 1;
    else if (cur.phase === 'answer' && cur.source) {
      cur.source = false;
      cur.sourceSeen = false;
    } else if (cur.phase === 'answer' && cur.bonusShown) cur.bonusShown = false;
    else if (cur.phase === 'answer' && cur.bonusAsked) cur.bonusAsked = false;
    else if (cur.phase === 'answer') cur.phase = 'question';
    else if (cur.phase === 'question' && cur.step > 0) cur.step -= 1;
    else if (cur.phase === 'question') cur.phase = 'intro';
    this.changed();
  }

  /** Zusatzfrage am Beamer zeigen bzw. wieder ausblenden – nur nach der Auflösung der Hauptfrage. */
  toggleBonus(on) {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    if (!cur || !hasBonus(q) || cur.phase !== 'answer') return;
    const next = on ?? !cur.bonusAsked;
    if (next === cur.bonusAsked && !(next && cur.source)) return;
    if (next !== cur.bonusAsked) {
      cur.bonusAsked = next;
      cur.bonusShown = false; // Antwort der Zusatzfrage erst mit dem nächsten „Weiter“
    }
    // 📱 Mit Handys: Sobald die Zusatzfrage zu sehen ist, darf jedes Team sie am Handy beantworten
    if (next && this.game.phones) cur.bonusPhone ||= { answers: {}, marked: [], done: false };
    if (next) cur.source = false; // offenes Quellen-Overlay schließen, damit die Zusatzfrage sofort sichtbar ist
    this.changed();
  }

  /** Antwort der Zusatzfrage direkt am Beamer auflösen (schließt ein ggf. offenes Quellen-Overlay). */
  revealBonus() {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    if (!cur || !hasBonus(q) || cur.phase !== 'answer' || !q.bonus.answer) return;
    if (cur.bonusAsked && cur.bonusShown && !cur.source) return;
    cur.bonusAsked = true;
    cur.bonusShown = true;
    cur.source = false;
    this.bonusFinish({ silent: true });
    this.changed();
  }

  /** 📱 Ein Handy loggt die Antwort auf die Zusatzfrage ein (jedes Team einmal). Liefert { ok, error }. */
  phoneBonusAnswer(teamId, text) {
    const cur = this.game.current;
    const found = this.currentQuestion;
    const b = cur?.bonusPhone;
    if (!b || !found || !hasBonus(found.q) || cur.phase !== 'answer' || !cur.bonusAsked) return { ok: false, error: 'Gerade gibt es keine Zusatzfrage.' };
    if (!this.game.teams.some((t) => t.id === teamId)) return { ok: false, error: 'Unbekanntes Team.' };
    if (b.done || cur.bonusShown) return { ok: false, error: 'Die Zusatzfrage ist schon aufgelöst.' };
    if (b.answers[teamId]) return { ok: false, error: 'Ihr habt schon eingeloggt.' };
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (!clean) return { ok: false, error: 'Bitte eine Antwort eingeben.' };
    const auto = Boolean(found.q.bonus.answer) && answerMatches(found.q.bonus.answer, clean);
    b.answers[teamId] = { text: clean, at: Date.now(), auto };
    if (auto && !b.marked.includes(teamId)) b.marked.push(teamId);
    this.changed();
    return { ok: true };
  }

  /** Zusatzfrage: Antwort eines Teams als richtig markieren bzw. die Markierung zurücknehmen. */
  bonusMark(teamId) {
    const b = this.game.current?.bonusPhone;
    if (!b || b.done || !b.answers[teamId]) return;
    const i = b.marked.indexOf(teamId);
    if (i >= 0) b.marked.splice(i, 1);
    else b.marked.push(teamId);
    this.changed();
  }

  /**
   * Zusatzfrage am Handy auflösen: jedes angekreuzte Team bekommt die Bonuspunkte (einmal), danach ist die Eingabe zu.
   * Läuft von selbst, sobald die Antwort der Zusatzfrage gezeigt wird.
   */
  bonusFinish({ silent = false } = {}) {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    const b = cur?.bonusPhone;
    if (!b || b.done || !hasBonus(q)) return;
    b.done = true;
    b.winners = this.game.teams.filter((t) => b.marked.includes(t.id) && b.answers[t.id]).map((t) => t.id);
    for (const id of b.winners) this.game.log.push({ id: newId('e'), teamId: id, delta: q.bonus.points, qid: cur.qid, reason: 'Bonus (Handy)', at: Date.now() });
    if (!silent) this.changed();
  }

  /** Auflösung der Zusatzfrage am Handy zurücknehmen (Bonuspunkte wieder abziehen, Eingabe wieder offen). */
  bonusReset() {
    const cur = this.game.current;
    const b = cur?.bonusPhone;
    if (!b || !b.done) return;
    const left = new Set(b.winners || []);
    this.game.log = this.game.log.filter((e) => {
      if (e.qid === cur.qid && e.reason === 'Bonus (Handy)' && left.has(e.teamId)) { left.delete(e.teamId); return false; }
      return true;
    });
    b.done = false;
    b.winners = [];
    if (cur.bonusShown) cur.bonusShown = false;
    this.changed();
  }

  /** Zurück zum Brett. Feld gilt als gespielt, sobald die Antwort gezeigt wurde. */
  closeQuestion() {
    const cur = this.game.current;
    if (!cur) return;
    const found = this.currentQuestion;
    const done = cur.phase === 'answer' || (found?.q.type === 'blitz' && cur.phase !== 'intro' && cur.phase !== 'ready');
    const wasPlayed = Boolean(this.game.played[cur.qid]);
    // Blitzrunde mitten im Countdown abgebrochen: gelesene Fragen trotzdem verbrauchen
    if (cur.phase === 'running' && cur.blitz) this.useBlitzStack();
    if (done) {
      this.game.played[cur.qid] = true;
      if (!wasPlayed) this.advanceTurn();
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
    if (firstPending(this.game.current?.phone)) return this.firstJudge(correct);
    if (this.game.current?.phone) return this.phoneJudge(correct);
    const cur = this.game.current;
    const found = this.currentQuestion;
    const st = judgeState(this.quiz, this.game);
    if (!cur || !found || !st || st.mode !== 'team' || st.first) return;
    const { q } = found;
    if (q.type === 'audio') this.stopAudioSilently();
    cur.judge = { first: correct ? 'correct' : 'wrong', steal: false, others: [], done: false };
    const team = this.turnTeam;
    if (correct) {
      const early = choiceEarly(q, cur) ? CHOICE_EARLY_BONUS : 0;
      const pts = jokerPoints(this.game, q) + early;
      const why = isJoker(this.game, q.id) ? 'Joker: doppelt' : 'richtig';
      if (team && pts) this.award(team.id, pts, early ? `${why} (ohne Möglichkeiten +${early})` : why, true);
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
      const base = basePoints(this.game, found.q);
      const pts = st.stealOpen ? halfPoints(base) : base;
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

  // ---------- Handys ----------

  /** Handys im laufenden Spiel ein-/ausschalten (gilt ab der nächsten Frage). */
  setPhones(on) {
    this.game.phones = Boolean(on);
    if (!on) this.game.showJoin = false;
    this.changed();
  }

  /** ⏳ Wählendes Team zuerst als Grundeinstellung ein-/ausschalten (gilt ab der nächsten Frage). */
  setTurnFirst(on) {
    this.game.turnFirst = Boolean(on);
    this.changed();
  }

  /** ⏱ Timer-Länge in Sekunden (alle Fragen außer Blitzrunde). Nur am Brett änderbar, nicht während einer Frage. */
  setTurnSeconds(seconds) {
    if (this.game.current) return;
    this.game.turnSeconds = turnSecondsOf(seconds);
    this.changed();
  }

  /** 📱 Team wählt am Handy ein-/ausschalten. */
  setPhonePick(on) {
    this.game.phonePick = Boolean(on);
    this.changed();
  }

  /** Das Team, das dran ist, hat am Handy ein Feld ausgesucht → Frage öffnen wie mit einem Klick am Brett. Liefert { ok, error }. */
  phonePick(teamId, qid) {
    if (!this.game.phones || !this.game.phonePick) return { ok: false, error: 'Aussuchen am Handy ist gerade aus.' };
    if (!this.game.teams.some((t) => t.id === teamId)) return { ok: false, error: 'Unbekanntes Team.' };
    if (!phonePickOpen(this.game)) return { ok: false, error: 'Gerade kann man keine Frage aussuchen.' };
    if (teamId !== this.game.turnTeamId) return { ok: false, error: 'Ein anderes Team ist an der Reihe.' };
    const open = pickableCategories(this.quiz, this.game).some((c) => c.fields.some((f) => f.id === qid));
    if (!open) return { ok: false, error: 'Dieses Feld ist nicht mehr frei.' };
    this.openQuestion(qid);
    return { ok: true };
  }

  /** QR-Code zum Mitspielen auf dem Beamer zeigen (nur am Brett). */
  toggleJoin(on) {
    const want = on ?? !this.game.showJoin;
    this.game.showJoin = Boolean(want && this.game.phones);
    if (this.game.showJoin) {
      this.game.showScores = false;
      this.game.pause = false;
    }
    this.changed();
  }

  /** Antwortart der offenen Frage umschalten – solange noch niemand gebuzzert oder eingeloggt hat. */
  setPhoneMode(mode) {
    const cur = this.game.current;
    if (!cur || this.currentQuestion?.q.type === 'blitz') return;
    const p = cur.phone;
    if (phoneTouched(p)) return;
    const found = this.currentQuestion;
    if (mode === 'turnFirst' && (!this.game.phones || !turnFirstAllowed(found) || !this.turnTeam)) return;
    const timed = this.game.timer?.auto && !this.game.timer.done;
    cur.phone = mode === 'turnFirst' ? newPhoneState('turnFirst', this.game.turnTeamId, turnFirstAll(found))
      : mode === 'buzzer' || mode === 'input' || mode === 'inputAll' ? newPhoneState(mode) : null;
    cur.judge = null;
    if (timed && !cur.phone?.first && !this.game.turnFirst) this.game.timer = null; // „zuerst“ abgewählt → kein Auto-Timer
    if (cur.phone?.first) {
      cur.autoTimed = false;
      if (this.game.timer?.done) this.game.timer = null;
      this.autoTimer();
    }
    this.changed();
  }

  /** Ein Handy hat gebuzzert. Liefert { ok, error }. */
  phoneBuzz(teamId) {
    const cur = this.game.current;
    const p = cur?.phone;
    if (!p || p.mode !== 'buzzer') return { ok: false, error: 'Gerade ist kein Buzzer frei.' };
    if (!this.game.teams.some((t) => t.id === teamId)) return { ok: false, error: 'Unbekanntes Team.' };
    if (p.done || cur.phase !== 'question') return { ok: false, error: 'Gerade ist kein Buzzer frei.' };
    if (timeUp(this.game)) return { ok: false, error: '⏱ Die Zeit ist abgelaufen.' };
    if (p.buzzes.some((b) => b.teamId === teamId)) return { ok: true };
    const wasFree = !phoneState(this.quiz, this.game).active;
    p.buzzes.push({ teamId, at: Date.now(), after: questionProgress(this.currentQuestion.q, cur) });
    if (wasFree) {
      // Erster Buzzer: Lied anhalten, Signal spielen
      if (cur.audioPlayingUntil || cur.audioFull) this.stopAudioSilently();
      this.sound.playJingle('buzz');
    }
    this.changed();
    return { ok: true };
  }

  /** Buzzer: Antwort des Teams, das gerade dran ist, bewerten. */
  phoneJudge(correct) {
    const cur = this.game.current;
    const found = this.currentQuestion;
    const st = phoneState(this.quiz, this.game);
    if (!found || !st || st.mode !== 'buzzer' || !st.active) return;
    const { q } = found;
    const teamId = st.active;
    if (correct) {
      const early = choiceEarly(q, cur) ? CHOICE_EARLY_BONUS : 0;
      const pts = jokerPoints(this.game, q) + early;
      const why = isJoker(this.game, q.id) ? 'Joker: doppelt' : 'Buzzer: richtig';
      if (pts) this.award(teamId, pts, early ? `${why} (ohne Möglichkeiten +${early})` : why, true);
      cur.phone.done = true;
      cur.phone.winners = [teamId];
      if (q.type === 'audio') this.stopAudioSilently();
      cur.phase = 'answer';
      this.flash('good');
    } else {
      const minus = jokerPenalty(this.game, q);
      if (minus) this.award(teamId, -minus, 'Joker: Abzug', true);
      cur.phone.wrong.push(teamId);
      this.flash('bad');
    }
    this.changed();
  }

  /** Ein Handy loggt eine Antwort ein (endgültig). Liefert { ok, error }. */
  phoneAnswer(teamId, text) {
    const cur = this.game.current;
    const p = cur?.phone;
    const found = this.currentQuestion;
    if (!p || p.mode !== 'input' || !found) return { ok: false, error: 'Gerade kann man nichts einloggen.' };
    if (!this.game.teams.some((t) => t.id === teamId)) return { ok: false, error: 'Unbekanntes Team.' };
    if (p.done || cur.phase !== 'question') return { ok: false, error: 'Einloggen ist gerade nicht möglich.' };
    if (timeUp(this.game)) return { ok: false, error: '⏱ Die Zeit ist abgelaufen.' };
    if (firstPending(p) && teamId !== p.first) {
      const name = this.game.teams.find((t) => t.id === p.first)?.name || 'Das wählende Team';
      return { ok: false, error: `${name} antwortet zuerst – liegt es falsch, dürft ihr auch.` };
    }
    if (p.first && p.firstOut && teamId === p.first) return { ok: false, error: 'Ihr habt schon geantwortet.' };
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
    const before = p.answers[teamId];
    if (before) {
      // Entweder-Oder: Wer schon vor den Möglichkeiten eingeloggt hat, darf noch eine Möglichkeit antippen (zählt nur, wenn die erste Antwort falsch war – 75 %)
      if (found.q.type !== 'choice' || !isEarlyChoiceAnswer(found.q, before) || before.second || !choiceOptionsShown(found.q, cur)) return { ok: false, error: 'Ihr habt schon eingeloggt.' };
      const norm = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
      if (!found.q.choice.options.some((t) => t.trim() && norm(t) === clean)) return { ok: false, error: 'Bitte eine der Möglichkeiten antippen.' };
      before.second = { text: clean, at: Date.now(), auto: clean === norm(choiceCorrect(found.q)) };
      if (firstPending(p) && teamId === p.first) this.game.timer = null; // ⏳ abgegeben: Timer hört still auf
      this.changed();
      return { ok: true };
    }
    if (!clean) return { ok: false, error: 'Bitte eine Antwort eingeben.' };
    if (found.q.type === 'estimate') {
      const n = parseNumber(clean);
      if (!Number.isFinite(n)) return { ok: false, error: 'Bitte eine Zahl eingeben.' };
      cur.guesses ||= {};
      cur.guesses[teamId] = n;
    }
    // Vorschlag: Antworten, die (bis auf Tippfehler) zur Lösung passen, sind schon angekreuzt
    const norm = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
    const early = choiceEarly(found.q, cur); // Entweder-Oder vor den Möglichkeiten: freie Antwort
    if (found.q.type === 'choice' && !early && !found.q.choice.options.some((t) => t.trim() && norm(t) === clean)) {
      return { ok: false, error: 'Bitte eine der Möglichkeiten antippen.' };
    }
    const auto = found.q.type === 'choice'
      ? early ? answerMatches(choiceCorrect(found.q), clean) : clean === norm(choiceCorrect(found.q))
      : found.q.type !== 'estimate' && answerMatches(found.q.answer, clean, { keywords: found.q.type === 'emoji' });
    p.answers[teamId] = {
      text: clean,
      at: Date.now(),
      after: questionProgress(found.q, cur),
      auto,
      ...(found.q.type === 'choice' ? { early: Boolean(early) } : {}),
    };
    if (auto && !p.marked.includes(teamId)) p.marked.push(teamId);
    // ⏳ Das wählende Team hat abgegeben: Timer hört still auf (kein Ton), die Moderation bewertet
    if (firstPending(p) && teamId === p.first) this.game.timer = null;
    // Alle Teams, die noch antworten durften, haben eingeloggt: Timer hört ebenfalls still auf
    else if (this.game.timer && this.game.teams.every((t) => p.answers[t.id] || (p.first && p.firstOut && t.id === p.first))) this.game.timer = null;
    this.changed();
    return { ok: true };
  }

  /** Eingabe: Antwort eines Teams als richtig markieren bzw. die Markierung zurücknehmen. */
  phoneMark(teamId) {
    const p = this.game.current?.phone;
    if (!p || p.mode !== 'input' || p.done || !p.answers[teamId]) return;
    const i = p.marked.indexOf(teamId);
    if (i >= 0) p.marked.splice(i, 1);
    else p.marked.push(teamId);
    this.changed();
  }

  /**
   * Auflösen: Punkte vergeben und die Antwort zeigen.
   * Eingabe: Schätzfrage → nächster Tipp; „jede richtige zählt“ bzw. „Alle Teams“ → jedes markierte Team; sonst das zuerst eingeloggte markierte Team.
   * Buzzer: niemand hatte recht → keine Punkte.
   */
  phoneFinish() {
    const cur = this.game.current;
    const found = this.currentQuestion;
    const p = cur?.phone;
    if (!p || !found || p.done) return;
    const { q } = found;
    let winners = [];
    if (p.mode === 'input') {
      const st = phoneState(this.quiz, this.game);
      // ⏳ Wählendes Team zuerst: Solange es dran ist, zählt nur seine Antwort; lag es falsch, zählt sie nicht mehr
      const order = firstPending(p) ? st.order.filter((id) => id === p.first) : p.first ? st.order.filter((id) => id !== p.first) : st.order;
      let marked = order.filter((id) => p.marked.includes(id));
      if (q.type === 'choice') {
        // erste Antwort richtig (angekreuzt) oder zweiter Versuch richtig – in der Reihenfolge der richtigen Antwort
        const when = (id) => (p.marked.includes(id) ? p.answers[id].at : p.answers[id].second?.auto ? p.answers[id].second.at : null);
        marked = order.filter((id) => when(id) !== null).sort((a, b) => when(a) - when(b));
      }
      if (q.type === 'estimate' && !marked.length) winners = closestTeams(q, cur.guesses);
      else if (q.type === 'estimate' || allCorrectCount(found, p)) winners = marked;
      else winners = marked.slice(0, 1);
      const full = jokerPoints(this.game, q);
      for (const id of winners) {
        const pts = phoneAnswerPoints(this.quiz, this.game, id);
        const why = isJoker(this.game, q.id) ? 'Joker: doppelt' : 'richtig eingeloggt';
        const note = q.type === 'choice'
          ? pts > full ? ` (ohne Möglichkeiten +${pts - full})` : pts < full ? ' (2. Versuch, 75 %)' : ''
          : pts !== full ? ` (nach Hinweis ${Math.max(1, p.answers[id]?.after || 0)})` : '';
        if (pts) this.award(id, pts, why + note, true);
      }
    }
    p.done = true;
    p.winners = winners;
    if (q.type === 'audio') this.stopAudioSilently();
    cur.phase = 'answer';
    this.flash(winners.length ? 'good' : 'bad');
    this.changed();
  }

  /**
   * ⏳ Wählendes Team zuerst: Antwort des wählenden Teams bewerten.
   * Richtig → Punkte, Lösung zeigen. Falsch (oder nichts abgegeben) → Beamer und alle anderen Handys werden frei,
   * der ⏱ Timer startet neu. Die Antwort des Teams bleibt für die anderen geheim.
   */
  firstJudge(correct) {
    const cur = this.game.current;
    const p = cur?.phone;
    if (!firstPending(p) || cur.phase !== 'question') return;
    const id = p.first;
    const a = p.answers[id];
    if (correct) {
      if (!a) p.answers[id] = { text: '(laut geantwortet)', at: Date.now(), after: questionProgress(this.currentQuestion.q, cur), auto: false };
      if (!a?.second?.auto && !p.marked.includes(id)) p.marked.push(id);
      this.game.timer = null;
      return this.phoneFinish();
    }
    p.marked = p.marked.filter((x) => x !== id);
    if (a?.second) a.second.auto = false;
    const minus = jokerPenalty(this.game, this.currentQuestion.q);
    if (minus) this.award(id, -minus, 'Joker: Abzug', true);
    p.firstOut = true;
    p.closed = false;
    this.startTimer();
    this.flash('bad');
    this.changed();
  }

  /** ⏳ „Weiter“, solange das wählende Team dran ist: Hat es abgegeben (oder ist die Zeit um), wird bewertet – angekreuzt = richtig. */
  firstNext() {
    const cur = this.game.current;
    const p = cur.phone;
    const a = p.answers[p.first];
    const recognized = Boolean(a && (p.marked.includes(p.first) || a.second?.auto));
    // Nicht erkannte Antwort: nicht einfach als falsch werten – die Moderation entscheidet mit Richtig/Falsch
    if (a ? !recognized : !p.closed) {
      cur.nudge = Date.now();
      return this.changed();
    }
    this.firstJudge(recognized);
  }

  /** ⏳ „Falsch“ fürs wählende Team zurücknehmen: Es ist wieder allein dran (Antworten der anderen bleiben liegen). */
  firstUndo() {
    const cur = this.game.current;
    const p = cur?.phone;
    if (!p?.first || !p.firstOut || p.done || cur.phase !== 'question') return;
    this.game.log = this.game.log.filter((e) => !(e.qid === cur.qid && e.auto && e.teamId === p.first));
    p.firstOut = false;
    p.closed = false;
    this.game.timer = null;
    this.changed();
  }

  /** Handy-Bewertung zurücknehmen (gebuchte Punkte weg, Buzzer/Antworten bleiben). */
  phoneReset() {
    const cur = this.game.current;
    const p = cur?.phone;
    if (!p) return;
    this.game.log = this.game.log.filter((e) => !(e.qid === cur.qid && e.auto));
    Object.assign(p, { done: false, winners: [], wrong: [] });
    this.game.flash = null;
    if (cur.phase === 'answer') cur.phase = 'question';
    this.changed();
  }

  // ---------- Kategorien-Intro ----------

  /** Intro starten bzw. beenden (nur am Brett). */
  toggleIntro(on) {
    const want = on ?? !this.game.intro;
    if (want && this.game.current) this.closeQuestion();
    this.game.intro = want ? { step: 0 } : null;
    if (want) {
      this.game.finale = null;
      this.game.showJoin = false;
      this.game.showScores = false;
      this.game.pause = false;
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
    if (want) { this.game.intro = null; this.game.showJoin = false; this.game.pause = false; }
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

  /**
   * Punkte von Hand buchen, z. B. Teilpunkte („5 von 7 richtig“) oder eine Korrektur.
   * Ganze Zahl, darf negativ sein; 0 bucht nichts. Zählt wie jede Buchung als bewertet.
   */
  awardManual(teamId, delta, reason = 'von Hand') {
    const n = Math.round(Number(delta));
    if (!Number.isFinite(n) || !n) return;
    this.award(teamId, n, String(reason || 'von Hand').slice(0, 40));
  }

  awardBonus(teamIndex) {
    const team = this.game.teams[teamIndex];
    const q = this.currentQuestion?.q;
    if (team && q?.bonus?.points) this.award(team.id, q.bonus.points, 'Bonus');
  }

  undo() {
    if (!this.game.log.length) return;
    const e = this.game.log.pop();
    const cur = this.game.current;
    if (e.auto && cur && e.qid === cur.qid) {
      const remainingAuto = this.game.log.filter((x) => x.qid === cur.qid && x.auto);
      const teamStillHasAuto = remainingAuto.some((x) => x.teamId === e.teamId);
      const j = cur.judge;
      if (j) {
        if (!teamStillHasAuto) j.others = j.others.filter((id) => id !== e.teamId);
        if (!remainingAuto.length) {
          if (j.first === 'correct' || (j.first === 'wrong' && e.delta < 0)) {
            cur.judge = null;
          } else {
            j.done = false;
          }
        }
      }
      const p = cur.phone;
      if (p) {
        if (!teamStillHasAuto) {
          p.winners = p.winners.filter((id) => id !== e.teamId);
          if (p.mode === 'buzzer' && e.delta < 0) p.wrong = p.wrong.filter((id) => id !== e.teamId);
        }
        if (!remainingAuto.length) p.done = false;
      }
      if (cur.blitz && !remainingAuto.length) cur.blitz.awarded = false;
    }
    this.changed();
  }

  /**
   * Muss die offene Frage noch bewertet werden (Richtig/Falsch, Teams angekreuzt, Handys aufgelöst)?
   * Solange das so ist, führt „Weiter“ nicht zurück zum Brett. Von Hand gebuchte Punkte zählen auch als bewertet.
   * Ebenso „Falsch“ nach der Auflösung: Die anderen Teams können noch halbe Punkte bekommen, müssen aber nicht.
   */
  needsJudging() {
    const cur = this.game.current;
    const found = this.currentQuestion;
    if (!cur || !found || found.q.type === 'blitz') return false;
    if (this.awardsForCurrent().length) return false;
    if (cur.phone) return !cur.phone.done;
    const st = judgeState(this.quiz, this.game);
    if (st?.stealOpen && cur.phase === 'answer') return false;
    return Boolean(st && !st.done);
  }

  /** Punkte, die beim aktuell offenen Feld schon gebucht wurden (für die Anzeige). */
  awardsForCurrent() {
    const qid = this.game.current?.qid;
    return qid ? this.game.log.filter((e) => e.qid === qid) : [];
  }

  /** Pausen- / Einlass-Screen am Beamer ein- oder ausschalten (Taste W). */
  togglePause(on) {
    const want = on ?? !this.game.pause;
    if (want && this.game.current) this.closeQuestion();
    this.game.pause = Boolean(want);
    if (this.game.pause) {
      this.game.intro = null;
      this.game.finale = null;
      this.game.showJoin = false;
      this.game.showScores = false;
    }
    this.changed();
  }

  /** Noten/Bibelstelle nach der Auflösung ein- oder ausblenden (Taste B). */
  toggleSource(force) {
    const cur = this.game.current;
    const found = this.currentQuestion;
    if (!cur || cur.phase !== 'answer' || !questionSource(found?.q).any) return;
    cur.source = force ?? !cur.source;
    cur.sourceSeen = true;
    if (cur.source) this.autoSong();
    this.changed();
  }

  /**
   * 🎼 Noten anzeigen startet das Lied zur Auflösung von selbst – mit dem eingestellten Ausschnitt (Start + Dauer).
   * Nur einmal pro Frage und nicht, wenn es schon läuft; „♫ Lied abspielen“ / L geht danach wie gewohnt.
   */
  autoSong() {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    if (!cur || cur.songAuto || cur.audioFull || !questionSource(q).sheet || !songClip(q)) return;
    cur.songAuto = true;
    this.playFullSong(false);
  }

  /** Bibel-Overlay um Kontext-Verse davor/danach erweitern (0..5); (0, 0) setzt auf Standard zurück. */
  expandSource(beforeDelta = 0, afterDelta = 0) {
    const cur = this.game.current;
    if (!cur) return;
    if (beforeDelta === 0 && afterDelta === 0) {
      cur.sourceBefore = 0;
      cur.sourceAfter = 0;
    } else {
      cur.sourceBefore = Math.max(0, Math.min(5, (cur.sourceBefore || 0) + Number(beforeDelta || 0)));
      cur.sourceAfter = Math.max(0, Math.min(5, (cur.sourceAfter || 0) + Number(afterDelta || 0)));
    }
    this.changed();
  }

  toggleScores(force) {
    this.game.showScores = force ?? !this.game.showScores;
    this.changed();
  }

  /** Kinderfrage: Eltern dürfen mitraten (nur noch 75 % der Punkte). Geht nur, solange noch keine Punkte gebucht sind. */
  setParents(on) {
    const cur = this.game.current;
    if (!cur || !this.currentQuestion?.isKids || this.awardsForCurrent().length) return;
    cur.parents = Boolean(on);
    this.changed();
  }

  setKids(on) {
    this.game.kids = Boolean(on);
    this.changed();
  }

  // ---------- Timer ----------

  toggleTimer(seconds = this.game.turnSeconds) {
    const cur = this.game.current;
    const p = cur?.phone;
    // Schon im Intro abgelaufen (Frage nicht zu): T startet gleich neue Zeit statt nur den alten Timer wegzuräumen
    const stale = this.game.timer?.done && p && !p.closed && cur.phase === 'question';
    if (this.game.timer && !stale) {
      // Ausschalten: Ist die Zeit schon um, bleibt die Frage zu
      if (p && timeUp(this.game)) p.closed = true;
      this.game.timer = null;
    } else {
      // Neu starten: neue Zeit, die Frage ist wieder offen
      if (p) p.closed = false;
      this.game.timer = { endsAt: Date.now() + seconds * 1000, seconds, done: false };
    }
    this.changed();
  }

  checkTimers() {
    const now = Date.now();
    const t = this.game.timer;
    if (t && !t.done && !t.paused && now >= t.endsAt) {
      t.done = true;
      const cur = this.game.current;
      // Frage zu: kein Buzzer, kein Einloggen mehr (⏳ beim wählenden Team: die Moderation gibt mit „Falsch“ für alle frei)
      if (cur?.phone && cur.phase === 'question') cur.phone.closed = true;
      // Stoppton sofort beim Ablauf – kommt die Prüfung verspätet (Fenster im Hintergrund), lieber still als später zur Auflösung
      if (now - t.endsAt < LATE_SOUND_MS) this.sound.playEffect(this.quiz.settings.sounds.stop);
      this.changed();
    }
    const cur = this.game.current;
    if (cur?.phase === 'running' && cur.blitz && now >= cur.blitz.endsAt) this.blitzStop();
    if (cur && cur.audioPlayingUntil && now >= cur.audioPlayingUntil) {
      cur.audioPlayingUntil = 0;
      this.autoTimer(); // Ohrwurm: Timer erst nach dem letzten Ausschnitt
      this.changed();
    }
  }

  // ---------- Audio (Ohrwurm) ----------

  playAudioStage(stage) {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    if (!cur || q?.type !== 'audio' || !q.audio?.file) return;
    const clips = audioClips(q);
    const i = Math.max(0, Math.min(stage, clips.length - 1));
    const { start, seconds } = clips[i] || { start: Number(q.audio.start) || 0, seconds: 3 };
    if (cur.phase === 'intro') cur.phase = 'question';
    cur.audioFull = false;
    cur.audioStage = Math.max(cur.audioStage, i);
    cur.audioPlayingUntil = Date.now() + seconds * 1000;
    this.sound.playClip(q.audio.file, start, seconds);
    this.changed();
  }

  replayAudio() {
    const cur = this.game.current;
    if (cur) this.playAudioStage(Math.max(0, cur.audioStage));
  }

  /**
   * Lied zur Auflösung abspielen – bei jedem Fragetyp mit Lieddatei.
   * Ist eine Startstelle/Dauer hinterlegt, läuft nur dieser Ausschnitt und blendet aus;
   * full = true spielt das ganze Lied von Anfang an.
   */
  playFullSong(full = false) {
    const cur = this.game.current;
    const clip = songClip(this.currentQuestion?.q);
    if (!cur || !clip) return;
    if (cur.phase === 'intro') cur.phase = 'question';
    cur.audioPlayingUntil = 0;
    cur.audioFull = true;
    if (full) this.sound.playClip(clip.file, 0, 0);
    else this.sound.playClip(clip.file, clip.start, clip.seconds, clip.seconds ? SONG_FADE : 0);
    this.autoTimer();
    this.changed();
  }

  // ---------- Zusatzhilfe ----------

  /** Nächste Zeile der Zusatzhilfe einblenden (delta = 1) bzw. die letzte wieder ausblenden (delta = -1). */
  showExtra(delta = 1) {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    const total = q ? extraLines(q, this.game).length : 0;
    if (!cur || !total) return;
    const next = Math.max(0, Math.min(total, (cur.extra || 0) + delta));
    if (next === (cur.extra || 0)) return;
    cur.extra = next;
    if (cur.phase === 'intro') cur.phase = 'question';
    this.changed();
  }

  /**
   * Live-Tipp während des Spiels. show = true: gleich hinter den schon gezeigten Zeilen einfügen und einblenden;
   * sonst hinten anhängen (vorgemerkt). Gilt für dieses Spiel; ins Quiz kommt er erst mit saveExtraToQuiz().
   */
  addExtraHint(text, { show = true } = {}) {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    const line = String(text || '').trim();
    if (!cur || !q || q.type === 'blitz' || !line) return;
    const lines = [...extraLines(q, this.game)];
    const shown = Math.min(cur.extra || 0, lines.length);
    if (show) {
      lines.splice(shown, 0, line);
      cur.extra = shown + 1;
      if (cur.phase === 'intro') cur.phase = 'question';
    } else {
      lines.push(line);
    }
    this.setExtraLines(q, lines);
  }

  /** Zeile i der Zusatzhilfe ändern; leerer Text löscht sie. */
  editExtraHint(i, text) {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    if (!cur || !q) return;
    const lines = [...extraLines(q, this.game)];
    if (i < 0 || i >= lines.length) return;
    const line = String(text || '').trim();
    if (line) lines[i] = line;
    else {
      lines.splice(i, 1);
      if (i < (cur.extra || 0)) cur.extra -= 1;
    }
    this.setExtraLines(q, lines);
  }

  setExtraLines(q, lines) {
    this.game.extraHints ||= {};
    const same = lines.length === (q.extraHints || []).length && lines.every((l, i) => l === q.extraHints[i]);
    if (same) delete this.game.extraHints[q.id];
    else this.game.extraHints[q.id] = lines;
    this.changed();
  }

  /** Weicht die Zusatzhilfe dieser Frage im Spiel vom Quiz ab (Live-Tipps/Änderungen)? */
  extraChanged(q = this.currentQuestion?.q) {
    return Boolean(q && this.game.extraHints?.[q.id]);
  }

  /** Live-Änderungen der Zusatzhilfe dauerhaft ins Quiz übernehmen. */
  async saveExtraToQuiz() {
    const q = this.currentQuestion?.q;
    if (!q || !this.extraChanged(q)) return;
    q.extraHints = [...this.game.extraHints[q.id]];
    // Der Eintrag im Spielstand bleibt: ein offenes Beamer-Fenster kennt noch das alte Quiz.
    const saved = await window.studio.saveQuiz(this.quiz);
    if (saved?.updatedAt) this.quiz.updatedAt = saved.updatedAt;
    this.changed();
  }

  stopAudioSilently() {
    this.sound.stop();
    if (this.game.current) Object.assign(this.game.current, { audioPlayingUntil: 0, audioFull: false });
  }

  stopAudio() {
    this.stopAudioSilently();
    this.autoTimer(); // Ohrwurm: letzter Ausschnitt von Hand gestoppt → jetzt läuft die Zeit
    this.changed();
  }

  // ---------- Blitzrunde ----------
  // Phasen: intro → ready ("Bereit?") → running (Countdown) → result → answer (= Punkte buchen)

  blitzNext() {
    const cur = this.game.current;
    if (cur.phase === 'intro') cur.phase = 'ready';
    else if (cur.phase === 'ready') return this.blitzStart();
    else if (cur.phase === 'running') return this.blitzCorrect();
    else if (cur.phase === 'result') {
      cur.phase = 'answer';
      const b = cur.blitz;
      if (b && !b.awarded && !this.awardsForCurrent().length) {
        const teamId = b.teamId || this.game.turnTeamId;
        const pts = currentPoints(this.quiz, this.game);
        b.awarded = true;
        if (teamId && pts && this.game.teams.some((t) => t.id === teamId)) {
          this.flash('good');
          this.award(teamId, pts, `Blitzrunde (${b.correct} richtig)`, true);
          return;
        }
      }
    } else if (cur.phase === 'answer') return this.closeQuestion();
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
    Object.assign(cur.blitz, { correct: 0, index: 0, results: [], endsAt: Date.now() + cur.blitz.seconds * 1000, awarded: false });
    cur.phase = 'running';
    this.sound.playEffect(this.quiz.settings.sounds.start);
    this.changed();
  }

  blitzAnswer(correct) {
    const cur = this.game.current;
    if (cur?.phase !== 'running') return;
    const items = blitzRoundItems(this.quiz, this.currentQuestion.q, cur.blitz.start);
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
    this.useBlitzStack();
    this.sound.playEffect(this.quiz.settings.sounds.stop);
    this.changed();
  }

  /**
   * Blitz-Stapel weiterschieben: Die nächste Runde beginnt nach der letzten gelesenen Frage. Eine angefangene Frage
   * (Zeit abgelaufen, bevor sie bewertet war) wird übersprungen. Der Stand kommt ins Quiz, damit ein neues Spiel dort weitermacht.
   */
  useBlitzStack() {
    const cur = this.game.current;
    const q = this.currentQuestion?.q;
    if (!cur?.blitz || !usesBlitzStack(this.quiz, q)) return;
    const total = this.quiz.blitzStack.items.length;
    const used = Math.min(total, cur.blitz.index + (cur.blitz.index < total ? 1 : 0));
    cur.blitz.used = used;
    this.game.blitzPos = ((cur.blitz.start || 0) + used) % total;
    this.quiz.blitzStack.next = this.game.blitzPos;
    const save = globalThis.window?.studio?.saveQuiz;
    if (!save) return;
    Promise.resolve(save(this.quiz)).then((saved) => {
      if (saved?.updatedAt) this.quiz.updatedAt = saved.updatedAt;
    }).catch(() => {});
  }

  /** Blitzrunden-Ergebnis von Hand korrigieren (+1/-1). */
  blitzAdjust(delta) {
    const b = this.game.current?.blitz;
    if (!b) return;
    b.correct = Math.max(0, b.correct + delta);
    this.changed();
  }
}

// ---------------------------------------------------------------- Moderator-Tablet

/**
 * Aktionen, die das Moderator-Tablet am Laptop auslösen darf. Das Spiel läuft weiter am Laptop
 * (Ton, Beamer, Speichern) – das Tablet ist nur eine Fernbedienung mit derselben Oberfläche.
 */
export const REMOTE_ACTIONS = new Set([
  'openQuestion', 'next', 'back', 'closeQuestion', 'setTurn', 'judge', 'toggleTeamCorrect', 'resetJudging',
  'setGuess', 'pickClosest', 'setPhones', 'setPhonePick', 'setTurnFirst', 'setTurnSeconds', 'setParents', 'toggleJoin', 'setPhoneMode', 'phoneJudge', 'firstJudge', 'firstUndo', 'phoneMark', 'phoneFinish', 'phoneReset',
  'toggleIntro', 'introStep', 'toggleFinale', 'finaleStep', 'togglePause', 'awardCurrent', 'awardManual', 'awardBonus', 'toggleBonus', 'revealBonus', 'bonusMark', 'bonusFinish', 'bonusReset', 'undo',
  'toggleSource', 'expandSource', 'toggleScores', 'setKids', 'toggleTimer', 'playAudioStage', 'replayAudio', 'playFullSong', 'stopAudio',
  'showExtra', 'addExtraHint', 'editExtraHint', 'saveExtraToQuiz',
  'blitzSetTeam', 'blitzCorrect', 'blitzSkip', 'blitzStop', 'blitzAdjust', 'setPlayed',
]);

/** Nur lesende Abfragen – die rechnet das Tablet selbst aus dem gespiegelten Spielstand. */
const REMOTE_READS = new Set(['currentQuestion', 'turnTeam', 'needsJudging', 'awardsForCurrent', 'extraChanged', 'blitzSeconds']);

/**
 * Engine für das Tablet: liest aus dem gespiegelten Quiz/Spielstand, schickt jede Aktion per call(method, args)
 * an den Laptop. Es läuft kein Timer und kein Ton, und es wird nichts gespeichert.
 */
export function remoteEngine(quiz, game, call) {
  const reader = Object.create(GameEngine.prototype);
  Object.assign(reader, { quiz, game });
  return new Proxy(reader, {
    get(target, prop) {
      if (prop === 'dispose') return () => {};
      if (typeof prop !== 'string' || prop === 'quiz' || prop === 'game') return Reflect.get(target, prop, target);
      if (REMOTE_READS.has(prop)) {
        const value = Reflect.get(target, prop, target);
        return typeof value === 'function' ? value.bind(target) : value;
      }
      if (REMOTE_ACTIONS.has(prop)) return (...args) => call(prop, args);
      return undefined;
    },
  });
}
