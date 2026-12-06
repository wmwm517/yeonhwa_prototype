'use strict';
// ─────────────────────────────────────────────────────────────
// 연막 (C-10~C-13)
//  - 퍼프(원) 여러 개가 모여 구름 영역이 된다. 지속 CFG.SMOKE_LIFE초
//  - contains(): 구름 안인지 (적 혼란 / 플레이어 은신)
//  - blocks():   시선이 구름을 지나는지 (구름 너머 감지 차단)
//  - 가연성: 횃불에 닿으면 불이 붙고 이웃 퍼프로 번진다
// ─────────────────────────────────────────────────────────────
const SMOKE_COLS = {
  rim: '#4a3452', shadow: '#6e5272', body: '#a6879f', light: '#d6bfcc',
  freshBody: '#d2c3cf', freshLight: '#f0e6ec',
};
const BURN_DUR = 0.6;

class Smoke {
  constructor() {
    this.p = [];
    [this.layer, this.lctx] = U.makeCanvas(CFG.VIEW_W / 2, CFG.VIEW_H / 2);
    [this.fireLayer, this.fctx] = U.makeCanvas(CFG.VIEW_W / 2, CFG.VIEW_H / 2);
  }
  clear() { this.p.length = 0; }

  emit(x, y, ang, speed, src) {
    const a = ang + U.rand(-0.2, 0.2), s = speed * U.rand(0.5, 1.2);
    this.p.push({
      x, y,
      vx: Math.cos(a) * s + (src ? src.vx * 0.3 : 0),
      vy: Math.sin(a) * s + (src ? src.vy * 0.15 : 0),
      dvx: U.rand(-18, 18), dvy: U.rand(-10, 4),   // 천천히 번지는 확산
      r: U.rand(3, 5), tr: U.rand(14, 32),
      age: 0, life: CFG.SMOKE_LIFE + U.rand(-0.25, 0.25),
      seed: Math.random() * 100, burn: -1, spread: false,
    });
    if (this.p.length > 560) {
      const i = this.p.findIndex((q) => q.burn < 0);
      this.p.splice(i < 0 ? 0 : i, 1);
    }
  }

  radius(q) {
    const tail = q.life - q.age;
    return q.r * (tail < 0.9 ? Math.max(0, tail / 0.9) : 1);
  }

