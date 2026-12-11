'use strict';
// ─────────────────────────────────────────────────────────────
// 맵 2 — 경회루 공중정원 · 수차 연못 (스토리보드 CUT 06 '경회루 공중정원')
// 연못 위 누각을 개조한 공중정원: 달빛 수면, 청록 기와, 증기로 도는 수차, 꽃나무.
// 바닥은 연못을 건너는 돌다리(홍예교), 위층은 돌기둥 위의 정원 마루다.
// ─────────────────────────────────────────────────────────────
const GD = {
  stone: '#66737c', stoneHi: '#97a4ac', stoneMid: '#7d8a93', stoneDk: '#535e68', stoneLo: '#3e4852',
  roof: '#1b3d41', roofHi: '#3b736c',
  jade: '#357a70', jadeHi: '#5fa898', jadeDk: '#1f4a44',
  lac: '#8a2a2a', lacHi: '#b4443a', lacDk: '#561a1e',
  wood: '#4e2e28', woodHi: '#8e5e44', woodMid: '#6a4032', woodDk: '#2e1a1a',
  brass: '#8a6a3c', brassHi: '#c49c58', brassDk: '#4a3620',
};
const GARDEN_SKY = ['#04080f', '#060c16', '#08101d', '#0b1524', '#0e1a2b', '#112032', '#142638', '#182c3e', '#1d3344', '#233a49', '#2a424e', '#324a53'];
// 중경(연못 건너편)은 어둡고 탁하게
const GM = {
  stone: '#3a4852', stoneHi: '#56666f', stoneLo: '#26313a',
  body: '#13232d', bodyHi: '#1f3440', dark: '#0b161e',
  roof: '#14343a', roofHi: '#2c5e58',
  lac: '#3a1a1e', lacHi: '#5e2a2a',
  wood: '#2a2220', woodHi: '#4a3a30',
  brass: '#5e4c32', brassHi: '#8a7448',
  win: ['#a8743e', '#d09a4c', '#ecbe6c'],
  water: '#11303a', waterDk: '#0a1d25',
};
const GARDEN_TREES_MID = {
  trunk: '#1a1214',
  pine: ['#0b1812', '#12261c', '#1c3626'], willow: ['#10221a', '#183424', '#22462e'],
  blossom: ['#4a2236', '#7a3a58', '#a8607e', '#c88aa4'], maple: ['#3e161c', '#6a2428', '#94402e', '#b86440'],
};
const GARDEN_TREES_NEAR = {
  trunk: '#2a1a1a',
  pine: ['#10241a', '#1a3826', '#2a5236'], willow: ['#12281e', '#1e3e2a', '#2e5a3a'],
  blossom: ['#7a2e4a', '#b8507a', '#e488a6', '#ffcadb'], maple: ['#6a1820', '#a02a2c', '#d0543a', '#f08a4a'],
};
const MID_WHEEL = { spoke: '#2c2624', rim: '#3e3430', rim2: '#2c2624', paddle: '#4a3c34', hub: '#6a5838', hubDk: '#1e1814', hubHi: '#9a8458' };
const WORLD_WHEEL = { spoke: '#5a3a2a', rim: '#7e5238', rim2: '#5a3a2a', paddle: '#90603e', hub: GD.brass, hubDk: GD.brassDk, hubHi: GD.brassHi };
const GARDEN_LANTERN = { stone: '#6c7882', stoneHi: '#98a5ad', body: '#3c4650' };

class GardenLevel extends Level {
  build() {
    this.kit = KIT.garden;   // 디딤돌 · 매달린 화단 · 담장 · 수차 승강판 · 잔교 · 끓는 연못 색 (js/stage.js)
    this.ventColor = '#bcd4d4';
    this.moonX = 600;
    this.wl = 400;                  // 중경 수면 높이
    this.wy = this.groundY + 58;    // 다리 밑 수면 높이
    this.sky = this.buildSky();
    this.clouds = this.buildClouds();
    this.far = this.buildFar();
    this.mid = this.buildMid();
    this.fog = this.buildFog();
    this.world = this.buildWorld();
  }

  // ── 배경 생성 ──────────────────────────────────────────
  buildSky() {
    const [c, x] = U.makeCanvas(960, 540);
    ditherGradient(x, 960, 540, GARDEN_SKY, 1.15);
    const r = U.rng(311);
    for (let i = 0; i < 80; i++) {
      const sx = Math.round(r() * 960), sy = Math.round(r() * r() * 250);
      x.fillStyle = `rgba(205,230,255,${0.18 + r() * 0.5})`;
      x.fillRect(sx, sy, 1, 1);
      if (r() < 0.06) { x.fillRect(sx - 1, sy, 3, 1); x.fillRect(sx, sy - 1, 1, 3); }
    }
    // 보름달 (CUT 05) — 크고 푸른 달무리. 수면의 달 그림자는 drawWater()가 그린다
    const mx = this.moonX, my = 96, mr = 30;
    const g = x.createRadialGradient(mx, my, mr, mx, my, 190);
    g.addColorStop(0, 'rgba(190,230,225,0.24)');
    g.addColorStop(0.4, 'rgba(150,200,200,0.08)');
    g.addColorStop(1, 'rgba(150,200,200,0)');
    x.fillStyle = g; x.fillRect(mx - 200, my - 200, 400, 400);
    PX.circle(x, mx, my, mr, '#cfdcd2');
    x.save();
    x.beginPath(); x.arc(mx + 0.5, my + 0.5, mr + 0.5, 0, TAU); x.clip();
    PX.circle(x, mx - 4, my - 4, mr - 2, '#eef4e8');
    PX.circle(x, mx - 9, my - 2, 6, '#d8e2d6');
    PX.circle(x, mx + 8, my + 7, 5, '#d8e2d6');
    PX.circle(x, mx + 3, my - 11, 3, '#dfe8dc');
    PX.circle(x, mx - 3, my + 12, 4, '#dce6da');
    x.restore();
    return c;
  }

  // 가늘게 흐르는 구름띠: 열마다 두께를 정해 그리므로 덩어리가 끊기지 않는다
  buildClouds() {
    const W = 1920;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(5);
    const banks = [
      { y: 72, n: 4, h: 7, cols: ['#0b1520', '#111f2c', '#1d3040'] },
      { y: 150, n: 5, h: 9, cols: ['#0e1a27', '#152535', '#243a4a'] },
      { y: 228, n: 6, h: 11, cols: ['#13212e', '#1b2d3b', '#2c4652'] },
    ];
    for (const b of banks) {
      for (let i = 0; i < b.n; i++) {
        const cx = r() * W, span = r.range(280, 560), cy = b.y + r.range(-10, 10), p1 = r() * 10, p2 = r() * 10;
        for (let dx = Math.round(-span / 2); dx < span / 2; dx++) {
          const u = (dx + span / 2) / span;
          const th = b.h * Math.pow(Math.sin(u * Math.PI), 0.7) * (1 + 0.35 * Math.sin(dx * 0.045 + p1) + 0.2 * Math.sin(dx * 0.11 + p2));
          if (th < 1) continue;
          const top = Math.round(cy - th * 0.7), bot = Math.round(cy + th * 0.35);
          for (const o of [-W, 0, W]) {
            const px = Math.round(cx + dx + o);
            if (px < 0 || px >= W) continue;
            x.fillStyle = b.cols[0]; x.fillRect(px, top + 1, 1, bot - top + 1);
            x.fillStyle = b.cols[1]; x.fillRect(px, top, 1, Math.max(1, Math.round((bot - top) * 0.55)));
            x.fillStyle = b.cols[2]; x.fillRect(px, top, 1, 1);
          }
        }
      }
    }
    return c;
  }

