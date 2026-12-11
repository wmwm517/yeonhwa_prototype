'use strict';
// ─────────────────────────────────────────────────────────────
// 소리 (WebAudio) — 조선 스팀펑크: 국악기(가야금 · 태평소 · 장구 · 북 · 징)와 증기 · 기어 · 쇠붙이 소리를 한 세계로 섞는다.
//   SFX    효과음 (이 파일). 게임 곳곳에서 SFX.slash(…) 처럼 부른다. 위치가 있는 소리는 SFX.from(x, y).alert()
//   Music  배경음악 (js/music.js) — 맵 · 탐험 · 전투 · 보스 페이즈 · 그로기 · 탈출에 따라 바뀐다
//   Amb    환경음 (js/ambience.js) — 맵마다 바람 · 기관 · 배관 · 공간의 울림
// 소리 재료는 js/audio_dsp.js로 처음 쓸 때 한 번 구워(bank) 다시 쓴다 — 기본은 모두 코드로 합성한다.
// 녹음 파일을 쓰고 싶은 재료만 js/sound_files.js(SOUND_FILES)로 바꿔 끼울 수 있다 (아래 loadFiles).
//
// 채널 (믹서)
//   음악   → 낫 소리 자리(3 kHz) 비우기 → 볼륨 → 장면(화면 전환) → 덕킹 → 먹먹하게(일시정지 · 사망) ┐
//   환경음 → 볼륨 → 장면 → 덕킹 → 먹먹하게                                                    ├→ 합 → 전체 볼륨 → 리미터
//   효과음 → 아주 높은 소리 깎기 → 볼륨                                                         │   (+ 맵마다 다른 잔향)
//   UI     → 볼륨 (효과음 볼륨을 따른다)                                                         ┘
// 설정 (전체 · 배경음악 · 효과음 · 환경음 · 음소거)은 localStorage에 저장해 다음에 켜도 남는다.
// 첫 클릭 · 키 입력 뒤에 소리가 켜진다 (브라우저 제약).
// ─────────────────────────────────────────────────────────────
const SFX = {
  g: null,            // 지금 쓰는 소리 그래프 (ctx · 채널) — 시험 렌더링 때 잠깐 다른 그래프로 바꾼다
  unlocked: false, muted: false,
  settings: { master: 0.8, music: 0.7, sfx: 0.85, amb: 0.7, muted: false },
  KEY: 'yeonhwa.audio.v1',
  bank: new Map(), warmQ: [],
  live: new Map(), groups: [], pos: null, lis: { x: 480, y: 270 }, tAt: null,
  noiseBuf: null, hiss: null, duckT: 0, duckD: 1, mix: {},

  // ── 설정 ───────────────────────────────────────────────
  loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem(this.KEY) || 'null');
      if (s) for (const k of Object.keys(this.settings)) if (s[k] !== undefined) this.settings[k] = k === 'muted' ? !!s[k] : U.clamp(+s[k] || 0, 0, 1);
    } catch (e) { /* 저장소를 못 쓰는 환경: 기본값 */ }
    this.muted = this.settings.muted;
  },
  saveSettings() { try { localStorage.setItem(this.KEY, JSON.stringify(this.settings)); } catch (e) { /* 무시 */ } },
  setVol(key, v) {
    this.settings[key] = U.clamp(Math.round(v * 100) / 100, 0, 1);
    this.applyVol();
    this.saveSettings();
  },
  toggleMute() {
    this.muted = this.settings.muted = !this.settings.muted;
    this.applyVol();
    this.saveSettings();
  },
  // 귀에 고르게 들리도록 제곱. 채널마다 기본 섞는 비율(MIX)을 곱한다 — 기본값에서 효과음 봉우리 약 -4 dBFS,
  // 전투 음악 RMS 약 -30 dBFS, 탐험 음악 약 -36, 환경음 약 -40 (효과음이 음악에 묻히지 않게)
  MIX: { music: 1.3, amb: 1.4, sfx: 0.95, ui: 0.55 },
  gains() {
    const s = this.settings, M = this.MIX, q = (v) => v * v;
    return { out: s.muted ? 0 : q(s.master), music: M.music * q(s.music), amb: M.amb * q(s.amb), sfx: M.sfx * q(s.sfx), ui: M.ui * q(s.sfx) };
  },
  applyVol() {
    const G = this.g; if (!G) return;
    const v = this.gains(), t = G.ctx.currentTime, set = (p, x) => p.setTargetAtTime(x, t, 0.03);
    set(G.out.gain, v.out);
    set(G.m.vol.gain, v.music);
    set(G.a.vol.gain, v.amb);
    set(G.s.vol.gain, v.sfx);
    set(G.s.revVol.gain, v.sfx);
    set(G.u.vol.gain, v.ui);
  },

  // ── 켜기 ───────────────────────────────────────────────
  init() {
    if (this.g) { if (this.g.ctx.state === 'suspended' && !document.hidden) this.g.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.g = this.build(new AC());
    this.unlocked = true;
    this.applyVol();
    this.loadFiles();
    document.addEventListener('visibilitychange', () => {   // 탭을 숨기면 멈춘다 (박자 예약이 밀리지 않게)
      if (!this.g || this.g.offline) return;
      if (document.hidden) this.g.ctx.suspend(); else this.g.ctx.resume();
    });
  },

  // 채널 그래프. ctx는 실제 재생용 AudioContext 또는 시험 렌더링용 OfflineAudioContext
  build(ctx) {
    const gain = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const biq = (type, f, q = 0.7, db = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = db; return b; };
    const chain = (...ns) => { for (let i = 0; i < ns.length - 1; i++) ns[i].connect(ns[i + 1]); return ns[ns.length - 1]; };
    const out = gain(0), lim = ctx.createDynamicsCompressor(), sum = gain(0.8);
    lim.threshold.value = -2; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.2;   // 넘칠 때만 누른다
    chain(sum, out, lim, ctx.destination);   // 전체 볼륨 뒤에 리미터: 어느 볼륨에서도 찢어지지 않게
    const conv = ctx.createConvolver(), wet = gain(0.85);
    chain(conv, wet, sum);
    const m = { in: gain(), eq: biq('peaking', 3000, 0.7, -4), vol: gain(0), scene: gain(0), duck: gain(), lp: biq('lowpass', 20000, 0.5), send: gain(0.3) };
    chain(m.in, m.eq, m.vol, m.scene, m.duck, m.lp, sum);
    chain(m.lp, m.send, conv);
    const a = { in: gain(), vol: gain(0), scene: gain(0), duck: gain(), lp: biq('lowpass', 20000, 0.5), send: gain(0.35) };
    chain(a.in, a.vol, a.scene, a.duck, a.lp, sum);
    chain(a.lp, a.send, conv);
    const s = { in: gain(), shelf: biq('highshelf', 8000, 0.7, -5), vol: gain(0), rev: gain(), revVol: gain(0) };
    chain(s.in, s.shelf, s.vol, sum);
    chain(s.rev, s.revVol, conv);
    const u = { in: gain(), vol: gain(0) };
    chain(u.in, u.vol, sum);
    if (!this.noiseBuf) {
      const n = 44100 * 2, b = this.mkBuf(2, n, 44100);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
      this.noiseBuf = b;
    }
    return { ctx, out, lim, sum, conv, m, a, s, u, offline: typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext, room: null };
  },
  mkBuf(ch, len, sr) {
    try { return new AudioBuffer({ numberOfChannels: ch, length: len, sampleRate: sr }); }
    catch (e) { return (this.g ? this.g.ctx : new OfflineAudioContext(1, 1, sr)).createBuffer(ch, len, sr); }
  },
  now() { return this.tAt != null ? this.tAt : this.g.ctx.currentTime; },

  // ── 소리 재료 (bank) ───────────────────────────────────
  // 이름 → [변형 수, i → { sr, ch }]. 'gay:<midi>:<꾸밈>' (가야금 한 음) · 'taep:<가락>' (태평소, js/music.js)은 이름으로 만든다
  RECIPES: {
    ring1: [6, (i) => DSP.KIT.ring(1, 11 + i)], ring2: [6, (i) => DSP.KIT.ring(2, 21 + i)], ring3: [5, (i) => DSP.KIT.ring(3, 31 + i)],
    swing1: [5, (i) => DSP.KIT.swing(1, 41 + i)], swing2: [5, (i) => DSP.KIT.swing(2, 51 + i)], swing3: [4, (i) => DSP.KIT.swing(3, 61 + i)],
    hitF1: [5, (i) => DSP.KIT.hit('flesh', 1, 71 + i)], hitF2: [4, (i) => DSP.KIT.hit('flesh', 2, 76 + i)], hitF3: [4, (i) => DSP.KIT.hit('flesh', 3, 81 + i)],
    hitM1: [4, (i) => DSP.KIT.hit('metal', 1, 91 + i)], hitM2: [4, (i) => DSP.KIT.hit('metal', 2, 96 + i)], hitM3: [4, (i) => DSP.KIT.hit('metal', 3, 101 + i)],
    killF: [4, (i) => DSP.KIT.kill('flesh', 111 + i)], killM: [3, (i) => DSP.KIT.kill('metal', 121 + i)],
    exec: [3, (i) => DSP.KIT.exec(131 + i)],
    hurt1: [3, (i) => DSP.KIT.hurt(1, 141 + i)], hurt2: [3, (i) => DSP.KIT.hurt(2, 151 + i)], hurt3: [3, (i) => DSP.KIT.hurt(3, 161 + i)],
    wood: [4, (i) => DSP.KIT.wood(171 + i, 640 + i * 50)],
    bellB: [4, (i) => DSP.KIT.bell(181 + i, 820, 1.4)], bellW: [4, (i) => DSP.KIT.bell(191 + i, 1320 + i * 90, 2.4)], bellS: [5, (i) => DSP.KIT.bell(201 + i, 1750 + i * 120, 0.45)],
    clankH: [3, (i) => DSP.KIT.clank(211 + i, 210, 1.0)], clankM: [4, (i) => DSP.KIT.clank(221 + i, 330, 0.6)], clankL: [4, (i) => DSP.KIT.clank(231 + i, 520, 0.35)],
    soe: [3, (i) => DSP.KIT.soe(241 + i, 0)], soeD: [4, (i) => DSP.KIT.soe(251 + i, 1)],
    tick: [8, (i) => DSP.KIT.tick(261 + i)], chff: [5, (i) => DSP.KIT.chff(271 + i)], latch: [4, (i) => DSP.KIT.latch(281 + i)],
    steamS: [4, (i) => DSP.KIT.steam(291 + i, 0.35)], steamM: [3, (i) => DSP.KIT.steam(301 + i, 1.0)], steamL: [2, (i) => DSP.KIT.steam(311 + i, 2.0)],
    whistle: [2, (i) => DSP.KIT.whistle(321 + i, 1.2)], bubble: [10, (i) => DSP.KIT.bubble(331 + i)], tile: [6, (i) => DSP.KIT.tile(341 + i)],
    crackle: [8, (i) => DSP.KIT.crackle(351 + i)],
    kung: [5, (i) => DSP.DRUM.kung(401 + i)], deok: [6, (i) => DSP.DRUM.deok(411 + i)], buk: [4, (i) => DSP.DRUM.buk(421 + i)],
    bukRim: [4, (i) => DSP.DRUM.bukRim(431 + i)], dae: [3, (i) => DSP.DRUM.dae(441 + i)],
    jing: [3, (i) => DSP.jing(451 + i, 96, 6)], jingS: [4, (i) => DSP.jing(461 + i, 172, 2.6, 0.42)], jingD: [2, (i) => DSP.jing(471 + i, 92, 3, 0.35)],
  },
  // 효과음이 처음부터 쓰는 재료 — 켜진 뒤 짬이 날 때 미리 굽는다
  CORE: ['latch', 'chff', 'steamM', 'clankM', 'dae', 'clankH', 'tick', 'soeD', 'steamS', 'soe',   // 입장 문 · 메뉴 (가장 먼저 들린다)
    'ring1', 'ring2', 'ring3', 'swing1', 'swing2', 'swing3', 'hitF1', 'hitF2', 'hitF3', 'hitM1', 'killF', 'exec', 'hurt1', 'hurt2', 'hurt3', 'wood',
    'deok', 'kung', 'buk', 'jingS', 'crackle', 'jing', 'bellB'],
  // [변형 수, 굽는 함수, 일꾼에게 보낼 소스(값이 박힌 함수 글)]
  recipe(key) {
    const R = this.RECIPES[key];
    if (R) return [R[0], R[1], R[1].toString()];
    if (key.startsWith('gay:')) {
      const [, m, o] = key.split(':'), seed = +m * 13 + o.length;
      if (!DSP.ORN[o] || !(+m > 0)) return null;
      return [1, () => DSP.gayageum(+m, o, seed), `() => DSP.gayageum(${+m}, '${o}', ${seed})`];
    }
    if (key.startsWith('taep:') && typeof Music !== 'undefined') {
      const notes = Music.phraseNotes(key.slice(5)), seed = key.length * 7;
      return notes ? [1, () => DSP.taepyeongso(notes, seed), `() => DSP.taepyeongso(${JSON.stringify(notes)}, ${seed})`] : null;
    }
    return null;
  },
  slot(key) {
    let e = this.bank.get(key);
    if (!e) {
      const R = this.recipe(key);
      if (!R) return null;
      e = { R, bufs: new Array(R[0]).fill(null), rr: -1 };
      this.bank.set(key, e);
    }
    return e;
  },
  // 변형 i (없으면 돌아가며 — 바로 앞과 다른 것). 아직 안 구워졌으면 바로 굽는다 —
  // soft면 굽지 않고 구워 둔 다른 변형을 쓰거나 이번엔 건너뛴다 (환경음처럼 그 순간 꼭 나지 않아도 되는 소리)
  get(key, i, soft) {
    const e = this.slot(key);
    if (!e) return null;
    const n = e.bufs.length;
    if (i == null) { i = n > 1 ? (e.rr + 1 + Math.floor(Math.random() * (n - 1))) % n : 0; e.rr = i; }
    i = Math.min(i, n - 1);
    if (!e.bufs[i]) {
      if (soft || e.file) {   // 녹음 파일은 풀리는 중이면 다른 변형 · 아니면 건너뛴다
        const j = e.bufs.findIndex(Boolean);
        if (j < 0) { if (!e.file) this.warmQ.unshift([key, i]); return null; }
        i = j;
      } else e.bufs[i] = this.toBuf(e.R[1](i));
    }
    return e.bufs[i];
  },
  // ── 녹음 파일로 바꾸기 ──
  // js/sound_files.js에 SOUND_FILES = { 재료이름: ['data:audio/wav;base64,…', …변형] }을 두고 index.html에서
  // audio.js 앞에 불러오면, 켤 때 풀어서 그 재료는 합성 대신 파일을 쓴다 (예: 'jing', 'taep:b1a', 'gay:57:vib').
  // file://에서 열어도 되도록 data URI만 받는다. 파일이 없거나 풀리지 않으면 그 재료는 지금처럼 합성
  loadFiles() {
    if (typeof SOUND_FILES === 'undefined' || !this.g) return;
    for (const [key, list] of Object.entries(SOUND_FILES)) {
      const uris = Array.isArray(list) ? list : [list];
      const e = { R: [uris.length, null, null], bufs: new Array(uris.length).fill(null), rr: -1, file: true };
      this.bank.set(key, e);
      let bad = 0;
      const fail = (err) => {   // 하나도 못 풀면 그 재료는 다시 합성으로
        console.warn('[소리] 파일을 풀지 못했다', key, err);
        if (++bad === uris.length && this.bank.get(key) === e) this.bank.delete(key);
      };
      uris.forEach((uri, i) => {
        try {
          const bin = atob(uri.slice(uri.indexOf(',') + 1)), u8 = new Uint8Array(bin.length);
          for (let j = 0; j < bin.length; j++) u8[j] = bin.charCodeAt(j);
          this.g.ctx.decodeAudioData(u8.buffer).then((buf) => { e.bufs[i] = buf; }, fail);
        } catch (err) { fail(err); }
      });
    }
  },
  toBuf(d) {
    const b = this.mkBuf(d.ch.length, d.ch[0].length, d.sr);
    d.ch.forEach((x, c) => b.copyToChannel(x, c));
    return b;
  },
  // 미리 굽기: 줄을 세워 두고 굽기 일꾼(Web Worker — 다른 스레드)에게 넘긴다. 일꾼을 못 쓰는 환경이면
  // 이 스레드에서 프레임마다 조금씩 (budget ms)
  warm(keys) {
    for (const k of keys) {
      const e = this.slot(k);
      if (e) e.bufs.forEach((b, i) => { if (!b) this.warmQ.push([k, i]); });
    }
  },
  pumpWarm(budget = 4) {
    if (!this.worker && !this.wFail) this.startWorker();
    if (this.worker) {
      while (this.warmQ.length && this.wJobs.size < 3) {
        const [k, i] = this.warmQ.shift(), e = this.bank.get(k), tag = k + '#' + i;
        if (!e || e.file || e.bufs[i] || this.wTags.has(tag)) continue;
        const id = ++this.wId;
        this.wJobs.set(id, { k, i }); this.wTags.add(tag);
        this.worker.postMessage({ id, spec: e.R[2], i });
      }
      return;
    }
    const t0 = performance.now();
    while (this.warmQ.length && performance.now() - t0 < budget) {
      const [k, i] = this.warmQ.shift(), e = this.bank.get(k);
      if (e && !e.file && !e.bufs[i]) e.bufs[i] = this.toBuf(e.R[1](i));
    }
  },
  worker: null, wFail: false, wId: 0, wJobs: new Map(), wTags: new Set(),
  // 굽기 일꾼: js/audio_dsp.js의 DSP_MODULE 소스를 그대로 옮겨 Blob 주소로 띄운다 (파일을 따로 읽지 않아 file://에서도 된다)
  startWorker() {
    if (typeof Worker === 'undefined' || typeof DSP_MODULE !== 'function' || typeof Blob === 'undefined') { this.wFail = true; return; }
    try {
      const src = `'use strict';\nconst DSP = (${DSP_MODULE.toString()})();\n` +
        `onmessage = (e) => { const { id, spec, i } = e.data; try { const d = (0, eval)('(' + spec + ')')(i); ` +
        `postMessage({ id, sr: d.sr, ch: d.ch }, d.ch.map((c) => c.buffer)); } catch (err) { postMessage({ id, err: String(err) }); } };`;
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const w = new Worker(url);
      w.onmessage = (ev) => this.onBaked(ev.data);
      w.onerror = (ev) => { ev.preventDefault(); this.stopWorker(); };
      this.worker = w;
    } catch (e) { this.wFail = true; }
  },
  onBaked(d) {
    const job = this.wJobs.get(d.id);
    if (!job) return;
    this.wJobs.delete(d.id);
    if (job.cb) { if (!d.err) job.cb(this.toBuf(d)); else job.cb(this.toBuf(job.fn())); return; }
    const { k, i } = job;
    this.wTags.delete(k + '#' + i);
    if (d.err) { console.warn('[소리] 굽기 실패', k, d.err); return; }
    const e = this.bank.get(k);   // 그사이 맵이 바뀌어 버린 재료면 버린다
    if (e && !e.file && !e.bufs[i]) e.bufs[i] = this.toBuf(d);
  },
  // 재료 말고 한 번 쓰는 것 (잔향 충격 응답): 일꾼이 있으면 맡기고 다 되면 cb, 없으면 바로 굽는다
  bakeAsync(spec, fn, cb) {
    if (!this.worker && !this.wFail) this.startWorker();
    if (!this.worker) { cb(this.toBuf(fn())); return; }
    const id = ++this.wId;
    this.wJobs.set(id, { cb, fn });
    this.worker.postMessage({ id, spec, i: 0 });
  },
  // 일꾼이 쓰러지면 맡겼던 것을 되돌려 이 스레드에서 굽는다
  stopWorker() {
    if (this.worker) this.worker.terminate();
    this.worker = null; this.wFail = true;
    const jobs = [...this.wJobs.values()];
    this.wJobs.clear(); this.wTags.clear();
    for (const job of jobs) { if (job.cb) job.cb(this.toBuf(job.fn())); else this.warmQ.unshift([job.k, job.i]); }
  },
  // 맵이 바뀌면 그 맵에서만 쓰던 가야금 · 태평소 음은 버린다 (메모리)
  dropMusic(keep) {
    for (const [k, e] of [...this.bank]) if ((k.startsWith('gay:') || k.startsWith('taep:')) && !keep.has(k) && !e.file) this.bank.delete(k);
  },

  // ── 소리 내기 ──────────────────────────────────────────
  // 위치가 있는 소리: SFX.from(x, y).alert() — 화면 가운데에서 멀수록 작고, 좌우로 나뉜다
  from(x, y) { this.pos = this.g ? { x, y } : null; return this; },
  place(x, y) {
    const dx = x - this.lis.x, dy = (y - this.lis.y) * 1.3, d = Math.hypot(dx, dy);
    return { pan: U.clamp(dx / 700, -0.75, 0.75), vol: d < 420 ? 1 : Math.max(0, 1 - (d - 420) / 900) };
  },
  // 소리 묶음 하나 열기 — 같은 이름은 max개까지만 겹치고, 짧은 간격으로 거듭 나면 점점 작게 (쌓여 커지지 않게).
  // o: { bus: 'sfx'|'ui'|'music'|'amb', vol, pan, rev(잔향으로 보내는 양), max, gap }. 다 울리면 저절로 정리된다
  grp(name, o = {}) {
    const G = this.g, pos = this.pos;
    this.pos = null;
    if (!G || (!G.offline && G.ctx.state !== 'running')) return null;   // 첫 입력 전(멈춘 시계): 쌓였다가 한꺼번에 터지지 않게 버린다
    const now = this.now();
    let L = this.live.get(name);
    if (!L) this.live.set(name, (L = []));
    for (let i = L.length - 1; i >= 0; i--) if (L[i].end < now) L.splice(i, 1);
    if (L.length >= (o.max || 4) || this.groups.length >= 72) return null;
    let vol = o.vol == null ? 1 : o.vol, pan = o.pan || 0;
    let close = 0;
    for (const v of L) if (now - v.t < (o.gap || 0.09)) close++;
    vol *= Math.pow(0.55, close);
    if (pos) {
      const p = this.place(pos.x, pos.y);
      vol *= p.vol; pan = U.clamp(pan + p.pan, -0.9, 0.9);
      if (vol < 0.02) return null;
    }
    const ctx = G.ctx, gn = ctx.createGain();
    gn.gain.value = vol;
    let node = gn;
    const nodes = [gn];
    if (pan) { const pn = ctx.createStereoPanner(); pn.pan.value = pan; gn.connect(pn); node = pn; nodes.push(pn); }
    const bus = o.bus === 'ui' ? G.u.in : o.bus === 'amb' ? G.a.in : o.bus === 'music' ? (o.to || G.m.in) : G.s.in;
    node.connect(bus);
    if (o.rev) { const sd = ctx.createGain(); sd.gain.value = o.rev; node.connect(sd); sd.connect(o.bus === 'amb' ? G.a.send : G.s.rev); nodes.push(sd); }
    const v = { t: now, end: now + 0.05, out: gn, nodes, name, pan };
    L.push(v);
    this.groups.push(v);
    return v;
  },
  // 묶음에 구운 소리를 하나 튼다 (key 재료 · i 변형 · flip 좌우 뒤집기)
  b(v, key, { vol = 1, rate = 1, delay = 0, i, flip = false, soft = false } = {}) {
    if (!v) return;
    const buf = this.get(key, i, soft);
    if (!buf) return;
    const ctx = this.g.ctx, src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    let node = src;
    if (vol !== 1) { const gg = ctx.createGain(); gg.gain.value = vol; node.connect(gg); node = gg; }
    if (flip && buf.numberOfChannels === 2) {
      const sp = ctx.createChannelSplitter(2), mg = ctx.createChannelMerger(2);
      node.connect(sp); sp.connect(mg, 0, 1); sp.connect(mg, 1, 0); node = mg;
    }
    node.connect(v.out);
    const t = v.t + delay;
    src.start(t);
    v.end = Math.max(v.end, t + buf.duration / rate);
  },
  // 실시간 합성 잡음 (필터 주파수가 f → f2로 움직인다)
  n(v, { dur = 0.2, type = 'bandpass', f = 1000, f2 = 0, q = 1, vol = 0.4, a = 0.005, delay = 0 } = {}) {
    if (!v) return;
    const c = this.g.ctx, t = v.t + delay;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(v.out);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
    v.end = Math.max(v.end, t + dur + 0.05);
  },
  // 실시간 합성 음 (lp: 높은 배음 깎기)
  o(v, { f = 440, f2 = 0, dur = 0.2, type = 'sine', vol = 0.3, a = 0.005, delay = 0, lp = 0 } = {}) {
    if (!v) return;
    const c = this.g.ctx, t = v.t + delay;
    const osc = c.createOscillator(); osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = osc;
    if (lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; osc.connect(fl); node = fl; }
    node.connect(g); g.connect(v.out);
    osc.start(t); osc.stop(t + dur + 0.05);
    v.end = Math.max(v.end, t + dur + 0.05);
  },
  // 톱니가 감기는 '드르륵': n번 · 간격 gap (accel < 1이면 점점 빨라진다)
  ratchet(v, n, gap, { vol = 0.35, delay = 0, accel = 1, rate = 1, soft = false } = {}) {
    let t = delay, d = gap;
    for (let i = 0; i < n; i++) { this.b(v, 'tick', { vol: vol * (0.8 + Math.random() * 0.3), rate: rate * (0.92 + Math.random() * 0.16), delay: t, soft }); t += d; d *= accel; }
  },
  // 덕킹: 큰 타격 · 피격 순간 음악과 환경음을 잠깐 낮춘다 (더 깊은 덕킹이 걸려 있으면 그대로 둔다)
  duck(depth = 0.5, hold = 0.12, rel = 0.45) {
    const G = this.g;
    if (!G) return;
    const t = this.now();
    if (t < this.duckT && depth >= this.duckD) return;
    this.duckT = t + hold + rel * 0.5; this.duckD = depth;
    for (const d of [G.m.duck, G.a.duck]) {
      d.gain.cancelScheduledValues(t);
      d.gain.setValueAtTime(Math.max(depth, Math.min(1, d.gain.value)), t);
      d.gain.linearRampToValueAtTime(depth, t + 0.025);
      d.gain.setTargetAtTime(1, t + 0.025 + hold, rel / 3);
    }
  },
  r(a, b) { return a + Math.random() * (b - a); },

  // ── 매 프레임 (game.js frame): 게임 상태를 읽어 음악 · 환경음 · 믹스를 맞춘다 ──
  update(G, dt) {
    // 재료 굽기: 평소엔 프레임마다 4 ms, 화면이 검게 덮인 동안(맵 전환)엔 넉넉히
    const dark = G.state === 'trans' || (G.wipe && G.wipe.phase === 'hold');
    this.pumpWarm(!this.g ? 2 : dark ? 30 : 4);
    if (!this.g || this.g.offline) return;
    const ctx = this.g.ctx;
    if (G.cam) this.lis = { x: G.cam.x + CFG.VIEW_W / 2, y: G.cam.y + CFG.VIEW_H / 2 };
    const now = ctx.currentTime;
    // 장면: 화면 전환이 덮는 동안 음악 · 환경음이 함께 사라지고, 걷히며 다시 들어온다
    const w = G.wipe, st = G.state;
    let scene = 1;
    if (w) scene = w.phase === 'cover' ? 1 - U.clamp(w.t / CFG.WIPE_TIME, 0, 1) : w.phase === 'hold' ? 0 : U.clamp(w.t / CFG.WIPE_TIME, 0, 1);
    if (st === 'trans') scene = 0;
    const veil = st === 'dead' ? 1 : 0, paused = st === 'paused';
    this.setMix('mScene', this.g.m.scene.gain, scene * (paused ? 0.55 : veil ? 0.45 : 1), now);
    this.setMix('aScene', this.g.a.scene.gain, scene * (paused ? 0.45 : veil ? 0.6 : st === 'menu' ? 0.6 : 1), now);
    this.setMix('mLp', this.g.m.lp.frequency, paused ? 900 : veil ? 520 : 20000, now, 0.12);
    this.setMix('aLp', this.g.a.lp.frequency, paused ? 1200 : veil ? 700 : 20000, now, 0.12);
    // 음악 · 환경음에 문제가 생겨도 게임 루프는 멈추지 않는다 (한 번만 알린다)
    try {
      if (typeof Music !== 'undefined') Music.update(G, dt, now);
      if (typeof Amb !== 'undefined') Amb.update(G, dt, now);
    } catch (e) {
      if (!this.warned) { this.warned = true; console.error('[소리]', e); }
    }
    // 다 울린 묶음 정리
    if (this.groups.length) {
      const keep = [];
      for (const v of this.groups) {
        if (v.end + 0.25 < now) { for (const n of v.nodes) n.disconnect(); }
        else keep.push(v);
      }
      this.groups = keep;
    }
    this.pos = null;
  },
  setMix(k, param, v, now, tc = 0.05) {
    if (this.mix[k] != null && Math.abs(this.mix[k] - v) < 0.002 * Math.max(1, v)) return;
    this.mix[k] = v;
    param.setTargetAtTime(v, now, tc);
  },
  // 맵의 공간 울림 (js/ambience.js가 맵마다 고른다)
  // 충격 응답은 재생 장치의 표본율로 만들어야 한다 (ConvolverNode 제약) — 한 번 만든 것은 다시 쓴다
  setRoom(sec, bright) {
    const G = this.g;
    if (!G) return;
    const sr = G.ctx.sampleRate, key = sec + ':' + bright + ':' + sr;
    if (G.room === key) return;
    G.room = key;
    this.irs = this.irs || new Map();
    const ir = this.irs.get(key);
    if (ir) { G.conv.buffer = ir; return; }
    const o = { bright, seed: Math.round(sec * 10), sr };
    this.bakeAsync(`() => DSP.impulse(${sec}, ${JSON.stringify(o)})`, () => DSP.impulse(sec, o), (buf) => {
      this.irs.set(key, buf);
      if (this.g === G && G.room === key) G.conv.buffer = buf;   // 그사이 다른 방으로 옮겼으면 담아 두기만
    });
  },
  // 지금 울리는 효과음 묶음 수 (시험용)
  stats() {
    const now = this.g ? this.now() : 0;
    return { groups: this.groups.length, active: this.groups.filter((v) => v.end > now).length, hiss: !!this.hiss, bank: this.bank.size };
  },

  // ── 시험용: OfflineAudioContext에 같은 그래프를 만들어 fn이 예약한 소리를 sec초 렌더링한다 ──
  async render(sec, fn, sr = 44100) {
    const saved = { g: this.g, live: this.live, groups: this.groups, tAt: this.tAt, duckT: this.duckT, duckD: this.duckD, mix: this.mix, hiss: this.hiss,
      worker: this.worker, wFail: this.wFail };
    Object.assign(this, { worker: null, wFail: true });   // 렌더링 동안은 이 스레드에서 바로 굽는다 (잔향도 제때 들어가게)
    const ctx = new OfflineAudioContext(2, Math.round(sec * sr), sr);
    this.g = this.build(ctx);
    Object.assign(this, { live: new Map(), groups: [], tAt: 0, duckT: 0, duckD: 1, mix: {}, hiss: null });
    const v = this.gains();
    this.g.out.gain.value = v.out; this.g.m.vol.gain.value = v.music; this.g.a.vol.gain.value = v.amb;
    this.g.s.vol.gain.value = this.g.s.revVol.gain.value = v.sfx; this.g.u.vol.gain.value = v.ui;
    this.g.m.scene.gain.value = 1; this.g.a.scene.gain.value = 1;
    try { await fn(this, ctx); } finally { /* 아래에서 되돌린다 */ }
    const buf = await ctx.startRendering();
    Object.assign(this, saved);
    return buf;
  },

  // ─────────────────────────────────────────────────────────
  // 효과음 — 연호
  // ─────────────────────────────────────────────────────────
  // 낫 3연격: 칼바람 '휙'이 날을 끌고 오고, 날이 공기를 가르는 '샤잉!'이 바로 뒤에 선다 (잔향 없이 짧게).
  // 1타 빠르고 가볍게 · 2타 더 빠르고 세게 · 3타 낮고 크게 (js/audio_dsp.js RING · SWING · HIT)
  slash(step, facing = 1) {
    const s = U.clamp(step | 0, 1, 3), v = this.grp('slash', { max: 3, pan: facing * 0.12 });
    this.b(v, 'swing' + s, { flip: facing < 0, vol: [0, 0.5, 0.55, 0.65][s] });
    this.b(v, 'ring' + s, { vol: [0, 1.0, 1.05, 1.0][s], delay: [0, 0.03, 0.02, 0.07][s], rate: 1 + this.r(-0.025, 0.025) });
  },
  // 적중 '깡!': kind 'flesh' 병사 · 'metal' 기계 보병 · 매 · 보스. step 1~3 (없으면 heavy로 1 또는 3)
  hit(heavy, kind = 'flesh', step = heavy ? 3 : 1) {
    const s = U.clamp(step | 0, 1, 3), v = this.grp('hit', { max: 4 });
    this.b(v, (kind === 'metal' ? 'hitM' : 'hitF') + s, { vol: [0, 1.45, 1.4, 1.5][s], rate: 1 + this.r(-0.03, 0.03) });
    if (s === 3) this.duck(0.62, 0.06, 0.3);
  },
  // 一擊 (연막 · 돌진 · 보스 무방비 첫 타 · 보스 처치)
  execute() {
    const v = this.grp('exec', { max: 2, rev: 0.35 });
    this.b(v, 'exec', { vol: 1 });
    this.duck(0.35, 0.16, 0.6);
  },
  enemyDie(kind = 'flesh') {
    const v = this.grp('kill', { max: 3, rev: 0.15 });
    this.b(v, kind === 'metal' ? 'killM' : 'killF', { vol: 0.85, rate: 1 + this.r(-0.04, 0.04) });
  },
  // 돌진 일격: 낫을 고쳐 쥐는 쇳소리 + 크게 가르는 바람
  blow() {
    const v = this.grp('blow', { max: 2 });
    this.b(v, 'ring2', { vol: 0.32, rate: 1.15 });
    this.b(v, 'swing3', { vol: 0.85, rate: 1.3, delay: 0.02 });
  },
  // 연호가 맞았다 — 피해량에 따라 세 단계
  // (불 · 증기 10~12 · 해동청 12 → 가벼움 · 병사 창 14 → 보통 · 보스 강타 · 폭발 18 이상 → 무거움) · 불 · 증기에 데면 '치익'
  hurt(amount = 10, kind = 'hit') {
    const lv = amount >= 18 ? 3 : amount >= 13 ? 2 : 1;
    const v = this.grp('hurt', { max: 2 });
    this.b(v, 'hurt' + lv, { vol: [0.7, 0.85, 1][lv - 1] });
    if (kind === 'fire' || kind === 'steam') this.b(v, 'steamS', { vol: 0.32, rate: kind === 'fire' ? 1.25 : 0.9 });
    if (lv >= 2) this.duck(lv === 3 ? 0.4 : 0.6, 0.1, 0.4);
  },
  die() {
    const v = this.grp('die', { max: 1, rev: 0.3 });
    this.b(v, 'hurt3', { vol: 0.9 });
    this.b(v, 'jingD', { vol: 0.35, delay: 0.18, rate: 0.9 });
    this.o(v, { f: 150, f2: 40, dur: 1.0, type: 'sine', vol: 0.25 });
    this.duck(0.3, 0.5, 1.2);
  },
  sprayStart() {
    const G = this.g;
    if (!G || this.hiss) return;
    const c = G.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 0.55;
    const hs = c.createBiquadFilter(); hs.type = 'highpass'; hs.frequency.value = 700;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.08);
    const lfo = c.createOscillator(), lg = c.createGain();   // 곰방대 김이 살짝 떨린다
    lfo.frequency.value = 7; lg.gain.value = 260;
    lfo.connect(lg); lg.connect(bp.frequency);
    src.connect(hs); hs.connect(bp); bp.connect(g); g.connect(G.s.in);
    src.start(); lfo.start();
    this.hiss = { src, g, lfo, nodes: [hs, bp, g, lg] };
    const v = this.grp('sprayOn', { max: 1 });
    this.o(v, { f: 90, f2: 60, dur: 0.12, type: 'triangle', vol: 0.15 });
  },
  sprayStop() {
    if (!this.hiss || !this.g) { this.hiss = null; return; }
    const { src, g, lfo, nodes } = this.hiss, t = this.g.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    src.stop(t + 0.2); lfo.stop(t + 0.2);
    src.onended = () => nodes.forEach((n) => n.disconnect());
    this.hiss = null;
  },
  sputter() {
    const v = this.grp('sputter', { max: 2 });
    for (let i = 0; i < 3; i++) this.b(v, 'steamS', { vol: 0.22, rate: 1.5 + i * 0.15, delay: i * 0.07 });
  },
  // 증기 게이지가 다시 쓸 만큼 찼다
  steamReady() {
    const v = this.grp('steamReady', { max: 1, bus: 'ui' });
    this.b(v, 'soeD', { vol: 0.4, rate: 1.5 });
    this.b(v, 'tick', { vol: 0.3, delay: 0.06 });
  },
  jump() { this.n(this.grp('jump', { max: 2 }), { dur: 0.1, f: 600, f2: 1400, q: 1, vol: 0.1 }); },
  doubleJump() {
    const v = this.grp('djump', { max: 2 });
    this.n(v, { dur: 0.22, f: 1600, f2: 3200, q: 0.7, vol: 0.18 });
    this.b(v, 'steamS', { vol: 0.25, rate: 1.4 });
  },
  land() { this.n(this.grp('land', { max: 2 }), { dur: 0.08, type: 'lowpass', f: 500, vol: 0.22 }); },
  wallGrab() {
    const v = this.grp('wall', { max: 2 });
    this.n(v, { dur: 0.07, type: 'lowpass', f: 650, vol: 0.2 });
    this.n(v, { dur: 0.05, type: 'highpass', f: 3000, vol: 0.04, delay: 0.015 });
  },
  wallJump() {
    const v = this.grp('wall', { max: 2 });
    this.n(v, { dur: 0.05, type: 'lowpass', f: 560, vol: 0.22 });
    this.n(v, { dur: 0.16, f: 900, f2: 2200, q: 0.9, vol: 0.13, delay: 0.02 });
  },
  bump() { this.n(this.grp('bump', { max: 1 }), { dur: 0.06, type: 'lowpass', f: 380, vol: 0.15 }); },
  mantle() {
    const v = this.grp('mantle', { max: 1 });
    this.n(v, { dur: 0.12, f: 500, f2: 1100, q: 0.8, vol: 0.12 });
    this.n(v, { dur: 0.06, type: 'lowpass', f: 450, vol: 0.18, delay: 0.15 });
  },
  dash() {
    const v = this.grp('dash', { max: 2 });
    this.n(v, { dur: 0.2, f: 1200, f2: 300, q: 0.7, vol: 0.24 });
    this.b(v, 'steamS', { vol: 0.22, rate: 1.5 });
  },
  sizzle() {
    const v = this.grp('sizzle', { max: 2 });
    this.b(v, 'steamS', { vol: 0.5, rate: 1.2 });
    this.b(v, 'crackle', { vol: 0.35, delay: 0.05 });
  },
  // 곰방대 김이 한꺼번에 터진다
  puff() {
    const v = this.grp('puff', { max: 2 });
    this.b(v, 'steamS', { vol: 0.65, rate: 0.85 });
    this.o(v, { f: 140, f2: 60, dur: 0.2, type: 'sine', vol: 0.3 });
  },
  // 연막 連鎖: 이어 벨수록 가야금 음이 계면조로 올라간다 (+ 한 옥타브 위 겹침 · 작은 쇠)
  chain(n) {
    const v = this.grp('chain', { max: 2, rev: 0.25 });
    const m = 64 + [0, 3, 5, 7, 10, 12, 15, 17][Math.min(n - 1, 7)];
    this.b(v, `gay:${m}:plain`, { vol: 0.6 });
    this.b(v, `gay:${m + 12}:plain`, { vol: 0.22, delay: 0.025 });
    this.b(v, 'soeD', { vol: 0.25, rate: 1.2 });
  },
  // 병사가 창대로 낫을 막았다: 나무 '턱' + 날 끝 '팅'
  guardBlock() {
    const v = this.grp('guard', { max: 3 });
    this.b(v, 'wood', { vol: 0.85 });
    this.b(v, 'ring1', { vol: 0.16, rate: 1.3 });
  },
  // 3타로 방어를 깼다: 창대가 튕겨 나간다
  guardBreak() {
    const v = this.grp('guardBreak', { max: 2 });
    this.b(v, 'wood', { vol: 0.9, rate: 0.8 });
    this.b(v, 'wood', { vol: 0.5, rate: 1.15, delay: 0.07 });
    this.b(v, 'clankL', { vol: 0.32 });
    this.n(v, { dur: 0.16, type: 'lowpass', f: 700, vol: 0.32 });
  },

  // ─────────────────────────────────────────────────────────
  // 환경 · 적
  // ─────────────────────────────────────────────────────────
  explosion() {
    const v = this.grp('boom', { max: 2, rev: 0.4 });
    this.b(v, 'dae', { vol: 1 });
    this.n(v, { dur: 1.1, type: 'lowpass', f: 1400, f2: 90, vol: 0.7, a: 0.004 });
    for (let i = 0; i < 3; i++) this.b(v, 'crackle', { vol: 0.4, delay: 0.1 + i * 0.12 });
    this.b(v, 'steamM', { vol: 0.25, delay: 0.05 });
    this.duck(0.35, 0.2, 0.8);
  },
  ignite() {
    const v = this.grp('ignite', { max: 2 });
    this.n(v, { dur: 0.35, f: 300, f2: 1400, q: 0.6, vol: 0.3, a: 0.03 });
    this.b(v, 'crackle', { vol: 0.35, delay: 0.1 });
  },
  crackle() { this.b(this.grp('crackle', { max: 3, gap: 0.05 }), 'crackle', { vol: 0.3 }); },
  torchRelight() {
    const v = this.grp('relight', { max: 2 });
    this.n(v, { dur: 0.3, f: 400, f2: 900, q: 0.8, vol: 0.1, a: 0.05 });
    this.b(v, 'crackle', { vol: 0.2, delay: 0.08 });
  },
  // 병사가 연호를 봤다 '!': 채편 '덕' + 막은 쇠
  alert() {
    const v = this.grp('alert', { max: 2 });
    this.b(v, 'deok', { vol: 0.55 });
    this.b(v, 'soeD', { vol: 0.35, delay: 0.06 });
  },
  // 수상하다 '?': 가야금이 밀어 올리며 묻는 소리
  suspicious() { this.b(this.grp('susp', { max: 2 }), 'gay:71:scoop', { vol: 0.42 }); },
  thrust() {
    const v = this.grp('thrust', { max: 3 });
    this.b(v, 'swing1', { vol: 0.35, rate: 1.3 });
  },
  windup() { this.ratchet(this.grp('windup', { max: 3 }), 2, 0.06, { vol: 0.25, rate: 0.75 }); },
  cough() { this.n(this.grp('cough', { max: 2 }), { dur: 0.07, f: 500, q: 3, vol: 0.05 }); },
  // 경보: 병사가 손징을 두드린다
  shout() { this.b(this.grp('shout', { max: 2, rev: 0.25 }), 'jingS', { vol: 0.55 }); },
  // 증기 기적
  alarm() { this.b(this.grp('alarm', { max: 2, rev: 0.35 }), 'whistle', { vol: 0.5 }); },
  gong() { this.b(this.grp('gong', { max: 2, rev: 0.35 }), 'jing', { vol: 0.75 }); },

  // ── 잠입·탈출 (맵 4) ──
  hackHit() {
    const v = this.grp('hack', { max: 2 });
    this.b(v, 'clankL', { vol: 0.65 });
    this.b(v, 'ring2', { vol: 0.28, rate: 0.9 });
  },
  coreBreak() {
    const v = this.grp('core', { max: 1, rev: 0.4 });
    this.b(v, 'clankH', { vol: 0.85 });
    this.b(v, 'exec', { vol: 0.55, rate: 0.8 });
    this.n(v, { dur: 0.6, type: 'highpass', f: 2400, f2: 900, vol: 0.3, a: 0.003 });
    this.b(v, 'steamL', { vol: 0.55, delay: 0.1 });
    this.duck(0.35, 0.3, 0.8);
  },
  ventOpen() {
    const v = this.grp('vent', { max: 1, rev: 0.3 });
    this.b(v, 'latch', { vol: 0.5 });
    this.b(v, 'steamL', { vol: 0.75, delay: 0.08 });
    this.n(v, { dur: 1.6, type: 'lowpass', f: 300, f2: 1800, vol: 0.35, a: 0.3 });
  },
  // 컷신: 곰방대 연기를 환풍구에 길게 불어넣는다
  ventBlow(dur = 1) { this.n(this.grp('ventBlow', { max: 1 }), { dur, f: 2300, f2: 1600, q: 0.55, vol: 0.16, a: 0.1 }); },
  whoosh() { this.n(this.grp('whoosh', { max: 2 }), { dur: 0.75, f: 280, f2: 1300, q: 0.6, vol: 0.12, a: 0.28 }); },
  // 해시계가 올라올 때: 조금 작은 징
  timerStart() { this.b(this.grp('timer', { max: 1, rev: 0.35 }), 'jing', { vol: 0.42, rate: 1.25 }); },
  // 해시계 초침: 나무 '똑 · 딱'. 경고 구간은 높고 크게 + 작은 쇠
  tick(warn, alt) {
    const v = this.grp('clock', { max: 2 });
    this.b(v, 'wood', { vol: warn ? 0.5 : 0.22, rate: alt ? 1.3 : 1.55 });
    if (warn) this.b(v, 'soeD', { vol: 0.12, rate: 1.4 });
  },
  lift(up) {
    const v = this.grp('lift', { max: 2 });
    this.b(v, 'chff', { vol: 0.42, rate: up ? 1.1 : 0.9 });
    this.b(v, 'tick', { vol: 0.22, delay: 0.05 });
  },
  // 기계 보병 기동: 김 + 차오르는 모터 + 톱니 + 눈이 켜지는 소리
  mechWake() {
    const v = this.grp('mechWake', { max: 2 });
    this.b(v, 'steamM', { vol: 0.4 });
    this.o(v, { f: 70, f2: 260, dur: 0.7, type: 'sawtooth', vol: 0.05, delay: 0.08, lp: 900 });
    this.ratchet(v, 4, 0.07, { vol: 0.25, delay: 0.1, accel: 0.85 });
    this.o(v, { f: 880, f2: 1320, dur: 0.12, type: 'sine', vol: 0.04, delay: 0.3 });
  },
  mechStep() {
    const v = this.grp('mechStep', { max: 3 });
    this.b(v, 'clankM', { vol: 0.4, rate: 0.8 });
    this.b(v, 'kung', { vol: 0.5, rate: 0.8 });
  },
  hide(out) { this.n(this.grp('hide', { max: 1 }), { dur: 0.16, f: out ? 1700 : 1200, q: 0.8, vol: 0.11 }); },
  steamWarn() {
    const v = this.grp('steamWarn', { max: 2 });
    for (let i = 0; i < 3; i++) this.b(v, 'steamS', { vol: 0.22, rate: 1.3, delay: i * 0.1 });
  },
  steamJet() { this.b(this.grp('steamJet', { max: 2 }), 'steamM', { vol: 0.65 }); },
  // 경첩이 삐걱인다: 마찰로 끊어졌다 붙었다 하는 톱니파
  creak() {
    const v = this.grp('creak', { max: 2 });
    if (!v) return;
    const c = this.g.ctx, t = v.t;
    const osc = c.createOscillator(); osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t); osc.frequency.linearRampToValueAtTime(128, t + 0.4);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 2.5;
    const g = c.createGain(), am = c.createOscillator(), ag = c.createGain();
    am.type = 'square'; am.frequency.value = 23; ag.gain.value = 0.02;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.03, t + 0.05); g.gain.linearRampToValueAtTime(0.0001, t + 0.42);
    am.connect(ag); ag.connect(g.gain);
    osc.connect(bp); bp.connect(g); g.connect(v.out);
    osc.start(t); am.start(t); osc.stop(t + 0.45); am.stop(t + 0.45);
    v.end = t + 0.45;
  },
  // 스테이지 입구 · 출구 문 (js/flow.js): 빗장이 풀리고, 톱니가 감기며, 김이 빠지고, 경첩이 삐걱인다
  doorOpen() {
    const v = this.grp('door', { max: 2, rev: 0.25 });
    this.b(v, 'latch', { vol: 0.75 });
    this.b(v, 'chff', { vol: 0.45, delay: 0.06 });
    this.ratchet(v, 6, 0.05, { vol: 0.3, delay: 0.14 });
    this.b(v, 'steamM', { vol: 0.35, delay: 0.12 });
    this.creak();
  },
  // 문이 쾅 닫힌다: 묵직한 쇠 + 낮은 울림 + 빗장
  doorShut() {
    const v = this.grp('doorShut', { max: 2, rev: 0.3 });
    this.b(v, 'dae', { vol: 0.55, rate: 1.3 });
    this.b(v, 'clankH', { vol: 0.55 });
    this.b(v, 'latch', { vol: 0.45, delay: 0.14 });
    this.duck(0.6, 0.08, 0.4);
  },
  // 화면 전환: 붓이 쓸고 지나가는 소리
  wipe() { this.n(this.grp('wipe', { max: 1 }), { dur: 0.75, f: 900, f2: 260, q: 0.6, vol: 0.1, a: 0.12 }); },
  crumble() {
    const v = this.grp('crumble', { max: 2 });
    this.n(v, { dur: 0.5, type: 'lowpass', f: 900, f2: 200, vol: 0.32 });
    for (let i = 0; i < 3; i++) this.b(v, 'wood', { vol: 0.3, rate: this.r(0.5, 0.8), delay: i * 0.06 });
    this.b(v, 'tile', { vol: 0.2, delay: 0.1 });
  },
  // 관문이 열린다: 빗장 → 쇠사슬이 감기며 김이 빠지고 → 쇠가 맑게 '開'
  gateOpen() {
    const v = this.grp('gate', { max: 1, rev: 0.3 });
    this.b(v, 'latch', { vol: 0.7 });
    this.b(v, 'clankM', { vol: 0.35 });
    this.ratchet(v, 8, 0.1, { vol: 0.3, delay: 0.15 });
    this.b(v, 'steamM', { vol: 0.4, delay: 0.1 });
    this.b(v, 'soe', { vol: 0.35, delay: 0.75 });
  },

  // ─────────────────────────────────────────────────────────
  // 스테이지 클리어: 징 + 북 '덩 · 쿵' + 가야금 평조 가락이 올라가며 맺는다 (출구 문이 열릴 때 · 맵 4 정문을 나설 때)
  // ─────────────────────────────────────────────────────────
  stageClear() {
    const v = this.grp('clear', { max: 1, rev: 0.4 });
    if (!v) return;
    this.b(v, 'jing', { vol: 0.62 });
    this.b(v, 'buk', { vol: 0.8 });
    this.b(v, 'deok', { vol: 0.45 });
    this.b(v, 'kung', { vol: 0.6, delay: 0.36 });
    [55, 57, 60, 62, 64, 67].forEach((m, i) => this.b(v, `gay:${m}:${i === 5 ? 'vib' : 'plain'}`, { vol: i === 5 ? 0.6 : 0.42, delay: 0.5 + i * 0.075 }));
    if (typeof Music !== 'undefined') Music.onClear();
  },
  escape() { this.stageClear(); },

  // ─────────────────────────────────────────────────────────
  // UI (효과음보다 작게)
  // ─────────────────────────────────────────────────────────
  select() { this.b(this.grp('uiSel', { bus: 'ui', max: 2, gap: 0.04 }), 'tick', { vol: 0.5, rate: 1.15 }); },
  menuOk() {
    const v = this.grp('uiOk', { bus: 'ui', max: 1 });
    this.b(v, 'latch', { vol: 0.6 });
    this.b(v, 'soeD', { vol: 0.22, rate: 1.3, delay: 0.04 });
  },
  // 메뉴가 열린다: 톱니가 짧게 감긴다
  menuOpen() {
    const v = this.grp('uiOpen', { bus: 'ui', max: 1 });
    this.ratchet(v, 5, 0.055, { vol: 0.42, accel: 0.82 });
    this.b(v, 'steamS', { vol: 0.15, rate: 1.4, delay: 0.12 });
  },
  // 메뉴가 닫힌다: 압력이 '칙' 풀린다
  menuClose() {
    const v = this.grp('uiClose', { bus: 'ui', max: 1 });
    this.b(v, 'steamS', { vol: 0.3, rate: 1.1 });
    this.b(v, 'latch', { vol: 0.3, rate: 0.9 });
  },
  // 소리 설정 막대: 값에 따라 높낮이가 다른 '틱'
  slider(val) { this.b(this.grp('uiSlider', { bus: 'ui', max: 2, gap: 0.03 }), 'tick', { vol: 0.45, rate: 0.75 + val * 0.7 }); },

  // ─────────────────────────────────────────────────────────
  // 보스전 (맵 5) — 상태 변화 알림 · 그로기 음악은 js/music.js
  // ─────────────────────────────────────────────────────────
  // 결계에 낫이 튕긴다: 맑은 그릇 종 '팅~' (살을 벤 '퍽'과 확실히 다르게)
  bossClang() {
    const v = this.grp('bossClang', { max: 2, rev: 0.35 });
    this.b(v, 'bellB', { vol: 0.7, rate: 1 + this.r(-0.03, 0.03) });
    this.b(v, 'latch', { vol: 0.18, rate: 1.4 });
  },
  // 결계가 깨진다: 一擊 같은 충격 + 염주 알이 흩어지는 방울 소리 + 큰 징
  bossBreak() {
    const v = this.grp('bossBreak', { max: 1, rev: 0.4 });
    this.b(v, 'exec', { vol: 0.5, rate: 1.1 });
    for (let i = 0; i < 6; i++) this.b(v, 'bellS', { vol: 0.22, rate: this.r(0.9, 1.4), delay: 0.04 + i * 0.05 });
    this.b(v, 'jing', { vol: 0.7, delay: 0.05 });
    this.duck(0.4, 0.2, 0.6);
  },
  // 결계가 다시 선다: 종 세 음이 차례로 피어오른다
  bossReform() {
    const v = this.grp('bossReform', { max: 1, rev: 0.4 });
    [1, 1.26, 1.5].forEach((r, i) => this.b(v, 'bellB', { vol: 0.28, rate: r, delay: i * 0.08 }));
    this.n(v, { dur: 0.6, f: 1200, f2: 3000, q: 0.8, vol: 0.06, a: 0.4 });
  },
  // 석장 고리가 짤랑이며 김이 차오른다 (공격 준비)
  bossRaise() {
    const v = this.grp('bossRaise', { max: 2 });
    for (let i = 0; i < 3; i++) this.b(v, 'bellS', { vol: 0.2, rate: 1 + i * 0.1, delay: i * 0.07 });
    this.n(v, { dur: 0.45, f: 900, f2: 2400, q: 0.8, vol: 0.1, a: 0.1 });
  },
  bossSlam() {
    const v = this.grp('bossSlam', { max: 2, rev: 0.35 });
    this.b(v, 'dae', { vol: 0.95 });
    this.b(v, 'clankH', { vol: 0.6 });
    this.n(v, { dur: 0.35, type: 'lowpass', f: 700, f2: 150, vol: 0.4 });
    this.duck(0.4, 0.12, 0.5);
  },
  bossThrow() {
    const v = this.grp('bossThrow', { max: 2 });
    this.b(v, 'swing2', { vol: 0.5, rate: 1.2 });
    this.b(v, 'bellS', { vol: 0.14 });
  },
  bossDash() {
    const v = this.grp('bossDash', { max: 2 });
    this.b(v, 'steamM', { vol: 0.55 });
    this.b(v, 'swing3', { vol: 0.55, rate: 0.8 });
    this.o(v, { f: 160, f2: 80, dur: 0.25, type: 'sawtooth', vol: 0.08, lp: 600 });
  },
  bossVent() { this.b(this.grp('bossVent', { max: 2 }), 'steamS', { vol: 0.5, rate: 0.85 }); },
  // 사자후를 들이쉰다: 김이 차오르고 낮은 울림이 올라간다
  bossInhale(dur = 1) {
    const v = this.grp('bossInhale', { max: 1 });
    this.n(v, { dur, f: 400, f2: 1600, q: 0.7, vol: 0.18, a: dur * 0.8 });
    this.o(v, { f: 60, f2: 95, dur, type: 'sine', vol: 0.2, a: dur * 0.7 });
  },
  // 사자후: 대고 + 짐승처럼 긁는 저음 + 징 + 몰아치는 바람
  bossRoar() {
    const v = this.grp('bossRoar', { max: 1, rev: 0.4 });
    this.b(v, 'dae', { vol: 0.9 });
    this.o(v, { f: 140, f2: 70, dur: 1.2, type: 'sawtooth', vol: 0.12, a: 0.02, lp: 900 });
    this.o(v, { f: 210, f2: 100, dur: 1.1, type: 'sawtooth', vol: 0.07, lp: 1200 });
    this.n(v, { dur: 1.0, type: 'lowpass', f: 1200, f2: 300, vol: 0.5, a: 0.02 });
    this.b(v, 'jing', { vol: 0.45, rate: 0.8, delay: 0.05 });
    this.duck(0.25, 0.8, 1.0);
  },
  // 말라카이가 깨어난다: 낮은 기계 울림이 차오르고 톱니가 돌기 시작한다
  bossWake() {
    const v = this.grp('bossWake', { max: 1, rev: 0.3 });
    this.o(v, { f: 55, f2: 70, dur: 1.4, type: 'sine', vol: 0.4, a: 0.3 });
    this.ratchet(v, 8, 0.11, { vol: 0.28, accel: 0.85, rate: 0.8 });
    this.b(v, 'dae', { vol: 0.55, delay: 0.1 });
    this.b(v, 'steamM', { vol: 0.32, delay: 0.3 });
  },
  bossCrack() {
    const v = this.grp('bossCrack', { max: 1 });
    this.b(v, 'clankM', { vol: 0.55 });
    this.n(v, { dur: 0.3, type: 'highpass', f: 2200, vol: 0.3, a: 0.002 });
  },
  // 쓰러진다: 큰 징 + 길게 빠지는 김 + 멎어 가는 기계
  bossDie() {
    const v = this.grp('bossDie', { max: 1, rev: 0.5 });
    this.b(v, 'jing', { vol: 0.95 });
    this.b(v, 'steamL', { vol: 0.4, delay: 0.2 });
    this.o(v, { f: 70, f2: 30, dur: 2.0, type: 'sine', vol: 0.3, a: 0.05 });
  },
  // 천수불의 손이 내려칠 자리를 고른다: 올라가는 기계음 + 톱니
  handWarn() {
    const v = this.grp('handWarn', { max: 2 });
    this.o(v, { f: 240, f2: 420, dur: 0.6, type: 'sawtooth', vol: 0.035, a: 0.2, lp: 1400 });
    this.ratchet(v, 5, 0.1, { vol: 0.2, rate: 0.7 });
  },
  handSlam() {
    const v = this.grp('handSlam', { max: 2, rev: 0.35 });
    this.b(v, 'dae', { vol: 1 });
    this.b(v, 'clankH', { vol: 0.75, rate: 0.8 });
    this.duck(0.38, 0.12, 0.5);
  },
  // 잡념이 차오른다 (결계): 반을 넘을 때 · 거의 찼을 때 맑은 풍경 소리 — 높을수록 높고 겹친다
  focus(lv) {
    const v = this.grp('focus', { bus: 'ui', max: 2, rev: 0.3 });
    this.b(v, 'bellW', { vol: lv >= 2 ? 0.5 : 0.38, rate: lv >= 2 ? 1.26 : 1 });
    if (lv >= 2) this.b(v, 'bellW', { vol: 0.32, rate: 1.5, delay: 0.11 });
  },
  beadPing() { this.b(this.grp('bead', { max: 4, gap: 0.05 }), 'bellS', { vol: 0.16, rate: this.r(1, 1.3) }); },
  // 결투장 쇠문: 쇠사슬이 풀리며 떨어진다 → 바닥에 박히는 쾅 → 김을 뿜으며 감겨 올라간다
  gateDrop() {
    const v = this.grp('gateDrop', { max: 2 });
    this.ratchet(v, 5, 0.045, { vol: 0.28, rate: 1.2 });
    this.n(v, { dur: 0.28, f: 2400, f2: 900, q: 1.4, vol: 0.1, a: 0.02 });
  },
  gateSlam() {
    const v = this.grp('gateSlam', { max: 2, rev: 0.4 });
    this.b(v, 'dae', { vol: 0.9 });
    this.b(v, 'clankH', { vol: 0.8 });
    this.b(v, 'clankM', { vol: 0.35, delay: 0.05 });
    this.duck(0.4, 0.15, 0.6);
  },
  gateRise() {
    const v = this.grp('gateRise', { max: 1 });
    this.b(v, 'steamL', { vol: 0.45 });
    this.ratchet(v, 10, 0.13, { vol: 0.22, rate: 0.85 });
  },

  // ─────────────────────────────────────────────────────────
  // 맵 6 기계 해동청 · 골목 틈
  // ─────────────────────────────────────────────────────────
  falconScreech() {
    const v = this.grp('screech', { max: 2, rev: 0.25 });
    this.o(v, { f: 2300, f2: 3400, dur: 0.09, type: 'sawtooth', vol: 0.05, lp: 4500 });
    this.o(v, { f: 3300, f2: 1700, dur: 0.42, type: 'sawtooth', vol: 0.06, delay: 0.08, lp: 4500 });
    this.n(v, { dur: 0.4, f: 3600, f2: 2400, q: 4, vol: 0.05, delay: 0.08 });
  },
  // 매방울: 겨냥하는 동안 짤랑인다
  falconBell(soft) { this.b(this.grp('fbell', { max: 2, gap: 0.05 }), 'bellS', { vol: soft ? 0.1 : 0.2, rate: 2.0 }); },
  falconDive() {
    const v = this.grp('fdive', { max: 2 });
    this.n(v, { dur: 0.45, f: 700, f2: 3200, q: 0.8, vol: 0.22, a: 0.04 });
    this.b(v, 'swing3', { vol: 0.4, rate: 1.4 });
  },
  falconFlap() {
    const v = this.grp('flap', { max: 3 });
    for (let i = 0; i < 2; i++) this.n(v, { dur: 0.09, type: 'lowpass', f: 700, vol: 0.13, delay: i * 0.13 });
  },
  // 쳐내기: 놋쇠가 튕긴다
  falconParry() {
    const v = this.grp('fparry', { max: 2 });
    this.b(v, 'clankL', { vol: 0.5, rate: 1.2 });
    this.b(v, 'ring1', { vol: 0.32 });
  },
  falconCrash() {
    const v = this.grp('fcrash', { max: 2 });
    this.b(v, 'clankM', { vol: 0.5 });
    for (let i = 0; i < 3; i++) this.b(v, 'tile', { vol: 0.25, delay: 0.05 + i * 0.06 });
  },
  falconDie() {
    const v = this.grp('fdie', { max: 2, rev: 0.3 });
    this.b(v, 'killM', { vol: 0.6 });
    this.o(v, { f: 1900, f2: 700, dur: 0.35, type: 'sawtooth', vol: 0.04, lp: 3500 });
  },
  roofFall() {
    const v = this.grp('roofFall', { max: 1 });
    for (let i = 0; i < 4; i++) this.b(v, 'tile', { vol: 0.28, delay: i * 0.05 });
    this.n(v, { dur: 1.0, f: 1400, f2: 300, q: 0.7, vol: 0.2, a: 0.1 });
  },
  tileSlip() { this.b(this.grp('tileSlip', { max: 2 }), 'tile', { vol: 0.28 }); },
};
SFX.loadSettings();
SFX.warm(SFX.CORE);                       // 첫 입력 전부터 굽기 시작한다 — 자주 쓰는 것 먼저,
SFX.warm(Object.keys(SFX.RECIPES));       // 그다음 나머지 효과음 재료 전부 (처음 낼 때 멈칫하지 않게)
