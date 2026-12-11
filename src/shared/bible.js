// Bibelstellen lesen („Lukas 2,1–3; 2. Mose 3,1“) und den Text dazu aus einer mitgelieferten Bibel holen.
// Läuft in Node und im Browser. Die Bibel selbst (src/shared/bibel/luther1912.js, ~4 MB) wird erst bei Bedarf geladen.

/** Höchstens so viele Verse zeigt das Overlay – längere Stellen werden abgeschnitten („…“). */
export const MAX_VERSES = 12;

// Andere Schreibweisen → Name in der Bibeldatei (ohne Punkte und Leerzeichen, klein)
const ALIASES = {
  psalm: 'psalter', psalmen: 'psalter', ps: 'psalter', ester: 'esther', rut: 'ruth', zefanja: 'zephania',
  kohelet: 'prediger', apg: 'apostelgeschichte', offb: 'offenbarung', mt: 'matthäus', mk: 'markus', lk: 'lukas',
  joh: 'johannes', röm: 'römer', hebr: 'hebräer', jak: 'jakobus', genesis: '1mose', exodus: '2mose',
  levitikus: '3mose', numeri: '4mose', deuteronomium: '5mose', hes: 'hesekiel', ezechiel: 'hesekiel',
  matthaeus: 'matthäus', roemer: 'römer', hebraeer: 'hebräer',
};
const key = (name) => {
  const k = String(name).toLowerCase().replace(/[.\s]/g, '');
  return ALIASES[k] ?? k;
};

/** Die 66 Bücher, wie sie in der Bibeldatei heißen (zum Prüfen ohne die Bibel zu laden). */
export const BOOKS = ["1 Mose","2 Mose","3 Mose","4 Mose","5 Mose","Josua","Richter","Ruth","1 Samuel","2 Samuel","1 Könige","2 Könige","1 Chronik","2 Chronik","Esra","Nehemia","Esther","Hiob","Psalter","Sprüche","Prediger","Hohelied","Jesaja","Jeremia","Klagelieder","Hesekiel","Daniel","Hosea","Joel","Amos","Obadja","Jona","Micha","Nahum","Habakuk","Zephania","Haggai","Sacharja","Maleachi","Matthäus","Markus","Lukas","Johannes","Apostelgeschichte","Römer","1 Korinther","2 Korinther","Galater","Epheser","Philipper","Kolosser","1 Thessalonicher","2 Thessalonicher","1 Timotheus","2 Timotheus","Titus","Philemon","Hebräer","Jakobus","1 Petrus","2 Petrus","1 Johannes","2 Johannes","3 Johannes","Judas","Offenbarung"];
const BOOK_KEYS = new Set(BOOKS.map(key));

/** Ist das ein bekanntes Bibelbuch (auch „1. Mose“, „Psalm“, „Apg“ …)? */
export function isKnownBook(name) {
  return BOOK_KEYS.has(key(name));
}

/** Hat die Angabe mindestens eine lesbare Bibelstelle? */
export function hasPassage(ref) {
  return parseReference(ref).some((p) => isKnownBook(p.book));
}

/**
 * Bibelstelle(n) zerlegen. Liefert [{ book, chapter, from, to }] (Bücher als Name, wie geschrieben);
 * to = null bis Kapitelende. Unbekanntes (z. B. „ca. 430 v. Chr.“) wird übersprungen.
 * Beispiele: „Lukas 2,25–28; 2,36–38“ · „2. Mose 3,1; 2,18“ · „Jona 4,6“ · „Psalm 23“ · „1. Mose 11,1-9“
 */
export function parseReference(ref) {
  const out = [];
  let book = null;
  for (const raw of String(ref || '').split(/;/)) {
    const part = raw.trim().replace(/[–—]/g, '-');
    if (!part) continue;
    const m = /^(?:((?:[1-5]\.?\s*)?[A-Za-zÄÖÜäöüß]+\.?)\s+)?(\d+)(?:\s*,\s*(\d+)(?:\s*-\s*(\d+))?)?(?:\s*-\s*(\d+))?\s*$/.exec(part);
    if (!m) { book = null; continue; }
    if (m[1]) book = m[1].replace(/\s+/g, ' ').trim();
    if (!book) continue;
    const chapter = Number(m[2]);
    if (m[5] && !m[3]) {
      // ganze Kapitel „Nehemia 1-6“: nur den Anfang des ersten Kapitels
      out.push({ book, chapter, from: 1, to: null });
    } else {
      const from = m[3] ? Number(m[3]) : 1;
      out.push({ book, chapter, from, to: m[3] ? Number(m[4] || from) : null });
    }
  }
  return out;
}

/** Buch in der Bibel finden (Index) oder -1. */
export function findBook(bible, name) {
  const k = key(name);
  if (!k) return -1;
  return bible.books.findIndex(([n]) => key(n) === k);
}

/**
 * Text einer Bibelstelle: [{ title, verses: [{ n, text }], cut }] – leer, wenn nichts gefunden.
 * Insgesamt höchstens `max` Verse; cut = true, wenn abgeschnitten wurde.
 */
export function passageText(bible, ref, max = MAX_VERSES) {
  const result = [];
  let left = max;
  for (const p of parseReference(ref)) {
    if (left <= 0) {
      if (result.length) result[result.length - 1].cut = true;
      break;
    }
    const b = findBook(bible, p.book);
    const chapter = b >= 0 ? bible.books[b][1][p.chapter - 1] : null;
    if (!chapter) continue;
    const to = Math.min(p.to ?? chapter.length, chapter.length);
    const verses = [];
    for (let v = p.from; v <= to && verses.length < left; v++) if (chapter[v - 1]) verses.push({ n: v, text: chapter[v - 1] });
    if (!verses.length) continue;
    left -= verses.length;
    const last = verses[verses.length - 1].n;
    const title = `${p.book} ${p.chapter},${verses[0].n}${last > verses[0].n ? `–${last}` : ''}`;
    result.push({ title, verses, cut: last < to });
  }
  return result;
}

let loading = null;
/** Mitgelieferte Bibel laden (einmal je Fenster). */
export function loadBible() {
  loading ||= import('./bibel/luther1912.js').then((m) => m.default);
  return loading;
}
