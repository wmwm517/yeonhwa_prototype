'use strict';
// ─────────────────────────────────────────────────────────────
// 스테이지 공통: 충돌 · 횃불 · 시차 배경 그리기 틀
// 맵마다 배경과 소품은 js/maps/*.js 에서 Level을 상속해 그리고 MAPS에 등록한다.
// 발판·횃불·병사 같은 전투 요소는 모든 맵에서 똑같이 동작한다.
// ─────────────────────────────────────────────────────────────
const MAPS = [];   // index.html에서 불러온 순서가 곧 맵 번호 (1, 2, 3 …)

const COL = {
  stone: '#5e4c64', stoneHi: '#7d6884', stoneLo: '#3f3046', stoneDk: '#4c3c54',
  wood: '#57302e', woodHi: '#a26c52', woodMid: '#7c4b3c', woodDk: '#3f2224',
  gold: '#9a7448', goldHi: '#c9a04a',
  pipe: '#4a3044', pipeHi: '#6a4a5e', pipeLo: '#2a1a2a',
  iron: '#2e2634', ironHi: '#4e4258',
};

function roofPoly(ctx, cx, y, w, h, col, hi) {
  const hw = w / 2;
  PX.poly(ctx, [
    [cx - hw - h * 0.5, y - h * 0.34],
    [cx - hw + h * 0.15, y + 1],
    [cx + hw - h * 0.15, y + 1],
    [cx + hw + h * 0.5, y - h * 0.34],
    [cx + hw - h * 0.55, y - h * 0.62],
    [cx + hw * 0.6, y - h],
    [cx - hw * 0.6, y - h],
    [cx - hw + h * 0.55, y - h * 0.62],
  ], col);
  if (hi) {
    PX.rect(ctx, cx - hw * 0.6, y - h, hw * 1.2, 1, hi);
    PX.rect(ctx, cx - hw * 0.6 - 2, y - h - 2, 3, 3, col);
    PX.rect(ctx, cx + hw * 0.6 - 1, y - h - 2, 3, 3, col);
  }
}

function drawGear(ctx, cx, cy, r, teeth, ang, cols) {
  const [body, hi, dark] = cols;
  const step = TAU / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = ang + i * step, w0 = step * 0.27, w1 = step * 0.17;
    PX.poly(ctx, [
      [cx + Math.cos(a - w0) * (r - 2), cy + Math.sin(a - w0) * (r - 2)],
      [cx + Math.cos(a - w1) * (r + 5), cy + Math.sin(a - w1) * (r + 5)],
      [cx + Math.cos(a + w1) * (r + 5), cy + Math.sin(a + w1) * (r + 5)],
      [cx + Math.cos(a + w0) * (r - 2), cy + Math.sin(a + w0) * (r - 2)],
    ], body);
  }
  PX.circle(ctx, cx, cy, r, body);
  PX.circle(ctx, cx, cy, r - 4, dark);
  for (let i = 0; i < 5; i++) {
    const a = ang + (i * TAU) / 5;
    PX.line(ctx, cx, cy, cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4), body, 3);
  }
  PX.circle(ctx, cx, cy, Math.max(2, r * 0.26), hi);
  PX.circle(ctx, cx, cy, Math.max(1, r * 0.1), dark);
}

// 세로 그라데이션 + 2px 디더링 (하늘·벽 배경)
function ditherGradient(x, w, h, stops, pow = 1.1) {
  for (let y = 0; y < h; y++) {
    const t = Math.pow(y / (h - 1), pow) * (stops.length - 1);
    const i = Math.floor(t), f = t - i;
    x.fillStyle = stops[i];
    x.fillRect(0, y, w, 1);
    if (i + 1 < stops.length && f > 0.33) {
      x.fillStyle = stops[i + 1];
      if (f > 0.66) {
        x.fillRect(0, y, w, 1);
        x.fillStyle = stops[i];
        for (let xx = (y & 1) * 2; xx < w; xx += 4) x.fillRect(xx, y, 1, 1);
      } else {
        for (let xx = y & 1; xx < w; xx += 2) x.fillRect(xx, y, 1, 1);
      }
    }
  }
}

