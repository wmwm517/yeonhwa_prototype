'use strict';
// ─────────────────────────────────────────────────────────────
// 일반 병사 1종 (7.3) — 창 근접 공격, 낫 3타 처치
// 왕의 제어 장치가 달린 증기 의수(붉은 불빛)를 단 경비병 (스토리보드 CUT 03)
// 경계도: 평상(순찰) → 의심(?) → 교전(!) Y-20~22
// 정면 방어: 교전 중인 병사는 정면 낫을 창대로 막는다 (guardHit · CFG.GUARD_*). 3타는 방어를 깨뜨린다.
//  신병(rookie): 전립 대신 무명 두건 · 잿빛 푸른 군복 — 막지 못하고 경보도 외치지 않는다 (맵 1 초반)
// 경보: 교전에 들어간 병사가 징을 울리며 외친다 (shoutT — game.js updateAlarm) → 다 외치면 증원
// 맵 4의 기계 보병(mech): 놋쇠 얼굴판 · 등에 멘 보일러 · 붉은 눈구멍. 경보 전에는 무릎을 꿇고 잠들어 있다가(dormant)
//  컷신에서 깨어나(wake) 김을 뿜고 일어서서 창을 비스듬히 겨눈 채 순찰한다
// ─────────────────────────────────────────────────────────────
const GC = {
  hat: '#161018', hatHi: '#3a2e3e', plume: '#c2283a', plumeHi: '#e8505a',
  skin: '#c08a68', skinSh: '#7a4a3c', eye: '#2a1418', eyeRed: '#ff3a3a',
  red: '#8e2433', redDk: '#651a27', redHi: '#a83440', vest: '#241a24', vestHi: '#3a2a36',
  belt: '#2e2a44', gold: '#c9a04a', white: '#d8d0c4',
  pants: '#2b1d28', pantsDk: '#1e141c', wrap: '#cfc6b8', wrapDk: '#958a82', shoe: '#120c12',
  brass: '#b8893a', brassDk: '#6e5022', brassHi: '#e0b860', joint: '#ff2a3a', jointDim: '#8a1a26',
  shaft: '#5a3a26', steel: '#d8dde6', steelDk: '#8a93a6', tassel: '#c22a3a',
  iron: '#2e2a36', ironHi: '#4e4658', ironDk: '#16121a', visor: '#ff3a2a', visorDim: '#2a1418', pilot: '#ffb040',
  cloth: '#c8bca8', clothHi: '#e6dccb', clothDk: '#8a7e70',   // 신병 두건
};
// 신병 군복: 붉은 군복 대신 잿빛 푸른 무명 (멀리서도 전립 쓴 병사와 갈린다)
const GC_ROOKIE = Object.assign({}, GC, { red: '#4e5a74', redDk: '#36405a', redHi: '#64728e' });
const GW = 300, GH = 196, GOX = 150, GOY = 176;
let _gS = null, _gSx, _gO, _gOx;

