// Spielt Töne (Start/Stopp) und Liedausschnitte ab.
export class SoundPlayer {
  constructor(mediaUrl) {
    this.mediaUrl = mediaUrl; // (relPath) => URL
    this.clip = new Audio();
    this.clip.preload = 'auto';
    this.clipTimer = null;
    this.effects = new Map();
    this.onClipEnded = null;
    this.clip.addEventListener('ended', () => this.onClipEnded?.());
    this.ctx = null;
  }

  /** Kurzer Erkennungston: 'good' = aufsteigendes Ding-Ding, 'bad' = tiefer Summer. */
  playJingle(kind) {
    try {
      this.ctx ||= new AudioContext();
      const ctx = this.ctx;
      if (ctx.state === 'suspended') ctx.resume();
      const t0 = ctx.currentTime + 0.02;
      const notes = kind === 'good'
        ? [[880, 0, 0.14, 'triangle'], [1318.5, 0.12, 0.35, 'triangle']]
        : [[155, 0, 0.55, 'sawtooth'], [148, 0, 0.55, 'square']];
      for (const [freq, at, dur, type] of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t0 + at);
        gain.gain.exponentialRampToValueAtTime(kind === 'good' ? 0.35 : 0.12, t0 + at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0 + at);
        osc.stop(t0 + at + dur + 0.05);
      }
    } catch (err) {
      console.warn('Ton konnte nicht abgespielt werden', err);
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

  /** Spielt `seconds` Sekunden ab Position `start`; seconds = 0 → bis zum Ende. */
  playClip(relPath, start, seconds) {
    this.stop();
    // Jeder Aufruf bekommt eine Nummer: ein älterer, noch wartender Start (Lied lädt noch)
    // darf einen neueren Ausschnitt nicht mehr beeinflussen.
    const token = this.token;
    const url = this.mediaUrl(relPath);
    if (this.clip.dataset.src !== url) {
      this.clip.src = url;
      this.clip.dataset.src = url;
    }
    const begin = () => {
      if (token !== this.token) return;
      clearInterval(this.clipTimer);
      this.clip.currentTime = start;
      this.clip.play().catch((err) => console.warn('Audio konnte nicht abgespielt werden', err));
      if (seconds > 0) {
        // Gestoppt wird nach Liedposition, nicht nach Stoppuhr: Ladepausen und Ruckler
        // verkürzen den Ausschnitt so nicht.
        const end = start + seconds;
        this.clipTimer = setInterval(() => {
          if (token !== this.token) return clearInterval(this.clipTimer);
          if (this.clip.currentTime >= end || this.clip.ended) {
            clearInterval(this.clipTimer);
            this.clip.pause();
          }
        }, 40);
      }
    };
    if (this.clip.readyState >= 1) begin();
    else this.clip.addEventListener('loadedmetadata', begin, { once: true });
  }

  stop() {
    this.token = (this.token || 0) + 1;
    clearInterval(this.clipTimer);
    this.clip.pause();
  }
}
