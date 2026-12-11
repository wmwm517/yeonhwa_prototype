'use strict';
// ─────────────────────────────────────────────────────────────
// 연호 — 좌클릭 낫 · 우클릭 곰방대 연막 (모드 전환 없이 둘 다 바로 쓴다)
// 그림은 스프라이트 시트(js/sprite.js)의 프레임 애니메이션이다. 게임 상태에서 애니메이션을 고르고
// (updateAnim), 판정(hurtbox · 낫 범위 · 연기)은 그림과 상관없이 게임 로직으로 처리한다
// ─────────────────────────────────────────────────────────────
const lerp2 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

class Player {
  constructor(x, y) {
    this.anim = new SpriteAnimator(ASSETS.sheet, PLAYER_SPRITE);
    this.anim.onFrame = (name, i) => this.onAnimFrame(name, i);
    this.game = null;
    this.spawn(x, y);
  }

  spawn(x, y) {
    Object.assign(this, {
      x, y, vx: 0, vy: 0, hw: 13, h: 100, facing: 1,
      onGround: true, plat: null, landed: false, leftGround: false, hitWall: 0,
      coyote: 0, jumpBuf: 0, canDouble: true, jumpCut: true, dropT: 0,
      hp: CFG.HP_MAX, iframe: 0, hurtT: 0, dead: false, deadT: 0, reviveT: 0,   // reviveT 체크포인트에서 다시 일어서는 중 (남은 시간)
      // 돌진 일격 (빛나는 적 쪽으로 좌클릭): blow 달려드는 중 { e, dir, t, dashT, link, hit, cx, fy, x1, y1 } · blowRec 마무리 자세 ·
      //   blowNext 달려드는 동안 클릭해 둔 다음 대상 (누른 순간 커서 아래 — 카메라가 따라가며 커서가 비켜나도 그 적) ·
      //   blowCands 강조할 대상들 · blowHover 그중 겨눈 적 (커서 아래, 아니면 커서 쪽)
      blow: null, blowRec: 0, blowNext: null, blowCands: [], blowHover: null,
      steam: 100, steamLocked: false, regenDelay: 0, spraying: false, emitAcc: 0, puffT: 0,   // puffT 분사를 멈추고 곰방대를 내리는 중
      dashT: 0, dashCD: 0, airDash: true, dashDir: 1, ghostT: 0,
      // 벽타기: wall 붙은 벽 쪽(±1, 0이면 안 붙음) · wallLast/wallCoyote 막 떨어진 벽 · wallLock 벽을 찬 직후 좌우 입력 무시
      //         kickT 벽을 타고 오르는 동안 몸 방향 고정 · mantle 모서리 잡고 오르는 중 { x0, y0, x, y, t, s }
      wall: 0, wallLast: 0, wallCoyote: 0, wallLock: 0, kickT: 0, slideT: 0, mantle: null,
      atk: null, comboStep: 0, comboWindow: 0,
      t: 0, landT: 0, flashT: 0, glintT: 1.2,
      hidden: false, locked: false,   // 잠입·탈출: 가마·병풍 뒤에 숨은 중 · 실패 연출 중
      fallFx: false,                  // 맵 6: 골목 틈으로 빠지는 연출을 이미 냈다
      cine: null,                     // 컷신이 대신 움직이는 중: { tx 가야 할 x, speed, face 멈춘 뒤 볼 쪽, anim 재생할 애니메이션, through · y 아래 }
      // 스테이지 문을 드나드는 중 (js/flow.js): doorLit 1 = 보통 · 0 = 문 안 어둠 속 실루엣, doorVis 보이는 정도 (0이면 그리지 않는다)
      doorLit: 1, doorVis: 1,
    });
    this.anim.play('idle', true);
  }

  hurtbox() { return { x: this.x - this.hw, y: this.y - this.h, w: this.hw * 2, h: this.h }; }

  // 카메라가 앞을 내다보는 쪽: 벽에 붙거나 벽을 타고 오르는 동안은 몸이 바깥을 봐도 벽 너머(넘어갈 쪽)를 비춘다
  get lookDir() { return this.wall || (this.kickT > 0 ? -this.facing : this.facing); }

  // 연기가 나오는 곳: 입 (player_v3 연기 모드는 갓 드림으로 얼굴을 가린 채 내뿜는다 — 곰방대 프레임(pipe)은 지금 시트에 없다)
  muzzle() {
    const f = this.anim.fr;
    return this.anim.toWorld(f.pipe || f.mouth, this.x, this.y, this.drawFacing, PLAYER_SCALE);
  }
  get pipeOut() { return !!this.anim.fr.pipe; }

  // 낫날 위의 한 점 (u: 0 뿌리 → 0.5 날의 배 → 1 날 끝). 날이 안 보이는 프레임(공격 · 연막 분사)은 null
  bladePoint(u) {
    const b = this.anim.fr.blade;
    if (!b) return null;
    const p = u < 0.5 ? lerp2(b[0], b[1], u * 2) : lerp2(b[1], b[2], (u - 0.5) * 2);
    return this.anim.toWorld(p, this.x, this.y, this.drawFacing, PLAYER_SCALE);
  }

