'use strict';
// ─────────────────────────────────────────────────────────────
// 기계 해동청 (맵 6 · 기화궁 지붕) — 하늘을 나는 몹
// 조선 매사냥의 해동청(보라매)을 본뜬 기계 매. 어두운 청동 몸통에 가로줄 무늬 가슴, 쇠빛 두건을 쓴 머리,
// 한지를 댄 날개(놋쇠 앞전 · 먹빛 살 — 접으면 청동빛 윗면만 보인다), 등에 작은 보일러(날갯짓마다 김),
// 머리에 병사 의수와 같은 왕의 붉은 제어 렌즈. 그림 좌표를 FALCON_K(1.45)배로 다시 찍어 키운다.
// 꼬리에는 시치미(王 자 이름표), 발목에는 매방울 — 내리꽂기 전에 방울이 울린다.
//
// 행동 (act)
//  perch    횃대 · 잡상 위에 날개를 접고 앉아 있다. 앞쪽만 본다 — 들키기 전에 베면 一擊
//  patrol   순찰 높이에서 좌우로 난다 (둘레를 다 본다)
//  circle   교전: 연호 머리 위(CFG.FLYER_ALT)를 맴돈다 — 땅에서 휘두르는 낫은 닿지 않는다
//  aim      공중에 멈춰 방울을 울리며 붉은 점선으로 겨눈다. 마지막 CFG.FLYER_AIM_LOCK 동안 점선이 멈춘다
//  dive     점선을 따라 내리꽂는다 (피해). 부딪히기 직전에 베면 쳐내기 → 지붕에 처박힌다
//  skim     지붕 위를 낮게 스치며 다시 떠오른다 — 베기 쉬운 틈
//  hurt     공중에서 베여 휘청인다
//  stall    연막에 들어가 보일러가 그을음에 막혔다 (또는 쳐내기 · 불) → 털털거리며 떨어진다. 틈 위면 끝까지 떨어진다
//  grounded 지붕에 처박혀 퍼덕인다 (CFG.FLYER_GROUNDED) — 이때 베면 一擊
//  takeoff  날아오른다
// 게임의 적 목록(G.enemies)에 병사와 함께 들어간다. 병사와 같은 함수(update · takeHit · damage · applyFire ·
// render · renderOverlay · renderLights · hurtbox)를 갖추고, y는 '발' 대신 몸 가운데(cy) + 50으로 맞춘다
// ─────────────────────────────────────────────────────────────
const FC = {
  brass: '#b8893a', brassHi: '#e6c06a', brassDk: '#6e5022', brassDeep: '#3e2a12',
  bronze: '#5e4426', bronzeHi: '#8a6a3c', bronzeDk: '#362412',
  iron: '#2e2a36', ironHi: '#4e4658', ironDk: '#16121a',
  paper: '#ddd0b2', paperHi: '#f4ead0', paperDk: '#a8987c', paperSh: '#8a7c66', paperFar: '#6e6252',
  rib: '#4a3a30', dan: '#3a8a74',
  chest: '#e8d8b4', chestBar: '#4a3628',
  beak: '#e8b850', beakDk: '#8a6020',
  eye: '#ff3a2a', eyeHi: '#ffd8c8', eyeDim: '#5a1414',
  tag: '#f0e6cc', tagRed: '#c0303a', cord: '#c22a3a',
  bell: '#f0c860', pilot: '#ffb040',
};
const FLW = 170, FLH = 170, FLOX = 85, FLOY = 85;   // 매 한 마리를 그리는 캔버스 (몸 가운데 = FLOX, FLOY)
const FALCON_K = 1.45;   // 매 크기 배율 — 좌표를 키워 다시 찍으므로 픽셀이 뭉개지지 않는다 (가는 선은 1px 그대로)
let _fS = null, _fSx, _fO, _fOx;