  // 능선: 봉우리(삼각) + 완만한 굴곡 + 부드러운 잡음. 윗면 높이 배열을 돌려준다
  ridge(x, W, y0, amp, seed, col, edge) {
    const r = U.rng(seed);
    const peaks = [];
    for (let k = 0; k < 9; k++) peaks.push([r() * W, r.range(36, 92) * amp, r.range(0.4, 0.85)]);
    const N = 60, noise = [];
    for (let k = 0; k < N; k++) noise.push(r() * 2 - 1);
    noise.push(noise[0]);
    const tops = new Array(W);
    for (let i = 0; i < W; i++) {
      let h = 12 * amp + 7 * Math.sin((i / W) * TAU * 2 + seed) + 4 * Math.sin((i / W) * TAU * 7 + seed * 1.7);
      for (const [px, ph, sl] of peaks) { let d = Math.abs(i - px); d = Math.min(d, W - d); h = Math.max(h, ph - d * sl); }
      const nu = (i / W) * N, ni = Math.floor(nu);
      h += U.lerp(noise[ni], noise[ni + 1], nu - ni) * 5 * amp;
      tops[i] = Math.round(y0 - h);
    }
    x.fillStyle = col;
    for (let i = 0; i < W; i++) x.fillRect(i, tops[i], 1, 540 - tops[i]);
    if (edge) {
      x.fillStyle = edge;
      for (let i = 1; i < W; i++) {
        if (tops[i] < tops[i - 1]) x.fillRect(i, tops[i], 1, Math.min(3, tops[i - 1] - tops[i] + 1));   // 달빛 받는 사면
        else x.fillRect(i, tops[i], 1, 1);
      }
    }
    return tops;
  }

  buildFar() {
    const W = 2400;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(4321);
    this.farPlumes = [];
    const base = 386;
    this.ridge(x, W, base - 30, 1.0, 11, '#15273a', '#1f3548');                 // 먼 능선
    const tops = this.ridge(x, W, base - 6, 1.45, 29, '#0e1c29', '#2a4454');   // 가까운 바위산
    // 바위 결
    for (let i = 0; i < 160; i++) {
      const px = Math.floor(r() * W), top = tops[px];
      if (base - top < 34) continue;
      const len = r.int(6, 18), dir = r() < 0.5 ? -1 : 1;
      PX.line(x, px, top + r.int(4, 12), px + dir * len * 0.5, top + 12 + len, '#162a3a', 1);
    }
    // 능선 위 소나무 실루엣
    for (let i = 0; i < 110; i++) {
      const px = Math.floor(r() * W), top = tops[px], h = r.int(4, 8);
      PX.rect(x, px, top - h, 1, h + 1, '#0a141d');
      for (let k = 0; k < 3; k++) PX.rect(x, px - (3 - k), top - h + k * 2 + 1, (3 - k) * 2 + 1, 1, '#0a141d');
    }
    // 폭포 (CUT 05): 첫 화면 쪽 높은 봉우리에서
    let fx = 400, best = 1e9;
    for (let i = 320; i < 880; i++) if (tops[i] < best) { best = tops[i]; fx = i; }
    fx += 18;
    const ftop = tops[fx] + 8;
    PX.rect(x, fx - 6, ftop - 2, 13, 3, '#1c3444');
    PX.rect(x, fx - 4, ftop, 9, base - ftop, '#2c525c');
    for (let k = -3; k <= 3; k += 2) {
      for (let y = ftop + ((k + 3) % 5); y < base; y += 5) PX.rect(x, fx + k, y, 1, 3, k === -1 || k === 1 ? '#8cc0c0' : '#4e8088');
    }
    PX.rect(x, fx - 4, ftop, 1, base - ftop, '#1c3a44');
    PX.rect(x, fx + 4, ftop, 1, base - ftop, '#1c3a44');
    for (let k = 0; k < 9; k++) PX.circle(x, fx + r.range(-16, 16), base - r.range(2, 12), r.int(4, 9), k < 4 ? '#24404c' : '#30525c');
    // 연못 건너 궁궐
    const body = '#0f1b25', roof = '#11262e', hi = '#22444a', win = ['#6a4a2a', '#9a6a38', '#c89048'];
    let xx = 20;
    while (xx < W - 200) {
      const kind = r.pick(['hall', 'trees', 'hall', 'pagoda', 'wall', 'tower', 'trees']);
      const by = base + r.range(-2, 4);
      if (kind === 'hall') {
        const w = r.range(80, 150), h = r.range(18, 30), cx = xx + w / 2;
        PX.rect(x, xx, by - h, w, h + 30, body);
        if (r() < 0.4) {
          PX.rect(x, cx - w * 0.28, by - h - 24, w * 0.56, 13, body);
          roofPoly(x, cx, by - h - 11, w * 0.7, 13, roof, hi);
        }
        roofPoly(x, cx, by - h, w + 22, r.range(15, 20), roof, hi);
        for (let k = xx + 6; k < xx + w - 8; k += 11) if (r() < 0.5) PX.rect(x, k, by - h + 7, 4, 6, r.pick(win));
        xx += w + r.range(26, 70);
      } else if (kind === 'trees') {
        const n = r.int(3, 7);
        for (let k = 0; k < n; k++) { const rr = r.int(6, 12); PX.circle(x, xx + k * 13, by - rr + 2, rr, '#0c1820'); }
        xx += n * 13 + r.range(20, 50);
      } else if (kind === 'pagoda') {
        const tiers = r.int(3, 5);
        let tw = r.range(44, 56), y = by;
        const cx = xx + tw / 2 + 10;
        for (let i = 0; i < tiers; i++) {
          PX.rect(x, cx - tw * 0.33, y - 11, tw * 0.66, 12, body);
          if (r() < 0.6) PX.rect(x, cx - 2, y - 8, 4, 5, r.pick(win));
          roofPoly(x, cx, y - 11, tw, 9, roof, hi);
          y -= 19; tw *= 0.82;
        }
        PX.rect(x, cx - 1, y - 6, 2, 14, roof);
        xx += 86 + r.range(20, 60);
      } else if (kind === 'wall') {
        const w = r.range(150, 240);
        PX.rect(x, xx, by - 12, w, 14, body);
        PX.rect(x, xx - 3, by - 15, w + 6, 3, roof);
        PX.rect(x, xx - 3, by - 15, w + 6, 1, hi);
        xx += w + r.range(20, 50);
      } else {
        // 증기탑
        const w = r.range(9, 13), h = r.range(80, 130), cx = xx + 10;
        PX.rect(x, cx - w / 2, by - h, w, h, '#122230');
        PX.rect(x, cx - w / 2 - 3, by - h - 8, w + 6, 8, '#16303a');
        PX.rect(x, cx - w / 2 - 1, by - h - 6, 2, 3, r.pick(win));
        PX.rect(x, cx + w / 2 - 2, by - h - 6, 2, 3, r.pick(win));
        this.farPlumes.push({ x: cx, y: by - h - 8, s: 0.7 });
        xx += 40 + r.range(10, 40);
      }
    }
    PX.rect(x, 0, base + 2, W, 540 - base, '#0b1720');
    PX.rect(x, 0, base + 2, W, 1, '#1c3340');
    return c;
  }

