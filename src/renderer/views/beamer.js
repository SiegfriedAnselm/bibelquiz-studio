// Beamer-Fenster: zeigt nur die Bühne. Tasten werden an die Moderation weitergeleitet.
import { h } from '../dom.js';
import { renderStage, stageKey, startCountdownTicker, swapStage } from '../game/stage.js';
import { keyInfo } from '../game/keys.js';
import { loadBible } from '../../shared/bible.js';

/** Erzeugt die Render-Funktion für das Beamer-Fenster (exportiert zum Testen). */
export function createBeamerRenderer(root, studio) {
  let quiz = null;
  let quizVersion = null;
  let lastKey = null;
  let renderSeq = 0;

  return async function render(payload) {
    if (!payload) {
      renderSeq++;
      lastKey = null;
      quiz = null;
      quizVersion = null;
      root.replaceChildren(h('div', { class: 'beamer-wait' }, 'Bibelquiz'));
      return;
    }
    const version = payload.quizVersion ?? '';
    const key = `${payload.quizId}\0${version}\0${stageKey(payload.game, null, payload.phone)}`;
    // Unverändert: nichts tun – und ein noch ladendes Zeichnen desselben Stands nicht abbrechen
    if (key === lastKey) return;
    lastKey = key;
    const seq = ++renderSeq;
    if (!quiz || quiz.id !== payload.quizId || quizVersion !== version) {
      const loaded = await studio.loadQuiz(payload.quizId);
      if (seq !== renderSeq) return;
      quiz = loaded;
      quizVersion = version;
    }
    const mediaUrl = (rel) => studio.mediaUrl(quiz.id, rel);
    swapStage(root, renderStage({ quiz, game: payload.game, mediaUrl, phone: payload.phone }));
  };
}

export async function showBeamer(root) {
  document.body.classList.add('beamer-body');
  startCountdownTicker();
  loadBible();
  const render = createBeamerRenderer(root, window.studio);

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
