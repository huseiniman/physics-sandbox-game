// TUMBLEYARD — synthesized WebAudio SFX only. No audio files, no network.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = 0.5;
  }
  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch (e) { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  setMuted(m) { this.muted = m; }
  _tone(freq, dur, type, vol, slideTo) {
    if (this.muted) return;
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime; // all SFX are short envelopes on one master gain path
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol * this.master, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  _noise(dur, vol, freq) {
    if (this.muted) return;
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * this.master, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(t);
  }
  thud(strength) { // strength 0..1
    const v = Math.min(1, strength);
    this._tone(90 + v * 40, 0.12, 'sine', 0.15 + v * 0.5, 45);
    this._noise(0.08, 0.1 + v * 0.3, 500);
  }
  click() { this._tone(660, 0.06, 'square', 0.12, 440); }
  snap() { this._noise(0.12, 0.35, 2400); this._tone(220, 0.1, 'triangle', 0.2, 110); }
  boom() {
    this._noise(0.7, 0.9, 400);
    this._tone(70, 0.6, 'sine', 0.8, 28);
  }
  chime() {
    [523, 659, 784, 1047].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.35, 'sine', 0.25), i * 110);
    });
  }
  pop() { this._tone(300, 0.08, 'sine', 0.2, 700); }
}
