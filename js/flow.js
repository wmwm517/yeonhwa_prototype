'use strict';
// ─────────────────────────────────────────────────────────────
// 게임 흐름: 처음 실행 → 맵 1 입장 컷신 → 플레이 → 출구 문 → 퇴장 컷신 → 먹빛 화면 전환 → 다음 맵 입장 컷신 …
//
// G.state (game.js가 들고 있다) — 상태마다 받는 입력 · 다음 상태
//   menu    메인 화면 · 스테이지 선택 · 소리 설정 (G.menu.screen 'main' | 'select' | 'sound'). 뒤에는 맵 1 입구가 멈춰 있고 연호는 없다.
//           마우스 · ↑↓←→ · Enter → 게임 시작 / 스테이지 고르기 → 화면 전환 → enter
//   enter   입장 컷신: 입구 문이 열리고 연호가 걸어 들어와 제자리에 선다 → play. 조작 · Esc를 받지 않는다
//   play    보통 플레이. Esc/P → paused · 쓰러짐 → dead · 열린 출구 문에 닿으면 → exit
//   paused  ESC 메뉴 (조작 안내 · 계속하기 · 소리 설정 · 메인 화면으로). 세계가 통째로 멈춘다. Esc/P · 계속하기 → play
//           (소리 설정이 열려 있으면 Esc는 ESC 메뉴로 돌아간다 — G.pauseSub)
//   dead    사망 장막 → 체크포인트에서 다시 일어선다 (game.js respawn) → play
//   exit    퇴장 컷신: 연호가 열린 출구 문 안으로 걸어 나가고 문이 닫힌다 → 화면 전환
//   trans   온통 검은 화면 (G.wipe hold): 이때 다음 맵을 처음 상태로 불러온다 → enter (마지막 맵 다음은 menu)
// G.wipe: 오른쪽에서 왼쪽으로 붓질하듯 쓸고 지나가는 검은 화면 전환 { phase 'cover' → 'hold' → 'reveal', t, then }.
//   도는 동안은 다른 전환 · 일시정지 · 메뉴 입력을 받지 않는다 (같은 전환이 두 번 일어나지 않게)
// 문 (StageDoor): 맵 데이터 doors.entry · doors.exit. 출구 문은 그 맵의 클리어 조건을 채우면 열린다 —
//   맵 1~3 · 6: 적을 모두 쓰러뜨리면 (checkExit) · 맵 4: 핵을 부숴 탈출이 시작되면 · 맵 5: 말라카이가 쓰러진 뒤 (각 모드가 openExit)
// ─────────────────────────────────────────────────────────────

