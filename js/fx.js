'use strict';
// 타격감·연출용 이펙트 (게임플레이 판정 없음)
//  - 김 · 먼지는 부드러운 연기 텍스처(SOFT), 불꽃은 가산 합성 불꽃 텍스처
//  - 베기: 붉은 빛 번짐 + 픽셀 초승달 + 속도선 + 날끝에서 튀는 불티
//  - 타격: 네 갈래 별빛 · 적을 가로지르는 베인 자국 · 집중선
//  - 화면 효과(충격파 굴절 · 색수차 · 타격 줌 · 임팩트 프레임)는 값만 들고 있고 js/post.js 셰이더가 그린다
const FIRE_COLS = ['#fff2b8', '#ffd25a', '#ff9a34', '#e0502a', '#a83020', '#4a2a36'];
// 불꽃 단계별 (가운데 색, 가장자리 색)
const FLAME_STAGES = [['#fffbe8', '#ffb040'], ['#ffe08a', '#ff6a20'], ['#ff9a40', '#c02818']];

class FX {
  constructor() { this.clear(); }
  clear() {
    this.p = []; this.slashes = []; this.rings = []; this.ghosts = [];
    this.popups = []; this.lights = []; this.stars = []; this.cuts = []; this.radials = []; this.flash = null;
    this.waves = []; this.aberr = 0; this.zoomKick = 0; this.impactT = 0;
  }

  add(o) {
    o.t = 0;
    this.p.push(o);
    if (this.p.length > 1600) this.p.splice(0, 300);
    return o;
  }

