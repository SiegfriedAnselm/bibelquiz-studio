import { h, choose, notify, pickFile } from '../dom.js';
import { createQuiz, createCategory } from '../../shared/model.js';
import { exportQuiz, parseQuizFile, importParsed, duplicateQuiz } from '../../shared/transfer.js';
import { addDefaultSounds } from '../../shared/sounds.js';
// Der Fragenpool ist groß (über 200 KB) – erst laden, wenn „Quiz nach Thema“ geöffnet wird.
const loadPool = () => import('../../shared/pool/index.js');

const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });

export async function showHome(root) {
  const [quizzes, info] = await Promise.all([window.studio.listQuizzes(), window.studio.appInfo()]);
  const web = info.platform === 'web';

  async function newQuiz() {
    const quiz = createQuiz('Neues Bibelquiz');
    quiz.categories.push(createCategory('Kategorie 1'));
    await window.studio.saveQuiz(quiz); // legt den Quiz-Ordner an
    await addDefaultSounds(window.studio, quiz);
    await window.studio.saveQuiz(quiz);
    location.hash = `edit/${quiz.id}`;
  }

  /** Dialog „Quiz nach Thema“: Thema eingeben, Anzahl der Kategorien wählen, Quiz aus dem Fragenpool erzeugen. */
  let busy = false; // während die KI schreibt, keinen zweiten (kostenpflichtigen) Auftrag starten
  async function topicQuiz() {
    if (busy) return notify('Das Quiz wird gerade erstellt – bitte einen Moment warten.');
    let pool;
    let ki;
    try {
      [pool, ki] = await Promise.all([loadPool(), import('../../shared/pool/ki.js')]);
    } catch (err) {
      console.error(err);
      notify(`Fragenpool konnte nicht geladen werden: ${err.message}`, 'error');
      return;
    }
    const options = await chooseTopics({ ...pool, kiKey: ki.loadKey() });
    if (!options) return;
    if (!options.kiKey) ki.saveKey(''); // Feld geleert = Schlüssel löschen
    const startHash = location.hash;
    busy = true;
    try {
      let result;
      if (options.ai && options.kiKey) {
        ki.saveKey(options.kiKey);
        notify('Die KI schreibt die fehlenden Fragen – das dauert etwa eine Minute …');
        result = await pool.generateQuizAi(options, (gaps, context) => ki.askClaude(gaps, context, { apiKey: options.kiKey }));
      } else {
        result = pool.generateQuiz(options);
      }
      const { quiz, stats } = result;
      await window.studio.saveQuiz(quiz);
      await addDefaultSounds(window.studio, quiz);
      await window.studio.saveQuiz(quiz);
      notify(`„${quiz.title}“ erstellt: ${stats.categories} Kategorien, ${stats.questions} Fragen` +
        (stats.kids ? `, ${stats.kids} Kinderfragen` : '') +
        (stats.ai ? ` (${stats.ai} davon von der KI – im Editor mit „KI“ in den Notizen markiert)` : '') + '. Bitte im Editor kurz durchsehen.', 'ok');
      if (stats.categories < options.total) {
        notify(`Es gab nur noch Fragen für ${stats.categories} volle Kategorien (statt ${options.total}).`, 'error');
      }
      if (stats.aiError) {
        notify(`KI nicht erreichbar (${stats.aiError}) – die fehlenden Fragen kommen deshalb aus dem Fragenpool.`, 'error');
      } else if (stats.themed < options.themed) {
        notify(`Zum Thema „${options.theme}“ gab es nur Fragen für ${stats.themed} von ${options.themed} Kategorien – ` +
          'der Rest ist Querbeet. Mit der KI-Anbindung werden auch die übrigen Kategorien zum Thema gefüllt.', 'error');
      }
      // nur in den Editor springen, wenn man inzwischen nicht woanders hingegangen ist
      if (location.hash === startHash) location.hash = `edit/${quiz.id}`;
      else showHome(root);
    } catch (err) {
      console.error(err);
      notify(`Quiz konnte nicht erstellt werden: ${err.message}`, 'error');
    } finally {
      busy = false;
    }
  }

  async function importFile() {
    const file = await pickFile('.bibelquiz,.zip');
    if (!file) return;
    try {
      const parsed = await parseQuizFile(new Uint8Array(await file.arrayBuffer()));
      const existing = quizzes.find((q) => q.id === parsed.quiz.id);
      let mode = 'copy';
      if (existing) {
        mode = await choose(
          'Quiz schon vorhanden',
          `„${existing.title}“ gibt es schon in deiner Liste (geändert ${dateFmt.format(new Date(existing.updatedAt))}).\n` +
            `Die Datei enthält den Stand vom ${dateFmt.format(new Date(parsed.quiz.updatedAt))}.`,
          [
            { label: 'Abbrechen', value: null },
            { label: 'Als Kopie hinzufügen', value: 'copy' },
            { label: 'Vorhandenes ersetzen', value: 'replace', primary: true },
          ],
        );
        if (!mode) return;
        if (mode === 'copy') parsed.quiz.title = `${parsed.quiz.title} (Kopie)`;
      }
      await importParsed(window.studio, parsed, mode);
      notify(`„${parsed.quiz.title}“ wurde importiert (${parsed.media.length} Mediendateien).`, 'ok');
      showHome(root);
    } catch (err) {
      console.error(err);
      notify(`Import fehlgeschlagen: ${err.message}`, 'error');
    }
  }

  async function exportOne(q) {
    try {
      const { fileName, bytes, missing } = await exportQuiz(window.studio, q.id);
      const saved = await window.studio.saveFile(fileName, bytes);
      if (!saved) return;
      notify(web ? `„${fileName}“ wurde in den Download-Ordner gespeichert.` : `Gespeichert: ${saved}`, 'ok');
      if (missing.length) notify(`Achtung, diese Medien fehlen: ${missing.join(', ')}`, 'error');
    } catch (err) {
      console.error(err);
      notify(`Export fehlgeschlagen: ${err.message}`, 'error');
    }
  }

  async function duplicate(q) {
    await duplicateQuiz(window.studio, q.id);
    notify(`Kopie von „${q.title}“ angelegt.`, 'ok');
    showHome(root);
  }

  async function remove(q) {
    const ok = await choose(
      'Quiz löschen?',
      `„${q.title}“ wird mit allen Bildern, Audios und dem Spielstand gelöscht. Das lässt sich nicht rückgängig machen.\n` +
        'Tipp: Vorher exportieren, dann hast du eine Sicherung.',
      [
        { label: 'Abbrechen', value: false },
        { label: 'Erst exportieren', value: 'export' },
        { label: 'Endgültig löschen', value: true, danger: true },
      ],
    );
    if (ok === 'export') return exportOne(q);
    if (!ok) return;
    await window.studio.deleteQuiz(q.id);
    notify(`„${q.title}“ wurde gelöscht.`);
    showHome(root);
  }

  root.replaceChildren(
    h('main', { class: 'page' },
      h('header', { class: 'page-head row' },
        h('div', { class: 'grow' },
          h('h1', {}, 'Bibelquiz-Studio'),
          h('p', { class: 'muted' }, `Version ${info.version}${web ? ' · Browser-Version' : ''}`),
        ),
        h('div', { class: 'actions' },
          h('button', { onclick: importFile }, '⇪ Quiz importieren …'),
          h('button', { onclick: topicQuiz, title: 'Fertiges Quiz aus dem Fragenpool zu einem Thema zusammenstellen' }, '✨ Quiz nach Thema'),
          h('button', { class: 'primary', onclick: newQuiz }, '+ Neues Quiz'),
        ),
      ),
      h('section', {},
        h('h2', { class: 'section-title' }, 'Meine Quizze'),
        quizzes.length === 0
          ? h('div', { class: 'card empty-state' },
              h('p', {}, 'Noch keine Quizze vorhanden.'),
              h('p', { class: 'muted' }, 'Lege ein neues Quiz an oder importiere eine .bibelquiz-Datei (z. B. aus der Dropbox).'),
            )
          : quizzes.map((q) =>
              h('article', { class: 'card quiz-card' },
                h('div', { class: 'grow' },
                  h('h3', {}, q.title),
                  h('p', { class: 'muted' },
                    `${q.categoryCount} Kategorien · ${q.questionCount} Fragen`,
                    q.kidsCount ? ` · ${q.kidsCount} Kinderfragen` : '',
                    ` · geändert ${dateFmt.format(new Date(q.updatedAt))}`,
                  ),
                ),
                h('div', { class: 'actions wrap' },
                  h('button', { onclick: () => exportOne(q), title: 'Als .bibelquiz-Datei speichern (mit allen Medien)' }, '⇩ Exportieren'),
                  h('button', { onclick: () => duplicate(q) }, '⧉ Duplizieren'),
                  h('button', { class: 'icon', onclick: () => remove(q), title: 'Löschen' }, '🗑'),
                  h('button', { onclick: () => (location.hash = `edit/${q.id}`) }, '✎ Bearbeiten'),
                  h('button', { class: 'primary', onclick: () => (location.hash = `setup/${q.id}`) }, '▶ Spielen'),
                ),
              ),
            ),
      ),
      h('footer', { class: 'muted small page-foot' },
        web
          ? 'Deine Quizze werden in diesem Browser gespeichert. Für andere Rechner oder als Sicherung: Exportieren und die Datei z. B. in die Dropbox legen.'
          : `Bibliothek: ${info.libraryPath}`,
      ),
    ),
  );
}

