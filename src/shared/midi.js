// MIDI-Dateien (.mid/.midi) lesen und in eine WAV-Tondatei umrechnen – ohne Internet, ohne Zusatzprogramme.
// MIDI enthält nur Noten, keinen Ton. Deshalb wird die Datei beim Hochladen einmal in Ton umgerechnet:
// Danach ist sie eine ganz normale Tondatei (Startstelle, Ausschnitte, „Ganzes Lied“, Export, Browser-Version).
// Die Melodie (Oberstimme) klingt laut und klar, die Begleitung leise darunter.

export const SAMPLE_RATE = 22050;
const MAX_SECONDS = 600; // Schutz vor kaputten Dateien mit riesigen Pausen
const DRUMS = 9; // MIDI-Kanal 10
const MELODY_PAUSE = 2.5; // Sekunden

/** Ist das eine MIDI-Datei? Geprüft wird der Inhalt („MThd“, auch in einer RIFF-Hülle), nicht die Endung. */
export function isMidi(bytes) {
  return headerOffset(bytes) >= 0;
}

export const isMidiName = (name) => /\.(midi?|kar|rmi)$/i.test(String(name || ''));

function headerOffset(b) {
  const at = (i, s) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (at(0, 'MThd')) return 0;
  if (at(0, 'RIFF') && at(8, 'RMID')) {
    for (let i = 12; i < Math.min(b.length - 4, 4096); i++) if (at(i, 'MThd')) return i;
  }
  return -1;
}

/**
 * Liest eine MIDI-Datei. Liefert { notes, seconds, tracks }:
 * notes = [{ start, end (Sekunden), pitch, velocity 0–1, track, channel }], nach Beginn sortiert.
 */
