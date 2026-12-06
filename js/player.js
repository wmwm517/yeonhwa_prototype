'use strict';
// ─────────────────────────────────────────────────────────────
// 연호 — 곰방대 (연기 모드 / 낫 모드)
// 그림은 스프라이트 시트(js/sprite.js)의 프레임 애니메이션이다. 게임 상태에서 애니메이션을 고르고
// (updateAnim), 판정(hurtbox · 낫 범위 · 연기)은 그림과 상관없이 게임 로직으로 처리한다
// ─────────────────────────────────────────────────────────────
const lerp2 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

class Player {
  constructor(x, y) {
    this.mode = CFG.START_MODE;
    this.anim = new SpriteAnimator(ASSETS.sheet, REAPER);
    this.anim.onFrame = (name, i) => this.onAnimFrame(name, i);
    this.game = null;
    this.spawn(x, y);
  }

  spawn(x, y) {
    Object.assign(this, {
      x, y, vx: 0, vy: 0, hw: 13, h: 100, facing: 1,
      onGround: true, plat: null, landed: false, leftGround: false, hitWall: 0,
      coyote: 0, jumpBuf: 0, canDouble: true, jumpCut: true, dropT: 0,
      hp: CFG.HP_MAX, iframe: 0, hurtT: 0, dead: false, deadT: 0,
      switchT: 0, steam: 100, steamLocked: false, regenDelay: 0, spraying: false, emitAcc: 0,
      dashT: 0, dashCD: 0, airDash: true, dashDir: 1, ghostT: 0,
      atk: null, comboStep: 0, comboWindow: 0,
      t: 0, landT: 0, flashT: 0, modeFx: 0, glintT: 1.2, wispT: 0,
      channel: false, hidden: false, locked: false,   // 잠입·탈출: E 길게 누르는 중 · 숨은 중 · 실패 연출 중
    });
    this.anim.play('idle', true);
  }

  hurtbox() { return { x: this.x - this.hw, y: this.y - this.h, w: this.hw * 2, h: this.h }; }

  // 곰방대 대통 (지금 프레임 기준) — 연기가 나오는 곳
  muzzle() {
    const A = this.anim;
    return A.toWorld(REAPER.pipe[A.row][A.col], this.x, this.y, this.facing, PLAYER_SCALE);
  }

  // 낫날 위의 한 점 (u: 0 뿌리 → 1 날 끝). 공격 행은 날 정보가 없어 null
  bladePoint(u) {
    const A = this.anim, row = REAPER.blade[A.row];
    if (!row) return null;
    const [a, b] = row[A.col];
    const tip = [Math.max(3, b[0] - 2), b[1] + (b[1] - a[1]) * 0.85];
    const p = u < 0.5 ? lerp2(a, b, u * 2) : lerp2(b, tip, (u - 0.5) * 2);
    return A.toWorld(p, this.x, this.y, this.facing, PLAYER_SCALE);
  }

