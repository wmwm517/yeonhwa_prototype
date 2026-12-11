'use strict';
// ─────────────────────────────────────────────────────────────
// 잠입·탈출 페이즈 (기능명세서 4장 · 6장 S-01~S-10 · 8장 U-04 U-05 U-07)
//  approach  증기기관 앞에서 E 안내(S-01). E를 누르면 컷신이 시작된다 ↓
//  컷신      시네마틱 바가 들어오며 클로즈업 — 연호가 저절로 핵심 부품을 내리쳐 부순다(S-02) → 경보(S-03)가 울리고
//            카메라가 마당으로 옮겨 가 잠들어 있던 기계 보병들이 깨어나는 모습을 비춘다 → 연호에게 돌아와 환풍구에
//            곰방대 연기를 불어넣는다(S-04) → 바가 빠지고 전투 화면으로. Space · Enter로 건너뛴다.
//            컷신 동안 연호는 다치지 않고 병사는 제자리에 멈춘다 (대본 ESC_CINE · 카메라 cineShot · 그림 drawCine)
//  escape    화면 오른쪽에 커다란 해시계 테가 밀려 들어오고 바늘이 1초마다 한 칸씩 움직인다(S-06, CFG.ESCAPE_TIME 100초 — 컷신이 끝나야 돈다).
//            연기는 환풍구에서 서쪽으로 번져 궁궐을 채우고, 구역마다 짙거나 옅으며(S-05),
//            시간이 갈수록 옅어져 적 시야가 돌아온다(S-07). 들키면 쫓아오고 맞지만 즉사는 없다(S-08)
//  done      왼쪽 끝 정문 도착 → 탈출 성공(S-09)
//  실패      해시계 종료 · HP 0 → 증기기관 직전 체크포인트에서 파괴부터 다시(S-10, game.js). 컷신도 다시 나온다
// 탈출 장애물(6장 후보): 무너지는 마루 · 넘어야 하는 담장(level.js) · 증기 분출 배관 · 순찰병 등불 시야 · 가마·병풍 숨기
// ─────────────────────────────────────────────────────────────

// 컷신 대본: 시각(초)은 증기기관 앞에서 E를 누른 때부터 (히트스톱 동안은 흐르지 않는다)
const ESC_CINE = {
  barsIn: 0.6,                              // 시네마틱 바가 위아래에서 들어온다
  frame: 0.9,                               // 연호와 핵으로 다가가는 클로즈업 (그동안 연호는 내리칠 자리로 걸어간다)
  hack: 0.95, finisher: 1.98, brk: 2.21,    // 두 번 내려찍고(hack) 3타로 크게 휘둘러(attack3의 네 번째 프레임) 부순다
  pan: 3.1, panDur: 1.5,                    // 경보 → 카메라가 마당으로
  wake: 4.15, wakeGap: 0.32,                // 대열의 기계 보병이 카메라가 오는 오른쪽부터 차례로 깨어난다
  back: 6.55, backDur: 0.85,                // 연호에게 돌아온다
  run: 7.3,                                 // 환풍구 앞으로 달려간다
  spray: 7.95, open: 8.3, burst: 9.0,       // 곰방대 연기를 불어넣고 → 루버가 열리고 → 궁궐로 연기가 쏟아진다
  out: 9.9, end: 10.5,                      // 바가 빠지며 전투 화면으로 → 해시계가 돌기 시작한다
};
// 아래 바 자막 [시작, 끝, 글, 색]
// 컷신 아래 바 자막 [시작, 끝, 글, 색] — 지금은 글자 없이 장면만 보여 준다 (부품 파괴 '파괴' 글자도 뺐다)
const ESC_CINE_LINES = [];

// 해시계 생김새 (1080p 기준 HUD 좌표). 바늘은 asset/timer.png — 원본 한 칸이 약 8px인 픽셀 아트로, 끝이 왼쪽을 가리킨다
const SUNDIAL = {
  PX: 3,                         // 테 픽셀 한 칸 = 3 × k (바늘 에셋 한 칸과 같은 크기로 그린다)
  R: 760, BAND: 46, FACE: 200,   // 바깥 반지름 · 테 두께 · 안쪽 면 폭
  CX: 200, CY: 600,              // 중심: 화면 오른쪽 끝에서 200 밖 · 위에서 600
  A0: (148 / 180) * Math.PI, A1: (226 / 180) * Math.PI,   // 아래 卯 → 위 酉
  SECTIONS: 7, SUB: 6,           // 눈금 7칸 × 6 (숫자 없음)
  COL: {                         // timer.png 팔레트
    line: '#17090a', dark: '#351e1b', shade: '#5d3a26', mid: '#7d5337', bronze: '#b28152', gold: '#e5bc80',
    red: '#8e1c1c', redHi: '#d0452e', redDk: '#4a0e10',
  },
  // 원본에서 바늘이 있는 영역 · 끝(tip) · 축 높이 · 굴대가 시작하는 x · 한 칸 크기
  HAND: { sx: 846, sy: 270, sw: 774, sh: 418, tipX: 850, tipY: 469, axis: 474, rod: 1560, block: 8 },
};

class EscapeMode {
  constructor(G) {
    this.G = G;
    // 궁궐 연기는 반해상도 버퍼 두 장에 그린다 (연호의 연막과 같은 굵기의 픽셀)
    //  back  건물 뒤 — 하늘을 덮는 짙은 안개와 피어오르는 큰 연기 덩어리 (renderBack)
    //  fog   배우 앞 — 뿌연 안개 · 층마다 걸린 연기 덩어리 · 바닥에 깔린 연기, 연호 주변은 걷힌다 (renderFog)
    [this.fog, this.fctx] = U.makeCanvas(CFG.VIEW_W / 2, CFG.VIEW_H / 2);
    [this.back, this.bctx] = U.makeCanvas(CFG.VIEW_W / 2, CFG.VIEW_H / 2);
    this.billowFront = EscapeMode.billowSprites(8, 31, 40, 84, ['#4a4058', '#6c6080', '#9488a6']);
    this.billowBack = EscapeMode.billowSprites(6, 57, 90, 170, ['#1e1828', '#2c2438', '#3e344c']);
    this.hazeFront = EscapeMode.hazeStrip('166,154,184', [[0, 0.22], [0.35, 0.34], [0.6, 0.5], [0.78, 0.82], [0.85, 1], [1, 0.75]]);
    this.hazeBack = EscapeMode.hazeStrip('58,48,70', [[0, 0.15], [0.25, 0.55], [0.55, 0.9], [0.8, 1], [1, 1]]);
    this.redEdge = EscapeMode.redVignette();
    // 궁궐 곳곳에 놓인 연기 덩어리 (천천히 흐르며 출렁인다). 앞쪽 덩어리는 지면 · 중층 · 상층에 고루 건다
    //  dy: 그 자리 바닥(floorY)에서 잰 높이 — 세로로 긴 맵에서는 층 간격만큼 늘린다
    const D = G.map, r = U.rng(31), ks = (this.ks = (D.height || CFG.VIEW_H) > CFG.VIEW_H ? 1.27 : 1);
    this.backPuffs = [];
    for (let i = 0; i < D.width / 55; i++) {
      this.backPuffs.push({ x: r() * D.width, dy: (r.range(150, 450) - 456) * ks, s: r.int(0, this.billowBack.length - 1), vx: r.range(-7, 7), a: r.range(0.6, 1), ph: r() * TAU });
    }
    this.frontPuffs = [];
    for (let i = 0; i < D.width / 64; i++) {
      const tier = r(), y = tier < 0.45 ? r.range(440, 486) : tier < 0.8 ? r.range(300, 370) : r.range(190, 250);
      this.frontPuffs.push({ x: r() * D.width, dy: (y - 456) * ks, s: r.int(0, this.billowFront.length - 1), vx: r.range(-12, 12), a: r.range(0.5, 1), ph: r() * TAU });
    }
    this.startTip = '오른쪽 증기기관 앞에서 E — 핵심 부품을 부순다';
    this.reset(false);
  }

  get D() { return this.G.map; }
  get ventSpot() { return this.D.vent.x + 98; }
  // 그 x에서 걷는 바닥 높이 (맵 데이터 lows: 지하가 바닥인 구간, 나머지는 마당 yardY). 연기 덩어리 · 가닥의 높이 기준 —
  // 구간 경계에서 갑자기 튀지 않도록 앞뒤 240px에 걸쳐 고르게 잇는다
  floorY(x) {
    const D = this.D, Y = D.yardY == null ? D.groundY : D.yardY;
    if (!D.lows) return D.groundY;
    let sum = 0;
    for (const o of [-120, -60, 0, 60, 120]) sum += D.lows.some(([a, b]) => x + o >= a && x + o < b) ? D.groundY : Y;
    return sum / 5;
  }   // 컷신: 연호가 환풍구 루버에 연기를 불어넣는 자리 (밸브 핸들 오른쪽)