// p: { facing, ang 몸 기울기(앞이 아래로 +), wing 날개 들림(-1 아래 ~ 1 위), fold 접힘(0~1), tail 꽁지 펼침,
//      legs 'tuck' | 'strike' | 'perch', footY 앉은 발 높이(캔버스 y), eye 눈 밝기, flash }
function drawFalconPuppet(c, p) {
  const f = p.facing, K = FALCON_K, ca = Math.cos(p.ang) * K, sa = Math.sin(p.ang) * K;
  const T = (x, y) => [FLOX + f * (x * ca - y * sa), FLOY + (x * sa + y * ca)];
  const col = (k) => (p.flash ? '#ffffff' : k);
  const kw = (w) => (w <= 1 ? 1 : Math.max(1, Math.round(w * K)));
  const poly = (k, pts) => PX.poly(c, pts.map(([x, y]) => T(x, y)), col(k));
  const line = (k, x0, y0, x1, y1, w = 1) => { const a = T(x0, y0), b = T(x1, y1); PX.line(c, a[0], a[1], b[0], b[1], col(k), kw(w)); };
  const circ = (k, x, y, r) => { const a = T(x, y); PX.circle(c, a[0], a[1], r <= 1 ? r : Math.round(r * K), col(k)); };
  const dot = (k, x, y) => { const a = T(x, y); c.fillStyle = col(k); c.fillRect(Math.round(a[0]), Math.round(a[1]), 1, 1); };

  // 날개: 어깨 S → 손목 W → 깃 끝 T (앞전), 깃 끝에서 몸 쪽으로 돌아오는 뒷전(깃 넷의 끝) → 겨드랑이 E.
  // 펼친 모양(들림 r)과 접어 등에 붙인 모양 사이를 fold로 잇는다
  const wingPts = (r, fold, dx, dy) => {
    const W = [-1, -5 - 17 * r], Tp = [-9, -5 - 36 * r], E = [-13, -3 - 6 * r], th = 4 * (1 - Math.min(1, Math.abs(r)));
    const open = [[3, -5], W, Tp];
    for (let k = 1; k <= 4; k++) {
      const u = k / 5;
      open.push([U.lerp(Tp[0], E[0], u) - 10 + (k % 2) * 3, U.lerp(Tp[1], E[1], u) + th]);
    }
    open.push(E);
    const shut = [[3, -5], [-3, -9], [-25, -8], [-29, -4], [-23, -2], [-18, -1], [-13, 0], [-8, 0]];
    return open.map((q, i) => [U.lerp(q[0], shut[i][0], fold) + dx, U.lerp(q[1], shut[i][1], fold) + dy]);
  };
  const folded = p.fold > 0.55;   // 접은 날개는 어두운 청동 윗면, 편 날개는 한지 아랫면이 보인다
  const drawWing = (pts, near) => {
    poly(folded ? (near ? FC.bronze : FC.bronzeDk) : near ? FC.paper : FC.paperFar, pts);
    // 깃 끝 그늘 (뒷전 쪽 절반)
    poly(folded ? (near ? FC.bronzeDk : FC.ironDk) : near ? FC.paperDk : FC.ironHi, [pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], [U.lerp(pts[7][0], pts[1][0], 0.45), U.lerp(pts[7][1], pts[1][1], 0.45)], [U.lerp(pts[2][0], pts[1][0], 0.3), U.lerp(pts[2][1], pts[1][1], 0.3)]]);
    for (let k = 3; k <= 7; k++) line(folded ? FC.brassDk : near ? FC.rib : FC.ironDk, pts[1][0], pts[1][1], pts[k][0], pts[k][1]);   // 먹빛 살
    if (near) line(FC.dan, pts[0][0] - 1, pts[0][1] + 2, pts[2][0] - 2, pts[2][1] + 2);                          // 앞전 단청 띠
    line(near ? FC.brass : FC.brassDk, pts[0][0], pts[0][1], pts[1][0], pts[1][1], 2);                             // 놋쇠 앞전
    line(near ? FC.brass : FC.brassDk, pts[1][0], pts[1][1], pts[2][0], pts[2][1], 2);
    if (near) { line(FC.brassHi, pts[0][0], pts[0][1] - 1, pts[1][0], pts[1][1] - 1); circ(FC.brassHi, pts[1][0], pts[1][1], 1); }
  };

  // 먼 날개 (몸 뒤, 어둡게)
  drawWing(wingPts(p.wing, p.fold, -2, -2), false);

  // 꽁지: 놋쇠 깃판 부채 · 가로줄
  const sp = p.tail;
  poly(FC.bronzeDk, [[-11, -4], [-31, -6 - 5 * sp], [-35, 0], [-31, 6 + 5 * sp], [-11, 4]]);
  poly(FC.bronze, [[-12, -3], [-30, -5 - 4 * sp], [-33, 0], [-30, 5 + 4 * sp], [-12, 3]]);
  line(FC.brassDk, -13, 0, -32, 0);
  line(FC.brassDk, -13, -2, -30, -4 - 3 * sp);
  line(FC.brassDk, -13, 2, -30, 4 + 3 * sp);
  line(FC.paperDk, -20, -3 - 2 * sp, -20, 3 + 2 * sp);
  line(FC.paperDk, -26, -4 - 3 * sp, -26, 4 + 3 * sp);
  line(FC.paperHi, -32, -3 - 3 * sp, -33, 2 + 3 * sp);

  // 몸통: 놋쇠 판 · 쇠 등판 · 가로줄 무늬 가슴
  poly(FC.bronzeDk, [[18, -4], [14, -10], [6, -12], [-4, -11], [-12, -7], [-16, -1], [-12, 5], [-4, 9], [6, 10], [14, 7]]);
  poly(FC.bronze, [[16, -4], [13, -9], [6, -11], [-4, -10], [-11, -6], [-14, -1], [-11, 4], [-4, 7], [5, 8], [12, 6]]);
  poly(FC.chest, [[15, -1], [12, 5], [5, 8], [-3, 7], [-1, 1], [7, -2]]);
  for (const [x0, y0] of [[11, 0], [7, 1], [3, 2], [-1, 3]]) line(FC.chestBar, x0, y0, x0 - 1, y0 + 4);
  poly(FC.iron, [[11, -8], [4, -11], [-6, -10], [-12, -6], [-6, -7], [4, -8]]);
  line(FC.ironHi, 4, -10, -6, -9);
  dot(FC.brassHi, 2, -9); dot(FC.brassHi, -5, -8);
  line(FC.brassHi, 12, -7, 6, -10);

  // 등의 작은 보일러와 굴뚝 · 불씨
  poly(FC.ironDk, [[0, -9], [0, -16], [-9, -16], [-9, -9]]);
  poly(FC.iron, [[-1, -10], [-1, -15], [-8, -15], [-8, -10]]);
  line(FC.brass, -1, -13, -8, -13);
  line(FC.ironHi, -2, -15, -7, -15);
  line(FC.ironDk, -6, -16, -6, -19, 2);
  dot(p.eye > 0.2 ? FC.pilot : FC.brassDk, -3, -11);

  // 다리 · 발톱 · 매방울
  if (p.legs === 'perch') {
    for (const lx of [3, -2]) {
      const h = T(lx, 6), fy = p.footY;
      PX.line(c, h[0], h[1], h[0], fy - 1, col(FC.iron), 3);
      c.fillStyle = col(FC.ironDk); c.fillRect(Math.round(h[0]) - 3, Math.round(fy) - 2, 8, 3);
    }
    const h = T(3, 6);
    PX.circle(c, h[0] + f * 3, (h[1] + p.footY) / 2, 2, col(FC.bell));
  } else if (p.legs === 'strike') {
    line(FC.iron, 4, 6, 13, 12, 2);
    line(FC.iron, 0, 6, 9, 13, 2);
    line(FC.ironDk, 13, 12, 16, 11); line(FC.ironDk, 13, 12, 15, 15); line(FC.ironDk, 9, 13, 11, 16);
    circ(FC.bell, 8, 9, 1);
  } else {
    line(FC.iron, 2, 7, -4, 9, 2);
    line(FC.ironDk, -4, 9, -6, 10);
    circ(FC.bell, -1, 8, 1);
  }
  // 시치미: 꽁지 밑동에 붉은 끈으로 달린 王 자 이름표 (늘 아래로 늘어진다)
  {
    const a = T(-14, 3);
    PX.line(c, a[0], a[1], a[0] - f, a[1] + 5, col(FC.cord), 1);
    c.fillStyle = col(FC.tag); c.fillRect(Math.round(a[0] - f) - 1, Math.round(a[1]) + 5, 3, 5);
    c.fillStyle = col(FC.tagRed); c.fillRect(Math.round(a[0] - f), Math.round(a[1]) + 6, 1, 3);
  }

  // 머리: 쇠빛 두건(매의 검은 머리와 수염 무늬) · 놋쇠 뺨 · 붉은 렌즈 · 갈고리 부리
  circ(FC.ironDk, 15, -6, 6);
  circ(FC.iron, 15, -6, 5);
  poly(FC.chest, [[13, -3], [17, -4], [18, -1], [14, 0]]);
  poly(FC.ironDk, [[16, -6], [19, -6], [17, -1], [15, -2]]);
  line(FC.ironHi, 12, -10, 17, -11);
  circ(p.eye > 0.5 ? FC.eye : FC.eyeDim, 17, -7, 1);
  if (p.eye > 0.5) dot(FC.eyeHi, 17, -8);
  poly(FC.beak, [[19, -9], [24, -8], [26, -5], [25, -2], [23, -3], [19, -4]]);
  dot(FC.beakDk, 25, -3);
  line(FC.beakDk, 19, -9, 19, -5);
  dot(FC.brass, 19, -9);

  // 가까운 날개 (몸 앞)
  drawWing(wingPts(p.wing, p.fold, 0, 0), true);

  const e = T(17, -7), s = T(-6, -19);
  return { eye: [e[0] - FLOX, e[1] - FLOY], stack: [s[0] - FLOX, s[1] - FLOY] };
}

