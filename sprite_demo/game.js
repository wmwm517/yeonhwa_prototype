'use strict';
// ─────────────────────────────────────────────────────────────
// 「연화」 스프라이트 시트 예제 — 바닥 발판 위의 연호
//  시트  ../asset/reaper_platformer_sprite_sheet_idle_hit_final.png
//        512×384 · 프레임 64×64 · 8열 × 6행 · 투명 배경
//  구조  InputManager(키보드·마우스·터치) → Player(상태 머신) → SpriteAnimator(프레임 재생·그리기)
//  좌표  세계 1단위 = 스프라이트 1픽셀. 저해상도 버퍼에 그린 뒤 정수 배율로 화면에 확대한다
// ─────────────────────────────────────────────────────────────

// ── 스프라이트 시트 정의 ─────────────────────────────────────
const SHEET = {
  src: '../asset/reaper_platformer_sprite_sheet_idle_hit_final.png',
  width: 512, height: 384,
  frameW: 64, frameH: 64,
  ax: 31,   // 몸 중심 x (프레임 좌표) — 좌우 반전의 축
  // row: 시트의 행 · cols: 재생할 열(왼쪽 → 오른쪽) · fps: 초당 프레임 · loop: 반복 여부
  // baseY: 발바닥 바로 아래 줄(프레임 좌표). 행마다 캐릭터가 그려진 높이가 1~3px씩 달라서
  //        이 값에 맞춰 그려야 어느 애니메이션이든 발이 같은 지면 기준선에 선다
  // oy:    프레임별 세로 보정(아래로 +px). 원본 달리기 프레임은 디딘 발이 1~2px씩 떠 있어 맞춘다
  anims: {
    idle:   { row: 4, cols: [0, 1, 2, 3],             fps: 9,  loop: true,  baseY: 59 },
    // 0열은 웅크린 출발 자세 → 달리기를 시작할 때 한 번 보이고, 반복은 1~7열. 2열은 두 발이 뜬 보폭이라 그대로 둔다
    run:    { row: 0, cols: [0, 1, 2, 3, 4, 5, 6, 7], fps: 11, loop: true,  loopFrom: 1, baseY: 58, oy: [1, 1, 0, 0, 0, 0, 2, 0] },
    // 점프 행: 0~2열 = 도약·상승, 3열 = 낙하. 공중 프레임은 다리를 접어 그렸으므로 도약 프레임의 기준선을 쓴다
    jump:   { row: 2, cols: [0, 1, 2],                fps: 10, loop: false, baseY: 56 },
    fall:   { row: 2, cols: [3],                      fps: 10, loop: false, baseY: 56 },
    attack: { row: 1, cols: [0, 1, 2, 3, 4, 5],       fps: 14, loop: false, baseY: 56 },
    smoke:  { row: 3, cols: [0, 1, 2, 3, 4, 5],       fps: 9,  loop: false, baseY: 58 },
    hurt:   { row: 5, cols: [0, 1, 2, 3],             fps: 11, loop: false, baseY: 59 },
  },
  // 원본 시트에서 칸 경계를 넘어 이웃 칸으로 번진 픽셀 [row, col, x, y, w, h] (좌표는 0부터).
  // 64×64로 정확히 자르면 이 조각이 다른 프레임에 티끌로 보이므로, 불러온 직후 한 번 지운다
  bleed: [
    [1, 4, 0, 35, 1, 1],     // (1행 3열) 공격 칼끝 → 1행 4열 칸 왼쪽
    [1, 2, 18, 63, 3, 1],    // (2행 2열) 점프 낫자루 → 1행 2열 칸 맨 아래
    [2, 3, 44, 62, 13, 2],   // (3행 3열) 흡연 연기 → 2행 3열 칸 맨 아래
  ],
};

// ── 튜닝 값 (거리 = 스프라이트 픽셀, 시간 = 초) ─────────────
const TUNE = {
  run: 150, accel: 1400, airAccel: 900,
  gravity: 900, maxFall: 520, jumpV: 370, jumpCut: 0.45,   // 최고 높이 ≈ 76px (캐릭터 키 ≈ 57px)
  coyote: 0.08, buffer: 0.12,
  hurtKnockX: 110, hurtKnockY: 140,
  invuln: 0.75,   // 피격 후 짧은 무적. 조작 제한은 피격 애니메이션 길이(4프레임 ÷ 11fps ≈ 0.36초)
  lunge: 70,      // 공격 판정 순간 앞으로 내딛는 속도
};
const HITBOX = { w: 18, h: 46 };   // 충돌 판정 상자 — 화면 표시용 스프라이트(64×64)와 따로 둔다
// 공격 판정: 3번째 프레임(0부터 2)에서 한 번. 상자는 발 기준, 오른쪽을 볼 때의 위치
const ATTACK = { strikeFrame: 2, box: { x: 4, y: -44, w: 30, h: 44 } };
// 연기: 흡연 애니메이션 3~5번째 프레임(0부터 2~4)에서 피어오른다. bowl = 곰방대 대통 위치(프레임 좌표)
const SMOKE = { frames: [2, 3, 4], bowl: [52, 17] };

// ── 도우미 ───────────────────────────────────────────────────
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const approach = (v, t, d) => (v < t ? Math.min(v + d, t) : Math.max(v - d, t));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  return [c, x];
}

// 안티앨리어싱 없는 픽셀 원
function pxCircle(ctx, cx, cy, r) {
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
  if (r < 1) { ctx.fillRect(cx, cy, 1, 1); return; }
  for (let dy = -r; dy <= r; dy++) {
    const hw = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy + r * 0.6)));
    ctx.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1);
  }
}

// 스캔라인 다각형 채우기 (경계가 흐려지지 않는다)
function pxPoly(ctx, pts) {
  let minY = Infinity, maxY = -Infinity;
  for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  const xs = [];
  for (let y = Math.floor(minY); y < Math.ceil(maxY); y++) {
    const sy = y + 0.5;
    xs.length = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) xs.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.round(xs[k]), x1 = Math.round(xs[k + 1]);
      if (x1 > x0) ctx.fillRect(x0, y, x1 - x0, 1);
    }
  }
}

// 결정적 난수 (배경을 창 크기가 바뀌어도 같은 모양으로)
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─────────────────────────────────────────────────────────────
// InputManager — 키보드 · 마우스 · 터치 버튼을 같은 '행동'으로 모은다
//  down(행동): 누르고 있는가 · hit(행동): 이번 프레임에 새로 눌렸는가 · axis(): -1 / 0 / 1
// ─────────────────────────────────────────────────────────────
const KEYMAP = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['KeyW', 'Space', 'ArrowUp'],
  attack: ['KeyJ'],          // 기본은 좌클릭. 마우스가 없을 때의 대체 키
  smoke: ['KeyK'],           // 기본은 우클릭
  debug: ['Backquote', 'F3'],
  slow: ['KeyT'],
  hurtTest: ['KeyH'],
  enemy: ['KeyE'],
  reset: ['KeyR'],
};

