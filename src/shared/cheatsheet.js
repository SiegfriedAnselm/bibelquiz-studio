// Druckbarer Moderations-Spickzettel: reines HTML-Generator-Modul (läuft in Node und Browser).
// Alle Benutzereingaben werden strikt HTML-escaped (XSS-sicher).
import { QUESTION_TYPES, boardLabel, choiceLetter, answerText, categoryDescription, passageRef, usesBlitzStack, blitzStackStart, audioClips, formatTime } from './model.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escaped Sonderzeichen sicher für HTML-Text und Attribute. */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ESC[ch]);
}

function nl2br(value) {
  return escapeHtml(value).replace(/\r?\n/g, '<br>');
}

function blitzRows(items) {
  return items.map((it, i) =>
    `<tr><td class="num">${i + 1}.</td><td class="bq">${nl2br(it.q)}</td><td class="ba"><strong>${nl2br(it.a)}</strong></td></tr>`,
  ).join('');
}

function renderBlitzCard(q, isKids, quiz) {
  const items = q.blitz?.items || [];
  const sec = Number(q.blitz?.seconds) || 30;
  const ppc = Number(q.blitz?.pointsPerCorrect) || 0;
  if (usesBlitzStack(quiz, q)) {
    return `<article class="q-card">
  <div class="q-meta">
    <span class="pts">${escapeHtml(boardLabel(q))}</span>
    <span class="type">⚡ Blitzrunde${isKids ? ' · 🧒 Kinderfrage' : ''}</span>
    <span class="sub">${sec} s · ${ppc} Punkte/richtig · Fragen aus dem Blitz-Stapel (am Ende)</span>
  </div>
  ${q.notes ? `<div class="q-notes"><strong>Notiz:</strong> ${nl2br(q.notes)}</div>` : ''}
</article>`;
  }
  const rows = items.length
    ? blitzRows(items)
    : '<tr><td colspan="3" class="muted">Keine Blitzfragen hinterlegt – frei stellen.</td></tr>';
  return `<article class="q-card blitz">
  <div class="q-meta">
    <span class="pts">${escapeHtml(boardLabel(q))}</span>
    <span class="type">⚡ Blitzrunde${isKids ? ' · 🧒 Kinderfrage' : ''}</span>
    <span class="sub">${sec} s · ${ppc} Punkte/richtig · ${items.length} Fragen</span>
  </div>
  ${q.notes ? `<div class="q-notes"><strong>Notiz:</strong> ${nl2br(q.notes)}</div>` : ''}
  <table class="blitz-table">
    <thead><tr><th class="num">#</th><th>Frage</th><th>Antwort</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
</article>`;
}

