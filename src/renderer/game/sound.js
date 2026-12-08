// Spielt Töne (Start/Stopp) und Liedausschnitte ab.
export class SoundPlayer {
  constructor(mediaUrl) {
    this.mediaUrl = mediaUrl; // (relPath) => URL
    this.clip = new Audio();
    this.clip.preload = 'auto';
    this.clipTimer = null;
    this.effects = new Map();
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
      clearTimeout(this.clipTimer);
      this.clip.currentTime = start;
      this.clip.play().catch((err) => console.warn('Audio konnte nicht abgespielt werden', err));
      if (seconds > 0) this.clipTimer = setTimeout(() => this.clip.pause(), seconds * 1000);
    };
    if (this.clip.readyState >= 1) begin();
    else this.clip.addEventListener('loadedmetadata', begin, { once: true });
  }

  stop() {
    this.token = (this.token || 0) + 1;
    clearTimeout(this.clipTimer);
    this.clip.pause();
  }
}