// 석등 — 장식 조명 (점화되지 않는다). C: { stone, stoneHi, body }
function drawStoneLantern(x, lx, gy, C) {
  PX.rect(x, lx - 10, gy - 6, 20, 6, C.stone);
  PX.rect(x, lx - 10, gy - 6, 20, 1, C.stoneHi);
  PX.rect(x, lx - 3, gy - 30, 6, 24, C.stone);
  PX.rect(x, lx - 3, gy - 30, 2, 24, C.stoneHi);
  PX.rect(x, lx - 9, gy - 34, 18, 4, C.stoneHi);
  PX.rect(x, lx - 8, gy - 50, 16, 16, C.body);
  PX.rect(x, lx - 4, gy - 46, 8, 9, '#ffb060');
  PX.rect(x, lx - 1, gy - 46, 2, 9, C.body);
  PX.poly(x, [[lx - 14, gy - 50], [lx + 14, gy - 50], [lx + 7, gy - 57], [lx - 7, gy - 57]], C.stone);
  PX.rect(x, lx - 2, gy - 61, 4, 4, C.stoneHi);
}

// 청사초롱 (위 붉은 비단, 아래 푸른 비단) — 장식 조명. 빛은 lights 배열에 등록
function drawChungsa(x, lx, y0, cord, lights, big = false) {
  const s = big ? 1.4 : 1;
  const w = Math.round(9 * s), hw = Math.floor(w / 2), h = Math.round(5 * s);
  PX.rect(x, lx, y0, 1, cord, '#120c10');
  const y = y0 + cord;
  PX.rect(x, lx - hw + 1, y, w - 2, 2, '#c9a04a');
  PX.rect(x, lx - hw, y + 2, w, h, '#b8303a');
  PX.rect(x, lx - hw, y + 2, 1, h, '#d8504a');
  PX.rect(x, lx - hw, y + 2 + h, w, h, '#2c4a94');
  PX.rect(x, lx - hw, y + 2 + h, 1, h, '#4a6ab4');
  PX.rect(x, lx - 1, y + 3, 2, h * 2 - 2, '#ffd8a0');
  PX.rect(x, lx - hw + 1, y + 2 + h * 2, w - 2, 2, '#c9a04a');
  PX.rect(x, lx, y + 4 + h * 2, 1, Math.round(4 * s), '#b8303a');
  lights.push({ x: lx, y: y + 2 + h, big });
}

// 수차 (물레바퀴) — 바퀴살·두 겹 테·물받이 날개·황동 축
function drawWaterWheel(ctx, cx, cy, r, ang, C) {
  const n = 12, step = TAU / n;
  for (let i = 0; i < n; i++) {
    const a = ang + i * step;
    PX.line(ctx, cx + Math.cos(a) * 5, cy + Math.sin(a) * 5, cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2), C.spoke, 2);
  }
  const ring = (rr, col, w) => {
    const N = Math.max(16, Math.round(rr * 0.8));
    let px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
    for (let k = 1; k <= N; k++) {
      const a = ang + (k / N) * TAU, nx = cx + Math.cos(a) * rr, ny = cy + Math.sin(a) * rr;
      PX.line(ctx, px, py, nx, ny, col, w);
      px = nx; py = ny;
    }
  };
  ring(r, C.rim, 3);
  ring(Math.round(r * 0.6), C.rim2, 2);
  for (let i = 0; i < n; i++) {
    const a = ang + (i + 0.5) * step, ca = Math.cos(a), sa = Math.sin(a), tx = -sa * 3, ty = ca * 3;
    const r0 = r - 1, r1 = r + 7;
    PX.poly(ctx, [
      [cx + ca * r0 + tx, cy + sa * r0 + ty], [cx + ca * r1 + tx, cy + sa * r1 + ty],
      [cx + ca * r1 - tx, cy + sa * r1 - ty], [cx + ca * r0 - tx, cy + sa * r0 - ty],
    ], C.paddle);
  }
  PX.circle(ctx, cx, cy, 6, C.hub);
  PX.circle(ctx, cx, cy, 3, C.hubDk);
  PX.rect(ctx, cx - 2, cy - 3, 2, 1, C.hubHi);
}

