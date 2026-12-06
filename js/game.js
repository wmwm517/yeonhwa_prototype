'use strict';
// ─────────────────────────────────────────────────────────────
// 게임 루프 · 카메라 · 전투 판정 · 상태 (title / play / paused / dead / clear)
// ─────────────────────────────────────────────────────────────
const G = {
  state: 'title', ready: false, loadError: null,
  time: 0, last: 0, timeScale: 1, hitStop: 0, shakeT: 0, god: false,
  cam: { x: 0, look: 0 }, view: { x: 0, y: 0 }, mouseWorld: { x: 0, y: 0 },
  enemies: [], fireZones: [], checkpoint: 0, hintsShown: new Set(), stats: null, clearT: 0, cleared: false,
  mapIndex: 0, map: null, levels: [], titleHover: -1,
  mode: null,                       // 맵 고유 진행 규칙 (맵 4: EscapeMode — 잠입·탈출)
  deadReason: 'hp', failT: 0,       // 실패 사유: 'hp'(쓰러짐) · 'time'(해시계 종료)

  init() {
    this.stage = document.getElementById('stage');
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.hud = new HUD(document.getElementById('hud'));
    Input.init(this.stage);
    const unlock = () => SFX.init();
    window.addEventListener('mousedown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('resize', () => this.resize());
    this.resize();
    ASSETS.load()
      .then(() => {
        this.smoke = new Smoke();
        this.fx = new FX();
        this.player = new Player(0, 0);
        const q = /[?&]map=(\d+)/.exec(location.search);   // index.html?map=2 → 2번 맵
        this.loadMap(q ? U.clamp(Number(q[1]) - 1, 0, MAPS.length - 1) : 0);
        this.ready = true;
        if (/autostart/.test(location.search)) this.start();
      })
      .catch((err) => { this.loadError = err.message; console.error(err); });
    requestAnimationFrame((t) => this.frame(t));
  },

  resize() {
    const ww = window.innerWidth, wh = window.innerHeight;
    let w = ww, h = Math.round((ww * 9) / 16);
    if (h > wh) { h = wh; w = Math.round((wh * 16) / 9); }
    this.stage.style.width = w + 'px';
    this.stage.style.height = h + 'px';
    const dpr = window.devicePixelRatio || 1;
    this.hud.resize(Math.round(w * dpr), Math.round(h * dpr));
  },

  // 맵 불러오기 — 배경은 맵마다 처음 한 번만 만들고 다시 쓴다
  loadMap(i) {
    this.mapIndex = i;
    this.map = MAPS[i];
    if (!this.levels[i]) this.levels[i] = new this.map.Level(this.map);
    this.level = this.levels[i];
    this.resetAll();
  },

  // 타이틀에서 맵 고르기 (배경이 고른 맵으로 바뀐다)
  selectMap(i) {
    const n = MAPS.length;
    i = ((i % n) + n) % n;
    if (i === this.mapIndex) return;
    this.loadMap(i);
    SFX.select();
  },

  // 플레이 중 1~3 키: 해당 맵 처음부터
  switchMap(i) {
    this.player.stopSpray();
    this.loadMap(i);
    this.state = 'play';
    this.hud.showBanner(this.map.name, this.map.sub, 2.2);
    Input.consume();
  },

  resetAll() {
    const M = this.map;
    this.enemies = M.spawns.map((s) => new Guard(s));
    this.level.torches.forEach((t) => t.reset());
    this.level.resetCrumbles();
    this.deadReason = 'hp';
    this.failT = 0;
    this.smoke.clear();
    this.fx.clear();
    this.fireZones = [];
    this.checkpoint = 0;
    this.player.spawn(M.checkpoints[0], M.groundY);
    this.player.mode = CFG.START_MODE;
    this.cam.look = 0;
    this.cam.x = this.targetCamX();
    this.stats = { kills: 0, executes: 0, fireKills: 0, hurts: 0, time: 0, maxChain: 0, chain: 0, chainT: 0 };
    this.hintsShown = new Set();
    this.clearT = 0; this.cleared = false;
    this.hitStop = 0; this.shakeT = 0; this.graceT = 0;
    this.mode = M.Mode ? new M.Mode(this) : null;
  },

  start() {
    SFX.init();
    this.state = 'play';
    this.hud.showBanner(this.map.name, this.map.sub, 2.6);
    this.hud.setTip(this.mode ? this.mode.startTip : '좌클릭을 누르고 있으면 연막 분사 · Q로 낫 모드 전환', this.mode ? 8 : 6);
    Input.consume();
  },

  respawn() {
    const cx = this.map.checkpoints[this.checkpoint];
    const mode = this.player.mode;
    this.player.spawn(cx, this.map.groundY);
    this.player.mode = mode;
    if (this.mode) this.mode.reset(true);   // S-10 탈출 실패 → 증기기관 직전에서 파괴부터 다시
    else for (const e of this.enemies) if (!e.dead) e.reset();
    this.deadReason = 'hp';
    this.failT = 0;
    this.smoke.clear();
    this.fireZones = [];
    this.level.torches.forEach((t) => t.reset());
    this.cam.look = 0;
    this.cam.x = this.targetCamX();
    this.player.iframe = 1.5;
    this.graceT = 2.0;   // 부활 직후 잠깐 발각되지 않음
    this.state = 'play';
    this.hud.showBanner('다시 일어선다', null, 1.6);
  },

  aliveCount() { return this.enemies.reduce((n, e) => n + (e.dead ? 0 : 1), 0); },
  attackers() { return this.enemies.reduce((n, e) => n + (!e.dead && e.atk ? 1 : 0), 0); },
  addShake(a) { this.shakeT = Math.min(1, this.shakeT + a); },
  addHitStop(t) { this.hitStop = Math.max(this.hitStop, t); },
  targetCamX() {
    return U.clamp(this.player.x + this.cam.look - CFG.VIEW_W / 2, 0, this.level.width - CFG.VIEW_W);
  },

  // ── 루프 ───────────────────────────────────────────────
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const raw = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    if (!this.ready) { this.renderLoading(); Input.endFrame(); return; }
    this.handleKeys();
    if (this.state === 'play' || this.state === 'dead') {
      if (this.hitStop > 0) { this.hitStop -= raw; this.updateCamera(raw, true); }
      else this.update(Math.min(raw * this.timeScale, 1 / 30));
    } else if (this.state === 'title') {
      this.time += raw;
      this.level.torches.forEach((t) => t.update(raw));
    }
    this.hud.update(raw, this);
    this.render();
    Input.endFrame();
  },

  mapKey() {
    for (let i = 0; i < MAPS.length && i < 9; i++) {
      if (Input.key('Digit' + (i + 1)) || Input.key('Numpad' + (i + 1))) return i;
    }
    return -1;
  },

  handleKeys() {
    const I = Input;
    if (this.state === 'title') { this.handleTitle(); return; }
    if (I.hit('pause')) {
      if (this.state === 'play') { this.state = 'paused'; this.player.stopSpray(); }
      else if (this.state === 'paused') { this.state = 'play'; I.consume(); return; }
    }
    const mk = this.mapKey();
    if (mk >= 0) { this.switchMap(mk); return; }
    if (I.key('KeyR')) {
      this.resetAll();
      this.state = 'play';
      this.hud.showBanner(this.map.name, this.map.sub, 2.2);
      I.consume();
      return;
    }
    if (I.key('KeyH')) this.hud.showHints = !this.hud.showHints;
    if (I.key('KeyU')) this.hud.visible = !this.hud.visible;
    if (I.key('KeyG')) this.god = !this.god;
    if (I.key('KeyT')) this.timeScale = this.timeScale < 1 ? 1 : 0.4;
    if (I.key('KeyM')) SFX.toggleMute();
    if (I.key('KeyF')) {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => {});
    }
    if (I.key('KeyN') && (this.state === 'play' || this.state === 'clear')) this.spawnAtCursor();
    if (this.state === 'clear' && (I.key('Enter') || I.key('NumpadEnter'))) { this.state = 'play'; I.consume(); }
  },

  // 타이틀 = 스테이지 선택: ← → / A D 고르기, 1~3 바로 시작, 카드에 마우스를 올리면 선택
  handleTitle() {
    const I = Input;
    const mk = this.mapKey();
    if (mk >= 0) { this.selectMap(mk); this.start(); return; }
    if (I.key('ArrowLeft') || I.key('KeyA')) this.selectMap(this.mapIndex - 1);
    if (I.key('ArrowRight') || I.key('KeyD')) this.selectMap(this.mapIndex + 1);
    const hover = this.hud.cardAt(I.mouse.sx, I.mouse.sy);
    if (hover !== this.titleHover) {
      this.titleHover = hover;   // 마우스가 다른 카드로 옮겨 갈 때만 고른다 (키보드 선택을 덮어쓰지 않도록)
      if (hover >= 0) this.selectMap(hover);
    }
    if (I.mouse.pressed || I.key('Enter') || I.key('NumpadEnter') || I.key('Space')) this.start();
  },

  update(dt) {
    this.time += dt;
    if (this.graceT > 0) this.graceT -= dt;
    if (this.state === 'play') this.stats.time += dt;
    this.mouseWorld.x = this.cam.x + Input.mouse.x;
    this.mouseWorld.y = Input.mouse.y;
    const P = this.player;

    P.update(dt, this);
    for (const e of this.enemies) if (!e.removed) e.update(dt, this);
    Guard.separate(this.enemies, dt);
    this.smoke.update(dt, this.level, this.fx);

    // C-13 횃불 점화: 연기가 불꽃에 닿으면 폭발
    for (const t of this.level.torches) {
      t.update(dt);
      if (t.lit && this.smoke.touching(t.x, t.fy, 12)) this.explodeTorch(t);
      if (t.lit && Math.random() < dt * 3) this.fx.embers(t.x, t.fy - 8, 1, 4);
    }
    this.updateFire(dt);
    this.fx.update(dt, this.level);
    this.level.update(dt, this);   // 바닥 증기 · 무너지는 마루 · 맵 고유 환경 연출
    if (this.mode) this.mode.update(dt);

    const cps = this.map.checkpoints;
    for (let i = this.checkpoint + 1; i < cps.length; i++) {
      if (P.x >= cps[i] && !P.dead) { this.checkpoint = i; this.fx.popup('체크포인트', P.x, P.y - 130, '#c9a04a', 0.7); }
    }
    for (const h of this.map.hints) {
      const passed = this.map.dir < 0 ? P.x < h.x : P.x > h.x;   // 맵 4는 오른쪽 → 왼쪽으로 진행
      if (!this.hintsShown.has(h.x) && passed && (!h.phase || (this.mode && this.mode.phase === h.phase))) {
        this.hintsShown.add(h.x);
        this.hud.setTip(h.text, 6);
      }
    }

    const S = this.stats;
    if (S.chainT > 0) { S.chainT -= dt; if (S.chainT <= 0) S.chain = 0; }

    if (this.state === 'dead') {
      if (this.deadReason !== 'hp') this.failT += dt;
      if ((this.deadReason === 'hp' ? P.deadT : this.failT) > CFG.RESPAWN_DELAY) this.respawn();
    }
    if (!this.mode && this.state === 'play' && !this.cleared && this.aliveCount() === 0) {
      this.clearT += dt;
      if (this.clearT > 1.4) { this.cleared = true; this.state = 'clear'; P.stopSpray(); }
    }
    this.updateCamera(dt, false);
  },

  updateCamera(dt, frozen) {
    if (!frozen) {
      this.cam.look = U.damp(this.cam.look, this.player.facing * 70, 2.2, dt);
      this.cam.x = U.damp(this.cam.x, this.targetCamX(), 6, dt);
    }
    this.shakeT = Math.max(0, this.shakeT - dt * 1.6);
  },

  // ── 전투 판정 ──────────────────────────────────────────
  playerAttack(p, atk) {
    const A = ATTACKS[atk.step];
    const hb = { x: p.facing > 0 ? p.x - 10 : p.x + 10 - A.reach, y: p.y - A.height - 6, w: A.reach, h: A.height + 6 };
    for (const e of this.enemies) {
      if (e.dead || atk.hits.has(e) || !U.overlap(hb, e.hurtbox())) continue;
      atk.hits.add(e);
      this.hitEnemy(e, atk.step, p);
    }
  },

  hitEnemy(e, step, p) {
    const A = ATTACKS[step];
    const wasConfused = e.confused;
    let dmg = A.dmg, execute = false;
    if (wasConfused) {
      const ex = CFG.CONFUSED_EXECUTE;
      if (ex === 'any' || (ex === 'finisher' && A.finisher)) execute = true;   // C-22 일격 처치
      else dmg *= CFG.CONFUSED_DAMAGE_MULT;                                   // C-22 추가 피해
    }
    if (execute) dmg = e.hp + 1;
    e.takeHit(dmg, p.facing, A, execute, this);
    const hx = e.x - p.facing * 4, hy = e.y - 58;
    this.fx.impact(hx, hy, step === 3 ? 1.4 : 1);
    this.fx.sparks(hx, hy, step === 3 ? 18 : 10, p.facing, ['#ffffff', '#ffd0c0', '#ff4a4a', '#b81e36'], step === 3 ? 420 : 320);
    this.fx.light(hx, hy, 70, 'white', 0.12, 0.6);
    const S = this.stats;
    S.chain++; S.chainT = 1.6; S.maxChain = Math.max(S.maxChain, S.chain);
    if (execute) {
      this.addHitStop(0.16); this.addShake(0.6);
      this.fx.screenFlash('#ffffff', 0.1, 0.22);
      this.fx.ring(hx, hy, 6, 70, 0.3, '#ff6a5a', 3);
      this.fx.popup('일격', e.x, e.y - 120, '#ff7a6a', 1.25);
      SFX.execute();
    } else {
      this.addHitStop(A.hitstop); this.addShake(A.shake);
      SFX.hit(step === 3);
      if (wasConfused) this.fx.popup('×2', e.x, e.y - 118, '#d8c0f0', 0.8);
    }
  },

  explodeTorch(t) {
    t.lit = false;
    t.cd = CFG.TORCH_COOLDOWN;
    const x = t.x, y = t.fy;
    this.smoke.igniteNear(x, y, 40);
    for (const e of this.enemies) {
      if (e.dead || U.dist(x, y, e.x, e.y - 50) > CFG.BLAST_RADIUS) continue;
      const dir = e.x >= x ? 1 : -1;
      e.flashT = 0.12;
      e.damage(CFG.BLAST_DAMAGE, this, 'fire');
      e.applyFire(this, 0);
      e.vx = dir * (e.dead ? 380 : 320);
      e.vy = e.dead ? -300 : -220;
      if (!e.dead) { e.stagger = 0.4; e.atk = null; }
    }
    const P = this.player;
    if (CFG.FIRE_HURTS_PLAYER && !P.dead && U.dist(x, y, P.x, P.y - 55) < CFG.BLAST_RADIUS * 0.85) {
      P.takeDamage(CFG.BLAST_PLAYER_DAMAGE, x, this, 'fire');
    }
    this.fireZones.push({ x, y: t.y, w: 120, t: 0, dur: CFG.FIREZONE_TIME });
    this.fx.ring(x, y, 8, CFG.BLAST_RADIUS + 20, 0.35, '#ffd890', 3);
    this.fx.ring(x, y, 4, CFG.BLAST_RADIUS * 0.6, 0.25, '#ffffff', 2);
    this.fx.burst(x, y, 40, ['#fff2b8', '#ffd25a', '#ff9a34', '#e0502a'], 420);
    this.fx.debris(x, y + 4, 12);
    this.fx.flames(x, y, 18, 26);
    this.fx.embers(x, y, 20, 30);
    this.fx.steam(x, y - 10, 10, { c: '#3a2a36', a: 0.6, smin: 40, smax: 160, r1: 22, lmin: 0.8, lmax: 1.4, rise: 40 });
    this.fx.light(x, y, 260, 'orange', 0.6, 0.95);
    this.fx.screenFlash('#ffd8a0', 0.22, 0.5);
    this.fx.popup('점화', x, y - 40, '#ffb04a', 1.1);
    this.addShake(0.75);
    this.addHitStop(0.07);
    SFX.explosion();
    SFX.ignite();
  },

  updateFire(dt) {
    const P = this.player;
    for (const q of this.smoke.burning()) {
      for (const e of this.enemies) {
        if (e.dead) continue;
        const dx = e.x - q.x, dy = e.y - 50 - q.y, r = q.r + 10;
        if (dx * dx + dy * dy < r * r) e.applyFire(this);
      }
      if (CFG.FIRE_HURTS_PLAYER && !P.dead) {
        const dx = P.x - q.x, dy = P.y - 55 - q.y, r = q.r * 0.75;
        if (dx * dx + dy * dy < r * r) P.takeDamage(CFG.FIRE_PLAYER_DAMAGE, q.x, this, 'fire');
      }
    }
    for (let i = this.fireZones.length - 1; i >= 0; i--) {
      const z = this.fireZones[i];
      z.t += dt;
      if (z.t > z.dur) { this.fireZones.splice(i, 1); continue; }
      const fade = 1 - z.t / z.dur;
      const hb = { x: z.x - z.w / 2, y: z.y - 46 * fade - 10, w: z.w, h: 46 * fade + 10 };
      for (const e of this.enemies) if (!e.dead && U.overlap(hb, e.hurtbox())) e.applyFire(this);
      if (CFG.FIRE_HURTS_PLAYER && !P.dead && U.overlap(hb, P.hurtbox())) P.takeDamage(CFG.FIRE_PLAYER_DAMAGE, z.x, this, 'fire');
      if (Math.random() < dt * 40 * fade) this.fx.flames(z.x + U.rand(-z.w / 2, z.w / 2), z.y - 4, 1, 2);
      if (Math.random() < dt * 8) this.fx.embers(z.x, z.y - 20, 1, z.w / 2);
    }
  },

  onEnemyKilled(e, kind) {
    const S = this.stats;
    S.kills++;
    if (kind === 'fire') S.fireKills++;
    if (kind === 'execute') S.executes++;
  },
  onPlayerHurt() { this.stats.hurts++; },
  onPlayerDeath() { this.state = 'dead'; this.deadReason = 'hp'; },

  // HP가 아닌 이유로 실패 (해시계 종료 등) — 연호는 제자리에 붙잡히고, 잠시 뒤 체크포인트에서 다시
  fail(reason) {
    if (this.state !== 'play') return;
    const P = this.player;
    this.state = 'dead';
    this.deadReason = reason;
    this.failT = 0;
    P.stopSpray();
    P.locked = true;
    P.iframe = 99;
  },

  // 맵 고유 목표를 이뤘을 때 (맵 4: 정문 도착)
  clearStage() {
    this.cleared = true;
    this.state = 'clear';
    this.player.stopSpray();
  },

  spawnAtCursor() {
    const L = this.level;
    const x = U.clamp(this.mouseWorld.x, L.minX + 30, L.maxX - 30);
    const s = L.surfaceBelow(x, this.mouseWorld.y);
    const patrol = s.plat
      ? [Math.max(s.plat.x1 + 16, x - 100), Math.min(s.plat.x2 - 16, x + 100)]
      : [Math.max(L.minX + 20, x - 130), Math.min(L.maxX - 20, x + 130)];
    this.enemies.push(new Guard({ x, y: s.y, patrol, facing: this.player.x < x ? -1 : 1 }));
    this.fx.steam(x, s.y - 40, 14, { c: '#e0d4e0', a: 0.6, smin: 40, smax: 140, r1: 16 });
    this.cleared = false;
    this.clearT = 0;
  },

  // ── 그리기 ─────────────────────────────────────────────
  render() {
    const ctx = this.ctx, L = this.level, t = this.time, P = this.player;
    const s = this.shakeT * this.shakeT;
    const sx = Math.round((Math.random() * 2 - 1) * 10 * s), sy = Math.round((Math.random() * 2 - 1) * 7 * s);
    const camX = Math.round(this.cam.x);
    this.view.x = camX - sx;
    this.view.y = -sy;
    const onScreen = (x) => x > camX - 160 && x < camX + CFG.VIEW_W + 160;

    ctx.save();
    ctx.translate(Math.round(sx * 0.5), Math.round(sy * 0.5));
    L.drawBackground(ctx, camX, t);
    ctx.restore();

    ctx.save();
    ctx.translate(-camX + sx, sy);
    if (this.mode) this.mode.renderBack(ctx, camX - sx, -sy);   // 맵 4: 건물 뒤로 피어오르는 연기
    L.drawWorld(ctx, camX, t);
    for (const e of this.enemies) if (!e.removed && onScreen(e.x)) this.drawShadow(ctx, e);
    if (!P.dead) this.drawShadow(ctx, P);
    for (const e of this.enemies) if (!e.removed && e.dead && onScreen(e.x)) e.render(ctx);
    for (const e of this.enemies) if (!e.removed && !e.dead && onScreen(e.x)) e.render(ctx);
    this.fx.renderGhosts(ctx);
    P.render(ctx);
    if (this.mode) this.mode.renderFront(ctx, camX, t);   // 증기 분출 · 숨은 자리 앞모습 · 병사 등롱
    ctx.restore();

    this.smoke.render(ctx, camX - sx, -sy, P.dead ? null : P);
    if (this.mode) this.mode.renderFog(ctx, camX - sx, -sy);   // S-04 궁궐을 채운 연기 (연호 주변은 걷힌다)

    ctx.save();
    ctx.translate(-camX + sx, sy);
    // 가독성: 연막 속 적은 실루엣으로 비친다 (기획 피드백 #4)
    for (const e of this.enemies) if (!e.removed && !e.dead && e.confusedT > 0 && onScreen(e.x)) e.render(ctx, 0.55, true);
    if (this.mode) this.mode.renderSilhouettes(ctx, onScreen);
    if (!P.dead && this.smoke.contains(P.x, P.y - 60)) P.render(ctx, true);
    ctx.restore();

    this.smoke.renderFire(ctx, camX - sx, -sy);

    ctx.save();
    ctx.translate(-camX + sx, sy);
    this.drawFireZones(ctx, t);
    this.fx.render(ctx);
    for (const e of this.enemies) if (!e.removed && onScreen(e.x)) e.renderOverlay(ctx, t);
    ctx.globalCompositeOperation = 'lighter';
    L.drawLights(ctx, camX, t);
    if (this.mode) this.mode.renderLights(ctx, camX, t);   // 병사 등불 시야 · 경보등 · 증기기관 · 출구
    for (const e of this.enemies) if (!e.removed && onScreen(e.x)) e.renderLights(ctx);
    P.renderLights(ctx);
    this.smoke.renderFireLights(ctx);
    for (const z of this.fireZones) {
      ctx.globalAlpha = 0.55 * (1 - z.t / z.dur);
      ctx.drawImage(ASSETS.glow.orange, z.x - 100, z.y - 120, 200, 200);
    }
    ctx.globalAlpha = 1;
    this.fx.renderLights(ctx);
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();

    ctx.drawImage(L.vignette, 0, 0);
    if (this.mode) this.mode.renderScreen(ctx, t);   // 경보의 붉은 맥동
    this.fx.renderFlash(ctx);
    this.hud.render(this);
  },

  drawShadow(ctx, b) {
    const s = this.level.surfaceBelow(b.x, b.y);
    const h = s.y - b.y;
    const w = Math.max(10, 32 - h * 0.08);
    ctx.globalAlpha = U.clamp(0.42 - h / 600, 0.1, 0.42);
    PX.rect(ctx, b.x - w / 2, s.y - 2, w, 3, '#120a14');
    PX.rect(ctx, b.x - w / 2 + 3, s.y - 3, w - 6, 5, '#120a14');
    ctx.globalAlpha = 1;
  },

  drawFireZones(ctx, t) {
    for (const z of this.fireZones) {
      const fade = 1 - z.t / z.dur;
      for (let x = z.x - z.w / 2; x < z.x + z.w / 2; x += 3) {
        const edge = 1 - Math.abs(x - z.x) / (z.w / 2);
        const h = (8 + edge * 30 + Math.sin(t * 17 + x * 0.7) * 6 + Math.sin(t * 9 + x * 0.3) * 4) * fade;
        if (h < 2) continue;
        PX.rect(ctx, x, z.y - h, 3, h, '#c8401e');
        PX.rect(ctx, x, z.y - h * 0.66, 3, h * 0.66, '#f08a2a');
        PX.rect(ctx, x + 1, z.y - h * 0.33, 2, h * 0.33, '#ffd25a');
      }
    }
  },

  renderLoading() {
    const ctx = this.ctx;
    ctx.fillStyle = '#0c0712';
    ctx.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);
    ctx.fillStyle = '#f3e2cc';
    ctx.font = '16px serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.loadError || '불러오는 중…', CFG.VIEW_W / 2, CFG.VIEW_H / 2);
  },
};

window.addEventListener('load', () => G.init());
