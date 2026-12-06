'use strict';
// ─────────────────────────────────────────────────────────────
// 연호 스프라이트 시트 — asset/reaper_platformer_sprite_sheet_idle_hit_final.png
//  512×384 · 프레임 64×64 · 8열 × 6행 · 투명 배경
//  행: 0 달리기(8) · 1 낫 공격(6) · 2 점프(4) · 3 흡연(6) · 4 Idle(4) · 5 피격(4)
// SpriteAnimator는 sprite_demo/game.js와 같은 규칙으로 동작한다:
//  애니메이션 이름과 현재 프레임을 따로 들고, 다른 애니메이션이 되면 프레임 0부터,
//  실제 경과 시간(dt)으로 프레임을 넘기고, 소스 사각형 64×64만 잘라 정수 배율로 그린다
// ─────────────────────────────────────────────────────────────
const REAPER = {
  src: 'asset/reaper_platformer_sprite_sheet_idle_hit_final.png',
  width: 512, height: 384,
  frameW: 64, frameH: 64,
  ax: 31,   // 몸 중심 x (프레임 좌표) — 좌우 반전의 축
  // baseY: 발바닥 바로 아래 줄. 행마다 그려진 높이가 1~3px씩 달라 이 값으로 발을 같은 지면에 맞춘다
  // oy:    프레임별 세로 보정 (원본 달리기 프레임의 디딘 발이 1~2px씩 떠 있음)
  anims: {
    idle:     { row: 4, cols: [0, 1, 2, 3], fps: 9, loop: true, baseY: 59 },
    run:      { row: 0, cols: [0, 1, 2, 3, 4, 5, 6, 7], fps: 11, loop: true, loopFrom: 1, baseY: 58, oy: [1, 1, 0, 0, 0, 0, 2, 0] },
    dash:     { row: 0, cols: [2], fps: 10, loop: false, baseY: 58 },          // 두 발이 뜬 보폭 프레임
    jump:     { row: 2, cols: [0, 1, 2], fps: 10, loop: false, baseY: 56 },
    airJump:  { row: 2, cols: [1, 2], fps: 10, loop: false, baseY: 56 },       // 2단 점프
    fall:     { row: 2, cols: [3], fps: 10, loop: false, baseY: 56 },
    land:     { row: 2, cols: [0], fps: 10, loop: false, baseY: 56 },          // 높이서 떨어졌을 때 잠깐 웅크림
    // 낫 3연격: 1·2타는 휘두르는 네 프레임, 3타는 준비 자세부터 여섯 프레임. fps는 타마다 공격 시간에 맞춘다
    attack:   { row: 1, cols: [1, 2, 3, 4], fps: 13.3, loop: false, baseY: 56 },
    finisher: { row: 1, cols: [0, 1, 2, 3, 4, 5], fps: 13, loop: false, baseY: 56 },
    // 연막 분사: 곰방대를 문 뒤(0~1) 연기 프레임(2~4)을 분사하는 동안 짧게 반복
    smoke:    { row: 3, cols: [0, 1, 2, 3, 4], fps: 9, loop: true, loopFrom: 2, baseY: 58 },
    hurt:     { row: 5, cols: [0, 1, 2, 3], fps: 11.5, loop: false, baseY: 59 },   // 4프레임 ≈ CFG.HURT_LOCK
    // 잠입·탈출: 가마·병풍 뒤에 웅크려 숨기 / E를 누르는 동안 핵심 부품을 거듭 내리치기
    crouch:   { row: 2, cols: [0], fps: 10, loop: false, baseY: 56 },
    hack:     { row: 1, cols: [1, 2, 3, 4], fps: 11, loop: true, baseY: 56 },
  },
  // 원본 시트에서 칸 경계를 넘어 이웃 칸으로 번진 픽셀 [row, col, x, y, w, h] — 불러온 뒤 지운다
  bleed: [
    [1, 4, 0, 35, 1, 1],
    [1, 2, 18, 63, 3, 1],
    [2, 3, 44, 62, 13, 2],
  ],
  // 칸마다 곰방대 대통 위치 [row][col] = [x, y] (프레임 좌표) — 연기가 나오는 곳
  pipe: [
    [[53, 38], [55, 29], [53, 21], [53, 26], [55, 28], [55, 26], [57, 25], [57, 26]],
    [[52, 22], [53, 25], [50, 42], [59, 33], [44, 24], [53, 21]],
    [[54, 32], [54, 22], [56, 15], [53, 17]],
    [[51, 19], [52, 17], [52, 18], [53, 17], [52, 18], [51, 18]],
    [[53, 18], [52, 18], [53, 19], [53, 20]],
    [[55, 28], [56, 30], [56, 25], [55, 29]],
  ],
  // 칸마다 낫날의 뿌리와 배 [[x, y], [x, y]] — 반짝임이 이 선을 따라 날 끝까지 흐른다 (공격 행은 없음)
  blade: [
    [[[14, 24], [8, 30]], [[15, 12], [7, 21]], [[13, 9], [7, 16]], [[13, 13], [7, 21]], [[20, 9], [10, 16]], [[17, 6], [8, 17]], [[14, 10], [7, 18]], [[22, 8], [8, 18]]],
    null,
    [[[14, 18], [8, 24]], [[13, 9], [5, 17]], [[15, 3], [8, 9]], [[14, 4], [5, 13]]],
    [[[12, 8], [7, 14]], [[20, 8], [7, 14]], [[13, 8], [7, 16]], [[20, 8], [6, 16]], [[13, 8], [6, 16]], [[17, 6], [8, 14]]],
    [[[18, 5], [7, 14]], [[12, 9], [6, 16]], [[13, 7], [7, 14]], [[13, 8], [7, 16]]],
    [[[14, 8], [7, 14]], [[13, 8], [6, 15]], [[13, 7], [4, 20]], [[15, 11], [7, 19]]],
  ],
};

