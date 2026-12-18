// Bibelstellen lesen („Lukas 2,1–3; 2. Mose 3,1“) und den Text dazu aus einer mitgelieferten Bibel holen.
// Läuft in Node und im Browser. Die Bibel selbst (src/shared/bibel/luther1912.js, ~4 MB) wird erst bei Bedarf geladen.

/** Kurzfassung ohne Markierung: höchstens so viele Verse, der Rest wird abgeschnitten („…“). */
export const MAX_VERSES = 12;
/** So viele Verse lädt die Bühne höchstens; was nicht passt, wird verkleinert bzw. auf die markierten Verse gekürzt. */
export const STAGE_VERSES = 40;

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
// Läuft beim Aufdecken in wenigen Millisekunden – im Fragenpool muss dafür nichts vorab hinterlegt sein.

/** Wort vergleichbar machen: klein, ohne Satzzeichen, ß → ss, Umlaute → Grundvokal, alte Schreibweisen (Thür, Japheth) angeglichen. */
const norm = (w) => w.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\p{L}\p{N}]/gu, '').replace(/th/g, 't').replace(/ph/g, 'f');

// ---- Zahlen: „hundert und siebenundzwanzig“ (Luther) soll „127“ (Lösung) treffen und umgekehrt
const UNITS = { ein: 1, eins: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9 };
const TEENS = { zehn: 10, elf: 11, zwolf: 12, dreizehn: 13, vierzehn: 14, funfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19 };
const TENS_W = { zwanzig: 20, dreissig: 30, dreisig: 30, vierzig: 40, funfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };

/** Zahl unter 100 aus einem Wort ohne Leerzeichen („siebenundzwanzig“) oder null. */
function below100(s) {
  if (s === 'ein') return null; // Artikel
  if (Object.hasOwn(UNITS, s)) return UNITS[s];
  if (Object.hasOwn(TEENS, s)) return TEENS[s];
  if (Object.hasOwn(TENS_W, s)) return TENS_W[s];
  const m = /^(ein|zwei|zwo|drei|vier|funf|sechs|sieben|acht|neun)und([a-z]+)$/.exec(s);
  if (m && Object.hasOwn(TENS_W, m[2])) return UNITS[m[1]] + TENS_W[m[2]];
  return null;
}
function below1000(s) {
  const i = s.indexOf('hundert');
  if (i < 0) return below100(s);
  const head = s.slice(0, i);
  const h = head === '' || head === 'ein' ? 1 : UNITS[head];
  if (!h) return null;
  const rest = s.slice(i + 7).replace(/^und/, '');
  if (!rest) return h * 100;
  const r = below100(rest);
  return r === null ? null : h * 100 + r;
}
/** Deutsches Zahlwort (Wörter ohne Leerzeichen aneinandergehängt, normalisiert) → Zahl oder null. */
export function numberWord(s) {
  if (!s || s.startsWith('und') || s.endsWith('und')) return null;
  const i = s.indexOf('tausend');
  if (i < 0) return below1000(s);
  const head = s.slice(0, i);
  const t = head === '' || head === 'ein' ? 1 : below1000(head);
  if (!t) return null;
  const rest = s.slice(i + 7).replace(/^und/, '');
  if (!rest) return t * 1000;
  const r = below1000(rest);
  return r === null ? null : t * 1000 + r;
}

/**
 * Text in vergleichbare Stücke zerlegen: [{ start, end, n }]. Zahlen (als Ziffern oder Wörter, auch über
 * mehrere Wörter wie „neunhundert und neunundsechzig“) werden zu einem Stück mit n = „#969“.
 */
