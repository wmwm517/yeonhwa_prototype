'use strict';
// ─────────────────────────────────────────────────────────────
// 맵 1 — 기화궁 외곽 · 증기 다리 (스토리보드 CUT 07·08 분위기)
// 보랏빛 황혼, 증기 배관과 톱니바퀴, 위층 통로가 있는 다리
// ─────────────────────────────────────────────────────────────
const MID_GEAR = ['#3b2b52', '#55406e', '#241a33'];
const WORLD_GEAR = ['#6a4a3a', '#a07a52', '#2a1a20'];
const BRIDGE_SKY = ['#110c1d', '#161026', '#1d1430', '#24183a', '#2c1d43', '#36224b', '#422851', '#4f2e56', '#5e3459', '#6e3b5b', '#7e435d', '#8c4b5e'];

class BridgeLevel extends Level {
  build() {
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
    ditherGradient(x, 960, 540, BRIDGE_SKY, 1.1);
    const r = U.rng(42);
    for (let i = 0; i < 110; i++) {
      const sx = r() * 960, sy = r() * r() * 260;
      x.fillStyle = `rgba(230,215,255,${0.25 + r() * 0.6})`;
      x.fillRect(Math.round(sx), Math.round(sy), 1, 1);
      if (r() < 0.08) { x.fillRect(Math.round(sx) - 1, Math.round(sy), 3, 1); x.fillRect(Math.round(sx), Math.round(sy) - 1, 1, 3); }
    }
    // 달 (CUT 05 분위기)
    const mx = 770, my = 98, mr = 24;
    const g = x.createRadialGradient(mx, my, mr, mx, my, 130);
    g.addColorStop(0, 'rgba(255,225,205,0.22)');
    g.addColorStop(1, 'rgba(255,225,205,0)');
    x.fillStyle = g; x.fillRect(mx - 140, my - 140, 280, 280);
    PX.circle(x, mx, my, mr, '#e6d2bc');
    x.save();
    x.beginPath(); x.arc(mx + 0.5, my + 0.5, mr + 0.5, 0, TAU); x.clip();
    PX.circle(x, mx - 4, my - 4, mr - 2, '#f4e6d4');
    PX.circle(x, mx - 7, my - 3, 5, '#dcc6ae');
    PX.circle(x, mx + 6, my + 6, 4, '#dcc6ae');
    PX.circle(x, mx + 2, my - 9, 3, '#e2ceb8');
    x.restore();
    return c;
  }

  buildClouds() {
    const W = 1920;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(7);
    const banks = [
      { y: 150, n: 7, cols: ['#21182f', '#2b1f3d', '#3a2a4e'] },
      { y: 232, n: 8, cols: ['#2b1f3c', '#38294c', '#4b3660'] },
      { y: 318, n: 9, cols: ['#3a2848', '#4a3456', '#5e4268'] },
    ];
    for (const b of banks) {
      for (let i = 0; i < b.n; i++) {
        const cx = r() * W, span = r.range(160, 340), k = r.int(6, 10);
        const blobs = [];
        for (let j = 0; j < k; j++) {
          const u = j / (k - 1);
          const rr = (10 + Math.sin(u * Math.PI) * r.range(16, 30)) | 0;
          blobs.push([cx + (u - 0.5) * span, b.y + r.range(-6, 6) - Math.sin(u * Math.PI) * 8, rr]);
        }
        for (const [pass, dx, dy, sc] of [[0, 0, 4, 1], [1, 0, 0, 1], [2, -3, -4, 0.66]]) {
          for (const [bx, by, br] of blobs) {
            for (const o of [-W, 0, W]) PX.circle(x, bx + dx + o, by + dy, br * sc, b.cols[pass]);
          }
        }
      }
    }
    return c;
  }

