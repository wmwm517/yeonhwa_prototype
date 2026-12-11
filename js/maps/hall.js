'use strict';
// ─────────────────────────────────────────────────────────────
// 맵 3 — 기화궁 내전 · 앙부일구 회랑 (스토리보드 CUT 07 '궁궐 내부')
// 창호 너머 등불이 비치는 대전 안: 붉은 기둥과 단청, 위층 회랑, 책가도와 일월오봉도,
// 그리고 왕실 제어 장치(붉은 핵)를 단 거대한 앙부일구 기계
// ─────────────────────────────────────────────────────────────
const HD = {
  wood: '#3a2216', woodHi: '#6a4028', woodMid: '#4e2e1c', woodDk: '#22130c',
  floor: '#5a341f', floorHi: '#b07a48', floorMid: '#7a4a2c', floorDk: '#3a2114', seam: '#2a170d',
  lac: '#7a1e1a', lacHi: '#a8342a', lacMid: '#8e2a22', lacDk: '#4a100e',
  stone: '#5c4a3e', stoneHi: '#7e6a5a', stoneLo: '#3a2e26', stoneDk: '#4a3c32',
  gold: '#b8893a', goldHi: '#e8c070', goldDk: '#6e5022',
  green: '#2e6a56', greenHi: '#4e9a7c', greenDk: '#1c4436', blue: '#2c4a7a', red: '#b0302a',
  bronze: '#3a2a1c', bronzeHi: '#7a5a34', bronzeDk: '#1c120a', bronzeMid: '#54402a',
};
const HALL_SKY = ['#070403', '#0a0604', '#0e0805', '#120a06', '#160c08', '#1b0f09', '#20120b', '#25150c', '#2b180e', '#311b10', '#371e11', '#3e2213'];
const HALL_MID_GEAR = ['#3e2c1a', '#6e5232', '#1e140c'];
const DIAL_GEAR = ['#5a4228', '#9a7a48', '#2a1c10'];

