'use strict';
// ─────────────────────────────────────────────────────────────
// HUD (8. UI 명세) — 고해상도 캔버스에 asset/ui.png 조각을 그린다
// 전투 중 UI는 HP·증기 게이지 둘로 제한 (모드 전환이 없어 모드 아이콘 줄은 뺐다 — ui_base_bars.png)
// ─────────────────────────────────────────────────────────────
const FONT = '"Nanum Myeongjo", "Batang", "바탕", "AppleMyungjo", serif';
const FONT_SANS = '"Pretendard", "Malgun Gothic", "맑은 고딕", "Apple SD Gothic Neo", sans-serif';
const SOUND_ROWS = [['master', '전체'], ['music', '배경음악'], ['sfx', '효과음'], ['amb', '환경음']];   // 소리 설정 막대 (SFX.settings 열쇠 · 이름)

// ─────────────────────────────────────────────────────────────
// 연막 一擊 — 수묵 낙관: 먹물이 터지고, 붓 한 획이 휘감고, 붉은 붓글씨 '一擊'이 찍힌다 (HUD 고해상도 캔버스)
//  0~0.14초 먹물이 터진다 · 0.05~0.4초 붓 획이 돈다 · 0.07 / 0.12초 글자가 쾅 찍힌다 · 0.2초 連鎖 도장(두 번째부터)
//  0.62초부터 먹이 번지며 걷힌다. 크기 단위 S = 먹물 반지름 (CFG.INK_SIZE · 1080p에서 75px) — 글자 · 도장 · 흐림도 S에 맞춰 줄고 는다
// ─────────────────────────────────────────────────────────────
// 붓글씨 한자 글꼴: 방정서체(FZShuTi · 행서풍) → 화문해서(STKaiti) — 둘 다 MS 오피스와 함께 깔린다. 없으면 해서 · 궁서 · 명조 순으로
const INK_FONT = '"FZShuTi", "STKaiti", "STXingkai", "KaiTi", "DFKai-SB", "HY궁서B", "Gungsuh", "Batang", serif';
const INK = '#0c0910';
class InkMark {
  constructor(x, y, n) {
    const R = U.rand;
    this.x = x; this.y = y; this.n = n; this.t = 0; this.dur = 1.15; this.rot = R(-0.06, 0.06);
    // 먹물 덩어리: 몇 갈래로 튄 손가락이 붙은 들쭉날쭉한 원 (세로로 길다)
    const bumps = Array.from({ length: 7 }, () => ({ a: R(0, TAU), w: R(0.16, 0.34), h: R(0.1, 0.38) }));
    const p1 = R(0, TAU), p2 = R(0, TAU), p3 = R(0, TAU);
    this.blob = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      let r = 1 + 0.08 * Math.sin(a * 3 + p1) + 0.05 * Math.sin(a * 7 + p2) + 0.035 * Math.sin(a * 13 + p3) + R(-0.03, 0.03);
      for (const b of bumps) { const d = Math.atan2(Math.sin(a - b.a), Math.cos(a - b.a)); r += b.h * Math.exp(-(d * d) / (2 * b.w * b.w)); }
      this.blob.push([Math.cos(a) * r, Math.sin(a) * r * 1.32]);
    }
    // 먹구름: 가장자리가 흐린 먹 뭉치 여럿이 겹친다 (가운데는 짙고 바깥으로 연기처럼 옅어진다)
    this.puffs = Array.from({ length: 13 }, (_, i) => { const a = (i / 13) * TAU + R(-0.3, 0.3), d = i < 3 ? R(0, 0.25) : R(0.45, 0.95); return { x: Math.cos(a) * d, y: Math.sin(a) * d * 1.3, r: R(0.42, 0.68), a: R(0.55, 0.9) }; });
    this.subs = Array.from({ length: 6 }, () => { const a = R(0, TAU), d = R(0.9, 1.4); return { x: Math.cos(a) * d, y: Math.sin(a) * d * 1.3, r: R(0.1, 0.24) }; });
    this.drops = Array.from({ length: 28 }, () => { const a = R(0, TAU), d = R(1.15, 2.2); return { x: Math.cos(a) * d, y: Math.sin(a) * d * 1.25, r: R(0.015, 0.055), dl: R(0, 0.07) }; });
    // 붓 획: 덩어리를 휘감는 긴 호 하나 + 반대편에서 짧게 삐쳐 나가는 획
    const dir = Math.random() < 0.5 ? 1 : -1, a0 = R(-2.5, -1.5);
    this.strokes = [
      InkMark.stroke(a0, dir * R(3.6, 4.3), 1.62, 1.18, 0.2),
      InkMark.stroke(a0 + Math.PI + R(-0.4, 0.4), dir * R(1.0, 1.4), 1.4, 1.85, 0.12),
    ];
    // 먹 가닥: 먹구름 가장자리에서 바깥으로 흩날리는 가는 꼬리 (붓 획과 같은 방법으로 그린다)
    this.wisps = Array.from({ length: 5 }, () => { const a = R(0, TAU); return InkMark.stroke(a, R(-0.7, 0.7), R(0.85, 1.0), R(1.35, 1.7), R(0.035, 0.06)); });
    // 글자 뒤로 위에서 아래로 내리긋는 마른 붓 자국
    this.streaks = Array.from({ length: 5 }, () => ({ x: R(-0.4, 0.4), y0: R(-1.75, -1.25), y1: R(0.95, 1.7), w: R(0.008, 0.03), a: R(0.3, 0.65) }));
  }
  // 붓 누름: 시작은 눌러 두껍고 끝으로 갈수록 날려 가늘어진다 (가운데 붓털 결이 살짝 떨린다)
  static stroke(a0, sweep, r0, r1, w) {
    const pts = [], N = 72;
    for (let i = 0; i <= N; i++) {
      const s = i / N, a = a0 + sweep * s, r = r0 + (r1 - r0) * s + 0.05 * Math.sin(s * 9);
      const wid = w * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.1 + 0.06)), 0.5) * (1 - 0.6 * s) * (1 + 0.14 * Math.sin(s * 23));
      pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 1.3, w: Math.max(0, wid) });
    }
    return pts;
  }
}

