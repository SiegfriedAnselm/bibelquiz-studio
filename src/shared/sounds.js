// Erzeugt die Standard-Töne für die Blitzrunde (Start/Stopp) als WAV – ohne fremde Dateien.
const RATE = 22050;

function tone(freq, seconds, volume = 0.5, square = false) {
  const n = Math.floor(RATE * seconds);
  const fade = Math.floor(RATE * 0.01);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    let v = square
      ? (Math.sin(2 * Math.PI * freq * t) >= 0 ? 0.5 : -0.5)
      : (Math.sin(2 * Math.PI * freq * t) + 0.3 * Math.sin(4 * Math.PI * freq * t)) / 1.3;
    const env = Math.min(1, i / fade, (n - i) / fade);
    out[i] = v * volume * env;
  }
  return out;
}

const silence = (seconds) => new Float32Array(Math.floor(RATE * seconds));

function wav(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const buf = new ArrayBuffer(44 + total * 2);
  const v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + total * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, total * 2, true);
  let o = 44;
  for (const p of parts) {
    for (const s of p) {
      v.setInt16(o, Math.max(-1, Math.min(1, s)) * 32000, true);
      o += 2;
    }
  }
  return new Uint8Array(buf);
}

export function startSound() {
  return wav([tone(660, 0.15), silence(0.1), tone(660, 0.15), silence(0.1), tone(660, 0.15), silence(0.1), tone(990, 0.5)]);
}

export function stopSound() {
  return wav([tone(150, 0.9, 0.45, true)]);
}

/** Legt die Standard-Töne im Quiz an (über window.studio.addMedia). */
export async function addDefaultSounds(api, quiz) {
  quiz.settings.sounds.start = await api.addMedia(quiz.id, 'start.wav', startSound());
  quiz.settings.sounds.stop = await api.addMedia(quiz.id, 'stop.wav', stopSound());
}
