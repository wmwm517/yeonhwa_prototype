'use strict';
// 타격감·연출용 이펙트 (게임플레이 판정 없음)
const FIRE_COLS = ['#fff2b8', '#ffd25a', '#ff9a34', '#e0502a', '#a83020', '#4a2a36'];

class FX {
  constructor() { this.clear(); }
  clear() {
    this.p = []; this.slashes = []; this.rings = []; this.ghosts = [];
    this.popups = []; this.lights = []; this.impacts = []; this.flash = null;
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

  // 낫 베기 궤적 (초승달 다각형)
  slash(x, y, facing, step) {
    const S = {
      1: { cx: 22, cy: -58, R: 68, a0: -1.85, a1: 0.75, th: 19, dur: 0.18 },
      2: { cx: 26, cy: -54, R: 72, a0: 1.05, a1: -1.45, th: 19, dur: 0.18 },
      3: { cx: 30, cy: -60, R: 100, a0: -2.4, a1: 1.2, th: 32, dur: 0.26 },
    }[step];
    this.slashes.push({ x: x + facing * S.cx, y: y + S.cy, facing, ...S, t: 0 });
    this.light(x + facing * (S.cx + 30), y - 60, step === 3 ? 140 : 90, 'red', 0.16, 0.5);
  }
  ring(x, y, r0, r1, dur, c, w = 2) { this.rings.push({ x, y, r0, r1, dur, c, w, t: 0 }); }
  impact(x, y, size = 1) { this.impacts.push({ x, y, size, t: 0, dur: 0.09 }); }
  // 잔상: SpriteAnimator.snapshot()으로 남긴 프레임 한 장 (대시·3타)
  ghost(frame, x, y, facing, a = 0.5, dur = 0.25) { this.ghosts.push({ frame, x, y, facing, a, dur, t: 0 }); }
  popup(text, x, y, color = '#fff0dc', size = 1) { this.popups.push({ text, x, y, color, size, t: 0, dur: 1.1 }); }
  light(x, y, r, glow, dur, a = 0.6) { this.lights.push({ x, y, r, glow, dur, a, t: 0 }); }
  screenFlash(color, dur, a = 0.5) { this.flash = { color, dur, a, t: 0 }; }

  update(dt, level) {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i];
      q.t += dt;
      if (q.t >= q.life) { this.p.splice(i, 1); continue; }
      const k = Math.exp(-(q.drag || 0) * dt);
      q.vx *= k; q.vy *= k;
      q.vy += (q.g || 0) * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.bounce && q.y > level.groundY) { q.y = level.groundY; q.vy *= -0.35; q.vx *= 0.6; }
    }
    const tick = (arr) => { for (let i = arr.length - 1; i >= 0; i--) { arr[i].t += dt; if (arr[i].t >= arr[i].dur) arr.splice(i, 1); } };
    tick(this.slashes); tick(this.rings); tick(this.ghosts); tick(this.popups); tick(this.lights); tick(this.impacts);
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
      } else if (q.type === 'steam') {
        ctx.globalAlpha = q.a * (1 - u);
        PX.circle(ctx, q.x, q.y, U.lerp(q.r0, q.r1, U.easeOutCubic(u)), q.c);
      } else if (q.type === 'fire') {
        ctx.globalAlpha = 1;
        const ci = Math.min(FIRE_COLS.length - 1, Math.floor(u * FIRE_COLS.length));
        PX.circle(ctx, q.x, q.y, q.r0 * (1 - u * 0.7), FIRE_COLS[ci]);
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
    ctx.globalAlpha = 1;

    for (const s of this.slashes) this.drawSlash(ctx, s);

    for (const r of this.rings) {
      const u = r.t / r.dur;
      ctx.globalAlpha = 1 - u;
      PX.ring(ctx, r.x, r.y, U.lerp(r.r0, r.r1, U.easeOutCubic(u)), r.c, r.w);
    }
    ctx.globalAlpha = 1;

    for (const m of this.impacts) {
      const L = Math.round((14 + 10 * m.size) * (1 - m.t / m.dur * 0.4));
      PX.rect(ctx, m.x - L, m.y - 1, L * 2, 3, '#ffffff');
      PX.rect(ctx, m.x - 1, m.y - L * 0.7, 3, L * 1.4, '#ffffff');
      PX.rect(ctx, m.x - L * 0.5, m.y - L * 0.5, 2, 2, '#ffd0c0');
      PX.rect(ctx, m.x + L * 0.5, m.y + L * 0.5, 2, 2, '#ffd0c0');
    }
  }

  drawSlash(ctx, s) {
    const u = s.t / s.dur;
    const head = U.easeOutCubic(Math.min(1, u / 0.45));
    const tail = Math.max(0, (u - 0.25) / 0.75);
    const h = U.lerp(s.a0, s.a1, head), t0 = U.lerp(s.a0, s.a1, U.easeOutCubic(tail));
    if (Math.abs(h - t0) < 0.02) return;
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
  }

  renderLights(ctx) {
    for (const l of this.lights) {
      ctx.globalAlpha = l.a * (1 - l.t / l.dur);
      ctx.drawImage(ASSETS.glow[l.glow], l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
    }
    for (const q of this.p) {
      if (q.type === 'fire') {
        ctx.globalAlpha = 0.25 * (1 - q.t / q.life);
        ctx.drawImage(ASSETS.glow.orange, q.x - 14, q.y - 14, 28, 28);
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