export function parseMidi(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let p = headerOffset(b);
  if (p < 0) throw new Error('Das ist keine MIDI-Datei.');
  if (b.length < p + 14) throw new Error('Diese MIDI-Datei ist beschädigt.');
  const u16 = (i) => (b[i] << 8) | b[i + 1];
  const u32 = (i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const trackCount = u16(p + 10);
  const division = u16(p + 12);
  if (!(division & 0x8000 ? division & 0xff : division)) throw new Error('Diese MIDI-Datei ist beschädigt.');
  p += 8 + u32(p + 4);

  const raw = []; // { on, off (Ticks), pitch, velocity, track, channel }
  const tempos = [];
  const names = [];
  for (let track = 0; track < trackCount && p + 8 <= b.length; ) {
    const len = u32(p + 4);
    const isTrack = b[p] === 0x4d && b[p + 1] === 0x54 && b[p + 2] === 0x72 && b[p + 3] === 0x6b; // MTrk
    const start = p + 8;
    p = start + len;
    if (!isTrack) continue;
    readTrack(start, Math.min(p, b.length), track++);
  }

  function readTrack(i, end, track) {
    const varLen = () => {
      let v = 0;
      for (let k = 0; k < 4 && i < end; k++) {
        const c = b[i++];
        v = (v << 7) | (c & 0x7f);
        if (!(c & 0x80)) break;
      }
      return v;
    };
    let tick = 0;
    let status = 0;
    const open = new Map(); // "Kanal/Ton" → offene Noten
    const close = (key) => {
      const list = open.get(key);
      const n = list?.shift();
      if (n) { n.off = tick; raw.push(n); }
    };
    while (i < end) {
      tick += varLen();
      if (i >= end) break;
      if (b[i] & 0x80) status = b[i++];
      if (status === 0xff) {
        const kind = b[i++];
        const len = varLen();
        if (i + len > end) break; // abgeschnitten
        if (kind === 0x51 && len === 3) tempos.push({ tick, us: (b[i] << 16) | (b[i + 1] << 8) | b[i + 2] });
        if (kind === 0x03) names[track] ||= new TextDecoder().decode(b.subarray(i, Math.min(i + len, end)));
        i += len;
        status = 0;
        if (kind === 0x2f) break;
      } else if (status === 0xf0 || status === 0xf7) {
        const len = varLen();
        i += len;
        status = 0;
      } else if (status >= 0x80 && status < 0xf0) {
        const type = status & 0xf0;
        const channel = status & 0x0f;
        if (i + (type === 0xc0 || type === 0xd0 ? 1 : 2) > end) break; // abgeschnitten
        const d1 = b[i++];
        const d2 = type === 0xc0 || type === 0xd0 ? 0 : b[i++];
        const key = `${channel}/${d1}`;
        if (type === 0x90 && d2 > 0) {
          if (!open.has(key)) open.set(key, []);
          open.get(key).push({ on: tick, off: tick, pitch: d1, velocity: d2 / 127, track, channel });
        } else if (type === 0x80 || type === 0x90) close(key);
      } else break; // beschädigte Spur: bis hierher gelesene Noten behalten
    }
    for (const key of open.keys()) while (open.get(key).length) close(key);
  }

  const toSeconds = tempoMap(tempos, division);
  const notes = raw
    .map((n) => ({ start: toSeconds(n.on), end: toSeconds(n.off), pitch: n.pitch, velocity: n.velocity, track: n.track, channel: n.channel }))
    .filter((n) => n.end > n.start && n.start < MAX_SECONDS)
    .sort((x, y) => x.start - y.start || y.pitch - x.pitch);
  return { notes, seconds: notes.reduce((m, n) => Math.max(m, n.end), 0), tracks: names };
}

/** Rechnet Ticks in Sekunden um (Tempowechsel dürfen in jeder Spur stehen). */
function tempoMap(tempos, division) {
  if (division & 0x8000) {
    const fps = 256 - (division >> 8);
    const perSecond = (fps === 29 ? 29.97 : fps) * (division & 0xff);
    return (tick) => tick / perSecond;
  }
  const points = [{ tick: 0, us: 500000, at: 0 }];
  for (const t of [...tempos].sort((x, y) => x.tick - y.tick)) {
    const last = points.at(-1);
    const at = last.at + ((t.tick - last.tick) * last.us) / 1e6 / division;
    if (t.tick === last.tick) last.us = t.us;
    else points.push({ tick: t.tick, us: t.us, at });
  }
  return (tick) => {
    let k = points.length - 1;
    while (k > 0 && points[k].tick > tick) k--;
    return points[k].at + ((tick - points[k].tick) * points[k].us) / 1e6 / division;
  };
}

/**
 * Kennzeichnet die Melodie: note.melody = true.
 * Melodiestimme ist die Spur „Sopran“/„Melodie“ (so heißen sie in den Liedern der Gemeinde, „:sop“), sonst die höchste Spur.
 * Darin zählt immer der oberste klingende Ton (Alt und Sopran stehen oft in einer Spur).
 * Pausiert die Melodiestimme länger (Vorspiel, Männer beginnen), übernimmt solange der oberste Ton aller Stimmen.
 */
export function markMelody(notes, names = []) {
  const tonal = notes.filter((n) => n.channel !== DRUMS);
  const groups = new Map();
  for (const n of tonal) {
    const key = `${n.track}/${n.channel}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(n);
  }
  const mean = (list) => list.reduce((s, n) => s + n.pitch, 0) / list.length;
  const all = [...groups.values()];
  const named = all.filter((g) => /sop|melod|gesang|vocal|voice/i.test(names[g[0].track] || ''));
  const lead = (named.length ? named : all).sort((x, y) => mean(y) - mean(x))[0] || [];
  markTop(lead);
  const pauses = [];
  let until = 0;
  for (const n of lead) {
    if (n.start - until > MELODY_PAUSE) pauses.push([until, n.start]);
    until = Math.max(until, n.end);
  }
  pauses.push([until, Infinity]);
  for (const [from, to] of pauses) markTop(tonal.filter((n) => n.start >= from - 0.01 && n.start < to - 0.01));
  return notes;
}

/** Oberster Ton je Anschlag; Töne unter einem noch klingenden höheren Ton gehören zur Begleitung. */
function markTop(list) {
  let top = null;
  for (const n of list) { // sortiert: nach Beginn, bei gleichem Beginn der höchste zuerst
    if (top && top.pitch >= n.pitch && (top.end > n.start + 0.03 || Math.abs(top.start - n.start) < 0.02)) continue;
    n.melody = true;
    top = n;
  }
}

// Klang: klavierähnlicher Ton aus Obertönen [Vielfaches, Lautstärke, Abklingen]
const PARTIALS = [[1, 1, 1], [2, 0.5, 1.4], [3, 0.26, 2], [4, 0.14, 2.7], [5, 0.07, 3.5], [6, 0.04, 4.5]];
const MELODY_LEVEL = 1;
const BACKING_LEVEL = 0.26;
const RELEASE = 0.12;

/** Rechnet eine MIDI-Datei in WAV-Bytes um (mono, 16 Bit). Stille vor dem ersten Ton fällt weg. */
export function midiToWav(bytes) {
  const { notes, tracks } = parseMidi(bytes);
  const list = markMelody(notes, tracks).filter((n) => n.channel !== DRUMS);
  if (!list.length) throw new Error('In dieser MIDI-Datei sind keine Noten.');
  const offset = list[0].start;
  const seconds = Math.min(MAX_SECONDS, list.reduce((m, n) => Math.max(m, n.end), 0) - offset + RELEASE + 0.3);
  const out = new Float32Array(Math.ceil(seconds * SAMPLE_RATE));
  for (const n of list) addNote(out, n, n.start - offset);

  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const gain = peak ? 1.2 / peak : 0; // Spitzen weich begrenzen: so laut wie eine normale Aufnahme, aber sauber
  const pcm = new Int16Array(out.length);
  for (let i = 0; i < out.length; i++) pcm[i] = Math.round(Math.tanh(out[i] * gain) * 30000);
  return wavFile(pcm);
}

function addNote(out, n, at) {
  const freq = 440 * 2 ** ((n.pitch - 69) / 12);
  const level = (n.melody ? MELODY_LEVEL : BACKING_LEVEL) * (0.4 + 0.6 * n.velocity);
  const from = Math.round(at * SAMPLE_RATE);
  const hold = Math.round((n.end - n.start) * SAMPLE_RATE);
  const release = Math.round(RELEASE * SAMPLE_RATE);
  const attack = Math.round(0.006 * SAMPLE_RATE);
  const count = Math.min(hold + release, out.length - from);
  // Hohe Töne klingen schneller ab; die Melodie singt länger nach
  const decay = (n.melody ? 0.7 : 1.1) * 2 ** ((n.pitch - 60) / 24);
  for (const [k, amp, fade] of PARTIALS) {
    if (freq * k > SAMPLE_RATE * 0.45) break;
    const w = (2 * Math.PI * freq * k) / SAMPLE_RATE;
    const c = 2 * Math.cos(w);
    const drop = Math.exp((-decay * fade) / SAMPLE_RATE);
    let s0 = 0; // rekursiver Sinus: y[i] = c·y[i−1] − y[i−2]
    let s1 = -Math.sin(w);
    let env = level * amp;
    for (let i = 0; i < count; i++) {
      let e = env;
      if (i < attack) e *= i / attack;
      if (i > hold) e *= 1 - (i - hold) / release;
      out[from + i] += s0 * e;
      const next = c * s0 - s1;
      s1 = s0;
      s0 = next;
      env *= drop;
    }
  }
}

function wavFile(pcm) {
  const bytes = new Uint8Array(44 + pcm.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (i, s) => [...s].forEach((ch, k) => view.setUint8(i + k, ch.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) view.setInt16(44 + i * 2, pcm[i], true);
  return bytes;
}