  buildFar() {
    const W = 2400;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(1234);
    this.farPlumes = [];
    const base = 392;
    // 아주 먼 산등성이
    x.fillStyle = '#3a2647';
    for (let i = 0; i < W; i++) {
      const h = 34 + 16 * Math.sin((i / W) * TAU * 3 + 1) + 7 * Math.sin((i / W) * TAU * 7 + 2);
      x.fillRect(i, Math.round(base - h), 1, Math.round(h) + 4);
    }
    const body = '#2a1d38', roof = '#241830', hi = '#4a3458', win = ['#8a5040', '#c07a48', '#e09a58'];
    let xx = 30;
    while (xx < W - 220) {
      const kind = r.pick(['hall', 'hall', 'pagoda', 'wall', 'chimney', 'hall', 'chimney']);
      const by = base + r.range(-4, 6);
      if (kind === 'hall') {
        const w = r.range(90, 170), h = r.range(22, 36), cx = xx + w / 2;
        PX.rect(x, xx, by - h, w, h + 30, body);
        if (r() < 0.45) {
          PX.rect(x, cx - w * 0.28, by - h - 26, w * 0.56, 14, body);
          roofPoly(x, cx, by - h - 12, w * 0.7, 14, roof, hi);
        }
        roofPoly(x, cx, by - h, w + 22, r.range(16, 22), roof, hi);
        for (let k = xx + 6; k < xx + w - 8; k += 11) if (r() < 0.55) PX.rect(x, k, by - h + 8, 4, 6, r.pick(win));
        xx += w + r.range(26, 80);
      } else if (kind === 'pagoda') {
        const tiers = r.int(3, 5);
        let tw = r.range(46, 60), y = by;
        const cx = xx + tw / 2 + 10;
        for (let i = 0; i < tiers; i++) {
          PX.rect(x, cx - tw * 0.33, y - 11, tw * 0.66, 12, body);
          if (r() < 0.6) PX.rect(x, cx - 2, y - 8, 4, 5, r.pick(win));
          roofPoly(x, cx, y - 11, tw, 9, roof, hi);
          y -= 19; tw *= 0.82;
        }
        PX.rect(x, cx - 1, y - 6, 2, 14, roof);
        xx += 90 + r.range(20, 60);
      } else if (kind === 'wall') {
        const w = r.range(160, 260);
        PX.rect(x, xx, by - 14, w, 16, body);
        PX.rect(x, xx - 3, by - 17, w + 6, 3, roof);
        PX.rect(x, xx - 3, by - 17, w + 6, 1, hi);
        const gx = xx + w * r.range(0.3, 0.7);
        PX.rect(x, gx - 12, by - 26, 24, 26, body);
        roofPoly(x, gx, by - 26, 34, 10, roof, hi);
        xx += w + r.range(20, 50);
      } else {
        const w = r.range(8, 12), h = r.range(90, 150), cx = xx + 10;
        PX.rect(x, cx - w / 2, by - h, w, h, '#221a30');
        PX.rect(x, cx - w / 2 - 2, by - h - 4, w + 4, 4, '#2c2240');
        PX.rect(x, cx - w / 2, by - h * 0.6, w, 2, '#3a2a48');
        this.farPlumes.push({ x: cx, y: by - h - 4, s: 0.7 });
        xx += 40 + r.range(10, 40);
      }
    }
    PX.rect(x, 0, base + 4, W, 540 - base, '#1e1529');
    return c;
  }