class InputManager {
  constructor(canvas, touchRoot) {
    this.sources = new Map();   // 행동 → 그 행동을 누르고 있는 입력원(키 코드 · 마우스 버튼 · 손가락)
    this.pressed = new Set();   // 이번 프레임에 새로 눌린 행동
    this.byCode = new Map();
    for (const [action, codes] of Object.entries(KEYMAP)) {
      for (const code of codes) {
        if (!this.byCode.has(code)) this.byCode.set(code, []);
        this.byCode.get(code).push(action);
      }
    }

    // 키보드: 물리 키(e.code) 기준이라 한/영 입력 상태와 상관없다
    window.addEventListener('keydown', (e) => {
      const actions = this.byCode.get(e.code);
      if (!actions) return;
      e.preventDefault();
      if (e.repeat) return;
      for (const a of actions) this.set(a, e.code, true);
    });
    window.addEventListener('keyup', (e) => {
      const actions = this.byCode.get(e.code);
      if (actions) for (const a of actions) this.set(a, e.code, false);
    });

    // 마우스: 좌클릭 = 낫 공격, 우클릭 = 곰방대 흡연. buttons 비트를 보므로 두 버튼을 함께 눌러도 맞게 처리된다
    const syncMouse = (e, canPress) => {
      if (e.pointerType !== 'mouse') return;
      this.set('attack', 'mouse-left', (e.buttons & 1) !== 0, canPress);
      this.set('smoke', 'mouse-right', (e.buttons & 2) !== 0, canPress);
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      e.preventDefault();
      syncMouse(e, true);
    });
    window.addEventListener('pointermove', (e) => syncMouse(e, e.target === canvas));
    window.addEventListener('pointerup', (e) => syncMouse(e, false));
    window.addEventListener('contextmenu', (e) => e.preventDefault());   // 우클릭 메뉴 차단

    // 터치 버튼: 손가락마다 따로 추적 → 이동하면서 점프·공격을 함께 누를 수 있다
    if (touchRoot) {
      for (const btn of touchRoot.querySelectorAll('[data-action]')) {
        const action = btn.dataset.action;
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          if (btn.setPointerCapture) btn.setPointerCapture(e.pointerId);
          this.set(action, 'touch-' + e.pointerId, true);
          btn.classList.add('on');
        });
        const up = (e) => {
          this.set(action, 'touch-' + e.pointerId, false);
          btn.classList.remove('on');
        };
        btn.addEventListener('pointerup', up);
        btn.addEventListener('pointercancel', up);
        btn.addEventListener('lostpointercapture', up);
      }
    }

    window.addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.clear(); });
  }

  set(action, source, on, canPress = true) {
    let held = this.sources.get(action);
    if (!held) this.sources.set(action, (held = new Set()));
    if (on) {
      if (held.has(source) || !canPress) return;
      if (held.size === 0) this.pressed.add(action);
      held.add(source);
    } else {
      held.delete(source);
    }
  }

  down(action) {
    const held = this.sources.get(action);
    return !!held && held.size > 0;
  }
  hit(action) { return this.pressed.has(action); }
  axis() { return (this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0); }
  endFrame() { this.pressed.clear(); }
  clear() {
    this.sources.clear();
    this.pressed.clear();
    for (const b of document.querySelectorAll('#touch button.on')) b.classList.remove('on');
  }
}

// ─────────────────────────────────────────────────────────────
// SpriteAnimator — 시트 한 장에서 애니메이션을 재생하고 한 프레임씩 그린다
//  · 지금 애니메이션(이름)과 현재 프레임을 따로 들고 있다
//  · play()로 다른 애니메이션이 되면 프레임을 0으로 되돌린다
//  · update(dt)는 실제 경과 시간으로 프레임을 넘긴다 (fps는 애니메이션마다)
//  · 그릴 때는 소스 사각형(64×64)만 잘라 정수 배율로 그린다
// ─────────────────────────────────────────────────────────────
class SpriteAnimator {
  constructor(image, sheet) {
    this.image = image;
    this.sheet = sheet;
    this.name = '';
    this.anim = null;
    this.frame = 0;       // 애니메이션 안에서 몇 번째 프레임인가 (0부터)
    this.time = 0;        // 현재 프레임에 머문 시간
    this.done = false;    // 한 번 재생 애니메이션이 끝났는가
    this.onFrame = null;  // (이름, 프레임) — 프레임이 바뀔 때마다 (판정·이펙트 타이밍용)
    [this.tint, this.tintCtx] = makeCanvas(sheet.frameW, sheet.frameH);
  }

  play(name, restart = false) {
    if (name === this.name && !restart) return;
    const anim = this.sheet.anims[name];
    if (!anim) throw new Error('없는 애니메이션: ' + name);
    this.name = name;
    this.anim = anim;
    this.frame = 0;
    this.time = 0;
    this.done = false;
    if (this.onFrame) this.onFrame(name, 0);
  }

  update(dt) {
    if (!this.anim || this.done) return;
    const a = this.anim, step = 1 / a.fps;
    this.time += dt;
    while (this.time >= step) {
      this.time -= step;
      if (this.frame < a.cols.length - 1) this.frame++;
      else if (a.loop) this.frame = a.loopFrom || 0;
      else { this.done = true; this.time = 0; return; }   // 마지막 프레임에서 멈춘다 (반복하지 않음)
      if (this.onFrame) this.onFrame(this.name, this.frame);
    }
  }

  get count() { return this.anim ? this.anim.cols.length : 0; }
  get col() { return this.anim.cols[this.frame]; }
  get row() { return this.anim.row; }

  // 시트에서 잘라 올 사각형 — 언제나 64×64
  get source() {
    const S = this.sheet;
    return { x: this.col * S.frameW, y: this.anim.row * S.frameH, w: S.frameW, h: S.frameH };
  }

  // 발 기준점에서 프레임 왼쪽 위까지의 세로 거리 (프레임별 보정 포함)
  get top() { return this.anim.baseY - (this.anim.oy ? this.anim.oy[this.frame] : 0); }

  // 화면 표시용 스프라이트 사각형 (x, y = 발 기준점)
  bounds(x, y, facing = 1, scale = 1) {
    const S = this.sheet, ax = this.anim.ax ?? S.ax;
    const left = facing > 0 ? ax : S.frameW - ax;
    return { x: Math.round(x) - left * scale, y: Math.round(y) - this.top * scale, w: S.frameW * scale, h: S.frameH * scale };
  }

  // (x, y) = 발 기준점. facing이 -1이면 scale(-1, 1)로 좌우 반전. scale은 정수 배율만
  draw(ctx, x, y, facing = 1, scale = 1) {
    const s = this.source;
    this.blit(ctx, this.image, s.x, s.y, x, y, facing, scale);
  }

