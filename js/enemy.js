'use strict';
// ─────────────────────────────────────────────────────────────
// 일반 병사 1종 (7.3) — 창 근접 공격, 낫 3타 처치
// 왕의 제어 장치가 달린 증기 의수(붉은 불빛)를 단 경비병 (스토리보드 CUT 03)
// 경계도: 평상(순찰) → 의심(?) → 교전(!) Y-20~22
// ─────────────────────────────────────────────────────────────
const GC = {
  hat: '#161018', hatHi: '#3a2e3e', plume: '#c2283a', plumeHi: '#e8505a',
  skin: '#c08a68', skinSh: '#7a4a3c', eye: '#2a1418', eyeRed: '#ff3a3a',
  red: '#8e2433', redDk: '#651a27', redHi: '#a83440', vest: '#241a24', vestHi: '#3a2a36',
  belt: '#2e2a44', gold: '#c9a04a', white: '#d8d0c4',
  pants: '#2b1d28', pantsDk: '#1e141c', wrap: '#cfc6b8', wrapDk: '#958a82', shoe: '#120c12',
  brass: '#b8893a', brassDk: '#6e5022', brassHi: '#e0b860', joint: '#ff2a3a', jointDim: '#8a1a26',
  shaft: '#5a3a26', steel: '#d8dde6', steelDk: '#8a93a6', tassel: '#c22a3a',
};
const GW = 300, GH = 196, GOX = 150, GOY = 176;
let _gS = null, _gSx, _gO, _gOx;

