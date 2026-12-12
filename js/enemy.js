'use strict';
// ─────────────────────────────────────────────────────────────
// 일반 병사 1종 (7.3) — 창 근접 공격, 낫 3타 처치
// 그림: asset/enemy.png 도트 스프라이트 (js/sprite.js ENEMY_SPRITE — 느린 걸음 · 추적 · 공격 · 점프 · 서 있기 · 피격 · 죽음)
//  게임 상태에서 애니메이션을 고르고(spriteName) 판정은 그림과 상관없이 게임 로직으로 처리한다. 둘레에 1px 어두운 외곽선
// 경계도: 평상(순찰) → 의심(?) → 교전(!) Y-20~22
// 정면 방어: 교전 중인 병사는 정면 낫을 창대로 막는다 (guardHit · CFG.GUARD_*). 3타는 방어를 깨뜨린다.
//  신병(rookie): 잿빛 푸른 군복 — 막지 못하고 경보도 외치지 않고 도약하지 않는다 (맵 1 초반)
// 경보: 교전에 들어간 병사가 징을 울리며 외친다 (shoutT — game.js updateAlarm) → 다 외치면 증원
// 도약 찌르기: 교전 중 연호가 조금 떨어져 있거나 반 층 위에 서 있으면 웅크려 예고하고 뛰어올라 내려서며 창을 내리찍는다 (CFG.LEAP_*)
// 이동: 멀리 보이면 달려든다(CHARGE_*) · 위층 마루로 뛰어오르고(CLIMB_*) · 끊긴 바닥을 뛰어넘는다(GAP_*) — 뛰기는 hop (점프 줄)
// 맵 4의 기계 보병(mech): 무쇠빛 군복 · 등에 멘 보일러 · 붉은 눈. 경보 전에는 웅크려 잠들어 있다가(dormant)
//  컷신에서 깨어나(wake) 김을 뿜고 일어서서 순찰한다
// ─────────────────────────────────────────────────────────────
// 병사 그림을 그려 둘 작은 캔버스 (외곽선 · 연막 속 실루엣 · 돌진 일격 강조 고리를 이 그림에서 만든다). 기준점(발)은 (GOX, GOY)
const GW = 300, GH = 196, GOX = 150, GOY = 176;
let _gS = null, _gSx, _gO, _gOx;

class Guard {
  constructor(spawn) {
    this.spawn = spawn;
    this.reset();
  }

  reset() {
    const s = this.spawn;
    Object.assign(this, {
      x: s.x, y: s.y, vx: 0, vy: 0, hw: 13, h: 92,
      facing: s.facing || 1, onGround: true, plat: null, dropT: 0, hitWall: 0, wallT: 0, wallDir: 0,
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
      leapCD: U.rand(1.5, 4), leapRoll: 0,   // 도약 찌르기 재사용 대기 · 다음에 도약을 따져 볼 때까지
      tipPos: null,               // 창끝 (예비동작 반짝임 자리)
      charging: false,            // 달려드는 중 (CFG.CHARGE_*)
      hop: null, hopCD: U.rand(0.5, 1.5), hopRoll: 0,   // 위층 · 틈 너머로 뛰기 { phase: crouch|air|land, t, tg, crouch } · 재사용 대기 · 다음에 따져 볼 때까지
    });
    // 그림: 같은 시트를 색만 바꾼 세 벌 중 하나 (ASSETS.enemy)
    if (!this.spr) this.spr = new SpriteAnimator(null, ENEMY_SPRITE);
    this.spr.image = ASSETS.enemy[this.mech ? 'mech' : this.rookie ? 'rookie' : 'base'];
    this.spr.play(this.dormant ? 'kneel' : 'idle', true);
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
      this.updateSprite(dt);
      if (this.deadT > 2.0) this.removed = true;
      return;
    }
    // 잠든 기계 보병은 깨울 때까지 움직이지 않는다 · 컷신 동안 다른 병사는 제자리에 멈춰 선다 (경계 표시만 움직인다)
    if (this.dormant) { this.updateDormant(dt, G); this.updateSprite(dt); return; }
    if (G.mode && G.mode.cine) { this.holdStill(dt, G); this.updateSprite(dt); return; }
    for (const k of ['stagger', 'atkCD', 'iconPop', 'combatIconT', 'fireTick', 'openT', 'blockT', 'breakT', 'leapCD', 'leapRoll', 'hopCD', 'hopRoll']) if (this[k] > 0) this[k] -= dt;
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
    const wasCharging = this.charging;
    this.charging = false;
    // 웅크려 뛰려던 참에 연막에 갇히거나 불붙거나 맞으면 그만둔다 (뛰어오른 뒤에는 그대로 날아간다)
    if (this.hop && this.hop.phase === 'crouch' && (this.confused || this.burnT > 0 || this.stagger > 0)) this.hop = null;
    if (this.hop) {
      this.updateHop(dt, G);
    } else if (this.stagger > 0) {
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
      else if (sees && this.leapReady(P, G)) this.startLeap(P, G);
      else if (this.climbReady(P, G)) { /* 위층으로 뛰어오른다 (startHop) */ }
      else if (adx > 72 && !this.allyAhead(G)) {
        // 멀리 보이면 달려들고, 가까워지면 늦춘다
        move = this.facing;
        this.charging = sees && (adx > CFG.CHARGE_START || (wasCharging && adx > CFG.CHARGE_STOP));
        speed = this.charging ? (this.mech ? CFG.CHARGE_SPEED_MECH : CFG.CHARGE_SPEED) : CFG.ENEMY_CHASE;
        if (this.charging && !wasCharging && this.onGround) G.fx.dust(this.x - this.facing * 10, this.y, 3, -this.facing);
      }
      else if (adx < 50 && sameLevel) { move = -this.facing; speed = 70; }
    }

