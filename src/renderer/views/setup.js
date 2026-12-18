// Spiel einrichten: Teams, Kindermodus, Bildschirm-Modus – oder gespeichertes Spiel fortsetzen.
import { h, choose } from '../dom.js';
import { createGame, teamScores, TEAM_COLORS, turnSecondsOf } from '../game/engine.js';

const dateFmt = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });

export async function showSetup(root, quizId) {
  const [quiz, saved, info] = await Promise.all([
    window.studio.loadQuiz(quizId),
    window.studio.loadGame(quizId),
    window.studio.appInfo(),
  ]);
  const kidsCount = quiz.categories.reduce((n, c) => n + c.kidsQuestions.length, 0);

  const state = {
    teams: (saved?.teams || [{ name: 'Team 1' }, { name: 'Team 2' }]).map((t, i) => ({
      name: t.name,
      color: t.color || TEAM_COLORS[i % TEAM_COLORS.length],
    })),
    kids: saved ? Boolean(saved.kids) : false,
    jokers: true,
    intro: true,
    phones: Boolean(saved?.phones),
    phonePick: Boolean(saved?.phonePick),
    turnFirst: Boolean(saved?.turnFirst),
    turnSeconds: turnSecondsOf(saved?.turnSeconds),
    startTeam: 0, // Index des Teams, das beginnt; -1 = Zufall
    mode: info.displays > 1 ? 'beamer' : 'solo',
  };

  const start = async (game) => {
    await window.studio.saveGame(quiz.id, game);
    location.hash = `${state.mode === 'beamer' ? 'play' : 'solo'}/${quiz.id}`;
  };

  const startSelect = h('select', { class: 'start-team', onchange: (e) => (state.startTeam = Number(e.target.value)) });
  function renderStartOptions() {
    startSelect.replaceChildren(
      ...state.teams.map((t, i) => h('option', { value: i, selected: state.startTeam === i }, t.name.trim() || `Team ${i + 1}`)),
      h('option', { value: -1, selected: state.startTeam === -1 }, '🎲 Zufällig'),
    );
  }

  function render() {
    renderStartOptions();
    const savedInfo = saved && (saved.log?.length || Object.keys(saved.played || {}).length)
      ? (() => {
          const scores = teamScores(saved);
          return h('section', { class: 'card resume' },
            h('div', {},
              h('h3', {}, 'Gespeichertes Spiel'),
              h('p', { class: 'muted' },
                `Begonnen ${dateFmt.format(new Date(saved.startedAt))} · ${Object.keys(saved.played).length} Felder gespielt`),
              h('p', {}, saved.teams.map((t) => `${t.name}: ${scores[t.id]}`).join(' · ')),
            ),
            h('button', { class: 'primary', onclick: () => start(saved) }, 'Fortsetzen'),
          );
        })()
      : null;

    root.replaceChildren(
      h('main', { class: 'page narrow' },
        h('nav', { class: 'crumbs' }, h('button', { onclick: () => (location.hash = '') }, '← Übersicht')),
        h('header', { class: 'page-head' }, h('h1', {}, quiz.title), h('p', { class: 'muted' }, 'Neues Spiel einrichten')),
        savedInfo,

        h('section', { class: 'card' },
          h('h3', {}, 'Teams'),
          h('div', { class: 'team-list' },
            state.teams.map((t, i) =>
              h('div', { class: 'team-row' },
                h('span', { class: 'team-num' }, String(i + 1)),
                h('input', { type: 'color', value: t.color, oninput: (e) => (t.color = e.target.value) }),
                h('input', {
                  type: 'text', value: t.name, placeholder: `Team ${i + 1}`,
                  oninput: (e) => { t.name = e.target.value; renderStartOptions(); },
                }),
                h('button', {
                  class: 'icon', title: 'Team entfernen', disabled: state.teams.length <= 2,
                  onclick: () => {
                    state.teams.splice(i, 1);
                    if (state.startTeam >= state.teams.length) state.startTeam = 0;
                    render();
                  },
                }, '✕'),
              ),
            ),
          ),
          h('button', {
            disabled: state.teams.length >= 9,
            onclick: () => {
              const n = state.teams.length;
              state.teams.push({ name: `Team ${n + 1}`, color: TEAM_COLORS[n % TEAM_COLORS.length] });
              render();
            },
          }, '+ Team hinzufügen'),
          h('p', { class: 'muted small' }, 'Die Teams bekommen die Tasten 1–9 für die Punktevergabe.'),
        ),

        h('section', { class: 'card' },
          h('h3', {}, 'Wer beginnt?'),
          h('div', { class: 'row' }, startSelect,
            h('span', { class: 'muted small' }, 'Danach ist reihum das nächste Team dran. Im Spiel kann man das jederzeit ändern.')),
        ),

        h('section', { class: 'card' },
          h('h3', {}, 'Kinder'),
          h('label', { class: 'check' },
            h('input', { type: 'checkbox', checked: state.kids, onchange: (e) => (state.kids = e.target.checked) }),
            ' Kinder spielen mit – Kinderfragen als eigene Zeile am Brett zeigen',
          ),
          h('p', { class: 'muted small' },
            kidsCount ? `Dieses Quiz hat ${kidsCount} Kinderfragen.` : 'Dieses Quiz hat noch keine Kinderfragen.'),
        ),

        h('section', { class: 'card' },
          h('h3', {}, '🎬 Kategorien-Intro'),
          h('label', { class: 'check' },
            h('input', { type: 'checkbox', checked: state.intro, onchange: (e) => (state.intro = e.target.checked) }),
            ' Zu Beginn die Kategorien vorstellen – jede mit einem Satz',
          ),
          h('p', { class: 'muted small' },
            'Titel, dann jede Kategorie einzeln mit ihrer Erklärung (im Editor unter dem Kategorienamen), danach Kinderfragen und Joker-Regeln. ' +
            'Im Spiel jederzeit mit 🎬 Intro oder Taste K.'),
        ),

        h('section', { class: 'card' },
          h('h3', {}, '🃏 Jokerfelder'),
          h('label', { class: 'check' },
            h('input', { type: 'checkbox', checked: state.jokers, onchange: (e) => (state.jokers = e.target.checked) }),
            ' Jokerfelder verstecken – so viele wie Teams',
          ),
          h('p', { class: 'muted small' },
            'Zufällig verteilt und erst beim Öffnen sichtbar. Richtig = doppelte Punkte, falsch = halbe Punkte Abzug. ' +
            'Nicht bei Kinderfragen, Blitzrunden und „Alle Teams“-Kategorien.'),
        ),

        h('section', { class: 'card' },
          h('h3', {}, '📱 Handys als Buzzer'),
          info.platform === 'desktop'
            ? h('label', { class: 'check' },
                h('input', { type: 'checkbox', checked: state.phones, onchange: (e) => (state.phones = e.target.checked) }),
                ' Teams spielen mit dem Handy mit – jedes Team kann jede Frage beantworten',
              )
            : h('p', { class: 'warn' }, 'Geht nur mit der Desktop-App: Sie startet dafür einen kleinen Server im WLAN.'),
          info.platform === 'desktop'
            ? h('label', { class: 'check' },
                h('input', { type: 'checkbox', checked: state.phonePick, onchange: (e) => (state.phonePick = e.target.checked) }),
                ' 🎯 Das Team, das dran ist, wählt Kategorie und Punkte selbst am Handy',
              )
            : null,
          info.platform === 'desktop'
            ? h('label', { class: 'check' },
                h('input', { type: 'checkbox', checked: state.turnFirst, onchange: (e) => (state.turnFirst = e.target.checked) }),
                ' ⏳ Das wählende Team antwortet zuerst am Handy · ⏱ Timer (alle Fragen außer Blitzrunde, im Spiel am Brett änderbar): ',
                h('input', {
                  type: 'number', min: 5, max: 600, step: 5, value: state.turnSeconds, class: 'secs', style: { width: '5em' },
                  'aria-label': 'Timer-Länge in Sekunden',
                  onchange: (e) => { state.turnSeconds = turnSecondsOf(e.target.value); e.target.value = state.turnSeconds; },
                }),
                ' Sekunden',
              )
            : null,
          h('p', { class: 'muted small' },
            'Normale Fragen: 🔔 Buzzer – wer zuerst drückt, antwortet laut. Hinweis-, Lied- und Schätzfragen: ✍ Antwort aufs Handy einloggen – ' +
            'das erste richtige Team bekommt die Punkte (Schätzen: der nächste Tipp) – oder auf Wunsch jedes richtige Team. Pro Frage im Editor oder im Spiel umstellbar. ' +
            'Laptop und Handys müssen im selben WLAN sein; die Teams scannen einen QR-Code auf dem Beamer.'),
        ),

        h('section', { class: 'card' },
          h('h3', {}, 'Bildschirm'),
          h('label', { class: 'radio' },
            h('input', { type: 'radio', name: 'mode', checked: state.mode === 'beamer', onchange: () => (state.mode = 'beamer') }),
            h('span', {}, h('strong', {}, 'Beamer als zweiter Bildschirm'), h('br'),
              h('span', { class: 'muted small' }, 'Laptop zeigt die Moderator-Ansicht mit Antworten, der Beamer das Quiz.')),
          ),
          h('label', { class: 'radio' },
            h('input', { type: 'radio', name: 'mode', checked: state.mode === 'solo', onchange: () => (state.mode = 'solo') }),
            h('span', {}, h('strong', {}, 'Nur ein Bildschirm / gespiegelt'), h('br'),
              h('span', { class: 'muted small' }, 'Nur die Quiz-Ansicht, Steuerung per Tastatur. Antworten sind nicht vorab sichtbar.')),
          ),
          h('p', { class: 'muted small' },
            info.displays > 1 ? `${info.displays} Bildschirme erkannt.` : 'Es ist nur ein Bildschirm angeschlossen.'),
        ),

        h('div', { class: 'actions end' },
          h('button', {
            class: 'primary big',
            onclick: async () => {
              if (savedInfo) {
                const ok = await choose('Neues Spiel starten?', 'Das gespeicherte Spiel wird dabei überschrieben. Wirklich neu starten?', [
                  { label: 'Abbrechen', value: false },
                  { label: 'Neu starten', value: true, danger: true },
                ]);
                if (!ok) return;
              }
              const teams = state.teams.map((t, i) => ({ ...t, name: t.name.trim() || `Team ${i + 1}` }));
              const startTeam = state.startTeam < 0 ? Math.floor(Math.random() * teams.length) : state.startTeam;
              start(createGame(quiz, { teams, kids: state.kids, startTeam, jokers: state.jokers, intro: state.intro, phones: state.phones && info.platform === 'desktop', phonePick: state.phonePick, turnFirst: state.turnFirst, turnSeconds: state.turnSeconds }));
            },
          }, saved ? 'Neues Spiel starten' : 'Spiel starten'),
        ),
      ),
    );
  }
  render();
}
