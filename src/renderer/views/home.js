import { h } from '../dom.js';

const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });

export async function showHome(root) {
  const [quizzes, info] = await Promise.all([window.studio.listQuizzes(), window.studio.appInfo()]);
  root.replaceChildren(
    h('main', { class: 'page' },
      h('header', { class: 'page-head' },
        h('h1', {}, 'Bibelquiz-Studio'),
        h('p', { class: 'muted' }, `Version ${info.version}`),
      ),
      h('section', {},
        h('h2', { class: 'section-title' }, 'Meine Quizze'),
        quizzes.length === 0
          ? h('p', { class: 'muted' }, 'Noch keine Quizze vorhanden.')
          : quizzes.map((q) =>
              h('article', { class: 'card quiz-card' },
                h('div', {},
                  h('h3', {}, q.title),
                  h('p', { class: 'muted' },
                    `${q.categoryCount} Kategorien · ${q.questionCount} Fragen`,
                    q.kidsCount ? ` · ${q.kidsCount} Kinderfragen` : '',
                    ` · geändert ${dateFmt.format(new Date(q.updatedAt))}`,
                  ),
                ),
                h('div', { class: 'actions' },
                  h('button', { class: 'primary', onclick: () => (location.hash = `setup/${q.id}`) }, '▶ Spielen'),
                ),
              ),
            ),
      ),
      h('footer', { class: 'muted small page-foot' }, `Bibliothek: ${info.libraryPath}`),
    ),
  );
}
