'use strict';
// ─────────────────────────────────────────────────────────────
// 맵 4 — 기화궁 심장부 · 잠입·탈출 (기능명세서 6장 S-01~S-10)
// 오른쪽 끝 증기기관실에서 왕실 제어 장치의 핵심 부품을 부수고(S-01·02) 경보가 울리면(S-03)
// 환풍구로 궁궐에 연기를 채운 뒤(S-04) 해시계가 다 돌기 전에(S-06) 왼쪽 끝 정문으로 빠져나간다(S-09).
// 부품 파괴부터 연기 주입까지는 컷신이다 — 경보에 잠들어 있던 기계 보병(alarmSpawns)이 깨어난다.
// 진행 방향은 오른쪽 → 왼쪽. 진행 규칙은 js/escape.js(EscapeMode), 이 파일은 배경과 소품을 그린다.
//
//  x 0 ─ 정문 ─ 서쪽 행각(짙은 연기) ─ 누하 통로·불씨 도랑 ─ 궐내각사 마당(옅은 연기·회랑·지붕)
//        ─ 탄고(숯불 구덩이·승강판 셋·회벽 투탄구) ─ 배관 굴(낮은 천장·분출구 셋) ─ 강둑 행각(짙은 연기)
//        ─ 끊어진 금천교(끓는 금천·돌기둥·널빤지·물속 배관) ─ 외조 마당 ─ 망루 ─ 중문(쇠 덧문·문루)
//        ─ 병풍 대청(옅은 연기·회랑·지붕) ─ 비계 ─ 방화벽(무너진 틈)·끓는 도랑 ─ 누각(짙은 연기·2층 병풍·지붕)
//        ─ 무너진 회랑·대들보 ─ 무너진 전각 벽 ─ 분출 배관·증기관 ─ 승강판 ─ 증기기관실 ─ 8400
//  발판은 3층: 지면(456) · 중층(290~300) · 상층(190~214). 위층 길은 분출 배관을 피하지만 파수꾼이 서 있다.
//  가로막는 장애물(solids)은 위층 길로도 뛰어넘을 수 없다 — 벽을 타고 오르거나(벽타기) 틈 · 통로로 지나간다
// ─────────────────────────────────────────────────────────────
const EC = {
  lac: '#6e1c1e', lacHi: '#9a2e2a', lacMid: '#80241f', lacDk: '#40100f',
  green: '#2a5a4c', greenHi: '#4a8a70', greenDk: '#183a30', blue: '#2a3e6a', red: '#a82e2a',
  gold: '#b8893a', goldHi: '#e8c070', goldDk: '#6e5022',
  tile: '#1e1c28', tileHi: '#3e3a4e', tileLo: '#121018',
  floor: '#5a341f', floorHi: '#b07a48', floorMid: '#7a4a2c', seam: '#2a170d',
  brass: '#9a7238', brassHi: '#d8b060', brassDk: '#5a3e1c',
  iron: '#2a2430', ironHi: '#4a4054', ironLo: '#16121a',
};
const ESC_SKY = ['#06050c', '#090711', '#0c0916', '#100b1b', '#140d20', '#190f24', '#1e1228', '#24152b', '#2b182d', '#331b2e', '#3c1f2f', '#46232f'];
const BOILER = ['#2a160e', '#4a2a18', '#6a3e22', '#8a5430', '#a8683a', '#c07a44', '#a8683a', '#8a5430', '#6a3e22', '#4a2a18', '#2a160e', '#1c0e08'];
const BRASS_BAND = ['#5a3e1c', '#9a7238', '#d8b060', '#9a7238', '#6a4a22', '#4a3216'];
const IRON_COL = ['#120e14', '#2a2430', '#40384a', '#4e4658', '#40384a', '#2a2430', '#16121a'];

// 원통 음영: 왼쪽에서 오른쪽으로 색 띠를 나눠 칠한다 (보일러 · 굴뚝 · 덕트)
function shadeBands(x, x0, y0, w, h, cols) {
  const n = cols.length;
  for (let i = 0; i < n; i++) {
    const a = Math.round((w * i) / n), b = Math.round((w * (i + 1)) / n);
    if (b > a) PX.rect(x, x0 + a, y0, b - a, h, cols[i]);
  }
}

class EscapeLevel extends Level {
  build() {
    const D = this.D;
    this.ventColor = '#a898b4';
    this.Y = D.yardY || D.groundY;   // 마당 높이 (걷는 바닥 대부분)
    // 기관실 · 정문 · 하늘까지 막힌 벽은 옛 한 화면 높이(바닥 456) 좌표로 그린 그림을 세로로 옮겨 그린다 (drawAt).
    //  roomDy: 기관실 그림을 내리는 만큼 — 기관실 그림 좌표 + roomDy = 월드 좌표
    this.roomDy = D.roomDy || 0;
    this.dy = 0;
    this.sky0 = 0;   // drawAt 중: 그리는 좌표계에서 월드 맨 위(0)의 높이
    // 증기기관 그림 기준점 (기관실 그림 좌표): 플라이휠 · 크랭크 · 실린더 · 보일러 · 압력계
    const o = D.engine.x - 4190;   // 기준점은 증기기관 위치(engine.x)를 따라간다
    this.E = { fx: 4050 + o, fy: 296, fr: 56, crank: 24, rod: 86, cyl: [4166 + o, 286, 48, 22], bx: 4214 + o, bw: 104, btop: 140, gauge: [4296 + o, 214] };
    this.coreL = { x: D.engine.core.x, y: D.engine.core.y - this.roomDy };   // 기관실 그림 좌표의 핵
    this.alarmLamps = D.alarmLamps.map(([x, y]) => ({ x, y }));
    this.lifts.forEach((l, i) => { l.gy = D.lifts[i].gy == null ? D.groundY : D.lifts[i].gy; });   // 피스톤 통이 묻힌 바닥
    Object.assign(this, { alarmOn: false, coreBroken: false, brokenT: 0, ventOpen: false, ventT: 0, flyAng: 0, flySpd: 2.4, fanAng: 0, stroked: false });
    this.sky = this.buildSky();
    this.far = this.buildFar();
    this.mid = this.buildMid();
    this.fog = this.buildFog();
    this.world = this.buildWorld();
  }

  // ── 배경 생성 ──────────────────────────────────────────
  // 연기에 물든 붉은 밤하늘 · 별 · 달 (정문 쪽 하늘에 걸려 있다)
  buildSky() {
    const [c, x] = U.makeCanvas(960, 540);
    ditherGradient(x, 960, 540, ESC_SKY, 1.2);
    const r = U.rng(4401);
    for (let i = 0; i < 90; i++) {
      const sx = Math.round(r() * 960), sy = Math.round(r() * r() * 260);
      x.fillStyle = `rgba(220,215,255,${0.15 + r() * 0.5})`;
      x.fillRect(sx, sy, 1, 1);
      if (r() < 0.05) { x.fillRect(sx - 1, sy, 3, 1); x.fillRect(sx, sy - 1, 1, 3); }
    }
    const mx = 560, my = 78, mr = 22;
    const g = x.createRadialGradient(mx, my, mr, mx, my, 170);
    g.addColorStop(0, 'rgba(240,200,200,0.2)');
    g.addColorStop(0.45, 'rgba(200,140,160,0.07)');
    g.addColorStop(1, 'rgba(200,140,160,0)');
    x.fillStyle = g;
    x.fillRect(mx - 180, my - 180, 360, 360);
    PX.circle(x, mx, my, mr, '#d8c8c8');
    x.save();
    x.beginPath(); x.arc(mx + 0.5, my + 0.5, mr + 0.5, 0, TAU); x.clip();
    PX.circle(x, mx - 3, my - 3, mr - 2, '#f2e6e0');
    PX.circle(x, mx - 7, my + 1, 5, '#e0d0cc');
    PX.circle(x, mx + 7, my + 6, 4, '#e0d0cc');
    PX.circle(x, mx + 2, my - 9, 3, '#e6d8d4');
    x.restore();
    return c;
  }

  // 멀리 겹겹이 선 전각 지붕과 증기 굴뚝
  buildFar() {
    const W = 2400;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(8128);
    this.farPlumes = [];
    for (let i = 0; i < 5; i++) {
      const w = r.int(10, 16), sx = Math.round(i * 480 + r.range(60, 380)), top = r.int(120, 190);
      PX.rect(x, sx, top, w, 400 - top, '#130d19');
      PX.rect(x, sx + 1, top, 2, 400 - top, '#241a2e');
      for (let yy = top + 14; yy < 390; yy += 36) PX.rect(x, sx - 2, yy, w + 4, 3, '#271c31');
      PX.rect(x, sx - 3, top - 4, w + 6, 5, '#2b2036');
      this.farPlumes.push({ x: sx + w / 2, y: top - 6, s: r.range(0.9, 1.4) });
    }
    for (let bx = 30; bx < W - 200;) {
      const w = r.int(150, 270), cx = Math.round(bx + w / 2), top = r.int(268, 316), big = r() < 0.4;
      PX.rect(x, bx + 16, top, w - 32, 400 - top, '#140e1b');
      for (let wx = bx + 28; wx < bx + w - 34; wx += 16) {
        if (r() < 0.45) PX.rect(x, wx, top + 18, 7, 11, r() < 0.35 ? '#9a5e34' : '#4a2e26');
      }
      if (big) {
        roofPoly(x, cx, top + 2, w, 34, '#1a1322', '#2e2438');
        PX.rect(x, cx - Math.round(w * 0.28), top - 50, Math.round(w * 0.56), 20, '#140e1b');
        roofPoly(x, cx, top - 30, Math.round(w * 0.62), 34, '#1a1322', '#2e2438');
      } else roofPoly(x, cx, top + 2, w, 30, '#1a1322', '#2e2438');
      bx += w + r.int(10, 60);
    }
    PX.rect(x, 0, 398, W, 142, '#110c17');
    return c;
  }

  // 마당 뒤 행각(등불 비치는 띠살창) · 기와 얹은 담장 · 담 위로 지나가는 증기관
  buildMid() {
    const W = 2400;
    const [c, x] = U.makeCanvas(W, 540);
    const r = U.rng(5353);
    this.midPlumes = [];
    const base = 436, top = 262;
    PX.rect(x, 0, top, W, base - top, '#1c1218');
    for (let px = 0; px < W; px += 80) {
      const lit = r() < 0.55;
      PX.rect(x, px + 18, top + 40, 46, 62, lit ? '#6a3c1c' : '#1e1416');
      if (lit) { PX.rect(x, px + 24, top + 48, 34, 48, '#8a5226'); PX.rect(x, px + 32, top + 56, 18, 32, '#a8682e'); }
      for (let k = px + 21; k < px + 64; k += 5) PX.rect(x, k, top + 40, 1, 62, '#24140e');
      for (const f of [0.15, 0.5, 0.85]) PX.rect(x, px + 18, Math.round(top + 40 + 62 * f), 46, 1, '#24140e');
      PX.rect(x, px, top, 10, base - top, '#3e1416');
      PX.rect(x, px + 1, top, 2, base - top, '#5a1e1c');
      PX.rect(x, px + 8, top, 2, base - top, '#260c0e');
    }
    PX.rect(x, 0, top, W, 12, '#1a3a32');
    PX.rect(x, 0, top, W, 1, '#2e5a4a');
    PX.rect(x, 0, top + 10, W, 2, '#5a4220');
    for (let i = 20; i < W; i += 80) PX.rect(x, i + 14, top + 3, 24, 6, '#22304e');
    for (let bx = 0; bx < W; bx += 400) roofPoly(x, bx + 200, top + 2, 400, 46, '#1a1622', '#2c2838');
    // 담장
    const wt = 384;
    PX.rect(x, 0, wt, W, base - wt, '#2a2028');
    for (let yy = wt + 6, row = 0; yy < base; yy += 9, row++) {
      PX.rect(x, 0, yy, W, 1, '#1e161e');
      for (let i = row % 2 ? 0 : 14; i < W; i += 28) PX.rect(x, i, yy, 1, 9, '#1e161e');
    }
    for (let i = 100; i < W; i += 200) {
      PX.circle(x, i, wt + 26, 10, '#3e2e34');
      PX.circle(x, i, wt + 26, 7, '#2a2028');
      PX.rect(x, i - 1, wt + 17, 2, 18, '#3e2e34');
      PX.rect(x, i - 9, wt + 25, 18, 2, '#3e2e34');
    }
    PX.rect(x, 0, wt - 8, W, 8, '#1c1a26');
    PX.rect(x, 0, wt - 8, W, 1, '#3a3648');
    for (let i = 0; i < W; i += 8) PX.rect(x, i, wt - 2, 6, 3, '#26232f');
    // 담 위 증기관
    const py = 344;
    for (let i = 40; i < W; i += 160) { PX.rect(x, i, py + 8, 4, wt - 8 - py - 8, '#2a2028'); PX.rect(x, i, py + 8, 1, wt - 16 - py, '#3a3036'); }
    PX.rect(x, 0, py, W, 9, '#4a3418');
    PX.rect(x, 0, py, W, 2, '#7a5a2c');
    PX.rect(x, 0, py + 7, W, 2, '#2a1c0c');
    for (let i = 120; i < W; i += 300) {
      PX.rect(x, i, py - 3, 8, 15, '#5a4220');
      PX.rect(x, i + 2, py - 12, 4, 9, '#3a2a14');
      PX.rect(x, i - 3, py - 15, 14, 3, '#8a2a20');
      this.midPlumes.push({ x: i + 4, y: py - 16, s: 0.55 });
    }
    PX.rect(x, 0, base, W, 540 - base, '#120d14');
    return c;
  }

