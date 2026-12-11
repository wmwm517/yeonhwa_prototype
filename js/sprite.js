'use strict';
// ─────────────────────────────────────────────────────────────
// 연호 스프라이트 — asset/player_sheet.png
//  원본 asset/player_*.png 12장(기준 그림 player_v2 · idle 4 · walking 8 · jump 4 · smoke 8 · wall 6 · death 6 ·
//  attack 3타 × 5 · parring 4 · blow 6 · doublejump 6 · respawn 6)을 tools/build_player_sheet.py가 같은 배율(서 있을 때 키 ≈ 116px)로 줄여 한 장에 묶었다.
//  프레임 표(시트 안 사각형 · 기준점 · 낫날 · 대통 · 입)는 js/player_frames.js (자동 생성)
// SpriteAnimator: 애니메이션 이름과 현재 프레임을 따로 들고, 다른 애니메이션이 되면 프레임 0부터,
//  실제 경과 시간(dt)으로 프레임을 넘기고, 프레임의 기준점(몸 중심 · 발바닥)을 (x, y)에 맞춰 1:1로 그린다.
//  원본은 모두 오른쪽을 본다 — 벽타기만 왼쪽이 벽(손 · 발이 닿는 쪽)이다
// ─────────────────────────────────────────────────────────────
const PLAYER_SPRITE = {
  src: PLAYER_FRAMES.src,
  strips: PLAYER_FRAMES.strips,
  // strip: 원본 시트 · frames: 그 시트의 몇 번째 프레임들 · loopFrom: 반복할 때 돌아갈 자리 (frames 안의 순번)
  anims: {
    idle:     { strip: 'idle', frames: [0, 1, 2, 3], fps: 5, loop: true },
    run:      { strip: 'walk', frames: [0, 1, 2, 3, 4, 5, 6, 7], fps: 13, loop: true },
    walk:     { strip: 'walk', frames: [0, 1, 2, 3, 4, 5, 6, 7], fps: 7.5, loop: true },   // 스테이지 문을 드나드는 걸음 (CFG.DOOR_WALK)
    dash:     { strip: 'walk', frames: [7], fps: 10, loop: false },             // 몸을 앞으로 내던진 보폭
    jump:     { strip: 'jump', frames: [0, 1, 2], fps: 12, loop: false },       // 웅크렸다가 → 솟구쳐 → 다리를 접는다
    airJump:  { strip: 'jump', frames: [1, 2], fps: 10, loop: false },          // 공중에서 다시 오를 때 (벽 차기 · 공중 베기 뒤)
    // 2단 점프: 발밑에 바람 고리 → 웅크려 → 거꾸로 한 바퀴 → 펼쳐 내려선다 (0.43초 — 2단 점프로 솟는 0.38초 동안 한 바퀴)
    doubleJump: { strip: 'djump', frames: [0, 1, 2, 3, 4, 5], fps: 14, loop: false },
    fall:     { strip: 'jump', frames: [3], fps: 10, loop: false },
    land:     { strip: 'jump', frames: [0], fps: 10, loop: false },             // 높이서 떨어졌을 때 잠깐 웅크림
    // 낫 3연격: 타마다 다섯 프레임을 그 타의 공격 시간(ATTACKS[n].dur)에 맞춰 한 번 재생한다
    attack1:  { strip: 'attack1', frames: [0, 1, 2, 3, 4], fps: 20, loop: false },   // 가로 베기
    attack2:  { strip: 'attack2', frames: [0, 1, 2, 3, 4], fps: 20, loop: false },   // 내려찍기
    attack3:  { strip: 'attack3', frames: [0, 1, 2, 3, 4], fps: 13, loop: false },   // 올려 베고 뛰어올라 휘두르기
    // 연막 분사: 곰방대를 입에 물고(1~2) 연기를 내뿜는 프레임(2~4)을 분사하는 동안 반복 → 멈추면 곰방대를 내리고 낫을 든다
    smoke:    { strip: 'smoke', frames: [1, 2, 3, 4], fps: 8, loop: true, loopFrom: 1 },
    smokeEnd: { strip: 'smoke', frames: [5, 6, 7], fps: 12, loop: false },
    hurt:     { strip: 'death', frames: [0], fps: 10, loop: false },            // 맞고 젖혀진 첫 프레임 (CFG.HURT_LOCK 동안)
    death:    { strip: 'death', frames: [0, 1, 2, 3, 4, 5], fps: 9, loop: false },
    // 다시 일어섬 (사망 → 체크포인트): 무릎 꿇은 채 → 낫을 짚고 → 일어선다 (CFG.REVIVE_TIME 동안 — Player.reviveT)
    respawn:  { strip: 'revive', frames: [0, 1, 2, 3, 4, 5], fps: 7, loop: false },
    // 잠입·탈출: 가마·병풍 뒤에 웅크려 숨기 / E를 누르는 동안 핵심 부품을 거듭 내려찍기 (3번째 프레임에 닿는다)
    crouch:   { strip: 'jump', frames: [0], fps: 10, loop: false },
    hack:     { strip: 'attack2', frames: [0, 1, 2, 3, 4], fps: 10, loop: true },
    // 벽타기: 벽에 붙어 미끄러질 때는 한 프레임, 벽을 차고 오를 때는 손발을 번갈아 뻗는다
    wallSlide: { strip: 'wall', frames: [0], fps: 10, loop: false },
    wallClimb: { strip: 'wall', frames: [0, 1, 2, 3, 4, 5], fps: 14, loop: true },
    mantle:   { strip: 'jump', frames: [1, 0], fps: 10, loop: false },          // 모서리를 잡고 몸을 끌어올렸다가 웅크려 올라선다
    // 패링: 낫자루를 비스듬히 세우고 기다린다 → 막아 내면 불꽃이 튀고(1) 날을 튕겨 올렸다가(2) 다시 선다(3) · 헛치면 바로 선 자세(3)
    parry:    { strip: 'parry', frames: [0], fps: 10, loop: false },
    parryHit: { strip: 'parry', frames: [1, 2, 3], fps: 12, loop: false },
    parryEnd: { strip: 'parry', frames: [3], fps: 10, loop: false },
    // 돌진 일격 (연막 모드 좌클릭): 준비(0) · 달려듦(1·2) · 꿰뚫어 베기(3)는 Player.updateBlow가 단계마다 직접 고른다 → 마무리(4·5)
    blow:     { strip: 'blow', frames: [0, 1, 2, 3], fps: 20, loop: false },
    blowEnd:  { strip: 'blow', frames: [4, 5], fps: 9, loop: false },
  },
  parryPoint: [28, -74],   // 막아 낸 자리 (기준점에 대해, 오른쪽을 볼 때) — 패링 1번째 프레임의 낫자루에 불꽃이 튀는 곳
};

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
      if (this.frame < a.frames.length - 1) this.frame++;
      else if (a.loop) this.frame = a.loopFrom || 0;
      else { this.done = true; this.time = 0; return; }   // 마지막 프레임에서 멈춘다
      if (this.onFrame) this.onFrame(this.name, this.frame);
    }
  }

  get count() { return this.anim.frames.length; }
  // 지금 프레임의 표 { x, y, w, h, ax, ay, blade?, pipe?, mouth }
  get fr() { return this.sheet.strips[this.anim.strip][this.anim.frames[this.frame]]; }

  // 지금 프레임을 그대로 남겨 두는 기록 (잔상용)
  snapshot(image) { return { image, fr: this.fr }; }

  // (x, y) = 발 기준점. facing -1이면 scale(-1, 1)로 좌우 반전. rot은 쓰지 않으면 0
  draw(ctx, x, y, facing = 1, scale = 1, image = this.image, rot = 0) {
    SpriteAnimator.blit(ctx, this.snapshot(image), x, y, facing, scale, rot);
  }

  static blit(ctx, f, x, y, facing, scale = 1, rot = 0) {
    const r = f.fr;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (facing < 0) ctx.scale(-1, 1);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(f.image, r.x, r.y, r.w, r.h, -r.ax * scale, -r.ay * scale, r.w * scale, r.h * scale);
    ctx.restore();
  }

  // 프레임 표의 한 점(기준점에 대한 좌표, 오른쪽을 볼 때) → 세계 좌표
  toWorld(p, x, y, facing, scale = 1) {
    return { x: x + facing * p[0] * scale, y: y + p[1] * scale };
  }
}