function renderQuestionCard(q, isKids, quiz) {
  if (q.type === 'blitz') return renderBlitzCard(q, isKids, quiz);
  const typeInfo = QUESTION_TYPES[q.type] || { icon: '', label: q.type || 'Frage' };
  const hints = Array.isArray(q.hints) ? q.hints.filter((t) => String(t ?? '').trim()) : [];
  const extra = Array.isArray(q.extraHints) ? q.extraHints.filter((t) => String(t ?? '').trim()) : [];
  const ans = answerText(q);
  const ref = String(q.reference || '').trim();
  const passage = String(passageRef(q) || '').trim();
  const showSeparatePassage = passage && passage !== ref;

  let hintsHtml = '';
  if (hints.length) {
    hintsHtml = q.type === 'emoji'
      ? `<div class="q-hints"><strong>Hinweise:</strong> <span class="emojis">${hints.map(escapeHtml).join(' · ')}</span></div>`
      : `<div class="q-hints"><strong>Hinweise:</strong><ol>${hints.map((t) => `<li>${nl2br(t)}</li>`).join('')}</ol></div>`;
  }

  let audioHtml = '';
  if (q.type === 'audio' && q.audio?.stages?.length) {
    audioHtml = `<div class="q-sub"><strong>Ausschnitte:</strong> ${audioClips(q).map((c) => `${c.own ? `ab ${formatTime(c.start)}: ` : ''}${escapeHtml(String(c.seconds).replace('.', ','))} s`).join(' · ')}</div>`;
  }

  let choiceHtml = '';
  if (q.type === 'choice' && q.choice?.options?.length) {
    const opts = q.choice.options
      .map((text, idx) => ({ text: String(text ?? '').trim(), idx }))
      .filter((o) => o.text);
    if (opts.length) {
      choiceHtml = `<ul class="choice-opts">${opts.map((o) => {
        const right = o.idx === q.choice.correct;
        const letter = choiceLetter(o.idx);
        return right
          ? `<li class="right"><strong>✔ ${escapeHtml(letter)}: ${nl2br(o.text)}</strong></li>`
          : `<li>○ ${escapeHtml(letter)}: ${nl2br(o.text)}</li>`;
      }).join('')}</ul>`;
    }
  }

  let bonusHtml = '';
  if (q.bonus && (q.bonus.question || q.bonus.answer || q.bonus.points)) {
    const pts = q.bonus.points ? ` (+${escapeHtml(q.bonus.points)})` : '';
    bonusHtml = `<div class="q-bonus"><strong>Bonusfrage${pts}:</strong> ${nl2br(q.bonus.question || '')}${
      q.bonus.answer ? ` <span class="bonus-ans">→ <strong>${nl2br(q.bonus.answer)}</strong></span>` : ''
    }</div>`;
  }

  return `<article class="q-card">
  <div class="q-meta">
    <span class="pts">${escapeHtml(boardLabel(q))}</span>
    <span class="type">${escapeHtml(`${typeInfo.icon} ${typeInfo.label}`.trim())}${isKids ? ' · 🧒 Kinderfrage' : ''}</span>
    ${q.othersCanAnswer ? '<span class="sub">Klau-Runde erlaubt</span>' : ''}
  </div>
  ${q.prompt ? `<div class="q-prompt">${nl2br(q.prompt)}</div>` : ''}
  ${hintsHtml}
  ${audioHtml}
  ${choiceHtml}
  <div class="q-answer">Lösung: <strong>${ans ? nl2br(ans) : '—'}</strong></div>
  ${ref ? `<div class="q-ref"><strong>Bibelstelle:</strong> ${escapeHtml(ref)}${showSeparatePassage ? ` (${escapeHtml(passage)})` : ''}</div>` : showSeparatePassage ? `<div class="q-ref"><strong>Bibelstelle:</strong> ${escapeHtml(passage)}</div>` : ''}
  ${extra.length ? `<div class="q-extra"><strong>Zusatzhilfe:</strong> ${extra.map(escapeHtml).join(' · ')}</div>` : ''}
  ${bonusHtml}
  ${q.notes ? `<div class="q-notes"><strong>Notizen:</strong> ${nl2br(q.notes)}</div>` : ''}
</article>`;
}

/**
 * Erzeugt ein eigenständiges, schwarz-weiß-druckfreundliches HTML-Dokument als Moderations-Spickzettel.
 */
