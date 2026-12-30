// Editor: Quiz, Kategorien, Fragen und Kinderfragen bearbeiten. Speichert automatisch.
import { h, choose, notify, pickFile } from '../dom.js';
import {
  QUESTION_TYPES, ANSWER_MODES, DEFAULT_COLORS, createCategory, categoryDescription, halfPoints, createQuestion, newId, boardLabel, validateQuiz,
  estimateValue, normalizeChoice, choiceLetter, choiceCorrect, CHOICE_POINTS, CHOICE_EARLY_BONUS, passageRef, isPdf, markPhrases, parsePageRange,
  PHONE_MODES, phoneModeFor, usesBlitzStack, blitzStackStart, audioClips,
} from '../../shared/model.js';
import { addDefaultSounds } from '../../shared/sounds.js';
import { hasPassage, loadBible, passageText, markPassage, STAGE_VERSES } from '../../shared/bible.js';
import { renderStage, fitStage } from '../game/stage.js';
import { SoundPlayer } from '../game/sound.js';
import { SONG_FADE, questionSource } from '../game/engine.js';
import { renderCheatSheetHtml } from '../../shared/cheatsheet.js';
import { isMidi, isMidiName, midiToWav } from '../../shared/midi.js';

const AUDIO_FILES = 'audio/*,.mid,.midi';

const KEEP_ON_TYPE_CHANGE = [
  'id', 'points', 'label', 'prompt', 'answer', 'reference', 'bonus', 'notes',
  'image', 'hints', 'othersCanAnswer', 'extraHints', 'song',
  'sheet', 'sheetPages', 'passage', 'marks', 'phoneMode',
];

/** Wandelt eine Frage in einen anderen Typ um und behält gemeinsame Felder (inkl. Noten, Ausschnitte, Bibelstelle, Markierungen). */
export function convertQuestionType(q, type) {
  const fresh = createQuestion(type, q.points);
  for (const k of KEEP_ON_TYPE_CHANGE) {
    if (q[k] !== undefined) fresh[k] = q[k];
  }
  if (type === 'audio' && q.audio) fresh.audio = q.audio;
  if (type === 'blitz' && q.blitz) fresh.blitz = q.blitz;
  if (type === 'estimate' && q.estimate) fresh.estimate = q.estimate;
  if (type === 'choice') {
    fresh.points = CHOICE_POINTS;
    fresh.othersCanAnswer = false;
    if (q.choice) fresh.choice = q.choice;
  }
  return fresh;
}

/**
 * Kompakter Auswahldialog für mehrseitige PDFs: Seitenbereich (z. B. „1-4“ oder „42-43“)
 * und Option, das Original-PDF nach dem Umwandeln zu entfernen. Liefert { pages, dropPdf } oder null.
 */
export function pickPdfPages(totalPages) {
  const defaultRange = totalPages <= 6 ? `1-${totalPages}` : '1-4';
  const defaultDrop = totalPages > 6;
  return new Promise((resolve) => {
    const close = (val) => {
      overlay.remove();
      window.removeEventListener('keydown', onKey, true);
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(null); }
    };

    const rangeInput = h('input', {
      type: 'text',
      class: 'pdf-range-input',
      value: defaultRange,
      placeholder: `z. B. ${defaultRange} oder 2, 5-6 oder alle`,
    });
    const dropCheck = h('input', { type: 'checkbox', checked: defaultDrop });
    const statusText = h('p', { class: 'muted small' });
    const okBtn = h('button', {
      class: 'primary',
      onclick: () => {
        const pages = parsePageRange(rangeInput.value, totalPages);
        if (pages.length) close({ pages, dropPdf: dropCheck.checked });
      },
    }, 'Seiten übernehmen');

    const update = () => {
      const pages = parsePageRange(rangeInput.value, totalPages);
      okBtn.disabled = pages.length === 0;
      if (!pages.length) {
        statusText.textContent = `Bitte gültige Seitenzahlen zwischen 1 und ${totalPages} eingeben (z. B. 1-4 oder 42-43).`;
      } else {
        const preview = pages.length <= 8 ? pages.join(', ') : `${pages.slice(0, 6).join(', ')}, … (${pages[pages.length - 1]})`;
        statusText.textContent = `${pages.length} Seite(n) ausgewählt: ${preview}`;
      }
    };
    rangeInput.addEventListener('input', update);
    rangeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !okBtn.disabled) {
        e.preventDefault();
        okBtn.click();
      }
    });

    const overlay = h('div', { class: 'modal-overlay' },
      h('div', { class: 'modal', role: 'dialog' },
        h('h2', {}, 'PDF-Seiten auswählen'),
        h('p', {}, `Das PDF hat ${totalPages} Seiten. Welche Seiten sollen übernommen werden?`),
        h('label', { class: 'field' },
          h('span', { class: 'field-label' }, 'Seitenbereich'),
          rangeInput,
          h('span', { class: 'hint' }, 'Einzelne Seiten mit Komma, Bereiche mit Bindestrich (z. B. „2, 5-6“ oder „alle“).'),
        ),
        statusText,
        h('label', { class: 'check', style: { marginBottom: '1rem' } },
          dropCheck,
          h('span', {}, 'Original-PDF danach entfernen (spart Speicherplatz)'),
        ),
        h('div', { class: 'modal-buttons' },
          h('button', { onclick: () => close(null) }, 'Abbrechen'),
          okBtn,
        ),
      ),
    );
    update();
    window.addEventListener('keydown', onKey, true);
    document.body.append(overlay);
    rangeInput.focus();
    rangeInput.select();
  });
}

let active = null;

export function leaveEditor() {
  const a = active;
  active = null;
  return a?.dispose();
}