  // ── 업데이트 ───────────────────────────────────────────
  update(dt, G) {
    const I = Input;
    this.game = G;
    this.t += dt;
    for (const k of ['iframe', 'hurtT', 'switchT', 'dashCD', 'coyote', 'jumpBuf', 'dropT', 'flashT', 'modeFx', 'landT']) {
      if (this[k] > 0) this[k] -= dt;
    }

    if (this.dead) {
      this.deadT += dt;
      this.vx = U.approach(this.vx, 0, 600 * dt);
      this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
      G.level.moveBody(this, dt);
      this.anim.update(dt);
      return;
    }

    // 잠입·탈출: 핵심 부품을 내리치는 중 · 가마·병풍 뒤에 숨은 중 · 실패 연출 중에는 제자리
    if (this.channel || this.hidden || this.locked) {
      this.stopSpray();
      this.atk = null;
      this.vx = U.approach(this.vx, 0, 2400 * dt);
      this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
      G.level.moveBody(this, dt);
      this.updateAnim(dt);
      return;
    }

    // C-01 모드 전환
    if (I.hit('mode') && this.switchT <= 0 && this.hurtT <= 0) this.switchMode(G);

    const move = (I.down('right') ? 1 : 0) - (I.down('left') ? 1 : 0);

    // 대시 / 회피 (Shift)
    if (I.hit('dash') && this.dashCD <= 0 && this.dashT <= 0 && this.hurtT <= 0 && (this.onGround || this.airDash)) {
      this.dashDir = move || this.facing;
      this.facing = this.dashDir;
      this.dashT = CFG.DASH_TIME;
      this.dashCD = CFG.DASH_COOLDOWN;
      this.iframe = Math.max(this.iframe, CFG.DASH_TIME + 0.06);
      if (!this.onGround) this.airDash = false;
      this.cancelCombo();
      this.stopSpray();
      G.fx.steam(this.x - this.dashDir * 10, this.y - 30, 6, { ang: this.dashDir > 0 ? Math.PI : 0, smin: 40, smax: 120, c: '#d8c8d8', a: 0.5 });
      SFX.dash();
    }

    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.dashDir * CFG.DASH_SPEED;
      this.vy = 0;
      this.ghostT -= dt;
      if (this.ghostT <= 0) { this.ghostT = 0.03; G.fx.ghost(this.anim.snapshot(ASSETS.tint.violet), this.x, this.y, this.facing, 0.45, 0.22); }
      if (this.dashT <= 0) this.vx *= 0.45;
    } else if (this.hurtT > 0) {
      this.vx = U.approach(this.vx, 0, 900 * dt);
    } else {
      let max = CFG.RUN_SPEED;
      if (this.atk) max *= 0.2;
      else if (this.spraying) max *= 0.55;
      if (this.atk) this.vx = U.approach(this.vx, move * max, (this.onGround ? 1400 : 600) * dt);
      else this.vx = U.approach(this.vx, move * max, (this.onGround ? CFG.GROUND_ACCEL : CFG.AIR_ACCEL) * dt);
      if (move && !this.atk && !this.spraying) this.facing = move;
    }

    // 점프 (Space) — S+Space: 발판에서 내려가기
    if (I.hit('jump')) this.jumpBuf = CFG.JUMP_BUFFER;
    if (this.jumpBuf > 0 && this.hurtT <= 0 && this.dashT <= 0) {
      if (I.down('down') && this.onGround && this.plat && this.plat.kind !== 'solid') {
        this.dropT = 0.25; this.jumpBuf = 0; this.onGround = false;
      } else if (this.onGround || this.coyote > 0) {
        this.vy = -CFG.JUMP_V; this.onGround = false; this.coyote = 0; this.jumpBuf = 0; this.jumpCut = false;
        SFX.jump();
        G.fx.dust(this.x, this.y, 5);
      } else if (CFG.DOUBLE_JUMP && this.canDouble) {
        this.vy = -CFG.DOUBLE_JUMP_V; this.canDouble = false; this.jumpBuf = 0; this.jumpCut = false;
        if (!this.atk) this.anim.play('airJump', true);
        SFX.doubleJump();
        G.fx.steam(this.x, this.y - 4, 9, { ang: Math.PI / 2, smin: 30, smax: 110, rise: -10, c: '#e6dce6', a: 0.6, r1: 12 });
        G.fx.ring(this.x, this.y - 2, 4, 26, 0.25, '#e6dce6', 2);
      }
    }
    if (!I.down('jump') && this.vy < 0 && !this.jumpCut && !this.atk) { this.vy *= CFG.JUMP_CUT; this.jumpCut = true; }