  // 처음 상태 (체크포인트 = 증기기관 직전). respawn이면 병사도 전부 처음 자리로
  reset(respawn) {
    const G = this.G, D = this.D, L = G.level;
    Object.assign(this, {
      phase: 'approach', t: 0, prompt: null, hideNear: null, hidden: null,
      alarmT: 0, whistle: 0, escapeT: 0, timeLeft: CFG.ESCAPE_TIME, lastSec: -1, warned: false, doneT: 0,
      timerOn: false, timerT: 0,              // 해시계는 컷신이 끝나야 돈다
      cine: null, cineK: 0, cineCam: null,    // 컷신 진행 · 시네마틱 바 0..1 · 카메라 초점 {x, y, z}
    });
    this.stats = { detections: 0, hides: 0, escapeTime: 0, timeLeft: 0 };
    this.jets = D.steamJets.map((j) => ({ ...j, t: j.offset || 0, state: 'idle', hit: new Set() }));
    L.resetCrumbles();
    Object.assign(L, { alarmOn: false, coreBroken: false, brokenT: 0, ventOpen: false, ventT: 0 });
    if (respawn) {
      G.enemies = D.spawns.map((s) => new Guard(s));
      G.fireZones = [];
    }
    // S-03 경보와 함께 깨어나는 기계 보병: 처음부터 제자리에 무릎 꿇고 잠들어 있다 (때리거나 태울 수 없다)
    for (const s of D.alarmSpawns) G.enemies.push(new Guard({ ...s, mech: true, dormant: true }));
    const P = G.player;
    if (P) Object.assign(P, { hidden: false, locked: false, cine: null });
  }

  // ── 연기 (S-04 · S-05 · S-07) ──────────────────────────
  // 해시계가 돌수록 1 → SMOKE_THIN_MIN까지 옅어진다
  get thin() {
    const r = this.timeLeft / CFG.ESCAPE_TIME;
    return CFG.SMOKE_THIN_MIN + (1 - CFG.SMOKE_THIN_MIN) * Math.pow(r, 0.6);
  }
  // 궁궐 전체 연기의 양 0..1 (화면 연출용): 주입 뒤 1.6초에 걸쳐 차오르고 점점 옅어진다
  get level() {
    if (this.phase !== 'escape' && this.phase !== 'done') return 0;
    return Math.min(1, this.escapeT / 1.6) * this.thin;
  }
  // 환풍구에서 번져 나간 정도 0..1: 연기 앞머리가 초당 CFG.SMOKE_SPREAD px로 서쪽(과 기관실 안쪽)으로 퍼진다
  spread(x) {
    return U.clamp((this.escapeT * CFG.SMOKE_SPREAD - Math.abs(this.D.vent.x - x)) / CFG.SMOKE_SPREAD_RAMP, 0, 1);
  }
  // 구역별 농도 (맵 데이터 smokeZones). 경계는 140px에 걸쳐 부드럽게
  baseDensity(x) {
    const D = this.D;
    let d = D.smokeBase;
    for (const [x1, x2, zd] of D.smokeZones) {
      const w = U.clamp((Math.min(x - x1, x2 - x) + 70) / 140, 0, 1);
      if (w > 0) d = U.lerp(d, zd, w);
    }
    return d;
  }
  // 실제 농도 = 구역 농도 × 번진 정도 × 남은 연기 양
  densityAt(x) {
    if (this.phase !== 'escape' && this.phase !== 'done') return 0;
    return this.baseDensity(x) * this.spread(x) * this.thin;
  }

  // ── 병사 AI가 묻는 것 (enemy.js) ───────────────────────
  visionScale(e) { return 1 - CFG.SMOKE_SIGHT_CUT * this.densityAt(e.x); }
  visible(P, e, d) {
    if (this.hidden) return e.state === 'combat' && d < 70;   // 숨는 걸 코앞에서 본 병사만 끌어낸다
    if (this.densityAt(P.x) >= CFG.SMOKE_HIDE_DENSITY && d > 54) return false;   // 짙은 연기 속
    return true;
  }
  onDetected() { if (this.phase === 'escape' && this.G.state === 'play') this.stats.detections++; }
  onPlayerHurt() { if (this.hidden) this.unhide(); }
  // 컷신의 'hack' 애니메이션에서 낫이 부품에 닿는 프레임
  onHackStrike() {
    const G = this.G, c = this.D.engine.core, P = G.player;
    G.fx.slash(P.x, P.y, P.facing, this.cine ? 1 + (this.cine.hits++ % 2) : 1);
    G.fx.sparks(c.x - 4, c.y + 4, 8, -1, ['#ffffff', '#ffd060', '#ff5a3a'], 260, 1.1);
    G.fx.light(c.x, c.y, 60, 'white', 0.1, 0.5);
    G.addShake(0.08);
    SFX.hackHit();
  }

  // ── 진행 ───────────────────────────────────────────────
  update(dt) {
    const G = this.G, D = this.D, L = G.level, P = G.player, I = Input;
    this.t += dt;
    const playing = G.state === 'play' && !P.dead;
    this.prompt = null;
    if (this.cine) this.updateCine(dt);
    else this.updateHide(dt, playing);

    if (this.phase === 'approach') {
      // S-01 증기기관 앞에서 E → 컷신 (S-02 파괴 · S-03 경보 · S-04 연기 주입)
      const near = playing && !this.cine && !this.hidden && P.onGround && Math.abs(P.x - D.engine.x) < D.engine.range;
      if (near) this.prompt = 'engine';
      if (near && I.hit('interact') && P.hurtT <= 0 && P.dashT <= 0) this.startCine();
    } else if (this.phase === 'alarm') {
      this.alarmT += dt;
      if (this.whistle < 3 && this.alarmT >= 0.4 + this.whistle * 1.5) { this.whistle++; SFX.alarm(); }
    } else if (this.phase === 'escape') {
      this.escapeT += dt;
      if (this.timerOn && G.state === 'play') { this.timerT += dt; this.timeLeft = Math.max(0, this.timeLeft - dt); }
      if (Math.random() < dt * 8 && Math.abs(D.vent.x - G.cam.x - CFG.VIEW_W / 2) < 700) {   // 환풍구 루버 틈으로 새어 나오는 연기
        G.fx.steam(D.vent.x + U.rand(-34, 34), D.groundY - U.rand(60, 150), 1, { ang: Math.PI + U.rand(-0.5, 0.5), smin: 20, smax: 60,
          c: '#b4a6ba', a: 0.32, r0: 5, r1: 22, lmin: 1.2, lmax: 2.0, rise: 24, drag: 0.8 });
      }
      this.smokeWisps(dt);
      if (this.timerOn) {
        // 해시계 바늘이 한 칸 옮겨 갈 때마다 째깍 · 똑딱 (마지막 20%는 높고 크게)
        const sec = Math.ceil(this.timeLeft), warn = this.timeLeft / CFG.ESCAPE_TIME <= CFG.TIMER_WARN;
        if (G.state === 'play' && sec !== this.lastSec) {
          this.lastSec = sec;
          if (sec > 0) SFX.tick(warn, sec % 2 === 0);
          if (warn && !this.warned) { this.warned = true; G.hud.setTip('해시계가 다 돌아간다 — 연기가 걷히고 있다!', 4); }
        }
        // 정문(doors.exit)에 닿으면 game이 퇴장 컷신을 열고 onExit를 부른다 (js/flow.js)
        if (G.state === 'play' && this.timeLeft <= 0) G.fail('time');
      }
    } else if (this.phase === 'done') this.doneT += dt;

    // 맵 그림이 쓰는 상태
    L.alarmOn = this.phase !== 'approach';
    if (L.coreBroken) L.brokenT += dt;
    if (L.ventOpen) L.ventT += dt;
    this.updateJets(dt);
  }

