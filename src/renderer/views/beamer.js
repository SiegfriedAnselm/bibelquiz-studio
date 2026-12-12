// Beamer-Fenster: zeigt nur die Bühne. Tasten werden an die Moderation weitergeleitet.
import { h } from '../dom.js';
import { renderStage, stageKey, startCountdownTicker, swapStage } from '../game/stage.js';
import { keyInfo } from '../game/keys.js';
import { loadBible } from '../../shared/bible.js';

export async function showBeamer(root) {
  document.body.classList.add('beamer-body');
  startCountdownTicker();
  loadBible();
  let quiz = null;
  let lastKey = null;

  async function render(payload) {
    if (!payload) {
      root.replaceChildren(h('div', { class: 'beamer-wait' }, 'Bibelquiz'));
      return;
    }
    const key = payload.quizId + stageKey(payload.game, null, payload.phone);
    if (key === lastKey) return;
    lastKey = key;
    if (!quiz || quiz.id !== payload.quizId) quiz = await window.studio.loadQuiz(payload.quizId);
    const mediaUrl = (rel) => window.studio.mediaUrl(quiz.id, rel);
    swapStage(root, renderStage({ quiz, game: payload.game, mediaUrl, phone: payload.phone }));
  }

  window.studio.onGameState(render);
  window.addEventListener('keydown', (e) => {
    e.preventDefault();
    if (e.repeat) return;
    // Vollbild muss das Beamer-Fenster selbst auslösen (Browser-Regel)
    if (e.code === 'KeyF') return window.studio.toggleFullscreen();
    window.studio.sendKey(keyInfo(e));
  });
  // Hinweis, solange das Fenster nicht im Vollbild ist (Browser-Version)
  const hint = h('div', { class: 'beamer-hint' }, 'Doppelklick oder F = Vollbild');
  document.body.append(hint);
  const updateHint = () => hint.classList.toggle('show', window.studio.platform === 'web' && !document.fullscreenElement);
  document.addEventListener('fullscreenchange', updateHint);
  window.addEventListener('fullscreen-denied', () => {
    hint.classList.add('show', 'flash');
    setTimeout(() => hint.classList.remove('flash'), 1500);
  });
  updateHint();
  window.addEventListener('dblclick', () => window.studio.toggleFullscreen());

  // Mauszeiger nach kurzer Zeit ausblenden
  let hideTimer;
  window.addEventListener('mousemove', () => {
    document.body.classList.remove('hide-cursor');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => document.body.classList.add('hide-cursor'), 2000);
  });

  await render(await window.studio.beamerReady());
}