  buildMid() {
    const W = 2400;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(99);
    this.midGears = [];
    this.midPlumes = [];
    const base = 432;
    const dark = '#211830', body = '#2c2040', light = '#3d2c54', brass = '#6a4e42', brassHi = '#8a6a52', win = '#c47a48';
    const pipeH = (x0, x1, y, th) => {
      PX.rect(x, x0, y, x1 - x0, th, '#34264a');
      PX.rect(x, x0, y, x1 - x0, 2, '#4a3862');
      PX.rect(x, x0, y + th - 2, x1 - x0, 2, '#1e1630');
      for (let i = x0 + 20; i < x1; i += 70) PX.rect(x, i, y - 2, 5, th + 4, '#433258');
    };
    const pipeV = (cx, y0, y1, th) => {
      PX.rect(x, cx - th / 2, y0, th, y1 - y0, '#34264a');
      PX.rect(x, cx - th / 2, y0, 2, y1 - y0, '#4a3862');
      PX.rect(x, cx + th / 2 - 2, y0, 2, y1 - y0, '#1e1630');
      for (let i = y0 + 14; i < y1; i += 46) PX.rect(x, cx - th / 2 - 2, i, th + 4, 4, '#433258');
    };
    pipeH(0, W, 228, 10);
    pipeH(0, W, 340, 14);
    let xx = 40;
    while (xx < W - 200) {
      const kind = r.pick(['tank', 'tower', 'pipes', 'chimney', 'tank', 'hallM']);
      if (kind === 'tank') {
        const w = r.range(70, 104), h = r.range(120, 170), cx = xx + w / 2;
        PX.circle(x, cx, base - h + w * 0.3, w / 2, body);
        PX.rect(x, xx, base - h + w * 0.3, w, h - w * 0.3, body);
        PX.rect(x, xx, base - h + w * 0.3, 3, h - w * 0.3, light);
        PX.rect(x, xx + w - 4, base - h + w * 0.3, 4, h - w * 0.3, dark);
        for (const f of [0.35, 0.6, 0.85]) {
          const yy = base - h + h * f;
          PX.rect(x, xx, yy, w, 3, brass);
          for (let k = xx + 4; k < xx + w - 2; k += 8) PX.rect(x, k, yy + 1, 1, 1, brassHi);
        }
        PX.circle(x, cx, base - h * 0.5, 8, brass);
        PX.circle(x, cx, base - h * 0.5, 6, '#4a3a40');
        PX.line(x, cx, base - h * 0.5, cx + 4, base - h * 0.5 - 3, brassHi, 1);
        this.midPlumes.push({ x: cx + w * 0.25, y: base - h + 4, s: 0.6 });
        xx += w + r.range(30, 70);
      } else if (kind === 'tower') {
        const w = r.range(40, 58), h = r.range(220, 280);
        PX.rect(x, xx, base - h, 4, h, body);
        PX.rect(x, xx + w - 4, base - h, 4, h, body);
        for (let y = base - h + 30; y < base; y += 34) {
          PX.line(x, xx + 2, y, xx + w - 2, y + 30, dark, 2);
          PX.line(x, xx + w - 2, y, xx + 2, y + 30, dark, 2);
          PX.rect(x, xx, y, w, 2, body);
        }
        PX.rect(x, xx - 6, base - h - 22, w + 12, 22, body);
        for (let k = xx - 2; k < xx + w + 4; k += 8) PX.rect(x, k, base - h - 16, 3, 5, win);
        roofPoly(x, xx + w / 2, base - h - 22, w + 30, 16, '#261c36', light);
        xx += w + r.range(40, 90);
      } else if (kind === 'pipes') {
        const n = r.int(2, 3);
        for (let i = 0; i < n; i++) pipeV(xx + i * 24 + 10, r.range(150, 230), base, r.range(12, 18));
        this.midGears.push({ x: xx + n * 12 + 4, y: r.range(250, 320), r: r.range(26, 44) | 0, teeth: r.int(10, 15), spd: r.pick([-1, 1]) * r.range(0.25, 0.6) });
        xx += n * 24 + r.range(60, 120);
      } else if (kind === 'chimney') {
        const w = r.range(16, 22), h = r.range(200, 260), cx = xx + w / 2;
        PX.rect(x, xx, base - h, w, h, body);
        PX.rect(x, xx, base - h, 3, h, light);
        PX.rect(x, xx - 3, base - h - 6, w + 6, 6, light);
        for (let y = base - h + 30; y < base; y += 50) PX.rect(x, xx, y, w, 3, brass);
        this.midPlumes.push({ x: cx, y: base - h - 6, s: 1 });
        xx += w + r.range(40, 80);
      } else {
        // 증기 설비를 단 전각
        const w = r.range(110, 160), h = r.range(50, 70), cx = xx + w / 2;
        PX.rect(x, xx, base - h, w, h, body);
        for (let k = xx + 8; k < xx + w - 10; k += 14) PX.rect(x, k, base - h + 14, 6, 10, r() < 0.6 ? win : dark);
        roofPoly(x, cx, base - h, w + 26, 20, '#261c36', light);
        this.midGears.push({ x: cx, y: base - h - 34, r: 18, teeth: 9, spd: r.pick([-1, 1]) * 0.8 });
        xx += w + r.range(40, 80);
      }
    }
    PX.rect(x, 0, base, W, 540 - base, dark);
    return c;
  }