// p.kneel 0..1: 무릎 꿇기 (윗몸이 14px 내려가고 다리는 땅에 붙은 채 접힌다) · p.mech: 기계 보병 · p.headY: 고개를 떨군 정도
function drawGuardPuppet(c, p) {
  const col = (k) => (p.flash ? '#ffffff' : k);
  const lx = (y) => Math.round(-p.lean * y);
  const kn = p.kneel || 0, M = p.mech, C = p.rookie ? GC_ROOKIE : GC;
  let oy = p.bob + Math.round(14 * kn);
  const R = (k, x, y, w, h) => { c.fillStyle = col(k); c.fillRect(Math.round(x) + lx(y + h * 0.5), Math.round(y) + oy, w, h); };
  const L = (k, x0, y0, x1, y1, w) => PX.line(c, x0 + lx(y0), y0 + oy, x1 + lx(y1), y1 + oy, col(k), w);
  const T = (x, y) => [x + lx(y), y + oy];

  const dir = [Math.cos(p.spearAng), Math.sin(p.spearAng)];
  const g = p.grip;
  const butt = [g[0] - dir[0] * (34 - p.slide), g[1] - dir[1] * (34 - p.slide)];
  const tipB = [g[0] + dir[0] * (86 + p.slide), g[1] + dir[1] * (86 + p.slide)];
  const tipE = [tipB[0] + dir[0] * 13, tipB[1] + dir[1] * 13];

  // 기계 보병: 등에 멘 작은 보일러 (몸 뒤). 기동 표시등은 잠든 동안 주황으로 느리게 깜빡이고, 깨어나면 붉다
  if (M) {
    R(GC.ironDk, -20, -73, 10, 27);
    R(GC.iron, -19, -72, 8, 25);
    R(GC.ironHi, -19, -72, 2, 25);
    R(GC.brass, -20, -67, 10, 2);
    R(GC.brass, -20, -54, 10, 2);
    R(GC.ironDk, -17, -80, 3, 8);
    R(GC.brassHi, -18, -81, 5, 1);
    R(p.pilot || GC.visor, -16, -61, 2, 2);
  }
  // 뒤팔 (생체 · 기계 보병은 놋쇠 팔)
  L(M ? GC.brassDk : C.redDk, -7, -66, p.back[0], p.back[1], 5);
  if (M) L(GC.brass, -7, -66, p.back[0], p.back[1], 3);
  R(M ? GC.brassHi : GC.skin, p.back[0] - 1, p.back[1] - 1, 3, 3);

  // 다리 (땅에 붙어 있으므로 무릎을 꿇어도 내려가지 않는다). 기계 보병은 정강이에 놋쇠 덧대
  const upper = oy;
  oy = p.bob;
  const wrap = M ? GC.brass : GC.wrap, wrapDk = M ? GC.brassDk : GC.wrapDk;
  if (kn <= 0) {
    for (const front of [false, true]) {
      const ph = p.legPh + (front ? 0 : Math.PI);
      const off = Math.round(Math.sin(ph) * p.legAmp);
      const lift = p.legAmp > 0 ? Math.round(Math.max(0, -Math.cos(ph)) * 3) : 0;
      const bx = front ? 1 : -7;
      R(front ? GC.pants : GC.pantsDk, bx + off, -24, 7, 20 - lift);
      R(front ? wrap : wrapDk, bx + off, -14 - lift, 7, 6);
      R(wrapDk, bx + off, -11 - lift, 7, 1);
      R(GC.shoe, bx + off - 1, -4 - lift, 10, 4);
    }
  } else {
    // 선 자세 ↔ 무릎 꿇은 자세 사이에서 엉덩이 · 무릎 · 발목을 옮긴다. 앞다리는 세우고, 뒷다리는 무릎과 정강이를 바닥에 댄다
    for (const front of [false, true]) {
      const cx = front ? 4 : -4, hip = [cx, -24 + 14 * kn];
      const knee = front ? [cx + 10 * kn, -14 + 2 * kn] : [cx - kn, -14 + 11 * kn];
      const ank = front ? [cx + 10 * kn, -4] : [cx - 13 * kn, -4 + kn];
      L(front ? GC.pants : GC.pantsDk, hip[0], hip[1], knee[0], knee[1], 7);
      L(front ? wrap : wrapDk, knee[0], knee[1], ank[0], ank[1], 6);
      if (front || kn < 0.5) R(GC.shoe, ank[0] - 4, ank[1], 10, 4);
      else R(GC.shoe, ank[0] - 5, ank[1] - 3, 4, 6);   // 뒷발은 발끝을 세운다
    }
  }
  oy = upper;
  // 치마폭 (무릎을 꿇으면 자락이 걷혀 꺾인 다리가 드러난다)
  const sw = Math.round(Math.sin(p.legPh) * p.legAmp * 0.3), sk = Math.round(5 * kn);
  R(C.redDk, -13, -46, 26, 24 - sk);
  R(C.red, -12 + sw, -44, 24, 23 - sk);
  R(C.redHi, 2 + sw, -44, 10, 22 - sk);
  R(C.redDk, sw, -36, 1, 15 - sk);
  R(GC.gold, -12 + sw, -22 - sk, 24, 1);
  // 몸통
  R(C.red, -11, -70, 22, 25);
  R(C.redDk, -11, -70, 4, 25);
  R(M ? GC.iron : GC.vest, -9, -68, 15, 21);
  R(M ? GC.ironHi : GC.vestHi, -9, -68, 15, 1);
  if (M) for (const [rx, ry] of [[-7, -65], [3, -65], [-7, -51], [3, -51]]) R(GC.brassHi, rx, ry, 1, 1);
  R(GC.gold, 5, -68, 1, 21);
  R(GC.white, 1, -71, 4, 3);
  R(GC.brassDk, -6, -62, 7, 7);
  R(GC.brass, -5, -61, 5, 5);
  R(GC.belt, -12, -47, 24, 3);
  R(GC.gold, 3, -47, 3, 3);
  // 머리 (기계 보병은 놋쇠 얼굴판에 가로로 난 눈구멍)
  const hx = p.headX, hy = p.headY || 0;
  if (M) {
    R(GC.ironDk, -2, -73, 5, 3);
    R(GC.iron, -4 + hx, -83 + hy, 9, 11);
    R(GC.brassDk, -1 + hx, -81 + hy, 6, 8);
    R(GC.brass, hx, -80 + hy, 5, 6);
    R(p.eyeRed ? GC.visor : GC.visorDim, hx, -79 + hy, 6, 2);
    R(GC.brassHi, 1 + hx, -75 + hy, 1, 1);
  } else {
    R(GC.skinSh, -2, -73, 5, 3);
    R(GC.skinSh, -4 + hx, -83 + hy, 9, 11);
    R(GC.skin, -2 + hx, -77 + hy, 7, 5);
    R(p.eyeRed ? GC.eyeRed : GC.eye, 2 + hx, -79 + hy, 2, 1);
  }
  if (p.rookie) {
    // 신병: 전립 · 깃털 없이 무명 두건을 동여맸다 (뒤통수로 매듭 꼬리가 늘어진다)
    R(GC.clothDk, -5 + hx, -87 + hy, 11, 7);
    R(GC.cloth, -4 + hx, -88 + hy, 9, 6);
    R(GC.clothHi, -3 + hx, -88 + hy, 5, 1);
    R(GC.clothDk, -5 + hx, -83 + hy, 11, 2);
    R(GC.clothDk, -9 + hx, -84 + hy, 4, 3);
    R(GC.cloth, -10 + hx, -82 + hy, 3, 5);
  } else {
    R(GC.hat, -3 + hx, -73 + hy, 8, 1);
    // 전립
    R(GC.hat, -17 + hx, -87 + hy, 34, 3);
    R(GC.hatHi, -15 + hx, -87 + hy, 30, 1);
    R(GC.hat, -6 + hx, -96 + hy, 12, 9);
    R(GC.hatHi, -5 + hx, -95 + hy, 3, 6);
    R(GC.gold, -6 + hx, -89 + hy, 12, 2);
    R(GC.plume, -1 + hx, -103 + hy, 3, 7);
    R(GC.plumeHi, hx, -103 + hy, 1, 4);
    R(GC.gold, -1 + hx, -97 + hy, 3, 1);
  }
  // 창 (낫을 막아 낸 순간 창대가 하얗게 번쩍인다)
  L(p.shaftFlash ? '#ffffff' : GC.shaft, butt[0], butt[1], tipB[0], tipB[1], 2);
  const pxv = -dir[1], pyv = dir[0];
  PX.poly(c, [
    T(tipB[0] + pxv * 3, tipB[1] + pyv * 3), T(tipE[0], tipE[1]),
    T(tipB[0] - pxv * 3, tipB[1] - pyv * 3), T(tipB[0] - dir[0] * 2, tipB[1] - dir[1] * 2),
  ], col(p.tipFlash ? '#ffffff' : GC.steel));
  L(GC.steelDk, tipB[0], tipB[1], tipE[0] - dir[0] * 4, tipE[1] - dir[1] * 4, 1);
  R(GC.tassel, tipB[0] - dir[0] * 3 - 1, tipB[1] - dir[1] * 3, 3, 5);
  // 앞팔 (증기 의수)
  const sh = [7, -66];
  const el = [(sh[0] + g[0]) / 2 - 1, (sh[1] + g[1]) / 2 + 5];
  L(GC.brassDk, sh[0], sh[1], el[0], el[1], 5);
  L(GC.brass, sh[0], sh[1], el[0], el[1], 3);
  L(GC.brassDk, el[0], el[1], g[0], g[1], 5);
  L(GC.brass, el[0], el[1], g[0], g[1], 3);
  R(GC.brass, sh[0] - 4, sh[1] - 1, 9, 5);
  R(GC.brassHi, sh[0] - 3, sh[1] - 2, 7, 2);
  R(p.glow > 0.5 ? GC.joint : GC.jointDim, el[0] - 1, el[1] - 1, 3, 3);
  R(GC.brassDk, g[0] - 2, g[1] - 2, 4, 4);
  return { el: T(el[0], el[1]), eye: T(3 + hx, -78 + hy) };   // 팔꿈치 관절 · 눈 (불빛 자리)
}

