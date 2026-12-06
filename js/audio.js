'use strict';
// WebAudio로 합성하는 임시 효과음 (명세: 효과음 일부). 첫 클릭 이후에만 재생 가능(웹 제약).
const SFX = {
  ctx: null, master: null, noiseBuf: null, hiss: null, muted: false,

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(comp); comp.connect(c.destination);
    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  },
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
  },

  _noise({ dur = 0.2, type = 'bandpass', f = 1000, f2 = 0, q = 1, vol = 0.4, a = 0.005, delay = 0 } = {}) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + delay;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  },
  _tone({ f = 440, f2 = 0, dur = 0.2, type = 'sine', vol = 0.3, a = 0.005, delay = 0 } = {}) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  },

  // ── 플레이어
  slash(step) {
    if (step === 3) {
      this._noise({ dur: 0.32, f: 500, f2: 2600, q: 0.9, vol: 0.5, a: 0.02 });
      this._tone({ f: 180, f2: 90, dur: 0.25, type: 'triangle', vol: 0.12 });
    } else {
      this._noise({ dur: 0.18, f: step === 1 ? 900 : 1300, f2: step === 1 ? 3800 : 4600, q: 1.2, vol: 0.38, a: 0.01 });
    }
  },
  hit(heavy) {
    this._tone({ f: heavy ? 150 : 190, f2: 45, dur: heavy ? 0.22 : 0.12, type: 'sine', vol: heavy ? 0.8 : 0.6 });
    this._noise({ dur: 0.06, type: 'highpass', f: 2500, vol: 0.35, a: 0.002 });
    this._tone({ f: 1500, f2: 1100, dur: 0.1, type: 'triangle', vol: 0.08 });
  },
  execute() {
    this._tone({ f: 120, f2: 30, dur: 0.45, type: 'sine', vol: 0.9 });
    this._noise({ dur: 0.35, f: 1800, f2: 300, q: 0.8, vol: 0.45 });
    this._tone({ f: 2200, f2: 1400, dur: 0.3, type: 'triangle', vol: 0.1, delay: 0.02 });
  },
  sprayStart() {
    const c = this.ctx; if (!c || this.hiss) return;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 0.55;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.2, c.currentTime + 0.08);
    src.connect(bp); bp.connect(g); g.connect(this.master);
    src.start();
    this.hiss = { src, g };
    this._tone({ f: 90, f2: 60, dur: 0.12, type: 'triangle', vol: 0.15 });
  },
  sprayStop() {
    if (!this.hiss || !this.ctx) return;
    const { src, g } = this.hiss, t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    src.stop(t + 0.2);
    this.hiss = null;
  },
  sputter() {
    for (let i = 0; i < 3; i++) this._noise({ dur: 0.05, f: 700 + i * 300, q: 2, vol: 0.25, delay: i * 0.07 });
  },
  steamReady() {
    this._tone({ f: 880, dur: 0.12, type: 'triangle', vol: 0.12 });
    this._tone({ f: 1320, dur: 0.18, type: 'triangle', vol: 0.1, delay: 0.08 });
  },
  modeSwitch(mode) {
    this._tone({ f: mode === 'scythe' ? 320 : 200, f2: mode === 'scythe' ? 640 : 120, dur: 0.08, type: 'square', vol: 0.08 });
    this._noise({ dur: 0.05, type: 'highpass', f: 3000, vol: 0.3, a: 0.002 });
    this._noise({ dur: 0.25, f: 2000, f2: 4000, q: 0.6, vol: 0.15, delay: 0.03 });
    if (mode === 'scythe') this._tone({ f: 2400, f2: 1800, dur: 0.35, type: 'triangle', vol: 0.06, delay: 0.05 });
  },
  select() { this._tone({ f: 660, f2: 990, dur: 0.07, type: 'triangle', vol: 0.08 }); },   // 타이틀 맵 선택
  jump() { this._noise({ dur: 0.1, f: 600, f2: 1400, q: 1, vol: 0.12 }); },
  doubleJump() { this._noise({ dur: 0.22, f: 1600, f2: 3200, q: 0.7, vol: 0.25 }); },
  land() { this._noise({ dur: 0.08, type: 'lowpass', f: 500, vol: 0.25 }); },
  dash() { this._noise({ dur: 0.2, f: 1200, f2: 300, q: 0.7, vol: 0.3 }); },
  hurt() {
    this._tone({ f: 220, f2: 70, dur: 0.2, type: 'sawtooth', vol: 0.2 });
    this._noise({ dur: 0.12, type: 'lowpass', f: 900, vol: 0.4 });
  },
  die() {
    this._tone({ f: 160, f2: 40, dur: 0.9, type: 'sawtooth', vol: 0.2 });
    this._noise({ dur: 0.8, type: 'lowpass', f: 600, f2: 100, vol: 0.4 });
  },

  // ── 환경·적
  explosion() {
    this._noise({ dur: 1.1, type: 'lowpass', f: 1400, f2: 90, vol: 1.0, a: 0.004 });
    this._tone({ f: 85, f2: 28, dur: 0.8, type: 'sine', vol: 0.9 });
    this._noise({ dur: 0.6, f: 3000, f2: 800, q: 0.5, vol: 0.25, delay: 0.05 });
  },
  ignite() { this._noise({ dur: 0.35, f: 300, f2: 1400, q: 0.6, vol: 0.35, a: 0.03 }); },
  crackle() { this._noise({ dur: 0.04, type: 'highpass', f: 3500, vol: 0.12, a: 0.002 }); },
  torchRelight() { this._noise({ dur: 0.3, f: 400, f2: 900, q: 0.8, vol: 0.12, a: 0.05 }); },
  alert() {
    this._tone({ f: 740, dur: 0.07, type: 'square', vol: 0.09 });
    this._tone({ f: 1110, dur: 0.12, type: 'square', vol: 0.09, delay: 0.07 });
  },
  suspicious() { this._tone({ f: 500, f2: 700, dur: 0.18, type: 'triangle', vol: 0.12 }); },
  thrust() { this._noise({ dur: 0.12, f: 2500, f2: 5000, q: 1.5, vol: 0.2 }); },
  windup() { this._tone({ f: 1800, f2: 2400, dur: 0.06, type: 'triangle', vol: 0.05 }); },
  enemyDie() {
    this._noise({ dur: 0.5, f: 1800, f2: 5000, q: 0.5, vol: 0.25, delay: 0.05 });
    this._tone({ f: 260, f2: 55, dur: 0.3, type: 'triangle', vol: 0.2 });
  },
  cough() { this._noise({ dur: 0.07, f: 500, q: 3, vol: 0.06 }); },

  // ── 잠입·탈출 (맵 4)
  hackHit() {   // 낫으로 핵심 부품을 내리치는 쇳소리
    this._tone({ f: 940, f2: 620, dur: 0.12, type: 'square', vol: 0.05 });
    this._noise({ dur: 0.07, type: 'highpass', f: 3200, vol: 0.28, a: 0.002 });
    this._tone({ f: 2500, f2: 1900, dur: 0.3, type: 'triangle', vol: 0.05 });
  },
  coreBreak() {
    this._noise({ dur: 0.6, type: 'highpass', f: 2400, f2: 900, vol: 0.5, a: 0.003 });
    this._tone({ f: 1600, f2: 180, dur: 0.7, type: 'triangle', vol: 0.16 });
    this._tone({ f: 70, f2: 30, dur: 1.0, type: 'sine', vol: 0.9 });
  },
  alarm() {     // 증기 기적: 어긋난 두 음이 길게
    this._tone({ f: 520, f2: 548, dur: 1.15, type: 'sawtooth', vol: 0.06, a: 0.14 });
    this._tone({ f: 782, f2: 812, dur: 1.15, type: 'sawtooth', vol: 0.045, a: 0.14 });
    this._noise({ dur: 1.1, f: 2700, q: 2, vol: 0.1, a: 0.12 });
  },
  gong() {
    this._tone({ f: 110, f2: 104, dur: 2.2, type: 'sine', vol: 0.32 });
    this._tone({ f: 233, f2: 226, dur: 1.6, type: 'sine', vol: 0.1 });
    this._noise({ dur: 0.25, type: 'lowpass', f: 600, vol: 0.2 });
  },
  ventOpen() {
    this._noise({ dur: 1.6, type: 'lowpass', f: 300, f2: 1800, vol: 0.5, a: 0.3 });
    this._noise({ dur: 1.2, f: 3000, q: 0.7, vol: 0.18, delay: 0.2 });
    this._tone({ f: 90, f2: 60, dur: 0.5, type: 'triangle', vol: 0.2 });
  },
  timerStart() {  // 해시계가 올라올 때 낮은 종
    this._tone({ f: 196, dur: 2.4, type: 'sine', vol: 0.3 });
    this._tone({ f: 392, dur: 1.8, type: 'triangle', vol: 0.07 });
    this._tone({ f: 588, dur: 1.2, type: 'sine', vol: 0.05 });
  },
  // 해시계 초침: 1초마다 '똑·딱' (alt로 높낮이를 번갈아). 경고 구간은 높고 크게
  tick(warn, alt) {
    this._tone({ f: warn ? (alt ? 1560 : 1760) : alt ? 900 : 1180, dur: 0.045, type: 'square', vol: warn ? 0.07 : 0.024 });
    this._noise({ dur: 0.02, type: 'highpass', f: 4200, vol: warn ? 0.08 : 0.04, a: 0.001 });
  },
  lift(up) {    // 증기 승강판: 피스톤 김 + 쇠 소리
    this._noise({ dur: 0.5, f: up ? 1400 : 900, f2: up ? 2400 : 500, q: 0.7, vol: 0.12, a: 0.02 });
    this._tone({ f: 220, f2: 180, dur: 0.12, type: 'square', vol: 0.03 });
  },
  hide(out) { this._noise({ dur: 0.16, f: out ? 1700 : 1200, q: 0.8, vol: 0.12 }); },
  steamWarn() { for (let i = 0; i < 3; i++) this._noise({ dur: 0.06, f: 1800, q: 3, vol: 0.08, delay: i * 0.1 }); },
  steamJet() { this._noise({ dur: 0.85, f: 3200, f2: 2200, q: 0.6, vol: 0.26, a: 0.03 }); },
  creak() { this._tone({ f: 190, f2: 130, dur: 0.32, type: 'sawtooth', vol: 0.05 }); },
  crumble() {
    this._noise({ dur: 0.5, type: 'lowpass', f: 900, f2: 200, vol: 0.4 });
    this._tone({ f: 140, f2: 60, dur: 0.35, type: 'triangle', vol: 0.15 });
  },
  escape() { [523, 659, 784, 1047].forEach((f, i) => this._tone({ f, dur: 1.3, type: 'triangle', vol: 0.08, delay: i * 0.09 })); },
};
