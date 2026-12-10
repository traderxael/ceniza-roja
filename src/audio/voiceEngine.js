/**
 * VoiceEngine — Reproducción sincronizada de voces en español latino
 * para cinemáticas y radio táctica en combate, con auto-ducking y fallback Web Speech API.
 */
export class VoiceEngine {
  constructor({ onDuck, onRadioShow, onRadioHide } = {}) {
    this.onDuck = onDuck || (() => {});
    this.onRadioShow = onRadioShow || (() => {});
    this.onRadioHide = onRadioHide || (() => {});
    this.muted = false;
    this.currentAudio = null;
    this.radioQueue = [];
    this.radioBusy = false;
    this.radioTimer = null;
    this.cache = new Map();
    this.volume = 0.96;
  }

  setMuted(m) {
    this.muted = m;
    if (this.currentAudio) this.currentAudio.muted = m;
    if (m && typeof speechSynthesis !== 'undefined') {
      try { speechSynthesis.cancel(); } catch {}
    }
  }

  stopAll() {
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {}
      this.currentAudio = null;
    }
    this.radioQueue.length = 0;
    this.radioBusy = false;
    clearTimeout(this.radioTimer);
    this.onRadioHide();
    this.onDuck(false);
    if (typeof speechSynthesis !== 'undefined') {
      try { speechSynthesis.cancel(); } catch {}
    }
  }

  preload(urls = []) {
    for (const url of urls) {
      if (this.cache.has(url)) continue;
      const a = new Audio();
      a.preload = 'auto';
      a.src = url;
      this.cache.set(url, a);
    }
  }

  /**
   * Plays a cinematic voice line (`./audio/voices/<id>.mp3`) and calls `onEnd` when finished.
   */
  playVoice(voiceId, fallbackText = '', { onEnd, onProgress } = {}) {
    this.stopCurrent();
    if (!voiceId) {
      onEnd?.();
      return;
    }

    const url = `./audio/voices/${voiceId}.mp3`;
    const audio = new Audio(url);
    audio.volume = this.volume;
    audio.muted = this.muted;
    this.currentAudio = audio;
    this.onDuck(true);

    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      if (this.currentAudio === audio) this.currentAudio = null;
      this.onDuck(false);
      onEnd?.();
    };

    audio.addEventListener('timeupdate', () => {
      if (audio.duration > 0 && onProgress) {
        onProgress(audio.currentTime / audio.duration);
      }
    });
    audio.addEventListener('ended', done);
    audio.addEventListener('error', () => {
      this._speakFallback(fallbackText, done);
    });

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        this._speakFallback(fallbackText, done);
      });
    }
  }

  stopCurrent() {
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {}
      this.currentAudio = null;
    }
    if (typeof speechSynthesis !== 'undefined') {
      try { speechSynthesis.cancel(); } catch {}
    }
    this.onDuck(false);
  }

  /**
   * Enqueues non-blocking combat radio chatter (`./audio/radio/<id>.mp3`).
   */
  queueRadio({ id, speaker, text, color = '#4cd4be' }) {
    if (!id && !text) return;
    // Prevent duplicate spam in queue
    if (this.radioQueue.some((q) => q.id === id)) return;
    this.radioQueue.push({ id, speaker, text, color });
    if (!this.radioBusy) this._drainRadio();
  }

  _drainRadio() {
    if (!this.radioQueue.length) {
      this.radioBusy = false;
      this.onRadioHide();
      this.onDuck(false);
      return;
    }
    this.radioBusy = true;
    const item = this.radioQueue.shift();
    this.onRadioShow(item);
    this.onDuck(true);

    const url = `./audio/radio/${item.id}.mp3`;
    const audio = new Audio(url);
    audio.volume = 0.88;
    audio.muted = this.muted;
    this.currentAudio = audio;

    let finished = false;
    const next = () => {
      if (finished) return;
      finished = true;
      if (this.currentAudio === audio) this.currentAudio = null;
      clearTimeout(this.radioTimer);
      this.radioTimer = setTimeout(() => {
        this._drainRadio();
      }, 450);
    };

    audio.addEventListener('ended', next);
    audio.addEventListener('error', () => {
      this.radioTimer = setTimeout(next, Math.max(2400, (item.text?.length || 30) * 52));
    });
    const p = audio.play();
    if (p && p.catch) {
      p.catch(() => {
        this.radioTimer = setTimeout(next, Math.max(2400, (item.text?.length || 30) * 52));
      });
    }
  }

  _speakFallback(text, done) {
    if (this.muted || !text || typeof speechSynthesis === 'undefined') {
      setTimeout(done, 1600);
      return;
    }
    try {
      const utt = new SpeechSynthesisUtterance(text);
      const voices = speechSynthesis.getVoices() || [];
      const latam = voices.find((v) => /es-(MX|CO|AR|CL|PE|419|US)/i.test(v.lang)) ||
                    voices.find((v) => /^es/i.test(v.lang));
      if (latam) utt.voice = latam;
      utt.lang = latam?.lang || 'es-MX';
      utt.rate = 0.96;
      utt.onend = done;
      utt.onerror = done;
      speechSynthesis.speak(utt);
    } catch {
      setTimeout(done, 1800);
    }
  }
}