// ─────────────────────────────────────────────────────────────
class Torch {
  constructor(x, y) { this.x = x; this.y = y; this.reset(); }
  reset() { this.lit = true; this.cd = 0; this.t = Math.random() * 10; this.relight = 0; }
  get fy() { return this.y - 68; }        // 불꽃 중심 (점화 판정점)
  update(dt) {
    this.t += dt;
    if (!this.lit) {
      this.cd -= dt;
      if (this.cd <= 0) { this.lit = true; this.relight = 0.5; SFX.torchRelight(); }
    }
    if (this.relight > 0) this.relight -= dt;
  }
  draw(ctx) {
    const x = Math.round(this.x), y = Math.round(this.y);
    PX.line(ctx, x - 11, y - 1, x - 2, y - 14, COL.iron, 2);
    PX.line(ctx, x + 11, y - 1, x + 2, y - 14, COL.iron, 2);
    PX.rect(ctx, x - 2, y - 54, 4, 42, COL.iron);
    PX.rect(ctx, x - 2, y - 54, 1, 42, COL.ironHi);
    PX.rect(ctx, x - 3, y - 32, 6, 2, '#8a6a44');
    PX.rect(ctx, x - 3, y - 16, 6, 2, '#8a6a44');
    PX.poly(ctx, [[x - 12, y - 61], [x + 12, y - 61], [x + 7, y - 53], [x - 7, y - 53]], '#7a5634');
    PX.rect(ctx, x - 13, y - 62, 26, 2, '#c09458');
    PX.rect(ctx, x - 8, y - 58, 16, 1, '#5a3a24');
    if (this.lit) this.drawFlame(ctx, x, y - 62);
    else {
      // 재점화 대기: 불씨
      const f = Math.sin(this.t * 9) > 0;
      PX.rect(ctx, x - 9, y - 64, 18, 2, '#5a2418');
      PX.rect(ctx, x - 6 + (f ? 2 : 0), y - 64, 2, 1, '#e0602a');
      PX.rect(ctx, x + 3 - (f ? 1 : 0), y - 64, 2, 1, '#ff8a3a');
    }
  }
  drawFlame(ctx, x, by) {
    const t = this.t;
    const s = this.relight > 0 ? 1 - this.relight / 0.5 : 1;
    const layer = (half, scale, col) => {
      ctx.fillStyle = col;
      for (let i = -half; i <= half; i++) {
        const k = 1 - Math.abs(i) / (half + 1);
        const h = (k * 22 * scale + Math.sin(t * 13 + i * 1.7) * 3 * scale + Math.sin(t * 7.3 + i * 0.9) * 2) * s;
        if (h > 1) ctx.fillRect(x + i, Math.round(by - h), 1, Math.round(h));
      }
    };
    layer(7, 1, '#d8482a');
    layer(5, 0.72, '#ff9a34');
    layer(2, 0.45, '#ffe49a');
  }
}

// ─────────────────────────────────────────────────────────────
// 맵 공통 바탕. 맵 파일은 build()에서 this.world(월드 정적 레이어)와
// 배경 캔버스를 만들고, drawBackground() 등 아래 '맵별' 메서드를 덮어쓴다.
class Level {
  constructor(map) {
    const D = (this.D = map);
    this.width = D.width;
    this.groundY = D.groundY;
    this.minX = D.wallL;
    this.maxX = D.width - D.wallR;
    this.platforms = [];
    for (const w of D.walkways) this.platforms.push({ x1: w.x1, x2: w.x2, y: w.y, kind: w.crumble ? 'crumble' : 'walk', stand: 0, gone: false });
    for (const c of D.crates) this.platforms.push({ x1: c.x, x2: c.x + 46, y: D.groundY - 46 * c.stack, kind: 'crate' });
    // 담장·잔해: 옆으로는 지나갈 수 없고 시선도 가린다. 윗면은 밟을 수 있다
    this.solids = (D.solids || []).map((s) => ({ ...s }));
    for (const s of this.solids) this.platforms.push({ x1: s.x1, x2: s.x2, y: s.top, kind: 'solid' });
    // 증기 승강판: bottom ↔ top 사이를 오르내리는 발판. 위에 선 연호를 실어 나른다 (updateLifts)
    this.lifts = (D.lifts || []).map((l) => ({ x1: l.x1, x2: l.x2, y: l.bottom, kind: 'lift', top: l.top, bottom: l.bottom,
      period: l.period || 6, t: l.offset || 0, rise: 0, s: 0, moving: 0 }));
    for (const l of this.lifts) this.platforms.push(l);
    this.torches = D.torches.map((t) => new Torch(t.x, t.y));
    this.hangLanterns = [];
    this.ventColor = '#b8a8c0';
    this.build();
    this.vignette = this.buildVignette(D.vignette || '10,4,18');
  }

