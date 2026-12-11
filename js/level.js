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
    this.groundY = D.groundY;   // 맨 아래 바닥 (세로로 긴 맵에서는 가장 깊은 층)
    // 세로로 긴 맵 (맵 1~3): 월드 높이 height가 화면(540)보다 크면 카메라가 위아래로도 따라간다.
    //  층은 덩어리(solids) 윗면 · 발판(walkways)이 만든다. bgRef = 배경이 그린 그대로 보이는 카메라 높이
    this.height = D.height || CFG.VIEW_H;
    this.tall = this.height > CFG.VIEW_H;
    this.bgRef = D.bgRef || 0;
    this.camY = 0;   // 지금 그리는 화면의 위 끝 (game.js render가 매 프레임 넣는다)
    this.minX = D.wallL;
    this.maxX = D.width - D.wallR;
    this.platforms = [];
    // crumble: 무너지는 마루. regrow(초)가 있으면 무너진 뒤 그만큼 지나 다시 놓인다 (연호가 그 자리에 없을 때)
    for (const w of D.walkways) this.platforms.push({ x1: w.x1, x2: w.x2, y: w.y, kind: w.crumble ? 'crumble' : 'walk', stand: 0, gone: false, regrow: w.regrow || 0, goneT: 0 });
    // 상자 · 반닫이: y = 놓인 바닥 (없으면 맨 아래 바닥)
    for (const c of D.crates) this.platforms.push({ x1: c.x, x2: c.x + 46, y: (c.y == null ? D.groundY : c.y) - 46 * c.stack, kind: 'crate' });
    // 석등 · 바닥 증기 구멍: 숫자면 맨 아래 바닥, { x, y }면 그 층
    this.lanterns = (D.stoneLanterns || []).map((l) => (typeof l === 'number' ? { x: l, y: D.groundY } : l));
    this.vents = (D.vents || []).map((v) => (typeof v === 'number' ? { x: v, y: D.groundY } : v));
    // 관문: 앞 구역의 적을 모두 쓰러뜨려야 올라가는 쇠살문. 닫혀 있는 동안은 하늘까지 막힌 벽이라 넘을 수도 타고 오를 수도 없고,
    // 시선 · 연기 · 돌진도 막는다. 적의 구역 = 그 적보다 왼쪽에 선 관문 수 (spawn.zone으로 따로 정할 수도 있다).
    // 관문 i는 구역 0..i의 적이 모두 쓰러지면 열린다 (exit: 남은 적이 하나도 없어야 — 출구 문 앞 마지막 관문)
    //  문(쇠살이 내려오는 자리): y = 문턱 높이 · h = 문 높이. 세로로 긴 맵에서는 관문 탑에 난 문 하나로만 지나간다
    //  (쇠살 덩어리는 위아래 끝까지 막혀 있다 — 문 위아래는 탑 덩어리가 막는다)
    this.zoneGates = (D.gates || []).map((g, i) => {
      const doorY = g.y == null ? D.groundY : g.y, doorH = g.h || (g.y == null ? D.groundY - 16 : 180);
      return { x: g.x, i, exit: !!g.exit, open: false, t: 0, doorY, doorH, tower: g.tower || 0,
        solid: { x1: g.x - 14, x2: g.x + 14, top: -1e4, bottom: D.groundY, slick: true, gate: true } };
    });
    //  tower(반폭): 관문 탑 — 문 위(하늘까지 · 미끄러워 타고 넘지 못한다)와 문 아래(맨 아래 바닥까지) 덩어리를 만든다
    const towers = [];
    for (const g of this.zoneGates) {
      if (!g.tower) continue;
      towers.push({ x1: g.x - g.tower, x2: g.x + g.tower, top: -1000, bottom: g.doorY - g.doorH, slick: true, style: 'tower' });
      if (g.doorY < D.groundY) towers.push({ x1: g.x - g.tower, x2: g.x + g.tower, top: g.doorY, bottom: D.groundY, style: 'tower' });
    }
    // 담장·잔해: 옆으로는 지나갈 수 없고 시선도 가린다. 윗면은 밟을 수 있다
    //  bottom이 있으면 공중에 걸린 덩어리 (하늘까지 막힌 벽의 윗부분 · 2층 누각) — 아랫면에 머리가 부딪힌다.
    //  top이 0보다 위(음수)면 화면 위로 끝없이 막혀 있어 넘어갈 수 없다
    //  벽타기: slick이면 손이 걸리지 않는 면, slickBelow면 그 높이 아래만 미끄럽다 (쇠 덧문)
    this.solids = (D.solids || []).concat(towers).map((s) => ({ ...s, bottom: s.bottom == null ? D.groundY : s.bottom }));
    this.baseSolids = this.solids;   // 맵이 그린 덩어리 (아래 관문은 빠진다 — refreshSolids)
    for (const s of this.solids) {
      if (s.top < 0) continue;
      s.plat = { x1: s.x1, x2: s.x2, y: s.top, kind: 'solid' };
      this.platforms.push(s.plat);
    }
    // 끓는 도랑 · 불씨 도랑: 바닥을 디디면 데어 튀어 오른다 (updateHotFloors)
    this.hotFloors = (D.hotFloors || []).map((h) => ({ ...h }));
    // 증기 승강판: bottom ↔ top 사이를 오르내리는 발판. 위에 선 연호를 실어 나른다 (updateLifts)
    this.lifts = (D.lifts || []).map((l) => ({ x1: l.x1, x2: l.x2, y: l.bottom, kind: 'lift', top: l.top, bottom: l.bottom,
      period: l.period || 6, t: l.offset || 0, rise: 0, s: 0, moving: 0 }));
    for (const l of this.lifts) this.platforms.push(l);
    // 골목 틈 (맵 6 지붕): 바닥(용마루)이 없는 구간. 빠지면 화면 아래로 떨어진다 — 발이 fallY를 지나면 추락 (game.js)
    this.pits = (D.pits || []).map((p) => ({ ...p }));
    this.fallY = D.groundY + 240;
    this.edgeStop = this.pits.length > 0;   // 병사가 지붕 끝에서 멈춰 선다 (틈으로 걸어 들어가지 않는다)
    this.torches = D.torches.map((t) => new Torch(t.x, t.y));
    this.hangLanterns = [];
    this.ventColor = '#b8a8c0';
    // 배경 픽셀화를 꺼도 CPU 메모리에서 그린다 — GPU 텍스처 한계(대개 16384px)를 넘는 맵 6 월드(17782px)를 GPU 캔버스에 그리면
    // 한 번 그릴 때마다 수십 ms라 맵을 여는 데 몇 분이 걸린다. 다 그리면 bakeLevel이 GPU 캔버스로 옮긴다
    PixelBG.building = true;
    try { this.build(); } finally { PixelBG.building = false; }
    this.refreshSolids();
    PixelBG.bakeLevel(this);   // 배경 캔버스를 2×2 픽셀 아트로 굽는다 (js/pixel.js)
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
    const prevX = b.x, h = b.h || 100;
    b.x += b.vx * dt;
    const lo = this.minX + b.hw, hi = this.maxX - b.hw;
    b.hitWall = 0;
    if (b.x < lo) { b.x = lo; if (b.vx < 0) b.vx = 0; b.hitWall = -1; }
    else if (b.x > hi) { b.x = hi; if (b.vx > 0) b.vx = 0; b.hitWall = 1; }
    // 담장·잔해 옆면: 몸이 덩어리와 위아래로 겹치면 (발이 윗면보다 낮고 머리가 아랫면보다 높으면) 밀어낸다
    for (const s of this.solids) {
      if (b.y <= s.top + 0.5 || b.y - h >= s.bottom - 0.5 || b.x + b.hw <= s.x1 || b.x - b.hw >= s.x2) continue;
      if (prevX <= (s.x1 + s.x2) / 2) { b.x = s.x1 - b.hw; if (b.vx > 0) b.vx = 0; b.hitWall = 1; }
      else { b.x = s.x2 + b.hw; if (b.vx < 0) b.vx = 0; b.hitWall = -1; }
    }
    // 골목 틈 안으로 빠진 몸은 양옆 지붕(용마루 아래 몸채)을 뚫고 지나가지 못한다
    if (this.pits.length && b.y > this.groundY + 0.5) {
      const p = this.pitAt(prevX);
      if (p) {
        if (b.x < p.x1 + b.hw) { b.x = p.x1 + b.hw; if (b.vx < 0) b.vx = 0; b.hitWall = -1; }
        else if (b.x > p.x2 - b.hw) { b.x = p.x2 - b.hw; if (b.vx > 0) b.vx = 0; b.hitWall = 1; }
      }
    }
    const prevY = b.y;
    b.y += b.vy * dt;
    b.onGround = false;
    b.plat = null;
    b.hitCeil = false;
    if (b.vy < 0) {
      // 공중에 걸린 덩어리의 아랫면: 머리가 부딪혀 더 오르지 못한다
      for (const s of this.solids) {
        if (s.bottom >= this.groundY || b.x + b.hw <= s.x1 || b.x - b.hw >= s.x2) continue;
        if (prevY - h >= s.bottom - 0.5 && b.y - h < s.bottom) { b.y = s.bottom + h; b.vy = 0; b.hitCeil = true; }
      }
    }
    if (b.vy >= 0) {
      // 몸 한가운데가 승강판 위면 승강판을 먼저 본다 — 굴 바닥이 마루 · 덩어리 윗면과 같은 높이여도 판 위에 선 것으로 쳐야
      // 판이 오를 때 실려 간다 (마루를 먼저 잡으면 판이 몸을 뚫고 올라가 버린다 — 맵 2 첫 승강판 · 맵 3 승강판).
      // 판 가장자리 옆 마루에 선 몸은 아래에서 전처럼 마루를 먼저 잡는다
      for (const l of this.lifts) {
        if (b.dropT > 0 || b.x < l.x1 || b.x > l.x2) continue;
        if (prevY <= l.y + 1 + (l.rise || 0) && b.y >= l.y) { b.y = l.y; b.vy = 0; b.onGround = true; b.plat = l; break; }
      }
      if (!b.onGround) for (const p of this.platforms) {
        if (p.gone || (b.dropT > 0 && p.kind !== 'solid')) continue;   // S+Space로 내려가는 중엔 발판만 통과 (담장 위는 아님)
        if (b.x + b.hw * 0.5 < p.x1 || b.x - b.hw * 0.5 > p.x2) continue;
        // 올라오는 승강판은 이번 프레임에 오른 만큼(rise) 더 너그럽게 받아 준다 (빠져 떨어지지 않게)
        if (prevY <= p.y + 1 + (p.rise || 0) && b.y >= p.y) { b.y = p.y; b.vy = 0; b.onGround = true; b.plat = p; break; }
      }
      // 골목 틈 위에서는 바닥이 없다. 이미 틈 아래로 빠진 몸은 다시 용마루 위로 올라오지 않는다
      const noFloor = this.pits.length > 0 && (prevY > this.groundY + 0.5 || this.overPit(b.x));
      if (!b.onGround && b.y >= this.groundY && !noFloor) { b.y = this.groundY; b.vy = 0; b.onGround = true; }
    }
    b.landed = !wasGround && b.onGround;
    b.leftGround = wasGround && !b.onGround;
  }

  // ── 관문 · 구역 ────────────────────────────────────────
  refreshSolids() {
    if (this.zoneGates.length) this.solids = this.baseSolids.concat(this.zoneGates.filter((g) => !g.open).map((g) => g.solid));
  }
  zoneOf(x) { let n = 0; for (const g of this.zoneGates) if (g.x < x) n++; return n; }
  // x가 갇힌 구역의 양 끝 (닫힌 관문 사이)
  arena(x) {
    let lo = this.minX, hi = this.maxX;
    for (const g of this.zoneGates) {
      if (g.open) continue;
      if (g.solid.x2 <= x) lo = Math.max(lo, g.solid.x2);
      else if (g.solid.x1 >= x) hi = Math.min(hi, g.solid.x1);
    }
    return [lo, hi];
  }
  // 연기 알갱이가 px → x로 움직일 때 닫힌 관문을 넘지 못한다
  clampGate(px, x) {
    for (const g of this.zoneGates) {
      if (g.open) continue;
      const s = g.solid;
      if (px <= s.x1 && x > s.x1) return s.x1;
      if (px >= s.x2 && x < s.x2) return s.x2;
    }
    return x;
  }
  resetZoneGates() {
    for (const g of this.zoneGates) { g.open = false; g.t = 0; }
    this.refreshSolids();
  }
  // 관문 i: 구역 0..i에 살아 있는 적이 없으면 올라간다 (한 번 열리면 처음부터 다시 할 때까지 열려 있다)
  updateZoneGates(dt, G) {
    let changed = false;
    for (const g of this.zoneGates) {
      if (g.open) { g.t += dt; continue; }
      if (G.enemies.some((e) => !e.dead && !e.removed && (g.exit || e.zone <= g.i))) continue;
      g.open = true; g.t = 0; changed = true;
      G.onGateOpen(g);
    }
    if (changed) this.refreshSolids();
  }
  // 닫힌 관문 중 x에서 가장 가까운 오른쪽 것 (맵 진행 방향)
  nextGate(x) {
    for (const g of this.zoneGates) if (!g.open && g.x > x) return g;
    return null;
  }

  // 골목 틈: 몸 가운데가 틈 위에 있으면 디딜 용마루가 없다
  pitAt(x) {
    for (const p of this.pits) if (x > p.x1 && x < p.x2) return p;
    return null;
  }
  overPit(x) { return this.pits.length > 0 && this.pitAt(x) !== null; }

  // (x, 발 y)에 디딜 곳이 있는가 — 병사가 지붕 끝에서 멈춰 서는 데 쓴다
  supported(x, y) {
    for (const p of this.platforms) if (!p.gone && x >= p.x1 && x <= p.x2 && Math.abs(p.y - y) < 3) return true;
    return y >= this.groundY - 3 && !this.overPit(x);
  }

  surfaceBelow(x, y) {
    let best = this.overPit(x) ? this.fallY : this.groundY, plat = null;
    for (const p of this.platforms) {
      if (p.gone || x < p.x1 || x > p.x2) continue;
      if (p.y >= y - 4 && p.y < best) { best = p.y; plat = p; }
    }
    return { y: best, plat };
  }

  // 담장·잔해가 두 점 사이 시선을 가리는가 (적 시야) — 선이 덩어리의 윗면과 아랫면 사이를 지나면 가린다
  blocksSight(x1, y1, x2, y2) {
    for (const s of this.solids) {
      const a = Math.max(Math.min(x1, x2), s.x1), b = Math.min(Math.max(x1, x2), s.x2);
      if (a > b) continue;
      const yAt = (x) => (x2 === x1 ? y1 : y1 + ((x - x1) / (x2 - x1)) * (y2 - y1));
      const ya = yAt(a), yb = yAt(b);
      if (Math.max(ya, yb) > s.top && Math.min(ya, yb) < s.bottom) return true;
    }
    return false;
  }

  // ── 벽타기 ─────────────────────────────────────────────
  // dir 쪽 옆에 손이 걸리는 면이 맞닿아 있는가 → 그 덩어리. 손이 닿는 높이(발 위 34~92px)가
  // 붙을 수 있는 구간(윗면 ~ 미끄러운 데 · 아랫면)과 12px 넘게 겹쳐야 한다
  wallAt(b, dir) {
    const edge = b.x + dir * b.hw, h0 = b.y - 92, h1 = b.y - 34;
    for (const s of this.solids) {
      if (s.slick) continue;
      if (Math.abs(edge - (dir > 0 ? s.x1 : s.x2)) > 2.5) continue;
      const hi = s.slickBelow == null ? s.bottom : Math.min(s.bottom, s.slickBelow);
      if (Math.min(h1, hi) - Math.max(h0, s.top) >= 12) return s;
    }
    return null;
  }

  // 모서리 잡고 오르기: dir 쪽 면의 윗모서리가 발보다 4 ~ MANTLE_REACH px 위에 있고 그 위에 설 틈이 있으면 → 올라설 자리
  ledgeAt(b, dir) {
    const edge = b.x + dir * b.hw, h = b.h || 100;
    for (const s of this.solids) {
      if (s.slick || s.top < 0 || (s.slickBelow != null && s.slickBelow <= s.top + 12)) continue;
      if (Math.abs(edge - (dir > 0 ? s.x1 : s.x2)) > 2.5) continue;
      const d = b.y - s.top;
      if (d < 4 || d > CFG.MANTLE_REACH) continue;
      const mid = (s.x1 + s.x2) / 2;
      const x = dir > 0 ? Math.min(s.x1 + b.hw + 3, mid) : Math.max(s.x2 - b.hw - 3, mid);
      if (this.fits(b.x, s.top, b.hw, h) && this.fits(x, s.top, b.hw, h)) return { s, x, y: s.top };
    }
    // 골목 틈의 지붕 끝: 막 빠진 참에 그쪽을 누르고 있으면 용마루 끝을 잡고 올라선다
    for (const p of this.pits) {
      if (Math.abs(edge - (dir > 0 ? p.x2 : p.x1)) > 2.5) continue;
      const d = b.y - this.groundY;
      if (d < 4 || d > CFG.MANTLE_REACH) continue;
      return { s: { plat: null }, x: dir > 0 ? p.x2 + b.hw + 3 : p.x1 - b.hw - 3, y: this.groundY };
    }
    return null;
  }

  // 병사가 뛰어오를 낮은 기단: dir 쪽에 맞닿은 덩어리의 윗면이 발보다 4 ~ maxH px 위에 있고 올라설 틈이 있으면 → 그 덩어리
  stepAt(b, dir, maxH) {
    const edge = b.x + dir * b.hw, h = b.h || 92;
    for (const s of this.solids) {
      if (s.top < 0 || s.gate || Math.abs(edge - (dir > 0 ? s.x1 : s.x2)) > 3) continue;
      const d = b.y - s.top;
      if (d < 4 || d > maxH) continue;
      if (this.fits(dir > 0 ? s.x1 + b.hw + 2 : s.x2 - b.hw - 2, s.top, b.hw, h)) return s;
    }
    return null;
  }

  // (x, 발 y)에 몸이 들어갈 틈이 있는가 — 어느 덩어리와도 겹치지 않는가
  fits(x, y, hw, h) {
    for (const s of this.solids) {
      if (x + hw <= s.x1 || x - hw >= s.x2 || y <= s.top + 0.5 || y - h >= s.bottom - 0.5) continue;
      return false;
    }
    return true;
  }

  // 끓는 도랑 · 불씨 도랑: 연호가 디디면 데어 가까운 가장자리 쪽으로 튀어 오른다 (무적 시간에는 튀기만 한다)
  // 2단 점프 · 공중 대시가 되살아나 빠져나올 수 있다. 병사는 들어서지 않고 가장자리에 멈춰 선다
  // y: 그 도랑이 깔린 바닥 높이 (없으면 맨 아래 바닥). 마당 위 도랑은 마당 덩어리 윗면을 디딜 때 데인다
  updateHotFloors(dt, G) {
    const P = G.player;
    for (const f of this.hotFloors) {
      const gy = f.y == null ? this.groundY : f.y, floor = !P.plat || (P.plat.kind === 'solid' && Math.abs(P.plat.y - gy) < 0.5);
      if (!P.dead && !P.cine && !P.locked && P.onGround && floor && Math.abs(P.y - gy) < 0.5 && P.x > f.x1 && P.x < f.x2) {
        const dir = P.x - f.x1 < f.x2 - P.x ? -1 : 1;
        P.takeDamage(CFG.HOT_FLOOR_DAMAGE, P.x - dir * 20, G, 'fire');
        Object.assign(P, { vy: -CFG.HOT_FLOOR_BOUNCE, vx: dir * 200, onGround: false, jumpCut: true, canDouble: true, airDash: true });
        const hot = f.kind !== 'boil';
        G.fx.steam(P.x, gy - 4, 8, { ang: -Math.PI / 2, smin: 60, smax: 160, c: hot ? '#b8a0a0' : '#e8e0ea', a: 0.6, r1: 14, rise: 30 });
        G.fx.embers(P.x, gy - 6, hot ? 10 : 4, 14);
        SFX.sizzle();
      }
      // 병사가 바닥에 내려서면 가까운 둑으로 옮긴다. 둑 자리가 벽 · 관문 탑 · 돌기둥 속이면(벽으로 둘러싸인 웅덩이) 옮기지 않고
      // 데어 쓰러진다 — 벽 속에 넣으면 다음 프레임에 도로 밀려 들어와 벽에 박힌 채 떨게 된다
      for (const e of G.enemies) {
        if (e.dead || Math.abs(e.y - gy) > 0.5 || e.x <= f.x1 - e.hw || e.x >= f.x2 + e.hw) continue;
        const x = this.hotBank(e, f, gy);
        if (x != null) { e.x = x; e.vx = 0; continue; }
        G.fx.steam(e.x, gy - 4, 12, { ang: -Math.PI / 2, smin: 60, smax: 170, c: f.kind === 'boil' ? '#e8e0ea' : '#b8a0a0', a: 0.65, r1: 16, rise: 34 });
        G.fx.embers(e.x, gy - 6, f.kind === 'boil' ? 4 : 10, 16);
        SFX.from(e.x, gy).sizzle();
        e.die(G, 'fire');
      }
    }
  }
  // 끓는 바닥에 내려선 병사를 옮길 둑: 양쪽 가장자리 중 몸이 들어가는(덩어리와 겹치지 않고 디딜 곳이 있는) 가까운 쪽. 300px보다 멀면 없음
  hotBank(e, f, gy) {
    const h = e.h || 92, [lo, hi] = this.arena(e.x);
    const ok = (x) => x - e.hw >= lo && x + e.hw <= hi && this.fits(x, gy, e.hw, h) && this.supported(x, gy);
    const c = [f.x1 - e.hw, f.x2 + e.hw].filter(ok).sort((a, b) => Math.abs(a - e.x) - Math.abs(b - e.x))[0];
    return c != null && Math.abs(c - e.x) <= 300 ? c : null;
  }
  // 증기 승강판이 지나갈 길 — 발이 y에 닿은 몸(가로 x±hw)이 판이 오르내리는 굴에 걸쳐 있고, 판이 그 몸 쪽으로 다가오는 중이면 그 판
  //  (위에서 내려오거나 아래에서 올라오는 중, 또는 판이 지금 몸 높이 안에 있다. 판 위에 탄 몸은 판과 높이가 같아 걸리지 않는다)
  //  판은 길에 선 몸을 밀어내지 않고 지나가므로 그대로 서 있으면 판이 몸을 가르는 것처럼 보인다 — 적은 이 자리를 비켜선다
  liftCrossing(x, y, hw, h) {
    for (const l of this.lifts) {
      if (x + hw <= l.x1 + 1 || x - hw >= l.x2 - 1 || y < l.top - 2 || y > l.bottom + 2) continue;
      if ((l.moving < 0 && l.y < y - 2) || (l.moving > 0 && l.y > y + 2) || (l.y < y - 2 && l.y > y - h)) return l;
    }
    return null;
  }
  // (x, 발 y)에서 떨어지면 끓는 바닥 · 불씨 도랑에 내려서는가 (병사가 그 위 끝에서 멈춰 서는 데 쓴다)
  hotBelow(x, y) {
    if (!this.hotFloors.length) return false;
    const s = this.surfaceBelow(x, y + 1);
    return this.hotFloors.some((f) => {
      const gy = f.y == null ? this.groundY : f.y;
      return Math.abs(s.y - gy) < 0.5 && (!s.plat || s.plat.kind === 'solid') && x > f.x1 && x < f.x2;
    });
  }

  // 무너지는 마루: 연호가 밟으면 흔들리다가 CRUMBLE_DELAY 뒤 무너진다 (한 번 밟으면 멈추지 않는다)
  updateCrumbles(dt, G) {
    const P = G.player;
    for (const p of this.platforms) {
      if (p.kind !== 'crumble') continue;
      if (p.gone) {
        // 다시 놓이는 마루: 연호 몸이 그 자리에 걸쳐 있지 않을 때 김을 뿜으며 제자리에 돌아온다
        if (!p.regrow) continue;
        p.goneT += dt;
        const inside = P.x + P.hw > p.x1 - 4 && P.x - P.hw < p.x2 + 4 && P.y > p.y - 4 && P.y - P.h < p.y + 16;
        if (p.goneT < p.regrow || inside) continue;
        Object.assign(p, { gone: false, stand: 0, goneT: 0, back: 0.5 });
        for (let x = p.x1 + 12; x < p.x2; x += 36) G.fx.steam(x, p.y + 8, 1, { c: '#e0d6e4', a: 0.4, r1: 10, smin: 10, smax: 40, rise: 20 });
        continue;
      }
      if (p.back > 0) p.back = Math.max(0, p.back - dt);
      if (p.stand === 0 && P.plat === p && P.onGround && !P.dead) { p.stand = 1e-4; SFX.from((p.x1 + p.x2) / 2, p.y).creak(); }
      if (p.stand <= 0) continue;
      p.stand += dt;
      if (p.stand >= CFG.CRUMBLE_DELAY) {
        p.gone = true;
        p.goneT = 0;
        const len = p.x2 - p.x1;
        for (let x = p.x1 + 10; x < p.x2; x += 24) G.fx.debris(x, p.y + 6, 3, ['#4a2a26', '#7c4a3a', '#2a1618', '#a8342e']);
        G.fx.dust(p.x1 + len / 2, p.y + 10, 8);
        G.addShake(0.25);
        SFX.from(p.x1 + len / 2, p.y).crumble();
      }
    }
  }
  resetCrumbles() { for (const p of this.platforms) if (p.kind === 'crumble') { p.stand = 0; p.gone = false; p.goneT = 0; p.back = 0; } }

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
        SFX.from((l.x1 + l.x2) / 2, l.y).lift(l.moving > 0);
        G.fx.steam((l.x1 + l.x2) / 2, l.bottom - 4, 6, { ang: -Math.PI / 2, smin: 30, smax: 90, c: '#e0d6e4', a: 0.5, r1: 12, rise: 30 });
      }
      for (const b of [G.player, ...G.enemies]) {
        if (b && b.plat === l && b.onGround && !b.dead) b.y = l.y;
      }
    }
  }

  // ── 환경 연출: 바닥 증기 · 무너지는 마루 + 맵 고유 연출 ─
  update(dt, G) {
    const P = G.player;
    for (const v of this.vents) {
      if (Math.abs(v.x - P.x) < 700 && Math.abs(v.y - P.y) < 600 && Math.random() < dt * 4) {
        G.fx.steam(v.x + U.rand(-8, 8), v.y + 6, 1, { ang: -Math.PI / 2, smin: 20, smax: 45, rise: 25, c: this.ventColor, a: 0.2, r0: 4, r1: 18, lmin: 1.4, lmax: 2.2, drag: 0.6 });
      }
    }
    this.updateCrumbles(dt, G);
    if (this.lifts.length) this.updateLifts(dt, G);
    if (this.hotFloors.length) this.updateHotFloors(dt, G);
    if (this.zoneGates.length) this.updateZoneGates(dt, G);
    if (this.kit) this.kitAmbient(dt, G);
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
  // 시차 레이어 오프셋: 배경 픽셀화 중에는 2px 단위로 움직여 구운 레이어 · 소품의 블록 격자가 서로 맞는다
  snap(v) { return PixelBG.on ? U.snap2(v) : Math.round(v); }
  // 세로 시차: 카메라가 bgRef보다 아래로 내려가면 배경 레이어가 k배만큼 위로 올라간다 (화면 높이 맵은 늘 0)
  vshift(k) { return this.tall ? this.snap((this.camY - this.bgRef) * k) : 0; }
  // 화면 크기 레이어(하늘)를 세로로 밀어 그리고, 드러난 위 · 아래 틈을 그 끝 색으로 채운다
  drawSkyV(ctx, img, k, topCol, botCol) {
    const oy = -this.vshift(k);
    if (oy > 0 && topCol) { ctx.fillStyle = topCol; ctx.fillRect(0, 0, CFG.VIEW_W, oy); }
    ctx.drawImage(img, 0, oy);
    if (oy + img.height < CFG.VIEW_H && botCol) { ctx.fillStyle = botCol; ctx.fillRect(0, oy + img.height, CFG.VIEW_W, CFG.VIEW_H - oy - img.height); }
  }

  // k: 세로 시차 배율 (세로로 긴 맵) · botCol: 레이어가 위로 올라가 드러난 아래 틈을 채울 색
  drawTiled(ctx, img, off, k = 0, botCol = null) {
    const w = img.width, oy = k ? -this.vshift(k) : 0;
    let x = -this.snap(off) % w;
    if (x > 0) x -= w;
    for (; x < CFG.VIEW_W; x += w) ctx.drawImage(img, x, oy);
    if (botCol && oy + img.height < CFG.VIEW_H) { ctx.fillStyle = botCol; ctx.fillRect(0, oy + img.height, CFG.VIEW_W, CFG.VIEW_H - oy - img.height); }
  }

  drawPlumes(ctx, plumes, off, t, W, color, k = 0) {
    const o = this.snap(off) % W, oy = k ? -this.vshift(k) : 0;
    for (const p of plumes) {
      for (const k of [-1, 0, 1]) {
        const sx = p.x - o + k * W;
        if (sx < -60 || sx > CFG.VIEW_W + 60) continue;
        for (let i = 0; i < 6; i++) {
          const ph = (t * 0.22 * (1 + p.s * 0.3) + i / 6 + p.x * 0.013) % 1;
          ctx.globalAlpha = (1 - ph) * 0.42 * Math.min(1, ph * 6);
          PX.circle(ctx, sx + Math.sin(ph * 3 + i) * 4 + ph * 26 * p.s, p.y + oy - ph * 70 * p.s, (2 + ph * 11) * p.s + 1, color);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // 시차 레이어에 놓인 움직이는 소품 (톱니·수차) 순회: 화면 x와 세로 시차(oy, kv배)를 넘겨 준다
  eachParallax(list, off, W, pad, fn, kv = 0) {
    const o = this.snap(off) % W, oy = kv ? -this.vshift(kv) : 0;
    for (const g of list) {
      for (const k of [-1, 0, 1]) {
        const sx = g.x - o + k * W;
        if (sx < -g.r - pad || sx > CFG.VIEW_W + g.r + pad) continue;
        fn(g, sx, oy);
      }
    }
  }

  // ctx는 이미 -camX 만큼 이동된 상태
  drawWorld(ctx, camX, t) {
    this.drawPropsBack(ctx, camX, t);
    const x0 = Math.max(0, Math.floor(camX) - 4), y0 = Math.max(0, Math.floor(this.camY) - 4);
    const w = Math.min(this.width - x0, CFG.VIEW_W + 8), h = Math.min(this.world.height - y0, CFG.VIEW_H + 8);
    ctx.drawImage(this.world, x0, y0, w, h, x0, y0, w, h);
    this.drawProps(ctx, camX, t);
    if (this.kit) this.drawKit(ctx, camX, t);   // 맵 1~3: 승강판 · 무너지는 마루 · 끓는 도랑 (js/stage.js)
    for (const g of this.zoneGates) if (g.x > camX - 60 && g.x < camX + CFG.VIEW_W + 60) this.drawGateBars(ctx, g, t);
    for (const l of this.lanterns) {
      if (l.x < camX - 30 || l.x > camX + CFG.VIEW_W + 30) continue;
      if (Math.sin(t * 11 + l.x) > 0.6) PX.rect(ctx, l.x - 3, l.y - 44, 6, 6, '#ffd890');
    }
    for (const tc of this.torches) {
      if (tc.x < camX - 40 || tc.x > camX + CFG.VIEW_W + 40) continue;
      tc.draw(ctx);
    }
  }

  // 연기 모드에서 점화할 수 있는(불 붙은) 횃불 표시: 불꽃 둘레 네 모서리 꺾쇠가 숨 쉬듯 조였다 풀리고, 위에서 작은 화살표가 까딱인다.
  // 연막 · 궁궐 연기 위에 그려 연기 속에서도 보인다. a = 모드를 바꿀 때 켜지고 꺼지는 정도 (0~1)
  drawTorchMarks(ctx, camX, t, a) {
    for (const tc of this.torches) {
      if (!tc.lit || tc.x < camX - 40 || tc.x > camX + CFG.VIEW_W + 40) continue;
      const s = tc.relight > 0 ? 1 - tc.relight / 0.5 : 1;   // 다시 붙는 동안 함께 켜진다
      const p = (Math.sin(t * 5 + tc.x * 0.013) + 1) / 2;
      const x = Math.round(tc.x), y = Math.round(tc.fy) - 6, r = Math.round(19 + 4 * p), L = 7;
      const bits = [];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const cx = x + sx * r, cy = y + sy * r;
        bits.push([sx < 0 ? cx : cx - L, sy < 0 ? cy : cy - 2, L, 2], [sx < 0 ? cx : cx - 2, sy < 0 ? cy : cy - L, 2, L]);
      }
      const ay = y - r - 16 + Math.round(Math.sin(t * 6 + tc.x) * 2);
      for (let i = 0; i < 5; i++) bits.push([x - 4 + i, ay + i, 9 - 2 * i, 1]);
      ctx.globalAlpha = a * s * (0.7 + 0.3 * p);
      for (const [bx, by, bw, bh] of bits) PX.rect(ctx, bx - 1, by - 1, bw + 2, bh + 2, '#1a0a10');
      for (const [bx, by, bw, bh] of bits) PX.rect(ctx, bx, by, bw, bh, '#ffd890');
      PX.rect(ctx, x - 3, ay, 7, 1, '#fff4d8');
    }
    ctx.globalAlpha = 1;
  }

  drawLights(ctx, camX, t, mark = 0) {
    const G = ASSETS.glow;
    const vis = (x) => x > camX - 120 && x < camX + CFG.VIEW_W + 120;
    for (const tc of this.torches) {
      if (!vis(tc.x)) continue;
      const fl = 0.85 + Math.sin(tc.t * 11) * 0.08 + Math.sin(tc.t * 23) * 0.05;
      if (tc.lit) {
        ctx.globalAlpha = 0.55 * fl;
        ctx.drawImage(G.orange, tc.x - 70, tc.fy - 66, 140, 140);
        if (mark > 0.02) {   // 연기 모드: 점화할 수 있는 횃불이 고동치며 더 밝게 빛난다
          ctx.globalAlpha = mark * (0.25 + 0.2 * Math.sin(t * 5 + tc.x * 0.013));
          ctx.drawImage(G.orange, tc.x - 48, tc.fy - 54, 96, 96);
        }
      } else {
        ctx.globalAlpha = 0.25;
        ctx.drawImage(G.orange, tc.x - 22, tc.y - 84, 44, 44);
      }
    }
    for (const l of this.lanterns) {
      if (!vis(l.x)) continue;
      ctx.globalAlpha = 0.42 + Math.sin(t * 3 + l.x) * 0.05;
      ctx.drawImage(G.orange, l.x - 44, l.y - 86, 88, 88);
    }
    for (const l of this.hangLanterns) {
      if (!vis(l.x)) continue;
      const s = l.big ? 84 : 60;
      ctx.globalAlpha = 0.38 + Math.sin(t * 2.3 + l.x) * 0.06;
      ctx.drawImage(G.orange, l.x - s / 2, l.y - s / 2, s, s);
    }
    if (this.zoneGates.length) this.drawGateLights(ctx, camX, t, vis);   // 관문 등불 (js/stage.js)
    this.drawPropLights(ctx, camX, t, vis);
    ctx.globalAlpha = 1;
  }
}
