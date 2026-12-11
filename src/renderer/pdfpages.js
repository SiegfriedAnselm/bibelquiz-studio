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

/**
 * PDF-Bytes → [{ bytes (JPEG), w, h }], eine je Seite (höchstens maxPages).
 * onPage(nr, gesamt) meldet den Fortschritt.
 */
export async function pdfToImages(bytes, { maxPages = 12, onPage } = {}) {
  const { getDocument } = await pdfjs();
  const doc = await getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  const out = [];
  try {
    const count = Math.min(doc.numPages, maxPages);
    for (let n = 1; n <= count; n++) {
      onPage?.(n, count);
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
      out.push({ bytes: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height });
      page.cleanup();
    }
  } finally {
    doc.destroy();
  }
  return out;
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
