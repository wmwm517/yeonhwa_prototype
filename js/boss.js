'use strict';
// ─────────────────────────────────────────────────────────────
// 보스전 — 침묵의 고행자, 말라카이 (맵 5 기화궁 원당 · 천수 불전)
//
// 말라카이: 왕실 원당을 지키는 고행승. 입은 황동 호흡기(재갈)로 봉해져 말이 없고, 등에는 향로 보일러를 메었으며,
//   오른팔은 왕실 제어 장치(붉은 관절 불빛)가 박힌 증기 의수다. 무기는 증기 석장(錫杖)과 황동 염주
//
// 기믹
//  고요의 결계  몸 둘레를 도는 여덟 알의 황동 염주. 결계가 있는 동안 낫은 튕겨 나가고 얕게만 베인다 (guardHit · BOSS_GUARD_DMG)
//  잡념         연막 속에 서 있으면 잡념이 차오르고(BOSS_FOCUS_TIME) 염주가 흐려진다. 다 차면 결계가 깨져 염주가
//               바닥에 흩어지고 무릎을 꿇는다 → 무방비(BOSS_GROGGY_TIME): 낫이 들어가고, 첫 타격은 一擊(BOSS_EXECUTE_DMG),
//               이후 타격은 ×BOSS_GROGGY_MULT. 불(향로 폭발 · 타는 연기)에 닿아도 결계가 바로 불타 깨진다.
//               무방비가 끝나면 염주가 날아올라 결계가 다시 선다
//  1페이즈      석장 내려찍기 — 앞을 내리치고 바닥을 타고 양쪽으로 충격파가 달린다 (뛰어넘는다)
//               염주 탄 — 연호를 겨눈 부채꼴 (낫으로 쳐낼 수 있다) · 증기 장타 — 웅크렸다가 손바닥을 내밀고 돌진
//  2페이즈 60%  천수불이 깨어난다: 불상의 기계 팔이 연꽃 표식이 핀 자리를 내려친다 (BossMode.updateHands — 비켜선다).
//               말라카이의 정신이 불상을 움직이므로, 결계가 깨져 있는 동안은 불상도 멈춘다. 장타가 두 번 이어진다
//  3페이즈 25%  재갈이 깨진다: 사자후 — 숨을 들이켰다가 내지르는 소리의 고리가 궁 전체로 퍼진다. 연막을 날려 버리고
//               잡념도 씻어 낸다. 뛰어넘을 수 없다 → 닿기 직전 대시(무적)로 뚫고 지나간다
//  쓰러지면     무릎을 꿇었다가 결가부좌로 앉아 입적한다 — 처음이자 마지막 한마디
// ─────────────────────────────────────────────────────────────

const BC = {
  robe: '#3a3446', robeHi: '#5a5470', robeDk: '#24202e', robeLo: '#2e2a3a',
  kasa: '#8a3022', kasaHi: '#b8503a', kasaDk: '#521810', kasaLine: '#360e08',   // 괴색 가사 (금빛 불상 앞에서 갈리는 붉은 갈색)
  skin: '#b88466', skinSh: '#7a4a3a', skinHi: '#d8a684', lid: '#3a1a16',
  brass: '#b8893a', brassHi: '#e0b860', brassDk: '#6e5022', brassLo: '#8a6428',
  iron: '#2e2a36', ironHi: '#4e4658', ironDk: '#16121a', shaft: '#3a2a22', shaftHi: '#6a5040',
  joint: '#ff2a3a', jointDim: '#8a1a26', eye: '#ffc85a', eyeRage: '#ff4a3a',
  wrap: '#cfc6b8', wrapDk: '#958a82', sandal: '#5a3a22',
  bead: '#c08a3a', beadHi: '#f0d080', beadDk: '#4e3210', beadFog: '#8a7a9a', beadFogDk: '#3e344c',
};
// 말라카이 크기: drawBossPuppet의 그림 좌표(발 = 0,0 · 키 약 124)를 이 배율로 '다시 그린다'.
// 그림을 늘리는 게 아니라 좌표를 키워 1px 선으로 다시 찍으므로 픽셀이 뭉개지지 않는다. 판정(키 · 폭 · 공격 범위)도 같이 커진다
const BOSS_K = 1.4;
const BW = 540, BH = 440, BOX = 270, BOY = 418;   // 꼭두각시를 그리는 캔버스 · 발 위치
let _bS = null, _bSx, _bO, _bOx;

// 두 마디 팔: 어깨 → 손. 손이 닿지 않으면 아래팔이 늘어난다 (증기 의수의 피스톤)
function ik2(sx, sy, hx, hy, a, b) {
  const dx = hx - sx, dy = hy - sy, d = Math.hypot(dx, dy);
  if (d >= a + b - 0.5) return [sx + (dx / d) * a, sy + (dy / d) * a];
  const dd = Math.max(d, Math.abs(a - b) + 0.5);
  const off = Math.acos(U.clamp((a * a + dd * dd - b * b) / (2 * a * dd), -1, 1)), ang = Math.atan2(dy, dx);
  const e1 = [sx + Math.cos(ang + off) * a, sy + Math.sin(ang + off) * a];
  const e2 = [sx + Math.cos(ang - off) * a, sy + Math.sin(ang - off) * a];
  return e1[1] >= e2[1] ? e1 : e2;   // 팔꿈치는 아래로
}

// 말라카이 꼭두각시 (픽셀 그림). 좌표: 발 가운데가 (0, 0), 앞이 +x, 위가 -y
//  p.crouch 웅크림 · p.kneel 무릎 꿇기 · p.seat 결가부좌 — 셋 다 윗몸을 내린다 (다리는 땅에 붙어 있다)
//  p.bot · p.top 석장 아래 끝 · 위 끝 (그림 좌표). p.held면 앞손(의수)이 p.grip 자리를 쥔다, 아니면 p.fa
//  p.pa 뒷손 (윗몸 좌표) · p.paGrip이 있으면 뒷손도 석장을 쥔다 · p.palm 손바닥을 편다
//  p.mask 0 재갈 · 1 깨진 재갈 · 2 없음
function drawBossPuppet(c, p) {
  const col = (k) => (p.flash ? '#ffffff' : k);
  const K = BOSS_K, kw = (w) => Math.max(1, Math.round(w * K));   // 굵기 · 크기: 1px 선은 1px 그대로
  const down = Math.round(12 * p.crouch + 26 * p.kneel + 42 * p.seat);
  const oy = p.bob + down;
  const T = (x, y) => [x - p.lean * (y + 50), y + oy];   // 윗몸 좌표 → 그림 좌표 (엉덩이를 축으로 기운다)
  // 픽셀 도형: 그림 좌표를 K배 해 찍는다 (반올림은 여기서 한 번만)
  const rect = (k, x, y, w, h) => { c.fillStyle = col(k); c.fillRect(Math.round(x * K), Math.round(y * K), kw(w), kw(h)); };
  const line = (k, x0, y0, x1, y1, w) => PX.line(c, x0 * K, y0 * K, x1 * K, y1 * K, col(k), kw(w));
  const circ = (k, x, y, r) => PX.circle(c, x * K, y * K, r * K, col(k));
  const poly = (k, pts) => PX.poly(c, pts.map(([x, y]) => [x * K, y * K]), col(k));
  const ring = (k, x, y, r, w) => PX.ring(c, x * K, y * K, r * K, col(k), kw(w));
  const RU = (k, x, y, w, h) => { const [X] = T(x, y + h * 0.5); rect(k, X, y + oy, w, h); };
  const LU = (k, x0, y0, x1, y1, w) => { const a = T(x0, y0), b = T(x1, y1); line(k, a[0], a[1], b[0], b[1], w); };
  const CU = (k, x, y, r) => { const [X, Y] = T(x, y); circ(k, X, Y, r); };
  const PU = (k, pts) => poly(k, pts.map(([x, y]) => T(x, y)));
  const LA = (k, a, b, w) => line(k, a[0], a[1], b[0], b[1], w);
  const CA = (k, a, r) => circ(k, a[0], a[1], r);
  const lerp2 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  const B = p.bot, Tp = p.top, sd = [Tp[0] - B[0], Tp[1] - B[1]], sl = Math.hypot(sd[0], sd[1]) || 1, dir = [sd[0] / sl, sd[1] / sl];
  const [hx, hy] = p.head;
  const o = {};

  // 1) 등의 향로 보일러 (몸 뒤): 둥근 솥 · 뚜껑 · 굴뚝 · 압력계 · 불씨
  LU(BC.brassDk, -21, -92, -21, -120, 5);
  LU(BC.brass, -22, -92, -22, -119, 2);
  LU(BC.brassDk, -21, -120, -14, -128, 5);
  LU(BC.brassHi, -21, -121, -15, -127, 1);
  CU(BC.brassHi, -14, -128, 2);
  CU(BC.brassDk, -21, -79, 12);
  CU(BC.brass, -21, -80, 10);
  RU(BC.brassHi, -28, -86, 2, 9);
  RU(BC.brassDk, -33, -80, 24, 2);
  RU(BC.brassLo, -28, -95, 14, 4);
  RU(BC.brassHi, -28, -95, 14, 1);
  CU(BC.brassDk, -30, -72, 4);
  CU('#e8dcc0', -30, -72, 3);
  LU('#a01818', -30, -72, -28, -74, 1);
  RU(p.vent > 0.5 ? '#ffe08a' : '#ff8a3a', -18, -68, 3, 2);
  o.vent = T(-17, -67);
  o.chimney = T(-14, -130);

  // 2) 뒷팔 (사람 팔 · 넓은 소매 · 황동 팔찌). 염주를 쥐거나 손바닥을 편다
  const bs = T(-8, -96);
  const ph = p.paGrip != null ? lerp2(B, Tp, p.paGrip) : T(p.pa[0], p.pa[1]);
  const be = ik2(bs[0], bs[1], ph[0], ph[1], 22, 22);
  LA(BC.robeDk, bs, be, 8);
  LA(BC.robeDk, be, ph, 6);
  LA(BC.brassDk, lerp2(be, ph, 0.55), lerp2(be, ph, 0.8), 6);
  LA(BC.brass, lerp2(be, ph, 0.58), lerp2(be, ph, 0.78), 4);
  if (p.palm) { rect(BC.skinSh, ph[0] - 3, ph[1] - 5, 7, 9); rect(BC.skin, ph[0] - 2, ph[1] - 5, 5, 8); rect(BC.skinHi, ph[0] - 2, ph[1] - 5, 1, 7); }
  else { CA(BC.skinSh, ph, 3); CA(BC.skin, [ph[0] + 1, ph[1] - 1], 2); }
  if (p.handBeads) for (let i = 0; i < 5; i++) {
    const a = i * 1.2 + 0.4;
    rect(p.handBeads > 1 ? BC.beadHi : BC.bead, ph[0] + Math.cos(a) * 5 - 1, ph[1] + 4 + Math.sin(a) * 3, 2, 2);
  }
  o.palm = ph;

  // 3) 아랫몸: 결가부좌면 포갠 다리, 아니면 발 · 치맛자락
  const swing = Math.round(Math.sin(p.legPh) * p.legAmp);
  if (p.seat > 0.5) {
    poly(BC.robeLo, [[-34, 0], [36, 0], [33, -12], [20, -21], [-20, -21], [-32, -11]]);
    poly(BC.robe, [[-30, -2], [30, -2], [26, -14], [14, -19], [-14, -19], [-26, -12]]);
    rect(BC.robeHi, -14, -19, 28, 1);
    rect(BC.robeDk, -2, -15, 1, 13);
    rect(BC.robeDk, -18, -10, 10, 1);
    rect(BC.robeDk, 10, -9, 12, 1);
    rect(BC.wrap, 12, -16, 7, 3); rect(BC.wrapDk, 12, -14, 7, 1);
    rect(BC.wrap, -18, -13, 7, 3); rect(BC.wrapDk, -18, -11, 7, 1);
    rect(BC.kasaDk, -34, -2, 70, 2);
  } else {
    const foot = (fx, fy) => {
      rect(BC.wrapDk, fx - 4, fy - 5, 10, 5);
      rect(BC.wrap, fx - 4, fy - 5, 10, 2);
      rect(BC.sandal, fx - 5, fy - 1, 12, 1);
    };
    if (p.kneel > 0.5) {
      foot(18, 0);
      rect(BC.wrapDk, -30, -4, 12, 4); rect(BC.sandal, -31, -1, 13, 1);
    } else { foot(-10 - swing, 0); foot(8 + swing, 0); }
    // 치맛자락: 허리(윗몸)에서 발등(땅)까지 — 웅크리거나 무릎을 꿇으면 짧아지며 퍼진다
    const wl = T(-15, -58), wr = T(14, -58), spread = Math.round(4 * p.kneel + 2 * p.crouch);
    const hl = [-23 - spread + Math.round(swing * 0.4), -4], hr = [21 + spread + Math.round(swing * 0.4), p.kneel > 0.5 ? -8 : -4];
    poly(BC.robe, [wl, wr, hr, hl]);
    poly(BC.robeDk, [wl, [wl[0] + 7, wl[1]], [hl[0] + 9, hl[1]], hl]);
    line(BC.robeHi, wr[0] - 2, wr[1], hr[0] - 3, hr[1], 1);
    line(BC.robeLo, wl[0] + 13, wl[1], hl[0] + 16, hl[1], 1);
    line(BC.robeLo, wl[0] + 21, wl[1], hl[0] + 30, hl[1], 1);
    line(BC.kasaDk, hl[0], hl[1], hr[0], hr[1], 2);
    if (p.kneel > 0.5) { CU(BC.robeHi, 18, -64, 1); }
  }

  // 4) 윗몸: 승복 · 가사(왼어깨에서 앞허리로) · 띠 · 염주 목걸이
  PU(BC.robe, [[-16, -99], [11, -99], [15, -92], [14, -58], [-15, -58], [-17, -90]]);
  PU(BC.robeDk, [[-16, -99], [-9, -99], [-10, -58], [-15, -58], [-17, -90]]);
  LU(BC.robeHi, 13, -92, 13, -61, 1);
  PU(BC.kasa, [[-15, -101], [-6, -102], [14, -72], [14, -57], [4, -57], [-14, -82]]);
  LU(BC.kasaHi, -6, -102, 14, -72, 1);
  LU(BC.kasaLine, -12, -89, -3, -98, 1);
  LU(BC.kasaLine, -7, -78, 5, -91, 1);
  LU(BC.kasaLine, -1, -66, 11, -79, 1);
  LU(BC.kasaLine, -9, -92, 3, -72, 1);
  CU(BC.brassHi, -9, -95, 2);
  RU(BC.kasaDk, -15, -61, 30, 4);
  CU(BC.brassDk, 9, -59, 3);
  CU(BC.brassHi, 9, -59, 1);
  for (const [bx, by] of [[-4, -101], [0, -97], [4, -92], [7, -86], [8, -80]]) { CU(BC.beadDk, bx, by, 2); RU(BC.bead, bx - 1, by - 1, 2, 2); }
  CU(BC.brassDk, 8, -75, 3);
  RU(BC.brassHi, 7, -76, 2, 2);

  // 5) 머리: 민머리 · 황동 테와 연비 자리의 징 · 감은 눈 (깨어나면 빛난다) · 재갈 (호흡기)
  RU(BC.skinSh, -1, -107, 7, 7);
  const hc = [2 + hx, -117 + hy];
  CU(BC.skinSh, hc[0], hc[1], 11);
  CU(BC.skin, hc[0] + 1, hc[1] - 1, 10);
  RU(BC.skinHi, hc[0] + 2, hc[1] - 9, 5, 2);
  RU(BC.brassDk, hc[0] - 10, hc[1] - 5, 21, 2);
  RU(BC.brass, hc[0] - 10, hc[1] - 5, 21, 1);
  for (const [dx, dy] of [[-6, -9], [-1, -11], [5, -10]]) RU(BC.brassHi, hc[0] + dx, hc[1] + dy, 2, 2);
  RU(BC.skinSh, hc[0] - 4, hc[1] - 2, 3, 7);
  RU(BC.skin, hc[0] - 3, hc[1] + 4, 2, 3);
  RU(BC.skinSh, hc[0] + 4, hc[1] - 3, 6, 1);
  if (p.eye > 0.5) RU(p.rage ? BC.eyeRage : BC.eye, hc[0] + 6, hc[1] - 1, 4, 2);
  else RU(BC.lid, hc[0] + 5, hc[1], 5, 1);
  RU(BC.skinSh, hc[0] + 10, hc[1], 2, 3);
  o.eye = T(hc[0] + 8, hc[1]);
  o.mouth = T(hc[0] + 11, hc[1] + 7);
  if (p.mask === 0) {
    LU(BC.brassDk, hc[0] - 2, hc[1] + 9, -12, -97, 2);
    RU(BC.ironDk, hc[0] - 9, hc[1] + 4, 10, 2);
    PU(BC.brassDk, [[hc[0] + 1, hc[1] + 3], [hc[0] + 12, hc[1] + 3], [hc[0] + 15, hc[1] + 7], [hc[0] + 12, hc[1] + 12], [hc[0] + 2, hc[1] + 12]]);
    PU(BC.brass, [[hc[0] + 2, hc[1] + 4], [hc[0] + 11, hc[1] + 4], [hc[0] + 13, hc[1] + 7], [hc[0] + 11, hc[1] + 11], [hc[0] + 3, hc[1] + 11]]);
    for (const d of [5, 7, 9]) RU(BC.brassDk, hc[0] + 7, hc[1] + d, 6, 1);
    RU(BC.brassLo, hc[0], hc[1] + 4, 4, 7);
    RU(BC.brassHi, hc[0], hc[1] + 4, 1, 7);
  } else if (p.mask === 1) {
    RU(BC.ironDk, hc[0] - 9, hc[1] + 4, 10, 2);
    RU(BC.skin, hc[0] + 6, hc[1] + 3, 6, 8);
    RU(p.mouth ? '#ffb070' : '#2a0e10', hc[0] + 9, hc[1] + 6, 4, p.mouth ? 4 : 2);
    if (p.mouth) RU('#ff5a2a', hc[0] + 10, hc[1] + 7, 3, 2);
    PU(BC.brassDk, [[hc[0] + 1, hc[1] + 3], [hc[0] + 8, hc[1] + 3], [hc[0] + 6, hc[1] + 7], [hc[0] + 8, hc[1] + 12], [hc[0] + 2, hc[1] + 12]]);
    PU(BC.brass, [[hc[0] + 2, hc[1] + 4], [hc[0] + 6, hc[1] + 4], [hc[0] + 5, hc[1] + 7], [hc[0] + 6, hc[1] + 11], [hc[0] + 3, hc[1] + 11]]);
    RU(BC.brassLo, hc[0], hc[1] + 4, 4, 7);
    RU('#ff3a2a', hc[0] + 7, hc[1] + 5, 1, 1);
  } else {
    RU(BC.skin, hc[0] + 4, hc[1] + 3, 8, 8);
    RU(BC.skinSh, hc[0] + 8, hc[1] + 7, 4, 1);
  }

  // 6) 석장: 쇠 대 · 놋 고리 · 압력 통 · 머리의 큰 고리와 여섯 개의 작은 고리, 가운데 톱니
  const at = (u) => lerp2(B, Tp, u);
  LA(BC.ironDk, B, Tp, 4);
  LA(BC.shaft, B, Tp, 2);
  LA(BC.shaftHi, lerp2(B, Tp, 0.05), lerp2(B, Tp, 0.66), 1);
  for (const u of [0.22, 0.48]) CA(BC.brass, at(u), 2);
  LA(BC.brassDk, at(0.68), at(0.84), 7);
  LA(BC.brass, at(0.69), at(0.83), 5);
  LA(BC.brassHi, at(0.7), at(0.82), 1);
  CA(BC.brassDk, at(0.04), 2);
  const hcn = [Tp[0] + dir[0] * 7, Tp[1] + dir[1] * 7], ang = Math.atan2(dir[1], dir[0]);
  ring(BC.brassDk, hcn[0], hcn[1], 8, 3);
  ring(BC.brass, hcn[0], hcn[1], 8, 1);
  for (const sgn of [-1, 1]) for (let j = 0; j < 3; j++) {
    const a = ang + Math.PI + sgn * (1.0 + j * 0.55);
    ring(j === 1 ? BC.brassHi : BC.brass, hcn[0] + Math.cos(a) * 9, hcn[1] + Math.sin(a) * 9, 2, 1);
  }
  CA(BC.brassHi, hcn, 3);
  CA(BC.brassDk, hcn, 1);
  CA(BC.brassHi, [Tp[0] + dir[0] * 17, Tp[1] + dir[1] * 17], 2);
  o.top = hcn;

  // 7) 앞팔 (증기 의수): 놋 견갑 · 쇠 위팔 · 놋 아래팔 · 붉은 제어 관절
  const fs = T(8, -96);
  const fh = p.held ? at(p.grip) : T(p.fa[0], p.fa[1]);
  const fe = ik2(fs[0], fs[1], fh[0], fh[1], 21, 23);
  LA(BC.ironDk, fs, fe, 7);
  LA(BC.iron, fs, fe, 5);
  LA(BC.ironHi, fs, fe, 1);
  LA(BC.brassDk, fe, fh, 7);
  LA(BC.brass, fe, fh, 5);
  LA(BC.brassHi, lerp2(fe, fh, 0.15), lerp2(fe, fh, 0.75), 1);
  CA(BC.ironDk, fe, 4);
  rect(p.glow > 0.55 ? BC.joint : BC.jointDim, fe[0] - 1, fe[1] - 1, 3, 3);
  CA(BC.brassDk, fs, 7);
  CA(BC.brass, [fs[0], fs[1] - 1], 6);
  rect(BC.brassHi, fs[0] - 3, fs[1] - 6, 5, 2);
  rect(BC.brassDk, fs[0] - 1, fs[1] + 1, 2, 2);
  rect(BC.brassDk, fh[0] - 3, fh[1] - 3, 7, 6);
  rect(BC.brassHi, fh[0] - 2, fh[1] - 3, 4, 1);
  o.el = fe;
  return o;
}