  buildFog() {
    const [c, x] = U.makeCanvas(4, 540);
    const g = x.createLinearGradient(0, 0, 0, 540);
    g.addColorStop(0, 'rgba(160,120,170,0)');
    g.addColorStop(0.5, 'rgba(160,120,170,0.04)');
    g.addColorStop(0.78, 'rgba(170,120,160,0.12)');
    g.addColorStop(0.86, 'rgba(120,80,110,0.16)');
    g.addColorStop(1, 'rgba(20,10,20,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 540);
    return c;
  }

  // ── 월드 정적 레이어 (배우 뒤) ─────────────────────────
  buildWorld() {
    const W = this.width, G = this.groundY, Y = this.Y, D = this.D;
    const [c, x] = U.makeCanvas(W, this.height);
    const flat = (gy) => gy - 456;   // 옛 그림의 바닥(456)을 gy에 맞추는 세로 이동
    // 맨 아래 지하 바닥(박석): 구덩이 · 배수로 · 계곡 바닥이 된다. 지하 뒷벽 → 마당 덩어리(윗면 박석 · 아래 기단)가 그 위를 덮는다
    this.drawAt(x, flat(G), () => this.drawCourtyard(x, 0, D.room, 456));
    for (const b of D.backs || []) this.drawUnderBack(x, b);
    for (const s of this.solids) if (s.kind === 'yard') this.drawYard(x, s);
    // 지하 증기기관실 (옛 그림을 roomDy만큼 내려 그린다) · 그 위 바깥 몸채
    this.drawAt(x, this.roomDy, () => {
      this.drawEngineRoom(x, D.room, W, 456);
      this.drawDoorway(x, D.room, 456);
      this.drawVentStatic(x, D.vent, 456);
      this.drawEngineStatic(x, 456);
    });
    for (const s of this.solids) if (s.kind === 'house') this.drawEngineHouse(x, s);
    for (const v of this.vents) this.drawFloorGrate(x, v.x, v.y, v.x > D.room);
    for (const l of this.lanterns) drawStoneLantern(x, l.x, l.y, { stone: '#4e4656', stoneHi: '#6e6478', body: '#2e2228' });
    const dm = typeof D.deumeu === 'number' ? { x: D.deumeu, y: G } : D.deumeu;
    this.drawDeumeu(x, dm.x, dm.y);
    this.drawStumps(x, Y);
    for (const f of this.hotFloors) this.drawHotFloor(x, f, f.y == null ? G : f.y);
    // 발판 (gy: 그 발판 그림의 바닥). 뒤에 있는 것부터: 대들보 → 지붕(위층 벽) → 회랑 → 망루 · 비계 → 증기관 → 승강판
    const W4 = D.walkways, by = (s) => W4.filter((p) => p.style === s), gyOf = (p) => (p.gy == null ? Y : p.gy);
    for (const p of by('beam')) this.drawBeam(x, p, gyOf(p));
    for (const p of by('roof')) this.drawRoofDeck(x, p, gyOf(p));
    for (const p of by('gallery')) this.drawGallery(x, p, gyOf(p));
    for (const t of D.towers || []) this.drawTower(x, t, gyOf(t));
    for (const s of D.scaffolds || []) this.drawScaffold(x, s, gyOf(s));
    for (const p of by('plank')) this.drawPlank(x, p);
    for (const p of by('pipe')) this.drawPipeWalk(x, p);
    for (const p of by('deck')) this.drawDeck(x, p, gyOf(p));
    for (const l of D.lifts || []) this.drawLiftStatic(x, l, l.gy == null ? G : l.gy);
    for (const s of this.solids) if (s.kind !== 'yard' && s.kind !== 'house') this.drawSolidAt(x, s);
    for (const cr of D.crates) for (let s = 0; s < cr.stack; s++) this.drawCrate(x, cr.x, (cr.y == null ? G : cr.y) - 46 * (s + 1));
    for (const h of D.hides) this.drawHide(x, h);
    for (const j of D.steamJets) {   // 물속(끓는 금천 · 구덩이)의 배관은 터진 관 끝만 물 위로 나와 있다
      const jy = j.y == null ? G : j.y;
      if (this.hotFloors.some((f) => f.kind === 'boil' && j.x > f.x1 && j.x < f.x2 && (f.y == null ? G : f.y) === jy)) this.drawNozzleWater(x, j.x, jy);
      else this.drawNozzle(x, j.x, jy);
    }
    this.drawAt(x, flat(D.exitY == null ? G : D.exitY), () => this.drawGate(x, 456));
    return c;
  }

  // 옛 한 화면 높이 좌표로 그린 그림을 dy만큼 내려 그린다. 그 사이 걸린 등롱(hangLanterns)의 높이도 함께 옮긴다.
  //  sky0 = 그 좌표에서 월드 맨 위(0) — 하늘까지 막힌 벽을 위로 이어 그릴 때 쓴다
  drawAt(x, dy, fn) {
    dy = Math.round(dy / 2) * 2;   // 2px 격자(배경 픽셀화)에 맞춘다
    const n = this.hangLanterns.length;
    x.save();
    x.translate(0, dy);
    Object.assign(this, { dy, sky0: -dy });
    try { fn(dy); } finally {
      x.restore();
      Object.assign(this, { dy: 0, sky0: 0 });
    }
    for (let i = n; i < this.hangLanterns.length; i++) this.hangLanterns[i].y += dy;
  }
  // 덩어리를 그리는 좌표계(dy)로 옮긴 사본 (높이 값만)
  local(s, dy) {
    const o = { ...s };
    for (const k of ['y', 'top', 'bottom', 'floor', 'mid', 'slickBelow']) if (o[k] != null) o[k] -= dy;
    return o;
  }

  // ── 층마다 다른 발판 ───────────────────────────────────
  // 받침대가 설 높이: 그 자리에 담장·잔해가 있으면 그 윗면, 아니면 맨 아래 바닥 (drawAt 중이면 그 좌표로)
  baseAt(px, below) {
    for (const s of this.solids) if (px >= s.x1 && px <= s.x2 && s.top > below + this.dy) return s.top - this.dy;
    return this.groundY - this.dy;
  }

  // 상층 발판이 되는 기와지붕 — 용마루 윗면(p.y)을 밟는다. 처마 아래로 위층 벽(띠살창)과 기둥(p.posts)이
  // 회랑 마루(p.floor)까지 내려온다. p.hall이면 땅 위 단층 행각이라 장대석 기단까지 그린다
  drawRoofDeck(x, p, gy) {
    const { x1, x2, y } = p, w = x2 - x1, ey = y + 30, yt = y + 7, r = U.rng(x1 * 7 + 3);
    if (p.floor) {
      const ft = ey + 8, fb = p.floor, posts = p.posts || [];
      if (p.hall) {
        PX.rect(x, x1 - 18, fb, w + 36, gy - fb, '#4e4656');
        PX.rect(x, x1 - 18, fb, w + 36, 1, '#7a7086');
        for (let i = x1 - 18; i < x2 + 18; i += 34) PX.rect(x, i, fb + 1, 1, gy - fb - 1, '#3a3440');
      }
      PX.rect(x, x1 - 2, ft, w + 4, fb - ft, '#1e1210');
      for (let i = 0; i < posts.length - 1; i++) {   // 기둥 사이 띠살창 (등불이 비치는 칸이 있다)
        const a = posts[i] + 9, b = posts[i + 1] - 9, n = Math.max(1, Math.floor((b - a) / 34));
        const ww = Math.floor((b - a - (n - 1) * 4) / n), wy = ft + 6, wh = fb - ft - (p.hall ? 30 : 36);
        for (let q = 0; q < n; q++) {
          const wx = a + q * (ww + 4), lit = r() < 0.6;
          PX.rect(x, wx, wy, ww, wh, lit ? '#6a3c1c' : '#26170f');
          if (lit) PX.rect(x, wx + 3, wy + 3, ww - 6, wh - 6, '#9a5a26');
          for (let s = wx + 2; s < wx + ww - 1; s += 5) PX.rect(x, s, wy, 1, wh, '#2a160c');
          for (const f of [0.25, 0.5, 0.75]) PX.rect(x, wx, Math.round(wy + wh * f), ww, 1, '#2a160c');
        }
      }
      for (const px of posts) {
        PX.rect(x, px - 6, ft, 12, fb - ft, EC.lac);
        PX.rect(x, px - 6, ft, 2, fb - ft, EC.lacHi);
        PX.rect(x, px - 1, ft, 1, fb - ft, EC.lacMid);
        PX.rect(x, px + 3, ft, 3, fb - ft, EC.lacDk);
        PX.rect(x, px - 8, ft, 16, 5, EC.green);
        PX.rect(x, px - 8, ft, 16, 1, EC.greenHi);
        PX.rect(x, px - 8, ft + 4, 16, 1, EC.gold);
      }
    }
    // 처마 밑 단청 띠 · 서까래 끝 (초록 바탕에 붉은 · 금빛 마구리)
    PX.rect(x, x1 - 26, ey + 1, w + 52, 7, EC.green);
    PX.rect(x, x1 - 26, ey + 1, w + 52, 1, EC.greenHi);
    for (let i = x1 - 23; i < x2 + 24; i += 6) PX.rect(x, i, ey + 3, 3, 3, ((i - x1 + 60) % 12) < 6 ? EC.red : EC.goldHi);
    PX.rect(x, x1 - 26, ey + 8, w + 52, 1, '#0e0a10');
    // 기와 비탈 (맵 공통 roofPoly와 같은 실루엣): 용마루 끝에서 오목하게 꺾여 내려가 양 귀의 추녀가 크게 들린다
    const E = 42, tl = x1 - E - 6, tr = x2 + E + 6, ty = ey - 14;
    PX.poly(x, [[x1 - 2, yt - 2], [x1 - 18, yt + 6], [tl, ty], [x1 - E + 10, ey + 1], [x2 + E - 10, ey + 1], [tr, ty], [x2 + 18, yt + 6], [x2 + 2, yt - 2]], EC.tile);
    for (let i = x1 - 14; i < x2 + 14; i += 5) PX.rect(x, i, yt + 2, 1, ey - yt - 3, '#272533');   // 기와골 (은은하게)
    for (let yy = yt + 6; yy < ey - 2; yy += 6) PX.rect(x, x1 - 14, yy, w + 28, 1, '#16141e');
    PX.line(x, x1 - 18, yt + 6, tl, ty, '#4a4660', 1);   // 추녀마루 윤곽
    PX.line(x, x2 + 18, yt + 6, tr, ty, '#4a4660', 1);
    PX.line(x, x1 - 2, yt - 1, x1 - 18, yt + 6, '#4a4660', 1);
    PX.line(x, x2 + 2, yt - 1, x2 + 18, yt + 6, '#4a4660', 1);
    PX.line(x, tl, ty, x1 - E + 10, ey, '#2e2c3a', 2);
    PX.line(x, tr, ty, x2 + E - 10, ey, '#2e2c3a', 2);
    PX.rect(x, x1 - E + 10, ey, w + 2 * E - 20, 1, '#4e4a64');   // 처마 끝: 달빛 받은 수막새 줄
    for (let i = x1 - E + 12; i < x2 + E - 11; i += 4) PX.rect(x, i, ey - 1, 2, 1, '#5e5a76');
    // 용마루 (밟는 윗면) · 양 끝 치미
    PX.rect(x, x1 - 8, y, w + 16, 7, '#24222e');
    PX.rect(x, x1 - 8, y, w + 16, 1, '#7a7694');
    PX.rect(x, x1 - 8, y + 6, w + 16, 1, '#121018');
    for (let i = x1 + 6; i < x2; i += 24) PX.rect(x, i, y + 2, 1, 3, '#3a3648');
    PX.poly(x, [[x1 - 15, y + 7], [x1 - 8, y + 7], [x1 - 8, y - 2], [x1 - 12, y - 9], [x1 - 17, y - 5]], '#2e2c3a');
    PX.poly(x, [[x2 + 15, y + 7], [x2 + 8, y + 7], [x2 + 8, y - 2], [x2 + 12, y - 9], [x2 + 17, y - 5]], '#2e2c3a');
    // 추녀 끝 풍경 등롱
    for (const ex of [tl + 2, tr - 2]) drawChungsa(x, ex, ty + 2, 5, this.hangLanterns);
  }

  // 증기관 발판 — 윗면(p.y)을 밟는 굵은 황동관 · 이음 고리 · 쇠 받침대(p.posts) · 양 끝 마개 · 아래 밸브와 압력계
  drawPipeWalk(x, p) {
    const { x1, x2, y } = p, w = x2 - x1, d = 16;
    for (const px of p.posts || []) {
      const base = this.baseAt(px, y + d), h = base - y - d;
      if (h > 70) {   // 사선 버팀
        PX.line(x, px, y + d + 36, px - 16, y + d + 3, '#221c28', 3);
        PX.line(x, px, y + d + 36, px + 16, y + d + 3, '#221c28', 3);
      }
      PX.rect(x, px - 3, y + d, 7, h, '#2a2430');
      PX.rect(x, px - 3, y + d, 1, h, '#5a4e68');
      PX.rect(x, px + 3, y + d, 1, h, '#16121a');
      for (let yy = y + d + 26; yy < base - 12; yy += 30) PX.rect(x, px - 4, yy, 9, 2, '#3a3242');
      PX.rect(x, px - 12, y + d, 25, 4, '#2a2430');
      PX.rect(x, px - 12, y + d, 25, 1, '#5a4e68');
      PX.rect(x, px - 9, base - 4, 19, 4, '#2a2430');
      PX.rect(x, px - 9, base - 4, 19, 1, '#5a4e68');
    }
    const C = ['#f0d088', '#d8b060', '#c09048', '#a87c3c', '#9a7238', '#8a6430', '#7a5a2c', '#6a4c24', '#5a3e1c', '#4a3216', '#3a2610', '#2a1c0c'];
    for (let i = 0; i < d; i++) PX.rect(x, x1, y + i, w, 1, C[Math.min(C.length - 1, Math.floor((i * C.length) / d))]);
    PX.rect(x, x1, y, w, 1, '#fff0c0');   // 밟는 윗면
    for (let i = x1 + 26; i < x2 - 14; i += 58) {   // 이음 고리
      PX.rect(x, i, y - 1, 7, d + 3, EC.brassDk);
      PX.rect(x, i + 1, y - 1, 5, 1, EC.brassHi);
      PX.rect(x, i + 2, y + 3, 1, 1, '#f0d088');
      PX.rect(x, i + 2, y + d - 3, 1, 1, '#f0d088');
    }
    for (const ex of [x1 - 4, x2 - 3]) {   // 양 끝 마개
      PX.rect(x, ex, y - 2, 7, d + 5, EC.brassDk);
      PX.rect(x, ex + 1, y - 2, 5, 1, EC.brassHi);
      PX.rect(x, ex + 3, y + 5, 1, 1, '#f0d088');
    }
    const vx = x1 + Math.round(w * 0.24), gx = x1 + Math.round(w * 0.7);   // 아래로 달린 밸브 · 압력계
    PX.rect(x, vx - 2, y + d, 4, 7, EC.brassDk);
    PX.circle(x, vx, y + d + 12, 6, '#5a1410');
    PX.circle(x, vx, y + d + 12, 4, '#0c0608');
    PX.line(x, vx - 5, y + d + 12, vx + 5, y + d + 12, '#c8302a', 1);
    PX.line(x, vx, y + d + 7, vx, y + d + 17, '#c8302a', 1);
    PX.rect(x, gx - 1, y + d, 2, 4, EC.brassDk);
    PX.circle(x, gx, y + d + 10, 6, '#2a1c0c');
    PX.circle(x, gx, y + d + 10, 4, '#d8ccb0');
    PX.rect(x, gx, y + d + 7, 1, 3, '#5a1010');
  }

  // 부러진 대들보 (상층 발판) — 단청 머리초를 두른 붉은 보. 오른쪽 끝은 부러져 갈라졌고 왼쪽은 높은 기둥(p.pillar)에 얹혔다
  drawBeam(x, p, gy) {
    const { x1, x2, y } = p, w = x2 - x1;
    if (p.pillar) {
      const px = p.pillar, pb = p.pillarBase || gy;
      PX.rect(x, px - 8, y + 12, 16, pb - y - 12, EC.lac);
      PX.rect(x, px - 8, y + 12, 3, pb - y - 12, EC.lacHi);
      PX.rect(x, px + 5, y + 12, 3, pb - y - 12, EC.lacDk);
      PX.rect(x, px - 10, y + 12, 20, 7, EC.green);
      PX.rect(x, px - 10, y + 12, 20, 1, EC.greenHi);
      PX.rect(x, px - 10, y + 17, 20, 2, EC.gold);
    }
    const sx = x1 + Math.round(w * 0.68), lx = x1 + Math.round(w * 0.32);
    PX.line(x, sx, y + 12, sx + 20, y + 62, EC.lacDk, 5);   // 매달린 서까래 조각
    PX.line(x, sx + 1, y + 12, sx + 21, y + 62, EC.lacMid, 1);
    for (let yy = y + 13; yy < y + 40; yy += 4) PX.rect(x, lx, yy, 1, 2, '#3a3242');   // 쇠사슬 등롱
    PX.rect(x, lx - 4, y + 40, 9, 11, '#3a2414');
    PX.rect(x, lx - 2, y + 42, 5, 7, '#ffcf7a');
    this.hangLanterns.push({ x: lx, y: y + 46, big: false });
    PX.rect(x, x1, y, w, 13, EC.lacMid);
    PX.rect(x, x1, y, w, 2, EC.lacHi);
    PX.rect(x, x1, y, w, 1, '#d8806a');   // 밟는 윗면
    PX.rect(x, x1, y + 11, w, 2, EC.lacDk);
    for (const bx of [x1 + 10, x1 + Math.round(w * 0.5) - 14, x2 - 48]) {   // 단청 머리초
      PX.rect(x, bx, y + 2, 28, 9, EC.green);
      PX.rect(x, bx + 4, y + 3, 4, 7, EC.blue);
      PX.rect(x, bx + 12, y + 4, 5, 5, EC.red);
      PX.rect(x, bx + 20, y + 3, 4, 7, EC.blue);
      PX.rect(x, bx, y + 2, 28, 1, EC.gold);
      PX.rect(x, bx, y + 10, 28, 1, EC.gold);
    }
    PX.poly(x, [[x2, y], [x2 + 16, y + 2], [x2 + 7, y + 5], [x2 + 20, y + 8], [x2 + 5, y + 10], [x2 + 12, y + 13], [x2, y + 13]], EC.lacMid);
    PX.rect(x, x2 + 2, y + 1, 10, 1, '#d8a070');
    PX.rect(x, x2 + 3, y + 8, 12, 1, '#d8a070');
  }

  // 비계 발판 널
  drawPlank(x, p) {
    const { x1, x2, y } = p, w = x2 - x1;
    PX.rect(x, x1 - 4, y, w + 8, 6, '#7a5a34');
    PX.rect(x, x1 - 4, y, w + 8, 1, '#d0a068');
    PX.rect(x, x1 - 4, y + 5, w + 8, 1, '#3a2414');
    for (let i = x1 + 8; i < x2; i += 27) PX.rect(x, i, y + 1, 1, 4, '#4a3420');
    for (let i = x1 + 3; i < x2; i += 40) { PX.rect(x, i, y + 2, 1, 1, '#2a1a10'); PX.rect(x, i + 19, y + 3, 1, 1, '#2a1a10'); }
  }

  // 비계 (보수 공사 중인 대청 옆): 대나무 장대 · 띠장 · 가새 · 끈 매듭 · 도르래와 두레박
  drawScaffold(x, s, gy) {
    const top = s.top - 30;
    const levels = this.D.walkways.filter((w) => w.style === 'plank' && w.x1 >= s.x1 - 10 && w.x2 <= s.x2 + 10).map((w) => w.y).sort((a, b) => b - a);
    const rows = [gy, ...levels];
    for (let i = 0; i < rows.length - 1; i++) {   // 가새
      for (let j = 0; j < s.poles.length - 1; j++) {
        const a = s.poles[j], b = s.poles[j + 1], y0 = rows[i] - 4, y1 = rows[i + 1] + 10;
        PX.line(x, (i + j) % 2 ? a : b, y0, (i + j) % 2 ? b : a, y1, '#5a4a28', 2);
      }
    }
    for (const px of s.poles) {   // 장대
      PX.rect(x, px - 2, top, 5, gy - top, '#8a7a44');
      PX.rect(x, px - 2, top, 1, gy - top, '#b8a468');
      PX.rect(x, px + 2, top, 1, gy - top, '#4a3e22');
      for (let yy = top + 12; yy < gy; yy += 26) PX.rect(x, px - 2, yy, 5, 2, '#5a4c2a');
    }
    for (const ly of levels) {    // 띠장 + 매듭
      PX.rect(x, s.x1 - 6, ly + 7, s.x2 - s.x1 + 12, 3, '#7a6a3a');
      PX.rect(x, s.x1 - 6, ly + 7, s.x2 - s.x1 + 12, 1, '#a8945a');
      for (const px of s.poles) PX.rect(x, px - 3, ly + 6, 7, 5, '#3a2c18');
    }
    const px = s.poles[s.poles.length - 1];   // 꼭대기 도르래 · 두레박
    PX.rect(x, px - 2, top - 4, 32, 3, '#6a5a32');
    PX.circle(x, px + 26, top + 3, 5, '#3a3242');
    PX.circle(x, px + 26, top + 3, 2, EC.brass);
    for (let yy = top + 8; yy < top + 112; yy += 3) PX.rect(x, px + 31, yy, 1, 2, '#c8b890');
    PX.rect(x, px + 25, top + 112, 13, 12, '#4a3420');
    PX.rect(x, px + 25, top + 112, 13, 2, '#7a5a34');
  }

  // 망루 — 비스듬한 네 기둥 · X자 버팀 · 가운데 마루와 꼭대기 망대(난간 · 신호 등롱 · 깃발). 파수꾼이 선다
  drawTower(x, t, gy) {
    const { x1, x2, mid, top } = t, cxm = (x1 + x2) / 2;
    const legs = [[x1 + 10, x1 - 6], [x2 - 10, x2 + 6]];
    const at = (leg, y) => U.lerp(leg[0], leg[1], (y - top) / (gy - top));
    for (const leg of legs) {   // 뒤 기둥
      const s = leg[0] < cxm ? 1 : -1;
      PX.line(x, leg[0] + s * 16, top + 8, leg[1] + s * 22, gy, '#1e1210', 5);
    }
    for (const [ya, yb] of [[gy - 6, mid + 12], [mid, top + 12]]) {   // X 버팀
      PX.line(x, at(legs[0], ya), ya, at(legs[1], yb), yb, '#3a2214', 3);
      PX.line(x, at(legs[1], ya), ya, at(legs[0], yb), yb, '#3a2214', 3);
    }
    for (let yy = mid + 18; yy < gy - 4; yy += 16) PX.rect(x, cxm - 10, yy, 20, 2, '#5a3a20');   // 사다리
    PX.rect(x, cxm - 11, mid + 10, 2, gy - mid - 10, '#4a2c18');
    PX.rect(x, cxm + 9, mid + 10, 2, gy - mid - 10, '#4a2c18');
    for (const leg of legs) {   // 앞 기둥
      PX.line(x, leg[0], top + 6, leg[1], gy, '#4a2c18', 7);
      PX.line(x, leg[0] - 2, top + 6, leg[1] - 2, gy, '#8a5a36', 2);
    }
    for (const [fy, a, b] of [[mid, x1 + 10, x2 - 10], [top, x1, x2]]) {   // 마루 두 층
      PX.rect(x, a - 2, fy + 8, b - a + 4, 3, '#3a2214');
      PX.rect(x, a, fy, b - a, 8, '#6a4428');
      PX.rect(x, a, fy, b - a, 1, '#d09a64');
      PX.rect(x, a, fy + 7, b - a, 1, '#2a160c');
      for (let i = a + 12; i < b; i += 16) PX.rect(x, i, fy + 1, 1, 6, '#3a2414');
    }
    for (let i = x1; i <= x2; i += 20) PX.rect(x, Math.min(i, x2 - 3), top - 24, 3, 24, '#4a2c18');   // 망대 난간
    PX.rect(x, x1, top - 24, x2 - x1, 3, '#6a4428');
    PX.rect(x, x1, top - 24, x2 - x1, 1, '#b07e50');
    PX.rect(x, x1, top - 12, x2 - x1, 2, '#4a2c18');
    const px = x2 - 6;   // 신호 등롱 · 붉은 깃발
    PX.rect(x, px - 1, top - 66, 3, 42, '#3a2214');
    PX.poly(x, [[px + 2, top - 64], [px + 28, top - 58], [px + 2, top - 50]], '#a8242a');
    PX.rect(x, px + 2, top - 64, 26, 1, '#d84a3a');
    PX.rect(x, px - 5, top - 42, 9, 12, '#3a2414');
    PX.rect(x, px - 3, top - 40, 5, 8, '#ffb060');
    this.hangLanterns.push({ x: px, y: top - 36, big: true });
  }

  // 증기 승강판 (정적 부분): 쇠 안내 기둥 둘 · 위 도르래 들보 · 바닥에 묻힌 피스톤 통 · 표시등 판
  drawLiftStatic(x, l, gy) {
    const { x1, x2, top } = l, rt = top - 46, cx = Math.round((x1 + x2) / 2);
    for (let yy = rt + 20; yy + 40 <= gy - 10; yy += 44) {   // 승강로 뒤 X자 쇠 버팀
      PX.line(x, x1 - 3, yy, x2 + 3, yy + 40, '#2a2430', 2);
      PX.line(x, x2 + 3, yy, x1 - 3, yy + 40, '#2a2430', 2);
    }
    for (const rx of [x1 - 8, x2 + 3]) {   // 안내 기둥 (황동 띠를 감은 쇠기둥)
      PX.rect(x, rx, rt, 5, gy - rt, '#4a4054');
      PX.rect(x, rx, rt, 1, gy - rt, '#8a7e9a');
      PX.rect(x, rx + 4, rt, 1, gy - rt, '#16121a');
      for (let yy = rt + 10; yy < gy; yy += 18) { PX.rect(x, rx - 1, yy, 7, 2, EC.brassDk); PX.rect(x, rx - 1, yy, 7, 1, EC.brass); }
    }
    PX.rect(x, x1 - 12, rt - 6, x2 - x1 + 24, 8, EC.brassDk);
    PX.rect(x, x1 - 12, rt - 6, x2 - x1 + 24, 2, EC.brassHi);
    PX.rect(x, x1 - 12, rt + 1, x2 - x1 + 24, 1, '#1a1008');
    PX.circle(x, cx, rt + 7, 8, '#3a3242');
    PX.circle(x, cx, rt + 7, 5, EC.brassDk);
    PX.circle(x, cx, rt + 7, 2, EC.brassHi);
    PX.rect(x, x1 - 4, gy, x2 - x1 + 8, 24, '#0c080c');
    shadeBands(x, cx - 12, gy + 2, 24, 22, BRASS_BAND);
    PX.rect(x, x1 - 6, gy, x2 - x1 + 12, 2, EC.brassDk);
    PX.rect(x, x2 + 9, gy - 62, 10, 18, '#2a1c0c');
    PX.rect(x, x2 + 9, gy - 62, 10, 1, EC.brass);
  }

  // 바깥 마당: 박석 · 장대석 기단 · 바닥 밑을 지나는 증기관 (분출 배관이 여기서 올라온다)
  drawCourtyard(x, x0, x1, gy) {
    const r = U.rng(6061), w = x1 - x0;
    PX.rect(x, x0, gy, w, 540 - gy, '#1a1520');
    for (let i = x0; i < x1;) {
      const sw = Math.min(r.int(24, 50), x1 - i), lit = r() < 0.5;
      PX.rect(x, i, gy + 1, sw - 1, 2, lit ? '#6a6276' : '#5c5468');
      PX.rect(x, i, gy + 3, sw - 1, 8, lit ? '#463e50' : '#403848');
      if (r() < 0.3 && sw > 12) PX.rect(x, i + r.int(3, sw - 8), gy + r.int(4, 8), 3, 1, '#2e2836');
      i += sw;
    }
    PX.rect(x, x0, gy, w, 1, '#8a82a2');
    PX.rect(x, x0, gy + 11, w, 2, '#1e1824');
    for (let yy = gy + 13, row = 0; yy < 540; yy += 13, row++) {
      PX.rect(x, x0, yy, w, 1, '#120e16');
      for (let i = x0 + (row % 2 ? 0 : 34); i < x1; i += 68) PX.rect(x, i, yy, 1, 13, '#120e16');
    }
    PX.rect(x, x0, gy + 14, w, 1, '#2a2432');
    const py = gy + 44;
    PX.rect(x, x0, py, w, 8, '#4a3418');
    PX.rect(x, x0, py, w, 2, '#8a6a32');
    PX.rect(x, x0, py + 6, w, 2, '#2a1c0c');
    for (let i = x0 + 40; i < x1; i += 160) { PX.rect(x, i, py - 2, 6, 12, '#6e5022'); PX.rect(x, i + 1, py - 1, 1, 10, '#b8893a'); }
  }

  // ── 여러 층 (마당 · 지하) ──────────────────────────────
  // 마당 덩어리: 윗면은 박석 마당(옛 바닥 그림 그대로 — 윗면에서 84px), 그 아래는 장대석을 쌓은 기단.
  // 구덩이 · 계곡 쪽으로 드러난 옆면에는 모서리 귓돌. 밑이 배수로(bottom이 맨 아래 바닥보다 위)면 아랫면에 쇠테 인방
  drawYard(x, s) {
    const { x1, x2, top } = s, bottom = s.bottom == null ? this.groundY : s.bottom, y0 = top + 84;
    this.drawAt(x, top - 456, () => this.drawCourtyard(x, x1, x2, 456));
    if (bottom > y0) this.ashlar(x, x1, x2, y0, Math.min(bottom, this.height), U.rng(x1 + 5));
    for (const [ex, f] of [[x1, 1], [x2, -1]]) {   // 드러난 옆면: 장대석 귓돌 · 그늘
      if (ex <= this.minX || ex >= this.maxX) continue;
      for (let yy = top + 14, k = 0; yy < bottom - 4; yy += 26, k++) {
        const bw = k % 2 ? 22 : 34, bx = f > 0 ? ex : ex - bw;
        PX.rect(x, bx, yy, bw, 25, '#4e4656');
        PX.rect(x, bx, yy, bw, 1, '#7a7086');
        PX.rect(x, f > 0 ? ex : ex - 2, yy, 2, 25, f > 0 ? '#8a82a2' : '#2a2430');
      }
    }
    if (bottom < this.groundY) {
      PX.rect(x, x1, bottom - 10, x2 - x1, 10, '#2a2430');
      PX.rect(x, x1, bottom - 10, x2 - x1, 2, '#4a4054');
      PX.rect(x, x1, bottom - 1, x2 - x1, 1, '#0c080c');
      for (let i = x1 + 8; i < x2; i += 22) PX.rect(x, i, bottom - 6, 2, 2, '#6a5e78');
    }
  }

  // 장대석 기단 (마당 밑): 길쭉한 돌이 켜켜이 쌓였고 아래로 갈수록 어둡다
  ashlar(x, x1, x2, y0, y1, r) {
    PX.rect(x, x1, y0, x2 - x1, y1 - y0, '#16121a');
    for (let yy = y0, row = 0; yy < y1; yy += 22, row++) {
      const k = (yy - y0) / Math.max(1, y1 - y0), hh = Math.min(21, y1 - yy);
      const C = k < 0.35 ? ['#3a3442', '#352f3c', '#403848'] : k < 0.7 ? ['#2c2834', '#28232f', '#312b38'] : ['#211d27', '#1d1922', '#25202b'];
      for (let i = x1 - (row % 2 ? 36 : 0); i < x2;) {
        const bw = r.int(52, 92), a = Math.max(x1, i), b = Math.min(x2, i + bw - 1);
        if (b > a) {
          PX.rect(x, a, yy, b - a, hh, r.pick(C));
          PX.rect(x, a, yy, b - a, 1, k < 0.5 ? '#4e4656' : '#3a3440');
        }
        i += bw;
      }
    }
  }

  // 지하 뒷벽 (그림만): pit 보일러 · 방화벽 구덩이와 승강로 — 그을린 벽돌 옹벽 · 배수관
  //  culvert 배수로 — 홍예 갈비뼈가 이어지는 벽돌 굴 · 바닥 도랑 / gorge 금천 계곡 — 층진 바위벽 · 물이끼
  //  coal 탄고 구덩이 — 석탄 가루에 검게 그을린 벽돌 · 투탄 홈통
  drawUnderBack(x, b) {
    const { x1, x2, y1, y2, kind } = b, w = x2 - x1, r = U.rng(x1 * 3 + y1);
    if (kind === 'gorge') {
      PX.rect(x, x1, y1, w, y2 - y1, '#17131c');
      for (let yy = y1 + 10; yy < y2; yy += r.int(18, 34)) {   // 층진 바위
        let i = x1;
        while (i < x2) {
          const sw = r.int(40, 130), sh = r.int(6, 14);
          PX.rect(x, i, yy, Math.min(sw, x2 - i), sh, r.pick(['#231d29', '#1e1924', '#2a2330']));
          PX.rect(x, i, yy, Math.min(sw, x2 - i), 1, '#3a3244');
          i += sw + r.int(0, 30);
        }
      }
      for (let i = x1 + 20; i < x2; i += r.int(30, 70)) PX.rect(x, i, y2 - r.int(20, 70), r.int(3, 8), r.int(10, 40), '#1e3a30');   // 물이끼
      this.soot(x, x1, x2, y1, y2, 0, 0.55);
      return;
    }
    const C = kind === 'coal' ? { mortar: '#0e0a0c', a: '#2a1e1e', b: '#241a1a', c: '#1e1616', hi: '#342626' }
      : kind === 'culvert' ? { mortar: '#0c0a0e', a: '#262030', b: '#221c2a', c: '#1c1824', hi: '#302a3a' }
        : { mortar: '#120a0a', a: '#2e1c18', b: '#281816', c: '#221412', hi: '#3a241e' };
    this.brickBody(x, x1, x2, y1, y2, r, 0.04, C);
    if (kind === 'culvert') {
      for (let i = x1 + 60; i < x2 - 20; i += 150) {   // 홍예 갈비뼈
        PX.rect(x, i, y1, 14, y2 - y1, '#3a3242');
        PX.rect(x, i, y1, 2, y2 - y1, '#5a4e68');
        PX.rect(x, i + 12, y1, 2, y2 - y1, '#16121a');
      }
      PX.rect(x, x1, y2 - 14, w, 6, '#0a0c10');   // 바닥 도랑 · 물빛
      for (let i = x1 + 4; i < x2; i += r.int(10, 24)) PX.rect(x, i, y2 - 12, r.int(3, 8), 1, '#3a4a5a');
      this.soot(x, x1, x2, y1, y1 + 60, 0.7, 0);
    } else if (kind === 'coal') {
      for (let i = x1 + 90; i < x2 - 60; i += 260) {   // 투탄 홈통
        PX.poly(x, [[i, y1 + 6], [i + 26, y1 + 6], [i + 46, y1 + 120], [i + 20, y1 + 120]], '#2a2430');
        PX.line(x, i + 2, y1 + 6, i + 22, y1 + 120, '#4a4054', 1);
      }
      this.soot(x, x1, x2, y1, y2, 0.2, 0.75);
    } else {
      for (let i = x1 + 30; i < x2 - 10; i += 120) {   // 옹벽 배수관
        PX.rect(x, i, y1 + 40, 10, y2 - y1 - 40, '#3a2a1c');
        PX.rect(x, i, y1 + 40, 2, y2 - y1 - 40, '#6a4a2a');
        for (let yy = y1 + 60; yy < y2; yy += 46) PX.rect(x, i - 2, yy, 14, 3, EC.brassDk);
      }
      this.soot(x, x1, x2, y1, y2, 0.15, 0.6);
    }
  }

  // 기관실 바깥 몸채: 기관실 천장(아랫면) 위로 솟은 붉은 벽돌 몸채 · 높은 아치창 · 기와지붕 · 큰 굴뚝
  drawEngineHouse(x, s) {
    const { x1, x2, top, bottom: b } = s, w = x2 - x1, r = U.rng(x1 + 404);
    const wt = top + 34;
    this.brickBody(x, x1, x2, wt, b, r, 0.03, { mortar: '#1e0c0a', a: '#4a2620', b: '#42221c', c: '#3a1e18', hi: '#5a3026' });
    this.soot(x, x1, x2, wt, b, 0.3, 0.7);
    for (let i = x1 + 70; i < x2 - 90; i += 150) {   // 아치창 (기관실 불빛)
      const wy = wt + 60, wh = b - wy - 70;
      PX.rect(x, i, wy, 44, wh, '#120806');
      PX.circle(x, i + 22, wy, 22, '#120806');
      PX.rect(x, i + 4, wy + 2, 36, wh - 4, r() < 0.6 ? '#7a3a18' : '#3a1a10');
      PX.rect(x, i + 21, wy - 18, 2, wh + 16, '#1e0e08');
      for (let yy = wy + 18; yy < wy + wh; yy += 26) PX.rect(x, i + 4, yy, 36, 2, '#1e0e08');
      PX.rect(x, i - 4, wy + wh, 52, 5, '#4e4656');
      PX.rect(x, i - 4, wy + wh, 52, 1, '#7a7086');
    }
    for (const yy of [wt + 30, b - 30]) {   // 띠돌
      PX.rect(x, x1, yy, w, 6, '#4e4656');
      PX.rect(x, x1, yy, w, 1, '#7a7086');
    }
    PX.rect(x, x1, b - 6, w, 6, '#2a2430');   // 기관실 천장 들보
    PX.rect(x, x1, b - 6, w, 1, '#4a4054');
    const cx = x1 + Math.round(w * 0.72);   // 큰 굴뚝
    shadeBands(x, cx - 22, top - 150, 44, 190, IRON_COL);
    for (let yy = top - 130; yy < top + 30; yy += 40) shadeBands(x, cx - 25, yy, 50, 5, BRASS_BAND);
    PX.rect(x, cx - 28, top - 158, 56, 10, '#2a2430');
    PX.rect(x, cx - 28, top - 158, 56, 2, '#5a4e68');
    roofPoly(x, Math.round((x1 + x2) / 2), wt, w + 50, 34, EC.tile, EC.tileHi);
    PX.rect(x, x1 - 16, wt, w + 32, 3, '#0e0a10');
  }

  // 증기기관실: 그을린 벽돌 벽 · 쇠기둥 · 천장 트러스 · 리벳 박은 철판 바닥 · 오른쪽 끝 석벽
  drawEngineRoom(x, x0, x1, gy) {
    const w = x1 - x0, r = U.rng(4242);
    PX.rect(x, x0, 0, w, gy, '#26150f');
    for (let yy = 28, row = 0; yy < gy; yy += 10, row++) {
      PX.rect(x, x0, yy, w, 1, '#170b08');
      for (let i = x0 + (row % 2 ? 0 : 12); i < x1; i += 24) {
        PX.rect(x, i, yy + 1, 1, 9, '#170b08');
        if (r() < 0.16) PX.rect(x, i + 1, yy + 1, 23, 9, r() < 0.5 ? '#301a12' : '#1e100b');
      }
    }
    const g = x.createLinearGradient(0, 0, 0, gy);
    g.addColorStop(0, 'rgba(6,3,8,0.9)');
    g.addColorStop(0.4, 'rgba(6,3,8,0.4)');
    g.addColorStop(0.85, 'rgba(6,3,8,0.05)');
    g.addColorStop(1, 'rgba(6,3,8,0.35)');
    x.fillStyle = g;
    x.fillRect(x0, 0, w, gy);
    for (const px of [x0 + 36, x0 + 186]) {
      shadeBands(x, px, 0, 18, gy, ['#1a161e', '#3a3242', '#2a2430', '#1e1a24', '#110d14']);
      for (let yy = 40; yy < gy; yy += 26) { PX.rect(x, px + 4, yy, 2, 2, '#5a4e60'); PX.rect(x, px + 12, yy, 2, 2, '#5a4e60'); }
      PX.rect(x, px - 4, gy - 12, 26, 12, '#2a2430');
      PX.rect(x, px - 4, gy - 12, 26, 1, '#4a4054');
    }
    // 붉은 깃발 (해 문양) — 왕실 제어 장치의 방
    const bxn = x0 + 100, bt = 52, bh = 170;
    PX.rect(x, bxn - 5, bt, 42, 4, '#3a2214');
    PX.rect(x, bxn, bt + 4, 32, bh, '#561416');
    PX.rect(x, bxn, bt + 4, 2, bh, '#741e1c');
    PX.rect(x, bxn + 3, bt + 4, 1, bh, '#7a5a2a');
    PX.rect(x, bxn + 28, bt + 4, 1, bh, '#7a5a2a');
    PX.circle(x, bxn + 16, bt + 46, 9, '#8a6a2a');
    PX.circle(x, bxn + 16, bt + 46, 7, '#561416');
    PX.circle(x, bxn + 16, bt + 46, 4, '#a07a32');
    for (let k = bt + 70; k < bt + bh - 10; k += 22) PX.rect(x, bxn + 10, k, 12, 2, '#6e2a20');
    PX.poly(x, [[bxn, bt + 4 + bh], [bxn + 32, bt + 4 + bh], [bxn + 32, bt + bh + 14], [bxn + 16, bt + bh + 6], [bxn, bt + bh + 14]], '#561416');
    // 벽 압력계 판
    const gx = x0 + 150, gp = 250;
    PX.rect(x, gx - 4, gp - 20, 44, 40, '#2a1c0c');
    PX.rect(x, gx - 4, gp - 20, 44, 1, EC.brass);
    for (const [cx, cy] of [[gx + 8, gp - 6], [gx + 28, gp - 6], [gx + 18, gp + 10]]) {
      PX.circle(x, cx, cy, 7, EC.brassDk);
      PX.circle(x, cx, cy, 5, '#cfc4a8');
      PX.line(x, cx, cy, cx + 3, cy - 3, '#5a1010', 1);
    }
    // 천장 트러스 · 매달린 쇠 등
    PX.rect(x, x0, 0, w, 26, '#141016');
    for (let i = x0; i < x1; i += 40) { PX.line(x, i, 25, i + 20, 4, '#2a2430', 2); PX.line(x, i + 20, 4, i + 40, 25, '#2a2430', 2); }
    PX.rect(x, x0, 2, w, 3, '#2a2430');
    PX.rect(x, x0, 26, w, 4, '#2a2430');
    PX.rect(x, x0, 26, w, 1, '#4a4054');
    for (const lx of [x0 + 160, x0 + 330]) {
      PX.rect(x, lx, 30, 1, 86, '#3a3242');
      PX.rect(x, lx - 6, 116, 13, 3, EC.brass);
      PX.rect(x, lx - 5, 119, 11, 12, '#3a2414');
      PX.rect(x, lx - 3, 120, 7, 10, '#ffcf7a');
      PX.rect(x, lx - 5, 119, 1, 12, EC.brassHi);
      PX.rect(x, lx + 5, 119, 1, 12, EC.brassDk);
      PX.rect(x, lx - 6, 131, 13, 3, EC.brass);
      this.hangLanterns.push({ x: lx, y: 125, big: true });
    }
    // 바닥 철판
    PX.rect(x, x0, gy, w, 540 - gy, '#141016');
    for (let i = x0; i < x1; i += 48) {
      PX.rect(x, i, gy, 47, 12, '#3a3242');
      PX.rect(x, i, gy, 47, 1, '#6a5e78');
      PX.rect(x, i + 3, gy + 4, 2, 2, '#7a6e88');
      PX.rect(x, i + 42, gy + 4, 2, 2, '#7a6e88');
    }
    PX.rect(x, x0, gy + 12, w, 3, EC.brassDk);
    PX.rect(x, x0, gy + 12, w, 1, EC.brass);
    for (let yy = gy + 15; yy < 540; yy += 16) PX.rect(x, x0, yy, w, 1, '#0c0a0e');
    for (let i = x0 + 20; i < x1; i += 96) { PX.rect(x, i, gy + 24, 30, 30, '#1c171f'); PX.circle(x, i + 15, gy + 39, 9, '#2a2430'); }
    // 맵 오른쪽 끝 석벽
    const rx = this.maxX;
    PX.rect(x, rx, 0, x1 - rx, 540, '#1a1214');
    for (let yy = 0, row = 0; yy < 540; yy += 22, row++) {
      PX.rect(x, rx, yy, x1 - rx, 1, '#0e0a0c');
      for (let i = rx + (row % 2 ? 0 : 20); i < x1; i += 40) PX.rect(x, i, yy, 1, 22, '#0e0a0c');
    }
    PX.rect(x, rx, 0, 3, 540, '#2e2428');
  }

  // 기관실 출입구 — 두꺼운 돌 문설주 · 인방 · 바깥 처마 · 현판
  drawDoorway(x, dx, gy) {
    roofPoly(x, dx - 46, 78, 120, 34, '#1c1a26', '#3a3648');
    PX.rect(x, dx - 100, 78, 130, 6, '#2a1810');
    shadeBands(x, dx - 16, 78, 34, gy - 78, ['#2e2830', '#4a4250', '#5a5262', '#4a4250', '#3a3440', '#24202a']);
    for (let yy = 110; yy < gy; yy += 38) PX.rect(x, dx - 16, yy, 34, 1, '#1e1a22');
    PX.rect(x, dx - 22, gy - 14, 46, 14, '#3a3440');
    PX.rect(x, dx - 22, gy - 14, 46, 1, '#6a6276');
    PX.rect(x, dx - 24, 82, 50, 18, '#3a2a1a');
    PX.rect(x, dx - 24, 82, 50, 1, '#6a4a2a');
    // 현판: 심장부의 '心'
    PX.rect(x, dx - 36, 102, 26, 24, '#1e120a');
    PX.rect(x, dx - 35, 103, 24, 22, '#3a2410');
    PX.rect(x, dx - 36, 102, 26, 1, EC.goldHi);
    pixelGlyph(x, '心', dx - 23, 114, 15, EC.goldHi);
  }

  // 환풍구: 천장에서 내려오는 굵은 덕트 · 루버 창 상자(안의 팬과 날개는 drawProps) · 명판 · 받침
  drawVentStatic(x, v, gy) {
    const cx = v.x, gt = gy - 156, gb = gy - 36;
    shadeBands(x, cx - 30, 28, 60, gt - 28, IRON_COL);
    for (let yy = 60; yy < gt - 10; yy += 46) {
      shadeBands(x, cx - 34, yy, 68, 6, IRON_COL);
      for (let i = cx - 30; i < cx + 30; i += 8) PX.rect(x, i, yy + 2, 2, 2, '#7a6e88');
    }
    // 천장 관: 덕트 ↔ 증기기관
    const E = this.E, k = E.fx + 74;
    PX.rect(x, cx + 30, 38, k - cx - 30, 12, '#4a3418');
    PX.rect(x, cx + 30, 38, k - cx - 30, 2, '#9a7238');
    PX.rect(x, cx + 30, 48, k - cx - 30, 2, '#2a1c0c');
    PX.rect(x, k, 38, 12, 140, '#4a3418');
    PX.rect(x, k, 38, 2, 140, '#9a7238');
    PX.rect(x, k, 166, E.bx - k, 12, '#4a3418');
    PX.rect(x, k, 166, E.bx - k, 2, '#9a7238');
    for (const [fx, fy, fw, fh] of [[cx + 60, 35, 5, 18], [cx + 140, 35, 5, 18], [k - 3, 90, 18, 5], [k + 46, 163, 5, 18]]) PX.rect(x, fx, fy, fw, fh, EC.brass);
    // 루버 창 상자
    PX.rect(x, cx - 46, gt - 2, 92, gb - gt + 4, '#2a1c0c');
    PX.rect(x, cx - 44, gt, 88, gb - gt, EC.brassDk);
    PX.rect(x, cx - 44, gt, 88, 2, EC.brassHi);
    PX.rect(x, cx - 44, gt, 2, gb - gt, EC.brass);
    PX.rect(x, cx - 38, gt + 6, 76, gb - gt - 12, '#0a070a');
    for (const [bx, by] of [[cx - 41, gt + 3], [cx + 39, gt + 3], [cx - 41, gb - 5], [cx + 39, gb - 5]]) PX.rect(x, bx, by, 2, 2, EC.brassHi);
    // 명판: 바람(김) 무늬 세 줄
    PX.rect(x, cx - 24, gt - 24, 48, 18, '#1e120a');
    PX.rect(x, cx - 23, gt - 23, 46, 16, '#3a2410');
    PX.rect(x, cx - 24, gt - 24, 48, 1, EC.goldHi);
    for (const [yy, ph] of [[gt - 20, 0], [gt - 15, 2], [gt - 10, 0]]) {
      for (let i = 0; i < 32; i++) PX.rect(x, cx - 16 + i, yy + Math.round(Math.sin((i + ph) * 0.55) * 1.4), 1, 2, EC.goldHi);
    }
    // 받침
    PX.rect(x, cx - 48, gb, 96, gy - gb, '#1e1a22');
    PX.rect(x, cx - 48, gb, 96, 2, '#4a4054');
    for (let i = cx - 42; i < cx + 44; i += 14) PX.rect(x, i, gb + 8, 3, 3, '#5a4e60');
    // 밸브 핸들 축
    PX.rect(x, cx + 44, gy - 104, 10, 8, EC.brassDk);
    PX.rect(x, cx + 44, gy - 104, 10, 1, EC.brassHi);
  }

  // 증기기관(정적 부분): 기초 · 굴뚝 · 구리 보일러 · 화실 · 압력계 · 왕실 문장 · 플라이휠 받침 · 실린더 · 핵심 부품 받침
  drawEngineStatic(x, gy) {
    const E = this.E, c = this.D.engine.core, bx = E.bx, bw = E.bw, bt = E.btop, bb = gy - 36;
    // 굴뚝
    shadeBands(x, bx + 34, 0, 36, bt, IRON_COL);
    for (let yy = 36; yy < bt - 4; yy += 34) shadeBands(x, bx + 31, yy, 42, 5, BRASS_BAND);
    // 보일러 몸통 + 둥근 머리
    shadeBands(x, bx, bt + 22, bw, bb - bt - 22, BOILER);
    for (let yy = 0; yy < 22; yy++) {
      const k = (22 - yy) / 22, hw = Math.round((bw / 2) * Math.sqrt(1 - k * k));
      shadeBands(x, bx + bw / 2 - hw, bt + yy, hw * 2, 1, BOILER);
    }
    for (let yy = bt + 44; yy < bb - 10; yy += 58) {
      shadeBands(x, bx - 2, yy, bw + 4, 6, BRASS_BAND);
      for (let i = bx + 4; i < bx + bw - 2; i += 9) PX.rect(x, i, yy + 2, 2, 2, '#f0d088');
    }
    // 왕실 문장 (붉은 해)
    const ex = bx + bw / 2, ey = bt + 74;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      PX.line(x, ex + Math.cos(a) * 14, ey + Math.sin(a) * 14, ex + Math.cos(a) * 20, ey + Math.sin(a) * 20, EC.goldHi, 2);
    }
    PX.circle(x, ex, ey, 13, EC.goldDk);
    PX.circle(x, ex, ey, 11, '#a01a20');
    PX.circle(x, ex - 3, ey - 3, 4, '#d8302a');
    // 압력계
    const [gx, gg] = E.gauge;
    PX.circle(x, gx, gg, 13, '#2a1c0c');
    PX.circle(x, gx, gg, 11, EC.brass);
    PX.circle(x, gx, gg, 9, '#d8ccb0');
    for (let k = 0; k < 8; k++) {
      const a = -Math.PI * 1.25 + (k / 7) * Math.PI * 1.5;
      PX.rect(x, gx + Math.cos(a) * 7, gg + Math.sin(a) * 7, 1, 1, k >= 6 ? '#c01a1a' : '#2a1c0c');
    }
    // 화실 문 (불빛은 drawPropLights)
    PX.rect(x, bx + 24, bb - 48, 56, 44, '#120a08');
    PX.rect(x, bx + 28, bb - 44, 48, 36, '#5a1e0c');
    PX.rect(x, bx + 32, bb - 38, 40, 28, '#a8481a');
    PX.rect(x, bx + 38, bb - 30, 28, 14, '#e8902a');
    for (let i = bx + 30; i < bx + 76; i += 6) PX.rect(x, i, bb - 44, 2, 36, '#1e0e08');
    PX.rect(x, bx + 22, bb - 50, 60, 3, EC.brass);
    // 기초
    PX.rect(x, E.fx - 60, bb, 330, 36, '#1c1820');
    PX.rect(x, E.fx - 60, bb, 330, 2, '#4a4054');
    for (let i = E.fx - 54; i < E.fx + 266; i += 22) PX.rect(x, i, bb + 6, 2, 2, '#6a5e78');
    PX.rect(x, E.fx - 60, gy - 8, 330, 8, '#120e14');
    // 플라이휠 받침 (A자 틀)
    PX.line(x, E.fx - 38, bb, E.fx, E.fy, '#1e1a24', 8);
    PX.line(x, E.fx + 38, bb, E.fx, E.fy, '#1e1a24', 8);
    PX.line(x, E.fx - 37, bb, E.fx + 1, E.fy, '#3a3242', 2);
    PX.rect(x, E.fx - 26, bb - 46, 52, 5, '#2a2430');
    // 크로스헤드 안내 레일 · 실린더
    const [cx0, cy0, cw, ch] = E.cyl;
    PX.rect(x, E.fx + 54, E.fy - 9, cx0 - E.fx - 54, 3, '#4a4054');
    PX.rect(x, E.fx + 54, E.fy + 7, cx0 - E.fx - 54, 3, '#4a4054');
    PX.rect(x, E.fx + 54, E.fy - 12, 4, 26, '#2a2430');
    shadeBands(x, cx0, cy0, cw, ch, ['#2a2430', '#4a4054', '#5e5468', '#4a4054', '#2e2834', '#1e1a24']);
    PX.rect(x, cx0 - 3, cy0 - 3, 4, ch + 6, EC.brass);
    PX.rect(x, cx0 + cw - 1, cy0 - 3, 4, ch + 6, EC.brass);
    PX.rect(x, cx0 + 10, cy0 - 8, 10, 6, EC.brassDk);
    PX.rect(x, cx0 + cw + 3, cy0 + 6, bx - cx0 - cw - 3, 8, EC.brassDk);
    // 핵심 부품 받침 (황동 고리) + 보일러로 이어진 관
    PX.rect(x, c.x + 14, c.y - 15, bx - c.x - 12, 7, EC.brassDk);
    PX.rect(x, c.x + 14, c.y - 15, bx - c.x - 12, 2, EC.brassHi);
    PX.rect(x, c.x + 14, c.y + 9, bx - c.x - 12, 7, EC.brassDk);
    PX.rect(x, c.x + 14, c.y + 9, bx - c.x - 12, 2, EC.brassHi);
    PX.circle(x, c.x, c.y, 25, '#2a1c0c');
    PX.circle(x, c.x, c.y, 23, EC.brass);
    PX.circle(x, c.x - 1, c.y - 1, 21, EC.brassHi);
    PX.circle(x, c.x, c.y, 20, EC.brassDk);
    PX.circle(x, c.x, c.y, 17, '#0c0608');
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + 0.4;
      PX.rect(x, c.x + Math.cos(a) * 21 - 1, c.y + Math.sin(a) * 21 - 1, 2, 2, '#f0d088');
    }
  }

  // 바닥 환기 격자 (바닥 증기가 피어오르는 곳)
  drawFloorGrate(x, vx, gy, inside) {
    PX.rect(x, vx - 16, gy + 2, 32, 9, '#0c080c');
    for (let k = vx - 13; k < vx + 13; k += 4) PX.rect(x, k, gy + 2, 2, 9, inside ? '#5a4e60' : '#5e4420');
    PX.rect(x, vx - 17, gy + 1, 34, 1, inside ? '#7a6e88' : '#b8893a');
  }

  // 드므 (불을 막는 물을 담아 두는 청동 그릇)
  drawDeumeu(x, dx, gy) {
    PX.rect(x, dx - 30, gy - 8, 60, 8, '#4a4250');
    PX.rect(x, dx - 30, gy - 8, 60, 1, '#6e6478');
    PX.poly(x, [[dx - 28, gy - 42], [dx + 28, gy - 42], [dx + 22, gy - 12], [dx - 22, gy - 12]], '#3a4a3a');
    PX.poly(x, [[dx - 26, gy - 40], [dx - 10, gy - 40], [dx - 8, gy - 14], [dx - 20, gy - 14]], '#4e6250');
    PX.rect(x, dx - 31, gy - 45, 62, 4, '#5a6e58');
    PX.rect(x, dx - 31, gy - 45, 62, 1, '#7a907a');
    for (const s of [-1, 1]) { PX.circle(x, dx + s * 18, gy - 28, 4, '#2a3a2a'); PX.circle(x, dx + s * 18, gy - 28, 2, '#5a6e58'); }
    PX.rect(x, dx - 6, gy - 32, 12, 2, EC.goldDk);
  }

  // 무너진 회랑의 부러진 기둥 (마루는 drawCrumble이 그린다)
  drawStumps(x, gy) {
    for (const [sx, top] of this.D.stumps || []) {
      PX.rect(x, sx - 8, top, 16, gy - top, EC.lac);
      PX.rect(x, sx - 8, top, 3, gy - top, EC.lacHi);
      PX.rect(x, sx + 5, top, 3, gy - top, EC.lacDk);
      PX.poly(x, [[sx - 8, top + 1], [sx - 5, top - 8], [sx - 1, top - 2], [sx + 3, top - 12], [sx + 8, top + 1]], EC.lac);
      PX.rect(x, sx + 2, top - 11, 1, 9, '#d8a070');
      PX.rect(x, sx - 12, gy - 8, 24, 8, '#4e4656');
      PX.rect(x, sx - 12, gy - 8, 24, 1, '#6e6478');
    }
  }

  // 위층 회랑: 둥근 붉은 기둥 · 단청 띠 · 계자난간 · 아래에 청사초롱 (맵 3과 같은 양식)
  drawGallery(x, p, gy) {
    const y = p.y, len = p.x2 - p.x1, sup = p.pillars;
    for (let i = 0; i < sup.length - 1; i++) drawChungsa(x, Math.round((sup[i] + sup[i + 1]) / 2), y + 15, 8, this.hangLanterns);
    for (const sx of sup) {
      PX.rect(x, sx - 8, y + 14, 16, gy - y - 14, EC.lac);
      PX.rect(x, sx - 8, y + 14, 3, gy - y - 14, EC.lacHi);
      PX.rect(x, sx - 3, y + 14, 2, gy - y - 14, EC.lacMid);
      PX.rect(x, sx + 5, y + 14, 3, gy - y - 14, EC.lacDk);
      PX.rect(x, sx - 10, y + 14, 20, 7, EC.green);
      PX.rect(x, sx - 10, y + 14, 20, 1, EC.greenHi);
      PX.rect(x, sx - 10, y + 19, 20, 2, EC.gold);
      PX.rect(x, sx - 12, gy - 8, 24, 8, '#4e4656');
      PX.rect(x, sx - 12, gy - 8, 24, 1, '#6e6478');
      PX.poly(x, [[sx - 8, y + 14], [sx - 22, y + 14], [sx - 8, y + 30]], EC.greenDk);
      PX.poly(x, [[sx + 8, y + 14], [sx + 22, y + 14], [sx + 8, y + 30]], EC.greenDk);
    }
    for (let i = p.x1 + 3; i < p.x2 - 3; i += 7) PX.rect(x, i, y - 14, 2, 12, EC.lacDk);
    PX.rect(x, p.x1, y - 15, len, 2, EC.lac);
    for (let i = p.x1; i <= p.x2; i += 40) {
      const px = Math.min(i, p.x2 - 4);
      PX.rect(x, px, y - 26, 4, 26, EC.lac);
      PX.rect(x, px, y - 26, 1, 26, EC.lacHi);
      PX.rect(x, px - 1, y - 29, 6, 3, EC.goldHi);
    }
    PX.rect(x, p.x1, y - 24, len, 3, EC.lacMid);
    PX.rect(x, p.x1, y - 24, len, 1, EC.lacHi);
    PX.rect(x, p.x1, y, len, 2, EC.floorHi);
    PX.rect(x, p.x1, y + 2, len, 2, EC.floorMid);
    PX.rect(x, p.x1, y + 4, len, 6, EC.floor);
    for (let i = p.x1; i < p.x2; i += 24) PX.rect(x, i, y + 4, 1, 6, EC.seam);
    PX.rect(x, p.x1, y + 10, len, 4, EC.green);
    for (let i = p.x1 + 6; i < p.x2 - 4; i += 16) PX.rect(x, i, y + 11, 6, 2, EC.red);
    PX.rect(x, p.x1, y + 14, len, 1, '#120804');
    PX.rect(x, p.x1 - 6, y - 2, 6, 16, EC.lac);
    if (p.broken) {   // 무너진 쪽 끝: 부러진 귀틀
      PX.poly(x, [[p.x2, y], [p.x2 + 10, y + 3], [p.x2 + 4, y + 7], [p.x2 + 12, y + 12], [p.x2, y + 14]], EC.floorMid);
      PX.rect(x, p.x2 + 2, y + 1, 7, 1, EC.floorHi);
    } else PX.rect(x, p.x2, y - 2, 6, 16, EC.lac);
  }

  // ── 가로막는 장애물 (solids) ───────────────────────────
  // gy: 그 덩어리 그림의 바닥 (없으면 마당). 하늘까지 막힌 벽(윗단 · 문루 · 2층 행각 · 기화창 · 탄고 윗단)은
  // 옛 그림의 아랫면 높이(ref)가 그대로 오도록 옮겨 그리고, 그 위는 sky0까지 이어 그린다
  drawSolidAt(x, s) {
    const gy = s.gy == null ? this.Y : s.gy;
    const ref = { wallTop: 46, gateLoft: 62, loft: 270, duct: 276, coalWallTop: 110 }[s.kind];
    if (ref == null) return this.drawSolid(x, s, gy);
    this.drawAt(x, s.bottom - ref, (dy) => this.drawSolid(x, this.local(s, dy), gy - dy));
  }

  drawSolid(x, s, gy) {
    switch (s.kind) {
      case 'ruin': return this.drawRuin(x, s, gy);
      case 'breach': return this.drawBreach(x, s, gy);
      case 'wallTop': return this.drawWallTop(x, s);
      case 'gate': return this.drawJungmun(x, s, gy);
      case 'gateLoft': return this.drawMunru(x, s);
      case 'loft': return this.drawLoft(x, s, gy);
      case 'stone': return this.drawStepStone(x, s, gy);
      case 'abut': return this.drawAbutment(x, s, gy);
      case 'pier': return this.drawPier(x, s, gy);
      case 'duct': return this.drawDuct(x, s, gy);
      case 'coalWall': return this.drawCoalWall(x, s, gy);
      case 'coalWallTop': return this.drawCoalWallTop(x, s);
    }
  }

  // 전돌 벽 몸통 (x1~x2, y0~y1): 7px 줄눈 · 군데군데 그을리거나 빠진(holes) 벽돌
  brickBody(x, x1, x2, y0, y1, r, holes = 0, C = { mortar: '#3a1e1a', a: '#6a3a30', b: '#5a3228', c: '#4a2a24', hi: '#7e4a3c' }) {
    PX.rect(x, x1, y0, x2 - x1, y1 - y0, C.mortar);
    for (let yy = y0 + 1, row = 0; yy < y1; yy += 7, row++) {
      const hh = Math.min(6, y1 - yy);
      for (let i = x1 + (row % 2 ? -7 : 0); i < x2; i += 14) {
        const a = Math.max(x1, i), b = Math.min(x2, i + 13);
        if (b <= a) continue;
        const v = r();
        if (v < holes) { PX.rect(x, a, yy, b - a, hh, '#140806'); continue; }
        PX.rect(x, a, yy, b - a, hh, v < 0.55 ? C.a : v < 0.85 ? C.b : C.c);
        PX.rect(x, a, yy, b - a, 1, C.hi);
      }
    }
  }

  // 그을음: y0에서 y1로 갈수록 옅어진다 (a0 → a1)
  soot(x, x1, x2, y0, y1, a0, a1) {
    const g = x.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, `rgba(12,4,6,${a0})`);
    g.addColorStop(1, `rgba(12,4,6,${a1})`);
    x.fillStyle = g;
    x.fillRect(x1, Math.min(y0, y1), x2 - x1, Math.abs(y1 - y0));
  }

  // 무너진 전각 벽 — 불탄 목조 뼈대가 드러난 채 부러져 선 전돌 벽. 빠진 벽돌 자리와 튀어나온 돌에
  // 손발이 걸린다 (벽타기). 부러진 윗단에 기와가 걸쳐 있고(윗면은 평평하게 밟힌다) 발치엔 돌·기와 더미
  drawRuin(x, s, gy) {
    const { x1, x2, top } = s, w = x2 - x1, r = U.rng(x1 * 3 + 17);
    PX.poly(x, [[x1 - 12, gy], [x1 - 4, gy - 44], [x2 + 4, gy - 38], [x2 + 12, gy]], '#2a2230');
    this.brickBody(x, x1, x2, top + 6, gy, r, 0.08);
    this.soot(x, x1, x2, top + 6, gy, 0.75, 0.08);
    const px = x1 + Math.round(w * 0.58);   // 타다 남은 기둥
    PX.rect(x, px, top + 16, 9, gy - top - 70, '#24140e');
    PX.rect(x, px, top + 16, 2, gy - top - 70, '#4a2a18');
    for (let yy = top + 30; yy < gy - 60; yy += 22) PX.rect(x, px + 2, yy, 5, 2, '#120a08');
    PX.poly(x, [[px, top + 16], [px + 3, top + 7], [px + 9, top + 16]], '#24140e');
    let cx = x1 + w * 0.28, cy = top + 22;   // 갈라진 금
    for (let k = 0; k < 9; k++) {
      const nx = cx + r.range(-9, 9), ny = cy + r.range(14, 26);
      PX.line(x, cx, cy, nx, ny, '#140806', 1);
      cx = nx; cy = ny;
    }
    for (const [fx, y0] of [[x1 - 3, top + 24], [x2 - 1, top + 38]]) {   // 양 옆면에 튀어나온 돌
      for (let yy = y0; yy < gy - 50; yy += r.int(24, 34)) {
        PX.rect(x, fx, yy, 4, 5, '#6e6478');
        PX.rect(x, fx, yy, 4, 1, '#9a90a8');
      }
    }
    PX.rect(x, x1 - 4, top, w + 8, 7, '#24222e');   // 부러진 윗단 · 걸친 기와
    PX.rect(x, x1 - 4, top, w + 8, 1, '#4a4660');
    for (let i = x1 - 4; i < x2 + 4; i += 9) PX.rect(x, i, top + 2, 1, 4, '#121018');
    PX.poly(x, [[x2 + 4, top], [x2 + 16, top + 10], [x2 + 12, top + 14], [x2 + 2, top + 7]], '#24222e');
    PX.poly(x, [[x1 - 4, top], [x1 - 14, top + 16], [x1 - 9, top + 18], [x1 - 1, top + 7]], '#24222e');
    for (let i = x1; i < x2 - 4; i += r.int(10, 18)) PX.rect(x, i, top - r.int(1, 3), r.int(4, 7), 3, r.pick(['#2e2c3a', '#3a3648']));
    for (let i = 0; i < 22; i++) {   // 발치 돌 · 기와 조각
      const sx = i % 2 ? r.range(x2 - 10, x2 + 12) : r.range(x1 - 12, x1 + 10), sy = r.range(gy - 30, gy - 4), sr = r.int(4, 9);
      PX.circle(x, sx, sy, sr, r.pick(['#3e3546', '#463c4e', '#352d3c', '#4e4456']));
      PX.rect(x, sx - sr + 2, sy - sr + 2, sr, 1, '#62586e');
    }
    for (let i = 0; i < 5; i++) {
      const tx = r.range(x1 - 16, x2 + 6), ty = r.range(gy - 22, gy - 6);
      PX.rect(x, tx, ty, 10, 4, EC.tile);
      PX.rect(x, tx, ty, 10, 1, EC.tileHi);
    }
  }

  // 방화벽 (아랫단): 장대석 기단 위 붉은 전돌 꽃담 — 손이 걸린다 (벽타기). 증기관이 터지며 윗부분이 무너져
  // 틈이 났다: 윗면(무너진 턱) ~ 윗담 아랫면 사이로만 넘어간다. 발치의 터진 증기관이 끓는 물을 도랑에 쏟는다
  drawBreach(x, s, gy) {
    const { x1, x2, top } = s, w = x2 - x1, r = U.rng(x1 + 991), cx = Math.round((x1 + x2) / 2);
    this.brickBody(x, x1, x2, top + 2, gy - 30, r, 0.03);
    for (let yy = gy - 30; yy < gy; yy += 15) {
      PX.rect(x, x1, yy, w, 14, '#5a5060');
      PX.rect(x, x1, yy, w, 1, '#7a7086');
      PX.rect(x, x1 + Math.round(w / 2), yy, 1, 14, '#3a3440');
    }
    for (const cy of [top + 120, top + 216]) {   // 꽃담 문양
      PX.circle(x, cx, cy, 11, '#d8c8b0');
      PX.circle(x, cx, cy, 9, '#6a3a30');
      PX.rect(x, cx - 1, cy - 8, 2, 16, '#d8c8b0');
      PX.rect(x, cx - 8, cy - 1, 16, 2, '#d8c8b0');
      PX.rect(x, cx - 4, cy - 4, 8, 8, '#d8c8b0');
      PX.rect(x, cx - 2, cy - 2, 4, 4, '#6a3a30');
    }
    PX.rect(x, x1, top + 2, 2, gy - 32 - top, '#8a6a64');
    PX.rect(x, x2 - 3, top + 2, 3, gy - 32 - top, '#1e1014');
    this.soot(x, x1, x2, top, top + 64, 0.85, 0);   // 무너진 턱 · 그을음
    for (let i = x1; i < x2; i += 6) PX.rect(x, i, top + r.int(0, 3), 5, 3, r.pick(['#5a3228', '#4a2a24', '#6a3a30']));
    PX.rect(x, x1, top, w, 1, '#8a5a48');
    PX.poly(x, [[x1, top], [x1 - 8, top + 6], [x1 - 4, top + 12], [x1, top + 10]], '#4a2a24');
    PX.poly(x, [[x2, top + 2], [x2 + 6, top + 9], [x2, top + 14]], '#4a2a24');
    const py = gy - 34;   // 터진 증기관 (김은 ambient)
    PX.rect(x, x2 - 2, py - 3, 4, 15, EC.brassDk);
    PX.rect(x, x2 + 2, py, 11, 9, '#4a3418');
    PX.rect(x, x2 + 2, py, 11, 2, EC.brassHi);
    PX.rect(x, x2 + 2, py + 7, 11, 2, '#2a1c0c');
    PX.poly(x, [[x2 + 13, py - 2], [x2 + 18, py + 1], [x2 + 15, py + 4], [x2 + 19, py + 8], [x2 + 13, py + 11]], '#5a3e1c');
  }

  // 방화벽 (윗담): 화면 위로 이어지는 높은 담 — 넘어갈 수 없다. 아랫면이 무너진 틈의 윗턱 (이빨처럼 빠진 전돌 · 그을음)
  drawWallTop(x, s) {
    const { x1, x2, bottom: b } = s, w = x2 - x1, r = U.rng(x1 + 4242), t0 = this.sky0;
    this.brickBody(x, x1, x2, t0, b, r, 0.02);
    PX.rect(x, x1, t0, 2, b - t0, '#8a6a64');
    PX.rect(x, x2 - 3, t0, 3, b - t0, '#1e1014');
    for (let fy = 10; fy > t0; fy -= 150) {   // 꽃담 띠 (위로 층마다)
      PX.rect(x, x1, fy, w, 6, '#d8c8b0');
      PX.rect(x, x1, fy + 1, w, 4, '#6a3a30');
      for (let i = x1 + 4; i < x2 - 3; i += 10) PX.rect(x, i, fy + 2, 3, 2, '#d8c8b0');
    }
    this.soot(x, x1, x2, b, b - 30, 0.9, 0);
    for (let i = x1; i < x2; i += 6) { const d = r.int(0, 5); if (d) x.clearRect(i, b - d, 5, d); }
  }

  // 중문 (아랫단): 굳게 닫힌 쇠 덧문 두 짝 — slickBelow 아래는 번들거리는 쇠라 붙을 수 없다.
  // 그 위 창방(단청)과 회색 전돌 벽은 손이 걸리고, 맨 위는 문루 마루 (윗면을 밟는다)
  drawJungmun(x, s, gy) {
    const { x1, x2, top } = s, w = x2 - x1, sb = s.slickBelow, mid = Math.round((x1 + x2) / 2), r = U.rng(x1 + 77);
    this.brickBody(x, x1, x2, top + 10, sb - 10, r, 0.04, { mortar: '#221c26', a: '#5a5060', b: '#4e4656', c: '#463e4e', hi: '#7a7086' });
    PX.rect(x, x1, top + 10, 2, sb - top - 20, '#8a8098');
    PX.rect(x, x2 - 3, top + 10, 3, sb - top - 20, '#1a1620');
    PX.rect(x, x1, sb - 10, w, 10, EC.green);   // 창방
    PX.rect(x, x1, sb - 10, w, 1, EC.greenHi);
    PX.rect(x, x1, sb - 2, w, 2, EC.goldDk);
    for (let i = x1 + 4; i < x2 - 10; i += 20) { PX.rect(x, i, sb - 8, 12, 5, EC.blue); PX.rect(x, i + 4, sb - 7, 4, 3, EC.red); }
    PX.rect(x, x1, sb, 5, gy - sb, EC.lac);   // 문틀
    PX.rect(x, x1, sb, 2, gy - sb, EC.lacHi);
    PX.rect(x, x2 - 5, sb, 5, gy - sb, EC.lacDk);
    for (const [d0, d1] of [[x1 + 5, mid], [mid + 1, x2 - 5]]) {   // 쇠 덧문 · 황동 띠쇠 · 징
      shadeBands(x, d0, sb, d1 - d0, gy - sb, IRON_COL);
      for (let yy = sb + 12; yy < gy - 10; yy += 30) {
        PX.rect(x, d0, yy, d1 - d0, 4, EC.brassDk);
        PX.rect(x, d0, yy, d1 - d0, 1, EC.brass);
        for (let i = d0 + 3; i < d1 - 2; i += 7) PX.rect(x, i, yy + 1, 2, 2, EC.brassHi);
      }
    }
    PX.rect(x, mid, sb, 1, gy - sb, '#0c080c');
    const by = sb + 104;   // 빗장 · 자물통 · 문고리
    PX.rect(x, x1 + 2, by, w - 4, 7, '#3a3242');
    PX.rect(x, x1 + 2, by, w - 4, 1, '#8a7e9a');
    PX.rect(x, mid - 6, by - 4, 12, 15, EC.brassDk);
    PX.rect(x, mid - 5, by - 3, 10, 2, EC.brassHi);
    PX.rect(x, mid - 1, by + 4, 2, 4, '#0c080c');
    for (const hx of [mid - 15, mid + 15]) { PX.circle(x, hx, by + 30, 5, EC.brassDk); PX.circle(x, hx, by + 30, 3, '#0c080c'); }
    x.globalAlpha = 0.3;   // 번들거리는 쇠 — 손이 미끄러진다
    for (const sx of [x1 + 12, mid + 9]) PX.rect(x, sx, sb + 6, 2, gy - sb - 14, '#d8d0e8');
    x.globalAlpha = 1;
    PX.rect(x, x1 - 6, gy - 8, w + 12, 8, '#4e4656');   // 문지방 · 기단
    PX.rect(x, x1 - 6, gy - 8, w + 12, 1, '#6e6478');
    PX.rect(x, x1, top, w, 4, EC.floorHi);   // 문루 마루
    PX.rect(x, x1, top + 4, w, 6, EC.floor);
    for (let i = x1; i < x2; i += 20) PX.rect(x, i, top + 4, 1, 6, EC.seam);
    PX.rect(x, x1, top + 10, w, 1, '#120804');
  }

  // 문루 (중문 위 누각): 마루 통로(아랫단 윗면 ~ 이 덩어리 아랫면) 양 끝 기둥 · 난간 · 안쪽 닫힌 띠살문 · 등롱.
  // 그 위 2층은 붉은 벽과 단청 보, 현판 '中門' — 화면 위로 이어져 넘어갈 수 없다
  drawMunru(x, s) {
    const { x1, x2, bottom: b } = s, w = x2 - x1, cx = Math.round((x1 + x2) / 2);
    const low = this.solids.find((o) => o.kind === 'gate' && o.x1 < x2 && o.x2 > x1), ft = low ? low.top - this.dy : b + 106;
    PX.rect(x, x1, b, w, ft - b, '#1e120c');
    for (let i = x1 + 8; i < x2 - 6; i += 5) PX.rect(x, i, b + 8, 1, ft - b - 26, '#2e1c12');
    for (const f of [0.33, 0.66]) PX.rect(x, x1 + 8, Math.round(b + 8 + (ft - b - 26) * f), w - 16, 1, '#2e1c12');
    PX.rect(x, x1, ft - 18, w, 2, EC.lacMid);   // 난간
    for (let i = x1 + 8; i < x2 - 8; i += 9) PX.rect(x, i, ft - 16, 2, 16, EC.lacDk);
    for (const px of [x1, x2 - 6]) { PX.rect(x, px, b, 6, ft - b, EC.lac); PX.rect(x, px, b, 2, ft - b, EC.lacHi); }
    PX.rect(x, cx, b, 1, 14, '#120c10');   // 등롱
    PX.rect(x, cx - 4, b + 14, 9, 11, '#3a2414');
    PX.rect(x, cx - 2, b + 16, 5, 7, '#ffcf7a');
    this.hangLanterns.push({ x: cx, y: b + 20, big: false });
    const t0 = this.sky0;
    PX.rect(x, x1, t0, w, b - t0, EC.lacDk);   // 2층 벽 · 띠살창 (위로 층층이 이어진다)
    for (let fb = b; fb > t0; fb -= 96) {
      const wt = Math.max(t0, fb - 96 + 12);
      for (let i = x1 + 6; i + 14 < x2; i += 24) {
        PX.rect(x, i, wt, 16, fb - 16 - wt, '#6a3c1c');
        for (let k = i + 2; k < i + 15; k += 4) PX.rect(x, k, wt, 1, fb - 16 - wt, '#2a160c');
      }
      if (fb < b) { PX.rect(x, x1, fb - 12, w, 12, EC.green); PX.rect(x, x1, fb - 12, w, 1, EC.greenHi); PX.rect(x, x1, fb - 2, w, 2, EC.goldDk); }
    }
    PX.rect(x, x1, b - 12, w, 12, EC.green);   // 단청 보
    PX.rect(x, x1, b - 12, w, 1, EC.greenHi);
    PX.rect(x, x1, b - 2, w, 2, EC.goldDk);
    for (let i = x1 + 4; i < x2 - 8; i += 18) { PX.rect(x, i, b - 10, 12, 6, EC.blue); PX.circle(x, i + 6, b - 7, 2, EC.red); }
    PX.rect(x, cx - 25, 8, 50, 28, '#1e120a');   // 현판
    PX.rect(x, cx - 23, 10, 46, 24, '#2a1a0e');
    PX.rect(x, cx - 25, 8, 50, 1, EC.goldHi);
    PX.rect(x, cx - 25, 35, 50, 1, EC.goldDk);
    pixelGlyph(x, '中', cx - 11, 22, 13, EC.goldHi);
    pixelGlyph(x, '門', cx + 11, 22, 13, EC.goldHi);
  }

  // 서쪽 2층 행각: 1층은 기둥만 선 낮은 누하 통로 (천장 = 이 덩어리 아랫면, 바닥은 불씨 도랑),
  // 2층은 계자난간 · 붉은 기둥 사이 띠살창 두 단 — 지붕은 화면 위라 넘어갈 수 없다
  drawLoft(x, s, gy) {
    const { x1, x2, bottom: b } = s, w = x2 - x1, r = U.rng(x1 + 3);
    const posts = [x1 + 8, Math.round((x1 + x2) / 2), x2 - 8];
    PX.rect(x, x1, b, w, gy - b, '#170c0e');   // 통로 안쪽 · 닫힌 판문
    for (let i = 0; i < posts.length - 1; i++) {
      for (let k = posts[i] + 14; k + 22 < posts[i + 1] - 10; k += 28) {
        PX.rect(x, k, b + 26, 22, gy - b - 44, '#22120e');
        PX.rect(x, k, b + 26, 22, 1, '#3a2014');
        PX.rect(x, k + 10, b + 26, 1, gy - b - 44, '#120806');
      }
    }
    for (const px of posts) {   // 기둥 · 초석
      PX.rect(x, px - 7, b, 14, gy - b, EC.lac);
      PX.rect(x, px - 7, b, 3, gy - b, EC.lacHi);
      PX.rect(x, px + 4, b, 3, gy - b, EC.lacDk);
      PX.rect(x, px - 10, gy - 12, 20, 12, '#4e4656');
      PX.rect(x, px - 10, gy - 12, 20, 1, '#6e6478');
    }
    PX.rect(x, x1, b - 16, w, 16, EC.green);   // 1층 천장 보 (아랫면 = 통로 천장)
    PX.rect(x, x1, b - 16, w, 1, EC.greenHi);
    PX.rect(x, x1, b - 3, w, 2, EC.goldDk);
    PX.rect(x, x1, b - 1, w, 1, '#0c0608');
    for (let i = x1 + 12; i < x2 - 30; i += 46) {
      PX.rect(x, i, b - 13, 24, 9, EC.blue);
      PX.rect(x, i + 9, b - 12, 6, 6, EC.red);
      PX.rect(x, i, b - 13, 24, 1, EC.gold);
    }
    PX.rect(x, x1, b - 24, w, 8, EC.floor);   // 2층 마루 귀틀 · 계자난간
    PX.rect(x, x1, b - 24, w, 2, EC.floorHi);
    for (let i = x1 + 4; i < x2 - 2; i += 8) PX.rect(x, i, b - 48, 2, 24, EC.lacDk);
    PX.rect(x, x1, b - 52, w, 3, EC.lac);
    PX.rect(x, x1, b - 52, w, 1, EC.lacHi);
    const wb = b - 52, mid = Math.round(wb / 2), t0 = this.sky0;   // 2층 벽: 띠살창 두 단 (그 위로도 층층이 이어진다)
    PX.rect(x, x1, t0, w, wb - t0, '#1e1210');
    const rows = [[22, mid - 30], [mid + 8, wb - mid - 20]];
    for (let fy = -14; fy - 70 > t0; fy -= 96) rows.push([fy - 70, 62]);
    for (const [wy, wh] of rows) {
      for (let i = 0; i < posts.length - 1; i++) {
        const a = posts[i] + 9, c = posts[i + 1] - 9, n = Math.max(1, Math.floor((c - a) / 34));
        const ww = Math.floor((c - a - (n - 1) * 4) / n);
        for (let q = 0; q < n; q++) {
          const wx = a + q * (ww + 4), lit = r() < 0.5;
          PX.rect(x, wx, wy, ww, wh, lit ? '#6a3c1c' : '#26170f');
          if (lit) PX.rect(x, wx + 3, wy + 3, ww - 6, wh - 6, '#9a5a26');
          for (let k = wx + 2; k < wx + ww - 1; k += 5) PX.rect(x, k, wy, 1, wh, '#2a160c');
          for (const f of [0.33, 0.66]) PX.rect(x, wx, Math.round(wy + wh * f), ww, 1, '#2a160c');
        }
      }
    }
    PX.rect(x, x1, mid - 4, w, 8, EC.lacMid);   // 가운데 인방
    PX.rect(x, x1, mid - 4, w, 1, EC.lacHi);
    for (const px of posts) {
      PX.rect(x, px - 6, t0, 12, wb - t0, EC.lac);
      PX.rect(x, px - 6, t0, 2, wb - t0, EC.lacHi);
      PX.rect(x, px + 3, t0, 3, wb - t0, EC.lacDk);
    }
    for (let fy = 0; fy > t0; fy -= 96) {   // 층마다 단청 띠
      PX.rect(x, x1, fy, w, 12, EC.green);
      PX.rect(x, x1, fy + 11, w, 1, '#0e0a10');
      for (let i = x1 + 3; i < x2; i += 6) PX.rect(x, i, fy + 4, 3, 3, ((i - x1) % 12) < 6 ? EC.red : EC.goldHi);
    }
    for (const lx of [Math.round((posts[0] + posts[1]) / 2), Math.round((posts[1] + posts[2]) / 2)]) drawChungsa(x, lx, b, 8, this.hangLanterns);
  }

  // 디딤돌: 불씨 도랑에 박은 돌기둥 — 윗면을 밟는다 (옆면에 붙을 수도 있다)
  drawStepStone(x, s, gy) {
    const { x1, x2, top } = s, w = x2 - x1;
    PX.rect(x, x1, top + 3, w, gy - top + 10, '#4e4656');
    PX.rect(x, x1, top + 3, 3, gy - top + 10, '#6e6478');
    PX.rect(x, x2 - 4, top + 3, 4, gy - top + 10, '#2e2836');
    PX.rect(x, x1 + 2, top, w - 4, 4, '#6e6478');
    PX.rect(x, x1 + 2, top, w - 4, 1, '#a8a0b8');
    PX.rect(x, x1 + 6, top + 12, 6, 1, '#3a3440');
    PX.rect(x, x1, gy - 12, w, 12, '#3a1a14');
    PX.rect(x, x1, gy - 12, w, 1, '#7a3a1c');
  }

  // ── 끊어진 금천교 ──────────────────────────────────────
  // 돌난간: x0~x1 사이 동자기둥과 난간대. broken이면 그 쪽 끝(-1 왼쪽 · 1 오른쪽)이 부러져 늘어졌다
  stoneRail(x, x0, x1, y, broken = 0) {
    const n = Math.max(1, Math.round((x1 - x0) / 30));
    for (let i = 0; i <= n; i++) {
      const px = Math.round(x0 + ((x1 - x0) * i) / n) - 2, end = (broken < 0 && i === 0) || (broken > 0 && i === n), h = end ? 10 : 22;
      PX.rect(x, px, y - h, 5, h, '#6e6676');
      PX.rect(x, px, y - h, 1, h, '#a8a0b8');
      PX.rect(x, px + 4, y - h, 1, h, '#3e3846');
      if (!end) { PX.rect(x, px - 1, y - h - 3, 7, 3, '#7a7286'); PX.rect(x, px - 1, y - h - 3, 7, 1, '#b0a8c0'); }
    }
    const a = broken < 0 ? x0 + 16 : x0, b = broken > 0 ? x1 - 16 : x1;
    PX.rect(x, a, y - 17, b - a, 3, '#7a7286');   // 난간대
    PX.rect(x, a, y - 17, b - a, 1, '#b0a8c0');
    PX.rect(x, a, y - 7, b - a, 3, '#5a5262');    // 아래 띠돌
    if (broken) PX.line(x, broken < 0 ? a : b, y - 16, (broken < 0 ? a : b) + broken * 11, y - 5, '#7a7286', 3);
  }

  // 다리 마루 토막: 화강암 판석 · 돌난간 · 아래 홍예(무지개 다리) 반쪽. 교대 반대쪽(span) 끝이 부러져 떨어져 나갔다
  drawDeck(x, p, gy) {
    const { x1, x2, y } = p, w = x2 - x1, d = p.span || -1, brk = d < 0 ? x1 : x2;
    const yb = y + 10, ya = gy - 2;
    for (let i = 0; i < w; i++) {   // 교대 쪽 물가에서 솟아오르는 홍예 · 그 위 채움돌
      const xx = d < 0 ? x2 - 1 - i : x1 + i, ay = Math.round(ya - (ya - yb - 9) * Math.sin(((i + 1) / w) * Math.PI / 2));
      if (ay - 5 > yb) {
        PX.rect(x, xx, yb, 1, ay - 5 - yb, '#4a4252');
        for (let yy = yb + 9, k = 0; yy < ay - 5; yy += 9, k++) {
          PX.rect(x, xx, yy, 1, 1, '#2e2836');
          if ((i + (k % 2) * 9) % 18 === 0) PX.rect(x, xx, yy, 1, Math.min(9, ay - 5 - yy), '#2e2836');
        }
      }
      PX.rect(x, xx, ay - 5, 1, 5, i % 8 === 0 ? '#3a3440' : '#7a7086');   // 홍예석
      PX.rect(x, xx, ay - 5, 1, 1, '#a8a0b8');
      PX.rect(x, xx, ay, 1, 1, '#2a2430');
    }
    PX.rect(x, x1, y, w, 10, '#6e6676');   // 판석 (밟는 윗면 y)
    PX.rect(x, x1, y, w, 1, '#b8b0c8');
    PX.rect(x, x1, y + 1, w, 1, '#8a8298');
    PX.rect(x, x1, y + 9, w, 1, '#3a3440');
    for (let i = x1 + 24; i < x2 - 6; i += 30) PX.rect(x, i, y + 2, 1, 7, '#4e4656');
    const e = brk, s = -d;   // 부러진 끝: 들쭉날쭉한 돌 · 늘어진 쇠 꺾쇠
    PX.poly(x, [[e, y], [e + s * 7, y + 3], [e + s * 2, y + 6], [e + s * 9, y + 10], [e + s * 3, y + 15], [e, y + 22]], '#6e6676');
    PX.rect(x, e + s * 5 - (s < 0 ? 0 : 1), y + 1, 2, 1, '#b8b0c8');
    PX.line(x, e + s * 4, y + 12, e + s * 10, y + 24, '#2a2430', 1);
    this.stoneRail(x, x1 + 2, x2 - 2, y, d < 0 ? -1 : 1);
  }

  // 교대: 다리가 땅에 닿는 장대석 받침. 윗면은 다리 마루와 이어지고, 땅 쪽 끝 난간 기둥 위에 서수(해태)가 앉았다
  drawAbutment(x, s, gy) {
    const { x1, x2, top } = s, w = x2 - x1, d = s.span || -1, r = U.rng(x1 + 9);
    PX.rect(x, x1, top + 10, w, gy - top + 6, '#2e2836');
    for (let yy = top + 10, row = 0; yy < gy + 14; yy += 12, row++) {
      for (let i = x1 + (row % 2 ? -20 : 0); i < x2; i += 40) {
        const a = Math.max(x1, i), b = Math.min(x2, i + 39);
        if (b <= a) continue;
        PX.rect(x, a, yy + 1, b - a, 11, r() < 0.5 ? '#5a5262' : '#524a5a');
        PX.rect(x, a, yy + 1, b - a, 1, '#7a7086');
      }
    }
    PX.rect(x, d < 0 ? x2 - 3 : x1, top + 10, 3, gy - top - 10, '#2a2430');   // 땅 쪽 면 그늘
    PX.rect(x, x1, top, w, 10, '#6e6676');
    PX.rect(x, x1, top, w, 1, '#b8b0c8');
    PX.rect(x, x1, top + 1, w, 1, '#8a8298');
    PX.rect(x, x1, top + 9, w, 1, '#3a3440');
    const land = d < 0 ? x2 - 14 : x1 + 14;
    this.stoneRail(x, d < 0 ? x1 : land + 10, d < 0 ? land - 10 : x2, top, 0);
    this.drawHaetae(x, land, top, -d);
  }

  // 서수(해태): 난간 끝 받침 위에 앉아 땅 쪽(f)을 본다
  drawHaetae(x, cx, y, f) {
    const S = '#7a7286', H = '#b0a8c0', D = '#3e3846';
    PX.rect(x, cx - 7, y - 14, 14, 14, '#6e6676');   // 받침 기둥
    PX.rect(x, cx - 7, y - 14, 1, 14, H);
    PX.rect(x, cx - 9, y - 17, 18, 3, S);
    PX.rect(x, cx - 9, y - 17, 18, 1, H);
    const b = y - 17;
    PX.rect(x, cx - 8, b - 9, 15, 9, S);              // 앉은 몸 · 뒷다리
    PX.circle(x, cx - f * 4, b - 6, 5, S);
    PX.rect(x, cx + f * 3 - 3, b - 15, 7, 15, S);     // 가슴 · 앞다리
    PX.rect(x, cx + f * 3 - 3, b - 15, 1, 15, H);
    PX.circle(x, cx + f * 5, b - 19, 6, S);           // 머리
    for (let k = -2; k <= 2; k++) PX.circle(x, cx + f * 1 + k * 2, b - 24 + Math.abs(k), 2, '#8a8298');   // 갈기 곱슬
    PX.rect(x, cx + f * 8 - (f < 0 ? 1 : 0), b - 21, 2, 2, D);   // 눈
    PX.rect(x, cx + f * 7 - 1, b - 15, 4, 1, D);      // 입
    PX.rect(x, cx + f * 10 - (f < 0 ? 2 : 0), b - 18, 3, 4, S);   // 코끝
    PX.line(x, cx - f * 8, b - 4, cx - f * 12, b - 14, S, 3);   // 말려 올라간 꼬리
    PX.circle(x, cx - f * 12, b - 15, 2, S);
  }

  // 물속 돌기둥(교각): 무너진 다리를 받치던 돌기둥 — 위에 부러진 판석 토막, 물가름돌, 귀면 · 옆면에 손이 걸린다
  drawPier(x, s, gy) {
    const { x1, x2, top } = s, w = x2 - x1, cx = Math.round((x1 + x2) / 2);
    PX.rect(x, x1 + 2, top + 8, w - 4, gy - top + 8, '#4e4656');
    for (let yy = top + 19, row = 0; yy < gy + 14; yy += 11, row++) {
      PX.rect(x, x1 + 2, yy, w - 4, 1, '#2e2836');
      PX.rect(x, x1 + (row % 2 ? 30 : 14), yy, 1, Math.min(11, gy + 14 - yy), '#2e2836');
    }
    PX.rect(x, x1 + 2, top + 8, 2, gy - top, '#7a7086');
    PX.rect(x, x2 - 4, top + 8, 2, gy - top, '#2a2430');
    const fy = top + 22;   // 귀면 (도깨비 얼굴 돋을새김)
    PX.rect(x, cx - 8, fy, 16, 13, '#5a5262');
    PX.rect(x, cx - 8, fy, 16, 1, '#7a7086');
    PX.rect(x, cx - 6, fy + 3, 4, 3, '#2a2430');
    PX.rect(x, cx + 2, fy + 3, 4, 3, '#2a2430');
    PX.rect(x, cx - 4, fy + 8, 8, 3, '#2a2430');
    PX.rect(x, cx - 3, fy + 8, 1, 2, '#a8a0b8');
    PX.rect(x, cx + 2, fy + 8, 1, 2, '#a8a0b8');
    PX.poly(x, [[x1 - 2, gy - 2], [x1 + 2, gy - 12], [x2 - 2, gy - 12], [x2 + 2, gy - 2], [x2 + 2, gy + 12], [x1 - 2, gy + 12]], '#5a5262');   // 물가름돌
    PX.rect(x, x1 + 2, gy - 12, w - 4, 1, '#7a7086');
    for (const ex of [x1 - 8, x2 + 2]) PX.rect(x, ex, gy - 3, 6, 1, '#e0f0ea');   // 물거품
    PX.rect(x, x1 - 2, top, w + 4, 9, '#6e6676');   // 판석 토막 (윗면 top)
    PX.rect(x, x1 - 2, top, w + 4, 1, '#b8b0c8');
    PX.rect(x, x1 - 2, top + 8, w + 4, 1, '#3a3440');
    PX.poly(x, [[x1 - 2, top], [x1 - 6, top + 4], [x1 - 2, top + 9]], '#6e6676');
    PX.poly(x, [[x2 + 2, top], [x2 + 7, top + 3], [x2 + 3, top + 6], [x2 + 2, top + 9]], '#6e6676');
    PX.rect(x, cx + 9, top - 10, 5, 10, '#6e6676');   // 남은 동자기둥 하나
    PX.rect(x, cx + 9, top - 10, 1, 10, '#a8a0b8');
  }

  // 물속 터진 배관: 관 토막만 물 위로 나와 있다 (분출은 EscapeMode가 그린다)
  drawNozzleWater(x, nx, gy) {
    PX.rect(x, nx - 5, gy - 14, 10, 14, '#4a3418');
    PX.rect(x, nx - 5, gy - 14, 2, 14, '#8a6a32');
    PX.rect(x, nx + 3, gy - 14, 2, 14, '#2a1c0c');
    PX.poly(x, [[nx - 7, gy - 13], [nx - 5, gy - 19], [nx - 1, gy - 15], [nx + 2, gy - 20], [nx + 7, gy - 13]], '#5a3e1c');
    PX.rect(x, nx - 2, gy - 15, 4, 2, '#0c0806');
    PX.rect(x, nx - 6, gy - 8, 12, 3, EC.brassDk);
    PX.rect(x, nx - 6, gy - 8, 12, 1, EC.brassHi);
    for (let i = -15; i <= 13; i += 7) PX.rect(x, nx + i, gy - 3, 3, 1, '#e8f6f0');
  }

  // ── 배관 굴 ─────────────────────────────────────────────
  // 기화창(증기 창고) 1층을 꿰뚫는 굴. 위는 붉은 벽돌 창고가 화면 위로 이어져 넘어갈 수 없고, 굴 천장(아랫면 b)은
  // 리벳 박은 쇠보라 낮다 — 바닥 분출구의 김을 뛰어넘을 수 없어 멎는 틈에 지나가야 한다
  drawDuct(x, s, gy) {
    const { x1, x2, bottom: b } = s, w = x2 - x1, r = U.rng(x1 + 61), bt = b - 16, cx = Math.round((x1 + x2) / 2);
    // 굴 안: 어두운 벽돌 안벽 · 관 두 줄 · 쇠테 · 압력계 · 밸브
    this.brickBody(x, x1, x2, b, gy, r, 0.05, { mortar: '#100808', a: '#2e1a16', b: '#281614', c: '#221210', hi: '#3a221c' });
    this.soot(x, x1, x2, b, gy, 0.75, 0.3);
    for (const [py, ph, cols] of [[b + 10, 10, ['#f0d088', '#c09048', '#9a7238', '#7a5a2c', '#5a3e1c', '#3a2610']], [b + 30, 6, ['#6a6078', '#4a4054', '#2a2430']]]) {
      for (let i = 0; i < ph; i++) PX.rect(x, x1, py + i, w, 1, cols[Math.min(cols.length - 1, Math.floor((i * cols.length) / ph))]);
      for (let i = x1 + 30; i < x2 - 10; i += 64) { PX.rect(x, i, py - 2, 6, ph + 4, '#2a1c0c'); PX.rect(x, i + 1, py - 2, 4, 1, EC.brassHi); }
    }
    for (let i = x1 + 80; i < x2 - 40; i += 160) {   // 쇠테 (굴을 받치는 테의 옆모습)
      PX.rect(x, i - 3, b, 7, gy - b, '#2a2430');
      PX.rect(x, i - 3, b, 1, gy - b, '#5a4e68');
      for (let yy = b + 8; yy < gy - 4; yy += 14) PX.rect(x, i - 1, yy, 2, 2, '#7a6e88');
      PX.line(x, i - 3, b + 24, i - 20, b + 2, '#2a2430', 4);
      PX.line(x, i + 3, b + 24, i + 20, b + 2, '#2a2430', 4);
    }
    for (const gx of [x1 + 150, x1 + Math.round(w * 0.6)]) {   // 압력계
      PX.rect(x, gx - 1, b + 40, 2, 16, EC.brassDk);
      PX.circle(x, gx, b + 62, 9, '#2a1c0c');
      PX.circle(x, gx, b + 62, 7, '#cfc4a8');
      PX.line(x, gx, b + 62, gx + 4, b + 58, '#5a1010', 1);
      PX.rect(x, gx + 3, b + 56, 2, 2, '#c01a1a');
    }
    for (const vx of [x1 + Math.round(w * 0.38), x2 - 110]) {   // 밸브 핸들
      PX.rect(x, vx - 1, b + 40, 3, 26, '#2a2430');
      PX.circle(x, vx, b + 70, 8, '#5a1410');
      PX.circle(x, vx, b + 70, 6, '#120808');
      PX.line(x, vx - 7, b + 70, vx + 7, b + 70, '#c8302a', 1);
      PX.line(x, vx, b + 63, vx, b + 77, '#c8302a', 1);
    }
    PX.rect(x, x2 - 46, b + 92, 22, 22, '#3a0e0c');   // 동쪽 입구 경고판 '危'
    PX.rect(x, x2 - 46, b + 92, 22, 1, '#c8402a');
    pixelGlyph(x, '危', x2 - 35, b + 103, 13, '#e8c070');
    PX.rect(x, x1, gy - 2, w, 2, '#3a3242');
    PX.rect(x, x1, gy - 2, w, 1, '#6a5e78');
    for (const [ex, f] of [[x1, 1], [x2, -1]]) {   // 입구: 깊이를 주는 그늘 · 모서리 장대석
      const g = x.createLinearGradient(ex, 0, ex + f * 70, 0);
      g.addColorStop(0, 'rgba(6,2,4,0)');
      g.addColorStop(1, 'rgba(6,2,4,0.35)');
      x.fillStyle = g;
      x.fillRect(Math.min(ex, ex + f * 70), b, 70, gy - b);
    }
    // 쇠보 (굴 천장 · 아랫면 b)
    PX.rect(x, x1 - 4, bt, w + 8, 16, '#2a2430');
    PX.rect(x, x1 - 4, bt, w + 8, 3, '#4a4054');
    PX.rect(x, x1 - 4, bt, w + 8, 1, '#6a5e78');
    PX.rect(x, x1 - 4, b - 3, w + 8, 3, '#4a4054');
    PX.rect(x, x1 - 4, b - 1, w + 8, 1, '#8a7e98');
    for (let i = x1; i < x2; i += 10) PX.rect(x, i, bt + 7, 2, 2, '#7a6e88');
    // 위: 기화창 벽돌 벽 · 띠돌 · 벽기둥 · 쇠 덧문 창 · 세로 증기관 · 현판
    const t0 = this.sky0;
    this.brickBody(x, x1, x2, t0, bt, r, 0.015, { mortar: '#2a1412', a: '#6a3228', b: '#5e2c24', c: '#522620', hi: '#7e4234' });
    for (let sy = -56; sy > t0; sy -= 114) {   // 위층 띠돌 (기화창은 위로 이어진다)
      PX.rect(x, x1, sy, w, 7, '#4e4656');
      PX.rect(x, x1, sy, w, 1, '#7a7086');
    }
    for (const sy of [58, 172]) {
      PX.rect(x, x1, sy, w, 7, '#4e4656');
      PX.rect(x, x1, sy, w, 1, '#7a7086');
      PX.rect(x, x1, sy + 6, w, 1, '#2a2430');
    }
    const piers = [];
    for (let i = x1; i < x2 - 20; i += 150) piers.push(i);
    piers.push(x2 - 16);
    for (let k = 0; k < piers.length - 1; k++) {
      const a = piers[k] + 16, c = piers[k + 1];
      for (const [wy, wh] of [[72, 88], [184, bt - 196]]) {
        const n = Math.max(1, Math.floor((c - a) / 44)), ww = 24;
        for (let q = 0; q < n; q++) {
          const wx = Math.round(a + ((c - a) * (q + 0.5)) / n - ww / 2), lit = r() < 0.45;
          PX.rect(x, wx, wy + 5, ww, wh - 5, '#120a0a');
          PX.rect(x, wx + 3, wy + 2, ww - 6, 3, '#120a0a');
          PX.rect(x, wx + 2, wy + 7, ww - 4, wh - 9, lit ? '#7a3a18' : '#2a1a1c');
          if (lit) PX.rect(x, wx + 5, wy + 11, ww - 10, wh - 17, '#b0602a');
          for (let i = wx + 4; i < wx + ww - 3; i += 5) PX.rect(x, i, wy + 7, 1, wh - 9, '#1e1418');
          PX.rect(x, wx - 2, wy + wh, ww + 4, 3, '#4e4656');
          PX.rect(x, wx - 2, wy + wh, ww + 4, 1, '#7a7086');
        }
      }
    }
    piers.forEach((px, k) => {   // 벽기둥 (모서리는 장대석 귓돌)
      const edge = k === 0 || k === piers.length - 1;
      PX.rect(x, px, t0, 16, bt - t0, edge ? '#4e4656' : '#4a2018');
      PX.rect(x, px, t0, 2, bt - t0, edge ? '#7a7086' : '#6e3a2c');
      PX.rect(x, px + 13, t0, 3, bt - t0, edge ? '#2e2836' : '#2e120e');
      if (edge) for (let yy = t0 + (((-t0) % 14) + 14) % 14, q = 0; yy < bt; yy += 14, q++) PX.rect(x, px, yy, 16, 1, '#2e2836');
    });
    for (const k of [1, piers.length - 2]) {   // 세로 증기관 (벽기둥을 타고 위로)
      const px = piers[k] + 2;
      shadeBands(x, px, t0, 12, bt - t0, BRASS_BAND);
      for (let yy = 24 - 52 * Math.ceil((24 - t0) / 52); yy < bt - 6; yy += 52) { PX.rect(x, px - 2, yy, 16, 4, EC.brassDk); PX.rect(x, px - 2, yy, 16, 1, EC.brassHi); }
    }
    this.soot(x, x1, x2, bt, bt - 46, 0.6, 0);
    PX.rect(x, cx - 38, 14, 76, 30, '#1e120a');   // 현판 '汽庫'
    PX.rect(x, cx - 36, 16, 72, 26, '#2a1a0e');
    PX.rect(x, cx - 38, 14, 76, 1, EC.goldHi);
    PX.rect(x, cx - 38, 43, 76, 1, EC.goldDk);
    pixelGlyph(x, '汽', cx - 14, 29, 15, EC.goldHi);
    pixelGlyph(x, '庫', cx + 14, 29, 15, EC.goldHi);
  }

  // ── 탄고 ────────────────────────────────────────────────
  // 회칠 면: 옅은 크림색 바탕 · 얼룩 · 아래로 갈수록 그을음 · 반들거리는 세로 광택 (손이 미끄러진다)
  plaster(x, x1, x2, y0, y1, r) {
    PX.rect(x, x1, y0, x2 - x1, y1 - y0, '#b4aa9a');
    for (let i = 0, n = ((x2 - x1) * (y1 - y0)) / 90; i < n; i++) PX.rect(x, r.int(x1, x2 - 2), r.int(y0, y1 - 2), 2, 1, r() < 0.5 ? '#a49a8a' : '#c2b8a8');
    this.soot(x, x1, x2, y0, y1, 0.15, 0.5);
    x.globalAlpha = 0.4;
    for (const sx of [x1 + 12, x1 + Math.round((x2 - x1) * 0.62)]) PX.rect(x, sx, y0 + 6, 2, Math.max(0, y1 - y0 - 12), '#f4f0e8');
    x.globalAlpha = 1;
  }

  // 탄고 회벽 (아랫단): 장대석 기단 위 회벽 — 반들반들해 손이 걸리지 않는다. 윗면은 투탄구의 나무 문턱 (승강판에서 건너 디딘다)
  drawCoalWall(x, s, gy) {
    const { x1, x2, top } = s, w = x2 - x1, r = U.rng(x1 + 13), fb = gy - 34;
    this.plaster(x, x1, x2, top + 8, fb, r);
    for (let yy = fb, row = 0; yy < gy; yy += 12, row++) {
      PX.rect(x, x1 - 4, yy, w + 8, 11, '#5a5262');
      PX.rect(x, x1 - 4, yy, w + 8, 1, '#7a7086');
      PX.rect(x, x1 - 4 + (row % 2 ? 22 : 44), yy, 1, 11, '#3a3440');
    }
    for (const px of [x1, x2 - 6]) {
      PX.rect(x, px, top + 8, 6, fb - top - 8, '#3a2214');
      PX.rect(x, px, top + 8, 1, fb - top - 8, '#6a4428');
    }
    PX.rect(x, x1, Math.round((top + fb) / 2), w, 5, '#3a2214');   // 가운데 인방
    PX.rect(x, x1, Math.round((top + fb) / 2), w, 1, '#6a4428');
    for (let i = 0; i < 7; i++) {   // 문턱에서 흘러내린 석탄 가루
      x.globalAlpha = 0.3;
      PX.rect(x, r.int(x1 + 7, x2 - 12), top + 8, r.int(3, 6), r.int(8, 34), '#1a1216');
    }
    x.globalAlpha = 1;
    PX.rect(x, x1 - 2, top, w + 4, 8, '#5a3a22');   // 문턱 (밟는 윗면)
    PX.rect(x, x1 - 2, top, w + 4, 1, '#b07e4e');
    PX.rect(x, x1 - 2, top + 7, w + 4, 1, '#24140a');
    for (let i = x1 + 4; i < x2; i += 9) PX.rect(x, i, top - 1, r.int(2, 4), 1, '#1a1216');   // 흘린 석탄 부스러기
  }

  // 탄고 회벽 (윗단): 화면 위로 이어진 회벽 — 아래 나무 인방이 투탄구의 윗턱. 현판 '炭庫' · 투탄구 안 등롱
  drawCoalWallTop(x, s) {
    const { x1, x2, bottom: b } = s, w = x2 - x1, r = U.rng(x1 + 21), cx = Math.round((x1 + x2) / 2);
    const t0 = this.sky0;
    this.plaster(x, x1, x2, t0, b - 12, r);
    for (const px of [x1, x2 - 6]) {
      PX.rect(x, px, t0, 6, b - 12 - t0, '#3a2214');
      PX.rect(x, px, t0, 1, b - 12 - t0, '#6a4428');
    }
    for (let fy = -40; fy > t0; fy -= 120) { PX.rect(x, x1, fy, w, 5, '#3a2214'); PX.rect(x, x1, fy, w, 1, '#6a4428'); }   // 위층 인방
    this.soot(x, x1, x2, b - 12, b - 56, 0.55, 0);
    PX.rect(x, x1 - 2, b - 12, w + 4, 12, '#4a2c18');
    PX.rect(x, x1 - 2, b - 12, w + 4, 1, '#8a5a34');
    PX.rect(x, x1 - 2, b - 1, w + 4, 1, '#1a0e08');
    PX.rect(x, cx - 22, 22, 44, 26, '#1e120a');
    PX.rect(x, cx - 20, 24, 40, 22, '#2a1a0e');
    PX.rect(x, cx - 22, 22, 44, 1, EC.goldHi);
    PX.rect(x, cx - 22, 47, 44, 1, EC.goldDk);
    pixelGlyph(x, '炭', cx - 10, 35, 13, EC.goldHi);
    pixelGlyph(x, '庫', cx + 10, 35, 13, EC.goldHi);
    const low = this.solids.find((o) => o.kind === 'coalWall' && o.x1 < x2 && o.x2 > x1), ft = low ? low.top - this.dy : b + 130;
    x.globalAlpha = 0.32;   // 투탄구 안 그늘 (지나갈 수 있는 틈)
    PX.rect(x, x1, b, w, ft - b, '#0c0608');
    x.globalAlpha = 1;
    PX.rect(x, cx, b, 1, 10, '#120c10');
    PX.rect(x, cx - 3, b + 10, 7, 9, '#3a2414');
    PX.rect(x, cx - 1, b + 12, 3, 5, '#ffcf7a');
    this.hangLanterns.push({ x: cx, y: b + 15, big: false });
  }

  // 석탄 수레 (탄고 앞 둑): 나무 상자 · 두 바퀴 · 수북한 석탄 · 손잡이 · 기대 놓은 삽
  drawCoalCart(x, cx, gy) {
    PX.line(x, cx + 24, gy - 26, cx + 52, gy - 12, '#4a2c18', 3);
    PX.rect(x, cx - 26, gy - 40, 52, 22, '#4a2c18');
    PX.rect(x, cx - 24, gy - 38, 48, 18, '#6a4428');
    for (let yy = gy - 33; yy < gy - 20; yy += 6) PX.rect(x, cx - 24, yy, 48, 1, '#3a2214');
    for (const bx of [cx - 26, cx + 22]) PX.rect(x, bx, gy - 40, 4, 22, '#2a2430');
    PX.poly(x, [[cx - 24, gy - 39], [cx - 14, gy - 50], [cx - 2, gy - 54], [cx + 12, gy - 49], [cx + 24, gy - 39]], '#1a1418');
    for (let i = 0; i < 9; i++) PX.rect(x, cx - 18 + i * 4, gy - 46 + ((i * 5) % 7), 3, 2, i % 3 ? '#2e252c' : '#4a3e48');
    for (const wx of [cx - 15, cx + 15]) {
      PX.circle(x, wx, gy - 10, 10, '#2a1a10');
      PX.circle(x, wx, gy - 10, 8, '#5a3a22');
      PX.circle(x, wx, gy - 10, 3, '#2a2430');
      for (let k = 0; k < 4; k++) PX.line(x, wx, gy - 10, wx + Math.cos(k * 0.785 * 2) * 7, gy - 10 + Math.sin(k * 0.785 * 2) * 7, '#3a2214', 1);
    }
    PX.line(x, cx + 34, gy - 2, cx + 44, gy - 56, '#6a4428', 2);   // 삽
    PX.poly(x, [[cx + 30, gy - 2], [cx + 38, gy - 2], [cx + 37, gy - 12], [cx + 31, gy - 12]], '#4a4054');
  }

  // 끓는 도랑 · 불씨 도랑 · 숯불 구덩이 (바닥을 걷어낸 도랑 · 양쪽 갓돌) — 물거품 · 숯불은 drawHotFloorMoving
  drawHotFloor(x, f, gy) {
    const { x1, x2 } = f, w = x2 - x1, r = U.rng(x1 + 5);
    if (f.kind === 'boil') {
      const C = ['#7aa29a', '#4a7470', '#33585a', '#24424a', '#1a3038', '#14222a', '#101820'];
      for (let i = 0; i < C.length; i++) PX.rect(x, x1, gy - 3 + i * 3, w, 3, C[i]);
      PX.rect(x, x1, gy - 3, w, 1, '#c8e0d8');
      for (let i = x1 + 6; i < x2 - 8; i += r.int(14, 26)) PX.rect(x, i, gy, r.int(4, 9), 1, '#a8c8c0');
    } else if (f.kind === 'coal') {
      PX.rect(x, x1, gy - 3, w, 21, '#0c0808');
      for (let i = 0, n = w * 0.9; i < n; i++) {   // 석탄 덩이 (살짝 쌓여 있다)
        const cx = x1 + r.int(0, w - 5), cy = gy - 3 + r.int(-5, 15), s2 = r.int(2, 5);
        PX.rect(x, cx, cy, s2, s2 - 1, r.pick(['#1a1418', '#241c22', '#2e252c', '#15101a']));
        if (r() < 0.25) PX.rect(x, cx, cy, s2, 1, '#4a3e48');
      }
      for (let i = 0, n = w * 0.14; i < n; i++) PX.rect(x, x1 + r.int(0, w - 4), gy - 2 + r.int(0, 12), r.int(2, 4), 1, r.pick(['#5a1a10', '#7a2a14', '#3a120c']));
      this.drawCoalCart(x, x2 + 56, gy);
    } else {
      PX.rect(x, x1, gy - 3, w, 21, '#120605');
      for (let i = 0; i < w * 0.6; i++) PX.rect(x, x1 + r.int(0, w - 4), gy - 3 + r.int(0, 18), r.int(2, 4), 2, r.pick(['#3a120c', '#5a1a10', '#2a0e0a', '#7a2a14']));
      PX.rect(x, x1, gy - 3, w, 1, '#8a3a1c');
    }
    for (const cx of [x1 - 7, x2]) {
      PX.rect(x, cx, gy - 5, 7, 22, '#4e4656');
      PX.rect(x, cx, gy - 5, 7, 1, '#7a7086');
      PX.rect(x, cx + 6, gy - 5, 1, 22, '#2e2836');
    }
  }

  // 반닫이 대신 쇠띠 두른 왕실 물자 상자 (발판)
  drawCrate(x, left, top) {
    const s = 46;
    PX.rect(x, left, top, s, s, '#1e120a');
    PX.rect(x, left + 2, top + 2, s - 4, s - 4, '#5a3a22');
    for (let yy = top + 8; yy < top + s - 4; yy += 9) PX.rect(x, left + 2, yy, s - 4, 1, '#3e2414');
    PX.rect(x, left + 2, top + 2, s - 4, 1, '#8a5a34');
    PX.rect(x, left + 2, top + 10, s - 4, 3, '#2a2430');
    PX.rect(x, left + 2, top + s - 14, s - 4, 3, '#2a2430');
    for (const bx of [left + 6, left + s - 9]) { PX.rect(x, bx, top + 10, 3, 3, '#6a5e78'); PX.rect(x, bx, top + s - 14, 3, 3, '#6a5e78'); }
    PX.circle(x, left + s / 2, top + s / 2 + 1, 6, '#7a1e1a');
    PX.circle(x, left + s / 2, top + s / 2 + 1, 3, '#5a3a22');
  }

  // 숨을 곳 — 가마 · 병풍 (S). 연호가 숨으면 EscapeMode가 이 그림을 연호 위에 한 번 더 그린다
  drawHide(ctx, h) {
    const gy = h.y || this.groundY, cx = Math.round(h.x);
    if (h.kind === 'gama') this.drawGama(ctx, cx, gy);
    else this.drawScreen(ctx, cx, gy, h.w, h.h);
  }

  drawGama(x, cx, gy) {
    PX.rect(x, cx - 30, gy - 18, 6, 18, '#2a160c');
    PX.rect(x, cx + 24, gy - 18, 6, 18, '#2a160c');
    PX.rect(x, cx - 36, gy - 92, 72, 60, '#5a1814');
    PX.rect(x, cx - 36, gy - 92, 72, 2, '#8a2a20');
    PX.rect(x, cx - 36, gy - 92, 3, 60, '#7a2018');
    PX.rect(x, cx + 33, gy - 92, 3, 60, '#3a0e0c');
    PX.rect(x, cx - 24, gy - 82, 48, 32, '#2a1a10');
    for (let yy = gy - 81; yy < gy - 51; yy += 3) PX.rect(x, cx - 23, yy, 46, 1, '#8a6a3a');
    PX.rect(x, cx - 24, gy - 51, 48, 2, EC.gold);
    PX.rect(x, cx - 2, gy - 82, 4, 3, EC.goldHi);
    PX.rect(x, cx - 36, gy - 32, 72, 14, '#3a120e');
    PX.rect(x, cx - 36, gy - 32, 72, 1, '#6a2018');
    for (let i = cx - 30; i < cx + 30; i += 12) PX.rect(x, i, gy - 28, 6, 6, EC.green);
    PX.rect(x, cx - 60, gy - 44, 120, 5, '#4a2a18');
    PX.rect(x, cx - 60, gy - 44, 120, 1, '#7a4a2a');
    PX.rect(x, cx - 62, gy - 45, 4, 7, EC.gold);
    PX.rect(x, cx + 58, gy - 45, 4, 7, EC.gold);
    roofPoly(x, cx, gy - 92, 76, 16, '#2a1410', '#5a3020');
    PX.rect(x, cx - 2, gy - 112, 4, 6, EC.gold);
    PX.rect(x, cx - 1, gy - 114, 2, 2, EC.goldHi);
  }

  drawScreen(x, cx, gy, w, h) {
    const n = 6, top = gy - h, x0 = Math.round(cx - w / 2), r = U.rng(cx);
    for (let i = 0; i < n; i++) {
      const a = Math.round(x0 + (i * w) / n), b = Math.round(x0 + ((i + 1) * w) / n), lit = i % 2 === 0;
      PX.rect(x, a, top, b - a, h - 6, '#2a160c');
      PX.rect(x, a + 2, top + 3, b - a - 4, h - 12, lit ? '#d8c8a0' : '#a89870');
      PX.rect(x, a + 2, top + 3, b - a - 4, 6, lit ? '#2a4a7a' : '#1e3660');
      PX.rect(x, a + 2, top + h - 16, b - a - 4, 6, lit ? '#2a4a7a' : '#1e3660');
      const bx = a + 4, by = top + h - 18;
      PX.line(x, bx, by, bx + r.int(6, 12), top + r.int(26, 44), '#3a2418', 2);
      for (let k = 0; k < 4; k++) PX.rect(x, bx + r.int(2, 12), top + r.int(18, 60), 2, 2, r() < 0.5 ? '#c83a4a' : '#e87a8a');
    }
    PX.rect(x, x0, top, w, 1, '#5a3a22');
    PX.rect(x, x0 + 4, gy - 6, 6, 6, '#2a160c');
    PX.rect(x, x0 + w - 10, gy - 6, 6, 6, '#2a160c');
  }

  // 증기 분출 배관의 분출구 (분출은 EscapeMode가 그린다)
  drawNozzle(x, nx, gy) {
    for (let i = -22; i < 22; i += 8) PX.rect(x, nx + i, gy + 1, 4, 2, '#8a2a1e');
    PX.rect(x, nx - 4, gy, 8, 44, '#4a3418');
    PX.rect(x, nx - 4, gy, 2, 44, '#8a6a32');
    PX.rect(x, nx - 10, gy - 8, 20, 8, '#3a2a18');
    PX.rect(x, nx - 10, gy - 8, 20, 2, EC.gold);
    PX.rect(x, nx - 7, gy - 6, 14, 2, '#0c0806');
    PX.rect(x, nx - 11, gy - 2, 22, 2, '#2a1c0c');
  }

  // 정문 (맵 왼쪽 끝): 열린 문 너머 달빛 길 — 여기까지 오면 탈출(S-09)
  drawGate(x, gy) {
    const L = 44, R = 258, ot = 198, ox0 = L + 24, ox1 = R - 24;
    // 문 밖 풍경
    const g = x.createLinearGradient(0, ot, 0, gy);
    g.addColorStop(0, '#2a2a4a');
    g.addColorStop(0.6, '#5a5a80');
    g.addColorStop(1, '#8a86a8');
    x.fillStyle = g;
    x.fillRect(ox0, ot, ox1 - ox0, gy - ot);
    const r = U.rng(77);
    for (let i = ox0 - 10; i < ox1; i += r.int(26, 40)) roofPoly(x, i + 16, gy - 54 - r.int(0, 14), 40, 14, '#2a2a46', '#3a3a5a');
    PX.rect(x, ox0, gy - 52, ox1 - ox0, 52, '#262640');
    for (let i = ox0; i < ox1; i += 12) PX.rect(x, i, gy - 50 + ((i * 3) % 7), 8, 4, '#3a3a5e');
    PX.rect(x, ox0, gy - 12, ox1 - ox0, 12, '#8a86a8');
    PX.rect(x, ox0, gy - 12, ox1 - ox0, 1, '#b8b4d0');
    // 맵 끝 담장
    PX.rect(x, 0, 150, L, gy - 150, '#3a2a2c');
    for (let yy = 156, row = 0; yy < gy; yy += 9, row++) {
      PX.rect(x, 0, yy, L, 1, '#24181a');
      for (let i = row % 2 ? 0 : 11; i < L; i += 22) PX.rect(x, i, yy, 1, 9, '#24181a');
    }
    // 열린 문짝
    for (const [dx0, dw] of [[ox0, 16], [ox1 - 16, 16]]) {
      PX.rect(x, dx0, ot, dw, gy - ot, '#5a1814');
      PX.rect(x, dx0, ot, 2, gy - ot, '#7a2a20');
      for (let yy = ot + 14; yy < gy - 6; yy += 16) PX.rect(x, dx0 + 6, yy, 3, 3, EC.gold);
    }
    // 기둥
    for (const px of [L, R - 24]) {
      PX.rect(x, px, 120, 24, gy - 120, EC.lac);
      PX.rect(x, px, 120, 4, gy - 120, EC.lacHi);
      PX.rect(x, px + 19, 120, 5, gy - 120, EC.lacDk);
      PX.rect(x, px - 4, gy - 12, 32, 12, '#4e4656');
      PX.rect(x, px - 4, gy - 12, 32, 1, '#6e6478');
    }
    // 창방 · 공포
    PX.rect(x, L - 6, 178, R - L + 12, 20, EC.green);
    PX.rect(x, L - 6, 178, R - L + 12, 1, EC.greenHi);
    PX.rect(x, L - 6, 181, R - L + 12, 1, EC.goldDk);
    PX.rect(x, L - 6, 195, R - L + 12, 1, EC.goldDk);
    for (let i = L + 10; i < R - 10; i += 44) { PX.rect(x, i, 183, 30, 10, EC.blue); PX.circle(x, i + 15, 188, 3, EC.red); }
    PX.rect(x, L - 8, 166, R - L + 16, 12, '#1e1410');
    for (let i = L - 4; i < R + 4; i += 10) PX.rect(x, i, 169, 5, 6, EC.green);
    // 아래 지붕 · 문루 · 위 지붕 · 현판
    roofPoly(x, (L + R) / 2, 168, R - L + 20, 46, EC.tile, EC.tileHi);
    PX.rect(x, L + 30, 92, R - L - 60, 34, '#2a1810');
    for (let i = L + 36; i < R - 34; i += 26) {
      PX.rect(x, i, 98, 18, 22, '#6a3c1c');
      PX.rect(x, i + 3, 101, 12, 16, '#9a5a26');
      for (let k = i + 2; k < i + 18; k += 4) PX.rect(x, k, 98, 1, 22, '#2a160c');
    }
    PX.rect(x, L + 30, 92, R - L - 60, 4, EC.green);
    roofPoly(x, (L + R) / 2, 96, R - L - 40, 50, EC.tile, EC.tileHi);
    const cx = Math.round((L + R) / 2);
    PX.rect(x, cx - 26, 132, 52, 26, '#1e120a');
    PX.rect(x, cx - 24, 134, 48, 22, '#2a1a0e');
    PX.rect(x, cx - 26, 132, 52, 1, EC.goldHi);
    PX.rect(x, cx - 26, 157, 52, 1, EC.goldDk);
    pixelGlyph(x, '正', cx - 11, 145, 13, EC.goldHi);
    pixelGlyph(x, '門', cx + 11, 145, 13, EC.goldHi);
  }

  // ── 매 프레임 그리기 ───────────────────────────────────
  drawBackground(ctx, camX, t) {
    this.drawSkyV(ctx, this.sky, 0.05, ESC_SKY[0], ESC_SKY[ESC_SKY.length - 1]);
    this.drawTiled(ctx, this.far, camX * 0.16, 0.18, '#110c17');
    this.drawPlumes(ctx, this.farPlumes, camX * 0.16, t, 2400, '#2a2234', 0.18);
    this.drawTiled(ctx, this.mid, camX * 0.42, 0.32, '#120d14');
    this.drawPlumes(ctx, this.midPlumes, camX * 0.42, t, 2400, '#5a4c5e', 0.32);
    ctx.drawImage(this.fog, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
  }

  // 월드 레이어 위, 배우 뒤: 무너지는 마루 · 증기기관(플라이휠·피스톤·핵) · 환풍구(팬·루버·밸브) · 경보등
  drawProps(ctx, camX, t) {
    const vis = (x0, x1) => x1 > camX - 30 && x0 < camX + CFG.VIEW_W + 30;
    for (const f of this.hotFloors) if (vis(f.x1, f.x2)) this.drawHotFloorMoving(ctx, f, t);
    for (const p of this.platforms) if (p.kind === 'crumble' && !p.gone && vis(p.x1, p.x2)) this.drawCrumble(ctx, p, t);
    for (const l of this.lifts) if (vis(l.x1 - 12, l.x2 + 24)) this.drawLift(ctx, l, t);
    if (vis(this.D.vent.x - 60, this.E.bx + 106)) {
      this.drawVentMoving(ctx, t);
      ctx.save();
      ctx.translate(0, this.roomDy);   // 증기기관은 기관실 그림 좌표로 그린다
      this.drawEngineMoving(ctx, t);
      ctx.restore();
    }
    for (const l of this.alarmLamps) if (vis(l.x - 10, l.x + 10)) this.drawAlarmLamp(ctx, l, t);
  }

  // 끓는 도랑: 물거품이 올라와 터지고 물빛이 일렁인다 / 불씨 도랑: 숯이 숨 쉬듯 달아오르며 작은 불꽃이 핀다
  drawHotFloorMoving(ctx, f, t) {
    const { x1, x2 } = f, w = x2 - x1, gy = f.y == null ? this.groundY : f.y;
    const hs = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7 + x1 * 0.013) * 43758.5453; return v - Math.floor(v); };
    if (f.kind === 'boil') {
      for (let i = 0, n = Math.ceil(w / 14); i < n; i++) {
        const u = (t * (0.8 + hs(i, 1)) + hs(i, 2)) % 1, bx = Math.round(x1 + 5 + hs(i, 3) * (w - 10));
        if (u < 0.7) {
          const rr = 1 + Math.round(u * 3);
          PX.rect(ctx, bx - rr, gy - 3 - rr, rr * 2, rr, '#d8eee8');
          if (rr > 1) PX.rect(ctx, bx - rr + 1, gy - 2 - rr, rr * 2 - 2, rr - 1, '#5a8a84');
        } else if (u < 0.8) {
          PX.rect(ctx, bx - 3, gy - 6, 1, 1, '#ffffff');
          PX.rect(ctx, bx + 2, gy - 7, 1, 1, '#ffffff');
        }
      }
      for (let i = x1; i < x2 - 12; i += 18) PX.rect(ctx, i + 6 + Math.round(Math.sin(t * 3 + i * 0.07) * 4), gy - 2, 6, 1, '#e8f6f0');
    } else {
      for (let i = 0, n = Math.ceil(w / 9); i < n; i++) {
        const bx = Math.round(x1 + 3 + hs(i, 3) * (w - 6)), by = gy - 2 + Math.round(hs(i, 4) * 10);
        const k = 0.5 + 0.5 * Math.sin(t * (2 + hs(i, 5) * 3) + i * 1.7);
        PX.rect(ctx, bx, by, 3, 2, k > 0.75 ? '#ffb040' : k > 0.45 ? '#e0602a' : '#8a2a14');
        if (k > 0.82 && by < gy + 2) {
          const fh = 2 + Math.round((k - 0.82) * 30);
          PX.rect(ctx, bx + 1, by - fh, 1, fh, '#ff9a34');
          PX.rect(ctx, bx + 1, by - fh, 1, 1, '#ffe49a');
        }
      }
    }
  }

  // 무너지는 마루: 밟으면 흔들리며 내려앉다가 사라진다 (Level.updateCrumbles)
  drawCrumble(ctx, p, t) {
    const u = p.stand > 0 ? Math.min(1, p.stand / CFG.CRUMBLE_DELAY) : 0;
    const shake = u > 0 ? Math.round(Math.sin(t * 70 + p.x1) * (1 + u)) : 0;
    const y = p.y + Math.round(u * 5), len = p.x2 - p.x1;
    PX.rect(ctx, p.x1 + shake, y + 8, len, 4, '#3a2114');
    PX.rect(ctx, p.x1 + shake, y + 12, len, 3, EC.greenDk);
    for (let i = p.x1, k = 0; i < p.x2; i += 12, k++) {
      const dy = k % 3 === 1 ? 1 : 0, bw = Math.min(11, p.x2 - i);
      PX.rect(ctx, i + shake, y + dy, bw, 3, '#8a5a38');
      PX.rect(ctx, i + shake, y + dy, bw, 1, EC.floorHi);
      PX.rect(ctx, i + shake, y + 3 + dy, bw, 5, '#5a341f');
    }
    for (let i = p.x1 + 18; i < p.x2 - 10; i += 37) PX.line(ctx, i + shake, y + 1, i + 6 + shake, y + 7, '#1e100a', 1);
    for (let i = p.x1 + 10; i < p.x2; i += 50) {
      PX.rect(ctx, i + shake, y - 22, 4, 22, EC.lac);
      PX.rect(ctx, i + shake, y - 22, 1, 22, EC.lacHi);
    }
    if (u > 0) { ctx.globalAlpha = 0.5 * u; PX.rect(ctx, p.x1 + shake, y, len, 15, '#ffd8a0'); ctx.globalAlpha = 1; }
  }

  // 증기 승강판 (움직이는 부분): 도르래에서 내려온 쇠사슬 · 바닥 통에서 뻗는 피스톤 · 격자 발판 · 표시등
  // 표시등: 쉬는 중 초록(곧 출발하면 깜빡) · 움직이는 중 주황
  drawLift(ctx, l, t) {
    const y = Math.round(l.y), { x1, x2 } = l, w = x2 - x1, cx = Math.round((x1 + x2) / 2), gy = l.gy == null ? this.groundY : l.gy, rt = l.top - 46;
    for (const sx of [x1 + 5, x2 - 6]) for (let yy = rt + 12 + (Math.round(y) % 4); yy < y - 1; yy += 4) PX.rect(ctx, sx, yy, 1, 2, '#6a5e78');
    if (y < gy - 2) {
      PX.rect(ctx, cx - 5, y + 12, 10, gy - y - 12, '#8a8298');
      PX.rect(ctx, cx - 5, y + 12, 2, gy - y - 12, '#d8d0e0');
      PX.rect(ctx, cx + 3, y + 12, 2, gy - y - 12, '#4a4458');
      PX.rect(ctx, cx - 7, gy - 6, 14, 6, EC.brassDk);
    }
    PX.poly(ctx, [[cx - 16, y + 9], [cx + 16, y + 9], [cx + 6, y + 16], [cx - 6, y + 16]], '#3a3242');
    PX.rect(ctx, x1, y, w, 9, '#2a2430');
    for (let i = x1 + 4; i < x2 - 3; i += 6) PX.rect(ctx, i, y + 3, 3, 4, '#0c080c');
    PX.rect(ctx, x1, y, w, 2, EC.brassHi);
    PX.rect(ctx, x1, y + 2, w, 1, EC.brass);
    PX.rect(ctx, x1 - 3, y + 8, w + 6, 3, EC.brassDk);
    for (const ex of [x1 - 3, x2]) PX.rect(ctx, ex, y - 3, 3, 14, EC.brassDk);
    const u = (l.t % l.period) / l.period, soon = (u > 0.07 && u < 0.13) || (u > 0.57 && u < 0.63);
    const lamp = l.moving ? '#ffa040' : soon && Math.sin(t * 30) > 0 ? '#2a3a2a' : '#6af07a';
    PX.rect(ctx, x2 + 11, gy - 58, 6, 6, lamp);
    PX.rect(ctx, x2 + 11, gy - 58, 2, 2, '#ffffff');
  }

  drawFlywheel(ctx, cx, cy, R, ang) {
    for (let i = 0; i < 6; i++) {
      const a = ang + (i * TAU) / 6;
      PX.line(ctx, cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4), '#3a3242', 5);
      PX.line(ctx, cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4), '#5a5068', 1);
    }
    const ring = (rr, col, w) => {
      const N = 48;
      let px = cx + rr, py = cy;
      for (let k = 1; k <= N; k++) {
        const a = (k / N) * TAU, nx = cx + Math.cos(a) * rr, ny = cy + Math.sin(a) * rr;
        PX.line(ctx, px, py, nx, ny, col, w);
        px = nx; py = ny;
      }
    };
    ring(R, '#2a2430', 7);
    ring(R - 2, '#4a4054', 2);
    ring(R + 2, '#16121a', 1);
    const wa = ang + Math.PI;   // 평형추
    PX.circle(ctx, cx + Math.cos(wa) * (R - 10), cy + Math.sin(wa) * (R - 10), 6, '#3a3242');
    PX.circle(ctx, cx, cy, 11, EC.brassDk);
    PX.circle(ctx, cx, cy, 8, EC.brass);
    PX.circle(ctx, cx - 2, cy - 2, 3, EC.brassHi);
  }

  drawEngineMoving(ctx, t) {
    const E = this.E, c = this.coreL, a = this.flyAng;
    this.drawFlywheel(ctx, E.fx, E.fy, E.fr, a);
    const px = E.fx + Math.cos(a) * E.crank, py = E.fy + Math.sin(a) * E.crank;
    const hx = px + Math.sqrt(E.rod * E.rod - (py - E.fy) * (py - E.fy));
    PX.rect(ctx, hx, E.fy - 2, E.cyl[0] - hx, 4, '#c8c0d0');
    PX.rect(ctx, hx, E.fy - 2, E.cyl[0] - hx, 1, '#f0ecf4');
    PX.line(ctx, px, py, hx, E.fy, '#4a4054', 6);
    PX.line(ctx, px, py, hx, E.fy, '#7a6e88', 2);
    PX.rect(ctx, hx - 8, E.fy - 7, 16, 14, '#2a2430');
    PX.rect(ctx, hx - 7, E.fy - 6, 14, 12, '#5a5068');
    PX.rect(ctx, hx - 7, E.fy - 6, 14, 1, '#8a7e98');
    PX.circle(ctx, px, py, 4, EC.brassHi);
    PX.circle(ctx, px, py, 2, EC.brassDk);
    // 압력계 바늘 — 핵이 깨지면 붉은 칸에서 떨린다
    const [gx, gg] = E.gauge;
    const ga = this.coreBroken ? -Math.PI * 1.25 + Math.PI * 1.42 + Math.sin(t * 40) * 0.08 : -Math.PI * 1.25 + Math.PI * (0.62 + 0.08 * Math.sin(t * 1.7));
    PX.line(ctx, gx, gg, gx + Math.cos(ga) * 7, gg + Math.sin(ga) * 7, '#5a1010', 1);
    PX.rect(ctx, gx - 1, gg - 1, 2, 2, '#2a1c0c');
    // 핵심 부품 (왕실 제어 장치의 붉은 핵)
    if (!this.coreBroken) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
      PX.circle(ctx, c.x, c.y, 14, '#5a0a10');
      PX.circle(ctx, c.x, c.y, 12, pulse > 0.5 ? '#ff3a3a' : '#d0222a');
      PX.circle(ctx, c.x - 3, c.y - 3, 5, pulse > 0.5 ? '#ff8a7a' : '#ff5a4a');
      PX.rect(ctx, c.x - 6, c.y - 7, 3, 2, '#ffe0d8');
      for (const dx of [-8, 0, 8]) {
        const hh = Math.round(Math.sqrt(17 * 17 - dx * dx));
        PX.rect(ctx, c.x + dx - 1, c.y - hh, 2, hh * 2, EC.brass);
        PX.rect(ctx, c.x + dx - 1, c.y - hh, 1, hh * 2, EC.brassHi);
      }
    } else {
      PX.circle(ctx, c.x, c.y, 13, '#1a0a0c');
      for (const [sx, sy, sw, sh] of [[-9, -2, 5, 4], [3, 4, 6, 3], [-2, -9, 4, 5], [5, -6, 3, 3], [-7, 6, 4, 3]]) PX.rect(ctx, c.x + sx, c.y + sy, sw, sh, '#5a1018');
      if (Math.sin(t * 23) > 0.5) PX.rect(ctx, c.x - 2, c.y - 1, 4, 3, '#ff5a3a');
      PX.line(ctx, c.x - 8, c.y - 15, c.x - 14, c.y + 4, EC.brass, 2);
      PX.line(ctx, c.x + 8, c.y - 15, c.x + 13, c.y + 2, EC.brass, 2);
      PX.line(ctx, c.x, c.y + 17, c.x + 4, c.y + 6, EC.brass, 2);
    }
  }

  drawVentMoving(ctx, t) {
    const v = this.D.vent, cx = v.x, gy = this.groundY;
    const x0 = cx - 38, y0 = gy - 150, w = 76, h = 108, fy = y0 + h / 2;
    const open = this.ventOpen ? U.clamp(this.ventT / 0.6, 0, 1) : 0;
    if (open > 0) {   // 안쪽 팬
      for (let k = 0; k < 4; k++) {
        const a = this.fanAng + (k * TAU) / 4, ca = Math.cos(a), sa = Math.sin(a);
        PX.poly(ctx, [[cx + ca * 6 - sa * 4, fy + sa * 6 + ca * 4], [cx + ca * 40 - sa * 12, fy + sa * 40 + ca * 12], [cx + ca * 40 + sa * 4, fy + sa * 40 - ca * 4], [cx + ca * 6 + sa * 4, fy + sa * 6 - ca * 4]], '#2a2430');
      }
      PX.circle(ctx, cx, fy, 7, '#4a4054');
      ctx.globalAlpha = 0.45 * open;
      PX.rect(ctx, x0, y0, w, h, '#8a7a90');
      ctx.globalAlpha = 1;
    }
    const n = 9, sh = h / n;   // 루버: 닫히면 빈틈없이, 열리면 얇게 눕는다
    for (let i = 0; i < n; i++) {
      const yy = Math.round(y0 + i * sh), th = Math.max(2, Math.round(sh * (1 - open * 0.78)));
      PX.rect(ctx, x0, yy, w, th, '#4a3a2a');
      PX.rect(ctx, x0, yy, w, 1, '#8a6a3a');
      if (th > 3) PX.rect(ctx, x0, yy + th - 1, w, 1, '#24180e');
    }
    // 밸브 핸들 — 열 때 돌아간다
    const va = this.ventOpen ? Math.min(1, this.ventT / 0.8) * Math.PI * 1.5 : 0;
    const hx = cx + 60, hy = gy - 100;
    PX.circle(ctx, hx, hy, 14, '#5a1410');
    PX.circle(ctx, hx, hy, 11, '#0c0608');
    for (let k = 0; k < 4; k++) {
      const a = va + (k * Math.PI) / 2;
      PX.line(ctx, hx, hy, hx + Math.cos(a) * 12, hy + Math.sin(a) * 12, '#c8302a', 2);
    }
    PX.circle(ctx, hx, hy, 3, EC.goldHi);
  }

  drawAlarmLamp(ctx, l, t) {
    const x = Math.round(l.x), y = Math.round(l.y);
    PX.rect(ctx, x - 1, y - 12, 2, 5, '#2a2430');
    PX.rect(ctx, x - 5, y - 8, 10, 3, EC.brassDk);
    const on = this.alarmOn && Math.sin(t * 5 + l.x * 0.01) > 0;
    PX.circle(ctx, x, y - 1, 5, on ? '#ff3a2a' : '#4a1418');
    if (on) PX.rect(ctx, x - 2, y - 4, 2, 2, '#ffd0c0');
    PX.rect(ctx, x - 6, y + 3, 12, 2, EC.brassDk);
  }

  // 맵 고유 조명 (가산 합성)
  drawPropLights(ctx, camX, t, vis) {
    const E = this.E, c = this.D.engine.core, gy = this.groundY;
    if (vis(c.x)) {
      if (!this.coreBroken) {
        ctx.globalAlpha = 0.5 + 0.25 * Math.sin(t * 3.2);
        ctx.drawImage(ASSETS.glow.red, c.x - 60, c.y - 60, 120, 120);
        ctx.globalAlpha = 0.16;
        ctx.drawImage(ASSETS.glow.red, c.x - 170, c.y - 170, 340, 340);
      } else if (Math.sin(t * 23) > 0.5) {
        ctx.globalAlpha = 0.45;
        ctx.drawImage(ASSETS.glow.red, c.x - 26, c.y - 26, 52, 52);
      }
      const fl = 0.42 + Math.sin(t * 9) * 0.06 + Math.sin(t * 23) * 0.04;
      ctx.globalAlpha = fl * (this.coreBroken ? 0.65 : 1);
      ctx.drawImage(ASSETS.glow.orange, E.bx + 52 - 70, gy - 62 - 70, 140, 140);
    }
    if (vis(this.D.room)) {   // 기관실 문 밖으로 새는 불빛
      ctx.globalAlpha = 0.18;
      ctx.drawImage(ASSETS.glow.orange, this.D.room - 80, gy - 150, 160, 160);
    }
    for (const f of this.hotFloors) {   // 불씨 도랑은 붉게, 끓는 도랑은 김에 비쳐 희끄무레하게
      const ember = f.kind !== 'boil', gy = f.y == null ? this.groundY : f.y;
      for (let i = f.x1 + 28; i < f.x2; i += 56) {
        if (!vis(i)) continue;
        ctx.globalAlpha = (ember ? 0.34 : 0.1) + Math.sin(t * 4 + i) * 0.05;
        ctx.drawImage(ember ? ASSETS.glow.orange : ASSETS.glow.white, i - 52, gy - 56, 104, 76);
      }
    }
  }

  // 기관실: 피스톤 배기 · 깨진 핵의 불꽃과 김 · 화실 불티
  ambient(dt, G) {
    this.flySpd = this.coreBroken ? Math.max(0, this.flySpd - dt * 0.8) : 2.4;
    this.flyAng = (this.flyAng + this.flySpd * dt) % TAU;
    if (this.ventOpen) this.fanAng += dt * (8 + Math.min(6, this.ventT * 4));
    // 끓는 도랑의 김 · 불씨 도랑의 불티 · 방화벽 발치의 터진 증기관
    const mid = G.cam.x + CFG.VIEW_W / 2;
    for (const f of this.hotFloors) {
      if (f.x2 < mid - 640 || f.x1 > mid + 640 || Math.random() > dt * (f.x2 - f.x1) * 0.03) continue;
      const gy = f.y == null ? this.groundY : f.y;
      if (f.kind === 'boil') G.fx.steam(U.rand(f.x1, f.x2), gy - 2, 1, { ang: -Math.PI / 2, smin: 20, smax: 50, rise: 20, c: '#e0e6ea', a: 0.28, r0: 3, r1: 14, lmin: 0.8, lmax: 1.5, drag: 0.6 });
      else G.fx.embers(U.rand(f.x1, f.x2), gy - 4, 1, 4);
    }
    for (const s of this.solids) {
      if (s.kind === 'breach' && Math.abs(s.x2 - mid) < 640 && Math.random() < dt * 10) {
        G.fx.steam(s.x2 + 18, s.bottom - 30, 1, { ang: 0.35, smin: 40, smax: 90, c: '#e6ecf0', a: 0.42, r1: 10, lmin: 0.5, lmax: 0.9 });
      }
    }
    if (Math.abs(mid - this.E.fx + 50) > 900) return;
    const E = this.E, c = this.D.engine.core;
    const stroke = Math.cos(this.flyAng) > 0.96;
    if (stroke && !this.stroked && this.flySpd > 0.5) {
      G.fx.steam(E.cyl[0] + E.cyl[2] - 8, E.cyl[1] - 4 + this.roomDy, 3, { ang: -Math.PI / 2, smin: 30, smax: 70, c: '#d8ccd8', a: 0.4, r1: 8 });
    }
    this.stroked = stroke;
    if (this.coreBroken) {
      if (Math.random() < dt * 5) G.fx.sparks(c.x, c.y, 3, 0, ['#ffd060', '#ff4a3a', '#ffffff'], 160, Math.PI);
      if (Math.random() < dt * 8) G.fx.steam(c.x + 14, c.y - 10, 1, { ang: -Math.PI / 2 - 0.4, smin: 20, smax: 60, c: '#cfc4d4', a: 0.4, r1: 10, lmin: 0.6, lmax: 1.2 });
    }
    if (Math.random() < dt * 2) G.fx.embers(E.bx + 52, this.groundY - 64, 1, 12);
  }
}

