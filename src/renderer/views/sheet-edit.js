// Dialog „Ausschnitt & Markierungen“ für eine Notenseite:
// Rahmen aufziehen = Ausschnitt, der am Beamer gezeigt wird; gelbe Rechtecke = Stellen, die markiert werden.
import { h } from '../dom.js';
import { normalizeRect } from '../../shared/model.js';
import { dedupeMarks } from '../../shared/sheet-match.js';
import { imageSize } from '../pdfpages.js';

/**
 * CSS-Klassen für das ✕-Löschkreuz einer Markierung: klappt am oberen/rechten Rand nach innen,
 * damit es im beschnittenen Bereich nicht abgeschnitten wird.
 */
export function sheetDelClasses(mark, viewRect = { x: 0, y: 0, w: 1, h: 1 }) {
  const cls = ['se-del'];
  const vh = viewRect.h || 1;
  const vw = viewRect.w || 1;
  if ((mark.y - viewRect.y) / vh < 0.04) cls.push('in-top');
  if ((viewRect.x + vw - (mark.x + mark.w)) / vw < 0.04) cls.push('in-right');
  return cls.join(' ');
}

const isEditableTarget = (el) => Boolean(el?.closest?.('input, textarea, select') || el?.isContentEditable);

/**
 * Öffnet den Dialog für page ({ file, w, h, crop, marks }). Änderungen landen erst bei „Übernehmen“ in page.
 * hint: Text, der zeigt, was markiert werden soll (Hinweise bzw. Lösung).
 * autoMark: optionale async-Funktion `(existingMarks) => { marks, matchedCount, totalCount, noText? }`.
 * Liefert true, wenn übernommen wurde.
 */
