'use strict';
// ─────────────────────────────────────────────────────────────
// 스프라이트 — 연호 asset/player_sheet.png · 병사 asset/enemy_sheet.png
//  원본 도트 그림(asset/player_v3*.png · asset/enemy.png, 64×64 칸)을 tools/build_sprite_sheets.py가 2배(가장 가까운 점)로 키워
//  한 장씩 묶었다 (동작마다 따로 그린 player_v3_*.png는 크게 그려져 있어 64px 칸으로 줄이고 player_v3 색으로 맞춘 뒤). 프레임 표(시트 안 사각형 · 기준점 · 낫날 · 입 / 창끝 · 보일러 · 눈)는 js/player_frames.js · js/enemy_frames.js (자동 생성)
// SpriteAnimator: 애니메이션 이름과 현재 프레임을 따로 들고, 다른 애니메이션이 되면 프레임 0부터,
//  실제 경과 시간(dt)으로 프레임을 넘기고, 프레임의 기준점(몸 중심 · 발바닥)을 (x, y)에 맞춰 1:1로 그린다.
//  원본은 모두 오른쪽을 본다 (병사 원본은 왼쪽을 보지만 시트를 만들 때 뒤집었다)
//  frames의 한 칸은 strip 안의 번호, 또는 다른 줄의 프레임을 빌려 쓸 때 [줄 이름, 번호]
// ─────────────────────────────────────────────────────────────
const PLAYER_SPRITE = {
  src: PLAYER_FRAMES.src,
  strips: PLAYER_FRAMES.strips,
  // strip: 줄 · frames: 그 줄의 몇 번째 프레임들 · loopFrom: 반복할 때 돌아갈 자리 (frames 안의 순번)
  // 줄: player_v3.png 6줄(walk · attack · jump · smoke · idle · hit) + 동작마다 따로 그린 그림
  //  run(player_v3_running) · dash · blow(player_v3_dashattack) · death · djump(player_v3_doublejump) · revive(player_v3_respawn) · wall
  anims: {
    idle:     { strip: 'idle', frames: [0, 1, 2, 3], fps: 5, loop: true },
    run:      { strip: 'run', frames: [0, 1, 2, 3, 4, 5, 6, 7], fps: 14, loop: true },     // 방향키를 누르면 늘 이 달리기
    walk:     { strip: 'walk', frames: [0, 1, 2, 3, 4, 5, 6, 7], fps: 7.5, loop: true },   // 스테이지 문을 드나드는 걸음 (CFG.DOOR_WALK)
    // 대시 (Shift): 박차고(0) → 내달려(1·2) → 멈춰 선다(3) — 대시 시간(CFG.DASH_TIME 0.17초)에 한 번
    dash:     { strip: 'dash', frames: [0, 1, 2, 3], fps: 24, loop: false },
    jump:     { strip: 'jump', frames: [0, 1, 2], fps: 12, loop: false },       // 웅크렸다가 → 솟구쳐 → 다리를 접는다
    airJump:  { strip: 'jump', frames: [1, 2], fps: 10, loop: false },          // 공중에서 다시 오를 때 (벽 차기 · 공중 베기 뒤)
    // 2단 점프: 웅크려 → 발밑에 바람 고리를 차고 공중제비 → 몸을 편다
    doubleJump: { strip: 'djump', frames: [0, 1, 2, 3, 4, 5], fps: 14, loop: false },
    fall:     { strip: 'jump', frames: [3], fps: 10, loop: false },
    land:     { strip: 'jump', frames: [0], fps: 10, loop: false },             // 높이서 떨어졌을 때 잠깐 웅크림
    // 낫 3연격: 타마다 자기 프레임을 그 타의 공격 시간(ATTACKS[n].dur)에 맞춰 한 번 재생한다
    attack1:  { strip: 'attack', frames: [1, 2, 3], fps: 14, loop: false },          // 치켜들었다가 → 앞으로 내리베기
    attack2:  { strip: 'attack', frames: [3, 4, 5], fps: 14, loop: false },          // 낮은 자리에서 → 올려 베기
    attack3:  { strip: 'attack', frames: [0, 1, 2, 3, 4, 5], fps: 15, loop: false }, // 크게 내리베고 올려 베기 (뛰어오르며)
    // 연막 분사: 갓 드림을 끌어내려 얼굴을 가린다(0~4) → 분사하는 동안 4~7 반복 → 멈추면 드림을 올린다
    smoke:    { strip: 'smoke', frames: [0, 1, 2, 3, 4, 5, 6, 7], fps: 12, loop: true, loopFrom: 4 },
    smokeEnd: { strip: 'smoke', frames: [6, 3, 1, ['idle', 0]], fps: 14, loop: false },
    hurt:     { strip: 'hit', frames: [0, 1, 2, 3], fps: 12, loop: false },     // 맞고 젖혀진다 (CFG.HURT_LOCK 동안)
    // 죽음 (HP 0): 휘청이다 → 갓이 날아가며 쓰러져 → 엎어진다 (마지막 프레임에 머문다)
    death:    { strip: 'death', frames: [0, 1, 2, 3, 4, 5], fps: 10, loop: false },
    // 다시 일어섬 (사망 → 체크포인트): 웅크린 채 → 몸을 일으켜 → 선다 (CFG.REVIVE_TIME 0.95초 동안, 마지막 프레임에 머문다)
    respawn:  { strip: 'revive', frames: [0, 1, 2, 3, 4, 5], fps: 7, loop: false },
    // 잠입·탈출: 가마·병풍 뒤에 웅크려 숨기 / E를 누르는 동안 핵심 부품을 거듭 내려찍기 (4번째 프레임에 닿는다)
    crouch:   { strip: 'jump', frames: [0], fps: 10, loop: false },
    hack:     { strip: 'attack', frames: [0, 1, 2, 3, 5], fps: 10, loop: true },
    // 벽타기: 그림은 벽을 보고 있다(벽이 오른쪽) — Player.drawFacing이 벽 쪽으로 돌려 그린다
    //  붙어 미끄러질 때는 벽을 짚은 한 프레임(3) · 벽을 차고 오를 때는 뛰어붙어(0) → 손발을 번갈아 뻗는다(1~3)
    wallSlide: { strip: 'wall', frames: [3], fps: 10, loop: false },
    wallClimb: { strip: 'wall', frames: [0, 1, 2, 3], fps: 12, loop: true, loopFrom: 1 },
    mantle:   { strip: 'jump', frames: [1, 0], fps: 10, loop: false },          // 모서리를 잡고 몸을 끌어올렸다가 웅크려 올라선다
    // 돌진 일격 (연기에 갇힌 적 쪽으로 좌클릭): 준비(0) · 달려듦(1) · 베기(2→3)는 Player.updateBlow가 단계마다 직접 고른다
    //  → 마무리: 낫을 휘돌린 끝(4) → 낫을 거두고 선다(5)
    blow:     { strip: 'blow', frames: [0, 1, 2, 3], fps: 20, loop: false },
    blowEnd:  { strip: 'blow', frames: [4, 5], fps: 9, loop: false },
  },
};