    // 맵 6 지붕: 디딜 곳이 끊긴 지붕 끝에서는 멈춰 선다 (순찰 중이면 돌아선다). 낫에 밀려 떨어지는 건 막지 않는다
    // 세로로 긴 맵 (맵 1~3): 층 끝에서도 멈춰 선다 — 다만 교전 중 연호가 아래층에 있으면 뛰어내려 쫓는다
    // 끓는 연못 · 불씨 도랑 위 끝에서는 늘 멈춰 선다 — 일부러 뛰어내리지 않는다 (낫에 밀려 빠지는 건 Level.updateHotFloors)
    const ledge = G.level.edgeStop || (G.level.tall && !(this.state === 'combat' && P.y > this.y + 40));
    const nx = this.x + move * (this.hw + 6);
    if (move && this.onGround && !G.level.supported(nx, this.y) && (ledge || G.level.hotBelow(nx, this.y))) {
      // 쫓던 연호 쪽 바닥이 끊겼으면 건너편 바닥으로 뛰어넘는다 (붉은 군복 병사 · 맵 1~3 · 6)
      if (this.state === 'combat' && move === Math.sign(P.x - this.x) && this.canHop(G) && this.hopRoll <= 0) {
        this.hopRoll = 0.3;
        const tg = this.gapTarget(G, move);
        if (tg) this.startHop(tg, CFG.GAP_CROUCH);
      }
      move = 0;
      if (this.state === 'patrol' && this.waitT <= 0) { this.facing *= -1; this.waitT = U.rand(0.6, 1.4); }
    }
    // 맵 1~3 · 6: 연호를 쫓다가 낮은 기단(CFG.ENEMY_STEP 이하)에 막히면 뛰어오른다 (높은 담장은 못 오른다)
    if (move && !G.mode && this.onGround && this.hitWall === move && !this.atk && this.stagger <= 0 && (this.state === 'combat' || this.state === 'suspicious')) {
      const s = G.level.stepAt(this, move, CFG.ENEMY_STEP);
      if (s) { this.vy = -Math.sqrt(2 * CFG.GRAVITY * (this.y - s.top + 16)); this.onGround = false; }
    }
    // 교전 중 넘지 못할 벽에 막혔으면 벽에 대고 걷지 않고 선다 (벽 속으로 파고드는 것처럼 보이지 않게). 잠시 뒤 다시 밀어 보며
    // 낮은 기단이면 위에서처럼 뛰어오른다. 연호가 반대쪽으로 가면 바로 따라 돈다
    if (move && this.onGround && this.hitWall === move && this.state === 'combat') { this.wallT = 0.6; this.wallDir = move; }
    if (this.wallT > 0) { this.wallT -= dt; if (move === this.wallDir) move = 0; }
    // 증기 승강판 굴: 판이 다가오는 동안에는 굴에 들어서지 않고, 걸쳐 서 있었다면 가까운 쪽으로 비켜선다 (지나가는 판이 몸을 가르지 않게)
    if (this.onGround && !this.atk && !this.hop && this.stagger <= 0 && G.level.lifts.length) {
      const L = G.level, l = L.liftCrossing(this.x, this.y, this.hw, this.h);
      if (l) {
        const ok = (x) => L.fits(x, this.y, this.hw, this.h) && L.supported(x, this.y);
        const out = [l.x1 - this.hw - 2, l.x2 + this.hw + 2].filter(ok).sort((a, b) => Math.abs(a - this.x) - Math.abs(b - this.x))[0];
        if (out != null) { move = Math.sign(out - this.x); speed = CFG.ENEMY_CHASE; if (this.state === 'patrol') this.facing = move; }
      } else if (move && L.liftCrossing(this.x + move * 6, this.y, this.hw, this.h)) {
        move = 0;
        if (this.state === 'patrol' && this.waitT <= 0) { this.facing *= -1; this.waitT = U.rand(0.6, 1.4); }
      } else if (!move && this.plat && this.plat.kind === 'lift' && this.plat.moving) {
        // 판에 실려 오르내리는 동안 가만히 서 있으면 판 한가운데 쪽으로 붙는다 — 판 끝에 걸친 몸을 굴 옆 마루 끝이 가르지 않게
        const p = this.plat, c = U.clamp(this.x, p.x1 + this.hw + 1, p.x2 - this.hw - 1);
        if (Math.abs(c - this.x) > 1) { move = Math.sign(c - this.x); speed = CFG.ENEMY_WALK; }
      }
    }
    const flying = (this.atk && this.atk.kind === 'leap' && this.atk.phase === 'air') || (this.hop && this.hop.phase === 'air');   // 뛰는 중에는 뛰어오른 빠르기 그대로
    if (flying) { /* 포물선 */ }
    else if (this.stagger > 0 || this.atk) this.vx = U.approach(this.vx, 0, 700 * dt);
    else this.vx = U.approach(this.vx, move * speed, 900 * dt);
    this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
    G.level.moveBody(this, dt);
    if (this.onGround && Math.abs(this.vx) > 10) this.walk += dt * Math.abs(this.vx) * 0.09;
    this.updateSprite(dt);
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
    if (a.kind === 'leap') { this.updateLeap(dt, G); return; }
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