  // 같은 프레임을 한 가지 색 실루엣으로 (피격 플래시). 픽셀을 읽지 않으므로 file://에서도 동작한다
  drawTinted(ctx, x, y, facing, scale, color, alpha) {
    const s = this.source, t = this.tintCtx;
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, s.w, s.h);
    t.drawImage(this.image, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
    t.globalCompositeOperation = 'source-atop';
    t.fillStyle = color;
    t.fillRect(0, 0, s.w, s.h);
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * alpha;
    this.blit(ctx, this.tint, 0, 0, x, y, facing, scale);
    ctx.globalAlpha = prev;
  }

  blit(ctx, img, sx, sy, x, y, facing, scale) {
    const S = this.sheet, ax = this.anim.ax ?? S.ax;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (facing < 0) ctx.scale(-1, 1);
    ctx.drawImage(img, sx, sy, S.frameW, S.frameH, -ax * scale, -this.top * scale, S.frameW * scale, S.frameH * scale);
    ctx.restore();
  }
}

// ─────────────────────────────────────────────────────────────
// Player — 상태 머신: idle · run · jump · fall · attack · smoke · hurt
//  · attack · smoke · hurt 는 끝날 때까지 다른 행동으로 끊기지 않는다 (좌우 방향 전환만 허용)
//  · hurt 는 어느 상태에서든 즉시 끊고 들어온다
//  · 충돌 판정(hitbox)과 공격 판정(attackBox)은 스프라이트 그림과 상관없는 게임 로직이다
// ─────────────────────────────────────────────────────────────
class Player {
  constructor(image, game) {
    this.game = game;
    this.hw = HITBOX.w / 2;
    this.anim = new SpriteAnimator(image, SHEET);
    this.anim.onFrame = (name, i) => this.onAnimFrame(name, i);
  }

  reset(x, y) {
    Object.assign(this, {
      x, y, vx: 0, vy: 0, facing: 1, onGround: true, landed: false,
      coyote: 0, jumpBuf: 0, attackBuf: 0, smokeBuf: 0, jumpCut: true,
      invuln: 0, flash: 0, glow: 0,
      state: '', prevState: '', stateTime: 0,
      struck: false, attackChecks: 0, attackHits: 0,
    });
    this.setState('idle');
  }

  get hitbox() { return { x: this.x - this.hw, y: this.y - HITBOX.h, w: HITBOX.w, h: HITBOX.h }; }
  get attackBox() {
    const b = ATTACK.box;
    return { x: this.facing > 0 ? this.x + b.x : this.x - b.x - b.w, y: this.y + b.y, w: b.w, h: b.h };
  }
  get busy() { return this.state === 'attack' || this.state === 'smoke' || this.state === 'hurt'; }

  setState(next) {
    if (next === this.state) return;
    this.prevState = this.state;
    this.state = next;
    this.stateTime = 0;
    if (next === 'attack') { this.struck = false; this.attackChecks = 0; this.attackHits = 0; }
    this.anim.play(next);   // 상태가 바뀌면 프레임 0부터 (애니메이션 이름 = 상태 이름)
  }

  // 입력은 매 프레임 받아 둔다 (히트스톱 중에 누른 것도 잃지 않게)
  readInput(input) {
    if (input.hit('jump')) this.jumpBuf = TUNE.buffer;
    if (input.hit('attack')) this.attackBuf = TUNE.buffer;
    if (input.hit('smoke')) this.smokeBuf = TUNE.buffer;
  }

  // 적에게 피해를 입었다 → 즉시 hurt (공격·흡연 중이어도 끊는다)
  hurt(fromX) {
    if (this.invuln > 0) return false;
    const dir = this.x >= fromX ? 1 : -1;   // 밀려나는 방향
    this.facing = -dir;                      // 때린 쪽을 본다
    this.vx = dir * TUNE.hurtKnockX;
    if (this.onGround) { this.vy = -TUNE.hurtKnockY; this.onGround = false; }
    this.invuln = TUNE.invuln;
    this.flash = 0.12;
    this.glow = 0.35;
    this.jumpBuf = this.attackBuf = this.smokeBuf = 0;
    const prev = this.state;
    this.state = '';                         // 이미 hurt여도 첫 프레임부터 다시
    this.setState('hurt');
    this.prevState = prev;
    this.game.fx.ring(this.x, this.y - 28);
    this.game.fx.sparks(this.x, this.y - 30, -dir, 10, ['#ffffff', '#ffb0a0', '#ff4a4a']);
    this.game.shake(0.3);
    return true;
  }

  // 애니메이션 프레임이 바뀔 때: 공격 판정 · 연기 · 발먼지
  onAnimFrame(name, i) {
    const G = this.game;
    if (name === 'attack' && i === ATTACK.strikeFrame && !this.struck) {
      this.struck = true;                    // 공격 애니메이션 동안 판정은 한 번만
      if (this.onGround) this.vx = this.facing * TUNE.lunge;
      G.fx.slash(this.x, this.y, this.facing);
      G.resolveAttack(this);
    } else if (name === 'smoke' && SMOKE.frames.includes(i)) {
      const a = SHEET.anims.smoke;
      const bx = this.x + (SMOKE.bowl[0] - SHEET.ax) * this.facing;
      const by = this.y - (a.baseY - SMOKE.bowl[1]);
      G.fx.smoke(bx, by, this.facing, i === 3 ? 6 : 3);
    } else if (name === 'run' && (i === 1 || i === 5)) {
      G.fx.dust(this.x - this.facing * 5, this.y, 2, -this.facing);
    }
  }

