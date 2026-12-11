'use strict';
// ─────────────────────────────────────────────────────────────
// 맵 5 — 기화궁 원당 · 천수 불전 (보스전: 침묵의 고행자, 말라카이 — js/boss.js)
// 왕실 원당 깊숙한 2층 불전. 붉은 기둥과 단청, 양옆 위층 회랑, 천장 가득 걸린 연등과 닫집,
// 한가운데 증기로 움직이는 황동 천수불: 톱니 광배가 돌고, 가슴의 화로가 숨 쉬고, 이마의 백호에는
// 왕실 제어 장치의 붉은 불빛이 박혀 있다. 어깨 뒤의 기계 팔 넷은 2페이즈부터 깨어나 내려친다 (drawArms).
// 불단 앞 향로(점화 가능)와 무릎 꿇은 기계 승려상, 뒤 벽에는 천불(千佛) 감실과 증기 파이프 오르간
// 불상 앞 좁은 결투장(arena)의 양쪽에는 금강문 — 천장에 감겨 있다가 보스전이 시작되면 떨어져 앞뒤를 막는 쇠 셔터
// ─────────────────────────────────────────────────────────────
const TC = {   // 도금한 청동 불상
  top: '#e8c070', hi: '#b8893a', mid: '#8a6428', lo: '#6e5022', dark: '#4a3416', deep: '#2a1c0c', line: '#1c120a',
  hair: '#2a1c10', hairHi: '#4e3418',
};
const TEMPLE_SKY = ['#060302', '#090403', '#0c0604', '#100705', '#140906', '#180b07', '#1d0d08', '#220f09', '#28120a', '#2e140b', '#34170c', '#3a1a0d'];
const HALO_GEAR = ['#5a4024', '#a07a40', '#2a1c0e'];
const MANDORLA_GEAR = ['#3e2c18', '#7a5a30', '#1a1008'];
const ARM_GEAR = [TC.lo, TC.top, TC.deep];
const LOTUS_COLS = [['#c8323a', '#e8606a'], ['#d8a040', '#f0d080'], ['#c85a8a', '#e88ab0'], ['#e0d0b0', '#fff0d8']];

// 향로 (점화 가능): 세 발 청동 향로 · 두 귀 · 위의 넓은 불 그릇
class Brazier extends Torch {
  draw(ctx) {
    const x = Math.round(this.x), y = Math.round(this.y);
    PX.line(ctx, x - 13, y, x - 8, y - 18, HD.bronzeDk, 3);
    PX.line(ctx, x + 13, y, x + 8, y - 18, HD.bronzeDk, 3);
    PX.rect(ctx, x - 15, y - 2, 5, 2, HD.bronzeHi);
    PX.rect(ctx, x + 10, y - 2, 5, 2, HD.bronzeHi);
    PX.circle(ctx, x, y - 30, 14, HD.bronzeDk);
    PX.circle(ctx, x, y - 31, 12, HD.bronzeMid);
    PX.rect(ctx, x - 9, y - 38, 3, 12, HD.bronzeHi);
    PX.rect(ctx, x - 13, y - 31, 26, 2, HD.goldDk);
    for (let i = -9; i <= 9; i += 6) PX.rect(ctx, x + i, y - 28, 2, 2, HD.gold);
    PX.rect(ctx, x - 19, y - 42, 6, 3, HD.bronzeMid); PX.rect(ctx, x - 19, y - 45, 3, 4, HD.bronzeMid);
    PX.rect(ctx, x + 13, y - 42, 6, 3, HD.bronzeMid); PX.rect(ctx, x + 16, y - 45, 3, 4, HD.bronzeMid);
    PX.rect(ctx, x - 7, y - 49, 14, 6, HD.bronzeDk);
    PX.poly(ctx, [[x - 15, y - 61], [x + 15, y - 61], [x + 9, y - 49], [x - 9, y - 49]], HD.bronzeMid);
    PX.rect(ctx, x - 16, y - 62, 32, 2, HD.goldHi);
    PX.rect(ctx, x - 10, y - 57, 20, 1, HD.bronzeDk);
    if (this.lit) this.drawFlame(ctx, x, y - 62);
    else {
      const f = Math.sin(this.t * 9) > 0;
      PX.rect(ctx, x - 10, y - 64, 20, 2, '#5a2418');
      PX.rect(ctx, x - 6 + (f ? 2 : 0), y - 64, 2, 1, '#e0602a');
      PX.rect(ctx, x + 3 - (f ? 1 : 0), y - 64, 2, 1, '#ff8a3a');
    }
  }
}

class TempleLevel extends HallLevel {
  build() {
    const D = this.D, cx = D.statue.x, gy = this.groundY;
    this.ventColor = '#d8c0a4';
    this.handReach = Math.round(20 * TempleLevel.HAND_K);   // 손을 편 채 내려치면 손끝이 바닥에 닿는 손 높이
    this.shutter = this.buildShutter();
    this.resetGates();
    this.torches = D.torches.map((t) => new Brazier(t.x, t.y));
    this.lotusLights = [];
    this.candles = [cx - 54, cx - 42, cx + 42, cx + 54].map((x, i) => ({ x, h: [12, 17, 17, 12][i] }));
    // 천수불의 기계 팔: 어깨 뒤(sx, sy)에 붙어 쉬는 자리(rest)에서 지물을 들고 있다. 2페이즈부터 BossMode가 움직인다
    const K = TempleLevel.STATUE_K, at = (dx, dy) => [Math.round(cx + dx * K), Math.round(gy - dy * K)];
    this.arms = [
      { s: at(-88, 232), rest: at(-160, 282), item: 'wheel', side: -1 },
      { s: at(88, 232), rest: at(160, 282), item: 'bell', side: 1 },
      { s: at(-96, 190), rest: at(-168, 200), item: 'mudra', side: -1 },
      { s: at(96, 190), rest: at(166, 206), item: 'lotus', side: 1 },
    ].map(({ s, ...a }) => ({ sx: s[0], sy: s[1], ...a }));
    this.resetArms();
    this.sky = this.buildSky();
    this.mid = this.buildMid();
    this.fog = this.buildFog();
    this.niche = this.buildNiche();
    this.world = this.buildWorld();
  }

  resetArms() {
    for (const a of this.arms) Object.assign(a, { x: a.rest[0], y: a.rest[1], open: 0, busy: null });
    Object.assign(this, { lanes: [], awake: 0, awakeTo: 0, rage: 0, rageTo: 0, awakePulse: 0 });
  }

  // ── 금강문 (결투장 쇠문) ───────────────────────────────
  // k: 0 열림(천장 속) → 1 닫힘(바닥에 박힘). 닫힐 때는 떨어지며 빨라지고, 열릴 때는 김을 뿜으며 천천히 감긴다
  resetGates() { this.gates = this.D.arena.map((x, i) => ({ x, side: i ? 1 : -1, k: 0, to: 0, v: 0, slammed: true, gear: 0, lamp: 0 })); }
  closeGates() { for (const g of this.gates) { g.to = 1; g.v = 0; g.slammed = false; } }
  openGates() { for (const g of this.gates) g.to = 0; }
  gateShade() { return this.gates.reduce((m, g) => Math.max(m, g.k), 0); }
  updateGates(dt, G) {
    const gy = this.groundY;
    for (const g of this.gates) {
      g.lamp = Math.max(0, g.lamp - dt * 1.5);
      if (g.to > g.k) {
        g.v += dt * 34;
        g.k = Math.min(1, g.k + g.v * dt);
        g.gear += dt * 30;
        if (g.k >= 1 && !g.slammed) {
          g.slammed = true; g.v = 0; g.lamp = 1;
          const ix = g.x - g.side * TempleLevel.GATE_HALF;   // 결투장 쪽 면
          G.fx.dust(g.x - 20, gy, 10, -1); G.fx.dust(g.x + 20, gy, 10, 1);
          G.fx.debris(g.x, gy - 4, 8, ['#2a2632', '#4e4658', '#6e5022', '#3a2430']);
          G.fx.sparks(ix, gy - 6, 10, -g.side, ['#fff4d8', '#ffd890', '#e8a040'], 260, 1.2);
          G.fx.steam(g.x, 52, 6, { ang: Math.PI / 2, smin: 20, smax: 70, c: '#cfc0c8', a: 0.4, r1: 10, lmin: 0.5, lmax: 0.9 });
          G.fx.shock(g.x, gy - 40, 160, 0.35, 1.0);
          G.addShake(0.55);
          if (g.side < 0) SFX.gateSlam();
        }
      } else if (g.to < g.k) {
        g.k = Math.max(0, g.k - dt * 0.55);
        g.gear -= dt * 6;
        if (Math.random() < dt * 14) G.fx.steam(g.x + U.rand(-14, 14), 50, 1, { ang: Math.PI / 2 + U.rand(-0.4, 0.4), smin: 10, smax: 40, c: '#cfc0c8', a: 0.35, r1: 8 });
      }
    }
  }

