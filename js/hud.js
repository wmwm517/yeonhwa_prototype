'use strict';
// ─────────────────────────────────────────────────────────────
// HUD (8. UI 명세) — 고해상도 캔버스에 asset/ui.png 조각을 그린다
// 전투 중 UI는 HP·증기 게이지·모드 아이콘 3개로 제한
// ─────────────────────────────────────────────────────────────
const FONT = '"Nanum Myeongjo", "Batang", "바탕", "AppleMyungjo", serif';
const FONT_SANS = '"Pretendard", "Malgun Gothic", "맑은 고딕", "Apple SD Gothic Neo", sans-serif';

const MODE_TIPS = {
  smoke: '연막 — 좌클릭 유지로 분사. 적의 시야를 가리고, 횃불에 닿으면 폭발한다',
  scythe: '낫 — 좌클릭 3연격, 3타는 넉백. 연막 속 혼란한 적은 일격 처치',
};

class HUD {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.hpLag = 1; this.hpFlash = 0; this.steamFlash = 0; this.dryBlink = 0;
    this.modePop = 0; this.qGlow = 0;
    this.banner = null; this.tip = null;
    this.showHints = true;
    this.visible = true;
  }
  resize(w, h) {
    this.c.width = w; this.c.height = h;
    this.k = h / 1080;
  }

  onHurt() { this.hpFlash = 0.6; }
  onModeSwitch(mode) { this.modePop = 1; this.qGlow = 1; this.setTip(MODE_TIPS[mode], 4); }
  onSteamDry() { this.dryBlink = 1.2; }
  onSteamReady() { this.steamFlash = 0.6; }
  setTip(text, dur = 5) { this.tip = { text, t: 0, dur }; }
  showBanner(title, sub, dur = 2.6, color = '#f3e2cc') { this.banner = { title, sub, t: 0, dur, color }; }

  update(dt, G) {
    const P = G.player;
    const hp = P.hp / CFG.HP_MAX;
    if (this.hpLag < hp) this.hpLag = hp;
    else if (this.hpFlash <= 0.3) this.hpLag = U.approach(this.hpLag, hp, dt * 0.6);
    for (const k of ['hpFlash', 'steamFlash', 'dryBlink', 'qGlow']) if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    if (this.modePop > 0) this.modePop = Math.max(0, this.modePop - dt * 3.5);
    if (G.state === 'paused') return;   // 일시정지 동안 배너·안내는 멈춰 두었다가, 계속하면 이어서 보여 준다
    if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.dur) this.banner = null; }
    if (this.tip) { this.tip.t += dt; if (this.tip.t > this.tip.dur) this.tip = null; }
  }

  // ── 그리기 ─────────────────────────────────────────────
  render(G) {
    const ctx = this.ctx, k = this.k, W = this.c.width, H = this.c.height;
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const toScreen = (x, y) => [(x - G.view.x) * (W / CFG.VIEW_W), (y - G.view.y) * (H / CFG.VIEW_H)];

    if (this.visible && G.state !== 'title') {
      this.drawPopups(ctx, G, toScreen);
      this.drawPanel(ctx, G);
      if (G.mode) G.mode.drawHUD(ctx, this, toScreen);   // U-04 상호작용 안내 · U-05 해시계 타이머
      if (this.showHints && G.state === 'play') this.drawHints(ctx, G);
    }
    if (this.banner && this.visible && G.state === 'play') this.drawBanner(ctx);   // 일시정지·사망·클리어 화면 글자와 겹치지 않게

    if (G.state === 'title') this.drawTitle(ctx, G);
    else if (G.state === 'paused') this.drawPause(ctx, G);
    else if (G.state === 'dead') this.drawDead(ctx, G);
    else if (G.state === 'clear') this.drawClear(ctx, G);

    this.drawCursor(ctx, G);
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

    // U-03 모드 아이콘
    const box = P.mode === 'smoke' ? L.smokeBox : L.scytheBox;
    const img = P.mode === 'smoke' ? A.modeSmoke : A.modeScythe;
    const bx = ox + box.pos[0] * s, by = oy + box.pos[1] * s, bw = box.size[0] * s, bh = box.size[1] * s;
    const pop = 1 + 0.08 * U.easeOutCubic(this.modePop);
    ctx.drawImage(img, bx + (bw - bw * pop) / 2, by + (bh - bh * pop) / 2, bw * pop, bh * pop);
    if (P.switchT > 0) {
      // C-01 전환 딜레이 진행도
      const f = P.switchT / CFG.MODE_SWITCH_DELAY;
      ctx.fillStyle = 'rgba(12,8,6,0.55)';
      ctx.fillRect(bx + bw * (1 - f), by + 4 * k, bw * f, bh - 8 * k);
    }
    if (this.qGlow > 0) {
      const q = L.qKey;
      const cx = ox + (q.pos[0] + q.size[0] / 2) * s, cy = oy + (q.pos[1] + q.size[1] / 2) * s;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.qGlow * 0.8;
      ctx.drawImage(ASSETS.glow.orange, cx - 34 * k, cy - 34 * k, 68 * k, 68 * k);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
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
    const g = ctx.createLinearGradient(0, H - 110 * k, 0, H);
    g.addColorStop(0, 'rgba(10,4,14,0)');
    g.addColorStop(1, 'rgba(10,4,14,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, H - 110 * k, W, 110 * k);
    this.hintRow(ctx, 30 * k, H - 64 * k, G.mode ? [
      [['A', 'D'], '이동'], [['Space'], '점프(2단)'], [['Shift'], '대시'], [['좌클릭'], '공격·분사'], [['Q'], '모드'], [['E'], '상호작용'], [['S'], '숨기'], [['P'], '일시정지'],
    ] : [
      [['A', 'D'], '이동'], [['Space'], '점프(2단)'], [['Shift'], '대시'], [['좌클릭'], '공격·분사'], [['Q'], '모드 전환'], [['P'], '일시정지'],
    ]);
    ctx.font = `500 ${14 * k}px ${FONT_SANS}`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(243,226,204,0.55)';
    ctx.fillText(`촬영용  H 안내 숨김 · U HUD 숨김 · G 무적 · T 슬로모션 · N 병사 소환 · R 리셋 · 1~${MAPS.length} 맵 · M 음소거 · F 전체화면`, 30 * k, H - 30 * k);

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
      ctx.textAlign = 'right';
      ctx.font = `700 ${18 * k}px ${FONT}`;
      ctx.fillStyle = 'rgba(243,226,204,0.8)';
      ctx.fillText(`남은 병사 ${G.aliveCount()}`, W - 30 * k, 74 * k);
    }

    if (this.tip) {
      const u = this.tip.t / this.tip.dur;
      ctx.globalAlpha = Math.min(1, this.tip.t * 4, (1 - u) * 5);
      ctx.font = `700 ${21 * k}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      const w = ctx.measureText(this.tip.text).width + 44 * k;
      ctx.fillStyle = 'rgba(14,6,16,0.72)';
      ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H - 150 * k, w, 42 * k, 8 * k); ctx.fill();
      ctx.strokeStyle = 'rgba(201,160,74,0.55)'; ctx.lineWidth = 1.5 * k; ctx.stroke();
      ctx.fillStyle = '#f3e2cc';
      ctx.fillText(this.tip.text, W / 2, H - 128 * k);
      ctx.globalAlpha = 1;
    }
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

  drawTitle(ctx, G) {
    const k = this.k, W = this.c.width, H = this.c.height;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(10,4,14,0.3)');
    g.addColorStop(0.5, 'rgba(10,4,14,0.62)');
    g.addColorStop(1, 'rgba(10,4,14,0.9)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const ty = H * 0.26;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${140 * k}px ${FONT}`;
    ctx.lineWidth = 10 * k; ctx.strokeStyle = 'rgba(20,6,14,0.8)';
    ctx.strokeText('연화', W / 2, ty);
    ctx.fillStyle = '#f3e2cc';
    ctx.fillText('연화', W / 2, ty);
    ctx.font = `700 ${28 * k}px ${FONT}`;
    ctx.fillStyle = '#c9a04a';
    ctx.fillText('煙花 · 전투 프로토타입', W / 2, ty + 98 * k);
    ctx.font = `500 ${21 * k}px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(243,226,204,0.85)';
    ctx.fillText('연기로 판을 깔고, 낫으로 마무리한다', W / 2, ty + 140 * k);
    this.drawStageCards(ctx, G);
    const blink = 0.55 + 0.45 * Math.sin(G.time * 3);
    ctx.globalAlpha = blink;
    ctx.textAlign = 'center';
    ctx.font = `700 ${24 * k}px ${FONT_SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(G.loadError ? G.loadError : '클릭하여 시작   ·   ← → 맵 선택', W / 2, H * 0.78);
    ctx.globalAlpha = 1;
    this.hintRow(ctx, W / 2 - 430 * k, H * 0.87, [
      [['A', 'D'], '이동'], [['Space'], '점프'], [['Shift'], '대시'], [['좌클릭'], '공격·분사'], [['Q'], '연막 ↔ 낫'],
    ]);
  }

  // 스테이지 선택 카드 — 1920×1080 기준 배치를 0..1 좌표로 (마우스 판정에도 쓴다)
  stageCards() {
    const n = MAPS.length, gap = 26, ch = 124, cw = Math.min(400, (1920 - 160 - (n - 1) * gap) / n);
    const x0 = (1920 - (n * cw + (n - 1) * gap)) / 2, y0 = 592;
    return MAPS.map((m, i) => ({ x: (x0 + i * (cw + gap)) / 1920, y: y0 / 1080, w: cw / 1920, h: ch / 1080 }));
  }

  cardAt(sx, sy) {
    const cs = this.stageCards();
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      if (sx >= c.x && sx <= c.x + c.w && sy >= c.y && sy <= c.y + c.h) return i;
    }
    return -1;
  }

  drawStageCards(ctx, G) {
    const k = this.k, W = this.c.width, H = this.c.height;
    this.stageCards().forEach((c, i) => {
      const m = MAPS[i], sel = i === G.mapIndex;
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
      ctx.fillText(m.tag, x + 31 * k, y + 102 * k);
    });
  }

  drawPause(ctx, G) {
    const k = this.k, W = this.c.width, H = this.c.height;
    this.overlayBase(ctx, 0.7);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${64 * k}px ${FONT}`;
    ctx.fillStyle = '#f3e2cc';
    ctx.fillText('일시정지', W / 2, H * 0.2);
    const rows = [
      ['조작', ''],
      ['A / D', '좌우 이동'], ['Space', '점프 (공중에서 한 번 더) · S+Space 발판 내려가기'], ['Shift', '대시 / 회피 (무적)'],
      ['좌클릭', '연막: 누르고 있으면 커서 방향으로 분사 · 낫: 3연격'], ['Q', '연막 ↔ 낫 모드 전환 (0.3초)'],
      ['E / S', '잠입·탈출 맵: 증기기관 파괴(길게)·환풍구 연기 주입 / 가마·병풍 뒤에 숨기'],
      ['', ''],
      ['촬영용', ''],
      ['H / U', '안내 숨김 / HUD 전체 숨김'], ['G', '무적 (피해 없음)'], ['T', '슬로모션 ×0.4'], ['N', '커서 위치에 병사 소환'],
      ['R', '전투 구역 리셋'], [MAPS.map((m, i) => i + 1).join(' / '), MAPS.map((m, i) => `${i + 1} ${m.name}`).join(' · ')], ['M / F', '음소거 / 전체화면'],
    ];
    let y = H * 0.3;
    for (const [a, b] of rows) {
      if (!a && !b) { y += 14 * k; continue; }
      if (!b) {
        ctx.font = `700 ${22 * k}px ${FONT}`;
        ctx.fillStyle = '#c9a04a';
        ctx.textAlign = 'center';
        ctx.fillText(a, W / 2, y);
      } else {
        ctx.font = `700 ${20 * k}px ${FONT_SANS}`;
        ctx.fillStyle = '#f3e2cc';
        ctx.textAlign = 'right';
        ctx.fillText(a, W / 2 - 160 * k, y);
        ctx.font = `500 ${20 * k}px ${FONT_SANS}`;
        ctx.fillStyle = 'rgba(243,226,204,0.85)';
        ctx.textAlign = 'left';
        ctx.fillText(b, W / 2 - 130 * k, y);
      }
      y += 36 * k;
    }
    ctx.textAlign = 'center';
    ctx.font = `700 ${22 * k}px ${FONT_SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`P / Esc  계속     R  처음부터     1~${MAPS.length}  맵 바꾸기`, W / 2, H * 0.92);
  }

  drawDead(ctx, G) {
    const k = this.k, W = this.c.width, H = this.c.height;
    const timeout = G.deadReason === 'time';
    const a = U.clamp(((timeout ? G.failT : G.player.deadT) - 0.6) / 0.8, 0, 1);
    ctx.globalAlpha = a;
    this.overlayBase(ctx, 0.55);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${84 * k}px ${FONT}`;
    ctx.fillStyle = '#d8303c';
    ctx.fillText(timeout ? '연기가 걷혔다' : '쓰러졌다', W / 2, H * 0.42);
    ctx.font = `600 ${22 * k}px ${FONT_SANS}`;
    ctx.fillStyle = 'rgba(243,226,204,0.85)';
    const sub = timeout ? '해시계가 다 돌았다 — 증기기관 앞에서 파괴부터 다시 시작합니다'
      : G.mode ? '증기기관 앞 체크포인트에서 파괴부터 다시 시작합니다' : '체크포인트에서 다시 시작합니다';
    ctx.fillText(sub, W / 2, H * 0.42 + 70 * k);
    ctx.globalAlpha = 1;
  }

  drawClear(ctx, G) {
    const k = this.k, W = this.c.width, H = this.c.height, S = G.stats;
    this.overlayBase(ctx, 0.6);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${72 * k}px ${FONT}`;
    ctx.fillStyle = '#f3e2cc';
    ctx.fillText(G.map.clear, W / 2, H * 0.28);
    ctx.font = `600 ${22 * k}px ${FONT_SANS}`;
    ctx.fillStyle = '#c9a04a';
    ctx.fillText(`${G.map.name} · ${G.map.sub}`, W / 2, H * 0.28 + 58 * k);
    const t = Math.floor(S.time);
    const rows = G.mode ? G.mode.clearRows() : [
      ['처치', `${S.kills}명`], ['연막 일격', `${S.executes}회`], ['점화 처치', `${S.fireKills}명`],
      ['최대 연속 타격', `${S.maxChain}타`], ['피격', `${S.hurts}회`], ['시간', `${Math.floor(t / 60)}분 ${String(t % 60).padStart(2, '0')}초`],
    ];
    let y = H * 0.44;
    for (const [a, b] of rows) {
      ctx.font = `600 ${24 * k}px ${FONT_SANS}`;
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(243,226,204,0.75)';
      ctx.fillText(a, W / 2 - 20 * k, y);
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff';
      ctx.fillText(b, W / 2 + 20 * k, y);
      y += 40 * k;
    }
    ctx.textAlign = 'center';
    ctx.font = `700 ${22 * k}px ${FONT_SANS}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('R  다시 하기     Enter  계속 둘러보기 (N으로 병사 소환)', W / 2, H * 0.84);
    if (MAPS.length > 1) {
      const n = (G.mapIndex + 1) % MAPS.length, m = MAPS[n];
      ctx.font = `700 ${21 * k}px ${FONT_SANS}`;
      ctx.fillStyle = '#c9a04a';
      ctx.fillText(`${n + 1}  다음 맵 — ${m.name} · ${m.sub}`, W / 2, H * 0.89);
    }
  }

  drawCursor(ctx, G) {
    const m = Input.mouse, k = this.k;
    const x = m.sx * this.c.width, y = m.sy * this.c.height;
    if (G.state !== 'play' && G.state !== 'dead') {
      ctx.fillStyle = '#f3e2cc';
      ctx.beginPath(); ctx.arc(x, y, 5 * k, 0, TAU); ctx.fill();
      return;
    }
    const P = G.player;
    ctx.lineWidth = 2.5 * k;
    ctx.strokeStyle = 'rgba(16,6,12,0.8)';
    const draw = (col) => {
      ctx.strokeStyle = col;
      if (P.mode === 'smoke') {
        const r = (P.spraying ? 12 : 15) * k;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const a = (i * TAU) / 4 + G.time * (P.spraying ? 4 : 0.6);
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * (r + 4 * k), y + Math.sin(a) * (r + 4 * k));
          ctx.lineTo(x + Math.cos(a) * (r + 10 * k), y + Math.sin(a) * (r + 10 * k));
          ctx.stroke();
        }
        if (P.steamLocked) {
          ctx.beginPath();
          ctx.moveTo(x - 6 * k, y - 6 * k); ctx.lineTo(x + 6 * k, y + 6 * k);
          ctx.moveTo(x + 6 * k, y - 6 * k); ctx.lineTo(x - 6 * k, y + 6 * k);
          ctx.stroke();
        }
      } else {
        const r = 9 * k;
        ctx.beginPath();
        ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
        ctx.stroke();
      }
    };
    ctx.lineWidth = 5 * k; draw('rgba(16,6,12,0.7)');
    ctx.lineWidth = 2 * k; draw(P.mode === 'smoke' ? (P.steamLocked ? '#9a8a8a' : '#f3e2cc') : '#ff8a7a');
  }
}