  update(dt, input, world) {
    this.stateTime += dt;
    for (const k of ['invuln', 'flash', 'glow', 'coyote', 'jumpBuf', 'attackBuf', 'smokeBuf']) {
      if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    }
    const axis = input.axis();

    if (this.state === 'hurt') {
      // 조작 불가. 넉백만 줄어든다
      this.vx = approach(this.vx, 0, 420 * dt);
    } else if (this.state === 'attack' || this.state === 'smoke') {
      // 끊기지 않는 행동: 좌우 방향 전환만 허용 (공격은 판정 순간 전까지)
      if (axis && (this.state === 'smoke' || !this.struck)) this.facing = axis;
      this.vx = approach(this.vx, 0, (this.onGround ? 900 : 150) * dt);
    } else {
      // 자유 상태 (idle · run · jump · fall)
      this.vx = approach(this.vx, axis * TUNE.run, (this.onGround ? TUNE.accel : TUNE.airAccel) * dt);
      if (axis) this.facing = axis;
      if (this.attackBuf > 0) {
        this.attackBuf = 0;
        this.setState('attack');
      } else if (this.smokeBuf > 0) {
        this.smokeBuf = 0;
        this.setState('smoke');
      } else if (this.jumpBuf > 0 && (this.onGround || this.coyote > 0)) {
        this.jumpBuf = 0;
        this.coyote = 0;
        this.vy = -TUNE.jumpV;
        this.onGround = false;
        this.jumpCut = false;
        this.game.fx.dust(this.x, this.y, 4, 0);
        this.setState('jump');
      }
    }

    // 물리. 점프 키를 일찍 떼면 낮게 뛴다
    if (this.state === 'jump' && !this.jumpCut && this.vy < 0 && !input.down('jump')) {
      this.vy *= TUNE.jumpCut;
      this.jumpCut = true;
    }
    this.vy = Math.min(this.vy + TUNE.gravity * dt, TUNE.maxFall);
    const wasGround = this.onGround, fallSpeed = this.vy;
    world.moveBody(this, dt);
    if (wasGround && !this.onGround && this.vy >= 0) this.coyote = TUNE.coyote;
    if (this.landed && fallSpeed > 220) this.game.fx.dust(this.x, this.y, 5, 0);

    // 끝난 행동 → 지상이면 idle, 공중이면 fall
    if (this.busy && this.anim.done) this.setState(this.onGround ? 'idle' : 'fall');

    // 자유 상태의 전환
    if (!this.busy) {
      if (this.onGround) this.setState(axis ? 'run' : 'idle');                     // 착지·이동 → run / 멈춤 → idle
      else if (this.state === 'jump') { if (this.vy >= 0) this.setState('fall'); }  // 상승 속도가 0 이하 → fall
      else if (this.state !== 'fall') this.setState(this.vy < 0 ? 'jump' : 'fall'); // 발판에서 걸어 나감 등
    }

    this.anim.update(dt);
  }