  // ── 컷신 (ESC_CINE 대본) ───────────────────────────────
  startCine() {
    const G = this.G, P = G.player, sx = this.D.engine.core.x - 46;   // 낫이 핵에 닿는 자리
    if (this.hidden) this.unhide();
    P.cancelCombo();
    P.stopSpray();
    P.cine = { tx: sx, speed: 230, face: 1, anim: null };
    this.cine = { t: 0, hits: 0, skipped: false, heroX: sx - 36, from: { x: G.cam.x + CFG.VIEW_W / 2, y: G.cam.y + CFG.VIEW_H / 2, z: 1 } };
    this.cineCam = this.cine.from;
    for (const e of G.enemies) e.atk = null;
    SFX.whoosh();
  }

  updateCine(dt) {
    const G = this.G, D = this.D, P = G.player, c = this.cine, T = ESC_CINE, I = Input;
    if (!c.skipped && c.t > 0.35 && c.t < T.out && (I.hit('jump') || I.key('Enter') || I.key('NumpadEnter'))) this.skipCine();
    const t0 = c.t;
    c.t += dt;
    const t = c.t, at = (s) => t0 < s && t >= s;
    // 1) 클로즈업: 두 번 내리치고(hack — 낫이 닿을 때마다 onHackStrike) 크게 휘둘러 핵을 부순다
    if (at(T.hack)) { P.cine.anim = 'hack'; P.anim.play('hack', true, 10); }
    if (at(T.finisher)) { P.cine.anim = 'attack3'; P.anim.play('attack3', true, 13); SFX.slash(3); }
    if (at(T.finisher + 0.15)) G.fx.slash(P.x, P.y, P.facing, 3);
    if (at(T.brk)) this.breakCore();
    if (at(T.brk + 0.45)) P.cine.anim = null;
    // 2) 마당: 잠들어 있던 기계 보병들이 깨어난다
    if (at(T.pan) || at(T.back)) SFX.whoosh();
    if (at(T.wake)) this.wakeSleepers();
    // 3) 연호에게 돌아와 환풍구 앞으로 달려가 곰방대 연기를 불어넣는다
    if (at(T.run)) Object.assign(P.cine, { tx: this.ventSpot, speed: 250, face: -1 });
    if (at(T.spray)) { P.cine.anim = 'smoke'; SFX.ventBlow(T.burst - T.spray + 0.15); }
    if (t >= T.spray && t < T.burst && !c.skipped) this.blowSmoke(dt);
    if (at(T.open)) { G.level.ventOpen = true; G.level.ventT = 0; SFX.ventOpen(); }
    if (at(T.burst)) { P.cine.anim = null; this.injectSmoke(); }
    // 시네마틱 바 · 카메라
    this.cineK = t < T.out ? U.smooth01(U.clamp(t / T.barsIn, 0, 1)) : 1 - U.smooth01(U.clamp((t - T.out) / (T.end - T.out), 0, 1));
    this.cineCam = this.cineShot(t);
    if (t >= T.end) this.endCine();
  }

  // 컷신 카메라: 시각 → 초점(월드 좌표)과 배율 z. 장면 사이는 부드럽게 잇는다 (확대는 game.js applyZoom)
  cineShot(t) {
    const G = this.G, P = G.player, c = this.cine, T = ESC_CINE, D = this.D, F = D.cineField;
    const ease = (u) => U.smooth01(U.clamp(u, 0, 1));
    const mix = (a, b, u) => ({ x: U.lerp(a.x, b.x, u), y: U.lerp(a.y, b.y, u), z: U.lerp(a.z, b.z, u) });
    // 초점 y는 월드 좌표. 기관실 장면은 기관실 그림 좌표에 roomDy를 더한다 (세로로 긴 맵에서는 카메라가 위아래로도 따라간다)
    const ry = D.roomDy || 0;
    const close = { x: D.engine.core.x - 24, y: 360 + ry, z: 1.5 }, closeIn = { ...close, z: 1.62 };   // 연호와 핵
    const field0 = { x: F.x + 50, y: F.y, z: F.z }, field1 = { x: F.x - 20, y: F.y, z: F.z + 0.08 };   // 마당의 기계 보병 대열
    const hero = { x: c.heroX, y: 356 + ry, z: 1.45 };   // 증기기관 앞의 연호
    const vent = { x: D.vent.x + 50, y: 356 + ry, z: 1.45 }, vent1 = { ...vent, z: 1.52 };   // 환풍구와 연호
    const game = { x: U.clamp(P.x - 70 - CFG.VIEW_W / 2, 0, G.level.width - CFG.VIEW_W) + CFG.VIEW_W / 2, y: G.targetCamY() + CFG.VIEW_H / 2, z: 1 };   // 전투 화면 (왼쪽을 본다)
    if (t < T.frame) return mix(c.from, close, ease(t / T.frame));
    if (t < T.brk) return mix(close, closeIn, ease((t - T.frame) / (T.brk - T.frame)));
    if (t < T.pan) return closeIn;
    if (t < T.pan + T.panDur) return mix(closeIn, field0, ease((t - T.pan) / T.panDur));
    if (t < T.back) return mix(field0, field1, (t - T.pan - T.panDur) / (T.back - T.pan - T.panDur));
    if (t < T.back + T.backDur) return mix(field1, hero, ease((t - T.back) / T.backDur));
    if (t < T.run) return hero;
    if (t < T.spray) return mix(hero, vent, ease((t - T.run) / (T.spray - T.run)));
    if (t < T.burst) return mix(vent, vent1, ease((t - T.spray) / (T.burst - T.spray)));
    return mix(vent1, game, ease((t - T.burst) / (T.end - T.burst)));
  }

  // S-03 경보에 잠든 기계 보병이 모두 깨어난다. 컷신이 비추는 대열(cine: true)은 카메라가 오는 오른쪽부터 차례로
  wakeSleepers() {
    const G = this.G, group = G.enemies.filter((e) => e.dormant && e.spawn.cine).sort((a, b) => b.x - a.x);
    group.forEach((e, i) => e.wake(i * ESC_CINE.wakeGap));
    for (const e of G.enemies) if (e.dormant && !e.spawn.cine) e.wake(0);
  }

  // 곰방대 연기가 환풍구 루버 틈으로 빨려 들어간다 (그림만 — 병사를 혼란시키는 연막과는 다르다)
  blowSmoke(dt) {
    const G = this.G, P = G.player, D = this.D;
    if (Math.random() < dt * 34) {
      const m = P.muzzle();
      G.fx.steam(m.x, m.y, 1, { ang: Math.PI, smin: 120, smax: 220, c: '#ece2ea', a: 0.75, r0: 2, r1: U.rand(6, 11), lmin: 0.22, lmax: 0.38, rise: 0, drag: 1.5 });
    }
    if (Math.random() < dt * 10) {
      G.fx.steam(D.vent.x + U.rand(-30, 30), D.groundY - U.rand(60, 140), 1, { smin: 10, smax: 30, c: '#d8ccd8', a: 0.35, r0: 4, r1: 12, lmin: 0.4, lmax: 0.7, rise: 4 });
    }
  }

  // Space · Enter: 남은 장면을 건너뛰고 끝 상태(부품 파괴 · 기계 보병 기동 · 연기 주입)로 간 뒤 바를 걷는다
  skipCine() {
    const G = this.G, P = G.player, c = this.cine;
    c.skipped = true;
    if (this.phase === 'approach') this.breakCore(true);
    for (const e of G.enemies) e.wakeNow();
    Object.assign(P, { x: this.ventSpot, vx: 0, facing: -1 });
    Object.assign(P.cine, { tx: this.ventSpot, face: -1, anim: null });
    if (this.phase !== 'escape') this.injectSmoke();
    G.hitStop = 0;
    G.fx.screenFlash('#000000', 0.35, 0.85);
    c.t = Math.max(c.t, ESC_CINE.out);
  }

  endCine() {
    const G = this.G, P = G.player;
    Object.assign(this, { cine: null, cineK: 0, cineCam: null });
    Object.assign(P, { cine: null, vx: 0 });
    G.cam.look = P.facing * 70;
    G.cam.x = G.targetCamX();
    G.cam.y = G.targetCamY();
    if (this.phase !== 'escape') this.injectSmoke();
    this.startTimer();
  }

