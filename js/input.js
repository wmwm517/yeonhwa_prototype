'use strict';
// 키보드는 e.code(물리 키)로 받는다 → 한글 입력기 상태와 무관하게 동작
const KEYMAP = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space', 'KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  dash: ['ShiftLeft', 'ShiftRight'],
  mode: ['KeyQ'],
  interact: ['KeyE'],
  pause: ['Escape', 'KeyP'],
};

const Input = {
  keys: new Set(),
  pressed: new Set(),
  mouse: { x: 480, y: 270, sx: 0, sy: 0, down: false, pressed: false, released: false, inside: true },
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
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.down = false; });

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
      e.preventDefault();
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) { this.mouse.down = false; this.mouse.released = true; }
    });
    // 웹빌드 제약: 우클릭 메뉴 차단 (기획 피드백 #7)
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
  },

  down(action) { return KEYMAP[action].some((k) => this.keys.has(k)); },
  hit(action) { return KEYMAP[action].some((k) => this.pressed.has(k)); },
  key(code) { return this.pressed.has(code); },

  endFrame() {
    this.pressed.clear();
    this.mouse.pressed = false;
    this.mouse.released = false;
  },
  consume() { this.endFrame(); this.mouse.down = false; },
};
