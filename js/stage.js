'use strict';
// ─────────────────────────────────────────────────────────────
// 스테이지 구조물 · 관문 그리기
//  맵 1~3: 맵 클래스가 build()에서 this.kit = KIT.<맵>을 정하면 기단 · 담장(solids) · 증기 승강판 · 무너지는 마루 ·
//          끓는 수로 · 불씨 도랑을 그 맵 색으로 그린다. 고정된 부분은 bakeKit()이 월드 캔버스에 굽고,
//          움직이는 부분은 drawKit()이 매 프레임 그린다.
//  관문: 맵 데이터에 gates가 있으면 어느 맵에서나 그린다 (맵 6 지붕 포함). 입구 · 출구 문은 js/flow.js (StageDoor)
//  세로로 긴 맵 (맵 1~3): 층 마루(style 'slab') · 관문 탑('tower') · 안쪽 뒷벽(backs) · 맵 양 끝 성벽도 여기서 그린다.
// ─────────────────────────────────────────────────────────────
const KIT = {
  // 맵 1 증기 다리: 보랏빛 마름돌 · 황동 띠 · 붉은 나무
  bridge: {
    face: '#4c3c54', faceHi: '#6a5674', faceLo: '#3a2c42', faceDk: '#2a1e30', seam: '#3a2c42',
    cap: '#7d6884', capHi: '#a08aa6', capLo: '#5e4c64',
    trim: '#9a7448', trimHi: '#c9a04a', trimDk: '#5a3e24',
    wood: '#7c4b3c', woodHi: '#a26c52', woodLo: '#57302e', woodDk: '#3f2224',
    metal: '#2e2634', metalHi: '#6a5e78', metalDk: '#16121a',
    brass: '#9a7448', brassHi: '#c9a04a', brassDk: '#5a3e24',
    slab: 'deck', back: 'truss', backCol: '#140c18', backHi: '#22162a', backLo: '#0c070f',
  },
  // 맵 2 공중정원: 푸른 화강암 · 청록 띠 · 이끼
  garden: {
    face: '#535e68', faceHi: '#7d8a93', faceLo: '#3e4852', faceDk: '#2a333c', seam: '#46515a',
    cap: '#7d8a93', capHi: '#a8b4bc', capLo: '#66737c',
    trim: '#357a70', trimHi: '#5fa898', trimDk: '#1f4a44',
    wood: '#6a4032', woodHi: '#8e5e44', woodLo: '#4e2e28', woodDk: '#2e1a1a',
    metal: '#2a3036', metalHi: '#6a7a80', metalDk: '#12181c',
    brass: '#8a6a3c', brassHi: '#c49c58', brassDk: '#4a3620',
    moss: ['#2e5a3a', '#3e6a4a', '#5e8a5a'], bloom: ['#e488a6', '#ffcadb', '#f08a4a'],
    slab: 'stone', back: 'grotto', backCol: '#121c22', backHi: '#1c2a32', backLo: '#0a1216',
  },
  // 맵 3 내전: 장대석 기단 · 대청마루 윗면 · 녹색 단청 띠 · 옻칠 병풍
  hall: {
    face: '#4a3c32', faceHi: '#7e6a5a', faceLo: '#3a2e26', faceDk: '#241a14', seam: '#3a2e26',
    cap: '#7a4a2c', capHi: '#b07a48', capLo: '#5a341f',
    trim: '#2e6a56', trimHi: '#4e9a7c', trimDk: '#1c4436',
    wood: '#7a4a2c', woodHi: '#b07a48', woodLo: '#5a341f', woodDk: '#2a170d',
    metal: '#3a2a1c', metalHi: '#7a5a34', metalDk: '#1c120a',
    brass: '#b8893a', brassHi: '#e8c070', brassDk: '#6e5022',
    lac: '#7a1e1a', lacHi: '#a8342a', lacDk: '#4a100e', paper: '#d8c49a', paperDk: '#a8946a',
    slab: 'maru', back: 'panel', backCol: '#1a0e08', backHi: '#2a180e', backLo: '#100804',
    green: '#2e6a56', greenHi: '#4e9a7c', greenDk: '#1c4436', blue: '#2c4a7a', red: '#b0302a', goldHi: '#e8c070',
  },
};

// 관문: 옻칠 기둥 · 쇠살 · 황동 띠 (맵마다 같다 — 기화궁 군영의 관문)
const GATE_COL = {
  post: '#2a1c24', postHi: '#5a3a44', postDk: '#140c12', band: '#8a6a3c', bandHi: '#c9a04a',
  base: '#4a3c50', baseHi: '#7a6a80', bar: '#3a3442', barHi: '#8a8098', rail: '#241e2a', railHi: '#6a6078',
};