  // ── 도약 찌르기 (CFG.LEAP_*) ─────────────────────────────
  // 따져 볼 때가 됐고(LEAP_CHANCE를 0.5초마다) 뛸 수 있으면 true
  leapReady(P, G) {
    if (this.rookie || this.mech || this.leapCD > 0 || this.atkCD > 0 || !this.onGround || this.leapRoll > 0) return false;
    this.leapRoll = 0.5;
    if (!U.chance(CFG.LEAP_CHANCE) || G.attackers() >= CFG.ENEMY_MAX_ATTACKERS) return false;
    return !!this.leapTarget(P, G);
  }
  // 내려설 자리: 연호 바로 앞. 거리 LEAP_MIN~MAX · 높이 차(위로 LEAP_UP, 아래로 LEAP_DOWN) 안이고, 그 자리와 포물선 길이 괜찮으면 { x, y, T, vx, vy }
  leapTarget(P, G) {
    if (P.dead || !P.onGround) return null;
    const dx = P.x - this.x, adx = Math.abs(dx), dy = P.y - this.y;
    if (adx < CFG.LEAP_MIN || adx > CFG.LEAP_MAX || dy < -CFG.LEAP_UP || dy > CFG.LEAP_DOWN) return null;
    const L = G.level, x = P.x - Math.sign(dx) * 18, y = P.y;
    if (!this.landOK(L, x, y)) return null;
    // 위로 뛸수록 오래 떠 있다 — 꼭대기가 내려설 마루보다 넉넉히 높도록
    return this.jumpArc(L, x, y, CFG.LEAP_AIR + 0.15 * Math.max(0, -dy) / 150);
  }
  // 내려설 자리 (x, 발 y): 이 병사의 구역(닫힌 관문 사이) 안이고, 몸이 들어가고 디딜 곳이 있으며, 끓는 바닥이 아니고,
  // 승강판이 오르내리는 굴 안도 아니다 (판이 몸을 가르는 것처럼 보인다)
  landOK(L, x, y) {
    const [lo, hi] = L.arena(this.x), hw = this.hw;
    if (x - hw < lo || x + hw > hi || !L.fits(x, y, hw, this.h) || !L.supported(x, y) || L.hotBelow(x, y - 2)) return false;
    return !L.lifts.some((l) => x + hw > l.x1 && x - hw < l.x2 && y >= l.top - 2 && y <= l.bottom + 2);
  }
  // 지금 자리에서 (x, y)까지 T초 동안 뛰는 포물선 { x, y, T, vx, vy } — 길이 담장에 걸리거나, 내려설 마루 말고 다른 마루
  // (아래서 뚫고 오르는 발판)가 몸을 가로지르거나, 내려설 때 아직 오르는 중이면(발판에 위에서 내려서지 못한다) null
  jumpArc(L, x, y, T) {
    const g = CFG.GRAVITY, hw = this.hw, h = this.h;
    const vx = (x - this.x) / T, vy = (y - this.y - 0.5 * g * T * T) / T;
    if (vy + g * T < 120) return null;
    const cuts = (px, py) => L.platforms.some((p) => !p.gone && p.y !== y && px + hw > p.x1 && px - hw < p.x2 && p.y > py - h + 2 && p.y < py - 2);
    for (let i = 1; i < 10; i++) {
      const t = (T * i) / 10, px = this.x + vx * t, py = this.y + vy * t + 0.5 * g * t * t;
      if (!L.fits(px, py, hw, h) || cuts(px, py)) return null;
    }
    return { x, y, T, vx, vy };
  }