class Guard {
  constructor(spawn) {
    this.spawn = spawn;
    this.reset();
  }

  reset() {
    const s = this.spawn;
    Object.assign(this, {
      x: s.x, y: s.y, vx: 0, vy: 0, hw: 13, h: 92,
      facing: s.facing || 1, onGround: true, plat: null, dropT: 0, hitWall: 0,
      hp: CFG.ENEMY_HP, maxHp: CFG.ENEMY_HP, hpShown: CFG.ENEMY_HP, dead: false, deadT: 0, removed: false, killedBy: null,
      state: 'patrol', alert: 0, lastSeen: null, lostT: 0, searchT: 0, callT: 0,
      patrol: s.patrol.slice(), waitT: U.rand(0.4, 1.4), lookT: 1,
      confusedT: 0, burnT: 0, fireTick: 0, stagger: 0, atk: null, atkCD: U.rand(0.2, 0.8),
      flashT: 0, hpBarT: 0, iconPop: 0, combatIconT: 0, walk: Math.random() * 6, anim: Math.random() * 10,
      wanderT: 0, wanderDir: 1, coughT: U.rand(0.3, 0.8), jointPos: null,
      alarm: !!s.alarm,   // S-03 경보: 더 빨리 수색하고, 보이면 곧바로 교전
      mech: !!s.mech, dormant: !!s.dormant, wakeT: null, puffT: U.rand(0.5, 3), eyePos: null,   // 맵 4 기계 보병
      rookie: !!s.rookie,         // 신병: 정면 방어를 하지 않고 경보도 외치지 않는다
      reinforce: !!s.reinforce,   // 경보를 듣고 달려온 증원 (연호가 쓰러지면 사라진다)
      openT: 0,                   // 방어가 풀린 남은 시간 (낫이 들어간 직후 · 방어가 깨진 뒤)
      blockT: 0, breakT: 0,       // 낫을 막아 낸 자세 · 방어가 깨져 휘청이는 자세 (그리기용)
      shoutT: -1,                 // 경보를 외친 시간 (-1 = 외치지 않음) — game.js updateAlarm이 잰다
    });
  }

  // 정면 방어가 서 있는가 (방향은 보지 않는다 — 그리기 · guarding이 함께 쓴다)
  guardUp() {
    return !this.rookie && !this.dead && !this.dormant && this.state === 'combat' && !this.confused &&
      this.burnT <= 0 && this.stagger <= 0 && this.openT <= 0 && (!this.atk || this.atk.phase === 'windup');
  }
  // 연호(p)의 낫을 막을 수 있는가: 방어가 서 있고 연호가 정면에 있다. 찌르는 중 · 거두는 중은 빈틈이다
  guarding(p) { return this.guardUp() && (p.x - this.x) * this.facing > -6; }

  // 낫 타격 직전 (game.js hitEnemy): 막아 내면 true — 피해 없이 튕긴다. 3타는 방어를 깨뜨린다
  guardHit(step, p, G, A = ATTACKS[step]) {
    if (!this.guarding(p)) return false;
    const dir = p.facing, hx = this.x + this.facing * 10, hy = this.y - 60;
    if (A.finisher) {
      // 방어 깨기: 창이 위로 튕겨 젖혀지고 무방비로 휘청인다 (피해는 없다)
      this.openT = this.breakT = CFG.GUARD_BREAK_TIME;
      this.stagger = Math.max(this.stagger, CFG.GUARD_BREAK_TIME);
      this.atk = null;
      this.atkCD = Math.max(this.atkCD, CFG.GUARD_BREAK_TIME + 0.3);
      this.vx = dir * 210; this.flashT = 0.08;
      G.fx.sparks(hx, hy, 18, dir, ['#ffffff', '#ffe6a8', '#c9a04a'], 360);
      G.fx.ring(hx, hy, 6, 54, 0.26, '#ffe6a8', 3);
      G.fx.light(hx, hy, 70, 'white', 0.14, 0.5);
      G.fx.popup('破', this.x, this.y - 122, '#ffe6a8', 1.1);
      G.addHitStop(0.08); G.addShake(0.35);
      SFX.from(this.x, this.y - 60).guardBreak();
    } else {
      // 막아 냄: 창대에 불꽃이 튀고 연호가 뒤로 튕긴다. 콤보는 끊기지 않는다 — 3타로 깰 수 있다
      this.blockT = 0.16;
      p.vx = -dir * CFG.GUARD_RECOIL;
      G.fx.sparks(hx, hy, 9, -dir, ['#ffffff', '#d8dde6', '#8a93a6'], 260);
      G.fx.light(hx, hy, 40, 'white', 0.1, 0.4);
      G.fx.popup('防', this.x, this.y - 118, '#b8c4dc', 0.75);
      G.addHitStop(0.035); G.addShake(0.08);
      SFX.from(this.x, this.y - 60).guardBlock();
    }
    if (G.onGuardBlock) G.onGuardBlock(this, !!A.finisher);
    return true;
  }

  get confused() { return this.confusedT > 0; }
  hurtbox() { return { x: this.x - this.hw, y: this.y - this.h, w: this.hw * 2, h: this.h }; }
  // 시야 반경. 잠입·탈출 맵에서는 궁궐을 채운 연기가 짙을수록 줄어든다 (S-04 · S-07)
  visionRange(G) {
    const base = this.state === 'combat' ? CFG.VISION_COMBAT : this.state === 'suspicious' ? CFG.VISION_SUSPICIOUS : CFG.VISION_PATROL;
    return G && G.mode ? base * G.mode.visionScale(this) : base;
  }