  update(dt, level, fx) {
    const gy = level.groundY;
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i];
      q.age += dt;
      if (q.burn >= 0) {
        q.burn += dt;
        q.r += dt * 30;
        q.vy -= 90 * dt;
        q.vx *= Math.exp(-3 * dt);
        q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.burn > BURN_DUR) {
          if (Math.random() < 0.5) fx.embers(q.x, q.y, 2, q.r * 0.5);
          fx.steam(q.x, q.y - 6, 1, { c: '#3a2a36', a: 0.5, r0: q.r * 0.4, r1: q.r * 0.8, rise: 40, lmin: 0.5, lmax: 0.9 });
          this.p.splice(i, 1);
        }
        continue;
      }
      if (q.age >= q.life) { this.p.splice(i, 1); continue; }
      const k = Math.exp(-CFG.SMOKE_DRAG * dt);
      q.vx *= k; q.vy *= k;
      q.vy -= 9 * dt;
      const spread = Math.min(1, q.age * 1.5);
      q.x += (q.vx + q.dvx * spread + Math.sin(q.seed + q.age * 1.3) * 6) * dt;
      q.y += (q.vy + q.dvy * spread + Math.cos(q.seed * 1.7 + q.age) * 3) * dt;
      q.r += (q.tr * (1 + 0.3 * (q.age / q.life)) - q.r) * Math.min(1, dt * 2.6);
      const floor = gy - q.r * 0.45;
      if (q.y > floor) { q.y = floor; if (q.vy > 0) q.vy *= -0.2; }
      if (q.x < level.minX) q.x = level.minX;
      if (q.x > level.maxX) q.x = level.maxX;
    }
    // 불 번짐 (가연성 증기)
    for (const q of this.p) {
      if (q.burn < 0.045 || q.spread) continue;
      q.spread = true;
      for (const o of this.p) {
        if (o.burn >= 0 || o.age < 0.25) continue;
        const rr = (q.r + this.radius(o)) * 0.8;
        const dx = o.x - q.x, dy = o.y - q.y;
        if (dx * dx + dy * dy < rr * rr) { o.burn = 0; o.vx += dx * 0.6; o.vy += dy * 0.6; }
      }
    }
  }

  // 구름 안인가? (방금 뿜어진 분사 줄기는 제외)
  contains(x, y, minAge = 0.15) {
    for (const q of this.p) {
      if (q.burn >= 0 || q.age < minAge) continue;
      const r = this.radius(q) * 0.85, dx = x - q.x, dy = y - q.y;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }
  blocks(x1, y1, x2, y2) {
    for (const q of this.p) {
      if (q.burn >= 0 || q.age < 0.15) continue;
      if (U.segCircle(x1, y1, x2, y2, q.x, q.y, this.radius(q) * 0.7)) return true;
    }
    return false;
  }
  touching(x, y, rad) {
    for (const q of this.p) {
      if (q.burn >= 0 || q.age < 0.04) continue;
      const r = this.radius(q) * 0.75 + rad, dx = x - q.x, dy = y - q.y;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }
  igniteNear(x, y, rad) {
    let n = 0;
    for (const q of this.p) {
      if (q.burn >= 0) continue;
      const r = this.radius(q) + rad, dx = x - q.x, dy = y - q.y;
      if (dx * dx + dy * dy < r * r) { q.burn = 0; n++; }
    }
    return n;
  }
  *burning() { for (const q of this.p) if (q.burn >= 0 && q.burn < BURN_DUR * 0.7) yield q; }
  get count() { return this.p.length; }

  // ox, oy: 월드 → 화면 오프셋. focus: 연기를 걷어낼 플레이어
  render(ctx, ox, oy, focus) {
    const L = this.lctx, W = this.layer.width, H = this.layer.height;
    L.clearRect(0, 0, W, H);
    const vis = [];
    for (const q of this.p) {
      if (q.burn >= 0) continue;
      const r = this.radius(q) * 0.5;
      if (r < 0.6) continue;
      const x = (q.x - ox) * 0.5, y = (q.y - oy) * 0.5;
      if (x < -r - 4 || x > W + r + 4 || y < -r - 4 || y > H + r + 4) continue;
      vis.push([x, y, r, q.age < 0.35]);
    }
    if (!vis.length) return;
    // 외곽선 → 그림자 → (퍼프별) 몸통+하이라이트: 뭉게뭉게한 덩어리가 보이도록
    for (const [x, y, r] of vis) PX.circle(L, x + r * 0.08, y + r * 0.22, r + 1, SMOKE_COLS.rim);
    for (const [x, y, r] of vis) PX.circle(L, x + r * 0.08, y + r * 0.22, r, SMOKE_COLS.shadow);
    for (const [x, y, r, fresh] of vis) {
      PX.circle(L, x, y, r * 0.94, fresh ? SMOKE_COLS.freshBody : SMOKE_COLS.body);
      PX.circle(L, x - r * 0.26, y - r * 0.34, r * 0.5, fresh ? SMOKE_COLS.freshLight : SMOKE_COLS.light);
    }
    // 가독성 규칙: 플레이어 주변은 걷어낸다 (기획 피드백 #4)
    if (focus) {
      const fx = (focus.x - ox) * 0.5, fy = (focus.y - 58 - oy) * 0.5, fr = CFG.PLAYER_SMOKE_CLEAR;
      L.globalCompositeOperation = 'destination-out';
      const g = L.createRadialGradient(fx, fy, fr * 0.35, fx, fy, fr);
      g.addColorStop(0, 'rgba(0,0,0,0.78)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      L.fillStyle = g;
      L.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
      L.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 0.86;
    ctx.drawImage(this.layer, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
    ctx.globalAlpha = 1;
  }

  renderFire(ctx, ox, oy) {
    const F = this.fctx, W = this.fireLayer.width, H = this.fireLayer.height;
    let any = false;
    F.clearRect(0, 0, W, H);
    for (const q of this.p) {
      if (q.burn < 0) continue;
      any = true;
      const u = q.burn / BURN_DUR;
      const r = q.r * 0.5 * (u < 0.2 ? 0.7 + u * 1.5 : 1 - (u - 0.2) * 0.5);
      const x = (q.x - ox) * 0.5, y = (q.y - oy) * 0.5;
      if (u < 0.75) {
        PX.circle(F, x, y, r, u < 0.5 ? '#d8482a' : '#8a2a2a');
        PX.circle(F, x, y - r * 0.15, r * 0.72, u < 0.45 ? '#ff9a34' : '#c8502a');
        if (u < 0.5) PX.circle(F, x, y - r * 0.25, r * 0.42, '#ffd25a');
        if (u < 0.22) PX.circle(F, x, y - r * 0.3, r * 0.2, '#fff4c8');
      } else {
        PX.circle(F, x, y, r, '#3a2632');
        PX.circle(F, x - r * 0.2, y - r * 0.25, r * 0.55, '#56384a');
      }
    }
    if (any) ctx.drawImage(this.fireLayer, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
  }

  renderFireLights(ctx) {
    for (const q of this.p) {
      if (q.burn < 0 || q.burn > BURN_DUR * 0.7) continue;
      const a = 1 - q.burn / (BURN_DUR * 0.7);
      ctx.globalAlpha = 0.32 * a;
      const R = q.r * 2.6;
      ctx.drawImage(ASSETS.glow.orange, q.x - R, q.y - R, R * 2, R * 2);
    }
    ctx.globalAlpha = 1;
  }
}