function tokens(text) {
  const words = [];
  for (const m of String(text).matchAll(/\S+/g)) {
    const raw = m[0];
    const digits = raw.replace(/[„“"'’‚‘(),;:!?]/g, '').replace(/(\d)[.'’](?=\d{3}\b)/g, '$1').replace(/\.$/, '');
    const n = /^\d+$/.test(digits) ? `#${Number(digits)}` : norm(raw);
    // Satzzeichen am Ende nicht mitmarkieren
    const len = raw.replace(/[,;:.!?)“”"'’»«]+$/, '').length || raw.length;
    if (!n) continue;
    // Bindestrich-Wörter („Bethlehem-Juda“) zusätzlich in Teilen vergleichbar
    const parts = raw.includes('-') ? raw.split('-').map(norm).filter(Boolean) : null;
    words.push({ start: m.index, end: m.index + len, n, parts, gap: len < raw.length, cap: /^\P{L}*\p{Lu}/u.test(raw) });
  }
  const out = [];
  for (let i = 0; i < words.length; i++) {
    if (words[i].n.startsWith('#')) { out.push(words[i]); continue; }
    let best = null;
    let joined = '';
    for (let j = i; j < Math.min(words.length, i + 6); j++) {
      if (words[j].n.startsWith('#')) break;
      joined += words[j].n;
      const v = numberWord(joined);
      if (v !== null) best = { j, v };
      if (words[j].gap) break; // Satzzeichen beendet die Zahl
    }
    if (best) {
      out.push({ start: words[i].start, end: words[best.j].end, n: `#${best.v}` });
      i = best.j;
    } else out.push(words[i]);
  }
  return out;
}

// Endungen, die nur die Form ändern („Jahr“/„Jahre“, „Mann“/„Männern“, „Ägypten“/„Ägyptenland“ nicht)
const ENDINGS = new Set(['e', 'n', 's', 'en', 'er', 'es', 'em', 'ern', 'ens', 'ns']);

/** Fast gleich? Luther 1912 schreibt oft alt („siehest“/„siehst“) – ein Zeichen Unterschied ab 4 Buchstaben, oder nur eine andere Endung. */
function sameWord(a, b, typos = true) {
  if (a === b) return true;
  if (a[0] === '#' || b[0] === '#') return false;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  if (s.length >= 4 && l.startsWith(s) && ENDINGS.has(l.slice(s.length))) return true;
  if (!typos || s.length < 4 || l.length - s.length > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}

// Wörter, die allein nichts Kennzeichnendes markieren würden (normalisiert)
const STOP = new Set(`
  ich du er sie es wir ihr mich dich sich uns euch mir dir ihm ihn ihnen ihre ihren ihrem ihrer ihres
  mein meine meinen meinem meiner meines dein deine deinen deinem deiner sein seine seinen seinem seiner seines
  unser unsere unseren unserem euer eure
  der die das den dem des ein eine einen einem einer eines kein keine keinen
  und oder aber denn doch sondern als wie wenn dass dass ob weil auch noch schon nur sehr nicht nie
  mit von vom zum zur auf aus bei nach vor fur uber unter durch gegen ohne um an am im in ins bis seit zu
  ist sind war waren wurde wurden werden wird hat hatte hatten habe haben hast bin bist seid sei
  kann konnte konnten soll sollte will wollte muss musste darf
  dies diese dieser diesen diesem dieses jene jener alle allen aller alles viel viele
  was wer wen wem wo wann warum welche welcher welchen welches etwa ganz wieder immer dann da dort hier
  gott gottes herr herrn herren
`.trim().split(/\s+/));

/** Passt ein Stück des Bibeltexts zu einem Wort des Begriffs? */
// Kein Tippfehler-Spielraum zwischen einem Namen/Hauptwort mitten im Begriff und einem klein geschriebenen Wort im Text
// („Sohn des Noah“ soll nicht „noch“ treffen). Am Anfang eines Begriffs sagt die Großschreibung nichts („Siehst“ ↔ „siehest“).
const fits = (w, p) => {
  const typos = !(p.cap && !p.first && !w.cap);
  return w.n === p.n || sameWord(w.n, p.n, typos) || Boolean(w.parts?.some((x) => sameWord(x, p.n, typos)));
};

/**
 * Begriffe im Bibeltext finden und markieren.
 * parts: Ergebnis von passageText; phrases: Wörter/Wendungen (z. B. Hinweise oder die richtige Lösung).
 * Ein Begriff wird ganz gesucht (auch über Versgrenzen; Zahlen als Ziffer oder Zahlwort); fehlt er, wird das
 * längste zusammenhängende Stück markiert, wenn es mindestens 3 Wörter bzw. 60 % des Begriffs lang ist.
 * Sonst werden seine kennzeichnenden Wörter (Namen, Zahlen, Hauptwörter) einzeln gesucht.
 * Liefert { parts: [{ ...part, verses: [{ n, text, segments: [{ text, mark }] }] }], found, total }.
 */
export function markPassage(parts, phrases) {
  let found = 0;
  const wanted = (phrases || []).map((p) => tokens(p).map((t, i) => ({ ...t, first: i === 0 }))).filter((w) => w.length);
  const out = parts.map((part) => {
    // alle Stücke der Stelle mit Fundort
    const words = [];
    part.verses.forEach((v, vi) => {
      for (const t of tokens(v.text)) words.push({ ...t, vi, mark: false });
    });
    return { part, words };
  });
  for (const phrase of wanted) {
    let best = null; // { o, i, len, exact }
    for (const [o, { words }] of out.entries()) {
      for (let i = 0; i < words.length; i++) {
        // längster Lauf ab Wort i, der irgendwo im Begriff beginnt
        for (let k = 0; k < phrase.length; k++) {
          let len = 0;
          while (i + len < words.length && k + len < phrase.length && fits(words[i + len], phrase[k + len])) len++;
          if (!len) continue;
          // bei gleicher Länge gewinnt die Stelle mit mehr genau gleichen Wörtern („Noah“ vor „noch“)
          let exact = 0;
          for (let x = 0; x < len; x++) if (words[i + x].n === phrase[k + x].n) exact++;
          if (!best || len > best.len || (len === best.len && exact > best.exact)) best = { o, i, len, exact };
        }
      }
    }
    const full = best && best.len === phrase.length;
    let any = false;
    let rest = phrase;
    if (best && (full || best.len >= 3 || best.len / phrase.length >= 0.6)) {
      any = true;
      const run = out[best.o].words.slice(best.i, best.i + best.len);
      for (const w of run) w.mark = true;
      rest = phrase.filter((p) => !run.some((w) => fits(w, p)));
    }
    // Einzelne kennzeichnende Wörter – Zahlen, groß geschriebene Namen und Hauptwörter, lange andere Wörter
    // („Wasser in Wein“ → „Wasser“, „Wein“), jeweils die erste Stelle
    const all = out.flatMap(({ words }) => words);
    const seen = new Set();
    for (const p of rest) {
      if (seen.has(p.n) || (p.n[0] !== '#' && ((p.cap ? p.n.length < 4 : p.n.length < 7) || STOP.has(p.n)))) continue;
      seen.add(p.n);
      const hit = all.find((x) => fits(x, p));
      if (hit) { hit.mark = true; any = true; }
    }
    if (any) found += 1;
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

/**
 * Kurzfassung einer markierten Stelle (Ergebnis von markPassage(...).parts) für die Bühne, wenn der ganze Text
 * nicht passt: nur Verse mit Markierung, Lücken als gap: true; Abschnitte ohne Markierung behalten nur ihre Überschrift.
 * Ist nichts markiert, die ersten `max` Verse (wie früher).
 */
export function condensePassage(parts, max = MAX_VERSES) {
  if (!parts.some((p) => p.verses.some((v) => v.segments?.some((s) => s.mark)))) {
    let left = max;
    return parts.map((part) => {
      const verses = part.verses.slice(0, Math.max(0, left));
      left -= verses.length;
      if (verses.length === part.verses.length) return part;
      const range = verses.length > 1 ? `${verses[0].n}–${verses[verses.length - 1].n}` : verses.length ? String(verses[0].n) : null;
      const title = range ? part.title.replace(/,[\d–]+$/, `,${range}`) : part.title;
      return { ...part, title, verses, cut: true };
    });
  }
  return parts.map((part) => {
    const verses = [];
    let prev = null;
    part.verses.forEach((v, i) => {
      if (!v.segments?.some((s) => s.mark)) return;
      verses.push({ ...v, gap: prev === null ? i > 0 : i > prev + 1 });
      prev = i;
    });
    return { ...part, verses, cut: part.cut || (prev !== null && prev < part.verses.length - 1) };
  });
}