  // ── 업데이트 ───────────────────────────────────────────
  update(dt, G) {
    const I = Input;
    this.game = G;
    this.t += dt;
    for (const k of ['iframe', 'hurtT', 'dashCD', 'coyote', 'jumpBuf', 'dropT', 'flashT', 'landT', 'wallLock', 'wallCoyote', 'kickT', 'puffT', 'blowRec', 'reviveT']) {
      if (this[k] > 0) this[k] -= dt;
    }

    this.blowCands.length = 0;
    this.blowHover = null;
    if (this.dead) {
      this.blow = null;
      this.deadT += dt;
      this.vx = U.approach(this.vx, 0, 600 * dt);
      this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
      G.level.moveBody(this, dt);
      this.anim.update(dt);
      return;
    }

    if (this.cine) { this.updateCine(dt, G); return; }

    // 다시 일어서는 중 (사망 → 체크포인트): 웅크렸다 일어서는 동안은 조작 없이 제자리
    if (this.reviveT > 0) {
      this.vx = 0;
      this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
      G.level.moveBody(this, dt);
      this.updateAnim(dt);
      return;
    }

    // 잠입·탈출: 가마·병풍 뒤에 숨은 중 · 실패 연출 중에는 제자리
    if (this.hidden || this.locked) {
      this.stopSpray();
      this.blow = null;
      this.atk = null;
      this.wall = 0;
      this.mantle = null;
      this.vx = U.approach(this.vx, 0, 2400 * dt);
      this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
      G.level.moveBody(this, dt);
      this.updateAnim(dt);
      return;
    }

    // 모서리 잡고 오르는 중에는 조작 없이 위로 → 앞으로
    if (this.mantle) { this.updateMantle(dt, G); return; }

    // 돌진 일격 중에는 조작 없이 달려들어 꿰뚫고 벤다
    if (this.blow) { this.updateBlow(dt, G); return; }

    const move = (I.down('right') ? 1 : 0) - (I.down('left') ? 1 : 0);
    // 돌진 일격의 마무리 자세는 무엇이든 하면 바로 끊긴다
    if (this.blowRec > 0 && (move || I.hit('jump') || I.hit('dash') || I.mouse.pressed || I.mouse.rpressed)) this.blowRec = 0;

    // 대시 / 회피 (Shift)
    if (I.hit('dash') && this.dashCD <= 0 && this.dashT <= 0 && this.hurtT <= 0 && (this.onGround || this.airDash)) {
      this.dashDir = move || this.facing;
      this.facing = this.dashDir;
      this.dashT = CFG.DASH_TIME;
      this.dashCD = CFG.DASH_COOLDOWN;
      this.iframe = Math.max(this.iframe, CFG.DASH_TIME + 0.06);
      if (!this.onGround) this.airDash = false;
      this.wall = 0;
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
    } else if (this.wallLock > 0) {
      // 벽을 찬 직후: 찬 방향의 속도를 그대로 (좌우 입력은 잠깐 먹지 않는다)
    } else {
      let max = CFG.RUN_SPEED;
      if (this.atk) max *= 0.2;
      else if (this.spraying) max *= 0.55;
      if (this.atk) this.vx = U.approach(this.vx, move * max, (this.onGround ? 1400 : 600) * dt);
      else this.vx = U.approach(this.vx, move * max, (this.onGround ? CFG.GROUND_ACCEL : CFG.AIR_ACCEL) * dt);
      if (move && !this.atk && !this.spraying && this.kickT <= 0) this.facing = move;
    }

    // 벽타기: 공중에서 손이 걸리는 벽 쪽을 누르고 있으면 붙는다 — 떨어지는 속도가 줄고 2단 점프·공중 대시가 되살아난다.
    // 벽 쪽 입력을 떼면 떨어진다 (WALL_COYOTE 안에는 아직 찰 수 있다)
    const wasWall = this.wall;
    this.wall = 0;
    if (!this.onGround && move && this.dashT <= 0 && this.hurtT <= 0 && !this.atk && this.wallLock <= 0 && G.level.wallAt(this, move)) this.wall = move;
    if (this.wall) {
      this.facing = -this.wall;   // 등을 벽에 대고 바깥을 본다
      if (!wasWall) {
        this.canDouble = true; this.airDash = true; this.slideT = 0; this.kickT = 0;
        if (this.vy > 0) this.vy *= 0.25;
        this.stopSpray();
        SFX.wallGrab();
        G.fx.dust(this.x + this.wall * this.hw, this.y - 64, 3, -this.wall);
      }
    } else if (wasWall) { this.wallCoyote = CFG.WALL_COYOTE; this.wallLast = wasWall; }

    // 점프 (Space) — S+Space: 발판에서 내려가기 · 벽에 붙어 있으면 벽 차기
    if (I.hit('jump')) this.jumpBuf = CFG.JUMP_BUFFER;
    if (this.jumpBuf > 0 && this.hurtT <= 0 && this.dashT <= 0) {
      if (I.down('down') && this.onGround && this.plat && this.plat.kind !== 'solid') {
        this.dropT = 0.25; this.jumpBuf = 0; this.onGround = false;
      } else if (this.onGround || this.coyote > 0) {
        this.vy = -CFG.JUMP_V; this.onGround = false; this.coyote = 0; this.jumpBuf = 0; this.jumpCut = false;
        SFX.jump();
        G.fx.dust(this.x, this.y, 5);
      } else if (this.wall || this.wallCoyote > 0) {
        this.wallJump(G, this.wall || this.wallLast, move);
      } else if (CFG.DOUBLE_JUMP && this.canDouble) {
        this.vy = -CFG.DOUBLE_JUMP_V; this.canDouble = false; this.jumpBuf = 0; this.jumpCut = false;
        if (!this.atk) this.anim.play('doubleJump', true);
        SFX.doubleJump();
        G.fx.steam(this.x, this.y - 4, 9, { ang: Math.PI / 2, smin: 30, smax: 110, rise: -10, c: '#e6dce6', a: 0.6, r1: 12 });
        G.fx.ring(this.x, this.y - 2, 4, 26, 0.25, '#e6dce6', 2);
      }
    }
    if (!I.down('jump') && this.vy < 0 && !this.jumpCut && !this.atk) { this.vy *= CFG.JUMP_CUT; this.jumpCut = true; }

    if (this.dashT <= 0) {
      let g = CFG.GRAVITY;
      if (this.atk && !this.onGround && this.vy > -60) g *= 0.32;   // 공중 베기 체공
      if (this.wall && this.vy >= 0) {
        // 벽에 붙어 천천히 미끄러진다 (붙은 직후엔 거의 멈춰 있다)
        this.vy = U.approach(this.vy, CFG.WALL_SLIDE, CFG.WALL_SLIDE_ACCEL * dt);
        this.slideT += dt;
        if (this.slideT > 0.08 && this.vy > 40) { this.slideT = 0; G.fx.dust(this.x + this.wall * this.hw, this.y - 70 + U.rand(-8, 8), 1, -this.wall); }
      } else this.vy = Math.min(this.vy + g * dt, CFG.MAX_FALL);
    }
    const vyBefore = this.vy;
    G.level.moveBody(this, dt);
    if (this.hitCeil && vyBefore < -250) { SFX.bump(); G.fx.dust(this.x, this.y - this.h + 4, 2); }   // 낮은 천장에 머리를 찧는다
    if (this.landed) {
      this.canDouble = true; this.airDash = true; this.wall = 0;
      if (vyBefore > 300) { this.landT = 0.1; SFX.land(); G.fx.dust(this.x, this.y, 6); }
    }
    if (this.leftGround && this.vy >= 0) this.coyote = CFG.COYOTE_TIME;

    // 모서리 잡기: 벽 쪽을 누른 채 윗모서리가 손에 닿으면 (발이 윗면보다 MANTLE_REACH 안쪽 아래) 자동으로 올라선다
    if (!this.onGround && move && this.dashT <= 0 && this.hurtT <= 0 && !this.atk && this.vy > -160) {
      const ledge = G.level.ledgeAt(this, move);
      if (ledge) { this.startMantle(ledge, G); this.updateAnim(dt); return; }
    }

    // 좌클릭 = 낫 3연격 (빛나는 적 쪽으로 누르면 돌진 일격) · 우클릭을 누르고 있으면 연막 분사. 모드 전환은 없다
    const canAct = this.hurtT <= 0 && this.dashT <= 0 && !this.wall;
    this.scanBlow(G);
    if (!this.tryBlow(G, canAct)) {
      this.updateScythe(dt, G, canAct);
      this.updateSmoke(dt, G, canAct);
    }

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

    // 낫날을 따라 이따금 반짝임이 흐른다
    this.glintT -= dt;
    if (this.glintT < -0.25) this.glintT = U.rand(1.3, 2.3);

    this.updateAnim(dt);
  }

