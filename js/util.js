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
  overlap: (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y,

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

  makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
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
const PX = {
  rect(ctx, x, y, w, h, c) {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  },

  // 스캔라인 다각형 채우기
  poly(ctx, pts, c) {
    ctx.fillStyle = c;
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
    minY = Math.floor(minY); maxY = Math.ceil(maxY);
    const n = pts.length, xs = [];
    for (let y = minY; y < maxY; y++) {
      const sy = y + 0.5;
      xs.length = 0;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) {
          xs.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const x0 = Math.round(xs[k]), x1 = Math.round(xs[k + 1]);
        if (x1 > x0) ctx.fillRect(x0, y, x1 - x0, 1);
      }
    }
  },

  _circ: new Map(),
  circleSprite(r, c) {
    const key = r + '|' + c;
    let s = this._circ.get(key);
    if (!s) {
      const [cv, x] = U.makeCanvas(r * 2 + 1, r * 2 + 1);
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
    r = Math.round(r);
    if (r < 1) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); return; }
    ctx.drawImage(this.circleSprite(r, c), Math.round(x) - r, Math.round(y) - r);
  },

  // 브레젠험 선 (두께 w)
  line(ctx, x0, y0, x1, y1, c, w = 1) {
    ctx.fillStyle = c;
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    const o = Math.floor(w / 2);
    for (let guard = 0; guard < 2000; guard++) {
      ctx.fillRect(x0 - o, y0 - o, w, w);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  },

  // 픽셀 링 (충격파)
  ring(ctx, x, y, r, c, w = 2) {
    ctx.fillStyle = c;
    const n = Math.max(12, Math.floor(r * 1.6));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), w, w);
    }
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