  // ── 맵별로 덮어쓰는 부분 ───────────────────────────────
  build() {}                            // 배경·월드 캔버스 생성
  drawBackground(ctx, camX, t) {}       // 시차 배경 (화면 좌표)
  drawPropsBack(ctx, camX, t) {}        // 월드 레이어 뒤에서 움직이는 소품 (월드 좌표)
  drawProps(ctx, camX, t) {}            // 월드 레이어 위, 배우 뒤에서 움직이는 소품
  drawPropLights(ctx, camX, t, vis) {}  // 맵 고유 조명 (가산 합성)
  ambient(dt, G) {}                     // 맵 고유 환경 연출 (게임플레이 판정 없음)

  // ── 충돌 ───────────────────────────────────────────────
  moveBody(b, dt) {
    const wasGround = b.onGround;
    const prevX = b.x;
    b.x += b.vx * dt;
    const lo = this.minX + b.hw, hi = this.maxX - b.hw;
    b.hitWall = 0;
    if (b.x < lo) { b.x = lo; if (b.vx < 0) b.vx = 0; b.hitWall = -1; }
    else if (b.x > hi) { b.x = hi; if (b.vx > 0) b.vx = 0; b.hitWall = 1; }
    // 담장·잔해 옆면: 발이 윗면보다 낮으면 밀어낸다
    for (const s of this.solids) {
      if (b.y <= s.top + 0.5 || b.x + b.hw <= s.x1 || b.x - b.hw >= s.x2) continue;
      if (prevX <= (s.x1 + s.x2) / 2) { b.x = s.x1 - b.hw; if (b.vx > 0) b.vx = 0; b.hitWall = 1; }
      else { b.x = s.x2 + b.hw; if (b.vx < 0) b.vx = 0; b.hitWall = -1; }
    }
    const prevY = b.y;
    b.y += b.vy * dt;
    b.onGround = false;
    b.plat = null;
    if (b.vy >= 0) {
      for (const p of this.platforms) {
        if (p.gone || (b.dropT > 0 && p.kind !== 'solid')) continue;   // S+Space로 내려가는 중엔 발판만 통과 (담장 위는 아님)
        if (b.x + b.hw * 0.5 < p.x1 || b.x - b.hw * 0.5 > p.x2) continue;
        // 올라오는 승강판은 이번 프레임에 오른 만큼(rise) 더 너그럽게 받아 준다 (빠져 떨어지지 않게)
        if (prevY <= p.y + 1 + (p.rise || 0) && b.y >= p.y) { b.y = p.y; b.vy = 0; b.onGround = true; b.plat = p; break; }
      }
      if (!b.onGround && b.y >= this.groundY) { b.y = this.groundY; b.vy = 0; b.onGround = true; }
    }
    b.landed = !wasGround && b.onGround;
    b.leftGround = wasGround && !b.onGround;
  }

  surfaceBelow(x, y) {
    let best = this.groundY, plat = null;
    for (const p of this.platforms) {
      if (p.gone || x < p.x1 || x > p.x2) continue;
      if (p.y >= y - 4 && p.y < best) { best = p.y; plat = p; }
    }
    return { y: best, plat };
  }