  // 쇠 셔터 한 장 (30 × 410): 놋 테 · 가로 쇠살 · 징 · 가운데 연화문 원판(붉은 보주) · 붉은 옻칠 띠 · 이빨 달린 놋 발
  buildShutter() {
    const W = 30, H = this.groundY - 46, [c, x] = U.makeCanvas(W, H), iron = '#2a2632', line = '#120e16';
    PX.rect(x, 0, 0, W, H, line);
    PX.rect(x, 1, 0, W - 2, H, iron);
    PX.rect(x, 1, 0, 3, H, HD.goldDk); PX.rect(x, 2, 0, 1, H, HD.goldHi);
    PX.rect(x, W - 4, 0, 3, H, HD.goldDk); PX.rect(x, W - 3, 0, 1, H, HD.gold);
    for (let y = 8; y < H - 22; y += 14) {
      PX.rect(x, 4, y, W - 8, 1, '#16121c');
      PX.rect(x, 4, y + 1, W - 8, 1, '#4a4458');
      PX.rect(x, 6, y + 6, 2, 2, HD.gold); PX.rect(x, W - 8, y + 6, 2, 2, HD.gold);
      PX.rect(x, 6, y + 6, 1, 1, HD.goldHi); PX.rect(x, W - 8, y + 6, 1, 1, HD.goldHi);
    }
    PX.rect(x, W / 2 - 1, 0, 2, H, '#1a1620');
    const my = Math.round(H * 0.56), mx = W / 2;
    PX.circle(x, mx, my, 13, line);
    PX.circle(x, mx, my, 12, HD.goldDk);
    PX.circle(x, mx, my, 10, HD.gold);
    for (let i = 0; i < 8; i++) {   // 연잎 여덟 장
      const a = (i / 8) * TAU, px0 = mx + Math.cos(a) * 6, py0 = my + Math.sin(a) * 6;
      PX.rect(x, px0 - 1, py0 - 1, 3, 3, HD.goldHi);
      PX.rect(x, mx + Math.cos(a) * 9, my + Math.sin(a) * 9, 1, 1, HD.goldDk);
    }
    PX.circle(x, mx, my, 3, '#4a0a0c');
    PX.rect(x, mx - 1, my - 2, 2, 2, '#c01a20');
    PX.rect(x, 1, H - 22, W - 2, 6, HD.lacDk);
    PX.rect(x, 1, H - 21, W - 2, 4, HD.lac);
    for (let i = 4; i < W - 3; i += 6) PX.rect(x, i, H - 20, 2, 2, HD.goldHi);
    PX.rect(x, 0, H - 14, W, 14, line);
    PX.rect(x, 1, H - 13, W - 2, 12, HD.bronzeMid);
    PX.rect(x, 1, H - 13, W - 2, 1, HD.goldHi);
    PX.rect(x, 1, H - 9, W - 2, 1, HD.bronzeHi);
    for (let i = 3; i < W - 3; i += 6) { PX.rect(x, i, H - 6, 3, 6, line); PX.rect(x, i + 1, H - 6, 1, 5, '#3a2a1c'); }
    return c;
  }

  // 문틀 (월드 레이어): 천장 놋 상자 · 양옆 쇠 홈기둥 · 바닥 돌 문지방
  drawGateFrame(x, gx, gy) {
    for (const s of [-1, 1]) {
      const px0 = gx + s * 18 - 3;
      PX.rect(x, px0 - 1, 40, 8, gy - 40, '#120e16');
      PX.rect(x, px0, 40, 6, gy - 40, '#2e2a36');
      PX.rect(x, px0 + (s < 0 ? 0 : 5), 40, 1, gy - 40, '#4e4658');
      for (let y = 80; y < gy - 20; y += 64) { PX.rect(x, px0 - 1, y, 8, 5, HD.goldDk); PX.rect(x, px0 - 1, y, 8, 1, HD.goldHi); }
    }
    PX.rect(x, gx - 28, 18, 56, 28, '#120e16');
    PX.rect(x, gx - 27, 19, 54, 26, HD.bronzeMid);
    PX.rect(x, gx - 27, 19, 54, 2, HD.goldHi);
    PX.rect(x, gx - 27, 42, 54, 3, HD.bronzeDk);
    for (let i = gx - 23; i < gx + 24; i += 8) PX.rect(x, i, 24, 2, 2, HD.gold);
    PX.rect(x, gx - 26, gy - 4, 52, 4, HD.stoneHi);
    PX.rect(x, gx - 26, gy - 1, 52, 1, HD.stoneLo);
  }

  drawGates(ctx, t) {
    const gy = this.groundY, top = 46, H = gy - top;
    for (const g of this.gates) {
      const yb = Math.round(top + H * g.k);
      if (yb > top) {
        const sy = Math.max(top, yb - H), sh = yb - sy;
        ctx.drawImage(this.shutter, 0, H - sh, 30, sh, g.x - 15, sy, 30, sh);
      }
      drawGear(ctx, g.x, 32, 9, 8, g.gear, [HD.bronzeHi, HD.goldHi, HD.bronzeDk]);
      // 결투장 쪽 기둥의 경고등: 닫혀 있으면 붉게, 막 박혔을 때는 번쩍
      const lx = g.x - g.side * 18 - 1, ly = gy - 150, on = g.k > 0.98;
      PX.rect(ctx, lx - 2, ly - 3, 6, 8, '#120e16');
      PX.rect(ctx, lx - 1, ly - 2, 4, 6, on ? (g.lamp > 0.3 || Math.sin(t * 5) > 0 ? '#ff3a2a' : '#a01818') : '#3a1414');
      if (on) PX.rect(ctx, lx - 1, ly - 2, 2, 2, '#ffb0a0');
    }
  }

  buildSky() {
    const [c, x] = U.makeCanvas(960, 540);
    ditherGradient(x, 960, 540, TEMPLE_SKY, 1.0);
    return c;
  }

  // ── 뒤 벽 (시차 0.42, 타일 없이 한 장) ─────────────────
  // 2층 구조: 위는 등불 비친 창호와 난간 띠, 아래는 기둥 사이마다 천불 감실 · 증기 파이프 오르간 · 寂/默 깃발
  buildMid() {
    const W = 1500, base = 432;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(9119);
    this.midGears = [];
    this.midPlumes = [];
    PX.rect(x, 0, 60, W, base - 60, '#140906');
    const bay = 260;
    for (let bx = -76, i = 0; bx < W; bx += bay, i++) {
      this.lattice(x, bx + 40, 78, bay - 50, 66, r() < 0.85);
      const kind = ['wall', 'organ', 'banner', 'wall', 'organ', 'banner'][i % 6];
      const x0 = bx + 34, w = bay - 34;
      if (kind === 'wall') this.buddhaWall(x, x0 + 14, 224, w - 28, base - 224 - 6, r);
      else if (kind === 'organ') this.pipeOrgan(x, x0 + w / 2, base, r);
      else {
        const glyph = i % 4 === 2 ? '寂' : '默';
        for (const f of [0.3, 0.7]) this.banner(x, Math.round(x0 + w * f) - 15, 208, 30, r.int(150, 180), glyph);
      }
    }
    // 2층 난간 띠
    PX.rect(x, 0, 164, W, 6, '#3a1a10');
    PX.rect(x, 0, 170, W, 26, '#1e0e08');
    for (let i = 0; i < W; i += 14) PX.rect(x, i, 172, 3, 22, '#3a1c10');
    PX.rect(x, 0, 194, W, 4, '#4a2214');
    PX.rect(x, 0, 194, W, 1, '#6a3420');
    PX.rect(x, 0, 198, W, 10, '#1c3a2e');
    PX.rect(x, 0, 198, W, 1, '#3a6a54');
    for (let i = 20; i < W; i += 60) { PX.rect(x, i, 200, 22, 6, '#1c2a46'); PX.circle(x, i + 11, 203, 2, '#7a2420'); }
    // 기둥 · 주춧돌
    PX.rect(x, 0, base, W, 540 - base, '#1a0e08');
    for (let bx = -76; bx < W; bx += bay) {
      const px = bx + 2, w = 30;
      PX.rect(x, px, 58, w, base - 58, '#4a1612');
      PX.rect(x, px + 3, 58, 4, base - 58, '#6a2218');
      PX.rect(x, px + w - 7, 58, 7, base - 58, '#300e0a');
      PX.rect(x, px - 4, 58, w + 8, 14, '#1e3c30');
      PX.rect(x, px - 4, 67, w + 8, 2, '#7a5a2a');
      PX.rect(x, px - 6, base - 10, w + 12, 10, '#3a2c24');
      PX.rect(x, px - 6, base - 10, w + 12, 1, '#5a4636');
    }
    PX.rect(x, 0, 0, W, 30, '#0c0705');
    PX.rect(x, 0, 30, W, 28, '#1c3a2e');
    PX.rect(x, 0, 30, W, 1, '#3a6a54');
    PX.rect(x, 0, 33, W, 1, '#6e5022');
    PX.rect(x, 0, 54, W, 1, '#6e5022');
    for (let i = 0; i < W; i += 150) { PX.rect(x, i + 40, 36, 70, 16, '#1c2a46'); PX.circle(x, i + 75, 44, 6, '#7a2420'); PX.circle(x, i + 75, 44, 3, '#a07a32'); }
    // 창호에서 내려오는 빛줄기
    for (let k = 0; k < 7; k++) {
      const sx = r() * W, sw = r.int(24, 50);
      x.globalAlpha = r.range(0.035, 0.065);
      PX.poly(x, [[sx, 146], [sx + sw, 146], [sx + sw + 120, base], [sx + 120, base]], '#ffc27a');
    }
    x.globalAlpha = 1;
    return c;
  }