  buildFog() {
    const [c, x] = U.makeCanvas(4, 540);
    const g = x.createLinearGradient(0, 0, 0, 540);
    g.addColorStop(0, 'rgba(140,90,130,0)');
    g.addColorStop(0.45, 'rgba(140,90,130,0.06)');
    g.addColorStop(0.72, 'rgba(150,95,130,0.30)');
    g.addColorStop(0.84, 'rgba(120,70,110,0.22)');
    g.addColorStop(1, 'rgba(40,20,40,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 540);
    return c;
  }

  // ── 월드 정적 레이어 (배우 뒤) ─────────────────────────
  buildWorld() {
    const W = this.width, gy = this.groundY, D = this.D;
    const [c, x] = U.makeCanvas(W, 540);
    // 뒤쪽 돌난간
    const top = gy - 34;
    for (let i = 0; i < W; i += 10) {
      PX.rect(x, i + 3, top + 5, 3, gy - 9 - top - 5, COL.stoneDk);
      PX.rect(x, i + 3, top + 5, 1, gy - 9 - top - 5, '#6a5674');
    }
    PX.rect(x, 0, top, W, 3, COL.stoneHi);
    PX.rect(x, 0, top + 3, W, 2, COL.stone);
    PX.rect(x, 0, gy - 9, W, 3, COL.stone);
    PX.rect(x, 0, gy - 6, W, 1, COL.stoneLo);
    for (let i = 40; i < W; i += 80) {
      PX.rect(x, i - 3, top - 6, 8, 40, COL.stone);
      PX.rect(x, i - 3, top - 6, 2, 40, COL.stoneHi);
      PX.rect(x, i - 5, top - 9, 12, 4, '#8a7590');
      PX.rect(x, i - 1, top - 13, 4, 4, '#8a7590');
    }
    // 위층 통로
    for (const p of D.walkways) this.drawWalkway(x, p, gy);
    // 바닥 다리
    this.drawDeck(x, W, gy);
    // 상자
    for (const cr of D.crates) for (let s = 0; s < cr.stack; s++) this.drawCrate(x, cr.x, gy - 46 * (s + 1));
    // 석등
    for (const lx of D.stoneLanterns) drawStoneLantern(x, lx, gy, { stone: COL.stone, stoneHi: COL.stoneHi, body: '#4e4058' });
    // 양 끝 궁궐 문
    this.drawGate(x, 0, gy, 1);
    this.drawGate(x, W - 72, gy, -1);
    return c;
  }

  drawDeck(x, W, gy) {
    PX.rect(x, 0, gy + 49, W, 540 - gy - 49, '#170f1b');
    for (let i = 0; i < W; i += 160) {
      PX.line(x, i, gy + 50, i + 80, 540, '#24182a', 3);
      PX.line(x, i + 160, gy + 50, i + 80, 540, '#24182a', 3);
    }
    const py = gy + 60;
    PX.rect(x, 0, py, W, 14, COL.pipe);
    PX.rect(x, 0, py, W, 2, COL.pipeHi);
    PX.rect(x, 0, py + 12, W, 2, COL.pipeLo);
    for (let i = 40; i < W; i += 130) {
      PX.rect(x, i, py - 3, 6, 20, '#5e3e54');
      PX.rect(x, i + 1, py - 2, 1, 18, '#7a5a70');
    }
    PX.rect(x, 0, gy, W, 2, COL.woodHi);
    PX.rect(x, 0, gy + 2, W, 3, COL.woodMid);
    PX.rect(x, 0, gy + 5, W, 8, COL.wood);
    for (let i = 0; i < W; i += 32) PX.rect(x, i, gy + 5, 1, 8, COL.woodDk);
    PX.rect(x, 0, gy + 13, W, 2, COL.gold);
    for (let i = 0; i < W; i += 6) PX.rect(x, i, gy + 13, 2, 1, '#6a4a30');
    PX.rect(x, 0, gy + 15, W, 30, '#3a1a22');
    for (let i = 0; i < W; i += 72) {
      PX.rect(x, i + 3, gy + 18, 66, 24, '#5a2630');
      PX.rect(x, i + 6, gy + 21, 60, 18, '#43202a');
      const cx = i + 36, cy = gy + 30;
      PX.poly(x, [[cx, cy - 7], [cx + 12, cy], [cx, cy + 7], [cx - 12, cy]], '#7a3a3e');
      PX.poly(x, [[cx, cy - 4], [cx + 7, cy], [cx, cy + 4], [cx - 7, cy]], '#43202a');
      PX.rect(x, cx - 1, cy - 1, 2, 2, COL.goldHi);
      PX.rect(x, i + 10, cy - 1, 12, 1, '#7a3a3e');
      PX.rect(x, i + 50, cy - 1, 12, 1, '#7a3a3e');
      PX.rect(x, i, gy + 15, 3, 30, '#2a1218');
    }
    PX.rect(x, 0, gy + 45, W, 2, '#7a5a3a');
    PX.rect(x, 0, gy + 47, W, 2, '#24101a');
  }

  drawWalkway(x, p, gy) {
    const y = p.y, len = p.x2 - p.x1;
    const n = Math.max(2, Math.round((len - 40) / 160) + 1);
    const sup = [];
    for (let i = 0; i < n; i++) sup.push(Math.round(p.x1 + 20 + ((len - 40) * i) / (n - 1)));
    for (let i = 0; i < sup.length - 1; i++) {
      PX.line(x, sup[i] + 6, y + 16, sup[i + 1] - 6, y + 70, '#2e1c26', 2);
      PX.line(x, sup[i + 1] - 6, y + 16, sup[i] + 6, y + 70, '#2e1c26', 2);
    }
    sup.forEach((sx, i) => {
      PX.rect(x, sx - 6, y + 12, 12, gy - y - 12, '#3e2430');
      PX.rect(x, sx - 6, y + 12, 2, gy - y - 12, '#5a3440');
      PX.rect(x, sx + 4, y + 12, 2, gy - y - 12, '#2a1620');
      for (let yy = y + 40; yy < gy - 10; yy += 38) PX.rect(x, sx - 7, yy, 14, 3, COL.gold);
      PX.rect(x, sx - 9, gy - 6, 18, 6, COL.stone);
      PX.rect(x, sx - 9, gy - 6, 18, 1, COL.stoneHi);
      PX.poly(x, [[sx - 6, y + 13], [sx - 18, y + 13], [sx - 6, y + 28]], '#4a2a32');
      PX.poly(x, [[sx + 6, y + 13], [sx + 18, y + 13], [sx + 6, y + 28]], '#4a2a32');
      if (i % 2 === 1) {
        // 붉은 깃발
        PX.rect(x, sx + 8, y + 18, 11, 62, '#8e2433');
        PX.rect(x, sx + 8, y + 18, 11, 3, COL.goldHi);
        PX.rect(x, sx + 8, y + 18, 2, 62, '#a83a42');
        PX.poly(x, [[sx + 8, y + 80], [sx + 19, y + 80], [sx + 13, y + 86]], '#8e2433');
        PX.circle(x, sx + 13, y + 40, 3, COL.goldHi);
        PX.rect(x, sx + 13, y + 40, 1, 1, '#8e2433');
      }
    });
    PX.rect(x, p.x1, y + 15, len, 6, COL.pipe);
    PX.rect(x, p.x1, y + 15, len, 1, COL.pipeHi);
    for (let lx = p.x1 + 70; lx < p.x2 - 40; lx += 115) {
      if (sup.some((s) => Math.abs(s - lx) < 26)) continue;
      PX.rect(x, lx, y + 21, 1, 10, '#1a1018');
      PX.rect(x, lx - 3, y + 30, 7, 2, COL.goldHi);
      PX.rect(x, lx - 4, y + 32, 9, 9, '#b8323a');
      PX.rect(x, lx - 4, y + 32, 2, 9, '#d8484a');
      PX.rect(x, lx - 1, y + 32, 1, 9, '#7a1a22');
      PX.rect(x, lx - 3, y + 41, 7, 2, COL.goldHi);
      PX.rect(x, lx, y + 43, 1, 4, '#c9a04a');
      this.hangLanterns.push({ x: lx, y: y + 36 });
    }
    // 난간 (배우 뒤)
    for (let i = p.x1 + 2; i < p.x2 - 2; i += 8) PX.rect(x, i, y - 20, 2, 18, '#3e2228');
    for (let i = p.x1; i <= p.x2; i += 40) {
      PX.rect(x, Math.min(i, p.x2 - 4), y - 27, 4, 27, '#4c2a2f');
      PX.rect(x, Math.min(i, p.x2 - 4) - 1, y - 29, 6, 3, '#7a4a42');
    }
    PX.rect(x, p.x1, y - 24, len, 3, '#6e3f3a');
    PX.rect(x, p.x1, y - 24, len, 1, '#8a5246');
    // 마루
    PX.rect(x, p.x1, y, len, 2, COL.woodHi);
    PX.rect(x, p.x1, y + 2, len, 2, COL.woodMid);
    PX.rect(x, p.x1, y + 4, len, 8, COL.wood);
    for (let i = p.x1; i < p.x2; i += 28) PX.rect(x, i, y + 4, 1, 8, COL.woodDk);
    PX.rect(x, p.x1, y + 12, len, 2, COL.gold);
    PX.rect(x, p.x1, y + 14, len, 2, '#24141a');
    PX.rect(x, p.x1 - 6, y - 2, 6, 16, '#6e3f3a');
    PX.rect(x, p.x2, y - 2, 6, 16, '#6e3f3a');
  }

  drawCrate(x, left, top) {
    const s = 46;
    PX.rect(x, left, top, s, s, '#5a3626');
    PX.rect(x, left + 3, top + 3, s - 6, s - 6, '#7a4a30');
    for (let i = top + 13; i < top + s - 4; i += 11) PX.rect(x, left + 3, i, s - 6, 1, '#5a3626');
    PX.line(x, left + 4, top + s - 5, left + s - 5, top + 4, '#9a6440', 2);
    PX.rect(x, left, top, s, 1, '#9a6440');
    for (const [cx, cy] of [[0, 0], [s - 6, 0], [0, s - 6], [s - 6, s - 6]]) {
      PX.rect(x, left + cx, top + cy, 6, 6, '#a07a48');
      PX.rect(x, left + cx + 2, top + cy + 2, 2, 2, '#5a3a20');
    }
  }

  drawGate(x, left, gy, dir) {
    const w = 72;
    PX.rect(x, left, 150, w, gy - 150, '#22141c');
    PX.rect(x, left + 8, 232, w - 16, gy - 232, '#4a1e24');
    for (let i = left + 14; i < left + w - 10; i += 9) PX.rect(x, i, 232, 1, gy - 232, '#3a161c');
    for (let yy = 244; yy < gy - 6; yy += 12) for (let i = left + 14; i < left + w - 12; i += 12) PX.rect(x, i, yy, 2, 2, '#c09050');
    PX.rect(x, left + 2, 214, 8, gy - 214, '#8a2a30');
    PX.rect(x, left + 2, 214, 2, gy - 214, '#a83a3a');
    PX.rect(x, left + w - 10, 214, 8, gy - 214, '#8a2a30');
    PX.rect(x, left, 214, w, 14, '#6a2a2a');
    PX.rect(x, left, 214, w, 2, '#8a3a36');
    PX.rect(x, left + 22, 196, 28, 14, '#1a0e14');
    PX.rect(x, left + 23, 197, 26, 12, '#2a1a20');
    PX.rect(x, left + 23, 197, 26, 1, COL.goldHi);
    roofPoly(x, left + w / 2 + dir * 4, 200, w + 40, 34, '#2a1a26', '#4a3046');
  }

  // ── 매 프레임 그리기 ───────────────────────────────────
  drawBackground(ctx, camX, t) {
    ctx.drawImage(this.sky, 0, 0);
    this.drawTiled(ctx, this.clouds, camX * 0.04 + t * 4);
    this.drawTiled(ctx, this.far, camX * 0.16);
    this.drawPlumes(ctx, this.farPlumes, camX * 0.16, t, 2400, '#4e3a60');
    this.drawTiled(ctx, this.mid, camX * 0.42);
    this.eachParallax(this.midGears, camX * 0.42, 2400, 10, (g, sx) => drawGear(ctx, sx, g.y, g.r, g.teeth, t * g.spd, MID_GEAR));
    this.drawPlumes(ctx, this.midPlumes, camX * 0.42, t, 2400, '#5e4870');
    ctx.drawImage(this.fog, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
  }

  drawProps(ctx, camX, t) {
    for (const g of this.D.gears) {
      if (g.x < camX - 60 || g.x > camX + CFG.VIEW_W + 60) continue;
      drawGear(ctx, g.x, g.y, g.r, g.teeth, t * g.spd, WORLD_GEAR);
    }
  }
}

MAPS.push({
  id: 'bridge', Level: BridgeLevel,
  name: '기화궁 외곽', sub: '증기 다리', clear: '외곽 제압',
  tag: '증기 배관 · 톱니바퀴 · 위층 통로', accent: '#b4566e', vignette: '10,4,18',
  width: 3600,
  groundY: 456,
  wallL: 72, wallR: 72,
  walkways: [
    { x1: 1150, x2: 1660, y: 286 },
    { x1: 2170, x2: 2640, y: 286 },
    { x1: 2900, x2: 3330, y: 286 },
  ],
  // 상자 (발판). stack: 2 = 두 칸 높이
  crates: [
    { x: 1040, stack: 1 }, { x: 1086, stack: 2 },
    { x: 2060, stack: 1 }, { x: 2106, stack: 2 },
    { x: 2808, stack: 1 }, { x: 2854, stack: 2 },
  ],
  torches: [
    { x: 860, y: 456 }, { x: 1400, y: 456 }, { x: 1590, y: 286 },
    { x: 2340, y: 456 }, { x: 2500, y: 286 }, { x: 2770, y: 456 }, { x: 3130, y: 286 },
  ],
  stoneLanterns: [420, 980, 1900, 3440],
  vents: [560, 1830, 2720, 3380],
  gears: [
    { x: 300, y: 534, r: 26, teeth: 12, spd: 0.6 }, { x: 352, y: 528, r: 16, teeth: 9, spd: -1.0 },
    { x: 1260, y: 534, r: 30, teeth: 14, spd: -0.45 }, { x: 2010, y: 532, r: 24, teeth: 12, spd: 0.7 },
    { x: 2064, y: 538, r: 14, teeth: 8, spd: -1.2 }, { x: 2950, y: 534, r: 28, teeth: 13, spd: 0.5 },
  ],
  spawns: [
    { x: 640, y: 456, patrol: [500, 800] },
    { x: 1320, y: 456, patrol: [1250, 1390] },
    { x: 1480, y: 456, patrol: [1440, 1570], facing: -1 },
    { x: 1720, y: 456, patrol: [1660, 1820] },
    { x: 1260, y: 286, patrol: [1185, 1420] },
    { x: 1520, y: 286, patrol: [1450, 1630], facing: -1 },
    { x: 2260, y: 456, patrol: [2200, 2310] },
    { x: 2440, y: 456, patrol: [2390, 2540] },
    { x: 2660, y: 456, patrol: [2600, 2730], facing: -1 },
    { x: 2380, y: 286, patrol: [2210, 2600] },
    { x: 2990, y: 286, patrol: [2930, 3070] },
    { x: 3240, y: 286, patrol: [3170, 3300], facing: -1 },
    { x: 3000, y: 456, patrol: [2920, 3100] },
    { x: 3330, y: 456, patrol: [3220, 3440] },
  ],
  checkpoints: [150, 980, 1960],
  hints: [
    { x: 330, text: 'Q 낫 모드 — 좌클릭 3연격 (3타는 넉백)' },
    { x: 990, text: '연막으로 시야를 가리면 적은 혼란에 빠진다 · 연기가 횃불에 닿으면 폭발' },
    { x: 1970, text: '연막 속 혼란한 적은 낫 한 번에 — 일격 처치' },
  ],
});
