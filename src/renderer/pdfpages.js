// Noten-PDF in Seitenbilder umwandeln (mit dem mitgelieferten pdf.js) – damit man am Beamer
// einen Ausschnitt wählen und Stellen markieren kann. Läuft im Desktop-Programm und im Browser.

let lib = null;
async function pdfjs() {
  if (!lib) {
    lib = await import('./vendor/pdfjs/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  }
  return lib;
}

/** Längere Seitenkante der Bilder in Pixeln – groß genug, um einen Ausschnitt bildschirmfüllend zu zeigen. */
export const PAGE_PIXELS = 3000;

/** Seitenanzahl eines PDFs ermitteln. */
export async function pdfPageCount(bytes) {
  const { getDocument } = await pdfjs();
  const doc = await getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  try {
    return doc.numPages;
  } finally {
    doc.destroy();
  }
}

/**
 * PDF-Bytes → [{ bytes (JPEG), w, h, pdfPage }].
 * Wenn `pages` (Array 1-basierter Seitenzahlen) angegeben ist, werden exakt diese Seiten gerendert;
 * sonst die ersten `maxPages` Seiten. onPage(nr, gesamt, pdfPage) meldet den Fortschritt.
 */
export async function pdfToImages(bytes, { pages, maxPages = 12, onPage } = {}) {
  const { getDocument } = await pdfjs();
  const doc = await getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  const out = [];
  try {
    const list = Array.isArray(pages) && pages.length
      ? [...new Set(pages.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= doc.numPages))]
      : Array.from({ length: Math.min(doc.numPages, maxPages) }, (_, i) => i + 1);
    for (const [idx, n] of list.entries()) {
      onPage?.(idx + 1, list.length, n);
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: PAGE_PIXELS / Math.max(base.width, base.height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
      out.push({ bytes: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height, pdfPage: n });
      page.cleanup();
    }
  } finally {
    doc.destroy();
  }
  return out;
}

/**
 * Digitale Textboxen einer PDF-Seite (1-basiert) lesen.
 * Liefert [{ text, x, y, w, h }] in normalisierten Koordinaten (0..1, Ursprung oben links).
 */
export async function pdfTextBoxes(bytes, pageNumber = 1) {
  if (!bytes || !(Number(pageNumber) >= 1)) return [];
  const { getDocument, Util } = await pdfjs();
  const doc = await getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  try {
    const n = Math.floor(Number(pageNumber));
    if (n < 1 || n > doc.numPages) return [];
    const page = await doc.getPage(n);
    try {
      const viewport = page.getViewport({ scale: 1 });
      if (!(viewport.width > 0 && viewport.height > 0)) return [];
      const content = await page.getTextContent();
      const boxes = [];
      for (const item of content.items || []) {
        const text = String(item?.str || '').trim();
        if (!text || !Array.isArray(item.transform)) continue;
        const tx = Util.transform(viewport.transform, item.transform);
        const fontH = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || Number(item.height) || 10;
        const rawW = Number(item.width) > 0 ? Number(item.width) : Math.max(fontH * 0.5 * text.length, 4);
        const rawX = tx[4];
        const rawY = tx[5] - fontH * 0.88;
        const rawH = fontH * 1.12;
        const x = Math.min(1, Math.max(0, rawX / viewport.width));
        const y = Math.min(1, Math.max(0, rawY / viewport.height));
        const w = Math.min(1 - x, Math.max(0, rawW / viewport.width));
        const h = Math.min(1 - y, Math.max(0, rawH / viewport.height));
        if (w > 0 && h > 0) boxes.push({ text, x, y, w, h });
      }
      return boxes;
    } finally {
      page.cleanup();
    }
  } catch {
    return [];
  } finally {
    doc.destroy();
  }
}

/** Größe eines Bildes (aus seiner URL) in Pixeln. */
export function imageSize(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve({ w: null, h: null });
    img.src = url;
  });
}