  // 천불 감실: 작은 아치 감실마다 앉은 부처 한 분, 드문드문 촛불
  buddhaWall(x, x0, y0, w, h, r) {
    PX.rect(x, x0 - 4, y0 - 4, w + 8, h + 8, '#2a140a');
    PX.rect(x, x0, y0, w, h, '#1a0c06');
    const cw = 18, ch = 26, cols = Math.floor(w / cw), rows = Math.floor(h / ch);
    const ox = x0 + Math.floor((w - cols * cw) / 2);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const nx = ox + i * cw + 2, ny = y0 + j * ch + 3;
      PX.rect(x, nx, ny + 4, 14, 19, '#0a0503');
      PX.circle(x, nx + 7, ny + 5, 7, '#0a0503');
      PX.circle(x, nx + 7, ny + 9, 4, '#2e2010');
      PX.circle(x, nx + 7, ny + 9, 2, '#5a4020');
      PX.poly(x, [[nx + 2, ny + 21], [nx + 12, ny + 21], [nx + 10, ny + 13], [nx + 4, ny + 13]], '#4a3418');
      PX.rect(x, nx + 6, ny + 13, 2, 1, '#8a6a32');
      if (r() < 0.18) PX.rect(x, nx + 6, ny + 20, 2, 2, '#c88a3a');
    }
    for (let j = 1; j < rows; j++) PX.rect(x, x0, y0 + j * ch + 1, w, 2, '#3a1e10');
  }

  // 증기 파이프 오르간: 높낮이가 다른 놋 파이프 · 아래 관 · 붉은 밸브 · 압력계. 몇 개는 꼭대기에서 김이 오른다
  pipeOrgan(x, cx, base, r) {
    const n = 11, pw = 8, left = Math.round(cx - (n * (pw + 2)) / 2);
    PX.rect(x, left - 10, base - 40, n * (pw + 2) + 20, 40, '#24160c');
    PX.rect(x, left - 10, base - 40, n * (pw + 2) + 20, 2, '#5a3e20');
    for (let i = 0; i < n; i++) {
      const k = 1 - Math.abs(i - (n - 1) / 2) / ((n - 1) / 2), h = Math.round(110 + 130 * k + r.int(-6, 6));
      const px = left + i * (pw + 2), top = base - 40 - h;
      PX.rect(x, px, top, pw, h, '#4a3418');
      PX.rect(x, px + 1, top, 2, h, '#8a6a34');
      PX.rect(x, px + pw - 2, top, 2, h, '#2a1c0c');
      PX.rect(x, px - 1, top, pw + 2, 3, '#a07a40');
      PX.rect(x, px + 2, base - 72 - Math.round(k * 20), pw - 4, 5, '#120a04');
      for (let yy = top + 30; yy < base - 80; yy += 46) PX.rect(x, px - 1, yy, pw + 2, 2, '#6e5022');
      if (i % 3 === 1) this.midPlumes.push({ x: px + pw / 2, y: top - 2, s: 0.4 });
    }
    PX.rect(x, left - 14, base - 46, n * (pw + 2) + 28, 6, '#6e5022');
    PX.rect(x, left - 14, base - 46, n * (pw + 2) + 28, 2, '#b8893a');
    for (const s of [-1, 1]) {
      const vx = Math.round(cx + s * ((n * (pw + 2)) / 2 + 18));
      PX.circle(x, vx, base - 24, 7, '#5a1c14');
      PX.circle(x, vx, base - 24, 4, '#8a2a1c');
      PX.rect(x, vx - 1, base - 31, 2, 14, '#c8a050');
      PX.rect(x, vx - 7, base - 25, 14, 2, '#c8a050');
    }
    PX.circle(x, cx, base - 20, 9, '#6a4a26');
    PX.circle(x, cx, base - 20, 7, '#b8a888');
    PX.line(x, cx, base - 20, cx + 4, base - 24, '#5a1a10', 1);
    this.midGears.push({ x: cx - 58, y: base - 300, r: 22, teeth: 10, spd: 0.5 }, { x: cx + 62, y: base - 280, r: 16, teeth: 8, spd: -0.7 });
  }

  // 寂(고요할 적) · 默(잠잠할 묵) 깃발
  banner(x, bx, top, bw, bh, glyph) {
    PX.rect(x, bx - 4, top, bw + 8, 4, '#3a2214');
    PX.rect(x, bx, top + 4, bw, bh, '#4a1214');
    PX.rect(x, bx, top + 4, 2, bh, '#6a1c1a');
    PX.rect(x, bx + 3, top + 4, 1, bh, '#7a5a2a');
    PX.rect(x, bx + bw - 4, top + 4, 1, bh, '#7a5a2a');
    PX.rect(x, bx, top + 4, bw, 3, '#8a6a2a');
    PX.circle(x, bx + bw / 2, top + 34, 11, '#6a4a22');
    PX.circle(x, bx + bw / 2, top + 34, 10, '#3a0e10');
    pixelGlyph(x, glyph, bx + bw / 2, top + 34, 16, '#c8a050');
    for (let k = top + 60; k < top + bh - 10; k += 20) PX.rect(x, bx + 8, k, bw - 16, 2, '#5e2018');
    PX.poly(x, [[bx, top + 4 + bh], [bx + bw, top + 4 + bh], [bx + bw, top + bh + 14], [bx + bw / 2, top + bh + 6], [bx, top + bh + 14]], '#4a1214');
  }

  // ── 불상 뒤 감실 (월드 좌표, drawPropsBack에서 광배 톱니보다 먼저) ─
  // 어두운 감실 · 머리 뒤로 번지는 따뜻한 빛 · 양옆 큰 기둥 · 위의 닫집(작은 지붕 · 공포 · 장식 술)
  buildNiche() {
    const K = TempleLevel.STATUE_K, cx = this.D.statue.x, gy = this.groundY, w = Math.round(600 * K / 2) * 2;
    const [c, x] = U.makeCanvas(w, 540);
    const ox = cx - w / 2, m = w / 2;
    this.nicheX = ox;
    PX.rect(x, 24, 40, w - 48, gy - 40, '#0e0604');
    const g = x.createRadialGradient(m, gy - 290 * K, 10, m, gy - 270 * K, 250 * K);
    g.addColorStop(0, 'rgba(255,180,100,0.22)');
    g.addColorStop(0.5, 'rgba(200,110,50,0.08)');
    g.addColorStop(1, 'rgba(120,50,20,0)');
    x.fillStyle = g;
    x.fillRect(24, 40, w - 48, gy - 40);
    for (let i = 40; i < w - 40; i += 30) PX.rect(x, i, 120, 1, gy - 150, '#140806');
    for (const px of [10, w - 44]) {
      PX.rect(x, px, 40, 34, gy - 40, '#4a1612');
      PX.rect(x, px + 3, 40, 5, gy - 40, '#6a2218');
      PX.rect(x, px + 27, 40, 7, gy - 40, '#300e0a');
      PX.rect(x, px - 4, 98, 42, 14, '#1e3c30');
      PX.rect(x, px - 4, 98, 42, 1, '#3a6a54');
      PX.rect(x, px - 4, 107, 42, 2, '#7a5a2a');
      PX.rect(x, px - 6, gy - 10, 46, 10, '#3a2c24');
      PX.rect(x, px - 6, gy - 10, 46, 1, '#5a4636');
    }
    // 닫집 띠: 천장 바로 아래 단청 보 · 공포 줄 · 늘어뜨린 술 (불상 머리가 천장까지 닿아 지붕은 들보 속에 숨었다)
    const by = 50;
    PX.rect(x, 40, by - 10, w - 80, 10, '#24100a');
    for (let i = 52; i < w - 52; i += 14) { PX.rect(x, i, by - 10, 10, 10, HD.goldDk); PX.rect(x, i + 1, by - 10, 8, 2, HD.gold); }
    PX.rect(x, 40, by, w - 80, 12, HD.green);
    PX.rect(x, 40, by, w - 80, 1, HD.greenHi);
    PX.rect(x, 40, by + 10, w - 80, 2, HD.goldDk);
    for (let i = 60; i < w - 60; i += 44) { PX.rect(x, i, by + 2, 26, 8, HD.blue); PX.circle(x, i + 13, by + 6, 3, HD.red); PX.rect(x, i + 12, by + 5, 2, 2, HD.goldHi); }
    for (const s of [-1, 1]) for (let j = 0; j < 5; j++) {
      const tx = m + s * (150 + j * 46);
      PX.rect(x, tx, by + 12, 1, 22 + (j % 2) * 10, HD.goldDk);
      PX.rect(x, tx - 2, by + 34 + (j % 2) * 10, 5, 6, j % 2 ? HD.red : HD.gold);
    }
    // 어깨 뒤 굴뚝 (기계 팔의 증기가 빠지는 곳)
    for (const s of [-1, 1]) {
      const px = Math.round(m + s * 118 * K), top = Math.round(gy - 330 * K), h = Math.round(110 * K);
      PX.rect(x, px - 6, top, 12, h, TC.deep);
      PX.rect(x, px - 6, top, 4, h, TC.lo);
      PX.rect(x, px - 9, top - 4, 18, 6, TC.lo);
      PX.rect(x, px - 9, top - 4, 18, 1, TC.top);
    }
    return c;
  }

  // ── 월드 정적 레이어 (배우 뒤) ─────────────────────────
  buildWorld() {
    const W = this.width, gy = this.groundY, D = this.D, cx = D.statue.x;
    const [c, x] = U.makeCanvas(W, 540);
    this.drawCeilingBeams(x, W);
    this.drawLotusStrings(x, 90, 560, 52, 12);
    this.drawLotusStrings(x, 110, 540, 92, 16);
    this.drawLotusStrings(x, W - 560, W - 90, 52, 12);
    this.drawLotusStrings(x, W - 540, W - 110, 92, 16);
    const st = this.buildStatue(), half = st.width / 2 + 6;
    x.drawImage(st, cx - st.width / 2, 0);
    x.save();
    x.beginPath();
    x.rect(0, 0, cx - half, 540);
    x.rect(cx + half, 0, W - cx - half, 540);
    x.clip();
    this.drawRailing(x, W, gy);
    x.restore();
    for (const p of D.walkways) this.drawGallery(x, p, gy);
    for (const [mx, f] of D.monks) this.drawMonk(x, mx, gy, f);
    this.drawAltar(x, cx, gy);
    for (const gx of D.arena) this.drawGateFrame(x, gx, gy);
    this.drawFloor(x, W, gy);
    this.drawGate(x, 0, gy, 1);
    this.drawGate(x, W - 72, gy, -1);
    return c;
  }

  // 천장 대들보 (단청 머리초) · 공포
  drawCeilingBeams(x, W) {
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
  }

  // 연등 줄: 처진 줄을 따라 연꽃 등이 매달린다 (빛은 lotusLights)
  drawLotusStrings(x, x1, x2, y0, sag) {
    const yAt = (xx) => y0 + Math.sin(((xx - x1) / (x2 - x1)) * Math.PI) * sag;
    for (let xx = x1; xx < x2; xx += 2) PX.rect(x, xx, Math.round(yAt(xx)), 2, 1, '#120a08');
    let n = 0;
    for (let lx = x1 + 18; lx < x2 - 10; lx += 34, n++) {
      const ly = Math.round(yAt(lx)) + 5, [body, hi] = LOTUS_COLS[(n + (y0 > 70 ? 2 : 0)) % LOTUS_COLS.length];
      PX.rect(x, lx, ly - 5, 1, 5, '#120a08');
      PX.rect(x, lx - 2, ly - 1, 5, 2, HD.goldDk);
      PX.rect(x, lx - 6, ly + 3, 13, 7, '#120a08');
      PX.rect(x, lx - 5, ly + 3, 11, 6, body);
      for (const [dx, dy, w, h] of [[-6, 1, 3, 3], [-2, 0, 5, 4], [4, 1, 3, 3]]) { PX.rect(x, lx + dx, ly + dy, w, h, body); PX.rect(x, lx + dx + 1, ly + dy, 1, 2, hi); }
      PX.rect(x, lx - 4, ly + 5, 9, 1, hi);
      PX.rect(x, lx - 1, ly + 6, 3, 2, '#ffe8b0');
      PX.rect(x, lx - 4, ly + 9, 9, 1, HD.goldDk);
      PX.rect(x, lx, ly + 10, 1, 5, body);
      PX.rect(x, lx - 1, ly + 15, 3, 2, HD.gold);
      this.lotusLights.push({ x: lx, y: ly + 6 });
    }
  }

  // 천수불. 그림 좌표는 예전 그대로(400 폭 · 가운데 x = 200 · 바닥 gy)이고, STATUE_K배로 '다시 찍는다'
  // (가운데 · 바닥을 기준으로 키운다 — 1px 선은 1px 그대로). 캔버스 폭 = 400 × K, 월드에는 가운데를 statue.x에 맞춰 놓는다
  buildStatue() {
    const K = TempleLevel.STATUE_K, CW = Math.round(400 * K), [c, x] = U.makeCanvas(CW, 540);
    const cx = 200, gy = this.groundY;
    const mx = (v) => CW / 2 + (v - cx) * K, my = (v) => gy + (v - gy) * K, kw = (w) => Math.max(1, Math.round(w * K));
    const S = {
      // 굵은 덩어리는 양 끝을 옮겨 이음매가 맞고, 2px 이하 잔선은 굵기를 고르게 둔다
      rect: (X, Y, w, h, col) => {
        const x0 = Math.round(mx(X)), y0 = Math.round(my(Y));
        x.fillStyle = col;
        x.fillRect(x0, y0, w <= 2 ? kw(w) : Math.round(mx(X + w)) - x0, h <= 2 ? kw(h) : Math.round(my(Y + h)) - y0);
      },
      line: (X0, Y0, X1, Y1, col, w = 1) => PX.line(x, mx(X0), my(Y0), mx(X1), my(Y1), col, kw(w)),
      circle: (X, Y, r, col) => PX.circle(x, mx(X), my(Y), r * K, col),
      poly: (pts, col) => PX.poly(x, pts.map(([X, Y]) => [mx(X), my(Y)]), col),
      gear: (X, Y, r, teeth, ang, cols) => drawGear(x, mx(X), my(Y), r * K, teeth, ang, cols),
    };
    // 대좌: 돌 기단 · 놋 북(톱니 창) · 두 겹 연잎
    S.rect(cx - 172, gy - 22, 344, 22, HD.stoneDk);
    S.rect(cx - 172, gy - 22, 344, 2, HD.stoneHi);
    for (let i = cx - 160; i < cx + 170; i += 40) S.rect(i, gy - 18, 1, 16, HD.stoneLo);
    S.rect(cx - 156, gy - 30, 312, 8, HD.stone);
    S.rect(cx - 156, gy - 30, 312, 1, HD.stoneHi);
    S.rect(cx - 132, gy - 62, 264, 32, TC.dark);
    S.rect(cx - 132, gy - 62, 264, 3, TC.mid);
    S.rect(cx - 132, gy - 33, 264, 3, TC.lo);
    for (let i = 0; i < 6; i++) {
      const px0 = cx - 123 + i * 42;
      S.rect(px0, gy - 56, 36, 20, TC.deep);
      S.rect(px0 + 1, gy - 55, 34, 18, '#3a2810');
      S.gear(px0 + 18, gy - 46, 6, 8, i * 0.4, [TC.lo, TC.hi, TC.deep]);
    }
    for (let i = cx - 128; i < cx + 130; i += 12) { S.rect(i, gy - 61, 2, 2, TC.top); S.rect(i, gy - 32, 2, 1, TC.mid); }
    for (const s of [-1, 1]) {   // 대좌로 드나드는 증기관
      S.line(cx + s * 186, gy, cx + s * 186, gy - 40, TC.line, 12);
      S.line(cx + s * 186, gy - 40, cx + s * 138, gy - 46, TC.line, 12);
      S.line(cx + s * 186, gy, cx + s * 186, gy - 40, TC.lo, 8);
      S.line(cx + s * 186, gy - 40, cx + s * 138, gy - 46, TC.lo, 8);
      S.line(cx + s * 184, gy, cx + s * 184, gy - 40, TC.hi, 2);
      S.rect(cx + s * 186 - 7, gy - 22, 14, 4, TC.hi);
      S.circle(cx + s * 186, gy - 41, 6, TC.mid);
    }
    const petal = (px0, b, w, h, body, edge) => {
      S.poly([[px0 - w / 2, b], [px0 - w / 2 + 1, b - h * 0.5], [px0, b - h], [px0 + w / 2 - 1, b - h * 0.5], [px0 + w / 2, b]], TC.line);
      S.poly([[px0 - w / 2 + 2, b], [px0 - w / 2 + 3, b - h * 0.5], [px0, b - h + 2], [px0 + w / 2 - 3, b - h * 0.5], [px0 + w / 2 - 2, b]], body);
      S.line(px0, b - h + 3, px0, b - 3, edge, 1);
    };
    for (let i = -5; i <= 6; i++) petal(cx + (i - 0.5) * 24, gy - 60, 26, 24, TC.lo, TC.mid);
    for (let i = -5; i <= 5; i++) petal(cx + i * 24, gy - 66, 26, 26, TC.mid, TC.hi);
    S.rect(cx - 130, gy - 94, 260, 8, TC.lo);
    S.rect(cx - 130, gy - 94, 260, 2, TC.hi);
    // 결가부좌 다리 · 발바닥 · 선정인
    S.poly([[cx - 124, gy - 88], [cx + 124, gy - 88], [cx + 118, gy - 108], [cx + 86, gy - 130], [cx - 86, gy - 130], [cx - 118, gy - 108]], TC.line);
    S.poly([[cx - 121, gy - 90], [cx + 121, gy - 90], [cx + 115, gy - 108], [cx + 84, gy - 128], [cx - 84, gy - 128], [cx - 115, gy - 108]], TC.mid);
    S.poly([[cx - 121, gy - 90], [cx + 121, gy - 90], [cx + 117, gy - 100], [cx - 117, gy - 100]], TC.lo);
    for (const [a, b] of [[-96, -40], [-60, -10], [30, 70], [64, 100]]) S.line(cx + a, gy - 92, cx + b, gy - 118, TC.lo, 1);
    S.poly([[cx + 34, gy - 120], [cx + 84, gy - 118], [cx + 90, gy - 110], [cx + 40, gy - 108]], TC.hi);
    for (let i = 0; i < 5; i++) S.rect(cx + 84 + i, gy - 120 + i * 2, 3, 2, TC.top);
    S.poly([[cx - 30, gy - 132], [cx + 30, gy - 132], [cx + 36, gy - 122], [cx + 20, gy - 114], [cx - 20, gy - 114], [cx - 36, gy - 122]], TC.line);
    S.poly([[cx - 28, gy - 131], [cx + 28, gy - 131], [cx + 33, gy - 123], [cx + 19, gy - 116], [cx - 19, gy - 116], [cx - 33, gy - 123]], TC.hi);
    S.rect(cx - 2, gy - 134, 4, 4, TC.top);
    // 원래의 두 팔 (선정인으로 내려와 있다)
    for (const s of [-1, 1]) {
      S.line(cx + s * 74, gy - 240, cx + s * 92, gy - 176, TC.line, 26);
      S.line(cx + s * 92, gy - 176, cx + s * 34, gy - 128, TC.line, 22);
      S.line(cx + s * 74, gy - 240, cx + s * 92, gy - 176, s < 0 ? TC.mid : TC.lo, 22);
      S.line(cx + s * 92, gy - 176, cx + s * 34, gy - 128, s < 0 ? TC.mid : TC.lo, 18);
    }
    // 몸통 · 왼어깨에 걸친 가사 · 가슴의 화로
    S.poly([[cx - 76, gy - 250], [cx + 76, gy - 250], [cx + 72, gy - 210], [cx + 60, gy - 128], [cx - 60, gy - 128], [cx - 72, gy - 210]], TC.line);
    S.poly([[cx - 74, gy - 248], [cx + 74, gy - 248], [cx + 70, gy - 210], [cx + 58, gy - 130], [cx - 58, gy - 130], [cx - 70, gy - 210]], TC.mid);
    S.poly([[cx + 16, gy - 250], [cx + 74, gy - 248], [cx + 70, gy - 210], [cx + 58, gy - 130], [cx - 58, gy - 130], [cx - 46, gy - 150]], TC.lo);
    S.line(cx + 16, gy - 249, cx - 46, gy - 150, TC.hi, 2);
    for (const [a, b] of [[30, -20], [50, 4], [66, 30]]) S.line(cx + a, gy - 236, cx + b, gy - 136, TC.dark, 1);
    S.rect(cx - 58, gy - 132, 116, 4, TC.dark);
    S.rect(cx - 46, gy - 236, 24, 3, TC.hi);
    for (let i = 0; i < 8; i++) S.rect(cx - 66 + i * 4, gy - 214 + i * 10, 2, 2, TC.top);   // 이음매 리벳
    S.circle(cx - 22, gy - 200, 21, TC.line);
    S.circle(cx - 22, gy - 200, 19, TC.dark);
    S.circle(cx - 22, gy - 200, 15, '#1a0804');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      S.rect(cx - 23 + Math.cos(a) * 17, gy - 201 + Math.sin(a) * 17, 2, 2, TC.top);
    }
    // 어깨 뒤 기계 팔 소켓
    for (const s of [-1, 1]) {
      for (const [dx, dy, r] of [[88, 232, 14], [96, 190, 12]]) {
        S.circle(cx + s * dx, gy - dy, r + 1, TC.line);
        S.circle(cx + s * dx, gy - dy, r, TC.lo);
        S.circle(cx + s * dx, gy - dy, r - 4, TC.deep);
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; S.rect(cx + s * dx + Math.cos(a) * (r - 2) - 1, gy - dy + Math.sin(a) * (r - 2) - 1, 2, 2, TC.top); }
      }
    }
    // 목 (삼도)
    S.rect(cx - 18, gy - 268, 36, 22, TC.line);
    S.rect(cx - 16, gy - 268, 32, 22, TC.mid);
    for (const d of [262, 256, 251]) S.rect(cx - 14, gy - d, 28, 1, TC.lo);
    // 머리: 나발 · 육계 · 긴 귀 · 반쯤 감은 눈 · 백호
    S.circle(cx, gy - 330, 17, TC.line);
    S.circle(cx, gy - 330, 15, TC.hair);
    S.circle(cx, gy - 296, 33, TC.line);
    S.circle(cx, gy - 296, 31, TC.hair);
    for (let yy = gy - 344; yy < gy - 304; yy += 5) for (let xx = cx - 30; xx <= cx + 30; xx += 5) {
      const ox = ((yy / 5) & 1) * 2, d1 = Math.hypot(xx + ox - cx, yy - (gy - 296)), d2 = Math.hypot(xx + ox - cx, yy - (gy - 330));
      if (d1 < 29 || d2 < 13) S.rect(xx + ox, yy, 2, 2, TC.hairHi);
    }
    S.rect(cx - 2, gy - 348, 4, 4, '#7a1010');
    for (const s of [-1, 1]) {
      const ex = s < 0 ? cx - 40 : cx + 31;
      S.rect(ex - 1, gy - 306, 11, 40, TC.line);
      S.rect(ex, gy - 305, 9, 38, TC.mid);
      S.rect(ex + (s < 0 ? 5 : 2), gy - 300, 2, 26, TC.lo);
      S.rect(ex + 1, gy - 270, 7, 3, TC.hi);
    }
    S.poly([[cx - 30, gy - 306], [cx + 30, gy - 306], [cx + 29, gy - 286], [cx + 23, gy - 270], [cx + 11, gy - 261], [cx - 11, gy - 261], [cx - 23, gy - 270], [cx - 29, gy - 286]], TC.mid);
    S.rect(cx - 28, gy - 310, 56, 6, TC.mid);
    S.rect(cx - 24, gy - 312, 48, 2, TC.mid);
    S.rect(cx - 28, gy - 286, 6, 14, TC.lo);
    S.rect(cx + 22, gy - 286, 6, 14, TC.lo);
    for (const s of [-1, 1]) {
      S.line(cx + s * 25, gy - 299, cx + s * 8, gy - 302, TC.dark, 2);
      S.line(cx + s * 23, gy - 291, cx + s * 9, gy - 290, TC.deep, 2);
      S.line(cx + s * 23, gy - 294, cx + s * 9, gy - 294, TC.hi, 1);
      S.rect(cx + s * 16 - 2, gy - 284, 5, 3, TC.hi);
    }
    S.rect(cx - 2, gy - 300, 4, 15, TC.hi);
    S.rect(cx - 1, gy - 298, 1, 12, TC.top);
    S.rect(cx - 5, gy - 284, 10, 2, TC.lo);
    S.rect(cx - 8, gy - 275, 16, 2, TC.lo);
    S.rect(cx - 9, gy - 277, 2, 2, TC.lo);
    S.rect(cx + 7, gy - 277, 2, 2, TC.lo);
    S.rect(cx - 6, gy - 272, 12, 1, TC.hi);
    S.rect(cx - 5, gy - 266, 10, 2, TC.hi);
    for (let i = 0; i < 5; i++) S.rect(cx - 26 + i * 2, gy - 280 + i * 4, 1, 1, TC.top);
    S.rect(cx - 2, gy - 310, 4, 4, '#4a0a0c');
    S.rect(cx - 1, gy - 309, 2, 2, '#8a1414');
    // 빛: 천장 틈으로 든 빛이 얼굴 · 가슴을 비추고, 배우가 서는 높이(대좌 · 다리)는 그늘에 잠긴다
    // — 금빛 불상 앞에서도 말라카이와 플레이어의 실루엣이 읽히도록 (그림이 있는 곳에만)
    x.globalCompositeOperation = 'source-atop';
    const g = x.createRadialGradient(mx(cx), my(gy - 270), 10, mx(cx), my(gy - 250), 190 * K);
    g.addColorStop(0, 'rgba(255,200,120,0.2)');
    g.addColorStop(0.6, 'rgba(255,160,80,0.06)');
    g.addColorStop(1, 'rgba(255,160,80,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, CW, 540);
    const sh = x.createLinearGradient(0, my(gy - 190), 0, gy);
    sh.addColorStop(0, 'rgba(12,5,2,0)');
    sh.addColorStop(0.45, 'rgba(12,5,2,0.42)');
    sh.addColorStop(1, 'rgba(12,5,2,0.62)');
    x.fillStyle = sh;
    x.fillRect(0, 0, CW, 540);
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  // 무릎 꿇고 합장한 기계 승려상 (돌 · 놋 보일러)
  drawMonk(x, mx, gy, f) {
    const S = { st: '#4a4250', hi: '#6a6276', dk: '#2e2834', ln: '#140e16' };
    PX.rect(x, mx - 18, gy - 16, 36, 16, S.ln);
    PX.rect(x, mx - 17, gy - 15, 34, 15, S.dk);
    PX.rect(x, mx - 17, gy - 15, 34, 2, S.st);
    PX.rect(x, mx - f * 20 - (f > 0 ? 0 : 6), gy - 6, 6, 6, S.dk);
    PX.rect(x, mx - f * 17 - 4, gy - 46, 8, 18, COL.iron);
    PX.rect(x, mx - f * 17 - 4, gy - 46, 2, 18, COL.ironHi);
    PX.rect(x, mx - f * 17 - 2, gy - 52, 3, 6, HD.goldDk);
    PX.poly(x, [[mx - 11, gy - 14], [mx + 11, gy - 14], [mx + 10 + f * 3, gy - 44], [mx - 10 + f * 3, gy - 44]], S.ln);
    PX.poly(x, [[mx - 10, gy - 15], [mx + 10, gy - 15], [mx + 9 + f * 3, gy - 43], [mx - 9 + f * 3, gy - 43]], S.st);
    PX.line(x, mx - 6 * f, gy - 42, mx + 7 * f, gy - 18, S.dk, 3);
    PX.rect(x, mx + f * 6 - 2, gy - 38, 5, 9, HD.gold);
    PX.rect(x, mx + f * 6 - 1, gy - 38, 1, 9, HD.goldHi);
    PX.circle(x, mx + f * 6, gy - 49, 8, S.ln);
    PX.circle(x, mx + f * 6, gy - 49, 7, S.st);
    PX.rect(x, mx + f * 6 - 5, gy - 55, 9, 2, S.hi);
    PX.rect(x, mx + f * 9 - 1, gy - 49, 3, 1, S.ln);
    PX.rect(x, mx + f * 6 - 6, gy - 52, 12, 1, HD.goldDk);
  }

  // 불단: 옻칠 탁자 · 금테 · 촛대 넷 · 가운데 향로 · 공양 그릇
  drawAltar(x, cx, gy) {
    const top = gy - 40;
    PX.rect(x, cx - 70, top, 140, 6, '#2a0a08');
    PX.rect(x, cx - 68, top, 136, 5, HD.lacDk);
    PX.rect(x, cx - 68, top, 136, 1, HD.goldHi);
    PX.rect(x, cx - 62, top + 6, 124, 26, '#3a0c0a');
    PX.rect(x, cx - 60, top + 8, 120, 22, HD.lacDk);
    for (let i = cx - 52; i < cx + 52; i += 26) { PX.rect(x, i, top + 12, 18, 14, '#1c2a46'); PX.circle(x, i + 9, top + 19, 4, HD.red); PX.rect(x, i + 8, top + 18, 2, 2, HD.goldHi); }
    PX.rect(x, cx - 66, top + 30, 8, 10, '#2a0a08');
    PX.rect(x, cx + 58, top + 30, 8, 10, '#2a0a08');
    for (const cd of this.candles) {
      PX.rect(x, cd.x - 3, top - 3, 7, 3, HD.goldDk);
      PX.rect(x, cd.x - 2, top - 3 - cd.h, 5, cd.h, '#e8dcc0');
      PX.rect(x, cd.x - 2, top - 3 - cd.h, 1, cd.h, '#fff4e0');
      PX.rect(x, cd.x + 2, top - 3 - cd.h, 1, cd.h, '#b8a888');
    }
    PX.rect(x, cx - 10, top - 12, 20, 12, HD.bronzeDk);
    PX.rect(x, cx - 12, top - 14, 24, 3, HD.bronzeHi);
    PX.rect(x, cx - 6, top - 4, 12, 2, HD.gold);
    for (const s of [-1, 1]) {
      const bx = cx + s * 24;
      PX.rect(x, bx - 6, top - 6, 12, 6, '#5a4a40');
      PX.rect(x, bx - 6, top - 6, 12, 1, '#8a7a6a');
      PX.circle(x, bx - 2, top - 8, 2, '#a8302a'); PX.circle(x, bx + 2, top - 8, 2, '#b8402a'); PX.circle(x, bx, top - 11, 2, '#c85a2a');
    }
  }

  // ── 매 프레임 그리기 ───────────────────────────────────
  drawBackground(ctx, camX, t) {
    ctx.drawImage(this.sky, 0, 0);
    const o = this.snap(camX * 0.42);
    ctx.drawImage(this.mid, -o, 0);
    for (const g of this.midGears) {
      const sx = g.x - o;
      if (sx < -g.r - 10 || sx > CFG.VIEW_W + g.r + 10) continue;
      drawGear(ctx, sx, g.y, g.r, g.teeth, t * g.spd, HALL_MID_GEAR);
    }
    this.drawPlumes(ctx, this.midPlumes, camX * 0.42, t, 100000, '#5e4c40');
    ctx.drawImage(this.fog, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
  }

  // 감실 → 광배 톱니 (불상이 깨어나면 빨리 돈다) — 월드 레이어의 불상이 가운데를 가린다
  drawPropsBack(ctx, camX, t) {
    const cx = this.D.statue.x, gy = this.groundY, K = TempleLevel.STATUE_K;
    if (this.nicheX + this.niche.width < camX || this.nicheX > camX + CFG.VIEW_W) return;
    ctx.drawImage(this.niche, this.nicheX, 0);
    this.spin = (this.spin || 0) + (1 / 60) * (0.05 + this.awake * 0.4);
    const hy = gy - 296 * K;
    drawGear(ctx, cx, gy - 214 * K, 136 * K, 48, -this.spin * 0.6, MANDORLA_GEAR);
    drawGear(ctx, cx, hy, 62 * K, 26, this.spin, HALO_GEAR);
    for (let i = 0; i < 26; i++) {   // 광배 둘레 불꽃 무늬
      const a = (i / 26) * TAU + this.spin;
      PX.rect(ctx, cx + Math.cos(a) * 74 * K - 1, hy + Math.sin(a) * 74 * K - 1, 3, 3, HD.goldHi);
    }
  }

  // 불상 얼굴 · 화로 · 촛불 · 내려칠 자리 표식 (배우 뒤)
  drawProps(ctx, camX, t) {
    const cx = this.D.statue.x, gy = this.groundY;
    if (cx + 320 > camX && cx - 320 < camX + CFG.VIEW_W) {
      // 가슴 화로: 창살 사이로 불씨가 숨 쉰다 (깨어나면 세지고, 3페이즈엔 붉게)
      const K = TempleLevel.STATUE_K, fx = Math.round(cx - 22 * K), fy = Math.round(gy - 200 * K), R = 14 * K, heat = 0.35 + 0.4 * this.awake + 0.25 * this.rage;
      for (let i = -16; i <= 16; i += 4) {
        const w = Math.round(Math.sqrt(Math.max(0, R * R - i * i)) * 2);
        const fl = 0.5 + 0.5 * Math.sin(t * 7 + i * 0.6);
        ctx.globalAlpha = heat * (0.6 + 0.4 * fl);
        PX.rect(ctx, fx - w / 2, fy + i - 1, w, 2, this.rage > 0.5 ? '#e0402a' : fl > 0.6 ? '#f0a040' : '#c8581e');
      }
      ctx.globalAlpha = 1;
      for (let i = -2; i <= 2; i++) PX.rect(ctx, fx + i * 9 - 1, fy - 19, 2, 38, TC.dark);
      // 눈: 깨어나면 금빛 (3페이즈엔 붉게) · 백호: 붉은 제어 불빛
      if (this.awake > 0.02) {
        ctx.globalAlpha = this.awake;
        const ec = this.rage > 0.5 ? '#ff5a3a' : '#ffd890';
        for (const s of [-1, 1]) PX.rect(ctx, Math.round(cx + (s < 0 ? -22 : 9) * K), Math.round(gy - 292 * K), 18, 2, ec);
        ctx.globalAlpha = 1;
      }
      const pu = 0.5 + 0.5 * Math.sin(t * 2.4);
      PX.rect(ctx, Math.round(cx - 2 * K), Math.round(gy - 310 * K), 5, 5, pu > 0.5 || this.awakePulse > 0.2 ? '#ff3a3a' : '#c01a20');
      // 촛불
      for (const cd of this.candles) {
        const fy2 = gy - 43 - cd.h, f = Math.sin(t * 13 + cd.x) * 1.2;
        PX.rect(ctx, cd.x - 1 + Math.round(f * 0.4), fy2 - 6, 3, 6, '#ff9a34');
        PX.rect(ctx, cd.x, fy2 - 8 + Math.round(f), 1, 4, '#ffe49a');
      }
    }
    this.drawLanes(ctx, t);
    this.drawGates(ctx, t);
  }

  // 천수불이 내려칠 자리: 바닥에 핀 금빛 연꽃 · 양옆 경고 점선 · 내려올수록 짙어지는 손 그림자
  drawLanes(ctx, t) {
    const gy = this.groundY;
    for (const l of this.lanes) {
      if (l.st === 'back') continue;
      const k = l.st === 'rise' ? U.clamp(l.t / 0.45, 0, 1) : 1, p = 0.5 + 0.5 * Math.sin(t * 14);
      ctx.globalAlpha = (0.45 + 0.45 * p) * k;
      const hw = TempleLevel.HAND_HALF;
      ellipseDots(ctx, l.x, gy + 4, Math.max(1, (hw + 6) * k), Math.max(1, 7 * k), '#ffd890');
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + t * 0.6, px = l.x + Math.cos(a) * (hw - 12) * k, py = gy + 4 + Math.sin(a) * 4 * k;
        PX.rect(ctx, px - 3, py - 1, 6, 2, '#e8c070');
      }
      ctx.globalAlpha = 0.34 * k;
      for (let y = gy - 300 + ((t * 260) % 20); y < gy - 4; y += 20) {
        PX.rect(ctx, l.x - hw - 1, y, 2, 8, '#ffd890');
        PX.rect(ctx, l.x + hw - 1, y, 2, 8, '#ffd890');
      }
      const h = U.clamp((gy - l.arm.y) / 330, 0, 1);
      ctx.globalAlpha = 0.3 + 0.4 * (1 - h);
      PX.rect(ctx, l.x - hw * (0.6 + 0.4 * h), gy - 2, hw * 2 * (0.6 + 0.4 * h), 4, '#0c0608');
    }
    ctx.globalAlpha = 1;
  }

  // 기계 팔 넷 (BossMode.renderFront에서 배우 앞에 그린다)
  drawArms(ctx, camX, t) {
    const cx = this.D.statue.x;
    if (cx + 900 < camX || cx - 900 > camX + CFG.VIEW_W) return;
    this.arms.forEach((a, i) => {
      let hx = a.x, hy = a.y;
      if (!a.busy && this.awake > 0) {
        hx += Math.sin(t * 1.3 + i * 1.7) * 3 * this.awake;
        hy += Math.sin(t * 1.1 + i) * 4 * this.awake;
      }
      this.drawArm(ctx, a, hx, hy, t);
    });
  }

  drawArm(ctx, a, hx, hy, t) {
    const SK = TempleLevel.STATUE_K, L1 = 96 * SK, L2 = 96 * SK, SL = 86 * SK, sx = a.sx, sy = a.sy, open = a.open > 0.5, HK = TempleLevel.HAND_K;
    const wy = open ? hy - Math.round(16 * HK) : hy;   // 손목
    const dx = hx - sx, dy = wy - sy, d = Math.hypot(dx, dy) || 1;
    let ex, ey;
    if (d >= L1 + L2 - 1) { ex = sx + (dx / d) * L1; ey = sy + (dy / d) * L1; }
    else {
      const off = Math.acos(U.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), ang = Math.atan2(dy, dx);
      const e1 = [sx + Math.cos(ang + off) * L1, sy + Math.sin(ang + off) * L1], e2 = [sx + Math.cos(ang - off) * L1, sy + Math.sin(ang - off) * L1];
      [ex, ey] = (e1[0] - sx) * a.side > (e2[0] - sx) * a.side ? e1 : e2;   // 팔꿈치는 바깥으로
    }
    const seg = (x0, y0, x1, y1, w) => {
      PX.line(ctx, x0, y0, x1, y1, TC.line, w + 4);
      PX.line(ctx, x0, y0, x1, y1, TC.lo, w);
      PX.line(ctx, x0, y0, x1, y1, TC.mid, Math.max(2, w - 6));
      const nx = -(y1 - y0), ny = x1 - x0, nl = Math.hypot(nx, ny) || 1;
      PX.line(ctx, x0 - (nx / nl) * (w / 2 - 2), y0 - (ny / nl) * (w / 2 - 2), x1 - (nx / nl) * (w / 2 - 2), y1 - (ny / nl) * (w / 2 - 2), TC.hi, 1);
    };
    seg(sx, sy, ex, ey, 20);
    const fl = Math.hypot(hx - ex, wy - ey) || 1, ux = (hx - ex) / fl, uy = (wy - ey) / fl, sleeve = Math.min(fl, SL);
    const s2x = ex + ux * sleeve, s2y = ey + uy * sleeve;
    if (fl > SL) {   // 피스톤이 늘어난다
      PX.line(ctx, s2x, s2y, hx, wy, TC.line, 11);
      PX.line(ctx, s2x, s2y, hx, wy, '#4e4658', 7);
      PX.line(ctx, s2x, s2y, hx, wy, '#9a96aa', 1);
    }
    seg(ex, ey, s2x, s2y, 17);
    for (const u of [0.3, 0.7]) PX.circle(ctx, ex + ux * sleeve * u, ey + uy * sleeve * u, 6, TC.hi);
    drawGear(ctx, ex, ey, 16, 10, t * (a.busy ? 3 : 0.3 + this.awake) * a.side, ARM_GEAR);
    PX.rect(ctx, ex - 2, ey - 2, 5, 5, this.awake > 0.05 ? '#ff3a2a' : '#7a1a1a');
    PX.circle(ctx, sx, sy, 7, TC.hi);
    PX.circle(ctx, hx, wy, 10, TC.line);
    PX.circle(ctx, hx, wy, 8, TC.lo);
    this.drawHand(ctx, a, hx, hy, open, t);
  }

  // 손 (그림 좌표 × HAND_K로 다시 찍는다 — 픽셀은 1px 그대로)
  drawHand(ctx, a, hx, hy, open, t) {
    hx = Math.round(hx); hy = Math.round(hy);
    const k = TempleLevel.HAND_K, kw = (w) => Math.max(1, Math.round(w * k));
    const R = (dx, dy, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(hx + Math.round(dx * k), hy + Math.round(dy * k), kw(w), kw(h)); };
    const P = (pts, c) => PX.poly(ctx, pts.map(([dx, dy]) => [hx + dx * k, hy + dy * k]), c);
    const C = (dx, dy, r, c) => PX.circle(ctx, hx + dx * k, hy + dy * k, r * k, c);
    if (open) {   // 손바닥을 아래로 편 손 — 바닥을 내려친다 (손끝 = hy + 20 × HAND_K)
      R(-22, -16, 44, 21, TC.line);
      R(-20, -14, 40, 17, TC.mid);
      R(-20, -14, 40, 2, TC.hi);
      R(-20, 0, 40, 3, TC.lo);
      for (let f = 0; f < 4; f++) {
        const fx = -19 + f * 10, fh = f === 0 || f === 3 ? 14 : 18;
        R(fx - 1, 2, 10, fh + 2, TC.line);
        R(fx, 2, 8, fh, TC.mid);
        R(fx, 2, 1, fh, TC.hi);
        R(fx, 8, 8, 1, TC.lo);
        R(fx + 2, 1 + fh, 4, 1, TC.top);
      }
      const th = -a.side;
      P([[th * 20, -10], [th * 30, -4], [th * 28, 4], [th * 20, 0]], TC.line);
      P([[th * 21, -9], [th * 28, -4], [th * 26, 2], [th * 21, -1]], TC.mid);
      R(-12, -11, 24, 1, TC.lo);
      R(-3, -9, 6, 6, TC.line);
      R(-2, -8, 4, 4, '#ff3a2a');
      R(-2, -8, 2, 2, '#ffb0a0');
      return;
    }
    // 쉬는 손: 주먹 + 지물 (법륜 · 요령 · 시무외인 · 연꽃 봉오리)
    R(-9, -7, 18, 15, TC.line);
    R(-8, -6, 16, 13, TC.mid);
    R(-8, -6, 16, 2, TC.hi);
    for (let i = 0; i < 4; i++) R(-7 + i * 4, -1, 1, 6, TC.lo);
    if (a.item === 'wheel') {
      R(-1, -18, 3, 12, TC.lo);
      drawGear(ctx, hx, hy - Math.round(30 * k), Math.round(13 * k), 10, t * (0.3 + this.awake), ARM_GEAR);
      C(0, -30, 3, '#ff3a2a');
    } else if (a.item === 'bell') {
      R(-1, -30, 3, 24, TC.hi);
      R(-5, -34, 11, 3, TC.top);
      R(-5, -38, 2, 5, TC.top); R(4, -38, 2, 5, TC.top); R(-1, -40, 3, 6, TC.top);
      P([[-7, 7], [8, 7], [11, 21], [-10, 21]], TC.line);
      P([[-6, 8], [7, 8], [9, 20], [-8, 20]], TC.hi);
      R(-1, 21, 3, 3, TC.lo);
    } else if (a.item === 'mudra') {
      for (let f = 0; f < 4; f++) { R(-8 + f * 4, -17, 4, 12, TC.line); R(-7 + f * 4, -16, 2, 11, TC.mid); }
      R(-2, -2, 4, 4, '#ff3a2a');
    } else {
      R(-1, -16, 2, 10, '#3a5a2a');
      P([[-8, -16], [0, -34], [8, -16], [0, -12]], TC.line);
      P([[-6, -17], [0, -31], [6, -17], [0, -14]], '#c8806a');
      PX.line(ctx, hx, hy - Math.round(30 * k), hx, hy - Math.round(16 * k), '#e8a890', 1);
      R(-1, -33, 2, 3, '#ff5a4a');
    }
  }

  drawPropLights(ctx, camX, t, vis) {
    const G = ASSETS.glow, cx = this.D.statue.x, gy = this.groundY;
    for (const l of this.lotusLights) {
      if (!vis(l.x)) continue;
      ctx.globalAlpha = 0.2 + Math.sin(t * 2 + l.x) * 0.04;
      ctx.drawImage(G.orange, l.x - 18, l.y - 18, 36, 36);
    }
    if (!vis(cx)) return;
    for (const cd of this.candles) {
      ctx.globalAlpha = 0.34 + Math.sin(t * 13 + cd.x) * 0.05;
      ctx.drawImage(G.orange, cd.x - 18, gy - 66 - cd.h, 36, 36);
    }
    const K = TempleLevel.STATUE_K, Y = (dy) => gy - dy * K;
    ctx.globalAlpha = 0.14;
    ctx.drawImage(G.orange, cx - 138, Y(260) - 125, 276, 250);   // 천장 빛이 닿은 얼굴 · 가슴
    const heat = 0.3 + 0.35 * this.awake + 0.2 * this.rage;
    ctx.globalAlpha = heat * (0.8 + 0.2 * Math.sin(t * 7));
    ctx.drawImage(this.rage > 0.5 ? G.red : G.orange, cx - 22 * K - 50, Y(200) - 50, 100, 100);
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 2.4) + this.awakePulse * 0.6;
    ctx.drawImage(G.red, cx - 27, Y(308) - 27, 54, 54);
    if (this.awake > 0.02) {
      ctx.globalAlpha = 0.55 * this.awake;
      for (const s of [-1, 1]) ctx.drawImage(this.rage > 0.5 ? G.red : G.orange, cx + s * 15 * K - 20, Y(291) - 20, 40, 40);
    }
    if (this.awakePulse > 0.01) {
      ctx.globalAlpha = this.awakePulse * 0.5;
      ctx.drawImage(G.orange, cx - 200, Y(260) - 200, 400, 400);
    }
  }

  // 빛 속 먼지 · 불단 향 연기 · 불상 어깨 굴뚝의 김 · 기계 승려상의 숨
  ambient(dt, G) {
    const cx = this.D.statue.x, gy = this.groundY;
    if (this.awakePulse > 0) this.awakePulse = Math.max(0, this.awakePulse - dt * 0.8);
    if (Math.random() < dt * 5) {
      G.fx.add({
        type: 'mote', x: G.cam.x + U.rand(0, CFG.VIEW_W), y: U.rand(60, 420),
        vx: U.rand(3, 10), vy: U.rand(-4, 2), life: U.rand(4, 7), drag: 0,
        c: U.pick(['#ffe2a8', '#fff0d0', '#ffd08a']), f: U.rand(2, 5), ph: U.rand(0, TAU),
      });
    }
    if (Math.abs(cx - G.cam.x - CFG.VIEW_W / 2) > 700) return;
    if (Math.random() < dt * 3) G.fx.steam(cx + U.rand(-3, 3), gy - 56, 1, { ang: -Math.PI / 2, smin: 6, smax: 16, c: '#cfc0b8', a: 0.22, r0: 2, r1: 6, lmin: 1.6, lmax: 2.4, rise: 14, drag: 0.6 });
    if (Math.random() < dt * (0.6 + this.awake * 4)) {
      const s = U.pick([-1, 1]);
      G.fx.steam(cx + s * 118 * TempleLevel.STATUE_K, gy - 336 * TempleLevel.STATUE_K, 1, { ang: -Math.PI / 2 + U.rand(-0.3, 0.3), smin: 20, smax: 50, c: '#bcaebe', a: 0.3 + this.awake * 0.2, r0: 3, r1: 12, lmin: 1.0, lmax: 1.8, rise: 20, drag: 0.8 });
    }
    if (Math.random() < dt * 0.8) {
      const [mx, f] = U.pick(this.D.monks);
      G.fx.steam(mx - f * 16, gy - 54, 1, { ang: -Math.PI / 2, smin: 6, smax: 16, c: '#b8a8b8', a: 0.25, r0: 2, r1: 5, lmin: 0.8, lmax: 1.3, rise: 10 });
    }
  }
}

