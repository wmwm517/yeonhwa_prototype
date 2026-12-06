'use strict';
// ─────────────────────────────────────────────────────────────
// 잠입·탈출 페이즈 (기능명세서 4장 · 6장 S-01~S-10 · 8장 U-04 U-05 U-07)
//  approach  증기기관 앞에서 E 안내(S-01) → E를 2초 길게 눌러 핵심 부품 파괴, 맞으면 취소(S-02)
//  alarm     경계도 최대 · 경보 배너 · 탈출용 병사 추가(S-03) → 환풍구에서 E로 연기 주입(S-04)
//  escape    화면 오른쪽에 커다란 해시계 테가 밀려 들어오고 바늘이 1초마다 한 칸씩 움직인다(S-06, 90초).
//            연기는 환풍구에서 서쪽으로 번져 궁궐을 채우고, 구역마다 짙거나 옅으며(S-05),
//            시간이 갈수록 옅어져 적 시야가 돌아온다(S-07). 들키면 쫓아오고 맞지만 즉사는 없다(S-08)
//  done      왼쪽 끝 정문 도착 → 탈출 성공(S-09)
//  실패      해시계 종료 · HP 0 → 증기기관 직전 체크포인트에서 파괴부터 다시(S-10, game.js)
// 탈출 장애물(6장 후보): 무너지는 마루 · 넘어야 하는 담장(level.js) · 증기 분출 배관 · 순찰병 등불 시야 · 가마·병풍 숨기
// ─────────────────────────────────────────────────────────────
class EscapeMode {
  constructor(G) {
    this.G = G;
    // 궁궐 연기는 반해상도 버퍼 두 장에 그린다 (연호의 연막과 같은 굵기의 픽셀)
    //  back  건물 뒤 — 하늘을 덮는 짙은 안개와 피어오르는 큰 연기 덩어리 (renderBack)
    //  fog   배우 앞 — 뿌연 안개 · 층마다 걸린 연기 덩어리 · 바닥에 깔린 연기, 연호 주변은 걷힌다 (renderFog)
    [this.fog, this.fctx] = U.makeCanvas(CFG.VIEW_W / 2, CFG.VIEW_H / 2);
    [this.back, this.bctx] = U.makeCanvas(CFG.VIEW_W / 2, CFG.VIEW_H / 2);
    this.billowFront = EscapeMode.billowSprites(8, 31, 40, 84, ['#4a4058', '#6c6080', '#9488a6']);
    this.billowBack = EscapeMode.billowSprites(6, 57, 90, 170, ['#1e1828', '#2c2438', '#3e344c']);
    this.hazeFront = EscapeMode.hazeStrip('166,154,184', [[0, 0.22], [0.35, 0.34], [0.6, 0.5], [0.78, 0.82], [0.85, 1], [1, 0.75]]);
    this.hazeBack = EscapeMode.hazeStrip('58,48,70', [[0, 0.15], [0.25, 0.55], [0.55, 0.9], [0.8, 1], [1, 1]]);
    this.redEdge = EscapeMode.redVignette();
    // 궁궐 곳곳에 놓인 연기 덩어리 (천천히 흐르며 출렁인다). 앞쪽 덩어리는 지면 · 중층 · 상층에 고루 건다
    const D = G.map, r = U.rng(31);
    this.backPuffs = [];
    for (let i = 0; i < D.width / 55; i++) {
      this.backPuffs.push({ x: r() * D.width, y: r.range(150, 450), s: r.int(0, this.billowBack.length - 1), vx: r.range(-7, 7), a: r.range(0.6, 1), ph: r() * TAU });
    }
    this.frontPuffs = [];
    for (let i = 0; i < D.width / 64; i++) {
      const tier = r(), y = tier < 0.45 ? r.range(440, 486) : tier < 0.8 ? r.range(300, 370) : r.range(190, 250);
      this.frontPuffs.push({ x: r() * D.width, y, s: r.int(0, this.billowFront.length - 1), vx: r.range(-12, 12), a: r.range(0.5, 1), ph: r() * TAU });
    }
    this.startTip = '오른쪽 증기기관 앞에서 E를 길게 — 핵심 부품을 부순다';
    this.reset(false);
  }

  get D() { return this.G.map; }

  // 처음 상태 (체크포인트 = 증기기관 직전). respawn이면 병사도 전부 처음 자리로
  reset(respawn) {
    const G = this.G, D = this.D, L = G.level;
    Object.assign(this, {
      phase: 'approach', t: 0, hold: 0, prompt: null, hideNear: null, hidden: null,
      alarmT: 0, whistle: 0, escapeT: 0, timeLeft: CFG.ESCAPE_TIME, lastSec: -1, warned: false, doneT: 0,
    });
    this.stats = { detections: 0, hides: 0, escapeTime: 0, timeLeft: 0 };
    this.jets = D.steamJets.map((j) => ({ ...j, t: j.offset || 0, state: 'idle', hit: new Set() }));
    L.resetCrumbles();
    Object.assign(L, { alarmOn: false, coreBroken: false, brokenT: 0, ventOpen: false, ventT: 0 });
    if (respawn) {
      G.enemies = D.spawns.map((s) => new Guard(s));
      G.fireZones = [];
    }
    const P = G.player;
    if (P) Object.assign(P, { channel: false, hidden: false, locked: false });
  }

  // ── 연기 (S-04 · S-05 · S-07) ──────────────────────────
  // 해시계가 돌수록 1 → SMOKE_THIN_MIN까지 옅어진다
  get thin() {
    const r = this.timeLeft / CFG.ESCAPE_TIME;
    return CFG.SMOKE_THIN_MIN + (1 - CFG.SMOKE_THIN_MIN) * Math.pow(r, 0.6);
  }
  // 궁궐 전체 연기의 양 0..1 (화면 연출용): 주입 뒤 1.6초에 걸쳐 차오르고 점점 옅어진다
  get level() {
    if (this.phase !== 'escape' && this.phase !== 'done') return 0;
    return Math.min(1, this.escapeT / 1.6) * this.thin;
  }
  // 환풍구에서 번져 나간 정도 0..1: 연기 앞머리가 초당 CFG.SMOKE_SPREAD px로 서쪽(과 기관실 안쪽)으로 퍼진다
  spread(x) {
    return U.clamp((this.escapeT * CFG.SMOKE_SPREAD - Math.abs(this.D.vent.x - x)) / CFG.SMOKE_SPREAD_RAMP, 0, 1);
  }
  // 구역별 농도 (맵 데이터 smokeZones). 경계는 140px에 걸쳐 부드럽게
  baseDensity(x) {
    const D = this.D;
    let d = D.smokeBase;
    for (const [x1, x2, zd] of D.smokeZones) {
      const w = U.clamp((Math.min(x - x1, x2 - x) + 70) / 140, 0, 1);
      if (w > 0) d = U.lerp(d, zd, w);
    }
    return d;
  }
  // 실제 농도 = 구역 농도 × 번진 정도 × 남은 연기 양
  densityAt(x) {
    if (this.phase !== 'escape' && this.phase !== 'done') return 0;
    return this.baseDensity(x) * this.spread(x) * this.thin;
  }