    if (this.dashT <= 0) {
      let g = CFG.GRAVITY;
      if (this.atk && !this.onGround && this.vy > -60) g *= 0.32;   // 공중 베기 체공
      this.vy = Math.min(this.vy + g * dt, CFG.MAX_FALL);
    }
    const vyBefore = this.vy;
    G.level.moveBody(this, dt);
    if (this.landed) {
      this.canDouble = true; this.airDash = true;
      if (vyBefore > 300) { this.landT = 0.1; SFX.land(); G.fx.dust(this.x, this.y, 6); }
    }
    if (this.leftGround && this.vy >= 0) this.coyote = CFG.COYOTE_TIME;

    const canAct = this.hurtT <= 0 && this.dashT <= 0 && this.switchT <= 0;
    if (this.mode === 'scythe') this.updateScythe(dt, G, canAct);
    else this.updateSmoke(dt, G, canAct);

    // Y-12 증기 회복: 발사를 멈추고 1초 뒤부터
    if (!this.spraying) {
      if (this.regenDelay > 0) this.regenDelay -= dt;
      else if (this.steam < 100) {
        this.steam = Math.min(100, this.steam + CFG.STEAM_REGEN * dt);
        if (this.steamLocked && this.steam >= CFG.STEAM_REUSE) {
          this.steamLocked = false;
          SFX.steamReady();
          G.hud.onSteamReady();
        }
      }
    }

    // C-02 모드를 캐릭터로도 표시: 연기 모드는 대통의 김, 낫 모드는 날의 반짝임
    if (this.mode === 'smoke') {
      this.wispT -= dt;
      if (this.wispT <= 0 && !this.spraying) {
        this.wispT = 0.16;
        const m = this.muzzle();
        G.fx.add({ type: 'steam', x: m.x + U.rand(-1, 1), y: m.y - 3, vx: U.rand(-6, 6) + this.vx * 0.2, vy: U.rand(-36, -20),
          life: U.rand(0.7, 1.1), r0: 1, r1: U.rand(3, 5), c: '#d8ccd8', a: 0.45, drag: 0.5 });
      }
    } else {
      this.glintT -= dt;
      if (this.glintT < -0.25) this.glintT = U.rand(1.3, 2.3);
    }