// 스테이지 입구 · 출구 문: 정면을 보는 두 짝 여닫이. 맵 데이터 { x1, x2, h, y, dir, style, face, reach, fadeW }
//  x1..x2 · y-h..y: 문짝 자리 (월드 좌표, y = 문턱)
//  dir: 입구 — 문에서 걸어 나오는 쪽 · 출구 — 문으로 걸어 들어가는 쪽.  face: 입장 뒤 돌아볼 쪽 (없으면 맵 진행 방향)
//  reach: 출구 — 열린 문 앞 여기까지 오면 퇴장 컷신 (없으면 문짝에서 30px 앞)
//  style  palace: 맵이 구워 둔 궁궐 문짝을 잘라 여닫는다 (닫혀 있는 동안은 구운 그림 그대로) — 맵 1~3 · 5
//         iron:   증기탑 쇠벽에 난 쇠문 (문틀 · 표시등까지 여기서 그린다) — 맵 4 입구 · 맵 6
//         grand:  맵 4 정문 (구운 그림은 활짝 열린 문) — 닫혀 있는 동안 큰 문짝 둘이 문 밖 달빛 길을 가린다
class StageDoor {
  constructor(d, role) {
    Object.assign(this, { style: 'palace', fadeW: 42, face: 0 }, d);
    this.role = role;
    this.top = this.y - this.h;
    this.cx = (this.x1 + this.x2) / 2;
    this.dur = this.style === 'grand' ? 1.1 : CFG.DOOR_OPEN;
    if (this.reach == null) this.reach = this.dir > 0 ? this.x1 - 30 : this.x2 + 30;
    this.p = 0;    // 열린 정도 (시간에 고르게) 0 닫힘 · 1 열림
    this.to = 0;   // 향하는 쪽
  }
  get o() { return U.smooth01(this.p); }
  get isOpen() { return this.to === 1; }               // 열리는 중이거나 열려 있다
  get shut() { return this.to === 0 && this.p === 0; } // 완전히 닫혔다
  open(now) { this.to = 1; if (now) this.p = 1; }
  close(now) { this.to = 0; if (now) this.p = 0; }
  // 이번 프레임에 쾅 닫혔으면 true
  update(dt) {
    const was = this.p;
    this.p = U.approach(this.p, this.to, dt / this.dur);
    return was > 0 && this.p === 0;
  }
  // 이 x에 선 연호가 문 안 어둠에 얼마나 잠겼나 — vis 보이는 정도 · lit 밝기 (문 가운데에서 0, 가운데서 fadeW 떨어지면 1)
  fade(x) {
    const d = Math.abs(x - this.cx) / this.fadeW;
    return { vis: U.smooth01(U.clamp(d / 0.45, 0, 1)), lit: U.smooth01(U.clamp((d - 0.4) / 0.6, 0, 1)) };
  }
  reached(P) {
    return P.onGround && Math.abs(P.y - this.y) < 30 && (this.dir > 0 ? P.x >= this.reach : P.x <= this.reach);
  }
  near(P, r) { return Math.abs(P.y - this.y) < 60 && Math.abs(P.x - this.cx) < r + (this.x2 - this.x1) / 2; }
  onScreen(cam) {
    return this.x2 > cam.x - 40 && this.x1 < cam.x + CFG.VIEW_W + 40 && this.y > cam.y - 20 && this.top < cam.y + CFG.VIEW_H + 20;
  }

  // ctx는 월드 좌표 (game.js render: 구운 월드 바로 위, 배우들 뒤)
  draw(ctx, L, t) {
    const S = this.style, o = this.o;
    if (S === 'iron') this.drawIronFrame(ctx, t);
    if (S === 'palace' && this.p === 0) return;   // 닫혀 있다: 맵이 구운 문짝 그대로
    if (S === 'grand' && this.p === 1) return;    // 활짝 열렸다: 구운 그림 (열린 문짝 · 문 밖 풍경) 그대로
    const { x1, x2, top, y } = this, w = x2 - x1, h = y - top, hw = w / 2;
    // 문 안: 들어오는 문은 어두운 통로, 나가는 문은 밖에서 새어 드는 빛 (맵 4 정문은 구운 문 밖 풍경이 비친다)
    if (o > 0 && S !== 'grand') {
      const g = ctx.createLinearGradient(0, top, 0, y);
      const C = this.role === 'exit' ? ['#1a0c10', '#5e3020', '#d8964e'] : ['#040208', '#0c060e', '#22141a'];
      g.addColorStop(0, C[0]); g.addColorStop(0.55, C[1]); g.addColorStop(1, C[2]);
      ctx.fillStyle = g;
      ctx.fillRect(x1, top, w, h);
    }
    // 문짝 둘: 양옆 경첩 쪽으로 돌아 들어가며 좁아지고 (cos), 돌수록 어두워진다
    const lw = Math.max(1, Math.round(hw * Math.cos(o * 1.33)));
    for (const side of [-1, 1]) {
      const dx = side < 0 ? x1 : x2 - lw;
      if (S === 'palace') ctx.drawImage(L.world, side < 0 ? x1 : x1 + hw, top, hw, h, dx, top, lw, h);
      else this.drawLeaf(ctx, dx, top, lw, h, side, hw);
      if (o > 0) { ctx.fillStyle = `rgba(6,3,8,${(0.62 * o).toFixed(3)})`; ctx.fillRect(dx, top, lw, h); }
    }
  }

