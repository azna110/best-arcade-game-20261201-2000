// Synthesised sound for Lumen Harvest: every effect is an oscillator or a short
// burst of filtered noise, so the game ships no audio files at all. The audio
// context is created lazily on the first user gesture; headless runs stay silent.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.musicStep = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.32;
    return this.muted;
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Audio is decoration; a failure must never break the game.
    }
  }

  _noise(dur, vol, lowpass) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
    } catch {
      // Audio is decoration; a failure must never break the game.
    }
  }

  shoot() {
    this._tone(720, 0.07, 'square', 0.10, 240);
  }

  pickup(chain) {
    // The chime climbs with the combo chain: a rising reward you can hear.
    const base = 520 * Math.pow(1.0595, Math.min(chain, 24));
    this._tone(base, 0.12, 'sine', 0.16);
    this._tone(base * 1.5, 0.14, 'sine', 0.10);
  }

  explode() {
    this._noise(0.28, 0.30, 900);
    this._tone(160, 0.22, 'sawtooth', 0.16, 40);
  }

  hit() {
    this._noise(0.35, 0.34, 500);
    this._tone(220, 0.4, 'sawtooth', 0.20, 55);
  }

  nova() {
    this._tone(180, 0.7, 'sine', 0.26, 1400);
    this._noise(0.6, 0.22, 2400);
  }

  waveHorn() {
    this._tone(196, 0.28, 'triangle', 0.18);
    this._tone(294, 0.34, 'triangle', 0.16);
  }

  gameOver() {
    this._tone(392, 0.5, 'triangle', 0.18, 196);
    this._tone(311, 0.7, 'triangle', 0.16, 155);
    this._tone(233, 1.0, 'triangle', 0.14, 110);
  }

  start() {
    this._tone(262, 0.14, 'triangle', 0.16);
    this._tone(392, 0.14, 'triangle', 0.16);
    this._tone(523, 0.22, 'triangle', 0.16);
  }

  // One soft bass note per call, driven by the game's fixed step counter so the
  // groove follows play, not the wall clock. Minor pentatonic over a slow root.
  musicTick(step, wave) {
    if (!this.ctx || this.muted) return;
    if (step % 15 !== 0) return;
    const scale = [0, 3, 5, 7, 10, 12, 15];
    const roots = [55, 55, 65.41, 49];
    const root = roots[Math.floor(step / 240) % roots.length];
    const note = scale[Math.floor(step / 15) % scale.length];
    const freq = root * Math.pow(2, note / 12);
    this._tone(freq, 0.5, 'triangle', 0.05 + Math.min(0.03, wave * 0.004));
  }
}