  // ── 벽타기 ─────────────────────────────────────────────
  // 벽 차기: 벽 쪽(dir)을 누른 채면 같은 벽을 차고 위로(잠깐 떨어졌다가 다시 붙는다 — Space를 거듭 누르면 벽을 타고 오른다),
  // 반대쪽을 누르거나 손을 뗀 채면 벽을 멀리 찬다. 어느 쪽이든 2단 점프·공중 대시가 되살아난다
  wallJump(G, dir, move) {
    const climb = move === dir;
    this.vx = -dir * (climb ? CFG.WALL_CLIMB_VX : CFG.WALL_JUMP_VX);
    this.vy = -(climb ? CFG.WALL_CLIMB_V : CFG.WALL_JUMP_V);
    this.wallLock = climb ? CFG.WALL_CLIMB_LOCK : CFG.WALL_JUMP_LOCK;
    this.kickT = climb ? 0.4 : 0;
    this.facing = -dir;
    Object.assign(this, { wall: 0, wallLast: 0, wallCoyote: 0, jumpBuf: 0, coyote: 0, jumpCut: true, canDouble: true, airDash: true });
    if (!this.atk) this.anim.play('airJump', true);
    SFX.wallJump();
    const wx = this.x + dir * this.hw;
    G.fx.dust(wx, this.y - 30, 4, -dir);
    G.fx.steam(wx, this.y - 46, 4, { ang: dir > 0 ? Math.PI : 0, smin: 30, smax: 90, c: '#e6dce6', a: 0.45, r1: 9 });
  }