export async function showEditor(root, quizId) {
  await leaveEditor();
  const quiz = await window.studio.loadQuiz(quizId);
  const mediaUrl = (rel) => window.studio.mediaUrl(quiz.id, rel);
  const sound = new SoundPlayer(mediaUrl);

  const sel = { catId: quiz.categories[0]?.id || null, qid: null, kids: false };
  let previewPhase = 'question';

  // ---------- Speichern ----------
  let saveTimer = null;
  let saving = Promise.resolve();
  const status = h('span', { class: 'save-status muted' }, 'Gespeichert ✓');
  function save() {
    clearTimeout(saveTimer);
    saving = saving
      .then(() => window.studio.saveQuiz(quiz))
      .then(() => (status.textContent = 'Gespeichert ✓'))
      .catch((err) => {
        status.textContent = 'Speichern fehlgeschlagen!';
        notify(`Speichern fehlgeschlagen: ${err.message}`, 'error');
      });
    return saving;
  }
  /** Nach jeder Änderung: speichern (verzögert) und abhängige Bereiche auffrischen. */
  function touch() {
    status.textContent = 'Wird gespeichert …';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 500);
    renderCatList();
    renderTabs();
    renderQList();
    renderChecks();
    renderPreview();
  }

  active = {
    async dispose() {
      sound.stop();
      clearTimeout(saveTimer);
      await save();
      await window.studio.pruneMedia?.(quiz.id).catch(() => {});
    },
  };
  // Für Testabläufe erreichbar
  window.__editor = { quiz, sel, touch, renderAll: () => renderAll() };

  // ---------- Hilfen ----------
  const cat = () => quiz.categories.find((c) => c.id === sel.catId) || null;
  const list = (c = cat()) => (c ? (sel.kids ? c.kidsQuestions : c.questions) : []);
  const findQ = () => {
    for (const c of quiz.categories) {
      for (const [arr, kids] of [[c.questions, false], [c.kidsQuestions, true]]) {
        const q = arr.find((x) => x.id === sel.qid);
        if (q) return { c, arr, q, kids };
      }
    }
    return null;
  };
  const move = (arr, i, d) => {
    const j = i + d;
    if (j < 0 || j >= arr.length) return false;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    return true;
  };

  /** Eingabefeld, das direkt in obj[key] schreibt. */
  function input(obj, key, { type = 'text', placeholder = '', rows = 0, onInput, cls } = {}) {
    const el = rows
      ? h('textarea', { rows, placeholder, class: cls })
      : h('input', { type, placeholder, class: cls, step: type === 'number' ? 'any' : null });
    el.value = obj[key] ?? '';
    el.addEventListener('input', () => {
      obj[key] = type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value;
      onInput?.(el.value);
      touch();
    });
    return el;
  }
  const field = (label, control, hint) =>
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint ? h('span', { class: 'hint' }, hint) : null);

  async function upload(accept) {
    const file = await pickFile(accept);
    if (!file) return null;
    if (file.size > 60 * 1024 * 1024) {
      notify('Die Datei ist größer als 60 MB – bitte eine kleinere Datei wählen.', 'error');
      return null;
    }
    let name = file.name;
    let bytes = new Uint8Array(await file.arrayBuffer());
    if (accept.startsWith('audio') && (isMidi(bytes) || isMidiName(name))) {
      // MIDI enthält nur Noten: einmal in Ton umrechnen, danach ist es eine normale Tondatei
      try {
        bytes = midiToWav(bytes);
      } catch (err) {
        console.warn('MIDI nicht lesbar', err);
        notify(`„${name}“ lässt sich nicht als MIDI-Datei lesen. ${err.message}`, 'error');
        return null;
      }
      name = name.replace(/\.[^.]*$/, '') + '.wav';
    }
    return window.studio.addMedia(quiz.id, name, bytes);
  }

  // ---------- Bereiche ----------
  const regions = {
    catList: h('div', { class: 'ed-cat-list' }),
    settings: h('div', { class: 'ed-settings' }),
    checks: h('div', { class: 'ed-checks' }),
    catHead: h('div', { class: 'ed-cat-head' }),
    tabs: h('div', { class: 'tabs' }),
    qList: h('div', { class: 'ed-q-list' }),
    form: h('div', { class: 'ed-form' }),
    preview: h('div', { class: 'ed-preview' }),
  };

  const titleInput = input(quiz, 'title', { cls: 'title-input', placeholder: 'Titel des Quiz' });

  root.replaceChildren(
    h('div', { class: 'editor' },
      h('header', { class: 'editor-bar' },
        h('button', { onclick: () => (location.hash = '') }, '← Übersicht'),
        titleInput,
        status,
        h('button', {
          title: 'Druckbaren Moderations-Spickzettel mit allen Fragen, Lösungen und Notizen öffnen',
          onclick: async () => {
            try {
              const html = renderCheatSheetHtml(quiz);
              await window.studio.printCheatSheet(html, quiz.title || 'Bibelquiz');
            } catch (err) {
              notify(`Spickzettel drucken fehlgeschlagen: ${err.message}`, 'error');
            }
          },
        }, '🖨️ Spickzettel drucken'),
        h('button', { class: 'primary', onclick: async () => { await save(); location.hash = `setup/${quiz.id}`; } }, '▶ Spielen'),
      ),
      h('div', { class: 'editor-main' },
        h('aside', { class: 'ed-col ed-left' },
          h('h3', {}, 'Kategorien'),
          regions.catList,
          h('button', { class: 'small-btn', onclick: addCategory }, '+ Kategorie'),
          h('h3', {}, 'Einstellungen'),
          regions.settings,
          h('h3', {}, 'Prüfung'),
          regions.checks,
        ),
        h('section', { class: 'ed-col ed-mid' }, regions.catHead, regions.tabs, regions.qList),
        h('section', { class: 'ed-col ed-right' }, regions.preview, regions.form),
      ),
    ),
  );

  function renderAll() {
    renderCatList();
    renderSettings();
    renderChecks();
    renderCatHead();
    renderTabs();
    renderQList();
    renderForm();
    renderPreview();
  }

  // ---------- Kategorien ----------
  function addCategory() {
    const c = createCategory(`Kategorie ${quiz.categories.length + 1}`, DEFAULT_COLORS[quiz.categories.length % DEFAULT_COLORS.length]);
    quiz.categories.push(c);
    sel.catId = c.id;
    sel.qid = null;
    sel.kids = false;
    touch();
    renderAll();
    regions.catHead.querySelector('input')?.select();
  }

  function renderCatList() {
    regions.catList.replaceChildren(
      ...quiz.categories.map((c, i) =>
        h('div', { class: `ed-cat-item${c.id === sel.catId ? ' active' : ''}`, onclick: () => selectCat(c.id) },
          h('span', { class: 'dot', style: { background: c.color } }),
          h('span', { class: 'grow name' }, c.name || '(ohne Namen)'),
          h('span', { class: 'muted small' }, String(c.questions.length) + (c.kidsQuestions.length ? ` +${c.kidsQuestions.length}🧒` : '')),
          c.id === sel.catId
            ? h('span', { class: 'mini-actions' },
                h('button', { class: 'icon', title: 'Nach oben', disabled: i === 0, onclick: (e) => { e.stopPropagation(); move(quiz.categories, i, -1); touch(); } }, '↑'),
                h('button', { class: 'icon', title: 'Nach unten', disabled: i === quiz.categories.length - 1, onclick: (e) => { e.stopPropagation(); move(quiz.categories, i, 1); touch(); } }, '↓'),
              )
            : null,
        ),
      ),
    );
    if (!quiz.categories.length) regions.catList.append(h('p', { class: 'muted small' }, 'Noch keine Kategorie.'));
  }

  function selectCat(id) {
    if (sel.catId === id) return;
    sel.catId = id;
    sel.qid = null;
    sel.kids = false;
    renderAll();
  }

  function renderCatHead() {
    const c = cat();
    if (!c) {
      regions.catHead.replaceChildren(h('p', { class: 'muted' }, 'Links eine Kategorie anlegen oder auswählen.'));
      return;
    }
    regions.catHead.replaceChildren(
      h('div', { class: 'row' },
        input(c, 'name', { cls: 'grow cat-name', placeholder: 'Name der Kategorie (auch Emojis möglich)' }),
        h('input', { type: 'color', value: c.color, title: 'Farbe', oninput: (e) => { c.color = e.target.value; touch(); } }),
        h('button', { class: 'icon', title: 'Kategorie löschen', onclick: () => deleteCategory(c) }, '🗑'),
      ),
      h('label', { class: 'row cat-desc' },
        h('span', { class: 'muted small' }, 'Erklärung'),
        input(c, 'description', {
          cls: 'grow',
          placeholder: categoryDescription({ ...c, description: '' }) || 'Ein Satz, der die Kategorie im Intro erklärt',
        }),
      ),
      h('label', { class: 'row answer-mode' },
        h('span', { class: 'muted small' }, 'Wer antwortet?'),
        h('select', {
          onchange: (e) => { c.answerMode = e.target.value; touch(); renderForm(); },
        }, Object.entries(ANSWER_MODES).map(([k, label]) => h('option', { value: k, selected: (c.answerMode || 'team') === k }, label))),
        h('span', { class: 'muted small' }, c.answerMode === 'all'
          ? 'Alle Teams antworten (z. B. auf Zettel) – jedes richtige Team bekommt die Punkte.'
          : 'Nur das Team, das das Feld gewählt hat, antwortet.'),
      ),
    );
  }

  function renderTabs() {
    const c = cat();
    if (!c) return regions.tabs.replaceChildren();
    regions.tabs.replaceChildren(
      h('button', { class: sel.kids ? '' : 'on', onclick: () => { sel.kids = false; sel.qid = null; renderAll(); } },
        `Fragen (${c.questions.length})`),
      h('button', { class: sel.kids ? 'on' : '', onclick: () => { sel.kids = true; sel.qid = null; renderAll(); } },
        `🧒 Kinderfragen (${c.kidsQuestions.length})`),
    );
  }

  async function deleteCategory(c) {
    const n = c.questions.length + c.kidsQuestions.length;
    if (n) {
      const ok = await choose('Kategorie löschen?', `„${c.name}“ und ihre ${n} Fragen werden gelöscht.`, [
        { label: 'Abbrechen', value: false },
        { label: 'Löschen', value: true, danger: true },
      ]);
      if (!ok) return;
    }
    const i = quiz.categories.indexOf(c);
    quiz.categories.splice(i, 1);
    sel.catId = quiz.categories[Math.max(0, i - 1)]?.id || null;
    sel.qid = null;
    touch();
    renderAll();
  }

  // ---------- Fragenliste ----------
  function renderQList() {
    const c = cat();
    if (!c) return regions.qList.replaceChildren();
    const arr = list(c);
    const typeButtons = Object.entries(QUESTION_TYPES).map(([type, t]) =>
      h('button', { class: 'type-btn', onclick: () => addQuestion(type) }, `${t.icon} ${t.label}`),
    );
    regions.qList.replaceChildren(
      arr.length
        ? h('ol', { class: 'q-items' },
            arr.map((q, i) =>
              h('li', { class: `q-item${q.id === sel.qid ? ' active' : ''}`, onclick: () => selectQ(q.id) },
                h('span', { class: 'q-pts', style: { '--cat': c.color } }, boardLabel(q)),
                h('span', { class: 'q-type', title: QUESTION_TYPES[q.type].label }, QUESTION_TYPES[q.type].icon),
                h('span', { class: 'grow q-text' }, q.prompt || q.answer || (q.type === 'emoji' ? q.hints.join(' ') : '') || h('em', { class: 'muted' }, 'leer')),
                q.id === sel.qid
                  ? h('span', { class: 'mini-actions' },
                      h('button', { class: 'icon', title: 'Nach oben', disabled: i === 0, onclick: (e) => { e.stopPropagation(); move(arr, i, -1); touch(); } }, '↑'),
                      h('button', { class: 'icon', title: 'Nach unten', disabled: i === arr.length - 1, onclick: (e) => { e.stopPropagation(); move(arr, i, 1); touch(); } }, '↓'),
                      h('button', { class: 'icon', title: 'Duplizieren', onclick: (e) => { e.stopPropagation(); duplicateQ(arr, i); } }, '⧉'),
                      h('button', { class: 'icon', title: 'Löschen', onclick: (e) => { e.stopPropagation(); deleteQ(arr, i); } }, '🗑'),
                    )
                  : null,
              ),
            ),
          )
        : h('p', { class: 'muted' }, sel.kids
            ? 'Noch keine Kinderfragen. Sie erscheinen beim Spielen als eigene Zeile, wenn „Kinder spielen mit“ an ist.'
            : 'Noch keine Fragen in dieser Kategorie.'),
      h('div', { class: 'add-q' }, h('span', { class: 'muted small' }, sel.kids ? '+ Kinderfrage:' : '+ Frage:'), typeButtons),
    );
  }

  function selectQ(qid) {
    if (sel.qid === qid) return;
    sel.qid = qid;
    sound.stop();
    renderQList();
    renderForm();
    renderPreview();
  }

  function addQuestion(type) {
    const arr = list();
    const last = arr[arr.length - 1];
    const points = sel.kids ? (last ? last.points + 100 : 100) : last ? last.points + (last.points >= 100 ? 100 : 50) : 100;
    const q = createQuestion(type, type === 'choice' ? CHOICE_POINTS : points || 100);
    if (type === 'emoji' || type === 'reveal') q.prompt = 'Welche Geschichte ist das?';
    if (type === 'audio') q.prompt = 'Welches Lied ist das?';
    if (type === 'choice') q.othersCanAnswer = false; // bei zwei Möglichkeiten wäre Klauen geschenkt
    if (type === 'blitz') q.label = 'Blitz';
    arr.push(q);
    sel.qid = q.id;
    previewPhase = 'question';
    touch();
    renderForm();
    regions.form.querySelector('textarea, input:not([type=number])')?.focus();
  }

  function duplicateQ(arr, i) {
    const copy = { ...structuredClone(arr[i]), id: newId('q') };
    arr.splice(i + 1, 0, copy);
    sel.qid = copy.id;
    touch();
    renderForm();
  }

  async function deleteQ(arr, i) {
    const q = arr[i];
    const ok = await choose('Frage löschen?', q.prompt || q.answer || 'Diese Frage', [
      { label: 'Abbrechen', value: false },
      { label: 'Löschen', value: true, danger: true },
    ]);
    if (!ok) return;
    arr.splice(i, 1);
    sel.qid = arr[Math.min(i, arr.length - 1)]?.id || null;
    touch();
    renderForm();
  }

  // ---------- Frage-Formular ----------
  function renderForm() {
    sound.stop();
    const found = findQ();
    if (!found) {
      regions.form.replaceChildren(h('p', { class: 'muted' }, 'Eine Frage auswählen oder unten in der Mitte eine neue anlegen.'));
      return;
    }
    const { q, c, arr, kids } = found;
    const typeSelect = h('select', {
      onchange: (e) => changeType(arr, q, e.target.value),
    }, Object.entries(QUESTION_TYPES).map(([type, t]) => h('option', { value: type, selected: q.type === type }, `${t.icon} ${t.label}`)));

    const parts = [
      h('div', { class: 'form-grid' },
        field('Typ', typeSelect),
        field('Punkte', input(q, 'points', { type: 'number' })),
        field('Text am Brett', input(q, 'label', { placeholder: String(q.points) }), 'leer = Punktzahl'),
      ),
    ];

    if (q.type !== 'blitz') {
      const promptEl = input(q, 'prompt', { rows: 3 });
      parts.push(withSuggestions(field(q.type === 'emoji' ? 'Frage (optional)' : 'Frage', promptEl), promptEl, found));
    }
    if (q.type === 'emoji') {
      parts.push(field('Emojis – eine Zeile pro Schritt', hintsInput(q, 'z. B.\n🐑👦\n🪨\n🎯'),
        'Jede Zeile wird mit „Weiter“ einzeln aufgedeckt. Emojis einfügen: Mac Ctrl+Cmd+Leertaste, Windows Win+Punkt.'));
      parts.push(field('Erklärung je Emoji-Zeile (optional)', notesInput(q, 'z. B.\nDavid, der Hirtenjunge\nein Stein aus dem Bach\ntrifft Goliath an der Stirn'),
        'Gleiche Reihenfolge wie die Emojis, eine Zeile je Emoji-Zeile (leere Zeile = keine Erklärung). Steht bei der Auflösung unter dem Emoji.'));
    }
    if (q.type === 'reveal') {
      parts.push(mediaField(q, 'image', 'Bild', 'image/*'));
      parts.push(field('Hinweise – eine Zeile pro Hinweis', hintsInput(q, 'z. B.\nAltes Testament\nFamilie'),
        'Werden nacheinander aufgedeckt. Ein Bild ist optional.'));
    }
    if (q.type === 'standard' || q.type === 'estimate') parts.push(mediaField(q, 'image', 'Bild (optional)', 'image/*'));
    if (q.type === 'audio') parts.push(audioFields(q));
    if (q.type === 'blitz') parts.push(blitzFields(q));
    if (q.type === 'choice') parts.push(choiceFields(q));

    if (q.type !== 'blitz') {
      parts.push(
        q.type === 'choice'
          ? field('Erklärung zur Auflösung (optional)', input(q, 'answer', { rows: 3, placeholder: 'leer = die richtige Möglichkeit' }),
              'Steht nach der Auflösung unter den Möglichkeiten, z. B. warum die andere falsch ist.')
          : (() => {
              const answerEl = input(q, 'answer', { rows: 3 });
              return withSuggestions(field('Antwort', answerEl, 'Mehrere Zeilen möglich.'), answerEl, found);
            })(),
        ...(q.type === 'estimate' ? [estimateField(q)] : []),
        field('Bibelstelle', input(q, 'reference', { placeholder: 'z. B. 1. Mose 6,14' })),
        bonusFields(q),
        field('Zusatzhilfe – nur bei Bedarf (optional)', linesInput(q, 'extraHints', 'z. B. die Liedzeilen vor dem letzten Hinweis:\nIhr Kinderlein, kommet, o kommet doch all!'),
          'Erscheint nicht mit „Weiter“. Beim Spielen blendest du die Zeilen nur ein, wenn keiner draufkommt (Taste E).'),
        songFields(q),
        sourceFields(q),
        c.answerMode === 'all'
          ? h('p', { class: 'muted small' }, '👥 In dieser Kategorie antworten alle Teams – beim Spielen kreuzt du an, welche Teams richtig lagen.')
          : h('div', { class: 'sub-box' },
              h('label', { class: 'check' },
                h('input', {
                  type: 'checkbox', checked: q.othersCanAnswer,
                  onchange: (e) => { q.othersCanAnswer = e.target.checked; touch(); },
                }),
                h('span', {}, 'Bei falsch dürfen die anderen Teams antworten',
                  h('br'), h('span', { class: 'muted small' }, `Wer dann richtig antwortet, bekommt die halben Punkte (${halfPoints(q.points)}).`)),
              ),
            ),
        phoneField(q, kids),
      );
    }
    parts.push(field('Notizen für die Moderation', input(q, 'notes', { rows: 2 }), 'Nur in der Moderator-Ansicht sichtbar.'));
    parts.push(
      h('div', { class: 'row form-foot' },
        h('button', {
          onclick: () => {
            arr.splice(arr.indexOf(q), 1);
            (kids ? c.questions : c.kidsQuestions).push(q);
            sel.kids = !kids;
            touch();
            renderAll();
          },
        }, kids ? '→ zur normalen Frage machen' : '→ zur Kinderfrage machen'),
      ),
    );
    regions.form.replaceChildren(h('h3', {}, kids ? '🧒 Kinderfrage bearbeiten' : 'Frage bearbeiten'), ...parts);
  }

  // ---------- Vorschläge aus dem Fragenpool beim Eintippen ----------
  // Der Pool ist groß – erst laden, wenn zum ersten Mal getippt wird.
  let suggestModule = null;
  const loadSuggest = () => (suggestModule ||= import('../../shared/pool/suggest.js').catch((err) => {
    suggestModule = null;
    throw err;
  }));

  /**
   * Unter einem Eingabefeld (Frage oder Antwort) passende Fragen aus dem Fragenpool vorschlagen – aus allen Kategorien.
   * Klick (oder Pfeiltasten + Enter) übernimmt die Frage und wandelt sie in den Typ der aktuellen Frage um.
   */
  function withSuggestions(fieldEl, el, { q, arr, kids }) {
    const box = h('div', { class: 'pool-suggest', hidden: true, role: 'listbox' });
    let items = [];
    let cur = -1;
    let timer = null;
    let typed = false;
    const hide = () => {
      box.hidden = true;
      items = [];
      cur = -1;
    };
    const mark = () => box.querySelectorAll('.ps-item').forEach((b, i) => {
      b.classList.toggle('active', i === cur);
      if (i === cur) b.scrollIntoView({ block: 'nearest' });
    });
    // Klicks in die Liste (auch Scrollleiste, Kopfzeile) nehmen dem Feld nicht den Fokus
    box.addEventListener('mousedown', (e) => e.preventDefault());

    function take(s, keepType = false) {
      const { adaptQuestion } = s.mod;
      const type = keepType ? s.entry.q.type : q.type;
      const { q: fresh, changed, note } = adaptQuestion(s.entry, type, { points: q.points, id: q.id });
      // Einstellungen des Feldes, die der Pool nicht kennt, behalten (Text am Brett, Bild, Lied, Noten, Handy-Modus …)
      const empty = (v) => v == null || v === '' || v === 'auto' || (Array.isArray(v) && !v.length);
      for (const k of ['label', 'image', 'song', 'sheet', 'sheetPages', 'phoneMode', 'extraHints']) {
        if (!empty(q[k]) && empty(fresh[k])) fresh[k] = q[k];
      }
      if (q.othersCanAnswer && fresh.type !== 'choice') fresh.othersCanAnswer = true;
      if (fresh.type === 'audio' && q.audio?.file) fresh.audio = q.audio;
      arr[arr.indexOf(q)] = fresh;
      hide();
      touch();
      renderForm();
      notify(changed ? `Frage aus dem Fragenpool übernommen und umgewandelt (${note}).` : 'Frage aus dem Fragenpool übernommen.');
    }

    async function search() {
      const text = el.value;
      let mod;
      try {
        mod = await loadSuggest();
      } catch {
        return hide(); // ohne Pool einfach keine Vorschläge
      }
      if (el.value !== text || !el.isConnected || document.activeElement !== el) return; // Feld inzwischen verlassen
      const inQuiz = new Set(quiz.categories.flatMap((c) => [...c.questions, ...c.kidsQuestions]).map((x) => x.poolId).filter(Boolean));
      const found = mod.suggestQuestions(text, { type: q.type, kids, exclude: q.poolId ? [q.poolId] : [] });
      if (!found.length) return hide();
      items = found.map((s) => ({ ...s, mod }));
      cur = -1;
      box.replaceChildren(
        h('div', { class: 'ps-head muted small' }, '💡 Schon im Fragenpool – zum Übernehmen anklicken (Esc schließt)'),
        ...items.map((s, i) => {
          const pq = s.entry.q;
          const shown = mod.suggestionTitle(pq);
          const answer = pq.type === 'choice' ? (pq.choice?.options?.[pq.choice.correct ?? 0] || pq.answer) : pq.answer;
          const from = QUESTION_TYPES[pq.type];
          return h('div', { class: 'ps-row' },
            h('button', {
              class: 'ps-item', type: 'button', role: 'option',
              onmousedown: (e) => e.preventDefault(), // Feld behält den Fokus
              onclick: () => take(s),
            },
              h('span', { class: 'ps-q' }, shown),
              h('span', { class: 'ps-a' }, `→ ${String(answer || '').split('\n')[0]}`),
              h('span', { class: 'ps-meta muted small' },
                `${from.icon} ${s.kindLabel}${s.entry.kids ? ' · 🧒' : ''}${inQuiz.has(s.entry.id) ? ' · schon im Quiz' : ''}`,
                s.sameType ? '' : ` · wird zu ${QUESTION_TYPES[q.type].icon} ${QUESTION_TYPES[q.type].label} umgewandelt`),
            ),
            s.sameType ? null : h('button', {
              class: 'ps-keep small', type: 'button', title: `Frage als ${from.label} übernehmen (Typ wechselt)`,
              onmousedown: (e) => e.preventDefault(),
              onclick: () => take(s, true),
            }, `${from.icon} so übernehmen`),
          );
        }),
      );
      box.hidden = false;
    }

    let blurTimer = null;
    el.addEventListener('input', () => {
      typed = true;
      clearTimeout(blurTimer);
      clearTimeout(timer);
      timer = setTimeout(search, 180);
    });
    el.addEventListener('focus', () => {
      clearTimeout(blurTimer);
      if (typed && el.value.trim()) search();
    });
    el.addEventListener('blur', () => {
      clearTimeout(timer);
      blurTimer = setTimeout(hide, 120);
    });
    el.addEventListener('keydown', (e) => {
      if (box.hidden || !items.length) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        hide();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (e.key === 'ArrowDown') cur = (cur + 1) % items.length;
        else cur = cur <= 0 ? items.length - 1 : cur - 1;
        mark();
      } else if (e.key === 'Enter' && cur >= 0) {
        e.preventDefault();
        take(items[cur]);
      }
    });
    return h('div', { class: 'suggest-wrap' }, fieldEl, box);
  }

  /** Wie antworten die Teams auf dieser Frage, wenn Handys mitspielen? */
  function phoneField(q, kids) {
    const auto = phoneModeFor({ ...q, phoneMode: 'auto' }, kids);
    return field('📱 Wenn Handys mitspielen',
      h('select', { onchange: (e) => { q.phoneMode = e.target.value; touch(); } },
        Object.entries(PHONE_MODES).map(([value, label]) =>
          h('option', { value, selected: (q.phoneMode || 'auto') === value },
            value === 'auto' ? `${label} (${PHONE_MODES[auto]})` : label)),
      ),
      'Buzzer: wer zuerst drückt, antwortet laut. Eintippen: jedes Team loggt eine Antwort ein – entweder gewinnt das erste richtige Team, oder jedes richtige Team bekommt die Punkte.');
  }

  function changeType(arr, q, type) {
    arr[arr.indexOf(q)] = convertQuestionType(q, type);
    touch();
    renderForm();
  }

  /** Entweder-Oder: zwei bis vier Möglichkeiten, eine davon richtig. */
  function choiceFields(q) {
    q.choice = normalizeChoice(q.choice);
    const box = h('div', { class: 'sub-box' });
    const draw = () => {
      const rows = q.choice.options.map((text, i) => {
        const el = h('input', { type: 'text', value: text, placeholder: i ? 'z. B. die knapp danebenliegende Fassung' : 'z. B. die richtige Fassung' });
        el.addEventListener('input', () => { q.choice.options[i] = el.value; touch(); });
        return h('div', { class: 'row' },
          h('label', { class: 'check', title: 'Diese Möglichkeit ist richtig' },
            h('input', {
              type: 'radio', name: `choice-${q.id}`, checked: q.choice.correct === i,
              onchange: () => { q.choice.correct = i; touch(); },
            }),
            h('strong', {}, ` ${choiceLetter(i)} `),
          ),
          h('div', { class: 'grow' }, el),
          q.choice.options.length > 2
            ? h('button', {
                class: 'small-btn', title: 'Möglichkeit entfernen',
                onclick: () => {
                  q.choice.options.splice(i, 1);
                  if (q.choice.correct >= q.choice.options.length || q.choice.correct === i) q.choice.correct = 0;
                  else if (q.choice.correct > i) q.choice.correct -= 1;
                  touch(); draw();
                },
              }, '✕')
            : null,
        );
      });
      box.replaceChildren(
        h('div', { class: 'label' }, 'Möglichkeiten – die richtige ankreuzen'),
        ...rows,
        q.choice.options.length < 4
          ? h('button', { class: 'small-btn', onclick: () => { q.choice.options.push(''); touch(); draw(); } }, '+ Möglichkeit')
          : null,
        h('label', { class: 'check', title: 'Erst die Frage allein zeigen – wer schon dann richtig antwortet, bekommt Extrapunkte' },
          h('input', {
            type: 'checkbox', checked: q.choice.early !== false,
            onchange: (ev) => {
              if (ev.target.checked) delete q.choice.early;
              else q.choice.early = false;
              touch();
            },
          }),
          ` Erst ohne Möglichkeiten fragen (+${CHOICE_EARLY_BONUS} Extrapunkte für frühe Antwort)`,
        ),
        h('p', { class: 'muted small' }, 'Abschalten, wenn man die Frage ohne die Möglichkeiten gar nicht beantworten kann (z. B. „Welche Aussage stimmt?“) – dann stehen die Möglichkeiten gleich mit der Frage da.'),
        h('p', { class: 'muted small' }, `Vier Möglichkeiten: ganz verschiedene oder fast gleiche (z. B. ein Wort vertauscht). Entweder-Oder zählt immer ${CHOICE_POINTS} Punkte. Am Beamer leuchtet bei der Auflösung die richtige grün, die anderen werden durchgestrichen.`),
      );
    };
    draw();
    return box;
  }

  /** Schätzfrage: Lösung als Zahl für den Zahlenstrahl (leer = aus der Antwort lesen). */
  function estimateField(q) {
    q.estimate ||= { value: null };
    const guessed = () => {
      const v = estimateValue({ ...q, estimate: { value: null } });
      return v == null ? 'Aus der Antwort lässt sich keine Zahl lesen – bitte eintragen.' : `Leer lassen = ${v.toLocaleString('de-DE')} (aus der Antwort gelesen).`;
    };
    const hint = h('span', {}, guessed());
    const el = h('input', { type: 'number', step: 'any', placeholder: 'z. B. 1189', value: q.estimate.value ?? '' });
    el.addEventListener('input', () => {
      q.estimate.value = el.value === '' ? null : Number(el.value);
      touch();
    });
    return field('Lösung als Zahl (für den Zahlenstrahl)', el,
      h('span', {}, 'Beim Spielen trägst du die Tipps der Teams ein; nach der Auflösung zeigt ein Zahlenstrahl, wer am nächsten lag. ', hint));
  }

  function hintsInput(q, placeholder) {
    const el = h('textarea', { rows: 6, placeholder, class: 'hints' });
    el.value = q.hints.join('\n');
    el.addEventListener('input', () => {
      q.hints = el.value.split('\n').map((s) => s.trim()).filter(Boolean);
      touch();
    });
    return el;
  }

  /** Erklärungen zu den Emojis: leere Zeilen bleiben stehen, damit jede Erklärung bei ihrem Emoji bleibt. */
  function notesInput(q, placeholder) {
    const el = h('textarea', { rows: 6, placeholder, class: 'hints' });
    el.value = (q.hintNotes || []).join('\n');
    el.addEventListener('input', () => {
      const lines = el.value.split('\n').map((s) => s.trim());
      while (lines.length && !lines[lines.length - 1]) lines.pop();
      q.hintNotes = lines;
      touch();
    });
    return el;
  }

  function linesInput(q, key, placeholder) {
    const el = h('textarea', { rows: 3, placeholder, class: 'hints' });
    el.value = (q[key] || []).join('\n');
    el.addEventListener('input', () => {
      q[key] = el.value.split('\n').map((s) => s.trim()).filter(Boolean);
      touch();
    });
    return el;
  }

  /** Quellen-Overlay nach der Auflösung: Noten (PDF/Bild) mit Ausschnitt und Markierungen, Bibelstelle mit Markierungen. */
  function sourceFields(q) {
    q.sheetPages ||= [];
    q.marks ||= [];
    const name = (rel) => String(rel).replace(/^media\//, '');
    const refresh = () => { touch(); renderForm(); renderPreview(); };
    let busy = null; // Fortschritt beim Umwandeln

    /** PDF → Seitenbilder (mit Seiten-Auswahl bei mehr als 1 Seite; ersetzt die bisherigen Seiten). */
    async function convertPdf(bytes, { baseName, freshFile = null } = {}) {
      const base = (baseName || name(q.sheet || 'noten')).replace(/\.pdf$/i, '');
      busy.textContent = 'PDF wird geprüft …';
      try {
        const { pdfPageCount, pdfToImages } = await import('../pdfpages.js');
        const total = await pdfPageCount(bytes);
        let selectedPages = [1];
        let dropPdf = false;
        if (total > 1) {
          busy.textContent = '';
          const picked = await pickPdfPages(total);
          if (!picked) return;
          selectedPages = picked.pages;
          dropPdf = picked.dropPdf;
        }
        busy.textContent = 'PDF wird in Seitenbilder umgewandelt …';
        const imgs = await pdfToImages(bytes, {
          pages: selectedPages,
          onPage: (idx, all, pdfPage) => (busy.textContent = `PDF wird umgewandelt: Seite ${pdfPage} (${idx} von ${all}) …`),
        });
        const pages = [];
        for (const im of imgs) {
          const rel = await window.studio.addMedia(quiz.id, `${base}-seite${im.pdfPage}.jpg`, im.bytes);
          pages.push({ file: rel, w: im.w, h: im.h, pdfPage: im.pdfPage, crop: null, marks: [] });
        }
        if (dropPdf) {
          q.sheet = null;
        } else if (freshFile) {
          q.sheet = await window.studio.addMedia(quiz.id, freshFile.name, bytes);
        }
        q.sheetPages = pages;
        notify(`${pages.length} Notenseite(n) erzeugt – jetzt Ausschnitt wählen und markieren (✂️).`);
      } catch (err) {
        notify(`PDF konnte nicht umgewandelt werden: ${err.message}. Du kannst Seitenbilder auch selbst hinzufügen.`, 'error');
      }
      refresh();
    }

    async function chooseSheet() {
      const file = await pickFile('application/pdf,image/*');
      if (!file) return;
      if (file.size > 60 * 1024 * 1024) return notify('Die Datei ist größer als 60 MB – bitte eine kleinere Datei wählen.', 'error');
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (isPdf(file.name)) return convertPdf(bytes, { baseName: file.name, freshFile: file });
      const rel = await window.studio.addMedia(quiz.id, file.name, bytes);
      q.sheet = rel;
      const { imageSize } = await import('../pdfpages.js');
      q.sheetPages = [{ file: rel, ...(await imageSize(mediaUrl(rel))), crop: null, marks: [] }];
      refresh();
      editPage(0);
    }

    async function addPage() {
      const rel = await upload('image/*');
      if (!rel) return;
      const { imageSize } = await import('../pdfpages.js');
      q.sheetPages.push({ file: rel, ...(await imageSize(mediaUrl(rel))), crop: null, marks: [] });
      refresh();
    }

    const sheetSearchPhrases = () => {
      if (q.type === 'reveal') return (q.hints || []).map((x) => String(x).trim()).filter(Boolean);
      if (q.type === 'choice') {
        const right = choiceCorrect(q).trim();
        return right ? [right] : [];
      }
      return markPhrases(q);
    };
    const markHint = () => {
      if (q.type === 'choice') return markPhrases({ ...q, marks: [] }).join('');
      if (q.type === 'reveal') return q.hints.filter((x) => x.trim()).join('  ·  ');
      return '';
    };
    async function editPage(i) {
      const page = q.sheetPages[i];
      if (!page) return;
      const phrases = sheetSearchPhrases();
      const autoMark = phrases.length
        ? async (existingMarks = []) => {
            let boxes = [];
            if (q.sheet && isPdf(q.sheet)) {
              const bytes = await window.studio.readMedia(quiz.id, q.sheet);
              if (bytes) {
                const { pdfTextBoxes } = await import('../pdfpages.js');
                boxes = await pdfTextBoxes(bytes, page.pdfPage || i + 1);
              }
            }
            if (!boxes.length && window.studio.ocrImage) {
              boxes = (await window.studio.ocrImage(quiz.id, page.file).catch(() => [])) || [];
            }
            if (!boxes.length) return { marks: [], matchedCount: 0, totalCount: phrases.length, noText: true };
            const { matchSheetPhrases } = await import('../../shared/sheet-match.js');
            return { ...matchSheetPhrases(boxes, phrases, { existingMarks }), noText: false };
          }
        : null;
      const { editSheetPage } = await import('./sheet-edit.js');
      if (await editSheetPage(page, { mediaUrl, hint: markHint(), autoMark })) {
        previewPhase = 'source';
        refresh();
      }
    }

    const pct = (v) => `${v * 100}%`;
    const thumb = (p, i) => h('div', { class: 'sheet-page' },
      h('div', { class: 'thumb-box', title: 'Ausschnitt & Markierungen', style: { aspectRatio: p.w && p.h ? `${p.w} / ${p.h}` : null }, onclick: () => editPage(i) },
        h('img', { src: mediaUrl(p.file), alt: '' }),
        p.crop ? h('div', { class: 'tb-crop', style: { left: pct(p.crop.x), top: pct(p.crop.y), width: pct(p.crop.w), height: pct(p.crop.h) } }) : null,
        (p.marks || []).map((m) => h('div', { class: 'tb-mark', style: { left: pct(m.x), top: pct(m.y), width: pct(m.w), height: pct(m.h) } })),
      ),
      h('small', { class: 'muted' }, `Seite ${i + 1}${p.marks?.length ? ` · 🖍️${p.marks.length}` : ''}`),
      h('div', { class: 'row' },
        h('button', { class: 'small-btn', title: 'Ausschnitt & Markierungen', onclick: () => editPage(i) }, '✂️'),
        h('button', { class: 'small-btn', title: 'Nach vorn', disabled: i === 0, onclick: () => { move(q.sheetPages, i, -1); refresh(); } }, '◀'),
        h('button', { class: 'small-btn', title: 'Seite entfernen', onclick: () => { q.sheetPages.splice(i, 1); refresh(); } }, '✕'),
      ),
    );

    busy = h('span', { class: 'muted small' });
    const sheetRow = h('div', { class: 'media-field' },
      q.sheet
        ? isPdf(q.sheet)
          ? h('a', { href: mediaUrl(q.sheet), target: '_blank', rel: 'noopener' }, `📄 ${name(q.sheet)}`)
          : h('span', {}, `🖼️ ${name(q.sheet)}`)
        : q.sheetPages.length
          ? h('span', { class: 'muted small' }, `🖼️ ${q.sheetPages.length} Seitenbild(er) (ohne Original-PDF)`)
          : h('span', { class: 'muted small' }, 'keine Noten'),
      h('button', { onclick: chooseSheet }, q.sheet || q.sheetPages.length ? 'Ersetzen …' : 'PDF oder Bild wählen …'),
      q.sheet || q.sheetPages.length ? h('button', { class: 'icon', title: 'Entfernen', onclick: () => { q.sheet = null; q.sheetPages = []; refresh(); } }, '✕') : null,
      busy,
    );
    const pagesRow = q.sheet || q.sheetPages.length
      ? h('div', {},
          h('div', { class: 'row' },
            h('span', { class: 'muted small grow' },
              q.sheetPages.length
                ? 'Auf eine Seite klicken: Ausschnitt aufziehen (✂️) und Wörter gelb markieren (🖍️).'
                : 'Noch keine Seitenbilder – der Beamer zeigt die PDF dann im PDF-Betrachter (ohne Ausschnitt).'),
            q.sheet && isPdf(q.sheet)
              ? h('button', {
                  class: 'small-btn',
                  onclick: async () => {
                    if (q.sheetPages.length && !(await choose('Seiten neu erzeugen?', 'Ausschnitte und Markierungen der bisherigen Seiten gehen verloren.', [{ label: 'Abbrechen', value: false }, { label: 'Neu erzeugen', value: true, danger: true }]))) return;
                    convertPdf(await window.studio.readMedia(quiz.id, q.sheet));
                  },
                }, q.sheetPages.length ? 'Seiten neu aus PDF' : 'Seiten aus PDF erzeugen')
              : null,
            h('button', { class: 'small-btn', onclick: addPage }, '+ Seitenbild'),
          ),
          q.sheetPages.length ? h('div', { class: 'sheet-pages' }, q.sheetPages.map(thumb)) : null,
        )
      : null;

    // Bibelstelle + was darin markiert wird
    const status = h('span', {});
    const markStatus = h('span', {});
    const showStatus = () => {
      const ref = passageRef(q);
      status.textContent = !ref ? 'Keine Bibelstelle.' : hasPassage(ref) ? `Zeigt: ${ref} (Lutherbibel 1912).` : `„${ref}“ ist keine lesbare Bibelstelle – es wird nichts gezeigt.`;
      marksField.hidden = !hasPassage(ref);
      const phrases = markPhrases(q);
      if (!hasPassage(ref) || !phrases.length) { markStatus.textContent = phrases.length ? '' : ' Es wird nichts markiert.'; return; }
      loadBible().then((bible) => {
        const r = markPassage(passageText(bible, ref, STAGE_VERSES), phrases);
        markStatus.textContent = ` Im Text gefunden: ${r.found} von ${r.total}.` + (r.found < r.total ? ' Nicht Gefundenes oben genauer eintragen (Wortlaut der Lutherbibel).' : '');
      });
    };
    const passage = input(q, 'passage', { placeholder: q.reference ? `leer = ${q.reference}` : 'z. B. Lukas 2,8–14', onInput: () => { showStatus(); renderPreview(); } });
    const marksInput = h('textarea', {
      rows: 2, class: 'hints',
      placeholder: q.type === 'choice' ? 'leer = die richtige Möglichkeit, z. B.\nbabylonischen Mantel' : q.type === 'reveal' ? 'leer = die Hinweise' : 'z. B. ein Wort oder eine Wendung je Zeile',
    });
    marksInput.value = q.marks.join('\n');
    marksInput.addEventListener('input', () => {
      q.marks = marksInput.value.split('\n').map((x) => x.trim()).filter(Boolean);
      touch();
      showStatus();
    });
    const marksField = field('Im Bibeltext gelb markieren', marksInput,
      h('span', {}, 'Ein Wort oder eine Wendung je Zeile, „-“ = nichts markieren.', markStatus));
    showStatus();
    return h('div', { class: 'sub-box' },
      h('div', { class: 'label' }, '📖 Nach der Auflösung zeigen (Weiter oder Taste B)'),
      // kein <label>: ein Klick auf ein Vorschaubild würde sonst den ersten Knopf auslösen
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Noten zum Lied'), sheetRow, pagesRow,
        h('span', { class: 'hint' }, 'PDFs werden in Seitenbilder umgewandelt. Alles wird mit exportiert.')),
      field('Bibelstelle zum Einblenden', passage,
        h('span', {}, 'Leer = die Bibelstelle oben. Mehrere mit „;“ trennen, „-“ = nichts zeigen. Höchstens 12 Verse. ', status)),
      marksField,
    );
  }

  /** Lied zur Auflösung: Audiodatei und/oder Link (z. B. YouTube) – bei jedem Fragetyp. */
  function songFields(q) {
    const song = q.song || { file: null, url: '', start: null, seconds: null };
    const commit = () => {
      q.song = song.file || song.url?.trim() || song.start || song.seconds ? song : null;
      touch();
    };
    const url = h('input', { type: 'url', placeholder: 'https://www.youtube.com/watch?v=…' });
    url.value = song.url || '';
    url.addEventListener('input', () => { song.url = url.value.trim(); commit(); });
    // Gespielt wird die eigene Datei, beim Ohrwurm sonst dessen Datei
    const playFile = song.file || (q.type === 'audio' ? q.audio?.file : null);
    const player = playFile ? h('audio', { src: mediaUrl(playFile), controls: true, preload: 'metadata' }) : null;
    const num = (key, placeholder) => {
      const el = h('input', { type: 'number', min: 0, step: 'any', placeholder });
      el.value = song[key] ?? '';
      el.addEventListener('input', () => { song[key] = el.value === '' || !(Number(el.value) >= 0) ? null : Number(el.value); commit(); });
      return el;
    };
    const startInput = num('start', '0');
    const secondsInput = num('seconds', 'bis zum Ende');
    return h('div', { class: 'sub-box' },
      h('div', { class: 'field-label' }, '♫ Lied zur Auflösung (optional)'),
      h('p', { class: 'muted small' },
        q.type === 'audio'
          ? 'Ohne eigene Datei wird beim Spielen die Ohrwurm-Datei genommen.'
          : 'Nach dem Erraten kannst du beim Spielen das Lied abspielen (Taste L) oder das Video öffnen.'),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Audiodatei'),
        h('div', { class: 'media-field' },
          song.file ? player : h('span', { class: 'muted small' }, playFile ? 'keine eigene Datei (Ohrwurm-Datei)' : 'keine Datei'),
          h('button', {
            onclick: async () => {
              const rel = await upload(AUDIO_FILES);
              if (!rel) return;
              song.file = rel;
              commit();
              renderForm();
            },
          }, song.file ? 'Ersetzen …' : 'Datei wählen …'),
          song.file ? h('button', { class: 'icon', title: 'Entfernen', onclick: () => { song.file = null; commit(); renderForm(); } }, '✕') : null,
        ),
      ),
      playFile
        ? [
            !song.file ? player : null,
            h('div', { class: 'form-grid' },
              field('Startstelle (Sekunden)', startInput, 'Ab hier spielt „Lied abspielen“.'),
              field('Dauer (Sekunden)', secondsInput, `Leer = bis zum Ende. Danach wird ${SONG_FADE} s lang ausgeblendet.`),
            ),
            h('div', { class: 'row' },
              h('button', {
                class: 'small-btn',
                onclick: () => {
                  song.start = Math.round(player.currentTime * 10) / 10;
                  startInput.value = song.start;
                  commit();
                },
              }, '⤓ Aktuelle Player-Position als Startstelle übernehmen'),
              h('button', {
                onclick: () => {
                  player.pause();
                  const secs = Number(song.seconds) || 0;
                  sound.playClip(playFile, Number(song.start) || 0, secs, secs ? SONG_FADE : 0);
                },
              }, '▶ Testen'),
              h('button', { onclick: () => sound.stop() }, '■'),
            ),
          ]
        : null,
      field('Link (z. B. YouTube)', url, 'Öffnet sich beim Spielen im Browser.'),
    );
  }

  function mediaField(obj, key, label, accept) {
    const rel = obj[key];
    const isImage = accept.startsWith('image');
    return field(label,
      h('div', { class: 'media-field' },
        rel
          ? isImage
            ? h('img', { src: mediaUrl(rel), class: 'thumb', alt: '' })
            : h('audio', { src: mediaUrl(rel), controls: true, preload: 'metadata' })
          : h('span', { class: 'muted small' }, 'keine Datei'),
        h('button', {
          onclick: async () => {
            const newRel = await upload(accept);
            if (!newRel) return;
            obj[key] = newRel;
            touch();
            renderForm();
            renderSettings();
          },
        }, rel ? 'Ersetzen …' : 'Datei wählen …'),
        rel ? h('button', { class: 'icon', title: 'Entfernen', onclick: () => { obj[key] = null; touch(); renderForm(); renderSettings(); } }, '✕') : null,
      ),
    );
  }

  function audioFields(q) {
    const a = q.audio;
    const wrap = h('div', { class: 'sub-box' });
    const player = a.file ? h('audio', { src: mediaUrl(a.file), controls: true, preload: 'metadata' }) : null;
    const startInput = input(a, 'start', { type: 'number', onInput: () => renderStageButtons() });
    const stagesInput = h('input', { type: 'text', placeholder: 'z. B. 2, 4, 10 oder 1.5, 2, 3' });
    stagesInput.value = (a.stages || []).join(', ');
    stagesInput.addEventListener('input', () => {
      a.stages = stagesInput.value.split(/[,;\s]+/).map(Number).filter((n) => n > 0);
      touch();
      renderStageButtons();
    });
    // Erst beim Verlassen kürzen: Beim Tippen fehlt oft kurz eine Zahl, ihre Startstelle soll bleiben
    stagesInput.addEventListener('change', () => {
      if (!Array.isArray(a.starts) || a.starts.length <= a.stages.length) return;
      a.starts = a.starts.slice(0, a.stages.length);
      if (!audioClips(q).some((c) => c.own)) delete a.starts;
      touch();
    });
    const stageButtons = h('div', { class: 'audio-clips' });
    /** Eigene Startstelle eines Ausschnitts setzen (null = gemeinsame Startstelle). Ohne eigene Stellen fällt starts weg. */
    function setStart(i, value) {
      const starts = audioClips(q).map((c) => (c.own ? c.start : null)); // nur gültige, höchstens so viele wie Ausschnitte
      starts[i] = value;
      if (starts.some((v) => v !== null)) a.starts = starts;
      else delete a.starts;
      touch();
    }
    function renderStageButtons() {
      stageButtons.replaceChildren(
        ...audioClips(q).map((c, i) => {
          const own = h('input', {
            type: 'number', min: 0, step: 'any', placeholder: String(Number(a.start) || 0),
            title: 'Eigene Startstelle in Sekunden, leer = gemeinsame Startstelle', 'aria-label': `Startstelle von Ausschnitt ${i + 1}`,
          });
          own.value = c.own ? c.start : '';
          own.addEventListener('input', () => {
            const n = Number(own.value);
            setStart(i, own.value === '' || !Number.isFinite(n) || n < 0 ? null : n);
          });
          own.addEventListener('change', () => { const now = audioClips(q)[i]; own.value = now?.own ? now.start : ''; }); // Ungültiges nicht stehen lassen
          return h('div', { class: 'row' },
            h('button', {
              disabled: !a.file,
              onclick: () => { player?.pause(); const now = audioClips(q)[i]; sound.playClip(a.file, now.start, now.seconds); },
            }, `▶ ${i + 1}: ${String(c.seconds).replace('.', ',')} s`),
            h('span', { class: 'muted small' }, 'ab Sekunde'),
            own,
            player
              ? h('button', {
                  class: 'small-btn', title: 'Aktuelle Player-Position übernehmen',
                  onclick: () => { const t = Math.round(player.currentTime * 10) / 10; setStart(i, t); own.value = t; },
                }, '⤓ Position')
              : null,
          );
        }),
        h('button', { onclick: () => sound.stop() }, '■ Stopp'),
      );
    }
    renderStageButtons();
    wrap.append(
      field('Audiodatei (MP3, M4A, WAV, MIDI …)',
        h('div', { class: 'media-field' },
          player || h('span', { class: 'muted small' }, 'keine Datei'),
          h('button', {
            onclick: async () => {
              const rel = await upload(AUDIO_FILES);
              if (!rel) return;
              a.file = rel;
              touch();
              renderForm();
            },
          }, a.file ? 'Ersetzen …' : 'Datei wählen …'),
        ),
      ),
      h('div', { class: 'form-grid' },
        field('Startstelle (Sekunden)', startInput, 'Gilt für alle Ausschnitte ohne eigene Startstelle.'),
        field('Ausschnitte (Sekunden)', stagesInput, 'Mit „Weiter“ wird nacheinander jeweils so lange gespielt.'),
      ),
      player
        ? h('button', {
            class: 'small-btn',
            onclick: () => {
              a.start = Math.round(player.currentTime * 10) / 10;
              startInput.value = a.start;
              touch();
              renderStageButtons();
            },
          }, '⤓ Aktuelle Player-Position als Startstelle übernehmen')
        : '',
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Ausschnitte: testen und eigene Startstelle (leer = gemeinsame)'), stageButtons),
    );
    return wrap;
  }

  /** Liste von Blitzfragen bearbeiten (eigene Fragen eines Feldes oder der Blitz-Stapel des Quizzes). */
  function blitzItemsEditor(items, { onChange } = {}) {
    const rows = h('div', { class: 'blitz-rows' });
    const countLabel = h('span', { class: 'field-label' });
    const changed = () => { touch(); onChange?.(); };
    function renderRows() {
      countLabel.textContent = `Fragen (${items.length})`;
      rows.replaceChildren(
        ...items.map((it, i) =>
          h('div', { class: 'blitz-row' },
            h('span', { class: 'muted small num' }, `${i + 1}.`),
            input(it, 'q', { placeholder: 'Frage', cls: 'grow' }),
            input(it, 'a', { placeholder: 'Antwort', cls: 'grow' }),
            h('button', { class: 'icon', title: 'Entfernen', onclick: () => { items.splice(i, 1); changed(); renderRows(); } }, '✕'),
          ),
        ),
      );
    }
    renderRows();
    const bulk = h('textarea', { rows: 4, placeholder: 'Mehrere auf einmal einfügen – eine Zeile pro Frage:\nWer baute die Arche? | Noah\nWie viele Jünger? | 12' });
    return [
      h('div', { class: 'field' }, countLabel, rows),
      h('button', { class: 'small-btn', onclick: () => { items.push({ q: '', a: '' }); changed(); renderRows(); rows.querySelector('.blitz-row:last-child input')?.focus(); } }, '+ Frage'),
      field('Schnell einfügen', bulk),
      h('button', {
        class: 'small-btn',
        onclick: () => {
          const added = bulk.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
            const [qq, ...rest] = l.split('|');
            return { q: qq.trim(), a: rest.join('|').trim() };
          });
          items.push(...added.filter((x) => x.q));
          bulk.value = '';
          changed();
          renderRows();
          notify(`${added.length} Blitzfragen hinzugefügt.`, 'ok');
        },
      }, 'Übernehmen'),
    ];
  }

  function blitzFields(q) {
    const b = q.blitz;
    const stackNote = h('p', { class: 'muted small' });
    const updateNote = () => {
      stackNote.textContent = usesBlitzStack(quiz, q)
        ? `Ohne eigene Fragen zieht dieses Feld aus dem Blitz-Stapel des Quizzes (${quiz.blitzStack.items.length} Fragen, unter „Einstellungen“).`
        : quiz.blitzStack.items.length && b.items.length
          ? 'Dieses Feld hat eigene Fragen und nutzt den Blitz-Stapel nicht.'
          : '';
    };
    updateNote();
    return h('div', { class: 'sub-box' },
      h('div', { class: 'form-grid' },
        field('Sekunden', input(b, 'seconds', { type: 'number', placeholder: String(quiz.settings.blitzSeconds) }), `leer = ${quiz.settings.blitzSeconds} s`),
        field('Punkte pro richtiger Antwort', input(b, 'pointsPerCorrect', { type: 'number' })),
      ),
      stackNote,
      ...blitzItemsEditor(b.items, { onChange: updateNote }),
    );
  }

  /** Blitz-Stapel: gemeinsame Fragen für alle Blitzfelder ohne eigene Fragen. */
  function blitzStackFields() {
    const st = quiz.blitzStack;
    const status = h('span', { class: 'muted small' });
    const summary = h('summary', {});
    const updateStatus = () => {
      summary.textContent = `⚡ Blitz-Stapel (${st.items.length} Fragen)`;
      if (st.next >= st.items.length) st.next = 0;
      const start = blitzStackStart(quiz);
      status.textContent = !st.items.length
        ? 'Leer – Blitzfelder brauchen dann eigene Fragen.'
        : st.next
          ? `Zuletzt bis Frage ${st.next} gespielt. Nächstes Spiel beginnt bei Frage ${start + 1}${start ? '' : ' (mehr als die Hälfte war verbraucht)'}.`
          : 'Nächstes Spiel beginnt bei Frage 1.';
    };
    updateStatus();
    return h('details', { class: 'sub-box blitz-stack' },
      summary,
      h('p', { class: 'muted small' }, 'Alle Blitzfelder ohne eigene Fragen ziehen fortlaufend aus diesem Stapel: Jede Runde macht dort weiter, wo die vorige aufgehört hat – auch im nächsten Spiel, außer mehr als die Hälfte ist schon verbraucht.'),
      h('div', { class: 'row' }, status,
        h('button', { class: 'small-btn', onclick: () => { st.next = 0; touch(); updateStatus(); } }, 'Wieder bei Frage 1 beginnen')),
      ...blitzItemsEditor(st.items, { onChange: updateStatus }),
    );
  }

  function bonusFields(q) {
    const box = h('div', { class: 'sub-box' });
    const render = () => {
      box.replaceChildren(
        h('label', { class: 'check' },
          h('input', {
            type: 'checkbox',
            checked: Boolean(q.bonus),
            onchange: (e) => { q.bonus = e.target.checked ? { points: 50, question: '', answer: '' } : null; touch(); render(); },
          }),
          ' Bonusfrage (z. B. „+50 für den Namen“)'),
        q.bonus
          ? h('div', { class: 'form-grid' },
              field('Bonuspunkte', input(q.bonus, 'points', { type: 'number' })),
              field('Bonusfrage (steht nach der Auflösung auf dem Beamer)', input(q.bonus, 'question', { placeholder: 'z. B. Wie hieß der Junge?' })),
              field('Bonus-Antwort (erst mit „Weiter“ sichtbar)', input(q.bonus, 'answer', { placeholder: 'z. B. Eutychus, Apostelgeschichte 20,9' })),
            )
          : '',
      );
    };
    render();
    return box;
  }

  // ---------- Einstellungen & Prüfung ----------
  function renderSettings() {
    const s = quiz.settings;
    regions.settings.replaceChildren(...[
      field('Blitzrunde: Sekunden', input(s, 'blitzSeconds', { type: 'number' })),
      blitzStackFields(),
      mediaField(s.sounds, 'start', 'Startton', AUDIO_FILES),
      mediaField(s.sounds, 'stop', 'Stoppton', AUDIO_FILES),
      !s.sounds.start || !s.sounds.stop
        ? h('button', {
            class: 'small-btn',
            onclick: async () => { await addDefaultSounds(window.studio, quiz); touch(); renderSettings(); },
          }, 'Standardtöne verwenden')
        : null,
    ].filter(Boolean));
  }

  function renderChecks() {
    const problems = validateQuiz(quiz);
    regions.checks.replaceChildren(
      problems.length
        ? h('ul', { class: 'problems' }, problems.slice(0, 12).map((p) => h('li', {}, p)), problems.length > 12 ? h('li', {}, `… und ${problems.length - 12} weitere`) : null)
        : h('p', { class: 'ok-text' }, '✓ Alles vollständig'),
    );
  }

  // ---------- Vorschau ----------
  function renderPreview() {
    const found = findQ();
    let current = null;
    const hasSource = Boolean(found && questionSource(found.q).any);
    if (previewPhase === 'source' && !hasSource) previewPhase = 'answer';
    if (found && previewPhase !== 'board') {
      const q = found.q;
      const blitz = q.type === 'blitz';
      current = {
        qid: q.id,
        phase: blitz ? (previewPhase === 'answer' ? 'result' : 'ready') : previewPhase === 'source' ? 'answer' : previewPhase,
        source: previewPhase === 'source',
        bonusAsked: true, bonusShown: true,
        step: q.type === 'choice' ? 1 : q.hints.length, // Entweder-Oder: Vorschau „Frage“ zeigt die Möglichkeiten
        audioStage: (q.audio?.stages?.length || 1) - 1,
        audioPlayingUntil: 0,
        blitz: blitz ? { teamId: null, correct: 3, index: 0, results: [], endsAt: 0, seconds: q.blitz?.seconds || quiz.settings.blitzSeconds } : null,
      };
    }
    const game = { teams: [], played: {}, log: [], kids: true, current, timer: null, showScores: false };
    const tab = (id, label) => h('button', { class: previewPhase === id ? 'on' : '', onclick: () => { previewPhase = id; renderPreview(); } }, label);
    regions.preview.replaceChildren(
      h('div', { class: 'row preview-tabs' }, h('span', { class: 'muted small grow' }, 'Vorschau'), tab('board', 'Brett'), tab('question', 'Frage'), tab('answer', 'Antwort'),
        hasSource ? tab('source', questionSource(found.q).sheet ? 'Noten' : 'Bibelstelle') : null),
      h('div', { class: 'preview' }, renderStage({ quiz, game, mediaUrl })),
    );
    fitStage(regions.preview);
  }

  renderAll();
}