// ─────────────────────────────────────────────────────────────
class Boss {
  constructor(D) {
    this.D = D;
    this.spawn = { x: D.bossX };
    this.reset();
  }

  reset() {
    const D = this.D;
    Object.assign(this, {
      x: D.bossX, y: D.groundY, vx: 0, vy: 0, hw: Math.round(22 * BOSS_K), h: Math.round(124 * BOSS_K), facing: -1,
      onGround: true, plat: null, hitWall: 0, landed: false, leftGround: false,
      maxHp: CFG.BOSS_HP, hp: CFG.BOSS_HP, hpShown: CFG.BOSS_HP,
      dead: false, deadT: 0, removed: false, killedBy: null,
      dormant: true,                   // 싸움 전 명상 중 — 때릴 수 없다
      state: 'meditate', st: 0, phase: 1, atk: null, atkCD: 1.2, lastAtk: null, roarCD: 0,
      barrier: true, focus: 0, groggy: 0, execUsed: false, reform: 0, beadsOn: 0, domeHit: 0,
      confusedT: 0, burnT: 0, fireTick: 0, stagger: 0, flashT: 0, hpBarT: 0, invuln: 0,
      noBlow: true,                    // 연막 속에서도 돌진 일격 대상이 아니다 (잡념 · 무방비 규칙을 따른다)
      anim: 0, walk: 0, eye: 0, eyeTo: 0, seat: 1, mask: 0, down: Math.round(42 * BOSS_K), coughT: 0, ventT: 0, struck: false,
      shots: [], waves: [], roar: null, pts: null,
    });
    this.beads = [];
    for (let i = 0; i < 8; i++) this.beads.push({ ang: (i / 8) * TAU, x: this.x, y: this.y - 40, vx: 0, vy: 0, rx: 0, ry: 0, free: false });
    this.updateBeads(0, null);
  }

  // 결계가 깨진 뒤 첫 타격만 '혼란' 취급 → game.js hitEnemy가 一擊으로 처리한다 (takeHit에서 피해량을 정한다)
  get confused() { return this.groggy > 0 && !this.execUsed && !this.dead; }
  hurtbox() {
    const h = this.h - this.down;
    return { x: this.x - this.hw, y: this.y - h, w: this.hw * 2, h };
  }
  setState(s) { this.state = s; this.st = 0; }

  // ── 피격 ───────────────────────────────────────────────
  // 결계(또는 변신 · 결계가 다시 서는 중)가 있으면 낫이 튕긴다 — true를 돌려주면 game.js는 보통 타격 처리를 건너뛴다.
  // 튕겨도 얕게 베인다(BOSS_GUARD_DMG): 붉은 타격 연출 없이 체력 바만 조금 깎인다. 변신 중(invuln)에는 그마저 없다
  guardHit(step, p, G) {
    if (this.dead) return true;
    if (!this.barrier && this.invuln <= 0 && this.reform <= 0) return false;
    this.damage(CFG.BOSS_GUARD_DMG, G, 'scythe');
    if (this.dead) return true;   // 얕은 상처로 쓰러졌다 (die가 연출한다)
    const hx = this.x - p.facing * 42, hy = this.y - 98 + this.down * 0.5;
    this.domeHit = 0.35;
    G.fx.sparks(hx, hy, 12, -p.facing, ['#fff4d0', '#ffd890', '#e0b860'], 300);
    G.fx.ring(hx, hy, 6, 46, 0.25, '#ffe0a0', 2);
    G.fx.light(hx, hy, 60, 'orange', 0.15, 0.4);
    G.fx.pulse(0.004, 0);
    p.vx = -p.facing * 200;
    G.addHitStop(0.045);
    G.addShake(0.12);
    SFX.bossClang();
    if (G.mode && G.mode.onDeflect) G.mode.onDeflect();
    return true;
  }

  takeHit(dmg, dir, A, execute, G) {
    if (execute) { dmg = CFG.BOSS_EXECUTE_DMG; this.execUsed = true; if (G.mode && G.mode.stats) G.mode.stats.executes++; }
    else if (this.groggy > 0) dmg *= CFG.BOSS_GROGGY_MULT;
    this.flashT = 0.1;
    this.damage(dmg, G, execute ? 'execute' : 'scythe');
    if (this.dead) return;
    this.vx = dir * A.knock * 0.25;
    if (this.groggy > 0) this.stagger = Math.max(this.stagger, A.finisher ? 0.3 : 0.12);
  }

  damage(n, G, kind) {
    if (this.dead || this.dormant || this.invuln > 0) return;
    if (kind === 'fire' && this.barrier) this.breakBarrier(G, 'fire');   // 불은 결계를 태운다
    this.hp = Math.max(0, this.hp - n);
    this.hpBarT = 2.5;
    // 페이즈 문턱: 넘으면 문턱에서 멈추고 변신한다 (변신 동안은 다치지 않는다)
    const th = this.phase === 1 ? CFG.BOSS_PHASE2 : this.phase === 2 ? CFG.BOSS_PHASE3 : 0;
    if (th > 0 && this.hp <= this.maxHp * th) { this.hp = this.maxHp * th; this.startPhase(this.phase + 1, G); return; }
    if (this.hp <= 0.001) this.die(G, kind);
  }

  applyFire(G, amount) {
    if (this.dead || this.dormant) return;
    const fresh = this.burnT <= 0;
    this.burnT = CFG.BURN_TIME;
    if (this.barrier && this.invuln <= 0) this.breakBarrier(G, 'fire');
    if (this.fireTick <= 0) {
      this.fireTick = 0.35;
      this.flashT = 0.06;
      this.damage(amount !== undefined ? amount : CFG.FIRE_TICK_DAMAGE, G, 'fire');
    }
    if (fresh && !this.dead) G.fx.flames(this.x, this.y - 70, 6, 12);
  }