  // 시야: 앞쪽 부채꼴. 연기 구름 안/너머의 플레이어는 감지 불가 (C-12). 담장·잔해 너머도 보이지 않는다
  canSee(P, G) {
    if (G.graceT > 0) return false;
    const ex = this.x + this.facing * 4, ey = this.y - 80;
    const tx = P.x, ty = P.y - 62;
    const dx = tx - ex, dy = ty - ey, d = Math.hypot(dx, dy);
    if (this.confused) {
      if (d > CFG.CONFUSED_VISION) return false;
    } else {
      if (d > this.visionRange(G)) return false;
      if (this.state !== 'combat' && d > 40) {
        if (dx * this.facing < 0) return false;
        if (Math.abs(dy) > Math.abs(dx) * 0.8 + 24) return false;
      }
    }
    if (G.smoke.contains(P.x, P.y - 60)) return false;
    if (G.smoke.blocks(ex, ey, tx, ty)) return false;
    if (G.level.blocksSight(ex, ey, tx, ty)) return false;
    if (G.mode && !G.mode.visible(P, this, d)) return false;   // 숨은 연호 · 짙은 연기 속 (S-05)
    return true;
  }

  setState(s, G) {
    if (s === this.state) return;
    this.state = s;
    if (s === 'suspicious') {
      this.iconPop = 0.4; this.searchT = 0; this.lookT = 0.9;
      SFX.from(this.x, this.y - 90).suspicious();
    } else if (s === 'combat') {
      this.iconPop = 0.4; this.combatIconT = 1.6; this.alert = 1; this.lostT = 0;
      this.atkCD = Math.max(this.atkCD, U.rand(0.25, 0.6));
      if (!this.lastSeen) this.lastSeen = { x: G.player.x, y: G.player.y };
      SFX.from(this.x, this.y - 90).alert();
      this.callAllies(G);
      if (G.mode) G.mode.onDetected(this);
      if (G.raiseAlarm) G.raiseAlarm(this);   // 경보 · 증원 (맵 1~3)
    } else if (s === 'patrol') {
      this.alert = 0;
    }
  }

  // Y-22 주변 적 호출
  callAllies(G) {
    for (const o of G.enemies) {
      if (o === this || o.dead || o.dormant || o.state === 'combat' || o.callT > 0) continue;
      if (Math.abs(o.x - this.x) < CFG.ALLY_CALL_RADIUS && Math.abs(o.y - this.y) < 260) {
        o.callT = U.rand(0.2, 0.55);
        o.lastSeen = { x: G.player.x, y: G.player.y };
      }
    }
  }

  returnToPatrol() {
    this.state = 'patrol';
    this.alert = 0;
    this.waitT = U.rand(0.5, 1.2);
    if (this.plat) this.patrol = [Math.max(this.plat.x1 + 16, this.x - 110), Math.min(this.plat.x2 - 16, this.x + 110)];
    else if (this.x < this.patrol[0] - 200 || this.x > this.patrol[1] + 200) this.patrol = [this.x - 120, this.x + 120];
  }