// 불러온 시트에서 번진 픽셀만 지운 사본 (clearRect만 쓰므로 file://에서도 동작)
function cleanSheet(img, sheet) {
  const [c, x] = U.makeCanvas(img.width, img.height);
  x.drawImage(img, 0, 0);
  for (const [row, col, bx, by, bw, bh] of sheet.bleed) x.clearRect(col * sheet.frameW + bx, row * sheet.frameH + by, bw, bh);
  return c;
}

class SpriteAnimator {
  constructor(image, sheet) {
    this.image = image;
    this.sheet = sheet;
    this.name = '';
    this.anim = null;
    this.fps = 0;
    this.frame = 0;      // 애니메이션 안에서 몇 번째 프레임인가 (0부터)
    this.time = 0;       // 현재 프레임에 머문 시간
    this.done = false;   // 한 번 재생 애니메이션이 끝났는가
    this.onFrame = null; // (이름, 프레임) — 프레임이 바뀔 때마다
  }

  // 다른 애니메이션이 되면(또는 restart) 프레임 0부터. fps를 주면 그 속도로 (콤보 타마다 길이가 다를 때)
  play(name, restart = false, fps = 0) {
    if (name === this.name && !restart) return;
    const anim = this.sheet.anims[name];
    if (!anim) throw new Error('없는 애니메이션: ' + name);
    this.name = name;
    this.anim = anim;
    this.fps = fps || anim.fps;
    this.frame = 0;
    this.time = 0;
    this.done = false;
    if (this.onFrame) this.onFrame(name, 0);
  }

  update(dt) {
    if (!this.anim || this.done) return;
    const a = this.anim, step = 1 / this.fps;
    this.time += dt;
    while (this.time >= step) {
      this.time -= step;
      if (this.frame < a.cols.length - 1) this.frame++;
      else if (a.loop) this.frame = a.loopFrom || 0;
      else { this.done = true; this.time = 0; return; }   // 마지막 프레임에서 멈춘다
      if (this.onFrame) this.onFrame(this.name, this.frame);
    }
  }

  get col() { return this.anim.cols[this.frame]; }
  get row() { return this.anim.row; }
  get count() { return this.anim.cols.length; }
  get top() { return this.anim.baseY - (this.anim.oy ? this.anim.oy[this.frame] : 0); }   // 발 기준점 → 프레임 위쪽

  // 지금 프레임을 그대로 남겨 두는 기록 (잔상용)
  snapshot(image) {
    return { image, sx: this.col * this.sheet.frameW, sy: this.row * this.sheet.frameH, ax: this.sheet.ax, top: this.top };
  }

  // (x, y) = 발 기준점. facing -1이면 scale(-1, 1)로 좌우 반전. scale은 정수 배율. rot은 쓰러질 때만
  draw(ctx, x, y, facing = 1, scale = 1, image = this.image, rot = 0) {
    SpriteAnimator.blit(ctx, this.snapshot(image), x, y, facing, scale, rot, this.sheet);
  }

  static blit(ctx, f, x, y, facing, scale, rot, sheet = REAPER) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (facing < 0) ctx.scale(-1, 1);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(f.image, f.sx, f.sy, sheet.frameW, sheet.frameH, -f.ax * scale, -f.top * scale, sheet.frameW * scale, sheet.frameH * scale);
    ctx.restore();
  }

  // 프레임 좌표의 한 점 → 세계 좌표 (발 기준점 x, y 기준)
  toWorld(p, x, y, facing, scale) {
    return { x: x + facing * (p[0] - this.sheet.ax) * scale, y: y - (this.top - p[1]) * scale };
  }
}