  die(G, kind) {
    Object.assign(this, { dead: true, deadT: 0, hp: 0, atk: null, killedBy: kind, groggy: 0, reform: 0, burnT: 0, invuln: 0, stagger: 0 });
    this.shots.length = 0; this.waves.length = 0; this.roar = null;
    this.setState('dying');
    this.dropBeads(1.2);
    this.barrier = false;
    const j = this.pts ? this.pts.el : { x: this.x, y: this.y - 98 };
    G.fx.sparks(j.x, j.y, 18, 0, ['#ffd060', '#ff4a3a', '#ffffff'], 260, Math.PI);
    G.fx.steam(this.x - this.facing * 28, this.y - 112, 14, { c: '#e0d4e0', a: 0.6, smin: 40, smax: 140, r1: 16 });
    G.fx.impactFrame(0.14);
    G.fx.screenFlash('#ffffff', 0.18, 0.3);
    G.fx.shock(this.x, this.y - 98, 320, 0.6, 1.6);
    G.addHitStop(0.3);
    G.addShake(0.8);
    SFX.execute();
    G.onEnemyKilled(this, kind);
    if (G.mode && G.mode.onBossDown) G.mode.onBossDown(this);
  }

  // ── 결계 ───────────────────────────────────────────────
  breakBarrier(G, why) {
    if (!this.barrier || this.dead) return;
    Object.assign(this, { barrier: false, focus: 0, groggy: CFG.BOSS_GROGGY_TIME, execUsed: false, atk: null, reform: 0 });
    this.setState('groggy');
    this.vx *= 0.3;
    this.dropBeads(1);
    const cx = this.x, cy = this.y - 112;
    G.fx.ring(cx, cy, 10, 120, 0.4, '#ffe0a0', 3);
    G.fx.ring(cx, cy, 6, 70, 0.3, '#ffffff', 2);
    G.fx.sparks(cx, cy, 26, 0, ['#fff4d0', '#ffd890', '#e0b860', '#b8893a'], 380, Math.PI);
    G.fx.shock(cx, cy, 220, 0.45, 1.3);
    G.fx.light(cx, cy, 150, 'orange', 0.35, 0.55);
    G.fx.pulse(0.012, 0.025);
    G.fx.popup('破', cx, cy - 92, '#ffd890', 1.2);
    G.addShake(0.45);
    G.addHitStop(0.08);
    SFX.bossBreak();
    if (G.mode && G.mode.onBarrierBreak) G.mode.onBarrierBreak(why);
  }
  dropBeads(k) {
    for (const b of this.beads) {
      if (b.free) continue;
      b.free = true;
      b.vx = Math.cos(b.ang) * U.rand(90, 200) * k + U.rand(-40, 40);
      b.vy = U.rand(-300, -140) * k;
    }
  }
  // 무방비가 끝나면 염주가 바닥에서 날아올라 몸 둘레로 돌아온다 (REFORM_TIME)
  startReform(G) {
    this.groggy = 0;
    this.reform = Boss.REFORM;
    for (const b of this.beads) { b.rx = b.x; b.ry = b.y; }
    if (this.state === 'groggy') this.setState('recover');
    G.fx.steam(this.x - this.facing * 28, this.y - 126, 8, { ang: -Math.PI / 2, smin: 30, smax: 90, c: '#d8ccd8', a: 0.45, r1: 12 });
    SFX.bossRaise();
  }
  finishReform(G) {
    this.reform = 0;
    this.barrier = true;
    this.focus = 0;
    for (const b of this.beads) b.free = false;
    this.domeHit = 0.4;
    G.fx.ring(this.x, this.y - 112, 24, 106, 0.35, '#ffe0a0', 2);
    SFX.bossReform();
  }

  // ── 페이즈 ─────────────────────────────────────────────
  startPhase(n, G) {
    this.phase = n;
    this.atk = null;
    this.invuln = n === 2 ? 1.9 : 2.1;
    this.focus = 0;
    this.burnT = 0;
    if (!this.barrier && this.reform <= 0) this.startReform(G);
    this.groggy = 0;
    this.setState('phase');
    this.vx = 0;
    G.fx.screenFlash('#ffe0b0', 0.12, 0.2);
    G.addHitStop(0.12);
    if (G.mode && G.mode.onPhase) G.mode.onPhase(n);
  }

  updatePhaseShift(dt, G) {
    const s = this.st, at = (v) => s - dt < v && s >= v;
    if (this.phase === 2) {
      if (at(0.1)) SFX.bossRaise();
      if (at(0.56)) {
        this.staffImpact(G, this.x + this.facing * 36, 0.7);
        if (G.mode && G.mode.awakenStatue) G.mode.awakenStatue();
      }
      if (s >= 1.75) { this.setState('idle'); this.atkCD = 0.9; }
    } else {
      if (s < 0.75 && Math.random() < dt * 20) {
        const m = this.pts ? this.pts.mouth : { x: this.x, y: this.y - 110 };
        G.fx.sparks(m.x, m.y, 1, this.facing, ['#ffd890', '#ff6a3a'], 90, 1.2);
      }
      if (at(0.75)) {   // 재갈이 깨진다
        this.mask = 1;
        const m = this.pts ? this.pts.mouth : { x: this.x, y: this.y - 110 };
        G.fx.debris(m.x, m.y, 8, ['#b8893a', '#e0b860', '#6e5022', '#2e2a36']);
        G.fx.sparks(m.x, m.y, 16, this.facing, ['#ffffff', '#ffd060', '#ff4a3a'], 280);
        G.fx.light(m.x, m.y, 80, 'red', 0.3, 0.7);
        G.addShake(0.35);
        SFX.bossCrack();
      }
      if (at(1.0)) { this.releaseRoar(G, false); this.roarCD = 7; }
      if (s >= 1.95) { this.setState('idle'); this.atkCD = 0.8; }
    }
  }

  // 석장으로 바닥을 짚는 충격 (연출 — 피해 없음)
  staffImpact(G, ix, k = 1) {
    const gy = this.y;
    G.fx.dust(ix, gy, Math.round(10 * k));
    G.fx.shock(ix, gy - 12, 260 * k, 0.5, 1.4 * k);
    G.fx.ring(ix, gy - 6, 8, 120 * k, 0.4, '#ffe0a0', 2);
    G.fx.light(ix, gy - 30, 160, 'orange', 0.35, 0.5);
    G.fx.pulse(0.01 * k, 0.02 * k);
    G.addShake(0.45 * k);
    SFX.bossSlam();
    SFX.gong();
  }

  // ── 업데이트 ───────────────────────────────────────────
  update(dt, G) {
    this.anim += dt;
    this.st += dt;
    for (const k of ['flashT', 'hpBarT', 'stagger', 'invuln', 'fireTick', 'domeHit', 'roarCD', 'atkCD']) if (this[k] > 0) this[k] -= dt;
    if (this.hpShown > this.hp) this.hpShown = Math.max(this.hp, this.hpShown - dt * this.maxHp * (this.flashT > 0 ? 0 : 0.3));
    this.eye = U.approach(this.eye, this.eyeTo, dt * 3);
    const M = G.mode;
    this.updateShots(dt, G);
    this.updateBeads(dt, G);
    let move = 0, speed = 0, decel = 900, direct = false;

    if (this.dead) {
      this.deadT += dt;
      this.updateDying(dt, G);
      decel = 600;
    } else if (this.dormant || (M && M.cine) || this.state === 'rise' || this.state === 'strike') {
      this.updateScripted(dt, G);
      decel = 1400;
    } else {
      // 연막 → 잡념 (결계가 서 있을 때만 차오른다)
      const inSmoke = G.smoke.contains(this.x, this.y - 98) || G.smoke.contains(this.x, this.y - 150) || G.smoke.contains(this.x, this.y - 42);
      this.confusedT = inSmoke ? 1 : 0;
      if (this.barrier && this.state !== 'phase') {
        if (inSmoke) {
          this.focus = Math.min(1, this.focus + dt / CFG.BOSS_FOCUS_TIME[this.phase - 1]);
          this.coughT -= dt;
          if (this.coughT <= 0) {
            this.coughT = U.rand(0.35, 0.7);
            const m = this.pts ? this.pts.mouth : { x: this.x, y: this.y - 110 };
            G.fx.steam(m.x, m.y, 2, { c: '#cbb8c8', a: 0.5, r1: 5, smin: 10, smax: 30 });
            SFX.cough();
          }
        } else this.focus = Math.max(0, this.focus - CFG.BOSS_FOCUS_DECAY * dt);
        if (this.focus >= 1) this.breakBarrier(G, 'smoke');
      }
      // 화염 지속 피해
      if (this.burnT > 0) {
        this.burnT -= dt;
        this.damage(CFG.BURN_DPS * dt, G, 'fire');
        if (Math.random() < dt * 30) G.fx.flames(this.x + U.rand(-20, 20), this.y - U.rand(28, 140), 1, 8);
        if (Math.random() < dt * 5) SFX.crackle();
      }
      if (!this.dead) {
        if (this.groggy > 0) { this.groggy -= dt; if (this.groggy <= 0) this.startReform(G); }
        if (this.reform > 0) { this.reform -= dt; if (this.reform <= 0) this.finishReform(G); }
        if (this.state === 'phase') { this.updatePhaseShift(dt, G); decel = 1800; }
        else if (this.groggy > 0) {
          decel = 1200;
          this.ventT -= dt;
          if (this.ventT <= 0) {   // 무릎 꿇고 숨을 고른다: 보일러가 힘없이 김을 흘린다
            this.ventT = U.rand(0.5, 0.9);
            const v = this.pts ? this.pts.chimney : { x: this.x, y: this.y - 120 };
            G.fx.steam(v.x, v.y, 2, { ang: -Math.PI / 2, smin: 10, smax: 30, c: '#b8a8c0', a: 0.4, r1: 8, lmin: 0.6, lmax: 1.0 });
          }
        } else if (this.state === 'recover') { decel = 1200; if (this.st >= Boss.REFORM) this.setState('idle'); }
        else if (this.atk) ({ move, speed, decel, direct } = this.updateAttack(dt, G));
        else if (this.stagger > 0) decel = 900;
        else { this.state = 'idle'; ({ move, speed } = this.think(dt, G)); }
      }
    }

    if (!direct) {
      this.vx = U.approach(this.vx, move * speed, decel * dt);
      if (Math.abs(this.vx) > 260) this.vx = Math.sign(this.vx) * 260;   // 무거운 몸: 폭발에 크게 날아가지 않는다
    }
    this.vy = Math.min(this.vy + CFG.GRAVITY * dt, CFG.MAX_FALL);
    G.level.moveBody(this, dt);
    if (this.onGround && Math.abs(this.vx) > 10) this.walk += dt * Math.abs(this.vx) * 0.08;
    this.ambientSteam(dt, G);
  }

  // 등 보일러의 향 연기 (그림만)
  ambientSteam(dt, G) {
    if (!this.pts || Math.random() > dt * (this.dead ? 1.5 : 4)) return;
    const v = this.pts.chimney;
    G.fx.steam(v.x, v.y, 1, { ang: -Math.PI / 2 + U.rand(-0.3, 0.3), smin: 8, smax: 24, c: '#cfc0b8', a: 0.28, r0: 2, r1: 7, lmin: 0.9, lmax: 1.6, rise: 18, drag: 1.2 });
  }

  // 명상(싸움 전) · 일어서기 · 석장 짚기 — 컷신과 다시 시작할 때
  updateScripted(dt, G) {
    if (this.state === 'meditate') { this.seat = 1; return; }
    if (this.state === 'rise') {
      const u = U.clamp(this.st / Boss.RISE, 0, 1);
      this.seat = 1 - U.smooth01(u);
      this.beadsOn = Math.min(8, Math.floor(u * 9));
      if (this.st - dt < 0.05 && this.st >= 0.05) {
        G.fx.steam(this.x - this.facing * 25, this.y - 98, 8, { ang: -Math.PI / 2, smin: 20, smax: 70, c: '#d8ccd8', a: 0.45, r1: 12 });
        SFX.bossVent();
      }
      if (u >= 1) { this.beadsOn = 8; this.setState(this.dormant ? 'stand' : 'idle'); }
      return;
    }
    if (this.state === 'strike') {
      const s = this.st;
      if (!this.struck && s >= 0.34) {
        this.struck = true;
        this.staffImpact(G, this.x + this.facing * 36, 0.85);
        this.domeHit = 0.6;
        G.fx.ring(this.x, this.y - 112, 24, 124, 0.5, '#ffe0a0', 2);
      }
      if (s >= 0.9) this.setState(this.dormant ? 'stand' : 'idle');
    }
  }

  // ── 판단 ───────────────────────────────────────────────
  think(dt, G) {
    const P = G.player, dx = P.x - this.x, adx = Math.abs(dx);
    if (!P.dead) this.facing = dx >= 0 ? 1 : -1;
    let move = 0;
    if (adx > 190) move = this.facing;
    else if (adx < 96) move = -this.facing;
    const speed = [62, 82, 102][this.phase - 1] * (move === -this.facing ? 0.7 : 1);
    if (this.atkCD <= 0 && !P.dead && G.state === 'play' && this.reform <= 0) this.startAttack(this.pickAttack(P, adx), G);
    return { move, speed };
  }

  pickAttack(P, adx) {
    const high = P.y < this.y - 70;   // 위층 회랑 위
    const w = {
      slam: high ? 0 : adx < 240 ? 3 : adx < 420 ? 1.2 : 0.4,
      beads: high ? 3.5 : adx > 260 ? 2.2 : 0.8,
      dash: high ? 0 : adx > 140 && adx < 560 ? 2 : 0.3,
      roar: this.phase >= 3 && this.roarCD <= 0 ? 6 : 0,
    };
    if (w[this.lastAtk]) w[this.lastAtk] *= 0.4;
    let sum = 0;
    for (const k in w) sum += w[k];
    let r = Math.random() * sum;
    for (const k in w) { r -= w[k]; if (r <= 0) return k; }
    return 'beads';
  }

