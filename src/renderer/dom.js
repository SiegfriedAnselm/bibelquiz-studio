// Kleiner Helfer, um DOM-Elemente zu bauen: h('div', { class: 'x', onclick }, kind1, kind2 …)
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') {
      for (const [prop, val] of Object.entries(v)) {
        if (val != null) el.style.setProperty(prop.startsWith('--') ? prop : prop.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), val);
      }
    } else if (k === 'checked' || k === 'value' || k === 'disabled' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) el.append(c);
  return el;
}

/** Text mit Zeilenumbrüchen als <br> darstellen. */
export function multiline(text = '') {
  return String(text)
    .split('\n')
    .flatMap((line, i) => (i ? [document.createElement('br'), line] : [line]));
}

/** Ist gerade eine Rückfrage offen? Dann gelten keine Spiel-Tasten. */
export const dialogOpen = () => Boolean(document.querySelector('.modal-overlay'));

/**
 * Eigener Dialog mit frei wählbaren Knöpfen.
 * buttons: [{ label, value, primary?, danger?, enter? }] – liefert den value des geklickten Knopfs (Esc → null).
 */
export function choose(title, text, buttons) {
  return new Promise((resolve) => {
    const close = (value) => {
      overlay.remove();
      window.removeEventListener('keydown', onKey, true);
      resolve(value);
    };
    const onKey = (e) => {
      // Tasten gehören der Rückfrage: Enter soll nicht dahinter ein Feld öffnen
      e.stopPropagation();
      if (e.key === 'Escape') close(null);
      else if (e.key === 'Enter' && !overlay.contains(document.activeElement)) {
        e.preventDefault();
        focusDefault();
      }
    };
    // Vorgewählt ist der erste Knopf (meist „Abbrechen“), außer einer ist mit enter: true markiert
    const focusDefault = () => overlay.querySelectorAll('.modal-buttons button')[Math.max(0, buttons.findIndex((b) => b.enter))]?.focus();
    const overlay = h('div', { class: 'modal-overlay' },
      h('div', { class: 'modal', role: 'dialog' },
        h('h2', {}, title),
        text ? h('p', {}, multiline(text)) : null,
        h('div', { class: 'modal-buttons' },
          buttons.map((b) =>
            h('button', { class: [b.primary && 'primary', b.danger && 'danger'].filter(Boolean).join(' '), onclick: () => close(b.value) }, b.label),
          ),
        ),
      ),
    );
    window.addEventListener('keydown', onKey, true);
    document.body.append(overlay);
    focusDefault();
  });
}

/** Kurze Meldung unten rechts. */
export function notify(text, kind = 'info') {
  let box = document.querySelector('.toasts');
  if (!box) {
    box = h('div', { class: 'toasts' });
    document.body.append(box);
  }
  const t = h('div', { class: `toast ${kind}` }, text);
  box.append(t);
  setTimeout(() => t.classList.add('hide'), kind === 'error' ? 6000 : 3000);
  setTimeout(() => t.remove(), kind === 'error' ? 6500 : 3500);
}

/** Datei auswählen lassen (funktioniert im Browser und im Desktop-Programm). */
export function pickFile(accept) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept, style: { display: 'none' } });
    input.addEventListener('change', () => {
      resolve(input.files[0] || null);
      input.remove();
    });
    input.addEventListener('cancel', () => {
      resolve(null);
      input.remove();
    });
    document.body.append(input);
    input.click();
  });
}