  // S-02 핵심 부품 파괴 → S-03 경보 (quiet: 건너뛰기 — 화면 흔들림·히트스톱 없이)
  breakCore(quiet = false) {
    const G = this.G, D = this.D, c = D.engine.core;
    Object.assign(this, { phase: 'alarm', alarmT: 0, whistle: 0 });
    G.level.coreBroken = true;
    G.level.brokenT = 0;
    G.fx.burst(c.x, c.y, 46, ['#ffffff', '#ffb0a0', '#ff4a4a', '#b81e36'], 440);
    G.fx.sparks(c.x, c.y, 24, -1, ['#ffd060', '#ff4a3a', '#ffffff'], 360, 1.4);
    G.fx.debris(c.x, c.y, 14, ['#b8893a', '#e0b860', '#3a2a1c', '#ff4a4a']);
    G.fx.steam(c.x, c.y, 18, { c: '#e0d4e0', a: 0.7, smin: 60, smax: 200, r1: 22 });
    G.fx.ring(c.x, c.y, 6, 120, 0.4, '#ff5a4a', 3);
    G.fx.light(c.x, c.y, 300, 'red', 0.8, 0.9);
    if (!quiet) {
      G.fx.screenFlash('#ff3030', 0.3, 0.45);
      G.addShake(0.9);
      G.addHitStop(0.12);
    }
    SFX.coreBreak();
    SFX.explosion();
    SFX.gong();
    // S-03 경계도 최대: 깨어 있던 병사가 모두 경보 상태. 기관실 가까이 있던 병사는 곧장 달려온다 (잠든 기계 보병은 컷신에서 깨어난다)
    for (const e of G.enemies) {
      if (e.dead || e.dormant) continue;
      e.alarm = true;
      if (Math.abs(e.x - c.x) < 700) { e.lastSeen = { x: c.x - 80, y: D.groundY }; e.setState('combat', G); }
      else if (e.state === 'patrol') e.setState('suspicious', G);
    }
  }

  // S-04 환풍구에서 궁궐로 연기가 쏟아진다 (컷신 끝 무렵). 해시계는 컷신이 끝나야 돈다 (startTimer)
  injectSmoke() {
    const G = this.G, D = this.D;
    Object.assign(this, { phase: 'escape', escapeT: 0, timeLeft: CFG.ESCAPE_TIME, timerOn: false, timerT: 0 });
    if (!G.level.ventOpen) { G.level.ventOpen = true; G.level.ventT = 0; }
    G.fx.steam(D.vent.x, D.groundY - 50, 30, { c: '#c8bccc', a: 0.7, smin: 60, smax: 220, r1: 30, lmin: 0.8, lmax: 1.6, rise: 20 });
    G.fx.steam(D.vent.x - 40, D.groundY - 90, 16, { ang: Math.PI, c: '#b4a6ba', a: 0.6, smin: 140, smax: 320, r1: 26, lmin: 0.9, lmax: 1.5, rise: 6, drag: 1.2 });
    G.addShake(0.35);
    SFX.steamJet();
  }

  // S-06 해시계 시작 (컷신이 끝나 전투 화면으로 돌아왔을 때). 서쪽 정문(출구 문)이 열린다
  startTimer() {
    Object.assign(this, { timerOn: true, timerT: 0, lastSec: Math.ceil(this.timeLeft) });
    SFX.timerStart();
    this.G.openExit();
    this.G.hud.setTip('← 서쪽 정문까지 탈출 · 짙은 연기 속과 가마·병풍 뒤(S)는 들키지 않는다', 7);
  }

  // S-09 열린 정문에 닿았다 (game → js/flow.js beginExit): 탈출 성공 — 해시계가 멈추고 퇴장 컷신으로
  onExit() {
    Object.assign(this.stats, { escapeTime: this.timerT, timeLeft: this.timeLeft });
    this.phase = 'done';
    this.doneT = 0;
    if (this.hidden) this.unhide();
    SFX.escape();
  }

  // ── 숨기 (가마·병풍, S) ────────────────────────────────
  updateHide(dt, playing) {
    const P = this.G.player, I = Input;
    if (this.hidden) {
      if (!playing || I.hit('down') || I.hit('jump') || I.hit('left') || I.hit('right') || I.hit('dash') || I.hit('interact')) {
        this.unhide();
        return;
      }
      P.x = U.approach(P.x, this.hidden.x, 260 * dt);
      this.prompt = 'unhide';
      return;
    }
    this.hideNear = null;
    // 숨을 곳과 같은 층 마루에 서 있을 때만 (마당의 가마 위 회랑에서는 숨을 수 없다 · 누각 2층 병풍은 2층에서)
    if (!playing || !P.onGround || P.cine || P.atk || P.hurtT > 0 || P.dashT > 0 || P.locked) return;
    for (const h of this.D.hides) {
      if (Math.abs(P.y - (h.y || this.D.groundY)) < 2 && Math.abs(P.x - h.x) < h.w / 2) { this.hideNear = h; break; }
    }
    if (!this.hideNear) return;
    this.prompt = 'hide';
    if (I.hit('down') && !I.down('jump')) this.hide(this.hideNear);
  }
  hide(h) {
    const G = this.G, P = G.player;
    this.hidden = h;
    P.hidden = true;
    P.vx = 0;
    P.stopSpray();
    P.cancelCombo();
    this.stats.hides++;
    G.fx.dust(h.x, h.y || this.D.groundY, 4);
    SFX.hide(false);
  }
  unhide() {
    this.hidden = null;
    this.G.player.hidden = false;
    SFX.hide(true);
  }

  // ── 증기 분출 배관 ─────────────────────────────────────
  // 주기마다 대기 → 예열(떨리며 김) 0.75초 → 분출 0.9초. 분출 기둥에 닿으면 연호도 병사도 다친다
  // (순찰로는 배관을 피해 짜여 있다 — 쫓아오던 병사를 분출에 끌어들일 수 있다)
  jetY(j) { return j.y == null ? this.D.groundY : j.y; }   // 분출구가 놓인 바닥
  jetBox(j) { return { x: j.x - 15, y: this.jetY(j) - j.h, w: 30, h: j.h }; }
  updateJets(dt) {
    const G = this.G, P = G.player;
    const mid = G.cam.x + CFG.VIEW_W / 2;
    for (const j of this.jets) {
      const gy = this.jetY(j);
      const prev = j.state;
      j.t = (j.t + dt) % j.period;
      const burstAt = j.period - 0.9, warnAt = burstAt - 0.75;
      j.state = j.t >= burstAt ? 'burst' : j.t >= warnAt ? 'warn' : 'idle';
      const near = Math.abs(j.x - mid) < 620;
      if (j.state !== prev) {
        if (j.state === 'warn' && near) SFX.from(j.x, gy).steamWarn();
        if (j.state === 'burst') { j.hit.clear(); if (near) SFX.from(j.x, gy).steamJet(); }
      }
      if (j.state === 'burst') {
        const box = this.jetBox(j);
        if (!P.dead && !j.hit.has(P) && U.overlap(box, P.hurtbox())) { j.hit.add(P); P.takeDamage(CFG.STEAM_JET_DAMAGE, j.x, G, 'steam'); }
        for (const e of G.enemies) {
          if (e.dead || e.dormant || j.hit.has(e) || !U.overlap(box, e.hurtbox())) continue;
          j.hit.add(e);
          Object.assign(e, { flashT: 0.1, stagger: 0.45, atk: null, vx: (e.x < j.x ? -1 : 1) * 200 });
          e.damage(1, G, 'steam');
        }
        if (near && Math.random() < dt * 50) {
          G.fx.steam(j.x + U.rand(-6, 6), gy - U.rand(10, j.h * 0.9), 1, { ang: -Math.PI / 2 + U.rand(-0.3, 0.3), smin: 40, smax: 110,
            c: '#f0eaf2', a: 0.45, r0: 6, r1: 18, lmin: 0.4, lmax: 0.8, rise: 60 });
        }
      } else if (j.state === 'warn' && near && Math.random() < dt * 16) {
        G.fx.steam(j.x + U.rand(-5, 5), gy - 6, 1, { ang: -Math.PI / 2 + U.rand(-0.5, 0.5), smin: 20, smax: 60, c: '#e8e0ec', a: 0.4, r0: 2, r1: 7, lmin: 0.3, lmax: 0.5, rise: 20 });
      }
    }
  }

