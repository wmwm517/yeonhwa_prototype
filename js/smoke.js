'use strict';
// ─────────────────────────────────────────────────────────────
// 연막 (C-10~C-13)
//  - 퍼프(원) 여러 개가 모여 구름 영역이 된다. 지속 CFG.SMOKE_LIFE초
//  - contains(): 구름 안인지 (적 혼란 / 플레이어 은신)
//  - blocks():   시선이 구름을 지나는지 (구름 너머 감지 차단)
//  - 가연성: 횃불에 닿으면 불이 붙고 이웃 퍼프로 번진다
// ─────────────────────────────────────────────────────────────
// 연기 색: 그늘 · 몸통 · 빛 (SOFT.puffs). 위 · 왼쪽이 밝고 아래가 어둡다
const SMOKE_COLS = {
  body: ['#3e2e48', '#7e6882', '#c4b0c0'],     // 머문 연기 (보랏빛 잿빛)
  fresh: ['#8a788e', '#c8b9c6', '#efe6ec'],    // 갓 뿜은 김 (희다)
  under: ['#24182a', '#3a2a42', '#50405a'],    // 덩어리 아래 그늘 (부피감)
  soot: ['#160e14', '#2a1c24', '#46323e'],     // 타고 남은 그을음
};
const BURN_DUR = 0.6;

