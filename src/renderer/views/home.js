import { h, choose, notify, pickFile } from '../dom.js';
import { createQuiz, createCategory } from '../../shared/model.js';
import { exportQuiz, parseQuizFile, importParsed, duplicateQuiz } from '../../shared/transfer.js';
import { addDefaultSounds } from '../../shared/sounds.js';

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