class Flyer {
  constructor(spawn) {
    this.spawn = spawn;
    this.flyer = true;
    this.reset();
  }

  reset() {
    const s = this.spawn, perch = !!s.perch;
    Object.assign(this, {
      x: s.x, cy: perch ? s.y - 19 : s.y, vx: 0, vy: 0, hw: 20, h: 30,
      facing: s.facing || 1, onGround: false, plat: null, hitWall: 0,
      hp: CFG.FLYER_HP, maxHp: CFG.FLYER_HP, hpShown: CFG.FLYER_HP, dead: false, deadT: 0, removed: false, killedBy: null, landed: false,
      state: perch ? 'perch' : 'patrol', act: perch ? 'perch' : 'patrol', actT: 0,
      perchY: perch ? s.y : null,
      patrol: s.patrol ? s.patrol.slice() : [s.x - 150, s.x + 150],
      alt: perch ? s.y - 110 : s.y,
      alert: 0, lastSeen: null, lostT: 0, callT: 0, atkCD: U.rand(0.6, 1.4),
      side: U.chance(0.5) ? -1 : 1, sideT: U.rand(2, 3.6), seed: Math.random() * 10,
      lock: null, hit: false, travel: 0, diveLen: 0, sooty: false,
      confusedT: 0, burnT: 0, fireTick: 0, stagger: 0, atk: null,
      flashT: 0, hpBarT: 0, iconPop: 0, combatIconT: 0, anim: Math.random() * 10, flap: Math.random() * TAU,
      puffT: U.rand(0.2, 0.6), bellT: 0, spin: 0, eyePos: null, stackPos: null, lookT: U.rand(2, 5),
    });
  }

  // 병사와 같은 기준: y = 발 (몸 가운데 + 50). 폭발 · 불 · 타격 이펙트가 e.y - 50 언저리를 쓴다
  get y() { return this.cy + 50; }
  set y(v) { this.cy = v - 50; }
  get airborne() { return this.act !== 'perch' && this.act !== 'grounded' && this.act !== 'stall'; }
  // 혼란 = 一擊이 들어가는 상태: 횃대에서 방심 · 연막 속 · 떨어지는 중 · 지붕에 처박혀 퍼덕이는 중
  get confused() { return this.act === 'perch' || this.act === 'stall' || this.act === 'grounded' || this.confusedT > 0; }

  hurtbox() {
    if (this.act === 'perch') return { x: this.x - 16, y: this.cy - 30, w: 32, h: 54 };
    if (this.act === 'grounded') return { x: this.x - 30, y: this.cy - 18, w: 60, h: 30 };
    return { x: this.x - 32, y: this.cy - 26, w: 64, h: 46 };
  }
  hitbox() { return { x: this.x - 20, y: this.cy - 14, w: 40, h: 30 }; }

  // 발밑 지붕 높이 (틈 위라면 fallY — 끝까지 떨어진다)
  floorAt(G) { return G.level.surfaceBelow(this.x, this.cy + 4).y; }

  static divers(G) {
    let n = 0;
    for (const e of G.enemies) if (e.flyer && !e.dead && (e.act === 'aim' || e.act === 'dive')) n++;
    return n;
  }

  canSee(P, G, range, front) {
    if (G.graceT > 0 || P.dead) return false;
    const tx = P.x, ty = P.y - 60, dx = tx - this.x, dy = ty - this.cy, d = Math.hypot(dx, dy);
    if (d > range) return false;
    if (front && dx * this.facing < -16) return false;
    if (G.smoke.contains(P.x, P.y - 60)) return false;
    if (G.smoke.blocks(this.x, this.cy, tx, ty)) return false;
    if (G.level.blocksSight(this.x, this.cy, tx, ty)) return false;
    return true;
  }

