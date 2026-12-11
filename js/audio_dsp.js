'use strict';
// ─────────────────────────────────────────────────────────────
// 소리 굽기 (DSP): WebAudio 없이 숫자 배열로 소리 하나를 만든다. js/audio.js가 처음 쓸 때 한 번 구워
// AudioBuffer로 들고 있다가 다시 쓴다 (같은 이름 · 같은 변형은 다시 굽지 않는다).
//   국악기  가야금(줄 뜯기 물리 합성 + 농현) · 태평소(겹리드 배음 합성) · 장구(궁편 쿵 · 채편 덕) · 북 · 대고 · 징 · 쇠
//   기계    기어 톱니 · 피스톤 김 · 쇠판 울림 · 증기 · 기적
//   낫      쇠날 공명 '챙' · 칼바람 · 적중 (살 · 쇠)
// 모든 굽기 함수는 { sr, ch: [L, R?] } (Float32Array)를 돌려준다. seed가 같으면 같은 소리가 나온다.
// 바깥(게임 · DOM)에 기대지 않는 함수 하나라서, js/audio.js가 이 소스를 그대로 Web Worker에 옮겨 다른 스레드에서도 굽는다.
// ─────────────────────────────────────────────────────────────
function DSP_MODULE() {
  const SR = 44100, TAU = Math.PI * 2;

  // 씨앗 난수 (mulberry32)
  const rng = (seed) => {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const len = (sec, sr = SR) => Math.max(1, Math.round(sec * sr));
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const sm = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
  const arr = (sec, sr = SR) => new Float32Array(len(sec, sr));
  const noise = (n, r) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = r() * 2 - 1; return a; };

  // ── 필터 (RBJ 쌍2차). f가 함수면 시간(초)에 따라 32샘플마다 바뀐다 ──
  function coef(type, f, q, db, sr) {
    const w = TAU * Math.min(Math.max(f, 10), sr * 0.45) / sr, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q), A = Math.pow(10, db / 40);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
    else { b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; }   // pk: 봉우리
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  }
  function filt(x, type, f, q = 0.707, db = 0, sr = SR) {
    const dyn = typeof f === 'function';
    let c = coef(type, dyn ? f(0) : f, q, db, sr);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let n = 0; n < x.length; n++) {
      if (dyn && (n & 31) === 0) c = coef(type, f(n / sr), q, db, sr);
      const x0 = x[n], y0 = c[0] * x0 + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2;
      x2 = x1; x1 = x0; y2 = y1; y1 = y0;
      x[n] = y0;
    }
    return x;
  }

  // ── 포락선 ──
  // att초 동안 올라가고 (hold초 버틴 뒤) t60초에 1/1000로 줄어든다
  function shape(x, att, t60, sr = SR, hold = 0) {
    const ka = Math.max(1, att * sr), kd = Math.pow(0.001, 1 / Math.max(1, t60 * sr)), kh = ka + hold * sr;
    let g = 1;
    for (let n = 0; n < x.length; n++) {
      if (n > kh) g *= kd;
      x[n] *= (n < ka ? n / ka : 1) * g;
    }
    return x;
  }
  function fadeOut(x, sec, sr = SR) {
    const k = Math.min(x.length, len(sec, sr)), n0 = x.length - k;
    for (let i = 0; i < k; i++) x[n0 + i] *= 1 - sm(i / k);
    return x;
  }
  function peak(chs) { let p = 0; for (const x of chs) for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > p) p = v; } return p; }
  function norm(chs, to = 0.9) {
    const p = peak(chs);
    if (p > 0) for (const x of chs) for (let i = 0; i < x.length; i++) x[i] *= to / p;
    return chs;
  }
  const add = (dst, src, g = 1, at = 0) => { for (let i = 0; i < src.length && i + at < dst.length; i++) dst[i + at] += src[i] * g; return dst; };
  const out = (chs, sr = SR) => ({ sr, ch: chs });

  // ── 감쇠하는 사인 하나 (복소 회전): f Hz · amp · t60초 · att(서서히 피어오르는 시간) · glide(t → 주파수 배율) ──
  function mode(o, f, amp, t60, { att = 0, glide = null, ph = 0, start = 0, sr = SR } = {}) {
    if (f >= sr * 0.45 || amp <= 0) return o;
    const r = Math.pow(0.001, 1 / Math.max(1, t60 * sr)), n0 = Math.round(start * sr), ka = att * sr;
    let w = TAU * f / sr, c = Math.cos(w), s = Math.sin(w), re = Math.cos(ph), im = Math.sin(ph), g = amp;
    // 피어오름 1 - e^(-k/ka)를 곱셈 되풀이로 (샘플마다 exp를 부르지 않는다)
    const kea = ka > 0 ? Math.exp(-1 / ka) : 0, gmin = amp * 1e-4;
    let ea = ka > 0 ? 1 : 0;
    for (let n = n0; n < o.length; n++) {
      const k = n - n0;
      if (glide && (k & 63) === 0) { w = TAU * f * glide(k / sr) / sr; c = Math.cos(w); s = Math.sin(w); }
      if ((k & 4095) === 4095) { const m = Math.hypot(re, im); re /= m; im /= m; }
      const nr = re * c - im * s; im = re * s + im * c; re = nr;
      g *= r;
      if (g < gmin && k > ka) break;
      o[n] += im * g * (1 - ea);
      ea *= kea;
    }
    return o;
  }
  // 짧은 잡음 덩어리: 필터 종류 · 주파수(함수 가능) · Q · 어택 · t60
  function burst(n, r, type, f, q, att, t60, sr = SR) {
    const x = noise(n, r);
    filt(x, type, f, q, 0, sr);
    return shape(x, att, t60, sr);
  }

  // ─────────────────────────────────────────────────────────
  // 가야금: 줄 뜯기 물리 합성 (Karplus-Strong) + 농현(왼손으로 줄을 눌러 음을 떨고 · 밀고 · 꺾는 주법)
  // orn  plain 그냥 · vib 깊게 떠는 소리 · fall 밀었다가 꺾어 내림(2반음) · scoop 밀어 올림(2반음) · mute 짧게 막은 소리
  // ─────────────────────────────────────────────────────────
  const ORN = {
    plain: () => 0,
    mute: () => 0,
    vib: (t) => { if (t < 0.2) return 0; const u = t - 0.2; return 62 * Math.min(1, u / 0.45) * 0.5 * (1 - Math.cos(TAU * 4.2 * u)); },
    fall: (t) => t < 0.15 ? 0 : t < 0.23 ? 50 * (t - 0.15) / 0.08 : 50 - 250 * sm((t - 0.23) / 0.24),
    scoop: (t) => t < 0.13 ? 0 : 200 * sm((t - 0.13) / 0.16),
    shake: (t) => 30 * 0.5 * (1 - Math.cos(TAU * 6.5 * t)),
  };
  function gayageum(midi, orn = 'plain', seed = 1, sr = SR) {
    const r = rng(seed), f0 = mtof(midi), mute = orn === 'mute';
    const dur = mute ? 0.55 : orn === 'vib' ? 2.5 : midi < 55 ? 2.1 : 1.7;
    const N = len(dur, sr), y = new Float32Array(N);
    const T60 = mute ? 0.3 : Math.max(1.2, 3.1 - (midi - 40) * 0.045);   // 낮은 줄일수록 길게 운다
    const g = Math.pow(10, -3 / (f0 * T60));
    const bend = ORN[orn] || ORN.plain;
    // 들뜸: 한 주기 길이의 잡음을 손가락으로 뜯듯 부드럽게 (한 극 저역 통과) · 뜯는 자리(줄의 17%) 빗살 · 직류 제거
    const P = Math.max(4, Math.round(sr / f0)), exc = new Float32Array(P);
    let lp = 0;
    for (let i = 0; i < P; i++) { lp += 0.42 * ((r() * 2 - 1) - lp); exc[i] = lp; }
    const pp = Math.max(1, Math.round(P * 0.17));
    for (let i = P - 1; i >= pp; i--) exc[i] -= 0.85 * exc[i - pp];
    let m = 0; for (let i = 0; i < P; i++) m += exc[i]; m /= P;
    for (let i = 0; i < P; i++) exc[i] -= m;
    const read = (p) => { const i = p | 0, fr = p - i; return y[i] * (1 - fr) + y[i + 1] * fr; };
    let L = sr / f0 - 0.5;
    for (let n = 0; n < N; n++) {
      if ((n & 7) === 0) L = sr / (f0 * Math.pow(2, bend(n / sr) / 1200)) - 0.5;   // 농현 음높이는 8샘플마다
      const p = n - L;
      y[n] = (n < P ? exc[n] : 0) + (p >= 1 ? g * 0.5 * (read(p) + read(p - 1)) : 0);
    }
    // 오동나무 울림통: 낮은 공명 둘을 섞고, 높은 쇳기를 깎는다
    const b1 = filt(y.slice(), 'bp', 235, 1.3, 0, sr), b2 = filt(y.slice(), 'bp', 510, 1.8, 0, sr);
    for (let n = 0; n < N; n++) y[n] = y[n] * 0.8 + b1[n] * 0.85 + b2[n] * 0.45;
    filt(y, 'lp', 5000, 0.6, 0, sr);
    filt(y, 'hp', 55, 0.7, 0, sr);
    // 손가락이 줄을 튕기는 짧은 소리
    add(y, burst(len(0.012, sr), r, 'bp', 1900, 0.9, 0.0005, 0.006, sr), 0.18);
    fadeOut(y, 0.2, sr);
    return out(norm([y], 0.9), sr);
  }

  // ─────────────────────────────────────────────────────────
  // 태평소: 겹리드의 거친 배음 (콧소리 같은 1.1 kHz · 2.6 kHz 봉우리) · 숨소리 · 음마다 아래에서 꺾어 올라붙는 어택 ·
  // 길게 끄는 음은 떨고 (vib), 끝을 꺾어 내린다 (fall). notes: [[midi, 초, { scoop, vib, fall, acc }], ...] — 이어 부는 한 가락
  // ─────────────────────────────────────────────────────────
  const reedTables = new Map();
  function reedTable(midi) {
    if (reedTables.has(midi)) return reedTables.get(midi);
    const f0 = mtof(midi), T = 2048, tb = new Float32Array(T);
    const form = (f) => {
      const l = Math.log2(f);
      const v = 0.22 + Math.exp(-Math.pow(l - Math.log2(1150), 2) / 0.16) + 0.75 * Math.exp(-Math.pow(l - Math.log2(2600), 2) / 0.1) + 0.35 * Math.exp(-Math.pow(l - Math.log2(3900), 2) / 0.08);
      return v * (f < 520 ? f / 520 : 1) * (f > 6500 ? Math.max(0, 1 - (f - 6500) / 2500) : 1);
    };
    for (let h = 1; h * f0 < 9000; h++) {
      const a = form(h * f0) / Math.pow(h, 0.35);
      for (let i = 0; i < T; i++) tb[i] += a * Math.sin(TAU * h * i / T);
    }
    let p = 0; for (let i = 0; i < T; i++) p = Math.max(p, Math.abs(tb[i]));
    for (let i = 0; i < T; i++) tb[i] /= p;
    reedTables.set(midi, tb);
    return tb;
  }
  function taepyeongso(notes, seed = 1, sr = SR) {
    const r = rng(seed);
    const total = notes.reduce((a, n) => a + n[1], 0) + 0.3;
    const N = len(total, sr), y = new Float32Array(N);
    const nz = filt(noise(N, r), 'bp', 2500, 0.8, 0, sr);
    let ph = 0, jit = 0, jitT = 0, amp = 0, t0 = 0;
    const ends = []; for (const n of notes) { t0 += n[1]; ends.push(t0); }
    let ni = 0, start = 0, f = mtof(notes[0][0]), target = 0, rel = false, tb = reedTable(notes[0][0]);
    const a0 = len(0.03, sr);
    for (let n = 0; n < N; n++) {
      if ((n & 15) === 0) {   // 음높이 · 세기는 16샘플마다 (0.4 ms)
        const t = n / sr;
        while (ni < notes.length - 1 && t >= ends[ni]) { start = ends[ni]; ni++; }
        const [m, d, o = {}] = notes[ni], u = t - start, last = ni === notes.length - 1;
        rel = last && t > ends[ni];
        // 음높이 (반음 단위의 소수): 아래에서 꺾어 올라붙고 · 떨고 · 끝에서 꺾어 내린다
        let c = 0;
        if (o.scoop !== 0) c -= (o.scoop ? 1.0 : 0.55) * Math.exp(-u / (o.scoop ? 0.07 : 0.035));
        if (o.vib && u > 0.22) c += 0.28 * Math.min(1, (u - 0.22) / 0.35) * Math.sin(TAU * 5.8 * (u - 0.22));
        if (o.fall && u > d - 0.2) c -= 1.6 * sm((u - (d - 0.2)) / 0.2);
        if ((n & 255) === 0) { jitT = (r() - 0.5) * 0.12; }
        jit += (jitT - jit) * 0.0127;
        f = mtof(m + c + jit);
        tb = reedTable(m);
        // 세기: 음이 바뀔 때마다 살짝 숨을 끊었다가 (혀치기) 다시 밀어낸다
        const tongue = 1 - 0.35 * Math.exp(-u / 0.03) * (ni > 0 ? 1 : 0);
        target = rel ? 0 : (o.acc ? 1 : 0.86) * tongue * (1 + 0.04 * Math.sin(TAU * 2.3 * t));
      }
      amp += (target - amp) * (rel ? 0.0012 : n < a0 ? 0.006 : 0.004);
      ph += f / sr * 2048;
      if (ph >= 2048) ph -= 2048;
      const i = ph | 0, fr = ph - i, v = tb[i] * (1 - fr) + tb[(i + 1) & 2047] * fr;
      y[n] = Math.tanh(1.7 * (v * amp + nz[n] * 0.35 * amp)) / Math.tanh(1.7);
    }
    filt(y, 'pk', 1200, 1.1, 4, sr);
    filt(y, 'lp', 7000, 0.7, 0, sr);
    filt(y, 'hp', 220, 0.7, 0, sr);
    fadeOut(y, 0.08, sr);
    return out(norm([y], 0.85), sr);
  }

  // ─────────────────────────────────────────────────────────
  // 북 · 장구 · 대고: 막의 울림 (원형 막의 모드 비 1 · 1.59 · 2.14 · 2.30 · 2.65 · 2.92) + 채 · 손이 닿는 소리
  // ─────────────────────────────────────────────────────────
  const MEMB = [1, 1.59, 2.14, 2.3, 2.65, 2.92];
  function membrane(o, f0, amps, t60s, { drop = 0.3, dropT = 0.03, sr = SR, r }) {
    const glide = (t) => 1 + drop * Math.exp(-t / dropT);
    for (let i = 0; i < MEMB.length; i++) mode(o, f0 * MEMB[i] * (1 + (r() - 0.5) * 0.01), amps[i] || 0, t60s[i] || 0.1, { glide, ph: r() * TAU, sr });
    return o;
  }
  const DRUM = {
    // 장구 궁편 '쿵': 둥글게 낮은 울림
    kung(seed, sr = SR) {
      const r = rng(seed), y = arr(0.7, sr);
      membrane(y, 102 * (1 + (r() - 0.5) * 0.03), [1, 0.45, 0.3, 0.16, 0.12, 0.08], [0.5, 0.28, 0.2, 0.16, 0.13, 0.11], { drop: 0.35, dropT: 0.025, sr, r });
      add(y, burst(len(0.03, sr), r, 'lp', 900, 0.7, 0.002, 0.018, sr), 0.6);
      filt(y, 'lp', 3000, 0.7, 0, sr);
      fadeOut(y, 0.12, sr);
      return out(norm([y], 0.9), sr);
    },
    // 장구 채편 '덕': 가는 대나무 채가 얇은 가죽을 치는 날카로운 소리
    deok(seed, sr = SR) {
      const r = rng(seed), y = arr(0.32, sr);
      membrane(y, 318 * (1 + (r() - 0.5) * 0.04), [0.7, 0.45, 0.35, 0.25, 0.2, 0.15], [0.15, 0.1, 0.08, 0.07, 0.06, 0.05], { drop: 0.12, dropT: 0.01, sr, r });
      add(y, burst(len(0.02, sr), r, 'bp', 3200, 1.3, 0.0003, 0.008, sr), 1.0);
      add(y, burst(len(0.05, sr), r, 'bp', 1150, 3, 0.0005, 0.03, sr), 0.6);
      filt(y, 'lp', 8000, 0.7, 0, sr);
      fadeOut(y, 0.06, sr);
      return out(norm([y], 0.9), sr);
    },
    // 소리북 가운데: 묵직한 '둥'
    buk(seed, sr = SR) {
      const r = rng(seed), y = arr(1.2, sr);
      membrane(y, 74 * (1 + (r() - 0.5) * 0.03), [1, 0.5, 0.35, 0.22, 0.15, 0.1], [0.8, 0.42, 0.3, 0.22, 0.16, 0.13], { drop: 0.28, dropT: 0.04, sr, r });
      add(y, burst(len(0.04, sr), r, 'lp', 1500, 0.7, 0.001, 0.02, sr), 0.5);
      add(y, burst(len(0.01, sr), r, 'hp', 3000, 0.7, 0.0003, 0.004, sr), 0.15);
      filt(y, 'lp', 4000, 0.7, 0, sr);
      fadeOut(y, 0.2, sr);
      return out(norm([y], 0.9), sr);
    },
    // 북 테 '딱': 나무 북통을 치는 마른 소리
    bukRim(seed, sr = SR) {
      const r = rng(seed), y = arr(0.25, sr);
      for (const [f, a, t] of [[1850, 0.8, 0.05], [2620, 0.5, 0.035], [4100, 0.25, 0.02], [190, 0.35, 0.11]]) mode(y, f * (1 + (r() - 0.5) * 0.04), a, t, { ph: r() * TAU, sr });
      add(y, burst(len(0.01, sr), r, 'bp', 3500, 1, 0.0002, 0.004, sr), 0.7);
      fadeOut(y, 0.05, sr);
      return out(norm([y], 0.85), sr);
    },
    // 대고 (큰 북): 땅을 울리는 낮은 '둥'
    dae(seed, sr = SR) {
      const r = rng(seed), y = arr(2.2, sr);
      membrane(y, 49 * (1 + (r() - 0.5) * 0.03), [1, 0.5, 0.32, 0.2, 0.14, 0.1], [1.5, 0.8, 0.5, 0.35, 0.28, 0.2], { drop: 0.22, dropT: 0.06, sr, r });
      add(y, burst(len(0.06, sr), r, 'lp', 420, 0.7, 0.002, 0.04, sr), 0.6);
      filt(y, 'lp', 2400, 0.7, 0, sr);
      fadeOut(y, 0.4, sr);
      return out(norm([y], 0.95), sr);
    },
  };

  // ─────────────────────────────────────────────────────────
  // 징: 큰 놋쇠 징을 솜 방망이로 친다. 배음이 어긋나 있고(비배음), 둘씩 짝지어 맥놀이 치며,
  // 가운데 배음 몇이 뒤늦게 피어올라 '웅~' 부풀고, 바탕음이 살짝 올라간다. 좌우를 따로 구워 넓게
  // ─────────────────────────────────────────────────────────
  const JING = [
    // 비 · 세기 · t60 · 피어오르는 시간
    [1.0, 1.0, 7, 0.004], [1.004, 0.6, 7, 0.004], [1.52, 0.55, 5, 0.12], [1.527, 0.35, 5, 0.14], [2.03, 0.32, 4, 0.25],
    [2.48, 0.42, 3.5, 0.18], [2.492, 0.28, 3.5, 0.2], [2.97, 0.28, 3, 0.3], [3.55, 0.24, 2.5, 0.2], [4.13, 0.19, 2, 0.15],
    [4.8, 0.14, 1.6, 0.1], [5.43, 0.11, 1.3, 0.08], [6.2, 0.07, 1, 0.05], [7.1, 0.05, 0.8, 0.03],
  ];
  function jing(seed, f0 = 96, dur = 6, damp = 1, sr = SR) {
    const r = rng(seed), chs = [arr(dur, sr), arr(dur, sr)];
    const glide = (t) => 1 + 0.013 * (1 - Math.exp(-t / 0.7));
    for (const y of chs) {
      for (const [k, a, t60, att] of JING) mode(y, f0 * k * (1 + (r() - 0.5) * 0.004), a, t60 * damp, { att, glide: k < 1.6 ? glide : null, ph: r() * TAU, sr });
      add(y, burst(len(0.05, sr), r, 'lp', 320, 0.7, 0.004, 0.03, sr), 0.5);
      mode(y, 58, 0.3, 0.18, { sr });
      fadeOut(y, Math.min(1.2, dur * 0.25), sr);
    }
    return out(norm(chs, 0.9), sr);
  }

  // ── 쇠붙이 ──
  // 자유로운 쇠막대(낫날) 배음 1 · 2.756 · 5.404 · 8.933 · 얇은 쇠판 배음
  const BAR = [1, 2.756, 5.404, 8.933];
  const PLATE = [1, 1.58, 2.31, 2.69, 3.42, 4.06, 4.9, 5.6, 6.3, 7.2];
  function plate(o, f, amp, t60, r, sr = SR) {
    PLATE.forEach((k, i) => mode(o, f * k * (1 + (r() - 0.5) * 0.05), amp * Math.pow(0.78, i) * (0.6 + r() * 0.6), t60 * Math.pow(0.82, i), { ph: r() * TAU, sr }));
    return o;
  }
  // 낫날이 우는 '챙': 좌우의 배음이 1.5~4 Hz 어긋나 반짝이며 울린다 + 'ㅊ' 긁는 어택
  function blade(chs, f1, amps, t60s, r, sr = SR) {
    chs.forEach((y, ci) => BAR.forEach((k, i) => mode(y, f1 * k + (ci ? 1.5 + r() * 2.5 : 0), amps[i], t60s[i], { att: 0.0015, ph: r() * TAU, sr })));
    return chs;
  }
  function scrape(n, r, sr = SR, f0 = 6200, f1 = 2800) {
    const d = n / sr;
    return burst(n, r, 'bp', (t) => f0 + (f1 - f0) * Math.min(1, t / d), 1.4, 0.0008, d * 0.6, sr);
  }
  // 쇠날이 부딪고 우는 '챙!': 가까이 붙은 비조화 배음 아홉 개가 좌우로 몇 Hz씩 어긋나 맥놀이하며 반짝인다.
  // 위 배음일수록 짧게 사라져 '쨍 → 잉~'으로 식는다. [배율, 세기, 길이 배율]
  const CLANG = [[1, 1, 1], [1.49, 0.85, 0.82], [2.07, 0.8, 0.66], [2.63, 0.66, 0.54], [3.27, 0.52, 0.44], [3.96, 0.4, 0.36], [4.71, 0.3, 0.29], [5.52, 0.22, 0.23], [6.44, 0.15, 0.18]];
  function clang(chs, f1, amp, t60, r, sr = SR) {
    chs.forEach((y, ci) => CLANG.forEach(([k, a, t]) => mode(y, f1 * k * (1 + (r() - 0.5) * 0.025) + (ci ? 1.2 + r() * 3.2 : 0),
      amp * a * (0.75 + r() * 0.5), t60 * t, { att: 0.0004, ph: r() * TAU, sr })));
    return chs;
  }
  // 날이 닿는 순간의 '칙' (몇 ms짜리 높은 딸깍 — 길지 않아 바람 소리로 들리지 않는다)
  const snap = (r, f = 3400, sr = SR) => burst(len(0.006, sr), r, 'hp', f, 0.7, 0.0001, 0.0025, sr);
  // 쇠가 갈리는 '치직': 잡음을 낱알(0.6~2.5 ms마다 세기가 바뀐다)로 쪼개 쇠 공명 몇 개에 통과시킨다 — 바람이 아니라 쇠의 거친 결
  function rasp(n, r, fs, q, sr = SR) {
    const x = noise(n, r), y = new Float32Array(n);
    for (let i = 0, g = 1, left = 0; i < n; i++) {
      if (left-- <= 0) { g = r() < 0.35 ? 0.12 : 0.6 + r() * 0.4; left = Math.round((0.0006 + r() * 0.0019) * sr); }
      x[i] *= g;
    }
    for (const f of fs) add(y, filt(Float32Array.from(x), 'bp', f, q, 0, sr), 1 / fs.length);
    return y;
  }
  // 거친 결 · 밀도: 부드럽게 포화시킨다 (먼저 1로 맞춘 뒤 drive배로 밀어 넣는다)
  function grit(chs, drive) {
    norm(chs, 1);
    const k = Math.tanh(drive);
    for (const x of chs) for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) / k;
    return chs;
  }

  // 낫 3연격 — 타마다 같은 날의 다른 얼굴. 길이(초)는 굽는 길이, 실제로 들리는 꼬리는 그보다 짧다
  //   f 쇠 무리 첫 배음 · t 울림 · bar/bt 낫날 몸통 · sh '샤' 길이 · drive 거친 정도
  const RING = [null,
    { D: 0.36, f: 1900, t: 0.2, amp: 0.8, bar: 930, bt: 0.3, sh: 0.022, shG: 0.55, drive: 1.4 },    // 1타: 빠르고 가볍고 높게
    { D: 0.38, f: 1720, t: 0.22, amp: 1, bar: 820, bt: 0.32, sh: 0.016, shG: 0.75, drive: 1.9 },    // 2타: 더 빠르고 세게
    { D: 0.7, f: 1260, t: 0.42, amp: 1, bar: 560, bt: 0.6, sh: 0.04, shG: 0.7, drive: 1.6 },        // 3타: 낮고 크게
  ];
  const SWING = [null,
    { d: 0.14, lo: 850, hi: 2500, q: 2.0 },
    { d: 0.115, lo: 1000, hi: 2900, q: 2.2 },
    { d: 0.26, lo: 380, hi: 1500, q: 1.5, hum: 0.9 },
  ];
  //   sub [저음 Hz, 세기, 길이, 더 낮은 저음 Hz, 세기] · thud 압력 · rasp [길이, 세기] · res [3타 판 울림 Hz, 세기] · cut 베어 가르는 소리
  const HIT = [null,
    { D: 0.42, f: 1480, t: 0.26, amp: 1, body: 0.9, sub: [112, 1.8, 0.08], thud: 0.4, plate: 430, rasp: [0.03, 0.45], snap: 1.1, lp: 8500, drive: 1.6 },
    { D: 0.46, f: 1300, t: 0.34, amp: 1.35, body: 1.1, sub: [98, 2.3, 0.12], thud: 0.6, plate: 400, rasp: [0.045, 0.75], snap: 1.3, lp: 8500, drive: 2.3 },
    { D: 0.8, f: 980, t: 0.6, amp: 1.4, body: 1.3, sub: [66, 3.0, 0.26, 41, 2.0], thud: 1.0, plate: 330, res: [240, 0.85], rasp: [0.06, 0.7], snap: 1.6, cut: 1.25, lp: 9000, drive: 2.0 },
  ];

  const KIT = {
    // ── 낫 ──
    // 휘두를 때 날이 내는 '샤잉!': 짧게 쓸리는 '샤'(쇠 공명을 거친 낱알 잡음) + 높게 우는 '잉'(비조화 배음 무리가 살짝 올라간다)
    // + 낫날 몸통의 낮은 울림. 1타 가볍고 높게 · 2타 더 빠르고 세게 · 3타 낮고 크고 길게 (배음 비율은 같은 날)
    ring(step, seed, sr = SR) {
      const r = rng(seed), P = RING[step] || RING[1];
      const chs = [arr(P.D, sr), arr(P.D, sr)], f1 = P.f * (1 + (r() - 0.5) * 0.05);
      const up = (t) => 1 + 0.014 * (1 - Math.exp(-t / 0.025));
      chs.forEach((y, ci) => CLANG.forEach(([k, a, t]) => mode(y, f1 * k * (1 + (r() - 0.5) * 0.02) + (ci ? 1.5 + r() * 3 : 0),
        P.amp * a * (0.75 + r() * 0.5), P.t * t, { att: 0.0012, glide: up, ph: r() * TAU, sr })));
      blade(chs, P.bar * (1 + (r() - 0.5) * 0.05), [0.45, 0.32, 0.14, 0.04], [P.bt, P.bt * 0.6, P.bt * 0.35, P.bt * 0.18], r, sr);
      const sh = shape(rasp(len(P.sh * 1.6, sr), r, [f1 * 1.49, f1 * 2.07, f1 * 2.63, f1 * 3.27], 7, sr), P.sh * 0.45, P.sh, sr);
      for (const y of chs) { add(y, sh, P.shG); filt(y, 'lp', 9500, 0.7, 0, sr); fadeOut(y, P.D * 0.4, sr); }
      return out(norm(grit(chs, P.drive), 0.9), sr);
    },
    // 칼바람 '휙': 날이 빨라지며 커지다가 맞을 즈음 뚝 끊긴다. 좁은 봉우리가 훑고 지나가며 왼쪽 → 오른쪽으로 (오른쪽을 보고 휘두른 기준).
    // 두 번 걸러 좁게 — '쉬익' 김 빠지는 소리가 아니라 공기를 가르는 소리. 3타는 큰 날이 펄럭이는 낮은 '부웅'이 더해진다
    swing(step, seed, sr = SR) {
      const r = rng(seed), P = SWING[step] || SWING[1];
      const d = P.d * (1 + (r() - 0.5) * 0.12), N = len(d + 0.03, sr);
      const x = noise(N, r), fc = (t) => P.lo + (P.hi - P.lo) * Math.sin(Math.PI * 0.5 * Math.min(1, t / (d * 0.7)));
      filt(x, 'bp', fc, P.q, 0, sr); filt(x, 'bp', fc, P.q, 0, sr);
      if (P.hum) {   // 낮은 '부웅' (28 Hz로 펄럭)
        const h = noise(N, r); filt(h, 'bp', 210, 3, 0, sr); filt(h, 'bp', 210, 3, 0, sr);
        for (let n = 0; n < N; n++) x[n] += h[n] * P.hum * (0.55 + 0.45 * Math.sin(TAU * 28 * n / sr));
      }
      const L = new Float32Array(N), R = new Float32Array(N);
      for (let n = 0; n < N; n++) {
        const u = n / sr / d, a = u < 1 ? Math.pow(Math.sin(Math.PI * Math.pow(u, 1.5)), 2) : 0, p = (Math.min(u, 1) * 1.2 - 0.6 + 1) * Math.PI / 4;
        L[n] = x[n] * a * Math.cos(p); R[n] = x[n] * a * Math.sin(p);
      }
      return out(norm([L, R], 0.9), sr);
    },
    // 적중 '깡!': 날이 닿는 '칙' + 쇠 배음 무리(포화로 거칠게) + 쇠가 갈리는 '치직' + 낫날 몸통 '잉' + 묵직한 저음 '쿵'.
    // 1타 가볍고 높게 · 2타 더 세고 거칠게 · 3타 깊은 저음과 크게 우는 쇠 · 베어 가르는 소리. 잔향 없이 짧게 (0.2~0.6초)
    // kind: flesh 병사 ('툭'이 더해진다) · metal 기계 보병 · 매 · 보스 (조금 낮고 길게 · 갑옷 판이 덜컹)
    hit(kind, step, seed, sr = SR) {
      const r = rng(seed), metal = kind === 'metal', P = HIT[step] || HIT[1];
      const D = P.D * (metal ? 1.15 : 1), chs = [arr(D, sr), arr(D, sr)];
      const f1 = P.f * (metal ? 0.88 : 1) * (1 + (r() - 0.5) * 0.06);
      clang(chs, f1, P.amp, P.t * (metal ? 1.3 : 1), r, sr);
      blade(chs, f1 * 0.5, [0.4, 0.25, 0.08, 0.02].map((v) => v * P.body), [P.t * 1.2, P.t * 0.7, P.t * 0.4, P.t * 0.2], r, sr);
      const low = arr(D, sr), [sf, sa, st, sf2, sa2] = P.sub;
      mode(low, sf, sa, st, { glide: (t) => 1 + 1.3 * Math.exp(-t / 0.006), sr });
      if (sf2) mode(low, sf2, sa2, st * 1.6, { glide: (t) => 1 + 0.5 * Math.exp(-t / 0.03), sr });
      add(low, burst(len(0.03, sr), r, 'lp', 260, 0.7, 0.0003, 0.02, sr), P.thud);   // 몸에 닿는 압력
      if (metal) plate(low, P.plate, 0.7, P.t * 1.1, r, sr);
      else add(low, burst(len(0.025, sr), r, 'lp', 650, 0.7, 0.0004, 0.018, sr), 0.6);
      if (P.res) plate(low, P.res[0], P.res[1], P.t * 1.3, r, sr);   // 3타: 크게 우는 쇠 (낮은 판 울림)
      const rs = shape(rasp(len(P.rasp[0] * 1.5, sr), r, [f1 * 1.49, f1 * 2.07, f1 * 2.63, f1 * 3.27, f1 * 3.96], 8, sr), 0.0008, P.rasp[0], sr);
      const cut = P.cut ? scrape(len(0.05, sr), r, sr, 7200, 2800) : null;
      const sn = snap(r, 3200, sr);
      for (const y of chs) {
        add(y, low); add(y, rs, P.rasp[1]); add(y, sn, P.snap);
        if (cut) add(y, cut, P.cut);
        filt(y, 'lp', P.lp, 0.7, 0, sr); fadeOut(y, D * 0.45, sr);
      }
      return out(norm(grit(chs, P.drive), 0.95), sr);
    },
    // 처치: 크게 '챙!' 울고 남는 쇠 잔향 + 깊은 '쿵'
    kill(kind, seed, sr = SR) {
      const r = rng(seed), metal = kind === 'metal', chs = [arr(1.4, sr), arr(1.4, sr)];
      clang(chs, 1080 * (metal ? 0.88 : 1) * (1 + (r() - 0.5) * 0.05), 1, metal ? 0.95 : 0.75, r, sr);
      blade(chs, 660 * (1 + (r() - 0.5) * 0.05), [0.5, 0.3, 0.1, 0.03], [1.0, 0.55, 0.28, 0.12], r, sr);
      const low = arr(1.4, sr);
      mode(low, 84, 2.4, 0.34, { glide: (t) => 1 + 1.2 * Math.exp(-t / 0.008), sr });
      mode(low, 46, 1.5, 0.55, { glide: (t) => 1 + 0.4 * Math.exp(-t / 0.04), sr });
      if (metal) plate(low, 300, 0.8, 0.7, r, sr);
      else add(low, burst(len(0.03, sr), r, 'lp', 600, 0.7, 0.0004, 0.022, sr), 0.7);
      const sn = snap(r, 3000, sr);
      for (const y of chs) { add(y, low); add(y, sn, 1.2); filt(y, 'lp', 8000, 0.7, 0, sr); fadeOut(y, 0.4, sr); }
      return out(norm(chs, 0.95), sr);
    },
    // 一擊: 대고처럼 깊은 '둥' + 크게 '챙!' 울고 길게 남는 낫날
    exec(seed, sr = SR) {
      const r = rng(seed), chs = [arr(2.2, sr), arr(2.2, sr)];
      clang(chs, 960 * (1 + (r() - 0.5) * 0.04), 0.85, 1.1, r, sr);
      blade(chs, 590 * (1 + (r() - 0.5) * 0.04), [0.6, 0.38, 0.12, 0.03], [1.7, 0.95, 0.45, 0.2], r, sr);
      const low = arr(2.2, sr);
      membrane(low, 50, [1, 0.45, 0.3, 0.18, 0.12, 0.08], [1.1, 0.6, 0.4, 0.3, 0.22, 0.18], { drop: 0.6, dropT: 0.03, sr, r });
      add(low, burst(len(0.04, sr), r, 'lp', 700, 0.7, 0.0005, 0.03, sr), 0.35);
      const sn = snap(r, 3000, sr);
      for (const y of chs) { add(y, low, 1.6); add(y, sn, 1.3); filt(y, 'lp', 8000, 0.7, 0, sr); fadeOut(y, 0.5, sr); }
      return out(norm(chs, 0.95), sr);
    },
    // 연호가 맞았다: 세기 1 가볍게 · 2 중간 · 3 무겁게 (쇳소리 '덩'까지)
    hurt(level, seed, sr = SR) {
      const r = rng(seed), y = arr(level === 3 ? 0.9 : 0.45, sr);
      mode(y, level === 1 ? 130 : 105, 0.9, level === 1 ? 0.12 : 0.2, { glide: (t) => 1 + 0.7 * Math.exp(-t / 0.02), sr });
      add(y, burst(len(0.09, sr), r, 'lp', level === 1 ? 800 : 1100, 0.7, 0.001, 0.07, sr), 0.8);
      if (level >= 2) add(y, burst(len(0.05, sr), r, 'bp', 1300, 1.2, 0.0005, 0.035, sr), 0.5);
      if (level === 3) { mode(y, 58, 0.8, 0.45, { glide: (t) => 1 + 0.5 * Math.exp(-t / 0.04), sr }); plate(y, 250, 0.35, 0.5, r, sr); }
      filt(y, 'lp', 5000, 0.7, 0, sr);
      fadeOut(y, 0.08, sr);
      return out(norm([y], 0.9), sr);
    },
    // ── 막기 ──
    // 창대(나무)에 낫이 박힌다: 나무 '턱' + 날 끝 '팅'
    wood(seed, f = 700, sr = SR) {
      const r = rng(seed), y = arr(0.25, sr);
      [[1, 0.8, 0.07], [2.4, 0.4, 0.045], [3.9, 0.2, 0.025]].forEach(([k, a, t]) => mode(y, f * k * (1 + (r() - 0.5) * 0.05), a, t, { ph: r() * TAU, sr }));
      add(y, burst(len(0.012, sr), r, 'bp', 2800, 1, 0.0002, 0.005, sr), 0.6);
      fadeOut(y, 0.05, sr);
      return out(norm([y], 0.85), sr);
    },
    // 맑은 그릇 종 (결계에 튕긴다 · 풍경) — 배음 1 · 2.71 · 5.02, 짝지어 맥놀이
    bell(seed, f1 = 820, t60 = 1.4, sr = SR) {
      const r = rng(seed), chs = [arr(t60 * 1.1, sr), arr(t60 * 1.1, sr)];
      chs.forEach((y, ci) => {
        [[1, 1, 1], [2.71, 0.5, 0.6], [5.02, 0.22, 0.35], [8.0, 0.06, 0.2]].forEach(([k, a, t]) => mode(y, f1 * k + (ci ? 1.2 + r() * 1.5 : 0), a, t60 * t, { att: 0.001, ph: r() * TAU, sr }));
        add(y, burst(len(0.008, sr), r, 'hp', 3000, 0.7, 0.0002, 0.003, sr), 0.4);
        fadeOut(y, t60 * 0.25, sr);
      });
      return out(norm(chs, 0.85), sr);
    },
    // 쇠판 · 쇠문이 부딪는 '쾅' (base Hz가 낮을수록 크고 무겁다)
    clank(seed, base = 300, t60 = 0.7, sr = SR) {
      const r = rng(seed), y = arr(t60 * 1.4, sr);
      plate(y, base * (1 + (r() - 0.5) * 0.06), 1, t60, r, sr);
      mode(y, base * 0.25, 0.7, t60 * 0.4, { glide: (t) => 1 + 0.6 * Math.exp(-t / 0.02), sr });
      add(y, burst(len(0.02, sr), r, 'hp', 2500, 0.7, 0.0003, 0.008, sr), 0.4);
      filt(y, 'lp', 6500, 0.7, 0, sr);
      fadeOut(y, t60 * 0.3, sr);
      return out(norm([y], 0.9), sr);
    },
    // 작은 놋쇠 '쇠' (꽹과리 닮은 기계 타악) — damp 0..1 짧게 막는다
    soe(seed, damp = 0, sr = SR) {
      const r = rng(seed), d = damp ? 0.25 : 1.0, y = arr(d, sr), f = 760 * (1 + (r() - 0.5) * 0.04);
      [[1, 1, 0.9], [1.47, 0.7, 0.7], [2.09, 0.5, 0.5], [2.56, 0.4, 0.4], [3.3, 0.25, 0.3], [4.2, 0.15, 0.25]].forEach(([k, a, t]) => mode(y, f * k, a, t * (damp ? 0.13 : 1), { ph: r() * TAU, sr }));
      add(y, burst(len(0.006, sr), r, 'hp', 3000, 0.7, 0.0002, 0.003, sr), 0.5);
      filt(y, 'lp', 6500, 0.7, 0, sr);
      fadeOut(y, d * 0.3, sr);
      return out(norm([y], 0.85), sr);
    },
    // 기어 톱니 '딸깍'
    tick(seed, sr = SR) {
      const r = rng(seed), y = arr(0.08, sr), f = 2300 * (1 + (r() - 0.5) * 0.12);
      [[1, 0.8, 0.035], [1.54, 0.5, 0.025], [2.2, 0.3, 0.015]].forEach(([k, a, t]) => mode(y, f * k, a, t, { ph: r() * TAU, sr }));
      add(y, burst(len(0.004, sr), r, 'hp', 4000, 0.7, 0.0001, 0.0015, sr), 0.5);
      mode(y, 420 * (1 + r() * 0.1), 0.25, 0.02, { sr });
      return out(norm([y], 0.8), sr);
    },
    // 피스톤 김 '칙' (+ 낮은 쿵)
    chff(seed, sr = SR) {
      const r = rng(seed), d = 0.26, L = arr(d, sr), R = arr(d, sr);
      for (const y of [L, R]) {
        add(y, burst(len(d, sr), r, 'bp', 2200 + r() * 800, 0.7, 0.004, 0.12, sr), 1);
        add(y, burst(len(d, sr), r, 'hp', 4200, 0.7, 0.002, 0.07, sr), 0.4);
      }
      const th = arr(d, sr); mode(th, 72, 0.6, 0.06, { sr });
      add(L, th); add(R, th);
      return out(norm([L, R], 0.8), sr);
    },
    // 증기 '쉬익' (dur초, 압력이 빠지며 봉우리가 내려간다)
    steam(seed, dur = 1, sr = SR) {
      const r = rng(seed), chs = [arr(dur, sr), arr(dur, sr)];
      for (const y of chs) {
        const x = noise(y.length, r);
        filt(x, 'hp', 900, 0.7, 0, sr);
        filt(x, 'bp', (t) => 3600 - 1400 * Math.min(1, t / dur), 0.6, 0, sr);
        add(y, x);
        const k = len(0.04, sr), rel = len(Math.min(0.35, dur * 0.4), sr);
        for (let n = 0; n < y.length; n++) y[n] *= Math.min(1, n / k) * Math.min(1, (y.length - n) / rel) * (0.85 + 0.15 * Math.sin(n / sr * 37));
      }
      return out(norm(chs, 0.8), sr);
    },
    // 증기 기적: 어긋난 두 음 (520 · 780 Hz 언저리)이 김 소리와 함께 길게, 처음에 살짝 올라붙는다
    whistle(seed, dur = 1.2, sr = SR) {
      const r = rng(seed), y = arr(dur, sr);
      for (const [f, a] of [[520, 0.6], [781, 0.45], [1040, 0.12]]) {
        const x = noise(y.length, r);
        filt(x, 'bp', (t) => f * (0.94 + 0.06 * (1 - Math.exp(-t / 0.12))), 45, 0, sr);
        add(y, x, a * 9);
        mode(y, f, a * 0.25, 9, { glide: (t) => 0.94 + 0.06 * (1 - Math.exp(-t / 0.12)) + 0.003 * Math.sin(t * 31), sr });
      }
      add(y, filt(noise(y.length, r), 'bp', 2700, 1.5, 0, sr), 0.12);
      const k = len(0.12, sr), rel = len(0.3, sr);
      for (let n = 0; n < y.length; n++) y[n] *= Math.min(1, n / k) * Math.min(1, (y.length - n) / rel);
      return out(norm([y], 0.8), sr);
    },
    // 물방울 · 끓는 거품 (올라가는 짧은 사인)
    bubble(seed, sr = SR) {
      const r = rng(seed), y = arr(0.07, sr), f = 380 + r() * 900;
      mode(y, f, 1, 0.04 + r() * 0.02, { glide: (t) => 1 + t * 18, sr });
      return out(norm([y], 0.7), sr);
    },
    // 기와 · 사기 조각 '딸그락'
    tile(seed, sr = SR) {
      const r = rng(seed), y = arr(0.14, sr), f = 1900 + r() * 700;
      [[1, 0.8, 0.05], [2.3, 0.45, 0.03], [3.7, 0.25, 0.02]].forEach(([k, a, t]) => mode(y, f * k, a, t, { ph: r() * TAU, sr }));
      add(y, burst(len(0.005, sr), r, 'hp', 3500, 0.7, 0.0001, 0.002, sr), 0.4);
      return out(norm([y], 0.8), sr);
    },
    // 빗장 '찰칵': 쇠 두 번 + 작은 쇠판
    latch(seed, sr = SR) {
      const r = rng(seed), y = arr(0.25, sr);
      for (const at of [0, 0.045]) {
        const k = arr(0.08, sr);
        [[1, 0.8, 0.03], [1.6, 0.5, 0.02], [2.4, 0.3, 0.012]].forEach(([q, a, t]) => mode(k, 1800 * (1 + (r() - 0.5) * 0.1) * q, a, t, { ph: r() * TAU, sr }));
        add(k, burst(len(0.004, sr), r, 'hp', 3500, 0.7, 0.0001, 0.0015, sr), 0.6);
        add(y, k, at ? 0.7 : 1, len(at, sr));
      }
      const pl = arr(0.25, sr); plate(pl, 620, 0.25, 0.14, r, sr); add(y, pl, 1, len(0.045, sr));
      return out(norm([y], 0.85), sr);
    },
    // 불티 '타닥'
    crackle(seed, sr = SR) {
      const r = rng(seed), y = arr(0.12, sr);
      const n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) add(y, burst(len(0.012, sr), r, 'bp', 2000 + r() * 3000, 1.2, 0.0002, 0.004 + r() * 0.004, sr), 0.6 + r() * 0.4, len(r() * 0.08, sr));
      return out(norm([y], 0.8), sr);
    },
  };

  // ─────────────────────────────────────────────────────────
  // 잔향 (공간의 울림): 좌우가 다른 잡음을 높은 소리부터 빨리 줄여 만든 충격 응답. 앞쪽 짧은 반사 몇 개
  // ─────────────────────────────────────────────────────────
  function impulse(sec, { bright = 0.5, seed = 7, sr = 22050, early = 0.4 } = {}) {
    const r = rng(seed), N = len(sec, sr), chs = [new Float32Array(N), new Float32Array(N)];
    for (const x of chs) {
      for (let n = 0; n < N; n++) x[n] = r() * 2 - 1;
      const lo = filt(x.slice(), 'lp', 900 + bright * 2600, 0.7, 0, sr);
      const kl = Math.pow(0.001, 1 / (sec * sr)), kh = Math.pow(0.001, 1 / (sec * (0.3 + 0.35 * bright) * sr));
      let gl = 1, gh = 1;
      const fi = len(0.004, sr);
      for (let n = 0; n < N; n++) {
        x[n] = (lo[n] * gl + (x[n] - lo[n]) * gh) * Math.min(1, n / fi);
        gl *= kl; gh *= kh;
      }
      for (let i = 0; i < 8; i++) { const at = len(0.008 + r() * 0.06, sr); if (at < N) x[at] += (r() < 0.5 ? -1 : 1) * early * (1 - i / 9); }
      fadeOut(x, sec * 0.15, sr);
    }
    return out(chs, sr);
  }

  return { SR, rng, mtof, filt, shape, fadeOut, norm, peak, mode, burst, noise, gayageum, taepyeongso, ORN, DRUM, jing, KIT, impulse };
}
const DSP = DSP_MODULE();
