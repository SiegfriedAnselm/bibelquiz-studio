// Bibelstellen lesen („Lukas 2,1–3; 2. Mose 3,1“) und den Text dazu aus einer mitgelieferten Bibel holen.
// Läuft in Node und im Browser. Die Bibel selbst (src/shared/bibel/luther1912.js, ~4 MB) wird erst bei Bedarf geladen.

/** Höchstens so viele Verse zeigt das Overlay – längere Stellen werden abgeschnitten („…“). */
export const MAX_VERSES = 12;

// Andere Schreibweisen → Name in der Bibeldatei (ohne Punkte und Leerzeichen, klein)
const ALIASES = {
  // 1.–5. Mose
  '1mos': '1mose', '1mo': '1mose', genesis: '1mose', gen: '1mose',
  '2mos': '2mose', '2mo': '2mose', exodus: '2mose', ex: '2mose',
  '3mos': '3mose', '3mo': '3mose', levitikus: '3mose', lev: '3mose',
  '4mos': '4mose', '4mo': '4mose', numeri: '4mose', num: '4mose',
  '5mos': '5mose', '5mo': '5mose', deuteronomium: '5mose', dtn: '5mose', deut: '5mose',
  // Geschichtsbücher
  jos: 'josua', ri: 'richter', richt: 'richter', rut: 'ruth',
  '1sam': '1samuel', '2sam': '2samuel',
  '1kön': '1könige', '1koen': '1könige', '1koenige': '1könige', '1kon': '1könige', '1konige': '1könige',
  '2kön': '2könige', '2koen': '2könige', '2koenige': '2könige', '2kon': '2könige', '2konige': '2könige',
  '1chr': '1chronik', '1chron': '1chronik', '2chr': '2chronik', '2chron': '2chronik',
  esr: 'esra', neh: 'nehemia', ester: 'esther', est: 'esther', esth: 'esther',
  // Poetische Bücher
  hi: 'hiob', psalm: 'psalter', psalmen: 'psalter', ps: 'psalter',
  spr: 'sprüche', sprueche: 'sprüche', spruche: 'sprüche',
  pred: 'prediger', kohelet: 'prediger', koh: 'prediger',
  hhld: 'hohelied', hld: 'hohelied', hoheslied: 'hohelied', hl: 'hohelied',
  // Propheten
  jes: 'jesaja', jer: 'jeremia', klgl: 'klagelieder', klg: 'klagelieder',
  hes: 'hesekiel', ez: 'hesekiel', ezechiel: 'hesekiel', dan: 'daniel',
  hos: 'hosea', jl: 'joel', am: 'amos', ob: 'obadja', obd: 'obadja',
  jon: 'jona', mi: 'micha', nah: 'nahum', hab: 'habakuk',
  zefanja: 'zephania', zef: 'zephania', zeph: 'zephania',
  hag: 'haggai', sach: 'sacharja', mal: 'maleachi',
  // Neues Testament
  mt: 'matthäus', matt: 'matthäus', matth: 'matthäus', matthaeus: 'matthäus', matthaus: 'matthäus',
  mk: 'markus', mark: 'markus', lk: 'lukas', luk: 'lukas', joh: 'johannes',
  apg: 'apostelgeschichte',
  röm: 'römer', roem: 'römer', roemer: 'römer', rom: 'römer', romer: 'römer',
  '1kor': '1korinther', '2kor': '2korinther',
  gal: 'galater', eph: 'epheser', phil: 'philipper', kol: 'kolosser',
  '1thess': '1thessalonicher', '1thes': '1thessalonicher',
  '2thess': '2thessalonicher', '2thes': '2thessalonicher',
  '1tim': '1timotheus', '2tim': '2timotheus',
  tit: 'titus', phlm: 'philemon', phm: 'philemon',
  hebr: 'hebräer', hebraeer: 'hebräer', hebraer: 'hebräer',
  jak: 'jakobus',
  '1petr': '1petrus', '1pet': '1petrus', '1pt': '1petrus',
  '2petr': '2petrus', '2pet': '2petrus', '2pt': '2petrus',
  '1joh': '1johannes', '2joh': '2johannes', '3joh': '3johannes',
  jud: 'judas', offb: 'offenbarung', off: 'offenbarung',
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
 * Beispiele: „Lukas 2,25–28; 2,36–38“ · „1. Samuel 17,2.19-21“ · „Lukas 2,1f.“ · „2. Mose 7,26–8,11“
 */
export function parseReference(ref) {
  const out = [];
  let book = null;
  for (const raw of String(ref || '').split(/;/)) {
    const part = raw.trim().replace(/[–—]/g, '-');
    if (!part) continue;
    // Buchname (optional, sonst vom vorigen Teil übernommen) + Kapitel + optionaler Rest
    const head = /^(?:((?:[1-5]\.?\s*)?[A-Za-zÄÖÜäöüß]+\.?)\s+)?(\d+)(.*)$/.exec(part);
    if (!head) { book = null; continue; }
    const nextBook = head[1] ? head[1].replace(/\s+/g, ' ').trim() : book;
    if (!nextBook) continue;
    const chapter = Number(head[2]);
    const rest = head[3].trim();

    if (!rest) {
      book = nextBook;
      out.push({ book, chapter, from: 1, to: null });
      continue;
    }

    // Ganze Kapitel: „Nehemia 1-6“ oder „Jesaja 53f.“
    const chOnly = /^(?:-\s*\d+|ff?\.?)$/.exec(rest);
    if (chOnly) {
      book = nextBook;
      out.push({ book, chapter, from: 1, to: null });
      continue;
    }

    // Kapitelübergreifend: „2. Mose 7,26-8,11“ (optional mit f./ff. am Ende)
    const cross = /^,\s*(\d+)\s*-\s*(\d+)\s*,\s*(\d+)(?:\s*(ff?)\.?)?$/.exec(rest);
    if (cross) {
      book = nextBook;
      const fromV = Number(cross[1]);
      const toCh = Number(cross[2]);
      const toV = Number(cross[3]);
      const suf = cross[4] || '';
      if (toCh < chapter) continue;
      if (toCh === chapter) {
        out.push({ book, chapter, from: fromV, to: suf === 'ff' ? null : suf === 'f' ? toV + 1 : toV });
      } else {
        out.push({ book, chapter, from: fromV, to: null });
        const midEnd = Math.min(toCh - 1, chapter + 10);
        for (let c = chapter + 1; c <= midEnd; c++) out.push({ book, chapter: c, from: 1, to: null });
        out.push({ book, chapter: toCh, from: 1, to: suf === 'ff' ? null : suf === 'f' ? toV + 1 : toV });
      }
      continue;
    }

    // Verse im selben Kapitel, ggf. durch Punkt getrennt: „17,2.19-21“, „2,1f.“, „2,1ff.“
    if (rest.startsWith(',')) {
      const segs = rest.slice(1).split(/\s*\.\s*(?=\d)/);
      const parsed = [];
      let valid = segs.length > 0;
      for (const seg of segs) {
        const vm = /^\s*(\d+)(?:\s*-\s*(\d+)|\s*(ff?)\.?)?\s*$/.exec(seg);
        if (!vm) { valid = false; break; }
        const from = Number(vm[1]);
        let to;
        if (vm[2]) to = Number(vm[2]);
        else if (vm[3] === 'f') to = from + 1;
        else if (vm[3] === 'ff') to = null;
        else to = from;
        parsed.push({ book: nextBook, chapter, from, to });
      }
      if (valid) {
        book = nextBook;
        out.push(...parsed);
        continue;
      }
    }

    book = null;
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
 * Text einer Bibelstelle: [{ title, verses: [{ n, text, context? }], cut }] – leer, wenn nichts gefunden.
 * Insgesamt höchstens `max + before + after` Verse; cut = true, wenn abgeschnitten wurde.
 * before/after erweitern das erste Segment nach vorn bzw. das letzte Segment nach hinten (innerhalb des Kapitels).
 */
export function passageText(bible, ref, max = MAX_VERSES, { before = 0, after = 0 } = {}) {
  const padBefore = Math.max(0, Math.floor(Number(before) || 0));
  const padAfter = Math.max(0, Math.floor(Number(after) || 0));
  const segments = [];
  for (const p of parseReference(ref)) {
    const b = findBook(bible, p.book);
    const chapter = b >= 0 ? bible.books[b][1][p.chapter - 1] : null;
    if (!chapter) continue;
    segments.push({ p, chapter });
  }
  const result = [];
  let left = max + padBefore + padAfter;
  for (let idx = 0; idx < segments.length; idx++) {
    if (left <= 0) {
      if (result.length) result[result.length - 1].cut = true;
      break;
    }
    const { p, chapter } = segments[idx];
    const origFrom = p.from;
    const origTo = Math.min(p.to ?? chapter.length, chapter.length);
    const from = idx === 0 ? Math.max(1, origFrom - padBefore) : origFrom;
    const to = idx === segments.length - 1 ? Math.min(origTo + padAfter, chapter.length) : origTo;
    const verses = [];
    for (let v = from; v <= to && verses.length < left; v++) {
      if (chapter[v - 1]) {
        const entry = { n: v, text: chapter[v - 1] };
        if (v < origFrom || v > origTo) entry.context = true;
        verses.push(entry);
      }
    }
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

// ---------------------------------------------------------------- Markieren (Hinweise / Lösung im Bibeltext)

/** Wort vergleichbar machen: klein, ohne Satzzeichen, ß → ss. */
const norm = (w) => w.toLowerCase().replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]/gu, '');

/** Fast gleich? (Luther 1912 schreibt oft alt: „siehest“/„siehst“, „Thür“/„Tür“) – ein Zeichen Unterschied ab 4 Buchstaben. */
function sameWord(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}

/**
 * Begriffe im Bibeltext finden und markieren.
 * parts: Ergebnis von passageText; phrases: Wörter/Wendungen (z. B. Hinweise oder die richtige Lösung).
 * Ein Begriff wird ganz gesucht (auch über Versgrenzen); fehlt er, wird das längste zusammenhängende
 * Stück markiert, wenn es mindestens 3 Wörter bzw. 60 % des Begriffs lang ist.
 * Liefert { parts: [{ ...part, verses: [{ n, text, segments: [{ text, mark }] }] }], found, total }.
 */
export function markPassage(parts, phrases) {
  let found = 0;
  const wanted = (phrases || []).map((p) => String(p).split(/\s+/).map(norm).filter(Boolean)).filter((w) => w.length);
  const out = parts.map((part) => {
    // alle Wörter der Stelle mit Fundort
    const words = [];
    part.verses.forEach((v, vi) => {
      for (const m of v.text.matchAll(/\S+/g)) {
        const n = norm(m[0]);
        if (n) words.push({ vi, start: m.index, end: m.index + m[0].length, n, mark: false });
      }
    });
    return { part, words };
  });
  for (const phrase of wanted) {
    let best = null; // { o, i, len }
    for (const [o, { words }] of out.entries()) {
      for (let i = 0; i < words.length; i++) {
        // längster Lauf ab Wort i, der irgendwo im Begriff beginnt
        for (let k = 0; k < phrase.length; k++) {
          let len = 0;
          while (i + len < words.length && k + len < phrase.length && sameWord(words[i + len].n, phrase[k + len])) len++;
          if (len && (!best || len > best.len)) best = { o, i, len };
        }
      }
    }
    const full = best && best.len === phrase.length;
    if (!best || (!full && best.len < 3 && best.len / phrase.length < 0.6)) continue;
    found += 1;
    for (let x = 0; x < best.len; x++) out[best.o].words[best.i + x].mark = true;
  }
  const parts2 = out.map(({ part, words }) => ({
    ...part,
    verses: part.verses.map((v, vi) => {
      // aufeinanderfolgende markierte Wörter zu einem Stück zusammenfassen
      const segments = [];
      let pos = 0;
      let open = null;
      const close = () => {
        if (open.start > pos) segments.push({ text: v.text.slice(pos, open.start), mark: false });
        segments.push({ text: v.text.slice(open.start, open.end), mark: true });
        pos = open.end;
        open = null;
      };
      for (const w of words) {
        if (w.vi !== vi) continue;
        if (w.mark && open) open.end = w.end;
        else if (w.mark) open = { start: w.start, end: w.end };
        else if (open) close();
      }
      if (open) close();
      if (pos < v.text.length) segments.push({ text: v.text.slice(pos), mark: false });
      return { ...v, segments };
    }),
  }));
  return { parts: parts2, found, total: wanted.length };
}