  startAttack(kind, G) {
    this.atk = { kind, t: 0, phase: 'wind', hit: false, n: 0 };
    this.lastAtk = kind;
    this.state = 'attack';
    if (kind === 'slam') SFX.bossRaise();
    else if (kind === 'beads') SFX.windup();
    else if (kind === 'dash') SFX.bossVent();
    else if (kind === 'roar') SFX.bossInhale(Boss.ROAR_WIND);
  }
  endAttack() {
    this.atk = null;
    const cd = [[1.0, 1.5], [0.75, 1.15], [0.55, 0.95]][this.phase - 1];
    this.atkCD = U.rand(cd[0], cd[1]);
  }
  get speedK() { return [1, 1.12, 1.24][this.phase - 1]; }

  // 공격 진행 → 이동 { move, speed, decel, direct(속도를 직접 정했다) }
  updateAttack(dt, G) {
    const a = this.atk, P = G.player, sp = this.speedK, face = () => { if (!P.dead) this.facing = P.x >= this.x ? 1 : -1; };
    const still = { move: 0, speed: 0, decel: 1600, direct: false };
    a.t += dt;
    if (a.kind === 'slam') {
      const wind = Boss.SLAM_WIND / sp;
      if (a.phase === 'wind') { if (a.t < wind * 0.4) face(); if (a.t >= wind) { a.phase = 'go'; a.t = 0; this.slamImpact(G); } }
      else if (a.phase === 'go') { if (a.t >= 0.12) { a.phase = 'rec'; a.t = 0; } }
      else if (a.t >= 0.5 / sp) this.endAttack();
      return still;
    }
    if (a.kind === 'beads') {
      const wind = Boss.BEAD_WIND / sp;
      if (a.phase === 'wind') { face(); if (a.t >= wind) { a.phase = 'go'; a.t = 0; this.throwBeads(G); } }
      else if (a.phase === 'go') { if (a.t >= 0.1) { a.phase = 'rec'; a.t = 0; } }
      else if (a.t >= 0.45 / sp) this.endAttack();
      return still;
    }
    if (a.kind === 'dash') {
      const wind = (a.n ? 0.3 : Boss.DASH_WIND) / sp;
      if (a.phase === 'wind') {
        if (a.t < wind * 0.6) face();
        if (Math.random() < dt * 30) G.fx.steam(this.x - this.facing * 34, this.y - 98, 1, { ang: this.facing > 0 ? Math.PI : 0, smin: 40, smax: 120, c: '#e0d4e0', a: 0.5, r1: 10 });
        if (a.t >= wind) { a.phase = 'go'; a.t = 0; a.hit = false; SFX.bossDash(); }
        return still;
      }
      if (a.phase === 'go') {
        this.vx = this.facing * Boss.DASH_SPEED;
        if (Math.random() < dt * 50) G.fx.steam(this.x - this.facing * 28, this.y - U.rand(28, 126), 1, { ang: this.facing > 0 ? Math.PI : 0, smin: 20, smax: 60, c: '#d8ccd8', a: 0.45, r1: 12, lmin: 0.3, lmax: 0.6 });
        const hb = { x: this.facing > 0 ? this.x : this.x - 92, y: this.y - 148, w: 92, h: 120 };
        if (!a.hit && !P.dead && U.overlap(hb, P.hurtbox())) {
          if (P.takeDamage(CFG.BOSS_DASH_DAMAGE, this.x, G, 'hit', a)) { a.hit = true; G.fx.hitStar(P.x, P.y - 60, 1.1, 0); }
        }
        if (a.t >= Boss.DASH_TIME || this.hitWall) {
          a.phase = 'rec'; a.t = 0;
          this.vx *= 0.35;
          if (this.hitWall) { G.addShake(0.4); G.fx.dust(this.x + this.facing * 28, this.y, 10, -this.facing); G.fx.sparks(this.x + this.facing * (this.hw + 4), this.y - 90, 8, -this.facing, ['#ffd890', '#b8893a'], 200); SFX.land(); SFX.bossClang(); }
        }
        return { move: 0, speed: 0, decel: 0, direct: true };
      }
      if (a.t >= 0.55 / sp) {
        if (this.phase >= 2 && a.n < 1 && !P.dead) { a.n++; a.phase = 'wind'; a.t = 0; a.hit = false; SFX.bossVent(); }   // 2페이즈부터 두 번
        else this.endAttack();
      }
      return { move: 0, speed: 0, decel: 1400, direct: false };
    }
    // roar
    if (a.phase === 'wind') {
      const m = this.pts ? this.pts.mouth : { x: this.x, y: this.y - 110 };
      if (Math.random() < dt * 40) {   // 숨을 들이켠다: 둘레의 김이 입으로 빨려 든다
        const ang = U.rand(0, TAU), r = U.rand(70, 150);
        G.fx.add({ type: 'steam', x: m.x + Math.cos(ang) * r, y: m.y + Math.sin(ang) * r, vx: -Math.cos(ang) * r * 2.2, vy: -Math.sin(ang) * r * 2.2,
          life: 0.45, r0: 6, r1: 2, c: '#e8dcc8', a: 0.4, drag: 0 });
      }
      if (a.t >= Boss.ROAR_WIND) { a.phase = 'go'; a.t = 0; this.releaseRoar(G, true); }
    } else if (a.phase === 'go') { if (a.t >= 0.55) { a.phase = 'rec'; a.t = 0; } }
    else if (a.t >= 0.55) { this.endAttack(); this.roarCD = 8.5; }
    return { move: 0, speed: 0, decel: 2000, direct: false };
  }

  // 석장 내려찍기: 앞을 치고, 친 자리에서 바닥을 타고 양쪽으로 충격파
  slamImpact(G) {
    const P = G.player, ix = this.x + this.facing * 182, gy = this.y;
    const hb = { x: Math.min(this.x, ix) - 24, y: gy - 96, w: Math.abs(ix - this.x) + 72, h: 96 };
    if (!P.dead && U.overlap(hb, P.hurtbox())) P.takeDamage(CFG.BOSS_SLAM_DAMAGE, this.x, G);
    for (const dir of [-1, 1]) this.waves.push({ x: ix, dir, v: 420 + 50 * this.phase, d: 0, max: 680, hit: false, t: 0, dust: 0 });
    G.fx.dust(ix, gy, 14);
    G.fx.debris(ix, gy - 4, 8, ['#3a2430', '#7a5634', '#c09458', '#b8893a']);
    G.fx.shock(ix, gy - 10, 200, 0.4, 1.3);
    G.fx.ring(ix, gy - 4, 6, 90, 0.3, '#ffe0a0', 3);
    G.fx.light(ix, gy - 24, 150, 'orange', 0.3, 0.55);
    G.fx.pulse(0.008, 0.02);
    G.addShake(0.55);
    SFX.bossSlam();
  }

  // 염주 탄: 뒷손에서 연호의 가슴을 겨눈 부채꼴
  throwBeads(G) {
    const P = G.player, n = [3, 5, 5][this.phase - 1];
    const h = this.pts ? this.pts.palm : { x: this.x + this.facing * 30, y: this.y - 96 };
    const aim = Math.atan2(P.y - 56 - h.y, P.x - h.x), speed = 290 + 40 * this.phase;
    for (let i = 0; i < n; i++) {
      const a = aim + (i - (n - 1) / 2) * 0.17;
      this.shots.push({ x: h.x, y: h.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, t: 0, spin: U.rand(0, TAU) });
    }
    G.fx.sparks(h.x, h.y, 6, this.facing, ['#fff4d0', '#e0b860'], 160);
    SFX.bossThrow();
  }

  // 사자후: 소리의 고리 (harm이 false면 3페이즈 변신의 첫 포효 — 연막만 날린다)
  releaseRoar(G, harm) {
    const m = this.pts ? this.pts.mouth : { x: this.x + this.facing * 12, y: this.y - 110 };
    this.roar = { x: m.x, y: m.y, r: 12, v: 980, max: 1250, hit: !harm, t: 0, harm };
    this.focus = 0;   // 포효가 잡념을 씻어 낸다
    for (const q of G.smoke.p) {   // 연막을 날려 버린다
      if (q.burn >= 0) continue;
      const dx = q.x - m.x, dy = q.y - m.y, d = Math.hypot(dx, dy) || 1;
      q.vx += (dx / d) * 560; q.vy += (dy / d) * 260;
      q.life = Math.min(q.life, q.age + U.rand(0.3, 0.55));
    }
    G.fx.shock(m.x, m.y, 900, 1.1, 2.4);
    G.fx.speedLines(m.x, m.y, 30, 60, 520, 0.45);
    G.fx.pulse(0.03, 0.05);
    G.fx.screenFlash('#fff0d0', 0.14, 0.22);
    G.fx.light(m.x, m.y, 200, 'white', 0.3, 0.5);
    G.fx.sparks(m.x, m.y, 16, this.facing, ['#ffffff', '#ffd890', '#ff6a3a'], 380);
    G.addShake(0.9);
    SFX.bossRoar();
  }

  // ── 쓰러짐: 물러서다 → 무릎 → 결가부좌 → 재갈이 떨어진다 → 눈의 빛이 꺼진다 ─
  updateDying(dt, G) {
    const s = this.st, at = (v) => s - dt < v && s >= v;
    if (at(0.55)) { G.fx.dust(this.x, this.y, 8); SFX.mechStep(); }
    if (at(1.15)) G.fx.dust(this.x, this.y, 6);
    if (at(1.9) && this.mask < 2) {
      this.mask = 2;
      const m = this.pts ? this.pts.mouth : { x: this.x, y: this.y - 80 };
      G.fx.debris(m.x, m.y, 5, ['#b8893a', '#e0b860', '#6e5022']);
      SFX.hackHit();
    }
    if (at(2.0)) {   // 마지막 숨: 보일러가 길게 김을 내쉰다
      const v = this.pts ? this.pts.chimney : { x: this.x, y: this.y - 100 };
      G.fx.steam(v.x, v.y, 18, { ang: -Math.PI / 2, smin: 30, smax: 110, c: '#e0d6e0', a: 0.5, r1: 16, lmin: 1.0, lmax: 1.8, rise: 30, drag: 1.5 });
      SFX.bossVent();
    }
    if (at(2.3)) this.eyeTo = 0;
  }