  // ── 그리기 (월드 좌표) ─────────────────────────────────
  // 배우 위: 병사의 등롱 (기계 보병은 등롱 대신 붉은 눈구멍) · 증기 기둥 · 숨은 자리의 앞모습
  renderFront(ctx, camX, t) {
    const G = this.G;
    for (const e of G.enemies) {
      if (e.dead || e.removed || e.mech || e.x < camX - 60 || e.x > camX + CFG.VIEW_W + 60) continue;
      const lx = Math.round(e.x - e.facing * 7), ly = Math.round(e.y - 52);
      PX.rect(ctx, lx, ly - 5, 1, 5, '#1a1014');
      PX.rect(ctx, lx - 3, ly, 7, 2, '#c9a04a');
      PX.rect(ctx, lx - 3, ly + 2, 7, 7, e.state === 'combat' ? '#ff5a3a' : '#ffcf7a');
      PX.rect(ctx, lx - 3, ly + 2, 1, 7, '#fff0c0');
      PX.rect(ctx, lx - 3, ly + 9, 7, 2, '#c9a04a');
    }
    for (const j of this.jets) if (j.x > camX - 40 && j.x < camX + CFG.VIEW_W + 40) this.drawJet(ctx, j, t);
    if (this.hidden) G.level.drawHide(ctx, this.hidden);
  }

