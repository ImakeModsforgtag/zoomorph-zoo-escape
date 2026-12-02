// 100% procedural audio with the Web Audio API (original sounds, no licensed files needed).
export class Audio {
  constructor() {
    this.ctx = null; this.master = null; this.vol = 0.8; this.musicVol = 0.5;
    this.chase = false; this.musicNodes = null; this.listener = null;
    this.ambT = 0;
    this.voice = true;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain(); this.sfx.connect(this.master);
    this.music = this.ctx.createGain(); this.music.gain.value = this.musicVol * 0.5; this.music.connect(this.master);
    this.amb = this.ctx.createGain(); this.amb.gain.value = 0.35; this.amb.connect(this.master);
    // noise buffer
    const len = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.startAmbience();
    this.startMusic();
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  setMusic(v) { this.musicVol = v; if (this.music) this.music.gain.value = v * 0.5; }
  get t() { return this.ctx ? this.ctx.currentTime : 0; }

  // ---- primitives
  osc(type, f0, f1, dur, vol = 0.3, dest, delay = 0, curve = 'exp') {
    if (!this.ctx) return;
    const t = this.t + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) curve === 'exp' ? o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur) : o.frequency.linearRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfx);
    o.start(t); o.stop(t + dur + 0.05);
    return { o, g };
  }
  burst(dur, vol, freq, q = 1, type = 'bandpass', dest, delay = 0, f1) {
    if (!this.ctx) return;
    const t = this.t + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfx);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  vib(type, f, dur, vol, rate, depth, delay = 0, f1) {
    if (!this.ctx) return;
    const t = this.t + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), l = this.ctx.createOscillator(), lg = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    l.frequency.value = rate; lg.gain.value = depth; l.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.05); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfx);
    o.start(t); l.start(t); o.stop(t + dur + 0.05); l.stop(t + dur + 0.05);
  }

  // ---- game sounds
  footstep(mat, size = 1) {
    const f = { grass: 900, sand: 1400, stone: 600, wood: 450, metal: 2200, ice: 3000, bark: 500 }[mat] || 800;
    this.burst(0.08 + size * 0.03, 0.08 * Math.min(2, size), f / Math.sqrt(size), 2);
    if (size > 1.5) this.osc('sine', 70, 40, 0.18, 0.25);
  }
  tap(mat, size = 1) {
    const f = { grass: 700, stone: 500, wood: 380, metal: 1800, ice: 2600, bark: 420, glass: 2400 }[mat] || 600;
    this.burst(0.06, 0.12, f, 3);
    this.osc('sine', f / 4, f / 8, 0.06, 0.06);
  }
  splash() { this.burst(0.4, 0.2, 1200, 0.8, 'lowpass', null, 0, 300); }
  gunShot() {
    this.osc('sawtooth', 1800, 120, 0.35, 0.18);
    this.osc('square', 900, 1800, 0.12, 0.08);
    this.osc('sine', 3000, 400, 0.25, 0.08, null, 0.02);
    this.burst(0.15, 0.1, 4000, 1, 'highpass');
  }
  gunEmpty() { this.osc('square', 220, 180, 0.08, 0.1); }
  reload() { [0, 0.15, 0.3].forEach((d, i) => this.osc('triangle', 400 + i * 200, 600 + i * 300, 0.1, 0.12, null, d)); this.burst(0.1, 0.08, 2500, 2, 'bandpass', null, 0.45); }
  scan() { this.osc('sine', 1200, 1600, 0.06, 0.04); }
  transform() {
    [0, 0.07, 0.14, 0.21, 0.28].forEach((d, i) => this.osc('triangle', 440 * Math.pow(1.26, i), 440 * Math.pow(1.26, i) * 1.5, 0.15, 0.12, null, d));
    this.burst(0.7, 0.15, 800, 0.7, 'bandpass', null, 0, 6000);
    this.osc('sine', 120, 60, 0.6, 0.2);
  }
  pickup() { [0, 0.06, 0.12].forEach((d, i) => this.osc('square', 660 * (1 + i * 0.5), 660 * (1 + i * 0.5), 0.1, 0.07, null, d)); }
  golden() { [0, 0.08, 0.16, 0.24, 0.32].forEach((d, i) => this.osc('triangle', 523 * Math.pow(1.122, i * 2), 523 * Math.pow(1.122, i * 2), 0.2, 0.12, null, d)); }
  throwSnd() { this.burst(0.25, 0.1, 800, 1, 'bandpass', null, 0, 2500); }
  alert() { this.osc('square', 880, 880, 0.12, 0.12); this.osc('square', 1320, 1320, 0.25, 0.12, null, 0.13); }
  suspicious() { this.osc('triangle', 500, 700, 0.15, 0.08); }
  caught() { [0, 0.2, 0.4, 0.6].forEach((d, i) => this.osc('sawtooth', 392 / Math.pow(1.12, i), 392 / Math.pow(1.12, i + 1), 0.3, 0.12, null, d)); }
  victory() { const n = [523, 659, 784, 1047, 784, 1047]; n.forEach((f, i) => this.osc('square', f, f, 0.2, 0.1, null, i * 0.13)); n.forEach((f, i) => this.osc('triangle', f / 2, f / 2, 0.25, 0.1, null, i * 0.13)); }
  defeat() { [392, 370, 349, 330].forEach((f, i) => this.osc('sawtooth', f, f * 0.97, 0.45, 0.1, null, i * 0.35)); this.osc('sine', 110, 55, 1.6, 0.2, null, 1.2); }
  achievement() { [784, 988, 1175, 1568].forEach((f, i) => this.osc('triangle', f, f, 0.18, 0.1, null, i * 0.08)); }
  click() { this.osc('sine', 900, 700, 0.05, 0.06); }
  bounce() { this.osc('sine', 200, 500, 0.15, 0.12); }

  animal(kind, vol = 1) {
    const v = vol;
    switch (kind) {
      case 'lion': this.burst(1.3, 0.5 * v, 180, 0.6, 'lowpass', null, 0, 90); this.vib('sawtooth', 110, 1.2, 0.25 * v, 18, 18, 0, 70); break;
      case 'elephant': this.vib('sawtooth', 380, 0.9, 0.2 * v, 7, 30, 0, 520); this.vib('square', 760, 0.8, 0.06 * v, 7, 40, 0.05, 900); break;
      case 'monkey': case 'goldmonkey': [0, 0.18, 0.36].forEach(d => this.osc('sine', 500, 1100, 0.14, 0.2 * v, null, d)); this.osc('square', 900, 1400, 0.1, 0.05 * v, null, 0.5); break;
      case 'gorilla': for (let i = 0; i < 8; i++) { this.osc('sine', 90, 60, 0.08, 0.4 * v, null, i * 0.11); this.burst(0.06, 0.15 * v, 300, 1, 'lowpass', null, i * 0.11); } this.vib('sawtooth', 120, 0.6, 0.1 * v, 10, 10, 0.9); break;
      case 'zebra': this.vib('sawtooth', 600, 0.5, 0.12 * v, 25, 120, 0, 400); this.vib('sawtooth', 500, 0.4, 0.1 * v, 25, 100, 0.55, 300); break;
      case 'giraffe': this.vib('sine', 160, 0.8, 0.2 * v, 4, 10, 0, 140); break;
      case 'penguin': this.vib('sawtooth', 700, 0.3, 0.12 * v, 30, 200, 0, 500); this.vib('sawtooth', 900, 0.4, 0.12 * v, 30, 200, 0.35, 600); break;
      case 'flamingo': [0, 0.15].forEach(d => this.osc('square', 450, 380, 0.12, 0.1 * v, null, d)); break;
      case 'turtle': this.osc('sine', 200, 150, 0.2, 0.08 * v); break;
      case 'kangaroo': this.osc('sine', 300, 150, 0.15, 0.2 * v); this.burst(0.1, 0.1 * v, 200, 1, 'lowpass'); break;
      case 'panda': this.vib('triangle', 300, 0.4, 0.12 * v, 12, 40, 0, 250); break;
      case 'croc': case 'crocodile': this.burst(0.8, 0.3 * v, 120, 1.2, 'lowpass'); this.osc('square', 60, 50, 0.6, 0.08 * v); break;
      case 'hotdog': this.burst(0.5, 0.15 * v, 3000, 1, 'highpass'); this.osc('sine', 1000, 1500, 0.2, 0.08 * v, null, 0.1); break;
      default: this.osc('triangle', 300, 250, 0.2, 0.1 * v);
    }
  }

  // Owner speech: Web Speech API (if available) + a gibberish voice fallback
  say(text, mood = 'normal') {
    if (!this.ctx) return;
    const syl = Math.min(10, Math.ceil(text.length / 6));
    if (!(this.voice && window.speechSynthesis)) {
      for (let i = 0; i < syl; i++) this.osc('sawtooth', (mood === 'angry' ? 180 : 140) + Math.random() * 60, 120 + Math.random() * 40, 0.09, 0.05, null, i * 0.11);
      return;
    }
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.pitch = mood === 'angry' ? 0.6 : 0.8; u.rate = mood === 'angry' ? 1.25 : 1.05; u.volume = Math.min(1, this.vol * 1.1);
      speechSynthesis.speak(u);
    } catch (e) { /* ignore */ }
  }

  // ---- ambience (birds + wind + distant animals)
  startAmbience() {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
    const g = this.ctx.createGain(); g.gain.value = 0.05;
    s.connect(f); f.connect(g); g.connect(this.amb); s.start();
    this.windGain = g;
  }
  updateAmbience(dt, night, rain) {
    if (!this.ctx) return;
    this.windGain.gain.value = 0.04 + rain * 0.25;
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = 0.6 + Math.random() * 2.5;
      if (night > 0.5) { // crickets
        for (let i = 0; i < 6; i++) this.osc('sine', 4200 + Math.random() * 300, 4200, 0.03, 0.02, this.amb, i * 0.05);
      } else { // birds
        const base = 1800 + Math.random() * 1600, n = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < n; i++) this.osc('sine', base, base * (1.2 + Math.random() * 0.4), 0.08, 0.035, this.amb, i * 0.1);
      }
      if (Math.random() < 0.12) this.animal(['lion', 'elephant', 'monkey', 'zebra', 'penguin'][Math.floor(Math.random() * 5)], 0.15);
    }
  }

  // ---- procedural music: calm zoo groove, switches to chase music
  startMusic() {
    this.step = 0; this.nextNote = this.t + 0.1;
    const loop = () => {
      if (!this.ctx) return;
      while (this.nextNote < this.t + 0.2) { this.playStep(this.step, this.nextNote); this.step++; this.nextNote += this.chase ? 0.13 : 0.2; }
      this.musicTimer = setTimeout(loop, 50);
    };
    loop();
  }
  playStep(i, when) {
    const d = when - this.t;
    const ch = this.chase;
    const bar = Math.floor(i / 16) % 4;
    const st = i % 16;
    if (ch) {
      const bass = [55, 55, 65.4, 55, 73.4, 55, 65.4, 82.4][(i >> 1) % 8] * (bar === 3 ? 1.12 : 1);
      if (st % 2 === 0) this.osc('sawtooth', bass, bass, 0.12, 0.12, this.music, d);
      if (st % 4 === 0) { this.osc('sine', 130, 45, 0.12, 0.35, this.music, d); }
      if (st % 8 === 4) this.burstTo(0.1, 0.15, 2000, d);
      if (st % 2 === 1) this.burstTo(0.03, 0.05, 8000, d);
      if (st % 4 === 2) { const m = [440, 523, 587, 659][(i >> 2) % 4]; this.osc('square', m, m, 0.08, 0.04, this.music, d); }
    } else {
      const chords = [[262, 330, 392], [220, 262, 330], [175, 220, 262], [196, 247, 294]];
      const c = chords[bar];
      if (st === 0) c.forEach(f => this.osc('triangle', f, f, 2.8, 0.025, this.music, d));
      if (st % 4 === 0) this.osc('sine', c[0] / 2, c[0] / 2, 0.3, 0.08, this.music, d);
      const mel = [0, 2, 4, 2, 1, 0, 2, -1];
      if (st % 2 === 0 && Math.random() < 0.6) { const f = c[Math.abs(mel[(i >> 1) % 8]) % 3] * 2; this.osc('sine', f, f, 0.25, 0.03, this.music, d); }
      if (st % 4 === 2) this.burstTo(0.02, 0.02, 9000, d);
    }
  }
  burstTo(dur, vol, f, delay) { this.burst(dur, vol, f, 1, 'highpass', this.music, delay); }
  setChase(on) { this.chase = on; }
}