class Smoke {
  constructor() {
    this.p = [];
    [this.layer, this.lctx] = U.makeCanvas(CFG.VIEW_W / 2, CFG.VIEW_H / 2);
    [this.fireLayer, this.fctx] = U.makeCanvas(CFG.VIEW_W / 2, CFG.VIEW_H / 2);
    [this.sootLayer, this.sctx] = U.makeCanvas(CFG.VIEW_W / 2, CFG.VIEW_H / 2);
    for (const x of [this.lctx, this.fctx, this.sctx]) x.imageSmoothingEnabled = true;
    const C = SMOKE_COLS;
    this.tex = { body: SOFT.puffs(...C.body), fresh: SOFT.puffs(...C.fresh), under: SOFT.puffs(...C.under), soot: SOFT.puffs(...C.soot) };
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
      v: (Math.random() * 8) | 0, rot: Math.random() * TAU, spin: U.rand(-0.7, 0.7),   // 그리기: 텍스처 · 회전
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
      const spread = Math.min(1, q.age * 1.5), px = q.x;
      q.x += (q.vx + q.dvx * spread + Math.sin(q.seed + q.age * 1.3) * 6) * dt;
      if (level.zoneGates.length) { const cx = level.clampGate(px, q.x); if (cx !== q.x) { q.x = cx; q.vx *= -0.2; q.dvx = 0; } }   // 닫힌 관문 너머로 번지지 않는다
      q.y += (q.vy + q.dvy * spread + Math.cos(q.seed * 1.7 + q.age) * 3) * dt;
      q.r += (q.tr * (1 + 0.3 * (q.age / q.life)) - q.r) * Math.min(1, dt * 2.6);
      // 바닥: 세로로 긴 맵에서는 알갱이 아래 가장 가까운 층 마루 · 발판 (화면 높이 맵은 맨 아래 바닥)
      const floor = (level.tall ? level.surfaceBelow(q.x, q.y + q.r * 0.45 - 8).y : gy) - q.r * 0.45;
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

  // ox, oy: 월드 → 화면 오프셋. focus: 연기를 걷어낼 플레이어. lights: 연기를 물들이는 빛 [{ x, y, r, glow, a }] (월드 좌표)
  // 반해상도 층에 부드러운 연기 덩어리를 겹겹이 그린다: 아래쪽 그늘 → 몸통 → 갓 뿜은 흰 김. 빠르게 나가는 김은
  // 진행 방향으로 늘어나고, 덩어리마다 천천히 돌며 커지고, 끝에는 줄어들지 않고 흩어지며 옅어진다.
  // 횃불 · 불 · 대통 불씨 곁의 연기는 그 빛으로 주황빛이 돈다 (빛 산란)
  render(ctx, ox, oy, focus, lights) {
    const L = this.lctx, W = this.layer.width, H = this.layer.height, S = 0.5;
    L.setTransform(1, 0, 0, 1, 0, 0);
    L.clearRect(0, 0, W, H);
    const vis = [];
    for (const q of this.p) {
      if (q.burn >= 0) continue;
      const fade = Math.min(1, q.age / 0.05) * Math.pow(U.clamp((q.life - q.age) / 1.4, 0, 1), 1.3);
      if (fade < 0.01) continue;
      const rv = q.r * (1 + 0.4 * U.clamp(q.age / q.life, 0, 1)) * S * 1.1, size = rv * 2.4;
      const x = (q.x - ox) * S, y = (q.y - oy) * S;
      if (x < -size || x > W + size || y < -size || y > H + size) continue;
      const sp = Math.hypot(q.vx, q.vy);
      vis.push([q, x, y, size, fade, 1 + Math.min(0.9, sp / 220), Math.atan2(q.vy, q.vx)]);
    }
    if (!vis.length) return;
    const T = this.tex;
    // 회전 (덩어리 자체) 뒤 진행 방향으로 늘이기: M = R(진행) · 늘이기 · R(회전 − 진행)
    const draw = (tex, x, y, size, rot, st, va) => {
      const k = 1 / Math.sqrt(st), b = rot - va;
      const ca = Math.cos(va), sa = Math.sin(va), cb = Math.cos(b), sb = Math.sin(b);
      L.setTransform(ca * st * cb - sa * k * sb, sa * st * cb + ca * k * sb, -ca * st * sb - sa * k * cb, -sa * st * sb + ca * k * cb, x, y);
      L.drawImage(tex, -size / 2, -size / 2, size, size);
    };
    for (const [q, x, y, size, fade, st, va] of vis) {
      L.globalAlpha = fade * 0.55;
      draw(T.under[q.v], x + size * 0.05, y + size * 0.16, size * 1.06, q.rot + q.age * q.spin, st, va);
    }
    for (const [q, x, y, size, fade, st, va] of vis) {
      const rot = q.rot + q.age * q.spin;
      L.globalAlpha = fade * 0.6;
      draw(T.body[q.v], x, y, size, rot, st, va);
      if (q.age < 0.6) {
        L.globalAlpha = fade * 0.6 * (1 - q.age / 0.6);
        draw(T.fresh[q.v], x, y, size * 0.92, rot, st, va);
      }
    }
    L.setTransform(1, 0, 0, 1, 0, 0);
    // 빛 산란: 연기가 있는 곳에만 빛을 얹는다
    if (lights && lights.length) {
      L.globalCompositeOperation = 'source-atop';
      for (const l of lights) {
        const x = (l.x - ox) * S, y = (l.y - oy) * S, r = l.r * S;
        if (x < -r || x > W + r || y < -r || y > H + r) continue;
        L.globalAlpha = l.a;
        L.drawImage(ASSETS.glow[l.glow], x - r, y - r, r * 2, r * 2);
      }
      L.globalCompositeOperation = 'source-over';
    }
    L.globalAlpha = 1;
    // 가독성 규칙: 플레이어 주변은 걷어낸다 (기획 피드백 #4)
    if (focus) {
      const fx = (focus.x - ox) * S, fy = (focus.y - 58 - oy) * S, fr = CFG.PLAYER_SMOKE_CLEAR;
      L.globalCompositeOperation = 'destination-out';
      const g = L.createRadialGradient(fx, fy, fr * 0.35, fx, fy, fr);
      g.addColorStop(0, 'rgba(0,0,0,0.78)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      L.fillStyle = g;
      L.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
      L.globalCompositeOperation = 'source-over';
    }
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.95;
    ctx.drawImage(this.layer, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
    ctx.restore();
  }

  // 불붙은 연기: 그을음(보통 합성) 위로 불꽃(가산 합성). 처음엔 희게 타오르다 주황 · 붉은빛으로 식고 검은 그을음만 남는다
  renderFire(ctx, ox, oy) {
    const F = this.fctx, Sd = this.sctx, W = this.fireLayer.width, H = this.fireLayer.height, S = 0.5;
    let any = false;
    for (const q of this.p) if (q.burn >= 0) { any = true; break; }
    if (!any) return;
    F.clearRect(0, 0, W, H);
    Sd.clearRect(0, 0, W, H);
    F.globalCompositeOperation = 'lighter';
    for (const q of this.p) {
      if (q.burn < 0) continue;
      const u = q.burn / BURN_DUR, x = (q.x - ox) * S, y = (q.y - oy) * S;
      if (u > 0.4) {
        const size = q.r * S * 2.9;
        Sd.globalAlpha = Math.min(1, (u - 0.4) / 0.25) * 0.85;
        Sd.drawImage(this.tex.soot[q.v], x - size / 2, y - size / 2 - size * 0.1, size, size);
      }
      if (u < 0.85) {
        const st = FLAME_STAGES[u < 0.3 ? 0 : u < 0.55 ? 1 : 2], tex = SOFT.fire(st[0], st[1])[q.v];
        const size = q.r * S * (u < 0.2 ? 2.2 + u * 3 : 2.8 - (u - 0.2) * 1.2);
        F.globalAlpha = 0.75 * Math.min(1, 1.5 * (1 - u / 0.85));
        F.drawImage(tex, x - size / 2, y - size * 0.6, size, size * 1.15);
      }
    }
    F.globalCompositeOperation = 'source-over';
    F.globalAlpha = 1; Sd.globalAlpha = 1;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.sootLayer, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.85;
    ctx.drawImage(this.fireLayer, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
    ctx.restore();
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