  // ── 투사체 · 충격파 · 사자후 ──────────────────────────
  updateShots(dt, G) {
    const P = G.player, L = G.level, gy = L.groundY;
    // 낫으로 쳐낼 수 있다: 공격 판정 시간에 낫 범위 안의 염주 탄은 부서진다
    let swat = null;
    if (P.atk && !P.dead) {
      const A = P.atk.A || ATTACKS[P.atk.step];
      if (P.atk.t >= A.active[0] && P.atk.t <= A.active[1] + 0.04)
        swat = { x: P.facing > 0 ? P.x - 10 : P.x + 10 - A.reach, y: P.y - A.height - 6, w: A.reach, h: A.height + 6 };
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.t += dt; s.spin += dt * 14;
      s.x += s.vx * dt; s.y += s.vy * dt;
      let gone = s.t > 3 || s.y < -40;
      const box = { x: s.x - 5, y: s.y - 5, w: 10, h: 10 };
      if (!gone && (s.x < L.minX || s.x > L.maxX)) {   // 벽 · 닫힌 쇠문에 맞아 튄다
        gone = true;
        const wx = s.x < L.minX ? L.minX : L.maxX;
        G.fx.sparks(wx, s.y, 5, s.x < L.minX ? 1 : -1, ['#ffd890', '#b8893a'], 150, 1.2);
        SFX.beadPing();
      } else if (!gone && swat && U.overlap(box, swat)) {
        gone = true;
        G.fx.sparks(s.x, s.y, 8, P.facing, ['#ffffff', '#fff4d0', '#e0b860'], 240);
        G.fx.hitStar(s.x, s.y, 0.6, 0);
        G.addHitStop(0.025);
        SFX.beadPing();
      } else if (!gone && !P.dead && U.overlap(box, P.hurtbox())) {
        if (P.takeDamage(CFG.BOSS_BEAD_DAMAGE, s.x, G, 'hit', s)) { gone = true; G.fx.sparks(s.x, s.y, 6, 0, ['#ffd890', '#b8893a'], 160, Math.PI); }
      } else if (!gone && s.y >= gy - 4) {
        gone = true;
        G.fx.sparks(s.x, gy - 4, 5, 0, ['#ffd890', '#b8893a'], 140, 1.2);
        G.fx.dust(s.x, gy, 2);
      }
      if (gone) this.shots.splice(i, 1);
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i], step = w.v * dt;
      w.t += dt; w.x += w.dir * step; w.d += step;
      w.dust -= dt;
      if (w.dust <= 0) { w.dust = 0.035; G.fx.dust(w.x, gy, 1, w.dir); }
      if (!w.hit && !P.dead && P.y > gy - 30 && Math.abs(P.x - w.x) < 14 + P.hw && P.takeDamage(CFG.BOSS_WAVE_DAMAGE, w.x - w.dir * 30, G)) w.hit = true;
      if (w.x < L.minX || w.x > L.maxX) {   // 쇠문에 부딪혀 부서진다
        const wx = w.x < L.minX ? L.minX : L.maxX;
        G.fx.sparks(wx, gy - 12, 8, -w.dir, ['#fff4d8', '#e8c070', '#b8893a'], 220, 1.4);
        G.fx.dust(wx, gy, 4, -w.dir);
        this.waves.splice(i, 1);
      } else if (w.d >= w.max) this.waves.splice(i, 1);
    }
    const r = this.roar;
    if (r) {
      r.t += dt; r.r += r.v * dt;
      if (!r.hit && !P.dead) {
        const d = U.dist(r.x, r.y, P.x, P.y - 56);
        if (Math.abs(d - r.r) < 28 && P.takeDamage(CFG.BOSS_ROAR_DAMAGE, r.x, G)) r.hit = true;
      }
      if (r.r > r.max) this.roar = null;
    }
  }

  // 결계 염주: 몸 둘레를 돈다. 잡념이 찰수록 빨리 돌고 떨린다. 결계가 깨지면 바닥에 흩어졌다가 다시 날아오른다
  updateBeads(dt, G) {
    const cx = this.x, cy = this.y - 109 + this.down, gy = this.D.groundY;
    const spin = 1.3 + this.focus * 2.4, jit = this.focus * 3.5;
    for (const b of this.beads) {
      b.ang += dt * spin;
      const ox = cx + Math.cos(b.ang) * 64 + (jit ? U.rand(-jit, jit) : 0);
      const oy = cy + Math.sin(b.ang) * 16 + (jit ? U.rand(-jit, jit) * 0.6 : 0);
      if (!b.free) { b.x = ox; b.y = oy; continue; }
      if (this.reform > 0) {
        const u = U.clamp(1 - this.reform / Boss.REFORM, 0, 1), e = U.easeOutCubic(u);
        b.x = U.lerp(b.rx, ox, e);
        b.y = U.lerp(b.ry, oy, e) - Math.sin(u * Math.PI) * 46;
        continue;
      }
      b.vy += 1400 * dt;
      b.vx *= Math.exp(-1.4 * dt);
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y > gy - 3) {
        b.y = gy - 3;
        if (b.vy > 140 && G && Math.abs(b.x - G.player.x) < 700) SFX.beadPing();
        b.vy *= -0.35; b.vx *= 0.6;
      }
      if (G) b.x = U.clamp(b.x, G.level.minX + 4, G.level.maxX - 4);
    }
  }

  // ── 그림 ───────────────────────────────────────────────
  pose() {
    const a = this.atk, t = this.anim, s = this.st, sp = this.speedK;
    const lerp2 = (A, B, u) => [U.lerp(A[0], B[0], u), U.lerp(A[1], B[1], u)];
    const IDLE_B = [26, 0], IDLE_T = [32, -150];
    const p = {
      lean: 0, bob: Math.sin(t * 1.8) > 0.6 ? -1 : 0, crouch: 0, kneel: 0, seat: this.seat, legPh: this.walk, legAmp: 0,
      bot: IDLE_B, top: IDLE_T, grip: 0.47, held: true, fa: [8, -54],
      pa: [-12, -62], paGrip: null, palm: false, handBeads: 1,
      head: [0, 0], eye: this.eye, rage: this.phase >= 3, mask: this.mask, mouth: 0,
      flash: this.flashT > 0, glow: 0.6 + 0.4 * Math.sin(t * 6), vent: 0,
    };
    if (Math.abs(this.vx) > 12 && this.onGround && !a && this.state !== 'dying') { p.legAmp = 4; p.bob = -Math.round(Math.abs(Math.sin(this.walk))); }
    const MED_B = [44, 0], MED_T = [48, -150];
    const st = this.state;
    if (st === 'meditate' || (st === 'rise' && this.seat > 0.45)) {
      Object.assign(p, { bot: MED_B, top: MED_T, held: false, fa: [8, -50], pa: [-1, -50], handBeads: 0, head: [0, 2], bob: 0 });
    } else if (st === 'rise') {
      const u = 1 - this.seat / 0.45;
      Object.assign(p, { bot: lerp2(MED_B, IDLE_B, u), top: lerp2(MED_T, IDLE_T, u) });
    } else if (st === 'strike' || (st === 'phase' && this.phase === 2)) {
      const up = st === 'strike' ? 0.32 : 0.54;
      if (s < up) { const u = U.easeOutCubic(s / up); p.bot = lerp2(IDLE_B, [24, -40], u); p.top = lerp2(IDLE_T, [30, -190], u); p.lean = -0.05 * u; p.grip = 0.42; p.paGrip = u > 0.3 ? 0.3 : null; }
      else { const u = U.clamp((s - up) / 0.5, 0, 1); p.crouch = 0.35 * (1 - U.smooth01(u)); p.lean = 0.06 * (1 - u); }
    } else if (st === 'phase') {   // 3페이즈: 얼굴을 움켜쥐고 떨다가 → 재갈이 깨지며 젖혀지고 → 포효
      if (s < 0.75) { Object.assign(p, { pa: [12, -110], head: [2 + Math.round(Math.sin(t * 40)), 4], lean: 0.12, crouch: 0.3, handBeads: 0 }); }
      else if (s < 1.0) { Object.assign(p, { pa: [-30, -92], head: [-3, -3], lean: -0.1, mouth: 1 }); }
      else if (s < 1.55) { Object.assign(p, { pa: [-34, -74], head: [4, 2], lean: 0.18, crouch: 0.25, mouth: 1, vent: 1 }); }
      else { const u = U.smooth01((s - 1.55) / 0.4); Object.assign(p, { lean: 0.18 * (1 - u), crouch: 0.25 * (1 - u), head: [4 * (1 - u), 2 * (1 - u)] }); }
    } else if (st === 'groggy' || st === 'recover') {
      // 무릎을 꿇고 석장을 놓친다. 결계가 다시 서는 동안 석장을 짚고 일어선다
      const u = st === 'recover' ? U.smooth01(U.clamp(s / Boss.REFORM, 0, 1)) : 0;
      const k = st === 'groggy' ? U.easeOutCubic(U.clamp(s / 0.25, 0, 1)) : 1 - u;
      const DROP_B = [-50, -2], DROP_T = [98, -4];
      Object.assign(p, {
        kneel: k, lean: 0.14 * k, head: [3 * k, 7 * k], eye: this.eye * (1 - 0.8 * k),
        bot: lerp2(IDLE_B, DROP_B, k), top: lerp2(IDLE_T, DROP_T, k), held: k < 0.35,
        fa: [14, -48], pa: [-4, -52], handBeads: 0,
      });
      if (st === 'groggy') p.head[0] += Math.round(Math.sin(t * 3)), p.bob = 0;
    } else if (st === 'dying') {
      const DROP_B = [-56, -2], DROP_T = [92, -6];
      const back = U.clamp(s / 0.4, 0, 1), fall = U.smooth01(U.clamp((s - 0.35) / 0.45, 0, 1));
      const kn = U.smooth01(U.clamp((s - 0.4) / 0.4, 0, 1)), seat = U.smooth01(U.clamp((s - 1.0) / 0.6, 0, 1));
      Object.assign(p, {
        lean: -0.16 * back * (1 - kn) + 0.1 * kn * (1 - seat), kneel: kn * (1 - seat), seat,
        bot: lerp2(IDLE_B, DROP_B, fall), top: lerp2(IDLE_T, DROP_T, fall), held: fall < 0.3,
        head: [U.lerp(-2, 2, kn), U.lerp(-2, 5, kn)], fa: seat > 0.5 ? [8, -50] : [14, -50], pa: seat > 0.5 ? [-1, -50] : [-4, -54],
        handBeads: seat > 0.5 ? 1 : 0, mouth: 0, bob: 0, legAmp: 0,
      });
    } else if (a) {
      if (a.kind === 'slam') {
        const wind = Boss.SLAM_WIND / sp, RB = [18, -96], RT = [34, -246], SB = [-2, -64], ST = [140, -10];
        if (a.phase === 'wind') {
          const u = U.easeOutCubic(U.clamp(a.t / wind, 0, 1));
          Object.assign(p, { bot: lerp2(IDLE_B, RB, u), top: lerp2(IDLE_T, RT, u), grip: U.lerp(0.47, 0.3, u), paGrip: u > 0.35 ? 0.12 : null, lean: -0.06 * u, head: [-u, -u], handBeads: 0 });
        } else if (a.phase === 'go') {
          const u = U.clamp(a.t / 0.06, 0, 1);
          Object.assign(p, { bot: lerp2(RB, SB, u), top: lerp2(RT, ST, u), grip: 0.26, paGrip: 0.1, lean: 0.2 * u, crouch: 0.45 * u, handBeads: 0 });
        } else {
          const u = U.smooth01(U.clamp(a.t / (0.5 / sp), 0, 1));
          Object.assign(p, { bot: lerp2(SB, IDLE_B, u), top: lerp2(ST, IDLE_T, u), grip: U.lerp(0.26, 0.47, u), paGrip: u < 0.5 ? 0.1 : null, lean: 0.2 * (1 - u), crouch: 0.45 * (1 - u), handBeads: u < 0.5 ? 0 : 1 });
        }
      } else if (a.kind === 'beads') {
        const wind = Boss.BEAD_WIND / sp, UP = [-16, -116], OUT = [44, -96];
        if (a.phase === 'wind') { const u = U.easeOutCubic(U.clamp(a.t / wind, 0, 1)); Object.assign(p, { pa: lerp2(p.pa, UP, u), lean: -0.05 * u, handBeads: 2 }); }
        else if (a.phase === 'go') Object.assign(p, { pa: OUT, palm: true, lean: 0.12, handBeads: 0 });
        else { const u = U.smooth01(U.clamp(a.t / (0.45 / sp), 0, 1)); Object.assign(p, { pa: lerp2(OUT, p.pa, u), palm: u < 0.5, lean: 0.12 * (1 - u), handBeads: u < 0.6 ? 0 : 1 }); }
      } else if (a.kind === 'dash') {
        const wind = (a.n ? 0.3 : Boss.DASH_WIND) / sp, WB = [-44, -36], WT = [36, -150], GB = [-66, -56], GT = [34, -140];
        if (a.phase === 'wind') {
          const u = U.easeOutCubic(U.clamp(a.t / wind, 0, 1));
          Object.assign(p, { crouch: 0.65 * u, lean: -0.1 * u, pa: lerp2(p.pa, [-26, -72], u), palm: true, vent: u, bot: lerp2(IDLE_B, WB, u), top: lerp2(IDLE_T, WT, u), grip: 0.5, handBeads: 0 });
        } else if (a.phase === 'go') {
          Object.assign(p, { crouch: 0.45, lean: 0.3, pa: [56, -82], palm: true, vent: 1, bot: GB, top: GT, grip: 0.55, handBeads: 0 });
        } else {
          const u = U.smooth01(U.clamp(a.t / (0.55 / sp), 0, 1));
          Object.assign(p, { crouch: 0.45 * (1 - u), lean: 0.3 * (1 - u), pa: lerp2([56, -82], p.pa, u), palm: u < 0.5, bot: lerp2(GB, IDLE_B, u), top: lerp2(GT, IDLE_T, u), grip: U.lerp(0.55, 0.47, u), handBeads: u < 0.6 ? 0 : 1 });
        }
      } else if (a.kind === 'roar') {
        if (a.phase === 'wind') { const u = U.clamp(a.t / Boss.ROAR_WIND, 0, 1); Object.assign(p, { lean: -0.14 * u, head: [-2 * u, -2 * u], pa: lerp2(p.pa, [-24, -84], u), vent: u, bob: Math.round(-u) }); }
        else if (a.phase === 'go') Object.assign(p, { lean: 0.18, head: [4, 2], crouch: 0.25, mouth: 1, pa: [-34, -74], vent: 1 });
        else { const u = U.smooth01(U.clamp(a.t / 0.55, 0, 1)); Object.assign(p, { lean: 0.18 * (1 - u), head: [4 * (1 - u), 2 * (1 - u)], crouch: 0.25 * (1 - u), pa: lerp2([-34, -74], p.pa, u) }); }
      }
    } else if (this.stagger > 0) { p.lean = -0.14; p.head = [-1, 0]; }
    this.down = Math.round((12 * p.crouch + 26 * p.kneel + 42 * p.seat) * BOSS_K);
    return p;
  }

  render(ctx, alpha = 1, silhouette = false) {
    if (!_bS) { [_bS, _bSx] = U.makeCanvas(BW, BH); [_bO, _bOx] = U.makeCanvas(BW, BH); }
    const S = _bSx, O = _bOx, f = this.facing;
    S.clearRect(0, 0, BW, BH);
    S.save();
    S.translate(BOX, BOY);
    S.scale(f, 1);
    const o = drawBossPuppet(S, this.pose());
    S.restore();
    O.clearRect(0, 0, BW, BH);
    O.drawImage(_bS, 0, 0);
    O.globalCompositeOperation = 'source-in';
    O.fillStyle = silhouette ? '#2a0f1e' : '#0c0710';
    O.fillRect(0, 0, BW, BH);
    O.globalCompositeOperation = 'source-over';
    const X = Math.round(this.x) - BOX, Y = Math.round(this.y) - BOY;
    if (silhouette) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(_bO, X, Y);
      ctx.globalAlpha = 1;
      return;
    }
    this.drawBeads(ctx, -1);
    ctx.globalAlpha = alpha;
    // 두 칸 외곽선: 금빛 불상 앞에서도 실루엣이 끊기지 않게 (보스만)
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.drawImage(_bO, X + dx, Y + dy);
    ctx.drawImage(_bS, X, Y);
    ctx.globalAlpha = 1;
    this.drawBeads(ctx, 1);
    if (this.barrier && !this.dead && this.beadsOn >= 8) this.drawDome(ctx);
    const W = ([x, y]) => ({ x: this.x + f * x * BOSS_K, y: this.y + y * BOSS_K });
    this.pts = { el: W(o.el), eye: W(o.eye), mouth: W(o.mouth), top: W(o.top), palm: W(o.palm), vent: W(o.vent), chimney: W(o.chimney) };
  }

  // 염주 한 알 (side: -1 몸 뒤로 지나는 알 · 1 앞) — 잡념이 찬 만큼 앞에서부터 흐려진다
  drawBeads(ctx, side) {
    const fogN = this.focus * 8;
    for (let i = 0; i < 8; i++) {
      const b = this.beads[i];
      if (!b.free) {
        if (i >= this.beadsOn) continue;
        if ((Math.sin(b.ang) >= 0) !== (side > 0)) continue;
      } else if (side < 0) continue;
      const fog = i < fogN, dim = b.free && this.reform <= 0;
      const x = Math.round(b.x), y = Math.round(b.y), r = !b.free && Math.sin(b.ang) < 0 ? 3 : 4;
      PX.circle(ctx, x, y, r + 1, '#0c0710');
      PX.circle(ctx, x, y, r, fog ? BC.beadFogDk : dim ? '#3a2614' : BC.beadDk);
      PX.circle(ctx, x - (r > 2 ? 1 : 0), y - (r > 2 ? 1 : 0), r - 1, fog ? BC.beadFog : dim ? '#6e5022' : BC.bead);
      PX.rect(ctx, x - 1, y - r + 1, 1, 1, fog ? '#c8bcd8' : dim ? '#8a6a32' : BC.beadHi);
    }
  }

  // 고요의 결계: 몸을 감싼 희미한 금빛 테 (낫이 튕기면 밝아지고, 잡념이 차면 깜빡인다)
  drawDome(ctx) {
    const cx = Math.round(this.x), cy = Math.round(this.y - 90 + this.down * 0.5), t = this.anim;
    const flick = this.focus > 0.4 && Math.sin(t * 40) > 0.3 ? 0.4 : 1;
    ctx.globalAlpha = (0.16 + 0.06 * Math.sin(t * 3) + this.domeHit * 1.4) * flick;
    ellipseDots(ctx, cx, cy, 74, 106 - this.down * 0.5, this.domeHit > 0 ? '#fff4d0' : '#e8c070');
    ctx.globalAlpha *= 0.5;
    ellipseDots(ctx, cx, cy, 69, 100 - this.down * 0.5, '#e8c070', t * 1.5, t * 1.5 + 2);
    ctx.globalAlpha = 1;
  }

  // 연막 · 불 위에 그린다: 염주 탄 · 충격파 · 사자후 · 무방비 표시
  renderOverlay(ctx, t) {
    const gy = this.D.groundY;
    for (const s of this.shots) {
      for (let k = 3; k >= 1; k--) {
        ctx.globalAlpha = 0.18 * (4 - k);
        PX.rect(ctx, s.x - s.vx * 0.012 * k - 1, s.y - s.vy * 0.012 * k - 1, 3, 3, '#e0b860');
      }
      ctx.globalAlpha = 1;
      const x = Math.round(s.x), y = Math.round(s.y);
      PX.circle(ctx, x, y, 5, '#0c0710');
      PX.circle(ctx, x, y, 4, BC.beadDk);
      PX.circle(ctx, x - 1, y - 1, 3, BC.bead);
      PX.rect(ctx, x - 2 + Math.round(Math.cos(s.spin) * 1.5), y - 2 + Math.round(Math.sin(s.spin)), 2, 2, '#fff4d0');
    }
    for (const w of this.waves) {
      const fade = 1 - w.d / w.max;
      for (let i = 0; i < 7; i++) {
        const x = w.x - w.dir * i * 4, h = Math.round((28 - i * 3.6) * (0.4 + 0.6 * fade) + Math.sin(t * 40 + i) * 2);
        if (h < 2) continue;
        PX.rect(ctx, x - 2, gy - h, 4, h, i === 0 ? '#fff4d8' : i < 3 ? '#e8c070' : '#b8893a');
      }
      PX.rect(ctx, w.x - 1, gy - Math.round(30 * (0.4 + 0.6 * fade)) - 3, 2, 2, '#ffffff');
    }
    const r = this.roar;
    if (r) {
      const u = r.r / r.max;
      ctx.globalAlpha = 0.85 * (1 - u * 0.7);
      PX.ring(ctx, r.x, r.y, r.r, '#fff2d8', 4);
      ctx.globalAlpha = 0.5 * (1 - u);
      PX.ring(ctx, r.x, r.y, Math.max(2, r.r - 14), '#e8c070', 2);
      PX.ring(ctx, r.x, r.y, Math.max(2, r.r - 30), '#c8783a', 1);
      ctx.globalAlpha = 1;
    }
    if (this.dead || this.dormant) return;
    // 무방비: 머리 위를 도는 작은 별 · 남은 시간이 줄어드는 염주 고리
    if (this.groggy > 0) {
      const x = Math.round(this.x), top = Math.round(this.y - this.h + this.down) - 10;
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i * TAU) / 3;
        PX.rect(ctx, x + Math.cos(a) * 18 - 1, top + Math.sin(a) * 5, 2, 2, i === 0 ? '#ffe6a0' : '#d8c0f0');
      }
    }
    // 사자후 예고: 들이켜는 동안 입 앞에 좁혀 드는 고리
    const a = this.atk;
    if (a && a.kind === 'roar' && a.phase === 'wind' && this.pts) {
      const u = U.clamp(a.t / Boss.ROAR_WIND, 0, 1), m = this.pts.mouth;
      ctx.globalAlpha = 0.25 + 0.6 * u;
      PX.ring(ctx, m.x, m.y, Math.max(4, 90 * (1 - u) + 6), u > 0.8 ? '#ffffff' : '#ffd890', 2);
      ctx.globalAlpha = 1;
    }
  }

  renderLights(ctx) {
    if (!this.pts) return;
    const g = ASSETS.glow, P = this.pts, t = this.anim;
    if (this.eye > 0.05) {
      ctx.globalAlpha = 0.55 * this.eye;
      ctx.drawImage(this.phase >= 3 ? g.red : g.orange, P.eye.x - 15, P.eye.y - 15, 30, 30);
    }
    if (!this.dead) {
      ctx.globalAlpha = 0.3 + 0.2 * Math.sin(t * 6);
      ctx.drawImage(g.red, P.el.x - 14, P.el.y - 14, 28, 28);
    }
    ctx.globalAlpha = this.dead ? 0.15 : 0.35;
    ctx.drawImage(g.orange, P.vent.x - 13, P.vent.y - 13, 26, 26);
    if (this.barrier && !this.dead && this.beadsOn >= 8) {
      ctx.globalAlpha = 0.1 + this.domeHit * 0.8 + this.focus * 0.05;
      ctx.drawImage(g.orange, this.x - 98, this.y - 210 + this.down, 196, 196);
    }
    for (const b of this.beads) {
      if (!b.free && this.beadsOn < 8) continue;
      ctx.globalAlpha = b.free && this.reform <= 0 ? 0.08 : 0.22;
      ctx.drawImage(g.orange, b.x - 7, b.y - 7, 14, 14);
    }
    const a = this.atk;
    if (a && a.kind === 'slam' && a.phase === 'wind') {
      ctx.globalAlpha = 0.6 * U.clamp(a.t / (Boss.SLAM_WIND / this.speedK), 0, 1);
      ctx.drawImage(g.white, P.top.x - 28, P.top.y - 28, 56, 56);
    }
    if (a && a.kind === 'dash' && a.phase !== 'rec') {
      ctx.globalAlpha = a.phase === 'go' ? 0.7 : 0.5;
      ctx.drawImage(g.orange, P.palm.x - 20, P.palm.y - 20, 40, 40);
    }
    if (a && a.kind === 'beads' && a.phase === 'wind') {
      ctx.globalAlpha = 0.5;
      ctx.drawImage(g.orange, P.palm.x - 16, P.palm.y - 12, 32, 32);
    }
    if ((a && a.kind === 'roar' && a.phase !== 'rec') || (this.state === 'phase' && this.phase === 3 && this.st > 0.75 && this.st < 1.55)) {
      ctx.globalAlpha = a && a.phase === 'wind' ? 0.3 + 0.4 * (a.t / Boss.ROAR_WIND) : 0.8;
      ctx.drawImage(g.white, P.mouth.x - 18, P.mouth.y - 18, 36, 36);
    }
    for (const s of this.shots) { ctx.globalAlpha = 0.5; ctx.drawImage(g.orange, s.x - 10, s.y - 10, 20, 20); }
    for (const w of this.waves) { ctx.globalAlpha = 0.4 * (1 - w.d / w.max); ctx.drawImage(g.orange, w.x - 24, this.D.groundY - 40, 48, 48); }
    if (this.burnT > 0) { ctx.globalAlpha = 0.45; ctx.drawImage(g.orange, this.x - 70, this.y - 168, 140, 140); }
    ctx.globalAlpha = 1;
  }
}
Boss.RISE = 0.75; Boss.REFORM = 0.75;
Boss.SLAM_WIND = 0.62; Boss.BEAD_WIND = 0.46; Boss.DASH_WIND = 0.5; Boss.DASH_SPEED = 1080; Boss.DASH_TIME = 0.3; Boss.ROAR_WIND = 1.15;