  // 모서리 잡고 오르기 (CFG.MANTLE_TIME): 먼저 윗면 높이까지 몸을 끌어올리고 → 앞으로 올라선다
  startMantle(L, G) {
    this.mantle = { s: L.s, x0: this.x, y0: this.y, x: L.x, y: L.y, t: 0 };
    this.facing = Math.sign(L.x - this.x) || this.facing;
    Object.assign(this, { wall: 0, wallCoyote: 0, vx: 0, vy: 0, jumpBuf: 0 });
    this.stopSpray();
    this.cancelCombo();
    this.anim.play('mantle', true);
    SFX.mantle();
    G.fx.dust(L.x - this.facing * 8, L.y, 3, -this.facing);
  }

  updateMantle(dt, G) {
    const m = this.mantle, up = 0.6;
    m.t += dt;
    const u = Math.min(1, m.t / CFG.MANTLE_TIME);
    if (u < up) this.y = U.lerp(m.y0, m.y, U.easeOutCubic(u / up));
    else { this.y = m.y; this.x = U.lerp(m.x0, m.x, U.easeOutCubic((u - up) / (1 - up))); }
    this.vx = 0; this.vy = 0;
    if (u >= 1) {
      this.mantle = null;
      Object.assign(this, { x: m.x, y: m.y, onGround: true, plat: m.s.plat, canDouble: true, airDash: true, landT: 0.08 });
    }
    this.updateAnim(dt);
  }

  // 컷신 (js/escape.js · js/boss.js · js/flow.js): 조작 대신 대본이 정한 자리(tx)까지 달려가 멈추고, 정한 애니메이션(anim)을 재생한다.
  //  through: 스테이지 문을 드나드는 걸음 — 맵 끝 벽(문이 난 탑) 안으로도 들어간다. 바닥 높이 y에 붙어 걷는다 (충돌 판정 없음)
  updateCine(dt, G) {
    const c = this.cine;
    this.stopSpray();
    this.blow = null;
    this.atk = null;
    this.wall = 0;
    this.mantle = null;
    const dx = c.tx == null ? 0 : c.tx - this.x;
    if (Math.abs(dx) > 1) {
      this.facing = Math.sign(dx);
      this.vx = this.facing * Math.min(c.speed || CFG.RUN_SPEED, Math.abs(dx) / dt);
    } else {
      this.vx = 0;
      if (c.face) this.facing = c.face;
    }
    if (c.through) {
      this.x += this.vx * dt;
      Object.assign(this, { y: c.y, vy: 0, onGround: true, plat: null });
    } else {
      this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
      G.level.moveBody(this, dt);
    }
    const A = this.anim;
    if (c.anim && (c.anim !== 'walk' || Math.abs(this.vx) > 20)) A.play(c.anim);
    else A.play(Math.abs(this.vx) > 20 ? 'run' : 'idle');
    A.update(dt);
  }