  update(dt, G) {
    this.anim += dt;
    if (this.flashT > 0) this.flashT -= dt;
    if (this.hpBarT > 0) this.hpBarT -= dt;
    if (this.hpShown > this.hp) this.hpShown = Math.max(this.hp, this.hpShown - dt * (this.flashT > 0 ? 0 : 3));

    if (this.dead) {
      this.deadT += dt;
      this.vx = U.approach(this.vx, 0, 500 * dt);
      this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
      G.level.moveBody(this, dt);
      if (this.deadT > 2.0) this.removed = true;
      return;
    }
    // 잠든 기계 보병은 깨울 때까지 움직이지 않는다 · 컷신 동안 다른 병사는 제자리에 멈춰 선다 (경계 표시만 움직인다)
    if (this.dormant) { this.updateDormant(dt, G); return; }
    if (G.mode && G.mode.cine) { this.holdStill(dt, G); return; }
    for (const k of ['stagger', 'atkCD', 'iconPop', 'combatIconT', 'fireTick', 'openT', 'blockT', 'breakT']) if (this[k] > 0) this[k] -= dt;
    if (this.callT > 0) {
      this.callT -= dt;
      if (this.callT <= 0 && !this.confused) this.setState('combat', G);
    }

    // C-12 구름 안 → 혼란 (시야 반경 감소)
    if (G.smoke.contains(this.x, this.y - 56)) {
      if (this.confusedT <= 0) { this.atk = null; this.iconPop = 0.4; }
      this.confusedT = CFG.SMOKE_CONFUSE_LINGER;
    } else if (this.confusedT > 0) this.confusedT -= dt;

    // C-13 화염 지속 피해
    if (this.burnT > 0) {
      this.burnT -= dt;
      this.damage(CFG.BURN_DPS * dt, G, 'fire');
      if (Math.random() < dt * 30) G.fx.flames(this.x, this.y - U.rand(20, 80), 1, 8);
      if (Math.random() < dt * 5) SFX.from(this.x, this.y - 50).crackle();
      if (this.dead) return;
    }

    // 감지 → 경계도
    const P = G.player;
    const sees = !P.dead && this.canSee(P, G);
    if (this.state === 'combat') {
      if (sees) { this.lostT = 0; this.lastSeen = { x: P.x, y: P.y }; }
      else {
        this.lostT += dt;
        if (this.lostT > CFG.LOSE_TARGET_TIME) { this.setState('suspicious', G); this.alert = 0.6; }
      }
    } else {
      if (sees) {
        const d = Math.abs(P.x - this.x) + Math.abs(P.y - this.y) * 0.5;
        this.alert += (0.9 + 2.2 * Math.max(0, 1 - d / this.visionRange(G))) * dt;
        if (this.alarm) this.alert = 1;   // S-03 경계도 최대: 보이는 순간 교전
        this.lastSeen = { x: P.x, y: P.y };
        this.searchT = 0;
      } else this.alert = Math.max(0, this.alert - 0.3 * dt);
      if (this.alert >= 1) this.setState('combat', G);
      else if (this.state === 'patrol' && this.alert >= CFG.SUSPICIOUS_AT) this.setState('suspicious', G);
    }

    // 행동
    let move = 0, speed = 0;
    if (this.stagger > 0) {
      // 경직
    } else if (this.burnT > 0) {
      this.wanderT -= dt;
      if (this.wanderT <= 0 || this.hitWall) { this.wanderT = U.rand(0.4, 0.8); this.wanderDir = U.chance(0.5) ? -1 : 1; }
      move = this.wanderDir; speed = 150; this.facing = move;
    } else if (this.confused) {
      this.wanderT -= dt;
      if (this.wanderT <= 0) {
        this.wanderT = U.rand(0.5, 1.1);
        this.wanderDir = U.pick([-1, 0, 1]);
        this.facing = this.wanderDir || -this.facing;
      }
      move = this.wanderDir; speed = 34;
      this.coughT -= dt;
      if (this.coughT <= 0) {
        this.coughT = U.rand(0.6, 1.3);
        SFX.from(this.x, this.y - 76).cough();
        G.fx.steam(this.x + this.facing * 6, this.y - 76, 2, { c: '#cbb8c8', a: 0.5, r1: 5, smin: 10, smax: 30 });
      }
    } else if (this.atk) {
      this.updateAttack(dt, G);
    } else if (this.state === 'patrol') {
      if (this.waitT > 0) {
        this.waitT -= dt * (this.alarm ? 2 : 1); this.lookT -= dt;
        if (this.lookT <= 0) { this.lookT = U.rand(0.9, 1.6); if (U.chance(0.4)) this.facing *= -1; }
      } else {
        const target = this.facing > 0 ? this.patrol[1] : this.patrol[0];
        if (Math.abs(target - this.x) < 4 || this.hitWall) { this.facing *= -1; this.waitT = U.rand(0.8, 2.0); }
        else { move = Math.sign(target - this.x); speed = this.alarm ? CFG.ENEMY_SEARCH_SPEED : CFG.ENEMY_WALK; this.facing = move; }
      }
    } else if (this.state === 'suspicious') {
      const tx = this.lastSeen ? this.lastSeen.x : this.x;
      if (Math.abs(tx - this.x) > 14 && !this.hitWall) { move = Math.sign(tx - this.x); speed = CFG.ENEMY_SEARCH_SPEED; this.facing = move; }
      else { this.lookT -= dt; if (this.lookT <= 0) { this.lookT = 0.9; this.facing *= -1; } }
      if (!sees) { this.searchT += dt; if (this.searchT > CFG.SEARCH_TIME) this.returnToPatrol(); }
    } else if (this.state === 'combat') {
      const tx = sees ? P.x : this.lastSeen ? this.lastSeen.x : this.x;
      const dx = tx - this.x, adx = Math.abs(dx);
      this.facing = dx >= 0 ? 1 : -1;
      const sameLevel = Math.abs(P.y - this.y) < 50;
      if (sees && sameLevel && adx < CFG.ENEMY_ATTACK_RANGE && this.atkCD <= 0 && G.attackers() < CFG.ENEMY_MAX_ATTACKERS && !P.dead) this.startAttack();
      else if (adx > 72 && !this.allyAhead(G)) { move = this.facing; speed = CFG.ENEMY_CHASE; }
      else if (adx < 50 && sameLevel) { move = -this.facing; speed = 70; }
    }

    // 맵 6 지붕: 디딜 곳이 끊긴 지붕 끝에서는 멈춰 선다 (순찰 중이면 돌아선다). 낫에 밀려 떨어지는 건 막지 않는다
    // 세로로 긴 맵 (맵 1~3): 층 끝에서도 멈춰 선다 — 다만 교전 중 연호가 아래층에 있으면 뛰어내려 쫓는다
    const ledge = G.level.edgeStop || (G.level.tall && !(this.state === 'combat' && P.y > this.y + 40));
    if (move && ledge && this.onGround && !G.level.supported(this.x + move * (this.hw + 6), this.y)) {
      move = 0;
      if (this.state === 'patrol' && this.waitT <= 0) { this.facing *= -1; this.waitT = U.rand(0.6, 1.4); }
    }
    // 맵 1~3 · 6: 연호를 쫓다가 낮은 기단(CFG.ENEMY_STEP 이하)에 막히면 뛰어오른다 (높은 담장은 못 오른다)
    if (move && !G.mode && this.onGround && this.hitWall === move && !this.atk && this.stagger <= 0 && (this.state === 'combat' || this.state === 'suspicious')) {
      const s = G.level.stepAt(this, move, CFG.ENEMY_STEP);
      if (s) { this.vy = -Math.sqrt(2 * CFG.GRAVITY * (this.y - s.top + 16)); this.onGround = false; }
    }
    if (this.stagger > 0 || this.atk) this.vx = U.approach(this.vx, 0, 700 * dt);
    else this.vx = U.approach(this.vx, move * speed, 900 * dt);
    this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
    G.level.moveBody(this, dt);
    if (this.onGround && Math.abs(this.vx) > 10) this.walk += dt * Math.abs(this.vx) * 0.09;
  }

  // 잠든 기계 보병 — wake()로 깨우면 CFG.MECH_WAKE_TIME 동안 김을 뿜고 일어서서 창을 겨눈 뒤, 경보 상태로 순찰을 시작한다
  updateDormant(dt, G) {
    this.vx = 0;
    this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
    G.level.moveBody(this, dt);
    const f = this.facing, near = Math.abs(this.x - (G.cam.x + CFG.VIEW_W / 2)) < 560;
    if (this.wakeT === null) {   // 대기: 등의 보일러가 가끔 김을 내쉰다
      this.puffT -= dt;
      if (this.puffT <= 0) {
        this.puffT = U.rand(2.6, 4.4);
        if (near) G.fx.steam(this.x - f * 15, this.y - 66, 2, { ang: -Math.PI / 2, smin: 8, smax: 24, c: '#cfc4d4', a: 0.35, r0: 2, r1: 6, lmin: 0.6, lmax: 1.0, rise: 10 });
      }
      return;
    }
    const t0 = this.wakeT;
    this.wakeT += dt;
    const at = (s) => t0 < s && this.wakeT >= s;
    if (at(0)) {   // 기동: 등 보일러와 무릎 관절에서 김이 터진다
      G.fx.steam(this.x - f * 15, this.y - 64, 10, { ang: -Math.PI / 2 - f * 0.5, smin: 40, smax: 130, c: '#e6dcea', a: 0.6, r1: 12, lmin: 0.5, lmax: 0.9, rise: 30 });
      G.fx.steam(this.x + f * 8, this.y - 10, 6, { ang: -Math.PI / 2 + f * 0.9, smin: 30, smax: 90, c: '#d8ccd8', a: 0.5, r1: 9 });
      if (near) SFX.from(this.x, this.y - 60).mechWake();
    }
    if (at(0.28)) {   // 눈구멍에 불이 들어온다
      const e = this.eyePos || { x: this.x + f * 3, y: this.y - 64 };
      G.fx.light(e.x, e.y, 46, 'red', 0.3, 0.8);
      G.fx.sparks(e.x, e.y, 4, f, ['#ffffff', '#ff6a5a'], 120, 0.6);
    }
    if (at(0.84)) { G.fx.dust(this.x, this.y, 5); if (near) SFX.from(this.x, this.y).mechStep(); }   // 일어서며 쇠발을 구른다
    if (this.wakeT >= CFG.MECH_WAKE_TIME) this.wakeNow();
  }
  wake(delay = 0) { if (this.dormant && this.wakeT === null) this.wakeT = -Math.max(1e-4, delay); }
  wakeNow() {
    if (!this.dormant) return;
    Object.assign(this, { dormant: false, wakeT: null, alarm: true, waitT: U.rand(0.2, 0.6) });
  }