  // ── 위층 · 틈 너머로 뛰기 (hop) — 붉은 군복 병사만, 맵 1~3 · 6 (맵 4 · 5는 따로 규칙이 있어 뛰지 않는다)
  canHop(G) { return !this.rookie && !this.mech && !G.mode && this.hopCD <= 0 && this.onGround && !this.atk; }
  // 연호가 바로 위층 마루(CLIMB_MIN~CLIMB_UP 위 · 가로 CLIMB_RANGE 안)에 서 있으면 그 마루로 뛰어오를 자리를 찾아 뛴다
  climbReady(P, G) {
    if (this.hopRoll > 0 || this.lostT > 1 || !this.canHop(G) || P.dead || !P.onGround) return false;
    const dy = P.y - this.y;
    if (dy > -CFG.CLIMB_MIN || dy < -CFG.CLIMB_UP || Math.abs(P.x - this.x) > CFG.CLIMB_RANGE) return false;
    this.hopRoll = 0.3;
    const tg = this.climbTarget(P, G);
    if (tg) this.startHop(tg, CFG.CLIMB_CROUCH);
    return !!tg;
  }
  // 내려설 자리: 연호가 선 마루 위, 지금 자리에서 가로 CLIMB_REACH 안. 연호 옆 70px쯤부터 차례로 따져 본다
  climbTarget(P, G) {
    const L = G.level, y = P.y, T = CFG.HOP_AIR + 0.15 * (this.y - y) / 150, xs = [];
    for (let d = -CFG.CLIMB_REACH; d <= CFG.CLIMB_REACH; d += 16) xs.push(this.x + d);
    xs.sort((a, b) => Math.abs(Math.abs(a - P.x) - 70) - Math.abs(Math.abs(b - P.x) - 70));
    for (const x of xs) {
      if (!this.landOK(L, x, y)) continue;
      const arc = this.jumpArc(L, x, y, T);
      if (arc) return arc;
    }
    return null;
  }
  // 바닥이 끊긴 자리에서 dir 쪽 GAP_MAX 안, 높이 차 GAP_DY 안의 건너편 바닥 (끝에 걸치지 않게 한 걸음 너머까지 디딜 곳이 있어야)
  gapTarget(G, dir) {
    const L = G.level;
    for (let d = 40; d <= CFG.GAP_MAX; d += 10) {
      const x = this.x + dir * d, y = L.surfaceBelow(x, this.y - CFG.GAP_DY).y;
      if (Math.abs(y - this.y) > CFG.GAP_DY || !L.supported(x + dir * 10, y) || !this.landOK(L, x, y)) continue;
      const arc = this.jumpArc(L, x, y, CFG.HOP_AIR + 0.15 * Math.max(0, this.y - y) / 150);
      if (arc) return arc;
    }
    return null;
  }
  startHop(tg, crouch) {
    this.hop = { phase: 'crouch', t: 0, tg, crouch };
    this.facing = Math.sign(tg.x - this.x) || this.facing;
    this.vx = 0;
  }
  // 웅크려 예고(crouch) → 포물선(air) → 내려서서 잠깐 웅크림(land). 뛰는 순간 길을 다시 따져 막혔으면 그만둔다
  updateHop(dt, G) {
    const h = this.hop;
    h.t += dt;
    if (h.phase === 'crouch') {
      this.vx = 0;
      if (h.t < h.crouch) return;
      const L = G.level, a = this.landOK(L, h.tg.x, h.tg.y) && this.jumpArc(L, h.tg.x, h.tg.y, h.tg.T);
      if (!a) { this.hop = null; this.hopCD = 0.6; return; }
      Object.assign(h, { phase: 'air', t: 0 });
      this.vx = a.vx; this.vy = a.vy; this.onGround = false; this.plat = null;
      G.fx.dust(this.x, this.y, 4, -this.facing);
      SFX.from(this.x, this.y - 40).jump();
    } else if (h.phase === 'air') {
      if (this.onGround && h.t > 0.06) {
        Object.assign(h, { phase: 'land', t: 0 });
        this.vx = 0;
        G.fx.dust(this.x - 10, this.y, 3, -1); G.fx.dust(this.x + 10, this.y, 3, 1);
        SFX.from(this.x, this.y).land();
      } else if (h.t > 2.5) { this.hop = null; this.hopCD = CFG.HOP_CD[0]; }   // 어딘가에 걸려 내려서지 못했다
    } else if (h.t >= 0.12) {
      this.hop = null;
      this.hopCD = U.rand(CFG.HOP_CD[0], CFG.HOP_CD[1]);
    }
  }
  startLeap(P, G) {
    const tg = this.leapTarget(P, G);
    if (!tg) return;
    this.facing = Math.sign(tg.x - this.x) || this.facing;
    this.atk = { kind: 'leap', phase: 'windup', t: 0, hit: false, tg };
    this.vx = 0;
    this.leapCD = U.rand(CFG.LEAP_CD[0], CFG.LEAP_CD[1]);   // 맞아서 끊겨도 바로 다시 뛰지 않게 (끝나면 다시 잰다)
    SFX.from(this.x, this.y - 60).windup();
  }
  // 웅크려 예고(windup) → 포물선(air) → 내려서며 내리찍기(land, 양옆 LEAP_RADIUS) → 창을 거둔다(recover)
  updateLeap(dt, G) {
    const a = this.atk, P = G.player;
    if (a.phase === 'windup') {
      this.vx = 0;
      if (a.t >= CFG.LEAP_WINDUP) {
        const tg = this.leapTarget(P, G) || a.tg;   // 그새 연호가 움직였으면 지금 자리로, 닿지 않으면 처음 겨눈 자리로
        this.facing = Math.sign(tg.x - this.x) || this.facing;
        Object.assign(a, { phase: 'air', t: 0, tg });
        this.vx = tg.vx; this.vy = tg.vy; this.onGround = false;
        G.fx.dust(this.x, this.y, 5, -this.facing);
        SFX.from(this.x, this.y - 60).thrust();
      }
    } else if (a.phase === 'air') {
      if (this.onGround && a.t > 0.06) {
        a.phase = 'land'; a.t = 0; this.vx = 0;
        const hb = { x: this.x - CFG.LEAP_RADIUS, y: this.y - 46, w: CFG.LEAP_RADIUS * 2, h: 46 };
        if (!P.dead && U.overlap(hb, P.hurtbox())) { a.hit = true; P.takeDamage(CFG.LEAP_DAMAGE, this.x, G, 'hit', this); }
        G.fx.dust(this.x - 16, this.y, 7, -1); G.fx.dust(this.x + 16, this.y, 7, 1);
        G.fx.ring(this.x, this.y - 4, 10, CFG.LEAP_RADIUS + 14, 0.28, '#e8dcc8', 2);
        G.addShake(0.16);
        SFX.from(this.x, this.y).mechStep();
      } else if (a.t > 2.5) { this.atk = null; this.leapCD = CFG.LEAP_CD[0]; }   // 어딘가에 걸려 내려서지 못했다
    } else if (a.phase === 'land') {
      if (a.t >= 0.14) { a.phase = 'recover'; a.t = 0; }
    } else if (a.t >= CFG.LEAP_RECOVER) {
      this.atk = null;
      this.atkCD = U.rand(0.6, 1.0);
      this.leapCD = U.rand(CFG.LEAP_CD[0], CFG.LEAP_CD[1]);
    }
  }