  // ── 병사 AI가 묻는 것 (enemy.js) ───────────────────────
  visionScale(e) { return 1 - CFG.SMOKE_SIGHT_CUT * this.densityAt(e.x); }
  visible(P, e, d) {
    if (this.hidden) return e.state === 'combat' && d < 70;   // 숨는 걸 코앞에서 본 병사만 끌어낸다
    if (this.densityAt(P.x) >= CFG.SMOKE_HIDE_DENSITY && d > 54) return false;   // 짙은 연기 속
    return true;
  }
  onDetected() { if (this.phase === 'escape' && this.G.state === 'play') this.stats.detections++; }
  onPlayerHurt() {
    this.hold = 0;
    this.G.player.channel = false;
    if (this.hidden) this.unhide();
  }
  // 'hack' 애니메이션에서 낫이 부품에 닿는 프레임
  onHackStrike() {
    const G = this.G, c = this.D.engine.core;
    G.fx.sparks(c.x - 4, c.y + 4, 8, -1, ['#ffffff', '#ffd060', '#ff5a3a'], 260, 1.1);
    G.fx.light(c.x, c.y, 60, 'white', 0.1, 0.5);
    G.addShake(0.08);
    SFX.hackHit();
  }

  // ── 진행 ───────────────────────────────────────────────
  update(dt) {
    const G = this.G, D = this.D, L = G.level, P = G.player, I = Input;
    this.t += dt;
    const playing = G.state === 'play' && !P.dead;
    this.prompt = null;
    this.updateHide(dt, playing);

    if (this.phase === 'approach') {
      // S-01 · S-02 증기기관 — E를 누르고 있는 동안 내리친다
      const near = playing && !this.hidden && P.onGround && Math.abs(P.x - D.engine.x) < D.engine.range;
      if (near) this.prompt = 'engine';
      if (near && I.down('interact') && P.hurtT <= 0 && P.dashT <= 0 && !P.atk) {
        if (!P.channel) { P.channel = true; P.facing = D.engine.x >= P.x ? 1 : -1; }
        this.hold = Math.min(1, this.hold + dt / CFG.DESTROY_HOLD);
        if (this.hold >= 1) this.breakCore();
      } else {
        P.channel = false;
        this.hold = Math.max(0, this.hold - dt * 1.5);
      }
    } else if (this.phase === 'alarm') {
      this.alarmT += dt;
      if (this.whistle < 3 && this.alarmT >= 0.4 + this.whistle * 1.5) { this.whistle++; SFX.alarm(); }
      const near = playing && !this.hidden && P.onGround && Math.abs(P.x - D.vent.x) < D.vent.range;
      if (near) this.prompt = 'vent';
      if (near && I.hit('interact')) this.injectSmoke();
    } else if (this.phase === 'escape') {
      this.escapeT += dt;
      if (G.state === 'play') this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (Math.random() < dt * 8 && Math.abs(D.vent.x - G.cam.x - CFG.VIEW_W / 2) < 700) {   // 환풍구 루버 틈으로 새어 나오는 연기
        G.fx.steam(D.vent.x + U.rand(-34, 34), D.groundY - U.rand(60, 150), 1, { ang: Math.PI + U.rand(-0.5, 0.5), smin: 20, smax: 60,
          c: '#b4a6ba', a: 0.32, r0: 5, r1: 22, lmin: 1.2, lmax: 2.0, rise: 24, drag: 0.8 });
      }
      this.smokeWisps(dt);
      // 해시계 바늘이 한 칸 옮겨 갈 때마다 째깍 · 똑딱 (마지막 20%는 높고 크게)
      const sec = Math.ceil(this.timeLeft), warn = this.timeLeft / CFG.ESCAPE_TIME <= CFG.TIMER_WARN;
      if (G.state === 'play' && sec !== this.lastSec) {
        this.lastSec = sec;
        if (sec > 0) SFX.tick(warn, sec % 2 === 0);
        if (warn && !this.warned) { this.warned = true; G.hud.setTip('해시계가 다 돌아간다 — 연기가 걷히고 있다!', 4); }
      }
      if (playing && P.x <= D.exitX) this.success();
      else if (G.state === 'play' && this.timeLeft <= 0) G.fail('time');
    } else if (this.phase === 'done') this.doneT += dt;

    // 맵 그림이 쓰는 상태
    L.alarmOn = this.phase !== 'approach';
    if (L.coreBroken) L.brokenT += dt;
    if (L.ventOpen) L.ventT += dt;
    this.updateJets(dt);
  }