  drawJet(ctx, j, t) {
    const gy = this.jetY(j);
    if (j.state === 'warn') {
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 40);
      PX.rect(ctx, j.x - 9 + Math.round(Math.sin(t * 60)), gy - 3, 18, 2, '#ff8a3a');
      ctx.globalAlpha = 1;
    } else if (j.state === 'burst') {
      const u = (j.t - (j.period - 0.9)) / 0.9;
      const h = j.h * Math.min(1, u * 7), fade = u > 0.75 ? (1 - u) / 0.25 : 1;
      for (let y = 0; y < h; y += 5) {
        const k = y / j.h;
        const w = 10 + k * 26 + Math.sin(t * 31 + y * 0.35) * 3;
        ctx.globalAlpha = (0.85 - k * 0.6) * fade;
        PX.rect(ctx, j.x - w / 2 + Math.sin(t * 17 + y * 0.2) * 2, gy - y - 5, w, 5, k < 0.18 ? '#ffffff' : k < 0.6 ? '#eae4ee' : '#cfc6d6');
      }
      ctx.globalAlpha = 1;
    }
  }

  // ── 궁궐을 채운 연기 (S-04) ────────────────────────────
  // 건물 뒤 (월드 좌표 · 월드 레이어 직전): 하늘을 덮는 안개와 지붕 너머로 피어오르는 큰 연기 덩어리
  renderBack(ctx, ox, oy) {
    if (this.level <= 0.01) return;
    const B = this.bctx, W = this.back.width, H = this.back.height;
    B.clearRect(0, 0, W, H);
    this.drawHaze(B, this.hazeBack, ox, 0.62);
    this.drawBillows(B, this.backPuffs, this.billowBack, ox, oy, 0.9);
    B.globalAlpha = 1;
    ctx.save();
    ctx.imageSmoothingEnabled = true;   // 반해상도 연기를 부드럽게 키운다
    ctx.drawImage(this.back, ox, oy, CFG.VIEW_W, CFG.VIEW_H);
    ctx.restore();
  }

  // 배우 앞 (화면 좌표): 뿌연 안개 · 층마다 걸린 연기 덩어리 · 바닥에 깔린 연기. 연호 주변은 걷어 낸다 (피드백 #4)
  renderFog(ctx, ox, oy) {
    if (this.level <= 0.01) return;
    const F = this.fctx, W = this.fog.width, H = this.fog.height;
    F.globalCompositeOperation = 'source-over';
    F.clearRect(0, 0, W, H);
    this.drawHaze(F, this.hazeFront, ox, 0.52);
    this.drawBillows(F, this.frontPuffs, this.billowFront, ox, oy, 0.8);
    const P = this.G.player;
    if (!P.dead) {
      const fx = (P.x - ox) / 2, fy = (P.y - 52 - oy) / 2, fr = 44;
      const g = F.createRadialGradient(fx, fy, fr * 0.3, fx, fy, fr);
      g.addColorStop(0, 'rgba(0,0,0,0.92)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.6)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      F.globalCompositeOperation = 'destination-out';
      F.globalAlpha = 1;
      F.fillStyle = g;
      F.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
      F.globalCompositeOperation = 'source-over';
    }
    F.globalAlpha = 1;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.fog, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
    ctx.restore();
  }

  // 세로 안개 띠: 화면을 16px 기둥으로 나눠 그 자리 농도만큼 칠한다 (바닥 쪽이 짙다)
  drawHaze(B, strip, ox, k) {
    const H = this.back.height;
    for (let sx = 0; sx < this.back.width; sx += 8) {
      const d = this.densityAt(ox + sx * 2 + 8);
      if (d < 0.02) continue;
      B.globalAlpha = Math.min(0.95, d * k);
      B.drawImage(strip, sx, 0, 8, H);
    }
  }

  // 연기 덩어리: 각자 천천히 흐르고(맵 끝에서 반대편으로 돌아온다) 위아래로 출렁인다. 진하기는 그 자리 농도를 따른다
  drawBillows(B, list, sprites, ox, oy, k) {
    const Wd = this.D.width, W = this.back.width;
    for (const p of list) {
      let x = (p.x + this.t * p.vx) % Wd;
      if (x < 0) x += Wd;
      const s = sprites[p.s], sx = Math.round((x - ox) / 2 - s.width / 2);
      if (sx < -s.width || sx > W) continue;
      const d = this.densityAt(x);
      if (d < 0.04) continue;
      B.globalAlpha = Math.min(0.95, d * k * p.a);
      B.drawImage(s, sx, Math.round((this.floorY(x) + p.dy + Math.sin(this.t * 0.45 + p.ph) * 5 - oy) / 2) - s.height);
    }
  }

  // 움직임: 화면 안 짙은 곳에서 느린 연기 가닥이 피어오르고, 번지는 연기 앞머리가 서쪽으로 밀려간다
  smokeWisps(dt) {
    const G = this.G, D = this.D, lv = this.level;
    if (lv < 0.08) return;
    if (Math.random() < dt * 7 * lv) {
      const x = G.cam.x + U.rand(0, CFG.VIEW_W), d = this.densityAt(x);
      if (d > 0.2) {
        G.fx.steam(x, this.floorY(x) - this.ks * U.pick([U.rand(-14, 36), U.rand(96, 176), U.rand(216, 286)]), 1, { ang: -Math.PI / 2 + U.rand(-0.5, 0.5), smin: 6, smax: 20,
          c: '#9a8eae', a: 0.2 * d, r0: 12, r1: 40, lmin: 2.2, lmax: 3.4, rise: 8, drag: 0.4 });
      }
    }
    const front = D.vent.x - this.escapeT * CFG.SMOKE_SPREAD;
    if (front > 0 && front > G.cam.x - 100 && front < G.cam.x + CFG.VIEW_W + 100 && Math.random() < dt * 10) {
      G.fx.steam(front + U.rand(0, 80), this.floorY(front) - this.ks * U.rand(-14, 286), 1, { ang: Math.PI + U.rand(-0.25, 0.25), smin: 120, smax: 240,
        c: '#a89cba', a: 0.2, r0: 10, r1: 26, lmin: 0.5, lmax: 0.9, rise: 6, drag: 1.4 });
    }
  }

  // 연기 속 병사는 어두운 실루엣으로 비친다 (피드백 #4)
  renderSilhouettes(ctx, onScreen) {
    if (this.level <= 0.05) return;
    for (const e of this.G.enemies) {
      if (e.removed || e.dead || e.dormant || e.confusedT > 0 || !onScreen(e.x)) continue;
      const d = this.densityAt(e.x);
      if (d >= 0.15) e.render(ctx, U.clamp(0.2 + d * 0.55, 0, 0.7), true);
    }
  }

  // 빛 (가산 합성, 월드 좌표): 순찰병 등불 시야 · 경보등 · 환풍구 안내 · 출구
  renderLights(ctx, camX, t) {
    const G = this.G, D = this.D, L = G.level, gy = D.groundY;
    const vis = (x, m = 200) => x > camX - m && x < camX + CFG.VIEW_W + m;
    // 순찰병 시야 범위 — 등불 빛이 닿는 만큼이 지금 그 병사가 볼 수 있는 거리다 (기계 보병은 붉은 눈빛, 잠든 동안은 없다)
    for (const e of G.enemies) {
      if (e.dead || e.removed || e.dormant || !vis(e.x, 380)) continue;
      const combat = e.state === 'combat';
      const len = Math.max(20, e.confused ? CFG.CONFUSED_VISION : e.visionRange(G));
      const ex = e.x + e.facing * 6, ey = e.y - 76;
      const a = combat ? 0.16 : 0.1 + this.level * 0.07;
      const g = ctx.createRadialGradient(ex, ey, 6, ex, ey, len);
      g.addColorStop(0, combat ? `rgba(255,80,60,${a})` : e.mech ? `rgba(255,128,104,${a})` : `rgba(255,214,150,${a})`);
      g.addColorStop(1, e.mech ? 'rgba(255,90,70,0)' : 'rgba(255,200,140,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      if (combat || e.confused) ctx.arc(ex, ey, len, 0, TAU);
      else {
        const half = 0.68, base = e.facing > 0 ? 0 : Math.PI;
        ctx.moveTo(ex, ey);
        ctx.arc(ex, ey, len, base - half, base + half);
        ctx.closePath();
      }
      ctx.fill();
      if (!e.mech) {
        ctx.globalAlpha = 0.55;
        ctx.drawImage(ASSETS.glow.orange, e.x - e.facing * 7 - 16, e.y - 62, 32, 32);
        ctx.globalAlpha = 1;
      }
    }
    if (L.alarmOn) {   // 담장 위 경보등이 붉게 깜빡인다
      for (const lamp of L.alarmLamps) {
        if (!vis(lamp.x)) continue;
        ctx.globalAlpha = 0.2 + 0.4 * Math.max(0, Math.sin(t * 5 + lamp.x * 0.01));
        ctx.drawImage(ASSETS.glow.red, lamp.x - 50, lamp.y - 50, 100, 100);
      }
      ctx.globalAlpha = 1;
    }
    if (this.phase === 'alarm' && vis(D.vent.x)) {   // 경보 중: 환풍구 위치를 알리는 빛
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(t * 6);
      ctx.drawImage(ASSETS.glow.white, D.vent.x - 64, gy - 160, 128, 128);
      ctx.globalAlpha = 1;
    }
    const gate = this.G.doors.exit, open = gate ? gate.o : 1;   // 정문이 열린 만큼 (퇴장 컷신에서 닫히면 사라진다)
    if (open > 0 && vis(D.exitX, 300)) {   // 정문 밖 달빛
      ctx.globalAlpha = (0.32 + 0.12 * Math.sin(t * 2)) * open;
      ctx.drawImage(ASSETS.glow.white, D.exitX - 170, (D.exitY == null ? gy : D.exitY) - 240, 230, 270);
      ctx.globalAlpha = 1;
    }
    for (const j of this.jets) {
      if (j.state !== 'warn' || !vis(j.x)) continue;
      ctx.globalAlpha = 0.45;
      ctx.drawImage(ASSETS.glow.orange, j.x - 26, this.jetY(j) - 32, 52, 52);
      ctx.globalAlpha = 1;
    }
  }

  // 화면 전체: 경보의 붉은 맥동 (경고 구간엔 빨라진다)
  renderScreen(ctx, t) {
    if (this.phase !== 'alarm' && this.phase !== 'escape') return;
    const warn = this.phase === 'escape' && this.timeLeft / CFG.ESCAPE_TIME <= CFG.TIMER_WARN;
    const pulse = 0.5 + 0.5 * Math.sin(t * (warn ? 9 : 4.5));
    ctx.globalAlpha = (this.phase === 'alarm' ? 0.5 : warn ? 0.45 : 0.16) * pulse;
    ctx.drawImage(this.redEdge, 0, 0);
    ctx.globalAlpha = 1;
  }

  // ── HUD (고해상도 캔버스) ──────────────────────────────
  drawHUD(ctx, hud, toScreen) {
    const G = this.G, D = this.D;
    // 해시계는 컷신이 끝나 시간이 흐르기 시작하면 (탈출에 성공하면 퇴장 컷신과 함께 HUD가 숨는다)
    if (this.timerOn && this.phase === 'escape') this.drawSundial(ctx, hud);
    if (this.prompt && G.state === 'play' && !this.cine) {
      let wx, wy, key = 'E', label;
      if (this.prompt === 'engine') { wx = D.engine.core.x; wy = D.engine.core.y - 58; label = '핵심 부품 파괴'; }
      else {
        const h = this.prompt === 'hide' ? this.hideNear : this.hidden;
        wx = h.x; wy = (h.y || D.groundY) - h.h - 30; key = 'S';
        label = this.prompt === 'hide' ? `${h.kind === 'gama' ? '가마' : '병풍'} 뒤에 숨기` : '나오기';
      }
      const [sx, sy] = toScreen(wx, wy);
      this.drawPrompt(ctx, hud.k, sx, sy, key, label);
    }
  }

  // 컷신: 위아래 시네마틱 바 (cineK만큼 화면 밖에서 밀려 들어온다) · 아래 바 자막 · 위 바 오른쪽 건너뛰기 안내
  drawCine(ctx, hud) {
    const k = hud.k, W = hud.c.width, H = hud.c.height, c = this.cine;
    const bh = Math.round(H * 0.12 * this.cineK);
    if (bh <= 0) return;
    ctx.save();
    ctx.fillStyle = '#040206';
    ctx.fillRect(0, 0, W, bh);
    ctx.fillRect(0, H - bh, W, bh);
    const ln = Math.max(1, Math.round(1.5 * k));
    ctx.fillStyle = 'rgba(201,160,74,0.32)';
    ctx.fillRect(0, bh - ln, W, ln);
    ctx.fillRect(0, H - bh, W, ln);
    if (c && !c.skipped) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 ${30 * k}px ${FONT}`;
      for (const [a, b, text, color] of ESC_CINE_LINES) {
        if (c.t < a || c.t > b) continue;
        ctx.globalAlpha = U.clamp(Math.min((c.t - a) / 0.25, (b - c.t) / 0.3), 0, 1);
        ctx.fillStyle = color || '#f3e2cc';
        ctx.fillText(text, W / 2, H - bh / 2 + 2 * k);
      }
      if (c.t > 0.5 && c.t < ESC_CINE.out) {
        ctx.globalAlpha = Math.min(1, (c.t - 0.5) / 0.4) * 0.85;
        ctx.font = `600 ${17 * k}px ${FONT_SANS}`;
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        const label = '건너뛰기', x = W - 40 * k, tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(243,226,204,0.85)';
        ctx.fillText(label, x, bh / 2 + 1 * k);
        ctx.font = `700 ${16 * k}px ${FONT_SANS}`;
        const kw = Math.max(26 * k, ctx.measureText('Space').width + 14 * k);
        hud.keycap(ctx, x - tw - 10 * k - kw, bh / 2, 'Space');
      }
    }
    ctx.restore();
  }

  // U-04 대상 위 키 아이콘
  drawPrompt(ctx, k, x, y, key, label) {
    y += Math.sin(this.t * 4) * 3 * k;
    const r = 21 * k, ring = r + 8 * k;
    ctx.save();
    ctx.lineWidth = 5 * k;
    ctx.strokeStyle = 'rgba(14,6,16,0.75)';
    ctx.beginPath(); ctx.arc(x, y, ring, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(20,10,22,0.88)';
    ctx.beginPath(); ctx.roundRect(x - r, y - r, r * 2, r * 2, 7 * k); ctx.fill();
    ctx.lineWidth = 2 * k;
    ctx.strokeStyle = '#e8c070';
    ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f3e2cc';
    ctx.font = `800 ${24 * k}px ${FONT_SANS}`;
    ctx.fillText(key, x, y + 1 * k);
    ctx.font = `700 ${17 * k}px ${FONT_SANS}`;
    const tw = ctx.measureText(label).width, ly = y - ring - 22 * k;
    ctx.fillStyle = 'rgba(14,6,16,0.75)';
    ctx.beginPath(); ctx.roundRect(x - tw / 2 - 11 * k, ly - 14 * k, tw + 22 * k, 28 * k, 6 * k); ctx.fill();
    ctx.fillStyle = '#f3e2cc';
    ctx.fillText(label, x, ly + 1 * k);
    ctx.restore();
  }

  // U-05 해시계 타이머 — 화면 오른쪽 가장자리에 걸친 커다란 앙부일구의 한 귀퉁이 (중심은 화면 밖 오른쪽).
  // 그림체는 바늘 에셋(asset/timer.png)에 맞춘 픽셀 아트: 어두운 외곽선 · 갈색 · 청동 · 금빛 하이라이트의 평평한 색 띠.
  // 테 · 눈금 · 시각선은 픽셀 단위로 한 번 계산해 두고(dialArt) 정수 배율 느낌으로 키워 그린다.
  // 눈금은 7칸(卯~酉) × 6 = 42칸이고 숫자는 없다. 큰 눈금마다 테에 금빛 징, 마지막 20%는 붉은 옻칠 칸.
  // 바늘(timer.png)은 끝이 테를 가리키고 장식 머리 뒤로 굴대가 화면 밖 중심까지 이어진다. 아래 卯에서 위 酉로
  // 1초마다 뚝 뚝 옮겨 간다 (살짝 넘쳤다가 제자리). 지나간 쪽은 그늘, 남은 쪽은 햇빛.
  // 컷신이 끝나면 오른쪽에서 밀려 들어오며 바늘이 끝에서 처음으로 돌아오고, 탈출하면 오른쪽으로 빠지며 사라진다
  drawSundial(ctx, hud) {
    const k = hud.k, W = hud.c.width, T = CFG.ESCAPE_TIME, N = Math.round(T), D = SUNDIAL;
    const left = Math.max(0, this.timeLeft), warn = left / T <= CFG.TIMER_WARN;
    const show = this.phase === 'done' ? Math.max(0, 1 - this.doneT / 1.5) : 1;
    const intro = Math.min(1, this.timerT / 1.1);
    const shift = (1 - U.easeOutCubic(intro)) * 620 * k + (1 - show) * 480 * k;
    const art = this.dialArt(k), u = art.u;
    const cx = W + D.CX * k + shift, cy = D.CY * k, Ri = (D.R - D.BAND) * k;
    const A0 = D.A0, A1 = D.A1;
    const ang = (sec) => A0 + ((A1 - A0) * sec) / N;
    const pt = (a, r) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    // 바늘 (지난 초): 초가 바뀌는 순간 0.16초 동안 튕기듯 다음 자리로
    const el = T - left, step = Math.min(N, Math.floor(el + 1e-6)), local = el - step;
    let p = step;
    if (step > 0 && step < N && local < 0.16) p = step - 1 + U.easeOutBack(local / 0.16);
    if (intro < 1) p = U.lerp(N, p, U.easeOutBack(intro));
    const ah = ang(p), as = U.clamp(ah, A0, A1), danger = A0 + (A1 - A0) * (1 - CFG.TIMER_WARN);
    const beat = left > 0 && intro >= 1 ? Math.max(0, 1 - local / 0.35) : 0;   // 한 칸 옮겨 간 순간 번쩍
    const alpha = Math.min(1, this.timerT / 0.3) * show;
    ctx.save();
    ctx.globalAlpha = alpha;

    // 테 둘레 그늘 (밝은 장면 위에서도 테가 떠 보이게)
    const R = D.R * k;
    const sh = ctx.createRadialGradient(cx, cy, Ri - 70 * k, cx, cy, R + 40 * k);
    sh.addColorStop(0, 'rgba(8,2,8,0)'); sh.addColorStop(0.45, 'rgba(8,2,8,0.5)'); sh.addColorStop(0.85, 'rgba(8,2,8,0.45)'); sh.addColorStop(1, 'rgba(8,2,8,0)');
    ctx.fillStyle = sh;
    ctx.beginPath(); ctx.arc(cx, cy, R + 40 * k, 0, TAU); ctx.arc(cx, cy, Ri - 70 * k, TAU, 0, true); ctx.fill();

    // 픽셀 층: 안쪽 면 그늘 · 햇빛 (테 아래) → 테 · 눈금 → 지나간 쪽 어둡게 · 붉은 칸 고동 (테 위)
    const Dx = art.dctx, M = art.M, ar = art.Ri, af = art.face;
    const blit = (cv) => { ctx.imageSmoothingEnabled = false; ctx.drawImage(cv, cx - M * u, cy - M * u, cv.width * u, cv.height * u); ctx.imageSmoothingEnabled = true; };
    const sect = (r1, r2, a, b, col) => {
      if (b - a < 1e-4) return;
      Dx.fillStyle = col;
      Dx.beginPath(); Dx.arc(M, M, r2, a, b); Dx.arc(M, M, r1, b, a, true); Dx.closePath(); Dx.fill();
    };
    Dx.clearRect(0, 0, art.dyn.width, art.dyn.height);
    const bands = [[af, af + (ar - af) * 0.4, 0.35], [af + (ar - af) * 0.4, af + (ar - af) * 0.75, 0.65], [af + (ar - af) * 0.75, ar, 1]];
    for (const [r1, r2, w] of bands) {
      sect(r1, r2, A0, as, `rgba(12,4,12,${0.62 * w})`);
      sect(r1, r2, as, A1, warn ? `rgba(255,70,44,${(0.3 + 0.14 * beat) * w})` : `rgba(229,188,128,${0.3 * w})`);
    }
    blit(art.dyn);
    blit(art.base);
    Dx.clearRect(0, 0, art.dyn.width, art.dyn.height);
    sect(ar - art.tick - 1, art.R + 1, A0, as, 'rgba(10,4,8,0.5)');
    if (warn) sect(ar + 3, art.R - 3, danger, A1, `rgba(255,96,64,${0.18 + 0.3 * beat})`);
    blit(art.dyn);

    // 낮 시각 卯~酉 (각 칸 가운데)
    ctx.font = `800 ${24 * k}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    [...'卯辰巳午未申酉'].forEach((ch, i) => {
      const a = A0 + ((A1 - A0) * (i + 0.5)) / 7, [x, y] = pt(a, Ri - 100 * k);
      ctx.lineWidth = 5 * k; ctx.strokeStyle = 'rgba(23,9,10,0.75)';
      ctx.strokeText(ch, x, y);
      ctx.fillStyle = a < as ? 'rgba(125,83,55,0.75)' : warn ? '#ffc0a8' : '#e5bc80';
      ctx.fillText(ch, x, y);
    });

    // 경고: 바늘 끝에서 붉은 빛이 초마다 고동친다
    const tipR = Ri - 2 * u, [tx, ty] = pt(ah, tipR);
    if (warn && left > 0) {
      const g = ctx.createRadialGradient(tx, ty, 8 * k, tx, ty, 170 * k);
      g.addColorStop(0, `rgba(255,60,40,${0.22 + 0.32 * beat})`); g.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(tx - 170 * k, ty - 170 * k, 340 * k, 340 * k);
    }

    // 바늘: timer.png (왼쪽을 가리키는 그림) — 끝을 테 안쪽에 대고 바늘 방향으로 돌린다. 장식 머리 뒤로 굴대
    const img = ASSETS.img.timer, Hn = D.HAND, s = u / Hn.block;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(ah - Math.PI);
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 12 * k; ctx.shadowOffsetX = 5 * k; ctx.shadowOffsetY = 8 * k;
    const rx = (Hn.rod - Hn.tipX) * s, ry = (Hn.axis - Hn.tipY) * s;   // 굴대: 머리 안쪽에서 중심까지 (픽셀 단위로)
    ctx.fillStyle = '#17090a';
    ctx.fillRect(rx, ry - 2.5 * u, tipR - rx, 5 * u);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#5d3a26'; ctx.fillRect(rx, ry - 1.5 * u, tipR - rx, 3 * u);
    ctx.fillStyle = '#b28152'; ctx.fillRect(rx, ry - 1.5 * u, tipR - rx, u);
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.drawImage(img, Hn.sx, Hn.sy, Hn.sw, Hn.sh, (Hn.sx - Hn.tipX) * s, (Hn.sy - Hn.tipY) * s, Hn.sw * s, Hn.sh * s);
    ctx.restore();
    if (warn) {   // 경고 중에는 바늘이 붉게 달아오른다
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * (0.25 + 0.35 * beat);
      const r = 60 * k;
      ctx.drawImage(ASSETS.glow.red, tx - r, ty - r, r * 2, r * 2);
      ctx.restore();
    }
    if (beat > 0) {   // 한 칸 옮겨 간 순간: 바늘 끝 반짝임
      ctx.globalAlpha = alpha * beat;
      const gl = ctx.createRadialGradient(tx, ty, 0, tx, ty, 24 * k);
      gl.addColorStop(0, warn ? 'rgba(255,170,140,1)' : 'rgba(255,240,200,1)'); gl.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(tx - 24 * k, ty - 24 * k, 48 * k, 48 * k);
      ctx.globalAlpha = alpha;
    }
    if (this.timerT < 1.3) {   // 등장: 테 바깥으로 김이 퍼진다
      const v = this.timerT / 1.3, puffs = SOFT.tinted('#ece4f0');
      ctx.globalAlpha = alpha * 0.55 * (1 - v);
      for (let i = 0; i < 10; i++) {
        const [x, y] = pt(A0 + ((A1 - A0) * (i + 0.5)) / 10, R + (10 + 60 * v) * k), r = (40 + 80 * v) * k;
        ctx.drawImage(puffs[i % 8], x - r, y - r, r * 2, r * 2);
      }
    }
    ctx.restore();
  }

  // 해시계 테 · 눈금 픽셀 그림 (HUD 배율 k마다 한 번). 한 칸 = SUNDIAL.PX × k 픽셀, 중심이 (M, M)인 왼쪽 반쪽 그림.
  // 픽셀마다 중심에서의 거리 · 각도로 색을 정한다 (안티앨리어싱 없는 또렷한 테)
  dialArt(k) {
    if (this._dial && this._dial.k === k) return this._dial;
    const D = SUNDIAL, C = D.COL, u = D.PX * k;
    const R = (D.R * k) / u, Ri = ((D.R - D.BAND) * k) / u, face = Ri - (D.FACE * k) / u, mid = (R + Ri) / 2;
    const M = Math.ceil(R + 8), w = M + 3, h = 2 * M + 1;
    const [base, bx] = U.makeCanvas(w, h), [dyn, dctx] = U.makeCanvas(w, h);
    const im = bx.createImageData(w, h), d = im.data;
    const rgb = {};
    for (const [n, c] of Object.entries(C)) rgb[n] = SOFT.rgb(c);
    const put = (o, c, a = 255) => { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = a; };
    const A0 = D.A0, A1 = D.A1, NT = D.SECTIONS * D.SUB, danger = A0 + (A1 - A0) * (1 - CFG.TIMER_WARN);
    const TICK = [10, 7, 4];   // 큰 · 중간 · 작은 눈금 길이 (칸)
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const x = i + 0.5 - M, y = j + 0.5 - M, r = Math.hypot(x, y);
        if (r < face - 1 || r > R + 5) continue;
        let a = Math.atan2(y, x);
        if (a < 0) a += TAU;
        const o = (j * w + i) * 4, inArc = a > A0 - 0.02 && a < A1 + 0.02;
        if (r >= Ri && r < R) {
          // 테: 바깥 외곽선 · 금빛 · 청동 · 몸통(가운데 홈) · 그늘 · 안쪽 외곽선. 마지막 20%는 붉은 옻칠
          const dr = R - r, di = r - Ri;
          if (dr < 1 || di < 1) { put(o, rgb.line); continue; }
          // 큰 눈금 자리의 징 (마름모)
          const km = Math.round(((a - A0) / (A1 - A0)) * D.SECTIONS), am = A0 + ((A1 - A0) * km) / D.SECTIONS;
          if (km >= 0 && km <= D.SECTIONS) {
            const t = (a - am) * r, q = r - mid, m = Math.abs(t) + Math.abs(q);
            if (m < 2.6) { put(o, t + q < 0 ? rgb.gold : rgb.bronze); continue; }
            if (m < 3.6) { put(o, rgb.line); continue; }
          }
          const red = a >= danger && a <= A1 + 0.3;
          if (red && dr >= 3 && di >= 3) {
            if (Math.abs((a - danger) * r) < 0.6) put(o, rgb.line);
            else put(o, dr < 4 ? rgb.redHi : di < 4 ? rgb.redDk : rgb.red);
            continue;
          }
          if (dr < 2) put(o, rgb.gold);
          else if (dr < 3) put(o, rgb.bronze);
          else if (di < 2) put(o, rgb.dark);
          else if (di < 3) put(o, rgb.shade);
          else if (Math.abs(r - mid) < 0.5) put(o, rgb.dark);
          else if (r - mid >= 0.5 && r - mid < 1.5) put(o, rgb.bronze);
          else put(o, rgb.mid);
          continue;
        }
        if (r >= R + 3 && r < R + 4) { put(o, rgb.mid); continue; }   // 바깥 금줄
        if (r >= Ri || !inArc) continue;
        // 눈금 (테 안쪽 가장자리에서 안으로) + 외곽선
        const kk = Math.round(((a - A0) / (A1 - A0)) * NT), ak = A0 + ((A1 - A0) * kk) / NT, t = Math.abs((a - ak) * r);
        const tier = kk % D.SUB === 0 ? 0 : kk % (D.SUB / 2) === 0 ? 1 : 2, len = TICK[tier], hw = tier === 0 ? 1 : 0.5;
        if (kk >= 0 && kk <= NT) {
          if (r >= Ri - len && t < hw) { put(o, ak >= danger - 1e-6 ? rgb.redHi : tier === 2 ? rgb.bronze : rgb.gold); continue; }
          if (r >= Ri - len - 1 && t < hw + 1) { put(o, rgb.line); continue; }
        }
        // 안쪽 면: 시각선 (칸 경계) · 절기선 (희미한 금빛)
        if (a < A0 || a > A1 || r < face) continue;
        const ks = Math.round(((a - A0) / (A1 - A0)) * D.SECTIONS), as = A0 + ((A1 - A0) * ks) / D.SECTIONS;
        if (r < Ri - TICK[0] - 3 && Math.abs((a - as) * r) < 0.5) { put(o, rgb.gold, 70); continue; }
        for (const f of [0.3, 0.58, 0.86]) if (Math.abs(r - (Ri - (Ri - face) * f)) < 0.5) { put(o, rgb.gold, 60); break; }
      }
    }
    bx.putImageData(im, 0, 0);
    return (this._dial = { k, u, M, R, Ri, face, tick: TICK[0], base, dyn, dctx });
  }


  // ── 미리 그려 두는 그림 ────────────────────────────────
  // 궁궐 연기 덩어리 (반해상도 픽셀 그림, cols = 그림자 · 몸통 · 밝은 면): 혹 여러 개가 옆으로 이어진 뭉게 연기
  static billowSprites(n, seed, wMin, wMax, cols) {
    const r = U.rng(seed), out = [];
    for (let v = 0; v < n; v++) {
      const w = r.int(wMin, wMax), h = Math.round(w * 0.62), m = Math.max(3, Math.round(w / 13)), lumps = [];
      for (let i = 0; i < m; i++) {
        const u = (i + 0.5) / m, rr = Math.max(3, Math.round(w * (0.09 + 0.12 * Math.sin(u * Math.PI)) * r.range(0.8, 1.15)));
        const cy = h - 3 - rr - r.range(0, Math.max(0, h - 4 - 2 * rr) * 0.6);
        lumps.push([Math.round(rr + 1 + u * (w - 2 * rr - 2)), Math.round(cy), rr]);
      }
      // 부드러운 연기 덩어리(SOFT)를 혹마다 두세 장 겹친다: 아래 그늘 → 몸통 → 위쪽 작은 덩어리
      const [c, x] = U.makeCanvas(w, h), puffs = SOFT.puffs(cols[0], cols[1], cols[2]), dark = SOFT.puffs(cols[0], cols[0], cols[1]);
      x.imageSmoothingEnabled = true;
      const put = (set, cx, cy, size, a) => { x.globalAlpha = a; x.drawImage(set[r.int(0, 7)], cx - size / 2, cy - size / 2, size, size); };
      for (const [cx, cy, rr] of lumps) put(dark, cx + 1, cy + rr * 0.25, rr * 2.7, 0.7);
      for (const [cx, cy, rr] of lumps) put(puffs, cx, cy, rr * 2.6, 0.95);
      for (const [cx, cy, rr] of lumps) put(puffs, cx - rr * 0.25, cy - rr * 0.35, rr * 1.5, 0.6);
      out.push(c);
    }
    return out;
  }
  // 세로 안개 띠 (반해상도 높이). stops = [[위치, 진하기], ...]
  static hazeStrip(rgb, stops) {
    const H = CFG.VIEW_H / 2, [c, x] = U.makeCanvas(1, H);
    const g = x.createLinearGradient(0, 0, 0, H);
    for (const [o, a] of stops) g.addColorStop(o, `rgba(${rgb},${a})`);
    x.fillStyle = g;
    x.fillRect(0, 0, 1, H);
    return c;
  }
  static redVignette() {
    const [c, x] = U.makeCanvas(CFG.VIEW_W, CFG.VIEW_H);
    const g = x.createRadialGradient(480, 270, 220, 480, 270, 600);
    g.addColorStop(0, 'rgba(200,20,30,0)');
    g.addColorStop(1, 'rgba(200,20,30,0.6)');
    x.fillStyle = g;
    x.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);
    return c;
  }
}
