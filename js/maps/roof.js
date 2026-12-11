'use strict';
// ─────────────────────────────────────────────────────────────
// 맵 6 — 기화궁 지붕 · 달밤 용마루
// 보름달이 뜬 밤, 궁궐 기와지붕 위. 앞줄 지붕의 용마루(흰 양성바름)가 바닥이고, 지붕과 지붕 사이 골목 틈(pits)은
// 디딜 곳이 없어 떨어지면 처음 지붕부터 다시 시작한다 (CFG.FALL_RESPAWN). 뒤의 높은 전각 · 2층 누각 · 종루의
// 용마루와 누각의 아래 지붕이 위층 길이다.
// 기와는 앞에서 본 모습 (참고 사진): 수키와 골 · 암키와 골 · 처마 끝 수막새와 암막새 · 단청 칠한 부연과 서까래.
// 추녀마루에는 잡상, 용마루 끝에는 취두, 처마 끝에는 풍경.
// 스팀펑크: 전돌 굴뚝(구리 띠와 밸브 · 가로막는 덩어리), 큰 마당 틈의 증기관 받침, 신호 철탑, 매 횃대(충전 보일러),
// 먼 하늘의 증기 비행선과 기화궁 증기탑. 하늘을 나는 기계 해동청은 js/flyer.js
// ─────────────────────────────────────────────────────────────
const RC = {
  tileDeep: '#15161e', tileDk: '#23252f', tile: '#363947', tileMid: '#444858', tileHi: '#5a5f72', tileMoon: '#8088a8',
  ridgeW: '#bdb8b4', ridgeWHi: '#e2ddd6', ridgeWDk: '#7e7a7e',
  under: '#150e12', wood: '#3a2420', woodDk: '#1e1210',
  dan: '#2c6e60', danHi: '#5aa890', danRed: '#a83432', danWhite: '#e0d8c8', danBlue: '#2c4a84',
  // 처마 밑 단청: 밤 그늘 속이라 낮은 채도로 (밝으면 전구처럼 보인다)
  eDan: '#1f4a42', eDanHi: '#3a6a5c', eDanRed: '#6a2422', eDanWhite: '#8a8478', eDanBlue: '#1e3058',
  tileSoft: '#2c2f3b',
  lac: '#6e1c1a', lacHi: '#9a2e28', lacDk: '#3e0e0e',
  brass: '#b8893a', brassHi: '#e0b860', brassDk: '#6e5022',
  copper: '#9a5a36', copperHi: '#d08a5a', copperDk: '#5a2e1c',
  iron: '#2a2632', ironHi: '#4a4456', ironDk: '#141018',
  brick: '#5e3230', brickHi: '#7e4a40', brickDk: '#3a1c1c', mortar: '#8a7a74',
  win: ['#9a6a38', '#c08a46', '#e0b064'],
  bronze: '#6a4a2a', bronzeHi: '#a07a44', bronzeDk: '#3a2614',
};
const ROOF_SKY = ['#04031a', '#06051e', '#080722', '#0b0927', '#0e0c2c', '#120f32', '#161238', '#1b163e', '#211a44', '#271f4a', '#2e244f', '#362a54'];

// 봉화 화로 (점화 가능): 세 발 쇠 받침 위의 쇠 바구니
class SignalBrazier extends Torch {
  draw(ctx) {
    const x = Math.round(this.x), y = Math.round(this.y);
    PX.line(ctx, x - 12, y - 1, x - 4, y - 30, RC.iron, 2);
    PX.line(ctx, x + 12, y - 1, x + 4, y - 30, RC.iron, 2);
    PX.line(ctx, x, y - 1, x, y - 30, RC.ironDk, 2);
    PX.rect(ctx, x - 6, y - 32, 12, 3, RC.brassDk);
    PX.rect(ctx, x - 2, y - 50, 4, 20, RC.iron);
    PX.rect(ctx, x - 2, y - 50, 1, 20, RC.ironHi);
    PX.poly(ctx, [[x - 12, y - 62], [x + 12, y - 62], [x + 7, y - 50], [x - 7, y - 50]], RC.ironDk);
    for (let i = -9; i <= 9; i += 4) PX.line(ctx, x + i, y - 61, x + Math.round(i * 0.6), y - 51, RC.ironHi, 1);
    PX.rect(ctx, x - 13, y - 63, 26, 2, RC.brass);
    PX.rect(ctx, x - 13, y - 63, 26, 1, RC.brassHi);
    PX.rect(ctx, x - 8, y - 56, 16, 1, RC.brassDk);
    if (this.lit) this.drawFlame(ctx, x, y - 62);
    else {
      const f = Math.sin(this.t * 9) > 0;
      PX.rect(ctx, x - 9, y - 64, 18, 2, '#5a2418');
      PX.rect(ctx, x - 6 + (f ? 2 : 0), y - 64, 2, 1, '#e0602a');
      PX.rect(ctx, x + 3 - (f ? 1 : 0), y - 64, 2, 1, '#ff8a3a');
    }
  }
}

class RoofLevel extends Level {
  build() {
    const D = this.D;
    this.ventColor = '#c0b8d8';
    this.torches = D.torches.map((t) => new SignalBrazier(t.x, t.y));
    this.moon = { x: 712, y: 112, r: 42 };
    this.windows = [];       // 불 켜진 창호 (빛)
    this.chimes = [];        // 처마 끝 풍경
    this.lamps = [];         // 붉은 신호등 (깜빡임)
    this.pitGlows = [];      // 골목 바닥의 등불빛
    this.sky = this.buildSky();
    this.clouds = this.buildClouds();
    this.far = this.buildFar();
    this.mid = this.buildMid();
    this.haze = this.buildHaze();
    this.world = this.buildWorld();
  }

  // 앞줄 지붕 = 골목 틈 사이 구간들
  segments() {
    const out = [];
    let a = 0;
    for (const p of [...this.pits].sort((u, v) => u.x1 - v.x1)) { out.push([a, p.x1]); a = p.x2; }
    out.push([a, this.width]);
    return out;
  }

  // ── 하늘 ───────────────────────────────────────────────
  buildSky() {
    const [c, x] = U.makeCanvas(960, 540);
    ditherGradient(x, 960, 540, ROOF_SKY, 1.05);
    const r = U.rng(616), { x: mx, y: my, r: mr } = this.moon;
    this.twinkles = [];
    for (let i = 0; i < 150; i++) {
      const sx = Math.round(r() * 960), sy = Math.round(r() * r() * 340);
      if (Math.hypot(sx - mx, sy - my) < mr + 40) continue;
      const warm = r() < 0.2;
      x.fillStyle = warm ? `rgba(255,226,200,${0.2 + r() * 0.45})` : `rgba(200,215,255,${0.18 + r() * 0.5})`;
      x.fillRect(sx, sy, 1, 1);
      if (r() < 0.05) { x.fillRect(sx - 1, sy, 3, 1); x.fillRect(sx, sy - 1, 1, 3); }
      if (r() < 0.12) this.twinkles.push({ x: sx, y: sy, ph: r() * TAU, sp: r.range(1.5, 3.5) });
    }
    // 달무리 · 달빛 번짐
    let g = x.createRadialGradient(mx, my, mr, mx, my, 280);
    g.addColorStop(0, 'rgba(214,208,255,0.28)');
    g.addColorStop(0.3, 'rgba(170,160,235,0.1)');
    g.addColorStop(1, 'rgba(170,160,235,0)');
    x.fillStyle = g; x.fillRect(mx - 290, my - 290, 580, 580);
    x.globalAlpha = 0.07;
    PX.ring(x, mx, my, Math.round(mr * 2.5), '#d8d0ff', 2);
    x.globalAlpha = 1;
    // 보름달: 가장자리가 살짝 어둡고, 바다(어두운 무늬)와 작은 구덩이
    PX.circle(x, mx, my, mr, '#cfc7b6');
    x.save();
    x.beginPath(); x.arc(mx + 0.5, my + 0.5, mr + 0.5, 0, TAU); x.clip();
    PX.circle(x, mx - 2, my - 2, mr - 3, '#e2dccb');
    PX.circle(x, mx - 5, my - 5, mr - 9, '#efe9da');
    for (const [dx, dy, rr, col] of [[-13, -9, 10, '#cdc8be'], [-4, -16, 6, '#d2cdc3'], [7, -3, 9, '#c8c3ba'], [12, 10, 7, '#cdc8be'],
      [-9, 11, 6, '#d0cbc1'], [16, -15, 4, '#d2cdc3'], [-20, 2, 4, '#d4cfc5'], [2, 6, 4, '#c4bfb6']]) PX.circle(x, mx + dx, my + dy, rr, col);
    for (const [dx, dy, rr] of [[-19, 15, 3], [21, 3, 2], [3, 20, 2], [-27, -8, 2], [10, -25, 2], [24, 17, 2]]) {
      PX.ring(x, mx + dx, my + dy, rr, '#b8b2a8', 1);
      PX.rect(x, mx + dx - 1, my + dy - rr, 2, 1, '#f6f0e2');
    }
    x.restore();
    return c;
  }