  // 낫 피격
  takeHit(dmg, dir, A, execute, G) {
    this.flashT = 0.1;
    this.damage(dmg, G, execute ? 'execute' : 'scythe');
    if (this.dead) { this.vx = dir * (A.knock + 140); this.vy = -280; return; }
    this.stagger = Math.max(this.stagger, A.finisher ? 0.5 : 0.26);
    this.openT = Math.max(this.openT, CFG.GUARD_OPEN_TIME);   // 낫이 들어갔다 — 이어지는 연격은 막지 못한다
    // 찌르기는 예비동작 중이거나 3타에 끊기고, 도약 찌르기는 어느 때든 맞으면 끊긴다
    if (this.atk && (A.finisher || this.atk.phase === 'windup' || this.atk.kind === 'leap')) this.atk = null;
    this.hop = null;   // 뛰려던 참 · 뛰는 중에 맞으면 그대로 떨어진다
    this.spr.play('hit', true);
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
    this.dead = true; this.deadT = 0; this.hp = 0; this.atk = null; this.hop = null; this.killedBy = kind;
    this.spr.play('death', true);
    SFX.from(this.x, this.y - 60).enemyDie(this.mech ? 'metal' : 'flesh');
    const j = this.jointPos || { x: this.x, y: this.y - 60 };
    G.fx.steam(j.x, j.y, 10, { c: '#e0d4e0', a: 0.6, smin: 40, smax: 120, r1: 12 });
    G.fx.sparks(j.x, j.y, 10, 0, ['#ffd060', '#ff4a3a', '#ffffff'], 220, Math.PI);
    G.onEnemyKilled(this, kind);
  }