  // 담장·잔해가 두 점 사이 시선을 가리는가 (적 시야)
  blocksSight(x1, y1, x2, y2) {
    for (const s of this.solids) {
      const a = Math.max(Math.min(x1, x2), s.x1), b = Math.min(Math.max(x1, x2), s.x2);
      if (a > b) continue;
      const yAt = (x) => (x2 === x1 ? y1 : y1 + ((x - x1) / (x2 - x1)) * (y2 - y1));
      if (yAt(a) > s.top || yAt(b) > s.top) return true;
    }
    return false;
  }

  // 무너지는 마루: 연호가 밟으면 흔들리다가 CRUMBLE_DELAY 뒤 무너진다 (한 번 밟으면 멈추지 않는다)
  updateCrumbles(dt, G) {
    const P = G.player;
    for (const p of this.platforms) {
      if (p.kind !== 'crumble' || p.gone) continue;
      if (p.stand === 0 && P.plat === p && P.onGround && !P.dead) { p.stand = 1e-4; SFX.creak(); }
      if (p.stand <= 0) continue;
      p.stand += dt;
      if (p.stand >= CFG.CRUMBLE_DELAY) {
        p.gone = true;
        const len = p.x2 - p.x1;
        for (let x = p.x1 + 10; x < p.x2; x += 24) G.fx.debris(x, p.y + 6, 3, ['#4a2a26', '#7c4a3a', '#2a1618', '#a8342e']);
        G.fx.dust(p.x1 + len / 2, p.y + 10, 8);
        G.addShake(0.25);
        SFX.crumble();
      }
    }
  }
  resetCrumbles() { for (const p of this.platforms) if (p.kind === 'crumble') { p.stand = 0; p.gone = false; } }

  // 증기 승강판: 아래에서 잠깐 쉬고 → 오르고 → 위에서 잠깐 쉬고 → 내려온다. 위에 선 몸은 같이 움직인다
  liftPhase(l) {
    const u = (l.t % l.period) / l.period, ease = (v) => v * v * (3 - 2 * v);
    if (u < 0.13) return 0;
    if (u < 0.5) return ease((u - 0.13) / 0.37);
    if (u < 0.63) return 1;
    return 1 - ease((u - 0.63) / 0.37);
  }
  updateLifts(dt, G) {
    for (const l of this.lifts) {
      const oldY = l.y, oldS = l.s;
      l.t += dt;
      l.s = this.liftPhase(l);
      l.y = l.bottom - (l.bottom - l.top) * l.s;
      l.rise = Math.max(0, oldY - l.y);
      const was = l.moving;
      l.moving = l.s > oldS ? 1 : l.s < oldS ? -1 : 0;
      if (l.moving && !was && Math.abs(l.x1 - G.cam.x - CFG.VIEW_W / 2) < 640) {
        SFX.lift(l.moving > 0);
        G.fx.steam((l.x1 + l.x2) / 2, this.groundY - 4, 6, { ang: -Math.PI / 2, smin: 30, smax: 90, c: '#e0d6e4', a: 0.5, r1: 12, rise: 30 });
      }
      for (const b of [G.player, ...G.enemies]) {
        if (b && b.plat === l && b.onGround && !b.dead) b.y = l.y;
      }
    }
  }

  // ── 환경 연출: 바닥 증기 · 무너지는 마루 + 맵 고유 연출 ─
  update(dt, G) {
    const P = G.player;
    for (const vx of this.D.vents || []) {
      if (Math.abs(vx - P.x) < 700 && Math.random() < dt * 4) {
        G.fx.steam(vx + U.rand(-8, 8), this.groundY + 6, 1, { ang: -Math.PI / 2, smin: 20, smax: 45, rise: 25, c: this.ventColor, a: 0.2, r0: 4, r1: 18, lmin: 1.4, lmax: 2.2, drag: 0.6 });
      }
    }
    this.updateCrumbles(dt, G);
    if (this.lifts.length) this.updateLifts(dt, G);
    this.ambient(dt, G);
  }

  buildVignette(rgb) {
    const [c, x] = U.makeCanvas(960, 540);
    const g = x.createRadialGradient(480, 290, 200, 480, 290, 620);
    g.addColorStop(0, `rgba(${rgb},0)`);
    g.addColorStop(1, `rgba(${rgb},0.62)`);
    x.fillStyle = g;
    x.fillRect(0, 0, 960, 540);
    return c;
  }