  // 컷신 동안: 하던 일을 멈추고 선 자리에 그대로 (경계 아이콘 · 경직만 흘러간다)
  holdStill(dt, G) {
    for (const k of ['iconPop', 'combatIconT', 'stagger']) if (this[k] > 0) this[k] -= dt;
    this.atk = null;
    this.vx = U.approach(this.vx, 0, 900 * dt);
    this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
    G.level.moveBody(this, dt);
  }

  // 앞에 동료가 막고 있으면 줄 서서 기다린다 (겹침 방지)
  allyAhead(G) {
    for (const o of G.enemies) {
      if (o === this || o.dead || o.dormant || o.flyer || Math.abs(o.y - this.y) > 20) continue;
      const d = (o.x - this.x) * this.facing;
      if (d > 0 && d < 38) return true;
    }
    return false;
  }

  startAttack() {
    this.atk = { phase: 'windup', t: 0, hit: false };
    this.vx = 0;
    SFX.from(this.x, this.y - 60).windup();
  }

  updateAttack(dt, G) {
    const a = this.atk;
    a.t += dt;
    if (a.phase === 'windup') {
      if (a.t >= CFG.ENEMY_WINDUP) { a.phase = 'thrust'; a.t = 0; this.vx = this.facing * 160; SFX.from(this.x, this.y - 60).thrust(); }
    } else if (a.phase === 'thrust') {
      if (!a.hit) {
        const hb = { x: this.facing > 0 ? this.x + 8 : this.x - 108, y: this.y - 84, w: 100, h: 48 };
        const P = G.player;
        if (!P.dead && U.overlap(hb, P.hurtbox())) { a.hit = true; P.takeDamage(CFG.ENEMY_DAMAGE, this.x, G, 'hit', this); }
      }
      if (a.t >= CFG.ENEMY_THRUST) { a.phase = 'recover'; a.t = 0; }
    } else if (a.t >= CFG.ENEMY_RECOVER) {
      this.atk = null;
      this.atkCD = U.rand(0.8, 1.4);
    }
  }

  // 낫 피격
  takeHit(dmg, dir, A, execute, G) {
    this.flashT = 0.1;
    this.damage(dmg, G, execute ? 'execute' : 'scythe');
    if (this.dead) { this.vx = dir * (A.knock + 140); this.vy = -280; return; }
    this.stagger = Math.max(this.stagger, A.finisher ? 0.5 : 0.26);
    this.openT = Math.max(this.openT, CFG.GUARD_OPEN_TIME);   // 낫이 들어갔다 — 이어지는 연격은 막지 못한다
    if (this.atk && (A.finisher || this.atk.phase === 'windup')) this.atk = null;
    this.vx = dir * A.knock;
    if (A.finisher) this.vy = -250;
    this.facing = -dir;
    if (this.state !== 'combat') {
      this.lastSeen = { x: G.player.x, y: G.player.y };
      this.setState('combat', G);
    }
  }

  damage(n, G, kind) {
    if (this.dead) return;
    this.hp -= n;
    this.hpBarT = 2.5;
    if (this.hp <= 0.001) this.die(G, kind);
  }

  applyFire(G, amount) {
    if (this.dead) return;
    const fresh = this.burnT <= 0;
    this.burnT = CFG.BURN_TIME;
    if (this.fireTick <= 0) {
      this.fireTick = 0.35;
      this.flashT = 0.06;
      this.damage(amount !== undefined ? amount : CFG.FIRE_TICK_DAMAGE, G, 'fire');
    }
    if (fresh && !this.dead) { this.atk = null; G.fx.flames(this.x, this.y - 50, 6, 10); }
  }

  die(G, kind) {
    this.dead = true; this.deadT = 0; this.hp = 0; this.atk = null; this.killedBy = kind;
    SFX.from(this.x, this.y - 60).enemyDie(this.mech ? 'metal' : 'flesh');
    const j = this.jointPos || { x: this.x, y: this.y - 60 };
    G.fx.steam(j.x, j.y, 10, { c: '#e0d4e0', a: 0.6, smin: 40, smax: 120, r1: 12 });
    G.fx.sparks(j.x, j.y, 10, 0, ['#ffd060', '#ff4a3a', '#ffffff'], 220, Math.PI);
    G.onEnemyKilled(this, kind);
  }

