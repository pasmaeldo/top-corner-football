// Synthesised sound: no audio files, everything is WebAudio. Mute with M.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }
  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  toggleMute() { this.muted = !this.muted; return this.muted; }
  _tone(freqA, freqB, dur, type, gain) {
    if (this.muted) return;
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqA, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur);
  }
  _noise(dur, gain, filterFreq) {
    if (this.muted) return;
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = filterFreq; filter.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter); filter.connect(g); g.connect(ctx.destination);
    src.start(t);
  }
  kick(power = 0.5) { this._tone(150, 55, 0.09, 'sine', 0.25 + power * 0.3); this._noise(0.05, 0.12, 900); }
  pass() { this._tone(220, 140, 0.06, 'sine', 0.12); }
  whistle(long = false) {
    this._tone(2350, 2350, 0.16, 'square', 0.06);
    setTimeout(() => this._tone(2350, 2350, long ? 0.5 : 0.16, 'square', 0.06), 200);
  }
  cheer() {
    this._noise(1.6, 0.5, 700);
    this._noise(1.1, 0.3, 1400);
    this._tone(392, 392, 0.5, 'triangle', 0.05);
  }
  click() { this._tone(660, 520, 0.05, 'triangle', 0.08); }
  save() { this._noise(0.25, 0.25, 500); this._tone(180, 90, 0.12, 'sine', 0.15); }
}
