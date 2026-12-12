// Minimale ZIP-Unterstützung ohne Fremdbibliotheken (läuft im Browser, in Electron und in Node).
// Schreiben: unkomprimiert ("stored") – Bilder/MP3 sind ohnehin komprimiert.
// Lesen: "stored" und "deflate" (falls eine Datei mit einem anderen Programm neu gepackt wurde).

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

/** @param {{name: string, data: Uint8Array}[]} files */
export function createZip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  for (const f of files) {
    const name = enc.encode(f.name);
    const data = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data);
    const crc = crc32(data);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8-Dateinamen
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), name, data);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, dosTime, true);
    cd.setUint16(14, dosDate, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);

    offset += 30 + name.length + data.length;
  }

  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);

  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let p = 0;
  for (const c of all) {
    out.set(c, p);
    p += c.length;
  }
  return out;
}

export const MAX_ZIP_ENTRIES = 2000;
export const MAX_ZIP_ENTRY_SIZE = 100 * 1024 * 1024; // 100 MB pro Datei
export const MAX_ZIP_TOTAL_SIZE = 300 * 1024 * 1024; // 300 MB gesamt

async function inflateRaw(data, maxBytes = MAX_ZIP_ENTRY_SIZE) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Komprimierte ZIP-Dateien werden hier nicht unterstützt.');
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error('Quiz-Datei ist zu groß oder beschädigt (Größenlimit überschritten).');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

/** Liest eine ZIP-Datei mit Bounds-, Größen- und CRC32-Prüfung. Liefert Map<Dateiname, Uint8Array>. */
export async function readZip(bytes, opts = {}) {
  const maxEntries = opts.maxEntries ?? MAX_ZIP_ENTRIES;
  const maxEntrySize = opts.maxEntrySize ?? MAX_ZIP_ENTRY_SIZE;
  const maxTotalSize = opts.maxTotalSize ?? MAX_ZIP_TOTAL_SIZE;
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // Ende des zentralen Verzeichnisses suchen (von hinten)
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Die Datei ist keine gültige Quiz-Datei (kein ZIP).');
  const count = view.getUint16(eocd + 10, true);
  if (count > maxEntries) throw new Error('Quiz-Datei enthält zu viele Einträge.');
  const cdSize = view.getUint32(eocd + 12, true);
  let p = view.getUint32(eocd + 16, true);
  if (p > eocd || p + cdSize > buf.length) throw new Error('Quiz-Datei ist beschädigt.');

  const files = new Map();
  let totalUncompressed = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length) throw new Error('Quiz-Datei ist beschädigt.');
    if (view.getUint32(p, true) !== 0x02014b50) throw new Error('Quiz-Datei ist beschädigt.');
    const method = view.getUint16(p + 10, true);
    const expectedCrc = view.getUint32(p + 16, true);
    const compSize = view.getUint32(p + 20, true);
    const uncompSize = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localOffset = view.getUint32(p + 42, true);
    if (p + 46 + nameLen + extraLen + commentLen > buf.length) throw new Error('Quiz-Datei ist beschädigt.');
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue; // Ordner

    if (uncompSize > maxEntrySize || totalUncompressed + uncompSize > maxTotalSize) {
      throw new Error(`Quiz-Datei ist zu groß oder beschädigt („${name}“).`);
    }
    if (localOffset + 30 > buf.length || view.getUint32(localOffset, true) !== 0x04034b50) {
      throw new Error('Quiz-Datei ist beschädigt.');
    }
    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    if (start > buf.length || start + compSize > buf.length) throw new Error('Quiz-Datei ist beschädigt.');

    const raw = buf.subarray(start, start + compSize);
    let data;
    if (method === 0) {
      if (compSize !== uncompSize) throw new Error(`Quiz-Datei ist beschädigt (Größe stimmt nicht bei „${name}“).`);
      data = raw.slice();
    } else if (method === 8) {
      data = await inflateRaw(raw, Math.min(maxEntrySize, uncompSize));
    } else {
      throw new Error(`Nicht unterstützte Kompression in „${name}“.`);
    }
    if (data.length !== uncompSize) {
      throw new Error(`Quiz-Datei ist beschädigt (Größe stimmt nicht bei „${name}“).`);
    }
    if (crc32(data) !== expectedCrc) {
      throw new Error(`Quiz-Datei ist beschädigt (Prüfsumme stimmt nicht bei „${name}“).`);
    }
    totalUncompressed += data.length;
    if (totalUncompressed > maxTotalSize) {
      throw new Error('Quiz-Datei ist zu groß oder beschädigt (Größenlimit überschritten).');
    }
    files.set(name, data);
  }
  return files;
}