  pose() {
    const p = {
      lean: 0, bob: 0, legPh: this.walk, legAmp: 0, grip: [9, -50], back: [-6, -46], spearAng: -1.38, slide: 0,
      headX: 0, eyeRed: this.state === 'combat', flash: this.flashT > 0, glow: 0.6 + 0.4 * Math.sin(this.anim * 6), tipFlash: false,
      rookie: this.rookie, shaftFlash: false,
    };
    if (Math.abs(this.vx) > 12 && this.onGround && !this.dead) { p.legAmp = 5; p.bob = -Math.round(Math.abs(Math.sin(this.walk))); }
    if (this.state === 'combat' && !this.confused && this.burnT <= 0) { p.grip = [12, -52]; p.back = [-2, -49]; p.spearAng = -0.14; p.lean = 0.04; }
    // 정면 방어: 두 손으로 창대를 비스듬히 세워 몸 앞을 가린다 (신병은 창끝을 내민 채 그대로)
    if (this.guardUp() && !this.atk) {
      p.grip = [11, -57]; p.back = [3, -64]; p.spearAng = -0.66; p.lean = -0.02;
      if (this.blockT > 0) { p.lean = -0.08; p.grip = [9, -58]; p.shaftFlash = this.blockT > 0.08; p.tipFlash = true; }
    }
    if (this.mech) {
      // 깨어난 기계 보병: 붉은 눈구멍, 순찰·수색 중에도 창을 비스듬히 겨눈다
      Object.assign(p, { mech: true, eyeRed: true, pilot: GC.visor });
      if (this.state !== 'combat' && !this.atk && !this.confused && this.burnT <= 0) { p.grip = [11, -52]; p.back = [-3, -50]; p.spearAng = -0.75; }
    }
    if (this.atk) {
      const a = this.atk;
      if (a.phase === 'windup') {
        const w = U.clamp(a.t / CFG.ENEMY_WINDUP, 0, 1);
        p.grip = [12 - 12 * w, -52]; p.back = [-4 - 4 * w, -50]; p.lean = -0.09 * w; p.spearAng = -0.08;
        p.tipFlash = a.t < 0.1 || (a.t > 0.25 && a.t < 0.3);
      } else if (a.phase === 'thrust') {
        p.grip = [30, -53]; p.back = [14, -52]; p.slide = 22; p.lean = 0.16; p.spearAng = -0.02;
      } else {
        const w = U.clamp(a.t / CFG.ENEMY_RECOVER, 0, 1);
        p.grip = [U.lerp(30, 12, w), -52]; p.back = [U.lerp(14, -2, w), -49]; p.slide = 22 * (1 - w); p.lean = U.lerp(0.16, 0.04, w); p.spearAng = -0.1;
      }
    }
    if (this.confused && this.burnT <= 0) {
      p.grip = [8, -44]; p.back = [-1, -74]; p.spearAng = 0.6;
      p.headX = Math.round(Math.sin(this.anim * 5) * 1.5); p.lean = 0.05 + Math.sin(this.anim * 3) * 0.04; p.eyeRed = false;
    }
    if (this.burnT > 0) {
      p.grip = [6, -66]; p.back = [-6, -76]; p.spearAng = -1.0 + Math.sin(this.anim * 14) * 0.5; p.lean = Math.sin(this.anim * 9) * 0.08;
    }
    if (this.stagger > 0 && !this.dead) { p.lean = -0.16; p.spearAng = -0.6; p.grip = [6, -54]; }
    if (this.blockT > 0 && this.atk && !this.dead) { p.shaftFlash = this.blockT > 0.08; p.tipFlash = true; }   // 예비동작 중에 막아 냈다
    if (this.breakT > 0 && !this.dead) {
      // 방어가 깨졌다: 창이 위로 젖혀지고 두 팔이 벌어진 채 비틀거린다
      const w = Math.sin(this.anim * 10);
      p.lean = -0.18 + w * 0.03; p.spearAng = -1.3; p.grip = [4, -60]; p.back = [-8, -54]; p.headX = Math.round(w * 1.5); p.eyeRed = false;
    }
    if (this.dead) { p.lean = -0.1; p.spearAng = -0.9; p.eyeRed = false; p.glow = 0; p.flash = this.deadT < 0.08; }
    if (this.dormant) {
      // 잠든 기계 보병: 한쪽 무릎을 꿇고 고개를 떨군 채 창을 세워 짚고 있다. 깨어나면(wakeT 0 → MECH_WAKE_TIME)
      // 관절 불빛이 깜빡이다 켜지고(0~0.36) · 눈구멍이 켜지고(0.26~) · 고개를 들며 일어서고(0.3~0.85) · 창을 겨눈다(0.8~1.12)
      const w = this.wakeT === null ? -1 : this.wakeT;
      const kn = 1 - U.easeOutCubic(U.clamp((w - 0.3) / 0.55, 0, 1));
      const sl = 1 - U.smooth01(U.clamp((w - 0.22) / 0.5, 0, 1));
      const sw = U.clamp((w - 0.8) / 0.32, 0, 1), e = U.easeOutBack(sw);
      Object.assign(p, {
        kneel: kn, lean: 0.1 * sl, headX: Math.round(2 * sl), headY: Math.round(3 * sl), legAmp: 0, bob: 0,
        spearAng: U.lerp(-Math.PI / 2, -0.75, e), grip: [U.lerp(10, 11, sw), U.lerp(-50, -52, sw)], back: [U.lerp(-4, -3, sw), U.lerp(-46, -50, sw)],
        eyeRed: w >= 0.42 || (w >= 0.26 && Math.sin(this.anim * 70) > 0),
        glow: w < 0 ? 0 : w < 0.36 ? (Math.sin(this.anim * 55) > 0.2 ? 1 : 0) : p.glow,
        pilot: w >= 0 ? GC.visor : Math.sin(this.anim * 2.4) > 0.55 ? GC.pilot : GC.visorDim,
      });
    }
    return p;
  }