  // 달 앞을 지나는 가는 구름띠 (반투명으로 그린다)
  buildClouds() {
    const W = 1920;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(66);
    const banks = [
      { y: 48, n: 4, h: 6, cols: ['#110e2a', '#1a1636', '#2c2650'] },
      { y: 122, n: 4, h: 10, cols: ['#15122e', '#211c40', '#4a4272'] },
      { y: 196, n: 5, h: 8, cols: ['#161330', '#1f1a3a', '#342e56'] },
      { y: 262, n: 6, h: 10, cols: ['#191536', '#221d40', '#3a3460'] },
    ];
    for (const b of banks) {
      for (let i = 0; i < b.n; i++) {
        const cx = r() * W, span = r.range(260, 520), cy = b.y + r.range(-10, 10), p1 = r() * 10, p2 = r() * 10;
        for (let dx = Math.round(-span / 2); dx < span / 2; dx++) {
          const u = (dx + span / 2) / span;
          const th = b.h * Math.pow(Math.sin(u * Math.PI), 0.7) * (1 + 0.35 * Math.sin(dx * 0.04 + p1) + 0.2 * Math.sin(dx * 0.12 + p2));
          if (th < 1) continue;
          const top = Math.round(cy - th * 0.7), bot = Math.round(cy + th * 0.35);
          for (const o of [-W, 0, W]) {
            const px = Math.round(cx + dx + o);
            if (px < 0 || px >= W) continue;
            x.fillStyle = b.cols[0]; x.fillRect(px, top + 1, 1, bot - top + 1);
            x.fillStyle = b.cols[1]; x.fillRect(px, top, 1, Math.max(1, Math.round((bot - top) * 0.55)));
            x.fillStyle = b.cols[2]; x.fillRect(px, top, 1, 1);   // 달빛 받은 윗가장자리
          }
        }
      }
    }
    return c;
  }

  // 먼 산(북악 · 인왕풍 능선)과 봉수대, 도성 불빛, 기화궁 증기탑
  buildFar() {
    const W = 2400;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(9090);
    this.farPlumes = [];
    this.beacons = [];
    this.towerLamps = [];
    const base = 392;
    GardenLevel.prototype.ridge.call(this, x, W, base - 40, 1.2, 41, '#100d26', '#1c1838');
    const tops = GardenLevel.prototype.ridge.call(this, x, W, base - 8, 1.0, 57, '#0b091e', '#262046');
    // 봉수대: 가장 높은 봉우리 둘에 다섯 개씩
    for (const [a, b] of [[200, 900], [1400, 2100]]) {
      let px = a, best = 1e9;
      for (let i = a; i < b; i++) if (tops[i] < best) { best = tops[i]; px = i; }
      for (let k = -2; k <= 2; k++) {
        const bx = px + k * 7, by = tops[U.clamp(bx, 0, W - 1)];
        PX.rect(x, bx - 2, by - 4, 5, 4, '#1c1630');
        this.beacons.push({ x: bx, y: by - 5, ph: r() * TAU });
      }
    }
    // 도성 지붕과 불빛
    for (let xx = 0; xx < W;) {
      const w = r.range(18, 46), h = r.range(4, 10), cx = xx + w / 2;
      PX.rect(x, xx, base - h + 4, w, h + 20, '#0a0818');
      roofPoly(x, cx, base - h + 4, w + 8, r.range(5, 8), '#0d0b1e', '#1c1834');
      if (r() < 0.55) PX.rect(x, xx + r.int(3, Math.max(4, w - 6)), base - h + 7, 2, 2, r.pick(['#8a5a30', '#b07a3a', '#d09a4c']));
      xx += w + r.range(2, 14);
    }
    // 기화궁 증기탑: 톱니 테를 두른 쇠탑 · 꼭대기 붉은 등
    for (const tx of [520, 1660]) {
      const h = r.range(150, 190), w = 16;
      PX.rect(x, tx - w / 2, base - h, w, h, '#120f22');
      PX.rect(x, tx - w / 2, base - h, 2, h, '#221d3a');
      for (let y = base - h + 20; y < base; y += 26) PX.rect(x, tx - w / 2 - 2, y, w + 4, 3, '#1a1630');
      drawGear(x, tx, base - h + 30, 13, 12, 0.3, ['#1a1630', '#2c2650', '#0c0a1a']);
      PX.rect(x, tx - 3, base - h - 18, 6, 18, '#120f22');
      this.towerLamps.push({ x: tx, y: base - h - 20 });
      this.farPlumes.push({ x: tx, y: base - h - 18, s: 0.9 });
    }
    PX.rect(x, 0, base + 4, W, 540 - base, '#09071a');
    return c;
  }

  // 아래로 펼쳐진 궁궐 지붕들 (달빛 받은 용마루 · 마당 등불)
  buildMid() {
    const W = 2400;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(1212);
    this.midPlumes = [];
    const rows = [
      { y: 404, body: '#100e24', roof: '#16142e', hi: '#34325c', ridge: '#55527e', scale: 0.7 },
      { y: 436, body: '#0e0c20', roof: '#141228', hi: '#2c2a50', ridge: '#4a4874', scale: 1 },
    ];
    for (const row of rows) {
      for (let xx = r.range(-40, 0); xx < W;) {
        const w = r.range(90, 190) * row.scale, h = r.range(16, 28) * row.scale, cx = xx + w / 2, by = row.y + r.range(-4, 4);
        PX.rect(x, xx, by - h, w, 540 - by + h, row.body);
        for (let k = xx + 6; k < xx + w - 8; k += 12) if (r() < 0.4) PX.rect(x, k, by - h + 6, 4, 5, r.pick(RC.win));
        roofPoly(x, cx, by - h, w + 26 * row.scale, r.range(16, 24) * row.scale, row.roof, row.hi);
        PX.rect(x, cx - w * 0.3, by - h - r.range(16, 24) * row.scale - 1, w * 0.6, 1, row.ridge);
        if (r() < 0.25) {   // 증기 굴뚝
          const sx = xx + r.range(10, w - 10), sh = r.range(26, 50) * row.scale;
          PX.rect(x, sx - 3, by - h - sh, 6, sh, '#1a1630');
          PX.rect(x, sx - 4, by - h - sh - 3, 8, 3, '#2a2448');
          this.midPlumes.push({ x: sx, y: by - h - sh - 3, s: 0.6 * row.scale + 0.2 });
        }
        xx += w + r.range(10, 50) * row.scale;
      }
      // 마당 등불: 지붕 사이로 따뜻한 빛 점
      for (let i = 0; i < 26; i++) {
        const lx = r() * W, ly = row.y + r.range(6, 22);
        const g = x.createRadialGradient(lx, ly, 0, lx, ly, 14);
        g.addColorStop(0, 'rgba(255,170,90,0.28)'); g.addColorStop(1, 'rgba(255,170,90,0)');
        x.fillStyle = g; x.fillRect(lx - 14, ly - 14, 28, 28);
        PX.rect(x, lx, ly, 2, 2, '#e0a060');
      }
    }
    return c;
  }