class HUD {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.hpLag = 1; this.hpFlash = 0; this.steamFlash = 0; this.dryBlink = 0;
    this.banner = null; this.tip = null;
    this.showHints = true;
    this.visible = true;
    this.guide = { id: null, cur: null, a: 0, pop: 0 };   // 길 안내 호 (drawGuide)
    this.inks = []; this.glyphs = {};                     // 연막 一擊 수묵 낙관 (drawInks)
  }
  resize(w, h) {
    this.c.width = w; this.c.height = h;
    this.k = h / 1080;
  }

  onHurt() { this.hpFlash = 0.6; }
  onSteamDry() { this.dryBlink = 1.2; }
  onSteamReady() { this.steamFlash = 0.6; }
  setTip(text, dur = 5) { this.tip = { text, t: 0, dur }; }
  showBanner(title, sub, dur = 2.6, color = '#f3e2cc') { this.banner = { title, sub, t: 0, dur, color }; }

  update(dt, G) {
    const P = G.player;
    const hp = P.hp / CFG.HP_MAX;
    if (this.hpLag < hp) this.hpLag = hp;
    else if (this.hpFlash <= 0.3) this.hpLag = U.approach(this.hpLag, hp, dt * 0.6);
    for (const k of ['hpFlash', 'steamFlash', 'dryBlink']) if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    if (P.blowCands.length && G.state === 'play') G.tipOnce('blow', '빛나는 적 쪽으로 좌클릭 — 달려들어 꿰뚫고 한 방에 벤다 (조준선이 이어진 적에게 간다)', 7);
    if (G.state === 'paused') return;   // 일시정지 동안 배너·안내는 멈춰 두었다가, 계속하면 이어서 보여 준다
    this.updateGuide(dt, G);
    for (const m of this.inks) m.t += dt;
    if (this.inks.length) this.inks = this.inks.filter((m) => m.t < m.dur);
    if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.dur) this.banner = null; }
    if (this.tip) { this.tip.t += dt; if (this.tip.t > this.tip.dur) this.tip = null; }
  }

  // ── 그리기 ─────────────────────────────────────────────
  render(G) {
    const ctx = this.ctx, k = this.k, W = this.c.width, H = this.c.height;
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // 월드 좌표 → HUD 좌표 (컷신 클로즈업 배율 G.view.z와 확대 중심 cx, cy까지 반영)
    const V = G.view, toScreen = (x, y) => [
      (CFG.VIEW_W / 2 + V.z * (x - V.x - V.cx)) * (W / CFG.VIEW_W),
      (CFG.VIEW_H / 2 + V.z * (y - V.y - V.cy)) * (H / CFG.VIEW_H),
    ];
    const st = G.state, menu = st === 'menu';
    const cut = st === 'enter' || st === 'exit' || st === 'trans';   // 스테이지 입장 · 퇴장 컷신 (js/flow.js)
    // 컷신: 시네마틱 바가 들어온 정도 0..1 (맵 4 · 5 컷신 = 모드의 cineK, 입장 · 퇴장 = G.flowK).
    // 그동안 HP·증기 패널은 위로 빠지고 길 안내 · 조작 안내 · 배너 · 커서는 숨긴다
    const modeCine = G.mode && !menu ? G.mode.cineK : 0;
    const cine = Math.max(modeCine, menu ? 0 : G.flowK);

    if (this.visible && !menu && st !== 'paused') {   // ESC 메뉴가 열려 있으면 전투 HUD는 접어 둔다
      if (this.inks.length) this.drawInks(ctx, toScreen);   // 연막 一擊 수묵 낙관 (다른 HUD 아래)
      this.drawPopups(ctx, G, toScreen);
      if (cine < 1) {
        ctx.save();
        ctx.translate(0, -U.smooth01(cine) * 280 * k);
        this.drawPanel(ctx, G);
        ctx.restore();
      }
      if (!cut) {
        if (G.mode) G.mode.drawHUD(ctx, this, toScreen);   // U-04 상호작용 안내 · U-05 해시계 타이머 · 보스 바
        else if (st === 'play') this.drawGuide(ctx, G, toScreen);   // 길 안내 호 (맵 1~3 · 6)
      }
      if (this.showHints && st === 'play' && cine <= 0) this.drawHints(ctx, G);
    }
    if (this.banner && this.visible && st === 'play' && cine < 0.3) this.drawBanner(ctx);   // ESC 메뉴 · 사망 장막 · 컷신과 겹치지 않게
    if (modeCine > 0) G.mode.drawCine(ctx, this);   // 시네마틱 바 · 자막 (HUD를 숨겨도 남는다 — 촬영용)
    else if (cine > 0) this.drawFlowBars(ctx, cine);   // 입장 · 퇴장 컷신 시네마틱 바 (글자 없음)

    const veil = !menu ? G.veil() : null;
    if (veil) this.drawVeil(ctx, veil, toScreen);   // 사망 · 리스폰 장막 (HUD 패널까지 덮는다 · 글자 없음)

    if (menu) this.drawMenu(ctx, G);
    else if (st === 'paused') this.drawPause(ctx, G);

    const ui = menu || st === 'paused';
    if (!G.wipe && (ui || (!cut && !(modeCine > 0 && st === 'play') && !(veil && veil.e > 0.5)))) this.drawCursor(ctx, G, toScreen);
    if (G.wipe) this.drawWipe(ctx, G.wipe);   // 화면 전환은 맨 위 (메뉴 · 커서까지 덮는다)
  }

  // 맵을 새로 불러올 때 (js/flow.js): 지난 맵의 배너 · 안내 · 낙관 · 길 안내가 남지 않게
  clearMessages() {
    this.banner = null; this.tip = null; this.inks = [];
    this.guide = { id: null, cur: null, a: 0, pop: 0 };
  }

  drawPanel(ctx, G) {
    const P = G.player, L = UI_LAYOUT, A = ASSETS.img, k = this.k;
    const s = 0.37 * k, ox = 30 * k, oy = 22 * k;
    ctx.drawImage(A.uiBase, ox, oy, L.base[0] * s, L.base[1] * s);

    const fill = (img, reg, pct) => {
      pct = U.clamp(pct, 0, 1);
      if (pct <= 0) return;
      const w = reg.size[0] * pct;
      ctx.drawImage(img, 0, 0, w, img.height, ox + reg.pos[0] * s, oy + reg.pos[1] * s, w * s, img.height * s);
    };

    // U-01 HP 바 (피격 시 깜빡임)
    const hp = P.hp / CFG.HP_MAX;
    fill(A.hpLag, L.hp, this.hpLag);
    fill(A.hpFill, L.hp, hp);
    const blink = this.hpFlash > 0 && Math.floor(this.hpFlash * 16) % 2 === 0;
    const low = hp < 0.3 && hp > 0 ? 0.25 + 0.25 * Math.sin(G.time * 8) : 0;
    if (blink || low > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = blink ? 0.9 : low;
      fill(A.hpFill, L.hp, Math.max(hp, 0.02));
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // U-02 증기 게이지 (고갈 시 회색 + 재사용 가능선)
    const st = P.steam / 100;
    fill(P.steamLocked ? A.steamDry : A.steamFill, L.steam, st);
    if (P.spraying || this.steamFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = P.spraying ? 0.12 + 0.08 * Math.sin(G.time * 30) : this.steamFlash;
      fill(A.steamFill, L.steam, st);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (P.steamLocked) {
      const x = ox + (L.steam.pos[0] + L.steam.size[0] * (CFG.STEAM_REUSE / 100)) * s;
      const y0 = oy + L.steam.pos[1] * s, h = L.steam.size[1] * s;
      const on = this.dryBlink > 0 ? Math.floor(this.dryBlink * 10) % 2 === 0 : true;
      ctx.fillStyle = on ? '#f3dfc0' : 'rgba(243,223,192,0.35)';
      ctx.fillRect(x - 1.5 * k, y0 + h * 0.12, 3 * k, h * 0.76);
      ctx.beginPath();
      ctx.moveTo(x - 6 * k, y0 + h * 0.02); ctx.lineTo(x + 6 * k, y0 + h * 0.02); ctx.lineTo(x, y0 + h * 0.2);
      ctx.fill();
      ctx.font = `700 ${15 * k}px ${FONT_SANS}`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(243,223,192,0.85)';
      ctx.fillText('고갈 · 30%부터 재사용', x + 10 * k, y0 + h * 0.5);
    }
  }

  drawPopups(ctx, G, toScreen) {
    const k = this.k;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of G.fx.popups) {
      const u = p.t / p.dur;
      const [x, y] = toScreen(p.x, p.y - 30 * U.easeOutCubic(u));
      const sc = u < 0.12 ? 0.6 + (u / 0.12) * 0.55 : 1.15 - Math.min(0.15, (u - 0.12) * 0.5);
      ctx.globalAlpha = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
      ctx.font = `800 ${Math.round(34 * k * p.size * sc)}px ${FONT}`;
      ctx.lineWidth = 6 * k; ctx.strokeStyle = 'rgba(16,6,12,0.9)';
      ctx.strokeText(p.text, x, y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  keycap(ctx, x, y, label) {
    const k = this.k;
    ctx.font = `700 ${16 * k}px ${FONT_SANS}`;
    const w = Math.max(26 * k, ctx.measureText(label).width + 14 * k), h = 26 * k;
    ctx.fillStyle = 'rgba(243,226,204,0.12)';
    ctx.strokeStyle = 'rgba(243,226,204,0.55)';
    ctx.lineWidth = 1.5 * k;
    ctx.beginPath();
    ctx.roundRect(x, y - h / 2, w, h, 5 * k);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f3e2cc';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + 1 * k);
    return w;
  }

  hintRow(ctx, x, y, items) {
    const k = this.k;
    for (const [keys, label] of items) {
      for (const key of keys) x += this.keycap(ctx, x, y, key) + 4 * k;
      ctx.font = `500 ${16 * k}px ${FONT_SANS}`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(243,226,204,0.9)';
      ctx.fillText(label, x + 2 * k, y + 1 * k);
      x += ctx.measureText(label).width + 22 * k;
    }
  }

  drawHints(ctx, G) {
    const k = this.k, H = this.c.height, W = this.c.width;
    // 맵 5 보스전: 화면 아래는 보스 이름 · 체력 바 자리라 조작 안내 줄을 접는다 (안내 글은 위로 올린다)
    const boss = G.mode && G.mode.bottomBar;
    if (!boss) {
      const g = ctx.createLinearGradient(0, H - 110 * k, 0, H);
      g.addColorStop(0, 'rgba(10,4,14,0)');
      g.addColorStop(1, 'rgba(10,4,14,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, H - 110 * k, W, 110 * k);
      this.hintRow(ctx, 30 * k, H - 64 * k, G.mode && G.mode.D && G.mode.D.engine ? [
        [['A', 'D'], '이동'], [['Space'], '점프(2단)'], [['Shift'], '대시'], [['좌클릭'], '낫'], [['우클릭'], '연막'], [['E'], '상호작용'], [['S'], '숨기'], [['Esc'], '메뉴'],
      ] : [
        [['A', 'D'], '이동'], [['Space'], '점프(2단)'], [['Shift'], '대시'], [['좌클릭'], '낫 · 돌진'], [['우클릭'], '연막 분사'], [['Esc'], '메뉴'],
      ]);
      ctx.font = `500 ${14 * k}px ${FONT_SANS}`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(243,226,204,0.55)';
      ctx.fillText(`촬영용  H 안내 숨김 · U HUD 숨김 · G 무적 · T 슬로모션 · N 병사 소환 · R 리셋 · 1~${MAPS.length} 맵 · M 음소거 · F 전체화면`, 30 * k, H - 30 * k);
    }

    // 촬영 상태 표시
    const tags = [];
    if (G.god) tags.push('무적');
    if (G.timeScale < 1) tags.push('슬로모션 ×' + G.timeScale);
    if (SFX.muted) tags.push('음소거');
    let tx = W - 30 * k;
    ctx.font = `700 ${15 * k}px ${FONT_SANS}`;
    ctx.textAlign = 'right';
    for (const t of tags) {
      const w = ctx.measureText(t).width + 18 * k;
      ctx.fillStyle = 'rgba(184,30,54,0.75)';
      ctx.beginPath(); ctx.roundRect(tx - w, 22 * k, w, 28 * k, 6 * k); ctx.fill();
      ctx.fillStyle = '#fff0e6';
      ctx.fillText(t, tx - 9 * k, 37 * k);
      tx -= w + 8 * k;
    }
    // 남은 적 (잠입·탈출 맵은 처치가 목표가 아니라 표시하지 않는다)
    if (!G.mode) {
      const alive = G.aliveCount();
      ctx.textAlign = 'right';
      ctx.font = `700 ${18 * k}px ${FONT}`;
      ctx.fillStyle = 'rgba(243,226,204,0.8)';
      ctx.fillText(`${G.map.foeLabel || '남은 병사'} ${alive}`, W - 30 * k, 74 * k);
      // 관문이 있는 맵: 다음 관문까지 쓰러뜨려야 할 수 · 다 쓰러뜨렸으면 출구 문 안내
      const L = G.level;
      let sub = null;
      const ng = L.zoneGates.length && !G.player.dead ? L.nextGate(G.player.x) : null;
      if (ng) {
        const n = G.enemies.filter((e) => !e.dead && !e.removed && (ng.exit || e.zone <= ng.i)).length;
        if (n > 0) sub = `${ng.exit ? '마지막 관문' : '관문'}까지 ${n}`;
      } else if (G.doors.exit && G.doors.exit.isOpen && alive === 0) sub = '출구로';
      if (sub) {
        ctx.font = `700 ${15 * k}px ${FONT_SANS}`;
        ctx.fillStyle = sub === '출구로' ? 'rgba(255,224,160,0.95)' : 'rgba(255,170,140,0.85)';
        ctx.fillText(sub, W - 30 * k, 98 * k);
      }
    }

    if (this.tip) {
      const u = this.tip.t / this.tip.dur, ty = H - (boss ? 196 : 150) * k;
      ctx.globalAlpha = Math.min(1, this.tip.t * 4, (1 - u) * 5);
      ctx.font = `700 ${21 * k}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      const w = ctx.measureText(this.tip.text).width + 44 * k;
      ctx.fillStyle = 'rgba(14,6,16,0.72)';
      ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, ty, w, 42 * k, 8 * k); ctx.fill();
      ctx.strokeStyle = 'rgba(201,160,74,0.55)'; ctx.lineWidth = 1.5 * k; ctx.stroke();
      ctx.fillStyle = '#f3e2cc';
      ctx.fillText(this.tip.text, W / 2, ty + 22 * k);
      ctx.globalAlpha = 1;
    }
  }

  // 연막 一擊 (game.js smokeLink): 월드 x, y 둘레에 먹물 낙관. n = 몇 連鎖째인지 — 두 번째부터 붉은 連鎖 도장이 붙는다.
  // 앞 낙관은 서둘러 걷힌다 (連鎖가 이어질 때 겹쳐 읽히지 않게)
  inkStrike(x, y, n) {
    for (const m of this.inks) m.t = Math.max(m.t, m.dur - 0.16);
    this.inks.push(new InkMark(x, y, n));
  }

  drawInks(ctx, toScreen) {
    const k = this.k, W = this.c.width, H = this.c.height, S = CFG.INK_SIZE * k;
    for (const m of this.inks) {
      const t = m.t, out = U.clamp((t - 0.62) / (m.dur - 0.62), 0, 1), inkA = 1 - out;
      let [x, y] = toScreen(m.x, m.y);
      x = U.clamp(x, S * 1.35, W - S * 1.35); y = U.clamp(y, S * 1.75, H - S * 1.55);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(m.rot);
      ctx.fillStyle = INK; ctx.strokeStyle = INK;
      // 먹물: 번진 테(옅게 크게) · 몸 · 짙은 속. 걷힐 때는 번지며 커진다
      const sc = S * (0.35 + 0.65 * U.easeOutCubic(U.clamp(t / 0.14, 0, 1))) * (1 + 0.22 * out);
      // 먹구름 (흐린 뭉치) → 그 속에 튄 먹 (들쭉날쭉한 짙은 몸)
      for (const p of m.puffs) {
        const r = p.r * sc * 1.1, gx = p.x * sc, gy = p.y * sc, gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
        gr.addColorStop(0, 'rgba(12,9,16,1)'); gr.addColorStop(0.55, 'rgba(12,9,16,0.75)'); gr.addColorStop(1, 'rgba(12,9,16,0)');
        ctx.globalAlpha = p.a * inkA; ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(gx, gy, r, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = INK;
      ctx.shadowColor = 'rgba(12,9,16,0.8)'; ctx.shadowBlur = S * 0.09;
      ctx.globalAlpha = 0.96 * inkA;
      ctx.beginPath();
      for (const [px, py] of m.blob) ctx.lineTo(px * sc * 0.82, py * sc * 0.82);
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.85 * inkA;
      for (const s of m.subs) { ctx.beginPath(); ctx.arc(s.x * sc, s.y * sc, s.r * sc, 0, TAU); ctx.fill(); }
      for (const d of m.drops) {
        const u = U.easeOutCubic(U.clamp((t - d.dl) / 0.2, 0, 1));
        if (u <= 0) continue;
        ctx.globalAlpha = 0.9 * inkA;
        ctx.beginPath(); ctx.arc(d.x * S * u, d.y * S * u, d.r * S * (0.6 + 0.4 * u), 0, TAU); ctx.fill();
      }
      const sk = U.clamp((t - 0.03) / 0.16, 0, 1);
      for (const s of m.streaks) {
        ctx.globalAlpha = s.a * inkA;
        ctx.fillRect((s.x - s.w / 2) * S, s.y0 * S, s.w * S, (s.y1 - s.y0) * S * sk);
      }
      const wr = U.easeOutCubic(U.clamp((t - 0.02) / 0.22, 0, 1));
      for (const w of m.wisps) this.inkStroke(ctx, w, S * (1 + 0.15 * out), wr, 0.8 * inkA, true);
      m.strokes.forEach((pts, i) => this.inkStroke(ctx, pts, S * (1 + 0.1 * out), U.easeOutCubic(U.clamp((t - 0.05 - i * 0.08) / 0.3, 0, 1)), inkA));
      this.inkGlyphs(ctx, m, t, S, out);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  // 붓 획 하나를 rev(0..1)만큼 그린다. 끝 쪽에는 붓털 사이로 바탕이 비치는 비백(마른 붓 자국)을 긁어 낸다
  inkStroke(ctx, pts, S, rev, a, plain) {
    const n = Math.floor((pts.length - 1) * rev);
    if (n < 2 || a <= 0.01) return;
    const L = [], Rt = [];
    for (let i = 0; i <= n; i++) {
      const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
      let tx = q.x - o.x, ty = q.y - o.y;
      const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      const w = p.w * S * 0.5;
      L.push([p.x * S - ty * w, p.y * S + tx * w]); Rt.push([p.x * S + ty * w, p.y * S - tx * w]);
    }
    ctx.globalAlpha = 0.95 * a;
    ctx.beginPath();
    for (const [x, y] of L) ctx.lineTo(x, y);
    for (let i = Rt.length - 1; i >= 0; i--) ctx.lineTo(Rt[i][0], Rt[i][1]);
    ctx.closePath(); ctx.fill();
    if (plain) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = Math.max(1, S * 0.009);
    const i0 = Math.floor(n * 0.45);
    for (const f of [0.22, 0.41, 0.6, 0.78]) {
      ctx.globalAlpha = 0.85;
      ctx.setLineDash([S * 0.09 * (1 + f), S * 0.03]);
      ctx.beginPath();
      for (let i = i0; i <= n; i++) ctx.lineTo(L[i][0] + (Rt[i][0] - L[i][0]) * f, L[i][1] + (Rt[i][1] - L[i][1]) * f);
      ctx.stroke();
    }
    ctx.restore();
  }
  // 붉은 붓글씨 '一擊' (세로) — 쾅 찍히듯 커졌다 줄어든다. 連鎖 두 번째부터 오른쪽 아래에 붉은 도장
  inkGlyphs(ctx, m, t, S, out) {
    const k = this.k, px = Math.round(S * 1.3), fade = 1 - out * out;
    for (const [ch, oy, t0] of [['一', -0.72, 0.07], ['擊', 0.42, 0.12]]) {
      const u = U.clamp((t - t0) / 0.1, 0, 1);
      if (u <= 0) continue;
      const g = this.glyph(ch, px), sc = 1 + 0.4 * (1 - U.easeOutCubic(u));
      ctx.save();
      ctx.translate(0, oy * S); ctx.rotate(-m.rot * 0.6); ctx.scale(sc, sc);
      ctx.globalAlpha = u * fade;
      ctx.shadowColor = 'rgba(255,50,24,0.4)'; ctx.shadowBlur = S * 0.06;
      ctx.drawImage(g, -g.width / 2, -g.height / 2);
      ctx.restore();
    }
    if (m.n >= 2) {
      const u = U.clamp((t - 0.2) / 0.08, 0, 1);
      if (u <= 0) return;
      const NUM = ['', '', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
      const label = (m.n < NUM.length ? NUM[m.n] : String(m.n)) + '連鎖';
      const fs = Math.max(13 * k, S * 0.24), cw = fs * 1.35, ch = fs * 1.08 * label.length + fs * 0.5, sc = 1 + 0.5 * (1 - u);
      ctx.save();
      ctx.translate(S * 0.78, S * 0.62); ctx.rotate(0.05); ctx.scale(sc, sc);
      ctx.globalAlpha = u * fade;
      ctx.fillStyle = '#c8201a';
      const e = fs * 0.12;   // 도장 안쪽 테 간격
      ctx.beginPath(); ctx.roundRect(-cw / 2, -ch / 2, cw, ch, e); ctx.fill();
      ctx.strokeStyle = '#f4e6d8'; ctx.lineWidth = Math.max(1, fs * 0.06);
      ctx.beginPath(); ctx.roundRect(-cw / 2 + e, -ch / 2 + e, cw - 2 * e, ch - 2 * e, e * 0.6); ctx.stroke();
      ctx.fillStyle = '#f4e6d8';
      ctx.font = `bold ${fs}px ${INK_FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      [...label].forEach((c, i) => ctx.fillText(c, 0, -ch / 2 + fs * 0.75 + i * fs * 1.08));
      ctx.restore();
    }
  }
  // 붓글씨 한 글자 (크기별로 한 번만 만든다): 살짝 어긋난 몇 겹으로 번진 가장자리 · 붉은 먹 · 가로로 긁힌 마른 붓 결
  glyph(ch, px) {
    const key = ch + px;
    if (this.glyphs[key]) return this.glyphs[key];
    const pad = Math.round(px * 0.22), [c, x] = U.makeCanvas(px + pad * 2, px + pad * 2);
    const cx = c.width / 2, cy = c.height / 2, j = px / 110;
    x.font = `bold ${px}px ${INK_FONT}`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#b8160f';
    x.globalAlpha = 0.4;
    for (let i = 0; i < 6; i++) x.fillText(ch, cx + U.rand(-1.6, 1.6) * j, cy + U.rand(-1.6, 1.6) * j);
    x.globalAlpha = 1;
    const gr = x.createLinearGradient(0, cy - px / 2, 0, cy + px / 2);
    gr.addColorStop(0, '#ff4630'); gr.addColorStop(0.55, '#e0241a'); gr.addColorStop(1, '#b0120c');
    x.fillStyle = gr;
    x.fillText(ch, cx, cy);
    x.globalCompositeOperation = 'destination-out';
    x.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      const yy = U.rand(0, c.height), xx = U.rand(0, c.width), len = U.rand(px * 0.08, px * 0.4);
      x.globalAlpha = U.rand(0.25, 0.85); x.lineWidth = U.rand(0.5, 1.6) * j;
      x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + len, yy + len * U.rand(-0.16, 0.08)); x.stroke();
    }
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    return (this.glyphs[key] = c);
  }

  // 길 안내 전환: 보이던 안내가 먼저 사라지고(약 0.17초) 새 안내가 나타난다 — 적 호와 문 호가 같이 보이는 순간이 없다.
  // 문 · 도착 호는 나타날 때 크게 퍼졌다가 제자리로 조여든다 (pop)
  updateGuide(dt, G) {
    const g = this.guide, want = G.guideTarget();
    const id = want ? (want.kind === 'foe' ? 'foe' : want.key) : null;
    if (g.id === id) { g.cur = want; g.a = Math.min(1, g.a + dt * 5); }
    else if ((g.a -= dt * 6) <= 0) Object.assign(g, { id, cur: want, a: 0, pop: id && id !== 'foe' ? 1 : 0 });
    if (g.pop > 0) g.pop = Math.max(0, g.pop - dt * 2);
  }

  // 연호 가슴 둘레의 호 (글자 없음). 붉은 호: 관문을 막고 있는 적 가운데 화면에 보이지 않는 적 쪽 (몸이 조금이라도
  // 화면에 들어오면 호를 거둔다). 방향이 비슷한 적들은 한 호로 묶여 그만큼 길어진다.
  // 금빛 호: 열린 관문(화살촉 하나) · 열린 출구 문(화살촉 둘) 쪽 — 다가가면 사라진다
  drawGuide(ctx, G, toScreen) {
    const g = this.guide, cur = g.cur, P = G.player;
    if (!cur || g.a <= 0.01) return;
    const k = this.k, W = this.c.width, H = this.c.height, t = G.time, R = CFG.GUIDE_R * k;
    const [cx, cy] = toScreen(P.x, P.y - 56);
    ctx.save();
    if (cur.kind === 'foe') {
      const arcs = [];
      for (const e of cur.foes) {
        if (e.dead || e.removed) continue;
        const hb = e.hurtbox();
        const [x0, y0] = toScreen(hb.x, hb.y), [x1, y1] = toScreen(hb.x + hb.w, hb.y + hb.h);
        if (x1 > 0 && x0 < W && y1 > 0 && y0 < H) continue;   // 보이는 적
        const [sx, sy] = toScreen(hb.x + hb.w / 2, hb.y + hb.h / 2);
        arcs.push({ ang: Math.atan2(sy - cy, sx - cx) });
      }
      const alpha = g.a * (0.8 + 0.2 * Math.sin(t * 7));
      for (const a of this.groupArcs(arcs)) {
        const span = Math.min(1.05, 0.5 + 0.12 * (a.n - 1));
        this.guideArc(ctx, cx, cy, R, a.ang, span, 15 * k, '#ff2d3a', 'rgba(255,30,40,0.9)', alpha, 1, 1.1);
      }
    } else {
      const [sx, sy] = toScreen(cur.x, cur.y);
      const near = Math.hypot(cur.x - P.x, cur.y - (P.y - 56));
      const alpha = g.a * U.clamp((near - 70) / 90, 0, 1) * (0.85 + 0.15 * Math.sin(t * 4));
      const p = g.pop * g.pop * g.pop;   // 크게 퍼졌다가 빠르게 조여든다
      const ang = Math.atan2(sy - cy, sx - cx), r = R + 8 * k + p * 70 * k;
      if (g.pop > 0) {   // 나타날 때: 금빛 고리가 퍼지며 사라진다
        ctx.globalAlpha = g.pop * 0.45 * g.a;
        ctx.strokeStyle = '#ffe6a0'; ctx.lineWidth = 2 * k;
        ctx.beginPath(); ctx.arc(cx, cy, R + (1 - g.pop) * 90 * k, 0, Math.PI * 2); ctx.stroke();
      }
      this.guideArc(ctx, cx, cy, r, ang, 0.72, 16 * k, '#ffd36a', 'rgba(255,196,80,0.95)', alpha, cur.kind === 'goal' ? 2 : 1, 1.25);
    }
    ctx.restore();
  }
  // 방향이 15도 안쪽으로 붙은 적들을 한 호로 묶는다 (각도 순으로 훑고, ±180도 이음매도 잇는다)
  groupArcs(arcs) {
    const out = [], diff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    arcs.sort((a, b) => a.ang - b.ang);
    const add = (q, a) => { q.vx += Math.cos(a.ang); q.vy += Math.sin(a.ang); q.n++; q.ang = Math.atan2(q.vy, q.vx); };
    for (const a of arcs) {
      const q = out[out.length - 1];
      if (q && diff(q.ang, a.ang) < 0.26) add(q, a);
      else out.push({ vx: Math.cos(a.ang), vy: Math.sin(a.ang), n: 1, ang: a.ang });
    }
    if (out.length > 1) {
      const f = out[0], l = out[out.length - 1];
      if (diff(f.ang, l.ang) < 0.26) {
        l.vx += f.vx; l.vy += f.vy; l.n += f.n; l.ang = Math.atan2(l.vy, l.vx);
        out.shift();
      }
    }
    return out;
  }
  // 초승달 호: 가운데가 두껍고 양 끝이 가늘어진다. 가운데 바깥쪽에 화살촉(heads개)이 대상 쪽을 가리킨다
  guideArc(ctx, cx, cy, R, ang, span, w, fill, glow, alpha, heads, headK) {
    if (alpha <= 0.01) return;
    const k = this.k, N = 22, pts = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N * 2 - 1, a = ang + u * span / 2, h = w * Math.pow(1 - u * u, 0.75) * 0.5;
      pts.push([Math.cos(a), Math.sin(a), h]);
    }
    const path = () => {
      ctx.beginPath();
      for (const [c, s, h] of pts) ctx.lineTo(cx + c * (R + h), cy + s * (R + h));
      for (let i = pts.length - 1; i >= 0; i--) { const [c, s, h] = pts[i]; ctx.lineTo(cx + c * (R - h), cy + s * (R - h)); }
      ctx.closePath();
      // 화살촉: 호 바깥 가장자리에서 대상 쪽으로
      const c = Math.cos(ang), s = Math.sin(ang), tc = -s, ts = c, hw = 15 * k * headK, hl = 19 * k * headK;
      for (let j = 0; j < heads; j++) {
        const b = R + w * 0.5 - 2 * k + j * hl * 0.85;
        ctx.moveTo(cx + c * (b + hl), cy + s * (b + hl));
        ctx.lineTo(cx + c * b + tc * hw, cy + s * b + ts * hw);
        ctx.lineTo(cx + c * (b + hl * 0.35), cy + s * (b + hl * 0.35));
        ctx.lineTo(cx + c * b - tc * hw, cy + s * b - ts * hw);
        ctx.closePath();
      }
    };
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';
    path();
    ctx.lineWidth = 4 * k; ctx.strokeStyle = 'rgba(20,4,8,0.65)'; ctx.stroke();   // 밝은 하늘 · 연기 위에서도 보이게 어두운 테
    ctx.shadowColor = glow; ctx.shadowBlur = 16 * k;
    ctx.fillStyle = fill; ctx.fill();
    ctx.shadowBlur = 0;
  }

  // U-07 배너 스타일
  drawBanner(ctx) {
    const b = this.banner, k = this.k, W = this.c.width, H = this.c.height;
    const u = b.t / b.dur;
    const a = Math.min(1, b.t * 3, (1 - u) * 4);
    const cy = H * 0.3;
    ctx.globalAlpha = a;
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, 'rgba(10,4,14,0)');
    g.addColorStop(0.3, 'rgba(10,4,14,0.7)');
    g.addColorStop(0.7, 'rgba(10,4,14,0.7)');
    g.addColorStop(1, 'rgba(10,4,14,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, cy - 64 * k, W, b.sub ? 128 * k : 100 * k);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${58 * k}px ${FONT}`;
    ctx.fillStyle = b.color;
    ctx.fillText(b.title, W / 2, cy - (b.sub ? 12 : 0) * k);
    if (b.sub) {
      ctx.font = `600 ${22 * k}px ${FONT_SANS}`;
      ctx.fillStyle = 'rgba(243,226,204,0.8)';
      ctx.fillText(b.sub, W / 2, cy + 40 * k);
    }
    ctx.globalAlpha = 1;
  }

  overlayBase(ctx, a = 0.62) {
    ctx.fillStyle = `rgba(10,4,14,${a})`;
    ctx.fillRect(0, 0, this.c.width, this.c.height);
  }

  // ── 메인 화면 · 스테이지 선택 · ESC 메뉴 (js/flow.js가 입력을 받는다) ──
  // 항목 자리: 1920×1080 기준 → 화면 비율 0..1 (그리기와 마우스 판정이 같은 자리를 쓴다)
  menuItems(G) {
    const r = (x, y, w, h) => ({ x: x / 1920, y: y / 1080, w: w / 1920, h: h / 1080 });
    if (G.menu.screen === 'main') {
      return [
        { id: 'start', label: '게임 시작', ...r(760, 616, 400, 70) },
        { id: 'select', label: '스테이지 선택', ...r(760, 704, 400, 70) },
        { id: 'sound', label: '소리 설정', ...r(760, 792, 400, 70) },
      ];
    }
    if (G.menu.screen === 'sound') return this.soundItems();
    return this.stageCards(470).map((c, i) => ({ id: 'stage', i, ...c }))
      .concat([{ id: 'back', label: '돌아가기', ...r(820, 690, 280, 60) }]);
  }
  pauseItems() {
    const r = (x, y, w, h) => ({ x: x / 1920, y: y / 1080, w: w / 1920, h: h / 1080 });
    return [
      { id: 'resume', label: '계속하기', ...r(420, 880, 340, 64) },
      { id: 'sound', label: '소리 설정', ...r(790, 880, 340, 64) },
      { id: 'main', label: '메인 화면으로', ...r(1160, 880, 340, 64) },
    ];
  }
  // 소리 설정 (메인 화면 · ESC 메뉴 공통): 막대 넷 + 돌아가기. tx · tw = 막대(눈금) 자리 — 마우스로 끌어 맞춘다
  soundItems() {
    const r = (x, y, w, h) => ({ x: x / 1920, y: y / 1080, w: w / 1920, h: h / 1080 });
    return SOUND_ROWS.map(([key, label], i) => ({ id: 'vol', key, label, ...r(560, 372 + i * 80, 800, 64), tx: 880 / 1920, tw: 360 / 1920 }))
      .concat([{ id: 'soundBack', label: '돌아가기', ...r(810, 742, 300, 60) }]);
  }
  itemAt(items, sx, sy) { return items.findIndex((c) => sx >= c.x && sx <= c.x + c.w && sy >= c.y && sy <= c.y + c.h); }

  // 메뉴 단추: 고른 단추는 금빛 겹테 · 붉은 바탕 · 양옆에 숨 쉬는 마름모
  drawButton(ctx, it, on, t) {
    const k = this.k, W = this.c.width, H = this.c.height;
    const x = it.x * W, y = it.y * H, w = it.w * W, h = it.h * H;
    ctx.fillStyle = on ? 'rgba(56,18,26,0.92)' : 'rgba(14,6,16,0.72)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 8 * k); ctx.fill();
    ctx.lineWidth = (on ? 2.5 : 1.5) * k;
    ctx.strokeStyle = on ? '#c9a04a' : 'rgba(243,226,204,0.24)';
    ctx.stroke();
    if (on) {
      ctx.lineWidth = 1 * k;
      ctx.strokeStyle = 'rgba(201,160,74,0.35)';
      ctx.beginPath(); ctx.roundRect(x + 5 * k, y + 5 * k, w - 10 * k, h - 10 * k, 5 * k); ctx.stroke();
      ctx.fillStyle = '#c9a04a';
      const d = (6 + Math.sin(t * 4) * 0.8) * k;
      for (const cx of [x + 26 * k, x + w - 26 * k]) {
        ctx.beginPath();
        ctx.moveTo(cx, y + h / 2 - d); ctx.lineTo(cx + d, y + h / 2); ctx.lineTo(cx, y + h / 2 + d); ctx.lineTo(cx - d, y + h / 2);
        ctx.fill();
      }
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${(h > 66 * k ? 30 : 26) * k}px ${FONT}`;
    ctx.fillStyle = on ? '#f3e2cc' : 'rgba(243,226,204,0.7)';
    ctx.fillText(it.label, x + w / 2, y + h / 2 + 1 * k);
  }

  // 화면 가운데에 조작 안내 한 줄 (키 모양 · 설명)
  hintRowCentered(ctx, y, items) {
    const k = this.k, W = this.c.width;
    ctx.save();
    ctx.globalAlpha = 0;   // 폭만 재 본다
    let w = 0;
    for (const [keys, label] of items) {
      for (const key of keys) w += this.keycap(ctx, 0, -999, key) + 4 * k;
      ctx.font = `500 ${16 * k}px ${FONT_SANS}`;
      w += ctx.measureText(label).width + 22 * k;
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.75;
    this.hintRow(ctx, W / 2 - (w - 22 * k) / 2, y, items);
    ctx.restore();
  }

  // 메인 화면 (게임 시작 · 스테이지 선택) · 스테이지 선택 (지금 있는 스테이지 카드 · 돌아가기). 뒤에는 맵 1 입구가 멈춰 있다
  drawMenu(ctx, G) {
    const k = this.k, W = this.c.width, H = this.c.height, M = G.menu, items = this.menuItems(G);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(10,4,14,0.32)');
    g.addColorStop(0.5, 'rgba(10,4,14,0.62)');
    g.addColorStop(1, 'rgba(10,4,14,0.9)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (M.screen === 'sound') { this.drawSound(ctx, G, M); return; }
    if (M.screen === 'main') {
      const ty = H * 0.28;
      ctx.font = `800 ${140 * k}px ${FONT}`;
      ctx.lineWidth = 10 * k; ctx.strokeStyle = 'rgba(20,6,14,0.8)';
      ctx.strokeText('연화', W / 2, ty);
      ctx.fillStyle = '#f3e2cc';
      ctx.fillText('연화', W / 2, ty);
      ctx.font = `700 ${28 * k}px ${FONT}`;
      ctx.fillStyle = '#c9a04a';
      ctx.fillText('煙花', W / 2, ty + 98 * k);
      ctx.font = `500 ${21 * k}px ${FONT_SANS}`;
      ctx.fillStyle = 'rgba(243,226,204,0.85)';
      ctx.fillText('연기로 판을 깔고, 낫으로 마무리한다', W / 2, ty + 140 * k);
      items.forEach((it, i) => this.drawButton(ctx, it, i === M.sel, G.time));
      this.hintRowCentered(ctx, H * 0.9, [[['↑', '↓'], '고르기'], [['Enter'], '결정']]);
    } else {
      ctx.font = `800 ${56 * k}px ${FONT}`;
      ctx.lineWidth = 8 * k; ctx.strokeStyle = 'rgba(20,6,14,0.8)';
      ctx.strokeText('스테이지 선택', W / 2, H * 0.25);
      ctx.fillStyle = '#f3e2cc';
      ctx.fillText('스테이지 선택', W / 2, H * 0.25);
      ctx.font = `600 ${21 * k}px ${FONT_SANS}`;
      ctx.fillStyle = 'rgba(201,160,74,0.9)';
      ctx.fillText('고른 스테이지의 입구로 들어간다', W / 2, H * 0.25 + 52 * k);
      const n = MAPS.length;
      this.drawStageCards(ctx, M.sel < n ? M.sel : -1, 470);
      this.drawButton(ctx, items[n], M.sel === n, G.time);
      this.hintRowCentered(ctx, H * 0.9, [[['←', '→'], '고르기'], [[`1~${n}`], '바로 들어가기'], [['Enter'], '들어가기'], [['Esc'], '돌아가기']]);
    }
  }

  // 스테이지 선택 카드 — 1920×1080 기준 배치를 0..1 좌표로 (마우스 판정에도 쓴다). 지금 있는 맵(MAPS)만 늘어놓는다
  stageCards(y0 = 592) {
    const n = MAPS.length, gap = 26, ch = 124, cw = Math.min(400, (1920 - 160 - (n - 1) * gap) / n);
    const x0 = (1920 - (n * cw + (n - 1) * gap)) / 2;
    return MAPS.map((m, i) => ({ x: (x0 + i * (cw + gap)) / 1920, y: y0 / 1080, w: cw / 1920, h: ch / 1080 }));
  }

  drawStageCards(ctx, selIdx, y0) {
    const k = this.k, W = this.c.width, H = this.c.height;
    this.stageCards(y0).forEach((c, i) => {
      const m = MAPS[i], sel = i === selIdx;
      const x = c.x * W, y = c.y * H, w = c.w * W, h = c.h * H;
      ctx.fillStyle = sel ? 'rgba(34,16,20,0.9)' : 'rgba(14,6,16,0.66)';
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 10 * k); ctx.fill();
      ctx.lineWidth = (sel ? 2.5 : 1.5) * k;
      ctx.strokeStyle = sel ? '#c9a04a' : 'rgba(243,226,204,0.22)';
      ctx.stroke();
      // 맵 색 띠
      ctx.globalAlpha = sel ? 1 : 0.5;
      ctx.fillStyle = m.accent;
      ctx.beginPath(); ctx.roundRect(x + 12 * k, y + 16 * k, 5 * k, h - 32 * k, 3 * k); ctx.fill();
      ctx.globalAlpha = 1;
      this.keycap(ctx, x + 30 * k, y + 36 * k, String(i + 1));
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = `800 ${27 * k}px ${FONT}`;
      ctx.fillStyle = sel ? '#f3e2cc' : 'rgba(243,226,204,0.7)';
      ctx.fillText(m.name, x + 68 * k, y + 37 * k);
      ctx.font = `700 ${18 * k}px ${FONT_SANS}`;
      ctx.fillStyle = sel ? '#c9a04a' : 'rgba(201,160,74,0.6)';
      ctx.fillText(m.sub, x + 31 * k, y + 75 * k);
      ctx.font = `500 ${15 * k}px ${FONT_SANS}`;
      ctx.fillStyle = sel ? 'rgba(243,226,204,0.8)' : 'rgba(243,226,204,0.45)';
      // 카드가 다섯 장이라 좁아졌다: 넘치는 태그는 ' · ' 마디 단위로 뒤에서부터 덜어 낸다
      const maxW = w - 45 * k, parts = m.tag.split(' · ');
      let tag = m.tag;
      while (parts.length > 1 && ctx.measureText(tag).width > maxW) { parts.pop(); tag = parts.join(' · '); }
      ctx.fillText(tag, x + 31 * k, y + 102 * k);
    });
  }

  // ESC 메뉴: 실제로 쓰는 조작 키 안내 · 계속하기 · 메인 화면으로 (세계는 멈춰 있다)
  drawPause(ctx, G) {
    const k = this.k, W = this.c.width, H = this.c.height, s = (v) => v * k;
    this.overlayBase(ctx, 0.62);
    if (G.pauseSub) { this.drawSound(ctx, G, G.pauseSub); return; }
    const px = W / 2 - s(700), py = s(70), pw = s(1400), ph = s(950);
    ctx.fillStyle = 'rgba(14,6,16,0.88)';
    ctx.beginPath(); ctx.roundRect(px, py, pw, ph, s(12)); ctx.fill();
    ctx.lineWidth = s(1.5); ctx.strokeStyle = 'rgba(201,160,74,0.55)'; ctx.stroke();
    ctx.lineWidth = s(1); ctx.strokeStyle = 'rgba(201,160,74,0.22)';
    ctx.beginPath(); ctx.roundRect(px + s(7), py + s(7), pw - s(14), ph - s(14), s(8)); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${s(54)}px ${FONT}`;
    ctx.fillStyle = '#f3e2cc';
    ctx.fillText('일시정지', W / 2, s(146));
    ctx.fillStyle = 'rgba(201,160,74,0.45)';
    ctx.fillRect(px + s(80), s(196), pw - s(160), s(1.5));

    // 조작 안내 — js/input.js KEYMAP · player.js · 맵 4 모드에 실제로 있는 것만
    const row = (x, y, keys, label) => {
      for (const key of keys) x += this.keycap(ctx, x, y, key) + s(5);
      ctx.font = `500 ${s(20)}px ${FONT_SANS}`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(243,226,204,0.9)';
      ctx.fillText(label, x + s(8), y + s(1));
    };
    const head = (x, y, text) => {
      ctx.font = `700 ${s(25)}px ${FONT}`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#c9a04a';
      ctx.fillText(text, x, y);
    };
    const cols = [
      { x: px + s(100), title: '이동', rows: [
        [['A', 'D'], '좌우 이동'],
        [['Space'], '점프 · 공중에서 한 번 더 (2단 점프)'],
        [['Space'], '벽에 붙은 채 — 벽을 차고 오르기'],
        [['S + Space'], '발판 아래로 내려가기'],
        [['Shift'], '대시 (잠깐 무적)'],
      ] },
      { x: px + s(740), title: '전투', rows: [
        [['좌클릭'], '낫 3연격'],
        [['좌클릭'], '빛나는 적 쪽으로 — 돌진 일격'],
        [['우클릭'], '누르고 있는 동안 커서 쪽으로 연막 분사'],
        [['E'], '상호작용 (맵 4 증기기관)'],
        [['S'], '숨기 (맵 4 가마 · 병풍 앞)'],
      ] },
    ];
    for (const c of cols) {
      head(c.x, s(252), c.title);
      c.rows.forEach(([keys, label], i) => row(c.x, s(310 + i * 58), keys, label));
    }
    head(px + s(100), s(632), '그 밖에');
    const etc = [[['Space'], '컷신 건너뛰기 (맵 4 · 5)'], [['Esc', 'P'], '메뉴 열기 · 닫기'], [['M'], '음소거'], [['F'], '전체 화면']];
    let x = px + s(100);
    for (const [keys, label] of etc) {
      row(x, s(690), keys, label);
      ctx.font = `500 ${s(20)}px ${FONT_SANS}`;
      x += keys.reduce((a, key) => a + this.keycap(ctx, 0, -999, key) + s(5), 0) + ctx.measureText(label).width + s(48);
    }
    ctx.font = `500 ${s(15)}px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(243,226,204,0.45)';
    ctx.fillText(`촬영용  H 안내 숨김 · U HUD 숨김 · G 무적 · T 슬로모션 · N 병사 소환 · R 이 맵 처음부터 · 1~${MAPS.length} 스테이지로`, px + s(100), s(770));
    ctx.fillStyle = 'rgba(201,160,74,0.3)';
    ctx.fillRect(px + s(80), s(830), pw - s(160), s(1));
    this.pauseItems().forEach((it, i) => this.drawButton(ctx, it, i === G.pauseSel, G.time));
  }

  // 소리 설정 패널: 놋쇠 눈금 막대 (채워진 만큼 금빛 · 톱니 손잡이) · 오른쪽에 값 · 음소거 중이면 알린다
  drawSound(ctx, G, S) {
    const k = this.k, W = this.c.width, H = this.c.height, s = (v) => v * k, items = this.soundItems();
    const px = W / 2 - s(460), py = s(222), pw = s(920), ph = s(626);
    ctx.fillStyle = 'rgba(14,6,16,0.9)';
    ctx.beginPath(); ctx.roundRect(px, py, pw, ph, s(12)); ctx.fill();
    ctx.lineWidth = s(1.5); ctx.strokeStyle = 'rgba(201,160,74,0.55)'; ctx.stroke();
    ctx.lineWidth = s(1); ctx.strokeStyle = 'rgba(201,160,74,0.22)';
    ctx.beginPath(); ctx.roundRect(px + s(7), py + s(7), pw - s(14), ph - s(14), s(8)); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${s(46)}px ${FONT}`;
    ctx.fillStyle = '#f3e2cc';
    ctx.fillText('소리 설정', W / 2, s(290));
    ctx.fillStyle = 'rgba(201,160,74,0.45)';
    ctx.fillRect(px + s(70), s(334), pw - s(140), s(1.5));
    items.forEach((it, i) => {
      const on = i === S.sel;
      if (it.id !== 'vol') { this.drawButton(ctx, it, on, G.time); return; }
      const x = it.x * W, y = it.y * H, w = it.w * W, h = it.h * H, cy = y + h / 2;
      const v = SFX.settings[it.key], tx = it.tx * W, tw = it.tw * W;
      if (on) {
        ctx.fillStyle = 'rgba(56,18,26,0.7)';
        ctx.beginPath(); ctx.roundRect(x, y, w, h, s(8)); ctx.fill();
        ctx.lineWidth = s(1.5); ctx.strokeStyle = 'rgba(201,160,74,0.7)'; ctx.stroke();
      }
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = `700 ${s(26)}px ${FONT}`;
      ctx.fillStyle = on ? '#f3e2cc' : 'rgba(243,226,204,0.72)';
      ctx.fillText(it.label, x + s(44), cy + s(1));
      // 홈 · 채움 · 눈금(10%마다 톱니처럼)
      ctx.fillStyle = 'rgba(243,226,204,0.13)';
      ctx.beginPath(); ctx.roundRect(tx, cy - s(4), tw, s(8), s(4)); ctx.fill();
      const gr = ctx.createLinearGradient(tx, 0, tx + tw, 0);
      gr.addColorStop(0, '#6a3e1c'); gr.addColorStop(1, '#e0b864');
      ctx.fillStyle = gr;
      ctx.globalAlpha = on ? 1 : 0.7;
      ctx.beginPath(); ctx.roundRect(tx, cy - s(4), Math.max(s(8), tw * v), s(8), s(4)); ctx.fill();
      ctx.globalAlpha = 1;
      for (let j = 0; j <= 10; j++) {
        ctx.fillStyle = j / 10 <= v + 1e-6 ? 'rgba(224,184,100,0.8)' : 'rgba(243,226,204,0.22)';
        ctx.fillRect(tx + tw * j / 10 - s(1), cy + s(9), s(2), s(j % 5 === 0 ? 8 : 5));
      }
      // 손잡이: 놋쇠 톱니바퀴
      const kx = tx + tw * v, r0 = s(on ? 14 : 12);
      ctx.fillStyle = on ? '#e0b864' : '#a8803e';
      ctx.beginPath();
      for (let j = 0; j < 16; j++) {
        const a = (j / 16) * Math.PI * 2 + G.time * (on ? 0.6 : 0), rr = j % 2 ? r0 : r0 * 0.78;
        ctx.lineTo(kx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2a1416';
      ctx.beginPath(); ctx.arc(kx, cy, r0 * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = 'right';
      ctx.font = `700 ${s(24)}px ${FONT_SANS}`;
      ctx.fillStyle = on ? '#e0b864' : 'rgba(243,226,204,0.6)';
      ctx.fillText(String(Math.round(v * 100)), x + w - s(40), cy + s(1));
    });
    if (SFX.muted) {
      ctx.textAlign = 'center';
      ctx.font = `600 ${s(18)}px ${FONT_SANS}`;
      ctx.fillStyle = 'rgba(255,120,100,0.85)';
      ctx.fillText('지금 음소거 중 — M을 누르면 다시 들린다', W / 2, s(712));
    }
    this.hintRowCentered(ctx, H * 0.9, [[['↑', '↓'], '고르기'], [['←', '→'], '조절'], [['Esc'], '돌아가기']]);
  }

  // 입장 · 퇴장 컷신 (js/flow.js): 위아래 검은 바만 (맵 4 · 5 컷신 바보다 얇고 글자가 없다)
  drawFlowBars(ctx, K) {
    const W = this.c.width, H = this.c.height, bh = Math.round(H * 0.085 * U.smooth01(U.clamp(K, 0, 1)));
    if (bh < 1) return;
    ctx.fillStyle = '#06030a';
    ctx.fillRect(0, 0, W, bh);
    ctx.fillRect(0, H - bh, W, bh);
  }

  // 화면 전환 (js/flow.js G.wipe): 먹빛 붓질이 오른쪽에서 왼쪽으로 화면을 덮고 (cover), 온통 검은 동안 다음 맵을 불러온 뒤 (hold),
  // 같은 쪽으로 계속 쓸고 지나가며 걷힌다 (reveal). 가장자리는 들쭉날쭉한 붓 끝, 덮을 때는 앞으로 · 걷힐 때는 뒤로 마른 붓 자국이 끌린다
  drawWipe(ctx, w) {
    const k = this.k, W = this.c.width, H = this.c.height, C = '7,3,11';
    ctx.save();
    ctx.fillStyle = `rgb(${C})`;
    if (w.phase === 'hold') { ctx.fillRect(0, 0, W, H); ctx.restore(); return; }
    const u0 = U.clamp(w.t / CFG.WIPE_TIME, 0, 1);
    const u = u0 < 0.5 ? 4 * u0 * u0 * u0 : 1 - Math.pow(-2 * u0 + 2, 3) / 2;
    const R = 180 * k, edge = W + R - u * (W + 2 * R), cover = w.phase === 'cover', sgn = cover ? -1 : 1;
    const hash = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    const jag = (y) => (Math.sin(y * 4.1 + 1.2) * 0.34 + Math.sin(y * 13.3 + 0.6) * 0.26 + Math.sin(y * 37.7 + 2.1) * 0.16
      + Math.sin(y * 91 + 0.4) * 0.08 + (hash(Math.floor(y * 64)) - 0.5) * 0.3) * R * 0.42;
    // 붓 앞(덮을 때) · 뒤(걷힐 때)의 옅은 그늘
    const g = ctx.createLinearGradient(edge, 0, edge + sgn * R * 1.6, 0);
    g.addColorStop(0, `rgba(${C},0.5)`);
    g.addColorStop(1, `rgba(${C},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(cover ? edge - R * 1.6 : edge, 0, R * 1.6, H);
    // 몸통: 줄마다 들쭉날쭉한 가장자리
    ctx.fillStyle = `rgb(${C})`;
    ctx.beginPath();
    const far = cover ? W + 4 : -4, rows = 96;
    ctx.moveTo(far, -4);
    for (let i = 0; i <= rows; i++) ctx.lineTo(edge + jag(i / rows), (i / rows) * H);
    ctx.lineTo(far, H + 4);
    ctx.closePath();
    ctx.fill();
    // 마른 붓 자국: 가장자리에서 붓이 가는 쪽(왼쪽 — 덮을 때) · 지나온 쪽(오른쪽 — 걷힐 때)으로 끌린 먹선
    for (let j = 0; j < 90; j++) {
      const yy = (j + hash(j) * 0.8) / 90 * H, ex = edge + jag(yy / H);
      const len = R * (0.15 + Math.pow(hash(j + 17), 1.6) * 1.2), th = (1 + hash(j + 33) * 4) * k;
      ctx.globalAlpha = 0.45 + hash(j + 51) * 0.5;
      ctx.fillRect(cover ? ex - len : ex, yy, len, th);
      ctx.globalAlpha *= 0.6;
      ctx.fillRect(cover ? ex - len * 1.45 : ex + len, yy + th * 0.3, len * 0.45, th * 0.45);   // 붓털 끝 (가늘게)
    }
    ctx.restore();
  }

  // 사망 · 리스폰 장막: 화면 가장자리부터 비네트가 짙어지며 연호(가슴) 쪽으로 조여 들고 화면 전체가 가라앉는다 (e 0 → 1).
  //  다시 설 때는 거꾸로 — 어둠 속 연호 둘레부터 밝아지며 비네트가 바깥으로 풀린다 (1 → 0). 안내 글자는 없다
  //  e: 0..1 (G.veil) · 가운데는 화면 안으로 당긴다 (골목 틈에 떨어져 화면 아래로 사라졌을 때)
  drawVeil(ctx, v, toScreen) {
    const W = this.c.width, H = this.c.height, e = v.e;
    let [cx, cy] = toScreen(v.x, v.y);
    cx = U.clamp(cx, W * 0.15, W * 0.85); cy = U.clamp(cy, H * 0.15, H * 0.85);
    const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));   // 가운데에서 가장 먼 구석까지
    // 바깥 반지름(여기부터 완전히 어둡다)이 구석 너머에서 가운데로 · 안쪽 반지름(여기까지 밝다)은 더 빨리 닫힌다
    const r1 = Math.max(2, far * (1.25 - 1.2 * Math.pow(e, 0.85)));
    const r0 = r1 * 0.5 * Math.pow(1 - e, 1.4);
    const C = '7,3,11', s = U.smooth01(Math.min(1, e * 3));   // s: 비네트가 처음 짙어지는 정도 (e = 0이면 아무것도 없다)
    const g = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
    g.addColorStop(0, `rgba(${C},0)`);
    g.addColorStop(0.45, `rgba(${C},${(0.35 + 0.4 * e) * s})`);
    g.addColorStop(0.8, `rgba(${C},${(0.8 + 0.2 * e) * s})`);
    g.addColorStop(1, `rgba(${C},${s})`);
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // 화면 전체가 가라앉는다 — 끝에서는 온통 어둠
    ctx.fillStyle = `rgba(${C},${v.dim})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // 돌진 일격 조준: 연호 가슴에서 적을 꿰뚫어 BLOW_THROUGH 너머까지 점선 (적 너머는 옅게) + 적 둘레 네 모서리 괄호
  drawBlowAim(ctx, G, P, e, c, toScreen) {
    const k = this.k, hb = e.hurtbox(), pulse = 0.5 + 0.5 * Math.sin(G.time * 9);
    const cx = hb.x + hb.w / 2, cy = hb.y + hb.h * 0.55, dir = cx >= P.x ? 1 : -1;
    const [ax, ay] = toScreen(P.x + dir * 14, P.y - 56);
    const [bx, by] = toScreen(cx, cy);
    const [ex, ey] = toScreen(cx + dir * CFG.BLOW_THROUGH, cy);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([6 * k, 7 * k]);
    ctx.lineDashOffset = -G.time * 40 * k;
    for (const [w, col] of [[5 * k, 'rgba(16,6,12,0.6)'], [2 * k, c]]) {
      ctx.lineWidth = w; ctx.strokeStyle = col;
      ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.globalAlpha = 0.4;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ex, ey); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    // 네 모서리 괄호 (숨 쉬듯 조였다 풀린다)
    const pad = (10 + 4 * pulse) * k, L = 12 * k;
    const [x0, y0] = toScreen(hb.x, hb.y), [x1, y1] = toScreen(hb.x + hb.w, hb.y + hb.h);
    const X0 = x0 - pad, Y0 = y0 - pad, X1 = x1 + pad, Y1 = y1 + pad;
    for (const [w, col] of [[5 * k, 'rgba(16,6,12,0.75)'], [2.2 * k, c]]) {
      ctx.lineWidth = w; ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.moveTo(X0, Y0 + L); ctx.lineTo(X0, Y0); ctx.lineTo(X0 + L, Y0);
      ctx.moveTo(X1 - L, Y0); ctx.lineTo(X1, Y0); ctx.lineTo(X1, Y0 + L);
      ctx.moveTo(X1, Y1 - L); ctx.lineTo(X1, Y1); ctx.lineTo(X1 - L, Y1);
      ctx.moveTo(X0 + L, Y1); ctx.lineTo(X0, Y1); ctx.lineTo(X0, Y1 - L);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 커서: 둥근 고리 + 바깥에 증기 게이지 호 (30% 눈금 · 바닥나면 ×) — 눈이 머무는 곳에서 연막이 얼마나 남았는지 보인다.
  //  돌진 일격 대상을 겨누면(커서가 몸 위 또는 그쪽 — player.blowHover): 커서가 조준경으로 바뀌고 '돌진', 적 둘레에 네 모서리 괄호,
  //  연호에서 적을 꿰뚫어 지나는 점선 (외곽선 강조는 game.js가 월드에 그린다)
  drawCursor(ctx, G, toScreen) {
    const m = Input.mouse, k = this.k;
    const x = m.sx * this.c.width, y = m.sy * this.c.height;
    if (G.state !== 'play' && G.state !== 'dead') {
      ctx.fillStyle = '#f3e2cc';
      ctx.beginPath(); ctx.arc(x, y, 5 * k, 0, TAU); ctx.fill();
      return;
    }
    const P = G.player;
    const hover = G.state === 'play' ? P.blowHover : null;
    const link = hover && G.smokeOpened(hover), hc = link ? '#e2ccff' : '#ffb0a0';
    if (hover && toScreen) this.drawBlowAim(ctx, G, P, hover, hc, toScreen);
    const sc = k;
    const col = P.steamLocked ? '#9a8a8a' : '#f3e2cc';
    const shape = (c, w, outline) => {
      ctx.strokeStyle = c; ctx.lineWidth = w;
      if (hover) {
        // 조준경: 안쪽을 가리키는 네 갈고리가 천천히 돈다 + 가운데 점
        const r = 15 * sc, rot = G.time * 1.6;
        for (let i = 0; i < 4; i++) {
          const a = rot + (i * TAU) / 4;
          ctx.beginPath();
          ctx.arc(x, y, r, a - 0.42, a + 0.42);
          ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          ctx.lineTo(x + Math.cos(a) * (r - 6 * sc), y + Math.sin(a) * (r - 6 * sc));
          ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(x, y, 2 * sc, 0, TAU); ctx.stroke();
        return;
      }
      const r = (P.spraying ? 11 : 13) * sc;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      // 증기 게이지: 위에서 시계 방향으로 남은 만큼
      const R = r + 7 * sc, f = U.clamp(P.steam / 100, 0, 1);
      if (outline) { ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke(); }
      else {
        ctx.save(); ctx.globalAlpha *= 0.28; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke(); ctx.restore();
        if (f > 0) {
          ctx.save();
          ctx.strokeStyle = P.steamLocked ? '#9a8a8a' : f < 0.3 ? '#e8a070' : '#e6d8f4';
          ctx.lineWidth = w * 1.4;
          ctx.beginPath(); ctx.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
          ctx.restore();
        }
        const ta = -Math.PI / 2 + TAU * CFG.STEAM_REUSE / 100;   // 다시 쓸 수 있는 선
        ctx.beginPath(); ctx.moveTo(x + Math.cos(ta) * (R - 4 * sc), y + Math.sin(ta) * (R - 4 * sc));
        ctx.lineTo(x + Math.cos(ta) * (R + 4 * sc), y + Math.sin(ta) * (R + 4 * sc)); ctx.stroke();
      }
      if (P.steamLocked) {
        ctx.beginPath();
        ctx.moveTo(x - 6 * sc, y - 6 * sc); ctx.lineTo(x + 6 * sc, y + 6 * sc);
        ctx.moveTo(x + 6 * sc, y - 6 * sc); ctx.lineTo(x - 6 * sc, y + 6 * sc);
        ctx.stroke();
      } else { ctx.beginPath(); ctx.arc(x, y, 1.5 * sc, 0, TAU); ctx.stroke(); }
    };
    shape('rgba(16,6,12,0.7)', 5 * k, true);
    shape(hover ? hc : col, 2 * k, false);
    if (hover) {
      ctx.save();
      ctx.font = `800 ${17 * k}px ${FONT_SANS}`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4 * k; ctx.strokeStyle = 'rgba(16,6,12,0.85)';
      ctx.strokeText('돌진', x + 22 * k, y + 20 * k);
      ctx.fillStyle = hc;
      ctx.fillText('돌진', x + 22 * k, y + 20 * k);
      ctx.restore();
    }
  }
}