  sparks(x, y, n, dir, cols = ['#ffffff', '#ffd0b0', '#ff5a4a'], speed = 340, spread = 0.9) {
    const base = dir > 0 ? 0 : dir < 0 ? Math.PI : -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const a = base + U.rand(-spread, spread) - (dir !== 0 ? 0.25 : 0);
      const s = speed * U.rand(0.35, 1.15);
      this.add({ type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: U.rand(0.14, 0.34), c: U.pick(cols), g: 700, drag: 2.5 });
    }
  }
  burst(x, y, n, cols, speed = 300) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = speed * U.rand(0.3, 1);
      this.add({ type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, life: U.rand(0.2, 0.5), c: U.pick(cols), g: 500, drag: 2 });
    }
  }
  dust(x, y, n, dir = 0) {
    for (let i = 0; i < n; i++) {
      this.add({ type: 'steam', x: x + U.rand(-8, 8), y: y - U.rand(0, 3), vx: (dir || U.rand(-1, 1)) * U.rand(20, 90), vy: U.rand(-40, -10),
        life: U.rand(0.3, 0.55), r0: U.rand(2, 3), r1: U.rand(5, 8), c: '#8a6a74', a: 0.55, drag: 4 });
    }
  }
  steam(x, y, n, opts = {}) {
    for (let i = 0; i < n; i++) {
      const a = opts.ang !== undefined ? opts.ang + U.rand(-0.5, 0.5) : Math.random() * TAU;
      const s = U.rand(opts.smin || 20, opts.smax || 90);
      this.add({ type: 'steam', x: x + U.rand(-4, 4), y: y + U.rand(-4, 4), vx: Math.cos(a) * s, vy: Math.sin(a) * s - (opts.rise || 20),
        life: U.rand(opts.lmin || 0.4, opts.lmax || 0.8), r0: opts.r0 || 3, r1: opts.r1 || U.rand(8, 13), c: opts.c || '#e0d4e0', a: opts.a || 0.6, drag: opts.drag || 3 });
    }
  }
  embers(x, y, n, spread = 10) {
    for (let i = 0; i < n; i++) {
      this.add({ type: 'ember', x: x + U.rand(-spread, spread), y: y + U.rand(-spread, spread) * 0.5, vx: U.rand(-50, 50), vy: U.rand(-140, -30),
        life: U.rand(0.5, 1.3), c: U.pick(['#ffb040', '#ff7a2a', '#ffe08a']), g: -30, drag: 1.2 });
    }
  }
  flames(x, y, n, w = 10) {
    for (let i = 0; i < n; i++) {
      this.add({ type: 'fire', x: x + U.rand(-w, w), y: y + U.rand(-4, 4), vx: U.rand(-20, 20), vy: U.rand(-110, -50), life: U.rand(0.25, 0.5), r0: U.rand(3, 5), drag: 1 });
    }
  }
  debris(x, y, n, cols = ['#3a2430', '#7a5634', '#c09458', '#2a1a20']) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + U.rand(-1.2, 1.2), s = U.rand(120, 420);
      this.add({ type: 'pix', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: U.rand(0.6, 1.2), c: U.pick(cols), size: U.randi(2, 3), g: 1100, drag: 0.4, bounce: true });
    }
  }

  // 낫 베기 궤적 (초승달)
  slash(x, y, facing, step) {
    const S = {
      1: { cx: 22, cy: -58, R: 68, a0: -1.85, a1: 0.75, th: 19, dur: 0.18 },
      2: { cx: 26, cy: -54, R: 72, a0: 1.05, a1: -1.45, th: 19, dur: 0.18 },
      3: { cx: 30, cy: -60, R: 100, a0: -2.4, a1: 1.2, th: 32, dur: 0.26 },
    }[step];
    this.slashes.push({ x: x + facing * S.cx, y: y + S.cy, facing, step, ...S, t: 0 });
    this.light(x + facing * (S.cx + 30), y - 60, step === 3 ? 150 : 100, 'red', 0.2, 0.45);
  }
  ring(x, y, r0, r1, dur, c, w = 2) { this.rings.push({ x, y, r0, r1, dur, c, w, t: 0 }); }
  impact(x, y, size = 1) { this.hitStar(x, y, size, U.rand(-0.3, 0.3)); }
  // 타격 섬광: 네 갈래 별빛 (size 1 = 보통 · 1.4 = 3타 · 2.2 = 일격)
  hitStar(x, y, size = 1, rot = 0) { this.stars.push({ x, y, size, rot, t: 0, dur: 0.15 + 0.05 * size }); }
  // 베인 자국: 적을 가로지르는 가는 빛줄기가 순식간에 뻗었다가 얇아지며 사라진다
  cut(x, y, ang, len, w = 3, dur = 0.22, delay = 0) { this.cuts.push({ x, y, ang, len, w, delay, dur: dur + delay, t: 0 }); }
  // 집중선: 한 점으로 빨려 드는 가는 빛살 (3타 · 일격)
  speedLines(x, y, n = 14, r0 = 40, r1 = 240, dur = 0.24) {
    const rays = [];
    for (let i = 0; i < n; i++) rays.push([((i + Math.random() * 0.8) / n) * TAU, U.rand(0.55, 1), U.rand(1.2, 2.6)]);
    this.radials.push({ x, y, r0, r1, rays, dur, t: 0 });
  }
  // 잔상: SpriteAnimator.snapshot()으로 남긴 프레임 한 장 (대시·3타)
  ghost(frame, x, y, facing, a = 0.5, dur = 0.25) { this.ghosts.push({ frame, x, y, facing, a, dur, t: 0 }); }
  popup(text, x, y, color = '#fff0dc', size = 1) { this.popups.push({ text, x, y, color, size, t: 0, dur: 1.1 }); }
  light(x, y, r, glow, dur, a = 0.6) { this.lights.push({ x, y, r, glow, dur, a, t: 0 }); }
  screenFlash(color, dur, a = 0.5) { this.flash = { color, dur, a, t: 0 }; }

  // ── 화면 효과 (js/post.js 셰이더가 읽는다. 셰이더가 꺼져 있으면 아무 일도 없다)
  // 충격파 굴절: (x, y)에서 r1까지 번지는 고리. 셰이더는 한 번에 4개까지
  shock(x, y, r1, dur = 0.45, amp = 1, r0 = 6) {
    this.waves.push({ x, y, r0, r1, dur, amp, t: 0 });
    if (this.waves.length > 4) this.waves.shift();
  }
  // 색수차 맥동 · 타격 줌 (1 + zoom 배)
  pulse(aberr, zoom = 0) { this.aberr = Math.max(this.aberr, aberr); this.zoomKick = Math.max(this.zoomKick, zoom); }
  // 임팩트 프레임: 화면이 잠깐 흑 · 백 · 핏빛 세 색이 된다 (一擊)
  impactFrame(dur = 0.1) { this.impactT = Math.max(this.impactT, dur); }
  // 실제 시간으로 줄어든다 (히트스톱 중에도) — G.frame
  tickScreen(dt) {
    this.aberr *= Math.exp(-dt * 7);
    if (this.aberr < 1e-4) this.aberr = 0;
    this.zoomKick *= Math.exp(-dt * 9);
    if (this.zoomKick < 1e-4) this.zoomKick = 0;
    this.impactT = Math.max(0, this.impactT - dt);
  }

  update(dt, level) {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i];
      q.t += dt;
      if (q.t >= q.life) { this.p.splice(i, 1); continue; }
      const k = Math.exp(-(q.drag || 0) * dt);
      q.vx *= k; q.vy *= k;
      q.vy += (q.g || 0) * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.bounce && q.vy > 0) {   // 세로로 긴 맵: 떨어지는 파편은 아래 층 마루 · 발판에 튄다
        const fy = level.tall ? level.surfaceBelow(q.x, q.y - q.vy * dt - 2).y : level.groundY;
        if (q.y > fy) { q.y = fy; q.vy *= -0.35; q.vx *= 0.6; }
      }
    }
    // 베기 날끝에서 불티가 궤적을 따라 튄다
    for (const s of this.slashes) {
      const u = s.t / s.dur;
      if (u > 0.5) continue;
      const head = U.lerp(s.a0, s.a1, U.easeOutCubic(Math.min(1, u / 0.45))), dir = Math.sign(s.a1 - s.a0);
      const tx = -s.facing * Math.sin(head) * dir, ty = Math.cos(head) * dir;
      for (let i = 0; i < (s.step === 3 ? 3 : 2); i++) {
        const r = s.R + U.rand(-0.3, 0.6) * s.th, sp = U.rand(90, 280);
        this.add({ type: 'spark', x: s.x + s.facing * Math.cos(head) * r, y: s.y + Math.sin(head) * r,
          vx: tx * sp + U.rand(-30, 30), vy: ty * sp + U.rand(-30, 30), life: U.rand(0.1, 0.26), c: U.pick(['#ffffff', '#ffd0c0', '#ff6a5a']), g: 160, drag: 4 });
      }
    }
    const tick = (arr) => { for (let i = arr.length - 1; i >= 0; i--) { arr[i].t += dt; if (arr[i].t >= arr[i].dur) arr.splice(i, 1); } };
    tick(this.slashes); tick(this.rings); tick(this.ghosts); tick(this.popups); tick(this.lights);
    tick(this.stars); tick(this.cuts); tick(this.radials); tick(this.waves);
    if (this.flash) { this.flash.t += dt; if (this.flash.t >= this.flash.dur) this.flash = null; }
  }

  renderGhosts(ctx) {
    for (const g of this.ghosts) {
      ctx.globalAlpha = g.a * (1 - g.t / g.dur);
      SpriteAnimator.blit(ctx, g.frame, g.x, g.y, g.facing, PLAYER_SCALE, 0);
    }
    ctx.globalAlpha = 1;
  }

  render(ctx) {
    // 김 · 먼지: 부드러운 연기 텍스처 (커지며 옅어진다)
    ctx.imageSmoothingEnabled = true;
    for (const q of this.p) {
      if (q.type !== 'steam') continue;
      const u = q.t / q.life;
      const r = U.lerp(q.r0, q.r1, U.easeOutCubic(u)), size = r * 2.4;
      ctx.globalAlpha = q.a * Math.min(1, q.t / 0.05) * Math.pow(1 - u, 1.3) * 1.15;
      const set = SOFT.tinted(q.c), tex = set[(q.v === undefined ? (q.v = (Math.random() * 8) | 0) : q.v)];
      ctx.drawImage(tex, q.x - size / 2, q.y - size / 2, size, size);
    }
    ctx.imageSmoothingEnabled = false;
    for (const q of this.p) {
      const u = q.t / q.life;
      if (q.type === 'spark') {
        ctx.globalAlpha = 1 - u * u;
        PX.line(ctx, q.x, q.y, q.x - q.vx * 0.025, q.y - q.vy * 0.025, q.c, 1);
      } else if (q.type === 'pix') {
        ctx.globalAlpha = 1 - u * u;
        PX.rect(ctx, q.x, q.y, q.size, q.size, q.c);
      } else if (q.type === 'ember') {
        ctx.globalAlpha = (1 - u) * (Math.sin(q.t * 30 + q.x) > -0.3 ? 1 : 0.3);
        PX.rect(ctx, q.x, q.y, 2, 2, q.c);
      } else if (q.type === 'petal') {
        // 맵 연출: 흩날리는 꽃잎 (좌우로 흔들리며 뒤집힌다)
        ctx.globalAlpha = Math.min(1, q.t * 2, (1 - u) * 4);
        const flat = Math.sin(q.t * q.f * 1.7 + q.ph) > 0;
        PX.rect(ctx, q.x + Math.sin(q.t * q.f + q.ph) * q.amp, q.y, flat ? 2 : 1, flat ? 1 : 2, q.c);
      } else if (q.type === 'mote') {
        // 맵 연출: 빛줄기 속 먼지
        ctx.globalAlpha = Math.min(1, q.t, (1 - u) * 2) * (0.3 + 0.3 * Math.sin(q.t * q.f + q.ph));
        PX.rect(ctx, q.x, q.y, 1, 1, q.c);
      }
    }
    // 불꽃 (가산): 뜨거운 노랑 → 주황 → 붉은 끝
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    for (const q of this.p) {
      if (q.type !== 'fire') continue;
      const u = q.t / q.life, st = FLAME_STAGES[Math.min(2, Math.floor(u * 3))];
      const size = q.r0 * (1.2 - u * 0.6) * 3.4;
      ctx.globalAlpha = Math.min(1, 1.4 * (1 - u));
      const tex = SOFT.fire(st[0], st[1])[(q.v === undefined ? (q.v = (Math.random() * 8) | 0) : q.v)];
      ctx.drawImage(tex, q.x - size / 2, q.y - size * 0.62, size, size * 1.2);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    for (const s of this.slashes) this.drawSlash(ctx, s);

    for (const r of this.rings) {
      const u = r.t / r.dur;
      ctx.globalAlpha = 1 - u;
      PX.ring(ctx, r.x, r.y, U.lerp(r.r0, r.r1, U.easeOutCubic(u)), r.c, r.w);
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of this.radials) this.drawRadials(ctx, r);
    for (const c of this.cuts) this.drawCut(ctx, c);
    for (const s of this.stars) this.drawStar(ctx, s);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  drawSlash(ctx, s) {
    const u = s.t / s.dur;
    const head = U.easeOutCubic(Math.min(1, u / 0.45));
    const tail = Math.max(0, (u - 0.25) / 0.75);
    const h = U.lerp(s.a0, s.a1, head), t0 = U.lerp(s.a0, s.a1, U.easeOutCubic(tail));
    if (Math.abs(h - t0) < 0.02) return;
    const big = s.step === 3, fade = 1 - tail * 0.85, ccw = h < t0;
    // 1) 붉은 빛 번짐 · 속도선 (가산, 부드러운 호)
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(s.facing, 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const arc = (r, a, w, col, al) => {
      ctx.globalAlpha = al; ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); ctx.arc(0, 0, r, a, h, ccw); ctx.stroke();
    };
    arc(s.R, t0, s.th * 2.6, '#8a0c22', 0.22 * fade);
    arc(s.R, t0, s.th * 1.4, '#e02828', 0.2 * fade);
    arc(s.R + s.th * 0.95, U.lerp(t0, h, 0.3), 1.6, '#ffe4dc', 0.85 * fade);
    arc(s.R - s.th * 0.8, U.lerp(t0, h, 0.45), 1.2, '#ffb0a0', 0.65 * fade);
    arc(s.R + s.th * 1.7, U.lerp(t0, h, 0.6), 1, '#ff9a8a', 0.45 * fade);
    if (big) {
      arc(s.R * 1.16, U.lerp(t0, h, 0.2), s.th * 0.5, '#ff6a5a', 0.4 * fade);
      arc(s.R * 1.16, U.lerp(t0, h, 0.35), 1.4, '#fff0e8', 0.7 * fade);
    }
    ctx.restore();
    // 2) 픽셀 초승달 (또렷한 날)
    const N = 18;
    const layer = (thMul, col, offR) => {
      const outer = [], inner = [];
      for (let i = 0; i <= N; i++) {
        const k = i / N, a = U.lerp(t0, h, k);
        const th = s.th * thMul * Math.pow(Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.12)), 0.8) * (0.35 + 0.65 * k) * (1 - tail * 0.6);
        const ro = s.R + offR + th * 0.5, ri = s.R + offR - th * 0.5;
        outer.push([s.x + s.facing * Math.cos(a) * ro, s.y + Math.sin(a) * ro]);
        inner.push([s.x + s.facing * Math.cos(a) * ri, s.y + Math.sin(a) * ri]);
      }
      PX.poly(ctx, outer.concat(inner.reverse()), col);
    };
    layer(1, '#b81e36', 0);
    layer(0.6, '#ff6a5a', 2);
    layer(0.25, '#fff0e6', 4);
    // 3) 날끝 섬광
    if (u < 0.5) {
      const hx = s.x + s.facing * Math.cos(h) * (s.R + 3), hy = s.y + Math.sin(h) * (s.R + 3), r = (big ? 24 : 16) * (1 - u);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.7 * (1 - u * 2);
      ctx.drawImage(ASSETS.glow.white, hx - r, hy - r, r * 2, r * 2);
      ctx.restore();
    }
  }

  drawStar(ctx, s) {
    const u = s.t / s.dur;
    const pop = u < 0.2 ? U.easeOutCubic(u / 0.2) : 1 - U.easeOutCubic((u - 0.2) / 0.8) * 0.9;
    const L = (22 + 16 * s.size) * pop, W = (2.2 + 1.6 * s.size) * pop;
    if (L < 1) return;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.globalAlpha = 0.38 * (1 - u);
    ctx.drawImage(ASSETS.glow.red, -L * 0.8, -L * 0.8, L * 1.6, L * 1.6);
    ctx.globalAlpha = 0.7 * (1 - u);
    ctx.drawImage(ASSETS.glow.white, -L * 0.28, -L * 0.28, L * 0.56, L * 0.56);
    const spike = (len, w, col) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(0, -w); ctx.lineTo(len, 0); ctx.lineTo(0, w); ctx.closePath(); ctx.fill();
    };
    ctx.globalAlpha = 1 - u * 0.6;
    spike(L * 1.05, W * 1.9, '#ff4a3a');
    spike(L, W * 0.8, '#ffffff');
    ctx.rotate(Math.PI / 2);
    spike(L * 0.62, W * 1.6, '#ff4a3a');
    spike(L * 0.58, W * 0.7, '#ffffff');
    ctx.rotate(Math.PI / 4);
    spike(L * 0.32, W * 0.6, '#ffd8c8');
    ctx.rotate(Math.PI / 2);
    spike(L * 0.32, W * 0.6, '#ffd8c8');
    ctx.restore();
  }

  drawCut(ctx, c) {
    if (c.t < c.delay) return;
    const u = (c.t - c.delay) / (c.dur - c.delay);
    const grow = U.easeOutCubic(Math.min(1, u * 3.5)), thin = 1 - U.easeOutCubic(u);
    const L = (c.len / 2) * (0.2 + 0.8 * grow), w = c.w * thin;
    if (w < 0.15) return;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.ang);
    const blade = (len, ww, col, a) => {
      ctx.globalAlpha = a; ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -ww, len, 0); ctx.quadraticCurveTo(0, ww, -len, 0); ctx.fill();
    };
    blade(L * 1.05, w * 3.4, '#b01428', 0.5);
    blade(L, w * 1.7, '#ff5a4a', 0.85);
    blade(L * 0.95, w * 0.75, '#ffffff', 1);
    ctx.restore();
  }

  drawRadials(ctx, r) {
    const u = r.t / r.dur, e = U.easeOutCubic(u);
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.fillStyle = '#fff4ec';
    for (const [a, k, w] of r.rays) {
      const outer = U.lerp(r.r1, r.r0 * 1.6, e) * (0.75 + 0.25 * k), inner = outer - (r.r1 - r.r0) * 0.55 * k * (1 - u * 0.6);
      if (inner < r.r0) continue;
      ctx.globalAlpha = 0.75 * (1 - u) * k;
      const ca = Math.cos(a), sa = Math.sin(a), nx = -sa * w, ny = ca * w;
      ctx.beginPath();
      ctx.moveTo(ca * inner, sa * inner);
      ctx.lineTo(ca * outer + nx, sa * outer + ny);
      ctx.lineTo(ca * outer - nx, sa * outer - ny);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  renderLights(ctx) {
    for (const l of this.lights) {
      ctx.globalAlpha = l.a * (1 - l.t / l.dur);
      ctx.drawImage(ASSETS.glow[l.glow], l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
    }
    for (const q of this.p) {
      const u = q.t / q.life;
      if (q.type === 'fire') {
        ctx.globalAlpha = 0.3 * (1 - u);
        ctx.drawImage(ASSETS.glow.orange, q.x - 16, q.y - 16, 32, 32);
      } else if (q.type === 'spark') {
        ctx.globalAlpha = 0.35 * (1 - u);
        const g = q.c === '#ffffff' ? 'white' : parseInt(q.c.slice(3, 5), 16) > 0x90 ? 'orange' : 'red';   // 노란 불티는 주황, 붉은 불티는 붉게
        ctx.drawImage(ASSETS.glow[g], q.x - 7, q.y - 7, 14, 14);
      } else if (q.type === 'ember') {
        ctx.globalAlpha = 0.28 * (1 - u);
        ctx.drawImage(ASSETS.glow.orange, q.x - 6, q.y - 6, 12, 12);
      }
    }
    ctx.globalAlpha = 1;
  }

  renderFlash(ctx) {
    if (!this.flash) return;
    const f = this.flash;
    ctx.globalAlpha = f.a * (1 - f.t / f.dur);
    ctx.fillStyle = f.color;
    ctx.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);
    ctx.globalAlpha = 1;
  }
}