  // silhouette: 연막 속 적을 어두운 실루엣으로만 비춘다 (가독성 규칙)
  // ring: { c, w, a } 이면 몸 둘레 색 외곽선만 그린다 (돌진 일격 대상 강조 — game.js)
  render(ctx, alpha = 1, silhouette = false, ring = null) {
    if (!_gS) { [_gS, _gSx] = U.makeCanvas(GW, GH); [_gO, _gOx] = U.makeCanvas(GW, GH); }
    const S = _gSx, O = _gOx;
    S.clearRect(0, 0, GW, GH);
    S.save();
    S.translate(GOX, GOY);
    S.scale(this.facing, 1);
    if (this.dead) S.rotate(-U.easeOutCubic(Math.min(1, this.deadT / 0.4)) * 1.45);
    const o = drawGuardPuppet(S, this.pose());
    S.restore();
    if (ring) { U.drawRing(ctx, _gS, Math.round(this.x) - GOX, Math.round(this.y) - GOY, ring.c, ring.w, ring.a); return; }
    // 1px 외곽선 (실루엣 모드에선 단색 실루엣)
    O.clearRect(0, 0, GW, GH);
    O.drawImage(_gS, 0, 0);
    O.globalCompositeOperation = 'source-in';
    O.fillStyle = silhouette ? '#2a0f1e' : '#0c0710';
    O.fillRect(0, 0, GW, GH);
    O.globalCompositeOperation = 'source-over';
    const X = Math.round(this.x) - GOX, Y = Math.round(this.y) - GOY;
    if (silhouette) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(_gO, X, Y);
      ctx.globalAlpha = 1;
      return;
    }
    let a = alpha;
    if (this.dead) a *= 1 - U.clamp((this.deadT - 0.9) / 0.9, 0, 1);
    ctx.globalAlpha = a;
    ctx.drawImage(_gO, X - 1, Y); ctx.drawImage(_gO, X + 1, Y);
    ctx.drawImage(_gO, X, Y - 1); ctx.drawImage(_gO, X, Y + 1);
    ctx.drawImage(_gS, X, Y);
    ctx.globalAlpha = 1;
    if (!this.dead) {
      this.jointPos = { x: this.x + this.facing * o.el[0], y: this.y + o.el[1] };
      this.eyePos = { x: this.x + this.facing * o.eye[0], y: this.y + o.eye[1] };
    }
  }

  // 머리 위: 체력바 (CUT 08) + 경계 표시 (U-06)
  renderOverlay(ctx, t) {
    if (this.dead) return;
    const x = Math.round(this.x), top = Math.round(this.y) - 112;
    if (this.hp < this.maxHp || this.hpBarT > 0) {
      const w = 26, fx = x - 13, fy = top + 2;
      PX.rect(ctx, fx - 1, fy - 1, w + 2, 5, '#0c0710');
      PX.rect(ctx, fx, fy, w, 3, '#3a1820');
      PX.rect(ctx, fx, fy, w * U.clamp(this.hpShown / this.maxHp, 0, 1), 3, '#f0d0c0');
      const f = w * U.clamp(this.hp / this.maxHp, 0, 1);
      PX.rect(ctx, fx, fy, f, 3, '#d8303c');
      PX.rect(ctx, fx, fy, f, 1, '#ff7a7a');
    }
    const iy = top - 18;
    if (this.breakT > 0) {
      // 방어가 깨져 휘청인다: 머리 위로 잿빛 쇳조각 두 개가 돈다 (지금은 낫이 들어간다)
      for (let i = 0; i < 2; i++) {
        const a = -t * 9 + i * Math.PI, sx = Math.round(x + Math.cos(a) * 12), sy = Math.round(top + 10 + Math.sin(a) * 3);
        PX.rect(ctx, sx - 2, sy, 5, 1, '#d8dde6');
        PX.rect(ctx, sx, sy - 2, 1, 5, '#d8dde6');
        PX.rect(ctx, sx, sy, 1, 1, '#ffffff');
      }
    } else if (this.confused) {
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * TAU) / 3;
        PX.rect(ctx, x + Math.cos(a) * 11 - 1, top + 10 + Math.sin(a) * 3, 2, 2, i === 0 ? '#ffe6a0' : '#d8c0f0');
      }
      drawGlyph(ctx, '?', x, iy + 2, '#d8c0f0', 2);
    } else if (this.shoutT >= 0) {
      // 경보를 외친다: 징을 두드리고 아래 막대가 찬다 — 다 차면 증원이 온다 (쓰러뜨리거나 연막에 가두면 끊긴다)
      const k = U.clamp(this.shoutT / CFG.ALARM_CALL, 0, 1), beat = (this.shoutT * 3) % 1, hit = beat < 0.18 && this.stagger <= 0;
      const gx = x + (hit ? (Math.round(t * 60) % 2 ? 1 : -1) : 0), gy = iy - 2;
      PX.circle(ctx, gx, gy, 8, '#120a10');
      PX.circle(ctx, gx, gy, 7, hit ? '#ffe6a8' : '#c9a04a');
      PX.circle(ctx, gx, gy, 4, hit ? '#e0b860' : '#8a6420');
      PX.rect(ctx, gx - 1, gy - 1, 2, 2, '#ffe6a8');
      if (hit) for (const s of [-1, 1]) { PX.rect(ctx, gx + s * 11, gy - 4, 2, 2, '#ff6a5a'); PX.rect(ctx, gx + s * 13, gy, 2, 2, '#ff6a5a'); }
      const bw = 26, bx = x - 13, by = gy + 11;
      PX.rect(ctx, bx - 1, by - 1, bw + 2, 5, '#120a10');
      PX.rect(ctx, bx, by, bw, 3, '#3a1820');
      PX.rect(ctx, bx, by, Math.round(bw * k), 3, k > 0.75 ? '#ff4a4a' : '#d8303c');
    } else if (this.state === 'combat' && this.combatIconT > 0) {
      const pop = this.iconPop > 0 ? 1 - this.iconPop / 0.4 : 1;
      drawGlyph(ctx, '!', x, iy - (1 - U.easeOutBack(pop)) * 8, '#ff4a4a', 2);
    } else if (this.state === 'suspicious') {
      drawGlyph(ctx, '?', x, iy, '#ffd35a', 2);
    } else if (this.state === 'patrol' && this.alert > 0.04) {
      ctx.globalAlpha = U.clamp(this.alert / CFG.SUSPICIOUS_AT, 0.25, 1);
      drawGlyph(ctx, '?', x, iy, '#ffffff', 2);
      ctx.globalAlpha = 1;
    }
  }

  renderLights(ctx) {
    if (this.dead || !this.jointPos) return;
    // 잠든 기계 보병은 불이 꺼져 있고, 깨어나는 동안 깜빡이다 켜진다
    const w = this.wakeT === null ? -1 : this.wakeT;
    const on = !this.dormant ? 1 : w < 0 ? 0 : w < 0.36 ? (Math.sin(this.anim * 55) > 0.2 ? 1 : 0) : 1;
    if (on <= 0) return;
    const j = this.jointPos;
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(this.anim * 6);
    ctx.drawImage(ASSETS.glow.red, j.x - 12, j.y - 12, 24, 24);
    if (this.mech && this.eyePos && (!this.dormant || w >= 0.42)) {   // 눈구멍 불빛
      ctx.globalAlpha = 0.6;
      ctx.drawImage(ASSETS.glow.red, this.eyePos.x - 11, this.eyePos.y - 11, 22, 22);
    }
    if (this.atk && this.atk.phase === 'windup' && this.atk.t < 0.12) {
      ctx.globalAlpha = 0.7;
      ctx.drawImage(ASSETS.glow.white, this.x + this.facing * 90 - 16, this.y - 70, 32, 32);
    }
    if (this.burnT > 0) {
      ctx.globalAlpha = 0.45;
      ctx.drawImage(ASSETS.glow.orange, this.x - 40, this.y - 100, 80, 80);
    }
    ctx.globalAlpha = 1;
  }

  static separate(list, dt) {
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.dormant || a.flyer) continue;   // 하늘을 나는 매는 js/flyer.js가 따로 벌린다
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.dormant || b.flyer) continue;
        const dx = b.x - a.x;
        if (Math.abs(dx) > 30 || Math.abs(a.y - b.y) > 20) continue;
        const push = (30 - Math.abs(dx)) * 9 * dt * (dx >= 0 ? 1 : -1);
        a.x -= push; b.x += push;
      }
    }
  }
}