  // S-02 핵심 부품 파괴 → S-03 경보
  breakCore() {
    const G = this.G, D = this.D, P = G.player, c = D.engine.core;
    Object.assign(this, { phase: 'alarm', alarmT: 0, whistle: 0, hold: 0 });
    P.channel = false;
    G.level.coreBroken = true;
    G.level.brokenT = 0;
    G.fx.burst(c.x, c.y, 46, ['#ffffff', '#ffb0a0', '#ff4a4a', '#b81e36'], 440);
    G.fx.sparks(c.x, c.y, 24, -1, ['#ffd060', '#ff4a3a', '#ffffff'], 360, 1.4);
    G.fx.debris(c.x, c.y, 14, ['#b8893a', '#e0b860', '#3a2a1c', '#ff4a4a']);
    G.fx.steam(c.x, c.y, 18, { c: '#e0d4e0', a: 0.7, smin: 60, smax: 200, r1: 22 });
    G.fx.ring(c.x, c.y, 6, 120, 0.4, '#ff5a4a', 3);
    G.fx.light(c.x, c.y, 300, 'red', 0.8, 0.9);
    G.fx.screenFlash('#ff3030', 0.3, 0.45);
    G.fx.popup('파괴', c.x, c.y - 44, '#ff7a6a', 1.2);
    G.addShake(0.9);
    G.addHitStop(0.12);
    SFX.coreBreak();
    SFX.explosion();
    SFX.gong();
    G.hud.showBanner('경보', '핵심 부품 파괴 — 왼쪽 환풍구에서 궁궐에 연기를 채워라', 2.8, '#ff5a5a');   // U-07
    G.hud.setTip('환풍구 앞에서 E — 궁궐 전체에 연기를 채운다', 8);
    // S-03 경계도 최대: 모든 병사가 경보 상태. 기관실 가까이 있던 병사는 곧장 달려온다
    for (const e of G.enemies) {
      if (e.dead) continue;
      e.alarm = true;
      if (Math.abs(e.x - c.x) < 700) { e.lastSeen = { x: c.x - 80, y: D.groundY }; e.setState('combat', G); }
      else if (e.state === 'patrol') e.setState('suspicious', G);
    }
    // 탈출용 병사 추가 배치
    for (const s of D.alarmSpawns) {
      G.enemies.push(new Guard({ ...s, alarm: true }));
      G.fx.steam(s.x, s.y - 40, 12, { c: '#e0d4e0', a: 0.6, smin: 40, smax: 140, r1: 16 });
    }
  }

  // S-04 환풍구 연기 주입 → S-06 해시계 시작
  injectSmoke() {
    const G = this.G, D = this.D;
    Object.assign(this, { phase: 'escape', escapeT: 0, timeLeft: CFG.ESCAPE_TIME, lastSec: Math.ceil(CFG.ESCAPE_TIME) });
    G.level.ventOpen = true;
    G.level.ventT = 0;
    G.fx.steam(D.vent.x, D.groundY - 50, 30, { c: '#c8bccc', a: 0.7, smin: 60, smax: 220, r1: 30, lmin: 0.8, lmax: 1.6, rise: 20 });
    G.addShake(0.35);
    SFX.ventOpen();
    SFX.timerStart();
    G.hud.setTip('← 서쪽 정문까지 탈출 · 짙은 연기 속과 가마·병풍 뒤(S)는 들키지 않는다', 7);
  }

  success() {
    const G = this.G;
    Object.assign(this.stats, { escapeTime: this.escapeT, timeLeft: this.timeLeft });
    this.phase = 'done';
    this.doneT = 0;
    if (this.hidden) this.unhide();
    G.fx.popup('탈출', G.player.x, G.player.y - 130, '#ffe08a', 1.3);
    SFX.escape();
    G.clearStage();
  }

  // ── 숨기 (가마·병풍, S) ────────────────────────────────
  updateHide(dt, playing) {
    const P = this.G.player, I = Input;
    if (this.hidden) {
      if (!playing || I.hit('down') || I.hit('jump') || I.hit('left') || I.hit('right') || I.hit('dash') || I.hit('interact')) {
        this.unhide();
        return;
      }
      P.x = U.approach(P.x, this.hidden.x, 260 * dt);
      this.prompt = 'unhide';
      return;
    }
    this.hideNear = null;
    // 숨을 곳과 같은 층 마루에 서 있을 때만 (마당의 가마 위 회랑에서는 숨을 수 없다 · 누각 2층 병풍은 2층에서)
    if (!playing || !P.onGround || P.channel || P.atk || P.hurtT > 0 || P.dashT > 0 || P.locked) return;
    for (const h of this.D.hides) {
      if (Math.abs(P.y - (h.y || this.D.groundY)) < 2 && Math.abs(P.x - h.x) < h.w / 2) { this.hideNear = h; break; }
    }
    if (!this.hideNear) return;
    this.prompt = 'hide';
    if (I.hit('down') && !I.down('jump')) this.hide(this.hideNear);
  }
  hide(h) {
    const G = this.G, P = G.player;
    this.hidden = h;
    P.hidden = true;
    P.vx = 0;
    P.stopSpray();
    P.cancelCombo();
    this.stats.hides++;
    G.fx.dust(h.x, h.y || this.D.groundY, 4);
    SFX.hide(false);
  }
  unhide() {
    this.hidden = null;
    this.G.player.hidden = false;
    SFX.hide(true);
  }

  // ── 증기 분출 배관 ─────────────────────────────────────
  // 주기마다 대기 → 예열(떨리며 김) 0.75초 → 분출 0.9초. 분출 기둥에 닿으면 연호도 병사도 다친다
  // (순찰로는 배관을 피해 짜여 있다 — 쫓아오던 병사를 분출에 끌어들일 수 있다)
  jetBox(j) { return { x: j.x - 15, y: this.D.groundY - j.h, w: 30, h: j.h }; }
  updateJets(dt) {
    const G = this.G, P = G.player, gy = this.D.groundY;
    const mid = G.cam.x + CFG.VIEW_W / 2;
    for (const j of this.jets) {
      const prev = j.state;
      j.t = (j.t + dt) % j.period;
      const burstAt = j.period - 0.9, warnAt = burstAt - 0.75;
      j.state = j.t >= burstAt ? 'burst' : j.t >= warnAt ? 'warn' : 'idle';
      const near = Math.abs(j.x - mid) < 620;
      if (j.state !== prev) {
        if (j.state === 'warn' && near) SFX.steamWarn();
        if (j.state === 'burst') { j.hit.clear(); if (near) SFX.steamJet(); }
      }
      if (j.state === 'burst') {
        const box = this.jetBox(j);
        if (!P.dead && !j.hit.has(P) && U.overlap(box, P.hurtbox())) { j.hit.add(P); P.takeDamage(CFG.STEAM_JET_DAMAGE, j.x, G, 'steam'); }
        for (const e of G.enemies) {
          if (e.dead || j.hit.has(e) || !U.overlap(box, e.hurtbox())) continue;
          j.hit.add(e);
          Object.assign(e, { flashT: 0.1, stagger: 0.45, atk: null, vx: (e.x < j.x ? -1 : 1) * 200 });
          e.damage(1, G, 'steam');
        }
        if (near && Math.random() < dt * 50) {
          G.fx.steam(j.x + U.rand(-6, 6), gy - U.rand(10, j.h * 0.9), 1, { ang: -Math.PI / 2 + U.rand(-0.3, 0.3), smin: 40, smax: 110,
            c: '#f0eaf2', a: 0.45, r0: 6, r1: 18, lmin: 0.4, lmax: 0.8, rise: 60 });
        }
      } else if (j.state === 'warn' && near && Math.random() < dt * 16) {
        G.fx.steam(j.x + U.rand(-5, 5), gy - 6, 1, { ang: -Math.PI / 2 + U.rand(-0.5, 0.5), smin: 20, smax: 60, c: '#e8e0ec', a: 0.4, r0: 2, r1: 7, lmin: 0.3, lmax: 0.5, rise: 20 });
      }
    }
  }