  // 게임 상태 → 애니메이션 이름 (fps를 함께 주면 그 빠르기로 — 걸음은 이동 속도에 맞춘다)
  spriteName() {
    if (this.dead) return ['death'];
    if (this.dormant) return [this.wakeT !== null && this.wakeT >= 0.5 ? 'stand' : 'kneel'];
    const a = this.atk;
    if (a && a.kind === 'leap') {
      if (a.phase === 'windup') return ['crouch'];
      if (a.phase === 'air') return [this.vy < 0 ? 'rise' : 'fall'];
      return [a.phase === 'land' ? 'slam' : 'recover', 1 / CFG.LEAP_RECOVER * 3];
    }
    if (this.hop) return this.hop.phase === 'air' ? [this.vy < 0 ? 'rise' : 'fall'] : ['crouch'];
    if (a) return [a.phase, a.phase === 'windup' ? 2 / CFG.ENEMY_WINDUP : a.phase === 'thrust' ? 3 / CFG.ENEMY_THRUST : 3 / CFG.ENEMY_RECOVER];
    if (!this.onGround) return [this.vy < 0 ? 'rise' : 'fall'];
    if (this.stagger > 0 || this.breakT > 0) return ['hit'];
    const v = Math.abs(this.vx), moving = v > 12;
    if (this.burnT > 0) return moving ? ['chase', 16] : ['hit'];
    if (this.state === 'combat' && !this.confused) return moving ? ['chase', U.clamp(v * 0.09, 8, 20)] : ['ready'];
    return moving ? ['walk', U.clamp(v * 0.15, 5, 14)] : ['idle'];
  }
  updateSprite(dt) {
    const [name, fps] = this.spriteName(), A = this.spr;
    A.play(name);
    if (fps) A.fps = fps;
    A.update(dt);
  }