  draw(ctx, t) {
    // 무적 시간 깜빡임 (피격 애니메이션이 끝난 뒤)
    const blink = this.invuln > 0 && this.state !== 'hurt' && Math.floor(t * 18) % 2 === 0;
    ctx.globalAlpha = blink ? 0.35 : 1;
    this.anim.draw(ctx, this.x, this.y, this.facing);
    ctx.globalAlpha = 1;
    // 피격 플래시 ①: 흰 실루엣이 번쩍
    if (this.flash > 0) this.anim.drawTinted(ctx, this.x, this.y, this.facing, 1, '#ffffff', Math.min(1, this.flash / 0.08));
    // 피격 플래시 ②: 캐릭터 주변을 붉게 물들이는 빛 (더하기 합성)
    if (this.glow > 0) {
      const k = this.glow / 0.35, cx = Math.round(this.x), cy = Math.round(this.y - 28);
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 30 + (1 - k) * 12);
      g.addColorStop(0, `rgba(255, 60, 50, ${0.85 * k})`);
      g.addColorStop(0.55, `rgba(255, 40, 40, ${0.35 * k})`);
      g.addColorStop(1, 'rgba(255, 40, 40, 0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(cx - 48, cy - 48, 96, 96);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}

// ─────────────────────────────────────────────────────────────
// 시험용 적: 증기 순찰 기계. 닿으면 연호가 피격되고, 낫에 세 번 맞으면 부서졌다가 다시 나온다
// ─────────────────────────────────────────────────────────────
class Bot {
  constructor(game) {
    this.game = game;
    this.enabled = true;
    this.hw = 10;
    this.minX = 0; this.maxX = 0; this.y = 0;
  }
  place(minX, maxX, y) { this.minX = minX; this.maxX = maxX; this.y = y; }
  reset() {
    Object.assign(this, { x: this.maxX, vx: 0, dir: -1, hp: 3, flash: 0, stun: 0, dead: false, respawn: 0, t: 0 });
  }
  get alive() { return this.enabled && !this.dead; }
  get hitbox() { return { x: this.x - this.hw, y: this.y - 20, w: this.hw * 2, h: 20 }; }

  update(dt) {
    this.t += dt;
    if (this.dead) {
      this.respawn -= dt;
      if (this.respawn <= 0) this.reset();
      return;
    }
    if (this.flash > 0) this.flash -= dt;
    if (this.stun > 0) { this.stun -= dt; this.vx = approach(this.vx, 0, 500 * dt); }
    else this.vx = this.dir * 32;
    this.x += this.vx * dt;
    if (this.x < this.minX) { this.x = this.minX; this.dir = 1; }
    else if (this.x > this.maxX) { this.x = this.maxX; this.dir = -1; }
    if (this.enabled && Math.random() < dt * 2.5) this.game.fx.smoke(this.x - this.dir * 4, this.y - 25, 0, 1, 0.5);
  }

  damage(dir) {
    const G = this.game;
    this.hp--;
    this.flash = 0.12;
    this.stun = 0.4;
    this.vx = dir * 150;
    this.dir = -dir;
    G.fx.sparks(this.x - dir * 6, this.y - 12, dir, 12, ['#ffffff', '#ffd08a', '#ff6a3a']);
    if (this.hp <= 0) {
      this.dead = true;
      this.respawn = 2.5;
      G.fx.burst(this.x, this.y - 10);
    }
  }

  draw(ctx, t) {
    if (!this.alive) return;
    const x = Math.round(this.x), y = Math.round(this.y), f = this.dir, white = this.flash > 0;
    const C = (c) => (white ? '#ffffff' : c);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#120a14';
    ctx.fillRect(x - 11, y - 1, 22, 2);
    ctx.globalAlpha = 1;
    for (const wx of [x - 6, x + 6]) {
      ctx.fillStyle = C('#1a1216');
      pxCircle(ctx, wx, y - 4, 4);
      const a = (t * 7 * f) % (Math.PI * 2);
      ctx.fillStyle = C('#8a6a3a');
      ctx.fillRect(Math.round(wx + Math.cos(a) * 2), Math.round(y - 4 + Math.sin(a) * 2), 1, 1);
      ctx.fillRect(Math.round(wx - Math.cos(a) * 2), Math.round(y - 4 - Math.sin(a) * 2), 1, 1);
      ctx.fillStyle = C('#c49c58');
      ctx.fillRect(wx, y - 4, 1, 1);
    }
    ctx.fillStyle = C('#2a2026');
    ctx.fillRect(x - f * 4 - 1, y - 26, 3, 6);                   // 굴뚝
    ctx.fillStyle = C('#8a6a3a');
    pxCircle(ctx, x, y - 13, 8);                                 // 황동 몸통
    ctx.fillStyle = C('#c49c58');
    pxCircle(ctx, x - 3, y - 16, 3);
    ctx.fillStyle = C('#3a2a1e');
    ctx.fillRect(x - 10, y - 9, 20, 3);                          // 띠
    ctx.fillStyle = C('#a07a48');
    for (let k = -8; k <= 8; k += 4) ctx.fillRect(x + k, y - 8, 1, 1);
    const eye = Math.sin(t * 6) > -0.4;                          // 붉은 제어 불빛 (CUT 03의 의수와 같은 색)
    ctx.fillStyle = C('#1a0a0c');
    ctx.fillRect(x + f * 4 - 2, y - 17, 5, 4);
    ctx.fillStyle = C(eye ? '#ff3a3a' : '#a01820');
    ctx.fillRect(x + f * 4 - 1, y - 16, 3, 2);
    ctx.fillStyle = C('#ffd0c0');
    ctx.fillRect(x + f * 4 + (f > 0 ? 1 : -1), y - 16, 1, 1);
    // 체력 칸
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < this.hp ? '#e0303c' : '#3a1820';
      ctx.fillRect(x - 5 + i * 4, y - 31, 3, 2);
    }
  }
}

// ─────────────────────────────────────────────────────────────
// 이펙트 — 연기 · 먼지 · 불꽃 · 낫 궤적 (게임 로직이 그리며 스프라이트 그림과 따로 논다)
// ─────────────────────────────────────────────────────────────
class Effects {
  constructor() { this.list = []; }
  clear() { this.list.length = 0; }
  add(p) {
    p.t = 0;
    this.list.push(p);
    if (this.list.length > 600) this.list.splice(0, 100);
    return p;
  }
  smoke(x, y, dir, n, size = 1) {
    for (let i = 0; i < n; i++) {
      this.add({ kind: 'smoke', front: true, x: x + rand(-2, 2), y: y + rand(-2, 1), vx: dir * rand(4, 18) + rand(-4, 4), vy: rand(-26, -10),
        drag: 1.2, r0: rand(1, 2.5) * size, r1: rand(4, 8) * size, life: rand(0.9, 1.5), c: pick(['#e8e0e4', '#d4cad2', '#f4eef0']) });
    }
  }
  dust(x, y, n, dir) {
    for (let i = 0; i < n; i++) {
      this.add({ kind: 'dust', front: false, x: x + rand(-4, 4), y: y - rand(0, 2), vx: (dir || rand(-1, 1)) * rand(10, 40), vy: rand(-20, -6),
        drag: 4, r0: 1, r1: rand(2, 4), life: rand(0.3, 0.5), c: '#8a6a74' });
    }
  }
  sparks(x, y, dir, n, cols) {
    const base = dir > 0 ? 0 : dir < 0 ? Math.PI : -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const a = base + rand(-0.9, 0.9), s = rand(60, 200);
      this.add({ kind: 'spark', front: true, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 400, drag: 2, life: rand(0.15, 0.35), c: pick(cols) });
    }
  }
  burst(x, y) {
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, s = rand(40, 170);
      this.add({ kind: 'spark', front: true, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, g: 300, drag: 1.5, life: rand(0.25, 0.55), c: pick(['#fff2b8', '#ffd25a', '#ff9a34', '#c9a04a']) });
    }
    this.smoke(x, y, 0, 8, 1.3);
  }
  slash(x, y, facing) { this.add({ kind: 'slash', front: true, x, y, facing, life: 0.22 }); }
  ring(x, y) { this.add({ kind: 'ring', front: true, x, y, life: 0.28 }); }   // 피격 순간 퍼지는 고리

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.t += dt;
      if (p.t >= p.life) { this.list.splice(i, 1); continue; }
      if (p.vx === undefined) continue;
      const k = Math.exp(-(p.drag || 0) * dt);
      p.vx *= k;
      p.vy = p.vy * k + (p.g || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  draw(ctx, front) {
    for (const p of this.list) {
      if (p.front !== front) continue;
      const u = p.t / p.life;
      if (p.kind === 'smoke' || p.kind === 'dust') {
        ctx.globalAlpha = (p.kind === 'smoke' ? 0.7 : 0.55) * (1 - u);
        ctx.fillStyle = p.c;
        pxCircle(ctx, p.x, p.y, p.r0 + (p.r1 - p.r0) * (1 - (1 - u) ** 3));
      } else if (p.kind === 'spark') {
        ctx.globalAlpha = 1 - u * u;
        ctx.fillStyle = p.c;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 1);
      } else if (p.kind === 'slash') {
        this.drawSlash(ctx, p, u);
      } else if (p.kind === 'ring') {
        const r = 6 + 30 * (1 - (1 - u) ** 3), n = Math.round(r * 1.6);
        ctx.globalAlpha = 1 - u;
        ctx.fillStyle = u < 0.3 ? '#ffffff' : '#ff5a4a';
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          ctx.fillRect(Math.round(p.x + Math.cos(a) * r), Math.round(p.y + Math.sin(a) * r * 0.9), 2, 2);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // 낫 궤적: 위에서 앞아래로 쓸어내리는 초승달
  drawSlash(ctx, s, u) {
    const R = 27, thick = 11, a0 = -1.9, a1 = 0.95;
    const head = 1 - (1 - Math.min(1, u / 0.45)) ** 3;
    const tail = Math.max(0, (u - 0.25) / 0.75);
    const h = a0 + (a1 - a0) * head, t0 = a0 + (a1 - a0) * (1 - (1 - tail) ** 3);
    if (h - t0 < 0.03) return;
    const cx = s.x + s.facing * 8, cy = s.y - 26;
    const layer = (mul, color, off) => {
      const outer = [], inner = [];
      for (let i = 0; i <= 14; i++) {
        const k = i / 14, a = t0 + (h - t0) * k;
        const w = thick * mul * Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.12)) * (0.35 + 0.65 * k) * (1 - tail * 0.6);
        outer.push([cx + s.facing * Math.cos(a) * (R + off + w / 2), cy + Math.sin(a) * (R + off + w / 2)]);
        inner.push([cx + s.facing * Math.cos(a) * (R + off - w / 2), cy + Math.sin(a) * (R + off - w / 2)]);
      }
      ctx.fillStyle = color;
      pxPoly(ctx, outer.concat(inner.reverse()));
    };
    ctx.globalAlpha = 1;
    layer(1, '#b81e36', 0);
    layer(0.6, '#ff6a5a', 1);
    layer(0.25, '#fff0e6', 2);
  }
}

// ─────────────────────────────────────────────────────────────
// 무대: 바닥 발판 + 공중 발판 2개 (위에서만 밟히는 발판). 창 크기에 맞춰 다시 배치한다
// ─────────────────────────────────────────────────────────────
class World {
  layout(w, h, reserve) {
    this.w = w;
    this.h = h;
    this.floorY = h - 30 - reserve;
    // 발판 높이: 아래로 캐릭터가 지나갈 수 있고(키 ≈ 57px), 한 번 점프(≈ 76px)로 오를 수 있게
    const sw = Math.min(w, 640), s0 = Math.round((w - sw) / 2);
    const p1 = Math.round(s0 + sw * 0.3);
    const p2 = p1 + 76 + 56;
    this.platforms = [
      { x1: p1, x2: p1 + 76, y: this.floorY - 68 },
      { x1: p2, x2: Math.min(w - 10, p2 + 88), y: this.floorY - 120 },
    ];
    this.spawnX = Math.round(s0 + sw * 0.12);
    this.botMin = Math.min(Math.round(s0 + sw * 0.55), w - 60);
    this.botMax = Math.max(this.botMin + 30, Math.round(s0 + sw) - 24);
    this.bg = this.paint();
  }