    this.updateAnim(dt);
  }

  // ── 애니메이션 상태 ─────────────────────────────────────
  // 게임 상태 → 그림 상태. 다른 애니메이션이 되면 SpriteAnimator가 프레임을 0으로 되돌린다.
  // 공격(attack/finisher)·피격(hurt)·2단 점프(airJump)는 시작하는 곳에서 바로 재생한다
  updateAnim(dt) {
    const A = this.anim;
    let name;
    if (this.hurtT > 0) name = 'hurt';
    else if (this.hidden) name = 'crouch';
    else if (this.channel) name = 'hack';
    else if (this.dashT > 0) name = 'dash';
    else if (this.atk) name = A.name === 'finisher' ? 'finisher' : 'attack';
    else if (this.spraying) name = 'smoke';
    else if (!this.onGround) {
      // 땅에서 막 뛰었을 때만 도약 프레임부터, 공중에서 다시 오를 때(2단 점프·공중 베기 뒤)는 상승 프레임부터
      if (this.vy >= 0) name = 'fall';
      else name = A.name === 'jump' || A.name === 'idle' || A.name === 'run' || A.name === 'land' ? 'jump' : 'airJump';
    } else if (this.landT > 0 && Math.abs(this.vx) < 100) name = 'land';
    else name = Math.abs(this.vx) > 20 ? 'run' : 'idle';
    A.play(name);
    A.update(dt);
  }

  // 프레임이 바뀔 때: 달리기 발먼지 · 핵심 부품을 내리치는 순간
  onAnimFrame(name, i) {
    if (!this.game) return;
    if (name === 'run' && (i === 1 || i === 5)) this.game.fx.dust(this.x - this.facing * 10, this.y, 1, -this.facing);
    if (name === 'hack' && i === 1 && this.game.mode) this.game.mode.onHackStrike();
  }

  // ── 낫 모드 (C-20~23) ──────────────────────────────────
  updateScythe(dt, G, canAct) {
    const I = Input;
    if (this.atk) {
      const a = this.atk, A = ATTACKS[a.step];
      a.t += dt;
      if (I.mouse.pressed && a.t > A.dur * 0.3) a.queued = true;   // 선입력
      if (!a.fx && a.t >= A.active[0]) {
        a.fx = true;
        G.fx.slash(this.x, this.y, this.facing, a.step);
        if (a.step === 3) G.addShake(0.12);
      }
      if (a.t >= A.active[0] && a.t <= A.active[1]) G.playerAttack(this, a);
      if (a.step === 3 && a.t < A.active[1]) {
        this.ghostT -= dt;
        if (this.ghostT <= 0) { this.ghostT = 0.035; G.fx.ghost(this.anim.snapshot(ASSETS.tint.red), this.x, this.y, this.facing, 0.35, 0.18); }
      }
      if (a.t >= A.dur) {
        this.atk = null;
        if (a.queued && a.step < CFG.COMBO_MAX && canAct) this.startAttack(a.step + 1, G);
        else if (a.step < CFG.COMBO_MAX) { this.comboStep = a.step; this.comboWindow = CFG.COMBO_GRACE; }
        else { this.comboStep = 0; this.comboWindow = 0; }
      }
    } else {
      if (this.comboWindow > 0) {
        this.comboWindow -= dt;
        if (this.comboWindow <= 0) this.comboStep = 0;   // C-21 유예 0.4초 초과 → 1타부터
      }
      if (I.mouse.pressed && canAct) this.startAttack(this.comboWindow > 0 ? this.comboStep + 1 : 1, G);
    }
  }

  startAttack(step, G) {
    const A = ATTACKS[step];
    this.atk = { step, t: 0, hits: new Set(), queued: false, fx: false };
    this.comboStep = step;
    this.comboWindow = 0;
    this.facing = G.mouseWorld.x >= this.x ? 1 : -1;
    this.vx = this.facing * A.lunge * (this.onGround ? 1 : 0.6);
    if (step === 3) { this.vy = Math.min(this.vy, -230); this.jumpCut = true; }
    else if (!this.onGround && this.vy > 0) this.vy *= 0.3;
    // 1·2타는 휘두르는 네 프레임, 3타는 여섯 프레임 전부를 그 타의 공격 시간에 맞춰 한 번 재생
    const name = step === CFG.COMBO_MAX ? 'finisher' : 'attack';
    this.anim.play(name, true, REAPER.anims[name].cols.length / A.dur);
    SFX.slash(step);
  }

  cancelCombo() { this.atk = null; this.comboStep = 0; this.comboWindow = 0; }

  // ── 연기 모드 (C-10, Y-10~11) ──────────────────────────
  updateSmoke(dt, G, canAct) {
    const I = Input;
    if (I.mouse.pressed && canAct && this.steamLocked) {
      SFX.sputter();
      G.hud.onSteamDry();
      const m = this.muzzle();
      G.fx.steam(m.x, m.y, 3, { c: '#8a7a80', a: 0.5, r1: 6, smin: 10, smax: 40 });
    }
    if (I.mouse.down && canAct && !this.steamLocked && this.steam > 0) {
      if (!this.spraying) { this.spraying = true; SFX.sprayStart(); }
      const aim = G.mouseWorld;
      this.facing = aim.x >= this.x ? 1 : -1;
      const m = this.muzzle();
      const ang = Math.atan2(aim.y - m.y, aim.x - m.x);
      const d = U.clamp(Math.hypot(aim.x - m.x, aim.y - m.y), CFG.SMOKE_RANGE_MIN, CFG.SMOKE_RANGE_MAX);
      this.emitAcc += CFG.SMOKE_RATE * dt;
      while (this.emitAcc >= 1) { this.emitAcc -= 1; G.smoke.emit(m.x, m.y, ang, d * CFG.SMOKE_DRAG, this); }
      if (Math.random() < dt * 22) G.fx.steam(m.x, m.y, 1, { ang, smin: 60, smax: 140, c: '#f6eef2', a: 0.75, r0: 2, r1: 6, lmin: 0.12, lmax: 0.22, rise: 0 });
      this.steam -= CFG.STEAM_DRAIN * dt;
      this.regenDelay = CFG.STEAM_REGEN_DELAY;
      if (this.steam <= 0) {
        this.steam = 0;
        this.steamLocked = true;   // Y-11 고갈 → 30%까지 사용 불가
        this.stopSpray();
        SFX.sputter();
        G.hud.onSteamDry();
      }
    } else if (this.spraying) this.stopSpray();
  }

  stopSpray() {
    if (this.spraying) { this.spraying = false; SFX.sprayStop(); }
    this.emitAcc = 0;
  }

  switchMode(G) {
    this.mode = this.mode === 'smoke' ? 'scythe' : 'smoke';
    this.switchT = CFG.MODE_SWITCH_DELAY;
    this.cancelCombo();   // C-03 공격 중 전환 → 콤보 초기화
    this.stopSpray();
    this.modeFx = 0.35;
    const m = this.muzzle();
    if (this.mode === 'scythe') {
      const b = this.bladePoint(0.5) || m;
      G.fx.sparks(b.x, b.y, 9, 0, ['#ffffff', '#ffb0a0', '#ff4a4a'], 200, 1.4);
      G.fx.light(b.x, b.y, 60, 'red', 0.3, 0.6);
      this.glintT = 0.05;
    } else {
      G.fx.steam(m.x, m.y, 8, { c: '#f0e6ec', a: 0.7, smin: 30, smax: 90 });
      G.fx.embers(m.x, m.y, 5, 3);
      G.fx.light(m.x, m.y, 50, 'orange', 0.3, 0.7);
    }
    G.fx.steam(this.x, this.y - 50, 10, { c: '#e0d4e0', a: 0.45, smin: 60, smax: 140, r1: 14 });
    SFX.modeSwitch(this.mode);
    G.hud.onModeSwitch(this.mode);
  }

  // ── 피격 (Y-02) ────────────────────────────────────────
  // 즉시 피격 애니메이션으로 (공격·분사 중이어도 끊는다). CFG.HURT_LOCK 동안 조작 제한, 무적은 CFG.IFRAME
  takeDamage(amount, fromX, G, kind = 'hit') {
    if (this.dead || this.iframe > 0) return false;
    if (!G.god) this.hp = Math.max(0, this.hp - amount);
    this.iframe = CFG.IFRAME;
    this.hurtT = CFG.HURT_LOCK;
    this.flashT = 0.12;
    const dir = this.x >= fromX ? 1 : -1;
    this.vx = dir * 260;
    if (this.onGround) this.vy = -210;
    this.jumpCut = true;
    this.cancelCombo();   // C-23 콤보 중 피격 → 콤보 취소
    this.stopSpray();
    if (G.mode) G.mode.onPlayerHurt();   // S-02 부품 파괴 도중 피격 → 취소, 숨어 있었다면 끌려 나온다
    this.anim.play('hurt', true);
    G.addShake(0.35);
    G.addHitStop(0.06);
    G.fx.sparks(this.x, this.y - 60, 10, dir, kind === 'fire' ? ['#ffd25a', '#ff7a2a'] : ['#ffffff', '#ff6a6a', '#b81e36'], 260);
    G.fx.ring(this.x, this.y - 56, 8, 62, 0.28, kind === 'fire' ? '#ffb04a' : '#ff5a4a', 2);   // 캐릭터 주변으로 번지는 고리
    G.fx.light(this.x, this.y - 56, 84, 'red', 0.3, 0.75);
    G.fx.screenFlash('#a01020', 0.18, 0.22);
    SFX.hurt();
    G.hud.onHurt();
    G.onPlayerHurt();
    if (this.hp <= 0) this.die(G);
    return true;
  }

  die(G) {
    this.dead = true;
    this.deadT = 0;
    this.stopSpray();
    this.atk = null;
    SFX.die();
    G.onPlayerDeath();
  }

  // ── 그리기 ─────────────────────────────────────────────
  // 64×64 프레임을 정수 배율(PLAYER_SCALE)로 한 장씩. 왼쪽을 볼 때는 scale(-1, 1)
  // ghost = 연막 속에서 비치는 실루엣
  render(ctx, ghost = false) {
    const A = this.anim, S = PLAYER_SCALE;
    let alpha = 1, rot = 0;
    if (this.dead) {
      rot = -U.easeOutCubic(Math.min(1, this.deadT / 0.5)) * 1.45;   // 피격 마지막 프레임으로 쓰러진다
      alpha = 1 - U.clamp((this.deadT - 1.2) / 0.8, 0, 1);
    } else if (this.hidden) {
      alpha = 0.55;  // 가마·병풍 뒤 — 앞모습은 EscapeMode가 위에 다시 그린다
    } else if (!ghost && this.iframe > 0 && this.hurtT <= 0 && this.dashT <= 0 && !this.locked && Math.floor(this.iframe * 18) % 2 === 0) {
      alpha = 0.4;   // 무적 시간 깜빡임 (피격 애니메이션이 끝난 뒤)
    }
    ctx.globalAlpha = ghost ? 0.42 : alpha;
    A.draw(ctx, this.x, this.y, this.facing, S, ghost ? ASSETS.tint.cream : ASSETS.sheet, rot);
    if (!ghost && this.flashT > 0) {
      ctx.globalAlpha = Math.min(1, this.flashT / 0.1) * alpha;
      A.draw(ctx, this.x, this.y, this.facing, S, ASSETS.tint.white, rot);
    }
    if (!ghost && this.modeFx > 0) {
      ctx.globalAlpha = (this.modeFx / 0.35) * 0.55;
      A.draw(ctx, this.x, this.y, this.facing, S, this.mode === 'scythe' ? ASSETS.tint.red : ASSETS.tint.cream, rot);
    }
    ctx.globalAlpha = 1;
    if (ghost || this.dead) return;

    if (this.mode === 'smoke') {
      // 대통의 불씨
      const m = this.muzzle();
      const on = this.spraying || Math.sin(this.t * 5) > -0.2;
      PX.rect(ctx, m.x - 1, m.y - 1, 2, 2, on ? '#ffb040' : '#c8602a');
      if (this.spraying) PX.rect(ctx, m.x - 1 + this.facing, m.y - 2, 2, 1, '#fff0b0');
    } else if (this.glintT <= 0 && this.glintT > -0.25 && !this.atk) {
      // 낫날을 따라 흐르는 반짝임
      const p = this.bladePoint(-this.glintT / 0.25);
      if (p) {
        const X = Math.round(p.x), Y = Math.round(p.y);
        PX.rect(ctx, X - 2, Y, 5, 1, '#ffffff');
        PX.rect(ctx, X, Y - 2, 1, 5, '#ffffff');
      }
    }
  }

  renderLights(ctx) {
    if (this.dead) return;
    if (this.mode === 'smoke') {
      const m = this.muzzle();
      ctx.globalAlpha = this.spraying ? 0.55 : 0.3 + Math.sin(this.t * 5) * 0.08;
      const r = this.spraying ? 26 : 16;
      ctx.drawImage(ASSETS.glow.orange, m.x - r, m.y - r, r * 2, r * 2);
    } else {
      const b = this.bladePoint(0.5);
      if (b) {
        ctx.globalAlpha = 0.16 + (this.glintT <= 0 ? 0.25 : 0);
        ctx.drawImage(ASSETS.glow.red, b.x - 22, b.y - 22, 44, 44);
      }
    }
    ctx.globalAlpha = 1;
  }
}