export async function editSheetPage(page, { mediaUrl, hint = '', autoMark = null } = {}) {
  const url = mediaUrl(page.file);
  if (!page.w || !page.h) Object.assign(page, await imageSize(url));
  let crop = page.crop ? { ...page.crop } : null;
  let marks = (page.marks || []).map((m) => ({ ...m }));
  let mode = 'mark';
  let zoomed = Boolean(crop); // beim Markieren auf den Ausschnitt vergrößern
  let statusNote = '';
  let autoBusy = false;

  return new Promise((resolve) => {
    const close = (ok) => {
      overlay.remove();
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', layout);
      if (ok) {
        page.crop = normalizeRect(crop);
        if (page.crop && page.crop.w > 0.999 && page.crop.h > 0.999) page.crop = null;
        page.marks = marks.map(normalizeRect).filter(Boolean);
      }
      resolve(ok);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(false); }
      else if ((e.key === 'Backspace' || e.key === 'Delete') && marks.length && !isEditableTarget(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        statusNote = '';
        marks.pop();
        draw();
      }
    };

    // Sichtbarer Bereich der Seite (ganze Seite oder – beim Markieren – der Ausschnitt)
    const view = () => (zoomed && crop && mode === 'mark' ? crop : { x: 0, y: 0, w: 1, h: 1 });
    const img = h('img', { src: url, alt: '', draggable: 'false' });
    const layer = h('div', { class: 'se-layer' });
    const page$ = h('div', { class: 'se-page' }, img, layer);
    const stage = h('div', { class: 'se-stage' }, page$);

    function layout() {
      const v = view();
      const r = (v.w * page.w) / (v.h * page.h);
      const sw = stage.clientWidth, sh = stage.clientHeight;
      const w = Math.min(sw, sh * r), hh = w / r;
      // ganze Seite so groß, dass der sichtbare Bereich die Bühne füllt
      Object.assign(page$.style, {
        width: `${w / v.w}px`, height: `${hh / v.h}px`,
        left: `${(sw - w) / 2 - (v.x * w) / v.w}px`, top: `${(sh - hh) / 2 - (v.y * hh) / v.h}px`,
      });
      stage.style.setProperty('--clip-l', `${(sw - w) / 2}px`);
      stage.style.setProperty('--clip-t', `${(sh - hh) / 2}px`);
      stage.style.setProperty('--clip-w', `${w}px`);
      stage.style.setProperty('--clip-h', `${hh}px`);
    }

    const pct = (v) => `${v * 100}%`;
    const box = (r, cls, extra) => h('div', { class: cls, style: { left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h) } }, extra);
    function draw(temp = null) {
      const v = view();
      layer.replaceChildren(...[
        crop && !(temp && mode === 'crop') ? box(crop, 'se-crop') : null,
        marks.map((m, i) => box(m, 'se-mark', h('button', {
          class: sheetDelClasses(m, v), title: 'Markierung löschen',
          onpointerdown: (e) => e.stopPropagation(),
          onclick: () => { statusNote = ''; marks.splice(i, 1); draw(); },
        }, '✕'))),
        temp ? box(temp, mode === 'crop' ? 'se-crop drawing' : 'se-mark drawing') : null,
      ].flat().filter(Boolean));
      for (const b of toolbar.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === mode);
      zoomBtn.hidden = !crop || mode !== 'mark';
      zoomBtn.textContent = zoomed ? '🔍 Ganze Seite zeigen' : '🔍 Auf Ausschnitt vergrößern';
      info.textContent = statusNote || (mode === 'crop'
        ? (crop ? 'Ausschnitt gewählt – neu aufziehen zum Ändern.' : 'Rahmen um die Noten aufziehen, die am Beamer groß erscheinen sollen.')
        : `${marks.length} Markierung(en) – Rechteck über die Wörter ziehen.`);
    }

    // Aufziehen mit Maus/Finger (nur ein aktiver Zeiger gleichzeitig; Abbruch bei pointercancel/lostpointercapture)
    let start = null;
    let activePointerId = null;
    const at = (e) => {
      const r = page$.getBoundingClientRect();
      return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
    };
    const rectOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || activePointerId !== null) return;
      activePointerId = e.pointerId;
      start = at(e);
      stage.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    stage.addEventListener('pointermove', (e) => {
      if (start && e.pointerId === activePointerId) draw(rectOf(start, at(e)));
    });
    stage.addEventListener('pointerup', (e) => {
      if (!start || e.pointerId !== activePointerId) return;
      const r = normalizeRect(rectOf(start, at(e)));
      start = null;
      activePointerId = null;
      if (stage.hasPointerCapture?.(e.pointerId)) stage.releasePointerCapture?.(e.pointerId);
      if (r && mode === 'crop') {
        // Ausschnitt gewählt → gleich vergrößert markieren
        statusNote = '';
        crop = r;
        mode = 'mark';
        zoomed = true;
        layout();
      } else if (r) {
        statusNote = '';
        marks.push(r);
      }
      draw();
    });
    const cancelDrag = (e) => {
      if (activePointerId === null || e.pointerId !== activePointerId) return;
      start = null;
      activePointerId = null;
      draw();
    };
    stage.addEventListener('pointercancel', cancelDrag);
    stage.addEventListener('lostpointercapture', cancelDrag);

    const modeBtn = (m, label) => h('button', { 'data-mode': m, onclick: () => { statusNote = ''; mode = m; layout(); draw(); } }, label);
    const zoomBtn = h('button', { onclick: () => { zoomed = !zoomed; layout(); draw(); } });
    const autoBtn = h('button', {
      class: 'se-auto-btn',
      disabled: !autoMark,
      title: autoMark
        ? 'Hinweise automatisch auf dieser Notenseite suchen und markieren'
        : 'Erst Hinweise (oder eine richtige Entweder-Oder-Möglichkeit) eintragen',
      onclick: async () => {
        if (!autoMark || autoBusy) return;
        autoBusy = true;
        autoBtn.disabled = true;
        autoBtn.textContent = 'Suche …';
        statusNote = 'Suche Hinweise auf der Seite …';
        info.textContent = statusNote;
        try {
          const res = await autoMark(marks.map((m) => ({ ...m })));
          if (!res || res.noText) {
            statusNote = 'Kein Text auf dieser Seite erkannt – bitte von Hand markieren.';
          } else {
            const added = dedupeMarks(res.marks || [], marks);
            if (added.length) {
              marks.push(...added);
              mode = 'mark';
              layout();
              statusNote = `${res.matchedCount ?? added.length} von ${res.totalCount ?? added.length} Hinweisen automatisch markiert – bitte kurz prüfen.`;
            } else if (res.matchedCount > 0) {
              statusNote = `Alle ${res.matchedCount} gefundenen Hinweise sind bereits markiert.`;
            } else {
              statusNote = `0 von ${res.totalCount ?? 0} Hinweisen auf dieser Seite gefunden – bitte von Hand markieren.`;
            }
          }
        } catch {
          statusNote = 'Automatische Markierung fehlgeschlagen – bitte von Hand markieren.';
        } finally {
          autoBusy = false;
          autoBtn.disabled = !autoMark;
          autoBtn.textContent = '✨ Hinweise automatisch markieren';
          draw();
        }
      },
    }, '✨ Hinweise automatisch markieren');
    const info = h('span', { class: 'muted small grow' });
    const toolbar = h('div', { class: 'se-toolbar row' },
      modeBtn('crop', '✂️ Ausschnitt'),
      modeBtn('mark', '🖍️ Markieren'),
      autoBtn,
      zoomBtn,
      info,
      h('button', { onclick: () => { statusNote = ''; crop = null; zoomed = false; layout(); draw(); } }, 'Ganze Seite'),
      h('button', { onclick: () => { statusNote = ''; marks = []; draw(); } }, 'Markierungen löschen'),
    );
    const overlay = h('div', { class: 'modal-overlay se-overlay' },
      h('div', { class: 'modal se-modal', role: 'dialog' },
        h('h2', {}, 'Noten: Ausschnitt & Markierungen'),
        hint ? h('p', { class: 'se-hint' }, '🖍️ Markieren: ', hint) : null,
        toolbar,
        stage,
        h('div', { class: 'modal-buttons' },
          h('button', { onclick: () => close(false) }, 'Abbrechen'),
          h('button', { class: 'primary', onclick: () => close(true) }, 'Übernehmen'),
        ),
      ),
    );
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', layout);
    document.body.append(overlay);
    if (!crop) mode = 'crop';
    requestAnimationFrame(() => { layout(); draw(); });
  });
}