  // 목표 지점 쪽으로 부드럽게 (가까워지면 느려진다)
  steer(tx, ty, maxV, acc, dt) {
    const dx = tx - this.x, dy = ty - this.cy, d = Math.hypot(dx, dy) || 1;
    const v = Math.min(maxV, d * 2.6);
    this.vx = U.approach(this.vx, (dx / d) * v, acc * dt);
    this.vy = U.approach(this.vy, (dy / d) * v, acc * dt);
  }

  setAct(a) { this.act = a; this.actT = 0; }

  // 발견: 날카롭게 울고 주변 병사 · 매를 부른다
  engage(G) {
    if (this.state === 'combat') return;
    this.state = 'combat';
    this.alert = 1; this.lostT = 0; this.iconPop = 0.4; this.combatIconT = 1.6;
    this.atkCD = Math.max(this.atkCD, U.rand(0.5, 1.0));
    this.lastSeen = { x: G.player.x, y: G.player.y };
    if (Math.abs(this.x - G.cam.x - CFG.VIEW_W / 2) < 640) SFX.from(this.x, this.y).falconScreech();
    Guard.prototype.callAllies.call(this, G);
    if (this.act === 'perch') this.takeOff(G);
    else if (this.act === 'patrol') this.setAct('circle');
  }

  takeOff(G) {
    this.setAct('takeoff');
    this.vy = -230; this.vx = this.facing * 40;
    G.fx.steam(this.x, this.cy + 6, 6, { ang: Math.PI / 2, smin: 30, smax: 90, c: '#d8ccd8', a: 0.5, r1: 10, rise: -10 });
    G.fx.dust(this.x, (this.perchY || this.cy + 10), 3);
    if (Math.abs(this.x - G.cam.x - CFG.VIEW_W / 2) < 640) SFX.from(this.x, this.y).falconFlap();
  }

  // ── 업데이트 ───────────────────────────────────────────
  update(dt, G) {
    this.anim += dt;
    for (const k of ['flashT', 'hpBarT', 'iconPop', 'combatIconT', 'fireTick', 'stagger', 'atkCD']) if (this[k] > 0) this[k] -= dt;
    if (this.hpShown > this.hp) this.hpShown = Math.max(this.hp, this.hpShown - dt * (this.flashT > 0 ? 0 : 3));
    if (this.dead) { this.updateDead(dt, G); return; }
    if (G.mode && G.mode.cine) return;

    // 연막: 보일러가 그을음에 막혀 털털거리며 떨어진다 (C-12의 매 버전)
    const inSmoke = G.smoke.contains(this.x, this.cy);
    if (inSmoke) this.confusedT = CFG.SMOKE_CONFUSE_LINGER;
    else if (this.confusedT > 0) this.confusedT -= dt;
    if (inSmoke && (this.airborne || this.act === 'perch')) this.startStall(G, 'smoke');

    if (this.burnT > 0) {
      this.burnT -= dt;
      this.damage(CFG.BURN_DPS * dt, G, 'fire');
      if (Math.random() < dt * 30) G.fx.flames(this.x, this.cy - U.rand(-4, 10), 1, 8);
      if (Math.random() < dt * 5) SFX.from(this.x, this.y).crackle();
      if (this.dead) return;
    }

    if (this.callT > 0) { this.callT -= dt; if (this.callT <= 0) this.engage(G); }

    const P = G.player, a = this.act;
    this.actT += dt;
    if (a === 'perch') this.updatePerch(dt, G);
    else if (a === 'patrol') this.updatePatrol(dt, G);
    else if (a === 'takeoff') {
      this.vy = U.approach(this.vy, -40, 500 * dt);
      this.vx = U.approach(this.vx, this.facing * 80, 300 * dt);
      if (this.actT > 0.45) this.setAct(this.state === 'combat' ? 'circle' : 'patrol');
    } else if (a === 'circle' || a === 'aim' || a === 'dive' || a === 'skim') this.updateCombat(dt, G, P);
    else if (a === 'hurt') {
      this.vx *= Math.exp(-3 * dt); this.vy = U.approach(this.vy, -20, 400 * dt);
      if (this.stagger <= 0) this.setAct(this.state === 'combat' ? 'circle' : 'patrol');
    } else if (a === 'stall') this.updateStall(dt, G);
    else if (a === 'grounded') this.updateGrounded(dt, G);

    if (a !== 'stall' && a !== 'grounded' && a !== 'perch') {
      this.x += this.vx * dt;
      this.cy += this.vy * dt;
      this.cy = Math.max(56, this.cy);
    }
    const L = G.level;
    this.x = U.clamp(this.x, L.minX + 18, L.maxX - 18);

    // 매끼리 겹치지 않게
    if (this.airborne) {
      for (const o of G.enemies) {
        if (o === this || !o.flyer || o.dead || !o.airborne) continue;
        const dx = this.x - o.x, dy = this.cy - o.cy, d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 50) { const k = ((50 - d) / d) * 4 * dt; this.x += dx * k; this.cy += dy * k; }
      }
    }