// 병사 (일반 · 신병 · 기계 보병이 같은 그림을 색만 바꿔 쓴다 — ASSETS.enemy[변형])
//  원본 줄: 느린 걸음(walk) · 추적(chase) · 공격(attack) · 점프(jump) · 서 있기(idle) · 피격(hit) · 죽음(death)
const ENEMY_SPRITE = {
  src: ENEMY_FRAMES.src,
  strips: ENEMY_FRAMES.strips,
  anims: {
    idle:    { strip: 'idle', frames: [0, 1, 2, 3], fps: 4, loop: true },
    walk:    { strip: 'walk', frames: [0, 1, 2, 3, 4, 5, 6, 7], fps: 8, loop: true },     // 순찰 · 수색 (빠르기에 맞춰 fps를 바꾼다)
    chase:   { strip: 'chase', frames: [0, 1, 2, 3, 4, 5, 6, 7], fps: 12, loop: true },  // 교전 중 쫓기 · 불붙어 날뛰기
    ready:   { strip: 'attack', frames: [0], fps: 10, loop: false },             // 교전 중 멈춰 서서 창을 겨눈 자세 (정면 방어)
    // 찌르기: 예비동작(창을 당긴다) → 찌름 → 거둠 (Guard.updateAttack 단계마다)
    windup:  { strip: 'attack', frames: [0, 1], fps: 5, loop: false },
    thrust:  { strip: 'attack', frames: [2, 3, 4], fps: 22, loop: false },
    recover: { strip: 'attack', frames: [5, 6, 7], fps: 7, loop: false },
    // 점프: 웅크림(1) → 솟구침(2) → 떨어짐(3). 도약 찌르기(CFG.LEAP_*)는 웅크림으로 예고하고, 내려서며 찌른다(공격 4번째 프레임)
    crouch:  { strip: 'jump', frames: [1], fps: 10, loop: false },
    rise:    { strip: 'jump', frames: [2], fps: 10, loop: false },
    fall:    { strip: 'jump', frames: [3], fps: 10, loop: false },
    slam:    { strip: 'attack', frames: [4], fps: 10, loop: false },
    hit:     { strip: 'hit', frames: [0, 1, 2, 3], fps: 16, loop: false },       // 경직 · 방어가 깨져 휘청임
    death:   { strip: 'death', frames: [0, 1, 2, 3, 4, 5, 6, 7], fps: 14, loop: false },
    // 맵 4 기계 보병: 잠든 동안 웅크려 있다가(점프 1번째 프레임) 깨어나며 선다
    kneel:   { strip: 'jump', frames: [1], fps: 10, loop: false },
    stand:   { strip: 'jump', frames: [0], fps: 10, loop: false },
  },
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
  // 재생한 정도 (0 → 1, 마지막 프레임에 머무는 동안은 1)
  get progress() { return this.done ? 1 : Math.min(1, (this.frame + this.time * this.fps) / this.count); }
  // 지금 프레임의 표 { x, y, w, h, ax, ay, 점들 }
  get fr() {
    const f = this.anim.frames[this.frame];
    return Array.isArray(f) ? this.sheet.strips[f[0]][f[1]] : this.sheet.strips[this.anim.strip][f];
  }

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