/** Auswahl für „Quiz nach Thema“. Liefert { theme, themed, total, kids, title, seed, ai, kiKey } oder null (abgebrochen). */
export function chooseTopics({ topicCounts, themeCount, kiKey = '' }) {
  return new Promise((resolve) => {
    const close = (value) => {
      overlay.remove();
      window.removeEventListener('keydown', onKey, true);
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close(null);
      }
    };
    const number = (value, min, max) => h('input', { type: 'number', value: String(value), min: String(min), max: String(max), inputmode: 'numeric' });
    const themeInput = h('input', { type: 'text', placeholder: 'z. B. Weihnachten, Mose, Wunder, David …', list: 'topic-list' });
    const themedInput = number(2, 0, 12);
    const totalInput = number(8, 1, 12);
    const kidsBox = h('input', { type: 'checkbox', checked: true });
    const titleInput = h('input', { type: 'text', placeholder: 'Titel (leer = „Bibelquiz: Thema“)' });
    const aiBox = h('input', { type: 'checkbox', checked: Boolean(kiKey) });
    const keyInput = h('input', { type: 'password', value: kiKey, placeholder: 'KI-Schlüssel (sk-ant-…)', autocomplete: 'off' });
    const keyRow = h('div', {},
      h('label', { class: 'topic-field' }, h('span', {}, 'KI-Schlüssel'), keyInput),
      h('p', { class: 'muted small' }, 'Einmal eintragen – wird in diesem Programm bzw. Browser gespeichert (Feld leeren = Schlüssel löschen). Den Schlüssel gibt es unter console.anthropic.com → API Keys. Dort unbedingt ein kleines Ausgabenlimit (z. B. 5 €/Monat) setzen: In der Browser-Version könnten andere Seiten unter github.io den Schlüssel lesen.'));
    const info = h('p', { class: 'small topic-info' });
    const create = h('button', { class: 'primary', onclick: submit }, '✨ Quiz erstellen');

    function values() {
      const total = Math.max(1, Math.min(12, Number(totalInput.value) || 8));
      const themed = Math.max(0, Math.min(total, Number(themedInput.value) || 0));
      return { theme: themeInput.value.trim(), themed, total };
    }
    function update() {
      const { theme, themed, total } = values();
      const count = themeCount(theme);
      const rest = total - themed;
      keyRow.hidden = !aiBox.checked;
      const ai = aiBox.checked && keyInput.value.trim();
      const needsKey = aiBox.checked && !keyInput.value.trim();
      info.textContent = !theme
        ? (themed ? 'Bitte ein Thema eingeben – oder „Kategorien zum Thema“ auf 0 für ein reines Querbeet-Quiz.' : `${total} Kategorien Querbeet durch die Bibel.`)
        : `${count} passende Fragen im Pool. ${themed} Kategorien zum Thema, ${rest} Querbeet.` +
          (count < themed * 5
            ? (ai || aiBox.checked ? ' Was fehlt, schreibt die KI dazu.' : ' Für so viele Themen-Kategorien reicht es vermutlich nicht – mit der KI-Anbindung wird trotzdem alles zum Thema gefüllt.')
            : '') + ' Jede Kategorie bekommt alle fünf Felder (100–500).';
      if (needsKey) info.textContent = 'Bitte den KI-Schlüssel eintragen – oder den KI-Haken entfernen.';
      create.disabled = (themed > 0 && !theme) || needsKey;
    }
    function submit() {
      if (create.disabled) return;
      close({ ...values(), kids: kidsBox.checked, title: titleInput.value, seed: Date.now(),
        ai: aiBox.checked && Boolean(keyInput.value.trim()), kiKey: keyInput.value.trim() });
    }
    for (const el of [themeInput, themedInput, totalInput, keyInput]) el.addEventListener('input', update);
    aiBox.addEventListener('change', update);
    themeInput.addEventListener('keydown', (e) => e.key === 'Enter' && submit());

    const topics = topicCounts();
    const suggestions = topics.map((t) =>
      h('button', { class: 'topic-chip', type: 'button', onclick: () => {
        themeInput.value = t.id === 'alle' ? 'Querbeet' : t.label;
        update();
        themeInput.focus();
      } },
      h('span', { class: 'topic-icon' }, t.icon),
      h('span', { class: 'grow' }, t.label),
      h('span', { class: 'muted small' }, String(t.count))));

    const overlay = h('div', { class: 'modal-overlay' },
      h('div', { class: 'modal topic-modal', role: 'dialog' },
        h('h2', {}, '✨ Quiz nach Thema'),
        h('p', {}, 'Gib ein beliebiges Thema ein – oder tippe einen Vorschlag an. Ein Teil der Kategorien wird mit Fragen zum Thema gefüllt, ' +
          'der Rest Querbeet durch die Bibel (wie beim Weihnachtsquiz). Danach kannst du im Editor alles ändern.'),
        h('label', { class: 'topic-field' }, h('span', {}, 'Thema'), themeInput),
        h('datalist', { id: 'topic-list' }, topics.map((t) => h('option', { value: t.label }))),
        h('div', { class: 'topic-grid' }, suggestions),
        h('div', { class: 'topic-options' },
          h('label', { class: 'topic-field' }, h('span', {}, 'Kategorien zum Thema'), themedInput),
          h('label', { class: 'topic-field' }, h('span', {}, 'Kategorien insgesamt'), totalInput),
          h('label', { class: 'parents-toggle' }, kidsBox, 'Kinderfragen mitnehmen'),
        ),
        h('div', { class: 'topic-options' }, titleInput),
        h('div', { class: 'topic-options' },
          h('label', { class: 'parents-toggle' }, aiBox, 'Fehlende Fragen von der KI schreiben lassen (Internet)')),
        keyRow,
        info,
        h('div', { class: 'modal-buttons' },
          h('button', { onclick: () => close(null) }, 'Abbrechen'),
          create,
        ),
      ),
    );
    window.addEventListener('keydown', onKey, true);
    document.body.append(overlay);
    update();
    themeInput.focus();
  });
}