export function renderCheatSheetHtml(quiz, { date = new Date() } = {}) {
  const title = String(quiz?.title || 'Bibelquiz');
  const categories = Array.isArray(quiz?.categories) ? quiz.categories : [];
  const qCount = categories.reduce((n, c) => n + (c.questions?.length || 0), 0);
  const kidsCount = categories.reduce((n, c) => n + (c.kidsQuestions?.length || 0), 0);
  const dateStr = date instanceof Date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : String(date || '');

  const sections = categories.map((cat, ci) => {
    const desc = categoryDescription(cat);
    const qs = (cat.questions || []).map((q) => renderQuestionCard(q, false, quiz)).join('\n');
    const kids = (cat.kidsQuestions || []).length
      ? `<div class="kids-section"><h3 class="kids-head">🧒 Kinderfragen – ${escapeHtml(cat.name)}</h3>${
          cat.kidsQuestions.map((q) => renderQuestionCard(q, true, quiz)).join('\n')
        }</div>`
      : '';
    return `<section class="cat">
  <div class="cat-head">
    <h2>${ci + 1}. ${escapeHtml(cat.name || 'Kategorie')}</h2>
    ${cat.answerMode === 'all' ? '<span class="badge">Alle Teams</span>' : ''}
  </div>
  ${desc ? `<p class="cat-desc">${escapeHtml(desc)}</p>` : ''}
  ${qs || '<p class="muted">Keine Fragen in dieser Kategorie.</p>'}
  ${kids}
</section>`;
  }).join('\n');

  // Gemeinsamer Blitz-Stapel nur einmal (die Runden machen der Reihe nach weiter)
  const stack = quiz?.blitzStack?.items || [];
  const usedStack = categories.some((c) => [...(c.questions || []), ...(c.kidsQuestions || [])].some((q) => usesBlitzStack(quiz, q)));
  const start = blitzStackStart(quiz);
  const stackHtml = usedStack
    ? `<section class="cat">
  <div class="cat-head"><h2>⚡ Blitz-Stapel</h2></div>
  <p class="cat-desc">${stack.length} Fragen für alle Blitzrunden. Jede Runde macht dort weiter, wo die vorige aufgehört hat${
      start ? ` – das nächste Spiel beginnt bei Frage ${start + 1}` : ''}.</p>
  <article class="q-card blitz">
  <table class="blitz-table">
    <thead><tr><th class="num">#</th><th>Frage</th><th>Antwort</th></tr></thead>
    <tbody>${blitzRows(stack)}</tbody>
  </table>
  </article>
</section>`
    : '';

  const summary = `${categories.length} ${categories.length === 1 ? 'Kategorie' : 'Kategorien'} · ${qCount} ${qCount === 1 ? 'Frage' : 'Fragen'}${
    kidsCount ? ` + ${kidsCount} ${kidsCount === 1 ? 'Kinderfrage' : 'Kinderfragen'}` : ''
  }`;

  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)} – Moderations-Spickzettel</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0 auto; max-width: 210mm; padding: 14mm 12mm;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    font-size: 10.5pt; line-height: 1.4; color: #111; background: #fff;
  }
  header.sheet-head {
    display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6pt;
    border-bottom: 2pt solid #111; padding-bottom: 6pt; margin-bottom: 14pt;
  }
  header.sheet-head h1 { margin: 0; font-size: 17pt; }
  header.sheet-head .meta { font-size: 9.5pt; color: #444; }
  .cat { margin-bottom: 16pt; }
  .cat-head {
    display: flex; align-items: center; gap: 8pt;
    border-bottom: 1.2pt solid #333; padding-bottom: 3pt; margin: 0 0 6pt;
    break-after: avoid; page-break-after: avoid;
  }
  .cat-head h2 { margin: 0; font-size: 13pt; }
  .badge {
    font-size: 8.5pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em;
    border: 1pt solid #222; border-radius: 3pt; padding: 1pt 5pt;
  }
  .cat-desc { margin: 0 0 8pt; font-style: italic; color: #444; font-size: 9.5pt; break-after: avoid; page-break-after: avoid; }
  .kids-section { margin-top: 8pt; }
  .kids-head { margin: 6pt 0 5pt; font-size: 10.5pt; color: #222; border-left: 3pt solid #222; padding-left: 6pt; break-after: avoid; page-break-after: avoid; }
  .q-card {
    border: 0.75pt solid #999; border-radius: 4pt; padding: 6pt 8pt; margin-bottom: 6pt;
    break-inside: avoid; page-break-inside: avoid;
  }
  .q-card.blitz { break-inside: auto; page-break-inside: auto; }
  .q-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6pt; margin-bottom: 4pt; font-size: 9pt; color: #333; }
  .q-meta .pts { font-weight: 800; color: #000; border: 1pt solid #111; border-radius: 3pt; padding: 0.5pt 5pt; }
  .q-meta .type { font-weight: 700; }
  .q-meta .sub { color: #555; }
  .q-prompt { margin: 2pt 0 4pt; font-size: 10.5pt; }
  .q-hints { margin: 2pt 0 4pt; font-size: 9.8pt; }
  .q-hints ol { margin: 2pt 0 0; padding-left: 16pt; }
  .q-hints .emojis { font-size: 12pt; }
  .choice-opts { list-style: none; margin: 3pt 0 5pt; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2pt 10pt; font-size: 9.8pt; }
  .choice-opts li.right { text-decoration: underline; }
  .q-answer { margin: 3pt 0; font-size: 10.5pt; }
  .q-ref, .q-extra, .q-sub, .q-bonus, .q-notes { margin: 2pt 0; font-size: 9.5pt; }
  .q-notes { color: #333; border-left: 2pt solid #666; padding-left: 6pt; margin-top: 4pt; }
  .muted { color: #555; }
  .blitz-table { width: 100%; border-collapse: collapse; margin-top: 4pt; font-size: 9.2pt; }
  .blitz-table th, .blitz-table td { border: 0.5pt solid #aaa; padding: 2.5pt 5pt; text-align: left; vertical-align: top; }
  .blitz-table thead th { background: #eee; font-weight: 700; }
  .blitz-table td.num, .blitz-table th.num { width: 24pt; text-align: right; color: #444; }
  .blitz-table td.bq { width: 58%; }
  .blitz-table td.ba { width: 38%; }
  .blitz-table tr { break-inside: avoid; page-break-inside: avoid; }
  @media print {
    @page { margin: 12mm; }
    body { max-width: none; padding: 0; }
    .q-card { border-color: #666; }
    .blitz-table thead { display: table-header-group; }
  }
</style>
</head>
<body>
<header class="sheet-head">
  <h1>${escapeHtml(title)} – Spickzettel</h1>
  <div class="meta">${escapeHtml(summary)} · Stand: ${escapeHtml(dateStr)}</div>
</header>
${sections || '<p class="muted">Dieses Quiz enthält noch keine Kategorien.</p>'}
${stackHtml}
</body>
</html>`;
}