  moveBody(b, dt) {
    const wasGround = b.onGround;
    b.x += b.vx * dt;
    const lo = 6 + b.hw, hi = this.w - 6 - b.hw;
    if (b.x < lo) { b.x = lo; if (b.vx < 0) b.vx = 0; }
    else if (b.x > hi) { b.x = hi; if (b.vx > 0) b.vx = 0; }
    const prevY = b.y;
    b.y += b.vy * dt;
    b.onGround = false;
    if (b.vy >= 0) {
      for (const p of this.platforms) {
        if (b.x + b.hw < p.x1 || b.x - b.hw > p.x2) continue;
        if (prevY <= p.y + 0.5 && b.y >= p.y) { b.y = p.y; b.vy = 0; b.onGround = true; break; }
      }
      if (!b.onGround && b.y >= this.floorY) { b.y = this.floorY; b.vy = 0; b.onGround = true; }
    }
    b.landed = !wasGround && b.onGround;
  }

  // 정적 배경 한 장: 밤하늘 · 달 · 먼 궁궐 · 돌난간 · 바닥 · 공중 발판
  paint() {
    const W = this.w, H = this.h, fy = this.floorY;
    const [c, x] = makeCanvas(W, H);
    const r = rng(7);
    const stops = ['#0e0918', '#130c1f', '#191027', '#20142f', '#281838', '#311c40', '#3b2147', '#46264d', '#522b52', '#5e3155'];
    for (let y = 0; y < fy; y++) {
      const t = (y / fy) * (stops.length - 1), i = Math.floor(t), f = t - i;
      x.fillStyle = stops[i];
      x.fillRect(0, y, W, 1);
      if (i + 1 < stops.length && f > 0.5) {
        x.fillStyle = stops[i + 1];
        for (let xx = y & 1; xx < W; xx += 2) x.fillRect(xx, y, 1, 1);
      }
    }
    for (let i = 0; i < (W * fy) / 700; i++) {
      x.fillStyle = `rgba(235, 220, 255, ${0.25 + r() * 0.6})`;
      x.fillRect(Math.floor(r() * W), Math.floor(r() * r() * fy * 0.75), 1, 1);
    }
    // 달
    const mx = Math.round(W * 0.8), my = Math.round(Math.max(30, fy * 0.2));
    const g = x.createRadialGradient(mx, my, 10, mx, my, 70);
    g.addColorStop(0, 'rgba(255, 225, 205, 0.2)');
    g.addColorStop(1, 'rgba(255, 225, 205, 0)');
    x.fillStyle = g;
    x.fillRect(mx - 70, my - 70, 140, 140);
    x.fillStyle = '#e6d2bc'; pxCircle(x, mx, my, 12);
    x.fillStyle = '#f4e6d4'; pxCircle(x, mx - 2, my - 2, 10);
    x.fillStyle = '#dcc6ae'; pxCircle(x, mx - 4, my - 1, 2); pxCircle(x, mx + 3, my + 4, 2);
    // 먼 궁궐 지붕
    const base = fy - 22;
    const roof = (cx, y, w, h, col) => {
      x.fillStyle = col;
      pxPoly(x, [[cx - w / 2 - h * 0.5, y - h * 0.34], [cx - w / 2 + h * 0.15, y + 1], [cx + w / 2 - h * 0.15, y + 1], [cx + w / 2 + h * 0.5, y - h * 0.34],
        [cx + w / 2 - h * 0.55, y - h * 0.62], [cx + w * 0.3, y - h], [cx - w * 0.3, y - h], [cx - w / 2 + h * 0.55, y - h * 0.62]]);
    };
    for (let xx = -10; xx < W + 40;) {
      const w = 34 + r() * 60, h = 8 + r() * 12, cx = xx + w / 2;
      x.fillStyle = '#2a1d38';
      x.fillRect(Math.round(xx), Math.round(base - h), Math.round(w), Math.round(h + 30));
      roof(cx, base - h, w + 12, 7 + r() * 4, '#241830');
      x.fillStyle = '#c07a48';
      for (let k = xx + 4; k < xx + w - 5; k += 7) if (r() < 0.45) x.fillRect(Math.round(k), Math.round(base - h + 4), 2, 3);
      xx += w + 6 + r() * 30;
    }
    // 뒤쪽 돌난간 (배우 뒤)
    const top = fy - 17;
    for (let i = 0; i < W; i += 6) { x.fillStyle = '#4c3c54'; x.fillRect(i + 2, top + 3, 2, 12); }
    x.fillStyle = '#7d6884'; x.fillRect(0, top, W, 2);
    x.fillStyle = '#5e4c64'; x.fillRect(0, top + 2, W, 1); x.fillRect(0, fy - 3, W, 2);
    for (let i = 20; i < W; i += 48) {
      x.fillStyle = '#5e4c64'; x.fillRect(i - 2, top - 4, 5, 21);
      x.fillStyle = '#8a7590'; x.fillRect(i - 3, top - 6, 7, 2);
    }
    // 바닥: 나무 마루 · 금색 띠 · 붉은 옻칠 판
    x.fillStyle = '#a26c52'; x.fillRect(0, fy, W, 1);
    x.fillStyle = '#7c4b3c'; x.fillRect(0, fy + 1, W, 2);
    x.fillStyle = '#57302e'; x.fillRect(0, fy + 3, W, 4);
    x.fillStyle = '#3f2224'; for (let i = 0; i < W; i += 16) x.fillRect(i, fy + 3, 1, 4);
    x.fillStyle = '#9a7448'; x.fillRect(0, fy + 7, W, 1);
    x.fillStyle = '#3a1a22'; x.fillRect(0, fy + 8, W, H - fy - 8);
    for (let i = 0; i < W; i += 36) {
      x.fillStyle = '#5a2630'; x.fillRect(i + 2, fy + 10, 32, 13);
      x.fillStyle = '#43202a'; x.fillRect(i + 4, fy + 12, 28, 9);
      x.fillStyle = '#7a3a3e'; pxPoly(x, [[i + 18, fy + 12], [i + 26, fy + 16.5], [i + 18, fy + 21], [i + 10, fy + 16.5]]);
      x.fillStyle = '#c9a04a'; x.fillRect(i + 17, fy + 16, 2, 1);
    }
    x.fillStyle = '#7a5a3a'; x.fillRect(0, fy + 24, W, 1);
    x.fillStyle = '#24101a'; x.fillRect(0, fy + 25, W, H - fy - 25);
    // 공중 발판: 사슬에 매달린 나무 마루
    for (const p of this.platforms) {
      const len = p.x2 - p.x1, y = p.y;
      for (const px of [p.x1 + 4, p.x2 - 5]) {
        x.fillStyle = '#2a1c22'; x.fillRect(px, 0, 1, y);
        x.fillStyle = '#6e5022'; for (let yy = y - 4; yy > 0; yy -= 6) x.fillRect(px - 1, yy, 3, 2);
      }
      x.fillStyle = '#a26c52'; x.fillRect(p.x1, y, len, 1);
      x.fillStyle = '#7c4b3c'; x.fillRect(p.x1, y + 1, len, 2);
      x.fillStyle = '#57302e'; x.fillRect(p.x1, y + 3, len, 4);
      x.fillStyle = '#3f2224'; for (let i = p.x1 + 8; i < p.x2; i += 12) x.fillRect(i, y + 3, 1, 4);
      x.fillStyle = '#c9a04a'; x.fillRect(p.x1, y + 7, len, 1);
      x.fillStyle = '#24141a'; x.fillRect(p.x1, y + 8, len, 1);
      x.fillStyle = '#a07a48'; x.fillRect(p.x1 - 2, y - 1, 3, 9); x.fillRect(p.x2 - 1, y - 1, 3, 9);
    }
    return c;
  }
}

// ─────────────────────────────────────────────────────────────
// Game — requestAnimationFrame 루프 · 화면 크기 · 그리기 · 디버그
// ─────────────────────────────────────────────────────────────
class Game {
  constructor() {
    this.canvas = document.getElementById('screen');
    this.ctx = this.canvas.getContext('2d');
    [this.view, this.vctx] = makeCanvas(16, 16);   // 세계를 1:1로 그리는 저해상도 버퍼
    this.debugBtn = document.getElementById('debugBtn');
    this.input = new InputManager(this.canvas, document.getElementById('touch'));
    this.fx = new Effects();
    this.world = new World();
    this.ready = false;
    this.error = '';
    this.debug = /[?&]debug/.test(location.search);
    this.timeScale = 1;
    this.time = 0;
    this.last = 0;
    this.hitstop = 0;
    this.shakeT = 0;
    this.lastStrike = null;

    this.touchUI = /[?&]touch/.test(location.search) || matchMedia('(any-pointer: coarse)').matches;
    document.body.classList.toggle('touch', this.touchUI);
    window.addEventListener('touchstart', () => {
      if (this.touchUI) return;
      this.touchUI = true;
      document.body.classList.add('touch');
      this.resize();
    }, { passive: true });

    this.debugBtn.addEventListener('click', () => this.toggleDebug());
    this.syncDebugButton();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.load();
    requestAnimationFrame((t) => this.frame(t));
  }