TempleLevel.STATUE_K = 1.25;   // 천수불 크기 배율 (머리가 천장 들보 바로 아래까지 닿는다)
TempleLevel.GATE_HALF = 22;    // 금강문 가운데에서 결투장 쪽 면까지 (닫히면 벽이 여기로 좁혀진다)
TempleLevel.HAND_K = 1.7;      // 천수불 손 크기 배율 (예전 손 대비)
TempleLevel.HAND_HALF = 46;    // 내려친 손의 판정 반폭 (손바닥 + 엄지)

MAPS.push({
  id: 'temple', Level: TempleLevel, Mode: BossMode,
  name: '기화궁 원당', sub: '천수 불전', clear: '말라카이 입적',
  tag: '보스전 · 침묵의 고행자 · 고요의 결계', accent: '#e0b860', vignette: '12,6,3',
  width: 1600,
  groundY: 456,
  wallL: 72, wallR: 72,
  // 양옆 위층 회랑 (충격파 · 장타를 피해 오를 수 있다. 염주 탄은 위로도 날아온다)
  walkways: [
    { x1: 110, x2: 330, y: 296 },
    { x1: 1270, x2: 1490, y: 296 },
  ],
  crates: [],
  // 향로 (점화 가능): 결투장 안 불단 양옆 둘 · 문 밖 회랑 위 둘
  torches: [{ x: 532, y: 456 }, { x: 1068, y: 456 }, { x: 220, y: 296 }, { x: 1380, y: 296 }],
  statue: { x: 800 },
  bossX: 800,                 // 말라카이가 명상하는 자리 (불단 앞)
  arena: [380, 1220],         // 금강문 두 짝의 가운데 — 닫히면 결투장 안쪽은 402 ~ 1198 (796px, 카메라 한 화면에 양쪽 문이 다 보인다)
  introX: 450,                // 문 안으로 들어서 여기를 넘으면 문이 닫히고 보스전이 시작된다
  handRange: [440, 1160],     // 천수불의 손이 내려칠 수 있는 곳 (결투장 안)
  monks: [[440, 1], [488, 1], [1112, -1], [1160, -1]],
  vents: [330, 1270],
  spawns: [],
  checkpoints: [180],
  hints: [],
  // 입구 · 출구 문 (js/flow.js StageDoor): 원당 양 끝 궁궐 문의 문짝 자리. 출구는 말라카이가 쓰러진 뒤 열린다 (BossMode)
  doors: {
    entry: { x1: 10, x2: 62, h: 280, y: 456, dir: 1 },
    exit: { x1: 1538, x2: 1590, h: 280, y: 456, dir: 1 },
  },
});