  // 그린 문짝 (쇠문 · 맵 4 정문): 판 · 띠 · 징 · (쇠문) 손잡이. w = 지금 보이는 폭, hw = 닫혔을 때 폭
  drawLeaf(ctx, x, top, w, h, side, hw) {
    const iron = this.style === 'iron';
    const C = iron ? { body: '#2a2434', hi: '#4a4258', lo: '#120e18', rib: '#3a3248', stud: '#7a6e8c' }
      : { body: '#5a1814', hi: '#7a2a20', lo: '#2a0a08', rib: '#481410', stud: '#c9a04a' };
    PX.rect(ctx, x, top, w, h, C.body);
    PX.rect(ctx, side < 0 ? x : x + w - Math.min(2, w), top, Math.min(2, w), h, C.hi);   // 경첩 쪽 모서리
    if (w > 3) PX.rect(ctx, side < 0 ? x + w - 1 : x, top, 1, h, C.lo);                 // 두 짝이 맞닿는 틈
    const step = iron ? 26 : 16, n = Math.max(1, Math.round(3 * w / hw));
    for (let yy = top + 10; yy < top + h - 6; yy += step) {
      PX.rect(ctx, x, yy, w, 2, C.rib);
      if (w > 7) for (let i = 0; i < n; i++) PX.rect(ctx, x + Math.round(((i + 0.5) / n) * w) - 1, yy + (iron ? 6 : 5), 2, 2, C.stud);
    }
    if (iron && w > 10) {   // 손잡이 (두 짝이 맞닿는 쪽)
      const hx = side < 0 ? x + w - 7 : x + 5, hy = Math.round(top + h * 0.52);
      PX.rect(ctx, hx, hy - 7, 2, 14, '#9a7448');
      PX.rect(ctx, hx - 1, hy - 1, 4, 2, '#c9a04a');
    }
  }

  // 쇠문 문틀: 쇠벽을 판 그늘 · 리벳 박힌 문설주 · 인방 · 위의 표시등 (닫혀 있으면 붉게, 열리면 금빛)
  drawIronFrame(ctx, t) {
    const { x1, x2, top, y } = this, w = x2 - x1, cx = Math.round(this.cx);
    PX.rect(ctx, x1 - 8, top - 12, w + 16, y - top + 12, '#0c0a12');
    PX.rect(ctx, x1 - 6, top - 10, 5, y - top + 10, '#3a3248');
    PX.rect(ctx, x2 + 1, top - 10, 5, y - top + 10, '#3a3248');
    PX.rect(ctx, x1 - 6, top - 10, 1, y - top + 10, '#5a5068');
    PX.rect(ctx, x1 - 6, top - 10, w + 12, 6, '#4a4258');
    PX.rect(ctx, x1 - 6, top - 10, w + 12, 1, '#6a6078');
    for (let yy = top + 2; yy < y - 4; yy += 14) { PX.rect(ctx, x1 - 4, yy, 2, 2, '#7a6e8c'); PX.rect(ctx, x2 + 3, yy, 2, 2, '#7a6e8c'); }
    PX.rect(ctx, x1 - 8, y - 4, w + 16, 4, '#2a2434');   // 문턱
    PX.rect(ctx, x1 - 8, y - 4, w + 16, 1, '#5a5068');
    PX.rect(ctx, cx - 5, top - 24, 10, 10, '#16121e');
    PX.rect(ctx, cx - 4, top - 23, 8, 8, this.p > 0 ? '#ffd070' : Math.sin(t * 2.4) > 0 ? '#c8302a' : '#7a1a16');
    PX.rect(ctx, cx - 3, top - 22, 2, 2, this.p > 0 ? '#fff4d0' : '#ff8070');
  }