  // 스프라이트 시트는 한 번만 불러온다. 이웃 칸으로 번진 픽셀만 사본 캔버스에서 지운다
  load() {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth !== SHEET.width || img.naturalHeight !== SHEET.height) {
        console.warn(`시트 크기가 ${img.naturalWidth}×${img.naturalHeight}입니다 (예상: ${SHEET.width}×${SHEET.height})`);
      }
      const [c, x] = makeCanvas(img.naturalWidth, img.naturalHeight);
      x.drawImage(img, 0, 0);
      for (const [row, col, bx, by, bw, bh] of SHEET.bleed) x.clearRect(col * SHEET.frameW + bx, row * SHEET.frameH + by, bw, bh);
      this.sheet = c;
      this.player = new Player(c, this);
      this.bot = new Bot(this);
      this.place(true);
      this.ready = true;
    };
    img.onerror = () => { this.error = '스프라이트 시트를 불러오지 못했습니다 — ' + SHEET.src; };
    img.src = SHEET.src;
  }

  // 창 크기가 바뀌면: 캔버스를 기기 픽셀 크기로 맞추고, 스프라이트 배율은 정수로만 고른다
  resize() {
    const dpr = window.devicePixelRatio || 1;
    const cssW = window.innerWidth, cssH = window.innerHeight;
    const devW = Math.max(1, Math.round(cssW * dpr)), devH = Math.max(1, Math.round(cssH * dpr));
    // 화면 높이에 따라 ×1 · ×2(128px) · ×3(192px). 기기 픽셀 기준으로도 정수가 되도록 반올림
    const cssScale = clamp(Math.floor(cssH / 300), 1, 3);
    this.S = Math.max(1, Math.round(cssScale * dpr));
    this.canvas.width = devW;
    this.canvas.height = devH;
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.ctx.imageSmoothingEnabled = false;   // 캔버스 크기를 바꾸면 초기화되므로 다시 끈다
    this.viewW = Math.ceil(devW / this.S);
    this.viewH = Math.ceil(devH / this.S);
    this.view.width = this.viewW;
    this.view.height = this.viewH;
    this.vctx.imageSmoothingEnabled = false;
    const reserve = this.touchUI ? Math.ceil((110 * dpr) / this.S) : 0;   // 터치 버튼 자리
    this.world.layout(this.viewW, this.viewH, reserve);
    if (this.ready) this.place(false);
  }

  place(reset) {
    const W = this.world, P = this.player, B = this.bot;
    if (reset) P.reset(W.spawnX, W.floorY);
    else {
      P.x = clamp(P.x, 10, W.w - 10);
      P.y = W.floorY;
      P.vy = 0;
      P.onGround = true;
    }
    B.place(W.botMin, W.botMax, W.floorY);
    if (reset || B.x === undefined || B.x < B.minX || B.x > B.maxX) B.reset();
  }

  toggleDebug() {
    this.debug = !this.debug;
    this.syncDebugButton();
  }
  syncDebugButton() {
    this.debugBtn.classList.toggle('on', this.debug);
    this.debugBtn.textContent = this.debug ? 'DEBUG ON' : 'DEBUG';
  }
  shake(a) { this.shakeT = Math.min(1, this.shakeT + a); }

  // ── 루프 ───────────────────────────────────────────────
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const raw = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;   // 실제 경과 시간 (탭 전환 뒤 큰 값은 자른다)
    this.last = now;
    this.handleKeys();
    if (this.ready) {
      this.player.readInput(this.input);
      if (this.hitstop > 0) this.hitstop -= raw;
      else this.update(raw * this.timeScale);
      this.shakeT = Math.max(0, this.shakeT - raw * 2.5);
    }
    this.render();
    this.input.endFrame();
  }

  handleKeys() {
    const I = this.input;
    if (I.hit('debug')) this.toggleDebug();
    if (!this.ready) return;
    if (I.hit('slow')) this.timeScale = this.timeScale < 1 ? 1 : 0.25;
    if (I.hit('hurtTest')) this.player.hurt(this.player.x + this.player.facing * 10);
    if (I.hit('enemy')) { this.bot.enabled = !this.bot.enabled; this.bot.reset(); }
    if (I.hit('reset')) { this.fx.clear(); this.place(true); }
  }

  update(dt) {
    this.time += dt;
    const P = this.player, B = this.bot;
    P.update(dt, this.input, this.world);
    B.update(dt);
    // 적과 닿으면 피격 (낫에 맞아 기절한 적은 안전)
    if (B.alive && B.stun <= 0 && overlap(P.hitbox, B.hitbox)) P.hurt(B.x);
    this.fx.update(dt);
    if (this.lastStrike) { this.lastStrike.t -= dt; if (this.lastStrike.t <= 0) this.lastStrike = null; }
  }

  // 공격 판정 — Player.onAnimFrame이 판정 프레임에서 한 번 부른다
  resolveAttack(P) {
    P.attackChecks++;
    const box = P.attackBox;
    this.lastStrike = { box, t: 0.25 };
    const B = this.bot;
    if (B.alive && overlap(box, B.hitbox)) {
      P.attackHits++;
      B.damage(P.facing);
      this.hitstop = 0.06;
      this.shake(0.25);
    }
  }

  // ── 그리기 ─────────────────────────────────────────────
  render() {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    if (!this.ready) { this.drawMessage(this.error || '스프라이트 시트를 불러오는 중…'); return; }
    const v = this.vctx, P = this.player;
    const sx = this.shakeT > 0 ? Math.round(rand(-2, 2) * this.shakeT) : 0;
    const sy = this.shakeT > 0 ? Math.round(rand(-1.5, 1.5) * this.shakeT) : 0;
    v.fillStyle = '#24101a';
    v.fillRect(0, 0, this.viewW, this.viewH);
    v.save();
    v.translate(sx, sy);
    v.drawImage(this.world.bg, 0, 0);
    this.fx.draw(v, false);
    this.bot.draw(v, this.time);
    P.draw(v, this.time);
    this.fx.draw(v, true);
    v.restore();
    // 저해상도 버퍼 → 화면: 정수 배율, 보간 없음
    ctx.drawImage(this.view, 0, 0, this.viewW * this.S, this.viewH * this.S);
    if (this.debug) this.drawDebug(ctx);
  }

  drawMessage(text) {
    const ctx = this.ctx, dpr = window.devicePixelRatio || 1;
    ctx.fillStyle = '#0c0812';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = '#f3e2cc';
    ctx.font = `${Math.round(15 * dpr)}px "Malgun Gothic", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, this.canvas.width / 2, this.canvas.height / 2);
  }

  // 디버그: 현재 상태 · 프레임 · 판정 상자. 화면 해상도로 그려 글자가 또렷하다
  drawDebug(ctx) {
    const S = this.S, P = this.player, a = P.anim, dpr = window.devicePixelRatio || 1;
    const lw = Math.max(1, Math.round(dpr));
    const box = (r, color, fill) => {
      const x = Math.round(r.x * S), y = Math.round(r.y * S), w = Math.round(r.w * S), h = Math.round(r.h * S);
      if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.strokeRect(x + lw / 2, y + lw / 2, w - lw, h - lw);
    };
    box(a.bounds(P.x, P.y, P.facing), '#4ac8ff');                  // 화면 표시용 스프라이트 (64×64)
    box(P.hitbox, '#5aff7a');                                       // 충돌 판정
    if (P.state === 'attack') box(P.attackBox, '#ff5a5a');          // 공격 판정 위치
    if (this.lastStrike) box(this.lastStrike.box, '#ff5a5a', `rgba(255, 60, 60, ${0.4 * (this.lastStrike.t / 0.25)})`);   // 판정이 일어난 순간
    if (this.bot.alive) box(this.bot.hitbox, '#ffb04a');
    // 발 기준선(노랑)과 기준점
    const fx = Math.round(P.x * S), fy = Math.round(P.y * S);
    ctx.fillStyle = '#ffe14a';
    ctx.fillRect(fx - 40 * S, fy, 80 * S, lw);
    ctx.fillRect(fx - lw, fy - 4 * S, lw * 2, 8 * S);

    ctx.font = `${Math.round(12 * dpr)}px ui-monospace, Consolas, "Malgun Gothic", monospace`;
    ctx.textBaseline = 'top';
    // 머리 위: 상태와 프레임
    const label = `${P.state}  ${a.frame + 1}/${a.count}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10, 4, 14, 0.75)';
    const lwid = ctx.measureText(label).width + 10 * dpr;
    const ly = Math.round((P.y - a.top - 4) * S - 18 * dpr);
    ctx.fillRect(fx - lwid / 2, ly, lwid, 16 * dpr);
    ctx.fillStyle = '#ffe14a';
    ctx.fillText(label, fx, ly + 2 * dpr);
    // 왼쪽 패널
    const s = a.source;
    const lines = [
      ['state', `${P.state}${P.prevState ? `   ← ${P.prevState}` : ''}   ${P.stateTime.toFixed(2)}s`],
      ['frame', `${a.name} ${a.frame + 1}/${a.count}   (row ${a.row}, col ${a.col})   ${a.anim.fps}fps ${a.anim.loop ? '반복' : a.done ? '1회 · 끝' : '1회'}`],
      ['source', `x ${s.x}  y ${s.y}  ${s.w}×${s.h}`],
      ['pos', `${P.x.toFixed(1)}, ${P.y.toFixed(1)}   v ${P.vx.toFixed(0)}, ${P.vy.toFixed(0)}   ${P.onGround ? '지상' : '공중'} ${P.facing > 0 ? '▶' : '◀'}`],
      ['hurt', P.state === 'hurt' ? `조작 제한 중 · 무적 ${P.invuln.toFixed(2)}s` : `무적 ${P.invuln.toFixed(2)}s`],
      ['attack', `판정 ${P.attackChecks}회 · 적중 ${P.attackHits}`],
      ['screen', `×${S / dpr} (64 → ${Math.round((64 * S) / dpr)}px)   view ${this.viewW}×${this.viewH}   dpr ${dpr}`],
      ['color', '하늘색 스프라이트 · 초록 충돌 · 빨강 공격 · 주황 적 · 노랑 발 기준선'],
    ];
    const px = Math.round(14 * dpr), py = Math.round(82 * dpr), lh = Math.round(17 * dpr);
    ctx.textAlign = 'left';
    let wmax = 0;
    for (const [k, t] of lines) wmax = Math.max(wmax, ctx.measureText(`${k.padEnd(7)} ${t}`).width);
    ctx.fillStyle = 'rgba(10, 4, 14, 0.72)';
    ctx.fillRect(px - 8 * dpr, py - 6 * dpr, wmax + 16 * dpr, lines.length * lh + 10 * dpr);
    lines.forEach(([k, t], i) => {
      ctx.fillStyle = '#c9a04a';
      ctx.fillText(k, px, py + i * lh);
      ctx.fillStyle = '#f3e2cc';
      ctx.fillText(t, px + ctx.measureText('attack  ').width, py + i * lh);
    });
    if (this.timeScale < 1) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ff8a7a';
      ctx.fillText(`슬로모션 ×${this.timeScale}`, this.canvas.width - 14 * dpr, 54 * dpr);
    }
  }
}

const game = new Game();
