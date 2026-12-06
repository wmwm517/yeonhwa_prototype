'use strict';
// ─────────────────────────────────────────────────────────────
// 맵 4 — 기화궁 심장부 · 잠입·탈출 (기능명세서 6장 S-01~S-10)
// 오른쪽 끝 증기기관실에서 왕실 제어 장치의 핵심 부품을 부수고(S-01·02) 경보가 울리면(S-03)
// 환풍구로 궁궐에 연기를 채운 뒤(S-04) 해시계가 다 돌기 전에(S-06) 왼쪽 끝 정문으로 빠져나간다(S-09).
// 진행 방향은 오른쪽 → 왼쪽. 진행 규칙은 js/escape.js(EscapeMode), 이 파일은 배경과 소품을 그린다.
//
//  x 0 ─ 정문 ─ 서쪽 행각·증기관(짙은 연기) ─ 망루 ─ 담장 ─ 병풍 대청(옅은 연기·회랑·지붕) ─ 비계 ─ 담장·높은 증기관
//        ─ 누각(짙은 연기·2층 병풍·지붕) ─ 무너진 회랑·대들보 ─ 잔해 ─ 분출 배관·증기관 ─ 승강판 ─ 증기기관실 ─ 4400
//  발판은 3층: 지면(456) · 중층(290~300) · 상층(190~214). 위층 길은 분출 배관을 피하지만 파수꾼이 서 있다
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
    // 증기기관 그림 기준점: 플라이휠 · 크랭크 · 실린더 · 보일러 · 압력계
    this.E = { fx: 4050, fy: 296, fr: 56, crank: 24, rod: 86, cyl: [4166, 286, 48, 22], bx: 4214, bw: 104, btop: 140, gauge: [4296, 214] };
    this.alarmLamps = D.alarmLamps.map(([x, y]) => ({ x, y }));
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
    const W = this.width, gy = this.groundY, D = this.D;
    const [c, x] = U.makeCanvas(W, 540);
    this.drawCourtyard(x, 0, D.room, gy);
    this.drawEngineRoom(x, D.room, W, gy);
    this.drawDoorway(x, D.room, gy);
    this.drawVentStatic(x, D.vent, gy);
    this.drawEngineStatic(x, gy);
    for (const vx of D.vents) this.drawFloorGrate(x, vx, gy, vx > D.room);
    for (const lx of D.stoneLanterns) drawStoneLantern(x, lx, gy, { stone: '#4e4656', stoneHi: '#6e6478', body: '#2e2228' });
    this.drawDeumeu(x, D.deumeu, gy);
    this.drawStumps(x, gy);
    // 발판 3층 (지면 · 중층 · 상층). 뒤에 있는 것부터: 대들보 → 지붕(위층 벽) → 회랑 → 망루 · 비계 → 증기관 → 승강판
    const W4 = D.walkways, by = (s) => W4.filter((p) => p.style === s);
    for (const p of by('beam')) this.drawBeam(x, p, gy);
    for (const p of by('roof')) this.drawRoofDeck(x, p, gy);
    for (const p of by('gallery')) this.drawGallery(x, p, gy);
    for (const t of D.towers || []) this.drawTower(x, t, gy);
    for (const s of D.scaffolds || []) this.drawScaffold(x, s, gy);
    for (const p of by('plank')) this.drawPlank(x, p);
    for (const p of by('pipe')) this.drawPipeWalk(x, p);
    for (const l of D.lifts || []) this.drawLiftStatic(x, l, gy);
    for (const s of this.solids) {
      if (s.kind === 'rubble') this.drawRubble(x, s, gy);
      else this.drawWall(x, s, gy);
    }
    for (const cr of D.crates) for (let s = 0; s < cr.stack; s++) this.drawCrate(x, cr.x, gy - 46 * (s + 1));
    for (const h of D.hides) this.drawHide(x, h);
    for (const j of D.steamJets) this.drawNozzle(x, j.x, gy);
    this.drawGate(x, gy);
    return c;
  }

  // ── 층마다 다른 발판 ───────────────────────────────────
  // 받침대가 설 높이: 그 자리에 담장·잔해가 있으면 그 윗면, 아니면 바닥
  baseAt(px, below) {
    for (const s of this.solids) if (px >= s.x1 && px <= s.x2 && s.top > below) return s.top;
    return this.groundY;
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
    const E = this.E;
    PX.rect(x, cx + 30, 38, 4124 - cx - 30, 12, '#4a3418');
    PX.rect(x, cx + 30, 38, 4124 - cx - 30, 2, '#9a7238');
    PX.rect(x, cx + 30, 48, 4124 - cx - 30, 2, '#2a1c0c');
    PX.rect(x, 4124, 38, 12, 140, '#4a3418');
    PX.rect(x, 4124, 38, 2, 140, '#9a7238');
    PX.rect(x, 4124, 166, E.bx - 4124, 12, '#4a3418');
    PX.rect(x, 4124, 166, E.bx - 4124, 2, '#9a7238');
    for (const [fx, fy, fw, fh] of [[cx + 60, 35, 5, 18], [cx + 140, 35, 5, 18], [4121, 90, 18, 5], [4170, 163, 5, 18]]) PX.rect(x, fx, fy, fw, fh, EC.brass);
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
    PX.rect(x, 3990, bb, 330, 36, '#1c1820');
    PX.rect(x, 3990, bb, 330, 2, '#4a4054');
    for (let i = 3996; i < 4316; i += 22) PX.rect(x, i, bb + 6, 2, 2, '#6a5e78');
    PX.rect(x, 3990, gy - 8, 330, 8, '#120e14');
    // 플라이휠 받침 (A자 틀)
    PX.line(x, E.fx - 38, bb, E.fx, E.fy, '#1e1a24', 8);
    PX.line(x, E.fx + 38, bb, E.fx, E.fy, '#1e1a24', 8);
    PX.line(x, E.fx - 37, bb, E.fx + 1, E.fy, '#3a3242', 2);
    PX.rect(x, E.fx - 26, bb - 46, 52, 5, '#2a2430');
    // 크로스헤드 안내 레일 · 실린더
    const [cx0, cy0, cw, ch] = E.cyl;
    PX.rect(x, 4104, E.fy - 9, cx0 - 4104, 3, '#4a4054');
    PX.rect(x, 4104, E.fy + 7, cx0 - 4104, 3, '#4a4054');
    PX.rect(x, 4104, E.fy - 12, 4, 26, '#2a2430');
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
    for (const [sx, top] of [[2996, 404], [3104, 388], [3212, 372]]) {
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

  // 무너진 기와지붕 조각 · 부러진 대들보 · 깨진 돌 더미 (윗면은 평평하게 밟힌다)
  drawRubble(x, s, gy) {
    const r = U.rng(3131), x1 = s.x1, x2 = s.x2, top = s.top;
    PX.poly(x, [[x1 - 14, gy], [x1 - 6, top + 34], [x1 + 2, top + 6], [x2 - 4, top + 2], [x2 + 6, top + 26], [x2 + 16, gy]], '#2a2230');
    for (let i = 0; i < 30; i++) {
      const sx = r.range(x1 - 4, x2 + 4), sy = r.range(top + 10, gy - 6), sr = r.int(5, 12);
      PX.circle(x, sx, sy, sr, r.pick(['#3e3546', '#463c4e', '#352d3c', '#4e4456']));
      PX.rect(x, sx - sr + 3, sy - sr + 2, sr, 1, '#62586e');
    }
    PX.line(x, x1 - 22, gy - 12, x2 - 14, top + 30, EC.lacDk, 10);
    PX.line(x, x1 - 22, gy - 16, x2 - 14, top + 26, EC.green, 3);
    PX.line(x, x1 - 22, gy - 13, x2 - 14, top + 29, EC.gold, 1);
    PX.poly(x, [[x2 - 16, top + 22], [x2 - 6, top + 14], [x2 - 2, top + 30], [x2 - 12, top + 34]], '#d8a070');
    PX.line(x, x2 + 18, gy - 4, x2 - 30, top + 52, EC.lacMid, 7);
    for (let i = x1; i < x2; i += 9) {
      PX.rect(x, i, top - 1, 8, 5, EC.tile);
      PX.rect(x, i, top - 1, 8, 1, EC.tileHi);
      PX.rect(x, i + 7, top, 1, 4, EC.tileLo);
    }
    for (let i = 0; i < 6; i++) {
      const tx = r.range(x1 - 10, x2 + 8), ty = r.range(top + 30, gy - 14);
      PX.rect(x, tx, ty, 10, 4, EC.tile);
      PX.rect(x, tx, ty, 10, 1, EC.tileHi);
    }
  }

  // 담장: 아래 장대석 두 단 · 붉은 전돌 꽃담 · 기와 지붕 (용마루 윗면을 밟는다)
  drawWall(x, s, gy) {
    const { x1, x2, top } = s, w = x2 - x1;
    PX.rect(x, x1, top + 10, w, gy - top - 10, '#3a1e1a');
    for (let yy = top + 12, row = 0; yy < gy - 30; yy += 7, row++) {
      PX.rect(x, x1, yy, w, 6, '#6a3a30');
      PX.rect(x, x1, yy, w, 1, '#7e4a3c');
      for (let i = x1 + (row % 2 ? 0 : 7); i < x2; i += 14) PX.rect(x, i, yy, 1, 6, '#3a1e1a');
    }
    for (let yy = gy - 30; yy < gy; yy += 15) {
      PX.rect(x, x1, yy, w, 14, '#5a5060');
      PX.rect(x, x1, yy, w, 1, '#7a7086');
      PX.rect(x, x1 + Math.round(w / 2), yy, 1, 14, '#3a3440');
    }
    const cx = Math.round((x1 + x2) / 2), cy = top + 36;
    PX.circle(x, cx, cy, 11, '#d8c8b0');
    PX.circle(x, cx, cy, 9, '#6a3a30');
    PX.rect(x, cx - 1, cy - 8, 2, 16, '#d8c8b0');
    PX.rect(x, cx - 8, cy - 1, 16, 2, '#d8c8b0');
    PX.rect(x, cx - 4, cy - 4, 8, 8, '#d8c8b0');
    PX.rect(x, cx - 2, cy - 2, 4, 4, '#6a3a30');
    PX.rect(x, x1, top + 10, 2, gy - top - 10, '#8a6a64');
    PX.rect(x, x2 - 3, top + 10, 3, gy - top - 10, '#1e1014');
    PX.rect(x, x1 - 10, top + 4, w + 20, 7, '#1c1a26');
    PX.rect(x, x1 - 10, top + 4, w + 20, 1, '#3a3648');
    for (let i = x1 - 10; i < x2 + 10; i += 6) PX.rect(x, i, top + 9, 4, 3, '#2a2836');
    PX.rect(x, x1 - 4, top - 1, w + 8, 6, '#24222e');
    PX.rect(x, x1 - 4, top - 1, w + 8, 1, '#4a4660');
    PX.rect(x, x1 - 6, top - 4, 5, 5, '#24222e');
    PX.rect(x, x2 + 1, top - 4, 5, 5, '#24222e');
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
    ctx.drawImage(this.sky, 0, 0);
    this.drawTiled(ctx, this.far, camX * 0.16);
    this.drawPlumes(ctx, this.farPlumes, camX * 0.16, t, 2400, '#2a2234');
    this.drawTiled(ctx, this.mid, camX * 0.42);
    this.drawPlumes(ctx, this.midPlumes, camX * 0.42, t, 2400, '#5a4c5e');
    ctx.drawImage(this.fog, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
  }

  // 월드 레이어 위, 배우 뒤: 무너지는 마루 · 증기기관(플라이휠·피스톤·핵) · 환풍구(팬·루버·밸브) · 경보등
  drawProps(ctx, camX, t) {
    const vis = (x0, x1) => x1 > camX - 30 && x0 < camX + CFG.VIEW_W + 30;
    for (const p of this.platforms) if (p.kind === 'crumble' && !p.gone && vis(p.x1, p.x2)) this.drawCrumble(ctx, p, t);
    for (const l of this.lifts) if (vis(l.x1 - 12, l.x2 + 24)) this.drawLift(ctx, l, t);
    if (vis(3870, 4320)) { this.drawVentMoving(ctx, t); this.drawEngineMoving(ctx, t); }
    for (const l of this.alarmLamps) if (vis(l.x - 10, l.x + 10)) this.drawAlarmLamp(ctx, l, t);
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
    const y = Math.round(l.y), { x1, x2 } = l, w = x2 - x1, cx = Math.round((x1 + x2) / 2), gy = this.groundY, rt = l.top - 46;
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
    const E = this.E, c = this.D.engine.core, a = this.flyAng;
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
  }

  // 기관실: 피스톤 배기 · 깨진 핵의 불꽃과 김 · 화실 불티
  ambient(dt, G) {
    this.flySpd = this.coreBroken ? Math.max(0, this.flySpd - dt * 0.8) : 2.4;
    this.flyAng = (this.flyAng + this.flySpd * dt) % TAU;
    if (this.ventOpen) this.fanAng += dt * (8 + Math.min(6, this.ventT * 4));
    if (Math.abs(G.cam.x + CFG.VIEW_W / 2 - 4000) > 900) return;
    const E = this.E, c = this.D.engine.core;
    const stroke = Math.cos(this.flyAng) > 0.96;
    if (stroke && !this.stroked && this.flySpd > 0.5) {
      G.fx.steam(E.cyl[0] + E.cyl[2] - 8, E.cyl[1] - 4, 3, { ang: -Math.PI / 2, smin: 30, smax: 70, c: '#d8ccd8', a: 0.4, r1: 8 });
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
  tag: '잠입·탈출 · 해시계 90초 · 3층 지붕길 · 숨기·승강판', accent: '#d8383a', vignette: '12,4,10',
  width: 4400,
  groundY: 456,
  wallL: 40, wallR: 80,
  room: 3650,                               // 여기서 오른쪽이 증기기관실 (실내)
  exitX: 214,                               // S-09 정문 — 이보다 왼쪽에 닿으면 탈출 성공
  engine: { x: 4190, range: 100, core: { x: 4196, y: 366 } },   // S-01 · S-02
  vent: { x: 3930, range: 70 },             // S-04
  // S-05 연기 농도: 기본 0.6, 구역마다 짙거나(1.0 · 숨을 수 있다) 옅다(0.3 · 위험). 실제 농도 = 구역 농도 × 퍼진 정도 × 남은 연기 양(S-07)
  smokeBase: 0.6,
  smokeZones: [[3680, 4010, 1.0], [2290, 2530, 1.0], [1460, 1880, 0.3], [400, 770, 1.0]],
  // 담장·잔해: 옆으로 지나갈 수 없고 시선도 가린다 — 뛰어넘는다
  solids: [
    { x1: 3220, x2: 3310, top: 330, kind: 'rubble' },
    { x1: 2128, x2: 2184, top: 360, kind: 'wall' },
    { x1: 1188, x2: 1244, top: 360, kind: 'wall' },
  ],
  // 발판 3층 — 지면(456) · 중층(290~300) · 상층(190~214). 아래로 뛰어내리려면 S+Space
  //  style: pipe 증기관 · gallery 회랑 · roof 기와지붕(용마루를 밟는다, floor까지 위층 벽) · beam 부러진 대들보
  //         plank 비계 널 · tower 망루 마루 (drawTower가 그린다)
  walkways: [
    { x1: 3300, x2: 3566, y: 290, style: 'pipe', posts: [3350, 3440, 3520] },   // 분출 배관 위로 지나는 증기관 (승강판과 이어진다)
    { x1: 3100, x2: 3220, y: 300, crumble: true },                             // 무너지는 마루 (밟고 0.5초 뒤)
    { x1: 2990, x2: 3100, y: 300, crumble: true },
    { x1: 2860, x2: 2990, y: 300, style: 'gallery', pillars: [2876, 2974], broken: true },
    { x1: 2960, x2: 3200, y: 204, style: 'beam', pillar: 2974 },               // 상층: 부러진 대들보
    { x1: 2380, x2: 2700, y: 300, style: 'gallery', pillars: [2392, 2540, 2688] },   // 누각 2층
    { x1: 2380, x2: 2700, y: 200, style: 'roof', floor: 300, posts: [2392, 2540, 2688] },   // 누각 지붕
    { x1: 2120, x2: 2330, y: 214, style: 'pipe', posts: [2168, 2300] },        // 담장 위로 넘어가는 높은 증기관
    { x1: 1880, x2: 2000, y: 372, style: 'plank' },                            // 보수 중인 비계 3단
    { x1: 1880, x2: 2000, y: 290, style: 'plank' },
    { x1: 1888, x2: 2000, y: 208, style: 'plank' },
    { x1: 1400, x2: 1860, y: 290, style: 'gallery', pillars: [1416, 1620, 1844] },   // 대청 위층 회랑
    { x1: 1440, x2: 1820, y: 196, style: 'roof', floor: 290, posts: [1452, 1620, 1808] },   // 대청 지붕
    { x1: 1040, x2: 1160, y: 290, style: 'tower' },                            // 망루 가운데 마루
    { x1: 1030, x2: 1170, y: 190, style: 'tower' },                            // 망루 꼭대기
    { x1: 700, x2: 940, y: 200, style: 'pipe', posts: [720, 920] },            // 서쪽 증기관
    { x1: 330, x2: 600, y: 262, style: 'roof', floor: 442, hall: true, posts: [338, 420, 510, 592] },   // 서쪽 행각 지붕
  ],
  // 증기 승강판: 바닥(bottom)에서 1초쯤 쉬고 → 2.2초에 걸쳐 증기관 높이(top)까지 올라 → 0.8초 쉬고 → 내려온다
  lifts: [{ x1: 3566, x2: 3626, top: 290, bottom: 456, period: 6, offset: 0 }],
  scaffolds: [{ x1: 1880, x2: 2000, poles: [1886, 1940, 1994], top: 208 }],
  towers: [{ x1: 1030, x2: 1170, mid: 290, top: 190 }],
  crates: [],
  // 가마·병풍 뒤에 숨는다 (S). y가 있으면 그 층 마루 위 (누각 2층 병풍)
  hides: [
    { x: 2760, w: 92, h: 104, kind: 'gama' },
    { x: 2470, y: 300, w: 96, h: 62, kind: 'screen' },
    { x: 2060, w: 110, h: 96, kind: 'screen' },
    { x: 1520, w: 110, h: 96, kind: 'screen' },
    { x: 880, w: 92, h: 104, kind: 'gama' },
  ],
  // 증기 분출 배관: 주기마다 예열(0.75초) 뒤 0.9초 분출 (지면만 덮는다 — 위층으로 피할 수 있다)
  steamJets: [
    { x: 3480, h: 150, period: 3.2, offset: 0 },
    { x: 3400, h: 150, period: 3.2, offset: 1.6 },
    { x: 1700, h: 150, period: 2.8, offset: 0.8 },
    { x: 780, h: 150, period: 3.0, offset: 1.2 },
  ],
  torches: [{ x: 3545, y: 456 }, { x: 2240, y: 456 }, { x: 1300, y: 456 }, { x: 660, y: 456 }],
  stoneLanterns: [2490, 1372],
  deumeu: 960,
  vents: [4110, 3020, 1780, 560],
  alarmLamps: [[3760, 46], [4000, 46], [3634, 136], [2868, 272], [2140, 344], [1216, 344], [1700, 262], [2620, 186], [151, 214]],
  spawns: [
    { x: 3700, y: 456, patrol: [3660, 3840], facing: -1 },
    { x: 3100, y: 456, patrol: [2980, 3200] },
    { x: 2560, y: 456, patrol: [2420, 2800], facing: -1 },
    { x: 2380, y: 456, patrol: [2260, 2480], facing: 1 },
    { x: 1880, y: 456, patrol: [1740, 2040] },
    { x: 1420, y: 456, patrol: [1320, 1600], facing: 1 },
    { x: 1040, y: 456, patrol: [940, 1150] },
    { x: 600, y: 456, patrol: [520, 700], facing: 1 },
    // 위층 파수꾼
    { x: 2600, y: 300, patrol: [2400, 2680], facing: -1 },   // 누각 2층
    { x: 1700, y: 290, patrol: [1440, 1820], facing: -1 },   // 대청 회랑
    { x: 1100, y: 190, patrol: [1050, 1150], facing: -1 },   // 망루 꼭대기
  ],
  // S-03 경보와 함께 나타나는 탈출로 병사
  alarmSpawns: [
    { x: 3720, y: 456, patrol: [3670, 3800], facing: 1 },
    { x: 2940, y: 456, patrol: [2860, 3060] },
    { x: 1800, y: 456, patrol: [1740, 1860], facing: -1 },
    { x: 1600, y: 196, patrol: [1460, 1760] },               // 대청 지붕
    { x: 400, y: 456, patrol: [300, 520] },
  ],
  checkpoints: [4060],                      // S-10 증기기관 직전
  hints: [
    { x: 3620, phase: 'escape', text: '승강판을 타고 증기관 위로 — 아래 분출 배관은 김 새는 소리가 나면 멈췄다 지나가라' },
    { x: 3290, phase: 'escape', text: '대들보로 뛰어오르면 무너지는 마루를 건너뛴다 · 아래 잔해는 두 번 뛰어 넘는다' },
    { x: 2840, phase: 'escape', text: '누각 지붕까지는 두 번 뛰어 건너라 · 가마와 2층 병풍 앞에서 S — 숨는다' },
    { x: 2300, phase: 'escape', text: '연기가 짙은 곳에서는 바로 옆이 아니면 들키지 않는다 · 담장은 높은 증기관으로 넘어라' },
    { x: 2090, phase: 'escape', text: '비계를 딛고 대청 지붕으로 — 대청 안은 연기가 옅어 쉽게 들킨다' },
    { x: 1380, phase: 'escape', text: '망루 꼭대기에 파수꾼 · 지붕에서 지붕으로 건너면 정문이 가깝다' },
  ],
});