    this.flap += dt * ({ takeoff: 17, aim: 15, hurt: 19, skim: 7, patrol: 8, circle: 9 }[this.act] || 0);
    // 날갯짓마다 등 보일러가 김을 내쉰다
    this.puffT -= dt;
    if (this.puffT <= 0 && this.stackPos && this.act !== 'perch' && this.act !== 'dive') {
      this.puffT = this.sooty ? 0.08 : U.rand(0.28, 0.5);
      const s = this.stackPos;
      if (this.sooty) G.fx.steam(s.x, s.y, 1, { ang: -Math.PI / 2, smin: 10, smax: 40, c: '#241820', a: 0.7, r0: 2, r1: 7, lmin: 0.5, lmax: 0.9, rise: 20 });
      else G.fx.steam(s.x, s.y, 1, { ang: -Math.PI / 2, smin: 8, smax: 26, c: '#d8ccd8', a: 0.35, r0: 1, r1: 4, lmin: 0.35, lmax: 0.6, rise: 12 });
    }
  }

  updatePerch(dt, G) {
    this.vx = 0; this.vy = 0;
    this.cy = this.perchY - 19;
    const P = G.player, sees = this.canSee(P, G, CFG.FLYER_PERCH_VISION, true);
    if (sees) {
      const d = Math.abs(P.x - this.x);
      this.alert += (1.2 + 2.2 * Math.max(0, 1 - d / CFG.FLYER_PERCH_VISION)) * dt;
      this.lastSeen = { x: P.x, y: P.y };
    } else this.alert = Math.max(0, this.alert - 0.3 * dt);
    if (this.alert >= 1) this.engage(G);
    // 가끔 고개를 돌려 반대쪽을 본다 (s.still이면 한쪽만 본다)
    this.lookT -= dt;
    if (this.lookT <= 0) { this.lookT = U.rand(3.5, 6); if (this.alert < 0.05 && !this.spawn.still) this.facing *= -1; }
  }

  updatePatrol(dt, G) {
    const target = this.facing > 0 ? this.patrol[1] : this.patrol[0];
    if ((target - this.x) * this.facing < 10) this.facing *= -1;
    this.steer(target, this.alt + 10 * Math.sin(this.anim * 1.3 + this.seed), CFG.FLYER_SPEED * 0.7, 260, dt);
    const P = G.player;
    if (this.canSee(P, G, CFG.FLYER_VISION, false)) {
      const d = Math.hypot(P.x - this.x, P.y - 60 - this.cy);
      this.alert += (1.4 + 2.0 * Math.max(0, 1 - d / CFG.FLYER_VISION)) * dt;
      this.lastSeen = { x: P.x, y: P.y };
    } else this.alert = Math.max(0, this.alert - 0.4 * dt);
    if (this.alert >= 1) this.engage(G);
  }

  updateCombat(dt, G, P) {
    const sees = this.canSee(P, G, 640, false);
    if (sees) { this.lostT = 0; this.lastSeen = { x: P.x, y: P.y }; }
    else if (this.act === 'circle') {
      this.lostT += dt;
      if (this.lostT > CFG.LOSE_TARGET_TIME) {   // 놓쳤다: 마지막으로 본 자리 위를 순찰한다
        const c = this.lastSeen ? this.lastSeen.x : this.x;
        this.state = 'patrol'; this.alert = 0.4; this.patrol = [c - 160, c + 160];
        this.alt = Math.max(80, (this.lastSeen ? this.lastSeen.y : this.cy + 150) - 200);
        this.setAct('patrol');
        return;
      }
    }
    const tgt = this.lastSeen || { x: P.x, y: P.y };
    const a = this.act;
    if (a === 'circle') {
      this.sideT -= dt;
      if (this.sideT <= 0) { this.sideT = U.rand(2.2, 3.8); this.side *= -1; }
      const tx = tgt.x + this.side * (100 + 28 * Math.sin(this.anim * 0.9 + this.seed));
      const ty = Math.max(64, tgt.y - CFG.FLYER_ALT + 14 * Math.sin(this.anim * 1.7 + this.seed));
      this.steer(tx, ty, CFG.FLYER_SPEED * 1.25, 520, dt);
      this.facing = tgt.x >= this.x ? 1 : -1;
      if (sees && !P.dead && this.atkCD <= 0 && Math.abs(P.x - this.x) < 320 && this.cy < P.y - 90 && Flyer.divers(G) < CFG.FLYER_MAX_DIVERS) {
        this.setAct('aim');
        this.lock = { x: P.x, y: P.y - 56 };
        this.bellT = 0;
        SFX.falconBell();
      }
    } else if (a === 'aim') {
      // 공중에 멈춰 겨눈다: 처음엔 점선이 연호를 쫓고, 마지막 FLYER_AIM_LOCK 동안은 멈춘다
      this.vx = U.approach(this.vx, 0, 700 * dt);
      this.vy = U.approach(this.vy, -18, 700 * dt);
      if (this.actT < CFG.FLYER_AIM - CFG.FLYER_AIM_LOCK) {
        this.lock.x = U.damp(this.lock.x, P.x, 14, dt);
        this.lock.y = U.damp(this.lock.y, P.y - 56, 14, dt);
      }
      this.facing = this.lock.x >= this.x ? 1 : -1;
      this.bellT += dt;
      if (this.bellT > 0.2) { this.bellT = 0; SFX.falconBell(true); }
      if (this.actT >= CFG.FLYER_AIM) this.startDive(G);
    } else if (a === 'dive') {
      this.travel += CFG.FLYER_DIVE_SPEED * dt;
      if (!this.hit && !P.dead && U.overlap(this.hitbox(), P.hurtbox())) {
        this.hit = true;
        if (P.takeDamage(CFG.FLYER_DIVE_DAMAGE, this.x - Math.sign(this.vx) * 30, G, 'hit', this)) {
          G.fx.sparks(P.x, P.y - 60, 10, Math.sign(this.vx), ['#ffffff', '#ffd890', '#ff6a5a'], 280);
          G.fx.debris(this.x, this.cy, 4, [FC.paper, FC.paperDk, FC.brass]);
        }
      }
      if (Math.random() < dt * 40) G.fx.add({ type: 'steam', x: this.x - Math.sign(this.vx) * 10, y: this.cy, vx: -this.vx * 0.15, vy: -this.vy * 0.15,
        life: 0.22, r0: 2, r1: 6, c: '#e8dcea', a: 0.45, drag: 3 });
      const floor = Math.min(this.floorAt(G), G.level.groundY);
      if (this.cy >= floor - 24 || this.travel >= this.diveLen) {
        this.setAct('skim');
        this.vx = Math.sign(this.vx || this.facing) * Math.max(300, Math.abs(this.vx));
        this.vy = Math.min(this.vy, 0);
        this.cy = Math.min(this.cy, floor - 22);
      }
    } else if (a === 'skim') {
      const floor = Math.min(this.floorAt(G), G.level.groundY);
      const u = this.actT / CFG.FLYER_SKIM;
      this.vx = U.approach(this.vx, Math.sign(this.vx) * 130, 420 * dt);
      this.vy = U.approach(this.vy, -40 - 240 * u, 900 * dt);
      if (this.cy > floor - 20) this.cy = floor - 20;
      this.facing = Math.sign(this.vx) || this.facing;
      if (!this.hit && this.actT < 0.08 && !P.dead && U.overlap(this.hitbox(), P.hurtbox())) {
        this.hit = true;
        P.takeDamage(CFG.FLYER_DIVE_DAMAGE, this.x - Math.sign(this.vx) * 30, G, 'hit', this);
      }
      if (this.actT >= CFG.FLYER_SKIM) {
        this.setAct('circle');
        this.atkCD = U.rand(...CFG.FLYER_COOLDOWN);
        if (Math.abs(this.x - G.cam.x - CFG.VIEW_W / 2) < 560) SFX.from(this.x, this.y).falconFlap();
      }
    }
  }

  startDive(G) {
    const dx = this.lock.x - this.x, dy = this.lock.y - this.cy, d = Math.hypot(dx, dy) || 1;
    this.setAct('dive');
    this.vx = (dx / d) * CFG.FLYER_DIVE_SPEED;
    this.vy = (dy / d) * CFG.FLYER_DIVE_SPEED;
    this.facing = dx >= 0 ? 1 : -1;
    this.hit = false; this.travel = 0; this.diveLen = d + 150;
    SFX.from(this.x, this.y).falconDive();
    G.fx.steam(this.x, this.cy, 6, { ang: Math.atan2(-dy, -dx), smin: 40, smax: 120, c: '#e8dcea', a: 0.55, r1: 9 });
  }

  // 떨어진다: 'smoke' 그을음 · 'parry' 쳐내기 · 'fire' 불
  startStall(G, why) {
    if (this.act === 'stall' || this.act === 'grounded') { if (why === 'smoke') this.sooty = true; return; }
    const wasPerch = this.act === 'perch';
    this.setAct('stall');
    this.sooty = why === 'smoke';
    this.lock = null;
    if (wasPerch) { this.vx = this.facing * -30; this.vy = -60; }
    if (this.state !== 'combat') { this.state = 'combat'; this.lastSeen = { x: G.player.x, y: G.player.y }; }
    this.spinDir = this.facing * (U.chance(0.5) ? 1 : -1);
    if (why === 'smoke') {
      SFX.sputter(); SFX.cough();
      G.fx.steam(this.x, this.cy - 6, 5, { c: '#2a1c24', a: 0.7, smin: 20, smax: 70, r1: 9 });
      G.fx.sparks(this.x, this.cy - 10, 5, 0, ['#ffb040', '#ff6a2a'], 160, 1.2);
    }
  }

  updateStall(dt, G) {
    this.vy = Math.min(this.vy + 1150 * dt, 560);
    this.vx *= Math.exp(-1.2 * dt);
    this.x += this.vx * dt;
    this.cy += this.vy * dt;
    this.spin += dt * 9 * (this.spinDir || 1);
    if (this.sooty && Math.random() < dt * 6) SFX.cough();
    const floor = this.floorAt(G);
    if (floor < G.level.fallY && this.cy >= floor - 12 && this.vy > 0) {
      // 지붕에 처박힌다
      this.cy = floor - 12;
      this.setAct('grounded');
      this.vx = 0; this.vy = 0;
      this.groundAt = floor;
      G.fx.dust(this.x, floor, 7);
      G.fx.debris(this.x, floor - 4, 6, ['#3a3e4a', '#5a5e6a', FC.brass, FC.paperDk]);
      G.fx.sparks(this.x, floor - 6, 6, 0, ['#ffd890', '#ffffff'], 200, 1.3);
      G.addShake(0.15);
      if (Math.abs(this.x - G.cam.x - CFG.VIEW_W / 2) < 600) SFX.from(this.x, this.y).falconCrash();
    }
  }

  updateGrounded(dt, G) {
    this.cy = (this.groundAt || this.floorAt(G)) - 12;
    if (this.burnT > 0) this.actT = Math.min(this.actT, 0.5);   // 타는 동안은 일어나지 못한다
    if (Math.random() < dt * 3) G.fx.dust(this.x + U.rand(-16, 16), this.groundAt || this.cy + 12, 1);
    if (this.actT >= CFG.FLYER_GROUNDED) {
      this.sooty = false;
      this.facing = G.player.x >= this.x ? 1 : -1;
      this.takeOff(G);
      this.state = 'combat';
      this.atkCD = U.rand(0.9, 1.5);
    }
  }

  updateDead(dt, G) {
    this.deadT += dt;
    if (!this.landed) {
      this.vy = Math.min(this.vy + 1300 * dt, 700);
      this.vx *= Math.exp(-1.5 * dt);
      this.x += this.vx * dt;
      this.cy += this.vy * dt;
      this.spin += dt * 8 * (this.spinDir || 1);
      const floor = this.floorAt(G);
      if (floor < G.level.fallY && this.cy >= floor - 11 && this.vy > 0) {
        this.cy = floor - 11; this.landed = true;
        G.fx.dust(this.x, floor, 5);
        if (Math.abs(this.x - G.cam.x - CFG.VIEW_W / 2) < 600) SFX.from(this.x, this.y).falconCrash();
      }
    }
    if (this.deadT > 2.2) this.removed = true;
  }

  // ── 피격 ───────────────────────────────────────────────
  // 쳐내기: 내리꽂던 매를 낫으로 쳤다 → 튕겨 지붕에 처박힌다 (다음 타격 · 돌진 일격은 一擊)
  deflect(G, dir, label = true) {
    this.startStall(G, 'parry');
    this.vx = dir * 240; this.vy = -200;
    if (label) G.fx.popup('쳐내기', this.x, this.cy - 40, '#ffd890', 1);
    G.fx.ring(this.x, this.cy, 4, 46, 0.22, '#ffd890', 2);
    SFX.falconParry();
  }

  takeHit(dmg, dir, A, execute, G) {
    this.flashT = 0.1;
    const parry = this.act === 'dive' || (this.act === 'skim' && this.actT < 0.06);
    this.damage(dmg, G, execute ? 'execute' : 'scythe');
    if (this.dead) { this.vx = dir * (A.knock * 0.6 + 120); this.vy = -220; return; }
    if (parry) { this.deflect(G, dir); return; }
    if (this.airborne) {
      this.setAct('hurt');
      this.stagger = A.finisher ? 0.5 : 0.32;
      this.vx = dir * (A.finisher ? 380 : 240);
      this.vy = A.finisher ? -160 : -70;
    }
    this.facing = -dir;
    if (this.state !== 'combat') this.engage(G);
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
    if (fresh && !this.dead) {
      G.fx.flames(this.x, this.cy, 6, 10);
      if (this.airborne || this.act === 'perch') this.startStall(G, 'fire');
    }
  }

  die(G, kind) {
    const wasAct = this.act;
    this.dead = true; this.deadT = 0; this.hp = 0; this.killedBy = kind; this.lock = null;
    this.landed = wasAct === 'grounded';
    if (!this.spinDir) this.spinDir = this.facing;
    SFX.falconDie();
    G.fx.steam(this.x, this.cy, 10, { c: '#e0d4e0', a: 0.6, smin: 40, smax: 130, r1: 12 });
    G.fx.sparks(this.x, this.cy, 10, 0, ['#ffd060', '#ff4a3a', '#ffffff'], 220, Math.PI);
    G.fx.debris(this.x, this.cy, 8, [FC.paper, FC.paperHi, FC.brass, FC.brassDk]);   // 한지 깃 · 놋쇠 조각
    G.onEnemyKilled(this, kind);
  }

  // ── 그리기 ─────────────────────────────────────────────
  pose() {
    const a = this.act, t = this.anim;
    const p = { facing: this.facing, ang: 0, wing: 0.3, fold: 0, tail: 0.3, legs: 'tuck', eye: 1, flash: this.flashT > 0, footY: 0 };
    const cruise = () => U.clamp(Math.atan2(this.vy, Math.abs(this.vx) + 60) * 0.6, -0.4, 0.4);
    if (this.dead) {
      Object.assign(p, { ang: this.landed ? 0.35 : this.spin, wing: -0.5, fold: 0.45, tail: 0.6, eye: 0, flash: this.deadT < 0.08 });
    } else if (a === 'perch') {
      Object.assign(p, { ang: -0.95 + Math.sin(t * 0.7 + this.seed) * 0.03, wing: 0, fold: 1, tail: 0.1, legs: 'perch',
        footY: FLOY + (this.perchY - this.cy), eye: this.alert > 0.04 ? 1 : 0.6 + 0.4 * (Math.sin(t * 1.3) > 0.9 ? 1 : 0) });
    } else if (a === 'aim') {
      Object.assign(p, { ang: -0.42, wing: 0.35 + 0.6 * Math.sin(this.flap), tail: 0.95, legs: 'strike' });
    } else if (a === 'dive') {
      Object.assign(p, { ang: Math.atan2(this.vy, Math.abs(this.vx)), wing: 0.45, fold: 0.86, tail: 0, legs: 'strike' });
    } else if (a === 'skim') {
      Object.assign(p, { ang: cruise() * 0.6, wing: 0.25 + 0.45 * Math.sin(this.flap), fold: 0.1, tail: 0.5 });
    } else if (a === 'stall') {
      Object.assign(p, { ang: this.spin, wing: Math.sin(t * 21) * 0.9, fold: 0.25, tail: 0.8, eye: Math.sin(t * 40) > 0 ? 1 : 0 });
    } else if (a === 'grounded') {
      Object.assign(p, { ang: 0.32, wing: 0.25 + 0.75 * Math.sin(t * 15), fold: 0.35, tail: 0.7, eye: Math.sin(t * 9) > 0.3 ? 1 : 0.2 });
    } else if (a === 'hurt') {
      Object.assign(p, { ang: -0.5 + Math.sin(t * 20) * 0.15, wing: Math.sin(this.flap), tail: 0.9 });
    } else {
      // 순찰 · 맴돌기 · 날아오르기: 날갯짓하다가 (순찰 중에는) 가끔 날개를 편 채 미끄러진다
      const glide = a === 'patrol' && Math.sin(t * 0.8 + this.seed) > 0.4;
      Object.assign(p, { ang: cruise(), wing: glide ? 0.3 : 0.2 + 0.85 * Math.sin(this.flap), tail: 0.35 });
    }
    return p;
  }

  // ring: { c, w, a } 이면 몸 둘레 색 외곽선만 그린다 (돌진 일격 대상 강조 — game.js)
  render(ctx, alpha = 1, silhouette = false, ring = null) {
    if (!_fS) { [_fS, _fSx] = U.makeCanvas(FLW, FLH); [_fO, _fOx] = U.makeCanvas(FLW, FLH); }
    const S = _fSx, O = _fOx;
    S.clearRect(0, 0, FLW, FLH);
    const o = drawFalconPuppet(S, this.pose());
    if (ring) { U.drawRing(ctx, _fS, Math.round(this.x) - FLOX, Math.round(this.cy) - FLOY, ring.c, ring.w, ring.a); return; }
    O.clearRect(0, 0, FLW, FLH);
    O.drawImage(_fS, 0, 0);
    O.globalCompositeOperation = 'source-in';
    O.fillStyle = silhouette ? '#2a0f1e' : '#0c0710';
    O.fillRect(0, 0, FLW, FLH);
    O.globalCompositeOperation = 'source-over';
    const X = Math.round(this.x) - FLOX, Y = Math.round(this.cy) - FLOY;
    if (silhouette) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(_fO, X, Y);
      ctx.globalAlpha = 1;
      return;
    }
    let a = alpha;
    if (this.dead) a *= 1 - U.clamp((this.deadT - 1.3) / 0.9, 0, 1);
    ctx.globalAlpha = a;
    ctx.drawImage(_fO, X - 1, Y); ctx.drawImage(_fO, X + 1, Y);
    ctx.drawImage(_fO, X, Y - 1); ctx.drawImage(_fO, X, Y + 1);
    ctx.drawImage(_fS, X, Y);
    ctx.globalAlpha = 1;
    if (!this.dead) {
      this.eyePos = { x: Math.round(this.x) + o.eye[0], y: Math.round(this.cy) + o.eye[1] };
      this.stackPos = { x: Math.round(this.x) + o.stack[0], y: Math.round(this.cy) + o.stack[1] };
    }
  }

  // 체력바 · 경계 표시 · 겨냥 점선
  renderOverlay(ctx, t) {
    if (this.dead) return;
    const x = Math.round(this.x), top = Math.round(this.cy) - (this.act === 'perch' ? 60 : 50);
    if (this.act === 'aim' && this.lock) {
      // 붉은 점선: 매 → 겨눈 자리 (지나쳐 조금 더). 멈춘 뒤에는 밝게 깜빡인다
      const locked = this.actT >= CFG.FLYER_AIM - CFG.FLYER_AIM_LOCK;
      const dx = this.lock.x - this.x, dy = this.lock.y - this.cy, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      const on = !locked || Math.sin(t * 50) > -0.3;
      const c1 = locked ? '#ffd0c0' : '#ff4a3a';
      const grow = U.clamp(this.actT / 0.2, 0, 1);
      const len = (d + 70) * grow, off = (t * 90) % 10;
      for (let s = 14 + off; s < len; s += 10) {
        const px = this.x + ux * s, py = this.cy + uy * s;
        PX.rect(ctx, px - 2, py - 2, 4, 4, '#1a0a10');
        if (on) PX.rect(ctx, px - 1, py - 1, 2, 2, c1);
      }
      if (grow >= 1) {
        const lx = Math.round(this.lock.x), ly = Math.round(this.lock.y), r = locked ? 9 : 12 + Math.round(Math.sin(t * 20) * 2);
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          PX.rect(ctx, lx + sx * r - (sx > 0 ? 4 : 0), ly + sy * r, 5, 1, c1);
          PX.rect(ctx, lx + sx * r, ly + sy * r - (sy > 0 ? 4 : 0), 1, 5, c1);
        }
      }
    }
    if (this.hp < this.maxHp || this.hpBarT > 0) {
      const w = 22, fx = x - 11, fy = top + 2;
      PX.rect(ctx, fx - 1, fy - 1, w + 2, 5, '#0c0710');
      PX.rect(ctx, fx, fy, w, 3, '#3a1820');
      PX.rect(ctx, fx, fy, w * U.clamp(this.hpShown / this.maxHp, 0, 1), 3, '#f0d0c0');
      const f = w * U.clamp(this.hp / this.maxHp, 0, 1);
      PX.rect(ctx, fx, fy, f, 3, '#d8303c');
      PX.rect(ctx, fx, fy, f, 1, '#ff7a7a');
    }
    const iy = top - 16;
    if (this.act === 'grounded' || this.act === 'stall') {
      for (let i = 0; i < 3; i++) {
        const a = t * 6 + (i * TAU) / 3;
        PX.rect(ctx, x + Math.cos(a) * 12 - 1, top + 12 + Math.sin(a) * 3, 2, 2, i === 0 ? '#ffe6a0' : '#d8c0f0');
      }
      drawGlyph(ctx, '?', x, iy + 4, '#d8c0f0', 2);
    } else if (this.state === 'combat' && this.combatIconT > 0) {
      const pop = this.iconPop > 0 ? 1 - this.iconPop / 0.4 : 1;
      drawGlyph(ctx, '!', x, iy - (1 - U.easeOutBack(pop)) * 8, '#ff4a4a', 2);
    } else if (this.state !== 'combat' && this.alert > 0.04) {
      ctx.globalAlpha = U.clamp(this.alert / 0.35, 0.25, 1);
      drawGlyph(ctx, '?', x, iy, this.alert > 0.5 ? '#ffd35a' : '#ffffff', 2);
      ctx.globalAlpha = 1;
    }
  }

  renderLights(ctx) {
    if (this.dead || !this.eyePos) return;
    const e = this.eyePos, aim = this.act === 'aim';
    const on = this.act === 'stall' ? (Math.sin(this.anim * 40) > 0 ? 1 : 0) : this.act === 'perch' && this.alert < 0.04 ? 0.5 : 1;
    if (on > 0) {
      const r = aim ? 16 + Math.sin(this.anim * 30) * 3 : 10;
      ctx.globalAlpha = (aim ? 0.85 : 0.55) * on;
      ctx.drawImage(ASSETS.glow.red, e.x - r, e.y - r, r * 2, r * 2);
    }
    if (aim && this.lock) {
      ctx.globalAlpha = 0.3 + 0.15 * Math.sin(this.anim * 24);
      ctx.drawImage(ASSETS.glow.red, this.lock.x - 22, this.lock.y - 22, 44, 44);
    }
    if (this.stackPos && this.act !== 'perch') {
      ctx.globalAlpha = 0.3;
      ctx.drawImage(ASSETS.glow.orange, this.stackPos.x - 7, this.stackPos.y + 3, 14, 14);
    }
    if (this.burnT > 0) {
      ctx.globalAlpha = 0.45;
      ctx.drawImage(ASSETS.glow.orange, this.x - 34, this.cy - 34, 68, 68);
    }
    ctx.globalAlpha = 1;
  }
}