MAPS.push({
  id: 'escape', Level: EscapeLevel, Mode: EscapeMode, dir: -1,
  name: '기화궁 심장부', sub: '증기기관실 → 정문', clear: '탈출 성공',
  tag: '잠입·탈출 · 해시계 · 지하 기관실 · 금천교 계곡 · 탄고 구덩이 · 배수로 · 숨기', accent: '#d8383a', vignette: '12,4,10',
  width: 11712,
  height: 1300,     // 세로로 긴 맵: 층 높이 — 지붕 · 회랑 590~740 · 마당 936 · 지하(기관실 · 구덩이 · 배수로 · 계곡 바닥) 1216
  groundY: 1216,    // 맨 아래 바닥 = 지하층 (증기기관실 바닥)
  yardY: 936,       // 궁궐 마당 (맵 대부분의 걷는 바닥 — 마당 덩어리 kind: 'yard'의 윗면)
  bgRef: 646,       // 마당에 섰을 때 배경이 그린 그대로 보인다
  roomDy: 760,      // 기관실 그림(옛 한 화면 높이 그림)을 이만큼 내려 그린다 — 기관실 천장 760 · 바닥 1216
  wallL: 40, wallR: 80,
  room: 10694,                              // 여기서 오른쪽이 증기기관실 (지하 실내)
  exitX: 214, exitY: 936,                   // S-09 정문 — 탈출이 시작되면 열리고, 이보다 왼쪽에 닿으면 탈출 성공 (doors.exit)
  // 입구 · 출구 문 (js/flow.js StageDoor): 입구는 증기기관실 오른쪽 쇠벽의 쇠문 (왼쪽으로 걸어 들어와 증기기관을 돌아본다),
  //  출구는 서쪽 정문 (구운 그림은 열린 문 — 닫혀 있는 동안은 큰 문짝이 문 밖 풍경을 가린다)
  doors: {
    entry: { x1: 11650, x2: 11694, h: 118, y: 1216, dir: -1, face: 1, style: 'iron' },
    exit: { x1: 68, x2: 234, h: 258, y: 936, dir: -1, style: 'grand', reach: 214, fadeW: 50 },
  },
  engine: { x: 11450, range: 100, core: { x: 11456, y: 1126 } },   // S-01 · S-02
  vent: { x: 11086, range: 70 },            // S-04
  // 지하층(groundY)이 걷는 바닥인 구간 — 연기 덩어리 · 연기 가닥의 높이 기준 (나머지는 마당 yardY)
  lows: [[2700, 3568], [5304, 6340], [8642, 8905], [10218, 11712]],
  // S-05 연기 농도: 기본 0.6, 구역마다 짙거나(1.0 · 숨을 수 있다) 옅다(0.3 · 위험). 실제 농도 = 구역 농도 × 퍼진 정도 × 남은 연기 양(S-07)
  smokeBase: 0.6,
  smokeZones: [[10736, 11198, 1.0], [8790, 9126, 1.0], [7628, 8216, 0.3], [4548, 5108, 1.0], [1496, 2168, 0.3], [544, 1062, 1.0]],
  // 동선 (오른쪽 → 왼쪽). 층: 지하 1216 · 마당 936 · 회랑 · 지붕 590~740
  //  ① 지하 기관실 → 보일러 구덩이: 승강판을 타고 분출 배관 위 증기관으로, 또는 바닥에서 김을 피해 무너진 벽을 타고 올라 마당으로
  //  ② 무너진 회랑 · 누각: 마당 · 2층 회랑 · 지붕 세 층. 누각 지붕에서 끓는 구덩이를 건너뛰어 방화벽 틈으로
  //     — 구덩이에 빠지면 디딤돌을 밟고 왼쪽 배수로(지하)로 빠져, 대청 · 중문 밑을 지나 외조 마당 승강판으로 올라온다
  //  ③ 대청 · 중문 · 망루: 비계 → 대청 지붕 → 문루 마루 통로 (중문 쇠 덧문은 미끄럽다)
  //  ④ 끊어진 금천교: 다리 마루는 마당보다 높고, 그 아래 깊은 계곡 바닥이 끓는 금천 — 떨어지면 돌기둥을 타고 오른다
  //  ⑤ 배관 굴 → 탄고 구덩이: 굴을 나서면 지하 구덩이로 뛰어내려 승강판 셋을 갈아타고 회벽 투탄구로 다시 마당에 오른다
  //  ⑥ 궐내각사 · 누하 통로(불씨 도랑) · 서쪽 행각 → 정문
  // 가로막는 장애물 — 옆으로 지나갈 수 없고 시선도 가린다. 뛰어넘을 수 없는 높이는 벽을 타고 오른다
  //  yard 마당 (윗면 = 마당 바닥 · bottom 1020이면 그 밑이 배수로) · house 기관실 바깥 몸채(지붕 아래는 기관실)
  //  ruin 무너진 전각 벽(손이 걸린다) · breach 무너진 방화벽 아랫단 / wallTop 그 위 하늘까지 막힌 담 — 사이 틈으로만 넘는다
  //  gate 중문(slickBelow 아래는 쇠 덧문이라 붙을 수 없다) / gateLoft 문루 2층 — 사이 마루 통로로 넘는다
  //  abut 금천교 교대(span: 다리가 뻗는 쪽) · pier 계곡 바닥에서 솟은 돌기둥 · duct 배관 굴(아랫면 = 낮은 천장, 쇠라 붙을 수 없다)
  //  coalWall 탄고 회벽 아랫단 / coalWallTop 그 위 — 미끄러운 회벽이라 사이 투탄구로만 넘는다 (승강판을 타고 오른다)
  //  loft 서쪽 2층 행각(아래가 낮은 누하 통로) · stone 디딤돌.  bottom: 공중에 걸린 덩어리의 아랫면 · slick: 붙을 수 없는 면
  //  gy: 그림의 바닥 (없으면 마당 yardY)
  solids: [
    // 마당 — 사이사이 지하가 드러난 구덩이 · 계곡 · 승강로
    { x1: 0, x2: 2616, top: 936, kind: 'yard' },
    { x1: 3568, x2: 5192, top: 936, kind: 'yard' },
    { x1: 6452, x2: 6884, top: 936, kind: 'yard' },
    { x1: 6960, x2: 8642, top: 936, bottom: 1020, kind: 'yard' },   // 밑이 배수로
    { x1: 8905, x2: 10092, top: 936, kind: 'yard' },
    // ① 기관실 바깥 몸채 · 무너진 전각 벽
    { x1: 10694, x2: 11632, top: 380, bottom: 760, kind: 'house', slick: true },
    { x1: 10092, x2: 10218, top: 853, kind: 'ruin', gy: 1216 },
    // ② 방화벽 · 끓는 구덩이 디딤돌
    { x1: 8563, x2: 8642, top: 547, bottom: 936, kind: 'breach' },
    { x1: 8563, x2: 8642, top: -400, bottom: 415, kind: 'wallTop', slick: true },
    { x1: 8700, x2: 8742, top: 1170, kind: 'stone', gy: 1216 },
    { x1: 8812, x2: 8854, top: 1170, kind: 'stone', gy: 1216 },
    // ③ 중문 · 문루
    { x1: 7236, x2: 7351, top: 570, slickBelow: 662, bottom: 936, kind: 'gate' },
    { x1: 7236, x2: 7351, top: -400, bottom: 436, kind: 'gateLoft', slick: true },
    // ④ 금천교 교대 · 계곡 돌기둥
    { x1: 6340, x2: 6452, top: 855, kind: 'abut', span: -1, gy: 1216 },
    { x1: 6018, x2: 6088, top: 855, kind: 'pier', gy: 1216 },
    { x1: 5780, x2: 5850, top: 855, kind: 'pier', gy: 1216 },
    { x1: 5192, x2: 5304, top: 855, kind: 'abut', span: 1, gy: 1216 },
    // ⑤ 배관 굴 · 탄고 회벽
    { x1: 3568, x2: 4408, top: -400, bottom: 707, kind: 'duct', slick: true },
    { x1: 2616, x2: 2700, top: 936, kind: 'coalWall', slick: true, gy: 1216 },
    { x1: 2616, x2: 2700, top: -400, bottom: 777, kind: 'coalWallTop', slick: true },
    // ⑥ 서쪽 2층 행각 · 불씨 도랑 디딤돌
    { x1: 852, x2: 1300, top: -400, bottom: 700, kind: 'loft', slick: true },
    { x1: 1107, x2: 1152, top: 888, kind: 'stone' },
    { x1: 981, x2: 1026, top: 888, kind: 'stone' },
  ],
  // 마당 밑으로 드러난 지하 뒷벽 (그림만): pit 구덩이 · culvert 배수로 · gorge 계곡 · coal 탄고 구덩이
  backs: [
    { x1: 10218, x2: 10694, y1: 936, y2: 1216, kind: 'pit' },
    { x1: 8642, x2: 8905, y1: 936, y2: 1216, kind: 'pit' },
    { x1: 6884, x2: 6960, y1: 936, y2: 1216, kind: 'pit' },
    { x1: 6884, x2: 8642, y1: 1020, y2: 1216, kind: 'culvert' },
    { x1: 5304, x2: 6340, y1: 936, y2: 1216, kind: 'gorge' },
    { x1: 2700, x2: 3568, y1: 936, y2: 1216, kind: 'coal' },
  ],
  // 디디면 데어 튀어 오르는 바닥 (y: 그 바닥 높이): 방화벽 앞 끓는 구덩이 · 계곡 바닥의 끓는 금천 · 탄고 숯불 구덩이 · 누하 통로의 불씨 도랑
  hotFloors: [
    { x1: 8642, x2: 8905, y: 1216, kind: 'boil' },
    { x1: 5304, x2: 6340, y: 1216, kind: 'boil', stream: true },
    { x1: 2700, x2: 3316, y: 1216, kind: 'coal' },
    { x1: 894, x2: 1244, y: 936, kind: 'ember' },
  ],
  // 발판. 아래로 뛰어내리려면 S+Space
  //  style: pipe 증기관 · gallery 회랑 · roof 기와지붕(용마루를 밟는다, floor까지 위층 벽) · beam 부러진 대들보
  //         plank 비계 널 · tower 망루 마루 (drawTower가 그린다) · deck 금천교 다리 마루 (span: 교대에서 뻗는 쪽)
  //  gy: 그림의 바닥 (없으면 마당 yardY)
  walkways: [
    { x1: 10226, x2: 10576, y: 1005, style: 'pipe', posts: [10274, 10400, 10512], gy: 1216 },   // 보일러 구덩이: 분출 배관 위 증기관 (승강판과 이어진다)
    { x1: 9924, x2: 10092, y: 738, crumble: true },                            // 무너지는 마루 (밟고 0.5초 뒤)
    { x1: 9770, x2: 9924, y: 738, crumble: true },
    { x1: 9588, x2: 9770, y: 738, style: 'gallery', pillars: [9610, 9748], broken: true },
    { x1: 9728, x2: 10064, y: 616, style: 'beam', pillar: 9748 },              // 부러진 대들보
    { x1: 8916, x2: 9364, y: 738, style: 'gallery', pillars: [8933, 9140, 9347] },   // 누각 2층
    { x1: 8916, x2: 9364, y: 611, style: 'roof', floor: 738, posts: [8933, 9140, 9347] },   // 누각 지붕
    { x1: 8216, x2: 8384, y: 829, style: 'plank' },                            // 보수 중인 비계 3단
    { x1: 8216, x2: 8384, y: 725, style: 'plank' },
    { x1: 8227, x2: 8384, y: 621, style: 'plank' },
    { x1: 7544, x2: 8188, y: 725, style: 'gallery', pillars: [7566, 7852, 8166] },   // 대청 위층 회랑
    { x1: 7600, x2: 8132, y: 606, style: 'roof', floor: 725, posts: [7617, 7852, 8115] },   // 대청 지붕
    { x1: 7040, x2: 7208, y: 725, style: 'tower' },                            // 망루 가운데 마루
    { x1: 7026, x2: 7222, y: 598, style: 'tower' },                            // 망루 꼭대기
    { x1: 6214, x2: 6340, y: 855, style: 'deck', span: -1, gy: 1216 },         // 끊어진 금천교: 동쪽 다리 마루
    { x1: 5850, x2: 6018, y: 855, crumble: true },                             //   돌기둥 사이에 걸친 널빤지 (밟으면 무너진다)
    { x1: 5570, x2: 5780, y: 855, crumble: true },
    { x1: 5304, x2: 5374, y: 855, style: 'deck', span: 1, gy: 1216 },          //   서쪽 다리 마루
    { x1: 4604, x2: 4940, y: 690, style: 'roof', floor: 918, hall: true, posts: [4615, 4772, 4929] },   // 강둑 행각
    { x1: 2280, x2: 2560, y: 738, style: 'gallery', pillars: [2302, 2538] },   // 궐내각사 회랑
    { x1: 1720, x2: 2168, y: 690, style: 'roof', floor: 918, hall: true, posts: [1731, 1944, 2157] },   // 궐내각사
    { x1: 446, x2: 824, y: 690, style: 'roof', floor: 918, hall: true, posts: [457, 572, 698, 813] },   // 서쪽 행각 지붕
  ],
  // 증기 승강판: 바닥(bottom)에서 잠깐 쉬고 → 올라 → 꼭대기(top)에서 잠깐 쉬고 → 내려온다 (주기 period초). gy: 피스톤 통이 묻힌 바닥
  //  탄고의 세 대는 엇갈려 움직인다 — 앞 승강판이 꼭대기에 서면 다음 승강판이 마중 올라온다. 갈아타며 올라 마지막 꼭대기에서 투탄구로
  lifts: [
    { x1: 10576, x2: 10660, top: 1005, bottom: 1216, period: 6, offset: 0, gy: 1216 },   // 보일러 구덩이 → 증기관
    { x1: 6884, x2: 6960, top: 936, bottom: 1216, period: 6, offset: 3, gy: 1216 },      // 배수로 → 외조 마당
    { x1: 3210, x2: 3316, top: 1056, bottom: 1216, period: 5, offset: 0, gy: 1216 },
    { x1: 2972, x2: 3078, top: 980, bottom: 1170, period: 5, offset: 4.0, gy: 1216 },
    { x1: 2714, x2: 2820, top: 936, bottom: 1145, period: 5, offset: 3.0, gy: 1216 },
  ],
  scaffolds: [{ x1: 8216, x2: 8384, poles: [8224, 8300, 8376], top: 621 }],
  towers: [{ x1: 7026, x2: 7222, mid: 725, top: 598 }],
  stumps: [[9778, 870], [9930, 850], [10081, 829]],   // 무너진 회랑의 부러진 기둥 [x, 윗끝]
  crates: [],
  // 가마·병풍 뒤에 숨는다 (S). y = 그 층 마루
  hides: [
    { x: 9448, y: 936, w: 92, h: 104, kind: 'gama' },
    { x: 9042, y: 738, w: 96, h: 62, kind: 'screen' },
    { x: 8468, y: 936, w: 110, h: 96, kind: 'screen' },
    { x: 7712, y: 936, w: 110, h: 96, kind: 'screen' },
    { x: 6648, y: 936, w: 110, h: 96, kind: 'screen' },
    { x: 5052, y: 936, w: 92, h: 104, kind: 'gama' },
    { x: 2406, y: 936, w: 110, h: 96, kind: 'screen' },
    { x: 751, y: 936, w: 92, h: 104, kind: 'gama' },
  ],
  // 증기 분출 배관: 주기마다 예열(0.75초) 뒤 0.9초 분출 (y: 분출구 바닥 · h: 김 기둥 높이)
  //  계곡 바닥의 터진 배관은 다리 마루 위까지 뿜고, 배관 굴 · 배수로 안은 천장 바로 밑까지 뿜어 뛰어넘을 수 없다
  steamJets: [
    { x: 10456, y: 1216, h: 190, period: 3.2, offset: 0 },
    { x: 10344, y: 1216, h: 190, period: 3.2, offset: 1.6 },
    { x: 7964, y: 936, h: 190, period: 2.8, offset: 0.8 },
    { x: 8250, y: 1216, h: 196, period: 3.0, offset: 0.5 },
    { x: 7420, y: 1216, h: 196, period: 3.0, offset: 2.0 },
    { x: 6151, y: 1216, h: 521, period: 3.0, offset: 0 },
    { x: 5472, y: 1216, h: 521, period: 3.0, offset: 1.5 },
    { x: 4268, y: 936, h: 222, period: 3.0, offset: 0 },
    { x: 4044, y: 936, h: 222, period: 3.0, offset: 2.0 },
    { x: 3820, y: 936, h: 222, period: 3.0, offset: 1.0 },
  ],
  torches: [{ x: 10547, y: 1216 }, { x: 8972, y: 936 }, { x: 7404, y: 936 }, { x: 6536, y: 936 }, { x: 4520, y: 936 }, { x: 1636, y: 936 }, { x: 832, y: 936 }],
  stoneLanterns: [{ x: 9070, y: 936 }, { x: 7505, y: 936 }, { x: 6816, y: 936 }, { x: 3523, y: 1216 }, { x: 1454, y: 936 }],
  deumeu: { x: 1349, y: 936 },
  vents: [{ x: 11338, y: 1216 }, { x: 9812, y: 936 }, { x: 8076, y: 936 }, { x: 6732, y: 936 }, { x: 4716, y: 936 }, { x: 2028, y: 936 }, { x: 768, y: 936 }],
  alarmLamps: [[10848, 806], [11184, 806], [10672, 896], [9599, 702], [8602, 657], [7293, 611], [7964, 690], [9252, 593],
    [4772, 745], [4184, 728], [3764, 728], [1944, 745], [151, 694]],
  spawns: [
    { x: 10764, y: 1216, patrol: [10708, 10960], facing: -1 },   // 기관실
    { x: 9924, y: 936, patrol: [9756, 10064] },
    { x: 9168, y: 936, patrol: [8972, 9504], facing: -1 },
    { x: 9014, y: 936, patrol: [8930, 9140], facing: 1 },
    { x: 8216, y: 936, patrol: [8020, 8440] },
    { x: 7572, y: 936, patrol: [7432, 7824], facing: 1 },
    { x: 7040, y: 936, patrol: [6980, 7194] },
    { x: 7760, y: 1216, patrol: [7500, 8140], facing: 1 },   // 배수로 — 분출구 사이를 오간다
    { x: 4968, y: 936, patrol: [4562, 5150], facing: 1 },    // 강둑 — 다리 쪽을 본다
    { x: 1832, y: 936, patrol: [1496, 2112], facing: 1 },    // 궐내각사 마당
    { x: 740, y: 936, patrol: [600, 838], facing: 1 },
    // 위층 파수꾼
    { x: 9224, y: 738, patrol: [8944, 9336], facing: -1 },   // 누각 2층
    { x: 7964, y: 725, patrol: [7600, 8132], facing: -1 },   // 대청 회랑
    { x: 7124, y: 598, patrol: [7054, 7194], facing: -1 },   // 망루 꼭대기
    { x: 4772, y: 690, patrol: [4632, 4912] },               // 강둑 행각 지붕
    { x: 1944, y: 690, patrol: [1748, 2140], facing: 1 },    // 궐내각사 지붕
  ],
  // S-03 기계 보병: 처음부터 제자리에 무릎 꿇고 잠들어 있다가 경보에 깨어나 순찰한다 (때리거나 태울 수 없다)
  //  cine: true — 컷신 카메라가 비추는 대열. 무너진 회랑 아래에서 기관실 쪽을 보고 있다
  alarmSpawns: [
    { x: 9708, y: 936, patrol: [9616, 9868], facing: 1, cine: true },
    { x: 9638, y: 936, patrol: [9574, 9770], facing: 1, cine: true },
    { x: 9568, y: 936, patrol: [9518, 9686], facing: 1, cine: true },
    { x: 8104, y: 936, patrol: [8020, 8188], facing: -1 },
    { x: 7824, y: 606, patrol: [7628, 8048] },               // 대청 지붕
    { x: 6592, y: 936, patrol: [6494, 6860], facing: 1 },    // 외조 마당
    { x: 544, y: 936, patrol: [404, 712] },
  ],
  cineField: { x: 9714, y: 778, z: 1.3 },   // 컷신: 기계 보병 대열을 비추는 카메라 (초점 · 배율)
  checkpoints: [{ x: 11268, y: 1216 }],     // S-10 증기기관 직전
  hints: [
    { x: 10652, phase: 'escape', text: '승강판을 타고 증기관 위로 — 아래 분출 배관은 김 새는 소리가 나면 멈췄다 지나가라' },
    { x: 10372, phase: 'escape', text: '벽타기: 벽 쪽 A/D를 누른 채 Space를 거듭 — 벽을 차며 오른다 · 손을 떼고 Space면 멀리 찬다' },
    { x: 9560, phase: 'escape', text: '누각 지붕까지는 두 번 뛰어 건너라 · 가마와 2층 병풍 앞에서 S — 숨는다' },
    { x: 9168, phase: 'escape', text: '누각 지붕에서 끓는 구덩이를 건너뛰어 방화벽 틈으로 — 빠지면 디딤돌을 딛고 왼쪽 배수로로 빠져나간다' },
    { x: 8510, phase: 'escape', text: '비계를 딛고 대청 지붕으로 — 대청 안은 연기가 옅어 쉽게 들킨다' },
    { x: 7600, phase: 'escape', text: '중문 쇠 덧문은 미끄럽다 — 대청 지붕에서 뛰어 문루 마루로 · 망루 꼭대기에 파수꾼' },
    { x: 6564, phase: 'escape', text: '끊어진 금천교 — 돌기둥과 널빤지를 딛고 건너라 · 계곡에 떨어지면 돌기둥을 타고 오른다' },
    { x: 4534, phase: 'escape', text: '배관 굴은 천장이 낮아 분출구를 뛰어넘을 수 없다 — 김이 멎을 때 지나라' },
    { x: 3660, phase: 'escape', text: '굴을 나서면 탄고 구덩이 — 승강판을 갈아타고 올라 회벽 위 투탄구로 · 회벽은 미끄러워 붙을 수 없다' },
    { x: 2602, phase: 'escape', text: '궐내각사 마당은 연기가 옅다 — 회랑과 지붕으로 돌아가거나 병풍 뒤에 숨어라' },
    { x: 1398, phase: 'escape', text: '누하 통로는 천장이 낮고 바닥이 불씨 도랑 — 디딤돌을 짧게 뛰어 건너라' },
  ],
});
