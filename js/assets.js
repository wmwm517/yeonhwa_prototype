'use strict';
const ASSETS = {
  img: {},
  sheet: null,     // 연호 스프라이트 시트 (asset/player_sheet.png)
  enemy: {},       // 병사 시트를 색 변형별로 자른 세 장 { base, rookie, mech } (asset/enemy_sheet.png — 위아래로 쌓여 있다)
  tint: {},        // 같은 시트를 한 색으로 칠한 사본 — 같은 소스 사각형으로 플래시·잔상을 그린다
  glow: {},

  load() {
    const list = {
      sheet: PLAYER_SPRITE.src,
      enemySheet: ENEMY_SPRITE.src,
      uiBase: 'asset/ui_slices/ui_base_bars.png',   // HP · 증기 줄만 (모드 박스 줄을 지운 판 — tools/slice_ui.py)
      hpFill: 'asset/ui_slices/hp_fill.png',
      hpLag: 'asset/ui_slices/hp_fill_lag.png',
      steamFill: 'asset/ui_slices/steam_fill.png',
      steamDry: 'asset/ui_slices/steam_fill_dry.png',
      timer: 'asset/timer.png',            // 맵 4 해시계 바늘 (HUD 캔버스에만 그린다)
    };
    // 게임 캔버스에 그리는 그림은 js/asset_embed.js의 data URI로 불러온다 (file://에서도 캔버스가 오염되지 않아
    // 후처리 셰이더가 화면을 읽을 수 있다). PNG를 바꿨다면 `node tools/embed_assets.mjs`로 다시 만들 것
    const embed = typeof ASSET_EMBED !== 'undefined' ? ASSET_EMBED : {};
    const jobs = Object.entries(list).map(([k, src]) => new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => { this.img[k] = im; res(); };
      im.onerror = () => rej(new Error('이미지를 불러오지 못했습니다: ' + src));
      im.src = embed[src] || src;
    }));
    return Promise.all(jobs).then(() => this.build());
  },

  // 단색 실루엣 (피격 플래시·잔상). 픽셀을 읽지 않으므로 file:// 에서도 동작
  silhouette(img, color) {
    const [c, x] = U.makeCanvas(img.width, img.height);
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = color;
    x.fillRect(0, 0, img.width, img.height);
    return c;
  },

  build() {
    const s = (this.sheet = this.img.sheet);
    this.tint.white = this.silhouette(s, '#ffffff');
    this.tint.violet = this.silhouette(s, '#9a6ad0');
    this.tint.red = this.silhouette(s, '#e0304a');
    this.tint.cream = this.silhouette(s, '#f3e2cc');
    this.tint.shade = this.silhouette(s, '#0a0610');   // 스테이지 문 안 어둠 속 실루엣 (js/flow.js)
    // 병사: 변형마다 한 블록씩 잘라 둔다 — 프레임 표의 사각형을 그대로 쓸 수 있게
    const es = this.img.enemySheet, H = ENEMY_FRAMES.block;
    for (const [k, y] of Object.entries(ENEMY_FRAMES.variants)) {
      const [c, x] = U.makeCanvas(es.width, H);
      x.drawImage(es, 0, y, es.width, H, 0, 0, es.width, H);
      this.enemy[k] = c;
    }
    this.glow.orange = U.glowSprite('255,150,60');
    this.glow.red = U.glowSprite('255,40,60');
    this.glow.white = U.glowSprite('255,235,220');
    this.glow.violet = U.glowSprite('190,140,255');
    this.glow.moon = U.glowSprite('255,225,205', 160);
  },
};