Object.assign(Level.prototype, {
  // ── 고정 부분 (월드 캔버스에 굽는다) ─────────────────────
  bakeKit(x) {
    const K = this.kit;
    for (const g of this.zoneGates) if (g.tower) this.drawKitDoor(x, g, K);
    for (const l of this.lifts) this.drawKitShaft(x, l, K);
    for (const s of this.baseSolids) this.drawKitBlock(x, s, K);
    for (const f of this.hotFloors) this.drawKitHot(x, f, K);
  },

  // 기단 · 담장 · 매달린 화단 · 병풍 벽. style: 'screen'(내전 병풍 벽) · 'planter'(매달린 화단) · 없으면 마름돌
  drawKitBlock(x, s, K) {
    const gy = this.groundY, x1 = s.x1, x2 = s.x2, w = x2 - x1;
    const top = Math.max(0, s.top), bot = s.bottom, h = bot - top;
    if (h <= 0) return;
    const hang = bot < gy - 1, capped = s.top >= 0;
    if (s.style === 'screen') { this.drawKitScreen(x, x1, x2, top, bot, K); return; }
    if (s.style === 'slab' && K.slab !== 'stone') { this.drawKitSlab(x, s, K); return; }
    if (s.style === 'tower') { this.drawKitTower(x, s, K); return; }
    PX.rect(x, x1, top, w, h, K.face);
    for (let yy = top + 10, row = 0; yy < bot - 3; yy += 12, row++) {   // 마름돌 줄눈 (엇갈려 쌓기)
      PX.rect(x, x1, yy, w, 1, K.seam);
      const lim = Math.min(12, bot - 3 - yy);
      for (let xx = x1 + (row % 2 ? 14 : 28); xx < x2 - 6; xx += 28) {
        PX.rect(x, xx, yy + 1, 1, lim, K.seam);
        PX.rect(x, xx + 1, yy + 1, 6, 1, K.faceHi);
      }
    }
    PX.rect(x, x1, top, 2, h, K.faceHi);
    PX.rect(x, x2 - 2, top, 2, h, K.faceDk);
    if (!hang) PX.rect(x, x1, bot - 5, w, 5, K.faceLo);
    if (capped) {   // 갓돌 · 띠
      PX.rect(x, x1 - 3, top - 1, w + 6, 7, K.cap);
      PX.rect(x, x1 - 3, top - 1, w + 6, 1, K.capHi);
      PX.rect(x, x1 - 3, top + 5, w + 6, 1, K.capLo);
      PX.rect(x, x1 - 3, top + 6, w + 6, 1, K.faceDk);
      if (h > 34) {
        PX.rect(x, x1, top + 9, w, 3, K.trim);
        PX.rect(x, x1, top + 9, w, 1, K.trimHi);
        for (let xx = x1 + 8; xx < x2 - 6; xx += 22) PX.rect(x, xx, top + 10, 3, 1, K.trimDk);
      }
    }
    if (hang) {   // 아랫면 · 매단 쇠사슬
      PX.rect(x, x1 - 2, bot - 4, w + 4, 4, K.faceDk);
      PX.rect(x, x1, bot - 5, w, 1, K.trim);
      if (capped && !this.tall) for (const cx of [x1 + 10, x2 - 12]) for (let yy = 0; yy < top - 2; yy += 6) {
        PX.rect(x, cx, yy, 2, 4, K.metalHi);
        PX.rect(x, cx, yy + 4, 2, 2, K.metal);
      }
    }
    if (s.style === 'planter' || (K.moss && capped && w > 40)) this.drawKitFlora(x, x1, x2, top, K, s.style === 'planter');
  },

  // 화단 윗면의 풀 · 꽃 (맵 2)
  drawKitFlora(x, x1, x2, top, K, lush) {
    if (!K.moss) return;
    const r = U.rng(x1 * 7 + top);
    for (let xx = x1 - 2; xx < x2; xx += r.int(3, 6)) {
      const hgt = r.int(2, lush ? 9 : 5);
      PX.rect(x, xx, top - hgt, 2, hgt, r.pick(K.moss));
      if (lush && r() < 0.18) PX.rect(x, xx - 1, top - hgt - 2, 3, 3, r.pick(K.bloom));
    }
    if (lush) for (let xx = x1 + 6; xx < x2 - 6; xx += r.int(10, 18)) {   // 늘어진 덩굴
      const len = r.int(8, 26);
      for (let k = 0; k < len; k += 3) PX.rect(x, xx + Math.round(Math.sin(k * 0.4) * 2), top + 8 + k, 2, 3, r.pick(K.moss));
    }
  },

  // 내전 병풍 벽: 천장에서 내려온 옻칠 틀 + 창호지 살 (위층 회랑을 가른다)
  drawKitScreen(x, x1, x2, top, bot, K) {
    const w = x2 - x1;
    PX.rect(x, x1, top, w, bot - top, K.lacDk);
    PX.rect(x, x1 + 4, top, w - 8, bot - top - 6, K.paperDk);
    for (let yy = top + 8; yy < bot - 8; yy += 10) PX.rect(x, x1 + 4, yy, w - 8, 1, K.lac);
    for (let xx = x1 + 12; xx < x2 - 6; xx += 10) PX.rect(x, xx, top, 1, bot - top - 6, K.lac);
    PX.rect(x, x1, top, 4, bot - top, K.lac);
    PX.rect(x, x1, top, 1, bot - top, K.lacHi);
    PX.rect(x, x2 - 4, top, 4, bot - top, K.lac);
    PX.rect(x, x1 - 2, bot - 8, w + 4, 8, K.lac);
    PX.rect(x, x1 - 2, bot - 8, w + 4, 1, K.lacHi);
    PX.rect(x, x1 - 2, bot - 2, w + 4, 2, K.brass);
    for (let xx = x1 + 2; xx < x2 - 2; xx += 8) PX.rect(x, xx, bot - 6, 3, 3, K.brassHi);
  },

  // ── 세로로 긴 맵: 층 마루 · 관문 탑 · 뒷벽 · 양 끝 성벽 ─────────
  // 층 마루 (style 'slab'): 맵 1 증기 다리 = 널마루 · 황동 띠 · 붉은 옻칠 판 · 들보 / 맵 3 내전 = 대청마루 · 단청 머름 · 장대석
  // (맵 2는 마름돌 + 이끼 — drawKitBlock 그대로)
  drawKitSlab(x, s, K) {
    const x1 = s.x1, x2 = s.x2, w = x2 - x1, top = s.top, bot = s.bottom, h = bot - top;
    if (h <= 0) return;
    if (K.slab === 'deck') {
      PX.rect(x, x1, top, w, h, '#170f1b');
      PX.rect(x, x1, top, w, 2, K.woodHi);
      PX.rect(x, x1, top + 2, w, 3, K.wood);
      PX.rect(x, x1, top + 5, w, 8, K.woodLo);
      for (let i = x1 + 16; i < x2; i += 32) PX.rect(x, i, top + 5, 1, 8, K.woodDk);
      PX.rect(x, x1, top + 13, w, 2, K.trim);
      for (let i = x1; i < x2; i += 6) PX.rect(x, i, top + 13, 2, 1, K.trimDk);
      const pb = Math.min(bot - 6, top + 45);
      if (pb > top + 20) {
        PX.rect(x, x1, top + 15, w, pb - top - 15, '#3a1a22');
        for (let i = x1 + 4; i + 66 <= x2 - 2; i += 72) {
          const ph = pb - top - 21, cx = i + 33, cy = top + 18 + Math.round(ph / 2);
          PX.rect(x, i, top + 18, 66, ph, '#5a2630');
          PX.rect(x, i + 3, top + 21, 60, ph - 6, '#43202a');
          if (ph >= 16) {
            PX.poly(x, [[cx, cy - 7], [cx + 12, cy], [cx, cy + 7], [cx - 12, cy]], '#7a3a3e');
            PX.poly(x, [[cx, cy - 4], [cx + 7, cy], [cx, cy + 4], [cx - 7, cy]], '#43202a');
            PX.rect(x, cx - 1, cy - 1, 2, 2, K.trimHi);
          }
        }
        PX.rect(x, x1, pb, w, 2, '#7a5a3a');
      }
      if (bot - pb > 10) {   // 들보: 쇠 띠와 X자 버팀
        for (let i = x1 + 40; i < x2 - 20; i += 120) {
          PX.line(x, i, pb + 3, i + 60, bot - 3, '#24182a', 2);
          PX.line(x, i + 60, pb + 3, i, bot - 3, '#24182a', 2);
        }
        for (let i = x1 + 12; i < x2 - 4; i += 24) PX.rect(x, i, pb + 4, 2, 2, '#5e3e54');
      }
      PX.rect(x, x1, bot - 2, w, 2, '#0c080c');
      PX.rect(x, x1, top, 3, h, K.woodDk);
      PX.rect(x, x2 - 3, top, 3, h, K.woodDk);
      return;
    }
    // 'maru' — 대청마루 · 녹색 머름 단청 · 장대석 기단
    PX.rect(x, x1, top, w, h, K.faceLo);
    PX.rect(x, x1, top, w, 2, K.capHi);
    PX.rect(x, x1, top + 2, w, 3, K.cap);
    PX.rect(x, x1, top + 5, w, 7, K.capLo);
    for (let i = x1; i < x2; i += 16) PX.rect(x, i, top + 5, 1, 7, K.woodDk);
    for (let i = x1 + 30; i < x2; i += 64) PX.rect(x, i, top + 2, 3, 10, K.woodLo);
    PX.rect(x, x1, top + 12, w, 2, K.brassDk);
    const db = Math.min(bot - 4, top + 26);
    if (db > top + 16) {
      PX.rect(x, x1, top + 14, w, db - top - 14, K.green);
      PX.rect(x, x1, top + 14, w, 1, K.greenHi);
      for (let i = x1; i + 72 <= x2 + 36; i += 72) {
        const cx = i + 36, cy = top + 20;
        if (cx + 16 > x2) break;
        PX.rect(x, i, top + 14, 2, db - top - 14, K.greenDk);
        PX.rect(x, cx - 14, cy - 3, 28, 7, K.blue);
        PX.circle(x, cx, cy, 4, K.red);
        PX.rect(x, cx - 1, cy - 1, 2, 2, K.goldHi);
      }
      PX.rect(x, x1, db, w, 2, K.woodDk);
    }
    for (let yy = db + 2, row = 0; yy < bot - 3; yy += 12, row++) {   // 장대석
      PX.rect(x, x1, yy, w, 1, K.faceDk);
      for (let i = x1 + (row % 2 ? 0 : 30); i < x2; i += 60) PX.rect(x, i, yy, 1, Math.min(12, bot - yy), K.faceDk);
    }
    PX.rect(x, x1, bot - 2, w, 2, '#0c0604');
    PX.rect(x, x1, top, 2, h, K.capHi);
    PX.rect(x, x2 - 2, top, 2, h, K.woodDk);
  },

  // 관문 탑 · 맵 양 끝 성벽 (style 'tower'): 짙은 마름돌 · 모서리 기둥돌 · 띠 · 활 구멍.
  // 문 위 덩어리(아래가 바닥보다 위)는 인방을, 문 아래 덩어리(윗면이 있다)는 문턱돌을 단다
  drawKitTower(x, s, K) {
    const x1 = s.x1, x2 = s.x2, w = x2 - x1, top = Math.max(0, s.top), bot = s.bottom, h = bot - top;
    if (h <= 0) return;
    PX.rect(x, x1, top, w, h, K.faceLo);
    for (let yy = top + 6, row = 0; yy < bot - 2; yy += 14, row++) {
      PX.rect(x, x1, yy, w, 1, K.faceDk);
      for (let xx = x1 + (row % 2 ? 10 : 24); xx < x2 - 4; xx += 28) {
        PX.rect(x, xx, yy + 1, 1, Math.min(13, bot - yy - 1), K.faceDk);
        PX.rect(x, xx + 1, yy + 1, 5, 1, K.face);
      }
    }
    const qw = Math.min(20, Math.floor(w / 3));
    for (let yy = top, row = 0; yy < bot; yy += 28, row++) {
      const hh = Math.min(28, bot - yy), cw = row % 2 ? qw - 6 : qw;
      for (const cx of [x1, x2 - cw]) {
        PX.rect(x, cx, yy, cw, hh - 1, K.face);
        PX.rect(x, cx, yy, cw, 1, K.faceHi);
        PX.rect(x, cx, yy + hh - 1, cw, 1, K.faceDk);
      }
    }
    const cx = Math.round((x1 + x2) / 2);
    for (let yy = Math.ceil((top + 40) / 160) * 160; yy < bot - 40; yy += 160) {
      PX.rect(x, x1, yy, w, 4, K.trim);
      PX.rect(x, x1, yy, w, 1, K.trimHi);
      if (yy + 70 < bot - 20 && w > 60) { PX.rect(x, cx - 3, yy + 30, 6, 28, '#0c080c'); PX.rect(x, cx - 4, yy + 28, 8, 2, K.faceHi); }
    }
    if (bot < this.groundY - 1) {   // 문 인방
      PX.rect(x, x1 - 6, bot - 14, w + 12, 14, K.woodDk);
      PX.rect(x, x1 - 6, bot - 14, w + 12, 2, K.woodHi);
      PX.rect(x, x1 - 6, bot - 4, w + 12, 4, K.trimDk);
      for (let xx = x1; xx < x2; xx += 12) PX.rect(x, xx, bot - 10, 3, 3, K.brassHi);
    }
    if (s.top >= 0) {   // 문턱돌
      PX.rect(x, x1 - 4, top, w + 8, 6, K.cap);
      PX.rect(x, x1 - 4, top, w + 8, 1, K.capHi);
      PX.rect(x, x1 - 4, top + 6, w + 8, 1, K.faceDk);
    }
  },

  // 안쪽 뒷벽 (D.backs: 다리 밑 · 굴 · 실내 — 부딪히지 않는 그림): 다리 밑 쇠 트러스 / 정원 아래 바위굴 / 내전 나무 벽과 창살
  drawKitBack(x, b, K) {
    const { x1, x2 } = b, y1 = b.y1, y2 = b.y2, w = x2 - x1, h = y2 - y1, r = U.rng(x1 * 3 + y1);
    if (w <= 0 || h <= 0) return;
    PX.rect(x, x1, y1, w, h, K.backCol);
    if (K.back === 'truss') {
      for (let yy = y1 + 40; yy < y2 - 10; yy += 110) PX.rect(x, x1, yy, w, 3, K.backHi);
      for (let xx = x1 + 60; xx < x2 - 20; xx += 160) {
        PX.rect(x, xx, y1, 8, h, K.backHi);
        PX.rect(x, xx, y1, 1, h, '#2e2036');
        for (let yy = y1 + 40; yy + 110 <= y2 + 40; yy += 110) {
          const yb = Math.min(y2, yy + 110);
          if (xx + 160 < x2) { PX.line(x, xx + 8, yy + 3, xx + 160, yb, K.backLo, 2); PX.line(x, xx + 160, yy + 3, xx + 8, yb, K.backLo, 2); }
        }
        for (let yy = y1 + 12; yy < y2; yy += 22) PX.rect(x, xx + 3, yy, 2, 2, '#3a2a44');
      }
    } else if (K.back === 'grotto') {
      for (let i = 0; i < (w * h) / 900; i++) {
        const cx = x1 + r() * w, cy = y1 + r() * h, rr = r.int(6, 22);
        PX.circle(x, cx, cy, rr, r() < 0.5 ? K.backHi : K.backLo);
      }
      for (let xx = x1 + 6; xx < x2 - 6; xx += r.int(8, 20)) {   // 천장에서 늘어진 이끼
        const len = r.int(6, 40);
        for (let k = 0; k < len; k += 3) PX.rect(x, xx + Math.round(Math.sin(k * 0.4) * 2), y1 + k, 2, 3, r() < 0.6 ? '#1e3a2a' : '#2a4a34');
      }
    } else {   // 'panel'
      for (let xx = x1 + 70; xx < x2 - 30; xx += 140) {
        PX.rect(x, xx - 6, y1, 12, h, K.lacDk);
        PX.rect(x, xx - 6, y1, 2, h, K.lac);
      }
      for (let xx = x1 + 90; xx + 100 < x2; xx += 140) {   // 창살문 (불빛이 흐릿하게 비친다)
        const wy = y1 + Math.max(20, Math.round(h * 0.18)), wh = Math.min(110, h - (wy - y1) - 40);
        if (wh < 40) continue;
        PX.rect(x, xx, wy, 100, wh, '#2a1a0e');
        for (let k = xx + 4; k < xx + 100; k += 8) PX.rect(x, k, wy, 1, wh, K.backHi);
        for (let k = wy + 4; k < wy + wh; k += 8) PX.rect(x, xx, k, 100, 1, K.backHi);
        PX.rect(x, xx - 2, wy - 2, 104, 2, K.woodDk);
        PX.rect(x, xx - 2, wy + wh, 104, 2, K.woodDk);
      }
      PX.rect(x, x1, y2 - 30, w, 2, K.woodDk);
    }
    PX.rect(x, x1, y1, w, 2, K.backLo);
  },

  // 관문 탑에 난 문 안쪽 (어두운 통로) — 탑 덩어리보다 먼저 그린다
  drawKitDoor(x, g, K) {
    const top = g.doorY - g.doorH, tw = g.tower;
    PX.rect(x, g.x - tw, top, tw * 2, g.doorH, '#0c070c');
    PX.rect(x, g.x - tw, top, tw * 2, 10, '#060306');
    for (let xx = g.x - tw + 8; xx < g.x + tw - 4; xx += 16) PX.rect(x, xx, top + 10, 1, g.doorH - 10, '#140c14');
  },

  // 맵 양 끝 성벽 (세로로 긴 맵): 위아래 끝까지 막힌 탑 벽. 입구 · 출구 층에는 맵 고유의 궁궐 문(drawGate)을 단다
  //  (닫힌 문짝까지 굽는다 — 여닫을 때는 js/flow.js StageDoor가 이 문짝을 잘라 그린다)
  bakeTallFrame(x, K, doors) {
    const W = this.width, H = this.height;
    this.drawKitTower(x, { x1: 0, x2: this.minX, top: -1, bottom: H }, K);
    this.drawKitTower(x, { x1: this.maxX, x2: W, top: -1, bottom: H }, K);
    for (const d of doors) {   // { left, y, dir }: 문은 맵의 옛 바닥(456)에 맞춰 그렸다 → 그 층으로 옮겨 그린다
      x.save();
      x.translate(0, d.y - 456);
      this.drawGate(x, d.left, 456, d.dir);
      x.restore();
    }
  },

  // 증기 승강판 고정 부분: 안내 기둥 둘 · 위 도르래 들보 · 바닥 피스톤 통
  drawKitShaft(x, l, K) {
    const gy = l.bottom, rt = l.top - 46, cx = Math.round((l.x1 + l.x2) / 2), w = l.x2 - l.x1;
    for (let yy = rt + 20; yy + 40 <= gy - 10; yy += 44) {
      PX.line(x, l.x1 - 3, yy, l.x2 + 3, yy + 40, K.metal, 2);
      PX.line(x, l.x2 + 3, yy, l.x1 - 3, yy + 40, K.metal, 2);
    }
    for (const rx of [l.x1 - 8, l.x2 + 3]) {
      PX.rect(x, rx, rt, 5, gy - rt, K.metal);
      PX.rect(x, rx, rt, 1, gy - rt, K.metalHi);
      PX.rect(x, rx + 4, rt, 1, gy - rt, K.metalDk);
      for (let yy = rt + 10; yy < gy; yy += 18) { PX.rect(x, rx - 1, yy, 7, 2, K.brassDk); PX.rect(x, rx - 1, yy, 7, 1, K.brass); }
    }
    PX.rect(x, l.x1 - 12, rt - 6, w + 24, 8, K.brassDk);
    PX.rect(x, l.x1 - 12, rt - 6, w + 24, 2, K.brassHi);
    PX.circle(x, cx, rt + 7, 8, K.metal);
    PX.circle(x, cx, rt + 7, 5, K.brassDk);
    PX.circle(x, cx, rt + 7, 2, K.brassHi);
    PX.rect(x, l.x1 - 4, gy, w + 8, 22, '#0c080c');
    PX.rect(x, l.x1 - 6, gy, w + 12, 2, K.brass);
    PX.rect(x, cx - 10, gy + 4, 20, 16, K.brassDk);
    PX.rect(x, cx - 10, gy + 4, 20, 2, K.brass);
    PX.rect(x, l.x2 + 9, gy - 62, 10, 18, '#2a1c0c');
    PX.rect(x, l.x2 + 9, gy - 62, 10, 1, K.brass);
  },

  // 끓는 수로 (boil) · 불씨 도랑 (ember): 바닥 마루 자리를 파고 든 도랑 + 양옆 쇠 테
  drawKitHot(x, f, K) {
    const gy = this.groundY, { x1, x2 } = f, w = x2 - x1, r = U.rng(x1 + 5);
    PX.rect(x, x1, gy - 3, w, 30, '#0c080c');
    if (f.kind === 'boil') {
      const C = ['#7aa29a', '#4a7470', '#33585a', '#24424a', '#1a3038', '#14222a', '#101820'];
      for (let i = 0; i < C.length; i++) PX.rect(x, x1, gy - 3 + i * 3, w, 3, C[i]);
      PX.rect(x, x1, gy - 3, w, 1, '#c8e0d8');
      for (let i = x1 + 6; i < x2 - 8; i += r.int(14, 26)) PX.rect(x, i, gy, r.int(4, 9), 1, '#a8c8c0');
    } else {
      PX.rect(x, x1, gy - 3, w, 21, '#120605');
      for (let i = 0; i < w * 0.6; i++) PX.rect(x, x1 + r.int(0, w - 4), gy - 3 + r.int(0, 18), r.int(2, 4), 2, r.pick(['#3a120c', '#5a1a10', '#2a0e0a', '#7a2a14']));
      PX.rect(x, x1, gy - 3, w, 1, '#8a3a1c');
    }
    for (const cx of [x1 - 7, x2]) {
      PX.rect(x, cx, gy - 5, 7, 26, K.metal);
      PX.rect(x, cx, gy - 5, 7, 1, K.metalHi);
      PX.rect(x, cx + 6, gy - 5, 1, 26, K.metalDk);
      PX.rect(x, cx + 1, gy + 6, 5, 2, K.brass);
    }
  },

  // ── 움직이는 부분 (매 프레임) ───────────────────────────
  drawKit(ctx, camX, t) {
    const vis = (a, b) => b > camX - 30 && a < camX + CFG.VIEW_W + 30, K = this.kit;
    for (const f of this.hotFloors) if (vis(f.x1, f.x2)) this.drawKitHotMoving(ctx, f, t);
    for (const p of this.platforms) if (p.kind === 'crumble' && !p.gone && vis(p.x1, p.x2)) this.drawKitCrumble(ctx, p, t, K);
    for (const l of this.lifts) if (vis(l.x1 - 12, l.x2 + 24)) this.drawKitLift(ctx, l, t, K);
  },

  drawKitHotMoving(ctx, f, t) {
    const { x1, x2 } = f, w = x2 - x1, gy = this.groundY;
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
  },

  // 무너지는 잔교: 밟으면 흔들리며 내려앉다가 사라진다. 다시 놓일 때(back)는 김 속에서 서서히 나타난다
  drawKitCrumble(ctx, p, t, K) {
    const u = p.stand > 0 ? Math.min(1, p.stand / CFG.CRUMBLE_DELAY) : 0;
    const shake = u > 0 ? Math.round(Math.sin(t * 70 + p.x1) * (1 + u)) : 0;
    const y = p.y + Math.round(u * 5), len = p.x2 - p.x1;
    if (p.back > 0) ctx.globalAlpha = 1 - p.back / 0.5;
    for (const ax of [p.x1, p.x2]) for (let yy = y - 24; yy < y + 2; yy += 5) PX.rect(ctx, ax - 1 + shake, yy, 2, 3, K.metalHi);   // 매단 밧줄
    PX.rect(ctx, p.x1 + shake, y - 24, len, 2, K.woodLo);
    for (let i = p.x1 + 4; i < p.x2 - 2; i += 26) PX.line(ctx, i + shake, y - 22, i + 13 + shake, y - 1, K.woodDk, 1);
    PX.rect(ctx, p.x1 + shake, y + 8, len, 4, K.woodDk);
    for (let i = p.x1, k = 0; i < p.x2; i += 12, k++) {
      const dy = k % 3 === 1 ? 1 : 0, bw = Math.min(11, p.x2 - i);
      PX.rect(ctx, i + shake, y + dy, bw, 3, K.wood);
      PX.rect(ctx, i + shake, y + dy, bw, 1, K.woodHi);
      PX.rect(ctx, i + shake, y + 3 + dy, bw, 5, K.woodLo);
    }
    for (let i = p.x1 + 18; i < p.x2 - 10; i += 37) PX.line(ctx, i + shake, y + 1, i + 6 + shake, y + 7, K.woodDk, 1);
    if (u > 0) { ctx.globalAlpha = 0.5 * u; PX.rect(ctx, p.x1 + shake, y, len, 12, '#ffd8a0'); }
    ctx.globalAlpha = 1;
  },

  // 증기 승강판 (움직이는 부분): 쇠사슬 · 바닥에서 뻗는 피스톤 · 격자 발판 · 표시등 (쉬는 중 초록, 움직이는 중 주황)
  drawKitLift(ctx, l, t, K) {
    const y = Math.round(l.y), { x1, x2 } = l, w = x2 - x1, cx = Math.round((x1 + x2) / 2), gy = l.bottom, rt = l.top - 46;
    for (const sx of [x1 + 5, x2 - 6]) for (let yy = rt + 12 + (y % 4); yy < y - 1; yy += 4) PX.rect(ctx, sx, yy, 1, 2, K.metalHi);
    if (y < gy - 2) {
      PX.rect(ctx, cx - 5, y + 12, 10, gy - y - 12, '#8a8298');
      PX.rect(ctx, cx - 5, y + 12, 2, gy - y - 12, '#d8d0e0');
      PX.rect(ctx, cx + 3, y + 12, 2, gy - y - 12, '#4a4458');
    }
    PX.poly(ctx, [[cx - 16, y + 9], [cx + 16, y + 9], [cx + 6, y + 16], [cx - 6, y + 16]], K.metal);
    PX.rect(ctx, x1, y, w, 9, '#2a2430');
    for (let i = x1 + 4; i < x2 - 3; i += 6) PX.rect(ctx, i, y + 3, 3, 4, '#0c080c');
    PX.rect(ctx, x1, y, w, 2, K.brassHi);
    PX.rect(ctx, x1, y + 2, w, 1, K.brass);
    PX.rect(ctx, x1 - 3, y + 8, w + 6, 3, K.brassDk);
    for (const ex of [x1 - 3, x2]) PX.rect(ctx, ex, y - 3, 3, 14, K.brassDk);
    const u = (l.t % l.period) / l.period, soon = (u > 0.07 && u < 0.13) || (u > 0.57 && u < 0.63);
    PX.rect(ctx, x2 + 11, gy - 58, 6, 6, l.moving ? '#ffa040' : soon && Math.sin(t * 30) > 0 ? '#2a3a2a' : '#6af07a');
    PX.rect(ctx, x2 + 11, gy - 58, 2, 2, '#ffffff');
  },

  // 도랑에서 김 · 불티가 오른다 (화면 근처만)
  kitAmbient(dt, G) {
    const mid = G.cam.x + CFG.VIEW_W / 2, gy = this.groundY;
    for (const f of this.hotFloors) {
      if (f.x2 < mid - 640 || f.x1 > mid + 640 || Math.random() > dt * (f.x2 - f.x1) * 0.03) continue;
      if (f.kind === 'boil') G.fx.steam(U.rand(f.x1, f.x2), gy - 2, 1, { ang: -Math.PI / 2, smin: 20, smax: 50, rise: 20, c: '#e0e6ea', a: 0.28, r0: 3, r1: 14, lmin: 0.8, lmax: 1.5, drag: 0.6 });
      else G.fx.embers(U.rand(f.x1, f.x2), gy - 4, 1, 4);
    }
  },

  // ── 관문 ───────────────────────────────────────────────
  // 닫힌 동안: 양옆 기둥 사이를 쇠살이 문턱까지 막고, 가운데 등불 판에 이 구역의 적 수만큼 등이 켜진다 (쓰러뜨릴 때마다 꺼진다).
  // 열리면: 빗장이 덜컹하고 쇠살이 위로 감겨 올라간다. 기둥은 남는다.
  // 문 = 문턱 g.doorY에서 위로 g.doorH (화면 높이 맵은 바닥에서 화면 위 끝까지, 세로로 긴 맵은 관문 탑에 난 문)
  gateLift(g) {
    const u = g.open ? U.clamp((g.t - 0.15) / 1.1, 0, 1) : 0;
    return Math.round(u * u * (3 - 2 * u) * (g.doorH + 30));
  },
  gateLampY(g) { return g.doorY - Math.min(252, g.doorH - 16); },
  drawGateBars(ctx, g, t) {
    const gy = g.doorY, top = gy - g.doorH, x = Math.round(g.x), C = GATE_COL;
    const lift = this.gateLift(g);
    const jolt = g.open && g.t < 0.15 ? Math.round(Math.sin(g.t * 140) * 2) : 0;
    for (const px of [x - 24, x + 14]) {   // 기둥
      PX.rect(ctx, px, top, 10, gy - top, C.post);
      PX.rect(ctx, px + 1, top, 2, gy - top, C.postHi);
      PX.rect(ctx, px + 8, top, 2, gy - top, C.postDk);
      for (let yy = top + 36; yy < gy - 16; yy += 64) { PX.rect(ctx, px - 1, yy, 12, 4, C.band); PX.rect(ctx, px - 1, yy, 12, 1, C.bandHi); }
      PX.rect(ctx, px - 3, gy - 10, 16, 10, C.base);
      PX.rect(ctx, px - 3, gy - 10, 16, 1, C.baseHi);
    }
    if (lift < g.doorH + 24) {   // 쇠살 (문 위로 감겨 올라가면 들보 속으로 사라진다)
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 40, top, 80, g.doorH + 8);
      ctx.clip();
      const y1 = gy - lift + jolt, y0 = top;
      if (y1 > y0) {
        for (let bx = x - 12; bx <= x + 10; bx += 6) {
          PX.rect(ctx, bx, y0, 3, y1 - y0, C.bar);
          PX.rect(ctx, bx, y0, 1, y1 - y0, C.barHi);
          PX.poly(ctx, [[bx - 1, y1], [bx + 4, y1], [bx + 1.5, y1 + 6]], C.bar);
        }
        for (let yy = y1 - 26; yy > y0; yy -= 44) {
          PX.rect(ctx, x - 14, yy, 28, 4, C.rail);
          PX.rect(ctx, x - 14, yy, 28, 1, C.railHi);
          for (let bx = x - 11; bx <= x + 11; bx += 6) PX.rect(ctx, bx, yy + 1, 2, 2, C.bandHi);
        }
      }
      this.drawGateLamps(ctx, g, x, this.gateLampY(g) - lift + jolt, t);
      ctx.restore();
    }
    PX.rect(ctx, x - 30, top - 16, 60, 16, C.post);   // 꼭대기 도르래 들보
    PX.rect(ctx, x - 30, top - 2, 60, 2, C.bandHi);
    PX.rect(ctx, x - 30, top - 16, 60, 1, C.postHi);
    drawGear(ctx, x, top - 9, 5, 8, g.open ? -Math.min(g.t, 1.4) * 9 : 0, [C.band, C.bandHi, C.postDk]);
  },

  // 관문 등불 판: 이 구역의 적 하나에 등 하나 (켜짐 = 살아 있다). 다 꺼지면 금빛으로 깜빡이며 올라간다
  gateFoes(g) { return G.enemies.filter((e) => e.zone === g.i && !(e.removed && !e.dead)); },
  drawGateLamps(ctx, g, cx, y, t) {
    const foes = this.gateFoes(g), n = Math.min(foes.length, 10);
    const alive = foes.filter((e) => !e.dead).length, h = n * 10 + 12;
    PX.rect(ctx, cx - 9, y, 18, h, '#140a0e');
    PX.rect(ctx, cx - 9, y, 18, 1, GATE_COL.bandHi);
    PX.rect(ctx, cx - 9, y + h - 1, 18, 1, GATE_COL.band);
    PX.rect(ctx, cx - 9, y, 1, h, GATE_COL.band);
    PX.rect(ctx, cx + 8, y, 1, h, GATE_COL.band);
    PX.rect(ctx, cx - 5, y - 6, 10, 6, GATE_COL.band);   // 고리
    const done = g.open && g.t < 0.9, flash = Math.sin(t * 24) > 0;
    for (let i = 0; i < n; i++) {
      const ly = y + 7 + i * 10, lit = i < alive;
      const col = done ? (flash ? '#fff0b0' : '#c9a04a') : lit ? (Math.sin(t * 3 + i) > -0.6 ? '#ff5a3a' : '#e0402a') : '#3a1a14';
      PX.rect(ctx, cx - 3, ly, 6, 6, col);
      if (lit && !done) PX.rect(ctx, cx - 2, ly + 1, 2, 2, '#ffd0a0');
    }
  },

  drawGateLights(ctx, camX, t, vis) {
    const GL = ASSETS.glow;
    for (const g of this.zoneGates) {
      if (!vis(g.x)) continue;
      const lift = this.gateLift(g), y = this.gateLampY(g) - lift;
      if (lift >= g.doorH + 24 || y < g.doorY - g.doorH - 30) continue;
      const foes = this.gateFoes(g), alive = Math.min(10, foes.filter((e) => !e.dead).length), n = Math.min(10, foes.length);
      ctx.globalAlpha = g.open ? 0.6 : 0.18 + 0.04 * alive;
      ctx.drawImage(g.open ? GL.orange : GL.red, g.x - 30, y + (n * 10 + 12) / 2 - 30, 60, 60);
    }
  },
});
