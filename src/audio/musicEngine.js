import { rr } from '../utils/math.js';

/**
 * Adaptive procedural WebAudio engine:
 * - Layered tension soundtrack (explore | combat | boss | drama | prologue)
 * - Automatic ducking while Latin Spanish voices play
 * - Punchy layered FPS SFX (4 weapons, grenades, medkit, scrap, slam, radio squelch, EMP)
 */
export class MusicAndSfxEngine {
  constructor() {
    this.AC = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.muted = false;
    this.ducked = false;
    this.mood = 'explore';
    this.stepTimer = null;
    this.step = 0;
  }

  init() {
    if (this.AC) {
      if (this.AC.state === 'suspended') this.AC.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.AC = new Ctx();
      this.master = this.AC.createGain();
      this.master.gain.value = this.muted ? 0 : 0.48;
      this.master.connect(this.AC.destination);

      this.musicBus = this.AC.createGain();
      this.musicBus.gain.value = 0.36;
      this.musicBus.connect(this.master);

      this.sfxBus = this.AC.createGain();
      this.sfxBus.gain.value = 0.92;
      this.sfxBus.connect(this.master);

      this._startAmbience();
      this._startSequencer();
    } catch {
      this.AC = null;
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.AC) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.48, this.AC.currentTime, 0.04);
    }
  }

  setDuck(duck) {
    this.ducked = duck;
    if (this.musicBus && this.AC) {
      const target = duck ? 0.11 : 0.36;
      this.musicBus.gain.setTargetAtTime(target, this.AC.currentTime, 0.12);
    }
  }

  setMood(mood) {
    this.mood = mood;
  }

  _startAmbience() {
    const AC = this.AC;
    const len = AC.sampleRate * 2;
    const buf = AC.createBuffer(1, len, AC.sampleRate);
    const d = buf.getChannelData(0);
    let v = 0;
    for (let i = 0; i < len; i++) {
      v = v * 0.985 + (Math.random() * 2 - 1) * 0.07;
      d[i] = v * 2.8;
    }
    const src = AC.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const f = AC.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 390;
    const g = AC.createGain();
    g.gain.value = 0.16;
    src.connect(f).connect(g).connect(this.musicBus);
    src.start();

    const lfo = AC.createOscillator();
    lfo.frequency.value = 0.08;
    const lg = AC.createGain();
    lg.gain.value = 0.06;
    lfo.connect(lg).connect(g.gain);
    lfo.start();
  }

  _startSequencer() {
    if (this.stepTimer) clearInterval(this.stepTimer);
    const notes = {
      explore: [55, 0, 0, 65.4, 0, 0, 49, 0],
      drama: [73.4, 0, 82.4, 0, 65.4, 0, 55, 0],
      prologue: [55, 55, 61.7, 0, 55, 73.4, 65.4, 49],
      combat: [55, 0, 55, 65.4, 55, 0, 73.4, 61.7],
      boss: [49, 49, 55, 49, 61.7, 49, 65.4, 46.2],
    };
    this.stepTimer = setInterval(() => {
      if (!this.AC || this.muted || this.AC.state !== 'running') return;
      const pattern = notes[this.mood] || notes.explore;
      const freq = pattern[this.step % pattern.length];
      const isAction = this.mood === 'combat' || this.mood === 'boss' || this.mood === 'prologue';

      if (freq > 0) {
        const dur = isAction ? 0.24 : 0.72;
        const type = this.mood === 'boss' ? 'sawtooth' : isAction ? 'triangle' : 'sine';
        this._musicTone(freq, dur, isAction ? 0.14 : 0.085, type, 280);
        if (this.mood === 'drama' && this.step % 4 === 0) {
          this._musicTone(freq * 3, 0.9, 0.045, 'sine', 900);
        }
      }
      if (isAction && this.step % 2 === 0) {
        this._musicKick(this.mood === 'boss' ? 0.22 : 0.14);
      }
      if (this.mood === 'boss' && this.step % 2 === 1) {
        this._musicHat(0.05);
      }
      this.step++;
    }, 240);
  }

  _musicTone(freq, dur, gain, type = 'triangle', cutoff = 500) {
    const AC = this.AC;
    const t = AC.currentTime;
    const o = AC.createOscillator();
    const f = AC.createBiquadFilter();
    const g = AC.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(f).connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + dur + 0.04);
  }

  _musicKick(gain = 0.16) {
    const AC = this.AC;
    const t = AC.currentTime;
    const o = AC.createOscillator();
    const g = AC.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(115, t);
    o.frequency.exponentialRampToValueAtTime(34, t + 0.14);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.18);
  }

  _musicHat(gain = 0.04) {
    this._noise(0.04, 6500, gain, 'highpass', this.musicBus);
  }

  _noise(dur, freq, gain, type = 'bandpass', bus = this.sfxBus) {
    if (!this.AC || !bus) return;
    const AC = this.AC;
    const n = Math.max(1, Math.floor(AC.sampleRate * dur));
    const buf = AC.createBuffer(1, n, AC.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = AC.createBufferSource();
    s.buffer = buf;
    const f = AC.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = 0.85;
    const g = AC.createGain();
    g.gain.setValueAtTime(gain, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
    s.connect(f).connect(g).connect(bus);
    s.start();
  }

  _tone(freq, dur, gain, type = 'sine', slide = 0, delay = 0) {
    if (!this.AC || !this.sfxBus) return;
    const AC = this.AC;
    const t = AC.currentTime + delay;
    const o = AC.createOscillator();
    const g = AC.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  shot(wpnId) {
    if (wpnId === 'shotgun') {
      this._noise(0.36, 620, 0.95);
      this._tone(88, 0.28, 0.58, 'triangle', -52);
    } else if (wpnId === 'sniper') {
      this._noise(0.42, 1300, 0.92);
      this._tone(160, 0.3, 0.55, 'sawtooth', -115);
      this._tone(540, 0.09, 0.16, 'square', -200, 0.24);
    } else if (wpnId === 'pistol') {
      this._noise(0.14, 1900, 0.56);
      this._tone(175, 0.09, 0.32, 'square', -95);
    } else {
      this._noise(0.19, 1150, 0.72);
      this._tone(128, 0.13, 0.42, 'sawtooth', -76);
    }
  }

  dry() { this._tone(920, 0.05, 0.15, 'square'); }
  reload() {
    this._tone(520, 0.06, 0.2, 'square');
    this._tone(340, 0.06, 0.2, 'square', 0, 0.18);
    this._tone(740, 0.08, 0.25, 'square', 0, 0.52);
  }
  cock() { this._tone(660, 0.05, 0.24, 'square'); this._tone(430, 0.06, 0.2, 'square', 0, 0.08); }
  hit(head = false) {
    if (head) {
      this._tone(1480, 0.08, 0.26, 'triangle', 220);
      this._noise(0.08, 2200, 0.35, 'bandpass');
    } else {
      this._noise(0.08, 360, 0.38, 'lowpass');
    }
  }
  kill() { this._tone(190, 0.28, 0.34, 'sawtooth', -120); this._noise(0.22, 260, 0.36, 'lowpass'); }
  hurt() { this._tone(105, 0.22, 0.45, 'sawtooth', -45); }
  pickup() { this._tone(660, 0.09, 0.22, 'sine'); this._tone(990, 0.14, 0.22, 'sine', 0, 0.08); }
  scrap() { this._tone(820, 0.07, 0.18, 'triangle'); this._tone(1240, 0.11, 0.18, 'triangle', 0, 0.06); }
  medkit() { this._tone(440, 0.12, 0.22, 'sine', 180); this._tone(660, 0.22, 0.24, 'sine', 220, 0.12); }
  grenadeThrow() { this._noise(0.14, 900, 0.22, 'bandpass'); this._tone(340, 0.12, 0.18, 'triangle', -140); }
  explosion() {
    this._noise(0.75, 220, 1.0, 'lowpass');
    this._tone(72, 0.6, 0.72, 'sawtooth', -48);
    this._noise(0.32, 950, 0.45, 'bandpass');
  }
  slam() {
    this._noise(0.45, 180, 0.85, 'lowpass');
    this._tone(65, 0.4, 0.65, 'triangle', -38);
  }
  empPulse() {
    this._tone(900, 0.6, 0.3, 'sawtooth', -820);
    this._noise(0.5, 1800, 0.32, 'bandpass');
  }
  radioClick() { this._noise(0.05, 2800, 0.18, 'bandpass'); this._tone(1320, 0.04, 0.12, 'square'); }
  objective() { this._tone(523, 0.14, 0.24, 'sine'); this._tone(784, 0.22, 0.26, 'sine', 0, 0.12); }
  upgrade() { this._tone(520, 0.1, 0.22, 'triangle'); this._tone(780, 0.12, 0.22, 'triangle', 0, 0.09); this._tone(1040, 0.18, 0.24, 'sine', 0, 0.18); }
  groan() { this._tone(rr(85, 130), 0.48, 0.16, 'sawtooth', -45); }
  jump() { this._noise(0.1, 500, 0.12, 'lowpass'); }
  ui() { this._tone(880, 0.06, 0.14, 'sine'); }
  enemyShot() { this._noise(0.12, 920, 0.18); }
  allyShot() { this._noise(0.12, 1300, 0.16); }
}