// ─────────────────────────────────────────────────────────────
// 보스전 진행 (맵 5 Mode) — game.js가 G.mode로 부른다
//  approach  입구에서 원당 안쪽으로 걸어 들어간다. 결투장 문(arena) 사이로 들어서 introX를 넘으면
//            앞뒤 쇠문이 천장에서 떨어져 닫힌다 (lockArena — 좁은 결투장에 갇히고 카메라가 결투장 가운데에 묶인다) ↓
//  intro     컷신: 시네마틱 바 · 명상하던 말라카이가 눈을 뜨고 일어서 석장을 짚는다 → 이름이 뜬다 (Space · Enter 건너뛰기)
//            다시 도전할 때는 컷신 없이 바로 일어선다
//  fight     아래 보스 바 (이름 · 체력 · 결계 염주). 2페이즈부터 불상의 손이 내려친다 (updateHands)
//  down      쓰러진 말라카이를 비추는 짧은 컷신 (쇠문이 다시 감겨 올라간다) → 출구 문이 열린다 (js/flow.js openExit)
// ─────────────────────────────────────────────────────────────
const BOSS_INTRO = { barsIn: 0.6, frame: 1.0, eyes: 1.2, rise: 1.75, strike: 2.6, wide: 3.15, wideDur: 0.9, card: 3.0, cardEnd: 5.6, out: 5.7, end: 6.3 };
const BOSS_OUTRO = { barsIn: 0.6, frame: 1.0, dim: 2.7, gates: 3.3, clear: 4.9 };
const BOSS_LINES = {
  intro: [],   // 조우 컷신은 글자 없이 장면만
  outro: [[1.9, 4.7, '"……이제야, 고요하구나."', '#f3e2cc']],
};

class BossMode {
  constructor(G) {
    this.G = G;
    this.introSeen = false;
    this.startTip = '안쪽으로 — 원당의 고행승이 길을 막고 있다';
    this.stats = { breaks: 0, fireBreaks: 0, executes: 0, time: 0, tries: 1 };
    this.reset(false);
  }
  get D() { return this.G.map; }

  reset(respawn) {
    const G = this.G, L = G.level;
    this.boss = new Boss(this.D);
    G.enemies = [this.boss];
    if (respawn) { G.fireZones = []; this.stats.tries++; }
    Object.assign(this, {
      phase: 'approach', t: 0, cine: null, cineK: 0, cineCam: null,
      barK: 0, barFill: 0, bottomBar: false, handT: 3, deflects: 0, locked: false,
    });
    L.resetArms();
    L.resetGates();
    L.minX = this.D.wallL; L.maxX = this.D.width - this.D.wallR;
    const P = G.player;
    if (P) Object.assign(P, { hidden: false, locked: false, cine: null });
  }

  // game.js · enemy.js가 부르는 자리 (병사를 N으로 불러냈을 때도 쓰인다)
  visionScale() { return 1; }
  visible() { return true; }
  onDetected() {}
  onPlayerHurt() {}
  onHackStrike() {}

  update(dt) {
    const G = this.G, P = G.player, b = this.boss, L = G.level;
    this.t += dt;
    if (this.cine) this.updateCine(dt);
    if (this.phase === 'approach') {
      if (G.state === 'play' && !P.dead && P.x >= this.D.introX) {
        this.lockArena();
        if (this.introSeen) this.startFight(true);
        else this.startIntro();
      }
    } else if (this.phase === 'fight') {
      if (G.state === 'play') this.stats.time += dt;
      this.updateHands(dt);
    }
    if (this.bottomBar && this.phase === 'fight') {   // 쓰러진 뒤(down)에는 차오르지 않고 아래에서 걷힌다
      this.barK = Math.min(1, this.barK + dt * 2.5);
      if (this.barK >= 1) this.barFill = Math.min(1, this.barFill + dt * 1.3);
    }
    if (this.phase === 'down' && this.cine && this.cine.t > 1.4) this.barK = Math.max(0, this.barK - dt * 1.5);
    this.updateArms(dt);
    L.updateGates(dt, G);
    L.awake = U.approach(L.awake, L.awakeTo, dt * 0.8);
    L.rage = U.approach(L.rage, L.rageTo, dt * 1.2);
  }

  // ── 결투장 ─────────────────────────────────────────────
  // 앞뒤 쇠문이 떨어져 닫힌다: 벽(minX · maxX)이 문 안쪽 면으로 좁혀지고, 카메라는 결투장 가운데에 묶인다
  lockArena() {
    const G = this.G, L = G.level, [a, b] = this.D.arena, half = TempleLevel.GATE_HALF;
    this.locked = true;
    L.minX = a + half; L.maxX = b - half;
    L.closeGates();
    for (const e of G.enemies) if (e !== this.boss && !e.dead && (e.x < L.minX || e.x > L.maxX)) e.removed = true;   // N으로 불러낸 병사가 문 밖에 남지 않게
    SFX.gateDrop();
  }
  unlockArena() {
    const L = this.G.level;
    this.locked = false;
    L.minX = this.D.wallL; L.maxX = this.D.width - this.D.wallR;
    L.openGates();
    SFX.gateRise();
  }
  get camLock() { return this.locked ? (this.D.arena[0] + this.D.arena[1]) / 2 : null; }   // game.js targetCamX

