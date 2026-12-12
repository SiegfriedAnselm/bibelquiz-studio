// Spielt Töne (Start/Stopp) und Liedausschnitte ab.
// [Frequenz, Start (s), Dauer (s), Wellenform]
const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, E6 = 1318.5, G6 = 1568;
const JINGLES = {
  good: [[880, 0, 0.14, 'triangle'], [1318.5, 0.12, 0.35, 'triangle']],
  bad: [[155, 0, 0.55, 'sawtooth'], [148, 0, 0.55, 'square']],
  joker: [C6, E6, G6, C6 * 2, G6, C6 * 2].map((f, i) => [f, i * 0.07, 0.25 + (i === 5 ? 0.5 : 0), 'triangle']),
  reveal: [[G5, 0, 0.12, 'triangle'], [C6, 0.1, 0.4, 'triangle']],
  buzz: [[220, 0, 0.45, 'square'], [330, 0, 0.45, 'sawtooth'], [440, 0, 0.45, 'square']],
  drumroll: [],
  fanfare: [
    [C5, 1.6, 0.18, 'square'], [C5, 1.8, 0.12, 'square'], [C5, 1.95, 0.12, 'square'],
    [E5, 2.1, 0.3, 'square'], [G5, 2.4, 0.3, 'square'], [C6, 2.7, 1.1, 'square'],
    [E5, 2.7, 1.1, 'triangle'], [G5, 2.7, 1.1, 'triangle'],
  ],
};

export class SoundPlayer {
  constructor(mediaUrl, clip = new Audio()) {
    this.mediaUrl = mediaUrl; // (relPath) => URL
    this.clip = clip;
    this.clip.preload = 'auto';
    this.clipTimer = null;
    this.pendingCleanup = null;
    this.effects = new Map();
    this.onClipEnded = null;
    this.clip.addEventListener('ended', () => this.onClipEnded?.());
    this.ctx = null;
  }

  /**
   * Kurze erzeugte Töne (keine Dateien nötig):
   *  good = Ding-Ding, bad = tiefer Summer, joker = Glitzer-Arpeggio,
   *  reveal = Platz aufgedeckt, buzz = Handy-Buzzer, drumroll = Trommelwirbel, fanfare = Trommelwirbel + Siegerfanfare
   */
  playJingle(kind) {
    try {
      this.ctx ||= new AudioContext();
      const ctx = this.ctx;
      if (ctx.state === 'suspended') ctx.resume();
      const t0 = ctx.currentTime + 0.02;
      if (kind === 'drumroll' || kind === 'fanfare') this.drumroll(t0, 1.5);
      const notes = JINGLES[kind] || JINGLES.bad;
      const volume = kind === 'bad' || kind === 'buzz' ? 0.12 : kind === 'fanfare' ? 0.22 : 0.3;
      for (const [freq, at, dur, type] of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t0 + at);
        gain.gain.exponentialRampToValueAtTime(volume, t0 + at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0 + at);
        osc.stop(t0 + at + dur + 0.05);
      }
    } catch (err) {
      console.warn('Ton konnte nicht abgespielt werden', err);
    }
  }

  /** Trommelwirbel aus gefiltertem Rauschen, schneller und lauter werdend. */
  drumroll(t0, seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 0.05);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    let t = 0;
    while (t < seconds) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      const gain = ctx.createGain();
      gain.gain.value = 0.25 + 0.5 * (t / seconds);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t0 + t);
      t += 0.045 - 0.015 * (t / seconds);
    }
  }

  playEffect(relPath) {
    if (!relPath) return;
    let a = this.effects.get(relPath);
    if (!a) {
      a = new Audio(this.mediaUrl(relPath));
      this.effects.set(relPath, a);
    }
    a.currentTime = 0;
    a.play().catch((err) => console.warn('Ton konnte nicht abgespielt werden', err));
  }

  /**
   * Spielt `seconds` Sekunden ab Position `start`; seconds = 0 → bis zum Ende.
   * fade > 0: danach noch so viele Sekunden leiser werdend ausblenden.
   */
  playClip(relPath, start, seconds, fade = 0) {
    this.stop();
    // Jeder Aufruf bekommt eine Nummer: ein älterer, noch wartender Start (Lied lädt noch)
    // darf einen neueren Ausschnitt nicht mehr beeinflussen.
    const token = this.token;
    const url = this.mediaUrl(relPath);
    const clipData = this.clip.dataset || (this.clip.dataset = {});
    if (clipData.src !== url) {
      this.clip.src = url;
      clipData.src = url;
    }
    const watchEvent = (event, fn) => {
      this.pendingCleanup?.();
      this.clip.addEventListener(event, fn, { once: true });
      this.pendingCleanup = () => this.clip.removeEventListener?.(event, fn);
    };
    const begin = () => {
      if (token !== this.token) return;
      this.pendingCleanup = null;
      clearInterval(this.clipTimer);
      this.clip.volume = 1;
      this.clip.currentTime = start;
      this.clip.play().catch((err) => console.warn('Audio konnte nicht abgespielt werden', err));
      if (seconds > 0) {
        // Gestoppt wird nach Liedposition, nicht nach Stoppuhr: Ladepausen und Ruckler
        // verkürzen den Ausschnitt so nicht.
        const end = start + seconds;
        const stopAt = end + Math.max(0, fade);
        const startWatcher = () => {
          if (token !== this.token) return;
          this.pendingCleanup = null;
          clearInterval(this.clipTimer);
          this.clipTimer = setInterval(() => {
            if (token !== this.token) return clearInterval(this.clipTimer);
            if (this.clip.seeking) return;
            const t = this.clip.currentTime;
            if (t >= stopAt || this.clip.ended) {
              clearInterval(this.clipTimer);
              this.clip.pause();
              this.clip.volume = 1;
              this.onClipEnded?.();
            } else if (fade > 0 && t > end) {
              const x = 1 - (t - end) / fade;
              this.clip.volume = Math.max(0, Math.min(1, x * x));
            }
          }, 40);
        };
        // Nach Rücksprung oder Liedende seekt <audio> asynchron – erst danach überwachen,
        // damit der erste Intervall-Takt nicht sofort an der alten Position abbricht.
        if (this.clip.seeking || this.clip.ended || this.clip.currentTime >= stopAt) {
          watchEvent('seeked', startWatcher);
        } else {
          startWatcher();
        }
      }
    };
    if (this.clip.readyState >= 1) begin();
    else watchEvent('loadedmetadata', begin);
  }

  stop() {
    this.token = (this.token || 0) + 1;
    this.pendingCleanup?.();
    this.pendingCleanup = null;
    clearInterval(this.clipTimer);
    this.clip.pause();
    this.clip.volume = 1;
  }
}
