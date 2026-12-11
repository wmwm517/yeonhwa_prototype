'use strict';
// ─────────────────────────────────────────────────────────────
// 배경음악 — 가야금 · 태평소 · 장구 · 북 · 징 + 기어 · 증기 피스톤 · 쇠 (모두 코드로 합성: js/audio_dsp.js)
//
// 게임 상태를 매 프레임 읽어(SFX.update → Music.update) 지금 어울리는 곡(cue)을 고르고, 바뀌면 겹쳐 넘긴다.
//   menu       메인 화면 — 평조 가야금 홀로, 시계 톱니
//   explore    탐험 — 가야금 가락 · 낮은 기계 저음(드론) · 가는 톱니 · 이따금 피스톤. 병사가 수상히 여기면 심장 같은 '쿵'
//              (맵 5 원당은 어둡게: 낮은 음역 · 징 · 풍경. 클리어 뒤에는 잔잔하게)
//   combat     전투 — 자진모리 장단(장구 · 북) · 가야금 막은 소리 반복 · 빠른 가락 · 꽹과리(쇠) · 톱니 · 피스톤
//   escape     맵 4 탈출 — 휘모리(더 빠름) · 태평소 짧은 가락. 해시계가 줄면 더 빠르고 쇠가 촘촘해진다
//   bossIntro  말라카이 조우 컷신 — 대고 굴림 · 징 · 태평소 부름 (컷신 시각에 맞춘다)
//   boss       말라카이 — 1 · 2페이즈 자진모리(점점 빠르게) · 3페이즈 휘모리(가끔 한 박을 빼 비틀거린다).
//              대고 · 태평소 · 징 + 박자와 어긋나는 기계 피스톤(엇박). 그로기: 북 · 태평소가 끊기고 징이 크게 울리며
//              가야금 떠는 소리가 내려가고 저음 기계가 멎어 든다. 회복: 태평소가 치솟고 북테 굴림 → 다시 장단.
//              페이즈가 바뀌면: 징 + 대고 + 태평소 긴 소리, 잠깐 멈췄다 새 빠르기로.
// 클리어 순간에는 음악을 잠깐 비워 클리어 소리(SFX.stageClear)가 들리게 하고, 화면 전환이 덮으면 함께 사라진다(audio.js).
//
// 박자는 Web Audio 시계로 미리 예약한다 (0.3초 앞) — 프레임이 끊겨도 흔들리지 않는다.
// 곡마다 악기 묶음(str 현 · wind 관 · drum 북 · gong 징 · metal 쇠 · drone 저음) 볼륨을 따로 움직인다.
// ─────────────────────────────────────────────────────────────
const Music = (() => {
  const LOOK = 0.3;
  const SCALE = { k: [0, 3, 5, 7, 10], p: [0, 2, 5, 7, 9] };   // 계면조 (라도레미솔) · 평조 (솔라도레미)
  // 맵마다 으뜸음(MIDI) · 선법 · 빠르기 (탐험 4분음 · 전투 자진모리 점4분음)
  const KEYS = {
    menu: { tonic: 55, mode: 'p', bpm: 58 },
    bridge: { tonic: 52, mode: 'k', bpm: 66, cbpm: 100 },
    garden: { tonic: 55, mode: 'p', bpm: 62, cbpm: 96 },
    hall: { tonic: 50, mode: 'k', bpm: 60, cbpm: 104 },
    escape: { tonic: 50, mode: 'k', bpm: 56, cbpm: 104, ebpm: 148 },
    temple: { tonic: 50, mode: 'k', bpm: 50, cbpm: 96, dark: true },
    roof: { tonic: 57, mode: 'k', bpm: 70, cbpm: 104 },
  };
  const keyOf = (id) => KEYS[id] || KEYS.bridge;

  // 태평소 가락 (D 계면: D4 라 · F 도 · G 레 · A 미 · C 솔). [MIDI, 초, { scoop 꺾어 올림 · vib 떨기 · fall 끝 꺾어 내림 · acc 세게 }]
  const TAEP = {
    call: [[69, 1.2, { scoop: 1, vib: 1 }], [72, 0.35], [74, 1.5, { acc: 1, vib: 1, fall: 1 }]],
    b1a: [[69, 0.45, { scoop: 1 }], [72, 0.22], [74, 0.9, { vib: 1 }], [72, 0.25], [69, 0.3], [67, 0.8, { fall: 1 }]],
    b1b: [[74, 0.4, { scoop: 1, acc: 1 }], [72, 0.25], [69, 0.25], [72, 0.3], [69, 1.1, { vib: 1, fall: 1 }]],
    b2a: [[74, 0.3, { acc: 1 }], [77, 0.7, { vib: 1 }], [74, 0.25], [72, 0.25], [74, 1.0, { vib: 1, fall: 1 }]],
    b2b: [[79, 0.6, { scoop: 1, acc: 1, vib: 1 }], [77, 0.25], [74, 0.25], [72, 0.25], [74, 0.25], [69, 1.0, { vib: 1, fall: 1 }]],
    b3a: [[74, 0.18, { acc: 1 }], [77, 0.18], [74, 0.18], [72, 0.18], [74, 0.55, { vib: 1 }], [72, 0.18], [69, 0.18], [72, 0.75, { fall: 1 }]],
    b3b: [[81, 0.7, { scoop: 1, acc: 1, vib: 1 }], [79, 0.18], [77, 0.18], [74, 0.18], [77, 0.18], [74, 0.9, { vib: 1, fall: 1 }]],
    rise: [[62, 0.2, { scoop: 1 }], [67, 0.18], [69, 0.18], [72, 0.18], [74, 1.2, { acc: 1, vib: 1 }]],
    sting: [[74, 0.25, { scoop: 1 }], [79, 1.7, { acc: 1, vib: 1, fall: 1 }]],
    e1: [[74, 0.3, { acc: 1 }], [72, 0.15], [69, 0.15], [72, 0.3], [74, 0.6, { vib: 1, fall: 1 }]],
    e2: [[69, 0.3, { scoop: 1 }], [72, 0.15], [74, 0.15], [77, 0.3], [74, 0.7, { vib: 1, fall: 1 }]],
  };
  const BOSS_TAEP = ['call', 'b1a', 'b1b', 'b2a', 'b2b', 'b3a', 'b3b', 'rise', 'sting'];
  // 효과음이 쓰는 가야금 음 (連鎖 · 클리어) — 맵이 바뀌어도 버리지 않는다
  const SFX_GAY = [];
  for (const d of [0, 3, 5, 7, 10, 12, 15, 17]) SFX_GAY.push(`gay:${64 + d}:plain`, `gay:${76 + d}:plain`);
  [55, 57, 60, 62, 64].forEach((m) => SFX_GAY.push(`gay:${m}:plain`));
  SFX_GAY.push('gay:67:vib', 'gay:71:scoop');

  // ── 음 고르기 ─────────────────────────────────────────
  const mod5 = (d) => ((d % 5) + 5) % 5;
  const deg = (p, d) => p.tonic + 12 * Math.floor(d / 5) + SCALE[p.mode][mod5(d)];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const rnd = (a, b) => a + Math.random() * (b - a);
  // 농현: 계면조는 '미'를 떨고 '레'가 내려갈 때 꺾는다 · 평조는 '도'를 떨고 '레'가 내려갈 때 꺾는다. 맺는 긴 음은 떤다
  function orn(p, d, next, long) {
    const k = mod5(d), shake = p.mode === 'k' ? 3 : 2, bend = p.mode === 'k' ? 2 : 3;
    if (k === bend && next != null && next < d) return 'fall';
    if (long && (k === shake || next == null)) return 'vib';
    return 'plain';
  }
  // 가락 하나: 리듬 조각 둘을 잇고, 올라갔다 내려오며, 으뜸음이나 '미'에서 맺는다. 단위는 박자 칸(step)
  function melody(p, lo, hi, cells) {
    const rh = [...pick(cells), ...pick(cells)], n = rh.length;
    const peak = 1 + Math.floor(Math.random() * Math.max(1, n - 2));
    let d = Math.round(rnd(lo + 1, (lo + hi) / 2)), at = 0;
    const out = [];
    for (let j = 0; j < n; j++) {
      out.push({ at, d, len: rh[j] });
      at += rh[j];
      const dir = j < peak ? 1 : -1, r = Math.random();
      d = U.clamp(d + (r < 0.55 ? dir : r < 0.75 ? 2 * dir : r < 0.88 ? -dir : 0), lo, hi);
    }
    const last = out[n - 1], stable = p.mode === 'k' ? [0, 3] : [0, 2];
    let best = last.d, bd = 99;
    for (let x = lo; x <= hi; x++) if (stable.includes(mod5(x)) && Math.abs(x - last.d) < bd) { bd = Math.abs(x - last.d); best = x; }
    last.d = best;
    const longest = Math.max(...rh);
    out.forEach((o, j) => { o.o = orn(p, o.d, j < n - 1 ? out[j + 1].d : null, o.len >= Math.max(3, longest)); });
    return { notes: out, len: at };
  }
  // 이 가락 범위에서 나올 수 있는 가야금 음 (미리 굽기)
  function melKeys(p, lo, hi, set) {
    for (let d = lo; d <= hi; d++) {
      const m = deg(p, d);
      set.add(`gay:${m}:plain`); set.add(`gay:${m}:vib`);
      if (mod5(d) === (p.mode === 'k' ? 2 : 3)) set.add(`gay:${m}:fall`);
    }
    return set;
  }

  // ── 리듬 조각 (칸 수) ─────────────────────────────────
  const CELLS_SLOW = [[2, 2, 4], [1, 1, 2, 4], [3, 1, 4], [2, 1, 1, 4], [4, 2, 2], [1, 1, 1, 1, 4], [2, 2, 2, 2]];   // 8분음 칸
  const CELLS_FAST = [[1, 1, 1, 3], [2, 1, 3], [1, 2, 3], [3, 3], [1, 1, 1, 1, 2], [2, 1, 1, 2]];                   // 자진모리 3분박 칸

  // 장구 장단 (D 덩 = 쿵+덕 · K 쿵 · d 덕 · . 쉼)
  const JAJIN = 'D.dK.d.KdK..', JAJIN_FILL = 'D.dK.dDKdDdd';
  const HWI = 'D.ddK.d.', HWI_FILL = 'D.ddDdDd';

  const M = {
    cur: null, old: [], live: 0, sync: false, G: null,
    mapRef: null, mapId: null, combatT: 0, tension: 0, calm: false, quietUntil: 0,
    bossSeen: null, focusLv: 0,

    phraseNotes(id) { return TAEP[id] || null; },

    // ── 소리 하나 예약 ───────────────────────────────────
    // 아직 구워지지 않은 재료는 (실시간이면) 굽는 줄 앞에 세우고 다른 변형을 쓰거나 이번엔 건너뛴다 — 프레임이 멈추지 않게
    buf(key, i) {
      const e = SFX.slot(key);
      if (!e) return null;
      const n = e.bufs.length;
      if (i == null) i = n > 1 ? (e.rr + 1 + Math.floor(Math.random() * (n - 1))) % n : 0;
      i = Math.min(i, n - 1);
      if (!e.bufs[i]) {
        if (this.sync && !e.file) e.bufs[i] = SFX.toBuf(e.R[1](i));
        else {
          if (e.file) { const j = e.bufs.findIndex(Boolean); if (j < 0) return null; e.rr = j; return e.bufs[j]; }
          if (!SFX.warmQ.some((q) => q[0] === key && q[1] === i)) SFX.warmQ.unshift([key, i]);
          const j = e.bufs.findIndex(Boolean);
          if (j < 0) return null;
          i = j;
        }
      }
      e.rr = i;
      return e.bufs[i];
    },
    play(cue, inst, key, t, { vol = 1, rate = 1, pan = 0, i } = {}) {
      const g = SFX.g;
      if (!g || g.ctx !== cue.ctx || vol <= 0.001 || (!g.offline && g.ctx.state !== 'running')) return;
      const b = this.buf(key, i);
      if (!b) return;
      const ctx = g.ctx, src = ctx.createBufferSource(), gn = ctx.createGain();
      src.buffer = b;
      src.playbackRate.value = rate;
      gn.gain.value = vol;
      src.connect(gn);
      let node = gn;
      if (pan) { const pn = ctx.createStereoPanner(); pn.pan.value = pan; gn.connect(pn); node = pn; }
      node.connect(cue.inst[inst]);
      src.start(Math.max(t, ctx.currentTime));
      this.live++;
      src.onended = () => { this.live--; src.disconnect(); gn.disconnect(); if (node !== gn) node.disconnect(); };
    },
    gay(cue, m, o, t, vol, pan = -0.18) { this.play(cue, 'str', `gay:${m}:${o}`, t + rnd(0, 0.012), { vol: vol * rnd(0.88, 1.05), pan }); },
    // 장구 한 칸
    jang(cue, ch, t, acc = 1) {
      if (ch === 'D' || ch === 'K') this.play(cue, 'drum', 'kung', t, { vol: 0.5 * acc, pan: -0.12 });
      if (ch === 'D' || ch === 'd') this.play(cue, 'drum', 'deok', t, { vol: (ch === 'D' ? 0.4 : 0.3) * acc, pan: 0.16 });
    },

    // ── 저음 기계 (실시간 발진기) — 낮은 으뜸음 + 5도, 필터가 천천히 숨 쉬고 (보스는 떨림) ──
    drone(cue, midi, { vol = 0.05, lp = 260, saw = 0.5, trem = 0, fade = 2 } = {}) {
      const ctx = cue.ctx, t = ctx.currentTime, nodes = [], oscs = [];
      const out = ctx.createGain(); out.gain.value = 0.0001; out.gain.setTargetAtTime(vol, t, fade / 3);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 1.6;
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 0.07; lg.gain.value = lp * 0.35; lfo.connect(lg); lg.connect(f.frequency);
      nodes.push(out, f, lfo, lg);
      const DET = [0, 6, -4];
      for (const [m, type, a, det] of [[midi, 'sawtooth', saw, DET[0]], [midi, 'sine', 0.9, DET[1]], [midi + 7, 'sawtooth', saw * 0.45, DET[2]]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.value = DSP.mtof(m); o.detune.value = det; g.gain.value = a;
        o.connect(g); g.connect(f); nodes.push(o, g); oscs.push(o);
      }
      let tail = f;
      if (trem) {
        const am = ctx.createGain(), tl = ctx.createOscillator(), td = ctx.createGain();
        am.gain.value = 0.7; tl.frequency.value = trem; td.gain.value = 0.3;
        tl.connect(td); td.connect(am.gain); f.connect(am); tail = am; nodes.push(am, tl, td); oscs.push(tl);
      }
      tail.connect(out);
      out.connect(cue.inst.drone);
      for (const o of [lfo, ...oscs]) o.start(t);
      cue.drone = { out, f, oscs, nodes, lp, vol, det: DET };
      return cue.drone;
    },

    // ── 곡 시작 · 끝 ─────────────────────────────────────
    start(id, map, now, hard) {
      const def = CUES[id], g = SFX.g, ctx = g.ctx;
      const p = id === 'menu' ? KEYS.menu : id === 'escape' ? keyOf('escape') : keyOf(map);
      const bus = ctx.createGain();
      bus.gain.value = hard ? 1 : 0.0001;
      if (!hard) bus.gain.setTargetAtTime(1, now, (def.fadeIn || 0.5) / 3);
      bus.connect(g.m.in);
      const inst = {};
      for (const k of ['str', 'wind', 'drum', 'gong', 'metal', 'drone']) { inst[k] = ctx.createGain(); inst[k].connect(bus); }
      const cue = { id, map, key: id + ':' + map, def, p, ctx, bus, inst, i: 0, bar: 0, next: now + (def.lead || 0.08), hold: 0, t0: now, st: {} };
      if (def.init) def.init(this, cue, now);
      for (const k of this.keysFor(cue)) {   // 이 곡 재료를 굽는 줄 맨 앞으로
        const e = SFX.slot(k);
        if (e) e.bufs.forEach((b, i) => { if (!b) SFX.warmQ.unshift([k, i]); });
      }
      return cue;
    },
    retire(cue, now, fade) {
      cue.bus.gain.cancelScheduledValues(now);
      cue.bus.gain.setValueAtTime(Math.max(0.0001, cue.bus.gain.value), now);
      cue.bus.gain.setTargetAtTime(0.0001, now, Math.max(0.02, fade / 3));
      cue.end = now + fade + 0.6;
      this.old.push(cue);
    },
    kill(cue) {
      if (cue.drone) for (const n of cue.drone.nodes) { try { if (n.stop) n.stop(); } catch (e) { /* 이미 멈춤 */ } n.disconnect(); }
      for (const k in cue.inst) cue.inst[k].disconnect();
      cue.bus.disconnect();
      cue.drone = null;
    },
    setCue(id, map, now, hard) {
      const key = id ? id + ':' + map : null;
      if ((this.cur ? this.cur.key : null) === key) return;
      if (this.cur) this.retire(this.cur, now, hard ? 0.05 : this.cur.def.fadeOut || 1.2);
      this.cur = id ? this.start(id, map, now, hard) : null;
    },
    // 곡이 쓰는 재료 (미리 굽기 · 맵이 바뀔 때 남길 것)
    keysFor(cue) { return cue.def.keys ? [...cue.def.keys(cue.p, new Set())] : []; },
    mapKeys(map) {
      const set = new Set(SFX_GAY), p = keyOf(map);
      for (const id of ['explore', 'combat']) CUES[id].keys(p, set);
      if (map === 'escape') { CUES.escape.keys(keyOf('escape'), set); }
      if (map === 'temple') { CUES.boss.keys(p, set); CUES.bossIntro.keys(p, set); }
      CUES.menu.keys(KEYS.menu, set);
      return set;
    },

    // ── 예약 ─────────────────────────────────────────────
    schedule(cue, horizon) {
      const def = cue.def;
      if (!def.step) return;
      const now = cue.ctx.currentTime;
      if (cue.next < now - 0.05) cue.next = now + 0.05;   // 탭이 멈췄다 돌아왔다: 밀린 칸은 버린다
      let guard = 0;
      while (cue.next < horizon && guard++ < 256) {
        if (cue.hold) {
          if (cue.next < cue.hold) { cue.next = cue.hold; cue.i = 0; cue.bar++; if (cue.next >= horizon) break; }
          cue.hold = 0;
        }
        const n = def.steps(cue);
        if (cue.i >= n) { cue.i = 0; cue.bar++; }
        def.step(this, cue, cue.i, cue.next);
        cue.next += def.dur(cue);
        cue.i++;
      }
    },

    // ── 매 프레임: 지금 어울리는 곡을 고른다 ───────────────
    update(G, dt, now) {
      if (!SFX.g || SFX.g.offline) return;
      this.G = G;
      const st = G.state, w = G.wipe;
      const hidden = st === 'trans' || (w && w.phase === 'hold');
      // 맵이 바뀌었다 (화면이 검게 덮인 동안): 전투 기억 · 클리어 고요를 지우고, 그 맵 재료만 남긴다
      const mapId = st === 'menu' ? 'menu' : G.map ? G.map.id : null;
      if (G.level !== this.mapRef) {
        this.mapRef = G.level;
        Object.assign(this, { combatT: 0, tension: 0, calm: false, quietUntil: 0, bossSeen: null, focusLv: 0 });
        if (G.map) { const keep = this.mapKeys(G.map.id); SFX.dropMusic(keep); SFX.warm([...keep]); }
      }
      if (st === 'play') this.watchFoes(G, dt);
      const want = this.want(G, now);
      if (st !== 'dead' && st !== 'paused') this.setCue(want, mapId, now, hidden || (this.cur && this.cur.id === 'menu') || want === 'menu');
      const c = this.cur;
      if (c) {
        c.st.tension = this.tension;
        c.st.calm = this.calm;
        if (c.def.watch) c.def.watch(this, c, G, now);
        this.schedule(c, now + LOOK);
      }
      for (let i = this.old.length - 1; i >= 0; i--) if (this.old[i].end < now) { this.kill(this.old[i]); this.old.splice(i, 1); }
    },
    // 전투 중인 병사가 있으면 전투 곡 (마지막으로 싸운 뒤 4.5초 지나야 풀린다) · 수상히 여기면 긴장
    watchFoes(G, dt) {
      let fight = false, sus = false;
      if (!(G.mode && typeof BossMode !== 'undefined' && G.mode instanceof BossMode)) {
        for (const e of G.enemies) {
          if (e.dead || e.removed || e.dormant) continue;
          if (e.state === 'combat') { fight = true; break; }
          if (e.state === 'suspicious') sus = true;
        }
      }
      this.combatT = fight ? 4.5 : Math.max(0, this.combatT - dt);
      this.tension = U.approach(this.tension, sus || fight ? 1 : 0, dt * (sus ? 1.5 : 0.4));
    },
    want(G, now) {
      if (G.state === 'menu') return 'menu';
      if (!G.map) return null;
      if (now < this.quietUntil) return null;
      const md = G.mode;
      if (md && typeof BossMode !== 'undefined' && md instanceof BossMode) {
        if (md.phase === 'intro') return 'bossIntro';
        if (md.phase === 'fight') return md.boss.dead ? null : 'boss';
        if (md.phase === 'down') return null;
        return 'explore';
      }
      if (md && typeof EscapeMode !== 'undefined' && md instanceof EscapeMode) {
        if (md.phase === 'alarm' || md.phase === 'escape') return 'escape';
      }
      return this.combatT > 0 ? 'combat' : 'explore';
    },
    // 클리어: 음악을 비워 클리어 소리를 들려주고, 잠시 뒤 잔잔한 탐험 곡으로
    onClear() {
      if (!SFX.g || SFX.g.offline) return;
      const now = SFX.g.ctx.currentTime;
      this.quietUntil = now + 4.5;
      this.calm = true;
      this.combatT = 0;
      if (this.cur) { this.retire(this.cur, now, 0.5); this.cur = null; }
    },
    stats() {
      return { cue: this.cur ? this.cur.key : null, retiring: this.old.length, live: this.live, drone: !!(this.cur && this.cur.drone) };
    },

    // 시험용: 곡 하나를 sec초 렌더링 (script(t) → 그 시각에 상태를 바꾼다)
    async render(id, map, sec, script) {
      const saved = { cur: this.cur, old: this.old, live: this.live, G: this.G };
      this.G = null;
      const buf = await SFX.render(sec, async () => {
        this.sync = true;
        this.old = [];
        const cue = this.start(id, map, 0, true);
        const step = 0.05;
        for (let t = 0; t < sec; t += step) {
          SFX.tAt = t;
          if (script) script(this, cue, t);
          this.scheduleAt(cue, t, t + LOOK);
        }
        this.sync = false;
      });
      Object.assign(this, saved);
      return buf;
    },
    // 오프라인용 예약 (ctx.currentTime 대신 t)
    scheduleAt(cue, t, horizon) {
      const def = cue.def;
      if (!def.step) return;
      let guard = 0;
      while (cue.next < horizon && guard++ < 256) {
        if (cue.hold) {
          if (cue.next < cue.hold) { cue.next = cue.hold; cue.i = 0; cue.bar++; if (cue.next >= horizon) break; }
          cue.hold = 0;
        }
        const n = def.steps(cue);
        if (cue.i >= n) { cue.i = 0; cue.bar++; }
        def.step(this, cue, cue.i, cue.next);
        cue.next += def.dur(cue);
        cue.i++;
      }
    },
  };

  // ─────────────────────────────────────────────────────────
  // 곡 정의: steps(마디 칸 수) · dur(한 칸 초) · step(칸마다) · keys(쓰는 재료) · init · watch(상태 읽기)
  // ─────────────────────────────────────────────────────────
  // 탐험 · 메뉴: 8분음 칸 8개 = 한 마디
  const EXPLORE = {
    fadeIn: 2.5, fadeOut: 2.2, lead: 0.4,
    steps: () => 8,
    dur: (c) => 60 / c.p.bpm / 2,
    range: (p) => (p.dark ? [3, 8] : [4, 10]),
    keys(p, set) {
      const [lo, hi] = this.range(p);
      melKeys(p, lo, hi, set);
      set.add(`gay:${deg(p, 0)}:plain`); set.add(`gay:${deg(p, 3)}:plain`); set.add(`gay:${deg(p, -2)}:plain`);
      for (const k of ['tick', 'chff', 'kung', 'jingD', 'bellW']) set.add(k);
      return set;
    },
    init(M, c) {
      const p = c.p;
      M.drone(c, p.tonic - 12, { vol: p.dark ? 0.06 : c.id === 'menu' ? 0.035 : 0.045, lp: p.dark ? 200 : 260, saw: p.dark ? 0.6 : 0.4, fade: 4 });
      c.st.rest = c.id === 'menu' ? 0 : 1;
    },
    step(M, c, i, t) {
      const p = c.p, s = c.st, bar = c.bar, calm = s.calm, ten = s.tension || 0;
      // 낮은 줄: 마디 머리에 으뜸음 · 가끔 5도 · 원당에선 아래 4도
      if (i === 0 && bar % 2 === 0) M.gay(c, deg(p, 0), 'plain', t, 0.42);
      if (i === 0 && bar % 4 === 1) M.gay(c, deg(p, bar % 8 === 1 && p.dark ? -2 : 3), 'plain', t, 0.3);
      // 가락: 쉬었다가 새로 하나
      if (i === 0 && !s.mel) {
        if (s.rest > 0) s.rest--;
        else if (Math.random() < (calm ? 0.45 : 0.8)) {
          const [lo, hi] = EXPLORE.range(p);
          s.mel = { at0: bar * 8, ...melody(p, lo, hi, CELLS_SLOW) };
        }
      }
      if (s.mel) {
        const k = bar * 8 + i - s.mel.at0;
        for (const n of s.mel.notes) if (n.at === k) M.gay(c, deg(p, n.d), n.o, t, (n.at === 0 ? 0.7 : 0.6) * (calm ? 0.8 : 1), -0.2);
        if (k >= s.mel.len) { s.mel = null; s.rest = calm ? 2 : 1 + (Math.random() < 0.4 ? 1 : 0); }
      }
      // 기계: 시계 톱니 '틱 · 톡' (4분음) · 가끔 증기 피스톤
      if (i % 2 === 0 && !calm) M.play(c, 'metal', 'tick', t, { vol: (c.id === 'menu' ? 0.05 : 0.06) + ten * 0.05, rate: i % 4 === 0 ? 1 : 0.82, pan: 0.3 });
      if (bar % 4 === 3 && i === 4 && c.id !== 'menu') M.play(c, 'metal', 'chff', t, { vol: 0.08, rate: 0.9, pan: -0.35 });
      // 원당: 징 · 풍경
      if (p.dark && i === 0 && bar % 4 === 0) M.play(c, 'gong', 'jingD', t, { vol: 0.22 });
      if (p.dark && i === 6 && Math.random() < 0.2) M.play(c, 'gong', 'bellW', t, { vol: 0.08, pan: rnd(-0.5, 0.5) });
      // 긴장: 심장 같은 낮은 '쿵-쿵'
      if (ten > 0.05 && (i === 0 || i === 4)) {
        M.play(c, 'drum', 'kung', t, { vol: 0.34 * ten, rate: 0.82 });
        M.play(c, 'drum', 'kung', t + 60 / p.bpm / 4, { vol: 0.2 * ten, rate: 0.78 });
      }
    },
  };

  // 전투: 자진모리 (점4분음 4박 × 3칸 = 12칸)
  const COMBAT = {
    fadeIn: 0.25, fadeOut: 2.4, lead: 0.05,
    steps: () => 12,
    dur: (c) => 60 / c.p.cbpm / 3,
    OST: [0, null, 2, null, 1, null, 0, null, 2, 3, 2, 1],
    keys(p, set) {
      melKeys(p, 5, 10, set);
      for (let d = 0; d <= 4; d++) set.add(`gay:${deg(p, d)}:mute`);
      for (const k of ['kung', 'deok', 'buk', 'bukRim', 'dae', 'soeD', 'tick', 'chff', 'jingD']) set.add(k);
      return set;
    },
    init(M, c) { M.drone(c, c.p.tonic - 12, { vol: 0.04, lp: 340, saw: 0.6, fade: 0.6 }); },
    step(M, c, i, t) {
      const p = c.p, bar = c.bar, s = c.st;
      const pat = bar % 4 === 3 ? JAJIN_FILL : JAJIN;
      M.jang(c, pat[i], t, i === 0 ? 1.1 : 1);
      if (i === 0) M.play(c, 'drum', 'buk', t, { vol: 0.5 });
      if (i === 6) M.play(c, 'drum', 'buk', t, { vol: 0.3 });
      if (i === 9 && bar % 2 === 1) M.play(c, 'drum', 'bukRim', t, { vol: 0.22 });
      if (i === 0 && bar % 2 === 0) M.play(c, 'drum', 'dae', t, { vol: 0.42 });
      if (i === 0 && bar % 4 === 0 && bar > 0) M.play(c, 'gong', 'jingD', t, { vol: 0.26 });
      // 가야금 막은 소리 반복 (낮은 음역)
      const o = COMBAT.OST[i];
      if (o != null) M.gay(c, deg(p, o), 'mute', t, i === 0 ? 0.4 : 0.32, -0.25);
      // 빠른 가락 (두 장단마다)
      if (i === 0 && bar % 2 === 1 && !s.mel) s.mel = { at0: bar * 12, ...melody(p, 5, 10, CELLS_FAST) };
      if (s.mel) {
        const k = bar * 12 + i - s.mel.at0;
        for (const n of s.mel.notes) if (n.at === k) M.gay(c, deg(p, n.d), n.o, t, 0.46, -0.1);
        if (k >= s.mel.len) s.mel = null;
      }
      // 쇠 · 톱니 · 증기 피스톤 (엇박)
      if (i % 3 === 0) M.play(c, 'metal', 'soeD', t, { vol: i === 0 ? 0.16 : 0.1, pan: 0.25 });
      M.play(c, 'metal', 'tick', t, { vol: 0.035, rate: i % 3 === 0 ? 1 : 1.2, pan: 0.35 });
      if (i === 4 || i === 10) M.play(c, 'metal', 'chff', t, { vol: 0.08, pan: -0.3 });
    },
  };

  // 맵 4 탈출: 휘모리 (4박 × 2칸 = 8칸). 해시계가 줄면 빨라지고 쇠가 촘촘해진다
  const ESCAPE = {
    fadeIn: 0.1, fadeOut: 1.5, lead: 0.05,
    steps: () => 8,
    dur: (c) => 60 / (c.p.ebpm * (c.st.warn ? 1.1 : 1)) / 2,
    OST: [0, 2, 1, 2, 0, 3, 2, 1],
    keys(p, set) {
      for (let d = 0; d <= 4; d++) set.add(`gay:${deg(p, d)}:mute`);
      for (const k of ['kung', 'deok', 'buk', 'dae', 'soeD', 'clankL', 'jingS', 'jing']) set.add(k);
      set.add('taep:e1'); set.add('taep:e2');
      return set;
    },
    init(M, c, now) {
      M.drone(c, c.p.tonic - 12, { vol: 0.045, lp: 380, saw: 0.7, trem: 6.2, fade: 0.3 });
      // 경보: 대고가 점점 빨리 굴러 장단으로 들어간다
      let tt = now + 0.05, d = 0.32;
      for (let k = 0; k < 7; k++) { M.play(c, 'drum', 'dae', tt, { vol: 0.3 + k * 0.06 }); tt += d; d *= 0.8; }
      M.play(c, 'gong', 'jing', tt, { vol: 0.5 });
      c.next = tt;
    },
    watch(M, c, G) {
      const md = G.mode;
      c.st.warn = !!(md && md.phase === 'escape' && md.timeLeft / CFG.ESCAPE_TIME <= CFG.TIMER_WARN);
    },
    step(M, c, i, t) {
      const p = c.p, bar = c.bar, warn = c.st.warn;
      const pat = bar % 4 === 3 ? HWI_FILL : HWI;
      M.jang(c, pat[i], t, i === 0 ? 1.1 : 1);
      if (i === 0) M.play(c, 'drum', 'buk', t, { vol: 0.5 });
      if (i === 4) M.play(c, 'drum', 'buk', t, { vol: 0.32 });
      if (i === 0 && bar % 2 === 0) M.play(c, 'drum', 'dae', t, { vol: 0.4 });
      M.gay(c, deg(p, ESCAPE.OST[i]), 'mute', t, i % 4 === 0 ? 0.38 : 0.28, -0.25);
      if (i % 2 === 0 || warn) M.play(c, 'metal', 'soeD', t, { vol: i % 2 === 0 ? 0.13 : 0.08, pan: 0.25 });
      if (i === (bar % 2 ? 7 : 3)) M.play(c, 'metal', 'clankL', t, { vol: 0.1, rate: 1.1, pan: -0.4 });
      if (i === 0 && bar % 4 === 1) M.play(c, 'wind', `taep:${bar % 8 === 1 ? 'e1' : 'e2'}`, t, { vol: 0.26, pan: 0.12 });
      if (warn && i === 0 && bar % 2 === 0) M.play(c, 'gong', 'jingS', t, { vol: 0.2 });
    },
  };

  // 말라카이 조우 컷신 (boss.js BOSS_INTRO 시각에 맞춘다)
  const INTRO = {
    fadeIn: 0.05, fadeOut: 0.6,
    keys(p, set) { for (const k of ['dae', 'buk', 'jing', 'bukRim']) set.add(k); set.add('taep:call'); return set; },
    init(M, c, now) {
      const md = M.G && M.G.mode, ct = md && md.cine ? md.cine.t : 0;
      const T = typeof BOSS_INTRO !== 'undefined' ? BOSS_INTRO : { eyes: 1.2, rise: 1.75, strike: 2.6, wide: 3.15, out: 5.7 };
      const at = (s) => now + Math.max(0, s - ct);
      M.drone(c, 38, { vol: 0.07, lp: 180, saw: 0.7, trem: 2.3, fade: 1.5 });
      for (const [s, v] of [[0.15, 0.25], [0.75, 0.32], [1.05, 0.38]]) if (s >= ct) M.play(c, 'drum', 'dae', at(s), { vol: v });
      M.play(c, 'gong', 'jing', at(T.eyes), { vol: 0.55, rate: 0.92 });
      M.play(c, 'drum', 'dae', at(T.rise), { vol: 0.55 });
      M.play(c, 'wind', 'taep:call', at(T.rise + 0.1), { vol: 0.32, pan: 0.1 });
      M.play(c, 'drum', 'dae', at(T.strike), { vol: 0.6 });
      M.play(c, 'drum', 'buk', at(T.strike), { vol: 0.5 });
      M.play(c, 'gong', 'jing', at(T.wide), { vol: 0.62 });
      M.play(c, 'drum', 'dae', at(T.wide), { vol: 0.7 });
      let tt = T.wide + 1.0, d = 0.42;
      while (tt < T.out) { M.play(c, 'drum', 'buk', at(tt), { vol: 0.3 + 0.35 * (tt - T.wide) / (T.out - T.wide) }); tt += d; d = Math.max(0.09, d * 0.78); }
      M.play(c, 'drum', 'dae', at(T.out), { vol: 0.65 });
    },
  };

  // 말라카이: 1 · 2페이즈 자진모리 → 3페이즈 휘모리. 그로기 · 회복 · 페이즈 전환을 따라간다
  const BOSS = {
    fadeIn: 0.05, fadeOut: 1.4, lead: 0.05,
    steps: (c) => (c.st.ph >= 3 ? (c.bar % 4 === 3 ? 7 : 8) : 12),   // 3페이즈: 네 장단마다 한 칸을 빼 비틀거린다
    dur: (c) => (c.st.ph >= 3 ? 60 / 150 / 2 : 60 / (c.st.ph === 2 ? 108 : 92) / 3),
    OST: [0, null, 1, 2, null, 1, 0, null, 3, 2, 1, null],
    keys(p, set) {
      for (let d = 0; d <= 4; d++) set.add(`gay:${deg(p, d)}:mute`);
      for (let d = 6; d <= 11; d++) set.add(`gay:${deg(p, d)}:shake`);
      for (const k of ['kung', 'deok', 'buk', 'bukRim', 'dae', 'soeD', 'soe', 'chff', 'clankL', 'clankM', 'jing', 'jingD', 'steamS']) set.add(k);
      for (const k of BOSS_TAEP) set.add('taep:' + k);
      return set;
    },
    init(M, c) {
      c.st.ph = 1;
      M.drone(c, 38, { vol: 0.06, lp: 260, saw: 0.7, trem: 3.1, fade: 0.4 });
    },
    // 보스 상태를 읽어 장면을 바꾼다
    watch(M, c, G, now) {
      const md = G.mode, b = md && md.boss;
      if (!b) return;
      const s = c.st, gro = b.groggy > 0 && !b.dead, phaseOn = b.state === 'phase';
      if (gro && !s.gro) BOSS.groggy(M, c, now);
      else if (!gro && s.gro && !b.dead) BOSS.recover(M, c, now, phaseOn);
      s.gro = gro;
      if (phaseOn && !s.phaseOn) BOSS.phase(M, c, now, b.phase);
      s.phaseOn = phaseOn;
      // 새 빠르기는 멈춤이 끝나는 칸부터 (예약이 LOOK초 앞서 가므로 그만큼 먼저 바꾼다)
      if (s.hold && now >= s.hold - LOOK - 0.02) s.hold = 0;
      if (!s.hold && !s.gro) s.ph = b.phase;
      // 잡념이 차오른다: 0.5 · 0.85를 넘을 때 알림
      const lv = b.barrier && !b.dead ? (b.focus >= 0.85 ? 2 : b.focus >= 0.5 ? 1 : 0) : 0;
      if (lv > M.focusLv) SFX.focus(lv);
      M.focusLv = b.focus < 0.3 || !b.barrier ? 0 : Math.max(M.focusLv, lv);
    },
    groggy(M, c, now) {
      const I = c.inst;
      for (const [k, v] of [['drum', 0.0001], ['wind', 0.0001], ['metal', 0.25], ['str', 1]]) { I[k].gain.cancelScheduledValues(now); I[k].gain.setTargetAtTime(v, now, 0.08); }
      M.play(c, 'gong', 'jing', now + 0.02, { vol: 0.75, rate: 0.9 });
      M.play(c, 'gong', 'dae', now + 0.02, { vol: 0.6 });
      const d = c.drone;
      if (d) {
        d.oscs.slice(0, 3).forEach((o, k) => { o.detune.cancelScheduledValues(now); o.detune.setTargetAtTime(d.det[k] - 120, now, 0.9); });   // 기계가 멎어 든다
        d.f.frequency.setTargetAtTime(d.lp * 0.5, now, 0.6);
      }
      c.st.groI = 0;
    },
    // quiet: 그로기 중 페이즈가 넘어갔다 — 페이즈 전환 소리가 대신하니 묶음만 되돌린다
    recover(M, c, now, quiet) {
      const I = c.inst, s = c.st;
      let tt = now + 0.05;
      if (!quiet) {
        M.play(c, 'gong', 'taep:rise', now + 0.02, { vol: 0.32, pan: 0.1 });   // 그로기 동안 관 묶음은 꺼져 있으니 징 묶음으로 낸다
        let d = 0.16;
        for (let k = 0; k < 8; k++) { M.play(c, 'gong', 'bukRim', tt, { vol: 0.18 + k * 0.03 }); tt += d; d *= 0.86; }
        M.play(c, 'gong', 'dae', tt, { vol: 0.6 });
      }
      for (const k of ['drum', 'wind', 'metal', 'str']) { I[k].gain.cancelScheduledValues(now); I[k].gain.setTargetAtTime(1, tt - 0.05, 0.05); }
      const dr = c.drone;
      if (dr) {
        dr.oscs.slice(0, 3).forEach((o, k) => { o.detune.cancelScheduledValues(now); o.detune.setTargetAtTime(dr.det[k], now, quiet ? 0.1 : 0.25); });
        dr.f.frequency.setTargetAtTime(dr.lp, now, 0.3);
      }
      if (!quiet) c.hold = tt;
      s.mel = null;
    },
    phase(M, c, now, n) {
      M.play(c, 'gong', 'jing', now + 0.02, { vol: 0.8 });
      M.play(c, 'gong', 'dae', now + 0.02, { vol: 0.7 });
      M.play(c, 'gong', 'dae', now + 0.5, { vol: 0.55 });
      M.play(c, 'gong', 'taep:sting', now + 0.3, { vol: 0.34, pan: 0.1 });
      c.hold = now + 2.0;
      c.st.hold = c.hold;
      const dr = c.drone;
      if (dr && dr.oscs[3]) dr.oscs[3].frequency.setTargetAtTime(n >= 3 ? 4.7 : 3.8, now, 0.5);   // 떨림이 빨라진다
    },
    step(M, c, i, t) {
      const p = c.p, s = c.st, bar = c.bar, ph = s.ph;
      if (s.gro) {   // 그로기: 북이 심장처럼 느리게 · 가야금 떠는 소리가 한 칸씩 내려간다
        if (i % 6 === 0) {
          M.play(c, 'gong', 'buk', t, { vol: 0.32, rate: 0.85 });
          const d = 11 - (s.groI % 6);
          M.gay(c, deg(p, d), 'shake', t, 0.42, -0.15);
          s.groI++;
        }
        return;
      }
      if (ph >= 3) {   // 휘모리
        const pat = bar % 4 === 2 ? HWI_FILL : HWI;
        M.jang(c, pat[i] || '.', t, i === 0 ? 1.15 : 1);
        if (i === 0 || i === 4) M.play(c, 'drum', 'dae', t, { vol: i === 0 ? 0.6 : 0.4 });
        if (i % 2 === 1) M.play(c, 'drum', 'buk', t, { vol: 0.22 });
        M.gay(c, deg(p, ESCAPE.OST[i] ?? 0), 'mute', t, 0.3, -0.25);
        M.play(c, 'metal', 'soeD', t, { vol: i % 2 === 0 ? 0.14 : 0.08, pan: 0.25 });
        if (Math.random() < 0.18) M.play(c, 'metal', pick(['clankL', 'clankM']), t, { vol: 0.08, pan: rnd(-0.6, 0.6) });
        if (i === 0 && bar % 2 === 0) M.play(c, 'wind', `taep:${bar % 4 === 0 ? 'b3a' : 'b3b'}`, t, { vol: 0.3, pan: 0.12 });
        if (i === 0 && bar % 2 === 1) M.play(c, 'gong', 'jingD', t, { vol: 0.3 });
        return;
      }
      // 자진모리
      const pat = bar % 4 === 3 ? JAJIN_FILL : JAJIN;
      M.jang(c, pat[i], t, i === 0 ? 1.15 : 1);
      if (i === 0) M.play(c, 'drum', 'dae', t, { vol: 0.6 });
      if (i === 6) M.play(c, 'drum', 'dae', t, { vol: 0.38 });
      if (i === 3 || i === 9) M.play(c, 'drum', 'buk', t, { vol: 0.26 });
      if (ph === 2) {
        const o = BOSS.OST[i];
        if (o != null) M.gay(c, deg(p, o), 'mute', t, 0.32, -0.25);
        if (i % 3 === 0) M.play(c, 'metal', 'soeD', t, { vol: i === 0 ? 0.16 : 0.1, pan: 0.25 });
      }
      // 기계 피스톤: 4칸마다 (장단의 3박과 어긋나는 엇박) · 쇠 부딪힘 8칸마다 → 마디마다 자리가 바뀐다
      const k = bar * 12 + i;
      if (k % 4 === 2) M.play(c, 'metal', 'chff', t, { vol: 0.1, rate: 0.85, pan: -0.3 });
      if (k % 8 === 5) M.play(c, 'metal', 'clankL', t, { vol: 0.08, rate: 0.8, pan: 0.4 });
      if (i === 0 && bar % 2 === 0) {
        const id = ph === 2 ? (bar % 4 === 0 ? 'b2a' : 'b2b') : (bar % 4 === 0 ? 'b1a' : 'b1b');
        M.play(c, 'wind', 'taep:' + id, t + 0.02, { vol: 0.28, pan: 0.12 });
      }
      if (i === 0 && bar % 4 === 2) M.play(c, 'gong', 'jingD', t, { vol: 0.3 });
    },
  };

  const MENU = Object.assign(Object.create(EXPLORE), { fadeIn: 1.5, fadeOut: 1.0, lead: 0.3 });
  const CUES = { explore: EXPLORE, menu: MENU, combat: COMBAT, escape: ESCAPE, bossIntro: INTRO, boss: BOSS };
  M.CUES = CUES;
  return M;
})();