  // silhouette: 연막 속 적을 어두운 실루엣으로만 비춘다 (가독성 규칙)
  // ring: { c, w, a } 이면 몸 둘레 색 외곽선만 그린다 (돌진 일격 대상 강조 — game.js)
  render(ctx, alpha = 1, silhouette = false, ring = null) {
    if (!_gS) { [_gS, _gSx] = U.makeCanvas(GW, GH); [_gO, _gOx] = U.makeCanvas(GW, GH); }
    const S = _gSx, O = _gOx, A = this.spr, f = A.fr;
    S.clearRect(0, 0, GW, GH);
    A.draw(S, GOX, GOY, this.facing);
    // 번쩍임: 맞은 순간 · 쓰러지는 순간 하얗게, 낫을 막아 낸 순간 옅게
    const flash = this.flashT > 0 || (this.dead && this.deadT < 0.08) ? 1 : this.blockT > 0.08 && !this.dead ? 0.45 : 0;
    if (flash && !ring && !silhouette) {
      S.globalCompositeOperation = 'source-atop';
      S.globalAlpha = flash;
      S.fillStyle = '#ffffff';
      S.fillRect(0, 0, GW, GH);
      S.globalAlpha = 1;
      S.globalCompositeOperation = 'source-over';
    }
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
      // 불빛 자리: 등에 멘 보일러(관절 불빛 · 쓰러질 때 김) · 눈 · 창끝 (프레임 표의 점)
      const W = (p) => (p ? A.toWorld(p, this.x, this.y, this.facing) : null);
      this.jointPos = W(f.pack) || { x: this.x - this.facing * 14, y: this.y - 70 };
      this.eyePos = W(f.eye) || { x: this.x + this.facing * 6, y: this.y - 92 };
      this.tipPos = W(f.tip);
    }
  }

  // 머리 위: 체력바 (CUT 08) + 경계 표시 (U-06)
  renderOverlay(ctx, t) {
    if (this.dead) return;
    const x = Math.round(this.x), top = Math.round(this.y) - 124;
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
    ctx.globalAlpha = 0.25 + 0.2 * Math.sin(this.anim * 6);
    ctx.drawImage(ASSETS.glow.red, j.x - 12, j.y - 12, 24, 24);
    if (this.mech && this.eyePos && (!this.dormant || w >= 0.42)) {   // 눈구멍 불빛
      ctx.globalAlpha = 0.6;
      ctx.drawImage(ASSETS.glow.red, this.eyePos.x - 11, this.eyePos.y - 11, 22, 22);
    }
    if (this.atk && this.atk.phase === 'windup' && this.atk.t < 0.12) {
      const t = this.tipPos || { x: this.x + this.facing * 60, y: this.y - 60 };
      ctx.globalAlpha = 0.7;
      ctx.drawImage(ASSETS.glow.white, t.x - 16, t.y - 16, 32, 32);
    }
    if (this.burnT > 0) {
      ctx.globalAlpha = 0.45;
      ctx.drawImage(ASSETS.glow.orange, this.x - 40, this.y - 100, 80, 80);
    }
    ctx.globalAlpha = 1;
  }

  // 붙어 선 병사끼리 조금씩 벌린다. 벌린 자리가 벽 · 관문 · 돌기둥에 걸리면 그 병사는 밀지 않는다 (L이 있을 때) —
  // 무리가 벽에 몰리면 한 명이 벽 속으로 밀려 들어가 박히거나, 얇은 관문을 넘어가 버리던 것을 막는다
  static separate(list, dt, L) {
    // 벽 속 · 디딜 곳 없는 허공(끓는 연못 위 등) · 승강판이 지나갈 길로는 밀어내지 않는다
    //  (승강판 길에서 비켜서는 병사를 먼저 비켜선 병사가 도로 밀어 넣으면 둘이 맞비겨 빠져나오지 못한다)
    const nudge = (e, x) => {
      if (L && !(L.fits(x, e.y, e.hw, e.h) && (!e.onGround || L.supported(x, e.y)))) return;
      if (L && e.onGround && L.lifts.length && L.liftCrossing(x, e.y, e.hw, e.h)) return;
      e.x = x;
    };
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.dormant || a.flyer || (a.hop && a.hop.phase === 'air')) continue;   // 하늘을 나는 매는 js/flyer.js가 따로 벌린다 · 뛰는 중인 병사는 밀지 않는다
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.dormant || b.flyer || (b.hop && b.hop.phase === 'air')) continue;
        const dx = b.x - a.x;
        if (Math.abs(dx) > 30 || Math.abs(a.y - b.y) > 20) continue;
        const push = (30 - Math.abs(dx)) * 9 * dt * (dx >= 0 ? 1 : -1);
        nudge(a, a.x - push); nudge(b, b.x + push);
      }
    }
  }
}
