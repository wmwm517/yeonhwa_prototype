'use strict';
const TAU = Math.PI * 2;

const U = {
  clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp: (a, b, t) => a + (b - a) * t,
  rand: (a = 0, b = 1) => a + Math.random() * (b - a),
  randi: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
  pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
  chance: (p) => Math.random() < p,
  sign: (v) => (v < 0 ? -1 : 1),
  approach: (v, t, d) => (v < t ? Math.min(v + d, t) : Math.max(v - d, t)),
  damp: (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt),
  smooth01: (t) => t * t * (3 - 2 * t),
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
  easeOutBack(t) { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  dist: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1),

  // 선분–원 교차 (연기 시야 차단)
  segCircle(x1, y1, x2, y2, cx, cy, r) {
    const dx = x2 - x1, dy = y2 - y1;
    const l2 = dx * dx + dy * dy || 1;
    let t = ((cx - x1) * dx + (cy - y1) * dy) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = x1 + dx * t - cx, py = y1 + dy * t - cy;
    return px * px + py * py < r * r;
  },
  snap2: (v) => Math.round(v / 2) * 2,   // 2px 격자 (배경 픽셀화)
  overlap: (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y,
  // 점 (x, y)가 속도 (vx, vy)로 곧게 움직일 때 상자 b에 들어가기까지 걸리는 시간 (이미 안이면 0, 닿지 않으면 Infinity)
  hitTime(x, y, vx, vy, b) {
    let t0 = 0, t1 = Infinity;
    for (const [p, v, lo, hi] of [[x, vx, b.x, b.x + b.w], [y, vy, b.y, b.y + b.h]]) {
      if (Math.abs(v) < 1e-6) { if (p < lo || p > hi) return Infinity; continue; }
      let a = (lo - p) / v, c = (hi - p) / v;
      if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, c);
      if (t0 > t1) return Infinity;
    }
    return t0;
  },

  // 결정적 난수 (배경 생성용)
  rng(seed) {
    let s = seed >>> 0;
    const f = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = (a, b) => a + f() * (b - a);
    f.int = (a, b) => Math.floor(a + f() * (b - a + 1));
    f.pick = (arr) => arr[Math.floor(f() * arr.length)];
    return f;
  },

  // 그림(src 캔버스)의 둘레에 색 외곽선만 그린다 — 몸에서 1px 떨어져 w px 두께 (몸의 1px 검은 테두리 바깥).
  // (x, y): src를 그릴 자리. 돌진 일격 대상 강조에 쓴다
  drawRing(ctx, src, x, y, color, w = 1, alpha = 1) {
    const p = w + 1, W = src.width + p * 2, H = src.height + p * 2;
    if (!this._ring || this._ring[0].width < W || this._ring[0].height < H) this._ring = this.makeCanvas(Math.max(W, 64), Math.max(H, 64));
    const [c, r] = this._ring;
    r.clearRect(0, 0, c.width, c.height);
    for (let dx = -p; dx <= p; dx++) for (let dy = -p; dy <= p; dy++) {
      if (dx * dx + dy * dy > p * p + 1) continue;
      r.drawImage(src, p + dx, p + dy);
    }
    r.globalCompositeOperation = 'source-in';
    r.fillStyle = color;
    r.fillRect(0, 0, W, H);
    r.globalCompositeOperation = 'destination-out';
    r.drawImage(src, p, p);
    r.drawImage(src, p - 1, p); r.drawImage(src, p + 1, p); r.drawImage(src, p, p - 1); r.drawImage(src, p, p + 1);
    r.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.drawImage(c, 0, 0, W, H, x - p, y - p, W, H);
    ctx.globalAlpha = 1;
  },

  makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    // 맵을 만드는 동안 레이어 크기 캔버스는 CPU 메모리에 — 배경 픽셀화(js/pixel.js)가 바로 읽어 굽고 GPU 캔버스로 옮긴다
    const read = typeof PixelBG !== 'undefined' && PixelBG.building && w >= 480 && h >= 270;
    const x = c.getContext('2d', read ? { willReadFrequently: true } : undefined);
    x.imageSmoothingEnabled = false;
    return [c, x];
  },

  glowSprite(rgb, size = 96) {
    const [c, x] = U.makeCanvas(size, size);
    const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(0.35, `rgba(${rgb},0.45)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g;
    x.fillRect(0, 0, size, size);
    return c;
  },
};

// ── 픽셀 드로잉 도우미: 안티앨리어싱 없는 선명한 도형
// 배경 픽셀화(js/pixel.js) 중에는 PX.grid = 2: 모든 도형을 2px 격자에 맞춰 두 배 굵게 그린다 (배경 소품 · 시차 레이어의 톱니 · 김 등)
const PX = {
  grid: 1,

  rect(ctx, x, y, w, h, c) {
    ctx.fillStyle = c;
    if (PX.grid === 2) {
      const x0 = Math.round(x / 2) * 2, y0 = Math.round(y / 2) * 2;
      let x1 = Math.round((x + w) / 2) * 2, y1 = Math.round((y + h) / 2) * 2;
      if (w > 0 && x1 <= x0) x1 = x0 + 2;
      if (h > 0 && y1 <= y0) y1 = y0 + 2;
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      return;
    }
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  },

  // 스캔라인 다각형 채우기 (grid 2면 반해상도로 채워 2배로)
  poly(ctx, pts, c) {
    ctx.fillStyle = c;
    const k = PX.grid;
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
    minY = Math.floor(minY / k); maxY = Math.ceil(maxY / k);
    const n = pts.length, xs = [];
    for (let y = minY; y < maxY; y++) {
      const sy = (y + 0.5) * k;
      xs.length = 0;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) {
          xs.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
      }
      xs.sort((p, q) => p - q);
      for (let j = 0; j + 1 < xs.length; j += 2) {
        const x0 = Math.round(xs[j] / k), x1 = Math.round(xs[j + 1] / k);
        if (x1 > x0) ctx.fillRect(x0 * k, y * k, (x1 - x0) * k, k);
      }
    }
  },

  _circ: new Map(),
  circleSprite(r, c) {
    // 맵을 만드는 동안(CPU 캔버스에 그릴 때)은 CPU 쪽 사본을 따로 둔다 — GPU 사본을 CPU 캔버스에 찍으면 매번 되읽느라 느리다
    const cpu = typeof PixelBG !== 'undefined' && PixelBG.building;
    const key = r + '|' + c + (cpu ? '|cpu' : '');
    let s = this._circ.get(key);
    if (!s) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = r * 2 + 1;
      const x = cv.getContext('2d', cpu ? { willReadFrequently: true } : undefined);
      x.fillStyle = c;
      for (let dy = -r; dy <= r; dy++) {
        const hw = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy + r * 0.6)));
        x.fillRect(r - hw, r + dy, hw * 2 + 1, 1);
      }
      s = cv;
      this._circ.set(key, s);
    }
    return s;
  },
  circle(ctx, x, y, r, c) {
    if (PX.grid === 2) {
      const r2 = Math.round(r / 2), cx = Math.round(x / 2) * 2, cy = Math.round(y / 2) * 2;
      if (r2 < 1) { ctx.fillStyle = c; ctx.fillRect(cx, cy, 2, 2); return; }
      const s = PX.circleSprite(r2, c);
      ctx.drawImage(s, cx - r2 * 2, cy - r2 * 2, s.width * 2, s.height * 2);
      return;
    }
    r = Math.round(r);
    if (r < 1) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); return; }
    ctx.drawImage(PX.circleSprite(r, c), Math.round(x) - r, Math.round(y) - r);
  },

  // 브레젠험 선 (두께 w)
  line(ctx, x0, y0, x1, y1, c, w = 1) {
    ctx.fillStyle = c;
    const k = PX.grid;   // grid 2: 반해상도 브레젠험을 2px 칸으로
    if (k === 2) w = Math.max(1, Math.round(w / 2));
    x0 = Math.round(x0 / k); y0 = Math.round(y0 / k); x1 = Math.round(x1 / k); y1 = Math.round(y1 / k);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    const o = Math.floor(w / 2);
    for (let guard = 0; guard < 2000; guard++) {
      ctx.fillRect((x0 - o) * k, (y0 - o) * k, w * k, w * k);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  },

  // 픽셀 링 (충격파)
  ring(ctx, x, y, r, c, w = 2) {
    ctx.fillStyle = c;
    const n = Math.max(12, Math.floor(r * 1.6)), k = PX.grid;
    if (k === 2) w = Math.max(2, Math.round(w / 2) * 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      ctx.fillRect(Math.round((x + Math.cos(a) * r) / k) * k, Math.round((y + Math.sin(a) * r) / k) * k, w, w);
    }
  },
};

// ── 부드러운 연기 · 김 · 불꽃 텍스처 (값 노이즈 fBm). 처음 쓸 때 만들어 두고 다시 쓴다
//  모양 8가지: 가장자리가 해지고 안쪽 농도가 고르지 않은 덩어리. 빛은 위 · 왼쪽(달)에서 온다
const SOFT = {
  SIZE: 64,
  _shapes: null,
  _cache: new Map(),

  noise(seed) {
    const r = U.rng(seed), N = 32, g = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) g[i] = r();
    const at = (x, y) => g[(y & (N - 1)) * N + (x & (N - 1))];
    const vn = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
      return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
    };
    return (x, y, oct) => {
      let s = 0, amp = 0.5, f = 1, n = 0;
      for (let k = 0; k < oct; k++) { s += vn(x * f, y * f) * amp; n += amp; amp *= 0.5; f *= 2; }
      return s / n;
    };
  },

  // a = 농도 0..1 · l = 빛 받는 정도 0..1 · h = 불꽃 열기 0..1 (가운데가 뜨겁다)
  shapes() {
    if (this._shapes) return this._shapes;
    const S = this.SIZE, out = [];
    for (let v = 0; v < 8; v++) {
      const fbm = this.noise(1000 + v * 77), ox = v * 13.1, oy = v * 7.7;
      const a = new Float32Array(S * S), l = new Float32Array(S * S), h = new Float32Array(S * S);
      for (let j = 0; j < S; j++) {
        for (let i = 0; i < S; i++) {
          const k = j * S + i, nx = ((i + 0.5) / S) * 2 - 1, ny = ((j + 0.5) / S) * 2 - 1;
          const d = Math.sqrt(nx * nx + ny * ny);
          const n1 = fbm((i / S) * 3 + ox, (j / S) * 3 + oy, 4), n2 = fbm((i / S) * 7 + oy, (j / S) * 7 + ox, 3);
          const edge = 1 - d * 1.2 + (n1 - 0.5) * 0.8;
          a[k] = U.smooth01(U.clamp(edge / 0.55, 0, 1)) * (0.6 + 0.4 * n2);
          l[k] = U.clamp(0.55 - 0.55 * ny - 0.22 * nx + (n1 - 0.5) * 0.8 + (n2 - 0.5) * 0.35, 0, 1);
          h[k] = U.clamp(1.15 - d * 1.5 + (n1 - 0.5) * 0.6 + (n2 - 0.5) * 0.3, 0, 1);
        }
      }
      out.push({ a, l, h });
    }
    return (this._shapes = out);
  },

  rgb(c) { return typeof c === 'string' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : c; },
  paint(key, fn) {
    let set = this._cache.get(key);
    if (set) return set;
    const S = this.SIZE;
    set = this.shapes().map((sh) => {
      const [cv, x] = U.makeCanvas(S, S), im = x.createImageData(S, S), d = im.data;
      for (let k = 0; k < S * S; k++) fn(sh, k, d, k * 4);
      x.putImageData(im, 0, 0);
      return cv;
    });
    this._cache.set(key, set);
    return set;
  },
  // 그늘 · 몸통 · 빛 세 색으로 칠한 연기 덩어리 8장
  puffs(shadow, body, light) {
    const s0 = this.rgb(shadow), s1 = this.rgb(body), s2 = this.rgb(light);
    return this.paint('p' + [s0, s1, s2].join('|'), (sh, k, d, o) => {
      const t = sh.l[k], u = t < 0.5 ? t * 2 : (t - 0.5) * 2, A = t < 0.5 ? s0 : s1, B = t < 0.5 ? s1 : s2;
      d[o] = A[0] + (B[0] - A[0]) * u; d[o + 1] = A[1] + (B[1] - A[1]) * u; d[o + 2] = A[2] + (B[2] - A[2]) * u;
      d[o + 3] = sh.a[k] * 255;
    });
  },
  // 한 색으로 칠한 김 (그늘 = 어둡게, 빛 = 흰색 쪽으로)
  tinted(hex) {
    let set = this._cache.get(hex);
    if (!set) {
      const c = this.rgb(hex);
      set = this.puffs(c.map((v) => v * 0.62), c, c.map((v) => v + (255 - v) * 0.45));
      this._cache.set(hex, set);
    }
    return set;
  },
  // 불꽃 (가산 합성용): 열기가 높은 가운데는 core, 가장자리는 edge 색
  fire(core, edge) {
    const c0 = this.rgb(edge), c1 = this.rgb(core);
    return this.paint('f' + core + edge, (sh, k, d, o) => {
      const t = sh.h[k];
      d[o] = c0[0] + (c1[0] - c0[0]) * t; d[o + 1] = c0[1] + (c1[1] - c0[1]) * t; d[o + 2] = c0[2] + (c1[2] - c0[2]) * t;
      d[o + 3] = Math.min(255, sh.a[k] * (0.35 + 0.9 * t) * 255);
    });
  },
};

// '?' '!' 등 머리 위 아이콘용 비트맵 글리프
const GLYPHS = {
  '!': ['.##.', '.##.', '.##.', '.##.', '.##.', '....', '.##.'],
  '?': ['.###.', '##.##', '...##', '..##.', '..##.', '.....', '..##.'],
};
function drawGlyph(ctx, ch, x, y, color, scale = 2, outline = '#120a10') {
  const rows = GLYPHS[ch];
  if (!rows) return;
  const w = rows[0].length;
  x = Math.round(x - (w * scale) / 2);
  y = Math.round(y);
  ctx.fillStyle = outline;
  for (let j = 0; j < rows.length; j++)
    for (let i = 0; i < w; i++)
      if (rows[j][i] === '#') ctx.fillRect(x + i * scale - 1, y + j * scale - 1, scale + 2, scale + 2);
  ctx.fillStyle = color;
  for (let j = 0; j < rows.length; j++)
    for (let i = 0; i < w; i++)
      if (rows[j][i] === '#') ctx.fillRect(x + i * scale, y + j * scale, scale, scale);
}
