'use strict';
// ─────────────────────────────────────────────────────────────
// 배경 픽셀화 — 맵 배경(시차 레이어 · 월드 레이어 · 맵 소품)만 캐릭터보다 두 배 굵은 픽셀(2×2)로 그린다.
// 캐릭터 · 적 · 이펙트 · UI는 그대로다.
//  1) 정적 캔버스 (맵을 처음 불러올 때 한 번, Level 생성자): PixelBG.bakeLevel
//     - 2×2 블록마다 한 색을 고른다: 고른 색이면 그 색, 가장자리면 많은 쪽, 1px 선 · 별 · 리벳 같은 잔디테일은 살린다
//     - 부드러운 그라데이션(달무리 · 안개 · 빛줄기 · 창호 불빛 · 하늘)은 몇 단계 띠로 나누고 띠 사이를 4×4 베이어 디더링으로 잇는다.
//       넓게 칠한 색은 띠의 기준이 되어 그대로 남는다
//  2) 매 프레임 그리는 소품 (톱니 · 김 · 수차 · 별 반짝임 · 횃불 …): 배경을 그리는 동안 PX.grid = 2 → PX 도형이 2px 격자에 맞춰
//     굵게 그려진다 (js/util.js PX). 시차 레이어는 2px 단위로 움직여 블록 격자가 서로 맞는다 (Level.snap)
//  CFG.PIXEL_BG = false 또는 주소에 ?pixelbg=0 이면 예전처럼 그린다
// ─────────────────────────────────────────────────────────────
const PixelBG = {
  on: CFG.PIXEL_BG && !/[?&]pixelbg=0\b/.test(location.search),
  building: false,   // Level.build() 중 — U.makeCanvas가 레이어 크기 캔버스를 CPU 메모리에 만든다 (읽기가 빠르다)
  BAYER: [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16),
  SMOOTH: 20,    // 블록 안 네 픽셀의 차이가 이 이하면 '고른 곳' → 평균색
  LINK: 8,       // 이웃 블록 색 차이가 이 이하면 같은 그라데이션으로 묶는다
  BAND: 15,      // 띠 하나의 밝기 폭 (작을수록 띠가 촘촘하다)
  DETAIL: 56,    // 이만큼 밝기가 튀는 한 픽셀은 잔디테일로 보고 살린다
  DITHER_K: 3,   // 띠 경계의 디더링 폭: 1이면 띠 전체가 점진 디더링, 클수록 띠 안쪽은 한 색이고 경계만 디더링

  // 레벨이 만든 정적 캔버스를 모두 굽는다 (vignette는 화면 효과라 빼고, 생성자에서 build() 바로 뒤에 부른다)
  bakeLevel(L) {
    if (!this.on) return this.toGPU(L);
    for (const k of Object.keys(L)) {
      let v = L[k];
      if (!(v instanceof HTMLCanvasElement)) continue;
      // 화면 크기로 늘려 그리는 세로 그라데이션(안개 · 아지랑이)은 화면 폭으로 펴야 가로로도 디더링할 수 있다
      if ((k === 'fog' || k === 'haze') && v.width < 64) {
        this.building = true;
        const [c, x] = U.makeCanvas(CFG.VIEW_W, v.height);   // CPU 메모리에 (바로 읽는다)
        this.building = false;
        x.drawImage(v, 0, 0, CFG.VIEW_W, v.height);
        v = c;
      }
      L[k] = this.bake(v);
    }
  },

  // 픽셀화를 끈 경우: CPU 메모리에서 그린 레이어 크기 캔버스를 굽지 않고 그대로 GPU 캔버스로만 옮긴다 (매 프레임 그리기가 빠르다)
  toGPU(L) {
    for (const k of Object.keys(L)) {
      const v = L[k];
      if (!(v instanceof HTMLCanvasElement) || v.width < 480 || v.height < 270) continue;
      const [c, x] = U.makeCanvas(v.width, v.height);
      x.drawImage(v, 0, 0);
      L[k] = c;
    }
  },

  bake(cv) {
    const w = cv.width, h = cv.height, x = cv.getContext('2d', { willReadFrequently: true });
    let img;
    try { img = x.getImageData(0, 0, w, h); } catch (e) { return cv; }   // 오염된 캔버스는 그대로 둔다
    const px = new Uint32Array(img.data.buffer);
    for (let i = 0; i < px.length; i++) if ((px[i] >>> 24) < 8) px[i] = 0;   // 거의 투명 → 투명
    const bw = (w + 1) >> 1, bh = (h + 1) >> 1;
    const blk = new Uint32Array(bw * bh);
    for (let by = 0; by < bh; by++) {
      const y0 = by * 2, r0 = y0 * w, r1 = Math.min(y0 + 1, h - 1) * w;
      for (let bx = 0; bx < bw; bx++) {
        const x0 = bx * 2, x1 = Math.min(x0 + 1, w - 1), v = px[r0 + x0];
        blk[by * bw + bx] = v === px[r0 + x1] && v === px[r1 + x0] && v === px[r1 + x1] ? v : this.pick(px, w, h, x0, y0);
      }
    }
    this.band(blk, bw, bh);
    for (let y = 0; y < h; y++) {
      const row = (y >> 1) * bw, o = y * w;
      for (let xx = 0; xx < w; xx++) px[o + xx] = blk[row + (xx >> 1)];
    }
    // 매 프레임 그리는 레이어라 GPU 캔버스로 옮겨 둔다
    const [c, cx] = U.makeCanvas(w, h);
    cx.putImageData(img, 0, 0);
    return c;
  },

  // 미리 곱한 밝기 (투명 = 0)
  lum(v) { const a = v >>> 24; return ((v & 255) * 0.299 + ((v >>> 8) & 255) * 0.587 + ((v >>> 16) & 255) * 0.114) * a / 255; },

  // 4×4 창(블록 + 둘레 1px) 안에 색 v가 몇 번 나오나 — 적을수록 잔디테일(선 · 점)
  local(px, w, h, x0, y0, v) {
    let n = 0;
    for (let y = Math.max(0, y0 - 1); y <= Math.min(h - 1, y0 + 2); y++)
      for (let x = Math.max(0, x0 - 1); x <= Math.min(w - 1, x0 + 2); x++) if (px[y * w + x] === v) n++;
    return n;
  },

  // 블록 (x0, y0)~(x0+1, y0+1)의 한 색
  pick(px, w, h, x0, y0) {
    const x1 = Math.min(x0 + 1, w - 1), y1 = Math.min(y0 + 1, h - 1);
    const p0 = px[y0 * w + x0], p1 = px[y0 * w + x1], p2 = px[y1 * w + x0], p3 = px[y1 * w + x1];
    if (p0 === p1 && p0 === p2 && p0 === p3) return p0;
    const P = this._P;
    P[0] = p0; P[1] = p1; P[2] = p2; P[3] = p3;
    // 고른 곳(그라데이션 · 1px 체크 디더링)이면 평균 (미리 곱한 알파로)
    let rl = 255, rh = 0, gl = 255, gh = 0, bl = 255, bh = 0, al = 255, ah = 0, sr = 0, sg = 0, sb = 0, sa = 0;
    for (let i = 0; i < 4; i++) {
      const v = P[i], a = v >>> 24, f = a / 255;
      const r = (v & 255) * f, g = ((v >>> 8) & 255) * f, b = ((v >>> 16) & 255) * f;
      if (r < rl) rl = r; if (r > rh) rh = r; if (g < gl) gl = g; if (g > gh) gh = g;
      if (b < bl) bl = b; if (b > bh) bh = b; if (a < al) al = a; if (a > ah) ah = a;
      sr += r; sg += g; sb += b; sa += a;
    }
    if (Math.max(rh - rl, gh - gl, bh - bl, ah - al) <= this.SMOOTH) {
      if (sa < 32) return 0;
      const k = 255 / sa;
      return (((sa / 4 + 0.5) | 0) << 24 | Math.min(255, (sb * k + 0.5) | 0) << 16 | Math.min(255, (sg * k + 0.5) | 0) << 8 | Math.min(255, (sr * k + 0.5) | 0)) >>> 0;
    }
    // 가장자리 · 잔디테일: 같은 색끼리 세어 고른다
    let v0 = p0, c0 = 1, v1 = 0, c1 = 0, v2 = 0, c2 = 0, v3 = 0, c3 = 0;
    for (let i = 1; i < 4; i++) {
      const v = P[i];
      if (v === v0) c0++;
      else if (c1 && v === v1) c1++;
      else if (c2 && v === v2) c2++;
      else if (!c1) { v1 = v; c1 = 1; } else if (!c2) { v2 = v; c2 = 1; } else { v3 = v; c3 = 1; }
    }
    if (c0 < c1) { [v0, c0, v1, c1] = [v1, c1, v0, c0]; }
    if (c0 < c2) { [v0, c0, v2, c2] = [v2, c2, v0, c0]; }
    if (c0 >= 3) {
      // 3:1 — 튀는 한 픽셀(별 · 리벳 · 불 켜진 창 · 가는 사선)은 살린다
      const o = c1 ? v1 : v2;
      if (Math.abs(this.lum(o) - this.lum(v0)) >= this.DETAIL && this.local(px, w, h, x0, y0, o) <= 4) return o;
      return v0;
    }
    if (c0 === 2) {
      const b = c1 === 2 ? v1 : c2 === 2 ? v2 : -1;
      if (b < 0) return v0;   // 2:1:1 — 많은 쪽
      // 2:2 — 둘레에서 더 드문 쪽(1px 선 · 끈)을 살린다. 같으면 보이는 쪽, 둘 다 보이면 어두운 쪽 (윤곽이 끊기지 않게)
      const a = v0, na = this.local(px, w, h, x0, y0, a), nb = this.local(px, w, h, x0, y0, b);
      if (na !== nb) return na < nb ? a : b;
      if ((a >>> 24) === 0) return b;
      if ((b >>> 24) === 0) return a;
      return this.lum(a) <= this.lum(b) ? a : b;
    }
    // 넷 다 다르면 평균에 가장 가까운 실제 색
    const ar = sr / 4, ag = sg / 4, ab = sb / 4, aa = sa / 4;
    let bd = Infinity, bv = p0;
    for (let i = 0; i < 4; i++) {
      const v = P[i], a = v >>> 24, f = a / 255;
      const d = Math.abs((v & 255) * f - ar) + Math.abs(((v >>> 8) & 255) * f - ag) + Math.abs(((v >>> 16) & 255) * f - ab) + Math.abs(a - aa);
      if (d < bd) { bd = d; bv = v; }
    }
    return bv;
  },
  _P: new Uint32Array(4),

  // 그라데이션 띠: 이웃끼리 색이 조금씩만 다른 블록을 한 구역으로 묶고(유니온 파인드), 구역마다 넓게 칠한 색 + 사이를 채운 몇 단계
  // 띠로 줄인 뒤 띠 사이를 베이어 디더링으로 잇는다
  band(blk, bw, bh) {
    const n = blk.length;
    const pr = new Uint8Array(n), pg = new Uint8Array(n), pb = new Uint8Array(n), pa = new Uint8Array(n);
    let pv = -1, vr = 0, vg = 0, vb = 0, va = 0;
    for (let i = 0; i < n; i++) {
      const v = blk[i];
      if (v !== pv) { pv = v; va = v >>> 24; vr = (v & 255) * va / 255; vg = ((v >>> 8) & 255) * va / 255; vb = ((v >>> 16) & 255) * va / 255; }
      pr[i] = vr; pg[i] = vg; pb[i] = vb; pa[i] = va;
    }
    const L = this.LINK;
    // 유니온 파인드 (크기 기준 합치기 + 경로 절반 압축 — 사슬이 길어지지 않게)
    const par = new Int32Array(n), size = new Int32Array(n);
    for (let i = 0; i < n; i++) { par[i] = i; size[i] = 1; }
    const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    for (let by = 0; by < bh; by++) {
      const row = by * bw;
      for (let bx = 0; bx < bw; bx++) {
        const i = row + bx, v = blk[i];
        // 오른쪽: 같은 색이 이어지면(대부분) 아직 혼자인 오른쪽 칸을 바로 붙인다
        if (bx + 1 < bw) {
          const j = i + 1, u = blk[j];
          if (u === v || (Math.abs(pr[i] - pr[j]) <= L && Math.abs(pg[i] - pg[j]) <= L && Math.abs(pb[i] - pb[j]) <= L && Math.abs(pa[i] - pa[j]) <= L)) {
            let a = find(i), b = find(j);
            if (a !== b) { if (size[a] < size[b]) { const t = a; a = b; b = t; } par[b] = a; size[a] += size[b]; }
          }
        }
        if (by + 1 < bh) {
          const j = i + bw, u = blk[j];
          if (u === v || (Math.abs(pr[i] - pr[j]) <= L && Math.abs(pg[i] - pg[j]) <= L && Math.abs(pb[i] - pb[j]) <= L && Math.abs(pa[i] - pa[j]) <= L)) {
            let a = find(i), b = find(j);
            if (a !== b) { if (size[a] < size[b]) { const t = a; a = b; b = t; } par[b] = a; size[a] += size[b]; }
          }
        }
      }
    }
    // 여러 색이 섞인 구역만 고른다 (size[r] = 구역 크기)
    const root = new Int32Array(n), first = new Uint32Array(n), multi = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const r = (root[i] = find(i));
      if (r === i) first[r] = blk[i];
    }
    for (let i = 0; i < n; i++) if (blk[i] !== first[root[i]]) multi[root[i]] = 1;
    // 구역별로 블록 모으기 (계수 정렬)
    const start = new Int32Array(n + 1);
    // 투명 블록은 모으지 않는다: 구역에 투명이 있으면 투명이 가장 낮은 띠라 어차피 그대로 남는다
    const zero = new Uint8Array(n);
    for (let i = 0; i < n; i++) { if (!multi[root[i]]) continue; if (blk[i] === 0) zero[root[i]] = 1; else start[root[i] + 1]++; }
    for (let i = 0; i < n; i++) start[i + 1] += start[i];
    const fill = start.slice(0, n), order = new Int32Array(start[n]);
    for (let i = 0; i < n; i++) if (multi[root[i]] && blk[i] !== 0) order[fill[root[i]]++] = i;
    const key = (i) => (0.299 * pr[i] + 0.587 * pg[i] + 0.114 * pb[i]) * 0.7 + pa[i] * 0.3;
    for (let r = 0; r < n; r++) {
      if (!multi[r] || size[r] < 12) continue;
      const s0 = start[r], s1 = start[r + 1];
      const hist = new Map();
      for (let q = s0; q < s1; q++) { const i = order[q], v = blk[i], e = hist.get(v); if (e) e.n++; else hist.set(v, { v, n: 1, k: key(i) }); }
      if (zero[r]) hist.set(0, { v: 0, n: size[r] - (s1 - s0), k: 0 });
      if (hist.size <= 3) continue;
      const cols = [...hist.values()].sort((a, b) => a.k - b.k);
      const total = size[r], dom = Math.max(24, total * 0.08);
      // 띠의 기준: 넓게 칠한 색 + 가장 어둡고 밝은 색, 사이가 BAND보다 벌어지면 그 사이 색을 끼워 넣는다
      let lv = cols.filter((c, i) => c.n >= dom || i === 0 || i === cols.length - 1);
      const out = [lv[0]];
      for (let i = 1; i < lv.length; i++) {
        const a = out[out.length - 1], b = lv[i], gap = b.k - a.k, m = Math.ceil(gap / this.BAND) - 1;
        for (let j = 1; j <= m; j++) {
          const tk = a.k + (gap * j) / (m + 1);
          let bc = null, bd = Infinity;
          for (const c of cols) { if (c.k <= a.k || c.k >= b.k) continue; const d = Math.abs(c.k - tk); if (d < bd) { bd = d; bc = c; } }
          if (bc && bc.k > out[out.length - 1].k) out.push(bc);
        }
        if (b.k > out[out.length - 1].k) out.push(b);
      }
      if (out.length < 2) continue;
      const ks = out.map((c) => c.k);
      for (let q = s0; q < s1; q++) {
        const i = order[q], k = key(i);
        let j = 0;
        while (j + 1 < ks.length && ks[j + 1] <= k) j++;
        if (j + 1 >= ks.length) { blk[i] = out[ks.length - 1].v; continue; }
        // 띠 안쪽은 한 색, 띠 경계 부근만 디더링 (DITHER_K배로 좁힌다)
        const t = 0.5 + ((k - ks[j]) / (ks[j + 1] - ks[j]) - 0.5) * this.DITHER_K;
        const bx = i % bw, by = (i / bw) | 0;
        blk[i] = t > this.BAYER[((by & 3) << 2) | (bx & 3)] ? out[j + 1].v : out[j].v;
      }
    }
  },
};
