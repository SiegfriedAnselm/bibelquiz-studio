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