  // ── 매 프레임 그리기 ───────────────────────────────────
  drawTiled(ctx, img, off) {
    const w = img.width;
    let x = -Math.round(off) % w;
    if (x > 0) x -= w;
    for (; x < CFG.VIEW_W; x += w) ctx.drawImage(img, x, 0);
  }

  drawPlumes(ctx, plumes, off, t, W, color) {
    const o = Math.round(off) % W;
    for (const p of plumes) {
      for (const k of [-1, 0, 1]) {
        const sx = p.x - o + k * W;
        if (sx < -60 || sx > CFG.VIEW_W + 60) continue;
        for (let i = 0; i < 6; i++) {
          const ph = (t * 0.22 * (1 + p.s * 0.3) + i / 6 + p.x * 0.013) % 1;
          ctx.globalAlpha = (1 - ph) * 0.42 * Math.min(1, ph * 6);
          PX.circle(ctx, sx + Math.sin(ph * 3 + i) * 4 + ph * 26 * p.s, p.y - ph * 70 * p.s, (2 + ph * 11) * p.s + 1, color);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // 시차 레이어에 놓인 움직이는 소품 (톱니·수차) 순회: 화면 x를 넘겨 준다
  eachParallax(list, off, W, pad, fn) {
    const o = Math.round(off) % W;
    for (const g of list) {
      for (const k of [-1, 0, 1]) {
        const sx = g.x - o + k * W;
        if (sx < -g.r - pad || sx > CFG.VIEW_W + g.r + pad) continue;
        fn(g, sx);
      }
    }
  }

  // ctx는 이미 -camX 만큼 이동된 상태
  drawWorld(ctx, camX, t) {
    this.drawPropsBack(ctx, camX, t);
    const x0 = Math.max(0, Math.floor(camX) - 4);
    const w = Math.min(this.width - x0, CFG.VIEW_W + 8);
    ctx.drawImage(this.world, x0, 0, w, 540, x0, 0, w, 540);
    this.drawProps(ctx, camX, t);
    for (const lx of this.D.stoneLanterns || []) {
      if (lx < camX - 30 || lx > camX + CFG.VIEW_W + 30) continue;
      if (Math.sin(t * 11 + lx) > 0.6) PX.rect(ctx, lx - 3, this.groundY - 44, 6, 6, '#ffd890');
    }
    for (const tc of this.torches) {
      if (tc.x < camX - 40 || tc.x > camX + CFG.VIEW_W + 40) continue;
      tc.draw(ctx);
    }
  }

  drawLights(ctx, camX, t) {
    const G = ASSETS.glow;
    const vis = (x) => x > camX - 120 && x < camX + CFG.VIEW_W + 120;
    for (const tc of this.torches) {
      if (!vis(tc.x)) continue;
      const fl = 0.85 + Math.sin(tc.t * 11) * 0.08 + Math.sin(tc.t * 23) * 0.05;
      if (tc.lit) {
        ctx.globalAlpha = 0.55 * fl;
        ctx.drawImage(G.orange, tc.x - 70, tc.fy - 66, 140, 140);
      } else {
        ctx.globalAlpha = 0.25;
        ctx.drawImage(G.orange, tc.x - 22, tc.y - 84, 44, 44);
      }
    }
    for (const lx of this.D.stoneLanterns || []) {
      if (!vis(lx)) continue;
      ctx.globalAlpha = 0.42 + Math.sin(t * 3 + lx) * 0.05;
      ctx.drawImage(G.orange, lx - 44, this.groundY - 86, 88, 88);
    }
    for (const l of this.hangLanterns) {
      if (!vis(l.x)) continue;
      const s = l.big ? 84 : 60;
      ctx.globalAlpha = 0.38 + Math.sin(t * 2.3 + l.x) * 0.06;
      ctx.drawImage(G.orange, l.x - s / 2, l.y - s / 2, s, s);
    }
    this.drawPropLights(ctx, camX, t, vis);
    ctx.globalAlpha = 1;
  }
}
