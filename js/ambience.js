'use strict';
// ─────────────────────────────────────────────────────────────
// 환경음 — 맵마다 공간의 울림 · 바람 · 멀리서 도는 기관 · 배관 속 압력 · 이따금 들리는 쇠 · 증기 · 풍경
//
//  바탕(늘 깔림, 실시간 합성)   wind 바람 (두 느린 물결이 엇갈려 돌풍이 되풀이되지 않는다)
//                                air  낮은 공기 울림 (산업 시설의 먼 저음)
//                                hum  먼 기관의 낮은 웅웅 (천천히 '쿵-쿵' 맥박)
//                                flow 배관 속을 흐르는 압력 (좁은 대역 잡음이 천천히 떠돈다)
//  이따금 (구운 소리, 간격 무작위) clank 먼 쇠 · steam 먼 증기 · mech 되풀이 도는 먼 기계 · chime 처마 풍경 · creak 나무 삐걱 ·
//                                bell 원당의 먼 종 · tile 지붕 기와 달그락
//  위치가 있는 것                 횃불 타닥임 · 끓는 연못/도랑 · 맵 4 증기기관 (가까울수록 크게, 좌우로)
//  맵마다 잔향(SFX.setRoom)이 다르다: 다리 1.6초 · 정원 1.3 · 전각 2.2 · 궁궐 2.6 · 원당 3.8 · 지붕 1.1
// 피로하지 않게: 바탕은 아주 작게, 이따금 소리는 평균 5~14초 간격 · 같은 소리도 높이 · 좌우를 바꾼다.
// 맵이 바뀌면(화면이 덮인 동안) 바탕을 걷고 새로 깐다 — 이전 맵 소리가 남지 않는다.
// ─────────────────────────────────────────────────────────────
const Amb = (() => {
  // ev: 이름 → [평균 간격(초), 세기]
  const P = {
    menu: { room: [2.0, 0.5], wind: 0.22, air: 0.5, hum: [41, 0.6], flow: 0.4, ev: { mech: [7.5, 0.6], clank: [11, 0.5] } },
    bridge: { room: [1.6, 0.6], wind: 0.6, air: 0.35, hum: [47, 0.5], flow: 0.5, ev: { clank: [8, 1], steam: [10, 1], mech: [8.5, 0.8], chime: [13, 0.6] } },
    garden: { room: [1.3, 0.55], wind: 0.5, air: 0.3, hum: [46, 0.35], flow: 0.3, ev: { chime: [6.5, 1], steam: [12, 0.7], mech: [11, 0.6] } },
    hall: { room: [2.2, 0.45], wind: 0.15, air: 0.6, hum: [44, 0.8], flow: 0.7, ev: { clank: [6.5, 1], mech: [6.5, 1], steam: [8, 1], creak: [10, 1] } },
    escape: { room: [2.6, 0.4], wind: 0.12, air: 0.7, hum: [41, 1], flow: 0.9, engine: true,
      ev: { clank: [5.5, 1.1], steam: [6.5, 1.1], creak: [11, 1] }, alarm: { steam: [3.2, 1.2], clank: [3.8, 1.2] } },
    temple: { room: [3.8, 0.35], wind: 0.1, air: 0.55, hum: [36, 0.8], flow: 0.2, ev: { bell: [14, 1], chime: [11, 0.55], creak: [13, 0.6] } },
    roof: { room: [1.1, 0.65], wind: 1, air: 0.25, hum: [50, 0.25], flow: 0, ev: { tile: [5.5, 1], chime: [9.5, 0.8], clank: [13, 0.6] } },
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const expo = (m) => -Math.log(1 - Math.random() * 0.95) * m;   // 평균 m초 (너무 긴 공백은 자른다)

  const A = {
    key: null, id: null, prof: null, beds: null, old: [], next: {}, mechT: 0, torchT: 0, bubT: 0, engT: 0, engN: 0,

    update(G, dt, now) {
      if (!SFX.g || SFX.g.offline) return;
      const id = G.state === 'menu' ? 'menu' : G.map ? G.map.id : null;
      const key = id === 'menu' ? 'menu' : G.level;
      if (key !== this.key) { this.key = key; this.build(id, now); }
      for (let i = this.old.length - 1; i >= 0; i--) if (this.old[i].end < now) { this.stop(this.old[i]); this.old.splice(i, 1); }
      if (!this.prof) return;
      const md = G.mode, alarm = id === 'escape' && md && (md.phase === 'alarm' || md.phase === 'escape');
      this.events(alarm && this.prof.alarm ? { ...this.prof.ev, ...this.prof.alarm } : this.prof.ev, now);
      if (id === 'menu' || !G.level) return;
      this.torches(G, dt);
      this.boil(G, dt);
      if (this.prof.engine) this.engine(G, dt, now, !alarm && md && md.phase === 'approach');
    },

    // ── 바탕 ─────────────────────────────────────────────
    build(id, now) {
      if (this.beds) { this.fade(this.beds, now, 0.4); this.old.push(this.beds); this.beds = null; }
      this.id = id;
      this.prof = id ? P[id] || P.bridge : null;
      this.next = {};
      this.humG = null;
      if (!this.prof) return;
      const p = this.prof;
      SFX.setRoom(p.room[0], p.room[1]);
      const ctx = SFX.g.ctx, out = SFX.g.a.in, nodes = [], srcs = [];
      const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; nodes.push(g); return g; };
      const biq = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; nodes.push(b); return b; };
      const lfo = (f, depth, param) => { const o = ctx.createOscillator(), g = gain(depth); o.frequency.value = f; o.connect(g); g.connect(param); srcs.push(o); nodes.push(o); return o; };
      const noise = () => { const s = ctx.createBufferSource(); s.buffer = SFX.noiseBuf; s.loop = true; s.loopStart = 0; srcs.push(s); nodes.push(s); return s; };
      const master = gain(0.0001);
      master.connect(out);
      master.gain.setTargetAtTime(1, now, 0.5);
      // 바람: 두 느린 물결(0.071 · 0.113 Hz)이 엇갈려 돌풍
      if (p.wind) {
        const n = noise(), bp = biq('bandpass', 520, 0.55), g = gain(0.16 * p.wind);
        lfo(0.049, 260, bp.frequency);
        lfo(0.071, 0.07 * p.wind, g.gain); lfo(0.113, 0.05 * p.wind, g.gain);
        n.connect(bp); bp.connect(g); g.connect(master);
      }
      // 먼 저음 공기
      if (p.air) {
        const n = noise(), lp = biq('lowpass', 150, 0.7), g = gain(0.5 * p.air);
        lfo(0.031, 0.18 * p.air, g.gain);
        n.connect(lp); lp.connect(g); g.connect(master);
      }
      // 먼 기관: 낮은 웅웅 + 2배음, 0.9 Hz로 '쿵-쿵' 맥박
      if (p.hum) {
        const [m, v] = p.hum, g = gain(0.022 * v), am = gain(0.75), lp = biq('lowpass', 240, 0.7);
        for (const [mul, a] of [[1, 1], [2, 0.45], [3.01, 0.15]]) {
          const o = ctx.createOscillator(), og = gain(a);
          o.frequency.value = DSP.mtof(m) * mul; o.connect(og); og.connect(lp); srcs.push(o); nodes.push(o);
        }
        lfo(0.9, 0.25, am.gain);
        lp.connect(am); am.connect(g); g.connect(master);
        this.humG = g; this.humV = 0.022 * v;
      }
      // 배관 속 압력: 좁은 대역이 천천히 떠돈다 + 낮은 관 울림
      if (p.flow) {
        const n = noise(), bp = biq('bandpass', 1300, 5), g = gain(0.03 * p.flow);
        lfo(0.083, 380, bp.frequency); lfo(0.047, 0.012 * p.flow, g.gain);
        const bp2 = biq('bandpass', 310, 9), g2 = gain(0.06 * p.flow);
        lfo(0.061, 40, bp2.frequency);
        n.connect(bp); bp.connect(g); g.connect(master);
        n.connect(bp2); bp2.connect(g2); g2.connect(master);
      }
      for (const s of srcs) s.start(now, s.buffer ? Math.random() * 1.8 : 0);
      this.beds = { master, nodes, srcs, end: 0 };
      for (const k in p.ev) this.next[k] = now + rnd(1, p.ev[k][0]);
      this.mechT = now + rnd(2, 4);
    },
    fade(b, now, sec) {
      b.master.gain.cancelScheduledValues(now);
      b.master.gain.setTargetAtTime(0.0001, now, sec / 3);
      b.end = now + sec + 0.3;
    },
    stop(b) {
      for (const s of b.srcs) { try { s.stop(); } catch (e) { /* 이미 멈춤 */ } }
      for (const n of b.nodes) n.disconnect();
      b.master.disconnect();
    },

    // ── 이따금 ───────────────────────────────────────────
    events(ev, now) {
      for (const k in ev) {
        if (this.next[k] == null) this.next[k] = now + rnd(0.5, ev[k][0]);
        if (now < this.next[k]) continue;
        const [mean, m] = ev[k];
        this.next[k] = now + (k === 'mech' ? mean * rnd(0.95, 1.05) : Math.max(1.5, expo(mean)));   // 먼 기계는 거의 같은 주기로 되풀이
        this.fire(k, m);
      }
    },
    fire(k, m) {
      const v = SFX.grp('amb_' + k, { bus: 'amb', max: 3, gap: 1e-3, pan: rnd(-0.7, 0.7), rev: 0.55 });
      if (!v) return;
      const b = (key, o) => SFX.b(v, key, { ...o, soft: true });   // 환경음은 아직 안 구운 소리면 건너뛴다
      switch (k) {
        case 'clank': b(Math.random() < 0.5 ? 'clankL' : 'clankM', { vol: 0.16 * m, rate: rnd(0.5, 0.78) }); break;
        case 'steam': b(Math.random() < 0.6 ? 'steamS' : 'steamM', { vol: 0.12 * m, rate: rnd(0.6, 0.9) }); break;
        case 'mech':   // 톱니 감김 → 피스톤 '칙' → 쇠 '텅'
          SFX.ratchet(v, 4, 0.1, { vol: 0.12 * m, rate: 0.6, soft: true });
          b('chff', { vol: 0.12 * m, rate: 0.75, delay: 0.5 });
          b('clankL', { vol: 0.07 * m, rate: 0.5, delay: 0.85 });
          break;
        case 'chime': {
          const n = 1 + Math.floor(Math.random() * 3);
          for (let i = 0; i < n; i++) b('bellW', { vol: 0.07 * m * (1 - i * 0.2), rate: rnd(1.0, 1.55), delay: i * rnd(0.12, 0.35) });
          break;
        }
        case 'creak': SFX.n(v, { dur: 0.7, f: 330, f2: 240, q: 14, vol: 0.05 * m, a: 0.2 }); SFX.ratchet(v, 3, 0.16, { vol: 0.05 * m, rate: 0.45, delay: 0.1, soft: true }); break;
        case 'bell': b('bellB', { vol: 0.13 * m, rate: 0.46 }); b('jingD', { vol: 0.05 * m, rate: 0.62, delay: 0.02 }); break;
        case 'tile': {
          const n = 1 + Math.floor(Math.random() * 3);
          for (let i = 0; i < n; i++) b('tile', { vol: 0.07 * m, rate: rnd(0.75, 1.1), delay: i * rnd(0.06, 0.14) });
          break;
        }
      }
    },

    // ── 위치가 있는 것 ───────────────────────────────────
    // 화면 근처 횃불: 불이 붙어 있으면 타닥타닥 (가까울수록 크게)
    torches(G, dt) {
      this.torchT -= dt;
      if (this.torchT > 0) return;
      this.torchT = rnd(0.12, 0.3);
      const lx = SFX.lis.x, ts = G.level.torches || [];
      const near = ts.filter((t) => t.lit && Math.abs(t.x - lx) < 760);
      if (!near.length) return;
      const t = near[Math.floor(Math.random() * near.length)];
      SFX.from(t.x, t.fy);
      SFX.b(SFX.grp('amb_torch', { bus: 'amb', max: 3, gap: 1e-3 }), 'crackle', { vol: rnd(0.1, 0.2), rate: rnd(0.85, 1.2), soft: true });
    },
    // 끓는 연못 · 도랑 · 구덩이: 가장 가까운 곳에서 보글보글
    boil(G, dt) {
      this.bubT -= dt;
      if (this.bubT > 0) return;
      this.bubT = rnd(0.1, 0.28);
      const L = G.level, lx = SFX.lis.x;
      let best = null, bd = 900;
      for (const f of L.hotFloors || []) {
        if (f.kind !== 'boil') continue;
        const x = U.clamp(lx, f.x1, f.x2), d = Math.abs(x - lx);
        if (d < bd) { bd = d; best = { x: x + rnd(-120, 120), y: f.y == null ? L.groundY : f.y }; }
      }
      if (!best) return;
      SFX.from(best.x, best.y);
      SFX.b(SFX.grp('amb_boil', { bus: 'amb', max: 4, gap: 1e-3 }), 'bubble', { vol: rnd(0.12, 0.22), rate: rnd(0.7, 1.3), soft: true });
    },
    // 맵 4 증기기관 (핵을 부수기 전): '칙-쿵' 피스톤이 일정하게 돈다. 가까이 가면 저음 웅웅도 커진다
    engine(G, dt, now, running) {
      const E = G.map.engine;
      if (!E) return;
      const y = E.core ? E.core.y : G.level.groundY;
      if (this.humG) {
        const near = running ? SFX.place(E.x, y).vol : 0;
        this.humG.gain.setTargetAtTime(this.humV * (1 + 2.5 * near), now, 0.4);
      }
      if (!running) return;
      this.engT -= dt;
      if (this.engT > 0) return;
      this.engT += 0.62;
      if (this.engT < 0) this.engT = 0.62;
      this.engN++;
      SFX.from(E.x, y);
      const v = SFX.grp('amb_engine', { bus: 'amb', max: 4, gap: 1e-3, rev: 0.25 });
      SFX.b(v, 'chff', { vol: 0.42, rate: this.engN % 2 ? 0.7 : 0.62, soft: true });
      if (this.engN % 2 === 0) SFX.b(v, 'clankL', { vol: 0.2, rate: 0.42, delay: 0.05, soft: true });
      if (this.engN % 8 === 0) SFX.b(v, 'steamS', { vol: 0.25, rate: 0.7, delay: 0.2, soft: true });
    },
    stats() { return { id: this.id, beds: !!this.beds, old: this.old.length }; },
  };
  return A;
})();