  // 가산 합성 (game.js render의 빛 레이어): 열린 출구 문에서 새는 빛 · 쇠문 표시등
  drawLight(ctx, t) {
    const o = this.o, GL = ASSETS.glow;
    if (this.style === 'iron') {
      ctx.globalAlpha = this.p > 0 ? 0.5 : 0.22 + 0.12 * Math.sin(t * 2.4);
      ctx.drawImage(this.p > 0 ? GL.orange : GL.red, this.cx - 22, this.top - 41, 44, 44);
    }
    if (this.role !== 'exit' || o <= 0.02) return;
    const glow = this.style === 'grand' ? GL.white : GL.orange, f = 0.9 + 0.1 * Math.sin(t * 3);
    ctx.globalAlpha = (this.style === 'grand' ? 0.22 : 0.5) * o * f;
    ctx.drawImage(glow, this.cx - 90, this.y - this.h * 0.5 - 90, 180, 180);
    ctx.globalAlpha = 0.35 * o * f;
    ctx.drawImage(glow, this.cx - 70, this.y - 60, 140, 100);   // 문턱 앞에 번진 빛
  }
}

Object.assign(G, {
  scene: null,        // 입장 · 퇴장 컷신 { kind 'enter' | 'exit', phase, t, … }
  wipe: null,         // 화면 전환 (위 머리말)
  flowK: 0,           // 입장 · 퇴장 컷신 시네마틱 바 0..1 (HUD)
  doors: { entry: null, exit: null },
  menu: { screen: 'main', sel: 0, hover: -1, card: 0 },
  pauseSel: 0, pauseHover: -1,
  pauseSub: null,     // ESC 메뉴 안의 소리 설정 { sel, hover, drag } (닫혀 있으면 null)

  // resetAll이 부른다: 이 맵의 문을 처음 상태(닫힘)로
  makeDoors() {
    const D = this.map.doors || {};
    this.doors = { entry: D.entry ? new StageDoor(D.entry, 'entry') : null, exit: D.exit ? new StageDoor(D.exit, 'exit') : null };
  },
  doorList() { return [this.doors.entry, this.doors.exit].filter(Boolean); },

  // ── 처음 실행 ──────────────────────────────────────────
  // 메인 화면 없이 곧바로 맵 1 (주소에 ?map=N이 있으면 그 맵) 입장 컷신 — 검은 화면에서 걷히며 시작한다
  boot(i) {
    this.wipe = { phase: 'hold', t: 0, then: null };
    this.enterStage(i);
  },

  // ── 화면 전환 (먹빛 붓질: 오른쪽 → 왼쪽) ───────────────
  // then: 화면이 다 덮였을 때 (검은 화면 아래에서) 할 일. 이미 전환 중이면 무시한다
  startWipe(then) {
    if (this.wipe) return false;
    this.wipe = { phase: 'cover', t: 0, then };
    this.player.stopSpray();
    SFX.wipe();
    return true;
  },
  // 실제 시간으로 흐른다 (슬로모션 · 히트스톱과 무관)
  updateWipe(dt) {
    const w = this.wipe;
    if (!w) return;
    w.t += dt;
    if (w.phase === 'cover' && w.t >= CFG.WIPE_TIME) {
      Object.assign(w, { phase: 'hold', t: 0 });
      this.state = 'trans';
      const f = w.then;
      w.then = null;
      if (f) f.call(this);   // 맵을 새로 불러오는 동안 화면은 검다 (처음 여는 맵은 1초 남짓 걸린다)
      Input.consume();
    } else if (w.phase === 'hold' && w.t >= CFG.WIPE_HOLD) Object.assign(w, { phase: 'reveal', t: 0 });
    else if (w.phase === 'reveal' && w.t >= CFG.WIPE_TIME) this.wipe = null;
  },

  // ── 스테이지 ───────────────────────────────────────────
  // 메인 화면 · 스테이지 선택 · 다음 스테이지 · 숫자 키가 모두 이 길로 들어온다
  goToStage(i) { return this.startWipe(() => this.enterStage(i)); },

  // (검은 화면 아래에서) 맵 i를 처음 상태로 불러오고 입장 컷신을 준비한다 — 연호는 입구 문 안 어둠 속에
  enterStage(i) {
    this.loadMap(i);   // resetAll: 적 · 관문 · 문 · 횃불 · 연기 · 불길 · 통계 · 맵 모드 · 컷신이 모두 처음으로
    this.hud.clearMessages();
    const P = this.player, D = this.doors.entry;
    this.state = 'enter';
    this.flowK = 1;
    this.graceT = 99;   // 컷신 동안은 들키지 않는다 (다치지도 않는다 — player.hurt)
    if (!D) { this.scene = { kind: 'enter', phase: 'done', t: 0 }; return; }
    this.scene = { kind: 'enter', phase: 'wait', t: 0, tx: P.x, face: D.face || this.map.dir || 1 };
    Object.assign(P, { x: D.cx, y: D.y, vx: 0, vy: 0, onGround: true, facing: D.dir, doorVis: 0, doorLit: 0 });
    P.cine = { tx: D.cx, through: true, y: D.y, anim: 'idle' };   // 문이 열릴 때까지 문 안 어둠 속에 서 있다 (조작 없음)
    P.anim.play('idle', true);
    this.snapCamera();
  },

  // 입장 컷신이 끝났다 → 보통 플레이. (시험 · ?autostart: 컷신을 건너뛰고 곧바로 — 연호를 제자리에 세운다)
  start() {
    SFX.init();
    const P = this.player, S = this.scene;
    if (S && S.kind === 'enter' && S.tx != null && Math.abs(P.x - S.tx) > 1) {
      const cp = this.map.checkpoints[0];
      Object.assign(P, { x: S.tx, y: this.cpY(cp), vx: 0, vy: 0, onGround: true, facing: S.face });
      this.snapCamera();
    }
    if (this.wipe && this.wipe.phase !== 'cover') this.wipe = null;
    Object.assign(P, { cine: null, doorVis: 1, doorLit: 1, vx: 0 });
    if (this.doors.entry) this.doors.entry.close(true);
    this.scene = null;
    this.state = 'play';
    this.graceT = 0.6;
    this.hud.showBanner(this.map.name, this.map.sub, 2.6);
    this.hud.setTip(this.mode ? this.mode.startTip : '좌클릭 낫 3연격 · 우클릭을 누르고 있으면 연막 분사', this.mode ? 8 : 6);
    Input.consume();
  },

  // game.js update 끝에서 (enter · exit 상태)
  updateScene(dt) {
    const S = this.scene;
    if (!S) return;
    if (S.kind === 'enter') this.updateEnter(S, dt);
    else this.updateLeave(S, dt);
  },

  // 입장: 검은 띠가 걷힌다 → 문이 열린다 → 연호가 어둠 속에서 걸어 나와 제자리에 선다 → 문이 닫힌다 → 플레이
  updateEnter(S, dt) {
    const P = this.player, D = this.doors.entry;
    if (!D || S.phase === 'done') { this.start(); return; }
    if (this.wipe) return;   // 검은 띠가 다 걷힐 때까지 (맵 양 끝 문은 띠가 마지막에 지나간다)
    S.t += dt;
    if (S.phase === 'wait' && S.t > 0.15) {
      D.open();
      SFX.doorOpen();
      Object.assign(S, { phase: 'open', t: 0 });
    } else if (S.phase === 'open' && D.p > 0.55) {
      Object.assign(P.cine, { tx: S.tx, speed: CFG.DOOR_WALK, anim: 'walk' });
      Object.assign(S, { phase: 'walk', t: 0 });
    } else if (S.phase === 'walk' && Math.abs(P.x - S.tx) <= 1) {
      P.cine.face = S.face;   // 멈춰 서서 갈 쪽 (맵 4는 증기기관 쪽)을 본다
      D.close();
      Object.assign(S, { phase: 'close', t: 0 });
    } else if (S.phase === 'close' && D.shut && S.t > 0.2) this.start();
    const f = D.fade(P.x);
    P.doorVis = f.vis; P.doorLit = f.lit;
  },

  // ── 출구 ───────────────────────────────────────────────
  // play 중 매 프레임 (game.js update): 클리어 조건을 채우면 문이 열리고, 열린 문 앞에 닿으면 퇴장 컷신
  checkExit(dt) {
    const D = this.doors.exit, P = this.player;
    if (!D || P.dead) return;
    if (!D.isOpen) {
      if (this.mode) return;   // 맵 4 · 5는 모드가 연다 (openExit)
      const left = this.aliveCount();
      if (left === 0) { this.clearT += dt; if (this.clearT > 0.5) this.openExit(); }   // 마지막 관문과 함께 열린다
      else {
        this.clearT = 0;
        if (D.near(P, 70)) this.tipOnce('goalLocked', `남은 적 ${left} — 모두 쓰러뜨려야 이 문을 나설 수 있다`, 4);
      }
      return;
    }
    if (D.reached(P) && P.hurtT <= 0 && !P.blow) this.beginExit();
  },

  // 출구 문이 열린다 (맵 4 · 5는 모드가 부른다). 화면에 보이면 삐걱 소리 · 김
  openExit() {
    const D = this.doors.exit;
    if (!D || D.isOpen) return;
    D.open();
    if (!this.mode) SFX.stageClear();   // 맵 1~3 · 6: 마지막 병사를 쓰러뜨려 클리어 (맵 4 · 5는 모드가 낸다)
    if (D.onScreen(this.cam)) {
      SFX.doorOpen();
      this.fx.dust(D.cx, D.y, 8);
    }
  },

  // 열린 출구 문에 닿았다 → 퇴장 컷신 (한 번만: play에서만 들어오고 곧바로 exit가 된다)
  beginExit() {
    if (this.state !== 'play' || this.scene || this.wipe) return;
    const P = this.player, D = this.doors.exit;
    if (this.mode && this.mode.onExit) this.mode.onExit();   // 맵 4: 탈출 기록 · 해시계 멈춤
    P.stopSpray();
    P.cancelCombo();
    Object.assign(P, { blow: null, blowNext: null, blowRec: 0, dashT: 0, wall: 0, mantle: null, hidden: false, vx: 0, vy: 0, y: D.y, onGround: true });
    P.cine = { tx: D.cx, speed: CFG.DOOR_WALK, through: true, y: D.y, anim: 'walk' };
    this.state = 'exit';
    this.scene = { kind: 'exit', phase: 'walk', t: 0 };
    this.graceT = 99;
    Input.consume();
  },

  // 퇴장: 문 안으로 걸어 들어가 어둠(빛) 속에 잠긴다 → 문이 닫힌다 → 다 닫히는 순간 검은 띠가 오른쪽에서 쓸고 들어온다
  updateLeave(S, dt) {
    const P = this.player, D = this.doors.exit;
    S.t += dt;
    if (S.phase === 'walk' && Math.abs(P.x - D.cx) <= 1) Object.assign(S, { phase: 'inside', t: 0 });
    else if (S.phase === 'inside' && S.t > 0.12) { D.close(); SFX.creak(); Object.assign(S, { phase: 'close', t: 0 }); }
    else if (S.phase === 'close' && D.shut) {
      S.phase = 'out';
      this.startWipe(() => this.nextStage());
    }
    const f = D.fade(P.x);
    P.doorVis = f.vis; P.doorLit = f.lit;
  },

  // 문이 쾅 닫혔다 (game.js update가 문마다 확인)
  doorSlam(D) {
    if (!D.onScreen(this.cam)) return;
    SFX.doorShut();
    this.fx.dust(D.cx, D.y, 6);
    this.addShake(0.12);
  },

  // 다음 맵 (마지막 맵을 나서면 메인 화면)
  nextStage() {
    const n = this.mapIndex + 1;
    if (n < MAPS.length) this.enterStage(n);
    else this.enterMenu();
  },

  // ── 메인 화면 · 스테이지 선택 ──────────────────────────
  toMenu() { return this.startWipe(() => this.enterMenu()); },
  // (검은 화면 아래에서) 뒤 배경을 맵 1 입구 (처음 상태)로 — 연호는 아직 문 밖이라 보이지 않는다
  enterMenu() {
    this.loadMap(0);
    this.hud.clearMessages();
    Object.assign(this.player, { cine: null, doorVis: 0 });
    this.state = 'menu';
    this.scene = null;
    this.graceT = 99;
    this.menu = { screen: 'main', sel: 0, hover: -1, card: 0 };
  },

  // 메뉴 항목 고르기 (메인 화면 · 스테이지 선택 · ESC 메뉴 공통): 마우스는 다른 항목으로 옮겨 갈 때만 고른다
  // (마우스가 가만히 있는 동안 키보드로 고른 것을 덮어쓰지 않도록). 반환: 마우스 아래 항목 (없으면 -1)
  menuHover(items, st, key) {
    const hov = this.hud.itemAt(items, Input.mouse.sx, Input.mouse.sy);
    if (hov !== st[key]) {
      st[key] = hov;
      return { hov, moved: true };
    }
    return { hov, moved: false };
  },

  handleMenu() {
    if (this.menu.screen === 'sound') {
      this.handleSound(this.menu, () => { this.menu = { screen: 'main', sel: 2, hover: -1, card: 0 }; SFX.select(); });
      return;
    }
    const I = Input, M = this.menu, items = this.hud.menuItems(this);
    const { hov, moved } = this.menuHover(items, M, 'hover');
    const pick = (i) => { if (i !== M.sel) { M.sel = i; SFX.select(); } };
    if (moved && hov >= 0) pick(hov);
    const up = I.key('ArrowUp') || I.key('KeyW'), down = I.key('ArrowDown') || I.key('KeyS');
    const left = I.key('ArrowLeft') || I.key('KeyA'), right = I.key('ArrowRight') || I.key('KeyD');
    if (M.screen === 'main') {
      if (up || left) pick((M.sel + items.length - 1) % items.length);
      if (down || right) pick((M.sel + 1) % items.length);
    } else {
      // 스테이지 카드 0..n-1 · 돌아가기 n.  ← → 카드 · ↓ 돌아가기 · ↑ 카드로 · 숫자 키 바로 입장 · Esc 돌아가기
      const n = MAPS.length;
      if (M.sel < n) M.card = M.sel;
      if (left) pick(M.sel >= n ? n - 1 : (M.sel + n - 1) % n);
      if (right) pick(M.sel >= n ? 0 : (M.sel + 1) % n);
      if (down) pick(n);
      if (up && M.sel >= n) pick(M.card);
      const mk = this.mapKey();
      if (mk >= 0) { this.menuPick(items[mk]); return; }
      if (I.hit('pause') || I.key('Backspace')) { this.menuPick({ id: 'back' }); return; }
    }
    const click = I.mouse.pressed && hov >= 0;
    if (click || I.key('Enter') || I.key('NumpadEnter') || I.key('Space')) this.menuPick(items[click ? hov : M.sel]);
  },

  menuPick(it) {
    if (!it) return;
    SFX.init();
    if (it.id === 'start') { SFX.menuOk(); this.goToStage(0); }
    else if (it.id === 'select') { this.menu = { screen: 'select', sel: 0, hover: -1, card: 0 }; SFX.select(); }
    else if (it.id === 'back') { this.menu = { screen: 'main', sel: 1, hover: -1, card: 0 }; SFX.select(); }
    else if (it.id === 'sound') { this.menu = { screen: 'sound', sel: 0, hover: -1, drag: -1 }; SFX.menuOk(); }
    else if (it.id === 'stage') { SFX.menuOk(); this.goToStage(it.i); }
    Input.consume();
  },

  // ── ESC 메뉴 ───────────────────────────────────────────
  // 보통 플레이 중에만 열린다 (입장 · 퇴장 컷신 · 맵 4 · 5 컷신 · 화면 전환 · 사망 장막 중에는 열리지 않는다)
  pause() {
    if (this.state !== 'play' || this.wipe || (this.mode && this.mode.cine)) return;
    this.state = 'paused';
    this.pauseSel = 0;
    this.pauseSub = null;
    this.pauseHover = this.hud.itemAt(this.hud.pauseItems(), Input.mouse.sx, Input.mouse.sy);
    this.player.stopSpray();
    SFX.menuOpen();
    Input.consume();
  },
  resume() {
    this.state = 'play';
    this.pauseSub = null;
    SFX.menuClose();
    Input.consume();
  },
  handlePause() {
    if (this.pauseSub) { this.handleSound(this.pauseSub, () => { this.pauseSub = null; SFX.select(); }); return; }
    const I = Input, items = this.hud.pauseItems();
    if (I.hit('pause')) { this.resume(); return; }
    const { hov, moved } = this.menuHover(items, this, 'pauseHover');
    const pick = (i) => { if (i !== this.pauseSel) { this.pauseSel = i; SFX.select(); } };
    if (moved && hov >= 0) pick(hov);
    if (I.key('ArrowLeft') || I.key('KeyA') || I.key('ArrowUp') || I.key('KeyW')) pick((this.pauseSel + items.length - 1) % items.length);
    if (I.key('ArrowRight') || I.key('KeyD') || I.key('ArrowDown') || I.key('KeyS')) pick((this.pauseSel + 1) % items.length);
    const click = I.mouse.pressed && hov >= 0;
    if (!(click || I.key('Enter') || I.key('NumpadEnter') || I.key('Space'))) return;
    const it = items[click ? hov : this.pauseSel];
    if (it.id === 'resume') this.resume();
    else if (it.id === 'sound') { this.pauseSub = { sel: 0, hover: -1, drag: -1 }; SFX.menuOk(); Input.consume(); }
    else if (it.id === 'main') { SFX.menuOk(); this.toMenu(); Input.consume(); }
  },

  // ── 소리 설정 (메인 화면 · ESC 메뉴 공통) ───────────────
  // ↑↓ 고르기 · ←→ 5%씩 · 막대를 눌러 끌기 · Esc / Backspace / 돌아가기. 바꾼 값은 바로 들리고 저장된다 (SFX.setVol)
  handleSound(S, back) {
    const I = Input, items = this.hud.soundItems();
    const { hov, moved } = this.menuHover(items, S, 'hover');
    const pick = (i) => { if (i !== S.sel) { S.sel = i; SFX.select(); } };
    if (moved && hov >= 0 && S.drag < 0) pick(hov);
    if (I.key('ArrowUp') || I.key('KeyW')) pick((S.sel + items.length - 1) % items.length);
    if (I.key('ArrowDown') || I.key('KeyS')) pick((S.sel + 1) % items.length);
    const it = items[S.sel];
    const set = (key, v) => {
      const old = SFX.settings[key];
      SFX.setVol(key, v);
      if (Math.round(old * 20) !== Math.round(SFX.settings[key] * 20)) SFX.slider(SFX.settings[key]);   // 5%마다 '틱'
    };
    if (it.id === 'vol') {
      const d = I.key('ArrowLeft') || I.key('KeyA') ? -0.05 : I.key('ArrowRight') || I.key('KeyD') ? 0.05 : 0;
      if (d) set(it.key, Math.round((SFX.settings[it.key] + d) * 20) / 20);
    }
    if (I.mouse.pressed && hov >= 0 && items[hov].id === 'vol') { S.drag = hov; S.sel = hov; }
    if (S.drag >= 0) {
      const d = items[S.drag];
      if (!I.mouse.down) S.drag = -1;
      else set(d.key, U.clamp((I.mouse.sx - d.tx) / d.tw, 0, 1));
    }
    if (I.hit('pause') || I.key('Backspace')) { back(); Input.consume(); return; }
    const click = I.mouse.pressed && hov >= 0 && items[hov].id === 'soundBack';
    if (click || (it.id === 'soundBack' && (I.key('Enter') || I.key('NumpadEnter') || I.key('Space')))) { back(); Input.consume(); }
  },
});
