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
    this.kit = KIT.bridge;   // 기단 · 승강판 · 잔교 · 수로 색 (js/stage.js)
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
  // 여러 층 다리: 맨 아래 끓는 수로 · 다리 밑 정비 통로(쇠 트러스) · 본 다리 마루 · 위층 통로 · 꼭대기 망루 통로.
  // 층 마루 · 관문 탑 · 기단은 stage.js 키트가, 통로 · 상자 · 석등은 여기서 그린다
  buildWorld() {
    const W = this.width, H = this.height, gy = this.groundY, D = this.D, K = this.kit;
    const [c, x] = U.makeCanvas(W, H);
    for (const b of D.backs || []) this.drawKitBack(x, b, K);   // 다리 밑 정비 통로
    for (const b of D.piers || []) this.drawKitBlock(x, { ...b, bottom: b.bottom == null ? gy : b.bottom }, K);   // 다리 교각 (그림만)
    this.drawKitBlock(x, { x1: 0, x2: W, top: gy, bottom: H }, K);   // 맨 아래 수로 바닥
    for (const p of D.walkways) if (!p.crumble) this.drawWalkway(x, p, (sx) => this.surfaceBelow(sx, p.y + 20).y);
    this.bakeKit(x);
    for (const cr of D.crates) for (let s = 0; s < cr.stack; s++) this.drawCrate(x, cr.x, (cr.y == null ? gy : cr.y) - 46 * (s + 1));
    for (const l of this.lanterns) drawStoneLantern(x, l.x, l.y, { stone: COL.stone, stoneHi: COL.stoneHi, body: '#4e4058' });
    this.bakeTallFrame(x, K, [{ left: 0, y: D.doors.entry.y, dir: 1 }, { left: W - 72, y: D.doors.exit.y, dir: -1 }]);
    return c;
  }

  // foot: 받침 기둥이 내려가 닿는 높이 (숫자, 또는 기둥 x → 그 아래 층 높이)
  drawWalkway(x, p, foot) {
    const y = p.y, len = p.x2 - p.x1, footAt = typeof foot === 'function' ? foot : () => foot;
    const n = Math.max(2, Math.round((len - 40) / 160) + 1);
    const sup = [];
    for (let i = 0; i < n; i++) sup.push(Math.round(p.x1 + 20 + ((len - 40) * i) / (n - 1)));
    for (let i = 0; i < sup.length - 1; i++) {
      PX.line(x, sup[i] + 6, y + 16, sup[i + 1] - 6, y + 70, '#2e1c26', 2);
      PX.line(x, sup[i + 1] - 6, y + 16, sup[i] + 6, y + 70, '#2e1c26', 2);
    }
    sup.forEach((sx, i) => {
      const gy = footAt(sx);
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
  // 세로 시차: 다리 밑으로 내려가면 먼 산 · 성곽이 위로 올라가고 아래는 어둠이 찬다 (높이 오르면 하늘이 넓어진다)
  drawBackground(ctx, camX, t) {
    this.drawSkyV(ctx, this.sky, 0.05, BRIDGE_SKY[0], BRIDGE_SKY[BRIDGE_SKY.length - 1]);
    this.drawTiled(ctx, this.clouds, camX * 0.04 + t * 4, 0.09);
    this.drawTiled(ctx, this.far, camX * 0.16, 0.18, '#1e1529');
    this.drawPlumes(ctx, this.farPlumes, camX * 0.16, t, 2400, '#4e3a60', 0.18);
    this.drawTiled(ctx, this.mid, camX * 0.42, 0.32, '#211830');
    this.eachParallax(this.midGears, camX * 0.42, 2400, 10, (g, sx, oy) => drawGear(ctx, sx, g.y + oy, g.r, g.teeth, t * g.spd, MID_GEAR), 0.32);
    this.drawPlumes(ctx, this.midPlumes, camX * 0.42, t, 2400, '#5e4870', 0.32);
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
  tag: '여러 층 증기 다리 · 톱니바퀴 · 끓는 수로', accent: '#b4566e', vignette: '10,4,18',
  width: 7982,
  height: 1600,     // 세로로 긴 맵: 층 높이 — 꼭대기 망루 376 · 위층 통로 656 · 본 다리 936 · 정비 통로 1216 · 끓는 수로 1496
  groundY: 1496,
  bgRef: 646,       // 본 다리에 섰을 때 배경이 그린 그대로 보인다
  wallL: 72, wallR: 72,
  // 구역 넷 — 관문 탑(gates)이 가른다. 탑에는 문이 하나뿐이고 구역마다 다른 층에 나 있다:
  //  ① 다리 입구 (본 다리 → 위층): 계단 기단을 올라 위층 통로 끝의 문으로. 신병 둘
  //  ② 끊긴 다리 (위층 → 정비 통로): 가운데가 끊긴 본 다리 · 매달린 발판 · 그 밑 정비 통로. 아래는 끓는 수로
  //  ③ 승강판 탑 (정비 통로 → 꼭대기): 승강판을 타거나 돌기둥을 벽타기로 올라 층층이 놓인 통로를 밟고 꼭대기 문으로.
  //     무너지는 잔교 옆길 · 그 아래 본 다리 층으로 내려갔다 다시 오를 수도 있다
  //  ④ 궁문 앞마당 (꼭대기 → 본 다리): 높은 망루에서 내려다보며 골라 덮치거나, 다리 밑 통로로 돌아 들어가 뒤를 잡는다
  gates: [
    { x: 1971, y: 656, tower: 84 },
    { x: 3915, y: 1216, tower: 84 },
    { x: 5815, y: 376, tower: 84 },
    { x: 7675, y: 936, tower: 84, exit: true },
  ],
  // 입구 · 출구 문 (js/flow.js StageDoor): 맵 양 끝 궁궐 문의 문짝 자리. 입구로 걸어 들어오고, 적을 모두 쓰러뜨리면 열리는 출구로 나간다
  doors: {
    entry: { x1: 8, x2: 64, h: 224, y: 936, dir: 1 },
    exit: { x1: 7918, x2: 7974, h: 224, y: 936, dir: 1 },
  },
  walkways: [
    // ①
    { x1: 899, x2: 1887, y: 656 },
    // ②
    { x1: 2055, x2: 2903, y: 656 },
    { x1: 3267, x2: 3775, y: 796 },
    { x1: 2903, x2: 3043, y: 1076 },
    { x1: 2055, x2: 3831, y: 1216 },
    // ③
    { x1: 3999, x2: 4391, y: 1216 },
    { x1: 4498, x2: 5255, y: 1216 },
    { x1: 4498, x2: 5255, y: 656 },
    { x1: 5227, x2: 5451, y: 516 },
    { x1: 5451, x2: 5731, y: 376 },
    { x1: 5367, x2: 5563, y: 656, crumble: true, regrow: 5 },   // 달려 건너면 무너지기 전에 닿는다 (멈추면 본 다리 층으로 떨어진다)
    { x1: 5563, x2: 5731, y: 656 },
    { x1: 5423, x2: 5675, y: 796 },
    // ④
    { x1: 5899, x2: 6751, y: 376 },
    { x1: 6067, x2: 7059, y: 656 },
  ],
  // 층 마루(slab) · 기단 · 돌기둥. 높으면 벽을 타고 오른다
  solids: [
    // ① 본 다리 · 계단 기단
    { x1: 72, x2: 1887, top: 936, bottom: 1012, style: 'slab' },
    { x1: 703, x2: 801, top: 834, bottom: 936 },
    { x1: 801, x2: 899, top: 745, bottom: 936 },
    // ② 끊긴 본 다리 · 수로 디딤 기둥
    { x1: 2055, x2: 2791, top: 936, bottom: 1012, style: 'slab' },
    { x1: 3155, x2: 3831, top: 936, bottom: 1012, style: 'slab' },
    { x1: 2973, x2: 3057, top: 1381 },
    { x1: 3351, x2: 3435, top: 1381 },
    // ③ 돌기둥 (정비 통로에서 위층까지 벽타기) · 본 다리 층 · 수로 디딤 기둥
    { x1: 5255, x2: 5367, top: 656 },
    { x1: 5367, x2: 5731, top: 936, bottom: 1012, style: 'slab' },
    { x1: 4195, x2: 4279, top: 1381 },
    // ④ 앞마당 마루(두 군데 뚫림) · 가운데 두 층 기단 · 다리 밑 통로 바닥
    { x1: 5899, x2: 6835, top: 936, bottom: 1012, style: 'slab' },
    { x1: 6947, x2: 7437, top: 936, bottom: 1012, style: 'slab' },
    { x1: 7521, x2: 7591, top: 936, bottom: 1012, style: 'slab' },
    { x1: 7143, x2: 7395, top: 834, bottom: 936 },
    { x1: 7199, x2: 7339, top: 732, bottom: 834 },
    { x1: 5899, x2: 7591, top: 1216 },
    // 출구 문 앞 마루
    { x1: 7759, x2: 7910, top: 936 },
  ],
  // 다리 밑 정비 통로 · 앞마당 밑 통로 (쇠 트러스 뒷벽 — 그림만)
  backs: [
    { x1: 2055, x2: 3831, y1: 1012, y2: 1496 },
    { x1: 3999, x2: 5255, y1: 1012, y2: 1496 },
    { x1: 5899, x2: 7591, y1: 1012, y2: 1216 },
  ],
  // 다리 교각 (닿지 않는 곳 — 그림만)
  piers: [
    { x1: 591, x2: 675, top: 1012 }, { x1: 1123, x2: 1607, top: 1012 },
    { x1: 5395, x2: 5479, top: 1012 }, { x1: 5619, x2: 5703, top: 1012 },
  ],
  // 끓는 수로: 디디면 데어 튀어 오른다. 병사는 들어서지 않는다
  hotFloors: [
    { x1: 2055, x2: 3831, kind: 'boil' },
    { x1: 3999, x2: 5255, kind: 'boil' },
  ],
  // 증기 승강판: 정비 통로 ↔ 위층 통로
  lifts: [{ x1: 4391, x2: 4498, bottom: 1216, top: 656, period: 7 }],
  // 상자 (발판). y = 놓인 바닥 · stack 2 = 두 칸 높이 — 앞마당 밑 통로에서 뚫린 마루로 다시 오르는 디딤
  crates: [
    { x: 6859, y: 1216, stack: 2 },
    { x: 7447, y: 1216, stack: 2 },
  ],
  torches: [
    { x: 1775, y: 936 },
    { x: 2749, y: 936 }, { x: 3719, y: 1216 },
    { x: 4321, y: 1216 }, { x: 5675, y: 656 }, { x: 5451, y: 936 },
    { x: 6793, y: 936 }, { x: 7367, y: 834 }, { x: 7031, y: 656 },
  ],
  stoneLanterns: [{ x: 521, y: 936 }, { x: 3211, y: 936 }, { x: 5955, y: 936 }],
  vents: [{ x: 1011, y: 936 }, { x: 3351, y: 936 }, { x: 5563, y: 936 }, { x: 7311, y: 1216 }],
  gears: [
    { x: 493, y: 1094, r: 30, teeth: 14, spd: 0.5 }, { x: 566, y: 1124, r: 18, teeth: 9, spd: -0.9 },
    { x: 1719, y: 1145, r: 40, teeth: 16, spd: -0.35 },
    { x: 3155, y: 1094, r: 26, teeth: 12, spd: 0.6 }, { x: 3211, y: 1124, r: 14, teeth: 8, spd: -1.1 },
    { x: 5129, y: 967, r: 34, teeth: 15, spd: 0.45 },
    { x: 7059, y: 1119, r: 24, teeth: 12, spd: -0.6 },
  ],
  reinforce: true,   // 발각되면 징을 울리고 증원이 온다 (CFG.ALARM_*) — 지금 갇힌 구역 · 연호가 선 층에 나타난다
  // 첫 구역은 신병(rookie: 두건 · 잿빛 군복) — 낫을 막지 못하고 경보도 외치지 않는다. 낫 3연격과 관문을 익히는 자리
  spawns: [
    // ① 다리 입구
    { x: 1095, y: 936, patrol: [955, 1719], rookie: true },
    { x: 1663, y: 656, patrol: [1011, 1859], facing: -1, rookie: true },
    // ② 끊긴 다리
    { x: 2707, y: 656, patrol: [2111, 2875] },
    { x: 2195, y: 936, patrol: [2083, 2763] },
    { x: 3407, y: 936, patrol: [3197, 3803], facing: -1 },
    { x: 3435, y: 796, patrol: [3295, 3747], facing: -1 },
    { x: 3071, y: 1216, patrol: [2195, 3747] },
    // ③ 승강판 탑
    { x: 4181, y: 1216, patrol: [4055, 4363] },
    { x: 5143, y: 656, patrol: [4531, 5241], facing: -1 },
    { x: 5563, y: 936, patrol: [5409, 5703] },
    { x: 5619, y: 376, patrol: [5479, 5710], facing: -1 },
    // ④ 궁문 앞마당
    { x: 6863, y: 656, patrol: [6095, 7031] },
    { x: 6067, y: 936, patrol: [5927, 6807] },
    { x: 7045, y: 936, patrol: [6961, 7129] },
    { x: 7269, y: 732, patrol: [7220, 7318], facing: -1 },
    { x: 7171, y: 1216, patrol: [6947, 7423] },
    // ── 2배 배치: 구역마다 기존 병사 수만큼 더 (비어 있던 층 · 긴 마루 먼저)
    // ①
    { x: 1520, y: 936, patrol: [1380, 1800], facing: -1, rookie: true },
    { x: 1180, y: 656, patrol: [930, 1420], rookie: true },
    // ②
    { x: 2450, y: 1216, patrol: [2200, 2750] },
    { x: 3550, y: 1216, patrol: [3300, 3790], facing: -1 },
    { x: 2650, y: 936, patrol: [2450, 2760], facing: -1 },
    { x: 3700, y: 936, patrol: [3480, 3800], facing: -1 },
    { x: 3640, y: 796, patrol: [3420, 3750], facing: -1 },
    // ③
    { x: 4880, y: 1216, patrol: [4560, 5200] },
    { x: 4800, y: 656, patrol: [4560, 5000], facing: -1 },
    { x: 5550, y: 796, patrol: [5450, 5650] },
    { x: 5340, y: 516, patrol: [5250, 5430], facing: -1 },
    // ④
    { x: 6250, y: 656, patrol: [6100, 6550] },
    { x: 6550, y: 936, patrol: [6300, 6800], facing: -1 },
    { x: 6200, y: 1216, patrol: [5950, 6500] },
    { x: 6650, y: 1216, patrol: [6480, 6820], facing: -1 },
    { x: 6650, y: 376, patrol: [6560, 6730] },
  ],
  // 체크포인트: 관문을 지나자마자 (그 문이 난 층)
  checkpoints: [{ x: 181, y: 936 }, { x: 2111, y: 656 }, { x: 4055, y: 1216 }, { x: 5955, y: 376 }],
  hints: [
    { x: 633, text: '좌클릭 낫 3연격 · 우클릭을 누르고 있으면 연막 분사 · 두건 쓴 신병은 낫을 막지 못한다 — 계단 기단을 올라 위층 문으로' },
    { x: 2111, text: '관문 탑의 문은 층마다 다르다 — 이번 문은 다리 밑 정비 통로에 있다 · 끊긴 다리 아래로 내려가라 (수로는 데인다)' },
    { x: 4055, text: '문은 꼭대기에 — 승강판을 타거나 돌기둥에 붙어 Space로 타고 올라라 · 잔교는 밟으면 무너진다' },
    { x: 5955, text: '높은 망루에서 병사를 내려다보고 골라 덮쳐라 — 뚫린 마루 아래 통로로 돌아가면 뒤를 잡는다 · 연막에 가둔 적 위에서 좌클릭하면 돌진' },
  ],
});