  // ── 시작 ───────────────────────────────────────────────
  startIntro() {
    const G = this.G, P = G.player;
    this.phase = 'intro';
    this.introSeen = true;
    P.cancelCombo(); P.stopSpray();
    P.cine = { tx: this.D.introX + 40, speed: 170, face: 1, anim: null };
    this.cine = { kind: 'intro', t: 0, skipped: false, from: { x: G.cam.x + CFG.VIEW_W / 2, y: CFG.VIEW_H / 2, z: 1 } };
    this.cineCam = this.cine.from;
    SFX.whoosh();
  }

  // 싸움 시작 (quick: 다시 도전 — 컷신 없이 일어선다)
  startFight(quick) {
    const G = this.G, b = this.boss;
    this.phase = 'fight';
    this.bottomBar = true;
    b.dormant = false;
    b.eyeTo = 1;
    b.atkCD = quick ? 1.5 : 1.0;
    if (quick) { b.setState('rise'); G.fx.steam(b.x, b.y - 60, 6, { ang: -Math.PI / 2, smin: 20, smax: 60, c: '#d8ccd8', a: 0.4, r1: 12 }); SFX.bossWake(); }
    else if (b.state !== 'rise') b.setState('idle');
  }

  // ── 컷신 ───────────────────────────────────────────────
  updateCine(dt) {
    const G = this.G, P = G.player, b = this.boss, c = this.cine, I = Input;
    const T = c.kind === 'intro' ? BOSS_INTRO : BOSS_OUTRO;
    if (c.kind === 'intro' && !c.skipped && c.t > 0.35 && c.t < T.out && (I.hit('jump') || I.key('Enter') || I.key('NumpadEnter'))) this.skipIntro();
    const t0 = c.t;
    c.t += dt;
    const t = c.t, at = (s) => t0 < s && t >= s;
    if (c.kind === 'intro') {
      if (at(T.eyes)) {   // 눈을 뜬다: 눈빛 · 재갈 틈으로 새는 김 · 낮은 울림
        b.eyeTo = 1;
        const m = b.pts ? b.pts.mouth : { x: b.x, y: b.y - 70 };
        G.fx.steam(m.x, m.y, 4, { c: '#d8ccd8', a: 0.45, r1: 6, smin: 10, smax: 30 });
        G.fx.light(b.x, b.y - 75, 50, 'orange', 0.4, 0.6);
        SFX.bossWake();
      }
      if (at(T.rise)) b.setState('rise');
      if (at(T.strike)) { b.struck = false; b.setState('strike'); }
      if (at(T.wide)) { G.level.awakePulse = 1; SFX.whoosh(); }
      this.cineK = t < T.out ? U.smooth01(U.clamp(t / T.barsIn, 0, 1)) : 1 - U.smooth01(U.clamp((t - T.out) / (T.end - T.out), 0, 1));
      this.cineCam = this.introShot(t);
      if (t >= T.end) this.endCine();
    } else {
      if (at(T.dim)) { G.level.awakeTo = 0; G.level.rageTo = 0; SFX.gong(); }
      if (at(T.gates)) this.unlockArena();
      this.cineK = U.smooth01(U.clamp(t / T.barsIn, 0, 1));
      this.cineCam = this.outroShot(t);
      if (t >= T.clear) {   // 결투장 쇠문이 올라간 뒤: 원당 끝 출구 문이 열린다 (닿으면 퇴장 컷신 — js/flow.js)
        this.phase = 'done';
        Object.assign(this, { bottomBar: false, barK: 0 });   // 보스 바를 접고 조작 안내 줄을 되돌린다
        this.endCine();
        G.openExit();
        SFX.escape();
      }
    }
  }

  introShot(t) {
    const G = this.G, P = G.player, b = this.boss, T = BOSS_INTRO, c = this.cine;
    const ease = (u) => U.smooth01(U.clamp(u, 0, 1));
    const mix = (a, q, u) => ({ x: U.lerp(a.x, q.x, u), y: U.lerp(a.y, q.y, u), z: U.lerp(a.z, q.z, u) });
    const close = { x: b.x - 20, y: 368, z: 1.6 }, close1 = { ...close, y: 352, z: 1.66 };
    const wide = { x: this.D.statue.x, y: 266, z: 1.04 };   // 천장까지 닿은 천수불 전체
    const game = { x: U.clamp(G.targetCamX(), 0, G.level.width - CFG.VIEW_W) + CFG.VIEW_W / 2, y: CFG.VIEW_H / 2, z: 1 };
    if (t < T.frame) return mix(c.from, close, ease(t / T.frame));
    if (t < T.wide) return mix(close, close1, ease((t - T.frame) / (T.wide - T.frame)));
    if (t < T.wide + T.wideDur) return mix(close1, wide, ease((t - T.wide) / T.wideDur));
    if (t < T.out) return wide;
    return mix(wide, game, ease((t - T.out) / (T.end - T.out)));
  }
  outroShot(t) {
    const b = this.boss, c = this.cine;
    const u = U.smooth01(U.clamp(t / BOSS_OUTRO.frame, 0, 1)), close = { x: b.x, y: 376, z: 1.6 };
    return { x: U.lerp(c.from.x, close.x, u), y: U.lerp(c.from.y, close.y, u), z: U.lerp(c.from.z, close.z + 0.08 * U.clamp((t - 1) / 4, 0, 1), u) };
  }

  skipIntro() {
    const G = this.G, b = this.boss, c = this.cine;
    c.skipped = true;
    Object.assign(b, { seat: 0, eye: 1, eyeTo: 1, beadsOn: 8 });
    b.setState('stand');
    Object.assign(G.player, { x: Math.max(G.player.x, this.D.introX + 40), vx: 0, facing: 1 });
    G.player.cine.tx = G.player.x;
    G.hitStop = 0;
    G.fx.screenFlash('#000000', 0.35, 0.85);
    c.t = Math.max(c.t, BOSS_INTRO.out);
  }

  endCine() {
    const G = this.G, P = G.player;
    const intro = this.cine && this.cine.kind === 'intro';
    Object.assign(this, { cine: null, cineK: 0, cineCam: null });
    Object.assign(P, { cine: null, vx: 0 });
    G.cam.look = P.facing * 70;
    G.cam.x = G.targetCamX();
    if (intro) this.startFight(false);
  }

  // ── 결계 · 페이즈 알림 (Boss가 부른다) ─────────────────
  // 파훼법은 알려 주지 않는다 — 결계 · 잡념 · 불 · 연꽃 · 사자후는 플레이어가 부딪쳐 가며 알아낸다 (안내 문구 없음)
  onDeflect() {
    this.deflects++;
  }
  onBarrierBreak(why) {
    this.stats.breaks++;
    if (why === 'fire') this.stats.fireBreaks++;
    this.cancelLanes();
  }
  onPhase(n) {
    const G = this.G;
    this.cancelLanes();
    if (n === 2) {
      G.hud.showBanner('천수불이 깨어난다', '', 2.6, '#f0c878');
      this.handT = 3.2;
    } else {
      G.level.rageTo = 1;
      G.hud.showBanner('침묵이 깨진다', '', 2.6, '#ff8a6a');
      this.handT = 4.2;
    }
  }
  // 2페이즈: 석장을 짚자 불상의 눈이 뜨이고 기계 팔이 풀린다
  awakenStatue() {
    const G = this.G, L = G.level;
    L.awakeTo = 1;
    L.awakePulse = 1;
    for (const a of L.arms) G.fx.steam(a.sx, a.sy, 10, { smin: 40, smax: 140, c: '#e6dcea', a: 0.55, r1: 14, lmin: 0.5, lmax: 1.0 });
    G.fx.light(this.D.statue.x, L.groundY - 360, 320, 'orange', 0.8, 0.5);
    G.addShake(0.5);
    SFX.bossWake();
    SFX.mechWake();
  }
  onBossDown(b) {
    const G = this.G, P = G.player;
    this.phase = 'down';
    this.cancelLanes();
    P.cancelCombo(); P.stopSpray();
    P.cine = { tx: null, face: b.x >= P.x ? 1 : -1, anim: null };
    this.cine = { kind: 'outro', t: 0, from: { x: G.cam.x + CFG.VIEW_W / 2, y: CFG.VIEW_H / 2, z: 1 } };
    this.cineCam = this.cine.from;
    SFX.bossDie();
  }

  // ── 천수불의 손 (2페이즈~) ─────────────────────────────
  // 연꽃 표식이 핀 자리 위로 손이 떠올랐다가(rise) 겨누고(aim) 내려친다(fall → hold) → 제자리로(back)
  updateHands(dt) {
    const G = this.G, b = this.boss, P = G.player;
    if (b.phase < 2 || b.dead || b.state === 'phase' || b.groggy > 0 || b.reform > 0) return;
    this.handT -= dt;
    if (this.handT <= 0 && G.state === 'play' && !P.dead) {
      this.handT = b.phase >= 3 ? 5.4 : 6.4;
      this.spawnLanes(b.phase >= 3 ? 3 : 2);
    }
  }
  spawnLanes(n) {
    const G = this.G, L = G.level, P = G.player, [lo, hi] = this.D.handRange;
    const xs = [U.clamp(P.x, lo, hi)];
    for (let k = 0; xs.length < n && k < 60; k++) {
      const x = U.rand(lo, hi);
      if (xs.every((o) => Math.abs(o - x) > 170)) xs.push(x);   // 손 사이로 피할 틈 (손 폭 92px)
    }
    for (const x of xs) {
      const side = x < this.D.statue.x ? -1 : 1;
      const free = L.arms.filter((a) => !a.busy).sort((a, q) => (a.side === side ? 0 : 1) - (q.side === side ? 0 : 1) || q.sy - a.sy);
      if (!free.length) continue;
      const arm = free[0], lane = { x, arm, st: 'rise', t: 0, hit: false, from: [arm.x, arm.y] };
      arm.busy = lane;
      L.lanes.push(lane);
    }
    SFX.handWarn();
  }
  cancelLanes() {
    for (const l of this.G.level.lanes) if (l.st === 'rise' || l.st === 'aim') this.laneTo(l, 'back');
  }
  laneTo(l, st) { l.st = st; l.t = 0; l.from = [l.arm.x, l.arm.y]; }

  updateArms(dt) {
    const G = this.G, L = G.level, P = G.player, gy = L.groundY, hover = gy - 345, phase = this.boss.phase;
    const AIM = phase >= 3 ? 0.7 : 0.85;
    for (let i = L.lanes.length - 1; i >= 0; i--) {
      const l = L.lanes[i], a = l.arm;
      l.t += dt;
      if (l.st === 'rise') {
        const u = U.smooth01(U.clamp(l.t / 0.45, 0, 1));
        a.x = U.lerp(l.from[0], l.x, u); a.y = U.lerp(l.from[1], hover, u) - Math.sin(u * Math.PI) * 30; a.open = u;
        if (l.t >= 0.45) this.laneTo(l, 'aim');
      } else if (l.st === 'aim') {
        a.x = l.x + Math.sin(this.t * 30) * 1.5 * (l.t / AIM);
        a.y = hover - (l.t / AIM) * 16;
        a.open = 1;
        if (Math.random() < dt * 14) G.fx.add({ type: 'mote', x: l.x + U.rand(-40, 40), y: U.rand(60, 200), vx: 0, vy: U.rand(40, 90), life: U.rand(0.8, 1.3), drag: 0, c: '#c8a878', f: U.rand(2, 5), ph: U.rand(0, TAU) });
        if (l.t >= AIM) { this.laneTo(l, 'fall'); SFX.whoosh(); }
      } else if (l.st === 'fall') {
        const u = U.clamp(l.t / 0.09, 0, 1);
        a.x = l.x; a.y = U.lerp(l.from[1], gy - L.handReach, u * u);
        this.handHit(l);
        if (u >= 1) {
          this.laneTo(l, 'hold');
          G.fx.shock(l.x, gy - 10, 230, 0.45, 1.5);
          G.fx.dust(l.x - 44, gy, 10, -1); G.fx.dust(l.x + 44, gy, 10, 1);
          G.fx.debris(l.x, gy - 6, 12, ['#3a2430', '#7a5634', '#c09458', '#b8893a']);
          G.fx.ring(l.x, gy - 4, 14, 110, 0.3, '#ffe0a0', 3);
          G.fx.light(l.x, gy - 30, 160, 'orange', 0.3, 0.5);
          G.fx.pulse(0.01, 0.02);
          G.addShake(0.5);
          SFX.handSlam();
        }
      } else if (l.st === 'hold') {
        a.y = gy - L.handReach;
        if (l.t < 0.1) this.handHit(l);
        if (l.t >= 0.45) this.laneTo(l, 'back');
      } else {
        const u = U.smooth01(U.clamp(l.t / 0.6, 0, 1));
        a.x = U.lerp(l.from[0], a.rest[0], u); a.y = U.lerp(l.from[1], a.rest[1], u) - Math.sin(u * Math.PI) * 50; a.open = 1 - u;
        if (u >= 1) { a.busy = null; a.open = 0; L.lanes.splice(i, 1); }
      }
    }
  }
  handHit(l) {
    const P = this.G.player, a = l.arm;
    if (l.hit || P.dead) return;
    const hw = TempleLevel.HAND_HALF, box = { x: l.x - hw, y: a.y - 40, w: hw * 2, h: this.G.level.groundY - (a.y - 40) };
    if (U.overlap(box, P.hurtbox()) && P.takeDamage(CFG.BOSS_HAND_DAMAGE, l.x, this.G)) l.hit = true;
  }