  // ── 애니메이션 상태 ─────────────────────────────────────
  // 게임 상태 → 그림 상태. 다른 애니메이션이 되면 SpriteAnimator가 프레임을 0으로 되돌린다.
  // 공격(attack1~3)·피격(hurt)·2단 점프(doubleJump)·벽 차기(airJump)·죽음(death)·다시 일어섬(respawn)은 시작하는 곳에서 바로 재생한다
  updateAnim(dt) {
    const A = this.anim;
    let name;
    if (this.reviveT > 0) name = 'respawn';
    else if (this.hurtT > 0) name = 'hurt';
    else if (this.hidden) name = 'crouch';
    else if (this.mantle) name = 'mantle';
    else if (this.dashT > 0) name = 'dash';
    else if (this.blow) name = 'blow';
    else if (this.atk) name = 'attack' + this.atk.step;
    else if (this.spraying) name = 'smoke';
    else if (this.blowRec > 0 && this.onGround) name = 'blowEnd';   // 돌진 일격 마무리 (무엇이든 하면 끊긴다)
    // 벽에 붙어 있거나 벽을 차고 오르는 중: 오를 때는 손발을 번갈아 뻗고, 멈추거나 미끄러질 때는 한 프레임
    else if (!this.onGround && (this.wall || this.kickT > 0)) name = this.vy < -40 ? 'wallClimb' : 'wallSlide';
    else if (!this.onGround) {
      // 땅에서 막 뛰었을 때만 도약 프레임부터, 공중에서 다시 오를 때(벽 차기·공중 베기 뒤)는 상승 프레임부터.
      // 2단 점프의 공중제비는 내려오기 시작해도 끝까지 돈다 (다 돌면 오르는 동안은 마지막 프레임, 내려오면 fall)
      if (A.name === 'doubleJump' && (!A.done || this.vy < 0)) name = 'doubleJump';
      else if (this.vy >= 0) name = 'fall';
      else name = A.name === 'jump' || A.name === 'idle' || A.name === 'run' || A.name === 'land' ? 'jump' : 'airJump';
    } else if (this.landT > 0 && Math.abs(this.vx) < 100) name = 'land';
    else if (this.puffT > 0 && Math.abs(this.vx) <= 20) name = 'smokeEnd';   // 분사를 멈춘 뒤 곰방대를 내리고 낫을 든다
    else name = Math.abs(this.vx) > 20 ? 'run' : 'idle';
    A.play(name);
    A.update(dt);
  }

  // 프레임이 바뀔 때: 달리기 발먼지(발을 딛는 두 프레임) · 낫이 핵심 부품에 닿는 순간 (맵 4 컷신, 내려찍기의 4번째 프레임)
  onAnimFrame(name, i) {
    if (!this.game) return;
    if (name === 'run' && (i === 1 || i === 5)) this.game.fx.dust(this.x - this.facing * 10, this.y, 1, -this.facing);
    if (name === 'hack' && i === 3 && this.game.mode) this.game.mode.onHackStrike();
  }

  // ── 낫 (좌클릭 · C-20~23) ──────────────────────────────
  updateScythe(dt, G, canAct) {
    const I = Input;
    if (this.atk) {
      const a = this.atk, A = a.A;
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
      if (I.mouse.pressed && canAct) {
        this.startAttack(this.comboWindow > 0 ? this.comboStep + 1 : 1, G);
      }
    }
  }

  // atk.A: 이번 베기의 수치 (game.js playerAttack · boss.js 염주 쳐내기가 읽는다)
  startAttack(step, G) {
    const A = ATTACKS[step];
    this.stopSpray(); this.puffT = 0;   // 분사하다가도 좌클릭하면 곧바로 벤다
    this.atk = { step, A, t: 0, hits: new Set(), queued: false, fx: false };
    this.comboStep = step;
    this.comboWindow = 0;
    this.facing = G.mouseWorld.x >= this.x ? 1 : -1;
    this.vx = this.facing * A.lunge * (this.onGround ? 1 : 0.6);
    if (step === 3) { this.vy = Math.min(this.vy, -230); this.jumpCut = true; }
    else if (!this.onGround && this.vy > 0) this.vy *= 0.3;
    // 타마다 자기 다섯 프레임(1타 가로 베기 · 2타 내려찍기 · 3타 올려 베고 뛰어올라 휘두르기)을 그 타의 공격 시간에 맞춰 한 번
    const name = 'attack' + Math.min(step, 3);
    this.anim.play(name, true, PLAYER_SPRITE.anims[name].frames.length / A.dur);
    SFX.slash(step, this.facing);
  }

  cancelCombo() { this.atk = null; this.comboStep = 0; this.comboWindow = 0; }

