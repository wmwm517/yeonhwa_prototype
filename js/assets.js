'use strict';
const ASSETS = {
  img: {},
  sheet: null,     // 연호 스프라이트 시트 (번진 픽셀을 지운 사본)
  tint: {},        // 같은 시트를 한 색으로 칠한 사본 — 같은 소스 사각형으로 플래시·잔상을 그린다
  glow: {},

  load() {
    const list = {
      sheet: REAPER.src,
      uiBase: 'asset/ui_slices/ui_base.png',
      hpFill: 'asset/ui_slices/hp_fill.png',
      hpLag: 'asset/ui_slices/hp_fill_lag.png',
      steamFill: 'asset/ui_slices/steam_fill.png',
      steamDry: 'asset/ui_slices/steam_fill_dry.png',
      modeSmoke: 'asset/ui_slices/mode_smoke_on.png',
      modeScythe: 'asset/ui_slices/mode_scythe_on.png',
    };
    const jobs = Object.entries(list).map(([k, src]) => new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => { this.img[k] = im; res(); };
      im.onerror = () => rej(new Error('이미지를 불러오지 못했습니다: ' + src));
      im.src = src;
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
    const s = (this.sheet = cleanSheet(this.img.sheet, REAPER));
    this.tint.white = this.silhouette(s, '#ffffff');
    this.tint.violet = this.silhouette(s, '#9a6ad0');
    this.tint.red = this.silhouette(s, '#e0304a');
    this.tint.cream = this.silhouette(s, '#f3e2cc');
    this.glow.orange = U.glowSprite('255,150,60');
    this.glow.red = U.glowSprite('255,40,60');
    this.glow.white = U.glowSprite('255,235,220');
    this.glow.violet = U.glowSprite('190,140,255');
    this.glow.moon = U.glowSprite('255,225,205', 160);
  },
};