  // ── 그리기 ─────────────────────────────────────────────
  renderBack() {}
  renderFog() {}
  renderSilhouettes() {}
  // 불상의 기계 팔은 배우 앞에 그린다 (내려치는 손이 연호를 덮는다)
  renderFront(ctx, camX, t) {
    const L = this.G.level, v = L.gateShade();
    if (v > 0.01) {   // 문 밖은 어둠에 잠긴다 — 결투장만 남는다
      const [a, b] = this.D.arena, half = TempleLevel.GATE_HALF + 8;
      ctx.fillStyle = `rgba(6,2,8,${(0.5 * v).toFixed(3)})`;
      if (a - half > camX) ctx.fillRect(camX - 20, 0, a - half - camX + 20, CFG.VIEW_H + 20);
      if (b + half < camX + CFG.VIEW_W) ctx.fillRect(b + half, 0, camX + CFG.VIEW_W + 20 - (b + half), CFG.VIEW_H + 20);
    }
    L.drawArms(ctx, camX, t);
  }
  renderLights(ctx, camX, t) {
    const L = this.G.level, gy = L.groundY, g = ASSETS.glow;
    for (const l of L.lanes) {
      if (l.st === 'back') continue;
      const k = l.st === 'rise' ? l.t / 0.45 : 1;
      ctx.globalAlpha = (0.25 + 0.25 * Math.sin(t * 12)) * k;
      ctx.drawImage(g.orange, l.x - 80, gy - 60, 160, 96);
    }
    for (const a of L.arms) {
      if (!a.open || L.awake < 0.05) continue;
      ctx.globalAlpha = 0.45 * a.open;
      ctx.drawImage(g.red, a.x - 20, a.y - 20, 40, 40);
    }
    ctx.globalAlpha = 1;
  }
  renderScreen() {}

  // ── HUD ────────────────────────────────────────────────
  drawHUD(ctx, hud) {
    if (this.barK > 0) this.drawBossBar(ctx, hud);
  }

  // 아래 보스 바 — 해시계(timer.png)와 같은 픽셀 그림체: 한 칸 u = 3 × k, 어두운 외곽선 · 청동 테 · 금빛 징 · 붉은 옻칠 체력.
  // 왼쪽 위에 칭호와 이름, 오른쪽 위에 결계 염주 여덟 알 (잡념이 찬 만큼 흐려지고, 깨지면 빈 자리만 남는다).
  // 페이즈가 바뀌는 60% · 25% 자리에 금빛 마름모
  drawBossBar(ctx, hud) {
    const G = this.G, b = this.boss, k = hud.k, W = hud.c.width, H = hud.c.height;
    const u = Math.max(1, Math.round(3 * k)), cols = 312, bw = cols * u, bh = 5 * u;
    const a = U.smooth01(this.barK);
    const x0 = Math.round((W - bw) / 2 / u) * u, y0 = Math.round(H - 66 * k + (1 - a) * 30 * k);
    const S = SUNDIAL.COL, t = this.t;
    const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x0 + x * u, y0 + y * u, w * u, h * u); };
    ctx.save();
    ctx.globalAlpha = a;
    // 바탕 그늘
    const g = ctx.createLinearGradient(0, H - 170 * k, 0, H);
    g.addColorStop(0, 'rgba(10,4,14,0)');
    g.addColorStop(1, 'rgba(10,4,14,0.6)');
    ctx.fillStyle = g;
    ctx.fillRect(0, H - 170 * k, W, 170 * k);

    // 칭호 · 이름
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const ny = y0 - 4 * u;
    ctx.font = `700 ${21 * k}px ${FONT}`;
    ctx.fillStyle = '#c9a04a';
    ctx.fillText('침묵의 고행자', x0 + u, ny);
    const ew = ctx.measureText('침묵의 고행자').width;
    ctx.font = `800 ${38 * k}px ${FONT}`;
    ctx.lineWidth = 5 * k; ctx.strokeStyle = 'rgba(16,6,12,0.85)';
    ctx.strokeText('말라카이', x0 + u + ew + 12 * k, ny);
    ctx.fillStyle = '#f3e2cc';
    ctx.fillText('말라카이', x0 + u + ew + 12 * k, ny);

    // 결계 염주 (오른쪽 위)
    const bead = (bx, by, c0, c1, hi) => {   // 7 × 7 칸 둥근 알
      px(bx + 2, by, 3, 7, '#17090a'); px(bx + 1, by + 1, 5, 5, '#17090a'); px(bx, by + 2, 7, 3, '#17090a');
      px(bx + 2, by + 1, 3, 5, c0); px(bx + 1, by + 2, 5, 3, c0);
      px(bx + 2, by + 2, 2, 2, c1); px(bx + 1, by + 3, 1, 1, c1); px(bx + 4, by + 2, 1, 1, c1);
      if (hi) px(bx + 2, by + 2, 1, 1, hi);
    };
    const fogN = b.focus * 8, broken = !b.barrier && b.reform <= 0, back = b.reform > 0 ? 1 - b.reform / Boss.REFORM : 1;
    for (let i = 0; i < 8; i++) {
      const bx = cols - 8 - (7 - i) * 8, by = -11 + (broken ? 0 : Math.round(Math.sin(t * 2 + i * 0.8) * 0.4));
      if (broken || (b.reform > 0 && i / 8 >= back)) { px(bx + 2, by + 2, 3, 3, '#351e1b'); px(bx + 3, by + 3, 1, 1, '#17090a'); continue; }
      const fog = i < fogN;
      bead(bx, by, fog ? BC.beadFogDk : S.shade, fog ? BC.beadFog : S.bronze, fog ? '#c8bcd8' : S.gold);
    }
    ctx.font = `700 ${19 * k}px ${FONT_SANS}`;
    ctx.textAlign = 'right';
    const lx = x0 + (cols - 8 - 7 * 8 - 3) * u, ly = y0 - 7 * u - 1 * k;
    if (broken) {
      const blink = Math.sin(t * 10) > -0.2;
      ctx.fillStyle = blink ? '#ff8a6a' : 'rgba(255,138,106,0.5)';
      ctx.fillText('결계 붕괴', lx, ly);
    } else {
      ctx.fillStyle = b.focus > 0.02 ? '#c8bcd8' : 'rgba(229,188,128,0.85)';
      ctx.fillText(b.focus > 0.02 ? '잡념' : '고요의 결계', lx, ly);
    }

    // 체력 바: 외곽선 · 청동 테 · 안쪽 홈 · 늦게 따라오는 금빛 · 붉은 체력
    const ratio = (v) => U.clamp(v / b.maxHp, 0, 1) * this.barFill;
    px(-2, -1, cols + 4, bh + 2, S.line); px(-1, -2, cols + 2, bh + 4, S.line);
    px(-1, -1, cols + 2, bh + 2, S.mid);
    px(-1, -1, cols + 2, 1, S.bronze);
    px(-1, bh, cols + 2, 1, S.shade);
    px(0, 0, cols, bh, '#1e0c0e');
    px(0, bh - 1, cols, 1, '#140808');
    const lag = Math.round(cols * ratio(b.hpShown)), fill = Math.round(cols * ratio(b.hp));
    if (lag > 0) px(0, 0, lag, bh, S.gold);
    if (fill > 0) {
      px(0, 0, fill, bh, S.red);
      px(0, 0, fill, 2, S.redHi);
      px(0, 0, fill, 1, '#ff9a72');
      px(0, bh - 1, fill, 1, S.redDk);
    }
    // 결계가 서 있으면 체력 위로 금빛 물결이 지나간다 · 무방비면 체력이 붉게 고동친다
    if (fill > 0 && b.barrier && !b.dead) {
      const sx = Math.round(((t * 0.35) % 1.3) * cols) - 20;
      for (let i = 0; i < 14; i++) {
        const xx = sx + i;
        if (xx < 0 || xx >= fill) continue;
        ctx.globalAlpha = a * 0.35 * (1 - Math.abs(i - 7) / 7);
        px(xx, 0, 1, bh - 1, S.gold);
      }
      ctx.globalAlpha = a;
    } else if (fill > 0 && b.groggy > 0) {
      ctx.globalAlpha = a * (0.25 + 0.25 * Math.sin(t * 14));
      px(0, 0, fill, bh, '#ffb070');
      ctx.globalAlpha = a;
    }
    // 페이즈 문턱
    for (const f of [CFG.BOSS_PHASE2, CFG.BOSS_PHASE3]) {
      const xx = Math.round(cols * f);
      px(xx, 0, 1, bh, S.line);
      px(xx - 1, -3, 3, 1, S.line); px(xx, -4, 1, 3, S.line);
      px(xx, -3, 1, 1, f >= CFG.BOSS_PHASE2 ? (b.phase >= 2 ? S.gold : S.bronze) : (b.phase >= 3 ? S.gold : S.bronze));
    }
    // 양 끝 마름모 장식
    for (const [ex, dir] of [[-3, -1], [cols + 2, 1]]) {
      const cx = ex + dir * 2;
      px(cx - 1, 0, 3, bh, S.line);
      px(cx - 2, 1, 5, bh - 2, S.line);
      px(cx, 1, 1, bh - 2, S.gold);
      px(cx - 1, 2, 3, 1, S.bronze);
    }
    ctx.restore();
  }

  // 컷신: 위아래 시네마틱 바 · 자막 · 이름 카드 (intro)
  drawCine(ctx, hud) {
    const k = hud.k, W = hud.c.width, H = hud.c.height, c = this.cine;
    const bh = Math.round(H * 0.12 * this.cineK);
    if (bh <= 0) return;
    ctx.save();
    ctx.fillStyle = '#040206';
    ctx.fillRect(0, 0, W, bh);
    ctx.fillRect(0, H - bh, W, bh);
    const ln = Math.max(1, Math.round(1.5 * k));
    ctx.fillStyle = 'rgba(201,160,74,0.32)';
    ctx.fillRect(0, bh - ln, W, ln);
    ctx.fillRect(0, H - bh, W, ln);
    if (c && !c.skipped) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 ${30 * k}px ${FONT}`;
      for (const [a, b, text, color] of BOSS_LINES[c.kind]) {
        if (c.t < a || c.t > b) continue;
        ctx.globalAlpha = U.clamp(Math.min((c.t - a) / 0.3, (b - c.t) / 0.4), 0, 1);
        ctx.fillStyle = color || '#f3e2cc';
        ctx.fillText(text, W / 2, H - bh / 2 + 2 * k);
      }
      if (c.kind === 'outro' && c.t > 1.9 && c.t < 4.7) {
        ctx.globalAlpha = U.clamp(Math.min((c.t - 1.9) / 0.3, (4.7 - c.t) / 0.4), 0, 1) * 0.85;
        ctx.font = `700 ${17 * k}px ${FONT}`;
        ctx.fillStyle = '#c9a04a';
        ctx.fillText('말라카이', W / 2, H - bh + 18 * k);
      }
      if (c.kind === 'intro') {
        if (c.t > 0.5 && c.t < BOSS_INTRO.out) {
          ctx.globalAlpha = Math.min(1, (c.t - 0.5) / 0.4) * 0.85;
          ctx.font = `600 ${17 * k}px ${FONT_SANS}`;
          ctx.textAlign = 'right';
          const label = '건너뛰기', x = W - 40 * k, tw = ctx.measureText(label).width;
          ctx.fillStyle = 'rgba(243,226,204,0.85)';
          ctx.fillText(label, x, bh / 2 + 1 * k);
          ctx.font = `700 ${16 * k}px ${FONT_SANS}`;
          const kw = Math.max(26 * k, ctx.measureText('Space').width + 14 * k);
          hud.keycap(ctx, x - tw - 10 * k - kw, bh / 2, 'Space');
        }
        this.drawNameCard(ctx, hud, c.t);
      }
    }
    ctx.restore();
  }

  // 이름 카드: 칭호 → 이름이 차례로 떠오르고, 양옆으로 금빛 선이 뻗는다
  drawNameCard(ctx, hud, t) {
    const T = BOSS_INTRO;
    if (t < T.card || t > T.cardEnd) return;
    const k = hud.k, W = hud.c.width, H = hud.c.height;
    const a = U.clamp(Math.min((t - T.card) / 0.5, (T.cardEnd - t) / 0.5), 0, 1);
    const ln = U.easeOutCubic(U.clamp((t - T.card - 0.2) / 0.7, 0, 1));
    const cy = H * 0.7;
    // 뒤 띠: 금빛 불상 위에서도 글자가 읽히게 가운데가 짙고 양옆으로 풀리는 어둠
    ctx.globalAlpha = a * 0.8;
    const bg = ctx.createLinearGradient(0, 0, W, 0);
    bg.addColorStop(0, 'rgba(8,3,6,0)'); bg.addColorStop(0.28, 'rgba(8,3,6,0.72)');
    bg.addColorStop(0.72, 'rgba(8,3,6,0.72)'); bg.addColorStop(1, 'rgba(8,3,6,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, cy - 84 * k, W, 150 * k);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${26 * k}px ${FONT}`;
    ctx.lineWidth = 5 * k; ctx.strokeStyle = 'rgba(16,6,12,0.9)';
    ctx.strokeText('침묵의 고행자', W / 2, cy - 52 * k);
    ctx.fillStyle = '#c9a04a';
    ctx.fillText('침묵의 고행자', W / 2, cy - 52 * k);
    const na = U.clamp((t - T.card - 0.25) / 0.5, 0, 1);
    ctx.globalAlpha = a * na;
    ctx.font = `800 ${84 * k}px ${FONT}`;
    ctx.lineWidth = 9 * k; ctx.strokeStyle = 'rgba(16,6,12,0.85)';
    ctx.strokeText('말라카이', W / 2, cy + 18 * k);
    ctx.fillStyle = '#f3e2cc';
    ctx.fillText('말라카이', W / 2, cy + 18 * k);
    ctx.globalAlpha = a;
    const half = 340 * k * ln, gap = 190 * k;
    ctx.fillStyle = '#c9a04a';
    ctx.fillRect(W / 2 - gap - half, cy - 52 * k, half, Math.max(1, 2 * k));
    ctx.fillRect(W / 2 + gap, cy - 52 * k, half, Math.max(1, 2 * k));
    for (const s of [-1, 1]) {
      const x = W / 2 + s * (gap + half);
      ctx.beginPath();
      ctx.moveTo(x, cy - 52 * k - 5 * k); ctx.lineTo(x + s * 5 * k, cy - 52 * k + 1 * k); ctx.lineTo(x, cy - 52 * k + 7 * k); ctx.lineTo(x - s * 5 * k, cy - 52 * k + 1 * k);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
