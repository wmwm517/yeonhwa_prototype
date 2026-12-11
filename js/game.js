'use strict';
// ─────────────────────────────────────────────────────────────
// 게임 루프 · 카메라 · 전투 판정 · 상태 (menu / enter / play / paused / dead / exit / trans — js/flow.js 머리말)
//  스테이지 입장 · 퇴장 컷신 · 출구 문 · 화면 전환 · 메인 화면 · ESC 메뉴는 js/flow.js가 G에 덧붙인다
// ─────────────────────────────────────────────────────────────
const G = {
  state: 'trans', ready: false, loadError: null,
  time: 0, last: 0, timeScale: 1, hitStop: 0, shakeT: 0, god: false,
  cam: { x: 0, y: 0, look: 0, lookY: 0 }, view: { x: 0, y: 0, z: 1, cx: 480, cy: 270 }, mouseWorld: { x: 0, y: 0 }, zoomTf: '',
  enemies: [], fireZones: [], checkpoint: 0, hintsShown: new Set(), stats: null, clearT: 0,
  mapIndex: 0, map: null, levels: [],
  mode: null,                       // 맵 고유 진행 규칙 (맵 4: EscapeMode — 잠입·탈출)
  deadReason: 'hp', failT: 0,       // 실패 사유: 'hp'(쓰러짐) · 'time'(해시계 종료) · 'fall'(골목 틈)
  reviveT: 99,                      // 체크포인트에서 다시 선 뒤 흐른 시간 (사망 장막이 걷히는 데 쓴다)

  init() {
    this.stage = document.getElementById('stage');
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    Post.init(this.stage, this.canvas);   // 화면 후처리 셰이더 (못 쓰면 원래 캔버스를 그대로 보여 준다)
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
        // 처음 실행: 메인 화면 없이 곧바로 맵 1 입장 컷신 (index.html?map=2 → 2번 맵부터 · ?autostart → 컷신 없이 바로 플레이)
        const q = /[?&]map=(\d+)/.exec(location.search);
        this.boot(q ? U.clamp(Number(q[1]) - 1, 0, MAPS.length - 1) : 0);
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
    Post.resize(Math.round(w * dpr), Math.round(h * dpr));
  },

  // 맵 불러오기 — 배경은 맵마다 처음 한 번만 만들고 다시 쓴다 (맵에 들어가는 길은 flow.js enterStage · enterMenu)
  loadMap(i) {
    this.mapIndex = i;
    this.map = MAPS[i];
    if (!this.levels[i]) this.levels[i] = new this.map.Level(this.map);
    this.level = this.levels[i];
    this.resetAll();
  },

  resetAll() {
    const M = this.map;
    this.enemies = M.spawns.map((s) => new Guard(s)).concat((M.flyers || []).map((s) => new Flyer(s)));   // 맵 6: 기계 해동청
    // 구역: 관문 몇 개 너머에 있는가 (관문 i는 구역 0..i의 적이 다 쓰러지면 열린다)
    for (const e of this.enemies) e.zone = e.spawn && e.spawn.zone != null ? e.spawn.zone : this.level.zoneOf(e.x);
    this.level.resetZoneGates();
    this.makeDoors();   // 입구 · 출구 문 (닫힘)
    this.scene = null;
    this.level.torches.forEach((t) => t.reset());
    this.level.resetCrumbles();
    this.deadReason = 'hp';
    this.failT = 0;
    this.reviveT = 99;
    this.smoke.clear();
    this.fx.clear();
    this.fireZones = [];
    this.checkpoint = 0;
    this.player.spawn(this.cpX(M.checkpoints[0]), this.cpY(M.checkpoints[0]));
    this.snapCamera();
    this.stats = { kills: 0, executes: 0, fireKills: 0, hurts: 0, time: 0, maxChain: 0, chain: 0, chainT: 0,
      smokeKills: 0, link: 0, linkT: 0, maxLink: 0, alarms: 0, blows: 0 };   // link: 연막 連鎖 (지금 몇 連鎖째인지 · 남은 시간)
    this.alarm = { caller: null, waves: 0, armed: true, quietT: 0 };  // 경보 · 증원 (맵 1~3)
    this.hintsShown = new Set();
    this.clearT = 0;
    this.hitStop = 0; this.shakeT = 0; this.graceT = 0;
    this.mode = M.Mode ? new M.Mode(this) : null;
  },

  respawn() {
    const fell = this.deadReason === 'fall';
    if (fell && CFG.FALL_RESPAWN === 'start') this.checkpoint = 0;   // 맵 6: 골목 틈에 떨어지면 처음 지붕부터
    const cp = this.map.checkpoints[this.checkpoint];
    this.player.spawn(this.cpX(cp), this.cpY(cp));
    if (this.mode) {
      this.mode.reset(true);   // S-10 탈출 실패 → 증기기관 직전에서 파괴부터 다시 (정문도 다시 닫힌다)
      if (this.doors.exit) this.doors.exit.close(true);
    } else {
      this.enemies = this.enemies.filter((e) => e.dead || !e.reinforce);   // 달려온 증원은 물러간다 (쓰러뜨린 병사는 그대로)
      for (const e of this.enemies) if (!e.dead) e.reset();
      this.level.resetCrumbles();   // 무너진 마루도 다시 놓인다 (열린 관문은 그대로)
    }
    if (this.alarm.caller) this.alarm.caller = null;
    this.alarm.armed = true; this.alarm.quietT = 0;
    this.deadReason = 'hp';
    this.failT = 0;
    this.smoke.clear();
    this.fireZones = [];
    this.level.torches.forEach((t) => t.reset());
    this.snapCamera();
    // 다시 일어선다: 어둠 속에서 웅크렸다 일어서는 동안(REVIVE_TIME) 장막이 걷힌다 (안내 글자는 없다)
    const P = this.player;
    P.reviveT = CFG.REVIVE_TIME;
    P.anim.play('respawn', true);
    P.iframe = CFG.REVIVE_TIME + 1.5;
    this.graceT = CFG.REVIVE_TIME + 2.0;   // 부활 직후 잠깐 발각되지 않음
    this.reviveT = 0;
    this.hud.banner = null;
    this.state = 'play';
  },

  // 사망 · 리스폰 장막 (hud.drawVeil): e 0..1 (1 = 온통 어둠) · 연호 가슴 쪽으로 조여 들고 거기서 풀린다
  //  쓰러짐 · 해시계 종료: VEIL_START초부터 다시 서기 0.25초 전까지 짙어진다 · 골목 틈: 떨어지자마자
  //  다시 선 뒤: VEIL_OPEN초에 걸쳐 걷힌다 — 처음엔 빠르게(어둠 속 연호 둘레가 먼저 밝아져 무릎 꿇은 모습이 보인다), 끝은 천천히
  //  dim: 화면 전체가 가라앉은 정도 (비네트와 따로 — 다시 설 때는 더 빨리 걷힌다)
  veil() {
    const P = this.player;
    let e = 0, dim = 0;
    if (this.state === 'dead') {
      const fell = this.deadReason === 'fall';
      const t = this.deadReason === 'hp' ? P.deadT : this.failT;
      const t0 = fell ? 0.05 : CFG.VEIL_START, t1 = (fell ? CFG.FALL_RESPAWN_DELAY : CFG.RESPAWN_DELAY) - 0.25;
      e = U.smooth01(U.clamp((t - t0) / (t1 - t0), 0, 1));
      dim = Math.pow(e, 1.8);
    } else if (this.reviveT < CFG.VEIL_OPEN && this.state !== 'menu') {
      e = Math.pow(1 - U.clamp(this.reviveT / CFG.VEIL_OPEN, 0, 1), 2.2);
      dim = Math.pow(e, 2.4);
    }
    return e > 0.001 ? { e, dim, x: P.x, y: P.y - 56 } : null;
  },

  aliveCount() { return this.enemies.reduce((n, e) => n + (e.dead ? 0 : 1), 0); },
  attackers() { return this.enemies.reduce((n, e) => n + (!e.dead && e.atk ? 1 : 0), 0); },
  addShake(a) { this.shakeT = Math.min(1, this.shakeT + a); },
  addHitStop(t) { this.hitStop = Math.max(this.hitStop, t); },
  // 체크포인트: 숫자면 맨 아래 바닥의 x, { x, y }면 그 층 (세로로 긴 맵)
  cpX(c) { return typeof c === 'number' ? c : c.x; },
  cpY(c) { return typeof c === 'number' ? this.map.groundY : c.y; },
  snapCamera() {
    this.cam.look = 0; this.cam.lookY = 0;
    this.cam.x = this.targetCamX();
    this.cam.y = this.targetCamY();
  },
  // 세로: 발을 화면 위에서 CAM_FEET_Y에 둔다. 빠르게 떨어질 때는 아래를 더 보여 준다 (화면 높이 맵은 늘 0)
  targetCamY() {
    const L = this.level;
    if (!L.tall) return 0;
    return U.clamp(this.player.y - CFG.CAM_FEET_Y + this.cam.lookY, 0, L.height - CFG.VIEW_H);
  },
  targetCamX() {
    const lock = this.mode && this.mode.camLock;   // 맵 5: 쇠문이 닫히면 카메라가 좁은 결투장 가운데에 묶인다
    if (lock != null) return U.clamp(lock - CFG.VIEW_W / 2, 0, this.level.width - CFG.VIEW_W);
    return U.clamp(this.player.x + this.cam.look - CFG.VIEW_W / 2, 0, this.level.width - CFG.VIEW_W);
  },

  // ── 루프 ───────────────────────────────────────────────
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const raw = Math.min(0.05, (now - (this.last || now)) / 1000);
    this.last = now;
    if (!this.ready) { this.renderLoading(); Post.render(this, raw); Input.endFrame(); return; }
    this.handleKeys();
    this.updateWipe(raw);   // 화면 전환은 실제 시간으로 (js/flow.js)
    let frozen = false;   // 히트스톱: 게임이 멈춰 이번 프레임의 조작 입력을 읽지 않았다 → 지우지 않고 남긴다
    const st = this.state;
    if (st === 'play' || st === 'dead' || st === 'enter' || st === 'exit') {
      if (this.hitStop > 0) { this.hitStop -= raw; this.updateCamera(raw, true); frozen = true; }
      else this.update(Math.min(raw * this.timeScale, 1 / 30));
    } else if (st === 'menu') {   // 메인 화면: 세계는 멈춰 있고 횃불만 일렁인다
      this.time += raw;
      this.level.torches.forEach((t) => t.update(raw));
    }
    const cut = st === 'enter' || st === 'exit' || st === 'trans';   // 입장 · 퇴장 컷신 시네마틱 바
    this.flowK = U.approach(this.flowK, cut ? 1 : 0, raw * 2.6);
    this.hud.update(raw, this);
    SFX.update(this, raw);   // 음악 · 환경음 · 믹스가 지금 상태를 따라간다 (js/audio.js)
    this.fx.tickScreen(raw);   // 색수차 · 타격 줌 · 임팩트 프레임은 히트스톱 중에도 실제 시간으로 줄어든다
    this.render();
    Post.render(this, raw);
    Input.endFrame(frozen);
  },

  mapKey() {
    for (let i = 0; i < MAPS.length && i < 9; i++) {
      if (Input.key('Digit' + (i + 1)) || Input.key('Numpad' + (i + 1))) return i;
    }
    return -1;
  },

  // 상태마다 받는 입력 (js/flow.js 머리말). M 음소거 · F 전체 화면은 언제나
  handleKeys() {
    const I = Input;
    if (I.key('KeyM')) SFX.toggleMute();
    if (I.key('KeyF')) {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => {});
    }
    if (this.wipe) return;   // 화면 전환 중: 다른 입력은 받지 않는다
    if (this.state === 'menu') { this.handleMenu(); return; }
    if (this.state === 'paused') { this.handlePause(); return; }
    if (this.state !== 'play' && this.state !== 'dead') return;   // 입장 · 퇴장 컷신
    if (I.hit('pause')) { this.pause(); return; }
    // 촬영용 (ESC 메뉴 아래쪽에 적어 둔다)
    const mk = this.mapKey();
    if (mk >= 0) { this.goToStage(mk); return; }   // 숫자 키: 스테이지 선택과 같은 길 (화면 전환 · 입장 컷신)
    if (I.key('KeyR')) {   // 이 맵 처음부터 (컷신 없이 곧바로)
      this.resetAll();
      this.state = 'play';
      this.hud.clearMessages();
      this.hud.showBanner(this.map.name, this.map.sub, 2.2);
      I.consume();
      return;
    }
    if (I.key('KeyH')) this.hud.showHints = !this.hud.showHints;
    if (I.key('KeyU')) this.hud.visible = !this.hud.visible;
    if (I.key('KeyG')) this.god = !this.god;
    if (I.key('KeyT')) this.timeScale = this.timeScale < 1 ? 1 : 0.4;
    if (I.key('KeyN') && this.state === 'play') this.spawnAtCursor();
  },

  update(dt) {
    this.time += dt;
    if (this.state === 'play') this.reviveT += dt;
    if (this.graceT > 0) this.graceT -= dt;
    if (this.state === 'play') this.stats.time += dt;
    this.mouseWorld.x = this.cam.x + Input.mouse.x;
    this.mouseWorld.y = this.cam.y + Input.mouse.y;
    const P = this.player, play = this.state === 'play';

    P.update(dt, this);
    for (const e of this.enemies) if (!e.removed) e.update(dt, this);
    Guard.separate(this.enemies, dt, this.level);
    if (this.level.pits.length) this.updateFalls();   // 맵 6: 골목 틈으로 떨어진 연호 · 적
    this.smoke.update(dt, this.level, this.fx);

    // C-13 횃불 점화: 연기가 불꽃에 닿으면 폭발
    for (const t of this.level.torches) {
      t.update(dt);
      if (t.lit && this.smoke.touching(t.x, t.fy, 12)) this.explodeTorch(t);
      if (t.lit && Math.random() < dt * 3) this.fx.embers(t.x, t.fy - 8, 1, 4);
    }
    // 점화할 수 있는 횃불에 표시가 켜진다 (컷신 중에는 끈다)
    const markOn = !P.dead && !(this.mode && this.mode.cineCam);
    this.torchMark = U.damp(this.torchMark || 0, markOn ? 1 : 0, 12, dt);
    this.updateFire(dt);
    this.fx.update(dt, this.level);
    this.level.update(dt, this);   // 바닥 증기 · 무너지는 마루 · 맵 고유 환경 연출
    if (this.mode) this.mode.update(dt);
    for (const d of this.doorList()) if (d.update(dt)) this.doorSlam(d);   // 입구 · 출구 문 (js/flow.js)

    const cps = this.map.checkpoints;
    for (let i = this.checkpoint + 1; i < cps.length && play; i++) {
      if (P.x >= this.cpX(cps[i]) && !P.dead) { this.checkpoint = i; this.fx.popup('체크포인트', P.x, P.y - 130, '#c9a04a', 0.7); }
    }
    for (const h of play ? this.map.hints : []) {
      const passed = this.map.dir < 0 ? P.x < h.x : P.x > h.x;   // 맵 4는 오른쪽 → 왼쪽으로 진행
      if (!this.hintsShown.has(h.x) && passed && (!h.phase || (this.mode && this.mode.phase === h.phase))) {
        this.hintsShown.add(h.x);
        this.hud.setTip(h.text, 6);
      }
    }

    const ng = play && this.level.zoneGates.length && !P.dead ? this.level.nextGate(P.x) : null;
    if (ng && ng.x - P.x < 280) this.tipOnce('gate', '닫힌 관문 — 이 구역의 적을 모두 쓰러뜨려야 올라간다 · 문에 켜진 등불 = 남은 적', 6);

    const S = this.stats;
    if (S.chainT > 0) { S.chainT -= dt; if (S.chainT <= 0) S.chain = 0; }
    if (S.linkT > 0) { S.linkT -= dt; if (S.linkT <= 0) S.link = 0; }
    if (this.map.reinforce) this.updateAlarm(dt);

    if (this.state === 'dead') {
      if (this.deadReason !== 'hp') this.failT += dt;
      const wait = this.deadReason === 'fall' ? CFG.FALL_RESPAWN_DELAY : CFG.RESPAWN_DELAY;
      if ((this.deadReason === 'hp' ? P.deadT : this.failT) > wait) this.respawn();
    }
    if (play) this.checkExit(dt);   // 출구 문: 클리어 조건 → 문이 열린다 → 닿으면 퇴장 컷신 (js/flow.js)
    else if (this.scene) this.updateScene(dt);   // 입장 · 퇴장 컷신
    this.updateCamera(dt, false);
  },

  // 관문이 올라간다: 쇳소리 · 김 · 흔들림. 다음 관문까지 남은 적 수를 알려 준다
  onGateOpen(g) {
    const gy = g.doorY, onScreen = Math.abs(g.x - (this.cam.x + CFG.VIEW_W / 2)) < CFG.VIEW_W / 2 + 80
      && gy > this.cam.y - 40 && gy - g.doorH < this.cam.y + CFG.VIEW_H + 40;
    for (let y = gy - 20; y > gy - g.doorH + 40; y -= 70) this.fx.steam(g.x, y, 3, { c: '#e6dcea', a: 0.5, r1: 16, smin: 30, smax: 120, rise: 30 });
    this.fx.dust(g.x, gy, 10);
    if (onScreen) { this.addShake(0.35); SFX.gateOpen(); }
    const next = this.level.nextGate(g.x);
    const n = next ? this.enemies.filter((e) => !e.dead && !e.removed && (next.exit || e.zone <= next.i)).length : 0;
    const msg = g.exit ? '마지막 관문이 열렸다 — 출구로' : next ? `관문이 열렸다 — 다음 관문까지 ${n}명` : '관문이 열렸다';
    this.fx.popup(g.exit ? '開門' : '開', g.x, gy - Math.min(200, g.doorH + 10), '#ffe0a0', 1.2);
    this.hud.setTip(msg, 3.5);
  },

  // 길 안내 (HUD 붉은 호 · 금빛 호): 한 번에 한 가지만 가리킨다. 맵 4 · 5(모드가 있는 맵)는 없다
  //  foe  — 앞의 첫 관문이 닫혀 있다: 그 관문을 막고 있는 적들 (닫힌 관문 너머 구역의 적은 아니다)
  //  door — 앞의 첫 관문이 열렸고 아직 지나지 않았다: 그 문 (뒤쪽 구역에 증원이 남았으면 그 적들이 먼저)
  //  goal — 관문을 모두 지났고 적이 없다: 열린 출구 문
  // 문간에 서 있는 동안 안내가 깜빡이지 않게 문을 20px 넘어서야 지난 것으로 본다
  guideTarget() {
    const P = this.player, L = this.level;
    if (this.mode || !CFG.GUIDE_ARROWS || this.state !== 'play' || P.dead) return null;
    const live = (e) => !e.dead && !e.removed;
    const g = L.zoneGates.find((q) => q.x + 20 > P.x);
    if (g) {
      const foes = this.enemies.filter((e) => live(e) && (g.exit || e.zone <= g.i));
      if (!g.open || foes.length) return foes.length ? { kind: 'foe', foes } : null;
      return { kind: 'door', key: 'door' + g.i, x: g.x, y: g.doorY - 56 };
    }
    const foes = this.enemies.filter(live);
    if (foes.length) return { kind: 'foe', foes };
    const D = this.doors.exit;
    return D && D.isOpen ? { kind: 'goal', key: 'goal', x: D.cx, y: D.y - 56 } : null;
  },

  updateCamera(dt, frozen) {
    const cc = this.mode && this.mode.cineCam;   // 맵 4 컷신: 대본이 정한 초점을 비춘다 (배율은 render의 applyZoom)
    if (cc) {
      this.cam.x = U.clamp(cc.x - CFG.VIEW_W / 2, 0, this.level.width - CFG.VIEW_W);
      if (this.level.tall) this.cam.y = U.clamp(cc.y - CFG.VIEW_H / 2, 0, this.level.height - CFG.VIEW_H);
    } else if (!frozen) {
      this.cam.look = U.damp(this.cam.look, this.player.lookDir * 70, 2.2, dt);
      this.cam.x = U.damp(this.cam.x, this.targetCamX(), 6, dt);
      if (this.level.tall) {   // 세로: 빠르게 떨어지는 동안 아래를 더 보여 주고, 발이 화면 끝에 닿으면 바로 따라간다
        const P = this.player, L = this.level;
        this.cam.lookY = U.damp(this.cam.lookY, !P.onGround && P.vy > 420 ? 110 : 0, 3, dt);
        this.cam.y = U.damp(this.cam.y, this.targetCamY(), 5, dt);
        const fy = P.y - this.cam.y;
        if (fy > CFG.CAM_EDGE_BOTTOM) this.cam.y = P.y - CFG.CAM_EDGE_BOTTOM;
        else if (fy < CFG.CAM_EDGE_TOP) this.cam.y = P.y - CFG.CAM_EDGE_TOP;
        this.cam.y = U.clamp(this.cam.y, 0, L.height - CFG.VIEW_H);
      } else this.cam.y = 0;
    }
    this.shakeT = Math.max(0, this.shakeT - dt * 1.6);
  },

  // 컷신 클로즈업: #game 캔버스를 CSS로 확대해 초점(월드 좌표)이 화면 가운데 오게 한다. HUD 캔버스는 그대로다.
  // 캔버스 밖이 비치지 않도록 확대 중심을 캔버스 안쪽으로 묶는다. CSS로 확대하므로 화면 해상도에서 픽셀이 선명하다
  applyZoom(camX, camY = 0) {
    const cc = this.mode && this.mode.cineCam, V = this.view, W = CFG.VIEW_W, H = CFG.VIEW_H;
    V.z = cc ? Math.max(1, cc.z) : 1;
    V.cx = cc ? U.clamp(cc.x - camX, W / 2 / V.z, W - W / 2 / V.z) : W / 2;
    V.cy = cc ? U.clamp(cc.y - camY, H / 2 / V.z, H - H / 2 / V.z) : H / 2;
    const tf = V.z === 1 && V.cx === W / 2 && V.cy === H / 2 ? ''
      : `scale(${V.z.toFixed(4)}) translate(${(((W / 2 - V.cx) / W) * 100).toFixed(3)}%, ${(((H / 2 - V.cy) / H) * 100).toFixed(3)}%)`;
    // 셰이더가 켜져 있으면 확대는 셰이더가 한다 (CSS로 키우면 흐려진다)
    const css = Post.on ? '' : tf;
    if (css !== this.zoomTf) { this.zoomTf = css; this.canvas.style.transform = css; }
  },

  // ── 전투 판정 ──────────────────────────────────────────
  // atk.A: 이번 베기의 수치 (ATTACKS[step])
  playerAttack(p, atk) {
    const A = atk.A || ATTACKS[atk.step];
    const hb = { x: p.facing > 0 ? p.x - 10 : p.x + 10 - A.reach, y: p.y - A.height - 6, w: A.reach, h: A.height + 6 };
    for (const e of this.enemies) {
      if (e.dead || e.dormant || atk.hits.has(e) || !U.overlap(hb, e.hurtbox())) continue;
      atk.hits.add(e);
      this.hitEnemy(e, atk.step, p, A);
    }
  },

  // 연막이 연 적: 연막에 혼란한 병사 · 그을음에 떨어진 매 → 낫 한 방이 連鎖 (쳐내 떨군 매 · 횃대 매 기습 · 보스 무방비는 一擊)
  smokeOpened(e) {
    return e.confusedT > 0 || (e.flyer && e.sooty && (e.act === 'grounded' || e.act === 'stall'));
  },
  // 돌진 일격(빛나는 적 쪽으로 좌클릭)으로 벨 수 있는 적: 연막에 혼란 · 떨어진 매 (보스는 아니다)
  blowOpen(e) {
    return !e.dead && !e.dormant && !e.removed && !e.noBlow && (e.confusedT > 0 || (e.flyer && (e.act === 'grounded' || e.act === 'stall')));
  },

  hitEnemy(e, step, p, A = ATTACKS[step]) {
    // 병사의 정면 방어 · 맵 5 말라카이의 결계: 낫이 튕긴다 (돌진 일격은 막지 못한다)
    if (!A.blow && e.guardHit && e.guardHit(step, p, this, A)) return;
    const wasConfused = e.confused;
    let dmg = A.dmg, execute = false;
    if (A.blow) execute = true;   // 돌진 일격: 한 번에
    else if (wasConfused) {
      const ex = CFG.CONFUSED_EXECUTE;
      if (ex === 'any' || (ex === 'finisher' && A.finisher)) execute = true;   // C-22 일격 처치
      else dmg *= CFG.CONFUSED_DAMAGE_MULT;                                   // C-22 추가 피해
    }
    if (execute) dmg = e.hp + 1;
    // 연막이 연 一擊 = 連鎖. 돌진 일격은 달려들기 시작할 때 정해 둔 대로 (가는 동안 혼란이 풀려도 連鎖)
    const bySmoke = execute && (A.blow ? !!A.link : this.smokeOpened(e));
    e.takeHit(dmg, p.facing, A, execute, this);
    const hx = e.x - p.facing * 4, hy = e.y - 58, big = step === 3;
    // 타격: 네 갈래 별빛 · 휘두른 방향으로 적을 가로지르는 베인 자국 · 불티 · 색수차와 타격 줌 (3타는 충격파 · 집중선)
    this.fx.hitStar(hx, hy, big ? 1.5 : 1, U.rand(-0.35, 0.35));
    this.fx.cut(e.x, hy, p.facing * (A.blow ? 0.04 : [0, 0.62, -0.58, 0.2][step]), big || A.blow ? 160 : 112, big ? 4.2 : 3);
    this.fx.sparks(hx, hy, big ? 24 : 14, p.facing, ['#ffffff', '#ffd0c0', '#ff4a4a', '#b81e36'], big ? 460 : 340);
    this.fx.light(hx, hy, big ? 90 : 64, 'white', 0.12, 0.45);
    this.fx.pulse(big ? 0.01 : 0.005, big ? 0.03 : 0.012);
    if (big) {
      this.fx.shock(hx, hy, 180, 0.42, 1.1);
      this.fx.speedLines(hx, hy, 14, 46, 230, 0.22);
    }
    const S = this.stats;
    S.chain++; S.chainT = 1.6; S.maxChain = Math.max(S.maxChain, S.chain);
    if (bySmoke) this.smokeLink(e, hx, hy, p);
    else if (execute) {
      this.addHitStop(0.16); this.addShake(0.6);
      this.fx.screenFlash('#ffffff', 0.1, 0.22);
      this.fx.ring(hx, hy, 6, 70, 0.3, '#ff6a5a', 3);
      // 一擊: 화면을 가로지르는 한 획 + 엇갈린 두 번째 획 · 집중선 · 큰 충격파 · 흑백 임팩트 프레임
      this.fx.cut(e.x, hy, p.facing * -0.1, 640, 6.5, 0.38);
      this.fx.cut(e.x, hy, p.facing * 0.95, 230, 4, 0.3, 0.06);
      this.fx.hitStar(hx, hy, 2.3, 0);
      this.fx.speedLines(hx, hy, 24, 70, 460, 0.34);
      this.fx.shock(hx, hy, 300, 0.55, 1.6);
      this.fx.pulse(0.022, 0.06);
      this.fx.impactFrame(0.1);
      this.fx.popup('一擊', e.x, e.y - 120, '#ff7a6a', 1.25);
      SFX.execute();
    } else {
      this.addHitStop(A.hitstop); this.addShake(A.shake);
      SFX.hit(step === 3, e.mech || e.flyer || e instanceof Boss ? 'metal' : 'flesh', step);   // 기계 보병 · 해동청 · 말라카이는 쇠 · 타마다 다른 소리
      if (wasConfused) this.fx.popup('×2', e.x, e.y - 118, '#d8c0f0', 0.8);
    }
  },

  // 연막 一擊 (連鎖): 연막에 혼란한 적을 낫 한 번에 쓰러뜨렸다. CFG.CHAIN_WINDOW 안에 이어 베면 二連鎖 · 三連鎖 … 로 커지고,
  // 벨 때마다 증기가 CFG.CHAIN_STEAM 만큼 돌아온다. 보랏빛 연기 색으로 터지고, 화면에는 수묵 낙관 '一擊'이 찍힌다
  smokeLink(e, hx, hy, p) {
    const S = this.stats;
    S.link = S.linkT > 0 ? S.link + 1 : 1;
    S.linkT = CFG.CHAIN_WINDOW;
    S.maxLink = Math.max(S.maxLink, S.link);
    S.smokeKills++;
    const n = S.link, g = Math.min(n - 1, 4);
    this.addHitStop(0.14 + 0.025 * g); this.addShake(0.5 + 0.06 * g);
    this.fx.screenFlash('#e8dcff', 0.1, 0.2);
    this.fx.ring(hx, hy, 6, 74 + 12 * g, 0.32, '#c8a0ff', 3);
    this.fx.ring(hx, hy, 4, 40 + 6 * g, 0.22, '#ffffff', 2);
    this.fx.cut(e.x, hy, p.facing * -0.1, 600 + 40 * g, 6, 0.36);
    this.fx.cut(e.x, hy, p.facing * 0.95, 220, 4, 0.3, 0.06);
    this.fx.hitStar(hx, hy, 2.1 + 0.15 * g, 0);
    this.fx.speedLines(hx, hy, 22 + 2 * g, 70, 440, 0.32);
    this.fx.shock(hx, hy, 280 + 30 * g, 0.55, 1.5);
    this.fx.light(hx, hy, 120 + 20 * g, 'violet', 0.3, 0.7);
    this.fx.steam(hx, hy, 12, { c: '#d8c0f0', a: 0.55, smin: 60, smax: 200, r1: 14 });
    this.fx.pulse(0.02, 0.055);
    if (n === 1) this.fx.impactFrame(0.08);
    // 글자: 먹물이 터지고 붓 획이 휘감은 가운데 붉은 붓글씨 '一擊' (HUD 수묵 낙관 · 두 번째부터 連鎖 도장).
    // 쓰러진 자리(적 몸 가운데)에 찍는다
    this.hud.inkStrike(e.x, e.y - 60, n);
    SFX.execute();
    SFX.chain(n);
    this.player.gainSteam(CFG.CHAIN_STEAM, this);
  },

  // ── 경보 · 증원 (맵 데이터 reinforce: true) ─────────────
  // 병사가 교전에 들어가는 순간 (Guard.setState): 아무도 외치고 있지 않고 경보가 장전돼 있으면 그 병사가 징을 울린다
  raiseAlarm(e) {
    const A = this.alarm;
    if (!this.map.reinforce || !A || this.state !== 'play' || e.rookie || e.reinforce || e.flyer) return;
    if (A.caller || !A.armed || A.waves >= CFG.REINFORCE_MAX || e.dead) return;
    A.caller = e;
    e.shoutT = 0;
    SFX.from(e.x, e.y - 100).shout();
    this.fx.popup('경보!', e.x, e.y - 150, '#ff6a5a', 0.9);
    this.tipOnce('alarm', '징을 울리는 병사 — 막대가 다 차면 증원이 온다 · 그 전에 쓰러뜨리거나 연막에 가두면 끊긴다', 6);
  },

  updateAlarm(dt) {
    const A = this.alarm;
    let fighting = false;
    for (const e of this.enemies) if (!e.dead && !e.flyer && e.state === 'combat') { fighting = true; break; }
    A.quietT = fighting ? 0 : A.quietT + dt;
    if (!A.armed && A.quietT >= CFG.ALARM_REARM) A.armed = true;   // 교전이 다 끝났다 — 다음 발각에 다시 외칠 수 있다
    const c = A.caller;
    if (!c) return;
    // 쓰러뜨리거나 · 연막에 혼란하거나 · 불붙거나 · 연호를 놓치면 끊긴다. 맞아 휘청이는 동안은 멈춘다
    if (c.dead || c.removed || c.confused || c.burnT > 0 || c.state !== 'combat' || this.state !== 'play') {
      c.shoutT = -1;
      A.caller = null;
      if (!c.dead && !c.removed && this.state === 'play') this.fx.popup('끊김', c.x, c.y - 140, '#d8c0f0', 0.75);
      return;
    }
    if (c.stagger <= 0) {
      const before = c.shoutT;
      c.shoutT += dt;
      if (Math.floor(before * 3) !== Math.floor(c.shoutT * 3)) SFX.from(c.x, c.y - 100).shout();   // 징을 두드릴 때마다
    }
    if (c.shoutT >= CFG.ALARM_CALL) {
      c.shoutT = -1;
      A.caller = null;
      A.armed = false;
      A.waves++;
      this.stats.alarms++;
      this.spawnReinforcements();
    }
  },

  // 화면 밖 양쪽(맵 끝에 붙어 있으면 한쪽)에서 증원이 교전 상태로 달려온다. 바닥에 내려선다
  // 관문이 있는 맵에서는 연호가 갇힌 구역(닫힌 관문 사이) 안에서만 나타나고, 그 구역의 관문을 막는 적이 된다
  // 세로로 긴 맵: 연호가 선 층 높이에서 그 아래 디딜 곳(층 마루 · 발판)에 내려선다
  spawnReinforcements() {
    const L = this.level, P = this.player, W = CFG.VIEW_W, gy = L.tall ? L.surfaceBelow(P.x, P.y - 4).y : this.map.groundY;
    const [lo, hi] = L.arena(P.x), zone = L.zoneOf(P.x);
    const left = Math.max(this.cam.x - 50, lo + 40), right = Math.min(this.cam.x + W + 50, hi - 40), sides = [];
    if (left > lo + 30 && left < P.x - 120) sides.push(-1);
    if (right < hi - 30 && right > P.x + 120) sides.push(1);
    if (!sides.length) sides.push(P.x - lo < hi - P.x ? 1 : -1);
    const spots = [];
    for (let i = 0; i < CFG.REINFORCE_COUNT; i++) {
      const side = sides[i % sides.length], row = Math.floor(i / sides.length);
      let x = U.clamp(side < 0 ? left - row * 46 : right + row * 46, lo + 30, hi - 30), y = gy;
      for (const s of L.baseSolids) {   // 높은 담장 너머면 넘어오지 못한다 — 연호 쪽으로 옮겨 선다
        if (s.top < 0 || s.bottom < gy - 1 || s.top > gy + 1 || gy - s.top <= CFG.ENEMY_STEP) continue;
        if (x < s.x1 && P.x > s.x2) x = Math.max(x, s.x2 + 30);
        else if (x > s.x2 && P.x < s.x1) x = Math.min(x, s.x1 - 30);
      }
      if (L.tall) {   // 같은 층에서 디딜 곳이 끊겼으면 연호 쪽으로 다가와 선다
        for (let k = 0; k < 60 && !(L.supported(x, gy) && L.fits(x, gy, 13, 92)) && Math.abs(x - P.x) > 30; k++) x += x < P.x ? 12 : -12;
        y = L.surfaceBelow(x, gy - 4).y;
      } else for (let k = 0; k < 40 && !L.fits(x, gy, 13, 92); k++) x += side < 0 ? 12 : -12;   // 담장 · 기단 속이면 비켜 선다
      const e = new Guard({ x, y, patrol: [x - 120, x + 120], facing: -side, reinforce: true, alarm: true });
      e.zone = zone;
      Object.assign(e, { state: 'combat', alert: 1, lastSeen: { x: P.x, y: P.y }, combatIconT: 1.6, iconPop: 0.4, atkCD: U.rand(0.5, 0.9) });
      this.enemies.push(e);
      spots.push([x, y]);
    }
    for (const [x, y] of spots) if (x > this.cam.x - 20 && x < this.cam.x + W + 20) this.fx.steam(x, y - 50, 8, { c: '#e0d4e0', a: 0.5, smin: 30, smax: 120, r1: 14 });
    for (const s of sides) this.fx.popup(s < 0 ? '◀ 증원' : '증원 ▶', this.cam.x + (s < 0 ? 70 : W - 70), Math.max(this.cam.y + 60, gy - 150), '#ff6a5a', 0.9);
    this.hud.setTip('경보가 울렸다 — 증원이 달려온다', 3);
    SFX.alarm();
    this.clearT = 0;
  },

  // 병사가 낫을 막았다 · 방어가 깨졌다 (Guard.guardHit) — 처음 한 번 안내
  onGuardBlock(e, broke) {
    if (!broke) this.tipOnce('guard', '전립 쓴 병사는 교전 중 정면 낫을 막는다 — 우클릭 연막에 가두면 한 번에 連鎖 · 3타로 방어를 깰 수도 있다', 7);
  },

  // 같은 안내는 한 판에 한 번만 (맵 hints와 같은 기록을 쓴다)
  tipOnce(key, text, dur = 6) {
    if (this.hintsShown.has(key)) return;
    this.hintsShown.add(key);
    this.hud.setTip(text, dur);
  },

  explodeTorch(t) {
    t.lit = false;
    t.cd = CFG.TORCH_COOLDOWN;
    const x = t.x, y = t.fy;
    this.smoke.igniteNear(x, y, 40);
    for (const e of this.enemies) {
      if (e.dead || e.dormant || U.dist(x, y, e.x, e.y - 50) > CFG.BLAST_RADIUS) continue;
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
    this.fx.light(x, y, 220, 'orange', 0.6, 0.6);
    this.fx.screenFlash('#ffd8a0', 0.2, 0.32);
    this.fx.shock(x, y, 340, 0.65, 1.8);
    this.fx.pulse(0.016, 0.035);
    this.addShake(0.75);
    this.addHitStop(0.07);
    SFX.from(x, y).explosion();
    SFX.from(x, y).ignite();
  },

  updateFire(dt) {
    const P = this.player;
    for (const q of this.smoke.burning()) {
      for (const e of this.enemies) {
        if (e.dead || e.dormant) continue;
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
      for (const e of this.enemies) if (!e.dead && !e.dormant && U.overlap(hb, e.hurtbox())) e.applyFire(this);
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

  // 골목 틈 (맵 6): 발이 fallY를 지나면 떨어진 것. 연호는 잠시 뒤 처음 지붕부터 다시, 적은 추락으로 처치
  updateFalls() {
    const L = this.level, P = this.player;
    if (!P.dead && this.state === 'play' && P.y > L.groundY + 40 && !P.fallFx) {
      P.fallFx = true;   // 틈 아래로 빠지는 순간: 기와 부스러기 · 바람 소리
      this.fx.debris(P.x, L.groundY + 4, 6, ['#3a3e4a', '#5a5e6a', '#8a8e98', '#2a2c36']);
      SFX.roofFall();
    }
    if (!P.dead && this.state === 'play' && P.y > L.fallY) {
      P.dead = true; P.deadT = 0; P.atk = null; P.vx = 0;
      P.stopSpray();
      this.state = 'dead';
      this.deadReason = 'fall';
      this.failT = 0;
    }
    for (const e of this.enemies) {
      if (e.removed || e.y <= L.fallY) continue;
      if (!e.dead) {
        e.die(this, 'fall');
        this.fx.popup('추락', U.clamp(e.x, this.cam.x + 60, this.cam.x + CFG.VIEW_W - 60), L.groundY - 40, '#d8c0f0', 0.9);
      }
      e.removed = true;
    }
  },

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


  spawnAtCursor() {
    const L = this.level;
    const x = U.clamp(this.mouseWorld.x, L.minX + 30, L.maxX - 30);
    const s = L.surfaceBelow(x, this.mouseWorld.y);
    const patrol = s.plat
      ? [Math.max(s.plat.x1 + 16, x - 100), Math.min(s.plat.x2 - 16, x + 100)]
      : [Math.max(L.minX + 20, x - 130), Math.min(L.maxX - 20, x + 130)];
    const e = new Guard({ x, y: s.y, patrol, facing: this.player.x < x ? -1 : 1 });
    e.zone = L.zoneOf(x);
    this.enemies.push(e);
    this.fx.steam(x, s.y - 40, 14, { c: '#e0d4e0', a: 0.6, smin: 40, smax: 140, r1: 16 });
    this.clearT = 0;
  },

  // ── 그리기 ─────────────────────────────────────────────
  render() {
    const ctx = this.ctx, L = this.level, t = this.time, P = this.player;
    const s = this.shakeT * this.shakeT;
    const sx = Math.round((Math.random() * 2 - 1) * 10 * s), sy = Math.round((Math.random() * 2 - 1) * 7 * s);
    const camX = Math.round(this.cam.x), camY = L.tall ? (PixelBG.on ? U.snap2(this.cam.y) : Math.round(this.cam.y)) : 0;
    this.view.x = camX - sx;
    this.view.y = camY - sy;
    L.camY = camY;
    this.applyZoom(camX, camY);
    const onScreen = (x) => x > camX - 160 && x < camX + CFG.VIEW_W + 160;

    // 맵 배경: 배경 픽셀화 중에는 PX 도형이 2px 격자에 맞춰 굵게 그려진다 (js/pixel.js)
    const pixGrid = PixelBG.on ? 2 : 1;
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.translate(Math.round(sx * 0.5), Math.round(sy * 0.5));
    PX.grid = pixGrid;
    try { L.drawBackground(ctx, camX, t); } finally { PX.grid = 1; }
    ctx.restore();

    ctx.save();
    ctx.translate(-camX + sx, -camY + sy);
    if (this.mode) this.mode.renderBack(ctx, camX - sx, camY - sy);   // 맵 4: 건물 뒤로 피어오르는 연기
    PX.grid = pixGrid;
    try {
      L.drawWorld(ctx, camX, t);
      for (const d of this.doorList()) if (d.onScreen(this.cam)) d.draw(ctx, L, t);   // 입구 · 출구 문 (js/flow.js)
    } finally { PX.grid = 1; }
    for (const e of this.enemies) if (!e.removed && onScreen(e.x)) this.drawShadow(ctx, e);
    if (!P.dead && P.doorVis > 0.5) this.drawShadow(ctx, P);
    for (const e of this.enemies) if (!e.removed && e.dead && onScreen(e.x)) e.render(ctx);
    for (const e of this.enemies) if (!e.removed && !e.dead && onScreen(e.x)) e.render(ctx);
    this.fx.renderGhosts(ctx);
    P.render(ctx);
    if (this.mode) this.mode.renderFront(ctx, camX, t);   // 증기 분출 · 숨은 자리 앞모습 · 병사 등롱
    ctx.restore();

    this.smoke.render(ctx, camX - sx, camY - sy, P.dead ? null : P, this.smokeLights());
    if (this.mode) this.mode.renderFog(ctx, camX - sx, camY - sy);   // S-04 궁궐을 채운 연기 (연호 주변은 걷힌다)

    ctx.save();
    ctx.translate(-camX + sx, -camY + sy);
    // 가독성: 연막 속 적은 실루엣으로 비친다 (기획 피드백 #4)
    for (const e of this.enemies) if (!e.removed && !e.dead && e.confusedT > 0 && onScreen(e.x)) e.render(ctx, 0.55, true);
    if (this.mode) this.mode.renderSilhouettes(ctx, onScreen);
    // 돌진 일격 대상: 사거리 안이면 옅게 깜빡이는 외곽선, 겨눈 적(blowHover — 커서 아래 또는 커서 쪽)은 굵고 밝은 외곽선 (연막 위로 보인다)
    if (!P.dead && P.blowCands.length) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 7);
      for (const e of P.blowCands) {
        const hov = e === P.blowHover, red = !this.smokeOpened(e);
        e.render(ctx, 1, false, {
          c: hov ? (red ? '#ffb0a0' : '#f0e0ff') : red ? '#ff6a5a' : '#b88cff',
          w: hov ? 2 : 1, a: hov ? 1 : 0.45 + 0.4 * pulse,
        });
      }
    }
    if (!P.dead && this.smoke.contains(P.x, P.y - 60)) P.render(ctx, true);
    ctx.restore();

    this.smoke.renderFire(ctx, camX - sx, camY - sy);

    ctx.save();
    ctx.translate(-camX + sx, -camY + sy);
    this.drawFireZones(ctx, t);
    if (this.torchMark > 0.02) L.drawTorchMarks(ctx, camX, t, this.torchMark);
    this.fx.render(ctx);
    for (const e of this.enemies) if (!e.removed && onScreen(e.x)) e.renderOverlay(ctx, t);
    ctx.globalCompositeOperation = 'lighter';
    L.drawLights(ctx, camX, t, this.torchMark || 0);
    if (this.mode) this.mode.renderLights(ctx, camX, t);   // 병사 등불 시야 · 경보등 · 증기기관 · 출구
    for (const d of this.doorList()) if (d.onScreen(this.cam)) d.drawLight(ctx, t);   // 열린 출구 문에서 새는 빛 · 쇠문 표시등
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

  // 연막을 물들이는 빛 (월드 좌표): 불 붙은 횃불 · 석등 · 바닥 화염 · 타는 연기 · 대통 불씨
  smokeLights() {
    const out = [], P = this.player, L = this.level;
    for (const t of L.torches) if (t.lit) out.push({ x: t.x, y: t.fy, r: 130, glow: 'orange', a: 0.5 });
    for (const l of L.lanterns) out.push({ x: l.x, y: l.y - 44, r: 80, glow: 'orange', a: 0.32 });
    for (const z of this.fireZones) out.push({ x: z.x, y: z.y - 24, r: 150, glow: 'orange', a: 0.6 * (1 - z.t / z.dur) });
    for (const q of this.smoke.burning()) out.push({ x: q.x, y: q.y, r: q.r * 3, glow: 'orange', a: 0.6 });
    if (!P.dead && P.pipeOut) {
      const m = P.muzzle();
      out.push({ x: m.x, y: m.y, r: P.spraying ? 46 : 30, glow: 'orange', a: 0.55 });
    }
    return out;
  },

  drawShadow(ctx, b) {
    const by = b.flyer ? b.cy + 14 : b.y;   // 매는 몸 아래 지붕에 그림자가 진다
    const s = this.level.surfaceBelow(b.x, by);
    if (s.y >= this.level.fallY) return;   // 골목 틈 위
    const h = s.y - by;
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
