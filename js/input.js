'use strict';
// 키보드는 e.code(물리 키)로 받는다 → 한글 입력기 상태와 무관하게 동작
const KEYMAP = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space', 'KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  dash: ['ShiftLeft', 'ShiftRight'],
  interact: ['KeyE'],
  pause: ['Escape', 'KeyP'],
};
// 히트스톱으로 게임이 멈춘 프레임에도 지우지 않고 다음 갱신까지 남기는 조작 키 (막아 낸 직후 반격 · 점프 등이 씹히지 않게)
const HOLD_CODES = new Set([...KEYMAP.jump, ...KEYMAP.down, ...KEYMAP.dash, ...KEYMAP.interact]);

const Input = {
  keys: new Set(),
  pressed: new Set(),
  // down · pressed · released = 왼쪽 버튼 (낫 · 돌진 일격), rdown · rpressed = 오른쪽 버튼 (누르고 있는 동안 연막 분사)
  mouse: { x: 480, y: 270, sx: 0, sy: 0, down: false, pressed: false, released: false, rdown: false, rpressed: false, inside: true },
  stage: null,

  init(stage) {
    this.stage = stage;
    const block = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);
    window.addEventListener('keydown', (e) => {
      if (block.has(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.down = false; this.mouse.rdown = false; });

    const move = (e) => {
      const r = stage.getBoundingClientRect();
      this.mouse.sx = (e.clientX - r.left) / r.width;   // 0..1
      this.mouse.sy = (e.clientY - r.top) / r.height;
      this.mouse.x = this.mouse.sx * CFG.VIEW_W;
      this.mouse.y = this.mouse.sy * CFG.VIEW_H;
    };
    window.addEventListener('mousemove', move);
    stage.addEventListener('mousedown', (e) => {
      move(e);
      if (e.button === 0) { this.mouse.down = true; this.mouse.pressed = true; }
      if (e.button === 2) { this.mouse.rdown = true; this.mouse.rpressed = true; }
      e.preventDefault();
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) { this.mouse.down = false; this.mouse.released = true; }
      if (e.button === 2) this.mouse.rdown = false;
    });
    // 웹빌드 제약: 우클릭 메뉴 차단 (기획 피드백 #7)
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
  },

  down(action) { return KEYMAP[action].some((k) => this.keys.has(k)); },
  hit(action) { return KEYMAP[action].some((k) => this.pressed.has(k)); },
  key(code) { return this.pressed.has(code); },

  // hold: 히트스톱 중이라 게임이 이번 프레임 입력을 읽지 않았다 → 조작 입력(HOLD_CODES · 클릭)은 남긴다
  endFrame(hold = false) {
    if (hold) {
      for (const c of [...this.pressed]) if (!HOLD_CODES.has(c)) this.pressed.delete(c);
      this.mouse.released = false;
      return;   // 클릭(pressed · rpressed)은 남긴다
    }
    this.pressed.clear();
    this.mouse.pressed = false;
    this.mouse.released = false;
    this.mouse.rpressed = false;
  },
  consume() { this.endFrame(); this.mouse.down = false; this.mouse.rdown = false; },
};