  buildHaze() {
    const [c, x] = U.makeCanvas(4, 540);
    const g = x.createLinearGradient(0, 0, 0, 540);
    g.addColorStop(0, 'rgba(120,110,190,0)');
    g.addColorStop(0.62, 'rgba(120,110,190,0.03)');
    g.addColorStop(0.74, 'rgba(150,138,210,0.14)');
    g.addColorStop(0.84, 'rgba(110,100,170,0.08)');
    g.addColorStop(1, 'rgba(20,16,40,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 540);
    return c;
  }

  // ── 월드 정적 레이어 ───────────────────────────────────
  buildWorld() {
    const W = this.width, gy = this.groundY, D = this.D;
    const [c, x] = U.makeCanvas(W, 540);
    for (const m of D.masts || []) this.drawMast(x, m);
    for (const h of D.halls) this.drawHall(x, h);
    for (const p of this.pits) this.drawPit(x, p);
    for (const m of D.masts || []) if (this.overPit(m.x)) this.drawMast(x, m, true);   // 골목에서 솟은 철탑의 아랫도리
    for (const [a, b] of this.segments()) this.drawRoof(x, a, b, gy, 78, { ext: 38, rise: 18, endL: a > 0, endR: b < W, front: true });
    for (const s of this.solids) this.drawChimney(x, s);
    for (const w of D.walkways) if (w.pipe) this.drawPipeStand(x, w);
    for (const p of D.perches || []) this.drawPerch(x, p.x, p.y);
    this.drawEnd(x, 0, 1);
    this.drawEnd(x, W - D.wallR, -1);
    return c;
  }

  // 기와지붕 앞모습. 용마루(ry)는 x1~x2, 처마는 양끝에서 ext만큼 더 나가며 모서리가 들린다(rise).
  // o.ridge false면 용마루 대신 벽에 붙는 얇은 덮개 (누각 아래 지붕). o.endL/endR false면 그쪽 끝은 잘라 그린다
  drawRoof(x, x1, x2, ry, d, o = {}) {
    const ext = o.ext ?? 30, rise = o.rise ?? 14, endL = o.endL !== false, endR = o.endR !== false, ridge = o.ridge !== false;
    const ex1 = endL ? x1 - ext : x1, ex2 = endR ? x2 + ext : x2;
    const top0 = ry + (ridge ? 13 : 6);
    const eave = (px) => {
      const de = Math.min(endL ? px - ex1 : 1e9, endR ? ex2 - px : 1e9);
      const k = U.clamp(1 - de / 170, 0, 1);
      return Math.round(ry + d - rise * k * k);
    };
    const eL = eave(ex1), eR = eave(ex2 - 1);
    const hip = (px) => (px < x1 ? top0 + ((x1 - px) / ext) * (eL - 5 - top0) : px > x2 ? top0 + ((px - x2) / ext) * (eR - 5 - top0) : top0);
    const courses = [];
    for (let y = top0 + 2; y < ry + d - 2;) { courses.push(Math.round(y)); y += 3.5 + (5 * (y - ry)) / d; }
    // 기와 한 골 = 12px: 수키와 7px (둥근 등 · 오른쪽 위 달빛) + 암키와 고랑 5px
    const P = 12, SUW = 7;
    const SU = [
      [RC.tileDeep, RC.tileDk, RC.tile, RC.tileMid, RC.tileHi, RC.tileMid, RC.tileDk],
      [RC.tileDeep, RC.tileDk, RC.tileDk, RC.tile, RC.tileMid, RC.tile, RC.tileDk],   // 조금 어두운 골
      [RC.tileDeep, RC.tile, RC.tileMid, RC.tileHi, RC.tileMoon, RC.tileMid, RC.tileDk],   // 달빛을 더 받는 골
    ];
    const SUJ = { [RC.tile]: RC.tileDk, [RC.tileMid]: RC.tile, [RC.tileHi]: RC.tileMid, [RC.tileMoon]: RC.tileHi, [RC.tileDk]: RC.tileDeep };
    const colOf = (px) => { const n = Math.floor((px - x1) / P); const v = Math.sin(n * 12.9898 + x1 * 0.37) * 43758.5453; const r = v - Math.floor(v); return r < 0.2 ? 1 : r > 0.86 ? 2 : 0; };
    const kOf = (px) => (((px - x1) % P) + P) % P;
    // 처마 밑 그늘 · 부연 · 서까래 · 단청 창방 (기와 뒤)
    for (let px = Math.floor(ex1); px < Math.ceil(ex2); px++) {
      const ey = eave(px);
      x.fillStyle = RC.under; x.fillRect(px, ey, 1, 18);
      x.fillStyle = RC.eDan; x.fillRect(px, ey + 18, 1, 6);
      x.fillStyle = RC.woodDk; x.fillRect(px, ey + 24, 1, 2);
      if (o.front) { x.fillStyle = '#0c0810'; x.fillRect(px, ey + 26, 1, 540 - ey - 26); }   // 앞줄 지붕 아래 몸채 (그늘)
    }
    for (let px = Math.floor(ex1); px < Math.ceil(ex2); px++) {
      const k = kOf(px), ey = eave(px);
      if (k === 3) {   // 부연 (네모 서까래 끝)
        PX.rect(x, px - 2, ey + 5, 4, 4, RC.eDan);
        PX.rect(x, px - 1, ey + 6, 2, 2, RC.eDanWhite);
        PX.rect(x, px - 2, ey + 5, 4, 1, RC.eDanHi);
      } else if (k === 9) {   // 서까래 (둥근 끝): 녹색 테 · 흰 테 · 붉은 점
        PX.circle(x, px, ey + 12, 2, RC.eDan);
        PX.rect(x, px - 1, ey + 11, 3, 3, RC.eDanWhite);
        PX.rect(x, px, ey + 12, 1, 1, RC.eDanRed);
      }
      if ((px - x1) % 48 === 0) { PX.rect(x, px, ey + 19, 6, 4, RC.eDanBlue); PX.rect(x, px + 6, ey + 19, 3, 4, RC.eDanRed); PX.rect(x, px + 9, ey + 20, 6, 2, RC.eDanWhite); }
    }
    // 기와골
    for (let px = Math.floor(ex1); px < Math.ceil(ex2); px++) {
      const top = Math.round(hip(px)), bot = eave(px);
      if (bot <= top) continue;
      const k = kOf(px);
      if (k < SUW) {
        const c0 = SU[colOf(px)][k];
        x.fillStyle = c0; x.fillRect(px, top, 1, bot - top);
        // 수키와 이음매: 세 줄마다, 가운데 세 픽셀만 한 단계 어둡게
        if (k >= 2 && k <= 4) {
          x.fillStyle = SUJ[c0] || RC.tileDk;
          for (let i = 2; i < courses.length; i += 3) if (courses[i] > top + 1 && courses[i] < bot - 2) x.fillRect(px, courses[i], 1, 1);
        }
      } else {
        const edge = k === SUW || k === P - 1;
        x.fillStyle = edge ? RC.tileDeep : RC.tileDk; x.fillRect(px, top, 1, bot - top);
        if (edge) continue;
        // 암키와 겹침: 고랑 가운데에만 옅은 턱
        for (const cy of courses) {
          if (cy <= top || cy >= bot - 1) continue;
          x.fillStyle = RC.tileSoft; x.fillRect(px, cy, 1, 1);
          x.fillStyle = RC.tileDeep; x.fillRect(px, cy + 1, 1, 1);
        }
      }
    }
    // 처마 끝: 수막새(둥근 막새 · 壽 무늬 자리) · 암막새(초승달꼴)
    for (let px = Math.floor(ex1); px < Math.ceil(ex2); px++) {
      const k = kOf(px), ey = eave(px);
      if (k === 3) {
        PX.circle(x, px, ey, 4, RC.tileDk);
        PX.circle(x, px, ey, 3, RC.tileMid);
        PX.rect(x, px - 1, ey - 4, 3, 1, RC.tileMoon);
        PX.rect(x, px + 3, ey - 2, 1, 3, RC.tileHi);
        PX.circle(x, px, ey, 2, RC.tileDk);
        PX.rect(x, px - 1, ey, 3, 1, RC.tile);   // 壽 무늬 자리
        PX.rect(x, px, ey - 1, 1, 3, RC.tile);
      } else if (k === 9) {
        PX.poly(x, [[px - 3, ey + 1], [px + 4, ey + 1], [px + 3, ey + 4], [px - 2, ey + 4]], RC.tileDk);
        PX.rect(x, px - 2, ey + 4, 5, 1, RC.tile);
      }
    }
    if (ridge) {
      // 용마루: 달빛 받은 수키와 덮개 · 흰 양성바름 · 아래 그늘 (위층 길 · 바닥이 되는 흰 띠)
      const a = Math.round(x1 - (endL ? 3 : 0)), w = Math.round(x2 + (endR ? 3 : 0)) - a;
      PX.rect(x, a, ry - 1, w, 1, RC.tileMoon);
      PX.rect(x, a, ry, w, 1, RC.tileHi);
      PX.rect(x, a, ry + 1, w, 2, RC.tileMid);
      PX.rect(x, a, ry + 3, w, 1, RC.tileDk);
      for (let i = a + 5; i < a + w; i += 12) PX.rect(x, i, ry, 1, 3, RC.tileDk);
      PX.rect(x, a, ry + 4, w, 7, RC.ridgeW);
      PX.rect(x, a, ry + 4, w, 1, RC.ridgeWHi);
      PX.rect(x, a, ry + 9, w, 2, RC.ridgeWDk);
      PX.rect(x, a, ry + 11, w, 2, RC.tileDeep);
    } else {
      // 누각 아래 지붕: 위층 벽에 붙는 얇은 덮개와 흰 띠
      PX.rect(x, x1, ry - 1, x2 - x1, 1, RC.tileMoon);
      PX.rect(x, x1, ry, x2 - x1, 2, RC.tileMid);
      PX.rect(x, x1, ry + 2, x2 - x1, 3, RC.ridgeW);
      PX.rect(x, x1, ry + 2, x2 - x1, 1, RC.ridgeWHi);
      PX.rect(x, x1, ry + 5, x2 - x1, 1, RC.tileDeep);
    }
    // 추녀마루 · 잡상 · 토수 · 취두 · 풍경
    const end = (sx, cx, ey, dir) => {
      const sy = ridge ? ry + 3 : ry + 2;
      PX.line(x, sx, sy + 6, cx, ey - 2, RC.ridgeW, 4);
      PX.line(x, sx, sy + 3, cx, ey - 5, RC.tileMid, 3);
      PX.line(x, sx, sy + 2, cx, ey - 6, RC.tileMoon, 1);
      const n = Math.max(2, Math.min(4, Math.round((ey - sy) / 18)));
      for (let i = 0; i < n; i++) {
        const u = 0.22 + i * (0.6 / n), px = U.lerp(sx, cx, u), py = U.lerp(sy + 2, ey - 6, u);
        this.drawJapsang(x, px, py, Math.max(4, 7 - i), dir);
      }
      PX.rect(x, cx - 2, ey - 6, 5, 4, RC.tileDk);
      PX.rect(x, cx - 2, ey - 6, 5, 1, RC.tileMoon);
      PX.rect(x, cx + dir * 3, ey - 5, 1, 2, RC.tileDk);
      if (ridge) this.drawChwidu(x, sx, ry, dir);
      this.chimes.push({ x: cx + dir * 2, y: ey - 1 });
    };
    if (endL) end(x1, ex1 + 3, eL, -1);
    if (endR) end(x2, ex2 - 3, eR, 1);
  }

  // 잡상: 추녀마루 위에 앉은 작은 토우 (몸통 · 머리 · 달빛 테)
  drawJapsang(x, px, py, h, dir) {
    px = Math.round(px); py = Math.round(py);
    PX.rect(x, px - 2, py - h, 4, h, RC.tileDk);
    PX.rect(x, px - 3, py - 2, 6, 2, RC.tileDk);
    PX.circle(x, px + dir, py - h - 1, 2, RC.tileDk);
    PX.rect(x, px + 1, py - h + 1, 1, h - 2, RC.tileHi);
    PX.rect(x, px + 1 + dir, py - h - 2, 1, 1, RC.tileMoon);
  }

  // 취두: 용마루 끝의 큰 장식 기와 (바깥을 보는 머리)
  drawChwidu(x, px, ry, dir) {
    PX.rect(x, px - 4, ry - 13, 8, 16, RC.tileDeep);
    PX.rect(x, px - 3, ry - 12, 6, 14, RC.tileMid);
    PX.poly(x, [[px + dir * 3, ry - 14], [px + dir * 9, ry - 18], [px + dir * 9, ry - 11], [px + dir * 4, ry - 7]], RC.tileDk);
    PX.rect(x, px + (dir > 0 ? 2 : -3), ry - 12, 1, 13, RC.tileMoon);
    PX.rect(x, px + dir * 6 - (dir < 0 ? 1 : 0), ry - 14, 2, 1, RC.tileMoon);
    PX.rect(x, px + dir * 2 - (dir < 0 ? 1 : 0), ry - 9, 2, 2, RC.ridgeWHi);
    PX.rect(x, px - 4, ry - 15, 8, 2, RC.tileDk);
    PX.rect(x, px - 2, ry - 18, 4, 3, RC.tileMid);
  }

  // 뒤 전각 · 누각 · 종루 (위층 길): 몸채(기둥 · 창호) 위에 지붕
  drawHall(x, h) {
    const gy = this.groundY;
    // 몸채는 처마 들린 모서리 밑까지 채우고(top), 창호는 단청 창방 아래(처마 + 26)부터 낸다
    if (h.lower) {
      const lo = h.lower;
      this.drawBody(x, lo.x1 - 14, lo.x2 + 14, lo.y + 42 - 12, gy + 12, 'hall', lo.y + 42 + 26);
      this.drawRoof(x, lo.x1, lo.x2, lo.y, 42, { ext: 30, rise: 12, ridge: false });
      this.drawBody(x, h.x1 + 8, h.x2 - 8, h.y + 48 - 14, lo.y, 'upper', h.y + 48 + 26);
      this.drawRoof(x, h.x1, h.x2, h.y, 48, { ext: 32, rise: 14 });
      for (let lx = lo.x1 + 40; lx < lo.x2 - 30; lx += 120) drawChungsa(x, lx, lo.y + 68, 4, this.hangLanterns);
    } else {
      this.drawBody(x, h.x1 - 10, h.x2 + 10, h.y + 56 - 14, gy + 12, h.bell ? 'bell' : 'hall', h.y + 56 + 26);
      this.drawRoof(x, h.x1, h.x2, h.y, 56, { ext: 32, rise: 14 });
      if (!h.bell) for (let lx = h.x1 + 50; lx < h.x2 - 30; lx += 130) drawChungsa(x, lx, h.y + 82, 4, this.hangLanterns);
    }
  }

  // 몸채: 단청 창방 아래 붉은 기둥과 불 켜진 창호 (종루는 트인 누마루와 큰 종)
  drawBody(x, a, b, top, bot, kind, winTop = top + 4) {
    const r = U.rng(a * 7 + top);
    PX.rect(x, a, top, b - a, bot - top, kind === 'bell' ? '#0b0812' : '#1a1218');
    const n = Math.max(2, Math.round((b - a) / 62));
    const cols = [];
    for (let i = 0; i <= n; i++) cols.push(Math.round(a + 6 + ((b - a - 12) * i) / n));
    if (kind !== 'bell') {
      for (let i = 0; i < n; i++) {
        const wx = cols[i] + 5, ww = cols[i + 1] - cols[i] - 10, wy = winTop + 2, wh = Math.min(bot - wy - 6, kind === 'upper' ? 22 : 30);
        if (ww < 8 || wh < 8) continue;
        const lit = r() < 0.75;
        PX.rect(x, wx, wy, ww, wh, lit ? r.pick(RC.win) : '#241820');
        for (let gx = wx + 4; gx < wx + ww - 1; gx += 5) PX.rect(x, gx, wy, 1, wh, lit ? '#4a2a1a' : '#160e12');
        for (let gyy = wy + 5; gyy < wy + wh - 1; gyy += 6) PX.rect(x, wx, gyy, ww, 1, lit ? '#4a2a1a' : '#160e12');
        PX.rect(x, wx - 1, wy - 1, ww + 2, 1, RC.woodDk);
        PX.rect(x, wx - 1, wy + wh, ww + 2, 2, RC.woodDk);
        if (lit) this.windows.push({ x: wx + ww / 2, y: wy + wh / 2, w: ww });
      }
    } else {
      // 종루: 트인 누마루에 큰 쇠북이 줄지어 걸리고 · 옆에 증기 당목(망치)
      const nb = Math.max(1, Math.round((b - a) / 320));
      for (let bi = 0; bi < nb; bi++) this.drawBell(x, Math.round(a + ((b - a) * (bi + 0.5)) / nb), winTop);
    }
    for (const cx of cols) {
      PX.rect(x, cx - 3, top, 6, bot - top, RC.lac);
      PX.rect(x, cx - 3, top, 1, bot - top, RC.lacHi);
      PX.rect(x, cx + 2, top, 1, bot - top, RC.lacDk);
      PX.rect(x, cx - 4, top, 8, 3, RC.dan);
    }
    PX.rect(x, a, top, b - a, 1, RC.woodDk);
    if (kind === 'bell') { PX.rect(x, a, bot - 26, b - a, 3, RC.lac); PX.rect(x, a, bot - 26, b - a, 1, RC.lacHi); }
  }

  // 종루의 쇠북 한 벌: 걸쇠 · 종 몸 · 당좌 · 옆의 증기 당목
  drawBell(x, cx, winTop) {
    const by = winTop + 6;
    PX.rect(x, cx - 1, winTop - 4, 2, 10, RC.ironDk);
    PX.poly(x, [[cx - 12, by], [cx + 12, by], [cx + 17, by + 40], [cx - 17, by + 40]], RC.bronzeDk);
    PX.poly(x, [[cx - 11, by + 1], [cx + 10, by + 1], [cx + 14, by + 38], [cx - 15, by + 38]], RC.bronze);
    PX.rect(x, cx - 18, by + 38, 36, 4, RC.bronzeDk);
    PX.rect(x, cx - 17, by + 38, 34, 1, RC.bronzeHi);
    PX.rect(x, cx + 8, by + 4, 2, 32, RC.bronzeHi);
    for (const yy of [by + 10, by + 26]) PX.rect(x, cx - 14, yy, 28, 1, RC.bronzeDk);
    PX.circle(x, cx - 4, by + 30, 3, RC.bronzeHi);
    PX.circle(x, cx - 4, by + 30, 1, RC.bronzeDk);
    PX.rect(x, cx - 46, by + 26, 26, 5, RC.wood);
    PX.rect(x, cx - 46, by + 26, 26, 1, '#6a4430');
    PX.rect(x, cx - 52, by + 22, 8, 12, RC.iron);
    PX.rect(x, cx - 52, by + 22, 8, 2, RC.brass);
    PX.rect(x, cx - 56, by + 25, 4, 5, RC.brassDk);
  }

  // 골목 틈: 아래로 보이는 어둠 · 맞은편 담 · 바닥의 등불빛
  drawPit(x, p) {
    const gy = this.groundY, a = p.x1, b = p.x2, mid = (a + b) / 2;
    for (let y = gy + 2; y < 540; y++) {
      const u = (y - gy) / (540 - gy);
      x.fillStyle = u < 0.25 ? '#0c0a1a' : u < 0.7 ? '#08070f' : '#0a0712';
      x.fillRect(a, y, b - a, 1);
    }
    for (let i = a + 5; i < b - 2; i += 11) PX.rect(x, i, gy + 36, 1, 60, '#110e1c');
    PX.rect(x, a, gy + 36, b - a, 1, '#16122a');
    PX.rect(x, a, 516, b - a, 3, '#1a1628');
    PX.rect(x, a, 516, b - a, 1, '#34304e');
    const g = x.createRadialGradient(mid, 548, 4, mid, 548, 80);
    g.addColorStop(0, 'rgba(255,160,80,0.38)'); g.addColorStop(1, 'rgba(255,160,80,0)');
    x.fillStyle = g; x.fillRect(a, 468, b - a, 72);
    this.pitGlows.push({ x: mid, y: 534 });
  }

  // 신호 철탑: 격자 쇠탑 · 꼭대기 붉은 등 · 늘어진 전선. low = 골목 틈 안에서 솟은 아랫도리만
  drawMast(x, m, low = false) {
    const gy = this.groundY, top = m.top, cx = m.x;
    const y0 = low ? gy : top, y1 = low ? 540 : gy + 4;
    const half = (y) => 4 + ((y - top) / (540 - top)) * 10;
    for (const s of [-1, 1]) PX.line(x, cx + s * half(y0), y0, cx + s * half(y1), y1, RC.iron, 2);
    for (let y = Math.max(y0, top + 8); y < y1 - 4; y += 14) {
      PX.line(x, cx - half(y), y, cx + half(y + 14), y + 14, RC.ironDk, 1);
      PX.line(x, cx + half(y), y, cx - half(y + 14), y + 14, RC.ironDk, 1);
      PX.rect(x, cx - half(y), y, half(y) * 2, 1, RC.ironHi);
    }
    if (low) return;
    PX.rect(x, cx - 9, top - 3, 18, 3, RC.ironHi);
    PX.rect(x, cx - 1, top - 14, 2, 11, RC.iron);
    PX.rect(x, cx - 3, top - 18, 6, 5, RC.brassDk);
    this.lamps.push({ x: cx, y: top - 16, ph: m.x * 0.01 });
    // 전선
    for (const tx of m.wires || []) {
      const ty = top - 2, n = 40;
      let px = cx, py = ty;
      for (let i = 1; i <= n; i++) {
        const u = i / n, nx = U.lerp(cx, tx.x, u), ny = U.lerp(ty, tx.y, u) + Math.sin(u * Math.PI) * 26;
        PX.line(x, px, py, nx, ny, '#1e1a2c', 1);
        px = nx; py = ny;
      }
    }
  }

  // 전돌 굴뚝 (가로막는 덩어리): 아미산 굴뚝풍 무늬 판 · 위에 작은 기와지붕과 연가 · 구리 띠와 밸브
  drawChimney(x, s) {
    const gy = this.groundY, a = s.x1, b = s.x2, w = b - a, top = s.top, cx = (a + b) / 2;
    PX.rect(x, a, top + 8, w, gy + 16 - top - 8, RC.brick);
    for (let y = top + 10, row = 0; y < gy + 14; y += 5, row++) {
      PX.rect(x, a, y, w, 1, RC.brickDk);
      for (let i = a + (row % 2 ? 4 : 9); i < b - 1; i += 10) PX.rect(x, i, y + 1, 1, 4, RC.brickDk);
    }
    PX.rect(x, a, top + 8, 2, gy + 8 - top, RC.brickDk);
    PX.rect(x, b - 3, top + 8, 3, gy + 8 - top, RC.brickHi);
    // 무늬 판 (길상 마름모)
    const py = top + 22, ph = Math.max(14, gy - top - 40);
    PX.rect(x, a + 6, py, w - 12, ph, '#8a6a58');
    PX.rect(x, a + 7, py + 1, w - 14, ph - 2, '#a8887a');
    for (let k = 0; k < ph - 6; k += 8) {
      const yy = py + 4 + k, xc = cx;
      PX.poly(x, [[xc, yy - 3], [xc + 5, yy + 1], [xc, yy + 5], [xc - 5, yy + 1]], RC.brickDk);
      PX.rect(x, xc - 1, yy, 2, 2, RC.danWhite);
    }
    // 구리 띠 · 밸브
    PX.rect(x, a - 1, top + 12, w + 2, 4, RC.copper);
    PX.rect(x, a - 1, top + 12, w + 2, 1, RC.copperHi);
    for (let i = a + 2; i < b; i += 7) PX.rect(x, i, top + 14, 1, 1, RC.copperDk);
    PX.rect(x, b, top + 30, 8, 4, RC.copperDk);
    PX.circle(x, b + 9, top + 32, 4, RC.brassDk);
    PX.circle(x, b + 9, top + 32, 2, RC.brass);
    PX.rect(x, b + 8, top + 27, 2, 10, RC.brassDk);
    // 작은 기와지붕 (윗면이 디딜 자리) · 연가
    PX.poly(x, [[a - 7, top + 9], [b + 7, top + 9], [b + 3, top + 2], [a - 3, top + 2]], RC.tileDk);
    for (let i = a - 5; i < b + 5; i += 4) PX.rect(x, i, top + 3, 2, 6, RC.tileMid);
    PX.rect(x, a - 3, top, w + 6, 2, RC.tileHi);
    PX.rect(x, a - 3, top, w + 6, 1, RC.tileMoon);
    for (const ox of [-9, 5]) {
      PX.rect(x, cx + ox, top - 10, 5, 10, RC.brickHi);
      PX.rect(x, cx + ox - 1, top - 12, 7, 2, RC.tileMid);
      PX.rect(x, cx + ox + 1, top - 8, 2, 3, '#140c10');
    }
  }

  // 큰 마당 틈의 증기관 받침: 골목에서 올라온 굵은 관 위의 밸브 상자 (윗면을 딛는다)
  drawPipeStand(x, w) {
    const cx = (w.x1 + w.x2) / 2, y = w.y;
    PX.rect(x, cx - 8, y + 16, 16, 540 - y - 16, RC.copper);
    PX.rect(x, cx - 8, y + 16, 3, 540 - y - 16, RC.copperHi);
    PX.rect(x, cx + 5, y + 16, 3, 540 - y - 16, RC.copperDk);
    for (const fy of [y + 40, y + 84]) { PX.rect(x, cx - 11, fy, 22, 4, RC.brassDk); PX.rect(x, cx - 11, fy, 22, 1, RC.brass); }
    // 옆으로 뻗은 관 (아래쪽, 딛는 곳 아님)
    PX.rect(x, w.x1 - 60, y + 66, w.x2 - w.x1 + 120, 6, RC.copperDk);
    PX.rect(x, w.x1 - 60, y + 66, w.x2 - w.x1 + 120, 2, RC.copper);
    PX.rect(x, w.x1, y, w.x2 - w.x1, 16, RC.iron);
    PX.rect(x, w.x1, y, w.x2 - w.x1, 2, RC.brassHi);
    PX.rect(x, w.x1, y + 2, w.x2 - w.x1, 2, RC.brass);
    PX.rect(x, w.x1, y + 14, w.x2 - w.x1, 2, RC.ironDk);
    for (let i = w.x1 + 4; i < w.x2 - 2; i += 8) PX.rect(x, i, y + 6, 1, 1, RC.brassHi);
    PX.circle(x, cx, y + 9, 4, RC.danWhite);
    PX.ring(x, cx, y + 9, 4, RC.brassDk, 1);
    PX.line(x, cx, y + 9, cx + 2, y + 7, RC.danRed, 1);
    PX.circle(x, w.x1 + 8, y + 10, 3, RC.brassDk);
    PX.circle(x, w.x2 - 8, y + 10, 3, RC.brassDk);
  }

  // 매 횃대: 놋쇠 기둥 위 가죽 감은 가로대 (발 = y - 44), 아래 충전 보일러
  drawPerch(x, px, y) {
    const t = y - 44;
    PX.rect(x, px - 7, y - 14, 14, 14, RC.iron);
    PX.rect(x, px - 7, y - 14, 14, 2, RC.brass);
    PX.rect(x, px - 7, y - 14, 2, 14, RC.ironHi);
    PX.circle(x, px + 2, y - 7, 2, RC.danWhite);
    PX.rect(x, px - 1, t, 3, 30, RC.brassDk);
    PX.rect(x, px - 1, t, 1, 30, RC.brass);
    PX.rect(x, px - 10, t, 21, 3, RC.wood);
    PX.rect(x, px - 10, t, 21, 1, '#7a5040');
    for (let i = px - 8; i < px + 10; i += 3) PX.rect(x, i, t, 1, 3, '#2a1612');
    PX.rect(x, px - 11, t - 1, 2, 5, RC.brassDk);
    PX.rect(x, px + 10, t - 1, 2, 5, RC.brassDk);
    this.lamps.push({ x: px + 5, y: y - 10, ph: px * 0.02, dim: true });
  }

  // 맵 양 끝: 기화궁 증기탑의 쇠벽 (리벳 판 · 굵은 관 · 붉은 등)
  drawEnd(x, left, dir) {
    const w = 72, inner = dir > 0 ? left + w : left;
    PX.rect(x, left, 0, w, 540, '#120e1a');
    for (let y = 0; y < 540; y += 46) {
      PX.rect(x, left, y, w, 2, '#241e30');
      for (let i = left + 6; i < left + w - 4; i += 10) PX.rect(x, i, y + 5, 2, 2, '#3a3248');
    }
    const px = inner - dir * 16;
    PX.rect(x, px - 6, 0, 12, 540, RC.copperDk);
    PX.rect(x, px - 6, 0, 3, 540, RC.copper);
    for (let y = 60; y < 540; y += 90) { PX.rect(x, px - 8, y, 16, 4, RC.brassDk); PX.rect(x, px - 8, y, 16, 1, RC.brass); }
    PX.rect(x, inner - (dir > 0 ? 3 : 0), 0, 3, 540, '#2e2640');
    PX.circle(x, left + w / 2, 300, 7, RC.brassDk);
    PX.circle(x, left + w / 2, 300, 5, RC.danWhite);
    PX.line(x, left + w / 2, 300, left + w / 2 + 3, 297, RC.danRed, 1);
    this.lamps.push({ x: left + w / 2, y: 196, ph: left * 0.01 });
    PX.rect(x, left + w / 2 - 4, 190, 8, 12, RC.ironDk);
  }

  // ── 매 프레임 ──────────────────────────────────────────
  drawBackground(ctx, camX, t) {
    ctx.drawImage(this.sky, 0, 0);
    for (const s of this.twinkles) {
      const v = Math.sin(t * s.sp + s.ph);
      if (v < 0.55) continue;
      ctx.globalAlpha = (v - 0.55) * 1.6;
      PX.rect(ctx, s.x - 1, s.y, 3, 1, '#e8eeff');
      PX.rect(ctx, s.x, s.y - 1, 1, 3, '#e8eeff');
    }
    ctx.globalAlpha = 0.82;
    this.drawTiled(ctx, this.clouds, camX * 0.03 + t * 5);
    ctx.globalAlpha = 1;
    this.drawAirship(ctx, camX, t);
    this.drawTiled(ctx, this.far, camX * 0.08);
    const of = this.snap(camX * 0.08) % 2400;
    for (const b of this.beacons) {
      for (const k of [0, 2400]) {
        const sx = b.x - of + k;
        if (sx < -10 || sx > CFG.VIEW_W + 10) continue;
        const f = 0.6 + 0.4 * Math.sin(t * 9 + b.ph);
        PX.rect(ctx, sx - 1, b.y - Math.round(2 * f), 3, 2 + Math.round(2 * f), '#ff9a40');
        PX.rect(ctx, sx, b.y - Math.round(3 * f), 1, 2, '#ffe08a');
      }
    }
    for (const l of this.towerLamps) {
      for (const k of [0, 2400]) {
        const sx = l.x - of + k;
        if (sx < -10 || sx > CFG.VIEW_W + 10) continue;
        if (Math.sin(t * 2.2 + l.x) > -0.2) PX.rect(ctx, sx - 1, l.y - 1, 3, 3, '#ff4a3a');
      }
    }
    this.drawPlumes(ctx, this.farPlumes, camX * 0.08, t, 2400, '#2a2648');
    this.drawTiled(ctx, this.mid, camX * 0.3);
    this.drawPlumes(ctx, this.midPlumes, camX * 0.3, t, 2400, '#4a4670');
    ctx.drawImage(this.haze, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
  }

  // 먼 하늘을 천천히 지나는 증기 비행선 (실루엣 · 곤돌라 불빛 · 도는 프로펠러)
  drawAirship(ctx, camX, t) {
    const span = 1500, sx = Math.round(((t * 9 - camX * 0.04) % span + span) % span) - 220, sy = 74 + Math.round(Math.sin(t * 0.3) * 3);
    if (sx < -120 || sx > CFG.VIEW_W + 40) return;
    const body = '#100d24', rim = '#2e2a52';
    PX.poly(ctx, [[sx, sy], [sx + 14, sy - 9], [sx + 70, sy - 10], [sx + 88, sy - 3], [sx + 88, sy + 3], [sx + 70, sy + 9], [sx + 14, sy + 8]], body);
    PX.rect(ctx, sx + 14, sy - 10, 56, 1, rim);
    for (let i = sx + 22; i < sx + 70; i += 12) PX.rect(ctx, i, sy - 9, 1, 18, '#181434');
    PX.poly(ctx, [[sx - 2, sy - 1], [sx - 12, sy - 9], [sx - 10, sy], [sx - 12, sy + 8]], body);
    PX.rect(ctx, sx + 34, sy + 9, 1, 5, body); PX.rect(ctx, sx + 54, sy + 9, 1, 5, body);
    PX.rect(ctx, sx + 30, sy + 14, 28, 6, body);
    for (let i = sx + 33; i < sx + 56; i += 5) PX.rect(ctx, i, sy + 16, 2, 2, '#d09a4c');
    const pr = Math.sin(t * 30) > 0;
    PX.rect(ctx, sx - 14, sy + (pr ? -4 : 0), 1, 5, '#2a2648');
    if (Math.sin(t * 3) > 0.2) PX.rect(ctx, sx + 86, sy - 1, 2, 2, '#ff4a3a');
    PX.rect(ctx, sx + 2, sy + 1, 2, 2, '#4aff8a');
  }

  drawProps(ctx, camX, t) {
    const vis = (x) => x > camX - 40 && x < camX + CFG.VIEW_W + 40;
    // 처마 끝 풍경: 작은 종과 물고기 바람판이 흔들린다
    for (const c of this.chimes) {
      if (!vis(c.x)) continue;
      const a = Math.sin(t * 1.7 + c.x * 0.13) * 0.32 + Math.sin(t * 4.1 + c.x) * 0.06;
      const bx = c.x + Math.sin(a) * 6, by = c.y + Math.cos(a) * 6;
      PX.line(ctx, c.x, c.y, bx, by, '#1a1420', 1);
      PX.rect(ctx, bx - 1, by, 3, 4, RC.bronze);
      PX.rect(ctx, bx - 1, by, 1, 4, RC.bronzeHi);
      const fx = bx + Math.sin(a * 1.6) * 4, fy = by + 8;
      PX.line(ctx, bx, by + 4, fx, fy, '#1a1420', 1);
      PX.rect(ctx, fx - 1, fy, 3, 2, RC.bronzeHi);
    }
    for (const l of this.lamps) {
      if (!vis(l.x)) continue;
      const on = Math.sin(t * (l.dim ? 2 : 2.6) + l.ph) > (l.dim ? 0.3 : -0.2);
      PX.rect(ctx, l.x - 1, l.y - 1, 3, 3, on ? (l.dim ? '#ffb040' : '#ff4a3a') : '#3a1418');
    }
  }

  drawPropLights(ctx, camX, t, vis) {
    const G = ASSETS.glow;
    for (const w of this.windows) {
      if (!vis(w.x)) continue;
      ctx.globalAlpha = 0.16 + Math.sin(t * 1.3 + w.x) * 0.02;
      const s = w.w + 24;
      ctx.drawImage(G.orange, w.x - s / 2, w.y - s / 2, s, s);
    }
    for (const p of this.pitGlows) {
      if (!vis(p.x)) continue;
      ctx.globalAlpha = 0.32 + Math.sin(t * 2 + p.x) * 0.04;
      ctx.drawImage(G.orange, p.x - 60, p.y - 50, 120, 100);
    }
    for (const l of this.lamps) {
      if (!vis(l.x) || Math.sin(t * (l.dim ? 2 : 2.6) + l.ph) <= (l.dim ? 0.3 : -0.2)) continue;
      ctx.globalAlpha = l.dim ? 0.3 : 0.5;
      const s = l.dim ? 18 : 30;
      ctx.drawImage(l.dim ? G.orange : G.red, l.x - s / 2, l.y - s / 2, s, s);
    }
    for (const s of this.baseSolids) {   // 굴뚝 (관문 제외)
      if (!vis(s.x1)) continue;
      ctx.globalAlpha = 0.22;
      ctx.drawImage(G.orange, (s.x1 + s.x2) / 2 - 18, s.top - 22, 36, 24);
    }
  }

  // 굴뚝 연기 · 증기관 받침의 새는 김
  ambient(dt, G) {
    const cx = G.cam.x + CFG.VIEW_W / 2;
    for (const s of this.baseSolids) {
      const mx = (s.x1 + s.x2) / 2;
      if (Math.abs(mx - cx) > 700 || Math.random() > dt * 5) continue;
      G.fx.steam(mx + U.pick([-7, 7]), s.top - 12, 1, { ang: -Math.PI / 2, smin: 14, smax: 34, rise: 22, c: '#3a3248', a: 0.5, r0: 3, r1: 14, lmin: 1.4, lmax: 2.2, drag: 0.5 });
    }
    for (const w of this.D.walkways) {
      if (!w.pipe || Math.abs(w.x1 - cx) > 700 || Math.random() > dt * 3) continue;
      G.fx.steam(w.x2 + 2, w.y + 10, 1, { ang: -0.3, smin: 30, smax: 70, rise: 30, c: '#d8d0e4', a: 0.35, r0: 2, r1: 9, lmin: 0.7, lmax: 1.2 });
    }
  }
}

MAPS.push({
  id: 'roof', Level: RoofLevel,
  name: '기화궁 지붕', sub: '달밤 용마루', clear: '지붕 제압', foeLabel: '남은 적',
  tag: '기와지붕 · 골목 틈 · 기계 매', accent: '#8a9ad8', vignette: '6,4,22',
  width: 17782,
  groundY: 430,
  wallL: 72, wallR: 72,
  // 앞줄 지붕은 셋 (각 3000px 안팎). 그 사이 골목 틈 둘: 떨어지면 처음 지붕부터 다시.
  // 6200~6450은 큰 마당 틈 — 가운데 증기관 받침을 딛고 건넌다
  pits: [
    { x1: 5771, x2: 5939 },
    { x1: 11851, x2: 12201 },
  ],
  // 관문: 지붕마다 끝(골목 틈 앞)에 하나씩 — 그 지붕의 병사 · 매를 다 쓰러뜨려야 올라간다. 다 쓰러뜨리면 마지막 관문 너머 출구 문이 열린다
  gates: [{ x: 5687 }, { x: 11767 }, { x: 17391, exit: true }],
  // 입구 · 출구 문 (js/flow.js StageDoor): 맵 양 끝 증기탑 쇠벽에 난 쇠문
  doors: {
    entry: { x1: 16, x2: 58, h: 118, y: 430, dir: 1, style: 'iron' },
    exit: { x1: 17724, x2: 17766, h: 118, y: 430, dir: 1, style: 'iron' },
  },
  // 위층 길: 첫 지붕 뒤 긴 전각 · 둘째 지붕의 2층 누각(아래 지붕과 위 용마루) · 셋째 지붕의 종루
  walkways: [
    { x1: 1971, x2: 5211, y: 252 },
    { x1: 6871, x2: 11291, y: 303 },
    { x1: 7431, x2: 10331, y: 163 },
    { x1: 11984, x2: 12068, y: 397, pipe: true },
    { x1: 14371, x2: 16531, y: 201 },
  ],
  halls: [
    { x1: 1971, x2: 5211, y: 252 },
    { x1: 7431, x2: 10331, y: 163, lower: { x1: 6871, x2: 11291, y: 303 } },
    { x1: 14371, x2: 16531, y: 201, bell: true },
  ],
  // 전돌 굴뚝: 용마루를 가로막는다 — 뛰어넘거나 벽을 타고 오른다
  solids: [
    { x1: 5519, x2: 5581, top: 336 },
    { x1: 12691, x2: 12753, top: 336 },
    { x1: 13251, x2: 13313, top: 321 },
    { x1: 13811, x2: 13873, top: 336 },
  ],
  masts: [
    { x: 433, top: 107, wires: [{ x: 72, y: 74 }] },
    { x: 5855, top: 74, wires: [{ x: 5211, y: 239 }, { x: 6871, y: 293 }] },
    { x: 17531, top: 99, wires: [{ x: 16531, y: 191 }, { x: 17710, y: 74 }] },
  ],
  crates: [],
  torches: [
    { x: 629, y: 430 }, { x: 2181, y: 430 }, { x: 3551, y: 252 }, { x: 4791, y: 252 }, { x: 5351, y: 430 },
    { x: 6191, y: 430 }, { x: 7151, y: 303 }, { x: 9281, y: 163 }, { x: 11039, y: 303 }, { x: 11571, y: 430 },
    { x: 12439, y: 430 }, { x: 12999, y: 430 }, { x: 13559, y: 430 }, { x: 15901, y: 201 }, { x: 16671, y: 430 },
  ],
  // 매 횃대 (발 = y - 44)
  perches: [
    { x: 811, y: 430 }, { x: 5001, y: 252 }, { x: 7711, y: 163 }, { x: 10051, y: 163 }, { x: 16391, y: 201 }, { x: 17251, y: 430 },
  ],
  // 기계 해동청: perch = 횃대에 앉아 있다 (앞쪽만 본다), patrol = 그 높이에서 좌우로 난다
  flyers: [
    { x: 811, y: 386, perch: true, facing: 1, still: true },
    { x: 3691, y: 99, patrol: [2391, 4791] },
    { x: 5001, y: 208, perch: true, facing: -1 },
    { x: 6731, y: 175, patrol: [5981, 7291] },
    { x: 7711, y: 119, perch: true, facing: -1 },
    { x: 9281, y: 35, patrol: [7501, 10261], facing: -1 },
    { x: 10051, y: 119, perch: true, facing: 1 },
    { x: 12019, y: 188, patrol: [11711, 12411] },
    { x: 13251, y: 125, patrol: [12551, 13951], facing: -1 },
    { x: 15901, y: 61, patrol: [14371, 16601] },
    { x: 16391, y: 157, perch: true, facing: -1 },
    { x: 17251, y: 386, perch: true, facing: -1 },
  ],
  spawns: [
    // 첫 지붕
    { x: 2111, y: 430, patrol: [1971, 2391] },
    { x: 3481, y: 430, patrol: [3201, 3761], facing: -1 },
    { x: 4721, y: 430, patrol: [4041, 5071] },
    { x: 2391, y: 252, patrol: [2055, 3341] },
    { x: 4581, y: 252, patrol: [3831, 4931], facing: -1 },
    // 둘째 지붕 (누각)
    { x: 6731, y: 430, patrol: [6121, 7081] },
    { x: 7991, y: 430, patrol: [7711, 8411], facing: -1 },
    { x: 10191, y: 430, patrol: [9911, 10611] },
    { x: 7291, y: 303, patrol: [6955, 7403] },
    { x: 10541, y: 303, patrol: [10373, 11235], facing: -1 },
    { x: 8411, y: 163, patrol: [7921, 9771] },
    // 셋째 지붕 (굴뚝 · 종루)
    { x: 12551, y: 430, patrol: [12411, 12663] },
    { x: 12971, y: 430, patrol: [12789, 13223], facing: -1 },
    { x: 13559, y: 430, patrol: [13349, 13783] },
    { x: 14791, y: 430, patrol: [14441, 16111] },
    { x: 16321, y: 430, patrol: [16111, 16601], facing: -1 },
    { x: 15901, y: 201, patrol: [14511, 16461] },
  ],
  checkpoints: [181, 6051, 12299],
  hints: [
    { x: 251, text: '골목 틈에 떨어지면 처음 지붕부터 다시 시작한다' },
    { x: 559, text: '횃대의 매는 앞쪽만 본다 — 뒤로 다가가 베면 一擊' },
    { x: 1831, text: '방울이 울리고 붉은 점선이 멈추면 매가 내리꽂는다 — 대시로 피하거나, 부딪히기 직전에 베어 쳐낸다' },
    { x: 3271, text: '연막을 위로 뿜어 매에 씌우면 보일러가 막혀 떨어진다 — 떨어진 매는 一擊' },
  ],
});