function drawGuardPuppet(c, p) {
  const col = (k) => (p.flash ? '#ffffff' : k);
  const lx = (y) => Math.round(-p.lean * y);
  const R = (k, x, y, w, h) => { c.fillStyle = col(k); c.fillRect(Math.round(x) + lx(y + h * 0.5), Math.round(y) + p.bob, w, h); };
  const L = (k, x0, y0, x1, y1, w) => PX.line(c, x0 + lx(y0), y0 + p.bob, x1 + lx(y1), y1 + p.bob, col(k), w);
  const T = (x, y) => [x + lx(y), y + p.bob];

  const dir = [Math.cos(p.spearAng), Math.sin(p.spearAng)];
  const g = p.grip;
  const butt = [g[0] - dir[0] * (34 - p.slide), g[1] - dir[1] * (34 - p.slide)];
  const tipB = [g[0] + dir[0] * (86 + p.slide), g[1] + dir[1] * (86 + p.slide)];
  const tipE = [tipB[0] + dir[0] * 13, tipB[1] + dir[1] * 13];

  // 뒤팔 (생체)
  L(GC.redDk, -7, -66, p.back[0], p.back[1], 5);
  R(GC.skin, p.back[0] - 1, p.back[1] - 1, 3, 3);

  // 다리
  for (const front of [false, true]) {
    const ph = p.legPh + (front ? 0 : Math.PI);
    const off = Math.round(Math.sin(ph) * p.legAmp);
    const lift = p.legAmp > 0 ? Math.round(Math.max(0, -Math.cos(ph)) * 3) : 0;
    const bx = front ? 1 : -7;
    R(front ? GC.pants : GC.pantsDk, bx + off, -24, 7, 20 - lift);
    R(front ? GC.wrap : GC.wrapDk, bx + off, -14 - lift, 7, 6);
    R(GC.wrapDk, bx + off, -11 - lift, 7, 1);
    R(GC.shoe, bx + off - 1, -4 - lift, 10, 4);
  }
  // 치마폭
  const sw = Math.round(Math.sin(p.legPh) * p.legAmp * 0.3);
  R(GC.redDk, -13, -46, 26, 24);
  R(GC.red, -12 + sw, -44, 24, 23);
  R(GC.redHi, 2 + sw, -44, 10, 22);
  R(GC.redDk, sw, -36, 1, 15);
  R(GC.gold, -12 + sw, -22, 24, 1);
  // 몸통
  R(GC.red, -11, -70, 22, 25);
  R(GC.redDk, -11, -70, 4, 25);
  R(GC.vest, -9, -68, 15, 21);
  R(GC.vestHi, -9, -68, 15, 1);
  R(GC.gold, 5, -68, 1, 21);
  R(GC.white, 1, -71, 4, 3);
  R(GC.brassDk, -6, -62, 7, 7);
  R(GC.brass, -5, -61, 5, 5);
  R(GC.belt, -12, -47, 24, 3);
  R(GC.gold, 3, -47, 3, 3);
  // 머리
  const hx = p.headX;
  R(GC.skinSh, -2, -73, 5, 3);
  R(GC.skinSh, -4 + hx, -83, 9, 11);
  R(GC.skin, -2 + hx, -77, 7, 5);
  R(p.eyeRed ? GC.eyeRed : GC.eye, 2 + hx, -79, 2, 1);
  R(GC.hat, -3 + hx, -73, 8, 1);
  // 전립
  R(GC.hat, -17 + hx, -87, 34, 3);
  R(GC.hatHi, -15 + hx, -87, 30, 1);
  R(GC.hat, -6 + hx, -96, 12, 9);
  R(GC.hatHi, -5 + hx, -95, 3, 6);
  R(GC.gold, -6 + hx, -89, 12, 2);
  R(GC.plume, -1 + hx, -103, 3, 7);
  R(GC.plumeHi, hx, -103, 1, 4);
  R(GC.gold, -1 + hx, -97, 3, 1);
  // 창
  L(GC.shaft, butt[0], butt[1], tipB[0], tipB[1], 2);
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
  return el;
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
    });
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
      SFX.suspicious();
    } else if (s === 'combat') {
      this.iconPop = 0.4; this.combatIconT = 1.6; this.alert = 1; this.lostT = 0;
      this.atkCD = Math.max(this.atkCD, U.rand(0.25, 0.6));
      if (!this.lastSeen) this.lastSeen = { x: G.player.x, y: G.player.y };
      SFX.alert();
      this.callAllies(G);
      if (G.mode) G.mode.onDetected(this);
    } else if (s === 'patrol') {
      this.alert = 0;
    }
  }

  // Y-22 주변 적 호출
  callAllies(G) {
    for (const o of G.enemies) {
      if (o === this || o.dead || o.state === 'combat' || o.callT > 0) continue;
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
    for (const k of ['stagger', 'atkCD', 'iconPop', 'combatIconT', 'fireTick']) if (this[k] > 0) this[k] -= dt;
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
      if (Math.random() < dt * 5) SFX.crackle();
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
        SFX.cough();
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

    if (this.stagger > 0 || this.atk) this.vx = U.approach(this.vx, 0, 700 * dt);
    else this.vx = U.approach(this.vx, move * speed, 900 * dt);
    this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
    G.level.moveBody(this, dt);
    if (this.onGround && Math.abs(this.vx) > 10) this.walk += dt * Math.abs(this.vx) * 0.09;
  }

  // 앞에 동료가 막고 있으면 줄 서서 기다린다 (겹침 방지)
  allyAhead(G) {
    for (const o of G.enemies) {
      if (o === this || o.dead || Math.abs(o.y - this.y) > 20) continue;
      const d = (o.x - this.x) * this.facing;
      if (d > 0 && d < 38) return true;
    }
    return false;
  }

  startAttack() {
    this.atk = { phase: 'windup', t: 0, hit: false };
    this.vx = 0;
    SFX.windup();
  }

  updateAttack(dt, G) {
    const a = this.atk;
    a.t += dt;
    if (a.phase === 'windup') {
      if (a.t >= CFG.ENEMY_WINDUP) { a.phase = 'thrust'; a.t = 0; this.vx = this.facing * 160; SFX.thrust(); }
    } else if (a.phase === 'thrust') {
      if (!a.hit) {
        const hb = { x: this.facing > 0 ? this.x + 8 : this.x - 108, y: this.y - 84, w: 100, h: 48 };
        const P = G.player;
        if (!P.dead && U.overlap(hb, P.hurtbox())) { a.hit = true; P.takeDamage(CFG.ENEMY_DAMAGE, this.x, G); }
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
    this.stagger = A.finisher ? 0.5 : 0.26;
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
    SFX.enemyDie();
    const j = this.jointPos || { x: this.x, y: this.y - 60 };
    G.fx.steam(j.x, j.y, 10, { c: '#e0d4e0', a: 0.6, smin: 40, smax: 120, r1: 12 });
    G.fx.sparks(j.x, j.y, 10, 0, ['#ffd060', '#ff4a3a', '#ffffff'], 220, Math.PI);
    G.onEnemyKilled(this, kind);
  }

  pose() {
    const p = {
      lean: 0, bob: 0, legPh: this.walk, legAmp: 0, grip: [9, -50], back: [-6, -46], spearAng: -1.38, slide: 0,
      headX: 0, eyeRed: this.state === 'combat', flash: this.flashT > 0, glow: 0.6 + 0.4 * Math.sin(this.anim * 6), tipFlash: false,
    };
    if (Math.abs(this.vx) > 12 && this.onGround && !this.dead) { p.legAmp = 5; p.bob = -Math.round(Math.abs(Math.sin(this.walk))); }
    if (this.state === 'combat' && !this.confused && this.burnT <= 0) { p.grip = [12, -52]; p.back = [-2, -49]; p.spearAng = -0.14; p.lean = 0.04; }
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
    if (this.dead) { p.lean = -0.1; p.spearAng = -0.9; p.eyeRed = false; p.glow = 0; p.flash = this.deadT < 0.08; }
    return p;
  }

  // silhouette: 연막 속 적을 어두운 실루엣으로만 비춘다 (가독성 규칙)
  render(ctx, alpha = 1, silhouette = false) {
    if (!_gS) { [_gS, _gSx] = U.makeCanvas(GW, GH); [_gO, _gOx] = U.makeCanvas(GW, GH); }
    const S = _gSx, O = _gOx;
    S.clearRect(0, 0, GW, GH);
    S.save();
    S.translate(GOX, GOY);
    S.scale(this.facing, 1);
    if (this.dead) S.rotate(-U.easeOutCubic(Math.min(1, this.deadT / 0.4)) * 1.45);
    const el = drawGuardPuppet(S, this.pose());
    S.restore();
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
    if (!this.dead) this.jointPos = { x: this.x + this.facing * el[0], y: this.y + el[1] };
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
    if (this.confused) {
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * TAU) / 3;
        PX.rect(ctx, x + Math.cos(a) * 11 - 1, top + 10 + Math.sin(a) * 3, 2, 2, i === 0 ? '#ffe6a0' : '#d8c0f0');
      }
      drawGlyph(ctx, '?', x, iy + 2, '#d8c0f0', 2);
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
    const j = this.jointPos;
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(this.anim * 6);
    ctx.drawImage(ASSETS.glow.red, j.x - 12, j.y - 12, 24, 24);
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
      if (a.dead) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead) continue;
        const dx = b.x - a.x;
        if (Math.abs(dx) > 30 || Math.abs(a.y - b.y) > 20) continue;
        const push = (30 - Math.abs(dx)) * 9 * dt * (dx >= 0 ? 1 : -1);
        a.x -= push; b.x += push;
      }
    }
  }
}