  // ── 연막 (우클릭을 누르고 있는 동안 · C-10, Y-10~11) ───
  // 베는 중에는 분사하지 않는다 (벤 뒤에도 누르고 있으면 이어서 분사한다)
  updateSmoke(dt, G, canAct) {
    const I = Input;
    if (I.mouse.rpressed && canAct && !this.atk && this.steamLocked) {
      SFX.sputter();
      G.hud.onSteamDry();
      const m = this.muzzle();
      G.fx.steam(m.x, m.y, 3, { c: '#8a7a80', a: 0.5, r1: 6, smin: 10, smax: 40 });
    }
    if (I.mouse.rdown && canAct && !this.atk && !this.steamLocked && this.steam > 0) {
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

  // ── 돌진 일격 (빛나는 적 쪽으로 좌클릭) ────────────────
  // 대상(G.blowOpen: 연막에 혼란 · 떨어진 매)이 CFG.BLOW_RANGE · BLOW_DY 안 · 화면 안에 있고 담장이 가리지 않으며
  // 달려드는 길이 트여 있으면(blowPath) 강조(blowCands).
  // 그중 blowHover(좌클릭하면 달려들 적): 커서가 몸 위(BLOW_HOVER_PAD 넉넉하게)에 있는 적이 먼저, 없으면 연호 가슴에서
  // 커서 쪽으로 BLOW_AIM_CONE 안에 든 적 가운데 방향이 가장 맞는 적 (비슷하면 가까운 적) — 몸을 정확히 겨누지 않아도 된다.
  // (ox, oy): 거리를 재는 자리 — 달려드는 동안은 꿰뚫고 설 자리에서 잰다 (다음 대상을 미리 고를 수 있게)
  scanBlow(G, skip = null, ox = this.x, oy = this.y) {
    this.blowCands.length = 0;
    this.blowHover = null;
    if (!G.enemies) return;
    const m = G.mouseWorld, pad = CFG.BLOW_HOVER_PAD, ax = m.x - ox, ay = m.y - (oy - 56), aim = Math.hypot(ax, ay);
    const vx0 = G.cam.x, vy0 = G.cam.y;
    let bd = Infinity, over = null, bs = Infinity, toward = null;
    for (const e of G.enemies) {
      if (e === skip || !G.blowOpen(e)) continue;
      const hb = e.hurtbox(), cx = hb.x + hb.w / 2, cy = hb.y + hb.h / 2;
      if (Math.abs(cx - ox) > CFG.BLOW_RANGE || Math.abs(hb.y + hb.h - oy) > CFG.BLOW_DY) continue;
      if (hb.x + hb.w < vx0 || hb.x > vx0 + CFG.VIEW_W || hb.y + hb.h < vy0 || hb.y > vy0 + CFG.VIEW_H) continue;   // 화면 밖(몸이 하나도 안 보이는) 적에게는 달려들지 않는다
      if (G.level.blocksSight(ox, oy - 50, cx, cy)) continue;
      if (!this.blowPath(G.level, ox, oy, cx - (cx >= ox ? 1 : -1) * 34, hb.y + hb.h)) continue;
      this.blowCands.push(e);
      if (m.x >= hb.x - pad && m.x <= hb.x + hb.w + pad && m.y >= hb.y - pad && m.y <= hb.y + hb.h + pad) {
        const d = Math.hypot(m.x - cx, m.y - cy);
        if (d < bd) { bd = d; over = e; }
        continue;
      }
      if (aim < 6) continue;
      const ex = cx - ox, ey = cy - (oy - 56), diff = Math.abs(Math.atan2(ax * ey - ay * ex, ax * ex + ay * ey));
      if (diff > CFG.BLOW_AIM_CONE) continue;
      const s = diff + Math.hypot(ex, ey) / 1500;
      if (s < bs) { bs = s; toward = e; }
    }
    this.blowHover = over || toward;
  }

  // 달려드는 길(발 → 적 앞, 곧은 선을 10px마다)에 몸이 덩어리에 끼는 데가 없는가 — 층 사이 바닥 · 담장 · 지붕 몸채를
  // 뚫고 오르내리지 못한다 (담장 위 면은 내려가며 뚫을 수 없는 바닥이라 이것으로 함께 막힌다)
  blowPath(L, ox, oy, tx, ty) {
    const n = Math.max(2, Math.ceil(Math.hypot(tx - ox, ty - oy) / 10));
    for (let i = 1; i <= n; i++) if (!L.fits(ox + ((tx - ox) * i) / n, oy + ((ty - oy) * i) / n, this.hw, this.h)) return false;
    return true;
  }

  // 좌클릭한 순간 겨눈 대상(blowHover)이 있으면 달려든다 (증기가 바닥나 있어도 된다 · 베는 중이어도 콤보를 끊고 달려든다).
  // 달려드는 동안 다음 대상을 클릭해 두었으면(blowNext) 아직 벨 수 있는 한 곧바로 그 적에게 → true
  tryBlow(G, canAct) {
    if (!canAct) return false;
    if (this.blowNext) {
      const next = this.blowNext;
      this.blowNext = null;
      if (this.blowCands.includes(next)) { this.startBlow(next, G); return true; }
    }
    if (Input.mouse.pressed && this.blowHover) { this.startBlow(this.blowHover, G); return true; }
    return false;
  }

  // 준비(BLOW_WIND) → 달려듦(거리 / BLOW_SPEED) → 꿰뚫어 베기(BLOW_STRIKE, 첫머리에 벤다) → 마무리(BLOW_RECOVER, 아무 입력이나 끊는다)
  startBlow(e, G) {
    const hb = e.hurtbox(), cx = hb.x + hb.w / 2, dir = cx >= this.x ? 1 : -1;
    const dashT = Math.max(CFG.BLOW_DASH_MIN, Math.max(0, Math.hypot(cx - this.x, hb.y + hb.h - this.y) - 34) / CFG.BLOW_SPEED);   // 한 층 위아래도 같은 빠르기로
    this.blow = { e, dir, t: 0, dashT, link: G.smokeOpened(e), hit: false, cx, fy: hb.y + hb.h, x1: cx, y1: hb.y + hb.h, ghostT: 0 };
    this.facing = dir;
    this.stopSpray(); this.puffT = 0;
    this.cancelCombo();
    Object.assign(this, { blowRec: 0, blowNext: null, wall: 0, vx: 0, vy: 0, jumpBuf: 0 });
    this.iframe = Math.max(this.iframe, CFG.BLOW_WIND + dashT + CFG.BLOW_STRIKE + 0.12);
    this.anim.play('blow', true);
    G.fx.dust(this.x, this.y, 4, -dir);
    G.fx.steam(this.x - dir * 6, this.y - 40, 7, { c: '#e6dcec', a: 0.55, smin: 20, smax: 80, r1: 14 });
    SFX.blow();
    if (G.stats) G.stats.blows++;
  }

  updateBlow(dt, G) {
    const b = this.blow, e = b.e, A = this.anim;
    b.t += dt;
    if (b.hit) this.scanBlow(G, e, b.x1, b.y1);
    else this.scanBlow(G, e, b.cx + b.dir * CFG.BLOW_THROUGH, b.fy);   // 다음 대상은 달려드는 동안에도 강조한다 — 그쪽으로 클릭해 두면 베자마자 다음 돌진 (連鎖 잇기)
    if (Input.mouse.pressed && this.blowHover) this.blowNext = this.blowHover;
    const W = CFG.BLOW_WIND, D = W + b.dashT, S = D + CFG.BLOW_STRIKE;
    let frame = 0, tx = this.x, ty = this.y, left = 0;
    if (b.t < D && b.t >= W) {
      // 달려듦: 적 앞(몸 가운데에서 34px)까지. 적이 움직이면 따라간다
      frame = 1;
      if (!e.dead && !e.removed) { const hb = e.hurtbox(); b.cx = hb.x + hb.w / 2; b.fy = hb.y + hb.h; }
      tx = b.cx - b.dir * 34; ty = b.fy; left = D - b.t;
      b.ghostT -= dt;
      if (b.ghostT <= 0) {
        b.ghostT = 0.018;
        G.fx.ghost(A.snapshot(b.link ? ASSETS.tint.violet : ASSETS.tint.red), this.x, this.y, this.facing, 0.5, 0.2);
        G.fx.steam(this.x - b.dir * 10, this.y - 50 + U.rand(-16, 16), 1, { ang: b.dir > 0 ? Math.PI : 0, smin: 20, smax: 60, c: '#e6dcec', a: 0.4, r1: 12 });
      }
    } else if (b.t >= D && b.t < S) {
      frame = b.t < D + CFG.BLOW_STRIKE / 2 ? 2 : 3;   // 낫을 휘둘러 → 크게 휘돌린다
      if (!b.hit) { b.hit = true; this.blowStrike(G); }
      tx = b.x1; ty = b.y1; left = S - b.t;
    } else if (b.t >= S) { this.endBlow(G); this.updateAnim(dt); return; }
    if (left > 0) {
      this.vx = (tx - this.x) / Math.max(left, dt);
      this.vy = (ty - this.y) / Math.max(left, dt);
      if (ty > this.y + 4) this.dropT = Math.max(this.dropT, 0.05);   // 아래 적에게: 발판을 뚫고 내려간다
    } else { this.vx = 0; this.vy = 0; }
    G.level.moveBody(this, dt);
    if (A.name !== 'blow') A.play('blow', true);
    A.frame = frame; A.time = 0; A.done = false;
  }

  // 적 앞에 닿았다: 벤다 → 꿰뚫고 설 자리를 정한다 (몸 가운데에서 BLOW_THROUGH 너머. 디딜 곳이 없거나 담장 속이면 적 쪽으로 당긴다)
  blowStrike(G) {
    const b = this.blow, e = b.e, L = G.level;
    const floor = L.surfaceBelow(b.cx, b.fy - 6).y;
    b.y1 = b.fy; b.x1 = b.cx + b.dir * CFG.BLOW_THROUGH;
    if (Math.abs(floor - b.fy) < 24) {
      b.y1 = floor;
      b.x1 = this.x;
      const [lo, hi] = L.arena(b.cx);   // 닫힌 관문 너머에는 서지 않는다
      for (let d = CFG.BLOW_THROUGH; d >= -34; d -= 6) {
        const x = b.cx + b.dir * d;
        if (x < lo + this.hw || x > hi - this.hw) continue;
        if (L.supported(x, floor) && L.fits(x, floor, this.hw, this.h)) { b.x1 = x; break; }
      }
    }
    if (!e.dead && !e.removed) G.hitEnemy(e, 1, this, Object.assign({}, BLOW_ATTACK, { link: b.link }));
    G.fx.speedLines(b.cx, b.fy - 56, 12, 40, 220, 0.2);
    G.fx.steam(b.cx, b.fy - 56, 8, { c: b.link ? '#e2d0ff' : '#ffd8d0', a: 0.6, smin: 60, smax: 180, r1: 16 });
  }

  endBlow(G) {
    this.blow = null;
    this.vx = 0; this.vy = 0;
    this.blowRec = CFG.BLOW_RECOVER;
    this.anim.play('blowEnd', true);
    G.fx.dust(this.x, this.y, 3, this.facing);
  }

  stopSpray() {
    if (this.spraying) { this.spraying = false; SFX.sprayStop(); this.puffT = 0.25; }
    this.emitAcc = 0;
  }

  // 연막 連鎖로 적을 쓰러뜨리면 증기가 돌아온다 (CFG.CHAIN_STEAM) — 바닥난 상태여도 다시 쓸 만큼 차면 곧바로 풀린다
  gainSteam(n, G) {
    this.steam = Math.min(100, this.steam + n);
    if (this.steamLocked && this.steam >= CFG.STEAM_REUSE) { this.steamLocked = false; SFX.steamReady(); }
    G.hud.onSteamReady();
  }

  // ── 피격 (Y-02) ────────────────────────────────────────
  // 즉시 피격 애니메이션으로 (공격·분사 중이어도 끊는다). CFG.HURT_LOCK 동안 조작 제한, 무적은 CFG.IFRAME
  // src: 공격한 쪽 (병사 · 매 · 보스의 공격. 불 · 증기 · 충격파는 없다) — 지금은 쓰지 않는다
  takeDamage(amount, fromX, G, kind = 'hit', src = null) {
    if (this.dead || this.cine) return false;   // 컷신 동안은 다치지 않는다
    if (this.iframe > 0) return false;
    this.blow = null; this.blowRec = 0; this.blowNext = null;
    if (!G.god) this.hp = Math.max(0, this.hp - amount);
    this.iframe = CFG.IFRAME;
    this.hurtT = CFG.HURT_LOCK;
    this.flashT = 0.12;
    const dir = this.x >= fromX ? 1 : -1;
    this.vx = dir * 260;
    if (this.onGround) this.vy = -210;
    this.jumpCut = true;
    this.wall = 0; this.wallLock = 0; this.kickT = 0; this.mantle = null;   // 벽·모서리에서 떨어진다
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
    G.fx.pulse(0.012, 0);
    SFX.hurt(amount, kind);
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
    this.anim.play('death', true);
    SFX.die();
    G.onPlayerDeath();
  }

  // ── 그리기 ─────────────────────────────────────────────
  // 벽타기 그림(wall)은 벽을 보고 그려져 있다 — 몸은 벽을 등지지만(facing = -wall) 그림은 벽 쪽으로 돌린다
  get drawFacing() {
    const n = this.anim.name;
    return n === 'wallSlide' || n === 'wallClimb' ? -this.facing : this.facing;
  }

  // 프레임 한 장을 기준점(몸 중심 · 발바닥)에 맞춰 PLAYER_SCALE(1)로. 왼쪽을 볼 때는 scale(-1, 1)
  // ghost = 연막 속에서 비치는 실루엣
  render(ctx, ghost = false) {
    const A = this.anim, S = PLAYER_SCALE, F = this.drawFacing;
    if (this.doorVis <= 0.01 || (ghost && this.doorVis < 1)) return;   // 스테이지 문 안 (js/flow.js)
    let alpha = 1;
    if (this.dead) {
      alpha = 1;   // 쓰러진 몸은 그대로 — 화면은 HUD의 사망 장막(비네트)이 어둡게 덮는다
    } else if (this.hidden) {
      alpha = 0.55;  // 가마·병풍 뒤 — 앞모습은 EscapeMode가 위에 다시 그린다
    } else if (!ghost && this.iframe > 0 && this.hurtT <= 0 && this.dashT <= 0 && !this.locked && !this.cine && this.reviveT <= 0 && Math.floor(this.iframe * 18) % 2 === 0) {
      alpha = 0.4;   // 무적 시간 깜빡임 (피격 애니메이션이 끝난 뒤)
    }
    alpha *= this.doorVis;
    ctx.globalAlpha = ghost ? 0.42 : alpha;
    A.draw(ctx, this.x, this.y, F, S, ghost ? ASSETS.tint.cream : ASSETS.sheet);
    if (!ghost && this.doorLit < 1) {   // 문 안 어둠으로 들어갈수록 실루엣이 된다
      ctx.globalAlpha = alpha * (1 - this.doorLit);
      A.draw(ctx, this.x, this.y, F, S, ASSETS.tint.shade);
    }
    if (!ghost && this.flashT > 0) {
      ctx.globalAlpha = Math.min(1, this.flashT / 0.1) * alpha;
      A.draw(ctx, this.x, this.y, F, S, ASSETS.tint.white);
    }
    ctx.globalAlpha = 1;
    if (ghost || this.dead || this.doorLit < 0.5) return;

    if (this.pipeOut) {
      // 대통의 불씨 (곰방대를 문 프레임에서만)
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
    if (this.dead || this.doorLit < 0.5) return;
    if (this.pipeOut) {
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