  // 나무 한 그루 (P: 색 묶음, s: 크기 배율)
  tree(x, tx, by, kind, r, P, s = 1) {
    if (kind === 'pine') {
      const th = r.int(40, 64) * s;
      const pts = [];
      let px = tx, py = by;
      for (let k = 0; k <= 4; k++) { pts.push([px, py]); px += r.range(-6, 6) * s; py -= th / 4; }
      for (let k = 0; k < 4; k++) PX.line(x, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], P.trunk, Math.round(3 * s));
      const pads = r.int(3, 5);
      for (let k = 0; k < pads; k++) {
        const [ax, ay] = pts[Math.min(4, 1 + k)];
        const w = r.int(18, 30) * s, ox = ax + r.range(-12, 12) * s;
        PX.rect(x, ox - w / 2, ay - 4 * s, w, 5 * s, P.pine[0]);
        PX.rect(x, ox - w / 2 + 2, ay - 6 * s, w - 4, 4 * s, P.pine[1]);
        PX.rect(x, ox - w / 2 + 4, ay - 6 * s, w - 10, 1, P.pine[2]);
      }
      return;
    }
    if (kind === 'willow') {
      const th = r.int(46, 64) * s;
      PX.line(x, tx, by, tx + 3 * s, by - th, P.trunk, Math.round(3 * s));
      for (let k = 0; k < 6; k++) PX.circle(x, tx + r.range(-14, 14) * s, by - th + r.range(-6, 6) * s, r.int(7, 11) * s, P.willow[0]);
      for (let k = 0; k < 30; k++) {
        const sx = tx + r.range(-22, 22) * s, sy = by - th + r.range(-4, 6) * s;
        PX.rect(x, sx, sy, 1, r.int(14, 38) * s, r() < 0.5 ? P.willow[1] : P.willow[2]);
      }
      return;
    }
    const cols = kind === 'maple' ? P.maple : P.blossom;
    const th = r.int(38, 64) * s, lean = r.range(-8, 8) * s;
    const topx = tx + lean, topy = by - th;
    PX.line(x, tx, by, topx, topy, P.trunk, Math.round(4 * s));
    PX.line(x, (tx + topx) / 2, by - th * 0.55, topx - 16 * s, topy + 4 * s, P.trunk, Math.round(2 * s));
    PX.line(x, (tx + topx) / 2, by - th * 0.6, topx + 16 * s, topy + 2 * s, P.trunk, Math.round(2 * s));
    const blobs = [];
    for (let k = 0; k < 9; k++) blobs.push([topx + r.range(-24, 24) * s, topy + r.range(-14, 8) * s, r.int(8, 15) * s]);
    for (const [bx, bby, br] of blobs) PX.circle(x, bx + 2, bby + 3, br, cols[0]);
    for (const [bx, bby, br] of blobs) PX.circle(x, bx, bby, br - 1, cols[1]);
    for (const [bx, bby, br] of blobs) PX.circle(x, bx - 3 * s, bby - 4 * s, Math.max(2, br - 6 * s), cols[2]);
    for (let k = 0; k < 16 * s; k++) PX.rect(x, topx + r.range(-26, 26) * s, topy + r.range(-18, 10) * s, 1, 1, cols[3]);
  }

  // 연못 건너편: 누각 · 물레방앗간 · 꽃나무 · 증기탑 · 홍예교 · 증기관 · 담장, 그리고 물에 비친 그림자
  buildMid() {
    const W = 2400;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(606);
    this.midWheels = [];
    this.midPlumes = [];
    const wl = this.wl, M = GM;
    const bank = (x0, w) => {      // 물가 석축
      PX.rect(x, x0, wl - 6, w, 6, M.stoneLo);
      PX.rect(x, x0, wl - 6, w, 1, M.stone);
      for (let k = x0 + 6; k < x0 + w; k += 14) PX.rect(x, k, wl - 5, 1, 5, M.dark);
    };

    const pavilion = (x0) => {     // 경회루: 돌기둥 위 2층 누각, 팔작지붕
      const w = r.int(190, 250), cx = x0 + w / 2, fy = wl - 50, top = fy - 44;
      for (let px = x0 + 4; px <= x0 + w - 8; px += 18) {
        PX.rect(x, px, fy, 5, wl - fy, M.stone);
        PX.rect(x, px, fy, 1, wl - fy, M.stoneHi);
      }
      PX.rect(x, x0 - 8, fy - 7, w + 16, 7, M.wood);
      PX.rect(x, x0 - 8, fy - 7, w + 16, 1, M.woodHi);
      PX.rect(x, x0 + 2, top, w - 4, fy - 7 - top, M.lac);
      for (let k = x0 + 8; k < x0 + w - 14; k += 15) {
        const lit = r() < 0.8;
        PX.rect(x, k, top + 6, 11, 24, lit ? r.pick(M.win) : '#24161a');
        if (lit) {
          for (let gx = k + 3; gx < k + 11; gx += 4) PX.rect(x, gx, top + 6, 1, 24, '#4a2a1a');
          for (let gy2 = top + 12; gy2 < top + 30; gy2 += 6) PX.rect(x, k, gy2, 11, 1, '#4a2a1a');
        }
      }
      PX.rect(x, x0 - 4, fy - 16, w + 8, 2, M.lacHi);
      for (let k = x0 - 4; k < x0 + w + 4; k += 6) PX.rect(x, k, fy - 14, 1, 7, M.lac);
      PX.rect(x, x0 + 2, top - 4, w - 4, 4, '#1c3a36');
      roofPoly(x, cx, top - 3, w + 60, 42, M.roof, M.roofHi);
      for (const ex of [x0 - 24, x0 + w + 22]) { PX.rect(x, ex, top + 1, 1, 5, '#0a1014'); PX.rect(x, ex - 1, top + 6, 3, 4, '#e8b060'); }
      return w + 50;
    };

    const mill = (x0) => {         // 물레방앗간: 물탱크 → 홈통 → 수차 (수차는 매 프레임 그린다)
      const R = r.int(34, 46), cx = x0 + 46 + R, cy = wl - Math.round(R * 0.4);
      const hx = cx + R + 4, hw = r.int(70, 96), hh = r.int(46, 60);
      PX.rect(x, hx, wl - hh, hw, hh, M.body);
      PX.rect(x, hx, wl - hh, 2, hh, M.bodyHi);
      for (let k = hx + 8; k < hx + hw - 12; k += 16) {
        if (r() < 0.7) { PX.rect(x, k, wl - hh + 14, 8, 10, r.pick(M.win)); PX.rect(x, k + 3, wl - hh + 14, 1, 10, '#4a2a1a'); }
      }
      roofPoly(x, hx + hw / 2, wl - hh, hw + 26, 22, M.roof, M.roofHi);
      bank(hx - 6, hw + 12);
      PX.line(x, cx - 16, wl, cx, cy, M.wood, 3);
      PX.line(x, cx + 16, wl, cx, cy, M.wood, 3);
      const tx0 = x0 + 6, ty0 = cy - R - 38, tx1 = cx - 8, ty1 = cy - R - 14;
      PX.rect(x, tx0 + 2, ty0 + 4, 3, wl - ty0 - 4, M.wood);
      PX.rect(x, tx0 + 15, ty0 + 4, 3, wl - ty0 - 4, M.wood);
      PX.rect(x, tx0 - 2, ty0 - 26, 22, 30, M.brass);
      PX.rect(x, tx0 - 2, ty0 - 26, 22, 2, M.brassHi);
      PX.rect(x, tx0 - 2, ty0 - 16, 22, 1, M.wood);
      PX.line(x, tx0 + 18, ty0, tx1, ty1, M.wood, 4);
      PX.line(x, tx0 + 18, ty0 - 2, tx1, ty1 - 2, M.woodHi, 1);
      PX.rect(x, Math.round((tx0 + tx1) / 2), Math.round((ty0 + ty1) / 2), 2, wl - Math.round((ty0 + ty1) / 2), M.wood);
      this.midPlumes.push({ x: tx0 + 8, y: ty0 - 28, s: 0.5 });
      this.midWheels.push({ x: cx, y: cy, r: R, spd: -r.range(0.35, 0.6), spout: [tx1, ty1] });
      return hx + hw - x0 + 10;
    };

    const trees = (x0) => {
      const n = r.int(2, 4);
      let w = 0;
      for (let i = 0; i < n; i++) {
        this.tree(x, x0 + w + 16, wl - 5, r.pick(['blossom', 'blossom', 'maple', 'pine', 'willow']), r, GARDEN_TREES_MID);
        w += r.int(34, 56);
      }
      bank(x0, w + 32);
      return w + 30;
    };

    const tower = (x0) => {        // 증기탑: 석탑 몸체에 황동 띠, 꼭대기 누각
      const w = r.int(26, 34), h = r.int(170, 230), cx = x0 + 12 + w / 2, left = x0 + 12;
      PX.rect(x, cx + 6, wl - h - 48, 6, 24, M.dark);
      PX.rect(x, left, wl - h, w, h, M.body);
      PX.rect(x, left, wl - h, 3, h, M.bodyHi);
      for (let y = wl - h + 20; y < wl; y += 36) PX.rect(x, left - 1, y, w + 2, 3, M.brass);
      PX.rect(x, left - 8, wl - h - 20, w + 16, 20, M.lac);
      for (let k = left - 4; k < left + w + 6; k += 8) PX.rect(x, k, wl - h - 15, 4, 8, r.pick(M.win));
      roofPoly(x, cx, wl - h - 20, w + 36, 18, M.roof, M.roofHi);
      this.midPlumes.push({ x: cx + 9, y: wl - h - 50, s: 0.9 });
      bank(x0, w + 24);
      return w + 40;
    };

    const arch = (x0) => {         // 홍예교: 수면에 비친 그림자와 합쳐 둥근 고리가 된다
      const w = r.int(120, 150), cx = x0 + w / 2, ar = 34, top = wl - 44;
      PX.rect(x, x0, top, w, wl - top, M.stone);
      PX.rect(x, x0, top, w, 2, M.stoneHi);
      for (let k = x0 + 8; k < x0 + w; k += 16) PX.rect(x, k, top + 4, 1, 6, M.stoneLo);
      for (let dx = -ar; dx <= ar; dx++) {
        const hg = Math.round(Math.sqrt(ar * ar - dx * dx));
        PX.rect(x, cx + dx, wl - hg, 1, hg, '#0e222a');
      }
      for (let a = Math.PI; a <= TAU + 0.01; a += 0.1) PX.rect(x, cx + Math.cos(a) * (ar + 1) - 1, wl + Math.sin(a) * (ar + 1) - 1, 2, 2, M.stoneHi);
      PX.rect(x, x0 - 4, top - 8, w + 8, 2, M.stoneHi);
      for (let k = x0; k <= x0 + w; k += 16) PX.rect(x, k, top - 10, 3, 10, M.stone);
      return w + 30;
    };

    const pipes = (x0) => {        // 연못을 건너는 증기관과 보일러
      const w = r.int(150, 220), py = wl - r.int(24, 36);
      for (let k = x0 + 6; k < x0 + w; k += 34) PX.rect(x, k, py, 3, wl - py, M.wood);
      PX.rect(x, x0, py - 8, w, 7, M.brass);
      PX.rect(x, x0, py - 8, w, 1, M.brassHi);
      for (let k = x0 + 16; k < x0 + w; k += 44) PX.rect(x, k, py - 10, 4, 11, M.brassHi);
      const bx = x0 + w - 34, th = r.int(54, 74);
      PX.rect(x, bx, py - th, 30, th - 6, M.brass);
      PX.circle(x, bx + 15, py - th, 15, M.brass);
      PX.rect(x, bx, py - th, 2, th - 6, M.brassHi);
      PX.circle(x, bx + 15, py - th * 0.55, 5, '#c8c0a0');
      PX.circle(x, bx + 15, py - th * 0.55, 3, '#3a2a20');
      PX.rect(x, bx + 22, py - th - 22, 4, 10, M.dark);
      this.midPlumes.push({ x: bx + 24, y: py - th - 24, s: 0.7 });
      return w + 30;
    };

    const wall = (x0) => {         // 궁궐 담장과 작은 문
      const w = r.int(160, 230), h = 26;
      PX.rect(x, x0, wl - h, w, h, '#202a30');
      for (let k = x0 + 10; k < x0 + w - 10; k += 22) { PX.rect(x, k, wl - h + 9, 7, 7, '#2e3a40'); PX.rect(x, k + 3, wl - h + 9, 1, 7, '#202a30'); }
      PX.rect(x, x0 - 4, wl - h - 6, w + 8, 6, M.roof);
      PX.rect(x, x0 - 4, wl - h - 6, w + 8, 1, M.roofHi);
      const gx = x0 + w * r.range(0.3, 0.7);
      PX.rect(x, gx - 14, wl - h - 10, 28, h + 10, M.lac);
      PX.rect(x, gx - 1, wl - h - 6, 2, h + 6, '#200e10');
      roofPoly(x, gx, wl - h - 10, 44, 14, M.roof, M.roofHi);
      bank(x0 - 4, w + 8);
      return w + 30;
    };

    const order = ['pavilion', 'trees', 'mill', 'arch', 'tower', 'trees', 'pavilion', 'pipes', 'mill', 'wall', 'trees', 'pavilion', 'arch', 'mill'];
    const make = { pavilion, mill, trees, tower, arch, pipes, wall };
    let xx = 40;
    for (let i = 0; xx < W - 300; i++) xx += make[order[i % order.length]](xx) + r.int(10, 50);

    // 수면: 위쪽 그림을 뒤집어 옅게 비추고 물결로 끊는다
    const [snap, sx] = U.makeCanvas(W, wl);
    sx.drawImage(c, 0, 0);
    for (let y = wl; y < 540; y++) {
      x.fillStyle = y < wl + 40 ? M.water : M.waterDk;
      x.fillRect(0, y, W, 1);
    }
    x.save();
    x.globalAlpha = 0.34;
    x.translate(0, 2 * wl);
    x.scale(1, -1);
    x.drawImage(snap, 0, wl - 200, W, 200, 0, wl - 200, W, 200);
    x.restore();
    x.globalAlpha = 0.55;
    x.fillStyle = M.water;
    for (let y = wl + 2; y < 540; y += 3) x.fillRect(0, y, W, 1);
    x.globalAlpha = 1;
    for (let i = 0; i < 300; i++) PX.rect(x, r() * W, wl + 3 + r() * 120, r.int(2, 9), 1, '#1e4048');
    PX.rect(x, 0, wl, W, 1, '#2e5a60');
    return c;
  }

  buildFog() {
    const [c, x] = U.makeCanvas(4, 540);
    const g = x.createLinearGradient(0, 0, 0, 540);
    g.addColorStop(0, 'rgba(120,170,180,0)');
    g.addColorStop(0.5, 'rgba(120,170,180,0.04)');
    g.addColorStop(0.7, 'rgba(150,200,205,0.22)');
    g.addColorStop(0.77, 'rgba(130,180,190,0.14)');
    g.addColorStop(0.9, 'rgba(40,70,80,0.08)');
    g.addColorStop(1, 'rgba(10,20,30,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 540);
    return c;
  }

  // ── 월드 정적 레이어 (배우 뒤) ─────────────────────────
  // 층층이 쌓인 정원: 맨 아래는 연못을 건너는 돌다리, 그 위로 이끼 낀 축대 테라스 · 석굴 · 매달린 화단 · 누각 마루가 겹친다
  buildWorld() {
    const W = this.width, H = this.height, gy = this.groundY, D = this.D, K = this.kit;
    const [c, x] = U.makeCanvas(W, H);
    const r = U.rng(88);
    for (const b of D.backs || []) this.drawKitBack(x, b, K);   // 축대 밑 석굴
    for (const t of D.trees) this.tree(x, t.x, (t.y == null ? gy : t.y) - 4, t.kind, r, GARDEN_TREES_NEAR, t.s || 1.7);
    this.drawRailing(x, W, gy);
    for (const p of D.walkways) if (!p.crumble) this.drawTerrace(x, p, (sx) => this.surfaceBelow(sx, p.y + 20).y);
    this.drawDeck(x, W, gy);
    this.bakeKit(x);
    for (const cr of D.crates) for (let s = 0; s < cr.stack; s++) this.drawPlinth(x, cr.x, (cr.y == null ? gy : cr.y) - 46 * (s + 1));
    for (const l of this.lanterns) drawStoneLantern(x, l.x, l.y, GARDEN_LANTERN);
    this.bakeTallFrame(x, K, [{ left: 0, y: D.doors.entry.y, dir: 1 }, { left: W - 72, y: D.doors.exit.y, dir: -1 }]);
    return c;
  }

  // 뒤쪽 돌난간: 엄지기둥 + 하엽동자 + 돌란대 (사이로 연못이 보이게 성글게)
  drawRailing(x, W, gy) {
    const top = gy - 30;
    PX.rect(x, 0, gy - 8, W, 4, GD.stoneDk);
    PX.rect(x, 0, gy - 8, W, 1, GD.stoneMid);
    for (let i = 0; i < W; i += 64) {
      const sx = i + 32;
      PX.rect(x, sx - 2, top + 4, 4, gy - 12 - top, GD.stoneDk);
      PX.rect(x, sx - 5, top + 4, 10, 3, GD.stone);
      PX.rect(x, sx - 5, top + 4, 10, 1, GD.stoneHi);
      PX.rect(x, sx - 4, top + 7, 8, 2, GD.stoneDk);
    }
    PX.rect(x, 0, top, W, 4, GD.stone);
    PX.rect(x, 0, top, W, 1, GD.stoneHi);
    PX.rect(x, 0, top + 3, W, 1, GD.stoneLo);
    for (let i = 0; i < W; i += 64) {
      PX.rect(x, i - 4, top - 8, 8, gy - top + 4, GD.stone);
      PX.rect(x, i - 4, top - 8, 2, gy - top + 4, GD.stoneHi);
      PX.rect(x, i + 3, top - 8, 1, gy - top + 4, GD.stoneLo);
      PX.rect(x, i - 5, top - 11, 10, 3, GD.stoneMid);
      PX.rect(x, i - 3, top - 15, 6, 4, GD.stoneMid);
      PX.rect(x, i - 1, top - 17, 2, 2, GD.stoneHi);
    }
  }

  // 공중정원 마루: 돌기둥 위 나무 마루, 붉은 난간과 청록 난간대, 화분, 아래에 청사초롱
  // foot: 돌기둥이 내려가 닿는 높이 (숫자, 또는 기둥 x → 그 아래 층 높이)
  drawTerrace(x, p, foot) {
    const y = p.y, len = p.x2 - p.x1, footAt = typeof foot === 'function' ? foot : () => foot;
    const n = Math.max(2, Math.round((len - 32) / 130) + 1);
    const sup = [];
    for (let i = 0; i < n; i++) sup.push(Math.round(p.x1 + 16 + ((len - 32) * i) / (n - 1)));
    for (let i = 0; i < sup.length - 1; i++) drawChungsa(x, Math.round((sup[i] + sup[i + 1]) / 2), y + 15, 10, this.hangLanterns);
    for (const sx of sup) {
      const gy = footAt(sx);
      PX.rect(x, sx - 6, y + 14, 12, gy - y - 14, GD.stone);
      PX.rect(x, sx - 6, y + 14, 3, gy - y - 14, GD.stoneHi);
      PX.rect(x, sx + 4, y + 14, 2, gy - y - 14, GD.stoneLo);
      PX.rect(x, sx - 9, y + 14, 18, 5, GD.stoneMid);
      PX.rect(x, sx - 9, gy - 6, 18, 6, GD.stoneMid);
      PX.rect(x, sx - 9, gy - 6, 18, 1, GD.stoneHi);
      PX.poly(x, [[sx - 6, y + 14], [sx - 20, y + 14], [sx - 6, y + 30]], GD.woodDk);
      PX.poly(x, [[sx + 6, y + 14], [sx + 20, y + 14], [sx + 6, y + 30]], GD.woodDk);
    }
    const r = U.rng(p.x1);
    for (let k = p.x1 + 34 + r.int(0, 30); k < p.x2 - 30; k += r.int(90, 150)) this.drawPotPlant(x, k, y, r);
    for (let i = p.x1 + 3; i < p.x2 - 3; i += 7) PX.rect(x, i, y - 16, 2, 14, GD.lacDk);
    PX.rect(x, p.x1, y - 9, len, 2, GD.lac);
    for (let i = p.x1; i <= p.x2; i += 42) {
      const px = Math.min(i, p.x2 - 4);
      PX.rect(x, px, y - 24, 4, 24, GD.lac);
      PX.rect(x, px, y - 24, 1, 24, GD.lacHi);
      PX.rect(x, px - 1, y - 27, 6, 3, GD.jadeHi);
    }
    PX.rect(x, p.x1, y - 22, len, 3, GD.jade);
    PX.rect(x, p.x1, y - 22, len, 1, GD.jadeHi);
    PX.rect(x, p.x1, y, len, 2, GD.woodHi);
    PX.rect(x, p.x1, y + 2, len, 2, GD.woodMid);
    PX.rect(x, p.x1, y + 4, len, 7, GD.wood);
    for (let i = p.x1; i < p.x2; i += 24) PX.rect(x, i, y + 4, 1, 7, GD.woodDk);
    PX.rect(x, p.x1, y + 11, len, 3, GD.jade);
    for (let i = p.x1 + 4; i < p.x2; i += 12) PX.rect(x, i, y + 12, 4, 1, GD.jadeHi);
    PX.rect(x, p.x1, y + 14, len, 1, '#0c1418');
    PX.rect(x, p.x1 - 6, y - 2, 6, 16, GD.lac);
    PX.rect(x, p.x2, y - 2, 6, 16, GD.lac);
  }

  // 청화백자 화분: 분재 소나무 / 꽃나무
  drawPotPlant(x, px, y, r) {
    const kind = r.pick(['pine', 'blossom', 'maple', 'blossom']);
    if (kind === 'pine') {
      PX.line(x, px, y - 11, px - 4, y - 22, '#4a2a20', 2);
      PX.line(x, px - 4, y - 22, px + 3, y - 30, '#4a2a20', 2);
      for (const [dx, dy, w] of [[-12, -24, 13], [-2, -33, 15], [3, -22, 11]]) {
        PX.rect(x, px + dx, y + dy, w, 4, GARDEN_TREES_NEAR.pine[0]);
        PX.rect(x, px + dx + 1, y + dy - 1, w - 2, 3, GARDEN_TREES_NEAR.pine[1]);
        PX.rect(x, px + dx + 2, y + dy - 1, w - 6, 1, GARDEN_TREES_NEAR.pine[2]);
      }
    } else {
      const cols = kind === 'maple' ? GARDEN_TREES_NEAR.maple : GARDEN_TREES_NEAR.blossom;
      PX.line(x, px, y - 11, px + 1, y - 26, '#3a2020', 2);
      const blobs = [[0, -34, 9], [-8, -28, 7], [8, -29, 7], [-3, -40, 6], [5, -38, 6]];
      for (const [dx, dy, rr] of blobs) PX.circle(x, px + dx + 1, y + dy + 2, rr, cols[0]);
      for (const [dx, dy, rr] of blobs) PX.circle(x, px + dx, y + dy, rr - 1, cols[1]);
      for (const [dx, dy, rr] of blobs) PX.circle(x, px + dx - 2, y + dy - 2, Math.max(1, rr - 4), cols[2]);
      for (let k = 0; k < 6; k++) PX.rect(x, px + r.range(-10, 10), y - 26 - r.range(0, 18), 1, 1, cols[3]);
    }
    PX.rect(x, px - 7, y - 10, 14, 10, '#b8c4c8');
    PX.rect(x, px - 8, y - 11, 16, 2, '#d8e0e2');
    PX.rect(x, px - 7, y - 6, 14, 2, '#2e4a7a');
    PX.rect(x, px - 7, y - 10, 2, 10, '#d0dadc');
    PX.rect(x, px + 5, y - 10, 2, 10, '#8a989c');
  }

  // 바닥: 연못을 건너는 돌다리. 윗면·연화문 띠·홍예와 교각, 다리 밑 수면과 연잎
  drawDeck(x, W, gy) {
    const wy = this.wy;
    PX.rect(x, 0, gy + 30, W, wy - gy - 30, '#0a141a');
    const H = this.height;
    for (let y = wy; y < H; y++) {
      const u = (y - wy) / (H - wy);
      x.fillStyle = u < 0.4 ? '#123440' : u < 0.75 ? '#0e2a34' : '#0a2029';
      x.fillRect(0, y, W, 1);
    }
    const r = U.rng(77);
    for (let i = 0; i < W / 14; i++) PX.rect(x, r() * W, wy + 2 + r() * 22, r.int(3, 10), 1, '#1e4a54');
    const span = 190;
    for (let i = -span / 2; i < W + span; i += span) {
      const a = i + 15, b = i + span - 15, mid = (a + b) / 2, half = (b - a) / 2;
      for (let px = Math.floor(a); px < b; px++) {
        const u = (px - mid) / half;
        const curve = Math.round(gy + 34 + 22 * (1 - Math.sqrt(Math.max(0, 1 - u * u))));
        PX.rect(x, px, gy + 30, 1, curve - gy - 30, GD.stoneDk);
        PX.rect(x, px, curve, 1, 2, GD.stoneMid);
      }
      for (let k = 1; k < 10; k++) {
        const u = -1 + (2 * k) / 10, px = mid + u * half;
        PX.rect(x, px, gy + 31 + 22 * (1 - Math.sqrt(1 - u * u)), 1, 4, GD.stoneLo);
      }
      PX.rect(x, i - 15, gy + 30, 30, wy - gy - 28, GD.stoneDk);
      PX.rect(x, i - 15, gy + 30, 2, wy - gy - 28, GD.stoneMid);
      PX.rect(x, i + 13, gy + 30, 2, wy - gy - 28, GD.stoneLo);
      for (let yy = gy + 40; yy < wy; yy += 9) PX.rect(x, i - 15, yy, 30, 1, GD.stoneLo);
      for (let yy = wy + 1; yy < H; yy += 2) PX.rect(x, i - 14 + Math.round(Math.sin(yy * 1.3) * 1.5), yy, 28, 1, '#1a3842');
      PX.rect(x, i - 17, wy - 3, 34, 3, GD.stoneMid);
    }
    // 연잎 · 연꽃
    for (let i = 0; i < W / 60; i++) {
      const lx = Math.round(r() * W), ly = wy + r.int(5, 20), lw = r.int(9, 15);
      PX.rect(x, lx, ly, lw, 3, '#1c3a2c');
      PX.rect(x, lx + 1, ly, lw - 2, 1, '#2e5a40');
      PX.rect(x, lx + (lw >> 1), ly, 1, 2, '#12261c');
      if (r() < 0.35) { PX.rect(x, lx + 3, ly - 3, 3, 3, '#d06688'); PX.rect(x, lx + 4, ly - 4, 1, 2, '#f2b0c4'); }
    }
    // 다리 윗면과 연화문 띠
    PX.rect(x, 0, gy, W, 2, '#aab6bc');
    PX.rect(x, 0, gy + 2, W, 3, GD.stoneMid);
    PX.rect(x, 0, gy + 5, W, 7, GD.stone);
    for (let i = 0; i < W; i += 48) PX.rect(x, i, gy + 2, 1, 10, GD.stoneLo);
    PX.rect(x, 0, gy + 12, W, 1, GD.stoneLo);
    PX.rect(x, 0, gy + 13, W, 13, GD.stoneDk);
    for (let i = 0; i < W; i += 64) {
      const cx = i + 32, cy = gy + 19;
      PX.rect(x, i, gy + 13, 1, 13, GD.stoneLo);
      PX.rect(x, cx - 5, cy - 1, 10, 3, GD.stone);
      PX.rect(x, cx - 1, cy - 4, 3, 9, GD.stone);
      PX.rect(x, cx - 3, cy - 3, 7, 7, GD.stone);
      PX.rect(x, cx - 1, cy - 1, 3, 3, GD.stoneHi);
      PX.rect(x, i + 8, cy, 10, 1, GD.stone); PX.rect(x, i + 8, cy + 1, 1, 2, GD.stone);
      PX.rect(x, i + 46, cy, 10, 1, GD.stone); PX.rect(x, i + 55, cy - 2, 1, 2, GD.stone);
    }
    PX.rect(x, 0, gy + 26, W, 2, GD.stoneMid);
    PX.rect(x, 0, gy + 28, W, 2, '#283038');
  }

  // 상자 대신 화강암 받침돌 (안상 무늬)
  drawPlinth(x, left, top) {
    const s = 46;
    PX.rect(x, left, top, s, s, GD.stoneDk);
    PX.rect(x, left + 2, top + 2, s - 4, s - 4, GD.stone);
    PX.rect(x, left, top, s, 2, GD.stoneHi);
    PX.rect(x, left, top + 2, 2, s - 2, GD.stoneMid);
    PX.rect(x, left + s - 2, top + 2, 2, s - 2, GD.stoneLo);
    PX.rect(x, left, top + s - 2, s, 2, GD.stoneLo);
    PX.rect(x, left + 10, top + 14, s - 20, s - 22, GD.stoneLo);
    PX.rect(x, left + 13, top + 11, s - 26, 3, GD.stoneLo);
    PX.rect(x, left + 11, top + 15, s - 22, s - 25, '#47525c');
    PX.rect(x, left + 11, top + s - 9, s - 22, 1, GD.stoneMid);
    PX.rect(x, left + 4, top + 5, s - 8, 1, GD.stoneMid);
  }

  drawGate(x, left, gy, dir) {
    const w = 72;
    PX.rect(x, left, 150, w, gy - 150, '#16222a');
    PX.rect(x, left + 8, 232, w - 16, gy - 232, '#5a1e22');
    for (let i = left + 14; i < left + w - 10; i += 9) PX.rect(x, i, 232, 1, gy - 232, '#461619');
    PX.rect(x, left + w / 2, 232, 1, gy - 232, '#2a0c10');
    for (let yy = 252; yy < gy - 8; yy += 16) for (let i = left + 14; i < left + w - 12; i += 12) PX.rect(x, i, yy, 2, 2, GD.brassHi);
    // 태극 문양
    const cx = left + w / 2, cy = 300;
    PX.circle(x, cx, cy, 9, '#2c4a94');
    x.save(); x.beginPath(); x.rect(cx - 10, cy - 10, 21, 10); x.clip(); PX.circle(x, cx, cy, 9, '#b8303a'); x.restore();
    PX.circle(x, cx - 4, cy, 4, '#b8303a');
    PX.circle(x, cx + 5, cy, 4, '#2c4a94');
    PX.rect(x, left + 2, 214, 8, gy - 214, GD.lac);
    PX.rect(x, left + 2, 214, 2, gy - 214, GD.lacHi);
    PX.rect(x, left + w - 10, 214, 8, gy - 214, GD.lac);
    PX.rect(x, left, 214, w, 14, GD.jadeDk);
    PX.rect(x, left, 214, w, 2, GD.jade);
    for (let i = left + 4; i < left + w - 4; i += 10) PX.rect(x, i, 219, 6, 5, GD.jade);
    PX.rect(x, left + 22, 196, 28, 14, '#0e1418');
    PX.rect(x, left + 23, 197, 26, 12, '#1c2a30');
    PX.rect(x, left + 23, 197, 26, 1, GD.brassHi);
    roofPoly(x, left + w / 2 + dir * 4, 200, w + 40, 34, GD.roof, GD.roofHi);
    PX.rect(x, left, gy - 8, w, 8, GD.stoneMid);
    PX.rect(x, left, gy - 8, w, 1, GD.stoneHi);
  }

  // ── 매 프레임 그리기 ───────────────────────────────────
  // 세로 시차: 연못 바닥으로 내려가면 건너편 누각 · 수면이 위로 올라가고, 높은 누각에 오르면 하늘이 넓어진다
  drawBackground(ctx, camX, t) {
    this.drawSkyV(ctx, this.sky, 0.05, GARDEN_SKY[0], GARDEN_SKY[GARDEN_SKY.length - 1]);
    this.drawTiled(ctx, this.clouds, camX * 0.04 + t * 3, 0.09);
    this.drawTiled(ctx, this.far, camX * 0.16, 0.18, '#0b1720');
    this.drawPlumes(ctx, this.farPlumes, camX * 0.16, t, 2400, '#2e4652', 0.18);
    this.drawTiled(ctx, this.mid, camX * 0.42, 0.32, GM.waterDk);
    this.eachParallax(this.midWheels, camX * 0.42, 2400, 60, (w, sx, oy) => this.drawMidWheel(ctx, w, sx, t, oy), 0.32);
    this.drawWater(ctx, camX, t, -this.vshift(0.32));
    this.drawPlumes(ctx, this.midPlumes, camX * 0.42, t, 2400, '#5a7a84', 0.32);
    ctx.drawImage(this.fog, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
  }

  // 중경 수차: 수면 위만 그리고, 물에 비친 바퀴는 옅게
  drawMidWheel(ctx, w0, sx, t, oy = 0) {
    const wl = this.wl + oy, w = oy ? { ...w0, y: w0.y + oy, spout: [w0.spout[0], w0.spout[1] + oy] } : w0, R = w.r, ang = t * w.spd;
    ctx.save();
    ctx.beginPath(); ctx.rect(sx - R - 10, w.y - R - 10, R * 2 + 20, wl - (w.y - R - 10)); ctx.clip();
    drawWaterWheel(ctx, sx, w.y, R, ang, MID_WHEEL);
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.rect(sx - R - 10, wl + 1, R * 2 + 20, R); ctx.clip();
    ctx.globalAlpha = 0.25;
    drawWaterWheel(ctx, sx, 2 * wl - w.y, R, -ang, MID_WHEEL);
    ctx.restore();
    ctx.globalAlpha = 1;
    const ox = sx - w.x, x0 = w.spout[0] + ox, y0 = w.spout[1], y1 = w.y - R + 2;
    for (let i = 0; i < 7; i++) {
      const ph = (t * 2.6 + i / 7) % 1;
      PX.rect(ctx, x0 + 1, y0 + ph * (y1 - y0), 2, 3, '#8ab8bc');
    }
    for (let i = 0; i < 6; i++) {
      const ph = (t * 1.9 + i * 0.29) % 1;
      PX.rect(ctx, sx - R + ((i * 17) % (R * 2)), wl - 1 - Math.round(Math.sin(ph * Math.PI) * 2), 2, 1, '#a8d0cc');
    }
  }

  // 수면에 비친 달 (하늘은 움직이지 않으므로 화면 고정 x) + 반짝이는 물결
  drawWater(ctx, camX, t, oy = 0) {
    const wl = this.wl + oy, mx = this.moonX;
    for (let i = 0; i < 18; i++) {
      const half = Math.max(1, 13 - i * 0.55 + Math.sin(t * 2.7 + i * 1.9) * 2.5);
      ctx.globalAlpha = 0.55 - i * 0.022;
      PX.rect(ctx, mx - half + Math.sin(t * 1.9 + i * 0.8) * 2, wl + 2 + i * 3, half * 2, 1, '#d8ecdf');
    }
    const o = camX * 0.42;
    for (let k = 0; k < 34; k++) {
      const s = Math.sin(t * 1.6 + k * 2.17);
      if (s < 0.35) continue;
      const sx = ((((k * 263) % 1200) - o) % 1200 + 1200) % 1200 - 120;
      ctx.globalAlpha = (s - 0.35) * 0.9;
      PX.rect(ctx, sx, wl + 3 + ((k * 7) % 46), 2 + (k % 4) * 2, 1, '#6aa8a8');
    }
    ctx.globalAlpha = 1;
  }

  // 다리 뒤 연못의 큰 수차: 물탱크 → 홈통 → 물줄기, 월드 레이어(난간·다리)가 앞을 가린다
  drawPropsBack(ctx, camX, t) {
    const R = 62;
    for (const w of this.D.wheels) {
      if (w.x < camX - 240 || w.x > camX + CFG.VIEW_W + 120) continue;
      const gy = w.y == null ? this.groundY : w.y, cy = gy - 24, wl = gy - 7;
      const wx = w.x, tx = wx - 132;
      PX.rect(ctx, tx + 4, gy - 150, 3, 150, GD.woodDk);
      PX.rect(ctx, tx + 27, gy - 150, 3, 150, GD.woodDk);
      PX.line(ctx, tx + 6, gy - 40, tx + 28, gy - 110, GD.woodDk, 2);
      PX.rect(ctx, tx, gy - 192, 34, 44, GD.brass);
      PX.circle(ctx, tx + 17, gy - 192, 17, GD.brass);
      PX.rect(ctx, tx, gy - 192, 2, 44, GD.brassHi);
      PX.rect(ctx, tx + 32, gy - 192, 2, 44, GD.brassDk);
      PX.rect(ctx, tx, gy - 178, 34, 2, GD.brassDk);
      PX.rect(ctx, tx, gy - 160, 34, 2, GD.brassDk);
      PX.rect(ctx, tx + 13, gy - 216, 6, 10, '#2a2a2e');
      PX.circle(ctx, tx + 17, gy - 168, 5, '#d8d0b8');
      PX.line(ctx, tx + 17, gy - 168, tx + 17 + Math.cos(t * 0.8) * 4, gy - 168 + Math.sin(t * 0.8) * 4, '#5a1a10', 1);
      const sx0 = tx + 34, sy0 = gy - 158, sx1 = wx - 30, sy1 = gy - 112;
      PX.line(ctx, sx0, sy0, sx1, sy1, GD.wood, 5);
      PX.line(ctx, sx0, sy0 - 2, sx1, sy1 - 2, GD.woodHi, 1);
      PX.line(ctx, sx0 + 2, sy0 - 1, sx1, sy1 - 1, '#5e98a0', 1);
      PX.rect(ctx, Math.round((sx0 + sx1) / 2), Math.round((sy0 + sy1) / 2), 3, gy - Math.round((sy0 + sy1) / 2), GD.woodDk);
      ctx.save();
      ctx.beginPath(); ctx.rect(wx - R - 12, cy - R - 12, R * 2 + 24, wl - (cy - R - 12)); ctx.clip();
      drawWaterWheel(ctx, wx, cy, R, -t * 0.55, WORLD_WHEEL);
      ctx.restore();
      for (let i = 0; i < 8; i++) {
        const ph = (t * 2.8 + i / 8) % 1;
        PX.rect(ctx, sx1 + 1 + ph * 3, sy1 + ph * 24, 2, 3, '#a8d4d4');
      }
      for (let i = 0; i < 12; i++) {
        const ph = (t * 1.7 + i * 0.37) % 1;
        PX.rect(ctx, wx - R + ((i * 23) % (R * 2)), wl - 1 - Math.round(Math.sin(ph * Math.PI) * 3), 2, 1, '#cfe8e6');
      }
      drawGear(ctx, wx + 20, cy - 20, 9, 8, t * 1.8, [GD.brass, GD.brassHi, GD.brassDk]);
    }
  }

  // 다리 밑 물결 반짝임
  drawProps(ctx, camX, t) {
    const wy = this.wy;
    for (let px = Math.floor(camX / 6) * 6; px < camX + CFG.VIEW_W; px += 6) {
      const s = Math.sin(t * 1.4 + px * 0.37) + Math.sin(t * 0.9 - px * 0.11);
      if (s < 1.2) continue;
      ctx.globalAlpha = Math.min(1, (s - 1.2) * 1.5);
      PX.rect(ctx, px, wy + 3 + ((px * 13) % 20), 4, 1, '#5e9ea0');
    }
    ctx.globalAlpha = 1;
  }

  // 흩날리는 꽃잎
  ambient(dt, G) {
    if (Math.random() < dt * 4) {
      G.fx.add({
        type: 'petal', x: G.cam.x + U.rand(-40, CFG.VIEW_W + 140), y: G.cam.y + U.rand(-10, 240),
        vx: U.rand(-26, -8), vy: U.rand(16, 30), life: U.rand(6, 9), drag: 0,
        c: U.pick(['#f2a2ba', '#ffd8e2', '#e27896']), f: U.rand(2, 3.5), ph: U.rand(0, TAU), amp: U.rand(3, 7),
      });
    }
  }
}

MAPS.push({
  id: 'garden', Level: GardenLevel,
  name: '경회루 공중정원', sub: '수차 연못', clear: '공중정원 제압',
  tag: '층층 축대 정원 · 석굴 · 수차 승강판 · 끓는 연못', accent: '#3f9a8a', vignette: '2,10,16',
  width: 7622,
  height: 1600,     // 세로로 긴 맵: 누각 376 · 높은 정원 656 · 축대 위 정원 936 · 석굴 1216 · 연못 돌다리 1496
  groundY: 1496,
  bgRef: 646,
  wallL: 72, wallR: 72,
  reinforce: true,   // 발각되면 징을 울리고 증원이 온다 (CFG.ALARM_*) — 지금 갇힌 구역 · 연호가 선 층에 나타난다
  // 구역 넷 — 관문 탑의 문이 구역마다 다른 층에 나 있다. 적을 모두 쓰러뜨리면 마지막 관문 너머 꼭대기 누각 문(출구)이 열린다
  //  ① 축대 계단 (정원 → 석굴): 계단 축대를 밟아 내려가거나 누각 마루로 건넌다 — 두 길이 석굴 입구에서 만난다
  //  ② 수차 석굴 (석굴 → 높은 정원): 어두운 석굴 위로 축대 정원이 덮여 있다. 수차 승강판을 타거나 층층이 놓인 마루를 밟고 오른다
  //  ③ 끓는 연못 (높은 정원 → 연못 바닥): 매달린 화단 · 잔교 · 돌기둥을 밟고 내려가 연못 오른쪽 마른 돌다리의 문으로
  //  ④ 정원 담장 (연못 바닥 → 꼭대기 누각): 승강판에 올라 담장을 타고 넘거나, 담장 밑을 지나 층층 마루를 밟고 오른다
  gates: [
    { x: 1971, y: 1216, tower: 84 },
    { x: 3971, y: 656, tower: 84 },
    { x: 5371, y: 1496, tower: 84 },
    { x: 7231, y: 376, tower: 84, exit: true },
  ],
  // 입구 · 출구 문 (js/flow.js StageDoor): 맵 양 끝 궁궐 문의 문짝 자리 — 입구는 축대 위 정원, 출구는 꼭대기 누각
  doors: {
    entry: { x1: 8, x2: 64, h: 224, y: 936, dir: 1 },
    exit: { x1: 7558, x2: 7614, h: 224, y: 376, dir: 1 },
  },
  walkways: [
    // ①
    { x1: 251, x2: 859, y: 707 },
    { x1: 943, x2: 1691, y: 936 },
    // ②
    { x1: 2607, x2: 2943, y: 796 },
    { x1: 3167, x2: 3335, y: 1076 },
    { x1: 3363, x2: 3831, y: 936 },
    { x1: 3167, x2: 3335, y: 796 },
    { x1: 3078, x2: 3887, y: 656 },
    // ③
    { x1: 4055, x2: 4363, y: 656 },
    { x1: 4615, x2: 4755, y: 865, crumble: true, regrow: 5 },
    // ④
    { x1: 6555, x2: 6723, y: 1356 },
    { x1: 6723, x2: 7091, y: 1216 },
    { x1: 6555, x2: 6723, y: 1076 },
    { x1: 6723, x2: 7091, y: 936 },
    { x1: 6555, x2: 6723, y: 796 },
    { x1: 6499, x2: 7147, y: 656 },
    { x1: 6611, x2: 6779, y: 516 },
    { x1: 6751, x2: 7147, y: 376 },
  ],
  // 축대(이끼 낀 마름돌 덩어리 — 아래 돌다리까지) · 매달린 화단(bottom: 아래로 지나갈 수 있다) · 돌기둥 · 정원 담장
  solids: [
    // ① 축대 계단
    { x1: 72, x2: 943, top: 936 },
    { x1: 943, x2: 1069, top: 1051 },
    { x1: 1069, x2: 1195, top: 1165 },
    { x1: 1195, x2: 1887, top: 1216 },
    // ② 석굴 바닥 · 석굴을 덮은 축대 정원 · 디딤돌
    { x1: 2055, x2: 3887, top: 1216 },
    { x1: 2055, x2: 2803, top: 936, bottom: 1038 },
    { x1: 2831, x2: 2915, top: 1101, bottom: 1216 },
    // ③ 매달린 화단 · 연못 돌기둥 · 디딤돌
    { x1: 4391, x2: 4615, top: 796, bottom: 865, style: 'planter' },
    { x1: 4755, x2: 4979, top: 936, bottom: 1005, style: 'planter' },
    { x1: 5035, x2: 5119, top: 1076 },
    { x1: 4223, x2: 4307, top: 1381 },
    { x1: 4531, x2: 4615, top: 1381 },
    { x1: 4811, x2: 4895, top: 1381 },
    // ④ 높은 정원 마루 · 정원 담장 (밑으로 지나간다)
    { x1: 5618, x2: 6415, top: 936, bottom: 1017, style: 'planter' },
    { x1: 6415, x2: 6499, top: 656, bottom: 1331 },
    // 꼭대기 누각 문 앞
    { x1: 7315, x2: 7550, top: 376 },
  ],
  backs: [{ x1: 2055, x2: 2971, y1: 1038, y2: 1216 }],   // 석굴 안
  hotFloors: [{ x1: 4055, x2: 5035, kind: 'boil' }],
  lifts: [
    { x1: 2971, x2: 3078, bottom: 1216, top: 656, period: 6.5 },
    { x1: 5511, x2: 5618, bottom: 1496, top: 936, period: 6 },
  ],
  crates: [],
  torches: [
    { x: 887, y: 936 }, { x: 1831, y: 1216 },
    { x: 2747, y: 1216 }, { x: 3237, y: 1076 }, { x: 3831, y: 656 },
    { x: 4307, y: 656 }, { x: 4951, y: 936 }, { x: 5189, y: 1496 },
    { x: 6359, y: 936 }, { x: 5707, y: 1496 }, { x: 7077, y: 656 },
  ],
  wheels: [{ x: 4699, y: 1496 }, { x: 6233, y: 1496 }],
  trees: [
    { x: 181, y: 936, kind: 'blossom' }, { x: 2523, y: 936, kind: 'maple', s: 1.3 },
    { x: 5287, y: 1496, kind: 'pine', s: 1.2 }, { x: 5735, y: 936, kind: 'blossom', s: 1.3 }, { x: 7455, y: 376, kind: 'pine', s: 1.3 },
  ],
  stoneLanterns: [{ x: 125, y: 936 }, { x: 1635, y: 1216 }, { x: 7371, y: 376 }],
  vents: [{ x: 1719, y: 1216 }, { x: 3251, y: 1216 }, { x: 6611, y: 1496 }],
  spawns: [
    // ① 축대 계단
    { x: 391, y: 936, patrol: [139, 915] },
    { x: 733, y: 707, patrol: [279, 845] },
    { x: 1223, y: 936, patrol: [1055, 1677], facing: -1 },
    { x: 1775, y: 1216, patrol: [1251, 1866], facing: -1 },
    // ② 수차 석굴
    { x: 2551, y: 1216, patrol: [2083, 2789] },
    { x: 3363, y: 1216, patrol: [3139, 3859] },
    { x: 2551, y: 936, patrol: [2083, 2789] },
    { x: 3391, y: 656, patrol: [3139, 3859], facing: -1 },
    { x: 3447, y: 936, patrol: [3377, 3817] },
    // ③ 끓는 연못
    { x: 4195, y: 656, patrol: [4083, 4349] },
    { x: 4503, y: 796, patrol: [4419, 4587] },
    { x: 4867, y: 936, patrol: [4783, 4951] },
    { x: 5231, y: 1496, patrol: [5168, 5266], facing: -1 },
    // ④ 정원 담장
    { x: 5791, y: 1496, patrol: [5651, 6387] },
    { x: 5819, y: 936, patrol: [5651, 6387], facing: -1 },
    { x: 6751, y: 1496, patrol: [6555, 7119] },
    { x: 6667, y: 656, patrol: [6527, 6835] },
    { x: 7063, y: 376, patrol: [6772, 7140], facing: -1 },
    // ── 2배 배치: 구역마다 기존 병사 수만큼 더 (③ 끓는 연못은 디딤 돌기둥 위 보초 둘만 — 남는 둘은 ④ 누각 층층 마루로)
    // ①
    { x: 1420, y: 1216, patrol: [1240, 1640], facing: -1 },
    { x: 1550, y: 936, patrol: [1380, 1680], facing: -1 },
    { x: 420, y: 707, patrol: [270, 600] },
    { x: 800, y: 936, patrol: [640, 930], facing: -1 },
    // ②
    { x: 2780, y: 796, patrol: [2630, 2920] },
    { x: 3250, y: 1076, patrol: [3185, 3315] },
    { x: 3750, y: 656, patrol: [3560, 3870], facing: -1 },
    { x: 3640, y: 1216, patrol: [3480, 3800] },   // (수차 승강판 굴 밑에 두면 내려오는 판이 몸을 가른다)
    { x: 2250, y: 936, patrol: [2100, 2450], facing: -1 },
    // ③
    { x: 4573, y: 1381, patrol: [4558, 4588] },
    { x: 5077, y: 1076, patrol: [5060, 5094], facing: -1 },
    // ④
    { x: 6250, y: 1496, patrol: [6000, 6450] },
    { x: 6250, y: 936, patrol: [6050, 6400], facing: -1 },
    { x: 6900, y: 1216, patrol: [6745, 7070] },
    { x: 6900, y: 936, patrol: [6745, 7070], facing: -1 },
    { x: 6640, y: 1356, patrol: [6575, 6705] },
    { x: 6640, y: 1076, patrol: [6575, 6705], facing: -1 },
    { x: 6700, y: 516, patrol: [6630, 6760] },
  ],
  checkpoints: [{ x: 181, y: 936 }, { x: 2111, y: 1216 }, { x: 4111, y: 656 }, { x: 5483, y: 1496 }],
  hints: [
    { x: 391, text: '창끝이 번쩍이면 Shift — 대시하는 동안은 무적 · 축대 계단을 내려가 석굴 입구의 문으로 (누각 마루로 건너도 된다)' },
    { x: 2111, text: '어두운 석굴 — 수차 승강판을 타거나 층층이 놓인 마루를 밟고 높은 정원의 문으로 · S+Space로 마루 아래로 내려선다' },
    { x: 4111, text: '끓는 연못 바닥으로 — 매달린 화단 · 잔교 · 돌기둥을 밟고 내려가라 · 문은 연못 오른쪽 마른 돌다리에 있다' },
    { x: 5497, text: '꼭대기 누각의 문 — 승강판으로 올라 담장을 타고 넘거나, 담장 밑을 지나 층층 마루를 밟고 올라라' },
  ],
});