  // ── 그리기 (월드 좌표) ─────────────────────────────────
  // 배우 위: 병사의 등롱 · 증기 기둥 · 숨은 자리의 앞모습
  renderFront(ctx, camX, t) {
    const G = this.G;
    for (const e of G.enemies) {
      if (e.dead || e.removed || e.x < camX - 60 || e.x > camX + CFG.VIEW_W + 60) continue;
      const lx = Math.round(e.x - e.facing * 7), ly = Math.round(e.y - 52);
      PX.rect(ctx, lx, ly - 5, 1, 5, '#1a1014');
      PX.rect(ctx, lx - 3, ly, 7, 2, '#c9a04a');
      PX.rect(ctx, lx - 3, ly + 2, 7, 7, e.state === 'combat' ? '#ff5a3a' : '#ffcf7a');
      PX.rect(ctx, lx - 3, ly + 2, 1, 7, '#fff0c0');
      PX.rect(ctx, lx - 3, ly + 9, 7, 2, '#c9a04a');
    }
    for (const j of this.jets) if (j.x > camX - 40 && j.x < camX + CFG.VIEW_W + 40) this.drawJet(ctx, j, t);
    if (this.hidden) G.level.drawHide(ctx, this.hidden);
  }

  drawJet(ctx, j, t) {
    const gy = this.D.groundY;
    if (j.state === 'warn') {
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 40);
      PX.rect(ctx, j.x - 9 + Math.round(Math.sin(t * 60)), gy - 3, 18, 2, '#ff8a3a');
      ctx.globalAlpha = 1;
    } else if (j.state === 'burst') {
      const u = (j.t - (j.period - 0.9)) / 0.9;
      const h = j.h * Math.min(1, u * 7), fade = u > 0.75 ? (1 - u) / 0.25 : 1;
      for (let y = 0; y < h; y += 5) {
        const k = y / j.h;
        const w = 10 + k * 26 + Math.sin(t * 31 + y * 0.35) * 3;
        ctx.globalAlpha = (0.85 - k * 0.6) * fade;
        PX.rect(ctx, j.x - w / 2 + Math.sin(t * 17 + y * 0.2) * 2, gy - y - 5, w, 5, k < 0.18 ? '#ffffff' : k < 0.6 ? '#eae4ee' : '#cfc6d6');
      }
      ctx.globalAlpha = 1;
    }
  }

  // ── 궁궐을 채운 연기 (S-04) ────────────────────────────
  // 건물 뒤 (월드 좌표 · 월드 레이어 직전): 하늘을 덮는 안개와 지붕 너머로 피어오르는 큰 연기 덩어리
  renderBack(ctx, ox, oy) {
    if (this.level <= 0.01) return;
    const B = this.bctx, W = this.back.width, H = this.back.height;
    B.clearRect(0, 0, W, H);
    this.drawHaze(B, this.hazeBack, ox, 0.62);
    this.drawBillows(B, this.backPuffs, this.billowBack, ox, oy, 0.9);
    B.globalAlpha = 1;
    ctx.drawImage(this.back, ox, oy, CFG.VIEW_W, CFG.VIEW_H);
  }

  // 배우 앞 (화면 좌표): 뿌연 안개 · 층마다 걸린 연기 덩어리 · 바닥에 깔린 연기. 연호 주변은 걷어 낸다 (피드백 #4)
  renderFog(ctx, ox, oy) {
    if (this.level <= 0.01) return;
    const F = this.fctx, W = this.fog.width, H = this.fog.height;
    F.globalCompositeOperation = 'source-over';
    F.clearRect(0, 0, W, H);
    this.drawHaze(F, this.hazeFront, ox, 0.52);
    this.drawBillows(F, this.frontPuffs, this.billowFront, ox, oy, 0.8);
    const P = this.G.player;
    if (!P.dead) {
      const fx = (P.x - ox) / 2, fy = (P.y - 52 - oy) / 2, fr = 44;
      const g = F.createRadialGradient(fx, fy, fr * 0.3, fx, fy, fr);
      g.addColorStop(0, 'rgba(0,0,0,0.92)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.6)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      F.globalCompositeOperation = 'destination-out';
      F.globalAlpha = 1;
      F.fillStyle = g;
      F.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
      F.globalCompositeOperation = 'source-over';
    }
    F.globalAlpha = 1;
    ctx.drawImage(this.fog, 0, 0, CFG.VIEW_W, CFG.VIEW_H);
  }

  // 세로 안개 띠: 화면을 16px 기둥으로 나눠 그 자리 농도만큼 칠한다 (바닥 쪽이 짙다)
  drawHaze(B, strip, ox, k) {
    const H = this.back.height;
    for (let sx = 0; sx < this.back.width; sx += 8) {
      const d = this.densityAt(ox + sx * 2 + 8);
      if (d < 0.02) continue;
      B.globalAlpha = Math.min(0.95, d * k);
      B.drawImage(strip, sx, 0, 8, H);
    }
  }

  // 연기 덩어리: 각자 천천히 흐르고(맵 끝에서 반대편으로 돌아온다) 위아래로 출렁인다. 진하기는 그 자리 농도를 따른다
  drawBillows(B, list, sprites, ox, oy, k) {
    const Wd = this.D.width, W = this.back.width;
    for (const p of list) {
      let x = (p.x + this.t * p.vx) % Wd;
      if (x < 0) x += Wd;
      const s = sprites[p.s], sx = Math.round((x - ox) / 2 - s.width / 2);
      if (sx < -s.width || sx > W) continue;
      const d = this.densityAt(x);
      if (d < 0.04) continue;
      B.globalAlpha = Math.min(0.95, d * k * p.a);
      B.drawImage(s, sx, Math.round((p.y + Math.sin(this.t * 0.45 + p.ph) * 5 - oy) / 2) - s.height);
    }
  }

  // 움직임: 화면 안 짙은 곳에서 느린 연기 가닥이 피어오르고, 번지는 연기 앞머리가 서쪽으로 밀려간다
  smokeWisps(dt) {
    const G = this.G, D = this.D, lv = this.level;
    if (lv < 0.08) return;
    if (Math.random() < dt * 7 * lv) {
      const x = G.cam.x + U.rand(0, CFG.VIEW_W), d = this.densityAt(x);
      if (d > 0.2) {
        G.fx.steam(x, U.pick([U.rand(420, 470), U.rand(280, 360), U.rand(170, 240)]), 1, { ang: -Math.PI / 2 + U.rand(-0.5, 0.5), smin: 6, smax: 20,
          c: '#9a8eae', a: 0.2 * d, r0: 12, r1: 40, lmin: 2.2, lmax: 3.4, rise: 8, drag: 0.4 });
      }
    }
    const front = D.vent.x - this.escapeT * CFG.SMOKE_SPREAD;
    if (front > 0 && front > G.cam.x - 100 && front < G.cam.x + CFG.VIEW_W + 100 && Math.random() < dt * 10) {
      G.fx.steam(front + U.rand(0, 80), U.rand(170, 470), 1, { ang: Math.PI + U.rand(-0.25, 0.25), smin: 120, smax: 240,
        c: '#a89cba', a: 0.2, r0: 10, r1: 26, lmin: 0.5, lmax: 0.9, rise: 6, drag: 1.4 });
    }
  }

  // 연기 속 병사는 어두운 실루엣으로 비친다 (피드백 #4)
  renderSilhouettes(ctx, onScreen) {
    if (this.level <= 0.05) return;
    for (const e of this.G.enemies) {
      if (e.removed || e.dead || e.confusedT > 0 || !onScreen(e.x)) continue;
      const d = this.densityAt(e.x);
      if (d >= 0.15) e.render(ctx, U.clamp(0.2 + d * 0.55, 0, 0.7), true);
    }
  }

  // 빛 (가산 합성, 월드 좌표): 순찰병 등불 시야 · 경보등 · 환풍구 안내 · 출구
  renderLights(ctx, camX, t) {
    const G = this.G, D = this.D, L = G.level, gy = D.groundY;
    const vis = (x, m = 200) => x > camX - m && x < camX + CFG.VIEW_W + m;
    // 순찰병 시야 범위 — 등불 빛이 닿는 만큼이 지금 그 병사가 볼 수 있는 거리다
    for (const e of G.enemies) {
      if (e.dead || e.removed || !vis(e.x, 380)) continue;
      const combat = e.state === 'combat';
      const len = Math.max(20, e.confused ? CFG.CONFUSED_VISION : e.visionRange(G));
      const ex = e.x + e.facing * 6, ey = e.y - 76;
      const a = combat ? 0.16 : 0.1 + this.level * 0.07;
      const g = ctx.createRadialGradient(ex, ey, 6, ex, ey, len);
      g.addColorStop(0, combat ? `rgba(255,80,60,${a})` : `rgba(255,214,150,${a})`);
      g.addColorStop(1, 'rgba(255,200,140,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      if (combat || e.confused) ctx.arc(ex, ey, len, 0, TAU);
      else {
        const half = 0.68, base = e.facing > 0 ? 0 : Math.PI;
        ctx.moveTo(ex, ey);
        ctx.arc(ex, ey, len, base - half, base + half);
        ctx.closePath();
      }
      ctx.fill();
      ctx.globalAlpha = 0.55;
      ctx.drawImage(ASSETS.glow.orange, e.x - e.facing * 7 - 16, e.y - 62, 32, 32);
      ctx.globalAlpha = 1;
    }
    if (L.alarmOn) {   // 담장 위 경보등이 붉게 깜빡인다
      for (const lamp of L.alarmLamps) {
        if (!vis(lamp.x)) continue;
        ctx.globalAlpha = 0.2 + 0.4 * Math.max(0, Math.sin(t * 5 + lamp.x * 0.01));
        ctx.drawImage(ASSETS.glow.red, lamp.x - 50, lamp.y - 50, 100, 100);
      }
      ctx.globalAlpha = 1;
    }
    if (this.phase === 'alarm' && vis(D.vent.x)) {   // 경보 중: 환풍구 위치를 알리는 빛
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(t * 6);
      ctx.drawImage(ASSETS.glow.white, D.vent.x - 64, gy - 160, 128, 128);
      ctx.globalAlpha = 1;
    }
    if ((this.phase === 'escape' || this.phase === 'done') && vis(D.exitX, 300)) {   // 정문 밖 달빛
      ctx.globalAlpha = 0.32 + 0.12 * Math.sin(t * 2);
      ctx.drawImage(ASSETS.glow.white, D.exitX - 170, gy - 240, 230, 270);
      ctx.globalAlpha = 1;
    }
    for (const j of this.jets) {
      if (j.state !== 'warn' || !vis(j.x)) continue;
      ctx.globalAlpha = 0.45;
      ctx.drawImage(ASSETS.glow.orange, j.x - 26, gy - 32, 52, 52);
      ctx.globalAlpha = 1;
    }
  }

  // 화면 전체: 경보의 붉은 맥동 (경고 구간엔 빨라진다)
  renderScreen(ctx, t) {
    if (this.phase !== 'alarm' && this.phase !== 'escape') return;
    const warn = this.phase === 'escape' && this.timeLeft / CFG.ESCAPE_TIME <= CFG.TIMER_WARN;
    const pulse = 0.5 + 0.5 * Math.sin(t * (warn ? 9 : 4.5));
    ctx.globalAlpha = (this.phase === 'alarm' ? 0.5 : warn ? 0.45 : 0.16) * pulse;
    ctx.drawImage(this.redEdge, 0, 0);
    ctx.globalAlpha = 1;
  }

  // ── HUD (고해상도 캔버스) ──────────────────────────────
  drawHUD(ctx, hud, toScreen) {
    const G = this.G, D = this.D;
    // 해시계는 탈출 중에만. 성공하면 결과 화면에서 숨겼다가, 계속 둘러보기로 돌아오면 오른쪽으로 빠지며 사라진다
    if (G.state !== 'clear' && (this.phase === 'escape' || (this.phase === 'done' && this.doneT < 1.5))) this.drawSundial(ctx, hud);
    if (this.prompt && G.state === 'play') {
      let wx, wy, key = 'E', label, prog = -1;
      if (this.prompt === 'engine') { wx = D.engine.core.x; wy = D.engine.core.y - 58; label = '길게 눌러 핵심 부품 파괴'; prog = this.hold; }
      else if (this.prompt === 'vent') { wx = D.vent.x; wy = D.groundY - 206; label = '환풍구에 연기 주입'; }
      else {
        const h = this.prompt === 'hide' ? this.hideNear : this.hidden;
        wx = h.x; wy = (h.y || D.groundY) - h.h - 30; key = 'S';
        label = this.prompt === 'hide' ? `${h.kind === 'gama' ? '가마' : '병풍'} 뒤에 숨기` : '나오기';
      }
      const [sx, sy] = toScreen(wx, wy);
      this.drawPrompt(ctx, hud.k, sx, sy, key, label, prog);
    }
  }

  // U-04 대상 위 키 아이콘. 길게 누르기는 둘레에 원형 진행도
  drawPrompt(ctx, k, x, y, key, label, prog) {
    y += Math.sin(this.t * 4) * 3 * k;
    const r = 21 * k, ring = r + 8 * k;
    ctx.save();
    ctx.lineWidth = 5 * k;
    ctx.strokeStyle = 'rgba(14,6,16,0.75)';
    ctx.beginPath(); ctx.arc(x, y, ring, 0, TAU); ctx.stroke();
    if (prog >= 0) {
      ctx.lineWidth = 9 * k;
      ctx.strokeStyle = 'rgba(14,6,16,0.8)';
      ctx.beginPath(); ctx.arc(x, y, ring, 0, TAU); ctx.stroke();
      ctx.lineWidth = 5 * k;
      ctx.strokeStyle = 'rgba(243,226,204,0.3)';
      ctx.beginPath(); ctx.arc(x, y, ring, 0, TAU); ctx.stroke();
      if (prog > 0) {
        ctx.lineWidth = 6 * k;
        ctx.strokeStyle = prog > 0.98 ? '#ffffff' : '#ffb04a';
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(x, y, ring, -Math.PI / 2, -Math.PI / 2 + prog * TAU); ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(20,10,22,0.88)';
    ctx.beginPath(); ctx.roundRect(x - r, y - r, r * 2, r * 2, 7 * k); ctx.fill();
    ctx.lineWidth = 2 * k;
    ctx.strokeStyle = '#e8c070';
    ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f3e2cc';
    ctx.font = `800 ${24 * k}px ${FONT_SANS}`;
    ctx.fillText(key, x, y + 1 * k);
    ctx.font = `700 ${17 * k}px ${FONT_SANS}`;
    const tw = ctx.measureText(label).width, ly = y - ring - 22 * k;
    ctx.fillStyle = 'rgba(14,6,16,0.75)';
    ctx.beginPath(); ctx.roundRect(x - tw / 2 - 11 * k, ly - 14 * k, tw + 22 * k, 28 * k, 6 * k); ctx.fill();
    ctx.fillStyle = '#f3e2cc';
    ctx.fillText(label, x, ly + 1 * k);
    ctx.restore();
  }

  // U-05 해시계 타이머 — 화면 오른쪽 가장자리에 걸친 커다란 앙부일구의 한 귀퉁이.
  // 중심은 화면 밖 오른쪽에 있어 테의 일부만 보인다: 겹테(청동 테 + 바깥 금줄), 테 안쪽 가장자리에 1초 눈금 90칸,
  // 테 위에 남은 초, 안쪽 면에는 시각선 · 절기선과 낮 시각 卯~酉. 영침 그림자(낫 모양 바늘)가 아래 卯에서 위 酉로
  // 1초마다 한 칸씩 뚝 뚝 옮겨 간다 (살짝 넘쳤다가 제자리). 지나간 쪽은 그늘, 남은 쪽은 햇빛, 마지막 20%는 붉은 칸.
  // 처음에는 오른쪽에서 밀려 들어오며 바늘이 끝에서 첫 칸으로 돌아오고, 탈출하면 오른쪽으로 빠지며 사라진다
  drawSundial(ctx, hud) {
    const k = hud.k, W = hud.c.width, T = CFG.ESCAPE_TIME, N = Math.round(T);
    const left = Math.max(0, this.timeLeft), warn = left / T <= CFG.TIMER_WARN;
    const show = this.phase === 'done' ? Math.max(0, 1 - this.doneT / 1.5) : 1;
    const intro = Math.min(1, this.escapeT / 1.1);
    const shift = (1 - U.easeOutCubic(intro)) * 620 * k + (1 - show) * 480 * k;
    const cx = W + 200 * k + shift, cy = 600 * k, R = 760 * k, band = 46 * k, Ri = R - band, face = Ri - 200 * k;
    const A0 = (148 / 180) * Math.PI, A1 = (226 / 180) * Math.PI;
    const ang = (s) => A0 + ((A1 - A0) * s) / N;
    const pt = (a, r) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    // 바늘 (지난 초): 초가 바뀌는 순간 0.16초 동안 튕기듯 다음 칸으로
    const el = T - left, step = Math.min(N, Math.floor(el + 1e-6)), local = el - step;
    let p = step;
    if (step > 0 && step < N && local < 0.16) p = step - 1 + U.easeOutBack(local / 0.16);
    if (intro < 1) p = U.lerp(N, p, U.easeOutBack(intro));
    const ah = ang(p), as = U.clamp(ah, A0, A1), danger = ang(N - Math.round(T * CFG.TIMER_WARN));
    const beat = left > 0 && intro >= 1 ? Math.max(0, 1 - local / 0.35) : 0;   // 한 칸 옮겨 간 순간 번쩍
    ctx.save();
    ctx.globalAlpha = Math.min(1, this.escapeT / 0.3) * show;
    ctx.lineCap = 'butt';
    const ring = (r1, r2, a, b) => { ctx.beginPath(); ctx.arc(cx, cy, r2, a, b); ctx.arc(cx, cy, r1, b, a, true); ctx.closePath(); };

    // 테 둘레 그늘 (밝은 장면 위에서도 테가 떠 보이게)
    const sh = ctx.createRadialGradient(cx, cy, Ri - 70 * k, cx, cy, R + 40 * k);
    sh.addColorStop(0, 'rgba(8,2,8,0)'); sh.addColorStop(0.45, 'rgba(8,2,8,0.5)'); sh.addColorStop(0.85, 'rgba(8,2,8,0.45)'); sh.addColorStop(1, 'rgba(8,2,8,0)');
    ctx.fillStyle = sh;
    ring(Ri - 70 * k, R + 40 * k, 0, TAU); ctx.fill();
    // 안쪽 면: 지나간 쪽은 그늘, 남은 쪽은 햇빛 (테에서 안쪽으로 옅어진다)
    const sector = (a, b, c0, c1) => {
      if (b - a < 1e-4) return;
      const g = ctx.createRadialGradient(cx, cy, face, cx, cy, Ri);
      g.addColorStop(0, c0); g.addColorStop(1, c1);
      ctx.fillStyle = g;
      ring(face, Ri, a, b); ctx.fill();
    };
    sector(A0, as, 'rgba(12,4,12,0)', 'rgba(12,4,12,0.66)');
    if (warn) sector(as, A1, 'rgba(255,70,44,0)', `rgba(255,70,44,${0.3 + 0.16 * beat})`);
    else sector(as, A1, 'rgba(252,216,142,0)', 'rgba(252,216,142,0.32)');
    // 절기선 · 시각선 · 낮 시각
    ctx.lineWidth = 1.5 * k;
    ctx.strokeStyle = 'rgba(232,192,112,0.3)';
    for (const f of [0.3, 0.58, 0.86]) { ctx.beginPath(); ctx.arc(cx, cy, Ri - 200 * k * f, A0, A1); ctx.stroke(); }
    for (let i = 0; i <= 7; i++) {
      const a = A0 + ((A1 - A0) * i) / 7, [x0, y0] = pt(a, Ri - 38 * k), [x1, y1] = pt(a, face);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.font = `800 ${26 * k}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    [...'卯辰巳午未申酉'].forEach((ch, i) => {
      const a = A0 + ((A1 - A0) * (i + 0.5)) / 7, [x, y] = pt(a, Ri - 96 * k);
      ctx.lineWidth = 5 * k; ctx.strokeStyle = 'rgba(16,6,12,0.6)';
      ctx.strokeText(ch, x, y);
      ctx.fillStyle = a < as ? 'rgba(243,226,204,0.3)' : warn ? 'rgba(255,196,176,0.92)' : 'rgba(255,238,204,0.92)';
      ctx.fillText(ch, x, y);
    });
    // 청동 테 · 붉은 마지막 칸 · 지나간 칸 그늘 · 겹테 금줄
    const bz = ctx.createRadialGradient(cx, cy, Ri, cx, cy, R);
    bz.addColorStop(0, '#2a1a0c'); bz.addColorStop(0.2, '#6a4a22'); bz.addColorStop(0.5, '#a47c40'); bz.addColorStop(0.8, '#6a4a22'); bz.addColorStop(1, '#2a1a0c');
    ctx.fillStyle = bz;
    ring(Ri, R, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(196,30,28,${warn ? 0.62 + 0.25 * beat : 0.5})`;
    ring(Ri + 3 * k, R - 3 * k, danger, A1); ctx.fill();
    if (as > A0) { ctx.fillStyle = 'rgba(10,4,8,0.5)'; ring(Ri, R, A0, as); ctx.fill(); }
    ctx.strokeStyle = '#f0d088'; ctx.lineWidth = 3 * k;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#e8c070'; ctx.lineWidth = 2 * k;
    ctx.beginPath(); ctx.arc(cx, cy, Ri, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,192,112,0.55)';
    ctx.beginPath(); ctx.arc(cx, cy, R + 12 * k, 0, TAU); ctx.stroke();
    // 1초 눈금 (5초 · 10초는 길게) — 테 안쪽 가장자리에서 안으로
    for (let s = 0; s <= N; s++) {
      const a = ang(s), major = s % 10 === 0, mid = s % 5 === 0, len = (major ? 30 : mid ? 19 : 10) * k;
      ctx.lineWidth = (major ? 3.5 : mid ? 2.5 : 1.5) * k;
      ctx.strokeStyle = s < p - 0.01 ? 'rgba(232,192,112,0.36)' : a >= danger - 1e-6 ? '#ff7a5a' : '#f6dc98';
      const [x0, y0] = pt(a, Ri - 1 * k), [x1, y1] = pt(a, Ri - len);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    // 테 위의 남은 초 (10초마다) · 5초 점
    ctx.font = `800 ${19 * k}px ${FONT}`;
    for (let s = 0; s <= N; s += 5) {
      const a = ang(s), [x, y] = pt(a, R - band / 2), past = s < p - 0.01, dz = a >= danger - 1e-6;
      ctx.fillStyle = past ? 'rgba(243,226,204,0.34)' : dz ? '#ffd8c8' : '#fff4d8';
      if (s % 10) { ctx.beginPath(); ctx.arc(x, y, 2.6 * k, 0, TAU); ctx.fill(); }
      else ctx.fillText(String(N - s), x, y + 1 * k);
    }
    // 경고: 바늘 끝에서 붉은 빛이 초마다 고동친다
    if (warn && left > 0) {
      const [gx, gy] = pt(as, Ri);
      const g = ctx.createRadialGradient(gx, gy, 8 * k, gx, gy, 180 * k);
      g.addColorStop(0, `rgba(255,60,40,${0.22 + 0.32 * beat})`); g.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(gx - 180 * k, gy - 180 * k, 360 * k, 360 * k);
    }
    // 영침 그림자 = 낫 모양 바늘: 끝은 지금 칸을 정확히 가리키고, 뿌리 쪽은 지나온 쪽으로 휘어 뒤따른다
    const r0 = 110 * k, r1 = Ri + 6 * k, lead = [], tail = [], spine = [];
    for (let i = 0; i <= 32; i++) {
      const u = i / 32, rr = r0 + (r1 - r0) * u, a = ah - 0.12 * (1 - u) * (1 - u);
      const w = ((3 + 36 * Math.pow(1 - u, 0.85)) * k) / 2, nx = -Math.sin(a), ny = Math.cos(a);
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      lead.push([x + nx * w, y + ny * w]);
      tail.push([x - nx * w * 0.75, y - ny * w * 0.75]);
      if (u < 0.86) spine.push([x + nx * w * 0.2, y + ny * w * 0.2]);
    }
    const path = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); };
    const blade = () => { path(lead); for (let i = tail.length - 1; i >= 0; i--) ctx.lineTo(tail[i][0], tail[i][1]); ctx.closePath(); };
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 14 * k; ctx.shadowOffsetX = 6 * k; ctx.shadowOffsetY = 9 * k;
    ctx.fillStyle = warn ? '#2c080c' : '#180a12';
    blade(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = warn ? 'rgba(255,120,90,0.7)' : 'rgba(232,192,112,0.75)'; ctx.lineWidth = 2 * k;   // 가운데 금줄
    path(spine); ctx.stroke();
    ctx.strokeStyle = 'rgba(150,110,56,0.9)'; ctx.lineWidth = 2 * k;   // 뒤쪽 날
    path(tail); ctx.stroke();
    ctx.strokeStyle = warn ? '#ff8a6a' : '#f6d890'; ctx.lineWidth = 3.5 * k;   // 앞쪽 날 (나아가는 쪽)
    path(lead); ctx.stroke();
    const gi = 10, hx = (lead[gi][0] + tail[gi][0]) / 2, hy = (lead[gi][1] + tail[gi][1]) / 2;   // 손잡이 고리
    ctx.fillStyle = '#180a12';
    ctx.beginPath(); ctx.arc(hx, hy, 12 * k, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#e8c070'; ctx.lineWidth = 3 * k;
    ctx.beginPath(); ctx.arc(hx, hy, 12 * k, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#e8c070';
    ctx.beginPath(); ctx.arc(hx, hy, 4 * k, 0, TAU); ctx.fill();
    if (beat > 0) {   // 한 칸 옮겨 간 순간: 바늘 끝 반짝임
      const [tx, ty] = lead[lead.length - 1];
      ctx.globalAlpha *= beat;
      const gl = ctx.createRadialGradient(tx, ty, 0, tx, ty, 22 * k);
      gl.addColorStop(0, warn ? 'rgba(255,170,140,1)' : 'rgba(255,246,216,1)'); gl.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(tx - 22 * k, ty - 22 * k, 44 * k, 44 * k);
      ctx.globalAlpha = Math.min(1, this.escapeT / 0.3) * show;
    }
    if (this.escapeT < 1.3) {   // 등장: 테 바깥으로 김이 퍼진다
      const u = this.escapeT / 1.3;
      ctx.fillStyle = `rgba(236,228,240,${0.42 * (1 - u)})`;
      for (let i = 0; i < 10; i++) {
        const [x, y] = pt(A0 + ((A1 - A0) * (i + 0.5)) / 10, R + (10 + 60 * u) * k);
        ctx.beginPath(); ctx.arc(x, y, (18 + 34 * u) * k, 0, TAU); ctx.fill();
      }
    }
    // 남은 시간 (오른쪽 아래, 아래 조작 안내 띠보다 위)
    const sec = Math.ceil(left), txt = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    const tx = W - 52 * k + shift, ty = 904 * k;
    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.font = `800 ${62 * k}px ${FONT}`;
    ctx.lineWidth = 8 * k; ctx.strokeStyle = 'rgba(16,6,12,0.9)';
    ctx.strokeText(txt, tx, ty);
    ctx.fillStyle = warn ? '#ff5a4a' : '#f3e2cc';
    ctx.fillText(txt, tx, ty);
    const cap = this.timeLeft <= 0 ? '남은 시간 없음' : warn ? '연기가 걷힌다 — 서둘러라' : '해시계 · 남은 시간';
    ctx.font = `700 ${16 * k}px ${FONT_SANS}`;
    ctx.lineWidth = 4 * k;
    ctx.strokeText(cap, tx, ty + 32 * k);
    ctx.fillStyle = warn ? '#ffb4a0' : '#e8c070';
    ctx.fillText(cap, tx, ty + 32 * k);
    ctx.restore();
  }

  clearRows() {
    const S = this.G.stats, E = this.stats;
    const fmt = (s) => `${Math.floor(s / 60)}분 ${String(Math.floor(s % 60)).padStart(2, '0')}초`;
    return [
      ['남은 해시계', fmt(E.timeLeft)], ['탈출에 걸린 시간', fmt(E.escapeTime)], ['발각', `${E.detections}회`],
      ['숨기', `${E.hides}회`], ['처치', `${S.kills}명`], ['피격', `${S.hurts}회`],
    ];
  }

  // ── 미리 그려 두는 그림 ────────────────────────────────
  // 궁궐 연기 덩어리 (반해상도 픽셀 그림, cols = 그림자 · 몸통 · 밝은 면): 혹 여러 개가 옆으로 이어진 뭉게 연기
  static billowSprites(n, seed, wMin, wMax, cols) {
    const r = U.rng(seed), out = [];
    for (let v = 0; v < n; v++) {
      const w = r.int(wMin, wMax), h = Math.round(w * 0.62), m = Math.max(3, Math.round(w / 13)), lumps = [];
      for (let i = 0; i < m; i++) {
        const u = (i + 0.5) / m, rr = Math.max(3, Math.round(w * (0.09 + 0.12 * Math.sin(u * Math.PI)) * r.range(0.8, 1.15)));
        const cy = h - 3 - rr - r.range(0, Math.max(0, h - 4 - 2 * rr) * 0.6);
        lumps.push([Math.round(rr + 1 + u * (w - 2 * rr - 2)), Math.round(cy), rr]);
      }
      const [c, x] = U.makeCanvas(w, h);
      for (const [cx, cy, rr] of lumps) PX.circle(x, cx + 1, cy + 2, rr, cols[0]);
      for (const [cx, cy, rr] of lumps) PX.circle(x, cx, cy, rr - 1, cols[1]);
      for (const [cx, cy, rr] of lumps) PX.circle(x, cx - rr * 0.3, cy - rr * 0.35, Math.max(1, rr * 0.45), cols[2]);
      out.push(c);
    }
    return out;
  }
  // 세로 안개 띠 (반해상도 높이). stops = [[위치, 진하기], ...]
  static hazeStrip(rgb, stops) {
    const H = CFG.VIEW_H / 2, [c, x] = U.makeCanvas(1, H);
    const g = x.createLinearGradient(0, 0, 0, H);
    for (const [o, a] of stops) g.addColorStop(o, `rgba(${rgb},${a})`);
    x.fillStyle = g;
    x.fillRect(0, 0, 1, H);
    return c;
  }
  static redVignette() {
    const [c, x] = U.makeCanvas(CFG.VIEW_W, CFG.VIEW_H);
    const g = x.createRadialGradient(480, 270, 220, 480, 270, 600);
    g.addColorStop(0, 'rgba(200,20,30,0)');
    g.addColorStop(1, 'rgba(200,20,30,0.6)');
    x.fillStyle = g;
    x.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);
    return c;
  }
}