// 작은 한자 한 글자를 픽셀처럼 또렷하게 (글꼴을 그린 뒤 알파를 문턱값으로 자른다)
function pixelGlyph(ctx, ch, cx, cy, size, color) {
  const n = size * 2;
  const [c, x] = U.makeCanvas(n, n);
  x.font = `700 ${size}px "Batang", "바탕", "AppleMyungjo", "Nanum Myeongjo", serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = '#fff';
  x.fillText(ch, n / 2, n / 2 + 1);
  try {
    const im = x.getImageData(0, 0, n, n), d = im.data;
    const v = parseInt(color.slice(1), 16);
    for (let i = 0; i < d.length; i += 4) {
      const on = d[i + 3] > 110;
      d[i] = v >> 16; d[i + 1] = (v >> 8) & 255; d[i + 2] = v & 255; d[i + 3] = on ? 255 : 0;
    }
    x.putImageData(im, 0, 0);
  } catch (e) {
    x.clearRect(0, 0, n, n);
    x.fillStyle = color;
    x.fillRect(n / 2 - 2, n / 2 - 2, 4, 4);
  }
  ctx.drawImage(c, Math.round(cx - n / 2), Math.round(cy - n / 2));
}

// 타원 윤곽 (혼천의 고리 등)
function ellipseDots(ctx, cx, cy, rx, ry, col, a0 = 0, a1 = TAU) {
  ctx.fillStyle = col;
  const step = 1 / Math.max(rx, ry, 1);
  for (let a = a0; a <= a1; a += step) ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1);
}

class HallLevel extends Level {
  build() {
    this.kit = KIT.hall;   // 기단 · 병풍 벽 · 승강판 · 잔교 · 불씨 도랑 색 (js/stage.js)
    this.ventColor = '#d8c0a4';
    this.sky = this.buildSky();
    this.far = this.buildFar();
    this.mid = this.buildMid();
    this.fog = this.buildFog();
    this.world = this.buildWorld();
  }

  // ── 배경 생성 ──────────────────────────────────────────
  buildSky() {   // 천장 쪽 어둠
    const [c, x] = U.makeCanvas(960, 540);
    ditherGradient(x, 960, 540, HALL_SKY, 1.0);
    return c;
  }

  // 등불이 비치는 창호지 + 띠살 창살
  lattice(x, x0, y0, w, h, lit) {
    PX.rect(x, x0 - 3, y0 - 3, w + 6, h + 6, '#1e1008');
    const P = lit ? ['#4a2a12', '#6a3c1a', '#8a5222', '#a8682a'] : ['#1e1008', '#22130a', '#26160c', '#2a180d'];
    PX.rect(x, x0, y0, w, h, P[0]);
    for (let yy = 0; yy < h; yy++) {
      const v = (yy / h - 0.55) / 0.55;
      const k = Math.max(0, 1 - v * v);
      for (let lv = 1; lv < 4; lv++) {
        const hw = (w / 2) * Math.sqrt(k) * (1.1 - lv * 0.25);
        if (hw < 1) continue;
        x.fillStyle = P[lv];
        x.fillRect(Math.round(x0 + w / 2 - hw), y0 + yy, Math.round(hw * 2), 1);
      }
    }
    for (let gx = x0 + 3; gx < x0 + w; gx += 6) PX.rect(x, gx, y0, 1, h, '#24120a');
    for (const f of [0.1, 0.5, 0.9]) {
      const gy2 = Math.round(y0 + h * f);
      for (let k = -4; k <= 4; k += 4) PX.rect(x, x0, gy2 + k, w, 1, '#24120a');
    }
    const leaves = w > 100 ? 4 : 2;
    for (let i = 1; i < leaves; i++) PX.rect(x, Math.round(x0 + (w * i) / leaves) - 1, y0, 2, h, '#180c06');
  }

  // 안쪽 벽: 고창과 분합문에 등불 (CUT 07 오른쪽 위 창)
  buildFar() {
    const W = 2400;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(5150);
    PX.rect(x, 0, 40, W, 500, '#160c08');
    const bay = 200;
    for (let bx = 0; bx < W; bx += bay) {
      this.lattice(x, bx + 32, 70, bay - 44, 62, r() < 0.8);
      this.lattice(x, bx + 36, 182, bay - 52, 188, r() < 0.88);
      PX.rect(x, bx + 36, 373, bay - 52, 13, '#24140c');
      PX.rect(x, bx + 40, 376, bay - 60, 7, '#1a0e08');
    }
    PX.rect(x, 0, 40, W, 16, '#1a0e09');
    PX.rect(x, 0, 142, W, 30, '#1a0e09');
    PX.rect(x, 0, 148, W, 3, '#1e3a30');
    PX.rect(x, 0, 163, W, 2, '#3e2a14');
    for (let bx = 0; bx < W; bx += bay) {
      PX.rect(x, bx, 40, 22, 500, '#23100b');
      PX.rect(x, bx + 2, 40, 3, 500, '#33170f');
    }
    PX.rect(x, 0, 386, W, 154, '#110906');
    PX.rect(x, 0, 386, W, 1, '#2a1a10');
    return c;
  }

  // 큰 기둥과 창방, 기둥 사이 장면들(책가도 · 보일러 · 깃발 · 태엽 · 일월오봉도), 빛줄기
  buildMid() {
    const W = 2400;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(2727);
    this.midGears = [];
    this.midPlumes = [];
    const base = 432;

    const shelf = (x0, w) => {     // 책가도: 책 · 백자 · 두루마리 · 혼천의
      const sw = Math.min(w - 40, r.int(130, 168)), sx = Math.round(x0 + (w - sw) / 2), top = base - r.int(220, 250);
      PX.rect(x, sx, top, sw, base - top, '#20110a');
      PX.rect(x, sx - 5, top - 7, sw + 10, 7, '#3a2214');
      PX.rect(x, sx - 5, top - 7, sw + 10, 1, '#5a3a22');
      const rows = 5, rh = (base - top - 16) / rows;
      for (let i = 0; i < rows; i++) {
        const yb = Math.round(top + 8 + (i + 1) * rh);
        let ix = sx + 5;
        while (ix < sx + sw - 16) {
          const kind = r.pick(['books', 'books', 'books', 'vase', 'scroll', 'books', 'box', 'sphere', 'books', 'scroll', 'vase', 'books']);
          if (kind === 'books') {
            const n = r.int(3, 6);
            for (let k = 0; k < n && ix < sx + sw - 8; k++) {
              const bh = r.int(Math.round(rh * 0.45), Math.round(rh * 0.8)), bw = r.int(3, 5);
              PX.rect(x, ix, yb - bh, bw, bh, r.pick(['#4e1a16', '#1c3442', '#26402a', '#5e4220', '#34263e']));
              PX.rect(x, ix, yb - bh + 2, bw, 1, '#7a5a32');
              ix += bw;
            }
            ix += 4;
          } else if (kind === 'vase') {
            const vh = Math.round(rh * 0.68);
            PX.circle(x, ix + 6, yb - Math.round(vh * 0.38), 6, '#8e8a80');
            PX.rect(x, ix + 3, yb - vh, 6, vh - 4, '#8e8a80');
            PX.rect(x, ix + 4, yb - Math.round(vh * 0.5), 5, 2, '#2a3e62');
            PX.rect(x, ix + 2, yb - 3, 9, 3, '#6e6a62');
            ix += 16;
          } else if (kind === 'scroll') {
            for (let k = 0; k < 3; k++) { PX.circle(x, ix + 4 + k * 6, yb - 4, 3, '#a8986e'); PX.rect(x, ix + 4 + k * 6, yb - 4, 1, 1, '#5a4a30'); }
            ix += 22;
          } else if (kind === 'sphere') {
            const rr = Math.max(5, Math.round(rh * 0.34)), cx = ix + rr + 2, cy = yb - rr - 4;
            ellipseDots(x, cx, cy, rr, rr, '#8a6a3a');
            ellipseDots(x, cx, cy, rr, Math.round(rr * 0.35), '#a8844a');
            ellipseDots(x, cx, cy, Math.round(rr * 0.4), rr, '#6e5230');
            PX.rect(x, cx - 1, cy + rr, 2, 4, '#6e5230');
            PX.rect(x, cx - 4, yb - 1, 8, 1, '#6e5230');
            ix += rr * 2 + 10;
          } else {
            PX.rect(x, ix, yb - 10, 14, 10, '#4a2216');
            PX.rect(x, ix + 5, yb - 7, 4, 3, '#7a5a2a');
            ix += 18;
          }
        }
        PX.rect(x, sx, yb, sw, 3, '#4a2c18');
        PX.rect(x, sx, yb, sw, 1, '#6a4428');
      }
      PX.rect(x, sx - 5, top, 5, base - top, '#3a2214');
      PX.rect(x, sx + sw, top, 5, base - top, '#2a180e');
    };

    const boiler = (x0, w) => {    // 구리 보일러: 압력계 · 밸브 · 아궁이 불빛
      const bw = r.int(72, 96), bx = Math.round(x0 + (w - bw) / 2), bh = r.int(160, 200), top = base - bh;
      PX.rect(x, bx + Math.round(bw * 0.3), 56, 9, top - 40, '#33200f');
      PX.rect(x, bx + Math.round(bw * 0.3), 56, 2, top - 40, '#5a3a1c');
      for (let yy = 90; yy < top; yy += 60) PX.rect(x, bx + Math.round(bw * 0.3) - 2, yy, 13, 4, '#4a3018');
      PX.circle(x, bx + bw / 2, top + bw / 2, bw / 2, '#4a2a18');
      PX.rect(x, bx, top + bw / 2, bw, bh - bw / 2, '#4a2a18');
      PX.rect(x, bx, top + bw / 2, 4, bh - bw / 2, '#6a3e22');
      PX.rect(x, bx + bw - 5, top + bw / 2, 5, bh - bw / 2, '#2a160c');
      for (const f of [0.46, 0.66, 0.86]) {
        const yy = Math.round(top + bh * f);
        PX.rect(x, bx, yy, bw, 3, '#6a4a26');
        for (let k = bx + 4; k < bx + bw - 2; k += 7) PX.rect(x, k, yy + 1, 1, 1, '#a07a40');
      }
      const gx = bx + Math.round(bw / 2), gy2 = Math.round(top + bh * 0.56);
      PX.circle(x, gx, gy2, 10, '#6a4a26');
      PX.circle(x, gx, gy2, 8, '#b8a888');
      PX.line(x, gx, gy2, gx + 5, gy2 - 4, '#5a1a10', 1);
      PX.rect(x, gx - 13, base - 30, 26, 22, '#160a05');
      PX.rect(x, gx - 10, base - 25, 20, 13, '#a8481a');
      PX.rect(x, gx - 7, base - 21, 14, 6, '#e8902a');
      this.midPlumes.push({ x: bx + Math.round(bw * 0.72), y: top + 8, s: 0.55 });
    };

    const banner = (x0, w) => {    // 붉은 깃발 (해 문양)
      const n = r.int(1, 2);
      for (let i = 0; i < n; i++) {
        const bw = 32, bx = Math.round(x0 + (w * (i + 1)) / (n + 1) - bw / 2), bh = r.int(170, 220), top = 62;
        PX.rect(x, bx - 5, top, bw + 10, 4, '#3a2214');
        PX.rect(x, bx, top + 4, bw, bh, '#561416');
        PX.rect(x, bx, top + 4, 2, bh, '#741e1c');
        PX.rect(x, bx + 3, top + 4, 1, bh, '#7a5a2a');
        PX.rect(x, bx + bw - 4, top + 4, 1, bh, '#7a5a2a');
        PX.rect(x, bx, top + 4, bw, 3, '#8a6a2a');
        PX.circle(x, bx + bw / 2, top + 46, 9, '#8a6a2a');
        PX.circle(x, bx + bw / 2, top + 46, 7, '#561416');
        PX.circle(x, bx + bw / 2, top + 46, 4, '#a07a32');
        for (let k = top + 70; k < top + bh - 10; k += 22) PX.rect(x, bx + 10, k, bw - 20, 2, '#6e2a20');
        PX.poly(x, [[bx, top + 4 + bh], [bx + bw, top + 4 + bh], [bx + bw, top + bh + 14], [bx + bw / 2, top + bh + 6], [bx, top + bh + 14]], '#561416');
      }
    };

    const clockwork = (x0, w) => { // 벽 태엽 장치 (톱니는 매 프레임 돈다)
      const cx = Math.round(x0 + w / 2), cy = r.int(230, 290);
      PX.rect(x, cx - 66, cy - 76, 132, 152, '#24170c');
      PX.rect(x, cx - 66, cy - 76, 132, 2, '#4a3420');
      PX.rect(x, cx - 66, cy - 76, 2, 152, '#3a2818');
      for (const [dx, dy] of [[-58, -68], [56, -68], [-58, 68], [56, 68]]) PX.circle(x, cx + dx, cy + dy, 3, '#6a5030');
      PX.rect(x, cx - 6, cy + 76, 12, base - cy - 76, '#33200f');
      PX.rect(x, cx - 6, cy + 76, 2, base - cy - 76, '#5a3a1c');
      this.midGears.push({ x: cx - 20, y: cy - 16, r: 34, teeth: 14, spd: 0.4 });
      this.midGears.push({ x: cx + 31, y: cy + 26, r: 22, teeth: 10, spd: -0.62 });
      this.midGears.push({ x: cx + 30, y: cy - 44, r: 14, teeth: 8, spd: -0.97 });
    };

    const ilwol = (x0, w) => {     // 일월오봉도 병풍
      const sw = Math.min(w - 36, 236), sx = Math.round(x0 + (w - sw) / 2), sh = 150, top = base - sh - 6;
      PX.rect(x, sx - 4, top - 4, sw + 8, sh + 10, '#2a160c');
      PX.rect(x, sx, top, sw, sh, '#16243a');
      PX.rect(x, sx, top + Math.round(sh * 0.55), sw, Math.round(sh * 0.45), '#1a2a3e');
      PX.circle(x, sx + sw * 0.8, top + 26, 10, '#a0302a');
      PX.circle(x, sx + sw * 0.2, top + 26, 10, '#b8b0a0');
      const peaks = [[0.5, 0.2], [0.29, 0.38], [0.71, 0.38], [0.1, 0.56], [0.9, 0.56]];
      for (const [u, hg] of peaks) {
        const px = sx + sw * u, py = top + sh * hg, foot = top + sh * 0.76;
        PX.poly(x, [[px, py], [px + 46, foot], [px - 46, foot]], '#1a3e30');
        PX.poly(x, [[px, py], [px + 14, py + 26], [px - 4, py + 30]], '#2c5a44');
        PX.rect(x, px - 1, py, 2, 2, '#4a7a5a');
      }
      for (const u of [0.06, 0.94]) {
        const px = Math.round(sx + sw * u);
        PX.rect(x, px - 1, top + 40, 3, sh * 0.5, '#7a2a1e');
        for (let k = 0; k < 4; k++) PX.rect(x, px - 8 + (k % 2) * 4, top + 44 + k * 14, 14, 5, '#1e3e2c');
      }
      const wy = Math.round(top + sh * 0.76);
      PX.rect(x, sx, wy, sw, sh - (wy - top), '#1a2e4c');
      for (let yy = wy + 4; yy < top + sh - 2; yy += 8) {
        for (let k = sx + ((yy >> 3) % 2) * 6; k < sx + sw - 6; k += 12) { PX.rect(x, k, yy, 6, 1, '#4a6a8a'); PX.rect(x, k + 1, yy - 1, 3, 1, '#6a8aa8'); }
      }
      for (let i = 1; i < 6; i++) PX.rect(x, Math.round(sx + (sw * i) / 6), top, 1, sh, '#0e0806');
      PX.rect(x, sx - 4, top - 4, sw + 8, 1, '#5a3a22');
    };

    const bayW = 300;
    const order = ['shelf', 'boiler', 'ilwol', 'banner', 'clockwork', 'shelf', 'banner', 'boiler'];
    const make = { shelf, boiler, ilwol, banner, clockwork };
    for (let bx = 0, i = 0; bx < W; bx += bayW, i++) make[order[i % order.length]](bx + 34, bayW - 34);
    // 큰 기둥 (둥근 붉은 기둥, 단청 주두, 주춧돌) — 바닥 광택에 비친 그림자
    PX.rect(x, 0, base, W, 540 - base, '#1a0e08');
    for (let bx = 0; bx < W; bx += bayW) {
      const px = bx + 2, w = 30;
      PX.rect(x, px, 58, w, base - 58, '#4a1612');
      PX.rect(x, px + 3, 58, 4, base - 58, '#6a2218');
      PX.rect(x, px + 8, 58, 2, base - 58, '#5a1c16');
      PX.rect(x, px + w - 7, 58, 7, base - 58, '#300e0a');
      PX.rect(x, px - 4, 58, w + 8, 14, '#1e3c30');
      PX.rect(x, px - 4, 58, w + 8, 1, '#3a6a54');
      PX.rect(x, px - 4, 67, w + 8, 2, '#7a5a2a');
      PX.rect(x, px - 6, base - 10, w + 12, 10, '#3a2c24');
      PX.rect(x, px - 6, base - 10, w + 12, 1, '#5a4636');
      x.globalAlpha = 0.25;
      PX.rect(x, px, base + 1, w, 40, '#4a1612');
      x.globalAlpha = 1;
    }
    // 창방 (단청) — 위는 어두운 천장
    PX.rect(x, 0, 0, W, 30, '#0c0705');
    PX.rect(x, 0, 30, W, 28, '#1c3a2e');
    PX.rect(x, 0, 30, W, 1, '#3a6a54');
    PX.rect(x, 0, 33, W, 1, '#6e5022');
    PX.rect(x, 0, 54, W, 1, '#6e5022');
    PX.rect(x, 0, 56, W, 2, '#100806');
    for (let i = 0; i < W; i += 150) {
      PX.rect(x, i + 40, 36, 70, 16, '#1c2a46');
      PX.rect(x, i + 38, 36, 2, 16, '#8a6a2a');
      PX.rect(x, i + 110, 36, 2, 16, '#8a6a2a');
      PX.circle(x, i + 75, 44, 6, '#7a2420');
      PX.circle(x, i + 75, 44, 3, '#a07a32');
    }
    // 고창에서 내려오는 빛줄기
    for (let k = 0; k < 9; k++) {
      const sx = r() * W, sw = r.int(26, 58);
      x.globalAlpha = r.range(0.04, 0.075);
      PX.poly(x, [[sx, 58], [sx + sw, 58], [sx + sw + 150, base], [sx + 150, base]], '#ffc27a');
    }
    x.globalAlpha = 1;
    return c;
  }

  buildFog() {
    const [c, x] = U.makeCanvas(4, 540);
    const g = x.createLinearGradient(0, 0, 0, 540);
    g.addColorStop(0, 'rgba(255,170,90,0)');
    g.addColorStop(0.35, 'rgba(255,170,90,0.03)');
    g.addColorStop(0.7, 'rgba(255,160,80,0.09)');
    g.addColorStop(0.82, 'rgba(200,110,50,0.14)');
    g.addColorStop(1, 'rgba(40,16,6,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 540);
    return c;
  }

  // ── 월드 정적 레이어 (배우 뒤) ─────────────────────────
  // 여러 층 궁궐: 꼭대기 대들보 · 위층 회랑 · 대청마루 · 지하 기계실 · 맨 아래 불씨 도랑.
  // 층 마루 · 기단(장대석) · 병풍 벽 · 관문 탑은 stage.js 키트가, 회랑 · 반닫이 · 앙부일구 · 천장은 여기서 그린다
  buildWorld() {
    const W = this.width, H = this.height, gy = this.groundY, D = this.D, K = this.kit;
    const [c, x] = U.makeCanvas(W, H);
    for (const b of D.backs || []) this.drawKitBack(x, b, K);   // 지하 기계실 · 대청 아래 방
    this.drawDial(x, D.dial, D.dial.base == null ? gy : D.dial.base);
    for (const p of D.walkways) if (!p.crumble) this.drawGallery(x, p, (sx) => this.surfaceBelow(sx, p.y + 20).y);
    this.drawFloor(x, W, gy);
    this.bakeKit(x);
    for (const v of this.vents) {   // 바닥 증기 구멍 (층마다)
      const vx = v.x, fy = v.y;
      PX.rect(x, vx - 15, fy + 31, 30, 16, '#140a06');
      PX.rect(x, vx - 16, fy + 30, 32, 1, HD.gold);
      for (let k = vx - 12; k < vx + 12; k += 4) PX.rect(x, k, fy + 32, 2, 14, '#5e4420');
    }
    for (const cr of D.crates) for (let s = 0; s < cr.stack; s++) this.drawChest(x, cr.x, (cr.y == null ? gy : cr.y) - 46 * (s + 1));
    this.drawCeiling(x, W);
    this.bakeTallFrame(x, K, [{ left: 0, y: D.doors.entry.y, dir: 1 }, { left: W - 72, y: D.doors.exit.y, dir: -1 }]);
    return c;
  }

  // 거대 앙부일구: 받침대 · 청동 테 · 12시진 글자 · 시각선/절기선. 바늘과 붉은 핵은 drawProps()
  drawDial(x, d, gy) {
    const { x: cx, y: cy, r: R } = d;
    PX.rect(x, cx - 100, gy - 14, 200, 14, HD.stoneDk);
    PX.rect(x, cx - 100, gy - 14, 200, 2, HD.stoneHi);
    PX.rect(x, cx - 76, gy - 32, 152, 18, HD.stone);
    PX.rect(x, cx - 76, gy - 32, 152, 2, HD.stoneHi);
    for (let i = cx - 70; i < cx + 70; i += 20) PX.rect(x, i, gy - 28, 1, 12, HD.stoneLo);
    PX.line(x, cx - 64, gy - 32, cx - 30, cy + R + 2, HD.bronzeMid, 7);
    PX.line(x, cx + 64, gy - 32, cx + 30, cy + R + 2, HD.bronzeMid, 7);
    PX.line(x, cx - 62, gy - 34, cx - 29, cy + R, HD.bronzeHi, 1);
    PX.rect(x, cx - 9, cy + R, 18, gy - 32 - cy - R, HD.bronzeMid);
    PX.rect(x, cx - 9, cy + R, 3, gy - 32 - cy - R, HD.bronzeHi);
    PX.circle(x, cx, cy, R + 17, HD.bronzeDk);
    PX.circle(x, cx, cy, R + 15, HD.bronzeHi);
    PX.circle(x, cx, cy, R + 13, HD.bronze);
    PX.circle(x, cx, cy, R + 1, HD.bronzeDk);
    PX.circle(x, cx, cy, R, '#24180e');
    PX.circle(x, cx, cy, R - 3, '#2c1e12');
    // 시각선 (경선) · 절기선 (위선) — 반구 그릇을 위에서 본 격자
    for (let k = -6; k <= 6; k++) {
      const rx = Math.abs(Math.sin((k * Math.PI) / 14)) * (R - 3);
      if (rx < 1) { PX.rect(x, cx, cy - R + 3, 1, 2 * R - 6, '#7a5a2c'); continue; }
      ellipseDots(x, cx, cy, rx, R - 3, '#5e4424', k < 0 ? Math.PI / 2 : -Math.PI / 2, k < 0 ? Math.PI * 1.5 : Math.PI / 2);
    }
    for (let k = -6; k <= 6; k++) {
      const yy = cy + Math.round((k * (R - 3)) / 7);
      const hw = Math.sqrt(Math.max(0, (R - 3) ** 2 - (yy - cy) ** 2));
      PX.rect(x, cx - hw, yy, hw * 2, 1, k === 0 ? '#a07a3a' : '#4e3a20');
    }
    const g = x.createRadialGradient(cx - R * 0.35, cy - R * 0.4, 4, cx - R * 0.35, cy - R * 0.4, R * 1.2);
    g.addColorStop(0, 'rgba(255,200,120,0.2)');
    g.addColorStop(1, 'rgba(255,200,120,0)');
    x.save();
    x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.clip();
    x.fillStyle = g; x.fillRect(cx - R, cy - R, R * 2, R * 2);
    x.restore();
    // 테두리 눈금과 12시진
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU - Math.PI / 2, major = i % 4 === 0;
      const r0 = R + 2, r1 = major ? R + 13 : R + 5;
      PX.line(x, cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, major ? HD.goldHi : HD.goldDk, 1);
    }
    const glyphs = '子丑寅卯辰巳午未申酉戌亥';
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI / 2 + ((i + 0.5) / 12) * TAU;
      pixelGlyph(x, glyphs[i], cx + Math.cos(a) * (R + 8), cy + Math.sin(a) * (R + 8), 10, HD.goldHi);
    }
  }

  // 1층 마루 뒤 계자난간 (맵 5 TempleLevel이 물려받아 쓴다)
  drawRailing(x, W, gy) {
    const top = gy - 30;
    for (let i = 0; i < W; i += 56) {
      PX.rect(x, i + 4, gy - 14, 48, 10, HD.lacDk);
      PX.rect(x, i + 10, gy - 12, 36, 6, '#2a0a08');
      PX.rect(x, i + 26, top + 3, 4, gy - 17 - top, HD.lac);
      PX.rect(x, i + 22, top + 3, 12, 2, HD.lac);
      PX.rect(x, i + 26, top + 3, 1, gy - 17 - top, HD.lacHi);
    }
    PX.rect(x, 0, gy - 16, W, 2, HD.lacMid);
    PX.rect(x, 0, gy - 4, W, 4, HD.lacDk);
    PX.rect(x, 0, top, W, 3, HD.lacMid);
    PX.rect(x, 0, top, W, 1, HD.lacHi);
    for (let i = 0; i < W; i += 112) {
      PX.rect(x, i - 3, top - 6, 6, gy - top + 6, HD.lac);
      PX.rect(x, i - 3, top - 6, 1, gy - top + 6, HD.lacHi);
      PX.rect(x, i - 4, top - 9, 8, 3, HD.goldHi);
    }
  }

  // 위층 회랑: 둥근 붉은 기둥, 단청 띠, 계자난간, 아래에 청사초롱
  // foot: 기둥이 내려가 닿는 높이 (숫자, 또는 기둥 x → 그 아래 층 높이)
  drawGallery(x, p, foot) {
    const y = p.y, len = p.x2 - p.x1, footAt = typeof foot === 'function' ? foot : () => foot;
    const n = Math.max(2, Math.round((len - 32) / 150) + 1);
    const sup = [];
    for (let i = 0; i < n; i++) sup.push(Math.round(p.x1 + 16 + ((len - 32) * i) / (n - 1)));
    for (let i = 0; i < sup.length - 1; i++) drawChungsa(x, Math.round((sup[i] + sup[i + 1]) / 2), y + 15, 8, this.hangLanterns);
    for (const sx of sup) {
      const gy = footAt(sx);
      PX.rect(x, sx - 8, y + 14, 16, gy - y - 14, HD.lac);
      PX.rect(x, sx - 8, y + 14, 3, gy - y - 14, HD.lacHi);
      PX.rect(x, sx - 3, y + 14, 2, gy - y - 14, HD.lacMid);
      PX.rect(x, sx + 5, y + 14, 3, gy - y - 14, HD.lacDk);
      PX.rect(x, sx - 10, y + 14, 20, 7, HD.green);
      PX.rect(x, sx - 10, y + 14, 20, 1, HD.greenHi);
      PX.rect(x, sx - 10, y + 19, 20, 2, HD.gold);
      PX.rect(x, sx - 12, gy - 8, 24, 8, HD.stone);
      PX.rect(x, sx - 12, gy - 8, 24, 1, HD.stoneHi);
      PX.poly(x, [[sx - 8, y + 14], [sx - 22, y + 14], [sx - 8, y + 30]], HD.greenDk);
      PX.poly(x, [[sx + 8, y + 14], [sx + 22, y + 14], [sx + 8, y + 30]], HD.greenDk);
    }
    for (let i = p.x1 + 3; i < p.x2 - 3; i += 7) PX.rect(x, i, y - 14, 2, 12, HD.lacDk);
    PX.rect(x, p.x1, y - 15, len, 2, HD.lac);
    for (let i = p.x1; i <= p.x2; i += 40) {
      const px = Math.min(i, p.x2 - 4);
      PX.rect(x, px, y - 26, 4, 26, HD.lac);
      PX.rect(x, px, y - 26, 1, 26, HD.lacHi);
      PX.rect(x, px - 1, y - 29, 6, 3, HD.goldHi);
    }
    PX.rect(x, p.x1, y - 24, len, 3, HD.lacMid);
    PX.rect(x, p.x1, y - 24, len, 1, HD.lacHi);
    PX.rect(x, p.x1, y, len, 2, HD.floorHi);
    PX.rect(x, p.x1, y + 2, len, 2, HD.floorMid);
    PX.rect(x, p.x1, y + 4, len, 6, HD.floor);
    for (let i = p.x1; i < p.x2; i += 24) PX.rect(x, i, y + 4, 1, 6, HD.seam);
    PX.rect(x, p.x1, y + 10, len, 4, HD.green);
    for (let i = p.x1 + 6; i < p.x2 - 4; i += 16) PX.rect(x, i, y + 11, 6, 2, HD.red);
    PX.rect(x, p.x1, y + 14, len, 1, '#120804');
    PX.rect(x, p.x1 - 6, y - 2, 6, 16, HD.lac);
    PX.rect(x, p.x2, y - 2, 6, 16, HD.lac);
  }

  // 대청마루 · 머름 단청 · 돌 기단과 황동 증기관
  drawFloor(x, W, gy) {
    const H = this.height;
    PX.rect(x, 0, gy + 28, W, H - gy - 28, HD.stoneDk);
    for (let yy = gy + 30, row = 0; yy < H; yy += 12, row++) {
      PX.rect(x, 0, yy, W, 1, HD.stoneLo);
      for (let i = row % 2 ? 0 : 30; i < W; i += 60) PX.rect(x, i, yy, 1, 12, HD.stoneLo);
    }
    PX.rect(x, 0, gy + 28, W, 1, HD.stoneHi);
    const py = gy + 54;
    PX.rect(x, 0, py, W, 9, '#6e5022');
    PX.rect(x, 0, py, W, 2, '#b8893a');
    PX.rect(x, 0, py + 7, W, 2, '#3a2810');
    for (let i = 30; i < W; i += 140) { PX.rect(x, i, py - 2, 6, 13, '#8a6a32'); PX.rect(x, i + 1, py - 1, 1, 11, '#c8a050'); }
    PX.rect(x, 0, gy, W, 2, HD.floorHi);
    PX.rect(x, 0, gy + 2, W, 3, HD.floorMid);
    PX.rect(x, 0, gy + 5, W, 7, HD.floor);
    for (let i = 0; i < W; i += 64) PX.rect(x, i, gy + 2, 3, 10, HD.floorDk);
    for (let i = 0; i < W; i += 16) PX.rect(x, i, gy + 5, 1, 7, HD.seam);
    PX.rect(x, 0, gy + 12, W, 2, HD.goldDk);
    PX.rect(x, 0, gy + 14, W, 12, HD.green);
    PX.rect(x, 0, gy + 14, W, 1, HD.greenHi);
    for (let i = 0; i < W; i += 72) {
      const cx = i + 36, cy = gy + 20;
      PX.rect(x, i, gy + 14, 2, 12, HD.greenDk);
      PX.rect(x, cx - 14, cy - 3, 28, 7, HD.blue);
      PX.circle(x, cx, cy, 4, HD.red);
      PX.rect(x, cx - 1, cy - 1, 2, 2, HD.goldHi);
      PX.rect(x, cx - 16, cy - 3, 1, 7, HD.goldHi);
      PX.rect(x, cx + 15, cy - 3, 1, 7, HD.goldHi);
    }
    PX.rect(x, 0, gy + 26, W, 2, HD.woodDk);
  }

  // 상자 대신 반닫이 (옻칠 궤, 황동 장석)
  drawChest(x, left, top) {
    const s = 46;
    PX.rect(x, left, top, s, s, '#26120a');
    PX.rect(x, left + 2, top + 2, s - 4, s - 4, '#4a2616');
    for (let yy = top + 6; yy < top + s - 4; yy += 5) PX.rect(x, left + 3, yy, s - 6, 1, '#40200f');
    PX.rect(x, left + 2, top + 2, s - 4, 1, '#7a4a2a');
    PX.rect(x, left + 2, top + 18, s - 4, 2, '#26120a');
    for (const [ox, oy, sx, sy] of [[0, 0, 1, 1], [s, 0, -1, 1], [0, s, 1, -1], [s, s, -1, -1]]) {
      PX.rect(x, sx > 0 ? left + ox : left + ox - 9, sy > 0 ? top + oy : top + oy - 2, 9, 2, HD.gold);
      PX.rect(x, sx > 0 ? left + ox : left + ox - 2, sy > 0 ? top + oy : top + oy - 9, 2, 9, HD.gold);
    }
    for (const hx of [left + 9, left + 33]) { PX.rect(x, hx, top + 4, 4, 13, HD.gold); PX.rect(x, hx, top + 4, 1, 13, HD.goldHi); }
    PX.circle(x, left + 23, top + 21, 7, HD.goldDk);
    PX.circle(x, left + 23, top + 21, 6, HD.gold);
    PX.circle(x, left + 22, top + 20, 2, HD.goldHi);
    PX.rect(x, left + 22, top + 21, 2, 5, '#26120a');
  }

  // 천장 대들보 (단청 머리초) · 공포 · 청사초롱
  drawCeiling(x, W) {
    PX.rect(x, 0, 0, W, 4, HD.woodDk);
    PX.rect(x, 0, 4, W, 16, HD.green);
    PX.rect(x, 0, 4, W, 1, HD.greenHi);
    PX.rect(x, 0, 19, W, 1, HD.greenDk);
    PX.rect(x, 0, 6, W, 1, HD.goldDk);
    PX.rect(x, 0, 17, W, 1, HD.goldDk);
    for (let i = 64; i < W; i += 128) {
      PX.rect(x, i - 22, 7, 44, 10, HD.blue);
      PX.rect(x, i - 24, 7, 2, 10, HD.goldHi);
      PX.rect(x, i + 22, 7, 2, 10, HD.goldHi);
      PX.circle(x, i, 12, 5, HD.red);
      PX.circle(x, i, 12, 2, HD.goldHi);
      PX.circle(x, i - 14, 12, 3, HD.greenHi);
      PX.circle(x, i + 14, 12, 3, HD.greenHi);
    }
    for (let i = 0; i < W; i += 128) {
      PX.rect(x, i - 12, 20, 24, 5, HD.green);
      PX.rect(x, i - 12, 20, 24, 1, HD.greenHi);
      PX.rect(x, i - 8, 25, 16, 5, HD.lac);
      PX.rect(x, i - 5, 30, 10, 5, HD.green);
      PX.rect(x, i - 3, 35, 6, 3, HD.goldDk);
    }
    for (let i = 192; i < W - 100; i += 256) drawChungsa(x, i, 20, 44, this.hangLanterns, true);
  }

  drawGate(x, left, gy, dir) {
    const w = 72;
    PX.rect(x, left, 0, w, gy, '#1a0c08');
    PX.rect(x, left + 6, 104, w - 12, 42, '#8a5222');
    for (let i = left + 9; i < left + w - 6; i += 5) PX.rect(x, i, 104, 1, 42, '#2a160c');
    for (const yy of [110, 124, 138]) PX.rect(x, left + 6, yy, w - 12, 1, '#2a160c');
    PX.rect(x, left + 2, 146, w - 4, 4, HD.woodDk);
    PX.rect(x, left, 150, w, 18, HD.green);
    PX.rect(x, left, 150, w, 1, HD.greenHi);
    PX.rect(x, left + 24, 154, 24, 10, HD.blue);
    PX.circle(x, left + 36, 159, 3, HD.red);
    PX.rect(x, left + 4, 168, w - 8, gy - 168, HD.lacDk);
    PX.rect(x, left + 10, 176, w - 20, gy - 176, '#5a1c14');
    for (let i = left + 14; i < left + w - 12; i += 8) PX.rect(x, i, 176, 1, gy - 176, '#481610');
    PX.rect(x, left + w / 2 - 1, 176, 2, gy - 176, '#2a0c08');
    for (let yy = 192; yy < gy - 8; yy += 18) {
      for (let i = left + 16; i < left + w - 14; i += 10) { PX.rect(x, i, yy, 3, 3, HD.gold); PX.rect(x, i, yy, 1, 1, HD.goldHi); }
    }
    for (const s of [-1, 1]) {
      const rx = left + w / 2 + s * 7;
      PX.circle(x, rx, 316, 5, HD.goldDk);
      PX.circle(x, rx, 316, 3, '#5a1c14');
      PX.rect(x, rx - 1, 308, 2, 3, HD.gold);
    }
    PX.rect(x, left, gy - 8, w, 8, HD.stone);
    PX.rect(x, left, gy - 8, w, 1, HD.stoneHi);
  }

  // ── 매 프레임 그리기 ───────────────────────────────────
  // 세로 시차: 지하로 내려가면 창살 벽 · 책가도가 위로 올라가고 아래는 어둠, 대들보로 오르면 천장 어둠이 넓어진다
  drawBackground(ctx, camX, t) {
    this.drawSkyV(ctx, this.sky, 0.05, HALL_SKY[0], HALL_SKY[HALL_SKY.length - 1]);
    this.drawTiled(ctx, this.far, camX * 0.16, 0.18, '#110906');
    this.drawTiled(ctx, this.mid, camX * 0.42, 0.32, '#1a0e08');
    this.eachParallax(this.midGears, camX * 0.42, 2400, 10, (g, sx, oy) => drawGear(ctx, sx, g.y + oy, g.r, g.teeth, t * g.spd, HALL_MID_GEAR), 0.32);
    this.drawPlumes(ctx, this.midPlumes, camX * 0.42, t, 2400, '#5e4c40', 0.32);
    ctx.drawImage(this.fog, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
  }

  // 앙부일구 뒤에서 맞물려 도는 톱니 (월드 레이어의 다이얼이 가운데를 가린다)
  drawPropsBack(ctx, camX, t) {
    const d = this.D.dial;
    if (d.x + d.r + 120 < camX || d.x - d.r - 120 > camX + CFG.VIEW_W) return;
    const R = d.r;
    drawGear(ctx, d.x - R * 0.78, d.y - R * 0.74, 46, 16, t * 0.3, DIAL_GEAR);
    drawGear(ctx, d.x + R * 0.86, d.y - R * 0.6, 38, 14, -t * 0.36, DIAL_GEAR);
    drawGear(ctx, d.x + R * 1.06, d.y + R * 0.1, 24, 10, t * 0.58, DIAL_GEAR);
  }

  // 바늘 두 개(느린 시침 + 째깍이는 초침)와 붉은 제어 핵
  drawProps(ctx, camX, t) {
    const d = this.D.dial;
    if (d.x + d.r + 40 < camX || d.x - d.r - 40 > camX + CFG.VIEW_W) return;
    const { x: cx, y: cy, r: R } = d;
    const hand = (ang, len, tail, w, col, ox = 0, oy = 0) => {
      const ca = Math.cos(ang), sa = Math.sin(ang), px = -sa * w, py = ca * w;
      PX.poly(ctx, [
        [cx + ox - ca * tail + px * 0.5, cy + oy - sa * tail + py * 0.5],
        [cx + ox + px, cy + oy + py],
        [cx + ox + ca * len, cy + oy + sa * len],
        [cx + ox - px, cy + oy - py],
        [cx + ox - ca * tail - px * 0.5, cy + oy - sa * tail - py * 0.5],
      ], col);
    };
    const a1 = -Math.PI / 2 + t * (TAU / 90);                 // 90초에 한 바퀴
    const a2 = -Math.PI / 2 + Math.floor(t) * (TAU / 60);     // 1초마다 째깍
    ctx.globalAlpha = 0.45;
    hand(a1, R - 12, 22, 5, '#0e0804', 4, 5);
    hand(a2, R - 4, 16, 2, '#0e0804', 3, 4);
    ctx.globalAlpha = 1;
    hand(a1, R - 12, 22, 5, '#8a6a32');
    hand(a1, R - 16, 18, 3, HD.goldHi);
    hand(a2, R - 4, 16, 2, '#c8a050');
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
    PX.circle(ctx, cx, cy, 11, HD.bronzeDk);
    PX.circle(ctx, cx, cy, 9, HD.gold);
    PX.circle(ctx, cx, cy, 6, pulse > 0.5 ? '#ff3a3a' : '#c01a20');
    PX.rect(ctx, cx - 2, cy - 3, 2, 2, '#ffd0c0');
  }

  drawPropLights(ctx, camX, t, vis) {
    const d = this.D.dial;
    if (!vis(d.x)) return;
    ctx.globalAlpha = 0.16;
    ctx.drawImage(ASSETS.glow.orange, d.x - d.r * 1.3, d.y - d.r * 1.3, d.r * 2.6, d.r * 2.6);
    ctx.globalAlpha = 0.45 + 0.2 * Math.sin(t * 2.4);
    ctx.drawImage(ASSETS.glow.red, d.x - 44, d.y - 44, 88, 88);
  }

  // 빛줄기 속 먼지
  ambient(dt, G) {
    if (Math.random() < dt * 6) {
      G.fx.add({
        type: 'mote', x: G.cam.x + U.rand(0, CFG.VIEW_W), y: G.cam.y + U.rand(60, 420),
        vx: U.rand(3, 10), vy: U.rand(-4, 2), life: U.rand(4, 7), drag: 0,
        c: U.pick(['#ffe2a8', '#fff0d0', '#ffd08a']), f: U.rand(2, 5), ph: U.rand(0, TAU),
      });
    }
  }
}

MAPS.push({
  id: 'hall', Level: HallLevel,
  name: '기화궁 내전', sub: '앙부일구 회랑', clear: '내전 제압',
  tag: '여러 층 궁궐 · 거대 앙부일구 · 지하 기계실', accent: '#d08a3a', vignette: '14,6,2',
  width: 8122,
  height: 1600,     // 세로로 긴 맵: 대들보 376 · 위층 회랑 656 · 대청마루 936 · 지하 기계실 1216 · 불씨 도랑 1496
  groundY: 1496,
  bgRef: 646,
  wallL: 72, wallR: 72,
  reinforce: true,   // 발각되면 징을 울리고 증원이 온다 (CFG.ALARM_*) — 지금 갇힌 구역 · 연호가 선 층에 나타난다
  // 구역 넷 — 관문 탑의 문이 구역마다 다른 층에 나 있다. 적을 모두 쓰러뜨리면 마지막 관문 너머 어전 문(출구)이 열린다
  //  ① 두 층 회랑 (대청마루 → 위층 회랑): 천장에서 내려온 병풍 벽이 위층을 가른다 — 반닫이를 밟고 오른쪽 회랑의 문으로
  //  ② 앙부일구 대청 (위층 회랑 → 지하 기계실): 가운데가 뚫린 대청 — 거대 앙부일구가 지하에서 솟아 있다. 해시계 옆 발판으로 지하에 내려간다
  //  ③ 기계 탑 (지하 → 대들보): 불씨 도랑을 건너, 층층 발판 · 회랑 · 돌기둥 벽타기 · 승강판으로 꼭대기 대들보의 문까지
  //  ④ 어좌 계단 (대들보 → 대청마루): 대들보에서 내려다보며 회랑 · 병풍 벽 너머 병사를 골라 덮치고 어좌 기단을 지나 어전 문으로
  gates: [
    { x: 1971, y: 656, tower: 84 },
    { x: 3971, y: 1216, tower: 84 },
    { x: 5971, y: 376, tower: 84 },
    { x: 7731, y: 936, tower: 84, exit: true },
  ],
  // 입구 · 출구 문 (js/flow.js StageDoor): 맵 양 끝 궁궐 문의 문짝 자리
  doors: {
    entry: { x1: 10, x2: 62, h: 280, y: 936, dir: 1 },
    exit: { x1: 8060, x2: 8112, h: 280, y: 936, dir: 1 },
  },
  walkways: [
    // ① 위층 회랑 (병풍 벽이 가른다)
    { x1: 391, x2: 811, y: 656 },
    { x1: 853, x2: 1887, y: 656 },
    // ② 양옆 회랑 · 해시계 옆 발판
    { x1: 2055, x2: 2991, y: 656 },
    { x1: 3551, x2: 3887, y: 656 },
    { x1: 3103, x2: 3215, y: 1076 },
    { x1: 3327, x2: 3439, y: 1076 },
    // ③ 층층 발판 · 회랑 · 대들보
    { x1: 4195, x2: 4563, y: 1076 },
    { x1: 4055, x2: 4223, y: 936 },
    { x1: 4195, x2: 4563, y: 796 },
    { x1: 4055, x2: 4591, y: 656 },
    { x1: 4955, x2: 5351, y: 656 },
    { x1: 5458, x2: 5887, y: 516 },
    { x1: 5491, x2: 5887, y: 376 },
    { x1: 4535, x2: 4759, y: 1216, crumble: true, regrow: 5 },   // 불씨 도랑 위 널다리 — 달려 건너면 무너지기 전에 닿는다
    // ④ 대들보 · 회랑
    { x1: 6055, x2: 6307, y: 376 },
    { x1: 6279, x2: 7003, y: 516 },
    { x1: 6891, x2: 7255, y: 656 },
    { x1: 7297, x2: 7647, y: 656 },
  ],
  // 층 마루(slab — 대청마루 · 단청 머름 · 장대석) · 병풍 벽(천장에서 bottom까지) · 기단 · 돌기둥
  solids: [
    // ① 대청마루 · 병풍 벽
    { x1: 72, x2: 1887, top: 936, style: 'slab' },
    { x1: 811, x2: 853, top: -1273, bottom: 763, style: 'screen' },
    // ② 대청마루 (가운데 뚫림) · 지하 기계실 바닥
    { x1: 2055, x2: 3075, top: 936, bottom: 1017, style: 'slab' },
    { x1: 3467, x2: 3887, top: 936, bottom: 1017, style: 'slab' },
    { x1: 3467, x2: 3579, top: 834, bottom: 936 },
    { x1: 3579, x2: 3691, top: 745, bottom: 936 },
    { x1: 2055, x2: 3887, top: 1216, style: 'slab' },
    // ③ 지하 바닥 (가운데 불씨 도랑) · 기계 돌기둥
    { x1: 4055, x2: 4535, top: 1216, style: 'slab' },
    { x1: 4759, x2: 5887, top: 1216, style: 'slab' },
    { x1: 4871, x2: 4955, top: 656, bottom: 1216 },
    // ④ 어좌 마루 · 병풍 벽 · 어좌 기단
    { x1: 6055, x2: 7647, top: 936, style: 'slab' },
    { x1: 7255, x2: 7297, top: -1273, bottom: 763, style: 'screen' },
    { x1: 7367, x2: 7591, top: 834, bottom: 936 },
    { x1: 7423, x2: 7535, top: 732, bottom: 834 },
    // 어전 문 앞
    { x1: 7815, x2: 8050, top: 936, style: 'slab' },
  ],
  // 지하 기계실 · 대청 아래 방 (나무 벽 · 창살 — 그림만)
  backs: [
    { x1: 2055, x2: 3887, y1: 1017, y2: 1216 },
    { x1: 4055, x2: 5887, y1: 712, y2: 1496 },
  ],
  hotFloors: [{ x1: 4535, x2: 4759, kind: 'ember' }],
  lifts: [{ x1: 5351, x2: 5458, bottom: 1216, top: 516, period: 7 }],
  // 반닫이 (발판). y = 놓인 마루
  crates: [
    { x: 223, y: 936, stack: 1 }, { x: 288, y: 936, stack: 2 }, { x: 352, y: 936, stack: 3 },
    { x: 951, y: 936, stack: 2 },
    { x: 6919, y: 936, stack: 2 },
  ],
  torches: [
    { x: 755, y: 936 }, { x: 1831, y: 656 },
    { x: 3047, y: 936 }, { x: 3495, y: 834 }, { x: 2991, y: 1216 },
    { x: 4279, y: 1216 }, { x: 5803, y: 1216 }, { x: 4563, y: 656 },
    { x: 6251, y: 936 }, { x: 7339, y: 936 }, { x: 7171, y: 656 },
  ],
  // 앙부일구: 대청 한가운데 뚫린 자리 — 지하 기계실 바닥(base)에서 솟아 대청 위까지
  dial: { x: 3271, y: 712, r: 132, base: 1216 },
  vents: [{ x: 559, y: 936 }, { x: 2851, y: 936 }, { x: 3691, y: 1216 }, { x: 7031, y: 936 }],
  spawns: [
    // ① 두 층 회랑
    { x: 643, y: 936, patrol: [503, 783] },
    { x: 1747, y: 936, patrol: [1035, 1859], facing: -1 },
    { x: 601, y: 656, patrol: [447, 797] },
    { x: 1091, y: 656, patrol: [895, 1873], facing: -1 },
    // ② 앙부일구 대청
    { x: 2223, y: 656, patrol: [2083, 2977] },
    { x: 2851, y: 936, patrol: [2083, 3047] },
    { x: 3775, y: 936, patrol: [3705, 3866], facing: -1 },
    { x: 3747, y: 656, patrol: [3607, 3873] },
    { x: 3271, y: 1216, patrol: [2851, 3691] },
    // ③ 기계 탑
    { x: 4181, y: 1216, patrol: [4083, 4521] },
    { x: 5561, y: 1216, patrol: [5473, 5866] },
    { x: 4223, y: 656, patrol: [4083, 4577] },
    { x: 5053, y: 656, patrol: [4976, 5337] },
    { x: 5803, y: 376, patrol: [5505, 5880], facing: -1 },
    // ④ 어좌 계단
    { x: 6891, y: 516, patrol: [6307, 6989] },
    { x: 7073, y: 656, patrol: [6919, 7241] },
    { x: 6321, y: 936, patrol: [6195, 7059] },
    { x: 7255, y: 936, patrol: [7115, 7353] },
    { x: 7563, y: 834, patrol: [7550, 7576], facing: -1 },   // 어좌 기단 오른쪽 아랫단 (윗단은 위 회랑 마루와 76px뿐이라 마루가 머리를 가른다)
    // ── 2배 배치: 구역마다 기존 병사 수만큼 더 (비어 있던 층 · 긴 마루 먼저)
    // ①
    { x: 1250, y: 936, patrol: [1060, 1450] },
    { x: 1550, y: 936, patrol: [1400, 1700], facing: -1 },
    { x: 1350, y: 656, patrol: [1150, 1500] },
    { x: 1700, y: 656, patrol: [1520, 1870], facing: -1 },
    // ②
    { x: 2450, y: 1216, patrol: [2200, 2700] },
    { x: 3700, y: 1216, patrol: [3500, 3870], facing: -1 },
    { x: 2350, y: 936, patrol: [2150, 2600], facing: -1 },
    { x: 3160, y: 1076, patrol: [3120, 3200] },
    { x: 2800, y: 656, patrol: [2600, 2970], facing: -1 },
    // ③
    { x: 4400, y: 1076, patrol: [4220, 4540] },
    { x: 4400, y: 796, patrol: [4220, 4540], facing: -1 },
    { x: 5100, y: 1216, patrol: [4980, 5300] },
    { x: 5700, y: 516, patrol: [5500, 5860], facing: -1 },
    { x: 5250, y: 656, patrol: [5100, 5330], facing: -1 },
    // ④
    { x: 6500, y: 516, patrol: [6330, 6700] },
    { x: 7500, y: 656, patrol: [7320, 7630], facing: -1 },
    { x: 6650, y: 936, patrol: [6450, 6890], facing: -1 },
    { x: 6150, y: 936, patrol: [6070, 6280] },
    { x: 7040, y: 936, patrol: [6985, 7100] },
  ],
  checkpoints: [{ x: 181, y: 936 }, { x: 2111, y: 656 }, { x: 4111, y: 1216 }, { x: 6111, y: 376 }],
  hints: [
    { x: 391, text: '병풍 벽이 위층 회랑을 가른다 — 오른쪽 반닫이를 밟고 오른쪽 회랑 끝의 문으로 (왼쪽 회랑은 내려다보는 자리)' },
    { x: 2111, text: '징을 울리는 병사를 두면 증원이 온다 · 문은 지하 기계실에 — 앙부일구 옆 발판으로 내려가라 · 해시계 앞 횃불 둘로 병사를 모아 터뜨려라' },
    { x: 4111, text: '문은 꼭대기 대들보에 — 불씨 도랑을 건너 돌기둥을 타고 오르거나 승강판 · 층층 발판으로 · 증기가 바닥나면 30%까지 못 쓴다' },
    { x: 6111, text: '대들보에서 내려다보고 골라 덮쳐라 — 병풍 벽 아래로 지나 어좌 기단을 넘으면 어전 문' },
  ],
});
